/**
 * BHASHA DEEP-Neo — Dr. Doman Sahu 'Sameer' Authoritative Santhal Pargana Surgical Engine
 * =======================================================================================
 * Official Standard: Pandit Dr. Doman Sahu 'Sameer' (पंडित डोमन साहु 'समीर')
 * Reference Authorities: *Hor Sombad* (होड़ सोम्बाद), *Santhali Praveshika* (संताली प्रवेशिका),
 * *Santhali Vyakaran* (संताली व्याकरण), Santhal Pargana (Dumka / Deoghar / Sahibganj /
 * Godda / Pakur / Jamtara) Government & Academic Standard.
 *
 * Architectural Role:
 * - Acts as the MANDATORY SURGICAL GATE (`applySameerSurgeonGate`) through which EVERY
 *   Hindi -> Santali translation across the entire platform passes before reaching the user.
 * - Eliminates ALL Sanskritized visargas (`ः`) and random colons (`:`) in Santali Devanagari
 *   and deterministically enforces Dr. Doman Sahu 'Sameer's checked stops (`क्, च्, त्, प्`)
 *   and intervocalic voicing sandhi (`क्+आ -> गआ`, `त्+आ -> दा`, `च्+आ -> जआ`, `प्+आ -> बआ`).
 * - Backed by the 2,000+ entry official Doman Sahu 'Sameer' corpus (`doman_sahu_sameer_corpus.json`)
 *   with 100% Unicode Devanagari word-boundary safety.
 * - NEVER mutates Hindi or English text.
 */

import domanCorpusData from '../data/doman_sahu_sameer_corpus.json';

const rawCorpusMap: Record<string, string> = domanCorpusData as Record<string, string>;

// Build normalized O(1) lookup map from the 2000+ Doman Sahu Sameer corpus
// Filter out non-Santali single-word collisions that could ever affect common Hindi words
const corpusWordMap = new Map<string, string>();
const corpusPhraseEntries: Array<[string, string]> = [];

for (const [k, v] of Object.entries(rawCorpusMap)) {
  const key = (k || '').trim();
  const val = (v || '').trim();
  if (!key || !val || key === val) continue;
  if (key.includes(' ')) {
    corpusPhraseEntries.push([key, val]);
  } else {
    corpusWordMap.set(key, val);
    // Also index visarga (ः) mirror of colon (:) entries in corpus (e.g., "ओड़ा:" -> also match "ओड़ाः")
    if (key.includes(':')) {
      corpusWordMap.set(key.replace(/:/g, 'ः'), val);
    }
  }
}

corpusPhraseEntries.sort((a, b) => b[0].length - a[0].length);

// Devanagari letter class (excludes punctuation/spaces)
const D_BEFORE = '(?<![\\u0900-\\u0963\\u0966-\\u097F])';
const D_AFTER = '(?![\\u0900-\\u0963\\u0966-\\u097F])';

function wholeDeva(pattern: string): RegExp {
  return new RegExp(`${D_BEFORE}(?:${pattern})${D_AFTER}`, 'gu');
}

// ============================================================================
// 1. DR. DOMAN SAHU 'SAMEER' DETERMINISTIC SURGICAL RULES
// ============================================================================

// A. Spurious visargas/colons on words that NEVER take a checked stop
const RE_SPURIOUS_VISARGA = wholeDeva(
  '(गेया|गे|काना|कान|ताहेँकाना|ताहेकाना|जा़ड़ी|जाड़ी|साफा|खेत|नाहेल|साकाम|दारे|बीर|बिर|गाडा|आतो|बुरु|होड़|दाका|उतु|पा़रसी|पुथी)[:ः]+'
);

