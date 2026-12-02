# Workbook controlled release — 2 December 2026

Owner requested one exact MSI prebuilt stage, followed by the two reviewed
workbook migrations and Studio connector rollout, signed-in stage acceptance,
same-deployment promotion and one genuine Studio Codex report. Product lane is
existing PR #990; hosting gate is #679. This is a release receipt, not another
scheduler or workbook implementation. Nolan Cloud owns backend rollout; MSI owns
the sole Vercel upload/promotion. No older workbook artifact is substituted.

## Promoted deployment and retained rollback

- Supplied archive `CG-Dynamics-workbook-54ab-staged-prebuilt.tgz`, 79,883,855bytes,
  SHA256 `93e1b21b129b28f5f33bd70d5e8610fe9e4a928a66ee046544cc927244ba3f7a`.
  All340 unpacked files matched raw archive content; no extra output or symlinks.
- Existing MSI CLI59.1.3 authenticated as `cgproductionhouse`, correct project
  `prj_jHVsExoStNjI7ikqlJyXZx26Ahuu`, team `cg-dynamics-projects`.
- One authorised command: `vercel deploy --prebuilt --prod --skip-domain
  --archive=tgz --scope cg-dynamics-projects --yes`.
- **READY stage:** `dpl_Fep93pikMhxDvWW8FLxgnUgFX1zC`,
  https://cg-dynamics-8ef8i7vuq-cg-dynamics-projects.vercel.app .
  Production target with domain assignment disabled; no remote application
  compilation. CLI confirmed prebuilt output and application build0ms.
- **Now serving:** the same `dpl_Fep93pikMhxDvWW8FLxgnUgFX1zC`, independently
  read back as READY/PROMOTED after one successful `vercel promote` command.
  No second upload or application build. **Retained rollback:**
  `dpl_C97JNzQ87dHZFQh6w7VA9cyRtu89`, source
  `54ab1ab412a034ce7768ac8d968566a0c42fe3b1`, confirmed serving immediately before
  promotion. Do not redeploy either artifact to repeat this release.

Pre-upload billing UI showed3.26/20USD included, leaving16.74USD against the
16.70USD serving reserve. Existing15USD on-demand budget/Pause100% inspected
without changing it. Only0.04USD margin; usage is delayed, not a guaranteed future
balance. Static footprint44,736,066bytes +function41,472,539bytes. Official storage
list price0.10USD/GB-month per metric supports a small incremental estimate, not
a binding quote or authorisation for on-demand usage. Recheck actual credit before
any promotion; no cap, plan, billing, retention or hosting setting changed.
Post-stage current-cycle CLI ledger (18Nov08:00UTC onward) reports3.278445USD
resource effective cost, leaving an indicative16.721555USD included balance;
resource billed cost rounds to0.00USD. Plan-seat fees excluded. This still exceeds
the16.70 reserve at observation, with only0.021555USD headroom; delayed metering
and other ongoing usage remain material limits. The same ledger was refreshed
immediately before promotion and still exceeded the reserve. No settings changed.

## Independently verified stage checks

Protected login, Work/Nolan, client dashboard, staff performance and privacy routes
boot with200 and `index-COW8M_OO.js`. Invalid guideline returns404/noindex.
Hosted entryJS/CSS and MyWorkPageJS/CSS all match exact package SHA256.
These are route/asset checks, not successful authenticated page acceptance.

## Exact backend rollout by Nolan Cloud

Existing company Nolan Cloud session was used for coordination; no staff messages
or duplicate release worker. Backend handoff ZIP SHA256:
`2711588321096c339b30e3b60d064ee83ab7ab0e0627ba4c2d794a8119bec1cd`.
Both raw SQL hashes were independently verified before rollout and again against
production migration-history statements afterwards:

| Reviewed source | Stored production receipt | SHA256 |
| --- | --- | --- |
| `20261202110000_nolan_workbook_agent_lanes.sql` | `20261202115815_nolan_workbook_agent_lanes` | `7b45467105c63d618ae196e5d1044be46b0f7c5d678445c64b5b99ee41719fc1` |
| `20261202110100_nolan_workbook_studio_pilot.sql` | `20261202115836_nolan_workbook_studio_pilot` | `1034e3fb31da0b9a892cc4a3789b1154ff2d32430345014c1c9994ae75b25275` |

