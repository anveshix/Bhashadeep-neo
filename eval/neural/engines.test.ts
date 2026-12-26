import { describe, expect, test } from 'bun:test';
import {
  buildGeminiRequest, parseGeminiResponse, buildBhashiniRequest, parseBhashiniResponse,
  buildSarvamRequest, parseSarvamResponse, translateCase, hasKey, type EvalCase
} from './engines';

const hiCase: EvalCase = { id: 'x/hi', direction: 'hi_to_sa', source: 'मेरा घर', reference: 'इञाक् ओड़ाक्' };
const saCase: EvalCase = { id: 'x/sa', direction: 'sa_to_hi', source: 'इञाक् ओड़ाक्', reference: 'मेरा घर' };

function fakeFetch(responses: Array<{ status: number; body: any }>) {
  const calls: Array<{ url: string; init: any }> = [];
  const f = async (url: string, init: any) => {
    calls.push({ url, init });
    const r = responses.shift() ?? { status: 500, body: {} };
    return new Response(JSON.stringify(r.body), { status: r.status });
  };
  return { f: f as unknown as typeof fetch, calls };
}

describe('gemini', () => {
  test('request puts the key in a header, never in the URL', () => {
    const r = buildGeminiRequest('sys', 'usr', 'gemini-x', 'SECRET');
    expect(r.url).not.toContain('SECRET');
    expect(r.url).toContain('/models/gemini-x:generateContent');
    expect(r.init.headers['x-goog-api-key']).toBe('SECRET');
    const body = JSON.parse(r.init.body);
    expect(body.systemInstruction.parts[0].text).toBe('sys');
    expect(body.contents[0].parts[0].text).toBe('usr');
    expect(body.generationConfig.responseMimeType).toBe('application/json');
  });
  test('parses JSON answer by direction', () => {
    const body = { candidates: [{ content: { parts: [{ text: '```json\n{"santali_devanagari":"इञाक् ओड़ाक्","hindi_translation":"मेरा घर"}\n```' }] } }] };
    expect(parseGeminiResponse(body, 'hi_to_sa')).toBe('इञाक् ओड़ाक्');
    expect(parseGeminiResponse(body, 'sa_to_hi')).toBe('मेरा घर');
  });
  test('falls back to plain text, empty on nothing', () => {
    expect(parseGeminiResponse({ candidates: [{ content: { parts: [{ text: 'इञाक्' }] } }] }, 'hi_to_sa')).toBe('इञाक्');
    expect(parseGeminiResponse({}, 'hi_to_sa')).toBe('');
    expect(parseGeminiResponse({ candidates: [{ content: { parts: [{ text: '{"other":1}' }] } }] }, 'hi_to_sa')).toBe('');
  });
  test('translateCase returns the hypothesis and model', async () => {
    const { f, calls } = fakeFetch([{ status: 200, body: { candidates: [{ content: { parts: [{ text: '{"santali_devanagari":"इञाक् ओड़ाक्"}' }] } }] } }]);
    const r = await translateCase('gemini', hiCase, { fetch: f, keys: { gemini: 'K' }, model: 'gemini-x', sleep: async () => {} });
    expect(r.hypothesis).toBe('इञाक् ओड़ाक्');
    expect(r.layer).toBe('gemini:gemini-x');
    expect(calls.length).toBe(1);
  });
});

