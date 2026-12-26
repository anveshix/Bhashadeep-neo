import { describe, expect, test } from 'bun:test';
import { buildTeacherIndex, lookupTeacherVerified, lookupTeacherVerifiedWord, teacherVerifiedCount, teacherVerifiedItems } from '../src/lib/teacherVerified';

const it = (o: any) => ({ id: o.santali, kind: 'word_form', teachers: ['A'], status: 'approved', ...o });
const idx = buildTeacherIndex([
  it({ santali: 'ओड़ाक्रे', hindi: 'घर में / पर' }),
  it({ santali: 'दालाञ', hindi: 'मैं मारूँगा' }),
  it({ santali: 'सेताको', hindi: 'कुत्ते', status: 'corrected' }),
  it({ santali: 'दालआञ', hindi: 'मैं मारूँगा (गलत)', status: 'rejected' }),
  it({ santali: 'होड़', hindi: 'आदमी', teachers: [] }),
  it({ santali: 'बिर', hindi: '' }),
  it({ santali: 'अंजोमपे', hindi: 'सुनना — आज्ञा, कर्ता: तुम लोग' }),
]);

describe('teacher-verified answers (U7b)', () => {
  test('hi to sa uses exact Hindi, ignoring end punctuation and spacing', () => {
    expect(idx.lookup('मैं  मारूँगा।', 'hi_to_sa')?.text).toBe('दालाञ');
    expect(idx.lookup('कुत्ते', 'hi_to_sa')?.text).toBe('सेताको');
  });
  test('a Hindi hint with two meanings is not used as a key', () => {
    expect(idx.lookup('घर में', 'hi_to_sa')).toBeNull();
    expect(idx.lookup('घर में / पर', 'hi_to_sa')).toBeNull();
  });
  test('sa to hi matches across spelling conventions and gives the first meaning', () => {
    expect(idx.lookup('ओड़ाकरे', 'sa_to_hi')?.text).toBe('घर में');
    expect(idx.lookup('ओड़ाक्रे', 'sa_to_hi')?.item.teachers).toEqual(['A']);
  });
  test('rejected, unattributed and Hindi-less items are never served', () => {
    expect(idx.lookup('दालआञ', 'sa_to_hi')).toBeNull();
    expect(idx.lookup('होड़', 'sa_to_hi')).toBeNull();
    expect(idx.lookup('बिर', 'sa_to_hi')).toBeNull();
    expect(idx.lookup('', 'sa_to_hi')).toBeNull();
    expect(idx.lookup('अंजोमपे', 'sa_to_hi')).toBeNull();   // a grammar label is not a translation
    expect(idx.size).toBe(5);
  });
  test('word lookups for the rule engines: single words only', () => {
    expect(idx.lookupWord('ओड़ाकरे', 'sa_to_hi')).toBe('घर में');
    expect(idx.lookupWord('कुत्ते', 'hi_to_sa')).toBe('सेताको');
    expect(idx.lookupWord('मैं', 'hi_to_sa')).toBeUndefined();   // 'मैं मारूँगा' is a phrase
    expect(idx.lookupWord('दालाञ', 'sa_to_hi')).toBe('मैं मारूँगा');
  });
  test('the shipped file loads (empty until teachers send decisions)', () => {
    expect(teacherVerifiedCount).toBeGreaterThanOrEqual(0);
    expect(lookupTeacherVerified('कोई भी वाक्य', 'hi_to_sa')).toBeNull();
    expect(lookupTeacherVerifiedWord('कोई', 'hi_to_sa')).toBeUndefined();
    expect(Array.isArray(teacherVerifiedItems())).toBe(true);
  });
});
