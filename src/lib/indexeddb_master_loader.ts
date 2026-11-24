/**
 * Bhasha Deep AI - Unified Master Corpus IndexedDB Storage Engine & Searcher
 * File: indexeddb_master_loader.ts
 * Version: 7.0.0
 * Purpose: Unifies ALL static datasets (Master 5,616 + Expansion 8,745 + Modern 2,000 +
 *          Vocab V3 100 + Offline Corpus + Optimized Vocab + Initial Dictionary) AND
 *          ALL dynamically added words/sentences (Teach AI, Contributions, Bhashini,
 *          Notebook Pipeline, Continual Harness) for both Dictionary and Translator.
 */

import { DictionaryEntry } from '../types';
import { initialDictionary } from '../data/dictionary';
import { OFFLINE_CORPUS_ENTRIES } from '../data/offlineCorpus';
import { optimizedVocabData } from '../data/santali_vocab_optimized';
import {
  NCERT_BHASHA_SANGAM_CONVERSATIONS,
  SANTALI_SENTENCE_MATRIX_35,
  ingestMasterAndExpansionCorpus
} from '../data/santaliGrammarContext';
import vocabV3Data from '../data/santali_vocab_optimized_v3.json';
import modernVocabData from '../data/santali_modern_vocab_2000.json';

export interface MasterCorpusEntry {
  id: string;
  hindi: string;
  santhali_devanagari: string;
  english: string;
  sa_rom?: string;
  pos?: string;
  category?: string;
}

export const unifiedMasterAndExpansionList: MasterCorpusEntry[] = [];
const seenEntryIds = new Set<string>();
const seenPairKeys = new Set<string>();
let loadPromise: Promise<MasterCorpusEntry[]> | null = null;
let onMasterEntryAddedCallback: ((entries: MasterCorpusEntry[]) => void) | null = null;

export function setOnMasterEntryAdded(cb: (entries: MasterCorpusEntry[]) => void): void {
  onMasterEntryAddedCallback = cb;
}

/**
 * Strips artificial corpus numbering prefixes like "पदबंध 2:", "वाक्यांश 2:", "क्रमांक 501:", "संख्या 501:", "Phrase 2:", "Ref 501:"
 */
export function stripCorpusPrefix(text: string): string {
  if (!text) return '';
  return text
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, '')
    .replace(/^(?:पदबंध|वाक्यांश|क्रमांक|संख्या|मुहावरा|संथाली मुहावरा|नियम|उदाहरण|Phrase|Ref|Rule|Sentence)\s*\d*\s*[:：\-–—]\s*/i, '')
    .trim();
}

/**
 * Strips parenthetical metadata notes like "(वेरिएंट 381)", "(ग्राम पंचायत शब्द)", "(Arithmetic)"
 */
export function stripParentheticalNotes(text: string): string {
  if (!text) return '';
  return stripCorpusPrefix(text)
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts all clean lookup variants from a Hindi, Santali, or English corpus string
 */
export function extractAllLookupVariants(rawText: string): string[] {
  if (!rawText) return [];
  const variants = new Set<string>();

  const clean = rawText.trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g, '').trim();
  if (!clean) return [];
  variants.add(clean);

  const noPrefix = stripCorpusPrefix(clean);
  if (noPrefix) variants.add(noPrefix);

  const noParens = stripParentheticalNotes(clean);
  if (noParens && noParens.length >= 1) variants.add(noParens);

  // Extract meaningful synonyms inside parentheses (excluding grammar/variant metadata tags)
  const parenRegex = /\(([^)]+)\)/g;
  let match: RegExpExecArray | null;
  const META_NOISE = /(?:वेरिएंट|शब्द|प्रकार|एकवचन|द्विवचन|बहुवचन|वर्तमान|भविष्य|भूतकाल|पूर्ण|अपूर्ण|सजीव|निर्जीव|Exclusive|Inclusive|Variant|Term|Rule|Grade|Concept|Clause|Directive|Process|Phrase)/i;
  while ((match = parenRegex.exec(noPrefix)) !== null) {
    const inner = match[1].trim();
    if (inner && !META_NOISE.test(inner) && inner.length <= 45) {
      inner.split(/[\/,;]+/).forEach(part => {
        const p = part.trim();
        if (p && p.length >= 2) variants.add(p);
      });
    }
  }

  // Split slash-separated alternatives (e.g., "मुखिया / ग्राम प्रधान", "house / home")
  if (noParens.includes('/')) {
    noParens.split('/').forEach(part => {
      const p = part.trim();
      if (p && p.length >= 1) variants.add(p);
    });
  }

  return Array.from(variants);
}

