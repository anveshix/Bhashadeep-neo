/**
 * U12: corrections that people gave with 👎 in the app and that passed the sharing rule in
 * feedbackStore.ts (two people agree, or a teacher's file the owner imported). The committed list
 * is data/verified/community_corrections.json (eval/import_feedback.ts writes it); a server also
 * adds what arrives at POST /api/feedback.
 */
import shipped from '../../data/verified/community_corrections.json';
import { buildTeacherIndex, type VerifiedItem } from './teacherVerified';
import { lookupDeviceCorrection, type Direction } from './feedbackStore';

let items: VerifiedItem[] = shipped as VerifiedItem[];
let index = buildTeacherIndex(items);
/** Server: add pairs promoted from live feedback. Shipped pairs stay; newer pairs come first. */
export function setLiveCorrections(live: VerifiedItem[]) { items = [...live, ...(shipped as VerifiedItem[])]; index = buildTeacherIndex(items); return index.size; }
export const lookupCommunityCorrection = (text: string, dir: Direction) => index.lookup(text, dir);
export const lookupCommunityWord = (word: string, dir: Direction) => index.lookupWord(word, dir);
export const communityCorrectionCount = () => index.size;

/** What the app serves first: this person's own correction, then a shared one. */
export function lookupCorrection(text: string, dir: Direction): { text: string; kind: 'mine' | 'community'; by?: string[] } | null {
  const mine = lookupDeviceCorrection(text, dir);
  if (mine) return { text: mine, kind: 'mine' };
  const shared = index.lookup(text, dir);
  return shared ? { text: shared.text, kind: 'community', by: shared.item.teachers } : null;
}
