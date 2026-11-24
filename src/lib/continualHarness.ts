import { addDocIdempotent } from "../firebase";
import { db, auth } from '../firebase';
import { collection, addDoc, getDocs, updateDoc, doc, deleteDoc, query, orderBy, limit } from 'firebase/firestore';
import { fastTM } from './translationPipeline';

export interface HarnessRule {
  id: string;
  sourcePhrase: string; // The phrase or pattern to self-correct
  targetCorrection: string; // Correct Santali translation in Devanagari
  explanationOrReason: string; // Linguistic reason or user note
  feedbackType?: 'user_feedback' | 'admin_override' | 'autonomous_learned';
  confidenceScore?: number;
  triggerCount: number;
  createdBy: string;
  isActive: boolean;
  timestamp: number;
}

const STORAGE_KEY = 'santali_continual_harness_rules_v1';

// Initial default seed rules for the Harness to guarantee 0-error administrative execution
const DEFAULT_HARNESS_RULES: Omit<HarnessRule, 'id'>[] = [
  {
    sourcePhrase: 'झारखंड स्थापना दिवस',
    targetCorrection: 'झारखंड थापोना माहा',
    explanationOrReason: 'Jharkhand Foundation Day terminology rule.',
    feedbackType: 'admin_override',
    confidenceScore: 1.0,
    triggerCount: 1,
    createdBy: 'Expert Linguist Training',
    isActive: true,
    timestamp: Date.now()
  },
  {
    sourcePhrase: 'भगवान बिरसा मुंडा की जयंती',
    targetCorrection: 'धरती आबा भगवान बिरसा मुंडा जानम माहा',
    explanationOrReason: 'Birsa Munda Jayanti terminology rule.',
    feedbackType: 'admin_override',
    confidenceScore: 1.0,
    triggerCount: 1,
    createdBy: 'Expert Linguist Training',
    isActive: true,
    timestamp: Date.now()
  },
  {
    sourcePhrase: 'SCRIPT_POLICY_STRICT',
    targetCorrection: 'DEVANAGARI_SCRIPT_ONLY',
    explanationOrReason: 'Mandatory Administrative Rule: All Santali outputs MUST be rendered in Devanagari script. Ol Chiki, Bengali/Bangla, and Odia scripts are strictly prohibited under any circumstances.',
    feedbackType: 'admin_override',
    confidenceScore: 1.0,
    triggerCount: 1,
    createdBy: 'System Administrative Policy',
    isActive: true,
    timestamp: Date.now()
  },
  {
    sourcePhrase: 'नमस्ते',
    targetCorrection: 'जोहार',
    explanationOrReason: 'Standard Santali respectful greeting.',
    feedbackType: 'autonomous_learned',
    confidenceScore: 0.99,
    triggerCount: 1,
    createdBy: 'Linguistic Corpus Baseline',
    isActive: true,
    timestamp: Date.now()
  },
  {
    sourcePhrase: 'आप कैसे हैं',
    targetCorrection: 'चेकालेका मेनामा',
    explanationOrReason: 'Polite formal health inquiry in Santali.',
    feedbackType: 'autonomous_learned',
    confidenceScore: 0.98,
    triggerCount: 1,
    createdBy: 'Linguistic Corpus Baseline',
    isActive: true,
    timestamp: Date.now()
  }
];

class ContinualLinguisticHarnessStore {
  private rules: HarnessRule[] = [];
  private isInitialized = false;

  constructor() {
    this.loadFromLocalStorage();
  }