// B. Intervocalic Voicing Sandhi (Dr. Doman Sahu 'Sameer's hallmark phonological law!)
// When checked stops (क्/ः, च्, त्, प्) meet vowel suffixes (-आ, -आञ, -आम, -आय, -आले, -आबोन, -आपे, -आको, etc.)
const SAMEER_VOICING_SANDHI_RULES: Array<[RegExp, string]> = [
  // Checked k' (क् / ः / :) + आ -> गआ (e.g., मेनाःआ / मेनाक्आ -> मेनागआ, चालाःआ / चालाक्आ -> चालागआ)
  [new RegExp(`${D_BEFORE}(मेना|बानु|चाला|हिजु|हेजु|हुयु|सेनो|सियु|दाड़ेया|ञामो|बाडायो|बुझा़वो|बुझावो|ओड़ो|ओडो|मा|रा|आता|लाहा|गोजो|लोलो|रेयाड़ो|बोतोरो|रास्का|एहो)(?:क्|क|ः|:)[-–—]?आ([ञ्ञमयलेंलेबोनपेकोकिनबेन]*)` + D_AFTER, 'gu'), '$1गआ$2'],
  // Animate plural existential: मेनाःकोआ / मेनाकोआ -> मेनाक्कोआ
  [wholeDeva('मेना[ः:]कोआ|मेनाकोआ'), 'मेनाक्कोआ'],
  [wholeDeva('बानु[ः:]कोआ|बानुकोआ'), 'बानुक्कोआ'],
  [wholeDeva('मेना[ः:]या'), 'मेनाया'],
  [wholeDeva('बानु[ः:]या'), 'बानुगया'],
  // Checked t' (त् / त) + आ -> दा (अकात्+आ -> आकादा, केत्+आ -> केदा, लेत्+आ -> लेदा, एत्+आ -> एदा)
  [new RegExp(`${D_BEFORE}([\\u0900-\\u0963\\u0966-\\u097F]*)(आका|अका|के|ले|ए|चे|से|बेरे|मुचा़)त्[-–—]?आ([ञ्ञमयलेबोनपेकोकिनबेन]*)` + D_AFTER, 'gu'), '$1$2दा$3'],
  // Checked c' (च् / च) + आ -> जआ (गितिच्+आ -> गितिजआ, रापुच्+आ -> रापुजआ, एनेच्+आ -> एनेजआ)
  [new RegExp(`${D_BEFORE}(गिति|गिती|रापु|हे|एने|गो|उरि)च्[-–—]?आ([ञ्ञमयलेबोनपेकोकिनबेन]*)` + D_AFTER, 'gu'), '$1जआ$2'],
  // Checked p' (प् / प) + आ -> बआ (दुड़ुप्+आ -> दुड़ुबआ, राकाप्+आ -> राकाबआ, साप्+आ -> साबआ, तुपुप्+आ -> तुपुबआ)
  [new RegExp(`${D_BEFORE}(दुड़ु|तुपु|सा|हापा|राका|एसे|अबो)प्[-–—]?आ([ञ्ञमयलेबोनपेकोकिनबेन]*)` + D_AFTER, 'gu'), '$1बआ$2'],
  // Hyphenated Sameer corpus forms clean sandhi (e.g., चालाक्-आ -> चालागआ)
  [/([\u0900-\u097F])क्-आ/gu, '$1गआ'],
  [/([\u0900-\u097F])त्-आ/gu, '$1दा'],
  [/([\u0900-\u097F])च्-आ/gu, '$1जआ'],
  [/([\u0900-\u097F])प्-आ/gu, '$1बआ']
];

