import React, { useState, useEffect } from 'react';
import { 
  Shield, Users, DollarSign, Activity, Settings, CheckCircle2, XCircle, 
  AlertTriangle, Lock, LogOut, ArrowLeft, RefreshCw, BarChart2, Cpu, 
  Sliders, Database, Zap, Search, School, KeyRound, Clock, UserCheck, Check, Filter, Trash2,
  FileSpreadsheet, ExternalLink, Link2, CheckSquare, Square, Webhook, Copy
} from 'lucide-react';
import { auth, loginWithGoogle, logoutUser } from '../firebase';
import { quotaManager, UserAccount } from '../lib/quotaManager';
import { googleSheetsSync, GOOGLE_APPS_SCRIPT_TEMPLATE } from '../lib/googleSheetsUserSync';
import { securitySandbox, SecurityIncident } from '../lib/securitySandbox';
import { CostDashboardModal } from './CostDashboardModal';
import { ContinualHarnessModal } from './ContinualHarnessModal';
import { BenchmarkModal } from './BenchmarkModal';
import { AdminCsvSyncPanel } from './AdminCsvSyncPanel';

const SUPER_ADMIN_EMAILS = ['pranav19.inteal5@gmail.com', 'pranav19feb87@gmail.com'];

export function AdminProtectedRoute({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState(auth.currentUser);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(user => {
      setCurrentUser(user);
      if (user && user.email) {
        const cleanEmail = user.email.toLowerCase().trim();
        const account = quotaManager.authenticate(user.email);
        if (SUPER_ADMIN_EMAILS.includes(cleanEmail) || (account && account.role === 'admin')) {
          setIsAdmin(true);
          quotaManager.syncAdminUsersFromServerAsync().catch(() => {});
        } else {
          setIsAdmin(false);
        }
      } else {
        setIsAdmin(false);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const handleAdminGoogleLogin = async () => {
    try {
      setAuthError(null);
      const result = await loginWithGoogle();
      const email = result.user.email?.toLowerCase().trim();
      if (email) {
        const account = quotaManager.authenticate(email);
        if (SUPER_ADMIN_EMAILS.includes(email) || (account && account.role === 'admin')) {
          setIsAdmin(true);
          quotaManager.syncAdminUsersFromServerAsync().catch(() => {});
        } else {
          setAuthError('Access Denied: Your account does not have Super Admin privileges.');
          setIsAdmin(false);
        }
      }
    } catch (err: any) {
      setAuthError(err.message || 'Authentication failed');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-cyan-400">
        <RefreshCw className="w-8 h-8 animate-spin mr-3" />
        <span className="text-lg font-semibold">Verifying Secure Admin Gatekeeper Credentials...</span>
      </div>
    );
  }

  if (!currentUser || !isAdmin) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-cyan-950 flex items-center justify-center p-6 text-white font-sans">
        <div className="max-w-md w-full bg-slate-900/80 border border-cyan-500/30 rounded-3xl p-8 shadow-2xl backdrop-blur-xl relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-amber-500 via-rose-500 to-cyan-500" />
          
          <div className="flex justify-center mb-6">
            <div className="w-16 h-16 rounded-2xl bg-cyan-500/10 border border-cyan-500/40 flex items-center justify-center shadow-inner">
              <Shield className="w-8 h-8 text-cyan-400" />
            </div>
          </div>

          <h1 className="text-2xl font-bold text-center mb-2 tracking-tight">Master Admin Gateway</h1>
          <p className="text-xs text-center text-cyan-200/60 mb-6">Bhasha Deep Enterprise Superadmin Security Portal</p>

          {authError && (
            <div className="mb-4 p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-300 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{authError}</span>
            </div>
          )}

          {currentUser && !isAdmin && (
            <div className="mb-4 p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-amber-300 text-xs">
              Signed in as <strong className="text-white">{currentUser.email}</strong> without admin clearance.
            </div>
          )}

          <div className="space-y-4">
            <button
              onClick={handleAdminGoogleLogin}
              className="w-full py-3.5 px-4 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold rounded-xl transition-all shadow-lg shadow-cyan-500/20 flex items-center justify-center gap-2 cursor-pointer text-sm"
            >
              <Lock className="w-4 h-4" />
              <span>Authenticate with Google Admin</span>
            </button>

            <a
              href="/"
              className="w-full py-3 px-4 bg-slate-800 hover:bg-slate-700 text-cyan-200 font-medium rounded-xl transition-all flex items-center justify-center gap-2 text-xs border border-cyan-500/20"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Return to Bhasha Deep App</span>
            </a>
          </div>

          <p className="text-[10px] text-center text-slate-500 mt-6">
            Secured by Zero-Trust ABAC Security Rules & OAuth 2.0 Gatekeeper.
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

export function AdminDashboard() {
  const [activeTab, setActiveTab] = useState<'users' | 'csv' | 'telemetry' | 'harness' | 'security' | 'settings'>('users');
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [searchFilter, setSearchFilter] = useState('');
  const [globalWeeklyLimit, setGlobalWeeklyLimit] = useState<number>(() => quotaManager.getDefaultWeeklyLimit());
  const [globalKillSwitch, setGlobalKillSwitch] = useState<boolean>(() => {
    return localStorage.getItem('bhashadeep_global_killswitch') === 'true';
  });
  const [costThreshold, setCostThreshold] = useState<number>(() => {
    return Number(localStorage.getItem('bhashadeep_cost_threshold') || '100');
  });
  const [securityState, setSecurityState] = useState(() => securitySandbox.getLockdownDetails());
  const [incidents, setIncidents] = useState<SecurityIncident[]>(() => securitySandbox.getIncidents());
  const [securityNotice, setSecurityNotice] = useState<string | null>(null);

  const [adminSyncError, setAdminSyncError] = useState<string | null>(() => quotaManager.getLastAdminSyncError());

  useEffect(() => {
    setUsers(quotaManager.getUsers());
    setAdminSyncError(quotaManager.getLastAdminSyncError());

    const pullUsers = () => {
      quotaManager.syncAdminUsersFromServerAsync().then(() => {
        setUsers(quotaManager.getUsers());
        setAdminSyncError(quotaManager.getLastAdminSyncError());
      }).catch(() => {});
    };

    pullUsers();
    const poll = setInterval(pullUsers, 15000);

    const unsubQuota = quotaManager.subscribe(() => {
      setUsers(quotaManager.getUsers());
      setAdminSyncError(quotaManager.getLastAdminSyncError());
      setGlobalWeeklyLimit(quotaManager.getDefaultWeeklyLimit());
    });

    const unsubSecurity = securitySandbox.subscribe(() => {
      setSecurityState(securitySandbox.getLockdownDetails());
      setIncidents(securitySandbox.getIncidents());
    });

    return () => {
      clearInterval(poll);
      unsubQuota();
      unsubSecurity();
    };
  }, []);

  const handleToggleKillSwitch = (val: boolean) => {
    setGlobalKillSwitch(val);
    localStorage.setItem('bhashadeep_global_killswitch', String(val));
  };

  const handleUpdateThreshold = (val: number) => {
    setCostThreshold(val);
    localStorage.setItem('bhashadeep_cost_threshold', String(val));
  };

  const handleUpdateGlobalWeeklyLimit = (val: number) => {
    if (!isNaN(val) && val > 0) {
      quotaManager.setDefaultWeeklyLimit(val);
    }
  };

  const handleTripLockdown = () => {
    securitySandbox.triggerLockdown('Super Admin Manual Security Lockdown via Admin Nerve Center');
    setSecurityNotice('🚨 Fail-Safe Read-Only Lockdown Tripped! All mutations across Firestore & local storage are now quarantined.');
    setTimeout(() => setSecurityNotice(null), 6000);
  };

  const handleDisarmLockdown = () => {
    const adminEmail = auth.currentUser?.email || 'pranav19.inteal5@gmail.com';
    const success = securitySandbox.disarmLockdown(adminEmail);
    if (success) {
      setSecurityNotice('🛡️ Security Lockdown Disarmed. Normal database operations restored.');
    } else {
      setSecurityNotice('❌ Disarm Failed: Only authorized Super Admin can disarm lockdown.');
    }
    setTimeout(() => setSecurityNotice(null), 6000);
  };

  const handleClearIncidents = () => {
    const adminEmail = auth.currentUser?.email || 'pranav19.inteal5@gmail.com';
    securitySandbox.clearIncidents(adminEmail);
    setSecurityNotice('🧹 Incident audit log cleared.');
    setTimeout(() => setSecurityNotice(null), 4000);
  };

  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved'>('all');
  const [editingQuotaUid, setEditingQuotaUid] = useState<string | null>(null);
  const [editingQuotaValue, setEditingQuotaValue] = useState<string>('100');
  const [sheetUrl, setSheetUrl] = useState<string | null>(() => googleSheetsSync.getSpreadsheetUrl());
  const [sheetInput, setSheetInput] = useState('');
  const [showSheetLinkBox, setShowSheetLinkBox] = useState(false);
  const [sheetBusy, setSheetBusy] = useState(false);
  const [sheetStatusMsg, setSheetStatusMsg] = useState<string | null>(null);
  const [liveCsvReady, setLiveCsvReady] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState<string | null>(null);
  const [webhookInput, setWebhookInput] = useState('');
  const [showWebhookBox, setShowWebhookBox] = useState(false);
  const [webhookReady, setWebhookReady] = useState(false);
  const [webhookError, setWebhookError] = useState<string | null>(null);
  const [sheetTitle, setSheetTitle] = useState<string>('UsersRegistry');
  const [copiedScript, setCopiedScript] = useState(false);
  const [pendingSheetMutation, setPendingSheetMutation] = useState<{
    type: 'checkbox' | 'suspend' | 'reject' | 'delete';
    user: UserAccount;
    nextApproved?: boolean;
  } | null>(null);

  useEffect(() => {
    quotaManager.getServerSheetsConfigAsync().then(cfg => {
      if (cfg.sheetUrl) setSheetUrl(cfg.sheetUrl);
      if (cfg.sheetTitle) setSheetTitle(cfg.sheetTitle);
      setLiveCsvReady(cfg.lastCsvSyncOk);
      setWebhookUrl(cfg.webhookUrl);
      if (cfg.webhookUrl) setWebhookInput(cfg.webhookUrl);
      setWebhookReady(cfg.webhookConfigured && (cfg.lastWebhookSyncOk || cfg.lastCsvSyncOk));
      setWebhookError(cfg.lastWebhookSyncError || null);
    }).catch(() => {});
  }, []);

  const handleSaveWebhook = async () => {
    try {
      setSheetBusy(true);
      setSheetStatusMsg(null);
      const res = await quotaManager.saveSheetsWebhookUrlAsync(webhookInput.trim());
      setWebhookUrl(res.webhookUrl);
      setWebhookReady(res.webhookConfigured && (res.lastWebhookSyncOk || res.lastCsvSyncOk));
      setWebhookError(res.lastWebhookSyncError || null);
      setUsers(quotaManager.getUsers());
      if (res.webhookUrl) {
        setSheetStatusMsg(
          res.lastWebhookSyncOk
            ? `Instant Google Sheets Auto-Push Webhook connected! Rows populate in the "${sheetTitle}" tab of your Google Sheet.`
            : `Webhook saved (${res.lastWebhookSyncError || 'check Apps Script deployment as Web App: Anyone'}).`
        );
      } else {
        setSheetStatusMsg('Google Sheets Webhook removed.');
      }
    } catch (err: any) {
      setSheetStatusMsg(err?.message || 'Failed to save Google Sheets Webhook URL.');
    } finally {
      setSheetBusy(false);
    }
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_TEMPLATE);
      setCopiedScript(true);
      setSheetStatusMsg('Copied Apps Script code! Paste in Google Sheet -> Extensions -> Apps Script -> Deploy as Web App (Anyone).');
      setTimeout(() => setCopiedScript(false), 3000);
    } catch {
      setSheetStatusMsg('Unable to copy automatically — please allow clipboard access.');
    }
  };

  const handleConnectSheet = async (existingUrlOrId?: string) => {
    try {
      setSheetBusy(true);
      setSheetStatusMsg(null);
      const res = await quotaManager.connectGoogleSheetAsync(existingUrlOrId);
      setSheetUrl(res.sheetUrl);
      if (res.sheetTitle) setSheetTitle(res.sheetTitle);
      setLiveCsvReady(res.lastCsvSyncOk);
      setShowSheetLinkBox(false);
      setSheetInput('');
      setUsers(quotaManager.getUsers());
      setSheetStatusMsg(`Google Sheet connected & synced (${res.syncedCount} users) in the "${res.sheetTitle}" tab. Tick TRUE/FALSE next to any Email ID.`);
    } catch (err: any) {
      setSheetStatusMsg(err?.message || 'Failed to connect Google Sheet.');
    } finally {
      setSheetBusy(false);
    }
  };

  const handleSyncSheet = async () => {
    try {
      setSheetBusy(true);
      setSheetStatusMsg(null);
      if (webhookUrl) {
        const res = await quotaManager.forcePushAndSyncWebhookAsync();
        setLiveCsvReady(res.lastCsvSyncOk);
        setWebhookReady(res.webhookConfigured && (res.lastWebhookSyncOk || res.lastCsvSyncOk));
        setWebhookError(res.lastWebhookSyncError || null);
        if (res.sheetTitle) setSheetTitle(res.sheetTitle);
        setUsers(quotaManager.getUsers());
        if (res.syncOk) {
          setSheetStatusMsg(
            res.pushedCount > 0
              ? `Synced! Pushed ${res.pushedCount} new user(s) to Google Sheets ("${res.sheetTitle}" tab) and pulled TRUE/FALSE ticks.`
              : `Synced with Google Sheets ("${res.sheetTitle}" tab). All users and TRUE/FALSE checkboxes are up to date.`
          );
        } else {
          setSheetStatusMsg(
            res.lastWebhookSyncError || res.lastCsvSyncError || 'Webhook sync did not complete. Check your Apps Script Web App deployment.'
          );
        }
      } else {
        await quotaManager.syncAdminUsersFromServerAsync({ interactiveGoogleSheet: true });
        const cfg = await quotaManager.getServerSheetsConfigAsync();
        if (cfg.sheetUrl) setSheetUrl(cfg.sheetUrl);
        if (cfg.sheetTitle) setSheetTitle(cfg.sheetTitle);
        setLiveCsvReady(cfg.lastCsvSyncOk);
        setWebhookUrl(cfg.webhookUrl);
        setWebhookReady(cfg.webhookConfigured && (cfg.lastWebhookSyncOk || cfg.lastCsvSyncOk));
        setWebhookError(cfg.lastWebhookSyncError || null);
        setUsers(quotaManager.getUsers());
        setSheetStatusMsg(`Synced TRUE/FALSE approval checkboxes bidirectionally with Google Sheets ("${cfg.sheetTitle || 'UsersRegistry'}" tab).`);
      }
    } catch (err: any) {
      setSheetStatusMsg(err?.message || 'Sheet sync failed.');
    } finally {
      setSheetBusy(false);
    }
  };

  const handleExecuteConfirmedSheetMutation = async () => {
    if (!pendingSheetMutation) return;
    const { type, user, nextApproved } = pendingSheetMutation;
    setPendingSheetMutation(null);
    try {
      if (type === 'checkbox') {
        await quotaManager.setUserApprovalCheckboxAsync(user.uid, Boolean(nextApproved));
        setSheetStatusMsg(`Updated ${user.email}: Approved = ${nextApproved ? 'TRUE' : 'FALSE'}.`);
      } else if (type === 'suspend') {
        await quotaManager.updateStatusAsync(user.uid, 'suspended', user.role || 'user');
        setSheetStatusMsg(`Suspended ${user.email} (Approved = FALSE).`);
      } else if (type === 'reject') {
        await quotaManager.updateStatusAsync(user.uid, 'rejected', user.role || 'user');
        setSheetStatusMsg(`Rejected ${user.email} (Approved = FALSE).`);
      } else if (type === 'delete') {
        await quotaManager.deleteUserAsync(user.uid);
        setSheetStatusMsg(`Removed ${user.email} from registry & Google Sheet.`);
      }
      setUsers(quotaManager.getUsers());
    } catch (err: any) {
      setSheetStatusMsg(err?.message || 'Failed to update user.');
    }
  };

  const pendingUsers = users.filter(u => u.status === 'pending');

  const filteredUsers = users.filter(u => {
    const matchesSearch = 
      u.email.toLowerCase().includes(searchFilter.toLowerCase()) ||
      u.udiseCode.toLowerCase().includes(searchFilter.toLowerCase()) ||
      (u.evvId && u.evvId.toLowerCase().includes(searchFilter.toLowerCase())) ||
      u.fullName.toLowerCase().includes(searchFilter.toLowerCase()) ||
      (u.schoolName && u.schoolName.toLowerCase().includes(searchFilter.toLowerCase()));

    if (!matchesSearch) return false;
    if (statusFilter === 'pending') return u.status === 'pending';
    if (statusFilter === 'approved') return u.status === 'approved';
    return true;
  });

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col md:flex-row font-sans selection:bg-cyan-500 selection:text-slate-950 overflow-x-hidden">
      {/* Admin Sidebar */}
      <aside className="w-full md:w-72 bg-slate-900 border-b md:border-b-0 md:border-r border-cyan-500/20 flex flex-col justify-between shrink-0">
        <div>
          <div className="p-6 border-b border-cyan-500/20 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-300">
              <Shield className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-bold text-base text-white tracking-tight">Admin Nerve Center</h2>
              <p className="text-[11px] text-cyan-400/70 font-mono">Bhasha Deep v3.5</p>
            </div>
          </div>

          <nav className="p-4 space-y-2">
            <button
              onClick={() => setActiveTab('users')}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                activeTab === 'users' ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20' : 'text-slate-400 hover:bg-slate-800/80 hover:text-cyan-300'
              }`}
            >
              <div className="flex items-center gap-3">
                <Users className="w-5 h-5" />
                <span>User Approvals &amp; Access</span>
              </div>
              {pendingUsers.length > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-400 text-slate-950 shadow-sm animate-pulse">
                  {pendingUsers.length}
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveTab('csv')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                activeTab === 'csv' ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20' : 'text-slate-400 hover:bg-slate-800/80 hover:text-cyan-300'
              }`}
            >
              <FileSpreadsheet className="w-5 h-5" />
              <span>CSV Corpus Sync</span>
            </button>

            <button
              onClick={() => setActiveTab('telemetry')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                activeTab === 'telemetry' ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20' : 'text-slate-400 hover:bg-slate-800/80 hover:text-cyan-300'
              }`}
            >
              <Activity className="w-5 h-5" />
              <span>Cost & Telemetry</span>
            </button>

            <button
              onClick={() => setActiveTab('harness')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                activeTab === 'harness' ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20' : 'text-slate-400 hover:bg-slate-800/80 hover:text-cyan-300'
              }`}
            >
              <BarChart2 className="w-5 h-5" />
              <span>Quality & Continuous Harness</span>
            </button>

            <button
              onClick={() => setActiveTab('security')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                activeTab === 'security' ? 'bg-rose-500 text-white shadow-md shadow-rose-500/30' : 'text-slate-400 hover:bg-slate-800/80 hover:text-rose-300'
              }`}
            >
              <Shield className="w-5 h-5" />
              <span>Cybersecurity & Sandbox</span>
            </button>

            <button
              onClick={() => setActiveTab('settings')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                activeTab === 'settings' ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20' : 'text-slate-400 hover:bg-slate-800/80 hover:text-cyan-300'
              }`}
            >
              <Settings className="w-5 h-5" />
              <span>Global Settings & Kill-Switch</span>
            </button>
          </nav>
        </div>

        <div className="p-4 border-t border-cyan-500/20 space-y-3">
          <a
            href="/"
            className="w-full py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-cyan-200 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-2 border border-cyan-500/30"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Exit Admin Panel</span>
          </a>

          <button
            onClick={() => {
              quotaManager.setAdminSessionToken(null);
              logoutUser().finally(() => { window.location.href = '/'; });
            }}
            className="w-full py-2.5 px-4 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-2 border border-rose-500/30 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out Admin</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        <header className="h-20 bg-slate-900/60 border-b border-cyan-500/20 px-8 flex items-center justify-between sticky top-0 z-20 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-bold text-white">
              {activeTab === 'users' && 'User Approvals & Quota Enforcer'}
              {activeTab === 'csv' && 'Automated CSV Corpus Sync & Schema Manager'}
              {activeTab === 'telemetry' && 'Live Operational Cost & Token Telemetry'}
              {activeTab === 'harness' && 'Quality Benchmark & Continuous Harness'}
              {activeTab === 'security' && 'Zero-Trust Cybersecurity & Fail-Safe Read-Only Sandbox'}
              {activeTab === 'settings' && 'Global Kill-Switch & System Controller'}
            </h1>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <span className="px-3 py-1.5 bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 rounded-full font-mono flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Secure Gateway Active
            </span>
          </div>
        </header>

        <div className="p-8 flex-1">
          {activeTab === 'csv' && <AdminCsvSyncPanel />}

          {activeTab === 'users' && (
            <div className="space-y-6">
              {/* Google Sheets TRUE/FALSE Approval Registry Control Panel */}
              <div className="bg-slate-900/80 border border-emerald-500/30 rounded-3xl p-5 shadow-xl space-y-3">
                <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
                      <FileSpreadsheet className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-white">Google Sheets User Approval Registry (TRUE / FALSE)</h3>
                        {webhookUrl ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                            {webhookReady ? 'AUTO-PUSH WEBHOOK ACTIVE' : 'WEBHOOK SAVED'}
                          </span>
                        ) : sheetUrl ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                            {liveCsvReady ? 'CONNECTED • LIVE AUTO-READ' : 'CONNECTED (OAUTH)'}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                            NOT LINKED YET
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        New users register directly with Email + 4-digit PIN (zero Firebase). Rows populate in the <code className="px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 font-mono text-[11px]">{sheetTitle}</code> tab of your Google Sheet (not Sheet1). Click <strong className="text-cyan-300">Sync Sheet</strong> anytime to force-push unsynced users.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {sheetUrl && (
                      <a
                        href={sheetUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3.5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Open Google Sheet</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowWebhookBox(v => !v)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${
                        webhookUrl
                          ? 'bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-500/40 text-emerald-300'
                          : 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-500/40 text-amber-300'
                      }`}
                    >
                      <Webhook className="w-3.5 h-3.5" />
                      <span>{webhookUrl ? 'Auto-Push Webhook' : 'Setup Auto-Push (1 min)'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={sheetBusy}
                      onClick={handleSyncSheet}
                      className="px-3.5 py-2 bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${sheetBusy ? 'animate-spin' : ''}`} />
                      <span>Sync Sheet (TRUE/FALSE)</span>
                    </button>
                    <button
                      type="button"
                      disabled={sheetBusy}
                      onClick={() => handleConnectSheet()}
                      className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{sheetUrl ? 'Reconnect OAuth' : 'Create Google Sheet'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSheetLinkBox(v => !v)}
                      className="px-3 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Link2 className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Link Sheet URL</span>
                    </button>
                  </div>
                </div>

                {adminSyncError && (
                  <div className="p-3 bg-rose-500/15 border border-rose-500/40 rounded-xl text-xs text-rose-200 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                      <span>{adminSyncError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => quotaManager.syncAdminUsersFromServerAsync()}
                      className="px-3 py-1 bg-rose-500/30 hover:bg-rose-500/40 text-white rounded-lg text-xs font-bold cursor-pointer"
                    >
                      Retry Sync
                    </button>
                  </div>
                )}

                {webhookError && (
                  <div className="p-3 bg-amber-500/15 border border-amber-500/40 rounded-xl text-xs text-amber-200 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                      <span><strong>Google Sheet Webhook Error:</strong> {webhookError}</span>
                    </div>
                    <button
                      type="button"
                      disabled={sheetBusy}
                      onClick={handleSyncSheet}
                      className="px-3 py-1 bg-amber-500/30 hover:bg-amber-500/40 text-white rounded-lg text-xs font-bold cursor-pointer shrink-0"
                    >
                      Force Push Now
                    </button>
                  </div>
                )}

                {showWebhookBox && (
                  <div className="p-4 bg-slate-950/90 border border-emerald-500/30 rounded-2xl space-y-3 text-xs">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-bold text-emerald-300">
                        Instant Google Sheets Auto-Push (Apps Script Web App) — delivers every new registration to your private Sheet immediately:
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyScript}
                        className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>{copiedScript ? 'Copied Apps Script!' : 'Copy Apps Script Code'}</span>
                      </button>
                    </div>
                    <ol className="list-decimal list-inside text-[11px] text-slate-300 space-y-1">
                      <li>Open your Google Sheet &rarr; <strong>Extensions &rarr; Apps Script</strong>.</li>
                      <li>Paste the copied code, click <strong>Save</strong>, then <strong>Deploy &rarr; New deployment &rarr; Web app</strong> (Execute as: <em>Me</em>, Who has access: <em>Anyone</em>).</li>
                      <li>Paste the Web App URL (<code className="text-cyan-300">https://script.google.com/macros/s/.../exec</code>) below and click <strong>Save &amp; Sync Now</strong>:</li>
                    </ol>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="url"
                        value={webhookInput}
                        onChange={e => setWebhookInput(e.target.value)}
                        placeholder="https://script.google.com/macros/s/.../exec"
                        className="flex-1 bg-slate-900 border border-emerald-500/40 rounded-xl px-3.5 py-2 text-xs text-white outline-none focus:border-emerald-400 font-mono"
                      />
                      <button
                        type="button"
                        disabled={sheetBusy}
                        onClick={handleSaveWebhook}
                        className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-xl text-xs cursor-pointer disabled:opacity-50"
                      >
                        Save &amp; Sync Now
                      </button>
                    </div>
                  </div>
                )}

                {showSheetLinkBox && (
                  <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-800">
                    <input
                      type="text"
                      value={sheetInput}
                      onChange={e => setSheetInput(e.target.value)}
                      placeholder="Paste existing Google Sheets URL or Spreadsheet ID..."
                      className="flex-1 bg-slate-950 border border-cyan-500/40 rounded-xl px-3.5 py-2 text-xs text-white outline-none focus:border-cyan-400"
                    />
                    <button
                      type="button"
                      disabled={sheetBusy || !sheetInput.trim()}
                      onClick={() => handleConnectSheet(sheetInput)}
                      className="px-4 py-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold rounded-xl text-xs cursor-pointer disabled:opacity-50"
                    >
                      Link &amp; Sync
                    </button>
                  </div>
                )}

                {sheetStatusMsg && (
                  <div className="text-xs text-emerald-300 bg-emerald-950/40 border border-emerald-500/30 rounded-xl px-3 py-2">
                    {sheetStatusMsg}
                  </div>
                )}
              </div>

              {/* Dedicated Pending Approvals Queue Banner */}
              {pendingUsers.length > 0 && (
                <div className="bg-gradient-to-r from-amber-950/60 via-slate-900 to-amber-950/40 border-2 border-amber-500/50 rounded-3xl p-6 shadow-2xl relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
                  
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-5 border-b border-amber-500/30 pb-4">
                    <div className="flex items-center gap-3">
                      <div className="p-3 bg-amber-500/20 text-amber-400 rounded-2xl border border-amber-500/40 shadow-inner">
                        <Clock className="w-6 h-6 animate-pulse" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-lg font-bold text-white tracking-tight">
                            लंबित उपयोगकर्ता अनुमोदन (Pending User Approvals)
                          </h3>
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-400 text-slate-950">
                            {pendingUsers.length} नए अनुरोध
                          </span>
                        </div>
                        <p className="text-xs text-amber-200/70">
                          नए पंजीकृत उपयोगकर्ताओं के ईमेल सत्यापित कर TRUE/FALSE स्वीकृति दें।
                        </p>
                      </div>
                    </div>

                    <button
                      onClick={() => setStatusFilter(statusFilter === 'pending' ? 'all' : 'pending')}
                      className="px-3.5 py-2 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2"
                    >
                      <Filter className="w-3.5 h-3.5" />
                      <span>{statusFilter === 'pending' ? 'Show All Users' : 'Filter Pending Only'}</span>
                    </button>
                  </div>

                  {/* Pending Cards Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {pendingUsers.map((pu, idx) => (
                      <div 
                        key={`${pu.uid}-${idx}`} 
                        className="bg-slate-950/80 border border-amber-500/30 rounded-2xl p-4 shadow-lg flex flex-col justify-between gap-3 hover:border-amber-400/60 transition-all"
                      >
                        <div className="space-y-2">
                          <div className="flex justify-between items-start gap-2">
                            <div className="min-w-0">
                              <div className="font-mono font-bold text-cyan-200 text-xs truncate">{pu.email}</div>
                              <div className="text-xs text-slate-300 mt-0.5 truncate">{pu.fullName}</div>
                            </div>
                            <div className="flex flex-col items-end gap-1 shrink-0">
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                Pending
                              </span>
                              <span className={`px-1.5 py-0.5 rounded text-[9px] font-semibold border ${
                                pu.sheetSynced
                                  ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/30'
                                  : 'bg-amber-950/60 text-amber-300 border-amber-500/30'
                              }`}>
                                {pu.sheetSynced ? '✓ In Sheet' : 'Not in Sheet yet'}
                              </span>
                            </div>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Registered: {new Date(pu.createdAt).toLocaleDateString('hi-IN')} {new Date(pu.createdAt).toLocaleTimeString('hi-IN', { hour: '2-digit', minute: '2-digit' })}
                          </div>
                        </div>

                        <div className="flex gap-2 pt-2 border-t border-slate-800/80">
                          <button
                            onClick={() => setPendingSheetMutation({ type: 'checkbox', user: pu, nextApproved: true })}
                            className="flex-1 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Check className="w-4 h-4" />
                            <span>Approve (TRUE)</span>
                          </button>
                          <button
                            onClick={() => setPendingSheetMutation({ type: 'reject', user: pu })}
                            className="py-2 px-3 bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 rounded-xl text-xs font-bold transition-all cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Search & Status Filter Controls */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-900/50 p-4 rounded-2xl border border-cyan-500/20">
                <div className="relative w-full sm:w-96">
                  <input
                    type="text"
                    value={searchFilter}
                    onChange={(e) => setSearchFilter(e.target.value)}
                    placeholder="Search by Email or Name..."
                    className="w-full bg-slate-950 border border-cyan-500/30 rounded-xl px-4 py-2.5 pl-10 text-xs outline-none focus:border-cyan-400 text-white placeholder:text-slate-500"
                  />
                  <Search className="w-4 h-4 text-cyan-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <button
                    onClick={() => setStatusFilter('all')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer border ${
                      statusFilter === 'all'
                        ? 'bg-cyan-500 text-slate-950 border-cyan-400 font-bold'
                        : 'bg-slate-950 text-slate-400 border-slate-800 hover:bg-slate-800'
                    }`}
                  >
                    All ({users.length})
                  </button>
                  <button
                    onClick={() => setStatusFilter('pending')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer border flex items-center gap-1.5 ${
                      statusFilter === 'pending'
                        ? 'bg-amber-500 text-slate-950 border-amber-400 font-bold'
                        : 'bg-slate-950 text-amber-300 border-slate-800 hover:bg-slate-800'
                    }`}
                  >
                    <span>Pending</span>
                    <span className="px-1.5 py-0.2 bg-amber-950/80 text-amber-300 rounded-full text-[10px]">
                      {pendingUsers.length}
                    </span>
                  </button>
                  <button
                    onClick={() => setStatusFilter('approved')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer border ${
                      statusFilter === 'approved'
                        ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-bold'
                        : 'bg-slate-950 text-slate-400 border-slate-800 hover:bg-slate-800'
                    }`}
                  >
                    Approved ({users.filter(u => u.status === 'approved').length})
                  </button>
                </div>
              </div>

              {/* Master Teacher Table */}
              <div className="bg-slate-900/50 border border-cyan-500/20 rounded-2xl overflow-hidden shadow-xl">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-900 text-cyan-300 uppercase text-[11px] tracking-wider border-b border-cyan-500/20">
                      <tr>
                        <th className="p-4">Approved (TRUE/FALSE)</th>
                        <th className="p-4">Email ID &amp; Name</th>
                        <th className="p-4">Role</th>
                        <th className="p-4">Status</th>
                        <th className="p-4">Token Quota &amp; Usage</th>
                        <th className="p-4 text-right">Admin Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {filteredUsers.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="p-8 text-center text-slate-500 text-xs">
                            No users found matching current filters.
                          </td>
                        </tr>
                      ) : (
                        filteredUsers.map((u, idx) => {
                          const isSuper = SUPER_ADMIN_EMAILS.includes((u.email || '').toLowerCase());
                          const isApproved = u.status === 'approved' || isSuper;
                          return (
                          <tr key={`${u.uid}-${idx}`} className={`hover:bg-slate-800/40 transition-colors ${u.status === 'pending' ? 'bg-amber-500/5' : ''}`}>
                            {/* Native TRUE / FALSE Checkbox Toggle */}
                            <td className="p-4">
                              <button
                                type="button"
                                disabled={isSuper}
                                onClick={() => setPendingSheetMutation({ type: 'checkbox', user: u, nextApproved: !isApproved })}
                                className={`px-2.5 py-1.5 rounded-xl border inline-flex items-center gap-1.5 font-mono text-xs font-bold transition-all ${
                                  isSuper
                                    ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300 cursor-not-allowed'
                                    : isApproved
                                    ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/30 cursor-pointer'
                                    : 'bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25 cursor-pointer'
                                }`}
                              >
                                {isApproved ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                                <span>{isApproved ? 'TRUE' : 'FALSE'}</span>
                              </button>
                            </td>

                            {/* Email ID & Name */}
                            <td className="p-4">
                              <div className="text-xs text-cyan-200 font-mono font-bold">{u.email}</div>
                              <div className="font-medium text-white text-xs mt-0.5">{u.fullName}</div>
                            </td>

                            {/* Role */}
                            <td className="p-4">
                              <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                u.role === 'admin' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                              }`}>
                                {u.role}
                              </span>
                            </td>

                            {/* Status */}
                            <td className="p-4">
                              <div className="flex flex-col items-start gap-1">
                                <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                  u.status === 'approved' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' :
                                  u.status === 'suspended' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' :
                                  u.status === 'rejected' ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' :
                                  'bg-amber-500/20 text-amber-300 border border-amber-500/40 animate-pulse'
                                }`}>
                                  {u.status}
                                </span>
                                <span
                                  title={u.sheetSynced ? `Present in Google Sheet (${sheetTitle} tab)` : 'Click Sync Sheet to push this user to Google Sheets'}
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                    u.sheetSynced
                                      ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/30'
                                      : 'bg-amber-950/60 text-amber-300 border-amber-500/30'
                                  }`}
                                >
                                  {u.sheetSynced ? '✓ In Sheet' : 'Not in Sheet yet'}
                                </span>
                              </div>
                            </td>

                            {/* Quota */}
                            <td className="p-4">
                              <div className="text-xs font-mono">
                                <span className="text-cyan-300 font-bold">{u.tokensUsed.toLocaleString()}</span> / {u.tokenQuota.toLocaleString()}
                              </div>
                              <div className="w-28 h-1.5 bg-slate-800 rounded-full mt-1 overflow-hidden">
                                <div 
                                  className={`h-full rounded-full ${u.tokensUsed >= u.tokenQuota ? 'bg-rose-500' : 'bg-cyan-400'}`}
                                  style={{ width: `${Math.min(100, (u.tokensUsed / u.tokenQuota) * 100)}%` }} 
                                />
                              </div>
                            </td>

                            {/* Actions */}
                            <td className="p-4 text-right space-x-1.5 whitespace-nowrap">
                              {!isApproved && !isSuper && (
                                <button
                                  onClick={() => setPendingSheetMutation({ type: 'checkbox', user: u, nextApproved: true })}
                                  className="px-3 py-1 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-lg text-xs font-bold transition-all shadow-sm cursor-pointer inline-flex items-center gap-1"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Approve</span>
                                </button>
                              )}
                              {u.status !== 'suspended' && !isSuper && (
                                <button
                                  onClick={() => setPendingSheetMutation({ type: 'suspend', user: u })}
                                  className="px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 rounded-lg text-xs font-bold transition-all cursor-pointer"
                                >
                                  Suspend
                                </button>
                              )}
                              {u.status !== 'rejected' && !isSuper && (
                                <button
                                  onClick={() => setPendingSheetMutation({ type: 'reject', user: u })}
                                  className="px-2.5 py-1 bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 rounded-lg text-xs font-bold transition-all cursor-pointer"
                                >
                                  Reject
                                </button>
                              )}
                              {!isSuper && (
                                <button
                                  onClick={() => setPendingSheetMutation({ type: 'delete', user: u })}
                                  className="px-2.5 py-1 bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-400 rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1"
                                  title="Delete User Account"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Delete</span>
                                </button>
                              )}
                              {editingQuotaUid === u.uid ? (
                                <div className="inline-flex items-center gap-1 ml-1">
                                  <input
                                    type="number"
                                    min={10}
                                    value={editingQuotaValue}
                                    onChange={(e) => setEditingQuotaValue(e.target.value)}
                                    className="w-16 px-2 py-1 bg-slate-950 border border-cyan-400 rounded-lg text-xs text-white font-mono outline-none"
                                  />
                                  <button
                                    onClick={() => {
                                      const parsed = Number(editingQuotaValue);
                                      if (!isNaN(parsed) && parsed >= 10) {
                                        quotaManager.updateQuota(u.uid, parsed);
                                      }
                                      setEditingQuotaUid(null);
                                    }}
                                    className="px-2 py-1 bg-emerald-500 text-slate-950 rounded-lg text-xs font-bold cursor-pointer"
                                  >
                                    Save
                                  </button>
                                  <button
                                    onClick={() => setEditingQuotaUid(null)}
                                    className="px-2 py-1 bg-slate-800 text-slate-300 rounded-lg text-xs font-bold cursor-pointer"
                                  >
                                    ×
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => {
                                    setEditingQuotaUid(u.uid);
                                    setEditingQuotaValue(String(u.monthlyLimitRs || 100));
                                  }}
                                  className="px-2.5 py-1 bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 rounded-lg text-xs font-bold transition-all cursor-pointer"
                                >
                                  Quota
                                </button>
                              )}
                            </td>
                          </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Explicit Confirmation Dialog before modifying Google Sheets / Registry */}
              {pendingSheetMutation && (
                <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
                  <div className="w-full max-w-md bg-slate-900 border border-cyan-500/40 rounded-2xl p-6 shadow-2xl space-y-4">
                    <div className="flex items-start gap-3">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        pendingSheetMutation.type === 'delete'
                          ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                          : pendingSheetMutation.type === 'checkbox' && pendingSheetMutation.nextApproved
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                          : 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                      }`}>
                        <AlertTriangle className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-white">
                          {pendingSheetMutation.type === 'delete'
                            ? 'Confirm Delete from Google Sheet'
                            : pendingSheetMutation.type === 'checkbox'
                            ? `Confirm Approved = ${pendingSheetMutation.nextApproved ? 'TRUE' : 'FALSE'}`
                            : `Confirm ${pendingSheetMutation.type === 'suspend' ? 'Suspend' : 'Reject'} User`}
                        </h4>
                        <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                          {pendingSheetMutation.type === 'delete' ? (
                            <>Permanently delete <strong className="text-white font-mono">{pendingSheetMutation.user.email}</strong> from the user registry and Google Sheets?</>
                          ) : pendingSheetMutation.type === 'checkbox' ? (
                            <>Update <strong className="text-white font-mono">{pendingSheetMutation.user.email}</strong> in Google Sheets to <strong className={pendingSheetMutation.nextApproved ? 'text-emerald-300' : 'text-amber-300'}>Approved = {pendingSheetMutation.nextApproved ? 'TRUE' : 'FALSE'}</strong>?</>
                          ) : (
                            <>Mark <strong className="text-white font-mono">{pendingSheetMutation.user.email}</strong> as <strong>{pendingSheetMutation.type}</strong> (Google Sheet Approved = <strong className="text-amber-300">FALSE</strong>)?</>
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                      <button
                        type="button"
                        onClick={() => setPendingSheetMutation(null)}
                        className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleExecuteConfirmedSheetMutation}
                        className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                          pendingSheetMutation.type === 'delete'
                            ? 'bg-rose-600 hover:bg-rose-500 text-white'
                            : pendingSheetMutation.type === 'checkbox' && pendingSheetMutation.nextApproved
                            ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                            : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                        }`}
                      >
                        Confirm Update
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'telemetry' && (
            <div className="space-y-6">
              <div className="bg-slate-900/50 border border-cyan-500/20 rounded-3xl p-6">
                <CostDashboardModal isOpen={true} onClose={() => {}} getAI={() => ({} as any)} />
              </div>
            </div>
          )}

          {activeTab === 'harness' && (
            <div className="space-y-6">
              <div className="bg-slate-900/50 border border-amber-500/30 rounded-3xl p-6">
                <h3 className="text-base font-bold text-amber-300 flex items-center gap-2 mb-2">
                  <Shield className="w-5 h-5 text-amber-400" />
                  Read-Only Corpus & Database Policy Active
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Frontend dictionary editing, word addition, file ingestion, and database mutations are disabled. All Santali vocabulary, translation corpus rules, and linguistic updates are managed exclusively from the backend.
                </p>
              </div>
              <div className="bg-slate-900/50 border border-cyan-500/20 rounded-3xl p-6 mt-6">
                <BenchmarkModal isOpen={true} onClose={() => {}} />
              </div>
            </div>
          )}

          {activeTab === 'security' && (
            <div className="space-y-6 max-w-5xl">
              {/* Security Alert Toast */}
              {securityNotice && (
                <div className="p-4 bg-cyan-950/80 border border-cyan-500/40 rounded-2xl text-cyan-200 text-sm flex items-center justify-between shadow-xl">
                  <span>{securityNotice}</span>
                  <button onClick={() => setSecurityNotice(null)} className="text-cyan-400 hover:text-white text-xs font-bold px-2 py-1">Dismiss</button>
                </div>
              )}

              {/* Status Banner */}
              <div className={`p-6 rounded-3xl border transition-all ${
                securityState.isReadOnly 
                  ? 'bg-rose-950/40 border-rose-500/50 shadow-2xl shadow-rose-900/30' 
                  : 'bg-slate-900/50 border-cyan-500/30 shadow-xl'
              }`}>
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                  <div className="flex items-start gap-4">
                    <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 border ${
                      securityState.isReadOnly 
                        ? 'bg-rose-500/20 border-rose-500/50 text-rose-400 animate-pulse' 
                        : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                    }`}>
                      <Shield className="w-8 h-8" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-lg font-bold text-white">System Security Posture</h2>
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                          securityState.isReadOnly 
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40 animate-pulse' 
                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        }`}>
                          {securityState.isReadOnly ? 'FAIL-SAFE READ-ONLY LOCKDOWN ACTIVE' : 'ZERO-TRUST DEFENSE SECURED'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-1 max-w-xl">
                        {securityState.isReadOnly 
                          ? `Lockdown Active: ${securityState.reason || 'Security threat contained'}. All database mutations (Firestore & local storage writes) are strictly blocked to protect integrity.`
                          : 'Tamper-resistant HMAC signing, SSRF guards, XSS/injection interceptors, and strict RBAC are active. Read/write operations normal.'}
                      </p>
                      {securityState.timestamp && (
                        <p className="text-[10px] font-mono text-slate-400 mt-2">
                          Lockdown Initiated: {new Date(securityState.timestamp).toLocaleString()}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Fail-Safe Control Actions */}
                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    {securityState.isReadOnly ? (
                      <button
                        onClick={handleDisarmLockdown}
                        className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold rounded-xl shadow-lg shadow-emerald-500/20 transition-all flex items-center gap-2 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Disarm Lockdown (Restore Writes)</span>
                      </button>
                    ) : (
                      <button
                        onClick={handleTripLockdown}
                        className="px-5 py-2.5 bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold rounded-xl shadow-lg shadow-rose-500/20 transition-all flex items-center gap-2 cursor-pointer"
                      >
                        <AlertTriangle className="w-4 h-4" />
                        <span>Trip Fail-Safe Lockdown (Force Read-Only)</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Defense Pillars Metrics */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="bg-slate-900/50 border border-cyan-500/20 rounded-2xl p-4">
                  <div className="text-xs text-slate-400 font-medium">RBAC Gatekeeper</div>
                  <div className="text-sm font-bold text-white mt-1">Super Admin Enforced</div>
                  <div className="text-[10px] text-cyan-400/80 font-mono mt-2">pranav19.inteal5@gmail.com</div>
                </div>
                <div className="bg-slate-900/50 border border-cyan-500/20 rounded-2xl p-4">
                  <div className="text-xs text-slate-400 font-medium">Database Immutability</div>
                  <div className="text-sm font-bold text-emerald-400 mt-1">Tamper-Proof Logs</div>
                  <div className="text-[10px] text-slate-400 mt-2">Audit & translations non-updatable</div>
                </div>
                <div className="bg-slate-900/50 border border-cyan-500/20 rounded-2xl p-4">
                  <div className="text-xs text-slate-400 font-medium">Fail-Safe Sandboxing</div>
                  <div className="text-sm font-bold text-cyan-400 mt-1">Circuit Breaker Active</div>
                  <div className="text-[10px] text-slate-400 mt-2">Instant mutation freeze on breach</div>
                </div>
                <div className="bg-slate-900/50 border border-cyan-500/20 rounded-2xl p-4">
                  <div className="text-xs text-slate-400 font-medium">Threat Interceptions</div>
                  <div className="text-lg font-bold text-white mt-1">{incidents.length} Events</div>
                  <div className="text-[10px] text-emerald-400 font-mono mt-2">100% neutralized</div>
                </div>
              </div>

              {/* Security Incident Audit Log Table */}
              <div className="bg-slate-900/50 border border-cyan-500/20 rounded-2xl overflow-hidden shadow-xl">
                <div className="p-4 bg-slate-900/80 border-b border-cyan-500/20 flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-sm text-white flex items-center gap-2">
                      <Activity className="w-4 h-4 text-cyan-400" />
                      Live Security Incident Audit Log
                    </h3>
                    <p className="text-[11px] text-slate-400">Chronological telemetry of intercepted threats, injections, and sandbox trips.</p>
                  </div>
                  <button
                    onClick={handleClearIncidents}
                    className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-lg border border-slate-700 transition-all cursor-pointer"
                  >
                    Clear Logs
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-950 text-cyan-300 uppercase text-[10px] tracking-wider border-b border-cyan-500/20">
                      <tr>
                        <th className="p-3">Timestamp</th>
                        <th className="p-3">Severity</th>
                        <th className="p-3">Category</th>
                        <th className="p-3">Source</th>
                        <th className="p-3">Description</th>
                        <th className="p-3 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {incidents.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="p-8 text-center text-slate-500 text-xs">
                            No security incidents logged. All systems operating securely with zero breaches.
                          </td>
                        </tr>
                      ) : (
                        incidents.map((inc) => (
                          <tr key={inc.id} className="hover:bg-slate-800/40 transition-colors font-mono">
                            <td className="p-3 text-slate-400 text-[11px]">
                              {new Date(inc.timestamp).toLocaleTimeString()}
                            </td>
                            <td className="p-3">
                              <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${
                                inc.severity === 'CRITICAL' ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' :
                                inc.severity === 'HIGH' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' :
                                'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                              }`}>
                                {inc.severity}
                              </span>
                            </td>
                            <td className="p-3 text-slate-300 text-[11px] font-sans font-medium">{inc.category}</td>
                            <td className="p-3 text-cyan-400 text-[11px]">{inc.source}</td>
                            <td className="p-3 text-slate-300 text-[11px] font-sans">
                              {inc.description}
                              {inc.payloadSnippet && (
                                <span className="block text-[10px] text-rose-400/80 font-mono mt-0.5 truncate max-w-md">
                                  Payload: {inc.payloadSnippet}
                                </span>
                              )}
                            </td>
                            <td className="p-3 text-right">
                              <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-sans">
                                Contained
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="max-w-2xl space-y-6">
              <div className="bg-slate-900/50 border border-cyan-500/20 rounded-3xl p-6 space-y-6">
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <Zap className="w-5 h-5 text-cyan-400" />
                  Global Weekly Limit & Cost Enforcer
                </h3>
                <p className="text-xs text-slate-400">
                  Configure default weekly token limits per user and manage system-wide API cost controls.
                </p>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-cyan-300">Default Weekly Token Limit per User</label>
                  <div className="flex items-center gap-4">
                    <input
                      type="number"
                      value={globalWeeklyLimit}
                      onChange={(e) => handleUpdateGlobalWeeklyLimit(Number(e.target.value))}
                      className="w-full bg-slate-950 border border-cyan-500/30 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-cyan-400 text-white font-mono"
                    />
                    <span className="text-xs font-mono text-cyan-400 whitespace-nowrap">tokens / week</span>
                  </div>
                </div>

                <div className="flex items-center justify-between p-4 bg-slate-950 rounded-2xl border border-cyan-500/20">
                  <div>
                    <div className="font-bold text-sm text-white">Global AI Translation Kill-Switch</div>
                    <div className="text-xs text-cyan-200/60">Current status: {globalKillSwitch ? 'ACTIVE (Offline Mode Forced)' : 'NORMAL (Cloud AI Active)'}</div>
                  </div>
                  <button
                    onClick={() => handleToggleKillSwitch(!globalKillSwitch)}
                    className={`px-5 py-2.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                      globalKillSwitch ? 'bg-rose-500 text-white shadow-lg shadow-rose-500/30' : 'bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/30'
                    }`}
                  >
                    {globalKillSwitch ? 'DISABLE KILL-SWITCH' : 'ACTIVATE KILL-SWITCH'}
                  </button>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-cyan-300">Daily API Cost Threshold Limit ($ USD)</label>
                  <div className="flex items-center gap-4">
                    <input
                      type="number"
                      value={costThreshold}
                      onChange={(e) => handleUpdateThreshold(Number(e.target.value))}
                      className="w-full bg-slate-950 border border-cyan-500/30 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-cyan-400 text-white"
                    />
                    <span className="text-xs font-mono text-cyan-400 whitespace-nowrap">USD / day</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
