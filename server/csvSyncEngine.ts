/**
 * BHASHA DEEP:Neo — Automated Backend CSV Synchronization & Schema Validation Engine
 *
 * Architectural Guarantees:
 * 1. Automated Server-Side Ingestion & Watching:
 *    - Watches the path-confined server drop-in directory (`data/csv_sync/`) via `fs.watch`
 *      with per-file debouncing and SHA-256 deduplication.
 *    - Also synchronizes curated baseline CSV corpora on startup so every known dictionary,
 *      orthography, number, and administrative template entry lives inside the primary
 *      operating SQLite database (`data/bhashadeep_corpus.sqlite`) with 0% external API token usage.
 * 2. Strict Isolation from Write-Only Telemetry:
 *    - Uses its own dedicated SQLite database (`data/bhashadeep_corpus.sqlite`), completely
 *      separate from `data/bhashadeep_pilot_telemetry_wo.sqlite`.
 * 3. Transactional Integrity & Zero Read-Path Blocking:
 *    - Uses SQLite WAL mode (`PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 2000;`).
 *    - Commits records in chunked atomic `BEGIN IMMEDIATE ... COMMIT` transactions (with
 *      `ROLLBACK` on error and `setImmediate` event-loop yielding between chunks) so concurrent
 *      live translation readers never stall.
 * 4. Automated Schema Validation:
 *    - Validates column presence (Santali Ol Chiki / Devanagari / Roman + Hindi / English),
 *      auto-bridges missing Ol Chiki or Devanagari scripts deterministically via the canonical
 *      script bridge, enforces Doman Sahu 'Sameer' normalization, sanitizes dangerous CSV
 *      formula prefixes, and logs line-level rejections cleanly without corrupting valid rows.
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { createRequire } from 'module';
import { devanagariToOlChiki, olChikiToDevanagari } from '../src/lib/santaliScriptBridge';
import { applyDomanSahuSameerStandard } from '../src/lib/domanSahuSameerUtrahiRules';

const MAX_CSV_FILE_BYTES = 15 * 1024 * 1024; // 15 MB safety ceiling
const MAX_ROWS_PER_FILE = 50_000;
const TX_CHUNK_SIZE = 400;
const WATCH_DEBOUNCE_MS = 350;

export interface ValidatedCorpusRecord {
  id: string;
  normHindi: string;
  normSantali: string;
  normOlChiki: string;
  normEnglish: string;
  hindi: string;
  santaliDevanagari: string;
  santaliOlChiki: string;
  santaliRoman: string;
  english: string;
  pos: string;
  category: string;
  sourceFile: string;
  isDropin: boolean;
  updatedAtMs: number;
}

export interface CsvRowValidationError {
  lineNumber: number;
  reason: string;
}

export interface CsvValidationReport {
  fileKey: string;
  schemaValid: boolean;
  schemaStatus: 'valid' | 'rejected_header' | 'rejected_size' | 'read_error';
  totalRows: number;
  validRows: number;
  rejectedRows: number;
  mappedColumns: Record<string, string | null>;
  sampleErrors: CsvRowValidationError[];
}

export interface CsvSyncFileManifest {
  fileKey: string;
  sha256: string;
  schemaStatus: string;
  rowsTotal: number;
  rowsValid: number;
  rowsRejected: number;
  syncedAtMs: number;
  isDropin: boolean;
}

export interface CsvSyncStatusSnapshot {
  enabled: boolean;
  engine: 'sqlite-wal-atomic-sync';
  dbFile: string;
  watchDirectory: string;
  watcherActive: boolean;
  syncVersion: number;
  totalCorpusEntries: number;
  dropinTemplateEntries: number;
  syncedFilesCount: number;
  lastSyncAtMs: number;
  files: CsvSyncFileManifest[];
}

export interface CorpusLookupResult {
  id: string;
  hindi: string;
  santaliDevanagari: string;
  santaliOlChiki: string;
  santaliRoman: string;
  english: string;
  pos: string;
  category: string;
  sourceFile: string;
  isDropin: boolean;
}

interface SqliteStatementLike {
  run: (...params: unknown[]) => unknown;
  get: (...params: unknown[]) => Record<string, unknown> | undefined;
  all: (...params: unknown[]) => Array<Record<string, unknown>>;
}

interface SqliteDatabaseLike {
  exec: (sql: string) => void;
  prepare: (sql: string) => SqliteStatementLike;
  close: () => void;
}

function openNodeSqlite(dbPath: string): SqliteDatabaseLike | null {
  try {
    const req = typeof require === 'function' ? require : createRequire(import.meta.url);
    const mod = req('node:sqlite') as { DatabaseSync: new (p: string) => SqliteDatabaseLike };
    return new mod.DatabaseSync(dbPath);
  } catch (err) {
    console.warn('[CsvSyncEngine] node:sqlite unavailable, falling back to in-memory mirror:', err);
    return null;
  }
}

export function normalizeCorpusKey(input: string): string {
  if (!input) return '';
  return input
    .trim()
    .toLowerCase()
    .replace(/[।.,!?:;"'“”‘’()[\]{}—–-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeCell(raw: string, maxLen = 600): string {
  if (!raw) return '';
  // Remove NUL and non-printable control chars (keep tabs/newlines collapsed to spaces)
  let cleaned = raw
    .replace(/\uFEFF/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Neutralize spreadsheet formula prefixes if a cell starts with =, +, or @
  if (/^[=+@]/.test(cleaned)) {
    cleaned = cleaned.replace(/^[=+@]+/, '').trim();
  }
  if (cleaned.length > maxLen) {
    cleaned = cleaned.slice(0, maxLen).trim();
  }
  return cleaned;
}

/**
 * Deterministic lightweight Devanagari -> Roman fallback used ONLY when a CSV row
 * omits `sa_rom`, ensuring all 3 Santali script columns (Ol Chiki, Devanagari, Roman)
 * satisfy strict schema completeness.
 */
const DEVA_TO_ROMAN_MAP: Record<string, string> = {
  'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'i', 'उ': 'u', 'ऊ': 'u', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au',
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'ng',
  'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'ny',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n',
  'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
  'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'w', 'श': 's', 'ष': 's', 'स': 's', 'ह': 'h',
  'ड़': 'r', 'ढ़': 'rh',
  'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au',
  'ं': 'n', 'ँ': 'n', 'ः': 'h', '्': '', '़': '', 'ॅ': 'e', 'ॉ': 'o', '।': '.'
};

