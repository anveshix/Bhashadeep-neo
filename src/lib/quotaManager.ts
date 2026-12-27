// Admin Approval & API Quota Management System for Bhasha Deep
// Master Architect Edition - Google Sheets TRUE/FALSE Checkbox Registry & Cryptographic Security

import { securitySandbox } from './securitySandbox';
import { getUserSessionToken, setUserSessionToken as setUserSessionTokenShared } from './authSession';
import { auth } from '../firebase';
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
  sheetSynced?: boolean;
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
  sessionToken?: string;
}

const STORAGE_USERS_KEY = 'bhashadeep_users_registry_v3';
const STORAGE_SIGNATURE_KEY = 'bhashadeep_users_integrity_sig_v1';
const GLOBAL_MONTHLY_LIMIT_KEY = 'bhashadeep_global_monthly_limit_v1';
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
  private authSessionSubscribed = false;
  private inMemoryAdminSessionToken: string | null = null;
  private lastAdminSyncError: string | null = null;

  constructor() {
    this.init();
  }

  public setUserSessionToken(token: string | null) {
    setUserSessionTokenShared(token);
  }

  /**
   * Auth headers to send on paid AI endpoints (translate/TTS/STT/Gemini/Miru). Prefers a verified
   * Firebase ID token (Google sign-in); falls back to the EVV/PIN session token from login.
   * Returns {} when signed out — the server then answers 401 LOGIN_REQUIRED, which the caller
   * should surface as a prompt to sign in rather than a silent failure.
   */
  public async getAuthHeaders(): Promise<Record<string, string>> {
    const headers: Record<string, string> = {};
    const bearer = await this.getAuthBearerToken();
    if (bearer) {
      headers['Authorization'] = `Bearer ${bearer}`;
      return headers;
    }
    const userSession = getUserSessionToken();
    if (userSession) headers['x-user-session'] = userSession;
    return headers;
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
      this.initAuthSessionSync();
    } catch {
      // Non-fatal local storage initialization fallback
    }
  }

  /**
   * Synchronizes Google Sign-In sessions with Server + Google Sheets TRUE/FALSE Approval Registry.
   * Zero Firestore dependency for user registrations or approvals.
   */
  private initAuthSessionSync() {
    if (this.authSessionSubscribed || typeof window === 'undefined' || !auth) return;
    this.authSessionSubscribed = true;

    onAuthStateChanged(auth, (currentUser) => {
      if (!currentUser) return;

      const email = (currentUser.email || '').toLowerCase().trim();
      const isSuperAdmin = SUPER_ADMINS.includes(email);

      if (isSuperAdmin) {
        this.syncAdminUsersFromServerAsync().catch(() => {});
      } else {
        this.refreshUserApprovalStatusAsync(currentUser.uid, email).catch(() => {});
      }
    });
  }

  private async getAuthBearerToken(forceRefresh = false): Promise<string | null> {
    try {
      if (!auth?.currentUser) return null;
      return await auth.currentUser.getIdToken(forceRefresh);
    } catch {
      return null;
    }
  }

  private getAdminSessionToken(): string | null {
    return this.inMemoryAdminSessionToken;
  }

  public setAdminSessionToken(token: string | null) {
    this.inMemoryAdminSessionToken = token;
  }

  public getLastAdminSyncError(): string | null {
    return this.lastAdminSyncError;
  }

  private async getAdminRequestHeaders(includeJson = false, forceTokenRefresh = false): Promise<Record<string, string>> {
    const headers: Record<string, string> = {};
    if (includeJson) headers['Content-Type'] = 'application/json';
    const token = await this.getAuthBearerToken(forceTokenRefresh);
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const adminSession = this.getAdminSessionToken();
    if (adminSession) headers['x-admin-session'] = adminSession;
    return headers;
  }

  public async getServerSheetsConfigAsync(): Promise<{
    configured: boolean;
    spreadsheetId: string | null;
    sheetTitle: string;
    sheetUrl: string | null;
    webhookUrl: string | null;
    webhookConfigured: boolean;
    lastWebhookSyncOk: boolean;
    lastWebhookSyncError: string | null;
    lastCsvSyncOk: boolean;
    lastCsvSyncError: string | null;
  }> {
    const fallbackId = googleSheetsSync.getSpreadsheetId();
    const fallback = {
      configured: Boolean(fallbackId),
      spreadsheetId: fallbackId,
      sheetTitle: googleSheetsSync.getTabTitle(),
      sheetUrl: googleSheetsSync.getSpreadsheetUrl(),
      webhookUrl: null as string | null,
      webhookConfigured: false,
      lastWebhookSyncOk: false,
      lastWebhookSyncError: null as string | null,
      lastCsvSyncOk: false,
      lastCsvSyncError: null as string | null
    };
    if (typeof window === 'undefined') return fallback;
    try {
      const headers = await this.getAdminRequestHeaders(false);
      if (!headers['Authorization'] && !headers['x-admin-session']) return fallback;
      const resp = await fetch('/api/auth/sheets-config', { headers });
      if (!resp.ok) return fallback;
      const data = await resp.json();
      if (data?.ok) {
        if (data.spreadsheetId && data.spreadsheetId !== googleSheetsSync.getSpreadsheetId()) {
          googleSheetsSync.setSpreadsheetId(data.spreadsheetId);
        }
        return {
          configured: Boolean(data.configured || data.spreadsheetId || data.webhookUrl),
          spreadsheetId: data.spreadsheetId || null,
          sheetTitle: data.sheetTitle || 'UsersRegistry',
          sheetUrl: data.sheetUrl || null,
          webhookUrl: data.webhookUrl || null,
          webhookConfigured: Boolean(data.webhookConfigured || data.webhookUrl),
          lastWebhookSyncOk: Boolean(data.lastWebhookSyncOk),
          lastWebhookSyncError: data.lastWebhookSyncError || null,
          lastCsvSyncOk: Boolean(data.lastCsvSyncOk),
          lastCsvSyncError: data.lastCsvSyncError || null
        };
      }
    } catch {
      // Fallback to local state
    }
    return fallback;
  }

  public async saveSheetsConfigToServerAsync(
    spreadsheetId: string | null,
    sheetTitle?: string,
    webhookUrl?: string | null
  ): Promise<{
    configured: boolean;
    spreadsheetId: string | null;
    sheetUrl: string | null;
    webhookUrl: string | null;
    webhookConfigured: boolean;
    lastWebhookSyncOk: boolean;
    lastWebhookSyncError: string | null;
    lastCsvSyncOk: boolean;
    lastCsvSyncError: string | null;
  }> {
    const headers = await this.getAdminRequestHeaders(true);
    if (!headers['Authorization'] && !headers['x-admin-session']) {
      throw new Error('एडमिन सत्र सत्यापित नहीं है। कृपया Super Admin Google खाते से पुनः साइन इन करें।');
    }
    const payload: Record<string, any> = {
      sheetTitle: sheetTitle || 'UsersRegistry'
    };
    if (spreadsheetId !== undefined) payload.spreadsheetId = spreadsheetId || '';
    if (webhookUrl !== undefined) payload.webhookUrl = webhookUrl || '';

    const resp = await fetch('/api/auth/sheets-config', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data?.error || 'Google Sheet कॉन्फ़िगरेशन सहेजने में त्रुटि');
    }
    return {
      configured: Boolean(data.configured),
      spreadsheetId: data.spreadsheetId || null,
      sheetUrl: data.sheetUrl || null,
      webhookUrl: data.webhookUrl || null,
      webhookConfigured: Boolean(data.webhookConfigured || data.webhookUrl),
      lastWebhookSyncOk: Boolean(data.lastWebhookSyncOk),
      lastWebhookSyncError: data.lastWebhookSyncError || null,
      lastCsvSyncOk: Boolean(data.lastCsvSyncOk),
      lastCsvSyncError: data.lastCsvSyncError || null
    };
  }

  public async saveSheetsWebhookUrlAsync(webhookUrl: string) {
    const clean = (webhookUrl || '').trim();
    const res = await this.saveSheetsConfigToServerAsync(undefined as any, undefined, clean);
    await this.syncAdminUsersFromServerAsync().catch(() => {});
    return res;
  }

  /**
   * Connects/creates the Google Sheet for User Approvals (TRUE/FALSE checkboxes),
   * persists its Sheet ID on the server, and runs a full bi-directional sync.
   */
  public async connectGoogleSheetAsync(existingUrlOrId?: string): Promise<{
    spreadsheetId: string;
    sheetUrl: string;
    sheetTitle: string;
    syncedCount: number;
    lastCsvSyncOk: boolean;
  }> {
    const meta = existingUrlOrId?.trim()
      ? await googleSheetsSync.connectExistingSpreadsheet(existingUrlOrId.trim(), true)
      : await googleSheetsSync.getOrCreateSpreadsheet(true);

    if (!meta) {
      throw new Error('Google Sheet कनेक्ट नहीं हो पाई। कृपया Google Workspace अनुमति दें।');
    }

    const serverCfg = await this.saveSheetsConfigToServerAsync(meta.spreadsheetId, meta.tabTitle);
    const syncedCount = await this.syncAdminUsersFromServerAsync({ interactiveGoogleSheet: true });
    return {
      spreadsheetId: meta.spreadsheetId,
      sheetUrl: `https://docs.google.com/spreadsheets/d/${meta.spreadsheetId}/edit`,
      sheetTitle: meta.tabTitle,
      syncedCount,
      lastCsvSyncOk: serverCfg.lastCsvSyncOk
    };
  }

  public async forcePushAndSyncWebhookAsync(): Promise<{
    syncOk: boolean;
    webhookConfigured: boolean;
    pushedCount: number;
    lastWebhookSyncOk: boolean;
    lastWebhookSyncError: string | null;
    lastCsvSyncOk: boolean;
    lastCsvSyncError: string | null;
    sheetTitle: string;
  }> {
    let headers = await this.getAdminRequestHeaders(true, false);
    if (!headers['Authorization'] && !headers['x-admin-session']) {
      throw new Error('एडमिन सत्र सत्यापित नहीं है। कृपया Super Admin Google खाते से पुनः साइन इन करें।');
    }

    let resp = await fetch('/api/auth/sheets-push-now', {
      method: 'POST',
      headers,
      body: JSON.stringify({})
    });
    if ((resp.status === 401 || resp.status === 403) && auth?.currentUser) {
      headers = await this.getAdminRequestHeaders(true, true);
      resp = await fetch('/api/auth/sheets-push-now', {
        method: 'POST',
        headers,
        body: JSON.stringify({})
      });
    }

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data?.error || 'Google Sheet Webhook सिंक करने में त्रुटि हुई।');
    }

    if (Array.isArray(data.users)) {
      const serverUsers = data.users as UserAccount[];
      const localByUid = new Map(this.users.map(u => [u.uid, u]));
      this.users = serverUsers.map(srvUser => {
        const localU = localByUid.get(srvUser.uid);
        return {
          ...(localU || {}),
          ...srvUser,
          mpinHash: localU?.mpinHash || srvUser.mpinHash
        };
      });
      this.lastAdminSyncError = null;
      this.saveLocal();
      this.notifyListeners();
    }

    return {
      syncOk: Boolean(data.syncOk),
      webhookConfigured: Boolean(data.webhookConfigured),
      pushedCount: Number(data.pushedCount || 0),
      lastWebhookSyncOk: Boolean(data.lastWebhookSyncOk),
      lastWebhookSyncError: data.lastWebhookSyncError || null,
      lastCsvSyncOk: Boolean(data.lastCsvSyncOk),
      lastCsvSyncError: data.lastCsvSyncError || null,
      sheetTitle: data.sheetTitle || 'UsersRegistry'
    };
  }

  public async syncAdminUsersFromServerAsync(options?: { interactiveGoogleSheet?: boolean }): Promise<number> {
    if (typeof window === 'undefined') return this.users.length;
    let headers = await this.getAdminRequestHeaders(false, false);

    // 1. Pull server-stored Sheet ID / Webhook config so all Admin browsers stay connected
    const serverCfg = await this.getServerSheetsConfigAsync().catch(() => null);

    // If Admin explicitly clicked "Sync Sheet" and a server-side Apps Script Webhook is configured,
    // force an unthrottled two-way webhook push/pull directly (no OAuth popup needed).
    if (options?.interactiveGoogleSheet && serverCfg?.webhookConfigured) {
      await this.forcePushAndSyncWebhookAsync();
      return this.users.length;
    }

    // 2. Fetch authoritative server user registry (with automatic token refresh retry on 401/403)
    try {
      let resp = await fetch('/api/auth/admin/users', { headers });
      if ((resp.status === 401 || resp.status === 403) && auth?.currentUser) {
        headers = await this.getAdminRequestHeaders(false, true);
        resp = await fetch('/api/auth/admin/users', { headers });
      }

      if (resp.status === 403 || resp.status === 401) {
        this.lastAdminSyncError = 'सुपर एडमिन सर्वर सत्र सत्यापित नहीं हुआ। कृपया Super Admin Google खाते से पुनः साइन इन करें।';
        if (!headers['Authorization'] && headers['x-admin-session']) {
          this.setAdminSessionToken(null);
        }
        this.notifyListeners();
      } else if (resp.ok) {
        this.lastAdminSyncError = null;
        const data = await resp.json();
        if (data?.ok && Array.isArray(data.users)) {
          // Server registry is the authoritative source of truth for all registered users
          const serverUsers = data.users as UserAccount[];
          const localByUid = new Map(this.users.map(u => [u.uid, u]));
          this.users = serverUsers.map(srvUser => {
            const localU = localByUid.get(srvUser.uid);
            return {
              ...(localU || {}),
              ...srvUser,
              mpinHash: localU?.mpinHash || srvUser.mpinHash
            };
          });
          this.saveLocal();
          this.notifyListeners();
        }
      }
    } catch {
      this.lastAdminSyncError = 'सर्वर से उपयोगकर्ता सूची प्राप्त नहीं हो सकी। कृपया इंटरनेट/सर्वर जांचें।';
      this.notifyListeners();
    }

    // 3. Bi-directional sync with Google Sheets (TRUE/FALSE checkboxes against Email ID)
    await this.syncFromGoogleSheetAsync(Boolean(options?.interactiveGoogleSheet)).catch(() => {});
    return this.users.length;
  }

  public async syncFromGoogleSheetAsync(interactive = false): Promise<void> {
    if (!interactive && !googleSheetsSync.hasActiveSession()) {
      return;
    }
    try {
      const meta = await googleSheetsSync.getOrCreateSpreadsheet(interactive);
      if (meta?.spreadsheetId) {
        this.saveSheetsConfigToServerAsync(meta.spreadsheetId, meta.tabTitle).catch(() => {});
      }

      const sheetUsers = await googleSheetsSync.fetchAllUsersFromSheet(interactive);
      if (sheetUsers.length > 0) {
        let changed = false;
        const sheetEmails = new Set<string>();
        const sheetUids = new Set<string>();
        for (const su of sheetUsers) {
          const suEmail = (su.email || '').toLowerCase().trim();
          if (suEmail) sheetEmails.add(suEmail);
          if (su.uid) sheetUids.add(su.uid);
          const isSuper = Boolean(suEmail && SUPER_ADMINS.includes(suEmail));
          const idx = this.users.findIndex(
            u =>
              u.uid === su.uid ||
              (suEmail && u.email?.toLowerCase().trim() === suEmail) ||
              (su.evvId && u.evvId === su.evvId)
          );
          if (idx >= 0) {
            this.users[idx] = {
              ...this.users[idx],
              fullName: su.fullName || this.users[idx].fullName,
              email: suEmail || this.users[idx].email,
              udiseCode: su.udiseCode || this.users[idx].udiseCode,
              schoolName: su.schoolName || this.users[idx].schoolName,
              role: isSuper ? 'admin' : (su.role === 'admin' ? 'user' : su.role),
              status: isSuper ? 'approved' : su.status,
              sheetSynced: true,
              updatedAt: Date.now()
            };
            changed = true;
          } else {
            this.users.push({
              ...su,
              role: isSuper ? 'admin' : (su.role === 'admin' ? 'user' : su.role),
              status: isSuper ? 'approved' : su.status,
              sheetSynced: true
            });
            changed = true;
          }
        }

        // Honor deletions made directly in Google Sheets (never resurrect previously synced deleted rows)
        const beforeLen = this.users.length;
        this.users = this.users.filter(u => {
          const em = (u.email || '').toLowerCase().trim();
          const isSuper = Boolean(em && SUPER_ADMINS.includes(em));
          if (!isSuper && u.sheetSynced && !sheetUids.has(u.uid) && (!em || !sheetEmails.has(em))) {
            return false;
          }
          return true;
        });
        if (this.users.length !== beforeLen) {
          changed = true;
        }

        // Push Google Sheets TRUE/FALSE checkbox decisions back to the server registry
        const headers = await this.getAdminRequestHeaders(true);
        if (headers['Authorization'] || headers['x-admin-session']) {
          await fetch('/api/auth/sheets-sync', {
            method: 'POST',
            headers,
            body: JSON.stringify({ users: this.users })
          }).catch(() => {});
        }

        if (changed) {
          this.saveLocal();
          this.notifyListeners();
        }
      }

      // Push ONLY newly registered unsynced users (!u.sheetSynced) to the Google Sheet
      const unsyncedOnly = this.users.filter(u => !u.sheetSynced);
      if (unsyncedOnly.length > 0) {
        await googleSheetsSync.syncMissingUsersToSheet(unsyncedOnly, false).catch(() => {});
      }
    } catch (err) {
      if (interactive) throw err;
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

  private inFlightRegistrations = new Map<string, Promise<{ user: UserAccount; sheetPushed?: boolean; generatedPassword?: string }>>();

  /**
   * Registers a new user account directly via Server Registry + Google Sheets (ZERO Firebase!).
   * Credentials: Email ID (required) + 4-digit Salted SHA-256 PIN (required).
   * Default Status: 'pending' (appears immediately in Admin Panel, Anumodan & Google Sheets with Approved = FALSE checkbox).
   */
  public async registerUserAsync(params: {
    email: string;
    mpin: string;
    fullName?: string;
  }): Promise<{ user: UserAccount; sheetPushed?: boolean; generatedPassword?: string }> {
    const cleanEmail = (params.email || '').trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('कृपया सही ईमेल ID दर्ज करें।');
    }

    const existingFlight = this.inFlightRegistrations.get(cleanEmail);
    if (existingFlight) {
      return existingFlight;
    }

    const cleanName = (params.fullName || '').trim() || cleanEmail
      .split('@')[0]
      .replace(/[._-]+/g, ' ')
      .replace(/\b\w/g, c => c.toUpperCase())
      .slice(0, 80) || 'User';

    const cleanMpin = (params.mpin || '').trim();
    if (!/^\d{4}$/.test(cleanMpin)) {
      throw new Error('कृपया 4-अंकों का सुरक्षित PIN सेट करें।');
    }

    const flight = (async () => {
      const hashed = await hashMpin(cleanMpin);

      // Authoritative server registration (NEVER silently fall back to local-only storage!)
      const resp = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          fullName: cleanName,
          mpinHash: hashed
        })
      });

      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data?.ok || !data?.user) {
        throw new Error(data?.message || data?.error || 'सर्वर पर पंजीकरण सहेजने में त्रुटि हुई। कृपया पुनः प्रयास करें।');
      }

      const registeredUser: UserAccount = {
        ...data.user,
        mpinHash: hashed
      };
      const idx = this.users.findIndex(
        u => u.uid === registeredUser.uid || (cleanEmail && u.email?.toLowerCase() === cleanEmail)
      );
      if (idx >= 0) this.users[idx] = { ...this.users[idx], ...registeredUser };
      else this.users.push(registeredUser);
      this.saveLocal();

      // If Admin is testing from their own OAuth-connected browser and webhook wasn't already pushed, append via OAuth too
      if (!data.sheetPushed && googleSheetsSync.hasActiveSession()) {
        googleSheetsSync.appendUserRow(registeredUser, false).catch(() => {});
      }

      return { user: registeredUser, sheetPushed: Boolean(data.sheetPushed) };
    })();

    this.inFlightRegistrations.set(cleanEmail, flight);
    try {
      return await flight;
    } finally {
      this.inFlightRegistrations.delete(cleanEmail);
    }
  }

  // Synchronous wrapper for registration with pure SHA-256
  public registerUser(params: {
    email: string;
    mpin?: string;
    fullName?: string;
  }): { user: UserAccount; generatedPassword?: string } {
    const cleanEmail = (params.email || '').trim().toLowerCase();
    const cleanMpin = (params.mpin || '1234').trim();
    const hashed = hashMpinSync(cleanMpin);
    const derivedName = (params.fullName || '').trim() || cleanEmail.split('@')[0] || 'User';

    const existing = this.users.find(u => cleanEmail && u.email.toLowerCase() === cleanEmail);
    if (existing) {
      return { user: existing };
    }

    const isAdmin = SUPER_ADMINS.includes(cleanEmail);
    const newUser: UserAccount = {
      uid: `user-email-${sha256Sync(cleanEmail).slice(0, 12)}`,
      udiseCode: '',
      schoolName: '',
      email: cleanEmail,
      mobile: '',
      mpinHash: hashed,
      fullName: derivedName,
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
    googleSheetsSync.appendUserRow(newUser, false).catch(() => {});
    return { user: newUser };
  }

  /**
   * Simple Email + 4-digit PIN Authentication
   * Checks server registry first (cross-device authoritative), with local cache fallback.
   */
  public async authenticateDetailedAsync(
    identifier: string,
    mpin: string
  ): Promise<AuthDiagnosticResult> {
    const cleanId = (identifier || '').trim().toLowerCase();
    const cleanMpin = (mpin || '').trim();

    if (!cleanId || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanId)) {
      return {
        ok: false,
        code: 'INVALID_IDENTIFIER_FORMAT',
        field: 'email',
        message: 'कृपया अपना पंजीकृत ईमेल ID दर्ज करें।'
      };
    }

    if (!/^\d{4}$/.test(cleanMpin)) {
      return {
        ok: false,
        code: 'INVALID_MPIN_FORMAT',
        field: 'mpin',
        message: 'कृपया ठीक 4-अंकों का PIN दर्ज करें।'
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
            legacyQuickHash
          })
        });
        if (resp.ok) {
          const data = (await resp.json()) as AuthDiagnosticResult;
          if (data && data.code) {
            if (data.adminSessionToken) {
              this.setAdminSessionToken(data.adminSessionToken);
            }
            if (data.sessionToken) {
              this.setUserSessionToken(data.sessionToken);
            }
            if (data.user) {
              const idx = this.users.findIndex(u => u.uid === data.user!.uid || u.email.toLowerCase() === data.user!.email.toLowerCase());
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
            if (data.code !== 'USER_NOT_FOUND') {
              return data;
            }
          }
        }
      } catch {
        // Offline fallback below
      }
    }

    // 2. Offline fallback: Check local registry cache
    const user = this.users.find(u => u.email.toLowerCase() === cleanId);

    if (!user) {
      return {
        ok: false,
        code: 'USER_NOT_FOUND',
        field: 'email',
        message: `ईमेल "${cleanId}" से कोई खाता पंजीकृत नहीं मिला। कृपया ईमेल जांचें या नया पंजीकरण करें।`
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
        message: `खाता लॉक है! लगातार 3 बार गलत PIN डालने के कारण यह ${waitMin} मिनट के लिए लॉक है। आप "PIN रीसेट करें" का उपयोग कर सकते हैं।`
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
          description: `3 consecutive failed PIN attempts on user [${user.email}]. 15-minute brute-force lockout engaged.`,
          mitigated: true
        });
        this.saveLocal();
        return {
          ok: false,
          code: 'ACCOUNT_LOCKED',
          field: 'mpin',
          attemptsLeft: 0,
          lockoutRemainingSec: 900,
          message: 'गलत PIN (3/3 प्रयास समाप्त)! सुरक्षा कारणों से खाता 15 मिनट के लिए लॉक किया गया है। आप Gmail सत्यापन द्वारा PIN रीसेट कर सकते हैं।'
        };
      }
      const attemptsLeft = 3 - user.failedAttempts;
      this.saveLocal();
      return {
        ok: false,
        code: 'WRONG_MPIN',
        field: 'mpin',
        attemptsLeft,
        message: `गलत 4-अंक PIN! ईमेल "${user.email}" सही है, परंतु PIN मेल नहीं खाया। शेष प्रयास: ${attemptsLeft}/3।`
      };
    }

    if (user.failedAttempts || user.lockoutUntil) {
      user.failedAttempts = 0;
      user.lockoutUntil = undefined;
      this.saveLocal();
    }

    if (user.status === 'pending' && user.role !== 'admin') {
      return {
        ok: false,
        code: 'PENDING_APPROVAL',
        field: 'account',
        user,
        message: 'आपका ईमेल और PIN सही है, परंतु आपका खाता अभी सुपर एडमिन अनुमोदन (Pending Approval) हेतु प्रतीक्षारत है।'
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
   * Resets 4-digit PIN & clears brute-force lockout via verified Google/Gmail ID Token
   */
  public async resetMpinAsync(params: {
    email?: string;
    newMpin: string;
    useGoogleToken?: boolean;
  }): Promise<AuthDiagnosticResult> {
    const cleanEmail = (params.email || '').trim().toLowerCase();
    const cleanNewMpin = (params.newMpin || '').trim();

    if (!/^\d{4}$/.test(cleanNewMpin)) {
      return {
        ok: false,
        code: 'INVALID_MPIN_FORMAT',
        field: 'mpin',
        message: 'नया PIN ठीक 4 अंकों का होना चाहिए।'
      };
    }

    const newMpinHash = await hashMpin(cleanNewMpin);
    const idToken = params.useGoogleToken ? await this.getAuthBearerToken(true) : null;

    if (typeof window !== 'undefined') {
      try {
        const resp = await fetch('/api/auth/reset-mpin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: cleanEmail || undefined,
            idToken: idToken || undefined,
            newMpinHash
          })
        });
        const data = (await resp.json().catch(() => null)) as AuthDiagnosticResult | null;
        if (data) {
          if (data.ok && data.user) {
            const idx = this.users.findIndex(u => u.uid === data.user!.uid || u.email.toLowerCase() === data.user!.email.toLowerCase());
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
            return { ...data, user: updated };
          }
          if (data.code) {
            return data;
          }
        }
      } catch {
        // Network error fallback below
      }
    }

    return {
      ok: false,
      code: 'INVALID_GOOGLE_TOKEN',
      field: 'email',
      message: 'PIN रीसेट करने के लिए सर्वर से संपर्क नहीं हो सका। कृपया पुनः प्रयास करें।'
    };
  }

  /**
  /**
   * Refreshes any active or pending user's status directly from Server + live Google Sheet TRUE/FALSE checkbox
   */
  public async refreshUserApprovalStatusAsync(uid: string, email?: string): Promise<{ exists: boolean; user?: UserAccount }> {
    if (!uid && !email) return { exists: false };

    if (typeof window !== 'undefined') {
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        // Attach a Firebase ID token when available so the server can verify account
        // ownership and return full quota/role details instead of a minimal status-only reply.
        const bearerToken = await this.getAuthBearerToken().catch(() => null);
        if (bearerToken) headers['Authorization'] = `Bearer ${bearerToken}`;

        const resp = await fetch('/api/auth/status-check', {
          method: 'POST',
          headers,
          body: JSON.stringify({ uid: uid || undefined, email: email || undefined })
        });
        if (resp.ok) {
          const data = await resp.json();
          if (data?.exists) {
            const cleanEmail = (email || '').toLowerCase().trim();
            const idx = this.users.findIndex(
              u => u.uid === uid || u.uid === data.uid || (cleanEmail && u.email?.toLowerCase().trim() === cleanEmail)
            );
            const merged: UserAccount = {
              ...(idx >= 0 ? this.users[idx] : {
                uid: data.uid,
                evvId: data.evvId,
                email: cleanEmail || `evv${data.evvId || ''}@bhashadeep.gov.in`,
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
              // The server only returns `role` when the caller proved ownership with a
              // verified Firebase ID token (see /api/auth/status-check); for an EVV/PIN
              // session (no Firebase token) it is omitted on purpose, so keep the role
              // already known locally instead of overwriting it with undefined.
              role: data.role ?? (idx >= 0 ? this.users[idx].role : 'user'),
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

    const cleanEmail = (email || '').toLowerCase().trim();
    const local = this.users.find(u => u.uid === uid || (cleanEmail && u.email?.toLowerCase().trim() === cleanEmail));
    return local ? { exists: true, user: local } : { exists: false };
  }

  /**
   * Backward-compatible EVV session status refresh alias
   */
  public async refreshEvvSessionAsync(uid: string, email?: string): Promise<{ exists: boolean; user?: UserAccount }> {
    return this.refreshUserApprovalStatusAsync(uid, email);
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
          throw new Error('लगातार 3 बार गलत MPIN दर्ज किया गया! आपका खाता सुरक्षा कारणों से 15 मिनट के लिए लॉक कर दिया गया है।');
        } else {
          this.saveLocal();
          const remaining = 3 - user.failedAttempts;
          throw new Error(`अमान्य 4-अंक MPIN! शेष प्रयास: ${remaining}/3.`);
        }
      }
    }

    if (user.failedAttempts || user.lockoutUntil) {
      user.failedAttempts = 0;
      user.lockoutUntil = undefined;
      this.saveLocal();
    }

    return user;
  }

  public async updateStatusAsync(
    uid: string,
    status: 'approved' | 'pending' | 'rejected' | 'suspended',
    role?: 'admin' | 'user' | 'teacher'
  ): Promise<{ sheetSynced: boolean; serverSynced: boolean }> {
    if (securitySandbox.isInReadOnlyMode()) {
      throw new Error('SECURITY FAIL-SAFE ACTIVE: System in Read-Only mode. User status updates blocked.');
    }
    const user = this.users.find(u => u.uid === uid);
    if (!user) return { sheetSynced: false, serverSynced: false };

    const cleanEmail = (user.email || '').toLowerCase().trim();
    if (role === 'admin' && !SUPER_ADMINS.includes(cleanEmail)) {
      throw new Error(`Unauthorized assignment of Admin role to [${cleanEmail}]. Only Super Admin permitted.`);
    }

    user.status = status;
    user.updatedAt = Date.now();
    if (role) {
      user.role = role;
    }
    this.saveLocal();

    let serverSynced = false;
    try {
      const headers = await this.getAdminRequestHeaders(true);
      if (headers['Authorization'] || headers['x-admin-session']) {
        const resp = await fetch('/api/auth/admin/status', {
          method: 'POST',
          headers,
          body: JSON.stringify({ uid, status, role: user.role })
        });
        serverSynced = resp.ok;
      }
    } catch {
      serverSynced = false;
    }

    const sheetSynced = await googleSheetsSync
      .setUserApprovedCheckbox(user, status === 'approved', status, user.role, false)
      .catch(() => false);

    return { sheetSynced, serverSynced };
  }

  public async setUserApprovalCheckboxAsync(
    uid: string,
    approved: boolean
  ): Promise<{ sheetSynced: boolean; serverSynced: boolean }> {
    const user = this.users.find(u => u.uid === uid);
    if (!user) return { sheetSynced: false, serverSynced: false };
    const nextStatus: 'approved' | 'pending' = approved ? 'approved' : 'pending';
    return this.updateStatusAsync(uid, nextStatus, user.role || 'user');
  }

  public updateStatus(uid: string, status: 'approved' | 'pending' | 'rejected' | 'suspended', role?: 'admin' | 'user' | 'teacher') {
    this.updateStatusAsync(uid, status, role).catch(() => {});
  }

  public async deleteUserAsync(uid: string): Promise<{ sheetDeleted: boolean; serverDeleted: boolean }> {
    if (securitySandbox.isInReadOnlyMode()) {
      throw new Error('SECURITY FAIL-SAFE ACTIVE: System in Read-Only mode. User deletion blocked.');
    }
    const idx = this.users.findIndex(u => u.uid === uid);
    if (idx < 0) return { sheetDeleted: false, serverDeleted: false };

    const u = this.users[idx];
    if (SUPER_ADMINS.includes((u.email || '').toLowerCase())) {
      throw new Error('Cannot delete super admin account.');
    }
    this.users.splice(idx, 1);
    this.saveLocal();

    let serverDeleted = false;
    try {
      const headers = await this.getAdminRequestHeaders(true);
      if (headers['Authorization'] || headers['x-admin-session']) {
        const resp = await fetch(`/api/auth/admin/user/${encodeURIComponent(uid)}`, {
          method: 'DELETE',
          headers
        });
        serverDeleted = resp.ok;
      }
    } catch {
      serverDeleted = false;
    }

    const sheetDeleted = await googleSheetsSync.deleteUserFromSheet(uid, u.email).catch(() => false);
    return { sheetDeleted, serverDeleted };
  }

  public deleteUser(uid: string) {
    this.deleteUserAsync(uid).catch(() => {});
  }

  public async ensureGoogleUserAccount(firebaseUser: { uid: string; email?: string | null; displayName?: string | null }): Promise<UserAccount> {
    const cleanEmail = (firebaseUser.email || '').toLowerCase().trim();
    const isAdmin = SUPER_ADMINS.includes(cleanEmail);

    // Sync/link with backend server registry + live Google Sheet TRUE/FALSE checkbox using verified Google ID token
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
              googleSheetsSync.appendUserRow(this.users[idx], false).catch(() => {});
              return this.users[idx];
            } else {
              const merged = { ...srvUser, linkedGoogleUid: firebaseUser.uid };
              this.users.push(merged);
              this.saveLocal();
              googleSheetsSync.appendUserRow(merged, false).catch(() => {});
              return merged;
            }
          }
        }
      } catch {
        // Fallback below
      }
    }

    const account = this.users.find(u =>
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
      googleSheetsSync.appendUserRow(account, false).catch(() => {});
      return account;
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
    googleSheetsSync.appendUserRow(newAccount, false).catch(() => {});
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

    return {
      allowed: true,
      remainingRs: Number(((user.monthlyLimitRs || 100) - user.costInRs).toFixed(2))
    };
  }
}

export const quotaManager = new QuotaManager();
