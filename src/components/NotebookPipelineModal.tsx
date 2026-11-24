import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import {
  Database,
  X,
  Link2,
  UploadCloud,
  Terminal,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Copy,
  Check,
  Zap,
  ShieldCheck,
  Sparkles,
  RefreshCw,
  HardDrive,
  Filter,
  Trash2,
  FileCode2,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  Download
} from 'lucide-react';
import {
  normalizeNotebookEntry,
  ingestNotebookEntries,
  getColabPythonSnippet,
  parseUniversalNotebookContent,
  fetchWorkspaceOrPublicUrl,
  IngestionStats,
  FetchedNotebookSource
} from '../lib/notebookPipeline';
import SantaliDictionaryCache from '../lib/indexeddb_loader';
import {
  checkDuplicateSource,
  recordImportedSource,
  getImportedSources,
  removeImportedSource,
  clearAllImportedSources,
  computeContentSha256,
  filterDuplicateEntries,
  ImportedSourceRecord,
  DuplicateSourceCheckResult,
  EntryDedupResult
} from '../lib/dedupFilter';
import {
  connectGoogleWorkspace,
  hasWorkspaceAccessToken
} from '../firebase';
import { DictionaryEntry } from '../types';
import { initialDictionary } from '../data/dictionary';

interface NotebookPipelineModalProps {
  isOpen: boolean;
  onClose: () => void;
  onEnriched?: (count: number) => void;
}

const GoogleGLogo = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
    />
  </svg>
);

