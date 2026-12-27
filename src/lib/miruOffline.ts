/**
 * U15: Miru (मि़रु) answers without a server (बिना सर्वर के जवाब).
 *
 * The live app runs on GitHub Pages with no server, so Miru's chat endpoint always failed there and
 * every question got "क्षमा करें, उत्तर तैयार करने में समस्या आई।". This module lets Miru understand the
 * common asks itself and answer from the app's own language assets: the translator (same pipeline as
 * the translate tab), the dictionary book, and the word lists.
 *
 *   greet / thanks / who / help          → a short bilingual answer
 *   "X का संथाली क्या है", "translate X"  → the translator, Hindi → Santali
 *   "X का हिंदी क्या है"                  → the translator, Santali → Hindi
 *   "X का मतलब / अर्थ"                    → a word lookup in both directions
 *   "X का वाक्य में प्रयोग"               → phrases and sentences from the book that use X
 *   a bare Santali sentence               → translated into Hindi
 * Anything else goes to the server as before; when the server cannot answer, Miru says what it can
 * do offline instead of only apologising. Nothing here sends or saves anything.
 */

export type MiruIntent =
  | { kind: 'greet' | 'thanks' | 'who' | 'help' }
  | { kind: 'translate'; text: string; to: 'santali' | 'hindi' | 'auto' }
  | { kind: 'meaning'; text: string }
  | { kind: 'example'; text: string }
  | { kind: 'unknown' };

export type MiruTools = {
  /** The app's translator. Returns '' when it has nothing. */
  translate: (text: string, to: 'santali' | 'hindi' | 'auto') => Promise<{ text: string; to: 'santali' | 'hindi'; fromBook?: boolean }>;
  /** One word in either direction, from the word lists and the book. */
  wordMeaning: (word: string) => { santali?: string; hindi?: string };
  /** Book phrases and sentences that use a word. */
  examples: (word: string) => Array<{ hindi: string; santali: string }>;
};

export type MiruReply = { text: string; followUps: string[]; intent: MiruIntent['kind'] };

