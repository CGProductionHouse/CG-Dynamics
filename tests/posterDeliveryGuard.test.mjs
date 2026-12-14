import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { auditDelivery } from '../scripts/poster-studio/delivery-guard.mjs'

const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64')
const { version } = JSON.parse(readFileSync(new URL('../docs/ai-workforce/graphic-designer/picasso-standard.v1.json', import.meta.url), 'utf8'))
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'picasso-delivery-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const caption = 'A fresh January idea.\n\nAsk us about your project.'
  writeFileSync(join(root, 'poster.png'), png)
  writeFileSync(join(root, 'caption.txt'), caption)
  const entry = { jobId: 'Jan-DP01', poster: 'DP01', pageId: 'page-one', png: 'poster.png', sha256: sha(png),
    dimensions: [1, 1], caption: 'caption.txt', captionSha256: sha(caption), creativeReceipt: 'creative-receipt.json',
    productionProof: 'production-proof.json' }
  const manifest = { clientId: 'synthetic-client', scopeKey: 'group', designId: 'synthetic-design', recipient: 'Internal review',
    feedbackReceipt: 'feedback.json', entries: [entry] }
  const references = [
    ['approved_comparison', 'approved archive page 12', Buffer.concat([png, Buffer.from('approved')])],
    ['rejected_comparison', 'earlier draft DP01', Buffer.concat([png, Buffer.from('rejected')])],
  ].map(([role, locator, bytes]) => {
    const referenceFile = role + '.png'
    writeFileSync(join(root, referenceFile), bytes)
    return { role, locator, referenceFile, referenceSha256: sha(bytes), kind: 'visual',
      artifactSha256: entry.sha256, observation: 'Compared the focal subject and headline integration.' }
  })
  const time = new Date().toISOString()
  const feedback = { schemaVersion: 1, clientId: manifest.clientId, scopeKey: manifest.scopeKey,
    locator: 'Private feedback history', observedAt: time, latestRelevantAt: null, rejectedArtwork: [] }
  const writeFeedback = () => writeFileSync(join(root, manifest.feedbackReceipt), JSON.stringify(feedback))
  writeFeedback()
  const receipt = { systemVersion: version, status: 'checklist_complete', problems: [],
    items: [{ id: 'concept', result: 'pass', evidence: references }],
    packetObservedAt: time, evaluatedAt: time, reviewedAt: time, context: { clientId: manifest.clientId, scopeKey: manifest.scopeKey,
      format: 'still_poster', stage: 'internal_review', artifactSha256: entry.sha256, captionSha256: sha(caption) } }
  const writeReceipt = () => writeFileSync(join(root, entry.creativeReceipt), JSON.stringify(receipt))
  writeReceipt()
  writeFileSync(join(root, 'source.jpg'), 'fixture image')
  const proof = { schemaVersion: 1, designId: manifest.designId, pageId: entry.pageId, artworkSha256: entry.sha256,
    photoOnly: true, photos: [{ file: 'source.jpg', sha256: sha('fixture image'), origin: 'original',
      generated: false, locator: 'studio frame 7', depicts: 'employee working', rights: 'studio release',
      reuse: Object.fromEntries(['live','queued','approvals'].map(key => [key,{ result: 'clear', evidence: key + ' comparison' }])) }],
    phoneReview: { typeClear: true, contrastEvidence: 'Highlights end below the last line.',
      integration: 'Subject overlaps the last word.', differenceFromSeries: 'Diagonal framing instead of a centred scene.' },
    captionSha256: entry.captionSha256, authoring: 'canva_native', layerEvidence: 'Canva Position layers',
    imageHeadlineRelationship: 'Action in the photo supports the service headline',
    productReview: { kind: 'no_product_specific_claims', items: [] } }
  const writeProof = () => writeFileSync(join(root, entry.productionProof), JSON.stringify(proof))
  writeProof()
  return { root, manifest, entry, caption, receipt, writeReceipt, feedback, writeFeedback, proof, writeProof }
}

test('an unrecorded transport pass is never creative approval or send permission', t => {
  const { root, manifest } = fixture(t)
  const result = auditDelivery(manifest, root)
  assert.equal(result.transportChecksPassed, true)
  assert.equal(result.unrecordedCount, 1)
  assert.equal(result.entries[0].creativeReceiptVerified, true)
  assert.equal(result.automaticSendAllowed, false)
})

