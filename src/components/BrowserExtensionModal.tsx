import { assetUrl } from '../lib/basePath';
import React, { useState, useEffect } from 'react';
import {
  X,
  Download,
  Globe,
  Database,
  Zap,
  ShieldCheck,
  Terminal,
  Copy,
  Check,
  Sparkles,
  Layers,
  Code2,
  Cpu,
  ArrowRight,
  RefreshCw,
  FolderArchive,
  CheckCircle2,
  FileCode
} from 'lucide-react';
import { downloadBhashaDeepExtensionZip } from '../lib/extensionZipDownload';
export { downloadBhashaDeepExtensionZip };

interface BrowserExtensionModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const BrowserExtensionModal: React.FC<BrowserExtensionModalProps> = ({ isOpen, onClose }) => {
  const [activeSection, setActiveSection] = useState<'overview' | 'install' | 'simulator' | 'code'>('overview');
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [serverStatus, setServerStatus] = useState<any>(null);

  // Live Batch & Inline-Tag Simulator State
  const [simInput, setSimInput] = useState('<1>झारखंड सरकार</1> ने किसानों और विद्यार्थियों के लिए <2>नई योजना</2> शुरू की है।');
  const [simTargetScript, setSimTargetScript] = useState<'deva' | 'olck' | 'dual'>('dual');
  const [simResult, setSimResult] = useState<any>(null);
  const [simLoading, setSimLoading] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [selectedCodeFile, setSelectedCodeFile] = useState<'manifest.json' | 'localSantaliDb.js' | 'background.js' | 'content.js'>('content.js');
  const [codePreview, setCodePreview] = useState<string>('Loading file content...');

  useEffect(() => {
    if (isOpen) {
      fetch('/api/extension/status')
        .then((res) => res.json())
        .then((data) => setServerStatus(data))
        .catch(() => setServerStatus(null));
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && activeSection === 'code') {
      setCodePreview('Loading file content...');
      fetch(`${assetUrl('/extension/')}${selectedCodeFile}`)
        .then((res) => res.text())
        .then((txt) => setCodePreview(txt))
        .catch(() => setCodePreview('// Could not load file preview'));
    }
  }, [isOpen, activeSection, selectedCodeFile]);

  if (!isOpen) return null;

  const handleDownloadZip = async () => {
    setIsDownloading(true);
    setDownloadSuccess(false);
    setDownloadError(null);

    try {
      await downloadBhashaDeepExtensionZip();
      setDownloadSuccess(true);
      setTimeout(() => setDownloadSuccess(false), 5000);
    } catch (err: any) {
      console.error('Error creating extension ZIP:', err);
      setDownloadError('ZIP पैकेज बनाते समय त्रुटि हुई। कृपया पुनः प्रयास करें।');
    } finally {
      setIsDownloading(false);
    }
  };

