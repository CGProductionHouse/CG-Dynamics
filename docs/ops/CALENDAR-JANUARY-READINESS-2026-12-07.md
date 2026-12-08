# January CG Calendar readiness — 7 December 2026

## 8 December, 01:38 SAST — UI release packet prepared; frontend NOT live

Frozen release source: `009b6da726bf48a7d103fdf914750370bc7e9583`, PR #1009,
same Agent Two/task `626d7233-9c23-498a-9597-15cd29a932b7`. CA's phone
screenshots show the old serving frontend. A public read confirmed its manifest
still starts at /admin/assistant. The new source starts at the role-aware root,
redirects the guarded legacy Assistant route to Hub, removes the actual floating
chat composer, and keeps notification/day-context consumers. Calendar keeps
People accessible and moves ordinary filters and duplicate evidence behind
compact controls. Existing errors, exact IDs, role checks and audit remain.

Recovered serving workbook source and Agent controls are preserved. Actual
rendering reproduced its pale-green outlier; append-only, strictly staff/Nolan
scoped CSS now matches the neutral workspace. Original workbook functional
files/styles and PR #990 ownership remain intact. No second shell, new package,
permission change or broad #995 assistant/backend retirement.

Local evidence:
- Core frozen receipt f92461e0: 4,530 total / 4,513 pass / 0 fail / 17 explicit
  skips and all 27 browser fixtures; TypeScript/app build pass. Unit/SQL results
  originate at 79ef613d; later corrections were QA-only. Resume receipts verify
  exact allowed diffs and every reused successful log. Historical failed and
  interrupted runs remain recorded, not relabelled as passes.
- Final 009b6da7 follow-up changes only scoped CSS and its new browser fixture:
  114 focused repeat checks, build, scoped lint/diff, workbook 1440/375/390/430,
  staff/Calendar/People/task/Work 1440/390, Hub 1440/375 pass. Client benchmark
  images remain pixel-identical at 1440/390. These are local isolated fixtures;
  the workbook's offline Tracking unavailable notice is not a live health verdict.
- Private composite receipt: calendar-readiness-20261207/cg-ui-release-009b6da7.json,
  LOCAL_UI_RELEASE_ACCEPTANCE_PASS. Do not rerun unchanged full suites.
- Separate production-configured prebuilt prepared locally (never QA dist):
  CG-Dynamics-calendar-workbook-009b6da7-prebuilt.tgz,
  SHA256 `ff47fd39e3a9c1a738489b1ecefac0ed20bdee5eeb67c872553986f73516a091`,
  79,811,261 bytes, 333 output files. PREBUILT-RECEIPT.json pins source, tree,
  config and output hashes. Only already-shipped public configuration; its
  digest independently matched the active project publishable key. No secrets
  or sessions copied. Original reviewed preview-function closure/config/assets
  retained, except the new compiled index.html. Compiled anonymous five-route
  smoke passes at 390/1440; this is not hosted authenticated acceptance.

Fresh deployment read still shows READY
`dpl_Fep93pikMhxDvWW8FLxgnUgFX1zC`, immediate rollback. Older C97/54ab backup
is preserved. No upload, promotion, remote build, billing/hosting/DNS change.
Last verified company usage: 5.08/20 USD included, 14.92 remaining,
18 Nov–18 Dec cycle, up to one-hour lag; existing 0/15 USD on-demand/Pause
protection unchanged. Later existing-company-tab attempt returned Debugger
unattached; stopped without restart/session copying or repeated auth requests.
Prior 16.70 serving reserve is not silently waived. Exact frontend release and
fresh budget/reserve approval under #679 are still required; no new allowance
is approved by this record.

Only own native progress/task comment changed in production. Fresh readback
confirmed Agent report `d636e7b7-d9b1-4191-9227-94c0c4c5a2de`, state blocked
pending release authority, and task note marker UI release packet 009b6da7 /
ff47fd39. No duplicate agent/task or ownership release. Calendar migrations
20261207200223/20261207200307 and MCP109 are already live: DO NOT replay them.

Next gate: exact CA authorization, fresh serving/usage check, ONE production-target
prebuilt stage, legitimate signed-in staff/client/Agent-route acceptance, then
promote that SAME deployment only if checks pass. Stop on budget/auth/stage
failure, preserve Fep, no automatic retry. Real staff notification sends, physical
phone push/cross-device freshness and hosted role/assignment verification remain
explicitly unverified. No claim that every button, every device or all app areas
are live-ready. Google Control Centre exact target was not recovered; it has not
been updated and no guessed tracker write was made.

## Combined acceptance correction — 7 December, 23:56 SAST

The frozen combined run at `dece6680` completed:4,530 total,4,509 pass,
4 fail,17 explicit skips. Its failed receipt/log are retained; it is not a
release pass. All four failures are traced: old duplicate-panel copy, obsolete
Assistant-route expectation, a legacy unhashed preview-image fixture and the
source connector's cg2 link version versus the already-serving cg3 projection.
Updated the first three expectations to the intended current contracts and
aligned the one connector source constant to the saved, verified live MCP109
file. The helper is exactly equal after that correction; no backend release.
Legacy cg2 links still resolve and hostile/private preview URLs remain refused.

All69 affected checks pass with disposable SQL enabled, zero skips. The first
targeted invocation omitted the synthetic public environment and failed setup;
its log is retained separately. Corrected invocation supplied loopback fixture
configuration. Combined build and diff checks pass. Fresh frozen full acceptance
is next; this is not a claim that the previous failed run passed. No runtime
frontend change since `dece6680`; the source-version alignment already runs live.

Current serving/rollback remains Fep93pik. The fresh company usage read showed
5.08/20USD included usage (14.92 remaining), cycle18Nov–18Dec, up to one-hour
lag. Existing0/15USD on-demand pause protection is unchanged. The previously
protected16.70USD serving reserve is not cleared by this receipt; exact #679
frontend release authority remains required. Only existing public frontend keys
were inspected without printing their values; no new keys, privileged credentials,
session copying, cloud upload, production data or staff notification changes.

## Legacy overlay correction — same combined candidate

The floating plus in CA's screenshot is the legacy in-app chat launcher. It is
now removed from the actual staff shell, with its obsolete fullscreen hiding and
desktop padding. The shared day publisher remains for Hub consumers, notifications
still load after the critical shell, and mobile navigation remains available.
No connector, legacy backend, archive data or broad #995 retirement patch changed.
The layout no longer imports/mounts that composer; the existing source file stays
untouched for #995/history.36 focused shell/startup/context/legacy-component checks
pass. The staff browser fixture no longer stubs the composer: it advances past
background startup, verifies notification refresh ran and confirms the actual
layout has no Open CG Assistant control.1440/390 checks pass.

The first full combined run at364ff7a3 was deliberately interrupted by stopping
only its identified unit-test driver tree, so this final UI correction could be
included. Its incomplete receipt/log is preserved and is NOT accepted evidence.
No user browser/staff process was stopped. A fresh frozen run is required after
final build. Acceptance logs now stream directly to private files rather than
buffering the entire suite in MSI memory; all exit/totals/stable-tree checks remain.

## Phone screenshot corrections and combined source — 7 December, 23:10 SAST

CA's real phone screenshots show the old live interface and legacy Assistant
entry. This is a production-visible gap, not a completed design release.
Reproduced the exact startup cause: manifest `start_url` and notification fallback
both point to `/admin/assistant`. New manifest uses role-aware `/`, keeps installed
identity/scope, generic notices open the Hub, and the old guarded assistant URL
replace-navigates to the Hub for already-installed shortcuts. Client/recovery
routing and authentication guards stay intact. This is a bounded startup fix;
PR #995 still owns broad assistant/backend retirement, and none of its backend,
connector, migration or permission changes are pulled into this release.

