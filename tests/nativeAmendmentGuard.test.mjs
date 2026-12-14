import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { auditNativeAmendment, nativeDocumentHash } from '../scripts/poster-studio/native-amendment-guard.mjs'

function fixture() {
  const before = { design_metadata: { id: 'synthetic-design', page_count: 2 }, design_content: {
    title: 'Private working proof', page_metadata: { truncated: false }, pages: [
      { id: 'page-a', notes: 'Allocated caption', dimensions: { width: 1080, height: 1350 }, elements: [
        { id: 'headline', locator_id: 'page-a-headline', type: 'text', top: 100, height: 90,
          textRegions: [{ characters: 'OLD PRICE', formatting: { fontRef: 'exact-font', fontSize: 60 } }] },
        { id: 'photo', locator_id: 'page-a-photo', type: 'shape', top: 0, width: 1080, height: 1350,
          paths: [{ fill: { media: { mediaId: 'original-photo', imageBox: { top: 0, left: 0, width: 1080, height: 1350 } } } }] },
      ] },
      { id: 'page-b', notes: 'Accepted sibling', elements: [{ id: 'logo', locator_id: 'page-b-logo', type: 'shape', top: 80, opacity: 1 }] },
    ],
  } }
  const after = structuredClone(before)
  after.design_content.pages[0].elements[0].textRegions[0].characters = 'NEW PRICE'
  const plan = { schemaVersion: 1, designId: 'synthetic-design', baselineSha256: nativeDocumentHash(before),
    changes: [{ pageId: 'page-a', locatorId: 'page-a-headline', path: '/textRegions/0/characters', before: 'OLD PRICE', after: 'NEW PRICE' }] }
  return { before, after, plan }
}

test('isolated wording amendment preserves exact fonts, media, notes and sibling page', () => {
  const { before, after, plan } = fixture()
  const receipt = auditNativeAmendment(before, after, plan)
  assert.equal(receipt.nativePreservationPassed, true)
  assert.equal(receipt.automaticCommitAllowed, false)
  assert.deepEqual(receipt.actualChangedPaths, ['/pages/0/elements/0/textRegions/0/characters'])
})

test('hidden image crop drift fails even when its outer frame is unchanged', () => {
  const { before, after, plan } = fixture()
  after.design_content.pages[0].elements[1].paths[0].fill.media.imageBox.width = 1200
  const result = auditNativeAmendment(before, after, plan)
  assert.equal(result.nativePreservationPassed, false)
  assert.ok(result.unexpectedOrMissingPaths.some(path => path.endsWith('/imageBox/width')))
})

test('unrequested font, notes, page dimensions and accepted sibling edits fail', () => {
  for (const mutate of [
    a => { a.design_content.pages[0].elements[0].textRegions[0].formatting.fontRef = 'substitute' },
    a => { a.design_content.pages[0].notes = 'New unallocated caption' },
    a => { a.design_content.pages[0].dimensions.height = 1400 },
    a => { a.design_content.pages[1].elements[0].top = 20 },
  ]) {
    const { before, after, plan } = fixture()
    mutate(after)
    assert.equal(auditNativeAmendment(before, after, plan).nativePreservationPassed, false)
  }
})

test('page order, element order and deletions cannot pass as an isolated amendment', () => {
  for (const mutate of [
    a => a.design_content.pages.reverse(),
    a => a.design_content.pages[0].elements.reverse(),
    a => a.design_content.pages[0].elements.pop(),
  ]) {
    const { before, after, plan } = fixture()
    mutate(after)
    assert.equal(auditNativeAmendment(before, after, plan).nativePreservationPassed, false)
  }
})

test('partial tool success fails until every explicitly requested field is applied', () => {
  const { before, after, plan } = fixture()
  plan.changes.push({ pageId: 'page-a', locatorId: 'page-a-headline', path: '/top', before: 100, after: 120 })
  assert.equal(auditNativeAmendment(before, after, plan).nativePreservationPassed, false)
  after.design_content.pages[0].elements[0].top = 120
  assert.equal(auditNativeAmendment(before, after, plan).nativePreservationPassed, true)
})

