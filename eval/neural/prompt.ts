/**
 * Rebuilds the prompt that POST /api/translate (server.ts) sends to Gemini and Sarvam,
 * from the app's own engines, so the eval scores what users get. Stage 3, unit U1.
 */
import {
  buildSanthalParganaUnderstandingHints,
  buildUnifiedSanthalParganaSystemInstruction,
  extractSanthalParganaRagContext,
  lookupSanthalParganaExact
} from '../../src/lib/santhalParganaEngine';
import { buildMindContextForPrompt } from '../../src/lib/santaliReverseEngineeredMind';

export type Dir = 'hi_to_sa' | 'sa_to_hi';

export function buildAppPrompt(text: string, dir: Dir): { system: string; user: string } {
  const t = (text || '').trim();
  const reverse = (w: string) => lookupSanthalParganaExact(w, 'sa_to_hi');
  const rag = extractSanthalParganaRagContext(t, dir, 18, 5);
  const hints = dir === 'sa_to_hi' ? buildSanthalParganaUnderstandingHints(t) : '';
  const mind = buildMindContextForPrompt(t, dir, reverse);
  const sections = [
    hints ? `[SANTHAL PARGANA MORPHOLOGY & CLITIC DECODER]:\n- ${hints}` : '',
    rag.glossaryLines.length ? `[VERIFIED SANTHAL PARGANA GLOSSARY]:\n${rag.glossaryLines.join('\n')}` : '',
    rag.exampleLines.length ? `[AUTHENTIC SANTHAL PARGANA PARALLEL EXAMPLES]:\n${rag.exampleLines.join('\n')}` : '',
    mind?.promptSection || ''
  ].filter(Boolean).join('\n\n');
  const system = buildUnifiedSanthalParganaSystemInstruction(dir, { tone: 'formal', mode: 'fast' });
  const user = `${sections ? `${sections}\n\n` : ''}[SOURCE TEXT]:\n${t}\n\nReturn strictly valid JSON as specified in the system instructions.`;
  return { system, user };
}
