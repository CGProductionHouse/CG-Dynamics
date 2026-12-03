import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const width = 1080
const height = 1350
const paper = '#eee8dc'
const ink = '#182e29'
const cream = '#fff4db'
const lime = '#dfed9c'
const rect = (id, x, y, width, height, fill) => ({ id, type: 'rect', x, y, width, height, fill })
const path = (id, d, fill, style = {}) => ({ id, type: 'path', d, fill, ...style })
const type = (id, x, y, lines, fontSize, fill, style = {}) => ({
  id, type: 'text', x, y, lines: Array.isArray(lines) ? lines : [lines],
  fontFamily: 'Arial', fontSize, fill, ...style,
})

function scene(id, title, layers, canvas = { width, height }) {
  return {
    schemaVersion: 1,
    document: { id, title, description: 'Studio exercise for a fictional cut-to-size panel workshop.' },
    canvas, layers,
  }
}

function practicalRoute() {
  return scene('01-odd-corner', 'Start with the odd corner', [
    rect('background', 0, 0, width, height, paper),
    type('study-label', 76, 106, 'WORKSHOP STUDY', 30, ink, { fontWeight: 'bold', letterSpacing: 4 }),
    type('headline', 72, 248, ['Start with the', 'odd corner.'], 110, ink,
      { fontWeight: 'bold', lineHeight: 103, letterSpacing: -4 }),
    rect('diagram-field', 76, 411, 928, 683, ink),
    path('corner-plan', 'M277 568H790V746H601V964H277Z', '#27433a',
      { stroke: '#a8c5af', strokeWidth: 4 }),
    path('panel-shadow', 'M309 613H764V715H581V945H309Z', '#13251f'),
    path('cut-panel', 'M300 601H752V703H569V933H300Z', '#cc9c65',
      { stroke: '#f1ce92', strokeWidth: 3 }),
    path('panel-grain', 'M322 634C450 609 564 650 723 623M327 671C430 650 528 679 718 661M324 742C411 694 528 744 543 726M324 830C423 761 460 845 544 796M325 889C415 842 499 891 542 853',
      'none', { stroke: '#ad7e4c', strokeWidth: 3, opacity: .65 }),
    path('width-guide', 'M277 533H790M277 521V545M790 521V545', 'none',
      { stroke: lime, strokeWidth: 3 }),
    path('notch-guide', 'M601 756V964H665', 'none', { stroke: lime, strokeWidth: 4 }),
    type('diagram-note', 681, 976, 'CORNER', 29, lime, { fontWeight: 'bold', letterSpacing: 2 }),
    type('support', 76, 1179, 'Panels cut to your measurements.', 52, ink, { fontWeight: 'bold' }),
    type('action', 76, 1259, 'Bring the width, depth and corner dimensions.', 38, ink),
  ])
}

function gapRoute() {
  return scene('02-the-gap', 'The gap you notice', [
    rect('background', 0, 0, width, height, '#8e3026'),
    type('study-label', 76, 106, 'WORKSHOP STUDY', 30, cream, { fontWeight: 'bold', letterSpacing: 4 }),
    type('headline', 72, 255, ['The gap', 'you notice.'], 137, cream,
      { fontWeight: 'bold', letterSpacing: -5, lineHeight: 124 }),
    path('gap-dark', 'M0 577L1080 466V935L0 1046Z', '#321d19'),
    path('board-upper', 'M0 488L1080 419V548L0 746Z', '#e6b780'),
    path('board-lower', 'M0 818L1080 698V953L0 1056Z', '#ca935e'),
    path('board-edge', 'M0 746L1080 548V581L0 776Z', '#9b603b'),
    type('support', 76, 1168, 'Panels cut to your measurements.', 50, cream, { fontWeight: 'bold' }),
    type('action', 76, 1259, 'Bring a sketch and your dimensions.', 39, cream),
  ])
}

