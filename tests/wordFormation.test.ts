import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { hindiVerbGloss, joinMorph, nounForms, verbForms, type WordForm } from '../src/lib/wordFormation';
import { assessPair } from '../src/lib/corpusQuality';

const forms = (list: WordForm[]) => list.map(f => f.form);
const malformed = (s: string) => assessPair('x', s).reasons.includes('malformed_text');

describe('joinMorph (U5)', () => {
  test('a vowel suffix after a consonant joins as a matra, as the corpus writes it', () => {
    expect(joinMorph('दाल', 'आ')).toBe('दाला');
    expect(joinMorph('दाल', 'एत्')).toBe('दालेत्');
    expect(joinMorph('दाल', 'ओक्')).toBe('दालोक्');
    expect(joinMorph('जोम', 'इ')).toBe('जोमि');
  });
  test('a half consonant that is not a checked stop takes the vowel as a matra', () => {
    expect(joinMorph('चालावेन्', 'आ')).toBe('चालावेना');
  });
  test('a consonant suffix is simply added', () => {
    expect(joinMorph('ओड़ाक्', 'रे')).toBe('ओड़ाक्रे');
    expect(joinMorph('दाल', 'केत्')).toBe('दालकेत्');
  });
  test('after a vowel or matra the independent vowel stays', () => {
    expect(joinMorph('दारे', 'आ')).toBe('दारेआ');
    expect(joinMorph('सेता', 'आ')).toBe('सेताआ');
  });
  test('a checked stop before a vowel is voiced, as the Sameer gate writes it', () => {
    expect(joinMorph('दालकेत्', 'आ')).toBe('दालकेदा');   // t' -> d + matra
    expect(joinMorph('गितिच्', 'आ')).toBe('गितिजा');     // c' -> j + matra
    expect(joinMorph('दुड़ुप्', 'आ')).toBe('दुड़ुबा');     // p' -> b + matra
    expect(joinMorph('मेनाक्', 'आ')).toBe('मेनागआ');     // k' -> g + independent vowel (Sameer convention)
  });
  test('empty parts', () => {
    expect(joinMorph('', 'रे')).toBe('रे');
    expect(joinMorph('दाल', '')).toBe('दाल');
  });
});

describe('nounForms (U5)', () => {
  const list = nounForms({ root: 'ओड़ाक्', hindi: 'घर' });
  test('case forms use the app rule table and keep the root', () => {
    expect(forms(list)).toContain('ओड़ाक्रे');   // locative, as in the rule table example
    expect(forms(list)).toContain('ओड़ाक्खोन');  // ablative
    expect(forms(list)).toContain('ओड़ाक्ते');   // instrumental
  });
  test('number and number + case forms are produced and labelled', () => {
    expect(forms(list)).toContain('ओड़ाक्को');
    expect(forms(list)).toContain('ओड़ाक्किन');
    expect(forms(list)).toContain('ओड़ाक्कोरे');
    const pl = list.find(f => f.form === 'ओड़ाक्को')!;
    expect(pl.grammar).toContain('बहुवचन');
    expect(pl.note).toContain('सजीव');
  });
  test('each form carries root, part of speech and a Hindi hint, and is unverified', () => {
    const loc = list.find(f => f.form === 'ओड़ाक्रे')!;
    expect(loc).toMatchObject({ root: 'ओड़ाक्', rootHindi: 'घर', pos: 'noun', verified: false });
    expect(loc.hindiHint).toBe('घर में / पर');
  });
  test('genitive inanimate uses the spelling the corpus uses, not the table', () => {
    expect(forms(list)).toContain('ओड़ाक्रेनाक्');
    expect(forms(list)).toContain('ओड़ाक्रेयाक्');
    expect(forms(list)).not.toContain('ओड़ाक्रेआक्');
  });
  test('no duplicates and nothing malformed', () => {
    expect(new Set(forms(list)).size).toBe(list.length);
    expect(list.some(f => malformed(f.form))).toBe(false);
  });
  test('empty root gives nothing', () => {
    expect(nounForms({ root: '  ', hindi: 'x' })).toEqual([]);
  });
});

