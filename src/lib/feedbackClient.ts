/**
 * U12: what the 👍/👎 buttons do, kept out of the component so it can be tested without a browser.
 */
import { feedbackToCsv, loadDeviceFeedback, saveDeviceFeedback, validateFeedback, type Direction, type FeedbackRecord, type Role } from './feedbackStore';

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const defaultStore = (): Store | null => { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } };
export const NAME_KEY = 'bhashadeep.feedback.name';
export const ROLE_KEY = 'bhashadeep.feedback.role';
const DEVICE_KEY = 'bhashadeep.feedback.device';
const read = (s: Store | null, k: string) => { try { return s?.getItem(k) || ''; } catch { return ''; } };
const write = (s: Store | null, k: string, v: string) => { try { s?.setItem(k, v); } catch { /* ignore */ } };

export const rememberedName = (s: Store | null = defaultStore()) => read(s, NAME_KEY);
export const rememberedRole = (s: Store | null = defaultStore()): Role => { const r = read(s, ROLE_KEY); return r === 'teacher' || r === 'other' ? r : 'student'; };

/** A random id for this device, so two people without names still count as two. */
export function deviceId(s: Store | null = defaultStore()): string {
  let id = read(s, DEVICE_KEY);
  if (!id) { id = `d${Math.random().toString(36).slice(2, 12)}`; write(s, DEVICE_KEY, id); }
  return id;
}

/** Saves one 👍/👎 on this device and sends it to the server where there is one. */
export function submitFeedback(
  input: { source: string; output: string; direction: Direction; rating: 'up' | 'down'; correction: string; name: string; role: Role },
  deps: { store?: Store | null; send?: (rec: FeedbackRecord) => Promise<unknown> } = {}
): FeedbackRecord | null {
  const store = deps.store === undefined ? defaultStore() : deps.store;
  const rec = validateFeedback({ ...input, at: new Date().toISOString(), device: deviceId(store) });
  if (!rec) return null;
  saveDeviceFeedback(rec, store);
  write(store, NAME_KEY, input.name); write(store, ROLE_KEY, input.role);
  const send = deps.send ?? ((r: FeedbackRecord) => fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(r) }));
  try { Promise.resolve(send(rec)).catch(() => {}); } catch { /* the static site has no server: the device copy is enough */ }
  return rec;
}

/** The CSV of everything given on this device, for the project owner to add for everyone. */
export const myFeedbackCsv = (s: Store | null = defaultStore()) => '\uFEFF' + feedbackToCsv(loadDeviceFeedback(s));
export const myFeedbackFileName = (d = new Date()) => `bhashadeep-sudhar-${d.toISOString().slice(0, 10)}.csv`;
