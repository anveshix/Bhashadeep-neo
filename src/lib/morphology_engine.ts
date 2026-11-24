/**
 * Bhasha Deep AI - Client-Side Santali Morphological Compiler
 * Purpose: Implements Skrefsrud (1873) agglutinative rules
 *          directly in client-side TypeScript to compute verb tenses
 *          dynamically in the browser without server API roundtrips.
 * File: /src/lib/morphology_engine.ts
 */

import { SantaliRuleEngine } from './santali_rule_engine';

export interface PronounInfo {
  rom: string;
  dev: string;
}

export const SANTALI_PRONOUNS: Record<string, PronounInfo> = {
  // Singular
  "1sg": { rom: "in", dev: "इञ" },
  "2sg": { rom: "am", dev: "आम" },
  "3sg_anim": { rom: "oni", dev: "ओनी" },
  "3sg_inan": { rom: "ona", dev: "ओना" },
  // Dual
  "1du_excl": { rom: "alin", dev: "अलीन" },
  "1du_incl": { rom: "alan", dev: "अलान" },
  "2du": { rom: "ben", dev: "बेन" },
  "3du": { rom: "kin", dev: "किन" },
  // Plural
  "1pl_excl": { rom: "ale", dev: "आले" },
  "1pl_incl": { rom: "abon", dev: "आबोन" },
  "2pl": { rom: "pe", dev: "आपे" },
  "3pl": { rom: "ko", dev: "ओनको" }
};

export const SANTALI_SUBJECT_SUFFIXES: Record<string, string> = {
  "1sg": "ञ",
  "2sg": "म",
  "3sg_anim": "ए",
  "3sg_inan": "",
  "1du_excl": "लीन",
  "1du_incl": "लाङ",
  "2du": "बेन",
  "3du": "किन",
  "1pl_excl": "ले",
  "1pl_incl": "बोन",
  "2pl": "पे",
  "3pl": "को"
};

export const SANTALI_OBJECT_INFIXES: Record<string, PronounInfo> = {
  "none": { rom: "", dev: "" },
  "1sg": { rom: "iń", dev: "इञ" },
  "2sg": { rom: "me", dev: "मे" },
  "3sg_anim": { rom: "e", dev: "ए" },
  "1du_excl": { rom: "liń", dev: "लीञ" },
  "1du_incl": { rom: "lań", dev: "लाङ" },
  "2du": { rom: "ben", dev: "बेन" },
  "3du": { rom: "kin", dev: "किन" },
  "1pl_excl": { rom: "le", dev: "ले" },
  "1pl_incl": { rom: "bon", dev: "बोन" },
  "2pl": { rom: "pe", dev: "पे" },
  "3pl": { rom: "ko", dev: "को" }
};

export interface TenseConfig {
  dev_suffix: string;
  inanimate_marker: string;
  has_indicative: boolean;
}

export const SANTALI_TENSES: Record<string, TenseConfig> = {
  "future": { dev_suffix: "", inanimate_marker: "आ", has_indicative: true },
  "present_indefinite": { dev_suffix: "एत्", inanimate_marker: "आ", has_indicative: true },
  "present_continuous": { dev_suffix: "एत्कान", inanimate_marker: "आ", has_indicative: true },
  "recent_past": { dev_suffix: "केत्", inanimate_marker: "आ", has_indicative: true },
  "anterior_past": { dev_suffix: "लेत्", inanimate_marker: "आ", has_indicative: true },
  "past_continuous": { dev_suffix: "एत्कानताहेकान", inanimate_marker: "आ", has_indicative: true },
  "reflexive_future": { dev_suffix: "ओक्", inanimate_marker: "आ", has_indicative: true },
  "reflexive_continuous": { dev_suffix: "ओक्कान", inanimate_marker: "आ", has_indicative: true },
  "reflexive_past": { dev_suffix: "एन्", inanimate_marker: "आ", has_indicative: true },
  "benedictive": { dev_suffix: "मा", inanimate_marker: "", has_indicative: false },
  "imperative": { dev_suffix: "मे", inanimate_marker: "", has_indicative: false }
};

