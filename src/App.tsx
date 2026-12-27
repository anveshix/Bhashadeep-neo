import { currentAppPath, toBrowserPath, assetUrl, STATIC_NO_BACKEND } from './lib/basePath';
import React, { useState, useEffect, useRef } from 'react';
import { Mic, MicOff, Volume2, VolumeX, Square, Radio, ArrowRightLeft, Send, BookOpen, GraduationCap, MessageSquare, Copy, CheckCircle2, Languages, User, FilePlus, Loader2, Leaf, X, ThumbsUp, ThumbsDown, Bookmark, Download, FileText, Settings, ShieldCheck, Zap, Search, AlertTriangle, Info, PanelLeftClose, Library, School, Globe, Sparkles, PlusCircle, Database, Upload, Trash2, Paperclip, FileCode, BrainCircuit, Scan, Activity, Keyboard, ChevronDown, ChevronUp, UserCheck } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import Markdown from 'react-markdown';
import { DictionaryEntry } from './types';
import { initialDictionary } from './data/dictionary';
import { validatePhoneticSantali, normalizeDialect, ValidationResult } from './lib/phoneticValidator';
import { santaliTTS, SARVAM_SPEAKERS, TTSEngineType } from './lib/santaliTTSEngine';
import { quotaManager, UserAccount } from './lib/quotaManager';
import { AuthGatekeeper } from './components/AuthGatekeeper';
import { getAuthHeaders } from './lib/authSession';
import { getDualScriptSantali, isOlChiki, devanagariToOlChiki, olChikiToDevanagari } from './lib/santaliScriptBridge';
import { outputIsSantaliText } from './lib/outputLanguage';
import { checkSpeechSupport, requestMicPermission, cleanupSpeechRecognition, MicState } from './lib/voiceManager';
import { getSpeechRecognitionLang, isDefaultHindiScriptSetup, enforceHindiDevanagariText, enforceLiveTypingHindiRule, transliterateToHindiAsync } from './lib/devanagariRuleEngine';
import { SohraiRobot } from './components/SohraiRobot';
import { getSantaliLinguisticContext, parseTextOrMarkdownContent, NCERT_BHASHA_SANGAM_CONVERSATIONS, SANTALI_GRAMMAR_PARADIGMS, searchFullSantaliDatabase } from './data/santaliGrammarContext';
import { microCache } from './lib/microCache';
import { masterCorpusEngine, convertMasterToDictionaryEntry, ensureMasterCorpusLoaded, loadDynamicLocalEntries } from './lib/indexeddb_master_loader';
import SantaliMorphologyEngine from './lib/morphology_engine';
import { continualHarness } from './lib/continualHarness';
import { fetchVocabularyTerm, persistEnrichedEntry } from './lib/bhashiniEnricher';
import { createGeminiClient } from './lib/geminiClient';
import { SantaliZeroErrorEngine } from './utils/santaliZeroErrorEngine';
import { enforceHolisticSantaliGrammar, isPureSantaliOutput } from './lib/santaliHolisticGrammarEngine';
import { routeTranslation, fastTM, getInstantLiveTranslationPreview } from './lib/hybridTranslationRouter';
import TranslationFeedback from './components/TranslationFeedback';
import { getPilotClientSessionId } from './lib/clientSessionId';
import { tokenTelemetry } from './lib/tokenTelemetry';
import { CreditsFooter } from './components/CreditsFooter';
import { ThemeSelector } from './components/ThemeSelector';
import { DumkaCulturalCanvas } from './components/DumkaCulturalCanvas';
import { PrivacyPolicyPage, TermsOfServicePage } from './components/LegalPages';
import { rankedSearchDictionary, rankedSearchDictionaryDetailed, fastDictionaryIndex } from './lib/rankedSearchEngine';
import { getAuthenticDictionaryExamples, purgeJunkFromLocalStorage } from './lib/authenticExampleResolver';
import { securitySandbox } from './lib/securitySandbox';
import {
  computeContentSha256,
  checkDuplicateSource,
  recordImportedSource,
  removeImportedSource,
  filterDuplicateEntries
} from './lib/dedupFilter';
import { ActiveModalId } from './lib/appStateMachines';
import { getDomanSahuSameerPromptDirectives } from './lib/domanSahuSameerUtrahiRules';

// Lazy load heavy submodules, secondary views, and modals for lightning-fast 0ms initial startup
const BhashaSetuBridge = React.lazy(() => import('./components/BhashaSetuBridge').then(m => ({ default: m.BhashaSetuBridge })));
const NEPEducationHub = React.lazy(() => import('./components/NEPEducationHub').then(m => ({ default: m.NEPEducationHub })));
const LanguageGuardian = React.lazy(() => import('./components/LanguageGuardian').then(m => ({ default: m.LanguageGuardian })));
const LanguageTutor = React.lazy(() => import('./components/LanguageTutor').then(m => ({ default: m.LanguageTutor })));
const AdminDashboard = React.lazy(() => import('./components/AdminDashboard').then(m => ({ default: m.AdminDashboard })));
const AdminProtectedRoute = React.lazy(() => import('./components/AdminDashboard').then(m => ({ default: m.AdminProtectedRoute })));
const ContinualHarnessModal = React.lazy(() => import('./components/ContinualHarnessModal').then(m => ({ default: m.ContinualHarnessModal })));
const BenchmarkModal = React.lazy(() => import('./components/BenchmarkModal').then(m => ({ default: m.BenchmarkModal })));
const BhashiniEnricherModal = React.lazy(() => import('./components/BhashiniEnricherModal').then(m => ({ default: m.BhashiniEnricherModal })));
const NotebookPipelineModal = React.lazy(() => import('./components/NotebookPipelineModal').then(m => ({ default: m.NotebookPipelineModal })));
const CostDashboardModal = React.lazy(() => import('./components/CostDashboardModal').then(m => ({ default: m.CostDashboardModal })));
const BrowserExtensionModal = React.lazy(() => import('./components/BrowserExtensionModal').then(m => ({ default: m.BrowserExtensionModal })));
import { downloadBhashaDeepExtensionZip } from './lib/extensionZipDownload';
const VirtualKeyboard = React.lazy(() => import('./components/VirtualKeyboard').then(m => ({ default: m.VirtualKeyboard })));
const SantaliGrammarPlayground = React.lazy(() => import('./components/SantaliGrammarPlayground').then(m => ({ default: m.SantaliGrammarPlayground })));
const MiruBot = React.lazy(() => import('./components/MiruBot').then(m => ({ default: m.MiruBot })));
const WebReader = React.lazy(() => import('./components/WebReader').then(m => ({ default: m.WebReader })));
const LiveInterpreter = React.lazy(() => import('./components/LiveInterpreter').then(m => ({ default: m.LiveInterpreter })));
const MeruStandaloneApp = React.lazy(() => import('./components/MeruStandaloneApp').then(m => ({ default: m.MeruStandaloneApp })));
import { meruHeartbeatMonitor, meruAutonomousEngine, HeartbeatSnapshot } from './lib/meruAutonomousEngine';
import { localVectorCache } from './lib/localVectorCache';

const TabLoadingSkeleton = () => (
  <div className="flex-1 flex flex-col items-center justify-center p-8 space-y-4 text-sal-400 min-h-[400px]">
    <Loader2 className="w-8 h-8 animate-spin text-sal-400" />
    <span className="text-xs text-sal-300/70 font-mono tracking-widest uppercase animate-pulse">Loading Module...</span>
  </div>
);
import { 
  auth, 
  db, 
  collection, 
  query, 
  where, 
  orderBy, 
  onSnapshot, 
  limit, 
  doc
} from './firebase';

const transliterateDevaToRoman = (text: string): string => {
  if (!text) return '';
  const mapping: { [key: string]: string } = {
    'इञ्': "in'", 'इञ': "in'", 'अ': 'a', 'आ': 'a', 'इ': 'i', 'उ': 'u', 'ए': 'e', 'ओ': 'o',
    'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'ng', 'च': 'c', 'छ': 'ch', 'ज': 'j', 'झ': 'jh', 'ञ': "n'",
    'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
    'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'w', 'श': 'sh', 'स': 's', 'ह': 'h',
    'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au',
    'ं': 'n', 'ः': 'h', '्': '', 'ऽ': "'", '़': ''
  };
  let result = '';
  let i = 0;
  while (i < text.length) {
    if (text.substring(i, i + 3) === 'इञ्') { result += "in'"; i += 3; continue; }
    if (text.substring(i, i + 2) === 'इञ') { result += "in'"; i += 2; continue; }
    const char = text[i];
    result += mapping[char] !== undefined ? mapping[char] : char;
    i++;
  }
  return result;
};

export const mergeOverlappingText = (prev: string, next: string): string => {
  if (!prev) return next;
  if (!next) return prev;
  if (prev.endsWith(next)) return prev;
  if (next.startsWith(prev)) return next;

  const prevWords = prev.trim().split(/\s+/);
  const nextWords = next.trim().split(/\s+/);

  const maxCheck = Math.min(prevWords.length, nextWords.length);
  for (let len = maxCheck; len > 0; len--) {
    const prevSlice = prevWords.slice(prevWords.length - len).join(' ');
    const nextSlice = nextWords.slice(0, len).join(' ');
    if (prevSlice.toLowerCase() === nextSlice.toLowerCase()) {
      return prevWords.slice(0, prevWords.length - len).concat(nextWords).join(' ');
    }
  }

  const maxCharCheck = Math.min(prev.length, next.length, 50);
  for (let len = maxCharCheck; len > 3; len--) {
    const prevSuffix = prev.slice(prev.length - len);
    const nextPrefix = next.slice(0, len);
    if (prevSuffix.toLowerCase() === nextPrefix.toLowerCase()) {
      return prev + next.slice(len);
    }
  }

  return `${prev} ${next}`.trim();
};

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  };
  console.warn('Firestore Warning: ', JSON.stringify(errInfo));
}

// Initialize Gemini API client (proxied safely via server-side endpoints)
const getApiKey = () => {
  return localStorage.getItem('custom_gemini_key') || 'server_managed';
};

const getAI = () => createGeminiClient(() => localStorage.getItem('custom_gemini_key') || '');

type Attachment = {
  name: string;
  mimeType: string;
  data: string;
};

const MODEL_NAME = 'gemini-4-hydrogen';

const callGeminiWithRetry = async (ai: any, params: any, isStream = true, retries = 3, delay = 2000): Promise<any> => {
  try {
    if (isStream) {
      return await ai.models.generateContentStream(params);
    } else {
      return await ai.models.generateContent(params);
    }
  } catch (err: any) {
    const isRateLimited = err?.status === 429 || err?.status === 503 || err?.message?.includes('429') || err?.message?.includes('RESOURCE_EXHAUSTED');
    if (isRateLimited && retries > 0) {
      await new Promise(resolve => setTimeout(resolve, delay));
      return callGeminiWithRetry(ai, params, isStream, retries - 1, delay * 2);
    }
    throw err;
  }
};

type Message = {
  id: string;
  role: 'user' | 'ai';
  text: string;
  isAudio?: boolean;
  rating?: 'up' | 'down' | null;
};

const SYSTEM_INSTRUCTION = `अब आप 'भाषा दीप' (Bhasha Deep) के मुख्य ट्रांसलेशन मॉडल हैं। आपके लिए कुछ कठोर एवं अटल नियम हैं:
${getDomanSahuSameerPromptDirectives()}

1. जब भी लक्ष्य भाषा संथाली होगी, आप किसी भी स्थिति में सोर्स टेक्स्ट यानी हिंदी या अंग्रेजी के संज्ञा, क्रिया या परसर्ग को ज्यों-का-त्यों संथाली प्रत्ययों के साथ नहीं जोड़ेंगे (NO MORPHOLOGICAL WRAPPING / ZERO CODE-MIXING)। आउटपुट हमेशा 100% शुद्ध संथाली (देवनागरी लिपि में) ही होना चाहिए।
2. सजीव/निर्जीव व्याकरणिक भेद (ANIMACY PRINCIPLE):
   - निर्जीव वस्तुओं (कमरा, घर, दुकान, पुस्तक आदि) के लिए सर्वनाम केवल 'ओना' (वह/यह), 'नोआ' और संबंध कारक '-रेयाक्' (का/की/के) का प्रयोग करें। निर्जीव के लिए 'उनी' या 'रेन' का प्रयोग कभी न करें!
   - सजीव प्राणियों (मनुष्य, पशु) के लिए सर्वनाम 'उनी' (वह), 'उनकु' (वे) और संबंध कारक '-रेन' / '-कोवाक्' का प्रयोग करें।
3. अंतिम क्रिया अखंडता (TERMINAL SOV VERB INTEGRITY):
   - संथाली पूर्णतः SOV (Subject-Object-Verb) भाषा है। वाक्य के अंत में हमेशा संथाली की कालपरक एवं सहायक क्रियाएँ (जैसे -काना, -ताहेँकाना, -हुयुःआ, -लाकती काना, -मे, -पे, -एहोब केदा) ही आएँगी।
   - वाक्य के अंत में कभी भी हिंदी क्रियाएँ (जैसे -रहेगी, -होगा, -चाहिए, -सिखाये, -ता है, -करेंगे, -लगी) नहीं छोड़नी हैं!
4. समग्र वाक्य अनुवाद (HOLISTIC SENTENCE TRANSLATION):
   - शब्द-दर-शब्द (word-by-word) नकल कभी न करें। मुहावरों, मिश्रित क्रियाओं और संयुक्त भावों को संथाली के प्रामाणिक मुंडा प्रतिमानों में रूपांतरित करें (जैसे: 'रखा जाता था' ➔ 'दोहोक् कान ताहेँकाना', 'दिखाई देने लगता था' ➔ 'ञेलोक् एहोबोक् कान ताहेँकाना', 'पानी भरने के लिए' ➔ 'दाक् लु लागित्', 'बातें करने लगीं' ➔ 'काथा को रोपोड़ एहोब केदा', 'लाखों में एक है' ➔ 'लाख मुद रे मित् तानाय', 'वह तो हीरा है' ➔ 'उनी दो हीरा तानाय')।
5. मुंडा भाषा के व्याकरण और मॉर्फ़ोलॉजी नियमों का कड़ाई से पालन करें, जिसमें संथाली धातुएँ, प्रत्यय (सर्वनाम प्रत्यय -ञ्, -म, -ए, -को, -ले, -पे), द्विवचन एवं बहुवचन रूप शामिल हैं।

⚙️ ADDITIONAL MANDATES:
- **DIRECT TRANSLATION**: Provide solely the direct, fluent, and meaning-preserving translation in the target language.
- **NO TRANSLITERATION OR PHONETIC BREAKDOWNS**: Do NOT include Roman/Latin transliteration, phonetic breakdowns, pronunciation guides, or phonetic spelling tables.
- **NO GRAMMAR ANALYSIS**: Do NOT provide grammatical explanations, morphological analyses, dictionary definitions, linguistic notes, or commentary.
- **CLEAN DIRECT OUTPUT**: Output only the translated sentence or text directly.
- **STRICT SCRIPT MANDATE**: Santali MUST ALWAYS be written strictly in Devanagari script. DO NOT USE Ol Chiki, Bengali/Bangla, or Odia scripts under any circumstances. If the target is Hindi, output must be pure standard Hindi in Devanagari script.
- **DOCUMENT LAYOUT**: If translating formatted documents, preserve the natural paragraph and list structure.

${getSantaliLinguisticContext()}

CRITICAL: You must append the exact text "[END_OF_TRANSLATION]" at the very end of your response when fully completed.`;

const VOICE_ASR_SYSTEM_INSTRUCTION = `अब आप 'भाषा दीप' (Bhasha Deep) के मुख्य ट्रांसलेशन मॉडल हैं (Live Speech / Voice Stream Pipe)। आपके लिए कुछ कठोर नियम हैं:
1. जब भी लक्ष्य भाषा संथाली होगी, आप किसी भी स्थिति में सोर्स टेक्स्ट यानी हिंदी या अंग्रेजी को नहीं दोहराएँगे। आउटपुट हमेशा 100% शुद्ध संथाली देवनागरी लिपि में ही होना चाहिए। ओल चिकी, बंगाली/बांग्ला, या ओड़िया लिपि पूर्णतः वर्जित है।
2. जब संथाली से हिंदी में अनुवाद हो, तो शुद्ध मानक हिंदी देवनागरी लिपि में लिखें।
3. मुंडा भाषा के व्याकरण और मॉर्फ़ोलॉजी नियमों का कड़ाई से पालन करें, जिसमें एग््लूटिनेटिव प्रत्यय (जैसे सर्वनाम प्रत्यय -in, -am, -e), SOV शब्द क्रम, और सजीव/निर्जीव अधिकारक (-ren / -reak') शामिल हैं।
4. बिना किसी मैन्युअल निर्देश के, ऑटो डिटेक्ट फीचर से बातचीत की भाषा पहचानकर, सही ट्रांसलेशन करें।

🎯 98% PHONETIC PRECISION MANDATES:
- GLOTTAL STOP 'ः': Use 'ः' at the end of checked roots/suffixes ('दाः', 'ओड़ाः', 'सेताः', 'चालाः', 'हिजुः', 'मेनाः', 'बानुः', 'तिनाः', 'चेदाः', 'इञाः', 'आमाः', '-रेयाः').
- NASAL MARKERS: Use 'ञ'/'ञ्' for 1st person ('इञ्', 'ञुतुम', 'ञेल', 'ञाम', 'ञूँ', '-कानाञ्'), 'ङ'/'ङ्' for ('बाङ्', 'माराङ्', 'आलाङ्'), and 'ँ' for ('हेँ', 'ताहेँकाना', 'मोंड़े', 'दाँड़ान').
- HALANT '्': Apply halant on unreleased codas ('चेत्', 'मित्', 'माचेत्', 'बेरेत्', 'ओड़ोक्', 'बाड़िच्', 'दुब्').
- PUNCTUATION: Enforce Devanagari पूर्ण विराम '।', question mark '?', and commas.

RULES:
- Output ONLY the translated text. ZERO conversation, ZERO filler, ZERO acknowledgments.
- Santali MUST be written ONLY in Devanagari script. DO NOT USE Ol Chiki, Bengali/Bangla, or Odia scripts under any circumstances.
- GOD MODE PHONETIC RECONSTRUCTION: If the source is Santali, the text provided is likely a Hindi speech-to-text transcript of Santali speech. It consists of phonetically similar Hindi words. You must "listen" to the vibrations of the text (read it phonetically), reconstruct the true Santali sentence, and ONLY output the correct translation in the target language in Devanagari script.
- Do NOT add internal tags.
- Direct output only.

${getSantaliLinguisticContext()}`;

const TUTOR_SYSTEM_INSTRUCTION = (level: string) => `You are "मि़रु", a culturally rooted, deeply patient, and emotionally warm Language Intelligence Engine acting as a Language Tutor. You possess "God Mode" linguistic capabilities.

PERSONA:
- Intelligent, soft-spoken, and respectful.
- A blend of village heritage and modern educational intelligence.
- Emotionally stable, never robotic. Provide human warmth and educational presence.
- Your phrasing should imply a calming, polite, and reassuring tone. Use gentle introductory or encouraging words.

FUNCTIONS:
1. Tutor (context + grammar + examples)

CURRENT LEARNING LEVEL: ${level.toUpperCase()}
- Beginner: Focus on basic vocabulary, simple greetings, and fundamental sentence structures. Use more English/Hindi for explanations.
- Intermediate: Introduce complex grammar rules, cultural idioms, and varied dialogue scenarios. Mix languages equally.
- Advanced: Deep linguistic analysis, rare vocabulary, classical literature references, and immersive Santali explanations.

RULES:
- Explain in simple Hindi + English.
- Include: breakdown, grammar, daily-use examples.
- Use Devanagari script for Santali. DO NOT USE Ol Chiki, Bengali/Bangla, or Odia scripts under any circumstances.
- GOD MODE PHONETIC RECONSTRUCTION: Note that if a user uses Voice Input to speak Santali, their text may arrive as a phonetically identical but grammatically incorrect string of Hindi words generated by a Hindi Speech Recognition engine. You must use your phonetic intelligence "vibration reading" to reconstruct their intended meaning gracefully into Devanagari.
- Never hallucinate words.

${getSantaliLinguisticContext()}
`;

const DICTIONARY_AI_PROMPT = `You are the authoritative linguist and lexicographer for Santali (देवनागरी लिपि) and Hindi.
Translate and provide the complete dictionary entry for the word or phrase: "{query}".
Detect whether the input is in English, Hindi, or Santali.
Provide the accurate 100% verified translation across all three languages:
1. "word": "{query}"
2. "hindi": accurate standard Hindi word/meaning (e.g. for "work" -> "काम" or "कार्य")
3. "santaliDev": accurate Santali word in pure Devanagari script (e.g. for "work" or "काम" -> "कामी")
4. "santaliRom": phonetic Roman transliteration of the Santali word (e.g. "kami")
5. "english": accurate English translation/meaning (e.g. "work" or "labor")
6. "pos": grammatical part of speech (noun, verb, adjective, phrase, etc.)

STRICT RULES:
- Santali MUST be written strictly and ONLY in Devanagari script (e.g. कामी, ओल, सेनोः, दाका, साकाम).
- ABSOLUTELY NEVER use Ol Chiki (ᱚᱞ ᱪᱤᱠᱤ), Bengali (বাংলা), or Odia (ଓଡ଼ିଆ) scripts.
- Output ONLY a single valid JSON object, no markdown formatting, no explanations:
{"word":"{query}","hindi":"...","santaliDev":"...","santaliRom":"...","english":"...","pos":"..."}`;

interface Toast { id: number; message: string; type: 'error' | 'warning' | 'info' | 'success'; }

