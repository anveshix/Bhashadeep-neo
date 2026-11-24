# -*- coding: utf-8 -*-
"""
Bhasha Deep AI - Santali Grammatical Rule & Morphological Transformation Engine
Python module for backend NLP pipelines, PyTorch tokenizers, and translation services.
File: santali_rule_engine.py
"""

import json
import os

SPEC_PATH = os.path.join(os.path.dirname(__file__), 'santali_grammar_rules.json')

class SantaliRuleEngine:
    def __init__(self, spec_path=SPEC_PATH):
        if os.path.exists(spec_path):
            with open(spec_path, 'r', encoding='utf-8') as f:
                self.spec = json.load(f)
        else:
            self.spec = {}

    def apply_reciprocal_infix_devanagari(self, verb_root_dev):
        if not verb_root_dev:
            return verb_root_dev
        
        # Check lookup dictionary first
        for ex in self.spec.get('infix_rules', [{}])[0].get('examples', []):
            if ex.get('root_dev') == verb_root_dev:
                return ex.get('reciprocal_dev')
        
        # Rule-based fallback: C1 V1 C2 -> C1 V1 + p + V1 + C2
        if len(verb_root_dev) >= 2:
            return verb_root_dev[0] + verb_root_dev[1] + 'प' + verb_root_dev[1] + verb_root_dev[2:]
        return verb_root_dev + 'ाप'

    def apply_reciprocal_infix_roman(self, verb_root_rom):
        if not verb_root_rom:
            return verb_root_rom
        
        for ex in self.spec.get('infix_rules', [{}])[0].get('examples', []):
            if ex.get('root_rom', '').lower() == verb_root_rom.lower():
                return ex.get('reciprocal_rom')
        
        vowels = ['a', 'e', 'i', 'o', 'u', 'ā']
        for i, char in enumerate(verb_root_rom):
            if char.lower() in vowels:
                return verb_root_rom[:i+1] + 'p' + char + verb_root_rom[i+1:]
        return verb_root_rom + 'p'

    def apply_nominal_infix_devanagari(self, verb_root_dev):
        for ex in self.spec.get('infix_rules', [{}, {}])[1].get('examples', []):
            if ex.get('root_dev') == verb_root_dev:
                return ex.get('noun_dev')
        if len(verb_root_dev) >= 2:
            return verb_root_dev[0] + verb_root_dev[1] + 'न' + verb_root_dev[1] + verb_root_dev[2:]
        return verb_root_dev

    def conjugate_verb(self, root_dev, is_reciprocal=False, tense_key="future", subject_key="1sg", object_key="none"):
        base_root = self.apply_reciprocal_infix_devanagari(root_dev) if is_reciprocal else root_dev
        
        tense_map = {t['key']: t['dev'] for t in self.spec.get('verb_agglutination_slots', {}).get('tense_suffixes', [])}
        tense_dev = tense_map.get(tense_key, '')
        
        obj_map = self.spec.get('verb_agglutination_slots', {}).get('object_infixes', {})
        obj_dev = obj_map.get(object_key, {}).get('dev', '') if object_key != 'none' else ''
        
        subj_map = self.spec.get('verb_agglutination_slots', {}).get('subject_suffixes', {})
        subj_dev = subj_map.get(subject_key, {}).get('dev', '')
        
        conjugated = f"{base_root}{tense_dev}{obj_dev}आ{subj_dev}"
        return {
            'conjugated_santhali': conjugated,
            'base_root': base_root,
            'formula': f"[{base_root}] + [{tense_dev or '0'}] + [{obj_dev or '0'}] + [आ] + [{subj_dev}]"
        }

if __name__ == '__main__':
    engine = SantaliRuleEngine()
    print("Testing Reciprocal Infix:", engine.apply_reciprocal_infix_devanagari("दाल")) # दापाल
    print("Testing Reciprocal Conjugation:", engine.conjugate_verb("दाल", is_reciprocal=True, tense_key="present_continuous", subject_key="3pl"))
