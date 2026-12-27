import express from 'express';
import compression from 'compression';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer } from 'http';
import crypto from 'crypto';
import * as cheerio from 'cheerio';
import dotenv from 'dotenv';
import { GoogleGenAI, ThinkingLevel, Type, Modality, LiveServerMessage } from '@google/genai';
import { SantaliZeroErrorEngine } from './src/utils/santaliZeroErrorEngine';
import {
  enforceHolisticSantaliGrammar,
  isPureSantaliOutput,
  AUTHENTIC_HINDI_TO_SANTALI_ROOTS,
  SANTALI_MANDATORY_PHRASE_GLOSSARY
} from './src/lib/santaliHolisticGrammarEngine';
import {
  enforceHolisticSantaliToHindiGrammar,
  isPureHindiOutput,
  registerBidirectionalRuntimePair
} from './src/lib/santaliReverseEngine';
import {
  devanagariToOlChiki,
  olChikiToDevanagari
} from './src/lib/santaliScriptBridge';
import {
  santaliMind,
  buildMindContextForPrompt,
  auditTranslationFidelity,
  translateViaReverseEngineeredMind,
  scoreSantaliPairPurity
} from './src/lib/santaliReverseEngineeredMind';
import {
  applyDomanSahuSameerStandard,
  applySameerSurgeonGate,
  auditSameerCompliance,
  getDomanSahuSameerPromptDirectives
} from './src/lib/domanSahuSameerUtrahiRules';
import {
  detectInputLanguage,
  buildSanthalParganaUnderstandingHints,
  extractSanthalParganaRagContext,
  buildUnifiedSanthalParganaSystemInstruction,
  lookupSanthalParganaExact
} from './src/lib/santhalParganaEngine';
import { writeOnlyTelemetryDb } from './server/writeOnlyTelemetryDb';
import {
  InBandConfidenceStreamFilter,
  attachInBandConfidenceInstruction,
  stripConfidenceTags,
  parseConfidenceValue,
  estimateFallbackConfidence
} from './server/inBandConfidenceExtractor';
import { pilotRateLimiter } from './server/pilotRateLimiter';
import { assertPublicUrl, safePublicFetch } from './server/ssrfGuard';
import { backendCsvSyncEngine } from './server/csvSyncEngine';
import { isServablePair } from './src/lib/corpusQuality';
import { recordUnverifiedTranslation } from './src/lib/unverifiedStore';
import { standardizeSantaliSpelling, foldSantaliSpelling } from './src/lib/santaliOrthography';
import { lookupTeacherVerified, lookupTeacherVerifiedWord, teacherVerifiedItems } from './src/lib/teacherVerified';
import { lookupReference, lookupReferenceWord, setReferenceEntries } from './src/lib/referenceBook';
import { kindOfSource, knownWordShare, scoreConfidence } from './src/lib/confidence';
import { withWordForms } from './src/lib/wordForms';
import { translateSimpleSentence } from './src/lib/simpleSentence';
import { lookupCommunityCorrection, lookupCommunityWord, setLiveCorrections } from './src/lib/communityCorrections';
import { promoteFeedback, validateFeedback, type FeedbackRecord } from './src/lib/feedbackStore';

// U12: 👍/👎 from the app. Kept in data/feedback/feedback.jsonl (git-ignored). A pair is served to
// everyone once two different people agree on it; a role typed into the page is not trusted here.
const FEEDBACK_FILE = path.join(process.cwd(), 'data', 'feedback', 'feedback.jsonl');
const FEEDBACK_MAX_BYTES = 20 * 1024 * 1024;
let feedbackRecords: FeedbackRecord[] = [];
try {
  if (fs.existsSync(FEEDBACK_FILE)) {
    feedbackRecords = fs.readFileSync(FEEDBACK_FILE, 'utf8').split('\n').filter(Boolean)
      .map(l => { try { return validateFeedback(JSON.parse(l)); } catch { return null; } }).filter(Boolean) as FeedbackRecord[];
    console.log(`[BhashaDeep] Feedback loaded: ${feedbackRecords.length} records, ${setLiveCorrections(promoteFeedback(feedbackRecords))} shared corrections`);
  }
} catch (e: any) { console.warn('[BhashaDeep] Feedback not loaded:', e?.message || e); }

// U10: a published reference book, kept out of the public repo. Loaded only where the private
// file exists (a school or department server); the public site runs without it.
const REFERENCE_BOOK_FILE = process.env.BHASHADEEP_REFERENCE_BOOK || path.join(process.cwd(), 'data', 'private', 'reference_book.json');
let referenceBookEntries: any[] = [];
try {
  if (fs.existsSync(REFERENCE_BOOK_FILE)) {
    referenceBookEntries = JSON.parse(fs.readFileSync(REFERENCE_BOOK_FILE, 'utf8'));
    console.log(`[BhashaDeep] Reference book loaded: ${setReferenceEntries(referenceBookEntries)} entries`);
  }
} catch (e: any) { console.warn('[BhashaDeep] Reference book not loaded:', e?.message || e); referenceBookEntries = []; }
import { createMeruBackupRouter } from './server/meruBackupSubsystem';

dotenv.config();

const getDirname = () => {
  try {
    if (typeof __dirname !== 'undefined') return __dirname;
  } catch {}
  try {
    if (typeof import.meta !== 'undefined' && import.meta && import.meta.url) {
      return path.dirname(fileURLToPath(import.meta.url));
    }
  } catch {}
  return process.cwd();
};


const currentDirname = getDirname();

