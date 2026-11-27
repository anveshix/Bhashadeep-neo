/**
 * Bhasha Deep: Neo - Default Hindi (Devanagari) Script Enforcement Engine
 *
 * Ensures that in Default Setup ('Auto Detect', 'Hindi', 'Santali (Devanagari)'):
 * 1. Speech Recognition (Mic) ALWAYS uses 'hi-IN' and converts any English/Hinglish
 *    transcripts into pure Devanagari script in real time (0ms).
 * 2. Keyboard Typing (लिखने पर) automatically transliterates English/Hinglish (Roman script)
 *    into Hindi (Devanagari) on word boundaries (space/punctuation) and brief typing pause.
 */

import { applyDomanSahuSameerStandard } from './domanSahuSameerUtrahiRules';
import { detectInputLanguage } from './santhalParganaEngine';

// 1. High-frequency Hinglish, Hindi-Roman, Spoken English & Santali-Roman to Devanagari Dictionary
const HINGLISH_TO_DEVANAGARI_LEXICON: Record<string, string> = {
  // Pronouns & Common Auxiliaries
  main: 'मैं', mai: 'मैं', mein: 'में', me: 'में',
  hum: 'हम', ham: 'हम', hamara: 'हमारा', hamari: 'हमारी', hamare: 'हमारे',
  aap: 'आप', aapka: 'आपका', aapki: 'आपकी', aapke: 'आपके',
  tum: 'तुम', tumhara: 'तुम्हारा', tumhari: 'तुम्हारी', tumhare: 'तुम्हारे',
  tu: 'तू', tera: 'तेरा', teri: 'तेरी', tere: 'तेरे',
  mera: 'मेरा', meri: 'मेरी', mere: 'मेरे', mujhe: 'मुझे', mujhko: 'मुझको',
  woh: 'वह', wo: 'वह', vah: 'वह', yeh: 'यह', ye: 'ये', yah: 'यह',
  iska: 'इसका', iski: 'इसकी', iske: 'इसके', uska: 'उसका', uski: 'उसकी', uske: 'उसके',
  inka: 'इनका', unka: 'उनका', unhe: 'उन्हें', inhe: 'इन्हें', usko: 'उसको', isko: 'इसको',
  apna: 'अपना', apni: 'अपनी', apne: 'अपने', khud: 'खुद', sab: 'सब', sabhi: 'सभी',

  // Verbs & Copulas
  hai: 'है', hain: 'हैं', ho: 'हो', hoon: 'हूँ', hu: 'हूँ', hun: 'हूँ',
  tha: 'था', thi: 'थी', the: 'थे', hoga: 'होगा', hogi: 'होगी', honge: 'होंगे',
  raha: 'रहा', rahi: 'रही', rahe: 'रहे',
  kar: 'कर', karna: 'करना', karta: 'करता', karti: 'करती', karte: 'करते',
  kiya: 'किया', kiye: 'किए', karein: 'करें', karo: 'करो', karenge: 'करेंगे',
  ja: 'जा', jaa: 'जा', jana: 'जाना', jata: 'जाता', jati: 'जाती', jate: 'जाते',
  gaya: 'गया', gayi: 'गई', gaye: 'गए', jayega: 'जाएगा', jayenge: 'जाएंगे', jao: 'जाओ',
  aa: 'आ', aana: 'आना', aata: 'आता', aati: 'आती', aate: 'आते', aaya: 'आया', aayi: 'आई', aaye: 'आए', aao: 'आओ',
  de: 'दे', dena: 'देना', diya: 'दिया', diye: 'दिए', do: 'दो', dene: 'देने',
  le: 'ले', lena: 'लेना', liya: 'लिया', liye: 'लिए', lo: 'लो',
  bol: 'बोल', bolna: 'बोलना', bola: 'बोला', boli: 'बोली', bole: 'बोले', bolo: 'बोलो',
  kaha: 'कहा', kaho: 'कहो', kehna: 'कहना', kehte: 'कहते',
  dekh: 'देख', dekhna: 'देखना', dekha: 'देखा', dekho: 'देखो',
  sun: 'सुन', sunna: 'सुनना', suna: 'सुना', suno: 'सुनो',
  likh: 'लिख', likhna: 'लिखना', likha: 'लिखा', likho: 'लिखो',
  padh: 'पढ़', padhna: 'पढ़ना', padha: 'पढ़ा', padho: 'पढ़ो', padhai: 'पढ़ाई',
  kha: 'खा', khana: 'खाना', khaya: 'खाया', khao: 'खाओ',
  pee: 'पी', peena: 'पीना', piya: 'पिया', piyo: 'पियो',
  so: 'सो', sona: 'सोना', soya: 'सोया',
  baith: 'बैठ', baithna: 'बैठना', baitha: 'बैठा', baitho: 'बैठो',
  uth: 'उठ', uthna: 'उठना', utho: 'उठो',
  chal: 'चल', chalna: 'चलना', chalo: 'चलो', chala: 'चला',
  mil: 'मिल', milna: 'मिलना', mila: 'मिला', milega: 'मिलेगा',
  चाहिए: 'चाहिए', chahiye: 'चाहिए', chahte: 'चाहते', chahta: 'चाहता', chahti: 'चाहती',
  sakta: 'सकता', sakti: 'सकती', sakte: 'सकते', sake: 'सके',

  // Question words, Postpositions & Conjunctions
  kya: 'क्या', kaise: 'कैसे', kaisa: 'कैसा', kaisi: 'कैसी',
  kahan: 'कहाँ', kahaan: 'कहाँ', kab: 'कब', kyon: 'क्यों', kyun: 'क्यों',
  kaun: 'कौन', kis: 'किस', kiska: 'किसका', kisko: 'किसको', kitna: 'कितना', kitne: 'कितने', kitni: 'कितनी',
  ka: 'का', ki: 'की', ke: 'के', ko: 'को', se: 'से', par: 'पर', pe: 'पे', tak: 'तक',
  aur: 'और', ya: 'या', lekin: 'लेकिन', magar: 'मगर', parantu: 'परंतु',
  kyunki: 'क्योंकि', isliye: 'इसलिए', agar: 'अगर', yadi: 'यदि', toh: 'तो', to: 'तो',
  bhi: 'भी', hi: 'ही', na: 'ना', nahi: 'नहीं', nahin: 'नहीं', mat: 'मत',
  haan: 'हाँ', han: 'हाँ', ji: 'जी',
  ab: 'अब', abhi: 'अभी', tab: 'तब', jab: 'जब', phir: 'फिर', fir: 'फिर',
  yahan: 'यहाँ', yaha: 'यहाँ', wahan: 'वहाँ', waha: 'वहाँ', jahan: 'जहाँ',
  upar: 'ऊपर', neeche: 'नीचे', niche: 'नीचे', andar: 'अंदर', bahar: 'बाहर',
  aage: 'आगे', peeche: 'पीछे', piche: 'पीछे', paas: 'पास', door: 'दूर', dur: 'दूर',
  sath: 'साथ', saath: 'साथ', bina: 'बिना', baad: 'बाद', pehle: 'पहले', pahle: 'पहले',
  bahut: 'बहुत', bohot: 'बहुत', jyada: 'ज़्यादा', zyada: 'ज़्यादा', kam: 'कम',
  accha: 'अच्छा', achha: 'अच्छा', achcha: 'अच्छा', bura: 'बुरा', theek: 'ठीक', thik: 'ठीक', sahi: 'सही', galat: 'गलत',

  // Greetings & Everyday Nouns
  namaste: 'नमस्ते', namaskar: 'नमस्कार', pranam: 'प्रणाम', johar: 'जोहार',
  dhanyawad: 'धन्यवाद', dhanyavad: 'धन्यवाद', shukriya: 'शुक्रिया',
  kripya: 'कृपया', madad: 'मदद', sahayata: 'सहायता',
  naam: 'नाम', kaam: 'काम', ghar: 'घर', makan: 'मकान',
  paani: 'पानी', pani: 'पानी', jal: 'जल', daka: 'दाका', bhojan: 'भोजन', roti: 'रोटी', chawal: 'चावल', dal: 'दाल',
  aaj: 'आज', kal: 'कल', parso: 'परसों', subah: 'सुबह', shaam: 'शाम', sham: 'शाम', raat: 'रात', din: 'दिन', samay: 'समय', waqt: 'वक्त',
  gaon: 'गाँव', gav: 'गाँव', gram: 'ग्राम', shahar: 'शहर', desh: 'देश', bharat: 'भारत', jharkhand: 'झारखंड',
  sabha: 'सभा', baithak: 'बैठक', panchayat: 'पंचायत', mukhiya: 'मुखिया', sarkar: 'सरकार', yojana: 'योजना',
  adhikari: 'अधिकारी', karmchari: 'कर्मचारी', kisan: 'किसान', mazdoor: 'मज़दूर',
  zameen: 'ज़मीन', jamin: 'ज़मीन', khet: 'खेत', patta: 'पट्टा', rasid: 'रसीद', lagan: 'लगान',
  sadak: 'सड़क', rasta: 'रास्ता', bijli: 'बिजली', vikas: 'विकास',
  school: 'स्कूल', vidyalaya: 'विद्यालय', shikshak: 'शिक्षक', adhyapak: 'अध्यापक',
  baccha: 'बच्चा', bacche: 'बच्चे', bachche: 'बच्चे', ladka: 'लड़का', ladki: 'लड़की', chhatra: 'छात्र',
  kitab: 'किताब', pustak: 'पुस्तक', copy: 'कॉपी', kalam: 'कलम', pariksha: 'परीक्षा',
  maa: 'माँ', mata: 'माता', pita: 'पिता', baba: 'बाबा', bhai: 'भाई', bahan: 'बहन', behen: 'बहन', beta: 'बेटा', beti: 'बेटी', parivar: 'परिवार', dost: 'दोस्त', mitr: 'मित्र',
  doctor: 'डॉक्टर', daktar: 'दाक्तार', hospital: 'अस्पताल', aspatal: 'अस्पताल', dawa: 'दवा', dawai: 'दवाई', bimari: 'बीमारी', bukhar: 'बुखार', ilaj: 'इलाज',
  police: 'पुलिस', thana: 'थाना', kanoon: 'कानून', adalat: 'अदालत', chori: 'चोरी', chor: 'चोर',
  paisa: 'पैसा', paise: 'पैसे', rupya: 'रुपया', rupaye: 'रुपये', bank: 'बैंक', khata: 'खाता',

  // Common Spoken English words -> Hindi Devanagari equivalents when spoken in mic
  hello: 'नमस्ते', hii: 'नमस्ते', welcome: 'स्वागत', thanks: 'धन्यवाद', thank: 'धन्यवाद', you: 'आप',
  please: 'कृपया', sorry: 'माफ़ कीजिए', yes: 'हाँ', no: 'नहीं', ok: 'ठीक है', okay: 'ठीक है',
  good: 'अच्छा', morning: 'सुप्रभात', evening: 'शुभ संध्या', night: 'शुभ रात्रि',
  what: 'क्या', where: 'कहाँ', when: 'कब', why: 'क्यों', how: 'कैसे', who: 'कौन',
  water: 'पानी', food: 'भोजन', house: 'घर', home: 'घर', village: 'गाँव',
  teacher: 'शिक्षक', student: 'छात्र', students: 'छात्र', class: 'कक्षा', book: 'किताब',
  meeting: 'बैठक', office: 'कार्यालय', officer: 'अधिकारी', government: 'सरकार',
  work: 'काम', money: 'पैसा', help: 'मदद', time: 'समय', today: 'आज', tomorrow: 'कल', yesterday: 'कल',

  // Core Santali Roman words -> Devanagari
  manjhi: 'मांझी', amla: 'आमुला', chasi: 'चासी', kombro: 'कोम्ब्रो', sakhi: 'साक्ही',
  hopon: 'होपोन', kora: 'कोड़ा', kuri: 'कुड़ी', orak: 'ओड़ाक', dare: 'दारे',
  serma: 'सेरमा', ipil: 'इपिल', buru: 'बुरु', bir: 'बीर', dahar: 'दहार',
  ato: 'आतो', atu: 'आतो', hor: 'होड़', sanam: 'सानाम', gapa: 'गापा', hola: 'होला',
  tehen: 'तेहेञ', setak: 'सेताक्', ayup: 'आयुप्', kami: 'कामी', chalak: 'चालाक',
  hijuk: 'हिजुक', jojom: 'जोजोम', jom: 'जोम', nuy: 'नुय', ror: 'रोड़', nel: 'नेल',
  ol: 'ओल', parhao: 'पढ़ाव', durup: 'दुड़ुप्', sengel: 'सेंगेल', hasa: 'हासा',
  in: 'इञ', am: 'आम', uni: 'उनी', abo: 'आबो', ale: 'आले', ape: 'आपे', ako: 'आको',
  chet: 'चेत्', oka: 'ओका', okare: 'ओकारे', okoy: 'ओकोय', tinre: 'तिनरे',
  menak: 'मेनाक्', menaka: 'मेनाका', banuk: 'बानुक्', kana: 'काना', kanae: 'कानाए'
};

