/**
 * U10: turn the hand-transcribed pages of a reference book (TSV: page, Hindi, Santali) into
 * data/reference/reference_book.json (public since 27 Dec, U14, so the phone app can use it).
 * Run again after correcting a page.
 * Usage: bun run eval/build_reference_book.ts [transcribedDir] [data/reference/reference_book.json]
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fixBookSpelling, type ReferenceEntry } from '../src/lib/referenceBook';

const [dir = '/mnt/project-files/bhashadeep-sources/transcribed', out = 'data/reference/reference_book.json'] = process.argv.slice(2);
const BOOK = 'संताली भाषा व्याकरण एवं साहित्य (शिवांगन पब्लिकेशन)';
const kindOf = (file: string, hindi: string): ReferenceEntry['kind'] =>
  /^(anuvad|vakya)\d*_/.test(file) ? 'sentence' : /\s/.test(hindi.replace(/\([^)]*\)/g, '').trim()) ? 'phrase' : 'word';
const entries: ReferenceEntry[] = [];
const seen = new Set<string>();
for (const f of readdirSync(dir).filter(n => n.endsWith('.tsv')).sort()) {
  for (const line of readFileSync(join(dir, f), 'utf8').split('\n')) {
    const [page, hindi, santali] = line.split('\t').map(x => (x || '').trim());
    if (!hindi || !santali || !/^\d+$/.test(page)) continue;
    const key = `${hindi}|${santali}`;
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push({ hindi: hindi.normalize('NFC'), santali: fixBookSpelling(santali), kind: kindOf(f, hindi), page: Number(page), book: BOOK });
  }
}
// Page order, so the book's own first answer for a word wins when two pages disagree
entries.sort((a, b) => a.page - b.page);
const firstByHindi = new Map<string, string>();
let disagree = 0;
for (const e of entries) {
  if (e.kind === 'sentence') continue;
  const k = e.hindi.replace(/\([^)]*\)/g, '').trim();
  const prev = firstByHindi.get(k);
  if (prev === undefined) firstByHindi.set(k, e.santali); else if (prev !== e.santali) disagree++;
}
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(entries, null, 1) + '\n');
const count = (k: string) => entries.filter(e => e.kind === k).length;
console.log(JSON.stringify({ entries: entries.length, words: count('word'), phrases: count('phrase'), sentences: count('sentence'), same_hindi_other_santali: disagree }));
