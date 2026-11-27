// Token & Cost Telemetry Engine for Bhasha Deep
// Tracks exact token consumption, AI invocation rates, cache efficiency, and cost calculations

export type TranslationSource = 'exact_cache' | 'local_tm' | 'gemini_flash';

export interface TranslationTelemetryRecord {
  id: string;
  timestamp: number;
  sourceText: string;
  translatedText: string;
  sourceLang: string;
  targetLang: string;
  translationSource: TranslationSource;
  cacheHit: boolean;
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
  thinkingTokens: number;
  latencyMs: number;
  model: string;
  estimatedCostUsd: number;
}

export interface TelemetrySummary {
  totalTranslations: number;
  aiCalls: number;
  aiCallsPer1000: number;
  cacheHits: number;
  cacheHitRate: number; // percentage
  localTranslations: number;
  localTranslationRate: number; // percentage
  geminiFallbackRate: number; // percentage
  totalInputTokens: number;
  totalOutputTokens: number;
  totalThinkingTokens: number;
  totalCachedTokens: number;
  totalEstimatedCostUsd: number;
  costPer1000Usd: number;
  costPer1000Inr: number;
  costFor2000ConcurrentPerHour: number;
  avgLatencyMs: number;
}

// Pricing rates based on Gemini 2.5 Flash / Flash-Lite ($ / 1M tokens)
// Input: $0.075 / 1M tokens ($0.000075 / 1k)
// Output: $0.30 / 1M tokens ($0.0003 / 1k)
// Cached Input: $0.01875 / 1M tokens
const INPUT_TOKEN_PRICE_PER_MILLION = 0.075;
const OUTPUT_TOKEN_PRICE_PER_MILLION = 0.30;
const CACHED_TOKEN_PRICE_PER_MILLION = 0.01875;
const USD_TO_INR_RATE = 86.5;

class TokenTelemetryEngine {
  private records: TranslationTelemetryRecord[] = [];
  private listeners = new Set<(summary: TelemetrySummary, latestRecord?: TranslationTelemetryRecord) => void>();
  private readonly STORAGE_KEY = 'bhasha_deep_token_telemetry_v1';
  private readonly MAX_RECORDS = 500;

  constructor() {
    this.loadFromStorage();
  }

