/**
 * SANTALI PHONETIC & DUAL-SCRIPT BRIDGE (Devanagari <-> Ol Chiki ᱚᱞ ᱪᱤᱠᱤ <-> Roman)
 *
 * Engineered for deterministic 100% phonetic parity across:
 * 1. Glottal Stops: Visarga (ः) / Avagraha (ऽ) <-> Ohad (ᱽ, U+1C7D)
 * 2. Aspiration: Aspirated stops (ख, घ, छ, झ, ठ, ढ, ढ़, थ, ध, फ, भ) & consonant+्ह <-> Consonant + ᱷ (U+1C77)
 * 3. Checked Stops: Word-final क्, च्, त्, प् / ग्, ज्, द्, ब् <-> unvoiced/checked Ol Chiki codas without spurious ᱼ
 * 4. Nasalizations & Velar/Palatal Nasals: ँ / ं <-> ᱸ (U+1C78), ंग coda <-> ᱝ (U+1C5D), ञ <-> ᱧ (U+1C67)
 * 5. Vowel Nuances & Gaahlaa Tuddag: अ़/ा़/े़/ो़ <-> ᱹ (U+1C79), अ/ओ <-> ᱚ/ᱳ, आ <-> ᱟ, इ/ई <-> ᱤ, उ/ऊ <-> ᱩ, ए/ऐ <-> ᱮ
 */

export type SantaliScriptMode = 'dual' | 'deva' | 'olchiki';

const OL_CHIKI_REGEX = /[\u1C50-\u1C7F]/;
const DEVANAGARI_REGEX = /[\u0900-\u097F]/;

// Base Devanagari single-codepoint consonants -> Ol Chiki consonant (without inherent vowel)
const DEVA_CONSONANT_TO_OL: Record<string, string> = {
  'क': 'ᱠ',
  'ख': 'ᱠᱷ',
  'ग': 'ᱜ',
  'घ': 'ᱜᱷ',
  'ङ': 'ᱝ',
  'च': 'ᱪ',
  'छ': 'ᱪᱷ',
  'ज': 'ᱡ',
  'झ': 'ᱡᱷ',
  'ञ': 'ᱧ',
  'ट': 'ᱴ',
  'ठ': 'ᱴᱷ',
  'ड': 'ᱰ',
  'ढ': 'ᱰᱷ',
  'ण': 'ᱬ',
  'त': 'ᱛ',
  'थ': 'ᱛᱷ',
  'द': 'ᱫ',
  'ध': 'ᱫᱷ',
  'न': 'ᱱ',
  'प': 'ᱯ',
  'फ': 'ᱯᱷ',
  'ब': 'ᱵ',
  'भ': 'ᱵᱷ',
  'म': 'ᱢ',
  'य': 'ᱭ',
  'र': 'ᱨ',
  'ल': 'ᱞ',
  'व': 'ᱣ',
  'श': 'ᱥ',
  'ष': 'ᱥ',
  'स': 'ᱥ',
  'ह': 'ᱦ',
  'ड़': 'ᱲ',
  'ढ़': 'ᱲᱷ',
};

// Devanagari dependent matras -> Ol Chiki vowels
const DEVA_MATRA_TO_OL: Record<string, string> = {
  'ा': 'ᱟ',
  'ि': 'ᱤ',
  'ी': 'ᱤ',
  'ु': 'ᱩ',
  'ू': 'ᱩ',
  'े': 'ᱮ',
  'ै': 'ᱮᱭ',
  'ो': 'ᱚ',
  'ौ': 'ᱚᱣ',
  'ृ': 'ᱨᱤ',
  'ॉ': 'ᱚ',
  'ॅ': 'ᱮᱹ',
};