test('a good PNG and caption cannot bypass missing, failed, stale or mismatched creative review', t => {
  const { root, manifest, entry, receipt, writeReceipt } = fixture(t)
  const goodReceipt = structuredClone(receipt)
  for (const [breakReceipt, finding] of [
    [() => { receipt.status = 'hold' }, /incomplete or held/],
    [() => { receipt.systemVersion = 'obsolete' }, /stale/],
    [() => { receipt.packetObservedAt = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString() }, /stale/],
    [() => { receipt.context.scopeKey = 'another-brand' }, /exact brand scope/],
    [() => { receipt.context.artifactSha256 = sha('older export') }, /artwork and caption bytes/],
    [() => { receipt.context.captionSha256 = sha('older caption') }, /artwork and caption bytes/],
  ]) {
    Object.assign(receipt, structuredClone(goodReceipt))
    breakReceipt()
    writeReceipt()
    const result = auditDelivery(manifest, root)
    assert.equal(result.transportChecksPassed, true)
    assert.equal(result.holdCount, 1)
    assert.match(result.entries[0].findings.join(), finding)
  }
  delete entry.creativeReceipt
  assert.match(auditDelivery(manifest, root).entries[0].findings.join(), /Run the current Picasso creative preflight/)
})

test('attachment requires retained exact reference bytes and rotates the approved comparison', t => {
  const { root, manifest, receipt, writeReceipt } = fixture(t)
  const result = auditDelivery(manifest, root)
  const approvedComparison = result.entries[0].approvedComparison
  const historical = { ...manifest, entries: [{ approvedComparison }] }
  assert.match(auditDelivery(manifest, root, [historical]).entries[0].findings.join(), /different approved benchmark/)

  const [reference] = receipt.items[0].evidence
  writeFileSync(join(root, reference.referenceFile), 'changed after the comparison')
  assert.match(auditDelivery(manifest, root).entries[0].findings.join(), /retained approved_comparison/)

  receipt.items = []
  writeReceipt()
  assert.match(auditDelivery(manifest, root).entries[0].findings.join(), /completed comparison evidence/)
})

test('new attachments require a current feedback receipt for the exact brand scope', t => {
  const { root, manifest, feedback, writeFeedback } = fixture(t)
  const goodFeedback = structuredClone(feedback)
  for (const breakFeedback of [
    () => { feedback.scopeKey = 'another-brand' },
    () => { feedback.observedAt = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString() },
    () => { feedback.latestRelevantAt = 'invalid' },
    () => { feedback.latestRelevantAt = new Date(Date.now() + 60_000).toISOString() },
    () => { feedback.rejectedArtwork = [{ sha256: 'invalid' }] },
  ]) {
    Object.assign(feedback, structuredClone(goodFeedback))
    breakFeedback()
    writeFeedback()
    const result = auditDelivery(manifest, root)
    assert.equal(result.transportChecksPassed, true)
    assert.match(result.entries[0].findings.join(), /feedback receipt is stale, incomplete or for a different brand scope/)
  }
  delete manifest.feedbackReceipt
  assert.match(auditDelivery(manifest, root).entries[0].findings.join(), /Inspect current approval feedback/)
})

test('an HTML composition imported into editable Canva layers still fails the native authoring gate', t => {
  const { root, manifest, proof, writeProof } = fixture(t)
  proof.authoring = 'html_import'
  writeProof()
  assert.match(auditDelivery(manifest, root).entries[0].findings.join(), /built in Canva/)
  proof.authoring = 'canva_native'
  proof.pageId = 'previous-page'
  writeProof()
  assert.match(auditDelivery(manifest, root).entries[0].findings.join(), /exact Canva design, page/)
})

test('no-claim posters still need real cleared photo evidence and legible integrated type', t => {
  const { root, manifest, proof, writeProof } = fixture(t)
  const baseline = structuredClone(proof)
  for (const change of [
    p => { delete p.photoOnly }, p => { p.photos = [] },
    p => { p.photos[0].origin = 'illustration' }, p => { p.photos[0].generated = true },
    p => { p.photos[0].rights = '' }, p => { p.photos[0].sha256 = sha('wrong') },
    p => { p.photos[0].reuse.queued.result = 'unknown' }, p => { delete p.photos[0].reuse.live },
    p => { p.photos[0].reuse.approvals.evidence = '' },
    p => { p.phoneReview.typeClear = false }, p => { p.phoneReview.integration = '' },
    p => { p.phoneReview.differenceFromSeries = '' },
  ]) {
    Object.assign(proof, structuredClone(baseline))
    change(proof)
    writeProof()
    assert.equal(auditDelivery(manifest, root).holdCount, 1)
  }
})

test('stock needs licence evidence and cannot portray client staff', t => {
  const { root, manifest, proof, writeProof } = fixture(t)
  const photo = proof.photos[0]
  Object.assign(photo, {origin:'licensed_stock', creator:'Fixture Studio', use:'generic', depicts:'paper scissors'})
  writeProof()
  assert.equal(auditDelivery(manifest, root).holdCount, 1)
  photo.licenseEvidence = 'fixture CC0 receipt'
  writeProof()
  assert.equal(auditDelivery(manifest, root).unrecordedCount, 1)
  photo.use = 'our_staff'
  writeProof()
  assert.equal(auditDelivery(manifest, root).holdCount, 1)
})

