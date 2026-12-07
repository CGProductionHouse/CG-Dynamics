// Actual preserved Nolan components and the staff stylesheet; existing offline
// adapters only. No real sessions, remote requests, writes or agent reports.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { buildPreview } from './build-nolan-review-preview.mjs'

if (!process.env.CG_PLAYWRIGHT_MODULE) throw Error('Existing local Playwright required')
const { chromium } = await import(pathToFileURL(process.env.CG_PLAYWRIGHT_MODULE).href)
const output = process.env.CG_NOLAN_DESIGN_OUTPUT ?? join(tmpdir(), 'cg-nolan-staff-design')
const { html } = await buildPreview(join(output, 'nolan.html'))
const css = readFileSync('src/styles/staff-workspace.css', 'utf8')
// Match production cascade: staff sheet precedes the workbook's lazy CSS.
const scoped = html.replace('<style>', `<style>${css}</style><style>`)
  .replace('<div id="root"></div>', '<div data-staff-shell><div id="root"></div></div>')
const file = join(output, 'staff.html')
writeFileSync(file, scoped)
const browser = await chromium.launch({ headless: true, channel: process.env.CG_PLAYWRIGHT_CHANNEL || undefined })
try {
  for (const width of [1440, 375, 390, 430]) {
    const page = await browser.newPage({ viewport: { width, height: 1000 } })
    const errors = [], requests = []
    page.on('pageerror', error => errors.push(error.message))
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.protocol === 'file:' && route.request().method() === 'GET') return route.continue()
      requests.push({ protocol: url.protocol, host: url.host }); return route.abort()
    })
    await page.goto(pathToFileURL(file).href)
    const board = page.locator('.nolan-board')
    await board.locator('.card').first().waitFor()
    const colors = await board.evaluate(element => ({
      background: getComputedStyle(element).backgroundColor,
      panels: [...element.querySelectorAll('aside,.metric,.focus,.grid.list,.card')]
        .map(panel => getComputedStyle(panel).backgroundColor),
    }))
    assert.equal(colors.background, 'rgb(12, 17, 19)', 'Workbook follows neutral staff theme')
    for (const color of colors.panels) assert.ok(!/^rgb\((?:2[0-5]\d|1[6-9]\d), (?:2[0-5]\d|1[6-9]\d),/.test(color), 'No pale panel remains: ' + color)
    const cards = board.locator('.card')
    assert.equal(await cards.count(), 3)
    await board.locator('.search input').fill('Sample storyboard')
    await page.waitForFunction(() => document.querySelectorAll('.nolan-board .card').length === 1)
    await board.getByRole('button', { name: 'Clear filters', exact: true }).click()
    await page.waitForFunction(() => document.querySelectorAll('.nolan-board .card').length === 3)
    const details = cards.first().locator('.native-details')
    await details.locator('summary').click()
    assert.equal(await details.getAttribute('open'), '')
    await details.locator('summary').click()
    assert.equal(await details.getAttribute('open'), null)
    for (const selector of ['.search input', '.toolbar select', '.refresh-data', '.native-details>summary', '.source-link']) {
      const size = await board.locator(selector).first().boundingBox()
      assert.ok(size && size.height >= 44, selector + ' has a phone-sized touch target')
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    assert.deepEqual(errors, []); assert.deepEqual(requests, [])
    await board.screenshot({ path: join(output, `nolan-${width}.png`) })
    await page.close()
    console.log(`PASS ${width}px: actual Nolan/workbook preserved; neutral palette, search/clear/details,44px controls, no overflow/runtime/remote requests; offline sample only`)
  }
} finally { await browser.close() }
