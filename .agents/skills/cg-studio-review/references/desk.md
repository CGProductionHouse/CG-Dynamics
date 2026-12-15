# Review desk • local only

Open review.html directly in a current desktop Chrome or Edge browser. Download the HTML first if you are viewing it through Drive. Use a separate local window for each job. No account, server or upload is involved. The page does not autosave.

1. Use the stable Dynamics client and job IDs. Include page or shot in the job field. Give each changed export a new revision.
2. Choose a local PNG, JPEG, WebP or browser-playable video. The browser hashes files in memory up to 256 MiB each. Keep enough free memory. A preview only proves its own bytes. Use the full master for acceptance.
3. Load a previous review before making new notes. Mismatched clients and jobs are refused. Changed bytes or revision reopen checks. Old pins and times are historical. If a subject moved or a cut changed, locate it again. Add a new note with the corrected position when needed.
4. Compare a relevant previous export or benchmark. The phone view caps display width at 360 CSS pixels. It does not simulate platform compression or interface overlays. Match time seeks both videos to the same absolute time. Confirm the action still lines up.
5. Click a detail on a still or pause the film, add a Fix, Keep or Question. Use Record check only after verifying the actual change. Save JSON, confirm the download and keep successive versions beside their respective exports in the authorised working folder. The notes may contain confidential details.
6. Run the checker from the scripts folder with the exact expected identity. A nonzero exit means investigate. Do not delete a note to silence it. Only use --first for the initial review. Always supply the predecessor on later rounds and keep the history.

        python check.py R1.json R1.png --client CLIENT --job POSTER-P2 --revision R1 --first
        python check.py R2.json R2.png --client CLIENT --job POSTER-P2 --revision R2 --previous R1.json --comparison benchmark.png --rejected R1.png
        python picasso.py register.csv R2.png --job POSTER-P2 --version "Exact register version"
        python notes_to_clips.py R3.json R3.mp4 fresh-folder --ffmpeg "path/to/ffmpeg" --pad 2

The register reader accepts UTF-8 CSV, a JSON array of rows or a Sheet values response with displayed strings. It expects Poster job ID, Version, Editable Canva URL, Decision and QA / evidence notes. The evidence format is [proof:sha256:64-hex-digits] with the actual digest. Never manufacture proof to make a check pass. A rejected digest match is exact. A crop, edited image or different encoding needs visual and source-history review.

The clip helper reads local MOV or MP4 files, merges overlapping note windows and creates short re-encoded proxies in a new folder. It skips prior timestamps without fresh checks. Those clips cannot establish colour, delivery quality or whole-film approval.

The checker verifies consistency using local files. JSON is editable and unsigned. It does not authenticate the reviewer or query approvals. The original register, feedback and Dynamics state remain authoritative. Changing a comparison requires re-evaluating the creative basis independently.

## Repeat the test

Use Python 3.10 or newer. The basic checker and reference book use the standard library. The optional recut matcher uses NumPy, FFmpeg and FFprobe. See [examples and recuts](practice.md). The optional browser test uses an existing Node, playwright-core, Chrome, two local JPGs, and a browser-readable test movie longer than 253 seconds but under 256 MiB. Set PYTHON to the interpreter if python is unavailable. Use test media allowed on that machine. The test writes notes and screenshots to a new private scratch folder.

    node review-test.cjs PATH_TO_PLAYWRIGHT_CORE PATH_TO_CHROME first.jpg second.jpg long.mp4 NEW_FOLDER

Use a real phone and full-speed sound review where they matter. A viewport test is only a layout test.
