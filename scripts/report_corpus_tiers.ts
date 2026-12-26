/**
 * Prints corpus quality tiers per source file (U2). Read-only.
 * Usage: bun run scripts/report_corpus_tiers.ts [data/bhashadeep_corpus.sqlite]
 */
import { Database } from 'bun:sqlite';
import { assessPair } from '../src/lib/corpusQuality';

const db = new Database(process.argv[2] || 'data/bhashadeep_corpus.sqlite', { readonly: true });
const rows = db.query('select source_file f, hindi h, santali_devanagari s from corpus_entries').all() as any[];
const per: Record<string, Record<string, number>> = {};
for (const r of rows) {
  const a = assessPair(r.h, r.s);
  const k = String(r.f).split('/').pop()!;
  per[k] ??= { rows: 0, clean: 0, suspect: 0, rejected: 0 };
  per[k].rows++; per[k][a.tier]++;
  for (const reason of a.reasons) per[k][reason] = (per[k][reason] || 0) + 1;
}
const total: Record<string, number> = {};
for (const v of Object.values(per)) for (const [k, n] of Object.entries(v)) total[k] = (total[k] || 0) + n;
console.log(JSON.stringify({ ...per, TOTAL: total }, null, 2));
db.close();
