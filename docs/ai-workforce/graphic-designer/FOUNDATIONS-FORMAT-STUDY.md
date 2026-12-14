# One idea across three formats

PICASSO design exercise, 29 November 2026. The fictional cut-panel workshop
brief continues from the concept comparison. The viewer should recognise
the awkward corner, understand the service and know to bring a measured sketch.
[Concept study](FOUNDATIONS-CONCEPT-STUDY.md)

Vignelli describes using columns and horizontal modules to give information a
consistent structure. His chapter on scale treats size as a relationship within
the particular context. I used those ideas to change the alignment and type size
for each canvas while retaining the material illustration and colour roles.
[The Vignelli Canon, printed pages 38 and 72](https://www.rit.edu/vignellicenter/sites/rit.edu.vignellicenter/files/documents/The%20Vignelli%20Canon.pdf)

| Format | Layout decision | Observation at 360 px wide |
| --- | --- | --- |
| Portrait, 1080 × 1350 | Stack the headline, service, diagram and action on one left edge. | The tall diagram has more breathing room. The detail label is a secondary read. |
| Square, 1080 × 1080 | Keep the vertical sequence. Shorten the diagram field and give the action a distinct strip of paper below it. | The service and action retain almost the same perceived size as the portrait. The slightly tighter first line and illustration make the square feel more compact. |
| Landscape, 1440 × 810 | Put the copy in a left column and give the diagram a full-height field on the right. Reflow the service and action onto two lines. | The wider composition gives copy and illustration independent space, but the same 360 px display width gives each column fewer pixels. The call to action and diagram label require more effort to read. |

The first square and landscape renders put the diagram label close to the
pointer line. The revision lowers the label and quiets the construction grid.
The wide label is also smaller so it competes less with the service. Its
remaining weakness is small-screen detail. If the wide version had to carry
exact measurements, the visible format would need larger labels or space
for a follow-up panel. This example uses a symbolic measurement graphic and
the main action is still in the large type.

For a format change, keep the message and roles of the elements in view.
Lay out each target at its own aspect ratio. Preserve illustration
proportions and reflow the text around the available space. Compare the
exports at their intended display size and document which element loses
priority first. The comparisons here are designer observations.

## Files and verification

The two new formats were rendered locally with the existing Poster Studio
script. The final PNGs have the intended canvas dimensions and each SVG has
five separately editable text elements. A rerender produced identical
portrait SVG bytes. The full-size variants and the comparison at 360 px per
poster were visually inspected. Human creative review is pending.

```powershell
node scripts/poster-studio/concept-study.mjs <new-local-output-directory> --format-study
```

Editable scenes, SVGs, PNGs and the comparison board are in the private
`design-school-20261129/format-study-r2` folder. The exercise used R0 in
additional spend.
