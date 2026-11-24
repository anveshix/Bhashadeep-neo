import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Globe,
  Sparkles,
  Volume2,
  VolumeX,
  Eye,
  EyeOff,
  Bookmark,
  ExternalLink,
  RefreshCw,
  CheckCircle2,
  Copy,
  Check,
  BookOpen,
  Zap,
  Database,
  ArrowRight,
  Type as TypeIcon
} from 'lucide-react';
import { santaliTTS } from '../lib/santaliTTSEngine';

export interface WebReaderBlock {
  id: string;
  tag: 'h1' | 'h2' | 'h3' | 'h4' | 'p' | 'li' | 'blockquote';
  original: string;
  deva: string;
  olck: string;
  source: string;
}

export interface WebReaderArticle {
  url: string;
  urlHash: string;
  siteName: string;
  titleOriginal: string;
  titleDeva: string;
  titleOlck: string;
  blocks: WebReaderBlock[];
  stats: {
    totalBlocks: number;
    ragMatches: number;
    latencyMs: number;
    promptTokens: number;
    candidateTokens: number;
  };
  timestamp: number;
}

interface WebReaderProps {
  initialUrl?: string;
  onSpeakText?: (text: string, id: string) => void;
}

export const WebReader: React.FC<WebReaderProps> = ({ initialUrl }) => {
  const [urlInput, setUrlInput] = useState<string>(initialUrl || '');
  const [targetScript, setTargetScript] = useState<'deva' | 'olck' | 'dual'>('deva');
  const [showOriginal, setShowOriginal] = useState<boolean>(true);
  const [fontScale, setFontScale] = useState<'normal' | 'large' | 'xlarge'>('normal');
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [article, setArticle] = useState<WebReaderArticle | null>(null);
  const [isCachedHit, setIsCachedHit] = useState<boolean>(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [copiedBookmarklet, setCopiedBookmarklet] = useState<boolean>(false);
  const [copiedArticle, setCopiedArticle] = useState<boolean>(false);

  const lastLoadedInitialUrlRef = useRef<string | null>(null);
  const targetScriptRef = useRef<'deva' | 'olck' | 'dual'>(targetScript);
  useEffect(() => {
    targetScriptRef.current = targetScript;
  }, [targetScript]);

  const appOrigin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://ais-pre-gwcrx7i52zezoifa6fhk42-133730254343.asia-east1.run.app';

  const bookmarkletHref = `javascript:(function(){ window.open('${appOrigin}/web-reader?url=' + encodeURIComponent(window.location.href), '_blank'); })();`;

  // Imperatively attach javascript: URL to anchor element so React 19 never logs a security warning
  const setBookmarkletAnchorRef = useCallback(
    (node: HTMLAnchorElement | null) => {
      if (node) {
        node.setAttribute('href', bookmarkletHref);
      }
    },
    [bookmarkletHref]
  );

  const fetchAndTranslateUrl = useCallback(
    async (targetUrl: string, forceRefresh = false) => {
      const clean = targetUrl.trim();
      if (!clean) {
        setErrorMsg('कृपया किसी समाचार या वेबसाइट का लिंक (URL) दर्ज करें।');
        return;
      }

      setLoading(true);
      setErrorMsg(null);
      santaliTTS.stop();
      setSpeakingId(null);

      try {
        const resp = await fetch('/api/v1/web-reader', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: clean,
            targetScript: targetScriptRef.current,
            forceRefresh
          })
        });

        const data = await resp.json().catch(() => null);
        if (!resp.ok || !data?.success || !data?.article) {
          setErrorMsg(data?.error || 'वेब पेज को पढ़ने में समस्या आई। कृपया अन्य URL आज़माएँ।');
          setLoading(false);
          return;
        }

        setArticle(data.article);
        setIsCachedHit(Boolean(data.cached));
      } catch {
        setErrorMsg('नेटवर्क त्रुटि: सर्वर से संपर्क नहीं हो सका। कृपया पुनः प्रयास करें।');
      } finally {
        setLoading(false);
      }
    },
    []
  );

  // Auto-load initialUrl only when explicitly provided (e.g., via ?url= bookmarklet)
  useEffect(() => {
    const cleanInit = initialUrl?.trim();
    if (cleanInit && lastLoadedInitialUrlRef.current !== cleanInit) {
      lastLoadedInitialUrlRef.current = cleanInit;
      setUrlInput(cleanInit);
      fetchAndTranslateUrl(cleanInit, false);
    }
  }, [initialUrl, fetchAndTranslateUrl]);

  // Cleanup speech on unmount
  useEffect(() => {
    return () => {
      santaliTTS.stop();
    };
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchAndTranslateUrl(urlInput, false);
  };

  const formatBlockText = (deva: string, olck: string): string => {
    if (targetScript === 'olck') return olck;
    if (targetScript === 'dual') return `${deva}\n${olck}`;
    return deva;
  };

  const handleListenWholeArticle = async () => {
    if (!article) return;
    const fullArticleId = 'web-reader-full-article';
    if (speakingId === fullArticleId) {
      santaliTTS.stop();
      setSpeakingId(null);
      return;
    }

    const combinedDeva = [article.titleDeva, ...article.blocks.map(b => b.deva)]
      .filter(Boolean)
      .join(' ')
      .slice(0, 475);

    try {
      await santaliTTS.speak(
        combinedDeva,
        fullArticleId,
        {
          lang: 'sat',
          rate: 0.86,
          tonality: 'narrative'
        },
        (activeId) => setSpeakingId(activeId)
      );
    } catch {
      setSpeakingId(null);
    }
  };

  const handleListenBlock = async (block: WebReaderBlock) => {
    const blockAudioId = `web-reader-${block.id}`;
    if (speakingId === blockAudioId) {
      santaliTTS.stop();
      setSpeakingId(null);
      return;
    }

    try {
      await santaliTTS.speak(
        block.deva,
        blockAudioId,
        {
          lang: 'sat',
          rate: 0.86,
          tonality: 'warm'
        },
        (activeId) => setSpeakingId(activeId)
      );
    } catch {
      setSpeakingId(null);
    }
  };

  const handleCopyBookmarklet = async () => {
    try {
      await navigator.clipboard.writeText(bookmarkletHref);
      setCopiedBookmarklet(true);
      setTimeout(() => setCopiedBookmarklet(false), 2500);
    } catch {}
  };

  const handleCopyArticle = async () => {
    if (!article) return;
    try {
      const header =
        targetScript === 'olck'
          ? article.titleOlck
          : targetScript === 'dual'
          ? `${article.titleDeva} (${article.titleOlck})`
          : article.titleDeva;
      const body = article.blocks
        .map(b => formatBlockText(b.deva, b.olck))
        .join('\n\n');
      await navigator.clipboard.writeText(`${header}\n\n${body}\n\nSource: ${article.url}`);
      setCopiedArticle(true);
      setTimeout(() => setCopiedArticle(false), 2500);
    } catch {}
  };

  const textScaleClass =
    fontScale === 'xlarge'
      ? 'text-xl leading-relaxed'
      : fontScale === 'large'
      ? 'text-lg leading-relaxed'
      : 'text-base leading-relaxed';

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6 pb-12">
      {/* Top Hero & URL Input Bar */}
      <div className="bg-slate-900/90 border border-teal-500/30 rounded-2xl p-5 sm:p-6 shadow-xl backdrop-blur-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-teal-500 to-emerald-600 flex items-center justify-center shadow-lg shadow-teal-500/20">
              <Globe className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                  🌐 वेब अनुवाद एवं रीडर मोड (Santali Web Reader)
                </h2>
                <span className="px-2.5 py-0.5 text-[11px] font-semibold rounded-md bg-teal-500/20 text-teal-300 border border-teal-500/30">
                  3-Stage Hybrid SOV Engine
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                किसी भी सरकारी पोर्टल, समाचार या वेबसाइट का विज्ञापन-मुक्त शुद्ध संथाली (देवनागरी व ओल चिकी) में अध्ययन करें
              </p>
            </div>
          </div>
        </div>

        {/* URL Search Form */}
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Globe className="w-4 h-4 text-teal-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Paste any news or website link here... (e.g., https://example.com)"
              className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-950/90 border border-slate-700/80 text-white placeholder-slate-400 text-sm focus:outline-none focus:border-teal-400 focus:ring-1 focus:ring-teal-400 transition-all"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={loading}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-400 hover:to-emerald-500 text-slate-950 font-bold text-sm shadow-lg shadow-teal-500/20 disabled:opacity-60 transition-all cursor-pointer"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>अनुवाद हो रहा है...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>संथाली में पढ़ें (Translate)</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => fetchAndTranslateUrl(urlInput, true)}
              disabled={loading || !urlInput.trim()}
              title="कैश रीफ़्रेश करें (Force Re-translate)"
              className="p-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-teal-400' : ''}`} />
            </button>
          </div>
        </form>
      </div>

      {/* OBJECTIVE 4: 1-Click Universal Bookmarklet Card */}
      <div className="bg-gradient-to-r from-slate-900/95 via-teal-950/40 to-slate-900/95 border border-amber-500/30 rounded-2xl p-4 sm:p-5 shadow-lg">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 flex-1">
            <div className="flex items-center gap-2">
              <Bookmark className="w-4 h-4 text-amber-400" />
              <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                1-Click Universal Browser Bookmarklet (बिना एक्सटेंशन किसी भी वेबसाइट का अनुवाद)
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              Drag this button to your browser&apos;s bookmark bar. Click it on any website to instantly open it in Bhasha Deep&apos;s Santali Reader.
            </p>
            <p className="text-[11px] text-slate-400">
              💡 टिप: नीचे दिए गए पीले बटन को माउस से पकड़कर अपने ब्राउज़र के बुकमार्क बार (Bookmarks Bar) में छोड़ें।
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
            <a
              ref={setBookmarkletAnchorRef}
              onClick={(e) => {
                e.preventDefault();
                if (urlInput.trim()) {
                  fetchAndTranslateUrl(urlInput, false);
                } else {
                  setErrorMsg('कृपया पहले ऊपर किसी वेबसाइट का लिंक (URL) दर्ज करें।');
                }
              }}
              draggable
              title="Drag me to your Bookmarks Bar! (इसे अपने बुकमार्क बार में खींचें)"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-extrabold text-xs sm:text-sm shadow-md shadow-amber-500/20 cursor-grab active:cursor-grabbing select-none border border-amber-300"
            >
              <span>🧩 Bhasha Deep Translate</span>
            </a>

            <button
              type="button"
              onClick={handleCopyBookmarklet}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-medium transition-colors cursor-pointer"
              title="बुकमार्कलेट कोड कॉपी करें"
            >
              {copiedBookmarklet ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-300">कोड कॉपी हो गया!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-400" />
                  <span>कोड कॉपी करें</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Error Banner */}
      {errorMsg && (
        <div className="bg-rose-950/60 border border-rose-500/40 rounded-xl p-4 text-rose-200 text-sm flex items-center justify-between gap-4">
          <span>⚠️ {errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-100 text-xs font-semibold border border-rose-400/30 cursor-pointer shrink-0"
          >
            बंद करें
          </button>
        </div>
      )}

      {/* Reader Mode Controls & Article Container */}
      <div className="bg-slate-900/95 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
        {/* Reader Toolbar */}
        <div className="bg-slate-950/90 border-b border-slate-800/90 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          {/* Script Toggle */}
          <div className="flex items-center gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={() => setTargetScript('deva')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                targetScript === 'deva'
                  ? 'bg-teal-500 text-slate-950 shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              [देवनागरी]
            </button>
            <button
              type="button"
              onClick={() => setTargetScript('olck')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                targetScript === 'olck'
                  ? 'bg-teal-500 text-slate-950 shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              [ᱚᱞ ᱪᱤᱠᱤ]
            </button>
            <button
              type="button"
              onClick={() => setTargetScript('dual')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                targetScript === 'dual'
                  ? 'bg-teal-500 text-slate-950 shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              [दोनों / Dual]
            </button>
          </div>

          {/* Action Buttons: Listen, Show Original, Font Size, Copy */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Listen (TTS) Button */}
            <button
              type="button"
              onClick={handleListenWholeArticle}
              disabled={!article || loading}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer disabled:opacity-50 ${
                speakingId === 'web-reader-full-article'
                  ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-lg shadow-amber-500/20'
                  : 'bg-teal-500/15 hover:bg-teal-500/25 text-teal-200 border-teal-500/40'
              }`}
            >
              {speakingId === 'web-reader-full-article' ? (
                <>
                  <VolumeX className="w-4 h-4 animate-pulse" />
                  <span>⏹ रोकें (Stop)</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-4 h-4" />
                  <span>🔊 सुनें (Listen)</span>
                </>
              )}
            </button>

            {/* Show Original Toggle Button */}
            <button
              type="button"
              onClick={() => setShowOriginal((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                showOriginal
                  ? 'bg-indigo-500/20 text-indigo-200 border-indigo-400/50'
                  : 'bg-slate-800/80 text-slate-300 border-slate-700 hover:text-white'
              }`}
            >
              {showOriginal ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span>Show Original (मूल भाषा)</span>
            </button>

            {/* Font Scale Cycle */}
            <button
              type="button"
              onClick={() =>
                setFontScale((prev) =>
                  prev === 'normal' ? 'large' : prev === 'large' ? 'xlarge' : 'normal'
                )
              }
              title="अक्षर आकार बदलें (Font Size)"
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold cursor-pointer"
            >
              <TypeIcon className="w-3.5 h-3.5 text-teal-400" />
              <span>{fontScale === 'normal' ? 'A' : fontScale === 'large' ? 'A+' : 'A++'}</span>
            </button>

            {/* Copy Full Article */}
            <button
              type="button"
              onClick={handleCopyArticle}
              disabled={!article}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-medium cursor-pointer disabled:opacity-50"
            >
              {copiedArticle ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-300">कॉपी हो गया</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-400" />
                  <span>पूरा लेख कॉपी करें</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Reader Content Body */}
        {loading ? (
          <div className="p-8 sm:p-12 space-y-6 animate-pulse">
            <div className="h-4 w-40 bg-slate-800 rounded" />
            <div className="h-8 w-3/4 bg-slate-800 rounded-lg" />
            <div className="space-y-3 pt-4">
              <div className="h-4 w-full bg-slate-800/80 rounded" />
              <div className="h-4 w-11/12 bg-slate-800/80 rounded" />
              <div className="h-4 w-4/5 bg-slate-800/80 rounded" />
            </div>
            <div className="space-y-3 pt-2">
              <div className="h-4 w-full bg-slate-800/80 rounded" />
              <div className="h-4 w-5/6 bg-slate-800/80 rounded" />
            </div>
          </div>
        ) : article ? (
          <article className="p-6 sm:p-10 space-y-7">
            {/* Article Metadata & Telemetry Strip */}
            <div className="border-b border-slate-800 pb-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-800 text-teal-300 font-medium">
                    <BookOpen className="w-3.5 h-3.5" />
                    {article.siteName}
                  </span>
                  <a
                    href={article.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-slate-400 hover:text-teal-300 transition-colors"
                  >
                    <span className="truncate max-w-[240px] sm:max-w-xs">{article.url}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {isCachedHit ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold">
                      <Zap className="w-3.5 h-3.5" />
                      0ms Server Cache Hit
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-teal-500/15 text-teal-300 border border-teal-500/30 font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      SOV Verified ({article.stats.latencyMs}ms)
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-800 text-slate-300 border border-slate-700">
                    <Database className="w-3 h-3 text-amber-400" />
                    {article.stats.ragMatches} RAG Glossary Terms
                  </span>
                </div>
              </div>

              {/* Translated Article Title */}
              <div className="space-y-2 pt-1">
                {targetScript !== 'olck' && (
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-white leading-snug tracking-tight">
                    {article.titleDeva}
                  </h1>
                )}
                {(targetScript === 'olck' || targetScript === 'dual') && (
                  <h2
                    className={`${
                      targetScript === 'olck'
                        ? 'text-2xl sm:text-3xl font-extrabold text-teal-200'
                        : 'text-lg sm:text-xl font-semibold text-teal-300/90'
                    } leading-snug`}
                  >
                    {article.titleOlck}
                  </h2>
                )}
                {showOriginal && (
                  <p className="text-xs sm:text-sm text-slate-400 italic flex items-center gap-1.5 pt-1">
                    <ArrowRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>मूल शीर्षक: {article.titleOriginal}</span>
                  </p>
                )}
              </div>
            </div>

            {/* Extracted & Translated Article Blocks */}
            <div className="space-y-5">
              {article.blocks.map((blk) => {
                const isHeading =
                  blk.tag === 'h1' || blk.tag === 'h2' || blk.tag === 'h3' || blk.tag === 'h4';
                const isList = blk.tag === 'li';
                const isQuote = blk.tag === 'blockquote';
                const isSpeakingThis = speakingId === `web-reader-${blk.id}`;

                return (
                  <div
                    key={blk.id}
                    title={`मूल पाठ: ${blk.original}`}
                    className={`group rounded-xl transition-all ${
                      isHeading
                        ? 'pt-3 pb-1 border-b border-slate-800/80'
                        : isQuote
                        ? 'p-4 bg-teal-950/30 border-l-4 border-teal-400'
                        : 'p-4 bg-slate-950/50 hover:bg-slate-950/80 border border-slate-800/70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 space-y-2">
                        {/* Santali Devanagari View */}
                        {targetScript !== 'olck' && (
                          <div
                            className={`${
                              isHeading
                                ? 'text-lg sm:text-xl font-bold text-teal-300'
                                : `${textScaleClass} text-slate-100 font-medium`
                            }`}
                          >
                            {isList && <span className="text-teal-400 mr-2">•</span>}
                            {blk.deva}
                          </div>
                        )}

                        {/* Santali Ol Chiki View */}
                        {(targetScript === 'olck' || targetScript === 'dual') && (
                          <div
                            className={`${
                              isHeading
                                ? 'text-lg sm:text-xl font-bold text-emerald-300'
                                : targetScript === 'olck'
                                ? `${textScaleClass} text-emerald-100 font-medium`
                                : 'text-sm sm:text-base text-emerald-300/90 leading-relaxed'
                            }`}
                          >
                            {isList && <span className="text-emerald-400 mr-2">•</span>}
                            {blk.olck}
                          </div>
                        )}

                        {/* Original Source Text (when Show Original is toggled ON) */}
                        {showOriginal && (
                          <div className="pt-2 mt-2 border-t border-slate-800/70 text-xs sm:text-sm text-slate-400 leading-relaxed">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mr-2">
                              मूल पाठ:
                            </span>
                            {blk.original}
                          </div>
                        )}
                      </div>

                      {/* Per-Block Listen Button */}
                      <button
                        type="button"
                        onClick={() => handleListenBlock(blk)}
                        title="यह अनुच्छेद सुनें (Listen to paragraph)"
                        className={`p-2 rounded-lg border transition-all shrink-0 cursor-pointer ${
                          isSpeakingThis
                            ? 'bg-amber-500 text-slate-950 border-amber-400'
                            : 'bg-slate-900 text-slate-400 hover:text-teal-300 border-slate-800 hover:border-teal-500/40'
                        }`}
                      >
                        {isSpeakingThis ? (
                          <VolumeX className="w-4 h-4 animate-pulse" />
                        ) : (
                          <Volume2 className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </article>
        ) : (
          <div className="p-10 sm:p-14 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-teal-500/10 border border-teal-500/30 flex items-center justify-center mx-auto text-teal-400">
              <Globe className="w-6 h-6" />
            </div>
            <h3 className="text-base sm:text-lg font-bold text-white">
              किसी भी वेबपेज को संथाली में पढ़ें
            </h3>
            <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
              ऊपर किसी भी समाचार या वेबसाइट का लिंक (URL) पेस्ट करें और &quot;संथाली में पढ़ें (Translate)&quot; पर क्लिक करें।
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default WebReader;
