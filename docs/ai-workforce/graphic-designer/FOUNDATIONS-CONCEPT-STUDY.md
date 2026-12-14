# One brief, three poster ideas

29 November 2026. PICASSO studio exercise for a fictional workshop. Assume that
the workshop cuts panels to dimensions supplied by a homeowner. The aim is to
help someone facing an awkward corner recognise the next useful step. The
desired response is to bring a sketch with dimensions. The panel drawings
illustrate the exercise and the shapes imply a capability that would need
verification in a real brief.

## A short design-history reading

The museum record for Paul Rand’s 1982 IBM poster describes a visual rebus.
The viewer reads a picture as part of the name, so the imagery carries
information the headline would otherwise have to supply. For this exercise,
make the panel’s silhouette express “odd corner” before the viewer reads the
diagram label. This is an application of the image–word relationship. [LACMA collection record](https://collections.lacma.org/object/198018)

Rand’s original mechanical artwork also shows the craft that precedes a final
reproduction. A working file gives the designer something specific to adjust
after looking at the proof. The exercise keeps type, panel, guide marks and
leader line independently editable for the same practical reason. [University of Michigan Museum of Art collection record](https://umma.umich.edu/objects/ibm-poster-mechanical-artwork-rand-2-4/)

## Compare the concepts at the same display size

| Route | How the visual carries the idea | Critique at 360 px wide |
| --- | --- | --- |
| Start with the odd corner | A cut panel sits within the outline of the shape it must fit. | The homeowner can recognise the problem and see the service. In the rough, the leader ends at the bottom of the outline and makes the measurement point ambiguous. The service explanation also arrives late. |
| The gap you notice | Two oversized cut edges make the gap the largest gesture on the page. | The diagonal catches attention and ties to the headline. The shapes can read as decorative stripes at a glance, and the headline focuses on an irritation rather than the supported next action. |
| Not every room got the memo | A single irregular shape interrupts a grid of identical tiles. | The interruption and joke reinforce one another. The grid can suggest a tiling product, so the service line carries too much of the explanation. |

I selected the first route because a reader can connect the problem, the
material and the service in one glance. Each alternative tests a different
idea. With a real client, this choice would depend on actual product geometry,
approved copy and reviewer feedback.

## What changed after seeing the render

- The service line moved directly below the headline. At phone size, the viewer
  can understand the offer before decoding the illustration.
- The leader now starts at a marked inside corner. A separate depth guide
  distinguishes overall dimensions from the corner being discussed.
- The action became “Bring a sketch with your dimensions.” It gives the viewer
  a concrete next step and leaves the diagram free of unnecessary instructions.
- A quiet grid reinforces the measurement idea. The stronger marks are reserved
  for the outline, panel and one highlighted corner.

**Remaining critique.** The detail label is a secondary read at phone size,
and the outer measurement guides carry no values. The piece works as an
invitation to bring a sketch. A brief asking for a measuring tutorial would need
a different, step-by-step layout with examples.

## Evidence and reuse

The actual four 1080 × 1350 PNGs were inspected in a 360 × 450 per-poster
comparison. The selected revision was also inspected at full size. Its renderer
manifest contains 17 independent SVG layers, including five live text elements.
The dimensions and layer count describe the output. The comparisons reflect
the designer’s inspection and have yet to receive audience or human creative review.

Regenerate the study with the existing Poster Studio renderer.

```powershell
node scripts/poster-studio/concept-study.mjs <new-local-output-directory>
```

Local renders and editable source are under
`Pictures/CG-Graphic-Designer-private/design-school-20261129/concept-roughs`
and `concept-refined`. The comparator is `concept-comparison.png`.

Use this comparison method when a brief leaves the creative direction open.
Keep the promise steady, vary the relationship between the image and the words,
then compare the actual artwork. Record one clear reason for the preferred
route and one concrete weakness to address. A routine wording amendment can
continue through the existing amendment workflow.
