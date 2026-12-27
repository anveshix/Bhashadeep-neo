/**
 * U11: word forms at translation time (शब्द-रूप पहचान और निर्माण).
 *
 * When a word is not in any word list, the engines used to leave it as it was. This module
 * looks through the ending to the dictionary word (root) and builds the matching form in the
 * other language from that root:
 *   Hindi → Santali: जाऊँगा → जाना → (Santali root) + future + 1st person; बैठिए → polite imperative
 *   Santali → Hindi: ओड़ाक्रे → ओड़ाक् + रे → घर में; जोमेत्कानाए → जोम + continuous → खा रहा है
 * Answers built this way come from rules, so the confidence level never calls them "high".
 * Nothing built here is saved as a checked pair.
 */
import { joinMorph } from './wordFormation';
import { SANTALI_SUBJECT_SUFFIXES, SANTALI_TENSES } from './morphology_engine';
import { foldSantaliSpelling, standardizeSantaliSpelling } from './santaliOrthography';

type Lookup = (word: string) => string | null | undefined;
export type Tense = 'future' | 'present_indefinite' | 'present_continuous' | 'recent_past' | 'imperative' | 'conjunctive' | 'infinitive';
export type FormAnalysis = { root: string; tense?: Tense; subject?: string; postposition?: string; rule: string };

const nfc = (s: string) => (s || '').normalize('NFC').trim();
/**
 * A word list answer as the app should show it: the first of "a / b" alternatives, without notes in
 * brackets ("खाना (क्रिया)" → खाना). The 5-user test found "ऑफिस / ओड़ाक्" printed whole in a sentence.
 */
export function cleanAnswer(s: string | null | undefined): string {
  const raw = nfc(String(s || ''));
  if (!raw) return '';
  const first = raw.split(/\s*[\/|;]\s*/u)[0] || raw;
  return first.replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim() || raw;
}

const single = (s: string | null | undefined) => {
  const v = nfc(String(s || '')).split('/')[0].replace(/\([^)]*\)/g, '').trim();
  return v && !/\s/.test(v) ? v : '';
};

// ---------------------------------------------------------------- Hindi side
// Irregular Hindi stems (the form → the infinitive). Written from Hindi grammar, not from any book.
const HI_IRREGULAR: Record<string, [string, Tense, string]> = {
  'किया': ['करना', 'recent_past', '3sg_anim'], 'की': ['करना', 'recent_past', '3sg_anim'], 'किए': ['करना', 'recent_past', '3pl'], 'किये': ['करना', 'recent_past', '3pl'],
  'गया': ['जाना', 'recent_past', '3sg_anim'], 'गई': ['जाना', 'recent_past', '3sg_anim'], 'गयी': ['जाना', 'recent_past', '3sg_anim'], 'गए': ['जाना', 'recent_past', '3pl'], 'गये': ['जाना', 'recent_past', '3pl'],
  'दिया': ['देना', 'recent_past', '3sg_anim'], 'दी': ['देना', 'recent_past', '3sg_anim'], 'दिए': ['देना', 'recent_past', '3pl'],
  'लिया': ['लेना', 'recent_past', '3sg_anim'], 'ली': ['लेना', 'recent_past', '3sg_anim'], 'लिए': ['लेना', 'recent_past', '3pl'],
  'हुआ': ['होना', 'recent_past', '3sg_anim'], 'हुई': ['होना', 'recent_past', '3sg_anim'], 'हुए': ['होना', 'recent_past', '3pl'],
  'पिया': ['पीना', 'recent_past', '3sg_anim'],
  'कीजिए': ['करना', 'imperative', '2pl'], 'कीजिये': ['करना', 'imperative', '2pl'], 'करिए': ['करना', 'imperative', '2pl'],
  'दीजिए': ['देना', 'imperative', '2pl'], 'दीजिये': ['देना', 'imperative', '2pl'], 'लीजिए': ['लेना', 'imperative', '2pl'], 'लीजिये': ['लेना', 'imperative', '2pl'],
  'पीजिए': ['पीना', 'imperative', '2pl'], 'दो': ['देना', 'imperative', '2sg'], 'लो': ['लेना', 'imperative', '2sg'],
  'दूँगा': ['देना', 'future', '1sg'], 'दूंगा': ['देना', 'future', '1sg'], 'देगा': ['देना', 'future', '3sg_anim'], 'देंगे': ['देना', 'future', '3pl'], 'दोगे': ['देना', 'future', '2sg'],
  'लूँगा': ['लेना', 'future', '1sg'], 'लूंगा': ['लेना', 'future', '1sg'], 'लेगा': ['लेना', 'future', '3sg_anim'], 'लेंगे': ['लेना', 'future', '3pl'], 'लोगे': ['लेना', 'future', '2sg']
};
// ending → tense, subject. Longest endings first.
const HI_ENDINGS: Array<[RegExp, Tense, string]> = [
  [/(?:ूँगा|ूंगा|ूँगी|ूंगी|ऊँगा|ऊंगा|ऊँगी|ऊंगी)$/u, 'future', '1sg'],
  [/(?:ेंगे|ेंगी|ेँगे|एँगे|एंगे|एँगी|एंगी)$/u, 'future', '3pl'],
  [/(?:ोगे|ोगी|ओगे|ओगी)$/u, 'future', '2sg'],
  [/(?:ेगा|ेगी|एगा|एगी)$/u, 'future', '3sg_anim'],
  [/(?:िएगा|िए|िये|इए|इये|इएगा)$/u, 'imperative', '2pl'],
  [/(?:कर|के)$/u, 'conjunctive', ''],
  [/(?:ने|नी)$/u, 'infinitive', ''],
  [/(?:ता|ती|ते)$/u, 'present_indefinite', '3sg_anim'],
  [/(?:या|यी|ये)$/u, 'recent_past', '3sg_anim'],
  [/(?:ो|ओ)$/u, 'imperative', '2sg'],
  [/(?:ा|ी|ई|े|ए)$/u, 'recent_past', '3sg_anim']
];
// Verbs that take the -एन past (the subject does not act on anything). From Santali grammar.
export const INTRANSITIVE_HI: ReadonlySet<string> = new Set(['आना', 'जाना', 'बैठना', 'सोना', 'उठना', 'चलना', 'दौड़ना', 'रुकना', 'रूकना', 'होना', 'बनना', 'गिरना', 'मरना', 'हँसना', 'रोना', 'नाचना', 'जागना', 'पहुँचना', 'लौटना', 'निकलना', 'डरना', 'थकना', 'भागना', 'बढ़ना', 'घूमना', 'टूटना', 'जलना', 'उड़ना', 'तैरना']);

