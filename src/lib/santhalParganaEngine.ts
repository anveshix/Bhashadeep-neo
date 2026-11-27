/**
 * BHASHA DEEP-Neo — Authoritative Santhal Pargana (Utrahi) Linguistic Intelligence Engine
 * =======================================================================================
 * Isomorphic module (Browser + Node.js) providing:
 * 1. High-accuracy Language Detection (`detectInputLanguage`) distinguishing Santhal Pargana
 *    Santali (Devanagari, Ol Chiki, or Roman Santali) vs Hindi vs English.
 * 2. Comprehensive Santhal Pargana (Dumka / Jamtara / Deoghar / Godda / Pakur / Sahibganj)
 *    Utrahi Lexicon, Pronominal Clitics, Modal Auxiliaries, and Parallel Sentence Corpus.
 * 3. Colloquial Santhal Pargana Morphological Analyzer (`analyzeSanthalParganaInput`) that
 *    decodes real-world mobile/informal typing (pre-verbal clitics like तेञ/तेम/तेको,
 *    negative clitics बाञ/बाम/बाय/बाको, un-halanted spellings, visarga vs checked-stop variants)
 *    WITHOUT mutating or corrupting Hindi input.
 * 4. Unified, Contradiction-Free Santhal Pargana (Utrahi) System Instructions for Gemini 4 Flash.
 */

import { devanagariToOlChiki, hasOlChiki, olChikiToDevanagari } from './santaliScriptBridge';
import { getDomanSahuSameerPromptDirectives } from './domanSahuSameerUtrahiRules';

export type DetectedLanguage = 'santali_deva' | 'santali_olchiki' | 'santali_roman' | 'hindi' | 'english';

export interface LanguageDetectionResult {
  language: DetectedLanguage;
  isSantali: boolean;
  confidence: number;
  matchedSignals: string[];
}

export interface SanthalParganaLexEntry {
  hi: string[];
  sa: string; // Canonical Santhal Pargana Devanagari
  saVariants?: string[]; // Informal / Doman Sahu Sameer / regional Santhal Pargana variants
  pos: string;
  domain: string;
}

export interface SanthalParganaParallelSentence {
  hi: string;
  sa: string;
  domain: string;
}

// ============================================================================
// 1. CURATED SANTHAL PARGANA (UTRAHI) MASTER LEXICON (ZERO HINDI CALQUES)
// ============================================================================

