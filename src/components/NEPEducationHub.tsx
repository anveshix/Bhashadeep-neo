import React, { useState } from 'react';
import { 
  School, BookOpen, Sparkles, Copy, FileText, Volume2, 
  Square, Info, RefreshCw, Search, Award, 
  ChevronRight, ExternalLink, Globe, Compass, BookMarked, 
  Check, GraduationCap, ArrowUpRight, Library
} from 'lucide-react';
import Markdown from 'react-markdown';
import { 
  CBSE_CLASSES, 
  NCERT_OFFICIAL_LINKS,
  NCERT_QUICK_RESOURCES,
  PRELOADED_CHAPTERS, 
  TextbookChapter, 
  KeyTerm,
  NCERTQuickResource,
  getAuthenticSearchUrls
} from '../data/cbseTextbooks';
import { searchFullSantaliDatabase } from '../data/santaliGrammarContext';

interface NEPEducationHubProps {
  getAI: () => any;
  speakText: (text: string, id: string, lang?: string) => void;
  speakingId: string | null;
  showToast: (msg: string, type?: 'error' | 'warning' | 'info') => void;
}

const callGeminiWithRetry = async (ai: any, params: any, retries = 3, delay = 2000): Promise<any> => {
  try {
    return await ai.models.generateContent(params);
  } catch (err: any) {
    if (err?.status === 429 && retries > 0) {
      await new Promise(resolve => setTimeout(resolve, delay));
      return callGeminiWithRetry(ai, params, retries - 1, delay * 2);
    }
    throw err;
  }
};

