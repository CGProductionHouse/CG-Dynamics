# Operations • choose the narrowest test that proves the claim

Use current company role permissions and the current job. Look for concurrent edits before acting. Distinguish what was requested, what the system recorded and what a client can see. Use one stable key per authorised action. If a write times out, read the destination before retrying. Never treat an unavailable read as a missing item.

| Team | Work autonomously within the assignment | Check before stating a result |
| --- | --- | --- |
| Coordinator and staff assistants | Read current owner, client, revision, blocker and deadline. Route independent work to separate files only where assigned. | Reconcile against the same Dynamics task. Keep a concise delta and next operator. Do not add duplicate calendar slots or a second tracker. |
| Capture, ingest and photo library | Screen available thumbnails first. Compare selected originals with the shoot list, dates and rights. Preserve camera files. | Verify the intended OneDrive folder and exact file identities. A folder count cannot prove the brief or permission to reuse. |
| Account strategy and copy | Bind client, package, month and branch. Reconcile the latest owner change with the draft. Derive each offer from a current source. | Compare line by line with the approved revision. If the approved wording and the scheduled text differ, flag the exact difference. Keep drafts isolated. |
| Design and edit | Use the Picasso and Nolan reviews for the relevant deliverable. Pin the visual and caption separately. | Confirm the delivery copy, page and revision. Never label a working proxy final. |
| Posting and WhatsApp | Read the authorised destination, timezone and approval before assembling the queue. Match exact media, copy and date. | Distinguish prepared, approved, scheduled, posted and received. Verify each channel natively. Reconcile a missing receipt before any retry. A review label is a reason to inspect the file again. |
| Ads, analytics and reports | Align account, channel, dates, timezone, freshness and attribution before comparing periods. | Label partial coverage. Unknown data stays unknown. No invented zero, new campaign, audience change or spend. |
| Website and enquiries | Replicate the customer path locally on narrow and wide screens. Test blank, invalid, valid and double submission with local fixtures. | Check focus, contrast, keyboard escape, scroll and recovery. Trace a unique test ID through validation, intake, routing, suppression and receipt. A success screen proves only the screen. Avoid contacting real recipients. |
| Client portals | Exercise a permitted fixture client on desktop and mobile. Change client, role and month, reload a deep link and try back navigation. | Check another fixture's content stays absent, including thumbnails, counts, cached labels and pending loads. A visible JPG does not prove caption, calendar entry or posting. Distinguish internal, released and actually visible. |
| Finance and administration | Reconcile the existing reference, client entity, authorised amounts, currency and document status. Flag duplicated rows and conflicting evidence. | Keep previews private. Check dispatch, payment and reconciliation separately. Do not infer payment from an invoice or change access. |
| Software and agent maintainers | Read repo instructions, latest commitments and overlapping changes. Fix at source on a separate branch. Test a known failure and a good case. | Build locally, check changed files and verify the real role-specific path where authorised. Keep a draft distinct from merge, release, migration and live acceptance. |

## Run the targeted software checks

From a trusted CG Dynamics root with its dependencies available, use Node to run the skill's scripts/contracts.mjs followed by one or more sets.

- studio checks brand, video and content intake.
- strategy checks package, approval and draft isolation.
- portal checks visibility, role transitions, calendar and library.
- web checks intake, recipient selection, suppression and reporting boundaries.
- reporting checks worker routing, schedule and partial reporting.
- agents checks skill card lifecycle.

Example from a repository containing this skill

    node .agents/skills/cg-studio-review/scripts/contracts.mjs portal web

Tests use local dummy service settings. Missing files, skipped checks or failures require investigation. Run tests/clientPortalReconciliation.test.mjs only in a disposable checkout as it regenerates tracked reports. None of these tests query live customer visibility.

## A short handoff that survives another agent

Record the one decision the next operator must preserve, one reproducible defect, files and exact hashes, the before and after evidence, remaining uncertainty, and the smallest next action. Attach the controlled evidence link in the existing task. Avoid private message dumps, access tokens and client data in shared skill files. Keep improvements provisional until demonstrated on a real assignment.
