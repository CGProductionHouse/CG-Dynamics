// Original synthetic teaching diagrams. Not client art, templates or quality certification.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const output = process.argv[2] && resolve(process.argv[2])
if (!output || existsSync(output)) throw new Error('Supply a new output directory; existing studies are never overwritten')
mkdirSync(output, { recursive: true })
const renderer = fileURLToPath(new URL('./poster-studio.mjs', import.meta.url))
let next = 0
const id = () => `study-${++next}`
const rect = (x, y, width, height, fill, options = {}) => ({ id: id(), type: 'rect', x, y, width, height, fill, ...options })
const text = (x, y, value, fontSize = 26, fill = '#19252b', options = {}) => ({ id: id(), type: 'text', x, y,
  lines: Array.isArray(value) ? value : [value], fontSize, fill, fontFamily: 'Arial', lineHeight: fontSize * 1.1, ...options })
const path = (d, fill, options = {}) => ({ id: id(), type: 'path', d, fill, ...options })
const group = (x, y, layers) => ({ id: id(), type: 'group', transform: `translate(${x} ${y})`, layers })
const cream = '#f2eee7', dark = '#19252b', gold = '#e3b94f'
function board(key, title, subtitle, layers, definitions = []) {
  return { schemaVersion: 1, document: { id: key, title, description: 'Original synthetic design-school exercise; not a client poster or offer.' },
    canvas: { width: 1600, height: 1000 }, definitions, layers: [rect(0, 0, 1600, 1000, cream),
      text(60, 55, 'PICASSO / FOUNDATION STUDIES / SYNTHETIC ART', 18), text(60, 112, title, 49, dark, { fontWeight: 'bold' }),
      text(60, 153, subtitle, 22), ...layers] }
}
const studies = []
studies.push(board('01-hierarchy', 'GIVE THE MESSAGE A CLEAR FIRST READ.',
  'Same copy, different hierarchy and spacing. A multi-variable composition study, not an audience experiment.', [
    rect(60, 202, 710, 674, dark), rect(830, 202, 710, 674, dark),
    text(96, 248, 'A / DELIBERATE FAILURE', 18, '#bec4c5'),
    text(96, 370, ['SMALL DETAIL.', 'BIG DIFFERENCE.', 'Attention belongs to the promise.', 'VIEW THE DETAIL'], 31, cream, { lineHeight: 115 }),
    text(866, 248, 'B / STRONGER FIRST READ', 18, '#bec4c5'),
    text(866, 427, ['SMALL DETAIL.', 'BIG DIFFERENCE.'], 68, cream, { fontWeight: 'bold', lineHeight: 73 }),
    rect(866, 534, 122, 7, gold), text(866, 603, ['Attention belongs', 'to the promise.'], 28, '#d0d6d6', { lineHeight: 36 }),
    text(866, 812, 'VIEW THE DETAIL', 22, gold, { fontWeight: 'bold' }),
    text(60, 925, 'Critique: the reading order is deliberate; the copy forms related groups. Colour alone does not carry the hierarchy.', 23),
  ]))

function channel(v) { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
function luminance(hex) {
  const rgb = [1, 3, 5].map(i => channel(parseInt(hex.slice(i, i + 2), 16)))
  return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722
}
function ratio(a, b) { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05) }
if (Math.abs(ratio('#ffffff', '#000000') - 21) > 1e-10 || ratio(dark, dark) !== 1) throw new Error('Contrast reference check failed')
const pairs = [[cream, dark], ['#ffffff', gold], [dark, gold], [gold, dark]]
studies.push(board('02-colour', 'A COLOUR IS NEVER SEEN ALONE.',
  'Both central patches use exactly #858585. The surrounds change; the patch data does not.', [
    rect(60, 206, 710, 390, '#151b24'), rect(830, 206, 710, 390, '#e8dfce'),
    rect(260, 304, 310, 180, '#858585'), rect(1030, 304, 310, 180, '#858585'),
    text(60, 650, 'Hue contrast is not the same thing as readable value contrast.', 28, dark, { fontWeight: 'bold' }),
    ...pairs.flatMap(([fg, bg], i) => [rect(60 + i * 375, 694, 350, 140, bg),
      text(84 + i * 375, 746, 'READ THE TYPE', 25, fg, { fontWeight: 'bold' }),
      text(84 + i * 375, 793, `${ratio(fg, bg).toFixed(2)} : 1`, 25, fg)]),
    text(60, 892, 'Ratios describe these exact solid sRGB pairs only; they do not certify a photograph or a complete poster.', 22),
    text(60, 933, 'Practice: preserve the approved palette; alter area, value or placement before inventing new brand colours.', 22),
  ]))