/** Possible dictionary words behind a Hindi verb form, best first. */
export function hindiVerbCandidates(word: string): Array<{ infinitive: string; tense: Tense; subject: string }> {
  const w = nfc(word);
  if (w.length < 2) return [];
  const out: Array<{ infinitive: string; tense: Tense; subject: string }> = [];
  const irr = HI_IRREGULAR[w];
  if (irr) out.push({ infinitive: irr[0], tense: irr[1], subject: irr[2] });
  for (const [re, tense, subject] of HI_ENDINGS) {
    if (!re.test(w)) continue;
    const stem = w.replace(re, '');
    if (stem.length < 1) continue;
    const stems = new Set([stem]);
    if (/[ाेो]$/u.test(stem) === false && tense === 'imperative' && subject === '2pl') stems.add(stem.replace(/ि$/u, '')); // बैठि-ए
    for (const s of stems) out.push({ infinitive: `${s}ना`, tense, subject });
  }
  return out;
}

const SUBJECT_SFX = SANTALI_SUBJECT_SUFFIXES as Record<string, string>;
/** The Santali verb form for a root, tense and subject. */
export function santaliVerbForm(root: string, tense: Tense, subject: string, intransitive = false): string {
  const r = nfc(root);
  if (!r) return '';
  if (tense === 'infinitive') return r;
  if (tense === 'conjunctive') return `${r} काते`;
  if (tense === 'imperative') return joinMorph(r, subject === '2pl' ? 'पे' : subject === '2du' ? 'बेन' : 'मे');
  let stem = r;
  if (tense === 'recent_past') stem = joinMorph(r, intransitive || /ओक्$/u.test(r) ? 'एन' : 'केत्');
  else {
    const t = (SANTALI_TENSES as any)[tense];
    for (const piece of String(t?.dev_suffix || '').split(/(?=कान)/)) stem = joinMorph(stem, piece);
  }
  return joinMorph(joinMorph(stem, 'आ'), SUBJECT_SFX[subject] ?? 'ए');
}

// Hindi infinitives that are also nouns (खाना = food, गाना = song, सोना = gold): the word lists give
// the noun, so a verb form needs the verb root instead.
export const VERB_ROOT: Readonly<Record<string, string>> = { 'खाना': 'जोम', 'गाना': 'सेरेञ', 'सोना': 'जापिद' };

/** Hindi → Santali for one word that no word list has. '' when no root is found. */
export function hindiWordToSantali(word: string, lookup: Lookup): string {
  for (const c of hindiVerbCandidates(word)) {
    const root = VERB_ROOT[c.infinitive] || single(lookup(c.infinitive));
    if (!root || root === c.infinitive) continue;
    const form = santaliVerbForm(root, c.tense, c.subject, INTRANSITIVE_HI.has(c.infinitive));
    return standardizeSantaliSpelling(form) || form;
  }
  return '';
}

