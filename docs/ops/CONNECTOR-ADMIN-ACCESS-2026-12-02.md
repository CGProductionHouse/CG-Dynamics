# Shared Dynamics connector access — 2 December 2026

Owning lane: existing draft PR #1005. This continues the video-tracker connector
repair; it does not replace the scheduler in #991 or Nolan's operational work.

## Result and actual coverage

MCP **106 ACTIVE**, policy `2026-12-02.2`, is source-verified live. Supported
Dynamics actions use the existing OAuth connection independently of Chrome
cookies. CA-authorised company operations resolve `company_admin` using the
connection's actual admin/manager authority. Personal Hours retains the exact
staff context; client work remains pinned to its client. No roles, grants, scopes,
credentials or permission settings were broadened.

The live catalogue advertises **67 actions**, including the previously released
canonical tracker read/update actions. A cached agent catalogue missing a live
action requires metadata refresh; an action absent from the live catalogue needs
implementation in its owning lane. Neither situation is fixed by a website login.
Do not claim arbitrary website/admin feature parity or use raw SQL as an agent
workaround. The separate caption/coverage-month request is already recorded in
PR #1005 comment 7335819716; it is not implemented by this access-policy repair.
Publication, provider consent, spending and destructive-action gates remain real.

## Defects reproduced and repaired

1. The existing server-instructions constant was never sent by MCP initialize.
   Initialize now actually transmits it, with connector-first guidance in its first
   512 characters and a versioned server identity. No unsupported tools-changed
   notification capability is advertised.
2. Existing company-context resolution and all three assistant-bootstrap outcomes
   now return an authenticated, scoped connector-access policy and live action
   inventory. An absent optional assistant workspace is not a disconnected app.
   Repository agent guidance and the capability manifest now make this distinction.
3. Token verification previously classified every provider error as expired-token
   401. Isolated tests reproduced network/429/5xx becoming a login challenge.
   Only documented definite token-rejection codes (or legacy code-less 401)
   now request app reauthorisation. Unknown errors, thrown verifier failures and
   no-user/no-error responses fail closed with retryable 503 and no authentication
   challenge. Raw provider errors and credentials are not returned.

Existing profile-read 503 handling was already correct and remains unchanged.
Every real action still authenticates and enforces the active role/context.

## Exact production release preservation

The release used narrow overlays on independently read hosted source, preserving
parallel publishing work absent from this branch. Do not deploy this entire branch
over hosted source or blindly roll back over later releases.

| Release | Scope | Verification |
| --- | --- | --- |
| 105 | index, catalogue and capability manifest changed; one policy helper added; 73 files preserved | All 77 hosted sources matched. Actual installed company OAuth resolved admin and read bootstrap policy `2026-12-02.1` with 67 actions. |
| 106 | index and policy helper changed; 75 files preserved | All 77 hosted sources matched. Function boots, public OAuth metadata returns 200, anonymous action returns 401 with challenge. Normal authenticated acceptance is blocked by the database incident below. |

106 payload SHA256:
`83f05c107983bbbe684354ab351b25edeff4e84616b6546ce73eb6cc235122a4`.
Hosted bundle SHA256:
`b8a40421ba6d005d094fea85625ceda8cf71e042f9b56d176f82e32dd9cf9dac`.
Local official-runtime bundle SHA256:
`10a4dbbc846331843bc2fa6671f2b3d7e07ad2cc37e87a8628cc9558f75413dd`.
Bundle hashes differ; verified parity is all source files, not identical compiler
output. Custom OAuth, `verify_jwt=false`, `import_map=false` remain unchanged.
Private preimages, manifests and complete overlays:
`C:/Users/chris/.codex/artifacts/admin-connector-1005/2026-12-02`.
No client data, schema, account, secret, Microsoft, provider or Vercel changes.

## Verification and existing company session

