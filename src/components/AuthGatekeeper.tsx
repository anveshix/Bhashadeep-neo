import React, { useState, useEffect, useRef } from 'react';
import {
  Shield, Lock, Clock, AlertTriangle, LogOut,
  RefreshCw, User, School, KeyRound, UserPlus,
  ArrowRight, Mail, Eye, EyeOff, RotateCcw, X, CheckCircle2
} from 'lucide-react';
import { User as FirebaseUser } from 'firebase/auth';
import { loginWithGoogle, logoutUser } from '../firebase';
import { quotaManager, UserAccount, SUPER_ADMINS, AuthDiagnosticResult } from '../lib/quotaManager';

interface AuthGatekeeperProps {
  user: FirebaseUser | null;
  userAccount: UserAccount | null;
  initialAuthMode?: 'google' | 'evv_login' | 'register';
  onBackToHome?: () => void;
  onNavigate?: (path: '/' | '/privacy-policy' | '/terms-of-service' | '/login') => void;
  onRefreshStatus: () => void;
  onEvvLoginSuccess?: (account: UserAccount) => void;
  onEvvLogout?: () => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'warning' | 'info') => void;
}

export const AuthGatekeeper: React.FC<AuthGatekeeperProps> = ({
  user,
  userAccount,
  initialAuthMode = 'google',
  onBackToHome,
  onNavigate,
  onRefreshStatus,
  onEvvLoginSuccess,
  onEvvLogout,
  showToast
}) => {
  const [authMode, setAuthMode] = useState<'google' | 'evv_login' | 'register'>(initialAuthMode);
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [wrongField, setWrongField] = useState<'evvId' | 'mpin' | 'udiseCode' | 'email' | 'account' | null>(null);

  // Pinpoint Error Diagnostic Popup & Reset MPIN Modal States
  const [diagnosticPopup, setDiagnosticPopup] = useState<AuthDiagnosticResult | null>(null);
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetVerifyMethod, setResetVerifyMethod] = useState<'udise' | 'gmail'>('udise');
  const [resetEvvId, setResetEvvId] = useState('');
  const [resetUdise, setResetUdise] = useState('');
  const [resetNewMpin, setResetNewMpin] = useState('');
  const [resetConfirmMpin, setResetConfirmMpin] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccessMsg, setResetSuccessMsg] = useState<string | null>(null);
  const [lockoutSeconds, setLockoutSeconds] = useState<number>(0);

  // Form Fields for EVV/UDISE Login & Registration
  const [evvId, setEvvId] = useState('');
  const [udiseCode, setUdiseCode] = useState('');
  const [mpin, setMpin] = useState('');
  const [confirmMpin, setConfirmMpin] = useState('');
  const [fullName, setFullName] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [showMpin, setShowMpin] = useState(false);

  const evvInputRef = useRef<HTMLInputElement>(null);
  const mpinInputRef = useRef<HTMLInputElement>(null);
  const udiseInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const t = setInterval(() => {
      setLockoutSeconds(prev => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [lockoutSeconds]);

  const switchTab = (mode: 'google' | 'evv_login' | 'register') => {
    setAuthMode(mode);
    setErrorMessage(null);
    setWrongField(null);
    setDiagnosticPopup(null);
  };

  // Handle Google / Gmail Login (usable both from main tab and inside error popup)
  const handleGoogleLogin = async () => {
    try {
      setIsLoading(true);
      setErrorMessage(null);
      setWrongField(null);
      setDiagnosticPopup(null);

      const res = await loginWithGoogle();
      const account = await quotaManager.ensureGoogleUserAccount(res.user);

      const cleanEmail = (res.user.email || '').toLowerCase().trim();
      if (SUPER_ADMINS.includes(cleanEmail)) {
        showToast(`सुपर एडमिन के रूप में स्वागत है: ${cleanEmail}`, 'success');
      } else if (account.status === 'approved') {
        showToast(`Gmail से लॉगिन सफल! स्वागत है ${account.fullName || res.user.displayName}!`, 'success');
      } else {
        showToast('Gmail से लॉगिन सफल। खाता एडमिन अनुमोदन के लिए दर्ज है।', 'info');
      }
      onRefreshStatus();
    } catch (err: any) {
      const msg = err?.message || 'गूगल/Gmail से लॉगिन करने में असमर्थ। कृपया पॉप-अप अनुमति जांचें।';
      setErrorMessage(msg);
      showToast('Gmail लॉगिन असफल रहा।', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  // Handle EVV Login with Pinpoint Diagnostic Popup
  const handleEvvLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setWrongField(null);
    setDiagnosticPopup(null);

    const cleanEvv = evvId.trim();
    const cleanUdise = udiseCode.trim();
    const cleanMpin = mpin.trim();

    try {
      setIsLoading(true);
      const result = await quotaManager.authenticateDetailedAsync(cleanEvv, cleanMpin, cleanUdise || undefined);

      if (!result.ok) {
        setErrorMessage(result.message);
        setWrongField(result.field || null);
        if (result.lockoutRemainingSec) {
          setLockoutSeconds(result.lockoutRemainingSec);
        }

        // If credentials matched and account is simply pending/suspended/rejected, link session so Case 1/Case 2 status screen opens
        if (result.code === 'PENDING_APPROVAL' && result.user && onEvvLoginSuccess) {
          onEvvLoginSuccess(result.user);
          showToast('खाता अनुमोदन प्रतीक्षारत है (Pending Approval)।', 'warning');
          return;
        }

        if ((result.code === 'ACCOUNT_SUSPENDED' || result.code === 'ACCOUNT_REJECTED') && result.user && onEvvLoginSuccess) {
          onEvvLoginSuccess(result.user);
          return;
        }

        // Open pinpoint wrong-credential popup with Reset MPIN + Gmail fallback
        setDiagnosticPopup(result);
        return;
      }

      if (result.user) {
        onEvvLoginSuccess?.(result.user);
        showToast(`लॉगिन सफल: ${result.user.fullName}`, 'success');
        onRefreshStatus();
      }
    } catch (err: any) {
      const msg = err?.message || 'लॉगिन में त्रुटि हुई।';
      setErrorMessage(msg);
      setDiagnosticPopup({
        ok: false,
        code: 'WRONG_MPIN',
        field: 'mpin',
        message: msg
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Open Reset MPIN flow pre-filled with user's EVV ID
  const openResetMpinFlow = () => {
    setResetEvvId(evvId.trim());
    setResetUdise(udiseCode.trim());
    setResetNewMpin('');
    setResetConfirmMpin('');
    setResetError(null);
    setResetSuccessMsg(null);
    setDiagnosticPopup(null);
    setShowResetModal(true);
  };

  const handleResetMpinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);
    setResetSuccessMsg(null);

    if (!/^\d{4}$/.test(resetNewMpin.trim())) {
      setResetError('नया MPIN ठीक 4 अंकों का होना चाहिए।');
      return;
    }
    if (resetNewMpin.trim() !== resetConfirmMpin.trim()) {
      setResetError('नया MPIN और पुष्टि MPIN मेल नहीं खा रहे हैं।');
      return;
    }

    try {
      setIsLoading(true);
      let useGoogleToken = false;
      if (resetVerifyMethod === 'gmail') {
        await loginWithGoogle();
        useGoogleToken = true;
      }

      const res = await quotaManager.resetMpinAsync({
        evvId: resetEvvId.trim(),
        udiseCode: resetUdise.trim(),
        newMpin: resetNewMpin.trim(),
        useGoogleToken
      });

      if (!res.ok) {
        setResetError(res.message);
        return;
      }

      setResetSuccessMsg(res.message);
      setLockoutSeconds(0);
      setWrongField(null);
      setErrorMessage(null);
      if (res.user?.evvId) setEvvId(res.user.evvId);
      setMpin(resetNewMpin.trim());
      showToast('MPIN सफलतापूर्वक रीसेट हो गया! अब नए MPIN से लॉगिन करें।', 'success');

      setTimeout(() => {
        setShowResetModal(false);
        setAuthMode('evv_login');
      }, 1400);
    } catch (err: any) {
      setResetError(err?.message || 'MPIN रीसेट करने में त्रुटि हुई।');
    } finally {
      setIsLoading(false);
    }
  };

  const handleFocusWrongField = () => {
    const field = diagnosticPopup?.field;
    setDiagnosticPopup(null);
    setTimeout(() => {
      if (field === 'evvId') evvInputRef.current?.focus();
      else if (field === 'udiseCode') udiseInputRef.current?.focus();
      else mpinInputRef.current?.focus();
    }, 60);
  };

  // Handle New User Registration Request
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setWrongField(null);

    if (!/^\d{6}$/.test(evvId.trim())) {
      setWrongField('evvId');
      setErrorMessage('कृपया 6-अंकों का शिक्षक/कर्मचारी पहचान कोड (EVV ID) दर्ज करें।');
      return;
    }
    if (!/^\d{11}$/.test(udiseCode.trim())) {
      setWrongField('udiseCode');
      setErrorMessage('कृपया 11-अंकों का विद्यालय UDISE कोड दर्ज करें।');
      return;
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setWrongField('email');
      setErrorMessage('कृपया मान्य ईमेल / Gmail पता दर्ज करें (या खाली छोड़ दें)।');
      return;
    }
    if (!/^\d{4}$/.test(mpin.trim())) {
      setWrongField('mpin');
      setErrorMessage('कृपया 4-अंकों का सुरक्षा MPIN दर्ज करें।');
      return;
    }
    if (mpin.trim() !== confirmMpin.trim()) {
      setWrongField('mpin');
      setErrorMessage('दोनों MPIN मेल नहीं खाते।');
      return;
    }
    if (!fullName.trim()) {
      setErrorMessage('कृपया अपना पूरा नाम दर्ज करें।');
      return;
    }

    try {
      setIsLoading(true);
      const { user: newAcc } = await quotaManager.registerUserAsync({
        evvId: evvId.trim(),
        udiseCode: udiseCode.trim(),
        mpin: mpin.trim(),
        fullName: fullName.trim(),
        schoolName: schoolName.trim(),
        email: email.trim(),
        mobile: mobile.trim()
      });

      onEvvLoginSuccess?.(newAcc);
      showToast('पंजीकरण अनुरोध सबमिट किया गया! एडमिन अनुमोदन प्रतीक्षारत।', 'success');
      onRefreshStatus();
    } catch (err: any) {
      setErrorMessage(err?.message || 'पंजीकरण अनुरोध असफल रहा।');
    } finally {
      setIsLoading(false);
    }
  };

  // Manual Refresh of Approval Status (works for both Google and EVV sessions)
  const handleCheckStatus = async () => {
    try {
      setIsRefreshing(true);
      const targetUid = user?.uid || userAccount?.uid;
      if (targetUid) {
        if (targetUid.startsWith('user-evv-')) {
          const refreshed = await quotaManager.refreshEvvSessionAsync(targetUid);
          if (refreshed.exists && refreshed.user && refreshed.user.status === 'approved') {
            onEvvLoginSuccess?.(refreshed.user);
            showToast('बधाई हो! आपका खाता सुपर एडमिन द्वारा स्वीकृत हो गया है।', 'success');
          } else {
            showToast('स्थिति की जाँच की गई: अभी अनुमोदन प्रतीक्षारत है।', 'info');
          }
        } else {
          await quotaManager.fetchUserDirectlyFromFirestore(targetUid);
          showToast('स्थिति की जाँच की गई।', 'info');
        }
      }
      onRefreshStatus();
    } finally {
      setTimeout(() => setIsRefreshing(false), 400);
    }
  };

  // Handle Logout cleanly for both Google & EVV sessions
  const handleLogout = async () => {
    try {
      onEvvLogout?.();
      await logoutUser().catch(() => {});
      showToast('सफलतापूर्वक लॉगआउट हुए।', 'info');
      onRefreshStatus();
    } catch (err) {
      console.error('Logout error:', err);
    }
  };

  const getFieldLabel = (field?: AuthDiagnosticResult['field']) => {
    switch (field) {
      case 'evvId':
        return '6-अंक EVV शिक्षक ID / लॉगिन';
      case 'mpin':
        return '4-अंक सुरक्षा MPIN (पासवर्ड पिन)';
      case 'udiseCode':
        return '11-अंक विद्यालय UDISE कोड';
      case 'email':
        return 'Gmail / ईमेल पता';
      default:
        return 'खाता स्थिति (Account Status)';
    }
  };

  // =========================================================================
  // CASE 1: USER LOGGED IN (Google or EVV), BUT PENDING APPROVAL
  // =========================================================================
  if ((user || userAccount) && userAccount?.status === 'pending') {
    const displayName = userAccount.fullName || user?.displayName || 'प्रयोक्ता';
    const displayId = user?.email || (userAccount.email && !userAccount.email.endsWith('@bhashadeep.gov.in') ? userAccount.email : `EVV: ${userAccount.evvId}`);
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 sm:p-6 text-slate-100 font-sans relative overflow-hidden">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-1/4 left-1/3 w-80 h-80 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-xl w-full bg-slate-900/90 border border-amber-500/30 rounded-3xl p-6 sm:p-10 shadow-2xl backdrop-blur-xl relative overflow-hidden z-10">
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-400" />

          <div className="text-center mb-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-amber-500/10 border border-amber-500/30 rounded-full text-amber-300 text-xs font-semibold mb-3">
              <Shield className="w-3.5 h-3.5" />
              <span>झारखण्ड सरकार | दुमका जिला प्रशासन (DEEP पहल)</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white mb-1">
              भाषा दीप | खाता अनुमोदन प्रतीक्षारत
            </h1>
            <p className="text-xs sm:text-sm text-slate-400">
              Account Pending Super Admin Approval
            </p>
          </div>

          <div className="p-5 bg-slate-950/70 border border-amber-500/20 rounded-2xl mb-6">
            <div className="flex items-center gap-4 mb-4">
              <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0 shadow-inner">
                {user?.photoURL ? (
                  <img src={user.photoURL} alt="Profile" className="w-14 h-14 rounded-2xl object-cover" />
                ) : (
                  <User className="w-7 h-7" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-base text-white truncate">{displayName}</h3>
                  <span className="px-2.5 py-0.5 bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[11px] font-bold rounded-full flex items-center gap-1 shrink-0">
                    <Clock className="w-3 h-3 animate-pulse" />
                    अनुमोदन प्रतीक्षारत
                  </span>
                </div>
                <p className="text-xs text-slate-400 truncate mt-0.5">{displayId}</p>
                {userAccount.udiseCode && (
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    UDISE: {userAccount.udiseCode} {userAccount.schoolName ? `• ${userAccount.schoolName}` : ''}
                  </p>
                )}
              </div>
            </div>

            <div className="text-xs text-slate-300 leading-relaxed bg-amber-950/20 border-l-4 border-amber-500 p-3 rounded-r-xl">
              <p className="font-semibold text-amber-300 mb-1">सुरक्षा एवं प्रशासनिक सूचना:</p>
              <p>
                आपका खाता प्रमाणित हो चुका है। प्रशासनिक नीति के अनुसार, भाषा दीप की अनुवाद एवं शिक्षण सुविधाओं तक पूर्ण पहुँच के लिए <strong>सुपर एडमिन (pranav19.inteal5@gmail.com)</strong> का अनुमोदन अनिवार्य है।
              </p>
              <p className="mt-2 text-slate-400">
                स्वीकृति मिलने के बाद ऊपर "अनुमोदन स्थिति पुनः जाँचें" दबाएँ या दोबारा अपने EVV ID व MPIN से लॉगिन करें।
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              onClick={handleCheckStatus}
              disabled={isRefreshing}
              className="flex-1 py-3 px-4 bg-amber-500 hover:bg-amber-400 active:scale-95 text-slate-950 font-bold rounded-xl transition-all shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 cursor-pointer text-sm disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? 'स्थिति जाँची जा रही है...' : 'अनुमोदन स्थिति पुनः जाँचें'}</span>
            </button>
            <button
              onClick={handleLogout}
              className="py-3 px-5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white font-semibold rounded-xl transition-all border border-slate-700/60 flex items-center justify-center gap-2 cursor-pointer text-sm"
            >
              <LogOut className="w-4 h-4" />
              <span>लॉगआउट</span>
            </button>
          </div>

          <div className="mt-6 pt-5 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500">
            <span className="flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-amber-400/80" />
              <span>संपर्क: pranav19.inteal5@gmail.com</span>
            </span>
            <span className="text-slate-600">ID: {(user?.uid || userAccount.uid).slice(0, 12)}...</span>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // CASE 2: USER ACCOUNT SUSPENDED OR REJECTED
  // =========================================================================
  if ((user || userAccount) && (userAccount?.status === 'suspended' || userAccount?.status === 'rejected')) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 sm:p-6 text-slate-100 font-sans">
        <div className="max-w-md w-full bg-slate-900 border border-rose-500/30 rounded-3xl p-8 shadow-2xl backdrop-blur-xl relative overflow-hidden text-center">
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-rose-500" />
          <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400 mx-auto mb-4">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-bold text-white mb-2">पहुँच अस्वीकृत या निलंबित</h2>
          <p className="text-xs text-rose-300 mb-6 leading-relaxed">
            आपका खाता वर्तमान में सक्रिय नहीं है। यह व्यवस्थापक द्वारा निलंबित या अस्वीकृत कर दिया गया है।
          </p>
          <div className="p-4 bg-slate-950/80 rounded-2xl border border-slate-800 text-xs text-slate-400 mb-6 text-left">
            <p><strong>खाता:</strong> {user?.email || userAccount.email || userAccount.fullName}</p>
            <p className="mt-1"><strong>स्थिति:</strong> <span className="text-rose-400 uppercase font-bold">{userAccount.status}</span></p>
            <p className="mt-1">पुनः सक्रियण हेतु व्यवस्थापक से संपर्क करें: <em>pranav19.inteal5@gmail.com</em></p>
          </div>
          <button
            onClick={handleLogout}
            className="w-full py-3 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer text-sm"
          >
            <LogOut className="w-4 h-4" />
            <span>लॉगआउट करें</span>
          </button>
        </div>
      </div>
    );
  }

  // =========================================================================
  // CASE 3: UNAUTHENTICATED VISITOR — LOGIN GATEKEEPER + DIAGNOSTIC POPUP + RESET MPIN
  // =========================================================================
  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 sm:p-6 text-slate-100 font-sans relative overflow-hidden">
      <div className="absolute top-1/6 left-1/4 w-96 h-96 bg-emerald-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/6 right-1/4 w-96 h-96 bg-cyan-600/10 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-md w-full bg-slate-900/90 border border-emerald-500/30 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-xl relative z-10">
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-500" />

        {/* Sovereign Header */}
        <div className="text-center mb-6">
          {onBackToHome && (
            <div className="flex justify-start mb-3">
              <button
                type="button"
                onClick={onBackToHome}
                className="text-xs text-emerald-300 hover:text-emerald-200 font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <span>&larr; Back to BHASHA DEEP-Neo Home</span>
              </button>
            </div>
          )}
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-emerald-500/10 border border-emerald-500/30 rounded-full text-emerald-300 text-xs font-semibold mb-3">
            <Shield className="w-3.5 h-3.5" />
            <span>झारखण्ड सरकार | दुमका जिला प्रशासन</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white mb-1">
            BHASHA DEEP-Neo
          </h1>
          <p className="text-xs text-slate-400">
            भाषा दीप • संथाली-हिन्दी भाषा सेतु एवं बहुभाषी शिक्षण पोर्टल
          </p>
          <div className="mt-3 px-3 py-1.5 bg-slate-950/80 border border-slate-800 rounded-xl text-[11px] text-amber-300/90 flex items-center justify-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>सुरक्षित पोर्टल: केवल अनुमोदित उपयोगकर्ताओं हेतु सुलभ</span>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-950/80 rounded-2xl border border-slate-800 mb-6 text-xs">
          <button
            type="button"
            onClick={() => switchTab('google')}
            className={`py-2 px-2 rounded-xl font-bold transition-all cursor-pointer ${
              authMode === 'google'
                ? 'bg-emerald-500 text-slate-950 shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Gmail / Google
          </button>
          <button
            type="button"
            onClick={() => switchTab('evv_login')}
            className={`py-2 px-2 rounded-xl font-bold transition-all cursor-pointer ${
              authMode === 'evv_login'
                ? 'bg-emerald-500 text-slate-950 shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            EVV लॉगिन
          </button>
          <button
            type="button"
            onClick={() => switchTab('register')}
            className={`py-2 px-2 rounded-xl font-bold transition-all cursor-pointer ${
              authMode === 'register'
                ? 'bg-emerald-500 text-slate-950 shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            नया अनुरोध
          </button>
        </div>

        {/* Inline Error Alert */}
        {errorMessage && (
          <div className="mb-4 p-3 bg-rose-500/10 border border-rose-500/40 rounded-xl text-rose-300 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
            <div className="flex-1">
              <span>{errorMessage}</span>
              {authMode === 'evv_login' && (
                <button
                  type="button"
                  onClick={() => setDiagnosticPopup({
                    ok: false,
                    code: wrongField === 'evvId' ? 'USER_NOT_FOUND' : 'WRONG_MPIN',
                    field: wrongField || 'mpin',
                    message: errorMessage
                  })}
                  className="block mt-1.5 text-[11px] font-bold text-amber-300 hover:underline cursor-pointer"
                >
                  विस्तृत समाधान / MPIN रीसेट / Gmail लॉगिन खोलें &rarr;
                </button>
              )}
            </div>
          </div>
        )}

        {/* TAB 1: GOOGLE / GMAIL ONE-CLICK AUTH */}
        {authMode === 'google' && (
          <div className="space-y-4">
            <div className="p-4 bg-slate-950/60 border border-slate-800 rounded-2xl text-xs text-slate-300 leading-relaxed">
              <p className="font-semibold text-white mb-1">त्वरित एवं सुरक्षित Gmail प्रमाणीकरण:</p>
              <p>
                अपने आधिकारिक या व्यक्तिगत Gmail / Google खाते से प्रवेश करें। यदि आपका EVV खाता इसी Gmail से जुड़ा है, तो वह स्वचालित रूप से लिंक हो जाएगा।
              </p>
            </div>

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={isLoading}
              className="w-full py-3.5 px-4 bg-white hover:bg-slate-100 text-slate-900 font-bold rounded-2xl transition-all shadow-lg flex items-center justify-center gap-3 cursor-pointer text-sm disabled:opacity-50"
            >
              {isLoading ? (
                <RefreshCw className="w-5 h-5 animate-spin text-slate-900" />
              ) : (
                <svg className="w-5 h-5" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
              )}
              <span>{isLoading ? 'सत्यापन जारी है...' : 'Gmail / Google से साइन इन करें'}</span>
            </button>
          </div>
        )}

        {/* TAB 2: EVV / UDISE LOGIN */}
        {authMode === 'evv_login' && (
          <form onSubmit={handleEvvLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-emerald-400" />
                <span>6-अंक EVV कोड (या पंजीकृत ईमेल) *</span>
              </label>
              <input
                ref={evvInputRef}
                type="text"
                maxLength={120}
                value={evvId}
                onChange={e => {
                  const val = e.target.value;
                  setEvvId(val.includes('@') ? val : val.replace(/[^\d@.a-zA-Z_-]/g, ''));
                  if (wrongField === 'evvId') setWrongField(null);
                }}
                placeholder="उदा. 102456"
                className={`w-full px-4 py-2.5 bg-slate-950/80 border rounded-xl text-white text-sm outline-none tracking-wider font-mono transition-all ${
                  wrongField === 'evvId'
                    ? 'border-rose-500 ring-2 ring-rose-500/40'
                    : 'border-slate-700 focus:border-emerald-500'
                }`}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                <School className="w-3.5 h-3.5 text-emerald-400" />
                <span>11-अंक UDISE कोड (सत्यापन हेतु ऐच्छिक)</span>
              </label>
              <input
                ref={udiseInputRef}
                type="text"
                maxLength={11}
                value={udiseCode}
                onChange={e => {
                  setUdiseCode(e.target.value.replace(/\D/g, ''));
                  if (wrongField === 'udiseCode') setWrongField(null);
                }}
                placeholder="उदा. 20010100101"
                className={`w-full px-4 py-2.5 bg-slate-950/80 border rounded-xl text-white text-sm outline-none font-mono transition-all ${
                  wrongField === 'udiseCode'
                    ? 'border-rose-500 ring-2 ring-rose-500/40'
                    : 'border-slate-700 focus:border-emerald-500'
                }`}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-emerald-400" />
                  <span>4-अंक MPIN (सुरक्षा पिन) *</span>
                </label>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowMpin(!showMpin)}
                    className="text-slate-400 hover:text-emerald-300 cursor-pointer flex items-center gap-1 text-[11px]"
                    aria-label="Toggle MPIN visibility"
                  >
                    {showMpin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{showMpin ? 'छुपाएं' : 'देखें'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={openResetMpinFlow}
                    className="text-[11px] text-amber-300 hover:text-amber-200 hover:underline font-semibold cursor-pointer"
                  >
                    MPIN भूल गए / रीसेट?
                  </button>
                </div>
              </div>
              <input
                ref={mpinInputRef}
                type={showMpin ? 'text' : 'password'}
                maxLength={4}
                value={mpin}
                onChange={e => {
                  setMpin(e.target.value.replace(/\D/g, ''));
                  if (wrongField === 'mpin') setWrongField(null);
                }}
                placeholder="••••"
                className={`w-full px-4 py-2.5 bg-slate-950/80 border rounded-xl text-white outline-none tracking-widest font-mono text-center text-lg transition-all ${
                  wrongField === 'mpin'
                    ? 'border-rose-500 ring-2 ring-rose-500/40'
                    : 'border-slate-700 focus:border-emerald-500'
                }`}
                required
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-2xl transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer text-sm disabled:opacity-50"
            >
              {isLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
              <span>{isLoading ? 'लॉगिन हो रहा है...' : 'EVV खाते से प्रवेश करें'}</span>
            </button>

            {/* Quick Gmail fallback separator */}
            <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-400">या Gmail से प्रवेश करें:</span>
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={isLoading}
                className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-900 rounded-xl text-[11px] font-bold flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Mail className="w-3.5 h-3.5 text-rose-500" />
                <span>Gmail से लॉगिन</span>
              </button>
            </div>
          </form>
        )}

        {/* TAB 3: NEW REGISTRATION REQUEST */}
        {authMode === 'register' && (
          <form onSubmit={handleRegister} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  6-अंक EVV ID *
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={evvId}
                  onChange={e => setEvvId(e.target.value.replace(/\D/g, ''))}
                  placeholder="100001"
                  className="w-full px-3 py-2 bg-slate-950/80 border border-slate-700 rounded-xl text-white text-xs focus:border-emerald-500 outline-none font-mono"
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  11-अंक UDISE *
                </label>
                <input
                  type="text"
                  maxLength={11}
                  value={udiseCode}
                  onChange={e => setUdiseCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="20010100101"
                  className="w-full px-3 py-2 bg-slate-950/80 border border-slate-700 rounded-xl text-white text-xs focus:border-emerald-500 outline-none font-mono"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                पूरा नाम (Full Name) *
              </label>
              <input
                type="text"
                value={fullName}
                onChange={e => setFullName(e.target.value)}
                placeholder="उदा. सुनील मुर्मू"
                className="w-full px-3 py-2 bg-slate-950/80 border border-slate-700 rounded-xl text-white text-xs focus:border-emerald-500 outline-none"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Gmail / ईमेल (रीसेट व Gmail लॉगिन हेतु)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="teacher@gmail.com"
                  className="w-full px-3 py-2 bg-slate-950/80 border border-slate-700 rounded-xl text-white text-xs focus:border-emerald-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  मोबाइल नंबर (ऐच्छिक)
                </label>
                <input
                  type="tel"
                  maxLength={10}
                  value={mobile}
                  onChange={e => setMobile(e.target.value.replace(/\D/g, ''))}
                  placeholder="98XXXXXXXX"
                  className="w-full px-3 py-2 bg-slate-950/80 border border-slate-700 rounded-xl text-white text-xs focus:border-emerald-500 outline-none font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                विद्यालय का नाम (School Name)
              </label>
              <input
                type="text"
                value={schoolName}
                onChange={e => setSchoolName(e.target.value)}
                placeholder="उदा. उत्क्रमित उच्च विद्यालय, दुमका"
                className="w-full px-3 py-2 bg-slate-950/80 border border-slate-700 rounded-xl text-white text-xs focus:border-emerald-500 outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-300">
                    4-अंक MPIN सेट करें *
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowMpin(!showMpin)}
                    className="text-slate-400 hover:text-emerald-300 cursor-pointer"
                  >
                    {showMpin ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  </button>
                </div>
                <input
                  type={showMpin ? 'text' : 'password'}
                  maxLength={4}
                  value={mpin}
                  onChange={e => setMpin(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••"
                  className="w-full px-3 py-2 bg-slate-950/80 border border-slate-700 rounded-xl text-white text-xs focus:border-emerald-500 outline-none tracking-widest font-mono text-center"
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  MPIN पुनः दर्ज करें *
                </label>
                <input
                  type={showMpin ? 'text' : 'password'}
                  maxLength={4}
                  value={confirmMpin}
                  onChange={e => setConfirmMpin(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••"
                  className="w-full px-3 py-2 bg-slate-950/80 border border-slate-700 rounded-xl text-white text-xs focus:border-emerald-500 outline-none tracking-widest font-mono text-center"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-2xl transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer text-xs disabled:opacity-50 mt-2"
            >
              {isLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
              <span>{isLoading ? 'सबमिट हो रहा है...' : 'अनुमोदन हेतु अनुरोध सबमिट करें'}</span>
            </button>
          </form>
        )}

        <div className="mt-6 pt-4 border-t border-slate-800 text-center text-[11px] text-slate-500 space-y-1.5">
          <div>सुरक्षा नियंत्रण: सुपर एडमिन (pranav19.inteal5@gmail.com)</div>
          <div className="flex items-center justify-center gap-3 text-[11px]">
            <a
              href="/privacy-policy"
              onClick={(e) => {
                if (onNavigate) {
                  e.preventDefault();
                  onNavigate('/privacy-policy');
                }
              }}
              className="text-emerald-400 hover:underline font-medium"
            >
              Privacy Policy
            </a>
            <span>&bull;</span>
            <a
              href="/terms-of-service"
              onClick={(e) => {
                if (onNavigate) {
                  e.preventDefault();
                  onNavigate('/terms-of-service');
                }
              }}
              className="text-emerald-400 hover:underline font-medium"
            >
              Terms of Service
            </a>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* PINPOINT WRONG-CREDENTIAL POPUP MODAL (Reset + Gmail Fallback)        */}
      {/* ===================================================================== */}
      {diagnosticPopup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="w-full max-w-md bg-slate-900 border-2 border-rose-500/50 rounded-3xl p-6 shadow-2xl relative text-slate-100">
            <button
              type="button"
              onClick={() => setDiagnosticPopup(null)}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl cursor-pointer"
              aria-label="Close popup"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-center text-rose-400 shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-white">लॉगिन त्रुटि पहचान (Diagnostic)</h3>
                <span className="inline-block mt-0.5 px-2.5 py-0.5 bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[11px] font-bold rounded-full">
                  त्रुटि स्थान: {getFieldLabel(diagnosticPopup.field)}
                </span>
              </div>
            </div>

            <div className="p-4 bg-slate-950/90 border border-rose-500/30 rounded-2xl text-xs text-rose-200 leading-relaxed mb-4 space-y-2">
              <p className="font-semibold text-white">{diagnosticPopup.message}</p>

              {typeof diagnosticPopup.attemptsLeft === 'number' && diagnosticPopup.attemptsLeft > 0 && (
                <p className="text-amber-300 font-semibold">
                  ⚠️ चेतावनी: केवल {diagnosticPopup.attemptsLeft}/3 प्रयास शेष हैं।
                </p>
              )}

              {lockoutSeconds > 0 && (
                <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-amber-300 font-mono">
                  <span className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" /> सुरक्षा लॉक शेष समय:</span>
                  <span className="font-bold">{Math.floor(lockoutSeconds / 60)}:{(lockoutSeconds % 60).toString().padStart(2, '0')}</span>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              {/* 1. Reset MPIN / Password */}
              <button
                type="button"
                onClick={openResetMpinFlow}
                className="w-full py-3 px-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer text-xs shadow-lg"
              >
                <RotateCcw className="w-4 h-4" />
                <span>MPIN / पासवर्ड रीसेट करें (Reset MPIN)</span>
              </button>

              {/* 2. Login via Gmail */}
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={isLoading}
                className="w-full py-3 px-4 bg-white hover:bg-slate-100 text-slate-900 font-bold rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer text-xs shadow-md"
              >
                <Mail className="w-4 h-4 text-rose-500" />
                <span>Gmail / Google खाते से लॉगिन करें</span>
              </button>

              {/* 3. Edit wrong field directly */}
              <button
                type="button"
                onClick={handleFocusWrongField}
                className="w-full py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold rounded-xl transition-all border border-slate-700 cursor-pointer text-xs"
              >
                {diagnosticPopup.field === 'evvId'
                  ? 'EVV ID सुधारें व पुनः प्रयास करें'
                  : diagnosticPopup.field === 'udiseCode'
                  ? 'UDISE कोड सुधारें व पुनः प्रयास करें'
                  : 'सही MPIN दर्ज करें (पुनः प्रयास)'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECURE MPIN RESET MODAL (UDISE Verification OR Gmail Verification)     */}
      {/* ===================================================================== */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="w-full max-w-md bg-slate-900 border border-amber-500/40 rounded-3xl p-6 shadow-2xl relative text-slate-100">
            <button
              type="button"
              onClick={() => setShowResetModal(false)}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl cursor-pointer"
              aria-label="Close reset modal"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-white">सुरक्षित 4-अंक MPIN रीसेट</h3>
                <p className="text-[11px] text-slate-400">UDISE या Gmail सत्यापन द्वारा नया MPIN सेट करें</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-950 rounded-xl border border-slate-800 mb-4 text-xs">
              <button
                type="button"
                onClick={() => { setResetVerifyMethod('udise'); setResetError(null); }}
                className={`py-2 rounded-lg font-bold cursor-pointer transition-all ${
                  resetVerifyMethod === 'udise' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                EVV + UDISE से
              </button>
              <button
                type="button"
                onClick={() => { setResetVerifyMethod('gmail'); setResetError(null); }}
                className={`py-2 rounded-lg font-bold cursor-pointer transition-all ${
                  resetVerifyMethod === 'gmail' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                Gmail सत्यापन से
              </button>
            </div>

            {resetError && (
              <div className="mb-3 p-3 bg-rose-500/15 border border-rose-500/40 rounded-xl text-rose-200 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
                <span>{resetError}</span>
              </div>
            )}

            {resetSuccessMsg && (
              <div className="mb-3 p-3 bg-emerald-500/15 border border-emerald-500/40 rounded-xl text-emerald-200 text-xs flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400 mt-0.5" />
                <span>{resetSuccessMsg}</span>
              </div>
            )}

            <form onSubmit={handleResetMpinSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  6-अंक EVV शिक्षक ID {resetVerifyMethod === 'udise' ? '*' : '(ऐच्छिक यदि Gmail जुड़ा है)'}
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={resetEvvId}
                  onChange={e => setResetEvvId(e.target.value.replace(/\D/g, ''))}
                  placeholder="102456"
                  required={resetVerifyMethod === 'udise'}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white font-mono focus:border-amber-500 outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  पंजीकृत 11-अंक UDISE कोड {resetVerifyMethod === 'udise' ? '*' : '(यदि Gmail पहले से लिंक न हो)'}
                </label>
                <input
                  type="text"
                  maxLength={11}
                  value={resetUdise}
                  onChange={e => setResetUdise(e.target.value.replace(/\D/g, ''))}
                  placeholder="20010100101"
                  required={resetVerifyMethod === 'udise'}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white font-mono focus:border-amber-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">नया 4-अंक MPIN *</label>
                  <input
                    type={showMpin ? 'text' : 'password'}
                    maxLength={4}
                    value={resetNewMpin}
                    onChange={e => setResetNewMpin(e.target.value.replace(/\D/g, ''))}
                    placeholder="••••"
                    required
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white font-mono text-center tracking-widest focus:border-amber-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">MPIN की पुष्टि करें *</label>
                  <input
                    type={showMpin ? 'text' : 'password'}
                    maxLength={4}
                    value={resetConfirmMpin}
                    onChange={e => setResetConfirmMpin(e.target.value.replace(/\D/g, ''))}
                    placeholder="••••"
                    required
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white font-mono text-center tracking-widest focus:border-amber-500 outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2 mt-2 disabled:opacity-50"
              >
                {isLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}
                <span>
                  {resetVerifyMethod === 'gmail'
                    ? 'Gmail सत्यापित कर नया MPIN सेट करें'
                    : 'नया MPIN सहेजें व खाता अनलॉक करें'}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
