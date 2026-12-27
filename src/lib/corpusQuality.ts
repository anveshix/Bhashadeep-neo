/**
 * Corpus quality tiers (U2, docs/specs/accuracy-95.md).
 *
 * The corpora mix real Santali with rows whose "Santali" side is mostly copied Hindi, English
 * letters or numbered templates. Serving those rows as exact answers or as prompt examples
 * teaches the engines Hindi calques. This module sorts a Hindi/Santali pair into:
 *   clean    - nothing wrong found by these checks (NOT the same as teacher-verified; that comes in U7)
 *   suspect  - kept in the data, but not served as an answer or example
 *   rejected - unusable (an empty side, or identical multi-word sides)
 * Nothing is deleted. Checks are cheap enough to run at load time.
 */
export type QualityTier = 'clean' | 'suspect' | 'rejected';
export type QualityReason = 'empty_side' | 'identical_sides' | 'latin_in_santali' | 'numbered_template' | 'hindi_copied' | 'malformed_text';
export interface QualityAssessment { tier: QualityTier; reasons: QualityReason[] }

/** Share of Santali words copied from the Hindi side at which a multi-word pair is suspect. */
export const HINDI_COPY_THRESHOLD = 0.5;
const MIN_WORDS_FOR_COPY_CHECK = 3;

const PUNCT = /[\s।॥᱾᱿.,!?;:"'“”‘’()[\]{}—–\-/|]+/;
const NUMBER = /^[\d०-९᱐-᱙]+(?:[.,][\d०-९᱐-᱙]+)?$/;
const TEMPLATE = /(?:क्रमांक|संख्या|वेरिएंट|पदबंध|वाक्यांश|variant|item|phrase)\s*[\d०-९]+|[\d०-९]+\s*(?:वाँ|वां|वीं|वें)(?=\s|$)/i;

// Two vowel signs in a row (e.g. "रााग्") or a halant followed by a vowel sign never occur in correct Devanagari
const MALFORMED = /[\u093e-\u094c\u0962\u0963]{2}|\u094d[\u093e-\u094c]/;

function words(s: string): string[] {
  // Bracketed qualifiers such as "(विशेष)" are stripped before a pair is served, so they are not judged.
  return (s || '').normalize('NFC').replace(/\([^)]*\)/g, ' ').split(PUNCT).map(w => w.trim()).filter(Boolean);
}

export function assessPair(hindi: string, santali: string): QualityAssessment {
  const hw = words(hindi), sw = words(santali);
  if (!hw.length || !sw.length) return { tier: 'rejected', reasons: ['empty_side'] };

  const reasons: QualityReason[] = [];
  if (hw.join(' ') === sw.join(' ')) {
    return sw.length > 1 ? { tier: 'rejected', reasons: ['identical_sides'] } : { tier: 'suspect', reasons: ['identical_sides'] };
  }
  if (/[A-Za-z]/.test(santali)) reasons.push('latin_in_santali');
  if (TEMPLATE.test(hindi) || TEMPLATE.test(santali)) reasons.push('numbered_template');
  if (MALFORMED.test(santali.normalize('NFC'))) reasons.push('malformed_text');

  const content = sw.filter(w => !NUMBER.test(w));
  if (content.length >= MIN_WORDS_FOR_COPY_CHECK) {
    const hiSet = new Set(hw);
    const copied = content.filter(w => hiSet.has(w)).length;
    if (copied / content.length >= HINDI_COPY_THRESHOLD) reasons.push('hindi_copied');
  }
  return { tier: reasons.length ? 'suspect' : 'clean', reasons };
}

/** True only for clean pairs: the ones that may answer a lookup or appear as a prompt example. */
export function isServablePair(hindi: string, santali: string): boolean {
  if (typeof hindi !== 'string' || typeof santali !== 'string') return false;
  return assessPair(hindi, santali).tier === 'clean';
}

export function tierCounts(pairs: Array<[string, string]>): Record<QualityTier, number> {
  const out: Record<QualityTier, number> = { clean: 0, suspect: 0, rejected: 0 };
  for (const [h, s] of pairs) out[assessPair(h, s).tier]++;
  return out;
}
