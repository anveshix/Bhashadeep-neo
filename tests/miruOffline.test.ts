import { describe, expect, test } from 'bun:test';
import { detectMiruIntent, miruOfflineReply, miruServerUnavailableReply, type MiruTools } from '../src/lib/miruOffline';
import { referenceExamples, setReferenceEntries } from '../src/lib/referenceBook';

const tools: MiruTools = {
  translate: async (text, to) => {
    const sa: Record<string, string> = { 'नमस्ते': 'जोहार', 'मैं घर जा रहा हूँ': 'इञ् ओड़ाक् चालाक् कानाञ्', 'पानी': 'दाक्' };
    const hi: Record<string, string> = { 'इञ दो इस्कुल चालाक् काना': 'मैं तो स्कूल जा रहा हूँ', 'दाक्': 'पानी' };
    if (to === 'hindi') return { text: hi[text] || '', to: 'hindi' };
    if (to === 'santali') return { text: sa[text] || '', to: 'santali', fromBook: text === 'पानी' };
    return sa[text] ? { text: sa[text], to: 'santali' } : { text: hi[text] || '', to: 'hindi' };
  },
  wordMeaning: w => ({ 'पानी': { santali: 'दाक्' }, 'दाक्': { hindi: 'पानी' } } as Record<string, { santali?: string; hindi?: string }>)[w] || {},
  examples: w => (w === 'घर' ? [{ hindi: 'मेरा घर', santali: 'इञाक् ओड़ाक्' }] : [])
};

describe('what the person asks Miru (U15)', () => {
  test('greetings, thanks, who and help', () => {
    for (const g of ['जोहार', 'जोहार!', 'नमस्ते', 'Hello', 'सेवा जोहार']) expect(detectMiruIntent(g).kind).toBe('greet');
    expect(detectMiruIntent('धन्यवाद मि़रु').kind).toBe('thanks');
    expect(detectMiruIntent('तुम कौन हो?').kind).toBe('who');
    expect(detectMiruIntent('तुम क्या कर सकते हो?').kind).toBe('help');
  });
  test('translation asks in many shapes', () => {
    expect(detectMiruIntent('नमस्ते का संथाली अनुवाद क्या है?')).toEqual({ kind: 'translate', text: 'नमस्ते', to: 'santali' });
    expect(detectMiruIntent('"मैं घर जा रहा हूँ" को संथाली में कैसे कहते हैं?')).toEqual({ kind: 'translate', text: 'मैं घर जा रहा हूँ', to: 'santali' });
    expect(detectMiruIntent('दाक् का हिंदी क्या है')).toEqual({ kind: 'translate', text: 'दाक्', to: 'hindi' });
    expect(detectMiruIntent('संथाली में अनुवाद करो: मैं घर जा रहा हूँ')).toEqual({ kind: 'translate', text: 'मैं घर जा रहा हूँ', to: 'santali' });
    expect(detectMiruIntent('translate पानी to santali')).toEqual({ kind: 'translate', text: 'पानी', to: 'santali' });
    expect(detectMiruIntent('अनुवाद करो पानी')).toEqual({ kind: 'translate', text: 'पानी', to: 'auto' });
    expect(detectMiruIntent('इञ दो इस्कुल चालाक् काना।')).toEqual({ kind: 'translate', text: 'इञ दो इस्कुल चालाक् काना', to: 'hindi' });
  });
  test('meaning and example asks', () => {
    expect(detectMiruIntent('पानी का मतलब क्या है?')).toEqual({ kind: 'meaning', text: 'पानी' });
    expect(detectMiruIntent('meaning of दाक्')).toEqual({ kind: 'meaning', text: 'दाक्' });
    expect(detectMiruIntent('घर का वाक्य में प्रयोग बताओ')).toEqual({ kind: 'example', text: 'घर' });
  });
  test('Hindi that only looks like Santali is not taken for Santali', () => {
    expect(detectMiruIntent('ज्ञान क्या होता है').kind).toBe('unknown');
    expect(detectMiruIntent('आम का पेड़ कहाँ है').kind).toBe('unknown');
    expect(detectMiruIntent('').kind).toBe('unknown');
  });
});

describe('what Miru answers offline (U15)', () => {
  test('greeting and help name what it can do', async () => {
    expect((await miruOfflineReply('जोहार', tools))!.text).toContain('मि़रु');
    expect((await miruOfflineReply('help', tools))!.text).toContain('अनुवाद');
    expect((await miruOfflineReply('शुक्रिया', tools))!.intent).toBe('thanks');
    expect((await miruOfflineReply('आपका नाम क्या है', tools))!.intent).toBe('who');
  });
  test('a translation comes from the translator, with where it came from', async () => {
    const r = await miruOfflineReply('पानी का संथाली क्या है?', tools);
    expect(r!.text).toContain('**दाक्**');
    expect(r!.text).toContain('शब्दकोश');
    const s = await miruOfflineReply('इञ दो इस्कुल चालाक् काना', tools);
    expect(s!.text).toContain('मैं तो स्कूल जा रहा हूँ');
    expect((await miruOfflineReply('अनुवाद करो नमस्ते', tools))!.text).toContain('जोहार');
  });
  test('when the translator has nothing, the server is asked instead', async () => {
    expect(await miruOfflineReply('बाज़ार का संथाली क्या है', tools)).toBeNull();
    expect(await miruOfflineReply('भारत की राजधानी क्या है?', tools)).toBeNull();
    const broken: MiruTools = { ...tools, translate: async () => { throw new Error('down'); } };
    expect(await miruOfflineReply('पानी का संथाली क्या है', broken)).toBeNull();
  });
  test('meanings and examples, found or not', async () => {
    expect((await miruOfflineReply('पानी का मतलब', tools))!.text).toContain('दाक्');
    expect((await miruOfflineReply('दाक् का मतलब', tools))!.text).toContain('पानी');
    expect((await miruOfflineReply('चाँद का मतलब', tools))!.text).toContain('नहीं मिला');
    expect((await miruOfflineReply('मैं घर जा रहा हूँ का मतलब', tools))!.intent).toBe('translate');
    expect((await miruOfflineReply('घर का वाक्य में प्रयोग', tools))!.text).toContain('इञाक् ओड़ाक्');
    expect((await miruOfflineReply('पानी का वाक्य में प्रयोग', tools))!.text).toContain('दाक्');
    expect((await miruOfflineReply('चाँद का वाक्य में प्रयोग', tools))!.text).toContain('नहीं मिला');
  });
  test('the server-unavailable answer says what still works', () => {
    expect(miruServerUnavailableReply().text).toContain('बिना इंटरनेट');
  });
});

describe('book examples (U15)', () => {
  test('whole words only, phrases and sentences only', () => {
    setReferenceEntries([
      { hindi: 'घर', santali: 'ओड़ाक्', kind: 'word', page: 1, book: 'b' },
      { hindi: 'मेरा घर', santali: 'इञाक् ओड़ाक्', kind: 'phrase', page: 2, book: 'b' },
      { hindi: 'घरेलू काम', santali: 'ओड़ाक् कामी', kind: 'phrase', page: 3, book: 'b' }
    ]);
    expect(referenceExamples('घर').map(e => e.hindi)).toEqual(['मेरा घर']);
    expect(referenceExamples('ओड़ाक्').length).toBe(2);
    expect(referenceExamples('दो शब्द')).toEqual([]);
    expect(referenceExamples('')).toEqual([]);
  });
});
