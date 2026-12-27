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
  Mail
} from 'lucide-react';

interface PublicHomePageProps {
  onOpenLogin: (initialTab?: 'google' | 'evv_login' | 'register') => void;
  onNavigate: (path: '/' | '/privacy-policy' | '/terms-of-service' | '/login') => void;
}

const PUBLIC_TRANSLATION_SAMPLES = [
  {
    category: 'Classroom greeting',
    hindi: 'आपका नाम क्या है?',
    santaliDeva: 'आमाक् ञुतुम चेत् काना?',
    santaliOlChiki: 'ᱟᱢᱟᱜ ᱧᱩᱛᱩᱢ ᱪᱮᱫ ᱠᱟᱱᱟ?',
    ruleNote: "Pandit Doman Sahu 'Sameer' Utrahi Standard — genitive pronoun '-क्' (आमाक्) and checked stop 'त्' (चेत्)."
  },
  {
    category: 'Daily conversation',
    hindi: 'मैं विद्यालय जा रहा हूँ।',
    santaliDeva: 'इञ् दो आसड़ा तेञ् चालाक् काना।',
    santaliOlChiki: 'ᱤᱧ ᱫᱚ ᱟᱥᱲᱟ ᱛᱮᱧ ᱪᱟᱞᱟᱜ ᱠᱟᱱᱟ ᱾',
    ruleNote: 'Checked consonant ending (चालाक्) with a clear subject-agreement marker (-ञ्).'
  },
  {
    category: 'Intervocalic sandhi',
    hindi: 'वह घर जाएगा।',
    santaliDeva: 'उनी ओड़ाक् ते चालागाए।',
    santaliOlChiki: 'ᱩᱱᱤ ᱚᱲᱟᱜ ᱛᱮ ᱪᱟᱞᱟᱜᱟᱭ ᱾',
    ruleNote: 'Checked क् plus vowel suffix -आ voices cleanly into ग (चालाक् + आ → चालागाए).'
  },
  {
    category: 'Inanimate genitive',
    hindi: 'नदी का पानी साफ है।',
    santaliDeva: 'गाडा रेयाक् दाक् साफ गेया।',
    santaliOlChiki: 'ᱜᱟᱰᱟ ᱨᱮᱭᱟᱜ ᱫᱟᱜ ᱥᱟᱯᱷ ᱜᱮᱭᱟ ᱾',
    ruleNote: 'Inanimate genitive postposition रेयाक् with checked stop दाक् (water).'
  }
];

const CAPABILITIES = [
  {
    icon: Languages,
    tone: 'laterite' as const,
    title: 'Utrahi grammar translator',
    body: "Deterministic and AI-assisted Hindi ↔ Santali translation in Devanagari and Ol Chiki, enforcing Pandit Doman Sahu 'Sameer' checked consonants, sandhi voicing, and verb coordination."
  },
  {
    icon: BookOpen,
    tone: 'mahua' as const,
    title: '16,600+ offline dictionary',
    body: 'IndexedDB-backed, zero-latency search across curated Santali, Hindi, and English lemmas, idioms, administrative terms, and NCERT Bhasha Sangam expressions.'
  },
  {
    icon: Mic,
    tone: 'sal' as const,
    title: 'Bhasha Setu voice bridge & TTS',
    body: 'Two-way spoken conversation translation and natural Indic text-to-speech, helping educators and families converse in the classroom without a shared language.'
  },
  {
    icon: Scan,
    tone: 'laterite' as const,
    title: 'Textbook OCR & web reader',
    body: 'Extract text straight from printed school textbooks or web articles and convert it instantly into Santali Devanagari or Ol Chiki study material.'
  },
  {
    icon: GraduationCap,
    tone: 'mahua' as const,
    title: 'NEP 2020 education hub',
    body: 'Structured mother-tongue learning modules, an interactive phonetic virtual keyboard, and curriculum-aligned resources for primary and secondary schools.'
  },
  {
    icon: FileSpreadsheet,
    tone: 'sal' as const,
    title: 'Google Sheets user registry',
    body: 'Authorized district administrators synchronize user registration requests with their own Google Sheet for transparent, auditable approval tracking.'
  }
];

const TONE_CLASSES: Record<'laterite' | 'mahua' | 'sal', { text: string; bg: string; border: string }> = {
  laterite: { text: 'text-[var(--bd-laterite)]', bg: 'bg-[var(--bd-laterite-soft)]', border: 'border-[var(--bd-laterite)]' },
  mahua: { text: 'text-[var(--bd-mahua)]', bg: 'bg-[var(--bd-mahua-soft)]', border: 'border-[var(--bd-mahua)]' },
  sal: { text: 'text-[var(--bd-sal)]', bg: 'bg-[var(--bd-sal-soft)]', border: 'border-[var(--bd-sal)]' }
};