  const handleRunSimulation = async (textOverride?: string) => {
    const query = (textOverride ?? simInput).trim();
    if (!query) return;
    if (textOverride) setSimInput(textOverride);

    setSimLoading(true);
    setSimResult(null);
    const t0 = performance.now();

    try {
      const res = await fetch('/api/v1/extension/translate-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          texts: [query],
          targetScript: simTargetScript,
          domain: 'simulator'
        })
      });
      const data = await res.json();
      const elapsed = Math.round(performance.now() - t0);
      const firstItem = data?.results?.[0] || {};
      setSimResult({
        ...firstItem,
        stats: data?.stats,
        usage: data?.usage,
        clientLatencyMs: elapsed
      });
    } catch (e: any) {
      setSimResult({ error: e.message });
    } finally {
      setSimLoading(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  return (
    <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-md z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-[#090d16] border border-sal-500/40 rounded-2xl max-w-5xl w-full overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-sal-500/20 bg-gradient-to-r from-slate-900 via-[#0c192c] to-slate-900 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sal-500 to-laterite-600 flex items-center justify-center text-white font-black text-lg shadow-lg shadow-sal-500/20">
              सं
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-extrabold text-white tracking-wide">
                  Bhasha Deep: Universal Santali Web Translator
                </h2>
                <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-laterite-500/20 text-laterite-300 border border-laterite-500/40 rounded-full">
                  MV3 • SOV Tag-Safe • Deva + ᱚᱞ ᱪᱤᱠᱤ
                </span>
              </div>
              <p className="text-xs text-sal-200/70">
                1-Click Standalone Chrome Extension • 0ms Local Block Cache + 3-Stage Hybrid Server Pipeline (Zero Exposed Keys)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleDownloadZip}
              disabled={isDownloading}
              className="hidden sm:flex items-center gap-2 px-3.5 py-2 bg-gradient-to-r from-laterite-500 to-sal-600 hover:from-laterite-400 hover:to-sal-500 text-white font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-50"
            >
              {isDownloading ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>पैकेज बन रहा है...</span>
                </>
              ) : downloadSuccess ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Downloaded .ZIP!</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5" />
                  <span>1-Click Download .ZIP</span>
                </>
              )}
            </button>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800/60 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {downloadError && (
          <div className="bg-rose-950/80 border-b border-rose-500/40 px-4 py-2 text-xs text-rose-200 font-semibold">
            {downloadError}
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-800 bg-slate-900/60 px-4 pt-2 gap-2 shrink-0 overflow-x-auto">
          {[
            { id: 'overview', label: 'आर्किटेक्चर और लाभ (Overview)', icon: Layers },
            { id: 'install', label: 'इंस्टॉलेशन गाइड (Install Extension)', icon: FolderArchive },
            { id: 'simulator', label: 'लाइव बैच एवं <1> टैग सिम्युलेटर (Live Test)', icon: Zap },
            { id: 'code', label: 'सोर्स कोड निरीक्षक (Source Code)', icon: Code2 }
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveSection(tab.id as any)}
                className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition-all whitespace-nowrap cursor-pointer ${
                  active
                    ? 'text-sal-400 border-sal-400 bg-sal-950/30'
                    : 'text-slate-400 border-transparent hover:text-slate-200 hover:bg-slate-800/40'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Body Content */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-1 text-slate-200">
          {/* TAB 1: OVERVIEW */}
          {activeSection === 'overview' && (
            <div className="space-y-6">
              {/* Hero Banner */}
              <div className="bg-gradient-to-br from-sal-950/50 via-slate-900 to-laterite-950/30 border border-sal-500/30 rounded-2xl p-5 flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="space-y-2.5 max-w-2xl">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-laterite-400 bg-laterite-950/60 border border-laterite-500/30 px-3 py-1 rounded-full">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Block-Level SOV Semantic Translator + Dual Script (देवनागरी & ᱚᱞ ᱪᱤᱠᱤ)</span>
                  </div>
                  <h3 className="text-xl font-extrabold text-white">
                    किसी भी सरकारी पोर्टल, समाचार या वेबसाइट को 1-क्लिक में शुद्ध संथाली में पढ़ें!
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    यह Manifest V3 एक्सटेंशन इनलाइन <code className="text-sal-300">&lt;a&gt;</code>, <code className="text-sal-300">&lt;b&gt;</code>, <code className="text-sal-300">&lt;span&gt;</code> टैग्स पर वाक्य को तोड़ने के बजाय उन्हें <code className="text-mahua-300">&lt;1&gt;...&lt;/1&gt;</code> प्लेसहोल्डर में बदलकर पूरे ब्लॉक का <strong>शुद्ध संथाली SOV व्याकरण</strong> में अनुवाद करता है और अनुवाद के बाद सभी हाइपरलिंक्स को जस का तस वापस जोड़ देता है।
                  </p>
                </div>

                <div className="shrink-0 flex flex-col items-center gap-2 w-full md:w-auto">
                  <button
                    onClick={handleDownloadZip}
                    disabled={isDownloading}
                    className="w-full md:w-auto px-6 py-3.5 bg-gradient-to-r from-sal-500 to-laterite-600 hover:from-sal-400 hover:to-laterite-500 text-white font-extrabold text-sm rounded-xl shadow-lg shadow-sal-500/25 flex items-center justify-center gap-2.5 transition-all cursor-pointer disabled:opacity-50"
                  >
                    {isDownloading ? (
                      <>
                        <RefreshCw className="w-5 h-5 animate-spin" />
                        <span>ZIP पैकेज बन रहा है...</span>
                      </>
                    ) : downloadSuccess ? (
                      <>
                        <CheckCircle2 className="w-5 h-5 text-white" />
                        <span>bhasha-deep-santali-extension.zip डाउनलोड हुआ!</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-5 h-5" />
                        <span>bhasha-deep-santali-extension.zip डाउनलोड करें</span>
                      </>
                    )}
                  </button>
                  <span className="text-[11px] text-slate-400">
                    Manifest V3 • Chrome / Edge / Brave • Pre-configured Server URL
                  </span>
                </div>
              </div>

              {/* 4 Architecture Pillars */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="bg-slate-900/70 border border-laterite-500/30 rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-laterite-400">स्तंभ 1 • SOV Tag-Safe</span>
                    <Code2 className="w-5 h-5 text-laterite-400" />
                  </div>
                  <h4 className="font-bold text-white text-sm">ब्लॉक-स्तरीय &lt;1&gt; प्लेसहोल्डर</h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    पूरे पैराग्राफ (<code className="text-laterite-300">p, h1-h6, li, td</code>) को एक साथ अनुवाद करता है ताकि संथाली का कर्ता-कर्म-क्रिया (SOV) क्रम और लिंक्स 100% सुरक्षित रहें।
                  </p>
                </div>

                <div className="bg-slate-900/70 border border-sal-500/30 rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-sal-400">स्तंभ 2 • Viewport First</span>
                    <Zap className="w-5 h-5 text-sal-400" />
                  </div>
                  <h4 className="font-bold text-white text-sm">Intersection + MutationObserver</h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    स्क्रीन पर दिख रहे हिस्सों का सबसे पहले (&lt;1s) बैच में अनुवाद करता है और स्क्रॉल करने पर नए कंटेंट को स्वतः अनुवादित करता है।
                  </p>
                </div>

                <div className="bg-slate-900/70 border border-mahua-500/30 rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-mahua-400">स्तंभ 3 • 0ms Hash Cache</span>
                    <Database className="w-5 h-5 text-mahua-400" />
                  </div>
                  <h4 className="font-bold text-white text-sm">chrome.storage.local + IndexedDB</h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    हर अनुवादित ब्लॉक का हैश स्थानीय स्टोरेज में सुरक्षित रहता है। दोबारा पेज खोलने या लिपि बदलने पर <strong>0ms</strong> में परिणाम मिलता है।
                  </p>
                </div>

                <div className="bg-slate-900/70 border border-neel-500/30 rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-neel-400">स्तंभ 4 • Floating Top Bar</span>
                    <ShieldCheck className="w-5 h-5 text-neel-400" />
                  </div>
                  <h4 className="font-bold text-white text-sm">देवनागरी • ᱚᱞ ᱪᱤᱠᱤ • Hover Original</h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    पृष्ठ के ऊपर फ्लोटिंग बार से देवनागरी, ओल चिकी, दोनों (Dual) या मूल भाषा में तुरंत बदलें, और किसी भी वाक्य पर माउस ले जाकर मूल पाठ देखें।
                  </p>
                </div>
              </div>

              {/* Server Connection Diagnostics */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-3 h-3 rounded-full bg-laterite-400 animate-ping" />
                  <div>
                    <h5 className="text-xs font-bold text-white">
                      POST /api/v1/extension/translate-batch (CORS + Rate-Limited • No Exposed API Keys)
                    </h5>
                    <p className="text-[11px] text-slate-400">
                      पूर्व-लोड संथाली शब्दावली: <strong className="text-laterite-400">{serverStatus?.preloaded_vocab_count || '16,000'}+</strong> |
                      सर्वर कैशे हिट्स: <strong className="text-sal-400">{serverStatus?.cached_translations_count || 0}</strong> |
                      3-Stage Hybrid Engine: <strong className="text-mahua-400">Active</strong>
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setActiveSection('simulator')}
                  className="px-3.5 py-1.5 bg-sal-500/20 hover:bg-sal-500/30 text-sal-300 border border-sal-500/40 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <span>लाइव बैच टेस्ट चलाएं</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: INSTALLATION GUIDE */}
          {activeSection === 'install' && (
            <div className="space-y-5">
              <div className="bg-slate-900/80 border border-sal-500/30 rounded-xl p-5 space-y-4">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <FolderArchive className="w-5 h-5 text-sal-400" />
                  क्रोम / एज ब्राउज़र में एक्सटेंशन कैसे इंस्टॉल करें (3 आसान चरण)
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                  <div className="bg-slate-950/80 border border-slate-800 p-4 rounded-xl space-y-2">
                    <span className="px-2.5 py-0.5 bg-sal-500/20 text-sal-300 border border-sal-500/30 rounded-full text-xs font-bold">
                      चरण 1 (Step 1)
                    </span>
                    <h4 className="font-bold text-white text-sm pt-1">ZIP डाउनलोड और अनज़िप करें</h4>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      ऊपर दिए गए बटन से <strong>bhasha-deep-santali-extension.zip</strong> डाउनलोड करें और अपने कंप्यूटर के किसी फ़ोल्डर में Extract (Unzip) करें।
                    </p>
                    <button
                      onClick={handleDownloadZip}
                      className="mt-2 px-3 py-1.5 bg-sal-600 hover:bg-sal-500 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download .ZIP Package
                    </button>
                  </div>

                  <div className="bg-slate-950/80 border border-slate-800 p-4 rounded-xl space-y-2">
                    <span className="px-2.5 py-0.5 bg-laterite-500/20 text-laterite-300 border border-laterite-500/30 rounded-full text-xs font-bold">
                      चरण 2 (Step 2)
                    </span>
                    <h4 className="font-bold text-white text-sm pt-1">Developer Mode ऑन करें</h4>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      अपने Chrome या Edge ब्राउज़र के एड्रेस बार में <code className="text-sal-300 bg-slate-900 px-1.5 py-0.5 rounded">chrome://extensions</code> खोलें और दाईं ओर ऊपर <strong>Developer mode</strong> चालू करें।
                    </p>
                  </div>

                  <div className="bg-slate-950/80 border border-slate-800 p-4 rounded-xl space-y-2">
                    <span className="px-2.5 py-0.5 bg-mahua-500/20 text-mahua-300 border border-mahua-500/30 rounded-full text-xs font-bold">
                      चरण 3 (Step 3)
                    </span>
                    <h4 className="font-bold text-white text-sm pt-1">Load Unpacked पर क्लिक करें</h4>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      बाईं ओर ऊपर <strong>Load unpacked</strong> बटन दबाएं और अनज़िप किया गया फ़ोल्डर चुनें। सर्वर URL पहले से ही प्री-कॉन्फ़िगर है!
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: LIVE BATCH & INLINE TAG SIMULATOR */}
          {activeSection === 'simulator' && (
            <div className="space-y-5">
              <div className="bg-slate-900/80 border border-sal-500/30 rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h3 className="text-base font-bold text-white flex items-center gap-2">
                      <Zap className="w-5 h-5 text-mahua-400" />
                      POST /api/v1/extension/translate-batch लाइव सिम्युलेटर
                    </h3>
                    <p className="text-xs text-slate-400">
                      देखें कि एक्सटेंशन कैसे इनलाइन HTML टैग्स (<code className="text-sal-300">&lt;1&gt;...&lt;/1&gt;</code>) को सुरक्षित रखते हुए संथाली देवनागरी और ᱚᱞ ᱪᱤᱠᱤ में अनुवाद करता है:
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
                    {(['deva', 'olck', 'dual'] as const).map((mode) => (
                      <button
                        key={mode}
                        onClick={() => setSimTargetScript(mode)}
                        className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          simTargetScript === mode
                            ? 'bg-sal-600 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {mode === 'deva' ? 'देवनागरी' : mode === 'olck' ? 'ᱚᱞ ᱪᱤᱠᱤ' : 'दोनों (Dual)'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Preset Quick Test Chips */}
                <div className="flex flex-wrap gap-2">
                  <span className="text-xs text-slate-400 self-center">त्वरित परीक्षण:</span>
                  {[
                    '<1>झारखंड सरकार</1> ने किसानों और विद्यार्थियों के लिए <2>नई योजना</2> शुरू की है।',
                    'इससे पता चलता है कि यह इस क्षेत्र के <1>सबसे पुराने मंदिरों</1> में से एक है।',
                    'नमस्ते',
                    'आधिकारिक वेबसाइट',
                    'कृपया <1>यहाँ क्लिक करें</1> और आवेदन जमा करें।'
                  ].map((sample) => (
                    <button
                      key={sample}
                      onClick={() => handleRunSimulation(sample)}
                      className="px-2.5 py-1 bg-slate-950 hover:bg-sal-950 border border-slate-800 hover:border-sal-500/40 rounded-lg text-xs text-sal-300 transition-colors cursor-pointer"
                    >
                      "{sample.slice(0, 42)}{sample.length > 42 ? '...' : ''}"
                    </button>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    value={simInput}
                    onChange={(e) => setSimInput(e.target.value)}
                    placeholder="यहाँ कोई भी शब्द या <1>टैग युक्त</1> वाक्य लिखें..."
                    className="flex-1 bg-slate-950 border border-slate-700 focus:border-sal-400 rounded-xl px-4 py-2.5 text-sm text-white outline-none"
                  />
                  <button
                    onClick={() => handleRunSimulation()}
                    disabled={simLoading}
                    className="px-6 py-2.5 bg-sal-600 hover:bg-sal-500 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
                  >
                    {simLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                    <span>बैच अनुवाद जाँचें</span>
                  </button>
                </div>

                {simResult && !simResult.error && (
                  <div className="bg-slate-950 border border-sal-500/30 rounded-xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                            simResult.cached
                              ? 'bg-laterite-500/20 text-laterite-300 border border-laterite-500/40'
                              : 'bg-mahua-500/20 text-mahua-300 border border-mahua-500/40'
                          }`}
                        >
                          {simResult.cached
                            ? '⚡ 0ms कैशे / लोकल DB हिट'
                            : `✨ 3-Stage Hybrid (${simResult.source})`}
                        </span>
                        <span className="text-xs text-slate-400">
                          RAG Matches: <strong className="text-laterite-300">{simResult.stats?.ragMatches ?? 0}</strong> •
                          समय: <strong className="text-white">{simResult.stats?.latencyMs || simResult.clientLatencyMs} ms</strong>
                        </span>
                      </div>
                      {simResult.usage?.totalTokenCount > 0 && (
                        <span className="text-xs font-mono text-sal-400">
                          Tokens: {simResult.usage.promptTokenCount}in / {simResult.usage.candidatesTokenCount}out
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                      <div className="bg-slate-900/90 p-3 rounded-lg border border-mahua-500/30">
                        <span className="text-[10px] uppercase tracking-wider text-mahua-400 font-bold">
                          संथाली (देवनागरी लिपि + &lt;1&gt; Tags Preserved)
                        </span>
                        <p className="text-base font-extrabold text-white mt-1">{simResult.deva}</p>
                      </div>
                      <div className="bg-slate-900/90 p-3 rounded-lg border border-laterite-500/30">
                        <span className="text-[10px] uppercase tracking-wider text-laterite-400 font-bold">
                           संथाली (ᱚᱞ ᱪᱤᱠᱤ / Ol Chiki + &lt;1&gt; Tags Preserved)
                        </span>
                        <p className="text-base font-extrabold text-laterite-300 mt-1">{simResult.olck}</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: SOURCE CODE INSPECTOR */}
          {activeSection === 'code' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  {(['manifest.json', 'content.js', 'background.js', 'localSantaliDb.js'] as const).map((file) => (
                    <button
                      key={file}
                      onClick={() => setSelectedCodeFile(file)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                        selectedCodeFile === file
                          ? 'bg-sal-500 text-white'
                          : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                      }`}
                    >
                      <FileCode className="w-3.5 h-3.5" />
                      {file}
                    </button>
                  ))}
                </div>

                <button
                  onClick={() => copyToClipboard(codePreview)}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5 text-laterite-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedCode ? 'Copied!' : 'Copy Code'}
                </button>
              </div>

              <pre className="bg-slate-950 border border-slate-800 rounded-xl p-4 text-xs font-mono text-sal-200 overflow-x-auto max-h-[380px] overflow-y-auto leading-relaxed">
                {codePreview}
              </pre>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-900/90 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <ShieldCheck className="w-4 h-4 text-laterite-400" />
            <span>Zero Exposed API Keys • Block-Level SOV Preservation • 0ms Local Cache</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleDownloadZip}
              disabled={isDownloading}
              className="px-4 py-2 bg-sal-600 hover:bg-sal-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Extension (.ZIP)</span>
            </button>
            <button
              onClick={onClose}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition-colors cursor-pointer"
            >
              बंद करें (Close)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
