/**
 * Bhasha Deep eval: scores the neural engines (Gemini, Bhashini IndicTrans2, Sarvam) on a frozen test set.
 * Stage 3, unit U1 of docs/specs/accuracy-95.md. Keys come only from environment variables:
 *   GEMINI_API_KEY, BHASHINI_INFERENCE_KEY, BHASHINI_UDYAT_KEY (optional), SARVAM_API_KEY
 * Usage: bun run eval/translate_neural.ts (or npx tsx eval/translate_neural.ts) <test.csv> <outdir> [--engines gemini,bhashini,sarvam] [--model name] [--limit n]
 * Output: <outdir>/<engine>.jsonl, readable by eval/score.py. Keys are never written anywhere.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseCsv } from './lib/csv';
import { ENGINES, hasKey, translateCase, type Engine, type EngineKeys, type EvalCase } from './neural/engines';

export interface Args { testPath: string; outDir: string; engines: Engine[]; model?: string; limit?: number }

export function parseArgs(argv: string[]): Args {
  const pos: string[] = []; let engines: Engine[] = [...ENGINES]; let model: string | undefined; let limit: number | undefined;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--engines') {
      engines = argv[++i].split(',').map(s => s.trim()) as Engine[];
      for (const e of engines) if (!ENGINES.includes(e)) throw new Error(`unknown engine: ${e}`);
    } else if (a === '--model') model = argv[++i];
    else if (a === '--limit') limit = Number(argv[++i]);
    else pos.push(a);
  }
  if (pos.length < 2) throw new Error('usage: translate_neural.ts <test.csv> <outdir> [--engines ...] [--model ...] [--limit n]');
  return { testPath: pos[0], outDir: pos[1], engines, model, limit };
}

export async function runNeural(args: Args, deps: { fetch: typeof fetch; keys: EngineKeys; sleep?: (ms: number) => Promise<void>; log?: (s: string) => void }) {
  const log = deps.log || console.log;
  let cases = parseCsv(readFileSync(args.testPath, 'utf-8')) as unknown as EvalCase[];
  if (args.limit) cases = cases.slice(0, args.limit);
  mkdirSync(args.outDir, { recursive: true });
  const skipped: Engine[] = []; const counts: Record<string, { ok: number; errors: number }> = {};
  for (const engine of args.engines) {
    if (!hasKey(engine, deps.keys)) { skipped.push(engine); log(`skip ${engine}: no key`); continue; }
    const lines: string[] = []; const c = { ok: 0, errors: 0 };
    for (const tc of cases) {
      const r = await translateCase(engine, tc, { fetch: deps.fetch, keys: deps.keys, model: args.model, sleep: deps.sleep });
      r.error ? c.errors++ : c.ok++;
      lines.push(JSON.stringify({ ...tc, hypothesis: r.hypothesis, layer: r.layer, raw: r.raw, error: r.error, ms: r.ms }));
    }
    writeFileSync(join(args.outDir, `${engine}.jsonl`), lines.join('\n') + '\n');
    counts[engine] = c;
    log(`${engine}: ${c.ok} ok, ${c.errors} errors -> ${join(args.outDir, engine + '.jsonl')}`);
  }
  return { skipped, counts };
}

// import.meta.main is bun-only; under Node (npx tsx, as in CI) fall back to the script path
const isMain = (import.meta as any).main ?? /translate_neural\.ts$/.test(process.argv[1] || '');
if (isMain) {
  const env = process.env;
  runNeural(parseArgs(process.argv.slice(2)), {
    fetch,
    keys: { gemini: env.GEMINI_API_KEY || env.API_KEY, bhashiniInference: env.BHASHINI_INFERENCE_KEY, bhashiniUdyat: env.BHASHINI_UDYAT_KEY, sarvam: env.SARVAM_API_KEY }
  }).catch(e => { console.error(String(e?.message || e)); process.exit(1); });
}
