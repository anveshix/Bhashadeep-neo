/**
 * Word-formation engine (शब्द-निर्माण), U5 — docs/specs/word-formation.md.
 *
 * Builds candidate Santali Devanagari forms from a root with the app's own rule tables
 * (case and number markers in santali_grammar_rules.json, tense and subject suffixes in
 * morphology_engine.ts) and the Sameer spelling standard. Every form is a CANDIDATE
 * (verified: false) for teachers to approve; nothing here is served as an answer.
 *
 * Join rules, taken from how the app's own corpus writes these forms:
 * - a vowel suffix after a consonant becomes a matra (दाल + आ -> दाला), as the corpus writes it;
 * - a checked stop before a vowel is voiced: त् -> द, च् -> ज, प् -> ब with a matra,
 *   and क् -> ग with the independent vowel (Sameer convention, e.g. मेनागआ);
 * - any other half consonant takes the vowel as a matra (एन् + आ -> एना);
 * - after a vowel or a matra the independent vowel stays.
 */
import rules from '../data/santali_grammar_rules.json';
import { SANTALI_SUBJECT_SUFFIXES, SANTALI_TENSES } from './morphology_engine';
import { standardizeSantaliSpelling } from './santaliOrthography';

export interface WordForm {
  form: string;
  root: string;
  rootHindi: string;
  pos: 'noun' | 'verb';
  grammar: string;        // Hindi label, e.g. "अधिकरण (में / पर)"
  hindiHint: string;      // e.g. "घर में / पर"
  features: Record<string, string>;
  note: string;           // what a teacher should check
  verified: false;
}

const MATRA: Record<string, string> = { 'अ': '', 'आ': 'ा', 'इ': 'ि', 'ई': 'ी', 'उ': 'ु', 'ऊ': 'ू', 'ए': 'े', 'ऐ': 'ै', 'ओ': 'ो', 'औ': 'ौ' };
const VOICED: Record<string, string> = { 'त': 'द', 'च': 'ज', 'प': 'ब', 'क': 'ग' };
const CONSONANT = /[\u0915-\u0939\u0958-\u095f]\u093c?$/;
const HALANT = '\u094d';

export function joinMorph(stem: string, suffix: string): string {
  const a = (stem || '').normalize('NFC'), b = (suffix || '').normalize('NFC');
  if (!a) return b;
  if (!b) return a;
  const v = b[0];
  if (!(v in MATRA)) return a + b;
  if (a.endsWith(HALANT) && a.length >= 2 && VOICED[a[a.length - 2]]) {
    const voiced = a.slice(0, -2) + VOICED[a[a.length - 2]];
    return a[a.length - 2] === 'क' ? voiced + b : voiced + MATRA[v] + b.slice(1);
  }
  // any other half consonant (न्, ञ्, ल् …) simply takes the vowel as a matra: एन् + आ -> एना
  if (a.endsWith(HALANT) && CONSONANT.test(a.slice(0, -1))) return a.slice(0, -1) + MATRA[v] + b.slice(1);
  if (CONSONANT.test(a)) return a + MATRA[v] + b.slice(1);
  return a + b;
}

const clean = (s: string) => (s || '').normalize('NFC').trim();
const std = (s: string) => standardizeSantaliSpelling(s) || s;

// --- nouns -------------------------------------------------------------------
interface Marker { label: string; suffix: string; hint: string }

// Where the rule table and the app's own corpus disagree, the corpus wins (counts from 26 Dec):
// genitive inanimate is written रेनाक् 1,515 times and रेयाक् 37 times, but रेआक् (the table) once.
const CASE_SUFFIX_FROM_CORPUS: Record<string, string[]> = { 'Genitive Inanimate': ['रेनाक्', 'रेयाक्'] };

const CASES: Marker[] = ((rules as any).noun_case_markers || []).flatMap((m: any) => {
  const name = String(m.case_name || '');
  const inside = (name.match(/\(([^)]*)\)/)?.[1] || '').replace(/\s*-\s*(सजीव|निर्जीव)\s*$/, '').trim();
  const label = name.replace(/\s*\(.*$/, '').trim();
  const suffixes = CASE_SUFFIX_FROM_CORPUS[label] || [String(m.suffix_dev || '').trim()];
  return suffixes.map(suffix => ({ label, suffix, hint: inside }));
}).filter((m: Marker) => m.suffix);

