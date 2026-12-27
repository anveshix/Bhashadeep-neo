/**
 * BHASHA DEEP-Neo — In-Band Confidence Level Stream Extractor & Stripper
 *
 * Extracts a calibrated `confidence_level` (0.0 to 1.0) emitted in-band by Gemini
 * within the exact same translation API invocation (`[[CONF:0.94]]` or `CONFIDENCE: 0.94`),
 * while stripping all metadata bytes before SSE chunks reach the browser client.
 *
 * Performance Guarantee:
 * - Zero first-token latency penalty: normal Devanagari / Ol Chiki / Latin tokens pass
 *   straight through immediately without buffering.
 * - Holdback activates ONLY when a `[` or `<` sentinel prefix appears, and holds at most
 *   24 characters until matched or disproven — handles arbitrary SSE chunk splits cleanly.
 */

export interface ExtractedConfidence {
  confidence: number | null;
  source: 'model_inband' | 'heuristic_fallback' | 'none';
}

export const IN_BAND_CONFIDENCE_DIRECTIVE = `
IN-BAND TELEMETRY FOOTER (MANDATORY — ZERO LATENCY IMPACT):
- Stream the pure translated text immediately starting from the very first token.
- ONLY AFTER the final character of your translation, append the exact machine tag [[CONF:X.XX]] where X.XX is your calibrated translation accuracy confidence between 0.00 and 1.00 (example: [[CONF:0.94]]).
- Emit NOTHING after [[CONF:X.XX]].`;

const FULL_TAG_REGEX = /\[\[\s*CONF(?:IDENCE)?\s*[:=]\s*([01](?:\.\d{1,3})?|\.\d{1,3})\s*\]\]/gi;
const ALT_TAG_REGEX = /(?:<\s*confidence\s*>\s*([01](?:\.\d{1,3})?)\s*<\s*\/\s*confidence\s*>|\[\s*CONF(?:IDENCE)?\s*[:=]\s*([01](?:\.\d{1,3})?)\s*\])/gi;

export function clampConfidence(val: number): number {
  if (!Number.isFinite(val)) return 0.85;
  return Math.max(0, Math.min(1, Number(val.toFixed(3))));
}

/**
 * Parses a standalone `CONFIDENCE: 0.92` line (used by single-call voice SSE).
 */
export function parseConfidenceValue(raw: string | undefined | null): number | null {
  if (!raw) return null;
  const match = String(raw).match(/([01](?:\.\d{1,3})?|\.\d{1,3})/);
  if (!match) return null;
  const parsed = Number.parseFloat(match[1]);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1) return null;
  return clampConfidence(parsed);
}

/**
 * Strips any in-band confidence tags from a complete string and returns both clean text & score.
 */
export function stripConfidenceTags(rawText: string): { cleanText: string; confidence: number | null } {
  if (!rawText) return { cleanText: '', confidence: null };
  let captured: number | null = null;

  let cleaned = rawText.replace(FULL_TAG_REGEX, (_full, numStr) => {
    const val = parseConfidenceValue(numStr);
    if (val !== null) captured = val;
    return '';
  });

  cleaned = cleaned.replace(ALT_TAG_REGEX, (_full, g1, g2) => {
    const val = parseConfidenceValue(g1 || g2);
    if (val !== null && captured === null) captured = val;
    return '';
  });

  return {
    cleanText: cleaned.replace(/[ \t]+$/gm, '').trimEnd(),
    confidence: captured,
  };
}

/**
 * Deterministic fallback confidence estimator when a failover engine (Sarvam / Offline)
 * does not emit an in-band confidence footer.
 */
export function estimateFallbackConfidence(
  sourceText: string,
  translatedText: string,
  cacheHit: boolean
): number {
  if (cacheHit) return 0.99;
  const srcLen = (sourceText || '').trim().length;
  const outLen = (translatedText || '').trim().length;
  if (outLen === 0) return 0.0;
  if (srcLen === 0) return 0.78;
  const ratio = outLen / Math.max(1, srcLen);
  if (ratio < 0.25 || ratio > 3.8) return 0.64;
  return 0.84;
}

/**
 * Streaming zero-latency interceptor for `/api/gemini/stream`.
 * Intercepts `[[CONF:0.xx]]` across arbitrary chunk boundaries so the frontend
 * receives only clean Santali/Hindi text while the server captures `confidence_level`.
 */
