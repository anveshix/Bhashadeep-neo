/**
 * U14: the reference book (2,860 Hindi–Santali entries from the two dictionary PDFs) in the phone app.
 * Before 27 Dec the book lived only on a server, so the live app (GitHub Pages, no server) never used it.
 * It is loaded in the background so the first screen does not wait for it; until it arrives a lookup
 * simply finds nothing and the other stages answer.
 */
import { setReferenceEntries, referenceSize, type ReferenceEntry } from './referenceBook';

let loading: Promise<number> | null = null;

export function loadReferenceBook(load: () => Promise<{ default: unknown }> = () => import('../../data/reference/reference_book.json')): Promise<number> {
  if (loading) return loading;
  loading = load()
    .then(m => (Array.isArray(m.default) ? setReferenceEntries(m.default as ReferenceEntry[]) : referenceSize()))
    .catch(() => { loading = null; return referenceSize(); });
  return loading;
}
