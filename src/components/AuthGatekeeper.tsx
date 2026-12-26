import { toBrowserPath } from '../lib/basePath';
import React, { useState, useEffect, useRef } from 'react';
import {
  Shield, Lock, Clock, AlertTriangle, LogOut,
  RefreshCw, User, KeyRound, UserPlus,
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
  initialAuthMode = 'evv_login',
  onBackToHome,
  onNavigate,
  onRefreshStatus,
  onEvvLoginSuccess,
  onEvvLogout,
  showToast
}) => {
  const [authMode, setAuthMode] = useState<'google' | 'evv_login' | 'register'>(
    initialAuthMode === 'google' ? 'evv_login' : initialAuthMode
  );
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [wrongField, setWrongField] = useState<'evvId' | 'mpin' | 'udiseCode' | 'email' | 'account' | null>(null);

  // Diagnostic Popup & Reset PIN Modal States
  const [diagnosticPopup, setDiagnosticPopup] = useState<AuthDiagnosticResult | null>(null);
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetNewPin, setResetNewPin] = useState('');
  const [resetConfirmPin, setResetConfirmPin] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccessMsg, setResetSuccessMsg] = useState<string | null>(null);
  const [lockoutSeconds, setLockoutSeconds] = useState<number>(0);

  // Simple Email + 4-digit PIN Form Fields
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);

  const emailInputRef = useRef<HTMLInputElement>(null);
  const pinInputRef = useRef<HTMLInputElement>(null);
  const submitLockRef = useRef<boolean>(false);

  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const t = setInterval(() => {
      setLockoutSeconds(prev => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [lockoutSeconds]);

  const switchTab = (mode: 'google' | 'evv_login' | 'register') => {
    if (submitLockRef.current || isLoading) return;
    setAuthMode(mode);
    setErrorMessage(null);
    setWrongField(null);
    setDiagnosticPopup(null);
  };

  // Super Admin Google Sign-In
  const handleGoogleLogin = async () => {
    if (submitLockRef.current) return;
    submitLockRef.current = true;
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
        showToast(`लॉगिन सफल! स्वागत है ${account.fullName || cleanEmail}!`, 'success');
      } else {
        showToast('खाता एडमिन अनुमोदन के लिए दर्ज है।', 'info');
      }
      onRefreshStatus();
    } catch (err: any) {
      const msg = err?.message || 'गूगल साइन-इन असफल रहा। कृपया पॉप-अप अनुमति जांचें।';
      setErrorMessage(msg);
      showToast('Google लॉगिन असफल रहा।', 'error');
    } finally {
      submitLockRef.current = false;
      setIsLoading(false);
    }
  };

  // Simple Email + 4-digit PIN Login
  const handleEmailPinLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setErrorMessage(null);
    setWrongField(null);
    setDiagnosticPopup(null);

    const cleanEmail = email.trim().toLowerCase();
    const cleanPin = pin.trim();

    try {
      setIsLoading(true);
      const result = await quotaManager.authenticateDetailedAsync(cleanEmail, cleanPin);

      if (!result.ok) {
        setErrorMessage(result.message);
        setWrongField(result.field || null);
        if (result.lockoutRemainingSec) {
          setLockoutSeconds(result.lockoutRemainingSec);
        }

        if (result.code === 'PENDING_APPROVAL' && result.user && onEvvLoginSuccess) {
          onEvvLoginSuccess(result.user);
          showToast('खाता अनुमोदन प्रतीक्षारत है (Pending Approval)।', 'warning');
          return;
        }

        if ((result.code === 'ACCOUNT_SUSPENDED' || result.code === 'ACCOUNT_REJECTED') && result.user && onEvvLoginSuccess) {
          onEvvLoginSuccess(result.user);
          return;
        }

        setDiagnosticPopup(result);
        return;
      }

      if (result.user) {
        onEvvLoginSuccess?.(result.user);
        showToast(`लॉगिन सफल: ${result.user.email}`, 'success');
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
      submitLockRef.current = false;
      setIsLoading(false);
    }
  };

  const openResetPinFlow = () => {
    if (submitLockRef.current || isLoading) return;
    setResetEmail(email.trim().toLowerCase());
    setResetNewPin('');
    setResetConfirmPin('');
    setResetError(null);
    setResetSuccessMsg(null);
    setDiagnosticPopup(null);
    setShowResetModal(true);
  };

  const handleResetPinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current) return;
    setResetError(null);
    setResetSuccessMsg(null);

    const cleanResetEmail = resetEmail.trim().toLowerCase();
    if (!cleanResetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanResetEmail)) {
      setResetError('कृपया अपना पंजीकृत ईमेल ID दर्ज करें।');
      return;
    }
    if (!/^\d{4}$/.test(resetNewPin.trim())) {
      setResetError('नया PIN ठीक 4 अंकों का होना चाहिए।');
      return;
    }
    if (resetNewPin.trim() !== resetConfirmPin.trim()) {
      setResetError('नया PIN और पुष्टि PIN मेल नहीं खा रहे हैं।');
      return;
    }

    submitLockRef.current = true;
    try {
      setIsLoading(true);
      await loginWithGoogle();

      const res = await quotaManager.resetMpinAsync({
        email: cleanResetEmail,
        newMpin: resetNewPin.trim(),
        useGoogleToken: true
      });

      if (!res.ok) {
        setResetError(res.message);
        return;
      }

      setResetSuccessMsg(res.message);
      setLockoutSeconds(0);
      setWrongField(null);
      setErrorMessage(null);
      setEmail(cleanResetEmail);
      setPin(resetNewPin.trim());
      showToast('PIN सफलतापूर्वक रीसेट हो गया! अब नए PIN से लॉगिन करें।', 'success');

      setTimeout(() => {
        setShowResetModal(false);
        setAuthMode('evv_login');
      }, 1400);
    } catch (err: any) {
      setResetError(err?.message || 'PIN रीसेट करने में त्रुटि हुई।');
    } finally {
      submitLockRef.current = false;
      setIsLoading(false);
    }
  };

  const handleFocusWrongField = () => {
    const field = diagnosticPopup?.field;
    setDiagnosticPopup(null);
    setTimeout(() => {
      if (field === 'email' || field === 'evvId') emailInputRef.current?.focus();
      else pinInputRef.current?.focus();
    }, 60);
  };

  // Simple Email + 4-digit PIN Registration (ZERO Firebase!)
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current) return;
    setErrorMessage(null);
    setWrongField(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setWrongField('email');
      setErrorMessage('कृपया मान्य ईमेल ID दर्ज करें।');
      return;
    }
    if (!/^\d{4}$/.test(pin.trim())) {
      setWrongField('mpin');
      setErrorMessage('कृपया 4-अंकों का PIN दर्ज करें।');
      return;
    }
    if (pin.trim() !== confirmPin.trim()) {
      setWrongField('mpin');
      setErrorMessage('दोनों PIN मेल नहीं खाते।');
      return;
    }

    submitLockRef.current = true;
    try {
      setIsLoading(true);
      const { user: newAcc, sheetPushed } = await quotaManager.registerUserAsync({
        email: cleanEmail,
        mpin: pin.trim()
      });

      onEvvLoginSuccess?.(newAcc);
      showToast(
        sheetPushed
          ? 'पंजीकरण सफल! आपका ईमेल सीधे Google Sheets अनुमोदन सूची में भेज दिया गया है।'
          : 'पंजीकरण सफल! आपका खाता व्यवस्थापक अनुमोदन हेतु प्रतीक्षारत है।',
        'success'
      );
      onRefreshStatus();
    } catch (err: any) {
      setErrorMessage(err?.message || 'पंजीकरण अनुरोध असफल रहा। कृपया पुनः प्रयास करें।');
    } finally {
      submitLockRef.current = false;
      setIsLoading(false);
    }
  };

  // Refresh Approval Status from Server + live Google Sheet TRUE/FALSE checkbox
  const handleCheckStatus = async () => {
    try {
      setIsRefreshing(true);
      const targetUid = user?.uid || userAccount?.uid || '';
      const targetEmail = user?.email || userAccount?.email || '';
      if (targetUid || targetEmail) {
        const refreshed = await quotaManager.refreshUserApprovalStatusAsync(targetUid, targetEmail);
        if (refreshed.exists && refreshed.user && refreshed.user.status === 'approved') {
          onEvvLoginSuccess?.(refreshed.user);
          showToast('बधाई हो! आपका खाता Google Sheet अनुमोदन (TRUE) द्वारा स्वीकृत हो गया है।', 'success');
        } else if (refreshed.exists && refreshed.user && (refreshed.user.status === 'suspended' || refreshed.user.status === 'rejected')) {
          showToast('आपका खाता अभी निलंबित/अस्वीकृत है। कृपया सुपर एडमिन से संपर्क करें।', 'warning');
        } else {
          showToast('स्थिति की जाँच की गई: Google Sheet में अनुमोदन अभी FALSE (प्रतीक्षारत) है।', 'info');
        }
      }
      onRefreshStatus();
    } finally {
      setTimeout(() => setIsRefreshing(false), 400);
    }
  };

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
      case 'email':
      case 'evvId':
        return 'ईमेल पता (Email)';
      case 'mpin':
        return '4-अंक PIN';
      default:
        return 'खाता स्थिति (Account Status)';
    }
  };

  // =========================================================================
  // CASE 1: USER REGISTERED / LOGGED IN, PENDING APPROVAL
  // =========================================================================
  if ((user || userAccount) && userAccount?.status === 'pending') {
    const displayEmail = user?.email || userAccount.email || '';
    const displayName = userAccount.fullName || user?.displayName || displayEmail;
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 sm:p-6 text-slate-100 font-sans relative overflow-hidden">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-96 h-96 bg-mahua-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-1/4 left-1/3 w-80 h-80 bg-laterite-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-xl w-full bg-slate-900/90 border border-mahua-500/30 rounded-3xl p-6 sm:p-10 shadow-2xl backdrop-blur-xl relative overflow-hidden z-10">
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-mahua-500 via-orange-500 to-mahua-400" />

          <div className="text-center mb-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-mahua-500/10 border border-mahua-500/30 rounded-full text-mahua-300 text-xs font-semibold mb-3">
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

          <div className="p-5 bg-slate-950/70 border border-mahua-500/20 rounded-2xl mb-6">
            <div className="flex items-center gap-4 mb-4">
              <div className="w-14 h-14 rounded-2xl bg-mahua-500/10 border border-mahua-500/40 flex items-center justify-center text-mahua-400 shrink-0 shadow-inner">
                {user?.photoURL ? (
                  <img src={user.photoURL} alt="Profile" className="w-14 h-14 rounded-2xl object-cover" />
                ) : (
                  <User className="w-7 h-7" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-base text-white truncate">{displayName}</h3>
                  <span className="px-2.5 py-0.5 bg-mahua-500/20 border border-mahua-500/40 text-mahua-300 text-[11px] font-bold rounded-full flex items-center gap-1 shrink-0">
                    <Clock className="w-3 h-3 animate-pulse" />
                    अनुमोदन प्रतीक्षारत
                  </span>
                </div>
                <p className="text-xs text-slate-400 truncate mt-0.5 font-mono">{displayEmail}</p>
              </div>
            </div>

            <div className="text-xs text-slate-300 leading-relaxed bg-mahua-950/20 border-l-4 border-mahua-500 p-3 rounded-r-xl">
              <p className="font-semibold text-mahua-300 mb-1">सुरक्षा एवं प्रशासनिक सूचना:</p>
              <p>
                आपका पंजीकरण दर्ज हो चुका है। भाषा दीप की अनुवाद एवं शिक्षण सुविधाओं तक पूर्ण पहुँच के लिए <strong>सुपर एडमिन (pranav19.inteal5@gmail.com)</strong> का अनुमोदन अनिवार्य है।
              </p>
              <p className="mt-2 text-slate-400">
                स्वीकृति मिलने के बाद नीचे &ldquo;अनुमोदन स्थिति पुनः जाँचें&rdquo; दबाएँ या अपने ईमेल व 4-अंक PIN से लॉगिन करें।
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              onClick={handleCheckStatus}
              disabled={isRefreshing}
              className="flex-1 py-3 px-4 bg-mahua-500 hover:bg-mahua-400 active:scale-95 text-slate-950 font-bold rounded-xl transition-all shadow-lg shadow-mahua-500/20 flex items-center justify-center gap-2 cursor-pointer text-sm disabled:opacity-50"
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
              <Mail className="w-3.5 h-3.5 text-mahua-400/80" />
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
            <p><strong>खाता:</strong> {user?.email || userAccount.email}</p>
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
  // CASE 3: SIMPLE EMAIL + 4-DIGIT PIN LOGIN & REGISTRATION GATEKEEPER
  // =========================================================================
  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 sm:p-6 text-slate-100 font-sans relative overflow-hidden">
      <div className="absolute top-1/6 left-1/4 w-96 h-96 bg-laterite-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/6 right-1/4 w-96 h-96 bg-sal-600/10 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-md w-full bg-slate-900/90 border border-laterite-500/30 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-xl relative z-10">
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-laterite-500 via-sal-400 to-sal-500" />

        {/* Header */}
        <div className="text-center mb-6">
          {onBackToHome && (
            <div className="flex justify-start mb-3">
              <button
                type="button"
                onClick={onBackToHome}
                className="text-xs text-laterite-300 hover:text-laterite-200 font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <span>&larr; Back to BHASHA DEEP-Neo Home</span>
              </button>
            </div>
          )}
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-laterite-500/10 border border-laterite-500/30 rounded-full text-laterite-300 text-xs font-semibold mb-3">
            <Shield className="w-3.5 h-3.5" />
            <span>झारखण्ड सरकार | दुमका जिला प्रशासन</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white mb-1">
            BHASHA DEEP-Neo
          </h1>
          <p className="text-xs text-slate-400">
            भाषा दीप • संथाली-हिन्दी भाषा सेतु एवं बहुभाषी शिक्षण पोर्टल
          </p>
          <div className="mt-3 px-3 py-1.5 bg-slate-950/80 border border-slate-800 rounded-xl text-[11px] text-mahua-300/90 flex items-center justify-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-mahua-400 shrink-0" />
            <span>सुरक्षित पोर्टल: केवल अनुमोदित उपयोगकर्ताओं हेतु सुलभ</span>
          </div>
        </div>

        {/* Simple 2-Tab Switcher: Login vs Register */}
        <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-950/80 rounded-2xl border border-slate-800 mb-6 text-xs">
          <button
            type="button"
            onClick={() => switchTab('evv_login')}
            className={`py-2.5 px-3 rounded-xl font-bold transition-all cursor-pointer ${
              authMode === 'evv_login'
                ? 'bg-laterite-500 text-slate-950 shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            लॉगिन (Login)
          </button>
          <button
            type="button"
            onClick={() => switchTab('register')}
            className={`py-2.5 px-3 rounded-xl font-bold transition-all cursor-pointer ${
              authMode === 'register'
                ? 'bg-laterite-500 text-slate-950 shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            नया पंजीकरण (Register)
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
                    code: wrongField === 'email' ? 'USER_NOT_FOUND' : 'WRONG_MPIN',
                    field: wrongField || 'mpin',
                    message: errorMessage
                  })}
                  className="block mt-1.5 text-[11px] font-bold text-mahua-300 hover:underline cursor-pointer"
                >
                  PIN रीसेट / समाधान खोलें &rarr;
                </button>
              )}
            </div>
          </div>
        )}

        {/* SUPER ADMIN GOOGLE SIGN-IN PANEL */}
        {authMode === 'google' && (
          <div className="space-y-4">
            <div className="p-4 bg-mahua-950/30 border border-mahua-500/30 rounded-2xl text-xs text-slate-300 leading-relaxed space-y-1.5">
              <p className="font-bold text-mahua-300">केवल सुपर एडमिन (Super Admin) लॉगिन:</p>
              <p>
                यह विकल्प केवल <strong className="text-white">सुपर एडमिन (Google Sheets अनुमोदन प्रबंधन)</strong> के लिए है। नए उपयोगकर्ता ऊपर <strong className="text-laterite-300">&ldquo;नया पंजीकरण (Register)&rdquo;</strong> टैब से सीधे ईमेल और 4-अंक PIN दर्ज करें।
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
                <Shield className="w-5 h-5 text-laterite-600" />
              )}
              <span>{isLoading ? 'सत्यापन जारी है...' : 'Super Admin Google Sign-In'}</span>
            </button>

            <button
              type="button"
              onClick={() => switchTab('register')}
              className="w-full py-2.5 text-xs text-laterite-300 hover:text-laterite-200 font-semibold cursor-pointer"
            >
              &larr; नया उपयोगकर्ता हैं? यहाँ ईमेल और PIN से पंजीकरण करें
            </button>
          </div>
        )}

        {/* TAB 1: SIMPLE EMAIL + 4-DIGIT PIN LOGIN */}
        {authMode === 'evv_login' && (
          <form onSubmit={handleEmailPinLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-laterite-400" />
                <span>ईमेल ID (Email Address) *</span>
              </label>
              <input
                ref={emailInputRef}
                type="email"
                value={email}
                onChange={e => {
                  setEmail(e.target.value);
                  if (wrongField === 'email') setWrongField(null);
                }}
                placeholder="yourname@gmail.com"
                className={`w-full px-4 py-2.5 bg-slate-950/80 border rounded-xl text-white text-sm outline-none transition-all ${
                  wrongField === 'email'
                    ? 'border-rose-500 ring-2 ring-rose-500/40'
                    : 'border-slate-700 focus:border-laterite-500'
                }`}
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-laterite-400" />
                  <span>4-अंक PIN *</span>
                </label>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowPin(!showPin)}
                    className="text-slate-400 hover:text-laterite-300 cursor-pointer flex items-center gap-1 text-[11px]"
                    aria-label="Toggle PIN visibility"
                  >
                    {showPin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{showPin ? 'छुपाएं' : 'देखें'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={openResetPinFlow}
                    className="text-[11px] text-mahua-300 hover:text-mahua-200 hover:underline font-semibold cursor-pointer"
                  >
                    PIN भूल गए?
                  </button>
                </div>
              </div>
              <input
                ref={pinInputRef}
                type={showPin ? 'text' : 'password'}
                inputMode="numeric"
                maxLength={4}
                value={pin}
                onChange={e => {
                  setPin(e.target.value.replace(/\D/g, ''));
                  if (wrongField === 'mpin') setWrongField(null);
                }}
                placeholder="••••"
                className={`w-full px-4 py-2.5 bg-slate-950/80 border rounded-xl text-white outline-none tracking-widest font-mono text-center text-lg transition-all ${
                  wrongField === 'mpin'
                    ? 'border-rose-500 ring-2 ring-rose-500/40'
                    : 'border-slate-700 focus:border-laterite-500'
                }`}
                required
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              aria-busy={isLoading}
              className="w-full py-3.5 bg-laterite-500 hover:bg-laterite-400 text-slate-950 font-bold rounded-2xl transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer text-sm disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none"
            >
              {isLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
              <span>{isLoading ? 'कृपया प्रतीक्षा करें...' : 'प्रवेश करें (Sign In)'}</span>
            </button>

            <div className="pt-2 border-t border-slate-800/80 text-center">
              <button
                type="button"
                onClick={() => switchTab('register')}
                className="text-xs text-laterite-300 hover:text-laterite-200 font-semibold hover:underline cursor-pointer"
              >
                नया खाता बनाना है? ईमेल और PIN से पंजीकरण करें &rarr;
              </button>
            </div>
          </form>
        )}

        {/* TAB 2: SIMPLE EMAIL + 4-DIGIT PIN REGISTRATION */}
        {authMode === 'register' && (
          <form onSubmit={handleRegister} className="space-y-4">
            <div className="p-2.5 bg-laterite-500/10 border border-laterite-500/30 rounded-xl text-[11px] text-laterite-200 leading-relaxed">
              अपना ईमेल ID और 4-अंक PIN दर्ज करें। आपका अनुरोध सीधे व्यवस्थापक के <strong className="text-white">Google Sheet अनुमोदन</strong> के लिए भेज दिया जाएगा।
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-laterite-400" />
                <span>ईमेल ID (Email Address) *</span>
              </label>
              <input
                type="email"
                value={email}
                onChange={e => {
                  setEmail(e.target.value);
                  if (wrongField === 'email') setWrongField(null);
                }}
                placeholder="yourname@gmail.com"
                className={`w-full px-4 py-2.5 bg-slate-950/80 border rounded-xl text-white text-sm focus:border-laterite-500 outline-none ${
                  wrongField === 'email' ? 'border-rose-500 ring-2 ring-rose-500/40' : 'border-slate-700'
                }`}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-300">
                    4-अंक PIN *
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPin(!showPin)}
                    className="text-slate-400 hover:text-laterite-300 cursor-pointer"
                    aria-label="Toggle PIN visibility"
                  >
                    {showPin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <input
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={4}
                  value={pin}
                  onChange={e => setPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••"
                  className="w-full px-3 py-2.5 bg-slate-950/80 border border-slate-700 rounded-xl text-white text-base focus:border-laterite-500 outline-none tracking-widest font-mono text-center"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  PIN पुष्टि करें *
                </label>
                <input
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={4}
                  value={confirmPin}
                  onChange={e => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••"
                  className="w-full px-3 py-2.5 bg-slate-950/80 border border-slate-700 rounded-xl text-white text-base focus:border-laterite-500 outline-none tracking-widest font-mono text-center"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              aria-busy={isLoading}
              className="w-full py-3.5 bg-laterite-500 hover:bg-laterite-400 text-slate-950 font-bold rounded-2xl transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer text-sm disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none"
            >
              {isLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
              <span>{isLoading ? 'सबमिट हो रहा है... कृपया प्रतीक्षा करें' : 'पंजीकरण करें (Register)'}</span>
            </button>
          </form>
        )}

        <div className="mt-6 pt-4 border-t border-slate-800 text-center text-[11px] text-slate-500 space-y-2">
          <div>
            <button
              type="button"
              onClick={() => switchTab(authMode === 'google' ? 'evv_login' : 'google')}
              className="text-[11px] text-slate-400 hover:text-mahua-300 underline cursor-pointer"
            >
              {authMode === 'google' ? 'सामान्य उपयोगकर्ता लॉगिन पर वापस जाएं' : 'Super Admin Login (Google Sheets OAuth)'}
            </button>
          </div>
          <div>सुरक्षा नियंत्रण: सुपर एडमिन (pranav19.inteal5@gmail.com)</div>
          <div className="flex items-center justify-center gap-3 text-[11px]">
            <a
              href={toBrowserPath('/privacy-policy')}
              onClick={(e) => {
                if (onNavigate) {
                  e.preventDefault();
                  onNavigate('/privacy-policy');
                }
              }}
              className="text-laterite-400 hover:underline font-medium"
            >
              Privacy Policy
            </a>
            <span>&bull;</span>
            <a
              href={toBrowserPath('/terms-of-service')}
              onClick={(e) => {
                if (onNavigate) {
                  e.preventDefault();
                  onNavigate('/terms-of-service');
                }
              }}
              className="text-laterite-400 hover:underline font-medium"
            >
              Terms of Service
            </a>
          </div>
        </div>
      </div>

      {/* WRONG-CREDENTIAL POPUP */}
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
                <h3 className="text-lg font-extrabold text-white">लॉगिन त्रुटि (Login Error)</h3>
                <span className="inline-block mt-0.5 px-2.5 py-0.5 bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[11px] font-bold rounded-full">
                  त्रुटि स्थान: {getFieldLabel(diagnosticPopup.field)}
                </span>
              </div>
            </div>

            <div className="p-4 bg-slate-950/90 border border-rose-500/30 rounded-2xl text-xs text-rose-200 leading-relaxed mb-4 space-y-2">
              <p className="font-semibold text-white">{diagnosticPopup.message}</p>

              {typeof diagnosticPopup.attemptsLeft === 'number' && diagnosticPopup.attemptsLeft > 0 && (
                <p className="text-mahua-300 font-semibold">
                  चेतावनी: केवल {diagnosticPopup.attemptsLeft}/3 प्रयास शेष हैं।
                </p>
              )}

              {lockoutSeconds > 0 && (
                <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-mahua-300 font-mono">
                  <span className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" /> सुरक्षा लॉक शेष समय:</span>
                  <span className="font-bold">{Math.floor(lockoutSeconds / 60)}:{(lockoutSeconds % 60).toString().padStart(2, '0')}</span>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={openResetPinFlow}
                className="w-full py-3 px-4 bg-mahua-500 hover:bg-mahua-400 text-slate-950 font-bold rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer text-xs shadow-lg"
              >
                <RotateCcw className="w-4 h-4" />
                <span>PIN रीसेट करें (Reset PIN)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setDiagnosticPopup(null);
                  switchTab('register');
                }}
                className="w-full py-3 px-4 bg-laterite-500/20 hover:bg-laterite-500/30 text-laterite-300 border border-laterite-500/40 font-bold rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer text-xs"
              >
                <UserPlus className="w-4 h-4" />
                <span>नया खाता पंजीकरण करें (Register New Account)</span>
              </button>

              <button
                type="button"
                onClick={handleFocusWrongField}
                className="w-full py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold rounded-xl transition-all border border-slate-700 cursor-pointer text-xs"
              >
                {diagnosticPopup.field === 'email' || diagnosticPopup.field === 'evvId'
                  ? 'ईमेल सुधारें व पुनः प्रयास करें'
                  : 'सही PIN दर्ज करें (पुनः प्रयास)'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SECURE PIN RESET MODAL (Gmail Verified) */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="w-full max-w-md bg-slate-900 border border-mahua-500/40 rounded-3xl p-6 shadow-2xl relative text-slate-100">
            <button
              type="button"
              onClick={() => setShowResetModal(false)}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl cursor-pointer"
              aria-label="Close reset modal"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-11 h-11 rounded-2xl bg-mahua-500/15 border border-mahua-500/40 flex items-center justify-center text-mahua-400 shrink-0">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-white">4-अंक PIN रीसेट</h3>
                <p className="text-[11px] text-slate-400">अपने पंजीकृत Gmail से सत्यापित कर नया PIN सेट करें</p>
              </div>
            </div>

            {resetError && (
              <div className="mb-3 p-3 bg-rose-500/15 border border-rose-500/40 rounded-xl text-rose-200 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
                <span>{resetError}</span>
              </div>
            )}

            {resetSuccessMsg && (
              <div className="mb-3 p-3 bg-laterite-500/15 border border-laterite-500/40 rounded-xl text-laterite-200 text-xs flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-laterite-400 mt-0.5" />
                <span>{resetSuccessMsg}</span>
              </div>
            )}

            <form onSubmit={handleResetPinSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">पंजीकृत ईमेल ID *</label>
                <input
                  type="email"
                  value={resetEmail}
                  onChange={e => setResetEmail(e.target.value)}
                  placeholder="yourname@gmail.com"
                  required
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white focus:border-mahua-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">नया 4-अंक PIN *</label>
                  <input
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    maxLength={4}
                    value={resetNewPin}
                    onChange={e => setResetNewPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="••••"
                    required
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white font-mono text-center tracking-widest focus:border-mahua-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">PIN पुष्टि करें *</label>
                  <input
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    maxLength={4}
                    value={resetConfirmPin}
                    onChange={e => setResetConfirmPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="••••"
                    required
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white font-mono text-center tracking-widest focus:border-mahua-500 outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 bg-mahua-500 hover:bg-mahua-400 text-slate-950 font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2 mt-2 disabled:opacity-50"
              >
                {isLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}
                <span>Gmail सत्यापित कर नया PIN सेट करें</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