// ---------------------------------------------------------------- Santali side
// Endings on Santali nouns (case and number) with their Hindi. From Santali grammar.
const SA_CASE: Array<[string, string]> = [
  ['रेयाक्', 'का'], ['रेनाक्', 'का'], ['रेनिच्', 'का'], ['लागित्', 'के लिए'], ['सांव', 'के साथ'], ['ठेन', 'के पास'], ['खोन', 'से'],
  ['रे', 'में'], ['ते', 'से'], ['आक्', 'का'], ['कोवाक्', 'का'], ['को', ''], ['किन', '']
];
// Verb endings: subject markers, then the indicative आ, then the tense. Longest first.
const SA_SUBJECT = Object.entries(SUBJECT_SFX).filter(([, v]) => v).sort((a, b) => b[1].length - a[1].length);
const SA_TENSE: Array<[string, Tense]> = [['एत्कान', 'present_continuous'], ['एद्कान', 'present_continuous'], ['केत्', 'recent_past'], ['केद्', 'recent_past'], ['एन', 'recent_past'], ['एत्', 'present_indefinite'], ['एद्', 'present_indefinite'], ['लेत्', 'recent_past'], ['लेद्', 'recent_past']];

const dropTail = (w: string, tail: string) => {
  // a suffix can follow a checked stop written with halant, ः or a voiced letter (जोमेत् / जोमेद्): try each
  const base = w.slice(0, -tail.length).replace(/-+$/, '');
  return base.length >= 2 ? [base, `${base}्`, base.replace(/ग$/u, 'क्'), base.replace(/द$/u, 'त्'), base.replace(/ज$/u, 'च्'), base.replace(/ब$/u, 'प्')] : [];
};

/** Possible roots behind a Santali form, best first. */
export function santaliFormCandidates(word: string): FormAnalysis[] {
  const w = nfc(word).replace(/ः/g, 'क्').replace(/-/g, '');
  const out: FormAnalysis[] = [];
  if (w.length < 3) return out;
  // nouns: root + case/number
  for (const [sfx, hi] of SA_CASE) if (w.endsWith(sfx)) for (const b of dropTail(w, sfx)) out.push({ root: b, postposition: hi, rule: `case:${sfx}` });
  // verbs: (subject) (आ) tense
  const subjects: Array<[string, string]> = [['', '3sg_anim'], ...SA_SUBJECT.map(([k, v]) => [v, k] as [string, string])];
  for (const [subjSfx, subject] of subjects) {
    if (subjSfx && !w.endsWith(subjSfx)) continue;
    let rest = subjSfx ? w.slice(0, -subjSfx.length) : w;
    if (!rest.endsWith('आ') && !rest.endsWith('ा')) {
      if (!subjSfx) continue;
    } else rest = rest.slice(0, -1);
    for (const [tsfx, tense] of SA_TENSE) {
      const t = tsfx.replace(/्$/, '');
      if (rest.endsWith(tsfx) || rest.endsWith(t) || rest.endsWith(tsfx.replace(/^ए/, 'े')) || rest.endsWith(t.replace(/^ए/, 'े'))) {
        const cut = rest.endsWith(tsfx) ? tsfx : rest.endsWith(t) ? t : rest.endsWith(tsfx.replace(/^ए/, 'े')) ? tsfx.replace(/^ए/, 'े') : t.replace(/^ए/, 'े');
        for (const b of dropTail(rest, cut)) out.push({ root: b, tense, subject, rule: `verb:${tsfx}` });
      }
    }
    if (rest.length >= 2 && rest !== w) out.push({ root: rest, tense: 'future', subject, rule: 'verb:future' });
  }
  return out;
}

