import { describe, expect, test } from 'bun:test';
import { buildReferenceIndex, fixBookSpelling, lookupReference, lookupReferenceWord, referenceSize, setReferenceEntries, type ReferenceEntry } from '../src/lib/referenceBook';

const E = (hindi: string, santali: string, kind: ReferenceEntry['kind'] = 'word'): ReferenceEntry => ({ hindi, santali, kind, page: 1, book: 'B' });
const idx = buildReferenceIndex([
  E('आटा', 'होलोड.'), E('अवश्य', 'जारूड़/लाकति'), E('तुम कहाँ जा रहे हो?', 'आम ओकाम सेनोक् काना?', 'sentence'),
  E('अनाज पिसना (ढेंकि से)', 'हुडूंग', 'phrase'), E('', 'x'),
]);

describe('reference book (U10)', () => {
  test('the book prints ङ as ड.', () => {
    expect(fixBookSpelling('होलोड.')).toBe('होलोङ');
    expect(fixBookSpelling('माराड. बोयहा')).toBe('माराङ बोयहा');
  });
  test('Hindi to Santali, exact, with alternatives split', () => {
    expect(idx.lookup('आटा', 'hi_to_sa')?.entry.santali).toBe('होलोङ');
    expect(idx.lookup('अवश्य', 'hi_to_sa')?.text).toBeTruthy();
  });
  test('Santali to Hindi across spelling conventions, and either alternative', () => {
    expect(idx.lookup('लाकति', 'sa_to_hi')?.text).toBe('अवश्य');
    expect(idx.lookup('आम ओकाम सेनोक काना', 'sa_to_hi')?.text).toBe('तुम कहाँ जा रहे हो');
  });
  test('brackets in Hindi are notes, not part of the key', () => {
    expect(idx.lookup('अनाज पिसना', 'hi_to_sa')?.text).toBeTruthy();
  });
  test('sentences are not used as single words', () => {
    expect(idx.lookupWord('तुम कहाँ जा रहे हो', 'hi_to_sa')).toBeUndefined();
    expect(idx.lookupWord('आटा', 'hi_to_sa')).toBeTruthy();
    expect(idx.lookup('', 'hi_to_sa')).toBeNull();
  });
  test('the active index starts empty and can be loaded', () => {
    setReferenceEntries([]);
    expect(lookupReference('आटा', 'hi_to_sa')).toBeNull();
    expect(setReferenceEntries([E('आटा', 'होलोड.')])).toBe(1);
    expect(lookupReferenceWord('आटा', 'hi_to_sa')).toBeTruthy();
    expect(referenceSize()).toBe(1);
    setReferenceEntries([]);
  });
});
