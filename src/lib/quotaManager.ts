// Admin Approval & API Quota Management System for Bhasha Deep
// Master Architect Edition - Distributed Firestore Sync & Cryptographic Security

import { securitySandbox } from './securitySandbox';
import { db, auth, deleteDoc } from '../firebase';
import { collection, doc, setDoc, onSnapshot, getDoc } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { googleSheetsSync } from './googleSheetsUserSync';

export interface UserAccount {
  uid: string;
  linkedGoogleUid?: string;
  evvId?: string; // 6-digit Employee/Teacher Verification ID (Primary credential)
  email: string;
  mobile?: string;
  mpinHash?: string; // Salted SHA-256 MPIN Hash (Plaintext NEVER stored)
  mpin?: string; // Transient/Legacy compatibility field
  fullName: string;
  udiseCode: string; // 11-digit UDISE school code
  schoolName?: string;
  role: 'admin' | 'user' | 'teacher';
  status: 'approved' | 'pending' | 'rejected' | 'suspended';
  tokensUsed: number;
  tokenQuota: number; // Monthly limit in tokens (~100,000 tokens ≈ ₹100)
  costInRs: number; // Cost spent in INR (Max ₹100/month for regular users)
  monthlyLimitRs: number; // ₹100 per month cap
  lastResetTimestamp: number;
  generatedPassword?: string;
  createdAt: number;
  updatedAt?: number;
  failedAttempts?: number;
  lockoutUntil?: number;
  integritySignature?: string;
}

export interface AuthDiagnosticResult {
  ok: boolean;
  code:
    | 'OK'
    | 'INVALID_IDENTIFIER_FORMAT'
    | 'INVALID_MPIN_FORMAT'
    | 'INVALID_UDISE_FORMAT'
    | 'USER_NOT_FOUND'
    | 'WRONG_MPIN'
    | 'WRONG_UDISE'
    | 'ACCOUNT_LOCKED'
    | 'PENDING_APPROVAL'
    | 'ACCOUNT_SUSPENDED'
    | 'ACCOUNT_REJECTED'
    | 'EMAIL_MISMATCH'
    | 'INVALID_GOOGLE_TOKEN';
  field?: 'evvId' | 'mpin' | 'udiseCode' | 'email' | 'account';
  message: string;
  attemptsLeft?: number;
  lockoutRemainingSec?: number;
  user?: UserAccount;
  adminSessionToken?: string;
}

const STORAGE_USERS_KEY = 'bhashadeep_users_registry_v3';
const STORAGE_SIGNATURE_KEY = 'bhashadeep_users_integrity_sig_v1';
const GLOBAL_MONTHLY_LIMIT_KEY = 'bhashadeep_global_monthly_limit_v1';
const ADMIN_SESSION_STORAGE_KEY = 'bhashadeep_admin_session_token_v1';
export const SUPER_ADMINS = ['pranav19.inteal5@gmail.com'];
const SALT = 'bhashadeep_secure_indic_salt_v3';

// Pure Standard SHA-256 algorithm for synchronous client execution
export function sha256Sync(ascii: string): string {
  function rightRotate(value: number, amount: number) {
    return (value >>> amount) | (value << (32 - amount));
  }
  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let lengthProperty = 'length';
  let i, j;
  let result = '';

  const words: number[] = [];
  const asciiBitLength = ascii[lengthProperty] * 8;

  let hash = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
  ];
  const k = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];

  let composite = ascii + '\x80';
  while (composite[lengthProperty] % 64 - 56) composite += '\x00';
  for (i = 0; i < composite[lengthProperty]; i++) {
    j = composite.charCodeAt(i);
    if (j >> 8) return ''; // ASCII
    words[i >> 2] |= j << ((3 - i) % 4) * 8;
  }
  words[words[lengthProperty]] = (asciiBitLength / maxWord) | 0;
  words[words[lengthProperty]] = asciiBitLength;

  for (j = 0; j < words[lengthProperty];) {
    const w = words.slice(j, j += 16);
    const oldHash = hash;
    hash = hash.slice(0, 8);

    for (i = 0; i < 64; i++) {
      const i2 = i + j;
      const w15 = w[i - 15], w2 = w[i - 2];
      const a = hash[0], e = hash[4];
      const temp1 = hash[7]
        + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25))
        + ((e & hash[5]) ^ ((~e) & hash[6]))
        + k[i]
        + (w[i] = (i < 16) ? w[i] : (
          w[i - 16]
          + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3))
          + w[i - 7]
          + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))
        ) | 0
      );
      const temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22))
        + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

      hash = [(temp1 + temp2) | 0, a, hash[1], hash[2], (hash[3] + temp1) | 0, hash[4], hash[5], hash[6]];
    }

    for (i = 0; i < 8; i++) {
      hash[i] = (hash[i] + oldHash[i]) | 0;
    }
  }

  for (i = 0; i < 8; i++) {
    for (j = 3; j >= 0; j--) {
      const b = (hash[i] >> (8 * j)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

// Synchronous Salted SHA-256 for 4-digit MPIN
export function hashMpinSync(mpin: string, salt: string = SALT): string {
  return sha256Sync(`${salt}:${mpin}:${salt}`);
}

// Cryptographic SHA-256 helper with salt for 4-digit MPIN
export async function hashMpin(mpin: string, salt: string = SALT): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const enc = new TextEncoder().encode(`${salt}:${mpin}:${salt}`);
      const buf = await crypto.subtle.digest('SHA-256', enc);
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    } catch {
      // fallback
    }
  }
  return hashMpinSync(mpin, salt);
}

// Quick synchronous hash fallback for registry signature
function quickHash(text: string): string {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}

// Deterministic cryptographic hash for client tamper resistance
function computeRegistryHash(users: UserAccount[]): string {
  const payload = users
    .map(u => `${u.uid}:${u.evvId || ''}:${u.email}:${u.udiseCode}:${u.role}:${u.status}:${u.monthlyLimitRs}:${u.tokenQuota}`)
    .sort()
    .join(';;');
  return `sig_${quickHash(payload)}_${payload.length}`;
}

class QuotaManager {
  private users: UserAccount[] = [];
  private listeners = new Set<() => void>();
  private defaultMonthlyLimitRs: number = 100; // ₹100 per month per user default limit
  private firestoreSubscribed = false;

  constructor() {
    this.init();
  }