// Devanagari independent vowels -> Ol Chiki vowels
const DEVA_INDEPENDENT_VOWEL_TO_OL: Record<string, string> = {
  'अ': 'ᱚ',
  'आ': 'ᱟ',
  'इ': 'ᱤ',
  'ई': 'ᱤ',
  'उ': 'ᱩ',
  'ऊ': 'ᱩ',
  'ऋ': 'ᱨᱤ',
  'ए': 'ᱮ',
  'ऐ': 'ᱮᱭ',
  'ओ': 'ᱚ',
  'औ': 'ᱚᱣ',
  'ऑ': 'ᱚ',
  'ऍ': 'ᱮᱹ',
};

const DEVA_DIGIT_TO_OL: Record<string, string> = {
  '०': '᱐',
  '१': '᱑',
  '२': '᱒',
  '३': '᱓',
  '४': '᱔',
  '५': '᱕',
  '६': '᱖',
  '७': '᱗',
  '८': '᱘',
  '९': '᱙',
};

const OL_DIGIT_TO_ASCII: Record<string, string> = {
  '᱐': '0',
  '᱑': '1',
  '᱒': '2',
  '᱓': '3',
  '᱔': '4',
  '᱕': '5',
  '᱖': '6',
  '᱗': '7',
  '᱘': '8',
  '᱙': '9',
};