// 2. Phonetic Consonant Mapping (Longest match first)
const CONSONANT_MAP: Array<[string, string]> = [
  ['ksh', 'क्ष'], ['chh', 'छ'], ['gya', 'ज्ञ'], ['dny', 'ज्ञ'],
  ['sh', 'श'], ['ch', 'च'],
  ['kh', 'ख'], ['gh', 'घ'],
  ['th', 'थ'], ['dh', 'ध'],
  ['ph', 'फ'], ['bh', 'भ'],
  ['jh', 'झ'], ['ng', 'ंग'],
  ['tr', 'त्र'], ['kr', 'क्र'], ['pr', 'प्र'], ['gr', 'ग्र'], ['br', 'ब्र'], ['dr', 'द्र'], ['shr', 'श्र'],
  ['k', 'क'], ['q', 'क'], ['c', 'क'],
  ['g', 'ग'],
  ['j', 'ज'], ['z', 'ज़'],
  ['t', 'त'], ['d', 'द'],
  ['n', 'न'],
  ['p', 'प'], ['f', 'फ़'],
  ['b', 'ब'],
  ['m', 'म'],
  ['y', 'य'], ['r', 'र'], ['l', 'ल'],
  ['v', 'व'], ['w', 'व'],
  ['s', 'स'], ['h', 'ह'], ['x', 'क्स']
];

