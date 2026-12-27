/**
 * U12: 👍 / 👎 on a translation. 👎 opens a small box for the right answer (सही अनुवाद).
 * The answer is used on this device at once, sent to the server where there is one, and can be
 * downloaded as a file for the project owner to add for everyone.
 */
import React, { useState } from 'react';
import { ThumbsUp, ThumbsDown, Download, CheckCircle2 } from 'lucide-react';
import type { Direction, Role } from '../lib/feedbackStore';
import { myFeedbackCsv, myFeedbackFileName, rememberedName, rememberedRole, submitFeedback } from '../lib/feedbackClient';

export function downloadMyFeedback() {
  const url = URL.createObjectURL(new Blob([myFeedbackCsv()], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = myFeedbackFileName();
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function TranslationFeedback({ source, output, direction, startOpen = false }: { source: string; output: string; direction: Direction; startOpen?: boolean }) {
  const [rating, setRating] = useState<'up' | 'down' | null>(startOpen ? 'down' : null);
  const [open, setOpen] = useState(startOpen);
  const [correction, setCorrection] = useState('');
  const [name, setName] = useState(rememberedName());
  const [role, setRole] = useState<Role>(rememberedRole());
  const [saved, setSaved] = useState(false);
  const key = `${direction}|${source}|${output}`;
  const [lastKey, setLastKey] = useState(key);
  if (key !== lastKey) { setLastKey(key); setRating(null); setOpen(false); setCorrection(''); setSaved(false); }
  if (!source.trim() || !output.trim()) return null;

  const send = (r: 'up' | 'down', corr: string) => !!submitFeedback({ source, output, direction, rating: r, correction: corr, name, role });

  const btn = 'p-2.5 bg-[#241B13] border rounded-xl transition-all shadow-xs cursor-pointer';
  return (
    <div className="flex flex-col gap-2 w-full">
      <div className="flex items-center gap-2">
        <button type="button" title="सही है (Correct)" aria-pressed={rating === 'up'}
          onClick={() => { if (send('up', '')) { setRating('up'); setOpen(false); setSaved(true); } }}
          className={`${btn} ${rating === 'up' ? 'border-laterite-400 text-laterite-300' : 'border-laterite-500/30 text-laterite-300 hover:bg-laterite-950/50'}`}>
          <ThumbsUp className="w-4 h-4" />
        </button>
        <button type="button" title="गलत है, सुधार दें (Wrong, correct it)" aria-pressed={rating === 'down'}
          onClick={() => { setRating('down'); setOpen(true); setSaved(false); }}
          className={`${btn} ${rating === 'down' ? 'border-rose-400 text-rose-300' : 'border-rose-500/30 text-rose-300 hover:bg-rose-950/50'}`}>
          <ThumbsDown className="w-4 h-4" />
        </button>
        {saved && <span className="text-xs text-laterite-300 flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> धन्यवाद, दर्ज हो गया</span>}
      </div>
      {open && (
        <div className="flex flex-col gap-2 p-3 rounded-xl border border-rose-500/30 bg-[#241B13]">
          <label className="text-xs text-rose-200" htmlFor="bd-correction">सही अनुवाद लिखें (Write the correct translation)</label>
          <textarea id="bd-correction" value={correction} onChange={e => setCorrection(e.target.value)} rows={2} maxLength={500}
            className="w-full rounded-lg bg-[#17130F] border border-slate-600 text-slate-100 p-2 text-sm" placeholder={output} />
          <div className="flex flex-wrap gap-2 items-center">
            <input value={name} onChange={e => setName(e.target.value)} maxLength={60} placeholder="आपका नाम (Name)"
              className="flex-1 min-w-[8rem] rounded-lg bg-[#17130F] border border-slate-600 text-slate-100 p-2 text-sm" aria-label="आपका नाम" />
            <select value={role} onChange={e => setRole(e.target.value as Role)} aria-label="आप कौन हैं"
              className="rounded-lg bg-[#17130F] border border-slate-600 text-slate-100 p-2 text-sm">
              <option value="teacher">शिक्षक (Teacher)</option>
              <option value="student">छात्र (Student)</option>
              <option value="other">अन्य (Other)</option>
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!correction.trim()}
              onClick={() => { if (send('down', correction)) { setOpen(false); setSaved(true); } }}
              className="px-3 py-2 rounded-lg bg-rose-700 text-white text-sm disabled:opacity-40 cursor-pointer">सुधार सहेजें (Save)</button>
            <button type="button" onClick={downloadMyFeedback}
              className="px-3 py-2 rounded-lg border border-mahua-500/40 text-mahua-300 text-sm flex items-center gap-1 cursor-pointer">
              <Download className="w-4 h-4" /> मेरे सुधार डाउनलोड करें
            </button>
          </div>
          <p className="text-[11px] text-slate-400">आपका सुधार इसी फ़ोन पर तुरंत काम करेगा। सबके लिए तब जुड़ेगा जब दो लोग एक जैसा सुधार दें, या शिक्षक की फ़ाइल जोड़ी जाए।</p>
        </div>
      )}
    </div>
  );
}