Calendar's ordinary filters now sit behind a native accessible disclosure with
an active-filter count. People remains directly reachable. The large amber
duplicate banner becomes a compact manager-only Review/count action; exact-ID
comparison, source evidence, confirmations, missing-capability refusal and audit
history remain in its panel. Real load/save errors remain visible. The first
floating filter attempt intercepted People clicks in browser acceptance; filters
now expand in page flow, so they cannot cover other controls. Imported Lucide
filter/close icons retain foreground contrast and names; no bespoke icons.

Combined source integrates the already-serving `54ab1ab4` baseline into this
Calendar branch, then restores only the recovered four workbook UI files and
their render regression. Both documentation conflicts retain current and
historical receipts. No included historical workbook SQL/MCP106 was applied or
added. No dependency, production permission, Microsoft or other-agent runtime
change. Existing website/preview-logo assets and Vercel function include closure
are retained from the serving baseline; automatic Git deployment stays OFF.

Actual Calendar Day/Work week/Week, crew, controls and full save/cancel/retry/
recipient/freshness fixtures pass at1440/375 after disclosure-aware selectors.
Actual combined staff shell/Calendar/People/task/Work and client-style-isolation
fixtures pass at1440/390, with screenshots under `combined-review`.26 startup/
push/core-controls checks pass. Initial combined Nolan selection:147pass/3fail;
three stale historical/source assertions and Windows file-URL test imports were
corrected. The eight affected checks now pass, including an offline preview that
explicitly refuses agent RPCs and still excludes production auth/backend code.
Preserved-dependency/client-brand/viewport checks pin the actual pre-combination
source, not November's obsolete isolated candidate. Focused lint0errors/warnings.

Combined build passed before the final inline-filter CSS refinement; final build
and a frozen full combined acceptance run are next. Earlier4,406/27-browser
acceptance belongs to the pre-combination runtime and is not a claim for this
larger candidate. Live readback still serves READY
`dpl_Fep93pikMhxDvWW8FLxgnUgFX1zC`, which is the immediate rollback for a new
candidate. No frontend/cloud upload, promotion, billing/settings change, new SQL,
backend replay, real staff send, impersonation or credential/session copy.
The existing #679 budgeted one-stage/same-stage promotion gate remains; never
upload either synthetic QA dist. Same task/agent, native report
`117d49bb-98de-4e42-a441-71b0791466c2`; continue this source, not another UI lane.

## Workbook source recovery — 7 December, 22:34 SAST

Same task/PR/agent. Supported company Chrome access returned for one bounded
source-recovery increment. Downloaded the previously listed
`CG-Dynamics-Studio-workbook-release-preflight.zip`, SHA-256
`364e50a6f5017f3c3eb8a8e9cb737245edce19c89f7595765885ab04443bb7fb`.
Its three entries are frontend/migrations patch, historical MCP106 patch and
release preflight. No supplied commands, SQL or MCP patch were executed live.
The separate Studio reporting patch remains undownloaded after transport failed;
the preflight ZIP already contains the reviewed UI source needed for this check.

The frontend patch applies cleanly to exact `54ab1ab4` in a disposable Git index,
producing private tree `955224c0d376b528659c854a56a72bb744916162`. Materialised
that tree outside the repo with existing dependencies, no package installation.
Private TypeScript/Vite build passes. Six workbook ownership/render tests pass,
zero skips; first invocation omitted synthetic environment and was corrected,
not treated as product failure. No working-tree/code/other-lane changes.

The supplied original prebuilt archive retains owner-approved SHA
`93e1b21b129b28f5f33bd70d5e8610fe9e4a928a66ee046544cc927244ba3f7a`.
Unpacked workbook JS/CSS independently match those exact archive entries.
Recovered workbook `MyWorkPage` JS is119,963bytes, same as the supplied release,
and identical after normalising **only eight-character asset filename hashes**;
normalised SHA `2f972e66b83ee9e911f60941d34783d5e5cb61c8dbb944587f1b539b0cca6b0f`.
Workbook CSS is byte-identical, SHA
`fd06e1dbc79f9638ac626713e80844d4caf99c46f74f6af5d1d152ba197de42e`.
This materially recovers the Agent-controls source without reconstructing JS.

126/133 JS/CSS modules match after asset hash normalisation. One other difference
is verified public fixture URL only. The remaining six (`api`,
`ClientPortalLibrary`, `contentWorkflow`, `index`, `MetaIntegrationPage`,
`publicContentGuidelines`) were then parsed with TypeScript and compared after
canonicalising local bindings, known public Supabase fixture configuration and
asset hashes: **all six canonical ASTs match**, public property/export names
preserved. Six diagnostic checks prove local renames compare equal while changed
properties, exported names, operators and values compare unequal. No extra/missing
modules. This explains the build differences; it is not raw byte identity, full
combined runtime acceptance or hosted verification. A preliminary scanner-based
comparison could not account for minifier binding changes; its inconclusive
receipt is retained alongside the successful AST diagnostic.

Configuration values were not printed/copied into the handover. Private scripts,
hashes, build/tests and both comparison receipts are in
`calendar-readiness-20261207/workbook-source-review`.

Next safe increment: prepare and verify an isolated combined Calendar/recovered
current-workbook candidate, preserving #990 and serving overlays. Do not apply
included old workbook migrations/MCP106 or deploy either synthetic build. Exact
staged frontend/role/device and #679 gates below remain.

## Current acceptance and approved backend release — 7 December, 22:18 SAST

Same PR #1009, task `626d7233-9c23-498a-9597-15cd29a932b7` and **Nolan Agent 2
Codex — CA MSI**. Runtime `e171e7c30bb63b623ac82dc0232b023203b2fe9e` adds the
Teams-reference Day, Work week and Week time grids alongside Month and Agenda.
It keeps SAST dates, all-day/due rows, overnight clipping, keyboard navigation,
manager-only time-slot creation and phone scrolling in the existing Calendar.
Opt-in People and timing filters use exact current membership IDs. Overlap review
distinguishes shared-person collisions from unknown end times or missing crew;
it does not claim Outlook free/busy. Client Schedule and Planner remain separate.

### Same-runtime full local acceptance

Final receipt `cg-local-launch-bbff1da3c48e-resumed.json` is
`LOCAL_CODE_ACCEPTANCE_PASS`, stable tree, completed 20:00 UTC. Full supported
suite on frozen `9396b18f588a8a5413cb421b04fc91e5dea633e2`: **4,423 total,
4,406 pass, 0 fail, 17 explicit skips**, zero cancellations/todos. Seven mandatory
disposable PostgreSQL groups ran; optional staff PGlite groups also ran. The 17
skips are the separately gated Instagram SQL (16) and optional registry SQL (1).
The Windows Bash setup fixture remains explicitly excluded, not passed.

TypeScript/build and all **27 browser fixtures** pass. The original full run
stopped at a stale report fixture expecting a comparative platform winner from
Facebook-only data. QA commit `bbff1da3c48ec80b89aee27c0456a51678508e29` changes
only that assertion. A private controller verified identical runtime, lockfile,
test files and hashes of all 18 reused successful logs, then ran the remaining
12 browser fixtures serially. This is verified same-runtime evidence reuse, not
a second whole-suite run on bbff. Earlier failed receipts remain preserved.
No production reporting logic was changed to satisfy that assertion.

