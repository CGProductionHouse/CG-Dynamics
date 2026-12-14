# Supabase capacity recovery — 2 December 2026

## Scope and authority

CA asked this lane to diagnose and fix the live Supabase outage so staff and
client login work can continue. Exact production project:
`ehtjfntukiwbgptqgbzy`, CG's Pro Org, eu-west-1. The existing company Chrome
session was independently verified as `info@cgproductionhouse.com`, Owner.

## Observed failure

- Real client login, company-admin MCP context, Auth health and database reads
  timed out. Even `SELECT 1` failed; a static login page returning 200 did not
  establish working authentication.
- Supabase's health advisor reported 100% Data API failure across two successive
  five-minute windows. Sample counts changed with the window; 134, 64 and 19 are
  separate observed windows, not additive distinct requests.
- Owner supplied the project-specific Disk IO depletion email. Dashboard showed
  Nano on the Pro organisation and a 5 MB/s baseline warning. The email alone
  does not prove a numeric zero IO balance.
- The other connector lane recorded severe 1.84 GB memory commitment. Before
  resizing, Infrastructure showed only 2.28 GB used of the existing 8 GB disk.
  This was not evidence that allocated disk storage was full.
- External logs showed cancelled ordinary PostgREST setup and exporter queries,
  plus Auth context cancellation/deadline errors. Request counts alone did not
  identify a single originating expensive query or prove agent causation.

## Recovery actions actually submitted

1. One normal project restart through Settings > General, accepted about
   09:05 UTC. Management state and UI both confirmed RESTARTING. The database
   restarted at 09:09:24.313829 UTC. `SELECT 1` succeeded at 09:09:54 UTC and
   the installed company-admin connector resolved its normal OAuth context.
2. Reviewed the exact Infrastructure quote: Nano and Micro both
   USD 0.01344/hour. Confirmation showed USD 9.68/month BEFORE and AFTER,
   **+USD 0.00/month**, with **Compute size NANO → MICRO as the only change**.
   Submitted that zero-increase correction once around 09:12 UTC. The UI and
   management service confirmed RESIZING and its automatic restart.

Micro provides 1 GB RAM instead of Nano's up-to-0.5 GB. Supabase documents
11 MB/s/500 baseline IOPS for Micro versus 5 MB/s/250 for Nano. Nano on paid
plans is already billed at the Micro rate; Pro does not automatically resize an
old Nano because of the interruption.

Sources: [compute and disk](https://supabase.com/docs/guides/platform/compute-and-disk),
[IO troubleshooting](https://supabase.com/kb/troubleshooting/exhaust-disk-io).

## Final acceptance

Resize completed. Fresh Infrastructure readback confirmed **Micro, 1 GB RAM,
USD 0.01344/hour**, with Nano disabled. PostgreSQL's final start time was
`2026-12-02T09:15:58.250328+00:00`; management returned ACTIVE_HEALTHY.

- At 09:17:35 UTC, bounded database readback found seven client connections and
  no active query older than 30 seconds. No full-table performance audit ran.
- The installed company-admin OAuth connector resolved its normal authorised
  context and assistant bootstrap successfully, policy `2026-12-02.2`.
- At `2026-12-02T09:18:23.911Z`, the real existing Ehrlich Park Butchery login
  returned 200. Own profile (one row), published reports (five rows), and exact
  December strategy (one row) all returned 200 in 1,142 ms for the combined
  login/read checks. No password reset or account mutation was performed.
- Exact active client: `ec643c75-51f5-4839-829f-3f5b7f48829a`. Its published
  November report is `b6e641aa-5875-4b37-9d0f-9b9cdb77e6eb`; December strategy
  `50c09506-4816-4a20-99a5-34427ad49fd3` is published at version 3.
- The same client session's foreign-client report request returned an empty
  array. The newly created test session alone was then signed out with
  `scope=local` (204), and its transient session references cleared.
- Unified edge logs for **09:16:30–09:22:15 UTC** contained **488 requests:
  477 HTTP 200, six 201, five 204, no 4xx/5xx**. This is a bounded post-resize
  service sample, not a promise of permanent stability or every-feature acceptance.
- The health advisor still included restart-window failures (14.8% of 419 in
  its two rolling five-minute windows). That lagging warning was not hidden or
  treated as evidence that fresh client acceptance failed.

The existing exact Ehrlich static logo returned 200. No replacement logo or
provider/account identity was invented. Client credentials are deliberately
absent from this committed receipt and GitHub.

## Remaining limits and next action

Continue normal work and monitor memory and Disk IO under the actual workload.
The legacy Nano capacity mismatch is corrected, but this bounded recovery did
not identify one proven expensive query or guarantee that Micro fits every
future workload. Any further paid size increase requires an exact reviewed
cost and spending authority. Do not replay either recovery action.

## Preserved boundaries

Documentation-only worktree verification: `npm ci --ignore-scripts
--prefer-offline --no-audit --no-fund` used the unchanged committed lockfile;
`npm run build` passed (TypeScript and Vite 7.3.6), and `git diff --check`
passed. Existing Browserslist age and bundle-size warnings remain non-blocking.
No application code changed and no Vercel build or deployment was requested.

No disk resize, IOPS/throughput/autoscale edit, spend-cap change, new paid add-on,
schema migration, business-data amendment, password reset, provider permission,
secret, scheduler/worker modification, Vercel operation or unrelated-agent edit.
PR #1007 remains a separate protected migration. No second manual restart.

The root checkout and PR #1005 working tree contain another agent's changes and
were left untouched. This receipt uses a separate documentation-only worktree.
No passwords, access/refresh tokens or capability links belong in this receipt.
Current coordination: [#381 recovery receipt](https://github.com/CGProductionHouse/CG-Dynamics/issues/381#issuecomment-7340357919).
