/**
 * U4 vocabulary review list: Santali words that the clean corpus writes in more than one way.
 * Groups words by their convention-folded key and lists each spelling with its count and the
 * Sameer-standard form, so Santali teachers can confirm the one standard spelling.
 * Read-only on the corpus. Usage: bun run eval/report_spelling_variants.ts [out.csv]
 */
import { Database } from 'bun:sqlite';
import { writeFileSync } from 'node:fs';
import { isServablePair } from '../src/lib/corpusQuality';
import { foldSantaliSpelling, standardizeSantaliSpelling } from '../src/lib/santaliOrthography';

const db = new Database('data/bhashadeep_corpus.sqlite', { readonly: true });
const rows = (db.query('select hindi h, santali_devanagari s from corpus_entries').all() as any[]).filter(r => isServablePair(r.h, r.s));
const groups = new Map<string, Map<string, number>>();
for (const r of rows) {
  for (const w of r.s.replace(/\([^)]*\)/g, ' ').split(/[\s।॥.,!?;:"'“”‘’()[\]{}—–\-/|]+/)) {
    if (!w || /[A-Za-z0-9०-९]/.test(w) || w.length < 2) continue;
    const k = foldSantaliSpelling(w);
    if (!k) continue;
    const g = groups.get(k) ?? new Map<string, number>();
    g.set(w, (g.get(w) || 0) + 1);
    groups.set(k, g);
  }
}
const multi = [...groups.entries()].filter(([, g]) => g.size > 1)
  .map(([k, g]) => ({ k, total: [...g.values()].reduce((a, b) => a + b, 0), forms: [...g.entries()].sort((a, b) => b[1] - a[1]) }))
  .sort((a, b) => b.total - a.total);
const q = (x: string) => `"${String(x).replace(/"/g, '""')}"`;
const lines = ['rank,total_uses,spellings_found,most_used,sameer_standard,teacher_choice,teacher_note'];
multi.slice(0, 500).forEach((m, i) => {
  const top = m.forms[0][0];
  lines.push([i + 1, m.total, q(m.forms.map(([f, n]) => `${f} (${n})`).join(' | ')), q(top), q(standardizeSantaliSpelling(top)), '', ''].join(','));
});
writeFileSync(process.argv[2] || 'data/review/santali_spelling_variants.csv', '\uFEFF' + lines.join('\n') + '\n');
console.log(JSON.stringify({ clean_rows: rows.length, distinct_words: groups.size, words_with_variants: multi.length, written: Math.min(500, multi.length) }));
db.close();