const clean = (s: string) => (s || '').normalize('NFC').replace(/\s+/g, ' ').trim();
const unquote = (s: string) => clean(s).replace(/^["'“”‘’«»\s]+|["'“”‘’«»\s]+$/gu, '').replace(/[?।.!]+$/u, '').trim();
// Letters Hindi does not use but Santali Devanagari does (ञ as a word end, the checked stops written with ्)
const SANTALI_MARK = /(?:(?<!्)ञ|[कतचप]्(?=\s|$|[।?!,])|(?:^|\s)(?:काना\S*|मेना\S*|आले|उनी|ओना|नोवा)(?=\s|$|[।?!,])|[\u1C50-\u1C7F])/u;

const GREET = /^(?:जोहार|सेवा\s*जोहार|नमस्ते|नमस्कार|प्रणाम|राम\s*राम|हे+लो|हैलो|हाय|hello|hi|hey|namaste|johar)[\s!।.,]*$/iu;
const THANKS = /^(?:धन्यवाद|शुक्रिया|थैंक\s*यू|thanks?|thank\s*you|सारहाव)(?=$|[\s!।.,])/iu;
const WHO = /(?:तुम|आप)\s+कौन\s+(?:हो|हैं)|(?:तुम्हारा|आपका)\s+नाम\s+क्या|who\s+are\s+you|your\s+name/iu;
const HELP = /^(?:मदद|सहायता|help)(?=$|[\s!।.,?])|क्या[\s-]+क्या\s+कर\s+सकते|(?:तुम|आप)\s+क्या\s+कर\s+सकते|what\s+can\s+you\s+do/iu;

const TO_SANTALI = /(?:संथाली|संताली|santali|santhali)/iu;
const TO_HINDI = /(?:हिंदी|हिन्दी|hindi)/iu;

/** What the person is asking Miru for. */
export function detectMiruIntent(message: string): MiruIntent {
  const m = clean(message);
  if (!m) return { kind: 'unknown' };
  if (GREET.test(m)) return { kind: 'greet' };
  if (THANKS.test(m)) return { kind: 'thanks' };
  if (WHO.test(m)) return { kind: 'who' };
  if (HELP.test(m)) return { kind: 'help' };

  let r: RegExpMatchArray | null;
  // "X का वाक्य में प्रयोग", "X से वाक्य बनाओ"
  if ((r = m.match(/^(.+?)\s+(?:का|से|को)\s+(?:एक\s+)?वाक्य(?:\s+में\s+प्रयोग)?(?:\s+(?:बताओ|बताएं|बताइए|दिखाओ|दिखाएं|बनाओ|बनाएं))?\s*[?।.!]*$/u)))
    return { kind: 'example', text: unquote(r[1]) };
  // "X का मतलब / अर्थ (क्या है)", "meaning of X"
  if ((r = m.match(/^(.+?)\s+(?:का|के)\s+(?:मतलब|अर्थ|माने)(?:\s+क्या\s+(?:है|होता\s+है))?\s*[?।.!]*$/u)) || (r = m.match(/^meaning\s+of\s+(.+?)\s*\??$/iu)))
    return { kind: 'meaning', text: unquote(r[1]) };
  // "X का संथाली/हिंदी (अनुवाद) (क्या है / बताओ)", "X को संथाली में (कैसे) (बोलते/कहते) (हैं)"
  if ((r = m.match(/^(.+?)\s+(?:का|को|के)\s+(संथाली|संताली|हिंदी|हिन्दी)(?:\s+में)?(?:\s+(?:अनुवाद|शब्द|मतलब))?(?:\s+(?:क्या\s+(?:है|होगा|होता\s+है)|कैसे\s+(?:बोलते|कहते|लिखते)\s+हैं|बताओ|बताएं|बताइए|करो|करें|लिखो|बोलो|कहो))?\s*[?।.!]*$/u)))
    return { kind: 'translate', text: unquote(r[1]), to: TO_HINDI.test(r[2]) ? 'hindi' : 'santali' };
  // "संथाली में अनुवाद करो: X", "translate X (to santali)"
  if ((r = m.match(/^(संथाली|संताली|हिंदी|हिन्दी)\s+में\s+(?:अनुवाद\s+)?(?:करो|करें|करिए|बताओ|बोलो|लिखो)?\s*[:：-]?\s*(.+)$/u)))
    return { kind: 'translate', text: unquote(r[2]), to: TO_HINDI.test(r[1]) ? 'hindi' : 'santali' };
  if ((r = m.match(/^(?:अनुवाद\s+(?:करो|करें|करिए)|translate)\s*[:：-]?\s*(.+?)(?:\s+(?:to|into|in)\s+(santali|santhali|hindi))?\s*$/iu)))
    return { kind: 'translate', text: unquote(r[1]), to: r[2] ? (TO_HINDI.test(r[2]) ? 'hindi' : 'santali') : 'auto' };
  // a sentence written in Santali with no request around it: say it in Hindi
  if (SANTALI_MARK.test(m) && !/[A-Za-z]/.test(m) && m.length <= 300) return { kind: 'translate', text: unquote(m), to: 'hindi' };
  return { kind: 'unknown' };
}

const WHAT_I_DO = [
  '- किसी वाक्य का संथाली या हिंदी अनुवाद, जैसे "पानी का संथाली क्या है?"',
  '- किसी शब्द का मतलब, जैसे "दाक् का मतलब"',
  '- शब्दकोश से वाक्य में प्रयोग, जैसे "घर का वाक्य में प्रयोग"'
].join('\n');

const SUGGEST = ['नमस्ते का संथाली क्या है?', 'पानी का मतलब', 'घर का वाक्य में प्रयोग'];

/** Miru's answer for the asks it can handle offline, or null when the server should answer. */
export async function miruOfflineReply(message: string, tools: MiruTools): Promise<MiruReply | null> {
  const intent = detectMiruIntent(message);
  switch (intent.kind) {
    case 'greet':
      return { intent: intent.kind, text: 'जोहार! मैं मि़रु हूँ, भाषा दीप का साथी।\n\nआप हिंदी या संथाली में लिखिए, मैं अनुवाद करूँगा, शब्द का मतलब बताऊँगा और वाक्य में प्रयोग दिखाऊँगा।', followUps: SUGGEST };
    case 'thanks':
      return { intent: intent.kind, text: 'जोहार! आपका स्वागत है। कुछ और पूछना हो तो लिखिए।', followUps: SUGGEST };
    case 'who':
      return { intent: intent.kind, text: `मैं मि़रु हूँ, भाषा दीप ऐप का संथाली–हिंदी साथी। इंटरनेट न हो तब भी मैं यह कर सकता हूँ:\n\n${WHAT_I_DO}`, followUps: SUGGEST };
    case 'help':
      return { intent: intent.kind, text: `मैं ये काम कर सकता हूँ:\n\n${WHAT_I_DO}`, followUps: SUGGEST };
    case 'translate': {
      if (!intent.text) return null;
      const res: { text: string; to: 'santali' | 'hindi'; fromBook?: boolean } = await tools.translate(intent.text, intent.to).catch(() => ({ text: '', to: 'santali' as const }));
      if (!res.text || clean(res.text) === clean(intent.text)) return null;
      const label = res.to === 'santali' ? 'संथाली में' : 'हिंदी में';
      const note = res.fromBook ? '📖 शब्दकोश से' : 'भाषा दीप अनुवादक से, जाँच कर लें';
      return {
        intent: intent.kind,
        text: `"${intent.text}" ${label}:\n\n**${res.text}**\n\n${note}`,
        followUps: [res.to === 'santali' ? `${firstWord(intent.text)} का वाक्य में प्रयोग` : `${firstWord(res.text)} का वाक्य में प्रयोग`, 'एक और वाक्य का अनुवाद करें', 'अनुवाद टैब खोलो']
      };
    }
    case 'meaning': {
      const w = intent.text;
      if (!w || /\s/.test(w)) {
        if (!w) return null;
        return miruOfflineReply(`${w} का संथाली क्या है`, tools); // a phrase: translate it instead
      }
      const m = tools.wordMeaning(w);
      const lines = [m.santali ? `संथाली में: **${m.santali}**` : '', m.hindi ? `हिंदी में: **${m.hindi}**` : ''].filter(Boolean);
      if (!lines.length) return { intent: intent.kind, text: `"${w}" अभी मेरे शब्दकोश में नहीं मिला। आप अनुवाद टैब में पूरा वाक्य लिखकर देख सकते हैं, या 👎 से सही शब्द जोड़ सकते हैं।`, followUps: ['अनुवाद टैब खोलो', ...SUGGEST.slice(0, 2)] };
      return { intent: intent.kind, text: `"${w}" का मतलब:\n\n${lines.join('\n')}`, followUps: [`${w} का वाक्य में प्रयोग`, 'डिक्शनरी टैब खोलो'] };
    }
    case 'example': {
      const w = intent.text;
      if (!w) return null;
      const ex = tools.examples(w).slice(0, 3);
      if (!ex.length) {
        const m = tools.wordMeaning(w);
        const meaning = m.santali || m.hindi;
        return { intent: intent.kind, text: `शब्दकोश में "${w}" वाला कोई वाक्य नहीं मिला।${meaning ? ` इसका मतलब **${meaning}** है।` : ''}`, followUps: [`${w} का मतलब`, 'अनुवाद टैब खोलो'] };
      }
      return {
        intent: intent.kind,
        text: `"${w}" का प्रयोग (शब्दकोश से):\n\n${ex.map((e, i) => `${i + 1}. ${e.hindi} = **${e.santali}**`).join('\n')}`,
        followUps: [`${w} का मतलब`, 'एक और शब्द का प्रयोग दिखाएं']
      };
    }
    default:
      return null;
  }
}

const firstWord = (s: string) => clean(s).split(/\s+/)[0] || s;

/** When the server cannot answer: say plainly what Miru can still do. */
export function miruServerUnavailableReply(): MiruReply {
  return {
    intent: 'unknown',
    text: `इस सवाल के लिए मुझे इंटरनेट वाली सेवा चाहिए, जो अभी नहीं मिल रही। बिना इंटरनेट के मैं यह कर सकता हूँ:\n\n${WHAT_I_DO}`,
    followUps: SUGGEST
  };
}
