import React from 'react';
import { ArrowLeft, ShieldCheck, FileText, Lock, Mail, ExternalLink } from 'lucide-react';

interface LegalPageProps {
  onNavigate: (path: '/' | '/privacy-policy' | '/terms-of-service' | '/login') => void;
}

const LegalHeader: React.FC<LegalPageProps & { active: 'privacy' | 'terms' }> = ({ onNavigate, active }) => (
  <header className="sticky top-0 z-30 border-b border-emerald-500/20 bg-slate-950/95 backdrop-blur-md">
    <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
      <button
        type="button"
        onClick={() => onNavigate('/')}
        className="flex items-center gap-2.5 text-left group cursor-pointer"
      >
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-emerald-500 flex items-center justify-center font-black text-slate-950 text-lg shadow-md">
          ᱫ
        </div>
        <div>
          <div className="font-extrabold text-white text-base tracking-tight group-hover:text-emerald-300 transition-colors">
            BHASHA DEEP-Neo
          </div>
          <div className="text-[10px] text-slate-400 font-medium">भाषा दीप • Santali Language Intelligence</div>
        </div>
      </button>

      <nav className="flex items-center gap-2 sm:gap-4 text-xs sm:text-sm font-semibold">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="text-slate-300 hover:text-emerald-300 transition-colors inline-flex items-center gap-1 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Home</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('/privacy-policy')}
          className={`transition-colors cursor-pointer ${active === 'privacy' ? 'text-emerald-400 underline underline-offset-4' : 'text-slate-300 hover:text-emerald-300'}`}
        >
          Privacy Policy
        </button>
        <button
          type="button"
          onClick={() => onNavigate('/terms-of-service')}
          className={`transition-colors cursor-pointer ${active === 'terms' ? 'text-emerald-400 underline underline-offset-4' : 'text-slate-300 hover:text-emerald-300'}`}
        >
          Terms
        </button>
      </nav>
    </div>
  </header>
);

