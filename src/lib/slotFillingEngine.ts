// Generalized Dynamic Slot-Filling & Template Translation Engine for Bhasha Deep
// Implements T2 (Smart Local Templates) with 0ms latency and 0 token cost.

import { containsDevanagari, transliterateDevaToRoman } from './transliteration';
import { enforceHolisticSantaliGrammar, resolveHindiTokenToSantali } from './santaliHolisticGrammarEngine';

export interface SlotMatchResult {
  translatedText: string;
  templateName: string;
}

// Simple Roman to Devanagari phonetic harmonizer for entities
export function harmonizeEntityToDevanagari(entity: string): string {
  if (!entity) return '';
  const trimmed = entity.trim();
  if (containsDevanagari(trimmed)) {
    return trimmed;
  }

  // Basic phonetic mapping for romanized names/entities to Devanagari
  const romanMap: { [key: string]: string } = {
    'a': 'अ', 'b': 'ब', 'c': 'च', 'd': 'द', 'e': 'ए', 'f': 'फ', 'g': 'ग', 'h': 'ह',
    'i': 'इ', 'j': 'ज', 'k': 'क', 'l': 'ल', 'm': 'म', 'n': 'न', 'o': 'ओ', 'p': 'प',
    'q': 'क्यू', 'r': 'र', 's': 'स', 't': 'त', 'u': 'उ', 'v': 'व', 'w': 'व', 'x': 'एक्स',
    'y': 'य', 'z': 'ज़', 'sh': 'श', 'ch': 'च', 'th': 'थ', 'ph': 'फ', 'bh': 'भ', 'gh': 'घ',
    'dh': 'ध', 'jh': 'झ', 'kh': 'ख'
  };

  // If it's a known common name, map or capitalize nicely
  // Otherwise, fallback to title casing or basic phonetic conversion
  const lower = trimmed.toLowerCase();
  const commonNames: { [key: string]: string } = {
    'paras': 'पारस',
    'rahul': 'राहुल',
    'rohit': 'रोहित',
    'amit': 'अमित',
    'priya': 'प्रिया',
    'puja': 'पूजा',
    'ramesh': 'रमेश',
    'sunil': 'सुनील',
    'teacher': 'माचेत्',
    'student': 'पाढ़हाव गिदरा',
    'doctor': 'डाक्टर',
    'school': 'इतुल ओड़ाः',
    'hospital': 'राना ओड़ाः',
    'market': 'हाटिया',
    'ghar': 'ओड़ाः',
    'orak': 'ओड़ाः'
  };

  if (commonNames[lower]) {
    return commonNames[lower];
  }

  // Capitalize first letter and return as is if no direct mapping
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/**
 * Checks if input contains complex compound sentence markers that must bypass templates.
 */
export function hasCompoundMarkers(text: string): boolean {
  if (!text) return false;
  const lower = text.toLowerCase();
  const compoundWords = [
    'lekin', 'kyunki', 'aur', 'if', 'that', 'परंतु', 'लेकिन', 'क्योंकि', 'और', 'अगर', 'कि', 'किंतु', 'तथा', 'इसलिए', 'क्योंकि', 'जबकि', 'यद्यपि', 'तथापि'
  ];
  const words = lower.split(/\s+/);
  if (words.length > 8) return true;
  return words.some(w => compoundWords.includes(w));
}

interface TemplateRule {
  pattern: RegExp;
  targetTemplate: (matches: { [key: string]: string }) => string;
  name: string;
}

const NOUN_PROFESSION_MAP: Record<string, string> = {
  'शिक्षक': 'माचेत्',
  'अध्यापक': 'माचेत्',
  'टीचर': 'माचेत्',
  'teacher': 'माचेत्',
  'विद्यार्थी': 'पाढ़हाव गिदरा',
  'छात्र': 'पाढ़हाव गिदरा',
  'छात्रा': 'पाढ़हाव कुड़ी गिदरा',
  'student': 'पाढ़हाव गिदरा',
  'किसान': 'चासी',
  'farmer': 'चासी',
  'डॉक्टर': 'डाक्टर',
  'doctor': 'डाक्टर',
  'लड़का': 'कोड़ा',
  'boy': 'कोड़ा',
  'लड़की': 'कुड़ी',
  'girl': 'कुड़ी',
  'आदमी': 'हेरैल',
  'man': 'हेरैल',
  'महिला': 'मायजीउ',
  'औरत': 'मायजीउ',
  'woman': 'मायजीउ'
};

const FORWARD_TEMPLATES: TemplateRule[] = [
  // 1. Self-Introduction (Hindi / English -> Santali)
  {
    name: 'Self-Introduction',
    pattern: /^(?:mera naam|मेरा नाम|my name is)\s+(?<entity>.+?)\s*(?:hai|है)?$/i,
    targetTemplate: (m) => {
      const rawEntity = (m.entity || '').trim();
      const entity = harmonizeEntityToDevanagari(rawEntity);
      return `इञाः ञुतुम दो ${entity} काना।`;
    }
  },
  // 2. Inquiries (Health / Well-being)
  {
    name: 'Well-being Inquiry',
    pattern: /^(?:aap kaise hain|आप कैसे हैं|tum kaise ho|तुम कैसे हो|how are you|kaisa hai|kese ho)\s*[?।.]?$/i,
    targetTemplate: () => 'आम् चेलेका मेनामा?'
  },
  // 3. Identity & Profession (Excludes any verbal phrases)
  {
    name: 'Identity & Profession',
    pattern: /^(?:main|मैं|i am)\s+(?:ek|एक|a)?\s*(?<entity>[^\s]+(?:\s+[^\s]+)?)\s*(?:hoon|हूँ|हुं)$/i,
    targetTemplate: (m) => {
      const rawEntity = (m.entity || '').trim();
      // Guard: If it contains verbs or verb auxiliaries, it is NOT an identity/profession statement!
      if (/(रहा|रही|रहे|जाता|जाती|जाते|खाता|खाती|खाते|पीता|पीती|पीते|पढ़ता|पढ़ती|पढ़ते|करता|करती|करते|चाहता|चाहती|चाहते|सकता|सकती|सकते|आता|आती|आते|सोता|सोती|सोते|बोलता|बोलती|बोलते|खेलता|खेलते|दौड़ता|दौड़ते|देखता|देखते|सुनता|सुनते)/i.test(rawEntity)) {
        return '';
      }
      const lower = rawEntity.toLowerCase();
      const resolved = resolveHindiTokenToSantali(rawEntity);
      const translatedEntity =
        NOUN_PROFESSION_MAP[rawEntity] ||
        NOUN_PROFESSION_MAP[lower] ||
        (resolved.matched ? resolved.santali : enforceHolisticSantaliGrammar(harmonizeEntityToDevanagari(rawEntity)).replace(/[।.?!]+$/g, ''));
      return `इञ् दो ${translatedEntity} कानाञ्।`;
    }
  },
  // 4. Spatial / Direction (Translates Hindi noun phrases into pure Santali before attaching ओकारे मेनाःआ?)
  {
    name: 'Spatial Direction',
    pattern: /^(?<entity>.+?)\s+(?:kahan hai|कहाँ है|kidhar hai|where is)\s*[?।.]?$/i,
    targetTemplate: (m) => {
      const rawEntity = harmonizeEntityToDevanagari(m.entity || '');
      const santaliEntity = enforceHolisticSantaliGrammar(rawEntity).replace(/[।.?!]+$/g, '').trim();
      return `${santaliEntity} दो ओकारे मेनाःआ?`;
    }
  }
];

const REVERSE_TEMPLATES: TemplateRule[] = [
  // 1. Santali -> Hindi Self-Introduction
  {
    name: 'Reverse Self-Introduction',
    pattern: /^(?:इञाग्|इञाः)\s+ञुतुम\s+दो\s+(?<entity>.+?)\s+काना[।\.]?$/,
    targetTemplate: (m) => `मेरा नाम ${m.entity} है।`
  },
  // 2. Santali -> Hindi Well-being
  {
    name: 'Reverse Well-being',
    pattern: /^(?:आम|आम्)\s+चेलेका\s+मेनामा[?\u093F]?$/,
    targetTemplate: () => 'आप कैसे हैं?'
  },
  // 3. Santali -> Hindi Identity
  {
    name: 'Reverse Identity',
    pattern: /^(?:इञ|इञ्)\s+दो\s+(?<entity>.+?)\s+(?:कानाञ|कानाञ्)[।\.]?$/,
    targetTemplate: (m) => `मैं ${m.entity} हूँ।`
  },
  // 4. Santali -> Hindi Spatial
  {
    name: 'Reverse Spatial',
    pattern: /^(?<entity>.+?)\s+दो\s+(?:ओका\s+रे|ओकारे)\s+(?:मेनागा|मेनाःआ|मेनाः)[?\u093F]?$/,
    targetTemplate: (m) => `${m.entity} कहाँ है?`
  }
];

export function matchTemplateTranslation(text: string, direction: 'hi_to_sa' | 'sa_to_hi'): SlotMatchResult | null {
  if (!text || hasCompoundMarkers(text)) return null;

  const clean = text.trim();
  const templates = direction === 'hi_to_sa' ? FORWARD_TEMPLATES : REVERSE_TEMPLATES;

  for (const t of templates) {
    const match = clean.match(t.pattern);
    if (match && match.groups) {
      try {
        const translatedText = t.targetTemplate(match.groups);
        return {
          translatedText,
          templateName: t.name
        };
      } catch (e) {
        console.warn('[SlotFillingEngine] Template execution error:', e);
      }
    } else if (match && !match.groups && t.targetTemplate({})) {
      // For templates without named groups (like well-being check)
      return {
        translatedText: t.targetTemplate({}),
        templateName: t.name
      };
    }
  }

  return null;
}
