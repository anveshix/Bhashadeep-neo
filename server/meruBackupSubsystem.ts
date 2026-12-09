/**
 * BHASHA DEEP:Neo — Autonomous "Meru AI" Standalone Backup Subsystem (Server Router)
 *
 * Completely decoupled parallel execution module engineered to operate independently
 * with ZERO external cloud dependencies (no Gemini, no Sarvam, no Firebase required).
 *
 * Capabilities:
 * - Independent Health Check (`GET /api/meru/health`)
 * - Autonomous Zero-Token Santali <-> Hindi <-> English Translation (`POST /api/meru/translate`)
 *   powered by the SQLite WAL CSV-Synced Corpus + Santhal Pargana Lexicon + Reverse-Engineered
 *   Morphological Engine + Holistic Grammar & Doman Sahu 'Sameer' Utrahi Surgeon Gate.
 * - Localized Corpus & Administrative Template Search (`GET /api/meru/search`)
 * - Offline Snapshot Sync Feed (`GET /api/meru/corpus-snapshot`)
 */

import express from 'express';
import { backendCsvSyncEngine, CorpusLookupResult } from './csvSyncEngine';
import { devanagariToOlChiki, olChikiToDevanagari } from '../src/lib/santaliScriptBridge';
import { detectInputLanguage, lookupSanthalParganaExact } from '../src/lib/santhalParganaEngine';
import { translateViaReverseEngineeredMind } from '../src/lib/santaliReverseEngineeredMind';
import { enforceHolisticSantaliGrammar } from '../src/lib/santaliHolisticGrammarEngine';
import { enforceHolisticSantaliToHindiGrammar } from '../src/lib/santaliReverseEngine';
import { applyDomanSahuSameerStandard, applySameerSurgeonGate } from '../src/lib/domanSahuSameerUtrahiRules';

export interface MeruTranslationResponse {
  success: true;
  engine: 'meru-ai-autonomous';
  externalApiTokensUsed: 0;
  direction: 'hi_to_sa' | 'sa_to_hi';
  translatedText: string;
  translatedDevanagari: string;
  translatedOlChiki: string;
  translatedRoman: string;
  englishReference?: string;
  matchSource:
    | 'csv_sync_dropin_template'
    | 'sqlite_corpus_exact'
    | 'santhal_pargana_lexicon'
    | 'meru_morphological_mind'
    | 'meru_holistic_grammar';
  confidence: number;
  processingTimeMs: number;
}

