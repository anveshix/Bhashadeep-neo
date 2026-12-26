/**
 * U9: read official Santali sources (textbooks, bilingual circulars) that Paras supplies, and list
 * the Santali words and lines the app does not have yet, for teachers. Nothing goes into the app.
 *
 * Source files and their output stay in the private project folder, never in this public repo,
 * until Paras confirms the department's permission. Each file must be listed in the source
 * register (source-register.md in the same folder) so the permission letter can cite it.
 *
 * Usage: bun run eval/ingest_sources.ts [sourceDir] [outDir]
 *   defaults: /mnt/project-files/bhashadeep-sources/raw  /mnt/project-files/bhashadeep-sources/review
 * Reads .pdf (with poppler's pdftotext, already on the machine) and .txt files.
 */
import { Database } from 'bun:sqlite';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { initialDictionary } from '../src/data/dictionary';
import { OFFLINE_CORPUS_ENTRIES } from '../src/data/offlineCorpus';
import { SANTHAL_PARGANA_PARALLEL_SENTENCES } from '../src/lib/santhalParganaEngine';
import { foldSantaliSpelling, standardizeSantaliSpelling } from '../src/lib/santaliOrthography';
import { classifyWord, devanagariWords, looksGarbled, santaliShare } from './lib/sourceText';

const [srcDir = '/mnt/project-files/bhashadeep-sources/raw', outDir = '/mnt/project-files/bhashadeep-sources/review'] = process.argv.slice(2);
if (/bhashadeep-neo/.test(outDir) && !/\/private_sources\//.test(outDir)) throw new Error('Output must stay outside the public repo');

// What the app already knows
const santali = new Set<string>(), hindi = new Set<string>();
const addSa = (s: string) => { for (const w of foldSantaliSpelling(s || '').split(' ')) if (w) santali.add(w); };
const db = new Database('data/bhashadeep_corpus.sqlite', { readonly: true });
for (const r of db.query('select hindi h, santali_devanagari s from corpus_entries').all() as any[]) {
  addSa(r.s); for (const w of devanagariWords(r.h)) hindi.add(w);
}
db.close();
for (const e of initialDictionary as any[]) { addSa(e.santali_deva); for (const x of e.examples || []) addSa(x.santali_deva); }
for (const e of OFFLINE_CORPUS_ENTRIES as any[]) addSa(e.santali || '');
for (const e of SANTHAL_PARGANA_PARALLEL_SENTENCES as any[]) addSa(e.santali || e.sa || '');
for (const w of [...santali]) hindi.delete(w);

const readText = (path: string) => path.endsWith('.pdf')
  ? execFileSync('pdftotext', ['-layout', '-enc', 'UTF-8', path, '-'], { maxBuffer: 1 << 28 }).toString('utf8')
  : readFileSync(path, 'utf8');

type NewWord = { word: string; standard: string; count: number; sources: Set<string>; example: string; garbled: boolean };
const newWords = new Map<string, NewWord>();
const lines: string[][] = [];
const perSource: Record<string, { lines: number; santali_lines: number; garbled_lines: number; new_words: number }> = {};
for (const f of readdirSync(srcDir).filter(n => /\.(pdf|txt)$/i.test(n)).sort()) {
  const src = basename(f), text = readText(join(srcDir, f));
  const stats = (perSource[src] = { lines: 0, santali_lines: 0, garbled_lines: 0, new_words: 0 });
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!devanagariWords(line).length) continue;
    stats.lines++;
    const garbled = looksGarbled(line);
    if (garbled) stats.garbled_lines++;
    const share = santaliShare(line, santali, hindi);
    if (share < 0.5) continue;
    stats.santali_lines++;
    const fresh = devanagariWords(line).filter(w => classifyWord(w, santali, hindi) === 'new');
    lines.push([src, line, share.toFixed(2), garbled ? 'yes' : '', fresh.join(' ')]);
    for (const w of fresh) {
      const key = foldSantaliSpelling(w);
      const n = newWords.get(key) || { word: w, standard: standardizeSantaliSpelling(w) || w, count: 0, sources: new Set(), example: line, garbled };
      if (!newWords.has(key)) stats.new_words++;
      n.count++; n.sources.add(src); newWords.set(key, n);
    }
  }
}

mkdirSync(outDir, { recursive: true });
const q = (x: string) => `"${String(x ?? '').replace(/"/g, '""')}"`;
writeFileSync(join(outDir, 'source_new_words.csv'), '\uFEFF' + ['santali_word,app_standard_spelling,uses,sources,example_line,old_font_text,hindi_meaning,teacher_ok,teacher_correction',
  ...[...newWords.values()].sort((a, b) => b.count - a.count)
    .map(n => [q(n.word), q(n.standard === n.word ? '' : n.standard), n.count, q([...n.sources].join('; ')), q(n.example), n.garbled ? 'yes' : '', '', '', ''].join(','))].join('\n') + '\n');
writeFileSync(join(outDir, 'source_santali_lines.csv'), '\uFEFF' + ['source,line,santali_share,old_font_text,new_words,hindi_meaning,teacher_ok,teacher_correction',
  ...lines.map(l => [q(l[0]), q(l[1]), l[2], l[3], q(l[4]), '', '', ''].join(','))].join('\n') + '\n');
const summary = { sources: perSource, new_words: newWords.size, santali_lines: lines.length };
writeFileSync(join(outDir, 'source_summary.json'), JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify(summary, null, 2));
