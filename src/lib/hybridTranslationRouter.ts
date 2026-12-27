/**
 * UNIFIED HIGH-SPEED LOW-LATENCY STREAMING TRANSLATION PIPELINE (BHASHA DEEP-Neo)
 *
 * Single Custom Optimized Pipeline:
 * Stage 0: High-Precision Language & Script Detection (`detectInputLanguage`)
 * Stage 1: Local Semantic Vector Cache (`localVectorCache`) + Session Cache + Exact Santhal Pargana Corpus (<2ms, 0 API calls)
 * Stage 2: Unified Single-Call Streaming Neural Pipeline (`gemini-4-hydrogen` via `generateContentStream`)
 *          with Santhal Pargana Utrahi RAG context, emitting live target-language chunks immediately
 *          so parallel TTS synthesis begins on the very first phrase (ZERO blocking JSON wrapper,
 *          ZERO sequential multi-model pre-calls, ZERO redundant second-pass API calls).
 * Stage 3: Deterministic Local Post-Gate (Sameer Surgeon Gate + Ol Chiki Script Bridge in <1ms)
 *          + Local Vector Cache Learning (`upsert`) for instant future 0-API hits.
 * Fallback: Bhashini ULCA NMT -> `/api/translate` -> Local Offline Grammar/Corpus Engine (only on failure/offline).
 */

import { fastTM } from './translationPipeline';
import { buildMinimalContextPrompt } from './minimalContextRetriever';
import { fetchBhashiniNmtDraft } from './bhashiniService';
import { lookupTeacherVerified, lookupTeacherVerifiedWord } from './teacherVerified';
import { withWordForms } from './wordForms';
import { translateSimpleSentence } from './simpleSentence';
import { lookupReference, lookupReferenceWord } from './referenceBook';
import { loadReferenceBook } from './referenceBookLoader';

// U14: start loading the dictionary book as soon as the translator loads
if (typeof window !== 'undefined') void loadReferenceBook();
import { lookupCorrection, lookupCommunityWord } from './communityCorrections';
import { tokenTelemetry, TranslationSource } from './tokenTelemetry';
import { quotaManager } from './quotaManager';
import { localVectorCache } from './localVectorCache';
import { SantaliZeroErrorEngine } from '../utils/santaliZeroErrorEngine';
import {
  enforceHolisticSantaliGrammar,
  isPureSantaliOutput
} from './santaliHolisticGrammarEngine';
import { enforceHolisticSantaliToHindiGrammar } from './santaliReverseEngine';
import { recordUnverifiedTranslation } from './unverifiedStore';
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
  detectInputLanguage,
  lookupSanthalParganaExact
} from './santhalParganaEngine';
import { applySameerSurgeonGate } from './domanSahuSameerUtrahiRules';

export { fastTM, localVectorCache };

const PRIMARY_GEMINI_MODEL = 'gemini-4-hydrogen';

