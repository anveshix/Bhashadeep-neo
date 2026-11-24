import React, { useState, useEffect, useRef } from 'react';
import {
  X, ShieldCheck, UserPlus, Building2, CheckCircle2, Shield, User,
  Lock, AlertTriangle, Eye, EyeOff, School, KeyRound, Clock, Mail, RotateCcw
} from 'lucide-react';
import { quotaManager, UserAccount, SUPER_ADMINS, AuthDiagnosticResult } from '../lib/quotaManager';
import { loginWithGoogle } from '../firebase';

interface UdiseSignupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (user: UserAccount) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'warning' | 'info') => void;
}

export const UdiseSignupModal: React.FC<UdiseSignupModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  showToast
}) => {
  const [isLoginMode, setIsLoginMode] = useState(true);
  const [loginRole, setLoginRole] = useState<'user' | 'admin'>('user');

  // Registration & Login Fields
  const [evvId, setEvvId] = useState('');
  const [udiseCode, setUdiseCode] = useState('');
  const [mpin, setMpin] = useState('');
  const [confirmMpin, setConfirmMpin] = useState('');
  const [fullName, setFullName] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [email, setEmail] = useState('');
  const [adminIdentifier, setAdminIdentifier] = useState('');

  // UI States
  const [showMpin, setShowMpin] = useState(false);
  const [generatedInfo, setGeneratedInfo] = useState<{ user: UserAccount } | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [wrongField, setWrongField] = useState<AuthDiagnosticResult['field'] | null>(null);
  const [lockoutTimer, setLockoutTimer] = useState<number>(0);

  // Pinpoint Diagnostic Popup & Reset MPIN States
  const [diagnosticPopup, setDiagnosticPopup] = useState<AuthDiagnosticResult | null>(null);
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetVerifyMethod, setResetVerifyMethod] = useState<'udise' | 'gmail'>('udise');
  const [resetEvvId, setResetEvvId] = useState('');
  const [resetUdise, setResetUdise] = useState('');
  const [resetNewMpin, setResetNewMpin] = useState('');
  const [resetConfirmMpin, setResetConfirmMpin] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccessMsg, setResetSuccessMsg] = useState<string | null>(null);

  const evvRef = useRef<HTMLInputElement>(null);
  const mpinRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (lockoutTimer <= 0) return;
    const interval = setInterval(() => {
      setLockoutTimer(prev => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [lockoutTimer]);

  if (!isOpen) return null;

  const handleGoogleTeacherOrAdminLogin = async (requireAdmin = false) => {
    try {
      setIsLoading(true);
      setErrorMessage(null);
      setDiagnosticPopup(null);
      const res = await loginWithGoogle();
      const cleanEmail = res.user.email?.toLowerCase().trim() || '';

      if (requireAdmin && !SUPER_ADMINS.includes(cleanEmail)) {
        const msg = 'Access Denied: This Google account is not registered as Super Admin.';
        setErrorMessage(msg);
        showToast(msg, 'error');
        return;
      }

      const account = await quotaManager.ensureGoogleUserAccount(res.user);
      if (account.status === 'approved' || SUPER_ADMINS.includes(cleanEmail)) {
        onSuccess(account);
        showToast(
          SUPER_ADMINS.includes(cleanEmail)
            ? `Authenticated as Super Admin: ${cleanEmail}`
            : `Gmail से लॉगिन सफल: ${account.fullName || cleanEmail}`,
          'success'
        );
        onClose();
      } else {
        setGeneratedInfo({ user: account });
        showToast('Gmail प्रमाणित! खाता एडमिन अनुमोदन हेतु प्रतीक्षारत है।', 'info');
      }
    } catch (err: any) {
      const msg = err?.message || 'Google/Gmail Authentication Failed';
      setErrorMessage(msg);
      showToast(msg, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const openResetFlow = () => {
    setResetEvvId(evvId.trim());
    setResetUdise(udiseCode.trim());
    setResetNewMpin('');
    setResetConfirmMpin('');
    setResetError(null);
    setResetSuccessMsg(null);
    setDiagnosticPopup(null);
    setShowResetModal(true);
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);
    setResetSuccessMsg(null);

    if (!/^\d{4}$/.test(resetNewMpin.trim())) {
      setResetError('नया MPIN ठीक 4 अंकों का होना चाहिए।');
      return;
    }
    if (resetNewMpin.trim() !== resetConfirmMpin.trim()) {
      setResetError('दोनों MPIN मेल नहीं खा रहे हैं।');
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
      setLockoutTimer(0);
      setErrorMessage(null);
      setWrongField(null);
      if (res.user?.evvId) setEvvId(res.user.evvId);
      setMpin(resetNewMpin.trim());
      showToast('MPIN रीसेट हो गया! अब आप लॉगिन कर सकते हैं।', 'success');
      setTimeout(() => {
        setShowResetModal(false);
        setIsLoginMode(true);
      }, 1300);
    } catch (err: any) {
      setResetError(err?.message || 'MPIN रीसेट करने में त्रुटि हुई।');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setWrongField(null);
    setDiagnosticPopup(null);

    if (isLoginMode) {
      if (loginRole === 'admin') {
        const cleanAdminId = adminIdentifier.trim().toLowerCase();
        if (!cleanAdminId) {
          setWrongField('email');
          setErrorMessage('कृपया एडमिन ईमेल दर्ज करें। (Please enter admin email)');
          return;
        }
        if (!mpin || mpin.length !== 4) {
          setWrongField('mpin');
          setErrorMessage('कृपया 4-अंकों का MPIN दर्ज करें। (Please enter 4-digit MPIN)');
          return;
        }
        setIsLoading(true);
        try {
          const result = await quotaManager.authenticateDetailedAsync(cleanAdminId, mpin);
          if (!result.ok || !result.user || result.user.role !== 'admin' || !SUPER_ADMINS.includes(result.user.email.toLowerCase())) {
            const failRes: AuthDiagnosticResult = result.ok
              ? { ok: false, code: 'USER_NOT_FOUND', field: 'email', message: 'Access Denied: Administrative privileges required.' }
              : result;
            setErrorMessage(failRes.message);
            setWrongField(failRes.field || 'mpin');
            setDiagnosticPopup(failRes);
            return;
          }
          onSuccess(result.user);
          showToast(`Welcome Super Admin, ${result.user.fullName}!`, 'success');
          onClose();
        } catch (err: any) {
          setErrorMessage(err.message);
          showToast(err.message, 'error');
        } finally {
          setIsLoading(false);
        }
        return;
      }

      const cleanEvv = evvId.trim();
      setIsLoading(true);
      try {
        const result = await quotaManager.authenticateDetailedAsync(cleanEvv, mpin);
        if (!result.ok) {
          if (result.code === 'PENDING_APPROVAL' && result.user) {
            setGeneratedInfo({ user: result.user });
            showToast('खाता लंबित: एडमिन द्वारा UDISE और EVV सत्यापन के बाद ही सक्रिय होगा।', 'warning');
            return;
          }
          setErrorMessage(result.message);
          setWrongField(result.field || null);
          if (result.lockoutRemainingSec) {
            setLockoutTimer(result.lockoutRemainingSec);
          }
          setDiagnosticPopup(result);
          return;
        }

        if (result.user) {
          onSuccess(result.user);
          showToast(`स्वागत है, ${result.user.fullName}! (EVV: ${result.user.evvId || cleanEvv})`, 'success');
          onClose();
        }
      } catch (err: any) {
        setErrorMessage(err.message);
        showToast(err.message, 'error');
      } finally {
        setIsLoading(false);
      }
      return;
    }

    // REGISTRATION MODE
    const cleanEvv = evvId.trim();
    if (!cleanEvv || !/^\d{6}$/.test(cleanEvv)) {
      setWrongField('evvId');
      setErrorMessage('कृपया सही 6-अंकों का EVV शिक्षक ID दर्ज करें। (EVV must be exactly 6 digits)');
      return;
    }

    const cleanUdise = udiseCode.trim();
    if (!cleanUdise || !/^\d{11}$/.test(cleanUdise)) {
      setWrongField('udiseCode');
      setErrorMessage('कृपया सही 11-अंकों का विद्यालय UDISE कोड दर्ज करें। (UDISE code must be exactly 11 digits)');
      return;
    }

    if (!fullName.trim()) {
      setErrorMessage('कृपया शिक्षक/अधिकारी का पूरा नाम दर्ज करें। (Full name is required)');
      return;
    }

    if (!mpin || !/^\d{4}$/.test(mpin)) {
      setWrongField('mpin');
      setErrorMessage('कृपया 4-अंकों का सुरक्षित MPIN सेट करें। (MPIN must be 4 digits)');
      return;
    }

    if (mpin !== confirmMpin) {
      setWrongField('mpin');
      setErrorMessage('पुष्टि MPIN मेल नहीं खा रहा है। कृपया दोबारा जांचें। (MPIN does not match)');
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const { user } = await quotaManager.registerUserAsync({
        evvId: cleanEvv,
        udiseCode: cleanUdise,
        mpin,
        fullName: fullName.trim(),
        schoolName: schoolName.trim(),
        email: email.trim()
      });

      setGeneratedInfo({ user });

      if (user.status === 'approved' || user.role === 'admin') {
        onSuccess(user);
        showToast('Account registered and approved successfully!', 'success');
      } else {
        showToast('पंजीकरण सफल! आपका खाता एडमिन स्वीकृति (Pending Approval) हेतु दर्ज हो गया है।', 'info');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Registration failed');
      showToast(err.message || 'Registration failed', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fade-in font-sans">
      <div className="bg-slate-900 border border-cyan-500/40 rounded-3xl w-full max-w-lg p-6 sm:p-7 shadow-2xl relative text-slate-100 overflow-hidden max-h-[92vh] overflow-y-auto">
        <div className="absolute top-0 right-0 w-48 h-48 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-48 h-48 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />

        {/* Modal Top Header */}
        <div className="flex items-center justify-between pb-4 mb-5 border-b border-cyan-500/20 relative z-10">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-gradient-to-br from-cyan-500/20 to-blue-500/20 rounded-2xl text-cyan-400 border border-cyan-500/30 shadow-inner">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-white tracking-tight">
                  {isLoginMode ? 'Bhasha Deep: Neo — शिक्षक लॉगिन' : 'शिक्षक पंजीकरण (EVV & UDISE 11-Digit)'}
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                  v3.5
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {isLoginMode ? 'EVV ID (6 Digit) & 4-Digit Salted MPIN Authentication' : 'National UDISE+ & e-VidyaVahini Teacher Registry'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition-all cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Error / Alert Display */}
        {errorMessage && (
          <div className="mb-4 p-3.5 bg-rose-500/15 border border-rose-500/40 rounded-2xl text-rose-300 text-xs flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
            <div className="flex-1 leading-relaxed">{errorMessage}</div>
          </div>
        )}

        {/* Lockout Active Indicator */}
        {lockoutTimer > 0 && (
          <div className="mb-4 p-3 bg-amber-500/15 border border-amber-500/40 rounded-2xl text-amber-200 text-xs flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-400 animate-pulse" />
              <span>3 गलत MPIN प्रयासों के कारण सुरक्षा लॉक सक्रिय</span>
            </div>
            <span className="font-mono font-bold text-amber-400 bg-amber-950/60 px-2 py-1 rounded-lg border border-amber-500/30">
              {Math.floor(lockoutTimer / 60)}:{(lockoutTimer % 60).toString().padStart(2, '0')}
            </span>
          </div>
        )}

        {/* Post-Registration or Pending Status Card */}
        {generatedInfo ? (
          <div className="space-y-4 py-2 text-center relative z-10">
            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mx-auto border shadow-lg ${
              generatedInfo.user.status === 'approved'
                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400 shadow-emerald-500/10'
                : 'bg-amber-500/20 border-amber-500/40 text-amber-400 shadow-amber-500/10'
            }`}>
              {generatedInfo.user.status === 'approved' ? (
                <CheckCircle2 className="w-7 h-7" />
              ) : (
                <Clock className="w-7 h-7 animate-pulse" />
              )}
            </div>

            <div>
              <h4 className="font-bold text-white text-base">
                {generatedInfo.user.status === 'approved'
                  ? 'खाता स्वीकृत एवं सक्रिय (Account Approved)'
                  : 'खाता एडमिन स्वीकृति हेतु लंबित (Pending Admin Approval)'}
              </h4>
              <p className="text-xs text-slate-300 mt-1 max-w-sm mx-auto">
                {generatedInfo.user.status === 'approved'
                  ? 'आप अब भाषा दीप के सभी संताली अनुवाद एवं शैक्षणिक टूल्स का उपयोग कर सकते हैं।'
                  : 'सुरक्षा प्रोटोकॉल के तहत नए शिक्षक खाते को सुपर एडमिन द्वारा EVV और 11-अंक UDISE सत्यापन के बाद ही सक्रिय किया जाता है।'}
              </p>
            </div>

            <div className="bg-slate-950/80 p-4 rounded-2xl border border-cyan-500/30 text-left text-xs space-y-2.5">
              <div className="flex justify-between items-center py-0.5 border-b border-slate-800/80">
                <span className="text-slate-400 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-cyan-400" />
                  शिक्षक का नाम:
                </span>
                <span className="font-bold text-white">{generatedInfo.user.fullName}</span>
              </div>

              <div className="flex justify-between items-center py-0.5 border-b border-slate-800/80">
                <span className="text-slate-400 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-cyan-400" />
                  EVV शिक्षक ID:
                </span>
                <span className="font-mono text-cyan-300 font-bold bg-cyan-950/50 px-2 py-0.5 rounded border border-cyan-500/30">
                  {generatedInfo.user.evvId || 'N/A'}
                </span>
              </div>

              <div className="flex justify-between items-center py-0.5 border-b border-slate-800/80">
                <span className="text-slate-400 flex items-center gap-1.5">
                  <School className="w-3.5 h-3.5 text-cyan-400" />
                  UDISE स्कूल कोड:
                </span>
                <span className="font-mono text-cyan-300 font-bold bg-cyan-950/50 px-2 py-0.5 rounded border border-cyan-500/30">
                  {generatedInfo.user.udiseCode}
                </span>
              </div>

              <div className="flex justify-between items-center py-0.5">
                <span className="text-slate-400">अनुमोदन स्थिति:</span>
                <span className={`font-bold uppercase px-2 py-0.5 rounded text-[11px] border ${
                  generatedInfo.user.status === 'approved'
                    ? 'text-emerald-300 bg-emerald-500/20 border-emerald-500/40'
                    : 'text-amber-300 bg-amber-500/20 border-amber-500/40 animate-pulse'
                }`}>
                  {generatedInfo.user.status}
                </span>
              </div>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-2">
              {generatedInfo.user.status === 'approved' ? (
                <button
                  onClick={() => {
                    onSuccess(generatedInfo.user);
                    onClose();
                  }}
                  className="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-lg shadow-emerald-600/20"
                >
                  पोर्टल में प्रवेश करें (Enter App)
                </button>
              ) : (
                <>
                  <button
                    onClick={() => {
                      setGeneratedInfo(null);
                      setIsLoginMode(true);
                    }}
                    className="flex-1 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold transition-all cursor-pointer border border-slate-700"
                  >
                    लॉगिन स्क्रीन पर लौटें
                  </button>
                  <button
                    onClick={onClose}
                    className="flex-1 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-xs font-semibold transition-all cursor-pointer shadow-md shadow-cyan-600/20"
                  >
                    बंद करें (Close)
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 text-xs relative z-10">
            {/* Mode Switcher */}
            <div className="grid grid-cols-2 p-1 bg-slate-950/80 rounded-2xl border border-cyan-500/30">
              <button
                type="button"
                onClick={() => {
                  setIsLoginMode(true);
                  setErrorMessage(null);
                  setWrongField(null);
                }}
                className={`py-2 px-3 rounded-xl font-bold transition-all cursor-pointer flex items-center justify-center gap-2 ${
                  isLoginMode
                    ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>लॉगिन (Login)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsLoginMode(false);
                  setErrorMessage(null);
                  setWrongField(null);
                }}
                className={`py-2 px-3 rounded-xl font-bold transition-all cursor-pointer flex items-center justify-center gap-2 ${
                  !isLoginMode
                    ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>नया पंजीकरण (Register)</span>
              </button>
            </div>

            {isLoginMode && (
              <div className="space-y-1.5">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => { setLoginRole('user'); setErrorMessage(null); }}
                    className={`py-2 px-3 rounded-xl font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer border ${
                      loginRole === 'user'
                        ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500 shadow-md'
                        : 'bg-slate-950 text-slate-400 border-slate-800 hover:bg-slate-850'
                    }`}
                  >
                    <User className="w-3.5 h-3.5" />
                    <span>शिक्षक / यूज़र (EVV)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setLoginRole('admin'); setErrorMessage(null); }}
                    className={`py-2 px-3 rounded-xl font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer border ${
                      loginRole === 'admin'
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500 shadow-md'
                        : 'bg-slate-950 text-slate-400 border-slate-800 hover:bg-slate-850'
                    }`}
                  >
                    <Shield className="w-3.5 h-3.5" />
                    <span>सुपर एडमिन (Admin)</span>
                  </button>
                </div>
              </div>
            )}

            {isLoginMode && loginRole === 'admin' && (
              <div className="p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-2xl space-y-2.5">
                <div className="text-[11px] text-amber-200 leading-relaxed">
                  सुपर एडमिन एक्सेस के लिए अधिकृत गूगल अकाउंट (<strong className="text-amber-100">pranav19.inteal5@gmail.com</strong>) से प्रमाणित करें।
                </div>
                <button
                  type="button"
                  onClick={() => handleGoogleTeacherOrAdminLogin(true)}
                  disabled={isLoading}
                  className="w-full py-2.5 px-3 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-bold rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer shadow-md text-xs"
                >
                  <Lock className="w-4 h-4" />
                  <span>Authenticate with Google Admin OAuth</span>
                </button>
              </div>
            )}

            {!isLoginMode && (
              <div className="space-y-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">शिक्षक का पूरा नाम (Full Name) *</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="उदा. रमेश कुमार हांसदा"
                    className="w-full bg-slate-950 border border-slate-700 focus:border-cyan-400 rounded-xl px-3.5 py-2 text-slate-100 outline-none text-xs"
                  />
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-slate-300 font-medium flex items-center gap-1.5">
                      <School className="w-3.5 h-3.5 text-cyan-400" />
                      विद्यालय UDISE कोड (11-Digit School Code) *
                    </label>
                    <span className={`text-[10px] font-mono font-bold ${udiseCode.length === 11 ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {udiseCode.length}/11 अंक
                    </span>
                  </div>
                  <input
                    type="text"
                    required
                    maxLength={11}
                    value={udiseCode}
                    onChange={(e) => setUdiseCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="20010100101"
                    className="w-full bg-slate-950 border border-slate-700 focus:border-cyan-400 rounded-xl px-3.5 py-2 text-cyan-300 font-mono text-sm tracking-wider outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-slate-300 font-medium mb-1">Gmail / ईमेल (ऐच्छिक)</label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="teacher@gmail.com"
                      className="w-full bg-slate-950 border border-slate-700 focus:border-cyan-400 rounded-xl px-3 py-2 text-slate-200 outline-none text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 font-medium mb-1">विद्यालय का नाम (ऐच्छिक)</label>
                    <input
                      type="text"
                      value={schoolName}
                      onChange={(e) => setSchoolName(e.target.value)}
                      placeholder="उत्क्रमित उच्च विद्यालय"
                      className="w-full bg-slate-950 border border-slate-700 focus:border-cyan-400 rounded-xl px-3 py-2 text-slate-200 outline-none text-xs"
                    />
                  </div>
                </div>
              </div>
            )}

            {isLoginMode && loginRole === 'admin' ? (
              <div>
                <label className="block text-slate-300 font-medium mb-1">सुपर एडमिन ईमेल (Admin Email)</label>
                <div className="relative">
                  <input
                    type="email"
                    required
                    value={adminIdentifier}
                    onChange={(e) => setAdminIdentifier(e.target.value)}
                    placeholder="pranav19.inteal5@gmail.com"
                    className="w-full bg-slate-950 border border-slate-700 focus:border-cyan-400 rounded-xl px-3.5 py-2.5 text-slate-100 outline-none text-xs pl-9"
                  />
                  <Shield className="w-4 h-4 text-amber-400 absolute left-2.5 top-2.5" />
                </div>
              </div>
            ) : (
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-slate-300 font-medium flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-cyan-400" />
                    6-डिजिट EVV शिक्षक ID
                  </label>
                  <span className={`text-[10px] font-mono font-bold ${evvId.length === 6 ? 'text-emerald-400' : 'text-cyan-400'}`}>
                    {evvId.length}/6 अंक
                  </span>
                </div>
                <div className="relative">
                  <input
                    ref={evvRef}
                    type="text"
                    required
                    maxLength={6}
                    value={evvId}
                    onChange={(e) => {
                      setEvvId(e.target.value.replace(/\D/g, ''));
                      if (wrongField === 'evvId') setWrongField(null);
                    }}
                    placeholder="6-अंकों का EVV कोड (उदा. 104521)"
                    className={`w-full bg-slate-950 border rounded-xl px-3.5 py-2.5 text-cyan-300 font-mono text-sm tracking-widest outline-none pl-9 ${
                      wrongField === 'evvId' ? 'border-rose-500 ring-2 ring-rose-500/40' : 'border-slate-700 focus:border-cyan-400'
                    }`}
                  />
                  <User className="w-4 h-4 text-slate-400 absolute left-2.5 top-3" />
                </div>
              </div>
            )}

            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-slate-300 font-medium flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-cyan-400" />
                  {isLoginMode ? '4-डिजिट सुरक्षा MPIN' : '4-डिजिट नया MPIN सेट करें'}
                </label>
                <div className="flex items-center gap-2.5">
                  {isLoginMode && (
                    <button
                      type="button"
                      onClick={openResetFlow}
                      className="text-[11px] text-amber-300 hover:underline font-semibold cursor-pointer"
                    >
                      MPIN रीसेट करें?
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowMpin(!showMpin)}
                    className="text-slate-400 hover:text-cyan-300 transition-colors cursor-pointer"
                  >
                    {showMpin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
              <input
                ref={mpinRef}
                type={showMpin ? 'text' : 'password'}
                required
                maxLength={4}
                value={mpin}
                onChange={(e) => {
                  setMpin(e.target.value.replace(/\D/g, ''));
                  if (wrongField === 'mpin') setWrongField(null);
                }}
                placeholder="••••"
                className={`w-full bg-slate-950 border rounded-xl px-3.5 py-2.5 text-cyan-300 font-mono text-center tracking-widest text-lg outline-none ${
                  wrongField === 'mpin' ? 'border-rose-500 ring-2 ring-rose-500/40' : 'border-slate-700 focus:border-cyan-400'
                }`}
              />
            </div>

            {!isLoginMode && (
              <div>
                <label className="block text-slate-300 font-medium mb-1">MPIN की पुष्टि करें *</label>
                <input
                  type={showMpin ? 'text' : 'password'}
                  required
                  maxLength={4}
                  value={confirmMpin}
                  onChange={(e) => setConfirmMpin(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••"
                  className="w-full bg-slate-950 border border-slate-700 focus:border-cyan-400 rounded-xl px-3.5 py-2.5 text-cyan-300 font-mono text-center tracking-widest text-lg outline-none"
                />
              </div>
            )}

            <div className="pt-2 flex flex-col gap-2.5">
              <button
                type="submit"
                disabled={isLoading || lockoutTimer > 0}
                className={`w-full py-3 rounded-2xl font-bold text-white shadow-lg transition-all cursor-pointer flex items-center justify-center gap-2 text-xs ${
                  lockoutTimer > 0
                    ? 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700'
                    : loginRole === 'admin' && isLoginMode
                      ? 'bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 shadow-amber-600/20'
                      : 'bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 shadow-cyan-600/20'
                }`}
              >
                {isLoading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>प्रमाणीकरण जारी है...</span>
                  </>
                ) : (
                  <>
                    {isLoginMode ? <ShieldCheck className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                    <span>
                      {isLoginMode
                        ? (loginRole === 'admin' ? 'सुपर एडमिन लॉगिन' : '6-अंक EVV द्वारा साइन इन करें')
                        : 'EVV & UDISE द्वारा खाता दर्ज करें'}
                    </span>
                  </>
                )}
              </button>

              {isLoginMode && loginRole === 'user' && (
                <button
                  type="button"
                  onClick={() => handleGoogleTeacherOrAdminLogin(false)}
                  disabled={isLoading}
                  className="w-full py-2.5 bg-white hover:bg-slate-100 text-slate-900 rounded-xl font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Mail className="w-4 h-4 text-rose-500" />
                  <span>Gmail से लॉगिन करें (Login via Gmail)</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setIsLoginMode(!isLoginMode);
                  setErrorMessage(null);
                  setWrongField(null);
                }}
                className="text-slate-400 hover:text-cyan-300 text-center py-1 transition-colors text-[11px] cursor-pointer"
              >
                {isLoginMode
                  ? 'नया शिक्षक खाता खोलना चाहते हैं? यहाँ 11-अंक UDISE और 6-अंक EVV से रजिस्टर करें'
                  : 'पहले से पंजीकृत हैं? 6-अंक EVV और 4-अंक MPIN द्वारा लॉगिन करें'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Diagnostic Wrong-Credential Popup */}
      {diagnosticPopup && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-md bg-slate-900 border-2 border-rose-500/50 rounded-3xl p-6 shadow-2xl relative text-slate-100">
            <button
              type="button"
              onClick={() => setDiagnosticPopup(null)}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-white rounded-xl cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-11 h-11 rounded-2xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-center text-rose-400 shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-base font-extrabold text-white">गलत विवरण पहचान (Login Error)</h4>
                <span className="inline-block mt-0.5 px-2 py-0.5 bg-rose-500/20 text-rose-300 text-[10px] font-bold rounded-full border border-rose-500/40">
                  गलत फ़ील्ड: {diagnosticPopup.field === 'evvId' ? '6-अंक EVV ID' : diagnosticPopup.field === 'udiseCode' ? '11-अंक UDISE' : '4-अंक MPIN'}
                </span>
              </div>
            </div>

            <div className="p-3.5 bg-slate-950 border border-rose-500/30 rounded-2xl text-xs text-rose-200 mb-4 leading-relaxed">
              {diagnosticPopup.message}
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={openResetFlow}
                className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>MPIN / पासवर्ड रीसेट करें</span>
              </button>
              <button
                type="button"
                onClick={() => handleGoogleTeacherOrAdminLogin(false)}
                className="w-full py-2.5 bg-white hover:bg-slate-100 text-slate-900 font-bold rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Mail className="w-4 h-4 text-rose-500" />
                <span>Gmail से लॉगिन करें</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = diagnosticPopup.field;
                  setDiagnosticPopup(null);
                  setTimeout(() => {
                    if (target === 'evvId') evvRef.current?.focus();
                    else mpinRef.current?.focus();
                  }, 50);
                }}
                className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
              >
                सुधारें व पुनः प्रयास करें
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MPIN Reset Popup */}
      {showResetModal && (
        <div className="fixed inset-0 z-[135] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-md bg-slate-900 border border-amber-500/40 rounded-3xl p-6 shadow-2xl relative text-slate-100">
            <button
              type="button"
              onClick={() => setShowResetModal(false)}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-white rounded-xl cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h4 className="text-base font-extrabold text-white mb-1 flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-amber-400" />
              <span>सुरक्षित 4-अंक MPIN रीसेट</span>
            </h4>
            <p className="text-[11px] text-slate-400 mb-3">EVV + UDISE या Gmail सत्यापन द्वारा नया MPIN सेट करें</p>

            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-950 rounded-xl border border-slate-800 mb-3 text-xs">
              <button
                type="button"
                onClick={() => { setResetVerifyMethod('udise'); setResetError(null); }}
                className={`py-1.5 rounded-lg font-bold cursor-pointer ${resetVerifyMethod === 'udise' ? 'bg-amber-500 text-slate-950' : 'text-slate-400'}`}
              >
                EVV + UDISE से
              </button>
              <button
                type="button"
                onClick={() => { setResetVerifyMethod('gmail'); setResetError(null); }}
                className={`py-1.5 rounded-lg font-bold cursor-pointer ${resetVerifyMethod === 'gmail' ? 'bg-amber-500 text-slate-950' : 'text-slate-400'}`}
              >
                Gmail सत्यापन से
              </button>
            </div>

            {resetError && (
              <div className="mb-3 p-2.5 bg-rose-500/15 border border-rose-500/40 rounded-xl text-rose-200 text-xs">{resetError}</div>
            )}
            {resetSuccessMsg && (
              <div className="mb-3 p-2.5 bg-emerald-500/15 border border-emerald-500/40 rounded-xl text-emerald-200 text-xs">{resetSuccessMsg}</div>
            )}

            <form onSubmit={handleResetSubmit} className="space-y-3 text-xs">
              <input
                type="text"
                maxLength={6}
                value={resetEvvId}
                onChange={e => setResetEvvId(e.target.value.replace(/\D/g, ''))}
                placeholder="6-अंक EVV ID"
                required={resetVerifyMethod === 'udise'}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white font-mono outline-none"
              />
              <input
                type="text"
                maxLength={11}
                value={resetUdise}
                onChange={e => setResetUdise(e.target.value.replace(/\D/g, ''))}
                placeholder="11-अंक UDISE कोड"
                required={resetVerifyMethod === 'udise'}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white font-mono outline-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type={showMpin ? 'text' : 'password'}
                  maxLength={4}
                  value={resetNewMpin}
                  onChange={e => setResetNewMpin(e.target.value.replace(/\D/g, ''))}
                  placeholder="नया 4-अंक MPIN"
                  required
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white font-mono text-center outline-none"
                />
                <input
                  type={showMpin ? 'text' : 'password'}
                  maxLength={4}
                  value={resetConfirmMpin}
                  onChange={e => setResetConfirmMpin(e.target.value.replace(/\D/g, ''))}
                  placeholder="MPIN पुष्टि"
                  required
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white font-mono text-center outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl cursor-pointer"
              >
                {resetVerifyMethod === 'gmail' ? 'Gmail सत्यापित कर नया MPIN सेट करें' : 'नया MPIN सहेजें'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
