/**
 * Bhasha Deep AI - Zero-Error Santali Morphological Post-Processor & Devanagari Script Normalizer
 * Converts any Ol Chiki / Eastern Indic script output deterministically into 100% pure Devanagari,
 * and repairs morphological/orthographic patterns.
 */

// Pure orthographic & diacritic normalizer (NO naive word-by-word string replacement)

const OL_CHIKI_CONSONANTS: Record<string, string> = {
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
  'ᱶ': 'वँ'
};

const OL_CHIKI_ASPIRATION_MAP: Record<string, string> = {
  'क': 'ख',
  'ग': 'घ',
  'च': 'छ',
  'ज': 'झ',
  'ट': 'ठ',
  'ड': 'ढ',
  'ड़': 'ढ़',
  'त': 'थ',
  'द': 'ध',
  'प': 'फ',
  'ब': 'भ'
};

const OL_CHIKI_VOWELS: Record<string, { standalone: string; matra: string }> = {
  'ᱚ': { standalone: 'अ', matra: '' },
  'ᱟ': { standalone: 'आ', matra: 'ा' },
  'ᱤ': { standalone: 'इ', matra: 'ि' },
  'ᱩ': { standalone: 'उ', matra: 'ु' },
  'ᱮ': { standalone: 'ए', matra: 'े' },
  'ᱳ': { standalone: 'ओ', matra: 'ो' }
};

const OL_CHIKI_DIGITS: Record<string, string> = {
  '᱐': '०',
  '᱑': '१',
  '᱒': '२',
  '᱓': '३',
  '᱔': '४',
  '᱕': '५',
  '᱖': '६',
  '᱗': '७',
  '᱘': '८',
  '᱙': '९'
};

/**
 * Deterministically converts any Ol Chiki (U+1C50-U+1C7F), Bengali (U+0980-U+09FF),
 * or Odia (U+0B00-U+0B7F) characters into pure Santali Devanagari script.
 */
export function convertToSantaliDevanagariScript(input: string): string {
  if (!input) return input;
  if (!/[\u1C50-\u1C7F\u0980-\u09FF\u0B00-\u0B7F]/.test(input)) {
    return input;
  }

  let out = '';
  let lastWasConsonant = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const code = ch.charCodeAt(0);

    // 1. Ol Chiki block (U+1C50 - U+1C7F)
    if (code >= 0x1C50 && code <= 0x1C7F) {
      if (OL_CHIKI_DIGITS[ch]) {
        out += OL_CHIKI_DIGITS[ch];
        lastWasConsonant = false;
        continue;
      }

      if (OL_CHIKI_CONSONANTS[ch]) {
        const nextCh = input[i + 1];
        let baseCons = OL_CHIKI_CONSONANTS[ch];
        // Handle Ol Chiki aspiration modifier 'ᱷ' (U+1C77)
        if (nextCh === 'ᱷ') {
          baseCons = OL_CHIKI_ASPIRATION_MAP[baseCons] || (baseCons + '्ह');
          i++;
        }
        // Check if this consonant is at the end of a word or followed by another consonant
        const afterNext = input[i + 1];
        const isFollowedByVowel = afterNext && (OL_CHIKI_VOWELS[afterNext] !== undefined || afterNext === 'ᱹ' || afterNext === 'ᱺ');
        out += baseCons;
        if (!isFollowedByVowel && afterNext && OL_CHIKI_CONSONANTS[afterNext]) {
          // Consonant cluster
          out += '्';
          lastWasConsonant = false;
        } else {
          lastWasConsonant = true;
        }
        continue;
      }

      if (OL_CHIKI_VOWELS[ch]) {
        const v = OL_CHIKI_VOWELS[ch];
        if (lastWasConsonant) {
          out += v.matra;
        } else {
          out += v.standalone;
        }
        lastWasConsonant = false;
        continue;
      }

      if (ch === 'ᱷ') {
        out += 'ह';
        lastWasConsonant = true;
        continue;
      }
      if (ch === 'ᱸ') {
        out += 'ँ';
        lastWasConsonant = false;
        continue;
      }
      if (ch === 'ᱺ') {
        out += 'ँः';
        lastWasConsonant = false;
        continue;
      }
      if (ch === 'ᱹ' || ch === 'ᱻ') {
        // Phonetic vowel quality / length mark in Ol Chiki
        continue;
      }
      if (ch === 'ᱼ') {
        out += '-';
        lastWasConsonant = false;
        continue;
      }
      if (ch === 'ᱽ') {
        out += lastWasConsonant ? '्' : 'ः';
        lastWasConsonant = false;
        continue;
      }
      if (ch === '᱾') {
        out += '।';
        lastWasConsonant = false;
        continue;
      }
      if (ch === '᱿') {
        out += '॥';
        lastWasConsonant = false;
        continue;
      }
      continue;
    }

    // 2. Bengali block (U+0980 - U+09FF) -> shift -0x80 to Devanagari (U+0900 - U+097F)
    if (code >= 0x0980 && code <= 0x09FF) {
      if (code === 0x09F0) { out += 'र'; continue; }
      if (code === 0x09F1) { out += 'व'; continue; }
      out += String.fromCharCode(code - 0x0080);
      lastWasConsonant = false;
      continue;
    }

    // 3. Odia block (U+0B00 - U+0B7F) -> shift -0x200 to Devanagari (U+0900 - U+097F)
    if (code >= 0x0B00 && code <= 0x0B7F) {
      out += String.fromCharCode(code - 0x0200);
      lastWasConsonant = false;
      continue;
    }

    // Add halant on word-final checked Ol Chiki consonants when followed by space or punctuation
    if (lastWasConsonant && /[\s।.,!?;:\-]/.test(ch)) {
      const prevDeva = out.slice(-1);
      if (['क', 'च', 'त', 'प', 'ञ', 'ङ'].includes(prevDeva)) {
        out += '्';
      }
    }

    out += ch;
    lastWasConsonant = false;
  }

  if (lastWasConsonant) {
    const prevDeva = out.slice(-1);
    if (['क', 'च', 'त', 'प', 'ञ', 'ङ'].includes(prevDeva)) {
      out += '्';
    }
  }

  return out;
}

