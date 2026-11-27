import { connectGoogleWorkspace, getWorkspaceAccessToken } from '../firebase';
import type { UserAccount } from './quotaManager';

const SPREADSHEET_ID_KEY = 'bhashadeep_users_spreadsheet_id_v2';
const LEGACY_SPREADSHEET_ID_KEY = 'bhashadeep_users_spreadsheet_id_v1';
const SPREADSHEET_TITLE = 'Bhasha Deep User Approvals (TRUE/FALSE)';
const DEFAULT_SHEET_TAB = 'UsersRegistry';

export const SPREADSHEET_ID_REGEX = /^[a-zA-Z0-9_-]{20,80}$/;

export const SHEET_HEADERS = [
  'Email',
  'Approved',
  'Full Name',
  'EVV ID',
  'UDISE Code',
  'School Name',
  'Role',
  'Status',
  'UID',
  'Tokens Used',
  'Monthly Limit (₹)',
  'Created At'
];

export interface SheetMetadataInfo {
  spreadsheetId: string;
  spreadsheetTitle: string;
  tabTitle: string;
  sheetId: number;
}

export interface SheetHeaderMap {
  emailIdx: number;
  approvedIdx: number;
  fullNameIdx: number;
  evvIdx: number;
  udiseIdx: number;
  schoolIdx: number;
  roleIdx: number;
  statusIdx: number;
  uidIdx: number;
  tokensIdx: number;
  limitIdx: number;
  createdAtIdx: number;
}

