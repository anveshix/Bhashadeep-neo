#!/usr/bin/env python3
"""Bhasha Deep accuracy baseline: scorer (standard library only).

Stage: measurement (before the spec). Changes no app code.

Metrics, per direction and overall:
  chrF   - character 6-gram F-score, beta 2, spaces removed (same recipe as sacreBLEU's default chrF)
  chrF++ - chrF plus word 1-2 grams (sacreBLEU's chrF++ recipe)
  BLEU   - corpus BLEU-4 with brevity penalty, punctuation split off
  exact  - share of sentences identical to the reference after light normalisation
  copied - share of outputs that are (almost) the untranslated input
  leak   - for hi_to_sa: share of output words copied unchanged from the Hindi input
chrF_folded also folds Santali writing conventions (ः/क्/ग at a checked stop, vowel length).
Every metric is also given on "spelling-tolerant" text (halant, nukta, visarga and
chandrabindu dropped, ञ्/ञ unified) so spelling-convention gaps are separated from meaning errors.

Usage: python3 -I eval/score.py results.jsonl [more.jsonl ...]
"""
import json, math, re, sys, unicodedata
from collections import Counter, defaultdict

PUNCT = re.compile(r"[\s।॥᱾᱿.,!?;:\"'“”‘’()\[\]{}—–-]+")

def light(s):
    s = unicodedata.normalize('NFC', s or '')
    return re.sub(r'\s+', ' ', PUNCT.sub(' ', s)).strip()

def tolerant(s):
    s = light(s)
    s = re.sub('[\u094d\u093c\u0903\u0901\u0902]', '', s)  # halant, nukta, visarga, chandrabindu, anusvara
    return s

CONS = '\u0915-\u0939\u0958-\u095f'
STOP_FOLD = str.maketrans({'ग': 'क', 'द': 'त', 'ज': 'च', 'ब': 'प'})
VOWEL_FOLD = str.maketrans({'ी': 'ि', 'ू': 'ु', 'ई': 'इ', 'ऊ': 'उ'})

def _fold_word(w):
    w = unicodedata.normalize('NFD', w)
    w = re.sub('[\u093c\u0901\u0902]', '', w)          # nukta, chandrabindu, anusvara
    w = re.sub('([%s])\u0903' % CONS, r'\1', w)         # visarga after a consonant marks a checked stop
    w = w.replace('\u0903', 'क').replace(':', 'क')       # visarga after a vowel is the glottal k'
    w = w.replace('\u094d', '')                          # halant
    w = w.translate(VOWEL_FOLD)
    # checked stops are voiced or unvoiced by convention at a word end or before a vowel letter
    w = re.sub('([गकदतजचबप])(?=$|[\u0905-\u0914])', lambda m: m.group(1).translate(STOP_FOLD), w)
    return unicodedata.normalize('NFC', w)

def folded(s):
    """Orthography-folded text: spellings that differ only by Santali writing convention compare equal."""
    return ' '.join(_fold_word(w) for w in light(s).split())

def ngrams(seq, n):
    return Counter(tuple(seq[i:i + n]) for i in range(len(seq) - n + 1))

def chrf(hyps, refs, word_order=0, char_order=6, beta=2.0):
    # sacreBLEU averages n-gram precision/recall over the corpus statistics
    stats = defaultdict(lambda: [0, 0, 0])  # (n, kind) -> match, hyp, ref
    for h, r in zip(hyps, refs):
        hc, rc = h.replace(' ', ''), r.replace(' ', '')
        for n in range(1, char_order + 1):
            a, b = ngrams(hc, n), ngrams(rc, n)
            st = stats[('c', n)]
            st[0] += sum((a & b).values()); st[1] += sum(a.values()); st[2] += sum(b.values())
        hw, rw = h.split(), r.split()
        for n in range(1, word_order + 1):
            a, b = ngrams(hw, n), ngrams(rw, n)
            st = stats[('w', n)]
            st[0] += sum((a & b).values()); st[1] += sum(a.values()); st[2] += sum(b.values())
    ps, rs = [], []
    for k, (m, hy, re_) in stats.items():
        if hy == 0 and re_ == 0:
            continue  # order longer than every sentence: skip it, as sacreBLEU's effective order does
        ps.append(m / hy if hy else 0.0); rs.append(m / re_ if re_ else 0.0)
    if not ps:
        return 0.0
    p, r = sum(ps) / len(ps), sum(rs) / len(rs)
    if p + r == 0:
        return 0.0
    b2 = beta ** 2
    return 100 * (1 + b2) * p * r / (b2 * p + r)

