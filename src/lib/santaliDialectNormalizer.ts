import {
  applyDomanSahuSameerStandard,
  getDomanSahuSameerPromptDirectives
} from './domanSahuSameerUtrahiRules';
import { detectInputLanguage } from './santhalParganaEngine';

/**
 * BHASHA DEEP:Neo — Santali Regional Dialect Adapter & Normalizer
 * =================================================================
 * Covers 5 Major Santali Dialect Zones:
 * 1. Santhal Pargana (Standard Utrahi Literary & Administrative Baseline - Canonical Pivot)
 * 2. Singhbhum / Kolhan (Southern Jharkhand Variant - Ho/Mundari contact zone)
 * 3. West Bengal / Rarh-Banga (Eastern Contact Variant - Bankura, Purulia, Birbhum, Jhargram)
 * 4. Odisha / Mayurbhanj & Keonjhar (Southern-Eastern Classical & Ol Chiki Heartland Variant)
 * 5. Assam / Tea-Garden & North Bengal Diaspora (Assamese/Sadri/Bodo contact zone)
 */

export type DialectCode = 'santhal_pargana' | 'singhbhum' | 'west_bengal' | 'odisha' | 'assam';
export type ToneCode = 'formal' | 'conversational' | 'folk' | 'educational';

export interface DialectDetectionResult {
  detectedDialect: DialectCode;
  confidence: number;
  markersFound: string[];
}

export interface DialectAdapterConfig {
  sourceDialect?: DialectCode;
  targetDialect?: DialectCode;
  tone?: ToneCode;
}

// Whole-word regional lexical & phonological markers (matched strictly by whole token, NEVER substring!)
const WEST_BENGAL_WHOLE_WORDS = new Set(['गोए', 'चोलोः', 'चोलोक्', 'हुड़', 'दोः', 'झारग्राम', 'पुरुलिया', 'बांकुरा', 'बीरभूम']);
const SINGHBHUM_WHOLE_WORDS = new Set(['कोल्हान', 'सिंहभूम', 'सरायकेला', 'चाइबासा', 'दाम्तो', 'इगि']);
const ODISHA_WHOLE_WORDS = new Set(['मयूरभंज', 'केओंझर', 'केओेंझर', 'ओडिशा', 'बरिपदा', 'उलचिकी']);
const ASSAM_WHOLE_WORDS = new Set(['असम', 'कोकराझार', 'सोनीतपुर', 'साद्री', 'तेजपुर', 'डिब्रूगढ़']);
const SANTHAL_PARGANA_WHOLE_WORDS = new Set([
  'दुमका', 'देवघर', 'साहिबगंज', 'पाकुड़', 'गोड्डा', 'जामताड़ा', 'संताल', 'परगना',
  'जोहार', 'गोमके', 'मानोनोर', 'चालाः', 'हिजुः', 'मेनाःआ', 'काना', 'ओड़ाः', 'दाः',
  'तेहेञ्', 'गापा', 'होला', 'चेलेका', 'चिलेका', 'चेत्', 'ओकातेम', 'आडी', 'नापाय'
]);