function escapeA1SheetName(name: string): string {
  return `'${name.replace(/'/g, "''")}'`;
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,80})/);
  if (urlMatch && SPREADSHEET_ID_REGEX.test(urlMatch[1])) {
    return urlMatch[1];
  }
  if (SPREADSHEET_ID_REGEX.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export function parseApprovedCellValue(rawValue: unknown): boolean | null {
  if (typeof rawValue === 'boolean') return rawValue;
  const normalized = String(rawValue ?? '').trim().toUpperCase();
  if (normalized === 'TRUE' || normalized === '1' || normalized === 'YES' || normalized === 'APPROVED') {
    return true;
  }
  if (normalized === 'FALSE' || normalized === '0' || normalized === 'NO' || normalized === 'PENDING') {
    return false;
  }
  return null;
}

function resolveHeaderMap(headerRow: any[]): SheetHeaderMap {
  const lower = headerRow.map(h => String(h || '').trim().toLowerCase());
  const findIdx = (patterns: string[]) =>
    lower.findIndex(h => patterns.some(p => h === p || h.includes(p)));

  const emailIdx = findIdx(['email', 'e-mail', 'mail']);
  const approvedIdx = findIdx(['approved', 'approve', 'is_approved', 'verified']);
  const fullNameIdx = findIdx(['full name', 'name', 'teacher name']);
  const evvIdx = findIdx(['evv', 'evv id']);
  const udiseIdx = findIdx(['udise', 'udise code']);
  const schoolIdx = findIdx(['school', 'school name']);
  const roleIdx = findIdx(['role']);
  const statusIdx = findIdx(['status']);
  const uidIdx = findIdx(['uid', 'user id']);
  const tokensIdx = findIdx(['tokens used', 'tokens']);
  const limitIdx = findIdx(['monthly limit', 'limit']);
  const createdAtIdx = findIdx(['created at', 'created']);

  // Fallback to new canonical A:L layout if headers are completely absent
  if (emailIdx === -1 && uidIdx === -1) {
    return {
      emailIdx: 0,
      approvedIdx: 1,
      fullNameIdx: 2,
      evvIdx: 3,
      udiseIdx: 4,
      schoolIdx: 5,
      roleIdx: 6,
      statusIdx: 7,
      uidIdx: 8,
      tokensIdx: 9,
      limitIdx: 10,
      createdAtIdx: 11
    };
  }

  return {
    emailIdx,
    approvedIdx,
    fullNameIdx,
    evvIdx,
    udiseIdx,
    schoolIdx,
    roleIdx,
    statusIdx,
    uidIdx,
    tokensIdx,
    limitIdx,
    createdAtIdx
  };
}

function colIndexToLetter(colIdx: number): string {
  let col = colIdx + 1;
  let letter = '';
  while (col > 0) {
    const rem = (col - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    col = Math.floor((col - 1) / 26);
  }
  return letter;
}

class GoogleSheetsUserSync {
  private spreadsheetId: string | null = null;
  private cachedMeta: SheetMetadataInfo | null = null;
  private isInitialized = false;

  constructor() {
    if (typeof window !== 'undefined') {
      this.spreadsheetId =
        localStorage.getItem(SPREADSHEET_ID_KEY) ||
        localStorage.getItem(LEGACY_SPREADSHEET_ID_KEY);
      if (this.spreadsheetId && !SPREADSHEET_ID_REGEX.test(this.spreadsheetId)) {
        this.spreadsheetId = null;
      }
    }
  }

  public getSpreadsheetId(): string | null {
    return this.spreadsheetId;
  }

  public getSpreadsheetUrl(): string | null {
    if (!this.spreadsheetId) return null;
    return `https://docs.google.com/spreadsheets/d/${this.spreadsheetId}/edit`;
  }

  public getTabTitle(): string {
    return this.cachedMeta?.tabTitle || DEFAULT_SHEET_TAB;
  }

  public setSpreadsheetId(id: string | null) {
    if (id && !SPREADSHEET_ID_REGEX.test(id)) {
      throw new Error('Invalid Google Spreadsheet ID format.');
    }
    this.spreadsheetId = id;
    this.cachedMeta = null;
    this.isInitialized = false;
    if (typeof window !== 'undefined') {
      if (id) {
        localStorage.setItem(SPREADSHEET_ID_KEY, id);
      } else {
        localStorage.removeItem(SPREADSHEET_ID_KEY);
        localStorage.removeItem(LEGACY_SPREADSHEET_ID_KEY);
      }
    }
  }

  public hasActiveSession(): boolean {
    return Boolean(getWorkspaceAccessToken());
  }

  public getActiveAccessToken(): string | null {
    return getWorkspaceAccessToken();
  }

  private async getAccessToken(interactive = false): Promise<string | null> {
    const token = getWorkspaceAccessToken();
    if (token) return token;
    if (interactive) {
      const res = await connectGoogleWorkspace();
      return res.accessToken || null;
    }
    return null;
  }

  private async fetchSpreadsheetMetadata(spreadsheetId: string, token: string): Promise<SheetMetadataInfo | null> {
    if (this.cachedMeta && this.cachedMeta.spreadsheetId === spreadsheetId) {
      return this.cachedMeta;
    }

    const resp = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=properties.title,sheets.properties`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!resp.ok) {
      return null;
    }
    const data = await resp.json();
    const sheets = Array.isArray(data?.sheets) ? data.sheets : [];
    const targetSheet =
      sheets.find((s: any) => String(s?.properties?.title || '').toLowerCase() === DEFAULT_SHEET_TAB.toLowerCase()) ||
      sheets[0];

    if (!targetSheet?.properties) return null;

    this.cachedMeta = {
      spreadsheetId,
      spreadsheetTitle: data?.properties?.title || SPREADSHEET_TITLE,
      tabTitle: targetSheet.properties.title || DEFAULT_SHEET_TAB,
      sheetId: Number(targetSheet.properties.sheetId ?? 0)
    };
    return this.cachedMeta;
  }

  /**
   * Ensures the spreadsheet has the Email + Approved (TRUE/FALSE native checkbox) schema
   * and applies Google Sheets BOOLEAN Data Validation checkboxes to the Approved column.
   */
  public async ensureCheckboxSchemaAndFormatting(
    meta: SheetMetadataInfo,
    token: string,
    headerMap?: SheetHeaderMap
  ): Promise<void> {
    const approvedColIdx = headerMap ? headerMap.approvedIdx : 1;
    if (approvedColIdx < 0) return;

    try {
      await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(meta.spreadsheetId)}:batchUpdate`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            requests: [
              // Apply native clickable TRUE/FALSE checkboxes to rows 2..1000 in Approved column
              {
                setDataValidation: {
                  range: {
                    sheetId: meta.sheetId,
                    startRowIndex: 1,
                    endRowIndex: 1000,
                    startColumnIndex: approvedColIdx,
                    endColumnIndex: approvedColIdx + 1
                  },
                  rule: {
                    condition: { type: 'BOOLEAN' },
                    strict: true,
                    showCustomUi: true
                  }
                }
              },
              // Freeze header row
              {
                updateSheetProperties: {
                  properties: {
                    sheetId: meta.sheetId,
                    gridProperties: { frozenRowCount: 1 }
                  },
                  fields: 'gridProperties.frozenRowCount'
                }
              },
              // Clean dark slate header row styling
              {
                repeatCell: {
                  range: {
                    sheetId: meta.sheetId,
                    startRowIndex: 0,
                    endRowIndex: 1,
                    startColumnIndex: 0,
                    endColumnIndex: SHEET_HEADERS.length
                  },
                  cell: {
                    userEnteredFormat: {
                      backgroundColor: { red: 0.06, green: 0.14, blue: 0.22 },
                      textFormat: {
                        foregroundColor: { red: 1, green: 1, blue: 1 },
                        bold: true
                      }
                    }
                  },
                  fields: 'userEnteredFormat(backgroundColor,textFormat)'
                }
              }
            ]
          })
        }
      );
    } catch {
      // Non-fatal formatting failure
    }
  }

  /**
   * Connects to an existing spreadsheet by URL or Spreadsheet ID and initializes headers/checkboxes if empty.
   */
  public async connectExistingSpreadsheet(urlOrId: string, interactive = true): Promise<SheetMetadataInfo> {
    const id = extractSpreadsheetId(urlOrId);
    if (!id) {
      throw new Error('कृपया मान्य Google Sheets URL या Spreadsheet ID दर्ज करें।');
    }
    const token = await this.getAccessToken(interactive);
    if (!token) {
      throw new Error('Google Sheets से जुड़ने के लिए पहले Google Workspace OAuth अनुमति दें।');
    }

    const meta = await this.fetchSpreadsheetMetadata(id, token);
    if (!meta) {
      throw new Error('यह Google Sheet नहीं मिली या आपके खाते के पास इसे संपादित करने की अनुमति नहीं है।');
    }

    this.setSpreadsheetId(meta.spreadsheetId);
    this.cachedMeta = meta;

    // Check if row 1 has headers; if empty, initialize canonical Email + Approved checkbox headers
    const range = `${escapeA1SheetName(meta.tabTitle)}!A1:L1`;
    const checkResp = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(meta.spreadsheetId)}/values/${encodeURIComponent(range)}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const checkData = checkResp.ok ? await checkResp.json() : null;
    const firstRow = checkData?.values?.[0];

    if (!firstRow || firstRow.length === 0) {
      await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(meta.spreadsheetId)}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`,
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ values: [SHEET_HEADERS] })
        }
      );
      await this.ensureCheckboxSchemaAndFormatting(meta, token);
    } else {
      const map = resolveHeaderMap(firstRow);
      if (map.approvedIdx >= 0) {
        await this.ensureCheckboxSchemaAndFormatting(meta, token, map);
      }
    }

    this.isInitialized = true;
    return meta;
  }

  /**
   * Finds or creates the "Bhasha Deep User Approvals (TRUE/FALSE)" spreadsheet in Google Drive
   * with native TRUE/FALSE checkboxes in Column B next to Email in Column A.
   */
  public async getOrCreateSpreadsheet(interactive = false): Promise<SheetMetadataInfo | null> {
    try {
      const token = await this.getAccessToken(interactive);
      if (!token) return null;

      // 1. Validate cached spreadsheetId
      if (this.spreadsheetId) {
        const meta = await this.fetchSpreadsheetMetadata(this.spreadsheetId, token);
        if (meta) {
          this.isInitialized = true;
          return meta;
        }
        // Saved ID no longer accessible; reset and search/recreate
        this.spreadsheetId = null;
        this.cachedMeta = null;
      }

      // 2. Search Drive for existing approval spreadsheet created by this app
      const escapedTitle = SPREADSHEET_TITLE.replace(/'/g, "\\'");
      const query = encodeURIComponent(
        `name='${escapedTitle}' and mimeType='application/vnd.google-apps.spreadsheet' and trashed=false`
      );
      const searchResp = await fetch(
        `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)&pageSize=5`,
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (searchResp.ok) {
        const searchData = await searchResp.json();
        if (Array.isArray(searchData.files) && searchData.files.length > 0) {
          const foundId = searchData.files[0].id;
          const meta = await this.fetchSpreadsheetMetadata(foundId, token);
          if (meta) {
            this.setSpreadsheetId(meta.spreadsheetId);
            this.cachedMeta = meta;
            this.isInitialized = true;
            return meta;
          }
        }
      }

      // 3. Create new spreadsheet with UsersRegistry tab and native TRUE/FALSE checkbox column
      const createResp = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          properties: { title: SPREADSHEET_TITLE },
          sheets: [
            {
              properties: {
                title: DEFAULT_SHEET_TAB,
                gridProperties: { rowCount: 1000, columnCount: SHEET_HEADERS.length, frozenRowCount: 1 }
              }
            }
          ]
        })
      });

      if (!createResp.ok) {
        const errText = await createResp.text().catch(() => '');
        throw new Error(`Google Sheet बनाने में त्रुटि (${createResp.status}): ${errText.slice(0, 140)}`);
      }

      const created = await createResp.json();
      const newId = created.spreadsheetId;
      const newSheetId = Number(created.sheets?.[0]?.properties?.sheetId ?? 0);
      const newTabTitle = created.sheets?.[0]?.properties?.title || DEFAULT_SHEET_TAB;

      const meta: SheetMetadataInfo = {
        spreadsheetId: newId,
        spreadsheetTitle: SPREADSHEET_TITLE,
        tabTitle: newTabTitle,
        sheetId: newSheetId
      };

      this.setSpreadsheetId(newId);
      this.cachedMeta = meta;

      // Write header row
      const headerRange = `${escapeA1SheetName(newTabTitle)}!A1:L1`;
      await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(newId)}/values/${encodeURIComponent(headerRange)}?valueInputOption=USER_ENTERED`,
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ values: [SHEET_HEADERS] })
        }
      );

      // Enforce native TRUE/FALSE checkboxes in column B (Approved) + header styling
      await this.ensureCheckboxSchemaAndFormatting(meta, token);

      this.isInitialized = true;
      return meta;
    } catch (err) {
      console.warn('GoogleSheetsUserSync getOrCreateSpreadsheet failed:', err);
      if (interactive) throw err;
      return null;
    }
  }

  private userToRowValues(user: UserAccount, headerMap: SheetHeaderMap): any[] {
    const isApproved = user.status === 'approved' || user.role === 'admin';
    const maxCol = Math.max(
      SHEET_HEADERS.length - 1,
      headerMap.emailIdx,
      headerMap.approvedIdx,
      headerMap.fullNameIdx,
      headerMap.evvIdx,
      headerMap.udiseIdx,
      headerMap.schoolIdx,
      headerMap.roleIdx,
      headerMap.statusIdx,
      headerMap.uidIdx,
      headerMap.tokensIdx,
      headerMap.limitIdx,
      headerMap.createdAtIdx
    );
    const row: any[] = new Array(maxCol + 1).fill('');

    if (headerMap.emailIdx >= 0) row[headerMap.emailIdx] = (user.email || '').toLowerCase().trim();
    if (headerMap.approvedIdx >= 0) row[headerMap.approvedIdx] = isApproved;
    if (headerMap.fullNameIdx >= 0) row[headerMap.fullNameIdx] = user.fullName || 'Teacher';
    if (headerMap.evvIdx >= 0) row[headerMap.evvIdx] = user.evvId || '';
    if (headerMap.udiseIdx >= 0) row[headerMap.udiseIdx] = user.udiseCode || '';
    if (headerMap.schoolIdx >= 0) row[headerMap.schoolIdx] = user.schoolName || '';
    if (headerMap.roleIdx >= 0) row[headerMap.roleIdx] = user.role || 'user';
    if (headerMap.statusIdx >= 0) row[headerMap.statusIdx] = isApproved ? 'approved' : (user.status || 'pending');
    if (headerMap.uidIdx >= 0) row[headerMap.uidIdx] = user.uid;
    if (headerMap.tokensIdx >= 0) row[headerMap.tokensIdx] = Number(user.tokensUsed || 0);
    if (headerMap.limitIdx >= 0) row[headerMap.limitIdx] = Number(user.monthlyLimitRs || 100);
    if (headerMap.createdAtIdx >= 0) {
      row[headerMap.createdAtIdx] = new Date(user.createdAt || Date.now()).toISOString();
    }
    return row;
  }

  private async readRawSheetRows(
    meta: SheetMetadataInfo,
    token: string
  ): Promise<{ headerRow: any[]; rows: any[][]; headerMap: SheetHeaderMap }> {
    const range = `${escapeA1SheetName(meta.tabTitle)}!A1:P1000`;
    const resp = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(meta.spreadsheetId)}/values/${encodeURIComponent(range)}?valueRenderOption=UNFORMATTED_VALUE`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!resp.ok) {
      return { headerRow: SHEET_HEADERS, rows: [], headerMap: resolveHeaderMap(SHEET_HEADERS) };
    }
    const data = await resp.json();
    const values: any[][] = Array.isArray(data?.values) ? data.values : [];
    if (values.length === 0) {
      return { headerRow: SHEET_HEADERS, rows: [], headerMap: resolveHeaderMap(SHEET_HEADERS) };
    }
    const headerRow = values[0];
    const headerMap = resolveHeaderMap(headerRow);
    return { headerRow, rows: values.slice(1), headerMap };
  }

  /**
   * Fetches all registered users from Google Sheet, deriving status from the native
   * Approved (TRUE / FALSE) checkbox column against each user's Email ID.
   */
  public async fetchAllUsersFromSheet(interactive = false): Promise<UserAccount[]> {
    try {
      const token = await this.getAccessToken(interactive);
      if (!token) return [];
      const meta = await this.getOrCreateSpreadsheet(interactive);
      if (!meta) return [];

      const { rows, headerMap } = await this.readRawSheetRows(meta, token);
      const result: UserAccount[] = [];

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        if (!row || row.every(cell => String(cell ?? '').trim() === '')) continue;

        const email = (headerMap.emailIdx >= 0 ? String(row[headerMap.emailIdx] ?? '') : '').trim().toLowerCase();
        const evvId = (headerMap.evvIdx >= 0 ? String(row[headerMap.evvIdx] ?? '') : '').trim();
        const rawUid = (headerMap.uidIdx >= 0 ? String(row[headerMap.uidIdx] ?? '') : '').trim();
        if (!email && !rawUid && !evvId) continue;

        const uid = rawUid || (evvId ? `user-evv-${evvId}` : `sheet-user-${email.replace(/[^a-z0-9]/g, '_')}`);
        const fullName = (headerMap.fullNameIdx >= 0 ? String(row[headerMap.fullNameIdx] ?? '') : '').trim() || email.split('@')[0] || 'Teacher';
        const udiseCode = (headerMap.udiseIdx >= 0 ? String(row[headerMap.udiseIdx] ?? '') : '').trim() || '20202020000';
        const schoolName = (headerMap.schoolIdx >= 0 ? String(row[headerMap.schoolIdx] ?? '') : '').trim();
        const roleRaw = (headerMap.roleIdx >= 0 ? String(row[headerMap.roleIdx] ?? '') : '').trim().toLowerCase();
        const role: 'admin' | 'user' | 'teacher' =
          roleRaw === 'admin' ? 'admin' : roleRaw === 'teacher' ? 'teacher' : 'user';

        const statusRaw = (headerMap.statusIdx >= 0 ? String(row[headerMap.statusIdx] ?? '') : '').trim().toLowerCase();
        const approvedVal = headerMap.approvedIdx >= 0 ? parseApprovedCellValue(row[headerMap.approvedIdx]) : null;

        let status: 'approved' | 'pending' | 'rejected' | 'suspended' = 'pending';
        if (approvedVal === true) {
          status = 'approved';
        } else if (approvedVal === false) {
          status = statusRaw === 'suspended' ? 'suspended' : statusRaw === 'rejected' ? 'rejected' : 'pending';
        } else if (statusRaw === 'approved' || statusRaw === 'suspended' || statusRaw === 'rejected') {
          status = statusRaw;
        }

        const tokensUsed = headerMap.tokensIdx >= 0 ? Number(row[headerMap.tokensIdx] || 0) : 0;
        const monthlyLimitRs = headerMap.limitIdx >= 0 ? Number(row[headerMap.limitIdx] || 100) || 100 : 100;
        const createdRaw = headerMap.createdAtIdx >= 0 ? row[headerMap.createdAtIdx] : null;
        const createdTs = createdRaw ? (Date.parse(String(createdRaw)) || Date.now()) : Date.now();

        result.push({
          uid,
          evvId: evvId || undefined,
          fullName,
          udiseCode,
          schoolName,
          email: email || (evvId ? `evv${evvId}@bhashadeep.gov.in` : ''),
          role,
          status,
          tokensUsed: Number.isFinite(tokensUsed) ? tokensUsed : 0,
          tokenQuota: monthlyLimitRs * 1000,
          costInRs: Number(((Number.isFinite(tokensUsed) ? tokensUsed : 0) * 0.001).toFixed(2)),
          monthlyLimitRs,
          lastResetTimestamp: Date.now(),
          createdAt: createdTs,
          updatedAt: Date.now()
        });
      }

      return result;
    } catch (err) {
      console.warn('GoogleSheetsUserSync fetchAllUsersFromSheet failed:', err);
      if (interactive) throw err;
      return [];
    }
  }

  /**
   * Appends a new user row to the Google Sheet with Approved = FALSE (or TRUE for admin)
   * unless an existing row with the same Email / UID / EVV ID already exists.
   */
  public async appendUserRow(user: UserAccount, interactive = false): Promise<boolean> {
    try {
      const token = await this.getAccessToken(interactive);
      if (!token) return false;
      const meta = await this.getOrCreateSpreadsheet(interactive);
      if (!meta) return false;

      const { rows, headerMap } = await this.readRawSheetRows(meta, token);
      const cleanEmail = (user.email || '').toLowerCase().trim();

      const alreadyExists = rows.some(row => {
        const rowEmail = headerMap.emailIdx >= 0 ? String(row[headerMap.emailIdx] ?? '').toLowerCase().trim() : '';
        const rowUid = headerMap.uidIdx >= 0 ? String(row[headerMap.uidIdx] ?? '').trim() : '';
        const rowEvv = headerMap.evvIdx >= 0 ? String(row[headerMap.evvIdx] ?? '').trim() : '';
        return (
          (cleanEmail && rowEmail === cleanEmail) ||
          (user.uid && rowUid === user.uid) ||
          (user.evvId && rowEvv === user.evvId)
        );
      });

      if (alreadyExists) return true;

      const rowValues = this.userToRowValues(user, headerMap);
      const appendRange = `${escapeA1SheetName(meta.tabTitle)}!A:L`;
      const resp = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(meta.spreadsheetId)}/values/${encodeURIComponent(appendRange)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ values: [rowValues] })
        }
      );

      if (resp.ok && headerMap.approvedIdx >= 0) {
        await this.ensureCheckboxSchemaAndFormatting(meta, token, headerMap);
      }
      return resp.ok;
    } catch (err) {
      console.warn('GoogleSheetsUserSync appendUserRow failed:', err);
      return false;
    }
  }

  /**
   * Pushes all locally/server-registered users not yet present in Google Sheets
   * (each new pending user gets Approved = FALSE checkbox next to their email).
   */
  public async syncMissingUsersToSheet(users: UserAccount[], interactive = false): Promise<number> {
    try {
      const token = await this.getAccessToken(interactive);
      if (!token) return 0;
      const meta = await this.getOrCreateSpreadsheet(interactive);
      if (!meta) return 0;

      const { rows, headerMap } = await this.readRawSheetRows(meta, token);
      const existingEmails = new Set<string>();
      const existingUids = new Set<string>();
      const existingEvvs = new Set<string>();

      for (const row of rows) {
        const em = headerMap.emailIdx >= 0 ? String(row[headerMap.emailIdx] ?? '').toLowerCase().trim() : '';
        const uid = headerMap.uidIdx >= 0 ? String(row[headerMap.uidIdx] ?? '').trim() : '';
        const evv = headerMap.evvIdx >= 0 ? String(row[headerMap.evvIdx] ?? '').trim() : '';
        if (em) existingEmails.add(em);
        if (uid) existingUids.add(uid);
        if (evv) existingEvvs.add(evv);
      }

      const missing = users.filter(u => {
        const em = (u.email || '').toLowerCase().trim();
        if (em && existingEmails.has(em)) return false;
        if (u.uid && existingUids.has(u.uid)) return false;
        if (u.evvId && existingEvvs.has(u.evvId)) return false;
        return Boolean(em || u.uid);
      });

      if (missing.length === 0) return 0;

      const newRows = missing.map(u => this.userToRowValues(u, headerMap));
      const appendRange = `${escapeA1SheetName(meta.tabTitle)}!A:L`;
      const resp = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(meta.spreadsheetId)}/values/${encodeURIComponent(appendRange)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ values: newRows })
        }
      );

      if (resp.ok && headerMap.approvedIdx >= 0) {
        await this.ensureCheckboxSchemaAndFormatting(meta, token, headerMap);
      }
      return resp.ok ? missing.length : 0;
    } catch (err) {
      console.warn('GoogleSheetsUserSync syncMissingUsersToSheet failed:', err);
      return 0;
    }
  }

  /**
   * Sets the native TRUE / FALSE checkbox in Column B (Approved) and syncs Status/Role
   * against the user's Email ID (or UID/EVV fallback). Appends the user if missing.
   */
  public async setUserApprovedCheckbox(
    user: Pick<UserAccount, 'uid' | 'email' | 'evvId' | 'fullName' | 'udiseCode' | 'schoolName' | 'role' | 'status' | 'tokensUsed' | 'monthlyLimitRs' | 'createdAt'>,
    approved: boolean,
    explicitStatus?: 'approved' | 'pending' | 'rejected' | 'suspended',
    role?: string,
    interactive = false
  ): Promise<boolean> {
    try {
      const token = await this.getAccessToken(interactive);
      if (!token) return false;
      const meta = await this.getOrCreateSpreadsheet(interactive);
      if (!meta) return false;

      const { rows, headerMap } = await this.readRawSheetRows(meta, token);
      const targetEmail = (user.email || '').toLowerCase().trim();
      const targetStatus = explicitStatus || (approved ? 'approved' : 'pending');

      let rowIndex = -1;
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const rowEmail = headerMap.emailIdx >= 0 ? String(row[headerMap.emailIdx] ?? '').toLowerCase().trim() : '';
        const rowUid = headerMap.uidIdx >= 0 ? String(row[headerMap.uidIdx] ?? '').trim() : '';
        const rowEvv = headerMap.evvIdx >= 0 ? String(row[headerMap.evvIdx] ?? '').trim() : '';
        if (
          (targetEmail && rowEmail === targetEmail) ||
          (user.uid && rowUid === user.uid) ||
          (user.evvId && rowEvv === user.evvId)
        ) {
          rowIndex = i + 2; // 1-indexed + header row
          break;
        }
      }

      if (rowIndex === -1) {
        // Row doesn't exist in Google Sheet yet — append it with the updated TRUE/FALSE value
        return await this.appendUserRow(
          {
            uid: user.uid,
            email: user.email,
            evvId: user.evvId,
            fullName: user.fullName || 'Teacher',
            udiseCode: user.udiseCode || '20202020000',
            schoolName: user.schoolName || '',
            role: (role as any) || user.role || 'user',
            status: targetStatus,
            tokensUsed: user.tokensUsed || 0,
            tokenQuota: (user.monthlyLimitRs || 100) * 1000,
            costInRs: Number(((user.tokensUsed || 0) * 0.001).toFixed(2)),
            monthlyLimitRs: user.monthlyLimitRs || 100,
            lastResetTimestamp: Date.now(),
            createdAt: user.createdAt || Date.now()
          },
          interactive
        );
      }

      const dataUpdates: Array<{ range: string; values: any[][] }> = [];
      const tabPrefix = escapeA1SheetName(meta.tabTitle);

      if (headerMap.approvedIdx >= 0) {
        const colLetter = colIndexToLetter(headerMap.approvedIdx);
        dataUpdates.push({
          range: `${tabPrefix}!${colLetter}${rowIndex}`,
          values: [[approved]]
        });
      }
      if (headerMap.statusIdx >= 0) {
        const colLetter = colIndexToLetter(headerMap.statusIdx);
        dataUpdates.push({
          range: `${tabPrefix}!${colLetter}${rowIndex}`,
          values: [[targetStatus]]
        });
      }
      if (role && headerMap.roleIdx >= 0) {
        const colLetter = colIndexToLetter(headerMap.roleIdx);
        dataUpdates.push({
          range: `${tabPrefix}!${colLetter}${rowIndex}`,
          values: [[role]]
        });
      }

      if (dataUpdates.length === 0) return false;

      const resp = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(meta.spreadsheetId)}/values:batchUpdate`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            valueInputOption: 'USER_ENTERED',
            data: dataUpdates
          })
        }
      );

      return resp.ok;
    } catch (err) {
      console.warn('GoogleSheetsUserSync setUserApprovedCheckbox failed:', err);
      return false;
    }
  }

  /**
   * Backward-compatible status update wrapper.
   */
  public async updateUserStatusInSheet(
    uid: string,
    status: 'approved' | 'pending' | 'rejected' | 'suspended',
    role?: string,
    evvId?: string,
    email?: string
  ): Promise<boolean> {
    return this.setUserApprovedCheckbox(
      {
        uid,
        email: email || '',
        evvId,
        fullName: 'Teacher',
        udiseCode: '20202020000',
        role: (role as any) || 'user',
        status,
        tokensUsed: 0,
        monthlyLimitRs: 100,
        createdAt: Date.now()
      },
      status === 'approved',
      status,
      role,
      false
    );
  }

  /**
   * Permanently removes a user row from the Google Sheet using dynamic sheetId.
   */
  public async deleteUserFromSheet(uid: string, email?: string): Promise<boolean> {
    try {
      const token = await this.getAccessToken(false);
      if (!token) return false;
      const meta = await this.getOrCreateSpreadsheet(false);
      if (!meta) return false;

      const { rows, headerMap } = await this.readRawSheetRows(meta, token);
      const cleanEmail = (email || '').toLowerCase().trim();

      let targetZeroBasedRow = -1;
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const rowEmail = headerMap.emailIdx >= 0 ? String(row[headerMap.emailIdx] ?? '').toLowerCase().trim() : '';
        const rowUid = headerMap.uidIdx >= 0 ? String(row[headerMap.uidIdx] ?? '').trim() : '';
        if ((uid && rowUid === uid) || (cleanEmail && rowEmail === cleanEmail)) {
          targetZeroBasedRow = i + 1; // +1 for header row (0-indexed)
          break;
        }
      }

      if (targetZeroBasedRow === -1) return false;

      const resp = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(meta.spreadsheetId)}:batchUpdate`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            requests: [
              {
                deleteDimension: {
                  range: {
                    sheetId: meta.sheetId,
                    dimension: 'ROWS',
                    startIndex: targetZeroBasedRow,
                    endIndex: targetZeroBasedRow + 1
                  }
                }
              }
            ]
          })
        }
      );

      return resp.ok;
    } catch (err) {
      console.warn('GoogleSheetsUserSync deleteUserFromSheet failed:', err);
      return false;
    }
  }
}

export const googleSheetsSync = new GoogleSheetsUserSync();

/**
 * Copy-paste Google Apps Script Web App code for the Admin's Google Sheet.
 * Enables instant real-time row insertion (Email + Approved = FALSE checkbox) whenever a new user registers,
 * and live reading of TRUE/FALSE approvals even when the Google Sheet is completely private.
 */
export const GOOGLE_APPS_SCRIPT_TEMPLATE = `// BHASHA DEEP-Neo — Google Sheets Instant User Approval Bridge
// Paste in Google Sheet -> Extensions -> Apps Script -> Deploy -> New deployment -> Web app (Execute as: Me, Who has access: Anyone)