describe('verbForms (U5)', () => {
  const list = verbForms({ root: 'दाल', hindi: 'मारना' });
  test('present indefinite is voiced too', () => {
    expect(forms(list)).toContain('दालेदाञ');
  });
  test('future and present continuous join as matras', () => {
    expect(forms(list)).toContain('दालाञ');        // future, 1st person singular
    expect(forms(list)).toContain('दालेत्कानाञ');   // present continuous, 1st person singular
  });
  test('past tenses follow the Sameer voicing sandhi', () => {
    expect(forms(list)).toContain('दालकेदाञ');
    expect(forms(list)).toContain('दाललेदाए');
  });
  test('the imperative has only second-person forms', () => {
    const imp = list.filter(f => f.features.tense === 'imperative').map(f => f.form).sort();
    expect(imp).toEqual(['दालपे', 'दालबेन', 'दालमे'].sort());
    expect(forms(list)).not.toContain('दालमेञ');
  });
  test('middle/reflexive forms follow the corpus spelling', () => {
    const l = verbForms({ root: 'चालाव', hindi: 'चलाना' });
    expect(forms(l)).toContain('चालावोक्पे');   // attested in the corpus
    expect(forms(l)).toContain('चालावोगआञ');   // Sameer k' voicing
    expect(forms(l)).toContain('चालावेनाञ');
  });
  test('labels name the tense and the subject in Hindi', () => {
    const f = list.find(x => x.form === 'दालकेदाञ')!;
    expect(f.grammar).toContain('बीता');
    expect(f.grammar).toContain('मैं');
    expect(f.hindiHint).toContain('मारना');
    expect(f.verified).toBe(false);
  });
  test('no duplicates, nothing malformed, no independent vowel after a consonant', () => {
    expect(new Set(forms(list)).size).toBe(list.length);
    expect(list.some(f => malformed(f.form))).toBe(false);
    expect(list.some(f => /[\u0915-\u0939][अआइईउऊएओ]/.test(f.form.replace(/गआ|जआ|बआ/g, '')))).toBe(false);
  });
});

describe('purity guard (U5)', () => {
  test('the engine imports no lookup, cache or network code', () => {
    const src = readFileSync(new URL('../src/lib/wordFormation.ts', import.meta.url), 'utf-8');
    const imports = [...src.matchAll(/from '([^']+)'/g)].map(m => m[1]).sort();
    expect(imports).toEqual(['../data/santali_grammar_rules.json', './morphology_engine', './santaliOrthography'].sort());
    expect(src).not.toMatch(/fetch\(|localStorage|indexedDB|addPair|registerBidirectional/);
  });
});

describe('hindiVerbGloss (U5c)', () => {
  test('future, continuous and imperative for a consonant stem', () => {
    expect(hindiVerbGloss('मारना', 'future', '1sg')).toBe('मैं मारूँगा');
    expect(hindiVerbGloss('मारना', 'future', '3pl')).toBe('वे मारेंगे');
    expect(hindiVerbGloss('मारना', 'present_continuous', '2sg')).toBe('तुम मार रहे हो');
    expect(hindiVerbGloss('सुनना', 'imperative', '2pl')).toBe('तुम लोग सुनो');
  });
  test('stems ending in ा, and देना / लेना', () => {
    expect(hindiVerbGloss('खाना', 'future', '1sg')).toBe('मैं खाऊँगा');
    expect(hindiVerbGloss('खाना', 'imperative', '2sg')).toBe('तुम खाओ');
    expect(hindiVerbGloss('देना', 'future', '1sg')).toBe('मैं दूँगा');
    expect(hindiVerbGloss('लेना', 'imperative', '2du')).toBe('तुम दोनों लो');
    expect(hindiVerbGloss('काम करना', 'future', '3sg_anim')).toBe('वह काम करेगा');
  });
  test('irregular or unsafe cases give no gloss', () => {
    expect(hindiVerbGloss('पीना', 'future', '1sg')).toBe('');
    expect(hindiVerbGloss('पीना', 'imperative', '2sg')).toBe('');
    expect(hindiVerbGloss('मारना', 'recent_past', '1sg')).toBe('');
    expect(hindiVerbGloss('मारना', 'future', 'xx')).toBe('');
    expect(hindiVerbGloss('मारना', 'imperative', 'xx')).toBe('');
    expect(hindiVerbGloss('मारना', 'present_continuous', 'xx')).toBe('');
    expect(hindiVerbGloss('घर', 'future', '1sg')).toBe('');
    expect(hindiVerbGloss('लेना', 'future', '3pl')).toBe('वे लेंगे');
  });
  test('verb forms carry the gloss when there is one, the label otherwise', () => {
    const l = verbForms({ root: 'दाल', hindi: 'मारना' });
    expect(l.find(f => f.features.tense === 'future' && f.features.subject === '1sg')?.hindiHint).toBe('मैं मारूँगा');
    expect(l.find(f => f.features.tense === 'recent_past')?.hindiHint).toContain('—');
  });
});
