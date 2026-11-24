/**
 * BHASHA DEEP:Neo — Dr. Doman Sahu 'Sameer' Santali Normalizer Engine (TypeScript Port)
 * =====================================================================================
 * Standard: Dr. Doman Sahu 'Sameer' Devanagari Orthography & Grammar Rules
 * Ported directly from the official Santali Python Normalizer Specification.
 * 
 * Capabilities:
 * 1. 2000+ Doman Sahu Sameer Corpus exact & phrase mapping.
 * 2. Intervocalic Voicing Sandhi (क्->ग, त्->द, च्->ज, प्->ब when followed by suffixes).
 * 3. Checked Consonants (k', c', t', p') & Spurious Visarga deletion/correction.
 * 4. Possessive Pronouns & Genitive Postpositions (-reyāk' / -reyaः).
 */

import domanCorpusData from '../data/doman_sahu_sameer_corpus.json';

const corpusMap: Record<string, string> = domanCorpusData as Record<string, string>;

/**
 * Pre-sort corpus phrases by length descending for longest-first matching
 */
const sortedPhrases = Object.keys(corpusMap)
  .filter(k => k.includes(' '))
  .sort((a, b) => b.length - a.length);

/**
 * Compiled Regex Rules matching Dr. Doman Sahu Sameer Python Specification
 */
const reSpuriousVisarga = /\b(गेया|गे|काना|कान|ताहेँकाना|ताहेकान|जा़ड़ी|जाड़ी|साफा|मेनाक|खेत|नाहेल|साकाम|दारे|बीर|गाडा)[:ः]+(?=[\s।,.\?!;]|$)/gu;
const reJuruk = /\b(जुऱ|जुरु)[:ः]+(?=[\s।,.\?!;]|$)/gu;

// Intervocalic Voicing Sandhi Rules
const reSandhiK = /\b(चाला|हेजु|हुयु|सियु|सेनो|ओडो)क्[-–—]?आ([ञमेहलेबोनको]*)\b/gu;
const reSandhiT = /\b(अका|चे|से|ओरो)त्[-–—]?आ([ञमेहलेबोनको]*)\b/gu;
const reSandhiC = /\b(गिति|रापु|हि)च्[-–—]?आ([ञमेहलेबोनको]*)\b/gu;
const reSandhiP = /\b(दुड़ु|तुपु|सा|हापा)प्[-–—]?आ([ञमेहलेबोनको]*)\b/gu;

// Possessive Pronoun Suffixes (: -> क्)
const rePossessivePronoun = /\b(इञा|आमा|उनिया|आबोवा|आलेया|आपेया|उनकुवा|आलिञा|आबेना|उनकिना)[:ः]+(?=[\s।,.\?!;]|$)/gu;

// Genitive Particle
const reGenitiveParticle = /([^\s]+)\s+(रेया[:ः]|रेयाक)(?=[\s।,.\?!;]|$)/gu;

export function applyDomanSahuSameerStandard(text: string): string {
  if (!text || typeof text !== 'string') return '';
  let cleaned = text.trim();
  if (!cleaned) return '';

  // 1. Exact corpus lookup for full text
  if (corpusMap[cleaned]) {
    return corpusMap[cleaned];
  }

  // 2. Multi-word phrase substitutions (longest first)
  for (const p of sortedPhrases) {
    if (cleaned.includes(p)) {
      cleaned = cleaned.replace(new RegExp(p.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&'), 'gu'), corpusMap[p]);
    }
  }

  // 3. Rule-based transformations (Python Normalizer parity)
  cleaned = cleaned.replace(reSpuriousVisarga, '$1');
  cleaned = cleaned.replace(reJuruk, 'जुऱुक्');
  cleaned = cleaned.replace(/\bसाफ\b/gu, 'साफा');

  // Intervocalic voicing sandhi
  cleaned = cleaned.replace(reSandhiK, '$1गा$2');
  cleaned = cleaned.replace(reSandhiT, '$1दा$2');
  cleaned = cleaned.replace(reSandhiC, '$1जा$2');
  cleaned = cleaned.replace(reSandhiP, '$1बा$2');

  // Possessive pronouns & genitive particles
  cleaned = cleaned.replace(rePossessivePronoun, '$1क्');
  cleaned = cleaned.replace(reGenitiveParticle, '$1 रेयाक्');

  // 4. Word-by-word fallback lookup for any remaining unmapped terms
  const tokens = cleaned.split(/(\s+|[.,;!?()।᱾])/g);
  const resolvedTokens = tokens.map(t => {
    const trimmedT = t.trim();
    if (!trimmedT) return t;
    if (corpusMap[trimmedT]) {
      return t.replace(trimmedT, corpusMap[trimmedT]);
    }
    // Handle trailing colon/visarga checks
    if (trimmedT.endsWith(':') || trimmedT.endsWith('ः')) {
      const stem = trimmedT.slice(0, -1);
      if (corpusMap[stem]) return corpusMap[stem];
      if (['रेया', 'ओड़ा', 'दा', 'मा', 'रा', 'चाला', 'सेनो', 'हुयु', 'सियु', 'ओडो'].includes(stem)) {
        return stem + 'क्';
      }
      if (['हे', 'उरि', 'गिति', 'रापु', 'गो'].includes(stem)) {
        return stem + 'च्';
      }
      if (['माचे', 'बाबो', 'अका', 'उरी', 'चापा', 'गे'].includes(stem)) {
        return stem + 'त्';
      }
      if (['दुड़ु', 'सा', 'तुपु', 'हापा', 'अबो'].includes(stem)) {
        return stem + 'प्';
      }
    }
    return t;
  });

  let result = resolvedTokens.join('');

  // 5. Final cleanup
  result = result
    .replace(/::/g, ':')
    .replace(/([क्चत्प्])[:ः]/gu, '$1\'')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([।,.\?!;])/gu, '$1')
    .trim();

  return result;
}

/**
 * System prompt injection directive for Doman Sahu Sameer Utrahi Standard
 */
export function getDomanSahuSameerPromptDirectives(): string {
  return `
[DR. DOMAN SAHU 'SAMEER' SANTALI ORTHOGRAPHY & GRAMMAR STANDARD]
- STRICT ORTHOGRAPHY: Enforce Dr. Doman Sahu 'Sameer's authoritative Devanagari orthography and grammar standard (Santhali Vyakaran & Pravesh) as used in Santhal Pargana (Dumka/Sahibganj baseline), superseding K.C. Tudu or regional variations.
- CHECKED CONSONANTS & INTERVOCALIC SANDHI: Never use random colons (\`:\`) or Sanskritized visargas for genitive/locative suffixes or checked terminal stops. Enforce exact checked terminal halants (\`क्\`, \`च्\`, \`त्\`, \`प्\`, \`ञ\`) such as \`रेयाक्\` (not \`रेया:\`), \`ओड़ाक्\` (not \`ओड़ा:\`), \`तेहेञ\` (not \`तेहेन\`), \`चालाक्\`, \`हिजुक\`, \`मेनाक्\`.
- INTERVOCALIC VOICING SANDHI: When checked consonants are followed by indicative suffixes (e.g. -आ), apply voicing sandhi (क्->ग, त्->द, च्->ज, प्->ब, e.g. चालाक्-आ -> चालागा).
- CORPUS INTEGRITY: Backed by the official 2000+ Doman Sahu Sameer Corpus ensuring 100% orthographic purity.
- VOWEL & NASALIZATION INTEGRITY: Maintain exact Munda short/long vowel contrasts and strict nasalization (\`ं\`, \`ँ\`) without Indo-Aryan phonetic intrusion.
`.trim();
}
