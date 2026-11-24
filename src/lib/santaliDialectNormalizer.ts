import {
  applyDomanSahuSameerStandard,
  getDomanSahuSameerPromptDirectives
} from './domanSahuSameerUtrahiRules';

/**
 * BHASHA DEEP:Neo — Santali Regional Dialect Adapter & Normalizer
 * =================================================================
 * Covers 5 Major Santali Dialect Zones:
 * 1. Santhal Pargana (Standard Literary & Administrative Baseline - Canonical Pivot)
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

// Regional Lexical & Phonological Markers
const WEST_BENGAL_MARKERS = ['गो', 'ना', 'बा', 'गोए', 'चोलोः', 'हुड़', 'दोः', 'झारग्राम', 'पुरुलिया', 'बांकुरा'];
const SINGHBHUM_MARKERS = ['हो', 'कोल्हान', 'सिंहभूम', 'सरायकेला', 'चाइबासा', 'दाम्तो', 'इगि'];
const ODISHA_MARKERS = ['मयूरभंज', 'केओेंझर', 'ओडिशा', 'बरिपदा', 'उलचिकी', 'जाहेर'];
const ASSAM_MARKERS = ['असम', 'चाय बगान', 'कोकराझार', 'सोनीतपुर', 'साद्री', 'तेजपुर', 'डिब्रूगढ़'];
const SANTHAL_PARGANA_MARKERS = ['दुमका', 'देवघर', 'साहिबगंज', 'पाकुड़', 'गोड्डा', 'जामताड़ा', 'जोहार', 'गोमके', 'मानोनोर'];

/**
 * 1. Dialect Detection (`detectSantaliDialect`)
 */
