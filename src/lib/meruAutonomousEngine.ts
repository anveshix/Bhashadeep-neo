/**
 * BHASHA DEEP:Neo — Autonomous "Meru AI" Client Backup Engine & Heartbeat Failover Monitor
 *
 * Designed as a completely decoupled execution layer that remains operational even when:
 *  - External cloud APIs (Gemini / Sarvam / Firebase) fail or throttle
 *  - Primary BHASHA DEEP:Neo API routes degrade
 *  - The school or field device loses internet connectivity completely (100% browser-local mode)
 */

import { devanagariToOlChiki, olChikiToDevanagari } from './santaliScriptBridge';
import { applyDomanSahuSameerStandard } from './domanSahuSameerUtrahiRules';
import { detectInputLanguage, lookupSanthalParganaExact } from './santhalParganaEngine';
import { enforceHolisticSantaliGrammar } from './santaliHolisticGrammarEngine';
import { enforceHolisticSantaliToHindiGrammar } from './santaliReverseEngine';
import { prepareSantaliPhoneticsForSpeech } from './santaliTTSEngine';

export interface MeruCorpusEntry {
  id: string;
  hindi: string;
  santaliDevanagari: string;
  santaliOlChiki: string;
  santaliRoman: string;
  english: string;
  pos?: string;
  category: string;
  isDropin?: boolean;
}

export interface MeruTranslateOutput {
  direction: 'hi_to_sa' | 'sa_to_hi';
  translatedText: string;
  translatedDevanagari: string;
  translatedOlChiki: string;
  translatedRoman: string;
  englishReference?: string;
  matchSource: string;
  executionMode: 'meru-server-sqlite' | 'meru-browser-offline';
  externalApiTokensUsed: 0;
  confidence: number;
  processingTimeMs: number;
}

export type PrimarySystemStatus = 'healthy' | 'degraded' | 'offline';

export interface HeartbeatSnapshot {
  primaryStatus: PrimarySystemStatus;
  meruStatus: 'operational' | 'offline_browser';
  autoFailoverActive: boolean;
  consecutiveFailures: number;
  reason: string | null;
  lastCheckedAt: number;
  csvCorpusCount: number;
  dropinTemplatesCount: number;
  watcherActive: boolean;
}

const MERU_SNAPSHOT_STORAGE_KEY = 'bhashadeep_meru_corpus_snapshot_v1';

const BUILTIN_EMERGENCY_TEMPLATES: MeruCorpusEntry[] = [
  {
    id: 'EMERG_01',
    hindi: 'विद्यालय में आपका स्वागत है',
    santaliDevanagari: 'आसड़ा रे आम सागुन दाराम',
    santaliOlChiki: 'ᱟᱥᱲᱟ ᱨᱮ ᱟᱢ ᱥᱟᱹᱜᱩᱱ ᱫᱟᱨᱟᱢ',
    santaliRoman: 'asra re am sagun daram',
    english: 'Welcome to the school',
    category: 'School Administration',
    isDropin: true,
  },
  {
    id: 'EMERG_02',
    hindi: 'कृपया उपस्थिति पंजिका में हस्ताक्षर करें',
    santaliDevanagari: 'दया काते हाजिरी पुथी रे सुही मे',
    santaliOlChiki: 'ᱫᱟᱭᱟ ᱠᱟᱛᱮ ᱦᱟᱡᱤᱨᱤ ᱯᱩᱛᱷᱤ ᱨᱮ ᱥᱩᱦᱤ ᱢᱮ',
    santaliRoman: 'daya kate hajiri puthi re suhi me',
    english: 'Please sign the attendance register',
    category: 'School Administration',
    isDropin: true,
  },
  {
    id: 'EMERG_03',
    hindi: 'हमारी भाषा हमारी पहचान है',
    santaliDevanagari: 'आबोवाक् पारसी दो आबोवाक् चिनहाव काना',
    santaliOlChiki: 'ᱟᱵᱚᱣᱟᱜ ᱯᱟᱹᱨᱥᱤ ᱫᱚ ᱟᱵᱚᱣᱟᱜ ᱪᱤᱱᱦᱟᱹᱣ ᱠᱟᱱᱟ',
    santaliRoman: 'abowak parsi do abowak chinhaw kana',
    english: 'Our language is our identity',
    category: 'Cultural Heritage',
    isDropin: true,
  },
  {
    id: 'EMERG_04',
    hindi: 'मैं आपकी मदद करने के लिए यहां हूं',
    santaliDevanagari: 'इञ आम गोड़ो आम लागित नोडे़ मेनाञ आ',
    santaliOlChiki: 'ᱤᱧ ᱟᱢ ᱜᱚᱲᱚ ᱟᱢ ᱞᱟᱹᱜᱤᱫ ᱱᱚᱰᱮ ᱢᱮᱱᱟᱹᱧᱟ',
    santaliRoman: 'inj am goro am lagit node menanj-a',
    english: 'I am here to help you',
    category: 'Citizen Helpdesk',
    isDropin: true,
  },
  {
    id: 'EMERG_05',
    hindi: 'जोहार',
    santaliDevanagari: 'जोहार',
    santaliOlChiki: 'ᱡᱚᱦᱟᱨ',
    santaliRoman: 'johar',
    english: 'Greetings / Hello',
    category: 'Greetings',
    isDropin: true,
  },
];