export const SANTHAL_PARGANA_LEXICON: SanthalParganaLexEntry[] = [
  // Greetings, Politeness & Discourse
  { hi: ['नमस्ते', 'नमस्कार', 'प्रणाम', 'अभिवादन'], sa: 'जोहार', saVariants: ['जोहार गे'], pos: 'greeting', domain: 'greeting' },
  { hi: ['सुप्रभात', 'शुभ प्रभात'], sa: 'सेताः जोहार', saVariants: ['सेताक् जोहार', 'नापाय सेताः'], pos: 'greeting', domain: 'greeting' },
  { hi: ['शुभ रात्रि'], sa: 'ञिंदा जोहार', saVariants: ['निंदा जोहार', 'नापाय ञिंदा'], pos: 'greeting', domain: 'greeting' },
  { hi: ['धन्यवाद', 'शुक्रिया'], sa: 'सारहाव', saVariants: ['सराहाओ', 'सारहोना', 'आडी सारहाव'], pos: 'greeting', domain: 'greeting' },
  { hi: ['कृपया', 'मेहरबानी करके'], sa: 'दाया काते', saVariants: ['दायाकाते'], pos: 'adverb', domain: 'greeting' },
  { hi: ['माफ़ कीजिए', 'क्षमा कीजिए', 'माफ करो'], sa: 'इका़ काञ् मे', saVariants: ['इका काञ मे', 'इका़ काञ् पे', 'माफ काञ मे'], pos: 'phrase', domain: 'greeting' },
  { hi: ['हाँ', 'जी हाँ'], sa: 'हेँ', saVariants: ['हें'], pos: 'particle', domain: 'core' },
  { hi: ['नहीं', 'ना'], sa: 'बाङ्', saVariants: ['बाङ', 'बांग', 'बान'], pos: 'particle', domain: 'core' },
  { hi: ['मत'], sa: 'आलो', saVariants: ['अलो', 'आलोम', 'आलोपे'], pos: 'particle', domain: 'core' },
  { hi: ['महोदय', 'श्रीमान', 'सर', 'साहब'], sa: 'गोमके', pos: 'noun', domain: 'social' },

  // Pronouns (Complete Santhal Pargana Inclusive/Exclusive/Dual/Plural System)
  { hi: ['मैं', 'मैंने', 'मुझे', 'मुझको'], sa: 'इञ्', saVariants: ['इञ', 'इन', 'ईञ', 'इं'], pos: 'pronoun', domain: 'pronoun' },
  { hi: ['मेरा', 'मेरी', 'मेरे'], sa: 'इञाः', saVariants: ['इञाक्', 'इञाक', 'इनाक्', 'इनाः', 'इञ् रेन'], pos: 'pronoun', domain: 'pronoun' },
  { hi: ['हम दोनों (आप को छोड़कर)'], sa: 'आलिञ्', saVariants: ['आलिञ', 'अलिञ', 'आलीन'], pos: 'pronoun', domain: 'pronoun' },
  { hi: ['हम दोनों (तुम और मैं)'], sa: 'आलाङ्', saVariants: ['आलाङ', 'अलान', 'अलांग'], pos: 'pronoun', domain: 'pronoun' },
  { hi: ['हम', 'हम लोग', 'हमने', 'हमें'], sa: 'आले', saVariants: ['अले', 'आबो', 'आबोन', 'आबो दो'], pos: 'pronoun', domain: 'pronoun' },
  { hi: ['हम सब', 'हम लोग (सब मिलकर)'], sa: 'आबोन', saVariants: ['आबो', 'अबोन', 'अबो'], pos: 'pronoun', domain: 'pronoun' },
  { hi: ['हमारा', 'हमारी', 'हमारे'], sa: 'आलेयाः', saVariants: ['आलेयाक्', 'आबोवाः', 'आबोवाक्', 'आबोआः', 'अलेयाक'], pos: 'pronoun', domain: 'pronoun' },
  { hi: ['तुम', 'तू', 'तुमने', 'तुम्हें'], sa: 'आम्', saVariants: ['आम'], pos: 'pronoun', domain: 'pronoun' },
  { hi: ['तुम्हारा', 'तुम्हारी', 'तुम्हारे'], sa: 'आमाः', saVariants: ['आमाक्', 'आमाक'], pos: 'pronoun', domain: 'pronoun' },
  { hi: ['तुम दोनों', 'आप दोनों'], sa: 'आबेन', saVariants: ['अबेन'], pos: 'pronoun', domain: 'pronoun' },
  { hi: ['आप', 'आप लोग', 'तुम लोग', 'आपने', 'आपको'], sa: 'आपे', saVariants: ['अपे', 'आबेन'], pos: 'pronoun', domain: 'pronoun' },
  { hi: ['आपका', 'आपकी', 'आपके'], sa: 'आपेयाः', saVariants: ['आपेयाक्', 'आमाः', 'आमाक्', 'आबेनाः'], pos: 'pronoun', domain: 'pronoun' },
  { hi: ['वह (सजीव)', 'उसने', 'उसे', 'उसको'], sa: 'उनी', saVariants: ['उनि', 'ओनी'], pos: 'pronoun', domain: 'pronoun' },
  { hi: ['उसका', 'उसकी', 'उसके'], sa: 'उनीयाः', saVariants: ['उनियाः', 'उनियाक्', 'उनी रेन'], pos: 'pronoun', domain: 'pronoun' },
  { hi: ['वे दोनों'], sa: 'उनकिन', saVariants: ['ओनकिन'], pos: 'pronoun', domain: 'pronoun' },
  { hi: ['वे', 'वे लोग', 'उन्होंने', 'उन्हें', 'उनको'], sa: 'उनकु', saVariants: ['ओनको', 'आको'], pos: 'pronoun', domain: 'pronoun' },
  { hi: ['उनका', 'उनकी', 'उनके'], sa: 'उनकुवाः', saVariants: ['उनकुवाक्', 'उनकु रेन', 'आकोवाः'], pos: 'pronoun', domain: 'pronoun' },
  { hi: ['यह', 'इस', 'इसे'], sa: 'नोआ', saVariants: ['नोवा', 'नुई'], pos: 'pronoun', domain: 'pronoun' },
  { hi: ['वह (निर्जीव)', 'उस'], sa: 'ओना', saVariants: ['उना'], pos: 'pronoun', domain: 'pronoun' },
  { hi: ['ये', 'ये सब'], sa: 'नोआ को', saVariants: ['नोवा को'], pos: 'pronoun', domain: 'pronoun' },
  { hi: ['अपना', 'अपनी', 'अपने'], sa: 'आपानाः', saVariants: ['आपनार', 'आच् रेयाः'], pos: 'pronoun', domain: 'pronoun' },
  { hi: ['खुद', 'स्वयं'], sa: 'आच् ते', saVariants: ['आच्ते', 'निजे'], pos: 'pronoun', domain: 'pronoun' },

  // Interrogatives & Relatives
  { hi: ['क्या'], sa: 'चेत्', saVariants: ['चेत', 'चेद', 'चेद्', 'चेट'], pos: 'interrogative', domain: 'question' },
  { hi: ['कौन', 'किसने'], sa: 'ओकोय', saVariants: ['ओकोई', 'ओकोए'], pos: 'interrogative', domain: 'question' },
  { hi: ['किसका', 'किसकी', 'किसके'], sa: 'ओकोयाः', saVariants: ['ओकोयाक्', 'ओकोय रेन'], pos: 'interrogative', domain: 'question' },
  { hi: ['कौन सा', 'कौन सी'], sa: 'ओकाटाः', saVariants: ['ओकाटाक्', 'ओका'], pos: 'interrogative', domain: 'question' },
  { hi: ['कहाँ', 'कहां', 'किधर'], sa: 'ओकारे', saVariants: ['ओकाते', 'ओका रे', 'ओका ते'], pos: 'interrogative', domain: 'question' },
  { hi: ['कहाँ से'], sa: 'ओका खोन', saVariants: ['ओकाखोन'], pos: 'interrogative', domain: 'question' },
  { hi: ['कब'], sa: 'तिस', saVariants: ['तिनरे', 'तिन जोखोन'], pos: 'interrogative', domain: 'question' },
  { hi: ['क्यों'], sa: 'चेदाः', saVariants: ['चेदाक्', 'चेदाक', 'चेदा'], pos: 'interrogative', domain: 'question' },
  { hi: ['कैसे', 'कैसा', 'कैसी'], sa: 'चेलेका', saVariants: ['चिलेका', 'चेलेकाते', 'चिलेकाते'], pos: 'interrogative', domain: 'question' },
  { hi: ['कितना', 'कितनी', 'कितने'], sa: 'तिनाः', saVariants: ['तिनाक्', 'तिनाक', 'तिनिन'], pos: 'interrogative', domain: 'question' },
  { hi: ['जो', 'जो कि'], sa: 'ओका दो', saVariants: ['ओकोय दो', 'जाहाँय'], pos: 'relative', domain: 'grammar' },
  { hi: ['कुछ'], sa: 'जाहाँनाः', saVariants: ['जाहानाः', 'जाहानाक्', 'का़टिच्'], pos: 'pronoun', domain: 'core' },
  { hi: ['कोई'], sa: 'जाहाँय', saVariants: ['जाहाय', 'ओकोय हों'], pos: 'pronoun', domain: 'core' },

  // Postpositions, Conjunctions & Modifiers
  { hi: ['और', 'तथा', 'एवं'], sa: 'आर', pos: 'conjunction', domain: 'grammar' },
  { hi: ['या', 'अथवा'], sa: 'आरबाङ्', saVariants: ['आरबाङ', 'बाङ् खान'], pos: 'conjunction', domain: 'grammar' },
  { hi: ['लेकिन', 'मगर', 'परंतु', 'किंतु'], sa: 'मेनखान', pos: 'conjunction', domain: 'grammar' },
  { hi: ['क्योंकि'], sa: 'चेदाः जे', saVariants: ['चेदाक् जे', 'चेदाः से'], pos: 'conjunction', domain: 'grammar' },
  { hi: ['इसलिए', 'अतः'], sa: 'ओनाते', saVariants: ['ओना लागित्'], pos: 'conjunction', domain: 'grammar' },
  { hi: ['अगर', 'यदि'], sa: 'जुदी', saVariants: ['खान'], pos: 'conjunction', domain: 'grammar' },
  { hi: ['ताकि'], sa: 'जेमोन', pos: 'conjunction', domain: 'grammar' },
  { hi: ['में', 'पर'], sa: 'रे', pos: 'postposition', domain: 'grammar' },
  { hi: ['से (अलग होना / तुलना)'], sa: 'खोन', saVariants: ['खोच्', 'खोन गे'], pos: 'postposition', domain: 'grammar' },
  { hi: ['से (साधन / द्वारा)'], sa: 'ते', saVariants: ['होते ते'], pos: 'postposition', domain: 'grammar' },
  { hi: ['के पास', 'के यहाँ'], sa: 'ठेन्', saVariants: ['ठेन', 'ठेच्'], pos: 'postposition', domain: 'grammar' },
  { hi: ['के लिए', 'हेतु'], sa: 'लागित्', saVariants: ['लागित', 'लागिद'], pos: 'postposition', domain: 'grammar' },
  { hi: ['के साथ'], sa: 'साँवते', saVariants: ['साँव', 'सांवते', 'तुलुच्', 'सालः'], pos: 'postposition', domain: 'grammar' },
  { hi: ['के बारे में'], sa: 'बाबोतरे', saVariants: ['बाबोत रे', 'इदी काते'], pos: 'postposition', domain: 'grammar' },
  { hi: ['के बिना'], sa: 'बेगोर', saVariants: ['छाड़ा'], pos: 'postposition', domain: 'grammar' },
  { hi: ['के अंदर', 'के भीतर'], sa: 'भितिर रे', saVariants: ['भीतरी रे', 'ताला रे'], pos: 'postposition', domain: 'grammar' },
  { hi: ['के बाहर'], sa: 'बाहरे रे', saVariants: ['बाहरे'], pos: 'postposition', domain: 'grammar' },
  { hi: ['के ऊपर'], sa: 'चेतान रे', saVariants: ['चेतान'], pos: 'postposition', domain: 'grammar' },
  { hi: ['के नीचे'], sa: 'लातार रे', saVariants: ['लातार'], pos: 'postposition', domain: 'grammar' },
  { hi: ['के सामने', 'के आगे'], sa: 'सामाङ रे', saVariants: ['लाहा रे'], pos: 'postposition', domain: 'grammar' },
  { hi: ['के पीछे', 'के बाद'], sa: 'तायोम रे', saVariants: ['तायोम ते', 'तायोम'], pos: 'postposition', domain: 'grammar' },
  { hi: ['के पहले'], sa: 'लाहा रे', saVariants: ['माड़ाङ रे', 'माड़ाङ'], pos: 'postposition', domain: 'grammar' },
  { hi: ['तक'], sa: 'हाबिच्', saVariants: ['धाबिच्', 'हाबिज'], pos: 'postposition', domain: 'grammar' },
  { hi: ['सबसे'], sa: 'जोतो खोन', saVariants: ['सानाम खोन'], pos: 'adverb', domain: 'grammar' },
  { hi: ['बहुत', 'अत्यधिक', 'काफी', 'खूब'], sa: 'आडी', saVariants: ['आ़डी', 'अडी', 'आदि'], pos: 'adverb', domain: 'core' },
  { hi: ['थोड़ा', 'ज़रा', 'कम'], sa: 'का़टिच्', saVariants: ['काटिच्', 'नासे', 'कोम'], pos: 'adjective', domain: 'core' },
  { hi: ['सब', 'सभी', 'सारा', 'समस्त'], sa: 'जोतो', saVariants: ['सानाम', 'जोतो को'], pos: 'determiner', domain: 'core' },
  { hi: ['सिर्फ', 'केवल', 'मात्र'], sa: 'एकेन', saVariants: ['खाली', 'सुमुङ'], pos: 'adverb', domain: 'core' },
  { hi: ['भी'], sa: 'हों', saVariants: ['हों गे'], pos: 'particle', domain: 'grammar' },
  { hi: ['ही'], sa: 'गे', pos: 'particle', domain: 'grammar' },

  // Family, Kinship & Society (Santhal Pargana Everyday)
  { hi: ['आदमी', 'व्यक्ति', 'मनुष्य', 'इंसान', 'संताल'], sa: 'होड़', saVariants: ['मानवा', 'हेरैल'], pos: 'noun', domain: 'family' },
  { hi: ['लोग', 'जनता'], sa: 'होड़ को', saVariants: ['दिसोम होड़'], pos: 'noun', domain: 'family' },
  { hi: ['माँ', 'माता', 'मम्मी'], sa: 'आयो', saVariants: ['एंगा'], pos: 'noun', domain: 'family' },
  { hi: ['पिता', 'बाप', 'पापा'], sa: 'बाबा', saVariants: ['आपा'], pos: 'noun', domain: 'family' },
  { hi: ['माता-पिता'], sa: 'आयो-बाबा', saVariants: ['एंगा-आपा'], pos: 'noun', domain: 'family' },
  { hi: ['बड़ा भाई'], sa: 'दादा', saVariants: ['माराङ् दादा'], pos: 'noun', domain: 'family' },
  { hi: ['छोटा भाई', 'भाई'], sa: 'बोयहा', saVariants: ['बोको कोड़ा'], pos: 'noun', domain: 'family' },
  { hi: ['बड़ी बहन'], sa: 'दाई', saVariants: ['दीदी', 'आजी'], pos: 'noun', domain: 'family' },
  { hi: ['छोटी बहन', 'बहन'], sa: 'मिसरा', saVariants: ['बोको कुड़ी', 'मिसेरा'], pos: 'noun', domain: 'family' },
  { hi: ['बेटा', 'पुत्र'], sa: 'होपोन', saVariants: ['कोड़ा होपोन'], pos: 'noun', domain: 'family' },
  { hi: ['बेटी', 'पुत्री'], sa: 'होपोन एरा', saVariants: ['कुड़ी होपोन'], pos: 'noun', domain: 'family' },
  { hi: ['बच्चा'], sa: 'गिदरा़', saVariants: ['गिदरा'], pos: 'noun', domain: 'family' },
  { hi: ['बच्चे', 'बच्चों'], sa: 'गिदरा़ को', saVariants: ['गिदरा को'], pos: 'noun', domain: 'family' },
  { hi: ['लड़का'], sa: 'कोड़ा', saVariants: ['कोड़ा गिदरा़'], pos: 'noun', domain: 'family' },
  { hi: ['लड़की'], sa: 'कुड़ी', saVariants: ['कुड़ी गिदरा़'], pos: 'noun', domain: 'family' },
  { hi: ['पति'], sa: 'जांवाय', saVariants: ['हाड़ाम'], pos: 'noun', domain: 'family' },
  { hi: ['पत्नी'], sa: 'बाहू', saVariants: ['एरा'], pos: 'noun', domain: 'family' },
  { hi: ['महिला', 'औरत', 'स्त्री'], sa: 'मायजीउ', saVariants: ['तिरुला', 'कुड़ी होपोन'], pos: 'noun', domain: 'family' },
  { hi: ['दादा'], sa: 'गोड़ोम हाड़ाम', saVariants: ['ताता'], pos: 'noun', domain: 'family' },
  { hi: ['दादी'], sa: 'गोड़ोम बुढ़ी', saVariants: ['जिया'], pos: 'noun', domain: 'family' },
  { hi: ['परिवार'], sa: 'घारोंज', saVariants: ['ओड़ाः होड़'], pos: 'noun', domain: 'family' },
  { hi: ['दोस्त', 'मित्र', 'साथी'], sa: 'गाते', saVariants: ['गाती'], pos: 'noun', domain: 'social' },
  { hi: ['मेहमान', 'अतिथि', 'रिश्तेदार'], sa: 'पेड़ा', saVariants: ['पेड़ा होड़'], pos: 'noun', domain: 'social' },
  { hi: ['पड़ोसी'], sa: 'आड़े-पासे होड़', pos: 'noun', domain: 'social' },
  { hi: ['मुखिया', 'ग्राम प्रधान'], sa: 'मांझी', saVariants: ['मांझी हाड़ाम', 'आतो मांझी'], pos: 'noun', domain: 'admin' },
  { hi: ['पुजारी (संताली)'], sa: 'नायके', pos: 'noun', domain: 'culture' },
  { hi: ['किसान'], sa: 'चासी', saVariants: ['चासी होड़'], pos: 'noun', domain: 'rural' },
  { hi: ['शिक्षक', 'अध्यापक', 'गुरुजी'], sa: 'माचेत्', saVariants: ['माचेत', 'माचेद', 'मास्टर'], pos: 'noun', domain: 'education' },
  { hi: ['शिक्षिका'], sa: 'माचेतानी', pos: 'noun', domain: 'education' },
  { hi: ['छात्र', 'विद्यार्थी'], sa: 'पाढ़हाव गिदरा़', saVariants: ['चेला', 'आचुरिच्'], pos: 'noun', domain: 'education' },
  { hi: ['समाज'], sa: 'साँवता', saVariants: ['सांवता'], pos: 'noun', domain: 'social' },

  // Place, Village, Nature & Environment (Santhal Pargana Core)
  { hi: ['घर', 'मकान'], sa: 'ओड़ाः', saVariants: ['ओड़ाक्', 'ओड़ाक'], pos: 'noun', domain: 'home' },
  { hi: ['आँगन'], sa: 'राचा', pos: 'noun', domain: 'home' },
  { hi: ['दरवाजा', 'द्वार'], sa: 'दुवा़र', saVariants: ['दुवार', 'सिलपिञ्'], pos: 'noun', domain: 'home' },
  { hi: ['गाँव', 'ग्राम'], sa: 'आतो', saVariants: ['आतु'], pos: 'noun', domain: 'place' },
  { hi: ['गली', 'गाँव की सड़क'], sa: 'कुलही', pos: 'noun', domain: 'place' },
  { hi: ['सड़क', 'रास्ता', 'मार्ग'], sa: 'डाहार', saVariants: ['होरा'], pos: 'noun', domain: 'place' },
  { hi: ['शहर', 'नगर'], sa: 'नागराहा', saVariants: ['बाजार'], pos: 'noun', domain: 'place' },
  { hi: ['बाज़ार', 'बाजार', 'हाट'], sa: 'हाट', saVariants: ['हाटिया', 'बाजार'], pos: 'noun', domain: 'place' },
  { hi: ['दुकान'], sa: 'दोखान', saVariants: ['दुकान'], pos: 'noun', domain: 'place' },
  { hi: ['स्कूल', 'विद्यालय', 'पाठशाला'], sa: 'इतुल ओड़ाः', saVariants: ['इतुल आसड़ा', 'आसड़ा', 'स्कूल'], pos: 'noun', domain: 'education' },
  { hi: ['अस्पताल', 'दवाखाना'], sa: 'राना ओड़ाः', saVariants: ['अस्पताल'], pos: 'noun', domain: 'health' },
  { hi: ['देश', 'इलाका', 'प्रदेश', 'क्षेत्र'], sa: 'दिशोम', saVariants: ['दिसोम'], pos: 'noun', domain: 'place' },
  { hi: ['भूमि', 'ज़मीन', 'जमीन', 'धरती'], sa: 'ओत हासा', saVariants: ['हासा', 'ओत'], pos: 'noun', domain: 'nature' },
  { hi: ['खेत'], sa: 'बाद', saVariants: ['बा़द', 'खेत', 'गोड़ा'], pos: 'noun', domain: 'rural' },
  { hi: ['जंगल', 'वन'], sa: 'बिर', saVariants: ['बीर', 'बिर बुरु'], pos: 'noun', domain: 'nature' },
  { hi: ['पहाड़', 'पर्वत', 'पहाड़ी'], sa: 'बुरु', pos: 'noun', domain: 'nature' },
  { hi: ['नदी'], sa: 'गाडा', saVariants: ['ना़ई'], pos: 'noun', domain: 'nature' },
  { hi: ['तालाब', 'पोखर'], sa: 'आहार', saVariants: ['पुखरी', 'बांध'], pos: 'noun', domain: 'nature' },
  { hi: ['कुआँ', 'कुआं'], sa: 'कुइं', saVariants: ['कुञ्'], pos: 'noun', domain: 'nature' },
  { hi: ['पानी', 'जल'], sa: 'दाः', saVariants: ['दाक्', 'दाक', 'दाऽ'], pos: 'noun', domain: 'nature' },
  { hi: ['बारिश', 'वर्षा'], sa: 'दाः जाड़ी', saVariants: ['दाः ञुरोः', 'जाड़ी दाः'], pos: 'noun', domain: 'weather' },
  { hi: ['आग', 'अग्नि'], sa: 'सेंगेल', pos: 'noun', domain: 'nature' },
  { hi: ['हवा', 'पवन', 'वायु'], sa: 'होय', saVariants: ['होयो', 'होय-हिसिद'], pos: 'noun', domain: 'weather' },
  { hi: ['आसमान', 'आकाश'], sa: 'सेरमा', pos: 'noun', domain: 'nature' },
  { hi: ['सूरज', 'सूर्य'], sa: 'सिंगी', saVariants: ['सिंगी चांदो'], pos: 'noun', domain: 'nature' },
  { hi: ['चाँद', 'चंद्रमा'], sa: 'चांदो', saVariants: ['ञिंदा चांदो'], pos: 'noun', domain: 'nature' },
  { hi: ['तारा', 'तारे'], sa: 'इपिल', saVariants: ['इपिल को'], pos: 'noun', domain: 'nature' },
  { hi: ['बादल'], sa: 'रिमिल', pos: 'noun', domain: 'weather' },
  { hi: ['धूप'], sa: 'सिटुङ', pos: 'noun', domain: 'weather' },
  { hi: ['गर्मी'], sa: 'उदगार', saVariants: ['उद्गार', 'लोलो'], pos: 'noun', domain: 'weather' },
  { hi: ['ठंड', 'सर्दी'], sa: 'राबाङ', saVariants: ['राबाङ्', 'राबां', 'रेयाड़'], pos: 'noun', domain: 'weather' },
  { hi: ['पेड़', 'वृक्ष'], sa: 'दारे', pos: 'noun', domain: 'nature' },
  { hi: ['पत्ता', 'पत्ती'], sa: 'साकाम', pos: 'noun', domain: 'nature' },
  { hi: ['फूल'], sa: 'बाहा', pos: 'noun', domain: 'nature' },
  { hi: ['फल'], sa: 'जो', pos: 'noun', domain: 'nature' },
  { hi: ['पत्थर'], sa: 'दिरी', pos: 'noun', domain: 'nature' },
  { hi: ['मिट्टी'], sa: 'हासा', pos: 'noun', domain: 'nature' },
  { hi: ['पवित्र उपवन', 'जाहेर थान'], sa: 'जाहेर थान', saVariants: ['जाहेर गड़'], pos: 'noun', domain: 'culture' },

  // Food, Daily Life & Health
  { hi: ['खाना', 'भात', 'भोजन'], sa: 'दाका', saVariants: ['दाका उतु', 'जोमाः'], pos: 'noun', domain: 'food' },
  { hi: ['सब्ज़ी', 'सब्जी', 'दाल-सब्जी'], sa: 'उतु', pos: 'noun', domain: 'food' },
  { hi: ['धान'], sa: 'होड़ो', pos: 'noun', domain: 'food' },
  { hi: ['चावल'], sa: 'चावले', pos: 'noun', domain: 'food' },
  { hi: ['रोटी'], sa: 'पिठा', pos: 'noun', domain: 'food' },
  { hi: ['दूध'], sa: 'तोवा', saVariants: ['तोआ'], pos: 'noun', domain: 'food' },
  { hi: ['नमक'], sa: 'बुलुङ', pos: 'noun', domain: 'food' },
  { hi: ['तेल'], sa: 'सुनुम', pos: 'noun', domain: 'food' },
  { hi: ['मछली'], sa: 'हाकु', saVariants: ['हाको'], pos: 'noun', domain: 'food' },
  { hi: ['मांस'], sa: 'जिल', pos: 'noun', domain: 'food' },
  { hi: ['कपड़ा', 'वस्त्र'], sa: 'लुगड़ी', saVariants: ['किकिच्'], pos: 'noun', domain: 'home' },
  { hi: ['पैसा', 'रुपया', 'धन'], sa: 'टाका', saVariants: ['पायसा', 'का़वड़ी'], pos: 'noun', domain: 'economy' },
  { hi: ['किताब', 'पुस्तक'], sa: 'पुथी', saVariants: ['पोथो'], pos: 'noun', domain: 'education' },
  { hi: ['कागज', 'कागज़'], sa: 'कागोज्', saVariants: ['कागोज', 'साकाम'], pos: 'noun', domain: 'education' },
  { hi: ['कलम', 'पेन'], sa: 'कोलोम', pos: 'noun', domain: 'education' },
  { hi: ['भाषा'], sa: 'पा़रसी', saVariants: ['पारसी', 'रोड़'], pos: 'noun', domain: 'education' },
  { hi: ['मातृभाषा'], sa: 'आयो पा़रसी', saVariants: ['आयो पारसी'], pos: 'noun', domain: 'education' },
  { hi: ['नाम'], sa: 'ञुतुम', saVariants: ['नुतुम'], pos: 'noun', domain: 'core' },
  { hi: ['बात', 'कथन', 'विषय'], sa: 'काथा', pos: 'noun', domain: 'core' },
  { hi: ['काम', 'कार्य'], sa: 'कामी', saVariants: ['कामि'], pos: 'noun', domain: 'core' },
  { hi: ['समाचार', 'खबर', 'सूचना'], sa: 'खोबोर', pos: 'noun', domain: 'core' },
  { hi: ['दवा', 'दवाई', 'औषधि'], sa: 'रान', pos: 'noun', domain: 'health' },
  { hi: ['बुखार', 'बीमारी'], sa: 'रुवा', saVariants: ['आजार', 'रुवा-हासु'], pos: 'noun', domain: 'health' },
  { hi: ['दर्द'], sa: 'हासु', pos: 'noun', domain: 'health' },
  { hi: ['भूख'], sa: 'रेंगेच्', saVariants: ['रेंगेज'], pos: 'noun', domain: 'health' },
  { hi: ['प्यास'], sa: 'तेताङ', saVariants: ['तेताङ्'], pos: 'noun', domain: 'health' },

  // Time Expressions (Critical in Santhal Pargana!)
  { hi: ['आज'], sa: 'तेहेञ्', saVariants: ['तेहेञ', 'तेहेन', 'तेहें'], pos: 'adverb', domain: 'time' },
  { hi: ['कल (बीता हुआ)'], sa: 'होला', pos: 'adverb', domain: 'time' },
  { hi: ['कल (आने वाला)'], sa: 'गापा', pos: 'adverb', domain: 'time' },
  { hi: ['परसों (आने वाला)'], sa: 'मेयाङ', pos: 'adverb', domain: 'time' },
  { hi: ['परसों (बीता हुआ)'], sa: 'माहन्देर', pos: 'adverb', domain: 'time' },
  { hi: ['अभी', 'अब'], sa: 'नितोः', saVariants: ['नितोक्', 'नितोक', 'नित'], pos: 'adverb', domain: 'time' },
  { hi: ['सुबह', 'सवेरे'], sa: 'सेताः', saVariants: ['सेताक्', 'सेताक'], pos: 'noun', domain: 'time' },
  { hi: ['दोपहर'], sa: 'तिकिन', pos: 'noun', domain: 'time' },
  { hi: ['शाम', 'संध्या'], sa: 'आयुब्', saVariants: ['आयुब', 'आयुप्', 'सिंगाड़'], pos: 'noun', domain: 'time' },
  { hi: ['रात', 'रात्रि'], sa: 'ञिंदा', saVariants: ['ञिँदा', 'निंदा'], pos: 'noun', domain: 'time' },
  { hi: ['दिन'], sa: 'माहा', saVariants: ['दिन', 'सिंगी'], pos: 'noun', domain: 'time' },
  { hi: ['महीना'], sa: 'चांदो', pos: 'noun', domain: 'time' },
  { hi: ['साल', 'वर्ष'], sa: 'सेरमा', saVariants: ['बोछोर'], pos: 'noun', domain: 'time' },
  { hi: ['समय', 'वक्त'], sa: 'ओकतो', saVariants: ['नाङ'], pos: 'noun', domain: 'time' },
  { hi: ['रोज़', 'प्रतिदिन', 'हर दिन'], sa: 'दिनाम गे', saVariants: ['दिनाम', 'जाव हिलोः'], pos: 'adverb', domain: 'time' },
  { hi: ['हमेशा', 'सदा'], sa: 'जावगे', saVariants: ['जाव गे'], pos: 'adverb', domain: 'time' },
  { hi: ['जल्दी', 'शीघ्र'], sa: 'लोगोन', saVariants: ['उसारा', 'लोगोन ते'], pos: 'adverb', domain: 'time' },
  { hi: ['धीरे', 'धीरे-धीरे'], sa: 'बा़य-बा़यते', saVariants: ['बाय बायते'], pos: 'adverb', domain: 'time' },
  { hi: ['यहाँ', 'यहां'], sa: 'नोडे', saVariants: ['नोंडे'], pos: 'adverb', domain: 'place' },
  { hi: ['वहाँ', 'वहां'], sa: 'हाँडे', saVariants: ['हांडे', 'ओँडे', 'ओंडे'], pos: 'adverb', domain: 'place' },

  // Adjectives & Feelings
  { hi: ['अच्छा', 'अच्छी', 'अच्छे', 'बढ़िया', 'ठीक'], sa: 'नापाय', saVariants: ['बेस', 'भोगे', 'मोँज'], pos: 'adjective', domain: 'quality' },
  { hi: ['सुंदर', 'खूबसूरत'], sa: 'चोरोक', saVariants: ['मोँज', 'नापाय'], pos: 'adjective', domain: 'quality' },
  { hi: ['बुरा', 'खराब', 'गलत'], sa: 'बाड़िच्', saVariants: ['बाड़िज', 'बाड़िच'], pos: 'adjective', domain: 'quality' },
  { hi: ['बड़ा', 'बड़ी', 'बड़े', 'विशाल'], sa: 'माराङ्', saVariants: ['माराङ', 'मरांग', 'लाटु'], pos: 'adjective', domain: 'quality' },
  { hi: ['छोटा', 'छोटी', 'छोटे'], sa: 'हुडिञ्', saVariants: ['हुडिञ', 'हुडिन', 'का़टिच्'], pos: 'adjective', domain: 'quality' },
  { hi: ['नया', 'नई', 'नए'], sa: 'नावा', pos: 'adjective', domain: 'quality' },
  { hi: ['पुराना', 'पुरानी', 'पुराने'], sa: 'मारे', pos: 'adjective', domain: 'quality' },
  { hi: ['गर्म'], sa: 'लोलो', pos: 'adjective', domain: 'quality' },
  { hi: ['ठंडा', 'ठंडी'], sa: 'रेयाड़', pos: 'adjective', domain: 'quality' },
  { hi: ['मीठा', 'स्वादिष्ट'], sa: 'हेड़ेम', saVariants: ['सेबेल्'], pos: 'adjective', domain: 'quality' },
  { hi: ['सच्चा', 'सत्य', 'सच'], sa: 'सा़री', saVariants: ['सारी'], pos: 'adjective', domain: 'quality' },
  { hi: ['झूठा', 'झूठ'], sa: 'एड़े', pos: 'adjective', domain: 'quality' },
  { hi: ['खुश', 'प्रसन्न', 'आनंद'], sa: 'रासका', saVariants: ['रास्का'], pos: 'adjective', domain: 'emotion' },
  { hi: ['दुखी', 'परेशान'], sa: 'दुख', saVariants: ['हाड़केत्', 'मोने दुख'], pos: 'adjective', domain: 'emotion' },
  { hi: ['दूर'], sa: 'साँगीञ्', saVariants: ['सांगिञ', 'सांगिन'], pos: 'adjective', domain: 'place' },
  { hi: ['पास', 'नजदीक'], sa: 'सोर', saVariants: ['सोर रे'], pos: 'adjective', domain: 'place' },
  { hi: ['ऊँचा', 'ऊंचाई'], sa: 'उसुल', pos: 'adjective', domain: 'quality' },
  { hi: ['गहरा'], sa: 'गा़हिर', saVariants: ['गाहिर'], pos: 'adjective', domain: 'quality' },
  { hi: ['लंबा'], sa: 'जिलिञ्', saVariants: ['जिलिञ'], pos: 'adjective', domain: 'quality' },
  { hi: ['सफेद'], sa: 'पुंड', saVariants: ['पुँड'], pos: 'adjective', domain: 'color' },
  { hi: ['काला'], sa: 'हेन्दे', pos: 'adjective', domain: 'color' },
  { hi: ['लाल'], sa: 'आराः', saVariants: ['आराक्'], pos: 'adjective', domain: 'color' },
  { hi: ['पीला'], sa: 'सासाङ', pos: 'adjective', domain: 'color' },
  { hi: ['हरा'], sa: 'हा़रियाड़', saVariants: ['हरियाड़'], pos: 'adjective', domain: 'color' },

  // Core Action & Modal Verbs (Santhal Pargana Roots)
  { hi: ['जाना'], sa: 'चालाः', saVariants: ['चालाक्', 'चालाक', 'सेनोः', 'सेनोक्', 'सेन'], pos: 'verb', domain: 'verb' },
  { hi: ['आना'], sa: 'हिजुः', saVariants: ['हिजुक्', 'हिजुक', 'हेच्'], pos: 'verb', domain: 'verb' },
  { hi: ['खाना (क्रिया)'], sa: 'जोम्', saVariants: ['जोम', 'जोमेदा', 'जोम केदा'], pos: 'verb', domain: 'verb' },
  { hi: ['पीना'], sa: 'ञूँ', saVariants: ['ञु', 'नूँ', 'ञूँएदा', 'ञूँ केदा'], pos: 'verb', domain: 'verb' },
  { hi: ['देखना'], sa: 'ञेल', saVariants: ['नेल', 'ञेलेदा', 'ञेल केदा'], pos: 'verb', domain: 'verb' },
  { hi: ['सुनना'], sa: 'आंजोम', saVariants: ['आंजोमेदा', 'आंजोम केदा'], pos: 'verb', domain: 'verb' },
  { hi: ['बोलना', 'बात करना'], sa: 'रोड़', saVariants: ['रोड़ेदा', 'रोड़ केदा', 'रोपोड़'], pos: 'verb', domain: 'verb' },
  { hi: ['कहना'], sa: 'मेन', saVariants: ['मेनेदा', 'मेन केदा'], pos: 'verb', domain: 'verb' },
  { hi: ['बताना'], sa: 'ला़य', saVariants: ['लाय', 'ला़येदा', 'ला़य केदा'], pos: 'verb', domain: 'verb' },
  { hi: ['पूछना'], sa: 'कुली', saVariants: ['कुलियेदा', 'कुली केदा'], pos: 'verb', domain: 'verb' },
  { hi: ['जवाब देना'], sa: 'तेला', saVariants: ['तेलायेदा', 'तेला केदा'], pos: 'verb', domain: 'verb' },
  { hi: ['जानना', 'पता होना'], sa: 'बाडाय', saVariants: ['बाडाया', 'बाडायोः काना'], pos: 'verb', domain: 'verb' },
  { hi: ['समझना'], sa: 'बुझा़व', saVariants: ['बुझाव', 'बुझा़वेदा', 'बुझा़व केदा'], pos: 'verb', domain: 'verb' },
  { hi: ['पढ़ना'], sa: 'पाढ़हाव', saVariants: ['पाड़हाव', 'पढ़ाव'], pos: 'verb', domain: 'verb' },
  { hi: ['लिखना'], sa: 'ओल', saVariants: ['ओलेदा', 'ओल केदा'], pos: 'verb', domain: 'verb' },
  { hi: ['सीखना'], sa: 'चेत्', saVariants: ['चेद', 'चेत् एदा', 'चेत् केदा'], pos: 'verb', domain: 'verb' },
  { hi: ['सिखाना', 'पढ़ाना'], sa: 'चेत् ओचो', saVariants: ['पाढ़हाव ओचो'], pos: 'verb', domain: 'verb' },
  { hi: ['करना'], sa: 'चिका', saVariants: ['चेका', 'कामी', 'चिकायेदा', 'कोराव'], pos: 'verb', domain: 'verb' },
  { hi: ['बनाना'], sa: 'बेनाव', saVariants: ['बेनावेदा', 'बेनाव केदा'], pos: 'verb', domain: 'verb' },
  { hi: ['देना'], sa: 'एम', saVariants: ['एमेदा', 'एम केदा'], pos: 'verb', domain: 'verb' },
  { hi: ['लेना'], sa: 'हाताव', saVariants: ['हातावेदा', 'हाताव केदा'], pos: 'verb', domain: 'verb' },
  { hi: ['लाना'], sa: 'आगु', saVariants: ['आगुयेदा', 'आगु केदा'], pos: 'verb', domain: 'verb' },
  { hi: ['ले जाना'], sa: 'इदी', saVariants: ['इदियेदा', 'इदी केदा'], pos: 'verb', domain: 'verb' },
  { hi: ['खरीदना'], sa: 'किरिञ्', saVariants: ['किरिञ', 'किरिन'], pos: 'verb', domain: 'verb' },
  { hi: ['बेचना'], sa: 'आखरिञ्', saVariants: ['आखरिञ', 'आखरिन'], pos: 'verb', domain: 'verb' },
  { hi: ['बैठना'], sa: 'दुड़ुब्', saVariants: ['दुड़ुब', 'दुड़ुप्', 'दुब्'], pos: 'verb', domain: 'verb' },
  { hi: ['खड़ा होना'], sa: 'तिंगुन', saVariants: ['तिंगु'], pos: 'verb', domain: 'verb' },
  { hi: ['उठना', 'जागना'], sa: 'बेरेत्', saVariants: ['बेरेत', 'बेरेद'], pos: 'verb', domain: 'verb' },
  { hi: ['सोना'], sa: 'गितीच्', saVariants: ['गितिच्', 'गितिच', 'जा़पीत्'], pos: 'verb', domain: 'verb' },
  { hi: ['चलना'], sa: 'ताड़ाम', pos: 'verb', domain: 'verb' },
  { hi: ['दौड़ना', 'भागना'], sa: 'निर', saVariants: ['दा़ड़'], pos: 'verb', domain: 'verb' },
  { hi: ['खेलना', 'नाचना'], sa: 'एनेच्', saVariants: ['एनेच', 'एनेज'], pos: 'verb', domain: 'verb' },
  { hi: ['गाना'], sa: 'सेरेञ्', saVariants: ['सेरेञ', 'सेरेन'], pos: 'verb', domain: 'verb' },
  { hi: ['हँसना'], sa: 'लांदा', pos: 'verb', domain: 'verb' },
  { hi: ['रोना'], sa: 'राः', saVariants: ['राग', 'राक्'], pos: 'verb', domain: 'verb' },
  { hi: ['पकाना'], sa: 'इसिन', pos: 'verb', domain: 'verb' },
  { hi: ['नहाना'], sa: 'उम', saVariants: ['उमोः'], pos: 'verb', domain: 'verb' },
  { hi: ['धोना'], sa: 'आबुक', saVariants: ['साफा', 'फा़रचा', 'सोबोत्'], pos: 'verb', domain: 'verb' },
  { hi: ['मिलना', 'भेंट करना'], sa: 'ञापाम', saVariants: ['नापाम', 'ञेपेल'], pos: 'verb', domain: 'verb' },
  { hi: ['पाना', 'मिलना (वस्तु)'], sa: 'ञाम', saVariants: ['नाम', 'ञामोः'], pos: 'verb', domain: 'verb' },
  { hi: ['खोजना', 'ढूँढना'], sa: 'सेन्दरा', saVariants: ['पांजा', 'खोज'], pos: 'verb', domain: 'verb' },
  { hi: ['बुलाना'], sa: 'होहो', pos: 'verb', domain: 'verb' },
  { hi: ['इंतज़ार करना', 'रुकना'], sa: 'तांगी', saVariants: ['ताँगी', 'ताहेन'], pos: 'verb', domain: 'verb' },
  { hi: ['रखना'], sa: 'दोहो', pos: 'verb', domain: 'verb' },
  { hi: ['मदद करना', 'सहायता करना'], sa: 'गोड़ो', pos: 'verb', domain: 'verb' },
  { hi: ['प्यार करना', 'प्रेम करना'], sa: 'दुलड़', saVariants: ['दुलड़ोः'], pos: 'verb', domain: 'verb' },
  { hi: ['डरना'], sa: 'बोतोर', saVariants: ['बोतोरोः'], pos: 'verb', domain: 'verb' },
  { hi: ['गुस्सा होना'], sa: 'एद्रे', saVariants: ['रागी'], pos: 'verb', domain: 'verb' },
  { hi: ['सोचना', 'याद करना'], sa: 'उयहार', saVariants: ['हुदिस'], pos: 'verb', domain: 'verb' },
  { hi: ['भूलना'], sa: 'हिड़िञ्', saVariants: ['हिड़िञ'], pos: 'verb', domain: 'verb' },
  { hi: ['शुरू करना'], sa: 'एहोब', saVariants: ['एतोहोब'], pos: 'verb', domain: 'verb' },
  { hi: ['खत्म करना'], sa: 'चाबा', saVariants: ['मुचा़त्'], pos: 'verb', domain: 'verb' },
  { hi: ['लौटना', 'वापस आना'], sa: 'रुवाड़', pos: 'verb', domain: 'verb' },
  { hi: ['सकना (क्षमता)'], sa: 'दाड़ेयाः', saVariants: ['दाड़ेयाक्', 'दाड़ेयाःआ'], pos: 'modal', domain: 'grammar' },
  { hi: ['चाहिए', 'ज़रूरी है'], sa: 'लाकती काना', saVariants: ['लाकती', 'जारुड़ काना'], pos: 'modal', domain: 'grammar' },
  { hi: ['चाहना', 'मन करना'], sa: 'साना', saVariants: ['सानाञ् काना', 'सानाम् काना', 'सानाये काना'], pos: 'modal', domain: 'grammar' },
  { hi: ['होना', 'पड़ना'], sa: 'हुयुःआ', saVariants: ['हुयुः', 'हुयुक्', 'हुयुःतामा'], pos: 'modal', domain: 'grammar' },
  { hi: ['रहना', 'ठहरना'], sa: 'ताहेन', saVariants: ['ताहेना', 'ताहेँकाना', 'ताहेकाना'], pos: 'verb', domain: 'verb' },

  // Numbers (1-10, 20, 100)
  { hi: ['एक'], sa: 'मित्', saVariants: ['मित', 'मिद्', 'मित्टाङ', 'मित् टेन'], pos: 'number', domain: 'number' },
  { hi: ['दो'], sa: 'बार', saVariants: ['बारया', 'बारेया'], pos: 'number', domain: 'number' },
  { hi: ['तीन'], sa: 'पे', saVariants: ['पेया'], pos: 'number', domain: 'number' },
  { hi: ['चार'], sa: 'पोन', saVariants: ['पोनया'], pos: 'number', domain: 'number' },
  { hi: ['पाँच', 'पांच'], sa: 'मोंड़े', saVariants: ['मोड़े'], pos: 'number', domain: 'number' },
  { hi: ['छह', 'छः'], sa: 'तुरूय', saVariants: ['तुरुय'], pos: 'number', domain: 'number' },
  { hi: ['सात'], sa: 'एयाय', pos: 'number', domain: 'number' },
  { hi: ['आठ'], sa: 'इराल', saVariants: ['इराल्'], pos: 'number', domain: 'number' },
  { hi: ['नौ'], sa: 'आरे', pos: 'number', domain: 'number' },
  { hi: ['दस'], sa: 'गेल', pos: 'number', domain: 'number' },
  { hi: ['बीस'], sa: 'इसी', saVariants: ['मित् इसी'], pos: 'number', domain: 'number' },
  { hi: ['सौ'], sa: 'साय', saVariants: ['मित् साय'], pos: 'number', domain: 'number' }
];

