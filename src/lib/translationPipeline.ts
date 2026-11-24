/**
 * BHASHA DEEP: Neo - 3-Tier Zero-Cost Translation Pipeline
 * Architecture:
 *   Tier 1: Local DB Interceptor (Zero Cost, <1ms via L1 In-Memory + IndexedDB L2)
 *   Tier 2: API Call with Dynamic Prompt Pruning (Cost Minimal for <=6 words, ~18-30 tokens vs 219+ tokens)
 *   Tier 3: Write-Through Dynamic Cache (Self-Learning persistence to IndexedDB & L1 Memory)
 */

import { SantaliZeroErrorEngine } from '../utils/santaliZeroErrorEngine';
import { enforceHolisticSantaliGrammar, isPureSantaliOutput } from './santaliHolisticGrammarEngine';
import { enforceHolisticSantaliToHindiGrammar, isPureHindiOutput, registerBidirectionalRuntimePair } from './santaliReverseEngine';
import { tokenTelemetry, TranslationSource } from './tokenTelemetry';
import { microCache } from './microCache';
import { createGeminiClient } from './geminiClient';
import {
  searchFullSantaliDatabase,
  NCERT_BHASHA_SANGAM_CONVERSATIONS,
  SANTALI_SENTENCE_MATRIX_35
} from '../data/santaliGrammarContext';
import { initialDictionary } from '../data/dictionary';
import vocabV3Data from '../data/santali_vocab_optimized_v3.json';
import modernVocabData from '../data/santali_modern_vocab_2000.json';
import {
  extractAllLookupVariants,
  cleanTargetSantaliText,
  stripCorpusPrefix,
  ensureMasterCorpusLoaded,
  loadDynamicLocalEntries,
  masterCorpusEngine,
  MasterCorpusEntry
} from './indexeddb_master_loader';
import { santaliMind } from './santaliReverseEngineeredMind';

// ============================================================================
// 1. Types & Interfaces
// ============================================================================

export type PipelineSource = 'tier1_local_db' | 'tier2_api_pruned' | 'tier2_api_full' | 'tier1_memory_cache';
export type PromptType = 'zero_token_local' | 'minimal_pruned' | 'full_pedagogical';

export interface TMEntry {
  targetText: string;
  confidence: number; // 1.0 (verified thumbs up), 0.95 (curated dataset/NCERT), 0.85 (auto-cached)
  verified: boolean;
  status: 'active' | 'needs_reevaluation';
  feedbackScore: number; // +1 = up, -1 = down, 0 = neutral
  sourceLang?: string;
  targetLang?: string;
  updatedAt: number;
}

export interface IndexedDBCacheEntry {
  cacheKey: string;
  sourceLang: string;
  targetLang: string;
  sourceText: string;
  normalizedSource: string;
  translatedText: string;
  wordCount: number;
  hitCount: number;
  createdAt: number;
  lastAccessedAt: number;
  provider: string;
  confidence?: number;
  verified?: boolean;
  needsReevaluation?: boolean;
  feedbackRating?: 'up' | 'down' | null;
}

export interface TranslationPipelineResult {
  translatedText: string;
  source: PipelineSource;
  cacheHit: boolean;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  costSavedUsd: number;
  promptType: PromptType;
  model: string;
  sourceLang: string;
  targetLang: string;
  wordCount: number;
  tier: 1 | 2 | 3;
}

export interface TranslationPipelineOptions {
  translationMode?: string;
  isVoice?: boolean;
  getAI?: () => any;
  onChunk?: (partialText: string) => void;
  bypassCache?: boolean;
  maxWordThreshold?: number; // Word count threshold for minimal prompt pruning (default: 6)
}

export interface TranslationPipelineParams {
  text: string;
  sourceLang: string;
  targetLang: string;
  translationMode?: string;
  isVoice?: boolean;
  getAI?: () => any;
  onChunk?: (partialText: string) => void;
  bypassCache?: boolean;
  maxWordThreshold?: number;
}

// ============================================================================
// 2. Normalization & Utility Functions
// ============================================================================

export function normalizeLang(lang: string): string {
  const l = (lang || '').trim().toLowerCase();
  if (l.includes('santali') || l === 'sa' || l === 'sat') return 'santali';
  if (l.includes('hindi') || l === 'hi' || l === 'hi-in') return 'hindi';
  if (l.includes('english') || l === 'en' || l === 'en-in') return 'english';
  if (l.includes('bengali') || l === 'bn') return 'bengali';
  if (l.includes('odia') || l === 'or') return 'odia';
  return l;
}

