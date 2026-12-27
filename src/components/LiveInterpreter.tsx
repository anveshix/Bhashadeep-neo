import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Square,
  Radio,
  Headphones,
  Speaker,
  Copy,
  Check,
  Trash2,
  WifiOff,
  AlertTriangle,
  Hand,
  ArrowLeft,
  RefreshCw,
} from 'lucide-react';
import {
  LiveDuplexController,
  DuplexStatus,
  DuplexTransport,
  DuplexDirection,
  AudioEnvironment,
  InterpreterTurn,
} from '../lib/liveDuplexEngine';
import { santaliTTS } from '../lib/santaliTTSEngine';

interface LiveInterpreterProps {
  onBackToTranslate?: () => void;
  showToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const STATUS_META: Record<
  DuplexStatus,
  { labelHi: string; labelEn: string; toneClass: string; isLivePulse: boolean }
> = {
  idle: {
    labelHi: 'तैयार',
    labelEn: 'Ready',
    toneClass: 'text-slate-300',
    isLivePulse: false,
  },
  connecting: {
    labelHi: 'जुड़ रहा है...',
    labelEn: 'Connecting',
    toneClass: 'text-mahua-300',
    isLivePulse: true,
  },
  listening: {
    labelHi: 'सुन रहा है',
    labelEn: 'Listening',
    toneClass: 'text-laterite-300',
    isLivePulse: true,
  },
  transcribing: {
    labelHi: 'आवाज़ समझ रहा है',
    labelEn: 'Transcribing',
    toneClass: 'text-sal-300',
    isLivePulse: true,
  },
  translating: {
    labelHi: 'अनुवाद हो रहा है',
    labelEn: 'Translating',
    toneClass: 'text-mahua-300',
    isLivePulse: true,
  },
  speaking: {
    labelHi: 'बोल रहा है',
    labelEn: 'Speaking',
    toneClass: 'text-laterite-300',
    isLivePulse: true,
  },
  fallback: {
    labelHi: 'सिंगल-कॉल स्ट्रीम (Fallback)',
    labelEn: 'Fallback',
    toneClass: 'text-mahua-300',
    isLivePulse: true,
  },
  offline: {
    labelHi: 'ऑफ़लाइन',
    labelEn: 'Offline',
    toneClass: 'text-rose-300',
    isLivePulse: false,
  },
  error: {
    labelHi: 'त्रुटि',
    labelEn: 'Error',
    toneClass: 'text-rose-300',
    isLivePulse: false,
  },
};

export const LiveInterpreter: React.FC<LiveInterpreterProps> = ({
  onBackToTranslate,
  showToast,
}) => {
  const [status, setStatus] = useState<DuplexStatus>('idle');
  const [statusDetail, setStatusDetail] = useState<string>(
    'बातचीत शुरू करने के लिए नीचे टैप करें'
  );
  const [transport, setTransport] = useState<DuplexTransport>('gemini_live_ws');
  const [preferredTransport, setPreferredTransport] =
    useState<DuplexTransport>('gemini_live_ws');
  const [direction, setDirection] = useState<DuplexDirection>('auto');
  const [environment, setEnvironment] =
    useState<AudioEnvironment>('speaker_safe');
  const [pushToTalk, setPushToTalk] = useState<boolean>(false);
  const [pttHoldingDir, setPttHoldingDir] = useState<DuplexDirection | null>(
    null
  );
  const [isSessionRunning, setIsSessionRunning] = useState<boolean>(false);
  const [micVolume, setMicVolume] = useState<number>(0);
  const [liveInputCaption, setLiveInputCaption] = useState<string>('');
  const [liveOutputCaption, setLiveOutputCaption] = useState<string>('');
  const [turns, setTurns] = useState<InterpreterTurn[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedTurnId, setCopiedTurnId] = useState<string | null>(null);
  const [replayingTurnId, setReplayingTurnId] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(() => santaliTTS.isMuted());
  const [isAudioActive, setIsAudioActive] = useState<boolean>(() =>
    santaliTTS.isSpeaking()
  );
  const [ttsEngineLabel, setTtsEngineLabel] = useState<string>(
    () => santaliTTS.getActiveEngineStatus().name
  );

  const controllerRef = useRef<LiveDuplexController | null>(null);
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  // Sync mute & playback state globally with santaliTTS
  useEffect(() => {
    const unsubMute = santaliTTS.onMuteChange((muted) => setIsMuted(muted));
    const unsubPlayback = santaliTTS.onPlaybackChange((speaking, activeId) => {
      setIsAudioActive(speaking);
      setTtsEngineLabel(santaliTTS.getActiveEngineStatus().name);
      if (!speaking) {
        setReplayingTurnId(null);
      } else if (activeId && activeId.startsWith('live-replay-')) {
        setReplayingTurnId(activeId.replace('live-replay-', ''));
      }
    });
    return () => {
      unsubMute();
      unsubPlayback();
    };
  }, []);

  // Create isolated LiveDuplexController lifecycle
  useEffect(() => {
    const controller = new LiveDuplexController({
      onStatusChange: (nextStatus, detail) => {
        setStatus(nextStatus);
        if (detail !== undefined) setStatusDetail(detail);
        if (
          nextStatus === 'idle' ||
          nextStatus === 'error' ||
          nextStatus === 'offline'
        ) {
          setIsSessionRunning(controller.isActive());
        } else {
          setIsSessionRunning(true);
        }
        setTtsEngineLabel(santaliTTS.getActiveEngineStatus().name);
      },
      onTransportChange: (nextTransport) => {
        setTransport(nextTransport);
      },
      onVolumeChange: (vol) => {
        setMicVolume(vol);
      },
      onLiveCaption: (inputCap, outputCap) => {
        setLiveInputCaption(inputCap);
        setLiveOutputCaption(outputCap);
      },
      onTurnUpsert: (turn) => {
        setTurns((prev) => {
          const idx = prev.findIndex((t) => t.id === turn.id);
          if (idx >= 0) {
            const copy = [...prev];
            copy[idx] = turn;
            return copy;
          }
          return [...prev, turn].slice(-40);
        });
      },
      onError: (msg) => {
        setErrorMsg(msg);
      },
    });

    controllerRef.current = controller;

    const handlePageUnload = () => {
      controller.destroy();
    };
    window.addEventListener('pagehide', handlePageUnload);
    window.addEventListener('beforeunload', handlePageUnload);

    return () => {
      window.removeEventListener('pagehide', handlePageUnload);
      window.removeEventListener('beforeunload', handlePageUnload);
      controller.destroy();
      controllerRef.current = null;
    };
  }, []);

  // Auto-scroll conversation feed on new turns or live captions
  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [turns.length, liveInputCaption, liveOutputCaption]);