  private loadFromLocalStorage() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            this.rules = parsed;
            this.isInitialized = true;
            return;
          }
        }
      }
    } catch (err) {
      console.warn('Failed to load continual harness from localStorage:', err);
    }

    // Fallback to default rules
    this.rules = DEFAULT_HARNESS_RULES.map((r, i) => ({
      ...r,
      id: `default_${i}_${Date.now()}`
    }));
    this.saveToLocalStorage();
    this.isInitialized = true;
  }

  private saveToLocalStorage() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.rules));
      }
    } catch (err) {
      console.warn('Failed to save continual harness to localStorage:', err);
    }
  }

  /**
   * Syncs rules from Firestore `continual_harness` collection to keep distributed clients updated.
   */
  async syncFromFirestore(): Promise<HarnessRule[]> {
    try {
      if (!db) return this.getRules();
      const q = query(collection(db, 'continual_harness'), orderBy('timestamp', 'desc'), limit(100));
      const snapshot = await getDocs(q);
      const remoteRules: HarnessRule[] = [];
      
      snapshot.forEach(docSnap => {
        const data = docSnap.data();
        remoteRules.push({
          id: docSnap.id,
          sourcePhrase: data.source_phrase || '',
          targetCorrection: data.target_correction || '',
          explanationOrReason: data.explanation_or_reason || '',
          feedbackType: data.feedback_type || 'user_feedback',
          confidenceScore: data.confidence_score || 0.9,
          triggerCount: data.trigger_count || 1,
          createdBy: data.created_by || 'Anonymous User',
          isActive: data.is_active ?? true,
          timestamp: data.timestamp || Date.now()
        });
      });

      if (remoteRules.length > 0) {
        // Merge remote rules with local defaults without duplicating
        const existingIds = new Set(this.rules.map(r => r.id));
        remoteRules.forEach(rr => {
          if (!existingIds.has(rr.id)) {
            this.rules.unshift(rr);
          }
        });
        this.saveToLocalStorage();
      }
    } catch {
      // Silently fallback to local storage rules
    }
    return this.getRules();
  }

  /**
   * Add a new self-correction rule or feedback memory into the Continual Harness.
   */
  async addRule(ruleData: {
    sourcePhrase: string;
    targetCorrection: string;
    explanationOrReason: string;
    feedbackType?: 'user_feedback' | 'admin_override' | 'autonomous_learned';
    createdBy?: string;
  }): Promise<HarnessRule> {
    const newRule: HarnessRule = {
      id: `rule_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      sourcePhrase: ruleData.sourcePhrase.trim(),
      targetCorrection: ruleData.targetCorrection.trim(),
      explanationOrReason: ruleData.explanationOrReason.trim(),
      feedbackType: ruleData.feedbackType || 'user_feedback',
      confidenceScore: 0.95,
      triggerCount: 0,
      createdBy: ruleData.createdBy || auth?.currentUser?.email || 'User Feedback',
      isActive: true,
      timestamp: Date.now()
    };

    // Save locally
    this.rules.unshift(newRule);
    this.saveToLocalStorage();

    // Immediately register into both Translator (fastTM) and Dictionary (masterCorpusEngine)
    if (newRule.sourcePhrase && newRule.targetCorrection && newRule.sourcePhrase !== 'SCRIPT_POLICY_STRICT') {
      fastTM.registerAddedEntry({
        id: newRule.id,
        hindi: newRule.sourcePhrase,
        santali: newRule.targetCorrection,
        english: newRule.explanationOrReason || '',
        pos: 'Verified Override',
        category: 'Continual Learning Harness'
      });

      if (typeof window !== 'undefined') {
        fetch('/api/words/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            entries: [{
              id: newRule.id,
              hindi: newRule.sourcePhrase,
              santhali_devanagari: newRule.targetCorrection,
              english: newRule.explanationOrReason || '',
              pos: 'Verified Override',
              category: 'Continual Learning Harness'
            }]
          })
        }).catch(() => {});
      }
    }

    // Save to Firestore if authenticated with Firebase Auth
    try {
      if (db && auth?.currentUser) {
        const docRef = await addDocIdempotent(collection(db, 'continual_harness'), {
          source_phrase: newRule.sourcePhrase,
          target_correction: newRule.targetCorrection,
          explanation_or_reason: newRule.explanationOrReason,
          feedback_type: newRule.feedbackType,
          confidence_score: newRule.confidenceScore,
          trigger_count: newRule.triggerCount,
          created_by: newRule.createdBy,
          is_active: newRule.isActive,
          timestamp: newRule.timestamp
        });
        newRule.id = docRef.id;
        this.saveToLocalStorage();
      }
    } catch (err) {
      console.warn('Failed to persist harness rule to Firestore:', err);
    }

    return newRule;
  }

  /**
   * Retrieves all rules currently loaded in memory.
   */
  getRules(): HarnessRule[] {
    return this.rules;
  }

  /**
   * Toggle rule active status.
   */
  async toggleRuleActive(ruleId: string): Promise<boolean> {
    const idx = this.rules.findIndex(r => r.id === ruleId);
    if (idx !== -1) {
      this.rules[idx].isActive = !this.rules[idx].isActive;
      this.saveToLocalStorage();

      try {
        if (db && !ruleId.startsWith('default_')) {
          await updateDoc(doc(db, 'continual_harness', ruleId), {
            is_active: this.rules[idx].isActive
          });
        }
      } catch (e) {
        console.warn('Failed to update rule active state in Firestore:', e);
      }
      return this.rules[idx].isActive;
    }
    return false;
  }

  /**
   * Delete a rule.
   */
  async deleteRule(ruleId: string): Promise<void> {
    this.rules = this.rules.filter(r => r.id !== ruleId);
    this.saveToLocalStorage();

    try {
      if (db && !ruleId.startsWith('default_')) {
        await deleteDoc(doc(db, 'continual_harness', ruleId));
      }
    } catch (e) {
      console.warn('Failed to delete harness rule from Firestore:', e);
    }
  }

  /**
   * Evaluates input text against the harness rules and generates a context string to append
   * to system instructions for autonomous self-correction.
   */
  generateHarnessPromptContext(inputText: string): { contextPrompt: string; triggeredRules: HarnessRule[] } {
    if (!inputText) {
      return { contextPrompt: '', triggeredRules: [] };
    }

    const normInput = inputText.toLowerCase().trim();
    const activeRules = this.rules.filter(r => r.isActive);
    const triggeredRules: HarnessRule[] = [];

    activeRules.forEach(rule => {
      if (rule.sourcePhrase === 'SCRIPT_POLICY_STRICT') {
        triggeredRules.push(rule);
        return;
      }
      const normSource = rule.sourcePhrase.toLowerCase().trim();
      if (normSource && (normInput.includes(normSource) || normSource.includes(normInput))) {
        triggeredRules.push(rule);
        // Increment trigger count
        rule.triggerCount += 1;
      }
    });

    if (triggeredRules.length === 0) {
      return {
        contextPrompt: `\n🧠 CONTINUAL LINGUISTIC HARNESS MEMORY:\n- Script Constraint: All Santali text MUST be produced strictly in Devanagari script. Ol Chiki, Bengali/Bangla, and Odia scripts are strictly forbidden.\n- Autonomous Learning Status: Active (0 phrase-specific overrides triggered for this query).\n`,
        triggeredRules: []
      };
    }

    let contextPrompt = `\n━━━━━━━━━━━━━━━━━━━━━━━\n🧠 CONTINUAL LINGUISTIC HARNESS (SELF-CORRECTION MEMORY) - ENFORCE THE FOLLOWING ACTIVE LEARNED RULES:\n`;
    contextPrompt += `The translation engine has autonomously recalled the following user feedback & linguistic self-corrections relevant to this input:\n\n`;

    triggeredRules.forEach((rule, idx) => {
      if (rule.sourcePhrase === 'SCRIPT_POLICY_STRICT') return;
      contextPrompt += `${idx + 1}. [CORRECTION RULE] When input contains/means "${rule.sourcePhrase}" ➔ PREFER EXACT TRANSLATION: "${rule.targetCorrection}" (Script: Devanagari)\n   Linguistic Note: "${rule.explanationOrReason}" (Source: ${rule.createdBy})\n`;
    });

    contextPrompt += `\nSTRICT INSTRUCTION: Apply these self-correction rules to prevent repeating previous translation errors.\n`;

    this.saveToLocalStorage();

    return { contextPrompt, triggeredRules };
  }
}

export const continualHarness = new ContinualLinguisticHarnessStore();