function normKey(text: string): string {
  return (text || '')
    .trim()
    .toLowerCase()
    .replace(/[।.,!?:;"'“”‘’()[\]{}—–-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

class MeruAutonomousClientEngine {
  private localSnapshot: MeruCorpusEntry[] = [...BUILTIN_EMERGENCY_TEMPLATES];
  private isMuted = false;

  constructor() {
    this.loadCachedSnapshotFromStorage();
  }

  private loadCachedSnapshotFromStorage(): void {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(MERU_SNAPSHOT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          this.localSnapshot = parsed;
        }
      }
    } catch {
      // Retain built-in emergency templates
    }
  }

  public async refreshOfflineSnapshot(): Promise<MeruCorpusEntry[]> {
    if (typeof window === 'undefined' || typeof fetch === 'undefined') return this.localSnapshot;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      const res = await fetch('/api/meru/corpus-snapshot?limit=250', { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) return this.localSnapshot;
      const data = await res.json();
      if (Array.isArray(data?.entries) && data.entries.length > 0) {
        this.localSnapshot = data.entries;
        try {
          localStorage.setItem(MERU_SNAPSHOT_STORAGE_KEY, JSON.stringify(this.localSnapshot.slice(0, 250)));
        } catch {
          // Ignore quota errors
        }
      }
    } catch {
      // Remain cleanly on cached snapshot
    }
    return this.localSnapshot;
  }

  public getLocalSnapshot(): MeruCorpusEntry[] {
    return this.localSnapshot;
  }

  private lookupBrowserSnapshot(text: string, direction: 'hi_to_sa' | 'sa_to_hi'): MeruCorpusEntry | null {
    const key = normKey(text);
    if (!key) return null;
    for (const item of this.localSnapshot) {
      if (direction === 'hi_to_sa') {
        if (normKey(item.hindi) === key || normKey(item.english) === key) return item;
      } else {
        if (normKey(item.santaliDevanagari) === key || normKey(item.santaliOlChiki) === key) return item;
      }
    }
    return null;
  }

  public async translateAutonomous(
    inputText: string,
    mode: 'auto' | 'hi_to_sa' | 'sa_to_hi' = 'auto',
    script: 'deva' | 'olck' = 'deva'
  ): Promise<MeruTranslateOutput> {
    const startTime = performance.now();
    const trimmed = (inputText || '').trim();
    const hasOlChiki = /[\u1C50-\u1C7F]/.test(trimmed);
    const workingInput = hasOlChiki ? olChikiToDevanagari(trimmed) : trimmed;

    let direction: 'hi_to_sa' | 'sa_to_hi' = 'hi_to_sa';
    if (mode === 'sa_to_hi') {
      direction = 'sa_to_hi';
    } else if (mode === 'hi_to_sa') {
      direction = 'hi_to_sa';
    } else {
      const detected = detectInputLanguage(workingInput);
      direction = hasOlChiki || detected.isSantali ? 'sa_to_hi' : 'hi_to_sa';
    }

    // 1. Instant local snapshot match (0ms even if totally offline)
    const snapHit = this.lookupBrowserSnapshot(trimmed, direction) || (hasOlChiki ? this.lookupBrowserSnapshot(workingInput, direction) : null);
    if (snapHit) {
      const deva = direction === 'sa_to_hi' ? snapHit.hindi : applyDomanSahuSameerStandard(snapHit.santaliDevanagari);
      const olck = snapHit.santaliOlChiki || devanagariToOlChiki(snapHit.santaliDevanagari);
      return {
        direction,
        translatedText: direction === 'sa_to_hi' ? deva : (script === 'olck' ? olck : deva),
        translatedDevanagari: deva,
        translatedOlChiki: olck,
        translatedRoman: snapHit.santaliRoman || '',
        englishReference: snapHit.english || undefined,
        matchSource: snapHit.isDropin ? 'csv_sync_dropin_cache' : 'meru_local_snapshot',
        executionMode: 'meru-browser-offline',
        externalApiTokensUsed: 0,
        confidence: 0.99,
        processingTimeMs: Math.max(1, Math.round(performance.now() - startTime)),
      };
    }

    // 2. Try decoupled Meru server subsystem (/api/meru/translate — SQLite WAL + Mind, 0 external API tokens)
    if (typeof navigator === 'undefined' || navigator.onLine !== false) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);
        const res = await fetch('/api/meru/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            text: trimmed,
            targetLang: direction === 'sa_to_hi' ? 'Hindi' : 'Santali',
            script,
          }),
        });
        clearTimeout(timer);
        if (res.ok) {
          const data = await res.json();
          if (data?.success && data?.translatedText) {
            return {
              direction: data.direction || direction,
              translatedText: data.translatedText,
              translatedDevanagari: data.translatedDevanagari || data.translatedText,
              translatedOlChiki: data.translatedOlChiki || devanagariToOlChiki(data.translatedDevanagari || data.translatedText),
              translatedRoman: data.translatedRoman || '',
              englishReference: data.englishReference,
              matchSource: data.matchSource || 'sqlite_corpus_exact',
              executionMode: 'meru-server-sqlite',
              externalApiTokensUsed: 0,
              confidence: Number(data.confidence ?? 0.9),
              processingTimeMs: Number(data.processingTimeMs ?? Math.max(1, Math.round(performance.now() - startTime))),
            };
          }
        }
      } catch {
        // Gracefully fall through to 100% browser-local execution
      }
    }

    // 3. 100% Browser-Local Offline Synthesis (Zero network dependency)
    const spExact = lookupSanthalParganaExact(workingInput, direction);
    if (spExact && spExact !== workingInput) {
      const deva = direction === 'sa_to_hi' ? spExact : applyDomanSahuSameerStandard(spExact);
      const olck = direction === 'sa_to_hi' ? devanagariToOlChiki(workingInput) : devanagariToOlChiki(deva);
      return {
        direction,
        translatedText: direction === 'sa_to_hi' ? deva : (script === 'olck' ? olck : deva),
        translatedDevanagari: deva,
        translatedOlChiki: olck,
        translatedRoman: '',
        matchSource: 'santhal_pargana_offline_lexicon',
        executionMode: 'meru-browser-offline',
        externalApiTokensUsed: 0,
        confidence: 0.96,
        processingTimeMs: Math.max(1, Math.round(performance.now() - startTime)),
      };
    }

    const snapshotLookup = (normWord: string): string | null => {
      const hit = this.lookupBrowserSnapshot(normWord, direction);
      if (!hit) return null;
      return direction === 'sa_to_hi' ? hit.hindi || null : hit.santaliDevanagari || null;
    };

    if (direction === 'sa_to_hi') {
      const hi = enforceHolisticSantaliToHindiGrammar(workingInput, snapshotLookup);
      return {
        direction,
        translatedText: hi,
        translatedDevanagari: hi,
        translatedOlChiki: devanagariToOlChiki(workingInput),
        translatedRoman: '',
        matchSource: 'browser_holistic_grammar',
        executionMode: 'meru-browser-offline',
        externalApiTokensUsed: 0,
        confidence: 0.78,
        processingTimeMs: Math.max(1, Math.round(performance.now() - startTime)),
      };
    }

    const sa = applyDomanSahuSameerStandard(enforceHolisticSantaliGrammar(workingInput, snapshotLookup));
    const olck = devanagariToOlChiki(sa);
    return {
      direction,
      translatedText: script === 'olck' ? olck : sa,
      translatedDevanagari: sa,
      translatedOlChiki: olck,
      translatedRoman: '',
      matchSource: 'browser_holistic_grammar',
      executionMode: 'meru-browser-offline',
      externalApiTokensUsed: 0,
      confidence: 0.78,
      processingTimeMs: Math.max(1, Math.round(performance.now() - startTime)),
    };
  }

  public async searchCorpusAutonomous(query: string, limit = 30): Promise<{ results: MeruCorpusEntry[]; offlineFallback: boolean }> {
    const cleanQ = (query || '').trim();
    if (typeof navigator === 'undefined' || navigator.onLine !== false) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        const res = await fetch(`/api/meru/search?q=${encodeURIComponent(cleanQ)}&limit=${limit}`, {
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data?.results)) {
            return { results: data.results, offlineFallback: false };
          }
        }
      } catch {
        // Fall through to local snapshot search
      }
    }

    const nq = normKey(cleanQ);
    const filtered = !nq
      ? this.localSnapshot.slice(0, limit)
      : this.localSnapshot
          .filter(
            e =>
              normKey(e.hindi).includes(nq) ||
              normKey(e.santaliDevanagari).includes(nq) ||
              normKey(e.santaliOlChiki).includes(nq) ||
              normKey(e.english).includes(nq) ||
              (e.santaliRoman || '').toLowerCase().includes(nq) ||
              (e.category || '').toLowerCase().includes(nq)
          )
          .slice(0, limit);

    return { results: filtered, offlineFallback: true };
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (muted) this.stopSpeech();
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  public stopSpeech(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
  }

  public speakAutonomous(
    text: string,
    isSantali: boolean,
    onStateChange?: (speaking: boolean) => void
  ): boolean {
    if (this.isMuted || !text.trim()) {
      onStateChange?.(false);
      return false;
    }
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onStateChange?.(false);
      return false;
    }

    this.stopSpeech();

    const speechText = isSantali ? prepareSantaliPhoneticsForSpeech(text) : text;
    const utterance = new SpeechSynthesisUtterance(speechText);
    utterance.lang = 'hi-IN';
    utterance.rate = isSantali ? 0.92 : 0.98;
    utterance.pitch = 1.0;

    try {
      const voices = window.speechSynthesis.getVoices();
      const hiVoice = voices.find(v => v.lang.toLowerCase().startsWith('hi')) || voices.find(v => v.lang.toLowerCase().includes('in'));
      if (hiVoice) utterance.voice = hiVoice;
    } catch {}

    utterance.onstart = () => onStateChange?.(true);
    utterance.onend = () => onStateChange?.(false);
    utterance.onerror = () => onStateChange?.(false);

    try {
      window.speechSynthesis.speak(utterance);
      return true;
    } catch {
      onStateChange?.(false);
      return false;
    }
  }
}

