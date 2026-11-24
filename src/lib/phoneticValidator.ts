/**
 * Santali Phonetic & Orthographic Validation Utility
 * =================================================================
 * Enforces Dr. Doman Sahu Sameer / Manual Santali Phonotactic Rules:
 * 1. Forbidden Latin / Roman Characters: F, Q, X, Z are disallowed.
 * 2. Word-Initial Prohibition Rule: Words cannot start with checked consonants
 *    (û, ó, ť, §, ú) or disallowed initial consonants (†, ¢, ß, ßh, yh, v, w).
 * 3. Checked Consonants (Kâcâť Harëp) & Intervocalic Sandhi validation.
 */

import { dialectVariations } from '../data/dialects';
import { transliterateDevaToRoman, containsDevanagari } from './transliteration';

export interface ValidationResult {
  isValid: boolean;
  score: number; // 0 to 100
  issues: string[];
  suggestions: { original: string, standard: string, reason: string }[];
}

const FORBIDDEN_CHARS = /[qxzfv]/i;
const UNUSUAL_VOWEL_CLUSTERS = /[aeiou]{3,}/i;
const DISALLOWED_INITIALS = /^(?:ng|ñ|ṇ|ṛ|ṛh|yh|v|w|[ûót§ú'`'])/i;

/**
 * Phonetic Normalization for Dialects
 */
export function normalizeDialect(text: string): string {
  let normalized = text.toLowerCase();
  normalized = normalized.replace(/inha\b/g, 'in');
  return normalized;
}

export function validatePhoneticSantali(text: string): ValidationResult {
  const issues: string[] = [];
  const suggestions: { original: string, standard: string, reason: string }[] = [];
  let score = 100;

  if (!text || text.trim().length < 2) {
    return { isValid: true, score: 100, issues: [], suggestions: [] };
  }

  const romanizedText = containsDevanagari(text) ? transliterateDevaToRoman(text) : text;
  const words = romanizedText.toLowerCase().split(/\s+/);

  for (const word of words) {
    const cleanWord = word.replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, '');
    if (!cleanWord) continue;

    // 1. Check for forbidden Latin characters (F, Q, X, Z)
    if (FORBIDDEN_CHARS.test(cleanWord)) {
      issues.push(`Forbidden characters found in "${cleanWord}" (f, q, x, z are not part of standard Santali alphabet).`);
      score -= 25;
    }

    // 2. Word-Initial Prohibition Rule
    if (DISALLOWED_INITIALS.test(cleanWord)) {
      issues.push(`Orthographic rule violation in "${cleanWord}": Santali words cannot start with checked consonants (û, ó, ť, §, ú) or disallowed initial sounds.`);
      score -= 30;
    }

    // 3. Unusual vowel clusters
    if (UNUSUAL_VOWEL_CLUSTERS.test(cleanWord)) {
      issues.push(`Unusual vowel cluster found: "${cleanWord.match(UNUSUAL_VOWEL_CLUSTERS)?.[0]}" in "${cleanWord}"`);
      score -= 15;
    }

    // 4. Repeated consonants (more than 2)
    if (/([^aeiou])\1\1/i.test(cleanWord)) {
      issues.push(`Likely misspelling: repeated consonants in "${cleanWord}"`);
      score -= 20;
    }

    // 5. Check against dialect variations
    const exactDialectMatch = dialectVariations.find(v => v.regional_phonetic.toLowerCase() === cleanWord);
    if (exactDialectMatch && exactDialectMatch.standard_santali && exactDialectMatch.standard_santali.toLowerCase() !== cleanWord) {
      suggestions.push({
        original: cleanWord,
        standard: exactDialectMatch.standard_santali,
        reason: exactDialectMatch.notes
      });
    }
  }

  score = Math.max(0, score);

  return {
    isValid: score > 75 && issues.length === 0,
    score,
    issues: [...new Set(issues)],
    suggestions
  };
}
