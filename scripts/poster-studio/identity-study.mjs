import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const plum = '#341b32'
const paper = '#fff1d8'
const gold = '#f7c969'
const coral = '#f69984'
const canvas = { width: 1080, height: 1350 }

const rect = (id, x, y, width, height, fill) => ({ id, type: 'rect', x, y, width, height, fill })
const path = (id, d, fill, style = {}) => ({ id, type: 'path', d, fill, ...style })
const text = (id, x, y, lines, fontSize, fill, style = {}) => ({
  id, type: 'text', x, y, lines: Array.isArray(lines) ? lines : [lines], fontSize,
  fill, fontFamily: 'Arial', ...style,
})
const display = (id, x, y, lines, fontSize, fill, style = {}) =>
  text(id, x, y, lines, fontSize, fill, { fontFamily: 'Georgia', fontWeight: 'bold', ...style })
const label = (id, x, y, lines, fill) =>
  text(id, x, y, lines, 31, fill, { fontWeight: 'bold', letterSpacing: 4 })
const stroke = (id, d, colour, width, style = {}) =>
  path(id, d, 'none', { stroke: colour, strokeWidth: width, strokeLinecap: 'round', ...style })

function signature(foreground, stitchColour) {
  return [
    label('signature', 80, 105, 'THE REPAIR BENCH', foreground),
    stroke('stitch-mark', 'M902 103h11m11 0h11m11 0h11m-37-10l-8 20m30-20l-8 20m30-20l-8 20', stitchColour, 4),
    stroke('needle-mark', 'M974 117l20-22q7-8 10-5t-4 11l-26 16m20-18l4-4', stitchColour, 3),
  ]
}

function scene(id, title, layers) {
  return { schemaVersion: 1, document: {
    id, title, description: 'Original practice design for a fictional clothes-mending workshop.',
  }, canvas, layers }
}

const jumper = 'M474 476Q501 490 528 493Q579 562 651 500L712 500Q752 511 780 549L976 758Q987 773 973 788L901 856Q891 864 879 854L753 727L761 1018Q760 1032 743 1032H440Q429 1030 429 1017L440 743L327 863Q313 875 302 864L234 801Q225 791 234 779L413 544Q441 497 474 476Z'

const announcement = scene('01-keep-it-mend-it', 'Keep it. Mend it.', [
  rect('ground', 0, 0, canvas.width, canvas.height, plum),
  ...signature(paper, gold),
  display('lead', 73, 285, 'Keep it.', 159, paper, { letterSpacing: -7 }),
  display('turn', 73, 447, 'Mend it.', 159, gold, { letterSpacing: -7 }),
  path('garment-shadow', jumper, '#241321', { transform: 'translate(12 17)' }),
  path('garment', jumper, coral),
  path('collar', 'M526 493Q584 520 651 500Q611 566 568 558Q541 548 526 493Z', '#a25360'),
  stroke('garment-seams', 'M525 510Q562 593 643 531M450 606Q468 678 439 742M736 608Q715 671 754 728M260 746L336 815M855 813L933 738M431 991H759', '#a25360', 5),
  stroke('rib-knit', 'M290 763l-26 28m43-13l-26 28m43-13l-26 28m43-13l-26 28m564-34l26 27m-13-42l27 28m-14-42l26 27m-13-42l26 28M467 1001v20m28-20v20m28-20v20m28-20v20m28-20v20m28-20v20m28-20v20m28-20v20m28-20v20m28-20v20', '#a25360', 4),
  path('patch', 'M581 750L704 772L683 897L560 872Z', '#f5d59b', { stroke: '#6c374b', strokeWidth: 4 }),
  stroke('patch-stitches', 'M584 772L681 790L665 873L580 855Z', '#723c51', 4, { strokeDasharray: '8 9' }),
  stroke('visible-mend', 'M611 804l12 29m-22-9l31-13m18-1l12 28m-21-9l30-12', '#723c51', 5),
  stroke('thread-tail', 'M666 868C707 925 771 945 826 919S892 914 870 951C852 977 865 998 902 994C946 989 979 958 989 933', gold, 6),
  label('event-type', 80, 1127, 'CLOTHES-MENDING WORKSHOP', gold),
  text('invitation', 80, 1192, 'Bring one garment to repair.', 57, paper, { fontWeight: 'bold' }),
  text('practice-footer', 80, 1276, 'FICTIONAL STUDIO EXERCISE', 25, paper, { letterSpacing: 2 }),
])

const bringList = scene('02-bring-one-garment', 'Before you come', [
  rect('ground', 0, 0, canvas.width, canvas.height, paper),
  ...signature(plum, '#9a4252'),
  label('kicker', 80, 226, 'WHAT TO BRING', '#863b4b'),
  display('checklist-headline', 73, 358, ['Before you', 'come.'], 126, plum,
    { lineHeight: 124, letterSpacing: -5 }),
  rect('checklist-field', 0, 568, canvas.width, 782, plum),
  stroke('first-rule', 'M80 609H1000', '#a67183', 2),
  label('needed', 80, 685, 'BRING', gold),
  text('item-one', 80, 760, 'One clean garment.', 63, paper, { fontWeight: 'bold' }),
  text('item-one-detail', 80, 822, 'Choose something with a tear or loose seam.', 40, paper),
  stroke('second-rule', 'M80 894H1000', '#a67183', 2),
  label('optional', 80, 973, 'IF YOU HAVE IT', gold),
  text('item-two', 80, 1048, 'Matching thread.', 63, paper, { fontWeight: 'bold' }),
  text('item-two-detail', 80, 1110, 'Or a spare button for a missing one.', 40, paper),
  label('event-type', 80, 1212, 'CLOTHES-MENDING WORKSHOP', paper),
  text('practice-footer', 80, 1276, 'FICTIONAL STUDIO EXERCISE', 25, paper, { letterSpacing: 2 }),
])

const directory = process.argv[2]
if (!directory) throw new Error('Supply a new private directory for the identity study')
const output = resolve(directory)
mkdirSync(output)
const renderer = fileURLToPath(new URL('./poster-studio.mjs', import.meta.url))
for (const draft of [announcement, bringList]) {
  const source = resolve(output, `${draft.document.id}.scene.json`)
  writeFileSync(source, JSON.stringify(draft, null, 2) + '\n', { flag: 'wx' })
  console.log(execFileSync(process.execPath, [renderer, 'render', source, '--out', output], {
    encoding: 'utf8', windowsHide: true, timeout: 90_000,
  }))
}
