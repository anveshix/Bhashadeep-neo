import json
"""Unit tests for eval/score.py (standard library only).
Run: python3 -I -m unittest discover -s eval -p 'test_*.py'
"""
import importlib.util, os, unittest

spec = importlib.util.spec_from_file_location('score', os.path.join(os.path.dirname(__file__), 'score.py'))
score = importlib.util.module_from_spec(spec); spec.loader.exec_module(score)


class ChrF(unittest.TestCase):
    def test_identical_is_100(self):
        self.assertAlmostEqual(score.chrf(['आम दो चालाक'], ['आम दो चालाक']), 100.0)

    def test_disjoint_is_0(self):
        self.assertEqual(score.chrf(['abc'], ['xyz']), 0.0)

    def test_partial_between(self):
        v = score.chrf(['इञ दो सेनोग'], ['इञ दो चालाक'])
        self.assertTrue(0 < v < 100)

    def test_chrfpp_identical(self):
        self.assertAlmostEqual(score.chrf(['a b c d'], ['a b c d'], word_order=2), 100.0)


class Bleu(unittest.TestCase):
    def test_identical(self):
        self.assertAlmostEqual(score.bleu(['a b c d e'], ['a b c d e']), 100.0)

    def test_no_4gram_is_zero(self):
        self.assertEqual(score.bleu(['a b'], ['a b']), 0.0)

    def test_brevity_penalty(self):
        self.assertLess(score.bleu(['a b c d'], ['a b c d e f g h']), 100.0)


class Normalise(unittest.TestCase):
    def test_tolerant_drops_marks(self):
        self.assertEqual(score.tolerant('इञ्'), score.tolerant('इञ'))
        self.assertEqual(score.tolerant('दाड़ेयागः'), score.tolerant('दाड़ेयाग'))

    def test_light_strips_punct(self):
        self.assertEqual(score.light('सा़रिगे ?'), 'सा़रिगे')
        self.assertEqual(score.light('ओना ᱾'), 'ओना')


class Folded(unittest.TestCase):
    def test_checked_stop_conventions_fold_together(self):
        # the same word written in three conventions: visarga, halant k, final g
        self.assertEqual(score.folded('चेदः'), score.folded('चेद्'))
        self.assertEqual(score.folded('चेत्'), score.folded('चेद'))
        self.assertEqual(score.folded('हिजुक् पे'), score.folded('हिजुग पे'))
        self.assertEqual(score.folded('हिजुःपे'), score.folded('हिजुक्पे'))
        self.assertEqual(score.folded('दुड़ुप्'), score.folded('दुड़ुब'))
        self.assertEqual(score.folded('गितिच्'), score.folded('गितिज'))

    def test_nasal_and_vowel_marks_fold(self):
        self.assertEqual(score.folded('ताहेँ'), score.folded('ताहें'))
        self.assertEqual(score.folded('सा़रिगे'), score.folded('सारिगे'))
        self.assertEqual(score.folded('तुरूय'), score.folded('तुरुय'))
        self.assertEqual(score.folded('ओड़ाक्'), score.folded('ओडाक'))

    def test_different_words_stay_different(self):
        self.assertNotEqual(score.folded('आम'), score.folded('आबो'))
        self.assertNotEqual(score.folded('काना'), score.folded('केना'))


class CopyLeak(unittest.TestCase):
    def test_copied(self):
        self.assertTrue(score.copied('ओना दो चेदः', 'ओना दो चेदः?'))
        self.assertFalse(score.copied('क्या वह होगा', 'चेत् उनी हुयुगआ'))
        self.assertTrue(score.copied('कुछ', ''))

    def test_leak(self):
        self.assertAlmostEqual(score.leak('मेरा घर', 'मेरा ओड़ाक्'), 0.5)
        self.assertEqual(score.leak('x', ''), 1.0)


class Block(unittest.TestCase):
    def test_block_shapes(self):
        rows = [
            {'direction': 'hi_to_sa', 'source': 'मेरा घर', 'reference': 'इञाक् ओड़ाक्', 'hypothesis': 'इञाक् ओड़ाक्'},
            {'direction': 'sa_to_hi', 'source': 'इञाक् ओड़ाक्', 'reference': 'मेरा घर', 'hypothesis': 'इञाक् ओड़ाक्'},
        ]
        b = score.block(rows)
        self.assertEqual(b['n'], 2)
        self.assertEqual(b['exact_%'], 50.0)
        self.assertEqual(b['copied_%'], 50.0)
        self.assertIn('hindi_words_left_in_santali_%', b)


if __name__ == '__main__':
    unittest.main()


class EdgeCases(unittest.TestCase):
    def test_empty_corpus(self):
        self.assertEqual(score.chrf([''], ['']), 0.0)

    def test_empty_hyp_bleu(self):
        self.assertEqual(score.bleu([''], ['a b c d']), 0.0)

    def test_main_runs(self):
        import io, json, tempfile, contextlib
        rows = [{'direction': 'hi_to_sa', 'source': 'मेरा घर', 'reference': 'इञाक् ओड़ाक्', 'hypothesis': 'इञाक् ओड़ाक्', 'layer': 'x'}]
        with tempfile.NamedTemporaryFile('w', suffix='.jsonl', delete=False, encoding='utf-8') as f:
            f.write(json.dumps(rows[0], ensure_ascii=False) + '\n')
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            score.main([f.name])
        out = json.loads(buf.getvalue())[f.name]
        self.assertEqual(out['layers'], {'x': 1})
        self.assertEqual(out['hi_to_sa']['exact_%'], 100.0)
        os.unlink(f.name)

class ConfidenceReportTest(unittest.TestCase):
    def test_by_confidence(self):
        import tempfile, io, contextlib
        rows = [
            {'source': 'घर', 'reference': 'ओड़ाक्', 'hypothesis': 'ओड़ाक्', 'direction': 'hi_to_sa', 'confidence': 'high'},
            {'source': 'पानी', 'reference': 'दाक्', 'hypothesis': 'पानी', 'direction': 'hi_to_sa', 'confidence': 'low'},
        ]
        with tempfile.NamedTemporaryFile('w', suffix='.jsonl', delete=False, encoding='utf-8') as f:
            f.write('\n'.join(json.dumps(r, ensure_ascii=False) for r in rows))
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            score.main([f.name])
        rep = json.loads(buf.getvalue())[f.name]['by_confidence']
        self.assertEqual(rep['high']['exact_%'], 100.0)
        self.assertEqual(rep['low']['exact_%'], 0.0)
        self.assertEqual(rep['high']['share_%'], 50.0)
