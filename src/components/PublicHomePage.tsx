import { toBrowserPath, assetUrl } from '../lib/basePath';
import React, { useState } from 'react';
import {
  Languages,
  BookOpen,
  Mic,
  Scan,
  ShieldCheck,
  GraduationCap,
  ArrowRight,
  Lock,
  FileSpreadsheet,
  Globe,
  CheckCircle2,
  Mail,
  Sparkles
} from 'lucide-react';

interface PublicHomePageProps {
  onOpenLogin: (initialTab?: 'google' | 'evv_login' | 'register') => void;
  onNavigate: (path: '/' | '/privacy-policy' | '/terms-of-service' | '/login') => void;
}

const PUBLIC_TRANSLATION_SAMPLES = [
  {
    category: 'Classroom Greeting',
    hindi: 'आपका नाम क्या है?',
    santaliDeva: 'आमाक् ञुतुम चेत् काना?',
    santaliOlChiki: 'ᱟᱢᱟᱜ ᱧᱩᱛᱩᱢ ᱪᱮᱫ ᱠᱟᱱᱟ?',
    ruleNote: "Pandit Doman Sahu 'Sameer' Utrahi Standard — Genitive pronoun '-क्' (आमाक्) & checked stop 'त्' (चेत्)."
  },
  {
    category: 'Daily Conversation',
    hindi: 'मैं विद्यालय जा रहा हूँ।',
    santaliDeva: 'इञ् दो आसड़ा तेञ् चालाक् काना।',
    santaliOlChiki: 'ᱤᱧ ᱫᱚ ᱟᱥᱲᱟ ᱛᱮᱧ ᱪᱟᱞᱟᱜ ᱠᱟᱱᱟ ᱾',
    ruleNote: 'Checked consonant ending (चालाक्) with clear subject agreement marker (-ञ्).'
  },
  {
    category: 'Intervocalic Sandhi',
    hindi: 'वह घर जाएगा।',
    santaliDeva: 'उनी ओड़ाक् ते चालागाए।',
    santaliOlChiki: 'ᱩᱱᱤ ᱚᱲᱟᱜ ᱛᱮ ᱪᱟᱞᱟᱜᱟᱭ ᱾',
    ruleNote: 'Checked क् + vowel suffix -आ voices cleanly into ग (चालाक् + आ -> चालागाए).'
  },
  {
    category: 'Inanimate Genitive',
    hindi: 'नदी का पानी साफ है।',
    santaliDeva: 'गाडा रेयाक् दाक् साफ गेया।',
    santaliOlChiki: 'ᱜᱟᱰᱟ ᱨᱮᱭᱟᱜ ᱫᱟᱜ ᱥᱟᱯᱷ ᱜᱮᱭᱟ ᱾',
    ruleNote: 'Inanimate genitive postposition रेयाक् + checked stop दाक् (water).'
  }
];