export function normalizeSourceText(text: string): string {
  if (!text) return '';
  return text
    .trim()
    .toLowerCase()
    .replace(/[।.,!?:;"'“”‘’\(\)\[\]{}—–-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function countWords(text: string): number {
  if (!text || !text.trim()) return 0;
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function buildCacheKey(sourceLang: string, targetLang: string, text: string): string {
  return `${normalizeLang(sourceLang)}_${normalizeLang(targetLang)}_${normalizeSourceText(text)}`;
}

// Calculate estimated token cost saved based on standard Gemini 2.5/3.8 Flash rates
// ($0.075 / 1M input tokens, $0.30 / 1M output tokens)
export function calculateSavedCostUsd(estimatedInputTokens: number, estimatedOutputTokens: number): number {
  const inputCost = (estimatedInputTokens / 1_000_000) * 0.075;
  const outputCost = (estimatedOutputTokens / 1_000_000) * 0.30;
  return Number((inputCost + outputCost).toFixed(8));
}

// ============================================================================
// 3. Pre-Seeded Zero-Cost Conversational Corpus (Instant Tier 1 Hits)
// ============================================================================

const SEED_CONVERSATION_PAIRS: Array<{
  hi: string;
  saDeva: string;
  en: string;
}> = [
  // Standard Greetings & Salutations (with authentic Halant ्, Anunasik ँ/ं/ञ्/ङ्, Glottal ः & Punctuation)
  { hi: 'नमस्ते', saDeva: 'जोहार', en: 'Hello' },
  { hi: 'नमस्कार', saDeva: 'जोहार', en: 'Greetings' },
  { hi: 'प्रणाम', saDeva: 'जोहार', en: 'Salutations' },
  { hi: 'शुभ प्रभात', saDeva: 'नापाय सेताः।', en: 'Good morning' },
  { hi: 'सुप्रभात', saDeva: 'नापाय सेताः।', en: 'Good morning' },
  { hi: 'शुभ रात्रि', saDeva: 'नापाय निँदा।', en: 'Good night' },
  { hi: 'धन्यवाद', saDeva: 'सराहाओ', en: 'Thank you' },
  { hi: 'बहुत धन्यवाद', saDeva: 'आडी सराहाओ।', en: 'Thank you very much' },
  { hi: 'शुक्रिया', saDeva: 'सराहाओ', en: 'Thanks' },
  { hi: 'अलविदा', saDeva: 'चालाः कानाञ।', en: 'Goodbye' },
  { hi: 'फिर मिलेंगे', saDeva: 'तायोम तेलाङ् ञापामा।', en: 'See you again' },

  // Well-being & Politeness
  { hi: 'आप कैसे हैं', saDeva: 'आम् चेलेका मेनामा?', en: 'How are you?' },
  { hi: 'तुम कैसे हो', saDeva: 'आम् चेलेका मेनामा?', en: 'How are you?' },
  { hi: 'कैसी हो', saDeva: 'चेलेका मेनामा?', en: 'How are you?' },
  { hi: 'कैसे हो', saDeva: 'चेलेका मेनामा?', en: 'How are you?' },
  { hi: 'मैं ठीक हूँ', saDeva: 'इञ नापाय गे मेनाञा।', en: 'I am fine' },
  { hi: 'सब ठीक है', saDeva: 'जोतो नापाय गेया।', en: 'All is well' },
  { hi: 'आपका नाम क्या है', saDeva: 'आमाः ञुतुम चेत् काना?', en: 'What is your name?' },
  { hi: 'तुम्हारा नाम क्या है', saDeva: 'आमाः ञुतुम चेत् काना?', en: 'What is your name?' },
  { hi: 'मेरा नाम', saDeva: 'इञाः ञुतुम दो', en: 'My name is' },
  { hi: 'हाँ', saDeva: 'हेँ', en: 'Yes' },
  { hi: 'नहीं', saDeva: 'बाङ्', en: 'No' },
  { hi: 'ना', saDeva: 'बाङ्', en: 'No' },
  { hi: 'कृपया', saDeva: 'दाया काते', en: 'Please' },
  { hi: 'माफ़ कीजिए', saDeva: 'इकेकाञ मे।', en: 'Excuse me' },

  // Everyday Actions & Daily Commands
  { hi: 'पानी पियो', saDeva: 'दाः ञूँ मे।', en: 'Drink water' },
  { hi: 'पानी पीजिए', saDeva: 'दाः ञूँ पे।', en: 'Please drink water' },
  { hi: 'खाना खाओ', saDeva: 'दाका जोम् मे।', en: 'Eat food' },
  { hi: 'भात खाओ', saDeva: 'दाका जोम् मे।', en: 'Eat rice' },
  { hi: 'यहाँ आओ', saDeva: 'नोडे हिजुः मे।', en: 'Come here' },
  { hi: 'इधर आओ', saDeva: 'नोडे हिजुः मे।', en: 'Come here' },
  { hi: 'वहाँ जाओ', saDeva: 'हाँडे सेनः मे।', en: 'Go there' },
  { hi: 'घर चलो', saDeva: 'ओड़ाः चालाः मे।', en: 'Go home' },
  { hi: 'घर जाओ', saDeva: 'ओड़ाः सेनः मे।', en: 'Go to house' },
  { hi: 'बैठो', saDeva: 'दुब् मे।', en: 'Sit down' },
  { hi: 'बैठिए', saDeva: 'दुब् पे।', en: 'Please sit' },
  { hi: 'उठो', saDeva: 'बेंगेत् मे।', en: 'Wake up / Get up' },
  { hi: 'किताब पढ़ो', saDeva: 'पुथी पाढ़हाव मे।', en: 'Read book' },
  { hi: 'पाठशाला चलो', saDeva: 'इतुल ओड़ाः चालाः मे।', en: 'Go to school' },
  { hi: 'स्कूल जाओ', saDeva: 'इतुल ओड़ाः सेनः मे।', en: 'Go to school' },
  { hi: 'पानी', saDeva: 'दाः', en: 'Water' },
  { hi: 'घर', saDeva: 'ओड़ाः', en: 'Home' },
  { hi: 'पेड़', saDeva: 'दारे', en: 'Tree' },
  { hi: 'गाँव', saDeva: 'आतो', en: 'Village' }
];

// ============================================================================
// 4. Tier 1: Local DB Interceptor (IndexedDB + In-Memory L1 Cache)
// ============================================================================

export class IndexedDBTranslationCache {
  private static readonly DB_NAME = 'BhashaDeep_TranslationDB';
  private static readonly DB_VERSION = 1;
  private static readonly STORE_NAME = 'translation_cache';

  // L1 In-Memory RAM Cache for ultra-fast <0.05ms synchronous and async hits
  private memoryCache = new Map<string, IndexedDBCacheEntry>();
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private isInitialized = false;

  constructor() {
    this.init();
  }

  /**
   * Initializes IndexedDB and pre-seeds standard conversational phrases into L1 cache
   */
  public async init(): Promise<void> {
    if (this.isInitialized) return;

    // 1. Pre-seed seed conversation pairs into L1 RAM Cache immediately
    this.preSeedL1Cache();

    // 2. Open IndexedDB asynchronously if in browser environment
    if (typeof window !== 'undefined' && 'indexedDB' in window) {
      this.dbPromise = this.openDatabase();
      // Asynchronously hydrate L1 from IndexedDB in the background
      this.hydrateFromIndexedDB().catch(err => {
        console.warn('[Tier 1 Cache] Background IndexedDB hydration notice:', err);
      });
    }

    this.isInitialized = true;
  }

  private preSeedL1Cache(): void {
    const now = Date.now();
    SEED_CONVERSATION_PAIRS.forEach(pair => {
      // Hindi <-> Santali
      this.putInMemory('hindi', 'santali', pair.hi, pair.saDeva, now);
      this.putInMemory('santali', 'hindi', pair.saDeva, pair.hi, now);

      // English <-> Santali
      this.putInMemory('english', 'santali', pair.en, pair.saDeva, now);
      this.putInMemory('santali', 'english', pair.saDeva, pair.en, now);

      // Hindi <-> English
      this.putInMemory('hindi', 'english', pair.hi, pair.en, now);
      this.putInMemory('english', 'hindi', pair.en, pair.hi, now);
    });
  }

  private putInMemory(
    sourceLang: string,
    targetLang: string,
    sourceText: string,
    translatedText: string,
    now: number = Date.now()
  ): void {
    const key = buildCacheKey(sourceLang, targetLang, sourceText);
    this.memoryCache.set(key, {
      cacheKey: key,
      sourceLang: normalizeLang(sourceLang),
      targetLang: normalizeLang(targetLang),
      sourceText,
      normalizedSource: normalizeSourceText(sourceText),
      translatedText,
      wordCount: countWords(sourceText),
      hitCount: 1,
      createdAt: now,
      lastAccessedAt: now,
      provider: 'preseeded_local_db'
    });
  }

  private openDatabase(): Promise<IDBDatabase | null> {
    return new Promise((resolve) => {
      try {
        const request = indexedDB.open(
          IndexedDBTranslationCache.DB_NAME,
          IndexedDBTranslationCache.DB_VERSION
        );

        request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
          const db = (event.target as IDBOpenDBRequest).result;
          if (!db.objectStoreNames.contains(IndexedDBTranslationCache.STORE_NAME)) {
            const store = db.createObjectStore(IndexedDBTranslationCache.STORE_NAME, {
              keyPath: 'cacheKey'
            });
            store.createIndex('sourceLang', 'sourceLang', { unique: false });
            store.createIndex('targetLang', 'targetLang', { unique: false });
            store.createIndex('lastAccessedAt', 'lastAccessedAt', { unique: false });
            store.createIndex('hitCount', 'hitCount', { unique: false });
          }
        };

        request.onsuccess = () => resolve(request.result);
        request.onerror = (e) => {
          console.warn('[Tier 1 Cache] IndexedDB open error (falling back to memory/localStorage):', e);
          resolve(null);
        };
      } catch (err) {
        console.warn('[Tier 1 Cache] IndexedDB unsupported or blocked:', err);
        resolve(null);
      }
    });
  }

  private async hydrateFromIndexedDB(): Promise<void> {
    const db = await this.dbPromise;
    if (!db) return;

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IndexedDBTranslationCache.STORE_NAME, 'readonly');
        const store = tx.objectStore(IndexedDBTranslationCache.STORE_NAME);
        const req = store.openCursor();

        req.onsuccess = (e) => {
          const cursor = (e.target as IDBRequest<IDBCursorWithValue>).result;
          if (cursor) {
            const val = cursor.value as IndexedDBCacheEntry;
            if (val && val.cacheKey && val.translatedText) {
              const isValidTarget = val.targetLang === 'santali'
                ? isPureSantaliOutput(val.translatedText, val.sourceText)
                : val.targetLang === 'hindi'
                  ? isPureHindiOutput(val.translatedText, val.sourceText)
                  : true;
              if (isValidTarget) {
                this.memoryCache.set(val.cacheKey, val);
              }
            }
            cursor.continue();
          } else {
            resolve();
          }
        };

        req.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  /**
   * Synchronous Tier 1 Check (<0.05ms): Checks L1 In-Memory RAM directly
   */
  public getSync(sourceLang: string, targetLang: string, text: string): string | null {
    const key = buildCacheKey(sourceLang, targetLang, text);
    const entry = this.memoryCache.get(key);
    if (entry) {
      if (entry.needsReevaluation) {
        return null; // Skip - flagged for re-evaluation
      }
      entry.hitCount += 1;
      entry.lastAccessedAt = Date.now();
      return entry.translatedText;
    }
    return null;
  }

  /**
   * Asynchronous Tier 1 Check (<1ms): Checks L1 RAM -> IndexedDB -> LocalStorage fallback
   */
  public async get(sourceLang: string, targetLang: string, text: string): Promise<string | null> {
    // 1. Check L1 Memory first (<0.05ms)
    const syncHit = this.getSync(sourceLang, targetLang, text);
    if (syncHit) return syncHit;

    const key = buildCacheKey(sourceLang, targetLang, text);

    // 2. Check IndexedDB L2 (<1ms)
    try {
      const db = await this.dbPromise;
      if (db) {
        const result = await new Promise<IndexedDBCacheEntry | null>((resolve) => {
          const tx = db.transaction(IndexedDBTranslationCache.STORE_NAME, 'readwrite');
          const store = tx.objectStore(IndexedDBTranslationCache.STORE_NAME);
          const req = store.get(key);

          req.onsuccess = () => {
            const record = req.result as IndexedDBCacheEntry | undefined;
            if (record) {
              if (record.needsReevaluation) {
                resolve(null);
                return;
              }
              // Increment hit count and update last accessed time
              record.hitCount += 1;
              record.lastAccessedAt = Date.now();
              store.put(record);
              resolve(record);
            } else {
              resolve(null);
            }
          };
          req.onerror = () => resolve(null);
        });

        if (result && result.translatedText && !result.needsReevaluation) {
          // Promote to L1 Memory cache
          this.memoryCache.set(key, result);
          return result.translatedText;
        }
      }
    } catch (e) {
      console.warn('[Tier 1 Cache] IndexedDB get error:', e);
    }

    // 3. Check microCache / LocalStorage fallback
    try {
      const fallbackHit = microCache.get(sourceLang, targetLang, text);
      if (fallbackHit) {
        this.putInMemory(sourceLang, targetLang, text, fallbackHit);
        return fallbackHit;
      }
    } catch {}

    return null;
  }

  /**
   * Tier 3 Write-Through: Saves translation pair into L1 Memory, IndexedDB, and LocalStorage
   */
  public async set(
    sourceLang: string,
    targetLang: string,
    sourceText: string,
    translatedText: string,
    provider: string = 'gemini_flash_tier2'
  ): Promise<void> {
    if (!sourceText || !translatedText) return;

    const key = buildCacheKey(sourceLang, targetLang, sourceText);
    const now = Date.now();
    const entry: IndexedDBCacheEntry = {
      cacheKey: key,
      sourceLang: normalizeLang(sourceLang),
      targetLang: normalizeLang(targetLang),
      sourceText,
      normalizedSource: normalizeSourceText(sourceText),
      translatedText,
      wordCount: countWords(sourceText),
      hitCount: 1,
      createdAt: now,
      lastAccessedAt: now,
      provider,
      confidence: 0.85,
      verified: false,
      needsReevaluation: false,
      feedbackRating: null
    };

    // 1. Immediate Write to L1 Memory Cache
    this.memoryCache.set(key, entry);

    // 2. Also write reverse pairing if appropriate for symmetric greetings/words
    if (entry.wordCount <= 3) {
      const revKey = buildCacheKey(targetLang, sourceLang, translatedText);
      this.memoryCache.set(revKey, {
        ...entry,
        cacheKey: revKey,
        sourceLang: normalizeLang(targetLang),
        targetLang: normalizeLang(sourceLang),
        sourceText: translatedText,
        normalizedSource: normalizeSourceText(translatedText),
        translatedText: sourceText,
      });
    }

    // 3. Write-Through to IndexedDB asynchronously
    try {
      const db = await this.dbPromise;
      if (db) {
        const tx = db.transaction(IndexedDBTranslationCache.STORE_NAME, 'readwrite');
        const store = tx.objectStore(IndexedDBTranslationCache.STORE_NAME);
        store.put(entry);
      }
    } catch (e) {
      console.warn('[Tier 3 Write-Through] IndexedDB put error:', e);
    }

    // 4. Write-Through to microCache / LocalStorage for redundant resiliency
    try {
      microCache.set(sourceLang, targetLang, sourceText, translatedText);
    } catch {}
  }

  /**
   * Golden Rule & Level 2 Token Optimization: Record user feedback (Thumbs-up / Thumbs-down)
   */
  public async recordFeedback(
    sourceLang: string,
    targetLang: string,
    sourceText: string,
    rating: 'up' | 'down',
    verifiedTranslation?: string
  ): Promise<void> {
    const key = buildCacheKey(sourceLang, targetLang, sourceText);
    const now = Date.now();

    if (rating === 'up') {
      let entry = this.memoryCache.get(key);
      if (!entry) {
        entry = {
          cacheKey: key,
          sourceLang: normalizeLang(sourceLang),
          targetLang: normalizeLang(targetLang),
          sourceText,
          normalizedSource: normalizeSourceText(sourceText),
          translatedText: verifiedTranslation || '',
          wordCount: countWords(sourceText),
          hitCount: 1,
          createdAt: now,
          lastAccessedAt: now,
          provider: 'user_verified_thumbs_up',
          confidence: 1.0,
          verified: true,
          needsReevaluation: false,
          feedbackRating: 'up'
        };
      } else {
        entry.confidence = 1.0;
        entry.verified = true;
        entry.needsReevaluation = false;
        entry.feedbackRating = 'up';
        entry.lastAccessedAt = now;
        if (verifiedTranslation) entry.translatedText = verifiedTranslation;
      }
      this.memoryCache.set(key, entry);

      try {
        const db = await this.dbPromise;
        if (db) {
          const tx = db.transaction(IndexedDBTranslationCache.STORE_NAME, 'readwrite');
          const store = tx.objectStore(IndexedDBTranslationCache.STORE_NAME);
          store.put(entry);
        }
      } catch (err) {
        console.warn('[IndexedDB] recordFeedback up error:', err);
      }
    } else {
      // Thumbs down: mark entry for re-evaluation & invalidate from L1 RAM
      const entry = this.memoryCache.get(key);
      if (entry) {
        entry.confidence = 0.1;
        entry.verified = false;
        entry.needsReevaluation = true;
        entry.feedbackRating = 'down';
        entry.lastAccessedAt = now;
      }
      this.memoryCache.delete(key);

      try {
        const db = await this.dbPromise;
        if (db) {
          const tx = db.transaction(IndexedDBTranslationCache.STORE_NAME, 'readwrite');
          const store = tx.objectStore(IndexedDBTranslationCache.STORE_NAME);
          const req = store.get(key);
          req.onsuccess = () => {
            const record = req.result as IndexedDBCacheEntry | undefined;
            if (record) {
              record.needsReevaluation = true;
              record.confidence = 0.1;
              record.feedbackRating = 'down';
              record.lastAccessedAt = now;
              store.put(record);
            }
          };
        }
      } catch (err) {
        console.warn('[IndexedDB] recordFeedback down error:', err);
      }
    }
  }

  /**
   * Diagnostic statistics for dashboard telemetry
   */
  public getMemoryStats(): { totalEntries: number; sampleKeys: string[] } {
    return {
      totalEntries: this.memoryCache.size,
      sampleKeys: Array.from(this.memoryCache.keys()).slice(0, 10)
    };
  }
}

// Singleton Instance of Tier 1 Cache
export const localDBTranslationCache = new IndexedDBTranslationCache();

// ============================================================================
// 4B. Level 2 Fast Translation Memory (Golden Rule: 0-Token Local Cache)
// ============================================================================

export const COMMON_CONVERSATION_TM: Array<{
  hi: RegExp;
  sa: string;
  exactHi: string;
}> = [
  { hi: /^(नमस्ते|नमस्कार|प्रणाम)$/i, sa: 'जोहार', exactHi: 'नमस्ते' },
  { hi: /^(आप कैसे हैं|तुम कैसे हो|कैसी हो|कैसे हो)\??$/i, sa: 'आम् चेलेका मेनामा?', exactHi: 'आप कैसे हैं?' },
  { hi: /^(मैं ठीक हूँ|मैं अच्छा हूँ|सब ठीक है)[।.]?$/i, sa: 'इञ नापाय गे मेनाञा।', exactHi: 'मैं ठीक हूँ।' },
  { hi: /^(आपका नाम क्या है|तुम्हारा नाम क्या है)\??$/i, sa: 'आमाः ञुतुम चेत् काना?', exactHi: 'तुम्हारा नाम क्या है?' },
  { hi: /^(धन्यवाद|बहुत धन्यवाद|शुक्रिया)[।!]?$/i, sa: 'सराहाओ', exactHi: 'धन्यवाद' },
  { hi: /^(शुभ रात्रि|गुड नाईट)[।!]?$/i, sa: 'नापाय निँदा।', exactHi: 'शुभ रात्रि।' },
  { hi: /^(शुभ प्रभात|सुप्रभात)[।!]?$/i, sa: 'नापाय सेताः।', exactHi: 'सुप्रभात।' },
  { hi: /^(पानी पियो|पानी पीजिए)[।.]?$/i, sa: 'दाः ञूँ मे।', exactHi: 'पानी पियो।' },
  { hi: /^(खाना खाओ|भात खाओ)[।.]?$/i, sa: 'दाका जोम् मे।', exactHi: 'खाना खाओ।' },
  { hi: /^(यहाँ आओ|इधर आओ)[।.]?$/i, sa: 'नोडे हिजुः मे।', exactHi: 'यहाँ आओ।' },
  { hi: /^(वहाँ जाओ|उधर जाओ)[।.]?$/i, sa: 'हाँडे सेनः मे।', exactHi: 'वहाँ जाओ।' },
  { hi: /^(घर चलो|घर जाओ)[।.]?$/i, sa: 'ओड़ाः चालाः मे।', exactHi: 'घर चलो।' },
  { hi: /^(बैठो|बैठिए)[।.]?$/i, sa: 'दुब् मे।', exactHi: 'बैठो।' },
  { hi: /^(उठो|खड़े हो जाओ)[।.]?$/i, sa: 'बेंगेत् मे।', exactHi: 'उठो।' },
  { hi: /^(हाँ)[।.]?$/i, sa: 'हेँ', exactHi: 'हाँ' },
  { hi: /^(नहीं|ना)[।.]?$/i, sa: 'बाङ्', exactHi: 'नहीं' },
];

export class FastTranslationMemory {
  private hindiToSantali = new Map<string, TMEntry>();
  private santaliToHindi = new Map<string, TMEntry>();
  private initialized = false;
  private hydrationPromise: Promise<void> | null = null;
  private readonly STORAGE_KEY = 'bhashadeep_fast_tm_feedback_v2';

  constructor() {
    this.init();
  }

  /**
   * Registers a single Hindi/Santali/English pair and all of its stripped-parentheses,
   * stripped-prefix, and slash-synonym variants into the bidirectional translation maps.
   */
  public registerCorpusPair(
    rawHindi: string,
    rawSantali: string,
    rawEnglish: string = '',
    confidence: number = 0.96,
    overwrite: boolean = false
  ): void {
    const cleanSa = cleanTargetSantaliText(rawSantali);
    const cleanHi = stripCorpusPrefix(rawHindi);
    if (!cleanSa && !rawSantali) return;

    const hiVariants = extractAllLookupVariants(rawHindi);
    const saVariants = extractAllLookupVariants(rawSantali);
    const enVariants = extractAllLookupVariants(rawEnglish);
    const now = Date.now();

    // 1. Map all Hindi variants -> clean Santali
    hiVariants.forEach(hVar => {
      const normH = normalizeSourceText(hVar);
      if (normH && cleanSa) {
        if (overwrite || !this.hindiToSantali.has(normH)) {
          this.hindiToSantali.set(normH, {
            targetText: cleanSa,
            confidence,
            verified: true,
            status: 'active',
            feedbackScore: overwrite ? 1 : 0,
            updatedAt: now
          });
        }
      }
    });

    // 2. Map all Santali variants -> clean Hindi
    saVariants.forEach(sVar => {
      const normS = normalizeSourceText(sVar);
      if (normS && cleanHi) {
        if (overwrite || !this.santaliToHindi.has(normS)) {
          this.santaliToHindi.set(normS, {
            targetText: cleanHi,
            confidence,
            verified: true,
            status: 'active',
            feedbackScore: overwrite ? 1 : 0,
            updatedAt: now
          });
        }
      }
    });

    // 3. Map all English variants -> clean Santali
    enVariants.forEach(eVar => {
      const normE = normalizeSourceText(eVar);
      if (normE && cleanSa) {
        if (overwrite || !this.hindiToSantali.has(normE)) {
          this.hindiToSantali.set(normE, {
            targetText: cleanSa,
            confidence,
            verified: true,
            status: 'active',
            feedbackScore: overwrite ? 1 : 0,
            updatedAt: now
          });
        }
      }
    });
  }

  /**
   * Immediately integrates a newly added word or sentence across both Translator and Dictionary
   */
  public registerAddedEntry(entry: {
    id?: string;
    hindi: string;
    santali: string;
    english?: string;
    sa_rom?: string;
    pos?: string;
    category?: string;
  }, syncServer: boolean = true): void {
    const h = (entry.hindi || '').trim();
    const s = (entry.santali || '').trim();
    const e = (entry.english || '').trim();
    if (!h && !s) return;

    // 1. Register into FastTranslationMemory with 1.0 verified confidence
    this.registerCorpusPair(h, s, e, 1.0, true);
    if (h && s) {
      santaliMind.addPair(entry.id || `ADDED_${Date.now()}`, h, s, e, entry.category || 'Added Vocabulary');
    }

    // 2. Register into Tier 1 localDBTranslationCache
    if (h && s) {
      localDBTranslationCache.set('hindi', 'santali', h, cleanTargetSantaliText(s), 'user_added_verified').catch(() => {});
      localDBTranslationCache.set('santali', 'hindi', cleanTargetSantaliText(s), stripCorpusPrefix(h), 'user_added_verified').catch(() => {});
    }
    if (e && s) {
      localDBTranslationCache.set('english', 'santali', e, cleanTargetSantaliText(s), 'user_added_verified').catch(() => {});
    }

    // 3. Register into MasterCorpusEngine for immediate Dictionary search & IndexedDB storage
    const masterItem: MasterCorpusEntry = {
      id: entry.id || `ADDED_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      hindi: h,
      santhali_devanagari: s,
      english: e,
      sa_rom: entry.sa_rom || '',
      pos: entry.pos || 'Added Term',
      category: entry.category || 'Added Vocabulary'
    };
    masterCorpusEngine.addDynamicEntry(masterItem).catch(() => {});

    // 4. Sync to backend server memory (/api/words/sync)
    if (syncServer && typeof window !== 'undefined') {
      fetch('/api/words/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entries: [masterItem] })
      }).catch(() => {});
    }
  }

  /**
   * Immediately integrates a batch of newly added words or sentences across both Translator and Dictionary
   */
  public registerAddedBatch(entries: Array<{
    id?: string;
    hindi: string;
    santali: string;
    english?: string;
    sa_rom?: string;
    pos?: string;
    category?: string;
  }>): void {
    if (!Array.isArray(entries) || entries.length === 0) return;
    const masterBatch: MasterCorpusEntry[] = [];

    entries.forEach((entry, idx) => {
      const h = (entry.hindi || '').trim();
      const s = (entry.santali || '').trim();
      const e = (entry.english || '').trim();
      if (!h && !s) return;

      this.registerCorpusPair(h, s, e, 1.0, true);

      if (h && s) {
        localDBTranslationCache.set('hindi', 'santali', h, cleanTargetSantaliText(s), 'batch_added_verified').catch(() => {});
        localDBTranslationCache.set('santali', 'hindi', cleanTargetSantaliText(s), stripCorpusPrefix(h), 'batch_added_verified').catch(() => {});
      }

      masterBatch.push({
        id: entry.id || `BATCH_${Date.now()}_${idx}`,
        hindi: h,
        santhali_devanagari: s,
        english: e,
        sa_rom: entry.sa_rom || '',
        pos: entry.pos || 'Added Term',
        category: entry.category || 'Added Vocabulary'
      });
    });

    if (masterBatch.length > 0) {
      santaliMind.ingestEntries(masterBatch);
      masterCorpusEngine.addDynamicBatch(masterBatch).catch(() => {});
      if (typeof window !== 'undefined') {
        fetch('/api/words/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ entries: masterBatch.slice(0, 5000) })
        }).catch(() => {});
      }
    }
  }

  /**
   * Ensures all 16,511+ static and dynamic corpus items are hydrated in FastTranslationMemory
   */
  public async ensureHydrated(): Promise<void> {
    if (this.hydrationPromise) {
      await this.hydrationPromise;
    }
    // Also refresh any new dynamic local entries from localStorage
    const dyn = loadDynamicLocalEntries();
    dyn.forEach(item => {
      this.registerCorpusPair(item.hindi, item.santhali_devanagari, item.english, 1.0, false);
    });
  }

  public init() {
    if (this.initialized) return;

    // 1. NCERT Bhasha Sangam
    NCERT_BHASHA_SANGAM_CONVERSATIONS.forEach((c: any) => {
      this.registerCorpusPair(c.hindi, c.santaliDeva || '', c.english || '', 0.98);
    });

    // 2. Sentence Matrix 35
    SANTALI_SENTENCE_MATRIX_35.forEach((m: any) => {
      this.registerCorpusPair(m.hindi, m.santaliRoman || '', m.english || '', 0.95);
    });

    // 3. Initial Dictionary (Lemmas)
    initialDictionary.forEach(entry => {
      if (entry.santali_deva) {
        const s = (entry.santali_deva || '').trim();
        const hiJoined = (entry.hindi || []).join(' / ');
        const enJoined = (entry.english || []).join(' / ');
        this.registerCorpusPair(hiJoined, s, enJoined, 0.98);
      }
    });

    // 4. Load any dynamic user-added entries from localStorage immediately (0ms)
    const dynLocal = loadDynamicLocalEntries();
    dynLocal.forEach(item => {
      this.registerCorpusPair(item.hindi, item.santhali_devanagari, item.english, 1.0, true);
    });

    // 5. Restore user verified feedback and re-evaluation markers immediately
    this.loadPersistentFeedback();
    this.initialized = true;

    // 6. Hydrate Vocab V3, Modern Context Vocab, Master Corpus (5,616), and Expansion Corpus (8,745)
    const hydrateExtendedVocab = async () => {
      if (vocabV3Data && Array.isArray((vocabV3Data as any).dictionary)) {
        (vocabV3Data as any).dictionary.forEach((item: any) => {
          this.registerCorpusPair(item.hi || '', item.sa_dev || '', item.en || '', 0.95);
        });
      }

      if (modernVocabData && Array.isArray((modernVocabData as any).dictionary)) {
        (modernVocabData as any).dictionary.forEach((item: any) => {
          this.registerCorpusPair(item.hi || '', item.sa_dev || '', item.en || '', 0.95);
        });
      }

      try {
        const entries = await ensureMasterCorpusLoaded();
        if (Array.isArray(entries)) {
          entries.forEach(item => {
            this.registerCorpusPair(
              item.hindi || '',
              item.santhali_devanagari || '',
              item.english || '',
              0.98
            );
          });
          santaliMind.ingestEntries(entries);
        }
      } catch {}

      // Re-apply user feedback and dynamic local additions on top so user overrides always win
      const freshDyn = loadDynamicLocalEntries();
      freshDyn.forEach(item => {
        this.registerCorpusPair(item.hindi, item.santhali_devanagari, item.english, 1.0, true);
      });
      this.loadPersistentFeedback();
    };

    this.hydrationPromise = hydrateExtendedVocab();
  }

  private savePersistentFeedback(): void {
    try {
      if (typeof window === 'undefined') return;
      const feedbackList: Array<{
        sourceText: string;
        direction: 'hi_to_sa' | 'sa_to_hi';
        entry: TMEntry;
      }> = [];

      this.hindiToSantali.forEach((entry, text) => {
        if (entry.feedbackScore !== 0 || entry.status === 'needs_reevaluation' || entry.verified) {
          feedbackList.push({ sourceText: text, direction: 'hi_to_sa', entry });
        }
      });
      this.santaliToHindi.forEach((entry, text) => {
        if (entry.feedbackScore !== 0 || entry.status === 'needs_reevaluation' || entry.verified) {
          feedbackList.push({ sourceText: text, direction: 'sa_to_hi', entry });
        }
      });

      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(feedbackList.slice(-2000)));
    } catch (err) {
      console.warn('[Fast TM] Failed to save feedback to storage:', err);
    }
  }

  private loadPersistentFeedback(): void {
    try {
      if (typeof window === 'undefined') return;
      const raw = localStorage.getItem(this.STORAGE_KEY);
      if (!raw) return;
      const list = JSON.parse(raw);
      if (!Array.isArray(list)) return;

      let purgedCorrupted = false;
      const cleanList: typeof list = [];

      list.forEach((item: { sourceText: string; direction: 'hi_to_sa' | 'sa_to_hi'; entry: TMEntry }) => {
        if (!item || !item.sourceText || !item.entry) return;
        if (item.direction === 'hi_to_sa' && item.entry.targetText) {
          const repaired = SantaliZeroErrorEngine.repairTranslation(item.entry.targetText, 'Santali (Devanagari)', item.sourceText);
          if (!isPureSantaliOutput(repaired, item.sourceText)) {
            purgedCorrupted = true;
            return;
          }
          item.entry.targetText = repaired;
        } else if (item.direction === 'sa_to_hi' && item.entry.targetText) {
          if (!isPureHindiOutput(item.entry.targetText, item.sourceText)) {
            purgedCorrupted = true;
            return;
          }
        }
        cleanList.push(item);
        const targetMap = item.direction === 'hi_to_sa' ? this.hindiToSantali : this.santaliToHindi;
        targetMap.set(item.sourceText, item.entry);
      });

      if (purgedCorrupted) {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(cleanList));
      }
    } catch (err) {
      console.warn('[Fast TM] Failed to load feedback from storage:', err);
    }
  }

  /**
   * Fast Local Lookup: Checks local store to see if translation exists.
   * If marked for re-evaluation, returns null to force a fresh model evaluation!
   */
  public lookup(text: string, direction: 'hi_to_sa' | 'sa_to_hi'): string | null {
    const details = this.lookupDetails(text, direction);
    if (!details) return null;
    // Golden Rule: When marked for re-evaluation, bypass to re-evaluate
    if (details.status === 'needs_reevaluation' || details.confidence < 0.6) {
      return null;
    }
    return details.targetText;
  }

  public lookupDetails(text: string, direction: 'hi_to_sa' | 'sa_to_hi'): TMEntry | null {
    const norm = normalizeSourceText(text);
    if (!norm) return null;

    const map = direction === 'hi_to_sa' ? this.hindiToSantali : this.santaliToHindi;
    if (map.has(norm)) {
      const hit = map.get(norm)!;
      if (direction === 'hi_to_sa' && !hit.verified && !isPureSantaliOutput(hit.targetText, text)) {
        map.delete(norm);
        return null;
      }
      if (direction === 'sa_to_hi' && !hit.verified && !isPureHindiOutput(hit.targetText, text)) {
        map.delete(norm);
        return null;
      }
      return hit;
    }

    if (direction === 'hi_to_sa') {
      for (const tm of COMMON_CONVERSATION_TM) {
        if (tm.hi.test(norm) || tm.hi.test(text.trim())) {
          return {
            targetText: tm.sa,
            confidence: 0.95,
            verified: true,
            status: 'active',
            feedbackScore: 0,
            updatedAt: Date.now()
          };
        }
      }
    }

    return null;
  }

  public set(
    text: string,
    translation: string,
    direction: 'hi_to_sa' | 'sa_to_hi',
    confidence: number = 0.85,
    verified: boolean = false
  ): void {
    const normText = normalizeSourceText(text);
    let cleanTrans = translation.trim();
    if (!normText || !cleanTrans) return;

    if (direction === 'hi_to_sa') {
      cleanTrans = SantaliZeroErrorEngine.repairTranslation(cleanTrans, 'Santali (Devanagari)', text);
      if (!verified && !isPureSantaliOutput(cleanTrans, text)) {
        return;
      }
      registerBidirectionalRuntimePair(text, cleanTrans);
    } else if (direction === 'sa_to_hi') {
      if (!verified && !isPureHindiOutput(cleanTrans, text)) {
        return;
      }
      registerBidirectionalRuntimePair(cleanTrans, text);
    }

    const map = direction === 'hi_to_sa' ? this.hindiToSantali : this.santaliToHindi;
    const existing = map.get(normText);
    // Don't overwrite an entry marked for re-evaluation unless verified
    if (existing && existing.status === 'needs_reevaluation' && confidence < 0.95) {
      return;
    }

    const entry: TMEntry = {
      targetText: cleanTrans,
      confidence,
      verified,
      status: 'active',
      feedbackScore: verified ? 1 : 0,
      updatedAt: Date.now()
    };

    map.set(normText, entry);
  }

  /**
   * Requirement 2: When thumbs-up is clicked, store in FastTranslationMemory with high confidence (1.0)
   */
  public recordPositiveFeedback(
    sourceText: string,
    translatedText: string,
    direction: 'hi_to_sa' | 'sa_to_hi' | string,
    sourceLang?: string,
    targetLang?: string
  ): void {
    const normSource = normalizeSourceText(sourceText);
    const cleanTrans = translatedText.trim();
    if (!normSource || !cleanTrans) return;

    const resolvedDir: 'hi_to_sa' | 'sa_to_hi' =
      direction === 'sa_to_hi' || (sourceLang && sourceLang.toLowerCase().includes('santali'))
        ? 'sa_to_hi'
        : 'hi_to_sa';

    const entry: TMEntry = {
      targetText: cleanTrans,
      confidence: 1.0, // High confidence score
      verified: true,
      status: 'active',
      feedbackScore: 1, // Thumbs Up
      sourceLang: sourceLang || (resolvedDir === 'hi_to_sa' ? 'Hindi' : 'Santali (Devanagari)'),
      targetLang: targetLang || (resolvedDir === 'hi_to_sa' ? 'Santali (Devanagari)' : 'Hindi'),
      updatedAt: Date.now()
    };

    if (resolvedDir === 'hi_to_sa') {
      this.hindiToSantali.set(normSource, entry);
      if (normSource.split(' ').length <= 4) {
        this.santaliToHindi.set(normalizeSourceText(cleanTrans), {
          targetText: sourceText.trim(),
          confidence: 0.95,
          verified: true,
          status: 'active',
          feedbackScore: 1,
          sourceLang: entry.targetLang,
          targetLang: entry.sourceLang,
          updatedAt: Date.now()
        });
      }
    } else {
      this.santaliToHindi.set(normSource, entry);
      if (normSource.split(' ').length <= 4) {
        this.hindiToSantali.set(normalizeSourceText(cleanTrans), {
          targetText: sourceText.trim(),
          confidence: 0.95,
          verified: true,
          status: 'active',
          feedbackScore: 1,
          sourceLang: entry.targetLang,
          targetLang: entry.sourceLang,
          updatedAt: Date.now()
        });
      }
    }

    this.savePersistentFeedback();

    const sLang = entry.sourceLang || 'Hindi';
    const tLang = entry.targetLang || 'Santali (Devanagari)';
    microCache.set(sLang, tLang, sourceText, translatedText);
    localDBTranslationCache.recordFeedback(sLang, tLang, sourceText, 'up', translatedText).catch(() => {});
  }

  /**
   * Requirement 4: When thumbs-down is clicked, mark entry for re-evaluation
   */
  public recordNegativeFeedback(
    sourceText: string,
    direction: 'hi_to_sa' | 'sa_to_hi' | string,
    sourceLang?: string,
    targetLang?: string
  ): void {
    const normSource = normalizeSourceText(sourceText);
    if (!normSource) return;

    const resolvedDir: 'hi_to_sa' | 'sa_to_hi' =
      direction === 'sa_to_hi' || (sourceLang && sourceLang.toLowerCase().includes('santali'))
        ? 'sa_to_hi'
        : 'hi_to_sa';

    const map = resolvedDir === 'hi_to_sa' ? this.hindiToSantali : this.santaliToHindi;
    const existing = map.get(normSource);

    const entry: TMEntry = {
      targetText: existing ? existing.targetText : '',
      confidence: 0.1, // Minimal confidence score
      verified: false,
      status: 'needs_reevaluation', // Marked for re-evaluation!
      feedbackScore: -1, // Thumbs Down
      sourceLang: sourceLang || (resolvedDir === 'hi_to_sa' ? 'Hindi' : 'Santali (Devanagari)'),
      targetLang: targetLang || (resolvedDir === 'hi_to_sa' ? 'Santali (Devanagari)' : 'Hindi'),
      updatedAt: Date.now()
    };

    map.set(normSource, entry);
    this.savePersistentFeedback();

    const sLang = entry.sourceLang || 'Hindi';
    const tLang = entry.targetLang || 'Santali (Devanagari)';
    microCache.delete(sLang, tLang, sourceText);
    microCache.delete(sLang, tLang, normSource);
    localDBTranslationCache.recordFeedback(sLang, tLang, sourceText, 'down').catch(() => {});
  }
}

export const fastTM = new FastTranslationMemory();

// ============================================================================
// 5. Tier 2: Dynamic Prompt Pruning Engine (Cost Minimal)
// ============================================================================

export class PromptPruningEngine {
  public static readonly DEFAULT_SHORT_PHRASE_THRESHOLD = 6; // Words <= 6 triggers minimal system prompt

  /**
   * Evaluates whether the input is a short conversational phrase that does NOT
   * need massive 2000-word linguistic grammar injections.
   */
  public static isShortConversationalInput(text: string, threshold: number = PromptPruningEngine.DEFAULT_SHORT_PHRASE_THRESHOLD): boolean {
    if (text.includes('\n')) return false; // Multi-line inputs have structural line breaks and must use full multi-line instructions
    const words = countWords(text);
    return words > 0 && words <= threshold;
  }

  /**
   * Minimal System Prompt (~25 tokens):
   * Designed strictly for short phrases (1-6 words) like greetings, commands, and simple questions.
   * Strips all 2000-word linguistic manuals, grammar rulebooks, and multi-turn chat noise.
   */
  public static buildMinimalSystemPrompt(sourceLang: string, targetLang: string): string {
    const isSantali = targetLang.toLowerCase().includes('santali') || targetLang.toLowerCase().includes('sat');
    if (isSantali) {
      return (
        `You are the primary Translation Engine for 'BHASHA DEEP'. Translate from ${sourceLang} to pure Santali (Devanagari script only). ` +
        `1) NO MORPHOLOGICAL WRAPPING (Zero Hindi Code-Mixing): Translate every root noun and verb into authentic Santali before affixing. ` +
        `2) ANIMACY PRINCIPLE: Use 'ओना' / '-रेयाः' for inanimate things; use 'उनी' / '-रेन' / '-कोवाः' for animate beings. Never write 'उनी कोठा'! ` +
        `3) TERMINAL SOV VERB INTEGRITY: Always end sentences with authentic Santali SOV verbs (-काना, -ताहेँकाना, -हुयुःआ, -लाकती काना, -मे, -पे). Never leave Hindi verbs (रहेगी, होगा, चाहिए, सिखाये, ता है, करेंगे, थी, थे). ` +
        `4) Enforce Santali Halant (्), Visarga glottal stops (ः in दाः, ओड़ाः, सेताः, चालाः, हिजुः, मेनाः), and Nasals (ँ in हेँ, ताहेँकाना; ञ in इञ्). Output ONLY the translated text.`
      );
    }
    return `Direct translator: Translate faithfully from ${sourceLang} to ${targetLang} with accurate grammar and proper punctuation (पूर्ण विराम ।, अर्ध विराम ;, अल्प विराम ,, प्रश्नवाचक ?, विस्मयादिबोधक !). Output ONLY the translated text.`;
  }

  /**
   * Full Pedagogical System Prompt:
   * Reserved exclusively for complex, multi-sentence paragraphs (words > 6)
   * where morphosyntax, dual grammatical numbers, and postpositional rules are strictly required.
   */
  public static buildFullPedagogicalSystemPrompt(sourceLang: string, targetLang: string, mode: string = 'General'): string {
    const isSantaliTarget = normalizeLang(targetLang) === 'santali';
    if (isSantaliTarget) {
      return (
        `You are the primary Translation Engine for 'BHASHA DEEP' between ${sourceLang} and Santali (Devanagari script only). Mode: ${mode}. ` +
        `UNIVERSAL LINGUISTIC LAWS (ZERO TOLERANCE FOR CODE-MIXING): ` +
        `1) NO MORPHOLOGICAL WRAPPING: Never attach Santali suffixes or postpositions to Hindi words. Translate root nouns, verbs, and adjectives into authentic Santali equivalents before applying affixes. ` +
        `2) ANIMACY PRINCIPLE (Munda Dual Gender): Use 'ओना' (that) and '-रेयाः' (of) strictly for INANIMATE objects (कमरा, सामान, घर, दुकान, गाड़ी, पुस्तक). Use 'उनी' (he/she) and '-रेन' / '-कोवाः' strictly for ANIMATE beings (स्त्री, बेटा, लोग, शिक्षक). Never write 'उनी कोठा'! ` +
        `3) TERMINAL SOV VERB INTEGRITY: Every Santali clause must terminate in authentic Santali SOV verbs and auxiliaries (-काना, -ताहेँकाना, -हुयुःआ, -लाकती काना, -एहोब केदा, -मे, -पे). NEVER leave Hindi terminal verbs (रहेगी, होगा, चाहिए, सिखाये, ता है, करेंगे, लगी, थी, थे). ` +
        `4) COMPOUND & PASSIVE VERB CONVERSIONS: Translate compound verbs holistically into authentic Munda structures: ` +
        `   • 'रखा जाता था' ➔ 'दोहोः कान ताहेँकाना' (दोहो + passive -ok' + imperfect past) ` +
        `   • 'दिखाई देने लगता था' ➔ 'ञेलोः एहोबोः कान ताहेँकाना' (ञेल-ok' + एहोब-ok') ` +
        `   • 'बच जाता था' ➔ 'सारेड़ोः कान ताहेँकाना' (सारेच् + -ok') ` +
        `   • 'पानी भरने के लिए' ➔ 'दाः लु लागित्' ` +
        `   • 'बातें करने लगीं' ➔ 'काथा को रोपोड़ एहोब केदा' ` +
        `   • 'लाखों में एक है' ➔ 'लाख मुद रे मित् तानाय' ` +
        `   • 'वह तो हीरा है' ➔ 'उनी दो हीरा तानाय' ` +
        `5) ORTHOGRAPHY: Enforce Halant (् on क्, च्, त्, प्, ञ्, ङ्), Glottal Stop Visarga (ः on दाः, ओड़ाः, सेताः, चालाः, हिजुः, मेनाः, बानुः, तिनाः, चेदाः, इञाः, आमाः, उनियाः, -रेयाः), and Nasals (ञ, ङ, ँ in हेँ, ताहेँकाना, मोंड़े). ` +
        `6) Output ONLY the pure translated Santali text in Devanagari script. Zero explanations or notes.`
      );
    }
    return (
      `You are an expert bilingual translator from ${sourceLang} to ${targetLang}. ` +
      `Mode: ${mode}. Preserve natural grammar, register, idiomatic accuracy, and exact punctuation marks (पूर्ण विराम ।, अर्ध विराम ;, अल्प विराम ,, प्रश्नवाचक ?, विस्मयादिबोधक !). Output ONLY the translated text.`
    );
  }

  /**
   * Assembles the optimized prompt configuration based on input complexity.
   */
  public static prepareOptimizedPrompt(
    text: string,
    sourceLang: string,
    targetLang: string,
    options: TranslationPipelineOptions = {}
  ): {
    systemInstruction: string;
    userContent: string;
    promptType: PromptType;
    estimatedInputTokens: number;
  } {
    const threshold = options.maxWordThreshold || PromptPruningEngine.DEFAULT_SHORT_PHRASE_THRESHOLD;
    const isShort = PromptPruningEngine.isShortConversationalInput(text, threshold);

    if (isShort) {
      const systemInstruction = PromptPruningEngine.buildMinimalSystemPrompt(sourceLang, targetLang);
      const userContent = text.trim();
      // Estimated: system (~25 tokens) + user words (~1.5 tokens/word) + overhead (~5) = ~32-40 tokens total!
      const estimatedInputTokens = Math.max(15, Math.ceil(systemInstruction.length / 4) + Math.ceil(userContent.length / 3));

      return {
        systemInstruction,
        userContent,
        promptType: 'minimal_pruned',
        estimatedInputTokens
      };
    }

    // Complex input: Use pedagogical prompt
    const systemInstruction = PromptPruningEngine.buildFullPedagogicalSystemPrompt(
      sourceLang,
      targetLang,
      options.translationMode || 'General'
    );
    const userContent = `Translate the following text into ${targetLang}:\n"${text.trim()}"`;
    const estimatedInputTokens = Math.ceil(systemInstruction.length / 3.8) + Math.ceil(userContent.length / 3.2);

    return {
      systemInstruction,
      userContent,
      promptType: 'full_pedagogical',
      estimatedInputTokens
    };
  }
}