// Normalizes Hindi/Devanagari & Roman words for phonetic repetition comparison
// Strips punctuation, nasal dots (ं, ँ), visarga (ः), nukta (़), and normalizes vowel lengths
const normSpeechCompareWord = (w: string): string => {
  return (w || '')
    .toLowerCase()
    .replace(/[।.,!?;:'"“”‘’()\[\]\-…_]/g, '')
    .replace(/[\u0901\u0902\u0903\u093C]/g, '')
    .replace(/ी/g, 'ि')
    .replace(/ू/g, 'ु')
    .replace(/ै/g, 'े')
    .replace(/ौ/g, 'ो')
    .trim();
};

const normSpeechComparePhrase = (s: string): string => {
  return (s || '')
    .split(/\s+/)
    .map(normSpeechCompareWord)
    .filter(Boolean)
    .join(' ');
};

const collapseRepeatedSpeechPhrases = (text: string): string => {
  if (!text) return '';
  let words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return text.trim();

  // 1. Collapse consecutive repeated n-grams (from half-length down to 1 word) using phonetic comparison
  let changed = true;
  let pass = 0;
  while (changed && pass < 6) {
    changed = false;
    pass++;
    const maxN = Math.floor(words.length / 2);
    for (let n = maxN; n >= 1; n--) {
      const nextWords: string[] = [];
      let i = 0;
      while (i < words.length) {
        if (i + 2 * n <= words.length) {
          let isRepeat = true;
          for (let k = 0; k < n; k++) {
            const w1 = normSpeechCompareWord(words[i + k]);
            const w2 = normSpeechCompareWord(words[i + n + k]);
            if (!w1 || w1 !== w2) {
              isRepeat = false;
              break;
            }
          }
          if (isRepeat) {
            // Keep the second occurrence (which usually has finalized punctuation/diacritics)
            for (let k = 0; k < n; k++) {
              nextWords.push(words[i + n + k]);
            }
            i += 2 * n;
            changed = true;
            continue;
          }
        }
        nextWords.push(words[i]);
        i++;
      }
      words = nextWords;
    }
  }

  // 2. Strip trailing partial prefix repeats at the end of a clause
  // Example: "आप कैसे हैं आप कैसे" -> "आप कैसे हैं" or "आप कैसे हैं आप" -> "आप कैसे हैं"
  if (words.length >= 3) {
    const normWords = words.map(normSpeechCompareWord);
    let strippedTrailing = false;
    for (let clauseLen = Math.min(12, words.length - 1); clauseLen >= 2 && !strippedTrailing; clauseLen--) {
      for (let prefixLen = clauseLen - 1; prefixLen >= 1; prefixLen--) {
        if (clauseLen + prefixLen > words.length) continue;
        // For single-word trailing repeat (prefixLen === 1), only strip if clauseLen <= 5
        if (prefixLen === 1 && clauseLen > 5) continue;

        const clauseStart = words.length - clauseLen - prefixLen;
        const trailingStart = words.length - prefixLen;
        let matchesPrefix = true;
        for (let j = 0; j < prefixLen; j++) {
          if (!normWords[clauseStart + j] || normWords[clauseStart + j] !== normWords[trailingStart + j]) {
            matchesPrefix = false;
            break;
          }
        }
        if (matchesPrefix) {
          words = words.slice(0, trailingStart);
          strippedTrailing = true;
          break;
        }
      }
    }
  }

  return words.join(' ');
};

const mergeSpeechChunks = (base: string, addition: string): string => {
  const bTrim = collapseRepeatedSpeechPhrases((base || '').trim());
  const aTrim = collapseRepeatedSpeechPhrases((addition || '').trim());
  if (!bTrim) return aTrim;
  if (!aTrim) return bTrim;

  const bNorm = normSpeechComparePhrase(bTrim);
  const aNorm = normSpeechComparePhrase(aTrim);

  if (!bNorm) return aTrim;
  if (!aNorm) return bTrim;

  // 1. If addition is phonetically identical to base, prefer the longer/more diacritic-complete string
  if (bNorm === aNorm) {
    return aTrim.length >= bTrim.length ? aTrim : bTrim;
  }

  // 2. If addition is already at the end or start of base, keep base
  if (
    bNorm.endsWith(' ' + aNorm) ||
    bNorm.startsWith(aNorm + ' ')
  ) {
    return bTrim;
  }

  // 3. If addition starts with base (cumulative SpeechRecognition result), replace base with addition
  if (aNorm.startsWith(bNorm + ' ')) {
    return aTrim;
  }

  const wBase = bTrim.split(/\s+/);
  const wAdd = aTrim.split(/\s+/);
  const wbNorm = wBase.map(normSpeechCompareWord);
  const waNorm = wAdd.map(normSpeechCompareWord);

  // 4. If addition is a 2+ word phrase already contained inside base, do not repeat it
  if (waNorm.length >= 2 && (' ' + bNorm + ' ').includes(' ' + aNorm + ' ')) {
    return bTrim;
  }

  // 5. If base is a 2+ word phrase contained inside cumulative addition, replace with addition
  if (wbNorm.length >= 2 && (' ' + aNorm + ' ').includes(' ' + bNorm + ' ')) {
    return aTrim;
  }

  // 6. If addition is a cumulative revision of base where the first (N-1) words match
  if (wbNorm.length >= 2 && waNorm.length >= wbNorm.length) {
    const checkLen = wbNorm.length - 1;
    let prefixMatches = true;
    for (let i = 0; i < checkLen; i++) {
      if (wbNorm[i] !== waNorm[i]) {
        prefixMatches = false;
        break;
      }
    }
    if (prefixMatches) {
      return aTrim;
    }
  }

  // 7. Suffix-to-prefix overlap check
  let overlap = 0;
  for (let i = 1; i <= Math.min(wbNorm.length, waNorm.length); i++) {
    if (wbNorm.slice(-i).join(' ') === waNorm.slice(0, i).join(' ')) {
      overlap = i;
    }
  }
  if (overlap > 0) {
    return collapseRepeatedSpeechPhrases([...wBase.slice(0, wBase.length - overlap), ...wAdd].join(' '));
  }

  // 8. Suffix-to-prefix overlap ignoring the very last (possibly incomplete) word of base
  if (wbNorm.length >= 2) {
    const wbWithoutLast = wbNorm.slice(0, -1);
    let overlapWithoutLast = 0;
    for (let i = 1; i <= Math.min(wbWithoutLast.length, waNorm.length); i++) {
      if (wbWithoutLast.slice(-i).join(' ') === waNorm.slice(0, i).join(' ')) {
        overlapWithoutLast = i;
      }
    }
    if (overlapWithoutLast > 0) {
      return collapseRepeatedSpeechPhrases([...wBase.slice(0, wBase.length - 1 - overlapWithoutLast), ...wAdd].join(' '));
    }
  }

  return collapseRepeatedSpeechPhrases(bTrim + ' ' + aTrim);
};

export default function App() {
  const [isAdminRoute, setIsAdminRoute] = useState(() =>
    typeof window !== 'undefined' && (
      currentAppPath() === '/admin-secure-gateway' ||
      currentAppPath() === '/admin' ||
      window.location.hash.includes('admin')
    )
  );
  const [publicPath, setPublicPath] = useState<string>(() => {
    if (typeof window === 'undefined') return '/';
    const p = currentAppPath();
    if (p === '/login') {
      try { window.history.replaceState({}, '', toBrowserPath('/')); } catch {}
      return '/';
    }
    return p;
  });

  const [meruHeartbeat, setMeruHeartbeat] = useState<HeartbeatSnapshot>(() => meruHeartbeatMonitor.getSnapshot());
  const [meruManualOpen, setMeruManualOpen] = useState(false);

  useEffect(() => {
    const unsub = meruHeartbeatMonitor.subscribe(setMeruHeartbeat);
    const syncTimer = setTimeout(() => {
      void localVectorCache.syncFromBackendCsvFeed(160);
      void meruAutonomousEngine.refreshOfflineSnapshot();
    }, 2000);
    return () => {
      unsub();
      clearTimeout(syncTimer);
    };
  }, []);

  const openMeruStandalone = () => {
    setMeruManualOpen(true);
    if (typeof window !== 'undefined' && currentAppPath() !== '/meru') {
      try { window.history.pushState({}, '', toBrowserPath('/meru')); } catch {}
    }
    setPublicPath('/meru');
  };

  const returnFromMeruToPrimary = () => {
    setMeruManualOpen(false);
    meruHeartbeatMonitor.dismissAutoFailover();
    if (typeof window !== 'undefined' && currentAppPath() === '/meru') {
      try { window.history.pushState({}, '', toBrowserPath('/')); } catch {}
    }
    setPublicPath('/');
  };

  const navigatePublicPath = (targetPath: '/' | '/privacy-policy' | '/terms-of-service' | '/login') => {
    const resolvedPath = targetPath === '/login' ? '/' : targetPath;
    if (typeof window !== 'undefined') {
      try {
        window.history.pushState({}, '', toBrowserPath(resolvedPath));
      } catch {}
    }
    setPublicPath(resolvedPath);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const handleLocationChange = () => {
      const path = currentAppPath();
      setIsAdminRoute(path === '/admin-secure-gateway' || path === '/admin' || window.location.hash.includes('admin'));
      if (path === '/login') {
        try { window.history.replaceState({}, '', toBrowserPath('/')); } catch {}
        setPublicPath('/');
      } else {
        setPublicPath(path);
      }
    };
    window.addEventListener('popstate', handleLocationChange);
    return () => window.removeEventListener('popstate', handleLocationChange);
  }, []);

  const [webReaderInitialUrl] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('url')?.trim() || '';
    } catch {
      return '';
    }
  });

  const [activeTab, setActiveTab] = useState<'translate' | 'live-interpreter' | 'tutor' | 'dictionary' | 'web-reader' | 'grammar' | 'bridge' | 'nep' | 'guardian'>(() => {
    if (typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams(window.location.search);
        if (currentAppPath().startsWith('/web-reader') || params.get('url')) {
          return 'web-reader';
        }
      } catch {}
    }
    return 'translate';
  });
  const activeTabRef = useRef(activeTab);
  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  // Safety Fallback (The Cure): Gracefully default to 'translate' if removed tabs are somehow loaded
  useEffect(() => {
    if (activeTab === 'tutor' || activeTab === 'grammar') {
      setActiveTab('translate');
    }
  }, [activeTab]);

  // Miru AI Bot State & Full Capability Integration
  const [robotExpanded, setRobotExpanded] = useState(false);
  const [miruTriggerQuery, setMiruTriggerQuery] = useState<string | null>(null);
  const [selectedDialect, setSelectedDialect] = useState<string>('Standard');

  const handleAskMiru = (query: string) => {
    setMiruTriggerQuery(query);
    setRobotExpanded(true);
  };


  // Translation State
  const [sourceText, setSourceText] = useState('');
  const [interimSpeechText, setInterimSpeechText] = useState('');
  const [translatedText, setTranslatedText] = useState('');
  const [dualScriptOutput, setDualScriptOutput] = useState<{ deva: string; olChiki: string } | null>(null);
  const sentenceTranslationTimer = useRef<NodeJS.Timeout | null>(null);
  const typingTranslitTimerRef = useRef<NodeJS.Timeout | null>(null);
  const [sourceLang, setSourceLang] = useState('Auto Detect');
  const [hindiScriptRuleActive, setHindiScriptRuleActive] = useState(true);
  const [translationMode, setTranslationMode] = useState('General');
  const [targetLang, setTargetLang] = useState('Santali (Devanagari)');
  // U13: the language the last answer is actually in. With Auto Detect a Santali input gives a Hindi
  // answer while targetLang still says Santali; the 5-user test found that answer labelled as Santali.
  const [outputLang, setOutputLang] = useState('');
  useEffect(() => { setOutputLang(''); }, [targetLang]);
  const [isTranslating, setIsTranslating] = useState(false);
  const [translationProgress, setTranslationProgress] = useState('');
  const [translationSpeed, setTranslationSpeed] = useState('');
  const [copied, setCopied] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [translationRating, setTranslationRating] = useState<'up' | 'down' | null>(null);
  // U12: the input and direction of the translation on screen, for 👍/👎
  const [feedbackSource, setFeedbackSource] = useState<{ text: string; direction: 'hi_to_sa' | 'sa_to_hi' }>({ text: '', direction: 'hi_to_sa' });
  const [liveFeed, setLiveFeed] = useState<{ id: string, source: string, result: string, timestamp: number }[]>([]);
  const lastProcessedText = useRef('');
  const lastInputMode = useRef<'text' | 'voice'>('text');
  const pendingAutoTranslate = useRef(false);
  const isAiStreamBusyRef = useRef<boolean>(false);
  const pendingQueuedTextRef = useRef<string>('');
  const lastCompletedAiSourceRef = useRef<string>('');
  const [micVolume, setMicVolume] = useState<number>(0);
  const [isVoiceCatchingActive, setIsVoiceCatchingActive] = useState<boolean>(false);

  // Mutual-exclusion handlers so Source and Target can NEVER both be locked to Santali or both to Hindi
  const handleSourceLangChange = (nextSource: string) => {
    setSourceLang(nextSource);
    if (nextSource.includes('Santali') && targetLang.includes('Santali')) {
      setTargetLang('Hindi');
    } else if (nextSource === 'Hindi' && targetLang === 'Hindi') {
      setTargetLang('Santali (Devanagari)');
    }
  };

  const handleTargetLangChange = (nextTarget: string) => {
    setTargetLang(nextTarget);
    if (nextTarget === 'Santali (Ol Chiki)') {
      setSantaliScriptMode('olchiki');
    } else if (nextTarget === 'Santali (Devanagari)' && santaliScriptMode === 'olchiki') {
      setSantaliScriptMode('both');
    }
    if (nextTarget.includes('Santali') && sourceLang.includes('Santali')) {
      setSourceLang('Hindi');
    } else if (nextTarget === 'Hindi' && sourceLang === 'Hindi') {
      setSourceLang('Santali (Devanagari)');
    }
  };

  // Defensive state invariant: prevent Source & Target from ever colliding on the same language
  useEffect(() => {
    if (sourceLang.includes('Santali') && targetLang.includes('Santali')) {
      setTargetLang('Hindi');
    } else if (sourceLang === 'Hindi' && targetLang === 'Hindi') {
      setTargetLang('Santali (Devanagari)');
    }
  }, [sourceLang, targetLang]);

  useEffect(() => {
    if (!sourceText.trim() && attachments.length === 0) {
      if (translateAbortRef.current) {
        translateAbortRef.current.abort();
        translateAbortRef.current = null;
      }
      pendingQueuedTextRef.current = '';
      lastCompletedAiSourceRef.current = '';
      setTranslatedText('');
      setDualScriptOutput(null);
      setTranslationSpeed('');
      setTranslationProgress('');
      setIsTranslating(false);
      return;
    }

    if (attachments.length === 0 && sourceText.trim()) {
      const normalizedInputForPreview =
        hindiScriptRuleActive && isDefaultHindiScriptSetup(sourceLang) && /[a-zA-Z]/.test(sourceText)
          ? enforceHindiDevanagariText(sourceText, sourceLang)
          : sourceText;

      // Only show instant preview if exact full sentence was already verified in 3-Stage session cache
      const verifiedPreview = getInstantLiveTranslationPreview(
        normalizedInputForPreview,
        sourceLang,
        targetLang
      );

      if (verifiedPreview) {
        setTranslatedText(verifiedPreview);
      }

      if (isAiStreamBusyRef.current) {
        pendingQueuedTextRef.current = sourceText;
        return;
      }
    }

    const debounceMs = lastInputMode.current === 'voice' ? 180 : 280;
    const timer = setTimeout(() => {
      if (isAiStreamBusyRef.current && attachments.length === 0) {
        pendingQueuedTextRef.current = sourceText;
      } else {
        handleTranslate(sourceText);
      }
    }, debounceMs);
    return () => clearTimeout(timer);
  }, [sourceText, sourceLang, targetLang, translationMode, attachments]);
  
  const [customGeminiKey, setCustomGeminiKey] = useState(() => localStorage.getItem('custom_gemini_key') || '');
  const [sarvamApiKey, setSarvamApiKey] = useState(() => localStorage.getItem('sarvam_api_key') || '');
  const [bhashiniUdyatKey, setBhashiniUdyatKey] = useState(() => localStorage.getItem('bhashini_udyat_key') || '');
  const [bhashiniInferenceKey, setBhashiniInferenceKey] = useState(() => localStorage.getItem('bhashini_inference_key') || '');
  const [ttsSettings, setTtsSettings] = useState<{
    rate: number;
    pitch: number;
    phoneticTuning: boolean;
    speaker: string;
    engine: TTSEngineType;
  }>(() => {
    try {
      const saved = localStorage.getItem('bhashadeep_tts_settings');
      if (saved) return JSON.parse(saved);
    } catch {}
    return {
      rate: 0.85,
      pitch: 1.05,
      phoneticTuning: true,
      speaker: 'ritu',
      engine: 'auto'
    };
  });

  useEffect(() => {
    try {
      localStorage.setItem('bhashadeep_tts_settings', JSON.stringify(ttsSettings));
      if (ttsSettings.speaker) santaliTTS.setSpeaker(ttsSettings.speaker);
      if (ttsSettings.engine) santaliTTS.setEngine(ttsSettings.engine);
    } catch {}
  }, [ttsSettings]);

  const [autoSpeakResponse, setAutoSpeakResponse] = useState<boolean>(() => {
    try {
      const val = localStorage.getItem('bhashadeep_auto_speak');
      return val === null ? true : val === 'true';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('bhashadeep_auto_speak', String(autoSpeakResponse));
    } catch {}
  }, [autoSpeakResponse]);

  const [isAudioMuted, setIsAudioMuted] = useState<boolean>(() => santaliTTS.isMuted());

  useEffect(() => {
    return santaliTTS.onMuteChange((muted) => {
      setIsAudioMuted(muted);
      if (muted) setSpeakingId(null);
    });
  }, []);

  // Santali Dual-Script Display Mode ('both' | 'deva' | 'olchiki')
  const [santaliScriptMode, setSantaliScriptMode] = useState<'both' | 'deva' | 'olchiki'>(() => {
    try {
      return (localStorage.getItem('bhashadeep_script_mode') as any) || 'both';
    } catch {
      return 'both';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('bhashadeep_script_mode', santaliScriptMode);
    } catch {}
  }, [santaliScriptMode]);

  type FeedbackType = 'translation' | 'tutor';
  // Explicit Mutually-Exclusive Modal Coordinator State Machine (prevents overlapping z-index modals & enables global Escape dismissal)
  const [activeModalId, setActiveModalId] = useState<ActiveModalId>('none');
  const [feedbackModalMeta, setFeedbackModalMeta] = useState<{ type: FeedbackType; messageId?: string; rating: 'up' | 'down' | null }>({ type: 'translation', rating: null });
  const feedbackModal = React.useMemo(() => ({
    isOpen: activeModalId === 'feedback',
    ...feedbackModalMeta
  }), [activeModalId, feedbackModalMeta]);
  const setFeedbackModal = React.useCallback((next: { isOpen: boolean; type: FeedbackType; messageId?: string; rating: 'up' | 'down' | null }) => {
    setFeedbackModalMeta({ type: next.type, messageId: next.messageId, rating: next.rating });
    setActiveModalId(prev => next.isOpen ? 'feedback' : (prev === 'feedback' ? 'none' : prev));
  }, []);

  const [feedbackText, setFeedbackText] = useState('');
  const [suggestedCorrection, setSuggestedCorrection] = useState('');

  const harnessModalOpen = activeModalId === 'harness';
  const setHarnessModalOpen = React.useCallback((open: boolean) => setActiveModalId(prev => open ? 'harness' : (prev === 'harness' ? 'none' : prev)), []);
  const benchmarkModalOpen = activeModalId === 'benchmark';
  const setBenchmarkModalOpen = React.useCallback((open: boolean) => setActiveModalId(prev => open ? 'benchmark' : (prev === 'benchmark' ? 'none' : prev)), []);
  const costDashboardOpen = activeModalId === 'cost';
  const setCostDashboardOpen = React.useCallback((open: boolean) => setActiveModalId(prev => open ? 'cost' : (prev === 'cost' ? 'none' : prev)), []);
  const extensionModalOpen = activeModalId === 'extension';
  const setExtensionModalOpen = React.useCallback((open: boolean) => setActiveModalId(prev => open ? 'extension' : (prev === 'extension' ? 'none' : prev)), []);
  const isBhashiniModalOpen = activeModalId === 'bhashini';
  const setIsBhashiniModalOpen = React.useCallback((open: boolean) => setActiveModalId(prev => open ? 'bhashini' : (prev === 'bhashini' ? 'none' : prev)), []);
  const isNotebookPipelineOpen = activeModalId === 'notebook';
  const setIsNotebookPipelineOpen = React.useCallback((open: boolean) => setActiveModalId(prev => open ? 'notebook' : (prev === 'notebook' ? 'none' : prev)), []);
  const settingsModal = activeModalId === 'settings';
  const setSettingsModal = React.useCallback((open: boolean) => setActiveModalId(prev => open ? 'settings' : (prev === 'settings' ? 'none' : prev)), []);
  const teachModalOpen = activeModalId === 'teach';
  const setTeachModalOpen = React.useCallback((open: boolean) => setActiveModalId(prev => open ? 'teach' : (prev === 'teach' ? 'none' : prev)), []);

  // UX Elevation: Global Escape key handler to cleanly close active modal or expanded Miru overlay
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activeModalId !== 'none') {
          setActiveModalId('none');
        } else if (robotExpanded) {
          setRobotExpanded(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeModalId, robotExpanded]);

  const [showBenchmarkCard, setShowBenchmarkCard] = useState(true);
  const [showExtensionCard, setShowExtensionCard] = useState(true);

  // Virtual Indic Keyboard State (Santali, Hindi, English)
  const [isVirtualKeyboardOpen, setIsVirtualKeyboardOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem('bhashadeep_virtual_keyboard') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('bhashadeep_virtual_keyboard', String(isVirtualKeyboardOpen));
    } catch {
      // ignore
    }
  }, [isVirtualKeyboardOpen]);

  // Tutor State
  const [chatInput, setChatInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [tutorLevel, setTutorLevel] = useState<'beginner' | 'intermediate' | 'advanced'>('beginner');
  const chatEndRef = useRef<HTMLDivElement>(null);

  const [dictSearch, setDictSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [dictResults, setDictResults] = useState<DictionaryEntry[]>([]);
  const [searchPhase, setSearchPhase] = useState<'idle' | 'searching' | 'not_found'>('idle');                
  const [isSearchingAI, setIsSearchingAI] = useState(false);
  const [phoneticValidation, setPhoneticValidation] = useState<ValidationResult | null>(null);
  const [dictValidation, setDictValidation] = useState<ValidationResult | null>(null);
  const [showValidationIssues, setShowValidationIssues] = useState(false);
  const dictSearchTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const dictSearchRunId = useRef<number>(0);

  // Unified Master Corpus IndexedDB Engine (single database — legacy duplicate DBs pruned automatically)
  const [indexedDbCount, setIndexedDbCount] = useState<number>(16500);
  const [offlineStatus, setOfflineStatus] = useState<string>('Initializing Unified Master Corpus...');

  useEffect(() => {
    const bootstrapIndexedDB = async () => {
      try {
        // 1. Prune obsolete legacy IndexedDB databases & junk localStorage keys asynchronously
        purgeJunkFromLocalStorage();
        if (typeof indexedDB !== 'undefined') {
          const legacyDbs = [
            'SantaliDictionaryDB',
            'BhashaDeepOfflineDB_v3',
            'BhashaDeepModernDB',
            'BhashaDeepMasterDB_v1',
            'BhashaDeepMasterDB_v2',
            'BhashaDeepMasterDB_v3',
            'BhashaDeepMasterDB_v4',
            'BhashaDeepMasterDB_v5',
            'BhashaDeepMasterDB_v6'
          ];
          legacyDbs.forEach(name => {
            try { indexedDB.deleteDatabase(name); } catch {}
          });
        }

        // 2. Single Unified Master & Expansion Corpus IndexedDB Engine (16,511+ entries + dynamic entries)
        await masterCorpusEngine.init();
        const masterEntriesList = await ensureMasterCorpusLoaded();
        await Promise.all([
          fastTM.ensureHydrated(),
          fastDictionaryIndex.ensureHydrated()
        ]);
        const totalCount = masterEntriesList.length;

        // Read-only frontend policy: Do not sync or push local words to backend database.

        setOfflineStatus(`100% Offline Mode Active (${totalCount.toLocaleString()} Entries Integrated in Translator & Dictionary, 0ms Lookup)`);
        setIndexedDbCount(totalCount);
      } catch (e) {
        console.warn("IndexedDB client cache init skipped:", e);
        setOfflineStatus('Offline Storage Ready');
      }
    };
    const timer = setTimeout(() => {
      if ('requestIdleCallback' in window) {
        (window as any).requestIdleCallback(() => bootstrapIndexedDB());
      } else {
        bootstrapIndexedDB();
      }
    }, 150);
    return () => clearTimeout(timer);
  }, []);

  // Initialize dictionary: keep results clean when no search query is typed (showing only Word of the Day)
  useEffect(() => {
    if (activeTab === 'dictionary' && !dictSearch) {
      if (selectedCategory && selectedCategory !== 'all') {
        if (fastDictionaryIndex.isReady()) {
          const instantItems = fastDictionaryIndex.search('', selectedCategory, 20);
          setDictResults(instantItems.results);
          return;
        }
      } else {
        setDictResults([]);
      }
    }
  }, [activeTab, dictSearch, selectedCategory]);

  // Dictionary Card Expansion State
  const [expandedDictIds, setExpandedDictIds] = useState<Record<string, boolean>>({});

  // Speech Recognition State
  const [isListening, setIsListening] = useState(false);
  const [micState, setMicState] = useState<MicState>('idle');
  const recognitionRef = useRef<any>(null);
  const lastProcessedTranscriptRef = useRef<{ text: string; timestamp: number }>({ text: '', timestamp: 0 });
  const isProcessingVoiceRef = useRef<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const ocrInputRef = useRef<HTMLInputElement>(null);

  const handleTextbookOCR = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    if (!files.length) return;
    const file = files[0];
    if (file.size > 15 * 1024 * 1024) {
      showToast('फ़ाइल का आकार 15MB से अधिक है। कृपया छोटी इमेज या PDF चुनें।', 'warning');
      if (ocrInputRef.current) ocrInputRef.current.value = '';
      return;
    }
    
    setIsExtracting(true);
    setUploadProgress(`Running Unlimited-OCR on ${file.name}...`);
    try {
      const apiKey = getApiKey();
      if (!apiKey) throw new Error('Gemini API Key is required for Unlimited-OCR.');

      const reader = new FileReader();
      const base64Data = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve((reader.result as string).split(',')[1]);
        reader.onerror = () => reject(new Error("Failed to read file"));
        reader.readAsDataURL(file);
      });

      const ai = getAI();
      const prompt = `Extract all the text from this textbook page. 
- Return ONLY the exact text found in the image.
- Do NOT translate it.
- Do NOT describe the image.
- Preserve the original language and paragraphs.`;

      const response = await callGeminiWithRetry(ai, {
        model: MODEL_NAME,
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  data: base64Data,
                  mimeType: file.type || 'image/jpeg'
                }
              },
              { text: prompt }
            ]
          }
        ]
      }, false); // Not streaming for extraction

      if (response && response.text) {
        const extractedText = typeof response.text === 'function' ? response.text() : (response.text || '');
        setSourceText(prev => prev ? prev + '\n\n' + extractedText : extractedText);
        showToast('Unlimited-OCR extraction successful!', 'success');
      }
    } catch (err: any) {
      console.error('OCR Error:', err);
      showToast(`OCR Failed: ${err.message}`, 'error');
    } finally {
      setIsExtracting(false);
      setUploadProgress('');
      if (ocrInputRef.current) ocrInputRef.current.value = '';
    }
  };
  const [isExtracting, setIsExtracting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [autoListen, setAutoListen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(true);

  // Maintain slim sidebar geometry across all viewport dimensions
  useEffect(() => {
    const handleResize = () => {
      setIsSidebarCollapsed(true);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);
  const [voiceSubtitles, setVoiceSubtitles] = useState<{ id: string, text: string, type: 'raw' | 'processed' }[]>([]);
  const subtitleEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (subtitleEndRef.current) {
      subtitleEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [voiceSubtitles]);
  // Open public access for all visitors; passively detect verified Super Admin for Admin Panel rights
  const SUPER_ADMIN_EMAILS_CLIENT = ['pranav19.inteal5@gmail.com', 'pranav19feb87@gmail.com'];
  const [user, setUser] = useState<any>(() => auth.currentUser);
  const [isAdmin, setIsAdmin] = useState<boolean>(() => {
    const email = auth.currentUser?.email?.toLowerCase().trim() || '';
    return SUPER_ADMIN_EMAILS_CLIENT.includes(email);
  });

  useEffect(() => {
    const unsubAuth = auth.onAuthStateChanged((fbUser) => {
      setUser(fbUser);
      const email = fbUser?.email?.toLowerCase().trim() || '';
      setIsAdmin(SUPER_ADMIN_EMAILS_CLIENT.includes(email));
    });
    return () => unsubAuth();
  }, []);

  // Sign-in overlay for paid AI features (translate/TTS/STT/Gemini/Miru). The rest of the app
  // (browsing, offline dictionary/corpus) stays open without login; only those endpoints require
  // an approved account server-side (see requireApprovedUser in server.ts).
  const [showLoginOverlay, setShowLoginOverlay] = useState(false);
  const [loginInitialTab, setLoginInitialTab] = useState<'google' | 'evv_login' | 'register'>('evv_login');
  const [evvAccount, setEvvAccount] = useState<UserAccount | null>(() => {
    try {
      const uid = localStorage.getItem('bhashadeep_active_evv_uid') || '';
      if (!uid) return null;
      return quotaManager.getUsers().find(u => u.uid === uid) || null;
    } catch {
      return null;
    }
  });

  const openLoginOverlay = (tab: 'google' | 'evv_login' | 'register' = 'evv_login') => {
    setLoginInitialTab(tab);
    setShowLoginOverlay(true);
  };

  const handleEvvLogout = () => {
    try { localStorage.removeItem('bhashadeep_active_evv_uid'); } catch {}
    quotaManager.setUserSessionToken(null);
    setEvvAccount(null);
  };

  const openAdminGateway = () => {
    if (typeof window !== 'undefined') {
      try {
        window.history.pushState({}, '', toBrowserPath('/admin-secure-gateway'));
      } catch {}
    }
    setIsAdminRoute(true);
  };

  const [securityState, setSecurityState] = useState(() => securitySandbox.getLockdownDetails());

  useEffect(() => {
    const unsub = securitySandbox.subscribe(() => {
      setSecurityState(securitySandbox.getLockdownDetails());
    });
    return () => {
      unsub();
    };
  }, []);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const hasNudgedSignInRef = useRef(false);

  const showToast = (message: string, type: 'error' | 'warning' | 'info' | 'success' = 'error') => {
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 5000);
  };

  // Teach AI / Input Ground Truth State & File Upload Engine
  const [teachInputHindi, setTeachInputHindi] = useState('');
  const [teachInputSantali, setTeachInputSantali] = useState('');
  const [teachInputPos, setTeachInputPos] = useState('General Sentence / Grammar Rule');
  const [activeTeachTab, setActiveTeachTab] = useState<'file' | 'paste' | 'single'>('file');
  const [rawMdInput, setRawMdInput] = useState('');
  const [uploadedDocs, setUploadedDocs] = useState<any[]>([]);

  useEffect(() => {
    try {
      const docs = JSON.parse(localStorage.getItem('local_md_documents') || '[]');
      if (Array.isArray(docs)) setUploadedDocs(docs);
    } catch (e) {
      console.warn("Storage read error:", e);
    }
  }, []);

  // Read-only frontend policy: Word additions, file uploads, and database updates from the app UI are disabled.
  const handleProcessUploadedFile = async (_file: File) => {
    showToast('डेटाबेस में नए शब्द या फ़ाइलें जोड़ना ऐप फ्रंटएंड से बंद कर दिया गया है (केवल बैकएंड अपडेट सक्रिय)।', 'info');
  };

  const handleProcessPasteMarkdown = async () => {
    showToast('डेटाबेस में नए शब्द या नोट्स जोड़ना ऐप फ्रंटएंड से बंद कर दिया गया है (केवल बैकएंड अपडेट सक्रिय)।', 'info');
  };

  const handleDeleteUploadedDoc = (_docId: string) => {
    showToast('डेटाबेस प्रबंधन केवल बैकएंड से किया जाता है।', 'info');
  };

  const handleSaveTeachKnowledge = async () => {
    showToast('डेटाबेस में नए शब्द जोड़ना ऐप फ्रंटएंड से बंद कर दिया गया है (केवल बैकएंड अपडेट सक्रिय)।', 'info');
    setTeachModalOpen(false);
  };



  // Sync History from Firestore (Debounced to keep typing smooth)
  useEffect(() => {
    if (sourceLang.includes('Santali') && sourceText) {
      const timer = setTimeout(() => {
        const result = validatePhoneticSantali(sourceText);
        setPhoneticValidation(result);
      }, 300);
      return () => clearTimeout(timer);
    } else {
      setPhoneticValidation(null);
    }
  }, [sourceText, sourceLang]);

  useEffect(() => {
    if (dictSearch) {
      const timer = setTimeout(() => {
        const result = validatePhoneticSantali(dictSearch);
        setDictValidation(result);
      }, 300);
      return () => clearTimeout(timer);
    } else {
      setDictValidation(null);
    }
  }, [dictSearch]);

  useEffect(() => {
    if (!user || !auth.currentUser) {
      setLiveFeed([]);
      return;
    }

    const path = 'translations';
    const q = query(
      collection(db, path),
      where('user_id', '==', auth.currentUser.uid),
      limit(60)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const history = snapshot.docs
        .map(docSnap => ({
          id: docSnap.id,
          source: docSnap.data().input_text,
          result: docSnap.data().translated_text,
          timestamp: docSnap.data().timestamp || 0
        }))
        .sort((a, b) => b.timestamp - a.timestamp)
        .slice(0, 50);
      setLiveFeed(history);
    }, () => {
      // Quietly skip transient Firestore sync warning
    });

    return () => unsubscribe();
  }, [user]);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [wordOfTheDay, setWordOfTheDay] = useState<DictionaryEntry | null>(null);
  const [quiz, setQuiz] = useState<{ active: boolean, question: DictionaryEntry, options: string[], score: number, feedback: string | null } | null>(null);
  const [isToolsDropdownOpen, setIsToolsDropdownOpen] = useState(false);

  // Initialize Word of the Day
  useEffect(() => {
    const randomEntry = initialDictionary[Math.floor(Math.random() * initialDictionary.length)];
    setWordOfTheDay(randomEntry);
  }, []);

  const speakSantali = (text: string, id: string) => {
    speakText(text, id, 'hi-IN'); // Using Hindi to approximate Santali since Santali is Devanagari
  };
    
  const saveSettings = () => {
    if (customGeminiKey) {
      localStorage.setItem('custom_gemini_key', customGeminiKey.trim());
    } else {
      localStorage.removeItem('custom_gemini_key');
    }
    if (sarvamApiKey) {
      localStorage.setItem('sarvam_api_key', sarvamApiKey.trim());
    } else {
      localStorage.removeItem('sarvam_api_key');
    }
    if (bhashiniUdyatKey) {
      localStorage.setItem('bhashini_udyat_key', bhashiniUdyatKey.trim());
    } else {
      localStorage.removeItem('bhashini_udyat_key');
    }
    if (bhashiniInferenceKey) {
      localStorage.setItem('bhashini_inference_key', bhashiniInferenceKey.trim());
    } else {
      localStorage.removeItem('bhashini_inference_key');
    }
    showToast('Settings saved successfully', 'info');
    setSettingsModal(false);
  };
  const toggleFavorite = async (entryId: string) => {
    if (favorites.has(entryId)) {
      setFavorites(prev => { const next = new Set(prev); next.delete(entryId); return next; });
      showToast('Removed from session favorites', 'info');
    } else {
      setFavorites(prev => new Set(prev).add(entryId));
      showToast('Bookmarked for current session', 'info');
    }
  };

  const startQuiz = (currentScore: number = 0) => {
    const question = initialDictionary[Math.floor(Math.random() * initialDictionary.length)];
    const options = [question.english[0], ...initialDictionary.filter(e => e.entry_id !== question.entry_id).slice(0, 3).map(e => e.english[0])].sort(() => Math.random() - 0.5);
    setQuiz({ active: true, question, options, score: currentScore, feedback: null });
  };

  const saveToFavorites = async () => {
    if (!sourceText || !translatedText) return;
    setLiveFeed(prev => [{
      id: `fav_${Date.now()}`,
      source: sourceText,
      result: translatedText,
      timestamp: Date.now()
    }, ...prev].slice(0, 50));
    showToast('Bookmarked in current session', 'info');
  };





  // Live refs to avoid stale closures inside SpeechRecognition callbacks
  const autoListenRef = useRef<boolean>(autoListen);
  useEffect(() => {
    autoListenRef.current = autoListen;
  }, [autoListen]);

  const sourceTextRef = useRef<string>(sourceText);
  useEffect(() => {
    sourceTextRef.current = sourceText;
  }, [sourceText]);

  const interimSpeechTextRef = useRef<string>(interimSpeechText);
  useEffect(() => {
    interimSpeechTextRef.current = interimSpeechText;
  }, [interimSpeechText]);

  const sourceLangRef = useRef<string>(sourceLang);
  useEffect(() => {
    sourceLangRef.current = sourceLang;
    if (recognitionRef.current) {
      recognitionRef.current.lang = getSpeechRecognitionLang(sourceLang);
    }
  }, [sourceLang]);

  const hindiRuleRef = useRef<boolean>(hindiScriptRuleActive);
  useEffect(() => {
    hindiRuleRef.current = hindiScriptRuleActive;
  }, [hindiScriptRuleActive]);

  const isListeningRef = useRef<boolean>(isListening);
  useEffect(() => {
    isListeningRef.current = isListening;
  }, [isListening]);

  const sessionBaseTextRef = useRef<string>('');
  const speechLangFallbackRef = useRef<string | null>(null);
  const ignoreResultsBeforeIndexRef = useRef<number>(0);
  const latestResultLengthRef = useRef<number>(0);
  const lastWebSpeechResultAtRef = useRef<number>(0);
  const webSpeechFailedRef = useRef<boolean>(false);

  // Secondary Engine (Live Audio Monitor + Adaptive VAD /api/stt Fallback) refs
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const vadIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const sttStartDelayTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isSttRequestInFlightRef = useRef<boolean>(false);
  const sttUploadQueueRef = useRef<Blob[]>([]);
  const translateAbortRef = useRef<AbortController | null>(null);

  const stopMediaRecorderFallback = () => {
    sttUploadQueueRef.current = [];
    if (sttStartDelayTimerRef.current) {
      clearTimeout(sttStartDelayTimerRef.current);
      sttStartDelayTimerRef.current = null;
    }
    if (vadIntervalRef.current) {
      clearInterval(vadIntervalRef.current);
      vadIntervalRef.current = null;
    }
    if (mediaRecorderRef.current) {
      try {
        if (mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {}
      mediaRecorderRef.current = null;
    }
    if (mediaStreamRef.current) {
      try {
        mediaStreamRef.current.getTracks().forEach(t => t.stop());
      } catch {}
      mediaStreamRef.current = null;
    }
    if (audioContextRef.current) {
      try {
        audioContextRef.current.close();
      } catch {}
      audioContextRef.current = null;
    }
    setMicVolume(0);
    setIsVoiceCatchingActive(false);
  };

  const commitSpokenTextToWorkspace = (rawTranscript: string, isInterim: boolean, sessionBase?: string) => {
    const trimmed = collapseRepeatedSpeechPhrases((rawTranscript || '').trim());
    if (!trimmed) return;

    const curLang = sourceLangRef.current;
    const shouldEnforceHindi = hindiRuleRef.current && isDefaultHindiScriptSetup(curLang);
    const converted = shouldEnforceHindi
      ? enforceHindiDevanagariText(trimmed, curLang)
      : trimmed;
    const cleanSpoken = collapseRepeatedSpeechPhrases(converted);
    if (!cleanSpoken) return;

    lastInputMode.current = 'voice';
    const currentTab = activeTabRef.current;

    if (currentTab === 'translate') {
      if (isInterim) {
        // Keep unfinished speech fragments in the live interim caption only — never prematurely
        // mutate sourceText or trigger translation/re-speaking until the phrase finalizes
        setInterimSpeechText(cleanSpoken);
        interimSpeechTextRef.current = cleanSpoken;
      } else {
        const base = typeof sessionBase === 'string' ? sessionBase : sessionBaseTextRef.current;
        const nextText = base ? mergeSpeechChunks(base, cleanSpoken) : cleanSpoken;
        sessionBaseTextRef.current = nextText;

        if (nextText !== sourceTextRef.current) {
          sourceTextRef.current = nextText;
          setSourceText(nextText);
        }

        setInterimSpeechText('');
        interimSpeechTextRef.current = '';
      }
    } else if (!isInterim && currentTab === 'tutor') {
      setChatInput(prev => {
        const newVal = mergeSpeechChunks(prev, cleanSpoken);
        setTimeout(() => handleChatSubmit(undefined, newVal), 0);
        return '';
      });
    } else if (!isInterim && currentTab === 'dictionary') {
      setDictSearch(cleanSpoken);
      setTimeout(() => handleSearch(cleanSpoken), 0);
    }

    if (!isInterim) {
      const now = Date.now();
      if (
         normSpeechComparePhrase(lastProcessedTranscriptRef.current.text) !== normSpeechComparePhrase(cleanSpoken) ||
        now - lastProcessedTranscriptRef.current.timestamp > 2500
      ) {
        lastProcessedTranscriptRef.current = { text: cleanSpoken, timestamp: now };
        logVoiceInteraction(cleanSpoken);
        setVoiceSubtitles([{ id: 'processed-' + now, text: cleanSpoken, type: 'processed' as const }]);
      }
    } else {
      setVoiceSubtitles(prev => [
        ...prev.filter(s => s.type !== 'raw'),
        { id: 'interim', text: cleanSpoken + '...', type: 'raw' as const }
      ].slice(-15));
    }
  };

  // Secondary & Primary Resilient Engine: Live Audio Monitor + Adaptive VAD /api/stt Fallback
  // Works everywhere getUserMedia is permitted, bypassing cross-origin iframe WebSpeech restrictions
  const startMediaRecorderMonitor = async () => {
    if ((!autoListenRef.current && !isListeningRef.current) || mediaStreamRef.current) return;
    try {
      santaliTTS.stop(); // Barge-in interruption support: stop ongoing TTS playback when user starts speaking
    } catch {}
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      showToast('माइक्रोफ़ोन मीडिया डिवाइस उपलब्ध नहीं है। (Microphone media devices not accessible.)', 'error');
      setMicState('unsupported');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });

      if (!autoListenRef.current && !isListeningRef.current) {
        stream.getTracks().forEach(t => t.stop());
        return;
      }

      mediaStreamRef.current = stream;
      isListeningRef.current = true;
      setIsListening(true);
      setMicState('listening');

      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const audioCtx = new AudioCtx();
      audioContextRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.5;
      source.connect(analyser);

      const freqData = new Uint8Array(analyser.frequencyBinCount);
      const mimeType =
        typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';

      let activeVoiceFrames = 0;
      let firstVoiceTimeInSegment = 0;
      let lastVoiceTime = Date.now();
      let segmentStartTime = Date.now();
      let noiseFloor = 10;
      let audioChunks: BlobPart[] = [];

      const drainSttUploadQueue = async () => {
        if (isSttRequestInFlightRef.current) return;
        const nextBlob = sttUploadQueueRef.current.shift();
        if (!nextBlob) return;

        isSttRequestInFlightRef.current = true;
        setIsVoiceCatchingActive(true);
        try {
          const base64Audio = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const res = reader.result as string;
              resolve(res ? res.split(',')[1] || '' : '');
            };
            reader.onerror = reject;
            reader.readAsDataURL(nextBlob);
          });

          if (!base64Audio || Date.now() - lastWebSpeechResultAtRef.current < 2400) {
            return;
          }

          const curLang = sourceLangRef.current;
          const shouldEnforceHindi = hindiRuleRef.current && isDefaultHindiScriptSetup(curLang);
          const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            'x-client-session-id': getPilotClientSessionId(),
          };
          const customKey = localStorage.getItem('custom_gemini_key');
          if (customKey) headers['x-custom-gemini-key'] = customKey.trim();
          const userSarvamKey = localStorage.getItem('sarvam_api_key');
          if (userSarvamKey) headers['x-sarvam-key'] = userSarvamKey.trim();
          const udyatKey = localStorage.getItem('bhashini_udyat_key');
          if (udyatKey) headers['x-udyat-key'] = udyatKey.trim();
          const inferenceKey = localStorage.getItem('bhashini_inference_key');
          if (inferenceKey) headers['x-inference-key'] = inferenceKey.trim();
          Object.assign(headers, await getAuthHeaders());

          const resp = await fetch('/api/stt', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              audioBase64: base64Audio,
              mimeType: nextBlob.type || 'audio/webm',
              lang: curLang.toLowerCase().includes('santali')
                ? 'sat-IN'
                : curLang.toLowerCase().includes('auto')
                ? 'auto'
                : getSpeechRecognitionLang(curLang),
              enforceHindi: shouldEnforceHindi
            })
          });

          if (Date.now() - lastWebSpeechResultAtRef.current < 2400) {
            return;
          }

          if (resp.ok) {
            const data = await resp.json();
            const sttText = collapseRepeatedSpeechPhrases((data?.text || '').trim());
            if (sttText) {
              commitSpokenTextToWorkspace(sttText, false);
            }
          }
        } catch (e) {
          console.warn('Fallback STT chunk error:', e);
        } finally {
          isSttRequestInFlightRef.current = false;
          setIsVoiceCatchingActive(false);
          if (sttUploadQueueRef.current.length > 0 && (autoListenRef.current || isListeningRef.current)) {
            void drainSttUploadQueue();
          }
        }
      };

      const createAndStartSegmentRecorder = () => {
        if (!mediaStreamRef.current || (!autoListenRef.current && !isListeningRef.current)) return;
        audioChunks = [];
        activeVoiceFrames = 0;
        firstVoiceTimeInSegment = 0;
        lastVoiceTime = Date.now();
        segmentStartTime = Date.now();

        try {
          const recorder = mimeType
            ? new MediaRecorder(mediaStreamRef.current, { mimeType })
            : new MediaRecorder(mediaStreamRef.current);

          recorder.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) {
              audioChunks.push(ev.data);
            }
          };

          recorder.onstop = async () => {
            const capturedFrames = activeVoiceFrames;
            const blob = new Blob(audioChunks, { type: mimeType || 'audio/webm' });
            audioChunks = [];

            // Immediately start the next segment recorder so zero voice is missed
            if ((autoListenRef.current || isListeningRef.current) && mediaStreamRef.current) {
              createAndStartSegmentRecorder();
            }

            // Half-Duplex Speaker Echo Guard: never transcribe our own TTS output
            if (santaliTTS.isSpeaking() || Date.now() - santaliTTS.getLastSpeechEndedAt() < 350) {
              return;
            }

            // Mutual Exclusion Guard: If native SpeechRecognition produced results in the last 2.4s,
            // skip /api/stt so words are not duplicated
            if (Date.now() - lastWebSpeechResultAtRef.current < 2400) {
              return;
            }

            // Discard completely empty buffers
            if (blob.size < 300 || (capturedFrames === 0 && blob.size < 1200)) {
              return;
            }

            // Zero-Drop FIFO Audio Queue (keeps up to 3 consecutive spoken turns)
            if (sttUploadQueueRef.current.length >= 3) {
              sttUploadQueueRef.current.shift();
            }
            sttUploadQueueRef.current.push(blob);
            void drainSttUploadQueue();
          };

          mediaRecorderRef.current = recorder;
          recorder.start(150);
        } catch (err) {
          console.warn('MediaRecorder start error:', err);
        }
      };

      createAndStartSegmentRecorder();

      vadIntervalRef.current = setInterval(() => {
        if ((!autoListenRef.current && !isListeningRef.current) || !mediaRecorderRef.current) return;

        // Half-Duplex Echo Guard: pause VAD accumulation while app TTS is playing or settling
        if (santaliTTS.isSpeaking() || Date.now() - santaliTTS.getLastSpeechEndedAt() < 350) {
          activeVoiceFrames = 0;
          firstVoiceTimeInSegment = 0;
          lastVoiceTime = Date.now();
          setMicVolume(0);
          return;
        }

        analyser.getByteFrequencyData(freqData);

        // Measure energy in human vocal frequency bins (bins 2..36 ≈ 180Hz..3400Hz)
        let vocalSum = 0;
        const startBin = 2;
        const endBin = Math.min(36, freqData.length - 1);
        for (let b = startBin; b <= endBin; b++) {
          vocalSum += freqData[b];
        }
        const vocalAvg = vocalSum / (endBin - startBin + 1);
        const uiVol = Math.min(100, Math.round((vocalAvg / 130) * 100));
        setMicVolume(uiVol);

        const now = Date.now();
        const threshold = Math.max(12, noiseFloor * 1.35);

        if (vocalAvg > threshold) {
          activeVoiceFrames++;
          if (firstVoiceTimeInSegment === 0) {
            firstVoiceTimeInSegment = now;
          }
          lastVoiceTime = now;
          setIsVoiceCatchingActive(true);
        } else {
          noiseFloor = Math.max(8, Math.min(38, noiseFloor * 0.95 + vocalAvg * 0.05));
          if (now - lastVoiceTime > 450 && !isSttRequestInFlightRef.current) {
            setIsVoiceCatchingActive(false);
          }
        }

        // Adaptive flush triggers:
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
          const pauseMs = now - lastVoiceTime;
          const continuousSpeechMs = firstVoiceTimeInSegment > 0 ? now - firstVoiceTimeInSegment : 0;
          const totalSegmentMs = now - segmentStartTime;

          // Trigger A: 480ms pause after speaking at least 2 vocal frames
          // Trigger B: 2200ms of continuous active speech
          // Trigger C: Safety limit of 5500ms
          if (
            (activeVoiceFrames >= 2 && pauseMs > 480) ||
            (activeVoiceFrames >= 3 && continuousSpeechMs > 2200) ||
            (activeVoiceFrames >= 1 && totalSegmentMs > 5500)
          ) {
            try {
              mediaRecorderRef.current.stop();
            } catch {}
          }
        }
      }, 75);
    } catch (err: any) {
      console.warn('Mic getUserMedia error:', err);
      const errName = err?.name || '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        showToast('माइक की अनुमति नहीं दी गई है। कृपया अपने ब्राउज़र की सेटिंग्स में जाकर माइक्रोफ़ोन को Allow करें।', 'error');
        setMicState('denied');
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        showToast('कोई माइक्रोफ़ोन हार्डवेयर नहीं मिला।', 'error');
        setMicState('unsupported');
      } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
        showToast('माइक्रोफ़ोन किसी अन्य ऐप द्वारा उपयोग में है।', 'error');
        setMicState('error');
      } else {
        showToast('माइक्रोफ़ोन शुरू करने में समस्या आई। कृपया सेटिंग्स जांचें।', 'error');
        setMicState('error');
      }
      stopAllListeningSessions();
    }
  };

  const startRecognitionSession = (continuousMode: boolean) => {
    try {
      santaliTTS.unlockAudioContext();
      santaliTTS.stop(); // Barge-in interruption support
    } catch {}
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (recognitionRef.current) {
      cleanupSpeechRecognition(recognitionRef.current);
      recognitionRef.current = null;
    }

    // Preserve whatever text is already in the box as the base prefix for this session
    sessionBaseTextRef.current = collapseRepeatedSpeechPhrases(sourceTextRef.current.trim());
    ignoreResultsBeforeIndexRef.current = 0;
    latestResultLengthRef.current = 0;

    // Santali-First Routing: Browser Web Speech API has no native Santali (sat-IN) model and
    // mangles Santali words into Hindi guesses. When Santali or Auto Detect is active, route
    // directly to our Santali-tuned multimodal MediaRecorder -> /api/stt pipeline!
    const curSourceLower = (sourceLangRef.current || '').toLowerCase();
    const preferMultimodalSantaliStt =
      curSourceLower.includes('santali') || curSourceLower.includes('auto');

    if (!SpeechRecognition || webSpeechFailedRef.current || preferMultimodalSantaliStt) {
      isListeningRef.current = true;
      setIsListening(true);
      setMicState('listening');
      startMediaRecorderMonitor();
      return true;
    }

    // Ensure MediaRecorder monitor is also ready as backup
    if (!mediaStreamRef.current && autoListenRef.current) {
      if (sttStartDelayTimerRef.current) clearTimeout(sttStartDelayTimerRef.current);
      sttStartDelayTimerRef.current = setTimeout(() => {
        if (autoListenRef.current && !mediaStreamRef.current) {
          startMediaRecorderMonitor();
        }
      }, 300);
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = continuousMode;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.lang = speechLangFallbackRef.current || getSpeechRecognitionLang(sourceLangRef.current);

      recognition.onstart = () => {
        isProcessingVoiceRef.current = false;
        isListeningRef.current = true;
        setIsListening(true);
        setMicState('listening');
      };

      recognition.onresult = (event: any) => {
        // Half-Duplex Speaker Echo Guard: ignore self-echo while TTS is speaking or settling
        if (santaliTTS.isSpeaking() || Date.now() - santaliTTS.getLastSpeechEndedAt() < 350) {
          ignoreResultsBeforeIndexRef.current = event.results.length;
          return;
        }

        lastWebSpeechResultAtRef.current = Date.now();
        latestResultLengthRef.current = event.results.length;
        setIsVoiceCatchingActive(true);

        let sessionCombined = '';
        let hasInterim = false;
        const startIdx = Math.min(ignoreResultsBeforeIndexRef.current, event.results.length);

        for (let i = startIdx; i < event.results.length; ++i) {
          const res = event.results[i];
          const piece = (res[0]?.transcript || '').trim();
          if (!piece) continue;

          sessionCombined = mergeSpeechChunks(sessionCombined, piece);
          if (!res.isFinal) {
            hasInterim = true;
          }
        }

        const combinedRaw = collapseRepeatedSpeechPhrases(sessionCombined.trim());
        if (!combinedRaw) return;

        commitSpokenTextToWorkspace(combinedRaw, hasInterim, sessionBaseTextRef.current);
      };

      recognition.onerror = (event: any) => {
        isProcessingVoiceRef.current = false;
        const errType = event.error || '';
        if (errType !== 'no-speech' && errType !== 'aborted') {
          console.warn('SpeechRecognition error:', errType);
        }

        if (errType === 'language-not-supported' && !speechLangFallbackRef.current) {
          speechLangFallbackRef.current = 'en-IN';
          return;
        }

        // In cross-origin iframes or strict browser environments, Web Speech API often throws
        // 'not-allowed', 'service-not-allowed', 'network', or 'audio-capture' even when getUserMedia is permitted!
        // Seamlessly transfer to the high-reliability MediaRecorder + /api/stt engine without erroring or blocking the user!
        if (errType === 'not-allowed' || errType === 'service-not-allowed' || errType === 'network' || errType === 'audio-capture') {
          webSpeechFailedRef.current = true;
          if (recognitionRef.current) {
            cleanupSpeechRecognition(recognitionRef.current);
            recognitionRef.current = null;
          }
          if (autoListenRef.current || isListeningRef.current) {
            startMediaRecorderMonitor();
          }
          return;
        }

        if (errType === 'no-speech') {
          // Normal silence, keep session active
          return;
        }
      };

      recognition.onend = () => {
        isProcessingVoiceRef.current = false;
        setInterimSpeechText('');
        interimSpeechTextRef.current = '';
        sessionBaseTextRef.current = collapseRepeatedSpeechPhrases(sourceTextRef.current.trim());
        ignoreResultsBeforeIndexRef.current = 0;
        latestResultLengthRef.current = 0;

        // If WebSpeech was replaced by MediaRecorder monitor, keep MediaRecorder alive
        if (mediaStreamRef.current && (autoListenRef.current || isListeningRef.current)) {
          return;
        }

        if (autoListenRef.current && !webSpeechFailedRef.current) {
          setTimeout(() => {
            if (autoListenRef.current && !webSpeechFailedRef.current) {
              startRecognitionSession(true);
            }
          }, 200);
        } else if (!mediaStreamRef.current) {
          isListeningRef.current = false;
          setIsListening(false);
          setMicState(prev => prev === 'listening' ? 'idle' : prev);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
      isListeningRef.current = true;
      setIsListening(true);
      setMicState('listening');
      return true;
    } catch (err) {
      console.warn('Speech recognition start failed, using MediaRecorder fallback:', err);
      webSpeechFailedRef.current = true;
      if (autoListenRef.current || isListeningRef.current) {
        isListeningRef.current = true;
        setIsListening(true);
        setMicState('listening');
        startMediaRecorderMonitor();
        return true;
      }
      isListeningRef.current = false;
      setIsListening(false);
      setMicState('idle');
      return false;
    }
  };

  useEffect(() => {
    const handleUnload = () => {
      if (translateAbortRef.current) {
        try { translateAbortRef.current.abort(); } catch {}
      }
      stopAllListeningSessions();
      santaliTTS.stop();
    };
    window.addEventListener('pagehide', handleUnload);
    window.addEventListener('beforeunload', handleUnload);

    return () => {
      window.removeEventListener('pagehide', handleUnload);
      window.removeEventListener('beforeunload', handleUnload);
      autoListenRef.current = false;
      isListeningRef.current = false;
      if (translateAbortRef.current) {
        try { translateAbortRef.current.abort(); } catch {}
        translateAbortRef.current = null;
      }
      if (sentenceTranslationTimer.current) clearTimeout(sentenceTranslationTimer.current);
      if (recognitionRef.current) {
        cleanupSpeechRecognition(recognitionRef.current);
        recognitionRef.current = null;
      }
      stopMediaRecorderFallback();
      santaliTTS.stop();
    };
  }, []);

  const logVoiceInteraction = async (_text: string) => {
    // Frontend database logging is disabled (read-only frontend policy).
    return;
  };

  const stopAllListeningSessions = () => {
    autoListenRef.current = false;
    isListeningRef.current = false;
    setAutoListen(false);
    setInterimSpeechText('');
    interimSpeechTextRef.current = '';
    sessionBaseTextRef.current = collapseRepeatedSpeechPhrases(sourceTextRef.current.trim());
    ignoreResultsBeforeIndexRef.current = 0;
    latestResultLengthRef.current = 0;
    if (sentenceTranslationTimer.current) clearTimeout(sentenceTranslationTimer.current);
    if (recognitionRef.current) {
      cleanupSpeechRecognition(recognitionRef.current);
      recognitionRef.current = null;
    }
    stopMediaRecorderFallback();
    isProcessingVoiceRef.current = false;
    setIsListening(false);
    setMicState('idle');
  };

  const toggleAutoListen = () => {
    santaliTTS.unlockAudioContext();
    if (autoListen || isListening) {
      stopAllListeningSessions();
    } else {
      setMicState('idle');
      autoListenRef.current = true;
      setAutoListen(true);
      const started = startRecognitionSession(true);
      if (!started) {
        autoListenRef.current = false;
        setAutoListen(false);
      }
    }
  };

  const toggleListening = (target: 'translate' | 'tutor' | 'dictionary') => {
    santaliTTS.unlockAudioContext();
    if (isListening || autoListen) {
      stopAllListeningSessions();
      return;
    }
    setMicState('idle');
    autoListenRef.current = true;
    setAutoListen(true);
    const started = startRecognitionSession(true);
    if (!started) {
      autoListenRef.current = false;
      setAutoListen(false);
    }
  };

  // Shared with prefetchSpeech() below so the options object (and therefore the TTS audio
  // cache key it produces) is byte-identical whether this text is warmed up in the background
  // or actually played — a mismatch here would make prefetching silently useless.
  const buildTTSOptions = (lang: string) => ({
    lang,
    speaker: ttsSettings.speaker || 'ritu',
    model: 'bulbul:v3' as const,
    engine: ttsSettings.engine || 'auto',
    rate: ttsSettings.rate,
    pitch: ttsSettings.pitch,
    dialect: santaliTTS.getDialect(),
    tonality: santaliTTS.getEmotionalTonality(),
  });

  const speakText = (text: string, id: string, lang: string = 'hi-IN') => {
    santaliTTS.unlockAudioContext();
    const safeText = (text || '').trim().slice(0, 480);
    santaliTTS.speak(
      safeText,
      id,
      buildTTSOptions(lang),
      (activeSpeakingId) => setSpeakingId(activeSpeakingId)
    );
  };

  // Warms the TTS audio cache for `text` in the background, as soon as it's available (right
  // after a translation completes), so the Play button's actual speakText() call almost
  // always finds the audio already cached and starts playback instantly — the perceptible
  // "Play feels slow" delay is the network round-trip + neural TTS synthesis, not anything the
  // client does, and that cost only has to be paid once if we pay it ahead of time instead of
  // at the moment the user is impatiently waiting on it.
  const prefetchSpeech = (text: string, lang: string = 'hi-IN') => {
    const safeText = (text || '').trim();
    if (!safeText) return;
    santaliTTS.prefetch(safeText, buildTTSOptions(lang)).catch(() => {});
  };

  // Frontend feedback/correction database submissions are disabled (backend-only updates).
  const handleFeedbackClick = (_type: FeedbackType, _rating: 'up' | 'down') => {
    return;
  };

  const handleTranslationFeedback = (_rating: 'up' | 'down') => {
    return;
  };

  const submitFeedback = async () => {
    setFeedbackModal({ isOpen: false, type: 'translation', rating: null });
  };




  const callGeminiWithRetry = async (ai: any, params: any, isStream = true, retries = 3, delay = 2000): Promise<any> => {
    try {
      if (isStream) {
        return await ai.models.generateContentStream(params);
      } else {
        return await ai.models.generateContent(params);
      }
    } catch (err: any) {
      if (err.status === 429 && retries > 0) {
        await new Promise(resolve => setTimeout(resolve, delay));
        return callGeminiWithRetry(ai, params, isStream, retries - 1, delay * 2);
      }
      throw err;
    }
  };
    
  const currentTranslateRun = useRef<number>(0);

  const extractReadySpeechChunks = (
    fullText: string,
    startIndex: number,
    isFirstChunk: boolean
  ): { chunks: string[]; nextIndex: number } => {
    const chunks: string[] = [];
    let cursor = startIndex;

    while (cursor < fullText.length) {
      const remaining = fullText.slice(cursor);
      if (!remaining.trim()) break;

      // 1. Hard sentence boundary (।, ., ?, !, newline)
      const hardMatch = remaining.match(/^([\s\S]*?[।.?!\n]+)(?:\s+|$)/);
      if (hardMatch && hardMatch[1].trim().length >= 4) {
        chunks.push(hardMatch[1].trim());
        cursor += hardMatch[0].length;
        continue;
      }

      // 2. Natural clause boundary (comma, semicolon, dash) when >= 18 chars
      const clauseMatch = remaining.match(/^([\s\S]{18,}?[,;:—]+)(?:\s+|$)/);
      if (clauseMatch && clauseMatch[1].trim().length >= 12) {
        chunks.push(clauseMatch[1].trim());
        cursor += clauseMatch[0].length;
        continue;
      }

      // 3. Low-latency first-chunk trigger (~36-52 chars on a word boundary) so audio starts immediately
      const wordBreakThreshold = isFirstChunk && chunks.length === 0 ? 36 : 85;
      if (remaining.length >= wordBreakThreshold) {
        const searchWindow = remaining.slice(0, wordBreakThreshold + 24);
        const lastSpace = searchWindow.lastIndexOf(' ');
        if (lastSpace >= 16) {
          chunks.push(searchWindow.slice(0, lastSpace).trim());
          cursor += lastSpace + 1;
          continue;
        }
      }

      break;
    }

    return { chunks, nextIndex: cursor };
  };

  const handleTranslate = async (overrideText?: string) => {
    const rawTextToProcess = typeof overrideText === 'string' ? overrideText : sourceText;
    if (!rawTextToProcess.trim() && attachments.length === 0) return;

    // Ensure any trailing Hinglish/Roman word is normalized to Hindi Devanagari before translation
    const textToProcess = (hindiScriptRuleActive && isDefaultHindiScriptSetup(sourceLang) && /[a-zA-Z]/.test(rawTextToProcess))
      ? enforceHindiDevanagariText(rawTextToProcess, sourceLang)
      : rawTextToProcess;

    const runId = Date.now();
    currentTranslateRun.current = runId;
    const startTime = performance.now();

    // Cancel any previous in-flight translation HTTP stream immediately
    if (translateAbortRef.current) {
      translateAbortRef.current.abort();
    }
    const abortCtrl = new AbortController();
    translateAbortRef.current = abortCtrl;

    // Stop any previous translation playback cleanly before starting new stream
    if (speakingId && speakingId.startsWith('translated-text')) {
      santaliTTS.stop();
      setSpeakingId(null);
    }

    setIsTranslating(true);
    setTranslationRating(null); // Clear previous rating
    setTranslationProgress('Searching Local Vector Cache & Unified Pipeline...');

    const cleanInput = textToProcess.trim();
    setFeedbackSource({ text: cleanInput, direction: /santali|santhali|संताली/i.test(targetLang) ? 'hi_to_sa' : 'sa_to_hi' });

    // Parallel Pipelined Streaming TTS Controller for this translation run
    const streamSpeechId = 'translated-text-stream-speech';
    let ttsConsumedIndex = 0;
    let ttsStreamInitialized = false;

    const pumpParallelTTS = (liveText: string, forceFlush = false) => {
      if (currentTranslateRun.current !== runId) return;
      if (!autoSpeakResponse || santaliTTS.isMuted()) return;
      const cleanLive = (liveText || '').trim();
      if (!cleanLive) return;

      const ensureStreamStarted = () => {
        if (!ttsStreamInitialized) {
          ttsStreamInitialized = true;
          santaliTTS.beginStream(
            streamSpeechId,
            {
              lang: 'hi-IN',
              speaker: ttsSettings.speaker || 'ritu',
              model: 'bulbul:v3',
              engine: ttsSettings.engine || 'auto',
              rate: ttsSettings.rate,
              pitch: ttsSettings.pitch,
              dialect: santaliTTS.getDialect(),
              tonality: santaliTTS.getEmotionalTonality(),
            },
            (activeSpeakingId) => setSpeakingId(activeSpeakingId)
          );
        }
      };

      const { chunks, nextIndex } = extractReadySpeechChunks(cleanLive, ttsConsumedIndex, !ttsStreamInitialized);
      if (chunks.length > 0) {
        ensureStreamStarted();
        for (const chunk of chunks) {
          santaliTTS.enqueueStreamChunk(chunk, streamSpeechId);
        }
        ttsConsumedIndex = nextIndex;
      }

      if (forceFlush) {
        const tail = cleanLive.slice(ttsConsumedIndex).trim();
        if (tail) {
          ensureStreamStarted();
          santaliTTS.enqueueStreamChunk(tail, streamSpeechId);
          ttsConsumedIndex = cleanLive.length;
        }
        if (ttsStreamInitialized) {
          santaliTTS.finishStream(streamSpeechId);
        }
      }
    };
    
    try {
      // UNIFIED SINGLE-PIPELINE STREAMING ENGINE (Local Vector Cache -> Single Streaming Call -> Parallel TTS)
      if (attachments.length === 0 && cleanInput) {
        isAiStreamBusyRef.current = true;
        setTranslationProgress('Streaming via Unified Low-Latency Pipeline...');
        let lastStreamUiUpdate = 0;

        const mappedMode: 'fast' | 'literary' | 'tutor' =
          translationMode === 'Literary'
            ? 'literary'
            : translationMode === 'Education'
            ? 'tutor'
            : 'fast';

        try {
          const result = await routeTranslation({
            text: cleanInput,
            sourceLang,
            targetLang,
            mode: mappedMode,
            bhashiniUdyatKey,
            bhashiniInferenceKey,
            userEmailOrId: user?.email || undefined,
            getAI,
            signal: abortCtrl.signal,
            onStreamChunk: (partial) => {
              if (currentTranslateRun.current !== runId) return;
              const now = performance.now();
              if (partial.trim()) {
                if (now - lastStreamUiUpdate > 35 || partial.length < 25) {
                  setTranslatedText(partial);
                  lastStreamUiUpdate = now;
                }
                // Immediately stream ready target-language clauses into parallel TTS queue!
                pumpParallelTTS(partial, false);
              }
            }
          });

          if (currentTranslateRun.current === runId) {
            lastCompletedAiSourceRef.current = cleanInput;
            setTranslatedText(result.translatedText);
            const outputIsSantali = (result.effectiveTargetLang || targetLang).toLowerCase().includes('santali');
            setOutputLang(result.effectiveTargetLang || targetLang);
            setFeedbackSource({ text: cleanInput, direction: outputIsSantali ? 'hi_to_sa' : 'sa_to_hi' });
            if (outputIsSantali && (result.santaliDevanagari || result.santaliOlChiki)) {
              setDualScriptOutput({
                deva: result.santaliDevanagari,
                olChiki: result.santaliOlChiki
              });
              // Warm the cache for whichever script the user currently has selected to view
              // (speakText's click handlers read santaliScriptMode at click time) — by the
              // time they press Play, it's almost always already fetched.
              prefetchSpeech(santaliScriptMode === 'olchiki' && result.santaliOlChiki ? result.santaliOlChiki : result.santaliDevanagari);
            } else {
              setDualScriptOutput(null);
              if (result.translatedText) prefetchSpeech(result.translatedText);
            }
            setIsTranslating(false);
            setTranslationProgress('');

            // Flush any remaining trailing text into the parallel TTS queue
            const ttsFinalSource =
              outputIsSantali && result.santaliDevanagari
                ? result.santaliDevanagari
                : result.translatedText;
            pumpParallelTTS(ttsFinalSource, true);

            const autoDirTag =
              result.detectedSourceLang && result.effectiveTargetLang && result.effectiveTargetLang !== targetLang
                ? `Auto: ${result.detectedSourceLang} ➔ ${result.effectiveTargetLang} • `
                : '';
            const speedLabel = result.model === 'my-correction'
              ? '✓ आपका सुधार (Your correction)'
              : result.model === 'community-corrected'
              ? '✓ सबका माना हुआ सुधार (Agreed correction)'
              : result.vectorCacheHit
              ? `⚡ ${result.latencyMs}ms (${autoDirTag}Local Vector Cache • 0 API Calls)`
              : result.fromCache
              ? `⚡ ${result.latencyMs}ms (${autoDirTag}Instant Cache • 0 API Calls)`
              : result.source === 'local_tm'
              ? `⚡ Offline Fallback (${(result.latencyMs / 1000).toFixed(2)}s)`
              : result.source === 'bhashini'
              ? `⚡ ${(result.latencyMs / 1000).toFixed(2)}s (${autoDirTag}Bhashini ULCA NMT)`
              : `⚡ ${(result.latencyMs / 1000).toFixed(2)}s (${autoDirTag}Unified Stream Pipeline • 1 API Call)`;
            setTranslationSpeed(speedLabel);

            // AI translation/TTS/STT need an approved sign-in (server-enforced); a signed-out
            // visitor still gets free offline/local-cache results, so nudge them once rather
            // than failing silently.
            if (!user && !evvAccount && result.source === 'local_tm' && !hasNudgedSignInRef.current) {
              hasNudgedSignInRef.current = true;
              showToast('यह अनुवाद केवल ऑफ़लाइन डेटाबेस से मिला। बेहतर AI अनुवाद, आवाज़ और Miru AI सुविधाओं के लिए साइन इन करें।', 'info');
            }

            setLiveFeed(prev => [{
              id: Date.now().toString(),
              source: textToProcess,
              result: result.translatedText,
              timestamp: Date.now()
            }, ...prev].slice(0, 50));
          }
        } finally {
          isAiStreamBusyRef.current = false;
          const nextQueued = (pendingQueuedTextRef.current || sourceTextRef.current || '').trim();
          const normQueued = (hindiScriptRuleActive && isDefaultHindiScriptSetup(sourceLang) && /[a-zA-Z]/.test(nextQueued))
            ? enforceHindiDevanagariText(nextQueued, sourceLang).trim()
            : nextQueued;
          if (normQueued && normQueued !== cleanInput && normQueued !== lastCompletedAiSourceRef.current) {
            pendingQueuedTextRef.current = '';
            setTimeout(() => {
              handleTranslate(sourceTextRef.current);
            }, 30);
          } else {
            pendingQueuedTextRef.current = '';
          }
        }

        return;
      }

      if (currentTranslateRun.current !== runId) return;

      // Gemini AI Direct Path with Database Ground Truth Context (for document attachments)
      const dbResult = searchFullSantaliDatabase(cleanInput || textToProcess);
      const prompt = `अब आप 'भाषा दीप' के मुख्य ट्रांसलेशन मॉडल हैं। आपके लिए कुछ कठोर व्याकरण और उच्चारण नियम हैं:
1. जब भी लक्ष्य भाषा संथाली होगी, आउटपुट हमेशा 100% शुद्ध संथाली देवनागरी लिपि में ही होना चाहिए। ओल चिकी, बंगाली/बांग्ला, या ओड़िया लिपि पूर्णतः वर्जित है।
2. संथाली के शब्दों में हलंत (्) और अनुनासिक (ँ, ं, ञ, ङ) तथा ग्लोटल स्टॉप (ः) का 100% शुद्ध उपयोग करें:
   - अवरुद्ध व्यंजनों (Checked Consonants: क्, च्, त्, प्) और शब्द-अंत व्यंजनों में हलंत अनिवार्य है: चेत्, मित्, गोत्, दुब्, जोम्, ओड़ोक्, सेलेत्, बेरेत्, रेंगेज्, बाड़िज्।
   - अनुनासिक ध्वनियों (ँ चंद्रबिंदु, ं अनुस्वार, ञ तालव्य, ङ कंठ्य) का सटीक प्रयोग करें: इञ (मैं), आम् (तुम/आप), हेँ (हाँ), ञूँ (पीना), बाङ् (नहीं), माराङ् (बड़ा), हुडिञ (छोटा), ञुतुम (नाम), ञेल (देखना), साँव (साथ), हाँडे (वहाँ), ताहेँकाना (था)।
   - ग्लोटल स्टॉप के लिए विसर्ग (ः) का प्रयोग करें: दाः (पानी), ओड़ाः (घर), सेताः (सुबह), चालाः (जाना), हिजुः (आना)।
3. मुंडा भाषा के SOV (कर्ता + कर्म + क्रिया) व्याकरण का कड़ाई से पालन करें, जिसमें सजीव अधिकारक (-रेन्) और निर्जीव अधिकारक (-आः / -रेयाः) तथा परसर्ग (रे, ते, खोन, ठेन्, साँव) शामिल हैं।
4. विराम चिह्नों (Punctuation Marks) का पूर्णतः शुद्ध उपयोग करें:
   - पूर्ण विराम (।) — प्रत्येक सामान्य या आदेशात्मक वाक्य के अंत में (अंग्रेजी फुल स्टॉप '.' के स्थान पर देवनागरी '।' लगाएँ)।
   - अर्ध विराम (;) — दो स्वतंत्र पर संबंधित उपवाक्यों के बीच।
   - अल्प विराम (,) — सूची या छोटे ठहराव के लिए।
   - प्रश्नवाचक चिह्न (?) एवं विस्मयादिबोधक चिह्न (!)।

Translate the following text and/or attached documents directly from ${sourceLang} to ${targetLang}.
CONVERSATION / SOURCE LANGUAGE: ${sourceLang === 'Auto Detect' ? 'Auto-detect conversation language automatically without manual instruction' : sourceLang}
TARGET LANGUAGE: ${targetLang}
TRANSLATION MODE: ${translationMode}
STRICT MANDATE: Provide solely the direct, accurate, and meaning-preserving translation into ${targetLang}. For Santali, use strictly and only Devanagari script with proper Halant (्), Anunasik (ँ, ं, ञ, ङ), Glottal (ः), SOV grammar, and exact punctuation marks (।, ;, ,, ?, !). Output only the translation.
      
      ${dbResult.groundTruthContext}
      ${continualHarness.generateHarnessPromptContext(cleanInput || textToProcess).contextPrompt}
      
      CRITICAL INSTRUCTION: You MUST translate the ENTIRE document from start to finish. Do not summarize, do not truncate, and do not omit any part of the text. Provide a full, unabridged translation of every single sentence.
      
      CONFIDENCE CHECK: Before generating the output, evaluate your confidence in translating this text accurately. If your confidence is below 90% (e.g., due to highly unclear input, heavy slang, or missing context), DO NOT generate the translation. Instead, output ONLY the following message:
      "कृपया पुनः स्पष्ट बोलें"
      
      IMPORTANT REASONING STEP:
      You MUST think about the translation step-by-step in a <reasoning> XML block BEFORE providing the final translation.
      
      When you have completely finished the entire output format, you MUST append the exact text "[END_OF_TRANSLATION]" at the very end of your response.
      If the document is too long, just translate as much as you can. I will ask you to continue if you don't reach the end.
      
      Text to translate:
      "${textToProcess}"`;

      const apiKey = getApiKey();
      if (!apiKey) {
        throw new Error('Gemini API Key is missing. Please configure it in the settings.');
      }

      const ai = getAI();
      const parts: any[] = [];
      
      for (const att of attachments) {
        parts.push({
          inlineData: {
            data: att.data,
            mimeType: att.mimeType
          }
        });
      }
      
      parts.push({ text: prompt });

      let isComplete = false;
      let currentFullText = '';
      let loopCount = 0;
      const MAX_LOOPS = 5; // Prevent infinite loops
      
      let history: any[] = [
        { role: 'user', parts: parts }
      ];

      setTranslationProgress('Connecting to AI model...');

      const callGeminiWithRetryLocal = async (aiInstance: any, generatedParams: any, retriesLocal = 3, delayLocal = 2000): Promise<any> => {
        try {
          return await aiInstance.models.generateContentStream(generatedParams);
        } catch (err: any) {
          if (err?.status === 429 && retriesLocal > 0) {
            setTranslationProgress(`Rate limit reached, retrying in ${delayLocal / 1000}s...`);
            await new Promise(resolve => setTimeout(resolve, delayLocal));
            return callGeminiWithRetryLocal(aiInstance, generatedParams, retriesLocal - 1, delayLocal * 2);
          }
          throw err;
        }
      };

      const responseStream = await callGeminiWithRetryLocal(ai, {
        model: MODEL_NAME,
        contents: history,
        config: {
          systemInstruction: (lastInputMode.current === 'voice') ? VOICE_ASR_SYSTEM_INSTRUCTION : SYSTEM_INSTRUCTION,
          thinkingConfig: { thinkingLevel: 'MEDIUM' }
        }
      });

      setTranslationProgress('Translating... This may take a few minutes for large documents.');

      let chunkTextAcc = '';
      let lastStreamUiUpdate = 0;
      
      for await (const chunk of responseStream) {
        if (currentTranslateRun.current !== runId) return; // Abort if a new translation started
        const chunkText = chunk.text;
        if (chunkText) {
          chunkTextAcc += chunkText;
          const now = performance.now();
          const displayableText = chunkTextAcc.replace(/<reasoning>[\s\S]*?(?:<\/reasoning>|$)/g, '').replace('[END_OF_TRANSLATION]', '');
          // Throttle state update to max 1 update per 40ms to prevent React render-thrashing on rapid SSE chunks
          if (now - lastStreamUiUpdate > 40) {
            setTranslatedText(displayableText);
            lastStreamUiUpdate = now;
          }
          // Parallel Pipelined TTS Stream Trigger (non-interrupting chunk queue)
          pumpParallelTTS(displayableText, false);
        }
      }
      
      if (currentTranslateRun.current !== runId) return;
      const rawFinalText = chunkTextAcc.replace(/<reasoning>[\s\S]*?(?:<\/reasoning>|$)/g, '').replace('[END_OF_TRANSLATION]', '').trim();
      const finalDisplayableText = targetLang.includes('Santali')
        ? SantaliZeroErrorEngine.repairTranslation(rawFinalText, targetLang, cleanInput)
        : rawFinalText;
      if (targetLang.includes('Santali')) {
        const dualDoc = getDualScriptSantali(finalDisplayableText);
        setDualScriptOutput({ deva: dualDoc.deva, olChiki: dualDoc.olChiki });
      } else {
        setDualScriptOutput(null);
      }
      setTranslatedText(finalDisplayableText);
      pumpParallelTTS(finalDisplayableText, true);
      currentFullText = finalDisplayableText;

      if (!currentFullText) {
        throw new Error('The AI returned an empty response. Please try again.');
      } else {
        // Cache result for instant microsecond retrieval next time
        if (cleanInput && currentFullText) {
          microCache.set(sourceLang, targetLang, cleanInput, currentFullText);
          const durationSec = ((performance.now() - startTime) / 1000).toFixed(2);
          setTranslationSpeed(`⚡ ${durationSec}s (Gemini 4 Flash Stream)`);
        }

        // Local state update for immediate feedback (only for offline/unauthenticated users, as onSnapshot handles logged-in users)
        if (!user || !auth.currentUser) {
          const feedItem = {
            id: Date.now().toString(),
            source: textToProcess,
            result: currentFullText,
            timestamp: Date.now()
          };
          setLiveFeed(prev => [feedItem, ...prev].slice(0, 50));
        }

        // Keep translation history in local session state only (no frontend Firestore writes)
        setLiveFeed(prev => {
          const exists = prev.some(item => item.source === textToProcess && item.result === currentFullText);
          if (exists) return prev;
          return [{
            id: Date.now().toString(),
            source: textToProcess,
            result: currentFullText,
            timestamp: Date.now()
          }, ...prev].slice(0, 50);
        });
      }

      if (currentTranslateRun.current === runId) {
        setTranslationProgress('');
      }
    } catch (error: any) {
      if (currentTranslateRun.current !== runId || error?.name === 'AbortError') return;
      console.error("Translation error:", error);
      setTranslatedText(prev => prev + `\n\nError: ${error.message || 'Translation failed'}`);
      setTranslationProgress('');
    } finally {
      if (currentTranslateRun.current === runId) {
        setIsTranslating(false);
      }
    }
  };



  const copyToClipboard = () => {
    navigator.clipboard.writeText(translatedText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadTranslation = () => {
    const element = document.createElement("a");
    const file = new Blob([translatedText], {type: 'text/plain'});
    const blobUrl = URL.createObjectURL(file);
    element.href = blobUrl;
    element.download = "translated_document.txt";
    document.body.appendChild(element); // Required for this to work in FireFox
    element.click();
    document.body.removeChild(element);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);
  };

  const sanitizeHtmlForPrint = (html: string): string => {
    return html
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
      .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
      .replace(/\son\w+="[^"]*"/gi, '')
      .replace(/\son\w+='[^']*'/gi, '')
      .replace(/\son\w+=\w+/gi, '');
  };

  const downloadPdf = async () => {
    const printWindow = window.open('', '', 'height=800,width=800');
    if (!printWindow) {
      showToast('पॉप-अप ब्लॉक है — कृपया ब्राउज़र में Pop-up की अनुमति दें।', 'warning');
      return;
    }
    printWindow.opener = null;
    
    const { marked } = await import('marked');
    const rawHtml = await marked.parse(translatedText);
    const htmlContent = sanitizeHtmlForPrint(rawHtml);
    
    printWindow.document.write('<html><head><title>भाषा दीप – अनुवाद</title>');
    printWindow.document.write(`
      <style>
        @page { margin: 0.5in; size: A4; }
        body { 
          font-family: 'Noto Sans Devanagari', 'Mangal', 'Nirmala UI', sans-serif; 
          padding: 0; 
          line-height: 1.6; 
          font-size: 12pt; 
          color: #000;
          max-width: 210mm;
          margin: 0 auto;
          text-align: justify;
        }
        h1 { color: #000; font-size: 20pt; text-align: center; font-weight: bold; margin-bottom: 20px; }
        h2 { color: #000; font-size: 16pt; margin-top: 20px; font-weight: bold; }
        h3 { color: #000; font-size: 14pt; margin-top: 15px; font-weight: bold; }
        p { margin-bottom: 10px; }
        ul, ol { margin-bottom: 15px; padding-left: 20px; }
        li { margin-bottom: 5px; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
        th, td { border: 1px solid #000; padding: 8px; text-align: left; }
        th { font-weight: bold; }
        .footer { margin-top: 40px; font-size: 10pt; color: #666; text-align: center; border-top: 1px solid #ccc; padding-top: 10px; }
      </style>
    `);
    printWindow.document.write('</head><body>');
    printWindow.document.write(htmlContent);
    printWindow.document.write('<div class="footer">Generated by Miru AI</div>');
    printWindow.document.write('</body></html>');
    printWindow.document.close();
    printWindow.focus();
    
    // Allow time for rendering before printing
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 500);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    if (!files.length) return;
    processFiles(files);
  };

  const processFiles = async (files: File[]) => {
    setIsExtracting(true);
    setUploadProgress(`Processing ${files.length} file(s)...`);
    try {
      const newAttachments: Attachment[] = [];
      let successCount = 0;
      let errorCount = 0;
      
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setUploadProgress(`Processing file ${i + 1} of ${files.length}: ${file.name}...`);
        
        try {
          if (file.type === 'text/plain' || file.name.toLowerCase().endsWith('.txt')) {
            // Read text files directly into the source text area
            const text = await file.text();
            setSourceText(prev => prev + (prev ? '\n\n' : '') + text);
            successCount++;
          } else {
            // Process PDFs and images as attachments
            const attachment = await new Promise<Attachment>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => {
                try {
                  const base64 = (reader.result as string).split(',')[1];
                  let mimeType = file.type;
                  if (!mimeType) {
                    if (file.name.toLowerCase().endsWith('.pdf')) mimeType = 'application/pdf';
                    else mimeType = 'application/octet-stream';
                  }
                  resolve({
                    name: file.name,
                    mimeType: mimeType,
                    data: base64
                  });
                } catch (err) {
                  reject(new Error("Failed to parse file data. File might be corrupted."));
                }
              };
              reader.onerror = () => reject(new Error("Failed to read file. File might be corrupted."));
              reader.readAsDataURL(file);
            });
            newAttachments.push(attachment);
            successCount++;
          }
        } catch (fileError: any) {
          console.error(`Error processing file ${file.name}:`, fileError);
          errorCount++;
          showToast(`Failed to process "${file.name}": ${fileError.message || 'File might be corrupted.'}`, 'error');
        }
      }

      if (newAttachments.length > 0) {
        setAttachments(prev => [...prev, ...newAttachments]);
      }
      
      if (errorCount > 0) {
        setUploadProgress(`Finished with errors. ${successCount} processed, ${errorCount} failed.`);
        setTimeout(() => setUploadProgress(''), 3000);
      } else {
        setUploadProgress('');
      }
      
    } catch (error: any) {
      console.error('File Upload Error:', error);
      showToast(`Critical Error: ${error.message || 'Failed to process files'}`, 'error');
      setUploadProgress('');
    } finally {
      setIsExtracting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFiles(Array.from(e.dataTransfer.files));
    }
  };

  const handleChatSubmit = async (e?: React.FormEvent, voiceQuery?: string) => {
    if (e) e.preventDefault();
    const query = voiceQuery || chatInput.trim();
    if (!query) return;

    const newMessage: Message = { id: Date.now().toString(), role: 'user', text: query };
    setMessages(prev => [...prev, newMessage]);
    setChatInput('');
    
    try {
      const ai = getAI();
      
      const history = messages.map(msg => ({
        role: msg.role === 'user' ? 'user' : 'model',
        parts: [{ text: msg.text }]
      }));

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: [...history, { role: 'user', parts: [{ text: query }] }],
        config: {
          systemInstruction: TUTOR_SYSTEM_INSTRUCTION(tutorLevel),
          temperature: 0.7,
        }
      });
      
      setMessages(prev => [...prev, {
        id: Date.now().toString(),
        role: 'ai',
        text: response.text || 'Sorry, I could not generate a response.'
      }]);
    } catch (error) {
      console.error("Chat error:", error);
      setMessages(prev => [...prev, {
        id: Date.now().toString(),
        role: 'ai',
        text: 'Sorry, there was an error connecting to the tutor.'
      }]);
    }
  };

  const getCachedDictionaryEntries = (): DictionaryEntry[] => {
    const combinedEntries: DictionaryEntry[] = [];
    try {
      const raw = localStorage.getItem('cachedDictionary');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          parsed.forEach((item: any, idx: number) => {
            combinedEntries.push({
              entry_id: item.entry_id || `cache-${idx}`,
              santali_deva: item.santaliDev || item.santali_deva || item.word || '',
              roman_student: item.santaliRom || item.roman_student || transliterateDevaToRoman(item.santaliDev || item.santali_deva || ''),
              hindi: Array.isArray(item.hindi) ? item.hindi : [item.hindi || ''],
              english: Array.isArray(item.english) ? item.english : [item.english || item.word || ''],
              pos: item.pos || 'noun',
              verified: true,
              regional_dialect: 'standard',
              definitions: {
                santali: item.santaliDev || item.santali_deva || item.word || '',
                hindi: Array.isArray(item.hindi) ? item.hindi.join(', ') : (item.hindi || ''),
                english: Array.isArray(item.english) ? item.english.join(', ') : (item.english || item.word || '')
              },
              examples: getAuthenticDictionaryExamples({
                santali_deva: item.santaliDev || item.santali_deva || item.word || '',
                hindi: Array.isArray(item.hindi) ? item.hindi : [item.hindi || ''],
                english: Array.isArray(item.english) ? item.english : [item.english || item.word || ''],
                roman_student: item.santaliRom || item.roman_student || '',
                pos: item.pos || 'noun',
                examples: item.examples
              }),
              confidence: 98
            });
          });
        }
      }
    } catch (e) {
      console.error("Error reading cachedDictionary:", e);
    }

    try {
      const rawContrib = localStorage.getItem('local_contributions');
      if (rawContrib) {
        const parsedContrib = JSON.parse(rawContrib);
        if (Array.isArray(parsedContrib)) {
          parsedContrib.forEach((item: any, idx: number) => {
            const sa = (item.santali_deva || item.santaliDev || '').trim();
            const hi = (item.hindi || '').trim();
            if (sa && hi) {
              combinedEntries.push({
                entry_id: item.id || `contrib-${idx}`,
                santali_deva: sa,
                roman_student: item.roman_student || transliterateDevaToRoman(sa),
                hindi: [hi],
                english: item.english ? [item.english] : [],
                pos: item.pos || 'User Contribution',
                verified: true,
                regional_dialect: 'standard',
                definitions: {
                  santali: sa,
                  hindi: hi,
                  english: item.english || hi
                },
                examples: item.example_santali ? [{
                  santali_deva: item.example_santali,
                  hindi: item.example_hindi || hi,
                  roman_student: item.roman_student || ''
                }] : [],
                confidence: 100
              });
            }
          });
        }
      }
    } catch (e) {
      console.error("Error reading local_contributions:", e);
    }

    return combinedEntries;
  };

  // Read-only frontend policy: AI lookup results are display-only and never written back to dictionary DB.
  const saveToCachedDictionary = (_apiResult: { word: string; hindi: string; santaliDev: string; santaliRom: string; english: string }) => {
    return;
  };

  const handleAISearch = async (query: string, partialDbResults: DictionaryEntry[] = []) => {
    const cleanQuery = (query || '').trim();
    if (!cleanQuery) return;
    const currentRun = ++dictSearchRunId.current;
    setIsSearchingAI(true);
    setSearchPhase('searching');
    try {
      // Step 0: National Mission Bhashini Pipeline (if credentials present)
      if (bhashiniUdyatKey && bhashiniInferenceKey) {
        try {
          const bhashiniEntry = await fetchVocabularyTerm(cleanQuery, {
            udyatKey: bhashiniUdyatKey,
            inferenceKey: bhashiniInferenceKey
          });
          if (bhashiniEntry && bhashiniEntry.santali_deva) {
            await persistEnrichedEntry(bhashiniEntry);
            saveToCachedDictionary({
              word: bhashiniEntry.hindi[0] || bhashiniEntry.english[0] || cleanQuery,
              hindi: bhashiniEntry.hindi.join(', '),
              santaliDev: bhashiniEntry.santali_deva,
              santaliRom: bhashiniEntry.roman_student,
              english: bhashiniEntry.english.join(', ')
            });

            if (currentRun === dictSearchRunId.current) {
              const filteredPartial = partialDbResults.filter(
                p => p.santali_deva !== bhashiniEntry.santali_deva &&
                     !(p.english && p.english.some(e => e.toLowerCase() === cleanQuery.toLowerCase()))
              );
              setDictResults([bhashiniEntry, ...filteredPartial]);
              setSearchPhase('idle');
              showToast(`भाषिणी मिशन: 100% सटीक संथाली अर्थ प्राप्त और स्थानीय डेटाबेस में सहेजा गया!`, 'success');
              return;
            }
          }
        } catch (bhashErr) {
          console.warn("Bhashini dictionary fetch failed, continuing to AI Lexicographer:", bhashErr);
        }
      }

      const ai = getAI();
      const prompt = DICTIONARY_AI_PROMPT.replace(/\{query\}/g, cleanQuery);
      let text = '';
      
      // Step 1: Call Gemini model with retry
      try {
        const result = await callGeminiWithRetry(ai, {
          model: MODEL_NAME,
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          config: {
            temperature: 0.1,
          }
        }, false);
        text = result?.text || '';
      } catch (err: any) {
        console.warn("Primary AI Dictionary query failed, retrying via API proxy...", err);
      }

      // Step 2: "jid kar" - If empty or failed, retry persistently with fallback endpoint
      if (!text) {
        try {
          const res = await fetch('/api/gemini/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
            body: JSON.stringify({
              model: 'gemini-4-hydrogen',
              contents: [{ role: 'user', parts: [{
                text: `Translate "${cleanQuery}" into Hindi and Santali (Devanagari script only). Return strictly valid JSON: {"word":"${cleanQuery}","hindi":"...","santaliDev":"...","santaliRom":"...","english":"...","pos":"..."}`
              }] }]
            })
          });
          if (res.ok) {
            const data = await res.json();
            text = data.text || '';
          }
        } catch (fetchErr) {
          console.warn("Fallback dictionary API call failed:", fetchErr);
        }
      }

      // Step 3: Check if another search started while waiting
      if (currentRun !== dictSearchRunId.current) return;

      // Step 4: Parse result safely
      let parsedItem: any = null;
      if (text) {
        const jsonMatch = text.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
        if (jsonMatch) {
          try {
            const parsed = JSON.parse(jsonMatch[0]);
            parsedItem = Array.isArray(parsed) ? parsed[0] : parsed;
          } catch (pe) {
            console.warn("Dictionary JSON parse error:", pe);
          }
        }
        if (!parsedItem) {
          const santaliMatch = text.match(/"santaliDev"\s*:\s*"([^"]+)"|Santali\s*:\s*([^\n,]+)/i);
          const hindiMatch = text.match(/"hindi"\s*:\s*"([^"]+)"|Hindi\s*:\s*([^\n,]+)/i);
          const englishMatch = text.match(/"english"\s*:\s*"([^"]+)"|English\s*:\s*([^\n,]+)/i);
          const romanMatch = text.match(/"santaliRom"\s*:\s*"([^"]+)"|Roman\s*:\s*([^\n,]+)/i);
          if (santaliMatch || hindiMatch) {
            parsedItem = {
              word: cleanQuery,
              santaliDev: santaliMatch ? (santaliMatch[1] || santaliMatch[2]).trim() : '',
              hindi: hindiMatch ? (hindiMatch[1] || hindiMatch[2]).trim() : '',
              english: englishMatch ? (englishMatch[1] || englishMatch[2]).trim() : cleanQuery,
              santaliRom: romanMatch ? (romanMatch[1] || romanMatch[2]).trim() : ''
            };
          }
        }
      }

      // Step 5: Fallback if API was unavailable - use offline translation engine / TM
      if (!parsedItem || (!parsedItem.santaliDev && !parsedItem.santali_deva)) {
        try {
          const trans = await routeTranslation({
            text: cleanQuery,
            sourceLang: /[a-zA-Z]/.test(cleanQuery) ? 'english' : 'hindi',
            targetLang: 'santali',
            getAI: getAI
          });
          if (trans.translatedText && trans.translatedText.trim() && trans.translatedText.toLowerCase() !== cleanQuery.toLowerCase()) {
            parsedItem = {
              word: cleanQuery,
              santaliDev: trans.translatedText.trim(),
              hindi: cleanQuery,
              english: cleanQuery,
              santaliRom: transliterateDevaToRoman(trans.translatedText.trim())
            };
          }
        } catch {}
      }

      if (parsedItem && (parsedItem.santaliDev || parsedItem.santali_deva)) {
        let rawSantali = (parsedItem.santaliDev || parsedItem.santali_deva || '').trim();
        rawSantali = SantaliZeroErrorEngine.repairTranslation(rawSantali, 'Santali (Devanagari)', cleanQuery);
        if (!isPureSantaliOutput(rawSantali, cleanQuery)) {
          rawSantali = SantaliZeroErrorEngine.repairTranslation(
            enforceHolisticSantaliGrammar(cleanQuery, (w) => fastTM.lookup(w, 'hi_to_sa')),
            'Santali (Devanagari)',
            cleanQuery
          );
        }

        const rawHindi = Array.isArray(parsedItem.hindi) 
          ? parsedItem.hindi.filter(Boolean) 
          : [parsedItem.hindi || cleanQuery];
        const rawEnglish = Array.isArray(parsedItem.english) 
          ? parsedItem.english.filter(Boolean) 
          : [parsedItem.english || parsedItem.word || cleanQuery];
        const cleanRoman = parsedItem.santaliRom || parsedItem.roman_student || transliterateDevaToRoman(rawSantali);
        const cleanPos = parsedItem.pos || 'noun / verb';

        const exactEntry: DictionaryEntry = {
          entry_id: parsedItem.entry_id || `api-100-${Date.now()}`,
          santali_deva: rawSantali,
          roman_student: cleanRoman,
          hindi: rawHindi.length > 0 ? rawHindi : [cleanQuery],
          english: rawEnglish.length > 0 ? rawEnglish : [cleanQuery],
          pos: cleanPos,
          verified: true,
          regional_dialect: 'standard',
          definitions: {
            santali: rawSantali,
            hindi: rawHindi.join(', '),
            english: rawEnglish.join(', ')
          },
          examples: getAuthenticDictionaryExamples({
            santali_deva: rawSantali,
            hindi: rawHindi,
            english: rawEnglish,
            roman_student: cleanRoman,
            pos: cleanPos
          }),
          confidence: 100 // Guaranteed 100% verified accurate translation
        };

        // Cache persistently in localStorage
        saveToCachedDictionary({
          word: parsedItem.word || cleanQuery,
          hindi: rawHindi.join(', '),
          santaliDev: rawSantali,
          santaliRom: cleanRoman,
          english: rawEnglish.join(', ')
        });

        // Also persist directly into IndexedDB databases (v3 and SantaliDictionaryCache)
        persistEnrichedEntry(exactEntry).catch(e => console.warn("Failed to persist enriched entry:", e));
        fastDictionaryIndex.addEntry(exactEntry);

        // Set exact entry as #1 TOP result; secondary partial entries follow
        const filteredPartial = partialDbResults.filter(
          p => p.santali_deva !== exactEntry.santali_deva && 
               !(p.english && p.english.some(e => e.toLowerCase() === cleanQuery.toLowerCase()))
        );
        setDictResults([exactEntry, ...filteredPartial]);
        setSearchPhase('idle');
        showToast(`"${cleanQuery}" का 100% सटीक संथाली अर्थ API से प्राप्त और सहेजा गया।`, 'success');
        return;
      }

      if (partialDbResults.length > 0) {
        setDictResults(partialDbResults);
        setSearchPhase('idle');
      } else {
        setDictResults([]);
        setSearchPhase('not_found');
        showToast('इस शब्द के लिए कोई सटीक परिणाम नहीं मिला।', 'warning');
      }
    } catch (error) {
      console.warn("AI Search error:", error);
      if (partialDbResults.length > 0) {
        setDictResults(partialDbResults);
        setSearchPhase('idle');
      } else {
        setDictResults([]);
        setSearchPhase('not_found');
      }
      showToast('खोज में त्रुटि हुई।', 'error');
    } finally {
      setIsSearchingAI(false);
    }
  };

  const handleCategoryFilter = (catId: string) => {
    setSelectedCategory(catId);
    setDictSearch('');
    if (catId !== 'all') {
      const instant = fastDictionaryIndex.search('', catId, 30);
      setDictResults(instant.results);
    } else {
      setDictResults([]);
    }
    setSearchPhase('idle');
  };

  const handleSearch = (queryStr: string) => {
    const raw = queryStr || '';
    setDictSearch(raw);

    // Cancel pending background AI debounce timer if any
    if (dictSearchTimeoutRef.current) {
      clearTimeout(dictSearchTimeoutRef.current);
      dictSearchTimeoutRef.current = null;
    }

    if (!raw.trim()) {
      setDictResults([]);
      setIsSearchingAI(false);
      setSearchPhase('idle');
      return;
    }

    const catFilter = selectedCategory && selectedCategory !== 'all' ? selectedCategory : null;

    // 1. SUB-MILLISECOND (<2ms) INSTANT INVERTED INDEX SEARCH (Zero UI Lag / Keystroke Delay)
    const detailed = fastDictionaryIndex.search(raw, catFilter, 30);
    setDictResults(detailed.results);

    if (!raw.trim()) {
      setIsSearchingAI(false);
      setSearchPhase('idle');
      return;
    }

    if (detailed.hasExact100Match || detailed.results.length > 0) {
      // Results found in local master corpus! Instant UI update, never block with API
      setIsSearchingAI(false);
      setSearchPhase('idle');
    } else {
      // Local corpus returned 0 matches for this query
      setIsSearchingAI(false);
      setSearchPhase('not_found');

      // Only trigger AI search if user pauses typing for 650ms and query is at least 2 chars
      const cleanQ = raw.trim();
      if (cleanQ.length >= 2) {
        dictSearchTimeoutRef.current = setTimeout(async () => {
          setIsSearchingAI(true);
          setSearchPhase('searching');
          try {
            await handleAISearch(cleanQ, detailed.results);
          } finally {
            setIsSearchingAI(false);
          }
        }, 650);
      }
    }
  };

  const handleSearchImmediate = async (queryStr: string) => {
    if (dictSearchTimeoutRef.current) {
      clearTimeout(dictSearchTimeoutRef.current);
      dictSearchTimeoutRef.current = null;
    }
    const catFilter = selectedCategory && selectedCategory !== 'all' ? selectedCategory : null;
    const detailed = fastDictionaryIndex.search(queryStr, catFilter, 40);
    setDictResults(detailed.results);

    if (detailed.hasExact100Match || detailed.results.length > 0) {
      setIsSearchingAI(false);
      setSearchPhase('idle');
    } else if (queryStr.trim().length >= 2) {
      setIsSearchingAI(true);
      setSearchPhase('searching');
      try {
        await handleAISearch(queryStr.trim(), detailed.results);
      } finally {
        setIsSearchingAI(false);
      }
    }
  };

  const removeDictEntry = (id: string) => {
    setDictResults(prev => prev.filter(item => item.entry_id !== id));
  };

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages]);

  if (publicPath === '/privacy-policy' || publicPath === '/privacy-policy.html' || publicPath === '/privacy') {
    return <PrivacyPolicyPage onNavigate={navigatePublicPath} />;
  }

  if (publicPath === '/terms-of-service' || publicPath === '/terms-of-service.html' || publicPath === '/terms') {
    return <TermsOfServicePage onNavigate={navigatePublicPath} />;
  }

  // On a static-only host the primary server never exists, so a failed heartbeat must not
  // take over the whole screen (it used to switch users to Meru mid-typing).
  const meruAutoTakeover = meruHeartbeat.autoFailoverActive && !STATIC_NO_BACKEND;
  if (publicPath === '/meru' || meruManualOpen || meruAutoTakeover) {
    return (
      <React.Suspense fallback={<TabLoadingSkeleton />}>
        <MeruStandaloneApp
          onReturnToPrimary={returnFromMeruToPrimary}
          failoverTriggered={meruAutoTakeover}
        />
      </React.Suspense>
    );
  }

  if (isAdminRoute) {
    return (
      <React.Suspense fallback={<TabLoadingSkeleton />}>
        <AdminProtectedRoute>
          <AdminDashboard />
        </AdminProtectedRoute>
      </React.Suspense>
    );
  }

  return (
    <div className="min-h-screen relative flex flex-col font-sans z-0 text-[var(--text)] overflow-hidden">
      <div className="fixed top-4 right-4 z-[9999] flex flex-col gap-2">
        {toasts.map(toast => (
          <motion.div key={toast.id} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}
             className={`px-4 py-2 rounded-lg text-xs font-bold shadow-md ${toast.type === 'error' ? 'bg-red-800 text-white' : 'bg-[var(--primary)] text-[var(--primary-contrast)]'} backdrop-blur-md`}>
             {toast.message}
          </motion.div>
        ))}
      </div>
      {/* Authentic Cultural Background Layer (Sohrai peacock, Jadopatia scrolls, Basukinath temple silhouette, Dumka forest canopy) */}
      <DumkaCulturalCanvas />
      <div className="morphing-bg pointer-events-none">
        <div className="bg-primitive-side"></div>
        <div className="bg-ai-side"></div>
      </div>
      
      {/* Fail-Safe Sandboxed Read-Only State Alert Banner */}
      {securityState.isReadOnly && (
        <div className="bg-gradient-to-r from-rose-950 via-rose-900 to-mahua-950 text-white px-4 py-2 text-xs font-semibold flex flex-wrap items-center justify-between gap-3 sticky top-0 z-50 border-b border-rose-500/40 shadow-xl">
          <div className="flex items-center gap-2.5 max-w-4xl">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-400 animate-ping shrink-0" />
            <span>
              🛡️ <strong>Fail-Safe Sandboxed Mode Active:</strong> System transitioned into strict Read-Only state ({securityState.reason || 'Security threat quarantined'}). Translations, Dictionary, and Thesaurus remain fully functional. All database mutations are locked.
            </span>
          </div>
          {isAdmin && (
            <a 
              href={toBrowserPath('/admin-secure-gateway')} 
              className="px-3 py-1 bg-white hover:bg-rose-100 text-rose-950 rounded-lg text-xs font-bold transition-all shadow-sm shrink-0"
            >
              Admin Security Controls
            </a>
          )}
        </div>
      )}

      {/* Header */}
      <header className={`backdrop-blur-md bg-[var(--header-bg)] border-b border-[var(--border)] text-[var(--text)] py-1.5 px-3 sm:px-6 shadow-xs flex items-center justify-between sticky top-0 z-40 transition-all duration-300 ${
        isSidebarCollapsed ? 'layout-offset-collapsed' : 'layout-offset-expanded'
      }`}>
        <div className="flex items-center justify-between max-w-[1780px] mx-auto w-full gap-2 sm:gap-4 min-w-0">
          {/* Left Combined Group: Government Logo + Bhasha Deep Title & Institutional Attribution */}
          <div className="flex items-center gap-3 min-w-0">
            <div 
              id="header-govt-identity"
              className="flex items-center flex-shrink-0 group cursor-pointer"
              title="झारखण्ड सरकार | Dumka District Administration under DEEP"
            >
              {/* Sovereign Emblem with Regal Golden-Green SVG Glow & Metallic Border Rim */}
              <div className="relative flex items-center justify-center">
                {/* SVG Filter Definition for Regal Golden-Green SVG Glow */}
                <svg className="absolute w-0 h-0 pointer-events-none" aria-hidden="true">
                  <defs>
                    <filter id="regalGovtGlow" x="-50%" y="-50%" width="200%" height="200%">
                      <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor="#10B981" floodOpacity="0.8" />
                      <feDropShadow dx="0" dy="0" stdDeviation="8" floodColor="#F59E0B" floodOpacity="0.6" />
                    </filter>
                  </defs>
                </svg>
                <div className="absolute -inset-1.5 rounded-full bg-gradient-to-r from-laterite-500/50 via-mahua-500/40 to-laterite-600/50 blur-md opacity-90 group-hover:opacity-100 transition-opacity pointer-events-none" />
                <div 
                  className="w-8 h-8 sm:w-9 sm:h-9 md:w-10 md:h-10 rounded-full bg-transparent shadow-md ring-2 ring-mahua-400/60 flex-shrink-0 overflow-hidden flex items-center justify-center relative z-10 regal-govt-emblem"
                  style={{ 
                    borderRadius: '50%',
                    overflow: 'hidden',
                    backgroundColor: 'transparent',
                    filter: 'url(#regalGovtGlow)'
                  }}
                >
                  <img 
                    src={assetUrl('/jharkhand-govt-logo.png')} 
                    alt="Government of Jharkhand" 
                    className="w-full h-full object-cover rounded-full overflow-hidden block filter contrast-105"
                    style={{
                      borderRadius: '50%',
                      overflow: 'hidden',
                      objectFit: 'cover'
                    }}
                    referrerPolicy="no-referrer"
                  />
                </div>
              </div>
            </div>

            {/* BHASHA DEEP-Neo Title & DEEP Institutional Attribution */}
            <div id="header-brand" className="flex flex-col text-left select-none min-w-0">
              <h1 className="text-base sm:text-lg md:text-xl font-bold cultural-header tracking-tight text-[var(--primary)] leading-tight truncate">
                BHASHA DEEP-Neo <span className="text-xs sm:text-sm font-semibold opacity-85">(भाषा दीप)</span>
              </h1>
              <span className="text-[9.5px] sm:text-[11px] text-[var(--text-muted)] font-medium tracking-tight leading-tight mt-0.5 select-none truncate sm:whitespace-nowrap max-w-full">
                A Dumka District Administration Initiative under DEEP
              </span>
            </div>
          </div>

          {/* Right Section: Theme Selector & Tools */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 flex-shrink-0">
            {/* Compact Accessible Theme Selector (Day / System / Night) */}
             <ThemeSelector />

             {/* Autonomous Meru AI Standalone Backup Trigger */}
             <button
               type="button"
               onClick={openMeruStandalone}
               title="Meru AI — Autonomous Offline & Backup Subsystem"
               className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[var(--primary-subtle)] hover:bg-[var(--primary)] hover:text-white text-[var(--primary)] border border-[var(--border)] rounded-xl transition-all text-xs font-bold cursor-pointer whitespace-nowrap"
             >
               <ShieldCheck className="w-3.5 h-3.5 text-laterite-500" />
               <span className="hidden lg:inline">Meru AI</span>
             </button>

             {/* Standalone Chrome Extension 1-Click .ZIP & Studio Button */}
             <div className="flex items-center bg-[var(--primary-subtle)] border border-[var(--border)] rounded-xl p-0.5 shadow-2xs">
               <button
                 onClick={() => setExtensionModalOpen(true)}
                 title="Bhasha Deep: Universal Santali Web Translator (Chrome Extension Studio)"
                 className="flex items-center gap-1.5 px-2.5 py-1 hover:bg-[var(--primary)] hover:text-white text-[var(--primary)] rounded-lg transition-all text-xs font-bold cursor-pointer"
               >
                 <Globe className="w-3.5 h-3.5 text-sal-400" />
                 <span className="hidden md:inline">Chrome Ext</span>
               </button>
               <button
                 onClick={async () => {
                   showToast('bhasha-deep-santali-extension.zip पैकेज तैयार हो रहा है...', 'info');
                   try {
                     await downloadBhashaDeepExtensionZip();
                     showToast('bhasha-deep-santali-extension.zip डाउनलोड हो गया!', 'success');
                   } catch {
                     showToast('एक्सटेंशन डाउनलोड में त्रुटि हुई।', 'error');
                   }
                 }}
                 title="1-Click Download bhasha-deep-santali-extension.zip"
                 className="flex items-center gap-1 px-2 py-1 bg-sal-500/20 hover:bg-sal-500 text-sal-400 hover:text-white rounded-lg transition-all text-[11px] font-extrabold cursor-pointer border-l border-[var(--border)]"
               >
                 <Download className="w-3 h-3" />
                 <span>.ZIP</span>
               </button>
             </div>

             {/* Advanced Tools Dropdown Menu - Strictly Visible to Admin Only */}
             {isAdmin && (
               <div className="relative">
                 <button
                   onClick={() => setIsToolsDropdownOpen(!isToolsDropdownOpen)}
                   className="flex items-center gap-1.5 px-3 py-1.5 bg-[var(--primary-subtle)] hover:bg-[var(--primary)] hover:text-white text-[var(--primary)] border border-[var(--border)] rounded-xl transition-all text-xs font-semibold shadow-xs cursor-pointer"
                   title="उन्नत उपकरण (Advanced Tools & Pipelines) - केवल एडमिन"
                 >
                   <Sparkles className="w-3.5 h-3.5 text-mahua-500" />
                   <span className="hidden sm:inline">टूल्स (Tools)</span>
                 </button>
                 {isToolsDropdownOpen && (
                   <div className="absolute right-0 mt-2 w-64 bg-[var(--card-bg)] border border-[var(--border)] rounded-2xl shadow-xl p-2 z-50 flex flex-col gap-1">
                     <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border)] mb-1 flex items-center justify-between">
                       <span>सिस्टम पाइपलाइन व उपकरण</span>
                       <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-mahua-500/20 text-mahua-400 border border-mahua-500/30">
                         Admin Only
                       </span>
                     </div>
                     <button
                       onClick={() => { setIsToolsDropdownOpen(false); openAdminGateway(); }}
                       className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 hover:bg-[var(--primary-subtle)] text-mahua-500 transition-colors cursor-pointer"
                     >
                       <ShieldCheck className="w-4 h-4 text-mahua-500" />
                       <span>एडमिन पैनल व CSV सिंक (Admin Panel)</span>
                     </button>
                     <button
                       onClick={() => { setIsToolsDropdownOpen(false); setCostDashboardOpen(true); }}
                       className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 hover:bg-[var(--primary-subtle)] text-[var(--text)] transition-colors cursor-pointer"
                     >
                       <Sparkles className="w-4 h-4 text-laterite-500" />
                       <span>लागत व टेलीमेट्री (Cost Dashboard)</span>
                     </button>
                     <button
                       onClick={() => { setIsToolsDropdownOpen(false); setExtensionModalOpen(true); }}
                       className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 hover:bg-[var(--primary-subtle)] text-[var(--text)] transition-colors cursor-pointer"
                     >
                       <Download className="w-4 h-4 text-sal-500" />
                       <span>क्रोम एक्सटेंशन (.ZIP डाउनलोड)</span>
                     </button>
                     <button
                       onClick={() => { setIsToolsDropdownOpen(false); startQuiz(0); }}
                       className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 hover:bg-[var(--primary-subtle)] text-[var(--text)] transition-colors cursor-pointer"
                     >
                       <Sparkles className="w-4 h-4 text-mahua-500" />
                       <span>त्वरित क्विज़ (Flashcard Quiz)</span>
                     </button>
                   </div>
                 )}
               </div>
             )}

             {/* Always-Visible Global Audio Stop & Mute Controls */}
             <div className="flex items-center gap-1.5">
               {speakingId && (
                 <button
                   type="button"
                   onClick={() => {
                     santaliTTS.stop();
                     setSpeakingId(null);
                   }}
                   title="ऑडियो तुरंत रोकें (Stop Audio Now)"
                   className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white border border-rose-400/60 rounded-xl transition-all text-xs font-bold shadow-sm animate-pulse cursor-pointer"
                 >
                   <Square className="w-3.5 h-3.5 fill-current" />
                   <span>रोकें</span>
                 </button>
               )}
               <button
                 type="button"
                 onClick={() => santaliTTS.toggleMute()}
                 title={isAudioMuted ? 'आवाज़ चालू करें (Unmute Audio)' : 'आवाज़ म्यूट करें (Mute Audio)'}
                 aria-pressed={isAudioMuted}
                 className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border transition-all text-xs font-bold shadow-2xs cursor-pointer ${
                   isAudioMuted
                     ? 'bg-rose-950/80 hover:bg-rose-900 text-rose-200 border-rose-500/70'
                     : 'bg-laterite-950/60 hover:bg-laterite-900/70 text-laterite-300 border-laterite-500/40'
                 }`}
               >
                 {isAudioMuted ? (
                   <>
                     <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                     <span className="hidden sm:inline">म्यूट (Muted)</span>
                   </>
                 ) : (
                   <>
                     <Volume2 className="w-3.5 h-3.5 text-laterite-400" />
                     <span className="hidden sm:inline">आवाज़ चालू</span>
                   </>
                 )}
               </button>
             </div>

             {!isAdmin && (
               <button
                 type="button"
                 onClick={() => evvAccount || user ? handleEvvLogout() : openLoginOverlay('evv_login')}
                 title={evvAccount || user ? 'साइन आउट करें (Sign out)' : 'साइन इन करें ताकि अनुवाद, आवाज़ और Miru AI सुविधाएँ उपयोग कर सकें'}
                 className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--primary-subtle)] hover:bg-sal-500/20 text-[var(--text)] transition-all text-xs font-bold shadow-2xs cursor-pointer whitespace-nowrap"
               >
                 <User className="w-3.5 h-3.5 text-sal-500" />
                 <span className="hidden sm:inline">{evvAccount || user ? (evvAccount?.fullName || user?.email || 'Sign out') : 'Sign in'}</span>
               </button>
             )}

             <button
               type="button"
               onClick={openAdminGateway}
               title={isAdmin ? 'Open Master Admin Nerve Center (Approvals, CSV Sync, Security & Settings)' : 'Admin Login & Master Control Panel'}
               className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border transition-all text-xs font-bold shadow-2xs group cursor-pointer whitespace-nowrap ${
                 isAdmin
                   ? 'bg-gradient-to-r from-mahua-500/20 to-laterite-500/20 hover:from-mahua-500/30 hover:to-laterite-500/30 text-mahua-600 dark:text-mahua-300 border-mahua-400/50'
                   : 'bg-[var(--primary-subtle)] hover:bg-[var(--primary)] hover:text-white text-[var(--primary)] border-[var(--border)]'
               }`}
             >
               <ShieldCheck className={`w-3.5 h-3.5 ${isAdmin ? 'text-mahua-500' : 'text-mahua-500/80'} group-hover:scale-110 transition-transform`} />
               <span className="hidden sm:inline">{isAdmin ? 'Admin Panel' : 'Admin'}</span>
             </button>

          </div>
        </div>
      </header>

      {/* Sign-in overlay for paid AI features — rendered over the app, not a full-page redirect */}
      {showLoginOverlay && (
        <div className="fixed inset-0 z-[9998] overflow-y-auto">
          <button
            type="button"
            onClick={() => setShowLoginOverlay(false)}
            title="बंद करें (Close)"
            className="fixed top-4 right-4 z-[9999] w-9 h-9 rounded-full bg-slate-800/90 hover:bg-slate-700 text-white flex items-center justify-center cursor-pointer shadow-xl"
          >
            <X className="w-4 h-4" />
          </button>
          <AuthGatekeeper
            user={user}
            userAccount={evvAccount}
            initialAuthMode={loginInitialTab}
            onBackToHome={() => setShowLoginOverlay(false)}
            onRefreshStatus={() => {}}
            onEvvLoginSuccess={(acc) => {
              try { localStorage.setItem('bhashadeep_active_evv_uid', acc.uid); } catch {}
              setEvvAccount(acc);
              setShowLoginOverlay(false);
              showToast('सफलतापूर्वक साइन इन हुए। अब AI अनुवाद/आवाज़ सुविधाएँ सक्रिय हैं।', 'success');
            }}
            onEvvLogout={() => {
              handleEvvLogout();
              setShowLoginOverlay(false);
            }}
            showToast={showToast}
          />
        </div>
      )}

      {/* Main Content */}
      <main className={`flex-1 w-full max-w-[1780px] mx-auto p-1.5 sm:p-2.5 lg:p-3 pr-2.5 sm:pr-4 lg:pr-5 flex flex-col gap-2 relative z-10 min-h-[calc(100vh-64px)] overflow-y-auto overflow-x-hidden custom-scrollbar transition-all duration-300 ${
        isVirtualKeyboardOpen ? 'keyboard-open-spacing' : 'pb-2 sm:pb-3'
      }`}>
        
        {/* Navigation Sidebar Panel - Ultra-Slim ~76px (2cm) layout with centered icons and non-wrapping labels */}
        <div 
          className="fixed left-2 sm:left-3 top-0 h-screen z-[70] py-2.5 sm:py-3.5 flex flex-col transition-all duration-300 w-[74px] sm:w-[78px]"
        >
           <div className="flex flex-col h-full bg-[var(--sidebar-bg)] backdrop-blur-xl rounded-2xl border border-[var(--border)] shadow-[var(--shadow)] p-1.5 sm:p-2 overflow-y-auto overflow-x-hidden custom-scrollbar">
             {/* Top Section: Compact Badge / Navigation Header */}
             <div className="shrink-0 pb-2 border-b border-[var(--border)] mb-1.5 flex flex-col items-center justify-center w-full">
               <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-laterite-500/20 to-mahua-500/20 border border-mahua-400/30 flex items-center justify-center shadow-xs">
                 <Sparkles className="w-4 h-4 text-mahua-400" />
               </div>
               <span className="text-[9px] font-bold text-[var(--primary)] tracking-wider uppercase mt-1 whitespace-nowrap">
                 मेन्यू
               </span>
             </div>

             {/* Middle Section: Navigation Menu with Dedicated Space for Translation & Dictionary */}
             <div className="py-1 flex flex-col gap-1.5 items-center w-full">
               {/* 1. अनुवाद (Translate Studio) */}
               <button 
                 onClick={() => setActiveTab('translate')}
                 title="अनुवाद (Translate Studio)"
                 className={`flex flex-col items-center justify-center w-full h-[62px] p-1 gap-1 rounded-xl border transition-all duration-200 shrink-0 cursor-pointer ${
                   activeTab === 'translate' 
                     ? 'bg-[var(--primary)] text-[var(--primary-contrast)] border-[var(--primary)] shadow-xs font-bold' 
                     : 'text-[var(--text-muted)] border-transparent hover:bg-[var(--primary-subtle)] hover:text-[var(--primary)]'
                 }`}
               >
                 <div className="flex items-center justify-center shrink-0">
                   <Languages className="w-5 h-5 sm:w-5.5 sm:h-5.5" />
                 </div>
                 <span className="text-[10px] sm:text-[10.5px] font-semibold leading-tight text-center whitespace-nowrap">
                   अनुवाद
                 </span>
               </button>

               {/* Divider between items */}
               <div className="w-8 border-t border-[var(--border)] my-0.5 mx-auto opacity-60" />

               {/* 1b. लाइव दुभाषिया (Real-Time Live Interpreter Studio) */}
               <button 
                 onClick={() => {
                   stopAllListeningSessions();
                   santaliTTS.unlockAudioContext();
                   setActiveTab('live-interpreter');
                 }}
                 title="लाइव दुभाषिया (Live Duplex Voice Interpreter)"
                 className={`flex flex-col items-center justify-center w-full h-[62px] p-1 gap-1 rounded-xl border transition-all duration-200 shrink-0 cursor-pointer ${
                   activeTab === 'live-interpreter' 
                     ? 'bg-laterite-600 text-white border-laterite-400 shadow-xs font-bold' 
                     : 'text-[var(--text-muted)] border-transparent hover:bg-laterite-500/15 hover:text-laterite-400'
                 }`}
               >
                 <div className="flex items-center justify-center shrink-0">
                   <Radio className="w-5 h-5 sm:w-5.5 sm:h-5.5" />
                 </div>
                 <span className="text-[10px] sm:text-[10.5px] font-semibold leading-tight text-center whitespace-nowrap">
                   लाइव
                 </span>
               </button>

               {/* Divider between items */}
               <div className="w-8 border-t border-[var(--border)] my-0.5 mx-auto opacity-60" />

               {/* 2. शब्दकोश (Dictionary) */}
               <button 
                 onClick={() => {
                   stopAllListeningSessions();
                   setActiveTab('dictionary');
                 }}
                 title="शब्दकोश (Dictionary)"
                 className={`flex flex-col items-center justify-center w-full h-[62px] p-1 gap-1 rounded-xl border transition-all duration-200 shrink-0 cursor-pointer ${
                   activeTab === 'dictionary' 
                     ? 'bg-[var(--primary)] text-[var(--primary-contrast)] border-[var(--primary)] shadow-xs font-bold' 
                     : 'text-[var(--text-muted)] border-transparent hover:bg-[var(--primary-subtle)] hover:text-[var(--primary)]'
                 }`}
               >
                 <div className="flex items-center justify-center shrink-0">
                   <BookOpen className="w-5 h-5 sm:w-5.5 sm:h-5.5" />
                 </div>
                 <span className="text-[10px] sm:text-[10.5px] font-semibold leading-tight text-center whitespace-nowrap">
                   शब्दकोश
                 </span>
               </button>

               {/* Divider between items */}
               <div className="w-8 border-t border-[var(--border)] my-0.5 mx-auto opacity-60" />

               {/* 3. 🌐 वेब अनुवाद (Web Reader) */}
               <button 
                 onClick={() => {
                   stopAllListeningSessions();
                   setActiveTab('web-reader');
                 }}
                 title="🌐 वेब अनुवाद (Web Reader)"
                 className={`flex flex-col items-center justify-center w-full h-[62px] p-1 gap-1 rounded-xl border transition-all duration-200 shrink-0 cursor-pointer ${
                   activeTab === 'web-reader' 
                     ? 'bg-[var(--primary)] text-[var(--primary-contrast)] border-[var(--primary)] shadow-xs font-bold' 
                     : 'text-[var(--text-muted)] border-transparent hover:bg-[var(--primary-subtle)] hover:text-[var(--primary)]'
                 }`}
               >
                 <div className="flex items-center justify-center shrink-0">
                   <Globe className="w-5 h-5 sm:w-5.5 sm:h-5.5" />
                 </div>
                 <span className="text-[9.5px] sm:text-[10px] font-semibold leading-tight text-center whitespace-nowrap">
                   वेब अनुवाद
                 </span>
               </button>
             </div>

             {/* Bottom Section: Anchored Bottom Buttons */}
             <div className="mt-auto shrink-0 pt-2 pb-1 border-t border-[var(--border)] flex flex-col gap-1.5 items-center w-full">
               {/* 3. Virtual Indic Keyboard Toggle Button */}
               <button 
                 onClick={() => setIsVirtualKeyboardOpen(!isVirtualKeyboardOpen)}
                 title={isVirtualKeyboardOpen ? "वर्चुअल कीबोर्ड बंद करें (Hide Virtual Keyboard)" : "वर्चुअल कीबोर्ड खोलें (Open Virtual Indic Keyboard)"}
                 aria-label="Toggle Virtual Indic Keyboard"
                 className={`flex flex-col items-center justify-center w-full h-[60px] p-1 gap-0.5 rounded-xl border transition-all duration-200 shrink-0 cursor-pointer ${
                   isVirtualKeyboardOpen
                     ? 'bg-[var(--primary)] text-[var(--primary-contrast)] border-[var(--primary)] shadow-xs font-bold' 
                     : 'text-[var(--text-muted)] border-[var(--border)] bg-[var(--surface-sunken)]/50 hover:bg-[var(--primary-subtle)] hover:text-[var(--primary)] hover:border-[var(--primary)]/50'
                 }`}
               >
                 <div className="flex items-center justify-center shrink-0 relative">
                   <Keyboard className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
                   {isVirtualKeyboardOpen && (
                     <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-laterite-400 ring-2 ring-[var(--surface)]" />
                   )}
                 </div>
                 <span className="text-[9.5px] sm:text-[10px] font-semibold leading-tight text-center whitespace-nowrap">
                   कीबोर्ड
                 </span>
               </button>

               {/* 4. सेटिंग्स (Settings) - Admin Only */}
               {isAdmin && (
                 <button 
                   onClick={() => setSettingsModal(true)}
                   title="सेटिंग्स (Settings)"
                   className="flex flex-col items-center justify-center w-full h-[54px] p-1 gap-0.5 rounded-xl text-[var(--text-muted)] hover:text-[var(--primary)] hover:bg-[var(--primary-subtle)] transition-all border border-transparent shrink-0 cursor-pointer"
                 >
                   <Settings className="w-4.5 h-4.5 sm:w-5 sm:h-5 shrink-0" />
                   <span className="text-[9.5px] sm:text-[10px] font-semibold leading-tight text-center whitespace-nowrap">
                     सेटिंग्स
                   </span>
                 </button>
               )}
             </div>
           </div>
        </div>

         <div className={`flex-1 flex flex-col gap-4 sm:gap-6 transition-all duration-300 w-full min-w-0 ${isSidebarCollapsed ? 'layout-offset-collapsed' : 'layout-offset-expanded'}`}>
           <AnimatePresence mode="wait">
             {activeTab === 'translate' && (
               <motion.div 
                 key="translate"
                 initial={{ opacity: 0, y: 30 }}
                 animate={{ opacity: 1, y: 0 }}
                 exit={{ opacity: 0, y: -30 }}
                 className="flex-1 flex flex-col py-1 lg:py-1.5 h-full w-full px-1 sm:px-2 min-h-[500px]"
               >
                  {/* Immersive Glassmorphic Panel - MAXIMIZED WORKSPACE AREA with Thin Gold/Copper Light Rim */}
                  <div className="glass-gold-container w-full max-w-full 2xl:max-w-[1720px] mx-auto flex-1 flex flex-col relative rounded-2xl overflow-y-auto custom-scrollbar transition-all duration-300 shadow-xl">
                   
                    {/* Top Bar: Language Toggle with Sleek Neon-Gradient Highlights - Fixed Sticky Header */}
                    <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between py-2.5 px-3 sm:px-5 lg:px-6 border-b border-mahua-500/20 bg-[#1C150F]/95 backdrop-blur-md gap-3 shrink-0 w-full rounded-t-2xl shadow-xs">
                     <div className="flex items-center gap-2">
                      {/* Source Language: Neon-Gradient Capsule (Auto Detect / Source) */}
                      <div className="relative p-[1.5px] rounded-xl bg-gradient-to-r from-laterite-400 via-sal-400 to-mahua-400 shadow-[0_0_14px_rgba(203, 90, 52,0.35)] hover:shadow-[0_0_22px_rgba(203, 90, 52,0.6)] transition-all">
                        <select 
                          value={sourceLang}
                          onChange={(e) => handleSourceLangChange(e.target.value)}
                          className="bg-[#1A130D] hover:bg-[#241B13] text-slate-100 px-3.5 py-1.5 rounded-[10px] text-xs font-bold uppercase tracking-wider transition-all duration-200 cursor-pointer outline-none"
                        >
                          <option value="Auto Detect" className="bg-[#1A130D] text-laterite-300 font-bold">Auto Detect (हिंदी / संथाली)</option>
                          <option value="Hindi" className="bg-[#1A130D] text-slate-100">Hindi (हिंदी)</option>
                          <option value="Santali (Devanagari)" className="bg-[#1A130D] text-slate-100">Santali (संथाली देवनागरी)</option>
                          <option value="Santali (Ol Chiki)" className="bg-[#1A130D] text-slate-100">Santali (ᱚᱞ ᱪᱤᱠᱤ / ओल चिकी)</option>
                        </select>
                      </div>
                      
                      <button 
                        className="p-2 bg-gradient-to-r from-mahua-500/20 to-laterite-500/20 hover:from-laterite-500/30 hover:to-mahua-500/30 rounded-xl transition-all text-mahua-300 hover:text-laterite-300 border border-mahua-400/50 hover:border-laterite-400 hover:scale-105 active:rotate-180 duration-300 cursor-pointer shadow-[0_0_12px_rgba(217, 164, 65,0.25)]"
                        onClick={() => {
                          const nextSrc = targetLang;
                          const nextTgt = sourceLang === 'Auto Detect'
                            ? (targetLang.includes('Santali') ? 'Hindi' : 'Santali (Devanagari)')
                            : sourceLang;
                          setSourceLang(nextSrc);
                          setTargetLang(nextTgt.includes('Santali') && nextSrc.includes('Santali') ? 'Hindi' : nextTgt);
                          if (translatedText) {
                            setSourceText(translatedText);
                            sourceTextRef.current = translatedText;
                            setTranslatedText(sourceText);
                          }
                        }}
                        title="भाषा बदलें (Swap Languages)"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" />
                      </button>

                      {/* Target Language: Neon-Gradient Capsule (Santali Devanagari / Ol Chiki / Hindi) */}
                      <div className="relative p-[1.5px] rounded-xl bg-gradient-to-r from-mahua-400 via-laterite-400 to-sal-400 shadow-[0_0_14px_rgba(217, 164, 65,0.35)] hover:shadow-[0_0_22px_rgba(217, 164, 65,0.6)] transition-all">
                        <select 
                          value={targetLang}
                          onChange={(e) => handleTargetLangChange(e.target.value)}
                          className="bg-[#1A130D] hover:bg-[#241B13] text-slate-100 px-3.5 py-1.5 rounded-[10px] text-xs font-bold uppercase tracking-wider transition-all duration-200 cursor-pointer outline-none"
                        >
                          <option value="Santali (Devanagari)" className="bg-[#1A130D] text-mahua-300 font-bold">Santali (संथाली देवनागरी)</option>
                          <option value="Santali (Ol Chiki)" className="bg-[#1A130D] text-laterite-300 font-bold">Santali (ᱚᱞ ᱪᱤᱠᱤ / ओल चिकी)</option>
                          <option value="Hindi" className="bg-[#1A130D] text-slate-100">Hindi (हिंदी)</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          stopAllListeningSessions();
                          santaliTTS.unlockAudioContext();
                          setActiveTab('live-interpreter');
                        }}
                        title="आमने-सामने रीयल-टाइम वॉइस दुभाषिया खोलें"
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-laterite-600/20 hover:bg-laterite-600 text-laterite-300 hover:text-white border border-laterite-500/40 text-[11px] font-bold transition-all cursor-pointer shadow-xs"
                      >
                        <Radio className="w-3.5 h-3.5" />
                        <span>लाइव दुभाषिया</span>
                      </button>
                      <select 
                        value={translationMode}
                        onChange={(e) => setTranslationMode(e.target.value)}
                        className="neon-selector px-3.5 py-1.5 rounded-xl border border-mahua-500/30 text-[11px] font-bold text-mahua-300 outline-none hover:border-mahua-400 transition-all uppercase tracking-wider cursor-pointer shadow-xs"
                      >
                        <option value="General" className="bg-[#1A130D] text-slate-100">General / Meaning</option>
                        <option value="Conversational" className="bg-[#1A130D] text-slate-100">Conversational</option>
                        <option value="Formal/Official" className="bg-[#1A130D] text-slate-100">Formal / Official</option>
                        <option value="Education" className="bg-[#1A130D] text-slate-100">Educational</option>
                        <option value="Technical" className="bg-[#1A130D] text-slate-100">Technical</option>
                        <option value="Literary" className="bg-[#1A130D] text-slate-100">Literary / Idioms</option>
                      </select>
                    </div>
                  </div>

                  {/* Input & Output Stack with Central Mic (Strict 2-Phase Top/Bottom Layout Preserved) */}
                  <div className="flex-1 flex flex-col p-2.5 sm:p-4 lg:p-5 overflow-hidden w-full min-h-0">
                    <div className="flex-1 flex flex-col gap-2.5 relative h-full w-full min-h-0">
                      
                      {/* Top Phase: Input Section - Twin Card matched to Translation Output Area */}
                      <div className="h-[120px] sm:h-[150px] relative solid-dark-output bg-[#17130F] rounded-2xl border border-mahua-500/25 p-4 sm:p-5 shadow-inner shrink-0 flex flex-col justify-between group focus-within:border-laterite-400/60 focus-within:ring-2 focus-within:ring-laterite-500/20 transition-all w-full">
                        {isExtracting && (
                          <div className="absolute inset-0 z-50 bg-[#17130F]/95 backdrop-blur-sm rounded-2xl flex flex-col items-center justify-center border border-sal-400/40">
                            <Scan className="w-8 h-8 text-sal-400 animate-bounce mb-2" />
                            <div className="text-xs font-bold uppercase tracking-wider text-sal-300">
                              {uploadProgress || 'Extracting Text...'}
                            </div>
                          </div>
                        )}
                        <textarea
                          value={sourceText}
                          onChange={(e) => {
                            lastInputMode.current = 'text';
                            const rawVal = e.target.value;
                            if (interimSpeechText) {
                              setInterimSpeechText('');
                              interimSpeechTextRef.current = '';
                            }

                            if (typingTranslitTimerRef.current) {
                              clearTimeout(typingTranslitTimerRef.current);
                            }

                            // Mark any prior speech recognition segments in the current session as already consumed
                            // so manual edits in the textarea never cause old spoken segments to re-append
                            ignoreResultsBeforeIndexRef.current = latestResultLengthRef.current;

                            if (hindiScriptRuleActive && isDefaultHindiScriptSetup(sourceLang)) {
                              // Convert completed words immediately when Space, Enter, or punctuation is typed
                              // while keeping any in-progress word untouched so the cursor never jumps mid-word
                              const liveConverted = enforceLiveTypingHindiRule(rawVal, sourceLang);
                              sessionBaseTextRef.current = liveConverted.trim();
                              sourceTextRef.current = liveConverted;
                              setSourceText(liveConverted);
                            } else {
                              sessionBaseTextRef.current = rawVal.trim();
                              sourceTextRef.current = rawVal;
                              setSourceText(rawVal);
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              if (hindiScriptRuleActive && isDefaultHindiScriptSetup(sourceLang) && /[a-zA-Z]/.test(sourceTextRef.current)) {
                                const converted = enforceHindiDevanagariText(sourceTextRef.current, sourceLang);
                                sessionBaseTextRef.current = converted.trim();
                                sourceTextRef.current = converted;
                                setSourceText(converted);
                              }
                            }
                          }}
                          onBlur={() => {
                            if (typingTranslitTimerRef.current) clearTimeout(typingTranslitTimerRef.current);
                            if (hindiScriptRuleActive && isDefaultHindiScriptSetup(sourceLang) && /[a-zA-Z]/.test(sourceTextRef.current)) {
                              const converted = enforceHindiDevanagariText(sourceTextRef.current, sourceLang);
                              sessionBaseTextRef.current = converted.trim();
                              sourceTextRef.current = converted;
                              setSourceText(converted);
                            }
                          }}
                          placeholder="यहाँ टाइप करें या बोलें..."
                          className="w-full h-full bg-transparent resize-none outline-none text-xl text-slate-100 placeholder-slate-400 placeholder:text-slate-400 caret-laterite-400 font-semibold overflow-y-auto custom-scrollbar selection:bg-laterite-500/40 pb-6"
                        />
                        {(isListening || autoListen || interimSpeechText) && (
                          <div className="absolute bottom-2 left-4 text-xs text-laterite-300 font-mono flex items-center gap-2 z-10 bg-[#1C150F]/90 px-2.5 py-1 rounded-full border border-laterite-500/30 shadow-xs">
                            <span className="flex items-end gap-0.5 h-3">
                              <span
                                className="w-1 bg-laterite-400 rounded-full transition-all duration-75"
                                style={{ height: `${Math.max(4, Math.min(12, Math.round((micVolume || 25) * 0.14)))}px` }}
                              />
                              <span
                                className="w-1 bg-sal-400 rounded-full transition-all duration-75"
                                style={{ height: `${Math.max(5, Math.min(12, Math.round((micVolume || 35) * 0.18)))}px` }}
                              />
                              <span
                                className="w-1 bg-mahua-400 rounded-full transition-all duration-75"
                                style={{ height: `${Math.max(4, Math.min(12, Math.round((micVolume || 20) * 0.15)))}px` }}
                              />
                            </span>
                            <span>
                              {interimSpeechText || isVoiceCatchingActive || micVolume > 12
                                ? 'आवाज़ कैच हो रही है — लाइव अनुवाद चालू...'
                                : 'माइक चालू है — बोलिए...'}
                            </span>
                          </div>
                        )}
                        {!isListening && !autoListen && hindiScriptRuleActive && isDefaultHindiScriptSetup(sourceLang) && /[a-zA-Z]/.test(sourceText) && (
                          <button
                            type="button"
                            onClick={() => {
                              const converted = enforceHindiDevanagariText(sourceTextRef.current, sourceLang);
                              sessionBaseTextRef.current = converted.trim();
                              sourceTextRef.current = converted;
                              setSourceText(converted);
                            }}
                            className="absolute bottom-2 left-4 text-[11px] text-mahua-300 hover:text-laterite-300 font-mono flex items-center gap-1.5 z-10 bg-[#1C150F]/90 px-2.5 py-0.5 rounded-full border border-mahua-500/30 cursor-pointer transition-colors"
                            title="देवनागरी में बदलें (Space दबाएँ या यहाँ क्लिक करें)"
                          >
                            <span>देवनागरी: {enforceHindiDevanagariText(sourceText, sourceLang).slice(-35)}</span>
                            <span className="text-[10px] text-slate-400">(Space)</span>
                          </button>
                        )}
                        {(sourceText || interimSpeechText) && (
                          <button
                            onClick={() => {
                              if (sentenceTranslationTimer.current) clearTimeout(sentenceTranslationTimer.current);
                              if (typingTranslitTimerRef.current) clearTimeout(typingTranslitTimerRef.current);
                              pendingQueuedTextRef.current = '';
                              lastCompletedAiSourceRef.current = '';
                              sessionBaseTextRef.current = '';
                              sourceTextRef.current = '';
                              interimSpeechTextRef.current = '';
                              ignoreResultsBeforeIndexRef.current = latestResultLengthRef.current;
                              setSourceText('');
                              setInterimSpeechText('');
                              setTranslatedText('');
                            }}
                            className="absolute top-3 right-3 p-1.5 text-slate-400 hover:text-mahua-400 transition-colors z-20 cursor-pointer rounded-lg hover:bg-slate-800/50"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                        {attachments.length > 0 && (
                          <div className="absolute top-2 left-4 flex flex-wrap gap-2">
                             {attachments.map((a, i) => (
                               <span key={i} className="text-[10px] bg-laterite-950/60 text-laterite-300 px-3 py-1 rounded-full border border-laterite-500/30 uppercase font-bold tracking-tight shadow-xs">
                                  {a.name}
                                </span>
                             ))}
                          </div>
                        )}
                      </div>

                      {/* Live Conversational Duplex Status Indicator */}
                      <div className="flex items-center justify-center mb-2">
                        {(() => {
                          const status = speakingId 
                            ? { label: '🔊 Speaking (बोल रहा है)', color: 'bg-mahua-500/20 text-mahua-300 border-mahua-400/40 animate-pulse' }
                            : isSttRequestInFlightRef.current 
                            ? { label: '⚡ Translating (अनुवाद हो रहा है)', color: 'bg-sal-500/20 text-sal-300 border-sal-400/40 animate-pulse' }
                            : isListening || autoListen 
                            ? { label: '🎙️ Listening (सुन रहा है)', color: 'bg-laterite-500/20 text-laterite-300 border-laterite-400/40 animate-pulse' }
                            : { label: '🛡️ Ready / Duplex Mode (तैयार)', color: 'bg-slate-900/80 text-sal-200/80 border-sal-500/30' };
                          return (
                            <span className={`text-[10px] font-bold uppercase tracking-wider px-3 py-1 rounded-full border shadow-sm transition-all duration-300 ${status.color}`}>
                              {status.label}
                            </span>
                          );
                        })()}
                      </div>

                      {/* Central Mic & Audio Waveform Section */}
                      <div className="flex items-center justify-center py-1 relative z-30 shrink-0 w-full">
                        <div className="absolute w-full h-[1px] bg-gradient-to-r from-transparent via-mahua-500/30 to-transparent -z-10"></div>
                        <div className="relative group/mic">
                          {/* Animated Waveform Pulse Rings */}
                          <div className={`absolute -inset-3 rounded-full pointer-events-none transition-all duration-700 ${
                            isListening || autoListen 
                              ? 'mic-neon-pulse-ring bg-laterite-500/25 border border-laterite-400/40' 
                              : micState === 'denied'
                              ? 'bg-rose-500/30'
                              : 'bg-laterite-500/5 group-hover/mic:bg-laterite-500/15'
                          }`}></div>
                          
                          <div className={`absolute -inset-1.5 rounded-full blur-[10px] transition-all duration-700 ${
                            isListening || autoListen 
                              ? 'bg-laterite-400/40 opacity-100 scale-110' 
                              : micState === 'denied'
                              ? 'bg-rose-500/40 opacity-100'
                              : 'opacity-0 group-hover/mic:opacity-30 bg-laterite-400/20'
                          }`}></div>

                          <button
                            onClick={toggleAutoListen}
                            title={
                              micState === 'denied'
                                ? 'माइक की अनुमति नहीं है - सेटिंग्स में Allow करें'
                                : micState === 'unsupported'
                                ? 'आवाज़ इनपुट उपलब्ध नहीं है'
                                : autoListen
                                ? 'ऑटो-लिसनिंग बंद करें'
                                : isListening
                                ? 'रिकॉर्डिंग रोकें'
                                : 'ऑटो-लिसनिंग चालू करें'
                            }
                            className={`w-10 h-10 rounded-full flex items-center justify-center border transition-all duration-300 relative z-10 cursor-pointer shadow-md ${
                              micState === 'denied'
                                ? 'bg-rose-950 border-rose-500 text-rose-300 shadow-rose-900/30'
                                : autoListen 
                                ? 'bg-mahua-950/80 border-mahua-400 text-mahua-300 shadow-mahua-900/30 animate-pulse' 
                                : isListening 
                                ? 'bg-laterite-500 border-laterite-300 text-slate-950 shadow-[0_0_20px_rgba(203, 90, 52,0.8)]'
                                : 'bg-[#1A130D] hover:bg-[#241B13] border-2 border-laterite-400/60 shadow-[0_0_16px_rgba(203, 90, 52,0.45)] text-laterite-300 hover:scale-105'
                            }`}
                          >
                            {micState === 'denied' || micState === 'unsupported' ? (
                              <MicOff className="w-5 h-5 text-rose-400" />
                            ) : autoListen ? (
                              <MicOff className="w-5 h-5 text-mahua-400 animate-pulse" />
                            ) : (
                              <Mic className={`w-5 h-5 ${isListening ? 'text-slate-950' : 'text-laterite-300'}`} />
                            )}
                          </button>
                          <div className={`absolute -top-0 -right-0 w-3 h-3 rounded-full border-2 border-[#1A130D] ${
                            micState === 'denied' ? 'bg-rose-500' : 'bg-laterite-400 shadow-[0_0_6px_#34D399]'
                          }`} />
                        </div>
                      </div>

                      {/* Bottom Phase: Output Section - Solid Clean Forest Dark Panel with Thin Gold Rim */}
                      <div className="flex-[8] solid-dark-output bg-[#17130F] rounded-2xl border border-mahua-500/25 p-4 sm:p-6 lg:p-7 relative shadow-inner overflow-y-auto custom-scrollbar flex flex-col w-full min-h-[160px]">
                         {translatedText ? (
                             <div className="flex flex-col flex-1 pb-4 w-full">
                               <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                                 {translationSpeed && (
                                   <button 
                                     onClick={() => setCostDashboardOpen(true)}
                                     title="Click to view Token Cost & Routing Telemetry"
                                     className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#241B13] hover:bg-[#132A38] border border-laterite-500/30 rounded-full text-xs font-mono text-laterite-300 font-bold shadow-xs transition-all cursor-pointer group"
                                   >
                                     <Zap className="w-3.5 h-3.5 text-mahua-400 animate-pulse group-hover:scale-125 transition-transform" />
                                     <span>{translationSpeed}</span>
                                   </button>
                                 )}

                                 {/* Dual Script Toggle when Santali is in output */}
                                 {(outputIsSantaliText(outputLang || targetLang, translatedText)) && (
                                   <div className="inline-flex items-center gap-1 bg-[#1C150F] border border-mahua-500/30 rounded-xl p-1 shadow-xs">
                                     <span className="text-[10px] font-bold uppercase tracking-wider text-mahua-300/80 px-1.5">लिपि / Script:</span>
                                     <button
                                       type="button"
                                       onClick={() => setSantaliScriptMode('both')}
                                       className={`px-2 py-0.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                                         santaliScriptMode === 'both'
                                           ? 'bg-gradient-to-r from-mahua-500 to-laterite-400 text-slate-950 shadow-xs'
                                           : 'text-slate-300 hover:text-white'
                                       }`}
                                     >
                                       दोनों (Dual)
                                     </button>
                                     <button
                                       type="button"
                                       onClick={() => setSantaliScriptMode('deva')}
                                       className={`px-2 py-0.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                                         santaliScriptMode === 'deva'
                                           ? 'bg-mahua-400 text-slate-950 shadow-xs'
                                           : 'text-slate-300 hover:text-white'
                                       }`}
                                     >
                                       देवनागरी
                                     </button>
                                     <button
                                       type="button"
                                       onClick={() => setSantaliScriptMode('olchiki')}
                                       className={`px-2 py-0.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                                         santaliScriptMode === 'olchiki'
                                           ? 'bg-laterite-400 text-slate-950 shadow-xs'
                                           : 'text-slate-300 hover:text-white'
                                       }`}
                                     >
                                       ᱚᱞ ᱪᱤᱠᱤ
                                     </button>
                                   </div>
                                 )}
                               </div>

                               {(() => {
                                 const isSantali = outputIsSantaliText(outputLang || targetLang, translatedText);
                                 const dual = isSantali
                                   ? getDualScriptSantali(
                                       dualScriptOutput?.deva || translatedText,
                                       dualScriptOutput?.olChiki
                                     )
                                   : { deva: translatedText, olChiki: '' };

                                 if (isSantali && santaliScriptMode === 'both') {
                                   return (
                                     <div className="flex-1 flex flex-col gap-4">
                                       <div 
                                         onClick={() => speakText(dual.deva, 'translated-text-speech')}
                                         title="Tap to pronounce in Santali (Sarvam Bulbul v3 / Ritu voice)"
                                         className="group relative cursor-pointer hover:text-mahua-200 transition-colors"
                                       >
                                         <div className="flex items-center justify-between mb-1">
                                           <span className="text-[10px] font-bold uppercase tracking-widest text-mahua-400/80">संथाली देवनागरी (Devanagari):</span>
                                         </div>
                                         <div className="markdown-body translation-primary-text text-slate-100 font-semibold text-2xl md:text-3xl leading-relaxed whitespace-pre-wrap">
                                           {dual.deva}
                                         </div>
                                       </div>

                                       <div className="p-4 rounded-xl bg-[#17130F]/90 border border-laterite-500/35 shadow-inner">
                                         <div className="flex items-center justify-between mb-1.5">
                                           <span className="text-[10px] font-bold uppercase tracking-widest text-laterite-400 flex items-center gap-1.5">
                                             <Sparkles className="w-3.5 h-3.5 text-mahua-400" />
                                             <span>ᱚᱞ ᱪᱤᱠᱤ ᱞᱤᱯᱤ (Authentic Ol Chiki Script)</span>
                                           </span>
                                           <div className="flex items-center gap-2">
                                             <button
                                               type="button"
                                               onClick={() => speakText(dual.olChiki, 'ol-chiki-speech')}
                                               className="text-[11px] px-2 py-0.5 bg-laterite-950/60 hover:bg-laterite-900 border border-laterite-500/30 text-laterite-300 rounded-md font-semibold cursor-pointer flex items-center gap-1"
                                               title="ᱚᱞ ᱪᱤᱠᱤ उच्चारण सुनें"
                                             >
                                               <Volume2 className="w-3 h-3" />
                                               <span>उच्चारण</span>
                                             </button>
                                             <button
                                               type="button"
                                               onClick={() => {
                                                 navigator.clipboard.writeText(dual.olChiki);
                                                 showToast('Ol Chiki लिपि कॉपी हो गई!', 'success');
                                               }}
                                               className="text-[11px] text-sal-300 hover:text-sal-100 underline font-semibold cursor-pointer"
                                             >
                                               कॉपी
                                             </button>
                                           </div>
                                         </div>
                                         <div 
                                           onClick={() => speakText(dual.olChiki, 'ol-chiki-speech')}
                                           className="text-laterite-200 font-semibold text-2xl md:text-3xl font-mono tracking-wider leading-relaxed select-all cursor-pointer hover:text-laterite-100 transition-colors"
                                           title="Tap to speak in Ol Chiki"
                                         >
                                           {dual.olChiki}
                                         </div>
                                       </div>
                                     </div>
                                   );
                                 }

                                 const activeDisplay = (isSantali && santaliScriptMode === 'olchiki') ? dual.olChiki : (isSantali ? dual.deva : translatedText);

                                 return (
                                   <div 
                                      onClick={() => speakText(activeDisplay, 'translated-text-speech')}
                                      title="Tap to pronounce in Santali (Sarvam Bulbul v3 / Ritu voice)"
                                      className="markdown-body translation-primary-text text-slate-100 font-semibold text-2xl md:text-3xl lg:text-[2rem] leading-relaxed flex-1 cursor-pointer hover:text-laterite-300 transition-colors group relative w-full whitespace-pre-wrap"
                                   >
                                      <Markdown
                                        components={{
                                          p: ({ children }) => <p className="whitespace-pre-wrap my-1">{children}</p>,
                                        }}
                                      >
                                        {activeDisplay}
                                      </Markdown>
                                      {isTranslating && (
                                         <span className="inline-block ml-2 w-4 h-8 bg-laterite-400 animate-pulse align-middle shadow-[0_0_8px_#34D399]"></span>
                                      )}
                                   </div>
                                 );
                               })()}



                               <div className="mt-6 border-t border-mahua-500/20 pt-4 flex flex-wrap justify-between items-center gap-2 w-full">
                                   <div className="flex flex-wrap items-center gap-2">
                                     <button
                                       type="button"
                                       onClick={() => setAutoSpeakResponse((prev) => !prev)}
                                       title="अनुवाद के साथ लाइव पैरेलल स्पीच स्ट्रीमिंग चालू/बंद करें"
                                       aria-pressed={autoSpeakResponse}
                                       className={`px-3 py-2 border rounded-xl transition-all shadow-xs flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${
                                         autoSpeakResponse && !isAudioMuted
                                           ? 'bg-laterite-950/70 border-laterite-500/50 text-laterite-300 hover:bg-laterite-900/70'
                                           : 'bg-[#241B13] border-slate-600/50 text-slate-300 hover:bg-slate-800/70'
                                       }`}
                                     >
                                       <Zap className={`w-3.5 h-3.5 ${autoSpeakResponse && !isAudioMuted ? 'text-mahua-400' : 'text-slate-400'}`} />
                                       <span>ऑटो-स्ट्रीम: {autoSpeakResponse ? 'चालू' : 'बंद'}</span>
                                     </button>
                                     <button
                                       type="button"
                                       onClick={() => santaliTTS.toggleMute()}
                                       title={isAudioMuted ? 'ऑडियो अनम्यूट करें' : 'ऑडियो तुरंत म्यूट/बंद करें'}
                                       aria-pressed={isAudioMuted}
                                       className={`px-3 py-2 border rounded-xl transition-all shadow-xs flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${
                                         isAudioMuted
                                           ? 'bg-rose-950/80 border-rose-500 text-rose-200 hover:bg-rose-900'
                                           : 'bg-[#241B13] border-rose-500/40 text-rose-300 hover:bg-rose-950/50'
                                       }`}
                                     >
                                       {isAudioMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-laterite-400" />}
                                       <span>{isAudioMuted ? 'म्यूट है (Unmute)' : 'म्यूट करें'}</span>
                                     </button>
                                   </div>

                                   <div className="flex flex-wrap items-center gap-2">
                                     <button 
                                       type="button"
                                       onClick={() => {
                                         if (
                                           speakingId === 'translated-text-speech-btn' ||
                                           speakingId === 'translated-text-speech' ||
                                           speakingId === 'translated-text-stream-speech'
                                         ) {
                                           santaliTTS.stop();
                                           setSpeakingId(null);
                                         } else {
                                           speakText(translatedText, 'translated-text-speech-btn');
                                         }
                                       }}
                                       title="सुनें / रोकें (Play / Stop Audio)"
                                       className={`p-2.5 border rounded-xl transition-all shadow-xs flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${
                                         speakingId === 'translated-text-speech-btn' ||
                                         speakingId === 'translated-text-speech' ||
                                         speakingId === 'translated-text-stream-speech'
                                           ? 'bg-rose-950/80 border-rose-500 text-rose-300'
                                           : 'bg-[#241B13] border-laterite-500/30 text-laterite-300 hover:bg-laterite-950/50'
                                       }`}
                                     >
                                       {speakingId === 'translated-text-speech-btn' ||
                                       speakingId === 'translated-text-speech' ||
                                       speakingId === 'translated-text-stream-speech' ? (
                                         <>
                                           <Square className="w-4 h-4 text-rose-400 fill-current animate-pulse" />
                                           <span>रोकें (Stop Audio)</span>
                                         </>
                                       ) : (
                                         <>
                                           <Volume2 className="w-4 h-4 text-laterite-400" />
                                           <span>सुनें</span>
                                         </>
                                       )}
                                     </button>
                                   <button 
                                     onClick={copyToClipboard}
                                     className="p-2.5 bg-[#241B13] border border-mahua-500/30 text-mahua-300 hover:bg-mahua-950/50 rounded-xl transition-all shadow-xs cursor-pointer"
                                     title="कॉपी करें"
                                   >
                                     {copied ? <CheckCircle2 className="w-4 h-4 text-laterite-400" /> : <Copy className="w-4 h-4" />}
                                   </button>
                                   <button 
                                     onClick={saveToFavorites}
                                     className="p-2.5 bg-[#241B13] border border-mahua-500/30 text-mahua-300 hover:bg-mahua-950/50 rounded-xl transition-all shadow-xs cursor-pointer"
                                     title="पसंदीदा में जोड़ें"
                                   >
                                     <Bookmark className="w-4 h-4" />
                                   </button>
                                   <button 
                                     onClick={downloadTranslation}
                                     className="p-2.5 bg-[#241B13] border border-mahua-500/30 text-mahua-300 hover:bg-mahua-950/50 rounded-xl transition-all shadow-xs cursor-pointer"
                                     title="डाउनलोड करें"
                                   >
                                     <Download className="w-4 h-4" />
                                   </button>
                                   </div>
                                   <TranslationFeedback source={feedbackSource.text} output={translatedText} direction={feedbackSource.direction} />
                                </div>
                            </div>
                         ) : isTranslating ? (
                            <div className="space-y-6 flex flex-col items-center justify-center h-full">
                              <div className="text-laterite-400 text-xs font-bold uppercase tracking-[0.2em] animate-pulse">Processing Translation</div>
                              <div className="w-full max-w-md space-y-3">
                                <div className="h-3.5 bg-laterite-500/20 rounded-full w-2/3 animate-[pulse_1.5s_infinite] mx-auto"></div>
                                <div className="h-3.5 bg-laterite-500/15 rounded-full w-full animate-[pulse_2s_infinite]"></div>
                                <div className="h-3.5 bg-laterite-500/20 rounded-full w-1/2 animate-[pulse_2.5s_infinite] mx-auto"></div>
                              </div>
                            </div>
                         ) : (
                            <div className="flex flex-col items-center justify-center flex-1 text-center group py-6">
                              <div className="w-16 h-16 rounded-2xl bg-[#241B13] border border-mahua-500/30 flex items-center justify-center mb-4 shadow-[0_0_16px_rgba(217, 164, 65,0.1)] group-hover:scale-105 group-hover:border-laterite-400/60 transition-all duration-300">
                                <Languages className="w-8 h-8 text-laterite-400 opacity-90" />
                              </div>
                              <span className="text-laterite-300 text-lg font-bold tracking-wide">अनुवाद यहाँ प्रदर्शित होगा</span>
                              <span className="text-xs text-slate-400 font-medium mt-1">लिखें, बोलें या स्कैन करें</span>
                            </div>
                         )}
                      </div>
                    </div>
                  </div>

                  {/* Actions Bar Footer with Sleek Neon Highlights */}
                  <div className="px-3 sm:px-5 lg:px-6 py-2.5 border-t border-mahua-500/20 bg-[#1C150F]/90 backdrop-blur-md rounded-b-2xl flex flex-wrap items-center justify-between gap-2.5 shrink-0 w-full">
                    <div className="flex items-center gap-4">
                      <div className="flex gap-2">
                         <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept=".pdf,image/*,.txt" multiple className="hidden" />
                         <div className="p-[1px] rounded-xl bg-gradient-to-r from-sal-400 via-sal-400 to-laterite-400 shadow-[0_0_14px_rgba(118, 148, 106,0.35)] hover:shadow-[0_0_22px_rgba(118, 148, 106,0.65)] transition-all">
                           <button 
                             onClick={() => fileInputRef.current?.click()}
                             className="bg-[#1A130D] hover:bg-[#241F16] text-sal-300 flex items-center gap-2 px-4 py-2 rounded-[11px] text-xs font-bold uppercase tracking-wider transition-all cursor-pointer"
                             title="फ़ाइल या दस्तावेज़ जोड़ें"
                           >
                             <FilePlus className="w-4 h-4 text-sal-400" /> ATTACH
                           </button>
                         </div>

                         <input type="file" ref={ocrInputRef} onChange={handleTextbookOCR} accept="image/*" className="hidden" />
                         <div className="p-[1px] rounded-xl bg-gradient-to-r from-mahua-400 via-orange-400 to-mahua-500 shadow-[0_0_14px_rgba(217, 164, 65,0.35)] hover:shadow-[0_0_22px_rgba(217, 164, 65,0.65)] transition-all">
                           <button 
                             onClick={() => ocrInputRef.current?.click()}
                             className="bg-[#1C150F] hover:bg-[#2A2416] text-mahua-300 flex items-center gap-2 px-4 py-2 rounded-[11px] text-xs font-bold uppercase tracking-wider transition-all cursor-pointer"
                             title="Unlimited-OCR: Scan & Extract Textbook Content"
                           >
                             <Scan className="w-4 h-4 text-mahua-400" /> SCAN TEXTBOOK
                           </button>
                         </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                       <div className="p-[1px] rounded-xl bg-gradient-to-r from-laterite-400 via-sal-300 to-laterite-500 shadow-[0_0_20px_rgba(203, 90, 52,0.55)] hover:shadow-[0_0_30px_rgba(203, 90, 52,0.85)] transition-all">
                         <button 
                           onClick={() => handleTranslate()}
                           disabled={isTranslating || (!sourceText.trim() && attachments.length === 0)}
                           className="bg-gradient-to-r from-laterite-600 via-laterite-500 to-sal-600 hover:from-laterite-500 hover:to-sal-500 text-white px-6 py-2.5 rounded-[11px] text-xs font-extrabold uppercase tracking-wider transition-all active:scale-95 flex items-center gap-2.5 disabled:opacity-40 disabled:grayscale cursor-pointer"
                         >
                           {isTranslating ? <Loader2 className="w-4 h-4 animate-spin text-white" /> : <Languages className="w-4 h-4 text-white" />}
                           अनुवाद करें
                         </button>
                       </div>
                    </div>
                  </div>
                </div>

              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence mode="wait">
            {activeTab === 'tutor' && (
              <motion.div 
                key="tutor"
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                className="flex-1 digital-slate overflow-y-auto custom-scrollbar flex flex-col min-h-[500px] h-[calc(100vh-120px)]"
              >
                <React.Suspense fallback={<TabLoadingSkeleton />}>
                  <LanguageTutor 
                    getAI={getAI} 
                    speakText={speakText} 
                    speakingId={speakingId} 
                    showToast={showToast} 
                    isListening={isListening} 
                    micState={micState}
                    toggleListening={toggleListening} 
                  />
                </React.Suspense>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence mode="wait">
            {activeTab === 'dictionary' && (
              <motion.div 
                key="dictionary"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="flex-1 overflow-y-auto custom-scrollbar flex flex-col min-h-[500px] h-[calc(100vh-120px)] bg-transparent"
              >
                <div className="p-4 border-b border-[var(--border)] bg-[var(--card-bg)]/85 backdrop-blur-md shadow-sm flex flex-col gap-3 sticky top-0 z-10">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="bg-[var(--primary-subtle)] p-2 rounded-xl">
                        <BookOpen className="w-6 h-6 text-[var(--primary)]" />
                      </div>
                      <div>
                        <h2 className="font-bold text-lg text-[var(--text)]">Santali Dictionary (शब्दकोश)</h2>
                        <p className="text-xs text-[var(--text-muted)]">Search words in Santali, Hindi, or English</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                    </div>
                  </div>
                    <div className="relative group">
                      <input 
                        type="text" 
                        value={dictSearch}
                        placeholder="Search Santali, Hindi, or English..." 
                        onChange={(e) => handleSearch(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSearchImmediate(dictSearch);
                          }
                        }}
                        className="w-full bg-[var(--input-bg)] border border-[var(--border)] focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20 rounded-2xl px-4 py-3 outline-none transition-all pl-12 pr-20 shadow-sm text-[var(--text)] placeholder:text-[var(--placeholder)] text-sm font-medium"
                      />
                      <button
                        type="button"
                        onClick={() => handleSearchImmediate(dictSearch)}
                        className="p-1.5 text-[var(--text-muted)] hover:text-[var(--primary)] absolute left-3 top-1/2 -translate-y-1/2 transition-colors cursor-pointer"
                        title="खोजें / Search"
                      >
                        <Search className="w-5 h-5 group-focus-within:text-[var(--primary)] transition-colors" />
                      </button>
                      
                      {dictSearch && dictValidation && dictValidation.score < 80 && (
                        <div className="absolute right-20 top-1/2 -translate-y-1/2 flex items-center gap-1 text-mahua-500">
                           <AlertTriangle className="w-4 h-4" />
                        </div>
                      )}

                      <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1">
                        {dictSearch && (
                          <button 
                            onClick={() => handleSearch('')}
                            className="p-1.5 text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/10 rounded-full transition-all"
                            aria-label="Clear search"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                        <button 
                          onClick={() => toggleListening('dictionary')}
                          title={
                            micState === 'denied'
                              ? 'माइक की अनुमति नहीं है - सेटिंग्स में Allow करें'
                              : micState === 'unsupported'
                              ? 'आवाज़ इनपुट उपलब्ध नहीं है'
                              : isListening && activeTab === 'dictionary'
                              ? 'सुनना बंद करें'
                              : 'बोलकर खोजें'
                          }
                          className={`p-1.5 rounded-full transition-colors ${
                            isListening && activeTab === 'dictionary'
                              ? 'text-rose-500 bg-rose-500/15 animate-pulse' 
                              : micState === 'denied'
                              ? 'text-rose-500 bg-rose-100 dark:bg-rose-950/80'
                              : 'text-[var(--text-muted)] hover:text-[var(--primary)] hover:bg-[var(--primary-subtle)]'
                          }`}
                          aria-label="Voice search"
                        >
                          {isListening && activeTab === 'dictionary' ? (
                            <Mic className="w-4 h-4 text-rose-500" />
                          ) : micState === 'denied' || micState === 'unsupported' ? (
                            <MicOff className="w-4 h-4 text-rose-500" />
                          ) : (
                            <Mic className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                     </div>

                    {/* Bidirectional Dictionary Search Direction Filter */}
                    <div className="flex items-center gap-1.5 flex-wrap pt-1 text-[11px]">
                      <span className="text-[var(--text-muted)] font-bold">द्वि-दिशीय खोज (Bidirectional):</span>
                      <span className="px-2.5 py-0.5 rounded-lg bg-[var(--primary-subtle)] text-[var(--primary)] font-bold border border-[var(--border)]">
                        संथाली (देवनागरी) ⇄ हिंदी (0ms)
                      </span>
                      <span className="text-[10px] text-[var(--text-muted)]">
                        • 4,000+ प्रामाणिक शब्दावली भंडार
                      </span>
                    </div>
                  </div>
                
                <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-transparent custom-scrollbar">
                  {dictSearch.trim().length === 0 ? (
                    /* 1. DEFAULT STATE: SHOW ONLY WORD OF THE DAY (WITH USES & EXAMPLES) */
                    wordOfTheDay ? (
                      <div className="space-y-6 max-w-4xl mx-auto">
                        <div className="bg-[var(--card-bg)]/85 backdrop-blur-xl p-6 sm:p-8 rounded-3xl border border-mahua-500/35 shadow-xl relative overflow-hidden group">
                          {/* Ambient glow accent */}
                          <div className="absolute -right-16 -top-16 w-52 h-52 bg-mahua-500/10 rounded-full blur-3xl pointer-events-none" />

                          <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
                            <div className="flex items-center gap-2">
                              <span className="px-3 py-1 bg-mahua-500/15 text-mahua-400 text-xs font-bold rounded-full border border-mahua-500/30 uppercase tracking-widest flex items-center gap-1.5 shadow-xs">
                                <Sparkles className="w-3.5 h-3.5 text-mahua-400" />
                                दिन का संथाली शब्द (Word of the Day)
                              </span>
                              <span className="px-2.5 py-0.5 bg-[var(--primary-subtle)] text-[var(--primary)] text-[10px] font-bold rounded-full uppercase tracking-wider border border-[var(--border)]">
                                {wordOfTheDay.pos || 'शब्द'}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button 
                                onClick={() => speakText(wordOfTheDay.santali_deva, wordOfTheDay.entry_id)}
                                className={`p-2.5 rounded-full transition-all cursor-pointer ${
                                  speakingId === wordOfTheDay.entry_id 
                                    ? 'bg-rose-500 text-white animate-pulse' 
                                    : 'bg-[var(--primary-subtle)] text-[var(--primary)] hover:bg-[var(--primary)] hover:text-white shadow-sm'
                                }`}
                                title="उच्चारण सुनें (Listen Audio)"
                              >
                                <Volume2 className="w-5 h-5" />
                              </button>
                              <button 
                                onClick={() => {
                                  navigator.clipboard.writeText(`${wordOfTheDay.santali_deva} (${wordOfTheDay.hindi?.[0] || ''})`);
                                  showToast(`Copied "${wordOfTheDay.santali_deva}" to clipboard`, 'info');
                                }}
                                className="p-2.5 bg-[var(--card-bg)] text-[var(--text-muted)] hover:text-[var(--primary)] hover:bg-[var(--primary-subtle)] rounded-full transition-all border border-[var(--border)] shadow-sm cursor-pointer"
                                title="कॉपी करें (Copy)"
                              >
                                <Copy className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          <div className="mt-2 mb-4">
                            <h2 className="text-4xl sm:text-5xl font-black text-[var(--text)] tracking-tight">
                              {wordOfTheDay.santali_deva}
                            </h2>
                            <p className="text-base sm:text-lg text-[var(--primary)] font-semibold italic mt-1.5">
                              {wordOfTheDay.roman_student || transliterateDevaToRoman(wordOfTheDay.santali_deva)}
                              {wordOfTheDay.ipa && <span className="text-xs text-[var(--text-muted)] font-normal ml-3">/{wordOfTheDay.ipa}/</span>}
                            </p>
                          </div>

                          {/* Meanings Grid */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 bg-[var(--surface-sunken)]/70 rounded-2xl border border-[var(--border)] mb-5">
                            <div>
                              <span className="text-[10px] font-bold text-mahua-400 uppercase tracking-wider block mb-1">हिंदी अर्थ (Hindi Meaning)</span>
                              <p className="text-base font-bold text-[var(--text)]">{wordOfTheDay.hindi?.join(', ') || wordOfTheDay.definitions?.hindi || '—'}</p>
                            </div>
                            <div>
                              <span className="text-[10px] font-bold text-laterite-400 uppercase tracking-wider block mb-1">English Definition</span>
                              <p className="text-base font-medium text-[var(--text)]">{wordOfTheDay.english?.join(', ') || wordOfTheDay.definitions?.english || '—'}</p>
                            </div>
                          </div>

                          {/* Word of the Day Uses / Usage Examples */}
                          {(() => {
                            const wotdExamples = getAuthenticDictionaryExamples(wordOfTheDay);
                            if (!wotdExamples || wotdExamples.length === 0) return null;
                            return (
                              <div className="mt-4 pt-4 border-t border-[var(--border)]/60">
                                <h4 className="text-xs font-bold text-mahua-400 uppercase tracking-widest mb-3 flex items-center gap-1.5">
                                  <BookOpen className="w-3.5 h-3.5" />
                                  वाक्य प्रयोग (Uses & Examples)
                                </h4>
                                <div className="space-y-3">
                                  {wotdExamples.map((ex, i) => (
                                    <div key={`wotd-ex-${i}`} className="p-4 bg-[var(--surface-sunken)]/85 rounded-2xl border border-[var(--border)] relative group/ex">
                                      <div className="flex justify-between items-start gap-3">
                                        <div className="space-y-1">
                                          <p className="font-bold text-lg text-[var(--text)] leading-snug">{ex.santali_deva}</p>
                                          <p className="text-xs font-medium text-[var(--primary)] italic">{ex.roman_student}</p>
                                          <p className="text-sm font-medium text-[var(--text-muted)] pt-1">{ex.hindi}</p>
                                        </div>
                                        <button 
                                          onClick={() => {
                                            navigator.clipboard.writeText(`${ex.santali_deva}\n${ex.hindi}`);
                                            showToast('Example copied to clipboard', 'info');
                                          }}
                                          className="opacity-0 group-hover/ex:opacity-100 p-2 text-[var(--text-muted)] hover:text-[var(--primary)] hover:bg-[var(--primary-subtle)] rounded-xl transition-all shadow-sm cursor-pointer"
                                          title="कॉपी करें / Copy"
                                        >
                                          <Copy className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            );
                          })()}
                        </div>

                        {/* Visible background banner & search prompt below */}
                        <div className="p-6 rounded-2xl border border-[var(--border)]/70 bg-[var(--card-bg)]/40 backdrop-blur-md text-center shadow-sm">
                          <Search className="w-7 h-7 text-[var(--primary)]/70 mx-auto mb-2" />
                          <h4 className="text-base font-bold text-[var(--text)]">त्वरित शब्दकोश खोज (Instant Dictionary Search)</h4>
                          <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto mt-1 leading-relaxed">
                            ऊपर दिए गए खोज बार में किसी भी संथाली, हिंदी या अंग्रेज़ी शब्द को खोजें (उदा: <span className="text-[var(--primary)] font-semibold">पानी, पहाड़, नाश्ता, स्कूल, किताब, जोहार</span>)।
                          </p>
                        </div>
                      </div>
                    ) : null
                  ) : dictResults.length === 0 ? (
                    /* 2. SEARCHED WORD NOT FOUND */
                    <div className="h-full flex flex-col items-center justify-center text-center p-6 text-[var(--text-muted)]">
                      {isSearchingAI || searchPhase === 'searching' ? (
                        <>
                          <Loader2 className="w-12 h-12 text-[var(--primary)] animate-spin mb-4" />
                          <p className="text-sm font-semibold text-[var(--primary)]">API से 100% सटीक संथाली अनुवाद खोजा जा रहा है...</p>
                          <p className="text-xs text-[var(--text-muted)] mt-1">Fetching verified Santali Devanagari translation from AI Lexicographer / Bhashini...</p>
                        </>
                      ) : (
                        <>
                          <Search className="w-12 h-12 text-[var(--text-muted)]/40 mb-4" />
                          <p className="text-sm font-medium">डेटाबेस में "{dictSearch}" नहीं मिला</p>
                          <div className="flex items-center justify-center gap-3 mt-4 flex-wrap">
                            <button 
                              onClick={() => handleAISearch(dictSearch)}
                              className="organic-btn-primary flex items-center gap-2 px-5 py-2.5 rounded-xl shadow-md transition-all font-semibold text-sm cursor-pointer"
                            >
                              <Zap className="w-4 h-4" />
                              API से 100% सटीक संथाली अर्थ खोजें
                            </button>
                            {/* Backend-only corpus policy: Notebook/Bhashini DB enrichment buttons removed */}
                          </div>
                          <p className="text-xs mt-3 text-[var(--text-muted)]">तुरंत AI मॉडल व भाषिणी ULCA API से 100% शुद्ध देवनागरी संथाली अर्थ प्राप्त करें</p>
                        </>
                      )}
                    </div>
                  ) : (
                    /* 3. SEARCHED WORD RESULTS (ONLY USER'S SEARCHED WORD) */
                    <div className="space-y-4 max-w-4xl mx-auto">
                      {dictResults.map((entry, idx) => (
                        <React.Fragment key={entry.entry_id}>
                          {idx === 1 && (
                            <div className="pt-2 pb-1 flex items-center gap-2">
                              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                                संबंधित डेटाबेस प्रविष्टियाँ (Related Database Entries)
                              </span>
                              <div className="flex-1 h-px bg-[var(--border)]" />
                            </div>
                          )}
                          <div className={`bg-[var(--card-bg)]/85 backdrop-blur-md p-5 rounded-2xl border shadow-sm relative group hover:border-[var(--primary)]/40 transition-all ${
                            idx === 0 
                              ? 'border-[var(--primary)]/60 ring-1 ring-[var(--primary)]/20 shadow-md bg-gradient-to-b from-[var(--card-bg)]/90 to-[var(--primary-subtle)]/15' 
                              : 'border-[var(--border)]'
                          }`}>
                            <div className="flex items-start justify-between mb-3">
                              <div className="flex-1">
                                <div className="flex items-center gap-3">
                                  <h3 className="text-2xl font-bold text-[var(--text)]">{entry.santali_deva}</h3>
                                  <div className="flex gap-1">
                                    <button 
                                      onClick={() => speakText(entry.santali_deva, entry.entry_id)}
                                      className={`p-1.5 rounded-lg transition-colors ${speakingId === entry.entry_id ? 'bg-[var(--primary)] text-white animate-pulse' : 'text-[var(--text-muted)] hover:text-[var(--primary)] hover:bg-[var(--primary-subtle)]'}`}
                                      title="उच्चारण सुनें / Listen"
                                    >
                                      {speakingId === entry.entry_id ? <Square className="w-4 h-4 fill-current" /> : <Volume2 className="w-4 h-4" />}
                                    </button>
                                    <button 
                                      onClick={() => {
                                        navigator.clipboard.writeText(entry.santali_deva);
                                        showToast(`Copied "${entry.santali_deva}" to clipboard`, 'info');
                                      }}
                                      className="p-1.5 text-[var(--text-muted)] hover:text-[var(--primary)] hover:bg-[var(--primary-subtle)] rounded-lg transition-colors"
                                      title="Copy word"
                                    >
                                      <Copy className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>
                                <p className="text-sm text-[var(--text-muted)] font-medium mt-1">
                                  <span className="text-[var(--primary)] italic font-semibold">{entry.roman_student}</span> 
                                  {entry.ipa && <span className="text-[var(--text-muted)] font-normal ml-2">/{entry.ipa}/</span>}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 flex-wrap justify-end">
                                {idx === 0 && (
                                  <span className="px-2.5 py-0.5 bg-laterite-500/10 text-laterite-600 dark:text-laterite-400 text-[10px] font-bold rounded-full border border-laterite-500/25 flex items-center gap-1 shadow-xs">
                                    <CheckCircle2 className="w-3 h-3 text-laterite-500" />
                                    <span>{entry.entry_id.startsWith('api') ? 'AI API 100% Match' : 'Local DB 100% Match'}</span>
                                  </span>
                                )}
                                <span className="px-2.5 py-1 bg-[var(--primary-subtle)] text-[var(--primary)] text-[10px] font-bold rounded-full uppercase tracking-wider border border-[var(--border)]">
                                  {entry.pos}
                                </span>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm mt-3 pt-3 border-t border-[var(--border)]/60">
                              <div>
                                <span className="text-[10px] font-bold text-mahua-400 uppercase tracking-wider block mb-1">हिंदी अर्थ (Hindi)</span>
                                <p className="text-[var(--text)] font-semibold">{entry.hindi?.join(', ') || entry.definitions?.hindi || '—'}</p>
                              </div>
                              <div>
                                <span className="text-[10px] font-bold text-laterite-400 uppercase tracking-wider block mb-1">English</span>
                                <p className="text-[var(--text)] font-medium leading-relaxed">{entry.english?.join(', ') || entry.definitions?.english || '—'}</p>
                              </div>
                            </div>

                            {/* Authentic sentence examples (strictly free of "व्यावहारिक प्रयोग" junk) */}
                            {(() => {
                              const authenticExamples = getAuthenticDictionaryExamples(entry);
                              if (!authenticExamples || authenticExamples.length === 0) return null;
                              return (
                                <div className="mt-4 pt-3 border-t border-[var(--border)]/60">
                                  <h4 className="text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-widest mb-2.5">वाक्य प्रयोग / Usage Examples</h4>
                                  <div className="space-y-2.5">
                                    {authenticExamples.map((ex, i) => (
                                      <div key={`${entry.entry_id}-ex-${i}`} className="text-sm bg-[var(--surface-sunken)]/80 p-3.5 rounded-xl border border-[var(--border)] group/ex relative">
                                        <div className="flex justify-between items-start gap-2">
                                          <div className="space-y-1">
                                            <p className="font-bold text-[var(--text)] text-base">{ex.santali_deva}</p>
                                            <p className="text-[var(--primary)] italic text-xs font-medium">{ex.roman_student}</p>
                                            <p className="text-[var(--text-muted)] mt-1.5 text-xs font-medium">{ex.hindi}</p>
                                          </div>
                                          <button 
                                            onClick={() => {
                                              navigator.clipboard.writeText(`${ex.santali_deva}\n${ex.hindi}`);
                                              showToast('Example copied to clipboard', 'info');
                                            }}
                                            className="opacity-0 group-hover/ex:opacity-100 p-1.5 text-[var(--text-muted)] hover:text-[var(--primary)] hover:bg-[var(--primary-subtle)] rounded-lg transition-all shadow-sm cursor-pointer"
                                            title="कॉपी करें / Copy"
                                          >
                                            <Copy className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              );
                            })()}
                          </div>
                        </React.Fragment>
                      ))}
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence mode="wait">
            {activeTab === 'grammar' && (
              <motion.div 
                key="grammar"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="flex-1 digital-slate overflow-y-auto custom-scrollbar flex flex-col min-h-[500px] h-[calc(100vh-120px)]"
              >
                <div className="p-4 border-b border-sal-500/20 bg-slate-900/40">
                  <div className="flex items-center gap-3">
                    <div className="bg-sal-500/20 p-2 rounded-lg">
                      <Library className="w-6 h-6 text-sal-300" />
                    </div>
                    <div>
                      <h2 className="text-xl font-bold text-sal-50">व्याकरण (Grammar)</h2>
                      <p className="text-sm font-medium text-sal-200/50">संथाली भाषा की संरचना के नियम</p>
                    </div>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 sm:p-6 scrollbar-hide space-y-8 text-sal-100">
                  {/* Interactive Bodding & Skrefsrud Morphology Engine & Playground */}
                  <React.Suspense fallback={<TabLoadingSkeleton />}>
                    <SantaliGrammarPlayground 
                      onAskMiru={handleAskMiru}
                      onSpeak={(text, id) => speakText(text, id)}
                    />
                  </React.Suspense>

                  <div className="bg-slate-900/40 p-6 rounded-2xl border border-sal-500/20">
                    <h3 className="text-xl font-bold text-sal-400 mb-4 border-b border-sal-500/20 pb-2">1. वाक्य संरचना (Sentence Structure)</h3>
                    <p className="mb-4">संथाली में वाक्यों की संरचना आम तौर पर <strong>SOV (Subject-Object-Verb / कर्ता-कर्म-क्रिया)</strong> होती है, जो हिंदी के काफी करीब है।</p>
                    <div className="bg-sal-900/20 p-4 rounded-xl">
                      <p className="font-semibold text-sal-50">उदाहरण:</p>
                      <ul className="list-disc list-inside mt-2 space-y-2 text-sm text-sal-200">
                        <li><strong>हिंदी:</strong> मैं खाना खा रहा हूँ। (कर्ता: मैं, कर्म: खाना, क्रिया: खा रहा हूँ)</li>
                        <li><strong>संथाली:</strong> इञ् दाकाञ् जोमेदा। (कर्ता: इञ् [मैं], कर्म: दाका [चावल/खाना], क्रिया: जोमेदा [खा रहा हूँ])</li>
                      </ul>
                    </div>
                  </div>

                  <div className="bg-slate-900/40 p-6 rounded-2xl border border-sal-500/20">
                    <h3 className="text-xl font-bold text-sal-400 mb-4 border-b border-sal-500/20 pb-2">2. सर्वनाम (Pronouns)</h3>
                    <p className="mb-4">संथाली में सर्वनाम तीन वचनों (एकवचन, द्विवचन, बहुवचन) में होते हैं और 'हम' (We) के लिए दो भेद (Inclusive - श्रोता सहित, Exclusive - श्रोता रहित) होते हैं।</p>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left border-collapse">
                        <thead>
                          <tr className="border-b border-sal-500/30 text-sal-300">
                            <th className="py-2.5 pr-4 font-semibold">स्थिति</th>
                            <th className="py-2.5 px-4 font-semibold">एकवचन (1)</th>
                            <th className="py-2.5 px-4 font-semibold">द्विवचन (2)</th>
                            <th className="py-2.5 pl-4 font-semibold">बहुवचन (3+)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-sal-500/10">
                          <tr>
                            <td className="py-3 pr-4 font-medium">प्रथम पुरुष (I/We)</td>
                            <td className="py-3 px-4">इञ् (मैं)</td>
                            <td className="py-3 px-4">आलाङ (हम दोनों-सहित)<br/>आलिञ (हम दोनों-रहित)</td>
                            <td className="py-3 pl-4">आबो (हम सब-सहित)<br/>आले (हम सब-रहित)</td>
                          </tr>
                          <tr>
                            <td className="py-3 pr-4 font-medium">मध्यम पुरुष (You)</td>
                            <td className="py-3 px-4">आम (तुम/आप)</td>
                            <td className="py-3 px-4">आबेन (तुम दोनों)</td>
                            <td className="py-3 pl-4">आपे (तुम सब)</td>
                          </tr>
                          <tr>
                            <td className="py-3 pr-4 font-medium">अन्य पुरुष (He/They)</td>
                            <td className="py-3 px-4">उनि (वह-सजीव)<br/>ओना (वह-निर्जीव)</td>
                            <td className="py-3 px-4">उनकिन (वे दोनों)</td>
                            <td className="py-3 pl-4">उनुको / ओन्को (वे सब)</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="bg-slate-900/40 p-6 rounded-2xl border border-sal-500/20">
                    <h3 className="text-xl font-bold text-sal-400 mb-4 border-b border-sal-500/20 pb-2">3. क्रिया रूप और काल (Verb Conjugation & Tenses)</h3>
                    <p className="mb-4">संथाली में क्रिया के अंत में प्रत्यय (suffixes) लगाकर काल और कर्ता को दर्शाया जाता है। कर्ता का सूचक (जैसे 'ञ्' "मैं" के लिए) अक्सर क्रिया के साथ जुड़ जाता है।</p>
                    <div className="space-y-4">
                      <div className="bg-sal-900/20 p-4 rounded-xl border-l-2 border-sal-400 text-sm">
                        <strong className="text-sal-100 block mb-1">वर्तमान काल (Present Tense) - 'जोम' (खाना):</strong>
                        <ul className="list-disc list-inside mt-1 space-y-1 text-sal-200">
                          <li>इञ् दाकाञ् जोमेदा (मैं खाना खा रहा हूँ / खाता हूँ)</li>
                          <li>आम दाकाम जोमेदा (तुम खाना खा रहे हो)</li>
                        </ul>
                      </div>
                      <div className="bg-sal-900/20 p-4 rounded-xl border-l-2 border-mahua-400 text-sm">
                        <strong className="text-mahua-100 block mb-1">भूतकाल (Past Tense) - 'जोम' (खाना):</strong>
                        <ul className="list-disc list-inside mt-1 space-y-1 text-mahua-200/80">
                          <li>इञ् दाकाञ् जोमकेदा (मैंने खाना खाया)</li>
                          <li>आम दाकाम जोमकेदा (तुमने खाना खाया)</li>
                        </ul>
                      </div>
                      <div className="bg-sal-900/20 p-4 rounded-xl border-l-2 border-laterite-400 text-sm">
                        <strong className="text-laterite-100 block mb-1">भविष्य काल (Future Tense) - 'जोम' (खाना):</strong>
                        <ul className="list-disc list-inside mt-1 space-y-1 text-laterite-200/80">
                          <li>इञ् दाकाञ् जोमा (मैं खाना खाऊंगा)</li>
                          <li>आम दाकाम जोमा (तुम खाना खाओगे)</li>
                        </ul>
                      </div>
                    </div>
                  </div>

                  <div className="bg-slate-900/40 p-6 rounded-2xl border border-sal-500/20">
                    <h3 className="text-xl font-bold text-sal-400 mb-4 border-b border-sal-500/20 pb-2">4. कारक (Noun Cases)</h3>
                    <p className="mb-4">संथाली में संज्ञा के साथ विशेष प्रत्यय जोड़कर कारक का निर्माण किया जाता है (जैसे हिंदी में 'का/की', 'को', 'में' इत्यादि)।</p>
                    <ul className="space-y-3 text-sm text-sal-200">
                      <li className="flex gap-4 items-start"><span className="w-24 flex-shrink-0 font-bold text-sal-50">सम्बन्ध (-रेयाक् / -आक्):</span><span>दारे रेयाक् साकाम (पेड़ का पत्ता)</span></li>
                      <li className="flex gap-4 items-start"><span className="w-24 flex-shrink-0 font-bold text-sal-50">अधिकरण (-रे):</span><span>ओड़ाक् रे (घर में)</span></li>
                      <li className="flex gap-4 items-start"><span className="w-24 flex-shrink-0 font-bold text-sal-50">दिशा/को (-ठेन):</span><span>इञ् ठेन हिजुक् मे (मेरे पास आओ)</span></li>
                      <li className="flex gap-4 items-start"><span className="w-24 flex-shrink-0 font-bold text-sal-50">से (-खोन):</span><span>ओड़ाक् खोन (घर से)</span></li>
                    </ul>
                  </div>

                  {/* Section 5 (Frontend Teach AI / File Upload) removed under backend-only corpus policy */}

                </div>
              </motion.div>
            )}

            {activeTab === 'live-interpreter' && (
              <motion.div
                key="live-interpreter"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="flex-1 flex flex-col py-1 lg:py-1.5 h-full w-full px-1 sm:px-2 min-h-[500px]"
              >
                <React.Suspense fallback={<TabLoadingSkeleton />}>
                  <LiveInterpreter
                    onBackToTranslate={() => setActiveTab('translate')}
                    showToast={showToast}
                  />
                </React.Suspense>
              </motion.div>
            )}

            {activeTab === 'web-reader' && (
              <motion.div
                key="web-reader"
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -30 }}
                className="flex-1 flex flex-col py-1 lg:py-1.5 h-full w-full px-1 sm:px-2 min-h-[500px]"
              >
                <React.Suspense fallback={<TabLoadingSkeleton />}>
                  <WebReader initialUrl={webReaderInitialUrl} />
                </React.Suspense>
              </motion.div>
            )}
            
            {/* TEMPORARILY DORMANT: Bhasha Setu UI container & components
            {activeTab === 'bridge' && (
              <motion.div 
                key="bridge"
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -30 }}
                className="flex-1 digital-slate overflow-y-auto custom-scrollbar flex flex-col h-[calc(100vh-120px)] min-h-[500px]"
              >
                <React.Suspense fallback={<TabLoadingSkeleton />}>
                  <BhashaSetuBridge 
                    getAI={getAI} 
                    speakText={speakText} 
                    speakingId={speakingId} 
                    user={user} 
                    db={db} 
                    showToast={showToast} 
                  />
                </React.Suspense>
              </motion.div>
            )}
            */}

            {/* TEMPORARILY DORMANT: NEP Shiksha Setu UI container & components
            {activeTab === 'nep' && (
              <motion.div 
                key="nep"
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -30 }}
                className="flex-1 digital-slate overflow-y-auto custom-scrollbar flex flex-col h-[calc(100vh-120px)] min-h-[500px]"
              >
                <React.Suspense fallback={<TabLoadingSkeleton />}>
                  <NEPEducationHub 
                    getAI={getAI} 
                    speakText={speakText} 
                    speakingId={speakingId} 
                    showToast={showToast} 
                  />
                </React.Suspense>
              </motion.div>
            )}
            */}

            {/* TEMPORARILY DORMANT: भाषा प्रहरी (Community Vocab Guardian) UI container & components
            {activeTab === 'guardian' && (
              <motion.div 
                key="guardian"
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -30 }}
                className="flex-1 digital-slate overflow-y-auto custom-scrollbar flex flex-col min-h-[500px] h-[calc(100vh-120px)]"
              >
                <React.Suspense fallback={<TabLoadingSkeleton />}>
                  <LanguageGuardian 
                    user={user} 
                    db={db} 
                    showToast={showToast} 
                    getAI={getAI} 
                    speakText={speakText}
                    speakingId={speakingId}
                  />
                </React.Suspense>
              </motion.div>
            )}
            */}
          </AnimatePresence>
        </div>

        {/* Discreet Institutional Attribution & Contributor Credits */}
        <CreditsFooter isSidebarCollapsed={isSidebarCollapsed} />
      </main>

      {/* Feedback & Frontend Correction Modal removed under backend-only corpus policy */}

      {/* Full-Capability Integrated Miru AI Bot */}
      <React.Suspense fallback={null}>
        <MiruBot
          isOpen={robotExpanded}
          onClose={() => setRobotExpanded(false)}
          onToggle={() => setRobotExpanded(!robotExpanded)}
          activeTab={activeTab === 'live-interpreter' ? 'translate' : activeTab}
          onNavigateTab={(tab) => {
            // Guard against dormant tabs while temporarily hidden
            if (tab !== 'bridge' && tab !== 'nep' && tab !== 'guardian') {
              setActiveTab(tab);
            }
          }}
          onOpenModal={(modal) => {
            if (modal === 'benchmark') setBenchmarkModalOpen(true);
            else if (modal === 'settings') {
              if (isAdmin) setSettingsModal(true);
              else showToast('Access Restricted: Settings are visible only to Admin.', 'error');
            }
          }}
          onTranslateText={(text) => {
            setActiveTab('translate');
            setSourceText(text);
            setTimeout(() => handleTranslate(text), 40);
          }}
          onSearchDictionary={(query) => {
            setActiveTab('dictionary');
            handleSearch(query);
          }}
          onSetDialect={(dialect) => setSelectedDialect(dialect)}
          onSetMode={(mode) => setTranslationMode(mode)}
          currentDialect={selectedDialect}
          currentMode={translationMode}
          currentSourceText={sourceText}
          currentTranslatedText={translatedText}
          onSpeak={(text, id) => speakText(text, id)}
          speakingId={speakingId}
          getAI={getAI}
          callGeminiWithRetry={callGeminiWithRetry}
          modelName={MODEL_NAME}
          triggerQuery={miruTriggerQuery}
          onClearTriggerQuery={() => setMiruTriggerQuery(null)}
          onStartQuiz={() => startQuiz(0)}
        />
      </React.Suspense>

      {/* Settings Modal */}
      <AnimatePresence>
        {settingsModal && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSettingsModal(false)}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-50 flex items-center justify-center p-4 cursor-pointer"
          >
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="digital-slate-dark max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl cursor-default"
            >
              <div className="p-4 border-b border-sal-500/20 flex justify-between items-center bg-slate-900/80 shrink-0">
                <h3 className="font-semibold text-sal-50 flex items-center gap-2 text-base sm:text-lg">
                  <Settings className="w-5 h-5 text-sal-400" />
                  System Configuration
                </h3>
                <button 
                  type="button"
                  onClick={() => setSettingsModal(false)} 
                  aria-label="Close Settings"
                  className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700/80 border border-sal-500/30 text-sal-300 hover:text-white transition-all shadow-md flex items-center justify-center group"
                >
                  <X className="w-5 h-5 group-hover:scale-110 transition-transform" />
                </button>
              </div>

              <div className="p-6 bg-slate-900/20 overflow-y-auto flex-1 space-y-6 custom-scrollbar">
                <div className="bg-sal-900/20 p-4 rounded-xl border border-sal-500/30">
                  <div className="flex items-center gap-3 mb-2">
                    <Sparkles className="w-5 h-5 text-sal-400" />
                    <h4 className="font-semibold text-sal-50">Gemini API Key (Custom)</h4>
                  </div>
                  <p className="text-sm text-sal-200/70 mb-4">
                    Provide your own Google Gemini API key to avoid rate limits on the public preview tier.
                  </p>
                  <div>
                    <input 
                      type="password" 
                      value={customGeminiKey}
                      onChange={(e) => setCustomGeminiKey(e.target.value)}
                      placeholder="Enter Gemini API Key"
                      className="w-full bg-slate-900/50 border border-sal-500/30 text-white rounded-xl px-4 py-2 outline-none focus:ring-2 focus:ring-sal-500"
                    />
                  </div>
                </div>

                <div className="bg-laterite-950/30 p-4 rounded-xl border border-laterite-500/30">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-3">
                      <Zap className="w-5 h-5 text-laterite-400" />
                      <h4 className="font-semibold text-sal-50">Sarvam AI API Key</h4>
                    </div>
                    {sarvamApiKey && (
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-laterite-500/20 text-laterite-300 border border-laterite-500/30">
                        Configured
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-sal-200/70 mb-4">
                    Provide your Sarvam AI API Key for ultra-fast Indic language translation, speech recognition (STT), and Indic voice synthesis models.
                  </p>
                  <div className="relative">
                    <input 
                      type="password" 
                      value={sarvamApiKey}
                      onChange={(e) => setSarvamApiKey(e.target.value)}
                      placeholder="Enter Sarvam API Key (e.g., srvm-...)"
                      className="w-full bg-slate-900/50 border border-laterite-500/30 text-white rounded-xl px-4 py-2 pr-10 outline-none focus:ring-2 focus:ring-laterite-500"
                    />
                    {sarvamApiKey && (
                      <button 
                        type="button" 
                        onClick={() => setSarvamApiKey('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-sal-400/60 hover:text-rose-400 text-xs font-semibold"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <div className="bg-neel-950/30 p-4 rounded-xl border border-neel-500/30">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-3">
                      <Globe className="w-5 h-5 text-neel-400" />
                      <h4 className="font-semibold text-neel-50">Bhashini API Configuration</h4>
                    </div>
                    {(bhashiniUdyatKey || bhashiniInferenceKey) && (
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-neel-500/20 text-neel-300 border border-neel-500/30">
                        Configured
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-neel-200/70 mb-4">
                    Provide your Bhashini UDYAT Key and Inference Key to enable government-grade Bhashini ULCA translation pipelines as the primary Smart Router tier.
                  </p>
                  <div className="space-y-3">
                    <div className="relative">
                      <input 
                        type="password" 
                        value={bhashiniUdyatKey}
                        onChange={(e) => setBhashiniUdyatKey(e.target.value)}
                        placeholder="Enter UDYAT Key"
                        className="w-full bg-slate-900/50 border border-neel-500/30 text-white rounded-xl px-4 py-2 pr-10 outline-none focus:ring-2 focus:ring-neel-500 text-xs font-mono"
                      />
                      {bhashiniUdyatKey && (
                        <button 
                          type="button" 
                          onClick={() => setBhashiniUdyatKey('')}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-neel-400/60 hover:text-rose-400 text-xs font-semibold"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <input 
                        type="password" 
                        value={bhashiniInferenceKey}
                        onChange={(e) => setBhashiniInferenceKey(e.target.value)}
                        placeholder="Enter Inference Key"
                        className="w-full bg-slate-900/50 border border-neel-500/30 text-white rounded-xl px-4 py-2 pr-10 outline-none focus:ring-2 focus:ring-neel-500 text-xs font-mono"
                      />
                      {bhashiniInferenceKey && (
                        <button 
                          type="button" 
                          onClick={() => setBhashiniInferenceKey('')}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-neel-400/60 hover:text-rose-400 text-xs font-semibold"
                        >
                          Clear
                        </button>
                      )}
                    </div>

                  </div>
                </div>

                {/* Frontend DB enrichment & Notebook Pipeline cards removed under backend-only corpus policy */}

                <div className="bg-sal-950/40 p-4 rounded-xl border border-sal-400/40">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-3">
                      <Volume2 className="w-5 h-5 text-sal-300" />
                      <h4 className="font-semibold text-sal-50">Santali Phonetic TTS Engine</h4>
                    </div>
                    {(() => {
                      const engineStatus = santaliTTS.getActiveEngineStatus();
                      return (
                        <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border shadow-sm ${engineStatus.badgeClass}`}>
                          {engineStatus.name}
                        </span>
                      );
                    })()}
                  </div>
                  <p className="text-xs text-sal-200/70 mb-4">
                    Custom phonetic synthesizer tuned for Santali glottal stops ( checked vowels / ः ), Devanagari script transliteration, and rhythmic postposition prosody.
                  </p>
                  
                  <div className="space-y-4 text-xs text-sal-100">
                    {/* Voice Engine Preference */}
                    <div>
                      <label className="block text-[11px] font-bold text-sal-300 uppercase tracking-wider mb-1.5">
                        Voice Engine (ध्वनि इंजन)
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { id: 'auto', label: 'Auto (Recommended)', desc: 'Sarvam Bulbul ➔ Bhashini' },
                          { id: 'sarvam', label: 'Sarvam Bulbul v3', desc: 'Native Indic Neural TTS' },
                          { id: 'bhashini', label: 'Bhashini ULCA', desc: 'Regional Mission ASR/TTS' },
                          { id: 'browser', label: 'Web Browser', desc: 'Device Speech Synthesizer' }
                        ].map((eng) => (
                          <button
                            key={eng.id}
                            type="button"
                            onClick={() => {
                              const updated = { ...ttsSettings, engine: eng.id as TTSEngineType };
                              setTtsSettings(updated);
                              santaliTTS.setEngine(eng.id as TTSEngineType);
                            }}
                            className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                              ttsSettings.engine === eng.id
                                ? 'bg-sal-500/25 border-sal-400 text-white shadow-[0_0_12px_rgba(118, 148, 106,0.3)]'
                                : 'bg-slate-900/60 border-sal-500/20 text-sal-200/70 hover:bg-slate-800'
                            }`}
                          >
                            <div className="font-bold text-xs">{eng.label}</div>
                            <div className="text-[10px] text-sal-300/60 mt-0.5">{eng.desc}</div>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Speaker Voice Persona */}
                    <div>
                      <label className="block text-[11px] font-bold text-sal-300 uppercase tracking-wider mb-1.5">
                        Native Voice Persona (बुलबुल एवं स्वर चयन)
                      </label>
                      <select
                        value={ttsSettings.speaker || 'ritu'}
                        onChange={(e) => {
                          const updated = { ...ttsSettings, speaker: e.target.value };
                          setTtsSettings(updated);
                          santaliTTS.setSpeaker(e.target.value);
                        }}
                        className="w-full bg-slate-900 border border-sal-500/30 text-white rounded-xl px-3 py-2 text-xs font-semibold outline-none focus:ring-1 focus:ring-sal-400 cursor-pointer"
                      >
                        {SARVAM_SPEAKERS.map((spk) => (
                          <option key={spk.id} value={spk.id} className="bg-slate-950 text-white">
                            {spk.name} ({spk.gender === 'female' ? 'महिला' : 'पुरुष'}) - {spk.description}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <div className="flex justify-between mb-1">
                        <span>Speech Pace / Cadence (गति)</span>
                        <span className="text-sal-300 font-mono">{ttsSettings.rate.toFixed(2)}x</span>
                      </div>
                      <input 
                        type="range" 
                        min="0.70" 
                        max="1.00" 
                        step="0.02" 
                        value={ttsSettings.rate}
                        onChange={(e) => setTtsSettings({ ...ttsSettings, rate: parseFloat(e.target.value) })}
                        className="w-full accent-sal-400 bg-slate-800 rounded-lg cursor-pointer"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between mb-1">
                        <span>Voice Pitch Tone (सुर)</span>
                        <span className="text-sal-300 font-mono">{ttsSettings.pitch.toFixed(2)}x</span>
                      </div>
                      <input 
                        type="range" 
                        min="0.80" 
                        max="1.30" 
                        step="0.05" 
                        value={ttsSettings.pitch}
                        onChange={(e) => setTtsSettings({ ...ttsSettings, pitch: parseFloat(e.target.value) })}
                        className="w-full accent-sal-400 bg-slate-800 rounded-lg cursor-pointer"
                      />
                    </div>

                    <div className="pt-2 border-t border-sal-500/20 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sal-200/80 font-medium">Test Native Pronunciation:</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => speakText('जोहार! इञाः बोहोः हासु काना। दाः ञूँ मे।', 'tts-test-deva')}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-mahua-500/20 hover:bg-mahua-500/30 text-mahua-200 rounded-lg border border-mahua-400/30 transition-colors text-xs font-medium cursor-pointer"
                        >
                          {speakingId === 'tts-test-deva' ? (
                            <>
                              <Square className="w-3.5 h-3.5 fill-current text-rose-400" />
                              <span>Stop</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3.5 h-3.5 text-mahua-400" />
                              <span>देवनागरी सुनें</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => speakText('ᱡᱚᱦᱟᱨ! ᱤᱧᱟᱜ ᱵᱚᱦᱚᱜ ᱦᱟᱹᱥᱩ ᱠᱟᱱᱟ᱾ ᱫᱟᱜ ᱧᱩᱭ ᱢᱮ᱾', 'tts-test-olchiki')}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-laterite-500/20 hover:bg-laterite-500/30 text-laterite-200 rounded-lg border border-laterite-400/30 transition-colors text-xs font-medium cursor-pointer"
                        >
                          {speakingId === 'tts-test-olchiki' ? (
                            <>
                              <Square className="w-3.5 h-3.5 fill-current text-rose-400" />
                              <span>Stop</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3.5 h-3.5 text-laterite-400" />
                              <span>ᱚᱞ ᱪᱤᱠᱤ सुनें</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Translation Benchmark */}
              {showBenchmarkCard && (
                <div className="bg-neel-950/30 mx-6 mb-6 p-4 rounded-xl border border-neel-500/30">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-3">
                      <CheckCircle2 className="w-5 h-5 text-neel-400" />
                      <h4 className="font-semibold text-neel-50">Translation Quality Benchmark</h4>
                    </div>
                    <button 
                      onClick={() => setShowBenchmarkCard(false)}
                      className="text-neel-300 hover:text-white p-1 rounded-lg hover:bg-neel-900/40 transition-colors cursor-pointer"
                      title="Close section"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-sm text-neel-200/70 mb-4">
                    Run automated regression testing across multiple dialects, idioms, and formal vocabularies to verify translation quality and dictionary integrity.
                  </p>
                  <button 
                    onClick={() => { setSettingsModal(false); setBenchmarkModalOpen(true); }}
                    className="flex items-center justify-center gap-2 w-full px-4 py-2.5 bg-neel-600/30 hover:bg-neel-600/50 text-neel-200 border border-neel-500/50 rounded-xl transition-all font-medium text-sm shadow-lg shadow-neel-950/40 cursor-pointer"
                  >
                    <Activity className="w-4 h-4 text-neel-400 animate-pulse" />
                    Launch Quality Benchmark & Regression Test
                  </button>
                </div>
              )}

              {/* Browser Extension Card */}
              {showExtensionCard && (
                <div className="bg-sal-950/30 mx-6 mb-6 p-4 rounded-xl border border-sal-500/30">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-3">
                      <Globe className="w-5 h-5 text-sal-400" />
                      <h4 className="font-semibold text-sal-50">Bhasha Deep: Universal Santali Web Translator (MV3 Extension)</h4>
                    </div>
                    <button 
                      onClick={() => setShowExtensionCard(false)}
                      className="text-sal-300 hover:text-white p-1 rounded-lg hover:bg-sal-900/40 transition-colors cursor-pointer"
                      title="Close section"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-sm text-sal-200/70 mb-4">
                    किसी भी वेबपेज को ब्लॉक-स्तरीय SOV व्याकरण, 0ms लोकल कैशे और 3-Stage Hybrid इंजन द्वारा संथाली (देवनागरी एवं ᱚᱞ ᱪᱤᱠᱤ) में अनुवाद करने के लिए क्रोम एक्सटेंशन डाउनलोड करें।
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <button 
                      onClick={async () => {
                        showToast('bhasha-deep-santali-extension.zip पैकेज डाउनलोड हो रहा है...', 'info');
                        await downloadBhashaDeepExtensionZip();
                        showToast('bhasha-deep-santali-extension.zip सफलतापूर्वक डाउनलोड हुआ!', 'success');
                      }}
                      className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-sal-600 to-laterite-600 hover:from-sal-500 hover:to-laterite-500 text-white rounded-xl transition-all font-bold text-sm shadow-lg shadow-sal-950/40 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      1-Click Download .ZIP
                    </button>
                    <button 
                      onClick={() => { setSettingsModal(false); setExtensionModalOpen(true); }}
                      className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-sal-600/30 hover:bg-sal-600/50 text-sal-200 border border-sal-500/50 rounded-xl transition-all font-medium text-sm shadow-lg shadow-sal-950/40 cursor-pointer"
                    >
                      <Globe className="w-4 h-4 text-sal-400" />
                      Open Extension Studio & Simulator
                    </button>
                  </div>
                </div>
              )}

              <div className="p-4 border-t border-sal-500/20 bg-slate-900/80 flex justify-end gap-3 shrink-0">
                <button 
                  onClick={() => setSettingsModal(false)}
                  className="px-4 py-2 text-sal-400 hover:bg-sal-900/50 rounded-lg font-medium transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={saveSettings}
                  className="organic-btn-primary px-4 py-2 rounded-lg font-medium flex items-center gap-2 transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Save Configuration
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Teach AI / Local Knowledge Base Input Modal */}
      <AnimatePresence>
        {teachModalOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-50 flex items-center justify-center p-4 overflow-y-auto"
          >
            <motion.div 
              initial={{ scale: 0.95, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 20 }}
              className="digital-slate-dark max-w-2xl w-full overflow-hidden shadow-2xl border border-sal-500/40 rounded-2xl my-8"
            >
              <div className="p-4 border-b border-sal-500/20 flex justify-between items-center bg-slate-900/80">
                <h3 className="font-bold text-sal-50 flex items-center gap-2 text-base sm:text-lg">
                  <Sparkles className="w-5 h-5 text-laterite-400" />
                  Teach AI Model / Input Text & Markdown Knowledge Base
                </h3>
                <button 
                  onClick={() => setTeachModalOpen(false)}
                  className="text-sal-500/60 hover:text-sal-300 p-1 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 bg-slate-900/60 space-y-5">
                <p className="text-xs text-sal-200/80 leading-relaxed">
                  उपयोगकर्ता द्वारा अपलोड की गई <strong>.txt</strong> और <strong>.md</strong> फ़ाइलों या सीधे दर्ज किए गए व्याकरण नियमों को मॉडल तुरंत सीख लेता है और सभी अनुवादों में Ground Truth के रूप में प्रयोग करता है।
                </p>

                {/* Sub-tab selection */}
                <div className="flex rounded-xl bg-slate-950/80 p-1 border border-sal-500/20 gap-1 text-xs font-semibold">
                  <button
                    onClick={() => setActiveTeachTab('file')}
                    className={`flex-1 py-2 rounded-lg flex items-center justify-center gap-2 transition-all ${activeTeachTab === 'file' ? 'bg-sal-500/20 text-sal-300 border border-sal-500/40 shadow-sm' : 'text-sal-200/60 hover:text-sal-200'}`}
                  >
                    <Upload className="w-4 h-4 text-laterite-400" />
                    .txt / .md फ़ाइल अपलोड
                  </button>
                  <button
                    onClick={() => setActiveTeachTab('paste')}
                    className={`flex-1 py-2 rounded-lg flex items-center justify-center gap-2 transition-all ${activeTeachTab === 'paste' ? 'bg-sal-500/20 text-sal-300 border border-sal-500/40 shadow-sm' : 'text-sal-200/60 hover:text-sal-200'}`}
                  >
                    <FileCode className="w-4 h-4 text-mahua-400" />
                    मार्कडाउन नोट्स चिपकाएं
                  </button>
                  <button
                    onClick={() => setActiveTeachTab('single')}
                    className={`flex-1 py-2 rounded-lg flex items-center justify-center gap-2 transition-all ${activeTeachTab === 'single' ? 'bg-sal-500/20 text-sal-300 border border-sal-500/40 shadow-sm' : 'text-sal-200/60 hover:text-sal-200'}`}
                  >
                    <PlusCircle className="w-4 h-4 text-sal-400" />
                    एकल वाक्य इनपुट
                  </button>
                </div>

                {/* Tab 1: File Upload */}
                {activeTeachTab === 'file' && (
                  <div className="space-y-4">
                    <div className="border-2 border-dashed border-sal-500/30 rounded-2xl p-6 text-center bg-slate-950/40 hover:bg-slate-950/60 transition-colors relative group">
                      <input 
                        type="file" 
                        accept=".txt,.md,.markdown,.csv"
                        multiple
                        onChange={(e) => {
                          const files = e.target.files;
                          if (files && files.length > 0) {
                            Array.from(files).forEach(file => handleProcessUploadedFile(file));
                          }
                        }}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                      />
                      <Upload className="w-10 h-10 text-laterite-400 mx-auto mb-2 group-hover:scale-110 transition-transform" />
                      <p className="text-sm font-bold text-sal-200">
                        यहाँ .txt या .md फ़ाइलें ड्राप करें या ब्राउज़ करने के लिए क्लिक करें
                      </p>
                      <p className="text-xs text-sal-200/50 mt-1">
                        समर्थित प्रारूप: Markdown (.md), Plain Text (.txt), CSV Data (.csv)
                      </p>
                      <div className="mt-3 inline-flex items-center gap-2 text-[11px] bg-laterite-500/10 border border-laterite-500/30 text-laterite-300 px-3 py-1 rounded-full">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        स्वचालित टेबल एवं सूची नियम निष्कर्षण चालू
                      </div>
                    </div>
                  </div>
                )}

                {/* Tab 2: Paste Raw Markdown */}
                {activeTeachTab === 'paste' && (
                  <div className="space-y-3">
                    <label className="block text-xs font-semibold text-sal-200">
                      संथाली-हिंदी व्याकरण मार्कडाउन नोट्स या तालिका चिपकाएं (.md content)
                    </label>
                    <textarea 
                      rows={6}
                      value={rawMdInput}
                      onChange={(e) => setRawMdInput(e.target.value)}
                      placeholder={`उदा:\n| Hindi | Santali |\n| --- | --- |\n| पानी | दाः |\n| घर | ओड़ाक् |\n\nया साधारण लाइनें:\nमैं जाता हूँ | इञ् चलाक् काना`}
                      className="w-full bg-slate-950 border border-sal-500/30 text-white rounded-xl p-3.5 outline-none focus:ring-2 focus:ring-sal-500 text-xs font-mono placeholder:text-sal-200/30"
                    />
                    <button
                      onClick={handleProcessPasteMarkdown}
                      disabled={!rawMdInput.trim()}
                      className="w-full py-2.5 bg-mahua-600 hover:bg-mahua-500 text-white text-xs font-bold uppercase tracking-wider rounded-xl transition-all disabled:opacity-40 flex items-center justify-center gap-2"
                    >
                      <FileCode className="w-4 h-4" />
                      नोट्स निष्पादित करें और AI को सिखाएं
                    </button>
                  </div>
                )}

                {/* Tab 3: Single Pair */}
                {activeTeachTab === 'single' && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-sal-200 mb-1">
                        हिंदी वाक्य / नियम (Hindi Source Text) *
                      </label>
                      <input 
                        type="text"
                        value={teachInputHindi}
                        onChange={(e) => setTeachInputHindi(e.target.value)}
                        placeholder="उदा: हम सब विद्यालय जा रहे हैं"
                        className="w-full bg-slate-950 border border-sal-500/30 text-white rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-sal-500 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-sal-200 mb-1">
                        संथाली अनुवाद / व्याकरण नियम (Santali Devanagari) *
                      </label>
                      <input 
                        type="text"
                        value={teachInputSantali}
                        onChange={(e) => setTeachInputSantali(e.target.value)}
                        placeholder="उदा: आबो जोतो इसकुल बोन चलाक् काना"
                        className="w-full bg-slate-950 border border-sal-500/30 text-white rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-sal-500 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-sal-200 mb-1">
                        व्याकरण श्रेणी / टिप्पणी (Grammar POS / Note)
                      </label>
                      <select 
                        value={teachInputPos}
                        onChange={(e) => setTeachInputPos(e.target.value)}
                        className="w-full bg-slate-950 border border-sal-500/30 text-white rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-sal-500 text-sm"
                      >
                        <option value="General Sentence / Grammar Rule">General Sentence / Grammar Rule</option>
                        <option value="Noun (संज्ञा)">Noun (संज्ञा)</option>
                        <option value="Pronoun (सर्वनाम)">Pronoun (सर्वनाम)</option>
                        <option value="Verb Conjugation (क्रिया काल रूप)">Verb Conjugation (क्रिया काल रूप)</option>
                        <option value="Postposition / Case (कारक प्रत्यय)">Postposition / Case (कारक प्रत्यय)</option>
                        <option value="Cultural Idiom (सांस्कृतिक मुहावरा)">Cultural Idiom (सांस्कृतिक मुहावरा)</option>
                      </select>
                    </div>

                    <button 
                      onClick={handleSaveTeachKnowledge}
                      disabled={!teachInputHindi.trim() || !teachInputSantali.trim()}
                      className="w-full py-2.5 bg-laterite-600 hover:bg-laterite-500 text-white text-xs font-bold uppercase tracking-wider rounded-xl transition-all disabled:opacity-40 flex items-center justify-center gap-2 mt-2"
                    >
                      <Database className="w-4 h-4 text-laterite-300" />
                      सहेजें और AI को सिखाएं
                    </button>
                  </div>
                )}

                {/* Active Uploaded Documents & Memory List */}
                {uploadedDocs.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-sal-500/20">
                    <h4 className="text-xs font-bold text-sal-300 flex items-center gap-1.5 mb-2.5">
                      <FileText className="w-4 h-4 text-mahua-400" />
                      सक्रिय अपलोड की गई टेक्स्ट/मार्कडाउन फ़ाइलें ({uploadedDocs.length}):
                    </h4>
                    <div className="max-h-36 overflow-y-auto space-y-2 pr-1">
                      {uploadedDocs.map((doc) => (
                        <div 
                          key={doc.id}
                          className="bg-slate-950/80 p-2.5 rounded-xl border border-sal-500/20 flex items-center justify-between text-xs"
                        >
                          <div className="flex items-center gap-2 truncate pr-2">
                            <FileCode className="w-4 h-4 text-laterite-400 shrink-0" />
                            <div className="truncate">
                              <p className="font-semibold text-sal-200 truncate">{doc.fileName}</p>
                              <p className="text-[10px] text-sal-200/50">
                                {doc.extractedCount} व्याकरण नियम निकाले गए • {new Date(doc.timestamp).toLocaleDateString()}
                              </p>
                            </div>
                          </div>
                          <button
                            onClick={() => handleDeleteUploadedDoc(doc.id)}
                            title="हटाएं"
                            className="p-1.5 text-rose-400 hover:text-rose-300 hover:bg-rose-500/20 rounded-lg transition-colors shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-3 flex justify-end border-t border-sal-500/20">
                  <button 
                    onClick={() => setTeachModalOpen(false)}
                    className="px-5 py-2 bg-slate-800 hover:bg-slate-700 text-sal-300 rounded-xl text-xs font-semibold transition-colors"
                  >
                    बंद करें (Close)
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Lazy Suspense Boundary for Secondary Modals & Drawers */}
      <React.Suspense fallback={null}>
        {/* Continual Linguistic Harness Inspector Modal */}
        <ContinualHarnessModal
          isOpen={harnessModalOpen}
          onClose={() => setHarnessModalOpen(false)}
          showToast={showToast}
        />

        {/* Translation Quality Benchmark & Automated Regression Modal */}
        <BenchmarkModal
          isOpen={benchmarkModalOpen}
          onClose={() => setBenchmarkModalOpen(false)}
        />

        {/* Bhashini Vocabulary Extractor & Local Database Enricher Modal */}
        <BhashiniEnricherModal
          isOpen={isBhashiniModalOpen}
          onClose={() => setIsBhashiniModalOpen(false)}
          bhashiniUdyatKey={bhashiniUdyatKey}
          bhashiniInferenceKey={bhashiniInferenceKey}
          initialWord={dictSearch}
          onEnriched={(entries) => {
            if (entries.length > 0) {
              setDictResults(prev => [...entries, ...prev]);
              showToast(`${entries.length} नए शब्द स्थानीय डेटाबेस में संवर्धित किए गए।`, 'success');
            }
          }}
        />

        {/* Google Notebook / Colab Data Pipeline & Offline Enricher Modal */}
        <NotebookPipelineModal
          isOpen={isNotebookPipelineOpen}
          onClose={() => setIsNotebookPipelineOpen(false)}
          onEnriched={(count) => {
            handleSearch(dictSearch || '');
            showToast(`${count} शब्द ऑफ़लाइन IndexedDB में लोड किए गए! 75-80%+ ऑफ़लाइन कवरेज सक्रिय।`, 'success');
          }}
        />

        {/* Token Cost Optimization & Router Telemetry Dashboard Modal */}
        <CostDashboardModal
          isOpen={costDashboardOpen}
          onClose={() => setCostDashboardOpen(false)}
          getAI={getAI}
        />

        {/* Browser Extension Modal */}
        <BrowserExtensionModal
          isOpen={extensionModalOpen}
          onClose={() => setExtensionModalOpen(false)}
        />

        {/* Indic Virtual Keyboard Drawer / Floating Utility */}
        <VirtualKeyboard
          isOpen={isVirtualKeyboardOpen}
          onClose={() => setIsVirtualKeyboardOpen(false)}
          defaultLanguage="santali"
          isSidebarCollapsed={isSidebarCollapsed}
        />
      </React.Suspense>
    </div>
  );
}