var HEADERS = [
  'Email', 'Approved', 'Full Name', 'EVV ID', 'UDISE Code',
  'School Name', 'Role', 'Status', 'UID', 'Tokens Used',
  'Monthly Limit (₹)', 'Created At'
];

function getOrInitSheet_(sheetTitle) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var title = sheetTitle || 'UsersRegistry';
  var sheet = ss.getSheetByName(title) || ss.insertSheet(title);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
  }
  return sheet;
}

function findRowIndex_(sheet, email, uid) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;
  var values = sheet.getRange(2, 1, lastRow - 1, 9).getValues();
  var cleanEmail = String(email || '').trim().toLowerCase();
  var cleanUid = String(uid || '').trim();
  for (var i = 0; i < values.length; i++) {
    var rowEmail = String(values[i][0] || '').trim().toLowerCase();
    var rowUid = String(values[i][8] || '').trim();
    if ((cleanEmail && rowEmail === cleanEmail) || (cleanUid && rowUid === cleanUid)) {
      return i + 2;
    }
  }
  return -1;
}

function upsertUserRow_(sheet, u) {
  if (!u || (!u.email && !u.uid)) return;
  var rowIdx = findRowIndex_(sheet, u.email, u.uid);
  var approvedVal = Boolean(u.approved === true || String(u.status || '').toLowerCase() === 'approved');
  var statusStr = approvedVal ? 'approved' : (u.status || 'pending');
  var createdIso = u.createdAt ? new Date(Number(u.createdAt)).toISOString() : new Date().toISOString();

  var rowValues = [
    String(u.email || '').trim().toLowerCase(),
    approvedVal,
    String(u.fullName || ''),
    String(u.evvId || ''),
    String(u.udiseCode || ''),
    String(u.schoolName || ''),
    String(u.role || 'user'),
    statusStr,
    String(u.uid || ''),
    Number(u.tokensUsed || 0),
    Number(u.monthlyLimitRs || 100),
    createdIso
  ];

  if (rowIdx > 0) {
    sheet.getRange(rowIdx, 1, 1, HEADERS.length).setValues([rowValues]);
    sheet.getRange(rowIdx, 2).insertCheckboxes();
  } else {
    sheet.appendRow(rowValues);
    var newRow = sheet.getLastRow();
    sheet.getRange(newRow, 2).insertCheckboxes();
  }
}

