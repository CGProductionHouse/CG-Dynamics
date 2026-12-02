# Video tracker connector repair — 1 December 2026

## Live result

The Nolan screenshot exposed a real capability gap: the installed connector could
register a genuinely existing film, but could neither read the canonical Pipeline
rows with their current revisions nor change their production state/editor. Direct
database access is not the supported agent workflow.

`cg-dynamics-mcp` version **104 ACTIVE** now supplies `list_video_tracker` and
`update_video_tracker`. This is the existing PR **#1005** staff/Pipeline lane,
based on `0dc73efbe465f26e729357b3c560d061b5bda390`, with the local tracker delta
not yet committed. The owner requested the live connector repair. No SQL, schema,
grants, secrets, mappings, Microsoft operations, schedule changes or Vercel release
were performed. No production video row was updated or registered for testing.

## Supported workflow

1. Resolve the real Project context using the existing OAuth connection.
2. Resolve the exact active client, then read `list_video_tracker`; optionally
   narrow to an exact video or coverage month. Follow pagination rather than
   assuming the first 50 rows are complete.
3. Call `update_video_tracker` with the exact client/video IDs, the unchanged
   `updated_at` revision, evidence note and stable idempotency key. Existing
   Pipeline transition rules apply. Managers can assign an exact active editor.
4. When the owner reports real work completed outside Dynamics, a manager can
   use `reconcile_internal_progress` with evidence to record the actual internal
   state, including `ready_for_client`, without fabricating intermediate stages.
   This does not manufacture client approval or downgrade an already client-facing
   stage. Client approval remains a distinct transition with evidence.
5. Read the resulting state. A stale revision is refused. An uncertain response
   means read the exact video before retrying; reuse the original key. A verified
   replay returns the original receipt and the current row separately.

Ordinary staff can read and progress only their assigned films. Manager-only
editor assignment and approval/reconciliation actions remain manager-only. Client
Project calls remain pinned to that client; no credential copying, impersonation
or direct-SQL fallback is required. Existing notes, guideline identity, schedule
links and coverage month are preserved.

Missing genuine exports still use `register_existing_internal_video`, with its
existing complete-history duplicate checks, real file identity/hash/revision,
responsible editor and handoff evidence. Screenshot names alone are not sufficient
to register films or identify the exact rows to approve. Those operational updates
have deliberately not been guessed.

Video update and private retry receipt are separate database requests, not one
atomic transaction. Compare-and-swap, independent readback and explicit uncertain
outcomes prevent blind replay or a false saved claim when the receipt is unavailable.

## Release preservation and rollback

The packet was reconstructed from the actual hosted **103 / 75-file** source,
not deployed from a stale branch bundle. Only existing `index.ts` and
`toolCatalog.ts` changed; `videoTrackerActions.ts` was added. All **73 other
hosted files** were preserved byte-for-byte, including parallel social publishing
and Meta work. Fresh preflight found no drift. Independent version104 readback
matched **all 76 prepared source files** exactly. Existing custom OAuth,
`verify_jwt=false` and `import_map=false` were preserved.

- Payload SHA256: `9dd28e3e8f3797b282c9e121a6df37209c17637c29ea4ece961407717a68af7f`
- Hosted bundle SHA256: `28cf13ba2cd20bf71b9188f36b0b912107ff977347dff51587c767ec79ef0b24`
- Local official Edge Runtime bundle SHA256: `bd90e992edff5467cff247cd52a93d717d66aff49701dd75b1bbf5bb34b352e2`

Local and hosted bundle hashes are recorded separately; source parity is the
verified claim. Private preimage, candidate, payload and manifest are under
`C:/Users/chris/.codex/artifacts/video-tracker-1005/2026-12-01`.
Before any rollback, re-read the current hosted source and preserve later work;
do not blindly redeploy version103 over another agent's changes.

## Verification and remaining acceptance

- 88 focused tests passed, zero failed, one unrelated optional SQL fixture skipped
  across tracker, existing-video registration, catalogue/action exposure, Pipeline
  rules and operational receipt suites. Eleven new tracker tests exercise real
  dispatcher routing with an isolated fake database, CAS races, replay, actor
  revocation, assignment isolation and approval distinctions. These are not
  production write tests.
- Native Deno 2.9.8 helper type check, scoped ESLint and `git diff --check` passed.
- Official cached Supabase Edge Runtime 1.74.3 bundled the complete 76-file
  candidate successfully in one task-owned container capped at 256 MB/0.5 CPU.
  The initial network-isolated attempt encountered an unchanged SDK cache miss;
  the bounded public-dependency retry succeeded. No container was left running.
- A normal installed company OAuth call after release successfully resolved
  `CG Production House Admin`. No live write was used as a smoke test.
- Current installed tool snapshot still lacks the two newly advertised actions.
  Local browser extension access is unavailable to this chat. The existing Work
  Chrome was identified as `CG (cgproductionhouse.com)`, but native actions did
  not change its UI. No connector refresh or fresh Nolan action discovery is
  claimed; signed-in sessions and tabs were preserved. Do not remove/reconnect
  the account or broaden permissions to work around this cache.
- Fresh full frontend build was not run and source was not committed/pushed:
  the MSI capacity guard remained HOLD (20:34 SAST: 7.99 GB free RAM,
  82.4% committed memory, 20.9 GB free disk). No frontend source changed in this
  increment. Preserve the existing build-before-commit gate, and run the app
  build once capacity permits. The backend build and live release are complete.

Next acceptance: refresh/reload the existing agent's Dynamics tool catalogue,
verify the two action names, then read one exact authorized client/video through
`list_video_tracker`. The next genuine owner-requested tracker update should use
that read revision and verify its saved receipt. Do not claim successful real
write acceptance from isolated tests or alter client rows to create test evidence.

The exact Google Control Centre destination remains unidentified in this lane;
no guessed sheet write was made. PR #1005, #381 and the ops handover carry this
receipt. Nolan's native scheduling/media work and PR #991 remain separate.
