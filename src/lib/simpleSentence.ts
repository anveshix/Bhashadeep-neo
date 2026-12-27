/**
 * U13: short everyday sentences built word by word (सरल वाक्य).
 *
 * The 5-user test (Dec 26) showed that the rule engines get the commonest classroom sentences wrong:
 *   "मैं तो स्कूल जा रहा हूँ"  → तो became खान, "जा रहा हूँ" became "जा ताहेनकेदाए"
 *   "इञ दो इस्कुल चालाक् काना" → दो became को, "चालाक् काना" became "जाना है"
 *   "उनी दाका जोमेदाए"         → "वह खाना वह खाता है" (the subject said twice)
 * This module handles one clause of the shape  [subject] [तो/भी] [words…] [verb]  in either direction.
 * Every word must be known, the verb must be one it can read, and the clause must be short;
 * otherwise it returns '' and the rule engines run as before. Nothing here is saved as a checked pair,
 * and the confidence level for these answers stays at "check" (medium), never "high".
 *
 * Grammar written from general knowledge of Santali, in our own words:
 *   - the subject is marked again on the verb: इञ … चालाक् कानाञ (I … am going)
 *   - present continuous: intransitive root + काना + subject (चालाक् कानाञ);
 *     transitive root + एत् + काना + subject (जोमेत् कानाए)
 *   - दो marks the topic (Hindi तो), हों means भी, रे after a noun means में
 * Hindi verbs come out masculine where Hindi marks gender (रहा, खाता); the 👎 correction fixes the rest.
 */
import { hindiVerbCandidates, hindiVerbForm, santaliFormCandidates, santaliVerbForm, INTRANSITIVE_HI, VERB_ROOT, cleanAnswer, type Tense } from './wordForms';
import { joinMorph } from './wordFormation';
import { SANTALI_SUBJECT_SUFFIXES } from './morphology_engine';
import { standardizeSantaliSpelling } from './santaliOrthography';

type Lookup = (word: string) => string | null | undefined;
const MAX_WORDS = 10;
const nfc = (s: string) => (s || '').normalize('NFC').trim();
const firstWord = (s: string) => { const v = cleanAnswer(s); return v && !/\s/.test(v) ? v : ''; };

// ---------------------------------------------------------------- closed word classes
const HI_PRONOUN: Record<string, [string, string]> = {
  'मैं': ['इञ', '1sg'], 'हम': ['आले', '1pl_excl'], 'तुम': ['आम', '2sg'], 'तू': ['आम', '2sg'], 'आप': ['आपे', '2pl'],
  'वह': ['उनी', '3sg_anim'], 'वो': ['उनी', '3sg_anim'], 'वे': ['उनकु', '3pl']
};
const SA_PRONOUN: Record<string, [string, string]> = {
  'इञ': ['मैं', '1sg'], 'आम': ['तुम', '2sg'], 'आपे': ['आप', '2pl'], 'उनी': ['वह', '3sg_anim'], 'ओनी': ['वह', '3sg_anim'],
  'आले': ['हम', '1pl_excl'], 'आबो': ['हम', '1pl_incl'], 'आबोन': ['हम', '1pl_incl'], 'उनकु': ['वे', '3pl'], 'ओनको': ['वे', '3pl']
};
const HI_PARTICLE: Record<string, string> = { 'तो': 'दो', 'भी': 'हों', 'में': 'रे', 'पर': 'रे', 'कौन': 'ओकोय' };
const SA_PARTICLE: Record<string, string> = {
  'दो': 'तो', 'हों': 'भी', 'रे': 'में', 'ओकाते': 'कहाँ', 'ओकारे': 'कहाँ', 'चेत्': 'क्या', 'चेद': 'क्या', 'ओकोय': 'कौन',
  // common loanwords that the word lists spell the Hindi way only
  'इस्कुल': 'स्कूल', 'इसकुल': 'स्कूल'
};
const HI_AUX: Record<string, string> = { 'हूँ': '1sg', 'हूं': '1sg', 'हो': '2sg', 'है': '3sg_anim', 'हैं': '3pl' };
const SA_KANA: Record<string, string> = Object.fromEntries(
  Object.entries(SANTALI_SUBJECT_SUFFIXES as Record<string, string>).map(([k, v]) => [`काना${v}`, v ? k : ''])
);
const MOTION = new Set(['जाना', 'आना']);
// Santali takes these without एत् in the continuous, like the intransitive verbs (एनेच् कानाको, children are playing)
const NO_ET = new Set([...INTRANSITIVE_HI, 'खेलना']);