describe('bhashini', () => {
  test('Santali side is sent and read in Ol Chiki', () => {
    const r = buildBhashiniRequest('इञाक् ओड़ाक्', 'sa_to_hi', 'INF', 'UDY');
    const body = JSON.parse(r.init.body);
    const lang = body.pipelineTasks[0].config.language;
    expect(lang.sourceLanguage).toBe('sat');
    expect(lang.sourceScriptCode).toBe('sat_Olck');
    expect(lang.targetScriptCode).toBe('hin_Deva');
    expect(body.inputData.input[0].source).toMatch(/[\u1C50-\u1C7F]/);
    expect(r.init.headers.Authorization).toBe('INF');
    expect(r.init.headers.ulcaApiKey).toBe('UDY');
    expect(buildBhashiniRequest('मेरा घर', 'hi_to_sa', 'INF').init.headers.ulcaApiKey).toBeUndefined();
  });
  test('Ol Chiki output is converted to Devanagari, raw kept', () => {
    const out = parseBhashiniResponse({ pipelineResponse: [{ output: [{ target: 'ᱤᱧᱟᱜ' }] }] }, 'hi_to_sa');
    expect(out.raw).toBe('ᱤᱧᱟᱜ');
    expect(out.text).toMatch(/[\u0900-\u097F]/);
    expect(parseBhashiniResponse({ pipelineResponse: [{ output: [{ target: 'मेरा घर' }] }] }, 'sa_to_hi').text).toBe('मेरा घर');
    expect(parseBhashiniResponse({}, 'sa_to_hi').text).toBe('');
  });
});

describe('sarvam', () => {
  test('request and parse', () => {
    const r = buildSarvamRequest('sys', 'usr', 'KEY');
    expect(r.init.headers['api-subscription-key']).toBe('KEY');
    expect(JSON.parse(r.init.body).messages.map((m: any) => m.role)).toEqual(['system', 'user']);
    expect(parseSarvamResponse({ choices: [{ message: { content: '{"hindi_translation":"मेरा घर"}' } }] }, 'sa_to_hi')).toBe('मेरा घर');
    expect(parseSarvamResponse({ choices: [{ message: { content: '<think>x</think>इञाक्' } }] }, 'hi_to_sa')).toBe('इञाक्');
    expect(parseSarvamResponse({}, 'hi_to_sa')).toBe('');
  });
});

describe('translateCase', () => {
  test('missing key is reported, no call made', async () => {
    const { f, calls } = fakeFetch([]);
    const r = await translateCase('bhashini', saCase, { fetch: f, keys: {}, sleep: async () => {} });
    expect(r.error).toBe('no_key');
    expect(calls.length).toBe(0);
    expect(hasKey('gemini', { gemini: 'k' })).toBe(true);
    expect(hasKey('sarvam', {})).toBe(false);
  });
  test('retries once on 429, then succeeds', async () => {
    const { f, calls } = fakeFetch([
      { status: 429, body: {} },
      { status: 200, body: { choices: [{ message: { content: '{"santali_devanagari":"ओड़ाक्"}' } }] } }
    ]);
    const r = await translateCase('sarvam', hiCase, { fetch: f, keys: { sarvam: 'k' }, sleep: async () => {} });
    expect(r.hypothesis).toBe('ओड़ाक्');
    expect(calls.length).toBe(2);
  });
  test('gives up after the retry and records the HTTP status', async () => {
    const { f } = fakeFetch([{ status: 503, body: {} }, { status: 503, body: {} }]);
    const r = await translateCase('gemini', hiCase, { fetch: f, keys: { gemini: 'k' }, sleep: async () => {} });
    expect(r.hypothesis).toBe('');
    expect(r.error).toBe('http_503');
  });
  test('400 is not retried', async () => {
    const { f, calls } = fakeFetch([{ status: 400, body: {} }]);
    const r = await translateCase('gemini', hiCase, { fetch: f, keys: { gemini: 'k' }, sleep: async () => {} });
    expect(r.error).toBe('http_400');
    expect(calls.length).toBe(1);
  });
  test('network error is caught', async () => {
    const f = (async () => { throw new Error('boom'); }) as unknown as typeof fetch;
    const r = await translateCase('sarvam', hiCase, { fetch: f, keys: { sarvam: 'k' }, sleep: async () => {} });
    expect(r.error).toContain('boom');
  });
  test('empty answer is an error', async () => {
    const { f } = fakeFetch([{ status: 200, body: {} }]);
    const r = await translateCase('gemini', hiCase, { fetch: f, keys: { gemini: 'k' }, sleep: async () => {} });
    expect(r.error).toBe('empty');
  });
});
