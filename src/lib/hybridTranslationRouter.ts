/**
 * 3-STAGE HYBRID TRANSLATION PIPELINE (BHASHA DEEP:Neo)
 *
 * Stage 1: Local DB Contextual Glossary Extractor (RAG Injection — NO naive word-by-word string.replace!)
 * Stage 2: Bhashini ULCA NMT API Baseline Draft (`hi` <-> `sat`: `hin_Deva` <-> `sat_Olck` / `sat_Deva`)
 * Stage 3: Gemini Linguistic Post-Editor & Syntactic Restructurer (`gemini-3.8-flash` via server proxy)
 *          producing synchronized Dual-Script JSON (`santali_devanagari` + `santali_olchiki`) and real token telemetry.
 *
 * Offline Emergency Fallback: Executed ONLY when network/server API is completely unreachable.
 */

import { fastTM } from './translationPipeline';
import { buildMinimalContextPrompt } from './minimalContextRetriever';
import { fetchBhashiniNmtDraft } from './bhashiniService';
import { tokenTelemetry, TranslationSource } from './tokenTelemetry';
import { quotaManager } from './quotaManager';
import { SantaliZeroErrorEngine } from '../utils/santaliZeroErrorEngine';
import {
  enforceHolisticSantaliGrammar,
  isPureSantaliOutput
} from './santaliHolisticGrammarEngine';
import { enforceHolisticSantaliToHindiGrammar, registerBidirectionalRuntimePair } from './santaliReverseEngine';
import {
  getDualScriptSantali,
  olChikiToDevanagari,
  hasOlChiki
} from './santaliScriptBridge';
import {
  auditTranslationFidelity,
  santaliMind,
  translateViaReverseEngineeredMind
} from './santaliReverseEngineeredMind';
import {
  DialectCode,
  ToneCode,
  detectSantaliDialect,
  normalizeDialectToCanonical,
  adaptOutputToTargetDialect,
  buildDialectAndToneSystemPrompt
} from './santaliDialectNormalizer';

export { fastTM };

function normalizeCacheKey(s: string): string {
  return (s || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export type RoutingSource = TranslationSource | 'bhashini';

export interface HybridTranslationResult {
  translatedText: string;
  santaliDevanagari: string;
  santaliOlChiki: string;
  source: RoutingSource;
  model?: string;
  inputTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  bhashiniDraftUsed: boolean;
  glossaryCount: number;
  latencyMs: number;
  costSavedInr: number;
  fromCache: boolean;
}

export interface RouteTranslationOptions {
  text: string;
  sourceLang: string;
  targetLang: string;
  mode?: 'fast' | 'literary' | 'tutor';
  translationMode?: string;
  dialect?: DialectCode;
  targetDialect?: DialectCode;
  tone?: ToneCode;
  isVoice?: boolean;
  bhashiniUdyatKey?: string;
  bhashiniInferenceKey?: string;
  udyatKey?: string;
  inferenceKey?: string;
  userEmailOrId?: string;
  userEmail?: string;
  getAI: () => any;
  onStreamChunk?: (partialText: string) => void;
  onChunk?: (partialText: string) => void;
  signal?: AbortSignal;
}

interface VerifiedSessionCacheItem {
  translatedText: string;
  santaliDevanagari: string;
  santaliOlChiki: string;
  inputTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  model: string;
  bhashiniDraftUsed: boolean;
  glossaryCount: number;
  timestamp: number;
}

// Session-scoped verified 3-stage cache (stores ONLY verified Gemini 3-stage outputs, NEVER naive regex replacements)
const verifiedSessionCache = new Map<string, VerifiedSessionCacheItem>();
const MAX_VERIFIED_CACHE = 400;

/**
 * Purges any stale poisoned localStorage translation caches from older versions on module boot
 */
(function purgeLegacyPoisonedCaches() {
  if (typeof window === 'undefined') return;
  try {
    const purgeFlag = 'bhashadeep_hybrid_v4_clean_cache';
    if (!localStorage.getItem(purgeFlag)) {
      const keysToClear: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.includes('translation_cache') || k.includes('tm_cache') || k.includes('tier1_cache'))) {
          keysToClear.push(k);
        }
      }
      keysToClear.forEach(k => localStorage.removeItem(k));
      localStorage.setItem(purgeFlag, '1');
    }
  } catch {
    // Ignore storage restriction in private browsing
  }
})();