export function detectSantaliDialect(text: string): DialectDetectionResult {
  if (!text || typeof text !== 'string') {
    return { detectedDialect: 'santhal_pargana', confidence: 0.95, markersFound: ['default_baseline'] };
  }

  const lower = text.toLowerCase();
  const markersFound: string[] = [];
  let wbScore = 0;
  let sbScore = 0;
  let odScore = 0;
  let asScore = 0;
  let spScore = 1; // baseline

  for (const m of WEST_BENGAL_MARKERS) {
    if (lower.includes(m.toLowerCase())) {
      wbScore += 2;
      markersFound.push(`wb:${m}`);
    }
  }
  for (const m of SINGHBHUM_MARKERS) {
    if (lower.includes(m.toLowerCase())) {
      sbScore += 2;
      markersFound.push(`singhbhum:${m}`);
    }
  }
  for (const m of ODISHA_MARKERS) {
    if (lower.includes(m.toLowerCase())) {
      odScore += 2;
      markersFound.push(`odisha:${m}`);
    }
  }
  for (const m of ASSAM_MARKERS) {
    if (lower.includes(m.toLowerCase())) {
      asScore += 2;
      markersFound.push(`assam:${m}`);
    }
  }
  for (const m of SANTHAL_PARGANA_MARKERS) {
    if (lower.includes(m.toLowerCase())) {
      spScore += 1;
      markersFound.push(`santhal_pargana:${m}`);
    }
  }

  // Phonetic rounding / dialectal shibboleths
  if (/चोलोः|दोः|हुड़/u.test(text)) {
    wbScore += 3;
    markersFound.push('wb_vowel_rounding');
  }
  if (/मयूरभंज|केओेंझर/u.test(text)) {
    odScore += 3;
    markersFound.push('odisha_heartland');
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

  return { detectedDialect: 'santhal_pargana', confidence: 0.88, markersFound: markersFound.length ? markersFound : ['standard_pargana_baseline'] };
}

/**
 * 2. Inbound Normalization (`normalizeDialectToCanonical`)
 * Converts regional phonological spellings, vowel shifts, and contact loanwords
 * into Standard Santhal Pargana Canonical Devanagari & Ol Chiki.
 */
export function normalizeDialectToCanonical(text: string, sourceDialect?: DialectCode): string {
  if (!text || typeof text !== 'string') return '';
  let cleaned = text.trim();

  // West Bengal rounded vowel normalization
  if (sourceDialect === 'west_bengal' || /चोलोः|हुड़|दोः/u.test(cleaned)) {
    cleaned = cleaned
      .replace(/चोलोः/gu, 'चालाः')
      .replace(/चोलोक्/gu, 'चालाक्')
      .replace(/हुड़/gu, 'होड़')
      .replace(/दोः/gu, 'दाः');
  }

  // Normalize regional discourse tag particles in strict canonical text
  cleaned = cleaned
    .replace(/\b(गो|ना|बा|गोए)\b/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  // Standardize inconsistent glottal stops (ऽ -> ः) and checked consonants
  cleaned = cleaned
    .replace(/दाऽ/gu, 'दाः')
    .replace(/ओड़ाक/gu, 'ओड़ाः')
    .replace(/ओड़ाक्/gu, 'ओड़ाः');

  // Apply Pandit Doman Sahu Sameer Utrahi Standard (Santhal Pargana norm)
  cleaned = applyDomanSahuSameerStandard(cleaned);

  return cleaned;
}

/**
 * 3. Outbound Tonal & Dialect Adaptation (`adaptOutputToTargetDialect`)
 * Adapts greeting particles, discourse markers, and regional lexical preferences
 * without violating Santali SOV grammar or introducing non-Santali scripts.
 */
export function adaptOutputToTargetDialect(
  canonicalSantali: string,
  targetDialect: DialectCode = 'santhal_pargana',
  tone: ToneCode = 'formal'
): string {
  if (!canonicalSantali || typeof canonicalSantali !== 'string') return '';
  let adapted = canonicalSantali.trim();

  // Enforce Doman Sahu Sameer Utrahi standard on outbound output as well
  adapted = applyDomanSahuSameerStandard(adapted);

  // Apply tone transformations
  if (tone === 'formal') {
    // Elevate with administrative honorifics if applicable
  } else if (tone === 'conversational') {
    // Natural cadence
  }

  // Apply target regional flavor
  if (targetDialect === 'west_bengal') {
    if (tone === 'conversational' && !adapted.endsWith('ना')) {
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
- TARGET OUTPUT DIALECT: ${tgt} (Default: Santhal Pargana Canonical Standard)
- REGISTER / TONE: ${tone} (Administrative/Formal | Classroom/NCERT | Conversational/Warm | Folk/Cultural)

${getDomanSahuSameerPromptDirectives()}

STRICT DIALECTAL & TONAL RULES:
1. PHONOLOGICAL & ORTHOGRAPHIC PRECISION:
   - Preserve exact checked consonants (\`क्, च्, त्, प्\`), nasalized vowels (\`ँ, ं\`), and strict checked terminal stops per Doman Sahu Sameer.
   - Never allow Bengali/Odia/Assamese/Hindi script characters or raw loanwords to leak into Santali output.
2. REGIONAL LEXICAL HARMONIZATION:
   - If input contains Assam (Sadri/Assamese-influenced), West Bengal (Bankura/Purulia rounded vowels), Odisha (Mayurbhanj), or Singhbhum regional variants, accurately comprehend the regional nuance and map it to authentic Munda semantics.
   - If target is \`santhal_pargana\` (or default), enforce pure Dumka / Doman Sahu Sameer Santhal Pargana literary standard.
3. TONAL CALIBRATION:
   - \`formal\` (प्रशासनिक/औपचारिक): Use respectful honorifics (\`मानोनोर\`, \`गोमके\`, \`सानाम को\`), complete polypersonal verb agreement, and dignified passive/impersonal constructions (\`हुयुःआ\`, \`मेनाःआ\`).
   - \`conversational\` (दैनिक बोलचाल): Use warm, natural interactive particles (\`गे\`, \`दो\`, \`ना\`, \`या\`, \`हो\`), fluid contractions, and natural inclusive/exclusive pronouns (\`आलाङ\` vs \`आले\`).
   - \`educational\` (शैक्षणिक / NCERT): Clear, unambiguous, child-friendly SOV sentence structure with standard textbook terminology.
   - \`folk\` (सांस्कृतिक / लोक-शैली): Rich idiomatic Munda imagery, rhythmic cadence, and traditional Baha/Sohrai cultural register.
`.trim();
}
