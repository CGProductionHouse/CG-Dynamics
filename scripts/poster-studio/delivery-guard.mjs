import { createHash } from 'node:crypto'
import { readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { auditCaption } from './caption-guard.mjs'

const digest = bytes => createHash('sha256').update(bytes).digest('hex')
const hasText = value => typeof value === 'string' && value.trim().length > 0
const hash = value => /^[a-f0-9]{64}$/.test(value ?? '')
const standard = JSON.parse(readFileSync(new URL('../../docs/ai-workforce/graphic-designer/picasso-standard.v1.json', import.meta.url), 'utf8'))
const maxReceiptAge = 24 * 60 * 60 * 1000

function localBytes(root, file) {
  if (!hasText(file) || isAbsolute(file)) throw new Error('Use a job-relative file path')
  const base = realpathSync(root)
  const target = realpathSync(resolve(base, file))
  const child = relative(base, target)
  if (!child || child === '..' || child.startsWith('..\\') || child.startsWith('../') || isAbsolute(child)) {
    throw new Error('File escapes the private job directory')
  }
  return readFileSync(target)
}

function readFeedback(manifest, root, now) {
  if (!hasText(manifest.feedbackReceipt)) throw new Error('Inspect current approval feedback and attach its private feedback receipt')
  const feedback = JSON.parse(localBytes(root, manifest.feedbackReceipt).toString('utf8'))
  const observed = Date.parse(feedback?.observedAt)
  const latest = feedback?.latestRelevantAt === null ? -Infinity : Date.parse(feedback?.latestRelevantAt)
  if (feedback?.schemaVersion !== 1 || !hasText(manifest.scopeKey) || feedback.clientId !== manifest.clientId ||
      feedback.scopeKey !== manifest.scopeKey || !hasText(feedback.locator) ||
      !Number.isFinite(observed) || observed > now || now - observed > maxReceiptAge ||
      Number.isNaN(latest) || latest > observed || !Array.isArray(feedback.rejectedArtwork) ||
      feedback.rejectedArtwork.some(item => !hash(item?.sha256) || !hasText(item.locator)) ||
      (feedback.rejectedArtwork.length > 0 && latest === -Infinity)) {
    throw new Error('Approval feedback receipt is stale, incomplete or for a different brand scope')
  }
  return { latest, rejected: new Set(feedback.rejectedArtwork.map(item => item.sha256)) }
}

function checkCreativeReceipt(entry, manifest, root, feedback, now) {
  if (feedback.rejected.has(entry.sha256)) throw new Error('The exact artwork was rejected. Retire this export across captions, pages and destinations')
  if (!hasText(entry.creativeReceipt)) throw new Error('Run the current Picasso creative preflight before opening an approval attachment')
  const receipt = JSON.parse(localBytes(root, entry.creativeReceipt).toString('utf8'))
  if (receipt?.systemVersion !== standard.version || receipt.status !== 'checklist_complete' ||
      !Array.isArray(receipt.problems) || receipt.problems.length) {
    throw new Error('Creative receipt is stale, incomplete or held')
  }
  const { context } = receipt
  if (!hasText(manifest.scopeKey) || context?.clientId !== manifest.clientId || context.scopeKey !== manifest.scopeKey ||
      context.format !== 'still_poster' || context.stage !== 'internal_review' ||
      context.artifactSha256 !== entry.sha256 || context.captionSha256 !== digest(localBytes(root, entry.caption))) {
    throw new Error('Creative receipt must match the exact brand scope, review stage, artwork and caption bytes')
  }
  const observed = Date.parse(receipt.packetObservedAt)
  const evaluated = Date.parse(receipt.evaluatedAt)
  const reviewed = Date.parse(receipt.reviewedAt)
  if (!Number.isFinite(observed) || !Number.isFinite(evaluated) || !Number.isFinite(reviewed) ||
      observed > evaluated || reviewed > evaluated || evaluated > now ||
      now - observed > maxReceiptAge || now - reviewed > maxReceiptAge) {
    throw new Error('Creative receipt or source packet is stale or has an invalid timestamp')
  }
  if (reviewed < feedback.latest) throw new Error('Newer approval feedback invalidates this review. Recheck the actual artwork against it')

  // Reopen the exact references at attachment time; a valid PNG and a green
  // checklist receipt can otherwise outlive, or be separated from, its evidence.
  const concepts = Array.isArray(receipt.items) ? receipt.items.filter(item => item?.id === 'concept') : []
  const [concept] = concepts
  if (concepts.length !== 1 || concept.result !== 'pass' || !Array.isArray(concept.evidence)) {
    throw new Error('The creative receipt must carry the completed comparison evidence')
  }
  const reviewRoot = dirname(realpathSync(resolve(root, entry.creativeReceipt)))
  const comparisons = ['approved_comparison', 'rejected_comparison'].map(role => {
    const matches = concept.evidence.filter(item => item?.role === role)
    const [reference] = matches
    if (matches.length !== 1 || reference.kind !== 'visual' || reference.artifactSha256 !== entry.sha256 ||
        !hasText(reference.locator) || !hasText(reference.observation) || !hash(reference.referenceSha256) ||
        digest(localBytes(reviewRoot, reference.referenceFile)) !== reference.referenceSha256) {
      throw new Error('Reopen the retained ' + role + ' for the exact export')
    }
    return reference
  })
  const [approved, rejected] = comparisons
  if (approved.locator === rejected.locator ||
      new Set([entry.sha256, approved.referenceSha256, rejected.referenceSha256]).size !== 3) {
    throw new Error('The approved reference, rejected reference and current export must be distinct')
  }
  return { locator: approved.locator, sha256: approved.referenceSha256 }
}

// Recheck the source even on service ads that make no product-specific claims.
// These are review records. No image recognition or rights inference happens here.
function checkPhotography(proof, root) {
  if (proof.photoOnly !== true || !Array.isArray(proof.photos) || !proof.photos.length) {
    throw new Error('Account for all photographs and exclude generated or illustrated substitutes')
  }
  const sources = new Set()
  for (const photo of proof.photos) {
    if (!['original', 'licensed_stock'].includes(photo?.origin) || photo.generated !== false ||
        !hasText(photo.locator) || !hasText(photo.rights) || !hasText(photo.depicts) ||
        !hash(photo.sha256) || photo.sha256 === proof.artworkSha256 ||
        digest(localBytes(root, photo.file)) !== photo.sha256) {
      throw new Error('Verify real photo origin, exact source bytes, rights and depicted subject')
    }
    if (photo.origin === 'licensed_stock' &&
        (photo.use !== 'generic' || !hasText(photo.creator) || !hasText(photo.licenseEvidence))) {
      throw new Error('Licensed stock requires creator and licence evidence and may only depict a generic subject')
    }
    if (!['live', 'queued', 'approvals'].every(channel => {
      const check = photo.reuse?.[channel]
      return check?.result === 'clear' && hasText(check.evidence)
    })) throw new Error('Check the photo, crop and adjacent frames against live, queued and approvals history')
    sources.add(photo.sha256)
  }
  if (proof.phoneReview?.typeClear !== true || !hasText(proof.phoneReview?.contrastEvidence) ||
      !hasText(proof.phoneReview?.integration) || !hasText(proof.phoneReview?.differenceFromSeries)) {
    throw new Error('Reopen the phone-size export for text collisions, image integration and series variety')
  }
  return sources
}

function checkProductionProof(entry, manifest, root) {
  const expected = [manifest.designId, entry.pageId, entry.sha256, entry.captionSha256]
  if (!hasText(entry.productionProof)) throw new Error('Attach the native Canva production proof before opening an approval attachment')
  const proof = JSON.parse(localBytes(root, entry.productionProof).toString('utf8'))
  if (proof?.schemaVersion !== 1 || ![proof.designId, proof.pageId, proof.artworkSha256, proof.captionSha256]
    .every((value, index) => value === expected[index])) {
    throw new Error('Production proof must match the exact Canva design, page, artwork and caption')
  }
  if (proof.authoring !== 'canva_native' || !hasText(proof.layerEvidence) || !hasText(proof.imageHeadlineRelationship)) {
    throw new Error('Verify the composition was built in Canva and record its editable layers and image–headline relationship')
  }
  const sources = checkPhotography(proof, root)
  const product = proof.productReview
  if (product?.kind === 'no_product_specific_claims' && Array.isArray(product.items) && product.items.length === 0) return sources
  if (!['identified_products', 'product_variant_comparison'].includes(product?.kind) ||
      !Array.isArray(product.items) || !product.items.length) {
    throw new Error('Inventory product identities implied by the artwork and caption')
  }
  for (const item of product.items) {
    if (!hasText(item?.claim) || !hasText(item.claimedId) || item.claimedId !== item.verifiedId ||
        !['client_confirmation', 'client_product_reference', 'readable_source_label'].includes(item.authorityKind) ||
        !hasText(item.authorityLocator) || !hash(item.sourceSha256)) {
      throw new Error('Every pictured product claim must match an identified original and independent client or label evidence')
    }
    if (!sources.has(item.sourceSha256) || !hasText(item.sourceFile) || digest(localBytes(root, item.sourceFile)) !== item.sourceSha256) {
      throw new Error('Retain and verify the identified original behind the pictured product')
    }
    if (!hash(item.cropSha256) || digest(localBytes(root, item.cropFile)) !== item.cropSha256) {
      throw new Error('Retain and verify the product crop used in the final artwork')
    }
  }
  if (product.kind === 'product_variant_comparison') {
    const [first] = product.items
    if (!hasText(first.productFamilyId) || product.items.some(item => item.productFamilyId !== first.productFamilyId) ||
        new Set(product.items.map(item => item.verifiedId)).size < 2 ||
        new Set(product.items.map(item => item.cropSha256)).size < 2) {
      throw new Error('A variant comparison requires distinct verified crops of comparable variants of the same product')
    }
  }
  return sources
}

/** Read-only approval handoff audit. Caller-supplied evidence is not send authority. */
export function auditDelivery(manifest, root, histories = []) {
  if (!manifest || !hasText(manifest.clientId) || !hasText(manifest.designId) || !hasText(manifest.recipient)) {
    throw new Error('Exact client, design and recipient are required')
  }
  if (!Array.isArray(manifest.entries) || !manifest.entries.length || !Array.isArray(histories)) {
    throw new Error('Nonempty entries and a history array are required')
  }
  for (const history of histories) {
    if (!history || !hasText(history.clientId) || !hasText(history.recipient) || !Array.isArray(history.entries)) {
      throw new Error('Malformed delivery history; do not silently skip it')
    }
  }
  const relevant = [manifest, ...histories].filter(item =>
    item.clientId === manifest.clientId && item.recipient === manifest.recipient)
  const now = Date.now()
  let feedback
  let feedbackProblem
  try {
    feedback = readFeedback(manifest, root, now)
  } catch (error) {
    feedbackProblem = error.message
  }
  const seenPosters = new Set()
  const seenPages = new Set()
  const seenPayloads = new Set()
  const approvedReferences = new Set()
  const usedPhotos = new Set()
  const comparisonHistory = [manifest, ...histories].filter(item =>
    item.clientId === manifest.clientId && item.scopeKey === manifest.scopeKey)
    .flatMap(item => item.entries)
  const results = manifest.entries.map(entry => {
    const findings = []
    if (!hasText(entry.poster) || !hasText(entry.pageId)) findings.push('Missing poster or stable page identity')
    if (seenPosters.has(entry.poster) || seenPages.has(entry.pageId)) findings.push('Duplicate poster/page in selection')
    seenPosters.add(entry.poster)
    seenPages.add(entry.pageId)
    const payload = `${entry.sha256}:${entry.captionSha256}`
    if (seenPayloads.has(payload)) findings.push('Duplicate artwork/caption payload in selection')
    seenPayloads.add(payload)
    try {
      if (!hash(entry.sha256)) throw new Error('Invalid allocated artwork hash')
      const bytes = localBytes(root, entry.png)
      if (digest(bytes) !== entry.sha256) throw new Error('Artwork bytes differ from the selected version')
      if (bytes.length < 33 || !bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
          bytes.readUInt32BE(8) !== 13 || bytes.toString('ascii', 12, 16) !== 'IHDR') {
        throw new Error('Expected a PNG with a valid IHDR header')
      }
      const dimensions = [bytes.readUInt32BE(16), bytes.readUInt32BE(20)]
      if (!Array.isArray(entry.dimensions) || entry.dimensions.length !== 2 ||
          !dimensions.every((value, index) => value > 0 && value === entry.dimensions[index])) {
        throw new Error('PNG header dimensions differ from the selected version')
      }
      auditCaption(localBytes(root, entry.caption), entry.captionSha256)
    } catch (error) {
      findings.push(error.message)
    }

    // Any message witness is a stop, including Sent or an ambiguous delivery state.
    // Match exact bytes across page/design renames; don't retry merely because a UI
    // acknowledgement is absent. A changed caption on the same page also needs review.
    const witnesses = relevant.flatMap(item => item.entries.filter(old =>
      (old.sha256 === entry.sha256 && old.captionSha256 === entry.captionSha256) ||
      (item.designId === manifest.designId && old.pageId === entry.pageId && old.sha256 === entry.sha256)))
    const messageIds = [...new Set(witnesses.filter(old => hasText(old.messageId)).map(old => old.messageId))]
    const uncertain = witnesses.some(old => !hasText(old.messageId) &&
      hasText(old.deliveryStatus) && !['not sent', 'not-sent'].includes(old.deliveryStatus.toLowerCase()))
    if (uncertain) findings.push('Delivery status lacks a message witness; inspect the live chat before retrying')
    const transportChecksPassed = findings.length === 0
    const needsCreativeReview = transportChecksPassed && !messageIds.length
    let approvedComparison
    let photoHashes
    if (needsCreativeReview) {
      try {
        if (feedbackProblem) throw new Error(feedbackProblem)
        const reference = checkCreativeReceipt(entry, manifest, root, feedback, now)
        const sources = checkProductionProof(entry, manifest, root)
        if (!hasText(entry.jobId)) throw new Error('Supply the stable poster job ID across revisions')
        const reusedBenchmark = comparisonHistory.some(old => old.jobId !== entry.jobId &&
          (old.approvedComparison?.locator === reference.locator || old.approvedComparison?.sha256 === reference.sha256))
        if (reusedBenchmark || approvedReferences.has(reference.locator) || approvedReferences.has(reference.sha256)) {
          throw new Error('Use a different approved benchmark for this poster')
        }
        if ([...sources].some(hash => usedPhotos.has(hash) || comparisonHistory.some(old =>
          old.jobId !== entry.jobId && Array.isArray(old.photoHashes) && old.photoHashes.includes(hash)))) {
          throw new Error('A different poster already used the same photograph')
        }
        photoHashes = [...sources]
        for (const hash of sources) usedPhotos.add(hash)
        approvedReferences.add(reference.locator)
        approvedReferences.add(reference.sha256)
        approvedComparison = reference
      } catch (error) {
        findings.push(error.message)
      }
    }
    return {
      poster: entry.poster, pageId: entry.pageId, sha256: entry.sha256,
      ...(approvedComparison && { approvedComparison }),
      ...(hasText(entry.jobId) && { jobId: entry.jobId }),
      ...(photoHashes && { photoHashes }),
      captionSha256: entry.captionSha256,
      transportChecksPassed,
      creativeReceiptVerified: needsCreativeReview && !findings.length,
      state: findings.length ? 'hold' : messageIds.length ? 'already-recorded' : 'unrecorded',
      messageIds, findings,
    }
  })
  return {
    schemaVersion: 3, clientId: manifest.clientId, scopeKey: manifest.scopeKey, designId: manifest.designId, recipient: manifest.recipient,
    transportChecksPassed: results.every(item => item.transportChecksPassed),
    alreadyRecordedCount: results.filter(item => item.state === 'already-recorded').length,
    unrecordedCount: results.filter(item => item.state === 'unrecorded').length,
    holdCount: results.filter(item => item.state === 'hold').length,
    automaticSendAllowed: false, entries: results,
    limitations: [
      'Unrecorded means no matching witness in the supplied history, not proof of an unsent message.',
      'History and recipient identity are caller supplied; recheck the exact live chat after an uncertain send.',
      'PNG header/hash checks do not decode pixels, establish HD source quality, colour management or creative approval.',
      'Creative and feedback receipts are local prerequisites. Benchmark rotation covers the current batch and supplied history. Their checks do not authenticate feedback coverage, detect a visually similar redraw of rejected artwork, or verify visual judgment, human approval, schedule, live mention entities or send authority.',
      'Does not send, mutate artwork/captions, reset delivery status or replace immutable historical receipts.',
    ],
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const args = process.argv.slice(2)
    const input = args.shift()
    const histories = []
    let output
    while (args.length) {
      const flag = args.shift()
      const value = args.shift()
      if (!value) throw new Error('Missing argument value')
      if (flag === '--history') histories.push(value)
      else if (flag === '--out' && !output) output = value
      else throw new Error('Unknown or duplicate argument')
    }
    if (!input || !output) throw new Error('Usage: delivery-guard.mjs manifest.json [--history prior.json] --out new-receipt.json')
    const inputPath = realpathSync(input)
    const result = auditDelivery(JSON.parse(readFileSync(inputPath, 'utf8')), resolve(inputPath, '..'),
      histories.map(file => JSON.parse(readFileSync(file, 'utf8'))))
    writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx', encoding: 'utf8' })
    console.log(JSON.stringify({ transportChecksPassed: result.transportChecksPassed,
      alreadyRecordedCount: result.alreadyRecordedCount, unrecordedCount: result.unrecordedCount,
      holdCount: result.holdCount, automaticSendAllowed: false }))
    if (result.holdCount || result.alreadyRecordedCount) process.exitCode = 1
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
