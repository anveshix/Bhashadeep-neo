/**
 * U7a: turn the teacher review files in data/review/ into small JSON batches for the review page
 * (public/review/). Only files that are already in this public repo are used; private source
 * extracts stay out. Usage: bun run eval/build_review_batches.ts [public/review] [batchSize]
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReviewKind } from '../src/review/reviewStore';
import { collectReviewSets } from './lib/reviewItems';

const [outDir = 'public/review', size = '200'] = process.argv.slice(2);
const batchSize = Number(size);
const sets = collectReviewSets();

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
const index: Array<{ file: string; kind: ReviewKind; title: string; part: number; parts: number; count: number }> = [];
let n = 0;
for (const s of sets) {
  const seen = new Set<string>();
  const items = s.items.filter(it => it.santali && !seen.has(it.id) && seen.add(it.id));
  const parts = Math.ceil(items.length / batchSize);
  for (let p = 0; p < parts; p++) {
    const file = `batch-${String(++n).padStart(3, '0')}.json`;
    const chunk = items.slice(p * batchSize, (p + 1) * batchSize);
    writeFileSync(join(outDir, file), JSON.stringify(chunk));
    index.push({ file, kind: s.kind, title: s.title, part: p + 1, parts, count: chunk.length });
  }
}
writeFileSync(join(outDir, 'index.json'), JSON.stringify({ generated: new Date().toISOString().slice(0, 10), batches: index }, null, 1));
console.log(JSON.stringify({ batches: index.length, items: index.reduce((a, b) => a + b.count, 0), byKind: Object.fromEntries(sets.map(s => [s.kind, s.items.length])) }));
