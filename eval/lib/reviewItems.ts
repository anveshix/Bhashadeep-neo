/** U7a: every item teachers can review, read from the review files in data/review/ (public repo only). */
import { readFileSync } from 'node:fs';
import { parseCsv, type ReviewItem, type ReviewKind } from '../../src/review/reviewStore';

export type ReviewSet = { kind: ReviewKind; title: string; items: ReviewItem[] };
const read = (f: string) => {
  const [head, ...rows] = parseCsv(readFileSync(f, 'utf8'));
  return rows.map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
};

export function collectReviewSets(dir = 'data/review'): ReviewSet[] {
  const sets: Array<{ kind: ReviewKind; title: string; items: ReviewItem[] }> = [];
  const mk = (kind: ReviewKind, santali: string, hindi: string, note: string): ReviewItem =>
  // the id must not change when a hint is reworded (U5c), so only a repaired row, whose Santali can repeat, adds its Hindi
  ({ id: kind === 'repaired_row' || kind === 'word_pair' ? `${kind}:${santali}|${hindi}` : `${kind}:${santali}`, kind, santali, hindi, note });

  sets.push({ kind: 'spelling_variant', title: 'एक शब्द, कई वर्तनी (spelling variants)', items: read(`${dir}/santali_spelling_variants.csv`)
  .map(r => mk('spelling_variant', r.sameer_standard || r.most_used, '', `मिली वर्तनी: ${r.spellings_found}`)) });
  sets.push({ kind: 'roman_word', title: 'रोमन लिपि के संथाली शब्द (Roman-letter words)', items: read(`${dir}/roman_santali_words.csv`)
  .filter(r => r.looks_santali === 'yes').map(r => mk('roman_word', r.devanagari_candidate, '', `रोमन में: ${r.roman}`)) });
  sets.push({ kind: 'repaired_row', title: 'सुधारी गई पंक्तियाँ (repaired corpus rows)', items: read(`${dir}/repaired_rows_candidates.csv`)
  .map(r => mk('repaired_row', r.santali_repaired, r.hindi, `पहले लिखा था: ${r.santali_original}`)) });
  sets.push({ kind: 'word_pair', title: 'वाक्यों से मिले शब्द-जोड़े (word pairs from sentences)', items: read(`${dir}/word_pairs_candidates.csv`)
  .map(r => mk('word_pair', r.santali, r.hindi, `${r.sentences_together} वाक्यों में साथ मिले · उदाहरण: ${r.example_santali}`)) });
  sets.push({ kind: 'word_form', title: 'शब्द-रूप (word forms)', items: read(`${dir}/word_forms_candidates.csv`)
  .map(r => mk('word_form', r.form, r.hindi_hint, `${r.grammar}${r.attested_in_app_texts === 'yes' ? ' · ऐप के पाठ में मिला' : ''}`)) });

  return sets;
}
