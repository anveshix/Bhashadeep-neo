/**
 * U2 check: how many of the corpus examples the app puts into the Gemini prompt are suspect pairs.
 * Usage: bun run eval/audit_prompt_examples.ts <test.csv> [repoRoot]
 * repoRoot lets the same audit run against another checkout (e.g. main before U2).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseCsv } from './lib/csv';
import { assessPair } from '../src/lib/corpusQuality';

const [testPath, root = resolve(import.meta.dir, '..')] = process.argv.slice(2);
const { santaliMind } = await import(resolve(root, 'src/lib/santaliReverseEngineeredMind.ts'));
const cases = parseCsv(readFileSync(testPath, 'utf-8'));
let total = 0, suspect = 0; const reasons: Record<string, number> = {};
for (const c of cases) {
  const ex = santaliMind.retrieveAnalogousCorpusExamples(c.source.trim(), c.direction, 5) as any[];
  for (const e of ex) {
    const pair = e.pair || e;
    total++;
    const a = assessPair(pair.hindi || '', pair.santaliDeva || '');
    if (a.tier !== 'clean') { suspect++; for (const r of a.reasons) reasons[r] = (reasons[r] || 0) + 1; }
  }
}
console.log(JSON.stringify({ root, cases: cases.length, examples: total, suspect, suspect_pct: total ? +(100 * suspect / total).toFixed(1) : 0, reasons }));