  const handleToggleLiveSession = useCallback(async () => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    setErrorMsg(null);
    santaliTTS.unlockAudioContext();

    if (ctrl.isActive()) {
      ctrl.stop();
      setIsSessionRunning(false);
      setLiveInputCaption('');
      setLiveOutputCaption('');
      setMicVolume(0);
      return;
    }

    await ctrl.start({
      transport: pushToTalk ? 'single_call_sse' : preferredTransport,
      direction,
      environment,
      pushToTalk,
      voiceName: 'Kore',
    });
  }, [direction, environment, preferredTransport, pushToTalk]);

  const handleDirectionChange = useCallback(
    (nextDir: DuplexDirection) => {
      setDirection(nextDir);
      controllerRef.current?.setDirection(nextDir);
    },
    []
  );

  const handleEnvironmentChange = useCallback((nextEnv: AudioEnvironment) => {
    setEnvironment(nextEnv);
    controllerRef.current?.setEnvironment(nextEnv);
  }, []);

  const handleTransportSelect = useCallback(
    async (nextTransport: DuplexTransport) => {
      setPreferredTransport(nextTransport);
      setTransport(nextTransport);
      const ctrl = controllerRef.current;
      if (ctrl && ctrl.isActive() && !pushToTalk) {
        await ctrl.start({
          transport: nextTransport,
          direction,
          environment,
          pushToTalk: false,
          voiceName: 'Kore',
        });
      }
    },
    [direction, environment, pushToTalk]
  );

  const handleCaptureModeChange = useCallback((nextPtt: boolean) => {
    setPushToTalk(nextPtt);
    setPttHoldingDir(null);
    if (controllerRef.current?.isActive()) {
      controllerRef.current.stop();
      setIsSessionRunning(false);
    }
    if (nextPtt) {
      setTransport('single_call_sse');
    } else {
      setTransport(preferredTransport);
    }
  }, [preferredTransport]);

  const handlePttPressStart = useCallback(
    (dir: DuplexDirection) => {
      setErrorMsg(null);
      setDirection(dir);
      setPttHoldingDir(dir);
      controllerRef.current?.startPushToTalkTurn(dir);
    },
    []
  );

  const handlePttPressEnd = useCallback(() => {
    if (!pttHoldingDir) return;
    setPttHoldingDir(null);
    controllerRef.current?.releasePushToTalkTurn();
  }, [pttHoldingDir]);

  const handleStopAudio = useCallback(() => {
    controllerRef.current?.interruptPlayback();
    santaliTTS.stop();
    setReplayingTurnId(null);
  }, []);

  const handleToggleMute = useCallback(() => {
    santaliTTS.unlockAudioContext();
    santaliTTS.toggleMute();
  }, []);

  const handleReplayTurn = useCallback(
    (turn: InterpreterTurn) => {
      santaliTTS.unlockAudioContext();
      if (replayingTurnId === turn.id) {
        santaliTTS.stop();
        setReplayingTurnId(null);
        return;
      }
      const textToSpeak = turn.santaliDevanagari || turn.translatedText;
      if (!textToSpeak.trim()) return;
      santaliTTS.speak(
        textToSpeak,
        `live-replay-${turn.id}`,
        { lang: 'hi-IN', engine: 'auto' },
        (activeId) => {
          setReplayingTurnId(
            activeId ? activeId.replace('live-replay-', '') : null
          );
        }
      );
    },
    [replayingTurnId]
  );

  const handleCopyTurn = useCallback(
    async (turn: InterpreterTurn) => {
      const payload = turn.santaliOlChiki
        ? `${turn.translatedText}\n${turn.santaliOlChiki}`
        : turn.translatedText;
      try {
        await navigator.clipboard.writeText(payload);
        setCopiedTurnId(turn.id);
        showToast?.('अनुवाद कॉपी हो गया।', 'success');
        setTimeout(() => setCopiedTurnId(null), 1800);
      } catch {
        showToast?.('कॉपी नहीं हो सका।', 'error');
      }
    },
    [showToast]
  );

  const statusMeta = STATUS_META[status] || STATUS_META.idle;
  const activeTransportLabel =
    transport === 'gemini_live_ws'
      ? 'लाइव ऑडियो WS'
      : 'सिंगल-कॉल स्ट्रीम';
  const showStopButton =
    isAudioActive || status === 'speaking' || replayingTurnId !== null;

  return (
    <div className="glass-gold-container w-full max-w-6xl mx-auto flex-1 flex flex-col rounded-2xl overflow-hidden shadow-xl">
      {/* Top Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-mahua-500/20 bg-[#1C150F]/95">
        <div className="flex items-center gap-3 min-w-0">
          {onBackToTranslate && (
            <button
              type="button"
              onClick={onBackToTranslate}
              className="flex items-center justify-center w-10 h-10 rounded-xl border border-mahua-500/30 bg-[#1A130D] text-mahua-300 hover:bg-mahua-500/15 transition-colors cursor-pointer shrink-0"
              title="अनुवाद स्टूडियो में वापस जाएँ"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-100 leading-tight truncate">
              लाइव दुभाषिया स्टूडियो
            </h2>
            <p className="text-xs text-slate-400 truncate mt-0.5">
              आमने-सामने हिंदी ⇄ संथाली रीयल-टाइम वॉइस अनुवाद (संथाल परगना)
            </p>
          </div>
        </div>

        {/* Always-Visible Instant Audio Stop & Mute Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleStopAudio}
            disabled={!showStopButton}
            className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              showStopButton
                ? 'bg-rose-600 hover:bg-rose-500 text-white border-rose-400/70 shadow-sm'
                : 'bg-[#1A130D] text-slate-500 border-slate-700/60 cursor-not-allowed'
            }`}
            title="बोलता हुआ ऑडियो तुरंत रोकें"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>ऑडियो रोकें</span>
          </button>

          <button
            type="button"
            onClick={handleToggleMute}
            aria-pressed={isMuted}
            className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              isMuted
                ? 'bg-rose-950/80 hover:bg-rose-900 text-rose-200 border-rose-500/70'
                : 'bg-laterite-950/70 hover:bg-laterite-900/80 text-laterite-300 border-laterite-500/40'
            }`}
          >
            {isMuted ? (
              <>
                <VolumeX className="w-4 h-4 text-rose-400" />
                <span>म्यूट है</span>
              </>
            ) : (
              <>
                <Volume2 className="w-4 h-4 text-laterite-400" />
                <span>आवाज़ चालू</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main 2-Column Live Workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-4 p-4 sm:p-5 overflow-y-auto custom-scrollbar">
        {/* Left Column: Live Controls & Acoustic Modes */}
        <section className="flex flex-col gap-4 bg-[#17130F] border border-mahua-500/20 rounded-2xl p-4 sm:p-5 h-fit">
          {/* Language Direction Segmented Control */}
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
              बातचीत की दिशा (Direction)
            </div>
            <div className="grid grid-cols-3 gap-1.5 bg-[#140F0A] p-1 rounded-xl border border-slate-800">
              {(
                [
                  { id: 'auto', label: 'ऑटो ⇄' },
                  { id: 'hi_to_sa', label: 'हिंदी → संथाली' },
                  { id: 'sa_to_hi', label: 'संथाली → हिंदी' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleDirectionChange(item.id)}
                  className={`min-h-[42px] px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    direction === item.id
                      ? 'bg-laterite-600 text-white shadow-xs'
                      : 'text-slate-300 hover:bg-slate-800/80'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Primary Mic / Push-to-Talk Trigger */}
          <div className="flex flex-col gap-3">
            {!pushToTalk ? (
              <button
                type="button"
                onClick={handleToggleLiveSession}
                className={`w-full min-h-[64px] rounded-2xl border font-bold text-sm sm:text-base flex items-center justify-center gap-3 transition-all cursor-pointer shadow-md ${
                  isSessionRunning
                    ? 'bg-rose-600 hover:bg-rose-500 text-white border-rose-400/70'
                    : 'bg-gradient-to-r from-laterite-600 to-sal-600 hover:from-laterite-500 hover:to-sal-500 text-white border-laterite-400/50'
                }`}
              >
                {isSessionRunning ? (
                  <>
                    <MicOff className="w-5 h-5" />
                    <span>लाइव बातचीत बंद करें</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-5 h-5" />
                    <span>लाइव दुभाषिया शुरू करें</span>
                  </>
                )}
              </button>
            ) : (
              <div className="grid grid-cols-1 gap-2.5">
                <button
                  type="button"
                  onPointerDown={() => handlePttPressStart('hi_to_sa')}
                  onPointerUp={handlePttPressEnd}
                  onPointerLeave={handlePttPressEnd}
                  onPointerCancel={handlePttPressEnd}
                  className={`w-full min-h-[58px] rounded-2xl border font-bold text-sm flex items-center justify-center gap-2.5 select-none touch-none transition-all cursor-pointer ${
                    pttHoldingDir === 'hi_to_sa'
                      ? 'bg-laterite-500 text-slate-950 border-laterite-300 scale-[0.99]'
                      : 'bg-laterite-950/70 hover:bg-laterite-900/70 text-laterite-200 border-laterite-500/40'
                  }`}
                >
                  <Hand className="w-4 h-4" />
                  <span>दबाकर हिंदी बोलें → संथाली</span>
                </button>
                <button
                  type="button"
                  onPointerDown={() => handlePttPressStart('sa_to_hi')}
                  onPointerUp={handlePttPressEnd}
                  onPointerLeave={handlePttPressEnd}
                  onPointerCancel={handlePttPressEnd}
                  className={`w-full min-h-[58px] rounded-2xl border font-bold text-sm flex items-center justify-center gap-2.5 select-none touch-none transition-all cursor-pointer ${
                    pttHoldingDir === 'sa_to_hi'
                      ? 'bg-mahua-400 text-slate-950 border-mahua-200 scale-[0.99]'
                      : 'bg-mahua-950/60 hover:bg-mahua-900/60 text-mahua-200 border-mahua-500/40'
                  }`}
                >
                  <Hand className="w-4 h-4" />
                  <span>दबाकर संथाली बोलें → हिंदी</span>
                </button>
              </div>
            )}

            {/* Isolated Real-Time Vocal Level Meter */}
            <div className="bg-[#140F0A] border border-slate-800/90 rounded-xl px-3.5 py-3">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="flex items-center gap-2 font-semibold">
                  {statusMeta.isLivePulse ? (
                    <span className="w-2 h-2 rounded-full bg-laterite-400 animate-pulse" />
                  ) : status === 'offline' ? (
                    <WifiOff className="w-3.5 h-3.5 text-rose-400" />
                  ) : (
                    <Radio className="w-3.5 h-3.5 text-slate-500" />
                  )}
                  <span className={statusMeta.toneClass}>
                    {statusMeta.labelHi}
                  </span>
                </span>
                <span className="text-[11px] text-slate-400">
                  {statusMeta.labelEn}
                </span>
              </div>
              <div className="h-2 w-full bg-slate-900 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-laterite-500 via-sal-400 to-mahua-400 transition-all duration-75"
                  style={{ width: `${Math.max(isSessionRunning ? 6 : 0, micVolume)}%` }}
                />
              </div>
              <p className="text-[11.5px] text-slate-400 mt-2 leading-snug">
                {statusDetail}
              </p>
            </div>
          </div>

          {/* Capture Mode: Hands-Free vs Push-to-Talk */}
          <div className="pt-2 border-t border-slate-800/80 space-y-3">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                माइक नियंत्रण (Mic Mode)
              </div>
              <div className="grid grid-cols-2 gap-1.5 bg-[#140F0A] p-1 rounded-xl border border-slate-800">
                <button
                  type="button"
                  onClick={() => handleCaptureModeChange(false)}
                  className={`min-h-[42px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    !pushToTalk
                      ? 'bg-slate-800 text-laterite-300 border border-laterite-500/30'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>हैंड्स-फ़्री</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCaptureModeChange(true)}
                  className={`min-h-[42px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    pushToTalk
                      ? 'bg-slate-800 text-mahua-300 border border-mahua-500/30'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Hand className="w-3.5 h-3.5" />
                  <span>दबाकर बोलें (PTT)</span>
                </button>
              </div>
            </div>

            {/* Acoustic Environment: Speaker Echo Guard vs Headphones Full-Duplex */}
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                ऑडियो सुरक्षा (Echo / Barge-In)
              </div>
              <div className="grid grid-cols-2 gap-1.5 bg-[#140F0A] p-1 rounded-xl border border-slate-800">
                <button
                  type="button"
                  onClick={() => handleEnvironmentChange('speaker_safe')}
                  className={`min-h-[42px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    environment === 'speaker_safe'
                      ? 'bg-slate-800 text-laterite-300 border border-laterite-500/30'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Speaker className="w-3.5 h-3.5" />
                  <span>स्पीकर सुरक्षित</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleEnvironmentChange('headphones_duplex')}
                  className={`min-h-[42px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    environment === 'headphones_duplex'
                      ? 'bg-slate-800 text-sal-300 border border-sal-500/30'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Headphones className="w-3.5 h-3.5" />
                  <span>हेडफ़ोन (Barge-In)</span>
                </button>
              </div>
            </div>

            {/* Streaming Transport Selector */}
            {!pushToTalk && (
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  लाइव इंजन (Streaming Engine)
                </div>
                <div className="grid grid-cols-2 gap-1.5 bg-[#140F0A] p-1 rounded-xl border border-slate-800">
                  <button
                    type="button"
                    onClick={() => handleTransportSelect('gemini_live_ws')}
                    className={`min-h-[42px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      preferredTransport === 'gemini_live_ws'
                        ? 'bg-slate-800 text-laterite-300 border border-laterite-500/30'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Radio className="w-3.5 h-3.5" />
                    <span>लाइव ऑडियो WS</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTransportSelect('single_call_sse')}
                    className={`min-h-[42px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      preferredTransport === 'single_call_sse'
                        ? 'bg-slate-800 text-mahua-300 border border-mahua-500/30'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>सिंगल-कॉल स्ट्रीम</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right Column: Turn-by-Turn Bilingual Interpreter Conversation Feed */}
        <section className="flex flex-col bg-[#17130F] border border-mahua-500/20 rounded-2xl overflow-hidden min-h-[440px]">
          {/* Clean Unboxed Status Metadata Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-slate-800/90 bg-[#161109]">
            <div className="text-xs text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className={`font-bold ${statusMeta.toneClass}`}>
                {statusMeta.labelHi}
              </span>
              <span className="text-slate-600">·</span>
              <span>{activeTransportLabel}</span>
              <span className="text-slate-600">·</span>
              <span className="text-slate-400">{ttsEngineLabel}</span>
            </div>

            {turns.length > 0 && (
              <button
                type="button"
                onClick={() => setTurns([])}
                className="text-xs text-slate-400 hover:text-rose-300 flex items-center gap-1 cursor-pointer transition-colors"
                title="बातचीत का इतिहास साफ़ करें"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>साफ़ करें</span>
              </button>
            )}
          </div>

          {/* Error Notice */}
          {errorMsg && (
            <div className="mx-4 mt-3 px-3.5 py-2.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{errorMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="text-rose-300 hover:text-white font-bold cursor-pointer"
              >
                बंद करें
              </button>
            </div>
          )}

          {/* Live Captions (Streaming In-Progress Turn) */}
          {(liveInputCaption || liveOutputCaption) && (
            <div className="mx-4 mt-3 p-3.5 rounded-xl bg-laterite-950/35 border border-laterite-500/30 space-y-1.5">
              {liveInputCaption && (
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {liveInputCaption}
                </p>
              )}
              {liveOutputCaption && (
                <p className="text-base sm:text-lg font-bold text-laterite-200 leading-relaxed">
                  {liveOutputCaption}
                </p>
              )}
            </div>
          )}

          {/* Scrollable Bilingual Turn History */}
          <div className="flex-1 p-4 sm:p-5 space-y-3.5 overflow-y-auto custom-scrollbar">
            {turns.length === 0 ? (
              <div className="h-full min-h-[300px] flex flex-col items-center justify-center text-center px-4 py-8">
                <div className="w-12 h-12 rounded-2xl bg-laterite-500/10 border border-laterite-500/30 flex items-center justify-center mb-4">
                  <Radio className="w-6 h-6 text-laterite-400" />
                </div>
                <h3 className="text-base font-bold text-slate-100">
                  रीयल-टाइम हिंदी ⇄ संथाली बातचीत शुरू करें
                </h3>
                <p className="text-xs sm:text-sm text-slate-400 max-w-md mt-2 leading-relaxed">
                  बोलें और बिना रुके तुरंत अनुवाद व आवाज़ सुनें। स्पीकर मोड में खुद की आवाज़ का इको अपने-आप रुकता है, और हेडफ़ोन मोड में आप बीच में बोलकर तुरंत रोक सकते हैं।
                </p>
                <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-lg text-left">
                  <div className="p-3 rounded-xl bg-[#140F0A] border border-slate-800">
                    <div className="text-[11px] font-semibold text-laterite-400">
                      हिंदी बोलें
                    </div>
                    <div className="text-xs text-slate-200 mt-1">
                      “नमस्ते, आपका नाम क्या है?”
                    </div>
                    <div className="text-xs text-mahua-300 mt-1 font-medium">
                      जोहार, आमाः ञुतुम चेत् काना?
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#140F0A] border border-slate-800">
                    <div className="text-[11px] font-semibold text-mahua-400">
                      संथाली बोलें
                    </div>
                    <div className="text-xs text-slate-200 mt-1">
                      “इञ् दो दुमका रेञ् ताहेँना।”
                    </div>
                    <div className="text-xs text-laterite-300 mt-1 font-medium">
                      मैं दुमका में रहता हूँ।
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              turns.map((turn) => {
                const timeStr = new Date(turn.timestamp).toLocaleTimeString(
                  'hi-IN',
                  { hour: '2-digit', minute: '2-digit', second: '2-digit' }
                );
                const isReplaying = replayingTurnId === turn.id;
                return (
                  <article
                    key={turn.id}
                    className="rounded-2xl bg-[#1E170F] border border-slate-800/90 p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span>
                        {turn.detectedSourceLang} → {turn.effectiveTargetLang} ·{' '}
                        {timeStr}
                        {turn.latencyMs ? ` · ${turn.latencyMs}ms` : ''}
                      </span>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleReplayTurn(turn)}
                          disabled={!turn.translatedText}
                          className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                            isReplaying
                              ? 'bg-rose-600/20 text-rose-300 border-rose-500/40'
                              : 'bg-[#161109] text-laterite-300 border-slate-700 hover:border-laterite-500/50'
                          }`}
                          title="दोबारा सुनें"
                        >
                          {isReplaying ? (
                            <>
                              <Square className="w-3 h-3 fill-current" />
                              <span>रोकें</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3.5 h-3.5" />
                              <span>सुनें</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyTurn(turn)}
                          disabled={!turn.translatedText}
                          className="min-h-[34px] px-2.5 rounded-lg border border-slate-700 bg-[#161109] text-slate-300 hover:text-white text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                          title="अनुवाद कॉपी करें"
                        >
                          {copiedTurnId === turn.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-laterite-400" />
                              <span>कॉपी</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>कॉपी</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {turn.sourceText && (
                      <p className="text-sm text-slate-300 leading-relaxed">
                        {turn.sourceText}
                      </p>
                    )}

                    {turn.translatedText && (
                      <p className="text-lg sm:text-xl font-bold text-slate-50 leading-relaxed">
                        {turn.translatedText}
                      </p>
                    )}

                    {turn.santaliOlChiki && (
                      <p className="text-base text-mahua-300/95 leading-relaxed pt-1 border-t border-slate-800/80">
                        {turn.santaliOlChiki}
                      </p>
                    )}
                  </article>
                );
              })
            )}
            <div ref={feedEndRef} />
          </div>
        </section>
      </div>
    </div>
  );
};
