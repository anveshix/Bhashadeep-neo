/**
 * U12: 👍/👎 on a translation, with an optional correction (सुधार), from teachers, students and others.
 *
 * Paras on 26 Dec: "जब टीचर्स स्टूडेंट गलत बताएंगे तब सुधार होगा". There is no separate review
 * step: people who use the app correct it. To keep one wrong or careless entry from reaching
 * everyone, a pair is shared only when
 *   - two different people gave the same answer (👍 on it, or the same correction), or
 *   - a teacher gave it, in a file the project owner imports (trustTeacherRole), since a role
 *     typed into a public page cannot be checked.
 * The person's own corrections are used on their own device at once.
 */
import type { VerifiedItem } from './teacherVerified';
import { foldSantaliSpelling } from './santaliOrthography';

export type Direction = 'hi_to_sa' | 'sa_to_hi';
export type Role = 'teacher' | 'student' | 'other';
export type FeedbackRecord = {
  source: string; output: string; direction: Direction; rating: 'up' | 'down';
  correction: string; name: string; role: Role; at: string; device?: string;
};

const MAX = 500;
const clean = (s: unknown) => (typeof s === 'string' ? s : '').normalize('NFC').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim();
const norm = (s: string) => clean(s).replace(/[।?!.,]+$/u, '').trim();

/** A record from the app or a file, or null if it is not usable. */
export function validateFeedback(raw: any): FeedbackRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const source = clean(raw.source), output = clean(raw.output), correction = clean(raw.correction), name = clean(raw.name).slice(0, 60);
  const direction = raw.direction === 'sa_to_hi' ? 'sa_to_hi' : raw.direction === 'hi_to_sa' ? 'hi_to_sa' : null;
  const rating = raw.rating === 'up' ? 'up' : raw.rating === 'down' ? 'down' : null;
  const role: Role = raw.role === 'teacher' ? 'teacher' : raw.role === 'student' ? 'student' : 'other';
  if (!direction || !rating || !source || source.length > MAX || output.length > MAX || correction.length > MAX) return null;
  if (rating === 'up' && !output) return null;
  if (correction && norm(correction) === norm(source)) return null; // a "correction" that copies the input
  const at = typeof raw.at === 'string' && !Number.isNaN(Date.parse(raw.at)) ? raw.at : new Date().toISOString();
  const device = clean(raw.device).slice(0, 64) || undefined;
  return { source, output, direction, rating, correction, name, role, at, device };
}

/** The answer a record vouches for: the correction on 👎, the shown output on 👍. '' for a bare 👎. */
export const answerOf = (r: FeedbackRecord) => (r.rating === 'down' ? r.correction : r.correction || r.output);
const person = (r: FeedbackRecord) => (r.name ? r.name.toLowerCase() : '') || r.device || '';
const key = (r: FeedbackRecord) => `${r.direction}|${r.direction === 'sa_to_hi' ? foldSantaliSpelling(norm(r.source)) : norm(r.source)}`;
const ansKey = (r: FeedbackRecord, a: string) => (r.direction === 'hi_to_sa' ? foldSantaliSpelling(norm(a)) : norm(a));

