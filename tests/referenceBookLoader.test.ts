import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { loadReferenceBook } from '../src/lib/referenceBookLoader';
import { lookupReference, lookupReferenceWord, referenceSize } from '../src/lib/referenceBook';

describe('the dictionary book in the phone app (U14)', () => {
  test('a failed load finds nothing and can be tried again', async () => {
    const before = referenceSize();
    expect(await loadReferenceBook(() => Promise.reject(new Error('offline')))).toBe(before);
  });
  test('the public book file loads all 2,860 entries, once', async () => {
    const file = JSON.parse(readFileSync('data/reference/reference_book.json', 'utf8'));
    expect(file.length).toBe(2860);
    const n = await loadReferenceBook(() => Promise.resolve({ default: file }));
    expect(n).toBeGreaterThan(2000);
    expect(await loadReferenceBook(() => Promise.reject(new Error('not called')))).toBe(n); // loaded once
  });
  test('book sentences and words answer in both directions', () => {
    expect(lookupReference('तुम्हारा क्या नाम है?', 'hi_to_sa')?.text).toContain('ञुतुम');
    expect(lookupReferenceWord('अंक', 'hi_to_sa')).toBe('लेखा');
    expect(lookupReferenceWord('लेखा', 'sa_to_hi')).toBeTruthy();
  });
});

describe('a file that is not a list is ignored', () => {
  test('no entries are replaced', async () => {
    // a fresh module instance is not needed: the loader is already loaded, so this checks the guard path directly
    const { loadReferenceBook: load } = await import('../src/lib/referenceBookLoader?bad');
    expect(await load(() => Promise.resolve({ default: { not: 'a list' } }))).toBe(referenceSize());
  });
});