function buildFallbackResult(
  rawText: string,
  direction: 'hi_to_sa' | 'sa_to_hi',
  script: 'deva' | 'olck',
  startTime: number
): MeruTranslationResponse {
  const hasOlChiki = /[\u1C50-\u1C7F]/.test(rawText);
  const workingInput = hasOlChiki ? olChikiToDevanagari(rawText) : rawText;

  // 1. SQLite WAL CSV-Synced Corpus Lookup (prioritizes drop-in admin templates first!)
  const exactDbHit: CorpusLookupResult | null =
    backendCsvSyncEngine.lookupExact(rawText, direction) ||
    (hasOlChiki ? backendCsvSyncEngine.lookupExact(workingInput, direction) : null);

  if (exactDbHit) {
    if (direction === 'sa_to_hi' && exactDbHit.hindi) {
      return {
        success: true,
        engine: 'meru-ai-autonomous',
        externalApiTokensUsed: 0,
        direction,
        translatedText: exactDbHit.hindi,
        translatedDevanagari: exactDbHit.hindi,
        translatedOlChiki: exactDbHit.santaliOlChiki || devanagariToOlChiki(exactDbHit.santaliDevanagari || workingInput),
        translatedRoman: exactDbHit.santaliRoman || '',
        englishReference: exactDbHit.english || undefined,
        matchSource: exactDbHit.isDropin ? 'csv_sync_dropin_template' : 'sqlite_corpus_exact',
        confidence: 0.99,
        processingTimeMs: Date.now() - startTime,
      };
    }

    if (direction === 'hi_to_sa' && exactDbHit.santaliDevanagari) {
      const deva = applyDomanSahuSameerStandard(exactDbHit.santaliDevanagari);
      const olck = exactDbHit.santaliOlChiki || devanagariToOlChiki(deva);
      return {
        success: true,
        engine: 'meru-ai-autonomous',
        externalApiTokensUsed: 0,
        direction,
        translatedText: script === 'olck' ? olck : deva,
        translatedDevanagari: deva,
        translatedOlChiki: olck,
        translatedRoman: exactDbHit.santaliRoman || '',
        englishReference: exactDbHit.english || undefined,
        matchSource: exactDbHit.isDropin ? 'csv_sync_dropin_template' : 'sqlite_corpus_exact',
        confidence: 0.99,
        processingTimeMs: Date.now() - startTime,
      };
    }
  }

  // 2. Santhal Pargana Exact Master Lexicon
  const spHit = lookupSanthalParganaExact(workingInput, direction);
  if (spHit && spHit !== workingInput) {
    if (direction === 'sa_to_hi') {
      return {
        success: true,
        engine: 'meru-ai-autonomous',
        externalApiTokensUsed: 0,
        direction,
        translatedText: spHit,
        translatedDevanagari: spHit,
        translatedOlChiki: devanagariToOlChiki(workingInput),
        translatedRoman: '',
        matchSource: 'santhal_pargana_lexicon',
        confidence: 0.97,
        processingTimeMs: Date.now() - startTime,
      };
    }
    const deva = applyDomanSahuSameerStandard(spHit);
    const olck = devanagariToOlChiki(deva);
    return {
      success: true,
      engine: 'meru-ai-autonomous',
      externalApiTokensUsed: 0,
      direction,
      translatedText: script === 'olck' ? olck : deva,
      translatedDevanagari: deva,
      translatedOlChiki: olck,
      translatedRoman: '',
      matchSource: 'santhal_pargana_lexicon',
      confidence: 0.97,
      processingTimeMs: Date.now() - startTime,
    };
  }

  const dbWordLookup = (normWord: string): string | null => {
    const hit = backendCsvSyncEngine.lookupExact(normWord, direction);
    if (!hit) return null;
    return direction === 'sa_to_hi' ? hit.hindi || null : hit.santaliDevanagari || null;
  };

  // 3. Reverse-Engineered Morphological Mind (Zero-API local synthesis backed by SQLite WAL word lookup)
  try {
    const mindTranslated = translateViaReverseEngineeredMind(workingInput, direction, dbWordLookup);
    if (mindTranslated && mindTranslated.trim() && mindTranslated.trim() !== workingInput.trim()) {
      if (direction === 'sa_to_hi') {
        const cleanHi = enforceHolisticSantaliToHindiGrammar(mindTranslated, dbWordLookup);
        return {
          success: true,
          engine: 'meru-ai-autonomous',
          externalApiTokensUsed: 0,
          direction,
          translatedText: cleanHi,
          translatedDevanagari: cleanHi,
          translatedOlChiki: devanagariToOlChiki(workingInput),
          translatedRoman: '',
          matchSource: 'meru_morphological_mind',
          confidence: 0.91,
          processingTimeMs: Date.now() - startTime,
        };
      }
      const repaired = applySameerSurgeonGate(mindTranslated);
      const deva = applyDomanSahuSameerStandard(repaired);
      const olck = devanagariToOlChiki(deva);
      return {
        success: true,
        engine: 'meru-ai-autonomous',
        externalApiTokensUsed: 0,
        direction,
        translatedText: script === 'olck' ? olck : deva,
        translatedDevanagari: deva,
        translatedOlChiki: olck,
        translatedRoman: '',
        matchSource: 'meru_morphological_mind',
        confidence: 0.91,
        processingTimeMs: Date.now() - startTime,
      };
    }
  } catch {
    // Fall through to holistic grammar synthesis
  }

  // 4. Deterministic Holistic Grammar Synthesizer (Guaranteed offline fallback)
  if (direction === 'sa_to_hi') {
    const hindiOut = enforceHolisticSantaliToHindiGrammar(workingInput, dbWordLookup);
    return {
      success: true,
      engine: 'meru-ai-autonomous',
      externalApiTokensUsed: 0,
      direction,
      translatedText: hindiOut,
      translatedDevanagari: hindiOut,
      translatedOlChiki: devanagariToOlChiki(workingInput),
      translatedRoman: '',
      matchSource: 'meru_holistic_grammar',
      confidence: 0.78,
      processingTimeMs: Date.now() - startTime,
    };
  }

  const grammaticalSa = enforceHolisticSantaliGrammar(workingInput, dbWordLookup);
  const deva = applyDomanSahuSameerStandard(applySameerSurgeonGate(grammaticalSa));
  const olck = devanagariToOlChiki(deva);
  return {
    success: true,
    engine: 'meru-ai-autonomous',
    externalApiTokensUsed: 0,
    direction,
    translatedText: script === 'olck' ? olck : deva,
    translatedDevanagari: deva,
    translatedOlChiki: olck,
    translatedRoman: '',
    matchSource: 'meru_holistic_grammar',
    confidence: 0.78,
    processingTimeMs: Date.now() - startTime,
  };
}