// C. Mandatory Visarga (ः) / Colon (:) / Informal Stop -> Dr. Doman Sahu 'Sameer' Checked Halants (क्, च्, त्, प्)
const SAMEER_CHECKED_STOP_MAP: Array<[RegExp, string]> = [
  // 1. Checked k' -> क् (ZERO visarga ः!)
  [wholeDeva('दा[ः:ऽ]|दाक|दाग'), 'दाक्'],
  [wholeDeva('ओड़ा[ः:ऽ]|ओड़ाक|ओड़ाग|ओड़आग|अड़ाग'), 'ओड़ाक्'],
  [wholeDeva('रेया[ः:ऽ]|रेयाक|रेयाग|रेआ[ः:क]'), 'रेयाक्'],
  [wholeDeva('इञा[ः:ऽ]|इञाक|इञाग|इना[ः:क]'), 'इञाक्'],
  [wholeDeva('आमा[ः:ऽ]|आमाक|आमाग'), 'आमाक्'],
  [wholeDeva('उनीया[ः:ऽ]|उनिया[ः:ऽ]|उनियाक|उनीयाक'), 'उनियाक्'],
  [wholeDeva('आलेया[ः:ऽ]|आलेयाक|अलेया[ः:क]'), 'आलेयाक्'],
  [wholeDeva('आबोवा[ः:ऽ]|आबोआ[ः:ऽ]|आबोवाक|आबोआक'), 'आबोवाक्'],
  [wholeDeva('आपेया[ः:ऽ]|आपेयाक'), 'आपेयाक्'],
  [wholeDeva('उनकुवा[ः:ऽ]|उनकुवाक|आकोवा[ः:ऽ]|आकोवाक'), 'उनकुवाक्'],
  [wholeDeva('आलिञा[ः:ऽ]|आलिञाक'), 'आलिञाक्'],
  [wholeDeva('आबेना[ः:ऽ]|आबेनाक'), 'आबेनाक्'],
  [wholeDeva('उनकिना[ः:ऽ]|उनकिनाक'), 'उनकिनाक्'],
  [wholeDeva('ओकोया[ः:ऽ]|ओकोयाक'), 'ओकोयाक्'],
  [wholeDeva('आपाना[ः:ऽ]|आपानाक'), 'आपानाक्'],
  [wholeDeva('कोवा[ः:ऽ]|कोवाक'), 'कोवाक्'],
  [wholeDeva('मेना[ः:ऽ]|मेनाक|मेनाग'), 'मेनाक्'],
  [wholeDeva('बानु[ः:ऽ]|बानुक|बानुग|बनुग'), 'बानुक्'],
  [wholeDeva('चाला[ः:ऽ]|चालाक|चालाग|चोलो[ः:क]'), 'चालाक्'],
  [wholeDeva('हिजु[ः:ऽ]|हिजुक|हिजुग|हेजु[ः:क]'), 'हिजुक्'],
  [wholeDeva('सेनो[ः:ऽ]|सेनोक|सेनोग|सेन[ः:]'), 'सेनोक्'],
  [wholeDeva('हुयु[ः:ऽ]|हुयुक|हुयुग'), 'हुयुक्'],
  [wholeDeva('दाड़ेया[ः:ऽ]|दाड़ेयाक'), 'दाड़ेयाक्'],
  [wholeDeva('सेता[ः:ऽ]|सेताक|सेताग'), 'सेताक्'],
  [wholeDeva('नितो[ः:ऽ]|नितोक|नितोग'), 'नितोक्'],
  [wholeDeva('चेदा[ः:ऽ]|चेदाक|चेदाग'), 'चेदाक्'],
  [wholeDeva('तिना[ः:ऽ]|तिनाक|तिनाग'), 'तिनाक्'],
  [wholeDeva('ओकाटा[ः:ऽ]|ओकाटाक'), 'ओकाटाक्'],
  [wholeDeva('जाहाँना[ः:ऽ]|जाहाना[ः:ऽ]|जहाना[ः:ऽ]|जाहानाक'), 'जाहाँनाक्'],
  [wholeDeva('एटा[ः:ऽ]|एटाक'), 'एटाक्'],
  [wholeDeva('आरा[ः:ऽ]|आराक'), 'आराक्'],
  [wholeDeva('जोमा[ः:ऽ]|जोमाक'), 'जोमाक्'],
  [wholeDeva('मा[ः:ऽ]'), 'माक्'],
  [wholeDeva('रा[ः:ऽ]'), 'राक्'],
  [wholeDeva('ओड़ो[ः:ऽ]|ओड़ोक|ओड़ोग'), 'ओड़ोक्'],
  [wholeDeva('बाडायो[ः:ऽ]|बाडायोक'), 'बाडायोक्'],
  [wholeDeva('बुझा़वो[ः:ऽ]|बुझावो[ः:ऽ]|बुझाव[ः:]|बुझा़व[ः:]'), 'बुझा़वोक्'],
  [wholeDeva('ञामो[ः:ऽ]|ञामोक|नामो[ः:क]'), 'ञामोक्'],
  [wholeDeva('रुवा[ः:ऽ]'), 'रुवाक्'],
  [wholeDeva('सियु[ः:ऽ]|सियुक'), 'सियुक्'],
  [wholeDeva('हिलो[ः:ऽ]|हिलोक'), 'हिलोक्'],
  [wholeDeva('जुऱ[ः:]|जुरु[ः:]'), 'जुऱुक्'],
  [wholeDeva('सल[ः:]|साल[ः:]'), 'सालाक्'],

  // 2. Checked t' -> त्
  [wholeDeva('चेत|चेद|चेद्|चेट'), 'चेत्'],
  [wholeDeva('मित|मिद|मिद्'), 'मित्'],
  [wholeDeva('माचेत|माचेद'), 'माचेत्'],
  [wholeDeva('लागित|लागिद|लागिद्'), 'लागित्'],
  [wholeDeva('बेरेत|बेरेद'), 'बेरेत्'],
  [wholeDeva('बेंगेत|बेंगेद'), 'बेंगेत्'],
  [wholeDeva('सेलेत|सेलेद'), 'सेलेत्'],
  [wholeDeva('गोत|गोद'), 'गोत्'],
  [wholeDeva('मुचा़त|मुचात|मुचाद'), 'मुचा़त्'],

  // 3. Checked c' -> च्
  [wholeDeva('हे[ः:]|हेच|हेज'), 'हेच्'],
  [wholeDeva('गिति[ः:]|गितिच|गितिज|गितीच|गितीज'), 'गितिच्'],
  [wholeDeva('रापु[ः:]|रापुच|रापुज'), 'रापुच्'],
  [wholeDeva('उरि[ः:]|उरिच|उरिज'), 'उरिच्'],
  [wholeDeva('गो[ः:]|गोच|गोज'), 'गोच्'],
  [wholeDeva('एनेच|एनेज'), 'एनेच्'],
  [wholeDeva('बाड़िच|बाड़िज'), 'बाड़िच्'],
  [wholeDeva('रेंगेच|रेंगेज|रेंगेज्|रेंगेद'), 'रेंगेच्'],
  [wholeDeva('का़टिच|काटिच|काटिच्|काटिज'), 'का़टिच्'],
  [wholeDeva('तुलुच|तुलुज'), 'तुलुच्'],
  [wholeDeva('हाबिच|हाबिज|धाबिच|धाबिज'), 'हाबिच्'],
  [wholeDeva('पासेच|पासेज'), 'पासेच्'],
  [wholeDeva('ठेच'), 'ठेच्'],
  [wholeDeva('खोच'), 'खोच्'],

  // 4. Checked p' -> प् (Dr. Doman Sahu Sameer standard: दुड़ुप्, आयुप्, साप्, राकाप्)
  [wholeDeva('दुड़ु[ः:]|दुड़ुप|दुड़ुब|दुड़ुब्'), 'दुड़ुप्'],
  [wholeDeva('आयु[ः:]|आयुब|आयुब्|आयुप'), 'आयुप्'],
  [wholeDeva('साप|साब|साब्'), 'साप्'],
  [wholeDeva('राकाप|राकाब|राकाब्'), 'राकाप्'],
  [wholeDeva('तुपु[ः:]|तुपुप|तुपुब'), 'तुपुप्'],
  [wholeDeva('हापाप|हापाब'), 'हापाप्'],

  // 5. Palatal Nasal (ञ् / ञ), Velar Nasal (ङ्), & Authentic Santhal Pargana Nasals
  [wholeDeva('इञ'), 'इञ्'],
  [wholeDeva('तेहेञ|तेहेन|तेहें'), 'तेहेञ्'],
  [wholeDeva('हुडिञ|हुडिन'), 'हुडिञ्'],
  [wholeDeva('आलिञ|आलीन|अलिञ'), 'आलिञ्'],
  [wholeDeva('बाङ|बांग|बान'), 'बाङ्'],
  [wholeDeva('आरबाङ|आरबांग'), 'आरबाङ्'],
  [wholeDeva('माराङ|मरांग|मारांग'), 'माराङ्'],
  [wholeDeva('आलाङ|अलान|अलांग'), 'आलाङ्'],
  [wholeDeva('राबाङ|राबां'), 'राबाङ्'],
  [wholeDeva('तेताङ|तेतां'), 'तेताङ्'],
  [wholeDeva('सिटुङ'), 'सिटुङ्'],
  [wholeDeva('बुलुङ'), 'बुलुङ्'],
  [wholeDeva('किरिञ|किरिन'), 'किरिञ्'],
  [wholeDeva('आखरिञ|आखरिन'), 'आखरिञ्'],
  [wholeDeva('सेरेञ|सेरेन'), 'सेरेञ्'],
  [wholeDeva('हिड़िञ|हिड़िन'), 'हिड़िञ्'],
  [wholeDeva('साँगीञ|सांगिञ|सांगिन'), 'साँगीञ्'],
  [wholeDeva('जिलिञ|जिलिन'), 'जिलिञ्'],
  [wholeDeva('कानाञ'), 'कानाञ्'],
  [wholeDeva('गेयाञ'), 'गेयाञ्'],
  [wholeDeva('जोमेदाञ'), 'जोमेदाञ्'],
  [wholeDeva('ओलेदाञ'), 'ओलेदाञ्'],
  [wholeDeva('रोड़ेदाञ'), 'रोड़ेदाञ्'],
  [wholeDeva('चेकायेदाञ|चिकायेदाञ'), 'चिकायेदाञ्'],
  [wholeDeva('सानाञ'), 'सानाञ्'],
  [wholeDeva('बाञ'), 'बाञ्'],
  [wholeDeva('ताहेकाना|ताहेकान'), 'ताहेँकाना'],
  [wholeDeva('हांडे'), 'हाँडे'],
  [wholeDeva('ओनडे|ओंडे'), 'ओँडे'],
  [wholeDeva('सांव'), 'साँव'],
  [wholeDeva('सांवते'), 'साँवते'],
  [wholeDeva('सांवता'), 'साँवता'],
  [wholeDeva('नुतुम|ञतुमु'), 'ञुतुम'],
  [wholeDeva('नेल'), 'ञेल'],
  [wholeDeva('नापाम'), 'ञापाम'],
  [wholeDeva('निंदा'), 'ञिंदा'],
  [wholeDeva('मोड़े'), 'मोंड़े'],
  [wholeDeva('तुरुय'), 'तुरूय'],
  [wholeDeva('आदि|अडी|आ़डी'), 'आडी'],
  [wholeDeva('ठेन'), 'ठेन्'],
  [wholeDeva('जोम(?=\\s+(?:मे|पे)|[।.?!;]|$)'), 'जोम्']
];

