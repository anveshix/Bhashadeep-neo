/**
 * U13: is the answer on screen Santali? Decides the "संथाली देवनागरी" label and the Ol Chiki panel.
 * Goes by the language the answer is in (with Auto Detect that can differ from the chosen target),
 * and by the text itself when it is in Ol Chiki.
 */
import { isOlChiki } from './santaliScriptBridge';

export function outputIsSantaliText(answerLang: string, answer: string): boolean {
  return /santali|santhali|संथाली|संताली/i.test(answerLang || '') || isOlChiki(answer || '');
}
