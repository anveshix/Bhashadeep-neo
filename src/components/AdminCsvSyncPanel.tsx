import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  FileSpreadsheet,
  Upload,
  Plus,
  Trash2,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Download,
  Database,
} from 'lucide-react';
import { auth } from '../firebase';
import { localVectorCache } from '../lib/localVectorCache';

interface CsvManifestFile {
  fileKey: string;
  sha256: string;
  schemaStatus: string;
  rowsTotal: number;
  rowsValid: number;
  rowsRejected: number;
  syncedAtMs: number;
  isDropin: boolean;
}

interface CsvSyncStatusPayload {
  engine: string;
  dbFile: string;
  watchDirectory: string;
  watcherActive: boolean;
  syncVersion: number;
  totalCorpusEntries: number;
  dropinTemplateEntries: number;
  syncedFilesCount: number;
  lastSyncAtMs: number;
  files: CsvManifestFile[];
}

interface UploadReport {
  fileKey: string;
  validRows: number;
  rejectedRows: number;
  totalRows: number;
  sampleErrors?: Array<{ lineNumber: number; reason: string }>;
}

const SAMPLE_CSV_TEMPLATE = `id,hindi,santhali_devanagari,santali_ol_chiki,sa_rom,english,pos,category
SCH_001,नमस्ते और सुप्रभात,जोहार आर सागुन सेताक्,ᱡᱚᱦᱟᱨ ᱟᱨ ᱥᱟᱹᱜᱩᱱ ᱥᱮᱛᱟᱜ,johar ar sagun setak,Hello and good morning,Greeting,School Daily
SCH_002,कृपया अपनी किताब खोलें,दया काते आमाक् पुथी झिच् मे,ᱫᱟᱭᱟ ᱠᱟᱛᱮ ᱟᱢᱟᱜ ᱯᱩᱛᱷᱤ ᱡᱷᱤᱡᱽ ᱢᱮ,daya kate amak puthi jhij me,Please open your book,Classroom Instruction,School Daily
`;

function escapeCsvCell(val: string): string {
  const clean = (val || '').replace(/\r?\n/g, ' ').trim();
  if (clean.includes(',') || clean.includes('"')) {
    return `"${clean.replace(/"/g, '""')}"`;
  }
  return clean;
}