// ============================================================================
// 6. TranslationRouter Wrapper & 3-Tier Pipeline Execution
// ============================================================================

export class TranslationRouter {
  private localDB: IndexedDBTranslationCache;
  private inFlightRequests = new Map<string, Promise<TranslationPipelineResult>>();

  constructor(localDB: IndexedDBTranslationCache = localDBTranslationCache) {
    this.localDB = localDB;
  }

  /**
   * Main Pipeline Execution Method
   */
  public async route(
    text: string,
    sourceLang: string,
    targetLang: string,
    options: TranslationPipelineOptions = {}
  ): Promise<TranslationPipelineResult> {
    const startTime = performance.now();
    const cleanText = (text || '').trim();

    // 0. Empty input guard
    if (!cleanText) {
      return {
        translatedText: '',
        source: 'tier1_local_db',
        cacheHit: true,
        latencyMs: 0,
        inputTokens: 0,
        outputTokens: 0,
        costSavedUsd: 0,
        promptType: 'zero_token_local',
        model: 'zero-token-local-db',
        sourceLang,
        targetLang,
        wordCount: 0,
        tier: 1
      };
    }

    const wordCount = countWords(cleanText);
    const dedupKey = buildCacheKey(sourceLang, targetLang, cleanText);

    // ========================================================================
    // TIER 1: LOCAL DB INTERCEPTOR (Zero Cost, <1ms, 0 Tokens)
    // ========================================================================
    if (!options.bypassCache) {
      // 1. Check L1 Memory (Instant <0.05ms) & IndexedDB (<1ms)
      const cachedTranslation = await this.localDB.get(sourceLang, targetLang, cleanText);

      if (cachedTranslation) {
        const latencyMs = Number((performance.now() - startTime).toFixed(2));
        const isSantali = normalizeLang(targetLang) === 'santali';
        const finalOutput = isSantali
          ? SantaliZeroErrorEngine.repairTranslation(cachedTranslation, targetLang, cleanText)
          : cachedTranslation;

        if (!isSantali || isPureSantaliOutput(finalOutput, cleanText)) {
          // Estimated tokens saved compared to an unoptimized API call
          const savedInputTokens = wordCount <= 6 ? 35 : 220;
          const savedOutputTokens = Math.max(5, wordCount * 2);
          const costSavedUsd = calculateSavedCostUsd(savedInputTokens, savedOutputTokens);

          // Record Telemetry
          tokenTelemetry.record({
            sourceText: cleanText,
            translatedText: finalOutput,
            sourceLang,
            targetLang,
            translationSource: 'exact_cache',
            cacheHit: true,
            inputTokens: 0,
            outputTokens: 0,
            latencyMs,
            model: 'tier1-indexeddb-interceptor'
          });

          return {
            translatedText: finalOutput,
            source: 'tier1_local_db',
            cacheHit: true,
            latencyMs,
            inputTokens: 0,
            outputTokens: 0,
            costSavedUsd,
            promptType: 'zero_token_local',
            model: 'tier1-indexeddb-interceptor',
            sourceLang,
            targetLang,
            wordCount,
            tier: 1
          };
        }
      }

      // 2. Check Fast Translation Memory (Tier 2 Local Store - 0 Tokens, <1ms)
      const direction = normalizeLang(sourceLang) === 'santali' ? 'sa_to_hi' : 'hi_to_sa';
      const fastTmDetails = fastTM.lookupDetails(cleanText, direction);
      if (fastTmDetails && fastTmDetails.status !== 'needs_reevaluation' && fastTmDetails.confidence >= 0.7) {
        const latencyMs = Number((performance.now() - startTime).toFixed(2));
        const isSantali = normalizeLang(targetLang) === 'santali';
        const finalOutput = isSantali
          ? SantaliZeroErrorEngine.repairTranslation(fastTmDetails.targetText, targetLang, cleanText)
          : fastTmDetails.targetText;

        if (!isSantali || isPureSantaliOutput(finalOutput, cleanText)) {
          const savedInputTokens = wordCount <= 6 ? 35 : 220;
          const savedOutputTokens = Math.max(5, wordCount * 2);
          const costSavedUsd = calculateSavedCostUsd(savedInputTokens, savedOutputTokens);

          // Write-through to L1/IndexedDB for persistent speed
          this.localDB.set(sourceLang, targetLang, cleanText, finalOutput, 'fast_tm_tier2').catch(() => {});

          tokenTelemetry.record({
            sourceText: cleanText,
            translatedText: finalOutput,
            sourceLang,
            targetLang,
            translationSource: 'local_tm',
            cacheHit: false,
            inputTokens: 0,
            outputTokens: 0,
            latencyMs,
            model: fastTmDetails.verified ? 'fast-tm-verified-high-confidence' : 'fast-tm-tier2'
          });

          return {
            translatedText: finalOutput,
            source: 'tier1_local_db',
            cacheHit: true,
            latencyMs,
            inputTokens: 0,
            outputTokens: 0,
            costSavedUsd,
            promptType: 'zero_token_local',
            model: fastTmDetails.verified ? 'fast-tm-verified-high-confidence' : 'fast-tm-tier2',
            sourceLang,
            targetLang,
            wordCount,
            tier: 1
          };
        }
      }
    }

    // ========================================================================
    // DEDUPLICATION: Prevent duplicate concurrent in-flight API requests
    // ========================================================================
    if (this.inFlightRequests.has(dedupKey)) {
      return this.inFlightRequests.get(dedupKey)!;
    }

    // ========================================================================
    // TIER 2: API CALL WITH DYNAMIC PROMPT PRUNING (Cost Minimal)
    // ========================================================================
    const executionPromise = (async (): Promise<TranslationPipelineResult> => {
      try {
        // Pre-API check: Ensure local store doesn't already satisfy this before sending tokens
        const dir = normalizeLang(sourceLang) === 'santali' ? 'sa_to_hi' : 'hi_to_sa';
        const isSantaliTarget = normalizeLang(targetLang) === 'santali';
        const lateTmHit = fastTM.lookup(cleanText, dir);
        if (lateTmHit && !options.bypassCache) {
          const finalOutput = isSantaliTarget
            ? SantaliZeroErrorEngine.repairTranslation(lateTmHit, targetLang, cleanText)
            : lateTmHit;
          if (!isSantaliTarget || isPureSantaliOutput(finalOutput, cleanText)) {
            return {
              translatedText: finalOutput,
              source: 'tier1_local_db',
              cacheHit: true,
              latencyMs: Number((performance.now() - startTime).toFixed(2)),
              inputTokens: 0,
              outputTokens: 0,
              costSavedUsd: calculateSavedCostUsd(35, 10),
              promptType: 'zero_token_local',
              model: 'fast-tm-pre-api-check',
              sourceLang,
              targetLang,
              wordCount,
              tier: 1
            };
          }
        }

        const { systemInstruction, userContent, promptType, estimatedInputTokens } =
          PromptPruningEngine.prepareOptimizedPrompt(cleanText, sourceLang, targetLang, options);

        // Get AI Client instance safely
        const aiClient = options.getAI ? options.getAI() : createGeminiClient();

        let rawOutput = '';
        let actualInputTokens = estimatedInputTokens;
        let actualOutputTokens = Math.max(4, wordCount * 2);

        const requestConfig = {
          model: 'gemini-3.8-flash',
          contents: [{ role: 'user', parts: [{ text: userContent }] }],
          config: {
            systemInstruction,
            temperature: 0.1,
            maxOutputTokens: Math.max(64, wordCount * 8),
          }
        };

        if (options.onChunk && typeof aiClient.models?.generateContentStream === 'function') {
          // Streaming mode with live chunk callback
          const stream = await aiClient.models.generateContentStream(requestConfig);
          for await (const chunk of stream) {
            if (chunk.text) {
              rawOutput += chunk.text;
              const cleanChunk = rawOutput
                .replace(/<reasoning>[\s\S]*?(?:<\/reasoning>|$)/g, '')
                .replace(/\[END_OF_TRANSLATION\]/g, '')
                .trim();
              options.onChunk(cleanChunk);
            }
            if (chunk.usage) {
              if (chunk.usage.promptTokenCount) actualInputTokens = chunk.usage.promptTokenCount;
              if (chunk.usage.candidatesTokenCount) actualOutputTokens = chunk.usage.candidatesTokenCount;
            }
          }
        } else {
          // Unary mode
          const response = await aiClient.models.generateContent(requestConfig);
          rawOutput = response.text || '';
          if (response.usage) {
            if (response.usage.promptTokenCount) actualInputTokens = response.usage.promptTokenCount;
            if (response.usage.candidatesTokenCount) actualOutputTokens = response.usage.candidatesTokenCount;
          }
        }

        // Clean output
        const cleanedTranslation = rawOutput
          .replace(/<reasoning>[\s\S]*?(?:<\/reasoning>|$)/g, '')
          .replace(/\[END_OF_TRANSLATION\]/g, '')
          .replace(/^["']|["']$/g, '') // Strip wrapping quotes
          .trim();

        const isHindiTarget = normalizeLang(targetLang) === 'hindi';
        let finalTranslatedText = isSantaliTarget
          ? SantaliZeroErrorEngine.repairTranslation(cleanedTranslation, targetLang, cleanText)
          : cleanedTranslation;

        if (isSantaliTarget && !isPureSantaliOutput(finalTranslatedText, cleanText)) {
          const holisticFallback = SantaliZeroErrorEngine.repairTranslation(
            enforceHolisticSantaliGrammar(cleanText, (w) => fastTM.lookup(w, 'hi_to_sa')),
            targetLang,
            cleanText
          );
          if (holisticFallback && isPureSantaliOutput(holisticFallback, cleanText)) {
            finalTranslatedText = holisticFallback;
            options.onChunk?.(finalTranslatedText);
          }
        } else if (isHindiTarget && !isPureHindiOutput(finalTranslatedText, cleanText)) {
          const holisticHindiFallback = enforceHolisticSantaliToHindiGrammar(
            cleanText,
            (w) => fastTM.lookup(w, 'sa_to_hi')
          );
          if (holisticHindiFallback && isPureHindiOutput(holisticHindiFallback, cleanText)) {
            finalTranslatedText = holisticHindiFallback;
            options.onChunk?.(finalTranslatedText);
          }
        }

        const latencyMs = Number((performance.now() - startTime).toFixed(2));
        const pipelineSource: PipelineSource = promptType === 'minimal_pruned'
          ? 'tier2_api_pruned'
          : 'tier2_api_full';

        // ====================================================================
        // TIER 3: WRITE-THROUGH DYNAMIC CACHE (Self-Learning)
        // ====================================================================
        // Automatically save [Source Text : Translated Text] pair back into Local DB
        if (finalTranslatedText) {
          // Asynchronous write-through (does not block returning to caller)
          this.localDB.set(
            sourceLang,
            targetLang,
            cleanText,
            finalTranslatedText,
            `tier2_${promptType}`
          ).catch(err => {
            console.warn('[Tier 3 Dynamic Cache] Write-through persistence warning:', err);
          });
          const dir = normalizeLang(sourceLang) === 'santali' ? 'sa_to_hi' : 'hi_to_sa';
          fastTM.set(cleanText, finalTranslatedText, dir, 0.85, false);
        }

        // Record Telemetry
        tokenTelemetry.record({
          sourceText: cleanText,
          translatedText: finalTranslatedText,
          sourceLang,
          targetLang,
          translationSource: 'gemini_flash',
          cacheHit: false,
          inputTokens: actualInputTokens,
          outputTokens: actualOutputTokens,
          latencyMs,
          model: 'gemini-3.8-flash'
        });

        return {
          translatedText: finalTranslatedText,
          source: pipelineSource,
          cacheHit: false,
          latencyMs,
          inputTokens: actualInputTokens,
          outputTokens: actualOutputTokens,
          costSavedUsd: 0,
          promptType,
          model: 'gemini-3.8-flash',
          sourceLang,
          targetLang,
          wordCount,
          tier: 2
        };
      } finally {
        this.inFlightRequests.delete(dedupKey);
      }
    })();

    this.inFlightRequests.set(dedupKey, executionPromise);
    return executionPromise;
  }
}

// Singleton Router Instance
export const translationRouter = new TranslationRouter(localDBTranslationCache);

// ============================================================================
// 7. Exported `routeTranslation` Function (Supports Overloaded Signatures)
// ============================================================================

/**
 * High-performance 3-Tier Zero-Cost Translation Router
 * Signature 1: routeTranslation(text, sourceLang, targetLang, options?)
 * Signature 2: routeTranslation(paramsObject)
 */
export async function routeTranslation(
  text: string,
  sourceLang: string,
  targetLang: string,
  options?: TranslationPipelineOptions
): Promise<TranslationPipelineResult>;
export async function routeTranslation(
  params: TranslationPipelineParams
): Promise<TranslationPipelineResult>;
export async function routeTranslation(
  textOrParams: string | TranslationPipelineParams,
  maybeSourceLang?: string,
  maybeTargetLang?: string,
  maybeOptions?: TranslationPipelineOptions
): Promise<TranslationPipelineResult> {
  if (typeof textOrParams === 'string') {
    const text = textOrParams;
    const sourceLang = maybeSourceLang || 'Hindi';
    const targetLang = maybeTargetLang || 'Santali (Devanagari)';
    const options = maybeOptions || {};
    return translationRouter.route(text, sourceLang, targetLang, options);
  }

  const { text, sourceLang, targetLang, ...restOptions } = textOrParams;
  return translationRouter.route(text, sourceLang, targetLang, restOptions);
}
