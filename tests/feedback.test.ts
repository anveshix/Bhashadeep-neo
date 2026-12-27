import { describe, expect, test } from 'bun:test';
import { renderToString } from 'react-dom/server';
import { createElement } from 'react';
import {
  answerOf, feedbackToCsv, loadDeviceFeedback, lookupDeviceCorrection, parseFeedbackCsv, promoteFeedback, saveDeviceFeedback, validateFeedback, type FeedbackRecord
} from '../src/lib/feedbackStore';

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
const R = (o: Partial<FeedbackRecord>): FeedbackRecord => validateFeedback({ source: 'घर', output: 'ओडाक', direction: 'hi_to_sa', rating: 'down', correction: 'ओड़ाक्', name: 'A', role: 'student', at: '2026-12-26T10:00:00Z', ...o })!;

describe('feedback records (U12)', () => {
  test('valid records are cleaned, bad ones refused', () => {
    expect(R({ source: '  घर  ' }).source).toBe('घर');
    expect(validateFeedback(null)).toBeNull();
    expect(validateFeedback({ source: 'x', direction: 'up', rating: 'down' })).toBeNull();
    expect(validateFeedback({ source: 'x', direction: 'hi_to_sa', rating: 'meh' })).toBeNull();
    expect(validateFeedback({ source: 'घर', output: '', direction: 'hi_to_sa', rating: 'up' })).toBeNull();
    expect(validateFeedback({ source: 'घर', output: 'x', direction: 'hi_to_sa', rating: 'down', correction: 'घर' })).toBeNull();
    expect(validateFeedback({ source: 'क'.repeat(501), direction: 'hi_to_sa', rating: 'down' })).toBeNull();
    const r = validateFeedback({ source: 'घर', output: 'ओ', direction: 'sa_to_hi', rating: 'up', role: 'teacher', at: 'nonsense' })!;
    expect(r.role).toBe('teacher');
    expect(Date.parse(r.at)).toBeGreaterThan(0);
    expect(validateFeedback({ source: 'घर', output: 'ओ', direction: 'hi_to_sa', rating: 'up', role: 'boss' })!.role).toBe('other');
  });
  test('the answer a record vouches for', () => {
    expect(answerOf(R({}))).toBe('ओड़ाक्');
    expect(answerOf(R({ rating: 'up', correction: '' }))).toBe('ओडाक');
    expect(answerOf(R({ correction: '' }))).toBe('');
  });
});

describe('sharing rule (U12)', () => {
  test('one person is not enough; two people agreeing is', () => {
    expect(promoteFeedback([R({ name: 'A' })])).toEqual([]);
    const two = promoteFeedback([R({ name: 'A' }), R({ name: 'B', at: '2026-12-26T11:00:00Z' })]);
    expect(two).toHaveLength(1);
    expect(two[0]).toMatchObject({ santali: 'ओड़ाक्', hindi: 'घर', status: 'corrected', kind: 'user_feedback' });
    expect(two[0].teachers.sort()).toEqual(['a', 'b']);
    // the same person twice is still one person
    expect(promoteFeedback([R({ name: 'A' }), R({ name: 'a' })])).toEqual([]);
    // a 👍 on the same answer counts as agreeing
    expect(promoteFeedback([R({ name: 'A' }), R({ name: 'B', rating: 'up', output: 'ओड़ाक्', correction: '' })])).toHaveLength(1);
    // no name: the device counts as the person
    expect(promoteFeedback([R({ name: '', device: 'd1' }), R({ name: '', device: 'd2' })])).toHaveLength(1);
    expect(promoteFeedback([R({ name: '', device: '' }), R({ name: '', device: '' })])).toEqual([]);
  });
  test('a teacher in an imported file is enough, and the latest teacher wins', () => {
    expect(promoteFeedback([R({ role: 'teacher' })])).toEqual([]);
    const t = promoteFeedback([R({ role: 'teacher', correction: 'ओड़ाक' }), R({ role: 'teacher', name: 'T2', correction: 'ओड़ाक्', at: '2026-12-27T00:00:00Z' })], { trustTeacherRole: true });
    expect(t[0]).toMatchObject({ santali: 'ओड़ाक्', teachers: ['T2'] });
  });
  test('the most agreed answer wins; Santali→Hindi keeps the Santali as the source', () => {
    const rs = [R({ name: 'A' }), R({ name: 'B' }), R({ name: 'C', correction: 'ओराक' }), R({ name: 'D', correction: 'ओराक' }), R({ name: 'E', correction: 'ओराक' })];
    expect(promoteFeedback(rs)[0].santali).toBe('ओराक');
    const sa = promoteFeedback([R({ direction: 'sa_to_hi', source: 'ओड़ाक्', output: 'घड़ा', correction: 'घर', name: 'A' }), R({ direction: 'sa_to_hi', source: 'ओडाक', output: 'घड़ा', correction: 'घर', name: 'B' })]);
    expect(sa[0]).toMatchObject({ santali: 'ओड़ाक्', hindi: 'घर' });
    expect(promoteFeedback([null as any])).toEqual([]);
  });
});

