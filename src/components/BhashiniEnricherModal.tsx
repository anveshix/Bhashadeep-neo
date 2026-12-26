import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Globe, 
  X, 
  Sparkles, 
  Database, 
  CheckCircle2, 
  Loader2, 
  Volume2, 
  Copy, 
  Plus, 
  ArrowRight,
  BookOpen,
  Layers,
  ShieldCheck,
  Zap,
  Tag
} from 'lucide-react';
import { 
  BHASHINI_DOMAINS, 
  enrichVocabularyBatch, 
  fetchVocabularyTerm, 
  persistEnrichedEntry 
} from '../lib/bhashiniEnricher';
import { DictionaryEntry } from '../types';

interface BhashiniEnricherModalProps {
  isOpen: boolean;
  onClose: () => void;
  onEnriched?: (newEntries: DictionaryEntry[]) => void;
  bhashiniUdyatKey?: string;
  bhashiniInferenceKey?: string;
  initialWord?: string;
}

export const BhashiniEnricherModal: React.FC<BhashiniEnricherModalProps> = ({
  isOpen,
  onClose,
  onEnriched,
  bhashiniUdyatKey = '',
  bhashiniInferenceKey = '',
  initialWord = ''
}) => {
  const [selectedDomain, setSelectedDomain] = useState<'GOVERNANCE' | 'HEALTH' | 'EDUCATION' | 'AGRICULTURE' | 'CUSTOM'>('GOVERNANCE');
  const [customWords, setCustomWords] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [progress, setProgress] = useState<{ current: number; total: number; currentWord: string }>({
    current: 0,
    total: 0,
    currentWord: ''
  });
  const [enrichedResults, setEnrichedResults] = useState<DictionaryEntry[]>([]);
  const [singleWordInput, setSingleWordInput] = useState<string>(initialWord || '');
  const [isSingleLoading, setIsSingleLoading] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  React.useEffect(() => {
    if (initialWord && isOpen) {
      setSingleWordInput(initialWord);
    }
  }, [initialWord, isOpen]);

  const hasBhashiniKeys = Boolean(bhashiniUdyatKey?.trim() && bhashiniInferenceKey?.trim());

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleStartBatchEnrichment = async () => {
    let termsToProcess: string[] = [];

    if (selectedDomain === 'CUSTOM') {
      termsToProcess = customWords
        .split(/[\n,;]+/)
        .map(w => w.trim())
        .filter(w => w.length > 0);
      if (termsToProcess.length === 0) {
        showToast('कृपया कम से कम एक शब्द दर्ज करें।');
        return;
      }
    } else {
      termsToProcess = BHASHINI_DOMAINS[selectedDomain].terms;
    }

    setIsProcessing(true);
    setProgress({ current: 0, total: termsToProcess.length, currentWord: termsToProcess[0] || '' });

    try {
      const result = await enrichVocabularyBatch(termsToProcess, {
        udyatKey: bhashiniUdyatKey,
        inferenceKey: bhashiniInferenceKey,
        onProgress: (current, total, latest) => {
          setProgress({
            current,
            total,
            currentWord: latest ? latest.hindi[0] : (termsToProcess[current] || '')
          });
        }
      });

      setEnrichedResults(prev => [...result.entries, ...prev]);
      if (onEnriched) {
        onEnriched(result.entries);
      }
      showToast(`${result.enrichedCount} नए शब्द सफलतापूर्वक स्थानीय डेटाबेस में संवर्धित किए गए!`);
    } catch (err) {
      console.error('Batch enrichment error:', err);
      showToast('शब्दावली संवर्धन में त्रुटि हुई।');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSingleEnrich = async () => {
    if (!singleWordInput.trim()) return;
    setIsSingleLoading(true);
    try {
      const entry = await fetchVocabularyTerm(singleWordInput.trim(), {
        udyatKey: bhashiniUdyatKey,
        inferenceKey: bhashiniInferenceKey
      });

      if (entry) {
        await persistEnrichedEntry(entry);
        setEnrichedResults(prev => [entry, ...prev]);
        if (onEnriched) {
          onEnriched([entry]);
        }
        setSingleWordInput('');
        showToast(`"${entry.hindi[0]}" (${entry.santali_deva}) स्थानीय डेटाबेस में सहेजा गया!`);
      } else {
        showToast('इस शब्द के लिए संथाली अनुवाद प्राप्त नहीं हो सका।');
      }
    } catch (e) {
      console.error(e);
      showToast('एकल शब्द अनुवाद में त्रुटि हुई।');
    } finally {
      setIsSingleLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md overflow-y-auto">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          className="relative w-full max-w-4xl bg-[var(--card-bg)] border border-[var(--border)] rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        >
          {/* Header */}
          <div className="p-5 border-b border-[var(--border)] bg-gradient-to-r from-indigo-950/40 via-purple-950/20 to-[var(--card-bg)] flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-2xl bg-indigo-500/20 border border-indigo-500/30 text-indigo-400">
                <Globe className="w-6 h-6 animate-pulse" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-lg text-[var(--text)]">
                    Bhashini Vocabulary Enricher (भाषा-संवर्धन)
                  </h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                    ULCA API
                  </span>
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  भाषिणी मिशन से आधिकारिक शब्दावली निष्कर्षण, ओल चिकी से देवनागरी रूपांतरण एवं स्थानीय डेटाबेस विस्तार
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-sunken)] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Toast Notice */}
          {toastMessage && (
            <div className="bg-laterite-500/15 border-b border-laterite-500/30 px-4 py-2 text-laterite-300 text-xs font-medium flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-laterite-400" />
              <span>{toastMessage}</span>
            </div>
          )}

          {/* Body Content */}
          <div className="flex-1 overflow-y-auto p-5 space-y-6 custom-scrollbar">
            {/* API Status Banner */}
            <div className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-xs ${
              hasBhashiniKeys
                ? 'bg-laterite-950/30 border-laterite-500/30 text-laterite-200'
                : 'bg-indigo-950/30 border-indigo-500/30 text-indigo-200'
            }`}>
              <div className="flex items-center gap-3">
                <ShieldCheck className={`w-5 h-5 ${hasBhashiniKeys ? 'text-laterite-400' : 'text-indigo-400'}`} />
                <div>
                  <span className="font-bold">
                    {hasBhashiniKeys 
                      ? 'भाषिणी राष्ट्रीय अनुवाद मिशन ULCA पाइपलाइन सक्रिय है (Government Active)' 
                      : 'भाषा-दीप AI लेक्सिकोग्राफर पाइपलाइन सक्रिय है (Ready without API key)'}
                  </span>
                  <p className="text-[11px] opacity-80 mt-0.5">
                    संथाली अनुवाद स्वचालित रूप से शुद्ध देवनागरी लिपि में परिष्कृत एवं शून्य-त्रुटि इंजन द्वारा सत्यापित होता है।
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full font-bold uppercase tracking-wider text-[10px] bg-black/40 border border-white/10">
                {hasBhashiniKeys ? 'ULCA API' : 'AI Direct'}
              </span>
            </div>

            {/* Quick Single Word Harvester */}
            <div className="p-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-sunken)]/50">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2 flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-[var(--primary)]" />
                एकल शब्द तत्काल निष्कर्षण (Single Term Live Enrich)
              </h4>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={singleWordInput}
                  onChange={(e) => setSingleWordInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSingleEnrich();
                    }
                  }}
                  placeholder="कोई भी हिंदी या अंग्रेजी शब्द लिखें (उदा. कंप्यूटर, आधार, बैंक, फसल)..."
                  className="flex-1 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--text)] rounded-xl px-4 py-2.5 text-sm outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20"
                />
                <button
                  onClick={handleSingleEnrich}
                  disabled={isSingleLoading || !singleWordInput.trim()}
                  className="px-4 py-2.5 rounded-xl bg-[var(--primary)] hover:opacity-90 disabled:opacity-50 text-white font-semibold text-xs flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  {isSingleLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      <span>डेटाबेस में जोड़ें</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Domain Batch Selector */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-purple-400" />
                थीमैटिक शब्दावली बैच चुनें (Thematic Domain Harvester)
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {(['GOVERNANCE', 'HEALTH', 'EDUCATION', 'AGRICULTURE'] as const).map((domKey) => {
                  const dom = BHASHINI_DOMAINS[domKey];
                  const isSelected = selectedDomain === domKey;
                  return (
                    <button
                      key={domKey}
                      type="button"
                      onClick={() => setSelectedDomain(domKey)}
                      className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        isSelected
                          ? 'border-[var(--primary)] bg-[var(--primary-subtle)] text-[var(--text)] shadow-sm ring-1 ring-[var(--primary)]/30'
                          : 'border-[var(--border)] bg-[var(--card-bg)] text-[var(--text-muted)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div>
                        <span className="text-xs font-bold block mb-1 text-[var(--text)]">
                          {dom.title}
                        </span>
                        <span className="text-[10px] text-[var(--text-muted)] block">
                          {dom.terms.length} महत्वपूर्ण मानक शब्द
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {dom.terms.slice(0, 3).map((t, idx) => (
                          <span key={idx} className="text-[9px] px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10 font-medium">
                            {t}
                          </span>
                        ))}
                        <span className="text-[9px] text-[var(--text-muted)]">...</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Custom Batch Option */}
              <button
                type="button"
                onClick={() => setSelectedDomain('CUSTOM')}
                className={`w-full p-3 rounded-xl border text-left transition-all text-xs font-semibold flex items-center justify-between cursor-pointer ${
                  selectedDomain === 'CUSTOM'
                    ? 'border-[var(--primary)] bg-[var(--primary-subtle)] text-[var(--text)]'
                    : 'border-[var(--border)] bg-[var(--card-bg)] text-[var(--text-muted)]'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Tag className="w-4 h-4 text-[var(--primary)]" />
                  <span>कस्टम शब्द सूची दर्ज करें (Custom Batch List)</span>
                </div>
                <ArrowRight className="w-4 h-4 opacity-50" />
              </button>

              {selectedDomain === 'CUSTOM' && (
                <div className="pt-1">
                  <textarea
                    rows={3}
                    value={customWords}
                    onChange={(e) => setCustomWords(e.target.value)}
                    placeholder="अल्पविराम (comma) या नई पंक्ति से अलग किए गए शब्दों को यहाँ पेस्ट करें (उदा. डिजिटल, अदालत, प्रमाण, मतदाता, सड़क, बिजली)..."
                    className="w-full bg-[var(--input-bg)] border border-[var(--border)] text-[var(--text)] rounded-xl p-3 text-xs outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20"
                  />
                </div>
              )}
            </div>

            {/* Action & Progress Bar */}
            <div className="p-4 rounded-2xl bg-gradient-to-r from-purple-950/30 to-indigo-950/30 border border-purple-500/20 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h5 className="font-bold text-sm text-[var(--text)] flex items-center gap-2">
                    <Database className="w-4 h-4 text-purple-400" />
                    <span>डेटाबेस में संवर्धन शुरू करें (Harvest & Enrich Local DB)</span>
                  </h5>
                  <p className="text-xs text-[var(--text-muted)]">
                    यह प्रक्रिया सभी शब्दों को 0ms ऑफ़लाइन खोज के लिए IndexedDB एवं LocalStorage में सहेजती है।
                  </p>
                </div>

                <button
                  onClick={handleStartBatchEnrichment}
                  disabled={isProcessing}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white font-bold text-xs flex items-center gap-2 shadow-md disabled:opacity-50 transition-all cursor-pointer"
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>प्रक्रिया जारी है ({progress.current}/{progress.total})...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>बैच निष्कर्षण प्रारंभ करें</span>
                    </>
                  )}
                </button>
              </div>

              {isProcessing && (
                <div className="space-y-1.5 pt-2">
                  <div className="flex items-center justify-between text-[11px] text-purple-300">
                    <span>वर्तमान शब्द: <strong>{progress.currentWord || '...'}</strong></span>
                    <span>{Math.round((progress.current / (progress.total || 1)) * 100)}%</span>
                  </div>
                  <div className="w-full h-2 bg-black/40 rounded-full overflow-hidden border border-purple-500/30">
                    <div 
                      className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 transition-all duration-300"
                      style={{ width: `${Math.round((progress.current / (progress.total || 1)) * 100)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Enriched Vocabulary Results Feed */}
            {enrichedResults.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4 text-laterite-400" />
                    नवीनतम संवर्धित शब्द ({enrichedResults.length} Enriched Terms in Local DB)
                  </h4>
                  <button
                    onClick={() => setEnrichedResults([])}
                    className="text-[10px] text-[var(--text-muted)] hover:underline"
                  >
                    सूची साफ़ करें
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-60 overflow-y-auto custom-scrollbar p-1">
                  {enrichedResults.map((entry) => (
                    <div
                      key={entry.entry_id}
                      className="p-3 bg-[var(--card-bg)] border border-[var(--border)] hover:border-laterite-500/40 rounded-xl transition-all flex items-center justify-between gap-2 shadow-xs"
                    >
                      <div className="overflow-hidden">
                        <div className="flex items-center gap-2">
                          <h5 className="font-bold text-base text-[var(--text)] truncate">
                            {entry.santali_deva}
                          </h5>
                          <span className="text-[10px] font-semibold text-[var(--primary)] italic truncate">
                            {entry.roman_student}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-muted)] truncate">
                          {entry.hindi[0]} <span className="opacity-40">|</span> {entry.english[0]}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(`${entry.santali_deva} (${entry.hindi[0]} / ${entry.english[0]})`);
                            showToast(`कॉपी किया गया: "${entry.santali_deva}"`);
                          }}
                          className="p-1 text-[var(--text-muted)] hover:text-[var(--primary)] rounded transition-colors"
                          title="Copy"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-laterite-500/10 text-laterite-400 border border-laterite-500/20">
                          100% DB
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="p-4 border-t border-[var(--border)] bg-[var(--card-bg)] flex items-center justify-between">
            <span className="text-xs text-[var(--text-muted)]">
              सभी संवर्धित शब्द सीधे आपके शब्दकोश एवं ऑफ़लाइन IndexedDB में तुरंत उपलब्ध होते हैं।
            </span>
            <button
              onClick={onClose}
              className="px-5 py-2 rounded-xl bg-[var(--surface-sunken)] hover:bg-[var(--border)] text-[var(--text)] font-semibold text-xs transition-colors cursor-pointer"
            >
              पूर्ण (Close)
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