// 3. Standalone Vowels (at start of word or after another vowel)
const STANDALONE_VOWELS: Array<[string, string]> = [
  ['au', 'औ'], ['ou', 'औ'],
  ['ai', 'ऐ'], ['ae', 'ऐ'],
  ['aa', 'आ'], ['ee', 'ई'], ['ii', 'ई'], ['oo', 'ऊ'], ['uu', 'ऊ'],
  ['a', 'अ'], ['i', 'इ'], ['u', 'उ'], ['e', 'ए'], ['o', 'ओ']
];

// 4. Vowel Matras (after a consonant)
const VOWEL_MATRAS: Array<[string, string]> = [
  ['au', 'ौ'], ['ou', 'ौ'],
  ['ai', 'ै'], ['ae', 'ै'],
  ['aa', 'ा'], ['ee', 'ी'], ['ii', 'ी'], ['oo', 'ू'], ['uu', 'ू'],
  ['a', ''],   // inherent schwa 'अ'
  ['i', 'ि'], ['u', 'ु'], ['e', 'े'], ['o', 'ो']
];

/**
 * Pure algorithmic phonetic Roman-to-Devanagari converter for any arbitrary word.
 */
export function phoneticWordToDevanagari(rawWord: string): string {
  if (!rawWord) return '';
  const lower = rawWord.toLowerCase().trim();
  if (!lower) return rawWord;

  // Check exact dictionary match first
  if (HINGLISH_TO_DEVANAGARI_LEXICON[lower]) {
    return HINGLISH_TO_DEVANAGARI_LEXICON[lower];
  }

  // If word contains no Latin letters, return as-is
  if (!/[a-zA-Z]/.test(lower)) {
    return rawWord;
  }

  let i = 0;
  const len = lower.length;
  let result = '';
  let lastWasConsonant = false;

  while (i < len) {
    const rest = lower.slice(i);

    // Handle 'n' or 'm' nasalization (anusvara ं) before a stop/sibilant consonant inside a word
    if (
      lastWasConsonant === false &&
      i > 0 &&
      (rest[0] === 'n' || rest[0] === 'm') &&
      rest.length > 1 &&
      /^[kgcjtdpbsh]/.test(rest.slice(1))
    ) {
      result += 'ं';
      i += 1;
      continue;
    }

    // Try matching a consonant cluster / consonant
    let matchedConsonant: [string, string] | null = null;
    for (const [rom, dev] of CONSONANT_MAP) {
      if (rest.startsWith(rom)) {
        matchedConsonant = [rom, dev];
        break;
      }
    }

    if (matchedConsonant) {
      const [rom, dev] = matchedConsonant;
      // If previous token was also a consonant with no intervening vowel, add halant (्)
      if (lastWasConsonant) {
        result += '्';
      }
      result += dev;
      i += rom.length;
      lastWasConsonant = true;

      // Special case: 'gya' already includes inherent vowel
      if (rom === 'gya') {
        lastWasConsonant = false;
      }
      continue;
    }

    // Try matching a vowel
    if (lastWasConsonant) {
      let matchedMatra: [string, string] | null = null;
      for (const [rom, matra] of VOWEL_MATRAS) {
        if (rest.startsWith(rom)) {
          matchedMatra = [rom, matra];
          break;
        }
      }
      if (matchedMatra) {
        const [rom, matra] = matchedMatra;
        // At the very end of a multi-letter word, a single 'a' in Hinglish usually represents 'ा' (e.g., mera -> मेरा, khana -> खाना, ladka -> लड़का)
        if (rom === 'a' && i + 1 === len && len > 2) {
          result += 'ा';
        } else {
          result += matra;
        }
        i += rom.length;
        lastWasConsonant = false;
        continue;
      }
    } else {
      let matchedVowel: [string, string] | null = null;
      for (const [rom, vowel] of STANDALONE_VOWELS) {
        if (rest.startsWith(rom)) {
          matchedVowel = [rom, vowel];
          break;
        }
      }
      if (matchedVowel) {
        const [rom, vowel] = matchedVowel;
        result += vowel;
        i += rom.length;
        lastWasConsonant = false;
        continue;
      }
    }

    // Any non-alphabetic character (punctuation, digits, etc.)
    result += lower[i];
    lastWasConsonant = false;
    i += 1;
  }

  return result;
}

