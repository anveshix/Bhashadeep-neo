import { describe, expect, test } from 'bun:test';
import {
  hindiVerbCandidates, hindiVerbForm, hindiWordToSantali, santaliFormCandidates, santaliVerbForm, santaliWordToHindi, withWordForms
} from '../src/lib/wordForms';
import { foldSantaliSpelling } from '../src/lib/santaliOrthography';

// A tiny word list standing in for the app's lists
const HI: Record<string, string> = { 'जाना': 'सेनोक्', 'बैठना': 'दुड़ुप्', 'खाना': 'जोम', 'पीना': 'ञु', 'आना': 'हिजुक्', 'करना': 'कामी', 'लिखना': 'ओल' };
const SA: Record<string, string> = { 'ओड़ाक्': 'घर', 'जोम': 'खाना', 'ओल': 'लिखना', 'हिजुक्': 'आना', 'दाक्': 'पानी', 'आतो': 'गाँव' };
const hiLook = (w: string) => HI[w];
const saLook = (w: string) => SA[w] || SA[Object.keys(SA).find(k => `~f:${foldSantaliSpelling(k)}` === w) || ''];
const f = (s: string) => foldSantaliSpelling(s);

describe('Hindi forms → the dictionary word (U11)', () => {
  test('future, imperative, past and other endings give the infinitive', () => {
    expect(hindiVerbCandidates('जाऊँगा')[0]).toEqual({ infinitive: 'जाना', tense: 'future', subject: '1sg' });
    expect(hindiVerbCandidates('लिखेंगे')[0]).toMatchObject({ infinitive: 'लिखना', tense: 'future', subject: '3pl' });
    expect(hindiVerbCandidates('खाओगे')[0]).toMatchObject({ infinitive: 'खाना', subject: '2sg' });
    expect(hindiVerbCandidates('लिखेगा')[0]).toMatchObject({ infinitive: 'लिखना', subject: '3sg_anim' });
    expect(hindiVerbCandidates('बैठिए').map(c => c.infinitive)).toContain('बैठना');
    expect(hindiVerbCandidates('खाकर')[0]).toMatchObject({ infinitive: 'खाना', tense: 'conjunctive' });
    expect(hindiVerbCandidates('लिखने')[0]).toMatchObject({ infinitive: 'लिखना', tense: 'infinitive' });
    expect(hindiVerbCandidates('लिखता')[0]).toMatchObject({ tense: 'present_indefinite' });
    expect(hindiVerbCandidates('खाया')[0]).toMatchObject({ infinitive: 'खाना', tense: 'recent_past' });
    expect(hindiVerbCandidates('पियो')[0]).toMatchObject({ infinitive: 'पियना', tense: 'imperative' });
    expect(hindiVerbCandidates('लिखा').map(c => c.infinitive)).toContain('लिखना');
  });
  test('irregular forms', () => {
    expect(hindiVerbCandidates('किया')[0]).toMatchObject({ infinitive: 'करना', tense: 'recent_past' });
    expect(hindiVerbCandidates('गया')[0]).toMatchObject({ infinitive: 'जाना' });
    expect(hindiVerbCandidates('कीजिए')[0]).toMatchObject({ infinitive: 'करना', tense: 'imperative', subject: '2pl' });
    expect(hindiVerbCandidates('दूँगा')[0]).toMatchObject({ infinitive: 'देना', tense: 'future' });
  });
  test('too short or empty', () => {
    expect(hindiVerbCandidates('')).toEqual([]);
    expect(hindiVerbCandidates('क')).toEqual([]);
  });
});

describe('Santali verb forms from a root (U11)', () => {
  test('tense and subject markers', () => {
    expect(f(santaliVerbForm('सेनोक्', 'future', '1sg'))).toBe(f('सेनोक्आञ'));
    expect(santaliVerbForm('जोम', 'present_continuous', '3sg_anim')).toContain('कान');
    expect(santaliVerbForm('जोम', 'present_indefinite', '3sg_anim')).toBe('जोमेदाए');
    expect(santaliVerbForm('जोम', 'recent_past', '3sg_anim')).toBe('जोमकेदाए');
    expect(santaliVerbForm('हिजुक्', 'recent_past', '3sg_anim', true)).toContain('एन');
    expect(santaliVerbForm('दुड़ुप्', 'imperative', '2pl')).toMatch(/पे$/);
    expect(santaliVerbForm('जोम', 'imperative', '2sg')).toMatch(/मे$/);
    expect(santaliVerbForm('जोम', 'imperative', '2du')).toMatch(/बेन$/);
    expect(santaliVerbForm('जोम', 'conjunctive', '')).toBe('जोम काते');
    expect(santaliVerbForm('जोम', 'infinitive', '')).toBe('जोम');
    expect(santaliVerbForm('', 'future', '1sg')).toBe('');
  });
  test('Hindi word → Santali through the root', () => {
    expect(f(hindiWordToSantali('जाऊँगा', hiLook))).toBe(f('सेनोक्आञ'));
    expect(hindiWordToSantali('बैठिए', hiLook)).toMatch(/पे$/);
    expect(hindiWordToSantali('खाकर', hiLook)).toBe('जोम काते');
    expect(hindiWordToSantali('किया', hiLook)).toBe('कामीकेदाए');
    expect(hindiWordToSantali('गया', hiLook)).toContain('एन');
    expect(hindiWordToSantali('कंप्यूटर', hiLook)).toBe('');
    // खाना is also a noun (food): the verb root is used for its forms
    expect(hindiWordToSantali('खाकर', (w: string) => (w === 'खाना' ? 'दाका' : undefined))).toBe('जोम काते');
  });
});