// ---------------------------------------------------------------- sentence splitting
type Piece = { words: string[]; end: string };
function clauses(text: string): Piece[] | null {
  const t = nfc(text);
  if (!t || /[,;:"“”()\[\]{}<>/\\]|[A-Za-z]/.test(t)) return null; // lists, quotes, code or English: leave to the engines
  const out: Piece[] = [];
  const re = /([^।?!.]+)([।?!.]*)/gu;
  for (let m: RegExpExecArray | null; (m = re.exec(t)); ) {
    const words = m[1].trim().split(/\s+/).filter(Boolean);
    if (!words.length) continue;
    if (words.length > MAX_WORDS) return null;
    out.push({ words, end: m[2] || '' });
  }
  return out.length ? out : null;
}
const joinClauses = (parts: string[], pieces: Piece[]) => parts.map((p, i) => `${p}${pieces[i].end}`).join(' ').trim();

// ---------------------------------------------------------------- Hindi → Santali
type HiVerb = { start: number; infinitive: string; tense: Tense; subject: string };
function hindiVerbAtEnd(w: string[]): HiVerb | null {
  const n = w.length, last = w[n - 1], aux = HI_AUX[last];
  if (n >= 3 && aux && /^(?:रहा|रही|रहे)$/u.test(w[n - 2]))
    return { start: n - 3, infinitive: `${w[n - 3]}ना`, tense: 'present_continuous', subject: aux };
  if (n >= 2 && aux && /(?:ता|ती|ते)$/u.test(w[n - 2]) && w[n - 2].length > 2)
    return { start: n - 2, infinitive: `${w[n - 2].slice(0, -2)}ना`, tense: 'present_indefinite', subject: aux };
  if (!aux) {
    const c = hindiVerbCandidates(last).find(x => x.tense === 'future' || x.tense === 'recent_past');
    if (c) return { start: n - 1, infinitive: c.infinitive, tense: c.tense, subject: c.subject };
  }
  return null;
}

// "लिखा जाता है" (passive), "जा सकता हूँ" (can), "खा चुका" (already): verb chains this module does not build
const HELPER_VERBS = new Set(['सकना', 'चुकना', 'लगना', 'चाहना', 'पाना']);
const isHindiVerbForm = (w: string) => /(?:ा|या|ी|यी|ए|ये|कर|ने|ना)$/u.test(w) && hindiVerbCandidates(w).length > 0;

function hindiClauseToSantali(words: string[], lookup: Lookup): string {
  const verb = hindiVerbAtEnd(words);
  if (!verb || HELPER_VERBS.has(verb.infinitive)) return '';
  const head = words.slice(0, verb.start);
  const before = head[head.length - 1] || '';
  if (MOTION.has(verb.infinitive) && before && isHindiVerbForm(before) && !cleanAnswer(lookup(before))) return '';
  if (MOTION.has(verb.infinitive) && /^(?:किया|किए|किये|दिया|लिया|कहा|बताया|भेजा|लिखा|पढ़ा|देखा|सुना|बनाया|पाया|माना)$/u.test(before)) return '';
  const firstReal = head[0] === 'क्या' ? 1 : 0;
  let subject = verb.subject;
  const out: string[] = [];
  for (let i = 0; i < head.length; i++) {
    const w = head[i];
    if (i === firstReal && HI_PRONOUN[w]) { out.push(HI_PRONOUN[w][0]); subject = HI_PRONOUN[w][1]; continue; }
    if (i + 1 < head.length && !HI_PARTICLE[head[i + 1]]) {
      const pair = cleanAnswer(lookup(`${w} ${head[i + 1]}`));
      if (pair && pair !== `${w} ${head[i + 1]}`) { out.push(pair); i++; continue; }
    }
    if (w === 'क्या') { if (i > 0) out.push('चेत्'); continue; } // a question-opening क्या has no Santali word
    if (w === 'कहाँ' || w === 'कहां') { out.push(MOTION.has(verb.infinitive) ? 'ओकाते' : 'ओकारे'); continue; }
    if (HI_PARTICLE[w] && i > firstReal) { out.push(HI_PARTICLE[w]); continue; }
    if (/^[0-9०-९]+$/u.test(w)) { out.push(w); continue; }
    if (HI_PARTICLE[w] || HI_PRONOUN[w] || HI_AUX[w] || w === 'नहीं' || w === 'न' || w === 'मत') return ''; // not this simple shape
    const hit = cleanAnswer(lookup(w));
    if (!hit || hit === w) return '';
    out.push(hit);
  }
  const root = VERB_ROOT[verb.infinitive] || firstWord(lookup(verb.infinitive));
  if (!root || root === verb.infinitive) return '';
  const sfx = (SANTALI_SUBJECT_SUFFIXES as Record<string, string>)[subject] ?? 'ए';
  const intransitive = INTRANSITIVE_HI.has(verb.infinitive);
  const noEt = NO_ET.has(verb.infinitive);
  const form = verb.tense === 'present_continuous'
    ? `${noEt ? root : joinMorph(root, 'एत्')} काना${sfx}`
    : santaliVerbForm(root, verb.tense, subject, intransitive);
  return [...out, form].filter(Boolean).join(' ');
}

// ---------------------------------------------------------------- Santali → Hindi
const infinitiveOf = (s: string | null | undefined) => { const v = firstWord(s); return /ना$/u.test(v) ? v : ''; };

function santaliClauseToHindi(words: string[], lookup: Lookup): string {
  const n = words.length;
  let subject = '', start = n, tense: Tense | '' = '', infinitive = '';
  const kana = n >= 2 ? SA_KANA[words[n - 1].replace(/्$/u, '')] : undefined;
  if (kana !== undefined) {
    // [verb] काना+subject: going on now
    const v = words[n - 2].replace(/ः/g, 'क्');
    const roots = /(?:एत्|ेत्|एद्|ेद्)$/u.test(v) ? [v.replace(/(?:एत्|ेत्|एद्|ेद्)$/u, ''), v] : [v];
    for (const r of roots) { infinitive = infinitiveOf(lookup(r)); if (infinitive) break; }
    if (!infinitive) return '';
    tense = 'present_continuous'; subject = kana; start = n - 2;
  } else {
    // one inflected verb at the end, read only through a tense ending (not the bare future guess)
    for (const c of santaliFormCandidates(words[n - 1])) {
      if (!c.tense || c.rule === 'verb:future') continue;
      infinitive = infinitiveOf(lookup(c.root));
      if (infinitive) { tense = c.tense; subject = c.subject && c.subject !== '3sg_anim' ? c.subject : ''; start = n - 1; break; }
    }
    if (!infinitive || !tense) return '';
  }
  const out: string[] = [];
  let pronounSubject = '';
  for (let i = 0; i < start; i++) {
    const w = words[i].replace(/्$/u, '');
    if (i === 0 && SA_PRONOUN[w]) { out.push(SA_PRONOUN[w][0]); pronounSubject = SA_PRONOUN[w][1]; continue; }
    if (SA_PARTICLE[words[i]] || SA_PARTICLE[w]) { out.push(SA_PARTICLE[words[i]] || SA_PARTICLE[w]); continue; }
    if (/^[0-9०-९]+$/u.test(w)) { out.push(w); continue; }
    if (SA_PRONOUN[w] || w === 'बाङ' || w === 'आलो') return ''; // a second subject or a negation
    if (i + 1 < start) {
      // two words the lists know together, e.g. गिदरा को → बच्चे
      const pair = cleanAnswer(lookup(`${words[i]} ${words[i + 1]}`)) || (/^(?:को|किन)$/u.test(words[i + 1]) ? cleanAnswer(lookup(`${words[i]}${words[i + 1]}`)) : '');
      if (pair && pair !== `${words[i]} ${words[i + 1]}`) { out.push(pair); i++; continue; }
    }
    if (/^(?:को|किन)$/u.test(w)) return ''; // a plural marker the lists could not join to its noun
    const hit = cleanAnswer(lookup(words[i]));
    if (!hit || hit === words[i]) return '';
    out.push(hit);
  }
  const subj = subject || pronounSubject || '3sg_anim';
  const v = hindiVerbForm(infinitive, tense as Tense, subj);
  if (!v) return '';
  return [...out, v].join(' ');
}

// ---------------------------------------------------------------- public
/** A short everyday sentence, or '' when it is not one this module can build with every word known. */
export function translateSimpleSentence(text: string, direction: 'hi_to_sa' | 'sa_to_hi', lookup: Lookup): string {
  const pieces = clauses(text);
  if (!pieces) return '';
  const parts: string[] = [];
  for (const p of pieces) {
    let built = '';
    try { built = direction === 'hi_to_sa' ? hindiClauseToSantali(p.words, lookup) : santaliClauseToHindi(p.words, lookup); } catch { built = ''; }
    if (!built) return '';
    parts.push(built);
  }
  const out = joinClauses(parts, pieces);
  return direction === 'hi_to_sa' ? standardizeSantaliSpelling(out) || out : out;
}