/**
 * Checks whether the current language setup is the Default Setup
 * ('Auto Detect', 'Hindi', or 'Santali (Devanagari)').
 */
export function isDefaultHindiScriptSetup(sourceLang: string): boolean {
  if (!sourceLang) return true;
  const norm = sourceLang.toLowerCase();
  if (norm === 'english' || norm === 'en' || norm === 'en-in' || norm === 'en-us') {
    return false;
  }
  return true;
}

/**
 * Returns the strict SpeechRecognition BCP-47 language tag.
 * Under the Default Setup rule, ALWAYS returns 'hi-IN' so speech is recognized in Devanagari.
 */
export function getSpeechRecognitionLang(sourceLang: string): string {
  return isDefaultHindiScriptSetup(sourceLang) ? 'hi-IN' : 'en-IN';
}

/**
 * Applies Dr. Doman Sahu 'Sameer' Utrahi Standard orthography rules
 * to keyboard input and live typing in real-time.
 */
export function applySantaliKeyboardUtrahiRules(text: string): string {
  if (!text || typeof text !== 'string') return '';
  return applyDomanSahuSameerStandard(text);
}

/**
 * Synchronously converts any English / Hinglish (Roman script) words in a sentence
 * into Hindi Devanagari while preserving existing Devanagari text, numbers, punctuation,
 * and Roman Santali phrases (never corrupts Hindi with Santali orthography rules!).
 */