export const NotebookPipelineModal: React.FC<NotebookPipelineModalProps> = ({
  isOpen,
  onClose,
  onEnriched
}) => {
  const [activeTab, setActiveTab] = useState<'url' | 'file' | 'colab'>('url');

  // Google Workspace OAuth Connection State
  const [workspaceConnected, setWorkspaceConnected] = useState<boolean>(false);
  const [isConnectingWorkspace, setIsConnectingWorkspace] = useState<boolean>(false);
  const [needsWorkspacePrompt, setNeedsWorkspacePrompt] = useState<boolean>(false);

  // Anti-Duplicate & Overlap Filter Controls
  const [blockDuplicateFiles, setBlockDuplicateFiles] = useState<boolean>(true);
  const [filterOverlapping, setFilterOverlapping] = useState<boolean>(true);
  const [importedSources, setImportedSources] = useState<ImportedSourceRecord[]>([]);
  const [showRegistry, setShowRegistry] = useState<boolean>(false);
  const [confirmClearRegistry, setConfirmClearRegistry] = useState<boolean>(false);

  // URL Sync State
  const [syncUrl, setSyncUrl] = useState('');
  const [isUrlLoading, setIsUrlLoading] = useState(false);
  const [pendingDuplicateSource, setPendingDuplicateSource] = useState<{
    fetched: FetchedNotebookSource;
    check: DuplicateSourceCheckResult;
  } | null>(null);

  // File Upload State
  const [dragActive, setDragActive] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [selectedFileHash, setSelectedFileHash] = useState<string | null>(null);
  const [fileDuplicateCheck, setFileDuplicateCheck] = useState<DuplicateSourceCheckResult | null>(null);
  const [fileDedupPreview, setFileDedupPreview] = useState<EntryDedupResult | null>(null);
  const [fileNormalizedEntries, setFileNormalizedEntries] = useState<DictionaryEntry[]>([]);
  const [parsedRows, setParsedRows] = useState<any[]>([]);
  const [isFileLoading, setIsFileLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Ingestion & Progress State
  const [isIngesting, setIsIngesting] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [stats, setStats] = useState<IngestionStats | null>(null);
  const [showSkippedSamples, setShowSkippedSamples] = useState(false);

  // Colab Python Pipeline State
  const [copiedCode, setCopiedCode] = useState(false);
  const [pendingBatches, setPendingBatches] = useState<any[]>([]);
  const [isCheckingPending, setIsCheckingPending] = useState(false);

  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 5000);
  };

  const handleExportVocabularyCsv = () => {
    try {
      if (!initialDictionary || initialDictionary.length === 0) {
        showToast('निर्यात करने के लिए कोई शब्दावली प्रविष्टि नहीं मिली।', 'error');
        return;
      }

      let csvContent = "id,santali_deva,hindi,english,pos,roman\n";
      initialDictionary.forEach((e: any) => {
        const id = `"${String(e.entry_id || '').replace(/"/g, '""')}"`;
        const sa = `"${String(e.santali_deva || '').replace(/"/g, '""')}"`;
        const hi = `"${Array.isArray(e.hindi) ? e.hindi.join(' / ') : String(e.hindi || '')}"`.replace(/"/g, '""');
        const en = `"${Array.isArray(e.english) ? e.english.join(' / ') : String(e.english || '')}"`.replace(/"/g, '""');
        const pos = `"${String(e.pos || 'General').replace(/"/g, '""')}"`;
        const rom = `"${String(e.roman_student || '').replace(/"/g, '""')}"`;
        csvContent += `${id},${sa},${hi},${en},${pos},${rom}\n`;
      });

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bhasha-deep-vocabulary-backup-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('शब्दावली डेटाबेस सफलतापूर्वक CSV के रूप में निर्यात (Export) हो गया!', 'success');
    } catch (err: any) {
      showToast(`निर्यात त्रुटि: ${err.message}`, 'error');
    }
  };

  const refreshRegistry = () => {
    setImportedSources(getImportedSources());
  };

  // Poll for any incoming batches sent from Google Colab & refresh workspace connection status
  const checkPendingBatches = async () => {
    setIsCheckingPending(true);
    try {
      const res = await fetch('/api/notebook-pipeline/pending');
      if (res.ok) {
        const data = await res.json();
        setPendingBatches(data.batches || []);
      }
    } catch {}
    setIsCheckingPending(false);
  };

  useEffect(() => {
    if (isOpen) {
      setWorkspaceConnected(hasWorkspaceAccessToken());
      refreshRegistry();
      checkPendingBatches();
      const interval = setInterval(checkPendingBatches, 8000);
      return () => clearInterval(interval);
    }
  }, [isOpen]);

  // Recompute file dedup preview if user toggles overlap filter while file is staged
  useEffect(() => {
    if (fileNormalizedEntries.length > 0) {
      setFileDedupPreview(
        filterDuplicateEntries(fileNormalizedEntries, {
          filterOverlappingSantali: filterOverlapping
        })
      );
    }
  }, [filterOverlapping, fileNormalizedEntries]);

  const handleConnectWorkspace = async (retryPendingUrl = false) => {
    setIsConnectingWorkspace(true);
    try {
      await connectGoogleWorkspace();
      setWorkspaceConnected(true);
      setNeedsWorkspacePrompt(false);
      showToast('Google Drive, Docs और Sheets सफलतापूर्वक कनेक्ट हो गए! अब आप निजी लिंक भी सीधे इम्पोर्ट कर सकते हैं।', 'success');
      if (retryPendingUrl && syncUrl.trim()) {
        setTimeout(() => {
          handleUrlSync();
        }, 120);
      }
    } catch (err: any) {
      showToast(err?.message || 'Google Workspace कनेक्शन पूरा नहीं हुआ। कृपया पॉपअप की अनुमति दें।', 'error');
    } finally {
      setIsConnectingWorkspace(false);
    }
  };

  const normalizeRawRows = (rawRows: any[]): DictionaryEntry[] => {
    const normalizedEntries: DictionaryEntry[] = [];
    rawRows.forEach((row, idx) => {
      const entry = normalizeNotebookEntry(row, idx);
      if (entry) {
        normalizedEntries.push(entry);
      }
    });
    return normalizedEntries;
  };

  const commitNormalizedEntries = async (
    normalizedEntries: DictionaryEntry[],
    sourceMeta?: {
      sourceId: string;
      canonicalUrl?: string;
      fileName: string;
      sourceType: ImportedSourceRecord['sourceType'];
      contentHash: string;
      totalRows: number;
    }
  ) => {
    setIsIngesting(true);
    setProgress({ current: 0, total: normalizedEntries.length });

    try {
      const result = await ingestNotebookEntries(
        normalizedEntries,
        (curr, tot) => setProgress({ current: curr, total: tot }),
        { filterOverlappingSantali: filterOverlapping }
      );

      setStats(result);
      setShowSkippedSamples(false);

      if (sourceMeta) {
        recordImportedSource({
          sourceId: sourceMeta.sourceId,
          canonicalUrl: sourceMeta.canonicalUrl,
          fileName: sourceMeta.fileName,
          sourceType: sourceMeta.sourceType,
          contentHash: sourceMeta.contentHash,
          importedAt: Date.now(),
          totalRows: sourceMeta.totalRows,
          uniqueAdded: result.successfullyIngested,
          duplicatesSkipped: result.duplicatesSkipped
        });
        refreshRegistry();
      }

      if (result.successfullyIngested > 0 && onEnriched) {
        onEnriched(result.successfullyIngested);
      }

      if (result.successfullyIngested === 0) {
        showToast(
          `सभी ${result.duplicatesSkipped} शब्द पहले से ही डेटाबेस में मौजूद थे — कोई डुप्लिकेट नहीं जोड़ा गया।`,
          'info'
        );
      } else {
        showToast(
          `${result.successfullyIngested} नये शब्द सहेजे गए! (${result.duplicatesSkipped} डुप्लिकेट/ओवरलैपिंग प्रविष्टियाँ स्वतः हटाई गईं)`,
          'success'
        );
      }
    } catch (err: any) {
      console.warn('Ingest error:', err?.message || err);
      showToast(`डेटाबेस इनजेशन त्रुटि: ${err.message}`, 'error');
    } finally {
      setIsIngesting(false);
    }
  };

  // Handle URL / Notebook Link Fetch & 2-Tier Dedup Ingest
  const handleUrlSync = async () => {
    const cleanUrl = syncUrl.trim();
    if (!cleanUrl) {
      showToast('कृपया एक वैध Google Colab, Drive, Docs, Sheets या GitHub URL दर्ज करें।', 'error');
      return;
    }

    setIsUrlLoading(true);
    setPendingDuplicateSource(null);
    setNeedsWorkspacePrompt(false);

    try {
      const fetched = await fetchWorkspaceOrPublicUrl(cleanUrl);

      if (fetched.rows.length === 0) {
        showToast('इस लिंक से कोई संथाली-हिंदी शब्दावली डेटा नहीं मिला। कृपया फ़ाइल फ़ॉर्मेट या कॉलम जांचें।', 'error');
        setIsUrlLoading(false);
        return;
      }

      // Tier 1: File / Canonical Link / Content Hash Duplicate Check
      const dupCheck = checkDuplicateSource({
        sourceId: fetched.canonicalId,
        contentHash: fetched.contentHash,
        fileName: fetched.fileName
      });

      if (dupCheck.isDuplicate && blockDuplicateFiles) {
        setPendingDuplicateSource({ fetched, check: dupCheck });
        showToast('डुप्लिकेट फ़ाइल/लिंक पहचाना गया! मेसी ओवरलैप रोकने के लिए इनजेशन रोका गया है।', 'info');
        setIsUrlLoading(false);
        return;
      }

      const normalized = normalizeRawRows(fetched.rows);
      if (normalized.length === 0) {
        showToast('कोई मान्य संथाली शब्द नहीं मिला। फ़ील्ड नाम (santali, hindi, english) जांचें।', 'error');
        setIsUrlLoading(false);
        return;
      }

      await commitNormalizedEntries(normalized, {
        sourceId: fetched.canonicalId,
        canonicalUrl: fetched.normalizedUrl,
        fileName: fetched.fileName,
        sourceType: fetched.sourceType,
        contentHash: fetched.contentHash,
        totalRows: fetched.rows.length
      });
    } catch (err: any) {
      if (err?.needsWorkspaceAuth) {
        setNeedsWorkspacePrompt(true);
        setWorkspaceConnected(hasWorkspaceAccessToken());
        showToast(err.message, 'info');
      } else {
        showToast(`लिंक फ़ेच त्रुटि: ${err.message}`, 'error');
      }
    } finally {
      setIsUrlLoading(false);
    }
  };

  // Scan an already-imported link ONLY for brand-new unique rows (Diff Scan)
  const handleForceDiffScanUrl = async () => {
    if (!pendingDuplicateSource) return;
    const { fetched } = pendingDuplicateSource;
    setPendingDuplicateSource(null);

    const normalized = normalizeRawRows(fetched.rows);
    if (normalized.length === 0) {
      showToast('इस फ़ाइल में कोई मान्य प्रविष्टि नहीं मिली।', 'error');
      return;
    }

    await commitNormalizedEntries(normalized, {
      sourceId: fetched.canonicalId,
      canonicalUrl: fetched.normalizedUrl,
      fileName: fetched.fileName,
      sourceType: fetched.sourceType,
      contentHash: fetched.contentHash,
      totalRows: fetched.rows.length
    });
  };

  // Handle File Input (.ipynb, .csv, .json, .tsv, .md, .txt)
  const handleFileChange = async (file: File) => {
    if (!file) return;
    setSelectedFileName(file.name);
    setIsFileLoading(true);
    setFileDuplicateCheck(null);
    setFileDedupPreview(null);
    setFileNormalizedEntries([]);
    setParsedRows([]);

    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const content = String(e.target?.result || '');
        const hash = await computeContentSha256(content);
        setSelectedFileHash(hash);

        const dupCheck = checkDuplicateSource({
          fileName: file.name,
          contentHash: hash
        });
        setFileDuplicateCheck(dupCheck);

        const items = parseUniversalNotebookContent(content, file.name, file.type);
        setParsedRows(items);

        const normalized = normalizeRawRows(items);
        setFileNormalizedEntries(normalized);

        const preview = filterDuplicateEntries(normalized, {
          filterOverlappingSantali: filterOverlapping
        });
        setFileDedupPreview(preview);

        if (dupCheck.isDuplicate && blockDuplicateFiles) {
          showToast(`"${file.name}" फ़ाइल पहले से इम्पोर्ट की जा चुकी है (${preview.uniqueEntries.length} नये संभावित शब्द)।`, 'info');
        } else {
          showToast(
            `${items.length} पंक्तियाँ पढ़ी गईं — ${preview.uniqueEntries.length} नये शब्द, ${preview.totalSkipped} डुप्लिकेट फ़िल्टर हुए।`,
            'info'
          );
        }
      } catch (err: any) {
        showToast(`फ़ाइल पढ़ने में त्रुटि: ${err.message}`, 'error');
      } finally {
        setIsFileLoading(false);
      }
    };
    reader.readAsText(file);
  };

  const handleIngestSelectedFile = async () => {
    if (fileNormalizedEntries.length === 0 || !selectedFileName) return;
    const hash = selectedFileHash || `file_${selectedFileName}_${fileNormalizedEntries.length}`;
    const ext = selectedFileName.toLowerCase();
    const sourceType: ImportedSourceRecord['sourceType'] = ext.endsWith('.ipynb')
      ? 'google_colab'
      : ext.endsWith('.md') || ext.endsWith('.txt')
      ? 'markdown_doc'
      : 'local_file';

    await commitNormalizedEntries(fileNormalizedEntries, {
      sourceId: `file:${hash}`,
      fileName: selectedFileName,
      sourceType,
      contentHash: hash,
      totalRows: parsedRows.length
    });
  };

  // Ingest a batch received via Colab python script (with Tier-2 Dedup)
  const handleIngestColabBatch = async (batchId: string) => {
    try {
      const res = await fetch(`/api/notebook-pipeline/batch/${batchId}`);
      if (!res.ok) throw new Error('Batch not found');
      const data = await res.json();
      const rawRows = data.entries || [];
      const normalized = normalizeRawRows(rawRows);
      const batchHash = await computeContentSha256(JSON.stringify(rawRows));

      await commitNormalizedEntries(normalized, {
        sourceId: `colab_batch:${batchId}`,
        fileName: `Colab_Stream_${batchId.slice(0, 8)}`,
        sourceType: 'google_colab',
        contentHash: batchHash,
        totalRows: rawRows.length
      });
      checkPendingBatches();
    } catch (err: any) {
      showToast(`Colab बैच इनजेशन में त्रुटि: ${err.message}`, 'error');
    }
  };

  const copySnippet = () => {
    const snippet = getColabPythonSnippet(window.location.origin);
    navigator.clipboard.writeText(snippet);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 3000);
    showToast('Colab कोड कॉपी किया गया! इसे अपनी Google Notebook में रन करें।', 'success');
  };

  const handleRemoveSource = (sourceId: string) => {
    removeImportedSource(sourceId);
    refreshRegistry();
    showToast('स्रोत रिकॉर्ड फ़िल्टर सूची से हटाया गया।', 'info');
  };

  const handleClearRegistry = () => {
    clearAllImportedSources();
    refreshRegistry();
    setConfirmClearRegistry(false);
    setFileDuplicateCheck(null);
    setPendingDuplicateSource(null);
    showToast('आयातित फ़ाइलों की डुप्लिकेट जांच सूची साफ़ कर दी गई।', 'info');
  };

  const formatSourceTypeLabel = (type: ImportedSourceRecord['sourceType']) => {
    switch (type) {
      case 'google_colab': return 'Colab / .ipynb';
      case 'google_drive': return 'Google Drive';
      case 'google_docs': return 'Google Docs';
      case 'google_sheets': return 'Google Sheets';
      case 'markdown_doc': return 'Markdown / Text';
      case 'url': return 'Web / GitHub Link';
      default: return 'Local File';
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 15 }}
        className="relative w-full max-w-4xl bg-[var(--card-bg)] border border-[var(--border)] rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Header */}
        <div className="p-5 border-b border-[var(--border)] bg-gradient-to-r from-emerald-950/40 via-teal-950/20 to-[var(--card-bg)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 shrink-0">
              <Database className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold text-lg text-[var(--text)]">
                  Notebook, Drive & Colab Link Pipeline
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  2-Tier Anti-Duplicate Active
                </span>
              </div>
              <p className="text-xs text-[var(--text-muted)] truncate">
                Google Colab (.ipynb), Drive, Docs, Sheets या GitHub लिंक से सुरक्षित रूप से संथाली शब्द जोड़ें — बिना किसी डुप्लिकेट या ओवरलैप के
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-sunken)] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Toast */}
        {toastMessage && (
          <div className={`px-4 py-2.5 text-xs font-semibold flex items-center gap-2 border-b ${
            toastMessage.type === 'success'
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
              : toastMessage.type === 'error'
              ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
              : 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30'
          }`}>
            {toastMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{toastMessage.text}</span>
          </div>
        )}

        {/* Google Workspace OAuth & Dedup Controls Bar */}
        <div className="px-5 py-3 bg-[var(--surface-sunken)]/70 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
          {/* Official-style Google Sign-In / Workspace Connect Control */}
          <div className="flex items-center gap-2.5 flex-wrap">
            {workspaceConnected ? (
              <div className="flex items-center gap-2">
                <span className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-xs font-bold flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  Google Drive / Docs / Sheets Connected
                </span>
                <button
                  onClick={() => handleConnectWorkspace(Boolean(syncUrl.trim()))}
                  disabled={isConnectingWorkspace}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-[var(--card-bg)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
                  title="सत्र रीफ़्रेश करें"
                >
                  {isConnectingWorkspace ? 'कनेक्ट हो रहा है...' : 'Switch Account'}
                </button>
              </div>
            ) : (
              <button
                onClick={() => handleConnectWorkspace(Boolean(syncUrl.trim()))}
                disabled={isConnectingWorkspace}
                className={`px-3.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border text-xs font-semibold flex items-center gap-2 shadow-sm transition-all cursor-pointer ${
                  needsWorkspacePrompt
                    ? 'border-amber-400 ring-2 ring-amber-400/50 animate-pulse'
                    : 'border-slate-300'
                }`}
              >
                {isConnectingWorkspace ? (
                  <Loader2 className="w-4 h-4 animate-spin text-slate-600" />
                ) : (
                  <GoogleGLogo />
                )}
                <span>Sign in with Google (Drive / Docs / Sheets)</span>
              </button>
            )}
          </div>

          {/* 2-Tier Anti-Duplicate Toggles */}
          <div className="flex items-center gap-4 flex-wrap text-xs">
            <label className="flex items-center gap-1.5 cursor-pointer text-[var(--text)] select-none">
              <input
                type="checkbox"
                checked={blockDuplicateFiles}
                onChange={(e) => setBlockDuplicateFiles(e.target.checked)}
                className="accent-emerald-500 w-3.5 h-3.5 rounded cursor-pointer"
              />
              <span className="font-semibold">डुप्लिकेट फ़ाइल/लिंक ब्लॉक करें</span>
            </label>

            <label className="flex items-center gap-1.5 cursor-pointer text-[var(--text)] select-none">
              <input
                type="checkbox"
                checked={filterOverlapping}
                onChange={(e) => setFilterOverlapping(e.target.checked)}
                className="accent-emerald-500 w-3.5 h-3.5 rounded cursor-pointer"
              />
              <span className="font-semibold">ओवरलैपिंग शब्द फ़िल्टर करें</span>
            </label>

            <button
              onClick={() => setShowRegistry(!showRegistry)}
              className="px-2.5 py-1 rounded-lg bg-[var(--card-bg)] border border-[var(--border)] text-[11px] font-bold text-cyan-300 hover:border-cyan-500/40 flex items-center gap-1.5 cursor-pointer"
            >
              <Filter className="w-3.5 h-3.5" />
              <span>फ़िल्टर लॉग ({importedSources.length})</span>
            </button>
          </div>
        </div>

        {/* Collapsible Imported Sources Filter Registry */}
        {showRegistry && (
          <div className="px-5 py-3 bg-[#09121a] border-b border-[var(--border)] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-cyan-300 flex items-center gap-1.5">
                <HardDrive className="w-3.5 h-3.5" />
                ट्रैक की गई फ़ाइलें और नोटबुक लिंक (SHA-256 & Source Registry)
              </span>
              {importedSources.length > 0 && (
                confirmClearRegistry ? (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-amber-300">सभी रिकॉर्ड साफ़ करें?</span>
                    <button
                      onClick={handleClearRegistry}
                      className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                    >
                      हाँ, साफ़ करें
                    </button>
                    <button
                      onClick={() => setConfirmClearRegistry(false)}
                      className="px-2 py-1 rounded bg-slate-700 text-slate-200 text-[10px] cursor-pointer"
                    >
                      रद्द करें
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setConfirmClearRegistry(true)}
                    className="text-[11px] text-rose-400 hover:text-rose-300 font-semibold cursor-pointer"
                  >
                    रजिस्ट्री साफ़ करें
                  </button>
                )
              )}
            </div>

            {importedSources.length === 0 ? (
              <p className="text-[11px] text-[var(--text-muted)]">
                अभी तक कोई नोटबुक लिंक या फ़ाइल दर्ज नहीं हुई है। इम्पोर्ट करने पर फ़ाइल का SHA-256 और लिंक ID यहाँ सहेजा जाएगा।
              </p>
            ) : (
              <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                {importedSources.map((src) => (
                  <div
                    key={src.sourceId + src.contentHash}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[var(--card-bg)] border border-[var(--border)] text-[11px]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-bold text-[10px] shrink-0">
                        {formatSourceTypeLabel(src.sourceType)}
                      </span>
                      <span className="font-semibold text-[var(--text)] truncate">
                        {src.fileName}
                      </span>
                      <span className="text-[10px] text-[var(--text-muted)] shrink-0">
                        +{src.uniqueAdded} नये • {src.duplicatesSkipped} छोड़े गए
                      </span>
                    </div>
                    <button
                      onClick={() => handleRemoveSource(src.sourceId)}
                      title="फ़िल्टर रिकॉर्ड हटाएं"
                      className="p-1 text-rose-400 hover:bg-rose-500/15 rounded-lg cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tabs */}
        <div className="px-6 pt-3 flex gap-2 border-b border-[var(--border)] bg-[var(--card-bg)] overflow-x-auto">
          <button
            onClick={() => setActiveTab('url')}
            className={`px-4 py-2.5 rounded-t-xl text-xs font-bold flex items-center gap-2 transition-all border-b-2 cursor-pointer whitespace-nowrap ${
              activeTab === 'url'
                ? 'border-emerald-500 text-emerald-400 bg-emerald-500/10'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <Link2 className="w-4 h-4" />
            <span>1. नोटबुक / Drive / Docs / Sheets लिंक</span>
          </button>

          <button
            onClick={() => setActiveTab('file')}
            className={`px-4 py-2.5 rounded-t-xl text-xs font-bold flex items-center gap-2 transition-all border-b-2 cursor-pointer whitespace-nowrap ${
              activeTab === 'file'
                ? 'border-emerald-500 text-emerald-400 bg-emerald-500/10'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <UploadCloud className="w-4 h-4" />
            <span>2. फ़ाइल अपलोड (.ipynb / CSV / JSON / MD)</span>
          </button>

          <button
            onClick={() => setActiveTab('colab')}
            className={`px-4 py-2.5 rounded-t-xl text-xs font-bold flex items-center gap-2 transition-all border-b-2 cursor-pointer whitespace-nowrap ${
              activeTab === 'colab'
                ? 'border-emerald-500 text-emerald-400 bg-emerald-500/10'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <Terminal className="w-4 h-4" />
            <span>3. Google Colab Python स्ट्रीम</span>
            {pendingBatches.length > 0 && (
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            )}
          </button>
        </div>

        {/* Tab Contents */}
        <div className="p-6 flex-1 overflow-y-auto space-y-5">
          {/* TAB 1: Direct URL / Workspace Link Sync */}
          {activeTab === 'url' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-950/20 to-teal-950/10 border border-emerald-500/20">
                <h4 className="text-sm font-bold text-emerald-300 mb-1 flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-emerald-400" />
                  Google Colab (.ipynb), Drive, Docs, Sheets & GitHub Link Sync
                </h4>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  अपनी Google Colab नोटबुक (`colab.research.google.com/drive/...`), Google Drive फ़ाइल, Google Doc, Google Sheet या GitHub `.ipynb`/`.csv`/`.md` लिंक पेस्ट करें।
                  पब्लिक लिंक सीधे फ़ेच होते हैं और प्राइवेट लिंक के लिए ऊपर <b>Sign in with Google</b> बटन का उपयोग करें। डुप्लिकेट फ़ाइलें व ओवरलैपिंग शब्द स्वतः ब्लॉक हो जाते हैं।
                </p>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-[var(--text)]">
                  Notebook / Drive / Docs / Sheets / GitHub URL दर्ज करें:
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={syncUrl}
                    onChange={(e) => {
                      setSyncUrl(e.target.value);
                      if (pendingDuplicateSource) setPendingDuplicateSource(null);
                    }}
                    placeholder="https://colab.research.google.com/drive/... या docs.google.com/spreadsheets/d/..."
                    className="flex-1 bg-[var(--input-bg)] border border-[var(--border)] focus:border-emerald-500 rounded-xl px-4 py-2.5 text-xs text-[var(--text)] outline-none"
                  />
                  <button
                    onClick={handleUrlSync}
                    disabled={isUrlLoading || isIngesting || !syncUrl.trim()}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50 transition-all cursor-pointer shadow-md shrink-0"
                  >
                    {isUrlLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        फ़ेच व फ़िल्टर हो रहा है...
                      </>
                    ) : (
                      <>
                        <Zap className="w-4 h-4" />
                        फ़िल्टर करके DB में सिंक करें
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Workspace Permission Needed Helper */}
              {needsWorkspacePrompt && (
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/35 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4" />
                      यह Google लिंक प्राइवेट है या अनुमति आवश्यक है
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      इस नोटबुक या शीट को सुरक्षित रूप से पढ़ने के लिए Google Drive / Docs / Sheets कनेक्ट करें।
                    </p>
                  </div>
                  <button
                    onClick={() => handleConnectWorkspace(true)}
                    disabled={isConnectingWorkspace}
                    className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-900 text-xs font-bold flex items-center gap-2 shadow cursor-pointer shrink-0"
                  >
                    {isConnectingWorkspace ? (
                      <Loader2 className="w-4 h-4 animate-spin text-slate-700" />
                    ) : (
                      <GoogleGLogo />
                    )}
                    <span>Sign in with Google &amp; Retry</span>
                  </button>
                </div>
              )}

              {/* Tier-1 Duplicate Source Alert Card */}
              {pendingDuplicateSource && (
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/40 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-1 text-xs">
                      <div className="font-bold text-amber-300">
                        डुप्लिकेट फ़ाइल/लिंक ब्लॉक किया गया: "{pendingDuplicateSource.fetched.fileName}"
                      </div>
                      <p className="text-[var(--text-muted)]">
                        {pendingDuplicateSource.check.reason === 'exact_content_hash'
                          ? 'इस फ़ाइल का SHA-256 कंटेंट पहले से इम्पोर्ट की गई फ़ाइल से 100% मेल खाता है।'
                          : 'यह नोटबुक/फ़ाइल ID पहले ही डेटाबेस में सहेजी जा चुकी है।'}{' '}
                        {pendingDuplicateSource.check.matchedSource && (
                          <span>
                            (पिछला इम्पोर्ट: {new Date(pendingDuplicateSource.check.matchedSource.importedAt).toLocaleString()}, +{pendingDuplicateSource.check.matchedSource.uniqueAdded} शब्द)
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 justify-end">
                    <button
                      onClick={() => setPendingDuplicateSource(null)}
                      className="px-3.5 py-1.5 rounded-xl bg-[var(--card-bg)] border border-[var(--border)] text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-sunken)] cursor-pointer"
                    >
                      सुरक्षित रखें (Skip)
                    </button>
                    <button
                      onClick={handleForceDiffScanUrl}
                      disabled={isIngesting}
                      className="px-4 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Filter className="w-3.5 h-3.5" />
                      केवल नये शब्द स्कैन करें (Diff Only)
                    </button>
                  </div>
                </div>
              )}

              {/* Format Helper */}
              <div className="p-3.5 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border)] text-xs text-[var(--text-muted)] space-y-1.5">
                <div className="font-semibold text-[var(--text)]">समर्थित लिंक एवं फ़ॉर्मेट:</div>
                <div className="font-mono text-[11px] text-emerald-400">
                  • Google Colab (.ipynb) • Google Drive फ़ाइलें • Google Docs टेबल • Google Sheets • GitHub Raw URL
                </div>
                <div className="text-[11px] opacity-85">
                  * प्रत्येक प्रविष्टि को पहले से मौजूद 2,150+ शब्दों, स्थानीय योगदान और पूर्व फ़ाइलों के साथ मिलाकर डुप्लिकेट व ओवरलैप को हटाया जाता है।
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Drag and Drop File (.ipynb, .csv, .json, .tsv, .md, .txt) */}
          {activeTab === 'file' && (
            <div className="space-y-4">
              {/* CSV Export Backup Action */}
              <div className="flex items-center justify-between bg-[var(--surface-sunken)] p-3.5 rounded-2xl border border-[var(--border)]">
                <div>
                  <div className="text-xs font-bold text-[var(--text)]">शब्दावली बैकअप (CSV Export)</div>
                  <div className="text-[11px] text-[var(--text-muted)]">डेटाबेस के सभी शब्दों को विश्लेषण या बैकअप के लिए CSV रूप में डाउनलोड करें</div>
                </div>
                <button
                  onClick={handleExportVocabularyCsv}
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-2 cursor-pointer shadow-md transition-all shrink-0"
                >
                  <Download className="w-4 h-4" />
                  <span>Export CSV</span>
                </button>
              </div>

              <input
                type="file"
                ref={fileInputRef}
                accept=".csv,.json,.tsv,.txt,.md,.ipynb"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    handleFileChange(e.target.files[0]);
                  }
                }}
              />

              <div
                onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                    handleFileChange(e.dataTransfer.files[0]);
                  }
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-3xl p-8 text-center cursor-pointer transition-all ${
                  dragActive
                    ? 'border-emerald-500 bg-emerald-500/10'
                    : 'border-[var(--border)] hover:border-emerald-500/50 bg-[var(--surface-sunken)]/40'
                }`}
              >
                {isFileLoading ? (
                  <Loader2 className="w-10 h-10 text-emerald-400 mx-auto mb-3 animate-spin" />
                ) : (
                  <UploadCloud className="w-10 h-10 text-emerald-400 mx-auto mb-3" />
                )}
                <h4 className="text-sm font-bold text-[var(--text)] mb-1">
                  {selectedFileName ? selectedFileName : 'Colab (.ipynb), CSV, JSON या Markdown फ़ाइल यहाँ ड्रॉप करें'}
                </h4>
                <p className="text-xs text-[var(--text-muted)]">
                  या फ़ाइल चुनने के लिए क्लिक करें (.ipynb, .csv, .json, .tsv, .md, .txt)
                </p>
              </div>

              {/* Duplicate File Alert for Upload */}
              {fileDuplicateCheck?.isDuplicate && blockDuplicateFiles && (
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/40 flex items-center gap-3 text-xs">
                  <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0" />
                  <div className="flex-1">
                    <span className="font-bold text-amber-300">डुप्लिकेट फ़ाइल चेतावनी:</span>{' '}
                    <span className="text-[var(--text-muted)]">
                      इस फ़ाइल का SHA-256 फ़िंगरप्रिंट पहले इम्पोर्ट की गई फ़ाइल "{fileDuplicateCheck.matchedSource?.fileName}" से मेल खाता है। नीचे केवल नये अनोखे शब्दों की संख्या दिखाई गई है।
                    </span>
                  </div>
                </div>
              )}

              {/* Pre-Ingest Tier-2 Dedup Breakdown & Preview */}
              {fileDedupPreview && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                    <div className="p-2.5 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border)]">
                      <div className="text-base font-bold text-[var(--text)]">{fileDedupPreview.totalInput}</div>
                      <div className="text-[10px] text-[var(--text-muted)]">कुल पढ़े गए शब्द</div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                      <div className="text-base font-bold text-emerald-400">{fileDedupPreview.uniqueEntries.length}</div>
                      <div className="text-[10px] text-emerald-300 font-semibold">नये अनोखे शब्द</div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30">
                      <div className="text-base font-bold text-amber-300">
                        {fileDedupPreview.exactDuplicatesSkipped + fileDedupPreview.withinBatchDuplicatesSkipped}
                      </div>
                      <div className="text-[10px] text-amber-200/80">सटीक डुप्लिकेट छोड़े गए</div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/30">
                      <div className="text-base font-bold text-cyan-300">{fileDedupPreview.overlappingEntriesSkipped}</div>
                      <div className="text-[10px] text-cyan-200/80">ओवरलैपिंग प्रविष्टि छोड़ी गई</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                      <FileCode2 className="w-4 h-4" />
                      {fileDedupPreview.uniqueEntries.length > 0
                        ? `✓ ${fileDedupPreview.uniqueEntries.length} नये शब्द जोड़ने के लिए तैयार (मेसी ओवरलैप से मुक्त)`
                        : 'इस फ़ाइल के सभी शब्द पहले से ही डेटाबेस में मौजूद हैं।'}
                    </span>

                    <button
                      onClick={handleIngestSelectedFile}
                      disabled={
                        isIngesting ||
                        fileNormalizedEntries.length === 0 ||
                        (fileDuplicateCheck?.isDuplicate && blockDuplicateFiles && fileDedupPreview.uniqueEntries.length === 0)
                      }
                      className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-xs font-bold flex items-center gap-2 cursor-pointer shadow-md transition-all"
                    >
                      {isIngesting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
                      {fileDuplicateCheck?.isDuplicate && blockDuplicateFiles
                        ? `केवल ${fileDedupPreview.uniqueEntries.length} नये शब्द सहेजें (Diff)`
                        : `${fileDedupPreview.uniqueEntries.length} नये शब्द सहेजें (Ingest Unique)`}
                    </button>
                  </div>

                  {/* Preview Unique Sample Rows */}
                  {fileDedupPreview.uniqueEntries.length > 0 && (
                    <div className="border border-[var(--border)] rounded-2xl overflow-hidden text-xs">
                      <div className="bg-[var(--surface-sunken)] p-2.5 font-bold text-[var(--text-muted)] border-b border-[var(--border)]">
                        नये शब्द प्रिव्यू (प्रथम {Math.min(4, fileDedupPreview.uniqueEntries.length)} अनोखे रिकॉर्ड):
                      </div>
                      <div className="p-3 bg-[var(--card-bg)] space-y-2">
                        {fileDedupPreview.uniqueEntries.slice(0, 4).map((r, i) => (
                          <div key={i} className="flex gap-4 font-mono text-[11px] border-b border-[var(--border)] pb-1.5 last:border-0">
                            <span className="text-emerald-400 font-bold">{r.santali_deva}</span>
                            <span className="text-amber-300">{r.hindi[0]}</span>
                            <span className="text-slate-400">{r.english[0]}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Colab Python Snippet (1-Click Run) */}
          {activeTab === 'colab' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-indigo-950/20 border border-indigo-500/20">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-sm font-bold text-indigo-300 flex items-center gap-2">
                    <Terminal className="w-4 h-4 text-indigo-400" />
                    Google Colab 2-Way REST Pipeline (Auto-Dedup)
                  </h4>
                  <button
                    onClick={copySnippet}
                    className="px-3 py-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500 hover:text-white text-indigo-300 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                  >
                    {copiedCode ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedCode ? 'कॉपी हो गया!' : 'Python कोड कॉपी करें'}</span>
                  </button>
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  बस इस कोड को अपनी Google Colab नोटबुक में पेस्ट करके रन करें। डेटा स्ट्रीम होते समय भी दोनों लेयर का एंटी-डुप्लिकेट फ़िल्टर लागू रहता है।
                </p>
              </div>

              <div className="relative rounded-2xl bg-[#0B151C] border border-indigo-500/30 p-4 font-mono text-[11px] text-indigo-200 overflow-x-auto">
                <pre>{getColabPythonSnippet(window.location.origin)}</pre>
              </div>

              {pendingBatches.length > 0 && (
                <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-emerald-400 animate-pulse" />
                      <span className="text-xs font-bold text-emerald-300">
                        Google Colab से नया बैच प्राप्त हुआ!
                      </span>
                    </div>
                    <button
                      onClick={checkPendingBatches}
                      className="p-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
                      title="रिफ्रेश करें"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isCheckingPending ? 'animate-spin' : ''}`} />
                    </button>
                  </div>

                  {pendingBatches.map((b) => (
                    <div key={b.id} className="p-3 bg-[var(--card-bg)] rounded-xl border border-emerald-500/40 flex items-center justify-between">
                      <div>
                        <div className="text-xs font-bold text-[var(--text)]">
                          {b.count} संथाली शब्द (Colab DataFrame)
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)]">
                          समय: {new Date(b.timestamp).toLocaleTimeString()}
                        </div>
                      </div>
                      <button
                        onClick={() => handleIngestColabBatch(b.id)}
                        disabled={isIngesting}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-2 cursor-pointer shadow-md transition-all"
                      >
                        {isIngesting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                        फ़िल्टर करके DB में लोड करें
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Ingestion Progress Bar */}
          {isIngesting && (
            <div className="p-4 rounded-2xl bg-[var(--surface-sunken)] border border-[var(--border)] space-y-2">
              <div className="flex justify-between text-xs font-bold">
                <span className="text-emerald-400">ऑफ़लाइन डेटाबेस में सुरक्षित इंजेक्शन प्रगति:</span>
                <span className="text-[var(--text)]">{progress.current} / {progress.total} शब्द</span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden">
                <motion.div
                  className="h-full bg-gradient-to-r from-emerald-500 to-teal-400"
                  initial={{ width: 0 }}
                  animate={{ width: `${progress.total > 0 ? (progress.current / progress.total) * 100 : 0}%` }}
                />
              </div>
            </div>
          )}

          {/* Results Summary with Dedup Breakdown */}
          {stats && (
            <div className="p-5 rounded-2xl bg-gradient-to-r from-emerald-950/30 to-teal-950/20 border border-emerald-500/30 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
                  <CheckCircle2 className="w-5 h-5" />
                  <span>पाइपलाइन सफलतापूर्वक पूर्ण हुई (Anti-Duplicate Verified)!</span>
                </div>
                {stats.skippedSamples && stats.skippedSamples.length > 0 && (
                  <button
                    onClick={() => setShowSkippedSamples(!showSkippedSamples)}
                    className="text-xs font-semibold text-amber-300 hover:text-amber-200 flex items-center gap-1 cursor-pointer"
                  >
                    <span>छोड़े गए डुप्लिकेट देखें ({stats.duplicatesSkipped})</span>
                    {showSkippedSamples ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div className="p-3 bg-[var(--card-bg)] rounded-xl border border-[var(--border)]">
                  <div className="text-lg font-bold text-emerald-400">{stats.successfullyIngested}</div>
                  <div className="text-[10px] text-[var(--text-muted)] font-semibold">नये अनोखे शब्द सहेजे गए</div>
                </div>
                <div className="p-3 bg-[var(--card-bg)] rounded-xl border border-[var(--border)]">
                  <div className="text-lg font-bold text-amber-300">{stats.duplicatesSkipped}</div>
                  <div className="text-[10px] text-[var(--text-muted)] font-semibold">डुप्लिकेट / ओवरलैप रोके गए</div>
                </div>
                <div className="p-3 bg-[var(--card-bg)] rounded-xl border border-[var(--border)]">
                  <div className="text-lg font-bold text-cyan-300">{stats.olChikiConverted}</div>
                  <div className="text-[10px] text-[var(--text-muted)] font-semibold">ओल चिकी ➔ देवनागरी</div>
                </div>
                <div className="p-3 bg-[var(--card-bg)] rounded-xl border border-[var(--border)]">
                  <div className="text-lg font-bold text-[var(--text)]">{stats.offlineCoveragePercent}%</div>
                  <div className="text-[10px] text-[var(--text-muted)] font-semibold">ऑफ़लाइन कवरेज</div>
                </div>
              </div>

              {showSkippedSamples && stats.skippedSamples && stats.skippedSamples.length > 0 && (
                <div className="p-3 rounded-xl bg-[var(--card-bg)] border border-amber-500/25 space-y-1.5 max-h-40 overflow-y-auto">
                  <div className="text-[11px] font-bold text-amber-300 mb-1">
                    फ़िल्टर द्वारा रोके गए उदाहरण (Sample Skipped Entries):
                  </div>
                  {stats.skippedSamples.map((s, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-2 text-[11px] border-b border-[var(--border)] pb-1 last:border-0">
                      <span className="font-mono text-[var(--text)] truncate">
                        <b>{s.santali}</b> — {s.hindi}
                      </span>
                      <span className="text-[10px] text-amber-300/80 shrink-0">{s.reason}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-[var(--border)] bg-[var(--card-bg)] flex justify-end">
          <button
            onClick={onClose}
            className="px-6 py-2.5 rounded-xl bg-[var(--surface-sunken)] hover:bg-[var(--border)] text-[var(--text)] font-semibold text-xs transition-colors cursor-pointer"
          >
            बंद करें (Close)
          </button>
        </div>
      </motion.div>
    </div>
  );
};