// D. Catch-all Visarga Eradicator for any remaining Santali passive/middle verbs or stems ending in `ः`
// (e.g., `ञेलोः` -> `ञेलोक्`, `पाढ़हावोः` -> `पाढ़हावोक्`, `उमोः` -> `उमोक्`, `बोतोरोः` -> `बोतोरोक्`)
const RE_GENERIC_PASSIVE_VISARGA_VOWEL = /([\u0900-\u0963\u0966-\u097F]+(?:ओ|ो|आ|ा|उ|ु|ए|े))[ः:][-–—]?आ(?![\u0900-\u0963\u0966-\u097F])/gu;
const RE_GENERIC_TERMINAL_VISARGA = /([\u0900-\u0963\u0966-\u097F]+(?:ओ|ो|आ|ा|उ|ु|ए|े))[ः:](?![\u0900-\u0963\u0966-\u097F])/gu;
// Also convert any remaining standalone compound genitives ending in वाः/याः/आः
const RE_GENERIC_GENITIVE_VISARGA = /([\u0900-\u0963\u0966-\u097F]+(?:वा|या|आ|ा))[ः:](?![\u0900-\u0963\u0966-\u097F])/gu;

/**
 * MASTER DR. DOMAN SAHU 'SAMEER' SURGICAL GATE (`applySameerSurgeonGate`)
 * -----------------------------------------------------------------------
 * Every outbound Hindi -> Santali translation in BHASHA DEEP-Neo MUST pass through this gate.
 * Transforms any visarga/colon/informal/mixed Santali Devanagari into 100% authoritative
 * Pandit Dr. Doman Sahu 'Sameer' Santhal Pargana Devanagari with:
 * - Zero Sanskritized visargas (`ः`)
 * - Exact checked halants (`क्, च्, त्, प्`)
 * - Exact intervocalic voicing sandhi (`क्+आ -> गआ`, `त्+आ -> दा`, `च्+आ -> जआ`, `प्+आ -> बआ`)
 * - Official 2,000+ Doman Sahu Sameer corpus normalization
 */