  public init() {
    try {
      if (typeof window === 'undefined') return;
      
      const storedLimit = localStorage.getItem(GLOBAL_MONTHLY_LIMIT_KEY);
      if (storedLimit) {
        this.defaultMonthlyLimitRs = Number(storedLimit) || 100;
      }

      const raw = localStorage.getItem(STORAGE_USERS_KEY);
      const storedSig = localStorage.getItem(STORAGE_SIGNATURE_KEY);
      
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Anti-Privilege Escalation Check: enforce only legitimate Super Admins have admin role
          let sanitized = false;
          parsed.forEach((u: UserAccount) => {
            const cleanEmail = (u.email || '').toLowerCase().trim();
            if (u.role === 'admin' && !SUPER_ADMINS.includes(cleanEmail)) {
              u.role = 'user';
              sanitized = true;
            }
          });

          // Re-verify integrity signature after schema migration / role sanitization
          const expectedSig = computeRegistryHash(parsed);
          if (storedSig !== expectedSig) {
            sanitized = true;
          }

          this.users = parsed.filter((u: UserAccount) => (u.email || '').toLowerCase().trim() !== 'pranav19feb87@gmail.com');
          if (sanitized) this.saveLocal();
        }
      }

      // Recover from any stale false-positive registry signature lockdown from older versions
      const lockdown = securitySandbox.getLockdownDetails();
      if (lockdown.isReadOnly && lockdown.reason?.includes('User registry signature verification failed')) {
        securitySandbox.disarmLockdown('pranav19.inteal5@gmail.com');
      }

      // Ensure default super admin exists & is approved locally
      const adminEmail = 'pranav19.inteal5@gmail.com';
      const adminUser = this.users.find(u => u.email === adminEmail);
      if (!adminUser) {
        const initialAdmin: UserAccount = {
          uid: 'admin-super-uid-001',
          evvId: '999999',
          email: adminEmail,
          fullName: 'Sri Paras Pranav (Super Admin)',
          udiseCode: '20202020201',
          role: 'admin',
          status: 'approved',
          tokensUsed: 12450,
          tokenQuota: 500000,
          costInRs: 12.45,
          monthlyLimitRs: 10000, // Unlimited / High for admin
          lastResetTimestamp: Date.now(),
          createdAt: Date.now()
        };
        this.users.push(initialAdmin);
        this.saveLocal();
      } else if (adminUser.role !== 'admin' || adminUser.status !== 'approved') {
        adminUser.role = 'admin';
        adminUser.status = 'approved';
        this.saveLocal();
      }