// ============================================================================
// 2. AUTHENTIC SANTHAL PARGANA PARALLEL SENTENCE BANK (FEW-SHOT RAG ANCHORS)
// ============================================================================

export const SANTHAL_PARGANA_PARALLEL_SENTENCES: SanthalParganaParallelSentence[] = [
  { hi: 'नमस्ते, आप कैसे हैं?', sa: 'जोहार, आम् चेलेका मेनामा?', domain: 'greeting' },
  { hi: 'मैं बिल्कुल ठीक हूँ।', sa: 'इञ् आडी नापाय गे मेनाञा।', domain: 'greeting' },
  { hi: 'आपका नाम क्या है?', sa: 'आमाः ञुतुम दो चेत् काना?', domain: 'identity' },
  { hi: 'मेरा नाम संतोष है और मैं दुमका में रहता हूँ।', sa: 'इञाः ञुतुम दो संतोष काना आर इञ् दुमका रेञ् ताहेना।', domain: 'identity' },
  { hi: 'तुम कहाँ जा रहे हो?', sa: 'आम् ओकातेम चालाः काना?', domain: 'movement' },
  { hi: 'मैं घर जा रहा हूँ।', sa: 'इञ् ओड़ाः तेञ् चालाः काना।', domain: 'movement' },
  { hi: 'वह बाज़ार गया है।', sa: 'उनी हाट ते चालाव आकाना।', domain: 'movement' },
  { hi: 'वे लोग कल गाँव आएँगे।', sa: 'उनकु गापा आतो तेको हिजुःआ।', domain: 'movement' },
  { hi: 'तुम क्या कर रहे हो?', sa: 'आम् चेत् एम चिकायेदा?', domain: 'action' },
  { hi: 'मैं किताब पढ़ रहा हूँ।', sa: 'इञ् पुथीञ् पाढ़हावेदा।', domain: 'education' },
  { hi: 'बच्चे स्कूल में पढ़ रहे हैं।', sa: 'गिदरा़ को इतुल ओड़ाः रेको पाढ़हाव काना।', domain: 'education' },
  { hi: 'शिक्षक बच्चों को संताली सिखा रहे हैं।', sa: 'माचेत् दो गिदरा़ को संताली चेत् ओचोयेत् कोआ।', domain: 'education' },
  { hi: 'हमें अपनी मातृभाषा से प्यार करना चाहिए।', sa: 'आबो दो आपानाः आयो पा़रसी दुलड़ लाकती काना।', domain: 'education' },
  { hi: 'क्या तुम संताली बोल सकते हो?', sa: 'आम् चेत् संतालीम रोड़ दाड़ेयाःआ?', domain: 'modal' },
  { hi: 'हाँ, मैं संताली समझता और बोलता हूँ।', sa: 'हेँ, इञ् संतालीञ् बुझा़वा आर रोड़ दाड़ेयाःआ।', domain: 'modal' },
  { hi: 'मैं यह बात नहीं जानता।', sa: 'इञ् नोआ काथा बाञ् बाडाया।', domain: 'negation' },
  { hi: 'वह आज नहीं आएगा।', sa: 'उनी तेहेञ् बाय हिजुःआ।', domain: 'negation' },
  { hi: 'कृपया वहाँ मत जाओ।', sa: 'दाया काते हाँडे आलोम चालाःआ।', domain: 'negation' },
  { hi: 'मुझे पानी पीना है।', sa: 'इञ् दाः ञूँ सानाञ् काना।', domain: 'modal' },
  { hi: 'क्या आपने खाना खा लिया?', sa: 'आम् चेत् दाकाम जोम केदा?', domain: 'food' },
  { hi: 'माँ घर में खाना पका रही हैं।', sa: 'आयो दो ओड़ाः रे दाकाय इसिनेदा।', domain: 'family' },
  { hi: 'मेरे पिताजी खेत में काम करते हैं।', sa: 'इञ् रेन बाबा दो बाद रे कामी कानाय।', domain: 'rural' },
  { hi: 'हमारे गाँव में एक बड़ा पेड़ और एक नदी है।', sa: 'आले आतो रे मित् माराङ् दारे आर मित् गाडा मेनाःआ।', domain: 'village' },
  { hi: 'दुमका झारखंड की उप-राजधानी है।', sa: 'दुमका दो झारखंड रेयाः उप-राजधानी काना।', domain: 'santhal_pargana' },
  { hi: 'संताल परगना की धरती पहाड़ों और जंगलों से भरी है।', sa: 'संताल परगना रेयाः ओत हासा दो बुरु आर बिर ते पेरेज आकाना।', domain: 'santhal_pargana' },
  { hi: 'आज बहुत गर्मी है, शायद शाम को बारिश होगी।', sa: 'तेहेञ् आडी उदगार काना, पासेच् आयुब् सेत् दाः जाड़ीया।', domain: 'weather' },
  { hi: 'कल शाम को हम सब बाज़ार गए थे।', sa: 'होला आयुब् आले जोतो होड़ हाट तेले चालाव लेन ताहेँकाना।', domain: 'past' },
  { hi: 'थोड़ा धीरे बोलिए, मैं समझ नहीं पा रहा हूँ।', sa: 'का़टिच् बा़य-बा़यते रोड़ मे, इञ् बाञ् बुझा़व दाड़ेयाः काना।', domain: 'communication' },
  { hi: 'यह काम कल तक पूरा करना होगा।', sa: 'नोआ कामी दो गापा हाबिच् पुरा़व हुयुःआ।', domain: 'admin' },
  { hi: 'मुखिया जी ने गाँव की बैठक बुलाई है।', sa: 'मांझी गोमके दो आतो रेयाः दुड़ुब ए होहो आकादा।', domain: 'admin' },
  { hi: 'मुझे बुखार है, मुझे दवा चाहिए।', sa: 'इञ् रुवाः कानाञ्, इञ् लागित् रान लाकती काना।', domain: 'health' },
  { hi: 'कृपया मेरी मदद कीजिए।', sa: 'दाया काते इञ् गोड़ोवाञ् पे।', domain: 'help' },
  { hi: 'यहाँ आइए और बैठिए।', sa: 'नोडे हिजुः पे आर दुड़ुब् पे।', domain: 'imperative' },
  { hi: 'तुम्हारे घर में कितने लोग हैं?', sa: 'आमाः ओड़ाः रे तिनाः होड़ मेनाःकोआ?', domain: 'family' }
];

