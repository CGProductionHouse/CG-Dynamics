"""Check a single poster export against the exact owner register, including rejected history."""
import argparse
import csv
import json
import re
import sys
from pathlib import Path

from check import digest, require

KEYS = ["Poster job ID", "Version", "Editable Canva URL", "Decision", "QA / evidence notes"]


def register_table(path):
    if path.suffix.lower() == ".json":
        rows = json.loads(path.read_text(encoding="utf-8-sig"))
        if isinstance(rows, dict):
            rows = rows.get("values")
    else:
        with path.open(encoding="utf-8-sig", newline="") as f:
            rows = list(csv.reader(f))
    require(isinstance(rows, list) and rows and isinstance(rows[0], list), "expected Sheet values or UTF-8 CSV")
    return rows[0], rows[1:]


def parse(path):
    header, rows = register_table(path)
    require(all(header.count(k) == 1 for k in KEYS), "register columns missing or repeated")
    for i, values in enumerate(rows, 2):
        require(isinstance(values, list), "invalid row")
        if not any(values):
            continue
        row = {k: values[header.index(k)] if header.index(k) < len(values) else "" for k in KEYS}
        require(all(isinstance(v, str) for v in row.values()), "export displayed cell values as text")
        ids = re.findall(r"\[proof:sha256:([a-f0-9]{64})\]", row[KEYS[4]], flags=re.I)
        link = re.search(r"https://(?:www\.)?canva\.com/design/([\w-]+)", row[KEYS[2]])
        yield dict(row=i, job=row[KEYS[0]].strip(), version=row[KEYS[1]].strip(),
                   design=link.group(1) if link else "", decision=row[KEYS[3]].strip().lower(),
                   hashes=[k.lower() for k in ids])


def audit(register, image, job, version):
    rows = list(parse(register))
    scope = [r for r in rows if (r["job"], r["version"]) == (job, version)]
    require(len(scope) == 1, "no unique match for job AND version")
    selected = scope[0]
    actual = digest(image)
    peers = [r["row"] for r in rows if r["design"] and selected["design"] == r["design"] and r != selected]
    rejected = [r["row"] for r in rows if r["decision"] == "rejected" and actual in r["hashes"]]
    issues = []
    if not selected["design"]:
        issues.append("missing editable design identity")
    if selected["decision"] == "rejected":
        issues.append("selected version rejected")
    if rejected:
        issues.append("matches a rejected proof")
    if not selected["hashes"]:
        issues.append("no recorded SHA-256 for this version")
    elif selected["hashes"] != [actual]:
        issues.append("different bytes or ambiguous evidence, obtain the exact full-resolution page")
    return {"result": "HOLD" if issues else "PROOF MATCH ONLY", "row": selected["row"],
            "other_rows_using_same_design": peers, "matches_rejected_rows": rejected,
            "decision_as_recorded": selected["decision"], "sha256": actual, "issues": issues,
            "warning": "A design can contain several pages. Review the actual composition and latest owner feedback. No release authority."}


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("register", type=Path)
    p.add_argument("image", type=Path)
    p.add_argument("--job", required=True)
    p.add_argument("--version", required=True)
    a = p.parse_args()
    try:
        output = audit(a.register, a.image, a.job, a.version)
    except (ValueError, OSError, TypeError, RecursionError, csv.Error) as e:
        output = {"result": "HOLD", "issues": [str(e)]}
    print(json.dumps(output, indent=2))
    sys.exit(int(output["result"] == "HOLD"))
