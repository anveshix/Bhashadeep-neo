/**
 * Smart Translation Router (Gemini API -> Sarvam -> Bhashini)
 * Enforces strict 0-error rule: tries Gemini API first, then Sarvam AI, then Bhashini.
 * Bypasses Sarvam for Santali to prevent Bangla misroutes.
 */

import { bhashiniService } from './bhashiniService';
import { createGeminiClient } from './geminiClient';

export interface SmartRouteParams {
  text: string;
  sourceLang: string;
  targetLang: string;
  udyatKey?: string;
  inferenceKey?: string;
  sarvamApiKey?: string;
  geminiApiKey?: string;
  getAI?: () => any;
}

export interface SmartRouteResult {
  translatedText: string;
  provider: 'miru' | 'sarvam' | 'bhashini' | 'local';
  latencyMs: number;
  error?: string;
}

export async function smartRouter(params: SmartRouteParams): Promise<SmartRouteResult> {
  const {
    text,
    sourceLang,
    targetLang,
    udyatKey,
    inferenceKey,
    sarvamApiKey,
    geminiApiKey,
    getAI
  } = params;

  const startTime = Date.now();
  const srcLower = (sourceLang || '').toLowerCase();
  const tgtLower = (targetLang || '').toLowerCase();
  const isSantaliInvolved = srcLower.includes('santali') || srcLower.includes('sat') || tgtLower.includes('santali') || tgtLower.includes('sat');

  // 1. Attempt Gemini API (Miru AI) First
  try {
    const aiClient = getAI ? getAI() : createGeminiClient(() => geminiApiKey || (typeof window !== 'undefined' ? localStorage.getItem('custom_gemini_key') : '') || '');
    
    let targetScriptInstruction = '';
    if (tgtLower.includes('santali') || tgtLower.includes('sat')) {
      targetScriptInstruction = ' Ensure the translation is 100% in Santali using strictly and only Devanagari script. DO NOT USE Ol Chiki (U+1C50-U+1C7F), Bengali/Bangla (U+0980-U+09FF), Odia (U+0B00-U+0B7F), or English/Roman scripts under any circumstances. Only pure Devanagari script is permitted.';
    } else {
      targetScriptInstruction = ` Ensure the translation is strictly in standard Hindi using only Devanagari script. DO NOT USE Bengali/Bangla, Odia, or Ol Chiki scripts.`;
    }

    const hasMultipleLines = text.includes('\n');
    const lineInstruction = hasMultipleLines
      ? ' Preserve exact line breaks (each line of input must have a corresponding translated line in the output in the same order).'
      : '';

    const prompt = `Translate faithfully from ${sourceLang} to ${targetLang}.${targetScriptInstruction}${lineInstruction} Output ONLY the exact translated text without markdown, quotes, explanations, or notes:\n${text}`;
    
    const response = await aiClient.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
    });

    let translated = response.text ? response.text.trim() : '';
    if ((translated.startsWith('"') && translated.endsWith('"')) || (translated.startsWith("'") && translated.endsWith("'"))) {
      translated = translated.slice(1, -1).trim();
    }
    if (translated && translated.trim()) {
      const FORBIDDEN_REGEX = /[\u1C50-\u1C7F\u0980-\u09FF\u0B00-\u0B7F]/;
      if (FORBIDDEN_REGEX.test(translated)) {
        return {
          translatedText: 'ERR_SANTALI_SCRIPT_UNAVAILABLE: [संथाली अनुवाद केवल देवनागरी लिपि में मान्य है]',
          provider: 'local',
          latencyMs: Date.now() - startTime,
          error: 'Non-Devanagari script detected in output.',
        };
      }
      return {
        translatedText: translated.trim(),
        provider: 'miru',
        latencyMs: Date.now() - startTime,
      };
    }
  } catch (geminiErr: any) {
    console.warn('[SmartRouter] Gemini API translation failed, falling back to Sarvam:', geminiErr?.message);
  }

  // 2. Fallback to Sarvam AI (if Sarvam API Key is available AND Santali is NOT involved)
  const activeSarvamKey = sarvamApiKey || (typeof window !== 'undefined' ? localStorage.getItem('sarvam_api_key') : null);
  if (activeSarvamKey && !isSantaliInvolved) {
    try {
      const srcCode = srcLower.includes('hindi') || srcLower === 'hi' ? 'hi-IN' : srcLower.includes('bengali') || srcLower === 'bn' ? 'bn-IN' : 'en-IN';
      const tgtCode = tgtLower.includes('hindi') || tgtLower === 'hi' ? 'hi-IN' : tgtLower.includes('bengali') || tgtLower === 'bn' ? 'bn-IN' : 'hi-IN';

      const sarvamResp = await fetch('/api/sarvam/translate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-sarvam-key': activeSarvamKey.trim(),
        },
        body: JSON.stringify({
          input: text,
          source_language_code: srcCode,
          target_language_code: tgtCode,
          speaker_gender: 'Female',
          mode: 'formal',
        }),
      });

      if (sarvamResp.ok) {
        const sarvamData = await sarvamResp.json();
        const translated = sarvamData.translated_text || sarvamData.text;
        if (translated && typeof translated === 'string' && translated.trim()) {
          return {
            translatedText: translated.trim(),
            provider: 'sarvam',
            latencyMs: Date.now() - startTime,
          };
        }
      }
    } catch (sarvamErr: any) {
      console.warn('[SmartRouter] Sarvam translation failed, falling back to Bhashini:', sarvamErr?.message);
    }
  }

  // 3. Fallback to Bhashini ONLY if Santali is NOT involved (Bhashini Santali pipeline returns Ol Chiki/Bengali script)
  const activeUdyatKey = udyatKey || (typeof window !== 'undefined' ? localStorage.getItem('bhashini_udyat_key') : undefined);
  const activeInferenceKey = inferenceKey || (typeof window !== 'undefined' ? localStorage.getItem('bhashini_inference_key') : undefined);

  if (activeUdyatKey && activeInferenceKey && !isSantaliInvolved) {
    try {
      const translated = await bhashiniService.translate({
        text,
        sourceLang,
        targetLang,
        udyatKey: activeUdyatKey,
        inferenceKey: activeInferenceKey,
      });
      if (translated && translated.trim()) {
        return {
          translatedText: translated.trim(),
          provider: 'bhashini',
          latencyMs: Date.now() - startTime,
        };
      }
    } catch (bhashiniErr: any) {
      console.warn('[SmartRouter] Bhashini translation failed (fallback to local):', bhashiniErr?.message);
    }
  }

  // Absolute fallback
  return {
    translatedText: text,
    provider: 'local',
    latencyMs: Date.now() - startTime,
    error: 'All translation providers (Gemini, Sarvam, Bhashini) failed.',
  };
}