function normalizeCacheKey(s: string): string {
  return (s || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function cleanStreamedText(raw: string): string {
  return (raw || '')
    .replace(/\[\[\s*CONF(?:IDENCE)?\s*[:=]\s*[01.]*\d*\s*\]\]/gi, '')
    .replace(/\[\[\s*CONF(?:IDENCE)?[^\]]*$/gi, '')
    .replace(/^```(?:text|json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .replace(/^["'“”]+|["'“”]+$/g, '')
    .trim();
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
  vectorCacheHit?: boolean;
  vectorSimilarity?: number;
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
        if (
          k &&
          !k.includes('vector_cache') &&
          (k.includes('translation_cache') ||
            k.includes('tm_cache') ||
            k.includes('tier1_cache') ||
            k.includes('bhashadeep_hybrid_v') ||
            k.includes('bhashadeep_sameer'))
        ) {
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
  const cacheKey = `${sourceLang}=>${targetLang}::fast::formal::${normalizeCacheKey(trimmed)}`;
  const cached = verifiedSessionCache.get(cacheKey);
  if (cached) return cached.translatedText;

  const isTargetSantali = (targetLang || '').toLowerCase().includes('santali');
  const vecHit = localVectorCache.search(isTargetSantali ? 'hi_to_sa' : 'sa_to_hi', trimmed, 1.0);
  return vecHit ? vecHit.entry.translatedText : '';
}

function getVectorDirectionKey(
  effectiveSourceLang: string,
  isTargetSantali: boolean,
  mode: string
): string {
  const srcLower = (effectiveSourceLang || '').toLowerCase();
  const baseDir = isTargetSantali
    ? srcLower.includes('english')
      ? 'en_to_sa'
      : 'hi_to_sa'
    : 'sa_to_hi';
  return mode === 'literary' ? `${baseDir}_literary` : baseDir;
}

/**
 * Primary Single-Pipeline High-Speed Streaming Translation Engine (`routeTranslation` / `translateText`)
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
  const langDetection = detectInputLanguage(rawTrimmed);
  const srcLower = (sourceLang || 'auto detect').toLowerCase();
  const tgtLower = (targetLang || '').toLowerCase();
  const isAutoSource = !srcLower || srcLower.includes('auto');

  let effectiveSourceLang = sourceLang;
  let effectiveTargetLang = targetLang;
  let isTargetSantali = tgtLower.includes('santali');

  if (isAutoSource) {
    if (langDetection.isSantali) {
      effectiveSourceLang =
        langDetection.language === 'santali_olchiki'
          ? 'Santali (Ol Chiki)'
          : 'Santali (Devanagari)';
      if (isTargetSantali) {
        effectiveTargetLang = 'Hindi';
        isTargetSantali = false;
      }
    } else if (langDetection.language === 'english') {
      effectiveSourceLang = 'English';
    } else {
      effectiveSourceLang = 'Hindi';
    }
  } else if (srcLower.includes('santali') && isTargetSantali) {
    const srcWantsOlChiki = /ol\s*chiki|ᱚᱞ\s*ᱪᱤᱠᱤ/i.test(sourceLang) || hasOlChiki(rawTrimmed);
    const tgtWantsOlChiki = /ol\s*chiki|ᱚᱞ\s*ᱪᱤᱠᱤ/i.test(targetLang);
    if (srcWantsOlChiki === tgtWantsOlChiki) {
      effectiveTargetLang = 'Hindi';
      isTargetSantali = false;
    }
  }

  const inputIsSantali = !isTargetSantali || langDetection.isSantali || srcLower.includes('santali');
  const detectedSourceInfo = inputIsSantali
    ? detectSantaliDialect(rawTrimmed)
    : { detectedDialect: 'santhal_pargana' as DialectCode, confidence: 0.95, markersFound: ['hindi_or_en_source'] };
  const activeSourceDialect = dialect || detectedSourceInfo.detectedDialect;

  // NEVER run Santali dialect normalization on Hindi or English input!
  const trimmed =
    inputIsSantali && langDetection.language === 'santali_deva'
      ? normalizeDialectToCanonical(rawTrimmed, activeSourceDialect)
      : rawTrimmed;

  const direction: 'hi_to_sa' | 'sa_to_hi' = isTargetSantali ? 'hi_to_sa' : 'sa_to_hi';
  const vectorDirection = getVectorDirectionKey(effectiveSourceLang, isTargetSantali, mode);
  const wantsOlChikiPrimary = isTargetSantali && /ol\s*chiki|ᱚᱞ\s*ᱪᱤᱠᱤ/i.test(effectiveTargetLang);
  const effectiveStreamCallback = onStreamChunk || options.onChunk;
  const effectiveUserEmail = userEmailOrId || options.userEmail;
  const effectiveUdyatKey = bhashiniUdyatKey || options.udyatKey;
  const effectiveInferenceKey = bhashiniInferenceKey || options.inferenceKey;
  const cacheKey = `${effectiveSourceLang}=>${effectiveTargetLang}::${mode}::${tone}::${targetDialect}::${normalizeCacheKey(trimmed)}`;

  // ============================================================================
  // STAGE 1: ZERO-LATENCY LOCAL MEMORY + SEMANTIC VECTOR CACHE (0 API CALLS)
  // ============================================================================
  // 1A0 (U12). A correction given with 👎: this person's own on this device, then one shared with everyone.
  // Before every cache, so a corrected answer never comes back.
  if (!effectiveSourceLang.toLowerCase().includes('english')) {
    const corr = lookupCorrection(trimmed, direction);
    if (corr && corr.text !== trimmed) {
      const dual = isTargetSantali ? getDualScriptSantali(corr.text) : getDualScriptSantali(trimmed);
      const finalCorr = isTargetSantali && wantsOlChikiPrimary ? dual.olChiki : corr.text;
      if (effectiveStreamCallback) effectiveStreamCallback(finalCorr);
      const latencyMs = Math.max(1, Math.round(performance.now() - startTime));
      const model = corr.kind === 'mine' ? 'my-correction' : 'community-corrected';
      tokenTelemetry.record({
        sourceText: trimmed, translatedText: finalCorr, sourceLang: effectiveSourceLang, targetLang: effectiveTargetLang,
        translationSource: 'local_tm', cacheHit: true, inputTokens: 0, outputTokens: 0, thinkingTokens: 0, latencyMs, model
      });
      return {
        translatedText: finalCorr, santaliDevanagari: dual.deva, santaliOlChiki: dual.olChiki,
        detectedSourceLang: effectiveSourceLang, effectiveTargetLang, source: 'local_tm', model,
        inputTokens: 0, outputTokens: 0, thinkingTokens: 0, bhashiniDraftUsed: false, glossaryCount: 1, latencyMs,
        costSavedInr: 0.05, fromCache: true, vectorCacheHit: false
      };
    }
  }

  // 1A1 (U14). The dictionary book, after agreed corrections and before any cache, so an earlier
  // machine answer never hides it. A teacher's answer for the same text still wins (stage 1B2).
  if (!effectiveSourceLang.toLowerCase().includes('english') && !lookupTeacherVerified(trimmed, direction)) {
    const bookSource = hasOlChiki(trimmed) ? olChikiToDevanagari(trimmed) : trimmed;
    const bookHit = lookupReference(bookSource, direction);
    if (bookHit && bookHit.text && bookHit.text !== bookSource) {
      const dual = isTargetSantali ? getDualScriptSantali(bookHit.text) : getDualScriptSantali(trimmed);
      const finalBook = isTargetSantali && wantsOlChikiPrimary ? dual.olChiki : bookHit.text;
      if (effectiveStreamCallback) effectiveStreamCallback(finalBook);
      const latencyMs = Math.max(1, Math.round(performance.now() - startTime));
      tokenTelemetry.record({
        sourceText: trimmed, translatedText: finalBook, sourceLang: effectiveSourceLang, targetLang: effectiveTargetLang,
        translationSource: 'local_tm', cacheHit: true, inputTokens: 0, outputTokens: 0, thinkingTokens: 0, latencyMs, model: 'reference_book'
      });
      return {
        translatedText: finalBook, santaliDevanagari: dual.deva, santaliOlChiki: dual.olChiki,
        detectedSourceLang: effectiveSourceLang, effectiveTargetLang, source: 'local_tm', model: 'reference_book',
        inputTokens: 0, outputTokens: 0, thinkingTokens: 0, bhashiniDraftUsed: false, glossaryCount: 1, latencyMs,
        costSavedInr: 0.05, fromCache: true, vectorCacheHit: false
      };
    }
  }

  // 1A. In-memory session verified cache
  const cachedVerified = verifiedSessionCache.get(cacheKey);
  if (cachedVerified && Date.now() - cachedVerified.timestamp < 30 * 60 * 1000) {
    if (effectiveStreamCallback) effectiveStreamCallback(cachedVerified.translatedText);
    const latencyMs = Math.max(1, Math.round(performance.now() - startTime));
    tokenTelemetry.record({
      sourceText: trimmed,
      translatedText: cachedVerified.translatedText,
      sourceLang: effectiveSourceLang,
      targetLang: effectiveTargetLang,
      translationSource: 'local_tm',
      cacheHit: true,
      inputTokens: 0,
      outputTokens: 0,
      thinkingTokens: 0,
      latencyMs,
      model: 'local-session-cache'
    });
    return {
      translatedText: cachedVerified.translatedText,
      santaliDevanagari: cachedVerified.santaliDevanagari,
      santaliOlChiki: cachedVerified.santaliOlChiki,
      detectedSourceLang: cachedVerified.detectedSourceLang || effectiveSourceLang,
      effectiveTargetLang: cachedVerified.effectiveTargetLang || effectiveTargetLang,
      source: 'local_tm',
      model: 'local-session-cache',
      inputTokens: 0,
      outputTokens: 0,
      thinkingTokens: 0,
      bhashiniDraftUsed: false,
      glossaryCount: cachedVerified.glossaryCount,
      latencyMs,
      costSavedInr: 0.04,
      fromCache: true,
      vectorCacheHit: false
    };
  }

  // 1B. Local Semantic Vector Database Cache (IndexedDB-backed, <2ms cosine similarity hit)
  const canUseVectorCache = targetDialect === 'santhal_pargana';
  if (canUseVectorCache) {
    // U3: exact repeats only; a near match (e.g. one word changed, a missing नहीं) must not reuse a translation
    const vectorHit = localVectorCache.search(vectorDirection, trimmed, 1.0);
    if (vectorHit) {
      const hitDeva = vectorHit.entry.santaliDevanagari || (isTargetSantali ? vectorHit.entry.translatedText : trimmed);
      const hitDual = getDualScriptSantali(hitDeva, vectorHit.entry.santaliOlChiki || undefined);
      const finalVecOut = isTargetSantali
        ? wantsOlChikiPrimary
          ? hitDual.olChiki
          : hitDual.deva
        : vectorHit.entry.translatedText;

      if (effectiveStreamCallback) effectiveStreamCallback(finalVecOut);
      const latencyMs = Math.max(1, Math.round(performance.now() - startTime));

      tokenTelemetry.record({
        sourceText: trimmed,
        translatedText: finalVecOut,
        sourceLang: effectiveSourceLang,
        targetLang: effectiveTargetLang,
        translationSource: 'local_tm',
        cacheHit: true,
        inputTokens: 0,
        outputTokens: 0,
        thinkingTokens: 0,
        latencyMs,
        model: `local-vector-db (${Math.round(vectorHit.similarity * 100)}%)`
      });

      return {
        translatedText: finalVecOut,
        santaliDevanagari: hitDual.deva,
        santaliOlChiki: hitDual.olChiki,
        detectedSourceLang: vectorHit.entry.detectedSourceLang || effectiveSourceLang,
        effectiveTargetLang: vectorHit.entry.effectiveTargetLang || effectiveTargetLang,
        source: 'local_tm',
        model: `local-vector-db (${Math.round(vectorHit.similarity * 100)}%)`,
        inputTokens: 0,
        outputTokens: 0,
        thinkingTokens: 0,
        bhashiniDraftUsed: false,
        glossaryCount: 0,
        latencyMs,
        costSavedInr: 0.05,
        fromCache: true,
        vectorCacheHit: true,
        vectorSimilarity: vectorHit.similarity
      };
    }
  }

  // 1B2 (U7b). Answers a teacher approved on the review page (exact, 0 API calls)
  if (!effectiveSourceLang.toLowerCase().includes('english')) {
    const teacherHit = lookupTeacherVerified(trimmed, direction);
    if (teacherHit) {
      const dual = isTargetSantali ? getDualScriptSantali(teacherHit.text) : getDualScriptSantali(trimmed);
      const finalTeacher = isTargetSantali && wantsOlChikiPrimary ? dual.olChiki : teacherHit.text;
      if (effectiveStreamCallback) effectiveStreamCallback(finalTeacher);
      const latencyMs = Math.max(1, Math.round(performance.now() - startTime));
      tokenTelemetry.record({
        sourceText: trimmed, translatedText: finalTeacher, sourceLang: effectiveSourceLang, targetLang: effectiveTargetLang,
        translationSource: 'local_tm', cacheHit: true, inputTokens: 0, outputTokens: 0, thinkingTokens: 0, latencyMs, model: 'teacher-verified'
      });
      return {
        translatedText: finalTeacher, santaliDevanagari: dual.deva, santaliOlChiki: dual.olChiki,
        detectedSourceLang: effectiveSourceLang, effectiveTargetLang, source: 'local_tm', model: 'teacher-verified',
        inputTokens: 0, outputTokens: 0, thinkingTokens: 0, bhashiniDraftUsed: false, glossaryCount: 1, latencyMs,
        costSavedInr: 0.05, fromCache: true, vectorCacheHit: false
      };
    }
  }

  // 1C. Exact Santhal Pargana Verified Phrase Bank hit (<1ms, 0 API calls)
  if (mode === 'fast' && targetDialect === 'santhal_pargana' && !effectiveSourceLang.toLowerCase().includes('english')) {
    const exactMatch = lookupSanthalParganaExact(trimmed, direction);
    if (exactMatch) {
      const dual = isTargetSantali
        ? getDualScriptSantali(exactMatch)
        : getDualScriptSantali(hasOlChiki(trimmed) ? olChikiToDevanagari(trimmed) : trimmed, hasOlChiki(trimmed) ? trimmed : undefined);
      const finalExact = isTargetSantali && wantsOlChikiPrimary ? dual.olChiki : exactMatch;
      if (effectiveStreamCallback) effectiveStreamCallback(finalExact);

      localVectorCache.upsert({
        direction: vectorDirection,
        sourceText: trimmed,
        translatedText: exactMatch,
        santaliDevanagari: dual.deva,
        santaliOlChiki: dual.olChiki,
        detectedSourceLang: effectiveSourceLang,
        effectiveTargetLang
      });

      const latencyMs = Math.max(1, Math.round(performance.now() - startTime));
      tokenTelemetry.record({
        sourceText: trimmed,
        translatedText: finalExact,
        sourceLang: effectiveSourceLang,
        targetLang: effectiveTargetLang,
        translationSource: 'local_tm',
        cacheHit: true,
        inputTokens: 0,
        outputTokens: 0,
        thinkingTokens: 0,
        latencyMs,
        model: 'santhal-pargana-corpus-exact'
      });

      return {
        translatedText: finalExact,
        santaliDevanagari: dual.deva,
        santaliOlChiki: dual.olChiki,
        detectedSourceLang: effectiveSourceLang,
        effectiveTargetLang,
        source: 'local_tm',
        model: 'santhal-pargana-corpus-exact',
        inputTokens: 0,
        outputTokens: 0,
        thinkingTokens: 0,
        bhashiniDraftUsed: false,
        glossaryCount: 1,
        latencyMs,
        costSavedInr: 0.05,
        fromCache: true,
        vectorCacheHit: true,
        vectorSimilarity: 1.0
      };
    }
  }

  // Quota check if user account has strict monthly ceiling
  if (effectiveUserEmail) {
    const check = quotaManager.checkAndDeductQuota(effectiveUserEmail, 120);
    if (!check.allowed) {
      throw new Error(check.reason || 'Monthly translation quota reached.');
    }
  }

  // ============================================================================
  // STAGE 2: SINGLE CUSTOM OPTIMIZED STREAMING PIPELINE (1 API CALL ONLY)
  // ============================================================================
  const ragGlossary = buildMinimalContextPrompt(trimmed, effectiveSourceLang, effectiveTargetLang, 18);

  const modeGuidance =
    mode === 'literary'
      ? '\n[STYLE]: Use elevated, poetic, culturally rich Santhal Pargana literary phrasing.'
      : mode === 'tutor'
      ? '\n[STYLE]: Keep phrasing clear, pedagogical, and crystal-accurate for students and teachers.'
      : '';

  const baseUnifiedInstruction = buildUnifiedSanthalParganaSystemInstruction(direction, { tone, mode })
    .replace(/(?:\d+\.\s*)?OUTPUT FORMAT:[\s\S]*$/i, '')
    .trim();

  const streamingOutputContract = isTargetSantali
    ? `\n\nSTREAMING OUTPUT CONTRACT (CRITICAL — LOW-LATENCY DIRECT STREAM):
- Output ONLY the final 100% authentic Santhal Pargana (Utrahi) Santali translation in clean Devanagari script.
- NO JSON, NO markdown code blocks, NO surrounding quotes, NO Ol Chiki block (Ol Chiki is computed deterministically in <1ms), NO labels, and NO explanations.
- Emit the very first translated word immediately so parallel speech synthesis can begin without delay.
- ONLY AFTER the final character of your translation, append [[CONF:X.XX]] (your calibrated confidence 0.00–1.00, e.g. [[CONF:0.94]]) and emit nothing after it.`
    : `\n\nSTREAMING OUTPUT CONTRACT (CRITICAL — LOW-LATENCY DIRECT STREAM):
- Output ONLY the final natural, fluent, grammatically pure standard Hindi translation in clean Devanagari script.
- NO JSON, NO markdown code blocks, NO surrounding quotes, NO labels, and NO explanations.
- Emit the very first translated word immediately so parallel speech synthesis can begin without delay.
- ONLY AFTER the final character of your translation, append [[CONF:X.XX]] (your calibrated confidence 0.00–1.00, e.g. [[CONF:0.95]]) and emit nothing after it.`;

  const unifiedSystemInstruction =
    baseUnifiedInstruction +
    '\n\n' +
    buildDialectAndToneSystemPrompt({ sourceDialect: activeSourceDialect, targetDialect, tone }) +
    streamingOutputContract;

  let singlePipelinePrompt = '';
  if (isTargetSantali) {
    const glossaryBlock = ragGlossary.promptBlock ? `\n\n${ragGlossary.promptBlock}` : '';
    singlePipelinePrompt = `[SOURCE (${effectiveSourceLang})]:\n${trimmed}${glossaryBlock}${modeGuidance}\n\nDirect Santhal Pargana (Utrahi) Santali translation (Devanagari only):`;
  } else {
    const devaNormalizedSource = hasOlChiki(trimmed) ? olChikiToDevanagari(trimmed) : trimmed;
    const scriptNote = hasOlChiki(trimmed)
      ? `\n[PHONETIC DEVANAGARI]: ${devaNormalizedSource}`
      : langDetection.language === 'santali_roman'
      ? `\n[NOTE]: Source is Romanized Santhal Pargana Santali.`
      : '';
    const extraHints = buildSanthalParganaUnderstandingHints(devaNormalizedSource);
    const hintsBlock =
      extraHints && !ragGlossary.promptBlock.includes('[SANTHAL PARGANA MORPHOLOGY')
        ? `\n\n[SANTHAL PARGANA CLITIC HINTS]:\n- ${extraHints}`
        : '';
    const glossaryBlock = ragGlossary.promptBlock ? `\n\n${ragGlossary.promptBlock}` : '';
    singlePipelinePrompt = `[SOURCE (Santhal Pargana Santali)]:\n${trimmed}${scriptNote}${glossaryBlock}${hintsBlock}\n\nDirect fluent Hindi translation:`;
  }

  try {
    const ai = getAI();
    const stream = await ai.models.generateContentStream(
      {
        model: PRIMARY_GEMINI_MODEL,
        contents: singlePipelinePrompt,
        config: {
          systemInstruction: unifiedSystemInstruction,
          thinkingConfig: { thinkingLevel: mode === 'literary' ? 'MEDIUM' : 'LOW' }
        }
      },
      signal
    );

    let streamedRaw = '';
    for await (const chunk of stream) {
      if (signal?.aborted) {
        const abortErr = new Error('Translation aborted');
        abortErr.name = 'AbortError';
        throw abortErr;
      }
      const delta = chunk?.text || '';
      if (!delta) continue;
      streamedRaw += delta;

      if (effectiveStreamCallback) {
        const cleanPartial = cleanStreamedText(streamedRaw);
        if (cleanPartial) {
          const liveOutput =
            isTargetSantali && wantsOlChikiPrimary
              ? getDualScriptSantali(cleanPartial).olChiki
              : cleanPartial;
          effectiveStreamCallback(liveOutput);
        }
      }
    }

    const rawText = cleanStreamedText(streamedRaw);
    if (!rawText) {
      throw new Error('Empty response returned from unified streaming translation pipeline.');
    }

    const inputTokens = Math.max(24, Math.ceil(singlePipelinePrompt.length / 3.5));
    const outputTokens = Math.max(8, Math.ceil(rawText.length / 3.5));
    const thinkingTokens = 0;

    // ============================================================================
    // STAGE 3: DETERMINISTIC LOCAL POST-GATE (<1ms) + VECTOR CACHE LEARNING
    // ============================================================================
    let finalTranslatedText = '';
    let finalDeva = '';
    let finalOlChiki = '';

    if (isTargetSantali) {
      const cleanedDeva = applySameerSurgeonGate(
        SantaliZeroErrorEngine.repairTranslation(rawText, 'Santali (Devanagari)', trimmed)
      );
      const hardenedDeva = adaptOutputToTargetDialect(cleanedDeva, targetDialect, tone);
      const dual = getDualScriptSantali(hardenedDeva);

      finalDeva = dual.deva;
      finalOlChiki = dual.olChiki;
      finalTranslatedText = wantsOlChikiPrimary ? finalOlChiki : finalDeva;

      // U3: machine output is unverified until a teacher approves it
      recordUnverifiedTranslation({ source: trimmed, output: finalDeva, direction: 'hi_to_sa', engine: 'live_router' });
    } else {
      finalTranslatedText = rawText;
      finalDeva = hasOlChiki(trimmed) ? olChikiToDevanagari(trimmed) : trimmed;
      finalOlChiki = getDualScriptSantali(finalDeva, hasOlChiki(trimmed) ? trimmed : undefined).olChiki;

      recordUnverifiedTranslation({ source: trimmed, output: finalTranslatedText, direction: 'sa_to_hi', engine: 'live_router' });
    }

    if (effectiveStreamCallback) {
      effectiveStreamCallback(finalTranslatedText);
    }

    // Persist into Local Semantic Vector Database Cache for instant 0-API future reuse
    if (canUseVectorCache) {
      localVectorCache.upsert({
        direction: vectorDirection,
        sourceText: trimmed,
        translatedText: isTargetSantali ? finalDeva : finalTranslatedText,
        santaliDevanagari: finalDeva,
        santaliOlChiki: finalOlChiki,
        detectedSourceLang: effectiveSourceLang,
        effectiveTargetLang
      });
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
      bhashiniDraftUsed: false,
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
      bhashiniDraftUsed: false,
      glossaryCount: ragGlossary.matchedCount,
      latencyMs,
      costSavedInr: 0,
      fromCache: false,
      vectorCacheHit: false
    };
  } catch (err: any) {
    if (signal?.aborted || err?.name === 'AbortError') {
      throw err;
    }

    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

    // Fallback 1: Bhashini ULCA NMT (only invoked on primary stream failure, never blocks primary path)
    if (!isOffline) {
      try {
        const bhashiniDraft = await fetchBhashiniNmtDraft(
          trimmed,
          isTargetSantali ? 'hi' : 'sat',
          isTargetSantali ? 'sat' : 'hi',
          effectiveUdyatKey,
          effectiveInferenceKey,
          signal
        );
        if (bhashiniDraft.available) {
          const deva = bhashiniDraft.santaliDevanagari || '';
          const olck = bhashiniDraft.santaliOlChiki || '';
          const out = isTargetSantali
            ? wantsOlChikiPrimary
              ? olck
              : SantaliZeroErrorEngine.repairTranslation(deva, 'Santali (Devanagari)', trimmed)
            : bhashiniDraft.hindiText || bhashiniDraft.rawOutput;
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
      } catch {
        // Proceed to server backup
      }

      // Fallback 2: Server Backup (/api/translate)
      try {
        const backupRes = await fetch('/api/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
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

    // Fallback 3: Last-resort local offline corpus & grammar engine
    const exactSpOffline = lookupSanthalParganaExact(trimmed, direction);
    let offlineOut = exactSpOffline || '';

    if (!offlineOut) {
      if (isTargetSantali) {
        // U11: words no list has are read through their ending to the root
        const extLookup = withWordForms((w: string) =>
          lookupTeacherVerifiedWord(w, 'hi_to_sa') ||
          lookupCommunityWord(w, 'hi_to_sa') ||
          lookupSanthalParganaExact(w, 'hi_to_sa') ||
          fastTM.lookup(w, 'hi_to_sa') ||
          santaliMind.lookupExact(w, 'hi_to_sa') ||
          lookupReferenceWord(w, 'hi_to_sa'), 'hi_to_sa');
        // U13: a short everyday sentence with every word known is built word by word first
        const simpleOut = translateSimpleSentence(trimmed, 'hi_to_sa', extLookup);
        const holisticOut = simpleOut ? '' : SantaliZeroErrorEngine.repairTranslation(
          enforceHolisticSantaliGrammar(trimmed, extLookup),
          'Santali (Devanagari)',
          trimmed
        );
        if (simpleOut) offlineOut = simpleOut;
        else {
          const mindOut = SantaliZeroErrorEngine.repairTranslation(
            enforceHolisticSantaliGrammar(translateViaReverseEngineeredMind(trimmed, 'hi_to_sa', extLookup), extLookup),
            'Santali (Devanagari)',
            trimmed
          );
          const holisticScore = auditTranslationFidelity(trimmed, holisticOut, 'hi_to_sa').score;
          const mindScore = auditTranslationFidelity(trimmed, mindOut, 'hi_to_sa').score;
          offlineOut = mindScore > holisticScore ? mindOut : holisticOut;
        }
      } else {
        const srcDeva = hasOlChiki(trimmed) ? olChikiToDevanagari(trimmed) : trimmed;
        const revLookup = withWordForms((w: string) =>
          lookupTeacherVerifiedWord(w, 'sa_to_hi') ||
          lookupCommunityWord(w, 'sa_to_hi') ||
          lookupSanthalParganaExact(w, 'sa_to_hi') ||
          fastTM.lookup(w, 'sa_to_hi') ||
          santaliMind.lookupExact(w, 'sa_to_hi') ||
          lookupReferenceWord(w, 'sa_to_hi'), 'sa_to_hi');
        const simpleRev = translateSimpleSentence(srcDeva, 'sa_to_hi', revLookup); // U13
        if (simpleRev) offlineOut = simpleRev;
        else {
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