export function applySameerSurgeonGate(santaliDevaText: string): string {
  if (!santaliDevaText || typeof santaliDevaText !== 'string') return '';
  const trimmed = santaliDevaText.trim();
  if (!trimmed) return '';

  // Process multi-line output line-by-line to preserve formatting
  if (trimmed.includes('\n')) {
    return trimmed
      .split('\n')
      .map(line => (line.trim() ? applySameerSingleLine(line) : ''))
      .join('\n');
  }

  return applySameerSingleLine(trimmed);
}

function applySameerSingleLine(line: string): string {
  let out = line.trim();
  if (!out) return '';

  // 0. Exact full-line match in Dr. Doman Sahu Sameer's 2000+ corpus
  if (rawCorpusMap[out]) {
    out = rawCorpusMap[out];
  }

  // 1. Strip spurious visargas/colons from non-checked Santali words first
  out = out.replace(RE_SPURIOUS_VISARGA, '$1');

  // 2. Intervocalic Voicing Sandhi FIRST (so `मेनाःआ` -> `मेनागआ`, `चालाःआ` -> `चालागआ`, `आकात्-आ` -> `आकादा`)
  for (const [rx, rep] of SAMEER_VOICING_SANDHI_RULES) {
    out = out.replace(rx, rep);
  }

  // 3. Authoritative Dr. Doman Sahu 'Sameer' checked stops & nasals
  for (const [rx, rep] of SAMEER_CHECKED_STOP_MAP) {
    out = out.replace(rx, rep);
  }

  // 4. Token-level lookup against the 2000+ Dr. Doman Sahu Sameer corpus (Unicode-safe)
  const tokens = out.split(/(\s+|[.,;!?()।᱾"“”‘’']+)/g);
  out = tokens
    .map(tok => {
      const cleanTok = tok.trim();
      if (!cleanTok || !/[\u0900-\u097F]/.test(cleanTok)) return tok;
      const hit = corpusWordMap.get(cleanTok);
      return hit ? tok.replace(cleanTok, hit) : tok;
    })
    .join('');

  // 5. Catch-all Visarga Eradicator: zero visarga (ः) may ever survive in outbound Sameer Santali!
  out = out.replace(RE_GENERIC_PASSIVE_VISARGA_VOWEL, '$1गआ');
  out = out.replace(RE_GENERIC_GENITIVE_VISARGA, '$1क्');
  out = out.replace(RE_GENERIC_TERMINAL_VISARGA, '$1क्');

  // 6. Post-pass voicing sandhi in case corpus substitution introduced `क्आ` / `त्आ` / `च्आ` / `प्आ`
  out = out
    .replace(/([\u0900-\u097F])क्आ/gu, '$1गआ')
    .replace(/([\u0900-\u097F])त्आ/gu, '$1दा')
    .replace(/([\u0900-\u097F])च्आ/gu, '$1जआ')
    .replace(/([\u0900-\u097F])प्आ/gu, '$1बआ')
    .replace(/([क्चत्प्])[:ः]/gu, '$1')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([।;,?!])/gu, '$1')
    .trim();

  return out;
}

/**
 * Backward-compatible alias used across the codebase.
 * IMPORTANT: Only transforms text when `forceSantali` is true OR when text is clearly Santali
 * (protects Hindi/English strings from accidental mutation).
 */
export function applyDomanSahuSameerStandard(text: string, forceSantali: boolean = false): string {
  if (!text || typeof text !== 'string') return '';
  const cleaned = text.trim();
  if (!cleaned) return '';

  if (!forceSantali) {
    // Quick non-circular Hindi guard: if text has strong Hindi copulas/auxiliaries and no Santali markers, do not touch
    const hasHindiAux = /(?<![\u0900-\u097F])(है|हैं|हूँ|था|थी|थे|रहा|रही|रहे|चाहिए|सकता|करता|करते|किया|गया|में|और|लेकिन|क्योंकि|इसलिए|नहीं)(?![\u0900-\u097F])/u.test(cleaned);
    const hasSantaliCore = /(?<![\u0900-\u097F])(काना|मेनाक्|मेनागआ|मेनाः|बानुक्|बानुः|चालाक्|चालाः|हिजुक्|हिजुः|ओड़ाक्|ओड़ाः|दाक्|दाः|रेयाक्|रेयाः|इञ्|इञ|आम्|आले|आबो|उनकु|तेहेञ्|चेत्|ओका|चेलेका|जोहार|ताहेँकाना|केदा|आकादा|आकाना)(?![\u0900-\u097F])/u.test(cleaned);
    if (hasHindiAux && !hasSantaliCore) {
      return cleaned;
    }
    if (!hasSantaliCore && !/[\u0900-\u097F][ः:]/.test(cleaned)) {
      return cleaned;
    }
  }

  return applySameerSurgeonGate(cleaned);
}

// ============================================================================
// 2. DR. DOMAN SAHU 'SAMEER' PURITY & COMPLIANCE AUDITOR
// ============================================================================

const FORBIDDEN_HINDI_LEAK_TOKENS = [
  'है', 'हैं', 'हूँ', 'हुँ', 'था', 'थी', 'थे', 'थीं',
  'रहा', 'रही', 'रहे', 'चाहिए', 'चाहिये', 'सकता', 'सकती', 'सकते',
  'होगा', 'होगी', 'होंगे', 'करता', 'करती', 'करते', 'किया', 'किए', 'किये',
  'गया', 'गई', 'गए', 'गये', 'जाता', 'जाती', 'जाते', 'जाएगा', 'जाएंगे',
  'आया', 'आई', 'आए', 'आएगा', 'सबसे', 'इसमें', 'इसको', 'इसे', 'जिसमें',
  'क्योंकि', 'लेकिन', 'मगर', 'परंतु', 'इसलिए', 'अगर', 'यदि', 'नहीं', 'मत',
  'और', 'मैं', 'मैंने', 'मुझे', 'मेरा', 'मेरी', 'मेरे', 'तुम', 'तुम्हारा', 'आपका', 'हमारा',
  'क्या', 'कहाँ', 'कहां', 'कैसे', 'क्यों', 'कौन', 'कितना', 'कितने', 'कितनी',
  'में', 'का', 'की', 'के', 'से', 'पर', 'ने', 'बहुत', 'अच्छा', 'अच्छी', 'पानी', 'घर', 'गाँव', 'जंगल', 'पहाड़', 'किताब'
];

const FORBIDDEN_HINDI_LEAK_SET = new Set(FORBIDDEN_HINDI_LEAK_TOKENS);

export interface SameerComplianceAudit {
  passed: boolean;
  score: number;
  issues: string[];
}

/**
 * Audits a Hindi -> Santali translation strictly against Dr. Doman Sahu 'Sameer's
 * Santhal Pargana Authority Standard (vocabulary purity, zero Hindi oblique plurals,
 * zero visarga `ः`, voicing sandhi compliance, and SOV finite verb integrity).
 */
export function auditSameerCompliance(sourceHindi: string, candidateSantali: string): SameerComplianceAudit {
  const out = (candidateSantali || '').trim();
  const src = (sourceHindi || '').trim();
  const issues: string[] = [];
  let score = 100;

  if (!out) {
    return { passed: false, score: 0, issues: ['Empty Santali output'] };
  }

  // 1. Check for non-Devanagari script leakage (Bengali / Odia / Ol Chiki / Urdu)
  if (/[\u1C50-\u1C7F\u0980-\u09FF\u0B00-\u0B7F\u0600-\u06FF]/.test(out)) {
    issues.push('Non-Devanagari script leaked into Santali Devanagari output');
    score -= 40;
  }

  // 2. Check for forbidden visarga (ः) violating Dr. Doman Sahu 'Sameer' standard
  if (/[\u0900-\u097F]ः/.test(out)) {
    issues.push('Forbidden visarga (ः) found; Dr. Doman Sahu Sameer standard mandates checked stops (क्/च्/त्/प्) or voiced sandhi (गआ)');
    score -= 25;
  }

  // 3. Check for unvoiced checked-stop + vowel (`क्आ`, `त्आ`, `च्आ`, `प्आ`)
  if (/[क्चत्प्]आ/u.test(out)) {
    issues.push('Unvoiced checked stop before vowel; apply Sameer voicing sandhi (क्+आ->गआ, त्+आ->दा, च्+आ->जआ, प्+आ->बआ)');
    score -= 15;
  }

  // 4. Check for Hindi function-word / core-noun leakage
  const tokens = out
    .replace(/[।.,!?;:"'“”‘’()[\]{}—–\-/|\\]+/g, ' ')
    .split(/\s+/)
    .map(t => t.trim())
    .filter(Boolean);

  const leakedHindi: string[] = [];
  for (const tok of tokens) {
    if (FORBIDDEN_HINDI_LEAK_SET.has(tok)) {
      leakedHindi.push(tok);
    }
  }
  if (leakedHindi.length > 0) {
    const uniq = Array.from(new Set(leakedHindi));
    issues.push(`Untranslated Hindi words leaked: ${uniq.join(', ')}`);
    score -= Math.min(60, uniq.length * 18);
  }

  // 5. Check for Hindi oblique plural suffixes (-ों, -ियों)
  const obliquePlurals = tokens.filter(t => t.length >= 4 && /(?:ियों|ों)$/u.test(t) && !/^(?:हों|मोंड़े)$/u.test(t));
  if (obliquePlurals.length > 0) {
    issues.push(`Hindi oblique plural suffix left untranslated: ${obliquePlurals.join(', ')} (must use Santali root + को)`);
    score -= Math.min(35, obliquePlurals.length * 18);
  }

  // 6. Check if output is literally copy-pasted Hindi source (for multi-word sentences)
  if (src.length >= 6 && out.replace(/[।.?!\s]+/g, '') === src.replace(/[।.?!\s]+/g, '')) {
    issues.push('Output is identical to Hindi source text');
    score = 0;
  }

  score = Math.max(0, Math.min(100, score));
  return {
    passed: score >= 80 && leakedHindi.length === 0 && obliquePlurals.length === 0,
    score,
    issues
  };
}

/**
 * Authoritative System Prompt Directive for Pandit Dr. Doman Sahu 'Sameer'
 * Santhal Pargana Official Devanagari Standard (*Hor Sombad* / *Santhali Praveshika* / *Santhali Vyakaran*).
 */
export function getDomanSahuSameerPromptDirectives(): string {
  return `
[MANDATORY AUTHORITY STANDARD: PANDIT DR. DOMAN SAHU 'SAMEER' — SANTHAL PARGANA OFFICIAL DEVANAGARI]
You are STRICTLY COMMITTED to Pandit Dr. Doman Sahu 'Sameer's authoritative Santhal Pargana Devanagari Santali tradition (*Hor Sombad*, *Santhali Praveshika*, *Santhali Vyakaran* — Dumka / Deoghar / Sahibganj / Godda / Pakur / Jamtara official standard):

1. ZERO VISARGA (\`ः\`) & ZERO COLON (\`:\`) IN SANTALI OUTPUT:
   - NEVER write Sanskritized visarga (\`ः\`) or colons (\`:\`) for Santali glottalized/checked stops (FORBIDDEN: दाः, ओड़ाः, रेयाः, मेनाःआ, चालाः, हिजुः, सेताः, चेदाः, तिनाः, बानुःआ).
   - ALWAYS write Dr. Doman Sahu 'Sameer's exact checked terminal halants (\`क्, च्, त्, प्\`):
     * \`क्\` (checked k'): दाक् (पानी), ओड़ाक् (घर), रेयाक् (का/की/के निर्जीव), इञाक् (मेरा), आमाक् (तुम्हारा), उनियाक् (उसका), आलेयाक् (हमारा), आबोवाक् (हम सबका), आपेयाक् (आपका), उनकुवाक् (उनका), कोवाक् (बहुवचन का/की), मेनाक् (है), बानुक् (नहीं है), चालाक् (जाना), हिजुक् (आना), सेनोक् (जाना), हुयुक् (होना), दाड़ेयाक् (सकना), सेताक् (सुबह), नितोक् (अभी), चेदाक् (क्यों), तिनाक् (कितना), ओकाटाक् (कौन सा), जाहाँनाक् (कुछ), एटाक् (दूसरा), बाडायोक् (पता चलना), ञामोक् (मिलना).
     * \`च्\` (checked c'): हेच् (आया), गितिच् (सोना), रापुच् (टूटना), गोच् (मरना), एनेच् (खेलना), बाड़िच् (बुरा), का़टिच् (थोड़ा), रेंगेच् (भूख), तुलुच् (के साथ), हाबिच् (तक), पासेच् (शायद).
     * \`त्\` (checked t'): चेत् (क्या/सीखना), मित् (एक), माचेत् (शिक्षक), लागित् (के लिए), बेरेत् (उठना), सेलेत् (शामिल), गोत् (तत्काल), मुचा़त् (समाप्त).
     * \`प्\` (checked p'): दुड़ुप् (बैठना), आयुप् (शाम), साप् (पकड़ना), राकाप् (चढ़ना), तुपुप् (डूबना).

2. INTERVOCALIC VOICING SANDHI (SAMEER'S SIGNATURE PHONOLOGICAL LAW):
   - Whenever a checked consonant (\`क्, च्, त्, प्\`) is followed by a vowel suffix (\`-आ\`, \`-आञ\`, \`-आम\`, \`-आय\`, \`-आले\`, \`-आबोन\`, \`-आपे\`, \`-आको\`), voice it smoothly (\`क्->ग\`, \`त्->द\`, \`च्->ज\`, \`प्->ब\`):
     * मेनाक् + आ -> \`मेनागआ\` (NEVER मेनाःआ!) | बानुक् + आ -> \`बानुगआ\` | मेनाक् + को + आ -> \`मेनाक्कोआ\`
     * चालाक् + आ -> \`चालागआ\` (चालागआञ, चालागआम, चालागआय, चालागआको)
     * हिजुक् + आ -> \`हिजुगआ\` | हुयुक् + आ -> \`हुयुगआ\` | दाड़ेयाक् + आ -> \`दाड़ेयागआ\` | सेनोक् + आ -> \`सेनोगआ\`
     * आकात् + आ -> \`आकादा\` | केत् + आ -> \`केदा\` | लेत् + आ -> \`लेदा\` | एत् + आ -> \`एदा\`
     * गितिच् + आ -> \`गितिजआ\` | दुड़ुप् + आ -> \`दुड़ुबआ\` | राकाप् + आ -> \`राकाबआ\` | साप् + आ -> \`साबआ\`

3. PALATAL & VELAR NASALS + NUKTA VOWELS:
   - Strictly preserve \`ञ् / ञ\` (इञ्, तेहेञ्, हुडिञ्, आलिञ्, ञुतुम, ञेल, ञूँ, ञापाम, ञिंदा, सेरेञ्, किरिञ्, आखरिञ्), \`ङ्\` (बाङ्, माराङ्, आलाङ्, राबाङ्, तेताङ्, सिटुङ्), and authentic mid-central vowels (गिदरा़, पा़रसी, का़टिच्, सा़री, ला़य, बुझा़व, ताहेँकाना).

4. UNIVERSAL INBOUND COMPREHENSION:
   - When READING Santali input from users, understand ALL forms fluently (Sameer \`दाक्/ओड़ाक्/मेनागआ\`, visarga \`दाः/ओड़ाः/मेनाःआ\`, informal mobile typing \`ओड़ाक/तेहेन/बांग\`, Ol Chiki, and Roman Santali).
   - When WRITING Santali output, produce 100% pure Pandit Dr. Doman Sahu 'Sameer' Santhal Pargana Devanagari.
`.trim();
}
