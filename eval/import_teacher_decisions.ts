/**
 * U7a: read the decision files teachers download from the review page and combine them.
 * Approved and corrected items go to data/verified/teacher_approved.json with who approved them
 * and when; disputed items go back to teachers in data/review/teacher_disputed.csv.
 * Nothing is served yet: wiring verified items into translation is the next unit (U7b).
 * Usage: bun run eval/import_teacher_decisions.ts [decisionsDir] [data/verified/teacher_approved.json]
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { combine, parseCsv, parseDecisionsCsv, type Decision, type ReviewItem } from '../src/review/reviewStore';
import { collectReviewSets } from './lib/reviewItems';

const [dir = 'data/teacher_decisions', out = 'data/verified/teacher_approved.json'] = process.argv.slice(2);
const items = new Map<string, ReviewItem>();
for (const s of collectReviewSets()) for (const it of s.items) items.set(it.id, it);
const decisions: Decision[] = [];
const files = readdirSync(dir).filter(f => f.endsWith('.csv'));
for (const f of files) decisions.push(...parseDecisionsCsv(readFileSync(join(dir, f), 'utf8')).filter(d => items.has(d.id)));
const outcomes = combine(decisions, items);
// No test leakage: an item that is word for word a held-out test sentence is never served
const heldOut = new Set<string>();
for (const f of readdirSync('eval/data').filter(n => /^heldout_.*\.csv$/.test(n)))
  for (const r of parseCsv(readFileSync(join('eval/data', f), 'utf8')).slice(1)) for (const c of r) heldOut.add(c.normalize('NFC').trim());
const lastAt = new Map<string, string>();
for (const d of decisions) if ((lastAt.get(d.id) || '') < d.at) lastAt.set(d.id, d.at);
let leaked = 0;
const verified = outcomes.filter(o => o.status === 'approved' || o.status === 'corrected')
  .filter(o => { const it = items.get(o.id)!; const bad = heldOut.has(o.santali.trim()) || heldOut.has(it.hindi.trim()); if (bad) leaked++; return !bad; }).map(o => {
  const it = items.get(o.id)!;
  return { id: o.id, kind: it.kind, santali: o.santali, hindi: it.hindi, status: o.status, teachers: o.teachers, at: lastAt.get(o.id) };
});
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(verified, null, 1) + '\n');
const q = (x: string) => `"${String(x ?? '').replace(/"/g, '""')}"`;
writeFileSync('data/review/teacher_disputed.csv', '\uFEFF' + ['id,santali,hindi,teachers', ...outcomes.filter(o => o.status === 'disputed')
  .map(o => [q(o.id), q(o.santali), q(items.get(o.id)!.hindi), q(o.teachers.join('; '))].join(','))].join('\n') + '\n');
const count = (s: string) => outcomes.filter(o => o.status === s).length;
console.log(JSON.stringify({ files: files.length, decisions: decisions.length, approved: count('approved'), corrected: count('corrected'), rejected: count('rejected'), disputed: count('disputed'), held_out_skipped: leaked }));
