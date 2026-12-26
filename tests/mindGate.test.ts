import { describe, expect, test } from 'bun:test';
import { santaliMind } from '../src/lib/santaliReverseEngineeredMind';

describe('santaliMind.addPair quality gate (U2)', () => {
  const size = () => (santaliMind as any).pairs.length as number;
  test('a suspect pair is not learned', () => {
    const before = size();
    santaliMind.addPair('TEST_SUSPECT_1', 'विद्यालय समिति में प्रधानमंत्री आवास का बजट आवंटन', 'विद्यालय समिति रे प्रधानमंत्री ओड़ाक् का बजट आवंटन');
    santaliMind.addPair('TEST_SUSPECT_2', 'विशेष कक्षा चल रही है', "Accountancy ar Business Studies klas chalak'-kana");
    expect(size()).toBe(before);
  });
  test('a clean pair is still learned', () => {
    const before = size();
    santaliMind.addPair('TEST_CLEAN_1', 'हम सब नदी किनारे खेलते हैं', 'आबो जोतो गाडा धारे रे एनेच् काना');
    expect(size()).toBe(before + 1);
  });
});

describe('translation memory gate (U2)', () => {
  test('fastTM refuses a suspect pair and keeps a clean one', async () => {
    const { fastTM } = await import('../src/lib/translationPipeline');
    const tm: any = fastTM;
    tm.registerCorpusPair('विशेष कक्षा परीक्षण वाक्य', "Accountancy ar klas chalak'-kana", '', 0.9, true);
    tm.registerCorpusPair('हम सब नदी किनारे खेलते हैं परीक्षण', 'आबो जोतो गाडा धारे रे एनेच् काना', '', 0.9, true);
    const values = [...tm.hindiToSantali.values(), ...tm.santaliToHindi.values()].map((e: any) => JSON.stringify(e));
    expect(values.some(v => v.includes('Accountancy ar klas'))).toBe(false);
    expect(values.some(v => v.includes('आबो जोतो गाडा धारे रे एनेच् काना'))).toBe(true);
  });
});