def bleu(hyps, refs):
    m = [0] * 4; t = [0] * 4; hl = rl = 0
    for h, r in zip(hyps, refs):
        hw, rw = h.split(), r.split(); hl += len(hw); rl += len(rw)
        for n in range(1, 5):
            a, b = ngrams(hw, n), ngrams(rw, n)
            m[n - 1] += sum((a & b).values()); t[n - 1] += max(len(hw) - n + 1, 0)
    if min(m) == 0 or hl == 0:
        return 0.0
    logp = sum(math.log(m[i] / t[i]) for i in range(4)) / 4
    bp = 1.0 if hl > rl else math.exp(1 - rl / hl)
    return 100 * bp * math.exp(logp)

def copied(src, hyp):
    a, b = tolerant(src), tolerant(hyp)
    if not b:
        return True
    return a == b or chrf([b], [a]) >= 90

def leak(src, hyp):
    s = set(light(src).split()); h = light(hyp).split()
    return sum(1 for w in h if w in s) / len(h) if h else 1.0

def block(rows):
    H = [light(r['hypothesis']) for r in rows]; R = [light(r['reference']) for r in rows]
    Ht = [tolerant(x) for x in H]; Rt = [tolerant(x) for x in R]
    out = {
        'n': len(rows),
        'chrF': round(chrf(H, R), 1), 'chrF++': round(chrf(H, R, 2), 1), 'BLEU': round(bleu(H, R), 1),
        'chrF_tolerant': round(chrf(Ht, Rt), 1), 'BLEU_tolerant': round(bleu(Ht, Rt), 1),
        'chrF_folded': round(chrf([folded(x) for x in H], [folded(x) for x in R]), 1),
        'exact_%': round(100 * sum(a == b for a, b in zip(Ht, Rt)) / len(rows), 1),
        'copied_%': round(100 * sum(copied(r['source'], r['hypothesis']) for r in rows) / len(rows), 1),
    }
    hs = [r for r in rows if r['direction'] == 'hi_to_sa']
    if hs:
        out['hindi_words_left_in_santali_%'] = round(100 * sum(leak(r['source'], r['hypothesis']) for r in hs) / len(hs), 1)
    # oracle: how close the untranslated source already is to the reference (floor for "copying")
    out['chrF_if_copied_source'] = round(chrf([light(r['source']) for r in rows], R), 1)
    return out

def main(paths):
    report = {}
    for p in paths:
        rows = [json.loads(l) for l in open(p, encoding='utf-8') if l.strip()]
        res = {'all': block(rows)}
        for d in sorted({r['direction'] for r in rows}):
            res[d] = block([r for r in rows if r['direction'] == d])
        res['layers'] = dict(Counter(r.get('layer', '?') for r in rows))
        # U10: is the confidence level honest? Each level's own score and share of answers
        levels = [lv for lv in ('high', 'medium', 'low') if any(r.get('confidence') == lv for r in rows)]
        if levels:
            res['by_confidence'] = {lv: {'share_%': round(100 * sum(r.get('confidence') == lv for r in rows) / len(rows), 1),
                                         **{k: v for k, v in block([r for r in rows if r.get('confidence') == lv]).items() if k in ('n', 'chrF', 'chrF_folded', 'exact_%')}}
                                    for lv in levels}
        report[p] = res
    print(json.dumps(report, ensure_ascii=False, indent=2))

if __name__ == '__main__':
    main(sys.argv[1:])
