# How one identity handles two different jobs

## Professional lesson and case studies

| Source inspected | What the designer did | What to practise |
| --- | --- | --- |
| [Paula Scher, BBC Maestro sample lesson 5, pp. 6–7](https://assets.cdn.bbcmaestro.com/paula-scher-lesson-0-course-notes.pdf) | Scher explains how the varied widths she saw in historical wood type suggested a visual language for a theatre serving a wide public. On page 6, the real poster series combines large vertical lettering with changing clusters of show titles. Page 7 discusses trial and error with scale, form and balance. | Find a reason for a visual device in the brief. Compare several related pieces and identify what carries recognition across them. |
| [Pentagram, Shakespeare in the Park 2025](https://www.pentagram.com/work/shakespeare-in-the-park-2025) | The case-study text describes how the campaign retained the theatre's Knockout type and used a new circular composition drawn from the Delacorte's seating and the city-wide programme. | Keep the identity recognisable while letting the subject of the campaign shape the composition. For this case the text was available and the image CDN returned 403. Scher's earlier poster series above was visually reviewed in the lesson PDF. |
| [Gretel, Rhode Island School of Design](https://gretelny.com/risd) | The studio describes a more expressive serif and a quieter sans within a modular identity. Its photographed flags show two different marks on the same blue field. The shared colour is doing real recognition work across those variations. | Give expressive type and informational type different jobs. Plan which assets stay recognisable and which can change for a given application. |
| [GOV.UK Design System, type scale](https://design-system.service.gov.uk/styles/type-scale/) | The implementation guide pairs type size with line height and treats display hierarchy differently across screen sizes. | Define sizes by reading role and check the actual rendered size. Its web values are examples for that service. Size the practice poster on its own terms. |

The source reading includes Scher's free lesson notes and an inspected
page image, Gretel's case study and photographed flags, and the GOV.UK
implementation examples. The exercise uses original wording, illustrated
shapes and local type. Published reference artwork stays outside the work.

## Original brief and design decisions

The Repair Bench is a fictional clothes-mending workshop aimed at people
with a favourite garment that needs a simple repair. An invitation must make
the idea appealing and give one concrete action. A companion card must tell
someone who already plans to come what to bring. No venue, times or real event
details are asserted.

| Decision | Invitation | Bring-list |
| --- | --- | --- |
| First read | “Keep it. Mend it.” in two large lines, with gold emphasising the action | “Before you come.” on a quiet paper field, with “WHAT TO BRING” giving the context |
| Visual structure | Large close view of a mended jumper. A loose thread makes the act of repair visible. | Dark information panel, two clearly labelled rows and a rule separating required from optional |
| Type roles | Georgia display leads. Arial names the workshop and states the next step. | Georgia identifies the page. Arial makes the list quick to scan. |
| Family resemblance | Plum, cream and gold roles, the same 80 px left alignment, wordmark and stitch-and-needle motif | The same anchors, with cream leading and plum grouping the detailed instructions |

## Critique and revision

The first outputs were reviewed together at 360 px. The three Xs in the
signature read like placeholder characters at that size. The bring-list
also gave “one garment” headline treatment before repeating it as the first
item. In the second render, a broken seam and needle give the recurring mark
a visual connection to mending. The new headline leaves the required item
to the list. The optional copy now names a concrete alternative.

The gold thread, visible patch and illustrated ribbing do enough to suggest
repair on the invitation. The trailing thread crosses the garment silhouette
into the space beside it. The workshop descriptor and action sit below.
On the companion the small needle mark can read as a stitch alone.
The name and colour carry the recognition if a reader misses that
detail. A reader test would check whether someone can quickly name the workshop
and distinguish the required item from the optional supplies.

For a real campaign, write down two or three identity anchors and the job of
each piece first. Review the output side by side at delivery size. If the
pieces feel unrelated, check the anchors. If the hierarchy repeats, check
whether both pieces have the same job.

## Reproduce the practice render

```powershell
node scripts/poster-studio/identity-study.mjs <new-private-study-directory>
```

Two 1080 × 1350 PNGs, editable SVGs, manifests and scene files are produced.
The process uses the existing renderer and local Arial and Georgia. No font
file or third-party artwork is embedded. The revision's second preview timed
out after writing the PNG. A clean rerun completed both manifests and produced
a byte-identical copy of the inspected review board. Human review is pending.