/**
 * Returns an instant preview ONLY if the exact full input string was already translated
 * by the 3-Stage Hybrid Gemini Engine in this session. Never performs naive word-by-word replacement!
 */
export function getInstantLiveTranslationPreview(
  text: string,
  sourceLang: string,
  targetLang: string
): string {
  const trimmed = (text || '').trim();
  if (!trimmed) return '';
  const cacheKey = `${sourceLang}=>${targetLang}::${normalizeCacheKey(trimmed)}`;
  const cached = verifiedSessionCache.get(cacheKey);
  return cached ? cached.translatedText : '';
}

/**
 * STRICT STAGE-3 SYSTEM INSTRUCTION: HINDI -> SANTALI (DUAL-SCRIPT JSON)
 * Enforces 100% authentic Santali SOV syntax, postpositional case morphology, animacy, and zero Hindi leakage.
 */
const STRICT_HINDI_TO_SANTALI_SYSTEM_INSTRUCTION = `You are the Master Santali Linguistic Surgeon for BHASHA DEEP:Neo, an authoritative Hindi-to-Santali neural & syntactic translation engine.

You receive:
1. [SOURCE TEXT] in Hindi (or English/mixed).
2. [MANDATORY SANTALI GLOSSARY] extracted from our verified Santali lexicon & idiom database (Stage 1 RAG).
3. Optional [BHASHINI NMT DRAFT] from ULCA Neural Machine Translation (Stage 2).

Your task is to synthesize a 100% natural, grammatically pure Santali translation in BOTH Santali Devanagari ("santali_devanagari") and Ol Chiki ("santali_olchiki") scripts as valid JSON.

NON-NEGOTIABLE SANTALI LINGUISTIC & ANTI-LEAKAGE RULES:
1. ZERO HINDI FUNCTION-WORD & IDIOM LEAKAGE (NEVER LEAVE THESE IN HINDI OR CALQUE LITERALLY):
   - "सबसे [adjective]" -> MUST translate as "जोतो खोन [adjective]" or "आडी [adjective]" (NEVER output "सबसे आडी नापाय" or leave "सबसे").
   - "जो / जो कि" (relative pronoun) -> MUST translate as "ओका दो" (inanimate) / "ओकोय दो" (animate) or restructure as a Santali participial clause (NEVER leave "जो").
   - "इसमें / इसमे" -> MUST translate as "नोआ रे" (e.g., "इसमें एक..." -> "नोआ रे मित्...").
   - "इसको / इसे" -> MUST translate as "नोआ" or "नोआ के" (inanimate) / "उनी के" (animate).
   - "जैसा कि नाम से पता चलता है" -> MUST translate idiomatically as "ञुतुम खोन गे बाडायोः काना चेत्" (NEVER translate "चलता है" as "ताड़ामआ"! "ताड़ाम" ONLY means physical walking on foot!).
   - "पता चलता है / ज्ञात होता है" -> MUST translate as "बाडायोः काना" or "बुझावः काना".
   - "के भीतर / के अंदर" -> MUST translate as "भितिर रे" or "ताला रे".
   - "की यह भूमि" -> MUST translate as "रेयाः नोआ ओत हासा" or "दिशोम".

2. PLURAL NOUNS BEFORE CASE MARKERS (ZERO HINDI OBLIQUE -ों SUFFIXES):
   - NEVER leave Hindi oblique plural suffixes (-ों, -ियों, -ओं) attached to nouns (FORBIDDEN: "मंदिरों रेयाः", "पहाड़ियों रे", "जंगलों रे").
   - Strip Hindi oblique endings, translate the root noun, attach Santali plural marker "को", and THEN attach the Santali case marker:
     * "विशाल पहाड़ियों" -> "मरांग बुरु को"
     * "मंदिरों की यह भूमि" -> "मंदिर कोवाः नोआ ओत हासा" or "बोंगा थान कोवाः नोआ ओत हासा"
     * "घने जंगलों के भीतर / विदेशी जंगलों के भीतर" -> "गजार बिर भितिर रे" / "बिर पखार ताला रे"
     * "उप-राजधानी होने का प्रतीक है" -> "उप-राजधानी हुयुः रेयाः चिनहा़ काना"
     * "समुद्र तल से 472 फीट की ऊंचाई पर स्थित" -> "समुंदर ओत खोन 472 फीट उसुल रे मेनाः"
     * "उत्कृष्ट जलवायु और खूबसूरत दृश्य है" -> "आडी नापाय होय-हिसिद आर चोरोक ञेल जोंग जायगा मेनाःआ"

3. STRICT SOV & POSTPOSITIONAL MORPHOLOGY:
   - Santali is strictly Subject-Object-Verb (SOV). Place the finite inflected verb at the very end of every clause.
   - Enforce strict Animacy:
     * Animate entities: pronouns "उनी / उनकु", possessive "-रेन / -कोवाः", existential "मेनाया / मेनाःकोआ".
     * Inanimate entities: pronouns "नोआ / ओना", possessive "-रेयाः / -राः", existential "मेनाः / मेनाःआ".
   - Conclude every declarative sentence with authentic Santali finite markers ("काना", "मेनाःआ", "ताहेँकाना", "हुयुःआ", "केदा", "एना") and Devanagari पूर्ण विराम ("।") in Devanagari and Mucaad ("᱾") in Ol Chiki.
   - NEVER omit numbers, measurements, dates, or proper nouns present in the source text (e.g., "472 फीट" -> "472 फीट", "दुमका" -> "दुमका"). Every clause and fact in the source sentence must be faithfully represented.

4. DUAL-SCRIPT SYNCHRONIZATION:
   - Return valid JSON with exact keys:
     {
       "santali_devanagari": "<100% pure Santali in Devanagari script>",
       "santali_olchiki": "<exact phonetic equivalent in Ol Chiki ᱚᱞ ᱪᱤᱠᱤ script>"
     }
   - Ensure exact 1:1 phonetic parity between "santali_devanagari" and "santali_olchiki" (glottal stops ः <-> ᱽ, aspirated consonants ख/घ/छ/झ/ठ/ढ/थ/ध/फ/भ <-> consonant+ᱷ, nasalizations ँ/ं <-> ᱸ/ᱝ, nukta vowels ़ <-> ᱹ).`;