function deriveSantaliRomanFallback(deva: string): string {
  if (!deva) return '';
  let out = '';
  const chars = Array.from(deva);
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1] || '';
    if (ch in DEVA_TO_ROMAN_MAP) {
      out += DEVA_TO_ROMAN_MAP[ch];
      const isConsonant = ch >= 'क' && ch <= 'ह';
      const nextIsMatraOrHalant = next === '्' || (next >= 'ा' && next <= 'ौ') || next === 'ॅ' || next === 'ॉ' || next === '़';
      const nextIsSpaceOrPunct = !next || /\s|[.,!?।-]/.test(next);
      if (isConsonant && !nextIsMatraOrHalant && !nextIsSpaceOrPunct) {
        out += 'a';
      }
    } else {
      out += ch;
    }
  }
  return out.replace(/\s+/g, ' ').trim();
}

/**
 * Full RFC-4180 compliant streaming CSV parser supporting UTF-8 BOM, quoted fields,
 * embedded commas, escaped quotes (""), and multiline quoted cells.
 */
export function parseRfc4180Csv(content: string): string[][] {
  const clean = content.startsWith('\uFEFF') ? content.slice(1) : content;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\r') {
        if (clean[i + 1] === '\n') i++;
        row.push(field);
        if (row.some(c => c.trim().length > 0)) {
          rows.push(row);
        }
        row = [];
        field = '';
        if (rows.length >= MAX_ROWS_PER_FILE + 1) break;
      } else if (ch === '\n') {
        row.push(field);
        if (row.some(c => c.trim().length > 0)) {
          rows.push(row);
        }
        row = [];
        field = '';
        if (rows.length >= MAX_ROWS_PER_FILE + 1) break;
      } else {
        field += ch;
      }
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some(c => c.trim().length > 0)) {
      rows.push(row);
    }
  }

  return rows;
}

