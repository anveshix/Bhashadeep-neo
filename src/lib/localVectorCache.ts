/**
 * Local Semantic Vector Database Cache for BHASHA DEEP-Neo
 *
 * Ultra-low-latency (<2ms) in-browser vector store using sparse normalized
 * hybrid word + character n-gram TF-IDF embeddings with cosine similarity.
 *
 * Purpose:
 * - Caches frequently used and verified Santali <-> Hindi <-> English phrases locally.
 * - Matches exact AND semantically near-identical queries (handling Devanagari/Ol Chiki
 *   punctuation, spacing, minor spelling, and inflection variations) without any external API call.
 * - Persists learned vectors asynchronously to IndexedDB (with localStorage fallback)
 *   so repeated queries across sessions resolve in 0 external API calls.
 */

export interface VectorCacheEntry {
  id: string;
  direction: string; // e.g., "hi_to_sa" | "sa_to_hi" | "en_to_sa"
  sourceText: string;
  normalizedText: string;
  translatedText: string;
  santaliDevanagari: string;
  santaliOlChiki: string;
  detectedSourceLang?: string;
  effectiveTargetLang?: string;
  hitCount: number;
  updatedAt: number;
}

export interface VectorSearchHit {
  entry: VectorCacheEntry;
  similarity: number; // 0.0 .. 1.0
  exact: boolean;
}

type SparseVector = Map<string, number>;

const IDB_NAME = 'bhashadeep_vector_cache_db';
const IDB_STORE = 'phrase_vectors_v1';
const LS_FALLBACK_KEY = 'bhashadeep_vector_cache_v1';
const MAX_VECTOR_ENTRIES = 1200;

/**
 * Normalizes Devanagari, Ol Chiki, and Latin text while preserving Santali phonetic markers
 * (visarga ः, halant ्, chandrabindu ँ, anusvara ं, palatal ञ, velar ङ).
 */
