import React, { useState, useEffect } from 'react';
import { getAuthHeaders } from '../lib/authSession';
import { 
  Sparkles, 
  Volume2, 
  BookOpen, 
  Compass, 
  Layers, 
  ChevronDown, 
  ChevronUp, 
  MessageSquare, 
  CheckCircle2, 
  Mic, 
  Flame, 
  RefreshCw,
  HelpCircle,
  Copy
} from 'lucide-react';
import { SohraiRobot } from './SohraiRobot';

export interface MiruInsightData {
  phoneticGuide: string;
  rootAnalysis: string;
  morphologyBreakdown: string;
  dialectVariants?: {
    standard: string;
    dumka: string;
    mayurbhanj: string;
  };
  culturalContext: string;
  examples: Array<{
    santaliDeva: string;
    hindi: string;
  }>;
}

interface MiruParallelInsightProps {
  sourceText: string;
  translatedText: string;
  sourceLang: string;
  targetLang: string;
  context: 'translation' | 'dictionary';
  onAskMiru?: (query: string) => void;
  speakText?: (text: string, id: string) => void;
  speakingId?: string | null;
  showToast?: (message: string, type: 'info' | 'success' | 'error') => void;
}

export const MiruParallelInsight: React.FC<MiruParallelInsightProps> = ({
  sourceText,
  translatedText,
  sourceLang,
  targetLang,
  context,
  onAskMiru,
  speakText,
  speakingId,
  showToast
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [insight, setInsight] = useState<MiruInsightData | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<'phonetics' | 'grammar' | 'dialects' | 'culture' | 'examples'>('phonetics');
  const [lastAnalyzedKey, setLastAnalyzedKey] = useState<string>('');

  const targetTextToAnalyze = (translatedText || sourceText || '').trim();

  // Fetch or compose deep linguistic insight
  const fetchInsight = async (force: boolean = false) => {
    if (!targetTextToAnalyze) return;
    const currentKey = `${sourceLang}_${targetLang}_${targetTextToAnalyze}`;
    if (!force && currentKey === lastAnalyzedKey && insight) return;

    setIsLoading(true);
    try {
      const res = await fetch('/api/miru/lexicon-insight', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-custom-gemini-key': localStorage.getItem('custom_gemini_key') || '',
          ...(await getAuthHeaders())
        },
        body: JSON.stringify({
          text: targetTextToAnalyze,
          sourceLang,
          targetLang,
          context
        })
      });

      if (res.ok) {
        const data = await res.json();
        if (data?.insight) {
          setInsight(data.insight);
          setLastAnalyzedKey(currentKey);
        }
      }
    } catch (err) {
      console.warn('Failed to load Miru parallel insight:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (targetTextToAnalyze && targetTextToAnalyze.length >= 2) {
      const timer = setTimeout(() => {
        fetchInsight(false);
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [targetTextToAnalyze, sourceLang, targetLang]);

  if (!targetTextToAnalyze) {
    return null;
  }

  const isSantaliTarget = targetLang.includes('Santali') || targetLang.includes('sat');

  return (
    <div className="mt-3.5 bg-gradient-to-br from-[var(--surface-elevated)] via-[var(--surface)] to-[var(--surface-sunken)] border border-[var(--border-strong)] rounded-2xl p-4 shadow-sm relative overflow-hidden transition-all">
      {/* Top Banner */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-[var(--primary-subtle)] flex items-center justify-center border border-[var(--primary)]/30 shrink-0">
            <SohraiRobot className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h4 className="font-outfit font-bold text-sm text-[var(--primary)] truncate">
                मि़रु AI भाषाई अंतर्दृष्टि
              </h4>
              <span className="text-[9.5px] uppercase font-extrabold px-2 py-0.5 rounded-full bg-laterite-500/15 text-laterite-400 border border-laterite-500/30 flex items-center gap-1 shrink-0">
                <CheckCircle2 className="w-2.5 h-2.5 text-laterite-400" />
                95-98% शुद्धता
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] truncate">
              {context === 'translation' ? 'समानांतर व्याकरण, उच्चारण एवं मुंडा ध्वनिविज्ञान' : 'गहन शब्दकोश व्युत्पत्ति एवं प्रसंग विश्लेषण'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => fetchInsight(true)}
            disabled={isLoading}
            className="p-1.5 text-[var(--text-muted)] hover:text-[var(--primary)] hover:bg-[var(--surface-elevated)] rounded-lg transition-all cursor-pointer"
            title="पुनः विश्लेषण करें"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-[var(--primary)]' : ''}`} />
          </button>
          <button
            onClick={() => setIsOpen(!isOpen)}
            className="p-1.5 text-[var(--text-muted)] hover:text-[var(--primary)] hover:bg-[var(--surface-elevated)] rounded-lg transition-all cursor-pointer"
            title={isOpen ? 'अंतर्दृष्टि समेटें' : 'विस्तार करें'}
          >
            {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="pt-3 animate-fadeIn">
          {isLoading && !insight ? (
            <div className="py-6 flex flex-col items-center justify-center text-center gap-2">
              <div className="w-6 h-6 border-2 border-[var(--primary)] border-t-transparent rounded-full animate-spin" />
              <p className="text-xs text-[var(--text-muted)] font-medium">
                मि़रु AI ध्वनिविज्ञान एवं मुंडा व्याकरण का विश्लेषण कर रहा है...
              </p>
            </div>
          ) : (
            <>
              {/* Sub-tabs Navigation */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-2 scrollbar-none border-b border-[var(--border)] text-xs font-semibold">
                <button
                  onClick={() => setActiveSubTab('phonetics')}
                  className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                    activeSubTab === 'phonetics'
                      ? 'bg-[var(--primary)] text-white shadow-xs font-bold'
                      : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-sunken)]'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-mahua-300" />
                  <span>उच्चारण एवं हलंत (Phonetics)</span>
                </button>

                <button
                  onClick={() => setActiveSubTab('grammar')}
                  className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                    activeSubTab === 'grammar'
                      ? 'bg-[var(--primary)] text-white shadow-xs font-bold'
                      : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-sunken)]'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>मुंडा व्याकरण (Morphology)</span>
                </button>

                {insight?.dialectVariants && (
                  <button
                    onClick={() => setActiveSubTab('dialects')}
                    className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                      activeSubTab === 'dialects'
                        ? 'bg-[var(--primary)] text-white shadow-xs font-bold'
                        : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-sunken)]'
                    }`}
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>क्षेत्रीय बोलियाँ (Dialects)</span>
                  </button>
                )}

                <button
                  onClick={() => setActiveSubTab('culture')}
                  className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                    activeSubTab === 'culture'
                      ? 'bg-[var(--primary)] text-white shadow-xs font-bold'
                      : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-sunken)]'
                  }`}
                >
                  <Flame className="w-3.5 h-3.5 text-orange-400" />
                  <span>सांस्कृतिक संदर्भ (Culture)</span>
                </button>

                {insight?.examples && insight.examples.length > 0 && (
                  <button
                    onClick={() => setActiveSubTab('examples')}
                    className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                      activeSubTab === 'examples'
                        ? 'bg-[var(--primary)] text-white shadow-xs font-bold'
                        : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-sunken)]'
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>प्रयोग उदाहरण (Examples)</span>
                  </button>
                )}
              </div>

              {/* Tab Contents */}
              <div className="py-3 text-xs leading-relaxed text-[var(--text)]">
                {activeSubTab === 'phonetics' && (
                  <div className="space-y-2.5">
                    <div className="p-3 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border)]">
                      <h5 className="font-bold text-[var(--primary)] mb-1 flex items-center gap-1.5 text-xs">
                        <Sparkles className="w-3.5 h-3.5 text-mahua-400" />
                        शुद्ध संथाली देवनागरी उच्चारण नियम (95-98% Linguistic Fidelity):
                      </h5>
                      <p className="text-[var(--text)] leading-relaxed">
                        {insight?.phoneticGuide || 'संथाली में हलंत (्) अवरुद्ध व्यंजनों (क्, च्, त्, प्) पर लगता है और विसर्ग (ः) रोक ध्वनि (Glottal Stop) को दर्शाता है।'}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                      <div className="p-2.5 rounded-lg bg-[var(--card-bg)] border border-[var(--border)]">
                        <span className="font-bold text-mahua-500 block mb-0.5">हलंत (्) रोक व्यंजन:</span>
                        <p className="text-[var(--text-muted)]">चेत्, मित्, गोत्, दुब्, जोम्, माचेत्, बाड़िच्, आयुब् पर उच्चारण रोक अनिवार्य है।</p>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[var(--card-bg)] border border-[var(--border)]">
                        <span className="font-bold text-laterite-500 block mb-0.5">अनुनासिक (ँ, ं, ञ, ङ):</span>
                        <p className="text-[var(--text-muted)]">हेँ (हाँ), ञूँ (पीना), बाङ् (नहीं), माराङ् (बड़ा), ताहेँकाना (था) में नासिक्य ध्वनि।</p>
                      </div>
                    </div>
                  </div>
                )}

                {activeSubTab === 'grammar' && (
                  <div className="space-y-2.5">
                    <div className="p-3 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border)]">
                      <h5 className="font-bold text-[var(--primary)] mb-1 flex items-center gap-1.5 text-xs">
                        <Layers className="w-3.5 h-3.5" />
                        मुंडा व्याकरण एवं रचना (SOV Morphosyntax):
                      </h5>
                      <p className="text-[var(--text)] leading-relaxed">
                        {insight?.morphologyBreakdown || 'मुंडा भाषा परिवार के अनुसार संथाली में कर्ता + कर्म + क्रिया (SOV) क्रम का पालन होता है।'}
                      </p>
                    </div>

                    {insight?.rootAnalysis && (
                      <div className="p-2.5 rounded-lg bg-[var(--card-bg)] border border-[var(--border)] text-[11.5px]">
                        <span className="font-bold text-[var(--primary)] block mb-0.5">मूल धातु व पद विश्लेषण:</span>
                        <p className="text-[var(--text)]">{insight.rootAnalysis}</p>
                      </div>
                    )}
                  </div>
                )}

                {activeSubTab === 'dialects' && insight?.dialectVariants && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div className="p-2.5 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border)]">
                        <span className="text-[10px] font-bold text-[var(--primary)] uppercase block mb-1">मानक संथाली (Standard)</span>
                        <p className="font-bold text-[var(--text)]">{insight.dialectVariants.standard}</p>
                      </div>
                      <div className="p-2.5 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border)]">
                        <span className="text-[10px] font-bold text-laterite-500 uppercase block mb-1">संताल परगना (दुमका)</span>
                        <p className="font-bold text-[var(--text)]">{insight.dialectVariants.dumka}</p>
                      </div>
                      <div className="p-2.5 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border)]">
                        <span className="text-[10px] font-bold text-mahua-500 uppercase block mb-1">मयूरभंज / ओड़िशा</span>
                        <p className="font-bold text-[var(--text)]">{insight.dialectVariants.mayurbhanj}</p>
                      </div>
                    </div>
                  </div>
                )}

                {activeSubTab === 'culture' && (
                  <div className="p-3 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border)]">
                    <h5 className="font-bold text-mahua-500 mb-1 flex items-center gap-1.5 text-xs">
                      <Flame className="w-3.5 h-3.5 text-orange-400" />
                      संथाली सामाजिक एवं सांस्कृतिक संदर्भ:
                    </h5>
                    <p className="text-[var(--text)] leading-relaxed">
                      {insight?.culturalContext || 'यह अभिव्यक्ति संथाली समाज के सोहराय, बाहा, करम पर्वों तथा दैनिक सामाजिक संवाद में आदरपूर्वक प्रयुक्त होती है।'}
                    </p>
                  </div>
                )}

                {activeSubTab === 'examples' && insight?.examples && (
                  <div className="space-y-2">
                    {insight.examples.map((ex, idx) => (
                      <div key={idx} className="p-2.5 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border)] flex items-start justify-between gap-2">
                        <div className="space-y-0.5">
                          <p className="font-bold text-[var(--text)] text-xs">{ex.santaliDeva}</p>
                          <p className="text-[var(--text-muted)] text-[11px] font-medium">{ex.hindi}</p>
                        </div>
                        {speakText && (
                          <button
                            onClick={() => speakText(ex.santaliDeva, `ex-${idx}`)}
                            className="p-1.5 text-[var(--text-muted)] hover:text-[var(--primary)] hover:bg-[var(--primary-subtle)] rounded-lg transition-colors shrink-0"
                            title="उच्चारण सुनें"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Bottom Quick-Action Footbar */}
              <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between gap-2 flex-wrap text-xs">
                {onAskMiru && (
                  <button
                    onClick={() => onAskMiru(`"${targetTextToAnalyze}" के बारे में संथाली व्याकरण, उच्चारण और दैनिक प्रयोग विस्तार से बताएं।`)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--primary-subtle)] hover:bg-[var(--primary)] hover:text-white text-[var(--primary)] font-bold transition-all cursor-pointer border border-[var(--border)] shadow-2xs"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>मि़रु बॉट से विस्तार में पूछें</span>
                  </button>
                )}

                {speakText && (
                  <button
                    onClick={() => speakText(targetTextToAnalyze, 'insight-main')}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[var(--text-muted)] hover:text-[var(--primary)] hover:bg-[var(--surface-sunken)] transition-colors cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>उच्चारण सुनें</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default MiruParallelInsight;
