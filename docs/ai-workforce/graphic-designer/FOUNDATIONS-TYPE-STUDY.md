# Typography under a copy change

PICASSO design exercise, 29 November 2026. The square workshop poster from
the format study gives typography a fixed canvas and a clear task. A
homeowner should understand the cut-to-measure service and know which
information to bring. [Format study](FOUNDATIONS-FORMAT-STUDY.md)

## Compare type treatments

The first pair uses the same headline, service line, diagram and action.
The original uses bold Arial. The alternative uses regular Georgia in the
headline with its own size, tracking and baseline. The supporting text stays
in Arial, with a slightly smaller action so it does not compete with the
serif headline. This compares two treatments and their spacing decisions.
It cannot isolate the effect of typeface.

The Georgia headline gives the poster a quieter editorial tone. The heavier
Arial aligns more closely with the scale and weight of the technical diagram
in this workshop brief. Use tone, the client's approved type and the actual
output to decide between treatments. These local faces belong to the exercise.

## Test a longer headline and action

The second pair carries identical wording. The headline reads “For the corner
that never quite fits.” The action specifies width, depth and inside-corner
dimensions. The service line stays unchanged.

| Approach | Headline at 360 px wide | Action at 360 px wide | Design trade-off |
| --- | ---: | ---: | --- |
| Fit the longer copy on one line | 16.7 px | 9.3 px | The diagram keeps its original area. The headline loses priority and the action becomes a fine line. |
| Reflow the longer copy | 29.7 px | 15 px | The larger type preserves hierarchy. Two lines of action use some of the space previously occupied by the diagram. |

Sizes are calculated from the SVG's font sizes at one-third scale. They
describe nominal type size. Actual glyph shapes, screen scaling and the viewing
conditions determine perceived readability.

**Decision.** Use the reflowed version as the longer-copy study. Break the
action after “width,” where the phrase naturally pauses and the second line
can carry the remaining dimensions. Protect the headline and action first.
Inspect the shortened illustration to see whether it still identifies the
inside corner without requiring the label to carry the entire message.

Kerning adjusts pairs of letters. Tracking changes spacing across a run.
Leading controls the vertical rhythm of successive lines. In this example
the longer copy gained room through line breaks and meaningful reallocation
of space. Body-text line-spacing and line-length rules of thumb need to be
interpreted for the much shorter headline and action lines.
[Kerning](https://practicaltypography.com/kerning.html) · [Line spacing](https://practicaltypography.com/line-spacing.html) · [Line length](https://practicaltypography.com/line-length.html)

## Reproduction

```powershell
node scripts/poster-studio/concept-study.mjs <new-local-output-directory> --type-study
```

The generator produces four 1080 × 1080 PNGs, individually editable SVGs
and scene files. The review board displays each at 360 pixels wide.
All four renders were inspected at that width. The SVGs each contain five
editable text layers. The two long-copy SVGs have identical text, and the
baseline SVG matches the earlier square study byte for byte.
Human creative review and testing with readers are pending.
