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
  // आप → आम: the dictionary book writes "क्या आपका नाम रमेश है?" as "चेत् आमाक् ञुतुम रमेस काना?"
  'मैं': ['इञ', '1sg'], 'हम': ['आले', '1pl_excl'], 'तुम': ['आम', '2sg'], 'तू': ['आम', '2sg'], 'आप': ['आम', '2sg'],
  'वह': ['उनी', '3sg_anim'], 'वो': ['उनी', '3sg_anim'], 'वे': ['उनकु', '3pl']
};
const SA_PRONOUN: Record<string, [string, string]> = {
  'इञ': ['मैं', '1sg'], 'आम': ['तुम', '2sg'], 'आपे': ['आप', '2pl'], 'उनी': ['वह', '3sg_anim'], 'ओनी': ['वह', '3sg_anim'],
  'आले': ['हम', '1pl_excl'], 'आबो': ['हम', '1pl_incl'], 'आबोन': ['हम', '1pl_incl'], 'उनकु': ['वे', '3pl'], 'ओनको': ['वे', '3pl']
};
const HI_PARTICLE: Record<string, string> = { 'तो': 'दो', 'भी': 'हों', 'में': 'रे', 'पर': 'रे', 'कौन': 'ओकोय' };
const SA_PARTICLE: Record<string, string> = {
  'ओका': 'कहाँ', 'दो': 'तो', 'हों': 'भी', 'रे': 'में', 'ओकाते': 'कहाँ', 'ओकारे': 'कहाँ', 'चेत्': 'क्या', 'चेद': 'क्या', 'ओकोय': 'कौन',
  // common loanwords that the word lists spell the Hindi way only
  'इस्कुल': 'स्कूल', 'इसकुल': 'स्कूल'
};
// U16 possessives, as the dictionary book writes them: मेरा नाम → इञाक् ञुतुम, तुम्हारा/आपका → आमाक्.
// With kin the book uses the plain pronoun: मेरी माँ → इञ आयो, आपका पिताजी → आम बाबा.
const HI_POSSESSIVE: Record<string, [string, string]> = Object.fromEntries([
  ...['मेरा', 'मेरी', 'मेरे'].map(w => [w, ['इञाक्', 'इञ']]),
  ...['तुम्हारा', 'तुम्हारी', 'तुम्हारे', 'आपका', 'आपकी', 'आपके'].map(w => [w, ['आमाक्', 'आम']]),
  ...['उसका', 'उसकी', 'उसके'].map(w => [w, ['उनियाक्', 'उनी']])
]);
const KIN_HI = new Set(['माँ', 'मां', 'माता', 'पिता', 'पिताजी', 'बाबा', 'भाई', 'बहन', 'बेटा', 'बेटी', 'दादा', 'दादी', 'नाना', 'नानी']);
const SA_POSSESSIVE: Record<string, string> = { 'इञाक्': 'मेरा', 'आमाक्': 'तुम्हारा', 'उनियाक्': 'उसका' };
// Hindi nouns that take मेरी, not मेरा: those ending in ी, and a few common ones that do not show it
const FEM_HI = new Set(['किताब', 'बात', 'चीज़', 'चीज', 'गाय', 'रात', 'सड़क', 'आँख', 'आंख', 'माँ', 'मां', 'बहन', 'भाषा', 'कक्षा', 'परीक्षा', 'पुस्तक']);
const FEMALE_HI = new Set(['माँ', 'मां', 'माता', 'बहन', 'बेटी', 'दादी', 'नानी', 'लड़की', 'औरत', 'महिला', 'दीदी', 'चाची', 'मौसी', 'शिक्षिका', 'छात्रा']);
/** रहा → रही, खाता → खाती, जाएगा → जाएगी, गया → गई. Only on the verb words. */
export const feminineHindiVerb = (v: string) =>
  v.split(' ').map(w => w.replace(/^(रहा|रहे)$/u, 'रही').replace(/(?<=\S)(ता|ते)$/u, 'ती').replace(/(?<=\S)(गा|गे)$/u, 'गी').replace(/^गया$/u, 'गई').replace(/^(\S+)या$/u, '$1यी')).join(' ');
