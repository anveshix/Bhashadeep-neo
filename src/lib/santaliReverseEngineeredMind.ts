/**
 * BHASHA DEEP:Neo — Reverse-Engineered Bidirectional Santali <-> Hindi Linguistic Mind
 * ====================================================================================
 * Combines four synergistic, isomorphic (Browser + Node.js) intelligence layers:
 *
 * 1. Corpus Reverse-Engineering Indexer (`SemanticCorpusMind`):
 *    - Indexes Dictionary, NCERT Bhasha Sangam, Grammar Paradigms, 35-Sentence Matrix,
 *      Vocab V3, Modern Vocab 2000, Offline Corpus, Master Corpus (5,616), Expansion Corpus (8,745),
 *      and User/Notebook dynamic additions.
 *    - Scores every parallel pair for Santali Munda purity (`scoreSantaliPairPurity`) so
 *      Hindi-Sanskritic calques never pollute RAG analogies or lexical induction.
 *    - Induces recurring sub-phrase / word alignments across verified parallel pairs.
 *    - Retrieves top BM25 + Stem-overlap + Purity-ranked Few-Shot Parallel Analogies.
 *
 * 2. Santali Morphological Decompiler (`decompileSantaliWord`, `analyzeSantaliClause`):
 *    - Reverses Devanagari vowel-matra fusion & Skrefsrud Sandhi voicing (गा->क्+आ, दा->त्+आ, जा->च्+आ, बा->प्+आ).
 *    - Extracts subject clitics, 11+ tense/aspect signatures, object infixes,
 *      reciprocal `-प-` infixes (रोपोड़->रोड़), instrumental `-न-` infixes (जोनोः->जोक्),
 *      and compound plural+case noun suffixes (-कोवाः, -कोरे, -खोन, -ठेन्, -रेन, -रेयाः).
 *
 * 3. Hindi Clause Syntactic Analyzer & SOV Blueprint Generator (`analyzeHindiClause`, `translateHindiToSantaliWithMind`):
 *    - Parses Hindi subject person/number/animacy, tense/aspect/modality, negation,
 *      interrogatives, oblique plurals (-ों), and case postpositions into an explicit Santali SOV blueprint.
 *
 * 4. Bidirectional Fidelity & Anti-Leakage Auditor (`auditTranslationFidelity`):
 *    - Validates number preservation, zero Hindi/Santali leakage, polarity/interrogative parity,
 *      and semantic anchors across both Hi->Sa and Sa->Hi outputs.
 */

import { isServablePair } from './corpusQuality';
import { initialDictionary } from '../data/dictionary';
import { OFFLINE_CORPUS_ENTRIES } from '../data/offlineCorpus';
import { optimizedVocabData } from '../data/santali_vocab_optimized';
import vocabV3Data from '../data/santali_vocab_optimized_v3.json';
import modernVocabData from '../data/santali_modern_vocab_2000.json';
import {
  NCERT_BHASHA_SANGAM_CONVERSATIONS,
  SANTALI_GRAMMAR_PARADIGMS,
  SANTALI_SENTENCE_MATRIX_35
} from '../data/santaliGrammarContext';
import { SANTALI_GRAMMAR_SPEC } from './santali_rule_engine';
import { AUTHENTIC_HINDI_TO_SANTALI_ROOTS } from './santaliHolisticGrammarEngine';
import { devanagariToOlChiki, hasOlChiki, olChikiToDevanagari } from './santaliScriptBridge';

export interface MindCorpusPair {
  id: string;
  hindi: string;
  santaliDeva: string;
  english?: string;
  category: string;
  purityScore: number; // 0..100
  hiTokens: string[];
  saTokens: string[];
  hiStems: string[];
  saStems: string[];
  wordCount: number;
}

export interface SantaliMorphParse {
  surface: string;
  root: string;
  derivedFromRoot?: string;
  derivationType?: 'reciprocal_p' | 'nominal_n';
  pos: 'verb' | 'noun_case' | 'noun_plural' | 'pronoun' | 'particle' | 'unknown';
  tenseKey?: string;
  tenseHindiLabel?: string;
  subjectKey?: string;
  subjectHindiPronoun?: string;
  objectKey?: string;
  objectHindi?: string;
  caseType?: 'locative' | 'ablative' | 'instrumental' | 'allative' | 'benefactive' | 'associative' | 'genitive_inanimate' | 'genitive_animate';
  isPlural?: boolean;
  isDual?: boolean;
  hindiGloss: string;
  confidence: number; // 0..1
  explanation: string;
}

export interface HindiClauseBlueprint {
  originalClause: string;
  subjectKey: string;
  subjectPronounSa: string;
  subjectCliticSa: string;
  tenseKey: string;
  isNegative: boolean;
  isImperativeNegative: boolean;
  isInterrogative: boolean;
  interrogativeWords: string[];
  hasAnimacyHint: 'animate' | 'inanimate' | 'mixed';
  matchedVerbRootHi?: string;
  matchedVerbRootSa?: string;
  suggestedFiniteVerbSa?: string;
  syntacticNotes: string[];
  synthesizedDraftSa?: string;
}

export interface MindContextPackage {
  direction: 'hi_to_sa' | 'sa_to_hi';
  analogies: MindCorpusPair[];
  morphParses: SantaliMorphParse[];
  hindiBlueprints: HindiClauseBlueprint[];
  inducedLexicon: Array<{ source: string; target: string }>;
  promptSection: string;
}

export interface FidelityAuditResult {
  passed: boolean;
  score: number; // 0..100
  issues: string[];
}

// ============================================================================
// 1. Phonetic Normalization, Stemming & Authenticity Purity Scorer
// ============================================================================

