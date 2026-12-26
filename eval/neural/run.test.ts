import { describe, expect, test } from 'bun:test';
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runNeural, parseArgs } from '../translate_neural';

describe('parseArgs', () => {
  test('defaults and flags', () => {
    expect(parseArgs(['t.csv', 'out'])).toEqual({ testPath: 't.csv', outDir: 'out', engines: ['gemini', 'bhashini', 'sarvam'], model: undefined, limit: undefined });
    expect(parseArgs(['t.csv', 'out', '--engines', 'gemini', '--model', 'm', '--limit', '3'])).toEqual({ testPath: 't.csv', outDir: 'out', engines: ['gemini'], model: 'm', limit: 3 });
  });
  test('rejects unknown engines and missing paths', () => {
    expect(() => parseArgs(['t.csv', 'out', '--engines', 'foo'])).toThrow();
    expect(() => parseArgs(['t.csv'])).toThrow();
  });
});

describe('runNeural', () => {
  test('writes one jsonl per engine with keys, skips the rest', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'bd-eval-'));
    const csv = join(dir, 't.csv');
    writeFileSync(csv, 'id,direction,source,reference,origin\na,hi_to_sa,मेरा घर,इञाक् ओड़ाक्,t\nb,sa_to_hi,इञाक् ओड़ाक्,मेरा घर,t\n');
    const f = (async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"santali_devanagari":"S","hindi_translation":"H"}' }] } }] }), { status: 200 })) as unknown as typeof fetch;
    const summary = await runNeural(
      { testPath: csv, outDir: dir, engines: ['gemini', 'bhashini'], model: 'm', limit: undefined },
      { fetch: f, keys: { gemini: 'k' }, sleep: async () => {}, log: () => {} }
    );
    expect(summary.skipped).toEqual(['bhashini']);
    expect(existsSync(join(dir, 'bhashini.jsonl'))).toBe(false);
    const rows = readFileSync(join(dir, 'gemini.jsonl'), 'utf-8').trim().split('\n').map(l => JSON.parse(l));
    expect(rows.map(r => r.hypothesis)).toEqual(['S', 'H']);
    expect(rows[0].reference).toBe('इञाक् ओड़ाक्');
    expect(summary.counts.gemini).toEqual({ ok: 2, errors: 0 });
  });
  test('limit cuts the cases', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'bd-eval-'));
    const csv = join(dir, 't.csv');
    writeFileSync(csv, 'id,direction,source,reference\na,hi_to_sa,x,y\nb,hi_to_sa,x,y\n');
    const f = (async () => new Response('{}', { status: 400 })) as unknown as typeof fetch;
    const s = await runNeural({ testPath: csv, outDir: dir, engines: ['sarvam'], limit: 1 }, { fetch: f, keys: { sarvam: 'k' }, sleep: async () => {}, log: () => {} });
    expect(s.counts.sarvam).toEqual({ ok: 0, errors: 1 });
  });
});
