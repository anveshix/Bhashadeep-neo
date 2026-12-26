/**
 * U4 check data: clean corpus sentences rewritten in another Santali spelling convention
 * (क् -> ः, त् -> द, च् -> ज, प् -> ब, halant and nasal marks dropped or swapped), as writers
 * influenced by other scripts or dialect habits often type them. Santali -> Hindi on these shows
 * whether the app still recognises the same sentence. This is a robustness check on lookups,
 * not a translation test: the sentences are in the corpus on purpose.
 * Usage: bun run eval/make_convention_shift.ts eval/data/convention_shift_100.csv
 */
import { Database } from 'bun:sqlite';
import { writeFileSync } from 'node:fs';
import { isServablePair } from '../src/lib/corpusQuality';

function shift(s: string): string {
  return s
    .replace(/([ािीुूेैोौ])क्(?=\s|$|[।?!,])/g, '$1ः')
    .replace(/त्(?=\s|$|[।?!,])/g, 'द')
    .replace(/च्(?=\s|$|[।?!,])/g, 'ज')
    .replace(/प्(?=\s|$|[।?!,])/g, 'ब')
    .replace(/ञ्/g, 'ञ')
    .replace(/ँ/g, 'ं');
}

let seed = 20261226;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const db = new Database('data/bhashadeep_corpus.sqlite', { readonly: true });
const rows = (db.query('select id, hindi h, santali_devanagari s from corpus_entries where is_dropin = 0 order by id').all() as any[])
  .filter(r => isServablePair(r.h, r.s) && r.s.split(' ').length >= 3 && !/[\/()]/.test(r.h + r.s) && shift(r.s) !== r.s);
const picked: any[] = [];
while (picked.length < 100 && rows.length) picked.push(rows.splice(Math.floor(rand() * rows.length), 1)[0]);
const q = (x: string) => `"${x.replace(/"/g, '""')}"`;
const out = ['id,direction,source,reference,origin', ...picked.map(r => [q(`${r.id}/shift`), 'sa_to_hi', q(shift(r.s)), q(r.h), 'convention_shift'].join(','))];
writeFileSync(process.argv[2] || 'eval/data/convention_shift_100.csv', out.join('\n') + '\n');
console.log(`eligible ${rows.length + picked.length}, written ${picked.length}`);
db.close();