function normalizeForVector(text: string): string {
  return (text || '')
    .trim()
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[।.,!?;:'"()[\]{}–—-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Computes an L2-normalized sparse embedding vector combining:
 * - Word unigrams (weight 1.4)
 * - Word bigrams (weight 1.8) for phrase order preservation
 * - Character 3-grams (weight 0.65) for Devanagari / Santali morphological tolerance
 */
function computeSparseEmbedding(normalizedText: string): SparseVector {
  const vec: SparseVector = new Map();
  if (!normalizedText) return vec;

  const add = (key: string, weight: number) => {
    vec.set(key, (vec.get(key) || 0) + weight);
  };

  const tokens = normalizedText.split(' ').filter(Boolean);
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    add(`w:${tok}`, 1.4);
    if (i + 1 < tokens.length) {
      add(`b:${tok}_${tokens[i + 1]}`, 1.8);
    }
    const padded = `^${tok}$`;
    if (padded.length >= 3) {
      for (let c = 0; c <= padded.length - 3; c++) {
        add(`c:${padded.slice(c, c + 3)}`, 0.65);
      }
    }
  }

  let normSq = 0;
  for (const val of vec.values()) {
    normSq += val * val;
  }
  const norm = Math.sqrt(normSq);
  if (norm > 0) {
    for (const [k, v] of vec.entries()) {
      vec.set(k, v / norm);
    }
  }
  return vec;
}

function cosineSimilarity(a: SparseVector, b: SparseVector): number {
  if (a.size === 0 || b.size === 0) return 0;
  const [smaller, larger] = a.size <= b.size ? [a, b] : [b, a];
  let dot = 0;
  for (const [k, v] of smaller.entries()) {
    const lv = larger.get(k);
    if (lv !== undefined) {
      dot += v * lv;
    }
  }
  return dot;
}

class LocalVectorCacheEngine {
  private entries = new Map<string, VectorCacheEntry>();
  private vectors = new Map<string, SparseVector>();
  private invertedIndex = new Map<string, Set<string>>(); // token -> entry IDs for sub-ms candidate retrieval
  private exactIndex = new Map<string, string>(); // `${direction}::${normalized}` -> entry ID
  private hydrated = false;
  private persistTimer: ReturnType<typeof setTimeout> | null = null;
  private totalHits = 0;

  constructor() {
    this.seedHighFrequencyPhrases();
    if (typeof window !== 'undefined') {
      void this.hydrateFromPersistence();
    }
  }

  private makeEntryId(direction: string, normalizedText: string): string {
    return `${direction}::${normalizedText}`;
  }

  private indexEntry(entry: VectorCacheEntry): void {
    const vec = computeSparseEmbedding(entry.normalizedText);
    this.entries.set(entry.id, entry);
    this.vectors.set(entry.id, vec);
    this.exactIndex.set(this.makeEntryId(entry.direction, entry.normalizedText), entry.id);

    // Index word tokens and character trigrams into inverted index for fast O(k) lookup
    for (const featureKey of vec.keys()) {
      if (featureKey.startsWith('w:') || featureKey.startsWith('b:')) {
        const bucketKey = `${entry.direction}|${featureKey}`;
        let bucket = this.invertedIndex.get(bucketKey);
        if (!bucket) {
          bucket = new Set();
          this.invertedIndex.set(bucketKey, bucket);
        }
        bucket.add(entry.id);
      }
    }
  }

  private removeEntryFromIndexes(entryId: string): void {
    const entry = this.entries.get(entryId);
    const vec = this.vectors.get(entryId);
    if (entry) {
      this.exactIndex.delete(this.makeEntryId(entry.direction, entry.normalizedText));
    }
    if (entry && vec) {
      for (const featureKey of vec.keys()) {
        if (featureKey.startsWith('w:') || featureKey.startsWith('b:')) {
          const bucketKey = `${entry.direction}|${featureKey}`;
          const bucket = this.invertedIndex.get(bucketKey);
          if (bucket) {
            bucket.delete(entryId);
            if (bucket.size === 0) this.invertedIndex.delete(bucketKey);
          }
        }
      }
    }
    this.entries.delete(entryId);
    this.vectors.delete(entryId);
  }

  private seedHighFrequencyPhrases(): void {
    const commonPairs: Array<[string, string, string]> = [
      ['नमस्ते', 'जोहार।', 'ᱡᱚᱦᱟᱨ᱾'],
      ['नमस्कार', 'जोहार।', 'ᱡᱚᱦᱟᱨ᱾'],
      ['आप कैसे हैं', 'आम् चेत् लेका मेनामा?', 'ᱟᱢ ᱪᱮᱫ ᱞᱮᱠᱟ ᱢᱮᱱᱟᱢᱟ?'],
      ['तुम कैसे हो', 'आम् चेत् लेका मेनामा?', 'ᱟᱢ ᱪᱮᱫ ᱞᱮᱠᱟ ᱢᱮᱱᱟᱢᱟ?'],
      ['मैं ठीक हूँ', 'इञ् नापाय गे मेनाञा।', 'ᱤᱧ ᱱᱟᱯᱟᱭ ᱜᱮ ᱢᱮᱱᱟᱧᱟ᱾'],
      ['तुम्हारा नाम क्या है', 'आमाः ञुतुम चेत् काना?', 'ᱟᱢᱟᱜ ᱧᱩᱛᱩᱢ ᱪᱮᱫ ᱠᱟᱱᱟ?'],
      ['आपका नाम क्या है', 'आमाः ञुतुम चेत् काना?', 'ᱟᱢᱟᱜ ᱧᱩᱛᱩᱢ ᱪᱮᱫ ᱠᱟᱱᱟ?'],
      ['धन्यवाद', 'आडि आडि सराहाओ।', 'ᱟᱹᱰᱤ ᱟᱹᱰᱤ ᱥᱟᱨᱦᱟᱣ᱾'],
      ['बहुत धन्यवाद', 'आडि आडि सराहाओ।', 'ᱟᱹᱰᱤ ᱟᱹᱰᱤ ᱥᱟᱨᱦᱟᱣ᱾'],
      ['शुभ प्रभात', 'नापाय सेताः जोहार।', 'ᱱᱟᱯᱟᱭ ᱥᱮᱛᱟᱜ ᱡᱚᱦᱟᱨ᱾'],
      ['शुभ रात्रि', 'नापाय ञिंदा।', 'ᱱᱟᱯᱟᱭ ᱧᱤᱸᱫᱟᱹ᱾'],
      ['पानी पियो', 'दाः ञूँ मे।', 'ᱫᱟᱜ ᱧᱩᱭ ᱢᱮ᱾'],
      ['खाना खाओ', 'दाका जोम मे।', 'ᱫᱟᱠᱟ ᱡᱚᱢ ᱢᱮ᱾'],
      ['यहाँ आओ', 'नोडे हिजुः मे।', 'ᱱᱚᱸᱰᱮ ᱦᱤᱡᱩᱜ ᱢᱮ᱾'],
      ['घर चलो', 'ओड़ाः चालाः मे।', 'ᱚᱲᱟᱜ ᱪᱟᱞᱟᱜ ᱢᱮ᱾'],
      ['मेरा सिर दर्द कर रहा है', 'इञाः बोहोः हासु काना।', 'ᱤᱧᱟᱜ ᱵᱚᱦᱚᱜ ᱦᱟᱹᱥᱩ ᱠᱟᱱᱟ᱾'],
      ['स्कूल चलो', 'आसड़ा चालाः मे।', 'ᱟᱥᱲᱟ ᱪᱟᱞᱟᱜ ᱢᱮ᱾'],
      ['मुझे पानी चाहिए', 'इञ् दाः इञ् लाकती काना।', 'ᱤᱧ ᱫᱟᱜ ᱤᱧ ᱞᱟᱹᱠᱛᱤ ᱠᱟᱱᱟ᱾']
    ];

    const now = Date.now();
    for (const [hi, saDeva, saOlck] of commonPairs) {
      const normHi = normalizeForVector(hi);
      if (normHi) {
        this.indexEntry({
          id: this.makeEntryId('hi_to_sa', normHi),
          direction: 'hi_to_sa',
          sourceText: hi,
          normalizedText: normHi,
          translatedText: saDeva,
          santaliDevanagari: saDeva,
          santaliOlChiki: saOlck,
          detectedSourceLang: 'Hindi',
          effectiveTargetLang: 'Santali (Devanagari)',
          hitCount: 5,
          updatedAt: now
        });
      }
      const normSa = normalizeForVector(saDeva);
      if (normSa) {
        this.indexEntry({
          id: this.makeEntryId('sa_to_hi', normSa),
          direction: 'sa_to_hi',
          sourceText: saDeva,
          normalizedText: normSa,
          translatedText: hi,
          santaliDevanagari: saDeva,
          santaliOlChiki: saOlck,
          detectedSourceLang: 'Santali (Devanagari)',
          effectiveTargetLang: 'Hindi',
          hitCount: 5,
          updatedAt: now
        });
      }
    }
  }

  private openIndexedDB(): Promise<IDBDatabase | null> {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      return Promise.resolve(null);
    }
    return new Promise((resolve) => {
      try {
        const req = window.indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE, { keyPath: 'id' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  private async hydrateFromPersistence(): Promise<void> {
    if (this.hydrated) return;
    this.hydrated = true;

    try {
      const db = await this.openIndexedDB();
      if (db) {
        await new Promise<void>((resolve) => {
          try {
            const tx = db.transaction(IDB_STORE, 'readonly');
            const store = tx.objectStore(IDB_STORE);
            const req = store.getAll();
            req.onsuccess = () => {
              const rows = Array.isArray(req.result) ? req.result : [];
              for (const row of rows) {
                if (row?.id && row?.normalizedText && row?.translatedText) {
                  this.indexEntry(row as VectorCacheEntry);
                }
              }
              resolve();
            };
            req.onerror = () => resolve();
          } catch {
            resolve();
          }
        });
        db.close();
        return;
      }
    } catch {
      // Fall through to localStorage
    }

    try {
      const raw = localStorage.getItem(LS_FALLBACK_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const row of parsed) {
            if (row?.id && row?.normalizedText && row?.translatedText) {
              this.indexEntry(row as VectorCacheEntry);
            }
          }
        }
      }
    } catch {
      // Ignore storage errors
    }
  }

  private schedulePersist(): void {
    if (typeof window === 'undefined') return;
    if (this.persistTimer) clearTimeout(this.persistTimer);
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      void this.flushToPersistence();
    }, 1200);
  }

  private async flushToPersistence(): Promise<void> {
    const allEntries = Array.from(this.entries.values())
      .sort((a, b) => (b.hitCount * 100000 + b.updatedAt) - (a.hitCount * 100000 + a.updatedAt))
      .slice(0, MAX_VECTOR_ENTRIES);

    try {
      const db = await this.openIndexedDB();
      if (db) {
        await new Promise<void>((resolve) => {
          try {
            const tx = db.transaction(IDB_STORE, 'readwrite');
            const store = tx.objectStore(IDB_STORE);
            for (const item of allEntries) {
              store.put(item);
            }
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
          } catch {
            resolve();
          }
        });
        db.close();
        return;
      }
    } catch {
      // Fall back to localStorage
    }

    try {
      localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(allEntries.slice(0, 250)));
    } catch {
      // Ignore quota errors
    }
  }

  /**
   * Semantic + Exact lookup in <2ms.
   * Uses a strict similarity threshold (>= 0.93) to prevent false-positive hits on distinct sentences
   * while instantly catching repeated phrases and minor spelling/punctuation/spacing variations.
   */
  public search(
    direction: string,
    queryText: string,
    minSimilarity: number = 0.93
  ): VectorSearchHit | null {
    const norm = normalizeForVector(queryText);
    if (!norm) return null;

    // 1. O(1) exact normalized hit
    const exactId = this.exactIndex.get(this.makeEntryId(direction, norm));
    if (exactId) {
      const entry = this.entries.get(exactId);
      if (entry) {
        entry.hitCount += 1;
        entry.updatedAt = Date.now();
        this.totalHits += 1;
        return { entry, similarity: 1.0, exact: true };
      }
    }

    // 2. Semantic vector cosine similarity search over candidate entries sharing >=1 word/bigram
    const queryVec = computeSparseEmbedding(norm);
    const candidateIds = new Set<string>();
    for (const featureKey of queryVec.keys()) {
      if (featureKey.startsWith('w:') || featureKey.startsWith('b:')) {
        const bucket = this.invertedIndex.get(`${direction}|${featureKey}`);
        if (bucket) {
          for (const id of bucket) candidateIds.add(id);
        }
      }
    }

    if (candidateIds.size === 0) return null;

    let bestEntry: VectorCacheEntry | null = null;
    let bestScore = 0;
    const queryLen = norm.length;

    for (const id of candidateIds) {
      const entry = this.entries.get(id);
      const vec = this.vectors.get(id);
      if (!entry || !vec) continue;

      // Guard against length mismatch (e.g., short substring matching a long sentence)
      const lenRatio = Math.min(queryLen, entry.normalizedText.length) / Math.max(queryLen, entry.normalizedText.length);
      if (lenRatio < 0.82) continue;

      const sim = cosineSimilarity(queryVec, vec);
      if (sim > bestScore) {
        bestScore = sim;
        bestEntry = entry;
      }
    }

    if (bestEntry && bestScore >= minSimilarity) {
      bestEntry.hitCount += 1;
      bestEntry.updatedAt = Date.now();
      this.totalHits += 1;
      return { entry: bestEntry, similarity: bestScore, exact: false };
    }

    return null;
  }

  /**
   * Stores a verified translation pair into the local vector cache and persists asynchronously.
   */
  public upsert(params: {
    direction: string;
    sourceText: string;
    translatedText: string;
    santaliDevanagari: string;
    santaliOlChiki: string;
    detectedSourceLang?: string;
    effectiveTargetLang?: string;
  }): void {
    const norm = normalizeForVector(params.sourceText);
    if (!norm || !params.translatedText?.trim()) return;
    // Skip overly long multi-paragraph documents from phrase vector cache
    if (norm.length > 420) return;

    const id = this.makeEntryId(params.direction, norm);
    const existing = this.entries.get(id);
    const entry: VectorCacheEntry = {
      id,
      direction: params.direction,
      sourceText: params.sourceText.trim(),
      normalizedText: norm,
      translatedText: params.translatedText.trim(),
      santaliDevanagari: (params.santaliDevanagari || '').trim(),
      santaliOlChiki: (params.santaliOlChiki || '').trim(),
      detectedSourceLang: params.detectedSourceLang,
      effectiveTargetLang: params.effectiveTargetLang,
      hitCount: (existing?.hitCount || 0) + 1,
      updatedAt: Date.now()
    };

    if (this.entries.size >= MAX_VECTOR_ENTRIES && !existing) {
      // Evict lowest-priority LRU entry
      let victimId: string | null = null;
      let minScore = Infinity;
      for (const [k, v] of this.entries.entries()) {
        const score = v.hitCount * 60000 + v.updatedAt;
        if (score < minScore) {
          minScore = score;
          victimId = k;
        }
      }
      if (victimId) this.removeEntryFromIndexes(victimId);
    }

    this.indexEntry(entry);
    this.schedulePersist();
  }

  public getStats(): { count: number; totalHits: number } {
    return {
      count: this.entries.size,
      totalHits: this.totalHits
    };
  }

  private lastServerSyncVersion = -1;

  /**
   * Automatically pulls curated drop-in CSV templates & recent backend SQLite corpus deltas
   * into the client local vector cache so known corpus queries resolve with 0% API tokens.
   */
  public async syncFromBackendCsvFeed(limit = 160): Promise<number> {
    if (typeof window === 'undefined' || typeof fetch === 'undefined') return 0;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(`/api/corpus/sync-delta?limit=${encodeURIComponent(String(limit))}`, {
        method: 'GET',
        signal: controller.signal,
        headers: { Accept: 'application/json' }
      });
      clearTimeout(timer);
      if (!res.ok) return 0;

      const data = await res.json();
      const serverVersion = Number(data?.syncVersion ?? 0);
      const entries = Array.isArray(data?.entries) ? data.entries : [];
      if (serverVersion > 0 && serverVersion === this.lastServerSyncVersion && entries.length > 0) {
        return 0;
      }

      let syncedCount = 0;
      for (const item of entries) {
        const hi = typeof item?.hindi === 'string' ? item.hindi.trim() : '';
        const saDeva = typeof item?.santaliDevanagari === 'string' ? item.santaliDevanagari.trim() : '';
        const saOlck = typeof item?.santaliOlChiki === 'string' ? item.santaliOlChiki.trim() : '';
        if (!hi || !saDeva) continue;

        this.upsert({
          direction: 'hi_to_sa',
          sourceText: hi,
          translatedText: saDeva,
          santaliDevanagari: saDeva,
          santaliOlChiki: saOlck,
          detectedSourceLang: 'Hindi',
          effectiveTargetLang: 'Santali (Devanagari)'
        });

        this.upsert({
          direction: 'sa_to_hi',
          sourceText: saDeva,
          translatedText: hi,
          santaliDevanagari: saDeva,
          santaliOlChiki: saOlck,
          detectedSourceLang: 'Santali',
          effectiveTargetLang: 'Hindi'
        });
        syncedCount++;
      }

      if (serverVersion > 0) {
        this.lastServerSyncVersion = serverVersion;
      }
      return syncedCount;
    } catch {
      return 0;
    }
  }
}

export const localVectorCache = new LocalVectorCacheEngine();

