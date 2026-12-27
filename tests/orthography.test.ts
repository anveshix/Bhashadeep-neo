import { describe, expect, test } from 'bun:test';
import { standardizeSantaliSpelling, foldSantaliSpelling } from '../src/lib/santaliOrthography';
import { applySameerSurgeonGate } from '../src/lib/domanSahuSameerUtrahiRules';

describe('standardizeSantaliSpelling (U4)', () => {
  test('applies the Sameer standard the app already uses for its own output', () => {
    expect(standardizeSantaliSpelling('जोतो पाड़हावाक को ओक्तो रे क्लास रे हिजुक पे')).toBe(applySameerSurgeonGate('जोतो पाड़हावाक को ओक्तो रे क्लास रे हिजुक पे'));
    expect(standardizeSantaliSpelling('तेहेञ')).toBe('तेहेञ्');
  });
  test('is stable: standardizing twice changes nothing', () => {
    for (const s of ['आयो-बाबा दुड़ुप गापा सेताक गेल बाजाव रे हुयुक् आ', 'बार गेल मोड़े', 'इञ दो चालाक-आ', 'मेनाःआ']) {
      const once = standardizeSantaliSpelling(s);
      expect(standardizeSantaliSpelling(once)).toBe(once);
    }
  });
  test('empty and non-string input are safe', () => {
    expect(standardizeSantaliSpelling('')).toBe('');
    expect(standardizeSantaliSpelling(undefined as any)).toBe('');
  });
  test('precomposed and decomposed nukta letters become one form', () => {
    expect(standardizeSantaliSpelling('होड़')).toBe(standardizeSantaliSpelling('होड\u093c'));
  });
  test('English letters are left alone', () => {
    expect(standardizeSantaliSpelling('PDF')).toBe('PDF');
  });
});

describe('foldSantaliSpelling (U4)', () => {
  const same = (a: string, b: string) => expect(foldSantaliSpelling(a)).toBe(foldSantaliSpelling(b));
  test('folds writing conventions for checked stops', () => {
    same('चेदः', 'चेद्'); same('चेत्', 'चेद'); same('हिजुक् पे', 'हिजुग पे'); same('हिजुःपे', 'हिजुक्पे');
    same('दुड़ुप्', 'दुड़ुब'); same('गितिच्', 'गितिज'); same('हुयुगः्आ', 'हुयुगआ');
  });
  test('folds nasal marks, nukta and vowel length', () => {
    same('ताहेँ', 'ताहें'); same('सा़रिगे', 'सारिगे'); same('तुरूय', 'तुरुय'); same('ओड़ाक्', 'ओडाक');
  });
  test('keeps different words different', () => {
    expect(foldSantaliSpelling('आम')).not.toBe(foldSantaliSpelling('आबो'));
    expect(foldSantaliSpelling('काना')).not.toBe(foldSantaliSpelling('केना'));
  });
  test('strips punctuation and extra spaces', () => {
    expect(foldSantaliSpelling('  सा़रिगे ? ')).toBe('सारिगे');
    expect(foldSantaliSpelling('')).toBe('');
  });
});

describe('U11: aspirates written with halant + ह', () => {
  test('क्ह, ट्ह, प्ह fold to ख, ठ, फ', () => {
    expect(foldSantaliSpelling('मेनक्हान')).toBe(foldSantaliSpelling('मेनखान'));
    expect(foldSantaliSpelling('ट्हेन')).toBe(foldSantaliSpelling('ठेन'));
    expect(foldSantaliSpelling('प्हिलिम')).toBe(foldSantaliSpelling('फिलिम'));
    expect(foldSantaliSpelling('क्होन')).toBe(foldSantaliSpelling('खोन'));
    expect(foldSantaliSpelling('कहानी')).not.toBe(foldSantaliSpelling('खानी'));
  });
});