export const meruAutonomousEngine = new MeruAutonomousClientEngine();

/**
 * Automated Heartbeat & Health-Check Monitor
 * Monitors primary BHASHA DEEP:Neo backend health & browser network connectivity,
 * routing users seamlessly to Meru AI if primary infrastructure degrades.
 */
class MeruHeartbeatMonitor {
  private listeners = new Set<(state: HeartbeatSnapshot) => void>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private started = false;
  private state: HeartbeatSnapshot = {
    primaryStatus: 'healthy',
    meruStatus: 'operational',
    autoFailoverActive: false,
    consecutiveFailures: 0,
    reason: null,
    lastCheckedAt: Date.now(),
    csvCorpusCount: 0,
    dropinTemplatesCount: 0,
    watcherActive: false,
  };

  private emit(): void {
    const snap = { ...this.state };
    for (const listener of this.listeners) {
      try {
        listener(snap);
      } catch {}
    }
  }

  public getSnapshot(): HeartbeatSnapshot {
    return { ...this.state };
  }

  public subscribe(listener: (state: HeartbeatSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    if (!this.started && typeof window !== 'undefined') {
      this.start();
    }
    return () => {
      this.listeners.delete(listener);
    };
  }

  public start(): void {
    if (this.started || typeof window === 'undefined') return;
    this.started = true;

    window.addEventListener('offline', this.handleOffline);
    window.addEventListener('online', this.handleOnline);

    void this.checkNow();
    this.timer = setInterval(() => {
      void this.checkNow();
    }, 30_000);
  }

  public stop(): void {
    this.started = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('offline', this.handleOffline);
      window.removeEventListener('online', this.handleOnline);
    }
  }