Calendar Month/Agenda/Day/Work week/Week, crew/recovery, Planner and staff shell
checks passed on desktop/phone viewports. Gallery `neutral-review/app-review.html`
contains 17 actual local screen pairs, labelled sample data. Client overview
screens remain byte-identical at 1440/390. Build/app-bearing graph/scoped lint
and diff checks pass. The local QA dist uses synthetic loopback settings:
**NEVER upload it**. Viewport tests do not prove physical Safari or real push.

### Exact CA-approved production release — complete; do not replay

CA explicitly approved the two Calendar migrations and MCP108 overlay after full
local acceptance, excluding frontend/Vercel, actual staff test sends, Microsoft
and other-agent changes. Official migration calls assigned these history IDs;
local filenames now match the applied history while SQL bytes remain unchanged:

| Applied version/name | SQL SHA-256 |
| --- | --- |
| `20261207200223_calendar_event_people` | `1dba279e6d1a26f2385a1c90ef4c5e25e42882b9e60a45bd3666d698f9e83965` |
| `20261207200307_calendar_people_notifications` | `165f3bf0ac2ac79558c82eb3ed98a1a0442645251811251e96136c42bc190d62` |

Original reviewed version labels were `20261207085503` and `20261207120237`.
Do not replay the original versions. Fresh history/object reads confirmed both
applications, both enabled notification triggers and zero assignment rows,
receipts or new Calendar notices. No backfill, real event or staff test send.
37 focused checks pass after the filename-only alignment. Eleven private
compatibility checks also passed with production's existing `now()` timestamp
trigger semantics; no timestamp function change was required.

`cg-dynamics-mcp` is **109 ACTIVE**, bundle SHA-256
`5e6100eec6b2ca9000a706d3c9d43bef35192bb68320a1ec68abf4683fbce871`.
Three existing files changed, three helpers added, **74 unrelated hosted files
byte-identical**. Independent source readback matched all 80 uploaded files.
JWT/import-map settings, existing OAuth, permissions, secrets and other functions
were preserved. All 69 existing action schemas/annotations remain; two Calendar
tools were added. Company ChatGPT's existing CG Dynamics app was refreshed once:
its actual UI now lists 71 actions (36 write/35 read), including
`get_calendar_event_people`, `set_calendar_event_people` and updated `get_my_day`.
Live authenticated My Day readback returned membership state `available`, complete
event range and no errors. No new assignment write or staff notification was used
as a production smoke test; personal ChatGPT discovery was not checked this turn.

RLS/ACL readback confirms anon denial, active staff read-only membership access,
no authenticated direct writes, manager-guarded set RPC and service-only MCP
bridge. The private receipts schema has no caller usage/direct access. Security
advisors add the expected deny-all private-table info and two guarded public
SECURITY DEFINER wrapper warnings; existing anonymous exposure is not expanded.
Role denials, revision/idempotency and recipient changes passed isolated SQL.

### Remaining release and real-device gates

The new Calendar/staff **frontend is not live**. Existing workbook deployment
`dpl_Fep93pikMhxDvWW8FLxgnUgFX1zC` remains serving; keep
`dpl_C97JNzQ87dHZFQh6w7VA9cyRtu89` as its recorded rollback. No Vercel operation
or budget/hosting change occurred. Last fresh cycle receipt remains below the
protected serving reserve; #679 and exact new frontend authority still apply.

Recovered company ChatGPT document
`CG-Dynamics-workbook-agent-assignment-review.zip` (SHA-256
`7ab23ae3c866bbff7a12462b2e06915fe4b44c544861a9196188616aee7d0503`)
contains original and PR990 Agent-control patches. README identifies original
isolated base `3edfacca` (not in local Git) and PR990 base `dd998fba`. This is a
source-recovery lead, **not yet proof of the complete serving overlay**. Current
Calendar branch has no NolanOverview source, so the patch correctly refuses to
apply here. Do not substitute old main, reconstruct minified JS, overwrite #990,
or apply the workbook SQL included in that source package. Company Library also
lists a Studio preflight ZIP/reporting patch; retrieve through the existing
company session when browser control is usable. Latest source-viewer navigation
lost browser transport; no browser restart, credential copy or session change.

Next: reconcile the recovered patches with the matching serving workbook source,
prepare/test one combined source artifact, then exact authorised staged release
and signed-in admin/staff/denied-client/phone acceptance. Real notification
delivery, receiving-device click, cross-device freshness and authorised staff
assignment write/readback remain explicit controlled acceptance gates. This
backend release does not prove any of those, nor the January Microsoft cutover.
Own native report `d879bcb5-7dc2-4208-89ab-61d04556be1e`, Active, recorded
22:18 SAST/next23:18 SAST; same original claim and task. No unattended wake proved.

## Historical control acceptance — runtime caeec47d (superseded above)

CA explicitly requested Teams-like operation and button-by-button testing. This
continues the same checklist, task and PR #1009. Source runtime is
`caeec47d1306fb3f57d717f138acd9c71fc90831`, after the accepted neutral design.
Actual company Chrome Teams Calendar and Dynamics were inspected read-only;
company identity was visible in both. Existing workbook tab was owned by another
browser session and was preserved; separate temporary inspection tabs were used.
Teams exposes Today, date navigation, Day/Work week/Week/Month and New event.
Dynamics currently implements Month/Agenda; timed view parity is still open.

Four reproducible defects fixed in the existing Calendar:

- A phone date tap opened a day panel without a way to add an event there. The
  manager-only Add event now opens the existing draft on the selected SAST date;
  ordinary staff cannot use the shortcut. Named close/imported icon, trapped
  keyboard focus, Escape/backdrop close, restored date focus and an empty state
  are verified. It does not create a record until the existing save flow runs.
- Clearing the native month picker admitted an empty month. Reuse the existing
  planner month validator to retain the last valid month.
- A successful online/background refresh updated the calendar behind the open
  day panel but left its copied event rows stale. Day details now derive their
  rows from the same current visible events/tasks. Overflowed events remain
  reachable and opening a refreshed row uses the latest observed event.
- Event Type, Location, Status and Notes labels were visually present but did
  not identify their fields. Native labels now target exact controls.

### Control coverage in the current calendar/task lane

PASS below means the actual local component/handler with isolated data/auth or
private SQL, not a production write. No blanket all-app/button verdict is given.

| Controls / behavior | Actual evidence | Result / limit |
| --- | --- | --- |
| Today, Prev/Next across year, month selection/clear, refresh/in-flight refusal | Calendar controls1440/375 | PASS |
| Month/Agenda, Events/Planner layers, all eight event filters | Calendar controls1440/375 | PASS |
| Desktop date add; phone day add/empty state; close, backdrop, Escape, focus return/trap | Calendar controls1440/375 | PASS; staff create shortcut refused |
| Overflow +more / phone busy day, every returned event reachable; open latest row after online refresh | Calendar controls1440/375 | PASS; six fixture events, no live source writes |
| Title/type/start/end/all-day/location/status/notes, new-event Close, discard decision | Controls + full Calendar1440/375 | PASS; local draft/mutation transport only |
| Create/Save, null/error/lost-response exact-ID readback, Retry readback, newer/foreign record refusal | Full Calendar1440/375 + focused SQL | PASS isolated; production create/role acceptance remains |
| Cancel event, Keep event/Confirm cancellation, history, duplicate-click/in-flight guards | Full Calendar1440/375 + focused cancellation tests | PASS isolated; no real event cancelled |
| People select/remove, Save people, Check saved people, revision/refusal/retry, inactive/directory failures | Full Calendar1440/375 + Calendar people SQL | PASS isolated; both new migrations not released |
| Duplicate Review, Open native/Outlook, Close, declined confirmation, error/reviewed IDs+revisions | Controls1440/375 + identity tests | PASS isolated; successful production supersession not attempted |
| Client visibility eligibility, Turn on/off failures/replay/dirty guards | Controls eligibility + actual-handler tests | PASS isolated; no publication or live share toggle |
| Exact notification event link, invalid/missing/retry and draft protection | Full Calendar1440/375 | PASS isolated; real notification delivery/device click is OPEN |
| Planner Board/Grid/Calendar/Charts, filters/history, assignment/date/status/notes/checklist save, archive/retry | Planner1440/375 + SQL | PASS isolated; real staff role/device acceptance OPEN |
| Staff shell, navigation, My Day, task drawer, People and client style isolation | Staff shell1440/390 | PASS isolated; not every specialist/admin button |
| Day/Work week/Week time grids, crew availability/conflict acceptance | Actual Teams reference only | OPEN local implementation/acceptance; do not advertise as implemented |
| Provider connect/disconnect, invitations/role grants, billing, publishing, broad Microsoft actions | Explicit protected boundaries | NOT exercised live; do not use a button sweep to authorise them |

