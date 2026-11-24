import { db, auth } from '../firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';

export interface Badge {
  id: string;
  title: string;
  description: string;
  icon: string;
  unlockedAt: number | null; // timestamp or null
}

export interface RewardState {
  xp: number;
  level: number;
  levelTitle: string;
  nextLevelXp: number;
  prevLevelXp: number;
  streak: number;
  lastActiveDate: string; // YYYY-MM-DD
  badges: Badge[];
  stats: {
    totalMessages: number;
    voiceMessages: number;
    searchQueries: number;
    santaliWordsLearned: number;
    translationsExecuted: number;
  };
}

export interface XpEvent {
  amount: number;
  reason: string;
  badgeUnlocked?: Badge;
  levelUp?: boolean;
  newLevel?: number;
  newTitle?: string;
}

const STORAGE_KEY = 'bhashadeep_miru_rewards_v1';

export const LEVEL_TIERS: Array<{ level: number; title: string; minXp: number }> = [
  { level: 1, title: 'संथाली शिक्षार्थी (Novice Learner)', minXp: 0 },
  { level: 2, title: 'जिज्ञासु अन्वेषक (Curious Explorer)', minXp: 120 },
  { level: 3, title: 'शब्द साधक (Word Practitioner)', minXp: 320 },
  { level: 4, title: 'भाषा दीप सारथी (Language Charioteer)', minXp: 650 },
  { level: 5, title: 'सांस्कृतिक सेतु (Cultural Ambassador)', minXp: 1100 },
  { level: 6, title: 'संथाली रत्न / भाषा गुरु (Language Master)', minXp: 1800 }
];

export const INITIAL_BADGES: Badge[] = [
  {
    id: 'first_step',
    title: 'पहला कदम',
    description: 'मि़रु से पहली बातचीत शुरू की',
    icon: '🌟',
    unlockedAt: null
  },
  {
    id: 'voice_master',
    title: 'वाक् साधक',
    description: 'माइक्रोफ़ोन से 5+ बार बोलकर सवाल पूछे',
    icon: '🎙️',
    unlockedAt: null
  },
  {
    id: 'streak_3',
    title: 'सतत अध्येता',
    description: 'लगातार 3 दिन सक्रिय रहने का स्ट्रीक',
    icon: '🔥',
    unlockedAt: null
  },
  {
    id: 'streak_7',
    title: 'दृढ़ संकल्पी',
    description: 'लगातार 7 दिन सीखने का अटूट स्ट्रीक',
    icon: '⚡',
    unlockedAt: null
  },
  {
    id: 'lexicon_ally',
    title: 'शब्दकोश मित्र',
    description: 'शब्दों के अर्थ व व्याकरण के 5+ नियम सीखे',
    icon: '📖',
    unlockedAt: null
  },
  {
    id: 'heritage_scholar',
    title: 'झारखण्ड धरोहर',
    description: 'झारखण्ड व संथाली सांस्कृतिक धरोहर पर संवाद किया',
    icon: '🏛️',
    unlockedAt: null
  },
  {
    id: 'curious_mind',
    title: 'ज्ञान पिपासु',
    description: 'सर्च व सामान्य ज्ञान के 10+ सवाल पूछे',
    icon: '💡',
    unlockedAt: null
  },
  {
    id: 'translator_hero',
    title: 'अनुवाद सारथी',
    description: 'मि़रु के माध्यम से सीधे अनुवाद संचालित किया',
    icon: '🔄',
    unlockedAt: null
  }
];

function calculateLevel(xp: number): { level: number; title: string; minXp: number; nextMinXp: number } {
  let currentTier = LEVEL_TIERS[0];
  let nextTier = LEVEL_TIERS[1];

  for (let i = 0; i < LEVEL_TIERS.length; i++) {
    if (xp >= LEVEL_TIERS[i].minXp) {
      currentTier = LEVEL_TIERS[i];
      nextTier = LEVEL_TIERS[i + 1] || { level: currentTier.level + 1, title: currentTier.title, minXp: currentTier.minXp + 1000 };
    }
  }

  return {
    level: currentTier.level,
    title: currentTier.title,
    minXp: currentTier.minXp,
    nextMinXp: nextTier.minXp
  };
}

