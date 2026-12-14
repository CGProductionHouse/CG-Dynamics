import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`
  }
  return JSON.stringify(value)
}
const sha = value => createHash('sha256').update(canonical(value)).digest('hex')
const escape = key => String(key).replaceAll('~', '~0').replaceAll('/', '~1')

function content(snapshot) {
  const value = snapshot?.design_content
  const count = snapshot?.design_metadata?.page_count
  if (!snapshot?.design_metadata?.id || !Array.isArray(value?.pages) ||
      !Number.isInteger(count) || count < 1 || value.pages.length !== count || value.page_metadata?.truncated === true) {
    throw new Error('A complete native document with exact design ID/page count is required')
  }
  const ids = new Set()
  const locators = new Set()
  for (const page of value.pages) {
    if (!page?.id || ids.has(page.id) || !Array.isArray(page.elements)) throw new Error('Missing or duplicate native page identity')
    ids.add(page.id)
    for (const element of page.elements) {
      if (!element?.locator_id || locators.has(element.locator_id)) throw new Error('Missing or duplicate native element locator')
      locators.add(element.locator_id)
    }
  }
  // Transport pagination/transaction metadata can vary between reads. Everything
  // inside the actual native document, including notes and ordering, is retained.
  const { page_metadata: ignored, ...document } = value
  void ignored
  return document
}

export const nativeDocumentHash = snapshot => sha(content(snapshot))

function field(element, pointer) {
  if (typeof pointer !== 'string' || !pointer.startsWith('/') || /~(?![01])/u.test(pointer)) throw new Error('Use an exact JSON Pointer field path')
  const keys = pointer.slice(1).split('/').map(key => key.replaceAll('~1', '/').replaceAll('~0', '~'))
  if (keys.some(key => ['__proto__', 'prototype', 'constructor'].includes(key)) ||
      ['id', 'locator_id', 'type'].includes(keys.at(-1))) throw new Error('Identity/type changes are outside isolated amendments')
  let parent = element
  for (const key of keys.slice(0, -1)) {
    if (parent === null || typeof parent !== 'object' || !Object.hasOwn(parent, key)) throw new Error('Native field path is absent')
    parent = parent[key]
  }
  const key = keys.at(-1)
  if (parent === null || typeof parent !== 'object' || !Object.hasOwn(parent, key)) throw new Error('Native field path is absent')
  return { parent, key }
}

function difference(left, right, path = '') {
  if (canonical(left) === canonical(right)) return []
  if (left && right && typeof left === 'object' && typeof right === 'object' && Array.isArray(left) === Array.isArray(right)) {
    const keys = [...new Set([...Object.keys(left), ...Object.keys(right)])]
    return keys.flatMap(key => {
      const next = `${path}/${escape(key)}`
      return Object.hasOwn(left, key) && Object.hasOwn(right, key) ? difference(left[key], right[key], next) : [next]
    })
  }
  return [path || '/']
}

/** Exact native-record comparison, not visual quality or remote write authority. */
export function auditNativeAmendment(before, after, plan) {
  const baseline = content(before)
  const actual = content(after)
  const baselineSha256 = sha(baseline)
  if (plan?.schemaVersion !== 1 || plan.designId !== before.design_metadata.id ||
      plan.designId !== after.design_metadata.id || plan.baselineSha256 !== baselineSha256) {
    throw new Error('Plan does not bind this exact native baseline/design')
  }
  if (!Array.isArray(plan.changes) || !plan.changes.length) throw new Error('Explicit nonempty changes are required')
  const expected = structuredClone(baseline)
  const seen = new Set()
  for (const change of plan.changes) {
    const page = expected.pages.find(item => item.id === change.pageId)
    const element = page?.elements.find(item => item.locator_id === change.locatorId)
    if (!element) throw new Error('Target page/locator is absent from this baseline')
    const key = JSON.stringify([change.pageId, change.locatorId, change.path])
    if (seen.has(key)) throw new Error('Duplicate amendment field')
    seen.add(key)
    for (const value of [change.before, change.after]) {
      if ((value !== null && !['string', 'number', 'boolean'].includes(typeof value)) ||
          (typeof value === 'number' && !Number.isFinite(value))) throw new Error('Changes must bind explicit finite scalar field values')
    }
    if (Object.is(change.before, change.after)) throw new Error('No-op changes cannot prove an amendment')
    const target = field(element, change.path)
    if (!Object.is(target.parent[target.key], change.before)) throw new Error('Stale expected field value')
    target.parent[target.key] = change.after
  }
  const unexpectedOrMissingPaths = difference(expected, actual)
  return {
    schemaVersion: 1, designId: plan.designId, baselineSha256,
    actualSha256: sha(actual), expectedSha256: sha(expected),
    nativePreservationPassed: unexpectedOrMissingPaths.length === 0,
    plannedFieldCount: plan.changes.length,
    actualChangedPaths: difference(baseline, actual), unexpectedOrMissingPaths,
    pageCount: baseline.pages.length, automaticCommitAllowed: false,
    limitations: [
      'Requires caller-captured unfiltered full reads; cannot authenticate remote state or detect fields omitted from both snapshots.',
      'Does not inspect pixels, fonts as rendered, masks, clipping, depth, creative quality or source rights.',
      'Does not grant page ownership, production approval, commit/send authority or normal-ChatGPT execution.',
    ],
  }
}

if (typeof process !== 'undefined' && process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [before, after, plan, flag, output, ...extra] = process.argv.slice(2)
    if (!before || !after || !plan || flag !== '--out' || !output || extra.length) throw new Error('Usage: native-amendment-guard.mjs before.json after.json plan.json --out new-receipt.json')
    const read = path => JSON.parse(readFileSync(path, 'utf8'))
    const result = auditNativeAmendment(read(before), read(after), read(plan))
    writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx', encoding: 'utf8' })
    console.log(JSON.stringify({ nativePreservationPassed: result.nativePreservationPassed, plannedFieldCount: result.plannedFieldCount,
      unexpectedOrMissingCount: result.unexpectedOrMissingPaths.length, automaticCommitAllowed: false }))
    if (!result.nativePreservationPassed) process.exitCode = 1
  } catch (error) { console.error(error.message); process.exitCode = 1 }
}
