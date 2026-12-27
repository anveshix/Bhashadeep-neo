/**
 * U10: a published reference book (शब्दकोश and sentence lists) as a lookup.
 * The book's text is not in this public repo: the server and the eval load it from
 * data/private/reference_book.json when that file exists, so the live site is unchanged
 * until the publisher's permission is confirmed. Pure index here; loading is done by callers.
 */
import { foldSantaliSpelling, standardizeSantaliSpelling } from './santaliOrthography';

export type ReferenceEntry = { hindi: string; santali: string; kind: 'word' | 'phrase' | 'sentence'; page: number; book: string };

/** The book prints ङ as "ड." (ड with a full stop); everything else is kept as printed. */
export const fixBookSpelling = (s: string) => (s || '').normalize('NFC').replace(/ड\./g, 'ङ').replace(/\s+/g, ' ').trim();
const norm = (s: string) => (s || '').normalize('NFC').replace(/\([^)]*\)/g, ' ').replace(/[।?!.,]+/gu, ' ').replace(/\s+/g, ' ').trim();
const hiKeys = (h: string) => norm(h).split('/').map(x => x.trim()).filter(Boolean);

export function buildReferenceIndex(entries: ReferenceEntry[]) {
  const hiToSa = new Map<string, ReferenceEntry>(), saToHi = new Map<string, ReferenceEntry>();
  for (const e of entries) {
    if (!e?.hindi || !e?.santali) continue;
    const sa = fixBookSpelling(e.santali);
    for (const k of hiKeys(e.hindi)) if (!hiToSa.has(k)) hiToSa.set(k, { ...e, santali: sa });
    for (const alt of sa.split('/')) { const f = foldSantaliSpelling(norm(alt)); if (f && !saToHi.has(f)) saToHi.set(f, { ...e, santali: sa }); }
  }
  const answer = (e: ReferenceEntry, dir: 'hi_to_sa' | 'sa_to_hi') =>
    dir === 'hi_to_sa' ? (standardizeSantaliSpelling(e.santali.split('/')[0].trim()) || e.santali.split('/')[0].trim()) : norm(e.hindi).split('/')[0].trim();
  return {
    size: entries.length,
    /** Whole text, exact (spelling-folded for Santali). */
    lookup(text: string, dir: 'hi_to_sa' | 'sa_to_hi'): { text: string; entry: ReferenceEntry } | null {
      const k = norm(text);
      if (!k) return null;
      const e = dir === 'hi_to_sa' ? hiToSa.get(k) : saToHi.get(foldSantaliSpelling(k));
      return e ? { text: answer(e, dir), entry: e } : null;
    },
    /**
     * U15: phrases and sentences that use a word, for Miru's "use it in a sentence" (वाक्य में प्रयोग).
     * Matches whole words only, on the side the word is written in.
     */
    examplesOf(word: string, limit = 3): Array<{ hindi: string; santali: string; page: number }> {
      const w = norm(word);
      if (!w || /\s/.test(w)) return [];
      const wf = foldSantaliSpelling(w);
      const out: Array<{ hindi: string; santali: string; page: number }> = [];
      for (const e of entries) {
        if (out.length >= limit) break;
        if (!e?.hindi || !e?.santali || e.kind === 'word') continue;
        const hiWords = norm(e.hindi).split(/[\s/]+/);
        const saWords = norm(fixBookSpelling(e.santali)).split(/[\s/]+/).map(foldSantaliSpelling);
        if (hiWords.includes(w) || saWords.includes(wf)) out.push({ hindi: norm(e.hindi), santali: answer(e, 'hi_to_sa'), page: e.page });
      }
      return out;
    },
    /** One word, for the rule engines. Only single-word book entries are used. */
    lookupWord(word: string, dir: 'hi_to_sa' | 'sa_to_hi'): string | undefined {
      const r = this.lookup(word, dir);
      if (!r || r.entry.kind === 'sentence') return undefined;
      return r.text;
    }
  };
}

let active = buildReferenceIndex([]);
export const setReferenceEntries = (entries: ReferenceEntry[]) => { active = buildReferenceIndex(entries); return active.size; };
export const lookupReference = (text: string, dir: 'hi_to_sa' | 'sa_to_hi') => active.lookup(text, dir);
export const lookupReferenceWord = (word: string, dir: 'hi_to_sa' | 'sa_to_hi') => active.lookupWord(word, dir);
export const referenceSize = () => active.size;
export const referenceExamples = (word: string, limit = 3) => active.examplesOf(word, limit);
