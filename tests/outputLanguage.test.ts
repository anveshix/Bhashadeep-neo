import { describe, expect, test } from 'bun:test';
import { outputIsSantaliText } from '../src/lib/outputLanguage';

describe('which language the answer on screen is in (U13)', () => {
  test('a Hindi answer from Auto Detect is not labelled Santali', () => {
    expect(outputIsSantaliText('Hindi', 'मैं तो स्कूल जा रहा हूँ।')).toBe(false);
  });
  test('Santali targets and Ol Chiki text are Santali', () => {
    expect(outputIsSantaliText('Santali (Devanagari)', 'इञ दो')).toBe(true);
    expect(outputIsSantaliText('Santali (ᱚᱞ ᱪᱤᱠᱤ / ओल चिकी)', '')).toBe(true);
    expect(outputIsSantaliText('', 'ᱟᱢ ᱪᱮᱫ')).toBe(true);
    expect(outputIsSantaliText('', '')).toBe(false);
  });
});
