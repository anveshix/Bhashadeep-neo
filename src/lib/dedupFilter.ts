/**
 * Bhasha Deep AI - 2-Tier Anti-Duplicate & Overlap Filter Engine
 * Tier 1: File / Link / Content Hash Deduplication Registry (prevents re-adding same file or notebook link)
 * Tier 2: Cross-Corpus Semantic Entry Deduplication (prevents duplicate & overlapping vocabulary entries)
 */

import { DictionaryEntry } from '../types';
import { initialDictionary } from '../data/dictionary';
import {
  unifiedMasterAndExpansionList,
  stripCorpusPrefix,
  stripParentheticalNotes
} from './indexeddb_master_loader';

export interface ImportedSourceRecord {
  sourceId: string;
  canonicalUrl?: string;
  fileName: string;
  sourceType: 'google_drive' | 'google_docs' | 'google_sheets' | 'google_colab' | 'url' | 'local_file' | 'markdown_doc';
  contentHash: string;
  importedAt: number;
  totalRows: number;
  uniqueAdded: number;
  duplicatesSkipped: number;
}

export interface DuplicateSourceCheckResult {
  isDuplicate: boolean;
  reason: 'exact_content_hash' | 'same_source_id' | 'same_filename_and_size' | null;
  matchedSource?: ImportedSourceRecord;
}

export interface EntryDedupResult {
  uniqueEntries: DictionaryEntry[];
  totalInput: number;
  exactDuplicatesSkipped: number;
  withinBatchDuplicatesSkipped: number;
  overlappingEntriesSkipped: number;
  totalSkipped: number;
  skippedSamples: Array<{ santali: string; hindi: string; reason: string }>;
}

const IMPORTED_SOURCES_STORAGE_KEY = 'bhashadeep_imported_sources_v1';

/**
 * Computes a deterministic SHA-256 hex fingerprint (first 24 chars) for file/URL payloads.
 * Falls back cleanly to FNV-1a + length hash if Web Crypto is unavailable.
 */
