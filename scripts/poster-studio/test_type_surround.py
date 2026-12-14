import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location('surround', Path(__file__).with_name('type-surround.py'))
surround = importlib.util.module_from_spec(spec)
spec.loader.exec_module(surround)


class TestSurround(unittest.TestCase):
    def test_panel_and_reflection(self):
        class Pixels:
            width = height = 40
            def getpixel(self, point):
                x, _ = point
                return (255, 255, 255) if 8 <= x < 12 else (0, 0, 0)

        issue = surround.inspect_line(Pixels(), (0, 8, 36, 16), (255, 255, 255), 3)
        self.assertEqual(issue['riskXRanges'], {'above': [[8, 12]], 'below': [[8, 12]]})
        self.assertFalse(surround.inspect_line(Pixels(), (14, 8, 20, 16), (255, 255, 255), 3)['inspect'])
        self.assertTrue(surround.inspect_line(Pixels(), (14, 8, 20, 16), (0, 0, 0), 3)['inspect'])
        with self.assertRaises(ValueError):
            surround.inspect_line(Pixels(), (0, 0, 36, 16), (255, 255, 255), 3)


if __name__ == '__main__':
    unittest.main()
