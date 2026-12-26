import { describe, expect, test } from 'bun:test';
import { assessPair, isServablePair, tierCounts } from '../src/lib/corpusQuality';

describe('assessPair', () => {
  test('a real Santali sentence is clean', () => {
    expect(assessPair('सभी छात्र समय पर कक्षा में आएं', 'जोतो पाड़हावाक को ओक्तो रे क्लास रे हिजुक पे')).toEqual({ tier: 'clean', reasons: [] });
  });
  test('single words and short pairs are clean', () => {
    expect(assessPair('नमस्ते', 'जोहार').tier).toBe('clean');
  });
  test('empty side is rejected', () => {
    expect(assessPair('', 'जोहार')).toEqual({ tier: 'rejected', reasons: ['empty_side'] });
    expect(assessPair('घर', '  ').tier).toBe('rejected');
  });
  test('identical multi-word sides are rejected', () => {
    const r = assessPair('विद्यालय समिति का बजट', 'विद्यालय समिति का बजट।');
    expect(r.tier).toBe('rejected');
    expect(r.reasons).toContain('identical_sides');
  });
  test('identical single word is suspect (may be a loanword, but answers nothing)', () => {
    expect(assessPair('बजट', 'बजट')).toEqual({ tier: 'suspect', reasons: ['identical_sides'] });
  });
  test('mostly copied Hindi is suspect', () => {
    const r = assessPair('विद्यालय समिति में प्रधानमंत्री आवास का बजट आवंटन', 'विद्यालय समिति रे प्रधानमंत्री ओड़ाक् का बजट आवंटन');
    expect(r.tier).toBe('suspect');
    expect(r.reasons).toContain('hindi_copied');
  });
  test('numbers alone do not count as copied', () => {
    expect(assessPair('कक्षा 10 के 45 छात्र', 'क्लास 10 रेयाक् 45 पाड़हावाक').tier).toBe('clean');
  });
  test('Latin letters in the Devanagari field are suspect', () => {
    const r = assessPair('विशेष कक्षा चल रही है', "Accountancy ar Business Studies klas chalak'-kana");
    expect(r.reasons).toContain('latin_in_santali');
    expect(r.tier).toBe('suspect');
  });
  test('numbered templates are suspect', () => {
    expect(assessPair('क्रमांक 867: ठेकेदार आए', 'संख्या 867: ठिकादार हिजुक काना').reasons).toContain('numbered_template');
    expect(assessPair('मकान निर्माण का 45वाँ उपकरण', 'ओड़ाक् बेनाव रेनाक् 45 सामान').reasons).toContain('numbered_template');
    expect(assessPair('वेरिएंट 3 - घर', 'ओड़ाक्').reasons).toContain('numbered_template');
  });
  test('malformed Devanagari (doubled vowel signs) is suspect', () => {
    expect(assessPair('राग', 'रााग्').reasons).toContain('malformed_text');
    expect(assessPair('राग', 'रााग्').tier).toBe('suspect');
    expect(assessPair('घर', 'ओड़ाक्').tier).toBe('clean');
  });
  test('bracketed qualifiers are not judged', () => {
    expect(assessPair('मुख्य डिजिटल बस पास', 'गाड़ी पास साकाम् (मुख्य)').tier).toBe('clean');
    expect(assessPair('(नोट)', '(नोट)').tier).toBe('rejected');
  });
  test('several reasons are all reported', () => {
    const r = assessPair('क्रमांक 1: अकाउंटेंसी की कक्षा', 'संख्या 1: Accountancy की कक्षा');
    expect(r.reasons).toEqual(expect.arrayContaining(['latin_in_santali', 'numbered_template', 'hindi_copied']));
  });
});

describe('isServablePair and tierCounts', () => {
  test('only clean pairs are served', () => {
    expect(isServablePair('नमस्ते', 'जोहार')).toBe(true);
    expect(isServablePair('बजट', 'बजट')).toBe(false);
    expect(isServablePair(undefined as any, null as any)).toBe(false);
  });
  test('counts tiers', () => {
    expect(tierCounts([['नमस्ते', 'जोहार'], ['बजट', 'बजट'], ['', 'x']])).toEqual({ clean: 1, suspect: 1, rejected: 1 });
  });
});