221 focused tests pass0fail0skip; existing private PGlite ran both calendar SQL
cases. Full Calendar and Planner browser acceptance passes1440/375; shell passes
1440/390. Initial Planner invocation omitted its required synthetic environment
and could not mount the grid; with that environment it passes, no Planner source
change. Early selector guesses in the new test were corrected before the real
failing assertions were recorded. Before logs reproduce missing phone action,
invalid month, missing field label and stale day readback; after/final pass.

Build/actual app graph pass: entry `index-CP3QHOkn.js`546,592bytes links
`CompanyCalendarPage-DsB-CAXK.js`52,658bytes containing the actual new controls.
CSS `index-Co2d-s34.css` unchanged. Changed-page ESLint zero errors/warnings;
existing broader six warnings remain unchanged. Diff check passes. Build uses
synthetic loopback values and MUST NOT be deployed. Logs under the same private
`calendar-readiness-20261207`: `calendar-controls-*`, with day screenshots in
`neutral-review/calendar-day-controls-{1440,375}.png` and shell in `control-review`.

### Current release facts and exact gates

Live deployment freshly read back READY as
`dpl_Fep93pikMhxDvWW8FLxgnUgFX1zC`; retain it serving. Its supplied archive and
previous rollback remain in the existing workbook release record. Do not rerun
that release or assume the labelled54ab base includes the later workbook overlay.
A non-mutating Git merge-tree against54ab reports only two doc conflicts
(`CG-DYNAMICS-OPS-HANDOVER`, `CLIENT-OPENING-VIEWPORT`), but this is a preliminary
tracked-source check, not exact prebuilt-source or combined runtime acceptance.

Company Vercel UI current18Nov–18Dec cycle:5.06/20USD included used, indicative
14.94USD remaining, below the protected16.70USD serving reserve. Existing sole
All Metered Resources budget remains0/15USD on-demand after included credit,
notifications50/75/100%, Pause projects100%. No settings changed. UI warns usage
can be one hour old. Full/weekly billing catalogue reads exceeded4MB; one daily
slice is not a cycle total; CLI59.1.3 failed to parse returned JSONL. Do not derive
reserve clearance from partial ledger reads. Exact combined source/artifact,
rollback, fresh eligible budget/release authority and stage role/routes/phones
remain required before any cloud action.

Fresh migration history query returns neither `20261207085503` nor
`20261207120237`/their exact names. Both file hashes unchanged. These releases and
controlled real staff/device/notification checks remain unapproved/unperformed.
No production feature SQL/Edge/frontend change, Vercel operation, real staff
notification, Microsoft write, provider/account/content/publication change.

Own native report `2a93e234-7e14-474e-bdf3-70e8db9a36fa`, Active, recorded
19:45 SAST/next20:40 SAST, on the same original claim/task. This is not proof of
an unattended wake. Further independent local work remains: timed Day/workweek
and crew/conflict acceptance, while the exact live workbook overlay is recovered.

CA assigned this existing MSI Codex session to develop the operational CG Calendar
and ChatGPT workflow for the end-December transition. January 2027 readiness is
the target; this receipt does not declare the Microsoft cutover complete.

## Current owner and live workbook

- Agent: **Nolan Agent 2 Codex — CA MSI**, key `dynamics-codex-ca-msi`.
  CA confirmed this exact roster/chat name on 7 December. Existing session
  `01a0bd6e-b8d9-7693-b55a-30f926814341`, computer CA-MSICyborg15.
- Canonical task: `626d7233-9c23-498a-9597-15cd29a932b7`, readiness due
  31 December. Human owner remains CG Production House Admin.
- CA directly authorised this registration/task creation. The existing roster
  received one label row, with no user account, role, credential or grant change.
  Readback: nine roster rows, exactly one for this identity.
- Actual signed-in company Work → Nolan claim read back **Active**, with progress,
  next action and 7 December 12:00 SAST check-in. Independent database receipt:
  `d4116a2b-a575-4a95-9b58-0b76fcc72e78`, recorded 08:52:10.46174 UTC.
  Exactly one claim event; this is a real current-session report, not another
  agent's identity or unattended-run verification.
- Later progress refresh encountered unattached browser control. All sessions/tabs
  were preserved; the same task received a connector progress comment and fresh
  readback instead. No additional native Agent report is claimed from that failed
  UI refresh; the original Active claim/check-in remains historical evidence.
- Superseding live workbook report `d724593c-040f-4c85-a9f3-6a005270884c`
  was recorded 7 December 13:24 SAST after CA's explicit name correction.
  The existing roster row was renamed in place: nine agents, one exact label,
  original claim retained. Report state Active, next review 14:00 SAST; exact
  session, task, PR and continuation action are recorded for Nolan Cloud.
  Update this same native report stream after every material increment, blocker
  and before handoff, with evidence/revision, next action and future check-in.
  Task comments supplement the native Agent report; they do not replace it.
  This saved continuation record does not establish that remote waking works.
- Owner issue: #712; Microsoft coexistence #325; supervision #381. Source branch
  `codex/calendar-january-readiness-20261207`, base main `b524a9f9`.