test('source hashes follow stable jobs across recipients and repeated monthly DP numbers', t => {
  const { root, manifest } = fixture(t)
  const history = auditDelivery(manifest, root)
  assert.equal(history.entries[0].jobId, 'Jan-DP01')
  history.recipient = 'Other internal group'
  assert.equal(auditDelivery(manifest, root, [history]).unrecordedCount, 1)
  history.entries[0].jobId = 'Dec-DP01'
  delete history.entries[0].approvedComparison
  assert.match(auditDelivery(manifest, root, [history]).entries[0].findings.join(), /same photograph/)
})

test('a product comparison needs identified matching variants and the exact reviewed crops', t => {
  const { root, manifest, proof, writeProof } = fixture(t)
  function item(id, productFamilyId, cropFile) {
    writeFileSync(join(root, cropFile), id)
    const sourceFile = 'original-' + cropFile
    const source = 'original ' + id
    writeFileSync(join(root, sourceFile), source)
    proof.photos.push({ ...proof.photos[0], file: sourceFile, sha256: sha(source) })
    return { claim: id, claimedId: id, verifiedId: id, productFamilyId, cropFile, cropSha256: sha(id),
      sourceFile, sourceSha256: sha(source), authorityKind: 'client_confirmation', authorityLocator: 'Client product brief' }
  }
  const a = item('bone-in chops', 'chops', 'crop-a.png')
  const b = item('boneless chops', 'chops', 'crop-b.png')
  proof.productReview = { kind: 'product_variant_comparison', items: [a, b] }
  b.verifiedId = 'ham'
  writeProof()
  assert.match(auditDelivery(manifest, root).entries[0].findings.join(), /pictured product claim/)
  b.verifiedId = b.claimedId = 'ham'
  b.productFamilyId = 'ham'
  writeProof()
  assert.match(auditDelivery(manifest, root).entries[0].findings.join(), /same product/)
  b.verifiedId = b.claimedId = 'boneless chops'
  b.productFamilyId = 'chops'
  writeProof()
  assert.equal(auditDelivery(manifest, root).unrecordedCount, 1)
  writeFileSync(join(root, b.cropFile), 'different crop')
  assert.match(auditDelivery(manifest, root).entries[0].findings.join(), /product crop/)
  writeFileSync(join(root, b.sourceFile), 'source of a different product')
  assert.match(auditDelivery(manifest, root).entries[0].findings.join(), /exact source bytes/)
})

test('an artwork rejection survives a different caption, page, recipient and passing creative receipt', t => {
  const { root, manifest, entry, receipt, writeReceipt, feedback, writeFeedback } = fixture(t)
  feedback.latestRelevantAt = feedback.observedAt
  feedback.rejectedArtwork = [{ sha256: entry.sha256, locator: 'Private owner rejection' }]
  writeFeedback()
  manifest.designId = 'different-workbench'
  manifest.recipient = 'Another internal destination'
  entry.pageId = 'different-page'
  const changedCaption = 'Replacement caption for the same artwork.'
  writeFileSync(join(root, entry.caption), changedCaption)
  receipt.context.captionSha256 = entry.captionSha256 = sha(changedCaption)
  writeReceipt()
  const result = auditDelivery(manifest, root)
  assert.equal(result.transportChecksPassed, true)
  assert.equal(result.holdCount, 1)
  assert.match(result.entries[0].findings.join(), /exact artwork was rejected/)
})

test('re-evaluating an old visual review does not clear newer feedback', t => {
  const { root, manifest, receipt, writeReceipt, feedback, writeFeedback } = fixture(t)
  feedback.latestRelevantAt = feedback.observedAt
  writeFeedback()
  receipt.reviewedAt = new Date(Date.parse(feedback.latestRelevantAt) - 60_000).toISOString()
  writeReceipt()
  assert.match(auditDelivery(manifest, root).entries[0].findings.join(), /Newer approval feedback/)
  receipt.reviewedAt = receipt.evaluatedAt
  writeReceipt()
  assert.equal(auditDelivery(manifest, root).unrecordedCount, 1)
})

test('Delivered, Sent and ambiguous message witnesses all prevent blind replay', t => {
  const { root, manifest, entry } = fixture(t)
  delete manifest.feedbackReceipt
  for (const status of ['Delivered', 'Sent', 'unknown']) {
    entry.messageId = 'observed-message'
    entry.deliveryStatus = status
    assert.equal(auditDelivery(manifest, root).entries[0].state, 'already-recorded')
  }
})

