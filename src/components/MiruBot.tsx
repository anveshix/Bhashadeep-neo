import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import Markdown from 'react-markdown';
import { enforceHindiDevanagariText, enforceLiveTypingHindiRule } from '../lib/devanagariRuleEngine';
import { 
  X, 
  Send, 
  Mic, 
  MicOff, 
  Volume2, 
  VolumeX,
  Square, 
  Maximize2, 
  Minimize2, 
  RotateCcw, 
  Sparkles, 
  ArrowUpRight, 
  Check, 
  Copy,
  Globe,
  ExternalLink
} from 'lucide-react';
import { SohraiRobot } from './SohraiRobot';
import { searchFullSantaliDatabase } from '../data/santaliGrammarContext';
import { offlineCorpusIndex } from '../data/offlineCorpus';
import { miruOfflineReply, miruServerUnavailableReply, type MiruReply, type MiruTools } from '../lib/miruOffline';
import { routeTranslation, fastTM } from '../lib/hybridTranslationRouter';
import { lookupReferenceWord, referenceExamples } from '../lib/referenceBook';
import { loadReferenceBook } from '../lib/referenceBookLoader';
import { cleanAnswer } from '../lib/wordForms';
import { miruRewardSystem } from '../lib/miruRewardSystem';
import { auth } from '../firebase';

export interface MiruBotProps {
  isOpen: boolean;
  onClose: () => void;
  onToggle: () => void;
  activeTab: 'translate' | 'tutor' | 'dictionary' | 'web-reader' | 'grammar' | 'bridge' | 'nep' | 'guardian';
  onNavigateTab: (tab: 'translate' | 'tutor' | 'dictionary' | 'web-reader' | 'grammar' | 'bridge' | 'nep' | 'guardian') => void;
  onOpenModal: (modal: 'benchmark' | 'harness' | 'teach' | 'settings' | 'analysis') => void;
  onTranslateText: (text: string) => void;
  onSearchDictionary: (query: string) => void;
  onSetDialect: (dialect: string) => void;
  onSetMode: (mode: string) => void;
  currentDialect: string;
  currentMode: string;
  currentSourceText: string;
  currentTranslatedText: string;
  onSpeak: (text: string, id?: string) => void;
  speakingId: string | null;
  getAI: () => any;
  callGeminiWithRetry: (ai: any, params: any, streaming?: boolean) => Promise<any>;
  modelName: string;
  triggerQuery?: string | null;
  onClearTriggerQuery?: () => void;
  onStartQuiz?: () => void;
}

export interface MiruMessage {
  id: string;
  role: 'user' | 'ai';
  text: string;
  followUps?: string[];
  sources?: Array<{ title: string; uri: string }>;
  searchQueries?: string[];
  grounded?: boolean;
  actionCard?: {
    type: 'nav' | 'modal' | 'translate' | 'dictionary' | 'morphology' | 'dialect' | 'mode';
    title: string;
    description: string;
    actionLabel: string;
    onExecute: () => void;
    extraData?: any;
  };
}