Nolan Cloud applied these in order and released the reviewed three-file overlay
on actual MCP107, preserving the other74 of77files and existing OAuth/settings.
Independent management readback: **MCP108 ACTIVE**, `verify_jwt=false`,
`import_map=false`, hosted bundle SHA256
`744ffea4c062779d922fb354d353e000afb3df981c7d32dc9838c73d25ee1454`.
Normal installed company OAuth bootstrap independently succeeds as admin and
advertises69actions:67existing plus `read_workbook_studio_pilot` and
`report_workbook_studio_pilot`. Website login is not required for these connector
actions. Fresh catalogue adoption on Studio itself is still a separate check.

Independent SQL catalog checks: RLS enabled on both new tables; anon and
authenticated lack direct SELECT/INSERT. Browser RPCs executable by authenticated
but not anon, with management checks in their reviewed bodies. Core writer not
directly executable by anon/authenticated/service_role. Pilot RPCs executable only
by service_role among those roles. All five functions SECURITY DEFINER with empty
search_path. Catalog assurance is not a genuine signed-in staff/client role test.
MSI performed read-only receipt/security verification; no improvised SQL changes.

## Signed-in stage and live acceptance — passed

The owner subsequently completed normal Windows verification and stage sign-in.
MSI did not enter a PIN, expose credentials or change security settings. Genuine
company Admin stage acceptance showed Agent: Unassigned, Claim task, and agent/
computer filters separate from the unchanged human owner. Nolan Cloud's independent
15:40 SAST receipt verified all seven roster choices and the exact master task ID.

After promotion, signed-in company live Work/Nolan also showed Agent: Unassigned,
Claim task and agent/computer filters with human owner unchanged. Nolan Cloud
independently recorded the same production acceptance on the exact task. Live
All five original live smoke routes return200 with index-COW8M_OO.js; invalid
guideline remains404. No assignment or synthetic report
was made to test these controls. Genuine hosted non-manager/client acceptance
remains distinct from the catalog and isolated security tests above.

## Exact remaining acceptance — genuine Studio report

Actual Studio Codex's 16:10 work was saved as an attributed legacy task comment.
Its session advertised the pilot actions in bootstrap but had not mounted them.
That comment is not a structured report. Nolan Cloud is coordinating existing
company app metadata refresh and the actual Studio session on DESKTOP-M1VHEJF.
Actual Studio must read its current assignment/revision, submit its own real work
with stable idempotency, and read back the exact event/task/agent/progress/check-in.
Do not impersonate Studio from Cloud/MSI or replace another agent's assignment.
Only Studio may then be marked verified; all other agents remain unverified.
Manual pilot success does not establish unattended scheduling. No further deploy,
migration or new permission is needed for this acceptance.

Cloud confirmed the final handoff was saved, but could not reach the existing
Studio chat through a supported delivery route. Both tools are server-advertised;
their actual Studio mounting and first event remain unverified. Continue in that
original Studio session at its next legitimate wake; do not start a replacement
writer, alter schedules or ask another agent to report under Studio's identity.

## Durable records

Stage ID/URL and readback are on existing Work→Nolan task
`7f413d31-17cd-4761-b2e9-a031c1343444`, marker
`cg-workbook-msi-stage-ready-20261202` and `cg-workbook-msi-promoted-live-20261202`.
Independent Cloud markers record staged and production Agent acceptance.
PR #990/#679 carry bounded release receipts;
#381 and this operational handover carry the cross-lane status. Private packet,
route/asset outputs and noncredential JSON receipt remain under
`C:/Users/chris/.codex/artifacts/workbook-release-20261202` (handoff ZIP in Downloads).
No original dirty checkout/other-agent source, Microsoft, ads or content changes.
Exact Google Control Centre destination remains unidentified; no guessed write.

Promotion receipts: PR #990 comment7351133034, #679 comment7351133780 and
#381 comment7351134585. Hosted UI acceptance and route checks are complete;
structured Studio reporting is the explicitly retained acceptance gap.

Earlier MCP106/database-outage notes below the handover are historical: #381's
recovery owner subsequently restored service and corrected Nano→Micro at verified
zero incremental price. Do not repeat a restart/resize from the older pending note.
