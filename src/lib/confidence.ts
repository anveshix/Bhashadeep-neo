/**
 * U10: how far to trust an answer (भरोसा स्तर), from where it came from and how much of the
 * input the app actually knew. The levels tell the person and the next engine what to do:
 *   high   (भरोसेमंद): checked by a teacher, or an exact match in a published book or the clean corpus
 *   (U12: also corrections that two people agreed on, or a teacher's imported file; a person's own correction is medium on their device)
 *   medium (जाँच करें): built by rules from words the app mostly knows, or an AI answer (never high)
 *   low    (अनुमान, जाँच ज़रूरी): built by rules with many unknown words, Hindi left in the Santali,
 *          or the input handed back unchanged
 */
export type ConfidenceLevel = 'high' | 'medium' | 'low';
export type Confidence = { level: ConfidenceLevel; score: number; label: string; basis: string };
export type AnswerKind = 'teacher' | 'community' | 'mine' | 'book' | 'curated' | 'cache' | 'rules' | 'neural' | 'empty';

const LABEL: Record<ConfidenceLevel, string> = { high: 'भरोसेमंद', medium: 'जाँच करें', low: 'अनुमान — जाँच ज़रूरी' };
const BASE: Record<AnswerKind, number> = { teacher: 0.97, community: 0.85, mine: 0.75, book: 0.9, curated: 0.85, cache: 0.7, neural: 0.6, rules: 0.3, empty: 0 };
const BASIS: Record<AnswerKind, string> = {
  teacher: 'शिक्षक ने जाँचा', community: 'उपयोगकर्ताओं ने सुधारा', mine: 'आपका अपना सुधार', book: 'प्रकाशित शब्दकोश से', curated: 'जाँचे हुए कॉर्पस से', cache: 'पहले का उत्तर',
  neural: 'AI से (जाँच बाकी)', rules: 'नियमों से (जाँच बाकी)', empty: 'खाली'
};

/** Map an engine/source name used in the app to the kind of answer it is. */
export function kindOfSource(source: string): AnswerKind {
  const s = (source || '').toLowerCase();
  if (!s || s === 'empty') return 'empty';
  if (s.includes('teacher')) return 'teacher';
  if (s.includes('community')) return 'community';
  if (s.includes('my_correction') || s.includes('my-correction')) return 'mine';
  if (s.includes('reference_book')) return 'book';
  if (/cache|local_tm|vector/.test(s)) return 'cache';
  if (/gemini|sarvam|bhashini|neural|llm|genai|ai_/.test(s)) return 'neural';
  if (/dropin|lexicon|master|corpus|exact|santhal_pargana|dictionary/.test(s)) return 'curated';
  return 'rules';
}

const words = (s: string): string[] => (s || '').normalize('NFC').match(/[\u0900-\u0963\u0971-\u097f]+/g) || [];

export function scoreConfidence(a: {
  kind: AnswerKind; source: string; output: string; direction: 'hi_to_sa' | 'sa_to_hi'; knownShare?: number;
}): Confidence {
  let score = BASE[a.kind];
  const notes: string[] = [BASIS[a.kind]];
  const out = (a.output || '').normalize('NFC').trim(), src = (a.source || '').normalize('NFC').trim();
  if (!out) return { level: 'low', score: 0, label: LABEL.low, basis: 'कोई उत्तर नहीं' };
  if (a.kind === 'rules') {
    const share = Math.max(0, Math.min(1, a.knownShare ?? 0));
    score += 0.45 * share; // a sentence built by rules is never more than 'medium', however many words are known
    notes.push(`${Math.round(share * 100)}% शब्द ऐप जानता है`);
  }
  if (out === src) { score = Math.min(score, 0.2); notes.push('उत्तर इनपुट जैसा ही है'); }
  if (a.direction === 'hi_to_sa' && !['teacher', 'book', 'community', 'mine'].includes(a.kind)) {
    const srcWords = new Set(words(src));
    const outWords = words(out);
    const left = outWords.filter(w => srcWords.has(w) && w.length > 2).length;
    if (outWords.length && left / outWords.length >= 0.3) { score -= 0.25; notes.push('संथाली में हिंदी शब्द बचे हैं'); }
  }
  score = Math.round(Math.max(0, Math.min(1, score)) * 100) / 100;
  const level: ConfidenceLevel = score >= 0.8 ? 'high' : score >= 0.55 ? 'medium' : 'low';
  return { level, score, label: LABEL[level], basis: notes.join(' · ') };
}

/** Share of the input's words that a lookup function knows (0..1). */
export function knownWordShare(text: string, known: (w: string) => boolean): number {
  const ws = words(text).filter(w => w.length >= 2);
  return ws.length ? ws.filter(known).length / ws.length : 0;
}