function doGet(e) {
  try {
    var sheetTitle = (e && e.parameter && e.parameter.sheetTitle) || 'UsersRegistry';
    var sheet = getOrInitSheet_(sheetTitle);
    var lastRow = sheet.getLastRow();
    var byKey = {};
    var order = [];
    if (lastRow >= 2) {
      var data = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
      for (var i = 0; i < data.length; i++) {
        var r = data[i];
        var email = String(r[0] || '').trim().toLowerCase();
        var uid = String(r[8] || '').trim();
        if (!email && !uid) continue;
        var approved = r[1] === true || String(r[1]).toUpperCase() === 'TRUE';
        var key = email || uid;
        if (!byKey[key]) order.push(key);
        byKey[key] = {
          email: email,
          approved: approved,
          fullName: String(r[2] || ''),
          evvId: String(r[3] || ''),
          udiseCode: String(r[4] || ''),
          schoolName: String(r[5] || ''),
          role: String(r[6] || 'user'),
          status: approved ? 'approved' : (String(r[7] || 'pending').toLowerCase() || 'pending'),
          uid: uid,
          tokensUsed: Number(r[9] || 0),
          monthlyLimitRs: Number(r[10] || 100)
        };
      }
    }
    var users = order.map(function(k) { return byKey[k]; });
    return ContentService.createTextOutput(JSON.stringify({ ok: true, users: users }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var sheet = getOrInitSheet_(body.sheetTitle || 'UsersRegistry');
    var action = body.action || 'appendUser';

    if (action === 'appendUser' || action === 'setStatus') {
      upsertUserRow_(sheet, body.user);
    } else if (action === 'syncMissing' && Array.isArray(body.users)) {
      for (var i = 0; i < body.users.length; i++) {
        var u = body.users[i];
        if (findRowIndex_(sheet, u.email, u.uid) === -1) {
          upsertUserRow_(sheet, u);
        }
      }
    } else if (action === 'deleteUser') {
      var idx = findRowIndex_(sheet, body.email, body.uid);
      if (idx > 0) sheet.deleteRow(idx);
    }

    return ContentService.createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}
`;