- Draft review: [PR #1009](https://github.com/CGProductionHouse/CG-Dynamics/pull/1009).
  Initial feature source `64de890a`, original documentation head `64aab889`.
  The directly Teams-referenced UI follow-up is a later runtime change; its exact
  verified revision is recorded in the PR. The feature remains unreleased.

## Verified gaps and first local increment

The live Add Event form and company connector expose one free-text assignee.
No canonical event-people table exists in production. A saved string does not
prove three staff identities were assigned. Live December Calendar and the
authenticated company connector were inspected without creating a test event.

Actual component testing in Pacific/Kiritimati also reproduced a SAST date bug:
opening January Add Event at 09:00 produced **31 December at 21:00** from the
offset-free draft. The local fix creates an explicit +02:00 instant. No stored
event was rescheduled to fix this presentation/draft problem.

The first source increment adds native-event People:

- Existing active staff directory; several exact staff IDs on one event.
  Unknown/inactive/client identities are rejected. Staff can read; managers
  assign. Existing permissions are not silently widened for January.
- An explicit people save is separate from event-details save. Unsaved details
  and crew drafts cannot silently replace one another. Clear/replacement is
  deliberate; no automatic legacy-name backfill.
- One transaction locks the event revision, replaces membership, synchronises
  existing assignment display text, and stores the immutable original receipt.
  Previous lead text remains in that receipt. Older writers cannot contradict a
  managed list through the old free-text field. Times, notes, status, client
  visibility and Microsoft identity are unchanged by assignment.
- Stable caller/request key and exact readback; same-key retry returns the
  original result. Current state is separate from historical receipts. Definite
  revision refusal reloads for review; uncertain transport preserves the attempt.
- Linked/partially linked Outlook, superseded, removed, completed/cancelled and
  Content Run crew records are not silently converted to native assignments.
- Two prepared MCP actions: `get_calendar_event_people` and
  `set_calendar_event_people`. Existing OAuth/context is reused; no website
  cookie, login recreation or new permission scope. Dates/names must be clarified
  when ambiguous; resolve staff before writing. Assignment is not an invitation,
  reminder, new task or Microsoft write.

For an authorised native shoot: resolve the staff → create the exact event with
the existing action → read people/revision → save all intended staff IDs → read
the current result. If the event lands and people fail, report partial completion;
reuse that event rather than creating another. An uncertain people save is read
using the original request key before any retry.

## Verification and release boundary

All implementation is **local / source only**. The calendar feature migration
`20261207085503_calendar_event_people.sql` is unapplied. It adds one public
membership table, private receipt storage, manager/staff-guarded RPCs, a
service-only dual-identity bridge and display-integrity guard. Anonymous/client
access and direct authenticated membership writes are denied; the private core
has no API-role execution grant. No existing operational writer is replaced.

Final focused verification: **150 tests / 150 pass / zero skips**, including the
actual new PostgreSQL migration in private disposable PGlite, the real MCP helper,
frontend RPC helpers, exact tool catalogue/context exposure, calendar creation
ACLs and retry recovery, revisions, cancellation, visibility and source identity.
The private runner is pinned PGlite 0.3.16; this is isolated SQL execution, not
production PostgreSQL or a live new-tool ChatGPT call.

Actual local page/panel browser checks passed at **1440px and 375px** with a
Pacific/Kiritimati browser timezone. Both separate January 09:00 SAST checks pass.
The normal fixture covers multi-person save/readback, dirty draft guards, lost
response recovery without a second write, definite stale refusal, unavailable
directory with saved names retained, inactive-person removal and keyboard close
protection during an in-flight people save. The latter was first reproduced as
an actual failing browser assertion, then corrected and rerun on both widths.
Data/auth/transport are synthetic; no live event or physical phone was tested.

The initial `npm run build` passed (TypeScript + Vite 7.3.6). Its actual entry
`index-BvHDaztr.js` and 49,291-byte `CompanyCalendarPage-1ZfWBLoz.js` contained the
real people controls/RPCs. The later Teams UI follow-up has its own fresh build
and bundle receipt below/in the PR; do not reuse these old hashes as its proof. Scoped ESLint, strict pure-helper TypeScript and
`git diff --check` pass. No Deno binary is installed, so whole hosted-index Deno
validation is not claimed. Existing bundle-size/Browserslist warnings remain;
no package upgrades were made to silence them.

The initial broad local run finished **4,362 total / 4,308 pass / 23 fail /
31 skips** before the final affected-test corrections. Five failures were strict
new-tool catalogue/count/guard expectations, corrected and included in the final
150 passing tests. Two are unchanged baseline navigation assertions expecting an
older `renderNav` signature; both their tests and navigation implementation are
unchanged from main. Sixteen were environment failures (eleven SES shell tests
selected missing WSL bash, five certificate tests lacked OpenSSL on PATH).
The bounded environment/connector rerun passed **127/127, zero skips**, selecting
already-installed Git Bash/OpenSSL for that command only. No machine PATH or
software installation changed. All sixteen environment failures and the three
extra affected connector assertions pass there; the five changed catalogue/guard
assertions also pass in the final 150-test run. Two unchanged baseline navigation
assertions remain; their test and actual layout/navigation Git blobs match main.
Do not describe combined reruns as a frozen clean all-suite pass or hide the
original optional SQL skips. Failed/reproduction runs are not acceptance.

Private logs and current synthetic desktop/phone proofs are in
`C:/Users/chris/.codex/artifacts/calendar-readiness-20261207/` and Windows Temp;
no credentials, user conversations or live client data are included in this PR.
Migration SHA-256:
`1dba279e6d1a26f2385a1c90ef4c5e25e42882b9e60a45bd3666d698f9e83965`.
The owning PR records each exact tested source revision and the final head.

Keep #679: no Vercel upload/build/promotion, paid dependency, live calendar schema,
MCP deployment, Microsoft sync/apply, account linking or provider change was made.
Only the expressly requested workbook registration/task/claim changed live data.
The private test-only pinned PGlite package is outside the repository; application
dependencies and lockfile remain unchanged.

Release preparation: review the exact migration and current hosted MCP overlay,
apply separately authorised SQL before exposing the new controls/actions, then
verify manager/staff/client behaviour on that exact hosted revision. The helper
explicitly reports `CALENDAR_PEOPLE_NOT_RELEASED` if the RPC is absent. Deployment
rollback means restoring the previous application/MCP revision while retaining
membership and immutable audit evidence; do not drop data to make an old UI work.
Any legacy writer attempting a contradictory assignee label must use People
instead. This needs checking against the current live connector before release.

## Direct Teams interface reference — 7 December follow-up

CA explicitly required the actual Teams interface as a reference because staff
already know it. Opened Teams Web in the existing company Chrome profile,
verified the profile menu identifies **info@cgproductionhouse.com**, opened
Calendar, the view menu and the untouched New event form, then closed that form.
No meeting, invitation, attendee, assignment, calendar setting or Microsoft sync
was saved. The web calendar is the current embedded Outlook calendar inside
Teams, not a reconstructed screenshot or a connector data response.

Browser DOM control timed out. Native CUA inspection succeeded after making the
existing company window visible; no browser restart, profile copying, sign-in,
remote debugging port, credential extraction or new software was needed. Other
company tabs and sessions were preserved. Never infer UI review merely because
a tab opened: actual Calendar/view-menu/form controls were read and the desktop
screens were visually inspected. Private messages/events/screenshots are not
copied into source control.

| Observed in the actual company Teams session | Dynamics decision |
| --- | --- |
| Today, previous/next arrows and a clear date range grouped together | Group Today → Prev → Next → displayed month in the existing toolbar. |
| Explicit Day / Work week / Week / Month menu; Week currently selected | Name the implemented view **Month**, retain Agenda and existing `calendar` state. Day/work-week timed views are still to implement and test. |
| Prominent New action and New event form title | Use **New event** consistently in current primary/empty-state actions and the create drawer. |
| Invite required attendees directly below the title, with named staff suggestions | Put the exact Dynamics **People** controls immediately below Title, before scheduling/details. Preserve active-staff resolution and assignment-only wording. |
| Compact start/end control, location below, optional meeting switch | Keep explicitly labelled Start/End/Location; add real label/input associations. Do not add a Teams-meeting switch without the actual service. |
| Right-side day timeline and Scheduling Assistant | Per-person availability/conflict acceptance remains outstanding; the existing global overlap warning is not attendee free/busy. |
| Single Save/meeting invitation semantics | Keep the existing explicit event/people save boundary honest until a reviewed atomic create-with-people flow exists. Do not call assignments invitations or claim reminders were sent. |

The immediate follow-up is a small local UI change in PR #1009, not a new shell,
colour scheme, calendar authority or staff workflow. Phone Dynamics must retain
the same title → people → schedule order and readable touch targets. Teams'
physical phone/native app was not inspected; no mobile Teams parity is claimed.
The existing calendar fixtures now verify the new labels, title/people/time DOM
order, unchanged saved-month handling and that unimplemented views are absent,
alongside the prior role/save/recovery checks. Exact follow-up checks and source
revision are recorded in the PR receipt.

Teams-referenced follow-up verification: **150/150 focused tests, zero skips**
rerun on the updated page; actual **1440px/375px** fixtures pass the new labels
and title → people → schedule order, all prior save/role/recovery guards and
no horizontal overflow. Separate January09:00 tests pass at both widths.
Scoped page ESLint, production build and bundle/diff checks pass. Fresh app entry
`index-Ds97KOdF.js` and 49,738-byte `CompanyCalendarPage-6QWMDL9i.js` contain the
new labels, accessible input IDs and real assignment RPCs. The unchanged SQL
hash remains the original reviewed value; no new migration/backend change.
Initial follow-up fixture attempts found a cold-load navigation timeout and a
stale single-fieldset scroll selector; bounded DOM-ready navigation and the
actual scroll-container selector replaced those setup assumptions, then the
complete fixture passed. Neither failed attempt is counted as acceptance.
Synthetic phone/desktop proofs: private artifact directory,
`teams-reference-phone.png` / `teams-reference-desktop.png`.

The live workbook was refreshed from its last-known snapshot; the same exact
agent/task and In progress status are visible. Native report controls below the
viewport were not submitted; no fresh native Agent event is claimed. Use the
normal authenticated connector for the exact task progress/readback receipt.

## Recipient readback — local follow-up, 7 December

Reproduced a concrete recipient defect before editing: the actual My Day builder
returned no event for a two-person `Camera operator; Producer` display label,
even when canonical membership included that exact staff profile. The isolated
regression failed with `[]` instead of the exact event ID. ChatGPT My Day also
returned company calendar context without separating personal assignments.

The same PR now adds a read-only shared recipient reader over the existing
`company_calendar_event_assignees` model. Active staff IDs, not split names or
substring matches, decide membership. Canonical IDs override stale display names
and different people with the same name. Unmanaged legacy exact-name matches
remain explicitly labelled `legacy_name` / Recorded by name. Truly absent schema
is reported as legacy-only; other read/transport/invalid/duplicate/foreign-page
failures return unavailable and discard partial evidence. Nothing is backfilled.

- The reader requests exact event-ID chunks100 and stable pages250, validates
  every row, refuses duplicates/foreign IDs and honours the schema's32-person
  bound. More than1000 candidate events is an explicit unavailable read, never
  an implicit truncation or a verified zero. No per-person query fan-out.
- UI My Day and existing Hub/shared-assistant context use the same evidence.
  Multiple recipients retain one canonical event each. Unassigned company events
  appear separately as Company calendar; they cannot inflate personal Current,
  Next, assigned work, due counts or capacity. Calendar failures show incomplete
  coverage and observed-count `+` indicators, not a clear day/no-work assertion.
- MCP `get_my_day` keeps `calendar_events` as explicitly labelled company
  context, adding `assigned_calendar_events`, per-row `assignment_basis` and
  `calendar_assignment_status`. Its existing staff context still selects the
  effective staff ID; the admin OAuth principal is not substituted for a person.
  Calendar overlap now uses explicit SAST day bounds, stable order, and excludes
  cancelled/completed/superseded/source-removed events. A501-row sentinel caps
  the read at500 and reports incomplete range rather than silently stopping20.
- Existing task, deliverable and Microsoft ownership/write paths are unchanged.
  No new tool, scope, dependency, migration, grant or notification is introduced.
  The original assignment migration hash remains unchanged and unapplied.

The SQL fixture now saves real membership using the exact migration and reads it
back through the actual recipient helper as an authorised staff role. Separate
actual SDK/handler tests check the exact SAST/identity/status/range request and
company/personal distinction. Existing My Day component fixtures were extended
with canonical synthetic membership, foreign-owner and read-failure cases at
375/390/430/1440px. These transports are isolated; no real staff account is
impersonated, logged in or changed. The old browser fixture's obsolete headline
selector was updated to the existing Current/Next cards without changing that
accepted layout. Final **268/268 focused tests, zero skips** pass, including prior Calendar,
MCP exposure/context, task ownership/completion and My Day sharing/noise contracts.
Scoped lint and strict shared/MCP helper typecheck pass. The production build
passes and the real app entry `index-D6NRz545.js` references
`MyWorkPage-7wyumVfN.js` (73,057 bytes), containing the new My Day controls;
`workforceMyDay-BrTjCuLm.js` contains the actual recipient query/coverage logic.
Actual My Day component fixtures pass375/390/430/1440px with no DB/auth/provider
calls, including unavailable-coverage labels and preserved Current/Next/history.
The full existing Calendar component/save/role/recovery fixtures also pass1440/
375px. The earlier22-test integration run passed real SQL assignment → staff
recipient readback. The broad268 run first caught one obsolete source assertion
requiring unconditional No assigned work; the conditional unavailable/empty
contract was corrected and the complete scoped run repeated green. The older
whole-suite navigation assertions/optional skips remain documented above; this
is not a claim of rerunning all4,362 tests or hosted/physical-phone acceptance.
Private synthetic previews: `recipient-myday-phone.png` and
`recipient-myday-desktop.png` in the existing private artifact directory.
The owning PR records the exact final source revision.

This is still SOURCE ONLY. #1005 touches the same MCP entry point; release must
apply this narrow reviewed readback patch onto the exact current hosted overlay,
not replace it with this older base. Hosted staff/client/manager and company
ChatGPT acceptance remain required after separately authorised release. This
adds recipient readback, not background freshness, push notifications, invitations,
event-specific Open deep links or per-person free/busy or a completed Teams cutover. Notification delivery and
cross-device refresh are the next acceptance gate; Content Run crew remains on
its existing authority. Only normal progress/comments on this existing mission task are written live;
no operational event, staff assignment, Microsoft/provider or Vercel change.

## Continue this same task

Recipient-aware My Day readback, bounded visible-page freshness and canonical
notification/outbox generation are implemented/tested locally. January
acceptance still needs authorised hosted release/role/ChatGPT verification,
actual device notification delivery and cross-device acceptance, Content Run crew integration,
staff self-service policy/role acceptance,
day/work-week scheduling and per-person conflicts, plus a controlled cutover
rehearsal on exact current Microsoft identities/revisions. Do not call month and
agenda views a full Teams replacement. Microsoft documents its calendar views
and attendee scheduling separately: [calendar views](https://support.microsoft.com/en-us/teams/meetings/customize-your-calendar-in-microsoft-teams),
[attendees and scheduling](https://support.microsoft.com/en-us/teams/meetings/schedule-a-meeting-in-microsoft-teams).

The new assignment controls/actions must pass genuine hosted manager/staff/client
and company ChatGPT acceptance after the separately approved SQL/backend/frontend
release. Fixture success is not live plugin or physical-phone acceptance. Keep
Teams/coexistence in operation until the cutover is verified; do not globally
disable Microsoft because the target date is January.

PR #1006 owns Studio room bookings. PR #991 owns social publishing; the existing
Planner/Microsoft reconciliation lane stays separate. CG Calendar never reads
`monthly_deliverables` as its event feed. The Calendar source blob is identical
between current main and the approved 54ab workbook base before this patch, but
the next frontend release must integrate onto the exact current approved app
source and preserve both workbook and Website changes. Never deploy this older
base wholesale. Refresh current hosting headroom/rollback at that release gate.

The exact Google Control Centre destination is still unidentified in the existing
handover. No guessed spreadsheet or second workboard was created.

## Notification and freshness follow-up — 7 December

Reproduced the actual My Day component staying empty after a remote assignment
and focus/visibility return: the browser regression timed out looking for the
new assignment. The existing page read only on mount. The new local fixture now
verifies assign/remove, failure/recovery and an old in-flight staff read arriving
after an identity change. No production staff identity or session is used.

- My Day and CG Calendar now request fresh data on visible/online return and at
  most one fallback poll per minute while open. Lifecycle bursts coalesce, one
  read stays in flight, background/offline reads are deferred, and scope/unmount
  disposes timers/listeners. No new Realtime channel, credential or write. This
  is bounded polling, not an instant-update or laptop-off guarantee.
- Calendar keeps the page visible during background reads. Editors defer refresh
  until closed; no draft is replaced or saved. An enabled dated-Planner overlay
  refreshes through its existing reader, without rerunning recurrence writes.
  My Day discards old profile completions. Failed refreshes warn that data is
  stale, suppress unverified no-work/capacity/count assertions, and recover on a
  successful read. Existing accepted styling and all role/save guards remain.
- Canonical Calendar Open/notification links now identify the exact event. The
  existing staff read resolves its month, refuses invalid/foreign/superseded/
  removed results, and never writes. A link arriving during another event draft
  waits for the user to close it; no editor is silently replaced.
- New unapplied migration `20261207120237_calendar_people_notifications.sql`
  requires the original assignment migration, whose hash remains unchanged.
  It adds two private trigger functions, no new public table/RPC/grant/schedule.
  Actual original SQL first demonstrates that saved people produced no notices.
  The follow-up emits only added/removed exact active staff after an immutable
  receipt. Lost-response replay, same people and reordering do not repeat notices.
  Native event title/time/location/status changes notify current canonical
  recipients; no-op retries, internal notes, Microsoft/Content Run sources do not.
  Generic notice text excludes names, client titles, times, notes and locations.
  Client and inactive recipients are excluded. No legacy-name inference/backfill.
- Existing `notifications` RLS, `queue_notification_web_push` and durable
  per-device outbox remain the transport. Isolated PostgreSQL executes the real
  assignment migration, follow-up, notification policies and existing queue
  function. It verifies own-recipient reads, forbidden direct writes, active/
  inactive/expired subscriptions, retries, deltas, cancellations and rollback if
  transport queuing fails. Queued rows are not sent/delivered evidence. No worker
  dispatch, real staff notification or subscription action was performed.

The same existing task and native Agent report carry current progress, next
action and future check-in under **Nolan Agent 2 Codex — CA MSI**. Do not create
another task/agent or infer unattended waking from a saved report.

Release remains protected: integrate onto the exact current live app and #1005
MCP overlay; obtain explicit approval for both reviewed Calendar migrations and
the precise backend/frontend release; then use an expressly authorised exact
staff/event/device fixture for genuine signed-in role, company ChatGPT, recipient
refresh and push acceptance. Production notification workers/settings and real
staff test sends remain untouched. No Vercel operation is authorised here.
Notification-only rollback stops new fanout by dropping `calendar_people_notify`
from `calendar_people_internal.receipts` and `calendar_event_notify` from
`public.company_calendar_events`, then their two private functions. Preserve all
assignments/receipts/notices/outbox evidence; already sent pushes cannot be
recalled. Do not apply that rollback or delete queue/history without approval.

Validation for this follow-up: **270 scoped tests:269 pass, zero failures, one
unchanged optional Client Schedule post-assets Docker fixture skipped**. The
new Calendar assignment/notification PostgreSQL fixtures executed, not skipped.
The first broad selection lacked synthetic Supabase environment values and
failed50 existing env-dependent cases; rerunning with explicit loopback URL and
synthetic publishable key resolved them without changing their implementations.
No production credentials were copied. Final actual My Day and full Calendar
component fixtures pass375/1440px, including partial-source failure, late old
staff response, exact-event route, stale pending-link re-read, empty/missing
link recovery, draft protection and existing save/role/history regressions.
Five deterministic lifecycle tests cover coalescing, one-in-flight reads,
hidden/offline/editor deferral, disposal and rejection without retry storms.
The existing push URL helper and actual service-worker push/click handlers were
also executed in a VM with synthetic devices. This proves exact-link retention
in simulation; it does not prove a provider/device delivery or installed PWA.
Scoped lint is clean. The first build caught the missing optional typed
`microsoft_source_removed_at` field; its read-only event type now includes it.
The PR records final build/bundle verification and exact runtime revision.
The new notification migration SHA256 is
`165f3bf0ac2ac79558c82eb3ed98a1a0442645251811251e96136c42bc190d62`.

Verified runtime revision: `fae989b7ee0f2f2b814286f802351330b733e2b1`.
Final local production build and emitted app graph pass: entry
`index-BD4h6Dns.js` (532,735bytes) links `CompanyCalendarPage-yBMJFPDx.js`
(52,097bytes; new exact-link/recovery controls) and `MyWorkPage-BBFjQcN0.js`
(74,157bytes; new partial/stale refresh controls). No vendor-only bundle.
Private evidence stays in `calendar-readiness-20261207`: `freshness-reproduction`,
`freshness-focused-final`, `freshness-browser-final`,
`freshness-calendar-browser-final`, `freshness-build-final`, `freshness-lint`
logs; disposable SQL/worker-click fixtures live in the PR. Source review found
no release-blocking code issue for this local increment. Separate real worker
retry/target-role/device audits are still required before claiming push delivery
acceptance. No hosted worker or subscription was inspected/changed by these tests.

Other non-owner-dependent work remains: deterministic crew/role integration
acceptance, timed Day/Work week views and per-person conflict presentation in
this same lane. Actual physical-phone delivery/cutover acceptance and production
rollout require the separate exact release/test gates above. Teams coexistence
and its Microsoft sync hold remain unchanged.

## Approved client-portal appearance applied to staff — 7 December

CA explicitly made the existing client portal the visual benchmark for the
whole staff workspace, with Calendar and assignments first. Inspected
`ClientPortalShell` and `ClientPortalHome` directly, then attached the same
near-black background, restrained teal/warm light, rounded surfaces, white pill
actions and readable typography to the existing staff shell/shared components.
This is a presentation layer on the existing UI, not a second navigation, task,
calendar or component authority. Existing directly inspected Teams interactions
remain: Month/Agenda, date navigation, event drawer and canonical multi-person
selection. The operational month now starts on Monday; event dates do not move.

The deeper visual pass covers Calendar, its People chooser, My Day/assigned work,
the daily-task drawer and the canonical Planner Team Board/assignment drawer.
Navigation uses 24 unchanged imported Lucide SVG assets, pinned0.468.0, with
upstream licence/provenance. No package/lockfile or runtime dependency change.
Existing boards/history/views are grouped in a wrapping toolbar; canonical
identity, keyboard selection, inactive/read-only handling, status/priority cues,
save/retry/readback and dirty-close behavior remain. Daily-task fields now have
associated labels, human-readable choices and expandable task history. Private
staff audit information is retained. Phone fields are16px to avoid focus zoom.

Shared styling is explicitly staff-scoped. Client-portal descendants are excluded
even inside staff preview. Actual unchanged client overview screenshots are
byte-identical before/after at1440/390px once the existing logo fallback finishes;
computed styles also stay equal when a staff wrapper is added. Early screenshots
captured that asynchronous fallback before completion; the fixture now waits for
it. No client content, approval/publication boundary, data/permission, Microsoft
integration, notification transport or schedule truth changed in this pass.

Final focused run:364 tests,363 pass, zero failures, one unchanged optional Client
Schedule post-assets Docker fixture skipped. Calendar assignment/notification
and guarded Planner SQL fixtures actually executed locally. The first run's
single failure was the old sidebar-width source assertion; updated it for the
new64-unit width. Browser checks caught a duplicate details heading, saved-name
text fragmented by initials and search-icon padding precedence; these were
corrected and the complete affected flows rerun.

Actual React browser checks pass Calendar/Planner1440/375px and redesigned
shell/People/My Day/task editor1440/390px, with synthetic local data and no live
mutations. They cover save/role/revision/retry/history guards, selection, mobile
menu search, collapsed navigation, labelled task assignment and client-style
isolation. The Planner fixture now renders the actual ClientPicker rather than
leaving an empty mock in the screenshot. All external requests are blocked;
read-only dummy Supabase responses remain loopback-only. This is Chromium
viewport acceptance, not physical Safari, hosted staff or provider acceptance.

Private evidence: `calendar-readiness-20261207/design/review.html`, before/after
PNGs and `design-focused-final`, `design-calendar-final`,
`design-browser-baseline`, `design-browser-final`, `design-planner-final` logs.
Screenshots contain synthetic work/people and are not production data evidence.
Build/lint and exact verified revision are recorded in the final PR receipt.
The two original Calendar migration hashes above remain unchanged and unapplied.

Nolan identity/task/claim remain unchanged. The existing native report stream
records this increment; no duplicate project/task/agent was created. Exact Google
Control Centre reference remains unidentified; no guessed tracker was written.
Shared components now propagate the staff appearance across their consumers,
but bespoke legacy routes are not all individually visually accepted by these
six screens. Continue their bounded review and timed Calendar views in this same
lane. Production release must still integrate with the exact current app and
hosted overlays, preserving #1005/#1006/#990/#991 and the Microsoft hold. No
deployment/Vercel, real notification, Calendar SQL or feature release occurred.

Verified visual runtime: `a2c20f695cccbac317cb83842ea38e13ad1c1089`.
Production-mode local build passes with Vite7.3.6; emitted entry
`index-CbmQ0dH6.js` (546,592bytes) references actual
`CompanyCalendarPage-DnsZYfxG.js` (51,184bytes) and
`MyWorkPage-DXFFKwzb.js` (74,593bytes). Canonical Planner is embedded in the latter,
not a standalone chunk. The first inspection incorrectly expected a separate
Planner chunk; corrected the graph check and verified its actual Team Board and
assignment labels in MyWorkPage. `index-CxoUBdFJ.css` contains the staff design and
client exclusion. All24 passive imported SVGs checked for executable/external
references. This local build uses synthetic loopback test values, not deployment
environment values; **never upload/deploy this dist**. Prepare any approved release
on the actual current app/hosted overlay and correct release environment.

Scoped lint: zero errors, five unchanged TaskDetailDrawer warnings (three unused
disable comments and two existing effect dependencies). No unrelated task-effect
behavior was changed to silence them. Existing Browserslist age/chunk-size build
warnings remain; no package refresh or raised limit. Diff checks pass.
Additional evidence: `design-build-final`, `design-bundle-final`,
`design-lint-final` logs. No full-suite or live acceptance is claimed.

Fresh native report `3aa9f078-2984-4d11-8034-8b37c40fc4c7` recorded16:58 SAST,
Active/next review17:30 SAST, and same canonical task connector note both read back
with exact runtime. Only these owner-authorised own workbook writes occurred live.
Source task remains in_progress and original claim/session retained. The saved
future check-in does not prove unattended wake execution.

## Neutral palette correction and wider staff screen acceptance

CA liked the Calendar screenshot and rejected the separate solid green task
surfaces. Runtime `015bf2aa9eba774be6a780b9a1e670f120c21522` replaces those fills
with neutral charcoal tokens, keeping teal for restrained accents. Shared staff
headings, controls, cards and tables now carry the accepted direction across Hub,
Work, Content, Clients, Client Schedule, Reports, Performance, Marketing, Users,
System and Integrations. Existing navigation/flow/callbacks and role/source/data
contracts remain. UsersHub and provider edits are presentation only; no auth,
invite, account, provider or permission implementation changed. Imported icons
replace letter placeholders using the same24 existing licensed assets; no new
dependency. Error borders, priority/status cues and client exclusions are retained.

Actual main-shell previews now show Team Board and assignment controls together,
using clearly marked example work rather than exposing regression-case labels as
a different-looking client app. The neutral-card criterion is asserted in the
browser. `neutral-review/app-review.html` contains15 desktop/phone screen pairs,
a tested screen picker and phone toggle. All images decode and its phone view has
no horizontal overflow. Samples are not evidence of real client/staff/provider
state. The client overview PNGs remain byte-identical1440/390 against the previous
accepted source, and nested-preview computed styles remain equal.

Existing workspace browser adapters now render actual shared cards/buttons/page
primitives via `scripts/lib/staff-workspace-visual.mjs`, retaining bounded fake
reads and blocking non-local requests/writes. Actual Directory actions use the
current native ActionSheet, replacing a stale fixture selector for an old summary.
Reports execute the real pagination helper over a fake read-only query. The full
Client Schedule fixture reuses actual pure status/date rules and checks Grid,
Board, Calendar, Charts and Year views. Initial stale fixture data contracts
(async past-date helper, malformed month concatenation and expecting an event
title in the default calendar) were corrected without changing production logic.
The full Users shell exposed a local no-discovery dev prebundle issue for Router's
CommonJS cookie dependency; adding the already-installed Router to that fixture's
prebundle list resolved it. No package installation or auth source fix was needed.

Final221 focused checks pass, zero failures/skips. The first run skipped two
existing Calendar SQL cases because the local PGlite selector was unset; reran
the same selection with the existing private engine and both SQL cases executed.
Actual Calendar/Planner1440/375px save/role/retry/draft tests pass. Main shell,
Calendar/People/My Day/task/Team Board/Content1440/390px pass. Remaining main
workspace fixtures pass1440/375px; provider truth tests pass all28 scenario/width
combinations at375/390/430/1440. No real notifications or provider calls. This
remains Chromium viewport acceptance, not hosted staff, Safari or hardware proof.

Build, actual emitted app graph and diff checks pass. Entry
`index-CvynSZwy.js` (546,592bytes) links12 actual staff route chunks;
`index-Co2d-s34.css` contains the neutral tokens and client exclusion. Scoped lint
has zero errors and six existing warnings: five TaskDetailDrawer warnings and the
unchanged ReportsManagement effect dependency. Neither existing effect was
rewritten to silence it. Existing size/Browserslist warnings remain. Local dist
uses loopback QA values and MUST NOT be uploaded as a release packet.

Evidence under the same private `calendar-readiness-20261207` directory:
`neutral-focused-final`, `neutral-lint-final`, `neutral-build-final`,
`neutral-bundle-final`, `neutral-gallery-final`, `neutral-acceptance-*`,
`neutral-finish-*`, `neutral-final-*` logs and `neutral-review` PNGs/gallery.
Earlier failed fixture logs are retained for diagnosis, not presented as passes.
Source main was freshly fetched and remains `b524a9f9`; existing owner PRs retained.

Same native report `a767f737-eb2e-4398-a0eb-165fa1791b31`, Active, recorded19:11
SAST/next20:00 SAST, and same-task note preserve the original claim/session and
next action. No duplicate work record. Both Calendar migration hashes and their
unapplied status remain unchanged. Only authorised own workbook progress/task
writes occurred live. No deployment/Vercel, account/config/provider/Microsoft,
client content/publication or real notification change. Exact current live/hosted
overlay integration, both SQL releases and real staff/event/device test approval
remain mandatory. Continue timed Day/Work week, crew and conflict acceptance in
this same lane; do not declare January cutover or every specialist route accepted.
