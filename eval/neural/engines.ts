/**
 * Request builders, response parsers and a retrying caller for the neural engines the app uses.
 * Pure apart from the injected fetch, so tests need no network. Stage 3, unit U1.
 */
import { devanagariToOlChiki, olChikiToDevanagari, hasOlChiki } from '../../src/lib/santaliScriptBridge';
import { buildAppPrompt, type Dir } from './prompt';

export type Engine = 'gemini' | 'bhashini' | 'sarvam';
export const ENGINES: Engine[] = ['gemini', 'bhashini', 'sarvam'];
export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen'; // the app's first choice in server.ts
export const SARVAM_MODEL = 'sarvam-105b-conversations';
export const BHASHINI_SERVICE = 'ai4bharat/indictrans-v2-all-gpu--t4';

export interface EvalCase { id: string; direction: Dir; source: string; reference: string; origin?: string }
export interface EngineKeys { gemini?: string; bhashiniInference?: string; bhashiniUdyat?: string; sarvam?: string }
export interface EngineResult { hypothesis: string; layer: string; raw?: string; error?: string; ms: number }
export interface Deps {
  fetch: typeof fetch; keys: EngineKeys; model?: string; timeoutMs?: number;
  sleep?: (ms: number) => Promise<void>;
}
interface Req { url: string; init: { method: string; headers: Record<string, string>; body: string } }

function stripFences(s: string): string {
  return (s || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
}
function pickFromJsonOrText(raw: string, dir: Dir): string {
  const clean = stripFences(raw);
  if (!clean) return '';
  try {
    const j = JSON.parse(clean);
    return String((dir === 'sa_to_hi' ? j.hindi_translation : j.santali_devanagari) || '').trim();
  } catch {
    return clean.startsWith('{') ? '' : clean.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/<\/?(?:user_text|santali_lexical_draft|think)>/g, '').trim();
  }
}

export function buildGeminiRequest(system: string, user: string, model: string, key: string): Req {
  return {
    url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: { responseMimeType: 'application/json' }
      })
    }
  };
}
export function parseGeminiResponse(body: any, dir: Dir): string {
  const text = (body?.candidates?.[0]?.content?.parts || []).map((p: any) => p?.text || '').join('');
  return pickFromJsonOrText(text, dir);
}

export function buildBhashiniRequest(text: string, dir: Dir, inferenceKey: string, udyatKey?: string): Req {
  const saSource = dir === 'sa_to_hi';
  const source = saSource && !hasOlChiki(text) ? devanagariToOlChiki(text) : text;
  return {
    url: 'https://dhruva-api.bhashini.gov.in/services/inference/pipeline',
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: inferenceKey, ...(udyatKey ? { ulcaApiKey: udyatKey } : {}) },
      body: JSON.stringify({
        pipelineTasks: [{
          taskType: 'translation',
          config: {
            language: {
              sourceLanguage: saSource ? 'sat' : 'hi', sourceScriptCode: saSource ? 'sat_Olck' : 'hin_Deva',
              targetLanguage: saSource ? 'hi' : 'sat', targetScriptCode: saSource ? 'hin_Deva' : 'sat_Olck'
            },
            serviceId: BHASHINI_SERVICE
          }
        }],
        inputData: { input: [{ source: source.trim() }] }
      })
    }
  };
}
export function parseBhashiniResponse(body: any, dir: Dir): { text: string; raw: string } {
  const raw = String(body?.pipelineResponse?.[0]?.output?.[0]?.target || '').trim();
  const text = dir === 'hi_to_sa' && hasOlChiki(raw) ? olChikiToDevanagari(raw) : raw;
  return { text, raw };
}

export function buildSarvamRequest(system: string, user: string, key: string): Req {
  return {
    url: 'https://api.sarvam.ai/v1/chat/completions',
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'api-subscription-key': key },
      body: JSON.stringify({
        model: SARVAM_MODEL,
        messages: [{ role: 'system', content: system.slice(0, 12000) }, { role: 'user', content: user }],
        max_tokens: 1000, temperature: 0.65
      })
    }
  };
}
export function parseSarvamResponse(body: any, dir: Dir): string {
  const m = body?.choices?.[0]?.message;
  return pickFromJsonOrText(String(m?.content || m?.reasoning_content || ''), dir);
}

export function hasKey(engine: Engine, keys: EngineKeys): boolean {
  return !!(engine === 'gemini' ? keys.gemini : engine === 'bhashini' ? keys.bhashiniInference : keys.sarvam);
}

export async function translateCase(engine: Engine, c: EvalCase, deps: Deps): Promise<EngineResult> {
  const t0 = Date.now();
  const model = deps.model || DEFAULT_GEMINI_MODEL;
  const layer = engine === 'gemini' ? `gemini:${model}` : engine === 'sarvam' ? `sarvam:${SARVAM_MODEL}` : 'bhashini:indictrans2';
  if (!hasKey(engine, deps.keys)) return { hypothesis: '', layer, error: 'no_key', ms: 0 };
  const sleep = deps.sleep || ((ms: number) => new Promise<void>(r => setTimeout(r, ms)));
  let req: Req;
  if (engine === 'bhashini') req = buildBhashiniRequest(c.source, c.direction, deps.keys.bhashiniInference!, deps.keys.bhashiniUdyat);
  else {
    const p = buildAppPrompt(c.source, c.direction);
    req = engine === 'gemini' ? buildGeminiRequest(p.system, p.user, model, deps.keys.gemini!) : buildSarvamRequest(p.system, p.user, deps.keys.sarvam!);
  }
  let lastErr = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), deps.timeoutMs ?? 30000);
    try {
      const resp = await deps.fetch(req.url, { ...req.init, signal: ctl.signal } as any);
      if (!resp.ok) {
        lastErr = `http_${resp.status}`;
        if ((resp.status === 429 || resp.status >= 500) && attempt === 0) { await sleep(2000); continue; }
        break;
      }
      const body = await resp.json();
      let hypothesis = '', raw: string | undefined;
      if (engine === 'gemini') hypothesis = parseGeminiResponse(body, c.direction);
      else if (engine === 'sarvam') hypothesis = parseSarvamResponse(body, c.direction);
      else ({ text: hypothesis, raw } = parseBhashiniResponse(body, c.direction));
      if (!hypothesis) return { hypothesis: '', layer, raw, error: 'empty', ms: Date.now() - t0 };
      return { hypothesis, layer, raw, ms: Date.now() - t0 };
    } catch (e: any) {
      lastErr = `fetch_error:${String(e?.message || e).slice(0, 80)}`;
      if (attempt === 0) { await sleep(2000); continue; }
    } finally {
      clearTimeout(timer);
    }
  }
  return { hypothesis: '', layer, error: lastErr, ms: Date.now() - t0 };
}
