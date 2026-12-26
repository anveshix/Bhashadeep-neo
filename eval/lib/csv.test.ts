import { describe, expect, test } from 'bun:test';
import { parseCsv } from './csv';

describe('parseCsv', () => {
  test('reads header and quoted fields with commas and quotes', () => {
    const rows = parseCsv('\uFEFFid,text\n1,"a, b"\n2,"say ""hi"""\n');
    expect(rows).toEqual([{ id: '1', text: 'a, b' }, { id: '2', text: 'say "hi"' }]);
  });
  test('handles CRLF and a last line without newline', () => {
    expect(parseCsv('a,b\r\nx,y')).toEqual([{ a: 'x', b: 'y' }]);
  });
  test('drops rows with the wrong number of fields', () => {
    expect(parseCsv('a,b\n1\n2,3\n')).toEqual([{ a: '2', b: '3' }]);
  });
  test('keeps newlines inside quotes', () => {
    expect(parseCsv('a\n"x\ny"\n')).toEqual([{ a: 'x\ny' }]);
  });
  test('empty input gives no rows', () => {
    expect(parseCsv('')).toEqual([]);
  });
});