export async function computeContentSha256(content: string): Promise<string> {
  const normalized = (content || '').replace(/\r\n/g, '\n').trim();
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const bytes = new TextEncoder().encode(normalized);
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      const hex = Array.from(new Uint8Array(digest))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('')
        .slice(0, 24);
      return `sha256_${hex}_${normalized.length}`;
    }
  } catch {
    // Fallback below
  }
  let hash = 2166136261;
  for (let i = 0; i < normalized.length; i++) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv_${(hash >>> 0).toString(16)}_${normalized.length}`;
}

/**
 * Canonicalizes Google Drive, Google Colab, Google Docs, Google Sheets, and GitHub URLs
 * so the same notebook/document referenced by different share parameters resolves to ONE sourceId.
 */
export function canonicalizeSourceUrl(rawUrl: string): {
  canonicalId: string;
  normalizedUrl: string;
  sourceType: ImportedSourceRecord['sourceType'];
  googleFileId?: string;
} {
  const trimmed = (rawUrl || '').trim();

  // Colab Drive notebook: https://colab.research.google.com/(u/0/)drive/<fileId>...
  const colabDriveMatch = trimmed.match(/colab\.research\.google\.com\/(?:u\/\d+\/)?drive\/([a-zA-Z0-9_-]+)/i);
  if (colabDriveMatch) {
    return {
      canonicalId: `gdrive:${colabDriveMatch[1]}`,
      normalizedUrl: `https://colab.research.google.com/drive/${colabDriveMatch[1]}`,
      sourceType: 'google_colab',
      googleFileId: colabDriveMatch[1]
    };
  }

  // Google Sheets: https://docs.google.com/spreadsheets/(u/0/)d/<sheetId>/...
  const sheetsMatch = trimmed.match(/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]+)/i);
  if (sheetsMatch) {
    return {
      canonicalId: `gsheet:${sheetsMatch[1]}`,
      normalizedUrl: `https://docs.google.com/spreadsheets/d/${sheetsMatch[1]}`,
      sourceType: 'google_sheets',
      googleFileId: sheetsMatch[1]
    };
  }

  // Google Docs: https://docs.google.com/document/(u/0/)d/<docId>/...
  const docsMatch = trimmed.match(/docs\.google\.com\/document\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]+)/i);
  if (docsMatch) {
    return {
      canonicalId: `gdoc:${docsMatch[1]}`,
      normalizedUrl: `https://docs.google.com/document/d/${docsMatch[1]}`,
      sourceType: 'google_docs',
      googleFileId: docsMatch[1]
    };
  }

  // Google Drive file or folder link: /file/(u/0/)d/<id>, /drive/(u/0/)folders/<id>, or ?id=<id>
  const driveFileMatch = trimmed.match(/drive\.google\.com\/(?:file\/(?:u\/\d+\/)?d\/|drive\/(?:u\/\d+\/)?folders\/|open\?(?:[^#]*&)?id=|uc\?(?:[^#]*&)?id=)([a-zA-Z0-9_-]+)/i);
  if (driveFileMatch) {
    return {
      canonicalId: `gdrive:${driveFileMatch[1]}`,
      normalizedUrl: trimmed.includes('/folders/')
        ? `https://drive.google.com/drive/folders/${driveFileMatch[1]}`
        : `https://drive.google.com/file/d/${driveFileMatch[1]}`,
      sourceType: 'google_drive',
      googleFileId: driveFileMatch[1]
    };
  }

  // Colab GitHub link -> normalize to GitHub Raw URL
  let normalized = trimmed;
  const colabGithubMatch = trimmed.match(/colab\.research\.google\.com\/github\/([^?#]+)/i);
  if (colabGithubMatch) {
    normalized = `https://raw.githubusercontent.com/${colabGithubMatch[1].replace('/blob/', '/')}`;
  } else if (/^https?:\/\/github\.com\/[^/]+\/[^/]+\/blob\//i.test(trimmed)) {
    normalized = trimmed
      .replace(/^https?:\/\/github\.com\//i, 'https://raw.githubusercontent.com/')
      .replace('/blob/', '/');
  }

  try {
    const u = new URL(normalized);
    u.hash = '';
    const clean = u.toString();
    return {
      canonicalId: `url:${clean.toLowerCase()}`,
      normalizedUrl: clean,
      sourceType: 'url'
    };
  } catch {
    return {
      canonicalId: `url:${normalized.toLowerCase()}`,
      normalizedUrl: normalized,
      sourceType: 'url'
    };
  }
}

export function getImportedSources(): ImportedSourceRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(IMPORTED_SOURCES_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveImportedSources(list: ImportedSourceRecord[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(IMPORTED_SOURCES_STORAGE_KEY, JSON.stringify(list.slice(0, 200)));
  } catch {}
}

export function checkDuplicateSource(params: {
  sourceId?: string;
  fileName?: string;
  contentHash?: string;
}): DuplicateSourceCheckResult {
  const existing = getImportedSources();
  const cleanName = (params.fileName || '').trim().toLowerCase();

  if (params.contentHash) {
    const hashMatch = existing.find(s => s.contentHash === params.contentHash);
    if (hashMatch) {
      return { isDuplicate: true, reason: 'exact_content_hash', matchedSource: hashMatch };
    }
  }

  if (params.sourceId) {
    const idMatch = existing.find(s => s.sourceId === params.sourceId);
    if (idMatch) {
      return { isDuplicate: true, reason: 'same_source_id', matchedSource: idMatch };
    }
  }

  if (cleanName) {
    const nameMatch = existing.find(s => s.fileName.trim().toLowerCase() === cleanName);
    if (nameMatch && params.contentHash && nameMatch.contentHash === params.contentHash) {
      return { isDuplicate: true, reason: 'same_filename_and_size', matchedSource: nameMatch };
    }
  }

  return { isDuplicate: false, reason: null };
}

export function recordImportedSource(record: ImportedSourceRecord) {
  const existing = getImportedSources();
  const filtered = existing.filter(
    s => s.sourceId !== record.sourceId && s.contentHash !== record.contentHash
  );
  filtered.unshift(record);
  saveImportedSources(filtered);
}

export function removeImportedSource(sourceIdOrHash: string) {
  const existing = getImportedSources();
  const filtered = existing.filter(
    s => s.sourceId !== sourceIdOrHash && s.contentHash !== sourceIdOrHash
  );
  saveImportedSources(filtered);
}

export function clearAllImportedSources() {
  saveImportedSources([]);
}

/**
 * Normalizes text for strict deduplication & overlap detection across Devanagari/Roman/English.
 * Unifies common Santali glottal stop representations (ः / ऽ) inside the comparison key only.
 */
export function normalizeDedupKey(text: string): string {
  if (!text) return '';
  return stripParentheticalNotes(stripCorpusPrefix(text))
    .normalize('NFC')
    .toLowerCase()
    .replace(/[ःऽ]/g, 'ः')
    .replace(/[।|,.;:!?\'"`~()\[\]{}\-–—/\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeWords(normText: string): Set<string> {
  return new Set(
    normText
      .split(/\s+/)
      .map(t => t.trim())
      .filter(t => t.length >= 2)
  );
}

function hasHighOverlap(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  if ((a.length >= 4 && b.includes(a)) || (b.length >= 4 && a.includes(b))) {
    return true;
  }
  const ta = tokenizeWords(a);
  const tb = tokenizeWords(b);
  if (ta.size === 0 || tb.size === 0) return false;
  let shared = 0;
  ta.forEach(t => {
    if (tb.has(t)) shared++;
  });
  const ratio = shared / Math.min(ta.size, tb.size);
  return ratio >= 0.75;
}

/**
 * Builds an in-memory snapshot of all existing corpus entries across Master DB,
 * initial dictionary, cachedDictionary, and local_contributions.
 */
function buildExistingCorpusIndex(): {
  exactPairKeys: Set<string>;
  santaliMeaningsMap: Map<string, string[]>;
} {
  const exactPairKeys = new Set<string>();
  const santaliMeaningsMap = new Map<string, string[]>();

  const registerSynonyms = (sa: string, rawMeaning: string) => {
    if (!rawMeaning) return;
    const normFull = normalizeDedupKey(rawMeaning);
    if (normFull) exactPairKeys.add(`${sa}||${normFull}`);

    rawMeaning.split(/[\/,;]+/).forEach(part => {
      const normPart = normalizeDedupKey(part);
      if (normPart) exactPairKeys.add(`${sa}||${normPart}`);
    });
  };

  const register = (saRaw: string, hiRaw: string | string[], enRaw: string | string[] = '') => {
    const sa = normalizeDedupKey(saRaw);
    if (!sa) return;

    const hiList = Array.isArray(hiRaw) ? hiRaw : [hiRaw];
    const enList = Array.isArray(enRaw) ? enRaw : [enRaw];

    hiList.forEach(h => registerSynonyms(sa, h));
    enList.forEach(e => registerSynonyms(sa, e));

    const combinedMeaning = [
      ...hiList.map(normalizeDedupKey),
      ...enList.map(normalizeDedupKey)
    ]
      .filter(Boolean)
      .join(' ');

    if (combinedMeaning) {
      const list = santaliMeaningsMap.get(sa) || [];
      list.push(combinedMeaning);
      santaliMeaningsMap.set(sa, list);
    }
  };

  for (const item of unifiedMasterAndExpansionList) {
    register(item.santhali_devanagari, item.hindi, item.english);
  }

  for (const item of initialDictionary) {
    register(item.santali_deva, item.hindi, item.english);
  }

  if (typeof window !== 'undefined') {
    try {
      const cached = JSON.parse(localStorage.getItem('cachedDictionary') || '[]');
      if (Array.isArray(cached)) {
        for (const c of cached) {
          const sa = c.santaliDev || c.santali_deva || '';
          const hi = Array.isArray(c.hindi) ? c.hindi : (c.hindi || c.word || '');
          const en = Array.isArray(c.english) ? c.english : (c.english || '');
          register(sa, hi, en);
        }
      }
    } catch {}

    try {
      const contribs = JSON.parse(localStorage.getItem('local_contributions') || '[]');
      if (Array.isArray(contribs)) {
        for (const c of contribs) {
          register(c.santali_deva || '', c.hindi || '', c.english || '');
        }
      }
    } catch {}
  }

  return { exactPairKeys, santaliMeaningsMap };
}

/**
 * Filters out within-batch duplicates, exact DB duplicates, and noisy overlapping entries
 * before committing to IndexedDB, localStorage, or Master Corpus.
 */
export function filterDuplicateEntries(
  entries: DictionaryEntry[],
  options: { filterOverlappingSantali?: boolean } = { filterOverlappingSantali: true }
): EntryDedupResult {
  const { exactPairKeys, santaliMeaningsMap } = buildExistingCorpusIndex();
  const batchSeenPairs = new Set<string>();
  const batchSantaliMap = new Map<string, string[]>();

  const uniqueEntries: DictionaryEntry[] = [];
  const skippedSamples: Array<{ santali: string; hindi: string; reason: string }> = [];

  let exactDuplicatesSkipped = 0;
  let withinBatchDuplicatesSkipped = 0;
  let overlappingEntriesSkipped = 0;

  const filterOverlap = options.filterOverlappingSantali !== false;

  for (const entry of entries) {
    if (!entry) continue;
    const normSa = normalizeDedupKey(entry.santali_deva);
    const hiStr = entry.hindi.join(' ');
    const enStr = entry.english.join(' ');
    const normHi = normalizeDedupKey(hiStr);
    const normEn = normalizeDedupKey(enStr);

    if (!normSa) continue;

    const primaryPair = `${normSa}||${normHi || normEn}`;
    const secondaryPair = normEn ? `${normSa}||${normEn}` : '';

    // 1. Within-batch exact duplicate
    if (batchSeenPairs.has(primaryPair) || (secondaryPair && batchSeenPairs.has(secondaryPair))) {
      withinBatchDuplicatesSkipped++;
      if (skippedSamples.length < 15) {
        skippedSamples.push({
          santali: entry.santali_deva,
          hindi: entry.hindi[0] || '',
          reason: 'फ़ाइल के भीतर दोहराव (Duplicate in same file)'
        });
      }
      continue;
    }

    // 2. Existing Corpus Exact Pair Match
    if (exactPairKeys.has(primaryPair) || (secondaryPair && exactPairKeys.has(secondaryPair))) {
      exactDuplicatesSkipped++;
      if (skippedSamples.length < 15) {
        skippedSamples.push({
          santali: entry.santali_deva,
          hindi: entry.hindi[0] || '',
          reason: 'डेटाबेस में पहले से मौजूद (Already in Corpus)'
        });
      }
      continue;
    }

    // 3. Semantic Overlap Filter (Same Santali word + overlapping Hindi/English meaning)
    const combinedMeaning = [normHi, normEn].filter(Boolean).join(' ');
    if (filterOverlap && combinedMeaning) {
      const existingMeanings = [
        ...(santaliMeaningsMap.get(normSa) || []),
        ...(batchSantaliMap.get(normSa) || [])
      ];
      const overlaps = existingMeanings.some(m => hasHighOverlap(combinedMeaning, m));
      if (overlaps) {
        overlappingEntriesSkipped++;
        if (skippedSamples.length < 15) {
          skippedSamples.push({
            santali: entry.santali_deva,
            hindi: entry.hindi[0] || '',
            reason: 'समान/ओवरलैपिंग प्रविष्टि (Overlapping entry skipped)'
          });
        }
        continue;
      }
    }

    batchSeenPairs.add(primaryPair);
    if (secondaryPair) batchSeenPairs.add(secondaryPair);
    if (combinedMeaning) {
      const bList = batchSantaliMap.get(normSa) || [];
      bList.push(combinedMeaning);
      batchSantaliMap.set(normSa, bList);
    }
    uniqueEntries.push(entry);
  }

  return {
    uniqueEntries,
    totalInput: entries.length,
    exactDuplicatesSkipped,
    withinBatchDuplicatesSkipped,
    overlappingEntriesSkipped,
    totalSkipped: exactDuplicatesSkipped + withinBatchDuplicatesSkipped + overlappingEntriesSkipped,
    skippedSamples
  };
}
