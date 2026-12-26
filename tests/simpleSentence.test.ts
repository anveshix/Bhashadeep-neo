import { describe, expect, test } from 'bun:test';
import { translateSimpleSentence } from '../src/lib/simpleSentence';
import { cleanAnswer, withWordForms } from '../src/lib/wordForms';

// A tiny word list standing in for the app's lists (spellings as the lists keep them)
const HI: Record<string, string> = {
  'जाना': 'चालाः', 'आना': 'हिजुः', 'खाना': 'दाका', 'पीना': 'ञूँ', 'खेलना': 'एनेच्', 'पढ़ना': 'पाढ़हाव',
  'स्कूल': 'इतुल ओड़ाः', 'घर': 'ओड़ाः', 'पानी': 'दाः', 'कल': 'गापा', 'बच्चे': 'गिदरा को', 'किताब': 'पुथी',
  'किया': 'केवड़ा', 'जिला': 'जिल्ला', 'कार्यालय': 'ऑफिस / ओड़ाक्', 'सकना': 'दाड़ेयाक्'
};
const SA: Record<string, string> = {
  'चालाक्': 'जाना', 'जोम': 'खाना (क्रिया)', 'एनेच्': 'खेलना', 'हिजुक्': 'आना', 'दाका': 'खाना', 'ओड़ाक्': 'घर',
  'गिदरा को': 'बच्चे', 'पुथी': 'किताब', 'पाढ़हाव': 'पढ़ना', 'दाक्': 'पानी / जल'
};
const hi = (w: string) => HI[w];
const sa = (w: string) => SA[w];

describe('Hindi → Santali, short everyday sentences (U13)', () => {
  test('the subject comes back on the verb, and तो becomes दो', () => {
    expect(translateSimpleSentence('मैं तो स्कूल जा रहा हूँ।', 'hi_to_sa', hi)).toBe('इञ् दो इतुल ओड़ाक् चालाक् कानाञ्।');
  });
  test('a transitive verb takes एत् in the continuous, an intransitive one does not', () => {
    expect(translateSimpleSentence('वह खाना खा रहा है।', 'hi_to_sa', hi)).toBe('उनी दाका जोमेत् कानाए।');
    expect(translateSimpleSentence('बच्चे खेल रहे हैं।', 'hi_to_sa', hi)).toBe('गिदरा को एनेच् कानाको।');
  });
  test('कहाँ with a verb of motion is ओकाते, and a question-opening क्या is dropped', () => {
    expect(translateSimpleSentence('तुम कहाँ जा रहे हो?', 'hi_to_sa', hi)).toBe('आम ओकाते चालाक् कानाम?');
    expect(translateSimpleSentence('क्या तुम स्कूल जा रहे हो?', 'hi_to_sa', hi)).toBe('आम इतुल ओड़ाक् चालाक् कानाम?');
  });
  test('habitual and future forms', () => {
    expect(translateSimpleSentence('मैं पानी पीता हूँ।', 'hi_to_sa', hi)).toMatch(/^इञ् दाक् ञूँ.*ञ।$/u);
    expect(translateSimpleSentence('मैं कल घर जाऊँगा।', 'hi_to_sa', hi)).toMatch(/^इञ् गापा ओड़ाक् चालाग.*ञ।$/u);
  });
  test('two sentences are built one by one', () => {
    expect(translateSimpleSentence('मैं घर जा रहा हूँ। तुम कहाँ जा रहे हो?', 'hi_to_sa', hi))
      .toBe('इञ् ओड़ाक् चालाक् कानाञ्। आम ओकाते चालाक् कानाम?');
  });
  test('anything outside the simple shape is left to the engines', () => {
    expect(translateSimpleSentence('किया जाता है', 'hi_to_sa', hi)).toBe(''); // passive
    expect(translateSimpleSentence('मैं घर जा सकता हूँ।', 'hi_to_sa', hi)).toBe(''); // helper verb
    expect(translateSimpleSentence('मैं घर नहीं जा रहा हूँ।', 'hi_to_sa', hi)).toBe(''); // negation
    expect(translateSimpleSentence('मैं बाज़ार जा रहा हूँ।', 'hi_to_sa', hi)).toBe(''); // unknown word
    expect(translateSimpleSentence('बच्चों, घर जा रहे हो?', 'hi_to_sa', hi)).toBe(''); // comma
    expect(translateSimpleSentence('I am going home', 'hi_to_sa', hi)).toBe('');
    expect(translateSimpleSentence('<b>घर</b> जा रहा है', 'hi_to_sa', hi)).toBe('');
    expect(translateSimpleSentence('तो मैं घर जा रहा हूँ', 'hi_to_sa', hi)).toBe('');
    expect(translateSimpleSentence('मैं तुम घर जा रहा हूँ', 'hi_to_sa', hi)).toBe('');
    expect(translateSimpleSentence('घर', 'hi_to_sa', hi)).toBe('');
    expect(translateSimpleSentence('', 'hi_to_sa', hi)).toBe('');
    expect(translateSimpleSentence(`मैं ${'घर '.repeat(12)}जा रहा हूँ`, 'hi_to_sa', hi)).toBe('');
  });
});