export interface ConjugationResult {
  santhali: string;
  formula: string;
  notes: string[];
  parsing: string;
}

export class SantaliMorphologyEngine {
  /**
   * Compiles and conjugates a verb root based on programmatic parameters.
   * Formula: [Root Verb] + [Tense Suffix] + [Object Infix] + [a] + [Subject Suffix]
   */
  static conjugate(
    rootDevanagari: string,
    tenseKey: string,
    subjectKey = "1sg",
    objectKey = "none"
  ): ConjugationResult {
    const tense = SANTALI_TENSES[tenseKey];
    if (!tense) {
      throw new Error(`Unsupported tense: ${tenseKey}`);
    }

    let verb = rootDevanagari;
    const notes: string[] = [];

    // 1. Tense/Aspect suffix attachment
    verb += tense.dev_suffix;
    if (tense.dev_suffix) {
      notes.push(`जोड़ा गया काल प्रत्यय: '${tense.dev_suffix}'`);
    }

    // 2. Object Infix integration (if transitive and object is present)
    if (objectKey !== "none" && !tenseKey.startsWith("reflexive")) {
      const obj = SANTALI_OBJECT_INFIXES[objectKey] || { dev: "" };
      if (tenseKey === "recent_past" || tenseKey === "anterior_past" || tenseKey === "present_indefinite") {
        verb = verb.replace(/केत्$/, "केद्");
        verb = verb.replace(/लेत्$/, "लेद्");
        verb = verb.replace(/एत्$/, "एद्");
        verb += obj.dev;
        notes.push(`phonetic परिवर्तन: 'त्' को 'द्' कर '${obj.dev}' कर्म प्रत्यय जोड़ा गया`);
      } else {
        verb += obj.dev;
        notes.push(`कर्म प्रत्यय जोड़ा गया: '${obj.dev}'`);
      }
    }

    // 3. Final Indicative particle 'आ' (a)
    if (tense.has_indicative) {
      if (verb.endsWith("ए") || verb.endsWith("इ")) {
        verb += "या";
        notes.push("स्वर संधि: अंत में 'या' जोड़ा गया (Indicative marker)");
      } else {
        verb += "आ";
        notes.push("वाक्य समापन सूचक प्रत्यय 'आ' जोड़ा गया");
      }
    }

    // 4. Subject suffix attachment
    const subjSuffix = SANTALI_SUBJECT_SUFFIXES[subjectKey];
    if (subjSuffix) {
      verb += subjSuffix;
      notes.push(`कर्ता प्रत्यय जोड़ा गया: '${subjSuffix}'`);
    }

    const subjLabel = SANTALI_PRONOUNS[subjectKey]?.dev || subjectKey;
    const objLabel = objectKey !== "none" ? ` + ${SANTALI_PRONOUNS[objectKey]?.dev || objectKey} (कर्म)` : "";
    const tenseLabel = tenseKey.replace(/_/g, " ");

    return {
      santhali: verb,
      formula: `[${rootDevanagari}] + [${tenseKey}]${objLabel ? " + [कर्म:" + objectKey + "]" : ""} + [कर्ता:${subjectKey}]`,
      notes: notes,
      parsing: `${subjLabel} (${subjectKey}) द्वारा क्रिया '${rootDevanagari}' (${tenseLabel} काल में) की जा रही है।`
    };
  }

  /**
   * Compiles reciprocal action verbs (एक-दूसरे से) using Infixing.
   * e.g., "दाल" (strike) -> "दापाल" (strike each other)
   */
  static compileReciprocal(rootDevanagari: string): string {
    return SantaliRuleEngine.applyReciprocalInfixDevanagari(rootDevanagari);
  }

  /**
   * Compiles instrument nouns using Infixing.
   * e.g., "जोक्" (sweep) -> "जोनोक्" (broom)
   */
  static compileNounInfix(rootDevanagari: string): string {
    return SantaliRuleEngine.applyNominalInfixDevanagari(rootDevanagari);
  }
}

export { SantaliRuleEngine };
export default SantaliMorphologyEngine;