export const AdminCsvSyncPanel: React.FC = () => {
  const [status, setStatus] = useState<CsvSyncStatusPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [lastReport, setLastReport] = useState<UploadReport | null>(null);

  // CSV file / paste upload state
  const [uploadFilename, setUploadFilename] = useState('custom_corpus_batch.csv');
  const [csvText, setCsvText] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Quick single-row bilingual entry form
  const [quickHindi, setQuickHindi] = useState('');
  const [quickSantaliDeva, setQuickSantaliDeva] = useState('');
  const [quickSantaliOlck, setQuickSantaliOlck] = useState('');
  const [quickRoman, setQuickRoman] = useState('');
  const [quickEnglish, setQuickEnglish] = useState('');
  const [quickCategory, setQuickCategory] = useState('Admin Curated');

  const getAdminAuthHeaders = async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const currentUser = auth.currentUser;
    if (currentUser) {
      const token = await currentUser.getIdToken();
      headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
  };

  const loadStatus = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/corpus/sync-status', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setStatus(data);
      }
    } catch {
      setErrorMsg('Unable to fetch CSV synchronization status.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setErrorMsg('Please select a valid .csv file.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('CSV file exceeds the 5 MB upload limit.');
      return;
    }
    try {
      const text = await file.text();
      setUploadFilename(file.name);
      setCsvText(text);
    } catch {
      setErrorMsg('Failed to read the selected CSV file.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleUploadCsv = async () => {
    if (!csvText.trim()) {
      setErrorMsg('Select a .csv file or paste CSV rows first.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setLastReport(null);

    try {
      const headers = await getAdminAuthHeaders();
      const res = await fetch('/api/admin/csv-sync/upload', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          filename: uploadFilename.trim() || 'custom_corpus_batch.csv',
          csvContent: csvText,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setErrorMsg(data?.error || `Upload failed (HTTP ${res.status})`);
        if (data?.report) setLastReport(data.report);
        return;
      }

      if (data.syncStatus) setStatus(data.syncStatus);
      if (data.report) setLastReport(data.report);
      setSuccessMsg(
        `Synced ${data.fileKey}: ${data.report?.validRows ?? 0} valid entries committed atomically into SQLite WAL & live corpus (0 API tokens).`
      );
      setCsvText('');
      // Immediately refresh client vector cache with newly synced records
      void localVectorCache.syncFromBackendCsvFeed(160);
    } catch (err: any) {
      setErrorMsg(err?.message || 'CSV upload failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickAddRow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickHindi.trim() || !quickSantaliDeva.trim()) {
      setErrorMsg('Both Hindi and Santali (Devanagari) fields are required.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setLastReport(null);

    const rowId = `ADM_${Date.now()}`;
    const singleCsv = [
      'id,hindi,santhali_devanagari,santali_ol_chiki,sa_rom,english,pos,category',
      [
        rowId,
        escapeCsvCell(quickHindi),
        escapeCsvCell(quickSantaliDeva),
        escapeCsvCell(quickSantaliOlck),
        escapeCsvCell(quickRoman),
        escapeCsvCell(quickEnglish),
        'Curated Phrase',
        escapeCsvCell(quickCategory || 'Admin Curated'),
      ].join(','),
    ].join('\n');

    try {
      const headers = await getAdminAuthHeaders();
      const filename = `quick_entry_${Date.now()}.csv`;
      const res = await fetch('/api/admin/csv-sync/upload', {
        method: 'POST',
        headers,
        body: JSON.stringify({ filename, csvContent: singleCsv }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setErrorMsg(data?.error || 'Failed to add entry.');
        return;
      }

      if (data.syncStatus) setStatus(data.syncStatus);
      setSuccessMsg(`Added "${quickHindi.trim()}" → "${quickSantaliDeva.trim()}" (Ol Chiki & Roman auto-bridged) into live SQLite corpus.`);
      setQuickHindi('');
      setQuickSantaliDeva('');
      setQuickSantaliOlck('');
      setQuickRoman('');
      setQuickEnglish('');
      void localVectorCache.syncFromBackendCsvFeed(160);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to add entry.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteDropin = async (fileKey: string) => {
    const cleanName = fileKey.replace(/^dropin\//, '');
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const headers = await getAdminAuthHeaders();
      const res = await fetch(`/api/admin/csv-sync/file/${encodeURIComponent(cleanName)}`, {
        method: 'DELETE',
        headers,
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setErrorMsg(data?.error || `Delete failed (HTTP ${res.status})`);
        return;
      }
      if (data.syncStatus) setStatus(data.syncStatus);
      setSuccessMsg(`Removed ${fileKey} and pruned its entries atomically from SQLite WAL.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to delete CSV file.');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadSample = () => {
    const blob = new Blob([SAMPLE_CSV_TEMPLATE], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bhashadeep_sample_corpus.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Live Corpus Sync Summary Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900/70 border border-cyan-500/20 rounded-2xl p-4">
          <div className="text-xs text-slate-400">SQLite WAL Corpus Entries</div>
          <div className="text-2xl font-bold text-white font-mono tabular-nums mt-1">
            {status ? status.totalCorpusEntries.toLocaleString() : '—'}
          </div>
          <div className="text-[11px] text-emerald-400 mt-1">0% external API tokens on hit</div>
        </div>
        <div className="bg-slate-900/70 border border-cyan-500/20 rounded-2xl p-4">
          <div className="text-xs text-slate-400">Admin Drop-in Templates</div>
          <div className="text-2xl font-bold text-cyan-300 font-mono tabular-nums mt-1">
            {status ? status.dropinTemplateEntries.toLocaleString() : '—'}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Directory: data/csv_sync/</div>
        </div>
        <div className="bg-slate-900/70 border border-cyan-500/20 rounded-2xl p-4">
          <div className="text-xs text-slate-400">Live File Watcher</div>
          <div className="text-lg font-bold text-emerald-400 mt-1">
            {status?.watcherActive ? 'Active (Real-Time)' : 'Idle'}
          </div>
          <div className="text-[11px] text-slate-400 font-mono tabular-nums mt-1">
            Sync Version: v{status?.syncVersion ?? 0}
          </div>
        </div>
        <div className="bg-slate-900/70 border border-cyan-500/20 rounded-2xl p-4">
          <div className="text-xs text-slate-400">Synced CSV Sources</div>
          <div className="text-2xl font-bold text-white font-mono tabular-nums mt-1">
            {status ? status.syncedFilesCount : '—'}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Atomic WAL transactions</div>
        </div>
      </div>

      {/* Feedback Alerts */}
      {errorMsg && (
        <div className="p-4 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold">{errorMsg}</div>
            {lastReport?.sampleErrors && lastReport.sampleErrors.length > 0 && (
              <ul className="list-disc list-inside text-[11px] text-rose-300/90">
                {lastReport.sampleErrors.slice(0, 5).map((e, idx) => (
                  <li key={idx}>Line {e.lineNumber}: {e.reason}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold">{successMsg}</div>
            {lastReport && lastReport.rejectedRows > 0 && (
              <div className="text-[11px] text-amber-300">
                Note: {lastReport.rejectedRows} malformed row(s) were automatically skipped during schema validation.
              </div>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Upload / Paste CSV File Box (7 cols) */}
        <div className="lg:col-span-7 bg-slate-900/70 border border-cyan-500/25 rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <FileSpreadsheet className="w-5 h-5 text-cyan-400" />
              <div>
                <h3 className="text-base font-bold text-white">Upload or Paste Structured CSV</h3>
                <p className="text-xs text-slate-400">
                  Validates headers &amp; auto-bridges Ol Chiki / Devanagari / Roman scripts before atomic SQLite commit.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDownloadSample}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-cyan-300 flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Sample CSV</span>
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={uploadFilename}
              onChange={e => setUploadFilename(e.target.value)}
              placeholder="filename.csv"
              className="flex-1 bg-slate-950 border border-cyan-500/30 rounded-xl px-3.5 py-2 text-xs text-white font-mono outline-none focus:border-cyan-400"
            />
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileSelected}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-cyan-500/30 text-xs font-bold text-cyan-200 flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              <span>Choose .CSV File</span>
            </button>
          </div>

          <textarea
            rows={7}
            value={csvText}
            onChange={e => setCsvText(e.target.value)}
            placeholder={`id,hindi,santhali_devanagari,santali_ol_chiki,sa_rom,english,pos,category\nSCH_01,विद्यालय में आपका स्वागत है,आसड़ा रे आम सागुन दाराम,,asra re am sagun daram,Welcome to school,Template,School`}
            className="w-full bg-slate-950 border border-cyan-500/30 rounded-xl p-3.5 text-xs text-slate-100 font-mono placeholder:text-slate-600 outline-none focus:border-cyan-400 resize-y"
          />

          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] text-slate-400">
              Required headers: Hindi or English + Santali Devanagari or Ol Chiki (max 5 MB).
            </span>
            <button
              type="button"
              disabled={busy || !csvText.trim()}
              onClick={handleUploadCsv}
              className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-bold text-xs flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Upload className="w-4 h-4" />
              <span>{busy ? 'Validating & Syncing...' : 'Validate & Sync CSV Now'}</span>
            </button>
          </div>
        </div>

        {/* Quick Single Bilingual Entry Form (5 cols) */}
        <form
          onSubmit={handleQuickAddRow}
          className="lg:col-span-5 bg-slate-900/70 border border-emerald-500/25 rounded-2xl p-6 space-y-3.5"
        >
          <div className="flex items-center gap-2">
            <Plus className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="text-base font-bold text-white">Quick-Add Curated Entry</h3>
              <p className="text-xs text-slate-400">Add a single verified phrase directly to live CSV sync.</p>
            </div>
          </div>

          <div className="space-y-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">Hindi *</label>
              <input
                type="text"
                required
                value={quickHindi}
                onChange={e => setQuickHindi(e.target.value)}
                placeholder="उदाहरण: आज विद्यालय खुला है"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">Santali (Devanagari) *</label>
              <input
                type="text"
                required
                value={quickSantaliDeva}
                onChange={e => setQuickSantaliDeva(e.target.value)}
                placeholder="उदाहरण: तेहेंञ आसड़ा झिच् मेनाक् आ"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">Ol Chiki (Auto if blank)</label>
                <input
                  type="text"
                  value={quickSantaliOlck}
                  onChange={e => setQuickSantaliOlck(e.target.value)}
                  placeholder="Auto-generated"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">Roman (Auto if blank)</label>
                <input
                  type="text"
                  value={quickRoman}
                  onChange={e => setQuickRoman(e.target.value)}
                  placeholder="Auto-generated"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">English (Optional)</label>
                <input
                  type="text"
                  value={quickEnglish}
                  onChange={e => setQuickEnglish(e.target.value)}
                  placeholder="School is open today"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">Category</label>
                <input
                  type="text"
                  value={quickCategory}
                  onChange={e => setQuickCategory(e.target.value)}
                  placeholder="School Administration"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy || !quickHindi.trim() || !quickSantaliDeva.trim()}
            className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>{busy ? 'Saving...' : 'Commit Entry to Live Corpus'}</span>
          </button>
        </form>
      </div>

      {/* Synchronized CSV Manifest Table */}
      <div className="bg-slate-900/70 border border-cyan-500/20 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-cyan-500/20 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-bold text-white">Active Synchronized CSV Datasets</h3>
          </div>
          <button
            type="button"
            onClick={() => void loadStatus()}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-cyan-300 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950 text-cyan-300 uppercase text-[10px] tracking-wider border-b border-slate-800">
              <tr>
                <th className="p-3.5">CSV File</th>
                <th className="p-3.5">Tier</th>
                <th className="p-3.5">Schema</th>
                <th className="p-3.5 text-right">Valid Rows</th>
                <th className="p-3.5 text-right">Rejected</th>
                <th className="p-3.5 text-right">Last Synced</th>
                <th className="p-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 font-mono tabular-nums">
              {!status || status.files.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-slate-500 font-sans">
                    {loading ? 'Loading synchronized CSV registry...' : 'No CSV files synchronized yet.'}
                  </td>
                </tr>
              ) : (
                status.files.map(file => (
                  <tr key={file.fileKey} className="hover:bg-slate-800/40">
                    <td className="p-3.5 font-sans font-semibold text-white">{file.fileKey}</td>
                    <td className="p-3.5 font-sans text-slate-300">
                      {file.isDropin ? 'Admin Drop-in' : 'Baseline Corpus'}
                    </td>
                    <td className="p-3.5">
                      <span
                        className={
                          file.schemaStatus === 'valid'
                            ? 'text-emerald-400 font-semibold'
                            : 'text-amber-400 font-semibold'
                        }
                      >
                        {file.schemaStatus}
                      </span>
                    </td>
                    <td className="p-3.5 text-right text-slate-200">{file.rowsValid.toLocaleString()}</td>
                    <td className="p-3.5 text-right text-slate-400">{file.rowsRejected.toLocaleString()}</td>
                    <td className="p-3.5 text-right text-slate-400">
                      {file.syncedAtMs ? new Date(file.syncedAtMs).toLocaleTimeString() : '—'}
                    </td>
                    <td className="p-3.5 text-right">
                      {file.isDropin ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDeleteDropin(file.fileKey)}
                          className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 font-sans font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Remove</span>
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-500 font-sans">Protected</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