function memoRoute() {
  const tiles = [
    [74, 195], [267, 195], [460, 195], [653, 195], [846, 195],
    [74, 375], [267, 375], [460, 375], [653, 375], [846, 375],
    [74, 555], [267, 555], [460, 555], [653, 555], [846, 555],
  ]
  return scene('03-the-memo', 'Not every room got the memo', [
    rect('background', 0, 0, width, height, '#202c40'),
    type('study-label', 76, 106, 'WORKSHOP STUDY', 30, cream, { fontWeight: 'bold', letterSpacing: 4 }),
    ...tiles.map(([x, y], i) => rect('tile-' + i, x, y, 162, 150, '#3f5371')),
    path('odd-piece', 'M459 373H813V526H622V706H459Z', '#f1a074',
      { stroke: '#202c40', strokeWidth: 8 }),
    type('headline', 72, 868, ['Not every room', 'got the memo.'], 110, cream,
      { fontWeight: 'bold', letterSpacing: -4, lineHeight: 104 }),
    type('support', 76, 1120, 'Panels cut to your measurements.', 49, cream, { fontWeight: 'bold' }),
    type('action', 76, 1259, 'Bring a sketch and your dimensions.', 39, cream),
  ])
}

function refinedDiagram(layers) {
  return [
    path('grid', 'M156 560H925M156 650H925M156 740H925M156 830H925M156 920H925M156 1010H925M206 518V1040M316 518V1040M426 518V1040M536 518V1040M646 518V1040M756 518V1040M866 518V1040',
      'none', { stroke: '#587669', strokeWidth: 2, opacity: .25 }),
    ...['corner-plan', 'panel-shadow', 'cut-panel', 'panel-grain'].map(id => layers.get(id)),
    path('width-guide', 'M277 531H790M277 520V542M790 520V542', 'none',
      { stroke: '#a8c5af', strokeWidth: 3 }),
    path('depth-guide', 'M236 568V964M225 568H247M225 964H247', 'none',
      { stroke: '#a8c5af', strokeWidth: 3 }),
    path('notch-guide', 'M601 746L658 818H850', 'none',
      { stroke: lime, strokeWidth: 4 }),
    { id: 'inside-corner', type: 'ellipse', cx: 601, cy: 746, rx: 8, ry: 8, fill: lime },
    type('diagram-note', 659, 867, ['INSIDE', 'CORNER'], 32, lime,
      { fontWeight: 'bold', lineHeight: 37, letterSpacing: 2 }),
  ]
}

function refinedRoute() {
  const draft = practicalRoute()
  draft.document.id = '04-odd-corner-refined'
  const layers = new Map(draft.layers.map(layer => [layer.id, layer]))
  draft.layers = [
    layers.get('background'), layers.get('study-label'), layers.get('headline'),
    type('support', 76, 415, 'Panels cut to your measurements.', 47, ink),
    rect('diagram-field', 76, 465, 928, 635, ink),
    ...refinedDiagram(layers),
    path('action-rule', 'M76 1172H1004', 'none', { stroke: '#9eaea2', strokeWidth: 2 }),
    type('action', 76, 1243, 'Bring a sketch with your dimensions.', 49, ink, { fontWeight: 'bold' }),
  ]
  return draft
}

// Keep the proof illustration in proportion. The surrounding field and text
// are laid out separately for each format.
function placedDiagram(x, y, scale, labelSize) {
  const layers = new Map(practicalRoute().layers.map(layer => [layer.id, layer]))
  const illustration = refinedDiagram(layers).map(layer => {
    if (layer.id === 'grid') return { ...layer, opacity: .16 }
    if (layer.id === 'diagram-note') {
      return { ...layer, y: 882, fontSize: labelSize, lineHeight: labelSize + 6, letterSpacing: 1 }
    }
    return layer
  })
  return {
    id: 'measurement-diagram', type: 'group',
    transform: `translate(${x} ${y}) scale(${scale}) translate(-156 -518)`,
    layers: illustration,
  }
}

function squareRoute() {
  return scene('05-odd-corner-square', 'Odd corner, square layout', [
    rect('background', 0, 0, 1080, 1080, paper),
    type('study-label', 76, 93, 'WORKSHOP STUDY', 30, ink, { fontWeight: 'bold', letterSpacing: 4 }),
    type('headline', 72, 190, ['Start with the', 'odd corner.'], 99, ink,
      { fontWeight: 'bold', lineHeight: 93, letterSpacing: -3 }),
    type('support', 76, 343, 'Panels cut to your measurements.', 46, ink),
    rect('diagram-field', 76, 392, 928, 499, ink),
    placedDiagram(198, 411, .88, 43),
    type('action', 76, 996, 'Bring a sketch with your dimensions.', 49, ink, { fontWeight: 'bold' }),
  ], { width: 1080, height: 1080 })
}