function normalizeHeaderName(h: string): string {
  return h
    .replace(/\uFEFF/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

const HEADER_ALIASES: Record<string, string[]> = {
  id: ['id', 'entry_id', 'code', 'index_number'],
  hindi: ['hindi', 'hi', 'hindi_text', 'hindi_translation'],
  santaliDeva: ['santhali_devanagari', 'santali_devanagari', 'santali_deva', 'sa_dev', 'santali', 'santhali'],
  santaliOlChiki: ['santali_ol_chiki', 'santhali_ol_chiki', 'ol_chiki_text', 'ol_chiki', 'sa_olck', 'olchiki'],
  santaliRoman: ['sa_rom', 'santali_roman', 'santhali_roman', 'roman', 'pronunciation'],
  english: ['english', 'en', 'english_text', 'english_translation'],
  pos: ['pos', 'part_of_speech', 'sub_category', 'type'],
  category: ['category', 'domain', 'domain_code', 'topic'],
};

function resolveColumnIndex(normalizedHeaders: string[], aliases: string[]): number {
  for (const alias of aliases) {
    const idx = normalizedHeaders.indexOf(alias);
    if (idx !== -1) return idx;
  }
  return -1;
}

/**
 * Automated Schema Validator:
 * Verifies required columns for Santali (Ol Chiki / Devanagari / Roman) and translations
 * (Hindi / English), bridges missing scripts cleanly, and returns only schema-valid rows.
 */
export function validateAndTransformCsv(
  rawContent: string,
  fileKey: string,
  isDropin: boolean
): { records: ValidatedCorpusRecord[]; report: CsvValidationReport } {
  const parsedRows = parseRfc4180Csv(rawContent);
  if (parsedRows.length < 2) {
    return {
      records: [],
      report: {
        fileKey,
        schemaValid: false,
        schemaStatus: 'rejected_header',
        totalRows: 0,
        validRows: 0,
        rejectedRows: 0,
        mappedColumns: {},
        sampleErrors: [{ lineNumber: 1, reason: 'CSV file must include a header row and at least one data row.' }],
      },
    };
  }

  const rawHeaders = parsedRows[0];
  const normHeaders = rawHeaders.map(normalizeHeaderName);

  const idxId = resolveColumnIndex(normHeaders, HEADER_ALIASES.id);
  const idxHindi = resolveColumnIndex(normHeaders, HEADER_ALIASES.hindi);
  const idxDeva = resolveColumnIndex(normHeaders, HEADER_ALIASES.santaliDeva);
  const idxOlChiki = resolveColumnIndex(normHeaders, HEADER_ALIASES.santaliOlChiki);
  const idxRoman = resolveColumnIndex(normHeaders, HEADER_ALIASES.santaliRoman);
  const idxEnglish = resolveColumnIndex(normHeaders, HEADER_ALIASES.english);
  const idxPos = resolveColumnIndex(normHeaders, HEADER_ALIASES.pos);
  const idxCategory = resolveColumnIndex(normHeaders, HEADER_ALIASES.category);

  const mappedColumns: Record<string, string | null> = {
    id: idxId >= 0 ? rawHeaders[idxId] : null,
    hindi: idxHindi >= 0 ? rawHeaders[idxHindi] : null,
    santaliDevanagari: idxDeva >= 0 ? rawHeaders[idxDeva] : null,
    santaliOlChiki: idxOlChiki >= 0 ? rawHeaders[idxOlChiki] : null,
    santaliRoman: idxRoman >= 0 ? rawHeaders[idxRoman] : null,
    english: idxEnglish >= 0 ? rawHeaders[idxEnglish] : null,
    pos: idxPos >= 0 ? rawHeaders[idxPos] : null,
    category: idxCategory >= 0 ? rawHeaders[idxCategory] : null,
  };

  // Must have at least one Santali script column AND at least one translation column (Hindi or English)
  if ((idxDeva < 0 && idxOlChiki < 0) || (idxHindi < 0 && idxEnglish < 0)) {
    return {
      records: [],
      report: {
        fileKey,
        schemaValid: false,
        schemaStatus: 'rejected_header',
        totalRows: parsedRows.length - 1,
        validRows: 0,
        rejectedRows: parsedRows.length - 1,
        mappedColumns,
        sampleErrors: [
          {
            lineNumber: 1,
            reason: 'Missing required schema columns: expected Santali (Devanagari/Ol Chiki) and Hindi/English translation headers.',
          },
        ],
      },
    };
  }

  const records: ValidatedCorpusRecord[] = [];
  const sampleErrors: CsvRowValidationError[] = [];
  let rejectedRows = 0;
  const now = Date.now();
  const safeFileSlug = fileKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);

  for (let r = 1; r < parsedRows.length; r++) {
    const cols = parsedRows[r];
    const lineNumber = r + 1;

    const rawHindi = idxHindi >= 0 ? sanitizeCell(cols[idxHindi] || '') : '';
    const rawEnglish = idxEnglish >= 0 ? sanitizeCell(cols[idxEnglish] || '') : '';
    let rawDeva = idxDeva >= 0 ? sanitizeCell(cols[idxDeva] || '') : '';
    let rawOlChiki = idxOlChiki >= 0 ? sanitizeCell(cols[idxOlChiki] || '') : '';
    let rawRoman = idxRoman >= 0 ? sanitizeCell(cols[idxRoman] || '') : '';
    const rawPos = idxPos >= 0 ? sanitizeCell(cols[idxPos] || '', 120) : 'Corpus Entry';
    const rawCategory = idxCategory >= 0 ? sanitizeCell(cols[idxCategory] || '', 160) : (isDropin ? 'Admin Sync' : 'Master Corpus');
    const rawId = idxId >= 0 ? sanitizeCell(cols[idxId] || '', 80) : '';

    // Reject empty or non-bilingual rows cleanly
    if (!rawDeva && !rawOlChiki) {
      rejectedRows++;
      if (sampleErrors.length < 25) {
        sampleErrors.push({ lineNumber, reason: 'Missing Santali text in both Devanagari and Ol Chiki columns.' });
      }
      continue;
    }

    if (!rawHindi && !rawEnglish) {
      rejectedRows++;
      if (sampleErrors.length < 25) {
        sampleErrors.push({ lineNumber, reason: 'Missing translation in both Hindi and English columns.' });
      }
      continue;
    }

    // Reject obvious placeholder or malformed arrow grammar-explanation rows from drop-in templates
    // (keep orthography training rows only if valid bilingual pairs)
    if (rawDeva.length > 500 || rawHindi.length > 500) {
      rejectedRows++;
      if (sampleErrors.length < 25) {
        sampleErrors.push({ lineNumber, reason: 'Row exceeds safe length constraint (>500 chars).' });
      }
      continue;
    }

    // Auto-bridge missing Santali scripts deterministically so Ol Chiki, Devanagari & Roman are all populated
    if (!rawDeva && rawOlChiki) {
      rawDeva = olChikiToDevanagari(rawOlChiki);
    }
    rawDeva = applyDomanSahuSameerStandard(rawDeva);

    if (!rawOlChiki && rawDeva) {
      rawOlChiki = devanagariToOlChiki(rawDeva);
    }

    if (!rawRoman && rawDeva) {
      rawRoman = deriveSantaliRomanFallback(rawDeva);
    }

    const normHindi = normalizeCorpusKey(rawHindi);
    const normSantali = normalizeCorpusKey(rawDeva);
    const normOlChiki = normalizeCorpusKey(rawOlChiki);
    const normEnglish = normalizeCorpusKey(rawEnglish);

    if (!normSantali && !normOlChiki) {
      rejectedRows++;
      if (sampleErrors.length < 25) {
        sampleErrors.push({ lineNumber, reason: 'Normalized Santali script resolved to empty.' });
      }
      continue;
    }

    const deterministicHash = crypto
      .createHash('sha1')
      .update(`${fileKey}|${rawId || r}|${normHindi}|${normSantali}`)
      .digest('hex')
      .slice(0, 12);

    const recordId = rawId ? `${safeFileSlug}:${rawId}` : `${safeFileSlug}:${deterministicHash}`;

    records.push({
      id: recordId,
      normHindi,
      normSantali,
      normOlChiki,
      normEnglish,
      hindi: rawHindi,
      santaliDevanagari: rawDeva,
      santaliOlChiki: rawOlChiki,
      santaliRoman: rawRoman,
      english: rawEnglish,
      pos: rawPos || 'Corpus Entry',
      category: rawCategory || 'Master Corpus',
      sourceFile: fileKey,
      isDropin,
      updatedAtMs: now,
    });
  }

  return {
    records,
    report: {
      fileKey,
      schemaValid: true,
      schemaStatus: 'valid',
      totalRows: parsedRows.length - 1,
      validRows: records.length,
      rejectedRows,
      mappedColumns,
      sampleErrors,
    },
  };
}

const yieldImmediate = () => new Promise<void>(resolve => setImmediate(resolve));

export class BackendCsvSyncEngine {
  private db: SqliteDatabaseLike | null = null;
  private dbPath: string;
  private watchDir: string;
  private watcher: fs.FSWatcher | null = null;
  private debounceTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private syncQueue: Promise<void> = Promise.resolve();
  private syncVersion = 0;
  private lastSyncAtMs = 0;
  private closed = false;
  private onSyncedCallback: ((records: ValidatedCorpusRecord[], sourceFile: string) => void) | null = null;

  // Fallback in-memory lookup mirror (used only if node:sqlite is ever unavailable)
  private fallbackMemory = new Map<string, ValidatedCorpusRecord>();

  // Prepared statements for zero-overhead WAL reads & atomic writes
  private stmtGetManifest: SqliteStatementLike | null = null;
  private stmtUpsertManifest: SqliteStatementLike | null = null;
  private stmtUpsertEntry: SqliteStatementLike | null = null;
  private stmtDeleteStaleBySource: SqliteStatementLike | null = null;
  private stmtLookupHindi: SqliteStatementLike | null = null;
  private stmtLookupSantali: SqliteStatementLike | null = null;
  private stmtLookupOlChiki: SqliteStatementLike | null = null;
  private stmtLookupEnglish: SqliteStatementLike | null = null;
  private stmtSearch: SqliteStatementLike | null = null;
  private stmtDelta: SqliteStatementLike | null = null;
  private stmtCountAll: SqliteStatementLike | null = null;
  private stmtCountDropin: SqliteStatementLike | null = null;
  private stmtListManifests: SqliteStatementLike | null = null;

  constructor(baseDir: string = process.cwd()) {
    const dataDir = path.resolve(baseDir, 'data');
    this.dbPath = path.join(dataDir, 'bhashadeep_corpus.sqlite');
    this.watchDir = path.join(dataDir, 'csv_sync');

    try {
      fs.mkdirSync(this.watchDir, { recursive: true });
    } catch (err) {
      console.error('[CsvSyncEngine] Could not create watch directory:', err);
    }

    this.initDatabase();
  }

  private initDatabase(): void {
    this.db = openNodeSqlite(this.dbPath);
    if (!this.db) return;

    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      PRAGMA busy_timeout = 2000;
      PRAGMA temp_store = MEMORY;

      CREATE TABLE IF NOT EXISTS corpus_entries (
        id TEXT PRIMARY KEY,
        norm_hindi TEXT NOT NULL DEFAULT '',
        norm_santali TEXT NOT NULL DEFAULT '',
        norm_ol_chiki TEXT NOT NULL DEFAULT '',
        norm_english TEXT NOT NULL DEFAULT '',
        hindi TEXT NOT NULL DEFAULT '',
        santali_devanagari TEXT NOT NULL DEFAULT '',
        santali_ol_chiki TEXT NOT NULL DEFAULT '',
        santali_roman TEXT NOT NULL DEFAULT '',
        english TEXT NOT NULL DEFAULT '',
        pos TEXT NOT NULL DEFAULT '',
        category TEXT NOT NULL DEFAULT '',
        source_file TEXT NOT NULL,
        is_dropin INTEGER NOT NULL DEFAULT 0,
        updated_at_ms INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_corpus_norm_hindi ON corpus_entries (norm_hindi);
      CREATE INDEX IF NOT EXISTS idx_corpus_norm_santali ON corpus_entries (norm_santali);
      CREATE INDEX IF NOT EXISTS idx_corpus_norm_olchiki ON corpus_entries (norm_ol_chiki);
      CREATE INDEX IF NOT EXISTS idx_corpus_norm_english ON corpus_entries (norm_english);
      CREATE INDEX IF NOT EXISTS idx_corpus_source_file ON corpus_entries (source_file);
      CREATE INDEX IF NOT EXISTS idx_corpus_dropin_updated ON corpus_entries (is_dropin DESC, updated_at_ms DESC);

      CREATE TABLE IF NOT EXISTS csv_sync_manifest (
        file_key TEXT PRIMARY KEY,
        sha256 TEXT NOT NULL,
        schema_status TEXT NOT NULL,
        rows_total INTEGER NOT NULL DEFAULT 0,
        rows_valid INTEGER NOT NULL DEFAULT 0,
        rows_rejected INTEGER NOT NULL DEFAULT 0,
        synced_at_ms INTEGER NOT NULL,
        is_dropin INTEGER NOT NULL DEFAULT 0
      );
    `);

    this.stmtGetManifest = this.db.prepare(
      `SELECT file_key, sha256, schema_status, rows_total, rows_valid, rows_rejected, synced_at_ms, is_dropin
       FROM csv_sync_manifest WHERE file_key = ?`
    );

    this.stmtUpsertManifest = this.db.prepare(
      `INSERT INTO csv_sync_manifest (file_key, sha256, schema_status, rows_total, rows_valid, rows_rejected, synced_at_ms, is_dropin)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(file_key) DO UPDATE SET
         sha256 = excluded.sha256,
         schema_status = excluded.schema_status,
         rows_total = excluded.rows_total,
         rows_valid = excluded.rows_valid,
         rows_rejected = excluded.rows_rejected,
         synced_at_ms = excluded.synced_at_ms,
         is_dropin = excluded.is_dropin`
    );

    this.stmtUpsertEntry = this.db.prepare(
      `INSERT INTO corpus_entries (
         id, norm_hindi, norm_santali, norm_ol_chiki, norm_english,
         hindi, santali_devanagari, santali_ol_chiki, santali_roman, english,
         pos, category, source_file, is_dropin, updated_at_ms
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         norm_hindi = excluded.norm_hindi,
         norm_santali = excluded.norm_santali,
         norm_ol_chiki = excluded.norm_ol_chiki,
         norm_english = excluded.norm_english,
         hindi = excluded.hindi,
         santali_devanagari = excluded.santali_devanagari,
         santali_ol_chiki = excluded.santali_ol_chiki,
         santali_roman = excluded.santali_roman,
         english = excluded.english,
         pos = excluded.pos,
         category = excluded.category,
         source_file = excluded.source_file,
         is_dropin = excluded.is_dropin,
         updated_at_ms = excluded.updated_at_ms`
    );

    this.stmtDeleteStaleBySource = this.db.prepare(
      `DELETE FROM corpus_entries WHERE source_file = ? AND updated_at_ms < ?`
    );

    this.stmtLookupHindi = this.db.prepare(
      `SELECT id, hindi, santali_devanagari, santali_ol_chiki, santali_roman, english, pos, category, source_file, is_dropin
       FROM corpus_entries
       WHERE norm_hindi = ? AND santali_devanagari != ''
       ORDER BY is_dropin DESC, updated_at_ms DESC
       LIMIT 1`
    );

    this.stmtLookupSantali = this.db.prepare(
      `SELECT id, hindi, santali_devanagari, santali_ol_chiki, santali_roman, english, pos, category, source_file, is_dropin
       FROM corpus_entries
       WHERE norm_santali = ? AND hindi != ''
       ORDER BY is_dropin DESC, updated_at_ms DESC
       LIMIT 1`
    );

    this.stmtLookupOlChiki = this.db.prepare(
      `SELECT id, hindi, santali_devanagari, santali_ol_chiki, santali_roman, english, pos, category, source_file, is_dropin
       FROM corpus_entries
       WHERE norm_ol_chiki = ? AND (hindi != '' OR english != '')
       ORDER BY is_dropin DESC, updated_at_ms DESC
       LIMIT 1`
    );

    this.stmtLookupEnglish = this.db.prepare(
      `SELECT id, hindi, santali_devanagari, santali_ol_chiki, santali_roman, english, pos, category, source_file, is_dropin
       FROM corpus_entries
       WHERE norm_english = ? AND santali_devanagari != ''
       ORDER BY is_dropin DESC, updated_at_ms DESC
       LIMIT 1`
    );

    this.stmtSearch = this.db.prepare(
      `SELECT id, hindi, santali_devanagari, santali_ol_chiki, santali_roman, english, pos, category, source_file, is_dropin
       FROM corpus_entries
       WHERE norm_hindi LIKE ? OR norm_santali LIKE ? OR norm_ol_chiki LIKE ? OR norm_english LIKE ? OR LOWER(santali_roman) LIKE ? OR LOWER(category) LIKE ?
       ORDER BY is_dropin DESC,
         CASE WHEN norm_hindi = ? OR norm_santali = ? OR norm_english = ? THEN 0 ELSE 1 END,
         LENGTH(hindi) ASC
       LIMIT ?`
    );

    this.stmtDelta = this.db.prepare(
      `SELECT id, hindi, santali_devanagari, santali_ol_chiki, santali_roman, english, pos, category, source_file, is_dropin, updated_at_ms
       FROM corpus_entries
       WHERE (is_dropin = 1 OR updated_at_ms > ?)
         AND hindi != '' AND santali_devanagari != ''
       ORDER BY is_dropin DESC, updated_at_ms DESC
       LIMIT ?`
    );

    this.stmtCountAll = this.db.prepare(`SELECT COUNT(*) AS cnt FROM corpus_entries`);
    this.stmtCountDropin = this.db.prepare(`SELECT COUNT(*) AS cnt FROM corpus_entries WHERE is_dropin = 1`);
    this.stmtListManifests = this.db.prepare(
      `SELECT file_key, sha256, schema_status, rows_total, rows_valid, rows_rejected, synced_at_ms, is_dropin
       FROM csv_sync_manifest
       ORDER BY is_dropin DESC, synced_at_ms DESC`
    );
  }

  public setOnSyncedCallback(cb: (records: ValidatedCorpusRecord[], sourceFile: string) => void): void {
    this.onSyncedCallback = cb;
  }

  /**
   * Resolves a file inside `data/csv_sync/` with strict path-confinement checks.
   */
  private resolveSafeDropinPath(filename: string): string | null {
    if (!filename || !filename.toLowerCase().endsWith('.csv')) return null;
    if (filename.includes('/') || filename.includes('\\') || filename.includes('..')) return null;
    const resolvedRoot = path.resolve(this.watchDir);
    const resolvedTarget = path.resolve(resolvedRoot, filename);
    if (!resolvedTarget.startsWith(resolvedRoot + path.sep)) return null;
    return resolvedTarget;
  }

  /**
   * Enqueues an atomic CSV ingestion job serially so SQLite write transactions never contend
   * with each other, while concurrent readers read lock-free via WAL snapshots.
   */
  public enqueueCsvFileSync(absolutePath: string, fileKey: string, isDropin: boolean): Promise<CsvValidationReport | null> {
    let resultReport: CsvValidationReport | null = null;
    this.syncQueue = this.syncQueue
      .then(async () => {
        if (this.closed) return;
        resultReport = await this.ingestCsvFileAtomic(absolutePath, fileKey, isDropin);
      })
      .catch(err => {
        console.error(`[CsvSyncEngine] Sync job failed for ${fileKey}:`, err);
      });
    return this.syncQueue.then(() => resultReport);
  }

  private async ingestCsvFileAtomic(
    absolutePath: string,
    fileKey: string,
    isDropin: boolean
  ): Promise<CsvValidationReport | null> {
    if (!fs.existsSync(absolutePath)) {
      // If a drop-in CSV was deleted, clean its entries atomically
      if (isDropin && this.db) {
        try {
          this.db.exec('BEGIN IMMEDIATE');
          this.db.prepare('DELETE FROM corpus_entries WHERE source_file = ?').run(fileKey);
          this.db.prepare('DELETE FROM csv_sync_manifest WHERE file_key = ?').run(fileKey);
          this.db.exec('COMMIT');
          this.syncVersion++;
          this.lastSyncAtMs = Date.now();
          console.log(`[CsvSyncEngine] Removed deleted drop-in CSV records: ${fileKey}`);
        } catch (err) {
          try { this.db.exec('ROLLBACK'); } catch {}
          console.error(`[CsvSyncEngine] Rollback removing ${fileKey}:`, err);
        }
      }
      return null;
    }

    let stat: fs.Stats;
    try {
      stat = await fs.promises.stat(absolutePath);
    } catch {
      return null;
    }

    if (!stat.isFile()) return null;
    if (stat.size > MAX_CSV_FILE_BYTES) {
      const report: CsvValidationReport = {
        fileKey,
        schemaValid: false,
        schemaStatus: 'rejected_size',
        totalRows: 0,
        validRows: 0,
        rejectedRows: 0,
        mappedColumns: {},
        sampleErrors: [{ lineNumber: 0, reason: `File exceeds ${MAX_CSV_FILE_BYTES} bytes limit.` }],
      };
      return report;
    }

    let rawContent: string;
    try {
      rawContent = await fs.promises.readFile(absolutePath, 'utf-8');
    } catch (err) {
      return {
        fileKey,
        schemaValid: false,
        schemaStatus: 'read_error',
        totalRows: 0,
        validRows: 0,
        rejectedRows: 0,
        mappedColumns: {},
        sampleErrors: [{ lineNumber: 0, reason: String(err) }],
      };
    }

    const sha256 = crypto.createHash('sha256').update(rawContent).digest('hex');

    // Skip unchanged files immediately via SHA-256 manifest
    if (this.stmtGetManifest) {
      const existing = this.stmtGetManifest.get(fileKey);
      if (existing && existing.sha256 === sha256 && existing.schema_status === 'valid') {
        // Still notify runtime RAM maps on initial boot for drop-in files if callback attached
        if (isDropin && this.onSyncedCallback && this.db) {
          const rows = this.db
            .prepare(
              `SELECT id, norm_hindi, norm_santali, norm_ol_chiki, norm_english,
                      hindi, santali_devanagari, santali_ol_chiki, santali_roman, english,
                      pos, category, source_file, is_dropin, updated_at_ms
               FROM corpus_entries WHERE source_file = ?`
            )
            .all(fileKey);
          if (rows.length > 0) {
            this.onSyncedCallback(rows.map(this.mapRowToValidatedRecord), fileKey);
          }
        }
        return {
          fileKey,
          schemaValid: true,
          schemaStatus: 'valid',
          totalRows: Number(existing.rows_total || 0),
          validRows: Number(existing.rows_valid || 0),
          rejectedRows: Number(existing.rows_rejected || 0),
          mappedColumns: {},
          sampleErrors: [],
        };
      }
    }

    const { records, report } = validateAndTransformCsv(rawContent, fileKey, isDropin);
    const syncStamp = Date.now();

    if (!report.schemaValid) {
      if (this.stmtUpsertManifest) {
        try {
          this.stmtUpsertManifest.run(
            fileKey,
            sha256,
            report.schemaStatus,
            report.totalRows,
            0,
            report.rejectedRows,
            syncStamp,
            isDropin ? 1 : 0
          );
        } catch {}
      }
      console.warn(`[CsvSyncEngine] Rejected ${fileKey} (${report.schemaStatus}): ${report.sampleErrors[0]?.reason || ''}`);
      return report;
    }

    // Commit in chunked atomic WAL transactions so active readers NEVER see lock spikes
    if (this.db && this.stmtUpsertEntry && this.stmtUpsertManifest && this.stmtDeleteStaleBySource) {
      try {
        for (let i = 0; i < records.length; i += TX_CHUNK_SIZE) {
          const slice = records.slice(i, i + TX_CHUNK_SIZE);
          this.db.exec('BEGIN IMMEDIATE');
          try {
            for (const rec of slice) {
              this.stmtUpsertEntry.run(
                rec.id,
                rec.normHindi,
                rec.normSantali,
                rec.normOlChiki,
                rec.normEnglish,
                rec.hindi,
                rec.santaliDevanagari,
                rec.santaliOlChiki,
                rec.santaliRoman,
                rec.english,
                rec.pos,
                rec.category,
                rec.sourceFile,
                rec.isDropin ? 1 : 0,
                syncStamp
              );
            }
            this.db.exec('COMMIT');
          } catch (chunkErr) {
            try { this.db.exec('ROLLBACK'); } catch {}
            throw chunkErr;
          }
          // Yield to event loop between atomic chunks so live HTTP/WS requests stay sub-ms
          await yieldImmediate();
        }

        // Final atomic metadata commit + prune rows deleted from an updated drop-in CSV
        this.db.exec('BEGIN IMMEDIATE');
        try {
          this.stmtDeleteStaleBySource.run(fileKey, syncStamp);
          this.stmtUpsertManifest.run(
            fileKey,
            sha256,
            'valid',
            report.totalRows,
            report.validRows,
            report.rejectedRows,
            syncStamp,
            isDropin ? 1 : 0
          );
          this.db.exec('COMMIT');
        } catch (metaErr) {
          try { this.db.exec('ROLLBACK'); } catch {}
          throw metaErr;
        }
      } catch (txErr) {
        console.error(`[CsvSyncEngine] Atomic transaction rolled back for ${fileKey}:`, txErr);
        return report;
      }
    } else {
      for (const rec of records) {
        this.fallbackMemory.set(rec.id, rec);
      }
    }

    this.syncVersion++;
    this.lastSyncAtMs = syncStamp;

    if (this.onSyncedCallback && records.length > 0) {
      try {
        this.onSyncedCallback(records, fileKey);
      } catch (cbErr) {
        console.error('[CsvSyncEngine] onSyncedCallback error:', cbErr);
      }
    }

    console.log(
      `[CsvSyncEngine] Atomically synced ${fileKey}: ${report.validRows} valid, ${report.rejectedRows} rejected (v${this.syncVersion})`
    );
    return report;
  }

  /**
   * Starts initial background synchronization of both:
   *  - Curated drop-in CSVs inside `data/csv_sync/` (watched live for additions/edits)
   *  - Bundled curated CSV corpora (master corpus, expansion, modern vocab, numbers/dates)
   * Runs asynchronously so server port 3000 binding is never delayed.
   */
  public async startAsyncSyncAndWatch(baseDir: string = process.cwd()): Promise<void> {
    if (this.closed) return;

    // 1. Sync drop-in CSV directory first (highest priority overrides / admin templates)
    try {
      const entries = await fs.promises.readdir(this.watchDir);
      const csvFiles = entries.filter(f => f.toLowerCase().endsWith('.csv')).sort();
      for (const file of csvFiles) {
        const safePath = this.resolveSafeDropinPath(file);
        if (safePath) {
          await this.enqueueCsvFileSync(safePath, `dropin/${file}`, true);
        }
      }
    } catch (err) {
      console.error('[CsvSyncEngine] Failed scanning drop-in directory:', err);
    }

    // 2. Sync curated baseline CSV datasets into SQLite WAL corpus DB
    const curatedSources: Array<{ relPath: string; key: string }> = [
      { relPath: path.join('public', 'assets', 'aistudio', 'santali_numbers_months_dates_7397a2e3.csv'), key: 'baseline/santali_numbers_months_dates.csv' },
      { relPath: path.join('server', 'private-data', 'santali_modern_vocab_2000.csv'), key: 'baseline/santali_modern_vocab_2000.csv' },
      { relPath: path.join('server', 'private-data', 'bhashadeep_expansion_2000.csv'), key: 'baseline/bhashadeep_expansion_2000.csv' },
      { relPath: path.join('server', 'private-data', 'bhashadeep_master_corpus.csv'), key: 'baseline/bhashadeep_master_corpus.csv' },
    ];

    for (const src of curatedSources) {
      const absPath = path.resolve(baseDir, src.relPath);
      if (fs.existsSync(absPath)) {
        await this.enqueueCsvFileSync(absPath, src.key, false);
      }
    }

    // 3. Attach live filesystem watcher to `data/csv_sync/`
    this.startWatcher();
  }

  private startWatcher(): void {
    if (this.watcher || this.closed) return;
    try {
      this.watcher = fs.watch(this.watchDir, { persistent: false }, (_eventType, filename) => {
        if (!filename || typeof filename !== 'string') return;
        const safePath = this.resolveSafeDropinPath(filename);
        if (!safePath) return;

        const existingTimer = this.debounceTimers.get(filename);
        if (existingTimer) clearTimeout(existingTimer);

        const timer = setTimeout(() => {
          this.debounceTimers.delete(filename);
          void this.enqueueCsvFileSync(safePath, `dropin/${filename}`, true);
        }, WATCH_DEBOUNCE_MS);

        if (typeof timer.unref === 'function') timer.unref();
        this.debounceTimers.set(filename, timer);
      });

      this.watcher.on('error', err => {
        console.warn('[CsvSyncEngine] Watch warning:', err);
      });
      console.log(`[CsvSyncEngine] Watching secure CSV drop-in directory: ${this.watchDir}`);
    } catch (err) {
      console.warn('[CsvSyncEngine] fs.watch unavailable on this platform:', err);
    }
  }

  private mapRowToLookupResult(row: Record<string, unknown>): CorpusLookupResult {
    return {
      id: String(row.id || ''),
      hindi: String(row.hindi || ''),
      santaliDevanagari: String(row.santali_devanagari || ''),
      santaliOlChiki: String(row.santali_ol_chiki || ''),
      santaliRoman: String(row.santali_roman || ''),
      english: String(row.english || ''),
      pos: String(row.pos || ''),
      category: String(row.category || ''),
      sourceFile: String(row.source_file || ''),
      isDropin: Number(row.is_dropin || 0) === 1,
    };
  }

  private mapRowToValidatedRecord(row: Record<string, unknown>): ValidatedCorpusRecord {
    return {
      id: String(row.id || ''),
      normHindi: String(row.norm_hindi || ''),
      normSantali: String(row.norm_santali || ''),
      normOlChiki: String(row.norm_ol_chiki || ''),
      normEnglish: String(row.norm_english || ''),
      hindi: String(row.hindi || ''),
      santaliDevanagari: String(row.santali_devanagari || ''),
      santaliOlChiki: String(row.santali_ol_chiki || ''),
      santaliRoman: String(row.santali_roman || ''),
      english: String(row.english || ''),
      pos: String(row.pos || ''),
      category: String(row.category || ''),
      sourceFile: String(row.source_file || ''),
      isDropin: Number(row.is_dropin || 0) === 1,
      updatedAtMs: Number(row.updated_at_ms || 0),
    };
  }

  /**
   * Lock-free WAL exact lookup guaranteeing 0% external API token usage for known corpus records.
   */
  public lookupExact(text: string, direction: 'hi_to_sa' | 'sa_to_hi' | 'auto' = 'auto'): CorpusLookupResult | null {
    const norm = normalizeCorpusKey(text);
    if (!norm) return null;

    if (!this.db) {
      for (const rec of this.fallbackMemory.values()) {
        if (direction === 'sa_to_hi') {
          if (rec.normSantali === norm || rec.normOlChiki === norm) return rec;
        } else if (direction === 'hi_to_sa') {
          if (rec.normHindi === norm || rec.normEnglish === norm) return rec;
        } else {
          if (rec.normHindi === norm || rec.normSantali === norm || rec.normOlChiki === norm || rec.normEnglish === norm) {
            return rec;
          }
        }
      }
      return null;
    }

    try {
      const hasOlChiki = /[\u1C50-\u1C7F]/.test(text);
      if (hasOlChiki && this.stmtLookupOlChiki) {
        const hit = this.stmtLookupOlChiki.get(norm);
        if (hit) return this.mapRowToLookupResult(hit);
      }

      if (direction === 'sa_to_hi') {
        const hit = this.stmtLookupSantali?.get(norm);
        if (hit) return this.mapRowToLookupResult(hit);
      } else if (direction === 'hi_to_sa') {
        const hitHi = this.stmtLookupHindi?.get(norm);
        if (hitHi) return this.mapRowToLookupResult(hitHi);
        const hitEn = this.stmtLookupEnglish?.get(norm);
        if (hitEn) return this.mapRowToLookupResult(hitEn);
      } else {
        const hitHi = this.stmtLookupHindi?.get(norm);
        if (hitHi) return this.mapRowToLookupResult(hitHi);
        const hitSa = this.stmtLookupSantali?.get(norm);
        if (hitSa) return this.mapRowToLookupResult(hitSa);
        const hitEn = this.stmtLookupEnglish?.get(norm);
        if (hitEn) return this.mapRowToLookupResult(hitEn);
      }
    } catch {
      // Never block translation flow on transient DB read errors
    }
    return null;
  }

  public searchCorpus(query: string, limit = 25): CorpusLookupResult[] {
    const cleanLimit = Math.min(Math.max(1, Math.floor(limit)), 100);
    const norm = normalizeCorpusKey(query);
    if (!norm) {
      // Return top administrative templates / curated entries when query is empty
      if (!this.db) {
        return Array.from(this.fallbackMemory.values()).slice(0, cleanLimit);
      }
      try {
        const rows = this.db
          .prepare(
            `SELECT id, hindi, santali_devanagari, santali_ol_chiki, santali_roman, english, pos, category, source_file, is_dropin
             FROM corpus_entries
             ORDER BY is_dropin DESC, updated_at_ms DESC
             LIMIT ?`
          )
          .all(cleanLimit);
        return rows.map(r => this.mapRowToLookupResult(r));
      } catch {
        return [];
      }
    }

    if (!this.db || !this.stmtSearch) {
      return Array.from(this.fallbackMemory.values())
        .filter(
          r =>
            r.normHindi.includes(norm) ||
            r.normSantali.includes(norm) ||
            r.normEnglish.includes(norm) ||
            r.santaliRoman.toLowerCase().includes(norm)
        )
        .slice(0, cleanLimit);
    }

    try {
      const likePattern = `%${norm}%`;
      const rows = this.stmtSearch.all(
        likePattern,
        likePattern,
        likePattern,
        likePattern,
        likePattern,
        likePattern,
        norm,
        norm,
        norm,
        cleanLimit
      );
      return rows.map(r => this.mapRowToLookupResult(r));
    } catch {
      return [];
    }
  }

  /**
   * Returns curated drop-in templates & recently synced entries so the client's
   * `localVectorCache` and Meru AI offline cache stay synchronized automatically.
   */
  public getDeltaForVectorCache(sinceMs = 0, limit = 250): {
    syncVersion: number;
    serverTimeMs: number;
    entries: Array<{
      id: string;
      hindi: string;
      santaliDevanagari: string;
      santaliOlChiki: string;
      santaliRoman: string;
      english: string;
      category: string;
      isDropin: boolean;
    }>;
  } {
    const safeLimit = Math.min(Math.max(1, Math.floor(limit)), 500);
    if (!this.db || !this.stmtDelta) {
      return {
        syncVersion: this.syncVersion,
        serverTimeMs: Date.now(),
        entries: Array.from(this.fallbackMemory.values())
          .slice(0, safeLimit)
          .map(r => ({
            id: r.id,
            hindi: r.hindi,
            santaliDevanagari: r.santaliDevanagari,
            santaliOlChiki: r.santaliOlChiki,
            santaliRoman: r.santaliRoman,
            english: r.english,
            category: r.category,
            isDropin: r.isDropin,
          })),
      };
    }

    try {
      const rows = this.stmtDelta.all(Math.max(0, Math.floor(sinceMs)), safeLimit);
      return {
        syncVersion: this.syncVersion,
        serverTimeMs: Date.now(),
        entries: rows.map(r => ({
          id: String(r.id || ''),
          hindi: String(r.hindi || ''),
          santaliDevanagari: String(r.santali_devanagari || ''),
          santaliOlChiki: String(r.santali_ol_chiki || ''),
          santaliRoman: String(r.santali_roman || ''),
          english: String(r.english || ''),
          category: String(r.category || ''),
          isDropin: Number(r.is_dropin || 0) === 1,
        })),
      };
    } catch {
      return { syncVersion: this.syncVersion, serverTimeMs: Date.now(), entries: [] };
    }
  }

  public getSyncStatus(): CsvSyncStatusSnapshot {
    let totalCorpusEntries = this.fallbackMemory.size;
    let dropinTemplateEntries = 0;
    let files: CsvSyncFileManifest[] = [];

    if (this.db && this.stmtCountAll && this.stmtCountDropin && this.stmtListManifests) {
      try {
        totalCorpusEntries = Number(this.stmtCountAll.get()?.cnt || 0);
        dropinTemplateEntries = Number(this.stmtCountDropin.get()?.cnt || 0);
        files = this.stmtListManifests.all().map(r => ({
          fileKey: String(r.file_key || ''),
          sha256: String(r.sha256 || '').slice(0, 12),
          schemaStatus: String(r.schema_status || ''),
          rowsTotal: Number(r.rows_total || 0),
          rowsValid: Number(r.rows_valid || 0),
          rowsRejected: Number(r.rows_rejected || 0),
          syncedAtMs: Number(r.synced_at_ms || 0),
          isDropin: Number(r.is_dropin || 0) === 1,
        }));
      } catch {}
    }

    return {
      enabled: true,
      engine: 'sqlite-wal-atomic-sync',
      dbFile: path.basename(this.dbPath),
      watchDirectory: 'data/csv_sync',
      watcherActive: this.watcher !== null,
      syncVersion: this.syncVersion,
      totalCorpusEntries,
      dropinTemplateEntries,
      syncedFilesCount: files.length,
      lastSyncAtMs: this.lastSyncAtMs,
      files,
    };
  }

  /**
   * Validates, writes, and atomically synchronizes a Super Admin uploaded CSV file
   * inside the path-confined `data/csv_sync/` watch directory.
   */
  public async saveAndSyncDropinCsv(
    rawFilename: string,
    csvContent: string
  ): Promise<{
    ok: boolean;
    error?: string;
    fileKey?: string;
    savedFilename?: string;
    report?: CsvValidationReport;
    syncStatus: CsvSyncStatusSnapshot;
  }> {
    if (!csvContent || typeof csvContent !== 'string' || !csvContent.trim()) {
      return { ok: false, error: 'CSV content cannot be empty.', syncStatus: this.getSyncStatus() };
    }
    const byteLen = Buffer.byteLength(csvContent, 'utf-8');
    if (byteLen > 5 * 1024 * 1024) {
      return { ok: false, error: 'Uploaded CSV exceeds 5 MB admin upload limit.', syncStatus: this.getSyncStatus() };
    }

    const baseName = path.basename(String(rawFilename || 'admin_upload.csv').trim())
      .replace(/\.csv$/i, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 60) || `admin_corpus_${Date.now()}`;
    const safeFilename = `${baseName}.csv`;

    const resolvedTarget = this.resolveSafeDropinPath(safeFilename);
    if (!resolvedTarget) {
      return { ok: false, error: 'Invalid CSV filename.', syncStatus: this.getSyncStatus() };
    }

    const fileKey = `dropin/${safeFilename}`;
    // Pre-validate schema BEFORE writing to disk so invalid files never pollute data/csv_sync/
    const preCheck = validateAndTransformCsv(csvContent, fileKey, true);
    if (!preCheck.report.schemaValid) {
      return {
        ok: false,
        error: preCheck.report.sampleErrors[0]?.reason || 'Invalid CSV schema headers.',
        fileKey,
        savedFilename: safeFilename,
        report: preCheck.report,
        syncStatus: this.getSyncStatus(),
      };
    }

    await fs.promises.mkdir(this.watchDir, { recursive: true });
    await fs.promises.writeFile(resolvedTarget, csvContent, 'utf-8');

    // Run atomic SQLite sync immediately rather than waiting for fs.watch debounce
    const report = await this.enqueueCsvFileSync(resolvedTarget, fileKey, true);
    return {
      ok: true,
      fileKey,
      savedFilename: safeFilename,
      report: report || preCheck.report,
      syncStatus: this.getSyncStatus(),
    };
  }

  /**
   * Safely deletes an admin drop-in CSV inside `data/csv_sync/` and atomically prunes its
   * rows from `bhashadeep_corpus.sqlite`. Baseline curated corpora cannot be deleted.
   */
  public async deleteDropinCsv(rawFilename: string): Promise<{
    ok: boolean;
    error?: string;
    syncStatus: CsvSyncStatusSnapshot;
  }> {
    const cleanName = path.basename(String(rawFilename || '').replace(/^dropin\//, '').trim());
    const resolvedTarget = this.resolveSafeDropinPath(cleanName);
    if (!resolvedTarget) {
      return { ok: false, error: 'Invalid drop-in CSV filename.', syncStatus: this.getSyncStatus() };
    }
    if (!fs.existsSync(resolvedTarget)) {
      return { ok: false, error: `Drop-in CSV "${cleanName}" not found.`, syncStatus: this.getSyncStatus() };
    }

    await fs.promises.unlink(resolvedTarget);
    await this.enqueueCsvFileSync(resolvedTarget, `dropin/${cleanName}`, true);
    return { ok: true, syncStatus: this.getSyncStatus() };
  }

  public close(): void {
    this.closed = true;
    for (const timer of this.debounceTimers.values()) {
      clearTimeout(timer);
    }
    this.debounceTimers.clear();
    if (this.watcher) {
      try { this.watcher.close(); } catch {}
      this.watcher = null;
    }
    if (this.db) {
      try { this.db.close(); } catch {}
      this.db = null;
    }
  }
}

export const backendCsvSyncEngine = new BackendCsvSyncEngine();
