# Examples and recuts

Run commands from the skill's scripts directory. Keep client-specific input, output and notes in the authorised job folder. These examples use fictional paths. Existing production checks still apply.

## Picture first

Use the private book for the assigned client. Open a downloaded copy directly in a local browser. Every numbered point explains an observable choice. Toggle the points off to see the unmarked reference. In Compare, load a local proof and identify the most important relationship between photograph and type. The three-second exercise measures what you recall. Knowing the design already affects that result. Keep a short private critique, then inspect the revised work at full size in Review Desk. A critique JSON is a separate teaching record and cannot close desk notes. Switching examples clears saved fields. No account or server is required.

Before design, use the official register. The history shown in a book is a dated snapshot. Check the exact Drive URL and stable job separately using the current text values from the sheet.

    python -B reference_book.py check register.csv --url "https://drive.google.com/file/d/EXAMPLE_FILE_ID/view" --job EXACT_JOB_ID

This reports distinct jobs separately from multiple revisions of one job. A hold flags another job with a non-rejected entry. Check rejected history as well. A missing reference URL remains unknown. Never count a missing row as proof of availability. Read the actual decision and current scope before reserving anything. The tool never reserves, modifies or approves a job.

### Prepare a private book

Require a set of approved reference files with permission for internal study. Select exact originals. Never put working proofs, unapproved files or the generated book in source control. Keep URLs limited to the relevant authenticated Drive and put notes in your own words. No signed download links. Each PNG must sit beside the manifest and match its pre-recorded SHA-256. Keep the original bytes. This version supports up to 32 PNGs totalling 32 MiB. Use another small selection if needed.

    {
      "title": "Example studio",
      "cards": [{
        "file": "one.png",
        "sha256": "ACTUAL_LOWERCASE_DIGEST",
        "url": "https://drive.google.com/file/d/EXAMPLE_FILE_ID/view",
        "title": "Visual rhythm",
        "idea": "The diagonal leads into the offer.",
        "avoid": "The typeface is historical.",
        "challenge": "Where does your eye land?",
        "pins": [[23, 45, "Entry", "Follow the leading edge."]]
      }]
    }

Pins use horizontal and vertical percentages from the upper left. Supply one to five. Supply the actual register observation time including the offset. The register reader uses displayed text for Poster job ID, Version, Exact Drive benchmark file URL and Decision. It accepts UTF-8 CSV or JSON sheet values. The book embeds the selected PNG files. Keep it inside the authorised private folder.

    python -B reference_book.py build lessons.json values.json --observed 2026-12-15T08:39:00+02:00 --out new-book.html
    node book-test.cjs PATH_TO_PLAYWRIGHT_CORE PATH_TO_CHROME new-book.html one.png local-proof.jpg NEW_FOLDER

## Relocate a visual note after a recut

Use only the named local exports of one verified film. Supply the original desk notes, the old export and the replacement. Confirm that the previous notes and exports belong to the current job. A file hash alone cannot prove the identity of a new film.

    python -B match_cut.py old.json old.mp4 new.mp4 --client CLIENT_ID --job FILM_ID --revision R2 --bin "path/to/ffmpeg/bin" --out moved.json

Open new.mp4 in Review Desk with the same client and job and the new revision. Load moved.json and put old.mp4 under Compare. Click Try picture match to position both views. The original note and timestamp remain intact. Watch around the candidate, check sound and only then record a check at the correct time. If the helper has no suggestion, find the action by eye using edit history. Review the full export. Save the new notes separately and check them against old.json with check.py --previous.

The helper uses the existing Python NumPy environment and local FFmpeg tools. It compares low-resolution grey frames and their neighbours using actual display times. Distances are heuristics. Recurring logos, static frames, pitch-black sections and nearly identical cutaways can be ambiguous. A match cannot confirm readable type, colour, exact crop or approval. Sound comparison checks decoded floating-point audio, sample rate, channel count, channel layout and reported start. It cannot judge music, mixing or lip synchronisation. It does not identify audio events.

The current limits are a single video stream, at most one audio stream, local MOV or MP4 family files up to 256 MiB, 16,000 frames, 15 minutes, similar aspect ratios, a zero-start video track and up to 80 notes. If a file falls outside these limits, use ordinary visual review and manual relocation. Never relabel a proxy as a master.

Run python -B test_studio.py and python -B test_review_tools.py for the local unit cases. The second test requires NumPy. Test on a known changed scene and an unrelated or repeated scene before relying on this for a new format.
