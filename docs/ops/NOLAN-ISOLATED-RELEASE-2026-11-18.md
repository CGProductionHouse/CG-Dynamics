# Workbook-only local release candidate — 18 November 2026

## Scope and provenance
This is local preparation for existing PR #990, not a second workbook or deployment.
Base is exact current live frontend commit 89b2083077f35aebd93c5a897377911d432b260f.
Workbook source was carried from reviewed preview commit
4d070bb1ae6d76c7d152f721d0e2773d34aedd78, tree
67c4cc055add51dbd0b5402ff64192053b1b7af6.

The integrated preview also contains frontend-release-held #1001 and the #984
brand-rule panel. Neither existing PR990 preview is a clean workbook-only
artifact. This branch preserves both of those areas at live baseline, also
preserving current strategy code, iOS fixes, Supabase functions/migrations,
dependencies, workflows and hosting configuration.

Only workbook components/read helpers and six necessary integration/shared files
change: MyWorkPage, WebsitePerformancePanel, commandCentre, db/clients, planner,
packageEvidence. Shared pagination/stable ordering affects existing readers too.
Nolan remains an admin/manager read view over authorized Dynamics records.
Its source links deliberately open existing editable authoritative screens;
the entire Dynamics application is NOT globally read-only.

Needs You is an explicit inactive notice only. Unactivated decision-write
implementation, APIs, SQL and mutation-acceptance fixtures are excluded rather
than bundled behind a switch. Website reporting retains canSave=false.
The offline review fixture is synthetic, clearly labeled and network-disabled;
its stale package-reader adapter was repaired to match the real component.

## Verification and limits
- TypeScript/Vite production build passes, with app-bearing MyWorkPage bundle.
- Scoped ESLint passes.
- Final combined workbook/navigation/completion/isolation run: 138 pass, no failures/skips.
- Two explicit isolation tests pass: held features/mobile/config byte-identical
  to live, decision writes absent and report save disabled.
- Completion-authority suite plus isolation tests: 37 pass, no failures/skips.
  A brittle 300-character source window was replaced with the native-query
  boundary; unchanged done/completed-only filtering is still asserted.
- Final bounded full regression run completed: 4,437 tests; 4,405 pass,
  2 fail, 30 skipped, 0 cancelled (266.4 seconds). Both failures are unchanged
  commandCentreNavigation source assertions and reproduce on exact live base
  (46 pass / 2 fail in the corresponding baseline-focused run).
  This is NOT an all-green suite. No unrelated navigation implementation/test
  was changed to conceal those baseline failures.
- Local sandboxed Chromium launch is blocked by OS socket permission
  (Operation not permitted). No sandbox disabling or authenticated session
  manipulation was used. This branch has not received rendered browser
  acceptance. Earlier integrated-preview admin acceptance is not evidence
  that this newly built artifact passed browser acceptance.
- Genuine database/JWT tests were not rerun: no local Docker available.
  Existing source guard receipts and live read-only catalog evidence remain
  historical/contextual, not a new backend acceptance result.
- Production build used no privileged credentials. No provider request,
  database write, push, cloud build/upload, deployment or charge authorized.

## Remaining release path
Existing immutable preview artifacts cannot be narrowed into this build.
Keep the existing signed-in preview for reference; do not promote it.
A safe production release requires an exact locally compiled production-target
artifact, appropriate browser/role acceptance and current budget/release gates.
Any cloud upload/storage/serving may be metered even when compilation is local.
Under the owner's zero-spend direction, do not create a hosted artifact or
claim that a prebuilt upload is free.

Current verified production/rollback:
dpl_GwQE8n9fRXGdr13L4Gbjj8VV2iM5, READY, rollback-eligible,
serving www.cgdynamics.co.za, www.cgdynamics.com and cg-dynamics.vercel.app.
Recheck aliases immediately before any later authorized release.
MCP request_promote says no rebuild; dashboard/CLI preview promotion can rebuild.
Do not substitute those flows or activate held work to avoid a release gate.