function getTodayString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getYesterdayString(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

class MiruRewardSystem {
  private state: RewardState;
  private listeners: Array<(state: RewardState, event?: XpEvent) => void> = [];

  constructor() {
    this.state = this.loadState();
    this.checkDailyStreak();
  }

  private loadState(): RewardState {
    if (typeof window === 'undefined') {
      return this.getInitialState();
    }
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        // Merge missing badges
        const mergedBadges = INITIAL_BADGES.map(ib => {
          const found = (parsed.badges || []).find((b: Badge) => b.id === ib.id);
          return found ? { ...ib, unlockedAt: found.unlockedAt } : ib;
        });
        const lvl = calculateLevel(parsed.xp || 0);
        return {
          xp: parsed.xp || 0,
          level: lvl.level,
          levelTitle: lvl.title,
          nextLevelXp: lvl.nextMinXp,
          prevLevelXp: lvl.minXp,
          streak: parsed.streak || 1,
          lastActiveDate: parsed.lastActiveDate || getTodayString(),
          badges: mergedBadges,
          stats: {
            totalMessages: parsed.stats?.totalMessages || 0,
            voiceMessages: parsed.stats?.voiceMessages || 0,
            searchQueries: parsed.stats?.searchQueries || 0,
            santaliWordsLearned: parsed.stats?.santaliWordsLearned || 0,
            translationsExecuted: parsed.stats?.translationsExecuted || 0
          }
        };
      }
    } catch (e) {
      console.warn('Failed to parse Miru rewards state:', e);
    }
    return this.getInitialState();
  }

  private getInitialState(): RewardState {
    const lvl = calculateLevel(0);
    return {
      xp: 0,
      level: lvl.level,
      levelTitle: lvl.title,
      nextLevelXp: lvl.nextMinXp,
      prevLevelXp: lvl.minXp,
      streak: 1,
      lastActiveDate: getTodayString(),
      badges: INITIAL_BADGES,
      stats: {
        totalMessages: 0,
        voiceMessages: 0,
        searchQueries: 0,
        santaliWordsLearned: 0,
        translationsExecuted: 0
      }
    };
  }

  private saveState(event?: XpEvent): void {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      } catch (e) {
        console.warn('Failed to save Miru rewards state:', e);
      }
    }
    this.listeners.forEach(fn => fn(this.state, event));
  }

  private checkDailyStreak(): void {
    const today = getTodayString();
    const yesterday = getYesterdayString();

    if (this.state.lastActiveDate === today) {
      // Already recorded today
      return;
    }

    if (this.state.lastActiveDate === yesterday) {
      // Continued streak!
      this.state.streak += 1;
      this.state.lastActiveDate = today;
      this.state.xp += 25; // Streak bonus XP!
    } else {
      // Broken streak, restart
      this.state.streak = 1;
      this.state.lastActiveDate = today;
    }

    this.checkBadges();
    this.saveState();
  }

  public getState(): RewardState {
    return { ...this.state };
  }

  public subscribe(fn: (state: RewardState, event?: XpEvent) => void): () => void {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter(l => l !== fn);
    };
  }

  public addXp(amount: number, reason: string): XpEvent {
    const oldLevel = this.state.level;
    this.state.xp += amount;

    const lvl = calculateLevel(this.state.xp);
    const levelUp = lvl.level > oldLevel;
    this.state.level = lvl.level;
    this.state.levelTitle = lvl.title;
    this.state.prevLevelXp = lvl.minXp;
    this.state.nextLevelXp = lvl.nextMinXp;

    const unlockedBadge = this.checkBadges();

    const event: XpEvent = {
      amount,
      reason,
      levelUp,
      newLevel: lvl.level,
      newTitle: lvl.title,
      badgeUnlocked: unlockedBadge || undefined
    };

    this.saveState(event);
    return event;
  }

  private checkBadges(): Badge | null {
    let newlyUnlocked: Badge | null = null;
    const now = Date.now();

    const tryUnlock = (badgeId: string) => {
      const b = this.state.badges.find(x => x.id === badgeId);
      if (b && !b.unlockedAt) {
        b.unlockedAt = now;
        newlyUnlocked = b;
      }
    };

    if (this.state.stats.totalMessages >= 1) tryUnlock('first_step');
    if (this.state.stats.voiceMessages >= 5) tryUnlock('voice_master');
    if (this.state.streak >= 3) tryUnlock('streak_3');
    if (this.state.streak >= 7) tryUnlock('streak_7');
    if (this.state.stats.santaliWordsLearned >= 5) tryUnlock('lexicon_ally');
    if (this.state.stats.searchQueries >= 5) tryUnlock('curious_mind');
    if (this.state.stats.translationsExecuted >= 3) tryUnlock('translator_hero');

    return newlyUnlocked;
  }

  public recordInteraction(type: 'chat' | 'voice' | 'search' | 'santali' | 'translate'): XpEvent {
    let xpGain = 10;
    let reason = 'बातचीत व जिज्ञासा';

    if (type === 'chat') {
      this.state.stats.totalMessages += 1;
      xpGain = 10;
      reason = '💬 मि़रु से संवाद (+10 XP)';
    } else if (type === 'voice') {
      this.state.stats.totalMessages += 1;
      this.state.stats.voiceMessages += 1;
      xpGain = 20;
      reason = '🎙️ आवाज़ से संवाद (+20 XP)';
    } else if (type === 'search') {
      this.state.stats.searchQueries += 1;
      xpGain = 15;
      reason = '🔍 ज्ञान व तथ्य खोज (+15 XP)';
    } else if (type === 'santali') {
      this.state.stats.santaliWordsLearned += 1;
      xpGain = 25;
      reason = '📖 संथाली भाषा अध्ययन (+25 XP)';
    } else if (type === 'translate') {
      this.state.stats.translationsExecuted += 1;
      xpGain = 20;
      reason = '🔄 अनुवाद संचालन (+20 XP)';
    }

    return this.addXp(xpGain, reason);
  }

  /**
   * Syncs user rewards to Firebase Firestore for authenticated users
   */
  public async syncToFirebase(userId?: string): Promise<void> {
    if (!userId || !db || !auth?.currentUser || auth.currentUser.uid !== userId) return;
    try {
      const ref = doc(db, 'users', userId, 'rewards', 'miru');
      await setDoc(ref, {
        xp: this.state.xp,
        level: this.state.level,
        levelTitle: this.state.levelTitle,
        streak: this.state.streak,
        lastActiveDate: this.state.lastActiveDate,
        stats: this.state.stats,
        badges: this.state.badges,
        updatedAt: Date.now()
      }, { merge: true });
    } catch {
      // Silently fallback to localStorage
    }
  }

  /**
   * Loads user rewards from Firebase Firestore if available
   */
  public async loadFromFirebase(userId?: string): Promise<void> {
    if (!userId || !db || !auth?.currentUser || auth.currentUser.uid !== userId) return;
    try {
      const ref = doc(db, 'users', userId, 'rewards', 'miru');
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const data = snap.data();
        if (data && (data.xp || 0) > this.state.xp) {
          const lvl = calculateLevel(data.xp);
          this.state.xp = data.xp;
          this.state.level = lvl.level;
          this.state.levelTitle = lvl.title;
          this.state.nextLevelXp = lvl.nextMinXp;
          this.state.prevLevelXp = lvl.minXp;
          this.state.streak = data.streak || this.state.streak;
          if (data.badges) {
            this.state.badges = data.badges;
          }
          if (data.stats) {
            this.state.stats = data.stats;
          }
          this.saveState();
        }
      }
    } catch {
      // Silently fallback to localStorage
    }
  }
}

export const miruRewardSystem = new MiruRewardSystem();