const hindiPossessive = (masc: string, noun: string) => {
  const head = noun.split(/\s+/)[0] || '';
  return /ी$/u.test(head) || FEM_HI.has(head) ? masc.replace(/ा$/u, 'ी') : masc;
};
// Santali negation carries the subject (बाञ, बाम …), as in the book's "इञ बाञ बेमाना" (I am not dishonest)
const SA_NEG: Record<string, string> = Object.fromEntries(
  [...Object.entries(SANTALI_SUBJECT_SUFFIXES as Record<string, string>).filter(([, v]) => v).map(([k, v]) => [`बा${v}`, k]), ['बाय', '3sg_anim']]
);

// subject markers standing alone before the verb, and joined to the word before it (U16)
const SA_CLITIC: Record<string, string> = { 'एम': '2sg', 'इञ': '1sg', 'इञ्': '1sg', 'ए': '3sg_anim', 'को': '3pl', 'ले': '1pl_excl', 'बोन': '1pl_incl', 'पे': '2pl', 'किन': '3du' };
const JOINED_CLITIC: Array<[string, string, string]> = [['ेम', '2sg', ''], ['िञ', '1sg', ''], ['म', '2sg', ''], ['ञ', '1sg', ''], ['य', '3sg_anim', ''], ['े', '3sg_anim', '']];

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
  // "चले जाना", "पका हुआ": an infinitive or a participle phrase, not a sentence (found in the book's phrase list)
  if (!aux && (/ना$/u.test(last) || /^(?:हुआ|हुई|हुए)$/u.test(last))) return null;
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
  let negated = false, subjectWord = false;
  let subject = verb.subject;
  const out: string[] = [];
  for (let i = 0; i < head.length; i++) {
    const w = head[i];
    if (i === firstReal && HI_PRONOUN[w]) { out.push(HI_PRONOUN[w][0]); subject = HI_PRONOUN[w][1]; subjectWord = true; continue; }
    if (i + 1 < head.length && !HI_PARTICLE[head[i + 1]]) {
      const pair = cleanAnswer(lookup(`${w} ${head[i + 1]}`));
      if (pair && pair !== `${w} ${head[i + 1]}`) { out.push(pair); i++; continue; }
    }
    if (w === 'क्या') { out.push('चेत्'); continue; } // the book opens yes/no questions with चेत् too
    if (HI_POSSESSIVE[w] && i + 1 < head.length) {
      const [poss, pronoun] = HI_POSSESSIVE[w];
      out.push(KIN_HI.has(head[i + 1]) ? pronoun : poss);
      continue;
    }
    if (w === 'नहीं' && i === head.length - 1 && verb.tense === 'future') { negated = true; continue; } // "मैं नहीं जाऊँगा"

    // the book: "कहाँ जा रहे हो?" → "ओकाम सेनोक् काना?", "तुम कहाँ रहते हो?" → "आम ओका रेम ताहेंना?"
    if (w === 'कहाँ' || w === 'कहां') { out.push(MOTION.has(verb.infinitive) ? 'ओका' : 'ओका रे'); continue; }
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
  if (negated) return [...out, `बा${sfx}`, joinMorph(root, 'आ')].filter(Boolean).join(' '); // the subject moves to बा-
  // Where the subject marker goes, as the book writes it: on the word just before the verb when there is
  // one after the subject (आम ओका खोनेम हिजुक् काना, आयो ओड़ाक् रे दाकाय इसिनेदा), otherwise on the verb.
  const kept = out.filter(Boolean);
  const moveClitic = kept.length >= 2 || (kept.length === 1 && !subjectWord && /^(?:ओका|ओका रे|चेत्)$/u.test(kept[0]));
  const stem = santaliStem(root, verb.tense, intransitive, noEt);
  if (moveClitic && subject !== '3sg_inan') {
    const last = kept.pop() as string;
    return [...kept, ...attachClitic(last, subject), stem.bare].join(' ');
  }
  return [...kept, stem.withSubject(sfx, subject)].join(' ');
}

/** The verb without and with its subject marker. present_indefinite takes the -आ form, as the book does
 *  ("तुम क्या करते हो?" → "आम चेत् एम चिकाया"); transitive continuous takes -एदा ("खाना पका रही है" → "दाकाय इसिनेदा"). */