  private handleOffline = (): void => {
    this.state = {
      ...this.state,
      primaryStatus: 'offline',
      meruStatus: 'offline_browser',
      autoFailoverActive: true,
      consecutiveFailures: this.state.consecutiveFailures + 1,
      reason: 'Network connection lost — Meru AI local autonomous mode ready.',
      lastCheckedAt: Date.now(),
    };
    this.emit();
  };

  private handleOnline = (): void => {
    void this.checkNow();
  };

  public reportPrimaryFailure(reason: string): void {
    const nextFailures = this.state.consecutiveFailures + 1;
    const shouldActivate = nextFailures >= 2;
    this.state = {
      ...this.state,
      primaryStatus: shouldActivate ? 'offline' : 'degraded',
      consecutiveFailures: nextFailures,
      autoFailoverActive: shouldActivate,
      reason,
      lastCheckedAt: Date.now(),
    };
    this.emit();
  }

  public reportPrimarySuccess(): void {
    if (this.state.primaryStatus !== 'healthy' || this.state.consecutiveFailures > 0) {
      this.state = {
        ...this.state,
        primaryStatus: 'healthy',
        meruStatus: 'operational',
        autoFailoverActive: false,
        consecutiveFailures: 0,
        reason: null,
        lastCheckedAt: Date.now(),
      };
      this.emit();
    }
  }

