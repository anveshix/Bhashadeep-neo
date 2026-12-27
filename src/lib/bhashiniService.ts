/**
 * STAGE-2 BHASHINI ULCA NMT INTEGRATION SERVICE (hi <-> sat: hin_Deva <-> sat_Olck / sat_Deva)
 *
 * Calls the server-side /api/bhashini-translate proxy (avoiding browser CORS issues and supporting
 * both server environment Bhashini keys and optional user Settings Bhashini credentials).
 * Automatically bridges Ol Chiki (sat_Olck) <-> Santali Devanagari (sat_Deva) via santaliScriptBridge.
 */

import { getAuthHeaders } from './authSession';
import {
  devanagariToOlChiki,
  olChikiToDevanagari,
  hasOlChiki
} from './santaliScriptBridge';

export interface BhashiniDraftResult {
  available: boolean;
  rawOutput: string;
  santaliDevanagari?: string;
  santaliOlChiki?: string;
  hindiText?: string;
  sourceScript?: string;
  targetScript?: string;
}

/**
 * Fetches baseline Neural Machine Translation (NMT) from Bhashini ULCA (`hi` <-> `sat`) when configured.
 * Fails fast and gracefully (never throws) so Stage-3 Gemini proceeds without delay if unconfigured/offline.
 */
export async function fetchBhashiniNmtDraft(
  text: string,
  sourceLang: 'hi' | 'sat',
  targetLang: 'hi' | 'sat',
  udyatKey?: string,
  inferenceKey?: string,
  signal?: AbortSignal
): Promise<BhashiniDraftResult> {
  if (!text || !text.trim()) {
    return { available: false, rawOutput: '' };
  }

  const storedUdyat = udyatKey || (typeof window !== 'undefined' ? localStorage.getItem('bhashini_udyat_key') || '' : '');
  const storedInference = inferenceKey || (typeof window !== 'undefined' ? localStorage.getItem('bhashini_inference_key') || '' : '');

  // Prepare script-matched input for Bhashini ULCA:
  // Bhashini's Santali NMT models primarily operate on `sat_Olck` (Ol Chiki) <-> `hin_Deva`.
  // If input is Santali in Devanagari, deterministically convert to Ol Chiki before sending to Bhashini!
  const preparedInput = sourceLang === 'sat' && !hasOlChiki(text)
    ? devanagariToOlChiki(text)
    : text;

  const timeoutController = new AbortController();
  const timeoutId = setTimeout(() => timeoutController.abort(), 3800);
  const onExternalAbort = () => timeoutController.abort();
  signal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    const response = await fetch('/api/bhashini-translate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(storedUdyat ? { 'x-bhashini-udyat-key': storedUdyat } : {}),
        ...(storedInference ? { 'x-bhashini-inference-key': storedInference } : {}),
        ...(await getAuthHeaders())
      },
      body: JSON.stringify({
        text: preparedInput,
        sourceLang,
        targetLang,
        sourceScriptCode: sourceLang === 'sat' ? 'sat_Olck' : 'hin_Deva',
        targetScriptCode: targetLang === 'sat' ? 'sat_Olck' : 'hin_Deva'
      }),
      signal: timeoutController.signal
    });

    if (!response.ok) {
      return { available: false, rawOutput: '' };
    }

    const data = await response.json();
    const raw = (data?.translatedText || '').trim();
    if (!raw) {
      return { available: false, rawOutput: '' };
    }

    if (targetLang === 'sat') {
      const deva = hasOlChiki(raw) ? olChikiToDevanagari(raw) : raw;
      const olck = hasOlChiki(raw) ? raw : devanagariToOlChiki(raw);
      return {
        available: true,
        rawOutput: raw,
        santaliDevanagari: deva,
        santaliOlChiki: olck,
        sourceScript: 'hin_Deva',
        targetScript: hasOlChiki(raw) ? 'sat_Olck' : 'sat_Deva'
      };
    } else {
      const hindi = hasOlChiki(raw) ? olChikiToDevanagari(raw) : raw;
      return {
        available: true,
        rawOutput: raw,
        hindiText: hindi,
        sourceScript: 'sat_Olck',
        targetScript: 'hin_Deva'
      };
    }
  } catch {
    return { available: false, rawOutput: '' };
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onExternalAbort);
  }
}

/**
 * Legacy helper preserved for Bhashini Enricher / Dictionary module compatibility
 */
export async function translateWithBhashini(
  text: string,
  sourceLang: 'hi' | 'sat',
  targetLang: 'hi' | 'sat',
  udyatKey: string,
  inferenceKey: string
): Promise<string> {
  const res = await fetchBhashiniNmtDraft(text, sourceLang, targetLang, udyatKey, inferenceKey);
  if (!res.available) {
    throw new Error('Bhashini NMT service unavailable or unconfigured.');
  }
  if (targetLang === 'sat') {
    return res.santaliDevanagari || res.rawOutput;
  }
  return res.hindiText || res.rawOutput;
}

export const bhashiniService = {
  translate: async (opts: {
    text: string;
    sourceLang: string;
    targetLang: string;
    udyatKey?: string;
    inferenceKey?: string;
  }): Promise<string> => {
    const src: 'hi' | 'sat' = opts.sourceLang.toLowerCase().includes('sat') || opts.sourceLang.toLowerCase().includes('santali') ? 'sat' : 'hi';
    const tgt: 'hi' | 'sat' = opts.targetLang.toLowerCase().includes('sat') || opts.targetLang.toLowerCase().includes('santali') ? 'sat' : 'hi';
    return translateWithBhashini(opts.text, src, tgt, opts.udyatKey || '', opts.inferenceKey || '');
  }
};
