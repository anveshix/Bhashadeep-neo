import React, { useState } from 'react';
import { Volume2, Square, Sparkles, ChevronDown, ChevronUp, BookOpen, Layers } from 'lucide-react';
import { transliterateDevaToRoman } from '../lib/transliteration';

interface PhoneticGuideProps {
  text: string;
  speakText: (text: string, id: string, lang?: string) => void;
  speakingId?: string | null;
  className?: string;
  defaultOpen?: boolean;
}

interface WordBreakdown {
  original: string;
  clean: string;
  roman: string;
  syllables: string;
  linguisticFeature?: string;
}

/**
 * Syllabifies Devanagari Santali words into phonetically digestible chunks.
 */
function breakIntoSyllables(word: string): string {
  if (!word || word.length <= 2) return word;
  
  // Clean punctuation
  const clean = word.replace(/[*#_~`.,!?:;"'()\[\]{}]/g, '');
  if (!clean) return word;

  // Split Devanagari by matras/vowels
  // Devanagari Vowels & Matras regex pattern
  const matrasAndVowels = /[अआइईउऊएऐओऔािीुूेैोौ]ः?/g;
  
  const matches = Array.from(clean.matchAll(matrasAndVowels));
  if (matches.length <= 1) return clean;

  const parts: string[] = [];
  let lastIdx = 0;

  for (let i = 0; i < matches.length; i++) {
    const match = matches[i];
    const matchEnd = (match.index || 0) + match[0].length;
    
    let nextBoundary = matchEnd;
    if (i < matches.length - 1) {
      const nextMatch = matches[i + 1];
      const gapLength = (nextMatch.index || 0) - matchEnd;
      if (gapLength > 1) {
        // Leave 1 consonant with next syllable, assign rest to current
        nextBoundary = matchEnd + Math.floor(gapLength / 2);
      }
    } else {
      nextBoundary = clean.length;
    }

    parts.push(clean.substring(lastIdx, nextBoundary));
    lastIdx = nextBoundary;
  }

  if (lastIdx < clean.length) {
    if (parts.length > 0) {
      parts[parts.length - 1] += clean.substring(lastIdx);
    } else {
      parts.push(clean.substring(lastIdx));
    }
  }

  return parts.filter(Boolean).join('-');
}

/**
 * Identifies Santali phonetic characteristics in a word.
 */
function detectLinguisticFeature(word: string): string | undefined {
  if (word.includes('ः')) return 'Glottal Stop (अहत् ः)';
  if (word.includes('इञ') || word.includes('ञ')) return 'Palatal Nasal (ञ/n\')';
  if (word.includes('ङ') || word.includes('ंग')) return 'Velar Nasal (ङ/ng)';
  if (/[त्क्च्प्]\b/.test(word) || /[त्क्च्प्] /.test(word)) return 'Unreleased Stop (रोक)';
  if (/[ँं]/.test(word)) return 'Nasal Vowel (नासिक्य)';
  return undefined;
}

export function PhoneticGuide({ text, speakText, speakingId, className = '', defaultOpen = false }: PhoneticGuideProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  if (!text || text.trim().length === 0) return null;

  // Parse words
  const rawWords = text.trim().split(/\s+/);
  const wordBreakdowns: WordBreakdown[] = rawWords
    .map((w): WordBreakdown | null => {
      const clean = w.replace(/[*#_~`.,!?:;"'()\[\]{}]/g, '');
      if (!clean) return null;
      return {
        original: w,
        clean: clean,
        roman: transliterateDevaToRoman(clean),
        syllables: breakIntoSyllables(clean),
        linguisticFeature: detectLinguisticFeature(clean)
      };
    })
    .filter((w): w is WordBreakdown => w !== null)
    .slice(0, 12); // Limit to top 12 words to keep UI sleek

  return (
    <div className={`mt-3 rounded-2xl border border-cyan-500/20 bg-slate-950/80 backdrop-blur-md overflow-hidden shadow-lg transition-all ${className}`}>
      
      {/* Collapsible Header Toggle */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-4 py-2.5 flex items-center justify-between bg-gradient-to-r from-slate-900 via-cyan-950/40 to-slate-900 hover:from-slate-850 hover:to-slate-850 transition-all border-b border-cyan-500/15"
      >
        <div className="flex items-center gap-2 text-xs font-bold text-cyan-200">
          <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
          <span>Phonetic Guide & Pronunciation Breakdown (ध्वन्यात्मक मार्गदर्शिका)</span>
          <span className="text-[10px] bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 px-2 py-0.5 rounded-full font-mono">
            {wordBreakdowns.length} Words
          </span>
        </div>
        <div className="flex items-center gap-2 text-cyan-400 text-xs">
          <span className="text-[11px] font-medium text-slate-400 hidden sm:inline">
            {isOpen ? 'Collapse' : 'Expand Guide'}
          </span>
          {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </div>
      </button>

      {/* Collapsible Content Body */}
      {isOpen && (
        <div className="p-4 space-y-4 text-xs text-slate-200">
          
          {/* Word-by-Word Cards */}
          <div>
            <div className="text-[10px] uppercase font-bold text-cyan-400 tracking-wider mb-2 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-cyan-300" />
              Interactive Word & Syllable Breakdown (शब्द एवं अक्षर विच्छेद)
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {wordBreakdowns.map((wb, idx) => {
                const audioId = `pg-word-${idx}-${wb.clean}`;
                const isPlaying = speakingId === audioId;

                return (
                  <div 
                    key={idx}
                    className="p-2.5 rounded-xl bg-slate-900/90 border border-cyan-500/15 hover:border-cyan-400/40 transition-all flex flex-col justify-between gap-2 group"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        {/* Santali Text (Clickable) */}
                        <div 
                          onClick={() => speakText(wb.clean, audioId, 'hi-IN')}
                          title="Click word to hear Sarvam AI Santali Speech"
                          className="font-bold text-base text-amber-300 font-hindi cursor-pointer hover:text-amber-100 flex items-center gap-1.5"
                        >
                          <span>{wb.clean}</span>
                        </div>
                        {/* Roman Phonetic */}
                        <div className="text-[11px] font-mono text-cyan-300/90">
                          /{wb.roman}/
                        </div>
                      </div>

                      {/* Speaker Button */}
                      <button
                        type="button"
                        onClick={() => speakText(wb.clean, audioId, 'hi-IN')}
                        className={`p-1.5 rounded-lg border transition-all ${
                          isPlaying 
                            ? 'bg-rose-500/20 border-rose-400 text-rose-300 animate-pulse'
                            : 'bg-cyan-500/10 border-cyan-500/20 hover:bg-cyan-500/20 text-cyan-300'
                        }`}
                        title="Listen to word"
                      >
                        {isPlaying ? <Square className="w-3.5 h-3.5 fill-current text-rose-400" /> : <Volume2 className="w-3.5 h-3.5" />}
                      </button>
                    </div>

                    {/* Syllables & Features */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-cyan-500/10 text-[10px]">
                      <span 
                        onClick={() => speakText(wb.syllables.replace(/-/g, ' '), `${audioId}-syl`, 'hi-IN')}
                        className="bg-slate-950 px-2 py-0.5 rounded border border-cyan-500/20 font-mono text-cyan-200 cursor-pointer hover:border-cyan-400"
                        title="Click syllable sequence to pronounce"
                      >
                        {wb.syllables}
                      </span>
                      {wb.linguisticFeature && (
                        <span className="bg-amber-500/10 text-amber-300 border border-amber-500/20 px-1.5 py-0.5 rounded font-semibold">
                          {wb.linguisticFeature}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Quick Santali Phonetic Rules Context Box */}
          <div className="p-3 rounded-xl bg-cyan-950/40 border border-cyan-500/20 text-[11px] leading-relaxed text-cyan-100/90 space-y-1.5">
            <div className="font-bold text-cyan-300 flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-amber-400" />
              Santali Phonetic Context Rules (संथाली उच्चारण नियम):
            </div>
            <ul className="list-disc list-inside space-y-0.5 text-slate-300">
              <li><strong className="text-amber-200">Glottal Stop (अहत् ः)</strong>: Visarga symbol 'ः' represents a checked vowel with an unreleased abrupt breath cutoff.</li>
              <li><strong className="text-amber-200">Palatal Nasal (ञ/n')</strong>: Pronounced with the tongue flat against the hard palate (as in <em>in' / इञ्</em> = I/me).</li>
              <li><strong className="text-amber-200">Sarvam AI Neural TTS</strong>: Speech is rendered using Sarvam AI's Indic neural model with high acoustic fidelity.</li>
            </ul>
          </div>

        </div>
      )}
    </div>
  );
}
