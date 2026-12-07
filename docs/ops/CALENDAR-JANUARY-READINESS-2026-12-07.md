# January CG Calendar readiness — 7 December 2026

CA assigned this existing MSI Codex session to develop the operational CG Calendar
and ChatGPT workflow for the end-December transition. January 2027 readiness is
the target; this receipt does not declare the Microsoft cutover complete.

## Current owner and live workbook

- Agent: **Nolan Dynamics Codex — CA MSI**, key `dynamics-codex-ca-msi`.
  Existing chat title: Nolan Agent 2 Codex — CA MSI, session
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
- Owner issue: #712; Microsoft coexistence #325; supervision #381. Source branch
  `codex/calendar-january-readiness-20261207`, base main `b524a9f9`.
- Draft review: [PR #1009](https://github.com/CGProductionHouse/CG-Dynamics/pull/1009).
  Feature source `64de890a`; later documentation-only receipts do not alter the
  tested runtime. The PR is unmerged and the feature is unreleased.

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

`npm run build` passed (TypeScript + Vite 7.3.6). Actual entry
`index-BvHDaztr.js` and 49,291-byte `CompanyCalendarPage-1ZfWBLoz.js` contain the
real people controls/RPCs. Scoped ESLint, strict pure-helper TypeScript and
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
The owning PR records its exact final head; tested runtime source is `64de890a`.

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

## Continue this same task

The January acceptance still needs recipient-aware My Day/task/notification
readback, Content Run crew integration, staff self-service policy/role acceptance,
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