export class InBandConfidenceStreamFilter {
  private holdback = '';
  private parsedConfidence: number | null = null;
  private emittedChars = 0;

  /**
   * Processes one streaming chunk and returns ONLY clean text safe to stream to the client.
   */
  public push(chunkText: string): string {
    if (!chunkText) return '';
    const combined = this.holdback + chunkText;
    this.holdback = '';

    // 1. Strip any complete confidence tag present in the current window
    let work = combined.replace(FULL_TAG_REGEX, (_full, numStr) => {
      const val = parseConfidenceValue(numStr);
      if (val !== null) this.parsedConfidence = val;
      return '';
    });
    work = work.replace(ALT_TAG_REGEX, (_full, g1, g2) => {
      const val = parseConfidenceValue(g1 || g2);
      if (val !== null && this.parsedConfidence === null) this.parsedConfidence = val;
      return '';
    });

    // 2. Check if the tail could be the start of a split `[[CONF:...]]` or `<confidence>` tag
    const tailWindow = Math.min(work.length, 24);
    const tailStart = work.length - tailWindow;
    const tail = work.slice(tailStart);

    const candidateIdx = this.findPotentialTagPrefixIndex(tail);
    if (candidateIdx !== -1) {
      const cutPos = tailStart + candidateIdx;
      this.holdback = work.slice(cutPos);
      const safeOut = work.slice(0, cutPos);
      this.emittedChars += safeOut.length;
      return safeOut;
    }

    this.emittedChars += work.length;
    return work;
  }

  /**
   * Flushes any non-tag tail text at stream completion and returns extracted confidence.
   */
  public flush(): { remainingText: string; confidence: number | null; emittedChars: number } {
    if (!this.holdback) {
      return {
        remainingText: '',
        confidence: this.parsedConfidence,
        emittedChars: this.emittedChars,
      };
    }

    const { cleanText, confidence } = stripConfidenceTags(this.holdback);
    if (confidence !== null && this.parsedConfidence === null) {
      this.parsedConfidence = confidence;
    }
    this.holdback = '';
    this.emittedChars += cleanText.length;

    return {
      remainingText: cleanText,
      confidence: this.parsedConfidence,
      emittedChars: this.emittedChars,
    };
  }

  private findPotentialTagPrefixIndex(tail: string): number {
    // Look for `[` or `<` from left to right inside the last 24 chars
    for (let i = 0; i < tail.length; i++) {
      const ch = tail[i];
      if (ch === '[' || ch === '<') {
        const sub = tail.slice(i);
        // Match partial prefix of `[[CONF:0.95]]`, `[CONF:0.95]`, or `<confidence>0.95</confidence>`
        if (
          /^\[(?:\[(?:C(?:O(?:N(?:F(?:I(?:D(?:E(?:N(?:C(?:E)?)?)?)?)?)?)?)?)?)?)?(?:\s*[:=]\s*[01.]*\d*\s*\]?\]?)?$/i.test(sub) ||
          /^<\s*c(?:o(?:n(?:f(?:i(?:d(?:e(?:n(?:c(?:e)?)?)?)?)?)?)?)?)?(?:\s*>\s*[01.]*\d*(?:<\/?c?[a-z]*>?)?)?$/i.test(sub)
        ) {
          return i;
        }
      }
    }
    return -1;
  }
}

/**
 * Appends the in-band confidence footer instruction to a translation systemInstruction
 * if it is not already present (and never alters JSON-schema prompts).
 */
export function attachInBandConfidenceInstruction(config: any): any {
  if (!config || typeof config !== 'object') return config;
  if (config.responseMimeType === 'application/json' || config.responseSchema) {
    return config;
  }

  const sysInstr =
    typeof config.systemInstruction === 'string'
      ? config.systemInstruction
      : Array.isArray(config.systemInstruction?.parts)
      ? config.systemInstruction.parts.map((p: any) => p?.text || '').join('\n')
      : '';

  if (!sysInstr) return config;

  // Apply to translation / Santali-Hindi prompts only (avoid injecting into Miru chat XML tags)
  const isTranslationPrompt =
    /(?:translate|अनुवाद|santhal pargana|utrahi|santali|संथाली)/i.test(sysInstr) &&
    !sysInstr.includes('<followup>') &&
    !sysInstr.includes('[[CONF:');

  if (!isTranslationPrompt) return config;

  return {
    ...config,
    systemInstruction: `${sysInstr}\n${IN_BAND_CONFIDENCE_DIRECTIVE}`,
  };
}
