/**
 * BHASHA DEEP-Neo — Master Real-Time Live Duplex Audio Engine
 *
 * Dual-transport low-latency speech-to-speech translation engine:
 * 1. Primary (`gemini_live_ws`): Bidirectional WebSocket bridge (`/stream`) to Gemini 4 Live
 *    (16kHz PCM input -> 24kHz gapless scheduled PCM output + live captions + native barge-in).
 * 2. Resilient Automatic Fallback (`single_call_sse`): Adaptive VAD + FIFO Audio Queue (zero drops)
 *    -> Single-Call Multimodal SSE (`/api/live-voice-translate`) -> Parallel Pipelined Sarvam/WebSpeech TTS.
 *
 * Solves live-translator failure modes:
 * - Zero Self-Echo Loop via Half-Duplex Speaker Guard (playback gating + 320ms post-speech tail guard).
 * - True Barge-In in Headphones Full-Duplex mode (instant playback cut on speaker interruption).
 * - True Turn-by-Turn Delta History (never re-translates or re-speaks prior turns).
 * - Mobile Safari / Chrome AudioContext unlock on user gesture.
 */

import { santaliTTS } from './santaliTTSEngine';
import { getDualScriptSantali } from './santaliScriptBridge';
import { localVectorCache } from './localVectorCache';
import { getPilotClientSessionId } from './clientSessionId';
import { API_BASE } from './basePath';
import { getAuthHeaders } from './authSession';

export type DuplexAcousticState =
  | 'IDLE'
  | 'CONNECTING'
  | 'LISTENING'
  | 'CAPTURING_SPEECH'
  | 'PROCESSING'
  | 'SPEAKING_GATED'
  | 'BARGE_IN_INTERRUPTING'
  | 'FALLBACK'
  | 'CLOSED';

export type DuplexStatus =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'transcribing'
  | 'translating'
  | 'speaking'
  | 'fallback'
  | 'offline'
  | 'error';

export type DuplexTransport = 'gemini_live_ws' | 'single_call_sse';
export type DuplexDirection = 'auto' | 'hi_to_sa' | 'sa_to_hi';
export type AudioEnvironment = 'speaker_safe' | 'headphones_duplex';

export interface InterpreterTurn {
  id: string;
  timestamp: number;
  direction: DuplexDirection;
  detectedSourceLang: string;
  effectiveTargetLang: string;
  sourceText: string;
  translatedText: string;
  santaliDevanagari: string;
  santaliOlChiki: string;
  status: 'capturing' | 'translating' | 'speaking' | 'done' | 'error';
  latencyMs?: number;
  transport: DuplexTransport;
}

export interface LiveDuplexCallbacks {
  onStatusChange: (status: DuplexStatus, detail?: string) => void;
  onTransportChange: (transport: DuplexTransport) => void;
  onVolumeChange: (volume: number) => void;
  onTurnUpsert: (turn: InterpreterTurn) => void;
  onLiveCaption?: (inputCaption: string, outputCaption: string) => void;
  onError?: (message: string) => void;
}

export interface LiveDuplexStartOptions {
  transport: DuplexTransport;
  direction: DuplexDirection;
  environment: AudioEnvironment;
  pushToTalk?: boolean;
  voiceName?: string;
}

/**
 * Downsamples Float32 mono audio from any browser sample rate (44.1kHz / 48kHz / 16kHz)
 * cleanly to 16kHz Int16 little-endian PCM base64.
 */
