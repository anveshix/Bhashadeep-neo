/**
 * STAGE-1 CONTEXTUAL GLOSSARY EXTRACTOR (RAG) FOR SANTALI <-> HINDI
 *
 * Replaces naive word-by-word string.replace() with structured lexical, idiomatic,
 * and morphological RAG retrieval from the local Dictionary DB, Verified Corpus,
 * and Continual Harness memory.
 *
 * Output is injected as a [MANDATORY SANTALI GLOSSARY] into Stage-3 Gemini so the
 * linguistic engine inflects authentic local vocabulary according to strict Santali SOV grammar.
 */

import { fastTM } from './translationPipeline';
import { continualHarness } from './continualHarness';
import { rankedSearchDictionary } from './rankedSearchEngine';
import { initialDictionary } from '../data/dictionary';
import {
  AUTHENTIC_HINDI_TO_SANTALI_ROOTS,
  SANTALI_MANDATORY_PHRASE_GLOSSARY
} from './santaliHolisticGrammarEngine';
import { devanagariToOlChiki, olChikiToDevanagari, hasOlChiki } from './santaliScriptBridge';
import { buildMindContextForPrompt, santaliMind } from './santaliReverseEngineeredMind';

export interface GlossaryItem {
  sourceTerm: string;
  targetDeva: string;
  targetOlChiki?: string;
  category: 'idiom' | 'harness' | 'lexicon';
}

export interface MinimalGlossaryContext {
  promptBlock: string;
  matchedCount: number;
  items: GlossaryItem[];
}

const HINDI_FUNCTION_SKIP = new Set([
  'है', 'हैं', 'था', 'थी', 'थे', 'हो', 'हूँ', 'का', 'की', 'के', 'को', 'से', 'में', 'पर', 'ने', 'भी', 'तो', 'ही', 'कि'
]);

/**
 * De-inflects Hindi oblique/plural word forms to uncover underlying dictionary roots
 * (e.g., "पहाड़ियों" -> "पहाड़ी", "मंदिरों" -> "मंदिर", "जंगलों" -> "जंगल")
 */
function getCandidateHindiRoots(word: string): string[] {
  const clean = word.trim();
  const candidates = [clean];
  if (clean.endsWith('ियों') && clean.length > 4) {
    candidates.push(clean.slice(0, -4) + 'ी');
    candidates.push(clean.slice(0, -4) + 'िया');
  }
  if (clean.endsWith('ों') && clean.length > 3) {
    candidates.push(clean.slice(0, -2));
    candidates.push(clean.slice(0, -2) + 'ा');
  }
  if ((clean.endsWith('याँ') || clean.endsWith('यां')) && clean.length > 4) {
    candidates.push(clean.slice(0, -3).replace(/ि$/, 'ी'));
  }
  if ((clean.endsWith('एँ') || clean.endsWith('एं')) && clean.length > 3) {
    candidates.push(clean.slice(0, -2));
  }
  if (clean.endsWith('े') && clean.length > 3) {
    candidates.push(clean.slice(0, -1) + 'ा');
  }
  return Array.from(new Set(candidates));
}

function lookupSingleTerm(term: string, isHindiToSantali: boolean): string | null {
  const clean = term.trim();
  if (!clean) return null;

  if (isHindiToSantali) {
    if (AUTHENTIC_HINDI_TO_SANTALI_ROOTS[clean]) {
      return AUTHENTIC_HINDI_TO_SANTALI_ROOTS[clean];
    }
    const noNukta = clean.replace(/़/g, '');
    if (AUTHENTIC_HINDI_TO_SANTALI_ROOTS[noNukta]) {
      return AUTHENTIC_HINDI_TO_SANTALI_ROOTS[noNukta];
    }
  }

  const tmHit = fastTM.lookup(clean, isHindiToSantali ? 'hi_to_sa' : 'sa_to_hi');
  if (tmHit && typeof tmHit === 'string' && tmHit.trim() && tmHit.trim() !== clean) {
    return tmHit.trim();
  }

  const mindHit = santaliMind.lookupExact(clean, isHindiToSantali ? 'hi_to_sa' : 'sa_to_hi');
  if (mindHit && mindHit !== clean) {
    return mindHit;
  }

  const dictHits = rankedSearchDictionary(initialDictionary, clean).slice(0, 2);
  if (dictHits && dictHits.length > 0) {
    const top = dictHits[0];
    if (isHindiToSantali && Array.isArray(top.hindi) && top.hindi.some(h => h.trim() === clean)) {
      return top.santali_deva;
    }
    if (!isHindiToSantali && top.santali_deva?.trim() === clean && Array.isArray(top.hindi) && top.hindi[0]) {
      return top.hindi[0];
    }
  }

  return null;
}

/**
 * Extracts structured Stage-1 Contextual Glossary (RAG) + Reverse-Engineered Linguistic Mind
 * blueprints and parallel analogies from the local DB for any input sentence/paragraph.
 */