function slab(x, y, w, h, fill = '#c8bda8') {
  return [path(`M${x} ${y}L${x + 45} ${y - 25}H${x + w + 45}L${x + w} ${y}Z`, '#e3dacb'),
    path(`M${x + w} ${y}L${x + w + 45} ${y - 25}V${y + h - 25}L${x + w} ${y + h}Z`, '#8d8171'),
    rect(x, y, w, h, fill)]
}
studies.push(board('03-composition', 'ONE MESSAGE. THREE VISUAL STRUCTURES.',
  'Original geometric illustrations and a fictional LAB mark. Structure varies; clarity must survive.', [
    ...[60, 560, 1060].map(x => rect(x, 202, 460, 650, dark)),
    group(60, 202, [text(30, 45, 'LAB', 24, gold, { fontWeight: 'bold' }),
      text(230, 150, ['MAKE ROOM', 'FOR BETTER.'], 43, cream, { textAnchor: 'middle', lineHeight: 47, fontWeight: 'bold' }),
      ...slab(86, 340, 230, 160), text(230, 600, '01 / CENTRED + ANCHORED', 17, cream, { textAnchor: 'middle' })]),
    group(560, 202, [rect(0, 0, 198, 650, '#d8cdb7'), text(22, 86, ['MAKE', 'ROOM', 'FOR', 'BETTER.'], 34, dark, { fontWeight: 'bold', lineHeight: 38 }),
      ...slab(209, 305, 159, 231), text(209, 590, 'LAB', 25, gold, { fontWeight: 'bold' })]),
    group(1060, 202, [path('M0 650V320L460 110V650Z', '#344950'),
      text(430, 175, ['MAKE ROOM', 'FOR BETTER.'], 43, cream, { textAnchor: 'end', lineHeight: 47, fontWeight: 'bold' }),
      ...slab(34, 399, 225, 135), text(430, 600, 'LAB', 25, gold, { textAnchor: 'end', fontWeight: 'bold' })]),
    text(60, 908, 'A: central axis. B: side rail and counterweight. C: shared right edge with an opposing material mass.', 23),
    text(60, 948, 'These are studies of balance, not three ready-made templates to repeat across a client month.', 23),
  ]))

studies.push(board('04-depth', 'MAKE DEPTH BELONG TO THE OBJECT.',
  'Compare a flat symbol with an independent top, side, face, highlight and soft contact shadow.', [
    rect(60, 202, 710, 650, '#ded8cc'), rect(830, 202, 710, 650, '#ded8cc'),
    text(96, 251, 'A / FLAT SYMBOL', 18), text(866, 251, 'B / MATERIAL PLANES', 18),
    rect(184, 400, 420, 240, '#b6aa95'),
    { id: id(), type: 'ellipse', cx: 1190, cy: 666, rx: 252, ry: 17, fill: '#2a2319', opacity: .3, filter: 'contact' },
    path('M954 423L1014 369H1434L1374 423Z', '#e7decf'),
    path('M1374 423L1434 369V609L1374 663Z', '#867863'),
    rect(954, 423, 420, 240, 'url(#faceLight)'), path('M954 423H1374', 'none', { stroke: '#f5f0e6', strokeWidth: 3 }),
    text(96, 782, 'One plane; no implied material.', 24),
    text(866, 782, ['One light direction.', 'Shadow connects the form to its ground.'], 24, dark, { lineHeight: 29 }),
    text(60, 915, 'For real photos: preserve source pixels, register masks and match lighting. More layers alone do not create depth.', 22),
    text(60, 951, 'No client image, texture, logo, purchased asset or generated identity is used in these exercises.', 22),
  ], [{ id: 'faceLight', type: 'linearGradient', x1: '0%', y1: '0%', x2: '100%', y2: '100%',
    stops: [{ offset: '0%', color: '#d7cdb9' }, { offset: '100%', color: '#a89b83' }] },
    { id: 'contact', type: 'filter', content: '<feGaussianBlur stdDeviation="9"/>' }]))

function render(scene) {
  const source = resolve(output, `${scene.document.id}.scene.json`)
  writeFileSync(source, JSON.stringify(scene, null, 2) + '\n', { flag: 'wx' })
  const rendered = spawnSync(process.execPath, [renderer, 'render', source, '--out', output], { encoding: 'utf8', windowsHide: true, timeout: 90000 })
  if (rendered.status !== 0) throw new Error(rendered.stderr || rendered.stdout || 'Study render failed')
  return JSON.parse(rendered.stdout)
}
const results = studies.map(render)
const overview = { schemaVersion: 1, document: { id: '05-overview', title: 'PICASSO original foundation studies' },
  canvas: { width: 1600, height: 1100 }, layers: [rect(0, 0, 1600, 1100, '#d5d1c9'),
    text(40, 42, 'ORIGINAL FOUNDATION STUDIES / NOT CLIENT ARTWORK', 24),
    ...results.map((result, i) => ({ id: id(), type: 'image', asset: `${studies[i].document.id}/${studies[i].document.id}.png`,
      x: 20 + (i % 2) * 800, y: 70 + Math.floor(i / 2) * 505, width: 780, height: 487.5 }))] }
results.push(render(overview))
writeFileSync(resolve(output, 'study-record.json'), JSON.stringify({ schemaVersion: 1, synthetic: true, noClientAssets: true,
  font: 'Local Arial; no font file embedded or redistributed', actualCreativeApproval: false,
  contrastPairs: pairs.map(([foreground, background]) => ({ foreground, background, ratio: ratio(foreground, background) })),
  limitations: ['Original educational studies, not proven conversion/attention outcomes.', 'Native SVG/PNG practice, not Canva/PSD/client acceptance.',
    'Solid-pair contrast does not evaluate complex backgrounds or establish entire-design compliance.'], results }, null, 2), { flag: 'wx' })
console.log(JSON.stringify({ output, studies: studies.length, overview: results.at(-1).pngPath }))