describe('Santali → Hindi, short everyday sentences (U13)', () => {
  test('दो is तो, the loanword इस्कुल is स्कूल, and काना marks "going on now"', () => {
    expect(translateSimpleSentence('इञ दो इस्कुल चालाक् काना।', 'sa_to_hi', sa)).toBe('मैं तो स्कूल जा रहा हूँ।');
    expect(translateSimpleSentence('आम ओकाते चालाक् कानाम?', 'sa_to_hi', sa)).toBe('तुम कहाँ जा रहे हो?');
  });
  test('the subject is said once, not twice', () => {
    expect(translateSimpleSentence('उनी दाका जोमेत् कानाए।', 'sa_to_hi', sa)).toBe('वह खाना खा रहा है।');
    expect(translateSimpleSentence('उनी दाका जोमेदाए।', 'sa_to_hi', sa)).toBe('वह खाना खाता है।');
  });
  test('a noun with its plural को is looked up as a pair', () => {
    expect(translateSimpleSentence('गिदरा को एनेच् कानाको।', 'sa_to_hi', sa)).toBe('बच्चे खेल रहे हैं।');
  });
  test('word list notes and alternatives are not printed', () => {
    expect(translateSimpleSentence('इञ दाक् ञूँ', 'sa_to_hi', sa)).toBe(''); // ञूँ is not in this list
    expect(translateSimpleSentence('इञ पुथी पाढ़हावेत् कानाञ।', 'sa_to_hi', sa)).toBe('मैं किताब पढ़ रहा हूँ।');
  });
  test('anything outside the simple shape is left to the engines', () => {
    expect(translateSimpleSentence('इञ बाङ चालाक् काना', 'sa_to_hi', sa)).toBe(''); // negation
    expect(translateSimpleSentence('इञ बाजार चालाक् काना', 'sa_to_hi', sa)).toBe(''); // unknown word
    expect(translateSimpleSentence('इञ को चालाक् काना', 'sa_to_hi', sa)).toBe(''); // a lone plural marker
    expect(translateSimpleSentence('ओड़ाक्', 'sa_to_hi', sa)).toBe('');
    expect(translateSimpleSentence('इञ ओड़ाक् बानाम', 'sa_to_hi', sa)).toBe(''); // no verb it can read
    expect(translateSimpleSentence('इञ ओड़ाक् चालाक् काना', 'sa_to_hi', () => { throw new Error('list broke'); })).toBe('');
  });
});

describe('word list answers are cleaned (U13)', () => {
  test('only the first alternative, without notes in brackets', () => {
    expect(cleanAnswer('ऑफिस / ओड़ाक्')).toBe('ऑफिस');
    expect(cleanAnswer('खाना (क्रिया)')).toBe('खाना');
    expect(cleanAnswer('इतुल ओड़ाः')).toBe('इतुल ओड़ाः');
    expect(cleanAnswer(undefined)).toBe('');
    expect(withWordForms(hi, 'hi_to_sa')('कार्यालय')).toBe('ऑफिस');
  });
});