function tokenizeDevanagariWords(text: string): string[] {
  return text
    .replace(/[।.,!?:;"'“”‘’()[\]{}—–\-/|\\]+/g, ' ')
    .split(/\s+/)
    .map(w => w.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * 1. Dialect Detection (`detectSantaliDialect`)
 * Uses strict whole-word token matching so Santhal Pargana words like `काना`, `मेनाः`, `बाबा`,
 * `बाङ्`, `गोमके` are NEVER misclassified as West Bengal dialect.
 */
export function detectSantaliDialect(text: string): DialectDetectionResult {
  if (!text || typeof text !== 'string') {
    return { detectedDialect: 'santhal_pargana', confidence: 0.95, markersFound: ['default_baseline'] };
  }

  const tokens = tokenizeDevanagariWords(text);
  const markersFound: string[] = [];
  let wbScore = 0;
  let sbScore = 0;
  let odScore = 0;
  let asScore = 0;
  let spScore = 2; // Santhal Pargana Utrahi default baseline

  for (const tok of tokens) {
    if (WEST_BENGAL_WHOLE_WORDS.has(tok)) {
      wbScore += 2;
      markersFound.push(`wb:${tok}`);
    }
    if (SINGHBHUM_WHOLE_WORDS.has(tok)) {
      sbScore += 2;
      markersFound.push(`singhbhum:${tok}`);
    }
    if (ODISHA_WHOLE_WORDS.has(tok)) {
      odScore += 2;
      markersFound.push(`odisha:${tok}`);
    }
    if (ASSAM_WHOLE_WORDS.has(tok)) {
      asScore += 2;
      markersFound.push(`assam:${tok}`);
    }
    if (SANTHAL_PARGANA_WHOLE_WORDS.has(tok)) {
      spScore += 2;
      markersFound.push(`santhal_pargana:${tok}`);
    }
  }

  if (/चाय\s+बगान/u.test(text)) {
    asScore += 2;
    markersFound.push('assam:चाय बगान');
  }

  const maxScore = Math.max(spScore, wbScore, sbScore, odScore, asScore);
  if (maxScore === wbScore && wbScore > spScore) {
    return { detectedDialect: 'west_bengal', confidence: Math.min(0.92, 0.5 + wbScore * 0.1), markersFound };
  }
  if (maxScore === sbScore && sbScore > spScore) {
    return { detectedDialect: 'singhbhum', confidence: Math.min(0.92, 0.5 + sbScore * 0.1), markersFound };
  }
  if (maxScore === odScore && odScore > spScore) {
    return { detectedDialect: 'odisha', confidence: Math.min(0.92, 0.5 + odScore * 0.1), markersFound };
  }
  if (maxScore === asScore && asScore > spScore) {
    return { detectedDialect: 'assam', confidence: Math.min(0.92, 0.5 + asScore * 0.1), markersFound };
  }

  return {
    detectedDialect: 'santhal_pargana',
    confidence: 0.92,
    markersFound: markersFound.length ? markersFound : ['standard_pargana_baseline']
  };
}

/**
 * 2. Inbound Normalization (`normalizeDialectToCanonical`)
 * ONLY normalizes Santali input! Leaves Hindi and English input 100% untouched.
 * Converts regional rounded-vowel spellings and inconsistent glottal markers into clean
 * Santhal Pargana Devanagari without deleting valid words or clitics.
 */
export function normalizeDialectToCanonical(text: string, sourceDialect?: DialectCode): string {
  if (!text || typeof text !== 'string') return '';
  let cleaned = text.trim();
  if (!cleaned) return '';

  // CRITICAL GUARD: NEVER normalize Hindi or English source text as Santali!
  const langInfo = detectInputLanguage(cleaned);
  if (!langInfo.isSantali || langInfo.language !== 'santali_deva') {
    return cleaned;
  }

  // West Bengal rounded-vowel normalization (whole-word safe)
  if (sourceDialect === 'west_bengal' || /(?<![\u0900-\u097F])(चोलोः|चोलोक्|हुड़|दोः)(?![\u0900-\u097F])/u.test(cleaned)) {
    cleaned = cleaned
      .replace(/(?<![\u0900-\u097F])चोलोः(?![\u0900-\u097F])/gu, 'चालाः')
      .replace(/(?<![\u0900-\u097F])चोलोक्(?![\u0900-\u097F])/gu, 'चालाः')
      .replace(/(?<![\u0900-\u097F])हुड़(?![\u0900-\u097F])/gu, 'होड़')
      .replace(/(?<![\u0900-\u097F])दोः(?![\u0900-\u097F])/gu, 'दाः');
  }

  // Standardize avagraha glottal stop (ऽ -> ः) cleanly
  cleaned = cleaned.replace(/([\u0900-\u097F])ऽ/gu, '$1ः');

  // Apply safe Santhal Pargana Utrahi orthography cleanup
  cleaned = applyDomanSahuSameerStandard(cleaned, true);

  return cleaned;
}

/**
 * 3. Outbound Tonal & Dialect Adaptation (`adaptOutputToTargetDialect`)
 * Preserves unified Santhal Pargana Devanagari output cleanly without clobbering `ः` <-> `क्`.
 */
export function adaptOutputToTargetDialect(
  canonicalSantali: string,
  targetDialect: DialectCode = 'santhal_pargana',
  tone: ToneCode = 'formal'
): string {
  if (!canonicalSantali || typeof canonicalSantali !== 'string') return '';
  let adapted = canonicalSantali.trim();
  if (!adapted) return '';

  // Apply safe Santhal Pargana orthography polish (non-destructive)
  adapted = applyDomanSahuSameerStandard(adapted, true);

  // Apply target regional flavor ONLY when explicitly requested outside Santhal Pargana
  if (targetDialect === 'west_bengal') {
    if (tone === 'conversational' && !/(?:ना|ना।|ना\?)$/u.test(adapted)) {
      adapted = adapted.replace(/[।᱾]?$/u, ' ना।');
    }
  }

  return adapted.replace(/\s{2,}/g, ' ').trim();
}

/**
 * 4. Tonal & Dialect System Prompt Injector (`buildDialectAndToneSystemPrompt`)
 */
export interface PromptTunerConfig {
  sourceDialect?: DialectCode;
  targetDialect?: DialectCode;
  tone?: ToneCode;
}

export function buildDialectAndToneSystemPrompt(config?: PromptTunerConfig): string {
  const src = config?.sourceDialect || 'santhal_pargana';
  const tgt = config?.targetDialect || 'santhal_pargana';
  const tone = config?.tone || 'formal';

  return `
[DIALECT & TONAL TUNER DIRECTIVES]
- ACTIVE SOURCE DIALECT: ${src}
- TARGET OUTPUT DIALECT: ${tgt} (Default: Santhal Pargana Utrahi Standard)
- REGISTER / TONE: ${tone} (formal | conversational | educational | folk)

${getDomanSahuSameerPromptDirectives()}

TONAL CALIBRATION:
- \`formal\` (प्रशासनिक/औपचारिक): Use respectful honorifics (\`गोमके\`, \`सानाम को\`), complete polypersonal verb agreement, and dignified constructions (\`हुयुःआ\`, \`मेनाःआ\`, \`लाकती काना\`).
- \`conversational\` (दैनिक बोलचाल): Use warm, natural Santhal Pargana cadence, natural pre-verbal subject clitics (\`तेञ्\`, \`तेम\`, \`ओकातेम\`), and natural inclusive/exclusive pronouns (\`आलाङ्\`, \`आबो\` vs \`आले\`).
- \`educational\` (शैक्षणिक / NCERT): Clear, unambiguous, child-friendly SOV sentence structure with standard textbook terminology.
- \`folk\` (सांस्कृतिक / लोक-शैली): Rich idiomatic Munda imagery, rhythmic cadence, and traditional Baha/Sohrai cultural register.
`.trim();
}