export const PublicHomePage: React.FC<PublicHomePageProps> = ({ onOpenLogin, onNavigate }) => {
  const [selectedSampleIdx, setSelectedSampleIdx] = useState(0);
  const currentSample = PUBLIC_TRANSLATION_SAMPLES[selectedSampleIdx];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans flex flex-col">
      {/* Top Public Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-emerald-500/20 bg-slate-950/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full ring-2 ring-amber-400/60 overflow-hidden bg-slate-900 shrink-0 flex items-center justify-center">
              <img
                src={assetUrl('/jharkhand-govt-logo.png')}
                alt="Government of Jharkhand Emblem"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <div className="text-base sm:text-lg font-extrabold tracking-tight text-white truncate">
                BHASHA DEEP-Neo
              </div>
              <div className="text-[10.5px] text-emerald-300/90 font-medium truncate">
                भाषा दीप • Dumka District Administration (DEEP)
              </div>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-xs font-semibold text-slate-300">
            <a href="#features" className="hover:text-emerald-300 transition-colors">Features</a>
            <a href="#preview" className="hover:text-emerald-300 transition-colors">Language Engine</a>
            <a href="#google-data" className="hover:text-emerald-300 transition-colors">Data &amp; Privacy</a>
            <a
              href={toBrowserPath('/privacy-policy')}
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/privacy-policy');
              }}
              className="hover:text-emerald-300 transition-colors"
            >
              Privacy Policy
            </a>
            <a
              href={toBrowserPath('/terms-of-service')}
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/terms-of-service');
              }}
              className="hover:text-emerald-300 transition-colors"
            >
              Terms
            </a>
          </nav>

          <button
            type="button"
            onClick={() => onOpenLogin('evv_login')}
            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm transition-all shadow-lg shadow-emerald-500/20 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <span>Sign In</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Hero Section (Public, No Login Required) */}
      <section className="relative overflow-hidden border-b border-slate-800/80">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-emerald-600/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 relative z-10">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold mb-4">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>An Initiative of Dumka District Administration under DEEP • NEP 2020</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-tight">
              BHASHA DEEP-Neo
            </h1>
            <p className="text-lg sm:text-xl font-semibold text-amber-300/95 mt-2">
              Santali–Hindi–English Language Intelligence Engine (भाषा दीप)
            </p>
            <p className="text-sm sm:text-base text-slate-300 mt-4 leading-relaxed">
              <strong>BHASHA DEEP-Neo</strong> is an official multilingual education and translation platform built for teachers, students, and researchers across Jharkhand. It delivers real-time Hindi ↔ Santali translation in both <strong>Devanagari</strong> and <strong>Ol Chiki (ᱚᱞ ᱪᱤᱠᱤ)</strong> scripts following Pandit Doman Sahu &apos;Sameer&apos; Utrahi grammar rules, an offline 16,600+ entry semantic dictionary, live voice bridging, and textbook OCR digitization.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onOpenLogin('evv_login')}
                className="px-6 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-all shadow-xl shadow-emerald-500/20 inline-flex items-center gap-2 cursor-pointer"
              >
                <span>Open Portal / Sign In</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onOpenLogin('register')}
                className="px-5 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-100 font-semibold text-sm transition-all cursor-pointer"
              >
                New User Registration
              </button>
              <a
                href={toBrowserPath('/privacy-policy')}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/privacy-policy');
                }}
                className="px-4 py-3 rounded-2xl text-emerald-300 hover:text-emerald-200 hover:bg-emerald-500/10 text-sm font-semibold transition-all"
              >
                Read Privacy Policy
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Public Feature Overview */}
      <section id="features" className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 w-full">
        <div className="mb-8">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Core Capabilities of BHASHA DEEP-Neo
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Designed to bridge classroom communication and preserve authentic Santali linguistics without barriers.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-emerald-500/40 transition-colors">
            <Languages className="w-6 h-6 text-emerald-400 mb-3" />
            <h3 className="font-bold text-white text-base mb-1.5">Utrahi Grammar Translator</h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Deterministic &amp; AI-assisted Hindi ↔ Santali translation in Devanagari and Ol Chiki, enforcing Pandit Doman Sahu &apos;Sameer&apos; checked consonants, sandhi voicing, and verb coordination.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-emerald-500/40 transition-colors">
            <BookOpen className="w-6 h-6 text-amber-400 mb-3" />
            <h3 className="font-bold text-white text-base mb-1.5">16,600+ Offline Dictionary</h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              IndexedDB-backed 0ms semantic search across curated Santali, Hindi, and English lemmas, idioms, administrative terms, and NCERT Bhasha Sangam expressions.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-emerald-500/40 transition-colors">
            <Mic className="w-6 h-6 text-cyan-400 mb-3" />
            <h3 className="font-bold text-white text-base mb-1.5">Bhasha Setu Voice Bridge &amp; TTS</h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Two-way spoken conversation translator and natural Indic text-to-speech playback helping educators and families converse seamlessly in classrooms.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-emerald-500/40 transition-colors">
            <Scan className="w-6 h-6 text-emerald-400 mb-3" />
            <h3 className="font-bold text-white text-base mb-1.5">Textbook OCR &amp; Web Reader</h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Extract text directly from printed school textbooks or web articles and convert them instantly into Santali Devanagari or Ol Chiki study materials.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-emerald-500/40 transition-colors">
            <GraduationCap className="w-6 h-6 text-amber-400 mb-3" />
            <h3 className="font-bold text-white text-base mb-1.5">NEP 2020 Education Hub</h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Structured mother-tongue learning modules, interactive phonetic virtual keyboard, and curriculum-aligned classroom resources for primary and secondary schools.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-emerald-500/40 transition-colors">
            <FileSpreadsheet className="w-6 h-6 text-cyan-400 mb-3" />
            <h3 className="font-bold text-white text-base mb-1.5">Google Sheets User Registry</h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Authorized district administrators can synchronize user email registration requests with their own Google Sheet for transparent TRUE/FALSE approval tracking.
            </p>
          </div>
        </div>
      </section>

      {/* Public Read-Only Sample Showcase (No Login Required) */}
      <section id="preview" className="bg-slate-900/50 border-y border-slate-800/80 py-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300 uppercase tracking-wider mb-1">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Public Linguistic Preview</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-white">
                Dual-Script Santali Utrahi Standard Examples
              </h2>
            </div>
            <div className="flex flex-wrap gap-2">
              {PUBLIC_TRANSLATION_SAMPLES.map((sample, idx) => (
                <button
                  key={sample.category}
                  type="button"
                  onClick={() => setSelectedSampleIdx(idx)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    idx === selectedSampleIdx
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {sample.category}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-5 rounded-2xl bg-slate-950/90 border border-slate-800">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">Hindi (हिन्दी)</div>
              <p className="text-lg font-bold text-white">{currentSample.hindi}</p>
            </div>
            <div className="p-5 rounded-2xl bg-slate-950/90 border border-emerald-500/30">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 mb-2">Santali (Devanagari — Utrahi)</div>
              <p className="text-lg font-bold text-emerald-200">{currentSample.santaliDeva}</p>
            </div>
            <div className="p-5 rounded-2xl bg-slate-950/90 border border-amber-500/30">
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-400 mb-2">Santali (Ol Chiki — ᱚᱞ ᱪᱤᱠᱤ)</div>
              <p className="text-lg font-bold text-amber-200">{currentSample.santaliOlChiki}</p>
            </div>
          </div>
          <p className="text-xs text-slate-400 mt-3">
            <strong className="text-slate-200">Grammar Note:</strong> {currentSample.ruleNote}
          </p>
        </div>
      </section>

      {/* Transparent Google User Data & Permissions Disclosure */}
      <section id="google-data" className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 w-full">
        <div className="rounded-3xl bg-slate-900/90 border border-emerald-500/25 p-6 sm:p-8 shadow-xl">
          <div className="flex items-start gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-white">
                How BHASHA DEEP-Neo Uses Google Account &amp; Workspace Permissions
              </h2>
              <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
                Full transparency for educators, administrators, and Google OAuth security reviewers.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm text-slate-300 mt-4">
            <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-2">
              <div className="font-bold text-white flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Google Sign-In Authentication</span>
              </div>
              <p className="leading-relaxed">
                Uses your Google name, email, and profile picture strictly to sign you into <strong>BHASHA DEEP-Neo</strong> and verify your approved educator or administrator status.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-2">
              <div className="font-bold text-white flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Optional Google Sheets &amp; Drive Access</span>
              </div>
              <p className="leading-relaxed">
                Requested only when an admin clicks to sync the <strong>&quot;Bhasha Deep Teacher Registry &amp; Approvals&quot;</strong> spreadsheet or when an educator imports vocabulary notes via Notebook Pipeline. Access tokens remain strictly in browser memory.
              </p>
            </div>
          </div>

          <p className="text-xs text-slate-400 mt-5 leading-relaxed">
            <strong>Limited Use Compliance:</strong> BHASHA DEEP-Neo&apos;s use and transfer of information received from Google APIs strictly adheres to the{' '}
            <a
              href="https://developers.google.com/terms/api-services-user-data-policy"
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-400 hover:underline"
            >
              Google API Services User Data Policy
            </a>
            , including the Limited Use requirements. We never sell user data or use Google Workspace data to train generalized AI models. Read full details in our{' '}
            <a
              href={toBrowserPath('/privacy-policy')}
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/privacy-policy');
              }}
              className="text-emerald-400 font-semibold hover:underline"
            >
              Privacy Policy
            </a>.
          </p>
        </div>
      </section>

      {/* Public Footer */}
      <footer className="mt-auto border-t border-slate-800 bg-slate-950 py-8 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <div className="text-center sm:text-left">
            <div className="font-bold text-white text-sm">BHASHA DEEP-Neo (भाषा दीप)</div>
            <div className="mt-0.5">An initiative of Dumka District Administration under DEEP • Jharkhand, India</div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 font-semibold">
            <a
              href={toBrowserPath('/privacy-policy')}
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/privacy-policy');
              }}
              className="text-emerald-400 hover:underline"
            >
              Privacy Policy
            </a>
            <a
              href={toBrowserPath('/terms-of-service')}
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/terms-of-service');
              }}
              className="text-emerald-400 hover:underline"
            >
              Terms of Service
            </a>
            <a
              href="mailto:pranav19.inteal5@gmail.com"
              className="text-slate-300 hover:text-white inline-flex items-center gap-1"
            >
              <Mail className="w-3.5 h-3.5 text-emerald-400" />
              <span>pranav19.inteal5@gmail.com</span>
            </a>
            <button
              type="button"
              onClick={() => onOpenLogin('evv_login')}
              className="text-amber-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Teacher Portal Login</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
