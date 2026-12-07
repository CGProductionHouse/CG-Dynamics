import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const app = read('../src/App.tsx')
const layout = read('../src/pages/admin/AdminLayout.tsx')

test('installed app opens the authenticated home and generic notifications open daily work', () => {
  const manifest = JSON.parse(read('../public/manifest.webmanifest'))
  assert.equal(manifest.start_url, '/', 'Installed app must use the role-aware home instead of the old assistant chat')
  assert.equal(manifest.id, '/', 'Keep the installed app identity')
  const worker = read('../public/sw.js')
  assert.match(worker, /const DEFAULT_PATH = '\/admin\/cg-hub'/)
  assert.match(app, /path="\/admin\/assistant" element=\{<Navigate to="\/admin\/cg-hub" replace \/>\}/, 'Already-installed shortcuts must also leave the legacy chat')
  assert.match(app, /if \(profile.role === 'client'\) return <Navigate to="\/client"/)
})

test('non-current route pages are split out of the mobile startup bundle', () => {
  for (const page of ['CgHubPage', 'ClientPerformancePage', 'ClientsList', 'PublishedPreview', 'InternalOnboardingPage', 'ClientSetupPage']) {
    assert.match(app, new RegExp(`const ${page} = lazyRoute\\(\\(\\) => import\\(`), `${page} must be deployment-safe lazy loaded`)
    assert.doesNotMatch(app, new RegExp(`import ${page} from`), `${page} must not be eagerly imported`)
  }
  assert.match(app, /<Suspense fallback=/)
  assert.match(layout, /<Suspense fallback=[\s\S]*<Outlet \/>/)
})

test('Assistant and notification work wait until after the critical shell render', () => {
  assert.match(layout, /const GlobalAssistantComposer = lazy/)
  assert.match(layout, /scheduleWhenIdle/)
  assert.match(layout, /requestIdleCallback/)
  assert.match(layout, /setBackgroundReady\(true\)/)
  assert.match(layout, /backgroundReady && <Suspense fallback=\{null\}>/)
  assert.doesNotMatch(layout, /setTimeout\(pollNotifications, 0\)/)
})