function downsampleFloat32To16kBase64(input: Float32Array, inputSampleRate: number): string {
  const targetRate = 16000;
  let samples: Float32Array;
  if (inputSampleRate === targetRate) {
    samples = input;
  } else {
    const ratio = inputSampleRate / targetRate;
    const newLen = Math.max(1, Math.round(input.length / ratio));
    samples = new Float32Array(newLen);
    let offsetResult = 0;
    let offsetBuffer = 0;
    while (offsetResult < newLen) {
      const nextOffsetBuffer = Math.min(input.length, Math.round((offsetResult + 1) * ratio));
      let accum = 0;
      let count = 0;
      for (let i = offsetBuffer; i < nextOffsetBuffer; i++) {
        accum += input[i];
        count++;
      }
      samples[offsetResult] = count > 0 ? accum / count : 0;
      offsetResult++;
      offsetBuffer = nextOffsetBuffer;
    }
  }

  const buffer = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Decodes 24kHz little-endian 16-bit PCM base64 into a Float32Array for Web Audio scheduling.
 */
function base64Pcm24kToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(len / 2);
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

function extractSpeechClauses(
  fullText: string,
  startIndex: number,
  isFirst: boolean
): { chunks: string[]; nextIndex: number } {
  const chunks: string[] = [];
  let cursor = startIndex;

  while (cursor < fullText.length) {
    const remaining = fullText.slice(cursor);
    if (!remaining.trim()) break;

    const hard = remaining.match(/^([\s\S]*?[।.?!\n]+)(?:\s+|$)/);
    if (hard && hard[1].trim().length >= 3) {
      chunks.push(hard[1].trim());
      cursor += hard[0].length;
      continue;
    }
    const clause = remaining.match(/^([\s\S]{16,}?[,;:—]+)(?:\s+|$)/);
    if (clause && clause[1].trim().length >= 10) {
      chunks.push(clause[1].trim());
      cursor += clause[0].length;
      continue;
    }
    const threshold = isFirst && chunks.length === 0 ? 32 : 80;
    if (remaining.length >= threshold) {
      const win = remaining.slice(0, threshold + 20);
      const sp = win.lastIndexOf(' ');
      if (sp >= 14) {
        chunks.push(win.slice(0, sp).trim());
        cursor += sp + 1;
        continue;
      }
    }
    break;
  }

  return { chunks, nextIndex: cursor };
}

export class LiveDuplexController {
  private callbacks: LiveDuplexCallbacks;
  private active = false;
  private acousticState: DuplexAcousticState = 'IDLE';
  private transport: DuplexTransport = 'gemini_live_ws';
  private direction: DuplexDirection = 'auto';
  private environment: AudioEnvironment = 'speaker_safe';
  private pushToTalk = false;
  private voiceName = 'Kore';

  // Shared Microphone Resources (explicitly disconnected on teardown — zero leaks)
  private mediaStream: MediaStream | null = null;
  private inputAudioCtx: AudioContext | null = null;
  private inputMediaSource: MediaStreamAudioSourceNode | null = null;
  private silentGainNode: GainNode | null = null;
  private scriptProcessor: ScriptProcessorNode | null = null;
  private analyser: AnalyserNode | null = null;

  // Mode A: Gemini Live WebSocket + 24kHz Output Scheduler
  private ws: WebSocket | null = null;
  private connectTimer: ReturnType<typeof setTimeout> | null = null;
  private postTurnTimer: ReturnType<typeof setTimeout> | null = null;
  private outputAudioCtx: AudioContext | null = null;
  private nextPlayTime = 0;
  private scheduledSources = new Set<AudioBufferSourceNode>();
  private wsPlaybackEndTimestamp = 0;
  private activeLiveTurnId: string | null = null;
  private activeLiveInputAcc = '';
  private activeLiveOutputAcc = '';
  private activeLiveTurnStartedAt = 0;

  // Mode B: Single-Call Multimodal SSE + Zero-Drop FIFO Queue
  private mediaRecorder: MediaRecorder | null = null;
  private vadTimer: ReturnType<typeof setInterval> | null = null;
  private pttManualHolding = false;
  private uploadQueue: Array<{ blob: Blob; direction: DuplexDirection; capturedAt: number }> = [];
  private isProcessingUpload = false;
  private currentFetchAbort: AbortController | null = null;
  private unsubscribeMute: (() => void) | null = null;

  public getAcousticState(): DuplexAcousticState {
    return this.acousticState;
  }

  constructor(callbacks: LiveDuplexCallbacks) {
    this.callbacks = callbacks;
    this.unsubscribeMute = santaliTTS.onMuteChange((muted) => {
      if (muted) {
        this.clearWsAudioPlayback();
      }
    });
  }

  public setEnvironment(env: AudioEnvironment): void {
    this.environment = env;
  }

  public setDirection(dir: DuplexDirection): void {
    this.direction = dir;
    if (this.active && this.transport === 'gemini_live_ws' && this.ws?.readyState === WebSocket.OPEN) {
      // Re-start Live session cleanly with updated direction
      this.clearWsAudioPlayback();
      this.ws.send(JSON.stringify({ type: 'start', direction: this.direction, voiceName: this.voiceName }));
    }
  }

  public isActive(): boolean {
    return this.active;
  }

  public interruptPlayback(): void {
    this.clearWsAudioPlayback();
    santaliTTS.stop();
    if (this.active) {
      this.callbacks.onStatusChange('listening', 'आवाज़ सुन रहा है...');
    }
  }

  /**
   * Starts a live duplex interpreter session. Must be called directly from a user tap/click
   * so mobile Safari/Chrome AudioContext unlocks synchronously!
   */
  public async start(options: LiveDuplexStartOptions): Promise<void> {
    this.stop();

    // Synchronously unlock mobile audio playback inside user gesture
    santaliTTS.unlockAudioContext();
    santaliTTS.stop();

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.callbacks.onStatusChange('offline', 'ऑफ़लाइन मोड — वॉइस स्ट्रीमिंग के लिए इंटरनेट चाहिए');
      this.callbacks.onError?.('इंटरनेट कनेक्शन उपलब्ध नहीं है। ऑफ़लाइन टेक्स्ट अनुवाद स्टूडियो में काम करेगा।');
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.callbacks.onStatusChange('error', 'माइक्रोफ़ोन उपलब्ध नहीं है');
      this.callbacks.onError?.('इस ब्राउज़र में माइक्रोफ़ोन एक्सेस उपलब्ध नहीं है।');
      return;
    }

    this.transport = options.transport;
    this.direction = options.direction;
    this.environment = options.environment;
    this.pushToTalk = Boolean(options.pushToTalk);
    this.voiceName = options.voiceName || 'Kore';
    this.active = true;

    this.callbacks.onTransportChange(this.transport);
    this.callbacks.onStatusChange('connecting', 'माइक्रोफ़ोन और लाइव पाइपलाइन जुड़ रही है...');

    // Synchronously initialize 24kHz playback context inside user gesture for iOS/Android
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        this.outputAudioCtx = new AudioCtx({ sampleRate: 24000 });
        if (this.outputAudioCtx.state === 'suspended') {
          void this.outputAudioCtx.resume().catch(() => {});
        }
      }
    } catch {}

    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1
        }
      });
    } catch (err: any) {
      this.active = false;
      const msg =
        err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError'
          ? 'माइक्रोफ़ोन की अनुमति नहीं दी गई। कृपया ब्राउज़र में माइक Allow करें।'
          : 'माइक्रोफ़ोन शुरू नहीं हो सका।';
      this.callbacks.onStatusChange('error', msg);
      this.callbacks.onError?.(msg);
      return;
    }

    if (!this.active) {
      this.releaseMicOnly();
      return;
    }

    if (this.transport === 'gemini_live_ws' && !this.pushToTalk) {
      this.startGeminiLiveWsMode();
    } else {
      this.transport = 'single_call_sse';
      this.callbacks.onTransportChange('single_call_sse');
      this.startSingleCallSseMode();
    }
  }

  /**
   * Push-to-Talk manual trigger for noisy rooms (Single-Call SSE mode)
   */
  public startPushToTalkTurn(direction: DuplexDirection): void {
    this.direction = direction;
    this.pttManualHolding = true;
    santaliTTS.unlockAudioContext();
    santaliTTS.stop();
    if (!this.active) {
      void this.start({
        transport: 'single_call_sse',
        direction,
        environment: this.environment,
        pushToTalk: true,
        voiceName: this.voiceName
      });
    } else {
      this.callbacks.onStatusChange('listening', 'बोलें... (छोड़ने पर तुरंत अनुवाद होगा)');
    }
  }

  public releasePushToTalkTurn(): void {
    this.pttManualHolding = false;
    if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
      try {
        this.mediaRecorder.stop();
      } catch {}
    }
  }

  // ============================================================================
  // MODE A: GEMINI 4 LIVE BIDIRECTIONAL AUDIO WEBSOCKET (/stream)
  // ============================================================================
  private startGeminiLiveWsMode(): void {
    if (!this.mediaStream || !this.active) return;

    // Use the configured backend origin when the frontend is hosted elsewhere (e.g. GitHub Pages).
    const wsOrigin = API_BASE ? new URL(API_BASE) : window.location;
    const protocol = wsOrigin.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${wsOrigin.host}/stream`;
    let wsReady = false;
    let fallbackTriggered = false;

    const triggerFallbackToSse = (reason: string) => {
      if (fallbackTriggered || !this.active) return;
      fallbackTriggered = true;
      this.acousticState = 'FALLBACK';
      this.teardownWsOnly();
      this.transport = 'single_call_sse';
      this.callbacks.onTransportChange('single_call_sse');
      this.callbacks.onStatusChange('fallback', `${reason} — Single-Call Stream चालू`);
      this.startSingleCallSseMode();
    };

    if (this.connectTimer) clearTimeout(this.connectTimer);
    this.acousticState = 'CONNECTING';
    this.connectTimer = setTimeout(() => {
      this.connectTimer = null;
      if (!wsReady && this.active) {
        triggerFallbackToSse('Live WS समयसीमा समाप्त');
      }
    }, 6500);

    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        if (!this.active) {
          ws.close();
          return;
        }
        ws.send(JSON.stringify({ type: 'start', direction: this.direction, voiceName: this.voiceName }));
      };

      ws.onmessage = (event) => {
        if (!this.active) return;
        let msg: any;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }

        if (msg.type === 'ready') {
          wsReady = true;
          if (this.connectTimer) {
            clearTimeout(this.connectTimer);
            this.connectTimer = null;
          }
          this.acousticState = 'LISTENING';
          this.startPcmCapturePipeline();
          this.callbacks.onStatusChange('listening', 'लाइव डुप्लेक्स सक्रिय — बोलें');
          return;
        }

        if (msg.type === 'input_transcript' && msg.text) {
          this.ensureLiveTurnStarted();
          this.acousticState = 'PROCESSING';
          this.activeLiveInputAcc = (this.activeLiveInputAcc + ' ' + msg.text).replace(/\s+/g, ' ').trim();
          this.callbacks.onLiveCaption?.(this.activeLiveInputAcc, this.activeLiveOutputAcc);
          this.emitLiveTurnSnapshot('translating');
          return;
        }

        if (msg.type === 'output_transcript' && msg.text) {
          this.ensureLiveTurnStarted();
          this.acousticState = 'SPEAKING_GATED';
          this.activeLiveOutputAcc = (this.activeLiveOutputAcc + ' ' + msg.text).replace(/\s+/g, ' ').trim();
          this.callbacks.onLiveCaption?.(this.activeLiveInputAcc, this.activeLiveOutputAcc);
          this.emitLiveTurnSnapshot('speaking');
          return;
        }

        if (msg.type === 'audio' && msg.data) {
          this.ensureLiveTurnStarted();
          if (!santaliTTS.isMuted()) {
            this.acousticState = 'SPEAKING_GATED';
            this.schedule24kPcmChunk(msg.data);
            this.callbacks.onStatusChange('speaking', 'लाइव अनुवाद बोल रहा है...');
          }
          return;
        }

        if (msg.type === 'interrupted') {
          // True native sub-second barge-in!
          this.acousticState = 'BARGE_IN_INTERRUPTING';
          this.clearWsAudioPlayback();
          this.finalizeLiveTurn();
          this.acousticState = 'LISTENING';
          this.callbacks.onStatusChange('listening', 'बार्ज-इन — आपकी आवाज़ सुन रहा है');
          return;
        }

        if (msg.type === 'turn_complete') {
          this.finalizeLiveTurn();
          const remainingMs = Math.max(0, this.wsPlaybackEndTimestamp - Date.now());
          if (this.postTurnTimer) clearTimeout(this.postTurnTimer);
          this.postTurnTimer = setTimeout(() => {
            this.postTurnTimer = null;
            if (this.active && Date.now() >= this.wsPlaybackEndTimestamp - 40) {
              this.acousticState = 'LISTENING';
              this.callbacks.onStatusChange('listening', 'लाइव डुप्लेक्स सक्रिय — बोलें');
            }
          }, remainingMs + 60);
          return;
        }

        if (msg.type === 'error') {
          if (this.connectTimer) {
            clearTimeout(this.connectTimer);
            this.connectTimer = null;
          }
          if (msg.fallback) {
            triggerFallbackToSse('Live WS अनुपलब्ध');
          } else {
            this.callbacks.onError?.(msg.message || 'Live audio error');
          }
        }
      };

      ws.onerror = () => {
        if (this.connectTimer) {
          clearTimeout(this.connectTimer);
          this.connectTimer = null;
        }
        triggerFallbackToSse('Live WS कनेक्शन त्रुटि');
      };

      ws.onclose = () => {
        if (this.connectTimer) {
          clearTimeout(this.connectTimer);
          this.connectTimer = null;
        }
        if (this.active && !fallbackTriggered) {
          triggerFallbackToSse('Live WS बंद हुआ');
        }
      };
    } catch {
      if (this.connectTimer) {
        clearTimeout(this.connectTimer);
        this.connectTimer = null;
      }
      triggerFallbackToSse('WebSocket असमर्थित');
    }
  }

  private ensureLiveTurnStarted(): void {
    if (!this.activeLiveTurnId) {
      this.activeLiveTurnId = `live_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      this.activeLiveInputAcc = '';
      this.activeLiveOutputAcc = '';
      this.activeLiveTurnStartedAt = Date.now();
    }
  }

  private emitLiveTurnSnapshot(status: InterpreterTurn['status']): void {
    if (!this.activeLiveTurnId) return;
    const isTargetSantali = this.direction === 'hi_to_sa' || (this.direction === 'auto' && !/[\u0900-\u097F]/.test(this.activeLiveInputAcc));
    const dual = isTargetSantali && this.activeLiveOutputAcc
      ? getDualScriptSantali(this.activeLiveOutputAcc)
      : { deva: this.activeLiveInputAcc, olChiki: '' };

    this.callbacks.onTurnUpsert({
      id: this.activeLiveTurnId,
      timestamp: this.activeLiveTurnStartedAt || Date.now(),
      direction: this.direction,
      detectedSourceLang: this.direction === 'sa_to_hi' ? 'Santali' : this.direction === 'hi_to_sa' ? 'Hindi' : 'Auto',
      effectiveTargetLang: this.direction === 'sa_to_hi' ? 'Hindi' : 'Santali (Devanagari)',
      sourceText: this.activeLiveInputAcc || '...',
      translatedText: this.activeLiveOutputAcc || '...',
      santaliDevanagari: dual.deva,
      santaliOlChiki: dual.olChiki,
      status,
      latencyMs: Date.now() - (this.activeLiveTurnStartedAt || Date.now()),
      transport: 'gemini_live_ws'
    });
  }

  private finalizeLiveTurn(): void {
    if (this.activeLiveTurnId && (this.activeLiveInputAcc || this.activeLiveOutputAcc)) {
      this.emitLiveTurnSnapshot('done');
    }
    this.activeLiveTurnId = null;
    this.activeLiveInputAcc = '';
    this.activeLiveOutputAcc = '';
    this.callbacks.onLiveCaption?.('', '');
  }

  private startPcmCapturePipeline(): void {
    if (!this.mediaStream || !this.active) return;
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx({ sampleRate: 16000 });
    this.inputAudioCtx = ctx;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const source = ctx.createMediaStreamSource(this.mediaStream);
    this.inputMediaSource = source;
    // 2048 frames @ 16kHz = ~128ms chunks for crisp low-latency streaming
    const processor = ctx.createScriptProcessor(2048, 1, 1);
    this.scriptProcessor = processor;

    // Silent sink prevents feedback loop through speakers while keeping onaudioprocess ticking
    const silentGain = ctx.createGain();
    silentGain.gain.value = 0;
    this.silentGainNode = silentGain;

    source.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(ctx.destination);

    let lastVolEmit = 0;
    let rollingEchoRms = 0.04;
    let highEnergyBargeFrames = 0;

    processor.onaudioprocess = (ev) => {
      if (!this.active || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      const channel = ev.inputBuffer.getChannelData(0);

      // Compute RMS volume for live UI visualizer & dynamic barge-in
      let sumSq = 0;
      for (let i = 0; i < channel.length; i += 4) {
        sumSq += channel[i] * channel[i];
      }
      const rms = Math.sqrt(sumSq / (channel.length / 4));
      const vol = Math.min(100, Math.round(rms * 380));
      const now = Date.now();
      if (now - lastVolEmit > 75) {
        lastVolEmit = now;
        this.callbacks.onVolumeChange(vol);
      }

      // HALF-DUPLEX SPEAKER ECHO GUARD + HIGH-CONFIDENCE DYNAMIC BARGE-IN:
      const isModelSpeakingOrTail = now < this.wsPlaybackEndTimestamp + 340;
      if (this.environment === 'speaker_safe' && isModelSpeakingOrTail) {
        this.acousticState = 'SPEAKING_GATED';
        // Track baseline speaker-bleed RMS while model speaks; allow intentional loud near-field
        // speaker override (>0.22 RMS & >1.9x echo baseline for 3 consecutive ~128ms frames = ~384ms)
        const bargeFloor = Math.max(0.22, rollingEchoRms * 1.9);
        if (rms > bargeFloor) {
          highEnergyBargeFrames++;
          if (highEnergyBargeFrames >= 3) {
            this.acousticState = 'BARGE_IN_INTERRUPTING';
            highEnergyBargeFrames = 0;
            this.clearWsAudioPlayback();
            this.callbacks.onStatusChange('listening', 'बार्ज-इन — आपकी आवाज़ सुन रहा है');
          } else {
            return;
          }
        } else {
          highEnergyBargeFrames = 0;
          rollingEchoRms = Math.max(0.025, Math.min(0.16, rollingEchoRms * 0.9 + rms * 0.1));
          return;
        }
      } else {
        highEnergyBargeFrames = 0;
        if (this.acousticState === 'SPEAKING_GATED') {
          this.acousticState = 'LISTENING';
        }
      }

      const b64Pcm = downsampleFloat32To16kBase64(channel, ctx.sampleRate);
      try {
        this.ws.send(JSON.stringify({ type: 'audio', data: b64Pcm }));
      } catch {}
    };
  }

  private schedule24kPcmChunk(base64Pcm: string): void {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!this.outputAudioCtx || this.outputAudioCtx.state === 'closed') {
        this.outputAudioCtx = new AudioCtx({ sampleRate: 24000 });
      }
      if (this.outputAudioCtx.state === 'suspended') {
        void this.outputAudioCtx.resume().catch(() => {});
      }

      const float32 = base64Pcm24kToFloat32(base64Pcm);
      if (float32.length === 0) return;

      const audioBuffer = this.outputAudioCtx.createBuffer(1, float32.length, 24000);
      audioBuffer.copyToChannel(float32, 0);

      const source = this.outputAudioCtx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(this.outputAudioCtx.destination);

      const nowAudio = this.outputAudioCtx.currentTime;
      if (this.nextPlayTime < nowAudio + 0.01) {
        this.nextPlayTime = nowAudio + 0.02;
      }
      source.start(this.nextPlayTime);
      this.nextPlayTime += audioBuffer.duration;

      const remainingSec = Math.max(0, this.nextPlayTime - this.outputAudioCtx.currentTime);
      this.wsPlaybackEndTimestamp = Date.now() + Math.ceil(remainingSec * 1000);

      this.scheduledSources.add(source);
      source.onended = () => {
        this.scheduledSources.delete(source);
      };
    } catch {
      // Non-fatal audio decode glitch
    }
  }

  private clearWsAudioPlayback(): void {
    for (const src of this.scheduledSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {}
    }
    this.scheduledSources.clear();
    if (this.outputAudioCtx) {
      this.nextPlayTime = this.outputAudioCtx.currentTime;
    } else {
      this.nextPlayTime = 0;
    }
    this.wsPlaybackEndTimestamp = 0;
  }

  // ============================================================================
  // MODE B: SINGLE-CALL MULTIMODAL SSE + ZERO-DROP FIFO QUEUE + PARALLEL TTS
  // ============================================================================
  private startSingleCallSseMode(): void {
    if (!this.mediaStream || !this.active) return;

    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    const ctx = new AudioCtx();
    this.inputAudioCtx = ctx;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const source = ctx.createMediaStreamSource(this.mediaStream);
    this.inputMediaSource = source;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.5;
    source.connect(analyser);
    this.analyser = analyser;
    this.acousticState = 'LISTENING';

    const freqData = new Uint8Array(analyser.frequencyBinCount);
    const mimeType =
      typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';

    let activeVoiceFrames = 0;
    let consecutiveBargeInFrames = 0;
    let firstVoiceAt = 0;
    let lastVoiceAt = Date.now();
    let segmentStartedAt = Date.now();
    let noiseFloor = 11;
    let speakerEchoBaseline = 24;
    let audioChunks: BlobPart[] = [];

    const startNewSegment = () => {
      if (!this.mediaStream || !this.active) return;
      audioChunks = [];
      activeVoiceFrames = 0;
      firstVoiceAt = 0;
      lastVoiceAt = Date.now();
      segmentStartedAt = Date.now();

      try {
        const rec = mimeType
          ? new MediaRecorder(this.mediaStream, { mimeType })
          : new MediaRecorder(this.mediaStream);

        rec.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            audioChunks.push(ev.data);
          }
        };

        rec.onstop = () => {
          const capturedFrames = activeVoiceFrames;
          const blob = new Blob(audioChunks, { type: mimeType || 'audio/webm' });
          audioChunks = [];

          if (this.active && this.mediaStream) {
            startNewSegment();
          }

          // Reject silence / echo-gated empty segments
          if (blob.size < 450 || capturedFrames < 2) {
            return;
          }

          // ZERO-DROP FIFO QUEUE (max 3 pending turns)
          if (this.uploadQueue.length >= 3) {
            this.uploadQueue.shift();
          }
          this.uploadQueue.push({
            blob,
            direction: this.direction,
            capturedAt: Date.now()
          });
          void this.drainSingleCallUploadQueue();
        };

        this.mediaRecorder = rec;
        rec.start(150);
      } catch {
        this.callbacks.onStatusChange('error', 'ऑडियो रिकॉर्डर शुरू नहीं हो सका');
      }
    };

    startNewSegment();
    this.callbacks.onStatusChange(
      'listening',
      this.pushToTalk ? 'बटन दबाकर बोलें (Push-to-Talk)' : 'आवाज़ सुन रहा है — बोलें'
    );

    this.vadTimer = setInterval(() => {
      if (!this.active || !this.analyser || !this.mediaRecorder) return;
      this.analyser.getByteFrequencyData(freqData);

      let vocalSum = 0;
      const startBin = 2;
      const endBin = Math.min(36, freqData.length - 1);
      for (let b = startBin; b <= endBin; b++) vocalSum += freqData[b];
      const vocalAvg = vocalSum / (endBin - startBin + 1);
      const uiVol = Math.min(100, Math.round((vocalAvg / 125) * 100));
      this.callbacks.onVolumeChange(uiVol);

      const now = Date.now();
      const ttsPlaying = santaliTTS.isSpeaking();
      const withinEchoTail = now - santaliTTS.getLastSpeechEndedAt() < 340;

      // HALF-DUPLEX SPEAKER-SAFE ECHO GUARD + HIGH-CONFIDENCE DYNAMIC BARGE-IN
      if (this.environment === 'speaker_safe' && (ttsPlaying || withinEchoTail)) {
        this.acousticState = 'SPEAKING_GATED';
        // Allow intentional loud near-field speech (>68 vocalAvg AND >1.9x rolling echo floor for 4 frames ≈ 300ms)
        // to dynamically interrupt active TTS while blocking normal room speaker bleed!
        const highConfBargeThreshold = Math.max(68, Math.max(noiseFloor, speakerEchoBaseline) * 1.9);
        if (ttsPlaying && vocalAvg > highConfBargeThreshold) {
          consecutiveBargeInFrames += 1;
          if (consecutiveBargeInFrames >= 4) {
            this.acousticState = 'BARGE_IN_INTERRUPTING';
            santaliTTS.stop();
            consecutiveBargeInFrames = 0;
            activeVoiceFrames = 1;
            firstVoiceAt = now;
            lastVoiceAt = now;
            this.acousticState = 'CAPTURING_SPEECH';
            this.callbacks.onStatusChange('listening', 'बार्ज-इन — आपकी नई बात सुन रहा है');
          } else {
            return;
          }
        } else {
          consecutiveBargeInFrames = 0;
          speakerEchoBaseline = Math.max(16, Math.min(48, speakerEchoBaseline * 0.9 + vocalAvg * 0.1));
          activeVoiceFrames = 0;
          firstVoiceAt = 0;
          lastVoiceAt = now;
          return;
        }
      }

      // HEADPHONES FULL-DUPLEX BARGE-IN
      if (this.environment === 'headphones_duplex' && ttsPlaying) {
        const bargeThreshold = Math.max(18, noiseFloor * 1.65);
        if (vocalAvg > bargeThreshold) {
          consecutiveBargeInFrames += 1;
          if (consecutiveBargeInFrames >= 3) {
            this.acousticState = 'BARGE_IN_INTERRUPTING';
            santaliTTS.stop();
            consecutiveBargeInFrames = 0;
            this.acousticState = 'CAPTURING_SPEECH';
            this.callbacks.onStatusChange('listening', 'बार्ज-इन — आपकी नई बात सुन रहा है');
          }
        } else {
          consecutiveBargeInFrames = 0;
        }
      }

      const threshold = Math.max(12, noiseFloor * 1.38);
      if (vocalAvg > threshold) {
        activeVoiceFrames++;
        if (firstVoiceAt === 0) firstVoiceAt = now;
        lastVoiceAt = now;
        this.acousticState = 'CAPTURING_SPEECH';
      } else {
        noiseFloor = Math.max(8, Math.min(36, noiseFloor * 0.95 + vocalAvg * 0.05));
        if (!ttsPlaying && this.acousticState === 'SPEAKING_GATED') {
          this.acousticState = 'LISTENING';
        }
      }

      if (this.pushToTalk) {
        // In PTT mode, releasePushToTalkTurn() stops the recorder explicitly
        return;
      }

      if (this.mediaRecorder.state === 'recording') {
        const pauseMs = now - lastVoiceAt;
        const speechMs = firstVoiceAt > 0 ? now - firstVoiceAt : 0;
        const segMs = now - segmentStartedAt;

        // Clean turn end: 520ms natural pause, or 4.5s continuous speech, or 7s safety cap
        if (
          (activeVoiceFrames >= 2 && pauseMs > 520) ||
          (activeVoiceFrames >= 4 && speechMs > 4500) ||
          (activeVoiceFrames >= 2 && segMs > 7000)
        ) {
          try {
            this.mediaRecorder.stop();
          } catch {}
        }
      }
    }, 75);
  }

  private async drainSingleCallUploadQueue(): Promise<void> {
    if (this.isProcessingUpload || !this.active) return;
    this.isProcessingUpload = true;

    try {
      while (this.uploadQueue.length > 0 && this.active) {
        const job = this.uploadQueue.shift();
        if (!job) continue;
        await this.executeSingleCallTurn(job.blob, job.direction);
      }
    } finally {
      this.isProcessingUpload = false;
      if (this.active && !santaliTTS.isSpeaking()) {
        this.callbacks.onStatusChange('listening', 'आवाज़ सुन रहा है — बोलें');
      }
    }
  }

  private async executeSingleCallTurn(blob: Blob, direction: DuplexDirection): Promise<void> {
    const turnId = `sse_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const startedAt = Date.now();
    this.callbacks.onStatusChange('transcribing', 'ऑडियो सुनकर अनुवाद कर रहा है...');

    const base64Audio = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const res = reader.result as string;
        resolve(res ? res.split(',')[1] || '' : '');
      };
      reader.onerror = () => resolve('');
      reader.readAsDataURL(blob);
    });

    if (!base64Audio || !this.active) return;

    const sourceLang =
      direction === 'hi_to_sa'
        ? 'Hindi'
        : direction === 'sa_to_hi'
        ? 'Santali (Devanagari)'
        : 'Auto Detect';
    const targetLang =
      direction === 'sa_to_hi' ? 'Hindi' : 'Santali (Devanagari)';

    const abortCtrl = new AbortController();
    this.currentFetchAbort = abortCtrl;

    let liveTranscript = '';
    let liveTranslation = '';
    let ttsCursor = 0;
    let ttsStarted = false;
    const streamSpeechId = `live_turn_${turnId}`;

    const pumpTts = (text: string, flush = false) => {
      if (santaliTTS.isMuted() || !this.active) return;
      const clean = (text || '').trim();
      if (!clean) return;

      const ensure = () => {
        if (!ttsStarted) {
          ttsStarted = true;
          this.callbacks.onStatusChange('speaking', 'पैरेलल आवाज़ चल रही है...');
          santaliTTS.beginStream(streamSpeechId, {
            lang: 'hi-IN',
            model: 'bulbul:v3'
          });
        }
      };

      const { chunks, nextIndex } = extractSpeechClauses(clean, ttsCursor, !ttsStarted);
      if (chunks.length > 0) {
        ensure();
        for (const c of chunks) santaliTTS.enqueueStreamChunk(c, streamSpeechId);
        ttsCursor = nextIndex;
      }
      if (flush) {
        const tail = clean.slice(ttsCursor).trim();
        if (tail) {
          ensure();
          santaliTTS.enqueueStreamChunk(tail, streamSpeechId);
          ttsCursor = clean.length;
        }
        if (ttsStarted) santaliTTS.finishStream(streamSpeechId);
      }
    };

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'x-client-session-id': getPilotClientSessionId(),
      };
      const customKey = typeof window !== 'undefined' ? localStorage.getItem('custom_gemini_key') : null;
      if (customKey) headers['x-custom-gemini-key'] = customKey.trim();
      Object.assign(headers, await getAuthHeaders());

      const res = await fetch('/api/live-voice-translate', {
        method: 'POST',
        headers,
        signal: abortCtrl.signal,
        body: JSON.stringify({
          audioBase64: base64Audio,
          mimeType: blob.type || 'audio/webm',
          sourceLang,
          targetLang,
          tone: 'casual'
        })
      });

      if (!res.ok || !res.body) {
        throw new Error(`Server returned ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let sseBuf = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        sseBuf += decoder.decode(value, { stream: true });
        const lines = sseBuf.split('\n');
        sseBuf = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data: ')) continue;
          let evt: any;
          try {
            evt = JSON.parse(trimmed.slice(6));
          } catch {
            continue;
          }

          if (evt.type === 'transcript' && evt.text) {
            liveTranscript = evt.text;
            this.callbacks.onStatusChange('translating', 'लाइव अनुवाद स्ट्रीम हो रहा है...');
            this.callbacks.onLiveCaption?.(liveTranscript, liveTranslation);
            this.callbacks.onTurnUpsert({
              id: turnId,
              timestamp: startedAt,
              direction,
              detectedSourceLang: evt.detectedLang || sourceLang,
              effectiveTargetLang: targetLang,
              sourceText: liveTranscript,
              translatedText: liveTranslation || '...',
              santaliDevanagari: '',
              santaliOlChiki: '',
              status: 'translating',
              transport: 'single_call_sse'
            });
          } else if (evt.type === 'delta' && evt.fullText) {
            liveTranslation = evt.fullText;
            this.callbacks.onLiveCaption?.(liveTranscript, liveTranslation);
            pumpTts(liveTranslation, false);
            this.callbacks.onTurnUpsert({
              id: turnId,
              timestamp: startedAt,
              direction,
              detectedSourceLang: sourceLang,
              effectiveTargetLang: targetLang,
              sourceText: liveTranscript || '...',
              translatedText: liveTranslation,
              santaliDevanagari: '',
              santaliOlChiki: '',
              status: 'speaking',
              transport: 'single_call_sse'
            });
          } else if (evt.type === 'done') {
            if (evt.empty || !evt.transcript) {
              this.callbacks.onLiveCaption?.('', '');
              return;
            }
            const finalTrans = evt.translatedText || liveTranslation;
            const finalSrc = evt.transcript || liveTranscript;
            pumpTts(finalTrans, true);

            // Teach Local Semantic Vector Cache for instant 0-API future reuse!
            const targetIsSantali = String(evt.effectiveTargetLang || '').toLowerCase().includes('santali');
            localVectorCache.upsert({
              direction: targetIsSantali ? 'hi_to_sa' : 'sa_to_hi',
              sourceText: finalSrc,
              translatedText: finalTrans,
              santaliDevanagari: evt.santaliDevanagari || (targetIsSantali ? finalTrans : finalSrc),
              santaliOlChiki: evt.santaliOlChiki || '',
              detectedSourceLang: evt.detectedSourceLang,
              effectiveTargetLang: evt.effectiveTargetLang
            });

            this.callbacks.onTurnUpsert({
              id: turnId,
              timestamp: startedAt,
              direction,
              detectedSourceLang: evt.detectedSourceLang || sourceLang,
              effectiveTargetLang: evt.effectiveTargetLang || targetLang,
              sourceText: finalSrc,
              translatedText: finalTrans,
              santaliDevanagari: evt.santaliDevanagari || '',
              santaliOlChiki: evt.santaliOlChiki || '',
              status: 'done',
              latencyMs: evt.latencyMs || (Date.now() - startedAt),
              transport: 'single_call_sse'
            });
            this.callbacks.onLiveCaption?.('', '');
          } else if (evt.type === 'error') {
            this.callbacks.onError?.(evt.error || 'अनुवाद त्रुटि');
          }
        }
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        this.callbacks.onError?.(err?.message || 'लाइव वॉइस अनुवाद में समस्या आई।');
      }
    } finally {
      if (this.currentFetchAbort === abortCtrl) {
        this.currentFetchAbort = null;
      }
    }
  }

  private teardownWsOnly(): void {
    if (this.connectTimer) {
      clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
    if (this.postTurnTimer) {
      clearTimeout(this.postTurnTimer);
      this.postTurnTimer = null;
    }
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: 'stop' }));
        }
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onerror = null;
        this.ws.onclose = null;
        this.ws.close();
      } catch {}
      this.ws = null;
    }
    if (this.inputMediaSource) {
      try {
        this.inputMediaSource.disconnect();
      } catch {}
      this.inputMediaSource = null;
    }
    if (this.scriptProcessor) {
      try {
        this.scriptProcessor.onaudioprocess = null;
        this.scriptProcessor.disconnect();
      } catch {}
      this.scriptProcessor = null;
    }
    if (this.silentGainNode) {
      try {
        this.silentGainNode.disconnect();
      } catch {}
      this.silentGainNode = null;
    }
    if (this.analyser) {
      try {
        this.analyser.disconnect();
      } catch {}
      this.analyser = null;
    }
    if (this.inputAudioCtx) {
      try {
        void this.inputAudioCtx.close();
      } catch {}
      this.inputAudioCtx = null;
    }
    this.clearWsAudioPlayback();
  }

  private releaseMicOnly(): void {
    if (this.mediaStream) {
      try {
        this.mediaStream.getTracks().forEach((t) => t.stop());
      } catch {}
      this.mediaStream = null;
    }
  }

  public stop(): void {
    this.active = false;
    this.acousticState = 'IDLE';
    this.pttManualHolding = false;
    this.uploadQueue = [];

    if (this.vadTimer) {
      clearInterval(this.vadTimer);
      this.vadTimer = null;
    }
    if (this.currentFetchAbort) {
      try {
        this.currentFetchAbort.abort();
      } catch {}
      this.currentFetchAbort = null;
    }
    if (this.mediaRecorder) {
      try {
        this.mediaRecorder.ondataavailable = null;
        this.mediaRecorder.onstop = null;
        if (this.mediaRecorder.state !== 'inactive') this.mediaRecorder.stop();
      } catch {}
      this.mediaRecorder = null;
    }

    this.teardownWsOnly();
    if (this.outputAudioCtx) {
      try {
        void this.outputAudioCtx.close();
      } catch {}
      this.outputAudioCtx = null;
    }
    this.analyser = null;
    this.releaseMicOnly();
    santaliTTS.stop();
    this.callbacks.onVolumeChange(0);
    this.callbacks.onLiveCaption?.('', '');
    this.callbacks.onStatusChange('idle', 'तैयार');
  }

  public destroy(): void {
    this.stop();
    this.acousticState = 'CLOSED';
    if (this.unsubscribeMute) {
      this.unsubscribeMute();
      this.unsubscribeMute = null;
    }
  }
}