/** Pairs to share with everyone, in the shape the teacher-approved index reads. */
export function promoteFeedback(records: FeedbackRecord[], opts: { trustTeacherRole?: boolean; minPeople?: number } = {}): VerifiedItem[] {
  const minPeople = Math.max(2, opts.minPeople ?? 2);
  const bySource = new Map<string, FeedbackRecord[]>();
  for (const r of records) { if (!r) continue; const k = key(r); (bySource.get(k) || bySource.set(k, []).get(k)!).push(r); }
  const out: VerifiedItem[] = [];
  for (const [k, rs] of bySource) {
    const sorted = [...rs].sort((a, b) => a.at.localeCompare(b.at));
    let chosen: { answer: string; people: string[]; latest: string; teacher: boolean } | null = null;
    // the latest teacher's answer wins where teachers are trusted
    if (opts.trustTeacherRole) {
      const t = sorted.filter(r => r.role === 'teacher' && answerOf(r)).pop();
      if (t) chosen = { answer: answerOf(t), people: [t.name || 'शिक्षक'], latest: t.at, teacher: true };
    }
    if (!chosen) {
      const votes = new Map<string, { answer: string; people: Set<string>; latest: string }>();
      for (const r of sorted) {
        const a = answerOf(r); const p = person(r);
        if (!a || !p) continue;
        const ak = ansKey(r, a);
        const v = votes.get(ak) || { answer: a, people: new Set<string>(), latest: r.at };
        v.people.add(p); v.latest = r.at; v.answer = a; votes.set(ak, v);
      }
      let best: { answer: string; people: Set<string>; latest: string } | null = null;
      for (const v of votes.values()) if (v.people.size >= minPeople && (!best || v.people.size > best.people.size || (v.people.size === best.people.size && v.latest > best.latest))) best = v;
      if (best) chosen = { answer: best.answer, people: [...best.people], latest: best.latest, teacher: false };
    }
    if (!chosen) continue;
    const first = sorted[0];
    const santali = first.direction === 'hi_to_sa' ? chosen.answer : first.source;
    const hindi = first.direction === 'hi_to_sa' ? first.source : chosen.answer;
    out.push({ id: `feedback:${k}`, kind: 'user_feedback', santali: norm(santali), hindi: norm(hindi), status: 'corrected', teachers: chosen.people, at: chosen.latest });
  }
  return out;
}

const CSV_HEADER = 'source,output,direction,rating,correction,name,role,at';
const q = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
export function feedbackToCsv(records: FeedbackRecord[]): string {
  return [CSV_HEADER, ...records.map(r => [r.source, r.output, r.direction, r.rating, r.correction, r.name, r.role, r.at].map(q).join(','))].join('\n') + '\n';
}

/** Reads a file written by feedbackToCsv. Rows that are not usable are skipped. */
export function parseFeedbackCsv(text: string): FeedbackRecord[] {
  const rows: string[][] = []; let row: string[] = [], cell = '', inQ = false;
  const s = (text || '').replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inQ) { if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') inQ = false; else cell += c; continue; }
    if (c === '"') inQ = true; else if (c === ',') { row.push(cell); cell = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows;
  if (!head) return [];
  const idx = (h: string) => head.indexOf(h);
  const out: FeedbackRecord[] = [];
  for (const r of body) {
    const rec = validateFeedback({ source: r[idx('source')], output: r[idx('output')], direction: r[idx('direction')], rating: r[idx('rating')], correction: r[idx('correction')], name: r[idx('name')], role: r[idx('role')], at: r[idx('at')] });
    if (rec) out.push(rec);
  }
  return out;
}

// ---------------------------------------------------------------- this device
const KEY = 'bhashadeep.feedback.v1';
type Store = Pick<Storage, 'getItem' | 'setItem'>;
const defaultStore = (): Store | null => { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } };

export function loadDeviceFeedback(store: Store | null = defaultStore()): FeedbackRecord[] {
  if (!store) return [];
  try { const v = JSON.parse(store.getItem(KEY) || '[]'); return Array.isArray(v) ? v.map(validateFeedback).filter(Boolean) as FeedbackRecord[] : []; } catch { return []; }
}
export function saveDeviceFeedback(rec: FeedbackRecord, store: Store | null = defaultStore()): FeedbackRecord[] {
  const all = [...loadDeviceFeedback(store), rec].slice(-2000);
  try { store?.setItem(KEY, JSON.stringify(all)); } catch { /* storage full: keep going */ }
  return all;
}
/** The person's own latest correction for this text on this device, if any. */
export function lookupDeviceCorrection(text: string, direction: Direction, store: Store | null = defaultStore()): string | null {
  const probe = validateFeedback({ source: text, output: '', direction, rating: 'down', correction: '' });
  if (!probe) return null;
  const k = key(probe);
  const hit = loadDeviceFeedback(store).filter(r => r.rating === 'down' && r.correction && key(r) === k).pop();
  return hit ? hit.correction : null;
}
