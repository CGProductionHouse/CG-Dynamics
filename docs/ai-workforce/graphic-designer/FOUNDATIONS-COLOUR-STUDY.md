# A callout that holds up in greyscale

The square workshop poster asks the reader to measure an irregular corner.
Its leader line, dot and “INSIDE CORNER” label connect that instruction to the
exact point on the diagram. This exercise changes the colour of those three
elements while holding the copy, typography, placement and illustration
constant. [Square format study](FOUNDATIONS-FORMAT-STUDY.md)

## Compare colour in its actual surroundings

The poster uses warm paper as the main surface, dark pine green for type and
the drawing field, and ochre for the cut panel. The pointer, dot and label
share a selective accent. Both trial accents are warm and visually distinct
from green. Their lightness against the drawing field is what separates
them at phone width.

| Callout colour | Contrast against pine green `#182e29` | What the 360 px render shows |
| --- | ---: | --- |
| Terracotta `#a85137` | 2.67:1 | The label recedes and the thin leader line is easy to miss. |
| Light amber `#f4bc72` | 8.40:1 | The leader and label remain visible together, including in greyscale. |

The light amber stays inside the dark drawing field. Against the ochre panel
`#cc9c65`, the same amber gives only 1.44:1. If the label moved onto the
panel, its colour or backing would need a fresh decision. This is an example
of testing a colour in context, in the spirit of Josef Albers's exercises.
[The Josef and Anni Albers Foundation on teaching colour](https://www.albersfoundation.org/alberses/teaching/interaction-of-color)

The ratios use the sRGB relative luminance of the solid accent and backing.
The 4.5:1 WCAG reference for normal text helps evaluate this small label.
The leader geometry and wording carry the cue when hue is removed. A ratio
and a greyscale preview each answer a limited question. Inspect the actual
thin strokes and text at intended size, and use the real backing under each
part of the type if it sits across a photograph or gradient.
[W3C text contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) ·
[W3C use of colour](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html)

**Decision.** Use light amber in this fictional diagram. The headline still
has the largest type and the natural reading order carries the reader from
headline to measurement to next action. The stronger label helps locate
the corner. The study leaves open how well a reader interprets it on first
glance, especially with the thin line on a dim screen.

## Reproduce the exercise

```powershell
node scripts/poster-studio/concept-study.mjs <new-local-output-directory> --colour-study
```

The two outputs include editable SVGs, scene files and 1080 × 1080 PNGs.
The review board uses 360 px exports and a greyscale conversion from
sRGB to linear luminance and back to sRGB. The scene diff verified that
only the three accent values changed. The raster diff confined the change
to the callout area. Human reader testing is pending.