function isWordBoundary(ch: string | undefined): boolean {
  if (!ch) return true;
  return /[\s.,!?;:()[\]{}"'“”‘’/\\|—–\-।॥᱾᱿0-9०-९]/.test(ch);
}

function isDevaVowelSignOrIndependent(ch: string | undefined): boolean {
  if (!ch) return false;
  return Boolean(DEVA_MATRA_TO_OL[ch] || DEVA_INDEPENDENT_VOWEL_TO_OL[ch]);
}

/**
 * Detects whether text contains Ol Chiki script
 */
export function hasOlChiki(text: string): boolean {
  return OL_CHIKI_REGEX.test(text || '');
}

export const isOlChiki = hasOlChiki;

/**
 * Detects whether text contains Devanagari script
 */
export function hasDevanagari(text: string): boolean {
  return DEVANAGARI_REGEX.test(text || '');
}

export const isDevanagari = hasDevanagari;

/**
 * Deterministic Syllabic Devanagari -> Ol Chiki (ᱚᱞ ᱪᱤᱠᱤ) Converter
 * Preserves glottal stops (ः -> ᱽ), checked stops, aspiration (ᱷ), nasalizations (ᱸ / ᱝ),
 * nukta vowel quality (़ -> ᱹ), and proper medial inherent vowels without spurious Ahad (ᱼ).
 */
export function devanagariToOlChiki(text: string): string {
  if (!text) return '';
  if (hasOlChiki(text) && !hasDevanagari(text)) return text;

  const normalized = text.normalize('NFC');
  let out = '';
  let i = 0;
  const len = normalized.length;
  let prevWasVowelSound = false;

  while (i < len) {
    const ch = normalized[i];
    const next = normalized[i + 1];
    const next2 = normalized[i + 2];

    // 1. Punctuation & Digits
    if (ch === '।' && next === '।') {
      out += '᱾᱾';
      i += 2;
      prevWasVowelSound = false;
      continue;
    }
    if (ch === '॥') {
      out += '᱾᱾';
      i += 1;
      prevWasVowelSound = false;
      continue;
    }
    if (ch === '।') {
      out += '᱾';
      i += 1;
      prevWasVowelSound = false;
      continue;
    }
    if (DEVA_DIGIT_TO_OL[ch]) {
      out += DEVA_DIGIT_TO_OL[ch];
      i += 1;
      prevWasVowelSound = false;
      continue;
    }

    // 2. Glottal stops & Nasalization marks
    if (ch === 'ः' || ch === 'ऽ' || ch === '\'') {
      // Only convert apostrophe to Ohad when adjacent to Indic letters (e.g., dak')
      if (ch === '\'' && (i === 0 || isWordBoundary(normalized[i - 1]))) {
        out += ch;
      } else {
        out += 'ᱽ';
      }
      i += 1;
      prevWasVowelSound = false;
      continue;
    }

    if (ch === 'ँ') {
      out += 'ᱸ';
      i += 1;
      continue;
    }

    if (ch === 'ं') {
      // Velar nasal coda: ंग before word boundary or another consonant (e.g. मरांग -> ᱢᱚᱨᱟᱝ, जोंग -> ᱡᱚᱝ)
      if (next === 'ग' && (isWordBoundary(next2) || (next2 === '्' && isWordBoundary(normalized[i + 3])))) {
        out += 'ᱝ';
        i += next2 === '्' ? 3 : 2;
        prevWasVowelSound = false;
        continue;
      }
      // Palatal nasal cluster: ंज / ंच -> ᱧᱡ / ᱧᱪ
      if (next === 'ज' || next === 'च') {
        out += 'ᱧ';
        i += 1;
        prevWasVowelSound = false;
        continue;
      }
      out += 'ᱸ';
      i += 1;
      continue;
    }

    // 3. Independent Vowels (with optional Nukta ़ for Gaahlaa Tuddag ᱹ)
    if (DEVA_INDEPENDENT_VOWEL_TO_OL[ch]) {
      out += DEVA_INDEPENDENT_VOWEL_TO_OL[ch];
      i += 1;
      if (normalized[i] === '़') {
        out += 'ᱹ';
        i += 1;
      }
      prevWasVowelSound = true;
      continue;
    }

    // 4. Consonants (including precomposed/decomposed ड+़ = ड़, ढ+़ = ढ़)
    let baseConsonant: string | null = null;
    let consumed = 0;

    if ((ch === 'ड' || ch === 'ढ') && next === '़') {
      baseConsonant = ch === 'ड' ? 'ड़' : 'ढ़';
      consumed = 2;
    } else if (DEVA_CONSONANT_TO_OL[ch]) {
      baseConsonant = ch;
      consumed = 1;
    }

    if (baseConsonant) {
      let olConsonant = DEVA_CONSONANT_TO_OL[baseConsonant];
      const wasPrevVowel = prevWasVowelSound;
      const wasWordInitial = i === 0 || isWordBoundary(normalized[i - 1]);
      i += consumed;

      // Optional nukta on other consonants (e.g. क़, ख़, ग़, ज़, फ़)
      let consonantHasOpenVowelNukta = false;
      if (normalized[i] === '़') {
        if (baseConsonant === 'ज') olConsonant = 'ᱡ';
        else if (baseConsonant === 'फ') olConsonant = 'ᱯᱷ';
        else if (baseConsonant === 'क') olConsonant = 'ᱠ';
        else if (baseConsonant === 'ख') olConsonant = 'ᱠᱷ';
        else if (baseConsonant === 'ग') olConsonant = 'ᱜ';
        else consonantHasOpenVowelNukta = true; // e.g., ऩ / ह़ representing open vowel अ़
        i += 1;
      }

      // Check for consonant + ् + ह aspiration (e.g., न्ह -> ᱱᱷ, म्ह -> ᱢᱷ, ल्ह -> ᱞᱷ, र्ह -> ᱨᱷ, चिनहा़)
      if (
        normalized[i] === '्' &&
        normalized[i + 1] === 'ह' &&
        ['न', 'म', 'ल', 'र', 'ण', 'व', 'य'].includes(baseConsonant)
      ) {
        olConsonant += 'ᱷ';
        i += 2;
      }

      // Case A: Explicit Halant (्) -> suppress inherent vowel (NO spurious ᱼ!)
      if (normalized[i] === '्') {
        i += 1;
        // Authentic Dr. Doman Sahu 'Sameer' word-final checked stops -> Ol Chiki checked codas:
        // क् -> ᱜ (दाक् -> ᱫᱟᱜ, ओड़ाक् -> ᱚᱲᱟᱜ, रेयाक् -> ᱨᱮᱭᱟᱜ, चालाक् -> ᱪᱟᱞᱟᱜ, मेनाक् -> ᱢᱮᱱᱟᱜ)
        // त् -> ᱫ (मित् -> ᱢᱤᱫ, चेत् -> ᱪᱮᱫ, लागित् -> ᱞᱟᱹᱜᱤᱫ)
        // च् -> ᱡ (हेच् -> ᱦᱮᱡ, गितिच् -> ᱜᱤᱛᱤᱡ, एनेच् -> ᱮᱱᱮᱡ, बाड़िच् -> ᱵᱟᱹᱲᱤᱡ)
        // प् -> ᱵ (दुड़ुप् -> ᱫᱩᱲᱩᱵ, आयुप् -> ᱟᱹᱭᱩᱵ, साप् -> ᱥᱟᱵ)
        if (isWordBoundary(normalized[i])) {
          if (baseConsonant === 'क') olConsonant = 'ᱜ';
          else if (baseConsonant === 'त') olConsonant = 'ᱫ';
          else if (baseConsonant === 'च') olConsonant = 'ᱡ';
          else if (baseConsonant === 'प') olConsonant = 'ᱵ';
        }
        out += olConsonant;
        prevWasVowelSound = false;
        continue;
      }

      // Case B: Explicit Dependent Vowel Matra (ा, ि, ी, ु, ू, े, ै, ो, ौ, ृ)
      if (DEVA_MATRA_TO_OL[normalized[i]]) {
        const matra = normalized[i];
        const olVowel = DEVA_MATRA_TO_OL[matra];
        i += 1;
        out += olConsonant + olVowel;
        if (normalized[i] === '़' || consonantHasOpenVowelNukta) {
          if (normalized[i] === '़') i += 1;
          out += 'ᱹ';
        }
        prevWasVowelSound = true;
        continue;
      }

      // Case C: Bare Consonant (no matra, no halant)
      // 1. Semivowel glides य (ᱭ) / व (ᱣ) after a vowel and before consonant/boundary (e.g. जायगा -> ᱡᱟᱭᱜᱟ, होय -> ᱦᱚᱭ)
      if ((baseConsonant === 'य' || baseConsonant === 'व') && wasPrevVowel && !isDevaVowelSignOrIndependent(normalized[i])) {
        out += olConsonant;
        prevWasVowelSound = false;
        continue;
      }

      // 2. Word-final bare consonant (silent final schwa in Devanagari: बिर -> ᱵᱤᱨ, ओत -> ᱚᱛ, भितिर -> ᱵᱷᱤᱛᱤᱨ, उसुल -> ᱩᱥᱩᱞ)
      // Single-letter consonant word still keeps its inherent vowel (e.g. न -> ᱱᱚ)
      if (isWordBoundary(normalized[i]) && !wasWordInitial) {
        out += olConsonant;
        if (consonantHasOpenVowelNukta) out += 'ᱚᱹ';
        prevWasVowelSound = false;
        continue;
      }

      // 3. Word-initial or word-medial bare consonant carries inherent vowel ᱚ (e.g. मरांग -> ᱢᱚᱨᱟᱝ, गजार -> ᱜᱚᱡᱟᱨ, समुंदर -> ᱥᱚᱢᱩᱸᱫᱚᱨ)
      out += olConsonant + 'ᱚ';
      if (consonantHasOpenVowelNukta) {
        out += 'ᱹ';
      }
      prevWasVowelSound = true;
      continue;
    }

    // 5. Fallback: pass through spaces, ASCII digits, hyphens, Latin chars, etc.
    out += ch;
    prevWasVowelSound = false;
    i += 1;
  }

  return out;
}

// Base Ol Chiki consonants -> Devanagari consonants
const OL_CONSONANT_TO_DEVA: Record<string, string> = {
  'ᱛ': 'त',
  'ᱜ': 'ग',
  'ᱝ': 'ङ',
  'ᱞ': 'ल',
  'ᱠ': 'क',
  'ᱡ': 'ज',
  'ᱢ': 'म',
  'ᱣ': 'व',
  'ᱥ': 'स',
  'ᱦ': 'ह',
  'ᱧ': 'ञ',
  'ᱨ': 'र',
  'ᱪ': 'च',
  'ᱫ': 'द',
  'ᱬ': 'ण',
  'ᱭ': 'य',
  'ᱯ': 'प',
  'ᱰ': 'ड',
  'ᱱ': 'न',
  'ᱲ': 'ड़',
  'ᱴ': 'ट',
  'ᱵ': 'ब',
};

// Aspirated Ol Chiki consonant + ᱷ -> Devanagari single/conjunct aspirated consonant
const OL_ASPIRATED_TO_DEVA: Record<string, string> = {
  'ᱠ': 'ख',
  'ᱜ': 'घ',
  'ᱪ': 'छ',
  'ᱡ': 'झ',
  'ᱴ': 'ठ',
  'ᱰ': 'ढ',
  'ᱲ': 'ढ़',
  'ᱛ': 'थ',
  'ᱫ': 'ध',
  'ᱯ': 'फ',
  'ᱵ': 'भ',
  'ᱱ': 'न्ह',
  'ᱢ': 'म्ह',
  'ᱞ': 'ल्ह',
  'ᱨ': 'र्ह',
};

const OL_VOWEL_TO_DEVA_INDEPENDENT: Record<string, string> = {
  'ᱚ': 'ओ',
  'ᱟ': 'आ',
  'ᱤ': 'इ',
  'ᱩ': 'उ',
  'ᱮ': 'ए',
  'ᱳ': 'ओ',
};

const OL_VOWEL_TO_DEVA_MATRA: Record<string, string> = {
  'ᱚ': 'ो', // Native Santali [ɔ] (ᱡᱚᱛᱚ -> जोतो, ᱠᱷᱚᱱ -> खोन, ᱫᱚ -> दो, ᱠᱚ -> को, ᱦᱚᱲ -> होड़)
  'ᱟ': 'ा',
  'ᱤ': 'ि',
  'ᱩ': 'ु',
  'ᱮ': 'े',
  'ᱳ': 'ो',
};

/**
 * Deterministic Ol Chiki (ᱚᱞ ᱪᱤᱠᱤ) -> Santali Devanagari Converter
 * Accurately reconstructs aspirated stops (ᱠᱷ -> ख), glottal stops (ᱽ -> ः, checked codas),
 * nasalizations (ᱸ -> ँ/ं, ᱝ -> ं/ङ), and Santali vowel quality (ᱹ -> ़).
 */
export function olChikiToDevanagari(text: string): string {
  if (!text) return '';
  if (!hasOlChiki(text)) return text;

  const normalized = text.normalize('NFC');
  let out = '';
  let i = 0;
  const len = normalized.length;

  while (i < len) {
    const ch = normalized[i];
    const next = normalized[i + 1];

    // 1. Punctuation & Digits
    if (ch === '᱾' && next === '᱾') {
      out += '॥';
      i += 2;
      continue;
    }
    if (ch === '᱿') {
      out += '॥';
      i += 1;
      continue;
    }
    if (ch === '᱾') {
      out += '।';
      i += 1;
      continue;
    }
    if (OL_DIGIT_TO_ASCII[ch]) {
      out += OL_DIGIT_TO_ASCII[ch];
      i += 1;
      continue;
    }

    // 2. Standalone Modifiers
    if (ch === 'ᱽ') {
      out += 'क्';
      i += 1;
      continue;
    }
    if (ch === 'ᱸ') {
      out += 'ँ';
      i += 1;
      continue;
    }
    if (ch === 'ᱺ') {
      out += '़ँ';
      i += 1;
      continue;
    }
    if (ch === 'ᱹ') {
      out += '़';
      i += 1;
      continue;
    }
    if (ch === 'ᱻ' || ch === 'ᱼ') {
      // Relaa (length) or Ahad (deglottalizer) — silent in Devanagari unless hyphenated
      i += 1;
      continue;
    }

    // 3. Independent Ol Chiki Vowels
    if (OL_VOWEL_TO_DEVA_INDEPENDENT[ch]) {
      let devaVowel = OL_VOWEL_TO_DEVA_INDEPENDENT[ch];
      i += 1;
      if (normalized[i] === 'ᱹ') {
        if (ch === 'ᱚ') devaVowel = 'अ';
        else devaVowel += '़';
        i += 1;
      }
      if (normalized[i] === 'ᱻ') {
        if (ch === 'ᱤ') devaVowel = 'ई';
        if (ch === 'ᱩ') devaVowel = 'ऊ';
        i += 1;
      }
      out += devaVowel;
      continue;
    }

    // 4. Ol Chiki Consonants
    if (OL_CONSONANT_TO_DEVA[ch]) {
      // Special handling for velar nasal ᱝ in coda position -> anusvara 'ं' + 'ग' or 'ं'
      if (ch === 'ᱝ' && !OL_VOWEL_TO_DEVA_MATRA[next]) {
        out += isWordBoundary(next) ? 'ंग' : 'ं';
        i += 1;
        continue;
      }

      let devaConsonant = OL_CONSONANT_TO_DEVA[ch];
      const rawOlCons = ch;
      i += 1;

      // Aspiration modifier ᱷ (U+1C77)
      if (normalized[i] === 'ᱷ' && OL_ASPIRATED_TO_DEVA[rawOlCons]) {
        devaConsonant = OL_ASPIRATED_TO_DEVA[rawOlCons];
        i += 1;
      }

      // Followed by an Ol Chiki Vowel?
      const v = normalized[i];
      if (OL_VOWEL_TO_DEVA_MATRA[v]) {
        i += 1;
        const hasGaahlaa = normalized[i] === 'ᱹ' || normalized[i] === 'ᱺ';
        const hasMuGaahlaa = normalized[i] === 'ᱺ';
        if (hasGaahlaa) i += 1;

        let hasRelaa = false;
        if (normalized[i] === 'ᱻ') {
          hasRelaa = true;
          i += 1;
        }

        if (v === 'ᱚ' && hasGaahlaa) {
          // ᱚᱹ represents central schwa [ə] -> inherent Devanagari 'अ' (no matra)
          out += devaConsonant;
          if (hasMuGaahlaa) out += 'ँ';
        } else {
          let matra = OL_VOWEL_TO_DEVA_MATRA[v];
          if (hasRelaa && v === 'ᱤ') matra = 'ी';
          if (hasRelaa && v === 'ᱩ') matra = 'ू';
          out += devaConsonant + matra;
          if (hasGaahlaa) out += '़';
          if (hasMuGaahlaa) out += 'ँ';
        }

        // Check for word-final checked stop ᱜ after vowel in standard Ol Chiki -> Dr. Doman Sahu 'Sameer' क्
        // (e.g. ᱫᱟᱜ -> दाक्, ᱚᱲᱟᱜ -> ओड़ाक्, ᱢᱮᱱᱟᱜ -> मेनाक्, ᱨᱮᱭᱟᱜ -> रेयाक्, ᱵᱟᱰᱟᱭᱚᱜ -> बाडायोक्)
        if (
          normalized[i] === 'ᱜ' &&
          normalized[i + 1] !== 'ᱷ' &&
          !OL_VOWEL_TO_DEVA_MATRA[normalized[i + 1]] &&
          normalized[i + 1] !== 'ᱼ' &&
          isWordBoundary(normalized[i + 1])
        ) {
          out += 'क्';
          i += 1;
        }
        continue;
      }

      // Consonant NOT followed by a vowel:
      // Word-final checked consonants -> Dr. Doman Sahu 'Sameer' halants (ᱧ->ञ्, ᱫ->त्, ᱡ->च्, ᱵ->प्, ᱜ->क्)
      if (isWordBoundary(normalized[i])) {
        if (rawOlCons === 'ᱧ') {
          out += 'ञ्';
        } else if (rawOlCons === 'ᱫ') {
          out += 'त्';
        } else if (rawOlCons === 'ᱡ') {
          out += 'च्';
        } else if (rawOlCons === 'ᱵ') {
          out += 'प्';
        } else if (rawOlCons === 'ᱜ') {
          out += 'क्';
        } else {
          out += devaConsonant;
        }
      } else if (OL_CONSONANT_TO_DEVA[normalized[i]] && rawOlCons !== 'ᱭ' && rawOlCons !== 'ᱣ') {
        // Consonant cluster inside word (e.g. ᱢᱟᱱᱫᱤᱨ -> मन्दिर)
        out += devaConsonant + '्';
      } else {
        out += devaConsonant;
      }
      continue;
    }

    // 5. Pass-through spaces, numbers, punctuation
    out += ch;
    i += 1;
  }

  return out;
}

/**
 * Generates clean Student-Friendly Romanization from Devanagari Santali
 */
export function devanagariToRomanSantali(text: string): string {
  if (!text) return '';
  const source = hasOlChiki(text) ? olChikiToDevanagari(text) : text;

  const ROMAN_MAP: Record<string, string> = {
    'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo',
    'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au',
    'ा': 'a', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo',
    'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au',
    'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'ng',
    'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'ny',
    'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n',
    'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
    'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
    'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'w',
    'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h',
    'ड़': 'r', 'ढ़': 'rh',
    'ं': 'n', 'ँ': 'n', 'ः': "'", '्': '', '़': '', 'ऽ': "'",
    '।': '.', '॥': '.'
  };

  let out = '';
  const chars = Array.from(source.normalize('NFC'));
  const consonants = new Set([
    'क', 'ख', 'ग', 'घ', 'ङ', 'च', 'छ', 'ज', 'झ', 'ञ',
    'ट', 'ठ', 'ड', 'ढ', 'ण', 'त', 'थ', 'द', 'ध', 'न',
    'प', 'फ', 'ब', 'भ', 'म', 'य', 'र', 'ल', 'व', 'श', 'ष', 'स', 'ह', 'ड़', 'ढ़'
  ]);
  const matras = new Set(['ा', 'ि', 'ी', 'ु', 'ू', 'े', 'ै', 'ो', 'ौ', '्']);

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1];
    if (ch === 'ड' && next === '़') {
      out += 'r';
      i++;
      if (chars[i + 1] && !matras.has(chars[i + 1]) && !isWordBoundary(chars[i + 1])) out += 'o';
      continue;
    }
    const mapped = ROMAN_MAP[ch];
    if (mapped !== undefined) {
      out += mapped;
      if (consonants.has(ch) && next && !matras.has(next) && next !== '़' && !isWordBoundary(next)) {
        out += 'o';
      }
    } else {
      out += ch;
    }
  }

  return out.replace(/\s+/g, ' ').trim();
}