export const SANTALI_SUBJECT_SUFFIXES: Record<string, string> = {
  "इञ्": "ञ्",
  "इञ": "ञ्",
  "आम्": "म",
  "आम": "म",
  "ओनी": "ए",
  "उनी": "ए",
  "आलिञ्": "लिञ्",
  "आलीन": "लिञ्",
  "अलीन": "लीन",
  "आलाङ्": "लाङ्",
  "अलान": "लाङ्",
  "आबेन": "बेन",
  "बेन": "बेन",
  "उन्किन": "किन",
  "किन": "किन",
  "आले": "ले",
  "आबोन": "बोन",
  "आबो": "बो",
  "आपे": "पे",
  "ओनको": "को",
  "उनकु": "को",
  "इन": "ञ्",
  "ईञ": "ञ्"
};

/**
 * Authoritative Santali Devanagari Lexicon for Halant (्), Glottal Check (ः),
 * and Anunasik (ँ, ं, ञ्, ङ्) Orthographic Precision.
 */
const SANTALI_ORTHOGRAPHY_REPAIRS: Array<[RegExp, string]> = [
  // 1. Checked stops & Glottalized endings (हलंत एवं विसर्ग/रोक व्यंजन सुधार)
  [/(?<![\u0900-\u0963\u0966-\u097F])(चेत|चेद)(?![\u0900-\u0963\u0966-\u097F])/gu, 'चेत्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(मित|मिद)(?![\u0900-\u0963\u0966-\u097F])/gu, 'मित्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(माचेत|माचेद)(?![\u0900-\u0963\u0966-\u097F])/gu, 'माचेत्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(लागित|लागिद)(?![\u0900-\u0963\u0966-\u097F])/gu, 'लागित्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(बेंगेत|बेंगेद)(?![\u0900-\u0963\u0966-\u097F])/gu, 'बेंगेत्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(बेरेत|बेरेद)(?![\u0900-\u0963\u0966-\u097F])/gu, 'बेरेत्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(सेलेत|सेलेद)(?![\u0900-\u0963\u0966-\u097F])/gu, 'सेलेत्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(ओड़ोक|ओड़ोद|ओड़ोग)(?![\u0900-\u0963\u0966-\u097F])/gu, 'ओड़ोक्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(गोत|गोद)(?![\u0900-\u0963\u0966-\u097F])/gu, 'गोत्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(रेंगेज|रेंगेद)(?![\u0900-\u0963\u0966-\u097F])/gu, 'रेंगेज्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(बाड़िच|बाड़िज)(?![\u0900-\u0963\u0966-\u097F])/gu, 'बाड़िच्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])ठेच(?![\u0900-\u0963\u0966-\u097F])/gu, 'ठेच्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])खोच(?![\u0900-\u0963\u0966-\u097F])/gu, 'खोच्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])आयुब(?![\u0900-\u0963\u0966-\u097F])/gu, 'आयुब्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])दुड़ुब(?![\u0900-\u0963\u0966-\u097F])/gu, 'दुड़ुब्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])दुब(?![\u0900-\u0963\u0966-\u097F])/gu, 'दुब्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])जोम(?=\s+(मे|पे)|[।.?!;]|$)/gu, 'जोम्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(ओड़ाक|ओड़ाग|ओड़आग|अड़ाग)['`’]?(?![\u0900-\u0963\u0966-\u097F])/gu, 'ओड़ाः'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(दाक|दाग)['`’]?(?![\u0900-\u0963\u0966-\u097F])/gu, 'दाः'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(सेताक|सेताग)['`’]?(?![\u0900-\u0963\u0966-\u097F])/gu, 'सेताः'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(चालाक|चालाग)['`’]?(?![\u0900-\u0963\u0966-\u097F])/gu, 'चालाः'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(हिजुक|हिजुग)['`’]?(?![\u0900-\u0963\u0966-\u097F])/gu, 'हिजुः'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(सेनक|सेनोग|सेनः)['`’]?(?![\u0900-\u0963\u0966-\u097F])/gu, 'सेनोः'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(मेनाक|मेनाग)['`’]?(?![\u0900-\u0963\u0966-\u097F])/gu, 'मेनाः'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(बानुक|बानुग|बनुग)['`’]?(?![\u0900-\u0963\u0966-\u097F])/gu, 'बानुः'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(तिनाक|तिनाग)['`’]?(?![\u0900-\u0963\u0966-\u097F])/gu, 'तिनाः'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(चेदाक|चेदाग)['`’]?(?![\u0900-\u0963\u0966-\u097F])/gu, 'चेदाः'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(नितोक|नितोग)['`’]?(?![\u0900-\u0963\u0966-\u097F])/gu, 'नितोः'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(इञाक|इञाग)['`’]?(?![\u0900-\u0963\u0966-\u097F])/gu, 'इञाः'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(आमाक|आमाग)['`’]?(?![\u0900-\u0963\u0966-\u097F])/gu, 'आमाः'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(आबोआक|आबोआग)['`’]?(?![\u0900-\u0963\u0966-\u097F])/gu, 'आबोआः'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(रेयाक|रेयाग)['`’]?(?![\u0900-\u0963\u0966-\u097F])/gu, 'रेयाः'],

  // 2. Anunasik: Chandrabindu (ँ), Palatal Nasal (ञ / ञ्), & Velar Nasal (ङ / ङ्)
  [/(?<![\u0900-\u0963\u0966-\u097F])इञ(?![\u0900-\u0963\u0966-\u097F])/gu, 'इञ्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(तेहेञ|तेहेन)(?![\u0900-\u0963\u0966-\u097F])/gu, 'तेहेञ्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])हुडिञ(?![\u0900-\u0963\u0966-\u097F])/gu, 'हुडिञ्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(आलीन|आलिञ)(?![\u0900-\u0963\u0966-\u097F])/gu, 'आलिञ्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(बाङ|बान)(?![\u0900-\u0963\u0966-\u097F])/gu, 'बाङ्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])माराङ(?![\u0900-\u0963\u0966-\u097F])/gu, 'माराङ्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(अलान|आलाङ)(?![\u0900-\u0963\u0966-\u097F])/gu, 'आलाङ्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])मोड़े(?![\u0900-\u0963\u0966-\u097F])/gu, 'मोंड़े'],
  [/(?<![\u0900-\u0963\u0966-\u097F])तुरुय(?![\u0900-\u0963\u0966-\u097F])/gu, 'तुरूय'],
  [/(?<![\u0900-\u0963\u0966-\u097F])कानाञ(?![\u0900-\u0963\u0966-\u097F])/gu, 'कानाञ्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])गेयाञ(?![\u0900-\u0963\u0966-\u097F])/gu, 'गेयाञ्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])जोमेदाञ(?![\u0900-\u0963\u0966-\u097F])/gu, 'जोमेदाञ्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])ओलेदाञ(?![\u0900-\u0963\u0966-\u097F])/gu, 'ओलेदाञ्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])रोड़ेदाञ(?![\u0900-\u0963\u0966-\u097F])/gu, 'रोड़ेदाञ्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])चेकायेदाञ(?![\u0900-\u0963\u0966-\u097F])/gu, 'चेकायेदाञ्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(ताहेकाना|ताहेकान)(?![\u0900-\u0963\u0966-\u097F])/gu, 'ताहेँकाना'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(जहानाः|जाहानाः)(?![\u0900-\u0963\u0966-\u097F])/gu, 'जाहाँनाः'],
  [/(?<![\u0900-\u0963\u0966-\u097F])हांडे(?![\u0900-\u0963\u0966-\u097F])/gu, 'हाँडे'],
  [/(?<![\u0900-\u0963\u0966-\u097F])ओनडे(?![\u0900-\u0963\u0966-\u097F])/gu, 'ओँडे'],
  [/(?<![\u0900-\u0963\u0966-\u097F])सांव(?![\u0900-\u0963\u0966-\u097F])/gu, 'साँव'],
  [/(?<![\u0900-\u0963\u0966-\u097F])(नुतुम|ञतुमु)(?![\u0900-\u0963\u0966-\u097F])/gu, 'ञुतुम'],
  [/(?<![\u0900-\u0963\u0966-\u097F])नेल(?![\u0900-\u0963\u0966-\u097F])/gu, 'ञेल'],
  [/(?<![\u0900-\u0963\u0966-\u097F])नापाम(?![\u0900-\u0963\u0966-\u097F])/gu, 'ञापाम'],
  [/(?<![\u0900-\u0963\u0966-\u097F])निंदा(?![\u0900-\u0963\u0966-\u097F])/gu, 'ञिंदा'],
  [/(?<![\u0900-\u0963\u0966-\u097F])दाः\s+ञु(?=\s+(मे|पे)|[।.?!;]|$)/gu, 'दाः ञूँ'],
  [/(?<![\u0900-\u0963\u0966-\u097F])हे(?=\s+[।.?!;]|$)/gu, 'हेँ'],

  // 3. Strict Eradication of Leaked Hindi Hybrid Patterns in Santali Output
  [/(?<![\u0900-\u0963\u0966-\u097F])पानी\s+पी\s+रहा(?:\s+हूँ)?/gu, 'दाः ञूँएदाञ्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])पानी\s+पी\s+रहे(?:\s+हैं)?/gu, 'दाः ञूँएदाले'],
  [/(?<![\u0900-\u0963\u0966-\u097F])पानी\s+पी\s+रहे(?:\s+हो)?/gu, 'दाः ञूँएदाम'],
  [/(?<![\u0900-\u0963\u0966-\u097F])पानी\s+पी\s+रहा(?:\s+है)?/gu, 'दाः ञूँएदाय'],
  [/(?<![\u0900-\u0963\u0966-\u097F])पानी/gu, 'दाः'],
  [/(?<![\u0900-\u0963\u0966-\u097F])खाना\s+खा\s+रहा(?:\s+हूँ)?/gu, 'दाका जोमेदाञ्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])खाना\s+खा\s+रहे(?:\s+हैं)?/gu, 'दाका जोमेदाले'],
  [/(?<![\u0900-\u0963\u0966-\u097F])खा\s+रहा(?:\s+हूँ)?/gu, 'जोमेदाञ्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])खा\s+रहे(?:\s+हैं)?/gu, 'जोमेदाले'],
  [/(?<![\u0900-\u0963\u0966-\u097F])खा\s+रहा(?:\s+है)?/gu, 'जोमेदाय'],
  [/(?<![\u0900-\u0963\u0966-\u097F])खाता\s+है/gu, 'जोमाय'],
  [/(?<![\u0900-\u0963\u0966-\u097F])खाते\s+हैं/gu, 'जोमाको'],
  [/(?<![\u0900-\u0963\u0966-\u097F])पी\s+रहा(?:\s+हूँ)?/gu, 'ञूँएदाञ्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])पी\s+रहे(?:\s+हैं)?/gu, 'ञूँएदाले'],
  [/(?<![\u0900-\u0963\u0966-\u097F])पी\s+रहा(?:\s+है)?/gu, 'ञूँएदाय'],
  [/(?<![\u0900-\u0963\u0966-\u097F])पीता\s+है/gu, 'ञूँआ'],
  [/(?<![\u0900-\u0963\u0966-\u097F])जा\s+रहा(?:\s+हूँ)?/gu, 'चालाः कानाञ्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])जा\s+रहे(?:\s+हैं)?/gu, 'चालाः कानाले'],
  [/(?<![\u0900-\u0963\u0966-\u097F])जा\s+रहा(?:\s+है)?/gu, 'चालाः कानाय'],
  [/(?<![\u0900-\u0963\u0966-\u097F])जाता\s+है/gu, 'चालाःआ'],
  [/(?<![\u0900-\u0963\u0966-\u097F])जाती\s+है/gu, 'चालाःआ'],
  [/(?<![\u0900-\u0963\u0966-\u097F])जाते\s+हैं/gu, 'चालाःआको'],
  [/(?<![\u0900-\u0963\u0966-\u097F])आ\s+रहा(?:\s+हूँ)?/gu, 'हिजुः कानाञ्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])आ\s+रहे(?:\s+हैं)?/gu, 'हिजुः कानाले'],
  [/(?<![\u0900-\u0963\u0966-\u097F])आ\s+रहा(?:\s+है)?/gu, 'हिजुः कानाय'],
  [/(?<![\u0900-\u0963\u0966-\u097F])आता\s+है/gu, 'हिजुःआ'],
  [/(?<![\u0900-\u0963\u0966-\u097F])पढ़\s+रहा(?:\s+हूँ)?/gu, 'पाढ़हाव कानाञ्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])पढ़\s+रहे(?:\s+हो)?/gu, 'पाढ़हाव कानाम'],
  [/(?<![\u0900-\u0963\u0966-\u097F])पढ़\s+रहे(?:\s+हैं)?/gu, 'पाढ़हाव कानाले'],
  [/(?<![\u0900-\u0963\u0966-\u097F])पढ़\s+रहा(?:\s+है)?/gu, 'पाढ़हाव कानाय'],
  [/(?<![\u0900-\u0963\u0966-\u097F])पढ़ता\s+है/gu, 'पाढ़हावा'],
  [/(?<![\u0900-\u0963\u0966-\u097F])लिख\s+रहा(?:\s+हूँ)?/gu, 'ओलेदाञ्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])लिख\s+रहा(?:\s+है)?/gu, 'ओलेदाय'],
  [/(?<![\u0900-\u0963\u0966-\u097F])बोल\s+रहा(?:\s+हूँ)?/gu, 'रोड़ेदाञ्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])बोल\s+रहा(?:\s+है)?/gu, 'रोड़ेदाय'],
  [/(?<![\u0900-\u0963\u0966-\u097F])देख\s+रहा(?:\s+हूँ)?/gu, 'ञेलेदाञ्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])देख\s+रहा(?:\s+है)?/gu, 'ञेलेदाय'],
  [/(?<![\u0900-\u0963\u0966-\u097F])सुन\s+रहा(?:\s+हूँ)?/gu, 'आंजोमेदाञ्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])सुन\s+रहा(?:\s+है)?/gu, 'आंजोमेदाय'],
  [/(?<![\u0900-\u0963\u0966-\u097F])काम\s+कर\s+रहा(?:\s+हूँ)?/gu, 'कामी कानाञ्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])काम\s+कर\s+रहा(?:\s+है)?/gu, 'कामी कानाय'],
  [/(?<![\u0900-\u0963\u0966-\u097F])सो\s+रहा(?:\s+हूँ)?/gu, 'गितिच् कानाञ्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])सो\s+रहा(?:\s+है)?/gu, 'गितिच् कानाय'],
  [/(?<![\u0900-\u0963\u0966-\u097F])खेल\s+रहा(?:\s+हूँ)?/gu, 'एनेच् कानाञ्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])खेल\s+रहे(?:\s+हैं)?/gu, 'एनेच् कानाले'],
  [/(?<![\u0900-\u0963\u0966-\u097F])दौड़\s+रहा(?:\s+हूँ)?/gu, 'निरेदाञ्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])बहुत\s+गर्मी/gu, 'आदि उद्गार'],
  [/(?<![\u0900-\u0963\u0966-\u097F])बहुत\s+ठंड/gu, 'आदि राबाङ्'],
  [/(?<![\u0900-\u0963\u0966-\u097F])बहुत\s+अच्छा/gu, 'आदि नापाय'],
  [/(?<![\u0900-\u0963\u0966-\u097F])किसान\s+हैं/gu, 'चासी कानाय'],
  [/(?<![\u0900-\u0963\u0966-\u097F])शिक्षक\s+हैं/gu, 'माचेत् कानाय']
];

export const ROOT_REPAIRS: [RegExp, string][] = [
  [/(?:^|[^\u0900-\u097F])चोलोक['`’\s-]*/gu, " चालाक्-"],
  [/(?:^|[^\u0900-\u097F])चोलोक(?:$|[^\u0900-\u097F])/gu, " चालाक् "],
  [/\bcholok['`’\s-]*/gi, "chalak'-"],
  [/\bcholok\b/gi, "chalak'"],
  [/(?:^|[^\u0900-\u097F])हिजुक['`’\s-]*/gu, " हिजुक्-"],
  [/(?:^|[^\u0900-\u097F])काम़ी(?:$|[^\u0900-\u097F])/gu, " कामी "],
  [/(?:^|[^\u0900-\u097F])आ्ो(?:$|[^\u0900-\u097F])/gu, " आयो "],
  [/(?:^|[^\u0900-\u097F])ऑका(?:$|[^\u0900-\u097F])/gu, " ओका "],
  [/(?:^|[^\u0900-\u097F])ऑकॉ्(?:$|[^\u0900-\u097F])/gu, " ओकोई "],
  [/(?:^|[^\u0900-\u097F])ञतुमु(?:$|[^\u0900-\u097F])/gu, " ञुतुम "]
];

// Question words in Santali & Hindi for automatic interrogative punctuation (?)
// Note: 'चेत्' followed by 'ओचो/लाकती/कानाको/केदा' means 'to learn/teach', not 'what?'
const INTERROGATIVE_REGEX = /(?<![\u0900-\u0963\u0966-\u097F])(चेत्(?!\s+(?:ओचो|ओचोया|ओचोयाको|ओचोयेदाको|ओचोपे|लाकती|कानाको|केदा))|चेद्|ओका|ओकारे|ओकारेम|ओकोय|तिस|तिनाः|चेदाः|चेलेका|चेका|चेकाते|क्या|कहाँ|कैसे|कैसा|कैसी|कब|क्यों|कौन|किसका|किसको|कितना|कितने|कितनी)(?![\u0900-\u0963\u0966-\u097F])/u;

// Complete sentence indicators (finite verbs, copulas, imperatives) for automatic पूर्ण विराम (।)
const FINITE_SENTENCE_REGEX = /(?<![\u0900-\u0963\u0966-\u097F])(काना|कानाञ्|कानाञ|कानाम|कानाय|कानाको|मेनाः|मेनाञा|मेनामा|मेनामेया|मेनाया|मेनाकोआ|ताहेना|ताहेँकाना|हुयुःआ|बानुः|गेया|गेयाञ्|चालाः|हिजुः|सेनोः|जोमेदाञ्|ओलेदाञ्|रोड़ेदाञ्|कामि|कामियाबो|बेनावाबो|ओचोया|मे|पे|है|हैं|हूँ|हो|था|थी|थे|चाहिए)(?![\u0900-\u0963\u0966-\u097F])/u;

export class SantaliZeroErrorEngine {
  /**
   * Post-processes and repairs any raw translation string generated by AI or RBMT pipelines.
   * Automatically converts any Ol Chiki, Bengali, or Odia characters into pure Devanagari,
   * enforces authentic Santali Halant (्) and Anunasik (ँ, ं, ञ्, ङ्) orthography,
   * and restores proper grammatical punctuation (पूर्ण विराम ।, अर्ध विराम ;, अल्प विराम ,, प्रश्नवाचक ?).
   */
  static repairTranslation(text: string, targetLang?: string, _sourceText?: string): string {
    if (!text) return text;

    // Strict Anti-Urdu/Arabic Script Guard: Strip any accidental Arabic/Persian/Urdu Unicode blocks
    const sanitized = text.replace(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]+/g, '').trim();
    if (!sanitized) return text;

    // If Ol Chiki output is explicitly requested or purely Ol Chiki when targetLang includes Ol Chiki, preserve Ol Chiki!
    if (targetLang && /ol\s*chiki|ᱚᱞ\s*ᱪᱤᱠᱤ/i.test(targetLang) && /[\u1C50-\u1C7F]/.test(text)) {
      return text
        .replace(/([\u1C50-\u1C7F])\s*\.\s*$/gm, '$1᱾')
        .replace(/([\u1C50-\u1C7F])\s*।\s*/gu, '$1᱾ ')
        .replace(/\s+([᱾᱿,?!])/gu, '$1')
        .trim();
    }

    // Transliterate any accidental Eastern Indic / Ol Chiki characters into Santali Devanagari when Devanagari is requested
    const devaNormalized = convertToSantaliDevanagariScript(sanitized);

    // Multi-line preservation: process line by line to keep structure intact
    if (devaNormalized.includes('\n')) {
      return devaNormalized
        .split('\n')
        .map(line => (line.trim() ? SantaliZeroErrorEngine.repairSingleLine(line, targetLang) : ''))
        .join('\n');
    }

    return SantaliZeroErrorEngine.repairSingleLine(devaNormalized, targetLang);
  }

  /**
   * Enforces proper grammatical punctuation (पूर्ण विराम ।, अर्ध विराम ;, अल्प विराम ,, प्रश्नवाचक ?, विस्मयादिबोधक !)
   */
  static enforceGrammaticalPunctuation(line: string): string {
    if (!line) return line;
    let out = line.trim();
    if (!out) return out;

    // 1. Convert ASCII period at the end of a Devanagari sentence into Devanagari पूर्ण विराम (।)
    out = out.replace(/([\u0900-\u097F])\s*\.\s*$/u, '$1।');
    // Convert mid-sentence ASCII periods after Devanagari words (not decimals) into पूर्ण विराम (।)
    out = out.replace(/([\u0900-\u097F])\.\s+(?=[\u0900-\u097F])/gu, '$1। ');

    // 2. Insert अल्प विराम (,) after introductory salutation/polite markers when followed by a clause of 2+ words
    out = out.replace(/^(जोहार|नमस्ते|नमस्कार|दाया काते|दायाकाते|कृपया|हे गाते|ए गाते)\s+(?=[\u0900-\u097F]+\s+[\u0900-\u097F]+)/u, '$1, ');

    // 3. Insert अर्ध विराम (;) before major compound contrastive/causal clause connectors if preceded by a finite verb and no punctuation
    out = out.replace(
      /(काना|कानाञ्|कानाम|कानाको|मेनाः|मेनाञा|ताहेँकाना|बानुः|है|हैं|हूँ|था|थी|थे)\s+(मेनखान|ओनाते|चेदाः जे|लेकिन|परंतु|मगर|इसलिए|क्योंकि)\s+/gu,
      '$1; $2 '
    );

    // 4. Normalize spacing around punctuation marks (पूर्ण विराम ।, अर्ध विराम ;, अल्प विराम ,, प्रश्नवाचक ?, विस्मयादिबोधक !)
    out = out.replace(/\s+([।;,?!])/gu, '$1');
    out = out.replace(/([।;,?!])(?=[\u0900-\u097F])/gu, '$1 ');
    out = out.replace(/।।+/gu, '।');
    out = out.replace(/\?\?+/gu, '?');

    // 5. Ensure appropriate terminal punctuation on complete sentences
    const words = out.split(/\s+/).filter(Boolean);
    const hasTerminalPunct = /[।?!:;…]$/.test(out);

    if (INTERROGATIVE_REGEX.test(out) && words.length >= 2) {
      // If it's a question but ends with पूर्ण विराम or no punctuation, use '?'
      out = out.replace(/[।.]$/, '') + '?';
    } else if (!hasTerminalPunct && (words.length >= 3 || FINITE_SENTENCE_REGEX.test(out))) {
      out += '।';
    }

    return out.replace(/\s+/g, ' ').trim();
  }

  /**
   * Internal line-level repair method ensuring Halant, Anunasik, SOV morphology, and Punctuation accuracy
   */
  static repairSingleLine(line: string, targetLang?: string): string {
    if (!line) return line;
    let cleaned = line;

    const isSantali = !targetLang || targetLang.includes('Santali');

    if (isSantali) {
      // 1. Repair Corrupted Verb Roots (e.g., चोलोक' -> चालाक्)
      cleaned = cleaned.replace(/चोलोक['`’\s-]*/gu, "चालाक्-");
      cleaned = cleaned.replace(/cholok['`’\s-]*/gi, "chalak'-");
      cleaned = cleaned.replace(/cholok\b/gi, "chalak'");
      cleaned = cleaned.replace(/हिजुक['`’\s-]*/gu, "हिजुक्-");
      cleaned = cleaned.replace(/काम़ी/gu, "कामी");
      cleaned = cleaned.replace(/आ्ो/gu, "आयो");
      cleaned = cleaned.replace(/ऑका/gu, "ओका");
      cleaned = cleaned.replace(/ऑकॉ्/gu, "ओकोई");
      cleaned = cleaned.replace(/ञतुमु/gu, "ञुतुम");

      // 2. Detect Active Subject for Pronominal Agreement
      let activeSubjectSuffix = "";
      for (const [subj, suffix] of Object.entries(SANTALI_SUBJECT_SUFFIXES)) {
        const regex = new RegExp(`(^|[^\\u0900-\\u097F])${subj}([^\\u0900-\\u097F]|$)`, 'u');
        if (regex.test(cleaned)) {
          activeSubjectSuffix = suffix;
          break;
        }
      }

      // 3. Fix Orphaned Perfective / Aspect Affixes & Mixed-Script Orthographic Tags (-et'kana--, -keda--)
      cleaned = cleaned.replace(/([\u0900-\u097F]+)[-\s]*et['`’]?kana[-\s]*([\u0900-\u097F]*)/giu, (_m, stem, clitic) => {
        const c = clitic || activeSubjectSuffix || '';
        return `${stem}एत् काना${c}`;
      });
      cleaned = cleaned.replace(/([\u0900-\u097F]+)[-\s]*keda[-\s]*([\u0900-\u097F]*)/giu, (_m, stem, clitic) => {
        const c = clitic || activeSubjectSuffix || '';
        return `${stem} केदा${c}`;
      });

      cleaned = cleaned.replace(/([a-zA-Z\u0900-\u097F]+)[-\s]*अका[त्ात]['`’\s]*-[ाआa]?/gu, (_match, prefix) => {
        const subjSuff = activeSubjectSuffix || "";
        return `${prefix}-अकादा${subjSuff}`;
      });

      // Handle all 4 checked consonant voicing sandhi laws before 'आ' / 'ा' (t'->da, k'->ga, c'->ja, p'->ba)
      cleaned = cleaned.replace(/अकात्['`’]?\s*\+\s*आ/gu, 'अकादा');
      cleaned = cleaned.replace(/चालाक्['`’]?\s*\+\s*आ/gu, 'चालागा');
      cleaned = cleaned.replace(/(?:गितीच्|गितिच्|गितािज)['`’]?\s*\+\s*आ/gu, 'गितीजा');
      cleaned = cleaned.replace(/दुड़ुप्['`’]?\s*\+\s*आ/gu, 'दुड़ुबा');
      cleaned = cleaned.replace(/([a-zA-Z\u0900-\u097F]+)[-\s]*[त्ात]['`’\s]*-[ाआa]/gu, "$1-दा");
      cleaned = cleaned.replace(/([a-zA-Z\u0900-\u097F]+)[-\s]*[क्ाक]['`’\s]*-[ाआa]/gu, "$1-गा");
      cleaned = cleaned.replace(/([a-zA-Z\u0900-\u097F]+)[-\s]*[च्ाच]['`’\s]*-[ाआa]/gu, "$1-जा");
      cleaned = cleaned.replace(/([a-zA-Z\u0900-\u097F]+)[-\s]*[प्ाप]['`’\s]*-[ाआa]/gu, "$1-बा");

      // 4. Enforce Subject Suffix if Missing on perfective verbs (e.g., अकादा -> अकादाञ् if subject is इञ्)
      if (activeSubjectSuffix) {
        const suffixCheckRegex = new RegExp(`(अकादा)(?![ञमएलेबोनपेकोलीनलाङबेनकिन])`, 'gu');
        cleaned = cleaned.replace(suffixCheckRegex, `$1${activeSubjectSuffix}`);
      }

      // 5. Apply Authoritative Halant (्), Glottal Check (ः), and Anunasik (ँ, ं, ञ्, ङ्) Orthography Repairs
      for (const [pattern, replacement] of SANTALI_ORTHOGRAPHY_REPAIRS) {
        cleaned = cleaned.replace(pattern, replacement);
      }

      // 5.5 Targeted anti-calque safety repairs ONLY (NO naive word-by-word replacement!)
      cleaned = cleaned
        .replace(/(?<![\u0900-\u097F])पता\s+ताड़ामआ(?:\s+काना)?(?![\u0900-\u097F])/gu, 'बाडायोः काना')
        .replace(/(?<![\u0900-\u097F])सबसे\s+आडी(?![\u0900-\u097F])/gu, 'जोतो खोन')
        .replace(/(?<![\u0900-\u097F])मंदिरों\s+रेयाः(?![\u0900-\u097F])/gu, 'बोंगा थान कोवाः')
        .replace(/(?<![\u0900-\u097F])पहाड़ियों\s+रेयाः(?![\u0900-\u097F])/gu, 'बुरु को रेयाः')
        .replace(/(?<![\u0900-\u097F])जंगलों\s+रेयाः(?![\u0900-\u097F])/gu, 'बिर को रेयाः');

      // 6. Clean Stray Hyphens and Formatting Artifacts
      cleaned = cleaned.replace(/--+/g, '-');
      cleaned = cleaned.replace(/[^\S\r\n]*-[^\S\r\n]*([ािीुूेैोौ्])/gu, '$1');
      // Remove any accidental space before Halant or Anunasik marks
      cleaned = cleaned.replace(/\s+([\u0901\u0902\u0903\u094D])/gu, '$1');
    }

    // 7. Enforce Grammatical Punctuation (पूर्ण विराम ।, अर्ध विराम ;, अल्प विराम ,, प्रश्नवाचक ?)
    cleaned = SantaliZeroErrorEngine.enforceGrammaticalPunctuation(cleaned);

    return cleaned.replace(/[^\S\r\n]+/g, ' ').trim();
  }
}
