import { describe, expect, test } from 'bun:test';
import { combine, decisionsToCsv, parseCsv, parseDecisionsCsv, setDecision, type Decision, type ReviewItem } from '../src/review/reviewStore';

const items = new Map<string, ReviewItem>([
  ['wf:1', { id: 'wf:1', kind: 'word_form', santali: 'दालाञ', hindi: 'मारना', note: '' }],
  ['wf:2', { id: 'wf:2', kind: 'word_form', santali: 'दालआञ', hindi: 'मारना', note: '' }],
  ['wf:3', { id: 'wf:3', kind: 'word_form', santali: 'ओड़ाक्रे', hindi: 'घर में', note: '' }],
  ['wf:4', { id: 'wf:4', kind: 'word_form', santali: 'सेताको', hindi: 'कुत्ते', note: '' }],
]);
const d = (id: string, verdict: Decision['verdict'], teacher: string, correction = '', at = '2026-12-26T10:00:00Z'): Decision => ({ id, verdict, teacher, correction, at });

describe('teacher review store (U7a)', () => {
  test('setDecision needs a teacher name and correction text for a fix', () => {
    expect(() => setDecision({}, d('wf:1', 'ok', ' '))).toThrow();
    expect(() => setDecision({}, d('wf:1', 'fix', 'Sunita'))).toThrow();
    const s = setDecision({}, d('wf:2', 'fix', 'Sunita', ' दालाञ '));
    expect(s['wf:2'].correction).toBe('दालाञ');
    expect(setDecision(s, d('wf:2', 'ok', 'Sunita', 'x'))['wf:2'].correction).toBe('');
  });
  test('CSV round trip keeps Devanagari, commas and quotes', () => {
    const csv = decisionsToCsv([d('wf:2', 'fix', 'सुनीता, "मुर्मू"', 'दालाञ')], items);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const back = parseDecisionsCsv(csv);
    expect(back).toEqual([d('wf:2', 'fix', 'सुनीता, "मुर्मू"', 'दालाञ')]);
  });
  test('parseCsv handles CRLF, empty lines and a last line without newline', () => {
    expect(parseCsv('a,b\r\n\r\n"x,y",z')).toEqual([['a', 'b'], ['x,y', 'z']]);
  });
  test('rejects a file that is not a decisions file', () => {
    expect(() => parseDecisionsCsv('form,root\nx,y')).toThrow();
  });
  test('drops rows with an unknown verdict or no teacher', () => {
    const csv = decisionsToCsv([d('wf:1', 'ok', 'A')], items) + '"wf:3",maybe,,"A",""\n"wf:4",ok,,"",""\n';
    expect(parseDecisionsCsv(csv).map(x => x.id)).toEqual(['wf:1']);
  });
  test('combine: approved, corrected, rejected, disputed', () => {
    const out = combine([
      d('wf:1', 'ok', 'A'), d('wf:1', 'ok', 'B'),
      d('wf:2', 'fix', 'A', 'दालाञ'), d('wf:2', 'fix', 'B', 'दालाञ'),
      d('wf:3', 'wrong', 'A'),
      d('wf:4', 'ok', 'A'), d('wf:4', 'wrong', 'B'),
    ], items);
    expect(out).toEqual([
      { id: 'wf:1', status: 'approved', santali: 'दालाञ', teachers: ['A', 'B'] },
      { id: 'wf:2', status: 'corrected', santali: 'दालाञ', teachers: ['A', 'B'] },
      { id: 'wf:3', status: 'rejected', santali: 'ओड़ाक्रे', teachers: ['A'] },
      { id: 'wf:4', status: 'disputed', santali: 'सेताको', teachers: ['A', 'B'] },
    ]);
  });
  test('combine: a teacher changing their mind counts once, latest wins', () => {
    const out = combine([d('wf:1', 'wrong', 'A', '', '2026-12-26T09:00:00Z'), d('wf:1', 'ok', 'A', '', '2026-12-26T11:00:00Z')], items);
    expect(out[0].status).toBe('approved');
  });
  test('combine: ok plus a fix is disputed, two different fixes are disputed', () => {
    expect(combine([d('wf:2', 'ok', 'A'), d('wf:2', 'fix', 'B', 'दालाञ')], items)[0].status).toBe('disputed');
    expect(combine([d('wf:2', 'fix', 'A', 'दालाञ'), d('wf:2', 'fix', 'B', 'दालेदाञ')], items)[0].status).toBe('disputed');
  });
});