test('complete documents required; a selected-page read cannot claim sibling preservation', () => {
  const { before, after, plan } = fixture()
  after.design_content.pages.pop()
  assert.throws(() => auditNativeAmendment(before, after, plan), /complete native/)
  before.design_content.page_metadata.truncated = true
  assert.throws(() => nativeDocumentHash(before), /complete native/)
})

test('binds exact baseline hash and design identity instead of page count alone', () => {
  const { before, after, plan } = fixture()
  before.design_content.pages[1].notes = 'Concurrent change'
  assert.throws(() => auditNativeAmendment(before, after, plan), /exact native baseline/)
  plan.baselineSha256 = nativeDocumentHash(before)
  after.design_metadata.id = 'other-design'
  assert.throws(() => auditNativeAmendment(before, after, plan), /exact native baseline/)
})

test('duplicate locators/pages and missing target fields fail closed', () => {
  const { before, after, plan } = fixture()
  before.design_content.pages[1].id = 'page-a'
  assert.throws(() => nativeDocumentHash(before), /duplicate native page/)
  const second = fixture()
  second.before.design_content.pages[1].elements[0].locator_id = 'page-a-headline'
  assert.throws(() => nativeDocumentHash(second.before), /duplicate native element/)
  plan.changes[0].path = '/missing'
  assert.throws(() => auditNativeAmendment(after, after, { ...plan, baselineSha256: nativeDocumentHash(after) }), /field path is absent/)
})

test('stale expected values, no-op requests, duplicate fields and identity changes are rejected', () => {
  for (const mutate of [
    p => { p.changes[0].before = 'Outdated' },
    p => { p.changes[0].after = 'OLD PRICE' },
    p => p.changes.push({ ...p.changes[0] }),
    p => { p.changes[0].path = '/id'; p.changes[0].before = 'headline'; p.changes[0].after = 'replacement' },
  ]) {
    const { before, after, plan } = fixture()
    mutate(plan)
    assert.throws(() => auditNativeAmendment(before, after, plan))
  }
})

test('only declared scalar leaves can change; replacing whole layers or formatting blocks is forbidden', () => {
  const { before, after, plan } = fixture()
  plan.changes[0] = { pageId: 'page-a', locatorId: 'page-a-headline', path: '/textRegions/0/formatting', before: {}, after: {} }
  assert.throws(() => auditNativeAmendment(before, after, plan), /scalar/)
})

test('transport pagination and object key order do not create false design differences', () => {
  const { before, after, plan } = fixture()
  after.design_metadata.updated_at = 123
  after.design_content.page_metadata = { total_pages: 2, returned_page_indices: [1, 2], truncated: false }
  after.design_content.pages[0].dimensions = { height: 1350, width: 1080 }
  assert.equal(auditNativeAmendment(before, after, plan).nativePreservationPassed, true)
})

test('CLI reports unintended edits and exclusively creates a receipt without altering inputs', t => {
  const { before, after, plan } = fixture()
  const root = mkdtempSync(join(tmpdir(), 'picasso-native-amendment-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  after.design_content.pages[1].notes = 'Unexpected change'
  for (const [name, value] of Object.entries({ before, after, plan })) writeFileSync(join(root, name + '.json'), JSON.stringify(value))
  const out = join(root, 'receipt.json')
  const args = ['scripts/poster-studio/native-amendment-guard.mjs', join(root, 'before.json'), join(root, 'after.json'), join(root, 'plan.json'), '--out', out]
  assert.equal(spawnSync(process.execPath, args).status, 1)
  assert.equal(JSON.parse(readFileSync(out)).nativePreservationPassed, false)
  const bytes = readFileSync(out)
  assert.equal(spawnSync(process.execPath, args).status, 1)
  assert.deepEqual(readFileSync(out), bytes)
  assert.deepEqual(JSON.parse(readFileSync(join(root, 'before.json'))), before)
})
