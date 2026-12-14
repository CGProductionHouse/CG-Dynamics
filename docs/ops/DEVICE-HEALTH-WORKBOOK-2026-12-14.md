# Device health in Nolan workbook — 14 December 2026

CA requested one shared place for each machine's morning health result and an
exception brief from the existing Nolan Cloud supervisor. This uses the existing
Nolan workbook and canonical operational tasks. No new application, table,
scheduler architecture, credential, public reporting store or Vercel release.

[Open all health records](https://www.cgdynamics.co.za/admin/work?tab=nolan&nolan_query=health).
The signed-in company Admin page actually displayed five matching records:
four device lanes and the fleet record. Existing Franco history was reused.

## Exact records and verification

| Machine and existing agent | Canonical task | Latest verified finding | Daily delivery evidence |
| --- | --- | --- | --- |
| FRANCO, MSI Thin 15 B12VE; Nolan Franco Codex — Franco MSI Thin | `926c6a44-a94c-438b-a09b-1202b312578f` | **CRITICAL**, 10:56 SAST: C: 27.8 GiB / 1.49%; memory commit 90% at sample. Detailed SSD counters and some update availability remain unverified. | Same 07:20 heartbeat and signed-in catch-up. Exact saved prompt read back; genuine daily task receipt and native agent report saved. |
| WIN-47536BCIOFB, MSI Katana A15 AI B8VE; Nolan Katana | `ab90d8b6-e9fe-4b15-bdfb-87986a0dad9c` | **ATTENTION**, 10:52 SAST: C: 574.7 GiB / 62.3%; low RAM at the snapshot, unresolved prior USB issue, staged updates and unavailable detailed SSD counters. | Same 08:30 heartbeat / existing Windows collector and 15-minute catch-up. Exact saved prompt and genuine dated task receipt read back. |
| DESKTOP-KV99A35, Studio KG / PC 2; Nolan KG - Studio PC 2 | `d1c03dd8-264d-4150-8ede-4eadba9d6631` | **ATTENTION**, actual native report 10:55 SAST: active NVIDIA 610.88 versus staged 621.47; installation unverified. Do not repeat an already-satisfied approval request. | Native health heartbeat saved and read back, reporting after existing 07:00/sign-in collection. Hourly catch-up deduplicates to one morning report. |
| DESKTOP-M1VHEJF, Studio Main PC; Nolan Studio Office PC Codex | `9a1171a3-a585-4502-b072-6fc47805e94a` | **CRITICAL**, genuine host check 11:15:52 SAST: E: 457.35 GiB / 4.91%, G: 80.80 GiB / 0.87%; F: 193.57 GiB / 5.20% warning. G remains below its existing 150 GiB reserve. Basic six-disk status OK; detailed SSD counters denied and live update availability unverified. | Existing 08:15/sign-in morning dispatcher now includes the separate health contract and a safe local collector. Actual task receipt, owner, saved files and enabled task independently read back. Future scheduled delivery remains to be observed. |

Fleet/supervisor task: `127e46b7-7e38-4cda-bd55-666d74c64376`, **in_progress**.
The existing native roster already contained Franco and Studio KG; their genuine
agent events were independently read. Katana has a real health task and dated
receipt, but formal roster/agent-claim acceptance was not established in this pass.
Do not impersonate another registered agent to fill that gap.

“Katana” and “MSI Katana” currently resolve to **one verified host**, not two.
Four distinct requested non-CA machines were independently reached. If CA means
another Katana, obtain its exact host/owner before adding a second identity.
CA's own MSI is a distinct device, outside these four requested health checks.

## What changed

The previous Franco prompt retained healthy/unchanged results locally. Katana
reported only in its conversation. Their actual existing agents received the
reporting correction and used native automation updates. Independent readback
confirmed active prompts, original names, target chats and cadences:

| Host | Automation | Saved prompt SHA-256 |
| --- | --- | --- |
| FRANCO | `12d0810c-e233-4355-b5c9-0668fea1dd47` | `2b7eb9f14cc10fbc54ae756d2be2525a9617c1dd3ca50d57d7fc99113f59fc1c` |
| Katana | `katana-daily-health-review` | `f2f8142527f6efb0fae25cff14b31ad66648bdf0b03cff030f0f8f557e27aaeb` |
| Studio KG | `8871557c-f756-447d-9589-c3533f1a7797` | `456698f0eed02d30d6d691c018679de6e7a71bb61a16024e2682e79e16f76336` |

Native event proofs: Franco `74589c38-ec91-4741-8ead-e6f4502ca609`;
KG `cd4ead41-585f-4eb3-ac06-ad2695c224ba` (earlier receipt
`60f1fd59-1114-4ad5-8e79-faef348b51d8`). Katana's actual task receipt carries
`device-health:WIN-47536BCIOFB:2026-12-14:morning`. Its task readback explicitly
distinguishes manual write acceptance from tomorrow's scheduled delivery.

The initial queue commands warned that automatic resume could not find a default
daemon. Those warnings did not justify duplicate dispatch: subsequent actual
workbook writes and prompt readbacks proved Franco, Katana and KG picked up.
Main's one queued message is `01a273cd-05c0-7320-bead-e4626cccb6f6`, existing
chat `01a17e1c-6f6c-7f51-8f44-7abd804107e3`. Reusing its **existing** private
control-socket resume helper returned **active writer** protection. No second
message, interruption or daemon launch followed that probe. The existing writer
subsequently picked up, confirmed its health ownership, integrated the health
check into its same morning dispatcher and saved the actual 11:15:52 host result.
Root independently read back the device and fleet receipts, collector, prompt,
and enabled Windows task. The original 08:15/sign-in, 12:45 and 16:10 triggers
remain present; this did not revive the paused video dispatcher.

Main saved-file SHA-256 evidence:

- `studio-health.txt`: `de226e4f163bc52e9703ae39db6c76750e3afb60ed7153e337292ed945126d1c`.
- `studio-health.ps1`: `539b22752d323ea8835237f21effa0de8a5192dcd18114003d4ec788c088a970`.
- Existing `checkin.py`: `d1afe7c700a23dbcf63078fc6a4e66b6508ea17d8f8d1759774c7cc528ccab01`.

The collector refuses a different host, queries cached updates offline, keeps
denied fields unverified, samples CPU three times, qualifies event providers
and exposes the log cap. The receipt uses the stable dated morning marker.

## Supervisor and alert contract

The actual company **Nolan Cloud Dot** was found in the existing company Chrome
session, not substituted with the paused local Nolan Schedule chat. It
acknowledged the handoff and independently saved
`[cg-fleet-supervisor-receipt-20261214]` on the exact fleet task at 11:03 SAST.
Its receipt actually read all four records and KG's separate event stream,
flagged Franco, carried Katana/KG attention and Main's reporting gap, and retained
the same morning schedule. Native UI acknowledgements and the independently
reread fleet receipt establish this handoff; they do not prove a future run.
The new 11:07 Main capacity finding was subsequently saved and sent to Cloud.
Cloud independently saved `[cg-fleet-supervisor-main-baseline-20261214]` at
11:10. Main then saved `[studio-main-attention-20261214-111552]`, and Cloud's
11:19 `[cg-storage-exact-target-headroom-20261214]` receipt incorporated the
new native reading and exact transfer-destination/reserve safeguards. Main is
no longer an unknown owner or an absent initial report. This supersedes those
specific earlier gaps without erasing their dated history.

Every device must save one dated result **even when healthy or unchanged**:

- Exact host/agent and actual Johannesburg observation time.
- HEALTHY / ATTENTION / CRITICAL / UNVERIFIED, with failed fields explicit.
- Free GiB/percentage/trend; SSD/basic versus detailed evidence; CPU/RAM;
  device/graphics status; Windows/app/driver/security update coverage;
  pending restart; Defender; provider-qualified crash/I/O observations.
- Unresolved previous issues, safe next action and next expected check-in.

Use stable `device-health:<host>:<SAST date>:morning` identity and the existing
audited task/workbook writer. Read first, avoid a second morning receipt, reuse
identical payload/key on retry and independently read back uncertain writes.
A genuinely later material change uses its own observation timestamp. Keep
private logs/paths and credentials local. Never turn missing data into zero.

Cloud reads these exact records through its existing morning supervision. It
must retain old unresolved attention, not suppress it as unchanged, and alert
CA with the machine, impact, age and next action. Missing/stale/failed reports
must be visible. Before an owner's check is due it is not overdue; the first
existing review after Katana's 08:30 must inspect the current day's results.
Healthy routine receipts stay in the workbook rather than producing repeated
phone messages. No duplicate supervisor automation was created.

## Protected state and remaining acceptance

No cleanup, footage move, app closure, update/driver installation, firmware,
reboot, shutdown, new permission/credential, schema/migration, provider work or
Vercel action was performed by this setup. CG Dynamics application source and
runtime and other agents' product worktrees remain untouched. Normal authorised
task/workbook writes and device-health reporting instructions/collector changed
through the relevant existing device agents. SQL was used read-only for
exact task/roster/event discovery; no schema or direct table writes here.

Main's event-ID-only baseline matched Hyper-V/Kernel-Boot providers. Those are
**not established disk errors**. Its 71% CPU is one snapshot, not a sustained
performance diagnosis. Main's later native reading samples CPU at 53/49/51%,
RAM 13.04/31.91 GiB free and commit 40%; no matching crash/I/O event in its
bounded 24-hour provider-filtered sample. That improves coverage but does not
establish detailed SSD reliability or current online update availability.
Leave E/F/G headroom work with the existing storage owner; do not delete or
relocate media from this health brief. An old share receipt is not permission
to choose a new destination: verify the exact current target, existing jobs,
incoming batch and reserve before intake. Retain source originals while held.

Next acceptance is 15 December: KG 07:00, Franco 07:20, Main 08:15, Katana 08:30 SAST or
their first available signed-in catch-up. Verify actual saved receipts, host,
observed time, idempotent replay and Cloud's subsequent exception brief. Do not
claim unattended success from today's manual reports and persisted prompts.
All four actual initial reports and their reporting configuration are now
verified. First unattended execution and the subsequent Cloud read remain the
future acceptance gate; they cannot be claimed from today's prompted results.

No application code changed. `npm run build` and `git diff --check` pass before the docs-only commit;
no application regression or browser-test rerun is claimed. Actual task reads,
event reads, persisted prompts, saved native host checks and the signed-in
workbook establish the operational evidence. Future timed delivery is separate.

The legacy Google Control Centre's exact writable sheet is still unestablished:
fresh title-filtered native-sheet discovery returned no matches. No tracker
write was guessed. The requested Nolan workbook, owning PR and #381 carry the
actual saved operational receipt.
