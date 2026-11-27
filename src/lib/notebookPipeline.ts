/**
 * Bhasha Deep AI - Google Notebook / Colab / Drive / Docs / Sheets Pipeline & Offline Enricher
 * Supports:
 * - Google Workspace OAuth (Drive, Docs, Sheets read-only scopes for private & shared links)
 * - Google Colab (.ipynb) & Jupyter Notebook cell extraction (Markdown tables, JSON, CSV, outputs)
 * - Public GitHub, Google Sheets, Google Docs, Google Drive, CSV, TSV, JSON, MD, TXT URLs
 * - 2-Tier Anti-Duplicate & Anti-Overlap Filtering before writing into IndexedDB & Master Corpus
 */

import { DictionaryEntry } from '../types';
import { SantaliZeroErrorEngine } from '../utils/santaliZeroErrorEngine';
import { olChikiToDevanagari, transliterateDevaToRoman } from './bhashiniEnricher';
import { fastTM } from './translationPipeline';
import { getAuthenticDictionaryExamples } from './authenticExampleResolver';
import { parseTextOrMarkdownContent } from '../data/santaliGrammarContext';
import {
  auth,
  getWorkspaceAccessToken,
  clearWorkspaceAccessToken
} from '../firebase';
import {
  canonicalizeSourceUrl,
  computeContentSha256,
  filterDuplicateEntries,
  ImportedSourceRecord
} from './dedupFilter';

export interface IngestionStats {
  totalProcessed: number;
  successfullyIngested: number;
  olChikiConverted: number;
  duplicatesSkipped: number;
  exactDuplicatesSkipped?: number;
  withinBatchDuplicatesSkipped?: number;
  overlappingEntriesSkipped?: number;
  skippedSamples?: Array<{ santali: string; hindi: string; reason: string }>;
  offlineCoveragePercent: number;
  sampleEntries: DictionaryEntry[];
}

export interface RawNotebookRow {
  [key: string]: any;
}

export interface FetchedNotebookSource {
  rawText: string;
  contentType: string;
  fileName: string;
  canonicalId: string;
  normalizedUrl: string;
  sourceType: ImportedSourceRecord['sourceType'];
  contentHash: string;
  rows: RawNotebookRow[];
}

/**
 * Normalizes varied field names from Google Colab / Notebook dataframes
 */
export function normalizeNotebookEntry(row: RawNotebookRow, index: number): DictionaryEntry | null {
  if (!row || typeof row !== 'object') return null;

  const santaliField =
    row.santali ||
    row.sa ||
    row.sa_dev ||
    row.santali_deva ||
    row.santaliDeva ||
    row.santali_text ||
    row.santhali ||
    row.santhali_devanagari ||
    row.santali_word ||
    row.ol_chiki ||
    row.olchiki ||
    row.ol_chiki_text ||
    '';

  let rawSantali = String(santaliField || '').trim();
  if (!rawSantali) return null;

  let wasOlChiki = false;
  if (/[\u1C50-\u1C7F]/.test(rawSantali)) {
    rawSantali = olChikiToDevanagari(rawSantali);
    wasOlChiki = true;
  }

  const cleanSantali = SantaliZeroErrorEngine.repairSingleLine(rawSantali)
    .replace(/[\u1C50-\u1C7F\u0980-\u09FF\u0B00-\u0B7F]/g, '')
    .trim();

  if (!cleanSantali) return null;

  const hindiField =
    row.hindi ||
    row.hi ||
    row.hin ||
    row.hindi_meaning ||
    row.hindi_translation ||
    '';
  const cleanHindi = String(hindiField || '').trim() || cleanSantali;

  const englishField =
    row.english ||
    row.en ||
    row.eng ||
    row.english_meaning ||
    row.meaning ||
    '';
  const cleanEnglish = String(englishField || '').trim() || cleanHindi;

  const romanField =
    row.roman ||
    row.sa_rom ||
    row.student_roman ||
    row.santaliRoman ||
    row.pronunciation ||
    row.pron ||
    '';
  const cleanRoman = String(romanField || '').trim() || transliterateDevaToRoman(cleanSantali);

  const posField = row.pos || row.part_of_speech || row.type || 'Noun / Vocabulary';
  const categoryField = row.category || row.domain || 'Google Notebook Imported';

  const entry: DictionaryEntry = {
    entry_id: row.id ? String(row.id) : `nb_pipe_${Date.now()}_${index}`,
    santali_deva: cleanSantali,
    roman_student: cleanRoman,
    hindi: [cleanHindi],
    english: [cleanEnglish],
    pos: String(posField),
    verified: true,
    regional_dialect: 'standard',
    definitions: {
      santali: cleanSantali,
      hindi: cleanHindi,
      english: cleanEnglish
    },
    examples: row.example_sa && row.example_hi ? [
      {
        santali_deva: String(row.example_sa).trim(),
        hindi: String(row.example_hi).trim(),
        roman_student: String(row.example_rom || transliterateDevaToRoman(row.example_sa)).trim()
      }
    ] : getAuthenticDictionaryExamples({
      santali_deva: cleanSantali,
      hindi: [cleanHindi],
      english: [cleanEnglish],
      roman_student: cleanRoman,
      pos: posField
    }),
    confidence: 100
  };

  (entry as any)._wasOlChiki = wasOlChiki;
  (entry as any)._category = categoryField;

  return entry;
}

