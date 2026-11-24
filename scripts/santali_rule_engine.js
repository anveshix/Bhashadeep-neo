/**
 * Bhasha Deep AI - Santali Grammatical Rule & Morphological Transformation Engine
 * Production-ready ES Module for Node.js scripts, tests, and CLI pipelines.
 * File: /scripts/santali_rule_engine.js
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const specPath = path.join(__dirname, 'santali_grammar_rules.json');
const SANTALI_GRAMMAR_SPEC = JSON.parse(fs.readFileSync(specPath, 'utf8'));

export class SantaliRuleEngine {
  /**
   * Transforms a verb root into its Reciprocal Form using the -p- infix rule.
   * C1 V1 C2... -> C1 V1 p V1 C2...
   * Example Devanagari: "दाल" -> "दापाल", "नेल" -> "नेपेल", "रोड़" -> "रोपोड़"
   * Example Roman: "dal" -> "dapal", "nel" -> "nepel", "ror" -> "ropor"
   */
  static applyReciprocalInfixDevanagari(verbRootDev) {
    if (!verbRootDev || verbRootDev.length === 0) return verbRootDev;
    
    // Check known dictionary list first for exact mapping
    const exactMatch = SANTALI_GRAMMAR_SPEC.infix_rules[0].examples.find(
      ex => ex.root_dev === verbRootDev
    );
    if (exactMatch) return exactMatch.reciprocal_dev;

    // Pattern matching rule for Devanagari
    const firstChar = verbRootDev.charAt(0);
    // Insert 'प' (p) with the initial vowel sound
    if (verbRootDev.length >= 2) {
      const secondChar = verbRootDev.charAt(1);
      return firstChar + secondChar + 'प' + secondChar + verbRootDev.slice(2);
    }
    return firstChar + 'ाप' + verbRootDev;
  }

  static applyReciprocalInfixRoman(verbRootRom) {
    if (!verbRootRom || verbRootRom.length === 0) return verbRootRom;
    
    const exactMatch = SANTALI_GRAMMAR_SPEC.infix_rules[0].examples.find(
      ex => ex.root_rom.toLowerCase() === verbRootRom.toLowerCase()
    );
    if (exactMatch) return exactMatch.reciprocal_rom;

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
   * Example: "जोक्" -> "जोनोक्", "रोड़" -> "रोनोड़"
   */
  static applyNominalInfixDevanagari(verbRootDev) {
    const exactMatch = SANTALI_GRAMMAR_SPEC.infix_rules[1].examples.find(
      ex => ex.root_dev === verbRootDev
    );
    if (exactMatch) return exactMatch.noun_dev;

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
  }) {
    let baseRoot = isReciprocal ? this.applyReciprocalInfixDevanagari(rootDev) : rootDev;

    const tenses = SANTALI_GRAMMAR_SPEC.verb_agglutination_slots.tense_suffixes;
    const tenseObj = tenses.find(t => t.key === tenseKey) || { dev: "" };

    const objects = SANTALI_GRAMMAR_SPEC.verb_agglutination_slots.object_infixes;
    const objObj = objectKey !== "none" ? objects[objectKey] : null;

    const subjects = SANTALI_GRAMMAR_SPEC.verb_agglutination_slots.subject_suffixes;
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
}

if (process.argv[1] === __filename) {
  console.log("Testing Reciprocal Infix:", SantaliRuleEngine.applyReciprocalInfixDevanagari("दाल"));
  console.log("Testing Conjugation:", SantaliRuleEngine.conjugateVerb({
    rootDev: "दाल",
    isReciprocal: true,
    tenseKey: "present_continuous",
    subjectKey: "3pl"
  }));
}

export default SantaliRuleEngine;
