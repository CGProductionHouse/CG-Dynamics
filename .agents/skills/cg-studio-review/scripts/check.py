"""Verify one local review against the candidate and, on revision, its predecessor."""
import argparse
import hashlib
import json
import math
import re
import sys
from collections import Counter
from pathlib import Path


def digest(path):
    h = hashlib.sha256()
    with Path(path).open("rb") as src:
        for block in iter(lambda: src.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def require(flag, message):
    if not flag:
        raise ValueError(message)


def string(v):
    return isinstance(v, str) and bool(v.strip())


def sha(v):
    return string(v) and bool(re.fullmatch("[0-9a-f]{64}", v))


def number(x):
    return type(x) in (int, float) and math.isfinite(x) and x >= 0


def location(n, duration=None):
    pt, t = n.get("point"), n.get("seconds")
    if pt is not None:
        require(isinstance(pt, list) and len(pt) == 2 and all(number(v) and v <= 1 for v in pt), "invalid pin")
    if t is not None:
        require(number(t) and (duration is None or t <= duration + 0.001), "invalid playhead")


def load(path):
    require(Path(path).stat().st_size <= 5_000_000, "oversize notes")
    d = json.loads(Path(path).read_text(encoding="utf-8-sig"))
    require(isinstance(d, dict) and d.get("schema") == "cg-review/1", "unknown review format")
    require(all(string(d.get(k)) for k in ("client", "job", "revision")), "missing context")
    a = d.get("asset")
    require(isinstance(a, dict) and sha(a.get("sha256")), "missing candidate digest")
    require(type(a.get("bytes")) is int and a["bytes"] > 0, "invalid size")
    require(a.get("duration") is None or number(a["duration"]), "invalid duration")
    require(isinstance(d.get("notes"), list) and 0 < len(d["notes"]) <= 2000, "missing or oversized notes")
    for n in d["notes"]:
        require(isinstance(n, dict) and n.get("kind") in ("Keep", "Fix", "Question"), "invalid note")
        require(sha(n.get("origin")) and string(n.get("revision")) and string(n.get("text")), "incomplete note")
        location(n, a.get("duration") if n["origin"] == a["sha256"] else None)
    return d


def identities(d):
    return Counter(json.dumps([n.get(k) for k in ("origin", "revision", "kind", "text", "seconds", "point")],
                              sort_keys=True) for n in d["notes"])


def verify(args):
    d = load(args.review)
    a = d["asset"]
    issues = []
    if (d["client"], d["job"], d["revision"]) != (args.client, args.job, args.revision):
        issues.append("wrong client, job or revision")
    actual = digest(args.media)
    if actual != a["sha256"] or args.media.stat().st_size != a["bytes"]:
        issues.append("export bytes differ from review")
    if args.previous:
        old = load(args.previous)
        if (d["client"], d["job"]) != (old["client"], old["job"]):
            issues.append("prior review belongs to a different client or job")
        if old["revision"] == d["revision"] and old["asset"]["sha256"] != actual:
            issues.append("changed file reuses the same revision")
        if old["revision"] != d["revision"] and old["asset"]["sha256"] == actual:
            issues.append("unchanged export labelled as a revision")
        lost = sum((identities(old) - identities(d)).values())
        if lost:
            issues.append(f"{lost} previous notes removed or edited")
    elif any(n["origin"] != actual or n["revision"] != args.revision for n in d["notes"]):
        issues.append("include the prior review to reconcile carried notes")
    for rejected in args.rejected:
        if digest(rejected) == actual:
            issues.append("exact copy of a rejected export")
    for i, n in enumerate(d["notes"], 1):
        check = n.get("checked")
        if not (isinstance(check, dict) and check.get("sha256") == actual and
                check.get("revision") == args.revision and string(check.get("detail"))):
            issues.append(f"{i} {n['kind']} needs evidence on this revision")
        else:
            location(check, a.get("duration"))
    if args.comparison and (d.get("comparison") or {}).get("sha256") != digest(args.comparison):
        issues.append("comparison file changed or missing from review")
    return {"result": "HOLD" if issues else "EVIDENCE CONSISTENT", "sha256": actual,
            "notes": len(d["notes"]), "issues": issues, "approval": "not assessed"}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("review", type=Path)
    p.add_argument("media", type=Path)
    for k in ("client", "job", "revision"):
        p.add_argument("--" + k, required=True)
    source = p.add_mutually_exclusive_group(required=True)
    source.add_argument("--first", action="store_true", help="first evidence set for this job")
    source.add_argument("--previous", type=Path)
    p.add_argument("--comparison", type=Path)
    p.add_argument("--rejected", type=Path, action="append", default=[])
    try:
        result = verify(p.parse_args())
    except (ValueError, OSError, AttributeError, RecursionError, OverflowError, TypeError) as err:
        result = {"result": "HOLD", "issues": [str(err)]}
    print(json.dumps(result, ensure_ascii=True, indent=2))
    return int(result["result"] == "HOLD")


if __name__ == "__main__":
    sys.exit(main())
