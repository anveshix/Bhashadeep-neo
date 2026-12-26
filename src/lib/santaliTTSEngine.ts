import { isOlChiki, olChikiToDevanagari } from './santaliScriptBridge';
import { getPilotClientSessionId } from './clientSessionId';

/**
 * Santali Phonetic & Speech Synthesis Engine with Sarvam AI & Bhashini Integration
 * 
 * Provides high-fidelity speech synthesis tailored specifically for the Santali language.
 * Captures precise phonetic nuances (glottal stops, palatal/velar nasals, checked vowels),
 * dialectal variations (Standard Dumka, Northern Mayurbhanj, Southern Singhbhum),
 * and emotional tonality (Formal, Warm, Expressive, Narrative, Instructive) using
 * Sarvam AI's state-of-the-art Indic Neural Text-to-Speech models, Bhashini ULCA TTS,
 * with Web Speech fallback.
 */

export type SantaliDialect = 'standard' | 'northern' | 'southern';
export type EmotionalTonality = 'formal' | 'warm' | 'expressive' | 'narrative' | 'instructive';
export type TTSEngineType = 'auto' | 'sarvam' | 'bhashini' | 'browser';

export interface SarvamSpeakerInfo {
  id: string;
  name: string;
  gender: 'female' | 'male';
  description: string;
  recommendedTonalities: EmotionalTonality[];
}

export const SARVAM_SPEAKERS: SarvamSpeakerInfo[] = [
  { id: 'ritu', name: 'Ritu (Bulbul)', gender: 'female', description: 'Warm & Natural Native Voice', recommendedTonalities: ['formal', 'warm', 'instructive'] },
  { id: 'anand', name: 'Anand', gender: 'male', description: 'Deep & Articulate Male Voice', recommendedTonalities: ['formal', 'narrative', 'instructive'] },
  { id: 'priya', name: 'Priya', gender: 'female', description: 'Gentle & Melodic Female Voice', recommendedTonalities: ['warm', 'narrative'] },
  { id: 'shubh', name: 'Shubh', gender: 'male', description: 'Expressive & Energetic Male Voice', recommendedTonalities: ['expressive', 'warm'] },
  { id: 'aditya', name: 'Aditya', gender: 'male', description: 'Resonant Storyteller Male Voice', recommendedTonalities: ['narrative', 'formal'] },
  { id: 'roopa', name: 'Roopa', gender: 'female', description: 'Clear Educational Female Voice', recommendedTonalities: ['instructive', 'formal'] },
  { id: 'kavya', name: 'Kavya', gender: 'female', description: 'Lively & Conversational Female Voice', recommendedTonalities: ['expressive', 'warm'] },
  { id: 'ratan', name: 'Ratan', gender: 'male', description: 'Authoritative & Clear Male Voice', recommendedTonalities: ['instructive', 'formal'] }
];

/**
 * Applies Santali phonetic, dialectal, and prosodic transformations to prepare
 * input text for natural acoustic rendering in Indic TTS models (Sarvam Bulbul v3 & WebSpeech).
 * Specifically engineered for authentic pronunciation of:
 * 1. Halant & Checked Consonants (हलंत एवं रोक व्यंजन: क्, च्, त्, प्, ब्, द्)
 * 2. Glottal Stops (विसर्ग / अवग्रह रोक ध्वनि: ः, ऽ)
 * 3. Anunasik (अनुनासिक ध्वनियाँ: चंद्रबिंदु ँ, अनुस्वार ं, तालव्य ञ/ञ्, कंठ्य ङ/ङ्)
 * 4. Grammatical Punctuation Prosody (पूर्ण विराम ।, अर्ध विराम ;, अल्प विराम ,, प्रश्नवाचक ?, विस्मयादिबोधक !)
 * 5. Automatic Ol Chiki (ᱚᱞ ᱪᱤᱠᱤ) Transliteration to Phonetic Devanagari representation
 */