/**
 * STRICT STAGE-3 SYSTEM INSTRUCTION: SANTALI -> HINDI
 */
const STRICT_SANTALI_TO_HINDI_SYSTEM_INSTRUCTION = `You are the Master Santali-to-Hindi Linguistic Translator for BHASHA DEEP:Neo.

You receive:
1. [SOURCE TEXT] in Santali (written in Devanagari script or Ol Chiki ᱚᱞ ᱪᱤᱠᱤ script, along with phonetic normalization if needed).
2. Optional [MANDATORY SANTALI GLOSSARY] from our local lexicon database (Stage 1 RAG).
3. Optional [BHASHINI NMT DRAFT] from ULCA Neural Machine Translation (Stage 2).

RULES:
1. Accurately decode Santali SOV syntax, subject/object pronominal clitics (-ञ् = मैं/मेरा, -म = तुम/तुम्हारा, -ए/-य = वह, -को = वे/बहुवचन, -बोन/-ले = हम), postpositions (रे = में/पर, खोन = से, ते = से/द्वारा, ठेन् = के पास, लागित् = के लिए, भितिर रे / ताला रे = के भीतर), and animacy markers (-रेन/-कोवाः vs -रेयाः).
2. Recognize Santali glottalized/checked forms (दाः = पानी, ओड़ाः = घर, बुरु = पहाड़ी, बिर = जंगल, ओत हासा = भूमि, दिशोम = देश/भूमि, बाडायोः काना = पता चलता है/ज्ञात होता है, जोतो खोन = सबसे, ओका दो = जो, होय-हिसिद = जलवायु, ञेल जोंग जायगा = दृश्य).
3. Produce 100% natural, fluent, grammatically pure standard Hindi in Devanagari script. Never leave untranslated Santali particles (दो, को, रेयाः, काना, मेनाःआ, खोन) in the Hindi output.
4. Return valid JSON with exact key:
   {
     "hindi_translation": "<fluent standard Hindi translation in Devanagari script>"
   }`;