function wideRoute() {
  return scene('06-odd-corner-wide', 'Odd corner, wide layout', [
    rect('background', 0, 0, 1440, 810, paper),
    type('study-label', 76, 94, 'WORKSHOP STUDY', 32, ink, { fontWeight: 'bold', letterSpacing: 4 }),
    type('headline', 72, 245, ['Start with the', 'odd corner.'], 93, ink,
      { fontWeight: 'bold', lineHeight: 90, letterSpacing: -3 }),
    type('support', 76, 437, ['Panels cut to', 'your measurements.'], 53, ink, { lineHeight: 60 }),
    path('action-rule', 'M76 583H645', 'none', { stroke: '#9eaea2', strokeWidth: 2 }),
    type('action', 76, 660, ['Bring a sketch', 'with your dimensions.'], 49, ink,
      { fontWeight: 'bold', lineHeight: 55 }),
    rect('diagram-field', 735, 0, 705, 810, ink),
    placedDiagram(774, 195, .81, 49),
  ], { width: 1440, height: 810 })
}

function editorialTypeRoute() {
  const base = squareRoute()
  base.document.id = '07-odd-corner-editorial'
  base.document.title = 'Odd corner, editorial typography'
  base.layers = base.layers.map(layer => {
    if (layer.id === 'headline') {
      return { ...layer, y: 192, fontFamily: 'Georgia', fontSize: 92,
        fontWeight: 'normal', lineHeight: 95, letterSpacing: -2 }
    }
    if (layer.id === 'action') return { ...layer, fontSize: 45 }
    return layer
  })
  return base
}

function longerCopyRoute(reflow) {
  const base = squareRoute()
  const headline = ['For the corner that', 'never quite fits.']
  const action = ['Bring a sketch with the width,', 'depth and inside-corner dimensions.']
  base.document.id = reflow ? '09-odd-corner-reflow' : '08-odd-corner-shrink'
  base.document.title = reflow ? 'Odd corner, longer copy with reflow' : 'Odd corner, longer copy scaled to one line'
  base.layers = base.layers.map(layer => {
    if (layer.id === 'headline') {
      return reflow
        ? { ...layer, lines: headline, y: 183, fontSize: 89, lineHeight: 89, letterSpacing: -2 }
        : { ...layer, lines: [headline.join(' ')], y: 226, fontSize: 50, letterSpacing: -1 }
    }
    if (layer.id === 'action') {
      return reflow
        ? { ...layer, lines: action, y: 935, fontSize: 45, lineHeight: 52 }
        : { ...layer, lines: [action.join(' ')], fontSize: 28 }
    }
    if (reflow && layer.id === 'diagram-field') return { ...layer, height: 458 }
    if (reflow && layer.id === 'measurement-diagram') return placedDiagram(230, 410, .8, 43)
    return layer
  })
  return base
}

function colourRoute(id, title, accent) {
  const base = squareRoute()
  base.document.id = id
  base.document.title = title
  const diagram = base.layers.find(layer => layer.id === 'measurement-diagram')
  diagram.layers = diagram.layers.map(layer => {
    if (layer.id === 'notch-guide') return { ...layer, stroke: accent }
    if (layer.id === 'inside-corner' || layer.id === 'diagram-note') return { ...layer, fill: accent }
    return layer
  })
  return base
}

const output = process.argv[2]
if (!output) throw new Error('Supply a new local directory for the concept study')
const target = resolve(output)
mkdirSync(target)
const renderer = fileURLToPath(new URL('./poster-studio.mjs', import.meta.url))
let drafts = [practicalRoute(), gapRoute(), memoRoute(), refinedRoute()]
if (process.argv.includes('--format-study')) drafts = [squareRoute(), wideRoute()]
if (process.argv.includes('--refined-only')) drafts = [refinedRoute()]
if (process.argv.includes('--type-study')) {
  drafts = [squareRoute(), editorialTypeRoute(), longerCopyRoute(false), longerCopyRoute(true)]
}
if (process.argv.includes('--colour-study')) {
  drafts = [
    colourRoute('10-odd-corner-terracotta', 'Odd corner, terracotta callout', '#a85137'),
    colourRoute('11-odd-corner-amber', 'Odd corner, light amber callout', '#f4bc72'),
  ]
}
for (const draft of drafts) {
  const source = resolve(target, draft.document.id + '.scene.json')
  writeFileSync(source, JSON.stringify(draft, null, 2) + '\n', { flag: 'wx' })
  console.log(execFileSync(process.execPath, [renderer, 'render', source, '--out', target], {
    encoding: 'utf8', windowsHide: true, timeout: 90_000,
  }))
}
