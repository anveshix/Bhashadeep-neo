/**
 * BHASHA DEEP-Neo — 10-School Pilot Concurrency & Token-Bucket Rate Limiter
 *
 * Engineered specifically for concurrent multi-school classroom deployments where
 * 20–40 students/teachers in a single school computer lab share ONE outbound NAT IP:
 *
 * 1. Continuous Token Bucket (smooth replenishment, zero boundary-window spikes).
 * 2. Dual-Tier Keying:
 *    - Per-Client Session Bucket (`x-client-session-id` or IP fallback) prevents one rogue tab
 *      from starving a classroom.
 *    - Generous Aggregate School-NAT Bucket handles 10 distinct schools x 30+ concurrent users
 *      simultaneously without spurious HTTP 429 errors.
 * 3. Distinct High-Frequency Route Buckets:
 *    - `tts` (parallel 480-char chunked synthesis)
 *    - `voice` (continuous STT chunks & single-call live voice SSE)
 *    - `stream` (unified Gemini translation streams)
 *    - `default` (general endpoints)
 * 4. 100% Rate-Limit Bypass for Cached Hits & 16,511+ Offline Corpus Lookups:
 *    - Health checks, config checks, dictionary/corpus reads, and pre-checked server cache hits
 *      consume ZERO rate-limit tokens!
 */

import type express from 'express';
import { writeOnlyTelemetryDb } from './writeOnlyTelemetryDb';

export type RateLimitBucketName = 'tts' | 'voice' | 'stream' | 'default';

interface BucketProfile {
  clientCapacity: number;
  clientRefillPerSec: number;
  natCapacity: number;
  natRefillPerSec: number;
}

interface TokenState {
  tokens: number;
  lastRefillMs: number;
}

const PILOT_BUCKET_PROFILES: Record<RateLimitBucketName, BucketProfile> = {
  // High-frequency parallel 480-char TTS chunk bursts across 10 schools
  tts: {
    clientCapacity: 120,
    clientRefillPerSec: 6.0, // 360 req/min sustained per student/teacher
    natCapacity: 1500,
    natRefillPerSec: 45.0, // 2,700 req/min sustained per shared school NAT IP
  },
  // High-frequency live VAD STT chunks & single-call live voice SSE
  voice: {
    clientCapacity: 90,
    clientRefillPerSec: 4.0, // 240 req/min sustained per client
    natCapacity: 1100,
    natRefillPerSec: 32.0, // 1,920 req/min sustained per shared school NAT IP
  },
  // Unified single-pipeline Gemini translation streams
  stream: {
    clientCapacity: 80,
    clientRefillPerSec: 3.5, // 210 req/min sustained per client
    natCapacity: 1000,
    natRefillPerSec: 28.0, // 1,680 req/min sustained per shared school NAT IP
  },
  // General API endpoints
  default: {
    clientCapacity: 100,
    clientRefillPerSec: 3.0, // 180 req/min sustained per client
    natCapacity: 900,
    natRefillPerSec: 24.0, // 1,440 req/min sustained per shared school NAT IP
  },
};

const SAFE_SESSION_ID_REGEX = /^[a-zA-Z0-9_-]{4,48}$/;

export interface RateLimitBypassHooks {
  /**
   * Optional synchronous predicate returning true when the request can be served directly
   * from the 16,511+ offline corpus or in-memory translation/TTS cache (0 tokens consumed).
   */
  isCachedCorpusHit?: (req: express.Request) => boolean;
}