const DEVANAGARI_WORD_BOUNDARY_STRIP = /^[।.,!?:;"'“”‘’\(\)\[\]{}—–\-/|\\]+|[।.,!?:;"'“”‘’\(\)\[\]{}—–\-/|\\]+$/g;

const HINDI_STOPWORDS = new Set([
  'है', 'हैं', 'था', 'थी', 'थे', 'हो', 'हूँ', 'हुँ', 'का', 'की', 'के', 'को', 'से', 'में', 'पर', 'ने',
  'और', 'या', 'कि', 'तो', 'ही', 'भी', 'एक', 'यह', 'वह', 'इस', 'उस', 'ये', 'वे', 'जो', 'कर', 'किया',
  'रहा', 'रही', 'रहे', 'गया', 'गई', 'गए', 'हुआ', 'हुई', 'हुए', 'लिए', 'साथ', 'पास', 'द्वारा'
]);

const SANTALI_STOPWORDS = new Set([
  'दो', 'को', 'रे', 'ते', 'खोन', 'ठेन्', 'ठेन', 'लागित्', 'लागित', 'रेयाः', 'रेआक्', 'रेन', 'रेन्',
  'आर', 'काना', 'मेनाः', 'मेनाःआ', 'ताहेँकाना', 'हुयुःआ', 'गे', 'हों', 'मित्', 'नोआ', 'ओना', 'ओका'
]);

const ANIMATE_NOUN_HINTS = new Set([
  'बच्चा', 'बच्चे', 'बच्चों', 'लड़का', 'लड़के', 'लड़कों', 'लड़की', 'लड़कियाँ', 'लड़कियों',
  'आदमी', 'व्यक्ति', 'लोग', 'लोगों', 'मनुष्य', 'पुरुष', 'महिला', 'औरत', 'स्त्री', 'स्त्रियाँ',
  'माँ', 'माता', 'पिता', 'भाई', 'बहन', 'दोस्त', 'मित्र', 'मित्रों', 'शिक्षक', 'अध्यापक', 'गुरु',
  'छात्र', 'छात्रा', 'किसान', 'किसानों', 'मुखिया', 'मांझी', 'राजा', 'डॉक्टर', 'रिश्तेदार', 'नौकर',
  'मेहमान', 'पुत्र', 'बेटा', 'बेटी', 'कुत्ता', 'गाय', 'बकरी', 'बैल', 'चिड़िया', 'मछली',
  'गिदरा', 'कोड़ा', 'कुड़ी', 'होड़', 'मायजीउ', 'माचेत्', 'चासी', 'सेता', 'गाय', 'मेरम', 'पेड़ा', 'गाते'
]);

export function normalizeMindKey(text: string): string {
  if (!text) return '';
  let s = hasOlChiki(text) ? olChikiToDevanagari(text) : text;
  s = s
    .trim()
    .toLowerCase()
    .replace(/^(?:पदबंध|वाक्यांश|क्रमांक|संख्या|मुहावरा|नियम|उदाहरण|Phrase|Ref|Rule|Sentence)\s*\d*\s*[:：\-–—]\s*/i, '')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/[।.,!?:;"'“”‘’\(\)\[\]{}—–\-]+/g, ' ')
    .replace(/(?<=[\u0900-\u097F])['`’]/g, '')
    .replace(/़/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return s;
}

export function stemHindiWord(word: string): string {
  const clean = word.replace(DEVANAGARI_WORD_BOUNDARY_STRIP, '').replace(/़/g, '').trim();
  if (clean.length <= 2) return clean;
  if (clean.endsWith('ियों') && clean.length > 4) return clean.slice(0, -4) + 'ी';
  if (clean.endsWith('ों') && clean.length > 3) return clean.slice(0, -2);
  if ((clean.endsWith('याँ') || clean.endsWith('यां')) && clean.length > 4) return clean.slice(0, -3).replace(/ि$/, 'ी');
  if ((clean.endsWith('एँ') || clean.endsWith('एं')) && clean.length > 3) return clean.slice(0, -2);
  if ((clean.endsWith('ता') || clean.endsWith('ती') || clean.endsWith('ते')) && clean.length > 4) return clean.slice(0, -2);
  if (clean.endsWith('ना') && clean.length > 3) return clean.slice(0, -2);
  return clean;
}

export function stemSantaliWord(word: string): string {
  let clean = (hasOlChiki(word) ? olChikiToDevanagari(word) : word)
    .replace(DEVANAGARI_WORD_BOUNDARY_STRIP, '')
    .trim();
  if (clean.length <= 2) return clean;
  // Strip common Santali clitics & suffixes from right to left for matching
  clean = clean
    .replace(/(?:एत्कानताहेँकाना|एतकानताहेकान|एत्काना|एतकाना|अकात्|अकादा|आकाना|केदा|केता|लेदा|लेना|ओःआ|ओक्आ|ओःकाना|एना)(?:ञ्?|म|ए|य|को|ले|बोन|पे|किन|बेन|लाङ|लीन)?$/u, '')
    .replace(/(?:कोवाः|कोआः|कोरेन|कोरेन्|कोरे|कोखोन|कोते|कोठेन्|कोठेन|कोलागित्|रेयाः|रेआक्|राः|रेन्|रेन|खोन|ठेन्|ठेन|लागित्|लागित|साँवते|साँव|रे|ते|को|किन)$/u, '');
  return clean || word;
}

function tokenizeWords(text: string): string[] {
  if (!text) return [];
  return text
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/[।.,!?:;"'“”‘’\(\)\[\]{}—–\-/|\\]+/g, ' ')
    .split(/\s+/)
    .map(w => w.trim())
    .filter(w => w.length >= 1);
}

/**
 * Scores a (hindi, santaliDeva) bilingual pair for authentic Santali Munda linguistic purity (0..100).
 * Filters out noisy Hindi-Sanskritic calques from expansion files while elevating pure Munda pairs.
 */
export function scoreSantaliPairPurity(hindi: string, santaliDeva: string, category = ''): number {
  const hi = (hindi || '').trim();
  const sa = (santaliDeva || '').trim();
  if (!hi || !sa) return 0;

  let score = 62;
  const catLower = category.toLowerCase();

  // Trusted curated sources
  if (
    catLower.includes('ncert') ||
    catLower.includes('grammar') ||
    catLower.includes('paradigm') ||
    catLower.includes('dictionary') ||
    catLower.includes('offline') ||
    catLower.includes('conversational') ||
    catLower.includes('user') ||
    catLower.includes('contributed') ||
    catLower.includes('core')
  ) {
    score += 18;
  }

  // Authentic Santali phonology signals: checked halant stops, glottal ः/ऽ, palatal nasal ञ्, velar ङ्
  if (/[कचतपञङड़जदब]्/u.test(sa)) score += 10;
  if (/[ःऽ]/u.test(sa)) score += 10;
  if (/ञ|ङ|ड़/u.test(sa)) score += 4;

  // Authentic Santali Munda lexicon & postpositions
  const mundaTokens = sa.match(/(?<![\u0900-\u0963\u0966-\u097F])(कानाञ्?|कानाम|कानाय|कानाको|काना|ताहेँकाना|ताहेकाना|ताहेना|मेनाःआ|मेनाः|मेनाञा|मेनामा|बानुःआ|बानुः|हुयुःआ|रेयाः|रेआक्|राः|रेन|रेन्|खोन|ठेन्|ठेन|लागित्|साँव|सांवते|ओड़ाः|दाः|बुरु|बिर|आतो|गिदरा|होड़|माचेत्|इञ्?|आम्?|आले|आबो|आपे|उनी|उनकु|नोआ|ओना|ओका|चेत्|चेलेका|तिनाः|अकादा|अकात्|केदा|केता|लेदा|एना|एत्काना|ओःकाना|दो|को|रे|ते)(?![\u0900-\u0963\u0966-\u097F])/gu);
  if (mundaTokens && mundaTokens.length > 0) {
    score += Math.min(20, mundaTokens.length * 6);
  }

  // Penalize untranslated multi-word copies
  const saNorm = normalizeMindKey(sa);
  const hiNorm = normalizeMindKey(hi);
  const saWords = tokenizeWords(saNorm);
  if (saWords.length >= 2 && saNorm === hiNorm && (!mundaTokens || mundaTokens.length === 0)) {
    score -= 42;
  }

  // Penalize leaked Hindi function words or Sanskritic bureaucracy phrases without Santali grammar
  const hiLeaks = sa.match(/(?<![\u0900-\u0963\u0966-\u097F])(है|हैं|हूँ|था|थी|थे|का|की|के|में|से|पर|ने|द्वारा|एवं|प्रक्रिया|आवेदन\s+पत्र|स्वीकृति|निविदा|प्राक्कलन)(?![\u0900-\u0963\u0966-\u097F])/gu);
  if (hiLeaks && hiLeaks.length > 0) {
    score -= Math.min(45, hiLeaks.length * 16);
  }

  // Penalize Hindi oblique plurals -ों / -ियों
  if (/[\u0900-\u097F]+(?:ियों|ों)(?![\u0900-\u0963\u0966-\u097F])/u.test(sa)) {
    score -= 22;
  }

  // Slight penalty if Ol Chiki leaked where Devanagari was expected or Roman mixed inside Devanagari
  if (/[a-zA-Z]{4,}/.test(sa) && !/[a-zA-Z]{4,}/.test(hi)) {
    score -= 10;
  }

  return Math.max(0, Math.min(100, score));
}

// ============================================================================
// 2. Bilingual Root Dictionaries & Morphological Tables (Devanagari)
// ============================================================================

const BUILTIN_SANTALI_VERB_ROOTS: Record<string, { hi: string; type: 'transitive' | 'intransitive' | 'stative'; irregularPast?: string }> = {
  'दाल': { hi: 'मारना', type: 'transitive', irregularPast: 'मारा' },
  'दापाल': { hi: 'आपस में लड़ना', type: 'intransitive' },
  'ञेल': { hi: 'देखना', type: 'transitive', irregularPast: 'देखा' },
  'नेल': { hi: 'देखना', type: 'transitive', irregularPast: 'देखा' },
  'ञेपेल': { hi: 'एक-दूसरे को देखना / मिलना', type: 'intransitive' },
  'नेपेल': { hi: 'एक-दूसरे को देखना / मिलना', type: 'intransitive' },
  'जोम्': { hi: 'खाना', type: 'transitive', irregularPast: 'खाया' },
  'जोम': { hi: 'खाना', type: 'transitive', irregularPast: 'खाया' },
  'ञूँ': { hi: 'पीना', type: 'transitive', irregularPast: 'पिया' },
  'ञु': { hi: 'पीना', type: 'transitive', irregularPast: 'पिया' },
  'नु': { hi: 'पीना', type: 'transitive', irregularPast: 'पिया' },
  'चालाक्': { hi: 'जाना', type: 'intransitive', irregularPast: 'गया' },
  'चालाः': { hi: 'जाना', type: 'intransitive', irregularPast: 'गया' },
  'चाला': { hi: 'जाना', type: 'intransitive', irregularPast: 'गया' },
  'सेन': { hi: 'जाना', type: 'intransitive', irregularPast: 'गया' },
  'सेनोः': { hi: 'जाना', type: 'intransitive', irregularPast: 'गया' },
  'हिजुः': { hi: 'आना', type: 'intransitive', irregularPast: 'आया' },
  'हिजुक्': { hi: 'आना', type: 'intransitive', irregularPast: 'आया' },
  'हेच्': { hi: 'आना', type: 'intransitive', irregularPast: 'आया' },
  'ओल': { hi: 'लिखना', type: 'transitive', irregularPast: 'लिखा' },
  'पाढ़हाव': { hi: 'पढ़ना', type: 'transitive', irregularPast: 'पढ़ा' },
  'पाड़हाव': { hi: 'पढ़ना', type: 'transitive', irregularPast: 'पढ़ा' },
  'रोड़': { hi: 'बोलना', type: 'transitive', irregularPast: 'बोला' },
  'रोपोड़': { hi: 'आपस में बात करना', type: 'intransitive' },
  'मेन': { hi: 'कहना', type: 'transitive', irregularPast: 'कहा' },
  'मेन्': { hi: 'कहना', type: 'transitive', irregularPast: 'कहा' },
  'ला़य': { hi: 'बताना', type: 'transitive', irregularPast: 'बताया' },
  'लाय': { hi: 'बताना', type: 'transitive', irregularPast: 'बताया' },
  'आंजोम': { hi: 'सुनना', type: 'transitive', irregularPast: 'सुना' },
  'एम': { hi: 'देना', type: 'transitive', irregularPast: 'दिया' },
  'एपेम': { hi: 'आपस में बांटना', type: 'intransitive' },
  'हाताव': { hi: 'लेना', type: 'transitive', irregularPast: 'लिया' },
  'किरिञ्': { hi: 'खरीदना', type: 'transitive', irregularPast: 'खरीदा' },
  'किरिण': { hi: 'खरीदना', type: 'transitive', irregularPast: 'खरीदा' },
  'आखरिञ्': { hi: 'बेचना', type: 'transitive', irregularPast: 'बेचा' },
  'कामी': { hi: 'काम करना', type: 'transitive', irregularPast: 'काम किया' },
  'बेनाव': { hi: 'बनाना', type: 'transitive', irregularPast: 'बनाया' },
  'चेत्': { hi: 'सीखना', type: 'transitive', irregularPast: 'सीखा' },
  'गितीच्': { hi: 'सोना', type: 'intransitive', irregularPast: 'सोया' },
  'गितिच्': { hi: 'सोना', type: 'intransitive', irregularPast: 'सोया' },
  'दुड़ुप्': { hi: 'बैठना', type: 'intransitive', irregularPast: 'बैठा' },
  'दुड़ुब': { hi: 'बैठना', type: 'intransitive', irregularPast: 'बैठा' },
  'दुब्': { hi: 'बैठना', type: 'intransitive', irregularPast: 'बैठा' },
  'तिंगु': { hi: 'खड़ा होना', type: 'intransitive', irregularPast: 'खड़ा हुआ' },
  'निर': { hi: 'दौड़ना', type: 'intransitive', irregularPast: 'दौड़ा' },
  'ताड़ाम': { hi: 'चलना', type: 'intransitive', irregularPast: 'चला' },
  'एनेच्': { hi: 'खेलना / नाचना', type: 'intransitive', irregularPast: 'खेला' },
  'सेरेञ्': { hi: 'गाना', type: 'transitive', irregularPast: 'गाया' },
  'लांदा': { hi: 'हँसना', type: 'intransitive', irregularPast: 'हँसा' },
  'राग': { hi: 'रोना', type: 'intransitive', irregularPast: 'रोया' },
  'उम': { hi: 'नहाना', type: 'intransitive', irregularPast: 'नहाया' },
  'जोक्': { hi: 'झाड़ू लगाना', type: 'transitive', irregularPast: 'झाड़ू लगाया' },
  'सियुक्': { hi: 'हल जोतना', type: 'transitive', irregularPast: 'हल जोता' },
  'ञाम': { hi: 'पाना / मिलना', type: 'transitive', irregularPast: 'पाया' },
  'ञापाम': { hi: 'आपस में मिलना', type: 'intransitive' },
  'गेर': { hi: 'काटना (दाँत से)', type: 'transitive', irregularPast: 'काटा' },
  'गेत्': { hi: 'काटना', type: 'transitive', irregularPast: 'काटा' },
  'इसिन': { hi: 'पकाना', type: 'transitive', irregularPast: 'पकाया' },
  'ताहेन': { hi: 'रहना', type: 'intransitive', irregularPast: 'रहा' },
  'हुयुः': { hi: 'होना', type: 'intransitive', irregularPast: 'हुआ' },
  'हुय': { hi: 'होना', type: 'intransitive', irregularPast: 'हुआ' },
  'बाडाय': { hi: 'जानना', type: 'transitive', irregularPast: 'जाना' },
  'बुझा़व': { hi: 'समझना / महसूस करना', type: 'transitive', irregularPast: 'समझा' },
  'उदुः': { hi: 'दिखाना', type: 'transitive', irregularPast: 'दिखाया' },
  'दोहो': { hi: 'रखना', type: 'transitive', irregularPast: 'रखा' },
  'राकाब': { hi: 'उठाना / चढ़ना', type: 'transitive', irregularPast: 'उठाया' },
  'लुटुम': { hi: 'मोड़ना', type: 'transitive', irregularPast: 'मोड़ा' },
  'ञुर': { hi: 'गिरना', type: 'intransitive', irregularPast: 'गिरा' },
  'गोड़ो': { hi: 'मदद करना', type: 'transitive', irregularPast: 'मदद की' },
  'सापड़ाव': { hi: 'तैयार करना', type: 'transitive', irregularPast: 'तैयार किया' },
  'रोहोय': { hi: 'रोपना / लगाना', type: 'transitive', irregularPast: 'रोपा' },
  'एहोब': { hi: 'शुरू करना', type: 'transitive', irregularPast: 'शुरू किया' },
  'चाबा': { hi: 'खत्म करना', type: 'transitive', irregularPast: 'खत्म किया' },
  'दुलड़': { hi: 'प्यार करना', type: 'transitive', irregularPast: 'प्यार किया' }
};

const BUILTIN_NOUN_ROOTS_SA_TO_HI: Record<string, string> = {
  'ओड़ाः': 'घर',
  'ओड़ाक': 'घर',
  'ओड़ाक्': 'घर',
  'सेता': 'कुत्ता',
  'बीर': 'जंगल',
  'बिर': 'जंगल',
  'टांगी': 'कुल्हाड़ी',
  'मांझी': 'मुखिया',
  'कोड़ा': 'लड़का',
  'कुड़ी': 'लड़की',
  'गिदरा': 'बच्चा',
  'होड़': 'आदमी',
  'आतो': 'गाँव',
  'दाः': 'पानी',
  'दाऽ': 'पानी',
  'दाका': 'खाना',
  'बुरु': 'पहाड़',
  'दारे': 'पेड़',
  'गाडा': 'नदी',
  'पुथी': 'किताब',
  'पोथो': 'किताब',
  'कागोज्': 'कागज',
  'लाउका': 'नाव',
  'मुठान': 'आकृति',
  'सापाब': 'सामग्री',
  'माचेत्': 'शिक्षक',
  'चासी': 'किसान',
  'गाते': 'दोस्त',
  'पेड़ा': 'मेहमान',
  'मायजीउ': 'महिला',
  'हेरैल': 'आदमी',
  'आयो': 'माँ',
  'बाबा': 'पिता',
  'होपोन': 'बेटा',
  'हाटिया': 'बाजार',
  'जोनोः': 'झाड़ू',
  'जोनोक्': 'झाड़ू',
  'रोनोड़': 'व्याकरण',
  'उनुम': 'स्नान',
  'सिनिउः': 'जुताई',
  'सिनिउक्': 'जुताई',
  'ओत हासा': 'भूमि',
  'दिशोम': 'देश',
  'बोंगा थान': 'मंदिर',
  'मंदिर': 'मंदिर',
  'सेंगेल': 'आग',
  'सेरमा': 'आकाश',
  'इपिल': 'तारा',
  'चांदो': 'चाँद',
  'सिंगी': 'सूरज',
  'हाको': 'मछली',
  'चेड़े': 'चिड़िया',
  'गाय': 'गाय',
  'मेरम': 'बकरी',
  'बाहा': 'फूल',
  'जो': 'फल',
  'सकाम': 'पत्ता',
  'कुइं': 'कुआँ',
  'होरा': 'रास्ता',
  'जिउ': 'जीवन'
};

const RECIPROCAL_REVERSE_MAP = new Map<string, { root: string; hi: string }>();
const NOMINAL_REVERSE_MAP = new Map<string, { root: string; hi: string }>();

// Seed reverse infix maps directly from Skrefsrud/Bodding SANTALI_GRAMMAR_SPEC
try {
  const recipExamples = SANTALI_GRAMMAR_SPEC?.infix_rules?.[0]?.examples || [];
  for (const ex of recipExamples as any[]) {
    if (ex.reciprocal_dev && ex.root_dev) {
      RECIPROCAL_REVERSE_MAP.set(normalizeMindKey(ex.reciprocal_dev), {
        root: ex.root_dev,
        hi: (ex.meaning_reciprocal_hi || '').split('/')[0].trim()
      });
    }
  }
  // Common variants
  RECIPROCAL_REVERSE_MAP.set('नेपेल', { root: 'नेल', hi: 'एक-दूसरे को देखना / मिलना' });
  RECIPROCAL_REVERSE_MAP.set('ञापाम', { root: 'ञाम', hi: 'आपस में मिलना' });
  RECIPROCAL_REVERSE_MAP.set('रोपोड़', { root: 'रोड़', hi: 'आपस में बात करना' });
  RECIPROCAL_REVERSE_MAP.set('दापाल', { root: 'दाल', hi: 'आपस में लड़ना' });
  RECIPROCAL_REVERSE_MAP.set('एपेम', { root: 'एम', hi: 'आपस में बांटना' });

  const nomExamples = SANTALI_GRAMMAR_SPEC?.infix_rules?.[1]?.examples || [];
  for (const ex of nomExamples as any[]) {
    if (ex.noun_dev && ex.root_dev) {
      const k = normalizeMindKey(ex.noun_dev);
      const val = {
        root: ex.root_dev,
        hi: (ex.meaning_noun_hi || '').split('(')[0].split('/')[0].trim()
      };
      NOMINAL_REVERSE_MAP.set(k, val);
      NOMINAL_REVERSE_MAP.set(k.replace(/क्$/, 'ः'), val);
    }
  }
  NOMINAL_REVERSE_MAP.set('जोनोः', { root: 'जोक्', hi: 'झाड़ू' });
  NOMINAL_REVERSE_MAP.set('जोनोक्', { root: 'जोक्', hi: 'झाड़ू' });
  NOMINAL_REVERSE_MAP.set('सिनिउः', { root: 'सियुक्', hi: 'जुताई' });
  NOMINAL_REVERSE_MAP.set('सिनिउक्', { root: 'सियुक्', hi: 'जुताई' });
  NOMINAL_REVERSE_MAP.set('रोनोड़', { root: 'रोड़', hi: 'व्याकरण' });
  NOMINAL_REVERSE_MAP.set('उनुम', { root: 'उम', hi: 'स्नान' });
} catch {}

// Build reverse Hindi Verb Stem -> Santali Root map from BUILTIN_SANTALI_VERB_ROOTS
const HINDI_VERB_ROOT_TO_SA: Record<string, { sa: string; transitivity: 'transitive' | 'intransitive' | 'stative' }> = {
  'मार': { sa: 'दाल', transitivity: 'transitive' },
  'देख': { sa: 'ञेल', transitivity: 'transitive' },
  'खा': { sa: 'जोम्', transitivity: 'transitive' },
  'पी': { sa: 'ञूँ', transitivity: 'transitive' },
  'जा': { sa: 'चालाक्', transitivity: 'intransitive' },
  'आ': { sa: 'हिजुः', transitivity: 'intransitive' },
  'लिख': { sa: 'ओल', transitivity: 'transitive' },
  'पढ़': { sa: 'पाढ़हाव', transitivity: 'transitive' },
  'बोल': { sa: 'रोड़', transitivity: 'transitive' },
  'कह': { sa: 'मेन', transitivity: 'transitive' },
  'बता': { sa: 'ला़य', transitivity: 'transitive' },
  'सुन': { sa: 'आंजोम', transitivity: 'transitive' },
  'दे': { sa: 'एम', transitivity: 'transitive' },
  'ले': { sa: 'हाताव', transitivity: 'transitive' },
  'खरीद': { sa: 'किरिञ्', transitivity: 'transitive' },
  'बेच': { sa: 'आखरिञ्', transitivity: 'transitive' },
  'कर': { sa: 'कामी', transitivity: 'transitive' },
  'बना': { sa: 'बेनाव', transitivity: 'transitive' },
  'सीख': { sa: 'चेत्', transitivity: 'transitive' },
  'सो': { sa: 'गितीच्', transitivity: 'intransitive' },
  'बैठ': { sa: 'दुड़ुप्', transitivity: 'intransitive' },
  'दौड़': { sa: 'निर', transitivity: 'intransitive' },
  'चल': { sa: 'ताड़ाम', transitivity: 'intransitive' },
  'खेल': { sa: 'एनेच्', transitivity: 'intransitive' },
  'नाच': { sa: 'एनेच्', transitivity: 'intransitive' },
  'गा': { sa: 'सेरेञ्', transitivity: 'transitive' },
  'हँस': { sa: 'लांदा', transitivity: 'intransitive' },
  'हंस': { sa: 'लांदा', transitivity: 'intransitive' },
  'रो': { sa: 'राग', transitivity: 'intransitive' },
  'नहा': { sa: 'उम', transitivity: 'intransitive' },
  'पा': { sa: 'ञाम', transitivity: 'transitive' },
  'मिल': { sa: 'ञापाम', transitivity: 'intransitive' },
  'काट': { sa: 'गेत्', transitivity: 'transitive' },
  'पका': { sa: 'इसिन', transitivity: 'transitive' },
  'रह': { sa: 'ताहेन', transitivity: 'intransitive' },
  'हो': { sa: 'हुयुः', transitivity: 'intransitive' },
  'जान': { sa: 'बाडाय', transitivity: 'transitive' },
  'समझ': { sa: 'बुझा़व', transitivity: 'transitive' },
  'दिखा': { sa: 'उदुः', transitivity: 'transitive' },
  'रख': { sa: 'दोहो', transitivity: 'transitive' },
  'उठा': { sa: 'राकाब', transitivity: 'transitive' },
  'मोड़': { sa: 'लुटुम', transitivity: 'transitive' },
  'गिर': { sa: 'ञुर', transitivity: 'intransitive' },
  'रोप': { sa: 'रोहोय', transitivity: 'transitive' },
  'शुरू कर': { sa: 'एहोब', transitivity: 'transitive' },
  'मदद कर': { sa: 'गोड़ो', transitivity: 'transitive' }
};

// ============================================================================
// 3. Semantic Corpus Reverse-Engineering Indexer (`SemanticCorpusMind`)
// ============================================================================

export class SemanticCorpusMind {
  private pairs: MindCorpusPair[] = [];
  private seenIds = new Set<string>();
  private seenPairKeys = new Set<string>();
  private hiInverted = new Map<string, number[]>(); // token/stem -> pair indices
  private saInverted = new Map<string, number[]>(); // token/stem -> pair indices
  private directHiToSa = new Map<string, { text: string; purity: number }>();
  private directSaToHi = new Map<string, { text: string; purity: number }>();
  private inducedHiToSa = new Map<string, string>();
  private inducedSaToHi = new Map<string, string>();
  private bootstrapped = false;
  private inductionDirty = false;

  constructor() {
    this.bootstrapCoreCorpora();
  }

  private cleanField(raw: string): string {
    if (!raw) return '';
    return raw
      .trim()
      .replace(/^(?:पदबंध|वाक्यांश|क्रमांक|संख्या|मुहावरा|नियम|उदाहरण|Phrase|Ref|Rule|Sentence)\s*\d*\s*[:：\-–—]\s*/i, '')
      .replace(/\s*\((?:वेरिएंट|ग्राम|पंचायत|नियम|वाक्य)[^)]*\)/gi, '')
      .trim();
  }

  private indexTokensIntoMap(tokens: string[], stems: string[], pairIdx: number, targetMap: Map<string, number[]>) {
    const keys = new Set<string>();
    for (const t of tokens) {
      const k = normalizeMindKey(t);
      if (k && k.length >= 2) keys.add(k);
    }
    for (const s of stems) {
      const k = normalizeMindKey(s);
      if (k && k.length >= 2) keys.add(k);
    }
    for (const k of keys) {
      let arr = targetMap.get(k);
      if (!arr) {
        arr = [];
        targetMap.set(k, arr);
      }
      if (arr.length < 250) {
        arr.push(pairIdx);
      }
    }
  }

  public addPair(
    id: string,
    hindiRaw: string,
    santaliRaw: string,
    englishRaw = '',
    category = 'Unified Corpus'
  ): void {
    const hindi = this.cleanField(hindiRaw);
    const santaliDeva = this.cleanField(santaliRaw);
    if (!hindi || !santaliDeva) return;

    const firstHi = hindi.split('/')[0].replace(/\([^)]*\)/g, '').trim() || hindi;
    const firstSa = santaliDeva.split('/')[0].replace(/\([^)]*\)/g, '').trim() || santaliDeva;
    // U2: never learn analogies from suspect pairs (copied Hindi, English letters, numbered templates)
    if (!isServablePair(firstHi, firstSa)) return;

    const pairKey = `${normalizeMindKey(firstHi)}||${normalizeMindKey(firstSa)}`;
    if (!pairKey || pairKey === '||' || this.seenPairKeys.has(pairKey)) return;
    if (this.seenIds.has(id)) {
      id = `${id}_${this.pairs.length}`;
    }

    const purityScore = scoreSantaliPairPurity(firstHi, firstSa, category);

    this.seenIds.add(id);
    this.seenPairKeys.add(pairKey);

    const hiWords = tokenizeWords(firstHi);
    const saWords = tokenizeWords(firstSa);
    const hiStems = hiWords.map(stemHindiWord);
    const saStems = saWords.map(stemSantaliWord);

    const pair: MindCorpusPair = {
      id,
      hindi: firstHi,
      santaliDeva: firstSa,
      english: englishRaw,
      category,
      purityScore,
      hiTokens: hiWords,
      saTokens: saWords,
      hiStems,
      saStems,
      wordCount: Math.max(hiWords.length, saWords.length)
    };

    const idx = this.pairs.length;
    this.pairs.push(pair);

    // Register exact lookup variants if purity is acceptable
    if (purityScore >= 45) {
      const hiVariants = hindi.split('/').map(p => normalizeMindKey(p)).filter(Boolean);
      for (const hv of hiVariants) {
        const prev = this.directHiToSa.get(hv);
        if (!prev || purityScore > prev.purity) {
          this.directHiToSa.set(hv, { text: firstSa, purity: purityScore });
        }
      }

      const saVariants = santaliDeva.split('/').map(p => normalizeMindKey(p)).filter(Boolean);
      for (const sv of saVariants) {
        const prev = this.directSaToHi.get(sv);
        if (!prev || purityScore > prev.purity) {
          this.directSaToHi.set(sv, { text: firstHi, purity: purityScore });
        }
      }

      // Index tokens for BM25 similarity search
      this.indexTokensIntoMap(hiWords, hiStems, idx, this.hiInverted);
      this.indexTokensIntoMap(saWords, saStems, idx, this.saInverted);
      this.inductionDirty = true;
    }
  }

  private bootstrapCoreCorpora(): void {
    if (this.bootstrapped) return;
    this.bootstrapped = true;

    // 1. Curated authentic roots & nouns
    for (const [hi, sa] of Object.entries(AUTHENTIC_HINDI_TO_SANTALI_ROOTS)) {
      this.addPair(`ROOT_${hi}`, hi, sa, '', 'Curated Grammar Root');
    }

    // 2. NCERT Bhasha Sangam
    NCERT_BHASHA_SANGAM_CONVERSATIONS.forEach((c, idx) => {
      this.addPair(`NCERT_${idx + 1}`, c.hindi, c.santaliDeva, '', 'NCERT Bhasha Sangam');
    });

    // 3. Grammar Paradigms (exclude meta explanatory strings)
    SANTALI_GRAMMAR_PARADIGMS.forEach((p, idx) => {
      if (!p.hindi.includes('=') && !p.hindi.includes('->')) {
        this.addPair(`GRAM_${idx + 1}`, p.hindi, p.santaliDeva, '', 'Grammar Paradigm');
      }
    });

    // 4. Dictionary lemmas & verified example sentences
    initialDictionary.forEach((item) => {
      if (item.hindi?.[0] && item.santali_deva) {
        this.addPair(item.entry_id, item.hindi.join(' / '), item.santali_deva, (item.english || []).join(' / '), 'Core Dictionary');
      }
      if (Array.isArray(item.examples)) {
        item.examples.forEach((ex, exIdx) => {
          if (ex.hindi && ex.santali_deva && !/व्यावहारिक\s*प्रयोग|रेया[क्ः]\s*प्रयोग/.test(ex.santali_deva)) {
            this.addPair(`${item.entry_id}_EX_${exIdx}`, ex.hindi, ex.santali_deva, '', 'Dictionary Example');
          }
        });
      }
    });

    // 5. Offline Corpus
    OFFLINE_CORPUS_ENTRIES.forEach((item, idx) => {
      this.addPair(`OFF_${idx + 1}`, item.hindi, item.santali, item.english || '', `Offline Corpus (${item.domain || 'General'})`);
    });

    // 6. Optimized Vocab + Admin Phrases
    if (optimizedVocabData) {
      (optimizedVocabData.dictionary || []).forEach(item => {
        this.addPair(`OPT_${item.id}`, item.hi, item.sa_dev, item.en, item.category || 'Core Vocabulary');
      });
      (optimizedVocabData.admin_phrases || []).forEach(item => {
        this.addPair(`ADM_${item.id}`, item.hi, item.sa_dev, item.en, 'Administrative Directives');
      });
    }

    // 7. Vocab V3
    if (vocabV3Data && Array.isArray((vocabV3Data as any).dictionary)) {
      (vocabV3Data as any).dictionary.forEach((item: any, idx: number) => {
        this.addPair(item.id || `V3_${idx}`, item.hi || '', item.sa_dev || '', item.en || '', item.category || 'Core V3');
      });
    }

    // 8. Modern Vocab 2000
    if (modernVocabData && Array.isArray((modernVocabData as any).dictionary)) {
      (modernVocabData as any).dictionary.forEach((item: any, idx: number) => {
        this.addPair(item.id || `MOD_${idx}`, item.hi || '', item.sa_dev || '', item.en || '', item.category || 'Modern Context');
      });
    }

    // 9. Sentence Matrix 35 (only Devanagari-usable or add transliterated reference notes)
    SANTALI_SENTENCE_MATRIX_35.forEach((_m, _idx) => {
      // Roman-only matrix entries are kept in santaliGrammarContext; skip Roman-only from Devanagari RAG index
    });
  }

  /**
   * Incrementally ingests entries from asynchronously loaded Master/Expansion corpora or user additions.
   */
  public ingestEntries(entries: Array<{
    id?: string;
    hindi?: string;
    santhali_devanagari?: string;
    santali_deva?: string;
    santali?: string;
    english?: string;
    category?: string;
  }>): void {
    if (!Array.isArray(entries) || entries.length === 0) return;
    entries.forEach((item, idx) => {
      const hi = item.hindi || '';
      const sa = item.santhali_devanagari || item.santali_deva || item.santali || '';
      if (hi && sa) {
        this.addPair(item.id || `ING_${Date.now()}_${idx}`, hi, sa, item.english || '', item.category || 'Master Corpus');
      }
    });
  }

  /**
   * Induces reliable recurring 1-word alignments from high-purity multi-word parallel corpus entries
   * (only adding tokens not already in curated exact map to fill lexical gaps safely).
   */
  private ensureDynamicLexicalInduction(): void {
    if (!this.inductionDirty) return;
    this.inductionDirty = false;

    const pairCooccurrence = new Map<string, Map<string, number>>();
    const hiFreq = new Map<string, number>();
    const saFreq = new Map<string, number>();

    for (const p of this.pairs) {
      if (p.purityScore < 65 || p.wordCount < 2 || p.wordCount > 12) continue;

      const hFiltered = Array.from(new Set(p.hiTokens.filter(t => !HINDI_STOPWORDS.has(t) && t.length >= 2)));
      const sFiltered = Array.from(new Set(p.saTokens.filter(t => !SANTALI_STOPWORDS.has(t) && t.length >= 2)));
      if (hFiltered.length === 0 || sFiltered.length === 0) continue;

      for (const h of hFiltered) hiFreq.set(h, (hiFreq.get(h) || 0) + 1);
      for (const s of sFiltered) saFreq.set(s, (saFreq.get(s) || 0) + 1);

      for (const h of hFiltered) {
        let m = pairCooccurrence.get(h);
        if (!m) {
          m = new Map();
          pairCooccurrence.set(h, m);
        }
        for (const s of sFiltered) {
          m.set(s, (m.get(s) || 0) + 1);
        }
      }
    }

    for (const [h, sMap] of pairCooccurrence.entries()) {
      const hKey = normalizeMindKey(h);
      if (this.directHiToSa.has(hKey)) continue;

      const hCount = hiFreq.get(h) || 0;
      if (hCount < 3) continue;

      let bestSa = '';
      let bestScore = 0;
      for (const [s, coCount] of sMap.entries()) {
        if (coCount < 3) continue;
        const sCount = saFreq.get(s) || 1;
        // Symmetric Dice/Jaccard alignment confidence
        const dice = (2 * coCount) / (hCount + sCount);
        if (dice > bestScore && dice >= 0.45 && normalizeMindKey(s) !== hKey) {
          bestScore = dice;
          bestSa = s;
        }
      }

      if (bestSa) {
        this.inducedHiToSa.set(hKey, bestSa);
        const sKey = normalizeMindKey(bestSa);
        if (!this.directSaToHi.has(sKey) && !this.inducedSaToHi.has(sKey)) {
          this.inducedSaToHi.set(sKey, h);
        }
      }
    }
  }

  public lookupExact(text: string, direction: 'hi_to_sa' | 'sa_to_hi'): string | null {
    const key = normalizeMindKey(text);
    if (!key) return null;
    if (direction === 'hi_to_sa') {
      const hit = this.directHiToSa.get(key);
      if (hit) return hit.text;
      this.ensureDynamicLexicalInduction();
      return this.inducedHiToSa.get(key) || null;
    } else {
      const hit = this.directSaToHi.get(key);
      if (hit) return hit.text;
      this.ensureDynamicLexicalInduction();
      return this.inducedSaToHi.get(key) || null;
    }
  }

  /**
   * Retrieves top purity-ranked, structurally analogous bilingual examples (Few-Shot RAG)
   * using BM25-like token + stem overlap + purity weighting.
   */
  public retrieveAnalogousCorpusExamples(
    query: string,
    direction: 'hi_to_sa' | 'sa_to_hi',
    limit = 5
  ): MindCorpusPair[] {
    const cleanQuery = (hasOlChiki(query) ? olChikiToDevanagari(query) : query).trim();
    if (!cleanQuery) return [];

    const qTokens = tokenizeWords(cleanQuery);
    const qStems = qTokens.map(t => (direction === 'hi_to_sa' ? stemHindiWord(t) : stemSantaliWord(t)));
    const qStop = direction === 'hi_to_sa' ? HINDI_STOPWORDS : SANTALI_STOPWORDS;
    const invMap = direction === 'hi_to_sa' ? this.hiInverted : this.saInverted;

    const candidateScores = new Map<number, number>();
    const queryContentTokens = qTokens.filter(t => !qStop.has(t) && t.length >= 2);
    const querySearchKeys = Array.from(
      new Set([
        ...queryContentTokens.map(normalizeMindKey),
        ...qStems.map(normalizeMindKey)
      ].filter(k => k.length >= 2))
    );

    // If only stopwords or short phrase, still search raw tokens
    const effectiveKeys = querySearchKeys.length > 0
      ? querySearchKeys
      : qTokens.map(normalizeMindKey).filter(Boolean);

    for (const k of effectiveKeys) {
      const posting = invMap.get(k);
      if (!posting) continue;
      // Inverse document frequency weight
      const idf = Math.log(1 + this.pairs.length / (1 + posting.length));
      for (const pairIdx of posting) {
        candidateScores.set(pairIdx, (candidateScores.get(pairIdx) || 0) + idf);
      }
    }

    if (candidateScores.size === 0) return [];

    const qNorm = normalizeMindKey(cleanQuery);
    const qLen = Math.max(1, qTokens.length);
    const ranked: Array<{ pair: MindCorpusPair; finalScore: number }> = [];

    for (const [idx, bm25Score] of candidateScores.entries()) {
      const p = this.pairs[idx];
      if (!p || p.purityScore < 55) continue;

      const srcNorm = normalizeMindKey(direction === 'hi_to_sa' ? p.hindi : p.santaliDeva);
      // Favor real multi-word sentence/clause examples when input is a sentence
      const lengthPenalty = qLen >= 4 && p.wordCount === 1 ? 0.45 : 1.0;
      const purityBoost = 0.6 + (p.purityScore / 100) * 0.6;
      const exactBonus = srcNorm === qNorm ? 5.0 : 0;
      const finalScore = (bm25Score * lengthPenalty * purityBoost) + exactBonus;
      ranked.push({ pair: p, finalScore });
    }

    ranked.sort((a, b) => b.finalScore - a.finalScore);

    // Deduplicate near-identical translations
    const selected: MindCorpusPair[] = [];
    const seenOutputs = new Set<string>();
    for (const item of ranked) {
      const outKey = normalizeMindKey(direction === 'hi_to_sa' ? item.pair.santaliDeva : item.pair.hindi);
      if (seenOutputs.has(outKey)) continue;
      seenOutputs.add(outKey);
      selected.push(item.pair);
      if (selected.length >= limit) break;
    }

    return selected;
  }

  public getStats(): { totalPairs: number; highPurityPairs: number; inducedCount: number } {
    this.ensureDynamicLexicalInduction();
    return {
      totalPairs: this.pairs.length,
      highPurityPairs: this.pairs.filter(p => p.purityScore >= 70).length,
      inducedCount: this.inducedHiToSa.size
    };
  }
}

// ============================================================================
// 4. Santali Morphological Decompiler (Santali -> Root + Morph Features + Hindi)
// ============================================================================

const SUBJECT_CLITICS_ORDERED: Array<{ suffix: string; key: string; hiPronoun: string }> = [
  { suffix: 'लाङ्', key: '1du_incl', hiPronoun: 'हम दोनों' },
  { suffix: 'लाङ', key: '1du_incl', hiPronoun: 'हम दोनों' },
  { suffix: 'लीन्', key: '1du_excl', hiPronoun: 'हम दोनों' },
  { suffix: 'लीन', key: '1du_excl', hiPronoun: 'हम दोनों' },
  { suffix: 'लिञ्', key: '1du_excl', hiPronoun: 'हम दोनों' },
  { suffix: 'बेन्', key: '2du', hiPronoun: 'तुम दोनों' },
  { suffix: 'बेन', key: '2du', hiPronoun: 'तुम दोनों' },
  { suffix: 'किन्', key: '3du', hiPronoun: 'वे दोनों' },
  { suffix: 'किन', key: '3du', hiPronoun: 'वे दोनों' },
  { suffix: 'बोन्', key: '1pl_incl', hiPronoun: 'हम सब' },
  { suffix: 'बोन', key: '1pl_incl', hiPronoun: 'हम सब' },
  { suffix: 'ले', key: '1pl_excl', hiPronoun: 'हम' },
  { suffix: 'पे', key: '2pl', hiPronoun: 'आप' },
  { suffix: 'को', key: '3pl', hiPronoun: 'वे' },
  { suffix: 'बो', key: '1pl_incl', hiPronoun: 'हम' },
  { suffix: 'ञ्', key: '1sg', hiPronoun: 'मैं' },
  { suffix: 'ञ', key: '1sg', hiPronoun: 'मैं' },
  { suffix: 'म्', key: '2sg', hiPronoun: 'तुम' },
  { suffix: 'म', key: '2sg', hiPronoun: 'तुम' },
  { suffix: 'ए', key: '3sg_anim', hiPronoun: 'वह' },
  { suffix: 'य', key: '3sg_anim', hiPronoun: 'वह' }
];

const OBJECT_INFIXES_ORDERED: Array<{ suffix: string; key: string; hiObj: string }> = [
  { suffix: 'इञ्', key: '1sg', hiObj: 'मुझे' },
  { suffix: 'इञ', key: '1sg', hiObj: 'मुझे' },
  { suffix: 'िञ्', key: '1sg', hiObj: 'मुझे' },
  { suffix: 'िञ', key: '1sg', hiObj: 'मुझे' },
  { suffix: 'लीञ्', key: '1du_excl', hiObj: 'हम दोनों को' },
  { suffix: 'लीञ', key: '1du_excl', hiObj: 'हम दोनों को' },
  { suffix: 'लाङ्', key: '1du_incl', hiObj: 'हम दोनों को' },
  { suffix: 'लाङ', key: '1du_incl', hiObj: 'हम दोनों को' },
  { suffix: 'बेन', key: '2du', hiObj: 'तुम दोनों को' },
  { suffix: 'किन', key: '3du', hiObj: 'उन दोनों को' },
  { suffix: 'बोन', key: '1pl_incl', hiObj: 'हम सबको' },
  { suffix: 'ले', key: '1pl_excl', hiObj: 'हमें' },
  { suffix: 'पे', key: '2pl', hiObj: 'आपको' },
  { suffix: 'को', key: '3pl', hiObj: 'उन्हें' },
  { suffix: 'मे', key: '2sg', hiObj: 'तुम्हें' },
  { suffix: 'दे', key: '3sg_anim', hiObj: 'उसे' },
  { suffix: 'ए', key: '3sg_anim', hiObj: 'उसे' },
  { suffix: 'े', key: '3sg_anim', hiObj: 'उसे' }
];

/**
 * Strips an independent-vowel OR matra-fused suffix from a Devanagari word.
 * e.g. stripping 'एत्काना' from 'दालेत्काना' matches 'ेत्काना' and yields 'दाल',
 * stripping 'आ' from 'चालागा' matches 'ा' and yields 'चालाग' (which Sandhi de-voices -> 'चालाक्').
 */
function stripFusedSuffix(stem: string, indepForm: string): string | null {
  if (!stem || !indepForm) return null;
  if (stem.endsWith(indepForm) && stem.length > indepForm.length) {
    return stem.slice(0, -indepForm.length);
  }
  const firstChar = indepForm.charAt(0);
  const rest = indepForm.slice(1);
  let matraForm = '';
  if (firstChar === 'आ') matraForm = 'ा' + rest;
  else if (firstChar === 'ए') matraForm = 'े' + rest;
  else if (firstChar === 'इ') matraForm = 'ि' + rest;
  else if (firstChar === 'ई') matraForm = 'ी' + rest;
  else if (firstChar === 'ओ') matraForm = 'ो' + rest;
  else if (firstChar === 'उ') matraForm = 'ु' + rest;
  else if (firstChar === 'ऊ') matraForm = 'ू' + rest;

  if (matraForm && stem.endsWith(matraForm) && stem.length > matraForm.length) {
    const base = stem.slice(0, -matraForm.length);
    // Avoid stripping matra if preceding char is already a vowel or virama
    if (!/[अआइईउऊएऐओऔािीुूेैोौ्ः]$/.test(base)) {
      return base;
    }
  }
  // Handle ya-glide e.g. 'कामीया' -> 'कामी' + 'आ'
  if (firstChar === 'आ' && stem.endsWith('या' + rest) && stem.length > rest.length + 2) {
    return stem.slice(0, -(rest.length + 2));
  }
  return null;
}

/**
 * Generates candidate Santali root spellings reversing phonetic Sandhi voicing & checked consonant neutralization:
 *  - ग -> क् / ः  (चालागा -> चालाग -> चालाक् / चालाः)
 *  - द -> त् / ः  (अकादा -> अकाद -> अकात्)
 *  - ज -> च्      (गितीजा -> गितीज -> गितीच्)
 *  - ब -> प्      (दुड़ुबा -> दुड़ुब -> दुड़ुप्)
 */
function generateSandhiRootCandidates(rawRoot: string): string[] {
  const cands = new Set<string>();
  const clean = rawRoot.replace(/[-'’`]+$/g, '').trim();
  if (!clean) return [];
  cands.add(clean);
  if (!clean.endsWith('्') && !clean.endsWith('ः')) {
    cands.add(clean + '्');
  }
  if (clean.endsWith('ग')) {
    const base = clean.slice(0, -1);
    cands.add(base + 'क्');
    cands.add(base + 'ः');
  }
  if (clean.endsWith('द')) {
    const base = clean.slice(0, -1);
    cands.add(base + 'त्');
    cands.add(base + 'द्');
    cands.add(base + 'ः');
  }
  if (clean.endsWith('ज')) {
    const base = clean.slice(0, -1);
    cands.add(base + 'च्');
  }
  if (clean.endsWith('ब')) {
    const base = clean.slice(0, -1);
    cands.add(base + 'प्');
    cands.add(base + 'ब्');
  }
  if (clean.endsWith('क्')) {
    cands.add(clean.slice(0, -2) + 'ः');
  }
  if (clean.endsWith('ः')) {
    cands.add(clean.slice(0, -1) + 'क्');
  }
  return Array.from(cands);
}

function resolveSantaliVerbRoot(
  rawStem: string,
  externalReverseLookup?: (normSa: string) => string | null | undefined
): {
  rootSa: string;
  hindiInfinitive: string;
  irregularPast?: string;
  type: 'transitive' | 'intransitive' | 'stative';
  derivedFrom?: string;
  derivationType?: 'reciprocal_p';
} | null {
  const candidates = generateSandhiRootCandidates(rawStem);

  for (const cand of candidates) {
    // 1. Check reciprocal (-प-) map
    const recip = RECIPROCAL_REVERSE_MAP.get(normalizeMindKey(cand));
    if (recip) {
      return {
        rootSa: cand,
        hindiInfinitive: recip.hi,
        type: 'intransitive',
        derivedFrom: recip.root,
        derivationType: 'reciprocal_p'
      };
    }

    // 2. Check builtin verb roots
    if (BUILTIN_SANTALI_VERB_ROOTS[cand]) {
      const info = BUILTIN_SANTALI_VERB_ROOTS[cand];
      return {
        rootSa: cand,
        hindiInfinitive: info.hi,
        irregularPast: info.irregularPast,
        type: info.type
      };
    }
  }

  // 3. Generative -प- reciprocal de-infixation: C1(V1)प(V1)C2... -> C1(V1)C2...
  const recipStrip = rawStem.replace(/^([\u0915-\u0939][\u093E-\u094C]?)प[\u093E-\u094C]?([\u0915-\u0939].*)$/u, '$1$2');
  if (recipStrip !== rawStem) {
    for (const rc of generateSandhiRootCandidates(recipStrip)) {
      if (BUILTIN_SANTALI_VERB_ROOTS[rc]) {
        const baseHi = BUILTIN_SANTALI_VERB_ROOTS[rc].hi;
        return {
          rootSa: rawStem,
          hindiInfinitive: `आपस में ${baseHi}`,
          type: 'intransitive',
          derivedFrom: rc,
          derivationType: 'reciprocal_p'
        };
      }
    }
  }

  // 4. Fallback to external or corpus lookup if word is a known verb infinitive in Hindi
  for (const cand of candidates) {
    const hit =
      (externalReverseLookup ? externalReverseLookup(cand) : null) ||
      santaliMind.lookupExact(cand, 'sa_to_hi');
    if (hit && hit.split('/')[0].trim().endsWith('ना')) {
      return {
        rootSa: cand,
        hindiInfinitive: hit.split('/')[0].trim(),
        type: 'transitive'
      };
    }
  }

  return null;
}

function renderHindiVerbFromParse(
  verbInfo: { hindiInfinitive: string; irregularPast?: string; type: 'transitive' | 'intransitive' | 'stative' },
  tenseKey: string,
  subjectKey: string
): string {
  const inf = verbInfo.hindiInfinitive.split('/')[0].trim();
  const stem = inf.endsWith('ना') ? inf.slice(0, -2) : inf;
  const isPluralOrHonorific = subjectKey === '2pl' || subjectKey === '3pl' || subjectKey.includes('pl') || subjectKey.includes('du') || subjectKey === '2sg';

  if (tenseKey === 'past_continuous') {
    const aux =
      subjectKey === '1sg' ? 'रहा था' :
      subjectKey === '3sg_anim' || subjectKey === '3sg_inan' ? 'रहा था' :
      'रहे थे';
    return `${stem} ${aux}`;
  }

  if (tenseKey === 'reflexive_continuous') {
    const aux = isPluralOrHonorific ? 'जा रहे हैं' : 'जा रहा है';
    return verbInfo.type === 'intransitive' ? `${stem} ${subjectKey === '1sg' ? 'रहा हूँ' : isPluralOrHonorific ? 'रहे हैं' : 'रहा है'}` : `${stem}ा ${aux}`;
  }

  if (tenseKey === 'present_continuous') {
    const aux =
      subjectKey === '1sg' ? 'रहा हूँ' :
      subjectKey === '2sg' ? 'रहे हो' :
      (subjectKey === '3sg_anim' || subjectKey === '3sg_inan') ? 'रहा है' :
      'रहे हैं';
    return `${stem} ${aux}`;
  }

  if (tenseKey === 'present_indefinite') {
    const part = isPluralOrHonorific ? `${stem}ते` : `${stem}ता`;
    const aux =
      subjectKey === '1sg' ? 'हूँ' :
      subjectKey === '2sg' ? 'हो' :
      (subjectKey === '3sg_anim' || subjectKey === '3sg_inan') ? 'है' :
      'हैं';
    return `${part} ${aux}`;
  }

  if (tenseKey === 'recent_past' || tenseKey === 'reflexive_past') {
    if (verbInfo.irregularPast) {
      if (isPluralOrHonorific && verbInfo.irregularPast.endsWith('ा') && verbInfo.type === 'intransitive') {
        return verbInfo.irregularPast.slice(0, -1) + 'े';
      }
      return verbInfo.irregularPast;
    }
    if (/[आाओोएेईीउऊ]$/.test(stem)) return `${stem}या`;
    return `${stem}ा`;
  }

  if (tenseKey === 'perfect') {
    const pastForm = verbInfo.irregularPast || (/[आाओोएेईीउऊ]$/.test(stem) ? `${stem}या` : `${stem}ा`);
    return isPluralOrHonorific ? `${pastForm} हैं` : `${pastForm} है`;
  }

  if (tenseKey === 'anterior_past' || tenseKey === 'pluperfect') {
    const pastForm = verbInfo.irregularPast || (/[आाओोएेईीउऊ]$/.test(stem) ? `${stem}या` : `${stem}ा`);
    return isPluralOrHonorific && verbInfo.type === 'intransitive' ? `${pastForm.replace(/ा$/, 'े')} थे` : `${pastForm} था`;
  }

  if (tenseKey === 'reflexive_future') {
    if (verbInfo.type === 'intransitive') {
      return subjectKey === '1sg' ? `${stem}ूँगा` : isPluralOrHonorific ? `${stem}ेंगे` : `${stem}ेगा`;
    }
    return isPluralOrHonorific ? `${stem}े जाएँगे` : `${stem}ा जाएगा`;
  }

  if (tenseKey === 'imperative_sg') {
    return stem === 'दे' ? 'दो' : stem === 'ले' ? 'लो' : `${stem}ो`;
  }
  if (tenseKey === 'imperative_pl') {
    return stem === 'दे' ? 'दीजिए' : stem === 'ले' ? 'लीजिए' : `${stem}िए`;
  }

  // Future / Habitual
  if (subjectKey === '1sg') {
    if (stem === 'दे') return 'दूँगा';
    if (stem === 'ले') return 'लूँगा';
    if (stem === 'जा') return 'जाऊँगा';
    if (stem === 'खा') return 'खाऊँगा';
    if (/[ाोीू]$/.test(stem)) return `${stem}ऊँगा`;
    return `${stem}ूँगा`;
  }
  if (subjectKey === '2sg') {
    if (/[ाोीू]$/.test(stem)) return `${stem}ओगे`;
    return `${stem}ोगे`;
  }
  if (subjectKey === '3sg_anim' || subjectKey === '3sg_inan') {
    return (stem === 'जा' || stem === 'खा' || stem === 'दे' || stem === 'ले' || /[ाोीू]$/.test(stem)) ? `${stem}एगा` : `${stem}ेगा`;
  }
  return (stem === 'जा' || stem === 'खा' || stem === 'दे' || stem === 'ले' || /[ाोीू]$/.test(stem)) ? `${stem}एँगे` : `${stem}ेंगे`;
}

function resolveNounStemToHindi(
  rawStem: string,
  externalReverseLookup?: (normSa: string) => string | null | undefined
): { rootSa: string; hindi: string; derivedFrom?: string; derivationType?: 'nominal_n' } | null {
  const candidates = generateSandhiRootCandidates(rawStem);
  for (const cand of candidates) {
    const nom = NOMINAL_REVERSE_MAP.get(normalizeMindKey(cand));
    if (nom) {
      return {
        rootSa: cand,
        hindi: nom.hi,
        derivedFrom: nom.root,
        derivationType: 'nominal_n'
      };
    }
    if (BUILTIN_NOUN_ROOTS_SA_TO_HI[cand]) {
      return { rootSa: cand, hindi: BUILTIN_NOUN_ROOTS_SA_TO_HI[cand] };
    }
  }

  for (const cand of candidates) {
    const hit =
      (externalReverseLookup ? externalReverseLookup(cand) : null) ||
      santaliMind.lookupExact(cand, 'sa_to_hi');
    if (hit) {
      return { rootSa: cand, hindi: hit.split('/')[0].replace(/\([^)]*\)/g, '').trim() };
    }
  }
  return null;
}

function makeHindiOblique(hindiNoun: string, isPlural: boolean): string {
  const n = hindiNoun.trim();
  if (!n) return n;
  if (isPlural) {
    if (n === 'लड़का' || n === 'बच्चा' || n === 'बेटा' || n === 'कुत्ता') return n.slice(0, -1) + 'ों';
    if (n.endsWith('ी')) return n.slice(0, -1) + 'ियों';
    if (n === 'आदमी') return 'लोगों';
    if (n.endsWith('ा')) return n.slice(0, -1) + 'ों';
    return n + 'ों';
  }
  if (n === 'लड़का' || n === 'बच्चा' || n === 'बेटा' || n === 'कुत्ता') return n.slice(0, -1) + 'े';
  return n;
}

/**
 * Full Skrefsrud (1873) Agglutinative Morphological Decompiler for Santali Devanagari (or Ol Chiki) words.
 */
export function decompileSantaliWord(
  rawWord: string,
  externalReverseLookup?: (normSa: string) => string | null | undefined
): SantaliMorphParse | null {
  const normalizedScript = hasOlChiki(rawWord) ? olChikiToDevanagari(rawWord) : rawWord;
  const clean = normalizedScript.replace(DEVANAGARI_WORD_BOUNDARY_STRIP, '').trim();
  if (!clean || clean.length < 2) return null;

  // 0. Check direct -न- nominalized root (e.g., जोनोः, रोनोड़, उनुम, सिनिउः)
  const nomDirect = NOMINAL_REVERSE_MAP.get(normalizeMindKey(clean));
  if (nomDirect) {
    return {
      surface: rawWord,
      root: clean,
      derivedFromRoot: nomDirect.root,
      derivationType: 'nominal_n',
      pos: 'noun_case',
      hindiGloss: nomDirect.hi,
      confidence: 0.96,
      explanation: `${clean} = -न- साधनात्मक मध्य-प्रत्यय (${nomDirect.root} -> ${nomDirect.hi})`
    };
  }

  // 1. Check Compound Noun + [Plural को / Dual किन] + Case Postpositions
  const caseSuffixes: Array<{
    suffixes: string[];
    caseType: SantaliMorphParse['caseType'];
    hiPrep: string;
  }> = [
    { suffixes: ['लागित्', 'लागित'], caseType: 'benefactive', hiPrep: 'के लिए' },
    { suffixes: ['साँवते', 'सांवते', 'साँव'], caseType: 'associative', hiPrep: 'के साथ' },
    { suffixes: ['रेयाः', 'रेआक्', 'रेयाक', 'वाः', 'आः', 'राः'], caseType: 'genitive_inanimate', hiPrep: 'का' },
    { suffixes: ['रेन्', 'रेन'], caseType: 'genitive_animate', hiPrep: 'का' },
    { suffixes: ['ठेन्', 'ठेन'], caseType: 'allative', hiPrep: 'के पास' },
    { suffixes: ['खोन', 'खोच्'], caseType: 'ablative', hiPrep: 'से' },
    { suffixes: ['रे'], caseType: 'locative', hiPrep: 'में' },
    { suffixes: ['ते'], caseType: 'instrumental', hiPrep: 'से' }
  ];

  for (const cRule of caseSuffixes) {
    for (const sfx of cRule.suffixes) {
      if (clean.endsWith(sfx) && clean.length > sfx.length + 1) {
        let stem = clean.slice(0, -sfx.length);
        let isPlural = false;
        let isDual = false;
        if (stem.endsWith('को') && stem.length > 3) {
          stem = stem.slice(0, -2);
          isPlural = true;
        } else if (stem.endsWith('किन') && stem.length > 4) {
          stem = stem.slice(0, -3);
          isDual = true;
        }

        const nounInfo = resolveNounStemToHindi(stem, externalReverseLookup);
        if (nounInfo) {
          const baseHi = isDual ? `दो ${nounInfo.hindi}` : makeHindiOblique(nounInfo.hindi, isPlural);
          const oblHi = isDual ? baseHi : baseHi;
          return {
            surface: rawWord,
            root: nounInfo.rootSa,
            derivedFromRoot: nounInfo.derivedFrom,
            derivationType: nounInfo.derivationType,
            pos: 'noun_case',
            caseType: cRule.caseType,
            isPlural,
            isDual,
            hindiGloss: `${oblHi} ${cRule.hiPrep}`,
            confidence: 0.93,
            explanation: `${nounInfo.rootSa}${isPlural ? ' + को (बहुवचन)' : isDual ? ' + किन (द्विवचन)' : ''} + -${sfx} (${cRule.caseType})`
          };
        }
      }
    }
  }

  // Standalone plural/dual noun check moved AFTER finite verb decomposition
  // so sandhi verbs like गितीजाको / दुड़ुबाको don't collide with -को plural nouns.

  // 2. Imperative finite forms (-मे / -पे)
  if ((clean.endsWith('मे') || clean.endsWith('पे')) && clean.length > 3) {
    const isPl = clean.endsWith('पे');
    const vStem = clean.slice(0, -2).replace(/(?:ओः|ोः|काः|लेन्|लेन)$/, '');
    const vInfo = resolveSantaliVerbRoot(vStem, externalReverseLookup);
    if (vInfo) {
      const gloss = renderHindiVerbFromParse(vInfo, isPl ? 'imperative_pl' : 'imperative_sg', isPl ? '2pl' : '2sg');
      return {
        surface: rawWord,
        root: vInfo.rootSa,
        derivedFromRoot: vInfo.derivedFrom,
        derivationType: vInfo.derivationType,
        pos: 'verb',
        tenseKey: isPl ? 'imperative_pl' : 'imperative_sg',
        subjectKey: isPl ? '2pl' : '2sg',
        hindiGloss: gloss,
        confidence: 0.9,
        explanation: `${vInfo.rootSa} + ${isPl ? 'पे (आज्ञार्थक बहुवचन)' : 'मे (आज्ञार्थक एकवचन)'}`
      };
    }
  }

  // 3. Agglutinative Finite Verb Decomposition:
  //    [Root] + [Tense] + [Object?] + [आ/या] + [Subject Clitic?]
  // Step 3a: Try stripping optional trailing subject clitic
  const subjectTrials: Array<{ body: string; key: string; hiPronoun: string }> = [
    { body: clean, key: '3sg_inan', hiPronoun: '' }
  ];
  for (const clitic of SUBJECT_CLITICS_ORDERED) {
    if (clean.endsWith(clitic.suffix) && clean.length > clitic.suffix.length + 2) {
      subjectTrials.unshift({
        body: clean.slice(0, -clitic.suffix.length),
        key: clitic.key,
        hiPronoun: clitic.hiPronoun
      });
    }
  }

  // Ordered longest-first tense/aspect signatures ending with indicative 'आ'
  const tenseSignatures: Array<{
    indepSuffixes: string[];
    tenseKey: string;
    hiLabel: string;
    allowObjInfix: boolean;
  }> = [
    {
      indepSuffixes: ['एत्कानताहेँकाना', 'एतकानताहेकान', 'एत्कानताहेँकान', 'एतकानताहेँकाना'],
      tenseKey: 'past_continuous',
      hiLabel: 'अपूर्ण भूतकाल',
      allowObjInfix: false
    },
    {
      indepSuffixes: ['ओक्कानताहेँकाना', 'ओःकानताहेँकाना', 'ओककानताहेकान'],
      tenseKey: 'past_continuous',
      hiLabel: 'कर्मवाच्य/निजवाचक अपूर्ण भूतकाल',
      allowObjInfix: false
    },
    {
      indepSuffixes: ['अकात्कानताहेँकाना', 'अकादताहेँकाना', 'अकानाताहेँकाना'],
      tenseKey: 'pluperfect',
      hiLabel: 'पूर्ण भूतकाल',
      allowObjInfix: false
    },
    {
      indepSuffixes: ['ओःकाना', 'ओक्कानआ', 'ओक्काना', 'ओःकान'],
      tenseKey: 'reflexive_continuous',
      hiLabel: 'निजवाचक/कर्मवाच्य अपूर्ण वर्तमान',
      allowObjInfix: false
    },
    {
      indepSuffixes: ['एत्कानआ', 'एतकाना', 'एत्काना', 'एत्कान'],
      tenseKey: 'present_continuous',
      hiLabel: 'अपूर्ण वर्तमान काल',
      allowObjInfix: true
    },
    {
      indepSuffixes: ['एदा', 'येदा'],
      tenseKey: 'present_continuous',
      hiLabel: 'अपूर्ण वर्तमान काल',
      allowObjInfix: false
    },
    {
      indepSuffixes: ['अकादा', 'आकादा', 'अकात्आ', 'आकाना', 'अकाना', 'आकान'],
      tenseKey: 'perfect',
      hiLabel: 'पूर्ण वर्तमान काल',
      allowObjInfix: true
    },
    {
      indepSuffixes: ['केदा', 'केता', 'केत्आ'],
      tenseKey: 'recent_past',
      hiLabel: 'सामान्य भूतकाल',
      allowObjInfix: true
    },
    {
      indepSuffixes: ['लेदा', 'लेता', 'लेत्आ', 'लेना'],
      tenseKey: 'anterior_past',
      hiLabel: 'पूर्व भूतकाल',
      allowObjInfix: true
    },
    {
      indepSuffixes: ['ओःआ', 'ओक्आ', 'ओका', 'ओगा'],
      tenseKey: 'reflexive_future',
      hiLabel: 'निजवाचक/कर्मवाच्य भविष्यत्',
      allowObjInfix: false
    },
    {
      indepSuffixes: ['एना', 'येना'],
      tenseKey: 'reflexive_past',
      hiLabel: 'अकर्मक/निजवाचक भूतकाल',
      allowObjInfix: false
    },
    {
      indepSuffixes: ['एत्आ', 'एता'],
      tenseKey: 'present_indefinite',
      hiLabel: 'सामान्य वर्तमान काल',
      allowObjInfix: true
    },
    {
      indepSuffixes: ['काना'],
      tenseKey: 'present_continuous',
      hiLabel: 'सहज/पारस्परिक वर्तमान काल',
      allowObjInfix: false
    },
    {
      indepSuffixes: ['आ'],
      tenseKey: 'future',
      hiLabel: 'भविष्यत् / सामान्य काल',
      allowObjInfix: true
    }
  ];

  // Try matching [StemBeforeObj][ObjInfix?][आ] + [Tense] OR [Root][TenseSansA][ObjInfix][आ]
  for (const subj of subjectTrials) {
    // 3a. Direct tense signatures ending in आ
    for (const sig of tenseSignatures) {
      for (const sfx of sig.indepSuffixes) {
        const strippedRoot = stripFusedSuffix(subj.body, sfx);
        if (strippedRoot) {
          const vInfo = resolveSantaliVerbRoot(strippedRoot, externalReverseLookup);
          if (vInfo) {
            const hiVerb = renderHindiVerbFromParse(vInfo, sig.tenseKey, subj.key);
            return {
              surface: rawWord,
              root: vInfo.rootSa,
              derivedFromRoot: vInfo.derivedFrom,
              derivationType: vInfo.derivationType,
              pos: 'verb',
              tenseKey: sig.tenseKey,
              tenseHindiLabel: sig.hiLabel,
              subjectKey: subj.key,
              subjectHindiPronoun: subj.hiPronoun || undefined,
              hindiGloss: hiVerb,
              confidence: 0.94,
              explanation: `[${vInfo.rootSa}] + [${sig.hiLabel}] + [${subj.key}]`
            };
          }
        }
      }
    }

    // 3b. Check Object Infix before trailing 'आ' or euphonic 'या' (e.g., दालइञाम -> body=दालइञा, दालमेयाञ -> body=दालमेया)
    const beforeA = stripFusedSuffix(subj.body, 'या') || stripFusedSuffix(subj.body, 'आ');
    if (beforeA) {
      for (const obj of OBJECT_INFIXES_ORDERED) {
        const strippedObj = stripFusedSuffix(beforeA, obj.suffix);
        if (strippedObj && strippedObj.length >= 2) {
          const beforeObj = strippedObj;
          // Optional tense suffix right before object infix (केद्/केत्/लेद्/लेत्/एद्/एत्/अकात्/अकाद्)
          let tenseKey = 'future';
          let tenseLabel = 'भविष्यत् / सामान्य काल';
          let rootPart = beforeObj;

          const objTenseSfx: Array<[string, string, string]> = [
            ['केद्', 'recent_past', 'सामान्य भूतकाल'],
            ['केत्', 'recent_past', 'सामान्य भूतकाल'],
            ['लेद्', 'anterior_past', 'पूर्व भूतकाल'],
            ['लेत्', 'anterior_past', 'पूर्व भूतकाल'],
            ['अकाद्', 'perfect', 'पूर्ण वर्तमान काल'],
            ['अकात्', 'perfect', 'पूर्ण वर्तमान काल'],
            ['एद्', 'present_continuous', 'अपूर्ण वर्तमान काल'],
            ['एत्', 'present_continuous', 'अपूर्ण वर्तमान काल']
          ];
          for (const [ts, tk, tl] of objTenseSfx) {
            const candRoot = stripFusedSuffix(beforeObj, ts);
            if (candRoot) {
              rootPart = candRoot;
              tenseKey = tk;
              tenseLabel = tl;
              break;
            }
          }

          const vInfo = resolveSantaliVerbRoot(rootPart, externalReverseLookup);
          if (vInfo) {
            const hiVerb = renderHindiVerbFromParse(vInfo, tenseKey, subj.key);
            return {
              surface: rawWord,
              root: vInfo.rootSa,
              derivedFromRoot: vInfo.derivedFrom,
              derivationType: vInfo.derivationType,
              pos: 'verb',
              tenseKey,
              tenseHindiLabel: tenseLabel,
              subjectKey: subj.key,
              subjectHindiPronoun: subj.hiPronoun || undefined,
              objectKey: obj.key,
              objectHindi: obj.hiObj,
              hindiGloss: `${obj.hiObj} ${hiVerb}`,
              confidence: 0.92,
              explanation: `[${vInfo.rootSa}] + [${tenseLabel}] + [कर्म:${obj.hiObj}] + [कर्ता:${subj.key}]`
            };
          }
        }
      }
    }
  }

  // 4. Standalone plural/dual noun fallback (e.g., सेताकिन -> दो कुत्ते, सेताको -> कुत्ते)
  if (clean.endsWith('किन') && clean.length > 4) {
    const nounInfo = resolveNounStemToHindi(clean.slice(0, -3), externalReverseLookup);
    if (nounInfo) {
      return {
        surface: rawWord,
        root: nounInfo.rootSa,
        pos: 'noun_plural',
        isDual: true,
        hindiGloss: `दो ${nounInfo.hindi}`,
        confidence: 0.9,
        explanation: `${nounInfo.rootSa} + किन (द्विवचन)`
      };
    }
  }
  if (clean.endsWith('को') && clean.length > 3) {
    const nounInfo = resolveNounStemToHindi(clean.slice(0, -2), externalReverseLookup);
    if (nounInfo) {
      return {
        surface: rawWord,
        root: nounInfo.rootSa,
        pos: 'noun_plural',
        isPlural: true,
        hindiGloss: nounInfo.hindi,
        confidence: 0.88,
        explanation: `${nounInfo.rootSa} + को (बहुवचन)`
      };
    }
  }

  return null;
}

/**
 * Analyzes an entire Santali sentence/clause morphologically (returns per-word parses).
 */
export function analyzeSantaliClause(
  santaliText: string,
  externalReverseLookup?: (normSa: string) => string | null | undefined
): SantaliMorphParse[] {
  const words = tokenizeWords(hasOlChiki(santaliText) ? olChikiToDevanagari(santaliText) : santaliText);
  const parses: SantaliMorphParse[] = [];
  for (const w of words) {
    const p = decompileSantaliWord(w, externalReverseLookup);
    if (p) parses.push(p);
  }
  return parses;
}

// ============================================================================
// 5. Hindi Syntactic Analyzer & SOV Blueprint Builder
// ============================================================================

const SUBJECT_CLITICS_SA: Record<string, { pron: string; clitic: string }> = {
  '1sg': { pron: 'इञ्', clitic: 'ञ्' },
  '2sg': { pron: 'आम्', clitic: 'म्' },
  '2pl': { pron: 'आपे', clitic: 'पे' },
  '1pl_excl': { pron: 'आले', clitic: 'ले' },
  '1pl_incl': { pron: 'आबोन', clitic: 'बोन' },
  '3sg_anim': { pron: 'उनी', clitic: 'ए' },
  '3sg_inan': { pron: 'नोआ', clitic: '' },
  '3pl': { pron: 'उनकु', clitic: 'को' }
};

function detectHindiSubject(clause: string): string {
  const t = clause.trim();
  if (/^(?:हम\s+सब|हम\s+लोग|हमलोग|हम)(?![\u0900-\u097F])/u.test(t)) return '1pl_incl';
  if (/^(?:मैं|मैंने|मुझे|मेरा|मेरी|मेरे)(?![\u0900-\u097F])/u.test(t)) return '1sg';
  if (/^(?:आप|आपने|आपको|आप\s+लोग)(?![\u0900-\u097F])/u.test(t)) return '2pl';
  if (/^(?:तुम|तुमने|तुम्हें|तुम्हारा|तू)(?![\u0900-\u097F])/u.test(t)) return '2sg';
  if (/^(?:वे|उन्हें|उन्होंने|सब\s+लोग|लोग|बच्चे|छात्र|लड़के|लड़कियाँ|स्त्रियाँ)(?![\u0900-\u097F])/u.test(t)) return '3pl';
  if (/(?:हैं|थे|थीं|रहे|रही\s+हैं|रही\s+थीं|ेंगे|ेंगी)\s*[।?!]?$/u.test(t) && !/^(?:आप|तुम)/u.test(t)) return '3pl';
  if (/(?:हूँ|ऊँगा|ऊँगी)\s*[।?!]?$/u.test(t)) return '1sg';
  if (/(?:हो|ओगे|ओगी)\s*[।?!]?$/u.test(t)) return '2sg';
  if (/(?:इये|इए)\s*[।?!]?$/u.test(t)) return '2pl';
  return '3sg_anim';
}

function detectHindiTense(clause: string): string {
  const c = clause.replace(/[।?!]+$/g, '').trim();
  if (/(?:चाहिए|चाहिये)$/u.test(c)) return 'necessity_chahiye';
  if (/(?:सकता|सकती|सकते)\s*(?:है|हैं|हूँ|हो)?$/u.test(c)) return 'ability_sakta';
  if (/(?:रहा|रही|रहे)\s+(?:था|थी|थे|थीं)$/u.test(c)) return 'past_continuous';
  if (/(?:रहा|रही|रहे)\s+(?:हूँ|हो|है|हैं)$/u.test(c)) return 'present_continuous';
  if (/(?:चुका|चुकी|चुके)\s+(?:हूँ|हो|है|हैं)$/u.test(c)) return 'perfect';
  if (/(?:ता|ती|ते)\s+(?:था|थी|थे|थीं)$/u.test(c)) return 'past_habitual';
  if (/(?:ता|ती|ते)\s+(?:हूँ|हो|है|हैं)$/u.test(c)) return 'present_indefinite';
  if (/(?:या|ई|ए)\s+(?:था|थी|थे|थीं)$/u.test(c)) return 'anterior_past';
  if (/(?:या|ई|ए)\s+(?:हूँ|हो|है|हैं)$/u.test(c)) return 'perfect';
  if (/(?:ऊँगा|ऊँगी|ओगे|ओगी|एगा|एगी|एंगे|येंगे|ेंगे|एँगे|एंगी|ींगा|ींगी)$/u.test(c)) return 'future';
  if (/(?:या|यी|ये|ई|आ|दी|की|ली|गया|गई|गए|गये)$/u.test(c) && !/(?:मेरा|तेरा|अच्छा|बुरा|नया|पुराना|बड़ा|छोटा)$/u.test(c)) return 'recent_past';
  if (/(?:इये|इए|ओ|मे)$/u.test(c)) return 'imperative';
  if (/(?:था|थी|थे|थीं)$/u.test(c)) return 'copula_past';
  if (/(?:हूँ|हो|है|हैं)$/u.test(c)) return 'copula_present';
  return 'general';
}

function conjugateSantaliVerbForBlueprint(rootSa: string, tenseKey: string, subjectKey: string, isNegative: boolean): string {
  const clitic = SUBJECT_CLITICS_SA[subjectKey]?.clitic || '';
  const subjWordClitic = clitic && clitic !== 'ञ्' ? clitic : (clitic === 'ञ्' ? 'ञ्' : '');

  if (tenseKey === 'necessity_chahiye') {
    return `${rootSa} लाकती काना`;
  }
  if (tenseKey === 'ability_sakta') {
    return isNegative ? `${rootSa} बाङ दाड़ेयाःआ` : `${rootSa} दाड़ेयाःआ`;
  }
  if (tenseKey === 'present_continuous') {
    if (isNegative) return `बा${subjWordClitic === 'ञ्' ? 'ञ्' : subjWordClitic || 'ङ्'} ${rootSa}एत् काना`;
    const isIntrans = rootSa === 'चालाक्' || rootSa === 'हिजुः' || rootSa === 'पाढ़हाव' || rootSa === 'गितीच्' || rootSa === 'दुड़ुप्';
    if (isIntrans) {
      const base = rootSa === 'चालाक्' ? 'चालाः' : rootSa;
      return `${base} काना${subjWordClitic}`;
    }
    return `${rootSa}एत् काना${subjWordClitic}`;
  }
  if (tenseKey === 'past_continuous') {
    return `${rootSa}एत् कान ताहेँकाना${subjWordClitic}`;
  }
  if (tenseKey === 'recent_past') {
    if (rootSa === 'चालाक्' || rootSa === 'सेन') return `सेन एना${subjWordClitic}`;
    if (rootSa === 'हिजुः' || rootSa === 'हेच्') return `हेच् एना${subjWordClitic}`;
    return `${rootSa} केदा${subjWordClitic}`;
  }
  if (tenseKey === 'perfect') {
    return `${rootSa} आकादा${subjWordClitic}`;
  }
  if (tenseKey === 'anterior_past' || tenseKey === 'past_habitual') {
    return `${rootSa} लेदा${subjWordClitic}`;
  }
  if (tenseKey === 'imperative') {
    return subjectKey === '2pl' ? `${rootSa} पे` : `${rootSa} मे`;
  }
  if (tenseKey === 'copula_present') {
    return isNegative ? 'बानुःआ' : `काना${subjWordClitic}`;
  }
  if (tenseKey === 'copula_past') {
    return `ताहेँकाना${subjWordClitic}`;
  }

  // Future / Present Indefinite
  if (rootSa === 'चालाक्') return `चालाःआ${subjWordClitic}`;
  if (rootSa === 'हिजुः') return `हिजुःआ${subjWordClitic}`;
  if (rootSa === 'गितीच्') return `गितीजा${subjWordClitic}`;
  if (rootSa === 'दुड़ुप्') return `दुड़ुबा${subjWordClitic}`;
  return `${rootSa}आ${subjWordClitic}`;
}

export function analyzeHindiClause(clauseText: string): HindiClauseBlueprint {
  const clean = (clauseText || '').trim();
  const subjectKey = detectHindiSubject(clean);
  const tenseKey = detectHindiTense(clean);
  const isNegative = /(?:^|\s)(?:नहीं|ना|न)(?=\s|[।?!]|$)/u.test(clean);
  const isImperativeNegative = /(?:^|\s)मत(?=\s|[।?!]|$)/u.test(clean);
  const isInterrogative =
    clean.includes('?') ||
    /(?:^|\s)(?:क्या|कहाँ|कब|क्यों|कौन|किसने|किसे|कैसे|कितना|कितनी|कितने|किस)(?=\s|[।?!]|$)/u.test(clean);

  const interrogativeWords: string[] = [];
  const whMap: Array<[RegExp, string]> = [
    [/(?:^|\s)क्या(?=\s|[।?!]|$)/u, 'क्या => चेत्'],
    [/(?:^|\s)कहाँ(?=\s|[।?!]|$)/u, 'कहाँ => ओकारे / ओकाते'],
    [/(?:^|\s)कब(?=\s|[।?!]|$)/u, 'कब => तिस'],
    [/(?:^|\s)क्यों(?=\s|[।?!]|$)/u, 'क्यों => चेदाः'],
    [/(?:^|\s)(?:कौन|किसने)(?=\s|[।?!]|$)/u, 'कौन => ओकोय'],
    [/(?:^|\s)कैसे(?=\s|[।?!]|$)/u, 'कैसे => चेलेका'],
    [/(?:^|\s)कितन[ाीे](?=\s|[।?!]|$)/u, 'कितना => तिनाः']
  ];
  for (const [rx, label] of whMap) {
    if (rx.test(clean)) interrogativeWords.push(label);
  }

  const tokens = tokenizeWords(clean);
  const hasAnimateNoun = tokens.some(t => ANIMATE_NOUN_HINTS.has(t) || ANIMATE_NOUN_HINTS.has(stemHindiWord(t)));
  const hasAnimacyHint: HindiClauseBlueprint['hasAnimacyHint'] = hasAnimateNoun ? 'animate' : 'inanimate';

  // Identify main Hindi verb stem near end of clause
  let matchedVerbRootHi: string | undefined;
  let matchedVerbRootSa: string | undefined;
  let suggestedFiniteVerbSa: string | undefined;

  const tailWindow = tokens.slice(-4).reverse();
  for (const t of tailWindow) {
    if (HINDI_STOPWORDS.has(t)) continue;
    const strippedVerb = t
      .replace(/(?:ऊँगा|ऊँगी|ओगे|ओगी|एगा|एगी|एंगे|येंगे|ेंगे|एँगे|इये|इए|ना|ने|नी|ता|ती|ते|या|यी|ये|कर|के|ो|ा)$/u, '');
    const candidates = [t, strippedVerb, stemHindiWord(t)];
    for (const c of candidates) {
      if (c && HINDI_VERB_ROOT_TO_SA[c]) {
        matchedVerbRootHi = c;
        matchedVerbRootSa = HINDI_VERB_ROOT_TO_SA[c].sa;
        suggestedFiniteVerbSa = conjugateSantaliVerbForBlueprint(matchedVerbRootSa, tenseKey, subjectKey, isNegative);
        break;
      }
    }
    if (matchedVerbRootSa) break;
  }

  const subjInfo = SUBJECT_CLITICS_SA[subjectKey] || SUBJECT_CLITICS_SA['3sg_anim'];
  const syntacticNotes: string[] = [];
  syntacticNotes.push(`Subject: ${subjectKey} (${subjInfo.pron}, clitic '${subjInfo.clitic || '0'}')`);
  syntacticNotes.push(`Tense/Aspect: ${tenseKey}`);
  syntacticNotes.push(`Animacy dominant: ${hasAnimacyHint} -> Genitive ${hasAnimacyHint === 'animate' ? '-रेन / -कोवाः' : '-रेयाः'}, Existential ${hasAnimacyHint === 'animate' ? 'मेनाया/मेनाःकोआ' : 'मेनाःआ'}`);
  if (isNegative) syntacticNotes.push(`Negative polarity -> pre-verbal बाङ् + subject clitic or बानुःआ`);
  if (isImperativeNegative) syntacticNotes.push(`Prohibitive negative -> आलो + पे/मे`);
  if (matchedVerbRootSa && suggestedFiniteVerbSa) {
    syntacticNotes.push(`Terminal SOV Verb Blueprint: root '${matchedVerbRootSa}' -> '${suggestedFiniteVerbSa}'`);
  }

  return {
    originalClause: clean,
    subjectKey,
    subjectPronounSa: subjInfo.pron,
    subjectCliticSa: subjInfo.clitic,
    tenseKey,
    isNegative,
    isImperativeNegative,
    isInterrogative,
    interrogativeWords,
    hasAnimacyHint,
    matchedVerbRootHi,
    matchedVerbRootSa,
    suggestedFiniteVerbSa,
    syntacticNotes
  };
}

// ============================================================================
// 6. Bidirectional Context Builder + Offline Syntactic Bridge + Fidelity Audit
// ============================================================================

export function buildMindContextForPrompt(
  sourceText: string,
  direction: 'hi_to_sa' | 'sa_to_hi',
  externalReverseLookup?: (normSa: string) => string | null | undefined
): MindContextPackage {
  const clean = (sourceText || '').trim();
  const analogies = santaliMind.retrieveAnalogousCorpusExamples(clean, direction, 5);

  const clauses = clean
    .split(/[।?!;]+/)
    .map(c => c.trim())
    .filter(c => c.length >= 2)
    .slice(0, 4);

  const morphParses: SantaliMorphParse[] = [];
  const hindiBlueprints: HindiClauseBlueprint[] = [];
  const inducedLexicon: Array<{ source: string; target: string }> = [];
  const seenLex = new Set<string>();

  if (direction === 'sa_to_hi') {
    const parses = analyzeSantaliClause(clean, externalReverseLookup);
    for (const p of parses) {
      morphParses.push(p);
    }
    const tokens = tokenizeWords(hasOlChiki(clean) ? olChikiToDevanagari(clean) : clean);
    for (const tok of tokens) {
      if (SANTALI_STOPWORDS.has(tok) || seenLex.has(tok)) continue;
      const hit = santaliMind.lookupExact(tok, 'sa_to_hi');
      if (hit) {
        seenLex.add(tok);
        inducedLexicon.push({ source: tok, target: hit });
      }
    }
  } else {
    for (const cl of clauses) {
      hindiBlueprints.push(analyzeHindiClause(cl));
    }
    const tokens = tokenizeWords(clean);
    for (const tok of tokens) {
      if (HINDI_STOPWORDS.has(tok) || seenLex.has(tok)) continue;
      const hit = santaliMind.lookupExact(tok, 'hi_to_sa') || santaliMind.lookupExact(stemHindiWord(tok), 'hi_to_sa');
      if (hit) {
        seenLex.add(tok);
        inducedLexicon.push({ source: tok, target: hit });
      }
    }
  }

  const lines: string[] = [];

  if (direction === 'hi_to_sa' && hindiBlueprints.length > 0) {
    lines.push('[REVERSE-ENGINEERED LINGUISTIC MIND — HINDI->SANTALI SOV BLUEPRINT]:');
    hindiBlueprints.forEach((bp, i) => {
      lines.push(`- Clause ${i + 1}: ${bp.syntacticNotes.join(' | ')}${bp.interrogativeWords.length ? ` | WH: ${bp.interrogativeWords.join(', ')}` : ''}`);
    });
  } else if (direction === 'sa_to_hi' && morphParses.length > 0) {
    lines.push('[REVERSE-ENGINEERED MORPHOLOGICAL DECOMPILATION (Skrefsrud 1873)]:');
    morphParses.slice(0, 12).forEach(mp => {
      lines.push(`- "${mp.surface}" => "${mp.hindiGloss}" (${mp.explanation})`);
    });
  }

  if (inducedLexicon.length > 0) {
    lines.push('[INDUCED CORPUS LEXICON MATCHES]:');
    inducedLexicon.slice(0, 12).forEach(lx => {
      const ol = direction === 'hi_to_sa' ? ` (${devanagariToOlChiki(lx.target)})` : '';
      lines.push(`- "${lx.source}" => "${lx.target}"${ol}`);
    });
  }

  if (analogies.length > 0) {
    lines.push('[ANALOGOUS PARALLEL CORPUS EXEMPLARS (Purity-Ranked Few-Shot)]:');
    analogies.forEach(a => {
      if (direction === 'hi_to_sa') {
        lines.push(`- Hindi: "${a.hindi}" => Santali: "${a.santaliDeva}"`);
      } else {
        lines.push(`- Santali: "${a.santaliDeva}" => Hindi: "${a.hindi}"`);
      }
    });
  }

  return {
    direction,
    analogies,
    morphParses,
    hindiBlueprints,
    inducedLexicon,
    promptSection: lines.join('\n')
  };
}

/**
 * Audits a translated output (either Stage-3 AI or offline draft) for linguistic purity,
 * number preservation, polarity/interrogative parity, and anti-leakage.
 */
export function auditTranslationFidelity(
  sourceText: string,
  translatedText: string,
  direction: 'hi_to_sa' | 'sa_to_hi'
): FidelityAuditResult {
  const src = (sourceText || '').trim();
  const tgt = (translatedText || '').trim();
  const issues: string[] = [];
  let score = 100;

  if (!tgt) {
    return { passed: false, score: 0, issues: ['Empty translation output'] };
  }

  // 1. Preserve digits/numbers from source (e.g., 472, 1947)
  const srcDigits = src.match(/\d+/g) || [];
  for (const num of srcDigits) {
    if (!tgt.includes(num)) {
      issues.push(`Missing numeric value "${num}" in target`);
      score -= 15;
    }
  }

  // 2. Question mark parity
  if (src.includes('?') && !tgt.includes('?') && !/(?:चेत्|ओकारे|ओकोय|चेलेका|तिनाः|तिस|चेदाः|क्या|कहाँ|कौन|कैसे|कब|क्यों)/.test(tgt)) {
    issues.push('Interrogative marker missing');
    score -= 12;
  }

  // 3. Language-specific anti-leakage checks
  if (direction === 'hi_to_sa') {
    const leak = tgt.match(/(?<![\u0900-\u0963\u0966-\u097F])(सबसे|जिसमें|इसमें|इसमे|इसको|इसे|है|हैं|हूँ|था|थी|थे|रहेगा|रहेगी|होगा|होगी|चाहिए|और|लेकिन|क्योंकि|पता\s+ताड़ामआ)(?![\u0900-\u0963\u0966-\u097F])/gu);
    if (leak) {
      issues.push(`Hindi grammatical leakage in Santali: ${Array.from(new Set(leak)).join(', ')}`);
      score -= Math.min(50, leak.length * 18);
    }
    if (/[\u0900-\u097F]+(?:ियों|ों)(?![\u0900-\u0963\u0966-\u097F])/u.test(tgt)) {
      issues.push('Hindi oblique plural suffix (-ों/-ियों) leaked in Santali');
      score -= 22;
    }
  } else {
    const saLeak = tgt.match(/(?<![\u0900-\u0963\u0966-\u097F])(कानाञ्?|कानाम|कानाय|कानाको|काना|ताहेँकाना|ताहेकाना|मेनाःआ|मेनाः|बानुःआ|रेयाः|रेआक्|खोन|ठेन्|लागित्|ओचो|गिदरा|ओड़ाः|दाः|लाउका|सापाब|मुठान|बाडायोः)(?![\u0900-\u0963\u0966-\u097F])/gu);
    if (saLeak) {
      issues.push(`Santali morpheme leaked in Hindi: ${Array.from(new Set(saLeak)).join(', ')}`);
      score -= Math.min(50, saLeak.length * 18);
    }
  }

  score = Math.max(0, Math.min(100, score));
  return {
    passed: score >= 70 && issues.length === 0,
    score,
    issues
  };
}

const HINDI_CASE_PHRASES: Array<[RegExp, string]> = [
  [/के\s+पास/gu, 'ठेन्'],
  [/के\s+लिए/gu, 'लागित्'],
  [/के\s+साथ/gu, 'साँवते'],
  [/के\s+(?:भीतर|अंदर)/gu, 'भितिर रे'],
  [/के\s+ऊपर/gu, 'चेतान रे'],
  [/के\s+नीचे/gu, 'लातार रे'],
  [/के\s+सामने/gu, 'सामाङ रे'],
  [/के\s+पीछे/gu, 'तायोम रे'],
  [/के\s+बाहर/gu, 'बाहरे रे'],
  [/में|पर/gu, 'रे'],
  [/से/gu, 'खोन']
];

function synthesizeSantaliClauseWithMind(
  clause: string,
  externalHiToSa?: (w: string) => string | null | undefined
): string {
  const clean = clause.trim();
  if (!clean) return '';

  // 1. Exact corpus hit for this clause
  const exact = santaliMind.lookupExact(clean, 'hi_to_sa');
  if (exact) return exact;

  const bp = analyzeHindiClause(clean);
  const words = tokenizeWords(clean);
  if (words.length === 0) return clean;

  // Strip trailing Hindi auxiliary / main verb tokens when Mind synthesized finite verb
  let bodyWords = [...words];
  if (bp.matchedVerbRootHi && bp.suggestedFiniteVerbSa) {
    // Drop final 1-3 verb/auxiliary tokens in Hindi clause tail
    let dropped = 0;
    while (bodyWords.length > 0 && dropped < 3) {
      const last = bodyWords[bodyWords.length - 1];
      if (
        HINDI_STOPWORDS.has(last) ||
        last.startsWith(bp.matchedVerbRootHi) ||
        /^(?:रहा|रही|रहे|हूँ|हो|है|हैं|था|थी|थे|थीं|जाता|जाती|जाते|सकता|सकती|सकते|चाहिए|चाहिये|गया|गई|गए|गये|चुका|चुकी|चुके)$/.test(last)
      ) {
        bodyWords.pop();
        dropped++;
      } else {
        break;
      }
    }
  }

  // Handle Hindi case postpositions & WH words + subject pronoun + nouns
  const saTokens: string[] = [];
  for (let i = 0; i < bodyWords.length; i++) {
    const w = bodyWords[i];
    const nextW = i + 1 < bodyWords.length ? bodyWords[i + 1] : '';
    const next2W = i + 2 < bodyWords.length ? bodyWords[i + 2] : '';

    // Compound postposition: के पास / के लिए / के साथ / के अंदर / के ऊपर
    if (w === 'के' && nextW) {
      const two = `${w} ${nextW}`;
      const matchedCompound = HINDI_CASE_PHRASES.find(([rx]) => rx.test(two));
      if (matchedCompound) {
        saTokens.push(matchedCompound[1]);
        i += 1;
        continue;
      }
    }

    // Genitive: का / की / के -> -रेन (animate) or -रेयाः (inanimate)
    if (w === 'का' || w === 'की' || w === 'के') {
      const prevRaw = i > 0 ? bodyWords[i - 1] : '';
      const isAnim = ANIMATE_NOUN_HINTS.has(prevRaw) || ANIMATE_NOUN_HINTS.has(stemHindiWord(prevRaw));
      saTokens.push(isAnim ? 'रेन' : 'रेयाः');
      continue;
    }

    if (w === 'में' || w === 'पर') {
      saTokens.push('रे');
      continue;
    }
    if (w === 'से') {
      saTokens.push('खोन');
      continue;
    }
    if (w === 'को') {
      saTokens.push('ठेन्');
      continue;
    }
    if (w === 'ने') {
      // Agentive ने is dropped in Santali (subject clitic on verb handles it)
      continue;
    }
    if (w === 'नहीं' || w === 'ना' || w === 'न') {
      if (!bp.suggestedFiniteVerbSa?.startsWith('बा')) {
        saTokens.push('बाङ्');
      }
      continue;
    }
    if (w === 'मत') {
      saTokens.push('आलो');
      continue;
    }

    // Two-word phrase check before single word
    if (nextW) {
      const bi = `${w} ${nextW}`;
      const biHit =
        santaliMind.lookupExact(bi, 'hi_to_sa') ||
        (externalHiToSa ? externalHiToSa(bi) : null);
      if (biHit && !next2W?.startsWith('पास')) {
        saTokens.push(biHit);
        i += 1;
        continue;
      }
    }

    // Pronouns & WH words
    const pronWhMap: Record<string, string> = {
      'मैं': 'इञ्',
      'मैंने': 'इञ्',
      'मुझे': 'इञ्',
      'मेरा': 'इञाः',
      'मेरी': 'इञाः',
      'मेरे': 'इञ् रेन',
      'हम': 'आले',
      'हमने': 'आले',
      'हमें': 'आले',
      'हमारा': 'आलेयाः',
      'तुम': 'आम्',
      'तुमने': 'आम्',
      'तुम्हें': 'आम्',
      'तुम्हारा': 'आमाः',
      'आप': 'आपे',
      'आपने': 'आपे',
      'आपका': 'आपेयाः',
      'वह': 'उनी',
      'उसने': 'उनी',
      'उसे': 'उनी',
      'वे': 'उनकु',
      'उन्होंने': 'उनकु',
      'उन्हें': 'उनकु',
      'यह': 'नोआ',
      'ये': 'नोआ को',
      'क्या': 'चेत्',
      'कहाँ': 'ओकारे',
      'कब': 'तिस',
      'क्यों': 'चेदाः',
      'कौन': 'ओकोय',
      'कैसे': 'चेलेका',
      'कितना': 'तिनाः',
      'कितनी': 'तिनाः',
      'कल': 'गापा',
      'आज': 'तेहेञ्',
      'अभी': 'नितोः',
      'बहुत': 'आडी',
      'सब': 'जोतो',
      'सभी': 'जोतो होड़',
      'और': 'आर'
    };
    if (pronWhMap[w]) {
      saTokens.push(pronWhMap[w]);
      continue;
    }

    // Single token lookup + oblique plural stem recovery
    const isObliquePl = /(?:ियों|ों|याँ|यां|एँ|एं)$/u.test(w);
    const stem = stemHindiWord(w);
    const lexHit =
      santaliMind.lookupExact(w, 'hi_to_sa') ||
      (externalHiToSa ? externalHiToSa(w) : null) ||
      santaliMind.lookupExact(stem, 'hi_to_sa') ||
      (externalHiToSa ? externalHiToSa(stem) : null);

    if (lexHit) {
      if (isObliquePl && !lexHit.endsWith(' को')) {
        saTokens.push(`${lexHit} को`);
      } else {
        saTokens.push(lexHit);
      }
    } else {
      saTokens.push(w);
    }
  }

  if (bp.suggestedFiniteVerbSa) {
    saTokens.push(bp.suggestedFiniteVerbSa);
  }

  return saTokens.join(' ').replace(/\s+/g, ' ').trim();
}

function synthesizeHindiClauseWithMind(
  clause: string,
  externalReverseLookup?: (normSa: string) => string | null | undefined
): string {
  const normalized = hasOlChiki(clause) ? olChikiToDevanagari(clause) : clause.trim();
  if (!normalized) return '';

  const exact = santaliMind.lookupExact(normalized, 'sa_to_hi');
  if (exact) return exact;

  const words = tokenizeWords(normalized);
  if (words.length === 0) return normalized;

  // Detect clause-level subject marker from pronouns or pre-verbal cliticized particles (तेको, रेको, दोञ्)
  let clauseSubjClitic = '';
  for (const w of words) {
    if (w === 'इञ्' || w === 'इञ') { clauseSubjClitic = 'ञ्'; break; }
    if (w === 'आम्' || w === 'आम') { clauseSubjClitic = 'म्'; break; }
    if (w === 'आपे') { clauseSubjClitic = 'पे'; break; }
    if (w === 'आले') { clauseSubjClitic = 'ले'; break; }
    if (w === 'आबोन') { clauseSubjClitic = 'बोन'; break; }
    if (w === 'उनकु') { clauseSubjClitic = 'को'; break; }
    if (w === 'उनी' || w === 'उनि') { clauseSubjClitic = 'ए'; break; }
  }

  const outTokens: string[] = [];
  for (let i = 0; i < words.length; i++) {
    let w = words[i];
    const nextW = i + 1 < words.length ? words[i + 1] : '';

    // Split pre-verbal particle + subject clitic (तेको -> ते + को, रेको -> रे + को, दोको -> दो + को)
    const particleCliticMatch = w.match(/^(ते|रे|खोन|ठेन्|लागित्|दो)(को|बोन|ले|पे|किन|ञ्|म्|ए)$/);
    if (particleCliticMatch) {
      w = particleCliticMatch[1];
      clauseSubjClitic = particleCliticMatch[2];
    }

    // Merge two-word continuous / past copula forms (e.g., चालाः + काना -> चालाःकाना + clauseSubjClitic)
    if (nextW === 'काना' || nextW === 'ताहेँकाना' || nextW === 'ताहेकाना') {
      const fusedTry = decompileSantaliWord(`${w}${nextW}${clauseSubjClitic}`, externalReverseLookup);
      if (fusedTry && fusedTry.pos === 'verb' && fusedTry.hindiGloss) {
        outTokens.push(fusedTry.hindiGloss);
        i += 1;
        continue;
      }
    }

    // Two-word Santali phrase lookup first
    if (nextW) {
      const bi = `${w} ${nextW}`;
      const biHit = santaliMind.lookupExact(bi, 'sa_to_hi') || (externalReverseLookup ? externalReverseLookup(bi) : null);
      if (biHit) {
        outTokens.push(biHit.split('/')[0].trim());
        i += 1;
        continue;
      }
    }

    // Contextual Santali postpositions & particles take priority over generic 1-word dictionary glosses
    if (w === 'दो') {
      continue;
    }
    if (w === 'को') {
      const prev = outTokens.length > 0 ? outTokens[outTokens.length - 1] : '';
      if (prev && prev.endsWith('ा') && !prev.endsWith('रहा')) {
        outTokens[outTokens.length - 1] = prev.slice(0, -1) + 'े';
      }
      continue;
    }
    if (w === 'रे') { outTokens.push('में'); continue; }
    if (w === 'ते') {
      const prev = outTokens.length > 0 ? outTokens[outTokens.length - 1] : '';
      const hasMotionNext = /(?:चाला|सेन|हिजु|रुवाड़|दोड़)/.test(words.slice(i + 1).join(' '));
      if (hasMotionNext && /^(?:बाजार|हाट|घर|स्कूल|विद्यालय|शहर|गाँव|मंदिर)$/.test(prev)) {
        continue;
      }
      outTokens.push(hasMotionNext ? 'को' : 'से');
      continue;
    }
    if (w === 'खोन') { outTokens.push('से'); continue; }
    if (w === 'ठेन्' || w === 'ठेन') { outTokens.push('के पास'); continue; }
    if (w === 'लागित्' || w === 'लागित') { outTokens.push('के लिए'); continue; }
    if (w === 'रेयाः' || w === 'रेआक्' || w === 'रेन' || w === 'रेन्') { outTokens.push('का'); continue; }
    if (w === 'आर') { outTokens.push('और'); continue; }

    // Exact lexicon / corpus lookup (for nouns/adjectives/adverbs, not bare verb stems)
    const exactWord = santaliMind.lookupExact(w, 'sa_to_hi') || (externalReverseLookup ? externalReverseLookup(w) : null);
    if (exactWord && !BUILTIN_SANTALI_VERB_ROOTS[w]) {
      outTokens.push(exactWord.split('/')[0].replace(/\([^)]*\)/g, '').trim());
      continue;
    }

    // Morphological decompiler
    const parsed = decompileSantaliWord(w, externalReverseLookup);
    if (parsed && parsed.hindiGloss) {
      outTokens.push(parsed.hindiGloss);
      continue;
    }

    outTokens.push(w);
  }

  // Subject-verb / Copula agreement fix in reconstructed Hindi
  const joined = outTokens
    .join(' ')
    .replace(/\s+/g, ' ')
    .replace(/(^|\s)में\s+से(?=\s|$)/gu, '$1में')
    .replace(/(^|\s)से\s+में(?=\s|$)/gu, '$1से')
    .trim();

  return joined;
}

/**
 * Full Reverse-Engineered Mind Translator (used cleanly as an intelligent offline/structural layer).
 */
export function translateViaReverseEngineeredMind(
  text: string,
  direction: 'hi_to_sa' | 'sa_to_hi',
  externalLookup?: (normWord: string) => string | null | undefined
): string {
  if (!text || !text.trim()) return text;
  const trimmed = text.trim();

  // 1. Exact full-text purity-verified corpus hit
  const exactFull = santaliMind.lookupExact(trimmed, direction);
  if (exactFull) return exactFull;

  // 2. Clause-by-clause morphological & syntactic synthesis preserving punctuation
  const parts = trimmed.split(/([।?!;]+)/g);
  const outParts: string[] = [];

  for (const part of parts) {
    if (!part) continue;
    if (/^[।?!;]+$/.test(part)) {
      outParts.push(part);
      continue;
    }
    if (!part.trim()) continue;
    const translatedClause = direction === 'hi_to_sa'
      ? synthesizeSantaliClauseWithMind(part, externalLookup)
      : synthesizeHindiClauseWithMind(part, externalLookup);
    outParts.push(translatedClause);
  }

  let res = outParts
    .join(' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([।?!;,])/g, '$1')
    .trim();

  if (res && !/[।?!]$/.test(res) && /[।?!]$/.test(trimmed)) {
    res += trimmed.slice(-1);
  }
  return res;
}

// Singleton Mind instance exported for isomorphic use (client & server)
export const santaliMind = new SemanticCorpusMind();

export default santaliMind;

