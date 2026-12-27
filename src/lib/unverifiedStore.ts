/**
 * Unverified translation store (U3, docs/specs/accuracy-95.md).
 *
 * Machine output (Gemini, Sarvam, Bhashini, the rule engines) used to be saved straight back as
 * "verified" pairs, so an unchecked translation could come back later as an exact answer and a
 * Hindi -> Santali -> Hindi round trip always looked perfect. Now machine output only lands here:
 * a small, bounded review queue, never read by any lookup. Teacher review (U7) turns approved
 * entries into verified pairs.
 */
export type UnverifiedDirection = 'hi_to_sa' | 'sa_to_hi';
export interface UnverifiedEntry { source: string; output: string; direction: UnverifiedDirection; engine: string; at: number }

export const UNVERIFIED_QUEUE_LIMIT = 500;
const queue = new Map<string, UnverifiedEntry>();

export function recordUnverifiedTranslation(e: { source: string; output: string; direction: UnverifiedDirection; engine: string }): void {
  const source = (e.source || '').trim();
  const output = (e.output || '').trim();
  if (!source || !output || source === output) return;
  const key = `${e.direction}||${source}`;
  queue.delete(key); // re-insert so the newest entry is last
  queue.set(key, { source, output, direction: e.direction, engine: e.engine || 'unknown', at: Date.now() });
  while (queue.size > UNVERIFIED_QUEUE_LIMIT) {
    const oldest = queue.keys().next().value;
    if (oldest === undefined) break;
    queue.delete(oldest);
  }
}

export function getUnverifiedQueue(): UnverifiedEntry[] {
  return [...queue.values()];
}

export function clearUnverifiedQueue(): void {
  queue.clear();
}
