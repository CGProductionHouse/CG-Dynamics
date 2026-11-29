# PICASSO efficiency and tool verification — 29 November 2026

Owner request: improve skill, creative execution and turnaround before the next
brief. Same #948/draft#956 lane; no new application, subscription or hosting.
This dated evidence supersedes conflicting tool/version assumptions in older
research, not owner-approved brand or composition decisions.

## Research reconciled with actual access

| Route | Current evidence | Production decision |
| --- | --- | --- |
| Canva native amendments |37 Canva tools exposed in this chat; `read_design` and `edit_design` actually tested below | Default for a change to existing editable art. Read once, target full locators, batch compatible operations per page and inspect individual results. |
| Data-driven Autofill | Official availability is Pro and above, rather than Enterprise-only. Actual `get_design_dataset` on our four-page workbench returned `{}` | Useful for prepared data changes, not a shortcut to 12 identical layouts. No fillable fields here; no autofill or destructive overwrite attempted. |
| Direct export | Official MCP lists `export-design`; REST supports selected pages and explicit raster dimensions. **Zero export tools exposed in this chat** | Still an integration gap. Existing browser-only real export remains the proven fallback; never download a preview and call it HD. No custom OAuth/token extraction or new export service. |
| Magic Layers / image-to-design | Official documentation and exposed `image_to_design`; not exercised today | Optional exploration for authorised decorative concepts. Conversion is not proof of exact source photographs, correct logos/fonts, faithful masks or genuine original layers. Keep source-faithful native assembly as default. |
| ChatGPT image assets | Official Images2.5 release documents improved editing/texture/latency; available generation tool does not identify its underlying model version | Use included ChatGPT generation only when an authorised original decorative asset is needed. No paid API, client-photo reconstruction or whole-poster generation as composition engine. No generation/credits consumed in this test. |
| Photoshop layered finishing | Installed Photoshop2026 **27.11.1.21** and Photoshop2027 **28.0.0.20**, registry read today | Installation is not working authentication or proven `.psjs` execution. Keep the existing PSD beta unverified; do not switch production to an untested bridge. |
| Existing photo/editor fallback | Installed Lightroom Classic **16.0.1**, Affinity **3.3.1.4940**, registry read today | Keep existing conservative local photo finishing and source recipes. No additional editor/model installed. |

Sources: [Canva Autofill guide](https://www.canva.dev/docs/apps/rest-apis/autofill-guide/),
[MCP tools and limits](https://www.canva.dev/docs/apps/mcp/tools/),
[export API](https://www.canva.dev/docs/apps/rest-apis/reference/exports/create-design-export-job/),
[Design Editing API](https://www.canva.dev/docs/apps/design-editing/),
[Magic Layers announcement](https://www.canva.com/newsroom/news/magic-layers-ai-assistants/),
[OpenAI Images2.5 release](https://openai.com/index/introducing-chatgpt-images-2-5/).
These verify advertised interfaces, not access, creative quality or throughput in CG.

Canva's current [MCP usage policy](https://www.canva.dev/docs/apps/mcp/usage-policy/)
restricts exported/cached MCP Brand Kit data and template decomposition outside
Canva, and some generation operations use credits. Keep Canva Kit use in the
Canva workflow; independently supplied client-owned OneDrive originals/approved
guidelines remain the authority for portable brand information. This is a
workflow-source distinction, not permission to replicate Canva templates or
train/evaluate an external model on Canva data. No new Kit extraction, template
conversion, permission expansion, generation or credit purchase was performed.

## Implemented and live-tested

Added `scripts/poster-studio/native-amendment-guard.mjs`. A caller-reviewed plan
binds the exact complete native-document hash, design ID, stable page/element
locator and each scalar field's before/after value. The guard compares the entire
expected document, retaining notes, page/element order, fonts, source asset IDs,
hidden imageBox crop and all undeclared fields. Partial tool success is a failure
until every expected field matches. A selected-page snapshot cannot certify the
rest of a document. New receipts cannot overwrite inputs/history. It does not
call Canva, authorise edits/commits, judge pixels or replace the existing preflight.

**Actual proof:** opened existing DAHb7sgsbpk, four pages/35 elements, without a
new design. In an unsaved transaction changed only DP02's live SHAPE to FORM.
The connector edit plus full native read took **8.186 seconds**. Guard receipt:
exactly one changed field, `/pages/1/elements/6/textRegions/0/characters`; every
other exposed field matches. Retrieved and inspected the actual480x600 draft
preview, then cancelled. A fresh complete saved read reproduces the baseline
native-document hash exactly; original SHAPE and all captions remain. Closed
both transactions without commit. This is not an HD export, final creative
amendment, full-poster timing or normal-company-ChatGPT E2E claim.

Private evidence: `Pictures/CG-Graphic-Designer-private/capability-lab-20261129/`
contains before/unsaved/restored native snapshots, exact plan, preservation and
restoration receipts, and inspected preview. No photos, signed URLs, kit data,
licensed fonts or raw private native snapshots committed to Git.

Fresh TypeScript/Vite7.3.6 local build passes with the existing Browserslist age
and large-chunk warnings; no package update or cloud build was performed.

**Regression coverage:**12 new native-amendment tests plus18 existing caption/
delivery tests pass. Tests reproduce hidden crop drift, changed font/caption/
accepted sibling, ordering/deletion, stale baselines, partial edits, incomplete
reads and output overwrite. Technical preservation is not creative approval.

## Faster craft workflow for the next brief

1. Resolve exact client/scope, month/package, current facts, relevant approved
   references and feedback once. Record source dates/limits; retrieve only selected
   originals. A stale or unresolved source decision is handled before polishing.
2. Plan the adjacent batch: distinct proposition, visual focal point, source,
   headline hierarchy, alignment/logo anchor and purposeful depth mechanism per
   item. Use a real visual comparison; different labels do not clear repetition.
3. Review the source/crop and a native concept preview early. Correct a poor photo,
   awkward expression or weak concept before adding texture. Use layers to make
   the message stronger, not to satisfy a numerical layer target.
4. Edit selected photos once with reproducible settings; retain registered base/
   foreground lighting and exact logo media. Keep type live. Test the actual
   silhouette/contact shadow/contrast at final export size before scaling a batch.
5. For feedback, pin the saved baseline and exact field changes; apply compatible
   changes in one transaction per page, read every operation result, inspect the
   actual render and run the native amendment guard. Repair only failed operations,
   not an entire already-applied batch. Explicitly add any required reflow field
   to the reviewed plan; never silently allow all fields on a target layer.
6. Export only changed approved review candidates, check real HD and phone/grid
   views, then existing margin/brand/reuse/caption/delivery checks. Send serially
   with unsigned captions and a separate real-mention note where authorised.

This retains unique art direction and the user's Canva workflow. It reduces
re-reading, accidental collateral changes and retry loops; it does not promise a
flawless poster or invent a minutes-per-month benchmark.

Next integration acceptance remains an actually exposed official export operation
using the existing authorised account, followed by a normal company-ChatGPT full
invocation. Do not replace this with another hosted app or report Codex tooling as
that acceptance. R0 additional cost; no deployment, production data/SQL, publication,
new dependency, new design, WhatsApp send or Nolan production change.
