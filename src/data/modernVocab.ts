/**
 * © PP Developers · Paras Pranav. The 2,000-entry modern vocabulary is no longer bundled: it is fetched from
 * the gated `/api/corpus-data/modern` endpoint. `modernVocabData` keeps its old shape ({ dictionary }) and is filled
 * in place, so readers see entries once `ensureModernVocab()` resolves. One-shot indexes subscribe with
 * `onModernVocabLoaded`.
 */
import { loadCorpusSet } from '../lib/corpusRemote';

export const modernVocabData: { dictionary: any[] } = { dictionary: [] };

let loaded = false;
let pending: Promise<any[]> | null = null;
const listeners: Array<(list: any[]) => void> = [];

export function onModernVocabLoaded(cb: (list: any[]) => void): void {
  if (loaded) cb(modernVocabData.dictionary);
  else listeners.push(cb);
}

export function ensureModernVocab(): Promise<any[]> {
  if (loaded) return Promise.resolve(modernVocabData.dictionary);
  if (!pending) {
    pending = loadCorpusSet('modern')
      .then((list) => {
        if (list.length) {
          modernVocabData.dictionary.length = 0;
          for (const item of list) modernVocabData.dictionary.push(item);
          loaded = true;
          listeners.splice(0).forEach((cb) => { try { cb(modernVocabData.dictionary); } catch {} });
        }
        return modernVocabData.dictionary;
      })
      .finally(() => { pending = null; });
  }
  return pending;
}

if (typeof window !== 'undefined') setTimeout(() => { ensureModernVocab().catch(() => {}); }, 0);
