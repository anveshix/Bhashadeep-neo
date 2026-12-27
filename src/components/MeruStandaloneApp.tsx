import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  ArrowLeft,
  ArrowRightLeft,
  Copy,
  Check,
  Volume2,
  VolumeX,
  Square,
  Search,
  RefreshCw,
  Database,
  ShieldCheck,
  WifiOff,
  FileSpreadsheet,
} from 'lucide-react';
import {
  meruAutonomousEngine,
  meruHeartbeatMonitor,
  HeartbeatSnapshot,
  MeruCorpusEntry,
  MeruTranslateOutput,
} from '../lib/meruAutonomousEngine';

interface MeruStandaloneAppProps {
  onReturnToPrimary: () => void;
  failoverTriggered?: boolean;
}

interface SyncStatusFileRow {
  fileKey: string;
  schemaStatus: string;
  rowsValid: number;
  rowsRejected: number;
  isDropin: boolean;
}

export const MeruStandaloneApp: React.FC<MeruStandaloneAppProps> = ({
  onReturnToPrimary,
  failoverTriggered = false,
}) => {
  const [heartbeat, setHeartbeat] = useState<HeartbeatSnapshot>(() => meruHeartbeatMonitor.getSnapshot());
  const [inputText, setInputText] = useState('');
  const [direction, setDirection] = useState<'auto' | 'hi_to_sa' | 'sa_to_hi'>('auto');
  const [translating, setTranslating] = useState(false);
  const [result, setResult] = useState<MeruTranslateOutput | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Audio playback & persistent Stop/Mute state
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  // Localized corpus search & sync directory
  const [searchQuery, setSearchQuery] = useState('');
  const [corpusEntries, setCorpusEntries] = useState<MeruCorpusEntry[]>(() =>
    meruAutonomousEngine.getLocalSnapshot()
  );
  const [searchOfflineMode, setSearchOfflineMode] = useState(false);
  const [syncFiles, setSyncFiles] = useState<SyncStatusFileRow[]>([]);
  const [checkingHealth, setCheckingHealth] = useState(false);

  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const unsub = meruHeartbeatMonitor.subscribe(setHeartbeat);
    void meruAutonomousEngine.refreshOfflineSnapshot().then(snap => {
      if (snap.length > 0 && !searchQuery.trim()) {
        setCorpusEntries(snap.slice(0, 30));
      }
    });

    // Fetch live CSV sync manifest when reachable
    fetch('/api/corpus/sync-status')
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (Array.isArray(data?.files)) {
          setSyncFiles(data.files);
        }
      })
      .catch(() => {});

    return () => {
      unsub();
      meruAutonomousEngine.stopSpeech();
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, []);

  const handleTranslate = useCallback(
    async (overrideText?: string, overrideDir?: 'auto' | 'hi_to_sa' | 'sa_to_hi') => {
      const textToRun = (overrideText ?? inputText).trim();
      if (!textToRun) return;
      setTranslating(true);
      try {
        const out = await meruAutonomousEngine.translateAutonomous(
          textToRun,
          overrideDir ?? direction,
          'deva'
        );
        setResult(out);
      } finally {
        setTranslating(false);
      }
    },
    [inputText, direction]
  );

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    searchTimerRef.current = setTimeout(async () => {
      const res = await meruAutonomousEngine.searchCorpusAutonomous(value, 30);
      setCorpusEntries(res.results);
      setSearchOfflineMode(res.offlineFallback);
    }, 180);
  };

  const handleCopy = (label: string, text: string) => {
    if (!text) return;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedField(label);
    setTimeout(() => setCopiedField(null), 1600);
  };

  const handleSpeak = (text: string, isSantali: boolean) => {
    if (!text) return;
    meruAutonomousEngine.speakAutonomous(text, isSantali, setIsSpeaking);
  };

  const handleStopSpeech = () => {
    meruAutonomousEngine.stopSpeech();
    setIsSpeaking(false);
  };

  const handleToggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    meruAutonomousEngine.setMuted(next);
    if (next) setIsSpeaking(false);
  };

  const handleManualHealthCheck = async () => {
    setCheckingHealth(true);
    try {
      await meruHeartbeatMonitor.checkNow();
      const res = await fetch('/api/corpus/sync-status');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.files)) setSyncFiles(data.files);
      }
    } catch {
      // Ignore if offline
    } finally {
      setCheckingHealth(false);
    }
  };

  const primaryHealthy = heartbeat.primaryStatus === 'healthy';
  const adminTemplates = corpusEntries.filter(c => c.isDropin).slice(0, 6);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Top Navigation & Operational Status Bar (Single-Elevation Contract) */}
      <header className="sticky top-0 z-30 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-bold tracking-tight truncate">
                Meru AI
              </h1>
              <span className="text-xs text-slate-500 dark:text-slate-400 hidden sm:inline">
                Autonomous Backup Subsystem
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate font-mono tabular-nums">
              {primaryHealthy ? 'Primary: Nominal' : `Primary: ${heartbeat.primaryStatus.toUpperCase()}`}
              {' · '}
              {heartbeat.meruStatus === 'operational' ? 'SQLite WAL Active' : 'Browser Offline Cache'}
              {' · '}
              {heartbeat.csvCorpusCount > 0 ? `${heartbeat.csvCorpusCount.toLocaleString()} synced entries` : `${corpusEntries.length} local templates`}
              {' · '}
              0 Cloud API Tokens
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Persistent Always-Accessible Stop / Mute Audio Controls */}
          {isSpeaking && (
            <button
              type="button"
              onClick={handleStopSpeech}
              className="min-h-[40px] px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop Audio</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={isMuted ? 'Unmute local speech' : 'Mute local speech'}
            className={`min-h-[40px] px-3 rounded-lg border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
              isMuted
                ? 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span className="hidden sm:inline">{isMuted ? 'Muted' : 'Audio On'}</span>
          </button>

          <button
            type="button"
            onClick={onReturnToPrimary}
            className="min-h-[40px] px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-laterite-600 dark:hover:bg-laterite-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>BHASHA DEEP:Neo</span>
          </button>
        </div>
      </header>

      {/* Failover Context Notice (Shown only when primary degradation triggered Meru) */}
      {(failoverTriggered || !primaryHealthy) && (
        <div className="bg-mahua-50 dark:bg-mahua-950/50 border-b border-mahua-200 dark:border-mahua-900 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-mahua-900 dark:text-mahua-200">
          <div className="flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0 text-mahua-600 dark:text-mahua-400" />
            <span>
              <strong>Autonomous Continuity Active:</strong>{' '}
              {heartbeat.reason || 'Primary cloud dependencies degraded. Meru AI is handling Santali–Hindi translation and speech locally.'}
            </span>
          </div>
          <button
            type="button"
            onClick={handleManualHealthCheck}
            disabled={checkingHealth}
            className="px-3 py-1.5 rounded-md border border-mahua-300 dark:border-mahua-700 bg-white dark:bg-slate-900 text-mahua-900 dark:text-mahua-200 font-semibold flex items-center gap-1.5 hover:bg-mahua-100 dark:hover:bg-mahua-900/40 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingHealth ? 'animate-spin' : ''}`} />
            <span>Re-check Primary</span>
          </button>
        </div>
      )}

      {/* Main Two-Column Autonomous Workspace */}
      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1">
        {/* Left Column: Standalone Bilingual Translator & Local TTS (7 cols) */}
        <section className="lg:col-span-7 flex flex-col gap-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Autonomous Bilingual Translator
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Hindi / English ↔ Santhal Pargana Santali (Devanagari, Ol Chiki &amp; Roman)
                </p>
              </div>

              <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-lg p-0.5 bg-slate-50 dark:bg-slate-950 text-xs font-semibold">
                {(
                  [
                    { id: 'auto', label: 'Auto' },
                    { id: 'hi_to_sa', label: 'Hindi → Santali' },
                    { id: 'sa_to_hi', label: 'Santali → Hindi' },
                  ] as const
                ).map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDirection(opt.id)}
                    className={`px-2.5 py-1.5 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      direction === opt.id
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="meru-input" className="sr-only">
                Enter Hindi, English, or Santali text to translate
              </label>
              <textarea
                id="meru-input"
                rows={4}
                value={inputText}
                onChange={e => setInputText(e.target.value)}
                onKeyDown={e => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    void handleTranslate();
                  }
                }}
                placeholder="हिंदी, अंग्रेजी या संथाली (देवनागरी / ᱚᱞ ᱪᱤᱠᱤ) लिखें... उदाहरण: विद्यालय में आपका स्वागत है"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-laterite-500 resize-y"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {inputText.length} chars · Ctrl+Enter to translate
              </span>
              <div className="flex items-center gap-2">
                {inputText && (
                  <button
                    type="button"
                    onClick={() => {
                      setInputText('');
                      setResult(null);
                      handleStopSpeech();
                    }}
                    className="min-h-[42px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleTranslate()}
                  disabled={translating || !inputText.trim()}
                  className="min-h-[42px] px-5 rounded-lg bg-laterite-600 hover:bg-laterite-700 disabled:opacity-50 text-white text-sm font-semibold flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <ArrowRightLeft className="w-4 h-4" />
                  <span>{translating ? 'Translating...' : 'Translate Locally'}</span>
                </button>
              </div>
            </div>

            {/* Translation Output Area */}
            {result ? (
              <div className="mt-1 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  <span>
                    Source: {result.matchSource} · Mode: {result.executionMode} · {result.processingTimeMs} ms · Confidence: {Math.round(result.confidence * 100)}%
                  </span>
                  <span className="text-laterite-700 dark:text-laterite-400 font-semibold">
                    0 External API Tokens
                  </span>
                </div>

                {/* Primary Output Script (Devanagari / Hindi) */}
                <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-4">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {result.direction === 'sa_to_hi' ? 'Hindi Translation' : 'Santali (Devanagari · Utrahi Standard)'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSpeak(result.translatedDevanagari, result.direction === 'hi_to_sa')}
                        className="min-h-[34px] px-2.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Speak</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopy('deva', result.translatedDevanagari)}
                        className="min-h-[34px] px-2.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
                      >
                        {copiedField === 'deva' ? <Check className="w-3.5 h-3.5 text-laterite-600" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedField === 'deva' ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>
                  <p className="text-lg font-semibold leading-relaxed text-slate-900 dark:text-slate-50">
                    {result.translatedDevanagari}
                  </p>
                </div>

                {/* Ol Chiki & Roman Script Bridge */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3.5 bg-white dark:bg-slate-900">
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        Ol Chiki Script (ᱚᱞ ᱪᱤᱠᱤ)
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy('olck', result.translatedOlChiki)}
                        className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                      >
                        {copiedField === 'olck' ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <p className="text-base font-medium text-slate-900 dark:text-slate-100 break-words">
                      {result.translatedOlChiki || '—'}
                    </p>
                  </div>

                  {(result.translatedRoman || result.englishReference) && (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3.5 bg-white dark:bg-slate-900">
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        Roman / English Reference
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-300 break-words">
                      {result.translatedRoman || result.englishReference}
                    </p>
                  </div>
                  )}
                </div>
              </div>
            ) : (
              /* Quick Administrative Templates Bar from Automated CSV Sync */
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                  Quick Administrative &amp; School Templates (CSV-Synced · Instant 0-Token)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {adminTemplates.map(tpl => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        setInputText(tpl.hindi);
                        setDirection('hi_to_sa');
                        void handleTranslate(tpl.hindi, 'hi_to_sa');
                      }}
                      className="text-left px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600 bg-slate-50/60 dark:bg-slate-950/60 transition-colors cursor-pointer"
                    >
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 line-clamp-1">
                        {tpl.hindi}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                        {tpl.santaliDevanagari}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Synchronized CSV Registry Table (Real Backend Manifest — No Fake Metrics) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Automated Backend CSV Sync Registry
                </h3>
              </div>
              <button
                type="button"
                onClick={handleManualHealthCheck}
                disabled={checkingHealth}
                className="text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checkingHealth ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            {syncFiles.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-3 font-semibold">CSV Source</th>
                      <th className="py-2 px-3 font-semibold">Schema</th>
                      <th className="py-2 px-3 font-semibold text-right">Valid Rows</th>
                      <th className="py-2 pl-3 font-semibold text-right">Rejected</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
                    {syncFiles.map(f => (
                      <tr key={f.fileKey} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2 pr-3 font-sans font-medium text-slate-800 dark:text-slate-200">
                          {f.fileKey}
                        </td>
                        <td className="py-2 px-3">
                          <span
                            className={
                              f.schemaStatus === 'valid'
                                ? 'text-laterite-700 dark:text-laterite-400 font-semibold'
                                : 'text-mahua-700 dark:text-mahua-400 font-semibold'
                            }
                          >
                            {f.schemaStatus}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right text-slate-700 dark:text-slate-300">
                          {f.rowsValid.toLocaleString()}
                        </td>
                        <td className="py-2 pl-3 text-right text-slate-500 dark:text-slate-400">
                          {f.rowsRejected.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Running from local browser corpus snapshot ({corpusEntries.length} cached templates ready).
              </p>
            )}
          </div>
        </section>

        {/* Right Column: Localized SQLite WAL Corpus & Dictionary Search (5 cols) */}
        <aside className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col gap-4 max-h-[780px]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-slate-600 dark:text-slate-400" />
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Local Corpus Lookup
              </h2>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {searchOfflineMode ? 'Browser Snapshot' : 'SQLite WAL'} · {corpusEntries.length} shown
            </span>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => handleSearchChange(e.target.value)}
              placeholder="Search Hindi, Santali, Ol Chiki, Roman, English..."
              className="w-full min-h-[42px] pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-laterite-500"
            />
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 pr-1">
            {corpusEntries.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                No matching entries found for &ldquo;{searchQuery}&rdquo;.
              </div>
            ) : (
              corpusEntries.map(entry => (
                <div
                  key={entry.id}
                  className="py-3 flex items-start justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 px-2 rounded-lg transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setInputText(entry.hindi || entry.santaliDevanagari);
                      setDirection('hi_to_sa');
                      void handleTranslate(entry.hindi || entry.santaliDevanagari, 'hi_to_sa');
                    }}
                    className="text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 break-words">
                      {entry.hindi || entry.english}
                    </div>
                    <div className="text-sm text-laterite-700 dark:text-laterite-400 font-medium mt-0.5 break-words">
                      {entry.santaliDevanagari}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 break-words">
                      {entry.santaliOlChiki}
                      {entry.santaliRoman ? ` · ${entry.santaliRoman}` : ''}
                    </div>
                    <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
                      {entry.category}
                      {entry.isDropin ? ' · Synced Drop-in' : ''}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSpeak(entry.santaliDevanagari, true)}
                    aria-label={`Speak ${entry.santaliDevanagari}`}
                    className="min-w-[36px] min-h-[36px] rounded-md border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </aside>
      </main>
    </div>
  );
};