export const PrivacyPolicyPage: React.FC<LegalPageProps> = ({ onNavigate }) => {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 font-sans">
      <LegalHeader onNavigate={onNavigate} active="privacy" />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <article className="bg-slate-900/90 border border-emerald-500/25 rounded-3xl p-6 sm:p-10 shadow-2xl space-y-6">
          <div className="border-b border-slate-800 pb-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold mb-3">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Official Privacy Policy &amp; Google API Compliance</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Privacy Policy — BHASHA DEEP-Neo
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-3 leading-relaxed">
              <strong className="text-slate-200">Application Name:</strong> BHASHA DEEP-Neo (भाषा दीप)<br />
              <strong className="text-slate-200">Operator:</strong> Dumka District Administration Educational Initiative (DEEP), Jharkhand, India<br />
              <strong className="text-slate-200">Effective Date:</strong> November 1, 2026 &nbsp;|&nbsp; <strong className="text-slate-200">Last Updated:</strong> November 19, 2026<br />
              <strong className="text-slate-200">Contact:</strong>{' '}
              <a href="mailto:pranav19.inteal5@gmail.com" className="text-emerald-400 hover:underline">
                pranav19.inteal5@gmail.com
              </a>
            </p>
          </div>

          <p className="text-sm text-slate-300 leading-relaxed">
            This Privacy Policy describes how <strong>BHASHA DEEP-Neo</strong> collects, uses, stores, protects, and handles personal information and Google user data across our translation engine, Santali-Hindi semantic dictionary, voice assistant, textbook OCR scanner, and institutional teacher registration portal.
          </p>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-emerald-400 border-b border-slate-800 pb-2">
              1. Information We Collect
            </h2>
            <ul className="list-disc pl-5 space-y-2 text-sm text-slate-300">
              <li>
                <strong className="text-white">Google Account Information:</strong> Name, email address, Google UID, and profile photo obtained via Google Sign-In (Firebase Authentication) solely to identify authenticated educators and administrators.
              </li>
              <li>
                <strong className="text-white">Teacher &amp; School Registration Data:</strong> 6-digit EVV ID, 11-digit school UDISE code, full name, school name, optional email/mobile, and a 4-digit security MPIN (stored exclusively as salted cryptographic hashes via <code>scrypt</code>).
              </li>
              <li>
                <strong className="text-white">Translation, Speech &amp; OCR Inputs:</strong> Text queries, microphone audio clips (only when explicitly activated), and uploaded textbook images are processed transiently solely to generate the requested linguistic output.
              </li>
              <li>
                <strong className="text-white">Local Browser Storage (IndexedDB / LocalStorage):</strong> Stores the offline Santali-Hindi vocabulary index (16,600+ entries) and display theme preferences locally on your device.
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-emerald-400 border-b border-slate-800 pb-2">
              2. Google Workspace API Scopes &amp; Exact Usage
            </h2>
            <p className="text-sm text-slate-300">
              <strong>BHASHA DEEP-Neo</strong> requests Google Workspace API access only when an authorized administrator or educator explicitly clicks to synchronize the Teacher Registry or import educational vocabulary files:
            </p>
            <div className="overflow-x-auto rounded-xl border border-slate-800">
              <table className="w-full text-left text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-950 text-slate-200 border-b border-slate-800">
                    <th className="p-3 font-semibold">Scope</th>
                    <th className="p-3 font-semibold">Purpose in BHASHA DEEP-Neo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 text-slate-300">
                  <tr>
                    <td className="p-3 font-mono text-amber-300 text-xs">https://www.googleapis.com/auth/spreadsheets</td>
                    <td className="p-3">Allows authorized administrators to read, add, update, and remove teacher registration/approval rows exclusively inside the app-managed spreadsheet <strong>"Bhasha Deep Teacher Registry &amp; Approvals"</strong>.</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-mono text-amber-300 text-xs">https://www.googleapis.com/auth/drive.file</td>
                    <td className="p-3">Creates and locates the app-created <strong>"Bhasha Deep Teacher Registry &amp; Approvals"</strong> spreadsheet file in Drive without accessing unrelated personal files.</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-mono text-amber-300 text-xs">
                      https://www.googleapis.com/auth/drive.readonly<br />
                      https://www.googleapis.com/auth/documents.readonly<br />
                      https://www.googleapis.com/auth/spreadsheets.readonly
                    </td>
                    <td className="p-3">Optional read-only import of user-selected Santali/Hindi glossaries or study notes inside the Notebook Pipeline feature when explicitly triggered by the user.</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-sm text-emerald-100 leading-relaxed">
              <strong className="text-emerald-300 block mb-1">Google API Services User Data Policy — Limited Use Disclosure</strong>
              BHASHA DEEP-Neo&apos;s use and transfer to any other app of information received from Google APIs will adhere to the{' '}
              <a
                href="https://developers.google.com/terms/api-services-user-data-policy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-300 underline inline-flex items-center gap-1"
              >
                Google API Services User Data Policy
                <ExternalLink className="w-3 h-3" />
              </a>
              , including the Limited Use requirements.
            </div>

            <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-300">
              <li>Google user data is <strong>never sold</strong>, rented, or used for advertising.</li>
              <li>Google Workspace data is <strong>never used to train generalized AI/ML models</strong>.</li>
              <li>Workspace OAuth access tokens are cached <strong>strictly in volatile browser memory</strong> for the active session and are immediately cleared on sign-out or reload.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-emerald-400 border-b border-slate-800 pb-2">
              3. Data Security, Retention &amp; Deletion Rights
            </h2>
            <ul className="list-disc pl-5 space-y-2 text-sm text-slate-300">
              <li><strong className="text-white">Security Controls:</strong> HTTPS/TLS encryption in transit, salted <code>scrypt</code> credential hashing, HMAC-SHA256 signed admin session tokens, Firebase security rules, and server-side API rate limiting.</li>
              <li>
                <strong className="text-white">Revoke Google Access Anytime:</strong> Manage or revoke permissions at{' '}
                <a href="https://myaccount.google.com/permissions" target="_blank" rel="noopener noreferrer" className="text-emerald-400 hover:underline">
                  myaccount.google.com/permissions
                </a>.
              </li>
              <li>
                <strong className="text-white">Data Deletion Requests:</strong> Email{' '}
                <a href="mailto:pranav19.inteal5@gmail.com" className="text-emerald-400 hover:underline">
                  pranav19.inteal5@gmail.com
                </a>{' '}
                to request deletion of your teacher account and registry record (processed within 7 business days).
              </li>
            </ul>
          </section>

          <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-emerald-400" />
              <span>Contact: pranav19.inteal5@gmail.com</span>
            </span>
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold cursor-pointer transition-colors"
            >
              Open BHASHA DEEP-Neo Portal
            </button>
          </div>
        </article>
      </main>
    </div>
  );
};

