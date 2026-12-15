"""Build a private, offline teaching book from explicitly selected originals, or check a reference ID."""
import argparse
import base64
from collections import defaultdict
from datetime import datetime
from hashlib import sha256
import json
import re
import struct
from pathlib import Path
from urllib.parse import urlsplit, parse_qs

from check import require
from picasso import register_table

FIELDS = ["Poster job ID", "Version", "Exact Drive benchmark file URL", "Decision"]
LIMIT = 32 * 1024 * 1024


def drive_id(value):
    """Normalise Drive links without following them."""
    p = urlsplit(value.strip())
    if p.scheme != "https" or p.netloc.lower() != "drive.google.com":
        return ""
    match = re.fullmatch(r"/file/d/([a-zA-Z0-9_-]{10,})(?:/(view|preview|edit))?/?", p.path)
    if match:
        return match[1]
    if p.path in ("/open", "/uc"):
        ids = parse_qs(p.query).get("id", [])
        if len(ids) == 1 and re.fullmatch(r"[a-zA-Z0-9_-]{10,}", ids[0]):
            return ids[0]
    return ""


def scan(path):
    header, rows = register_table(path)
    require(all(header.count(k) == 1 for k in FIELDS), "missing or repeated reference headers")
    idx = [header.index(k) for k in FIELDS]
    ix = defaultdict(list)
    unresolved = []
    count = 0
    for line, raw in enumerate(rows, 2):
        require(isinstance(raw, list), "invalid row")
        if not any(raw):
            continue
        values = [raw[i] if i < len(raw) else "" for i in idx]
        require(all(isinstance(v, str) for v in values), "use displayed text for the register")
        job, version, url, decision = [v.strip() for v in values]
        if not any(values) and not any(raw[:4]):
            continue
        count += 1
        file_id = drive_id(url)
        if not job or not version or not file_id:
            unresolved.append(line)
            continue
        ix[file_id].append(dict(row=line, job=job, rejected=decision.casefold() == "rejected"))
    require(count > 0, "empty register")
    return ix, unresolved, count


def history(entries):
    jobs = {r["job"] for r in entries}
    live = {r["job"] for r in entries if not r["rejected"]}
    if len(live) > 1:
        return "multiple jobs to reconcile"
    if len(jobs) > 1:
        return "cross-job history"
    if live:
        return "recorded use"
    return "rejected history" if entries else "no recorded match"


def lookup(path, url, job):
    ix, unresolved, count = scan(path)
    key = drive_id(url)
    require(key and job.strip(), "supply an exact Drive URL and job ID")
    hits = ix.get(key, [])
    others = [r for r in hits if r["job"] != job.strip()]
    return dict(file_id=key, scanned=count, history=history(hits),
                same_job_rows=[r["row"] for r in hits if r["job"] == job.strip()],
                other_job_rows=[r["row"] for r in others if not r["rejected"]],
                other_rejected_rows=[r["row"] for r in others if r["rejected"]],
                unverified_rows=unresolved, reservation=False,
                result="HOLD" if any(not r["rejected"] for r in others) else "CHECK LIVE REGISTER")


def valid_text(x):
    return isinstance(x, str) and 0 < len(x.strip()) <= 1200


def make_book(manifest, register, observed, dest):
    require(dest.suffix.lower() == ".html", "choose a new HTML file")
    stamp = datetime.fromisoformat(observed)
    require(stamp.tzinfo is not None, "include timezone in the register observation")
    ix, unresolved, count = scan(register)
    data = json.loads(manifest.read_text(encoding="utf-8-sig"))
    require(isinstance(data, dict) and valid_text(data.get("title")), "missing book title")
    cards = data.get("cards")
    require(isinstance(cards, list) and 1 <= len(cards) <= 32, "select 1 to 32 originals")
    seen, hashes, full, total = set(), set(), [], 0
    folder = manifest.resolve().parent
    for src in cards:
        fields = ("title", "idea", "avoid", "challenge", "file", "url", "sha256")
        require(isinstance(src, dict) and all(valid_text(src.get(k)) for k in fields), "missing card field")
        fid = drive_id(src["url"])
        require(fid and fid not in seen, "invalid or repeated Drive identity")
        seen.add(fid)
        pins = src.get("pins")
        require(isinstance(pins, list) and 1 <= len(pins) <= 5, "supply 1 to 5 pins")
        for pin in pins:
            require(isinstance(pin, list) and len(pin) == 4 and
                    all(type(x) in (float, int) and 0 <= x <= 100 for x in pin[:2]) and
                    all(valid_text(t) for t in pin[2:]), "invalid pin")
        require(re.fullmatch(r"[A-Za-z0-9_-]+\.png", src["file"]), "use a simple local PNG filename")
        asset = folder / src["file"]
        require(asset.resolve().parent == folder and not asset.is_symlink(), "unexpected asset path")
        total += asset.stat().st_size
        require(total <= LIMIT, "selected originals exceed 32 MiB")
        b = asset.read_bytes()
        h = sha256(b).hexdigest()
        require(h == src["sha256"] and h not in hashes, "changed or duplicated image")
        hashes.add(h)
        require(b.startswith(b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR") and len(b) >= 33, "expected PNG")
        w, ht = struct.unpack(">II", b[16:24])
        require(w and ht and w * ht < 40000000, "unsupported image dimensions")
        hits = ix.get(fid, [])
        full.append(dict(title=src["title"], idea=src["idea"], avoid=src["avoid"],
                         challenge=src["challenge"], id=fid, pins=pins, sha256=h, width=w, height=ht,
                         history=history(hits), rows=[x["row"] for x in hits],
                         png=base64.b64encode(b).decode("ascii")))
    # No register text, paths, job names, private corrections or download credentials in the book.
    safe = dict(title=data["title"], cards=full, observed=stamp.isoformat(timespec="minutes"),
                count=count, unknown=len(unresolved))
    template = (Path(__file__).resolve().parents[1]/"references"/"book-template.html").read_text(encoding="utf8")
    require(template.count("__BOOK_JSON__") == 1, "template mismatch")
    payload = json.dumps(safe, ensure_ascii=True, allow_nan=False).replace("<", r"\u003c").replace(">", r"\u003e")
    with dest.open("x", encoding="utf-8", newline="\n") as out:
        out.write(template.replace("__BOOK_JSON__", payload))
    return dict(images=len(full), bytes=total, register_rows=count, unverified_rows=unresolved,
                cross_job_history=[{"id":i,"rows":[e["row"] for e in lst],"status":history(lst)}
                                   for i,lst in ix.items() if len({r["job"] for r in lst})>1])


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    sub = p.add_subparsers(dest="mode", required=True)
    c = sub.add_parser("check")
    c.add_argument("register", type=Path)
    c.add_argument("--url", required=True)
    c.add_argument("--job", required=True)
    b = sub.add_parser("build")
    b.add_argument("manifest", type=Path)
    b.add_argument("register", type=Path)
    b.add_argument("--observed", required=True)
    b.add_argument("--out", type=Path, required=True)
    a = p.parse_args()
    try:
        result = (lookup(a.register, a.url, a.job) if a.mode=="check" else
                  make_book(a.manifest, a.register, a.observed, a.out))
    except (OSError, ValueError, TypeError) as err:
        p.exit(2, f"Check failed. {err}\n")
    print(json.dumps(result, indent=2))
    raise SystemExit(1 if result.get("result") == "HOLD" else 0)
