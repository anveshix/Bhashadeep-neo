// Google Sheets User Registry & Approval Integration for Bhasha Deep:Neo
// Handles reading, writing, registering, and approving teacher accounts directly via Google Sheets

import {
  getWorkspaceAccessToken,
  hasWorkspaceAccessToken,
  connectGoogleWorkspace,
  clearWorkspaceAccessToken
} from '../firebase';
import { UserAccount } from './quotaManager';

const SHEET_TITLE_DEFAULT = 'Bhasha Deep Teacher Registry & Approvals';
const STORAGE_SHEET_ID_KEY = 'bhashadeep_google_sheet_id_v1';
const SHEET_FETCH_TIMEOUT_MS = 12000;

async function fetchSheetWithTimeout(url: string, options: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SHEET_FETCH_TIMEOUT_MS);
  try {
    const resp = await fetch(url, { ...options, signal: controller.signal });
    if (resp.status === 401) {
      clearWorkspaceAccessToken();
    }
    return resp;
  } finally {
    clearTimeout(timer);
  }
}

export class GoogleSheetsUserSync {
  private spreadsheetId: string | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      this.spreadsheetId = localStorage.getItem(STORAGE_SHEET_ID_KEY);
    }
  }

  public getSheetId(): string | null {
    return this.spreadsheetId;
  }

  public setSheetId(id: string) {
    this.spreadsheetId = id.trim();
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_SHEET_ID_KEY, this.spreadsheetId);
    }
  }

  public hasActiveSession(): boolean {
    return hasWorkspaceAccessToken();
  }

  /**
   * Non-interactive by default to avoid browser popup-blocker errors during background/mount syncs.
   * Pass `interactive = true` only inside explicit user click handlers.
   */
  private async getValidToken(interactive = false): Promise<string | null> {
    let token = getWorkspaceAccessToken();
    if (!token && interactive) {
      try {
        const res = await connectGoogleWorkspace();
        token = res.accessToken;
      } catch {
        throw new Error('Google Workspace authentication required. Please allow popups and sign in with Google to enable Google Sheets sync.');
      }
    }
    return token;
  }

  public async getOrCreateSpreadsheet(interactive = false): Promise<string> {
    if (this.spreadsheetId) return this.spreadsheetId;

    const token = await this.getValidToken(interactive);
    if (!token) {
      throw new Error('No Google Workspace access token available.');
    }

    // 1. Create a new Google Sheet
    const createResp = await fetchSheetWithTimeout('https://sheets.googleapis.com/v4/spreadsheets', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        properties: {
          title: SHEET_TITLE_DEFAULT
        },
        sheets: [
          {
            properties: {
              title: 'UsersRegistry'
            }
          }
        ]
      })
    });

    if (!createResp.ok) {
      const errText = await createResp.text();
      if (createResp.status === 403) {
        clearWorkspaceAccessToken();
      }
      throw new Error(`Failed to create Google Sheet (${createResp.status}): ${errText}`);
    }

    const data = await createResp.json();
    this.spreadsheetId = data.spreadsheetId;
    if (typeof window !== 'undefined' && this.spreadsheetId) {
      localStorage.setItem(STORAGE_SHEET_ID_KEY, this.spreadsheetId);
    }

    // 2. Initialize header row
    await this.writeHeaders(interactive);

    return this.spreadsheetId!;
  }

  private async writeHeaders(interactive = false) {
    if (!this.spreadsheetId) return;
    const token = await this.getValidToken(interactive);
    if (!token) return;

    const headers = [
      ['UID', 'EVV ID', 'Full Name', 'UDISE Code', 'Email', 'School Name', 'Role', 'Status', 'Tokens Used', 'Monthly Limit (₹)', 'Created At']
    ];

    await fetchSheetWithTimeout(
      `https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/UsersRegistry!A1:K1?valueInputOption=USER_ENTERED`,
      {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ range: 'UsersRegistry!A1:K1', values: headers })
      }
    );
  }

  public async appendUserRow(user: UserAccount, interactive = false): Promise<void> {
    const token = await this.getValidToken(interactive);
    if (!token) return;

    const sheetId = await this.getOrCreateSpreadsheet(interactive);

    const row = [
      user.uid,
      user.evvId || '',
      user.fullName || '',
      user.udiseCode || '',
      user.email || '',
      user.schoolName || '',
      user.role || 'user',
      user.status || 'pending',
      user.tokensUsed || 0,
      user.monthlyLimitRs || 100,
      new Date(user.createdAt || Date.now()).toISOString()
    ];

    await fetchSheetWithTimeout(
      `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/UsersRegistry!A:K:append?valueInputOption=USER_ENTERED`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          range: 'UsersRegistry!A:K',
          majorDimension: 'ROWS',
          values: [row]
        })
      }
    );
  }

  public async fetchAllUsersFromSheet(interactive = false): Promise<UserAccount[]> {
    const token = await this.getValidToken(interactive);
    if (!token) return [];

    if (!this.spreadsheetId) {
      if (!interactive) return [];
      await this.getOrCreateSpreadsheet(true);
    }
    if (!this.spreadsheetId) return [];

    const resp = await fetchSheetWithTimeout(
      `https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/UsersRegistry!A2:K1000`,
      {
        headers: { 'Authorization': `Bearer ${token}` }
      }
    );

    if (!resp.ok) return [];
    const data = await resp.json();
    const rows = data.values;
    if (!Array.isArray(rows)) return [];

    const users: UserAccount[] = [];
    for (const r of rows) {
      if (!r || r.length < 1 || !r[0]) continue;
      users.push({
        uid: r[0],
        evvId: r[1] || undefined,
        fullName: r[2] || 'User',
        udiseCode: r[3] || '20202020000',
        email: r[4] || '',
        schoolName: r[5] || '',
        role: (r[6] === 'admin' ? 'admin' : r[6] === 'teacher' ? 'teacher' : 'user'),
        status: (r[7] === 'approved' || r[7] === 'suspended' || r[7] === 'rejected' ? r[7] : 'pending'),
        tokensUsed: Number(r[8] || 0),
        tokenQuota: 100000,
        costInRs: 0,
        monthlyLimitRs: Number(r[9] || 100),
        lastResetTimestamp: Date.now(),
        createdAt: r[10] ? new Date(r[10]).getTime() : Date.now()
      });
    }
    return users;
  }

  public async syncMissingUsersToSheet(localUsers: UserAccount[], interactive = false): Promise<number> {
    const token = await this.getValidToken(interactive);
    if (!token || localUsers.length === 0) return 0;

    const sheetId = await this.getOrCreateSpreadsheet(interactive);
    const existing = await this.fetchAllUsersFromSheet(interactive);
    const existingKeys = new Set<string>();
    for (const eu of existing) {
      if (eu.uid) existingKeys.add(eu.uid);
      if (eu.evvId) existingKeys.add(`evv:${eu.evvId}`);
    }

    const toAppend = localUsers.filter(
      u => u.uid && !existingKeys.has(u.uid) && !(u.evvId && existingKeys.has(`evv:${u.evvId}`))
    );
    if (toAppend.length === 0) return 0;

    const rows = toAppend.map(u => [
      u.uid,
      u.evvId || '',
      u.fullName || '',
      u.udiseCode || '',
      u.email || '',
      u.schoolName || '',
      u.role || 'user',
      u.status || 'pending',
      u.tokensUsed || 0,
      u.monthlyLimitRs || 100,
      new Date(u.createdAt || Date.now()).toISOString()
    ]);

    const resp = await fetchSheetWithTimeout(
      `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/UsersRegistry!A:K:append?valueInputOption=USER_ENTERED`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          range: 'UsersRegistry!A:K',
          majorDimension: 'ROWS',
          values: rows
        })
      }
    );

    return resp.ok ? toAppend.length : 0;
  }

  public async updateUserStatusInSheet(
    uid: string,
    status: 'approved' | 'pending' | 'suspended' | 'rejected',
    role?: string,
    evvId?: string
  ): Promise<void> {
    const token = await this.getValidToken(false);
    if (!token || !this.spreadsheetId) return;

    const users = await this.fetchAllUsersFromSheet(false);
    const rowIndex = users.findIndex(u => u.uid === uid || (evvId && u.evvId === evvId));
    if (rowIndex < 0) return;

    const targetRowNumber = rowIndex + 2; // +1 for header, +1 for 0-index

    const readResp = await fetchSheetWithTimeout(
      `https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/UsersRegistry!A${targetRowNumber}:K${targetRowNumber}`,
      {
        headers: { 'Authorization': `Bearer ${token}` }
      }
    );
    if (!readResp.ok) return;
    const readData = await readResp.json();
    const rowValues = readData.values?.[0] || [];
    while (rowValues.length < 11) rowValues.push('');

    rowValues[7] = status; // Status column H
    if (role) rowValues[6] = role; // Role column G

    await fetchSheetWithTimeout(
      `https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/UsersRegistry!A${targetRowNumber}:K${targetRowNumber}?valueInputOption=USER_ENTERED`,
      {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          range: `UsersRegistry!A${targetRowNumber}:K${targetRowNumber}`,
          values: [rowValues]
        })
      }
    );
  }

  public async deleteUserFromSheet(uid: string): Promise<void> {
    const token = await this.getValidToken(false);
    if (!token || !this.spreadsheetId) return;

    const users = await this.fetchAllUsersFromSheet(false);
    const rowIndex = users.findIndex(u => u.uid === uid);
    if (rowIndex < 0) return;

    const targetRowNumber = rowIndex + 2;
    await fetchSheetWithTimeout(
      `https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/UsersRegistry!A${targetRowNumber}:K${targetRowNumber}:clear`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      }
    );
  }
}

export const googleSheetsSync = new GoogleSheetsUserSync();
