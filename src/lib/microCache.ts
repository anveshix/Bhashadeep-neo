// Microsecond Translation Cache & Instant Pre-Match Engine
import { initialDictionary } from '../data/dictionary';
import { NCERT_BHASHA_SANGAM_CONVERSATIONS, SANTALI_SENTENCE_MATRIX_35 } from '../data/santaliGrammarContext';

class MicroCacheEngine {
  private cache = new Map<string, string>();
  private userEntries = new Map<string, string>();
  private STORAGE_KEY = 'miru_micro_cache_v3';
  private LEGACY_STORAGE_KEY = 'miru_micro_cache_v2';
  private MAX_PERSISTED_USER_ENTRIES = 300;
  private persistTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.preSeedDataset();
    this.loadFromStorage();
  }

  private normalizeLang(lang: string): string {
    const l = (lang || '').trim().toLowerCase();
    if (l.includes('hindi') || l === 'hi' || l === 'hi-in') return 'hindi';
    if (l.includes('santali') || l === 'sa' || l === 'sat') return 'santali';
    if (l.includes('english') || l === 'en' || l === 'en-in') return 'english';
    return l;
  }

  private normalizeText(text: string): string {
    return (text || '').trim().toLowerCase().replace(/[।.,!?]+$/g, '').trim();
  }

  private getCacheKey(sourceLang: string, targetLang: string, text: string): string {
    return `${this.normalizeLang(sourceLang)}_${this.normalizeLang(targetLang)}_${this.normalizeText(text)}`;
  }

  private loadFromStorage() {
    try {
      if (typeof window === 'undefined') return;
      // Purge bloated legacy 3,000-entry cache that duplicated static dictionary entries
      localStorage.removeItem(this.LEGACY_STORAGE_KEY);
      const stored = localStorage.getItem(this.STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        const entries = Object.entries(parsed).slice(-this.MAX_PERSISTED_USER_ENTRIES);
        entries.forEach(([k, v]) => {
          if (typeof v === 'string') {
            this.userEntries.set(k, v);
            this.cache.set(k, v);
          }
        });
      }
    } catch {
      // Ignore corrupt cache and start clean
    }
  }

  private schedulePersist() {
    if (typeof window === 'undefined') return;
    if (this.persistTimer) clearTimeout(this.persistTimer);
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      try {
        const obj: Record<string, string> = {};
        const entries = Array.from(this.userEntries.entries()).slice(-this.MAX_PERSISTED_USER_ENTRIES);
        entries.forEach(([k, v]) => { obj[k] = v; });
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(obj));
      } catch {
        // Ignore storage quota errors
      }
    }, 1000);
  }

  private preSeedDataset() {
    // 1. Pre-seed dictionary entries
    initialDictionary.forEach(entry => {
      if (entry.santali_deva && Array.isArray(entry.hindi)) {
        entry.hindi.forEach(hWord => {
          if (!hWord) return;
          const cleanH = hWord.trim();
          const cleanS = entry.santali_deva.trim();

          this.cache.set(this.getCacheKey('hindi', 'santali', cleanH), cleanS);
          this.cache.set(this.getCacheKey('santali', 'hindi', cleanS), cleanH);
        });
      }
    });

    // 2. Pre-seed NCERT Bhasha Sangam standard conversations
    NCERT_BHASHA_SANGAM_CONVERSATIONS.forEach(c => {
      if (c.hindi && c.santaliDeva) {
        this.cache.set(this.getCacheKey('hindi', 'santali', c.hindi), c.santaliDeva);
        this.cache.set(this.getCacheKey('santali', 'hindi', c.santaliDeva), c.hindi);
      }
    });

    // 3. Pre-seed Sentence Matrix
    SANTALI_SENTENCE_MATRIX_35.forEach(m => {
      if (m.hindi && m.santaliRoman) {
        this.cache.set(this.getCacheKey('hindi', 'santali', m.hindi), m.santaliRoman);
      }
    });

    // 4. Common conversational greetings
    const commonPhrases: [string, string][] = [
      ['नमस्ते', 'जोहार'],
      ['नमस्कार', 'जोहार'],
      ['प्रणाम', 'जोहार'],
      ['आप कैसे हैं', 'चेलेका मेनामेया?'],
      ['आप कैसे हैं?', 'चेलेका मेनामेया?'],
      ['तुम कैसे हो', 'चेलेका मेनामेया?'],
      ['तुम कैसे हो?', 'चेलेका मेनामेया?'],
      ['मैं ठीक हूँ', 'इञ नापाय गे मेनाञा'],
      ['तुम्हारा नाम क्या है', 'आमाः ञुतुम चेत्?'],
      ['तुम्हारा नाम क्या है?', 'आमाः ञुतुम चेत्?'],
      ['आपका नाम क्या है', 'आमाः ञुतुम चेत्?'],
      ['आपका नाम क्या है?', 'आमाः ञुतुम चेत्?'],
      ['धन्यवाद', 'सराहाओ'],
      ['बहुत धन्यवाद', 'आदि आदि सराहाओ'],
      ['शुभ रात्रि', 'नापाय निंदा'],
      ['शुभ प्रभात', 'नापाय सेताः'],
      ['सुप्रभात', 'नापाय सेताः'],
      ['पानी पियो', 'दाः ञूँ मे'],
      ['खाना खाओ', 'दाका जोम मे'],
      ['यहाँ आओ', 'नोडे हिजुः मे'],
      ['वहाँ जाओ', 'हांडे सेनः मे'],
      ['घर चलो', 'ओड़ाः चालाः मे'],
      ['बैठो', 'दुब मे'],
      ['हाँ', 'हेँ'],
      ['नहीं', 'बाङ']
    ];

    commonPhrases.forEach(([h, s]) => {
      this.cache.set(this.getCacheKey('hindi', 'santali', h), s);
      this.cache.set(this.getCacheKey('santali', 'hindi', s), h);
    });
  }

  public get(sourceLang: string, targetLang: string, text: string): string | null {
    if (!text || !text.trim()) return null;
    const clean = text.trim();

    // Direct key lookup
    const key = this.getCacheKey(sourceLang, targetLang, clean);
    if (this.cache.has(key)) return this.cache.get(key)!;

    // If source is auto-detect or ambiguous, try Hindi -> Santali then Santali -> Hindi
    const normSource = this.normalizeLang(sourceLang);
    if (normSource.includes('auto')) {
      const hKey = this.getCacheKey('hindi', 'santali', clean);
      if (this.cache.has(hKey)) return this.cache.get(hKey)!;

      const sKey = this.getCacheKey('santali', 'hindi', clean);
      if (this.cache.has(sKey)) return this.cache.get(sKey)!;
    }

    return null;
  }

  public set(sourceLang: string, targetLang: string, text: string, translation: string): void {
    if (!text || !translation || !text.trim() || !translation.trim()) return;
    const cleanText = text.trim();
    const cleanTrans = translation.trim();

    const key = this.getCacheKey(sourceLang, targetLang, cleanText);
    const normKey = this.getCacheKey(sourceLang, targetLang, this.normalizeText(cleanText));
    this.cache.set(key, cleanTrans);
    this.cache.set(normKey, cleanTrans);
    this.userEntries.set(normKey, cleanTrans);

    // Keep userEntries bounded in memory as well
    if (this.userEntries.size > this.MAX_PERSISTED_USER_ENTRIES) {
      const oldestKey = this.userEntries.keys().next().value;
      if (oldestKey !== undefined) this.userEntries.delete(oldestKey);
    }

    this.schedulePersist();
  }

  public delete(sourceLang: string, targetLang: string, text: string): void {
    if (!text) return;
    const clean = text.trim();
    const key = this.getCacheKey(sourceLang, targetLang, clean);
    const normKey = this.getCacheKey(sourceLang, targetLang, this.normalizeText(clean));
    this.cache.delete(key);
    this.cache.delete(normKey);
    this.userEntries.delete(key);
    this.userEntries.delete(normKey);
    this.schedulePersist();
  }

  public size(): number {
    return this.cache.size;
  }

  public clear(): void {
    this.cache.clear();
    this.userEntries.clear();
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    try {
      if (typeof window !== 'undefined') {
        localStorage.removeItem(this.STORAGE_KEY);
        localStorage.removeItem(this.LEGACY_STORAGE_KEY);
      }
    } catch {}
    this.preSeedDataset();
  }
}

export const microCache = new MicroCacheEngine();