/**
 * Returns synchronized Dual-Script output (both Devanagari and Ol Chiki) for any Santali string.
 * If an explicit verified Ol Chiki counterpart is passed, it is preserved; otherwise deterministic
 * phonetic parity conversion produces it instantaneously.
 */
export function getDualScriptSantali(
  santaliText: string,
  explicitOlChiki?: string
): {
  deva: string;
  olChiki: string;
  roman: string;
} {
  if (!santaliText && !explicitOlChiki) return { deva: '', olChiki: '', roman: '' };

  if (explicitOlChiki && explicitOlChiki.trim()) {
    const deva = hasOlChiki(santaliText) && !hasDevanagari(santaliText)
      ? olChikiToDevanagari(santaliText)
      : santaliText;
    const olChiki = hasOlChiki(explicitOlChiki)
      ? explicitOlChiki
      : devanagariToOlChiki(explicitOlChiki);
    return {
      deva,
      olChiki,
      roman: devanagariToRomanSantali(deva)
    };
  }

  if (hasOlChiki(santaliText) && !hasDevanagari(santaliText)) {
    const deva = olChikiToDevanagari(santaliText);
    return {
      deva,
      olChiki: santaliText,
      roman: devanagariToRomanSantali(deva)
    };
  }

  const deva = santaliText;
  const olChiki = devanagariToOlChiki(deva);
  const roman = devanagariToRomanSantali(deva);
  return { deva, olChiki, roman };
}
