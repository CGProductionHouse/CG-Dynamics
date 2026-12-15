"""Make private, local listening proxies around current review times. Never edits the master."""
import argparse
import math
import subprocess
from pathlib import Path
from check import digest, load, location, require


def windows(review, pad):
    asset = review["asset"]
    duration = asset.get("duration")
    require(duration and math.isfinite(pad) and 0.25 <= pad <= 15, "need a movie and 0.25 to 15 seconds of context")
    ranges = []
    for idx, n in enumerate(review["notes"], 1):
        current = n["origin"] == asset["sha256"] and n["revision"] == review["revision"]
        c = n.get("checked")
        if c is not None:
            require(isinstance(c, dict) and c.get("sha256") == asset["sha256"] and
                    c.get("revision") == review["revision"], "stale check")
            location(c, duration)
        t = n.get("seconds") if current else (c or {}).get("seconds")
        if t is None:
            print(f"Note {idx} has no current time. Relocate by eye and ear.")
            continue
        ranges.append((max(0, t-pad), min(duration, t+pad), [idx]))
    merged = []
    for start, end, ids in sorted(ranges):
        if merged and merged[-1][1] >= start:
            a, b, old = merged[-1]
            merged[-1] = (a, max(b, end), old + ids)
        else:
            merged.append((start, end, ids))
    return merged


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("review", type=Path)
    p.add_argument("movie", type=Path)
    p.add_argument("folder", type=Path)
    p.add_argument("--ffmpeg", required=True, type=Path)
    p.add_argument("--pad", type=float, default=2.0)
    a = p.parse_args()
    review = load(a.review)
    require(a.movie.suffix.lower() in (".mov", ".mp4", ".m4v"), "select a local MOV or MP4")
    require(digest(a.movie) == review["asset"]["sha256"], "movie differs from notes")
    parts = windows(review, a.pad)
    require(0 < len(parts) <= 40, "need 1 to 40 current windows")
    a.folder.mkdir(exist_ok=False)
    for i, (start, end, ids) in enumerate(parts, 1):
        output = a.folder / f"review-{i:02d}-from-{start:.3f}.mp4"
        subprocess.run([str(a.ffmpeg.resolve(strict=True)), "-nostdin", "-v", "error", "-xerror", "-n",
                        "-ss", str(start), "-protocol_whitelist", "file", "-f", "mov", "-i", str(a.movie.resolve()),
                        "-t", str(end-start), "-map", "0:v:0", "-map", "0:a:0?", "-map_metadata", "-1",
                        "-map_chapters", "-1", "-vf", "scale=trunc(min(960\\,iw)/2)*2:-2",
                        "-pix_fmt", "yuv420p", "-c:v", "libx264", "-preset", "veryfast", "-crf", "17",
                        "-threads", "2", "-c:a", "aac", "-b:a", "192k", str(output.resolve())], check=True)
        print(output.name, "notes", ids, "end", round(end, 3))
    print("Listening proxies only. Verify the full-resolution original with sound before handoff.")


if __name__ == "__main__":
    main()