test('a new workbench/page name cannot hide a matching prior payload', t => {
  const { root, manifest, entry } = fixture(t)
  const old = { ...manifest, designId: 'earlier-workbench', entries: [{ ...entry, pageId: 'old-page', messageId: 'prior-send' }] }
  assert.deepEqual(auditDelivery(manifest, root, [old]).entries[0].messageIds, ['prior-send'])
})

test('same-page artwork with a new caption still requires review of its earlier send', t => {
  const { root, manifest, entry } = fixture(t)
  const old = { ...manifest, entries: [{ ...entry, captionSha256: sha('Previous caption'), messageId: 'prior-send' }] }
  assert.equal(auditDelivery(manifest, root, [old]).alreadyRecordedCount, 1)
})

test('other clients or destinations do not masquerade as this delivery witness', t => {
  const { root, manifest, entry } = fixture(t)
  const sent = { ...entry, messageId: 'elsewhere' }
  const result = auditDelivery(manifest, root, [
    { ...manifest, clientId: 'another-client', entries: [sent] },
    { ...manifest, recipient: 'Different group', entries: [sent] },
  ])
  assert.equal(result.unrecordedCount, 1)
})

test('a status without a message ID is held, not treated as unsent', t => {
  const { root, manifest, entry } = fixture(t)
  entry.deliveryStatus = 'Delivered'
  assert.equal(auditDelivery(manifest, root).holdCount, 1)
})

test('changed artwork bytes and false dimensions invalidate the selected export', t => {
  const { root, manifest, entry } = fixture(t)
  entry.dimensions = [2160, 2700]
  assert.match(auditDelivery(manifest, root).entries[0].findings.join(), /dimensions/)
  entry.dimensions = [1, 1]
  writeFileSync(join(root, 'poster.png'), Buffer.concat([png, Buffer.from('changed')]))
  assert.match(auditDelivery(manifest, root).entries[0].findings.join(), /bytes differ/)
})

test('allocated captions retain Unicode and CRLF, while signatures and stale copy fail', t => {
  const { root, manifest, entry, receipt, writeReceipt } = fixture(t)
  const text = 'We’ll help. Café.\n\nJanuary.'
  entry.captionSha256 = sha(text)
  const crlf = text.replaceAll('\n', '\r\n')
  writeFileSync(join(root, 'caption.txt'), crlf)
  receipt.context.captionSha256 = sha(crlf)
  writeReceipt()
  assert.equal(auditDelivery(manifest, root).transportChecksPassed, true)
  for (const bad of ['Changed caption.', `${text}\n\n— PICASSO`]) {
    writeFileSync(join(root, 'caption.txt'), bad)
    assert.equal(auditDelivery(manifest, root).holdCount, 1)
  }
})

test('duplicate selections and identical payloads are held even with different page names', t => {
  const { root, manifest, entry } = fixture(t)
  manifest.entries.push({ ...entry, pageId: 'second-page', poster: 'DP02' })
  assert.match(auditDelivery(manifest, root).entries[1].findings.join(), /Duplicate artwork/)
  manifest.entries[1].pageId = entry.pageId
  assert.match(auditDelivery(manifest, root).entries[1].findings.join(), /Duplicate poster\/page/)
})

test('private file escapes and malformed histories cannot silently pass', t => {
  const { root, manifest, entry } = fixture(t)
  const outside = join(root, '..', `outside-${root.split(/[\\/]/).pop()}.png`)
  writeFileSync(outside, png)
  t.after(() => rmSync(outside, { force: true }))
  entry.png = `../${outside.split(/[\\/]/).pop()}`
  assert.match(auditDelivery(manifest, root).entries[0].findings.join(), /escapes/)
  assert.throws(() => auditDelivery(manifest, root, [{}]), /Malformed/)
})

test('CLI refuses replay and cannot overwrite its manifest, artwork or an existing receipt', t => {
  const { root, manifest, entry } = fixture(t)
  entry.messageId = 'observed-message'
  entry.deliveryStatus = 'Delivered'
  const input = join(root, 'manifest.json')
  const output = join(root, 'receipt.json')
  writeFileSync(input, JSON.stringify(manifest))
  const run = out => spawnSync(process.execPath, ['scripts/poster-studio/delivery-guard.mjs', input, '--out', out], { encoding: 'utf8' })
  assert.equal(run(output).status, 1)
  assert.equal(JSON.parse(readFileSync(output, 'utf8')).alreadyRecordedCount, 1)
  const before = readFileSync(output)
  assert.equal(run(output).status, 1)
  assert.deepEqual(readFileSync(output), before)
  assert.equal(run(input).status, 1)
  assert.deepEqual(JSON.parse(readFileSync(input, 'utf8')), manifest)
  assert.equal(run(join(root, 'poster.png')).status, 1)
  assert.deepEqual(readFileSync(join(root, 'poster.png')), png)
})