export function buildMinimalContextPrompt(
  sourceText: string,
  sourceLang: string,
  targetLang: string,
  maxGlossaryItems: number = 22
): MinimalGlossaryContext {
  if (!sourceText || !sourceText.trim()) {
    return { promptBlock: '', matchedCount: 0, items: [] };
  }

  const safeTarget = targetLang || '';
  const safeSource = sourceLang || '';
  const isHindiToSantali = safeTarget.includes('Santali') && !safeSource.includes('Santali');
  const normalizedInput = hasOlChiki(sourceText) ? olChikiToDevanagari(sourceText) : sourceText;

  const items: GlossaryItem[] = [];
  const seenKeys = new Set<string>();

  const pushItem = (sourceTerm: string, targetDeva: string, category: GlossaryItem['category']) => {
    const cleanSrc = sourceTerm.trim();
    const cleanTgt = targetDeva.trim();
    if (!cleanSrc || !cleanTgt || cleanSrc === cleanTgt || seenKeys.has(cleanSrc)) return;
    seenKeys.add(cleanSrc);
    items.push({
      sourceTerm: cleanSrc,
      targetDeva: cleanTgt,
      targetOlChiki: isHindiToSantali ? devanagariToOlChiki(cleanTgt) : undefined,
      category
    });
  };

  // 1. Continual Harness Verified Rules (User/Expert taught overrides)
  const harnessContext = continualHarness.generateHarnessPromptContext(normalizedInput);
  for (const rule of harnessContext.triggeredRules) {
    if (rule.sourcePhrase === 'SCRIPT_POLICY_STRICT') continue;
    pushItem(rule.sourcePhrase, rule.targetCorrection, 'harness');
  }

  // 2. Idiomatic & Syntactic Frame Matches (Prevents literal calques like "पता चलता है" -> "पता ताड़ामआ")
  if (isHindiToSantali) {
    for (const entry of SANTALI_MANDATORY_PHRASE_GLOSSARY) {
      if (items.length >= maxGlossaryItems) break;
      if (entry.hindiPattern.test(normalizedInput)) {
        pushItem(entry.hindiLabel, entry.santaliDeva, 'idiom');
      }
    }
  }

  // 3. Multi-word N-Gram & Root Vocabulary Extraction (3-grams -> 2-grams -> 1-grams)
  const cleanTokens = normalizedInput
    .replace(/[।.,!?:;"'“”‘’()[\]{}—–\-/|]+/g, ' ')
    .split(/\s+/)
    .map(w => w.trim())
    .filter(w => w.length >= 2);

  for (let n = 3; n >= 2; n--) {
    for (let i = 0; i <= cleanTokens.length - n; i++) {
      if (items.length >= maxGlossaryItems) break;
      const ngram = cleanTokens.slice(i, i + n).join(' ');
      const hit = lookupSingleTerm(ngram, isHindiToSantali);
      if (hit) {
        pushItem(ngram, hit, 'lexicon');
      }
    }
  }

  for (const word of cleanTokens) {
    if (items.length >= maxGlossaryItems) break;
    if (isHindiToSantali && HINDI_FUNCTION_SKIP.has(word)) continue;
    if (/^\d+$/.test(word)) continue;

    const directHit = lookupSingleTerm(word, isHindiToSantali);
    if (directHit) {
      pushItem(word, directHit, 'lexicon');
      continue;
    }

    if (isHindiToSantali) {
      const rootCandidates = getCandidateHindiRoots(word);
      const isPluralOblique = /(?:ियों|ों|याँ|यां|एँ|एं)$/u.test(word);
      for (const cand of rootCandidates) {
        if (cand === word) continue;
        const rootHit = lookupSingleTerm(cand, true);
        if (rootHit) {
          const inflectedHint = isPluralOblique && !rootHit.endsWith(' को')
            ? `${rootHit} को (root: ${rootHit})`
            : rootHit;
          pushItem(word, inflectedHint, 'lexicon');
          break;
        }
      }
    }
  }

  // 4. Reverse-Engineered Linguistic Mind (Morphological Decompilation + SOV Blueprint + Purity-Ranked Analogies)
  const mindContext = buildMindContextForPrompt(
    normalizedInput,
    isHindiToSantali ? 'hi_to_sa' : 'sa_to_hi',
    (normSa) => fastTM.lookup(normSa, 'sa_to_hi')
  );

  const glossarySection = items.length > 0
    ? `[MANDATORY SANTALI GLOSSARY (Stage-1 Local DB RAG — Inflect according to Santali SOV & Case Rules)]:\n${items.map(item =>
        isHindiToSantali && item.targetOlChiki
          ? `- "${item.sourceTerm}" => Devanagari: "${item.targetDeva}" | Ol Chiki: "${item.targetOlChiki}"`
          : `- "${item.sourceTerm}" => "${item.targetDeva}"`
      ).join('\n')}`
    : '';

  const promptBlock = [glossarySection, mindContext.promptSection].filter(Boolean).join('\n\n');

  return {
    promptBlock,
    matchedCount: items.length + mindContext.analogies.length + mindContext.morphParses.length,
    items
  };
}