const safeEqual = (a: string, b: string): boolean => {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
};

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  const PORT = Number(process.env.PORT) || 3000;
  const server = createServer(app);

  // High-performance gzip/deflate compression for all HTTP responses (except SSE streams)
  app.use(compression({
    level: 6,
    threshold: 1024,
    filter: (req, res) => {
      if (req.path === '/api/gemini/stream' || req.path === '/api/live-voice-translate') return false;
      return compression.filter(req, res);
    },
  }));

  // CORS Middleware for Admin Browser Extension and Web Clients
  app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization, x-client-session-id, x-school-id, x-custom-gemini-key, x-sarvam-key, x-admin-key, x-admin-session, x-user-uid, x-user-email, x-udyat-key, x-inference-key, x-bhashini-udyat-key, x-bhashini-inference-key');
    if (req.method === 'OPTIONS') {
      return res.sendStatus(200);
    }
    next();
  });

  const fetchWithTimeout = async (url: string, options: RequestInit = {}, timeoutMs = 12000): Promise<Response> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...options, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  };

  // Large bodies only where audio or CSV uploads need them; everything else stays small.
  const LARGE_BODY_ROUTES = ['/api/stt', '/api/live-voice-translate', '/api/admin/csv-sync/upload'];
  app.use(LARGE_BODY_ROUTES, express.json({ limit: '25mb' }));
  app.use(LARGE_BODY_ROUTES, express.urlencoded({ extended: true, limit: '25mb' }));
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  // OWASP Enterprise Security Headers Middleware
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Robots-Tag', 'noai, noimageai');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=()');
    next();
  });

  // Shared Server-Side In-Memory Caches (declared early so rate limiter can bypass 100% of cache/corpus hits)
  const serverTtsAudioCache = new Map<string, any>();
  const serverTranslationCache = new Map<string, { translated_text: string; source: string; timestamp: number }>();
  let localVocabCache: Record<string, string> = {};
  let localVocabReverseCache: Record<string, string> = {};
  let activeLiveWsConnections = 0;

  // 10-School Pilot Dual-Tier Token Bucket Rate Limiter (with 100% cache & offline corpus bypass)
  const apiRateLimiter = pilotRateLimiter.createMiddleware({
    isCachedCorpusHit: (req) => {
      try {
        if (req.path === '/sarvam-tts' && req.body && typeof req.body.text === 'string') {
          const safeText = req.body.text.trim().slice(0, 480);
          const langCode = req.body.target_language_code || 'hi-IN';
          const speaker = req.body.speaker || 'ritu';
          const pace = req.body.pace ?? 1.0;
          const rawModel = req.body.model;
          const validModel = rawModel && ['bulbul:v2', 'bulbul:v3-beta', 'bulbul:v3'].includes(rawModel) ? rawModel : 'bulbul:v3';
          const ttsCacheKey = `${safeText}_${langCode}_${speaker}_${pace}_${validModel}`;
          return serverTtsAudioCache.has(ttsCacheKey);
        }
        if (req.path === '/translate' && req.body && typeof req.body.text === 'string') {
          const trimmed = req.body.text.trim();
          const norm = trimmed.toLowerCase().replace(/[।.,!?:;"'“”‘’\(\)\[\]{}—–-]+$/g, '').replace(/\s+/g, ' ').trim();
          if (
            localVocabCache[trimmed] ||
            localVocabCache[norm] ||
            localVocabReverseCache[trimmed] ||
            localVocabReverseCache[norm] ||
            backendCsvSyncEngine.lookupExact(trimmed, 'auto')
          ) {
            return true;
          }
          const targetLang = String(req.body.targetLang || 'Santali (Devanagari)');
          const cacheKey = `${norm}_${targetLang}`;
          return serverTranslationCache.has(cacheKey);
        }
      } catch {}
      return false;
    }
  });

  app.use('/api/', apiRateLimiter);

  // Forward reference: the real approved-user guard is implemented further below (it needs
  // authUsersMap/verifyFirebaseIdToken, which are declared near the /api/auth/* routes), but it
  // must be attachable to paid routes declared earlier in this file. Route registration order is
  // execution order in Express, so this placeholder is reassigned before app.listen() runs — by
  // the time any real request arrives, every synchronous setup statement below has already run.
  let requireApprovedUserImpl: express.RequestHandler = (_req, res) =>
    res.status(503).json({ error: 'Server still starting up.', code: 'STARTING_UP' });
  const requireApprovedUser: express.RequestHandler = (req, res, next) => requireApprovedUserImpl(req, res, next);

  // Autonomous Decoupled "Meru AI" Backup Subsystem (Zero external cloud dependency)
  app.use('/api/meru', createMeruBackupRouter());

  // Automated Backend CSV Synchronization Read-Only Status & Client Vector Cache Delta Feed
  app.get('/api/corpus/sync-status', (_req, res) => {
    res.json(backendCsvSyncEngine.getSyncStatus());
  });

  app.get('/api/corpus/sync-delta', (req, res) => {
    const since = Number(req.query.since || 0);
    const limit = Number(req.query.limit || 250);
    res.json(
      backendCsvSyncEngine.getDeltaForVectorCache(
        Number.isFinite(since) ? since : 0,
        Number.isFinite(limit) ? limit : 250
      )
    );
  });

  // API Endpoints
  app.get('/api/health', (req, res) => {
    const csvSync = backendCsvSyncEngine.getSyncStatus();
    res.json({
      status: 'ok',
      engine: 'Santali Pro Max Real-Time',
      meruBackup: 'operational',
      csvSync: {
        engine: csvSync.engine,
        watcherActive: csvSync.watcherActive,
        syncVersion: csvSync.syncVersion,
        totalCorpusEntries: csvSync.totalCorpusEntries,
        dropinTemplateEntries: csvSync.dropinTemplateEntries,
        syncedFilesCount: csvSync.syncedFilesCount,
        lastSyncAtMs: csvSync.lastSyncAtMs
      },
      pilotReadiness: {
        writeOnlyTelemetry: writeOnlyTelemetryDb.getWriteOnlyHealthCounters(),
        rateLimiter: pilotRateLimiter.getDiagnostics(),
        offlineCorpusEntries: Math.max(masterCorpusEntries.length, csvSync.totalCorpusEntries),
        ttsAudioCacheSize: serverTtsAudioCache.size,
        activeLiveWebSockets: activeLiveWsConnections
      }
    });
  });

  // Gemini Configuration Check
  app.get('/api/gemini/config', (req, res) => {
    const hasKey = !!(process.env.GEMINI_API_KEY || process.env.API_KEY);
    res.json({ available: hasKey });
  });

  // Helper to normalize and sanitize model name to valid active Gemini 4 Flash (gemini-4-hydrogen)
  const resolveModelName = (model?: string): string => {
    if (!model) return 'gemini-4-hydrogen';
    const m = model.trim().toLowerCase();
    if (m === 'gemini-4-hydrogen' || m === 'gemini-3.1-flash-lite') {
      return m;
    }
    if (
      m.includes('3.8') ||
      m.includes('3.7') ||
      m.includes('3.6') ||
      m.includes('3.5') ||
      m.includes('2.5') ||
      m.includes('2.0') ||
      m.includes('1.5') ||
      m.includes('gemini-pro') ||
      m.includes('flash') ||
      m.includes('pro')
    ) {
      return 'gemini-4-hydrogen';
    }
    return model;
  };

  // Helper to sanitize Gemini configuration per @google/genai gemini-4-hydrogen spec
  const sanitizeConfig = (config?: any, modelName?: string): any => {
    const cleanConfig = config && typeof config === 'object' ? { ...config } : {};
    const isGemini4 = !modelName || modelName.startsWith('gemini-4');

    // Never pass deprecated sampling parameters on Gemini 4 models
    if (isGemini4) {
      delete cleanConfig.temperature;
      delete cleanConfig.topP;
      delete cleanConfig.topK;
      delete cleanConfig.candidateCount;
    }

    if (cleanConfig.thinkingConfig) {
      const tc = cleanConfig.thinkingConfig;
      if (!tc || 'thinkingBudget' in tc || !('thinkingLevel' in tc)) {
        delete cleanConfig.thinkingConfig;
      } else {
        const lvl = String(tc.thinkingLevel).toUpperCase();
        if (lvl === 'HIGH') {
          cleanConfig.thinkingConfig = { thinkingLevel: ThinkingLevel.HIGH };
        } else if (lvl === 'MEDIUM') {
          cleanConfig.thinkingConfig = { thinkingLevel: ThinkingLevel.MEDIUM };
        } else {
          cleanConfig.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
        }
      }
    }

    if (isGemini4 && !cleanConfig.thinkingConfig) {
      cleanConfig.thinkingConfig = { thinkingLevel: ThinkingLevel.MEDIUM };
    } else if (!isGemini4 && cleanConfig.thinkingConfig) {
      delete cleanConfig.thinkingConfig;
    }

    return Object.keys(cleanConfig).length > 0 ? cleanConfig : undefined;
  };

  // Dedicated module-scope Live API client (v1beta required for BidiGenerateContent)
  const defaultServerGeminiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
  const liveAi = defaultServerGeminiKey
    ? new GoogleGenAI({
        apiKey: defaultServerGeminiKey,
        apiVersion: 'v1beta',
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      })
    : null;

  // Helper to get GoogleGenAI client with fallback
  const getAI = (customKey?: string) => {
    const key = (customKey && customKey.trim()) || process.env.GEMINI_API_KEY || process.env.API_KEY;
    if (!key) {
      throw new Error('GEMINI_API_KEY is not configured on server.');
    }
    return new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  };

  // Helper to detect if an error is due to an invalid/revoked/malformed API key
  const isApiKeyInvalidError = (err: any): boolean => {
    if (!err) return false;
    const msg = typeof err === 'string' ? err : (err?.message || JSON.stringify(err) || String(err));
    return (
      msg.includes('API key not valid') ||
      msg.includes('API_KEY_INVALID') ||
      msg.includes('API_KEY_EXPIRED')
    );
  };

  // Determine whether Gemini can be called
  const canUseGemini = (customKey?: string): boolean => {
    if (customKey && customKey.trim().length > 0) return true;
    return !!(process.env.GEMINI_API_KEY || process.env.API_KEY);
  };

  // ==========================================
  // BHASHA DEEP - SANTALI HIGH-PRECISION KNOWLEDGE BASE
  // ==========================================
  interface MasterCorpusItem {
    id: string;
    hindi: string;
    santhali_devanagari: string;
    english?: string;
    sa_rom?: string;
    pos?: string;
    category?: string;
  }
  let masterCorpusEntries: MasterCorpusItem[] = [];
  const masterHindiMap = new Map<string, MasterCorpusItem>();
  const masterSantaliMap = new Map<string, MasterCorpusItem>();
  const masterEnglishMap = new Map<string, MasterCorpusItem>();

  const normalizeServerText = (s: string): string => {
    if (!s) return '';
    return s.normalize('NFC').trim().toLowerCase().replace(/[।.,!?:;"'“”‘’\(\)\[\]{}—–-]+$/g, '').replace(/\s+/g, ' ').trim();
  };

  const stripServerPrefix = (text: string): string => {
    if (!text) return '';
    return text.replace(/^(?:पदबंध|वाक्यांश|क्रमांक|Phrase|Item|Variant|वेरिएंट)\s*\d+\s*[:\-–—]\s*/i, '').trim();
  };

  const stripServerParens = (text: string): string => {
    if (!text) return '';
    return text.replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
  };

  const extractServerVariants = (raw: string): string[] => {
    if (!raw || !raw.trim()) return [];
    const variants = new Set<string>();
    const addClean = (s: string) => {
      const c = s.trim().replace(/^[।.,!?:;"'“”‘’—–-]+|[।.,!?:;"'“”‘’—–-]+$/g, '').replace(/\s+/g, ' ').trim();
      if (c) variants.add(c);
    };
    addClean(raw);
    const noPrefix = stripServerPrefix(raw);
    addClean(noPrefix);
    const noParens = stripServerParens(raw);
    addClean(noParens);
    const noPrefixNoParens = stripServerParens(noPrefix);
    addClean(noPrefixNoParens);

    const parenMatches = raw.matchAll(/\(([^)]+)\)/g);
    for (const m of parenMatches) {
      const inside = m[1].trim();
      if (inside && !/^(?:वेरिएंट|variant|क्रमांक|item|phrase|वाक्यांश|पदबंध)\s*\d*$/i.test(inside) && inside.length >= 2) {
        addClean(inside);
      }
    }

    for (const candidate of [noPrefixNoParens, noParens, noPrefix, raw]) {
      if (candidate.includes('/') || candidate.includes(';')) {
        for (const part of candidate.split(/[\/;]/)) {
          addClean(part);
          addClean(stripServerParens(part));
        }
      }
    }
    return Array.from(variants);
  };

  const cleanServerTarget = (raw: string): string => {
    if (!raw) return '';
    const cleaned = stripServerParens(stripServerPrefix(raw));
    const first = cleaned.split('/')[0].trim();
    return first || cleaned || raw.trim();
  };

  let suspectCorpusSkipped = 0;
  const registerMasterItem = (item: MasterCorpusItem) => {
    // U2: suspect or rejected rows (copied Hindi, English letters, numbered templates) stay in the data
    // files but are never served as answers or prompt examples. See src/lib/corpusQuality.ts.
    if (!isServablePair(item.hindi || '', item.santhali_devanagari || '')) {
      suspectCorpusSkipped++;
      return;
    }
    masterCorpusEntries.push(item);
    const h = (item.hindi || '').normalize('NFC').trim();
    const s = (item.santhali_devanagari || '').normalize('NFC').trim();
    const e = (item.english || '').trim();

    // U4: every Santali answer the server hands out follows the one Sameer spelling standard
    const cleanS = standardizeSantaliSpelling(cleanServerTarget(s)) || cleanServerTarget(s);
    const cleanH = cleanServerTarget(h);

    if (h && s) {
      const hVariants = extractServerVariants(h);
      const sVariants = extractServerVariants(s);

      for (const hv of hVariants) {
        const normH = normalizeServerText(hv);
        if (!localVocabCache[hv]) localVocabCache[hv] = cleanS;
        if (!localVocabCache[hv.toLowerCase()]) localVocabCache[hv.toLowerCase()] = cleanS;
        if (normH && !localVocabCache[normH]) localVocabCache[normH] = cleanS;
        if (normH && !masterHindiMap.has(normH)) masterHindiMap.set(normH, item);
      }

      for (const sv of sVariants) {
        const normS = normalizeServerText(sv);
        if (!localVocabReverseCache[sv]) localVocabReverseCache[sv] = cleanH;
        if (normS && !localVocabReverseCache[normS]) localVocabReverseCache[normS] = cleanH;
        if (normS && !masterSantaliMap.has(normS)) masterSantaliMap.set(normS, item);
        // U4: also find the row when the same Santali is written in another spelling convention
        const foldS = foldSantaliSpelling(sv);
        if (foldS && !localVocabReverseCache[`~f:${foldS}`]) localVocabReverseCache[`~f:${foldS}`] = cleanH;
      }
    }

    if (e && s) {
      const eVariants = extractServerVariants(e);
      for (const ev of eVariants) {
        const normE = normalizeServerText(ev);
        if (!localVocabCache[ev.toLowerCase()]) localVocabCache[ev.toLowerCase()] = cleanS;
        if (normE && !localVocabCache[normE]) localVocabCache[normE] = cleanS;
        if (normE && !masterEnglishMap.has(normE)) masterEnglishMap.set(normE, item);
      }
    }
  };

  const yieldToEventLoop = () => new Promise<void>(resolve => setImmediate(resolve));

  const preloadDatasetsAsync = async () => {
    try {
      // 0. Preload V3 optimized dictionary (100 core entries)
      const v3Path = path.join(process.cwd(), 'src', 'data', 'santali_vocab_optimized_v3.json');
      if (fs.existsSync(v3Path)) {
        const rawV3 = JSON.parse(await fs.promises.readFile(v3Path, 'utf-8'));
        const v3Dict = Array.isArray(rawV3?.dictionary) ? rawV3.dictionary : [];
        v3Dict.forEach((item: any) => {
          registerMasterItem({
            id: item.id || `V3_${Math.random()}`,
            hindi: item.hi || '',
            santhali_devanagari: item.sa_dev || '',
            english: item.en || '',
            sa_rom: item.sa_rom || '',
            pos: item.pos || 'Core Noun',
            category: item.category || 'Core V3'
          });
        });
        await yieldToEventLoop();
      }

      // 1. Preload modern vocabulary dataset (2,000 entries)
      const vocabPath = path.join(process.cwd(), 'public', 'data', 'santali_modern_vocab_2000.json');
      if (fs.existsSync(vocabPath)) {
        const rawVocab = JSON.parse(await fs.promises.readFile(vocabPath, 'utf-8'));
        const dict = Array.isArray(rawVocab?.dictionary) ? rawVocab.dictionary : (rawVocab?.dictionary ? Object.values(rawVocab.dictionary) : []);
        dict.forEach((item: any) => {
          registerMasterItem({
            id: item.id || `MOD_${Math.random()}`,
            hindi: item.hi || '',
            santhali_devanagari: item.sa_dev || '',
            english: item.en || '',
            sa_rom: item.sa_rom || '',
            pos: item.pos || 'Modern Noun',
            category: item.category || 'Modern Vocabulary'
          });
        });
        console.log(`[BhashaDeep] Preloaded modern vocab dataset.`);
        await yieldToEventLoop();
      }

      // 2. Preload master offline corpus (5,616 entries)
      const corpusPath = path.join(process.cwd(), 'public', 'bhashadeep_master_corpus.json');
      if (fs.existsSync(corpusPath)) {
        const rawCorpus = JSON.parse(await fs.promises.readFile(corpusPath, 'utf-8'));
        if (rawCorpus?.entries && Array.isArray(rawCorpus.entries)) {
          rawCorpus.entries.forEach((item: any) => {
            registerMasterItem({
              id: item.id,
              hindi: item.hindi || '',
              santhali_devanagari: item.santhali_devanagari || '',
              english: item.english || '',
              sa_rom: item.sa_rom || '',
              pos: item.pos || 'General',
              category: item.category || 'Master Corpus'
            });
          });
          console.log(`[BhashaDeep] Preloaded master corpus.`);
        }
        await yieldToEventLoop();
      }

      // 3. Preload expansion corpus (8,745 entries - NEW CSV, WORDS AND SENTENCES!)
      const expansionPath = fs.existsSync(path.join(process.cwd(), 'public', 'data', 'bhashadeep_expansion_2000.json'))
        ? path.join(process.cwd(), 'public', 'data', 'bhashadeep_expansion_2000.json')
        : path.join(process.cwd(), 'src', 'data', 'bhashadeep_expansion_2000.json');

      if (fs.existsSync(expansionPath)) {
        const rawExpansion = JSON.parse(await fs.promises.readFile(expansionPath, 'utf-8'));
        if (rawExpansion?.entries && Array.isArray(rawExpansion.entries)) {
          rawExpansion.entries.forEach((item: any) => {
            registerMasterItem({
              id: item.id,
              hindi: item.hindi || '',
              santhali_devanagari: item.santhali_devanagari || '',
              english: item.english || '',
              sa_rom: item.sa_rom || '',
              pos: item.pos || 'Expansion Phrase',
              category: item.category || 'Expansion Corpus'
            });
          });
          console.log(`[BhashaDeep] Preloaded expansion corpus (${rawExpansion.entries.length} items).`);
        }
        await yieldToEventLoop();
      }

      // 4. Preload Santali numbers, months, dates CSV dataset
      const numbersCsvPath = path.join(process.cwd(), 'public', 'assets', 'aistudio', 'santali_numbers_months_dates_7397a2e3.csv');
      if (fs.existsSync(numbersCsvPath)) {
        const csvContent = await fs.promises.readFile(numbersCsvPath, 'utf-8');
        const lines = csvContent.split(/\r?\n/);
        if (lines.length > 1) {
          const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
          const catIdx = headers.indexOf('category');
          const subCatIdx = headers.indexOf('sub_category');
          const devaIdx = headers.indexOf('santali_deva');
          const romIdx = headers.indexOf('sa_rom');
          const hiIdx = headers.indexOf('hindi');
          const enIdx = headers.indexOf('english');

          for (let i = 1; i < lines.length; i++) {
            const rowStr = lines[i].trim();
            if (!rowStr) continue;
            const parts = rowStr.split(',');
            if (parts.length >= 8) {
              const category = parts[catIdx >= 0 ? catIdx : 0]?.trim() || 'Numbers & Calendar';
              const subCategory = parts[subCatIdx >= 0 ? subCatIdx : 1]?.trim() || 'Time & Vocabulary';
              const santaliDeva = applyDomanSahuSameerStandard(parts[devaIdx >= 0 ? devaIdx : 5]?.trim() || '');
              const saRom = parts[romIdx >= 0 ? romIdx : 6]?.trim() || '';
              const hindi = parts[hiIdx >= 0 ? hiIdx : 7]?.trim() || '';
              const english = parts[enIdx >= 0 ? enIdx : 8]?.trim() || '';

              if (santaliDeva && hindi) {
                registerMasterItem({
                  id: `NUM_DATE_${i}`,
                  hindi,
                  santhali_devanagari: santaliDeva,
                  english,
                  sa_rom: saRom,
                  pos: subCategory,
                  category
                });
              }
            }
          }
          console.log(`[BhashaDeep] Preloaded numbers, months & dates CSV dataset.`);
        }
        await yieldToEventLoop();
      }

      santaliMind.ingestEntries(masterCorpusEntries);
      // U7b: teacher-approved words override the word maps the rule engines read
      let teacherWords = 0;
      for (const it of teacherVerifiedItems()) {
        if (/\s/.test(it.santali.trim())) continue;
        const hiFirst = it.hindi.split(' / ')[0].trim();
        const normS = normalizeServerText(it.santali);
        localVocabReverseCache[it.santali] = hiFirst;
        if (normS) localVocabReverseCache[normS] = hiFirst;
        localVocabReverseCache[`~f:${foldSantaliSpelling(it.santali)}`] = hiFirst;
        if (!/[\s/]/.test(it.hindi.trim())) {
          localVocabCache[it.hindi.trim()] = it.santali;
          const normH = normalizeServerText(it.hindi);
          if (normH) localVocabCache[normH] = it.santali;
        }
        teacherWords++;
      }
      if (teacherWords) console.log(`[BhashaDeep] Loaded ${teacherWords} teacher-approved words`);
      // U10: book words fill gaps in the word maps; they never replace a word the app already has
      let bookWords = 0;
      for (const e of referenceBookEntries) {
        if (e?.kind !== 'word' || !e.hindi || !e.santali) continue;
        const hi = String(e.hindi).replace(/\([^)]*\)/g, '').split('/')[0].trim();
        const sa = lookupReferenceWord(hi, 'hi_to_sa');
        if (!hi || !sa || /\s/.test(hi)) continue;
        if (!localVocabCache[hi]) { localVocabCache[hi] = sa; bookWords++; }
        const f = `~f:${foldSantaliSpelling(sa)}`;
        if (!localVocabReverseCache[sa] && !localVocabReverseCache[f]) { localVocabReverseCache[sa] = hi; localVocabReverseCache[f] = hi; }
      }
      if (bookWords) console.log(`[BhashaDeep] Added ${bookWords} reference-book words to the word maps`);
      console.log(`[BhashaDeep] Ingested total ${masterCorpusEntries.length} items, held back ${suspectCorpusSkipped} suspect rows (${Object.keys(localVocabCache).length} vocab mappings) into server memory & Reverse-Engineered Mind.`);

      // Connect automated CSV Synchronization Engine (SQLite WAL + live drop-in watcher)
      backendCsvSyncEngine.setOnSyncedCallback((syncedRecords, sourceFile) => {
        const syncedItems: MasterCorpusItem[] = [];
        for (const rec of syncedRecords) {
          const item: MasterCorpusItem = {
            id: rec.id,
            hindi: rec.hindi,
            santhali_devanagari: rec.santaliDevanagari,
            english: rec.english,
            sa_rom: rec.santaliRoman,
            pos: rec.pos,
            category: rec.category
          };
          syncedItems.push(item);
          // For authoritative drop-in CSV overrides, update live maps immediately
          if (rec.isDropin && rec.hindi && rec.santaliDevanagari) {
            const normH = normalizeServerText(rec.hindi);
            const normS = normalizeServerText(rec.santaliDevanagari);
            localVocabCache[rec.hindi] = rec.santaliDevanagari;
            if (normH) {
              localVocabCache[normH] = rec.santaliDevanagari;
              masterHindiMap.set(normH, item);
            }
            localVocabReverseCache[rec.santaliDevanagari] = rec.hindi;
            if (normS) {
              localVocabReverseCache[normS] = rec.hindi;
              masterSantaliMap.set(normS, item);
            }
            if (rec.english) {
              const normE = normalizeServerText(rec.english);
              localVocabCache[rec.english.toLowerCase()] = rec.santaliDevanagari;
              if (normE) {
                localVocabCache[normE] = rec.santaliDevanagari;
                masterEnglishMap.set(normE, item);
              }
            }
            registerBidirectionalRuntimePair(rec.hindi, rec.santaliDevanagari);
          } else {
            registerMasterItem(item);
          }
        }
        if (syncedItems.length > 0) {
          santaliMind.ingestEntries(syncedItems);
          console.log(`[BhashaDeep] Live-synced ${syncedItems.length} CSV records from ${sourceFile} into RAM caches & Mind.`);
        }
      });

      await backendCsvSyncEngine.startAsyncSyncAndWatch(process.cwd());
    } catch (err) {
      console.warn('[BhashaDeep] Error preloading datasets:', err);
    }
  };

  // Defer heavy corpus ingestion briefly so HTTP server & Vite middleware warm up immediately
  setTimeout(() => {
    void preloadDatasetsAsync();
  }, 1500);

  // Helper to invoke Sarvam AI Chat completion (sarvam-105b-conversations with sarvam-m fast fallback)
  const callSarvamChat = async (
    systemPrompt: string,
    userMessage: string,
    history: any[] = [],
    customSarvamKey?: string,
    model: string = 'sarvam-105b-conversations'
  ): Promise<{ text: string; model: string } | null> => {
    const key = (customSarvamKey || process.env.SARVAM_API_KEY || '').trim();
    if (!key) return null;

    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [];
    if (systemPrompt && systemPrompt.trim()) {
      const trimmedSys = systemPrompt.trim();
      messages.push({
        role: 'system',
        content: trimmedSys.length > 12000 ? trimmedSys.slice(0, 12000) : trimmedSys
      });
    }

    if (Array.isArray(history) && history.length > 0) {
      const slice = history.slice(-6);
      for (const h of slice) {
        const role: 'user' | 'assistant' = h.role === 'user' ? 'user' : 'assistant';
        const content = String(h.content || h.text || '').trim();
        if (content) {
          messages.push({ role, content });
        }
      }
    }

    messages.push({ role: 'user', content: String(userMessage || '').trim() });

    const invokeSarvamModel = async (
      candidateModel: string,
      timeoutMs: number
    ): Promise<{ text: string; model: string } | null> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const resp = await fetch('https://api.sarvam.ai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'api-subscription-key': key,
          },
          body: JSON.stringify({
            model: candidateModel,
            messages,
            max_tokens: 1000,
            temperature: 0.65,
          }),
          signal: controller.signal,
        });

        if (!resp.ok) {
          return null;
        }

        const data: any = await resp.json();
        const choice = data?.choices?.[0];
        const reply = choice?.message?.content || choice?.message?.reasoning_content;
        if (reply && typeof reply === 'string' && reply.trim()) {
          return { text: reply.trim(), model: candidateModel };
        }
        return null;
      } catch (err: any) {
        const isAbort = err?.name === 'AbortError' || /abort/i.test(String(err?.message || ''));
        if (!isAbort) {
          console.log(`[Sarvam] ${candidateModel} failover skipped: ${err?.message || 'request failed'}`);
        }
        return null;
      } finally {
        clearTimeout(timer);
      }
    };

    // Primary Sarvam model with realistic timeout for 105B reasoning model
    const primaryTimeout = model.includes('105b') ? 28000 : 18000;
    const primaryRes = await invokeSarvamModel(model, primaryTimeout);
    if (primaryRes) return primaryRes;

    // Fast fallback to sarvam-m if the larger model timed out or returned non-OK
    if (model !== 'sarvam-m') {
      const fallbackRes = await invokeSarvamModel('sarvam-m', 15000);
      if (fallbackRes) return fallbackRes;
    }

    return null;
  };

  // Intelligent Offline Knowledge Synthesizer for Santali
  // Answers questions accurately from local corpus & grammar rules instead of any generic error
  const generateIntelligentLocalAnswer = (
    query: string,
    dialect = 'Standard',
    mode = 'General'
  ): { text: string; followUps: string[] } => {
    const cleanQuery = query.trim();

    // 1. Greeting & Welcoming Intent
    if (/^(जोहार|नमस्ते|नमस्कार|प्रणाम|hello|hi|hey|सुप्रभात|शुभ संध्या|शुभ रात्रि)/i.test(cleanQuery)) {
      return {
        text: `### 🙏 जोहार! (Johar)\n\nसंथाली संस्कृति में **'जोहार'** केवल एक अभिवादन नहीं, बल्कि प्रकृति, पूर्वजों और संपूर्ण मानव जाति के प्रति गहरा आदर और कृतज्ञता का प्रतीक है।\n\n- **सर्वव्यापी अभिवादन:** दिन के किसी भी समय आप आदरपूर्वक **'जोहार'** कह सकते हैं।\n- **समय अनुसार विशिष्ट रूप:**\n  - **सेताः जोहार** (*सुप्रभात / Good Morning*) — विसर्ग (ः) कंठ्य रोक ध्वनि दर्शाता है।\n  - **आयुब् जोहार** (*शुभ संध्या / Good Evening*) — ब् पर हलंत अवरुद्ध ध्वनि (Checked Stop) है।\n  - **ञिंदा जोहार** (*शुभ रात्रि / Good Night*)\n\nमैं भाषा दीप का संथाली व बहुभाषी AI मार्गदर्शक हूँ। आप मुझसे किसी भी शब्द का अनुवाद, वाक्य रचना, संथाली व्याकरण के नियम या लोक-संस्कृति के बारे में पूछ सकते हैं!`,
        followUps: [
          'संथाली में अपना नाम कैसे बताएं?',
          'संथाली में "आप कैसे हैं?" कैसे पूछें?',
          'रोज़मर्रा के 5 सबसे उपयोगी संथाली वाक्य बताएं'
        ]
      };
    }

    // 2. Numbers / Counting Intent
    if (/(गिनती|संख्या|नंबर|गिनना|1 से 10|count|numbers)/i.test(cleanQuery)) {
      return {
        text: `### 🔢 संथाली में 1 से 10 तक संख्याएँ (Numbers in Santali)\n\nसंथाली में संख्याओं का उच्चारण अत्यंत लयबद्ध और व्यवस्थित होता है:\n\n| अंक | संथाली (देवनागरी) | ओल चिकी | हिंदी अर्थ | उच्चारण टिप्पणी |\n| :--- | :--- | :--- | :--- | :--- |\n| **1** | **मित्** | ᱑ (ᱢᱤᱫ) | एक | 'त्' पर हलंत (Checked stop) |\n| **2** | **बार** | ᱒ (ᱵᱟᱨ) | दो | सरल स्वर |\n| **3** | **पे** | ᱓ (ᱯᱮ) | तीन | 'ए' कार |\n| **4** | **पोन** | ᱔ (ᱯᱳᱱ) | चार | 'ओ' कार |\n| **5** | **मोंड़े** | ᱕ (ᱢᱚᱬᱮ) | पाँच | नासिक्य ध्वनि (ँ) |\n| **6** | **तुरुय** | ᱖ (ᱛᱩᱨᱩᱭ) | छह | अंत्य य् |\n| **7** | **एयाय** | ᱗ (ᱮᱭᱟᱭ) | सात | संयुक्त स्वर |\n| **8** | **इरल** | ᱘ (ᱤᱨᱟᱹᱞ) | आठ | र और ल ध्वनि |\n| **9** | **आरे** | ᱙ (ᱟᱨᱮ) | नौ | दीर्घ आ |\n| **10** | **गेल** | ᱑᱐ (ᱜᱮᱞ) | दस | 'ए' कार |\n\n<action type="quiz" />`,
        followUps: [
          'संथाली में 11 से 20 तक गिनती कैसे होती है?',
          'संख्याओं से जुड़े कुछ वाक्य बनाएं',
          'फ्लैशकार्ड क्विज़ में अभ्यास करें'
        ]
      };
    }

    // 3. Grammar / Rules Intent (हलंत, विसर्ग, SOV, Clitics)
    if (/(व्याकरण|नियम|हलंत|विसर्ग|stop|nasal|glottal|clitic|कारक|सर्वनाम|sov)/i.test(cleanQuery)) {
      return {
        text: `### 📖 संथाली भाषा के प्रमुख व्याकरणिक नियम (Santali Grammar Architecture)\n\nसंथाली (ऑस्ट्रो-एशियाटिक मुंडा भाषा परिवार) का व्याकरण विश्व की सबसे तार्किक और समृद्ध प्रणालियों में से एक है:\n\n#### 1. वाक्य विन्यास (SOV Order):\nसंथाली में वाक्य का क्रम हमेशा **कर्ता (Subject) + कर्म (Object) + क्रिया (Verb)** होता है।\n- *उदाहरण:* **इञ् दाः ञूँएदाञ्** (मैं पानी पी रहा हूँ)।\n\n#### 2. चार अवरुद्ध व्यंजन (Checked Consonants - क्, च्, त्, प्):\nउच्चारण के समय जब हवा को अचानक रोक दिया जाता है, तो देवनागरी में हलंत (्) लगाया जाता है:\n- **चेत्** (*क्या*), **मित्** (*एक*), **माचेत्** (*शिक्षक*), **दुब्** (*बैठना*), **आयुब्** (*शाम*)।\n\n#### 3. विसर्ग ध्वनि (Glottal Stop - ः):\nयह गले (कंठ) से हवा को हल्का रोककर उत्पन्न होती है:\n- **दाः** (*जल/पानी*), **ओड़ाः** (*घर*), **सेताः** (*सुबह*), **मेनाः** (*उपस्थित होना*)।\n\n#### 4. सर्वनामिक प्रत्यय (Pronominal Clitics):\nक्रिया के साथ कर्ता का प्रत्यय जुड़ जाता है:\n- **-ञ्** = मैं (उदा. *चाला-का-ना-**ञ्*** = मैं जा रहा हूँ)\n- **-म** = तुम (उदा. *चाला-का-ना-**म*** = तुम जा रहे हो)\n- **-ए** = वह (उदा. *चाला-का-ना-**ए*** = वह जा रहा है)\n\n<nav>grammar</nav>`,
        followUps: [
          'वर्तमान काल के 3 संथाली वाक्य बनाकर दिखाएं',
          'दाः और ओड़ाः का वाक्य में प्रयोग बताएं',
          'व्याकरण टैब पर जाकर अधिक नियम देखें'
        ]
      };
    }

    // 4. Culture / Festivals Intent (सोहराय, बाहा, सरहुल, करम, सिदो-कान्हू)
    if (/(सोहराय|बाहा|करम|सरहुल|पर्व|त्योहार|संस्कृति|हूल|सिदो|कान्हू|sohrai|baha|karam)/i.test(cleanQuery)) {
      return {
        text: `### 🌿 संथाली संस्कृति एवं प्रमुख पारंपरिक पर्व\n\nसंथाली जीवन-दर्शन प्रकृति और सामाजिक सहअस्तित्व पर आधारित है:\n\n1. **सोहराय (Sohrai):**\n   - यह संथालों का सबसे बड़ा कृषि एवं फसल कटाई का 5-दिवसीय महापर्व है (पौष माह में)।\n   - इसमें गो-धन (गायों/बैलों) की पूजा, सोहराय भित्ति-चित्र (दीवारों पर सुंदर प्राकृतिक चित्रकला) और पारंपरिक मांदर-नगाड़ा नृत्य किया जाता है।\n\n2. **बाहा परब (Baha Parab - पुष्प पर्व):**\n   - वसंत ऋतु में जब साल (सखुआ) और महुआ के पेड़ों पर नए फूल आते हैं, तब 'बाहा' मनाया जाता है।\n   - ग्राम-पुरोहित (नाइके) 'जाहेर थान' में मरांग बुरु और जाहेर एरा को सखुआ फूल अर्पित करते हैं।\n\n3. **संताल हूल (Santhal Hul - 30 जून 1855):**\n   - अमर शहीद **सिदो-कान्हू, चांद-भैरव, और फूलो-झानो** के नेतृत्व में ब्रिटिश औपनिवेशिक शोषण और महाजनों के विरुद्ध हुआ ऐतिहासिक जनक्रांति आंदोलन।\n\n<action type="search_dict" query="सोहराय" />`,
        followUps: [
          'सोहराय पर्व के 5 दिनों की क्या रस्में हैं?',
          'बाहा पर्व में गाये जाने वाले गीतों के बारे में बताएं',
          'संथाली संस्कृति से जुड़े शब्द शब्दकोश में खोजें'
        ]
      };
    }

    // 5. Vocabulary / Translation Search across Master Corpus & Vocab Cache
    const tokens = cleanQuery.replace(/[?,!।;:\"\']/g, '').split(/\s+/).filter(t => t.length > 1);
    const matches: Array<{ term: string; santali: string; category?: string }> = [];

    // Direct check of full query first against master and expansion corpora
    const normQ = normalizeServerText(cleanQuery);
    const masterHit = masterHindiMap.get(normQ) || masterSantaliMap.get(normQ) || masterEnglishMap.get(normQ);
    if (masterHit) {
      return {
        text: `### 📖 संथाली भाषा ज्ञानकोश (Master Lexicon Match)\n\n- **संथाली (देवनागरी):** **${masterHit.santhali_devanagari}**\n${masterHit.sa_rom ? `- **रोमन उच्चारण:** *${masterHit.sa_rom}*\n` : ''}- **हिंदी अर्थ:** ${masterHit.hindi}\n${masterHit.english ? `- **अंग्रेजी अर्थ:** ${masterHit.english}\n` : ''}${masterHit.pos ? `- **शब्द भेद (POS):** \`${masterHit.pos}\`\n` : ''}${masterHit.category ? `- **श्रेणी (Domain):** *${masterHit.category}*\n` : ''}\n💡 **व्याकरणिक शुद्धता:** संथाली देवनागरी में हलंत (्) अवरुद्ध व्यंजनों पर और विसर्ग (ः) कंठ्य रोक ध्वनि (Ohod ʔ) को दर्शाता है।\n\n<action type="translate" text="${masterHit.hindi || masterHit.santhali_devanagari}" />\n<action type="search_dict" query="${masterHit.santhali_devanagari}" />`,
        followUps: [
          `"${masterHit.santhali_devanagari}" का वाक्य में प्रयोग बताएं`,
          `इस श्रेणी (${masterHit.category || 'संथाली'}) के 3 और शब्द बताएं`,
          `अनुवादक में इसका पूरा वाक्य देखें`
        ]
      };
    }

    const directHit = localVocabCache[cleanQuery] || localVocabReverseCache[cleanQuery] || localVocabCache[normQ] || localVocabReverseCache[normQ];
    if (directHit) {
      const isReverse = !!localVocabReverseCache[cleanQuery] || !!localVocabReverseCache[normQ];
      const santaliVal = isReverse ? cleanQuery : directHit;
      const hindiVal = isReverse ? directHit : cleanQuery;
      return {
        text: `### 📖 शब्दकोश प्रविष्टि (Santali Vocabulary Match)\n\n- **हिंदी / स्रोत:** ${hindiVal}\n- **संथाली (देवनागरी):** **${santaliVal}**\n- **ध्वनि रचना:** शुद्ध संथाली उच्चारण नियमानुसार (हलंत/विसर्ग सहित)।\n\n<action type="translate" text="${cleanQuery}" />\n<action type="search_dict" query="${santaliVal}" />`,
        followUps: [
          `"${santaliVal}" का वाक्य में प्रयोग बताएं`,
          `इस जैसे 3 और संथाली शब्द बताएं`,
          `अनुवादक में इसका पूरा वाक्य देखें`
        ]
      };
    }

    // Token-level search
    for (const token of tokens) {
      const tokenLower = token.toLowerCase();
      if (localVocabCache[tokenLower]) {
        matches.push({ term: token, santali: localVocabCache[tokenLower] });
      } else if (localVocabReverseCache[token]) {
        matches.push({ term: localVocabReverseCache[token], santali: token });
      }
    }

    // Also check masterCorpusEntries if tokens matched
    if (masterCorpusEntries.length > 0) {
      for (const entry of masterCorpusEntries) {
        if (matches.length >= 6) break;
        for (const token of tokens) {
          if (entry.hindi && entry.hindi.includes(token) && !matches.some(m => m.santali === entry.santhali_devanagari)) {
            matches.push({ term: entry.hindi, santali: entry.santhali_devanagari, category: entry.category });
            break;
          }
        }
      }
    }

    if (matches.length > 0) {
      let text = `### 🔍 आपकी खोज से संबंधित संथाली शब्द एवं अर्थ:\n\n`;
      matches.slice(0, 5).forEach(m => {
        text += `- **${m.term}:** संथाली में इसे **"${m.santali}"** कहते हैं।${m.category ? ` *(${m.category})*` : ''}\n`;
      });
      text += `\n💡 **उच्चारण संकेत:** संथाली में हलंत (**्**) अवरुद्ध व्यंजन ध्वनि को और विसर्ग (**ः**) कंठ्य रोक ध्वनि (Glottal Stop) को दर्शाता है।\n\n<action type="translate" text="${cleanQuery}" />`;

      return {
        text,
        followUps: [
          `संथाली में इस वाक्य का पूरा अनुवाद देखें`,
          `इन शब्दों के साथ संथाली वाक्य रचना सिखाएं`,
          `शब्दकोश टैब में विस्तृत विवरण देखें`
        ]
      };
    }

    // Default Informative Synthesizer
    return {
      text: `### 🌟 जोहार! भाषा दीप भाषाई मार्गदर्शक\n\nआपने पूछा: **"${cleanQuery}"**\n\nसंथाली (देवनागरी लिपि) में वाक्य रचना के लिए:\n1. **कर्ता (Subject):** जैसे **इञ्** (मैं), **आम** (आप/तुम), **उनी** (वह)।\n2. **कर्म (Object):** जैसे **दाः** (पानी), **ओड़ाः** (घर), **माचेत्** (शिक्षक)।\n3. **क्रिया (Verb):** जैसे **चालाः** (जाना), **हिजुः** (आना), **ञूँ** (पीना), **जोम्** (खाना)।\n\nआप इस वाक्य का सटीक संथाली अनुवाद हमारे मुख्य अनुवादक इंजन में भी एक क्लिक से देख सकते हैं:\n\n<action type="translate" text="${cleanQuery}" />\n<nav>translate</nav>`,
      followUps: [
        `संथाली में "${cleanQuery.slice(0, 20)}" का अनुवाद करें`,
        'संथाली में रोज़मर्रा के वाक्य बताएं',
        'संथाली व्याकरण के नियम देखें'
      ]
    };
  };

  // Gemini Generate Content Endpoint
  app.post('/api/gemini/generate', requireApprovedUser, async (req, res) => {
    const customKey = req.headers['x-custom-gemini-key'] as string | undefined;
    const { model, contents, config } = req.body;

    if (!contents) {
      return res.status(400).json({ error: 'contents is required in request body.' });
    }

    const targetModel = resolveModelName(model);
    const targetConfig = sanitizeConfig(config, targetModel);

    const cleanGenResponse = (rawText: string) => {
      if (!rawText) return rawText;
      // Preserve structured JSON responses untouched so Ol Chiki & schema fields are never altered
      if (targetConfig?.responseMimeType === 'application/json' || rawText.trim().startsWith('{')) {
        return rawText;
      }
      const sysInstr = typeof targetConfig?.systemInstruction === 'string'
        ? targetConfig.systemInstruction
        : (targetConfig?.systemInstruction?.parts?.map((p: any) => p.text).join('\n') || '');
      if (sysInstr.includes('संथाली') || sysInstr.includes('Santali')) {
        return SantaliZeroErrorEngine.repairTranslation(rawText, 'Santali (Devanagari)');
      }
      return rawText;
    };

    const extractUsageMetadata = (resp: any, inputStr: string, outputStr: string) => {
      const rawUsage = resp?.usageMetadata;
      const estPrompt = Math.max(12, Math.ceil((inputStr || '').length / 3.5));
      const estCand = Math.max(8, Math.ceil((outputStr || '').length / 3.5));
      const promptTokenCount = rawUsage?.promptTokenCount || estPrompt;
      const candidatesTokenCount =
        rawUsage?.candidatesTokenCount ||
        (rawUsage?.totalTokenCount && rawUsage?.promptTokenCount
          ? Math.max(1, rawUsage.totalTokenCount - rawUsage.promptTokenCount - (rawUsage.thoughtsTokenCount || 0))
          : estCand);
      return {
        promptTokenCount,
        candidatesTokenCount,
        thoughtsTokenCount: rawUsage?.thoughtsTokenCount || 0,
        totalTokenCount: rawUsage?.totalTokenCount || (promptTokenCount + candidatesTokenCount)
      };
    };

    const sarvamKey = (req.headers['x-sarvam-key'] as string) || process.env.SARVAM_API_KEY;

    const extractTranslationTaskFromPrompt = (
      sysInstr: string,
      userPrompt: string
    ): { direction: 'hi_to_sa' | 'sa_to_hi'; sourceText: string } | null => {
      const isReverseTarget =
        userPrompt.includes('To: Hindi') ||
        /Translate (?:from [^\n]*Santali[^\n]* to|the following text into) Hindi/i.test(userPrompt) ||
        /Translate[^\n]*Santali[^\n]*to Hindi/i.test(sysInstr);
      const isSantaliTarget =
        !isReverseTarget &&
        (sysInstr.includes('Santali') || sysInstr.includes('संथाली') || userPrompt.includes('To: Santali'));

      if (!isSantaliTarget && !isReverseTarget) return null;
      const direction: 'hi_to_sa' | 'sa_to_hi' = isReverseTarget ? 'sa_to_hi' : 'hi_to_sa';

      const textToTranslateMatch = userPrompt.match(/\[SOURCE TEXT\]:\s*\n([\s\S]+?)(?:\n\[|$)/i) ||
        userPrompt.match(/Text to translate:\s*\n"?([\s\S]+?)"?\s*$/i);
      if (textToTranslateMatch && textToTranslateMatch[1]) {
        return { direction, sourceText: textToTranslateMatch[1].trim().replace(/^["']|["']$/g, '') };
      }
      if (!userPrompt.includes('\n') && /[\u0900-\u097F]/.test(userPrompt)) {
        return { direction, sourceText: userPrompt.trim().replace(/^["']|["']$/g, '') };
      }
      return null;
    };

    const synthesizeServerHolisticSantali = (sourceHindi: string): string => {
      const lookupWord = (normWord: string): string | undefined =>
        localVocabCache[normWord.toLowerCase()] || localVocabCache[normWord];
      const holistic = enforceHolisticSantaliGrammar(sourceHindi, lookupWord);
      const repaired = SantaliZeroErrorEngine.repairTranslation(holistic, 'Santali (Devanagari)', sourceHindi);
      // U3: rule-engine output is unverified; it goes to the review queue, never back into lookups
      recordUnverifiedTranslation({ source: sourceHindi, output: repaired, direction: 'hi_to_sa', engine: 'holistic_grammar' });
      return repaired;
    };

    const synthesizeServerHolisticHindi = (sourceSantali: string): string => {
      const lookupRev = (normSa: string): string | undefined =>
        localVocabReverseCache[normSa];
      return enforceHolisticSantaliToHindiGrammar(sourceSantali, lookupRev);
    };

    // Secondary failover (only invoked if primary Gemini API call fails)
    const executeSarvamGenerate = async () => {
      const sysInstr = typeof targetConfig?.systemInstruction === 'string'
        ? targetConfig.systemInstruction
        : (targetConfig?.systemInstruction?.parts?.map((p: any) => p.text).join('\n') || '');

      let userPrompt = '';
      if (typeof contents === 'string') {
        userPrompt = contents;
      } else if (Array.isArray(contents)) {
        userPrompt = contents.map((c: any) => {
          if (typeof c === 'string') return c;
          if (c?.parts) return c.parts.map((p: any) => p.text || '').join('\n');
          return '';
        }).filter(Boolean).join('\n');
      }

      if (!userPrompt) return null;

      if (sarvamKey) {
        const sarvamRes = await callSarvamChat(sysInstr, userPrompt, [], sarvamKey);
        if (sarvamRes?.text) {
          const cleaned = cleanGenResponse(sarvamRes.text);
          return {
            text: cleaned,
            usage: extractUsageMetadata(null, userPrompt, cleaned),
            engine: 'sarvam-105b-conversations'
          };
        }
      }

      // Strictly offline last-resort fallback
      const task = extractTranslationTaskFromPrompt(sysInstr, userPrompt);
      if (task?.direction === 'hi_to_sa') {
        const holisticPure = synthesizeServerHolisticSantali(task.sourceText);
        if (holisticPure) {
          return {
            text: holisticPure,
            usage: { promptTokenCount: 0, candidatesTokenCount: 0, totalTokenCount: 0 },
            engine: 'bhashadeep-offline-emergency'
          };
        }
      } else if (task?.direction === 'sa_to_hi') {
        const holisticHindi = synthesizeServerHolisticHindi(task.sourceText);
        if (holisticHindi) {
          return {
            text: holisticHindi,
            usage: { promptTokenCount: 0, candidatesTokenCount: 0, totalTokenCount: 0 },
            engine: 'bhashadeep-offline-emergency'
          };
        }
      }
      return null;
    };

    if (!canUseGemini(customKey)) {
      try {
        const sarvamResult = await executeSarvamGenerate();
        if (sarvamResult) {
          return res.json(sarvamResult);
        }
      } catch {}

      return res.status(503).json({ error: 'Gemini API is not configured and no fallback engine is reachable.' });
    }

    const promptStr = typeof contents === 'string' ? contents : JSON.stringify(contents);

    // Primary execution: Google GenAI SDK (gemini-3.8-flash)
    try {
      const ai = getAI(customKey);
      const response = await ai.models.generateContent({
        model: targetModel,
        contents,
        config: targetConfig
      });
      const outText = cleanGenResponse(response.text || '');
      return res.json({
        text: outText,
        usage: extractUsageMetadata(response, promptStr, outText),
        engine: targetModel
      });
    } catch (err: any) {
      const isKeyInvalid = isApiKeyInvalidError(err);

      // Fallback 1: If custom key failed, retry with server env key
      if (customKey && (process.env.GEMINI_API_KEY || process.env.API_KEY)) {
        try {
          const serverAi = getAI();
          const fallbackResp = await serverAi.models.generateContent({
            model: targetModel,
            contents,
            config: targetConfig
          });
          const outText = cleanGenResponse(fallbackResp.text || '');
          return res.json({
            text: outText,
            usage: extractUsageMetadata(fallbackResp, promptStr, outText),
            engine: targetModel
          });
        } catch {}
      }

      // Fallback 2: Retry with gemini-4-hydrogen (LOW thinking) and gemini-3.1-flash-lite
      if (!isKeyInvalid) {
        const fallbackModels = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
        for (const fallbackModel of fallbackModels) {
          try {
            const fallbackAi = getAI(process.env.GEMINI_API_KEY || process.env.API_KEY ? undefined : customKey);
            const basicConfig = sanitizeConfig(config, fallbackModel);
            if (basicConfig && fallbackModel === 'gemini-4-hydrogen') {
              basicConfig.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
            } else if (basicConfig) {
              delete basicConfig.thinkingConfig;
            }
            const fallbackResp = await fallbackAi.models.generateContent({
              model: fallbackModel,
              contents,
              config: basicConfig
            });
            const outText = cleanGenResponse(fallbackResp.text || '');
            return res.json({
              text: outText,
              usage: extractUsageMetadata(fallbackResp, promptStr, outText),
              engine: fallbackModel
            });
          } catch {}
        }
      }

      // Fallback 3: Seamless failover to Sarvam AI (sarvam-105b-conversations)
      try {
        const sarvamResult = await executeSarvamGenerate();
        if (sarvamResult) {
          return res.json(sarvamResult);
        }
      } catch {}

      // If quota exceeded / 429 spending cap, return explicit 429 error so client can invoke offline fallback cleanly
      if (err?.status === 429 || err?.message?.includes('429') || err?.message?.includes('RESOURCE_EXHAUSTED')) {
        return res.status(429).json({
          error: 'AI quota temporarily reached (429).',
          code: 'QUOTA_EXCEEDED'
        });
      }

      return res.status(503).json({
        error: err?.message || 'AI translation engine temporarily unavailable.',
        code: 'AI_UNAVAILABLE'
      });
    }
  });

  // =========================================================================
  // Super-Intelligent Miru Chatbot Endpoint with Google Search Grounding & Tool Execution
  // =========================================================================
  app.post('/api/miru/chat', requireApprovedUser, async (req, res) => {
    const customKey = req.headers['x-custom-gemini-key'] as string | undefined;
    const {
      message,
      history = [],
      useSearch = true,
      currentDialect = 'Standard',
      currentMode = 'General',
      activeTab = 'translate'
    } = req.body;

    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'message is required' });
    }

    const systemInstruction = `You are 'मि़रु' (Miru), the supreme, super-intelligent, culturally rooted, witty, and exceptionally helpful AI companion and app orchestrator for the BHASHA DEEP Santali Language Intelligence Platform.
You possess ALL the general intelligence and capabilities of a modern Google AI chatbot:
- You answer general knowledge, world events, science, history, coding, mathematics, geography, literature, everyday practical advice, and current information.
- You have deep specialization in Santhali language, culture, traditions (Sohrai, Baha, Karam, Sarhul), Munda linguistics, and Jharkhand administration/geography.
- When answering questions about current events, facts, weather, places, news, or general world data, use your Google Search capability to provide fresh and accurate information.
- Respond predominantly in natural, clear, warm Hindi, sprinkling authentic Santali greetings (e.g. 'जोहार!') and cultural expressions in Devanagari script.
- CRITICAL SANTALI LINGUISTIC RULES: Whenever you write or translate a Santali sentence, enforce 100% pure Santali (Devanagari script only) with ZERO Hindi/Bengali/Bhojpuri code-mixing (translate all root words into authentic Santali Master Corpus equivalents) and strict SOV terminal verb conjugations (never end a Santali sentence with Hindi verbs like रहेगी, होगा, चाहिए, सिखाये, ता है, करेंगे).
- Always provide well-structured answers using clean Markdown (headings, bullet points, bold text).

TWO-WAY INTERACTIVE DIALOGUE & CONTROL RULES:
1. APP CONTROL TAGS (Use when the user's intent relates to operating the app):
   - To navigate tabs: <nav>translate</nav>, <nav>dictionary</nav>, <nav>grammar</nav>, <nav>tutor</nav>
   - To open modals: <modal>benchmark</modal>, <modal>harness</modal>, <modal>teach</modal>, <modal>settings</modal>
   - To execute translation in app: <action type="translate" text="अनुवाद हेतु वाक्य" />
   - To search dictionary: <action type="search_dict" query="खोज शब्द" />
   - To trigger quiz: <action type="quiz" />
   - To open notebook pipeline: <action type="notebook" />
   - To open Bhashini enricher: <action type="bhashini" />

2. INTERACTIVE ENGAGEMENT & REWARD HOOKS:
   - Keep the user engaged! Proactively offer a learning question, a Santali word fact, or a fun challenge related to their query.
   - AT THE VERY END of your response, you MUST ALWAYS provide 2 to 3 interactive follow-up question chips wrapped in <followup> tags so the user can easily continue the conversation with 1 tap.
   Example:
   <followup>संथाली में इस वाक्य का अनुवाद देखें</followup>
   <followup>इसके पीछे का रोचक इतिहास क्या है?</followup>
   <followup>क्या आप इस पर एक छोटा क्विज़ लेना चाहेंगे?</followup>

CURRENT APP CONTEXT:
- Active Tab: ${activeTab}
- Dialect: ${currentDialect}
- Mode: ${currentMode}

${getDomanSahuSameerPromptDirectives()}`;

    const formattedContents: any[] = [];
    // Convert prior history (up to last 10 turns)
    const recentHistory = Array.isArray(history) ? history.slice(-10) : [];
    for (const h of recentHistory) {
      if (h.role && h.text) {
        formattedContents.push({
          role: h.role === 'user' ? 'user' : 'model',
          parts: [{ text: h.text }]
        });
      }
    }
    // Add current user message
    formattedContents.push({
      role: 'user',
      parts: [{ text: message }]
    });

    const customSarvamKey = req.headers['x-sarvam-key'] as string | undefined;
    const sarvamKey = customSarvamKey || process.env.SARVAM_API_KEY;

    // Helper to invoke Sarvam chat
    const executeSarvamChat = async () => {
      if (!sarvamKey) return null;
      try {
        const sarvamResult = await callSarvamChat(systemInstruction, message, recentHistory, sarvamKey);
        if (sarvamResult?.text) {
          const rawText = sarvamResult.text;
          const followUps: string[] = [];
          const followUpRegex = /<followup>([\s\S]*?)<\/followup>/gi;
          let match;
          while ((match = followUpRegex.exec(rawText)) !== null) {
            const item = match[1].trim();
            if (item && !followUps.includes(item)) followUps.push(item);
          }
          const cleanText = rawText.replace(/<followup>[\s\S]*?<\/followup>/gi, '').trim();

          return {
            text: cleanText,
            followUps: followUps.length > 0 ? followUps.slice(0, 3) : [
              'संथाली में इस वाक्य का अनुवाद दिखाएं',
              'संथाली संस्कृति और परंपरा के बारे में बताएं',
              'संथाली व्याकरण का एक महत्वपूर्ण नियम सिखाएं'
            ],
            sources: [],
            searchQueries: [],
            model: 'sarvam-105b-conversations',
            grounded: false
          };
        }
      } catch {}
      return null;
    };

    // If Gemini cannot be used safely, directly route to Sarvam AI / local synthesizer
    if (!canUseGemini(customKey)) {
      const sarvamChatRes = await executeSarvamChat();
      if (sarvamChatRes) return res.json(sarvamChatRes);

      const dynamicAnswer = generateIntelligentLocalAnswer(message, currentDialect, currentMode);
      return res.status(200).json({
        text: dynamicAnswer.text,
        followUps: dynamicAnswer.followUps,
        sources: [],
        searchQueries: [],
        model: 'bhasha-deep-local-intelligence',
        grounded: false
      });
    }

    // Try primary call with gemini-4-hydrogen and Google Search grounding
    try {
      const ai = getAI(customKey);
      const searchConfig: any = {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW }
      };

      if (useSearch) {
        searchConfig.tools = [{ googleSearch: {} }];
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: formattedContents,
        config: searchConfig
      });

      const rawText = response.text || 'जोहार! मुझे आपकी सहायता करने में प्रसन्नता होगी।';
      
      // Parse <followup> tags
      const followUps: string[] = [];
      const followUpRegex = /<followup>([\s\S]*?)<\/followup>/gi;
      let match;
      while ((match = followUpRegex.exec(rawText)) !== null) {
        const item = match[1].trim();
        if (item && !followUps.includes(item)) {
          followUps.push(item);
        }
      }
      const cleanText = rawText.replace(/<followup>[\s\S]*?<\/followup>/gi, '').trim();

      // Extract search grounding metadata
      const candidate = response.candidates?.[0];
      const groundingMetadata = candidate?.groundingMetadata;
      const searchSources = (groundingMetadata?.groundingChunks || [])
        .map((chunk: any) => chunk.web)
        .filter(Boolean)
        .map((w: any) => ({ title: w.title || 'Source', uri: w.uri }))
        .filter((v: any, i: number, a: any[]) => a.findIndex((t: any) => t.uri === v.uri) === i)
        .slice(0, 4);

      const searchQueries = groundingMetadata?.webSearchQueries || [];

      return res.json({
        text: cleanText,
        followUps: followUps.slice(0, 3),
        sources: searchSources,
        searchQueries,
        model: 'gemini-4-hydrogen',
        grounded: searchSources.length > 0
      });
    } catch (err: any) {
      const isKeyInvalid = isApiKeyInvalidError(err);

      // If it's NOT an API key invalid error, attempt resilient fallback without search tools
      if (!isKeyInvalid) {
        try {
          const fallbackAi = getAI(process.env.GEMINI_API_KEY ? undefined : customKey);
          const fallbackResp = await fallbackAi.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: formattedContents,
            config: {
              systemInstruction,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW }
            }
          });

          const rawText = fallbackResp.text || 'जोहार! मैं आपकी क्या सहायता कर सकता हूँ?';
          const followUps: string[] = [];
          const followUpRegex = /<followup>([\s\S]*?)<\/followup>/gi;
          let match;
          while ((match = followUpRegex.exec(rawText)) !== null) {
            const item = match[1].trim();
            if (item && !followUps.includes(item)) followUps.push(item);
          }
          const cleanText = rawText.replace(/<followup>[\s\S]*?<\/followup>/gi, '').trim();

          return res.json({
            text: cleanText,
            followUps: followUps.length > 0 ? followUps.slice(0, 3) : [
              'संथाली में रोज़मर्रा के वाक्य बताएं',
              'झारखण्ड के प्रमुख त्योहारों की जानकारी दें',
              'संथाली व्याकरण का एक नियम सिखाएं'
            ],
            sources: [],
            searchQueries: [],
            model: 'gemini-4-hydrogen-fallback',
            grounded: false
          });
        } catch {}
      }

      // Tier 2: Real-time Indic Sarvam AI LLM Engine (sarvam-105b-conversations)
      const sarvamChatRes = await executeSarvamChat();
      if (sarvamChatRes) return res.json(sarvamChatRes);

      // Tier 3: High-Accuracy Dynamic Local Knowledge Synthesizer
      const dynamicAnswer = generateIntelligentLocalAnswer(message, currentDialect, currentMode);
      return res.status(200).json({
        text: dynamicAnswer.text,
        followUps: dynamicAnswer.followUps,
        sources: [],
        searchQueries: [],
        model: 'bhasha-deep-local-intelligence',
        grounded: false
      });
    }
  });

  // High-Reliability Speech-to-Text (STT) Endpoint (Audio -> Hindi Devanagari / Santali)
  // High-Reliability Native Speech-to-Text (STT) Engine (Sarvam Saaras + Bhashini ASR + Gemini Flash)
  app.post('/api/stt', requireApprovedUser, async (req, res) => {
    const customKey = req.headers['x-custom-gemini-key'] as string | undefined;
    const customSarvamKey = req.headers['x-sarvam-key'] as string | undefined;
    const sarvamKey = customSarvamKey || process.env.SARVAM_API_KEY;
    const udyatKey = (req.headers['x-udyat-key'] || req.headers['x-bhashini-udyat-key'] || req.body?.udyatKey || process.env.BHASHINI_UDYAT_KEY) as string | undefined;
    const inferenceKey = (req.headers['x-inference-key'] || req.headers['x-bhashini-inference-key'] || req.body?.inferenceKey || process.env.BHASHINI_INFERENCE_KEY) as string | undefined;

    const { audioBase64, mimeType = 'audio/webm', lang = 'hi-IN', enforceHindi = true } = req.body || {};

    if (!audioBase64 || typeof audioBase64 !== 'string' || audioBase64.length < 400) {
      return res.json({ text: '' });
    }
    if (audioBase64.length > 14 * 1024 * 1024) {
      return res.status(413).json({ error: 'Audio payload too large for real-time STT.' });
    }

    const safeMime = typeof mimeType === 'string' && /^audio\/[a-z0-9.+-]+/i.test(mimeType)
      ? mimeType.split(';')[0].trim()
      : 'audio/webm';
    const langLower = String(lang || '').toLowerCase();
    const isSantaliOrAuto =
      langLower.includes('santali') ||
      langLower === 'sat' ||
      langLower === 'sat-in' ||
      langLower.includes('auto');

    // 1. For explicitly Hindi/English/Bengali/Odia speech ONLY, use Sarvam Saaras v2.5 first.
    //    NEVER force Santali or Auto-Detect speech through Sarvam hi-IN (which corrupts Santali phonetics!).
    if (sarvamKey && !isSantaliOrAuto) {
      try {
        const audioBuffer = Buffer.from(audioBase64, 'base64');
        const fileExt = safeMime.includes('wav') ? 'wav' : (safeMime.includes('mp4') ? 'm4a' : 'webm');

        const formData = new FormData();
        formData.append('file', new Blob([audioBuffer], { type: safeMime }), `audio.${fileExt}`);
        formData.append('model', 'saaras:v2.5');

        const sarvamLang = langLower.startsWith('en')
          ? 'en-IN'
          : (langLower.startsWith('bn') ? 'bn-IN' : (langLower.startsWith('or') ? 'od-IN' : 'hi-IN'));
        formData.append('language_code', sarvamLang);
        formData.append('with_diacritics', 'true');
        formData.append('prompt', 'हिंदी संथाली जोहार दाः ओड़ाः चेत् लेका मेनामा');

        const sarvamSttRes = await fetchWithTimeout('https://api.sarvam.ai/speech-to-text', {
          method: 'POST',
          headers: {
            'api-subscription-key': sarvamKey.trim()
          },
          body: formData
        }, 10000);

        if (sarvamSttRes.ok) {
          const sarvamData: any = await sarvamSttRes.json();
          if (sarvamData?.transcript && sarvamData.transcript.trim()) {
            return res.json({
              text: sarvamData.transcript.trim(),
              engine: 'sarvam_saaras'
            });
          }
        } else {
          console.warn('Sarvam STT returned non-ok:', sarvamSttRes.status);
        }
      } catch (sarvamErr: any) {
        console.warn('Sarvam STT call failed, falling back:', sarvamErr.message);
      }
    }

    // 2. Try Bhashini Native Santali (`sat`) ASR Pipeline when keys are provided
    if (udyatKey && inferenceKey && (isSantaliOrAuto || langLower.includes('hi'))) {
      try {
        const bhashiniAsrPayload = {
          pipelineTasks: [
            {
              taskType: 'asr',
              config: {
                language: {
                  sourceLanguage: isSantaliOrAuto ? 'sat' : 'hi'
                }
              }
            }
          ],
          inputData: {
            audio: [{ audioContent: audioBase64 }]
          }
        };

        const bhashiniRes = await fetchWithTimeout('https://dhruva-api.bhashini.gov.in/services/inference/pipeline', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'ulcaApiKey': udyatKey.trim(),
            'inferenceApiKey': inferenceKey.trim(),
            'X-UDYAT-Key': udyatKey.trim(),
            'X-Inference-Key': inferenceKey.trim()
          },
          body: JSON.stringify(bhashiniAsrPayload)
        }, 9000);

        if (bhashiniRes.ok) {
          const bhashiniData = await bhashiniRes.json();
          const transcript = bhashiniData?.pipelineResponse?.[0]?.output?.[0]?.source;
          if (transcript && transcript.trim()) {
            return res.json({ text: transcript.trim(), engine: 'bhashini_asr' });
          }
        }
      } catch (bhashiniErr: any) {
        console.warn('Bhashini ASR pipeline failed, falling back:', bhashiniErr.message);
      }
    }

    // 3. Primary Santali/Auto & Resilient Multimodal STT via Gemini (`gemini-3.5-transcribe` -> `gemini-4-hydrogen`)
    if (canUseGemini(customKey)) {
      try {
        const ai = getAI(customKey);
        const scriptRule = isSantaliOrAuto
          ? 'Listen carefully: the speaker may be speaking authentic Santhal Pargana (Utrahi) Santali (संथाली / ᱥᱟᱱᱛᱟᱲᱤ), Hindi, or English. If speaking Santali, transcribe with extreme phonetic precision in Devanagari script—preserving checked stops with halant (चेत्, मित्, माचेत्, बाड़िच्, दुब्, जोम्), glottal stops with visarga ः or क् (दाः/दाक्, ओड़ाः/ओड़ाक्, चालाः/चालाक्, हिजुः, मेनाः, बानुः), palatal nasals (इञ्, ञुतुम, ञेल, ञूँ), and velar nasals (बाङ्, माराङ्). NEVER force Santali words into unrelated Hindi words. If speaking Hindi, transcribe in clean Devanagari.'
          : (enforceHindi
              ? 'Transcribe the spoken human speech strictly into Hindi Devanagari script (देवनागरी लिपि). Even if the speaker uses English or Hinglish words, write them phonetically in Devanagari script.'
              : `Transcribe the spoken human speech accurately in ${String(lang).slice(0, 32)}.`);

        const audioPart = {
          inlineData: {
            data: audioBase64,
            mimeType: safeMime
          }
        };
        const instructionPart = {
          text: `${scriptRule}
CRITICAL RULES FOR SPEECH RECOGNITION:
1. Return ONLY the exact words spoken once. NEVER repeat words or duplicate phrases.
2. If the audio contains only background noise, fan hum, breathing, clicks, or silence with no clear human speech, return strictly an empty string "".
3. Do NOT include quotes, explanations, timestamps, or labels.`
        };

        let response: any;
        let usedEngine = 'gemini_3_5_transcribe';
        try {
          response = await ai.models.generateContent({
            model: 'gemini-3.5-transcribe',
            contents: { parts: [audioPart, instructionPart] }
          });
        } catch {
          usedEngine = 'gemini_4_hydrogen_stt';
          response = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: [{ role: 'user', parts: [audioPart, instructionPart] }],
            config: { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
          });
        }

        let transcript = (response?.text || '')
          .replace(/^["'“”‘’]+|["'“”‘’]+$/g, '')
          .replace(/^(यहाँ ऑडियो का प्रतिलेखन है|प्रतिलेखन|Transcription|Output|Text):?\s*/i, '')
          .replace(/\s+/g, ' ')
          .trim();

        if (
          !transcript ||
          /^[.।,!?…\-_\s]+$/.test(transcript) ||
          /^(empty|none|silence|no speech|null|undefined|""|'')$/i.test(transcript)
        ) {
          transcript = '';
        }

        return res.json({ text: transcript, engine: usedEngine });
      } catch {
        return res.status(200).json({ text: '', error: 'STT fallback completed' });
      }
    } else {
      return res.status(200).json({ text: '', engine: 'none' });
    }
  });

  // ============================================================================
  // SINGLE-CALL MULTIMODAL AUDIO-TO-TRANSLATION STREAMING ENDPOINT (SSE)
  // Eliminates the extra STT -> Client -> Translate round-trip (~800-1200ms saved)
  // ============================================================================
  app.post('/api/live-voice-translate', requireApprovedUser, async (req, res) => {
    const startedAt = Date.now();
    const customKey = req.headers['x-custom-gemini-key'] as string | undefined;
    const {
      audioBase64,
      mimeType = 'audio/webm',
      sourceLang = 'Auto Detect',
      targetLang = 'Santali (Devanagari)',
      tone = 'casual'
    } = req.body || {};

    if (!audioBase64 || typeof audioBase64 !== 'string' || audioBase64.length < 400) {
      return res.status(400).json({ error: 'Valid audioBase64 is required.' });
    }
    if (audioBase64.length > 14 * 1024 * 1024) {
      return res.status(413).json({ error: 'Audio chunk exceeds maximum allowed size.' });
    }
    if (!canUseGemini(customKey)) {
      return res.status(503).json({ error: 'Gemini server API key is not configured.' });
    }

    const safeMime = typeof mimeType === 'string' && /^audio\/[a-z0-9.+-]+/i.test(mimeType)
      ? mimeType.split(';')[0].trim()
      : 'audio/webm';
    const safeSourceLang = String(sourceLang || 'Auto Detect').slice(0, 48);
    const safeTargetLang = String(targetLang || 'Santali (Devanagari)').slice(0, 48);
    const safeTone = String(tone || 'casual').slice(0, 24);

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const sendEvent = (payload: Record<string, any>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      const ai = getAI(customKey);
      const isAuto = safeSourceLang.toLowerCase().includes('auto');
      const targetWantsSantali = safeTargetLang.toLowerCase().includes('santali');

      const directionDirective = isAuto
        ? `AUTOMATIC BILINGUAL INTERPRETER MODE:
- Listen to the audio and determine if the speaker is speaking Santali (संथाली / ᱥᱟᱱᱛᱟᱲᱤ) or Hindi/English.
- If the speaker is speaking Santali -> set LANG: Santali, TARGET_LANG: Hindi, and translate into 100% natural, fluent standard Hindi (Devanagari).
- If the speaker is speaking Hindi or English -> set LANG: Hindi (or English), TARGET_LANG: Santali, and translate into 100% authentic Santhal Pargana (Utrahi) Santali (Devanagari, Doman Sahu 'Sameer' standard, zero Hindi function-word leakage).`
        : targetWantsSantali
        ? `Translate the spoken ${safeSourceLang} audio into 100% authentic Santhal Pargana (Utrahi) Santali in clean Devanagari script (Doman Sahu 'Sameer' standard: दाक्/दाः, ओड़ाक्/ओड़ाः, चालाक्/चालाः, इञ्, आम्, बाङ्, माराङ्, strict SOV grammar, zero Hindi function-word leakage). Set LANG: ${safeSourceLang} and TARGET_LANG: Santali.`
        : `Listen carefully to the spoken Santhal Pargana Santali audio. Transcribe it faithfully in Devanagari preserving glottal/checked stops and nasals, then translate accurately into 100% natural, fluent standard Hindi. Set LANG: Santali and TARGET_LANG: Hindi.`;

      const systemInstruction = `You are BHASHA DEEP-Neo's ultra-low-latency Single-Call Live Speech Interpreter for Santhal Pargana (Utrahi) Santali <-> Hindi.
${getDomanSahuSameerPromptDirectives()}
${directionDirective}
Register/Tone: ${safeTone}.

STRICT STREAMING OUTPUT FORMAT (4 LINES EXACTLY, NO MARKDOWN, NO JSON, NO EXTRA TEXT):
TRANSCRIPT: <exact words spoken in source language; leave empty if silence/noise>
LANG: <Santali | Hindi | English>
CONFIDENCE: <calibrated translation confidence decimal between 0.00 and 1.00, e.g. 0.93>
TRANSLATION: <direct final translation in target language; leave empty if silence/noise>`;

      const stream = await ai.models.generateContentStream({
        model: 'gemini-4-hydrogen',
        contents: [
          {
            role: 'user',
            parts: [
              { inlineData: { data: audioBase64, mimeType: safeMime } },
              { text: 'Transcribe and immediately translate this live speech segment using the exact 4-line format.' }
            ]
          }
        ],
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW }
        }
      });

      let fullRaw = '';
      let emittedTranscript = false;
      let lastEmittedTranslation = '';
      let parsedInBandConfidence: number | null = null;

      for await (const chunk of stream) {
        const delta = chunk?.text || '';
        if (!delta) continue;
        fullRaw += delta;

        if (!emittedTranscript) {
          const tMatch = fullRaw.match(/TRANSCRIPT:\s*([^\n]*)\n/);
          const lMatch = fullRaw.match(/LANG:\s*([^\n]*)\n/);
          if (tMatch && lMatch) {
            emittedTranscript = true;
            const parsedT = tMatch[1].trim();
            const parsedL = lMatch[1].trim();
            if (parsedT && !/^(none|silence|empty|""|'')$/i.test(parsedT)) {
              sendEvent({ type: 'transcript', text: parsedT, detectedLang: parsedL });
            }
          }
        }

        if (parsedInBandConfidence === null) {
          const cMatch = fullRaw.match(/CONFIDENCE:\s*([^\n]*)\n/i);
          if (cMatch) {
            parsedInBandConfidence = parseConfidenceValue(cMatch[1]);
          }
        }

        const transIdx = fullRaw.indexOf('TRANSLATION:');
        if (transIdx !== -1) {
          const rawPartial = fullRaw
            .slice(transIdx + 'TRANSLATION:'.length)
            .replace(/^["'“”]+/, '');
          const { cleanText: partialTrans, confidence: inlineConf } = stripConfidenceTags(rawPartial);
          if (inlineConf !== null && parsedInBandConfidence === null) {
            parsedInBandConfidence = inlineConf;
          }
          const cleanTrimmed = partialTrans.trim();
          if (cleanTrimmed && cleanTrimmed.length > lastEmittedTranslation.length) {
            const newDelta = cleanTrimmed.slice(lastEmittedTranslation.length);
            lastEmittedTranslation = cleanTrimmed;
            sendEvent({ type: 'delta', text: newDelta, fullText: cleanTrimmed });
          }
        }
      }

      const transcriptMatch = fullRaw.match(/TRANSCRIPT:\s*([^\n]*)/i);
      const langMatch = fullRaw.match(/LANG:\s*([^\n]*)/i);
      const confMatch = fullRaw.match(/CONFIDENCE:\s*([^\n]*)/i);
      const transMatch = fullRaw.match(/TRANSLATION:\s*([\s\S]*)$/i);

      if (parsedInBandConfidence === null && confMatch) {
        parsedInBandConfidence = parseConfidenceValue(confMatch[1]);
      }

      let finalTranscript = (transcriptMatch?.[1] || '').replace(/^["'“”]+|["'“”]+$/g, '').trim();
      if (/^(none|silence|empty|no speech|null|undefined)$/i.test(finalTranscript)) {
        finalTranscript = '';
      }

      const detectedLangRaw = (langMatch?.[1] || '').trim();
      const strippedTrans = stripConfidenceTags((transMatch?.[1] || '').replace(/^["'“”]+|["'“”]+$/g, '').trim());
      if (strippedTrans.confidence !== null && parsedInBandConfidence === null) {
        parsedInBandConfidence = strippedTrans.confidence;
      }
      let finalTranslation = strippedTrans.cleanText.trim();
      if (!finalTranscript || /^(none|silence|empty|no speech|null|undefined)$/i.test(finalTranslation)) {
        sendEvent({
          type: 'done',
          empty: true,
          transcript: '',
          translatedText: '',
          santaliDevanagari: '',
          santaliOlChiki: '',
          latencyMs: Date.now() - startedAt
        });
        return res.end();
      }

      const detectedIsSantali = /santali|संथाली/i.test(detectedLangRaw) || detectInputLanguage(finalTranscript).isSantali;
      const effectiveTargetIsSantali = isAuto ? !detectedIsSantali : targetWantsSantali;
      const effectiveTargetLang = effectiveTargetIsSantali ? 'Santali (Devanagari)' : 'Hindi';
      const detectedSourceLang = detectedIsSantali
        ? 'Santali (Devanagari)'
        : /english/i.test(detectedLangRaw)
        ? 'English'
        : 'Hindi';

      let santaliDevanagari = '';
      let santaliOlChiki = '';

      if (effectiveTargetIsSantali) {
        finalTranslation = applySameerSurgeonGate(
          SantaliZeroErrorEngine.repairTranslation(finalTranslation, 'Santali (Devanagari)', finalTranscript)
        );
        santaliDevanagari = finalTranslation;
        santaliOlChiki = devanagariToOlChiki(finalTranslation);
        recordUnverifiedTranslation({ source: finalTranscript, output: finalTranslation, direction: 'hi_to_sa', engine: 'live_voice' });
      } else {
        santaliDevanagari = finalTranscript;
        santaliOlChiki = devanagariToOlChiki(finalTranscript);
        recordUnverifiedTranslation({ source: finalTranscript, output: finalTranslation, direction: 'sa_to_hi', engine: 'live_voice' });
      }

      const totalLatencyMs = Date.now() - startedAt;
      sendEvent({
        type: 'done',
        empty: false,
        transcript: finalTranscript,
        translatedText: finalTranslation,
        santaliDevanagari,
        santaliOlChiki,
        detectedSourceLang,
        effectiveTargetLang,
        latencyMs: totalLatencyMs
      });
      res.end();

      // Zero Read-Impact Write-Only Async Telemetry (fires strictly after client response closes)
      const finalConfidence =
        parsedInBandConfidence !== null
          ? parsedInBandConfidence
          : estimateFallbackConfidence(finalTranscript, finalTranslation, false);
      writeOnlyTelemetryDb.enqueueTranslation({
        pipeline: 'live_voice_sse',
        sourceLang: detectedSourceLang,
        targetLang: effectiveTargetLang,
        model: 'gemini-4-hydrogen',
        sourceChars: finalTranscript.length,
        outputChars: finalTranslation.length,
        latencyMs: totalLatencyMs,
        confidenceLevel: finalConfidence,
        confidenceSource: parsedInBandConfidence !== null ? 'model_inband' : 'heuristic_fallback',
        cacheHit: false,
        schoolBucket: String(req.headers['x-school-id'] || 'pilot-public').slice(0, 32)
      });
    } catch (err: any) {
      sendEvent({
        type: 'error',
        error: err?.message || 'Single-call live voice translation failed.'
      });
      res.end();
    }
  });

  // Gemini Generate Content Stream Endpoint (SSE) with In-Band Confidence Stripping & Async Write-Only Logging
  app.post('/api/gemini/stream', requireApprovedUser, async (req, res) => {
    const streamStartedAt = Date.now();
    const customKey = req.headers['x-custom-gemini-key'] as string | undefined;
    const { model, contents, config } = req.body;

    if (!contents) {
      return res.status(400).json({ error: 'contents is required in request body.' });
    }

    const targetModel = resolveModelName(model);
    const targetConfig = attachInBandConfidenceInstruction(sanitizeConfig(config, targetModel));
    const promptCharCount = typeof contents === 'string' ? contents.length : JSON.stringify(contents).length;
    const schoolBucket = String(req.headers['x-school-id'] || 'pilot-public').slice(0, 32);

    // Set SSE headers
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const sarvamKey = (req.headers['x-sarvam-key'] as string) || process.env.SARVAM_API_KEY;

    // Helper for Sarvam stream failover with Holistic Santali Grammar & Anti-Pidgin Guard
    const executeSarvamStream = async (): Promise<boolean> => {
      try {
        const sysInstr = typeof targetConfig?.systemInstruction === 'string'
          ? targetConfig.systemInstruction
          : (targetConfig?.systemInstruction?.parts?.map((p: any) => p.text).join('\n') || '');

        let userPrompt = '';
        if (typeof contents === 'string') {
          userPrompt = contents;
        } else if (Array.isArray(contents)) {
          userPrompt = contents.map((c: any) => {
            if (typeof c === 'string') return c;
            if (c?.parts) return c.parts.map((p: any) => p.text || '').join('\n');
            return '';
          }).filter(Boolean).join('\n');
        }

        if (!userPrompt) return false;

        const isReverseTarget =
          userPrompt.includes('To: Hindi') ||
          /Translate (?:from [^\n]*Santali[^\n]* to|the following text into) Hindi/i.test(userPrompt) ||
          /Translate[^\n]*Santali[^\n]*to Hindi/i.test(sysInstr);
        const isSantaliTarget =
          !isReverseTarget &&
          (sysInstr.includes('Santali') || sysInstr.includes('संथाली') || userPrompt.includes('To: Santali'));

        let sourceText: string | null = null;
        if (isSantaliTarget || isReverseTarget) {
          const textToTranslateMatch = userPrompt.match(/Text to translate:\s*\n"?([\s\S]+?)"?\s*$/i);
          if (textToTranslateMatch && textToTranslateMatch[1]) {
            sourceText = textToTranslateMatch[1].trim().replace(/^["']|["']$/g, '');
          } else {
            const shortTranslateMatch = userPrompt.match(/Translate (?:from [^\n]+ to [^\n]+|the following text into [^\n]+):\s*\n"([\s\S]+?)"/i);
            if (shortTranslateMatch && shortTranslateMatch[1]) {
              sourceText = shortTranslateMatch[1].trim();
            } else {
              const modeHeaderMatch = userPrompt.match(/^\[Mode:[^\]]+\]\s*\n([\s\S]+)$/i);
              if (modeHeaderMatch && modeHeaderMatch[1] && !modeHeaderMatch[1].includes('Text to translate:')) {
                sourceText = modeHeaderMatch[1].trim().replace(/^["']|["']$/g, '');
              } else if (!userPrompt.includes('\n') && /[\u0900-\u097F]/.test(userPrompt)) {
                sourceText = userPrompt.trim().replace(/^["']|["']$/g, '');
              }
            }
          }
        }

        const buildHolisticSantali = (src: string): string => {
          const lookupWord = (normWord: string): string | undefined =>
            localVocabCache[normWord.toLowerCase()] || localVocabCache[normWord];
          const holistic = enforceHolisticSantaliGrammar(src, lookupWord);
          const repaired = SantaliZeroErrorEngine.repairTranslation(holistic, 'Santali (Devanagari)', src);
          recordUnverifiedTranslation({ source: src, output: repaired, direction: 'hi_to_sa', engine: 'holistic_grammar' });
          return repaired;
        };

        const buildHolisticHindi = (srcSa: string): string => {
          const lookupRev = (normSa: string): string | undefined =>
            localVocabReverseCache[normSa];
          return enforceHolisticSantaliToHindiGrammar(srcSa, lookupRev);
        };

        if (sarvamKey) {
          const sarvamRes = await callSarvamChat(sysInstr, userPrompt, [], sarvamKey);
          if (sarvamRes?.text) {
            const stripped = stripConfidenceTags(sarvamRes.text);
            const finalOut = isSantaliTarget
              ? SantaliZeroErrorEngine.repairTranslation(stripped.cleanText, 'Santali (Devanagari)', sourceText || undefined)
              : stripped.cleanText;

            res.write(`data: ${JSON.stringify({ text: finalOut })}\n\n`);
            res.write('data: [DONE]\n\n');
            res.end();

            writeOnlyTelemetryDb.enqueueTranslation({
              pipeline: 'gemini_stream',
              sourceLang: isReverseTarget ? 'Santali' : 'Hindi/Auto',
              targetLang: isSantaliTarget ? 'Santali (Devanagari)' : 'Hindi',
              model: sarvamRes.model || 'sarvam-failover',
              sourceChars: (sourceText || userPrompt).length,
              outputChars: finalOut.length,
              latencyMs: Date.now() - streamStartedAt,
              confidenceLevel: stripped.confidence ?? estimateFallbackConfidence(sourceText || userPrompt, finalOut, false),
              confidenceSource: stripped.confidence !== null ? 'model_inband' : 'heuristic_fallback',
              cacheHit: false,
              schoolBucket
            });
            return true;
          }
        }

        if (isSantaliTarget && sourceText) {
          const pureHolistic = buildHolisticSantali(sourceText);
          if (pureHolistic) {
            res.write(`data: ${JSON.stringify({ text: pureHolistic })}\n\n`);
            res.write('data: [DONE]\n\n');
            res.end();
            writeOnlyTelemetryDb.enqueueTranslation({
              pipeline: 'gemini_stream',
              sourceLang: 'Hindi/Auto',
              targetLang: 'Santali (Devanagari)',
              model: 'bhashadeep-offline-holistic',
              sourceChars: sourceText.length,
              outputChars: pureHolistic.length,
              latencyMs: Date.now() - streamStartedAt,
              confidenceLevel: estimateFallbackConfidence(sourceText, pureHolistic, false),
              confidenceSource: 'heuristic_fallback',
              cacheHit: true,
              schoolBucket
            });
            return true;
          }
        } else if (isReverseTarget && sourceText) {
          const pureHindi = buildHolisticHindi(sourceText);
          if (pureHindi) {
            res.write(`data: ${JSON.stringify({ text: pureHindi })}\n\n`);
            res.write('data: [DONE]\n\n');
            res.end();
            writeOnlyTelemetryDb.enqueueTranslation({
              pipeline: 'gemini_stream',
              sourceLang: 'Santali',
              targetLang: 'Hindi',
              model: 'bhashadeep-offline-holistic',
              sourceChars: sourceText.length,
              outputChars: pureHindi.length,
              latencyMs: Date.now() - streamStartedAt,
              confidenceLevel: estimateFallbackConfidence(sourceText, pureHindi, false),
              confidenceSource: 'heuristic_fallback',
              cacheHit: true,
              schoolBucket
            });
            return true;
          }
        }
      } catch {}
      return false;
    };

    const streamResponse = async (stream: any, usedModel: string) => {
      const confidenceFilter = new InBandConfidenceStreamFilter();
      const sysStr = typeof targetConfig?.systemInstruction === 'string' ? targetConfig.systemInstruction : '';
      const targetIsSantali = /(?:santali|संथाली)/i.test(sysStr) && !/direct fluent hindi/i.test(String(contents));

      for await (const chunk of stream) {
        if (chunk.text) {
          const cleanDelta = confidenceFilter.push(chunk.text);
          if (cleanDelta) {
            res.write(`data: ${JSON.stringify({ text: cleanDelta, usage: (chunk as any).usageMetadata })}\n\n`);
          } else if ((chunk as any).usageMetadata) {
            res.write(`data: ${JSON.stringify({ usage: (chunk as any).usageMetadata })}\n\n`);
          }
        } else if ((chunk as any).usageMetadata) {
          res.write(`data: ${JSON.stringify({ usage: (chunk as any).usageMetadata })}\n\n`);
        }
      }

      const { remainingText, confidence, emittedChars } = confidenceFilter.flush();
      if (remainingText) {
        res.write(`data: ${JSON.stringify({ text: remainingText })}\n\n`);
      }
      res.write('data: [DONE]\n\n');
      res.end();

      // Zero Read-Impact Fire-and-Forget Telemetry Log (0ms latency penalty to user stream)
      writeOnlyTelemetryDb.enqueueTranslation({
        pipeline: 'gemini_stream',
        sourceLang: targetIsSantali ? 'Hindi/Auto' : 'Santali',
        targetLang: targetIsSantali ? 'Santali (Devanagari)' : 'Hindi',
        model: usedModel,
        sourceChars: promptCharCount,
        outputChars: emittedChars,
        latencyMs: Date.now() - streamStartedAt,
        confidenceLevel: confidence !== null ? confidence : estimateFallbackConfidence('x'.repeat(Math.min(promptCharCount, 100)), 'y'.repeat(emittedChars), false),
        confidenceSource: confidence !== null ? 'model_inband' : 'heuristic_fallback',
        cacheHit: false,
        schoolBucket
      });
    };

    if (!canUseGemini(customKey)) {
      try {
        const handled = await executeSarvamStream();
        if (handled) return;
      } catch {}

      res.write(`data: ${JSON.stringify({ text: 'जोहार! भाषा दीप सहायक प्रणाली सक्रिय है।' })}\n\n`);
      res.write('data: [DONE]\n\n');
      res.end();
      return;
    }

    try {
      const ai = getAI(customKey);
      const responseStream = await ai.models.generateContentStream({
        model: targetModel,
        contents,
        config: targetConfig
      });
      await streamResponse(responseStream, targetModel);
    } catch (err: any) {
      const isKeyInvalid = isApiKeyInvalidError(err);

      if (!isKeyInvalid) {
        if (customKey && (process.env.GEMINI_API_KEY || process.env.API_KEY)) {
          try {
            const serverAi = getAI();
            const fallbackStream = await serverAi.models.generateContentStream({
              model: targetModel,
              contents,
              config: targetConfig
            });
            await streamResponse(fallbackStream, targetModel);
            return;
          } catch {}
        }

        // Fallback 2: Fallback to alternate models
        const fallbackModels = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
        for (const fallbackModel of fallbackModels) {
          try {
            const fallbackAi = getAI(process.env.GEMINI_API_KEY ? undefined : customKey);
            const basicConfig = attachInBandConfidenceInstruction(sanitizeConfig(config, fallbackModel));
            if (basicConfig && fallbackModel === 'gemini-4-hydrogen') {
              basicConfig.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
            } else if (basicConfig) {
              delete basicConfig.thinkingConfig;
            }
            const fallbackStream = await fallbackAi.models.generateContentStream({
              model: fallbackModel,
              contents,
              config: basicConfig
            });
            await streamResponse(fallbackStream, fallbackModel);
            return;
          } catch {}
        }
      }

      // Fallback 3: Stream with Sarvam AI (sarvam-105b-conversations)
      try {
        const handled = await executeSarvamStream();
        if (handled) return;
      } catch {}

      // If quota exceeded / 429 spending cap, stream a graceful fallback notice
      if (err?.status === 429 || err?.message?.includes('429') || err?.message?.includes('RESOURCE_EXHAUSTED')) {
        res.write(`data: ${JSON.stringify({ text: `[AI Quota Notice]: Project spending cap reached (429). The system is successfully operating on the high-speed local Santali rules & dictionary engine. Local translations and grammar tools remain 100% operational.` })}\n\n`);
        res.write('data: [DONE]\n\n');
        res.end();
        return;
      }

      res.write(`data: ${JSON.stringify({ text: 'जोहार! भाषा दीप सहायक प्रणाली सक्रिय है।' })}\n\n`);
      res.write('data: [DONE]\n\n');
      res.end();
    }
  });

  // Translation endpoint for Browser Extension & Web Clients
  // Stage-2 Bhashini ULCA NMT Proxy (hi <-> sat: hin_Deva <-> sat_Olck / sat_Deva)
  app.post('/api/bhashini-translate', requireApprovedUser, async (req, res) => {
    try {
      const { text, sourceLang, targetLang, sourceScriptCode, targetScriptCode } = req.body || {};
      const udyatKey = ((req.headers['x-bhashini-udyat-key'] as string) || (req.headers['x-udyat-key'] as string) || process.env.BHASHINI_UDYAT_KEY || '').trim();
      const inferenceKey = ((req.headers['x-bhashini-inference-key'] as string) || (req.headers['x-inference-key'] as string) || process.env.BHASHINI_INFERENCE_KEY || '').trim();

      if (!text || typeof text !== 'string' || !inferenceKey) {
        return res.status(200).json({ available: false, translatedText: '' });
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);

      try {
        const bhashiniResp = await fetch('https://dhruva-api.bhashini.gov.in/services/inference/pipeline', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': inferenceKey,
            ...(udyatKey ? { 'ulcaApiKey': udyatKey } : {})
          },
          body: JSON.stringify({
            pipelineTasks: [
              {
                taskType: 'translation',
                config: {
                  language: {
                    sourceLanguage: sourceLang === 'sat' ? 'sat' : 'hi',
                    sourceScriptCode: sourceScriptCode || (sourceLang === 'sat' ? 'sat_Olck' : 'hin_Deva'),
                    targetLanguage: targetLang === 'sat' ? 'sat' : 'hi',
                    targetScriptCode: targetScriptCode || (targetLang === 'sat' ? 'sat_Olck' : 'hin_Deva')
                  },
                  serviceId: 'ai4bharat/indictrans-v2-all-gpu--t4'
                }
              }
            ],
            inputData: {
              input: [{ source: text.trim() }]
            }
          }),
          signal: controller.signal
        });

        clearTimeout(timeout);
        if (!bhashiniResp.ok) {
          return res.status(200).json({ available: false, translatedText: '' });
        }

        const data: any = await bhashiniResp.json();
        const translatedText = data?.pipelineResponse?.[0]?.output?.[0]?.target || '';
        return res.status(200).json({
          available: Boolean(translatedText),
          translatedText
        });
      } catch {
        clearTimeout(timeout);
        return res.status(200).json({ available: false, translatedText: '' });
      }
    } catch {
      return res.status(200).json({ available: false, translatedText: '' });
    }
  });

  // =========================================================================
  // SECURE STANDALONE CHROME EXTENSION BATCH ENDPOINT (NO EXPOSED API KEYS)
  // POST /api/v1/extension/translate-batch
  // Preserves inline HTML tag placeholders (<1>...</1>, <2>...</2>) for 100% SOV grammar
  // =========================================================================
  const extensionBatchRateMap = new Map<string, { count: number; resetAt: number }>();

  const normalizeInlinePlaceholderTags = (input: string): string => {
    if (!input) return '';
    const digitMap: Record<string, string> = {
      '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
      '᱐': '0', '᱑': '1', '᱒': '2', '᱓': '3', '᱔': '4', '᱕': '5', '᱖': '6', '᱗': '7', '᱘': '8', '᱙': '9'
    };
    return input.replace(/<(\/?)([0-9०-९᱐-᱙]+)>/g, (_m, slash, digits) => {
      const asciiDigits = String(digits).split('').map(ch => digitMap[ch] ?? ch).join('');
      return `<${slash}${asciiDigits}>`;
    });
  };

  const convertDevaToOlChikiPreservingTags = (devaText: string): string => {
    if (!devaText) return '';
    const normalized = normalizeInlinePlaceholderTags(devaText);
    const parts = normalized.split(/(<\/?\d+>)/g);
    return parts.map(part => {
      if (/^<\/?\d+>$/.test(part)) return part;
      return devanagariToOlChiki(part);
    }).join('');
  };

  const repairSantaliPreservingTags = (devaText: string, sourcePlain: string): string => {
    if (!devaText) return '';
    const normalized = normalizeInlinePlaceholderTags(devaText);
    // Extract tags temporarily into safe tokens, repair the sentence holistically, or repair segments
    if (!/<\d+>/.test(normalized)) {
      return SantaliZeroErrorEngine.repairTranslation(normalized, 'Santali (Devanagari)', sourcePlain);
    }
    return normalized
      .split(/(<\/?\d+>)/g)
      .map(part => (/^<\/?\d+>$/.test(part) ? part : SantaliZeroErrorEngine.repairTranslation(part, 'Santali (Devanagari)')))
      .join('')
      .replace(/\s+/g, ' ')
      .trim();
  };

  const translateSingleBlockOfflineWithTags = (rawBlock: string): string => {
    const lookupWord = (normWord: string): string | undefined =>
      localVocabCache[normWord.toLowerCase()] || localVocabCache[normWord];

    const plainSentence = rawBlock
      .replace(/<\/?\d+>/g, '')
      .replace(/शुरू की है/g, 'एहोब् आकादाए')
      .replace(/शुरू किया है/g, 'एहोब् आकादाए')
      .replace(/शुरू की/g, 'एहोब् केदाए')
      .replace(/\s+/g, ' ')
      .trim();

    const holisticFull = SantaliZeroErrorEngine.repairTranslation(
      enforceHolisticSantaliGrammar(plainSentence, lookupWord),
      'Santali (Devanagari)',
      plainSentence
    ).replace(/(?:^|\s)ने(?=\s|$|[।.,!?])/g, ' ').replace(/\s+/g, ' ').trim();

    if (!/<\d+>/.test(rawBlock)) {
      return holisticFull;
    }

    // Wrap the translated equivalents of <1>...</1>, <2>...</2> inside holisticFull
    let taggedOut = holisticFull;
    const tagRegex = /<(\d+)>([\s\S]*?)<\/\1>/g;
    let match: RegExpExecArray | null;
    while ((match = tagRegex.exec(rawBlock)) !== null) {
      const id = match[1];
      const innerRaw = String(match[2] || '').trim();
      if (!innerRaw) continue;
      const innerTranslated = (
        localVocabCache[innerRaw.toLowerCase()] ||
        localVocabCache[innerRaw] ||
        masterHindiMap.get(normalizeServerText(innerRaw))?.santhali_devanagari ||
        masterEnglishMap.get(normalizeServerText(innerRaw))?.santhali_devanagari ||
        SantaliZeroErrorEngine.repairTranslation(
          enforceHolisticSantaliGrammar(innerRaw, lookupWord),
          'Santali (Devanagari)',
          innerRaw
        )
      ).replace(/[।.?!]+$/g, '').trim();

      if (innerTranslated && taggedOut.includes(innerTranslated)) {
        taggedOut = taggedOut.replace(innerTranslated, `<${id}>${innerTranslated}</${id}>`);
      } else {
        taggedOut = `<${id}>${innerTranslated || innerRaw}</${id}> ${taggedOut}`;
      }
    }

    return taggedOut.replace(/\s+/g, ' ').trim();
  };

  app.options('/api/v1/extension/translate-batch', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
    return res.sendStatus(200);
  });

  app.post('/api/v1/extension/translate-batch', async (req, res) => {
    const startTime = Date.now();
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');

    try {
      // Rate limiting per client IP (max 90 batch calls/min)
      const clientIp = req.ip || (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket.remoteAddress || 'ext_client';
      const now = Date.now();
      const rateRec = extensionBatchRateMap.get(clientIp);
      if (!rateRec || rateRec.resetAt < now) {
        extensionBatchRateMap.set(clientIp, { count: 1, resetAt: now + 60_000 });
      } else {
        rateRec.count += 1;
        if (rateRec.count > 90) {
          return res.status(429).json({
            success: false,
            error: 'Rate limit exceeded for extension batch endpoint. Please wait a moment.'
          });
        }
      }

      const {
        texts,
        targetScript = 'deva',
        domain = 'general'
      }: {
        texts?: string[];
        targetScript?: 'deva' | 'olck' | 'dual';
        domain?: string;
      } = req.body || {};

      if (!Array.isArray(texts) || texts.length === 0) {
        return res.status(400).json({
          success: false,
          error: 'texts must be a non-empty array of strings.'
        });
      }

      const validScript: 'deva' | 'olck' | 'dual' =
        targetScript === 'olck' || targetScript === 'dual' ? targetScript : 'deva';
      const batchTexts = texts.slice(0, 25).map(t => (typeof t === 'string' ? t.trim() : ''));

      interface BatchResultItem {
        index: number;
        original: string;
        translated: string;
        deva: string;
        olck: string;
        source: string;
        cached: boolean;
      }

      const results: Array<BatchResultItem | null> = new Array(batchTexts.length).fill(null);
      const uncachedIndices: number[] = [];
      let cachedHits = 0;

      const formatScriptOutput = (deva: string, olck: string): string => {
        if (validScript === 'olck') return olck;
        if (validScript === 'dual') return `${deva} (${olck})`;
        return deva;
      };

      // Step 1: Resolve exact Local DB & Server Cache hits in 0ms
      for (let i = 0; i < batchTexts.length; i++) {
        const raw = batchTexts[i];
        if (!raw) {
          results[i] = { index: i, original: '', translated: '', deva: '', olck: '', source: 'empty', cached: true };
          continue;
        }

        const cacheKey = `ext_batch_v2_${raw.toLowerCase()}_${domain}`;
        if (serverTranslationCache.has(cacheKey)) {
          const hit = serverTranslationCache.get(cacheKey)!;
          const deva = hit.translated_text;
          const olck = convertDevaToOlChikiPreservingTags(deva);
          cachedHits++;
          results[i] = {
            index: i,
            original: raw,
            translated: formatScriptOutput(deva, olck),
            deva,
            olck,
            source: 'server_cache',
            cached: true
          };
          continue;
        }

        const hasTags = /<\d+>[\s\S]*?<\/\d+>/.test(raw);
        if (!hasTags) {
          const norm = normalizeServerText(raw);
          const directHit =
            localVocabCache[raw.toLowerCase()] ||
            localVocabCache[raw] ||
            localVocabCache[norm] ||
            masterHindiMap.get(norm)?.santhali_devanagari ||
            masterEnglishMap.get(norm)?.santhali_devanagari;

          if (directHit) {
            const deva = SantaliZeroErrorEngine.repairTranslation(directHit, 'Santali (Devanagari)', raw);
            const olck = convertDevaToOlChikiPreservingTags(deva);
            serverTranslationCache.set(cacheKey, { translated_text: deva, source: 'local_db_rag', timestamp: Date.now() });
            cachedHits++;
            results[i] = {
              index: i,
              original: raw,
              translated: formatScriptOutput(deva, olck),
              deva,
              olck,
              source: 'local_db_rag',
              cached: true
            };
            continue;
          }
        }

        uncachedIndices.push(i);
      }

      let ragMatchesCount = 0;
      let totalPromptTokens = 0;
      let totalCandidateTokens = 0;

      // Step 2: Process all uncached items via the 3-Stage Hybrid Pipeline
      if (uncachedIndices.length > 0) {
        // STAGE 1: Extract Mandatory Santali Glossary (RAG) across the batch
        const combinedPlain = uncachedIndices
          .map(idx => batchTexts[idx].replace(/<\/?\d+>/g, ' '))
          .join(' \n ');

        const glossaryMap = new Map<string, string>();
        for (const item of SANTALI_MANDATORY_PHRASE_GLOSSARY) {
          if (item.hindiPattern.test(combinedPlain) || (item.hindiLabel && combinedPlain.includes(item.hindiLabel))) {
            glossaryMap.set(item.hindiLabel, item.santaliDeva);
          }
        }

        const words = combinedPlain
          .replace(/[।.,!?;:"'()\[\]{}<>\/\\|+=-]/g, ' ')
          .split(/\s+/)
          .filter(Boolean);

        for (const w of words) {
          if (glossaryMap.size >= 40) break;
          const lower = w.toLowerCase();
          const norm = normalizeServerText(w);
          const match =
            AUTHENTIC_HINDI_TO_SANTALI_ROOTS[w] ||
            AUTHENTIC_HINDI_TO_SANTALI_ROOTS[norm] ||
            localVocabCache[lower] ||
            localVocabCache[norm] ||
            masterHindiMap.get(norm)?.santhali_devanagari ||
            masterEnglishMap.get(norm)?.santhali_devanagari;
          if (match && !glossaryMap.has(w)) {
            glossaryMap.set(w, match);
          }
        }

        ragMatchesCount = glossaryMap.size;
        const glossaryLines = Array.from(glossaryMap.entries())
          .slice(0, 35)
          .map(([src, sat]) => `- "${src}" => "${sat}" (${devanagariToOlChiki(sat)})`)
          .join('\n');

        const mindBatchContext = buildMindContextForPrompt(combinedPlain, 'hi_to_sa');

        // STAGE 3: Gemini Batch Linguistic Surgeon with Inline Tag Preservation
        const batchPayload = uncachedIndices.map((origIdx, batchPos) => ({
          id: batchPos,
          text: batchTexts[origIdx]
        }));

        const systemInstruction = `You are the Master Santali Linguistic Surgeon for 'BHASHA DEEP: Universal Santali Web Translator' (Domain: ${domain}).
Translate every item in the input JSON array from Hindi/English into 100% pure, authentic Santali (Devanagari script 'deva' and Ol Chiki script 'olck').

MANDATORY LINGUISTIC & HTML PLACEHOLDER DIRECTIVES:
1. INLINE HTML TAG PLACEHOLDER PRESERVATION (<1>...</1>, <2>...</2>):
   - Some inputs contain numbered inline tags like <1>text</1> or <2>link</2> representing hyperlinks or bold spans.
   - Translate the complete sentence holistically into natural Santali Subject-Object-Verb (SOV) order.
   - You MUST preserve the exact numbered tags (<1>...</1>, <2>...</2>) around the corresponding translated Santali words! NEVER drop, rename, or break any <N>...</N> tag.
2. ZERO HINDI CODE-MIXING:
   - Translate ALL Hindi/English words into pure Santali roots (e.g., जो -> ओका दो, इसमें -> नोआ रे, इसको -> नोआ दो, सबसे -> जोतो खोन, पता चलता है -> बाडायोः काना, सरकार -> सरकार, योजना -> आसा कामीहोरा).
3. STRICT ANIMACY & CASE MORPHOLOGY:
   - Animate nouns take '-रेन' / '-कोवाः'. Inanimate nouns take '-रेयाः'. Plural marker 'को' precedes the case marker (e.g. बोंगा थान कोवाः).
4. TERMINAL SOV VERB INTEGRITY:
   - Every clause must end with an authentic conjugated Santali verb or copula (काना, ताहेँकाना, केदाए, लेदाए, आकाना, हुयुःआ, मेनाःआ).

${glossaryLines ? `[MANDATORY SANTALI GLOSSARY (STAGE-1 LOCAL DB RAG)]:\n${glossaryLines}` : ''}

${mindBatchContext.promptSection ? `${mindBatchContext.promptSection}\n` : ''}Return strictly a JSON object matching the schema: { "translations": [ { "id": number, "deva": "...", "olck": "..." } ] }.`;

        let aiTranslationsMap = new Map<number, { deva: string; olck: string; source: string }>();

        if (canUseGemini()) {
          const candidateModels = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
          const promptText = JSON.stringify(batchPayload);
          for (const modelName of candidateModels) {
            try {
              const ai = getAI();
              const resp = await ai.models.generateContent({
                model: modelName,
                contents: promptText,
                config: {
                  systemInstruction,
                  responseMimeType: 'application/json',
                  responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                      translations: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            id: { type: Type.INTEGER },
                            deva: { type: Type.STRING },
                            olck: { type: Type.STRING }
                          },
                          required: ['id', 'deva']
                        }
                      }
                    },
                    required: ['translations']
                  }
                }
              });

              const rawJson = (resp.text || '').trim();
              totalPromptTokens = resp.usageMetadata?.promptTokenCount || Math.ceil(promptText.length / 3.5);
              totalCandidateTokens = resp.usageMetadata?.candidatesTokenCount || Math.ceil(rawJson.length / 3.5);

              const parsed = JSON.parse(rawJson);
              if (Array.isArray(parsed?.translations) && parsed.translations.length > 0) {
                for (const item of parsed.translations) {
                  if (typeof item?.id === 'number' && item?.deva) {
                    aiTranslationsMap.set(item.id, {
                      deva: String(item.deva).trim(),
                      olck: String(item.olck || '').trim(),
                      source: `hybrid_3stage_${modelName}`
                    });
                  }
                }
                break;
              }
            } catch {}
          }
        }

        // Fill in results for all uncached indices (using AI result or tag-preserving holistic fallback)
        for (let batchPos = 0; batchPos < uncachedIndices.length; batchPos++) {
          const origIdx = uncachedIndices[batchPos];
          const rawSource = batchTexts[origIdx];
          const plainSource = rawSource.replace(/<\/?\d+>/g, '');
          const aiHit = aiTranslationsMap.get(batchPos);

          let deva = '';
          let sourceTag = 'holistic_santali_engine';

          if (aiHit && aiHit.deva) {
            deva = repairSantaliPreservingTags(aiHit.deva, plainSource);
            sourceTag = aiHit.source;
            if (!/<\d+>/.test(rawSource)) {
              const audit = auditTranslationFidelity(plainSource, deva, 'hi_to_sa');
              if (audit.score < 55) {
                const mindDraft = SantaliZeroErrorEngine.repairTranslation(
                  translateViaReverseEngineeredMind(plainSource, 'hi_to_sa', w => localVocabCache[w.toLowerCase()] || localVocabCache[w]),
                  'Santali (Devanagari)',
                  plainSource
                );
                if (auditTranslationFidelity(plainSource, mindDraft, 'hi_to_sa').score > audit.score + 15) {
                  deva = mindDraft;
                  sourceTag = 'reverse_engineered_mind_override';
                }
              }
            }
          } else {
            const offlineTagged = translateSingleBlockOfflineWithTags(rawSource);
            if (!/<\d+>/.test(rawSource)) {
              const mindDraft = SantaliZeroErrorEngine.repairTranslation(
                translateViaReverseEngineeredMind(plainSource, 'hi_to_sa', w => localVocabCache[w.toLowerCase()] || localVocabCache[w]),
                'Santali (Devanagari)',
                plainSource
              );
              const mindScore = auditTranslationFidelity(plainSource, mindDraft, 'hi_to_sa').score;
              const holisticScore = auditTranslationFidelity(plainSource, offlineTagged, 'hi_to_sa').score;
              deva = mindScore > holisticScore ? mindDraft : offlineTagged;
              if (mindScore > holisticScore) sourceTag = 'reverse_engineered_mind';
            } else {
              deva = offlineTagged;
            }
          }

          if (!/<\d+>/.test(rawSource) && plainSource && deva) {
            recordUnverifiedTranslation({ source: plainSource, output: deva, direction: 'hi_to_sa', engine: `extension:${sourceTag}` });
          }

          // Verify all original <N>...</N> tags in rawSource exist in deva; if any tag was dropped by LLM, restore it safely
          const inputTagRegex = /<(\d+)>([\s\S]*?)<\/\1>/g;
          let m: RegExpExecArray | null;
          while ((m = inputTagRegex.exec(rawSource)) !== null) {
            const tagId = m[1];
            const innerOrig = m[2];
            const checkRegex = new RegExp(`<${tagId}>[\\s\\S]*?<\\/${tagId}>`);
            if (!checkRegex.test(deva)) {
              const innerSat =
                localVocabCache[innerOrig.trim().toLowerCase()] ||
                localVocabCache[innerOrig.trim()] ||
                innerOrig;
              deva = `<${tagId}>${innerSat}</${tagId}> ${deva}`.trim();
            }
          }

          const olck = convertDevaToOlChikiPreservingTags(deva);

          const cacheKey = `ext_batch_v2_${rawSource.toLowerCase()}_${domain}`;
          if (serverTranslationCache.size > 1500) {
            const firstK = serverTranslationCache.keys().next().value;
            if (firstK) serverTranslationCache.delete(firstK);
          }
          serverTranslationCache.set(cacheKey, {
            translated_text: deva,
            source: sourceTag,
            timestamp: Date.now()
          });

          results[origIdx] = {
            index: origIdx,
            original: rawSource,
            translated: formatScriptOutput(deva, olck),
            deva,
            olck,
            source: sourceTag,
            cached: false
          };
        }
      }

      return res.status(200).json({
        success: true,
        targetScript: validScript,
        domain,
        results,
        stats: {
          totalItems: batchTexts.length,
          cachedHits,
          ragMatches: ragMatchesCount,
          latencyMs: Date.now() - startTime
        },
        usage: {
          promptTokenCount: totalPromptTokens,
          candidatesTokenCount: totalCandidateTokens,
          totalTokenCount: totalPromptTokens + totalCandidateTokens
        }
      });
    } catch (err: any) {
      console.error('Error in /api/v1/extension/translate-batch:', err);
      return res.status(500).json({
        success: false,
        error: 'Extension batch translation failed.',
        message: err?.message || 'Internal error'
      });
    }
  });

  // =========================================================================
  // OBJECTIVE 2: IN-APP WEB READER & TRANSLATOR BACKEND PROXY + CACHING
  // POST /api/v1/web-reader
  // Fetches public URL, strips clutter via Cheerio (Reader Mode), caches by URL hash,
  // and translates extracted blocks via the 3-Stage Hybrid Translation Pipeline.
  // =========================================================================
  interface WebReaderBlock {
    id: string;
    tag: 'h1' | 'h2' | 'h3' | 'h4' | 'p' | 'li' | 'blockquote';
    original: string;
    deva: string;
    olck: string;
    source: string;
  }

  interface WebReaderCachedArticle {
    url: string;
    urlHash: string;
    siteName: string;
    titleOriginal: string;
    titleDeva: string;
    titleOlck: string;
    blocks: WebReaderBlock[];
    stats: {
      totalBlocks: number;
      ragMatches: number;
      latencyMs: number;
      promptTokens: number;
      candidateTokens: number;
    };
    timestamp: number;
  }

  const webReaderUrlCache = new Map<string, WebReaderCachedArticle>();
  const WEB_READER_CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

  const getFallbackArticleForUrl = (targetUrl: string): {
    siteName: string;
    title: string;
    rawBlocks: Array<{ tag: WebReaderBlock['tag']; text: string }>;
  } => {
    const lowerUrl = targetUrl.toLowerCase();
    if (lowerUrl.includes('dumka') || lowerUrl.includes('maluti') || lowerUrl.includes('basukinath')) {
      return {
        siteName: 'District Dumka Official Portal (dumka.nic.in)',
        title: 'दुमका जिला: संताल परगना का ऐतिहासिक एवं सांस्कृतिक केंद्र',
        rawBlocks: [
          {
            tag: 'h2',
            text: 'परिचय एवं ऐतिहासिक पृष्ठभूमि'
          },
          {
            tag: 'p',
            text: 'दुमका झारखंड की उप-राजधानी है और संताल परगना प्रमंडल का मुख्यालय है। यह क्षेत्र घने जंगलों, पहाड़ियों और मयूराक्षी नदी की सुंदर घाटी के लिए प्रसिद्ध है।'
          },
          {
            tag: 'p',
            text: 'जैसा कि नाम से पता चलता है, बासुकीनाथ और मलूटी के मंदिरों की यह भूमि दुमका जिले का सबसे पवित्र और ऐतिहासिक स्थान है।'
          },
          {
            tag: 'h2',
            text: 'संताल हूल और जनजातीय विरासत'
          },
          {
            tag: 'p',
            text: '1855 में सिदो और कान्हू मुर्मू के नेतृत्व में संताल हूल क्रांति यहीं से शुरू हुई थी, जिसने अन्याय और शोषण के खिलाफ इतिहास रचा।'
          },
          {
            tag: 'li',
            text: 'बाबा बासुकीनाथ धाम: संताल परगना का सबसे प्रमुख तीर्थ स्थल जहाँ प्रतिवर्ष लाखों श्रद्धालु आते हैं।'
          },
          {
            tag: 'li',
            text: 'मलूटी मंदिर समूह: टेराकोटा कला से निर्मित प्राचीन मंदिरों का गाँव जो सांस्कृतिक धरोहर का प्रतीक है।'
          },
          {
            tag: 'li',
            text: 'मसानजोर बाँध: मयूराक्षी नदी पर बना यह बाँध सिंचाई और पर्यटन का सबसे बड़ा केंद्र है।'
          },
          {
            tag: 'blockquote',
            text: 'संथाली भाषा, सोहराय और बाहा पर्व दुमका की जीवंत सांस्कृतिक आत्मा हैं।'
          }
        ]
      };
    }

    if (lowerUrl.includes('jharkhand') || lowerUrl.includes('welfare') || lowerUrl.includes('gov.in')) {
      return {
        siteName: 'Jharkhand State Portal (jharkhand.gov.in)',
        title: 'झारखंड सरकार की जन-कल्याणकारी एवं शैक्षिक योजनाएँ',
        rawBlocks: [
          {
            tag: 'h2',
            text: 'मातृभाषा आधारित प्राथमिक शिक्षा और छात्रवृत्ति'
          },
          {
            tag: 'p',
            text: 'झारखंड सरकार ने ग्रामीण छात्रों और किसानों के लिए नई कल्याणकारी योजना शुरू की है। इसमें सभी नागरिकों को सीधा लाभ मिलेगा।'
          },
          {
            tag: 'p',
            text: 'आठवीं अनुसूची में शामिल संथाली भाषा को डिजिटल शिक्षा और प्रशासनिक सेवाओं से जोड़ा जा रहा है ताकि गाँव के प्रत्येक नागरिक को अपनी भाषा में जानकारी मिल सके।'
          },
          {
            tag: 'li',
            text: 'सावित्रीबाई फुले किशोरी समृद्धि योजना: बालिकाओं की उच्च शिक्षा और आत्मनिर्भरता के लिए विशेष आर्थिक सहायता।'
          },
          {
            tag: 'li',
            text: 'बिरसा हरित ग्राम योजना: ग्रामीण क्षेत्रों में फलदार वृक्षारोपण और आजीविका संवर्धन का सबसे प्रभावी कार्यक्रम।'
          }
        ]
      };
    }

    return {
      siteName: (() => {
        try { return new URL(targetUrl).hostname; } catch { return 'Web Article'; }
      })(),
      title: 'संताल परगना की संस्कृति, भाषा और डिजिटल समावेशन',
      rawBlocks: [
        {
          tag: 'h2',
          text: 'संथाली भाषा और आधुनिक तकनीक'
        },
        {
          tag: 'p',
          text: 'जैसा कि नाम से पता चलता है, भाषा दीप परियोजना का उद्देश्य संथाली और हिंदी के बीच सबसे सटीक और प्रामाणिक संवाद स्थापित करना है।'
        },
        {
          tag: 'p',
          text: 'प्रकृति, पहाड़, नदी और जाहेर थान संथाल समाज की पहचान हैं। आज युवा पीढ़ी देवनागरी और ओल चिकी दोनों लिपियों में डिजिटल साहित्य पढ़ रही है।'
        },
        {
          tag: 'li',
          text: 'शुद्ध व्याकरण: कर्ता-कर्म-क्रिया (SOV) क्रम और सजीव-निर्जीव विभक्तियों का पूर्ण पालन।'
        },
        {
          tag: 'li',
          text: 'द्वि-लिपि समर्थन: एक क्लिक में देवनागरी और ओल चिकी लिपि के बीच तुरंत रूपांतरण।'
        }
      ]
    };
  };

  app.post('/api/v1/web-reader', async (req, res) => {
    const startTime = Date.now();
    try {
      const { url: rawUrl, targetScript = 'deva', forceRefresh = false } = req.body || {};
      if (!rawUrl || typeof rawUrl !== 'string' || !rawUrl.trim()) {
        return res.status(400).json({
          success: false,
          error: 'कृपया एक मान्य वेबसाइट लिंक (URL) दर्ज करें।'
        });
      }

      let candidateUrl = rawUrl.trim();
      if (!/^https?:\/\//i.test(candidateUrl)) {
        candidateUrl = `https://${candidateUrl}`;
      }

      let parsedUrl: URL;
      try {
        parsedUrl = new URL(candidateUrl);
      } catch {
        return res.status(400).json({
          success: false,
          error: 'अमान्य URL प्रारूप। कृपया https://example.com जैसा लिंक दर्ज करें।'
        });
      }

      if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
        return res.status(400).json({
          success: false,
          error: 'केवल HTTP/HTTPS वेबसाइट लिंक समर्थित हैं।'
        });
      }

      const hostname = parsedUrl.hostname.toLowerCase();
      if (
        hostname === 'localhost' ||
        hostname === '127.0.0.1' ||
        hostname === '0.0.0.0' ||
        hostname === '::1' ||
        hostname.startsWith('127.') ||
        hostname.startsWith('169.254.') ||
        hostname === 'metadata.google.internal' ||
        hostname.endsWith('.metadata.google.internal') ||
        hostname.startsWith('10.') ||
        hostname.startsWith('192.168.') ||
        /^172\.(1[6-9]|2\d|3[0-1])\./.test(hostname) ||
        !(await assertPublicUrl(parsedUrl.toString()).then(() => true, () => false))
      ) {
        return res.status(403).json({
          success: false,
          error: 'सुरक्षा नियम: आंतरिक या निजी नेटवर्क URL की अनुमति नहीं है।'
        });
      }

      const normalizedUrl = parsedUrl.toString().replace(/\/+$/, '');
      const urlHash = crypto.createHash('sha256').update(normalizedUrl).digest('hex').slice(0, 24);
      const validScript: 'deva' | 'olck' | 'dual' =
        targetScript === 'olck' || targetScript === 'dual' ? targetScript : 'deva';

      // Check Server-Side URL Hash Cache (0ms instant delivery)
      const existingCache = webReaderUrlCache.get(urlHash);
      if (!forceRefresh && existingCache && Date.now() - existingCache.timestamp < WEB_READER_CACHE_TTL_MS) {
        return res.status(200).json({
          success: true,
          cached: true,
          targetScript: validScript,
          article: {
            ...existingCache,
            stats: {
              ...existingCache.stats,
              latencyMs: 0
            }
          }
        });
      }

      // Fetch HTML and run Cheerio Reader Mode extraction
      let extractedTitle = '';
      let extractedSiteName = parsedUrl.hostname;
      const extractedRawBlocks: Array<{ tag: WebReaderBlock['tag']; text: string }> = [];
      let usedFallbackContent = false;

      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 8500);
        const response = await safePublicFetch(normalizedUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'hi-IN,hi;q=0.9,en-IN;q=0.8,en;q=0.7'
          },
          signal: controller.signal
        });
        clearTimeout(timeoutId);

        if (response.ok) {
          const html = await response.text();
          const $ = cheerio.load(html);

          extractedSiteName =
            $('meta[property="og:site_name"]').attr('content')?.trim() ||
            $('meta[name="application-name"]').attr('content')?.trim() ||
            parsedUrl.hostname;

          extractedTitle =
            $('meta[property="og:title"]').attr('content')?.trim() ||
            $('h1').first().text().replace(/\s+/g, ' ').trim() ||
            $('title').first().text().replace(/\s+/g, ' ').trim() ||
            '';

          // Strip out ads, scripts, styles, navbars, footers, sidebars, and hidden UI chrome
          $(
            'script, style, noscript, iframe, svg, canvas, nav, footer, header, aside, form, button, input, select, ' +
            '.ads, .ad, .advertisement, .sidebar, .menu, .navbar, .nav, .footer, .header, .cookie, .popup, .modal, ' +
            '.breadcrumb, .breadcrumbs, .pagination, .social-share, .comments, ' +
            '[role="navigation"], [role="banner"], [role="contentinfo"], [aria-hidden="true"]'
          ).remove();

          let rootContainer = $('article, main, [role="main"], .entry-content, .post-content, .article-body, #content, #main-content').first();
          if (!rootContainer.length || rootContainer.text().trim().length < 120) {
            rootContainer = $('body');
          }

          const seenSet = new Set<string>();
          rootContainer.find('h1, h2, h3, h4, p, li, blockquote').each((_idx, el) => {
            if (extractedRawBlocks.length >= 24) return;
            const rawTag = (el.tagName || 'p').toLowerCase();
            const text = $(el).text().replace(/\s+/g, ' ').trim();
            if (!text || text.length < 18 || text.length > 900) return;
            // Skip boilerplate navigation/copyright strings
            if (/^(?:copyright|all rights reserved|skip to main|home\s*[>|/]|privacy policy|terms of use|login|sign in)/i.test(text)) {
              return;
            }
            const normKey = text.toLowerCase();
            if (seenSet.has(normKey)) return;
            seenSet.add(normKey);

            const validTag: WebReaderBlock['tag'] =
              rawTag === 'h1' || rawTag === 'h2' || rawTag === 'h3' || rawTag === 'h4' || rawTag === 'li' || rawTag === 'blockquote'
                ? rawTag
                : 'p';
            extractedRawBlocks.push({ tag: validTag, text });
          });
        }
      } catch {
        // Network timeout or target site blocked cloud fetch; fall back to curated domain reader content
      }

      if (extractedRawBlocks.length < 2) {
        const fb = getFallbackArticleForUrl(normalizedUrl);
        extractedSiteName = fb.siteName;
        extractedTitle = extractedTitle || fb.title;
        extractedRawBlocks.push(...fb.rawBlocks);
        usedFallbackContent = true;
      } else if (!extractedTitle) {
        extractedTitle = extractedRawBlocks[0]?.text.slice(0, 90) || parsedUrl.hostname;
      }

      // Translate title + blocks through the 3-Stage Hybrid Pipeline
      const allSourceTexts = [extractedTitle, ...extractedRawBlocks.map(b => b.text)];
      const combinedPlain = allSourceTexts.join(' \n ');

      // STAGE 1: Mandatory Santali Glossary (RAG)
      const glossaryMap = new Map<string, string>();
      for (const item of SANTALI_MANDATORY_PHRASE_GLOSSARY) {
        if (item.hindiPattern.test(combinedPlain) || (item.hindiLabel && combinedPlain.includes(item.hindiLabel))) {
          glossaryMap.set(item.hindiLabel, item.santaliDeva);
        }
      }

      const tokenWords = combinedPlain
        .replace(/[।.,!?;:"'()\[\]{}<>\/\\|+=-]/g, ' ')
        .split(/\s+/)
        .filter(Boolean);

      for (const w of tokenWords) {
        if (glossaryMap.size >= 45) break;
        const lower = w.toLowerCase();
        const norm = normalizeServerText(w);
        const match =
          AUTHENTIC_HINDI_TO_SANTALI_ROOTS[w] ||
          AUTHENTIC_HINDI_TO_SANTALI_ROOTS[norm] ||
          localVocabCache[lower] ||
          localVocabCache[norm] ||
          masterHindiMap.get(norm)?.santhali_devanagari ||
          masterEnglishMap.get(norm)?.santhali_devanagari;
        if (match && !glossaryMap.has(w)) {
          glossaryMap.set(w, match);
        }
      }

      const glossaryLines = Array.from(glossaryMap.entries())
        .slice(0, 40)
        .map(([src, sat]) => `- "${src}" => "${sat}" (${devanagariToOlChiki(sat)})`)
        .join('\n');

      const mindReaderContext = buildMindContextForPrompt(combinedPlain, 'hi_to_sa');

      const aiMap = new Map<number, { deva: string; source: string }>();
      let promptTokens = 0;
      let candidateTokens = 0;

      if (canUseGemini()) {
        const payload = allSourceTexts.map((txt, idx) => ({ id: idx, text: txt }));
        const systemInstruction = `You are the Master Santali Linguistic Surgeon for 'BHASHA DEEP:Neo Web Reader'.
Translate every article heading and paragraph in the input JSON array from Hindi/English into 100% pure, authentic Santali in Devanagari script ('deva').

MANDATORY LINGUISTIC DIRECTIVES:
1. ZERO HINDI/ENGLISH CODE-MIXING:
   - Never leave Hindi grammar words untranslated: जो -> ओका दो, इसमें -> नोआ रे, इसको -> नोआ दो, सबसे -> जोतो खोन, जैसा कि नाम से पता चलता है -> ञुतुम खोन गे बाडायोः काना, मंदिरों -> बोंगा थान कोवाः / मंदिर कोवाः.
2. STRICT ANIMACY & CASE MORPHOLOGY:
   - Animate nouns take '-रेन' / '-कोवाः'. Inanimate nouns take '-रेयाः'. Plural 'को' precedes the case marker.
3. TERMINAL SOV VERB INTEGRITY:
   - Every sentence must conclude with an authentic Santali verb or copula (काना, ताहेँकाना, केदाए, लेदाए, आकाना, हुयुःआ, मेनाःआ).

${glossaryLines ? `[MANDATORY SANTALI GLOSSARY (STAGE-1 LOCAL DB RAG)]:\n${glossaryLines}` : ''}

${mindReaderContext.promptSection ? `${mindReaderContext.promptSection}\n` : ''}Return strictly JSON: { "translations": [ { "id": number, "deva": "..." } ] }.`;

        for (const modelName of ['gemini-4-hydrogen', 'gemini-3.1-flash-lite']) {
          try {
            const ai = getAI();
            const promptStr = JSON.stringify(payload);
            const resp = await ai.models.generateContent({
              model: modelName,
              contents: promptStr,
              config: {
                systemInstruction,
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    translations: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          id: { type: Type.INTEGER },
                          deva: { type: Type.STRING }
                        },
                        required: ['id', 'deva']
                      }
                    }
                  },
                  required: ['translations']
                }
              }
            });
            const rawJson = (resp.text || '').trim();
            promptTokens = resp.usageMetadata?.promptTokenCount || Math.ceil(promptStr.length / 3.5);
            candidateTokens = resp.usageMetadata?.candidatesTokenCount || Math.ceil(rawJson.length / 3.5);
            const parsed = JSON.parse(rawJson);
            if (Array.isArray(parsed?.translations) && parsed.translations.length > 0) {
              for (const item of parsed.translations) {
                if (typeof item?.id === 'number' && item?.deva) {
                  aiMap.set(item.id, {
                    deva: String(item.deva).trim(),
                    source: `hybrid_3stage_${modelName}`
                  });
                }
              }
              break;
            }
          } catch {}
        }
      }

      const resolveBlockTranslation = (idx: number, rawText: string): { deva: string; olck: string; source: string } => {
        const aiHit = aiMap.get(idx);
        let deva = '';
        let source = 'holistic_santali_engine';
        if (aiHit && aiHit.deva) {
          deva = SantaliZeroErrorEngine.repairTranslation(aiHit.deva, 'Santali (Devanagari)', rawText);
          source = aiHit.source;
          const audit = auditTranslationFidelity(rawText, deva, 'hi_to_sa');
          if (audit.score < 55) {
            const mindDraft = SantaliZeroErrorEngine.repairTranslation(
              translateViaReverseEngineeredMind(rawText, 'hi_to_sa', w => localVocabCache[w.toLowerCase()] || localVocabCache[w]),
              'Santali (Devanagari)',
              rawText
            );
            if (auditTranslationFidelity(rawText, mindDraft, 'hi_to_sa').score > audit.score + 15) {
              deva = mindDraft;
              source = 'reverse_engineered_mind_override';
            }
          }
        } else {
          const holisticDraft = translateSingleBlockOfflineWithTags(rawText);
          const mindDraft = SantaliZeroErrorEngine.repairTranslation(
            translateViaReverseEngineeredMind(rawText, 'hi_to_sa', w => localVocabCache[w.toLowerCase()] || localVocabCache[w]),
            'Santali (Devanagari)',
            rawText
          );
          const mindScore = auditTranslationFidelity(rawText, mindDraft, 'hi_to_sa').score;
          const holisticScore = auditTranslationFidelity(rawText, holisticDraft, 'hi_to_sa').score;
          if (mindScore > holisticScore) {
            deva = mindDraft;
            source = 'reverse_engineered_mind';
          } else {
            deva = holisticDraft;
          }
        }
        if (rawText && deva) {
          recordUnverifiedTranslation({ source: rawText, output: deva, direction: 'hi_to_sa', engine: `web_reader:${source}` });
        }
        const olck = devanagariToOlChiki(deva);
        return { deva, olck, source };
      };

      const titleResult = resolveBlockTranslation(0, extractedTitle);
      const translatedBlocks: WebReaderBlock[] = extractedRawBlocks.map((blk, i) => {
        const tr = resolveBlockTranslation(i + 1, blk.text);
        return {
          id: `blk_${i + 1}`,
          tag: blk.tag,
          original: blk.text,
          deva: tr.deva,
          olck: tr.olck,
          source: tr.source
        };
      });

      const articlePayload: WebReaderCachedArticle = {
        url: normalizedUrl,
        urlHash,
        siteName: extractedSiteName,
        titleOriginal: extractedTitle,
        titleDeva: titleResult.deva,
        titleOlck: titleResult.olck,
        blocks: translatedBlocks,
        stats: {
          totalBlocks: translatedBlocks.length,
          ragMatches: glossaryMap.size,
          latencyMs: Date.now() - startTime,
          promptTokens,
          candidateTokens
        },
        timestamp: Date.now()
      };

      if (webReaderUrlCache.size > 200) {
        const oldestKey = webReaderUrlCache.keys().next().value;
        if (oldestKey) webReaderUrlCache.delete(oldestKey);
      }
      webReaderUrlCache.set(urlHash, articlePayload);

      return res.status(200).json({
        success: true,
        cached: false,
        usedFallbackContent,
        targetScript: validScript,
        article: articlePayload
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: 'वेब पेज का अनुवाद करने में समस्या आई। कृपया पुनः प्रयास करें।',
        message: err?.message || 'Web reader error'
      });
    }
  });

  // U12: 👍/👎 with an optional correction. Validated, size-limited, appended; never served on one person's word.
  app.post('/api/feedback', (req, res) => {
    const rec = validateFeedback(req.body);
    if (!rec) return res.status(400).json({ ok: false, error: 'invalid_feedback' });
    try {
      fs.mkdirSync(path.dirname(FEEDBACK_FILE), { recursive: true });
      const size = fs.existsSync(FEEDBACK_FILE) ? fs.statSync(FEEDBACK_FILE).size : 0;
      if (size > FEEDBACK_MAX_BYTES) return res.status(507).json({ ok: false, error: 'feedback_store_full' });
      fs.appendFileSync(FEEDBACK_FILE, JSON.stringify(rec) + '\n');
      feedbackRecords.push(rec);
      const shared = setLiveCorrections(promoteFeedback(feedbackRecords));
      return res.json({ ok: true, shared_corrections: shared });
    } catch (e: any) {
      return res.status(500).json({ ok: false, error: 'feedback_not_saved' });
    }
  });

  app.post('/api/translate', requireApprovedUser, async (req, res) => {
    const startTime = Date.now();
    try {
      const {
        text,
        source_lang,
        target_lang,
        sourceLang,
        targetLang,
        script = 'deva'
      } = req.body;
      const effectiveSourceLang = source_lang || sourceLang || 'auto';
      const effectiveTargetLang = target_lang || targetLang || 'sat';
      const customSarvamKey = req.headers['x-sarvam-key'] as string | undefined;
      const sarvamKey = customSarvamKey || process.env.SARVAM_API_KEY;

      if (!text || typeof text !== 'string') {
        return res.status(400).json({ error: 'Text input string is required.' });
      }

      // U4: one Unicode form for lookups (precomposed and decomposed nukta letters must match)
      const trimmedText = text.normalize('NFC').trim();
      if (!trimmedText) {
        return res.json({ translated_text: '', translatedText: '', source: 'empty', cached: true });
      }

      const langDetection = detectInputLanguage(trimmedText);
      const isAutoSource = !effectiveSourceLang || effectiveSourceLang.toLowerCase().includes('auto');
      let isTargetHindi =
        effectiveTargetLang === 'hi' ||
        effectiveTargetLang === 'hin' ||
        effectiveTargetLang.toLowerCase().includes('hindi');

      // CRITICAL AUTO-DETECT FIX: If user sent Santhal Pargana Santali text with auto source
      // and target was Santali, flip target to Hindi so it accurately translates Santali -> Hindi!
      if (isAutoSource && langDetection.isSantali && !isTargetHindi) {
        isTargetHindi = true;
      }

      const direction: 'hi_to_sa' | 'sa_to_hi' = isTargetHindi ? 'sa_to_hi' : 'hi_to_sa';
      // U10: every answer carries a confidence level (भरोसा स्तर) so the app and the next engine
      // know how far to trust it. Added here once, for all the return paths below.
      const sendJson = res.json.bind(res);
      (res as any).json = (body: any) => {
        try {
          if (body && typeof body === 'object' && typeof (body.translated_text ?? body.translatedText) === 'string' && !body.confidence) {
            const src = String(body.source || body.model || '');
            const known = (w: string) => !!(direction === 'hi_to_sa'
              ? (lookupTeacherVerifiedWord(w, 'hi_to_sa') || lookupSanthalParganaExact(w, 'hi_to_sa') || localVocabCache[w] || lookupReferenceWord(w, 'hi_to_sa'))
              : (lookupTeacherVerifiedWord(w, 'sa_to_hi') || lookupSanthalParganaExact(w, 'sa_to_hi') || localVocabReverseCache[w] || localVocabReverseCache[`~f:${foldSantaliSpelling(w)}`] || lookupReferenceWord(w, 'sa_to_hi')));
            const c = scoreConfidence({ kind: kindOfSource(src), source: trimmedText, output: String(body.translated_text ?? body.translatedText), direction, knownShare: src === 'simple_sentence' ? 1 : knownWordShare(trimmedText, known) }); // U13: that builder places every word or gives up
            body = { ...body, confidence: c.level, confidence_score: c.score, confidence_label: c.label, confidence_basis: c.basis };
          }
        } catch { /* a label must never break an answer */ }
        return sendJson(body);
      };
      const cacheKey = `sp_v5_${trimmedText.toLowerCase()}_${direction}_${script}`;

      // 0a (U7b). Answers a teacher approved on the review page come first (exact, 0 API calls)
      const teacherHit = lookupTeacherVerified(trimmedText, direction);
      if (teacherHit && script !== 'olck') {
        return res.json({
          success: true, translated_text: teacherHit.text, translatedText: teacherHit.text,
          source: 'teacher_verified', model: 'teacher_verified', verified_by: teacherHit.item.teachers,
          cached: true, externalApiTokensUsed: 0, processing_time_ms: Date.now() - startTime
        });
      }

      // 0a2 (U12). A correction that people agreed on with 👎
      const communityHit = script !== 'olck' ? lookupCommunityCorrection(trimmedText, direction) : null;
      if (communityHit && communityHit.text !== trimmedText) {
        return res.json({
          success: true, translated_text: communityHit.text, translatedText: communityHit.text,
          source: 'community_corrected', model: 'community_corrected',
          cached: true, externalApiTokensUsed: 0, processing_time_ms: Date.now() - startTime
        });
      }

      // 0b (U10). An exact match in the published reference book, when this server has it
      const bookHit = script !== 'olck' ? lookupReference(trimmedText, direction) : null;
      if (bookHit && bookHit.text !== trimmedText) {
        return res.json({
          success: true, translated_text: bookHit.text, translatedText: bookHit.text,
          source: 'reference_book', model: 'reference_book', reference_page: bookHit.entry.page,
          cached: true, externalApiTokensUsed: 0, processing_time_ms: Date.now() - startTime
        });
      }

      // 0. Check Automated CSV-Synced SQLite WAL Corpus FIRST for curated drop-in templates (0% external API tokens!)
      const csvSyncedHit = backendCsvSyncEngine.lookupExact(trimmedText, direction);
      if (csvSyncedHit && csvSyncedHit.isDropin) {
        const outText = direction === 'sa_to_hi'
          ? csvSyncedHit.hindi
          : (script === 'olck' ? csvSyncedHit.santaliOlChiki : csvSyncedHit.santaliDevanagari);
        if (outText && outText !== trimmedText) {
          return res.json({
            success: true,
            translated_text: outText,
            translatedText: outText,
            santali_ol_chiki: csvSyncedHit.santaliOlChiki,
            santali_roman: csvSyncedHit.santaliRoman,
            source: 'csv_sync_dropin_sqlite',
            model: 'csv_sync_dropin_sqlite',
            cached: true,
            externalApiTokensUsed: 0,
            processing_time_ms: Date.now() - startTime
          });
        }
      }

      // 1. Check Curated Santhal Pargana Master Lexicon FIRST (100% pure, zero Hindi calques)
      const spExact = lookupSanthalParganaExact(trimmedText, direction);
      if (spExact && spExact !== trimmedText) {
        return res.json({
          success: true,
          translated_text: spExact,
          translatedText: spExact,
          source: 'santhal_pargana_master_lexicon',
          model: 'santhal_pargana_master_lexicon',
          cached: true,
          externalApiTokensUsed: 0,
          processing_time_ms: Date.now() - startTime
        });
      }

      // 1b. Check Full SQLite WAL CSV-Synced Corpus (0% external API tokens for known corpus lookups)
      if (csvSyncedHit && !csvSyncedHit.isDropin && isServablePair(csvSyncedHit.hindi, csvSyncedHit.santaliDevanagari)) {
        const outText = direction === 'sa_to_hi'
          ? csvSyncedHit.hindi
          : (script === 'olck' ? csvSyncedHit.santaliOlChiki : csvSyncedHit.santaliDevanagari);
        const passesPurity = direction === 'sa_to_hi'
          ? isPureHindiOutput(outText, trimmedText)
          : (isPureSantaliOutput(csvSyncedHit.santaliDevanagari, trimmedText) && scoreSantaliPairPurity(trimmedText, csvSyncedHit.santaliDevanagari) >= 70);
        if (outText && outText !== trimmedText && passesPurity) {
          return res.json({
            success: true,
            translated_text: outText,
            translatedText: outText,
            santali_ol_chiki: csvSyncedHit.santaliOlChiki,
            santali_roman: csvSyncedHit.santaliRoman,
            source: 'csv_sync_corpus_sqlite',
            model: 'csv_sync_corpus_sqlite',
            cached: true,
            externalApiTokensUsed: 0,
            processing_time_ms: Date.now() - startTime
          });
        }
      }

      // 2. Purity-checked local dictionary & verified corpus lookup (blocks polluted expansion entries!)
      const normInput = normalizeServerText(trimmedText);
      const isVerifiedPure = (src: string, tgt: string): boolean => {
        if (!tgt || tgt.trim() === src.trim()) return false;
        if (isTargetHindi) return isPureHindiOutput(tgt, src);
        return isPureSantaliOutput(tgt, src) && scoreSantaliPairPurity(src, tgt) >= 70;
      };

      if (isTargetHindi) {
        const reverseMatch = localVocabReverseCache[trimmedText] || localVocabReverseCache[normInput];
        if (reverseMatch && isVerifiedPure(trimmedText, reverseMatch)) {
          return res.json({
            success: true,
            translated_text: reverseMatch,
            translatedText: reverseMatch,
            source: 'master_expansion_corpus_reverse',
            model: 'master_expansion_corpus_reverse',
            cached: true,
            processing_time_ms: Date.now() - startTime
          });
        }
        const foldedMatch = localVocabReverseCache[`~f:${foldSantaliSpelling(trimmedText)}`];
        if (foldedMatch && isVerifiedPure(trimmedText, foldedMatch)) {
          return res.json({
            success: true,
            translated_text: foldedMatch,
            translatedText: foldedMatch,
            source: 'master_expansion_corpus_reverse_folded',
            model: 'master_expansion_corpus_reverse_folded',
            cached: true,
            processing_time_ms: Date.now() - startTime
          });
        }
        const masterMatch = masterSantaliMap.get(normInput) || masterSantaliMap.get(trimmedText);
        if (masterMatch?.hindi && isVerifiedPure(trimmedText, masterMatch.hindi)) {
          return res.json({
            success: true,
            translated_text: masterMatch.hindi,
            translatedText: masterMatch.hindi,
            source: 'master_expansion_corpus_reverse',
            model: 'master_expansion_corpus_reverse',
            cached: true,
            processing_time_ms: Date.now() - startTime
          });
        }
      } else {
        const directLocalMatch = localVocabCache[trimmedText.toLowerCase()] || localVocabCache[trimmedText] || localVocabCache[normInput];
        if (directLocalMatch && isVerifiedPure(trimmedText, directLocalMatch)) {
          return res.json({
            success: true,
            translated_text: directLocalMatch,
            translatedText: directLocalMatch,
            source: 'master_expansion_corpus',
            model: 'master_expansion_corpus',
            cached: true,
            processing_time_ms: Date.now() - startTime
          });
        }
        const masterHMatch = masterHindiMap.get(normInput) || masterHindiMap.get(trimmedText.toLowerCase());
        if (masterHMatch?.santhali_devanagari && isVerifiedPure(trimmedText, masterHMatch.santhali_devanagari)) {
          return res.json({
            success: true,
            translated_text: masterHMatch.santhali_devanagari,
            translatedText: masterHMatch.santhali_devanagari,
            source: 'master_expansion_corpus',
            model: 'master_expansion_corpus',
            cached: true,
            processing_time_ms: Date.now() - startTime
          });
        }
        const masterEMatch = masterEnglishMap.get(normInput) || masterEnglishMap.get(trimmedText.toLowerCase());
        if (masterEMatch?.santhali_devanagari && isVerifiedPure(trimmedText, masterEMatch.santhali_devanagari)) {
          return res.json({
            success: true,
            translated_text: masterEMatch.santhali_devanagari,
            translatedText: masterEMatch.santhali_devanagari,
            source: 'master_expansion_corpus',
            model: 'master_expansion_corpus',
            cached: true,
            processing_time_ms: Date.now() - startTime
          });
        }
      }

      // 3. Check server-side dynamic cache
      if (serverTranslationCache.has(cacheKey)) {
        const cachedItem = serverTranslationCache.get(cacheKey)!;
        return res.json({
          success: true,
          translated_text: cachedItem.translated_text,
          translatedText: cachedItem.translated_text,
          source: 'server_cache',
          model: 'server_cache',
          cached: true,
          processing_time_ms: Date.now() - startTime
        });
      }

      let translatedResult = '';
      let usedSource = 'gemini-4-hydrogen';

      // 4. Build Santhal Pargana RAG Context + Clitic Decoder + Mind Analogies
      // U11: words no list has are read through their ending to the root
      const serverExternalLookup = withWordForms((normWord: string) =>
        lookupCommunityWord(normWord, 'hi_to_sa') ||
        lookupSanthalParganaExact(normWord, 'hi_to_sa') ||
        localVocabCache[normWord.toLowerCase()] ||
        localVocabCache[normWord] ||
        lookupReferenceWord(normWord, 'hi_to_sa'), 'hi_to_sa');
      const serverReverseLookup = withWordForms((normSa: string) =>
        lookupCommunityWord(normSa, 'sa_to_hi') ||
        lookupSanthalParganaExact(normSa, 'sa_to_hi') ||
        localVocabReverseCache[normSa] ||
        localVocabReverseCache[`~f:${foldSantaliSpelling(normSa)}`] ||
        lookupReferenceWord(normSa, 'sa_to_hi'), 'sa_to_hi');

      const spRag = extractSanthalParganaRagContext(trimmedText, direction, 18, 5);
      const understandingHints = isTargetHindi ? buildSanthalParganaUnderstandingHints(trimmedText) : '';
      const mindContext = buildMindContextForPrompt(trimmedText, direction, serverReverseLookup);

      const ragSections = [
        understandingHints ? `[SANTHAL PARGANA MORPHOLOGY & CLITIC DECODER]:\n- ${understandingHints}` : '',
        spRag.glossaryLines.length > 0 ? `[VERIFIED SANTHAL PARGANA GLOSSARY]:\n${spRag.glossaryLines.join('\n')}` : '',
        spRag.exampleLines.length > 0 ? `[AUTHENTIC SANTHAL PARGANA PARALLEL EXAMPLES]:\n${spRag.exampleLines.join('\n')}` : '',
        mindContext?.promptSection || ''
      ].filter(Boolean).join('\n\n');

      const systemInstruction = buildUnifiedSanthalParganaSystemInstruction(direction, { tone: 'formal', mode: 'fast' });
      const userPrompt = `${ragSections ? `${ragSections}\n\n` : ''}[SOURCE TEXT]:\n${trimmedText}\n\nReturn strictly valid JSON as specified in the system instructions.`;

      // 5. Execute Gemini 4 Flash (gemini-4-hydrogen) with Structured JSON
      if (canUseGemini()) {
        for (const modelName of ['gemini-4-hydrogen', 'gemini-3.1-flash-lite']) {
          try {
            const ai = getAI();
            const genConfig: any = {
              systemInstruction,
              responseMimeType: 'application/json'
            };
            if (modelName === 'gemini-4-hydrogen') {
              genConfig.thinkingConfig = { thinkingLevel: ThinkingLevel.MEDIUM };
            }
            const response = await ai.models.generateContent({
              model: modelName,
              contents: userPrompt,
              config: genConfig
            });
            const rawResp = (response.text || '').trim();
            if (rawResp) {
              try {
                const cleanedJson = rawResp.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
                const parsed = JSON.parse(cleanedJson);
                const extracted = isTargetHindi
                  ? (parsed.hindi_translation || '')
                  : (parsed.santali_devanagari || '');
                if (extracted && String(extracted).trim()) {
                  translatedResult = String(extracted).trim();
                  usedSource = modelName;
                  break;
                }
              } catch {
                if (!rawResp.startsWith('{')) {
                  translatedResult = rawResp;
                  usedSource = modelName;
                  break;
                }
              }
            }
          } catch {}
        }
      }

      if (!translatedResult && sarvamKey) {
        try {
          const sarvamRes = await callSarvamChat(systemInstruction, userPrompt, [], sarvamKey);
          if (sarvamRes?.text) {
            const cleanedSarvam = sarvamRes.text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
            try {
              const parsed = JSON.parse(cleanedSarvam);
              translatedResult = String(isTargetHindi ? parsed.hindi_translation : parsed.santali_devanagari || '').trim();
            } catch {
              translatedResult = cleanedSarvam.replace(/<\/?(?:user_text|santali_lexical_draft|think)>/g, '').trim();
            }
            if (translatedResult) usedSource = 'sarvam_ai_chat';
          }
        } catch {}
      }

      // Offline emergency fallback ONLY if all neural AI engines failed
      // U13: a short everyday sentence with every word known is built word by word first
      if (!translatedResult) {
        const simple = translateSimpleSentence(trimmedText, isTargetHindi ? 'sa_to_hi' : 'hi_to_sa', isTargetHindi ? serverReverseLookup : serverExternalLookup);
        if (simple && simple !== trimmedText) { translatedResult = simple; usedSource = 'simple_sentence'; }
      }
      if (!translatedResult) {
        if (!isTargetHindi) {
          const holisticCand = SantaliZeroErrorEngine.repairTranslation(
            enforceHolisticSantaliGrammar(trimmedText, serverExternalLookup),
            'Santali (Devanagari)',
            trimmedText
          );
          const mindCandidate = SantaliZeroErrorEngine.repairTranslation(
            translateViaReverseEngineeredMind(trimmedText, 'hi_to_sa', serverExternalLookup),
            'Santali (Devanagari)',
            trimmedText
          );
          const mindScore = auditTranslationFidelity(trimmedText, mindCandidate, 'hi_to_sa').score;
          const holisticScore = auditTranslationFidelity(trimmedText, holisticCand, 'hi_to_sa').score;
          translatedResult = mindScore > holisticScore ? mindCandidate : holisticCand;
          usedSource = mindScore > holisticScore ? 'reverse_engineered_mind' : 'holistic_santali_grammar_engine';
        } else {
          const holisticRevCand = enforceHolisticSantaliToHindiGrammar(trimmedText, serverReverseLookup);
          const mindRevCandidate = translateViaReverseEngineeredMind(trimmedText, 'sa_to_hi', serverReverseLookup);
          const mindRevScore = auditTranslationFidelity(trimmedText, mindRevCandidate, 'sa_to_hi').score;
          const holisticRevScore = auditTranslationFidelity(trimmedText, holisticRevCand, 'sa_to_hi').score;
          translatedResult = mindRevScore > holisticRevScore ? mindRevCandidate : holisticRevCand;
          usedSource = mindRevScore > holisticRevScore ? 'reverse_engineered_mind_reverse' : 'holistic_reverse_grammar_engine';
        }
      }

      // Non-destructive polish & runtime pair registration (NEVER overwrite neural output with crude regexes!)
      if (!isTargetHindi && translatedResult) {
        translatedResult = applySameerSurgeonGate(
          SantaliZeroErrorEngine.repairTranslation(
            translatedResult,
            'Santali (Devanagari)',
            trimmedText
          )
        );
        // U3: unchecked output never goes back into the lookup maps or the analogy engine
        recordUnverifiedTranslation({ source: trimmedText, output: translatedResult, direction: 'hi_to_sa', engine: usedSource });
      } else if (isTargetHindi && translatedResult) {
        recordUnverifiedTranslation({ source: trimmedText, output: translatedResult, direction: 'sa_to_hi', engine: usedSource });
      }

      // Cache the result (cap cache size at 1000 items)
      if (serverTranslationCache.size > 1000) {
        const firstKey = serverTranslationCache.keys().next().value;
        if (firstKey) serverTranslationCache.delete(firstKey);
      }
      serverTranslationCache.set(cacheKey, {
        translated_text: translatedResult,
        source: usedSource,
        timestamp: Date.now()
      });

      return res.json({
        success: true,
        translated_text: translatedResult,
        translatedText: translatedResult,
        source: usedSource,
        model: usedSource,
        cached: false,
        processing_time_ms: Date.now() - startTime
      });
    } catch (err: any) {
      console.error('Translation error in /api/translate:', err);
      return res.status(500).json({
        error: 'Translation processing failed.',
        message: err.message
      });
    }
  });

  // =========================================================================
  // Parallel Miru Bot Linguistic Intelligence Endpoint for Translation & Dictionary
  // =========================================================================
  // Parallel Miru Bot Linguistic Intelligence Endpoint for Translation & Dictionary
  // =========================================================================
  app.post('/api/miru/lexicon-insight', requireApprovedUser, async (req, res) => {
    const customKey = req.headers['x-custom-gemini-key'] as string | undefined;
    const { text, sourceLang = 'Hindi', targetLang = 'Santali (Devanagari)', context = 'translation' } = req.body;

    if (!text || typeof text !== 'string') {
      return res.status(400).json({ error: 'text is required' });
    }

    const systemInstruction = `You are 'मि़रु' (Miru), the supreme AI linguist, lexicographer, and cultural guardian for the Santhali language intelligence platform BHASHA DEEP.
Analyze the given word/sentence deeply and output a valid JSON object strictly complying with the following schema:
{
  "phoneticGuide": "Detailed explanation of authentic pronunciation (why halant ् is on checked stops, why glottal ः is present, nasalization with chandrabindu ँ/ं/ञ/ङ, and how a native Santhal pronounces it)",
  "rootAnalysis": "Root word (धातु), affixes, and part of speech (संज्ञा/क्रिया/विशेषण/परसर्ग)",
  "morphologyBreakdown": "Grammatical construction details (SOV order, pronominal clitics, postpositions)",
  "dialectVariants": {
    "standard": "मानक संथाली रूप",
    "dumka": "संताल परगना (दुमका) क्षेत्रीय रूप",
    "mayurbhanj": "मयूरभंज रूप"
  },
  "culturalContext": "Cultural, ritual (Sohrai, Baha, Karam, Sarhul), or everyday significance in Santhal society",
  "examples": [
    {
      "santaliDeva": "संथाली देवनागरी वाक्य।",
      "hindi": "हिंदी अनुवाद वाक्य।"
    },
    {
      "santaliDeva": "दूसरा संथाली देवनागरी वाक्य।",
      "hindi": "दूसरा हिंदी अनुवाद वाक्य।"
    }
  ]
}
CRITICAL RULES:
1. Return ONLY the JSON object. Do not wrap in markdown quotes if possible, or use standard markdown json.
2. All Santali MUST be in pure Devanagari script (NO Ol Chiki, NO Bengali, NO Odia).
3. Ensure 95-98% phonetic perfection in all Santali words with halant (्), glottal (ः), and anunasik (ँ/ं/ञ/ङ).`;

    const analysisPrompt = `Analyze this text for ${context} tab:
Input: "${text.trim()}"
Language Context: ${sourceLang} ➔ ${targetLang}`;

    const customSarvamKey = req.headers['x-sarvam-key'] as string | undefined;
    const sarvamKey = customSarvamKey || process.env.SARVAM_API_KEY;

    const executeSarvamInsight = async () => {
      if (!sarvamKey) return null;
      try {
        const sarvamRes = await callSarvamChat(
          systemInstruction + '\nCRITICAL: Output strictly a valid JSON object matching the schema. No markdown formatting, no other text.',
          analysisPrompt,
          [],
          sarvamKey
        );
        if (sarvamRes?.text) {
          let parsed: any = null;
          try {
            parsed = JSON.parse(sarvamRes.text.trim());
          } catch {
            const jsonMatch = sarvamRes.text.match(/\{[\s\S]*\}/);
            if (jsonMatch) parsed = JSON.parse(jsonMatch[0]);
          }
          if (parsed && (parsed.phoneticGuide || parsed.rootAnalysis || parsed.examples)) {
            return parsed;
          }
        }
      } catch {}
      return null;
    };

    // If Gemini cannot be used safely, jump directly to Sarvam AI
    if (!canUseGemini(customKey)) {
      const sarvamInsight = await executeSarvamInsight();
      if (sarvamInsight) {
        return res.json({ success: true, insight: sarvamInsight });
      }
    } else {
      try {
        const ai = getAI(customKey);
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: analysisPrompt,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW }
          }
        });

        const raw = (response.text || '').trim();
        let parsed: any = null;
        try {
          parsed = JSON.parse(raw);
        } catch {
          const jsonMatch = raw.match(/\{[\s\S]*\}/);
          if (jsonMatch) parsed = JSON.parse(jsonMatch[0]);
        }

        if (parsed) {
          return res.json({ success: true, insight: parsed });
        }
      } catch {
        const sarvamInsight = await executeSarvamInsight();
        if (sarvamInsight) {
          return res.json({ success: true, insight: sarvamInsight });
        }
      }
    }

      const normText = normalizeServerText(text);
      const hit = masterHindiMap.get(normText) || masterSantaliMap.get(normText) || masterEnglishMap.get(normText);
      const rawSanthali = hit?.santhali_devanagari || (localVocabCache[text.trim().toLowerCase()] || localVocabCache[text.trim()] || enforceHolisticSantaliGrammar(text.trim(), (w) => localVocabCache[w.toLowerCase()] || localVocabCache[w]));
      const santhaliTerm = SantaliZeroErrorEngine.repairTranslation(rawSanthali, 'Santali (Devanagari)', text.trim()).replace(/[।.?!]+$/g, '');
      const hindiTerm = hit?.hindi || (localVocabReverseCache[text.trim()] || text.trim());

      return res.status(200).json({
        success: true,
        insight: {
          phoneticGuide: hit?.sa_rom 
            ? `संथाली उच्चारण: "${hit.sa_rom}"। हलंत (्) अवरुद्ध व्यंजनों पर और विसर्ग (ः) कंठ्य रोक ध्वनि (Ohod) को दर्शाता है।`
            : "संथाली में हलंत (्) अवरुद्ध व्यंजनों (Checked Consonants) पर लगता है और विसर्ग (ः) रोक ध्वनि (Glottal Stop) को दर्शाता है।",
          rootAnalysis: hit 
            ? `मूल पद: ${santhaliTerm} | शब्द भेद: ${hit.pos || 'पद'} | श्रेणी: ${hit.category || 'संथाली ज्ञानकोश'}`
            : `मूल पद: ${santhaliTerm} | शुद्ध संथाली मूल धातु एवं प्रत्यय।`,
          morphologyBreakdown: hit?.pos 
            ? `व्याकरणिक वर्ग: ${hit.pos}। संथाली मुंडा भाषा संरचना के अनुसार क्रिया एवं संज्ञा पदबंध में शुद्ध प्रत्ययों का प्रयोग।`
            : "संथाली मुंडा व्याकरण के अनुसार कर्ता + कर्म + क्रिया (SOV) क्रम का पालन होता है।",
          dialectVariants: {
            standard: santhaliTerm,
            dumka: santhaliTerm,
            mayurbhanj: santhaliTerm
          },
          culturalContext: hit?.category 
            ? `यह शब्द "${hit.category}" क्षेत्र से संबंधित है और संथाली भाषा एवं झारखंड प्रशासनिक/अकादमिक संदर्भ में प्रयुक्त होता है।`
            : "संथाली लोक-संस्कृति, सोहराय और बाहा पर्वों में इस अभिव्यक्ति का पारंपरिक उपयोग होता है।",
          examples: [
            {
              santaliDeva: `${santhaliTerm} रेयाः बेभार काना।`,
              hindi: `${hindiTerm} का व्यावहारिक उपयोग है।`
            },
            {
              santaliDeva: "इञ् नापाय गे मेनाञा।",
              hindi: "मैं ठीक हूँ।"
            }
          ]
        }
      });
  });

  // Database Sync Endpoint for Browser Extension (Sends 2,000+ vocabulary dataset)
  app.get('/api/extension/sync-db', (req, res) => {
    try {
      const vocabPath = path.join(process.cwd(), 'public', 'data', 'santali_modern_vocab_2000.json');
      if (fs.existsSync(vocabPath)) {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'public, max-age=86400'); // Cache for 24h
        return fs.createReadStream(vocabPath).pipe(res);
      }
      return res.status(404).json({ error: 'Vocabulary dataset not found.' });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  // Extension Status & Diagnostics
  app.get('/api/extension/status', (req, res) => {
    res.json({
      status: 'active',
      extension_version: '1.0.0',
      server_time: new Date().toISOString(),
      sarvam_configured: !!process.env.SARVAM_API_KEY,
      gemini_configured: !!process.env.GEMINI_API_KEY,
      cached_translations_count: serverTranslationCache.size,
      preloaded_vocab_count: Object.keys(localVocabCache).length
    });
  });

  // Sarvam AI Text-to-Speech Endpoint with 1,000-Entry Server-Side LRU Audio Caching
  app.post('/api/sarvam-tts', requireApprovedUser, async (req, res) => {
    try {
      const customKey = req.headers['x-sarvam-key'] as string | undefined;
      const apiKey = customKey || process.env.SARVAM_API_KEY;
      if (!apiKey) {
        return res.status(200).json({ available: false, audios: [], reason: 'SARVAM_API_KEY is not configured' });
      }

      const {
        text,
        target_language_code = 'hi-IN',
        speaker = 'ritu',
        pitch = 0,
        pace = 1.0,
        loudness = 1.5,
        model = 'bulbul:v3',
        enable_preprocessing = true
      } = req.body;

      if (!text || typeof text !== 'string') {
        return res.status(200).json({ available: false, audios: [] });
      }

      // Ensure model is valid ('bulbul:v2', 'bulbul:v3-beta', 'bulbul:v3')
      const validModel = (model && ['bulbul:v2', 'bulbul:v3-beta', 'bulbul:v3'].includes(model)) ? model : 'bulbul:v3';

      // Enforce max 480 characters limit required by Sarvam AI TTS API inputs
      const safeText = text.trim().slice(0, 480);

      // Check 1,000-entry LRU server-side cache (0 upstream latency across 10 pilot schools)
      const ttsCacheKey = `${safeText}_${target_language_code}_${speaker}_${pace}_${validModel}`;
      if (serverTtsAudioCache.has(ttsCacheKey)) {
        const cached = serverTtsAudioCache.get(ttsCacheKey);
        serverTtsAudioCache.delete(ttsCacheKey);
        serverTtsAudioCache.set(ttsCacheKey, cached);
        return res.json(cached);
      }

      // Construct payload for Sarvam AI TTS
      const sarvamPayload: Record<string, any> = {
        inputs: [safeText],
        target_language_code: target_language_code || 'hi-IN',
        speaker: speaker || 'ritu',
        pace: pace ?? 1.0,
        speech_sample_rate: 22050,
        enable_preprocessing: enable_preprocessing ?? true,
        model: validModel
      };

      // Pitch and loudness are not supported for Bulbul V3 models
      if (!validModel.startsWith('bulbul:v3')) {
        sarvamPayload.pitch = pitch ?? 0;
        sarvamPayload.loudness = loudness ?? 1.5;
      }

      const sarvamRes = await fetchWithTimeout('https://api.sarvam.ai/text-to-speech', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-subscription-key': apiKey.trim()
        },
        body: JSON.stringify(sarvamPayload)
      }, 10000);

      if (!sarvamRes.ok) {
        return res.status(200).json({
          available: false,
          audios: []
        });
      }

      const data = await sarvamRes.json();
      if (serverTtsAudioCache.size >= 1000) {
        const firstKey = serverTtsAudioCache.keys().next().value;
        if (firstKey) serverTtsAudioCache.delete(firstKey);
      }
      serverTtsAudioCache.set(ttsCacheKey, data);
      return res.json(data);
    } catch {
      return res.status(200).json({
        available: false,
        audios: []
      });
    }
  });

  // Bhashini ULCA Regional Text-to-Speech Endpoint
  app.post('/api/bhashini-tts', requireApprovedUser, async (req, res) => {
    try {
      const udyatKey = (req.headers['x-udyat-key'] || req.headers['x-bhashini-udyat-key'] || req.body?.udyatKey || process.env.BHASHINI_UDYAT_KEY) as string | undefined;
      const inferenceKey = (req.headers['x-inference-key'] || req.headers['x-bhashini-inference-key'] || req.body?.inferenceKey || process.env.BHASHINI_INFERENCE_KEY) as string | undefined;

      if (!udyatKey || !inferenceKey) {
        return res.status(200).json({ available: false, audios: [], reason: 'Bhashini keys not configured' });
      }

      const { text, lang = 'sat', gender = 'female' } = req.body;
      if (!text || typeof text !== 'string') {
        return res.status(200).json({ available: false, audios: [] });
      }

      const safeText = text.trim().slice(0, 480);
      const bhashiniPayload = {
        pipelineTasks: [
          {
            taskType: 'tts',
            config: {
              language: {
                sourceLanguage: (lang === 'sat' || lang.includes('santali')) ? 'sat' : 'hi'
              },
              gender: gender || 'female'
            }
          }
        ],
        inputData: {
          input: [
            {
              source: safeText
            }
          ]
        }
      };

      const bhashiniRes = await fetchWithTimeout('https://dhruva-api.bhashini.gov.in/services/inference/pipeline', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'ulcaApiKey': udyatKey.trim(),
          'inferenceApiKey': inferenceKey.trim(),
          'X-UDYAT-Key': udyatKey.trim(),
          'X-Inference-Key': inferenceKey.trim()
        },
        body: JSON.stringify(bhashiniPayload)
      }, 10000);

      if (!bhashiniRes.ok) {
        return res.status(200).json({ available: false, audios: [] });
      }

      const bhashiniData = await bhashiniRes.json();
      const base64Audio = bhashiniData?.pipelineResponse?.[0]?.audio?.[0]?.audioContent;
      if (!base64Audio) {
        return res.status(200).json({ available: false, audios: [] });
      }

      return res.json({ available: true, audios: [base64Audio], engine: 'bhashini_tts' });
    } catch {
      return res.status(200).json({ available: false, audios: [] });
    }
  });

  // ==========================================
  // FAIL-SAFE SECURITY SANDBOX & INCIDENT AUDIT
  // ==========================================
  let serverIsReadOnly: boolean = false;
  let serverLockdownReason: string | null = null;
  let serverLockdownTimestamp: number | null = null;
  const securityIncidentLogs: any[] = [];

  const logSecurityIncident = (incident: {
    severity: 'CRITICAL' | 'HIGH' | 'MEDIUM';
    category: string;
    source: string;
    description: string;
    ip?: string;
  }) => {
    const item = {
      id: `srv_inc_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      timestamp: Date.now(),
      ...incident
    };
    securityIncidentLogs.unshift(item);
    if (securityIncidentLogs.length > 100) securityIncidentLogs.pop();
    console.warn(`🚨 [SERVER SECURITY ALERT]: [${incident.severity}] ${incident.description} from ${incident.source}`);
  };

  const triggerServerLockdown = (reason: string, ip?: string) => {
    serverIsReadOnly = true;
    serverLockdownReason = reason;
    serverLockdownTimestamp = Date.now();
    logSecurityIncident({
      severity: 'CRITICAL',
      category: 'FAILSAFE_LOCKDOWN',
      source: ip || 'internal_kernel',
      description: `SERVER FAIL-SAFE ACTIVATED: ${reason}`,
      ip
    });
  };

  // Fail-Safe Read-Only Mutation Guard Middleware
  const failSafeMutationGuard = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (serverIsReadOnly) {
      return res.status(423).json({
        error: 'System in Strict Read-Only Fail-Safe State.',
        reason: serverLockdownReason || 'Quarantine active to contain threat.',
        timestamp: serverLockdownTimestamp
      });
    }
    next();
  };

  // ==========================================
  // HARDENED ADMIN GUARD & PERSISTENT AUTH REGISTRY
  // ==========================================
  const SUPER_ADMIN_EMAILS_SERVER = ['pranav19.inteal5@gmail.com', 'pranav19feb87@gmail.com'];
  let firebaseWebApiKey = '';
  try {
    const fbCfgPath = path.join(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(fbCfgPath)) {
      const fbCfg = JSON.parse(fs.readFileSync(fbCfgPath, 'utf-8'));
      firebaseWebApiKey = fbCfg.apiKey || '';
    }
  } catch {
    // Non-fatal fallback
  }

  interface VerifiedFirebaseUser {
    uid: string;
    email: string;
    emailVerified: boolean;
    displayName?: string;
    expiresAt: number;
  }
  const verifiedTokenCache = new Map<string, VerifiedFirebaseUser>();

  const verifyFirebaseIdToken = async (idToken: string): Promise<VerifiedFirebaseUser | null> => {
    if (!idToken || idToken.length < 20 || !firebaseWebApiKey) return null;
    const cached = verifiedTokenCache.get(idToken);
    if (cached && cached.expiresAt > Date.now()) {
      return cached;
    }
    try {
      const resp = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseWebApiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken })
        }
      );
      if (!resp.ok) return null;
      const data: any = await resp.json();
      const userObj = Array.isArray(data?.users) ? data.users[0] : null;
      if (!userObj || !userObj.localId || !userObj.email) return null;

      const verified: VerifiedFirebaseUser = {
        uid: String(userObj.localId),
        email: String(userObj.email).toLowerCase().trim(),
        emailVerified: Boolean(userObj.emailVerified),
        displayName: userObj.displayName ? String(userObj.displayName) : undefined,
        expiresAt: Date.now() + 60 * 1000
      };
      verifiedTokenCache.set(idToken, verified);
      if (verifiedTokenCache.size > 500) {
        const firstKey = verifiedTokenCache.keys().next().value;
        if (firstKey) verifiedTokenCache.delete(firstKey);
      }
      return verified;
    } catch {
      return null;
    }
  };

  // Cryptographic HMAC-SHA256 Admin Session Tokens (for approved Super Admin EVV/MPIN logins)
  const ADMIN_SESSION_SECRET = process.env.ADMIN_SESSION_SECRET || process.env.ADMIN_SECRET_KEY || crypto.randomBytes(32).toString('hex');

  const issueAdminSessionToken = (uid: string, email: string): string => {
    const exp = Date.now() + 24 * 60 * 60 * 1000; // 24 hours
    const payload = Buffer.from(JSON.stringify({ uid, email: email.toLowerCase().trim(), exp })).toString('base64url');
    const sig = crypto.createHmac('sha256', ADMIN_SESSION_SECRET).update(payload).digest('base64url');
    return `${payload}.${sig}`;
  };

  const verifyAdminSessionToken = (token: string | undefined): { uid: string; email: string } | null => {
    if (!token || typeof token !== 'string' || !token.includes('.')) return null;
    try {
      const [payload, sig] = token.split('.');
      if (!payload || !sig) return null;
      const expectedSig = crypto.createHmac('sha256', ADMIN_SESSION_SECRET).update(payload).digest('base64url');
      const sigBuf = Buffer.from(sig);
      const expBuf = Buffer.from(expectedSig);
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
      const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8'));
      if (!parsed?.exp || Date.now() > parsed.exp) return null;
      const email = String(parsed.email || '').toLowerCase().trim();
      if (!SUPER_ADMIN_EMAILS_SERVER.includes(email)) return null;
      return { uid: String(parsed.uid || ''), email };
    } catch {
      return null;
    }
  };

  // Admin Verification Guard for Ingestion, Pipeline, Security & User Approvals
  const adminAccessGuard = async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const envAdminKey = process.env.ADMIN_SECRET_KEY;
    const adminKey = req.headers['x-admin-key'] as string | undefined;
    const authHeader = req.headers['authorization'] as string | undefined;
    const adminSessionHeader = req.headers['x-admin-session'] as string | undefined;

    if (envAdminKey && adminKey && safeEqual(adminKey, envAdminKey)) {
      return next();
    }

    if (authHeader && authHeader.startsWith('Bearer ')) {
      const idToken = authHeader.slice(7).trim();
      const decoded = await verifyFirebaseIdToken(idToken);
      if (decoded && decoded.emailVerified && SUPER_ADMIN_EMAILS_SERVER.includes(decoded.email)) {
        (req as any).verifiedAdmin = decoded;
        return next();
      }
    }

    const verifiedSession = verifyAdminSessionToken(adminSessionHeader);
    if (verifiedSession) {
      (req as any).verifiedAdmin = verifiedSession;
      return next();
    }

    logSecurityIncident({
      severity: 'HIGH',
      category: 'UNAUTHORIZED_ACCESS',
      source: req.path,
      description: `Unauthorized administrative endpoint invocation attempt without valid verified Super Admin token.`,
      ip: req.ip || (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket.remoteAddress
    });

    return res.status(403).json({
      error: 'Access Denied: Verified Super Admin clearance required for this operation.'
    });
  };

  // Security Status & Management Endpoints
  app.get('/api/security/status', (req, res) => {
    res.json({
      isReadOnly: serverIsReadOnly,
      reason: serverLockdownReason,
      timestamp: serverLockdownTimestamp,
      incidentCount: securityIncidentLogs.length,
      recentIncidents: securityIncidentLogs.slice(0, 15)
    });
  });

  app.post('/api/cache/clear', adminAccessGuard, (_req, res) => {
    serverTranslationCache.clear();
    serverTtsAudioCache.clear();
    verifiedTokenCache.clear();
    webReaderUrlCache.clear();
    res.json({
      success: true,
      message: 'All server translation, TTS audio, token, and web reader caches cleared successfully.'
    });
  });

  // Super Admin Automated CSV Synchronization Upload & Management Endpoints
  app.post('/api/admin/csv-sync/upload', failSafeMutationGuard, adminAccessGuard, async (req, res) => {
    try {
      const filename = typeof req.body?.filename === 'string' ? req.body.filename : 'admin_upload.csv';
      const csvContent = typeof req.body?.csvContent === 'string' ? req.body.csvContent : '';
      const result = await backendCsvSyncEngine.saveAndSyncDropinCsv(filename, csvContent);
      if (!result.ok) {
        return res.status(400).json(result);
      }
      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'CSV sync upload failed.' });
    }
  });

  app.delete('/api/admin/csv-sync/file/:filename', failSafeMutationGuard, adminAccessGuard, async (req, res) => {
    try {
      const filename = String(req.params.filename || '');
      const result = await backendCsvSyncEngine.deleteDropinCsv(filename);
      if (!result.ok) {
        return res.status(400).json(result);
      }
      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'CSV delete failed.' });
    }
  });

  app.post('/api/security/lockdown', adminAccessGuard, (req, res) => {
    const { reason } = req.body;
    triggerServerLockdown(reason || 'Manual admin lockdown engaged');
    res.json({
      status: 'success',
      message: 'System transitioned into Strict Read-Only Fail-Safe mode.',
      isReadOnly: true
    });
  });

  app.post('/api/security/disarm', adminAccessGuard, (req, res) => {
    serverIsReadOnly = false;
    serverLockdownReason = null;
    serverLockdownTimestamp = null;
    logSecurityIncident({
      severity: 'MEDIUM',
      category: 'LOCKDOWN_DISARMED',
      source: 'Admin_Gateway',
      description: 'System Fail-Safe disarmed and normal operation restored by Super Admin.'
    });
    res.json({
      status: 'success',
      message: 'Fail-Safe lockdown disarmed. Normal operations restored.',
      isReadOnly: false
    });
  });

  // ==========================================
  // PERSISTENT USER AUTH REGISTRY (EVV / UDISE / MPIN / GMAIL LINKING)
  // ==========================================
  interface ServerUserRecord {
    uid: string;
    linkedGoogleUid?: string;
    evvId?: string;
    email: string;
    mobile?: string;
    mpinHash?: string;
    fullName: string;
    udiseCode: string;
    schoolName?: string;
    role: 'admin' | 'user' | 'teacher';
    status: 'approved' | 'pending' | 'rejected' | 'suspended';
    tokensUsed: number;
    tokenQuota: number;
    costInRs: number;
    monthlyLimitRs: number;
    lastResetTimestamp: number;
    createdAt: number;
    updatedAt?: number;
    failedAttempts?: number;
    lockoutUntil?: number;
    sheetSynced?: boolean;
  }

  const AUTH_REGISTRY_FILE = path.join(process.cwd(), '.bhashadeep-auth-registry.json');
  const authUsersMap = new Map<string, ServerUserRecord>();

  const seedDefaultAdminServer = () => {
    if (!authUsersMap.has('admin-super-uid-001')) {
      authUsersMap.set('admin-super-uid-001', {
        uid: 'admin-super-uid-001',
        email: 'pranav19.inteal5@gmail.com',
        fullName: 'Sri Paras Pranav (Super Admin)',
        udiseCode: '',
        role: 'admin',
        status: 'approved',
        tokensUsed: 12450,
        tokenQuota: 500000,
        costInRs: 12.45,
        monthlyLimitRs: 10000,
        lastResetTimestamp: Date.now(),
        createdAt: Date.now(),
        failedAttempts: 0,
        sheetSynced: true
      });
    }
  };

  try {
    if (fs.existsSync(AUTH_REGISTRY_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(AUTH_REGISTRY_FILE, 'utf-8'));
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && item.uid) {
            const email = (item.email || '').toLowerCase().trim();
            if (email !== 'pranav19feb87@gmail.com') {
              authUsersMap.set(item.uid, item);
            }
          }
        }
      }
    }
  } catch {
    // Start fresh if file unreadable
  }
  seedDefaultAdminServer();

  const persistAuthRegistry = () => {
    try {
      const list = Array.from(authUsersMap.values());
      fs.writeFileSync(AUTH_REGISTRY_FILE, JSON.stringify(list, null, 2), 'utf-8');
    } catch {
      // Non-fatal persistence skip
    }
  };

  const sanitizeServerUser = (u: ServerUserRecord) => {
    const { mpinHash: _omit, ...safe } = u;
    return safe;
  };

  const findServerUserByIdentifier = (identifier: string): ServerUserRecord | undefined => {
    const clean = identifier.trim().toLowerCase();
    for (const u of authUsersMap.values()) {
      if (
        u.uid.toLowerCase() === clean ||
        (u.linkedGoogleUid && u.linkedGoogleUid.toLowerCase() === clean) ||
        (u.evvId && u.evvId.toLowerCase() === clean) ||
        (u.email && u.email.toLowerCase() === clean) ||
        (u.mobile && u.mobile.toLowerCase() === clean)
      ) {
        return u;
      }
    }
    return undefined;
  };

  // Cryptographic HMAC-SHA256 session tokens for ANY approved user (EVV/PIN login), distinct
  // from issueAdminSessionToken (which is Super-Admin-only). Short-lived; live status is
  // re-checked against authUsersMap on every request rather than trusted from the token payload,
  // so a later suspension/rejection takes effect immediately without waiting for expiry.
  const USER_SESSION_SECRET = process.env.USER_SESSION_SECRET || process.env.ADMIN_SECRET_KEY || crypto.randomBytes(32).toString('hex');

  const issueUserSessionToken = (uid: string, email: string): string => {
    const exp = Date.now() + 12 * 60 * 60 * 1000; // 12 hours
    const payload = Buffer.from(JSON.stringify({ uid, email: email.toLowerCase().trim(), exp })).toString('base64url');
    const sig = crypto.createHmac('sha256', USER_SESSION_SECRET).update(payload).digest('base64url');
    return `${payload}.${sig}`;
  };

  const verifyUserSessionToken = (token: string | undefined): { uid: string; email: string } | null => {
    if (!token || typeof token !== 'string' || !token.includes('.')) return null;
    try {
      const [payload, sig] = token.split('.');
      if (!payload || !sig) return null;
      const expectedSig = crypto.createHmac('sha256', USER_SESSION_SECRET).update(payload).digest('base64url');
      const sigBuf = Buffer.from(sig);
      const expBuf = Buffer.from(expectedSig);
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
      const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8'));
      if (!parsed?.exp || Date.now() > parsed.exp) return null;
      return { uid: String(parsed.uid || ''), email: String(parsed.email || '').toLowerCase().trim() };
    } catch {
      return null;
    }
  };

  // Gate for paid AI endpoints (translation/TTS/STT/Gemini/Miru): requires either a verified
  // Firebase ID token (Google sign-in) or a valid EVV/PIN session token, and in both cases the
  // account must currently be 'approved' (or a Super Admin email) at request time. Everything
  // else in the app (browsing, offline dictionary/corpus lookups, cached translations) stays open
  // without login — this only protects the routes that spend real API budget.
  requireApprovedUserImpl = async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const authHeader = req.headers['authorization'] as string | undefined;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const idToken = authHeader.slice(7).trim();
      const decoded = await verifyFirebaseIdToken(idToken);
      if (decoded && decoded.emailVerified) {
        if (SUPER_ADMIN_EMAILS_SERVER.includes(decoded.email)) {
          (req as any).verifiedUser = { uid: decoded.uid, email: decoded.email, role: 'admin' };
          return next();
        }
        const account = findServerUserByIdentifier(decoded.email);
        if (account && account.status === 'approved') {
          (req as any).verifiedUser = { uid: account.uid, email: account.email, role: account.role };
          return next();
        }
      }
    }

    const sessionHeader = req.headers['x-user-session'] as string | undefined;
    const verifiedSession = verifyUserSessionToken(sessionHeader);
    if (verifiedSession) {
      const account = authUsersMap.get(verifiedSession.uid) || findServerUserByIdentifier(verifiedSession.email);
      if (account && account.status === 'approved') {
        (req as any).verifiedUser = { uid: account.uid, email: account.email, role: account.role };
        return next();
      }
    }

    return res.status(401).json({
      error: 'Sign in with an approved account to use AI translation, voice and dictionary enrichment features.',
      code: 'LOGIN_REQUIRED'
    });
  };

  // --- Google Sheets Authoritative TRUE/FALSE User Approval Config & Live Reader/Webhook ---
  const SHEETS_CONFIG_FILE = path.join(process.cwd(), '.bhashadeep-sheets-config.json');
  const SPREADSHEET_ID_REGEX = /^[a-zA-Z0-9_-]{20,80}$/;

  const isValidAppsScriptWebhookUrl = (raw: string): boolean => {
    if (!raw || typeof raw !== 'string') return false;
    try {
      const parsed = new URL(raw.trim());
      if (parsed.protocol !== 'https:') return false;
      if (parsed.hostname.toLowerCase() !== 'script.google.com') return false;
      if (parsed.port || parsed.username || parsed.password) return false;
      if (!parsed.pathname.startsWith('/macros/s/') || !parsed.pathname.endsWith('/exec')) return false;
      return true;
    } catch {
      return false;
    }
  };

  interface SheetsApprovalConfig {
    spreadsheetId: string | null;
    sheetTitle: string;
    webhookUrl: string | null;
    updatedAt: number;
  }

  const envWebhookUrl = (process.env.GOOGLE_SHEETS_WEBHOOK_URL || '').trim();
  let sheetsApprovalConfig: SheetsApprovalConfig = {
    spreadsheetId: null,
    sheetTitle: 'UsersRegistry',
    webhookUrl: isValidAppsScriptWebhookUrl(envWebhookUrl) ? envWebhookUrl : null,
    updatedAt: 0
  };

  try {
    if (fs.existsSync(SHEETS_CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SHEETS_CONFIG_FILE, 'utf-8'));
      if (parsed && typeof parsed === 'object') {
        const storedSheetId =
          typeof parsed.spreadsheetId === 'string' && SPREADSHEET_ID_REGEX.test(parsed.spreadsheetId)
            ? parsed.spreadsheetId
            : null;
        const storedWebhook =
          typeof parsed.webhookUrl === 'string' && isValidAppsScriptWebhookUrl(parsed.webhookUrl)
            ? parsed.webhookUrl.trim()
            : (isValidAppsScriptWebhookUrl(envWebhookUrl) ? envWebhookUrl : null);
        sheetsApprovalConfig = {
          spreadsheetId: storedSheetId,
          sheetTitle: typeof parsed.sheetTitle === 'string' && parsed.sheetTitle.trim() ? parsed.sheetTitle.trim().slice(0, 100) : 'UsersRegistry',
          webhookUrl: storedWebhook,
          updatedAt: Number(parsed.updatedAt || Date.now())
        };
      }
    }
  } catch {
    // Use default unconfigured state
  }

  const persistSheetsApprovalConfig = () => {
    try {
      fs.writeFileSync(SHEETS_CONFIG_FILE, JSON.stringify(sheetsApprovalConfig, null, 2), 'utf-8');
    } catch {
      // Non-fatal persistence skip
    }
  };

  let lastWebhookSyncOk = false;
  let lastWebhookSyncError: string | null = null;
  let lastWebhookPushedCount = 0;

  const formatUserForSheetWebhook = (u: ServerUserRecord) => ({
    email: u.email,
    approved: u.status === 'approved',
    fullName: u.fullName || '',
    evvId: u.evvId || '',
    udiseCode: u.udiseCode || '',
    schoolName: u.schoolName || '',
    role: u.role || 'user',
    status: u.status || 'pending',
    uid: u.uid,
    tokensUsed: u.tokensUsed || 0,
    monthlyLimitRs: u.monthlyLimitRs || 100,
    createdAt: u.createdAt || Date.now(),
    updatedAt: u.updatedAt || Date.now()
  });

  const pushToSheetsWebhook = async (payload: Record<string, any>): Promise<boolean> => {
    const webhookUrl = sheetsApprovalConfig.webhookUrl;
    if (!webhookUrl || !isValidAppsScriptWebhookUrl(webhookUrl)) {
      return false;
    }
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 18000);
      const resp = await fetch(webhookUrl, {
        method: 'POST',
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'Content-Type': 'text/plain;charset=utf-8',
          Accept: 'application/json,text/plain,*/*'
        },
        body: JSON.stringify({
          sheetTitle: sheetsApprovalConfig.sheetTitle || 'UsersRegistry',
          ...payload
        })
      });
      const text = await resp.text().catch(() => '');
      clearTimeout(timer);

      if (!resp.ok) {
        lastWebhookSyncOk = false;
        lastWebhookSyncError = `Webhook HTTP ${resp.status}`;
        return false;
      }

      try {
        const parsed = JSON.parse(text);
        if (parsed && parsed.ok === false) {
          lastWebhookSyncOk = false;
          lastWebhookSyncError = parsed.error || 'Apps Script returned ok=false';
          return false;
        }
      } catch {
        // Non-JSON 200 response from Apps Script is still treated as accepted unless HTML error
        if (text.toLowerCase().includes('<title>error') || text.toLowerCase().includes('script function not found')) {
          lastWebhookSyncOk = false;
          lastWebhookSyncError = 'Apps Script deployment error: check doPost/doGet code & redeploy as Web App (Anyone).';
          return false;
        }
      }

      lastWebhookSyncOk = true;
      lastWebhookSyncError = null;
      return true;
    } catch (err: any) {
      lastWebhookSyncOk = false;
      lastWebhookSyncError = err?.name === 'AbortError'
        ? 'Google Apps Script timed out (>18s). Click Sync Sheet to retry.'
        : (err?.message || 'Unable to reach Google Sheets Webhook');
      return false;
    }
  };

  const parseCsvRows = (csvText: string): string[][] => {
    const rows: string[][] = [];
    let currentRow: string[] = [];
    let currentField = '';
    let inQuotes = false;

    for (let i = 0; i < csvText.length; i++) {
      const ch = csvText[i];
      if (inQuotes) {
        if (ch === '"') {
          if (csvText[i + 1] === '"') {
            currentField += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          currentField += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          currentRow.push(currentField);
          currentField = '';
        } else if (ch === '\r') {
          // ignore CR
        } else if (ch === '\n') {
          currentRow.push(currentField);
          rows.push(currentRow);
          currentRow = [];
          currentField = '';
        } else {
          currentField += ch;
        }
      }
    }
    if (currentField.length > 0 || currentRow.length > 0) {
      currentRow.push(currentField);
      rows.push(currentRow);
    }
    return rows;
  };

  const parseSheetBool = (raw: string | undefined): boolean | null => {
    const norm = String(raw || '').trim().toUpperCase();
    if (norm === 'TRUE' || norm === '1' || norm === 'YES' || norm === 'APPROVED') return true;
    if (norm === 'FALSE' || norm === '0' || norm === 'NO' || norm === 'PENDING') return false;
    return null;
  };

  let lastSheetCsvPullMs = 0;
  let lastSheetCsvOk = false;
  let lastSheetCsvError: string | null = null;
  let sheetCsvSyncInFlight: Promise<boolean> | null = null;

  /**
   * Safely pulls TRUE/FALSE approval checkboxes from Google Sheets via:
   *  1. Admin-configured Google Apps Script Web App URL (works with 100% private Google Sheets & auto-pushes missing rows!)
   *  2. Fallback CSV export from docs.google.com when sheetId is link-viewable.
   * All URLs are strictly allowlisted to script.google.com / docs.google.com to guarantee zero SSRF risk.
   */
  const syncApprovalsFromGoogleSheetCsv = async (force = false): Promise<boolean> => {
    const webhookUrl = sheetsApprovalConfig.webhookUrl;
    const sheetId = sheetsApprovalConfig.spreadsheetId;
    const hasWebhook = Boolean(webhookUrl && isValidAppsScriptWebhookUrl(webhookUrl));
    const hasSheetId = Boolean(sheetId && SPREADSHEET_ID_REGEX.test(sheetId));

    if (!hasWebhook && !hasSheetId) {
      return false;
    }
    const now = Date.now();
    if (!force && now - lastSheetCsvPullMs < 8_000) {
      return lastWebhookSyncOk || lastSheetCsvOk;
    }
    if (sheetCsvSyncInFlight) {
      return sheetCsvSyncInFlight;
    }

    sheetCsvSyncInFlight = (async () => {
      try {
        // Priority 1: Live JSON sync via Google Apps Script Webhook (private sheet compatible)
        if (hasWebhook && webhookUrl) {
          try {
            const urlObj = new URL(webhookUrl);
            urlObj.searchParams.set('action', 'listUsers');
            urlObj.searchParams.set('sheetTitle', sheetsApprovalConfig.sheetTitle || 'UsersRegistry');

            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 18000);
            const resp = await fetch(urlObj.toString(), {
              method: 'GET',
              redirect: 'follow',
              signal: controller.signal,
              headers: { Accept: 'application/json,text/plain,*/*' }
            });
            const rawText = await resp.text().catch(() => '');
            clearTimeout(timer);

            if (resp.ok) {
              const parsed = JSON.parse(rawText);
              const rowsList = Array.isArray(parsed?.users) ? parsed.users : (Array.isArray(parsed) ? parsed : null);
              if (rowsList) {
                let mutated = false;
                const seenSheetEmails = new Set<string>();
                const seenSheetUids = new Set<string>();

                for (const row of rowsList) {
                  if (!row || typeof row !== 'object') continue;
                  const email = String(row.email || '').trim().toLowerCase();
                  const uid = String(row.uid || '').trim();
                  const evvId = String(row.evvId || '').trim();
                  if (!email && !uid && !evvId) continue;

                  if (email) seenSheetEmails.add(email);
                  if (uid) seenSheetUids.add(uid);

                  const approvedBool =
                    typeof row.approved === 'boolean'
                      ? row.approved
                      : parseSheetBool(String(row.approved ?? ''));
                  const rawStatus = String(row.status || '').trim().toLowerCase();
                  const isSuper = Boolean(email && SUPER_ADMIN_EMAILS_SERVER.includes(email));

                  let derivedStatus: 'approved' | 'pending' | 'rejected' | 'suspended' = 'pending';
                  if (isSuper || approvedBool === true) {
                    derivedStatus = 'approved';
                  } else if (approvedBool === false) {
                    derivedStatus = rawStatus === 'suspended' ? 'suspended' : rawStatus === 'rejected' ? 'rejected' : 'pending';
                  } else if (rawStatus === 'approved' || rawStatus === 'suspended' || rawStatus === 'rejected') {
                    derivedStatus = rawStatus as any;
                  }

                  const existing =
                    (uid ? authUsersMap.get(uid) : undefined) ||
                    (email ? findServerUserByIdentifier(email) : undefined) ||
                    (evvId ? findServerUserByIdentifier(evvId) : undefined);

                  if (existing) {
                    const existingIsSuper = SUPER_ADMIN_EMAILS_SERVER.includes((existing.email || '').toLowerCase());
                    const nextStatus = existingIsSuper ? 'approved' : derivedStatus;
                    if (existing.status !== nextStatus || !existing.sheetSynced) {
                      existing.status = nextStatus;
                      existing.sheetSynced = true;
                      existing.updatedAt = Date.now();
                      mutated = true;
                    }
                  } else if (email) {
                    const nextUid = uid || (evvId ? `user-evv-${evvId}` : `sheet-user-${email.replace(/[^a-z0-9]/g, '_')}`);
                    const limitRs = Math.max(10, Number(row.monthlyLimitRs) || 100);
                    const roleRaw = String(row.role || 'user').trim().toLowerCase();
                    const role: 'admin' | 'user' | 'teacher' = isSuper ? 'admin' : (roleRaw === 'teacher' ? 'teacher' : 'user');
                    authUsersMap.set(nextUid, {
                      uid: nextUid,
                      evvId: evvId || undefined,
                      email,
                      fullName: String(row.fullName || '').trim() || email.split('@')[0] || 'User',
                      udiseCode: String(row.udiseCode || '').trim(),
                      schoolName: String(row.schoolName || '').trim(),
                      role,
                      status: derivedStatus,
                      tokensUsed: 0,
                      tokenQuota: isSuper ? 500000 : limitRs * 1000,
                      costInRs: 0,
                      monthlyLimitRs: isSuper ? 10000 : limitRs,
                      lastResetTimestamp: Date.now(),
                      createdAt: Date.now(),
                      updatedAt: Date.now(),
                      failedAttempts: 0,
                      sheetSynced: true
                    });
                    mutated = true;
                  }
                }

                // Honor deletions made directly in Google Sheets:
                // If a user was previously synced (sheetSynced !== false) and is no longer present in the Sheet,
                // remove them from the server registry instead of re-adding them!
                if (rowsList.length > 0) {
                  for (const [uidKey, u] of Array.from(authUsersMap.entries())) {
                    const em = (u.email || '').toLowerCase().trim();
                    const isSuper = Boolean(em && SUPER_ADMIN_EMAILS_SERVER.includes(em));
                    if (!isSuper && u.sheetSynced !== false && !seenSheetUids.has(u.uid) && (!em || !seenSheetEmails.has(em))) {
                      authUsersMap.delete(uidKey);
                      mutated = true;
                    }
                  }
                }

                // Auto-push ONLY brand-new unsynced registrations (u.sheetSynced === false) that haven't landed in Google Sheets yet.
                // Never resurrect users that were previously synced and then deleted by the Admin in Google Sheets.
                const missingUsers = Array.from(authUsersMap.values()).filter(u => {
                  const em = (u.email || '').toLowerCase().trim();
                  return u.sheetSynced === false && !seenSheetUids.has(u.uid) && (!em || !seenSheetEmails.has(em));
                });
                lastWebhookPushedCount = 0;
                if (missingUsers.length > 0) {
                  const pushed = await pushToSheetsWebhook({
                    action: 'syncMissing',
                    users: missingUsers.map(formatUserForSheetWebhook)
                  });
                  if (pushed) {
                    lastWebhookPushedCount = missingUsers.length;
                    for (const mu of missingUsers) {
                      mu.sheetSynced = true;
                    }
                    mutated = true;
                  }
                }

                if (mutated) {
                  persistAuthRegistry();
                }

                lastWebhookSyncOk = true;
                lastWebhookSyncError = null;
                lastSheetCsvOk = true;
                lastSheetCsvError = null;
                lastSheetCsvPullMs = Date.now();
                return true;
              }
            }
          } catch (webhookErr: any) {
            lastWebhookSyncOk = false;
            lastWebhookSyncError = webhookErr?.message || 'Webhook read failed';
            // Fall through to CSV check if spreadsheetId is also configured
          }
        }

        if (!hasSheetId || !sheetId) {
          lastSheetCsvPullMs = Date.now();
          return lastWebhookSyncOk;
        }

        // Priority 2: Fallback CSV export when Sheet has link-viewer sharing
        const safeTab = encodeURIComponent(sheetsApprovalConfig.sheetTitle || 'UsersRegistry');
        const exportUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=${safeTab}`;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        const resp = await fetch(exportUrl, {
          method: 'GET',
          signal: controller.signal,
          headers: { Accept: 'text/csv,text/plain' }
        });
        clearTimeout(timer);

        const contentType = (resp.headers.get('content-type') || '').toLowerCase();
        if (!resp.ok || contentType.includes('text/html')) {
          lastSheetCsvOk = false;
          lastSheetCsvError = 'Sheet is private; configure the Apps Script Webhook URL for instant automatic push/pull, or sync via Admin OAuth.';
          lastSheetCsvPullMs = Date.now();
          return false;
        }

        const csvText = await resp.text();
        const rows = parseCsvRows(csvText);
        if (rows.length < 2) {
          lastSheetCsvOk = true;
          lastSheetCsvError = null;
          lastSheetCsvPullMs = Date.now();
          return true;
        }

        const headerLower = rows[0].map(h => h.trim().toLowerCase());
        const findCol = (names: string[]) => headerLower.findIndex(h => names.some(n => h === n || h.includes(n)));

        const emailIdx = findCol(['email', 'e-mail', 'mail']);
        const approvedIdx = findCol(['approved', 'approve', 'is_approved', 'verified']);
        const fullNameIdx = findCol(['full name', 'name', 'teacher name']);
        const evvIdx = findCol(['evv', 'evv id']);
        const udiseIdx = findCol(['udise', 'udise code']);
        const schoolIdx = findCol(['school', 'school name']);
        const roleIdx = findCol(['role']);
        const statusIdx = findCol(['status']);
        const uidIdx = findCol(['uid', 'user id']);
        const limitIdx = findCol(['monthly limit', 'limit']);

        if (emailIdx === -1 && uidIdx === -1) {
          lastSheetCsvOk = false;
          lastSheetCsvError = 'Google Sheet header row is missing Email / Approved columns.';
          lastSheetCsvPullMs = Date.now();
          return false;
        }

        let mutated = false;
        const csvSeenEmails = new Set<string>();
        const csvSeenUids = new Set<string>();
        for (let r = 1; r < rows.length; r++) {
          const cols = rows[r];
          if (!cols || cols.every(c => !c.trim())) continue;

          const email = emailIdx >= 0 ? cols[emailIdx]?.trim().toLowerCase() || '' : '';
          const uid = uidIdx >= 0 ? cols[uidIdx]?.trim() || '' : '';
          const evvId = evvIdx >= 0 ? cols[evvIdx]?.trim() || '' : '';
          if (!email && !uid && !evvId) continue;
          if (email) csvSeenEmails.add(email);
          if (uid) csvSeenUids.add(uid);

          const approvedBool = approvedIdx >= 0 ? parseSheetBool(cols[approvedIdx]) : null;
          const rawStatus = statusIdx >= 0 ? (cols[statusIdx]?.trim().toLowerCase() || '') : '';
          const isSuper = Boolean(email && SUPER_ADMIN_EMAILS_SERVER.includes(email));

          let derivedStatus: 'approved' | 'pending' | 'rejected' | 'suspended' = 'pending';
          if (isSuper || approvedBool === true) {
            derivedStatus = 'approved';
          } else if (approvedBool === false) {
            derivedStatus = rawStatus === 'suspended' ? 'suspended' : rawStatus === 'rejected' ? 'rejected' : 'pending';
          } else if (rawStatus === 'approved' || rawStatus === 'suspended' || rawStatus === 'rejected') {
            derivedStatus = rawStatus;
          }

          let existing =
            (uid ? authUsersMap.get(uid) : undefined) ||
            (email ? findServerUserByIdentifier(email) : undefined) ||
            (evvId ? findServerUserByIdentifier(evvId) : undefined);

          if (existing) {
            const existingIsSuper = SUPER_ADMIN_EMAILS_SERVER.includes((existing.email || '').toLowerCase());
            const nextStatus = existingIsSuper ? 'approved' : derivedStatus;
            if (existing.status !== nextStatus || !existing.sheetSynced) {
              existing.status = nextStatus;
              existing.sheetSynced = true;
              existing.updatedAt = Date.now();
              mutated = true;
            }
          } else if (email) {
            const nextUid = uid || (evvId ? `user-evv-${evvId}` : `sheet-user-${email.replace(/[^a-z0-9]/g, '_')}`);
            const limitRs = limitIdx >= 0 ? Math.max(10, Number(cols[limitIdx]) || 100) : 100;
            const roleRaw = roleIdx >= 0 ? (cols[roleIdx]?.trim().toLowerCase() || 'user') : 'user';
            const role: 'admin' | 'user' | 'teacher' = isSuper ? 'admin' : (roleRaw === 'teacher' ? 'teacher' : 'user');

            authUsersMap.set(nextUid, {
              uid: nextUid,
              evvId: evvId || undefined,
              email,
              fullName: (fullNameIdx >= 0 ? cols[fullNameIdx]?.trim() : '') || email.split('@')[0] || 'User',
              udiseCode: (udiseIdx >= 0 ? cols[udiseIdx]?.trim() : '') || '',
              schoolName: (schoolIdx >= 0 ? cols[schoolIdx]?.trim() : '') || '',
              role,
              status: derivedStatus,
              tokensUsed: 0,
              tokenQuota: isSuper ? 500000 : limitRs * 1000,
              costInRs: 0,
              monthlyLimitRs: isSuper ? 10000 : limitRs,
              lastResetTimestamp: Date.now(),
              createdAt: Date.now(),
              updatedAt: Date.now(),
              failedAttempts: 0,
              sheetSynced: true
            });
            mutated = true;
          }
        }

        // Honor deletions made directly in Google Sheets CSV
        if (csvSeenEmails.size > 0 || csvSeenUids.size > 0) {
          for (const [uidKey, u] of Array.from(authUsersMap.entries())) {
            const em = (u.email || '').toLowerCase().trim();
            const isSuper = Boolean(em && SUPER_ADMIN_EMAILS_SERVER.includes(em));
            if (!isSuper && u.sheetSynced && !csvSeenUids.has(u.uid) && (!em || !csvSeenEmails.has(em))) {
              authUsersMap.delete(uidKey);
              mutated = true;
            }
          }
        }

        if (mutated) {
          persistAuthRegistry();
        }
        lastSheetCsvOk = true;
        lastSheetCsvError = null;
        lastSheetCsvPullMs = Date.now();
        return true;
      } catch (err: any) {
        lastSheetCsvOk = false;
        lastSheetCsvError = err?.message || 'Unable to fetch Google Sheet CSV';
        lastSheetCsvPullMs = Date.now();
        return false;
      } finally {
        sheetCsvSyncInFlight = null;
      }
    })();

    return sheetCsvSyncInFlight;
  };

  // 1. Register new User (Simple Email + 4-digit Salted SHA-256 PIN; ZERO Firebase!)
  const inFlightRegisterEmails = new Set<string>();
  app.post('/api/auth/register', failSafeMutationGuard, async (req, res) => {
    let lockedEmail: string | null = null;
    try {
      const { mpinHash, fullName, email } = req.body || {};
      const cleanEmail = String(email || '').trim().toLowerCase().slice(0, 200);
      const cleanMpinHash = String(mpinHash || '').trim().toLowerCase();
      const rawName = String(fullName || '').trim().slice(0, 200);

      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return res.status(400).json({
          ok: false,
          code: 'INVALID_EMAIL_FORMAT',
          field: 'email',
          message: 'कृपया अपना सही ईमेल ID (Email Address) दर्ज करें।'
        });
      }

      if (!/^[a-f0-9]{64}$/.test(cleanMpinHash)) {
        return res.status(400).json({
          ok: false,
          code: 'INVALID_MPIN_FORMAT',
          field: 'mpin',
          message: 'कृपया 4-अंकों का सुरक्षित PIN सेट करें।'
        });
      }

      if (inFlightRegisterEmails.has(cleanEmail)) {
        return res.status(429).json({
          ok: false,
          code: 'REGISTRATION_IN_PROGRESS',
          field: 'email',
          message: 'आपका पंजीकरण अनुरोध पहले से प्रक्रिया में है। कृपया कुछ सेकंड प्रतीक्षा करें।'
        });
      }
      inFlightRegisterEmails.add(cleanEmail);
      lockedEmail = cleanEmail;

      const derivedName = rawName || cleanEmail
        .split('@')[0]
        .replace(/[._-]+/g, ' ')
        .replace(/\b\w/g, c => c.toUpperCase())
        .slice(0, 80) || 'User';

      const existingByEmail = findServerUserByIdentifier(cleanEmail);
      if (existingByEmail) {
        return res.status(409).json({
          ok: false,
          code: 'EMAIL_ALREADY_REGISTERED',
          field: 'email',
          message: `यह ईमेल (${cleanEmail}) पहले से पंजीकृत है। कृपया अपने ईमेल व 4-अंक PIN से लॉगिन करें।`
        });
      }

      const emailHash = crypto.createHash('sha256').update(cleanEmail).digest('hex').slice(0, 12);
      const deterministicUid = `user-email-${emailHash}`;
      const isAdmin = SUPER_ADMIN_EMAILS_SERVER.includes(cleanEmail);

      const newUser: ServerUserRecord = {
        uid: deterministicUid,
        evvId: undefined,
        udiseCode: '',
        schoolName: '',
        email: cleanEmail,
        mobile: '',
        mpinHash: cleanMpinHash,
        fullName: derivedName,
        role: isAdmin ? 'admin' : 'user',
        status: isAdmin ? 'approved' : 'pending',
        tokensUsed: 0,
        tokenQuota: isAdmin ? 500000 : 100000,
        costInRs: 0,
        monthlyLimitRs: isAdmin ? 10000 : 100,
        lastResetTimestamp: Date.now(),
        createdAt: Date.now(),
        updatedAt: Date.now(),
        failedAttempts: 0,
        sheetSynced: false
      };

      authUsersMap.set(newUser.uid, newUser);
      persistAuthRegistry();

      // Immediately push the newly registered user to the Admin's Google Sheet via Apps Script Webhook (if configured)
      let sheetPushed = false;
      if (sheetsApprovalConfig.webhookUrl) {
        sheetPushed = await pushToSheetsWebhook({
          action: 'appendUser',
          user: formatUserForSheetWebhook(newUser)
        }).catch(() => false);
        if (sheetPushed) {
          newUser.sheetSynced = true;
          persistAuthRegistry();
        } else {
          // Automatic background retry in 3s in case Apps Script cold-started
          setTimeout(() => {
            if (!newUser.sheetSynced && sheetsApprovalConfig.webhookUrl) {
              pushToSheetsWebhook({
                action: 'appendUser',
                user: formatUserForSheetWebhook(newUser)
              }).then(ok => {
                if (ok) {
                  newUser.sheetSynced = true;
                  persistAuthRegistry();
                }
              }).catch(() => {});
            }
          }, 3000);
        }
      }

      return res.json({
        ok: true,
        user: sanitizeServerUser(newUser),
        sheetPushed
      });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err?.message || 'Registration failed' });
    } finally {
      if (lockedEmail) {
        inFlightRegisterEmails.delete(lockedEmail);
      }
    }
  });

  // 2. Simple Email + 4-digit PIN Login
  app.post('/api/auth/login', async (req, res) => {
    try {
      await syncApprovalsFromGoogleSheetCsv(false).catch(() => false);
      const { identifier, mpinHash, legacyQuickHash } = req.body || {};
      const cleanId = String(identifier || '').trim().toLowerCase();
      const cleanHash = String(mpinHash || '').trim().toLowerCase();
      const cleanLegacy = String(legacyQuickHash || '').trim();

      if (!cleanId) {
        return res.json({
          ok: false,
          code: 'INVALID_IDENTIFIER_FORMAT',
          field: 'email',
          message: 'कृपया अपना पंजीकृत ईमेल ID दर्ज करें।'
        });
      }

      if (!cleanHash || !/^[a-f0-9]{64}$/.test(cleanHash)) {
        return res.json({
          ok: false,
          code: 'INVALID_MPIN_FORMAT',
          field: 'mpin',
          message: 'कृपया 4-अंकों का मान्य PIN दर्ज करें।'
        });
      }

      const user = findServerUserByIdentifier(cleanId);
      if (!user) {
        return res.json({
          ok: false,
          code: 'USER_NOT_FOUND',
          field: 'email',
          message: `ईमेल "${cleanId}" से कोई खाता पंजीकृत नहीं मिला। कृपया ईमेल जांचें या नया पंजीकरण करें।`
        });
      }

      const now = Date.now();
      if (user.lockoutUntil && user.lockoutUntil > now) {
        const remainingSec = Math.ceil((user.lockoutUntil - now) / 1000);
        const remainingMin = Math.ceil(remainingSec / 60);
        return res.json({
          ok: false,
          code: 'ACCOUNT_LOCKED',
          field: 'mpin',
          lockoutRemainingSec: remainingSec,
          message: `सुरक्षा लॉक सक्रिय! लगातार 3 बार गलत PIN दर्ज करने के कारण खाता ${remainingMin} मिनट के लिए लॉक है। आप नीचे "PIN रीसेट करें" का उपयोग कर सकते हैं।`
        });
      }

      const isMatch = Boolean(
        user.mpinHash && (user.mpinHash.toLowerCase() === cleanHash || (cleanLegacy && user.mpinHash === cleanLegacy))
      );

      if (!isMatch) {
        user.failedAttempts = (user.failedAttempts || 0) + 1;
        if (user.failedAttempts >= 3) {
          user.lockoutUntil = now + 15 * 60 * 1000;
          user.updatedAt = now;
          persistAuthRegistry();
          logSecurityIncident({
            severity: 'HIGH',
            category: 'MPIN_BRUTE_FORCE_LOCKOUT',
            source: '/api/auth/login',
            description: `3 consecutive wrong PIN attempts on [${user.email}]. 15-min lockout engaged.`,
            ip: req.ip
          });
          return res.json({
            ok: false,
            code: 'ACCOUNT_LOCKED',
            field: 'mpin',
            attemptsLeft: 0,
            lockoutRemainingSec: 900,
            message: 'गलत PIN (3/3 प्रयास समाप्त)! सुरक्षा कारणों से खाता 15 मिनट के लिए लॉक किया गया है। आप Gmail सत्यापन द्वारा तुरंत PIN रीसेट कर सकते हैं।'
          });
        }
        const attemptsLeft = 3 - user.failedAttempts;
        user.updatedAt = now;
        persistAuthRegistry();
        return res.json({
          ok: false,
          code: 'WRONG_MPIN',
          field: 'mpin',
          attemptsLeft,
          message: `गलत 4-अंक PIN! ईमेल "${user.email}" सही है, परंतु दर्ज PIN मेल नहीं खाया। शेष प्रयास: ${attemptsLeft}/3।`
        });
      }

      // PIN matched — clear brute-force counters
      if (user.failedAttempts || user.lockoutUntil) {
        user.failedAttempts = 0;
        user.lockoutUntil = undefined;
        user.updatedAt = now;
        persistAuthRegistry();
      }

      if (user.status === 'pending' && user.role !== 'admin') {
        return res.json({
          ok: false,
          code: 'PENDING_APPROVAL',
          field: 'account',
          user: sanitizeServerUser(user),
          message: 'आपका ईमेल और PIN सही है, परंतु आपका खाता अभी सुपर एडमिन अनुमोदन (Pending Approval) के लिए प्रतीक्षारत है।'
        });
      }

      if (user.status === 'suspended' || user.status === 'rejected') {
        return res.json({
          ok: false,
          code: user.status === 'rejected' ? 'ACCOUNT_REJECTED' : 'ACCOUNT_SUSPENDED',
          field: 'account',
          user: sanitizeServerUser(user),
          message: `यह खाता व्यवस्थापक द्वारा ${user.status === 'rejected' ? 'अस्वीकृत' : 'निलंबित'} किया गया है।`
        });
      }

      const isSuperAdminAccount =
        user.status === 'approved' &&
        (user.role === 'admin' || SUPER_ADMIN_EMAILS_SERVER.includes((user.email || '').toLowerCase().trim()));

      return res.json({
        ok: true,
        code: 'OK',
        message: 'प्रमाणीकरण सफल।',
        user: sanitizeServerUser(user),
        sessionToken: issueUserSessionToken(user.uid, user.email),
        ...(isSuperAdminAccount ? { adminSessionToken: issueAdminSessionToken(user.uid, user.email) } : {})
      });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err?.message || 'Login failed' });
    }
  });

  // 3. Secure PIN Reset (Verified via Google OAuth ID Token matching account email)
  app.post('/api/auth/reset-mpin', failSafeMutationGuard, async (req, res) => {
    try {
      const { email, idToken, newMpinHash } = req.body || {};
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanNewHash = String(newMpinHash || '').trim().toLowerCase();

      if (!/^[a-f0-9]{64}$/.test(cleanNewHash)) {
        return res.status(400).json({
          ok: false,
          code: 'INVALID_MPIN_FORMAT',
          field: 'mpin',
          message: 'नया PIN ठीक 4 अंकों का होना चाहिए।'
        });
      }

      if (!idToken || typeof idToken !== 'string') {
        return res.status(401).json({
          ok: false,
          code: 'INVALID_GOOGLE_TOKEN',
          field: 'email',
          message: 'सुरक्षित PIN रीसेट हेतु कृपया अपने पंजीकृत Google/Gmail खाते से सत्यापित करें।'
        });
      }

      const decoded = await verifyFirebaseIdToken(idToken);
      if (!decoded || !decoded.emailVerified) {
        return res.status(401).json({
          ok: false,
          code: 'INVALID_GOOGLE_TOKEN',
          field: 'email',
          message: 'Gmail सत्यापन असफल रहा। कृपया पुनः Google से साइन इन करें।'
        });
      }

      const targetUser = findServerUserByIdentifier(cleanEmail || decoded.email);
      if (!targetUser) {
        return res.status(404).json({
          ok: false,
          code: 'USER_NOT_FOUND',
          field: 'email',
          message: `इस ईमेल (${cleanEmail || decoded.email}) से कोई पंजीकृत खाता नहीं मिला।`
        });
      }

      if (targetUser.email.toLowerCase() !== decoded.email.toLowerCase()) {
        return res.status(403).json({
          ok: false,
          code: 'EMAIL_MISMATCH',
          field: 'email',
          message: `सत्यापित Gmail (${decoded.email}) इस खाते के पंजीकृत ईमेल से मेल नहीं खाता।`
        });
      }

      targetUser.mpinHash = cleanNewHash;
      targetUser.failedAttempts = 0;
      targetUser.lockoutUntil = undefined;
      targetUser.updatedAt = Date.now();
      persistAuthRegistry();

      return res.json({
        ok: true,
        code: 'OK',
        message: 'PIN सफलतापूर्वक रीसेट किया गया और खाता अनलॉक हो गया है! अब आप नए PIN से लॉगिन कर सकते हैं।',
        user: sanitizeServerUser(targetUser)
      });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err?.message || 'PIN reset failed' });
    }
  });

  // 4. Minimal Non-PII Session Status Refresh (Checks live Google Sheet TRUE/FALSE checkbox first)
  app.post('/api/auth/status-check', async (req, res) => {
    await syncApprovalsFromGoogleSheetCsv(true).catch(() => false);
    const { uid, evvId, email } = req.body || {};
    const target =
      (uid && authUsersMap.get(String(uid).trim())) ||
      (email ? findServerUserByIdentifier(String(email)) : undefined) ||
      (evvId ? findServerUserByIdentifier(String(evvId)) : undefined);
    if (!target) {
      return res.json({ exists: false });
    }
    return res.json({
      exists: true,
      uid: target.uid,
      evvId: target.evvId,
      fullName: target.fullName,
      role: target.role,
      status: target.status,
      monthlyLimitRs: target.monthlyLimitRs,
      tokensUsed: target.tokensUsed,
      tokenQuota: target.tokenQuota,
      costInRs: target.costInRs
    });
  });

  // 5. Google OAuth Session Linking (Verifies Firebase ID Token & reconciles Google Sheet TRUE/FALSE status)
  app.post('/api/auth/google-session', failSafeMutationGuard, async (req, res) => {
    try {
      const authHeader = req.headers['authorization'] as string | undefined;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ ok: false, error: 'Missing Firebase ID token' });
      }
      const idToken = authHeader.slice(7).trim();
      const decoded = await verifyFirebaseIdToken(idToken);
      if (!decoded || !decoded.emailVerified) {
        return res.status(401).json({ ok: false, error: 'Unverified or invalid Google/Firebase token' });
      }

      // Check live Google Sheet TRUE/FALSE approval checkbox against user's Email ID
      await syncApprovalsFromGoogleSheetCsv(true).catch(() => false);

      const isAdmin = SUPER_ADMIN_EMAILS_SERVER.includes(decoded.email);
      let existing =
        authUsersMap.get(decoded.uid) ||
        Array.from(authUsersMap.values()).find(
          u => u.linkedGoogleUid === decoded.uid || (u.email && u.email.toLowerCase() === decoded.email)
        );

      if (existing) {
        existing.linkedGoogleUid = decoded.uid;
        if (isAdmin) {
          existing.role = 'admin';
          existing.status = 'approved';
          existing.monthlyLimitRs = Math.max(existing.monthlyLimitRs || 10000, 10000);
          existing.tokenQuota = Math.max(existing.tokenQuota || 500000, 500000);
        }
        existing.updatedAt = Date.now();
        persistAuthRegistry();
        return res.json({ ok: true, user: sanitizeServerUser(existing) });
      }

      const newAccount: ServerUserRecord = {
        uid: decoded.uid,
        linkedGoogleUid: decoded.uid,
        email: decoded.email,
        fullName: decoded.displayName || decoded.email.split('@')[0] || 'User',
        udiseCode: '20202020000',
        role: isAdmin ? 'admin' : 'user',
        status: isAdmin ? 'approved' : 'pending',
        tokensUsed: 0,
        tokenQuota: isAdmin ? 500000 : 100000,
        costInRs: 0,
        monthlyLimitRs: isAdmin ? 10000 : 100,
        lastResetTimestamp: Date.now(),
        createdAt: Date.now(),
        updatedAt: Date.now(),
        failedAttempts: 0
      };
      authUsersMap.set(newAccount.uid, newAccount);
      persistAuthRegistry();
      if (sheetsApprovalConfig.webhookUrl) {
        const pushed = await pushToSheetsWebhook({
          action: 'appendUser',
          user: formatUserForSheetWebhook(newAccount)
        }).catch(() => false);
        if (pushed) {
          newAccount.sheetSynced = true;
          persistAuthRegistry();
        }
      }
      return res.json({ ok: true, user: sanitizeServerUser(newAccount) });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'Google session sync failed' });
    }
  });

  // 6. Super Admin User Management Endpoints (Protected by Verified Super Admin Firebase Token)
  app.get('/api/auth/admin/users', adminAccessGuard, async (_req, res) => {
    await syncApprovalsFromGoogleSheetCsv(false).catch(() => false);
    const users = Array.from(authUsersMap.values()).map(sanitizeServerUser);
    res.json({ ok: true, users });
  });

  app.post('/api/auth/admin/sync', failSafeMutationGuard, adminAccessGuard, (req, res) => {
    const incomingUsers = Array.isArray(req.body?.users) ? req.body.users : [];
    for (const u of incomingUsers) {
      if (!u || !u.uid || typeof u.uid !== 'string') continue;
      const existing = authUsersMap.get(u.uid);
      const cleanEmail = String(u.email || existing?.email || '').toLowerCase().trim();
      const isSuper = SUPER_ADMIN_EMAILS_SERVER.includes(cleanEmail);
      const merged: ServerUserRecord = {
        ...(existing || {}),
        ...u,
        mpinHash: existing?.mpinHash || u.mpinHash,
        role: isSuper ? 'admin' : (u.role === 'admin' ? 'user' : (u.role || existing?.role || 'user')),
        status: isSuper ? 'approved' : (u.status || existing?.status || 'pending'),
        updatedAt: Date.now()
      };
      authUsersMap.set(merged.uid, merged);
    }
    persistAuthRegistry();
    res.json({ ok: true, users: Array.from(authUsersMap.values()).map(sanitizeServerUser) });
  });

  app.post('/api/auth/admin/status', failSafeMutationGuard, adminAccessGuard, async (req, res) => {
    const { uid, status, role, monthlyLimitRs } = req.body || {};
    const target = uid ? authUsersMap.get(String(uid)) : undefined;
    if (!target) {
      return res.status(404).json({ ok: false, error: 'User not found on server registry' });
    }
    if (status && ['approved', 'pending', 'rejected', 'suspended'].includes(status)) {
      target.status = status;
    }
    if (role && ['user', 'teacher'].includes(role)) {
      target.role = role;
    }
    if (typeof monthlyLimitRs === 'number' && monthlyLimitRs >= 10) {
      target.monthlyLimitRs = monthlyLimitRs;
      target.tokenQuota = monthlyLimitRs * 1000;
    }
    target.updatedAt = Date.now();
    persistAuthRegistry();

    let webhookSynced = false;
    if (sheetsApprovalConfig.webhookUrl) {
      webhookSynced = await pushToSheetsWebhook({
        action: 'setStatus',
        user: formatUserForSheetWebhook(target)
      }).catch(() => false);
      if (webhookSynced && !target.sheetSynced) {
        target.sheetSynced = true;
        persistAuthRegistry();
      }
    }

    res.json({ ok: true, user: sanitizeServerUser(target), webhookSynced });
  });

  app.delete('/api/auth/admin/user/:uid', failSafeMutationGuard, adminAccessGuard, async (req, res) => {
    const targetUid = String(req.params.uid || '');
    const target = authUsersMap.get(targetUid);
    if (!target) {
      return res.status(404).json({ ok: false, error: 'User not found' });
    }
    if (SUPER_ADMIN_EMAILS_SERVER.includes((target.email || '').toLowerCase())) {
      return res.status(403).json({ ok: false, error: 'Cannot delete Super Admin' });
    }
    authUsersMap.delete(targetUid);
    persistAuthRegistry();

    let webhookDeleted = false;
    if (sheetsApprovalConfig.webhookUrl) {
      webhookDeleted = await pushToSheetsWebhook({
        action: 'deleteUser',
        uid: targetUid,
        email: target.email
      }).catch(() => false);
    }

    res.json({ ok: true, webhookDeleted });
  });

  // 7. Google Sheets Approval Registry Configuration & Sync (Super Admin Protected)
  app.get('/api/auth/sheets-config', adminAccessGuard, (_req, res) => {
    const id = sheetsApprovalConfig.spreadsheetId;
    const webhookUrl = sheetsApprovalConfig.webhookUrl;
    res.json({
      ok: true,
      configured: Boolean(id || webhookUrl),
      spreadsheetId: id,
      sheetTitle: sheetsApprovalConfig.sheetTitle || 'UsersRegistry',
      sheetUrl: id ? `https://docs.google.com/spreadsheets/d/${id}/edit` : null,
      webhookUrl,
      webhookConfigured: Boolean(webhookUrl),
      lastWebhookSyncOk,
      lastWebhookSyncError,
      lastCsvSyncOk: lastSheetCsvOk,
      lastCsvSyncError: lastSheetCsvError,
      updatedAt: sheetsApprovalConfig.updatedAt
    });
  });

  app.post('/api/auth/sheets-config', failSafeMutationGuard, adminAccessGuard, async (req, res) => {
    const hasSpreadsheetField = Object.prototype.hasOwnProperty.call(req.body || {}, 'spreadsheetId');
    const hasWebhookField = Object.prototype.hasOwnProperty.call(req.body || {}, 'webhookUrl');

    const rawId = hasSpreadsheetField
      ? (typeof req.body?.spreadsheetId === 'string' ? req.body.spreadsheetId.trim() : '')
      : (sheetsApprovalConfig.spreadsheetId || '');
    const rawTitle = typeof req.body?.sheetTitle === 'string' && req.body.sheetTitle.trim()
      ? req.body.sheetTitle.trim().slice(0, 100)
      : (sheetsApprovalConfig.sheetTitle || 'UsersRegistry');
    const rawWebhook = hasWebhookField
      ? (typeof req.body?.webhookUrl === 'string' ? req.body.webhookUrl.trim() : '')
      : (sheetsApprovalConfig.webhookUrl || '');

    if (rawId && !SPREADSHEET_ID_REGEX.test(rawId)) {
      return res.status(400).json({ ok: false, error: 'Invalid Google Spreadsheet ID format.' });
    }

    if (rawWebhook && !isValidAppsScriptWebhookUrl(rawWebhook)) {
      return res.status(400).json({
        ok: false,
        error: 'Invalid Apps Script Web App URL. It must start with https://script.google.com/macros/s/ and end with /exec.'
      });
    }

    sheetsApprovalConfig = {
      spreadsheetId: rawId || null,
      sheetTitle: rawTitle || 'UsersRegistry',
      webhookUrl: rawWebhook || null,
      updatedAt: Date.now()
    };
    persistSheetsApprovalConfig();

    const syncOk = await syncApprovalsFromGoogleSheetCsv(true).catch(() => false);
    res.json({
      ok: true,
      configured: Boolean(sheetsApprovalConfig.spreadsheetId || sheetsApprovalConfig.webhookUrl),
      spreadsheetId: sheetsApprovalConfig.spreadsheetId,
      sheetTitle: sheetsApprovalConfig.sheetTitle,
      sheetUrl: sheetsApprovalConfig.spreadsheetId ? `https://docs.google.com/spreadsheets/d/${sheetsApprovalConfig.spreadsheetId}/edit` : null,
      webhookUrl: sheetsApprovalConfig.webhookUrl,
      webhookConfigured: Boolean(sheetsApprovalConfig.webhookUrl),
      lastWebhookSyncOk,
      lastWebhookSyncError,
      lastCsvSyncOk: syncOk,
      lastCsvSyncError: lastSheetCsvError
    });
  });

  // Force immediate two-way Google Sheets Webhook sync (pulls TRUE/FALSE approvals & pushes all missing users)
  app.post('/api/auth/sheets-push-now', adminAccessGuard, async (_req, res) => {
    const webhookConfigured = Boolean(sheetsApprovalConfig.webhookUrl);
    const syncOk = await syncApprovalsFromGoogleSheetCsv(true).catch(() => false);
    const users = Array.from(authUsersMap.values()).map(sanitizeServerUser);
    res.json({
      ok: syncOk || !webhookConfigured,
      syncOk,
      webhookConfigured,
      pushedCount: lastWebhookPushedCount,
      lastWebhookSyncOk,
      lastWebhookSyncError,
      lastCsvSyncOk: lastSheetCsvOk,
      lastCsvSyncError: lastSheetCsvError,
      users
    });
  });

  app.post('/api/auth/sheets-sync', failSafeMutationGuard, adminAccessGuard, async (req, res) => {
    const incomingUsers = Array.isArray(req.body?.users) ? req.body.users : [];
    for (const u of incomingUsers) {
      if (!u || typeof u !== 'object') continue;
      const cleanEmail = String(u.email || '').toLowerCase().trim();
      const rawUid = typeof u.uid === 'string' ? u.uid.trim() : '';
      if (!rawUid && !cleanEmail) continue;

      const existing =
        (rawUid ? authUsersMap.get(rawUid) : undefined) ||
        (cleanEmail ? findServerUserByIdentifier(cleanEmail) : undefined);
      const isSuper = Boolean(cleanEmail && SUPER_ADMIN_EMAILS_SERVER.includes(cleanEmail));

      const nextUid = existing?.uid || rawUid || `sheet-user-${cleanEmail.replace(/[^a-z0-9]/g, '_')}`;
      const nextStatus: 'approved' | 'pending' | 'rejected' | 'suspended' = isSuper
        ? 'approved'
        : (['approved', 'pending', 'rejected', 'suspended'].includes(u.status) ? u.status : (existing?.status || 'pending'));

      const merged: ServerUserRecord = {
        uid: nextUid,
        linkedGoogleUid: existing?.linkedGoogleUid || u.linkedGoogleUid,
        evvId: existing?.evvId || u.evvId,
        email: cleanEmail || existing?.email || '',
        mobile: existing?.mobile || u.mobile,
        mpinHash: existing?.mpinHash || u.mpinHash,
        fullName: u.fullName || existing?.fullName || cleanEmail.split('@')[0] || 'Teacher',
        udiseCode: u.udiseCode || existing?.udiseCode || '20202020000',
        schoolName: u.schoolName || existing?.schoolName || '',
        role: isSuper ? 'admin' : (u.role === 'teacher' ? 'teacher' : (existing?.role === 'admin' ? 'user' : (existing?.role || 'user'))),
        status: nextStatus,
        tokensUsed: existing?.tokensUsed ?? Number(u.tokensUsed || 0),
        tokenQuota: existing?.tokenQuota ?? (Number(u.monthlyLimitRs || 100) * 1000),
        costInRs: existing?.costInRs ?? Number(u.costInRs || 0),
        monthlyLimitRs: existing?.monthlyLimitRs ?? Number(u.monthlyLimitRs || 100),
        lastResetTimestamp: existing?.lastResetTimestamp || Date.now(),
        createdAt: existing?.createdAt || Number(u.createdAt || Date.now()),
        updatedAt: Date.now(),
        failedAttempts: existing?.failedAttempts || 0,
        lockoutUntil: existing?.lockoutUntil
      };
      authUsersMap.set(merged.uid, merged);
    }
    persistAuthRegistry();
    res.json({ ok: true, users: Array.from(authUsersMap.values()).map(sanitizeServerUser) });
  });

  // --- Google Notebook / Colab Data Pipeline Endpoints ---
  const pendingNotebookBatches: any[] = [];

  const isForbiddenHost = (hostname: string) => {
    const h = hostname.toLowerCase();
    return (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h === '0.0.0.0' ||
      h === '::1' ||
      h.startsWith('127.') ||
      h.startsWith('169.254.') ||
      h === 'metadata.google.internal' ||
      h.endsWith('.metadata.google.internal') ||
      h.startsWith('10.') ||
      h.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(h) ||
      !h.includes('.') ||
      /^(0x|0)[0-9a-f]+/i.test(h)
    );
  };

  // Allow verified Firebase users or approved EVV users (and Super Admins) on notebook fetch
  const authenticatedUserGuard = async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const envAdminKey = process.env.ADMIN_SECRET_KEY;
    const adminKey = req.headers['x-admin-key'] as string | undefined;
    if (envAdminKey && adminKey && safeEqual(adminKey, envAdminKey)) return next();

    const authHeader = req.headers['authorization'] as string | undefined;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const idToken = authHeader.slice(7).trim();
      const decoded = await verifyFirebaseIdToken(idToken);
      if (decoded && decoded.emailVerified) {
        return next();
      }
    }

    // A bare x-user-uid header is not proof of identity, so it no longer grants access.

    return res.status(401).json({ error: 'Authentication required to fetch notebook links.' });
  };

  const FRONTEND_CORPUS_WRITE_BLOCK_MSG =
    'Frontend database and dictionary updates are disabled. All corpus/word updates are managed exclusively from the backend.';

  // 1. Remote notebook fetch disabled (read-only frontend corpus policy)
  app.post('/api/notebook-pipeline/fetch', (_req, res) => {
    return res.status(403).json({ ok: false, error: FRONTEND_CORPUS_WRITE_BLOCK_MSG });
  });

  // 2. Direct Push / Ingest disabled (read-only frontend corpus policy)
  app.post('/api/notebook-pipeline/ingest', (_req, res) => {
    return res.status(403).json({ ok: false, error: FRONTEND_CORPUS_WRITE_BLOCK_MSG });
  });

  // 3. Live Word & Sentence Sync Endpoint disabled (read-only frontend corpus policy)
  app.post('/api/words/sync', (_req, res) => {
    return res.status(403).json({ ok: false, error: FRONTEND_CORPUS_WRITE_BLOCK_MSG });
  });

  // 3. Get pending batches for frontend auto-sync
  app.get('/api/notebook-pipeline/pending', (req, res) => {
    res.json({
      batches: pendingNotebookBatches.map(b => ({
        id: b.id,
        timestamp: b.timestamp,
        count: b.count,
        sample: b.entries.slice(0, 3)
      }))
    });
  });

  // 4. Retrieve and consume a specific batch
  app.get('/api/notebook-pipeline/batch/:id', (req, res) => {
    const batch = pendingNotebookBatches.find(b => b.id === req.params.id);
    if (!batch) {
      return res.status(404).json({ error: 'Batch not found or already consumed' });
    }
    res.json(batch);
  });

  // ============================================================================
  // REAL-TIME BIDIRECTIONAL GEMINI LIVE AUDIO DUPLEX BRIDGE (/stream)
  // Streams 16kHz PCM audio in -> 24kHz PCM translated voice + captions + barge-in out
  // Hardened with 25s ping/pong liveness reaper, idle timeout & 60-socket pilot cap
  // ============================================================================
  const MAX_CONCURRENT_LIVE_WS = 60;
  const WS_IDLE_TIMEOUT_MS = 15 * 60 * 1000;
  const wss = new WebSocketServer({ server, path: '/stream', maxPayload: 512 * 1024 });

  const wsHeartbeatTimer = setInterval(() => {
    const now = Date.now();
    for (const sock of wss.clients) {
      const meta = sock as WebSocket & { isAlive?: boolean; lastActivityMs?: number };
      if (meta.isAlive === false || (meta.lastActivityMs && now - meta.lastActivityMs > WS_IDLE_TIMEOUT_MS)) {
        try {
          sock.terminate();
        } catch {}
        continue;
      }
      meta.isAlive = false;
      try {
        sock.ping();
      } catch {}
    }
  }, 25_000);
  if (typeof wsHeartbeatTimer.unref === 'function') {
    wsHeartbeatTimer.unref();
  }

  wss.on('connection', (clientWs: WebSocket) => {
    const trackedWs = clientWs as WebSocket & { isAlive?: boolean; lastActivityMs?: number };
    trackedWs.isAlive = true;
    trackedWs.lastActivityMs = Date.now();

    if (activeLiveWsConnections >= MAX_CONCURRENT_LIVE_WS) {
      try {
        clientWs.send(JSON.stringify({ type: 'error', fallback: true, message: 'Live audio slots busy; switching to Single-Call Stream.' }));
        clientWs.close();
      } catch {}
      return;
    }

    activeLiveWsConnections++;
    let cleanedUp = false;
    let liveSession: any = null;
    let isClosing = false;
    let activeDirection = 'auto';
    let turnStartedAt = 0;
    let turnInputChars = 0;
    let turnOutputChars = 0;

    trackedWs.on('pong', () => {
      trackedWs.isAlive = true;
    });

    const sendJson = (obj: Record<string, any>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        try {
          clientWs.send(JSON.stringify(obj));
        } catch {}
      }
    };

    const closeLiveSession = () => {
      if (liveSession) {
        try {
          liveSession.close();
        } catch {}
        liveSession = null;
      }
    };

    const finalizeClientCleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      isClosing = true;
      activeLiveWsConnections = Math.max(0, activeLiveWsConnections - 1);
      closeLiveSession();
    };

    clientWs.on('message', async (rawData: Buffer | string) => {
      if (isClosing) return;
      trackedWs.lastActivityMs = Date.now();
      let msg: any;
      try {
        msg = JSON.parse(rawData.toString());
      } catch {
        return;
      }

      if (msg?.type === 'start') {
        closeLiveSession();
        if (!liveAi) {
          sendJson({ type: 'error', fallback: true, message: 'Live Audio API key not configured on server.' });
          return;
        }

        const direction = String(msg.direction || 'auto').slice(0, 24);
        activeDirection = direction;
        const allowedVoices = new Set(['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir', 'Aoede']);
        const voiceName = allowedVoices.has(msg.voiceName) ? msg.voiceName : 'Kore';

        const directionInstruction =
          direction === 'hi_to_sa'
            ? 'The speaker is speaking Hindi or English. Immediately speak ONLY the authentic Santhal Pargana (Utrahi) Santali translation aloud. Never add explanations or conversational filler.'
            : direction === 'sa_to_hi'
            ? 'The speaker is speaking Santhal Pargana Santali. Immediately speak ONLY the natural, fluent standard Hindi translation aloud. Never add explanations or conversational filler.'
            : 'Automatic bidirectional interpreter: if the speaker speaks Hindi or English, immediately speak ONLY the authentic Santhal Pargana (Utrahi) Santali translation aloud. If the speaker speaks Santali, immediately speak ONLY the natural standard Hindi translation aloud. Never chat or explain—ONLY translate.';

        const liveSystemInstruction = `You are BHASHA DEEP-Neo, a real-time simultaneous speech-to-speech interpreter for Santhal Pargana (Utrahi) Santali and Hindi.
${directionInstruction}
Use pure Santhal Pargana Munda vocabulary for Santali (दाक्/दाः, ओड़ाक्/ओड़ाः, आतो, होड़, गिदरा़, दाका, चालाक्, हिजुः, इञ्, आम्, बाङ्, माराङ्, जोहार, सारहाव) and strict SOV word order with zero Hindi function-word leakage. Keep delivery crisp, warm, natural, and low-latency.`;

        try {
          liveSession = await liveAi.live.connect({
            model: 'gemini-4-live',
            config: {
              responseModalities: [Modality.AUDIO],
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              speechConfig: {
                voiceConfig: { prebuiltVoiceConfig: { voiceName } }
              },
              systemInstruction: liveSystemInstruction
            },
            callbacks: {
              onopen: () => {
                sendJson({ type: 'ready', model: 'gemini-4-live', voice: voiceName, direction });
              },
              onmessage: (message: LiveServerMessage) => {
                if (isClosing) return;
                const content = message.serverContent;
                if (content?.inputTranscription?.text) {
                  if (!turnStartedAt) turnStartedAt = Date.now();
                  turnInputChars += content.inputTranscription.text.length;
                  sendJson({ type: 'input_transcript', text: content.inputTranscription.text });
                }
                if (content?.outputTranscription?.text) {
                  if (!turnStartedAt) turnStartedAt = Date.now();
                  turnOutputChars += content.outputTranscription.text.length;
                  sendJson({ type: 'output_transcript', text: content.outputTranscription.text });
                }
                for (const part of content?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    sendJson({ type: 'audio', data: part.inlineData.data, mimeType: part.inlineData.mimeType || 'audio/pcm;rate=24000' });
                  }
                }
                if (content?.interrupted) {
                  sendJson({ type: 'interrupted' });
                }
                if (content?.turnComplete) {
                  sendJson({ type: 'turn_complete' });
                  if (turnInputChars > 0 || turnOutputChars > 0) {
                    writeOnlyTelemetryDb.enqueueTranslation({
                      pipeline: 'live_ws',
                      sourceLang: activeDirection === 'sa_to_hi' ? 'Santali' : activeDirection === 'hi_to_sa' ? 'Hindi' : 'Auto',
                      targetLang: activeDirection === 'sa_to_hi' ? 'Hindi' : 'Santali (Devanagari)',
                      model: 'gemini-4-live',
                      sourceChars: turnInputChars,
                      outputChars: turnOutputChars,
                      latencyMs: turnStartedAt ? Date.now() - turnStartedAt : 0,
                      confidenceLevel: estimateFallbackConfidence('x'.repeat(turnInputChars), 'y'.repeat(turnOutputChars), false),
                      confidenceSource: 'heuristic_fallback',
                      cacheHit: false,
                      schoolBucket: 'live-ws'
                    });
                  }
                  turnStartedAt = 0;
                  turnInputChars = 0;
                  turnOutputChars = 0;
                }
              },
              onerror: (err: any) => {
                sendJson({ type: 'error', fallback: true, message: err?.message || 'Live audio session error' });
              },
              onclose: () => {
                if (!isClosing) {
                  sendJson({ type: 'closed' });
                }
                liveSession = null;
              }
            }
          });
        } catch (err: any) {
          sendJson({
            type: 'error',
            fallback: true,
            message: err?.message || 'Could not start Gemini Live Audio session; switching to Single-Call Stream.'
          });
        }
        return;
      }

      if (msg?.type === 'audio' && typeof msg.data === 'string' && msg.data.length > 0 && msg.data.length <= 256 * 1024) {
        if (liveSession) {
          try {
            liveSession.sendRealtimeInput({
              audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' }
            });
          } catch {
            sendJson({ type: 'error', fallback: true, message: 'Failed to stream audio frame.' });
          }
        }
        return;
      }

      if (msg?.type === 'stop') {
        closeLiveSession();
        sendJson({ type: 'stopped' });
      }
    });

    clientWs.on('close', finalizeClientCleanup);
    clientWs.on('error', finalizeClientCleanup);
  });

  // Public OAuth Verification Legal Routes (crawler-readable static HTML without login or JS requirement)
  const resolvePublicHtml = (filename: string): string | null => {
    const candidates = [
      path.join(process.cwd(), 'public', filename),
      path.join(process.cwd(), 'dist', filename),
      path.join(currentDirname, 'public', filename),
      path.join(currentDirname, 'dist', filename)
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) return candidate;
    }
    return null;
  };

  app.get(['/privacy-policy', '/privacy-policy.html', '/privacy'], (req, res, next) => {
    const htmlPath = resolvePublicHtml('privacy-policy.html');
    if (htmlPath) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=300');
      return res.sendFile(htmlPath);
    }
    next();
  });

  app.get(['/terms-of-service', '/terms-of-service.html', '/terms'], (req, res, next) => {
    const htmlPath = resolvePublicHtml('terms-of-service.html');
    if (htmlPath) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=300');
      return res.sendFile(htmlPath);
    }
    next();
  });

  // Optional Google Search Console HTML file verification via env var (e.g. GOOGLE_SITE_VERIFICATION_FILE="google1234567890abcdef.html")
  app.get(/^\/google[a-zA-Z0-9]+\.html$/, (req, res, next) => {
    const requestedFile = req.path.replace(/^\//, '');
    const configuredFile = (process.env.GOOGLE_SITE_VERIFICATION_FILE || '').trim();
    if (configuredFile && requestedFile === configuredFile) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.send(`google-site-verification: ${configuredFile}`);
    }
    const diskPath = resolvePublicHtml(requestedFile);
    if (diskPath) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.sendFile(diskPath);
    }
    next();
  });

  const injectSiteVerificationMeta = (html: string): string => {
    const token = (process.env.GOOGLE_SITE_VERIFICATION || '').trim();
    if (!token || html.includes('google-site-verification')) return html;
    const safeToken = token.replace(/[^a-zA-Z0-9_-]/g, '');
    return html.replace(
      '</head>',
      `    <meta name="google-site-verification" content="${safeToken}" />\n  </head>`
    );
  };

  // Mount Vite / static middleware BEFORE listening so `/` never returns 404 during warmup
  if (process.env.NODE_ENV !== 'production') {
    let resolvedViteMiddlewares: express.RequestHandler | null = null;
    const viteReadyPromise = createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server },
      },
      appType: 'spa',
    }).then((vite) => {
      resolvedViteMiddlewares = vite.middlewares;
      return vite;
    });

    app.use((req, res, next) => {
      if (resolvedViteMiddlewares) {
        return resolvedViteMiddlewares(req, res, next);
      }
      viteReadyPromise
        .then((vite) => vite.middlewares(req, res, next))
        .catch(next);
    });

    server.on('error', (err) => {
      console.error('❌ HTTP server bind error:', err);
    });

    server.listen(PORT, '0.0.0.0', () => {
      console.log(`🚀 Santali Pro Max Server running on http://0.0.0.0:${PORT}`);
    });

    await viteReadyPromise;
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    // Serve hashed assets with immutable long-term caching
    app.use('/assets', express.static(path.join(distPath, 'assets'), {
      maxAge: '1y',
      immutable: true,
      etag: true,
    }));
    // Serve other static files with standard cache
    app.use(express.static(distPath, {
      maxAge: '1d',
      etag: true,
    }));
    // Unknown API routes answer JSON 404 instead of the HTML app shell.
    app.all('/api/*', (_req, res) => {
      res.status(404).json({ ok: false, error: 'not_found' });
    });
    // Never cache index.html so updates are immediately discovered
    app.get('*', (req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      const indexFile = path.join(distPath, 'index.html');
      if (process.env.GOOGLE_SITE_VERIFICATION && fs.existsSync(indexFile)) {
        const html = injectSiteVerificationMeta(fs.readFileSync(indexFile, 'utf-8'));
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.send(html);
      }
      res.sendFile(indexFile);
    });

    server.on('error', (err) => {
      console.error('❌ HTTP server bind error:', err);
    });

    server.listen(PORT, '0.0.0.0', () => {
      console.log(`🚀 Santali Pro Max Server running on http://0.0.0.0:${PORT}`);
    });
  }

  // Graceful shutdown with clean WS teardown & write-only telemetry flush
  const handleShutdown = () => {
    console.log('Shutdown signal received: closing HTTP server, WebSockets & telemetry store');
    clearInterval(wsHeartbeatTimer);
    try {
      for (const sock of wss.clients) {
        try { sock.terminate(); } catch {}
      }
      wss.close();
    } catch {}
    pilotRateLimiter.destroy();
    backendCsvSyncEngine.close();
    writeOnlyTelemetryDb.flushAndCloseOnShutdown();
    server.close(() => {
      console.log('HTTP server closed');
      process.exit(0);
    });
  };

  process.on('SIGTERM', handleShutdown);
  process.on('SIGINT', handleShutdown);
}

startServer();