export function createMeruBackupRouter(): express.Router {
  const router = express.Router();

  // Independent subsystem health probe (zero external cloud dependency)
  router.get('/health', (_req, res) => {
    const syncStatus = backendCsvSyncEngine.getSyncStatus();
    res.json({
      status: 'operational',
      subsystem: 'meru-ai-autonomous-backup',
      externalCloudDependency: false,
      zeroApiTokens: true,
      corpusEntries: syncStatus.totalCorpusEntries,
      dropinTemplates: syncStatus.dropinTemplateEntries,
      watcherActive: syncStatus.watcherActive,
      syncVersion: syncStatus.syncVersion,
      timestamp: Date.now(),
    });
  });

  // Autonomous Zero-Token Translation Route
  router.post('/translate', (req, res) => {
    const startTime = Date.now();
    try {
      const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      if (!rawText) {
        return res.status(400).json({ error: 'Input text is required.' });
      }
      if (rawText.length > 2000) {
        return res.status(400).json({ error: 'Input text exceeds 2000 character autonomous limit.' });
      }

      const rawTarget = String(req.body?.targetLang || req.body?.target_lang || 'auto').toLowerCase();
      const rawSource = String(req.body?.sourceLang || req.body?.source_lang || 'auto').toLowerCase();
      const script: 'deva' | 'olck' = req.body?.script === 'olck' ? 'olck' : 'deva';

      const hasOlChiki = /[\u1C50-\u1C7F]/.test(rawText);
      const detection = detectInputLanguage(hasOlChiki ? olChikiToDevanagari(rawText) : rawText);

      let direction: 'hi_to_sa' | 'sa_to_hi' = 'hi_to_sa';
      if (rawTarget.includes('hindi') || rawTarget === 'hi' || rawTarget === 'hin') {
        direction = 'sa_to_hi';
      } else if (rawTarget.includes('santali') || rawTarget.includes('santhali') || rawTarget === 'sat') {
        direction = 'hi_to_sa';
      } else if (rawSource === 'auto' && (hasOlChiki || detection.isSantali)) {
        direction = 'sa_to_hi';
      }

      const result = buildFallbackResult(rawText, direction, script, startTime);
      return res.json(result);
    } catch (err) {
      return res.status(500).json({
        error: 'Autonomous Meru AI translation error.',
        details: err instanceof Error ? err.message : 'Unknown error',
      });
    }
  });

  // Localized SQLite WAL Corpus & Administrative Template Search
  router.get('/search', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 200) : '';
    const limitRaw = Number(req.query.limit || 25);
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(1, limitRaw), 100) : 25;
    const results = backendCsvSyncEngine.searchCorpus(q, limit);
    res.json({
      success: true,
      subsystem: 'meru-ai-autonomous-backup',
      query: q,
      count: results.length,
      results,
    });
  });

  // Lightweight Offline Corpus Snapshot for Browser Cache Hydration
  router.get('/corpus-snapshot', (req, res) => {
    const sinceMs = Number(req.query.since || 0);
    const limit = Number(req.query.limit || 250);
    const delta = backendCsvSyncEngine.getDeltaForVectorCache(
      Number.isFinite(sinceMs) ? sinceMs : 0,
      Number.isFinite(limit) ? limit : 250
    );
    res.json({
      success: true,
      subsystem: 'meru-ai-autonomous-backup',
      ...delta,
    });
  });

  return router;
}