// Build fast lookup maps once at module load
const HI_TO_SA_MAP = new Map<string, string>();
const SA_TO_HI_MAP = new Map<string, string>();

for (const entry of SANTHAL_PARGANA_LEXICON) {
  for (const h of entry.hi) {
    const k = h.trim().toLowerCase();
    if (!HI_TO_SA_MAP.has(k)) HI_TO_SA_MAP.set(k, entry.sa);
  }
  const primaryHi = entry.hi[0];
  const saKeys = [entry.sa, ...(entry.saVariants || [])];
  for (const s of saKeys) {
    const sk = s.trim().toLowerCase();
    if (!SA_TO_HI_MAP.has(sk)) SA_TO_HI_MAP.set(sk, primaryHi);
    const noNukta = sk.replace(/़/g, '');
    if (!SA_TO_HI_MAP.has(noNukta)) SA_TO_HI_MAP.set(noNukta, primaryHi);
    const noHalant = noNukta.replace(/्/g, '');
    if (noHalant.length >= 2 && !SA_TO_HI_MAP.has(noHalant)) SA_TO_HI_MAP.set(noHalant, primaryHi);
  }
}

export function lookupSanthalParganaExact(term: string, direction: 'hi_to_sa' | 'sa_to_hi'): string | null {
  const clean = (term || '').trim().toLowerCase().replace(/[।.,!?;:"'“”‘’]+$/g, '');
  if (!clean) return null;
  if (direction === 'hi_to_sa') {
    return HI_TO_SA_MAP.get(clean) || HI_TO_SA_MAP.get(clean.replace(/़/g, '')) || null;
  }
  return (
    SA_TO_HI_MAP.get(clean) ||
    SA_TO_HI_MAP.get(clean.replace(/़/g, '')) ||
    SA_TO_HI_MAP.get(clean.replace(/[़्]/g, '')) ||
    null
  );
}

// ============================================================================
// 3. HIGH-PRECISION LANGUAGE DETECTOR (SANTHAL PARGANA SANTALI vs HINDI vs EN)
// ============================================================================

const SANTALI_DEVA_STRONG_WORDS = new Set([
  'जोहार', 'इञ्', 'इञ', 'ईञ', 'आम्', 'आले', 'अले', 'आबो', 'आबोन', 'आपे', 'आलिञ्', 'आलिञ', 'आलाङ्', 'आलाङ', 'आबेन',
  'उनी', 'उनि', 'उनकु', 'उनकिन', 'नोआ', 'नोवा', 'ओना', 'ओका', 'ओकोय', 'ओकोई', 'ओकारे', 'ओकाते', 'ओकाखोन', 'ओकाटाः',
  'चेत्', 'चेत', 'चेद', 'चेद्', 'चेदाः', 'चेदाक्', 'चेदाक', 'चेलेका', 'चिलेका', 'तिस', 'तिनाः', 'तिनाक्', 'तिनाक',
  'काना', 'कानाञ्', 'कानाञ', 'कानाम', 'कानाय', 'कानाले', 'कानाको', 'कानाबो', 'कानापे', 'कानाकिन',
  'ताहेँकाना', 'ताहेकाना', 'ताहेना', 'ताहेन',
  'मेनाः', 'मेनाःआ', 'मेनाक्', 'मेनाक', 'मेनाया', 'मेनाञा', 'मेनामा', 'मेनामेया', 'मेनापेया', 'मेनाःकोआ', 'मेनाकोआ',
  'बानुः', 'बानुःआ', 'बानुक्', 'बानुक', 'हुयुः', 'हुयुःआ', 'हुयुक्', 'हुयुक',
  'दाः', 'दाक्', 'ओड़ाः', 'ओड़ाक्', 'ओड़ाक', 'सेताः', 'सेताक्', 'आयुब्', 'आयुब', 'ञिंदा', 'तेहेञ्', 'तेहेञ', 'तेहेन', 'गापा', 'होला', 'नितोः', 'नितोक्',
  'चालाः', 'चालाक्', 'चालाक', 'चालाःआ', 'चालागा', 'सेनोः', 'सेनोक्', 'हिजुः', 'हिजुक्', 'हिजुक', 'हेच्',
  'जोम्', 'जोम', 'जोमेदा', 'ञूँ', 'ञूँएदा', 'ञेल', 'ञेलेदा', 'आंजोम', 'रोड़', 'रोड़ेदा', 'रोपोड़', 'पाढ़हाव', 'ओल', 'ओलेदा',
  'चिका', 'चिकायेदा', 'चेकायेदा', 'बेनाव', 'हाताव', 'किरिञ्', 'आखरिञ्', 'दुड़ुब्', 'दुड़ुब', 'दुड़ुप्', 'गितीच्', 'गितिच्', 'बेरेत्', 'एनेच्', 'सेरेञ्',
  'दाड़ेयाः', 'दाड़ेयाःआ', 'दाड़ेयाक्', 'लाकती', 'सानाञ्', 'सानाम्', 'बाडाय', 'बाडाया', 'बाडायोः', 'बुझा़व', 'बुझाव',
  'बाञ्', 'बाञ', 'बाम', 'बाय', 'बाले', 'बाको', 'बाबो', 'बापे', 'बाङ्', 'बाङ', 'बांग', 'आलो', 'आलोम', 'आलोपे',
  'इञाः', 'इञाक्', 'आमाः', 'आमाक्', 'उनीयाः', 'उनियाः', 'आलेयाः', 'आबोवाः', 'आपेयाः', 'उनकुवाः', 'रेयाः', 'रेयाक्', 'रेआक्', 'रेन', 'रेन्',
  'खोन', 'ठेन्', 'ठेन', 'लागित्', 'लागित', 'साँव', 'साँवते', 'तुलुच्', 'हाबिच्', 'मेनखान', 'ओनाते', 'आरबाङ्', 'जेमोन',
  'आडी', 'आ़डी', 'अडी', 'नापाय', 'चोरोक', 'बाड़िच्', 'बाड़िज', 'माराङ्', 'माराङ', 'मरांग', 'हुडिञ्', 'हुडिञ', 'हुडिन', 'का़टिच्', 'जोतो', 'सानाम',
  'होड़', 'गिदरा़', 'गिदरा', 'कोड़ा', 'कुड़ी', 'आयो', 'मायजीउ', 'गाते', 'पेड़ा', 'मांझी', 'गोमके', 'माचेत्', 'चासी', 'इतुल',
  'आतो', 'आतु', 'दिसोम', 'दिशोम', 'बुरु', 'बिर', 'बीर', 'दारे', 'साकाम', 'बाहा', 'गाडा', 'दाका', 'उतु', 'होड़ो', 'चावले', 'तोवा', 'सेंगेल', 'सेरमा', 'इपिल', 'चांदो', 'सिंगी',
  'ञुतुम', 'काथा', 'पा़रसी', 'पुथी', 'कागोज्', 'ओकतो', 'दिनाम', 'जावगे', 'नोडे', 'हाँडे', 'ओँडे', 'रेंगेच्', 'तेताङ', 'रुवा', 'रान', 'उदगार', 'राबाङ', 'सिटुङ'
]);

const SANTALI_DEVA_MORPH_REGEXES: RegExp[] = [
  /[\u0900-\u097F]+(?:एदा|एदाञ्?|एदाम|एदाय|एदाले|एदाको|एत्\s*काना|केदा|केदाञ्?|केदाम|केदाय|केदाको|आकादा|आकाना|एनाय|एनाको|ओः\s*काना|ओःआ|ताहेँकाना|ताहेकाना)(?![\u0900-\u097F])/u,
  /(?<![\u0900-\u097F])(?:ते|रे|दो|खोन|बा|आलो)(?:ञ्?|म|य|ए|ले|बो|बोन|पे|को|किन|बेन)(?![\u0900-\u097F])/u,
  /(?<![\u0900-\u097F])[\u0900-\u097F]+(?:कोवाः|कोवाक्|कोरेन|कोरे|कोते|कोखोन|रेयाः|रेयाक्|रेआक्|आः|आक्)(?![\u0900-\u097F])/u,
  /[ञङ]्|दाः|ओड़ाः|मेनाः|बानुः|चालाः|हिजुः|सेनोः/u
];

const HINDI_STRONG_WORDS = new Set([
  'है', 'हैं', 'हूँ', 'हुँ', 'हो', 'था', 'थी', 'थे', 'थीं', 'रहा', 'रही', 'रहे',
  'करता', 'करती', 'करते', 'किया', 'किये', 'किए', 'करेंगे', 'करेगा', 'करेगी',
  'गया', 'गई', 'गए', 'गये', 'जाता', 'जाती', 'जाते', 'जाएगा', 'जाएंगे', 'आया', 'आई', 'आए',
  'चाहिए', 'चाहिये', 'सकता', 'सकती', 'सकते', 'होगा', 'होगी', 'होंगे', 'होता', 'होती', 'होते',
  'मैं', 'मैंने', 'मुझे', 'मेरा', 'मेरी', 'मेरे', 'तुम', 'तुम्हारा', 'तुम्हारी', 'आप', 'आपका', 'आपकी', 'हम', 'हमारा', 'हमारी',
  'वह', 'उसका', 'उसकी', 'उसके', 'यह', 'इसका', 'इसकी', 'इसके', 'वे', 'उनका', 'उनकी',
  'क्या', 'कहाँ', 'कहां', 'कैसे', 'कैसा', 'कैसी', 'क्यों', 'कौन', 'कितना', 'कितनी', 'कितने', 'कब',
  'में', 'का', 'की', 'के', 'से', 'पर', 'ने', 'को', 'और', 'लेकिन', 'क्योंकि', 'इसलिए', 'अगर', 'यदि', 'नहीं', 'बहुत', 'अच्छा', 'अच्छी'
]);

const SANTALI_ROMAN_STRONG_WORDS = new Set([
  'johar', 'cheleka', 'chileka', 'menama', 'menana', 'menaya', 'menak', 'banuk', 'kanan', 'kanam', 'kanay', 'kanale', 'kanako',
  'tahekana', 'tahena', 'chalak', 'hijuk', 'senok', 'okate', 'okare', 'okoy', 'okoi', 'chet', 'chedak', 'tinak', 'nutum', 'nyutum',
  'orak', 'daka', 'utu', 'hor', 'ato', 'atu', 'disom', 'dishom', 'buru', 'bir', 'dare', 'gada', 'sengel', 'serma', 'chando', 'ipil',
  'tehen', 'gapa', 'hola', 'setak', 'ayub', 'ayup', 'ninda', 'nitok', 'adi', 'napay', 'marang', 'hudin', 'joto', 'sanam', 'katha',
  'parsi', 'puthi', 'machet', 'gidra', 'kora', 'kuri', 'ayo', 'boyha', 'misra', 'gate', 'pera', 'manjhi', 'gomke', 'bain', 'bam',
  'bay', 'bale', 'bako', 'bang', 'alo', 'alom', 'alope', 'dareyak', 'lakti', 'sanan', 'baday', 'bujhaw', 'chikayeda', 'jomedan',
  'oledan', 'roredan', 'neledan', 'parhaokan', 'reak', 'reyak', 'khon', 'then', 'lagit', 'sanwte', 'menkhan', 'onate'
]);

export function detectInputLanguage(rawText: string): LanguageDetectionResult {
  const text = (rawText || '').trim();
  if (!text) {
    return { language: 'hindi', isSantali: false, confidence: 0.5, matchedSignals: [] };
  }

  // 1. Ol Chiki Unicode block -> 100% Santali
  if (hasOlChiki(text)) {
    return { language: 'santali_olchiki', isSantali: true, confidence: 0.99, matchedSignals: ['ol_chiki_script'] };
  }

  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  const hasLatin = /[a-zA-Z]/.test(text);

  if (hasDevanagari) {
    const tokens = text
      .replace(/[।.,!?:;"'“”‘’()[\]{}—–\-/|\\]+/g, ' ')
      .split(/\s+/)
      .map(t => t.trim())
      .filter(Boolean);

    let santaliScore = 0;
    let hindiScore = 0;
    const matchedSignals: string[] = [];

    for (const tok of tokens) {
      const noNukta = tok.replace(/़/g, '');
      if (SANTALI_DEVA_STRONG_WORDS.has(tok) || SANTALI_DEVA_STRONG_WORDS.has(noNukta)) {
        santaliScore += 3;
        matchedSignals.push(`sa_word:${tok}`);
      } else if (SA_TO_HI_MAP.has(tok.toLowerCase()) && !HINDI_STRONG_WORDS.has(tok)) {
        santaliScore += 2;
        matchedSignals.push(`sa_lex:${tok}`);
      }

      if (HINDI_STRONG_WORDS.has(tok)) {
        hindiScore += 2.5;
        matchedSignals.push(`hi_word:${tok}`);
      }
    }

    for (const rx of SANTALI_DEVA_MORPH_REGEXES) {
      if (rx.test(text)) {
        santaliScore += 3;
        matchedSignals.push('sa_morph');
      }
    }

    // Special disambiguator: Santali 'को' (plural) / 'ते' / 'रे' / 'दो' appear with Santali nouns/verbs,
    // whereas Hindi uses 'है/हैं/था/रहा/में/का/की/के'
    if (santaliScore > hindiScore && santaliScore >= 2) {
      const total = santaliScore + hindiScore;
      return {
        language: 'santali_deva',
        isSantali: true,
        confidence: Math.min(0.99, Math.max(0.65, santaliScore / Math.max(1, total))),
        matchedSignals
      };
    }

    return {
      language: 'hindi',
      isSantali: false,
      confidence: hindiScore > 0 ? Math.min(0.98, 0.6 + hindiScore * 0.08) : 0.7,
      matchedSignals
    };
  }

  if (hasLatin) {
    const words = text
      .toLowerCase()
      .replace(/[^a-z'\s]/g, ' ')
      .split(/\s+/)
      .filter(Boolean);

    let saRomScore = 0;
    const signals: string[] = [];
    for (const w of words) {
      const clean = w.replace(/'/g, '');
      if (SANTALI_ROMAN_STRONG_WORDS.has(clean)) {
        saRomScore += 3;
        signals.push(`sa_rom:${w}`);
      } else if (/^(?:in|am|uni|ale|abo|ape|unku|noa|ona|do|re|te|ko|kana|me|pe)$/.test(clean)) {
        saRomScore += 1;
      }
    }

    if (saRomScore >= 3 || (words.length <= 2 && saRomScore >= 2)) {
      return {
        language: 'santali_roman',
        isSantali: true,
        confidence: Math.min(0.95, 0.6 + saRomScore * 0.08),
        matchedSignals: signals
      };
    }

    return { language: 'english', isSantali: false, confidence: 0.85, matchedSignals: ['latin_english'] };
  }

  return { language: 'hindi', isSantali: false, confidence: 0.5, matchedSignals: [] };
}

export interface SanthalParganaDirectionResolution {
  /** Final source language label to carry into the translation pipeline. */
  effectiveSourceLang: string;
  /** Final target language label to carry into the translation pipeline. */
  effectiveTargetLang: string;
  /** Whether the resolved target is Santhal Pargana Santali (vs. Hindi). */
  isTargetSantali: boolean;
  /** The underlying language detection used to make the decision, for logging/telemetry. */
  langDetection: LanguageDetectionResult;
}

/**
 * SINGLE SOURCE OF TRUTH for "auto-detect + safe direction" resolution, used identically by
 * the client hybrid pipeline (`hybridTranslationRouter.ts`) and the server REST/stream
 * endpoints (`server.ts`). Previously this exact heuristic (plus its "never translate Santali
 * into Santali" and "same-script Ol Chiki<->Ol Chiki is actually a Hindi request" guards) was
 * duplicated independently in both places, risking silent drift if one side's fix wasn't
 * mirrored to the other — the direction two different request paths resolve for the SAME
 * input text must always agree, or a user gets a different translation depending on which
 * endpoint happened to serve their request.
 *
 * Rules (in order):
 * 1. Auto-detected source + Santali input + Santali target requested -> flip target to Hindi
 *    (translating Santali into Santali would otherwise corrupt the input).
 * 2. Auto-detected source otherwise resolves to the detected language (Santali/English/Hindi).
 * 3. Explicit Santali source + Santali target, where source and target scripts are the SAME
 *    (both Devanagari or both Ol Chiki) -> flip target to Hindi (there is no script conversion
 *    to do, so a same-script "Santali -> Santali" request is actually "Santali -> Hindi").
 *    A genuine Devanagari<->Ol Chiki script-conversion request is left alone.
 */
export function resolveSanthalParganaDirection(
  rawText: string,
  sourceLang: string | undefined,
  targetLang: string | undefined
): SanthalParganaDirectionResolution {
  const trimmed = (rawText || '').trim();
  const langDetection = detectInputLanguage(trimmed);
  const srcLower = (sourceLang || 'auto detect').toLowerCase();
  const tgtLower = (targetLang || '').toLowerCase();
  const isAutoSource = !srcLower || srcLower.includes('auto');

  let effectiveSourceLang = sourceLang || 'auto detect';
  let effectiveTargetLang = targetLang || '';
  let isTargetSantali = tgtLower.includes('santali');

  if (isAutoSource) {
    if (langDetection.isSantali) {
      effectiveSourceLang =
        langDetection.language === 'santali_olchiki'
          ? 'Santali (Ol Chiki)'
          : 'Santali (Devanagari)';
      if (isTargetSantali) {
        effectiveTargetLang = 'Hindi';
        isTargetSantali = false;
      }
    } else if (langDetection.language === 'english') {
      effectiveSourceLang = 'English';
    } else {
      effectiveSourceLang = 'Hindi';
    }
  } else if (srcLower.includes('santali') && isTargetSantali) {
    const srcWantsOlChiki = /ol\s*chiki|ᱚᱞ\s*ᱪᱤᱠᱤ/i.test(sourceLang || '') || hasOlChiki(trimmed);
    const tgtWantsOlChiki = /ol\s*chiki|ᱚᱞ\s*ᱪᱤᱠᱤ/i.test(targetLang || '');
    if (srcWantsOlChiki === tgtWantsOlChiki) {
      effectiveTargetLang = 'Hindi';
      isTargetSantali = false;
    }
  }

  return { effectiveSourceLang, effectiveTargetLang, isTargetSantali, langDetection };
}

// ============================================================================
// 4. SANTHAL PARGANA COLLOQUIAL MORPHOLOGY & CLITIC DECODER (FOR SANTALI INPUT)
// ============================================================================

const PREVERBAL_CLITIC_GLOSS: Record<string, string> = {
  'ञ्': 'मैं (1sg subject clitic)',
  'ञ': 'मैं (1sg subject clitic)',
  'न': 'मैं (1sg colloquial)',
  'म': 'तुम (2sg subject clitic)',
  'म्': 'तुम (2sg subject clitic)',
  'य': 'वह (3sg animate subject clitic)',
  'ए': 'वह (3sg animate subject clitic)',
  'ले': 'हम लोग (1pl excl subject clitic)',
  'बो': 'हम सब (1pl incl subject clitic)',
  'बोन': 'हम सब (1pl incl subject clitic)',
  'पे': 'आप लोग / तुम लोग (2pl subject clitic)',
  'को': 'वे लोग / बहुवचन (3pl subject clitic)',
  'किन': 'वे दोनों (3du subject clitic)',
  'बेन': 'तुम दोनों / आप (2du subject clitic)',
  'लिञ्': 'हम दोनों excl (1du excl)',
  'लाङ्': 'हम दोनों incl (1du incl)'
};

/**
 * Extracts explicit morphological & lexical hints from written Santhal Pargana Santali
 * (including colloquial Dumka/Deoghar/Godda/Pakur/Sahibganj/Jamtara mobile spellings)
 * so Gemini 4 Flash decodes every clitic, negative form, and root with 100% accuracy.
 */
export function buildSanthalParganaUnderstandingHints(santaliInput: string): string {
  const deva = hasOlChiki(santaliInput) ? olChikiToDevanagari(santaliInput) : santaliInput.trim();
  if (!deva) return '';

  const tokens = deva
    .replace(/[।.,!?:;"'“”‘’()[\]{}—–\-/|\\]+/g, ' ')
    .split(/\s+/)
    .map(t => t.trim())
    .filter(Boolean);

  const hints: string[] = [];
  const seen = new Set<string>();

  for (const tok of tokens) {
    if (seen.has(tok)) continue;
    seen.add(tok);

    // 1. Direct Santhal Pargana lexicon match
    const lexHit = lookupSanthalParganaExact(tok, 'sa_to_hi');
    if (lexHit) {
      hints.push(`"${tok}" = ${lexHit}`);
      continue;
    }

    // 2. Negative + subject clitic (बाञ्/बाञ/बाम/बाय/बाले/बाको/बाबो/बापे)
    const negMatch = tok.match(/^बा(ञ्|ञ|म|म्|य|ए|ले|बो|बोन|पे|को|किन|बेन|लिञ्|लाङ्)$/);
    if (negMatch) {
      hints.push(`"${tok}" = नहीं + ${PREVERBAL_CLITIC_GLOSS[negMatch[1]] || negMatch[1]} (negative subject clitic)`);
      continue;
    }

    // 3. Prohibitive आलो + subject clitic (आलोम / आलोपे / आलोबेन)
    const prohMatch = tok.match(/^आलो(म|म्|पे|बेन|को|बो|बोन)$/);
    if (prohMatch) {
      hints.push(`"${tok}" = मत + ${PREVERBAL_CLITIC_GLOSS[prohMatch[1]] || prohMatch[1]} (prohibitive)`);
      continue;
    }

    // 4. Pre-verbal postposition/question + subject clitic (तेञ/तेम/तेको/रेञ/रेको/ओकातेम/चेत्एम)
    const preClitic = tok.match(/^(ते|रे|दो|खोन|ओकाते|ओकारे|चेलेका|दाका|पुथी|संताली|आयो|बाबा)(ञ्|ञ|म|म्|य|ए|ले|बो|बोन|पे|को|किन|बेन)$/);
    if (preClitic) {
      const baseMeaning = lookupSanthalParganaExact(preClitic[1], 'sa_to_hi') || preClitic[1];
      hints.push(`"${tok}" = ${preClitic[1]} (${baseMeaning}) + subject clitic -${preClitic[2]} (${PREVERBAL_CLITIC_GLOSS[preClitic[2]] || preClitic[2]})`);
      continue;
    }

    // 5. Inflected verb endings (-एदा, -केदा, -आकादा, -आकाना, -काना, -एना, -दाड़ेयाः)
    const verbMatch = tok.match(/^([\u0900-\u097F]{2,}?)(एदा|केदा|आकादा|आकाना|काना|एना|ओःआ|आ)(ञ्|ञ|म|म्|य|ए|ले|बो|बोन|पे|को|किन|बेन)?$/);
    if (verbMatch) {
      const rootGuess = verbMatch[1];
      const tenseSuffix = verbMatch[2];
      const clitic = verbMatch[3] || '';
      const rootHi = lookupSanthalParganaExact(rootGuess, 'sa_to_hi') || lookupSanthalParganaExact(rootGuess + '्', 'sa_to_hi');
      if (rootHi) {
        const tenseDesc: Record<string, string> = {
          'एदा': 'present continuous/active',
          'केदा': 'simple past active',
          'आकादा': 'present perfect active',
          'आकाना': 'present perfect middle/intransitive',
          'काना': 'present continuous/copula',
          'एना': 'simple past intransitive/middle',
          'ओःआ': 'future/habitual passive/middle',
          'आ': 'future/habitual'
        };
        const cliticDesc = clitic ? ` + subject [${PREVERBAL_CLITIC_GLOSS[clitic] || clitic}]` : '';
        hints.push(`"${tok}" = root "${rootGuess}" (${rootHi}) + ${tenseDesc[tenseSuffix] || tenseSuffix}${cliticDesc}`);
      }
    }
  }

  return hints.slice(0, 20).join('\n- ');
}

// ============================================================================
// 5. STAGE-1 SANTHAL PARGANA RAG EXTRACTOR (GLOSSARY + FEW-SHOT SENTENCES)
// ============================================================================

export function extractSanthalParganaRagContext(
  sourceText: string,
  direction: 'hi_to_sa' | 'sa_to_hi',
  maxGlossary: number = 18,
  maxExamples: number = 5
): { glossaryLines: string[]; exampleLines: string[]; matchedCount: number } {
  const normalized = hasOlChiki(sourceText) ? olChikiToDevanagari(sourceText) : (sourceText || '').trim();
  if (!normalized) return { glossaryLines: [], exampleLines: [], matchedCount: 0 };

  const tokens = normalized
    .replace(/[।.,!?:;"'“”‘’()[\]{}—–\-/|\\]+/g, ' ')
    .split(/\s+/)
    .map(t => t.trim())
    .filter(Boolean);

  const glossaryLines: string[] = [];
  const seenTerms = new Set<string>();

  // 1. Multi-word n-grams (3-grams, 2-grams) then 1-grams from our verified Santhal Pargana lexicon
  for (let n = 3; n >= 1; n--) {
    for (let i = 0; i <= tokens.length - n; i++) {
      if (glossaryLines.length >= maxGlossary) break;
      const phrase = tokens.slice(i, i + n).join(' ');
      if (seenTerms.has(phrase)) continue;

      const hit = lookupSanthalParganaExact(phrase, direction);
      if (hit && hit !== phrase) {
        seenTerms.add(phrase);
        glossaryLines.push(
          direction === 'hi_to_sa'
            ? `- "${phrase}" => "${hit}" (Ol Chiki: "${devanagariToOlChiki(hit)}")`
            : `- "${phrase}" => "${hit}"`
        );
        continue;
      }

      // Hindi oblique/plural root recovery for 1-grams
      if (n === 1 && direction === 'hi_to_sa') {
        const clean = phrase.replace(/़/g, '');
        const roots: string[] = [];
        if (clean.endsWith('ियों') && clean.length > 4) roots.push(clean.slice(0, -4) + 'ी');
        if (clean.endsWith('ों') && clean.length > 3) roots.push(clean.slice(0, -2), clean.slice(0, -2) + 'ा');
        if ((clean.endsWith('याँ') || clean.endsWith('यां')) && clean.length > 4) roots.push(clean.slice(0, -3).replace(/ि$/, 'ी'));
        if ((clean.endsWith('एँ') || clean.endsWith('एं')) && clean.length > 3) roots.push(clean.slice(0, -2));
        for (const r of roots) {
          const rHit = lookupSanthalParganaExact(r, 'hi_to_sa');
          if (rHit) {
            seenTerms.add(phrase);
            const pluralForm = rHit.endsWith(' को') ? rHit : `${rHit} को`;
            glossaryLines.push(`- "${phrase}" => "${pluralForm}" (plural of "${rHit}")`);
            break;
          }
        }
      }
    }
  }

  // 2. Rank authentic Santhal Pargana parallel sentences by token overlap
  const tokenSet = new Set(tokens.map(t => t.toLowerCase().replace(/़/g, '')));
  const scored = SANTHAL_PARGANA_PARALLEL_SENTENCES.map(pair => {
    const compareText = direction === 'hi_to_sa' ? pair.hi : pair.sa;
    const pairTokens = compareText
      .replace(/[।.,!?:;]+/g, ' ')
      .split(/\s+/)
      .map(t => t.toLowerCase().replace(/़/g, ''))
      .filter(Boolean);
    let overlap = 0;
    for (const pt of pairTokens) {
      if (tokenSet.has(pt)) overlap += 2;
      else if (pt.length >= 3 && Array.from(tokenSet).some(qt => qt.startsWith(pt.slice(0, 3)) || pt.startsWith(qt.slice(0, 3)))) {
        overlap += 0.5;
      }
    }
    return { pair, overlap };
  })
    .filter(x => x.overlap > 0)
    .sort((a, b) => b.overlap - a.overlap)
    .slice(0, maxExamples);

  // Always provide at least 3 canonical Santhal Pargana syntactic anchors even when lexical overlap is low
  const finalPairs = scored.length >= 2
    ? scored.map(s => s.pair)
    : SANTHAL_PARGANA_PARALLEL_SENTENCES.slice(0, 3);

  const exampleLines = finalPairs.map(p =>
    direction === 'hi_to_sa'
      ? `- Hindi: "${p.hi}" => Santhal Pargana Santali: "${p.sa}"`
      : `- Santhal Pargana Santali: "${p.sa}" => Hindi: "${p.hi}"`
  );

  return {
    glossaryLines,
    exampleLines,
    matchedCount: glossaryLines.length + exampleLines.length
  };
}

// ============================================================================
// 6. UNIFIED, CONTRADICTION-FREE SANTHAL PARGANA SYSTEM PROMPTS
// ============================================================================

export function buildUnifiedSanthalParganaSystemInstruction(
  direction: 'hi_to_sa' | 'sa_to_hi',
  options?: { tone?: string; mode?: string }
): string {
  const tone = options?.tone || 'formal';
  const mode = options?.mode || 'fast';

  if (direction === 'hi_to_sa') {
    return `You are the Master Santhal Pargana (Utrahi) Santali Linguist & Translator for BHASHA DEEP-Neo.
Your expertise is authentic Santali spoken and written across Santhal Pargana (Dumka, Deoghar, Jamtara, Godda, Pakur, Sahibganj — Utrahi / Northern Standard, aligned with Pandit Dr. Doman Sahu 'Sameer', Bodding, and Skrefsrud).

${getDomanSahuSameerPromptDirectives()}

CORE TRANSLATION MANDATES (ZERO COMPROMISE):
1. AUTHENTIC SANTHAL PARGANA VOCABULARY (NO HINDI WORD BORROWING WHEN A SANTALI WORD EXISTS):
   - Always use native Santhal Pargana Munda words: दाक् (पानी), ओड़ाक् (घर), आतो (गाँव), दिशोम (देश/क्षेत्र), ओत हासा (भूमि/धरती), बुरु (पहाड़), बिर (जंगल), दारे (पेड़), गाडा (नदी), होड़ (आदमी/लोग), गिदरा़ (बच्चा), कोड़ा (लड़का), कुड़ी (लड़की), आयो (माँ), बाबा (पिता), गाते (दोस्त), पेड़ा (मेहमान), माचेत् (शिक्षक), इतुल ओड़ाक् (विद्यालय), पुथी (किताब), कामी (काम), काथा (बात), पा़रसी (भाषा), ञुतुम (नाम), दाका (खाना), उतु (सब्जी), तेहेञ् (आज), होला (बीता कल), गापा (आने वाला कल), नितोक् (अभी), सेताक् (सुबह), आयुब् (शाम), ञिंदा (रात), आडी (बहुत), नापाय (अच्छा), बाड़िच् (बुरा/गलत), माराङ् (बड़ा), हुडिञ् (छोटा), जोतो (सभी), एटाक् (दूसरा), रासका (खुश), रेंगेच् (भूख), तेताङ (प्यास), रुवा (बुखार), रान (दवा), सारहाव (धन्यवाद), जोहार (नमस्ते).
   - Never leave Hindi function words or verbs in Santali output (NEVER leave है, हैं, हूँ, था, थी, थे, रहा, रही, रहे, चाहिए, सकता, होगा, सबसे, इसमें, जो, और, लेकिन, क्योंकि, नहीं, मत, का, की, के, में, से, पर).
   - Strip Hindi oblique plural -ों/-ियों and use Santali plural "को" BEFORE postpositions (e.g., "मंदिरों की" -> "बोंगा थान कोवाक्", "बच्चों के लिए" -> "गिदरा़ को लागित्", "पहाड़ियों में" -> "बुरु को रे").

2. STRICT SANTHAL PARGANA (UTRAHI) SOV GRAMMAR & MORPHOLOGY:
   - Word Order: strictly Subject + Time/Place + Object + Inflected Verb (SOV).
   - Pronominal Subject Clitics: Attach accurate subject clitics (-ञ् I, -म you-sg, -य/-ए he/she, -लिञ् we-2-excl, -लाङ् we-2-incl, -ले we-excl, -बो/-बोन we-incl, -बेन you-2, -पे you-pl/respect, -किन they-2, -को they-pl) either on the pre-verbal word (natural Santhal Pargana style: "इञ् ओड़ाक् तेञ् चालाक् काना", "आम् ओकातेम चालाक् काना?") OR on the finite verb ("इञ् ओड़ाक् चालाक् कानाञ्").
   - Negative Subject Clitics: Use authentic Munda negated subject forms: बाञ् (मैं नहीं), बाम (तुम नहीं), बाय (वह नहीं), बाले (हम नहीं), बाबो (हम सब नहीं), बापे (आप नहीं), बाको (वे नहीं). Prohibitive: आलोम (मत - sg), आलोपे (मत - pl/respect).
   - Animacy Distinction:
     * Animate (people, animals): उनी/उनकु, possessive -रेन / -कोवाक्, existential मेनाया (is-sg) / मेनाक्कोआ (are-pl) / बानुःया (is not).
     * Inanimate (objects, places): नोआ/ओना, possessive -रेयाक्, existential मेनाक्आ (is/are) / बानुक्आ (is not).
   - Register/Tone: ${tone} | Mode: ${mode}. Preserve all proper nouns, numbers, dates, and facts faithfully.

3. OUTPUT FORMAT:
   Return strictly valid JSON:
   {
     "santali_devanagari": "<100% authentic Santhal Pargana Santali in Devanagari using Doman Sahu Sameer standard>",
     "santali_olchiki": "<exact 1:1 phonetic counterpart in Ol Chiki ᱚᱞ ᱪᱤᱠᱤ>"
   }`;
  }

  return `You are the Master Santhal Pargana (Utrahi) Santali-to-Hindi Linguist & Translator for BHASHA DEEP-Neo.
Your task is to deeply understand ANY Santali text written by speakers from Santhal Pargana (Dumka, Deoghar, Jamtara, Godda, Pakur, Sahibganj) — whether written in:
- Standard Devanagari with visarga (दाः, ओड़ाः, मेनाःआ, चालाः, रेयाः)
- Doman Sahu 'Sameer' / Bodding checked-stop Devanagari (दाक्, ओड़ाक्, मेनाक्आ, चालाक्, रेयाक्, अकादा)
- Informal / mobile-typed Santhal Pargana Devanagari WITHOUT halants/nuktas/special nasals (e.g., इन/इञ = इञ्, आम = आम्, तेहेन = तेहेञ्, बांग/बान = बाङ्, मरांग = माराङ्, हुडिन = हुडिञ्, चेत/चेद = चेत्, चालाक = चालाः, हिजुक = हिजुः, ताहेकाना = ताहेँकाना, चिलेका = चेलेका, चिकायेदा = कर रहा है, नेल = देखना, नुतुम = नाम)
- Ol Chiki script (ᱚᱞ ᱪᱤᱠᱤ)
- Romanized Santali (e.g., "Am okate chalak kana?", "In do Dumka ren tahena")

CRITICAL SANTHAL PARGANA DECODING RULES:
1. DECODE PRE-VERBAL & NEGATIVE SUBJECT CLITICS ACCURATELY:
   - Pre-verbal clitics attached to postpositions/nouns/questions show WHO is doing the action:
     * तेञ् / रेञ् / दोञ् -> मैं (I) — e.g., "ओड़ाः तेञ् चालाः काना" = "मैं घर जा रहा हूँ"
     * तेम / रेम / ओकातेम / चेत् एम -> तुम/आप (You) — e.g., "ओकातेम चालाः काना?" = "तुम कहाँ जा रहे हो?"
     * तेको / रेको / दोको -> वे लोग (They) — e.g., "हाट तेको चालाव आकाना" = "वे बाज़ार गए हैं"
     * तेले / दाका ले -> हम लोग (We excl.) | तेबो / तेबोन -> हम सब (We incl.) | तेपे -> आप लोग (You pl.)
   - Negative subject clitics: बाञ् (मैं नहीं), बाम (तुम नहीं), बाय (वह नहीं), बाले (हम नहीं), बाबो (हम सब नहीं), बापे (आप नहीं), बाको (वे नहीं).
     * Example: "इञ् बाञ् बाडाया" = "मैं नहीं जानता", "उनी बाय हिजुःआ" = "वह नहीं आएगा", "बाम बुझा़वेदा?" = "क्या तुम नहीं समझ रहे हो?"
   - Prohibitive: आलोम = मत (तुम), आलोपे = मत (आप लोग).
2. DECODE SANTHAL PARGANA TENSE, ASPECT & MODALS:
   - -एदा / -एत् काना / काना = वर्तमान अपूर्ण (कर रहा है / जा रहा है)
   - -केदा / -एना = सामान्य भूतकाल (किया / गया)
   - -आकादा / -आकाना = पूर्ण वर्तमान (कर लिया है / आ गया है)
   - -ताहेँकाना / -ताहेकाना = भूतकाल (था / रहा था)
   - -आ = भविष्यत् या सामान्य आदत (जाएगा / करता है)
   - दाड़ेयाःआ = सकता है (can), लाकती काना = चाहिए (should/need), सानाञ् काना = मेरा मन है / मैं चाहता हूँ (want), हुयुःआ = होगा / करना पड़ेगा (must/will happen).
3. PRODUCE 100% NATURAL, FLUENT, IDIOMATIC STANDARD HINDI:
   - Match gender/number/politeness naturally in Hindi.
   - NEVER leave untranslated Santali words or particles (दो, को, रेयाः, रेन, खोन, ठेन्, लागित्, काना, मेनाःआ, ताहेँकाना, ओड़ाः, दाः, बुरु, बिर, आतो, गिदरा़, होड़) in the Hindi translation.
   - Preserve exact meaning, numbers, names, tone, and punctuation (? for questions, । for statements).

OUTPUT FORMAT:
Return strictly valid JSON:
{
  "hindi_translation": "<100% natural, accurate standard Hindi translation in Devanagari>"
}`;
}