export const MiruBot: React.FC<MiruBotProps> = ({
  isOpen,
  onClose,
  onToggle,
  activeTab,
  onNavigateTab,
  onOpenModal,
  onTranslateText,
  onSearchDictionary,
  onSetDialect,
  onSetMode,
  currentDialect,
  currentMode,
  currentSourceText,
  currentTranslatedText,
  onSpeak,
  speakingId,
  getAI,
  callGeminiWithRetry,
  modelName,
  triggerQuery,
  onClearTriggerQuery,
  onStartQuiz
}) => {
  const [messages, setMessages] = useState<MiruMessage[]>([]);
  const [input, setInput] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [isExpandedFull, setIsExpandedFull] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [micState, setMicState] = useState<'idle' | 'listening' | 'denied' | 'unsupported'>('idle');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [useSearchGrounding, setUseSearchGrounding] = useState(true);
  const [autoSpeakResponse, setAutoSpeakResponse] = useState(false);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // Subscribe to Rewards system & Firebase synchronization in background
  useEffect(() => {
    const unsub = miruRewardSystem.subscribe(() => {
      const user = auth.currentUser;
      if (user?.uid) {
        miruRewardSystem.syncToFirebase(user.uid);
      }
    });

    // Check Firebase authentication
    const user = auth.currentUser;
    if (user?.uid) {
      miruRewardSystem.loadFromFirebase(user.uid);
    }

    return () => unsub();
  }, []);

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollTop = chatEndRef.current.scrollHeight;
    }
  }, [messages, isThinking]);

  // Copy helper
  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Two-Way Interactive Voice Recording with /api/stt fallback
  const toggleSpeechRecognition = async () => {
    if (isListening) {
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch(e){}
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        try { mediaRecorderRef.current.stop(); } catch(e){}
      }
      setIsListening(false);
      setMicState('idle');
      return;
    }

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    // First attempt Web Speech API
    if (SpeechRecognition) {
      try {
        const recognition = new SpeechRecognition();
        recognition.lang = 'hi-IN';
        recognition.interimResults = true;
        recognition.continuous = false;

        recognition.onstart = () => {
          setIsListening(true);
          setMicState('listening');
        };

        let finalStr = '';
        recognition.onresult = (event: any) => {
          let interimTranscript = '';
          for (let i = event.resultIndex; i < event.results.length; ++i) {
            if (event.results[i].isFinal) {
              finalStr += enforceHindiDevanagariText(event.results[i][0].transcript, 'Hindi');
            } else {
              interimTranscript += enforceHindiDevanagariText(event.results[i][0].transcript, 'Hindi');
            }
          }
          setInput(finalStr + interimTranscript);
        };

        recognition.onerror = (event: any) => {
          if (event.error !== 'no-speech' && event.error !== 'aborted') {
            console.warn('Miru speech error:', event.error);
          }
          if (event.error === 'not-allowed') {
            setMicState('denied');
          } else {
            setMicState('idle');
          }
          setIsListening(false);
        };

        recognition.onend = () => {
          setIsListening(false);
          setMicState('idle');
          if (finalStr.trim()) {
            miruRewardSystem.recordInteraction('voice');
            handleUserSubmit(enforceHindiDevanagariText(finalStr.trim(), 'Hindi'));
          }
        };

        recognitionRef.current = recognition;
        recognition.start();
        return;
      } catch {
        // Silently fall back to MediaRecorder + /api/stt
      }
    }

    // Fallback to MediaRecorder + /api/stt endpoint
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const supportedMime =
        typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function'
          ? (['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac'].find(m => MediaRecorder.isTypeSupported(m)) || '')
          : '';
      const mediaRecorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };

      mediaRecorder.onstop = async () => {
        setIsListening(false);
        setMicState('idle');
        stream.getTracks().forEach(t => t.stop());

        const resolvedMime = supportedMime || mediaRecorder.mimeType || 'audio/webm';
        const audioBlob = new Blob(audioChunksRef.current, { type: resolvedMime });
        if (audioBlob.size < 500) return;

        const reader = new FileReader();
        reader.onloadend = async () => {
          const base64Audio = ((reader.result as string) || '').split(',')[1];
          if (!base64Audio) return;
          try {
            const resp = await fetch('/api/stt', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ audioBase64: base64Audio, mimeType: resolvedMime, lang: 'hi-IN', enforceHindi: true })
            });
            const data = await resp.json();
            if (data.text) {
              miruRewardSystem.recordInteraction('voice');
              handleUserSubmit(data.text);
            }
          } catch (sttErr) {
            console.error('Miru STT fallback failed:', sttErr);
          }
        };
        reader.readAsDataURL(audioBlob);
      };

      mediaRecorder.start();
      setIsListening(true);
      setMicState('listening');

      // Auto-stop after 7 seconds max
      setTimeout(() => {
        if (mediaRecorder.state === 'recording') mediaRecorder.stop();
      }, 7000);
    } catch (err) {
      console.error('Audio capture error:', err);
      setMicState('denied');
      setIsListening(false);
    }
  };

  // U15: the app's own language assets as Miru's tools, so Miru can answer with no server
  const miruTools: MiruTools = {
    translate: async (text, to) => {
      const result = await routeTranslation({
        text,
        sourceLang: to === 'hindi' ? 'Santali (Devanagari)' : to === 'santali' ? 'Hindi' : 'Auto Detect',
        targetLang: to === 'hindi' ? 'Hindi' : 'Santali (Devanagari)',
        mode: 'fast',
        getAI
      } as any);
      const out = (result?.translatedText || '').trim();
      const toSantali = String(result?.effectiveTargetLang || (to === 'hindi' ? 'Hindi' : 'Santali')).toLowerCase().includes('santali');
      return { text: out, to: toSantali ? 'santali' : 'hindi', fromBook: result?.model === 'reference_book' };
    },
    wordMeaning: (word) => ({
      santali: cleanAnswer(lookupReferenceWord(word, 'hi_to_sa') || fastTM.lookup(word, 'hi_to_sa')) || undefined,
      hindi: cleanAnswer(lookupReferenceWord(word, 'sa_to_hi') || fastTM.lookup(word, 'sa_to_hi')) || undefined
    }),
    examples: (word) => referenceExamples(word, 3)
  };

  const pushMiruReply = (reply: MiruReply) => {
    const aiMsgId = `ai-local-${Date.now()}`;
    setMessages(prev => [...prev, { id: aiMsgId, role: 'ai', text: reply.text, followUps: reply.followUps }]);
    if (autoSpeakResponse) onSpeak(reply.text, aiMsgId);
  };

  // Submit Handler for Super-Intelligent Gemini Bot
  const handleUserSubmit = async (queryText?: string) => {
    const textToSend = queryText || input.trim();
    if (!textToSend || isThinking) return;

    setInput('');
    const userMsgId = `user-${Date.now()}`;
    setMessages(prev => [...prev, { id: userMsgId, role: 'user', text: textToSend }]);
    setIsThinking(true);

    // Record interaction rewards
    if (textToSend.includes('संथाली') || textToSend.includes('संतोष') || textToSend.includes('जोहार')) {
      miruRewardSystem.recordInteraction('santali');
    } else {
      miruRewardSystem.recordInteraction('chat');
    }

    try {
      // 1. Direct Local Intent Interception (Instant feedback)
      const lower = textToSend.toLowerCase();
      if (lower.includes('अनुवाद टैब') || lower.includes('ट्रांसलेट खोलो') || lower.includes('translate खोलो')) {
        onNavigateTab('translate');
      } else if (lower.includes('डिक्शनरी खोलो') || lower.includes('शब्दकोश खोलो')) {
        onNavigateTab('dictionary');
      } else if (lower.includes('व्याकरण खोलो') || lower.includes('grammar खोलो') || lower.includes('नियम खोलो')) {
        onNavigateTab('grammar');
      }

      if (lower.includes('बेंचमार्क') || lower.includes('benchmark')) {
        onOpenModal('benchmark');
      } else if (lower.includes('सेटिंग्स') || lower.includes('settings')) {
        onOpenModal('settings');
      }

      // U15: greetings, translations, meanings and examples are answered from the app itself (0 API calls)
      await loadReferenceBook();
      const localReply = await miruOfflineReply(textToSend, miruTools).catch(() => null);
      if (localReply) {
        if (localReply.intent === 'translate') miruRewardSystem.recordInteraction('translate');
        pushMiruReply(localReply);
        return;
      }

      // Check Zero-Token Offline Corpus
      const corpusMatch = offlineCorpusIndex.lookup(textToSend, 'Hindi', 'Santali (Devanagari)') ||
        offlineCorpusIndex.lookup(textToSend, 'Santali (Devanagari)', 'Hindi');

      if (corpusMatch) {
        setIsThinking(false);
        const aiMsgId = `bot-${Date.now()}`;
        const respText = `जोहार! संथाली स्थानीय डिक्शनरी एवं प्रशिक्षण डेटा के अनुसार:\n\n**${corpusMatch}**\n\n⚡ सत्यापित स्थानीय डेटा (0 टोकन)`;
        setMessages(prev => [...prev, {
          id: aiMsgId,
          role: 'ai',
          text: respText,
          followUps: [
            'इस शब्द का वाक्य में प्रयोग दिखाएं',
            'संथाली में इस जैसे अन्य शब्द बताएं',
            'डिक्शनरी टैब में खोजें'
          ]
        }]);

        if (autoSpeakResponse) {
          onSpeak(respText, aiMsgId);
        }
        return;
      }

      // 2. Query Server-side Super-Intelligent Miru Endpoint with Google Search Grounding
      const customKey = localStorage.getItem('custom_gemini_key') || undefined;
      const historyPayload = messages.slice(-8).map(m => ({
        role: m.role,
        text: m.text
      }));

      const res = await fetch('/api/miru/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(customKey ? { 'x-custom-gemini-key': customKey } : {})
        },
        body: JSON.stringify({
          message: textToSend,
          history: historyPayload,
          useSearch: useSearchGrounding,
          currentDialect,
          currentMode,
          activeTab
        })
      });

      const data = await res.json().catch(() => ({} as any));
      // U15: with no server (the live site) or a failed answer, say what still works offline
      if (!res.ok || !data?.text) {
        pushMiruReply(miruServerUnavailableReply());
        return;
      }
      let responseText = data.text;
      let actionCard: MiruMessage['actionCard'] = undefined;

      // Check & Execute <nav> tag
      const navMatch = responseText.match(/<nav>(translate|tutor|dictionary|grammar)<\/nav>/i);
      if (navMatch) {
        const targetTab = navMatch[1].toLowerCase() as any;
        onNavigateTab(targetTab);
        actionCard = {
          type: 'nav',
          title: `👉 ${targetTab.toUpperCase()} सेक्शन खोला गया`,
          description: `मि़रु ने आपको ${targetTab} टैब पर नेविगेट कर दिया है।`,
          actionLabel: 'इस टैब पर जाएँ',
          onExecute: () => onNavigateTab(targetTab)
        };
        responseText = responseText.replace(/<nav>[a-zA-Z]+<\/nav>/gi, '').trim();
      }

      // Check & Execute <modal> tag (read-only modals only)
      const modalMatch = responseText.match(/<modal>(benchmark|settings|analysis)<\/modal>/i);
      if (modalMatch) {
        const targetModal = modalMatch[1].toLowerCase() as any;
        onOpenModal(targetModal);
        actionCard = {
          type: 'modal',
          title: `⚡ ${targetModal.toUpperCase()} टूल लॉन्च किया गया`,
          description: `मि़रु ने ${targetModal} पैनल सक्रिय कर दिया है।`,
          actionLabel: 'पैनल देखें',
          onExecute: () => onOpenModal(targetModal)
        };
        responseText = responseText.replace(/<modal>[a-zA-Z]+<\/modal>/gi, '').trim();
      }

      // Check & Execute <action type="translate" text="..." />
      const translateMatch = responseText.match(/<action\s+type=["']translate["']\s+text=["']([^"']+)["']\s*\/?>/i);
      if (translateMatch) {
        const trText = translateMatch[1];
        onTranslateText(trText);
        miruRewardSystem.recordInteraction('translate');
        actionCard = {
          type: 'translate',
          title: `🔄 अनुवाद क्रिया निष्पादित: "${trText}"`,
          description: `मि़रु ने यह वाक्य अनुवादक में प्रविष्ट कर दिया है।`,
          actionLabel: 'अनुवादक में देखें',
          onExecute: () => {
            onNavigateTab('translate');
            onTranslateText(trText);
          }
        };
        responseText = responseText.replace(/<action\s+type=["']translate["'][^>]*\/?>/gi, '').trim();
      }

      // Check & Execute <action type="search_dict" query="..." />
      const dictMatch = responseText.match(/<action\s+type=["']search_dict["']\s+query=["']([^"']+)["']\s*\/?>/i);
      if (dictMatch) {
        const dQuery = dictMatch[1];
        onSearchDictionary(dQuery);
        actionCard = {
          type: 'dictionary',
          title: `📖 शब्दकोश खोज: "${dQuery}"`,
          description: `मि़रु ने IndexedDB शब्दकोश में खोज चला दी है।`,
          actionLabel: 'डिक्शनरी में देखें',
          onExecute: () => {
            onNavigateTab('dictionary');
            onSearchDictionary(dQuery);
          }
        };
        responseText = responseText.replace(/<action\s+type=["']search_dict["'][^>]*\/?>/gi, '').trim();
      }

      // Check & Execute <action type="quiz" />
      const quizMatch = responseText.match(/<action\s+type=["']quiz["']\s*\/?>/i);
      if (quizMatch && onStartQuiz) {
        onStartQuiz();
        actionCard = {
          type: 'modal',
          title: `🧠 त्वरित क्विज़ शुरू की गई`,
          description: `मि़रु ने फ्लैशकार्ड क्विज़ शुरू कर दिया है।`,
          actionLabel: 'क्विज़ देखें',
          onExecute: () => onStartQuiz()
        };
        responseText = responseText.replace(/<action\s+type=["']quiz["'][^>]*\/?>/gi, '').trim();
      }

      if (data.grounded) {
        miruRewardSystem.recordInteraction('search');
      }

      const aiMsgId = `ai-${Date.now()}`;
      setMessages(prev => [
        ...prev,
        {
          id: aiMsgId,
          role: 'ai',
          text: responseText,
          followUps: data.followUps && data.followUps.length > 0 ? data.followUps : [
            'संथाली में इस वाक्य का अनुवाद दिखाएं',
            'इसके बारे में और विस्तार से बताएं',
            'एक संथाली पहेली या मुहावरा सुनाएं'
          ],
          sources: data.sources || [],
          searchQueries: data.searchQueries || [],
          grounded: data.grounded,
          actionCard
        }
      ]);

      // Two-Way Voice Out: Auto-Speak if enabled
      if (autoSpeakResponse) {
        onSpeak(responseText, aiMsgId);
      }
    } catch (error: any) {
      console.error('Miru Bot error:', error);
      pushMiruReply(miruServerUnavailableReply());
    } finally {
      setIsThinking(false);
    }
  };

  useEffect(() => {
    if (triggerQuery && triggerQuery.trim()) {
      handleUserSubmit(triggerQuery.trim());
      if (onClearTriggerQuery) onClearTriggerQuery();
    }
  }, [triggerQuery]);

  const clearHistory = () => {
    setMessages([]);
  };

  return (
    <>
      {/* Floating Corner Avatar Button & Chat Modal */}
      <div className="fixed bottom-36 right-3 sm:bottom-24 sm:right-5 z-[75] flex flex-col items-end pointer-events-none max-w-[calc(100vw-1.5rem)]">
        <AnimatePresence>
          {isOpen && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className={`mb-2 sm:mb-3 bg-[var(--surface)] border border-[var(--border-strong)] rounded-2xl sm:rounded-3xl shadow-[var(--shadow-elevated)] p-0 flex flex-col overflow-hidden pointer-events-auto transition-all duration-300 relative ${
                isExpandedFull 
                  ? 'w-[calc(100vw-1.5rem)] sm:w-[560px] md:w-[620px] max-w-[620px] h-[480px] sm:h-[520px] max-h-[calc(100vh-100px)]' 
                  : 'w-[calc(100vw-1.5rem)] sm:w-[380px] md:w-[410px] max-w-[410px] h-[400px] sm:h-[440px] max-h-[calc(100vh-115px)]'
              }`}
            >
              {/* Minimalist Header */}
              <div className="flex justify-between items-center px-4 py-2.5 border-b border-[var(--border)] bg-[var(--topbar-bg)] shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-[var(--primary-subtle)] flex items-center justify-center border border-[var(--border-strong)] shadow-2xs shrink-0">
                    <SohraiRobot className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="font-outfit font-bold text-[var(--primary)] text-sm tracking-wide truncate">
                        मि़रु AI
                      </h3>
                      <span className="w-2 h-2 rounded-full bg-laterite-500 animate-pulse shrink-0" title="सक्रिय" />
                    </div>
                    <p className="text-[10px] text-[var(--text-muted)] truncate">संथाली व सामान्य ज्ञान AI साथी</p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {/* Google Search Toggle */}
                  <button
                    type="button"
                    onClick={() => setUseSearchGrounding(!useSearchGrounding)}
                    title={`Google Search Grounding: ${useSearchGrounding ? 'चालू' : 'बंद'}`}
                    className={`p-1.5 rounded-lg transition-all cursor-pointer border ${
                      useSearchGrounding
                        ? 'bg-sal-500/15 text-sal-400 border-sal-400/40 shadow-xs'
                        : 'text-[var(--text-muted)] border-transparent hover:bg-[var(--surface-elevated)]'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                  </button>

                  {/* Auto-Speak Toggle */}
                  <button
                    onClick={() => {
                      const next = !autoSpeakResponse;
                      setAutoSpeakResponse(next);
                      if (!next && speakingId) onSpeak('', '');
                    }}
                    title={autoSpeakResponse ? "ऑटो-वॉइस चालू है" : "ऑटो-वॉइस बंद है"}
                    className={`p-1.5 rounded-lg transition-all cursor-pointer border ${
                      autoSpeakResponse
                        ? 'bg-laterite-500/20 text-laterite-400 border-laterite-500/40'
                        : 'text-[var(--text-muted)] border-transparent hover:bg-[var(--surface-elevated)]'
                    }`}
                  >
                    {autoSpeakResponse ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  </button>

                  {/* Clear History */}
                  <button
                    onClick={clearHistory}
                    title="वार्तालाप साफ़ करें"
                    className="p-1.5 text-[var(--text-muted)] hover:text-[var(--primary)] hover:bg-[var(--surface-elevated)] rounded-lg transition-all cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>

                  {/* Expand / Minimize Width */}
                  <button
                    onClick={() => setIsExpandedFull(!isExpandedFull)}
                    title={isExpandedFull ? "छोटा करें" : "बड़ा करें"}
                    className="p-1.5 text-[var(--text-muted)] hover:text-[var(--primary)] hover:bg-[var(--surface-elevated)] rounded-lg transition-all cursor-pointer"
                  >
                    {isExpandedFull ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  </button>

                  {/* Close */}
                  <button
                    onClick={onClose}
                    title="बंद करें"
                    className="p-1.5 text-[var(--text-muted)] hover:text-rose-500 hover:bg-[var(--surface-elevated)] rounded-lg transition-all cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Messages Area */}
              <div className="flex-1 overflow-y-auto p-3 sm:p-4 flex flex-col gap-3 custom-scrollbar bg-[var(--surface)]" ref={chatEndRef}>
                {messages.length === 0 && (
                  <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-[var(--text-muted)] my-auto select-none">
                    <div className="w-12 h-12 rounded-2xl bg-[var(--primary-subtle)] border border-[var(--border)] flex items-center justify-center mb-3 text-[var(--primary)] shadow-xs">
                      <SohraiRobot className="w-6 h-6" />
                    </div>
                    <h4 className="font-outfit font-bold text-sm text-[var(--text)] mb-1">
                      मि़रु AI
                    </h4>
                    <p className="text-xs text-[var(--text-muted)] max-w-[260px] leading-relaxed">
                      जोहार! संथाली भाषा, अनुवाद, व्याकरण या सामान्य ज्ञान से जुड़ा कोई भी प्रश्न पूछें।
                    </p>
                  </div>
                )}

                {messages.map((msg, i) => (
                  <div key={msg.id || i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div 
                      className={`p-3 rounded-2xl max-w-[92%] text-xs sm:text-sm leading-relaxed transition-all shadow-xs ${
                        msg.role === 'user'
                          ? 'bg-[var(--primary)] text-[var(--primary-contrast)] rounded-tr-sm shadow-xs font-medium'
                          : 'bg-[var(--surface-sunken)] border border-[var(--border-strong)] text-[var(--text)] rounded-tl-sm hover:border-[var(--primary)]/40'
                      }`}
                    >
                      <div className="prose prose-xs sm:prose-sm max-w-none prose-p:leading-relaxed prose-pre:bg-[var(--surface)] prose-pre:border prose-pre:border-[var(--border)] dark:prose-invert">
                        <Markdown>{msg.text}</Markdown>
                      </div>

                      {/* Google Search Citations if grounded */}
                      {msg.sources && msg.sources.length > 0 && (
                        <div className="mt-2.5 pt-2 border-t border-[var(--border)]">
                          <p className="text-[10px] font-bold text-sal-400 flex items-center gap-1 mb-1">
                            <Globe className="w-3 h-3 text-sal-400" />
                            <span>सत्यापित वेब स्रोत (Google Search Grounding):</span>
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {msg.sources.map((src, sIdx) => (
                              <a
                                key={sIdx}
                                href={src.uri}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[10px] px-2 py-0.5 rounded-md bg-sal-950/60 hover:bg-sal-900 text-sal-300 border border-sal-500/30 flex items-center gap-1 transition-colors"
                              >
                                <span className="truncate max-w-[180px]">{src.title}</span>
                                <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                              </a>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Interactive Action Card if generated */}
                      {msg.actionCard && (
                        <div className="mt-3 p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border-strong)] flex items-center justify-between gap-3 shadow-2xs">
                          <div className="space-y-0.5">
                            <p className="text-[11px] font-bold text-[var(--primary)]">{msg.actionCard.title}</p>
                            <p className="text-[10px] text-[var(--text-muted)]">{msg.actionCard.description}</p>
                          </div>
                          <button
                            type="button"
                            onClick={msg.actionCard.onExecute}
                            className="px-2.5 py-1.5 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--primary-contrast)] font-bold text-[11px] rounded-lg shrink-0 flex items-center gap-1 shadow-xs transition-colors cursor-pointer"
                          >
                            <span>{msg.actionCard.actionLabel}</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        </div>
                      )}

                      {/* AI Message Footer Controls */}
                      {msg.role === 'ai' && (
                        <div className="mt-2 pt-1.5 border-t border-[var(--border)] flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                          <button
                            type="button"
                            onClick={() => onSpeak(msg.text, msg.id)}
                            className="flex items-center gap-1 hover:text-[var(--primary)] transition-colors cursor-pointer"
                          >
                            {speakingId === msg.id ? (
                              <>
                                <Square className="w-3 h-3 text-rose-500 fill-current animate-pulse" />
                                <span className="text-rose-600 font-bold">बोल रहा है...</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-3 h-3 text-[var(--primary)]" />
                                <span>आवाज़ सुनें</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleCopy(msg.text, msg.id)}
                            className="flex items-center gap-1 text-[var(--text-muted)] hover:text-[var(--primary)] cursor-pointer"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="w-3 h-3 text-laterite-600" />
                                <span className="text-laterite-700 font-semibold">कॉपी हो गया</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>कॉपी</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {isThinking && (
                  <div className="flex justify-start">
                    <div className="bg-[var(--surface-sunken)] border border-[var(--border)] p-2.5 sm:p-3 rounded-2xl rounded-tl-sm text-[var(--primary)] flex gap-1.5 items-center shadow-xs">
                      <SohraiRobot className="w-4 h-4 animate-spin" />
                      <span className="text-xs font-semibold text-[var(--primary)]">
                        मि़रु सोच रहा है... {useSearchGrounding ? '(Google Search सक्रिय)' : ''}
                      </span>
                      <div className="w-1.5 h-1.5 bg-[var(--primary)] rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                      <div className="w-1.5 h-1.5 bg-[var(--primary)] rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                      <div className="w-1.5 h-1.5 bg-[var(--primary)] rounded-full animate-bounce"></div>
                    </div>
                  </div>
                )}
              </div>

              {/* Chat Input Bar with 2-Way Voice Support */}
              <div className="p-2.5 sm:p-3 bg-[var(--surface)] border-t border-[var(--border)] shrink-0">
                <form 
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleUserSubmit();
                  }} 
                  className="flex gap-2"
                >
                  <div className="relative flex-1">
                    <input
                      type="text"
                      value={input}
                      onChange={(e) => setInput(enforceLiveTypingHindiRule(e.target.value, 'Hindi'))}
                      placeholder="मि़रु से पूछें (मौसम, संथाली, सामान्य ज्ञान, कोडिंग, अनुवाद)..."
                      className="w-full bg-[var(--surface-sunken)] border border-[var(--border-strong)] focus:border-[var(--primary)] focus:ring-1 focus:ring-[var(--primary)]/30 rounded-xl pl-3 pr-9 py-2 text-xs sm:text-sm outline-none text-[var(--text)] placeholder:text-[var(--placeholder)]"
                    />
                    <button
                      type="button"
                      onClick={toggleSpeechRecognition}
                      title={
                        micState === 'denied'
                          ? 'माइक की अनुमति नहीं है'
                          : micState === 'unsupported'
                          ? 'आवाज़ इनपुट समर्थित नहीं है'
                          : isListening
                          ? 'रिकॉर्डिंग रोकें'
                          : 'मि़रु से बोलकर पूछें (2-Way Interactive)'
                      }
                      className={`absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full transition-colors cursor-pointer ${
                        isListening
                          ? 'text-rose-600 bg-rose-100 animate-pulse'
                          : micState === 'denied'
                          ? 'text-rose-600 bg-rose-50'
                          : 'text-[var(--primary)] hover:bg-[var(--primary-subtle)]'
                      }`}
                      aria-label="Speak to Miru"
                    >
                      {isListening || micState === 'denied' || micState === 'unsupported' ? (
                        <MicOff className="w-4 h-4" />
                      ) : (
                        <Mic className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  <button 
                    type="submit"
                    disabled={!input.trim() || isThinking}
                    className="bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-40 text-[var(--primary-contrast)] px-3.5 py-2 rounded-xl transition-all flex items-center justify-center shrink-0 cursor-pointer shadow-xs font-bold"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Floating Corner Avatar Button - Clean without surrounding aura */}
        <motion.div 
          drag
          dragConstraints={{ top: -300, left: -300, right: 0, bottom: 0 }}
          className="pointer-events-auto cursor-grab active:cursor-grabbing relative group"
        >
          <div onClick={onToggle} className="relative flex items-center justify-center p-1 sm:p-1.5">
            {!isOpen && (
              <div className="absolute -top-7 -left-12 bg-gradient-to-r from-laterite-600 via-sal-600 to-mahua-600 border border-laterite-300/40 text-white text-[10.5px] font-bold px-2.5 py-0.5 rounded-full shadow-[0_4px_14px_rgba(203, 90, 52,0.35)] whitespace-nowrap animate-bounce flex items-center gap-1.5 z-30 pointer-events-none">
                <Sparkles className="w-3 h-3 text-mahua-300 animate-spin" style={{ animationDuration: '6s' }} />
                <span>मि़रु AI</span>
              </div>
            )}

            {/* Sohrai Robot Avatar - Clean & crisp circle */}
            <SohraiRobot className={`w-13 h-13 sm:w-15 sm:h-15 md:w-16 md:h-16 drop-shadow-[0_4px_14px_rgba(0,0,0,0.35)] transition-transform duration-300 ease-in-out hover:scale-105 cursor-pointer relative z-10 ${speakingId === 'miru-head' ? 'animate-pulse' : ''}`} />
          </div>
        </motion.div>
      </div>
    </>
  );
};

export default MiruBot;