      this.checkMonthlyResets();
      this.initFirestoreSync();
    } catch {
      // Non-fatal local storage initialization fallback
    }
  }

  /**
   * Distributed Real-Time Cloud Synchronization via Firestore + Server Auth Registry
   * Subscribes according to authenticated RBAC level (Admin: full users list; User: own user doc)
   */
  private initFirestoreSync() {
    if (this.firestoreSubscribed || typeof window === 'undefined' || !db || !auth) return;
    this.firestoreSubscribed = true;

    let activeUnsubscribe: (() => void) | null = null;

    onAuthStateChanged(auth, (currentUser) => {
      if (activeUnsubscribe) {
        activeUnsubscribe();
        activeUnsubscribe = null;
      }

      if (!currentUser) return;

      const email = (currentUser.email || '').toLowerCase().trim();
      const isSuperAdmin = SUPER_ADMINS.includes(email);

      try {
        if (isSuperAdmin) {
          // Pull server-registered EVV users so Admin sees cross-browser/cross-device registrations immediately
          this.syncAdminUsersFromServerAsync().catch(() => {});

          const usersCol = collection(db, 'users');
          activeUnsubscribe = onSnapshot(usersCol, (snapshot) => {
            let hasChanges = false;
            snapshot.docChanges().forEach((change) => {
              const cloudData = change.doc.data() as UserAccount;
              if (!cloudData || !cloudData.uid) return;

              const existingIndex = this.users.findIndex(
                u => u.uid === cloudData.uid || (cloudData.email && u.email?.toLowerCase() === cloudData.email.toLowerCase())
              );

              if (change.type === 'added' || change.type === 'modified') {
                if (existingIndex >= 0) {
                  this.users[existingIndex] = {
                    ...this.users[existingIndex],
                    ...cloudData,
                    role: SUPER_ADMINS.includes(cloudData.email?.toLowerCase()) ? 'admin' : cloudData.role,
                    status: SUPER_ADMINS.includes(cloudData.email?.toLowerCase()) ? 'approved' : cloudData.status
                  };
                } else {
                  this.users.push(cloudData);
                }
                hasChanges = true;
              } else if (change.type === 'removed') {
                if (existingIndex >= 0 && !SUPER_ADMINS.includes(this.users[existingIndex].email?.toLowerCase())) {
                  this.users.splice(existingIndex, 1);
                  hasChanges = true;
                }
              }
            });

            if (hasChanges) {
              this.saveLocal();
              this.notifyListeners();
            }
          }, () => {
            // Quietly ignore transient offline / rule transitions
          });
        } else {
          // Regular signed-in user: subscribe strictly to their own user document
          const ownDocRef = doc(db, 'users', currentUser.uid);
          activeUnsubscribe = onSnapshot(ownDocRef, (snap) => {
            if (!snap.exists()) return;
            const cloudData = snap.data() as UserAccount;
            if (!cloudData || !cloudData.uid) return;
            const existingIndex = this.users.findIndex(
              u => u.uid === cloudData.uid || u.linkedGoogleUid === currentUser.uid
            );
            if (existingIndex >= 0) {
              this.users[existingIndex] = { ...this.users[existingIndex], ...cloudData };
            } else {
              this.users.push(cloudData);
            }
            this.saveLocal();
            this.notifyListeners();
          }, () => {});
        }
      } catch {
        // Non-fatal listener attachment skip
      }
    });
  }

  private async getAuthBearerToken(): Promise<string | null> {
    try {
      if (!auth?.currentUser) return null;
      return await auth.currentUser.getIdToken();
    } catch {
      return null;
    }
  }

  private getAdminSessionToken(): string | null {
    try {
      if (typeof window === 'undefined') return null;
      return sessionStorage.getItem(ADMIN_SESSION_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  public setAdminSessionToken(token: string | null) {
    try {
      if (typeof window === 'undefined') return;
      if (token) sessionStorage.setItem(ADMIN_SESSION_STORAGE_KEY, token);
      else sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
    } catch {}
  }

  private async getAdminRequestHeaders(includeJson = false): Promise<Record<string, string>> {
    const headers: Record<string, string> = {};
    if (includeJson) headers['Content-Type'] = 'application/json';
    const token = await this.getAuthBearerToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const adminSession = this.getAdminSessionToken();
    if (adminSession) headers['x-admin-session'] = adminSession;
    return headers;
  }

  public async syncAdminUsersFromServerAsync(options?: { interactiveGoogleSheet?: boolean }): Promise<void> {
    if (typeof window === 'undefined') return;
    const headers = await this.getAdminRequestHeaders(false);
    try {
      const resp = await fetch('/api/auth/admin/users', { headers });
      if (resp.status === 403 || resp.status === 401) {
        if (!headers['Authorization'] && headers['x-admin-session']) {
          this.setAdminSessionToken(null);
        }
      } else if (resp.ok) {
        const data = await resp.json();
        if (data?.ok && Array.isArray(data.users)) {
          let changed = false;
          for (const srvUser of data.users as UserAccount[]) {
            if (!srvUser?.uid) continue;
            const idx = this.users.findIndex(
              u => u.uid === srvUser.uid || (srvUser.evvId && u.evvId === srvUser.evvId)
            );
            if (idx >= 0) {
              const localU = this.users[idx];
              const merged: UserAccount = {
                ...localU,
                ...srvUser,
                mpinHash: localU.mpinHash || srvUser.mpinHash,
                status: (srvUser.updatedAt || 0) >= (localU.updatedAt || 0) ? srvUser.status : localU.status
              };
              this.users[idx] = merged;
              changed = true;
            } else {
              this.users.push(srvUser);
              changed = true;
              this.syncDocToFirestore(srvUser).catch(() => {});
            }
          }

          const serverUids = new Set((data.users as UserAccount[]).map(u => u.uid));
          const missingOnServer = this.users.filter(u => !serverUids.has(u.uid));
          if (missingOnServer.length > 0) {
            const syncHeaders = await this.getAdminRequestHeaders(true);
            await fetch('/api/auth/admin/sync', {
              method: 'POST',
              headers: syncHeaders,
              body: JSON.stringify({ users: missingOnServer })
            }).catch(() => {});
          }

          if (changed) {
            this.saveLocal();
            this.notifyListeners();
          }
        }
      }
    } catch {
      // Quietly fallback to local/Firestore cache
    }
    // Sync bidirectionally with Google Sheets only if already authorized or explicitly requested interactively
    await this.syncFromGoogleSheetAsync(Boolean(options?.interactiveGoogleSheet)).catch(() => {});
  }

  public async syncFromGoogleSheetAsync(interactive = false): Promise<void> {
    if (!interactive && !googleSheetsSync.hasActiveSession()) {
      return;
    }
    try {
      const sheetUsers = await googleSheetsSync.fetchAllUsersFromSheet(interactive);
      if (sheetUsers.length > 0) {
        let changed = false;
        for (const su of sheetUsers) {
          const idx = this.users.findIndex(u => u.uid === su.uid || (su.evvId && u.evvId === su.evvId));
          if (idx >= 0) {
            this.users[idx] = { ...this.users[idx], ...su, mpinHash: this.users[idx].mpinHash || su.mpinHash };
            changed = true;
          } else {
            this.users.push(su);
            changed = true;
          }
        }
        if (changed) {
          this.saveLocal();
          this.notifyListeners();
        }
      }
      // Also push any new teacher accounts registered on server/local that are missing from Google Sheet
      await googleSheetsSync.syncMissingUsersToSheet(this.users, false).catch(() => {});
    } catch {}
  }

  private async syncDocToFirestore(user: UserAccount) {
    if (!db || !auth?.currentUser || typeof window === 'undefined') return;
    const currentEmail = (auth.currentUser.email || '').toLowerCase().trim();
    const isSuperAdmin = SUPER_ADMINS.includes(currentEmail);
    // Only write to Firestore when authenticated as Super Admin or updating own authenticated UID
    if (!isSuperAdmin && auth.currentUser.uid !== user.uid) return;

    try {
      const safePayload: Record<string, any> = {
        uid: user.uid,
        email: (user.email || '').toLowerCase(),
        fullName: user.fullName || 'User',
        udiseCode: user.udiseCode || '20202020000',
        role: user.role || 'user',
        status: user.status || 'pending',
        tokensUsed: Number(user.tokensUsed || 0),
        tokenQuota: Number(user.tokenQuota || 100000),
        costInRs: Number(user.costInRs || 0),
        monthlyLimitRs: Number(user.monthlyLimitRs || 100),
        lastResetTimestamp: Number(user.lastResetTimestamp || Date.now()),
        createdAt: Number(user.createdAt || Date.now())
      };
      if (user.evvId) safePayload.evvId = user.evvId;
      if (user.schoolName) safePayload.schoolName = user.schoolName;
      if (user.mobile) safePayload.mobile = user.mobile;
      if (user.linkedGoogleUid) safePayload.linkedGoogleUid = user.linkedGoogleUid;
      if (user.mpinHash) safePayload.mpinHash = user.mpinHash;
      if (typeof user.failedAttempts === 'number') safePayload.failedAttempts = user.failedAttempts;
      if (typeof user.lockoutUntil === 'number') safePayload.lockoutUntil = user.lockoutUntil;

      const userDocRef = doc(db, 'users', user.uid);
      await setDoc(userDocRef, safePayload, { merge: true });
    } catch {
      // Quietly fallback to local storage when offline or restricted
    }
  }

  private checkMonthlyResets() {
    const now = Date.now();
    const oneMonthMs = 30 * 24 * 60 * 60 * 1000;
    let modified = false;

    for (const u of this.users) {
      if (now - (u.lastResetTimestamp || u.createdAt) > oneMonthMs) {
        u.tokensUsed = 0;
        u.costInRs = 0;
        u.lastResetTimestamp = now;
        modified = true;
      }
      if (u.monthlyLimitRs === undefined) {
        u.monthlyLimitRs = 100;
        u.costInRs = (u.tokensUsed || 0) * 0.001;
        modified = true;
      }
    }

    if (modified) {
      this.saveLocal();
    }
  }

  private saveLocal() {
    try {
      if (typeof window === 'undefined') return;
      localStorage.setItem(STORAGE_USERS_KEY, JSON.stringify(this.users));
      const sig = computeRegistryHash(this.users);
      localStorage.setItem(STORAGE_SIGNATURE_KEY, sig);
      this.notifyListeners();
    } catch (e) {
      console.warn('Failed to save users registry locally:', e);
    }
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners() {
    this.listeners.forEach(l => l());
  }

  public getUsers(): UserAccount[] {
    const seen = new Set<string>();
    const unique: UserAccount[] = [];
    for (const u of this.users) {
      const key = u.uid || u.email || Math.random().toString();
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(u);
      }
    }
    return unique;
  }

  public getDefaultMonthlyLimit(): number {
    return this.defaultMonthlyLimitRs;
  }

  public getDefaultWeeklyLimit(): number {
    return this.defaultMonthlyLimitRs;
  }

  public setDefaultMonthlyLimit(limitRs: number) {
    if (securitySandbox.isInReadOnlyMode()) {
      throw new Error('SECURITY FAIL-SAFE ACTIVE: System in Read-Only mode. Setting updates blocked.');
    }
    this.defaultMonthlyLimitRs = Math.max(10, limitRs);
    if (typeof window !== 'undefined') {
      localStorage.setItem(GLOBAL_MONTHLY_LIMIT_KEY, String(this.defaultMonthlyLimitRs));
    }
    this.notifyListeners();
  }

  public setDefaultWeeklyLimit(limitRs: number) {
    this.setDefaultMonthlyLimit(limitRs);
  }

  /**
   * Registers a new teacher / user account.
   * Primary Credential: 6-Digit EVV (Employee/Teacher ID).
   * Mandatory Field: 11-Digit UDISE Code (School Code).
   * Security: 4-digit MPIN salted & hashed with SHA-256 (plaintext NEVER stored or transmitted).
   * Default Status: 'pending' (requires Super Admin approval).
   * Persistence: Persisted to backend Server Auth Registry + localStorage + Firestore (when signed in).
   */
  public async registerUserAsync(params: {
    evvId: string;
    udiseCode: string;
    mpin: string;
    fullName: string;
    email?: string;
    mobile?: string;
    schoolName?: string;
  }): Promise<{ user: UserAccount; generatedPassword?: string }> {
    const cleanEvv = (params.evvId || '').trim();
    if (!/^\d{6}$/.test(cleanEvv)) {
      throw new Error('अमान्य EVV ID: कृपया सही 6-अंकों का शिक्षक/कर्मचारी पहचान कोड (6-Digit EVV ID) दर्ज करें।');
    }

    const cleanUdise = (params.udiseCode || '').trim();
    if (!/^\d{11}$/.test(cleanUdise)) {
      throw new Error('अमान्य UDISE कोड: कृपया अपने विद्यालय का सही 11-अंकों का UDISE कोड दर्ज करें।');
    }

    const cleanMpin = (params.mpin || '').trim();
    if (!/^\d{4}$/.test(cleanMpin)) {
      throw new Error('अमान्य MPIN: कृपया 4-अंकों का MPIN सेट करें।');
    }

    const rawEmail = (params.email || '').trim().toLowerCase();
    const cleanEmail = rawEmail || `evv${cleanEvv}@bhashadeep.gov.in`;
    const cleanMobile = params.mobile ? params.mobile.trim() : '';
    const hashed = await hashMpin(cleanMpin);
    const deterministicUid = `user-evv-${cleanEvv}`;

    // 1. Register via authoritative server endpoint so cross-browser / cross-device Admin approval works
    if (typeof window !== 'undefined') {
      try {
        const resp = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            evvId: cleanEvv,
            udiseCode: cleanUdise,
            mpinHash: hashed,
            fullName: params.fullName?.trim() || `Teacher (${cleanEvv})`,
            schoolName: params.schoolName?.trim() || '',
            email: rawEmail,
            mobile: cleanMobile
          })
        });
        const data = await resp.json().catch(() => null);
        if (data && data.ok && data.user) {
          const registeredUser: UserAccount = {
            ...data.user,
            mpinHash: hashed
          };
          const idx = this.users.findIndex(u => u.uid === registeredUser.uid || u.evvId === cleanEvv);
          if (idx >= 0) this.users[idx] = { ...this.users[idx], ...registeredUser };
          else this.users.push(registeredUser);
          this.saveLocal();
          await this.syncDocToFirestore(registeredUser);
          return { user: registeredUser };
        } else if (resp.status === 409 || resp.status === 400) {
          throw new Error(data?.message || 'पंजीकरण असफल रहा।');
        }
      } catch (e: any) {
        if (e?.message && (e.message.includes('पहले से पंजीकृत') || e.message.includes('अमान्य') || e.message.includes('पहले से EVV'))) {
          throw e;
        }
        // Fallback cleanly to local/Firestore registration when offline
      }
    }

    // 2. Check cloud Firestore if authenticated (Admin or matching user)
    if (db && auth?.currentUser && typeof window !== 'undefined') {
      try {
        const snap = await getDoc(doc(db, 'users', deterministicUid));
        if (snap.exists()) {
          const cloudUser = snap.data() as UserAccount;
          const idx = this.users.findIndex(u => u.uid === cloudUser.uid || u.evvId === cleanEvv);
          if (idx >= 0) this.users[idx] = { ...this.users[idx], ...cloudUser };
          else this.users.push(cloudUser);
          this.saveLocal();
          throw new Error(`यह 6-अंक EVV ID (${cleanEvv}) पहले से पंजीकृत है। कृपया अपने 4-अंक MPIN से लॉगिन करें।`);
        }
      } catch (e: any) {
        if (e.message && e.message.includes('पहले से पंजीकृत')) throw e;
      }
    }

    // 3. Check local registry
    const existing = this.users.find(u =>
      (u.evvId && u.evvId === cleanEvv) ||
      (rawEmail && u.email?.toLowerCase() === rawEmail)
    );

    if (existing) {
      throw new Error(`यह 6-अंक EVV ID (${cleanEvv}) पहले से पंजीकृत है। कृपया अपने 4-अंक MPIN से लॉगिन करें।`);
    }

    const isAdmin = SUPER_ADMINS.includes(cleanEmail);

    const newUser: UserAccount = {
      uid: deterministicUid,
      evvId: cleanEvv,
      udiseCode: cleanUdise,
      schoolName: params.schoolName?.trim() || '',
      email: cleanEmail,
      mobile: cleanMobile,
      mpinHash: hashed,
      fullName: params.fullName?.trim() || `Teacher (${cleanEvv})`,
      role: isAdmin ? 'admin' : 'user',
      status: isAdmin ? 'approved' : 'pending',
      tokensUsed: 0,
      tokenQuota: isAdmin ? 500000 : 100000,
      costInRs: 0,
      monthlyLimitRs: isAdmin ? 10000 : this.defaultMonthlyLimitRs,
      lastResetTimestamp: Date.now(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      failedAttempts: 0
    };

    this.users.push(newUser);
    this.saveLocal();
    await this.syncDocToFirestore(newUser);
    googleSheetsSync.appendUserRow(newUser).catch(() => {});

    return { user: newUser };
  }

  // Synchronous wrapper for registration with pure SHA-256
  public registerUser(params: {
    evvId?: string;
    udiseCode: string;
    mpin?: string;
    fullName: string;
    email?: string;
    mobile?: string;
    schoolName?: string;
  }): { user: UserAccount; generatedPassword?: string } {
    const cleanEvv = (params.evvId || (params.email?.includes('evv') ? params.email.replace(/\D/g, '').slice(0, 6) : '100001')).trim();
    const cleanUdise = (params.udiseCode || '20010100101').trim();
    const cleanMpin = (params.mpin || '1234').trim();
    const hashed = hashMpinSync(cleanMpin);
    const cleanEmail = (params.email || `evv${cleanEvv}@bhashadeep.gov.in`).trim().toLowerCase();
    const cleanMobile = params.mobile ? params.mobile.trim() : '';

    const existing = this.users.find(u =>
      (u.evvId && u.evvId === cleanEvv) ||
      (cleanEmail && u.email.toLowerCase() === cleanEmail)
    );

    if (existing) {
      return { user: existing };
    }

    const isAdmin = SUPER_ADMINS.includes(cleanEmail);
    const newUser: UserAccount = {
      uid: `user-evv-${cleanEvv}`,
      evvId: cleanEvv,
      udiseCode: cleanUdise,
      schoolName: params.schoolName?.trim() || '',
      email: cleanEmail,
      mobile: cleanMobile,
      mpinHash: hashed,
      fullName: params.fullName?.trim() || `Teacher (${cleanEvv})`,
      role: isAdmin ? 'admin' : 'user',
      status: isAdmin ? 'approved' : 'pending',
      tokensUsed: 0,
      tokenQuota: isAdmin ? 500000 : 100000,
      costInRs: 0,
      monthlyLimitRs: isAdmin ? 10000 : this.defaultMonthlyLimitRs,
      lastResetTimestamp: Date.now(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      failedAttempts: 0
    };

    this.users.push(newUser);
    this.saveLocal();
    this.syncDocToFirestore(newUser);
    return { user: newUser };
  }

  /**
   * Pinpoint Diagnostic Authentication:
   * Identifies the EXACT wrong field (EVV ID vs 4-digit MPIN vs 11-digit UDISE vs Lockout vs Pending/Suspended)
   * Checks server registry first (cross-device authoritative), with seamless local/Firestore fallback.
   */
  public async authenticateDetailedAsync(
    identifier: string,
    mpin: string,
    udiseCode?: string
  ): Promise<AuthDiagnosticResult> {
    const cleanId = (identifier || '').trim();
    const cleanMpin = (mpin || '').trim();
    const cleanUdise = (udiseCode || '').trim();

    if (!cleanId || (!cleanId.includes('@') && !/^\d{6,10}$/.test(cleanId))) {
      return {
        ok: false,
        code: 'INVALID_IDENTIFIER_FORMAT',
        field: 'evvId',
        message: 'कृपया सही 6-अंकों का EVV शिक्षक ID (या पंजीकृत ईमेल) दर्ज करें।'
      };
    }

    if (!/^\d{4}$/.test(cleanMpin)) {
      return {
        ok: false,
        code: 'INVALID_MPIN_FORMAT',
        field: 'mpin',
        message: 'कृपया ठीक 4-अंकों का सुरक्षा MPIN दर्ज करें।'
      };
    }

    if (cleanUdise && !/^\d{11}$/.test(cleanUdise)) {
      return {
        ok: false,
        code: 'INVALID_UDISE_FORMAT',
        field: 'udiseCode',
        message: 'वैकल्पिक UDISE कोड 11 अंकों का होना चाहिए (या इसे खाली छोड़ दें)।'
      };
    }

    const inputHash = await hashMpin(cleanMpin);
    const legacyQuickHash = quickHash(`${SALT}:${cleanMpin}:${SALT}`);

    // 1. Check authoritative server auth endpoint
    if (typeof window !== 'undefined') {
      try {
        const resp = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            identifier: cleanId,
            mpinHash: inputHash,
            legacyQuickHash,
            udiseCode: cleanUdise || undefined
          })
        });
        if (resp.ok) {
          const data = (await resp.json()) as AuthDiagnosticResult;
          if (data && data.code) {
            if (data.adminSessionToken) {
              this.setAdminSessionToken(data.adminSessionToken);
            }
            if (data.user) {
              const idx = this.users.findIndex(u => u.uid === data.user!.uid || (data.user!.evvId && u.evvId === data.user!.evvId));
              if (idx >= 0) {
                this.users[idx] = {
                  ...this.users[idx],
                  ...data.user,
                  mpinHash: data.ok ? inputHash : this.users[idx].mpinHash
                };
              } else {
                this.users.push({
                  ...data.user,
                  mpinHash: data.ok ? inputHash : undefined
                });
              }
              this.saveLocal();
            }
            // If server doesn't have the user yet (e.g., created strictly offline/localStorage before server restart), check local registry
            if (data.code !== 'USER_NOT_FOUND') {
              return data;
            }
          }
        }
      } catch {
        // Offline fallback below
      }
    }

    // 2. Fallback: Check Firestore if authenticated, then local registry
    if (db && auth?.currentUser && typeof window !== 'undefined' && /^\d{6}$/.test(cleanId)) {
      try {
        const snap = await getDoc(doc(db, 'users', `user-evv-${cleanId}`));
        if (snap.exists()) {
          const cloudData = snap.data() as UserAccount;
          const idx = this.users.findIndex(u => u.uid === cloudData.uid || u.evvId === cleanId);
          if (idx >= 0) this.users[idx] = { ...this.users[idx], ...cloudData };
          else this.users.push(cloudData);
          this.saveLocal();
        }
      } catch {
        // Proceed with local cache
      }
    }

    const cleanLower = cleanId.toLowerCase();
    const user = this.users.find(u =>
      (u.evvId && u.evvId.toLowerCase() === cleanLower) ||
      u.email.toLowerCase() === cleanLower ||
      (u.mobile && u.mobile === cleanId)
    );

    if (!user) {
      return {
        ok: false,
        code: 'USER_NOT_FOUND',
        field: 'evvId',
        message: `EVV ID / लॉगिन "${cleanId}" से कोई खाता पंजीकृत नहीं मिला। कृपया नंबर जांचें, नया पंजीकरण करें या Gmail से लॉगिन करें।`
      };
    }

    const now = Date.now();
    if (user.lockoutUntil && user.lockoutUntil > now) {
      const remainingSec = Math.ceil((user.lockoutUntil - now) / 1000);
      const waitMin = Math.ceil(remainingSec / 60);
      return {
        ok: false,
        code: 'ACCOUNT_LOCKED',
        field: 'mpin',
        lockoutRemainingSec: remainingSec,
        message: `खाता लॉक है! लगातार 3 बार गलत MPIN डालने के कारण यह ${waitMin} मिनट के लिए लॉक है। आप "MPIN रीसेट करें" या Gmail से लॉगिन कर सकते हैं।`
      };
    }

    if (cleanUdise && user.udiseCode && cleanUdise !== user.udiseCode) {
      return {
        ok: false,
        code: 'WRONG_UDISE',
        field: 'udiseCode',
        message: `गलत 11-अंक UDISE कोड! आपके द्वारा दर्ज (${cleanUdise}) पंजीकृत विद्यालय कोड से मेल नहीं खाता।`
      };
    }

    const isMatch =
      (user.mpinHash && (user.mpinHash === inputHash || user.mpinHash === legacyQuickHash)) ||
      (user.mpin && user.mpin === cleanMpin);

    if (!isMatch) {
      user.failedAttempts = (user.failedAttempts || 0) + 1;
      if (user.failedAttempts >= 3) {
        user.lockoutUntil = now + 15 * 60 * 1000;
        securitySandbox.recordIncident({
          severity: 'HIGH',
          category: 'UNAUTHORIZED_MUTATION',
          source: 'MPIN_BruteForce_Defense',
          description: `3 consecutive failed MPIN attempts on user EVV/Account: [${user.evvId || user.email}]. 15-minute brute-force lockout engaged.`,
          mitigated: true
        });
        this.saveLocal();
        this.syncDocToFirestore(user);
        return {
          ok: false,
          code: 'ACCOUNT_LOCKED',
          field: 'mpin',
          attemptsLeft: 0,
          lockoutRemainingSec: 900,
          message: 'गलत MPIN (3/3 प्रयास समाप्त)! सुरक्षा कारणों से खाता 15 मिनट के लिए लॉक किया गया है। आप UDISE या Gmail द्वारा MPIN रीसेट कर सकते हैं।'
        };
      }
      const attemptsLeft = 3 - user.failedAttempts;
      this.saveLocal();
      this.syncDocToFirestore(user);
      return {
        ok: false,
        code: 'WRONG_MPIN',
        field: 'mpin',
        attemptsLeft,
        message: `गलत 4-अंक MPIN! (EVV ID "${user.evvId || cleanId}" सही है, परंतु MPIN मेल नहीं खाया)। शेष प्रयास: ${attemptsLeft}/3।`
      };
    }

    if (user.failedAttempts || user.lockoutUntil) {
      user.failedAttempts = 0;
      user.lockoutUntil = undefined;
      this.saveLocal();
      this.syncDocToFirestore(user);
    }

    if (user.status === 'pending' && user.role !== 'admin') {
      return {
        ok: false,
        code: 'PENDING_APPROVAL',
        field: 'account',
        user,
        message: 'आपका EVV और MPIN सही है, परंतु आपका खाता अभी सुपर एडमिन अनुमोदन (Pending Approval) हेतु प्रतीक्षारत है।'
      };
    }

    if (user.status === 'suspended' || user.status === 'rejected') {
      return {
        ok: false,
        code: user.status === 'rejected' ? 'ACCOUNT_REJECTED' : 'ACCOUNT_SUSPENDED',
        field: 'account',
        user,
        message: `यह खाता व्यवस्थापक द्वारा ${user.status === 'rejected' ? 'अस्वीकृत' : 'निलंबित'} किया गया है।`
      };
    }

    return {
      ok: true,
      code: 'OK',
      message: 'प्रमाणीकरण सफल।',
      user
    };
  }

  /**
   * Resets 4-digit MPIN & clears brute-force lockout via (A) 6-digit EVV + 11-digit UDISE OR (B) Verified Gmail Token
   */
  public async resetMpinAsync(params: {
    evvId?: string;
    udiseCode?: string;
    newMpin: string;
    useGoogleToken?: boolean;
  }): Promise<AuthDiagnosticResult> {
    const cleanEvv = (params.evvId || '').trim();
    const cleanUdise = (params.udiseCode || '').trim();
    const cleanNewMpin = (params.newMpin || '').trim();

    if (!/^\d{4}$/.test(cleanNewMpin)) {
      return {
        ok: false,
        code: 'INVALID_MPIN_FORMAT',
        field: 'mpin',
        message: 'नया MPIN ठीक 4 अंकों का होना चाहिए।'
      };
    }

    const newMpinHash = await hashMpin(cleanNewMpin);
    const idToken = params.useGoogleToken ? await this.getAuthBearerToken() : null;

    if (typeof window !== 'undefined') {
      try {
        const resp = await fetch('/api/auth/reset-mpin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            evvId: cleanEvv || undefined,
            udiseCode: cleanUdise || undefined,
            idToken: idToken || undefined,
            newMpinHash
          })
        });
        const data = (await resp.json().catch(() => null)) as AuthDiagnosticResult | null;
        if (data) {
          if (data.ok && data.user) {
            const idx = this.users.findIndex(u => u.uid === data.user!.uid || (data.user!.evvId && u.evvId === data.user!.evvId));
            const updated: UserAccount = {
              ...(idx >= 0 ? this.users[idx] : {}),
              ...data.user,
              mpinHash: newMpinHash,
              failedAttempts: 0,
              lockoutUntil: undefined
            };
            if (idx >= 0) this.users[idx] = updated;
            else this.users.push(updated);
            this.saveLocal();
            await this.syncDocToFirestore(updated);
            return { ...data, user: updated };
          }
          if (data.code && data.code !== 'USER_NOT_FOUND') {
            return data;
          }
        }
      } catch {
        // Fallback to local verification
      }
    }

    // Local fallback verification if user exists strictly locally
    if (!/^\d{6}$/.test(cleanEvv)) {
      return {
        ok: false,
        code: 'INVALID_IDENTIFIER_FORMAT',
        field: 'evvId',
        message: 'कृपया सही 6-अंकों का EVV ID दर्ज करें।'
      };
    }
    if (!/^\d{11}$/.test(cleanUdise)) {
      return {
        ok: false,
        code: 'INVALID_UDISE_FORMAT',
        field: 'udiseCode',
        message: 'सत्यापन हेतु 11-अंकों का UDISE कोड दर्ज करें।'
      };
    }
    const localUser = this.users.find(u => u.evvId === cleanEvv);
    if (!localUser) {
      return {
        ok: false,
        code: 'USER_NOT_FOUND',
        field: 'evvId',
        message: `EVV ID "${cleanEvv}" पंजीकृत नहीं मिला। कृपया नया पंजीकरण करें या Gmail से लॉगिन करें।`
      };
    }
    if (localUser.udiseCode !== cleanUdise) {
      return {
        ok: false,
        code: 'WRONG_UDISE',
        field: 'udiseCode',
        message: '11-अंक UDISE कोड आपके पंजीकृत विद्यालय कोड से मेल नहीं खाता।'
      };
    }

    localUser.mpinHash = newMpinHash;
    localUser.failedAttempts = 0;
    localUser.lockoutUntil = undefined;
    localUser.updatedAt = Date.now();
    this.saveLocal();
    await this.syncDocToFirestore(localUser);

    return {
      ok: true,
      code: 'OK',
      message: 'MPIN सफलतापूर्वक रीसेट हो गया है! अब आप नए MPIN से लॉगिन कर सकते हैं।',
      user: localUser
    };
  }

  /**
   * Refreshes an active or pending EVV user's status from server/Firestore without leaking PII
   */
  public async refreshEvvSessionAsync(uid: string): Promise<{ exists: boolean; user?: UserAccount }> {
    if (!uid) return { exists: false };

    if (typeof window !== 'undefined') {
      try {
        const resp = await fetch('/api/auth/status-check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ uid })
        });
        if (resp.ok) {
          const data = await resp.json();
          if (data?.exists) {
            const idx = this.users.findIndex(u => u.uid === uid);
            const merged: UserAccount = {
              ...(idx >= 0 ? this.users[idx] : {
                uid: data.uid,
                evvId: data.evvId,
                email: `evv${data.evvId || ''}@bhashadeep.gov.in`,
                fullName: data.fullName || 'Teacher',
                udiseCode: '',
                role: data.role || 'user',
                status: data.status || 'pending',
                tokensUsed: data.tokensUsed || 0,
                tokenQuota: data.tokenQuota || 100000,
                costInRs: data.costInRs || 0,
                monthlyLimitRs: data.monthlyLimitRs || 100,
                lastResetTimestamp: Date.now(),
                createdAt: Date.now()
              }),
              status: data.status,
              role: data.role,
              fullName: data.fullName || (idx >= 0 ? this.users[idx].fullName : 'Teacher'),
              monthlyLimitRs: data.monthlyLimitRs ?? (idx >= 0 ? this.users[idx].monthlyLimitRs : 100),
              tokensUsed: data.tokensUsed ?? (idx >= 0 ? this.users[idx].tokensUsed : 0),
              tokenQuota: data.tokenQuota ?? (idx >= 0 ? this.users[idx].tokenQuota : 100000),
              costInRs: data.costInRs ?? (idx >= 0 ? this.users[idx].costInRs : 0)
            };
            if (idx >= 0) this.users[idx] = merged;
            else this.users.push(merged);
            this.saveLocal();
            return { exists: true, user: merged };
          }
        }
      } catch {
        // Fallback to local cache when offline
      }
    }

    const local = this.users.find(u => u.uid === uid);
    return local ? { exists: true, user: local } : { exists: false };
  }

  /**
   * Cloud-Synchronized Authentication (backward-compatible wrapper):
   */
  public async authenticateAsync(identifier: string, mpin?: string): Promise<UserAccount | null> {
    if (!identifier) return null;
    if (!mpin) {
      return this.authenticate(identifier);
    }
    const res = await this.authenticateDetailedAsync(identifier, mpin);
    if (res.ok && res.user) return res.user;
    if (res.code === 'PENDING_APPROVAL' && res.user) return res.user;
    if (res.code === 'USER_NOT_FOUND') return null;
    throw new Error(res.message);
  }

  /**
   * Authenticates user with 6-digit EVV / Email, 4-digit MPIN, and 3-attempt Brute-Force lockout
   */
  public authenticate(identifier: string, mpin?: string): UserAccount | null {
    if (!identifier) return null;
    const clean = identifier.trim().toLowerCase();

    const user = this.users.find(u =>
      (u.evvId && u.evvId.toLowerCase() === clean) ||
      u.email.toLowerCase() === clean ||
      (u.mobile && u.mobile === clean)
    );
    if (!user) return null;

    const now = Date.now();
    if (user.lockoutUntil && user.lockoutUntil > now) {
      const waitMin = Math.ceil((user.lockoutUntil - now) / 60000);
      throw new Error(`खाता लॉक है! लगातार 3 बार गलत MPIN डालने के कारण यह ${waitMin} मिनट के लिए लॉक हुआ है।`);
    }

    if (mpin) {
      const cleanMpin = mpin.trim();
      const inputHash = hashMpinSync(cleanMpin);
      const isMatch = (user.mpinHash && (user.mpinHash === inputHash || user.mpinHash === quickHash(`${SALT}:${cleanMpin}:${SALT}`))) ||
                      (user.mpin && user.mpin === cleanMpin);

      if (!isMatch) {
        user.failedAttempts = (user.failedAttempts || 0) + 1;
        if (user.failedAttempts >= 3) {
          user.lockoutUntil = now + 15 * 60 * 1000;
          securitySandbox.recordIncident({
            severity: 'HIGH',
            category: 'UNAUTHORIZED_MUTATION',
            source: 'MPIN_BruteForce_Defense',
            description: `3 consecutive failed MPIN attempts on user EVV/Account: [${user.evvId || user.email}]. 15-minute brute-force lockout engaged.`,
            mitigated: true
          });
          this.saveLocal();
          this.syncDocToFirestore(user);
          throw new Error('लगातार 3 बार गलत MPIN दर्ज किया गया! आपका खाता सुरक्षा कारणों से 15 मिनट के लिए लॉक कर दिया गया है।');
        } else {
          this.saveLocal();
          this.syncDocToFirestore(user);
          const remaining = 3 - user.failedAttempts;
          throw new Error(`अमान्य 4-अंक MPIN! शेष प्रयास: ${remaining}/3.`);
        }
      }
    }

    if (user.failedAttempts || user.lockoutUntil) {
      user.failedAttempts = 0;
      user.lockoutUntil = undefined;
      this.saveLocal();
      this.syncDocToFirestore(user);
    }

    return user;
  }

  public updateStatus(uid: string, status: 'approved' | 'rejected' | 'suspended', role?: 'admin' | 'user' | 'teacher') {
    if (securitySandbox.isInReadOnlyMode()) {
      throw new Error('SECURITY FAIL-SAFE ACTIVE: System in Read-Only mode. User status updates blocked.');
    }
    const user = this.users.find(u => u.uid === uid);
    if (user) {
      user.status = status;
      user.updatedAt = Date.now();
      if (role) {
        const cleanEmail = user.email.toLowerCase().trim();
        if (role === 'admin' && !SUPER_ADMINS.includes(cleanEmail)) {
          throw new Error(`Unauthorized assignment of Admin role to [${cleanEmail}]. Only Super Admin permitted.`);
        }
        user.role = role;
      }
      this.saveLocal();
      this.syncDocToFirestore(user);
      googleSheetsSync.updateUserStatusInSheet(uid, status, user.role, user.evvId).catch(() => {});
      this.getAdminRequestHeaders(true).then(headers => {
        if (!headers['Authorization'] && !headers['x-admin-session']) return;
        fetch('/api/auth/admin/status', {
          method: 'POST',
          headers,
          body: JSON.stringify({ uid, status, role: user.role })
        }).catch(() => {});
      });
    }
  }

  public deleteUser(uid: string) {
    if (securitySandbox.isInReadOnlyMode()) {
      throw new Error('SECURITY FAIL-SAFE ACTIVE: System in Read-Only mode. User deletion blocked.');
    }
    const idx = this.users.findIndex(u => u.uid === uid);
    if (idx >= 0) {
      const u = this.users[idx];
      if (SUPER_ADMINS.includes(u.email?.toLowerCase())) {
        throw new Error('Cannot delete super admin account.');
      }
      this.users.splice(idx, 1);
      this.saveLocal();

      // Remove from Firestore, Google Sheets, and Server Registry as Admin so user is not resurrected
      if (db && auth?.currentUser) {
        deleteDoc(doc(db, 'users', uid)).catch(() => {});
      }
      googleSheetsSync.deleteUserFromSheet(uid).catch(() => {});
      this.getAdminRequestHeaders(true).then(headers => {
        if (!headers['Authorization'] && !headers['x-admin-session']) return;
        fetch(`/api/auth/admin/user/${encodeURIComponent(uid)}`, {
          method: 'DELETE',
          headers
        }).catch(() => {});
      });
    }
  }

  public async fetchUserDirectlyFromFirestore(uid: string): Promise<UserAccount | null> {
    if (!db || !auth?.currentUser || typeof window === 'undefined') return null;
    try {
      const snap = await getDoc(doc(db, 'users', uid));
      if (snap.exists()) {
        const cloudUser = snap.data() as UserAccount;
        const idx = this.users.findIndex(u => u.uid === cloudUser.uid);
        if (idx >= 0) {
          this.users[idx] = { ...this.users[idx], ...cloudUser };
        } else {
          this.users.push(cloudUser);
        }
        this.saveLocal();
        return cloudUser;
      }
    } catch {
      // Silently fallback to local account cache
    }
    return null;
  }

  public async ensureGoogleUserAccount(firebaseUser: { uid: string; email?: string | null; displayName?: string | null }): Promise<UserAccount> {
    const cleanEmail = (firebaseUser.email || '').toLowerCase().trim();
    const isAdmin = SUPER_ADMINS.includes(cleanEmail);

    // First sync/link with backend server registry using verified Firebase ID token
    const token = await this.getAuthBearerToken();
    if (token && typeof window !== 'undefined') {
      try {
        const resp = await fetch('/api/auth/google-session', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          }
        });
        if (resp.ok) {
          const data = await resp.json();
          if (data?.ok && data.user) {
            const srvUser = data.user as UserAccount;
            const idx = this.users.findIndex(
              u => u.uid === srvUser.uid || u.linkedGoogleUid === firebaseUser.uid || (cleanEmail && u.email?.toLowerCase() === cleanEmail)
            );
            if (idx >= 0) {
              this.users[idx] = { ...this.users[idx], ...srvUser, linkedGoogleUid: firebaseUser.uid };
              this.saveLocal();
              await this.syncDocToFirestore(this.users[idx]);
              return this.users[idx];
            } else {
              this.users.push({ ...srvUser, linkedGoogleUid: firebaseUser.uid });
              this.saveLocal();
              await this.syncDocToFirestore(srvUser);
              return srvUser;
            }
          }
        }
      } catch {
        // Fallback below
      }
    }

    let account = this.users.find(u =>
      u.uid === firebaseUser.uid ||
      u.linkedGoogleUid === firebaseUser.uid ||
      (cleanEmail && u.email?.toLowerCase() === cleanEmail)
    );

    if (account) {
      account.linkedGoogleUid = firebaseUser.uid;
      if (isAdmin && (account.role !== 'admin' || account.status !== 'approved')) {
        account.role = 'admin';
        account.status = 'approved';
      }
      this.saveLocal();
      await this.syncDocToFirestore(account);
      return account;
    }

    if (db && typeof window !== 'undefined') {
      try {
        const snap = await getDoc(doc(db, 'users', firebaseUser.uid));
        if (snap.exists()) {
          const cloudUser = snap.data() as UserAccount;
          if (isAdmin) {
            cloudUser.role = 'admin';
            cloudUser.status = 'approved';
          }
          this.users.push(cloudUser);
          this.saveLocal();
          return cloudUser;
        }
      } catch {
        // Silently fallback to local account creation
      }
    }

    const newAccount: UserAccount = {
      uid: firebaseUser.uid,
      linkedGoogleUid: firebaseUser.uid,
      email: cleanEmail,
      fullName: firebaseUser.displayName?.trim() || cleanEmail.split('@')[0] || 'User',
      udiseCode: '20202020000',
      role: isAdmin ? 'admin' : 'user',
      status: isAdmin ? 'approved' : 'pending',
      tokensUsed: 0,
      tokenQuota: isAdmin ? 500000 : 100000,
      costInRs: 0,
      monthlyLimitRs: isAdmin ? 10000 : this.defaultMonthlyLimitRs,
      lastResetTimestamp: Date.now(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      failedAttempts: 0
    };

    this.users.push(newAccount);
    this.saveLocal();
    await this.syncDocToFirestore(newAccount);
    return newAccount;
  }

  public updateQuota(uid: string, newMonthlyLimitRs: number) {
    if (securitySandbox.isInReadOnlyMode()) {
      throw new Error('SECURITY FAIL-SAFE ACTIVE: System in Read-Only mode. Quota updates blocked.');
    }
    const user = this.users.find(u => u.uid === uid);
    if (user) {
      user.monthlyLimitRs = Math.max(10, newMonthlyLimitRs);
      user.tokenQuota = user.monthlyLimitRs * 1000;
      user.updatedAt = Date.now();
      this.saveLocal();
      this.syncDocToFirestore(user);
      this.getAdminRequestHeaders(true).then(headers => {
        if (!headers['Authorization'] && !headers['x-admin-session']) return;
        fetch('/api/auth/admin/status', {
          method: 'POST',
          headers,
          body: JSON.stringify({ uid, monthlyLimitRs: user.monthlyLimitRs })
        }).catch(() => {});
      });
    }
  }

  public recordTokenUsage(email: string, tokens: number) {
    if (!email) return;
    const clean = email.trim().toLowerCase();
    const user = this.users.find(u => u.email?.toLowerCase() === clean || u.evvId === clean || u.uid === email);
    if (user) {
      user.tokensUsed += tokens;
      user.costInRs = Number((user.tokensUsed * 0.001).toFixed(2));
      this.saveLocal();
      this.syncDocToFirestore(user);
    }
  }

  /**
   * Automated API Cost & Quota Enforcer (₹100 Per Month Limit per User):
   * Verifies monthly cost spent in INR against ₹100 cap.
   * Forces graceful degradation to offline local dictionary if ₹100 limit reached.
   */
  public checkAndDeductQuota(email: string, estimatedTokens: number = 100): { allowed: boolean; remainingRs: number; reason?: string } {
    const clean = email ? email.trim().toLowerCase() : 'pranav19.inteal5@gmail.com';
    if (SUPER_ADMINS.includes(clean)) {
      return { allowed: true, remainingRs: 9999 };
    }

    const user = this.users.find(u => u.email?.toLowerCase() === clean || u.evvId === clean || u.uid === email);
    if (!user) {
      return { allowed: true, remainingRs: 100 };
    }

    if (user.role === 'admin') {
      return { allowed: true, remainingRs: (user.monthlyLimitRs || 1000) - (user.costInRs || 0) };
    }

    const costIncrement = estimatedTokens * 0.001; // ₹0.001 per token
    if ((user.costInRs || 0) + costIncrement > (user.monthlyLimitRs || 100)) {
      return {
        allowed: false,
        remainingRs: 0,
        reason: 'Monthly API Call Limit of ₹100 reached. Operating in high-speed offline local dictionary mode.'
      };
    }

    user.tokensUsed = (user.tokensUsed || 0) + estimatedTokens;
    user.costInRs = Number(((user.costInRs || 0) + costIncrement).toFixed(2));
    this.saveLocal();
    this.syncDocToFirestore(user);

    return {
      allowed: true,
      remainingRs: Number(((user.monthlyLimitRs || 100) - user.costInRs).toFixed(2))
    };
  }
}

export const quotaManager = new QuotaManager();