describe('Santali forms → Hindi (U11)', () => {
  test('case endings', () => {
    expect(santaliWordToHindi('ओड़ाक्रे', saLook)).toBe('घर में');
    expect(santaliWordToHindi('आतोरे', saLook)).toBe('गाँव में');
    expect(santaliWordToHindi('आतो-खोन', saLook)).toBe('गाँव से');
    expect(santaliWordToHindi('ओड़ाक्को', saLook)).toBe('घर');
    expect(santaliFormCandidates('ओड़ाक्रेयाक्').some(c => c.postposition === 'का')).toBe(true);
  });
  test('verb endings', () => {
    expect(santaliWordToHindi('जोमेत्कानाए', saLook)).toBe('खा रहा है');
    expect(santaliWordToHindi('जोमेदाए', saLook)).toBe('खाता है');
    expect(santaliWordToHindi('ओलकेदाञ', saLook)).toBe('लिखा');
    expect(santaliWordToHindi('ओलाञ', saLook)).toBe('लिखूँगा');
    expect(santaliWordToHindi('हिजुकेनाए', saLook)).toBe('आया');
    expect(santaliWordToHindi('ab', saLook)).toBe('');
    expect(santaliWordToHindi('मेनाम', (w: string) => (w === 'मेन' ? 'कहना' : undefined))).toBe('हो');
    expect(santaliWordToHindi('बानुक्-आ', saLook)).toBe('नहीं है');
    expect(santaliFormCandidates('को')).toEqual([]);
  });
});

describe('Hindi verb forms from an infinitive (U11)', () => {
  test('tenses and people', () => {
    expect(hindiVerbForm('खाना', 'future', '3sg_anim')).toBe('खाएगा');
    expect(hindiVerbForm('लिखना', 'future', '1sg')).toBe('लिखूँगा');
    expect(hindiVerbForm('लिखना', 'future', '3pl')).toBe('लिखेंगे');
    expect(hindiVerbForm('देना', 'future', '1sg')).toBe('दूँगा');
    expect(hindiVerbForm('लेना', 'future', '3pl')).toBe('लेंगे');
    expect(hindiVerbForm('देना', 'future', '2sg')).toBe('दोगे');
    expect(hindiVerbForm('देना', 'future', '3sg_anim')).toBe('देगा');
    expect(hindiVerbForm('लिखना', 'present_indefinite', '3pl')).toBe('लिखते हैं');
    expect(hindiVerbForm('लिखना', 'present_continuous', '1sg')).toBe('लिख रहा हूँ');
    expect(hindiVerbForm('करना', 'recent_past')).toBe('किया');
    expect(hindiVerbForm('खाना', 'recent_past')).toBe('खाया');
    expect(hindiVerbForm('लिखना', 'imperative', '2pl')).toBe('लिखिए');
    expect(hindiVerbForm('खाना', 'imperative', '2pl')).toBe('खाइए');
    expect(hindiVerbForm('खाना', 'imperative', '2sg')).toBe('खाओ');
    expect(hindiVerbForm('आना', 'future', '3sg_anim')).toBe('आएगा');
    expect(hindiVerbForm('लिखना', 'conjunctive')).toBe('लिखकर');
    expect(hindiVerbForm('लिखना', 'infinitive')).toBe('लिखना');
    expect(hindiVerbForm('घर', 'future')).toBe('');
  });
});

describe('withWordForms (U11)', () => {
  test('the base lookup wins, forms fill the gaps, misses stay empty', () => {
    const hi = withWordForms(hiLook, 'hi_to_sa');
    expect(hi('जाना')).toBe('सेनोक्');
    expect(hi('जाऊँगा')).toBeTruthy();
    expect(hi('जाऊँगा')).toBe(hi('जाऊँगा')); // cached
    expect(hi('कंप्यूटर')).toBeUndefined();
    expect(hi('कंप्यूटर')).toBeUndefined();
    const sa = withWordForms(saLook, 'sa_to_hi');
    expect(sa('ओड़ाक्रे')).toBe('घर में');
    const boom = withWordForms(() => { throw new Error('x'); }, 'hi_to_sa');
    expect(() => boom('घर')).toThrow();
  });
});

import { enforceHolisticSantaliToHindiGrammar } from '../src/lib/santaliReverseEngine';
describe('Santali sentences are no longer handed back untranslated (U11)', () => {
  test('a clause the phrase step left alone still goes word by word', () => {
    const out = enforceHolisticSantaliToHindiGrammar('आम दो ओड़ाक्रे मेनाम काना?', (w: string) => ({ 'ओड़ाक्': 'घर', 'आम': 'तुम' } as Record<string, string>)[w]);
    expect(out).not.toContain('ओड़ाक्रे');
  });
});