export class PilotTokenBucketLimiter {
  private clientBuckets = new Map<string, TokenState>();
  private natBuckets = new Map<string, TokenState>();
  private totalAllowed = 0;
  private totalBypassedCache = 0;
  private totalRejected429 = 0;
  private sweepTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    // Periodic eviction of idle buckets (>10 minutes stale) to prevent unbounded RAM growth
    this.sweepTimer = setInterval(() => {
      const cutoff = Date.now() - 10 * 60 * 1000;
      for (const [k, v] of this.clientBuckets.entries()) {
        if (v.lastRefillMs < cutoff) this.clientBuckets.delete(k);
      }
      for (const [k, v] of this.natBuckets.entries()) {
        if (v.lastRefillMs < cutoff) this.natBuckets.delete(k);
      }
    }, 3 * 60 * 1000);
    if (typeof this.sweepTimer.unref === 'function') {
      this.sweepTimer.unref();
    }
  }

  public classifyRoute(reqPath: string): RateLimitBucketName | 'bypass' {
    const p = (reqPath || '').toLowerCase();
    // Always bypass health checks, config checks, and read-only offline corpus/dictionary lookups
    if (
      p === '/health' ||
      p === '/gemini/config' ||
      p.startsWith('/meru') ||
      p.startsWith('/dictionary') ||
      p.startsWith('/corpus') ||
      p.startsWith('/master-corpus') ||
      p.startsWith('/vocab')
    ) {
      return 'bypass';
    }
    if (p.includes('tts')) return 'tts';
    if (p.includes('stt') || p.includes('live-voice-translate')) return 'voice';
    if (p.includes('gemini/stream') || p.includes('gemini/generate') || p === '/translate') {
      return 'stream';
    }
    return 'default';
  }

  private consumeToken(
    store: Map<string, TokenState>,
    key: string,
    capacity: number,
    refillPerSec: number,
    now: number
  ): { allowed: boolean; remaining: number; retryAfterSec: number } {
    let state = store.get(key);
    if (!state) {
      state = { tokens: capacity, lastRefillMs: now };
      store.set(key, state);
    } else {
      const elapsedSec = Math.max(0, (now - state.lastRefillMs) / 1000);
      state.tokens = Math.min(capacity, state.tokens + elapsedSec * refillPerSec);
      state.lastRefillMs = now;
    }

    if (state.tokens >= 1) {
      state.tokens -= 1;
      return {
        allowed: true,
        remaining: Math.floor(state.tokens),
        retryAfterSec: 0,
      };
    }

    const deficit = 1 - state.tokens;
    const retryAfterSec = Math.max(1, Math.ceil(deficit / Math.max(0.1, refillPerSec)));
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec,
    };
  }

  public createMiddleware(hooks: RateLimitBypassHooks = {}) {
    return (req: express.Request, res: express.Response, next: express.NextFunction) => {
      const bucket = this.classifyRoute(req.path);
      if (bucket === 'bypass') {
        this.totalBypassedCache++;
        res.setHeader('X-RateLimit-Bypass', 'offline-corpus-or-meta');
        return next();
      }

      // Bypass rate limit completely if request hits 16,511+ offline corpus or server audio/text cache
      if (hooks.isCachedCorpusHit && hooks.isCachedCorpusHit(req)) {
        this.totalBypassedCache++;
        res.setHeader('X-RateLimit-Bypass', 'cache-hit');
        res.setHeader('X-RateLimit-Bucket', bucket);
        return next();
      }

      const rawIp =
        req.ip ||
        (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
        req.socket.remoteAddress ||
        'unknown';
      const rawSession = String(req.headers['x-client-session-id'] || '').trim();
      const safeSession = SAFE_SESSION_ID_REGEX.test(rawSession) ? rawSession : rawIp;

      const profile = PILOT_BUCKET_PROFILES[bucket];
      const now = Date.now();

      // 1. Check Per-Client Session Token Bucket
      const clientCheck = this.consumeToken(
        this.clientBuckets,
        `${rawIp}|${safeSession}::${bucket}`,
        profile.clientCapacity,
        profile.clientRefillPerSec,
        now
      );

      if (!clientCheck.allowed) {
        this.totalRejected429++;
        writeOnlyTelemetryDb.enqueueRateLimit({
          bucket,
          scope: 'client',
          path: req.path,
          retryAfterSec: clientCheck.retryAfterSec,
        });
        res.setHeader('Retry-After', String(clientCheck.retryAfterSec));
        res.setHeader('X-RateLimit-Bucket', bucket);
        return res.status(429).json({
          error: 'Too Many Requests for this session. Please pause briefly.',
          bucket,
          retryAfterSeconds: clientCheck.retryAfterSec,
        });
      }

      // 2. Check Shared School-NAT Aggregate Token Bucket
      const natCheck = this.consumeToken(
        this.natBuckets,
        `${rawIp}::${bucket}`,
        profile.natCapacity,
        profile.natRefillPerSec,
        now
      );

      if (!natCheck.allowed) {
        this.totalRejected429++;
        writeOnlyTelemetryDb.enqueueRateLimit({
          bucket,
          scope: 'school_nat',
          path: req.path,
          retryAfterSec: natCheck.retryAfterSec,
        });
        res.setHeader('Retry-After', String(natCheck.retryAfterSec));
        res.setHeader('X-RateLimit-Bucket', bucket);
        return res.status(429).json({
          error: 'High traffic detected from this school network. Retrying shortly.',
          bucket,
          retryAfterSeconds: natCheck.retryAfterSec,
        });
      }

      this.totalAllowed++;
      res.setHeader('X-RateLimit-Bucket', bucket);
      res.setHeader('X-RateLimit-Remaining', String(Math.min(clientCheck.remaining, natCheck.remaining)));
      next();
    };
  }

  public getDiagnostics() {
    return {
      algorithm: 'continuous-dual-tier-token-bucket',
      pilotScaleTarget: '10-schools-concurrent-nat-safe',
      activeClientBuckets: this.clientBuckets.size,
      activeSchoolNatBuckets: this.natBuckets.size,
      totalAllowed: this.totalAllowed,
      totalBypassedCache: this.totalBypassedCache,
      totalRejected429: this.totalRejected429,
      buckets: PILOT_BUCKET_PROFILES,
    };
  }

  public destroy(): void {
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
  }
}

export const pilotRateLimiter = new PilotTokenBucketLimiter();