/** A single comb-scraped wave — the wide-toothed-comb texture Sohrai muralists
 *  drag through wet mud plaster. Used once, consistently, as the seam between
 *  sections instead of a decorative gradient blur. */
const CombDivider: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    className={`w-full block ${className}`}
    viewBox="0 0 400 20"
    preserveAspectRatio="none"
    height="20"
    aria-hidden="true"
  >
    {[0, 1, 2, 3, 4].map((row) => (
      <path
        key={row}
        d="M0,10 Q 12.5,2 25,10 T 50,10 T 75,10 T 100,10 T 125,10 T 150,10 T 175,10 T 200,10 T 225,10 T 250,10 T 275,10 T 300,10 T 325,10 T 350,10 T 375,10 T 400,10"
        fill="none"
        stroke="var(--bd-paper)"
        strokeWidth="1"
        opacity={0.22 - row * 0.03}
        transform={`translate(0, ${(row - 2) * 3})`}
      />
    ))}
  </svg>
);

export const PublicHomePage: React.FC<PublicHomePageProps> = ({ onOpenLogin, onNavigate }) => {
  const [selectedSampleIdx, setSelectedSampleIdx] = useState(0);
  const currentSample = PUBLIC_TRANSLATION_SAMPLES[selectedSampleIdx];

  return (
    <div className="bd-landing min-h-screen text-[var(--bd-text)] flex flex-col">
      {/* Top Public Navigation Bar */}
      <header className="sticky top-0 z-40 bg-[var(--bd-ink)]/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full ring-1 ring-[var(--bd-mahua)]/70 overflow-hidden bg-[var(--bd-panel)] shrink-0 flex items-center justify-center">
              <img
                src={assetUrl('/jharkhand-govt-logo.png')}
                alt="Government of Jharkhand Emblem"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <div className="bd-slab text-base sm:text-lg font-semibold tracking-tight truncate">
                Bhasha Deep-Neo
              </div>
              <div className="text-[10.5px] text-[var(--bd-muted)] font-medium truncate">
                भाषा दीप · Dumka District Administration (DEEP)
              </div>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-[var(--bd-muted)]">
            <a href="#features" className="hover:text-[var(--bd-text)] transition-colors">Features</a>
            <a href="#preview" className="hover:text-[var(--bd-text)] transition-colors">Language engine</a>
            <a href="#google-data" className="hover:text-[var(--bd-text)] transition-colors">Data &amp; privacy</a>
            <a
              href={toBrowserPath('/privacy-policy')}
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/privacy-policy');
              }}
              className="hover:text-[var(--bd-text)] transition-colors"
            >
              Privacy policy
            </a>
            <a
              href={toBrowserPath('/terms-of-service')}
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/terms-of-service');
              }}
              className="hover:text-[var(--bd-text)] transition-colors"
            >
              Terms
            </a>
          </nav>

          <button
            type="button"
            onClick={() => onOpenLogin('evv_login')}
            className="px-4 py-2 rounded-full bg-[var(--bd-laterite)] hover:bg-[#a8431f] text-[var(--bd-paper)] font-semibold text-xs sm:text-sm transition-colors inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <span>Sign in</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <CombDivider />
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20 relative z-10 grid lg:grid-cols-[1.05fr_0.95fr] gap-10 items-center">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[var(--bd-line-strong)] text-[var(--bd-muted)] text-xs font-medium mb-5">
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--bd-sal)]" />
              <span>An initiative of Dumka District Administration · NEP 2020</span>
            </div>

            <h1 className="bd-slab text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.05]">
              Bhasha Deep-Neo
            </h1>
            <p className="bd-deva text-xl sm:text-2xl text-[var(--bd-mahua)] mt-3 leading-snug">
              सांताली–हिन्दी–अंग्रेज़ी भाषा बुद्धि इंजन <span className="bd-olchiki">(ᱵᱷᱟᱥᱟ ᱫᱤᱯ)</span>
            </p>
            <p className="text-[15px] sm:text-base text-[var(--bd-muted)] mt-5 leading-relaxed max-w-[58ch]">
              <strong className="text-[var(--bd-text)]">Bhasha Deep-Neo</strong> is an official multilingual education and translation platform built for teachers, students, and researchers across Jharkhand. It delivers real-time Hindi ↔ Santali translation in both <strong className="text-[var(--bd-text)]">Devanagari</strong> and <strong className="text-[var(--bd-text)]">Ol Chiki</strong> script, following Pandit Doman Sahu 'Sameer' Utrahi grammar rules, an offline 16,600+ entry semantic dictionary, live voice bridging, and textbook OCR digitization.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onOpenLogin('evv_login')}
                className="px-6 py-3 rounded-full bg-[var(--bd-laterite)] hover:bg-[#a8431f] text-[var(--bd-paper)] font-semibold text-sm transition-colors inline-flex items-center gap-2 cursor-pointer"
              >
                <span>Open portal / sign in</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onOpenLogin('register')}
                className="px-5 py-3 rounded-full border border-[var(--bd-line-strong)] hover:border-[var(--bd-paper)] text-[var(--bd-text)] font-medium text-sm transition-colors cursor-pointer"
              >
                New user registration
              </button>
              <a
                href={toBrowserPath('/privacy-policy')}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/privacy-policy');
                }}
                className="px-3 py-3 text-[var(--bd-sal)] hover:text-[var(--bd-text)] text-sm font-medium transition-colors"
              >
                Read privacy policy
              </a>
            </div>
          </div>

          {/* Hero glyph — the script's own name, carved large, as the page's single bold gesture */}
          <div className="hidden lg:flex justify-center items-center relative h-full min-h-[320px]" aria-hidden="true">
            <div
              className="bd-hero-glyph bd-olchiki text-[20rem] leading-none text-transparent select-none whitespace-nowrap"
              style={{ WebkitTextStroke: '1.5px var(--bd-line-strong)' }}
            >
              ᱚᱞ
            </div>
          </div>
        </div>
        <CombDivider />
      </section>

      {/* Capabilities — alternating rows, not identical cards */}
      <section id="features" className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20 w-full">
        <div className="max-w-xl mb-10">
          <h2 className="bd-slab text-2xl sm:text-3xl font-semibold tracking-tight">
            What Bhasha Deep-Neo does
          </h2>
          <p className="text-sm text-[var(--bd-muted)] mt-2 leading-relaxed">
            Built to bridge classroom communication and preserve authentic Santali linguistics, without barriers.
          </p>
        </div>

        <div className="grid md:grid-cols-2 border-t border-[var(--bd-line)]">
          {CAPABILITIES.map((cap) => {
            const Icon = cap.icon;
            const tone = TONE_CLASSES[cap.tone];
            return (
              <div
                key={cap.title}
                className={`p-6 sm:p-7 border-b border-[var(--bd-line)] md:odd:border-r flex gap-4 items-start`}
              >
                <div className={`w-10 h-10 rounded-md border ${tone.border}/50 ${tone.bg} flex items-center justify-center shrink-0`}>
                  <Icon className={`w-5 h-5 ${tone.text}`} />
                </div>
                <div>
                  <h3 className="font-semibold text-[var(--bd-text)] text-base mb-1.5">{cap.title}</h3>
                  <p className="text-[13.5px] sm:text-sm text-[var(--bd-muted)] leading-relaxed">{cap.body}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <CombDivider className="max-w-6xl mx-auto px-4 sm:px-6" />

      {/* Dual-script showcase */}
      <section id="preview" className="bg-[var(--bd-panel)] py-14 sm:py-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-5 mb-7">
            <div>
              <h2 className="bd-slab text-xl sm:text-2xl font-semibold">
                Dual-script Santali, the Utrahi standard
              </h2>
              <p className="text-sm text-[var(--bd-muted)] mt-1.5">
                Public examples — no sign-in required to read them.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {PUBLIC_TRANSLATION_SAMPLES.map((sample, idx) => (
                <button
                  key={sample.category}
                  type="button"
                  onClick={() => setSelectedSampleIdx(idx)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer border ${
                    idx === selectedSampleIdx
                      ? 'bg-[var(--bd-laterite)] border-[var(--bd-laterite)] text-[var(--bd-paper)]'
                      : 'border-[var(--bd-line-strong)] text-[var(--bd-muted)] hover:text-[var(--bd-text)]'
                  }`}
                >
                  {sample.category}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-5 rounded-lg bg-[var(--bd-ink)] border-t-2 border-[var(--bd-line-strong)]">
              <div className="text-[11px] font-semibold text-[var(--bd-muted)] mb-2">Hindi · हिन्दी</div>
              <p className="bd-deva text-lg font-medium">{currentSample.hindi}</p>
            </div>
            <div className="p-5 rounded-lg bg-[var(--bd-ink)] border-t-2 border-[var(--bd-mahua)]">
              <div className="text-[11px] font-semibold text-[var(--bd-mahua)] mb-2">Santali · Devanagari (Utrahi)</div>
              <p className="bd-deva text-lg font-medium text-[var(--bd-mahua)]">{currentSample.santaliDeva}</p>
            </div>
            <div className="p-5 rounded-lg bg-[var(--bd-ink)] border-t-2 border-[var(--bd-laterite)]">
              <div className="text-[11px] font-semibold text-[var(--bd-laterite)] mb-2">Santali · Ol Chiki (ᱚᱞ ᱪᱤᱠᱤ)</div>
              <p className="bd-olchiki text-lg font-medium text-[var(--bd-laterite)]">{currentSample.santaliOlChiki}</p>
            </div>
          </div>
          <p className="text-xs text-[var(--bd-muted)] mt-4 leading-relaxed">
            <strong className="text-[var(--bd-text)]">Grammar note —</strong> {currentSample.ruleNote}
          </p>
        </div>
      </section>

      {/* Google account & data transparency */}
      <section id="google-data" className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20 w-full">
        <div className="rounded-xl border border-[var(--bd-line)] p-6 sm:p-8">
          <div className="flex items-start gap-3 mb-5">
            <div className="w-10 h-10 rounded-md bg-[var(--bd-sal-soft)] border border-[var(--bd-sal)]/40 flex items-center justify-center text-[var(--bd-sal)] shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="bd-slab text-xl font-semibold">
                How Bhasha Deep-Neo uses your Google account
              </h2>
              <p className="text-sm text-[var(--bd-muted)] mt-1">
                Full transparency for educators, administrators, and Google OAuth security reviewers.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-[var(--bd-muted)] mt-4">
            <div className="p-4 rounded-lg bg-[var(--bd-panel)] border border-[var(--bd-line)] space-y-2">
              <div className="font-semibold text-[var(--bd-text)] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[var(--bd-sal)] shrink-0" />
                <span>Google sign-in authentication</span>
              </div>
              <p className="leading-relaxed">
                Uses your Google name, email, and profile picture strictly to sign you into <strong className="text-[var(--bd-text)]">Bhasha Deep-Neo</strong> and verify your approved educator or administrator status.
              </p>
            </div>

            <div className="p-4 rounded-lg bg-[var(--bd-panel)] border border-[var(--bd-line)] space-y-2">
              <div className="font-semibold text-[var(--bd-text)] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[var(--bd-sal)] shrink-0" />
                <span>Optional Google Sheets &amp; Drive access</span>
              </div>
              <p className="leading-relaxed">
                Requested only when an admin syncs the <strong className="text-[var(--bd-text)]">"Bhasha Deep Teacher Registry &amp; Approvals"</strong> spreadsheet, or when an educator imports vocabulary notes through the Notebook Pipeline. Access tokens stay in browser memory only.
              </p>
            </div>
          </div>

          <p className="text-xs text-[var(--bd-muted)] mt-6 leading-relaxed">
            <strong className="text-[var(--bd-text)]">Limited use compliance —</strong> Bhasha Deep-Neo's use and transfer of information received from Google APIs strictly adheres to the{' '}
            <a
              href="https://developers.google.com/terms/api-services-user-data-policy"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--bd-mahua)] hover:underline"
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
              className="text-[var(--bd-mahua)] font-semibold hover:underline"
            >
              Privacy Policy
            </a>.
          </p>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-[var(--bd-line)] py-8 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--bd-muted)]">
          <div className="text-center sm:text-left">
            <div className="bd-slab font-semibold text-[var(--bd-text)] text-sm">Bhasha Deep-Neo (भाषा दीप)</div>
            <div className="mt-0.5">An initiative of Dumka District Administration under DEEP · Jharkhand, India</div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 font-medium">
            <a
              href={toBrowserPath('/privacy-policy')}
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/privacy-policy');
              }}
              className="hover:text-[var(--bd-text)] hover:underline"
            >
              Privacy policy
            </a>
            <a
              href={toBrowserPath('/terms-of-service')}
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/terms-of-service');
              }}
              className="hover:text-[var(--bd-text)] hover:underline"
            >
              Terms of service
            </a>
            <a
              href="mailto:pranav19.inteal5@gmail.com"
              className="hover:text-[var(--bd-text)] inline-flex items-center gap-1"
            >
              <Mail className="w-3.5 h-3.5 text-[var(--bd-mahua)]" />
              <span>pranav19.inteal5@gmail.com</span>
            </a>
            <button
              type="button"
              onClick={() => onOpenLogin('evv_login')}
              className="hover:text-[var(--bd-text)] inline-flex items-center gap-1 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-[var(--bd-mahua)]" />
              <span>Teacher portal login</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