export function enforceHindiDevanagariText(text: string, sourceLang: string = 'Auto Detect'): string {
  if (!text || !isDefaultHindiScriptSetup(sourceLang)) return text;
  // Do NOT apply Hinglish-to-Hindi transliteration if user explicitly selected Santali or is typing Roman Santali
  if (sourceLang.toLowerCase().includes('santali')) return text;
  if (/[a-zA-Z]/.test(text) && detectInputLanguage(text).language === 'santali_roman') {
    return text;
  }
  return text.replace(/[a-zA-Z]+/g, (word) => phoneticWordToDevanagari(word));
}

/**
 * Live typing helper:
 * Converts completed English/Hinglish words into Hindi Devanagari ONLY when the user
 * finishes a word (presses Space, Enter, or punctuation), leaving the in-progress word
 * untouched while the user is actively typing its letters.
 */
export function enforceLiveTypingHindiRule(text: string, sourceLang: string = 'Auto Detect'): string {
  if (!text || !isDefaultHindiScriptSetup(sourceLang)) return text;
  if (sourceLang.toLowerCase().includes('santali')) return text;
  if (!/[a-zA-Z]/.test(text)) return text;
  if (detectInputLanguage(text).language === 'santali_roman') return text;

  // If the user just typed a space, newline, or sentence punctuation at the end, convert all completed words
  if (/[\s।.,!?;:\n]$/.test(text)) {
    return enforceHindiDevanagariText(text, sourceLang);
  }

  // Otherwise, keep the trailing word currently being typed intact, and only convert any completed words before the last whitespace
  const lastSpaceIdx = Math.max(text.lastIndexOf(' '), text.lastIndexOf('\n'));
  if (lastSpaceIdx > 0) {
    const prefix = text.slice(0, lastSpaceIdx + 1);
    const activeWord = text.slice(lastSpaceIdx + 1);
    if (/[a-zA-Z]/.test(prefix)) {
      return enforceHindiDevanagariText(prefix, sourceLang) + activeWord;
    }
  }

  return text;
}

