/**
 * Bhasha Deep AI - Santali Grammatical Rule & Morphological Transformation Engine
 * Production-ready TypeScript module for web apps, PWAs, and translation pipelines.
 * File: /src/lib/santali_rule_engine.ts
 */

import grammarSpec from '../data/santali_grammar_rules.json';

export interface ConjugationOptions {
  rootDev: string;
  isReciprocal?: boolean;
  tenseKey?: string;
  subjectKey?: string;
  objectKey?: string;
}

export interface ConjugationResult {
  conjugated_santhali: string;
  formula: string;
  is_reciprocal: boolean;
}

export interface InfixExample {
  root_dev: string;
  root_rom: string;
  meaning_hi: string;
  reciprocal_dev?: string;
  reciprocal_rom?: string;
  meaning_reciprocal_hi?: string;
  noun_dev?: string;
  noun_rom?: string;
  meaning_noun_hi?: string;
}

export const SANTALI_GRAMMAR_SPEC = grammarSpec;

export class SantaliRuleEngine {
  /**
   * Transforms a verb root into its Reciprocal Form using the -p- infix rule.
   * C1 V1 C2... -> C1 V1 p V1 C2...
   * Example Devanagari: "दाल" -> "दापाल", "नेल" -> "नेपेल", "रोड़" -> "रोपोड़"
   * Example Roman: "dal" -> "dapal", "nel" -> "nepel", "ror" -> "ropor"
   */
  static applyReciprocalInfixDevanagari(verbRootDev: string): string {
    if (!verbRootDev || verbRootDev.length === 0) return verbRootDev;
    
    // Check known dictionary list first for exact mapping
    const reciprocalRule = SANTALI_GRAMMAR_SPEC.infix_rules[0];
    if (reciprocalRule && Array.isArray(reciprocalRule.examples)) {
      const exactMatch = (reciprocalRule.examples as any[]).find(
        (ex: any) => ex.root_dev === verbRootDev
      );
      if (exactMatch && exactMatch.reciprocal_dev) {
        return exactMatch.reciprocal_dev;
      }
    }

    // Pattern matching rule for Devanagari
    const firstChar = verbRootDev.charAt(0);
    // Insert 'प' (p) with the initial vowel sound
    if (verbRootDev.length >= 2) {
      const secondChar = verbRootDev.charAt(1);
      return firstChar + secondChar + 'प' + secondChar + verbRootDev.slice(2);
    }
    return firstChar + 'ाप' + verbRootDev;
  }

  static applyReciprocalInfixRoman(verbRootRom: string): string {
    if (!verbRootRom || verbRootRom.length === 0) return verbRootRom;
    
    const reciprocalRule = SANTALI_GRAMMAR_SPEC.infix_rules[0];
    if (reciprocalRule && Array.isArray(reciprocalRule.examples)) {
      const exactMatch = (reciprocalRule.examples as any[]).find(
        (ex: any) => ex.root_rom && ex.root_rom.toLowerCase() === verbRootRom.toLowerCase()
      );
      if (exactMatch && exactMatch.reciprocal_rom) {
        return exactMatch.reciprocal_rom;
      }
    }

    const vowels = ['a', 'e', 'i', 'o', 'u', 'ā'];
    let firstVowelIndex = -1;
    for (let i = 0; i < verbRootRom.length; i++) {
      if (vowels.includes(verbRootRom.charAt(i).toLowerCase())) {
        firstVowelIndex = i;
        break;
      }
    }

    if (firstVowelIndex !== -1) {
      const vowelChar = verbRootRom.charAt(firstVowelIndex);
      const prefix = verbRootRom.slice(0, firstVowelIndex + 1);
      const suffix = verbRootRom.slice(firstVowelIndex + 1);
      return prefix + 'p' + vowelChar + suffix;
    }

    return verbRootRom + 'p';
  }

  /**
   * Transforms a verb root into an Instrument Noun using the -n- infix rule.
   * Example: "जोक्" -> "जोनोक्", "रोड़" -> "रोनोड़", "उम" -> "उनुम"
   */
  static applyNominalInfixDevanagari(verbRootDev: string): string {
    if (!verbRootDev || verbRootDev.length === 0) return verbRootDev;

    const nominalRule = SANTALI_GRAMMAR_SPEC.infix_rules[1];
    if (nominalRule && Array.isArray(nominalRule.examples)) {
      const exactMatch = (nominalRule.examples as any[]).find(
        (ex: any) => ex.root_dev === verbRootDev
      );
      if (exactMatch && exactMatch.noun_dev) {
        return exactMatch.noun_dev;
      }
    }

    if (verbRootDev.length >= 2) {
      const firstChar = verbRootDev.charAt(0);
      const secondChar = verbRootDev.charAt(1);
      return firstChar + secondChar + 'न' + secondChar + verbRootDev.slice(2);
    }
    return verbRootDev;
  }

  /**
   * Fully agglutinates a Santali verb given root, tense, subject, and object keys.
   * Formula: [Root/Reciprocal] + [Tense Suffix] + [Object Infix] + [Indicative 'a'] + [Subject Suffix]
   */
  static conjugateVerb({
    rootDev,
    isReciprocal = false,
    tenseKey = "future",
    subjectKey = "1sg",
    objectKey = "none"
  }: ConjugationOptions): ConjugationResult {
    const baseRoot = isReciprocal ? this.applyReciprocalInfixDevanagari(rootDev) : rootDev;

    const tenses = SANTALI_GRAMMAR_SPEC.verb_agglutination_slots.tense_suffixes;
    const tenseObj = tenses.find((t: { key: string }) => t.key === tenseKey) || { dev: "" };

    const objects = SANTALI_GRAMMAR_SPEC.verb_agglutination_slots.object_infixes as Record<string, { dev: string }>;
    const objObj = objectKey !== "none" ? objects[objectKey] : null;

    const subjects = SANTALI_GRAMMAR_SPEC.verb_agglutination_slots.subject_suffixes as Record<string, { dev: string }>;
    const subjObj = subjects[subjectKey] || { dev: "" };

    let conjugated = baseRoot + tenseObj.dev;
    if (objObj) {
      conjugated += objObj.dev;
    }
    conjugated += "आ"; // Indicative marker 'a'
    conjugated += subjObj.dev;

    return {
      conjugated_santhali: conjugated,
      formula: `[${baseRoot}] + [${tenseObj.dev || '0'}] + [${objObj ? objObj.dev : '0'}] + [आ] + [${subjObj.dev}]`,
      is_reciprocal: isReciprocal
    };
  }

  /**
   * Applies case marker to a Santali noun
   */
  static applyCaseMarker(nounDev: string, caseName: string): string {
    const caseMarker = SANTALI_GRAMMAR_SPEC.noun_case_markers.find(
      (c: { case_name: string }) => c.case_name.toLowerCase().includes(caseName.toLowerCase())
    );
    return caseMarker ? `${nounDev}${caseMarker.suffix_dev}` : nounDev;
  }

  /**
   * Applies number marker (dual or plural) to a Santali noun
   */
  static applyNumberMarker(nounDev: string, numberClass: 'dual' | 'plural'): string {
    const marker = SANTALI_GRAMMAR_SPEC.number_markers.find(
      (m: { number_class: string }) => m.number_class.toLowerCase().includes(numberClass)
    );
    return marker ? `${nounDev}${marker.suffix_dev}` : nounDev;
  }
}

export const santaliRuleEngine = SantaliRuleEngine;
export default SantaliRuleEngine;