function santaliStem(root: string, tense: Tense, intransitive: boolean, noEt: boolean): { bare: string; withSubject: (sfx: string, subject: string) => string } {
  if (tense === 'present_continuous') {
    if (noEt) return { bare: `${root} काना`, withSubject: sfx => `${root} काना${sfx}` };
    const eda = `${joinMorph(root, 'एद')}ा`;
    return { bare: eda, withSubject: sfx => `${eda}${sfx}` };
  }
  if (tense === 'recent_past') {
    const st = joinMorph(root, intransitive || /ओक्$/u.test(root) ? 'एन' : 'केत्');
    return { bare: joinMorph(st, 'आ'), withSubject: (_s, subject) => santaliVerbForm(root, tense, subject, intransitive) };
  }
  const t: Tense = tense === 'present_indefinite' ? 'future' : tense;
  return { bare: joinMorph(root, 'आ'), withSubject: (_s, subject) => santaliVerbForm(root, t, subject, intransitive) };
}

const SHORT_CLITIC: Record<string, string> = { '1sg': 'ञ', '2sg': 'म', '3sg_anim': 'य' };
const VOWEL_END = /[ािीुूेैोौंँआइईउऊएऐओऔ]$/u;
/** The subject marker on the word before the verb: ओका → ओकाम, दाका → दाकाय, खोन → खोनेम, ओड़ाक् → ओड़ाक् एम. */
export function attachClitic(word: string, subject: string): string[] {
  const short = SHORT_CLITIC[subject];
  const full = (SANTALI_SUBJECT_SUFFIXES as Record<string, string>)[subject] ?? '';
  if (!short) return full ? [word, full] : [word]; // plural and dual markers stand alone: उनकु को पाड़हाक् काना
  if (VOWEL_END.test(word)) return [`${word}${short}`];
  // after a consonant the markers are -इञ (I), -एम (you), -ए (he/she)
  const vowel = subject === '1sg' ? 'इ' : 'ए';
  if (/[्ः]$/u.test(word)) return [word, subject === '3sg_anim' ? 'ए' : `${vowel}${short}`];
  return [subject === '3sg_anim' ? `${word}े` : `${word}${subject === '1sg' ? 'ि' : 'े'}${short}`];
}

// ---------------------------------------------------------------- Santali → Hindi
const infinitiveOf = (s: string | null | undefined) => { const v = firstWord(s); return /ना$/u.test(v) ? v : ''; };