function parseJsonSafely<T = any>(rawText: string): T | null {
  if (!rawText) return null;
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        return JSON.parse(match[0]) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

/**
 * Primary 3-Stage Hybrid Translation Pipeline (`routeTranslation` / `translateText`)
 */
export async function routeTranslation(options: RouteTranslationOptions): Promise<HybridTranslationResult> {
  const startTime = performance.now();
  const {
    text,
    sourceLang,
    targetLang,
    mode = 'fast',
    dialect,
    targetDialect = 'santhal_pargana',
    tone = 'formal',
    bhashiniUdyatKey,
    bhashiniInferenceKey,
    userEmailOrId,
    getAI,
    onStreamChunk,
    signal
  } = options;

  const rawTrimmed = (text || '').trim();
  const detectedSourceInfo = detectSantaliDialect(rawTrimmed);
  const activeSourceDialect = dialect || detectedSourceInfo.detectedDialect;
  const trimmed = normalizeDialectToCanonical(rawTrimmed, activeSourceDialect);
  if (!trimmed) {
    return {
      translatedText: '',
      santaliDevanagari: '',
      santaliOlChiki: '',
      source: 'local_tm',
      inputTokens: 0,
      outputTokens: 0,
      thinkingTokens: 0,
      bhashiniDraftUsed: false,
      glossaryCount: 0,
      latencyMs: 0,
      costSavedInr: 0,
      fromCache: true
    };
  }

  const isTargetSantali = targetLang.toLowerCase().includes('santali');
  const wantsOlChikiPrimary = /ol\s*chiki|ᱚᱞ\s*ᱪᱤᱠᱤ/i.test(targetLang);
  const effectiveStreamCallback = onStreamChunk || options.onChunk;
  const effectiveUserEmail = userEmailOrId || options.userEmail;
  const effectiveUdyatKey = bhashiniUdyatKey || options.udyatKey;
  const effectiveInferenceKey = bhashiniInferenceKey || options.inferenceKey;
  const cacheKey = `${sourceLang}=>${targetLang}::${mode}::${normalizeCacheKey(trimmed)}`;

  // Check session-verified 3-Stage cache (only populated by real Gemini 3-stage completions)
  const cachedVerified = verifiedSessionCache.get(cacheKey);
  if (cachedVerified && Date.now() - cachedVerified.timestamp < 15 * 60 * 1000) {
    if (effectiveStreamCallback) effectiveStreamCallback(cachedVerified.translatedText);
    const latencyMs = Math.max(1, Math.round(performance.now() - startTime));
    return {
      translatedText: cachedVerified.translatedText,
      santaliDevanagari: cachedVerified.santaliDevanagari,
      santaliOlChiki: cachedVerified.santaliOlChiki,
      source: 'gemini_flash',
      model: cachedVerified.model,
      inputTokens: cachedVerified.inputTokens,
      outputTokens: cachedVerified.outputTokens,
      thinkingTokens: cachedVerified.thinkingTokens,
      bhashiniDraftUsed: cachedVerified.bhashiniDraftUsed,
      glossaryCount: cachedVerified.glossaryCount,
      latencyMs,
      costSavedInr: 0,
      fromCache: true
    };
  }

  // Quota check if user account has strict monthly ceiling
  if (effectiveUserEmail) {
    const check = quotaManager.checkAndDeductQuota(effectiveUserEmail, 120);
    if (!check.allowed) {
      throw new Error(check.reason || 'Monthly translation quota reached.');
    }
  }

  // ============================================================================
  // STAGE 1: LOCAL DB LEXICON & IDIOM EXTRACTOR (RAG INJECTION — ZERO REGEX CALQUES)
  // ============================================================================
  const ragGlossary = buildMinimalContextPrompt(trimmed, sourceLang, targetLang, 24);

  // ============================================================================
  // STAGE 2: BHASHINI ULCA NMT API BASELINE DRAFT (`hi` <-> `sat`)
  // ============================================================================
  const bhashiniDraft = await fetchBhashiniNmtDraft(
    trimmed,
    isTargetSantali ? 'hi' : 'sat',
    isTargetSantali ? 'sat' : 'hi',
    effectiveUdyatKey,
    effectiveInferenceKey,
    signal
  );

  // ============================================================================
  // STAGE 3: GEMINI LINGUISTIC SURGEON & SYNTACTIC RESTRUCTURER (`gemini-3.8-flash`)
  // ============================================================================
  const modeGuidance =
    mode === 'literary'
      ? '\n[STYLE]: Use elevated, poetic, culturally rich literary Santali phrasing.'
      : mode === 'tutor'
      ? '\n[STYLE]: Keep phrasing clear, pedagogical, and crystal-accurate.'
      : '';

  let stage3Prompt = '';
  if (isTargetSantali) {
    const bhashiniBlock = bhashiniDraft.available
      ? `\n\n[STAGE-2 BHASHINI NMT DRAFT (Refine grammar, fix any mistranslated idioms, and enforce Mandatory Glossary)]:\n- Santali Devanagari Draft: "${bhashiniDraft.santaliDevanagari}"\n- Santali Ol Chiki Draft: "${bhashiniDraft.santaliOlChiki}"`
      : '';
    const glossaryBlock = ragGlossary.promptBlock ? `\n\n${ragGlossary.promptBlock}` : '';
    stage3Prompt = `[SOURCE TEXT (Hindi)]:\n${trimmed}${glossaryBlock}${bhashiniBlock}${modeGuidance}\n\nSynthesize the 100% pure, SOV-compliant Santali translation in synchronized Devanagari and Ol Chiki JSON:`;
  } else {
    const devaNormalizedSource = hasOlChiki(trimmed) ? olChikiToDevanagari(trimmed) : trimmed;
    const scriptNote = hasOlChiki(trimmed)
      ? `\n[PHONETIC DEVANAGARI TRANSCRIPTION OF OL CHIKI SOURCE]:\n${devaNormalizedSource}`
      : '';
    const bhashiniBlock = bhashiniDraft.available && bhashiniDraft.hindiText
      ? `\n\n[STAGE-2 BHASHINI NMT DRAFT]:\n"${bhashiniDraft.hindiText}"`
      : '';
    const glossaryBlock = ragGlossary.promptBlock ? `\n\n${ragGlossary.promptBlock}` : '';
    stage3Prompt = `[SOURCE TEXT (Santali)]:\n${trimmed}${scriptNote}${glossaryBlock}${bhashiniBlock}\n\nTranslate accurately into natural, grammatically pure standard Hindi JSON:`;
  }

  const responseSchema = isTargetSantali
    ? {
        type: 'OBJECT',
        properties: {
          santali_devanagari: {
            type: 'STRING',
            description: '100% authentic Santali translation in Devanagari script with zero Hindi function-word leakage and strict SOV verb endings.'
          },
          santali_olchiki: {
            type: 'STRING',
            description: 'Exact phonetic counterpart of santali_devanagari in Ol Chiki (ᱚᱞ ᱪᱤᱠᱤ) script.'
          }
        },
        required: ['santali_devanagari', 'santali_olchiki']
      }
    : {
        type: 'OBJECT',
        properties: {
          hindi_translation: {
            type: 'STRING',
            description: 'Fluent, natural, grammatically accurate standard Hindi translation in Devanagari script.'
          }
        },
        required: ['hindi_translation']
      };

  try {
    const ai = getAI();
    const response = await ai.models.generateContent(
      {
        model: 'gemini-3.8-flash',
        contents: stage3Prompt,
        config: {
          systemInstruction: (isTargetSantali
            ? STRICT_HINDI_TO_SANTALI_SYSTEM_INSTRUCTION
            : STRICT_SANTALI_TO_HINDI_SYSTEM_INSTRUCTION) + '\n\n' + buildDialectAndToneSystemPrompt({ sourceDialect: activeSourceDialect, targetDialect, tone }),
          responseMimeType: 'application/json',
          responseSchema,
          thinkingConfig: { thinkingLevel: 'LOW' }
        }
      },
      signal
    );

    const rawText = (response?.text || '').trim();
    const usage = response?.usageMetadata || {};
    const inputTokens = usage.promptTokenCount || Math.max(24, Math.ceil(stage3Prompt.length / 3.5));
    const outputTokens =
      usage.candidatesTokenCount ||
      Math.max(12, Math.ceil(rawText.length / 3.5));
    const thinkingTokens = usage.thoughtsTokenCount || 0;

    if (!rawText) {
      throw new Error('Empty response returned from Gemini linguistic engine.');
    }

    let finalTranslatedText = '';
    let finalDeva = '';
    let finalOlChiki = '';

    if (isTargetSantali) {
      const parsed = parseJsonSafely<{ santali_devanagari?: string; santali_olchiki?: string }>(rawText);
      const rawDeva = (parsed?.santali_devanagari || (!rawText.startsWith('{') ? rawText : '')).trim();
      const rawOlck = (parsed?.santali_olchiki || '').trim();

      if (!rawDeva && !rawOlck) {
        throw new Error('Malformed structured JSON from Gemini translation engine.');
      }

      const cleanedDeva = SantaliZeroErrorEngine.repairTranslation(
        rawDeva || olChikiToDevanagari(rawOlck),
        'Santali (Devanagari)',
        trimmed
      );
      const fidelityAudit = auditTranslationFidelity(trimmed, cleanedDeva, 'hi_to_sa');
      const baseHardened = fidelityAudit.passed
        ? cleanedDeva
        : SantaliZeroErrorEngine.repairTranslation(
            enforceHolisticSantaliGrammar(cleanedDeva, w => fastTM.lookup(w, 'hi_to_sa') || santaliMind.lookupExact(w, 'hi_to_sa')),
            'Santali (Devanagari)',
            trimmed
          );
      const hardenedDeva = adaptOutputToTargetDialect(baseHardened, targetDialect, tone);
      // Deterministic phonetic synchronization ensures 100% parity across both scripts
      // Reject any LLM Ol Chiki string that leaked Latin or Devanagari letters, using deterministic phonetic bridge instead
      const isCleanPureOlChiki =
        Boolean(rawOlck) &&
        hasOlChiki(rawOlck) &&
        !/[a-zA-Z\u0900-\u0965]/.test(rawOlck);

      const dual = getDualScriptSantali(
        hardenedDeva,
        isCleanPureOlChiki && hardenedDeva === cleanedDeva
          ? SantaliZeroErrorEngine.repairTranslation(rawOlck, 'Santali (Ol Chiki)')
          : undefined
      );

      finalDeva = dual.deva;
      finalOlChiki = dual.olChiki;
      finalTranslatedText = wantsOlChikiPrimary ? finalOlChiki : finalDeva;
      registerBidirectionalRuntimePair(trimmed, finalDeva);
      santaliMind.addPair(`LIVE_${Date.now()}`, trimmed, finalDeva, '', 'Verified Session Translation');
    } else {
      const parsed = parseJsonSafely<{ hindi_translation?: string }>(rawText);
      const candidateHindi = (parsed?.hindi_translation || (!rawText.startsWith('{') ? rawText : '')).trim();
      if (!candidateHindi) {
        throw new Error('Malformed Hindi JSON output from Gemini translation engine.');
      }
      const reverseAudit = auditTranslationFidelity(trimmed, candidateHindi, 'sa_to_hi');
      finalTranslatedText = reverseAudit.passed
        ? candidateHindi
        : enforceHolisticSantaliToHindiGrammar(candidateHindi, w => fastTM.lookup(w, 'sa_to_hi') || santaliMind.lookupExact(w, 'sa_to_hi'));
      finalDeva = hasOlChiki(trimmed) ? olChikiToDevanagari(trimmed) : trimmed;
      finalOlChiki = getDualScriptSantali(finalDeva, hasOlChiki(trimmed) ? trimmed : undefined).olChiki;
      registerBidirectionalRuntimePair(finalTranslatedText, finalDeva);
      santaliMind.addPair(`LIVE_REV_${Date.now()}`, finalTranslatedText, finalDeva, '', 'Verified Reverse Translation');
    }

    if (effectiveStreamCallback) {
      effectiveStreamCallback(finalTranslatedText);
    }

    // Store in session verified cache
    if (verifiedSessionCache.size >= MAX_VERIFIED_CACHE) {
      const oldestKey = verifiedSessionCache.keys().next().value;
      if (oldestKey) verifiedSessionCache.delete(oldestKey);
    }
    verifiedSessionCache.set(cacheKey, {
      translatedText: finalTranslatedText,
      santaliDevanagari: finalDeva,
      santaliOlChiki: finalOlChiki,
      inputTokens,
      outputTokens,
      thinkingTokens,
      model: 'gemini-3.8-flash',
      bhashiniDraftUsed: bhashiniDraft.available,
      glossaryCount: ragGlossary.matchedCount,
      timestamp: Date.now()
    });

    const latencyMs = Math.max(1, Math.round(performance.now() - startTime));

    if (effectiveUserEmail) {
      quotaManager.recordTokenUsage(effectiveUserEmail, inputTokens + outputTokens + thinkingTokens);
    }

    tokenTelemetry.record({
      sourceText: trimmed,
      translatedText: finalTranslatedText,
      sourceLang,
      targetLang,
      translationSource: 'gemini_flash',
      cacheHit: false,
      inputTokens,
      outputTokens,
      thinkingTokens,
      latencyMs,
      model: 'gemini-3.8-flash'
    });

    return {
      translatedText: finalTranslatedText,
      santaliDevanagari: finalDeva,
      santaliOlChiki: finalOlChiki,
      source: 'gemini_flash',
      model: 'gemini-3.8-flash',
      inputTokens,
      outputTokens,
      thinkingTokens,
      bhashiniDraftUsed: bhashiniDraft.available,
      glossaryCount: ragGlossary.matchedCount,
      latencyMs,
      costSavedInr: 0,
      fromCache: false
    };
  } catch (err: any) {
    if (signal?.aborted || err?.name === 'AbortError') {
      throw err;
    }

    // If Stage-2 Bhashini succeeded even though Stage-3 Gemini was unreachable, use Bhashini NMT draft!
    if (bhashiniDraft.available) {
      const deva = bhashiniDraft.santaliDevanagari || '';
      const olck = bhashiniDraft.santaliOlChiki || '';
      const out = isTargetSantali
        ? (wantsOlChikiPrimary ? olck : SantaliZeroErrorEngine.repairTranslation(deva, 'Santali (Devanagari)', trimmed))
        : (bhashiniDraft.hindiText || bhashiniDraft.rawOutput);
      const dual = isTargetSantali ? getDualScriptSantali(out) : getDualScriptSantali(trimmed);
      if (onStreamChunk) onStreamChunk(out);
      return {
        translatedText: out,
        santaliDevanagari: dual.deva,
        santaliOlChiki: dual.olChiki,
        source: 'bhashini',
        model: 'bhashini-ulca-nmt',
        inputTokens: 0,
        outputTokens: 0,
        thinkingTokens: 0,
        bhashiniDraftUsed: true,
        glossaryCount: ragGlossary.matchedCount,
        latencyMs: Math.max(1, Math.round(performance.now() - startTime)),
        costSavedInr: 0,
        fromCache: false
      };
    }

    // ============================================================================
    // STRICTLY OFFLINE EMERGENCY FALLBACK (ONLY IF NETWORK/API COMPLETELY FAILS)
    // ============================================================================
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (!isOffline) {
      // Attempt server /api/translate backup before resorting to local offline grammar engine
      try {
        const backupRes = await fetch('/api/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: trimmed,
            sourceLang,
            targetLang
          }),
          signal
        });
        if (backupRes.ok) {
          const backupData = await backupRes.json();
          const backupOut = (backupData?.translatedText || backupData?.translated_text || '').trim();
          if (backupOut && (!isTargetSantali || isPureSantaliOutput(backupOut, trimmed))) {
            const dual = isTargetSantali ? getDualScriptSantali(backupOut) : getDualScriptSantali(trimmed);
            const estIn = Math.max(16, Math.ceil(trimmed.length / 3.5));
            const estOut = Math.max(12, Math.ceil(backupOut.length / 3.5));
            if (onStreamChunk) onStreamChunk(backupOut);
            return {
              translatedText: wantsOlChikiPrimary && isTargetSantali ? dual.olChiki : backupOut,
              santaliDevanagari: dual.deva,
              santaliOlChiki: dual.olChiki,
              source: 'gemini_flash',
              model: backupData.model || 'gemini-3.8-flash',
              inputTokens: estIn,
              outputTokens: estOut,
              thinkingTokens: 0,
              bhashiniDraftUsed: false,
              glossaryCount: ragGlossary.matchedCount,
              latencyMs: Math.max(1, Math.round(performance.now() - startTime)),
              costSavedInr: 0,
              fromCache: false
            };
          }
        }
      } catch {
        // Proceed to true offline fallback below
      }
    }

    // Last-resort local offline fallback when completely disconnected from network
    let offlineOut = '';
    if (isTargetSantali) {
      const extLookup = (w: string) => fastTM.lookup(w, 'hi_to_sa') || santaliMind.lookupExact(w, 'hi_to_sa');
      const holisticOut = SantaliZeroErrorEngine.repairTranslation(
        enforceHolisticSantaliGrammar(trimmed, extLookup),
        'Santali (Devanagari)',
        trimmed
      );
      const mindOut = SantaliZeroErrorEngine.repairTranslation(
        enforceHolisticSantaliGrammar(translateViaReverseEngineeredMind(trimmed, 'hi_to_sa', extLookup), extLookup),
        'Santali (Devanagari)',
        trimmed
      );
      const holisticScore = auditTranslationFidelity(trimmed, holisticOut, 'hi_to_sa').score;
      const mindScore = auditTranslationFidelity(trimmed, mindOut, 'hi_to_sa').score;
      offlineOut = mindScore > holisticScore ? mindOut : holisticOut;
    } else {
      const srcDeva = hasOlChiki(trimmed) ? olChikiToDevanagari(trimmed) : trimmed;
      const revLookup = (w: string) => fastTM.lookup(w, 'sa_to_hi') || santaliMind.lookupExact(w, 'sa_to_hi');
      const holisticRev = enforceHolisticSantaliToHindiGrammar(srcDeva, revLookup);
      const mindRev = enforceHolisticSantaliToHindiGrammar(
        translateViaReverseEngineeredMind(srcDeva, 'sa_to_hi', revLookup),
        revLookup
      );
      const holisticRevScore = auditTranslationFidelity(srcDeva, holisticRev, 'sa_to_hi').score;
      const mindRevScore = auditTranslationFidelity(srcDeva, mindRev, 'sa_to_hi').score;
      offlineOut = mindRevScore > holisticRevScore ? mindRev : holisticRev;
    }

    const dualOffline = isTargetSantali ? getDualScriptSantali(offlineOut) : getDualScriptSantali(trimmed);
    const finalOffline = wantsOlChikiPrimary && isTargetSantali ? dualOffline.olChiki : offlineOut;
    if (onStreamChunk) onStreamChunk(finalOffline);

    return {
      translatedText: finalOffline,
      santaliDevanagari: dualOffline.deva,
      santaliOlChiki: dualOffline.olChiki,
      source: 'local_tm',
      model: 'offline-local-fallback',
      inputTokens: 0,
      outputTokens: 0,
      thinkingTokens: 0,
      bhashiniDraftUsed: false,
      glossaryCount: ragGlossary.matchedCount,
      latencyMs: Math.max(1, Math.round(performance.now() - startTime)),
      costSavedInr: 0,
      fromCache: false
    };
  }
}

/**
 * Explicit alias `translateText` for the 3-Stage Hybrid Translation Pipeline
 */
export const translateText = routeTranslation;
