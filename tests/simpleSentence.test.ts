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
  test('the subject marker moves to the word before the verb, and तो becomes दो', () => {
    expect(translateSimpleSentence('मैं तो स्कूल जा रहा हूँ।', 'hi_to_sa', hi)).toBe('इञ् दो इतुल ओड़ाक् इञ् चालाक् काना।');
  });
  test('a transitive verb takes एदा in the continuous, an intransitive one काना', () => {
    expect(translateSimpleSentence('वह खाना खा रहा है।', 'hi_to_sa', hi)).toBe('उनी दाकाय जोमेदा।');
    expect(translateSimpleSentence('वह खा रहा है।', 'hi_to_sa', hi)).toBe('उनी जोमेदाए।');
    expect(translateSimpleSentence('बच्चे खेल रहे हैं।', 'hi_to_sa', hi)).toBe('गिदरा को एनेच् कानाको।');
  });
  test('कहाँ with a verb of motion is ओका, and a yes/no क्या is चेत्, as in the book', () => {
    expect(translateSimpleSentence('तुम कहाँ जा रहे हो?', 'hi_to_sa', hi)).toBe('आम ओकाम चालाक् काना?');
    expect(translateSimpleSentence('कहाँ जा रहे हो?', 'hi_to_sa', hi)).toBe('ओकाम चालाक् काना?');
    expect(translateSimpleSentence('क्या तुम स्कूल जा रहे हो?', 'hi_to_sa', hi)).toBe('चेत् आम इतुल ओड़ाक् एम चालाक् काना?');
  });
  test('habitual and future forms', () => {
    expect(translateSimpleSentence('मैं पानी पीता हूँ।', 'hi_to_sa', hi)).toBe('इञ् दाक् इञ् ञूँआ।');
    expect(translateSimpleSentence('मैं कल घर जाऊँगा।', 'hi_to_sa', hi)).toBe('इञ् गापा ओड़ाक् इञ् चालागआ।');
  });
  test('two sentences are built one by one', () => {
    expect(translateSimpleSentence('मैं घर जा रहा हूँ। तुम कहाँ जा रहे हो?', 'hi_to_sa', hi))
      .toBe('इञ् ओड़ाक् इञ् चालाक् काना। आम ओकाम चालाक् काना?');
  });
  test('anything outside the simple shape is left to the engines', () => {
    expect(translateSimpleSentence('किया जाता है', 'hi_to_sa', hi)).toBe(''); // passive
    expect(translateSimpleSentence('चले जाना', 'hi_to_sa', hi)).toBe(''); // an infinitive phrase
    expect(translateSimpleSentence('पका हुआ', 'hi_to_sa', hi)).toBe(''); // a participle
    expect(translateSimpleSentence('मैं घर जा सकता हूँ।', 'hi_to_sa', hi)).toBe(''); // helper verb
    expect(translateSimpleSentence('मैं घर नहीं जा रहा हूँ।', 'hi_to_sa', hi)).toBe(''); // negation outside the future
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
    expect(translateSimpleSentence('इञ बाङ चालाक् काना', 'sa_to_hi', sa)).toBe(''); // negation with काना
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

describe('possessives, kin and negation, as the dictionary book writes them (U16)', () => {
  const hi2 = (w: string) => ({ ...HI, 'नाम': 'ञुतुम', 'माँ': 'आयो', 'किताब': 'पुथी', 'पढ़ना': 'पाढ़हाव' } as Record<string, string>)[w];
  const sa2 = (w: string) => ({ ...SA, 'आयो': 'माँ', 'पुथी': 'किताब', 'ओड़ाक्': 'घर' } as Record<string, string>)[w];
  test('मेरा, तुम्हारा, आपका and उसका before a thing', () => {
    expect(translateSimpleSentence('मैं अपनी किताब पढ़ रहा हूँ।', 'hi_to_sa', hi2)).toBe(''); // अपनी is not handled
    expect(translateSimpleSentence('तुम्हारा घर जा रहा हूँ', 'hi_to_sa', hi2)).toBe('आमाक् ओड़ाक् इञ् चालाक् काना');
    expect(translateSimpleSentence('आपका घर जा रहे हैं', 'hi_to_sa', hi2)).toBe('आमाक् ओड़ाक् को चालाक् काना');
  });
  test('with kin the plain pronoun is used', () => {
    expect(translateSimpleSentence('मेरी माँ घर जा रही है।', 'hi_to_sa', hi2)).toBe('इञ् आयो ओड़ाक् ए चालाक् काना।');
  });
  test('a future negation moves the subject to बा-', () => {
    expect(translateSimpleSentence('मैं नहीं जाऊँगा।', 'hi_to_sa', hi2)).toMatch(/^इञ् बाञ् चाला.*।$/u);
    expect(translateSimpleSentence('बाञ', 'sa_to_hi', sa2)).toBe('');
  });
  test('Santali → Hindi: possessive with the noun\'s gender, and negation', () => {
    expect(translateSimpleSentence('इञाक् पुथी पाढ़हावेत् कानाञ।', 'sa_to_hi', sa2)).toBe('मेरी किताब पढ़ रहा हूँ।');
    expect(translateSimpleSentence('आमाक् ओड़ाक् चालाक् कानाञ', 'sa_to_hi', sa2)).toBe('तुम्हारा घर जा रहा हूँ');
    expect(translateSimpleSentence('इञ बाञ चालाकआ।', 'sa_to_hi', sa2)).toBe('मैं नहीं जाऊँगा।');
    expect(translateSimpleSentence('इञ बाञ चालागआ।', 'sa_to_hi', sa2)).toBe('मैं नहीं जाऊँगा।');
  });
  test('a yes/no question keeps चेत्', () => {
    expect(translateSimpleSentence('क्या आप घर जा रहे हो?', 'hi_to_sa', hi2)).toBe('चेत् आम ओड़ाक् एम चालाक् काना?');
  });
});

describe('where the subject marker goes (U16)', () => {
  test('after a vowel, a consonant, a halant, and for plurals', async () => {
    const { attachClitic } = await import('../src/lib/simpleSentence');
    expect(attachClitic('ओका', '2sg')).toEqual(['ओकाम']);
    expect(attachClitic('दाका', '3sg_anim')).toEqual(['दाकाय']);
    expect(attachClitic('खोन', '2sg')).toEqual(['खोनेम']);
    expect(attachClitic('खोन', '1sg')).toEqual(['खोनिञ']);
    expect(attachClitic('खोन', '3sg_anim')).toEqual(['खोने']);
    expect(attachClitic('ओड़ाक्', '2sg')).toEqual(['ओड़ाक्', 'एम']);
    expect(attachClitic('ओड़ाक्', '3sg_anim')).toEqual(['ओड़ाक्', 'ए']);
    expect(attachClitic('ओड़ाक्', '3pl')).toEqual(['ओड़ाक्', 'को']);
    expect(attachClitic('ओड़ाक्', '3sg_inan')).toEqual(['ओड़ाक्']);
  });
});

describe('Santali written with the subject marker before the verb, as the book does (U16)', () => {
  const sa3 = (w: string) => ({ ...SA, 'खोन': 'से', 'इसिन': 'पकाना', 'आयो': 'माँ', 'चिका': 'करना', 'सेनोक्': 'जाना' } as Record<string, string>)[w];
  test('a marker joined to the word before the verb', () => {
    expect(translateSimpleSentence('ओकाम सेनोक् काना?', 'sa_to_hi', sa3)).toBe('कहाँ जा रहे हो?');
    expect(translateSimpleSentence('आयो ओड़ाक् रे दाकाय इसिनेदा।', 'sa_to_hi', sa3)).toBe('माँ घर में खाना पकाती है।');
    expect(translateSimpleSentence('आम ओड़ाक् खोनेम हिजुक् काना?', 'sa_to_hi', sa3)).toBe('तुम घर से आ रहे हो?');
  });
  test('a marker standing alone before the verb', () => {
    expect(translateSimpleSentence('चेत् आम ओड़ाक् एम सेनोक्-आ?', 'sa_to_hi', sa3)).toBe('क्या तुम घर जाओगे?');
    expect(translateSimpleSentence('आम चेत् एम चिकाया?', 'sa_to_hi', sa3)).toBe('तुम क्या करोगे?');
  });
  test('a bare verb with no subject anywhere is left to the engines', () => {
    expect(translateSimpleSentence('ओड़ाक् रे जोमा', 'sa_to_hi', sa3)).toBe('');
  });
});

describe('feminine Hindi verbs for a woman or girl as the subject (U16)', () => {
  test('रहा, ता, गा, गया', async () => {
    const { feminineHindiVerb } = await import('../src/lib/simpleSentence');
    expect(feminineHindiVerb('जा रहा है')).toBe('जा रही है');
    expect(feminineHindiVerb('खाता है')).toBe('खाती है');
    expect(feminineHindiVerb('जाएगा')).toBe('जाएगी');
    expect(feminineHindiVerb('गया')).toBe('गई');
    expect(feminineHindiVerb('खाया')).toBe('खायी');
  });
});

