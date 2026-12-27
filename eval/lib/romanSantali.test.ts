import { describe, expect, test } from 'bun:test';
import { romanSantaliToDevanagari as r } from './romanSantali';

describe('romanSantaliToDevanagari', () => {
  test('checked stops with an apostrophe get a halant', () => {
    expect(r("chalak'-kana")).toBe('चालाक्-काना');
    expect(r("hoyok'-kana")).toBe('होयोक्-काना');
    expect(r("durup'")).toBe('दुरुप्');
  });
  test('vowels: independent at the start, matras after a consonant', () => {
    expect(r('ar')).toBe('आर');
    expect(r('em-ena')).toBe('एम-एना');
    expect(r('kate')).toBe('काते');
  });
  test('consonant clusters and digraphs', () => {
    expect(r('klas')).toBe('क्लास');
    expect(r('khet')).toBe('खेत');
    expect(r('bhenta')).toBe('भेन्ता');
  });
  test('unknown characters are dropped, case ignored', () => {
    expect(r('Te')).toBe('ते');
    expect(r('x')).toBe('');
  });
});
