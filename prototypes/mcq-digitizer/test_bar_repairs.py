"""Question starts of the bar books (the owner's Computer Science topical papers): a question with no grey bar but a plain text heading, and a bar with a typo in its number.
Real pages of Ch4 Processor and Ch8 Databases worksheets are in fixtures/ (their Q9-Q12, Q6, Q12 and Q18 are the cases); the rest is made on the spot."""
import os, sys, tempfile, unittest
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fitz
import extract_mcq as em

FIX = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fixtures")


def numbers(path):
    doc = fitz.open(path)
    return [s["number"] for s in em.find_bar_question_starts(doc)]


def book(path, items, pages=2):
    """items: (kind, number, page, y, text, x): kind 'bar' draws a grey bar with white text, 'plain' writes black text only."""
    doc = fitz.open()
    for _ in range(pages):
        doc.new_page(width=595, height=842)
    for kind, n, pg, y, ref, x in items:
        p = doc[pg]
        if kind == "bar":
            p.draw_rect(fitz.Rect(60, y, 535, y + 15), color=None, fill=(0.38, 0.38, 0.38))
            p.insert_text((64, y + 11), f"Q{n}", fontsize=11, color=(1, 1, 1))
            p.insert_text((100, y + 11), ref, fontsize=11, color=(1, 1, 1))
        else:
            p.insert_text((x, y + 11), f"Q{n} {ref}", fontsize=11)
        p.insert_text((90, y + 40), f"Question text {n}. [3]", fontsize=11)
    doc.save(path)


class RealPages(unittest.TestCase):
    def test_ch4_plain_headers_q9_to_q12_are_found(self):
        self.assertEqual(numbers(os.path.join(FIX, "plain_headers_book.pdf")), ["1", "2", "3", "8", "9", "10", "11", "12"])

    def test_ch8_plain_q6_q18_and_typo_bar_q1_for_q12_are_found(self):
        self.assertEqual(numbers(os.path.join(FIX, "typo_and_plain_headers_book.pdf")), ["1", "5", "6", "7", "11", "12", "13", "17", "18", "19"])

    def test_the_repaired_starts_cut_each_question_in_its_own_block(self):
        path = os.path.join(FIX, "typo_and_plain_headers_book.pdf")
        doc = fitz.open(path)
        starts = em.find_bar_question_starts(doc)
        segs = em.bar_segments(starts, doc.page_count, em.BAR_QP_TOP)
        self.assertEqual(len([g for g in segs if g]), len(starts))
        refs = {s["number"]: s["ref"] for s in starts}
        self.assertTrue(refs["6"].startswith("2014-June"))
        self.assertTrue(refs["12"].startswith("2013-June"))


class Synthetic(unittest.TestCase):
    def setUp(self):
        self.path = os.path.join(tempfile.mkdtemp(), "b.pdf")

    def test_a_normal_book_keeps_exactly_its_bars(self):
        book(self.path, [("bar", 1, 0, 100, "2015-June, P11", 0), ("bar", 2, 0, 400, "2015-June, P12", 0), ("bar", 3, 1, 120, "2015-June, P13", 0)])
        self.assertEqual(numbers(self.path), ["1", "2", "3"])

    def test_two_bars_are_still_not_a_book_even_with_plain_headers(self):
        book(self.path, [("bar", 1, 0, 100, "2015-June, P11", 0), ("bar", 2, 0, 400, "2015-June, P12", 0), ("plain", 3, 1, 120, "2015-June, P13", 60)])
        self.assertEqual(numbers(self.path), [])

    def test_a_plain_heading_between_two_bars_is_added(self):
        book(self.path, [("bar", 1, 0, 100, "2015-June, P11", 0), ("plain", 2, 0, 400, "2015-June, P12", 60), ("bar", 3, 1, 120, "2015-June, P13", 0), ("bar", 4, 1, 500, "2015-June, P14", 0)])
        self.assertEqual(numbers(self.path), ["1", "2", "3", "4"])

    def test_a_plain_heading_out_of_order_is_ignored(self):
        book(self.path, [("bar", 1, 0, 100, "2015-June, P11", 0), ("bar", 2, 0, 400, "2015-June, P12", 0), ("plain", 9, 0, 600, "2015-June, P19", 60), ("bar", 3, 1, 120, "2015-June, P13", 0)])
        self.assertEqual(numbers(self.path), ["1", "2", "3"])

    def test_a_line_that_starts_far_right_is_not_a_heading(self):
        book(self.path, [("bar", 1, 0, 100, "2015-June, P11", 0), ("bar", 2, 0, 400, "2015-June, P12", 0), ("plain", 3, 0, 600, "2015-June, P13", 300), ("bar", 4, 1, 120, "2015-June, P14", 0)])
        self.assertEqual(numbers(self.path), ["1", "2", "4"])

    def test_a_repeated_bar_with_the_same_paper_is_a_real_duplicate_and_is_dropped(self):
        book(self.path, [("bar", 1, 0, 100, "2015-June, P11", 0), ("bar", 2, 0, 400, "2015-June, P12", 0), ("bar", 2, 1, 120, "2015-June, P12", 0), ("bar", 3, 1, 500, "2015-June, P13", 0)])
        self.assertEqual(numbers(self.path), ["1", "2", "3"])

    def test_a_repeated_number_with_another_paper_takes_the_next_number(self):
        book(self.path, [("bar", 1, 0, 100, "2015-June, P11", 0), ("bar", 2, 0, 400, "2015-June, P12", 0), ("bar", 2, 1, 120, "2014-Nov, P32", 0), ("bar", 4, 1, 500, "2015-June, P14", 0)])
        self.assertEqual(numbers(self.path), ["1", "2", "3", "4"])

    def test_a_repeated_number_that_does_not_fit_is_dropped_as_before(self):
        book(self.path, [("bar", 1, 0, 100, "2015-June, P11", 0), ("bar", 2, 0, 400, "2015-June, P12", 0), ("bar", 2, 1, 120, "2014-Nov, P32", 0), ("bar", 3, 1, 500, "2015-June, P13", 0)])
        self.assertEqual(numbers(self.path), ["1", "2", "3"])


if __name__ == "__main__":
    unittest.main()
