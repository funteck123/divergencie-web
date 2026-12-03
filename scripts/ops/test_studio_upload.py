import os, sys, unittest
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import studio_upload as su


class Helpers(unittest.TestCase):
    def test_win_path(self):
        self.assertEqual(su.win_path("/mnt/d/FFOutput/dc-stock/ready/a b.mp4"), "D:\\FFOutput\\dc-stock\\ready\\a b.mp4")
        self.assertEqual(su.win_path("E:\\x\\y.mp4"), "E:\\x\\y.mp4")
        self.assertEqual(su.win_path("/home/u/x.mp4"), "/home/u/x.mp4")

    def test_chunks_join_back_to_the_text(self):
        for t in ["", "short", "IGCSE Chemistry 0620 | Electrochemistry | Electrochemistry 3: electroplating and refining of metals",
                  "x" * 200, "a  b   c " * 30, "DivergenCIE class recording. IGCSE Chemistry (0620). Component: IGCSE."]:
            parts = su.chunks(t)
            self.assertEqual("".join(parts), t)
            self.assertTrue(all(len(p) <= 48 for p in parts), parts)

    def test_parse_pixel_and_light(self):
        self.assertEqual(su.parse_pixel("905,963: #2D2D2D"), (45, 45, 45))
        self.assertIsNone(su.parse_pixel("nothing"))
        self.assertTrue(su.is_light((241, 241, 241)))
        self.assertFalse(su.is_light((45, 45, 45)))
        self.assertFalse(su.is_light(None))

    def test_video_id(self):
        self.assertEqual(su.video_id("https://youtu.be/MaskLgU8_2A"), "MaskLgU8_2A")
        self.assertEqual(su.video_id("see https://youtu.be/MaskLgU8_2A now"), "MaskLgU8_2A")
        self.assertIsNone(su.video_id("https://youtu.be/short"))
        self.assertIsNone(su.video_id(" "))
        self.assertIsNone(su.video_id(None))


if __name__ == "__main__":
    unittest.main()
