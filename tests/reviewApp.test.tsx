import { describe, expect, test } from 'bun:test';
import { renderToString } from 'react-dom/server';
import { createElement } from 'react';

describe('review page (U7a)', () => {
  test('renders its first screen without the main app', async () => {
    (globalThis as any).localStorage = { getItem: () => null, setItem: () => {} };
    const { default: ReviewApp } = await import('../src/review/ReviewApp');
    const html = renderToString(createElement(ReviewApp));
    expect(html).toContain('शिक्षक जाँच');
    expect(html).toContain('आपका नाम');
    expect(html).toContain('disabled');   // download stays off until something is checked
  });
  test('the review entry imports nothing from the main app', async () => {
    const src = await Bun.file('src/review/ReviewApp.tsx').text() + await Bun.file('src/review/main.tsx').text();
    expect([...src.matchAll(/from '([^']+)'/g)].map(m => m[1]).sort()).toEqual(['./ReviewApp', './reviewStore', 'react', 'react', 'react-dom/client']);
  });
});
