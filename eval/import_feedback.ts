/**
 * U12: turn 👍/👎 files from the app into corrections served to everyone.
 * Reads the CSV files people download with "मेरे सुधार डाउनलोड करें" (put them in
 * data/feedback/ or pass paths) and a server's data/feedback/feedback.jsonl. A pair is kept when a
 * teacher gave it in one of these files, or two different people agree. Writes
 * data/verified/community_corrections.json, which the app, the server and the eval read.
 * Usage: bun run eval/import_feedback.ts [file ...]
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseCsv } from '../src/review/reviewStore';
import { parseFeedbackCsv, promoteFeedback, validateFeedback, type FeedbackRecord } from '../src/lib/feedbackStore';

const dir = 'data/feedback';
const args = process.argv.slice(2);
const files = args.length ? args : existsSync(dir) ? readdirSync(dir).filter(n => /\.(csv|jsonl)$/i.test(n)).map(n => join(dir, n)) : [];
const records: FeedbackRecord[] = [];
for (const f of files) {
  const text = readFileSync(f, 'utf8');
  if (/\.jsonl$/i.test(f)) for (const l of text.split('\n')) { try { const r = l.trim() && validateFeedback(JSON.parse(l)); if (r) records.push(r); } catch { /* skip a bad line */ } }
  else records.push(...parseFeedbackCsv(text));
}
// No test leakage: a held-out test sentence is never served
const heldOut = new Set<string>();
for (const f of readdirSync('eval/data').filter(n => /^heldout_.*\.csv$/.test(n)))
  for (const r of parseCsv(readFileSync(join('eval/data', f), 'utf8')).slice(1)) for (const c of r) heldOut.add(c.normalize('NFC').trim());
let leaked = 0;
const items = promoteFeedback(records, { trustTeacherRole: true }).filter(it => { const bad = heldOut.has(it.santali) || heldOut.has(it.hindi); if (bad) leaked++; return !bad; });
writeFileSync('data/verified/community_corrections.json', JSON.stringify(items, null, 1) + '\n');
console.log(JSON.stringify({ files: files.length, records: records.length, shared_corrections: items.length, held_out_skipped: leaked }));