- Final serial focused source suite: **195 tests total, 194 passed, zero failed,
  one unrelated optional SQL fixture skipped**, across eleven files. Final
  authentication regression tests also passed against the complete 77-file
  hosted candidate. These are isolated fixtures, not production write acceptance.
- Scoped ESLint, helper native Deno check, diff checks and official Supabase Edge
  Runtime 1.74.3 full-source bundle passed. Only one task-owned capped container
  ran at a time and none remains.
- Full `npm run build` passed once the MSI capacity guard permitted it. Vite
  7.3.6 produced 128 JS chunks; actual `client-schedule` app code occurs in 11.
  The later auth-only backend delta does not change frontend build inputs.
  Existing Browserslist age / chunk-size warnings remain. No dependencies added.
- The existing company Chrome profile `CG (cgproductionhouse.com)`, signed in as
  `info@cgproductionhouse.com`, was reused. Existing app permission was already
  Allow all and was not changed. Refresh tools completed its spinner cycle, but
  that alone does not prove catalogue adoption in an agent session.
- One new company read-only ChatGPT acceptance conversation was created using
  the existing Dynamics app. Its completed response reports both
  `list_video_tracker` and `update_video_tracker` available in the fresh catalogue.
  Company context resolution timed out, then returned an internal error; actual
  bootstrap, tracker read and permissions remain unverified. No website sign-in
  was requested, staff chat altered or test business row written. This is fresh
  agent discovery evidence, not successful production read/write acceptance.
  Native UI access worked; browser-extension access remained unavailable.

## Separate production database incident — recovery approval pending

At 10:44 SAST the Supabase health advisor reported critical
`log_data_api_error_rate_high`: **100% of 23 requests failed across two consecutive
five-minute periods**, observed `2026-12-02T08:44:48Z`. This evidence and earlier
PostgREST timeouts predate final connector106. The project dashboard says
**Unhealthy**, although management project state still says `ACTIVE_HEALTHY`.
The latter does not establish Data API/database readiness. A fresh advisor read
at08:56:09Z still reported100% of19requests failing; recovery is not assumed.

Two bounded read-only SQL attempts timed out. Do not keep retrying unavailable
SQL or tell the owner to sign into the website to resolve a backend failure.
PostgREST logs show Warp timeout-manager termination and notification refresh500;
Postgres logs show statement timeouts57014. The function106 module itself boots.
The global status page did not identify a matching Ireland-region outage.

Database observability, last-hour chart through approximately10:33 SAST:
NANO compute, memory usage396.24MB, memory commitment1.84GB marked **SEVERE**,
CPU11.88%. Several connection/disk metrics could not load. This suggests memory
pressure but does not prove the responsible workload. A displayed missing/zero
metric is not proof that data was lost. No workload, worker or other-agent process
was stopped and no paid compute change was made.

Concrete recovery prepared in the existing company Supabase session: one restart
of **CG Dynamics' Project**, ref `ehtjfntukiwbgptqgbzy`, on its current plan.
General settings warns the project will be unavailable for a few minutes.
CA approval has been requested for this distinct production interruption; no
restart has occurred. Do not pause/delete/upgrade the project, alter config,
rotate credentials or retry publication during recovery.

After approval/recovery: check dashboard health, one bounded database read and
normal installed company OAuth context/bootstrap; then exercise the freshly
discovered tracker tools with an exact authorised read. A genuine later tracker
update must verify its saved revision/receipt; do not create fake live writes.
If the database remains unavailable, capture the new evidence and escalate the
specific project incident instead of repeatedly restarting or adding capacity
without a cost approval.

## Continuity

Source belongs in existing PR #1005; no unrelated staff/frontend release or merge.
Vercel git deployments remain disabled. The previously blocked full-build gate is
now satisfied for committing this source. PR #1005, #381 and the ops handover carry
the release and incident. The Google Control Centre destination remains
unidentified; no guessed sheet write was made. Existing tabs, pinned sessions,
other lanes and all authentication credentials were preserved.