  public dismissAutoFailover(): void {
    this.state = {
      ...this.state,
      autoFailoverActive: false,
    };
    this.emit();
  }

  public async checkNow(): Promise<HeartbeatSnapshot> {
    if (typeof window === 'undefined' || typeof fetch === 'undefined') return this.getSnapshot();
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.handleOffline();
      return this.getSnapshot();
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4500);
      const res = await fetch('/api/health', {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!res.ok) {
        this.reportPrimaryFailure(`Primary health check returned HTTP ${res.status}`);
        return this.getSnapshot();
      }

      const data = await res.json();
      if (data?.status === 'ok') {
        const csvSync = data.csvSync || {};
        this.state = {
          primaryStatus: 'healthy',
          meruStatus: 'operational',
          autoFailoverActive: false,
          consecutiveFailures: 0,
          reason: null,
          lastCheckedAt: Date.now(),
          csvCorpusCount: Number(csvSync.totalCorpusEntries || data?.pilotReadiness?.offlineCorpusEntries || 0),
          dropinTemplatesCount: Number(csvSync.dropinTemplateEntries || 0),
          watcherActive: Boolean(csvSync.watcherActive),
        };
        this.emit();
        return this.getSnapshot();
      }

      this.reportPrimaryFailure('Primary health endpoint reported degraded state.');
      return this.getSnapshot();
    } catch {
      // Check if decoupled /api/meru/health is reachable even if primary failed
      let meruReachable = false;
      try {
        const c2 = new AbortController();
        const t2 = setTimeout(() => c2.abort(), 2500);
        const r2 = await fetch('/api/meru/health', { cache: 'no-store', signal: c2.signal });
        clearTimeout(t2);
        meruReachable = r2.ok;
      } catch {
        meruReachable = false;
      }

      const nextFailures = this.state.consecutiveFailures + 1;
      const shouldFailover = !meruReachable || nextFailures >= 2;
      this.state = {
        ...this.state,
        primaryStatus: shouldFailover ? 'offline' : 'degraded',
        meruStatus: meruReachable ? 'operational' : 'offline_browser',
        autoFailoverActive: shouldFailover,
        consecutiveFailures: nextFailures,
        reason: meruReachable
          ? 'Primary service unreachable — Meru AI server backup operational.'
          : 'Server unreachable — Meru AI running in browser-offline mode.',
        lastCheckedAt: Date.now(),
      };
      this.emit();
      return this.getSnapshot();
    }
  }
}

export const meruHeartbeatMonitor = new MeruHeartbeatMonitor();
