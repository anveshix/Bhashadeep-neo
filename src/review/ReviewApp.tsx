/**
 * U7a: teacher review page (शिक्षक जाँच पृष्ठ), opened at review.html.
 * Works offline once loaded. Decisions stay on this device until the teacher downloads the file.
 */
import { useEffect, useMemo, useState } from 'react';
import { decisionsToCsv, setDecision, type Decision, type ReviewItem, type Verdict } from './reviewStore';

type Batch = { file: string; kind: string; title: string; part: number; parts: number; count: number };
const base = (import.meta as any).env?.BASE_URL || '/';
const KEY = 'bhashadeep.review.v1';
const load = (): Record<string, Decision> => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };

export default function ReviewApp() {
  const [teacher, setTeacher] = useState(() => localStorage.getItem(KEY + '.teacher') || '');
  const [batches, setBatches] = useState<Batch[]>([]);
  const [file, setFile] = useState('');
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [decisions, setDecisions] = useState<Record<string, Decision>>(load);
  const [fixing, setFixing] = useState<string | null>(null);
  const [fixText, setFixText] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(`${base}review/index.json`).then(r => r.json()).then(d => setBatches(d.batches || []))
      .catch(() => setError('जाँच सूची नहीं खुली। इंटरनेट से एक बार पेज खोलें। (Could not load the review list.)'));
  }, []);
  useEffect(() => {
    if (!file) return;
    fetch(`${base}review/${file}`).then(r => r.json()).then(setItems).catch(() => setError('यह भाग नहीं खुला। (Could not load this part.)'));
  }, [file]);
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(decisions)); }, [decisions]);
  useEffect(() => { localStorage.setItem(KEY + '.teacher', teacher); }, [teacher]);

  const done = useMemo(() => items.filter(i => decisions[i.id]).length, [items, decisions]);
  const total = Object.keys(decisions).length;

  const decide = (it: ReviewItem, verdict: Verdict, correction = '') => {
    try {
      setDecisions(prev => setDecision(prev, { id: it.id, verdict, correction, teacher, at: new Date().toISOString() }));
      setFixing(null); setFixText(''); setError('');
    } catch (e: any) { setError(e.message === 'Teacher name is required' ? 'पहले अपना नाम लिखें। (Enter your name first.)' : 'सुधार लिखें। (Type the correction.)'); }
  };
  const download = () => {
    const all = new Map<string, ReviewItem>(items.map(i => [i.id, i]));
    const csv = decisionsToCsv(Object.values(decisions), all);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `bhashadeep-review-${(teacher || 'teacher').replace(/\s+/g, '_')}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click(); URL.revokeObjectURL(a.href);
  };

  return (
    <div className="max-w-2xl mx-auto p-4 text-slate-800">
      <h1 className="text-2xl font-bold">शिक्षक जाँच (Teacher review)</h1>
      <p className="text-sm text-slate-600 mt-1">हर संथाली रूप देखकर बताएँ: सही, गलत, या सुधार लिखें। जाँच आपके फ़ोन में ही रहती है, जब तक आप फ़ाइल डाउनलोड न करें।</p>

      <label className="block mt-4 text-sm font-semibold">आपका नाम (Your name)</label>
      <input className="w-full border rounded px-3 py-2 mt-1" value={teacher} onChange={e => setTeacher(e.target.value)} placeholder="जैसे: सुनीता मुर्मू" />

      <label className="block mt-4 text-sm font-semibold">भाग चुनें (Choose a part)</label>
      <select className="w-full border rounded px-3 py-2 mt-1 bg-white" value={file} onChange={e => setFile(e.target.value)}>
        <option value="">—</option>
        {batches.map(b => <option key={b.file} value={b.file}>{b.title} · भाग {b.part}/{b.parts} ({b.count})</option>)}
      </select>

      {error && <p className="mt-3 text-red-700 text-sm" role="alert">{error}</p>}

      {file && <p className="mt-4 text-sm">इस भाग में {done}/{items.length} जाँचे गए · कुल {total}</p>}

      <ul className="mt-2 space-y-3">
        {items.map(it => {
          const d = decisions[it.id];
          return (
            <li key={it.id} className={`rounded-lg border p-3 bg-white ${d ? 'opacity-70' : ''}`}>
              <div className="text-2xl font-semibold">{d?.verdict === 'fix' ? d.correction : it.santali}</div>
              {it.hindi && <div className="text-slate-700">{it.hindi}</div>}
              <div className="text-xs text-slate-500 mt-1">{it.note}</div>
              {fixing === it.id ? (
                <div className="mt-2 flex gap-2">
                  <input autoFocus className="flex-1 border rounded px-2 py-1" value={fixText} onChange={e => setFixText(e.target.value)} placeholder="सही संथाली लिखें" />
                  <button className="px-3 py-1 rounded bg-sky-700 text-white" onClick={() => decide(it, 'fix', fixText)}>सहेजें</button>
                </div>
              ) : (
                <div className="mt-2 flex gap-2">
                  <button aria-pressed={d?.verdict === 'ok'} className={`px-3 py-1 rounded border ${d?.verdict === 'ok' ? 'bg-green-700 text-white' : ''}`} onClick={() => decide(it, 'ok')}>✓ सही</button>
                  <button aria-pressed={d?.verdict === 'wrong'} className={`px-3 py-1 rounded border ${d?.verdict === 'wrong' ? 'bg-red-700 text-white' : ''}`} onClick={() => decide(it, 'wrong')}>✗ गलत</button>
                  <button aria-pressed={d?.verdict === 'fix'} className={`px-3 py-1 rounded border ${d?.verdict === 'fix' ? 'bg-amber-600 text-white' : ''}`} onClick={() => { setFixing(it.id); setFixText(d?.correction || it.santali); }}>✎ सुधार</button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <div className="sticky bottom-0 bg-slate-50 py-3 mt-4 border-t">
        <button disabled={!total} className="w-full py-2 rounded bg-slate-900 text-white disabled:opacity-40" onClick={download}>
          जाँच फ़ाइल डाउनलोड करें ({total}) · Download decisions
        </button>
        <p className="text-xs text-slate-500 mt-1">यह फ़ाइल पारस जी को भेजें। वे इसे ऐप में जोड़ेंगे।</p>
      </div>
    </div>
  );
}
