import React, { useState, useEffect } from 'react';
import { 
  X, ShieldCheck, UserCheck, Clock, Check, XCircle, Search, 
  Filter, AlertTriangle, RefreshCw, User, School, KeyRound, Building2,
  Trash2, Shield
} from 'lucide-react';
import { quotaManager, UserAccount, SUPER_ADMINS } from '../lib/quotaManager';

interface UserApprovalModalProps {
  isOpen: boolean;
  onClose: () => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'warning' | 'info') => void;
}

export const UserApprovalModal: React.FC<UserApprovalModalProps> = ({
  isOpen,
  onClose,
  showToast
}) => {
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'suspended'>('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setUsers(quotaManager.getUsers());
    setConfirmDeleteUid(null);
    quotaManager.syncAdminUsersFromServerAsync().catch(() => {});
    const unsub = quotaManager.subscribe(() => {
      setUsers(quotaManager.getUsers());
    });
    return () => unsub();
  }, [isOpen]);

  if (!isOpen) return null;

  const handleManualSync = async () => {
    try {
      setIsSyncing(true);
      await quotaManager.syncAdminUsersFromServerAsync({ interactiveGoogleSheet: true });
      setUsers(quotaManager.getUsers());
      showToast('उपयोगकर्ता सूची सर्वर और Google Sheet से सिंक की गई।', 'info');
    } catch (err: any) {
      showToast(err?.message || 'सिंक करने में त्रुटि हुई।', 'warning');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleApprove = async (u: UserAccount) => {
    try {
      setActionLoading(u.uid);
      quotaManager.updateStatus(u.uid, 'approved', u.role || 'user');
      showToast(`${u.fullName || u.email} को सफलतापूर्वक अनुमोदित (Approve) किया गया।`, 'success');
    } catch (err: any) {
      showToast(err.message || 'अनुमोदन में त्रुटि', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleSuspend = async (u: UserAccount) => {
    try {
      setActionLoading(u.uid);
      quotaManager.updateStatus(u.uid, 'suspended', u.role || 'user');
      showToast(`${u.fullName || u.email} को निलंबित (Suspend) किया गया।`, 'warning');
    } catch (err: any) {
      showToast(err.message || 'त्रुटि', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleConfirmDelete = (u: UserAccount) => {
    try {
      quotaManager.deleteUser(u.uid);
      setConfirmDeleteUid(null);
      showToast('उपयोगकर्ता को हटा दिया गया।', 'info');
    } catch (err: any) {
      showToast(err.message || 'त्रुटि', 'error');
    }
  };

  const filteredUsers = users.filter(u => {
    // Filter tab
    if (filter === 'pending' && u.status !== 'pending') return false;
    if (filter === 'approved' && u.status !== 'approved') return false;
    if (filter === 'suspended' && u.status !== 'suspended' && u.status !== 'rejected') return false;

    // Search query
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
      <div className="relative w-full max-w-4xl max-h-[90vh] bg-slate-900 border border-cyan-500/30 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-slate-100 font-sans">
        {/* Top Gradient Rim */}
        <div className="h-1.5 bg-gradient-to-r from-amber-500 via-emerald-500 to-cyan-500 shrink-0" />

        {/* Modal Header */}
        <div className="p-5 sm:p-6 border-b border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-white tracking-tight">उपयोगकर्ता अनुमोदन एवं नियंत्रण</h2>
                {pendingCount > 0 && (
                  <span className="px-2 py-0.5 bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-bold rounded-full animate-pulse">
                    {pendingCount} लंबित
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                सुपर एडमिन गेटवे: अधिकृत उपयोगकर्ताओं को पोर्टल तक पहुँच प्रदान करें।
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleManualSync}
              disabled={isSyncing}
              title="सर्वर से ताज़ा सूची लाएँ"
              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-cyan-300 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer border border-slate-700"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">सिंक करें</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition-all cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Filters and Search Bar */}
        <div className="p-4 bg-slate-950/60 border-b border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          {/* Tabs */}
          <div className="flex items-center gap-1.5 p-1 bg-slate-900 rounded-xl border border-slate-800 text-xs w-full sm:w-auto">
            <button
              onClick={() => setFilter('pending')}
              className={`py-1.5 px-3 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                filter === 'pending'
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>प्रतीक्षारत ({pendingCount})</span>
            </button>
            <button
              onClick={() => setFilter('approved')}
              className={`py-1.5 px-3 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                filter === 'approved'
                  ? 'bg-emerald-500 text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>स्वीकृत ({approvedCount})</span>
            </button>
            <button
              onClick={() => setFilter('suspended')}
              className={`py-1.5 px-3 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                filter === 'suspended'
                  ? 'bg-rose-500 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>निलंबित ({suspendedCount})</span>
            </button>
            <button
              onClick={() => setFilter('all')}
              className={`py-1.5 px-3 rounded-lg font-bold transition-all cursor-pointer ${
                filter === 'all'
                  ? 'bg-cyan-500 text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              सभी ({users.length})
            </button>
          </div>

          {/* Search Box */}
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="नाम, ईमेल, EVV या UDISE खोजें..."
              className="w-full pl-9 pr-4 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:border-cyan-500 outline-none"
            />
          </div>
        </div>

        {/* User List Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[300px]">
          {filteredUsers.length === 0 ? (
            <div className="h-48 flex flex-col items-center justify-center text-slate-500 text-xs">
              <User className="w-10 h-10 stroke-[1.5] mb-2 text-slate-600" />
              <p>कोई उपयोगकर्ता नहीं मिला।</p>
            </div>
          ) : (
            filteredUsers.map((u, idx) => {
              const isSuper = SUPER_ADMINS.includes(u.email?.toLowerCase());
              const isPending = u.status === 'pending';
              const isApproved = u.status === 'approved';
              const isSuspended = u.status === 'suspended' || u.status === 'rejected';

              return (
                <div
                  key={`${u.uid}-${idx}`}
                  className={`p-4 rounded-2xl border transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
                    isPending
                      ? 'bg-amber-950/20 border-amber-500/30 hover:border-amber-500/60'
                      : isApproved
                      ? 'bg-slate-950/50 border-slate-800 hover:border-slate-700'
                      : 'bg-rose-950/20 border-rose-500/30'
                  }`}
                >
                  {/* Left: User Details */}
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className={`w-11 h-11 rounded-2xl flex items-center justify-center font-bold text-sm shrink-0 ${
                      isSuper
                        ? 'bg-cyan-500/20 border border-cyan-500/40 text-cyan-300'
                        : isPending
                        ? 'bg-amber-500/20 border border-amber-500/40 text-amber-300'
                        : isApproved
                        ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300'
                        : 'bg-rose-500/20 border border-rose-500/40 text-rose-300'
                    }`}>
                      {u.fullName ? u.fullName.slice(0, 2).toUpperCase() : 'US'}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-white truncate">{u.fullName || 'User'}</span>
                        {isSuper && (
                          <span className="px-2 py-0.5 bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 text-[10px] font-bold rounded-full">
                            SUPER ADMIN
                          </span>
                        )}
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          isPending
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : isApproved
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                        }`}>
                          {isPending ? '⏳ प्रतीक्षारत (Pending)' : isApproved ? '✓ स्वीकृत (Approved)' : '🚫 निलंबित (Suspended)'}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 text-xs text-slate-400 mt-1 flex-wrap">
                        <span>{u.email || 'ईमेल अनुपलब्ध'}</span>
                        {u.evvId && <span>• EVV: <strong>{u.evvId}</strong></span>}
                        {u.udiseCode && <span>• UDISE: <strong>{u.udiseCode}</strong></span>}
                        {u.schoolName && <span>• {u.schoolName}</span>}
                      </div>

                      <div className="text-[11px] text-slate-500 mt-1">
                        पंजीकरण: {new Date(u.createdAt).toLocaleDateString('hi-IN')} {new Date(u.createdAt).toLocaleTimeString('hi-IN', { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                  </div>

                  {/* Right: Actions */}
                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    {!isSuper && (
                      <>
                        {isPending && (
                          <button
                            onClick={() => handleApprove(u)}
                            disabled={actionLoading === u.uid}
                            className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 text-xs font-bold rounded-xl transition-all shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            {actionLoading === u.uid ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                            <span>अनुमोदन दें (Approve)</span>
                          </button>
                        )}

                        {isApproved && (
                          <button
                            onClick={() => handleSuspend(u)}
                            disabled={actionLoading === u.uid}
                            className="px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-xs font-semibold rounded-xl transition-all cursor-pointer"
                          >
                            निलंबित करें
                          </button>
                        )}

                        {isSuspended && (
                          <button
                            onClick={() => handleApprove(u)}
                            disabled={actionLoading === u.uid}
                            className="px-3 py-1.5 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs font-semibold rounded-xl transition-all cursor-pointer"
                          >
                            पुनः स्वीकृत करें
                          </button>
                        )}

                        {confirmDeleteUid === u.uid ? (
                          <div className="flex items-center gap-1 bg-rose-950/60 border border-rose-500/40 rounded-xl px-2 py-1">
                            <button
                              onClick={() => handleConfirmDelete(u)}
                              className="px-2 py-0.5 bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold rounded-lg cursor-pointer"
                            >
                              हटाएँ
                            </button>
                            <button
                              onClick={() => setConfirmDeleteUid(null)}
                              className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] rounded-lg cursor-pointer"
                            >
                              रद्द
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setConfirmDeleteUid(u.uid)}
                            title="हटाएँ"
                            className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-xl transition-all cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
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
          <span>कुल उपयोगकर्ता: <strong>{users.length}</strong></span>
          <div className="flex items-center gap-2">
            <a
              href="/admin-secure-gateway"
              className="text-cyan-400 hover:underline font-semibold"
            >
              पूर्ण एडमिन डैशबोर्ड खोलें &rarr;
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
