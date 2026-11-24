/**
 * BHASHA DEEP - Linguistic Output Validation Hooks
 * 
 * Programmatically normalizes any Ol Chiki / Eastern Indic script into pure Devanagari
 * and strips conversational filler before outputs reach user-facing state.
 */

import { convertToSantaliDevanagariScript, SantaliZeroErrorEngine } from '../utils/santaliZeroErrorEngine';
import { enforceHolisticSantaliGrammar, isPureSantaliOutput } from './santaliHolisticGrammarEngine';

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  sanitizedText: string;
}

// Conversational filler preambles generated when LLM ignores "no commentary" instruction
const CONVERSATIONAL_PREAMBLE_REGEX = /^(यहाँ|यहाँ पर|संथाली अनुवाद|अनुवाद:|translation:|here is the translation:|sure, here is:)/i;

/**
 * Validates and sanitizes Santali translation outputs into 100% pure Devanagari Santali
 * enforcing all 4 Critical Linguistic Constraints (Zero Hindi Code-Mixing & SOV Terminal Verbs).
 */
export function validateSantaliOutput(text: string, sourceText?: string): ValidationResult {
  const errors: string[] = [];
  let sanitized = convertToSantaliDevanagariScript((text || '').trim());

  // 1. Remove accidental markdown backticks wrapping the whole string
  if (sanitized.startsWith('```') && sanitized.endsWith('```')) {
    sanitized = sanitized.replace(/^```[a-z]*\n?/, '').replace(/\n?```$/, '').trim();
  }

  // 2. Strip conversational filler if LLM disobeyed prompt restrictions (line-by-line for multi-line)
  if (sanitized.includes('\n')) {
    sanitized = sanitized
      .split('\n')
      .map(line => {
        let l = line.trim();
        if (CONVERSATIONAL_PREAMBLE_REGEX.test(l)) {
          l = l.replace(CONVERSATIONAL_PREAMBLE_REGEX, '').replace(/^[:\-–—\s]+/, '').trim();
        }
        return l;
      })
      .join('\n');
  } else if (CONVERSATIONAL_PREAMBLE_REGEX.test(sanitized)) {
    sanitized = sanitized
      .replace(CONVERSATIONAL_PREAMBLE_REGEX, '')
      .replace(/^[:\-–—\s]+/, '')
      .trim();
  }

  // 3. Enforce Holistic Santali Grammar & Zero-Error Engine repair
  sanitized = SantaliZeroErrorEngine.repairTranslation(
    enforceHolisticSantaliGrammar(sanitized),
    'Santali (Devanagari)',
    sourceText
  );

  if (!isPureSantaliOutput(sanitized, sourceText)) {
    errors.push('Detected residual code-mixing; applied holistic Santali root and SOV verb repair.');
    if (sourceText) {
      sanitized = SantaliZeroErrorEngine.repairTranslation(
        enforceHolisticSantaliGrammar(sourceText),
        'Santali (Devanagari)',
        sourceText
      );
    }
  }

  // 4. Ensure non-empty output
  if (!sanitized || sanitized.length === 0) {
    errors.push('Output resulted in an empty translation string.');
    sanitized = 'जोहार।';
  }

  return {
    isValid: errors.length === 0,
    errors,
    sanitizedText: sanitized,
  };
}