export const TermsOfServicePage: React.FC<LegalPageProps> = ({ onNavigate }) => {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 font-sans">
      <LegalHeader onNavigate={onNavigate} active="terms" />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <article className="bg-slate-900/90 border border-emerald-500/25 rounded-3xl p-6 sm:p-10 shadow-2xl space-y-6">
          <div className="border-b border-slate-800 pb-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-semibold mb-3">
              <FileText className="w-3.5 h-3.5" />
              <span>Terms of Service</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Terms of Service — BHASHA DEEP-Neo
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-2">
              Effective Date: November 1, 2026 &nbsp;|&nbsp; Last Updated: November 19, 2026
            </p>
          </div>

          <p className="text-sm text-slate-300 leading-relaxed">
            By using <strong>BHASHA DEEP-Neo</strong> (भाषा दीप), an educational Santali–Hindi–English language intelligence platform developed under the Dumka District Administration DEEP initiative, you agree to the following terms:
          </p>

          <section className="space-y-2 text-sm text-slate-300">
            <h2 className="text-lg font-bold text-emerald-400">1. Educational &amp; Institutional Use</h2>
            <p>
              <strong>BHASHA DEEP-Neo</strong> supports multilingual instruction, Santali script preservation (Devanagari &amp; Ol Chiki adhering to Pandit Doman Sahu &apos;Sameer&apos; Utrahi grammar standards), semantic dictionary lookup, voice translation, and classroom OCR digitization.
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-300">
            <h2 className="text-lg font-bold text-emerald-400">2. Account Verification &amp; Security</h2>
            <p>
              Users may authenticate via Google Sign-In or institutional EVV ID / UDISE credentials. Administrative approval may be required to access full workspace features. Users are responsible for safeguarding their login credentials and 4-digit MPIN.
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-300">
            <h2 className="text-lg font-bold text-emerald-400">3. Google Workspace Data &amp; Privacy</h2>
            <p>
              Optional Google Sheets and Google Drive/Docs integrations operate strictly with explicit user consent and are governed by our{' '}
              <button
                type="button"
                onClick={() => onNavigate('/privacy-policy')}
                className="text-emerald-400 hover:underline font-semibold cursor-pointer"
              >
                Privacy Policy
              </button>
              {' '}and Google API Services User Data Policy.
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-300">
            <h2 className="text-lg font-bold text-emerald-400">4. Acceptable Use &amp; Disclaimer</h2>
            <p>
              Automated translations, voice transcriptions, and OCR outputs are provided on an &quot;as-is&quot; educational basis. Users agree not to abuse API rate limits, inject malicious payloads, or attempt unauthorized access to administrative endpoints.
            </p>
          </section>

          <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-emerald-400" />
              <span>Support: pranav19.inteal5@gmail.com</span>
            </span>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold cursor-pointer transition-colors"
            >
              Return to Home
            </button>
          </div>
        </article>
      </main>
    </div>
  );
};