  private loadFromStorage() {
    try {
      if (typeof window === 'undefined') return;
      const raw = localStorage.getItem(this.STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          this.records = parsed.slice(-this.MAX_RECORDS);
        }
      }
    } catch (e) {
      console.warn('Failed to load token telemetry from storage', e);
    }
  }

  private saveToStorage() {
    try {
      if (typeof window === 'undefined') return;
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.records.slice(-this.MAX_RECORDS)));
    } catch (e) {
      console.warn('Failed to save token telemetry to storage', e);
    }
  }

  public calculateCost(inputTokens: number, outputTokens: number, cachedTokens: number = 0): number {
    const regularInput = Math.max(0, inputTokens - cachedTokens);
    const inputCost = (regularInput / 1_000_000) * INPUT_TOKEN_PRICE_PER_MILLION;
    const cachedCost = (cachedTokens / 1_000_000) * CACHED_TOKEN_PRICE_PER_MILLION;
    const outputCost = (outputTokens / 1_000_000) * OUTPUT_TOKEN_PRICE_PER_MILLION;
    return Number((inputCost + cachedCost + outputCost).toFixed(7));
  }

  public estimateTokens(text: string): number {
    if (!text) return 0;
    // For Indic / Devanagari script, characters typically produce ~1.5 to 2.5 tokens per 3-4 chars.
    // Clean split for words and symbols:
    const words = text.trim().split(/\s+/).filter(Boolean);
    const charCount = text.length;
    return Math.max(1, Math.round(words.length * 1.3 + charCount * 0.4));
  }

  public record(params: {
    sourceText: string;
    translatedText: string;
    sourceLang: string;
    targetLang: string;
    translationSource: TranslationSource;
    cacheHit?: boolean;
    inputTokens?: number;
    outputTokens?: number;
    cachedTokens?: number;
    thinkingTokens?: number;
    latencyMs: number;
    model?: string;
  }): TranslationTelemetryRecord {
    const isAi = params.translationSource === 'gemini_flash';
    const isCache = params.translationSource === 'exact_cache';

    let inputTokens = params.inputTokens ?? 0;
    let outputTokens = params.outputTokens ?? 0;
    const cachedTokens = params.cachedTokens ?? 0;
    const thinkingTokens = params.thinkingTokens ?? 0;

    // If AI was invoked but SDK didn't return usage numbers (e.g. streaming end), estimate safely
    if (isAi && inputTokens === 0) {
      inputTokens = this.estimateTokens(params.sourceText) + 80; // prompt instructions
    }
    if (isAi && outputTokens === 0) {
      outputTokens = this.estimateTokens(params.translatedText) + thinkingTokens;
    }

    const estimatedCostUsd = isAi ? this.calculateCost(inputTokens, outputTokens, cachedTokens) : 0;

    const record: TranslationTelemetryRecord = {
      id: `${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      timestamp: Date.now(),
      sourceText: params.sourceText,
      translatedText: params.translatedText,
      sourceLang: params.sourceLang,
      targetLang: params.targetLang,
      translationSource: params.translationSource,
      cacheHit: params.cacheHit ?? isCache,
      inputTokens,
      outputTokens,
      cachedTokens,
      thinkingTokens,
      latencyMs: Math.round(params.latencyMs),
      model: params.model || (isAi ? 'gemini-4-hydrogen' : 'local-hybrid-router'),
      estimatedCostUsd
    };

    this.records.push(record);
    if (this.records.length > this.MAX_RECORDS) {
      this.records.shift();
    }
    this.saveToStorage();

    const summary = this.getSummary();
    this.listeners.forEach(cb => {
      try {
        cb(summary, record);
      } catch (err) {
        console.error('Error in telemetry listener:', err);
      }
    });

    return record;
  }

  public getSummary(): TelemetrySummary {
    const total = this.records.length;
    if (total === 0) {
      return {
        totalTranslations: 0,
        aiCalls: 0,
        aiCallsPer1000: 0,
        cacheHits: 0,
        cacheHitRate: 0,
        localTranslations: 0,
        localTranslationRate: 0,
        geminiFallbackRate: 0,
        totalInputTokens: 0,
        totalOutputTokens: 0,
        totalThinkingTokens: 0,
        totalCachedTokens: 0,
        totalEstimatedCostUsd: 0,
        costPer1000Usd: 0,
        costPer1000Inr: 0,
        costFor2000ConcurrentPerHour: 0,
        avgLatencyMs: 0
      };
    }

    let aiCalls = 0;
    let cacheHits = 0;
    let localTranslations = 0;
    let totalInputTokens = 0;
    let totalOutputTokens = 0;
    let totalThinkingTokens = 0;
    let totalCachedTokens = 0;
    let totalEstimatedCostUsd = 0;
    let totalLatency = 0;

    for (const r of this.records) {
      if (r.translationSource === 'gemini_flash') {
        aiCalls += 1;
      } else if (r.translationSource === 'exact_cache') {
        cacheHits += 1;
      } else if (r.translationSource === 'local_tm') {
        localTranslations += 1;
      }

      totalInputTokens += r.inputTokens;
      totalOutputTokens += r.outputTokens;
      totalThinkingTokens += r.thinkingTokens;
      totalCachedTokens += r.cachedTokens;
      totalEstimatedCostUsd += r.estimatedCostUsd;
      totalLatency += r.latencyMs;
    }

    const aiCallsPer1000 = Math.round((aiCalls / total) * 1000);
    const cacheHitRate = Number(((cacheHits / total) * 100).toFixed(1));
    const localTranslationRate = Number(((localTranslations / total) * 100).toFixed(1));
    const geminiFallbackRate = Number(((aiCalls / total) * 100).toFixed(1));

    const costPer1000Usd = Number(((totalEstimatedCostUsd / total) * 1000).toFixed(4));
    const costPer1000Inr = Number((costPer1000Usd * USD_TO_INR_RATE).toFixed(2));

    // Standard conversational speed: 2,000 concurrent users translate ~4 sentences/minute
    // = 8,000 translations/minute = 480,000 translations/hour
    const costFor2000ConcurrentPerHour = Number(((480_000 / 1000) * costPer1000Usd).toFixed(2));

    return {
      totalTranslations: total,
      aiCalls,
      aiCallsPer1000,
      cacheHits,
      cacheHitRate,
      localTranslations,
      localTranslationRate,
      geminiFallbackRate,
      totalInputTokens,
      totalOutputTokens,
      totalThinkingTokens,
      totalCachedTokens,
      totalEstimatedCostUsd: Number(totalEstimatedCostUsd.toFixed(6)),
      costPer1000Usd,
      costPer1000Inr,
      costFor2000ConcurrentPerHour,
      avgLatencyMs: Math.round(totalLatency / total)
    };
  }

  public getRecentRecords(limit = 50): TranslationTelemetryRecord[] {
    return [...this.records].reverse().slice(0, limit);
  }

  public subscribe(cb: (summary: TelemetrySummary, latestRecord?: TranslationTelemetryRecord) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  public reset(): void {
    this.records = [];
    try {
      if (typeof window !== 'undefined') {
        localStorage.removeItem(this.STORAGE_KEY);
      }
    } catch (e) {}
    const emptySummary = this.getSummary();
    this.listeners.forEach(cb => cb(emptySummary));
  }

  // Pre-seed sample realistic distribution if empty for instant dashboard visibility
  public seedDemoIfEmpty(): void {
    if (this.records.length > 0) return;
    
    // Seed 10 realistic past events: 6 cache hits, 2 local TM, 2 Gemini calls
    const samples: Array<Partial<TranslationTelemetryRecord> & { sourceText: string; translatedText: string; source: TranslationSource }> = [
      { sourceText: 'नमस्ते', translatedText: 'जोहार', source: 'exact_cache', latencyMs: 1 },
      { sourceText: 'आप कैसे हैं?', translatedText: 'चेलेका मेनामेया?', source: 'exact_cache', latencyMs: 2 },
      { sourceText: 'मेरा नाम मि़रु है', translatedText: 'इञाः ञुतुम मि़रु काना', source: 'local_tm', latencyMs: 3 },
      { sourceText: 'धन्यवाद', translatedText: 'सराहाओ', source: 'exact_cache', latencyMs: 1 },
      { sourceText: 'पानी पियो', translatedText: 'दाः ञूँ मे', source: 'local_tm', latencyMs: 2 },
      { sourceText: 'मैं स्कूल जा रहा हूँ', translatedText: 'इञ इसकाउल सेनः काना', source: 'gemini_flash', latencyMs: 410, inputTokens: 145, outputTokens: 12 },
      { sourceText: 'आज बहुत गर्मी है', translatedText: 'तेहेञ आदि लोलो काना', source: 'exact_cache', latencyMs: 1 },
      { sourceText: 'तुम्हारा घर कहाँ है?', translatedText: 'आमाः ओड़ाः ओका रे?', source: 'exact_cache', latencyMs: 2 },
      { sourceText: 'हम सब मिलकर संथाली सीखेंगे', translatedText: 'आबो सानाम को मिसा काते सांतारी चेदाबो', source: 'gemini_flash', latencyMs: 480, inputTokens: 160, outputTokens: 16 },
      { sourceText: 'शुभ रात्रि', translatedText: 'नापाय निंदा', source: 'exact_cache', latencyMs: 1 },
    ];

    samples.forEach(s => {
      this.record({
        sourceText: s.sourceText,
        translatedText: s.translatedText,
        sourceLang: 'Hindi',
        targetLang: 'Santali (Devanagari)',
        translationSource: s.source,
        cacheHit: s.source === 'exact_cache',
        inputTokens: s.inputTokens || 0,
        outputTokens: s.outputTokens || 0,
        latencyMs: s.latencyMs,
        model: s.source === 'gemini_flash' ? 'gemini-4-hydrogen' : 'local-hybrid-router'
      });
    });
  }
}

export const tokenTelemetry = new TokenTelemetryEngine();