describe('files and this device (U12)', () => {
  test('CSV round trip, with commas and quotes', () => {
    const rs = [R({ correction: 'ओड़ाक्, "घर"' }), R({ name: 'B' })];
    const back = parseFeedbackCsv(feedbackToCsv(rs));
    expect(back).toHaveLength(2);
    expect(back[0].correction).toBe('ओड़ाक्, "घर"');
    expect(parseFeedbackCsv('')).toEqual([]);
    expect(parseFeedbackCsv('\uFEFFsource,output,direction,rating,correction,name,role,at\r\nघर,ओ,hi_to_sa,down,ओड़ाक्,A,student,2026-12-26T10:00:00Z\r\nbad,row')).toHaveLength(1);
  });
  test('a correction works on the same device at once', () => {
    const store = mem();
    expect(lookupDeviceCorrection('घर', 'hi_to_sa', store)).toBeNull();
    saveDeviceFeedback(R({}), store);
    saveDeviceFeedback(R({ rating: 'up', correction: '', output: 'ओडाक' }), store);
    expect(lookupDeviceCorrection('घर।', 'hi_to_sa', store)).toBe('ओड़ाक्');
    expect(loadDeviceFeedback(store)).toHaveLength(2);
    expect(lookupDeviceCorrection('', 'hi_to_sa', store)).toBeNull();
    expect(loadDeviceFeedback(null)).toEqual([]);
    expect(loadDeviceFeedback({ getItem: () => '{bad', setItem: () => {} })).toEqual([]);
    expect(saveDeviceFeedback(R({}), { getItem: () => null, setItem: () => { throw new Error('full'); } })).toHaveLength(1);
  });
});

describe('shared corrections index (U12)', () => {
  test('own correction first, then shared ones', async () => {
    (globalThis as any).localStorage = mem();
    const m = await import('../src/lib/communityCorrections');
    expect(m.lookupCorrection('घर', 'hi_to_sa')).toBeNull();
    expect(m.setLiveCorrections(promoteFeedback([R({ name: 'A' }), R({ name: 'B' })]))).toBeGreaterThan(0);
    expect(m.lookupCorrection('घर', 'hi_to_sa')).toMatchObject({ text: 'ओड़ाक्', kind: 'community' });
    expect(m.lookupCommunityCorrection('ओड़ाक्', 'sa_to_hi')?.text).toBe('घर');
    expect(m.lookupCommunityWord('घर', 'hi_to_sa')).toBe('ओड़ाक्');
    expect(m.communityCorrectionCount()).toBeGreaterThan(0);
    saveDeviceFeedback(R({ correction: 'ओड़ाक' }));
    expect(m.lookupCorrection('घर', 'hi_to_sa')).toMatchObject({ text: 'ओड़ाक', kind: 'mine' });
    m.setLiveCorrections([]);
  });
});

describe('👍/👎 buttons (U12)', () => {
  test('render under a translation, and nothing without one', async () => {
    (globalThis as any).localStorage = mem();
    const { default: TranslationFeedback } = await import('../src/components/TranslationFeedback');
    const html = renderToString(createElement(TranslationFeedback, { source: 'घर', output: 'ओड़ाक्', direction: 'hi_to_sa' }));
    expect(html).toContain('सही है');
    expect(html).toContain('गलत है');
    expect(renderToString(createElement(TranslationFeedback, { source: '', output: 'x', direction: 'hi_to_sa' }))).toBe('');
  });
});

import { deviceId, myFeedbackCsv, myFeedbackFileName, rememberedName, rememberedRole, submitFeedback } from '../src/lib/feedbackClient';
describe('what the buttons do (U12)', () => {
  test('a 👎 with a correction is saved, remembered and sent', async () => {
    const store = mem(); const sent: any[] = [];
    const rec = submitFeedback({ source: 'घर', output: 'ओडाक', direction: 'hi_to_sa', rating: 'down', correction: 'ओड़ाक्', name: 'Sita', role: 'teacher' }, { store, send: async r => { sent.push(r); } });
    expect(rec?.device).toMatch(/^d/);
    expect(sent).toHaveLength(1);
    expect(rememberedName(store)).toBe('Sita');
    expect(rememberedRole(store)).toBe('teacher');
    expect(deviceId(store)).toBe(rec!.device!);
    expect(lookupDeviceCorrection('घर', 'hi_to_sa', store)).toBe('ओड़ाक्');
    expect(myFeedbackCsv(store)).toContain('ओड़ाक्');
    expect(myFeedbackFileName(new Date('2026-12-26T00:00:00Z'))).toBe('bhashadeep-sudhar-2026-12-26.csv');
  });
  test('a bad record is not saved; a failing server does not break it', () => {
    const store = mem();
    expect(submitFeedback({ source: '', output: '', direction: 'hi_to_sa', rating: 'down', correction: '', name: '', role: 'student' }, { store })).toBeNull();
    expect(submitFeedback({ source: 'घर', output: 'ओ', direction: 'hi_to_sa', rating: 'up', correction: '', name: '', role: 'other' }, { store, send: () => { throw new Error('offline'); } })).not.toBeNull();
    expect(submitFeedback({ source: 'घर', output: 'ओ', direction: 'hi_to_sa', rating: 'up', correction: '', name: '', role: 'other' }, { store, send: () => Promise.reject(new Error('503')) })).not.toBeNull();
    expect(rememberedRole(store)).toBe('other');
    expect(rememberedRole(mem())).toBe('student');
    expect(rememberedName(null)).toBe('');
    expect(deviceId({ getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } })).toMatch(/^d/);
  });
  test('the correction box', async () => {
    (globalThis as any).localStorage = mem();
    const { default: TranslationFeedback } = await import('../src/components/TranslationFeedback');
    const html = renderToString(createElement(TranslationFeedback, { source: 'घर', output: 'ओड़ाक्', direction: 'hi_to_sa', startOpen: true }));
    expect(html).toContain('सही अनुवाद लिखें');
    expect(html).toContain('शिक्षक');
    expect(html).toContain('मेरे सुधार डाउनलोड करें');
  });
});