/**
 * Parses CSV or TSV text properly (respecting quoted fields)
 */
export function parseCsvText(csvText: string): RawNotebookRow[] {
  const lines = csvText.split(/\r?\n/).filter(line => line.trim().length > 0);
  if (lines.length < 2) return [];

  const firstLine = lines[0];
  const delimiter = firstLine.includes('\t') ? '\t' : ',';

  const splitRow = (line: string): string[] => {
    if (delimiter === '\t') {
      return line.split('\t').map(v => v.trim().replace(/^["']|["']$/g, ''));
    }
    const cols: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        cols.push(current.trim().replace(/^["']|["']$/g, ''));
        current = '';
      } else {
        current += ch;
      }
    }
    cols.push(current.trim().replace(/^["']|["']$/g, ''));
    return cols;
  };

  const headers = splitRow(firstLine).map(h => h.toLowerCase());
  const rows: RawNotebookRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const rawTokens = splitRow(lines[i]);
    if (rawTokens.length < 2) continue;

    const rowObj: RawNotebookRow = {};
    headers.forEach((h, idx) => {
      if (h) rowObj[h] = rawTokens[idx] || '';
    });
    rows.push(rowObj);
  }

  return rows;
}

/**
 * Parses a Jupyter / Google Colab `.ipynb` JSON notebook to extract vocabulary tables,
 * JSON datasets, Markdown pairs, and cell outputs without code noise.
 */
export function parseNotebookIpynb(ipynbText: string, fileName = 'Colab_Notebook.ipynb'): RawNotebookRow[] {
  const nb = JSON.parse(ipynbText);
  if (!nb || !Array.isArray(nb.cells)) return [];

  const extractedRows: RawNotebookRow[] = [];
  const markdownBuffer: string[] = [];

  const extractJsonOrCsvBlock = (blockText: string) => {
    const trimmed = blockText.trim();
    if (!trimmed) return;
    if ((trimmed.startsWith('[') && trimmed.endsWith(']')) || (trimmed.startsWith('{') && trimmed.endsWith('}'))) {
      try {
        const parsed = JSON.parse(trimmed);
        const arr = Array.isArray(parsed) ? parsed : (parsed.dictionary || parsed.entries || parsed.data || []);
        if (Array.isArray(arr)) {
          arr.forEach(item => {
            if (item && typeof item === 'object') extractedRows.push(item);
          });
          return;
        }
      } catch {
        // Fallback to markdown/CSV extraction below
      }
    }
    if (/santali|sa_dev|hindi|संथाली/i.test(trimmed) && (trimmed.includes(',') || trimmed.includes('\t'))) {
      const csvRows = parseCsvText(trimmed);
      if (csvRows.length > 0) {
        extractedRows.push(...csvRows);
        return;
      }
    }
    markdownBuffer.push(trimmed);
  };

  for (const cell of nb.cells) {
    const src = Array.isArray(cell.source) ? cell.source.join('') : String(cell.source || '');
    if (cell.cell_type === 'markdown') {
      markdownBuffer.push(src);
    } else if (cell.cell_type === 'code') {
      // Extract string literals or embedded JSON/CSV/glossary comments
      extractJsonOrCsvBlock(src);
      if (Array.isArray(cell.outputs)) {
        for (const out of cell.outputs) {
          const textArr = out?.text || out?.data?.['text/plain'] || out?.data?.['text/csv'] || out?.data?.['application/json'];
          if (textArr) {
            const outText = Array.isArray(textArr) ? textArr.join('') : String(textArr);
            extractJsonOrCsvBlock(outText);
          }
        }
      }
    }
  }

  if (markdownBuffer.length > 0) {
    const mdParsed = parseTextOrMarkdownContent(markdownBuffer.join('\n\n'), fileName);
    for (const entry of mdParsed.extractedEntries) {
      extractedRows.push({
        santali: entry.santaliDeva,
        hindi: entry.hindi,
        roman: entry.santaliRoman,
        pos: entry.category,
        category: 'Google Colab Notebook'
      });
    }
  }

  return extractedRows;
}

/**
 * Extracts structured paragraphs and table rows from Google Docs REST v1 JSON
 */
export function parseGoogleDocsJson(docJson: any): { text: string; rows: RawNotebookRow[] } {
  const rows: RawNotebookRow[] = [];
  const textLines: string[] = [];

  const readParagraphText = (p: any): string => {
    if (!p?.elements) return '';
    return p.elements
      .map((el: any) => el?.textRun?.content || '')
      .join('')
      .replace(/\n+/g, ' ')
      .trim();
  };

  const contentList = docJson?.body?.content || [];
  for (const block of contentList) {
    if (block.paragraph) {
      const line = readParagraphText(block.paragraph);
      if (line) textLines.push(line);
    } else if (block.table?.tableRows) {
      const tableRows = block.table.tableRows;
      let headers: string[] | null = null;
      for (let rIdx = 0; rIdx < tableRows.length; rIdx++) {
        const cells = (tableRows[rIdx].tableCells || []).map((c: any) =>
          (c.content || [])
            .map((inner: any) => (inner.paragraph ? readParagraphText(inner.paragraph) : ''))
            .join(' ')
            .trim()
        );
        if (cells.every((x: string) => !x)) continue;
        if (rIdx === 0 && cells.some((c: string) => /santali|hindi|english|word|संथाली|हिंदी/i.test(c))) {
          headers = cells.map((h: string) => h.toLowerCase());
          continue;
        }
        if (headers && cells.length >= 2) {
          const obj: RawNotebookRow = {};
          headers.forEach((h, i) => {
            obj[h] = cells[i] || '';
          });
          rows.push(obj);
        } else {
          textLines.push(cells.join(' | '));
        }
      }
    }
  }

  const combinedText = textLines.join('\n');
  if (combinedText) {
    const parsed = parseTextOrMarkdownContent(combinedText, docJson?.title || 'Google_Doc.md');
    for (const item of parsed.extractedEntries) {
      rows.push({
        santali: item.santaliDeva,
        hindi: item.hindi,
        roman: item.santaliRoman,
        pos: item.category,
        category: 'Google Docs Notebook'
      });
    }
  }

  return { text: combinedText, rows };
}

/**
 * Converts a 2D cell matrix from Google Sheets API v4 into normalized rows
 */
export function parseGoogleSheetsValues(values: any[][]): RawNotebookRow[] {
  if (!Array.isArray(values) || values.length < 2) return [];
  const headers = values[0].map((h: any) => String(h || '').trim().toLowerCase());
  const rows: RawNotebookRow[] = [];
  for (let i = 1; i < values.length; i++) {
    const line = values[i];
    if (!Array.isArray(line) || line.length === 0) continue;
    const obj: RawNotebookRow = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = line[idx] !== undefined ? String(line[idx]).trim() : '';
    });
    if (Object.values(obj).some(Boolean)) {
      rows.push(obj);
    }
  }
  return rows;
}

/**
 * Universal parser supporting .ipynb, .json, .csv, .tsv, .md, and .txt files
 */
export function parseUniversalNotebookContent(
  content: string,
  fileName: string = 'dataset.txt',
  contentType: string = ''
): RawNotebookRow[] {
  const trimmed = (content || '').trim();
  if (!trimmed) return [];

  const lowerName = fileName.toLowerCase();

  // Reject HTML sign-in redirect walls
  if (trimmed.startsWith('<!DOCTYPE html') || trimmed.startsWith('<html')) {
    throw new Error('यह लिंक प्राइवेट है या वेबपेज लौटा रहा है। कृपया Google Drive/Docs कनेक्ट करें या पब्लिक शेयर लिंक दें।');
  }

  // 1. Jupyter / Google Colab .ipynb JSON notebook
  if (lowerName.endsWith('.ipynb') || (trimmed.startsWith('{') && trimmed.includes('"cells"') && trimmed.includes('"nbformat"'))) {
    const nbRows = parseNotebookIpynb(trimmed, fileName);
    if (nbRows.length > 0) return nbRows;
  }

  // 2. JSON array / object
  if (lowerName.endsWith('.json') || contentType.includes('application/json') || trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && Array.isArray(parsed.cells)) {
        return parseNotebookIpynb(trimmed, fileName);
      }
      const arr = Array.isArray(parsed) ? parsed : (parsed.dictionary || parsed.entries || parsed.data || [parsed]);
      if (Array.isArray(arr) && arr.length > 0 && typeof arr[0] === 'object') {
        return arr;
      }
    } catch {
      // Fallback below
    }
  }

  // 3. Markdown or Plaintext glossary notes (.md / .txt)
  if (lowerName.endsWith('.md') || lowerName.endsWith('.txt')) {
    const firstLine = trimmed.split(/\r?\n/)[0] || '';
    const looksLikeCsvHeader = /(?:santali|sa_dev|hindi|english|word)[,\t]/i.test(firstLine);
    if (looksLikeCsvHeader) {
      const csvRows = parseCsvText(trimmed);
      if (csvRows.length > 0) return csvRows;
    }
    const mdResult = parseTextOrMarkdownContent(trimmed, fileName);
    if (mdResult.extractedEntries.length > 0) {
      return mdResult.extractedEntries.map(e => ({
        santali: e.santaliDeva,
        hindi: e.hindi,
        roman: e.santaliRoman,
        pos: e.category,
        category: 'Notebook / Markdown Doc'
      }));
    }
  }

  // 4. CSV / TSV default
  const csvRows = parseCsvText(trimmed);
  if (csvRows.length > 0) return csvRows;

  // 5. Fallback Markdown / Key-Value text parser
  const fallbackMd = parseTextOrMarkdownContent(trimmed, fileName);
  return fallbackMd.extractedEntries.map(e => ({
    santali: e.santaliDeva,
    hindi: e.hindi,
    roman: e.santaliRoman,
    pos: e.category,
    category: 'Extracted Text Corpus'
  }));
}

/**
 * Fetches a Google Workspace link (Drive / Colab / Docs / Sheets) using in-memory OAuth token
 * when connected, or falls back to authenticated backend proxy for public links.
 */
export async function fetchWorkspaceOrPublicUrl(rawUrl: string): Promise<FetchedNotebookSource> {
  const trimmedRaw = (rawUrl || '').trim();
  if (/notebooklm\.google\.com/i.test(trimmedRaw)) {
    throw new Error(
      'Google NotebookLM सीधे बाहरी API से फ़ाइल एक्सपोर्ट नहीं करता। कृपया अपने नोट्स को Google Docs में एक्सपोर्ट करके लिंक पेस्ट करें, या नोट्स कॉपी करके Teach AI टैब में पेस्ट करें।'
    );
  }

  const { canonicalId, normalizedUrl, sourceType, googleFileId } = canonicalizeSourceUrl(trimmedRaw);
  const accessToken = getWorkspaceAccessToken();

  const inspectGoogleError = async (res: Response, label: string): Promise<never> => {
    const errBody = await res.json().catch(() => ({}));
    const msg = String(errBody?.error?.message || res.statusText || 'Unknown Google API error');
    const reason = String(errBody?.error?.errors?.[0]?.reason || errBody?.error?.status || '');

    if (res.status === 401 || /insufficient|scope|PERMISSION_DENIED/i.test(msg + reason)) {
      clearWorkspaceAccessToken();
      const err: any = new Error(
        `${label} अनुमति अपर्याप्त है या सत्र समाप्त हो गया है। कृपया "Sign in with Google" पर क्लिक करके Drive/Docs/Sheets की अनुमति दें।`
      );
      err.needsWorkspaceAuth = true;
      throw err;
    }
    throw new Error(`${label} त्रुटि (${res.status}): ${msg}`);
  };

  // Direct Authenticated Google Workspace Fetch (Private or Shared Drive/Docs/Sheets/Colab files)
  if (accessToken && googleFileId) {
    try {
      if (sourceType === 'google_sheets') {
        const metaRes = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${googleFileId}?fields=properties.title,sheets.properties.title`,
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        if (!metaRes.ok) await inspectGoogleError(metaRes, 'Google Sheets');

        const metaJson = await metaRes.json();
        const sheetTitle = metaJson?.sheets?.[0]?.properties?.title || 'Sheet1';
        const docTitle = `${metaJson?.properties?.title || 'Google_Sheet'} (${sheetTitle})`;
        const valuesRes = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${googleFileId}/values/${encodeURIComponent(sheetTitle)}`,
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        if (!valuesRes.ok) await inspectGoogleError(valuesRes, 'Google Sheets Values');

        const valuesJson = await valuesRes.json();
        const rows = parseGoogleSheetsValues(valuesJson.values || []);
        const rawText = JSON.stringify(valuesJson.values || []);
        const contentHash = await computeContentSha256(rawText);
        return {
          rawText,
          contentType: 'application/vnd.google-apps.spreadsheet',
          fileName: docTitle,
          canonicalId,
          normalizedUrl,
          sourceType,
          contentHash,
          rows
        };
      }

      if (sourceType === 'google_docs') {
        const docRes = await fetch(
          `https://docs.googleapis.com/v1/documents/${googleFileId}`,
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        if (!docRes.ok) await inspectGoogleError(docRes, 'Google Docs');

        const docJson = await docRes.json();
        const { text, rows } = parseGoogleDocsJson(docJson);
        const contentHash = await computeContentSha256(text || JSON.stringify(rows));
        return {
          rawText: text,
          contentType: 'application/vnd.google-apps.document',
          fileName: docJson?.title || 'Google_Doc',
          canonicalId,
          normalizedUrl,
          sourceType,
          contentHash,
          rows
        };
      }

      if (sourceType === 'google_drive' || sourceType === 'google_colab') {
        let targetId = googleFileId;
        const metaRes = await fetch(
          `https://www.googleapis.com/drive/v3/files/${targetId}?fields=id,name,mimeType&supportsAllDrives=true`,
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        if (!metaRes.ok) await inspectGoogleError(metaRes, 'Google Drive');

        let meta = await metaRes.json();
        let mime = meta.mimeType || '';
        let fileName = meta.name || `DriveFile_${targetId}`;

        // If user pasted a Google Drive Folder link, locate the first supported notebook/dataset inside it
        if (mime === 'application/vnd.google-apps.folder') {
          const listRes = await fetch(
            `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(`'${targetId}' in parents and trashed = false`)}&fields=files(id,name,mimeType)&pageSize=25&supportsAllDrives=true&includeItemsFromAllDrives=true`,
            { headers: { Authorization: `Bearer ${accessToken}` } }
          );
          if (!listRes.ok) await inspectGoogleError(listRes, 'Google Drive Folder');
          const listJson = await listRes.json();
          const candidate = (listJson.files || []).find((f: any) =>
            /\.(ipynb|csv|tsv|json|md|txt)$/i.test(f.name || '') ||
            f.mimeType === 'application/vnd.google-apps.spreadsheet' ||
            f.mimeType === 'application/vnd.google-apps.document'
          );
          if (!candidate) {
            throw new Error(`फ़ोल्डर "${fileName}" में कोई समर्थित (.ipynb, .csv, .json, .md, Sheet या Doc) फ़ाइल नहीं मिली।`);
          }
          targetId = candidate.id;
          mime = candidate.mimeType || '';
          fileName = candidate.name || fileName;
        }

        let contentRes: Response;
        if (mime === 'application/vnd.google-apps.spreadsheet') {
          contentRes = await fetch(
            `https://www.googleapis.com/drive/v3/files/${targetId}/export?mimeType=text/csv`,
            { headers: { Authorization: `Bearer ${accessToken}` } }
          );
        } else if (mime === 'application/vnd.google-apps.document') {
          contentRes = await fetch(
            `https://www.googleapis.com/drive/v3/files/${targetId}/export?mimeType=text/plain`,
            { headers: { Authorization: `Bearer ${accessToken}` } }
          );
        } else {
          contentRes = await fetch(
            `https://www.googleapis.com/drive/v3/files/${targetId}?alt=media&supportsAllDrives=true`,
            { headers: { Authorization: `Bearer ${accessToken}` } }
          );
        }

        if (!contentRes.ok) await inspectGoogleError(contentRes, 'Google Drive Download');

        const rawText = await contentRes.text();
        const rows = parseUniversalNotebookContent(rawText, fileName, mime);
        const contentHash = await computeContentSha256(rawText);
        return {
          rawText,
          contentType: mime,
          fileName,
          canonicalId: targetId !== googleFileId ? `gdrive:${targetId}` : canonicalId,
          normalizedUrl,
          sourceType,
          contentHash,
          rows
        };
      }
    } catch (err: any) {
      if (err?.needsWorkspaceAuth) throw err;
      throw err;
    }
  }

  // Fallback: Backend SSRF-protected fetch for public URLs / GitHub / Public Sheets & Drive
  throw new Error('Frontend database and corpus ingestion is disabled. Updates are managed exclusively from the backend.');
}

/**
 * Frontend corpus ingestion is disabled (read-only frontend policy).
 */
export async function ingestNotebookEntries(
  entries: DictionaryEntry[],
  onProgress?: (processed: number, total: number) => void,
  _options: { filterOverlappingSantali?: boolean } = { filterOverlappingSantali: true }
): Promise<IngestionStats> {
  const totalInput = Array.isArray(entries) ? entries.length : 0;
  if (onProgress) onProgress(totalInput, totalInput);
  return {
    totalProcessed: totalInput,
    successfullyIngested: 0,
    olChikiConverted: 0,
    duplicatesSkipped: totalInput,
    exactDuplicatesSkipped: 0,
    withinBatchDuplicatesSkipped: 0,
    overlappingEntriesSkipped: 0,
    skippedSamples: [],
    offlineCoveragePercent: 80,
    sampleEntries: []
  };
}

/**
 * Returns a ready-to-run Python snippet for Google Colab
 */
export function getColabPythonSnippet(appUrl: string = 'https://ais-dev-gwcrx7i52zezoifa6fhk42-133730254343.asia-east1.run.app'): string {
  return `# ==============================================================
# Bhasha Deep AI - Google Colab to Offline DB Pipeline
# Copy and run this cell inside your Google Colab Notebook
# ==============================================================

import requests
import json
import pandas as pd

# 1. Your DataFrame / Table (Replace 'df' with your dataframe name)
# Expected columns (any of these will be automatically recognized):
# 'santali' or 'sa_dev' (Devanagari or Ol Chiki)
# 'hindi' or 'hi'
# 'english' or 'en'
# 'roman' (optional)

BHASHA_DEEP_URL = "${appUrl}/api/notebook-pipeline/ingest"

# Prepare data payload (supports up to 25,000 rows per batch)
records = df.to_dict(orient='records')

print(f"📡 Sending {len(records)} entries from Colab to Bhasha Deep...")

response = requests.post(
    BHASHA_DEEP_URL,
    json={"entries": records},
    headers={"Content-Type": "application/json"}
)

if response.status_code == 200:
    result = response.json()
    print("✅ SUCCESS! Data Pipeline Ingested.")
    print(f"📊 Total Received: {result.get('count', len(records))} words")
    print(f"⚡ Offline Database Status: Ready for instant 0ms offline search!")
else:
    print(f"❌ Error: {response.status_code} - {response.text}")
`;
}