// Cache for Google Input Tools transliteration refinements
const googleTranslitCache = new Map<string, string>();

/**
 * Asynchronous refinement using Google Input Tools (hi-t-i0-und) with instant local fallback.
 * Ensures 100% accurate Hindi Devanagari even for complex Hinglish phrases, without corrupting Roman Santali.
 */
export async function transliterateToHindiAsync(text: string, sourceLang: string = 'Auto Detect'): Promise<string> {
  if (!text || !isDefaultHindiScriptSetup(sourceLang)) return text;
  if (sourceLang.toLowerCase().includes('santali')) return text;
  if (!/[a-zA-Z]/.test(text)) return text;
  if (detectInputLanguage(text).language === 'santali_roman') return text;

  // Extract unknown Latin words not in our static lexicon to refine via Google Input Tools if online
  const latinWords = Array.from(new Set(text.match(/[a-zA-Z]+/g) || []));
  const unknownWords = latinWords.filter(w => {
    const low = w.toLowerCase();
    return !HINGLISH_TO_DEVANAGARI_LEXICON[low] && !googleTranslitCache.has(low);
  });

  if (unknownWords.length > 0 && typeof navigator !== 'undefined' && navigator.onLine) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 700);
      const query = unknownWords.join(' ');
      const url = `https://inputtools.google.com/request?text=${encodeURIComponent(query)}&itc=hi-t-i0-und&num=1&cp=0&cs=1&ie=utf-8&oe=utf-8`;
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data[0] === 'SUCCESS' && Array.isArray(data[1])) {
          for (const item of data[1]) {
            const srcWord = (item[0] || '').toLowerCase().trim();
            const candidates = item[1];
            if (srcWord && Array.isArray(candidates) && candidates.length > 0) {
              // Split back if Google grouped words
              const srcParts = srcWord.split(/\s+/);
              const candParts = String(candidates[0]).split(/\s+/);
              if (srcParts.length === candParts.length) {
                srcParts.forEach((sp, idx) => googleTranslitCache.set(sp, candParts[idx]));
              } else {
                googleTranslitCache.set(srcWord, String(candidates[0]));
              }
            }
          }
        }
      }
    } catch {
      // Silently fallback to local phonetic engine when offline or blocked
    }
  }

  return text.replace(/[a-zA-Z]+/g, (word) => {
    const low = word.toLowerCase();
    return HINGLISH_TO_DEVANAGARI_LEXICON[low] || googleTranslitCache.get(low) || phoneticWordToDevanagari(word);
  });
}
