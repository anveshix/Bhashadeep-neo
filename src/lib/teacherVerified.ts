/**
 * U7b: answers that teachers approved on the review page (data/verified/teacher_approved.json,
 * written by eval/import_teacher_decisions.ts). These are the only new answers served without an
 * API, because a teacher checked each one. Exact matches only.
 */
import approved from '../../data/verified/teacher_approved.json';
import { foldSantaliSpelling } from './santaliOrthography';

export type VerifiedItem = { id: string; kind: string; santali: string; hindi: string; status: string; teachers: string[]; at?: string };
// A grammar label such as "सुनना — आज्ञा, कर्ता: तुम लोग" is a hint for teachers, not a Hindi translation
export const isHindiTranslation = (h: string) => !!h && !/[—:]/.test(h);
const norm = (s: string) => (s || '').normalize('NFC').replace(/[।?!.,]+$/u, '').replace(/\s+/g, ' ').trim();

export function buildTeacherIndex(items: VerifiedItem[]) {
  const hiToSa = new Map<string, VerifiedItem>(), saToHi = new Map<string, VerifiedItem>();
  const hiWord = new Map<string, string>(), saWord = new Map<string, string>();
  for (const it of items) {
    if (!it || (it.status !== 'approved' && it.status !== 'corrected') || !it.santali || !isHindiTranslation(it.hindi) || !it.teachers?.length) continue;
    // "घर में / पर" lists two meanings: fine as an answer, but not as a single Hindi key
    if (!it.hindi.includes('/')) { const k = norm(it.hindi); if (k && !hiToSa.has(k)) hiToSa.set(k, it); }
    const s = foldSantaliSpelling(norm(it.santali)); if (s && !saToHi.has(s)) saToHi.set(s, it);
    // word level, for the rule engines: one Santali word, and one Hindi word where the meaning is one word
    if (!/\s/.test(norm(it.santali))) {
      if (s && !saWord.has(s)) saWord.set(s, it.hindi.split(' / ')[0].trim());
      const h = norm(it.hindi);
      if (!/[\s/]/.test(h) && h && !hiWord.has(h)) hiWord.set(h, norm(it.santali));
    }
  }
  return {
    size: hiToSa.size + saToHi.size,
    /** One word, for the rule engines' word lookups. */
    lookupWord(word: string, direction: 'hi_to_sa' | 'sa_to_hi'): string | undefined {
      const w = norm(word);
      return direction === 'hi_to_sa' ? hiWord.get(w) : saWord.get(foldSantaliSpelling(w));
    },
    lookup(text: string, direction: 'hi_to_sa' | 'sa_to_hi'): { text: string; item: VerifiedItem } | null {
      const t = norm(text);
      if (!t) return null;
      if (direction === 'hi_to_sa') { const it = hiToSa.get(t); return it ? { text: it.santali, item: it } : null; }
      const it = saToHi.get(foldSantaliSpelling(t));
      return it ? { text: it.hindi.split(' / ')[0].trim(), item: it } : null;
    }
  };
}

const index = buildTeacherIndex(approved as VerifiedItem[]);
export const teacherVerifiedCount = index.size;
/** Approved and corrected items with a teacher's name, for the server's word maps. */
export const teacherVerifiedItems = (): VerifiedItem[] =>
  (approved as VerifiedItem[]).filter(it => (it.status === 'approved' || it.status === 'corrected') && it.santali && isHindiTranslation(it.hindi) && it.teachers?.length);
export const lookupTeacherVerified = (text: string, direction: 'hi_to_sa' | 'sa_to_hi') => index.lookup(text, direction);
export const lookupTeacherVerifiedWord = (word: string, direction: 'hi_to_sa' | 'sa_to_hi') => index.lookupWord(word, direction);
