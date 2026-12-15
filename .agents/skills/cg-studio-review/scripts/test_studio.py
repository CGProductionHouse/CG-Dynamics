"""Run with python -B scripts/test_studio.py. All inputs are synthetic."""
import json
import unittest
from tempfile import TemporaryDirectory
from pathlib import Path
from check import digest
from picasso import KEYS, audit
from notes_to_clips import windows


class Studio(unittest.TestCase):
    def setUp(self):
        self.folder = TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        root = Path(self.folder.name)
        self.a = root/"candidate"
        self.a.write_bytes(b"fictional export")
        self.h = digest(self.a)
        self.reg = root/"values.json"
        self.url = "https://www.canva.com/design/fixture/edit"
        self.row = ["job", "v1", self.url, "Pending", f"[proof:sha256:{self.h}]"]
        self.data = {"revision":"v1", "asset":{"sha256":self.h, "duration":12},
                     "notes":[{"origin":self.h,"revision":"v1","seconds":t} for t in (0,3,11)]}

    def review(self, *rows):
        self.reg.write_text(json.dumps({"values":[KEYS, self.row, *rows]}), encoding="utf-8")
        return audit(self.reg, self.a, "job", "v1")

    def test_bound_but_pending(self):
        d = self.review(["job", "v0", self.url, "Rejected", ""])
        self.assertEqual(d["result"], "PROOF MATCH ONLY")
        self.assertEqual(d["decision_as_recorded"], "pending")
        self.assertEqual(d["other_rows_using_same_design"], [3])

    def test_duplicate(self):
        with self.assertRaises(ValueError):
            self.review(self.row)

    def test_rejected_copy(self):
        d = self.review(["job", "v0", self.url, "Rejected", self.row[-1]])
        self.assertEqual(d["result"], "HOLD")
        self.assertEqual(d["matches_rejected_rows"], [3])

    def test_changed(self):
        self.a.write_bytes(b"same name, new bytes")
        self.assertEqual(self.review()["result"], "HOLD")

    def test_unverified(self):
        self.row[-1] = ""
        self.assertEqual(self.review()["result"], "HOLD")

    def test_merged_and_clipped(self):
        self.assertEqual(windows(self.data,2), [(0,5,[1,2]), (9,12,[3])])

    def test_no_stale_times(self):
        self.data["revision"] = "v2"
        self.assertEqual(windows(self.data,2), [])

    def test_recapture(self):
        self.data["notes"][0].update(revision="old",checked={"revision":"v1","sha256":self.h,"seconds":8})
        self.assertEqual(windows(self.data,1), [(2,4,[2]),(7,9,[1]),(10,12,[3])])


if __name__ == "__main__":
    unittest.main()