export function prepareSantaliPhoneticsForSpeech(
  text: string,
  options: { dialect?: SantaliDialect; tonality?: EmotionalTonality } = {}
): string {
  if (!text) return '';

  // Transliterate Ol Chiki directly into phonetic Devanagari so neural Indic TTS speaks it seamlessly
  const rawClean = isOlChiki(text) ? olChikiToDevanagari(text) : text;
  let phonetic = rawClean.replace(/[*#_~`\[\]()]/g, ' ');

  // 1. Refine Santali Glottal Stop ('ः' / Visarga & 'ऽ' / Avagraha)
  // In Santali (e.g. दाः, ओड़ाः, चालाः, हिजुः, इञाः, सेताः, मेनाः), 'ः' represents an abrupt glottal/velar check (/k̚/ or /ʔ/).
  // Replacing 'ः' with a period broke sentences mid-clause; instead map to an unreleased checked stop with Halant (क् / त्)
  // so Indic neural TTS produces the authentic clipped Santali vowel check without adding a schwa or breaking prosody.
  phonetic = phonetic.replace(/([ाोौुूअआउऊओऔ])ः(?![\u0900-\u097F])/gu, '$1क्');
  phonetic = phonetic.replace(/([िीेैइईएऐ])ः(?![\u0900-\u097F])/gu, '$1त्');
  phonetic = phonetic.replace(/ः(?![\u0900-\u097F])/gu, 'क्');
  phonetic = phonetic.replace(/ऽ/gu, '्');

  // 2. Refine Palatal Anunasik 'ञ' / 'ञ्' (/ɲ/ - ny~)
  // a) Word-final 'ञ्' or 'ञ' (e.g. इञ्, कानाञ्, तेहेञ्, हुडिञ्, आलिञ्) -> nasalized palatal glide 'ँय्' (never "इन्य" with full schwa!)
  phonetic = phonetic.replace(/([ािीुूेैोौ])ञ्?(?![\u0900-\u097F])/gu, '$1ँय्');
  phonetic = phonetic.replace(/([अआइईउऊएऐओऔ])ञ्?(?![\u0900-\u097F])/gu, '$1ँय्');
  phonetic = phonetic.replace(/([^\u0900-\u097F]|^)इञ्?(?![\u0900-\u097F])/gu, '$1इँय्');
  phonetic = phonetic.replace(/ञ्(?![\u0900-\u097F])/gu, 'ँय्');

  // b) Intervocalic 'ञ' inside a word (e.g. इञाः -> इँयाक्, मेनाञा -> मेनाँया)
  phonetic = phonetic.replace(/([ािीुूेैोौइउएओअआ])ञ(?=[ािीुूेैोौ])/gu, '$1ँय');

  // c) Word-initial 'ञ' before vowel matras (e.g. ञुतुम -> न्युँतुम, ञेल -> न्येंल, ञापाम -> न्याँपाम, ञिंदा -> न्यिंदा, ञूँ -> नूँ)
  phonetic = phonetic.replace(/ञूँ/gu, 'नूँ');
  phonetic = phonetic.replace(/ञा/gu, 'न्याँ');
  phonetic = phonetic.replace(/ञिं/gu, 'न्यिं');
  phonetic = phonetic.replace(/ञि/gu, 'न्यिँ');
  phonetic = phonetic.replace(/ञु/gu, 'न्युँ');
  phonetic = phonetic.replace(/ञू/gu, 'न्यूँ');
  phonetic = phonetic.replace(/ञे/gu, 'न्यें');
  phonetic = phonetic.replace(/ञो/gu, 'न्यों');
  phonetic = phonetic.replace(/ञ/gu, 'न्य्');

  // 3. Refine Velar Anunasik 'ङ' / 'ङ्' (/ŋ/ - ng)
  // Word-final 'ङ्' or 'ङ' (e.g. बाङ्, माराङ्, आलाङ्) -> 'ंग्' with Halant so TTS does not pronounce a full 'ग' vowel at the end
  phonetic = phonetic.replace(/ङ्?(?![\u0900-\u097F])/gu, 'ंग्');
  phonetic = phonetic.replace(/ङ/gu, 'ंग');

  // 4. Preserve & Enforce Halant (्) on Santali Checked Consonants (क्, च्, त्, प्, ब्, द्)
  // Ensure no accidental space separates a consonant from its Halant, and keep word-final checked stops crisp
  phonetic = phonetic.replace(/\s+्/gu, '्');
  phonetic = phonetic.replace(/([कचतपबद])्(?![\u0900-\u097F])/gu, '$1्');

  // 5. Preserve Chandrabindu (ँ) & Anusvara (ं) Anunasik resonance cleanly
  phonetic = phonetic.replace(/ँ+/gu, 'ँ');
  phonetic = phonetic.replace(/ं+/gu, 'ं');

  // 6. Grammatical Punctuation Prosody (पूर्ण विराम ।, अर्ध विराम ;, अल्प विराम ,, प्रश्नवाचक ?, विस्मयादिबोधक !)
  // Normalize punctuation spacing so neural TTS executes natural breath pauses and intonation contours:
  // - अल्प विराम (,) -> short phrase pause
  // - अर्ध विराम (;) -> medium clause pause (rendered cleanly as ', ' for TTS engines that ignore ';')
  // - पूर्ण विराम (।) -> full sentence-final falling intonation pause
  phonetic = phonetic.replace(/\s*;\s*/gu, ', ');
  phonetic = phonetic.replace(/\s*,\s*/gu, ', ');
  phonetic = phonetic.replace(/\s*।\s*/gu, '। ');
  phonetic = phonetic.replace(/\s*\?\s*/gu, '? ');
  phonetic = phonetic.replace(/\s*!\s*/gu, '! ');

  // 7. Dialectal Adjustments
  const dialect = options.dialect || 'standard';
  if (dialect === 'northern') {
    // Mayurbhanj / Northern Odisha dialect cadence - subtle vowel rounding
    phonetic = phonetic.replace(/आ/gu, 'ऑ');
  } else if (dialect === 'southern') {
    // Singhbhum / Southern Jharkhand dialect cadence - crisp retroflex emphasis
    phonetic = phonetic.replace(/डा/gu, 'ड़ा').replace(/डि/gu, 'ड़ि');
  }

  // Clean up extra spaces
  return phonetic.replace(/\s+/g, ' ').trim();
}

export interface SantaliSpeechOptions {
  rate?: number;           // Speech rate (default 0.85 for clear Santali articulation)
  pitch?: number;          // Voice pitch modifier (-1.0 to 1.0)
  volume?: number;         // Volume level (0.0 to 1.0)
  lang?: string;           // Target language code ('hi-IN', 'bn-IN', 'or-IN', 'sat')
  speaker?: string;        // Sarvam speaker ID ('ritu', 'anand', 'shubh', etc.)
  dialect?: SantaliDialect;// Santali regional dialect variation
  tonality?: EmotionalTonality; // Emotional delivery tone
  model?: string;          // Sarvam TTS model ('bulbul:v1', 'bulbul:v2', 'bulbul:v3')
  engine?: TTSEngineType;  // TTS engine preference ('auto', 'sarvam', 'bhashini', 'browser')
  bhashiniGender?: 'female' | 'male';
  useSarvam?: boolean;     // Whether to prefer Sarvam AI TTS over browser WebSpeech (default true)
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (err: any) => void;
}

/**
 * Dedicated Santali Speech Synthesis Service
 * 
 * Combines Sarvam AI Indic Neural TTS with Bhashini ULCA TTS & Web Speech fallback.
 */
class SantaliTTSService {
  private currentAudio: HTMLAudioElement | null = null;
  private currentUtterance: SpeechSynthesisUtterance | null = null;
  private currentSpeakingId: string | null = null;
  private currentSpeaker: string = 'ritu';
  private currentDialect: SantaliDialect = 'standard';
  private currentTonality: EmotionalTonality = 'warm';
  private preferredEngine: TTSEngineType = 'auto';
  private sarvamCooldownUntil: number = 0;
  private sarvamConsecutiveFailures: number = 0;
  private bhashiniCooldownUntil: number = 0;
  private currentAbortController: AbortController | null = null;
  private inFlightAbortControllers = new Set<AbortController>();
  private activeRequestId: number = 0;
  private currentStateChangeCallback: ((speakingId: string | null) => void) | null = null;

  // Mobile Autoplay Unlock & Duplex Echo-Guard Playback Tracking
  private unlockedAudioCtx: AudioContext | null = null;
  private audioUnlocked: boolean = false;
  private isCurrentlySpeaking: boolean = false;
  private lastSpeechEndedAt: number = 0;
  private playbackListeners = new Set<(speaking: boolean, speakingId: string | null) => void>();

  // Parallel Pipelined Streaming TTS Queue
  private muted: boolean = false;
  private muteListeners = new Set<(muted: boolean) => void>();
  private activeStreamId: string | null = null;
  private activeStreamRequestId: number = 0;
  private activeStreamOptions: SantaliSpeechOptions = {};
  private activeStreamStateCallback: ((speakingId: string | null) => void) | null = null;
  private streamQueue: Array<{
    processedText: string;
    audioPromise: Promise<string | null>;
  }> = [];
  private isDrainingStream: boolean = false;
  private streamEnded: boolean = false;

  constructor() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
      window.speechSynthesis.onvoiceschanged = () => {
        // Warm up WebSpeech voices cache for fallback
      };
    }
    if (typeof window !== 'undefined') {
      try {
        this.muted = localStorage.getItem('bhashadeep_tts_muted') === 'true';
      } catch {}
    }
  }

  /**
   * Synchronously unlocks Web Audio / mobile autoplay inside a user gesture (mic or translate tap).
   * Prevents iOS Safari & Android Chrome from blocking async Sarvam/Bhashini playback.
   */
  public unlockAudioContext(): void {
    if (typeof window === 'undefined') return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        if (!this.unlockedAudioCtx || this.unlockedAudioCtx.state === 'closed') {
          this.unlockedAudioCtx = new AudioCtx();
        }
        if (this.unlockedAudioCtx.state === 'suspended') {
          void this.unlockedAudioCtx.resume().catch(() => {});
        }
        if (!this.audioUnlocked) {
          const buffer = this.unlockedAudioCtx.createBuffer(1, 1, 22050);
          const source = this.unlockedAudioCtx.createBufferSource();
          source.buffer = buffer;
          source.connect(this.unlockedAudioCtx.destination);
          source.start(0);
          this.audioUnlocked = true;
        }
      }
    } catch {
      // Non-fatal on restricted environments
    }
  }

  private setPlaybackActive(active: boolean, speakingId: string | null = null): void {
    const changed = this.isCurrentlySpeaking !== active;
    this.isCurrentlySpeaking = active;
    if (!active) {
      this.lastSpeechEndedAt = Date.now();
    }
    if (changed) {
      this.playbackListeners.forEach((cb) => {
        try { cb(active, speakingId); } catch {}
      });
    }
  }

  public isSpeaking(): boolean {
    return this.isCurrentlySpeaking || this.currentSpeakingId !== null;
  }

  public getLastSpeechEndedAt(): number {
    return this.lastSpeechEndedAt;
  }

  public onPlaybackChange(listener: (speaking: boolean, speakingId: string | null) => void): () => void {
    this.playbackListeners.add(listener);
    return () => this.playbackListeners.delete(listener);
  }

  private recordSarvamSuccess(): void {
    this.sarvamConsecutiveFailures = 0;
    this.sarvamCooldownUntil = 0;
  }

  private recordSarvamFailure(explicitlyUnavailable = false): void {
    if (explicitlyUnavailable) {
      this.sarvamConsecutiveFailures = 3;
      this.sarvamCooldownUntil = Date.now() + 45000;
      return;
    }
    this.sarvamConsecutiveFailures += 1;
    // Allow 1 transient glitch without triggering cooldown; apply exponential backoff from 2nd failure
    if (this.sarvamConsecutiveFailures >= 2) {
      const backoffMs = Math.min(30000, 5000 * Math.pow(2, this.sarvamConsecutiveFailures - 2));
      this.sarvamCooldownUntil = Date.now() + backoffMs;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('bhashadeep_tts_muted', String(this.muted));
      } catch {}
    }
    if (this.muted) {
      this.stop();
    }
    this.muteListeners.forEach((cb) => {
      try { cb(this.muted); } catch {}
    });
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public onMuteChange(listener: (muted: boolean) => void): () => void {
    this.muteListeners.add(listener);
    return () => this.muteListeners.delete(listener);
  }

  /**
   * Set global default speaker
   */
  public setSpeaker(speaker: string): void {
    if (SARVAM_SPEAKERS.some(s => s.id === speaker)) {
      this.currentSpeaker = speaker;
    }
  }

  /**
   * Set global default dialect
   */
  public setDialect(dialect: SantaliDialect): void {
    this.currentDialect = dialect;
  }

  /**
   * Set global default emotional tonality
   */
  public setEmotionalTonality(tonality: EmotionalTonality): void {
    this.currentTonality = tonality;
  }

  /**
   * Set global preferred TTS engine
   */
  public setEngine(engine: TTSEngineType): void {
    this.preferredEngine = engine;
  }

  /**
   * Get current preferred TTS engine
   */
  public getEngine(): TTSEngineType {
    return this.preferredEngine;
  }

  /**
   * Get current active speaker
   */
  public getSpeaker(): string {
    return this.currentSpeaker;
  }

  /**
   * Get current active dialect
   */
  public getDialect(): SantaliDialect {
    return this.currentDialect;
  }

  /**
   * Get current active emotional tonality
   */
  public getEmotionalTonality(): EmotionalTonality {
    return this.currentTonality;
  }

  /**
   * Get active engine status information for UI display
   */
  public getActiveEngineStatus(): {
    name: string;
    type: 'sarvam' | 'offline_neural' | 'browser';
    badgeClass: string;
    description: string;
  } {
    if (this.preferredEngine === 'sarvam' || (this.preferredEngine === 'auto' && this.isSarvamAvailable())) {
      return {
        name: 'Sarvam AI Bulbul v3 (Cloud)',
        type: 'sarvam',
        badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
        description: 'Cloud neural Indic voice synthesis with 480-char parallel chunking'
      };
    }
    if (this.preferredEngine === 'bhashini' && Date.now() >= this.bhashiniCooldownUntil) {
      return {
        name: 'Bhashini ULCA (Regional)',
        type: 'offline_neural',
        badgeClass: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
        description: 'Regional Bhashini voice synthesis'
      };
    }
    return {
      name: 'Browser Web Speech (Fallback)',
      type: 'browser',
      badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
      description: 'Device browser speech synthesis fallback'
    };
  }

  /**
   * Get active speaking ID
   */
  public getSpeakingId(): string | null {
    return this.currentSpeakingId;
  }

  /**
   * Returns whether Sarvam AI API is believed to be operational
   */
  public isSarvamAvailable(): boolean {
    return Date.now() >= this.sarvamCooldownUntil;
  }

  /**
   * Map emotional tonality & dialect to Sarvam AI acoustic parameters
   */
  private getSarvamAcousticConfig(
    options: SantaliSpeechOptions
  ): {
    target_language_code: string;
    speaker: string;
    pitch: number;
    pace: number;
    loudness: number;
    model: string;
  } {
    const dialect = options.dialect || this.currentDialect;
    const tonality = options.tonality || this.currentTonality;
    const requestedSpeaker = options.speaker || this.currentSpeaker || 'ritu';

    // Target language code mapping based on dialect & script requirements
    let targetLang = options.lang || 'hi-IN';
    if (dialect === 'northern') {
      targetLang = 'bn-IN'; // Northern/Mayurbhanj dialect aligns with Eastern Indic prosody
    } else if (dialect === 'southern') {
      targetLang = 'or-IN'; // Southern/Singhbhum dialect aligns with Odisha border phonetics
    }

    // Default acoustic parameters
    let pitch = options.pitch ?? 0;
    let pace = options.rate ? options.rate : 0.92;
    let loudness = 1.4;

    // Adjust parameters for emotional tonality
    switch (tonality) {
      case 'formal':
        pace = 0.90;
        pitch = 0.0;
        loudness = 1.3;
        break;
      case 'warm':
        pace = 0.95;
        pitch = 0.1;
        loudness = 1.4;
        break;
      case 'expressive':
        pace = 1.02;
        pitch = 0.2;
        loudness = 1.6;
        break;
      case 'narrative':
        pace = 0.85;
        pitch = -0.1;
        loudness = 1.3;
        break;
      case 'instructive':
        pace = 0.80;
        pitch = 0.0;
        loudness = 1.5;
        break;
    }

    return {
      target_language_code: targetLang,
      speaker: requestedSpeaker,
      pitch,
      pace,
      loudness,
      model: options.model || 'bulbul:v3'
    };
  }

  /**
   * Warms the audio cache for `text` WITHOUT playing anything — call this as soon as a
   * translation finishes (before the user has pressed Play) so that by the time they press
   * Play, speak() finds every chunk already cached and plays instantly instead of waiting on
   * a fresh network round-trip + neural TTS synthesis (typically the dominant source of
   * "Play feels slow" — the synthesis itself, not any client-side processing).
   *
   * Uses the SAME chunk-splitting, phonetic preparation, and engine-selection order as speak(),
   * so the cache keys it populates are guaranteed to be the ones speak() will look up.
   * Fire-and-forget: never throws, never blocks the caller, and silently does nothing if the
   * preferred engine is on cooldown (speak() will just fall through to the next engine itself,
   * same as it always has — prefetch is a pure optimization, never a requirement for speak()
   * to work).
   */
  public async prefetch(text: string, options: SantaliSpeechOptions = {}): Promise<void> {
    try {
      const opts: SantaliSpeechOptions = {
        speaker: this.currentSpeaker || 'ritu',
        model: 'bulbul:v3',
        engine: this.preferredEngine,
        ...options
      };
      const dialect = opts.dialect || this.currentDialect;
      const tonality = opts.tonality || this.currentTonality;

      const rawText = (text || '').trim();
      if (!rawText) return;

      const rawChunks = splitTextIntoTtsChunks(rawText);
      const requestedEngine = opts.engine || this.preferredEngine || 'auto';

      for (const rawChunk of rawChunks) {
        const processedChunk = prepareSantaliPhoneticsForSpeech(rawChunk, { dialect, tonality }).slice(0, TTS_API_HARD_LIMIT);
        if (!processedChunk) continue;

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 10000);
        try {
          if ((requestedEngine === 'sarvam' || requestedEngine === 'auto') && Date.now() >= this.sarvamCooldownUntil) {
            const config = this.getSarvamAcousticConfig(opts);
            await this.fetchAndCacheSarvamAudio(processedChunk, config, controller.signal);
          } else if (requestedEngine === 'bhashini' && Date.now() >= this.bhashiniCooldownUntil) {
            await this.fetchAndCacheBhashiniAudio(processedChunk, opts, controller.signal);
          }
        } catch {
          // Best-effort warm-up only; speak() will fetch fresh if this failed to cache anything.
        } finally {
          clearTimeout(timer);
        }
      }
    } catch {
      // Never let a prefetch failure surface to the caller.
    }
  }

  /**
   * Speaks the given Santali text using Sarvam AI Text-to-Speech API
   * with seamless WebSpeech fallback. Guarantees single audio stream execution.
   */
  /**
   * Speaks the given Santali text using Sarvam AI / Bhashini Regional Voice Engine
   * with seamless WebSpeech fallback. Guarantees single audio stream execution.
   */
  public async speak(
    text: string,
    id: string,
    options: SantaliSpeechOptions = {},
    onStateChange?: (speakingId: string | null) => void
  ): Promise<boolean> {
    // If clicking same audio target while playing, stop speech
    if (this.currentSpeakingId === id) {
      this.stop();
      if (onStateChange) onStateChange(null);
      return false;
    }

    // Explicit Play click automatically unmutes audio so user hears requested speech
    if (this.muted) {
      this.setMuted(false);
    }

    // For long texts (> 480 chars), automatically use the parallel 480-char chunk streaming queue
    const fullTrimmed = (text || '').trim();
    if (fullTrimmed.length > 480) {
      this.beginStream(id, options, onStateChange);
      this.enqueueStreamChunk(fullTrimmed, id);
      this.finishStream(id);
      return true;
    }

    // Unconditionally stop any ongoing playback & cancel in-flight requests
    this.stop();

    // Track state change callback & increment request sequence
    const requestId = this.activeRequestId;
    this.currentStateChangeCallback = onStateChange || null;

    const opts: SantaliSpeechOptions = {
      speaker: this.currentSpeaker || 'ritu',
      model: 'bulbul:v3',
      engine: this.preferredEngine,
      ...options
    };

    // Prepare phonetically refined Santali text (truncated to stay within 480 characters)
    const rawText = fullTrimmed.slice(0, 480);
    const dialect = opts.dialect || this.currentDialect;
    const tonality = opts.tonality || this.currentTonality;
    const processedText = prepareSantaliPhoneticsForSpeech(rawText, { dialect, tonality }).slice(0, 480);

    if (!processedText) {
      if (onStateChange) onStateChange(null);
      return false;
    }

    const requestedEngine = opts.engine || this.preferredEngine || 'auto';

    // 1. If Bhashini engine explicitly chosen
    if (requestedEngine === 'bhashini' && Date.now() >= this.bhashiniCooldownUntil) {
      try {
        const success = await this.speakWithBhashini(processedText, id, requestId, opts, onStateChange);
        if (success) return true;
      } catch {
        if (requestId !== this.activeRequestId) return false;
      }
    }

    // 2. Primary / Default Engine: Sarvam AI Bulbul (v3 / v2)
    const preferSarvam = requestedEngine === 'sarvam' || requestedEngine === 'auto';
    if (preferSarvam && Date.now() >= this.sarvamCooldownUntil) {
      try {
        const config = this.getSarvamAcousticConfig(opts);
        const success = await this.speakWithSarvamAI(
          processedText,
          id,
          config,
          opts,
          requestId,
          onStateChange
        );

        if (success) return true;
      } catch {
        if (requestId !== this.activeRequestId) return false;
      }
    }

    // 3. Fallback to Bhashini if auto mode and Sarvam didn't complete
    if (requestedEngine === 'auto' && Date.now() >= this.bhashiniCooldownUntil) {
      try {
        const success = await this.speakWithBhashini(processedText, id, requestId, opts, onStateChange);
        if (success) return true;
      } catch {
        if (requestId !== this.activeRequestId) return false;
      }
    }

    if (requestId !== this.activeRequestId) {
      return false;
    }

    // 4. Browser Web Speech Synthesis Fallback
    return this.speakWithWebSpeech(processedText, id, requestId, options, onStateChange);
  }

  /**
   * Client-side In-Memory Audio Cache to eliminate repeated TTS synthesis calls
   */
  private static audioCache = new Map<string, string>();

  /**
   * Play base64 audio cleanly through HTMLAudioElement with state tracking
   */
  private async playAudioFromBase64(
    base64Audio: string,
    id: string,
    requestId: number,
    options: SantaliSpeechOptions,
    onStateChange?: (speakingId: string | null) => void
  ): Promise<boolean> {
    if (requestId !== this.activeRequestId) return false;

    const audioSrc = `data:audio/wav;base64,${base64Audio}`;
    const audio = new Audio(audioSrc);

    audio.loop = false;
    audio.volume = options.volume ?? 1.0;

    if (requestId !== this.activeRequestId) return false;

    // Stop previous audio
    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
      } catch (e) {}
      this.currentAudio = null;
    }

    this.currentSpeakingId = id;
    this.currentAudio = audio;

    audio.onplay = () => {
      if (requestId !== this.activeRequestId) {
        audio.pause();
        return;
      }
      this.currentSpeakingId = id;
      this.setPlaybackActive(true, id);
      if (onStateChange) onStateChange(id);
      if (options.onStart) options.onStart();
    };

    audio.onended = () => {
      if (this.currentSpeakingId === id) {
        this.currentSpeakingId = null;
        this.currentAudio = null;
        this.setPlaybackActive(false, null);
        if (onStateChange) onStateChange(null);
        if (options.onEnd) options.onEnd();
      }
    };

    audio.onerror = (err) => {
      if (this.currentSpeakingId === id) {
        this.currentSpeakingId = null;
        this.currentAudio = null;
        this.setPlaybackActive(false, null);
        if (onStateChange) onStateChange(null);
        if (options.onError) options.onError(err);
      }
    };

    try {
      await audio.play();
      return true;
    } catch {
      if (this.currentSpeakingId === id) {
        this.currentSpeakingId = null;
        this.currentAudio = null;
        this.setPlaybackActive(false, null);
        if (onStateChange) onStateChange(null);
      }
      return false;
    }
  }

  /**
   * Call Sarvam AI Server Proxy to generate high-fidelity audio with caching
   */
  /**
   * Fetches (or returns from cache) Sarvam TTS audio for ONE chunk. Pure data-fetch — no
   * playback, no activeRequestId gating — so it can be shared between the real play path
   * (which wraps it with this.currentAbortController for barge-in cancellation) and
   * prefetch() (which warms the cache ahead of the user ever pressing Play, using its own
   * independent, short-lived AbortController that stop() never touches).
   */
  private async fetchAndCacheSarvamAudio(
    text: string,
    config: {
      target_language_code: string;
      speaker: string;
      pitch: number;
      pace: number;
      loudness: number;
      model: string;
    },
    signal: AbortSignal
  ): Promise<string | null> {
    const ttsKey = `sarvam_${text.trim()}_${config.target_language_code}_${config.speaker}_${config.pace}_${config.model}`;
    const cached = SantaliTTSService.audioCache.get(ttsKey);
    if (cached) return cached;

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'x-client-session-id': getPilotClientSessionId(),
      };
      const userSarvamKey = typeof window !== 'undefined' ? localStorage.getItem('sarvam_api_key') : null;
      if (userSarvamKey) {
        headers['x-sarvam-key'] = userSarvamKey.trim();
      }

      let res: Response;
      const timeoutTimer = setTimeout(() => abortController.abort(), 10000);
      try {
        res = await fetch('/api/sarvam-tts', {
          method: 'POST',
          headers,
          signal: abortController.signal,
          body: JSON.stringify({
            text,
            target_language_code: config.target_language_code,
            speaker: config.speaker,
            pitch: config.pitch,
            pace: config.pace,
            loudness: config.loudness,
            model: config.model,
            enable_preprocessing: true
          })
        });
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          this.recordSarvamFailure(false);
        }
        return false;
      } finally {
        clearTimeout(timeoutTimer);
        if (this.currentAbortController === abortController) {
          this.currentAbortController = null;
        }
      }
      return null;
    }

    if (!res.ok) {
      this.sarvamCooldownUntil = Date.now() + 60000;
      return null;
    }

      if (!res.ok) {
        this.recordSarvamFailure(res.status === 401 || res.status === 403);
        return false;
      }
      return null;
    }

      const data = await res.json().catch(() => ({}));
      if (data.available === false || !data.audios || !Array.isArray(data.audios) || data.audios.length === 0) {
        this.recordSarvamFailure(data.available === false);
        return false;
      }

      this.recordSarvamSuccess();
      base64Audio = data.audios[0];
      if (SantaliTTSService.audioCache.size > 200) {
        const firstK = SantaliTTSService.audioCache.keys().next().value;
        if (firstK) SantaliTTSService.audioCache.delete(firstK);
      }
    }

    if (requestId !== this.activeRequestId || !base64Audio) {
      return false;
    }

    return this.playAudioFromBase64(base64Audio, id, requestId, options, onStateChange);
  }

  /**
   * Call Bhashini ULCA Regional Voice Proxy for authentic Santali speech synthesis
   */
  /**
   * Fetches (or returns from cache) Bhashini TTS audio for ONE chunk. Same pure-fetch
   * split as fetchAndCacheSarvamAudio — shared by the real play path and prefetch().
   */
  private async fetchAndCacheBhashiniAudio(
    text: string,
    options: SantaliSpeechOptions,
    signal: AbortSignal
  ): Promise<string | null> {
    const udyatKey = typeof window !== 'undefined' ? localStorage.getItem('bhashini_udyat_key') : null;
    const inferenceKey = typeof window !== 'undefined' ? localStorage.getItem('bhashini_inference_key') : null;

    const ttsKey = `bhashini_${text.trim()}_${options.lang || 'sat'}_${options.bhashiniGender || 'female'}`;
    const cached = SantaliTTSService.audioCache.get(ttsKey);
    if (cached) return cached;

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (udyatKey) headers['x-udyat-key'] = udyatKey.trim();
    if (inferenceKey) headers['x-inference-key'] = inferenceKey.trim();
    attachUserIdentityHeaders(headers);

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'x-client-session-id': getPilotClientSessionId(),
      };
      if (udyatKey) headers['x-udyat-key'] = udyatKey.trim();
      if (inferenceKey) headers['x-inference-key'] = inferenceKey.trim();

      let res: Response;
      const timeoutTimer = setTimeout(() => abortController.abort(), 10000);
      try {
        res = await fetch('/api/bhashini-tts', {
          method: 'POST',
          headers,
          signal: abortController.signal,
          body: JSON.stringify({
            text,
            lang: options.lang === 'hi' || options.lang === 'hi-IN' ? 'hi' : 'sat',
            gender: options.bhashiniGender || (options.speaker === 'anand' || options.speaker === 'shubh' || options.speaker === 'aditya' || options.speaker === 'ratan' ? 'male' : 'female')
          })
        });
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          this.bhashiniCooldownUntil = Date.now() + 60000;
        }
        return false;
      } finally {
        clearTimeout(timeoutTimer);
        if (this.currentAbortController === abortController) {
          this.currentAbortController = null;
        }
      }
      return null;
    }

    if (!res.ok) {
      this.bhashiniCooldownUntil = Date.now() + 60000;
      return null;
    }

    const data = await res.json().catch(() => ({}));
    if (data.available === false || !data.audios || !Array.isArray(data.audios) || data.audios.length === 0) {
      if (data.available === false) {
        this.bhashiniCooldownUntil = Date.now() + 60000;
      }
      return null;
    }

    const base64Audio = data.audios[0];
    if (SantaliTTSService.audioCache.size > 200) {
      const firstK = SantaliTTSService.audioCache.keys().next().value;
      if (firstK) SantaliTTSService.audioCache.delete(firstK);
    }
    SantaliTTSService.audioCache.set(ttsKey, base64Audio);
    return base64Audio;
  }

  private async speakWithBhashini(
    text: string,
    id: string,
    requestId: number,
    options: SantaliSpeechOptions,
    onStateChange?: (speakingId: string | null) => void
  ): Promise<boolean> {
    const abortController = new AbortController();
    this.currentAbortController = abortController;
    const timeoutTimer = setTimeout(() => abortController.abort(), 10000);

    let base64Audio: string | null;
    try {
      base64Audio = await this.fetchAndCacheBhashiniAudio(text, options, abortController.signal);
    } finally {
      clearTimeout(timeoutTimer);
      if (this.currentAbortController === abortController) {
        this.currentAbortController = null;
      }
    }

    if (requestId !== this.activeRequestId || !base64Audio) {
      return false;
    }

    return this.playAudioFromBase64(base64Audio, id, requestId, options, onStateChange);
  }

  /**
   * Browser WebSpeech Synthesis Fallback
   */
  private speakWithWebSpeech(
    processedText: string,
    id: string,
    requestId: number,
    options: SantaliSpeechOptions,
    onStateChange?: (speakingId: string | null) => void
  ): boolean {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return false;
    }

    if (requestId !== this.activeRequestId) {
      return false;
    }

    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(processedText);
    utterance.lang = options.lang || 'hi-IN';
    utterance.rate = options.rate ?? 0.82;
    utterance.pitch = options.pitch ? (1.0 + options.pitch * 0.2) : 1.10;
    utterance.volume = options.volume ?? 1.0;

    const voices = window.speechSynthesis.getVoices();
    const voice = voices.find(v =>
      (v.lang.includes('hi') || v.lang.includes('IN')) &&
      (v.name.toLowerCase().includes('google') ||
       v.name.toLowerCase().includes('natural') ||
       v.name.toLowerCase().includes('swara') ||
       v.name.toLowerCase().includes('lekha') ||
       v.name.toLowerCase().includes('female'))
    ) || voices.find(v => v.lang.includes('hi') || v.lang.includes('IN'));

    if (voice) {
      utterance.voice = voice;
    }

    utterance.onstart = () => {
      if (requestId !== this.activeRequestId) {
        window.speechSynthesis.cancel();
        return;
      }
      this.currentSpeakingId = id;
      this.currentUtterance = utterance;
      this.setPlaybackActive(true, id);
      if (onStateChange) onStateChange(id);
      if (options.onStart) options.onStart();
    };

    utterance.onend = () => {
      if (this.currentSpeakingId === id) {
        this.currentSpeakingId = null;
        this.currentUtterance = null;
        this.setPlaybackActive(false, null);
        if (onStateChange) onStateChange(null);
        if (options.onEnd) options.onEnd();
      }
    };

    utterance.onerror = (err) => {
      if (this.currentSpeakingId === id) {
        this.currentSpeakingId = null;
        this.currentUtterance = null;
        this.setPlaybackActive(false, null);
        if (onStateChange) onStateChange(null);
        if (options.onError) options.onError(err);
      }
    };

    this.currentUtterance = utterance;
    window.speechSynthesis.speak(utterance);
    return true;
  }

  /**
   * Splits a text chunk safely into <=480-char segments for Sarvam AI TTS compatibility
   */
  private splitInto480Chunks(text: string): string[] {
    const clean = (text || '').trim();
    if (!clean) return [];
    if (clean.length <= 460) return [clean];

    const parts: string[] = [];
    let remaining = clean;
    while (remaining.length > 460) {
      let cut = remaining.lastIndexOf('।', 460);
      if (cut < 120) cut = remaining.lastIndexOf('.', 460);
      if (cut < 120) cut = remaining.lastIndexOf(',', 460);
      if (cut < 120) cut = remaining.lastIndexOf(' ', 460);
      if (cut < 80) cut = 460;
      parts.push(remaining.slice(0, cut + 1).trim());
      remaining = remaining.slice(cut + 1).trim();
    }
    if (remaining) parts.push(remaining);
    return parts;
  }

  /**
   * Pre-fetches base64 audio for a single chunk in parallel (non-blocking)
   * using Sarvam AI / Bhashini with in-memory client cache reuse.
   */
  private async prefetchChunkAudioBase64(
    processedText: string,
    opts: SantaliSpeechOptions,
    requestId: number
  ): Promise<string | null> {
    if (requestId !== this.activeRequestId || this.muted) return null;

    const requestedEngine = opts.engine || this.preferredEngine || 'auto';
    if (requestedEngine === 'browser') return null;

    const preferSarvam = requestedEngine === 'sarvam' || requestedEngine === 'auto';
    if (preferSarvam && Date.now() >= this.sarvamCooldownUntil) {
      const config = this.getSarvamAcousticConfig(opts);
      const ttsKey = `sarvam_${processedText.trim()}_${config.target_language_code}_${config.speaker}_${config.pace}_${config.model}`;
      const cached = SantaliTTSService.audioCache.get(ttsKey);
      if (cached) return cached;

      const abortController = new AbortController();
      this.inFlightAbortControllers.add(abortController);
      const timeoutTimer = setTimeout(() => abortController.abort(), 9000);
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'x-client-session-id': getPilotClientSessionId(),
        };
        const userSarvamKey = typeof window !== 'undefined' ? localStorage.getItem('sarvam_api_key') : null;
        if (userSarvamKey) headers['x-sarvam-key'] = userSarvamKey.trim();

        const res = await fetch('/api/sarvam-tts', {
          method: 'POST',
          headers,
          signal: abortController.signal,
          body: JSON.stringify({
            text: processedText,
            target_language_code: config.target_language_code,
            speaker: config.speaker,
            pitch: config.pitch,
            pace: config.pace,
            loudness: config.loudness,
            model: config.model,
            enable_preprocessing: true
          })
        });

        if (requestId !== this.activeRequestId || this.muted) return null;

        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          if (data.available !== false && Array.isArray(data.audios) && data.audios.length > 0) {
            this.recordSarvamSuccess();
            const b64 = data.audios[0];
            if (SantaliTTSService.audioCache.size > 200) {
              const firstK = SantaliTTSService.audioCache.keys().next().value;
              if (firstK) SantaliTTSService.audioCache.delete(firstK);
            }
            SantaliTTSService.audioCache.set(ttsKey, b64);
            return b64;
          }
          this.recordSarvamFailure(data.available === false);
        } else {
          this.recordSarvamFailure(res.status === 401 || res.status === 403);
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          this.recordSarvamFailure(false);
        }
      } finally {
        clearTimeout(timeoutTimer);
        this.inFlightAbortControllers.delete(abortController);
      }
    }

    if (requestId !== this.activeRequestId || this.muted) return null;

    // Optional Bhashini fallback if configured
    if ((requestedEngine === 'bhashini' || requestedEngine === 'auto') && Date.now() >= this.bhashiniCooldownUntil) {
      const ttsKey = `bhashini_${processedText.trim()}_${opts.lang || 'sat'}_${opts.bhashiniGender || 'female'}`;
      const cached = SantaliTTSService.audioCache.get(ttsKey);
      if (cached) return cached;

      const abortController = new AbortController();
      this.inFlightAbortControllers.add(abortController);
      const timeoutTimer = setTimeout(() => abortController.abort(), 9000);
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'x-client-session-id': getPilotClientSessionId(),
        };
        const udyatKey = typeof window !== 'undefined' ? localStorage.getItem('bhashini_udyat_key') : null;
        const inferenceKey = typeof window !== 'undefined' ? localStorage.getItem('bhashini_inference_key') : null;
        if (udyatKey) headers['x-udyat-key'] = udyatKey.trim();
        if (inferenceKey) headers['x-inference-key'] = inferenceKey.trim();

        const res = await fetch('/api/bhashini-tts', {
          method: 'POST',
          headers,
          signal: abortController.signal,
          body: JSON.stringify({
            text: processedText,
            lang: opts.lang === 'hi' || opts.lang === 'hi-IN' ? 'hi' : 'sat',
            gender: opts.bhashiniGender || 'female'
          })
        });

        if (requestId !== this.activeRequestId || this.muted) return null;

        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          if (data.available !== false && Array.isArray(data.audios) && data.audios.length > 0) {
            const b64 = data.audios[0];
            SantaliTTSService.audioCache.set(ttsKey, b64);
            return b64;
          }
          if (data.available === false) this.bhashiniCooldownUntil = Date.now() + 60000;
        } else {
          this.bhashiniCooldownUntil = Date.now() + 60000;
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          this.bhashiniCooldownUntil = Date.now() + 60000;
        }
      } finally {
        clearTimeout(timeoutTimer);
        this.inFlightAbortControllers.delete(abortController);
      }
    }

    return null;
  }

  /**
   * Plays a single base64 audio buffer and resolves when playback ends (or is aborted).
   */
  private playBase64AndAwaitEnd(
    base64Audio: string,
    streamId: string,
    requestId: number,
    options: SantaliSpeechOptions
  ): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      if (requestId !== this.activeRequestId || this.muted) {
        resolve(false);
        return;
      }

      const audio = new Audio(`data:audio/wav;base64,${base64Audio}`);
      audio.loop = false;
      audio.volume = options.volume ?? 1.0;

      if (this.currentAudio) {
        try {
          this.currentAudio.pause();
          this.currentAudio.currentTime = 0;
        } catch {}
        this.currentAudio = null;
      }

      this.currentAudio = audio;
      this.currentSpeakingId = streamId;
      this.setPlaybackActive(true, streamId);
      if (this.activeStreamStateCallback) this.activeStreamStateCallback(streamId);

      const finish = (ok: boolean) => {
        if (this.currentAudio === audio) {
          this.currentAudio = null;
        }
        resolve(ok);
      };

      audio.onended = () => finish(true);
      audio.onerror = () => finish(false);

      audio.play().catch(() => finish(false));
    });
  }

  /**
   * Plays a single chunk via browser Web Speech API and resolves on completion.
   */
  private playWebSpeechAndAwaitEnd(
    processedText: string,
    streamId: string,
    requestId: number,
    options: SantaliSpeechOptions
  ): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      if (
        requestId !== this.activeRequestId ||
        this.muted ||
        typeof window === 'undefined' ||
        !('speechSynthesis' in window)
      ) {
        resolve(false);
        return;
      }

      const utterance = new SpeechSynthesisUtterance(processedText);
      utterance.lang = options.lang || 'hi-IN';
      utterance.rate = options.rate ?? 0.85;
      utterance.pitch = options.pitch ? (1.0 + options.pitch * 0.2) : 1.08;
      utterance.volume = options.volume ?? 1.0;

      const voices = window.speechSynthesis.getVoices();
      const voice = voices.find(v =>
        (v.lang.includes('hi') || v.lang.includes('IN')) &&
        (v.name.toLowerCase().includes('google') ||
         v.name.toLowerCase().includes('natural') ||
         v.name.toLowerCase().includes('swara') ||
         v.name.toLowerCase().includes('lekha') ||
         v.name.toLowerCase().includes('female'))
      ) || voices.find(v => v.lang.includes('hi') || v.lang.includes('IN'));

      if (voice) utterance.voice = voice;

      this.currentUtterance = utterance;
      this.currentSpeakingId = streamId;
      this.setPlaybackActive(true, streamId);
      if (this.activeStreamStateCallback) this.activeStreamStateCallback(streamId);

      utterance.onend = () => {
        if (this.currentUtterance === utterance) this.currentUtterance = null;
        resolve(true);
      };
      utterance.onerror = () => {
        if (this.currentUtterance === utterance) this.currentUtterance = null;
        resolve(false);
      };

      window.speechSynthesis.speak(utterance);
    });
  }

  /**
   * Begins a new parallel streaming TTS session. Stops any prior playback cleanly.
   */
  public beginStream(
    streamId: string,
    options: SantaliSpeechOptions = {},
    onStateChange?: (speakingId: string | null) => void
  ): void {
    this.stop();
    if (this.muted) {
      if (onStateChange) onStateChange(null);
      return;
    }
    this.activeStreamId = streamId;
    this.activeStreamRequestId = this.activeRequestId;
    this.activeStreamOptions = {
      speaker: this.currentSpeaker || 'ritu',
      model: 'bulbul:v3',
      engine: this.preferredEngine,
      ...options
    };
    this.activeStreamStateCallback = onStateChange || null;
    this.currentStateChangeCallback = onStateChange || null;
    this.streamQueue = [];
    this.isDrainingStream = false;
    this.streamEnded = false;
  }

  /**
   * Immediately kicks off parallel TTS synthesis for a newly generated translation chunk
   * and appends it to the gapless playback queue without interrupting the currently playing chunk.
   */
  public enqueueStreamChunk(rawChunk: string, streamId: string): void {
    if (this.muted) return;
    if (!this.activeStreamId || this.activeStreamId !== streamId) return;
    const reqId = this.activeStreamRequestId;
    if (reqId !== this.activeRequestId) return;

    const dialect = this.activeStreamOptions.dialect || this.currentDialect;
    const tonality = this.activeStreamOptions.tonality || this.currentTonality;
    const subChunks = this.splitInto480Chunks(rawChunk);

    for (const part of subChunks) {
      const processed = prepareSantaliPhoneticsForSpeech(part, { dialect, tonality }).slice(0, 480);
      if (!processed) continue;

      // Immediately prefetch audio IN PARALLEL while previous chunk is playing!
      const audioPromise = this.prefetchChunkAudioBase64(processed, this.activeStreamOptions, reqId);
      this.streamQueue.push({ processedText: processed, audioPromise });
    }

    if (!this.isDrainingStream) {
      void this.drainStreamQueue(streamId, reqId);
    }
  }

  /**
   * Signals that no more text chunks will arrive for this streaming session.
   */
  public finishStream(streamId: string): void {
    if (this.activeStreamId !== streamId) return;
    this.streamEnded = true;
    if (!this.isDrainingStream && this.streamQueue.length === 0) {
      if (this.currentSpeakingId === streamId) {
        this.currentSpeakingId = null;
        if (this.activeStreamStateCallback) this.activeStreamStateCallback(null);
      }
      this.activeStreamId = null;
    }
  }

  private async drainStreamQueue(streamId: string, requestId: number): Promise<void> {
    this.isDrainingStream = true;
    try {
      while (this.streamQueue.length > 0) {
        if (requestId !== this.activeRequestId || this.muted || this.activeStreamId !== streamId) {
          return;
        }
        const item = this.streamQueue.shift();
        if (!item) continue;

        const base64Audio = await item.audioPromise;
        if (requestId !== this.activeRequestId || this.muted || this.activeStreamId !== streamId) {
          return;
        }

        if (base64Audio) {
          const ok = await this.playBase64AndAwaitEnd(base64Audio, streamId, requestId, this.activeStreamOptions);
          if (!ok && requestId === this.activeRequestId && !this.muted) {
            await this.playWebSpeechAndAwaitEnd(item.processedText, streamId, requestId, this.activeStreamOptions);
          }
        } else {
          await this.playWebSpeechAndAwaitEnd(item.processedText, streamId, requestId, this.activeStreamOptions);
        }
      }
    } finally {
      this.isDrainingStream = false;
      if (
        requestId === this.activeRequestId &&
        this.activeStreamId === streamId &&
        this.streamQueue.length === 0 &&
        this.streamEnded
      ) {
        this.currentSpeakingId = null;
        this.activeStreamId = null;
        this.setPlaybackActive(false, null);
        if (this.activeStreamStateCallback) {
          const cb = this.activeStreamStateCallback;
          this.activeStreamStateCallback = null;
          try { cb(null); } catch {}
        }
      } else if (
        requestId === this.activeRequestId &&
        this.activeStreamId === streamId &&
        this.streamQueue.length > 0
      ) {
        void this.drainStreamQueue(streamId, requestId);
      }
    }
  }

  /**
   * Stops any currently active speech playback (both Sarvam AI audio, streaming queue, and WebSpeech)
   * and cancels all in-flight API fetch requests immediately.
   */
  public stop(): void {
    // 1. Invalidate any in-flight request sequences & streaming queue
    this.activeRequestId++;
    this.activeStreamId = null;
    this.streamQueue = [];
    this.isDrainingStream = false;
    this.streamEnded = true;
    this.activeStreamStateCallback = null;

    // 2. Abort active fetch requests if pending
    if (this.currentAbortController) {
      try {
        this.currentAbortController.abort();
      } catch (e) {}
      this.currentAbortController = null;
    }
    for (const ctrl of this.inFlightAbortControllers) {
      try { ctrl.abort(); } catch {}
    }
    this.inFlightAbortControllers.clear();

    // 3. Pause & reset active HTMLAudioElement
    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
        this.currentAudio.onplay = null;
        this.currentAudio.onended = null;
        this.currentAudio.onerror = null;
        this.currentAudio.src = '';
      } catch (e) {
        // Ignore audio stop errors
      }
      this.currentAudio = null;
    }

    // 4. Cancel browser WebSpeech synthesis
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch (e) {}
    }

    // 5. Clear state
    if (this.currentSpeakingId && this.currentStateChangeCallback) {
      const cb = this.currentStateChangeCallback;
      this.currentStateChangeCallback = null;
      try {
        cb(null);
      } catch (e) {}
    }

    this.currentSpeakingId = null;
    this.currentUtterance = null;
    this.setPlaybackActive(false, null);
  }
}

export const santaliTTS = new SantaliTTSService();
