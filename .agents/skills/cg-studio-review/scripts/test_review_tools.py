"""Synthetic unit tests for register history, safe embedding and frame suggestions."""
import json
import unittest
import tempfile
from pathlib import Path
from hashlib import sha256
from base64 import b64decode

from reference_book import FIELDS, drive_id, history, lookup, make_book, scan

URL = "https://drive.google.com/file/d/study12345678/view"
PNG = b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=")


class Book(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name)
        self.reg=self.root/"values.json"
        self.rows=[FIELDS,["job-a","A",URL,"Rejected"],["job-a","B",URL,"Pending"]]
        self.save()
        self.card=dict(title="Original",file="one.png",url=URL,sha256=sha256(PNG).hexdigest(),
                       idea="Join",challenge="</script><script>alert(1)</script>",avoid="Imitation",pins=[[45,65,"One","Two"]])
        (self.root/"one.png").write_bytes(PNG)

    def save(self):
        self.reg.write_text(json.dumps(self.rows),encoding="utf-8")

    def book(self):
        spec=self.root/"manifest.json"
        spec.write_text(json.dumps({"title":"Examples","cards":[self.card]}),encoding="utf8")
        f=self.root/"book.html"
        make_book(spec,self.reg,"2026-01-01T12:00:00+02:00",f)
        return f.read_text(encoding="utf8")

    def test_history(self):
        self.assertEqual(lookup(self.reg,URL,"job-a")["same_job_rows"],[2,3])
        self.assertEqual(lookup(self.reg,URL,"job-b")["other_job_rows"],[3])
        self.assertEqual(lookup(self.reg,URL,"job-b")["result"],"HOLD")

    def test_multiple(self):
        self.rows.append(["job-b","X",URL,"Pending"])
        self.save()
        self.assertEqual(history(scan(self.reg)[0][drive_id(URL)]),"multiple jobs to reconcile")

    def test_rejected_history(self):
        self.rows[2][0]="job-b"
        self.save()
        self.assertEqual(history(scan(self.reg)[0][drive_id(URL)]),"cross-job history")
        self.assertEqual(lookup(self.reg,URL,"job-b")["other_rejected_rows"],[2])
        self.assertEqual(lookup(self.reg,URL,"job-b")["result"],"CHECK LIVE REGISTER")

    def test_url(self):
        self.assertEqual(drive_id("https://drive.google.com/open?id=study12345678"),drive_id(URL))
        self.assertFalse(drive_id(URL.replace("google.com","google.com.invalid")))
        self.assertFalse(drive_id("https://drive.google.com/open?id=study12345678&id=studytwo54321"))

    def test_incomplete(self):
        self.rows.append(["job-b","B","","Pending"])
        self.save()
        self.assertEqual(lookup(self.reg,URL,"job-a")["unverified_rows"],[4])

    def test_no_register_copy_or_html_injection(self):
        data=self.book()
        self.assertNotIn("job-a",data)
        self.assertNotIn("</script><script>alert",data)
        self.assertNotIn("__BOOK_JSON__",data)
        with self.assertRaises(FileExistsError):
            self.book()

    def test_identity(self):
        self.card["sha256"]="e"*64
        with self.assertRaises(ValueError):
            self.book()

    def test_path(self):
        self.card["file"]="../one.png"
        with self.assertRaises(ValueError):
            self.book()


class Recut(unittest.TestCase):
    def setUp(self):
        import numpy as np
        from match_cut import match
        self.match=match
        self.f=np.random.default_rng(19).integers(0,256,(80,72,72),dtype=np.uint8)
        self.t=np.arange(80)/25

    def test_moved(self):
        result=self.match(self.f,self.t,self.f[10:],self.t[:-10],1.2)
        self.assertEqual(result["seconds"],.8)

    def test_ambiguous(self):
        other=self.f.copy()
        other[55:65]=self.f[25:35]
        self.assertNotIn("seconds",self.match(self.f,self.t,other,self.t,1.2))

    def test_absent(self):
        self.assertNotIn("seconds",self.match(self.f,self.t,self.f[:20],self.t[:20],1.2))

    def test_flat(self):
        self.f[30]=99
        self.assertNotIn("seconds",self.match(self.f,self.t,self.f,self.t,1.2))


if __name__ == "__main__":
    unittest.main()