/**
 * Cleans a target Santali translation string so artificial prefix numbering or variant tags don't leak into translations
 */
export function cleanTargetSantaliText(rawSantali: string, userQuery?: string): string {
  if (!rawSantali) return '';
  let out = rawSantali.trim();
  // Only strip prefix if user didn't explicitly query with prefix
  if (!userQuery || !/^(?:पदबंध|वाक्यांश|क्रमांक|संख्या|Phrase|Ref)\s*\d+/i.test(userQuery.trim())) {
    out = stripCorpusPrefix(out);
  }
  // Remove artificial "(वेरिएंट 381)" or "(ग्राम)" metadata suffixes from translated output
  out = out.replace(/\s*\((?:वेरिएंट|ग्राम|पंचायत|नियम|वाक्य)[^)]*\)/gi, '').trim();
  return out || rawSantali.trim();
}

function pushUniqueMasterEntry(entry: MasterCorpusEntry, prepend = false): boolean {
  if (!entry || (!entry.hindi && !entry.santhali_devanagari)) return false;
  const id = entry.id || `DYN_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const pairKey = `${(entry.hindi || '').trim().toLowerCase()}||${(entry.santhali_devanagari || '').trim().toLowerCase()}`;
  if (seenEntryIds.has(id) || (entry.hindi && entry.santhali_devanagari && seenPairKeys.has(pairKey))) {
    return false;
  }
  seenEntryIds.add(id);
  if (entry.hindi && entry.santhali_devanagari) {
    seenPairKeys.add(pairKey);
  }
  const normalizedEntry: MasterCorpusEntry = {
    id,
    hindi: (entry.hindi || '').trim(),
    santhali_devanagari: (entry.santhali_devanagari || '').trim(),
    english: (entry.english || '').trim(),
    sa_rom: (entry.sa_rom || '').trim(),
    pos: entry.pos || 'General',
    category: entry.category || 'Unified Corpus'
  };
  if (prepend) {
    unifiedMasterAndExpansionList.unshift(normalizedEntry);
  } else {
    unifiedMasterAndExpansionList.push(normalizedEntry);
  }
  return true;
}

/**
 * Reads all dynamically added words & sentences from localStorage:
 * - cachedDictionary (AI search, Bhashini Enricher, Notebook Pipeline)
 * - local_contributions (Teach AI, File Uploads, Pasted Markdown, Community Contributions)
 * - bhashadeep_continual_harness_v1 (Continual Learning Overrides)
 */
export function loadDynamicLocalEntries(): MasterCorpusEntry[] {
  if (typeof window === 'undefined') return [];
  const dynamicEntries: MasterCorpusEntry[] = [];

  try {
    const rawCache = localStorage.getItem('cachedDictionary');
    if (rawCache) {
      const parsed = JSON.parse(rawCache);
      if (Array.isArray(parsed)) {
        parsed.forEach((item: any, idx: number) => {
          const sa = item.santaliDev || item.santali_deva || '';
          const hi = Array.isArray(item.hindi) ? item.hindi.join(', ') : (item.hindi || item.word || '');
          const en = Array.isArray(item.english) ? item.english.join(', ') : (item.english || item.word || '');
          if (sa && hi) {
            dynamicEntries.push({
              id: item.entry_id || `CACHE_DYN_${idx}`,
              hindi: String(hi).trim(),
              santhali_devanagari: String(sa).trim(),
              english: String(en).trim(),
              sa_rom: item.santaliRom || item.roman_student || '',
              pos: item.pos || 'Added Vocabulary',
              category: 'Added & Enriched Vocabulary'
            });
          }
        });
      }
    }
  } catch {}

  try {
    const rawContrib = localStorage.getItem('local_contributions');
    if (rawContrib) {
      const parsed = JSON.parse(rawContrib);
      if (Array.isArray(parsed)) {
        parsed.forEach((item: any, idx: number) => {
          const sa = item.santali_deva || item.santaliDev || '';
          const hi = Array.isArray(item.hindi) ? item.hindi.join(', ') : (item.hindi || '');
          const en = Array.isArray(item.english) ? item.english.join(', ') : (item.english || '');
          if (sa && hi) {
            dynamicEntries.push({
              id: item.id || item.entry_id || `CONTRIB_DYN_${idx}`,
              hindi: String(hi).trim(),
              santhali_devanagari: String(sa).trim(),
              english: String(en).trim(),
              sa_rom: item.roman_student || item.sa_rom || '',
              pos: item.pos || 'Contributed Term',
              category: 'User & Community Added'
            });
          }
        });
      }
    }
  } catch {}

  try {
    const rawHarness = localStorage.getItem('santali_continual_harness_rules_v1') || localStorage.getItem('bhashadeep_continual_harness_v1');
    if (rawHarness) {
      const parsed = JSON.parse(rawHarness);
      if (Array.isArray(parsed)) {
        parsed.forEach((item: any, idx: number) => {
          const isActive = item?.isActive !== false && item?.is_active !== false;
          const src = (item?.sourcePhrase || item?.source_phrase || '').trim();
          const tgt = (item?.targetCorrection || item?.target_correction || '').trim();
          if (isActive && src && tgt && src !== 'SCRIPT_POLICY_STRICT') {
            dynamicEntries.push({
              id: item.id || `HARNESS_DYN_${idx}`,
              hindi: src,
              santhali_devanagari: tgt,
              english: String(item.explanationOrReason || item.explanation_or_reason || '').trim(),
              sa_rom: '',
              pos: 'Verified Override',
              category: 'Continual Learning Harness'
            });
          }
        });
      }
    }
  } catch {}

  return dynamicEntries;
}

export async function ensureMasterCorpusLoaded(): Promise<MasterCorpusEntry[]> {
  if (unifiedMasterAndExpansionList.length > 0) {
    // Always ensure any newly added dynamic local entries are merged at the top
    const dyn = loadDynamicLocalEntries();
    dyn.forEach(d => pushUniqueMasterEntry(d, true));
    return unifiedMasterAndExpansionList;
  }
  if (loadPromise) {
    return loadPromise;
  }

  loadPromise = (async () => {
    try {
      // 1. Load dynamic user-added entries first so they have top priority
      const dynEntries = loadDynamicLocalEntries();
      dynEntries.forEach(d => pushUniqueMasterEntry(d, false));

      // 2. Load Initial Core Dictionary
      initialDictionary.forEach(item => {
        pushUniqueMasterEntry({
          id: item.entry_id,
          hindi: (item.hindi || []).join(' / '),
          santhali_devanagari: item.santali_deva,
          english: (item.english || []).join(' / '),
          sa_rom: item.roman_student || '',
          pos: item.pos || 'Core Lemma',
          category: 'Core Dictionary'
        });
      });

      // 3. Load Offline Corpus Sentences & Phrases
      OFFLINE_CORPUS_ENTRIES.forEach((item, idx) => {
        pushUniqueMasterEntry({
          id: `OFF_CORP_${idx + 1}`,
          hindi: item.hindi,
          santhali_devanagari: item.santali,
          english: item.english || '',
          sa_rom: '',
          pos: 'Sentence / Phrase',
          category: item.domain || 'Offline Corpus'
        });
      });

      // 4. Load NCERT Bhasha Sangam & Sentence Matrix
      NCERT_BHASHA_SANGAM_CONVERSATIONS.forEach((item: any, idx: number) => {
        pushUniqueMasterEntry({
          id: `NCERT_${idx + 1}`,
          hindi: item.hindi,
          santhali_devanagari: item.santaliDeva,
          english: item.english || '',
          sa_rom: item.santaliRoman || item.transliteration || '',
          pos: 'Conversation',
          category: 'NCERT Bhasha Sangam'
        });
      });

      SANTALI_SENTENCE_MATRIX_35.forEach((item: any, idx: number) => {
        if (item.hindi && item.santaliRoman) {
          pushUniqueMasterEntry({
            id: `MATRIX_${idx + 1}`,
            hindi: item.hindi,
            santhali_devanagari: item.santaliRoman,
            english: item.english || '',
            sa_rom: item.santaliRoman,
            pos: 'Grammar Paradigm',
            category: item.category || item.tenseAspect || 'Sentence Matrix'
          });
        }
      });

      // 5. Load Optimized Vocab TS (dictionary + admin_phrases + conjugation_templates)
      if (optimizedVocabData) {
        (optimizedVocabData.dictionary || []).forEach(item => {
          pushUniqueMasterEntry({
            id: String(item.id),
            hindi: item.hi,
            santhali_devanagari: item.sa_dev,
            english: item.en,
            sa_rom: item.sa_rom,
            pos: item.pos,
            category: item.category || 'Optimized Vocabulary'
          });
        });
        (optimizedVocabData.admin_phrases || []).forEach(item => {
          pushUniqueMasterEntry({
            id: String(item.id),
            hindi: item.hi,
            santhali_devanagari: item.sa_dev,
            english: item.en,
            sa_rom: item.logic || '',
            pos: 'Administrative Sentence',
            category: item.category || 'Administrative Directives'
          });
        });
      }

      // 6. Dynamically import the 2 large expansion corpora in parallel & merge statically bundled V3/Modern sets
      const [masterMod, expansionMod] = await Promise.all([
        import('../data/bhashadeep_master_corpus.json'),
        import('../data/bhashadeep_expansion_2000.json')
      ]);

      const v3Dict = ((vocabV3Data as any).default?.dictionary || (vocabV3Data as any).dictionary || []) as any[];
      v3Dict.forEach((item: any, idx: number) => {
        pushUniqueMasterEntry({
          id: item.id || `V3_${idx + 1}`,
          hindi: item.hi || item.hindi || '',
          santhali_devanagari: item.sa_dev || item.santali || '',
          english: item.en || item.english || '',
          sa_rom: item.sa_rom || item.pron || '',
          pos: item.pos || 'Core Vocab',
          category: item.category || 'Core Linguistic Database'
        });
      });

      const modernDict = ((modernVocabData as any).default?.dictionary || (modernVocabData as any).dictionary || []) as any[];
      modernDict.forEach((item: any, idx: number) => {
        pushUniqueMasterEntry({
          id: item.id || `MOD_${idx + 1}`,
          hindi: item.hi || '',
          santhali_devanagari: item.sa_dev || '',
          english: item.en || '',
          sa_rom: item.sa_rom || item.pron || '',
          pos: item.pos || 'Modern Term',
          category: item.category || 'Modern Context Vocabulary'
        });
      });

      const masterEntries = ((masterMod as any).default?.entries || (masterMod as any).entries || []) as MasterCorpusEntry[];
      masterEntries.forEach(item => pushUniqueMasterEntry(item));

      const expansionEntries = ((expansionMod as any).default?.entries || (expansionMod as any).entries || []) as MasterCorpusEntry[];
      expansionEntries.forEach(item => pushUniqueMasterEntry(item));

      if (unifiedMasterAndExpansionList.length > 0) {
        ingestMasterAndExpansionCorpus(unifiedMasterAndExpansionList);
      }

      return unifiedMasterAndExpansionList;
    } catch (err) {
      console.warn('[MasterEngine] Lazy corpus load notice:', err);
      return unifiedMasterAndExpansionList;
    }
  })();

  return loadPromise;
}

export function convertMasterToDictionaryEntry(m: MasterCorpusEntry): DictionaryEntry {
  const cleanSa = cleanTargetSantaliText(m.santhali_devanagari);
  const cleanHi = stripCorpusPrefix(m.hindi);
  const cleanEn = stripCorpusPrefix(m.english);

  // Extract all Hindi and English variants so rankedSearchDictionaryDetailed sees both full and stripped forms
  const hiVariants = extractAllLookupVariants(m.hindi);
  const enVariants = extractAllLookupVariants(m.english);

  return {
    entry_id: m.id,
    santali_deva: cleanSa || m.santhali_devanagari,
    roman_student: m.sa_rom || '',
    hindi: hiVariants.length > 0 ? hiVariants : [cleanHi || m.hindi],
    english: enVariants.length > 0 ? enVariants : [cleanEn || m.english],
    pos: m.pos || 'General',
    verified: true,
    regional_dialect: 'standard',
    definitions: {
      santali: cleanSa || m.santhali_devanagari,
      hindi: cleanHi || m.hindi,
      english: cleanEn || m.english
    },
    examples: (cleanHi && cleanHi.length > 15 && cleanHi.includes(' ')) ? [
      {
        santali_deva: `${cleanSa || m.santhali_devanagari}`,
        hindi: `${cleanHi || m.hindi}`,
        roman_student: `${m.sa_rom || cleanSa || m.santhali_devanagari}`
      }
    ] : [],
    confidence: 100
  };
}

export class BhashaDeepMasterEngine {
  private dbName: string;
  private dbVersion: number;
  private db: IDBDatabase | null = null;
  public isSeeded: boolean = false;

  constructor(dbName = 'BhashaDeepMasterDB_v7', dbVersion = 1) {
    this.dbName = dbName;
    this.dbVersion = dbVersion;
  }

  async init(): Promise<IDBDatabase> {
    if (this.db) return this.db;
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.dbVersion);

      request.onerror = (event) => {
        const err = (event.target as IDBOpenDBRequest).error;
        console.error('[MasterEngine] IndexedDB Open Error:', err);
        reject(err);
      };

      request.onsuccess = (event) => {
        this.db = (event.target as IDBOpenDBRequest).result;
        setTimeout(() => {
          this.autoSeed().catch(() => {});
        }, 1200);
        resolve(this.db);
      };

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains('master_corpus')) {
          const store = db.createObjectStore('master_corpus', { keyPath: 'id' });
          store.createIndex('santhali_devanagari', 'santhali_devanagari', { unique: false });
          store.createIndex('hindi', 'hindi', { unique: false });
          store.createIndex('english', 'english', { unique: false });
          store.createIndex('category', 'category', { unique: false });
        }
      };
    });
  }

  async autoSeed(): Promise<void> {
    if (!this.db || this.isSeeded) return;
    try {
      const list = await ensureMasterCorpusLoaded();
      const count = await this.count();
      if (count >= list.length) {
        this.isSeeded = true;
        return;
      }
      await this.seedDatabase(list);
      this.isSeeded = true;
    } catch (err) {
      console.warn('[MasterEngine] Auto-seed check warning:', err);
    }
  }

  async count(): Promise<number> {
    if (!this.db) await this.init();
    return new Promise((resolve) => {
      try {
        const tx = this.db!.transaction('master_corpus', 'readonly');
        const store = tx.objectStore('master_corpus');
        const req = store.count();
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(0);
      } catch {
        resolve(0);
      }
    });
  }

  async seedDatabase(entries: MasterCorpusEntry[]): Promise<boolean> {
    if (!this.db) await this.init();
    const BATCH_SIZE = 1000;
    for (let i = 0; i < entries.length; i += BATCH_SIZE) {
      const slice = entries.slice(i, i + BATCH_SIZE);
      await new Promise<void>((resolve) => {
        try {
          const tx = this.db!.transaction('master_corpus', 'readwrite');
          const store = tx.objectStore('master_corpus');
          slice.forEach((item) => store.put(item));
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
      await new Promise((r) => setTimeout(r, 20));
    }
    this.isSeeded = true;
    return true;
  }

  /**
   * Immediately registers a newly added word or sentence into memory and IndexedDB
   */
  async addDynamicEntry(entry: MasterCorpusEntry): Promise<void> {
    pushUniqueMasterEntry(entry, true);
    if (onMasterEntryAddedCallback) {
      try { onMasterEntryAddedCallback([entry]); } catch {}
    }
    try {
      if (!this.db) await this.init();
      const tx = this.db!.transaction('master_corpus', 'readwrite');
      tx.objectStore('master_corpus').put(entry);
    } catch {}
  }

  /**
   * Immediately registers a batch of newly added words or sentences into memory and IndexedDB
   */
  async addDynamicBatch(entries: MasterCorpusEntry[]): Promise<void> {
    if (!Array.isArray(entries) || entries.length === 0) return;
    entries.forEach(e => pushUniqueMasterEntry(e, true));
    if (onMasterEntryAddedCallback) {
      try { onMasterEntryAddedCallback(entries); } catch {}
    }
    try {
      if (!this.db) await this.init();
      const tx = this.db!.transaction('master_corpus', 'readwrite');
      const store = tx.objectStore('master_corpus');
      entries.slice(0, 2000).forEach(e => store.put(e));
    } catch {}
  }

  /**
   * Tiered Search across all 16,600+ unified static and dynamically added entries:
   * Tier 1: Exact match (full string, stripped parentheses, or slash/parenthetical synonym)
   * Tier 2: Prefix / Word-start match
   * Tier 3: All-token / substring match
   */
  async search(query: string, category: string | null = null, limit = 80): Promise<MasterCorpusEntry[]> {
    const cleanQuery = (query || '')
      .trim()
      .toLowerCase()
      .replace(/[।.,!?:;"'“”‘’\(\)\[\]{}—–-]+$/g, '')
      .trim();

    const memList = await ensureMasterCorpusLoaded();
    if (memList.length === 0) return [];

    if (!cleanQuery) {
      const results: MasterCorpusEntry[] = [];
      for (let i = 0; i < memList.length; i++) {
        const entry = memList[i];
        if (category && category !== 'all') {
          const catLower = (entry.category || '').toLowerCase();
          const posLower = (entry.pos || '').toLowerCase();
          if (!catLower.includes(category.toLowerCase()) && !posLower.includes(category.toLowerCase())) continue;
        }
        results.push(entry);
        if (results.length >= limit) break;
      }
      return results;
    }

    const tier1Exact: MasterCorpusEntry[] = [];
    const tier2Prefix: MasterCorpusEntry[] = [];
    const tier3Partial: MasterCorpusEntry[] = [];
    const queryTokens = cleanQuery.split(/\s+/).filter(t => t.length > 1);

    for (let i = 0; i < memList.length; i++) {
      const entry = memList[i];
      if (category && category !== 'all') {
        const catLower = (entry.category || '').toLowerCase();
        const posLower = (entry.pos || '').toLowerCase();
        if (!catLower.includes(category.toLowerCase()) && !posLower.includes(category.toLowerCase())) continue;
      }

      const saRaw = (entry.santhali_devanagari || '').toLowerCase();
      const hiRaw = (entry.hindi || '').toLowerCase();
      const enRaw = (entry.english || '').toLowerCase();
      const romRaw = (entry.sa_rom || '').toLowerCase();

      const saNoParen = stripParentheticalNotes(saRaw);
      const hiNoParen = stripParentheticalNotes(hiRaw);
      const enNoParen = stripParentheticalNotes(enRaw);

      // Check Tier 1: Exact match on raw, stripped-prefix/paren, or slash/parenthetical synonym
      const isExact =
        saRaw === cleanQuery ||
        hiRaw === cleanQuery ||
        enRaw === cleanQuery ||
        romRaw === cleanQuery ||
        saNoParen === cleanQuery ||
        hiNoParen === cleanQuery ||
        enNoParen === cleanQuery ||
        hiNoParen.split('/').some(p => p.trim() === cleanQuery) ||
        saNoParen.split('/').some(p => p.trim() === cleanQuery) ||
        enNoParen.split('/').some(p => p.trim() === cleanQuery) ||
        hiRaw.includes(`(${cleanQuery})`) ||
        saRaw.includes(`(${cleanQuery})`);

      if (isExact) {
        tier1Exact.push(entry);
        if (tier1Exact.length >= limit) break;
        continue;
      }

      if (tier1Exact.length + tier2Prefix.length < limit) {
        const isPrefix =
          saNoParen.startsWith(cleanQuery) ||
          hiNoParen.startsWith(cleanQuery) ||
          enNoParen.startsWith(cleanQuery) ||
          romRaw.startsWith(cleanQuery);

        if (isPrefix) {
          tier2Prefix.push(entry);
          continue;
        }
      }

      if (tier1Exact.length + tier2Prefix.length + tier3Partial.length < limit) {
        const isPartial =
          saRaw.includes(cleanQuery) ||
          hiRaw.includes(cleanQuery) ||
          enRaw.includes(cleanQuery) ||
          (queryTokens.length > 0 &&
            queryTokens.every(tok => hiRaw.includes(tok) || saRaw.includes(tok) || enRaw.includes(tok)));

        if (isPartial) {
          tier3Partial.push(entry);
        }
      }
    }

    return [...tier1Exact, ...tier2Prefix, ...tier3Partial].slice(0, limit);
  }
}

export const masterCorpusEngine = new BhashaDeepMasterEngine();