function santaliClauseToHindi(words: string[], lookup: Lookup): string {
  const n = words.length;
  let subject = '', start = n, tense: Tense | '' = '', infinitive = '', bareVerb = false;
  const kana = n >= 2 ? SA_KANA[words[n - 1].replace(/्$/u, '')] : undefined;
  if (kana !== undefined) {
    // [verb] काना+subject: going on now
    const v = words[n - 2].replace(/ः/g, 'क्');
    const roots = /(?:एत्|ेत्|एद्|ेद्)$/u.test(v) ? [v.replace(/(?:एत्|ेत्|एद्|ेद्)$/u, ''), v] : [v];
    for (const r of roots) { infinitive = infinitiveOf(lookup(r)); if (infinitive) break; }
    if (!infinitive) return '';
    tense = 'present_continuous'; subject = kana; start = n - 2;
  } else {
    // one inflected verb at the end, read only through a tense ending (the bare future only after a negation)
    const negBefore = n >= 2 && SA_NEG[words[n - 2].replace(/्$/u, '')] !== undefined;
    if (negBefore) {
      const bare = words[n - 1].replace(/ः/g, 'क्').replace(/-/g, '');
      const roots = /(?:आ|ा)$/u.test(bare) ? [bare.slice(0, -1), `${bare.slice(0, -1)}्`, bare.slice(0, -1).replace(/ग$/u, 'क्')] : [];
      for (const r of roots) { infinitive = infinitiveOf(lookup(r)); if (infinitive) { tense = 'future'; start = n - 1; break; } }
    }
    for (const c of infinitive ? [] : santaliFormCandidates(words[n - 1])) {
      if (!c.tense || c.rule === 'verb:future') continue;
      infinitive = infinitiveOf(lookup(c.root));
      if (infinitive) { tense = c.tense; subject = c.subject && c.subject !== '3sg_anim' ? c.subject : ''; start = n - 1; break; }
    }
    if (!infinitive) {
      // a verb with no subject on it, the subject marked on a word before it (U16): दाकाय इसिनेदा, आमेम जोमा
      const bare = words[n - 1].replace(/ः/g, 'क्').replace(/-/g, '');
      const eda = bare.match(/^(.+?)(?:एदा|ेदा)$/u);
      const fut = bare.match(/^(.+?)(?:आ|ा|या)$/u);
      if (eda) for (const r of [eda[1], `${eda[1]}्`]) { infinitive = infinitiveOf(lookup(r)); if (infinitive) { tense = 'present_continuous'; break; } }
      if (!infinitive && fut) for (const r of [fut[1], `${fut[1]}्`, fut[1].replace(/ग$/u, 'क्')]) { infinitive = infinitiveOf(lookup(r)); if (infinitive) { tense = 'future'; break; } }
      if (infinitive) { start = n - 1; bareVerb = true; }
    }
    if (!infinitive || !tense) return '';
  }
  const out: string[] = [];
  let pronounSubject = '', cliticSubject = '';
  for (let i = 0; i < start; i++) {
    const w = words[i].replace(/्$/u, '');
    // a subject marker standing alone just before the verb: ओड़ाक् एम सेनोक्-आ, उनकु को पाड़हाक् काना
    if (i > 0 && i === start - 1 && SA_CLITIC[words[i]] !== undefined) { cliticSubject = SA_CLITIC[words[i]]; continue; }
    const firstSubjectSlot = i === 0 || (i === 1 && /^चेत्?$/u.test(words[0].replace(/्$/u, ''))); // चेत् आम … ?
    if (firstSubjectSlot && SA_PRONOUN[w] && !pronounSubject) { out.push(SA_PRONOUN[w][0]); pronounSubject = SA_PRONOUN[w][1]; continue; }
    if (SA_PARTICLE[words[i]] || SA_PARTICLE[w]) { out.push(SA_PARTICLE[words[i]] || SA_PARTICLE[w]); continue; }
    if (/^[0-9०-९]+$/u.test(w)) { out.push(w); continue; }
    if (SA_NEG[w] !== undefined && i === start - 1) { out.push('नहीं'); subject = subject || SA_NEG[w]; continue; }
    const poss = SA_POSSESSIVE[words[i]] || SA_POSSESSIVE[`${w}्`];
    if (poss && i + 1 < start) {
      const nounHi = cleanAnswer(lookup(words[i + 1])) || '';
      out.push(hindiPossessive(poss, nounHi));
      continue;
    }
    if (SA_PRONOUN[w] || w === 'बाङ' || w === 'आलो') return ''; // a second subject or a negation
    if (i + 1 < start) {
      // two words the lists know together, e.g. गिदरा को → बच्चे
      const pair = cleanAnswer(lookup(`${words[i]} ${words[i + 1]}`)) || (/^(?:को|किन)$/u.test(words[i + 1]) ? cleanAnswer(lookup(`${words[i]}${words[i + 1]}`)) : '');
      if (pair && pair !== `${words[i]} ${words[i + 1]}`) { out.push(pair); i++; continue; }
    }
    if (/^(?:को|किन)$/u.test(w)) return ''; // a plural marker the lists could not join to its noun
    let hit = cleanAnswer(lookup(words[i]));
    if ((!hit || hit === words[i]) && i === start - 1) {
      // the subject marker joined to the word before the verb: ओकाम, खोनेम, दाकाय, आसड़ाञ
      for (const [tail, subj, add] of JOINED_CLITIC) {
        if (!words[i].endsWith(tail) || words[i].length <= tail.length + 1) continue;
        const base = words[i].slice(0, -tail.length) + add;
        const h = SA_PARTICLE[base] || cleanAnswer(lookup(base));
        if (h && h !== base) { hit = h; cliticSubject = subj; break; }
      }
    }
    if (!hit || hit === words[i]) return '';
    out.push(hit);
  }
  if (bareVerb && !cliticSubject && !pronounSubject && !subject) return ''; // a bare verb needs a subject somewhere
  if (pronounSubject && cliticSubject && pronounSubject !== cliticSubject) return ''; // इञ … को: the two do not agree
  const subj = subject || cliticSubject || pronounSubject || '3sg_anim';
  let v = hindiVerbForm(infinitive, tense as Tense, subj);
  if (!v) return '';
  // a woman or girl as the subject takes the feminine verb: माँ … पकाती है, बहन … जा रही है
  if (!pronounSubject && FEMALE_HI.has((out[0] || '').split(/\s+/)[0])) v = feminineHindiVerb(v);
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