// Hindi forms from an infinitive. Masculine where Hindi marks gender.
const HI_IRR_PAST: Record<string, string> = { कर: 'किया', जा: 'गया', दे: 'दिया', ले: 'लिया', हो: 'हुआ', पी: 'पिया' };
const HI_PERSON: Record<string, { fut: string; aux: string; cont: string }> = {
  '1sg': { fut: 'ूँगा', aux: 'हूँ', cont: 'रहा हूँ' }, '2sg': { fut: 'ोगे', aux: 'हो', cont: 'रहे हो' }, '3sg_anim': { fut: 'ेगा', aux: 'है', cont: 'रहा है' },
  '1pl_excl': { fut: 'ेंगे', aux: 'हैं', cont: 'रहे हैं' }, '1pl_incl': { fut: 'ेंगे', aux: 'हैं', cont: 'रहे हैं' }, '2pl': { fut: 'ोगे', aux: 'हो', cont: 'रहे हो' },
  '3pl': { fut: 'ेंगे', aux: 'हैं', cont: 'रहे हैं' }, '1du_excl': { fut: 'ेंगे', aux: 'हैं', cont: 'रहे हैं' }, '1du_incl': { fut: 'ेंगे', aux: 'हैं', cont: 'रहे हैं' },
  '2du': { fut: 'ोगे', aux: 'हो', cont: 'रहे हो' }, '3du': { fut: 'ेंगे', aux: 'हैं', cont: 'रहे हैं' }
};
/** A Hindi verb form from its infinitive (खाना → खाएगा, खा रहा है, खाया). '' if the infinitive is not one. */
export function hindiVerbForm(infinitive: string, tense: Tense, subject = '3sg_anim'): string {
  const inf = nfc(infinitive);
  if (!/ना$/u.test(inf) || inf.length < 3 || /\s/.test(inf)) return '';
  const stem = inf.slice(0, -2);
  const vowelEnd = /[ािीुूेैोौआईऊएओ]$/u.test(stem);
  const p = HI_PERSON[subject] || HI_PERSON['3sg_anim'];
  switch (tense) {
    case 'future': {
      if (stem === 'दे' || stem === 'ले') {
        const c = stem[0];
        return p.fut === 'ूँगा' ? `${c}ूँगा` : p.fut === 'ोगे' ? `${c}ोगे` : p.fut === 'ेंगे' ? `${c}ेंगे` : `${c}ेगा`;
      }
      const fut = vowelEnd ? p.fut.replace(/^ू/, 'ऊ').replace(/^ो/, 'ओ').replace(/^े/, 'ए') : p.fut;
      return `${stem}${fut}`;
    }
    case 'present_indefinite': return `${stem}${p.aux === 'है' || p.aux === 'हूँ' ? 'ता' : 'ते'} ${p.aux}`;
    case 'present_continuous': return `${stem} ${p.cont}`;
    case 'recent_past': return HI_IRR_PAST[stem] || (vowelEnd ? `${stem}या` : `${stem}ा`);
    case 'imperative': return subject === '2pl' ? (vowelEnd ? `${stem}इए` : `${stem}िए`) : (vowelEnd ? `${stem}ओ` : `${stem}ो`);
    case 'conjunctive': return `${stem}कर`;
    default: return inf;
  }
}

// "to be" in Santali carries the subject: मेनाञ (I am), मेनाम (you are). Checked before any ending is cut,
// so मेनाम is not read as मेन (say) + future.
const SA_BE: Record<string, string> = {
  'मेनाक्': 'है', 'मेनाक्आ': 'है', 'मेनाकआ': 'है', 'मेनाञ': 'हूँ', 'मेनाम': 'हो', 'मेनाए': 'है', 'मेनाय': 'है', 'मेनाको': 'हैं', 'मेनाबोन': 'हैं', 'मेनाले': 'हैं', 'मेनापे': 'हो',
  'बानुक्': 'नहीं है', 'बानुक्आ': 'नहीं है', 'बानुञ': 'नहीं हूँ', 'बानुम': 'नहीं हो', 'बानुय': 'नहीं है', 'बानुको': 'नहीं हैं',
  'काना': 'है', 'कानाञ': 'हूँ', 'कानाम': 'हो', 'कानाए': 'है', 'कानाको': 'हैं', 'ताहेकाना': 'था'
};

/** Santali → Hindi for one word that no word list has. '' when no root is found. */
export function santaliWordToHindi(word: string, lookup: Lookup): string {
  const be = SA_BE[nfc(word).replace(/ः/g, 'क्').replace(/-/g, '')];
  if (be) return be;
  for (const c of santaliFormCandidates(word)) {
    const hit = single(lookup(c.root)) || single(lookup(`~f:${foldSantaliSpelling(c.root)}`));
    if (!hit || hit === c.root) continue;
    if (c.postposition !== undefined) return c.postposition ? `${hit} ${c.postposition}` : hit;
    if (c.tense) {
      const v = hindiVerbForm(hit, c.tense, c.subject);
      if (v) return v;
    }
  }
  return '';
}

/** A lookup that also understands word forms, for the rule engines. The base lookup always wins. */
export function withWordForms(base: Lookup, dir: 'hi_to_sa' | 'sa_to_hi'): (w: string) => string | undefined {
  const cache = new Map<string, string>();
  return (w: string) => {
    const hit = cleanAnswer(base(w));
    if (hit) return hit;
    if (cache.has(w)) return cache.get(w) || undefined;
    let built = '';
    try { built = dir === 'hi_to_sa' ? hindiWordToSantali(w, base) : santaliWordToHindi(w, base); } catch { built = ''; }
    if (cache.size > 5000) cache.clear();
    cache.set(w, built);
    return built || undefined;
  };
}