const NUMBERS: Marker[] = ((rules as any).number_markers || []).map((m: any) => ({
  label: String(m.number_class || '').replace(/\s*\(.*$/, '').trim(),
  suffix: String(m.suffix_dev || '').trim(),
  hint: /dual/i.test(m.number_class) ? 'दो' : 'बहुवचन'
})).filter((m: Marker) => m.suffix);

const CASE_HI: Record<string, string> = {
  Locative: 'अधिकरण', Ablative: 'अपादान', Instrumental: 'करण', 'Dative / Allative': 'संप्रदान/दिशा',
  'Genitive Animate': 'संबंध (सजीव)', 'Genitive Inanimate': 'संबंध (निर्जीव)'
};
const NUMBER_HI: Record<string, string> = { Dual: 'द्विवचन', Plural: 'बहुवचन' };
const ANIMACY_NOTE = 'किन/को सजीव (जीवित) संज्ञा के साथ लगते हैं — शिक्षक जाँचें कि यह शब्द सजीव है';

export function nounForms(entry: { root: string; hindi: string }): WordForm[] {
  const root = clean(entry.root), hi = clean(entry.hindi);
  if (!root) return [];
  const out = new Map<string, WordForm>();
  const add = (form: string, grammar: string, hint: string, features: Record<string, string>, note: string) => {
    const f = std(form);
    if (f && f !== root && !out.has(f)) out.set(f, { form: f, root, rootHindi: hi, pos: 'noun', grammar, hindiHint: hint, features, note, verified: false });
  };
  for (const c of CASES) {
    add(joinMorph(root, c.suffix), `${CASE_HI[c.label] || c.label} (${c.hint})`, `${hi} ${c.hint}`.trim(), { case: c.label }, 'प्रत्यय सही है या नहीं');
  }
  for (const n of NUMBERS) {
    const numbered = joinMorph(root, n.suffix);
    const nHint = n.hint === 'दो' ? `दो ${hi}` : `${hi} (बहुवचन)`;
    add(numbered, NUMBER_HI[n.label] || n.label, nHint, { number: n.label }, ANIMACY_NOTE);
    for (const c of CASES) {
      add(joinMorph(numbered, c.suffix), `${NUMBER_HI[n.label] || n.label} + ${CASE_HI[c.label] || c.label} (${c.hint})`, `${nHint} ${c.hint}`, { number: n.label, case: c.label }, ANIMACY_NOTE);
    }
  }
  return [...out.values()];
}

// --- verbs -------------------------------------------------------------------
const TENSES: Array<[string, string]> = [
  ['future', 'भविष्य काल'],
  ['present_indefinite', 'सामान्य वर्तमान'],
  ['present_continuous', 'चालू वर्तमान'],
  ['recent_past', 'बीता काल (निकट)'],
  ['anterior_past', 'बीता काल (पहले)']
];
const SUBJECTS: Array<[string, string]> = [
  ['1sg', 'मैं'], ['2sg', 'तुम'], ['3sg_anim', 'वह'], ['1pl_excl', 'हम (सुनने वाले के बिना)'],
  ['1pl_incl', 'हम सब'], ['2pl', 'तुम लोग'], ['3pl', 'वे']
];
const IMPERATIVE: Array<[string, string, string]> = [['2sg', 'मे', 'तुम'], ['2du', 'बेन', 'तुम दोनों'], ['2pl', 'पे', 'तुम लोग']];
// Middle/reflexive forms are common in the corpus (-ोक्पे 27 times, -ोगआ 3, -ेनाञ 11), so they are generated too.
const REFLEXIVE: Array<[string, string, string, boolean]> = [
  ['reflexive_future', 'ओक्', 'स्वयं/कर्मवाच्य, भविष्य', true],
  ['reflexive_past', 'एन्', 'स्वयं/कर्मवाच्य, बीता काल', true]
];

// --- Hindi meaning of a verb form (U5c) ----------------------------------------
// Only forms whose Hindi is regular are glossed: future, continuous present and the imperative.
// Masculine is used where Hindi marks gender. Past forms (ने and gender) and reflexive forms keep
// the grammar label, so they are not served until a teacher writes the meaning.
const SUBJ_HI: Record<string, { pro: string; fut: [string, string]; cont: string }> = {
  '1sg': { pro: 'मैं', fut: ['ूँगा', 'ऊँगा'], cont: 'रहा हूँ' },
  '2sg': { pro: 'तुम', fut: ['ोगे', 'ओगे'], cont: 'रहे हो' },
  '3sg_anim': { pro: 'वह', fut: ['ेगा', 'एगा'], cont: 'रहा है' },
  '1pl_excl': { pro: 'हम', fut: ['ेंगे', 'एँगे'], cont: 'रहे हैं' },
  '1pl_incl': { pro: 'हम सब', fut: ['ेंगे', 'एँगे'], cont: 'रहे हैं' },
  '2pl': { pro: 'तुम लोग', fut: ['ोगे', 'ओगे'], cont: 'रहे हो' },
  '3pl': { pro: 'वे', fut: ['ेंगे', 'एँगे'], cont: 'रहे हैं' }
};
const IMP_HI: Record<string, string> = { '2sg': 'तुम', '2du': 'तुम दोनों', '2pl': 'तुम लोग' };
const IRREGULAR_FUT: Record<string, Record<string, string>> = {
  दे: { '1sg': 'दूँगा', '2sg': 'दोगे', '3sg_anim': 'देगा', '1pl_excl': 'देंगे', '1pl_incl': 'देंगे', '2pl': 'दोगे', '3pl': 'देंगे' },
  ले: { '1sg': 'लूँगा', '2sg': 'लोगे', '3sg_anim': 'लेगा', '1pl_excl': 'लेंगे', '1pl_incl': 'लेंगे', '2pl': 'लोगे', '3pl': 'लेंगे' }
};

/** Hindi for a Santali verb form, from the Hindi infinitive (मारना). '' when the Hindi is not regular. */
export function hindiVerbGloss(infinitive: string, tense: string, subject: string): string {
  const inf = (infinitive || '').normalize('NFC').trim();
  if (!/ना$/.test(inf) || inf.length < 3) return '';
  const stem = inf.slice(0, -2);
  const last = stem.slice(-1);
  const consonantEnd = /[\u0915-\u0939\u0958-\u095f]$/.test(stem);
  const aaEnd = last === 'ा';
  const lastWord = stem.split(' ').pop() || '';
  if (tense === 'present_continuous') { const s = SUBJ_HI[subject]; return s ? `${s.pro} ${stem} ${s.cont}` : ''; }
  if (tense === 'future') {
    const s = SUBJ_HI[subject]; if (!s) return '';
    const irr = IRREGULAR_FUT[lastWord]?.[subject];
    if (irr) return `${s.pro} ${stem.slice(0, stem.length - lastWord.length)}${irr}`;
    if (consonantEnd) return `${s.pro} ${stem}${s.fut[0]}`;
    if (aaEnd) return `${s.pro} ${stem}${s.fut[1]}`;
    return '';
  }
  if (tense === 'imperative') {
    const p = IMP_HI[subject]; if (!p) return '';
    if (lastWord === 'दे' || lastWord === 'ले') return `${p} ${stem.slice(0, -1)}ो`;
    if (consonantEnd) return `${p} ${stem}ो`;
    if (aaEnd) return `${p} ${stem}ओ`;
    return '';
  }
  return '';
}

export function verbForms(entry: { root: string; hindi: string }): WordForm[] {
  const root = clean(entry.root), hi = clean(entry.hindi);
  if (!root) return [];
  const out = new Map<string, WordForm>();
  const add = (form: string, grammar: string, features: Record<string, string>, note: string) => {
    const f = std(form);
    const gloss = hindiVerbGloss(hi, features.tense, features.subject);
    if (f && f !== root && !out.has(f)) out.set(f, { form: f, root, rootHindi: hi, pos: 'verb', grammar, hindiHint: gloss || `${hi} — ${grammar}`, features, note, verified: false });
  };
  for (const [tense, tenseHi] of TENSES) {
    const t = (SANTALI_TENSES as any)[tense];
    if (!t) continue;
    let stem = root;
    // the tense suffix may itself start with a vowel (एत्, एत्कान): join it piece by piece
    for (const piece of String(t.dev_suffix || '').split(/(?=कान)/)) stem = joinMorph(stem, piece);
    const indicative = t.has_indicative ? joinMorph(stem, 'आ') : stem;
    for (const [subj, subjHi] of SUBJECTS) {
      const suffix = (SANTALI_SUBJECT_SUFFIXES as any)[subj] ?? '';
      add(joinMorph(indicative, suffix), `${tenseHi}, कर्ता: ${subjHi}`, { tense, subject: subj }, 'काल और कर्ता प्रत्यय सही हैं या नहीं');
    }
  }
  for (const [subj, suffix, subjHi] of IMPERATIVE) {
    add(joinMorph(root, suffix), `आज्ञा, कर्ता: ${subjHi}`, { tense: 'imperative', subject: subj }, 'आज्ञा रूप सही है या नहीं');
  }
  for (const [tense, suffix, tenseHi] of REFLEXIVE) {
    const indicative = joinMorph(joinMorph(root, suffix), 'आ');
    for (const [subj, subjHi] of SUBJECTS) {
      const s = (SANTALI_SUBJECT_SUFFIXES as any)[subj] ?? '';
      add(joinMorph(indicative, s), `${tenseHi}, कर्ता: ${subjHi}`, { tense, subject: subj }, 'स्वयं/कर्मवाच्य रूप सही है या नहीं');
    }
  }
  const middle = joinMorph(root, 'ओक्');
  for (const [subj, suffix, subjHi] of IMPERATIVE) {
    add(joinMorph(middle, suffix), `स्वयं/कर्मवाच्य आज्ञा, कर्ता: ${subjHi}`, { tense: 'reflexive_imperative', subject: subj }, 'स्वयं/कर्मवाच्य आज्ञा रूप सही है या नहीं');
  }
  return [...out.values()];
}