export function NEPEducationHub({ getAI, speakText, speakingId, showToast }: NEPEducationHubProps) {
  // Main Tab State
  const [activeTab, setActiveTab] = useState<'textbooks' | 'ncert_portal' | 'ai_generator' | 'lesson_plans' | 'glossary'>('textbooks');

  // Textbooks Tab State
  const [selectedClassNum, setSelectedClassNum] = useState<number>(6);
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<string>('All');
  const [activeChapter, setActiveChapter] = useState<TextbookChapter | null>(PRELOADED_CHAPTERS[2]); // Class 6 default
  const [userQuizAnswers, setUserQuizAnswers] = useState<Record<string, number>>({});
  const [showQuestionFeedback, setShowQuestionFeedback] = useState<Record<string, boolean>>({});

  // NCERT Portal Tab State
  const [portalClassFilter, setPortalClassFilter] = useState<number>(6);
  const [portalSubjectSearch, setPortalSubjectSearch] = useState<string>('');

  // AI Generator Tab State
  const [genClass, setGenClass] = useState<number>(10);
  const [genSubject, setGenSubject] = useState<string>('Science (विज्ञान)');
  const [genTopic, setGenTopic] = useState<string>('');
  const [pastedTextbookText, setPastedTextbookText] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [aiGeneratedContent, setAiGeneratedContent] = useState<string>('');
  const [copiedAiContent, setCopiedAiContent] = useState<boolean>(false);

  // Lesson Plan Studio State
  const [lpTopic, setLpTopic] = useState<string>('Photosynthesis in Local Plants');
  const [lpClass, setLpClass] = useState<number>(6);
  const [lpResult, setLpResult] = useState<string>('');
  const [isGeneratingLp, setIsGeneratingLp] = useState<boolean>(false);

  // Glossary Search State
  const [glossarySearch, setGlossarySearch] = useState<string>('');

  // Update available subjects when class changes
  const currentClassInfo = CBSE_CLASSES.find(c => c.number === selectedClassNum) || CBSE_CLASSES[5];

  // Filter preloaded chapters
  const filteredChapters = PRELOADED_CHAPTERS.filter(ch => {
    const matchesClass = ch.classNumber === selectedClassNum;
    const matchesSub = selectedSubjectFilter === 'All' || ch.subject.includes(selectedSubjectFilter);
    return matchesClass && matchesSub;
  });

  // NCERT Quick Resources for selected class in portal tab
  const filteredNcertResources = NCERT_QUICK_RESOURCES.filter(res => {
    const matchesClass = portalClassFilter === 0 || res.classNumber === portalClassFilter;
    const matchesSearch = !portalSubjectSearch || 
      res.subject.toLowerCase().includes(portalSubjectSearch.toLowerCase()) ||
      res.bookTitleHindi.toLowerCase().includes(portalSubjectSearch.toLowerCase()) ||
      res.bookTitleEnglish.toLowerCase().includes(portalSubjectSearch.toLowerCase()) ||
      res.description.toLowerCase().includes(portalSubjectSearch.toLowerCase());
    return matchesClass && matchesSearch;
  });

  // Collect all glossary terms from preloaded chapters
  const allGlossaryTerms: KeyTerm[] = [];
  PRELOADED_CHAPTERS.forEach(ch => {
    ch.keyTerms.forEach(term => {
      if (!allGlossaryTerms.some(t => t.english.toLowerCase() === term.english.toLowerCase())) {
        allGlossaryTerms.push(term);
      }
    });
  });

  const filteredGlossary = allGlossaryTerms.filter(term => 
    term.english.toLowerCase().includes(glossarySearch.toLowerCase()) ||
    term.hindi.toLowerCase().includes(glossarySearch.toLowerCase()) ||
    term.santaliDeva.toLowerCase().includes(glossarySearch.toLowerCase())
  );

  const handleGenerateAiChapter = async () => {
    if (!genTopic.trim() && !pastedTextbookText.trim()) {
      showToast('Please enter a topic name or paste textbook paragraph', 'warning');
      return;
    }

    setIsGenerating(true);
    setAiGeneratedContent('');

    try {
      const ai = getAI();
      const topicText = genTopic || pastedTextbookText;
      const dbSearch = searchFullSantaliDatabase(topicText);
      const prompt = `You are a visionary CBSE/NCERT Aligned Bilingual Textbook Author specialized in NEP 2020 Mother Tongue Education for Santali tribal students.
Class Level: Class ${genClass}
Subject: ${genSubject}
Topic/Content: "${topicText}"

SANTALI GROUND TRUTH DATASET CONTEXT:
${dbSearch.groundTruthContext}

Generate a complete, structured NCERT Textbook Chapter Lesson translated into Santali (Devanagari script) with Hindi and English explanations.

Include the following sections in Markdown:
1. 📖 **Chapter Header (अध्याय शीर्षक)**: English, Hindi, and Santali (Devanagari) titles with official NCERT / CBSE curriculum alignment.
2. 💡 **Summary & Concept (पाठ सारांश)**: Simple bilingual overview connecting the concept to village/tribal environment.
3. 📝 **Detailed Chapter Breakdown (अध्याय विस्तृत विवरण)**:
   - 2-3 sections explaining core NCERT concepts with paragraph-by-paragraph Santali Devanagari translation.
   - Include a "🌿 Tribal & Village Analogy (स्थानीय जीवन उदाहरण)" for every section to make it easy for rural kids.
4. 🔑 **Key Vocabulary Table (शब्दार्थ सारणी)**: 5 core technical terms with columns for English, Hindi, Santali (Devanagari), and Romanized pronunciation.
5. ✍️ **Self-Assessment Quiz (अभ्यास प्रश्न)**: 3 Multiple choice questions in Santali Devanagari with options and answer keys in Hindi.

STRICT RULE: Santali MUST ALWAYS be written strictly in Devanagari script. DO NOT output Ol Chiki, Bengali, or Odia scripts under any circumstances.`;

      const response = await callGeminiWithRetry(ai, {
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: { thinkingConfig: { thinkingLevel: 'LOW' } }
      });

      setAiGeneratedContent(response.text || 'Content generation failed.');
      showToast('NCERT Santali Chapter Generated!', 'info');
    } catch (err) {
      console.error(err);
      showToast('AI Generation failed. Please try again.', 'error');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateLessonPlan = async () => {
    if (!lpTopic.trim()) {
      showToast('Please enter a lesson topic', 'warning');
      return;
    }

    setIsGeneratingLp(true);
    setLpResult('');

    try {
      const ai = getAI();
      const prompt = `You are an expert NEP 2020 Teacher Educator crafting an exemplar Bilingual Classroom Lesson Plan for rural tribal schools in Jharkhand/Odisha/West Bengal.
Class: Class ${lpClass}
Topic: "${lpTopic}"

Generate a complete, practical NEP 2020 Lesson Plan in Markdown:
- 🎯 **Learning Outcomes (अधिगम प्रतिफल)**: What students will master (Bilingual).
- 🎨 **Warm-up Story / Tribal Folk Context (कक्षा प्रवेश - लोककथा/संदर्भ)**: An engaging 2-minute story in Santali Devanagari & Hindi to start the class.
- 🏫 **Interactive Teaching Activity (गतिविधि आधारित शिक्षण)**: Hands-on classroom exercise using local materials (leaves, soil, seeds, stones).
- 🗣️ **Mother Tongue Bridge Words (मातृभाषा सेतु शब्द)**: 5 crucial terms translated to Santali.
- 📊 **Continuous Assessment (सतत मूल्यांकन)**: 3 quick verbal questions for teachers to gauge understanding.

STRICT RULE: Santali text in Devanagari script.`;

      const response = await callGeminiWithRetry(ai, {
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: { thinkingConfig: { thinkingLevel: 'LOW' } }
      });

      setLpResult(response.text || 'Lesson plan generation failed.');
      showToast('NEP Lesson Plan Generated!', 'info');
    } catch (err) {
      console.error(err);
      showToast('Failed to generate lesson plan.', 'error');
    } finally {
      setIsGeneratingLp(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedAiContent(true);
    showToast('Copied to clipboard', 'info');
    setTimeout(() => setCopiedAiContent(false), 2000);
  };

  const handleAnswerQuestion = (qId: string, optionIdx: number) => {
    setUserQuizAnswers(prev => ({ ...prev, [qId]: optionIdx }));
    setShowQuestionFeedback(prev => ({ ...prev, [qId]: true }));
  };

  return (
    <div id="nep-education-hub-panel" className="w-full h-full flex flex-col bg-slate-950/80 rounded-3xl overflow-hidden border border-cyan-500/20 shadow-2xl backdrop-blur-xl">
      
      {/* TOP HEADER */}
      <div className="p-4 sm:px-6 bg-slate-900/90 border-b border-cyan-500/20 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-2xl bg-gradient-to-tr from-cyan-500 to-blue-600 text-slate-950 shadow-lg shadow-cyan-500/20 border border-cyan-300/40">
            <School className="w-6 h-6 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
                NEP शिक्षा सेतु <span className="text-cyan-400 text-sm font-normal">(NCERT & CBSE Class VI–XII Portal)</span>
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-cyan-400" />
                NEP 2020 Aligned
              </span>
            </div>
            <p className="text-xs text-slate-400 hidden sm:block">
              Curated Class 6–12 textbooks with official NCERT / CBSE portal integration, Santali translation & Sarvam AI voice audio
            </p>
          </div>
        </div>

        {/* Script Toggle & Quick Portals */}
        <div className="flex items-center gap-2 ml-auto">
          <a
            href={NCERT_OFFICIAL_LINKS.textbooksPortal}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-950/80 border border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/20 hover:text-cyan-200 transition-all flex items-center gap-1.5 shadow-sm"
            title="Open official NCERT Textbooks e-Portal"
          >
            <Globe className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden md:inline">NCERT Portal</span>
            <ExternalLink className="w-3 h-3 text-slate-400" />
          </a>

          <a
            href={NCERT_OFFICIAL_LINKS.cbseCurriculum}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-950/80 border border-cyan-500/30 text-amber-300 hover:bg-amber-500/20 hover:text-amber-200 transition-all flex items-center gap-1.5 shadow-sm"
            title="Open official CBSE Academic Curriculum 2024-26"
          >
            <Compass className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden md:inline">CBSE Syllabus</span>
            <ExternalLink className="w-3 h-3 text-slate-400" />
          </a>
        </div>
      </div>

      {/* SUB-NAV TABS */}
      <div className="px-4 py-2 bg-slate-900/60 border-b border-cyan-500/15 flex items-center gap-2 overflow-x-auto custom-scrollbar shrink-0">
        <button
          onClick={() => setActiveTab('textbooks')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 ${
            activeTab === 'textbooks'
              ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.3)]'
              : 'text-slate-400 hover:bg-slate-900 hover:text-cyan-300'
          }`}
        >
          <BookOpen className="w-4 h-4 text-cyan-400" />
          <span>NCERT Class 1–12 Reader (पाठ्यपुस्तकें)</span>
        </button>

        <button
          onClick={() => setActiveTab('ncert_portal')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 ${
            activeTab === 'ncert_portal'
              ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.3)]'
              : 'text-slate-400 hover:bg-slate-900 hover:text-cyan-300'
          }`}
        >
          <Library className="w-4 h-4 text-cyan-400" />
          <span>NCERT & CBSE Direct Links (आधिकारिक लिंक)</span>
        </button>

        <button
          onClick={() => setActiveTab('ai_generator')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 ${
            activeTab === 'ai_generator'
              ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.3)]'
              : 'text-slate-400 hover:bg-slate-900 hover:text-cyan-300'
          }`}
        >
          <Sparkles className="w-4 h-4 text-cyan-400" />
          <span>AI Custom Textbook Builder (कस्टम अध्याय)</span>
        </button>

        <button
          onClick={() => setActiveTab('lesson_plans')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 ${
            activeTab === 'lesson_plans'
              ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.3)]'
              : 'text-slate-400 hover:bg-slate-900 hover:text-cyan-300'
          }`}
        >
          <GraduationCap className="w-4 h-4 text-cyan-400" />
          <span>NEP Teacher Lesson Studio (पाठ योजना)</span>
        </button>

        <button
          onClick={() => setActiveTab('glossary')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 ${
            activeTab === 'glossary'
              ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.3)]'
              : 'text-slate-400 hover:bg-slate-900 hover:text-cyan-300'
          }`}
        >
          <BookMarked className="w-4 h-4 text-cyan-400" />
          <span>Academic Glossary (शब्दावली)</span>
        </button>
      </div>

      {/* TAB CONTENT AREA */}
      <div className="flex-1 overflow-hidden p-4 sm:p-6">
        
        {/* ==================== TAB 1: CBSE & NCERT CLASS 1-12 TEXTBOOK READER ==================== */}
        {activeTab === 'textbooks' && (
          <div className="h-full grid grid-cols-1 lg:grid-cols-12 gap-4 overflow-hidden">
            
            {/* LEFT COLUMN: CLASS & CHAPTER SELECTOR (4 COLS) */}
            <div className="lg:col-span-4 bg-slate-900/70 border border-cyan-500/20 rounded-3xl p-4 flex flex-col gap-4 overflow-hidden backdrop-blur-md">
              
              {/* Class Filter Grid */}
              <div>
                <label className="text-[10px] uppercase font-bold text-cyan-400 tracking-wider mb-2 block flex items-center justify-between">
                  <span>Select Class (कक्षा चुनें)</span>
                  <span className="text-slate-400 font-normal">{currentClassInfo.stage}</span>
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {CBSE_CLASSES.map(cls => (
                    <button
                      key={cls.number}
                      onClick={() => {
                        setSelectedClassNum(cls.number);
                        const match = PRELOADED_CHAPTERS.find(ch => ch.classNumber === cls.number);
                        setActiveChapter(match || null);
                      }}
                      className={`py-2 px-1 text-center rounded-xl text-xs font-bold transition-all border ${
                        selectedClassNum === cls.number
                          ? 'bg-cyan-500 text-slate-950 border-cyan-300 shadow-md shadow-cyan-500/30 scale-105'
                          : 'bg-slate-950/60 text-slate-300 border-cyan-500/10 hover:border-cyan-500/30'
                      }`}
                    >
                      Class {cls.number}
                    </button>
                  ))}
                </div>
              </div>

              {/* Class Description Banner & Official Link */}
              <div className="p-3 rounded-2xl bg-slate-950/80 border border-cyan-500/20 text-xs text-cyan-200/80 flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <Info className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span className="line-clamp-2">{currentClassInfo.description}</span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-cyan-500/10 text-[11px]">
                  <a
                    href={NCERT_OFFICIAL_LINKS.textbooksPortal}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-cyan-400 hover:text-cyan-300 flex items-center gap-1 font-semibold"
                  >
                    <span>NCERT Class {selectedClassNum} Online</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </a>
                  <a
                    href={currentClassInfo.cbseCurriculumUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-amber-400 hover:text-amber-300 flex items-center gap-1 font-semibold"
                  >
                    <span>CBSE Syllabus</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </a>
                </div>
              </div>

              {/* Chapter List for selected class */}
              <div className="flex-1 flex flex-col overflow-hidden border-t border-cyan-500/15 pt-3">
                <label className="text-[10px] uppercase font-bold text-cyan-400 tracking-wider mb-2 block">
                  Class {selectedClassNum} Chapters (अध्याय सूची)
                </label>

                <div className="flex-1 overflow-y-auto custom-scrollbar space-y-2 pr-1">
                  {filteredChapters.length > 0 ? (
                    filteredChapters.map(ch => (
                      <button
                        key={ch.id}
                        onClick={() => setActiveChapter(ch)}
                        className={`w-full p-3 rounded-2xl text-left border transition-all flex flex-col gap-1 ${
                          activeChapter?.id === ch.id
                            ? 'bg-gradient-to-r from-cyan-950/80 to-slate-900 border-cyan-400 shadow-lg shadow-cyan-500/10'
                            : 'bg-slate-950/50 border-cyan-500/10 hover:border-cyan-500/30 text-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded-full border border-cyan-500/20">
                            Ch {ch.chapterNumber} • {ch.subject}
                          </span>
                          <ChevronRight className={`w-4 h-4 ${activeChapter?.id === ch.id ? 'text-cyan-400' : 'text-slate-600'}`} />
                        </div>
                        <h4 className="font-bold text-xs text-white line-clamp-1 mt-1">
                          {ch.titleHindi}
                        </h4>
                        <p className="text-[11px] text-amber-300 font-hindi line-clamp-1">
                        </p>
                      </button>
                    ))
                  ) : (
                    <div className="p-6 text-center text-slate-500 text-xs bg-slate-950/40 rounded-2xl border border-cyan-500/10 space-y-3">
                      <p className="font-medium text-slate-400">Class {selectedClassNum} verified NCERT modules available via AI engine or official portal.</p>
                      <div className="flex flex-col gap-2">
                        <button
                          onClick={() => {
                            setActiveTab('ai_generator');
                            setGenClass(selectedClassNum);
                          }}
                          className="px-3 py-1.5 bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 rounded-xl text-xs hover:bg-cyan-500/30 transition-all font-semibold"
                        >
                          Generate Class {selectedClassNum} Chapter with AI →
                        </button>
                        <button
                          onClick={() => {
                            setActiveTab('ncert_portal');
                            setPortalClassFilter(selectedClassNum);
                          }}
                          className="px-3 py-1.5 bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-xl text-xs hover:bg-amber-500/30 transition-all font-semibold"
                        >
                          Open NCERT & CBSE Links Directory →
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

            </div>

            {/* RIGHT COLUMN: CHAPTER INTERACTIVE READER (8 COLS) */}
            <div className="lg:col-span-8 bg-slate-900/70 border border-cyan-500/20 rounded-3xl p-5 flex flex-col overflow-hidden backdrop-blur-md">
              {activeChapter ? (
                <div className="flex-1 flex flex-col overflow-y-auto custom-scrollbar space-y-6 pr-2">
                  
                  {/* Chapter Header Banner */}
                  <div className="p-5 rounded-2xl bg-gradient-to-br from-slate-950 via-slate-900 to-cyan-950/60 border border-cyan-500/30 shadow-xl relative overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <span className="px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-cyan-500 text-slate-950">
                          Class {activeChapter.classNumber} • {activeChapter.subject}
                        </span>
                        <span className="text-xs text-slate-400 font-mono">Chapter {activeChapter.chapterNumber}</span>
                      </div>

                      {/* External Official Link Badges */}
                      <div className="flex items-center gap-2">
                        {activeChapter.ncertUrl && (
                          <a
                            href={activeChapter.ncertUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/20 transition-all flex items-center gap-1"
                            title="Open Official NCERT Textbook Online"
                          >
                            <span>NCERT Online</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        {activeChapter.cbseSyllabusUrl && (
                          <a
                            href={activeChapter.cbseSyllabusUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-amber-500/10 border border-amber-500/30 text-amber-300 hover:bg-amber-500/20 transition-all flex items-center gap-1"
                            title="View Official CBSE Syllabus"
                          >
                            <span>CBSE Syllabus</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>

                    <h1 className="text-lg sm:text-2xl font-black text-white mb-1">
                      {activeChapter.titleHindi}
                    </h1>
                    <h2 className="text-base sm:text-xl font-bold text-amber-300 font-hindi mb-2">
                    </h2>
                    <p className="text-xs text-cyan-200/70 italic font-mono mb-4">
                      {activeChapter.titleEnglish} {activeChapter.officialSource ? `• ${activeChapter.officialSource}` : ''}
                    </p>

                    {/* Audio Summary Bar */}
                    <div className="pt-3 border-t border-cyan-500/20 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-slate-300 max-w-xl line-clamp-2">
                        {activeChapter.summarySantaliDeva}
                      </p>
                      <button
                        onClick={() => speakText(
                          activeChapter.summarySantaliDeva, 
                          `ch-summary-${activeChapter.id}`,
                          'hi-IN'
                        )}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 transition-all ${
                          speakingId === `ch-summary-${activeChapter.id}`
                            ? 'bg-rose-500 text-white animate-pulse'
                            : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 hover:bg-cyan-500/30'
                        }`}
                      >
                        {speakingId === `ch-summary-${activeChapter.id}` ? <Square className="w-3.5 h-3.5 fill-current" /> : <Volume2 className="w-3.5 h-3.5" />}
                        <span>{speakingId === `ch-summary-${activeChapter.id}` ? 'Stop Audio' : 'Listen Summary'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Chapter Sections */}
                  <div className="space-y-5">
                    <h3 className="text-xs uppercase font-black text-cyan-400 tracking-wider flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-cyan-300" />
                      Textbook Content Sections (अध्याय खंड)
                    </h3>

                    {activeChapter.sections.map((sec) => (
                      <div key={sec.id} className="p-4 rounded-2xl bg-slate-950/80 border border-cyan-500/20 space-y-3 relative">
                        
                        {/* Section Title */}
                        <div className="flex items-center justify-between pb-2 border-b border-cyan-500/10">
                          <h4 className="font-bold text-sm text-cyan-200 flex items-center gap-2">
                            <span>{sec.headingSantaliDeva}</span>
                          </h4>
                          <button
                            onClick={() => speakText(
                              sec.contentSantaliDeva,
                              `sec-audio-${sec.id}`,
                              'hi-IN'
                            )}
                            className="p-1.5 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 transition-colors"
                            title="Listen Section"
                          >
                            {speakingId === `sec-audio-${sec.id}` ? <Square className="w-3.5 h-3.5 text-rose-400 fill-current" /> : <Volume2 className="w-3.5 h-3.5" />}
                          </button>
                        </div>

                        {/* Hindi Text */}
                        <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800">
                          <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Hindi (हिंदी पाठ्यपुस्तक)</span>
                          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">{sec.contentHindi}</p>
                        </div>

                        {/* Santali Text */}
                        <div className="p-3 rounded-xl bg-cyan-950/40 border border-cyan-500/20">
                          <span className="text-[10px] font-bold uppercase text-cyan-400 block mb-1">
                            Santali (संथाली देवनागरी)
                          </span>
                          <p 
                            onClick={() => speakText(
                              sec.contentSantaliDeva,
                              `sec-audio-${sec.id}`,
                              'hi-IN'
                            )}
                            title="Click to pronounce with Sarvam AI (bulbul:v3 / Ritu voice)"
                            className="text-sm sm:text-base font-bold text-amber-200 leading-relaxed font-hindi cursor-pointer hover:text-amber-100 transition-colors"
                          >
                            {sec.contentSantaliDeva}
                          </p>
                        </div>

                        {/* Village Analogy Box */}
                        {sec.villageAnalogy && (
                          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs flex items-start gap-2">
                            <Sparkles className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                            <div>
                              <strong className="font-bold block text-amber-200">ग्राम्य संदर्भ (Village Analogy):</strong>
                              <span>{sec.villageAnalogy}</span>
                            </div>
                          </div>
                        )}

                      </div>
                    ))}
                  </div>

                  {/* Key Academic Glossary Table */}
                  {activeChapter.keyTerms && activeChapter.keyTerms.length > 0 && (
                    <div className="p-4 rounded-2xl bg-slate-950/80 border border-cyan-500/20 space-y-3">
                      <h3 className="text-xs uppercase font-black text-cyan-400 tracking-wider flex items-center gap-2">
                        <BookMarked className="w-4 h-4 text-cyan-300" />
                        Key Glossary Terms (अध्याय शब्दावली)
                      </h3>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="border-b border-cyan-500/20 text-slate-400 text-[10px] uppercase">
                              <th className="p-2">English</th>
                              <th className="p-2">Hindi</th>
                              <th className="p-2">Santali (Devanagari)</th>
                              <th className="p-2">Pronunciation</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-cyan-500/10 text-slate-200">
                            {activeChapter.keyTerms.map((kt, i) => (
                              <tr key={i} className="hover:bg-cyan-900/10">
                                <td className="p-2 font-mono font-bold text-cyan-300">{kt.english}</td>
                                <td className="p-2">{kt.hindi}</td>
                                <td className="p-2 font-bold text-amber-300">
                                  <button
                                    type="button"
                                    onClick={() => speakText(kt.santaliDeva, `kt-table-${i}`, 'hi-IN')}
                                    className="flex items-center gap-1.5 hover:text-amber-100 transition-colors text-left font-hindi"
                                    title="Click to pronounce with Sarvam AI"
                                  >
                                    <span>{kt.santaliDeva}</span>
                                    <Volume2 className={`w-3.5 h-3.5 text-cyan-400 ${speakingId === `kt-table-${i}` ? 'animate-pulse text-amber-400' : ''}`} />
                                  </button>
                                </td>
                                <td className="p-2 text-slate-400 italic">{kt.romanized}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Practice Questions & Self Assessment */}
                  {activeChapter.practiceQuestions && activeChapter.practiceQuestions.length > 0 && (
                    <div className="p-4 rounded-2xl bg-slate-950/80 border border-cyan-500/20 space-y-3">
                      <h3 className="text-xs uppercase font-black text-cyan-400 tracking-wider flex items-center gap-2">
                        <Award className="w-4 h-4 text-cyan-300" />
                        Self-Assessment Practice (अभ्यास प्रश्न)
                      </h3>

                      {activeChapter.practiceQuestions.map((q, idx) => {
                        const selectedAns = userQuizAnswers[q.id];
                        const showFeedback = showQuestionFeedback[q.id];

                        return (
                          <div key={q.id} className="p-4 rounded-xl bg-slate-900/60 border border-cyan-500/15 space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <div 
                                onClick={() => speakText(q.questionSantali, `q-audio-${q.id}`, 'hi-IN')}
                                title="Click question to pronounce with Sarvam AI"
                                className="text-sm font-bold text-cyan-100 cursor-pointer hover:text-cyan-300 transition-colors flex-1"
                              >
                                Q{idx + 1}. {q.questionSantali}
                              </div>
                              <button
                                type="button"
                                onClick={() => speakText(q.questionSantali, `q-audio-${q.id}`, 'hi-IN')}
                                className="p-1.5 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 transition-colors shrink-0"
                                title="Listen to question"
                              >
                                {speakingId === `q-audio-${q.id}` ? <Square className="w-3.5 h-3.5 text-rose-400 fill-current" /> : <Volume2 className="w-3.5 h-3.5 text-cyan-400" />}
                              </button>
                            </div>
                            <p className="text-xs text-slate-400 font-hindi">
                              ({q.questionHindi})
                            </p>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                              {q.options.map((opt, oIdx) => {
                                const isSelected = selectedAns === oIdx;
                                const isCorrect = oIdx === q.answerIndex;
                                let btnClass = "bg-slate-950/80 border-cyan-500/20 text-slate-300 hover:border-cyan-400";
                                
                                if (showFeedback) {
                                  if (isCorrect) {
                                    btnClass = "bg-emerald-500/20 border-emerald-400 text-emerald-200 font-bold";
                                  } else if (isSelected && !isCorrect) {
                                    btnClass = "bg-rose-500/20 border-rose-400 text-rose-200 font-bold";
                                  }
                                }

                                return (
                                  <button
                                    key={oIdx}
                                    onClick={() => handleAnswerQuestion(q.id, oIdx)}
                                    className={`p-3 rounded-xl border text-xs text-left transition-all ${btnClass}`}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>

                            {showFeedback && (
                              <div className="p-3 rounded-xl bg-cyan-950/60 border border-cyan-500/30 text-xs text-cyan-200">
                                <strong>व्याख्या (Explanation):</strong> {q.explanation}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                </div>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-center p-8 text-slate-500">
                  <BookOpen className="w-16 h-16 mb-4 text-cyan-500/20" />
                  <p className="text-sm">Select a Class and Chapter from the left panel to begin reading.</p>
                </div>
              )}
            </div>

          </div>
        )}

        {/* ==================== TAB 2: NCERT & CBSE OFFICIAL DIRECTORY & DIRECT LINKS ==================== */}
        {activeTab === 'ncert_portal' && (
          <div className="h-full flex flex-col bg-slate-900/70 border border-cyan-500/20 rounded-3xl p-5 overflow-hidden backdrop-blur-md">
            
            {/* Header with Search & Class Filter */}
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-cyan-500/15 shrink-0">
              <div>
                <h3 className="font-bold text-base text-white flex items-center gap-2">
                  <Library className="w-5 h-5 text-cyan-400" />
                  NCERT Official Textbooks & CBSE Curriculum Portal
                </h3>
                <p className="text-xs text-slate-400">
                  Direct official links to NCERT digital textbooks (Class VI to XII) & CBSE Curriculum without heavy web app loading
                </p>
              </div>

              {/* Class Filter Selector */}
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={portalClassFilter}
                  onChange={(e) => setPortalClassFilter(Number(e.target.value))}
                  className="px-3 py-2 bg-slate-950 border border-cyan-500/30 rounded-xl text-xs text-cyan-200 outline-none focus:border-cyan-400"
                >
                  <option value={0}>All Classes (कक्षा 6-12)</option>
                  {CBSE_CLASSES.slice(5).map(c => (
                    <option key={c.number} value={c.number}>Class {c.number}</option>
                  ))}
                </select>

                <div className="relative w-full sm:w-64">
                  <input
                    type="text"
                    value={portalSubjectSearch}
                    onChange={(e) => setPortalSubjectSearch(e.target.value)}
                    placeholder="Search subject or book..."
                    className="w-full pl-9 pr-4 py-2 bg-slate-950 border border-cyan-500/30 rounded-xl text-xs text-white outline-none focus:border-cyan-400"
                  />
                  <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>
            </div>

            {/* Quick Portals Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 my-4 shrink-0">
              <a
                href={NCERT_OFFICIAL_LINKS.textbooksPortal}
                target="_blank"
                rel="noopener noreferrer"
                className="p-3.5 rounded-2xl bg-gradient-to-br from-cyan-950/80 to-slate-900 border border-cyan-500/30 hover:border-cyan-400 transition-all flex items-center justify-between group shadow-lg"
              >
                <div>
                  <h4 className="font-bold text-xs text-cyan-200 group-hover:text-cyan-100 flex items-center gap-1.5">
                    <Globe className="w-4 h-4 text-cyan-400" />
                    NCERT E-Textbooks
                  </h4>
                  <p className="text-[11px] text-slate-400">ncert.nic.in/textbook.php</p>
                </div>
                <ArrowUpRight className="w-4 h-4 text-cyan-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </a>

              <a
                href={NCERT_OFFICIAL_LINKS.cbseCurriculum2027}
                target="_blank"
                rel="noopener noreferrer"
                className="p-3.5 rounded-2xl bg-gradient-to-br from-amber-950/80 to-slate-900 border border-amber-500/30 hover:border-amber-400 transition-all flex items-center justify-between group shadow-lg"
              >
                <div>
                  <h4 className="font-bold text-xs text-amber-200 group-hover:text-amber-100 flex items-center gap-1.5">
                    <Compass className="w-4 h-4 text-amber-400" />
                    CBSE 2027 Curriculum
                  </h4>
                  <p className="text-[11px] text-slate-400">cbseacademic.nic.in/curriculum_2027</p>
                </div>
                <ArrowUpRight className="w-4 h-4 text-amber-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </a>

              <a
                href={NCERT_OFFICIAL_LINKS.diksha}
                target="_blank"
                rel="noopener noreferrer"
                className="p-3.5 rounded-2xl bg-gradient-to-br from-blue-950/80 to-slate-900 border border-blue-500/30 hover:border-blue-400 transition-all flex items-center justify-between group shadow-lg"
              >
                <div>
                  <h4 className="font-bold text-xs text-blue-200 group-hover:text-blue-100 flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4 text-blue-400" />
                    DIKSHA Portal
                  </h4>
                  <p className="text-[11px] text-slate-400">diksha.gov.in</p>
                </div>
                <ArrowUpRight className="w-4 h-4 text-blue-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </a>

              <a
                href={NCERT_OFFICIAL_LINKS.epathshala}
                target="_blank"
                rel="noopener noreferrer"
                className="p-3.5 rounded-2xl bg-gradient-to-br from-emerald-950/80 to-slate-900 border border-emerald-500/30 hover:border-emerald-400 transition-all flex items-center justify-between group shadow-lg"
              >
                <div>
                  <h4 className="font-bold text-xs text-emerald-200 group-hover:text-emerald-100 flex items-center gap-1.5">
                    <School className="w-4 h-4 text-emerald-400" />
                    ePathshala Portal
                  </h4>
                  <p className="text-[11px] text-slate-400">epathshala.nic.in</p>
                </div>
                <ArrowUpRight className="w-4 h-4 text-emerald-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </a>
            </div>

            {/* Authentic Search Tool Strip */}
            {portalSubjectSearch.trim() && (
              <div className="mb-4 p-3 rounded-2xl bg-slate-950/90 border border-cyan-500/30 flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2">
                  <Search className="w-4 h-4 text-cyan-400" />
                  <span className="text-xs text-cyan-200 font-semibold">
                    Search Authentic Content for: <strong className="text-white font-bold">"{portalSubjectSearch}"</strong>
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={getAuthenticSearchUrls(portalSubjectSearch).googleNcertSearch}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 hover:bg-cyan-500/30 transition-all flex items-center gap-1"
                  >
                    <span>Search ncert.nic.in</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href={getAuthenticSearchUrls(portalSubjectSearch).googleCbse2027Search}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30 transition-all flex items-center gap-1"
                  >
                    <span>Search CBSE 2027</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href={getAuthenticSearchUrls(portalSubjectSearch).googleAllAcademicSearch}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-slate-800 text-slate-200 border border-slate-700 hover:bg-slate-700 transition-all flex items-center gap-1"
                  >
                    <span>Search All Portals</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            )}

            {/* List of NCERT Class 6-12 Books & Verified Direct Links */}
            <div className="flex-1 overflow-y-auto custom-scrollbar pr-1">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredNcertResources.map((res, idx) => (
                  <div key={idx} className="p-4 rounded-2xl bg-slate-950/80 border border-cyan-500/20 hover:border-cyan-400/40 transition-all flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                          Class {res.classNumber} • {res.subject}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500">Code: {res.ncertCode}</span>
                      </div>

                      <h4 className="font-bold text-sm text-white mt-1">
                        {res.bookTitleHindi}
                      </h4>
                      <p className="text-xs text-cyan-200/80 italic mb-2">
                        {res.bookTitleEnglish} ({res.chapterCount} Chapters)
                      </p>
                      <p className="text-xs text-slate-400 line-clamp-2">
                        {res.description}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-cyan-500/10 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={res.ncertUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-cyan-500/20 text-cyan-200 border border-cyan-500/40 hover:bg-cyan-500/30 transition-all flex items-center gap-1"
                        >
                          <span>Open NCERT Book</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        <a
                          href={res.cbseSyllabusUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-900 border border-slate-700 text-slate-300 hover:text-white transition-all flex items-center gap-1"
                        >
                          <span>CBSE Syllabus</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        <a
                          href={getAuthenticSearchUrls(`${res.bookTitleHindi} Class ${res.classNumber}`).googleNcertSearch}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-950 border border-cyan-500/20 text-cyan-400 hover:bg-cyan-950/50 transition-all flex items-center gap-1"
                          title="Search this book on ncert.nic.in"
                        >
                          <Search className="w-3 h-3 text-cyan-400" />
                          <span>Search Official</span>
                        </a>
                      </div>

                      <button
                        onClick={() => {
                          setActiveTab('ai_generator');
                          setGenClass(res.classNumber);
                          setGenSubject(res.subject);
                          setGenTopic(res.bookTitleHindi);
                        }}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 hover:bg-amber-500/30 transition-all flex items-center gap-1"
                      >
                        <Sparkles className="w-3 h-3 text-amber-400" />
                        <span>Translate in App</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>
        )}

        {/* ==================== TAB 3: AI CUSTOM TEXTBOOK BUILDER ==================== */}
        {activeTab === 'ai_generator' && (
          <div className="h-full grid grid-cols-1 lg:grid-cols-12 gap-4 overflow-hidden">
            
            {/* Left Controls (5 Cols) */}
            <div className="lg:col-span-5 bg-slate-900/70 border border-cyan-500/20 rounded-3xl p-5 flex flex-col gap-4 overflow-y-auto custom-scrollbar backdrop-blur-md">
              <div className="flex items-center gap-2 border-b border-cyan-500/15 pb-3">
                <Sparkles className="w-5 h-5 text-cyan-400" />
                <h3 className="font-bold text-sm text-white">Generate Any NCERT Class 1–12 Topic</h3>
              </div>

              <div>
                <label className="text-[10px] uppercase font-bold text-cyan-400 tracking-wider mb-1 block">Class Level</label>
                <select
                  value={genClass}
                  onChange={(e) => setGenClass(Number(e.target.value))}
                  className="w-full p-3 bg-slate-950 border border-cyan-500/30 rounded-xl text-xs text-white outline-none focus:border-cyan-400"
                >
                  {CBSE_CLASSES.map(c => (
                    <option key={c.number} value={c.number}>Class {c.number} ({c.stage})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[10px] uppercase font-bold text-cyan-400 tracking-wider mb-1 block">Subject Name</label>
                <input
                  type="text"
                  value={genSubject}
                  onChange={(e) => setGenSubject(e.target.value)}
                  placeholder="e.g. Science, Math, Social Science, Physics, Chemistry, Biology"
                  className="w-full p-3 bg-slate-950 border border-cyan-500/30 rounded-xl text-xs text-white outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="text-[10px] uppercase font-bold text-cyan-400 tracking-wider mb-1 block">Topic Name (or Chapter Title)</label>
                <input
                  type="text"
                  value={genTopic}
                  onChange={(e) => setGenTopic(e.target.value)}
                  placeholder="e.g. Water Cycle, Solar System, Integers, Cell Division, Photosynthesis"
                  className="w-full p-3 bg-slate-950 border border-cyan-500/30 rounded-xl text-xs text-white outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="text-[10px] uppercase font-bold text-cyan-400 tracking-wider mb-1 block">Or Paste NCERT Textbook Paragraph to Translate</label>
                <textarea
                  value={pastedTextbookText}
                  onChange={(e) => setPastedTextbookText(e.target.value)}
                  placeholder="Paste any NCERT/CBSE textbook paragraph in Hindi or English here..."
                  className="w-full p-3 bg-slate-950 border border-cyan-500/30 rounded-xl text-xs text-white outline-none focus:border-cyan-400 h-24 resize-none"
                />
              </div>

              <button
                onClick={handleGenerateAiChapter}
                disabled={isGenerating}
                className="w-full py-3.5 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-black rounded-xl text-xs uppercase tracking-wider shadow-lg shadow-cyan-500/20 flex items-center justify-center gap-2 transition-all disabled:opacity-40"
              >
                {isGenerating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>{isGenerating ? 'Authoring Santali Lesson...' : 'Build Santali Chapter'}</span>
              </button>
            </div>

            {/* Right Result Output (7 Cols) */}
            <div className="lg:col-span-7 bg-slate-900/70 border border-cyan-500/20 rounded-3xl p-5 flex flex-col overflow-hidden backdrop-blur-md">
              <div className="flex items-center justify-between border-b border-cyan-500/15 pb-3 mb-3">
                <span className="text-[10px] uppercase font-bold text-cyan-400 tracking-wider flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-cyan-300" />
                  Generated Santali Chapter
                </span>

                {aiGeneratedContent && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => copyToClipboard(aiGeneratedContent)}
                      className="p-1.5 rounded-lg bg-slate-950 border border-cyan-500/30 text-cyan-300 text-xs flex items-center gap-1 hover:bg-cyan-900/30"
                    >
                      {copiedAiContent ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      Copy
                    </button>
                    <button
                      onClick={() => speakText(aiGeneratedContent, 'ai-chapter-speech', 'hi-IN')}
                      className="p-1.5 rounded-lg bg-slate-950 border border-cyan-500/30 text-cyan-300 text-xs flex items-center gap-1 hover:bg-cyan-900/30"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      Listen
                    </button>
                  </div>
                )}
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar pr-2">
                {aiGeneratedContent ? (
                  <div className="markdown-body text-cyan-100 text-sm leading-relaxed space-y-4">
                    <Markdown>{aiGeneratedContent}</Markdown>
                  </div>
                ) : isGenerating ? (
                  <div className="h-full flex flex-col items-center justify-center text-center space-y-4">
                    <RefreshCw className="w-10 h-10 text-cyan-400 animate-spin" />
                    <p className="text-xs text-cyan-300 font-bold uppercase tracking-widest animate-pulse">
                      Generating NCERT Class {genClass} Santali Chapter...
                    </p>
                  </div>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center p-8 text-slate-500">
                    <Sparkles className="w-16 h-16 mb-4 text-cyan-500/20" />
                    <p className="text-sm">Enter a topic and click "Build Santali Chapter" to generate instant bilingual textbook materials.</p>
                  </div>
                )}
              </div>
            </div>

          </div>
        )}

        {/* ==================== TAB 4: NEP TEACHER LESSON STUDIO ==================== */}
        {activeTab === 'lesson_plans' && (
          <div className="h-full grid grid-cols-1 lg:grid-cols-12 gap-4 overflow-hidden">
            
            <div className="lg:col-span-5 bg-slate-900/70 border border-cyan-500/20 rounded-3xl p-5 flex flex-col gap-4 overflow-y-auto custom-scrollbar backdrop-blur-md">
              <div className="flex items-center gap-2 border-b border-cyan-500/15 pb-3">
                <GraduationCap className="w-5 h-5 text-cyan-400" />
                <h3 className="font-bold text-sm text-white">NEP 2020 Teacher Lesson Plan Creator</h3>
              </div>

              <div>
                <label className="text-[10px] uppercase font-bold text-cyan-400 tracking-wider mb-1 block">Class Level</label>
                <select
                  value={lpClass}
                  onChange={(e) => setLpClass(Number(e.target.value))}
                  className="w-full p-3 bg-slate-950 border border-cyan-500/30 rounded-xl text-xs text-white outline-none focus:border-cyan-400"
                >
                  {CBSE_CLASSES.map(c => (
                    <option key={c.number} value={c.number}>Class {c.number} ({c.stage})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[10px] uppercase font-bold text-cyan-400 tracking-wider mb-1 block">Classroom Topic</label>
                <input
                  type="text"
                  value={lpTopic}
                  onChange={(e) => setLpTopic(e.target.value)}
                  placeholder="e.g. Cleanliness & Health, Soil Conservation, Basic Addition"
                  className="w-full p-3 bg-slate-950 border border-cyan-500/30 rounded-xl text-xs text-white outline-none focus:border-cyan-400"
                />
              </div>

              <div className="p-4 rounded-2xl bg-cyan-950/40 border border-cyan-500/20 text-xs text-cyan-200 space-y-2">
                <strong className="font-bold block text-cyan-300">NEP 2020 Mandate:</strong>
                <p>Ensures teachers can seamlessly integrate native Santali folk stories, local environment analogies, and mother-tongue vocabulary into daily CBSE & NCERT lesson plans.</p>
              </div>

              <button
                onClick={handleGenerateLessonPlan}
                disabled={isGeneratingLp}
                className="w-full py-3.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-slate-950 font-black rounded-xl text-xs uppercase tracking-wider shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 transition-all disabled:opacity-40"
              >
                {isGeneratingLp ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>{isGeneratingLp ? 'Creating Lesson Plan...' : 'Generate Lesson Plan'}</span>
              </button>
            </div>

            <div className="lg:col-span-7 bg-slate-900/70 border border-cyan-500/20 rounded-3xl p-5 flex flex-col overflow-hidden backdrop-blur-md">
              <div className="flex items-center justify-between border-b border-cyan-500/15 pb-3 mb-3">
                <span className="text-[10px] uppercase font-bold text-cyan-400 tracking-wider flex items-center gap-2">
                  <FileText className="w-4 h-4 text-cyan-300" />
                  Classroom Lesson Plan Output
                </span>

                {lpResult && (
                  <button
                    onClick={() => copyToClipboard(lpResult)}
                    className="p-1.5 rounded-lg bg-slate-950 border border-cyan-500/30 text-cyan-300 text-xs flex items-center gap-1 hover:bg-cyan-900/30"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copy Plan
                  </button>
                )}
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar pr-2">
                {lpResult ? (
                  <div className="markdown-body text-cyan-100 text-sm leading-relaxed space-y-4">
                    <Markdown>{lpResult}</Markdown>
                  </div>
                ) : isGeneratingLp ? (
                  <div className="h-full flex flex-col items-center justify-center text-center space-y-4">
                    <RefreshCw className="w-10 h-10 text-emerald-400 animate-spin" />
                    <p className="text-xs text-emerald-300 font-bold uppercase tracking-widest animate-pulse">
                      Synthesizing NEP Lesson Plan...
                    </p>
                  </div>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center p-8 text-slate-500">
                    <GraduationCap className="w-16 h-16 mb-4 text-cyan-500/20" />
                    <p className="text-sm">Select a topic to generate an interactive teacher lesson plan aligned with NEP 2020.</p>
                  </div>
                )}
              </div>
            </div>

          </div>
        )}

        {/* ==================== TAB 5: SANTALI ACADEMIC GLOSSARY ==================== */}
        {activeTab === 'glossary' && (
          <div className="h-full flex flex-col bg-slate-900/70 border border-cyan-500/20 rounded-3xl p-5 overflow-hidden backdrop-blur-md">
            
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-cyan-500/15">
              <div>
                <h3 className="font-bold text-base text-white flex items-center gap-2">
                  <BookMarked className="w-5 h-5 text-cyan-400" />
                  Santali NCERT/CBSE Academic Terminology Dictionary
                </h3>
                <p className="text-xs text-slate-400">Search technical terms across Science, Mathematics, Environmental Studies, Physics, Chemistry & Biology</p>
              </div>

              <div className="relative w-full sm:w-72">
                <input
                  type="text"
                  value={glossarySearch}
                  onChange={(e) => setGlossarySearch(e.target.value)}
                  placeholder="Search terms (e.g., Cell, Mitochondria, Reaction)..."
                  className="w-full pl-9 pr-4 py-2 bg-slate-950 border border-cyan-500/30 rounded-xl text-xs text-white outline-none focus:border-cyan-400"
                />
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar pt-4 pr-1">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredGlossary.map((term, i) => (
                  <div key={i} className="p-4 rounded-2xl bg-slate-950/80 border border-cyan-500/20 space-y-2 hover:border-cyan-400/50 transition-all">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-cyan-300 text-sm">{term.english}</span>
                      <button
                        onClick={() => speakText(term.santaliDeva, `term-sp-${i}`, 'hi-IN')}
                        className="p-1 rounded-lg hover:bg-cyan-500/20 text-cyan-400"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="text-xs text-slate-300">
                      <strong>Hindi:</strong> {term.hindi}
                    </div>

                    <div 
                      onClick={() => speakText(term.santaliDeva, `term-sp-${i}`, 'hi-IN')}
                      title="Click to pronounce with Sarvam AI"
                      className="text-sm font-bold text-amber-300 font-hindi cursor-pointer hover:text-amber-100 transition-colors flex items-center justify-between"
                    >
                      <span><strong>Santali:</strong> {term.santaliDeva}</span>
                      <Volume2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    </div>

                    <div className="text-xs text-amber-200">
                    </div>

                    <div className="text-[11px] text-slate-400 italic">
                      Pronunciation: {term.romanized}
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>
        )}

      </div>

    </div>
  );
}
