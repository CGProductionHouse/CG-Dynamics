// Offline regression sets. Run from a trusted CG Dynamics checkout, never a client site.
import { existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
const groups = {
  studio: ['brandRules','guidelineVideoReview','videoPipeline','existingVideoRegistration','contentRunCloseout','contentRunOneDriveVerification'],
  strategy: ['clientStrategyMonths','strategyDraftTruth','strategyArtifactIsolation','activeClientPackageStrategyAuthority','clientApprovalQueueContract','clientApprovalTruth'],
  // clientPortalReconciliation rewrites tracked artifacts. Run it separately in a disposable checkout.
  portal: ['clientPortalAccess','clientPortalVisibilityContract','clientPortalScopeTransition','clientPortalLibraryTruth','clientPortalCalendarRelease','clientOverviewScheduleTruth'],
  web: ['websiteEnquiryIntake','websiteEnquiryRecipientGate','websiteEnquiryDeliverySuppression','websiteLeadReadTruth','websiteReportingBoundary'],
  reporting: ['metaReportingTruth','tiktokConnectorReportingHealth','scheduleChangeApproval','contentAutopilotWorkerContract','metaWorkerLanes'],
  agents: ['skillCardReview','skillCardActivation','skillCardReviewRevision']
}
const picks = [...new Set(process.argv.slice(2))]
if (!picks.length || picks.some(k => !Object.hasOwn(groups,k))) {
  console.error('Choose one or more sets from', Object.keys(groups).join(', '));process.exit(2)
}
if (!existsSync('docs/ops/CG-DYNAMICS-OPS-HANDOVER.md')) {
  console.error('Run from the CG Dynamics repository root.');process.exit(2)
}
for (const k of picks) {
  const files = groups[k].map(f => 'tests/'+f+'.test.mjs')
  const missing = files.filter(f => !existsSync(f))
  if (missing.length) { console.error(k,'INCOMPLETE',missing);process.exitCode=1;continue }
  const env = {...process.env,VITE_SUPABASE_URL:'http://127.0.0.1:1',VITE_SUPABASE_PUBLISHABLE_KEY:'offline-fixture',CG_REPRODUCE_APPROVAL_BASELINE:'0'}
  const run = spawnSync(process.execPath,['--test','--test-concurrency=1',...files],{encoding:'utf8',env,timeout:180000})
  const report = (run.stdout || '') + (run.stderr || '')
  const summary = report.split(/\r?\n/).filter(l=>/^(?:#|ℹ) (tests|pass|fail|skipped|todo|cancelled) /.test(l))
  const ok = run.status===0 && summary.some(l=>/pass [1-9]/.test(l)) && !summary.some(l=>/(skipped|todo|cancelled|fail) [1-9]/.test(l))
  if (!ok) {process.exitCode=1; console.error(run.error?.message || report.split(/\r?\n/).filter(l=>/Error|✖|not ok/.test(l)).join('\n').slice(0,2400) || report.slice(-1200))}
  console.log(k,ok?'LOCAL TESTS OK':'CHECK REQUIRED',summary.join(' '))
}
console.log('Local contracts only. No production state, browser workflow or client receipt verified.')
