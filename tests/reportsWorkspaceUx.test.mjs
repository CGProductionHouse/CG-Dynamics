import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const source = readFileSync(new URL('../src/pages/admin/ReportsManagement.tsx', import.meta.url), 'utf8')
const editor = readFileSync(new URL('../src/pages/admin/NewReport.tsx', import.meta.url), 'utf8')
const reportDb = readFileSync(new URL('../src/lib/db/reports.ts', import.meta.url), 'utf8')

test('staff report list is newest-month-first and initially bounded without losing history', () => {
  assert.match(source, /const \[visibleCount, setVisibleCount\] = useState\(25\)/)
  assert.match(source, /getReportMonthFromPeriod\(b\)\.localeCompare\(getReportMonthFromPeriod\(a\)\)/)
  assert.match(source, /visibleReports = filteredReports\.slice\(0, visibleCount\)/)
  assert.match(source, /visibleReports\.length < filteredReports\.length/)
  assert.match(source, /setVisibleCount\(count => count \+ 25\)/)
  assert.match(source, /value=\{monthFilter\}/)
  assert.match(source, /All months/)
  assert.doesNotMatch(source, /\{filteredReports\.map\(/)
})

test('staff report review remains primary and admin destructive actions require disclosure and confirmation', () => {
  assert.match(source, /<summary[^>]*>More actions<\/summary>/)
  assert.match(source, /window\.confirm\(/)
  assert.match(source, /handleStatus\(report\)/)
  assert.match(source, /handleDelete\(report\)/)
  assert.match(source, /Repair to calendar month/)
  assert.match(source, /\/admin\/published\?reportId=/)
})

test('an edit route waits for its exact report and never selects a roster default', () => {
  assert.match(editor, /<ReportEditor key=\{reportId \?\? 'new'\} reportId=\{reportId\}/)
  assert.match(editor, /if \(!reportId\) \{[\s\S]*setClientId\(validClientId\)/)
  assert.doesNotMatch(editor, /setClientId\(data\[0\]/)
  assert.match(editor, /data\.id !== reportIdToLoad \|\| !data\.client_id/)
  assert.match(editor, /clientsLoading \|\| \(!!reportId && savedReportId !== reportId\)/)
  assert.match(editor, /if \(saving \|\| editorLoading \|\| loadError\) return/)
  assert.match(editor, /<select[\s\S]*?disabled=\{!!reportId\}/)
})

test('saved report dates keep authority over later CSV detection and an update stays client-scoped', () => {
  assert.match(editor, /if \(!editMonth\) \{\s+setPeriodStart\(detectedPeriod\.start\)/)
  assert.match(editor, /reportMonth\(detectedPeriod\.start\) === editMonth/)
  assert.match(reportDb, /\.update\(payload\)\.eq\('id', input\.id\)\.eq\('client_id', input\.client_id\)/)
})
