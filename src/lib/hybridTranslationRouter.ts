/**
 * 3-STAGE HYBRID TRANSLATION PIPELINE (BHASHA DEEP-Neo)
 *
 * Stage 0: High-Precision Language & Script Detection (`detectInputLanguage`)
 *          - Automatically recognizes written Santhal Pargana Santali (Devanagari, Sameer, informal mobile,
 *            Ol Chiki, or Roman Santali) vs Hindi vs English.
 *          - Prevents source corruption: NEVER applies Santali normalization to Hindi input!
 * Stage 1: Santhal Pargana (Utrahi) Contextual Glossary, Parallel Sentences & Clitic Decoder (RAG)
 * Stage 2: Bhashini ULCA NMT API Baseline Draft (`hi` <-> `sat`)
 * Stage 3: Gemini 4 Flash (`gemini-4-hydrogen`) Linguistic Surgeon & Syntactic Restructurer
 *          with unified, contradiction-free Santhal Pargana system instructions + optional Stage-3B
 *          targeted neural refinement if leakage is detected (NEVER overwrites neural output with crude regexes!).
 */

import { fastTM } from './translationPipeline';
import { attachUserIdentityHeaders } from './currentUserIdentity';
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
import {
  buildSanthalParganaUnderstandingHints,
  buildUnifiedSanthalParganaSystemInstruction,
  lookupSanthalParganaExact,
  resolveSanthalParganaDirection
} from './santhalParganaEngine';
import { applySameerSurgeonGate } from './domanSahuSameerUtrahiRules';

export { fastTM };

const PRIMARY_GEMINI_MODEL = 'gemini-4-hydrogen';

