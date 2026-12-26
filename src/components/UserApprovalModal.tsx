import { toBrowserPath } from '../lib/basePath';
import React, { useState, useEffect } from 'react';
import {
  X, ShieldCheck, UserCheck, Clock, Check, XCircle, Search,
  RefreshCw, User, Trash2, FileSpreadsheet, ExternalLink, Link2, AlertTriangle, CheckSquare, Square,
  Webhook, Copy
} from 'lucide-react';
import { quotaManager, UserAccount, SUPER_ADMINS } from '../lib/quotaManager';
import { googleSheetsSync, GOOGLE_APPS_SCRIPT_TEMPLATE } from '../lib/googleSheetsUserSync';

interface UserApprovalModalProps {
  isOpen: boolean;
  onClose: () => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'warning' | 'info') => void;
}

interface PendingMutationAction {
  type: 'checkbox' | 'suspend' | 'delete';
  user: UserAccount;
  nextApproved?: boolean;
}

export const UserApprovalModal: React.FC<UserApprovalModalProps> = ({
  isOpen,
  onClose,
  showToast
}) => {
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'suspended'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingMutationAction | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  // Google Sheets state
  const [sheetUrl, setSheetUrl] = useState<string | null>(() => googleSheetsSync.getSpreadsheetUrl());
  const [sheetIdInput, setSheetIdInput] = useState('');
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [isConnectingSheet, setIsConnectingSheet] = useState(false);
  const [liveCsvReady, setLiveCsvReady] = useState<boolean>(false);

  // Real-Time Instant Push Webhook state
  const [webhookUrl, setWebhookUrl] = useState<string | null>(null);
  const [webhookInput, setWebhookInput] = useState('');
  const [showWebhookSetup, setShowWebhookSetup] = useState(false);
  const [webhookReady, setWebhookReady] = useState(false);
  const [webhookError, setWebhookError] = useState<string | null>(null);
  const [sheetTitle, setSheetTitle] = useState<string>('UsersRegistry');
  const [isSavingWebhook, setIsSavingWebhook] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(() => quotaManager.getLastAdminSyncError());

  useEffect(() => {
    if (!isOpen) return;
    setUsers(quotaManager.getUsers());
    setSyncError(quotaManager.getLastAdminSyncError());
    setPendingAction(null);

    const refreshConfigAndUsers = () => {
      quotaManager.getServerSheetsConfigAsync().then(cfg => {
        if (cfg.sheetUrl) setSheetUrl(cfg.sheetUrl);
        if (cfg.sheetTitle) setSheetTitle(cfg.sheetTitle);
        setLiveCsvReady(cfg.lastCsvSyncOk);
        setWebhookUrl(cfg.webhookUrl);
        if (cfg.webhookUrl && !webhookInput) setWebhookInput(cfg.webhookUrl);
        setWebhookReady(cfg.webhookConfigured && (cfg.lastWebhookSyncOk || cfg.lastCsvSyncOk));
        setWebhookError(cfg.lastWebhookSyncError || null);
      }).catch(() => {});

      quotaManager.syncAdminUsersFromServerAsync().then(() => {
        setUsers(quotaManager.getUsers());
        setSyncError(quotaManager.getLastAdminSyncError());
      }).catch(() => {});
    };

    refreshConfigAndUsers();
    const pollInterval = setInterval(refreshConfigAndUsers, 15000);

    const unsub = quotaManager.subscribe(() => {
      setUsers(quotaManager.getUsers());
      setSyncError(quotaManager.getLastAdminSyncError());
      const currentUrl = googleSheetsSync.getSpreadsheetUrl();
      if (currentUrl) setSheetUrl(currentUrl);
    });
    return () => {
      clearInterval(pollInterval);
      unsub();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSaveWebhook = async () => {
    try {
      setIsSavingWebhook(true);
      const res = await quotaManager.saveSheetsWebhookUrlAsync(webhookInput.trim());
      setWebhookUrl(res.webhookUrl);
      setWebhookReady(res.webhookConfigured && (res.lastWebhookSyncOk || res.lastCsvSyncOk));
      setWebhookError(res.lastWebhookSyncError || null);
      setUsers(quotaManager.getUsers());
      if (res.webhookUrl) {
        showToast(
          res.lastWebhookSyncOk
            ? `Google Sheets Auto-Push Webhook जुड़ गया! सभी पंक्तियाँ Sheet के "${sheetTitle}" टैब में भेजी जाएँगी।`
            : `Webhook URL सहेजा गया (${res.lastWebhookSyncError || 'प्रथम सिंक जाँचें'})।`,
          res.lastWebhookSyncOk ? 'success' : 'warning'
        );
      } else {
        showToast('Google Sheets Webhook हटाया गया।', 'info');
      }
    } catch (err: any) {
      showToast(err?.message || 'Webhook URL सहेजने में त्रुटि हुई।', 'error');
    } finally {
      setIsSavingWebhook(false);
    }
  };

  const handleCopyAppsScript = async () => {
    try {
      await navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_TEMPLATE);
      setCopiedScript(true);
      showToast('Apps Script कोड कॉपी हो गया! अपनी Google Sheet -> Extensions -> Apps Script में पेस्ट करें।', 'success');
      setTimeout(() => setCopiedScript(false), 3000);
    } catch {
      showToast('कृपया नीचे दिए गए कोड बॉक्स से कॉपी करें।', 'info');
    }
  };

  const handleConnectOrCreateSheet = async (existingUrlOrId?: string) => {
    try {
      setIsConnectingSheet(true);
      const res = await quotaManager.connectGoogleSheetAsync(existingUrlOrId);
      setSheetUrl(res.sheetUrl);
      if (res.sheetTitle) setSheetTitle(res.sheetTitle);
      setLiveCsvReady(res.lastCsvSyncOk);
      setShowLinkInput(false);
      setSheetIdInput('');
      setUsers(quotaManager.getUsers());
      showToast(
        `Google Sheet सफलतापूर्वक जुड़ गई (${res.syncedCount} उपयोगकर्ता सिंक)। अब आप Sheet के "${res.sheetTitle}" टैब में सीधे TRUE/FALSE चेकबॉक्स टिक कर सकते हैं।`,
        'success'
      );
    } catch (err: any) {
      showToast(err?.message || 'Google Sheet कनेक्ट करने में त्रुटि हुई।', 'error');
    } finally {
      setIsConnectingSheet(false);
    }
  };

  const handleManualSync = async () => {
    try {
      setIsSyncing(true);
      if (webhookUrl) {
        const res = await quotaManager.forcePushAndSyncWebhookAsync();
        setWebhookReady(res.webhookConfigured && (res.lastWebhookSyncOk || res.lastCsvSyncOk));
        setWebhookError(res.lastWebhookSyncError || null);
        setLiveCsvReady(res.lastCsvSyncOk);
        if (res.sheetTitle) setSheetTitle(res.sheetTitle);
        setUsers(quotaManager.getUsers());
        if (res.syncOk) {
          showToast(
            res.pushedCount > 0
              ? `Google Sheet (${res.sheetTitle} टैब) सिंक हो गई! ${res.pushedCount} नए उपयोगकर्ता Sheet में भेजे गए।`
              : `Google Sheet (${res.sheetTitle} टैब) से सभी उपयोगकर्ता और TRUE/FALSE चेकबॉक्स सिंक हो गए।`,
            'success'
          );
        } else {
          showToast(
            res.lastWebhookSyncError || res.lastCsvSyncError || 'Google Sheet Webhook सिंक पूरा नहीं हो सका। कृपया Apps Script URL जाँचें।',
            'warning'
          );
        }
      } else {
        await quotaManager.syncAdminUsersFromServerAsync({ interactiveGoogleSheet: true });
        const cfg = await quotaManager.getServerSheetsConfigAsync();
        if (cfg.sheetUrl) setSheetUrl(cfg.sheetUrl);
        if (cfg.sheetTitle) setSheetTitle(cfg.sheetTitle);
        setLiveCsvReady(cfg.lastCsvSyncOk);
        setWebhookError(cfg.lastWebhookSyncError || null);
        setUsers(quotaManager.getUsers());
        showToast(`Google Sheet (${cfg.sheetTitle || 'UsersRegistry'} टैब) और सर्वर से सभी उपयोगकर्ता सिंक हो गए।`, 'success');
      }
    } catch (err: any) {
      showToast(err?.message || 'सिंक करने में त्रुटि हुई।', 'warning');
    } finally {
      setIsSyncing(false);
    }
  };

  const executeConfirmedMutation = async () => {
    if (!pendingAction) return;
    const { type, user, nextApproved } = pendingAction;
    setPendingAction(null);

    try {
      setActionLoading(user.uid);
      if (type === 'checkbox') {
        const res = await quotaManager.setUserApprovalCheckboxAsync(user.uid, Boolean(nextApproved));
        const sheetNote = res.sheetSynced ? ' (Google Sheet अपडेट)' : '';
        showToast(
          nextApproved
            ? `${user.email} को Approved = TRUE चिह्नित किया गया${sheetNote}।`
            : `${user.email} को Approved = FALSE (लंबित) किया गया${sheetNote}।`,
          nextApproved ? 'success' : 'warning'
        );
      } else if (type === 'suspend') {
        const res = await quotaManager.updateStatusAsync(user.uid, 'suspended', user.role || 'user');
        const sheetNote = res.sheetSynced ? ' (Google Sheet = FALSE)' : '';
        showToast(`${user.email} को निलंबित (Suspend) किया गया${sheetNote}।`, 'warning');
      } else if (type === 'delete') {
        const res = await quotaManager.deleteUserAsync(user.uid);
        const sheetNote = res.sheetDeleted ? ' और Google Sheet से पंक्ति हटाई गई' : '';
        showToast(`${user.email} को हटा दिया गया${sheetNote}।`, 'info');
      }
      setUsers(quotaManager.getUsers());
    } catch (err: any) {
      showToast(err?.message || 'अपडेट करने में त्रुटि हुई।', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const filteredUsers = users.filter(u => {
    if (filter === 'pending' && u.status !== 'pending') return false;
    if (filter === 'approved' && u.status !== 'approved') return false;
    if (filter === 'suspended' && u.status !== 'suspended' && u.status !== 'rejected') return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const matchName = u.fullName?.toLowerCase().includes(q);
      const matchEmail = u.email?.toLowerCase().includes(q);
      const matchEvv = u.evvId?.toLowerCase().includes(q);
      const matchUdise = u.udiseCode?.toLowerCase().includes(q);
      const matchSchool = u.schoolName?.toLowerCase().includes(q);
      return matchName || matchEmail || matchEvv || matchUdise || matchSchool;
    }
    return true;
  });

  const pendingCount = users.filter(u => u.status === 'pending').length;
  const approvedCount = users.filter(u => u.status === 'approved').length;
  const suspendedCount = users.filter(u => u.status === 'suspended' || u.status === 'rejected').length;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-6 animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl max-h-[90vh] bg-slate-900 border border-sal-500/30 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-slate-100 font-sans">
        {/* Top Gradient Rim */}
        <div className="h-1.5 bg-gradient-to-r from-laterite-500 via-sal-500 to-mahua-500 shrink-0" />

        {/* Modal Header */}
        <div className="p-5 sm:p-6 border-b border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-laterite-500/15 border border-laterite-500/40 flex items-center justify-center text-laterite-400 shrink-0">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl font-bold text-white tracking-tight">Google Sheets उपयोगकर्ता अनुमोदन</h2>
                {pendingCount > 0 && (
                  <span className="px-2 py-0.5 bg-mahua-500/20 border border-mahua-500/40 text-mahua-300 text-xs font-bold rounded-full animate-pulse">
                    {pendingCount} लंबित (FALSE)
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                ईमेल ID के सामने <strong className="text-laterite-300">TRUE</strong> / <strong className="text-mahua-300">FALSE</strong> चेकबॉक्स द्वारा सीधे Google Sheets से अनुमोदन नियंत्रित करें।
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleManualSync}
              disabled={isSyncing}
              title="Google Sheet से TRUE/FALSE स्थिति सिंक करें"
              className="px-3 py-2 bg-laterite-600/20 hover:bg-laterite-600/30 text-laterite-300 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer border border-laterite-500/40"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Sheet सिंक करें</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition-all cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Google Sheets Control Bar */}
        <div className="px-5 py-3.5 bg-slate-950/80 border-b border-slate-800 space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 text-xs">
              <ShieldCheck className={`w-4 h-4 shrink-0 ${(sheetUrl || webhookUrl) ? 'text-laterite-400' : 'text-mahua-400'}`} />
              {webhookUrl ? (
                <span className="text-slate-300">
                  <strong className="text-laterite-300">Auto-Push Webhook सक्रिय:</strong> हर नया पंजीकरण Google Sheet के <code className="px-1.5 py-0.5 rounded bg-slate-800 text-sal-300 font-mono text-[11px]">{sheetTitle}</code> टैब में जाता है
                  {webhookReady && <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-laterite-500/20 text-laterite-300 border border-laterite-500/30">Live Push &amp; Read</span>}
                </span>
              ) : sheetUrl ? (
                <span className="text-slate-300">
                  Google Sheet जुड़ी है (<code className="px-1 py-0.5 rounded bg-slate-800 text-sal-300 font-mono text-[11px]">{sheetTitle}</code> टैब — <span className="text-laterite-300 font-semibold">Email + Approved TRUE/FALSE</span>)
                  {liveCsvReady && <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-laterite-500/20 text-laterite-300 border border-laterite-500/30">Live Auto-Read सक्रिय</span>}
                </span>
              ) : (
                <span className="text-mahua-200">
                  नए पंजीकरण तुरंत Google Sheet में भेजने के लिए <strong>Auto-Push Webhook</strong> जोड़ें या <strong>Google Sheet बनाएँ</strong>।
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {sheetUrl && (
                <a
                  href={sheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-laterite-500 hover:bg-laterite-400 text-slate-950 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Google Sheet खोलें</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => setShowWebhookSetup(v => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${
                  webhookUrl
                    ? 'bg-laterite-500/20 hover:bg-laterite-500/30 text-laterite-300 border-laterite-500/40'
                    : 'bg-mahua-500/20 hover:bg-mahua-500/30 text-mahua-300 border-mahua-500/40'
                }`}
              >
                <Webhook className="w-3.5 h-3.5" />
                <span>{webhookUrl ? 'Auto-Push Webhook सेटिंग' : 'Auto-Push सेट करें (1 मिनट)'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleConnectOrCreateSheet()}
                disabled={isConnectingSheet}
                className="px-3 py-1.5 bg-sal-500/20 hover:bg-sal-500/30 text-sal-300 border border-sal-500/40 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{isConnectingSheet ? 'कनेक्ट हो रहा है...' : (sheetUrl ? 'OAuth पुनः कनेक्ट' : 'नई Google Sheet बनाएँ')}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowLinkInput(v => !v)}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Sheet URL जोड़ें</span>
              </button>
            </div>
          </div>

          {syncError && (
            <div className="p-2.5 bg-rose-500/15 border border-rose-500/40 rounded-xl text-xs text-rose-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{syncError}</span>
              </div>
              <button
                type="button"
                onClick={() => quotaManager.syncAdminUsersFromServerAsync()}
                className="px-2.5 py-1 bg-rose-500/30 hover:bg-rose-500/40 text-white rounded-lg text-[11px] font-bold cursor-pointer shrink-0"
              >
                पुनः जाँचें
              </button>
            </div>
          )}

          {webhookError && (
            <div className="p-2.5 bg-mahua-500/15 border border-mahua-500/40 rounded-xl text-xs text-mahua-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-mahua-400 shrink-0" />
                <span><strong>Google Sheet Push त्रुटि:</strong> {webhookError}</span>
              </div>
              <button
                type="button"
                disabled={isSyncing}
                onClick={handleManualSync}
                className="px-2.5 py-1 bg-mahua-500/30 hover:bg-mahua-500/40 text-white rounded-lg text-[11px] font-bold cursor-pointer shrink-0"
              >
                अभी Sheet में भेजें
              </button>
            </div>
          )}

          {showWebhookSetup && (
            <div className="p-3.5 bg-slate-900 border border-laterite-500/30 rounded-2xl space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-bold text-laterite-300">
                  तुरंत ऑटो-पुश ब्रिज (Google Apps Script Web App) — नए यूज़र बिना OAuth के सीधे Google Sheet में आएँगे:
                </span>
                <button
                  type="button"
                  onClick={handleCopyAppsScript}
                  className="px-3 py-1 bg-laterite-500 hover:bg-laterite-400 text-slate-950 font-bold rounded-lg text-[11px] flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedScript ? 'कोड कॉपी हो गया!' : 'Apps Script कोड कॉपी करें'}</span>
                </button>
              </div>
              <ol className="list-decimal list-inside text-[11px] text-slate-300 space-y-1">
                <li>अपनी Google Sheet खोलें &rarr; <strong>Extensions &rarr; Apps Script</strong>।</li>
                <li>ऊपर से कॉपी किया कोड पेस्ट कर <strong>Save</strong> करें &rarr; <strong>Deploy &rarr; New deployment &rarr; Web app</strong> (Execute as: <em>Me</em>, Who has access: <em>Anyone</em>)।</li>
                <li>प्राप्त <code className="text-sal-300">https://script.google.com/macros/s/.../exec</code> URL नीचे पेस्ट करें:</li>
              </ol>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  value={webhookInput}
                  onChange={e => setWebhookInput(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="flex-1 px-3 py-1.5 bg-slate-950 border border-laterite-500/40 rounded-xl text-xs text-white outline-none focus:border-laterite-400 font-mono"
                />
                <button
                  type="button"
                  disabled={isSavingWebhook}
                  onClick={handleSaveWebhook}
                  className="px-4 py-1.5 bg-laterite-500 hover:bg-laterite-400 text-slate-950 font-bold rounded-xl text-xs cursor-pointer disabled:opacity-50"
                >
                  {isSavingWebhook ? 'सहेजा जा रहा है...' : 'Save & Sync Now'}
                </button>
              </div>
            </div>
          )}

          {showLinkInput && (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
              <input
                type="text"
                value={sheetIdInput}
                onChange={e => setSheetIdInput(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/... या Spreadsheet ID पेस्ट करें"
                className="flex-1 px-3 py-1.5 bg-slate-900 border border-sal-500/40 rounded-xl text-xs text-white outline-none focus:border-sal-400"
              />
              <button
                type="button"
                disabled={isConnectingSheet || !sheetIdInput.trim()}
                onClick={() => handleConnectOrCreateSheet(sheetIdInput)}
                className="px-3.5 py-1.5 bg-sal-500 hover:bg-sal-400 text-slate-950 font-bold rounded-xl text-xs cursor-pointer disabled:opacity-50"
              >
                लिंक और सिंक करें
              </button>
            </div>
          )}

          {sheetUrl && !webhookUrl && !liveCsvReady && (
            <p className="text-[11px] text-slate-400">
              सुझाव: नए यूज़र का ईमेल अपने-आप Google Sheet में भेजने के लिए ऊपर <strong>Auto-Push सेट करें</strong> (1 मिनट) जोड़ें, या यहाँ <strong>Sheet सिंक करें</strong> दबाएँ।
            </p>
          )}
        </div>

        {/* Filters and Search Bar */}
        <div className="p-4 bg-slate-950/50 border-b border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-1.5 p-1 bg-slate-900 rounded-xl border border-slate-800 text-xs w-full sm:w-auto overflow-x-auto">
            <button
              onClick={() => setFilter('all')}
              className={`py-1.5 px-3 rounded-lg font-bold transition-all cursor-pointer shrink-0 ${
                filter === 'all' ? 'bg-sal-500 text-slate-950 shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              सभी ({users.length})
            </button>
            <button
              onClick={() => setFilter('pending')}
              className={`py-1.5 px-3 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                filter === 'pending' ? 'bg-mahua-500 text-slate-950 shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>FALSE / लंबित ({pendingCount})</span>
            </button>
            <button
              onClick={() => setFilter('approved')}
              className={`py-1.5 px-3 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                filter === 'approved' ? 'bg-laterite-500 text-slate-950 shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>TRUE / स्वीकृत ({approvedCount})</span>
            </button>
            <button
              onClick={() => setFilter('suspended')}
              className={`py-1.5 px-3 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                filter === 'suspended' ? 'bg-rose-500 text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>निलंबित ({suspendedCount})</span>
            </button>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="ईमेल या नाम खोजें..."
              className="w-full pl-9 pr-4 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:border-sal-500 outline-none"
            />
          </div>
        </div>

        {/* User List Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5 min-h-[300px]">
          {filteredUsers.length === 0 ? (
            <div className="h-48 flex flex-col items-center justify-center text-slate-500 text-xs">
              <User className="w-10 h-10 stroke-[1.5] mb-2 text-slate-600" />
              <p>कोई उपयोगकर्ता नहीं मिला।</p>
            </div>
          ) : (
            filteredUsers.map((u, idx) => {
              const isSuper = SUPER_ADMINS.includes((u.email || '').toLowerCase());
              const isApproved = u.status === 'approved' || isSuper;
              const isPending = u.status === 'pending' && !isSuper;
              const isSuspended = (u.status === 'suspended' || u.status === 'rejected') && !isSuper;

              return (
                <div
                  key={`${u.uid}-${idx}`}
                  className={`p-4 rounded-2xl border transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
                    isPending
                      ? 'bg-mahua-950/20 border-mahua-500/30 hover:border-mahua-500/60'
                      : isApproved
                      ? 'bg-slate-950/50 border-slate-800 hover:border-slate-700'
                      : 'bg-rose-950/20 border-rose-500/30'
                  }`}
                >
                  {/* Left: Approval Checkbox + Email + User Details */}
                  <div className="flex items-center gap-3.5 min-w-0">
                    <button
                      type="button"
                      disabled={isSuper || actionLoading === u.uid}
                      onClick={() => setPendingAction({ type: 'checkbox', user: u, nextApproved: !isApproved })}
                      title={isSuper ? 'Super Admin (Always TRUE)' : `Toggle Approved Checkbox (${isApproved ? 'TRUE → FALSE' : 'FALSE → TRUE'})`}
                      className={`p-2 rounded-xl border transition-all flex items-center gap-1.5 shrink-0 ${
                        isSuper
                          ? 'bg-sal-500/15 border-sal-500/40 text-sal-300 cursor-not-allowed'
                          : isApproved
                          ? 'bg-laterite-500/20 border-laterite-500/50 text-laterite-300 hover:bg-laterite-500/30 cursor-pointer'
                          : 'bg-mahua-500/10 border-mahua-500/40 text-mahua-300 hover:bg-mahua-500/20 cursor-pointer'
                      }`}
                    >
                      {isApproved ? <CheckSquare className="w-5 h-5" /> : <Square className="w-5 h-5" />}
                      <span className="font-mono text-[11px] font-bold">{isApproved ? 'TRUE' : 'FALSE'}</span>
                    </button>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-sm text-sal-200 truncate">{u.email || 'ईमेल अनुपलब्ध'}</span>
                        {isSuper && (
                          <span className="px-2 py-0.5 bg-sal-500/20 border border-sal-500/40 text-sal-300 text-[10px] font-bold rounded-full">
                            SUPER ADMIN
                          </span>
                        )}
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          isPending
                            ? 'bg-mahua-500/20 text-mahua-300 border border-mahua-500/40'
                            : isApproved
                            ? 'bg-laterite-500/20 text-laterite-300 border border-laterite-500/40'
                            : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                        }`}>
                          {isPending ? '⏳ Pending (FALSE)' : isApproved ? '✓ Approved (TRUE)' : '🚫 Suspended (FALSE)'}
                        </span>
                        <span
                          title={u.sheetSynced ? `Google Sheet (${sheetTitle} tab) में सिंक है` : 'अभी Google Sheet में पुश होना बाकी है — ऊपर Sheet सिंक करें दबाएँ'}
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                            u.sheetSynced
                              ? 'bg-laterite-950/60 text-laterite-300 border-laterite-500/30'
                              : 'bg-mahua-950/60 text-mahua-300 border-mahua-500/30'
                          }`}
                        >
                          {u.sheetSynced ? '✓ In Sheet' : 'Not in Sheet yet'}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 text-xs text-slate-300 mt-1 flex-wrap">
                        <span className="font-semibold text-white">{u.fullName || 'User'}</span>
                      </div>

                      <div className="text-[11px] text-slate-500 mt-0.5">
                        पंजीकरण: {new Date(u.createdAt).toLocaleDateString('hi-IN')} {new Date(u.createdAt).toLocaleTimeString('hi-IN', { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                  </div>

                  {/* Right: Quick Actions */}
                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    {!isSuper && (
                      <>
                        {!isApproved ? (
                          <button
                            onClick={() => setPendingAction({ type: 'checkbox', user: u, nextApproved: true })}
                            disabled={actionLoading === u.uid}
                            className="px-3 py-1.5 bg-laterite-500 hover:bg-laterite-400 active:scale-95 text-slate-950 text-xs font-bold rounded-xl transition-all shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            {actionLoading === u.uid ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                            <span>Approve (TRUE)</span>
                          </button>
                        ) : (
                          <button
                            onClick={() => setPendingAction({ type: 'suspend', user: u })}
                            disabled={actionLoading === u.uid}
                            className="px-3 py-1.5 bg-mahua-500/20 hover:bg-mahua-500/30 text-mahua-300 border border-mahua-500/40 text-xs font-semibold rounded-xl transition-all cursor-pointer"
                          >
                            निलंबित (FALSE)
                          </button>
                        )}

                        <button
                          onClick={() => setPendingAction({ type: 'delete', user: u })}
                          title="Google Sheet और रजिस्ट्री से हटाएँ"
                          className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-xl transition-all cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/80 flex items-center justify-between text-xs text-slate-400 shrink-0">
          <span>कुल उपयोगकर्ता: <strong className="text-white">{users.length}</strong> (Approved TRUE: <strong className="text-laterite-300">{approvedCount}</strong>)</span>
          <a
            href={toBrowserPath('/admin-secure-gateway')}
            className="text-cyan-400 hover:underline font-semibold"
          >
            पूर्ण एडमिन डैशबोर्ड खोलें &rarr;
          </a>
        </div>

        {/* Explicit Confirmation Dialog before mutating Google Sheets / User Registry */}
        {pendingAction && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
            <div className="w-full max-w-md bg-slate-900 border border-sal-500/40 rounded-2xl p-5 shadow-2xl space-y-4">
              <div className="flex items-start gap-3">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  pendingAction.type === 'delete'
                    ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                    : pendingAction.type === 'checkbox' && pendingAction.nextApproved
                    ? 'bg-laterite-500/20 text-laterite-400 border border-laterite-500/40'
                    : 'bg-mahua-500/20 text-mahua-400 border border-mahua-500/40'
                }`}>
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">
                    {pendingAction.type === 'delete'
                      ? 'Google Sheet से उपयोगकर्ता हटाने की पुष्टि'
                      : pendingAction.type === 'suspend'
                      ? 'उपयोगकर्ता निलंबित करने की पुष्टि'
                      : pendingAction.nextApproved
                      ? 'Approved = TRUE करने की पुष्टि'
                      : 'Approved = FALSE करने की पुष्टि'}
                  </h3>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                    {pendingAction.type === 'delete' ? (
                      <>क्या आप <strong className="text-white font-mono">{pendingAction.user.email}</strong> ({pendingAction.user.fullName}) की पंक्ति को Google Sheet और सर्वर रजिस्ट्री से स्थायी रूप से हटाना चाहते हैं?</>
                    ) : pendingAction.type === 'suspend' ? (
                      <>क्या आप <strong className="text-white font-mono">{pendingAction.user.email}</strong> का Google Sheet चेकबॉक्स <strong className="text-mahua-300">FALSE</strong> और स्थिति <strong>Suspended</strong> करना चाहते हैं?</>
                    ) : pendingAction.nextApproved ? (
                      <>क्या आप <strong className="text-white font-mono">{pendingAction.user.email}</strong> के सामने Google Sheet में <strong className="text-laterite-300">Approved = TRUE</strong> मार्क करके पोर्टल एक्सेस देना चाहते हैं?</>
                    ) : (
                      <>क्या आप <strong className="text-white font-mono">{pendingAction.user.email}</strong> के सामने Google Sheet में <strong className="text-mahua-300">Approved = FALSE</strong> (Pending) करना चाहते हैं?</>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setPendingAction(null)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  रद्द करें
                </button>
                <button
                  type="button"
                  onClick={executeConfirmedMutation}
                  className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    pendingAction.type === 'delete'
                      ? 'bg-rose-600 hover:bg-rose-500 text-white'
                      : pendingAction.type === 'checkbox' && pendingAction.nextApproved
                      ? 'bg-laterite-500 hover:bg-laterite-400 text-slate-950'
                      : 'bg-mahua-500 hover:bg-mahua-400 text-slate-950'
                  }`}
                >
                  पुष्टि करें (Confirm)
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