function normalizeCacheKey(s: string): string {
  return (s || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export type RoutingSource = TranslationSource | 'bhashini';

export interface HybridTranslationResult {
  translatedText: string;
  santaliDevanagari: string;
  santaliOlChiki: string;
  detectedSourceLang?: string;
  effectiveTargetLang?: string;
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
  detectedSourceLang?: string;
  effectiveTargetLang?: string;
  inputTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  model: string;
  bhashiniDraftUsed: boolean;
  glossaryCount: number;
  timestamp: number;
}

const verifiedSessionCache = new Map<string, VerifiedSessionCacheItem>();
const MAX_VERIFIED_CACHE = 400;

/**
 * Purges any stale poisoned localStorage translation caches from older versions on module boot
 */
(function purgeLegacyPoisonedCaches() {
  if (typeof window === 'undefined') return;
  try {
    const purgeFlag = 'bhashadeep_sameer_v6_surgeon';
    if (!localStorage.getItem(purgeFlag)) {
      const keysToClear: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.includes('translation_cache') || k.includes('tm_cache') || k.includes('tier1_cache') || k.includes('bhashadeep_hybrid_v') || k.includes('bhashadeep_sameer'))) {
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

export function getInstantLiveTranslationPreview(
  text: string,
  sourceLang: string,
  targetLang: string
): string {
  const trimmed = (text || '').trim();
  if (!trimmed) return '';
  const cacheKey = `${sourceLang}=>${targetLang}::fast::${normalizeCacheKey(trimmed)}`;
  const cached = verifiedSessionCache.get(cacheKey);
  return cached ? cached.translatedText : '';
}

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
  if (!rawTrimmed) {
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

  // ============================================================================
  // STAGE 0: HIGH-PRECISION LANGUAGE DETECTION & SAFE DIRECTION RESOLUTION
  // ============================================================================
  // Delegates to the SAME heuristic server.ts's /api/translate uses (resolveSanthalParganaDirection
  // in santhalParganaEngine.ts) — this was previously reimplemented independently here and on
  // the server, risking the two resolving a different direction for identical input depending
  // on which endpoint served the request.
  const directionResolution = resolveSanthalParganaDirection(rawTrimmed, sourceLang, targetLang);
  const langDetection = directionResolution.langDetection;
  const srcLower = (sourceLang || 'auto detect').toLowerCase();

  let effectiveSourceLang = directionResolution.effectiveSourceLang;
  let effectiveTargetLang = directionResolution.effectiveTargetLang;
  let isTargetSantali = directionResolution.isTargetSantali;

  const inputIsSantali = !isTargetSantali || langDetection.isSantali || srcLower.includes('santali');
  const detectedSourceInfo = inputIsSantali
    ? detectSantaliDialect(rawTrimmed)
    : { detectedDialect: 'santhal_pargana' as DialectCode, confidence: 0.95, markersFound: ['hindi_or_en_source'] };
  const activeSourceDialect = dialect || detectedSourceInfo.detectedDialect;

  // CRITICAL FIX: NEVER run Santali dialect normalization on Hindi or English input!
  const trimmed =
    inputIsSantali && langDetection.language === 'santali_deva'
      ? normalizeDialectToCanonical(rawTrimmed, activeSourceDialect)
      : rawTrimmed;

  const wantsOlChikiPrimary = isTargetSantali && /ol\s*chiki|ᱚᱞ\s*ᱪᱤᱠᱤ/i.test(effectiveTargetLang);
  const effectiveStreamCallback = onStreamChunk || options.onChunk;
  const effectiveUserEmail = userEmailOrId || options.userEmail;
  const effectiveUdyatKey = bhashiniUdyatKey || options.udyatKey;
  const effectiveInferenceKey = bhashiniInferenceKey || options.inferenceKey;
  const cacheKey = `${effectiveSourceLang}=>${effectiveTargetLang}::${mode}::${tone}::${normalizeCacheKey(trimmed)}`;

  // Check session-verified 3-Stage cache
  const cachedVerified = verifiedSessionCache.get(cacheKey);
  if (cachedVerified && Date.now() - cachedVerified.timestamp < 15 * 60 * 1000) {
    if (effectiveStreamCallback) effectiveStreamCallback(cachedVerified.translatedText);
    const latencyMs = Math.max(1, Math.round(performance.now() - startTime));
    return {
      translatedText: cachedVerified.translatedText,
      santaliDevanagari: cachedVerified.santaliDevanagari,
      santaliOlChiki: cachedVerified.santaliOlChiki,
      detectedSourceLang: cachedVerified.detectedSourceLang || effectiveSourceLang,
      effectiveTargetLang: cachedVerified.effectiveTargetLang || effectiveTargetLang,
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
  // STAGE 1: SANTHAL PARGANA LEXICON, PARALLEL EXAMPLES & CLITIC DECODER (RAG)
  // ============================================================================
  const ragGlossary = buildMinimalContextPrompt(trimmed, effectiveSourceLang, effectiveTargetLang, 24);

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
  // STAGE 3: GEMINI 4 FLASH (`gemini-4-hydrogen`) SANTHAL PARGANA LINGUISTIC ENGINE
  // ============================================================================
  const modeGuidance =
    mode === 'literary'
      ? '\n[STYLE]: Use elevated, poetic, culturally rich Santhal Pargana literary phrasing.'
      : mode === 'tutor'
      ? '\n[STYLE]: Keep phrasing clear, pedagogical, and crystal-accurate for students and teachers.'
      : '';

  const direction: 'hi_to_sa' | 'sa_to_hi' = isTargetSantali ? 'hi_to_sa' : 'sa_to_hi';
  const unifiedSystemInstruction =
    buildUnifiedSanthalParganaSystemInstruction(direction, { tone, mode }) +
    '\n\n' +
    buildDialectAndToneSystemPrompt({ sourceDialect: activeSourceDialect, targetDialect, tone });

  let stage3Prompt = '';
  if (isTargetSantali) {
    const bhashiniBlock = bhashiniDraft.available
      ? `\n\n[STAGE-2 BHASHINI NMT DRAFT (Use only as a loose reference; fix all Hindi borrowings, bad idioms, and grammar)]:\n- Santali Devanagari Draft: "${bhashiniDraft.santaliDevanagari}"\n- Santali Ol Chiki Draft: "${bhashiniDraft.santaliOlChiki}"`
      : '';
    const glossaryBlock = ragGlossary.promptBlock ? `\n\n${ragGlossary.promptBlock}` : '';
    stage3Prompt = `[SOURCE TEXT (${effectiveSourceLang})]:\n${trimmed}${glossaryBlock}${bhashiniBlock}${modeGuidance}\n\nTranslate into 100% authentic Santhal Pargana (Utrahi) Santali in synchronized Devanagari and Ol Chiki JSON:`;
  } else {
    const devaNormalizedSource = hasOlChiki(trimmed) ? olChikiToDevanagari(trimmed) : trimmed;
    const scriptNote = hasOlChiki(trimmed)
      ? `\n[PHONETIC DEVANAGARI TRANSCRIPTION OF OL CHIKI SOURCE]:\n${devaNormalizedSource}`
      : langDetection.language === 'santali_roman'
      ? `\n[NOTE]: The source text is Romanized Santhal Pargana Santali. Decode every Santali word, clitic, and tense accurately.`
      : '';
    const extraHints = buildSanthalParganaUnderstandingHints(devaNormalizedSource);
    const hintsBlock = extraHints && !ragGlossary.promptBlock.includes('[SANTHAL PARGANA MORPHOLOGY')
      ? `\n\n[SANTHAL PARGANA CLITIC & LEXICAL HINTS]:\n- ${extraHints}`
      : '';
    const bhashiniBlock = bhashiniDraft.available && bhashiniDraft.hindiText
      ? `\n\n[STAGE-2 BHASHINI NMT DRAFT]:\n"${bhashiniDraft.hindiText}"`
      : '';
    const glossaryBlock = ragGlossary.promptBlock ? `\n\n${ragGlossary.promptBlock}` : '';
    stage3Prompt = `[SOURCE TEXT (Santhal Pargana Santali)]:\n${trimmed}${scriptNote}${glossaryBlock}${hintsBlock}${bhashiniBlock}\n\nTranslate accurately into natural, fluent, grammatically pure standard Hindi JSON:`;
  }

  const responseSchema = isTargetSantali
    ? {
        type: 'OBJECT',
        properties: {
          santali_devanagari: {
            type: 'STRING',
            description: '100% authentic Santhal Pargana (Utrahi) Santali translation in Devanagari script with zero Hindi function-word leakage and strict SOV verb endings.'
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
        model: PRIMARY_GEMINI_MODEL,
        contents: stage3Prompt,
        config: {
          systemInstruction: unifiedSystemInstruction,
          responseMimeType: 'application/json',
          responseSchema,
          thinkingConfig: { thinkingLevel: 'MEDIUM' }
        }
      },
      signal
    );

    const rawText = (response?.text || '').trim();
    const usage = response?.usageMetadata || {};
    let inputTokens = usage.promptTokenCount || Math.max(24, Math.ceil(stage3Prompt.length / 3.5));
    let outputTokens = usage.candidatesTokenCount || Math.max(12, Math.ceil(rawText.length / 3.5));
    let thinkingTokens = usage.thoughtsTokenCount || 0;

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

      // Canonical finalize pipeline: repair -> Doman Sahu 'Sameer' surgical gate -> compliance
      // audit. `registerPair: false` because the eventual runtime-pair registration below
      // happens AFTER STAGE-3B refinement + dialect/tone adaptation, on the text actually
      // shown to the user — registering this intermediate draft too would teach the mind a
      // pair that's about to be superseded.
      const initialFinalize = SantaliZeroErrorEngine.finalizeSantaliTranslation(
        rawDeva || olChikiToDevanagari(rawOlck),
        trimmed,
        { targetLang: 'Santali (Devanagari)', registerPair: false }
      );
      let cleanedDeva = initialFinalize.text;
      let refinedOlck = rawOlck;

      // STAGE-3B: If either the generic fidelity audit OR the Dr. Doman Sahu 'Sameer' standard
      // compliance audit catches genuine issues, run a targeted Gemini 4 Flash refinement pass
      // — NEVER feed Santali output back into the Hindi regex engine!
      const fidelityAudit = auditTranslationFidelity(trimmed, cleanedDeva, 'hi_to_sa');
      if (!initialFinalize.audit.passed && initialFinalize.audit.issues.length > 0) {
        for (const issue of initialFinalize.audit.issues) {
          if (!fidelityAudit.issues.includes(issue)) fidelityAudit.issues.push(issue);
        }
        fidelityAudit.passed = false;
      }
      if (!fidelityAudit.passed && fidelityAudit.issues.length > 0 && !signal?.aborted) {
        try {
          const refinePrompt = `Original Hindi: "${trimmed}"
Draft Santhal Pargana Santali: "${cleanedDeva}"
Detected Issues to Fix: ${fidelityAudit.issues.join('; ')}

Fix ONLY the Hindi borrowings, oblique -ों suffixes, or grammatical issues so the output is 100% pure, authentic Santhal Pargana (Utrahi) Santali while preserving the exact meaning. Return JSON with "santali_devanagari" and "santali_olchiki".`;

          const refineRes = await ai.models.generateContent(
            {
              model: PRIMARY_GEMINI_MODEL,
              contents: refinePrompt,
              config: {
                systemInstruction: unifiedSystemInstruction,
                responseMimeType: 'application/json',
                responseSchema,
                thinkingConfig: { thinkingLevel: 'LOW' }
              }
            },
            signal
          );
          const refRaw = (refineRes?.text || '').trim();
          const refParsed = parseJsonSafely<{ santali_devanagari?: string; santali_olchiki?: string }>(refRaw);
          if (refParsed?.santali_devanagari && refParsed.santali_devanagari.trim().length >= 2) {
            // Same canonical finalize pipeline as the initial draft — the refinement pass must
            // ALSO pass through the Doman Sahu 'Sameer' surgical gate; fixing Hindi leakage is
            // worthless if it reintroduces a forbidden visarga or unvoiced checked stop.
            const candidateRefined = SantaliZeroErrorEngine.finalizeSantaliTranslation(
              refParsed.santali_devanagari.trim(),
              trimmed,
              { targetLang: 'Santali (Devanagari)', registerPair: false }
            ).text;
            const refinedAudit = auditTranslationFidelity(trimmed, candidateRefined, 'hi_to_sa');
            if (refinedAudit.score >= fidelityAudit.score) {
              cleanedDeva = candidateRefined;
              if (refParsed.santali_olchiki) refinedOlck = refParsed.santali_olchiki.trim();
            }
            const refUsage = refineRes?.usageMetadata || {};
            inputTokens += refUsage.promptTokenCount || 0;
            outputTokens += refUsage.candidatesTokenCount || 0;
            thinkingTokens += refUsage.thoughtsTokenCount || 0;
          }
        } catch {
          // Keep the primary neural translation intact if refinement fails
        }
      }

      // Final Sameer-gate safety pass: dialect/tone adaptation substitutes dialectal word
      // forms and must not be allowed to silently reintroduce a forbidden visarga or unvoiced
      // checked stop that the gate above already eliminated.
      const hardenedDeva = applySameerSurgeonGate(adaptOutputToTargetDialect(cleanedDeva, targetDialect, tone));

      const isCleanPureOlChiki =
        Boolean(refinedOlck) &&
        hasOlChiki(refinedOlck) &&
        !/[a-zA-Z\u0900-\u0965]/.test(refinedOlck);

      const dual = getDualScriptSantali(
        hardenedDeva,
        isCleanPureOlChiki && hardenedDeva === cleanedDeva
          ? SantaliZeroErrorEngine.repairTranslation(refinedOlck, 'Santali (Ol Chiki)')
          : undefined
      );

      finalDeva = dual.deva;
      finalOlChiki = dual.olChiki;
      finalTranslatedText = wantsOlChikiPrimary ? finalOlChiki : finalDeva;
      registerBidirectionalRuntimePair(trimmed, finalDeva);
      santaliMind.addPair(`LIVE_${Date.now()}`, trimmed, finalDeva, '', 'Verified Santhal Pargana Translation');
    } else {
      const parsed = parseJsonSafely<{ hindi_translation?: string }>(rawText);
      let candidateHindi = (parsed?.hindi_translation || (!rawText.startsWith('{') ? rawText : '')).trim();
      if (!candidateHindi) {
        throw new Error('Malformed Hindi JSON output from Gemini translation engine.');
      }

      // STAGE-3B: If reverse fidelity audit catches untranslated Santali particles in Hindi output,
      // refine via Gemini 4 Flash instead of destroying fluent Hindi with naive token replacement!
      const reverseAudit = auditTranslationFidelity(trimmed, candidateHindi, 'sa_to_hi');
      if (!reverseAudit.passed && reverseAudit.issues.length > 0 && !signal?.aborted) {
        try {
          const refineRevPrompt = `Original Santhal Pargana Santali: "${trimmed}"
Draft Hindi Translation: "${candidateHindi}"
Detected Untranslated Santali Tokens/Issues: ${reverseAudit.issues.join('; ')}

Rewrite into 100% natural, fluent, standard Hindi with ZERO untranslated Santali particles left behind. Return JSON with "hindi_translation".`;

          const refineRes = await ai.models.generateContent(
            {
              model: PRIMARY_GEMINI_MODEL,
              contents: refineRevPrompt,
              config: {
                systemInstruction: unifiedSystemInstruction,
                responseMimeType: 'application/json',
                responseSchema,
                thinkingConfig: { thinkingLevel: 'LOW' }
              }
            },
            signal
          );
          const refParsed = parseJsonSafely<{ hindi_translation?: string }>((refineRes?.text || '').trim());
          if (refParsed?.hindi_translation && refParsed.hindi_translation.trim().length >= 2) {
            candidateHindi = refParsed.hindi_translation.trim();
            const refUsage = refineRes?.usageMetadata || {};
            inputTokens += refUsage.promptTokenCount || 0;
            outputTokens += refUsage.candidatesTokenCount || 0;
            thinkingTokens += refUsage.thoughtsTokenCount || 0;
          }
        } catch {
          // Keep the primary neural Hindi translation intact
        }
      }

      finalTranslatedText = candidateHindi;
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
      detectedSourceLang: effectiveSourceLang,
      effectiveTargetLang,
      inputTokens,
      outputTokens,
      thinkingTokens,
      model: PRIMARY_GEMINI_MODEL,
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
      sourceLang: effectiveSourceLang,
      targetLang: effectiveTargetLang,
      translationSource: 'gemini_flash',
      cacheHit: false,
      inputTokens,
      outputTokens,
      thinkingTokens,
      latencyMs,
      model: PRIMARY_GEMINI_MODEL
    });

    return {
      translatedText: finalTranslatedText,
      santaliDevanagari: finalDeva,
      santaliOlChiki: finalOlChiki,
      detectedSourceLang: effectiveSourceLang,
      effectiveTargetLang,
      source: 'gemini_flash',
      model: PRIMARY_GEMINI_MODEL,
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

    // If Stage-2 Bhashini succeeded even though Stage-3 Gemini was unreachable, use Bhashini NMT draft
    if (bhashiniDraft.available) {
      const deva = bhashiniDraft.santaliDevanagari || '';
      const olck = bhashiniDraft.santaliOlChiki || '';
      const out = isTargetSantali
        ? (wantsOlChikiPrimary ? olck : SantaliZeroErrorEngine.repairTranslation(deva, 'Santali (Devanagari)', trimmed))
        : (bhashiniDraft.hindiText || bhashiniDraft.rawOutput);
      const dual = isTargetSantali ? getDualScriptSantali(out) : getDualScriptSantali(trimmed);
      if (effectiveStreamCallback) effectiveStreamCallback(out);
      return {
        translatedText: out,
        santaliDevanagari: dual.deva,
        santaliOlChiki: dual.olChiki,
        detectedSourceLang: effectiveSourceLang,
        effectiveTargetLang,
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
    // SERVER BACKUP (/api/translate) BEFORE TRUE OFFLINE FALLBACK
    // ============================================================================
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (!isOffline) {
      try {
        const backupRes = await fetch('/api/translate', {
          method: 'POST',
          headers: attachUserIdentityHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            text: trimmed,
            sourceLang: effectiveSourceLang,
            targetLang: effectiveTargetLang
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
            const finalBackup = wantsOlChikiPrimary && isTargetSantali ? dual.olChiki : backupOut;
            if (effectiveStreamCallback) effectiveStreamCallback(finalBackup);
            return {
              translatedText: finalBackup,
              santaliDevanagari: dual.deva,
              santaliOlChiki: dual.olChiki,
              detectedSourceLang: effectiveSourceLang,
              effectiveTargetLang,
              source: 'gemini_flash',
              model: backupData.model || PRIMARY_GEMINI_MODEL,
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
    const exactSpOffline = lookupSanthalParganaExact(trimmed, direction);
    let offlineOut = exactSpOffline || '';

    if (!offlineOut) {
      if (isTargetSantali) {
        const extLookup = (w: string) =>
          lookupSanthalParganaExact(w, 'hi_to_sa') ||
          fastTM.lookup(w, 'hi_to_sa') ||
          santaliMind.lookupExact(w, 'hi_to_sa');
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
        const revLookup = (w: string) =>
          lookupSanthalParganaExact(w, 'sa_to_hi') ||
          fastTM.lookup(w, 'sa_to_hi') ||
          santaliMind.lookupExact(w, 'sa_to_hi');
        const holisticRev = enforceHolisticSantaliToHindiGrammar(srcDeva, revLookup);
        const mindRev = enforceHolisticSantaliToHindiGrammar(
          translateViaReverseEngineeredMind(srcDeva, 'sa_to_hi', revLookup),
          revLookup
        );
        const holisticRevScore = auditTranslationFidelity(srcDeva, holisticRev, 'sa_to_hi').score;
        const mindRevScore = auditTranslationFidelity(srcDeva, mindRev, 'sa_to_hi').score;
        offlineOut = mindRevScore > holisticRevScore ? mindRev : holisticRev;
      }
    }

    const dualOffline = isTargetSantali ? getDualScriptSantali(offlineOut) : getDualScriptSantali(trimmed);
    const finalOffline = wantsOlChikiPrimary && isTargetSantali ? dualOffline.olChiki : offlineOut;
    if (effectiveStreamCallback) effectiveStreamCallback(finalOffline);

    return {
      translatedText: finalOffline,
      santaliDevanagari: dualOffline.deva,
      santaliOlChiki: dualOffline.olChiki,
      detectedSourceLang: effectiveSourceLang,
      effectiveTargetLang,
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

export const translateText = routeTranslation;
