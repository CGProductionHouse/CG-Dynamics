# Poster Studio proof engine

This local-only engine renders a versioned JSON scene graph to:

- an editable SVG with live text and independently addressed layers;
- a deterministic PNG review preview;
- a manifest containing source-asset, scene, layer and output SHA-256 hashes; and
- an amendment receipt proving exactly which stable layer IDs changed.

It deliberately does not upload assets, call a paid API or flatten an image and call it editable. The SVG is the portable interim production document. Photoshop/UXP is the preferred PSD finishing path once its local round trip is verified.

The companion headless tools are:

- `caption-guard.mjs` — validates canonical UTF-8/LF copy, encoding integrity and signature exclusion without rewriting or sending.
- `caption-footer-guard.mjs` — validates the mandatory terminal footer against a supplied current exact-client CG Dynamics caption packet, including scope, ambiguous/missing fields and optional trailing hashtags. It does not fetch/authenticate the packet, verify live facts, rewrite copy or send anything.
- `creative-ledger.mjs` — image fingerprints plus source/shoot/person/product/service/branch/concept/headline/mechanism repetition checks for both human and AI work;
- `month-plan.mjs` — validates a proposed monthly strategy board against package, Brand Pack and future-schedule safety gates;
- `month-board.mjs` — renders the complete proposal as a responsive, printable local review board.
- `source-history-audit.py` — compares selected exact photo sources against local Canva poster previews using SIFT features and geometric verification. Requires the existing OpenCV runtime; it creates no face identities. Matches require visual review, and negative results never certify that a source is unused.
- `canva-native-package.mjs` — packages a private structured scene as metadata-clean, self-contained HTML plus a layer/asset-hash manifest for Canva's native import connector. It performs no upload, auth, export, publication or desktop interaction. Exact kit font rendering and real native elements were checked in the Piek pilot; everyday company-ChatGPT authoring/export remains a separate acceptance gate.
- `photo_colour.py` — local Pillow/LittleCMS colour preflight and conversion before finishing. Recognises embedded ICC, EXIF sRGB and DCF R03 Adobe RGB; unknown/conflicting profiles fail instead of being silently tagged sRGB. Writes a new oriented, metadata-clean PNG and source/output-hash receipt. The real Piek restocking JPEG required this correction. Existing Pillow 12.2.0 and the installed Adobe RGB (1998) ICC were exercised on Windows; no profile file, photo or new runtime dependency is distributed.

They are designed for a future normal-company-ChatGPT tool wrapper and do not require routine desktop takeover.

## Commands

For captions, retrieve `get_client_context` with `task_type=caption`, not the idea
packet. Keep that response privately and recheck mutable contacts against approved
primary evidence. A website-only caption may pass transport checks while failing
the client's mandatory phone/website contract. Both checks are needed:

```powershell
node scripts/poster-studio/caption-guard.mjs C:\private\job\caption.txt canonical-sha256 --out C:\private\job\transport-receipt.json
node scripts/poster-studio/caption-footer-guard.mjs C:\private\job\caption.txt C:\private\job\caption-context.json exact-client-id --out C:\private\job\footer-receipt.json
```

Receipts are new files; inputs are never rewritten. A missing/ambiguous/unready
contract is a hold, not permission to guess contacts or borrow a sibling's number.

```powershell
node scripts/poster-studio/poster-studio.mjs render C:\private\job\scene-v1.json --out C:\private\job\output
node scripts/poster-studio/poster-studio.mjs render C:\private\job\scene-v1.json --out C:\private\job\output-hd --scale 2
node scripts/poster-studio/poster-studio.mjs compare C:\private\job\scene-v1.json C:\private\job\scene-v2.json --out C:\private\job\amendment.json
```

Chrome is used headlessly for the local preview. Set `CHROME_PATH` only if Chrome is not installed in its normal Windows location. `--no-preview` emits SVG and the manifest without PNG rendering.

For an independent decorative path/mask asset, add `--transparent-background`.
Chrome otherwise mattes unpainted SVG pixels onto white. That matte can hide the
whole photograph when the graphic is imported as a separate Canva layer; a
successful native import is not a visual check. The flag preserves the PNG alpha
channel and records the requested mode in the manifest. It does not remove an
explicitly painted background. Default poster rendering remains unchanged.

For a portable licensed face, add a scene `fonts` array, for example
`{ "family": "Bebas Neue", "asset": "assets/BebasNeue-Regular.ttf", "licenceAsset": "assets/OFL.txt", "weight": 400, "style": "normal", "expectedSha256": "<verified-lowercase-file-hash>" }`.
The renderer embeds exact local TTF/OTF/WOFF/WOFF2 bytes and the supplied licence
notice in the SVG, retaining both hashes in the manifest. Missing notices,
unsupported container prefixes, duplicate faces and mismatched supplied hashes
fail. This checks transport/provenance, not legal entitlement or a font's complete
validity; inspect the actual licence, family/style and real rendered glyphs first.
No remote font request, OS font installation or new runtime dependency is needed.
Keep private/licensed font files out of Git. For standalone redistribution, retain
any other notices required by the exact licence as well.

`--scale 2` leaves the editable SVG's design coordinates intact and produces a
2x raster using a private headless Chrome profile. Scales1..4 are supported. The
Central Canvas proof measured actual2160x2700 PNGs from a1080x1350 scene. Compare
receipts now flag changes to declared `fonts`, `definitions` or `canvas` separately
from layers; compare saved manifests for actual asset/font byte preservation.
The real CTA amendment changed one live text layer and zero pixels outside its
region, preserving16 other layers, photo/logo/mask and font resources. These are
local SVG/PNG results, not native Canva, PSD or everyday ChatGPT integration proof.

```powershell
node scripts/poster-studio/creative-ledger.mjs fingerprint <image>
node scripts/poster-studio/creative-ledger.mjs check <ledger.json> <candidate.json> --out <receipt.json>
node scripts/poster-studio/month-plan.mjs <month-plan.json> <brand-pack-index.json>
node scripts/poster-studio/month-board.mjs <month-plan.json> <private-output.html>
python scripts/poster-studio/source-history-audit.py --source <original.jpg> --history <private-thumbnail-directory> --out <private-report.json>
node scripts/poster-studio/native-safe-area.mjs <native-state.json> <private-specification.json> --out <private-receipt.json>
node scripts/poster-studio/canva-native-package.mjs <private-native-scene.json> <private-output.html>
```

The history matcher records every preview hash and decode error. Its controlled test places a resized source inside a poster and checks that an unrelated texture is rejected. Small, heavily overlaid, edited, same-shoot or missing historical content still needs visual/history review; do not promote a candidate automatically from this report.

For current master evidence, pass `--manifest <capture.json> --expected-design
<fresh-design-id> --expected-updated-at <fresh-integer-revision>` together. Obtain
the authority and stable page IDs through a fresh authorised read-only Canva
transaction; close it without edits. The manifest requires `designId`,
`designUpdatedAt`, timezone-aware `observedAt`, `captureMode` set to
`read-only-transaction`, its `readOnlyTransactionId`, complete `pageCount`, and
`pages` entries containing `page`, `pageId`, direct-child `file` and `sha256`.
The checker rejects observations older than24 hours, future dates, wrong revisions,
duplicate IDs, missing/extra images, path escapes and changed bytes. This validates
local bindings, not remote cryptographic authenticity. Index-only folders remain
`legacy-unbound` exploratory evidence: an equal count does not prove page identity.
On26November the old73-page Bloem cache disagreed with the actual current master;
stable-ID recapture corrected the mapping. A repeated thumbnail fetch can change
bytes; retain the exact capture hash rather than claiming remote determinism.
Run `python -m unittest discover -s scripts/poster-studio -p test_source_history_manifest.py -v`.

For verified parent-brand use of a subsidiary photograph, add `--brand-pack <trusted-brand-pack-index.json>` to the ledger check. Exact-client `sourceScopeRules` permit only the reviewed parent scope; candidates cannot self-authorise mixing sibling kits. Unknown people/branches remain unresolved, and headline matching uses the actual headline. The real pilot exercises source hashes, pHash and EXIF capture/sequence against 12 candidates and a known human-history source; it retains repetition warnings rather than auto-approving the month.

The matcher now caps OpenCV worker threads at two unless already lower. The uncapped real multi-source pass consumed roughly 9 GB; bounded follow-ups preserved matching settings and completed with much lower observed memory. This is not a 6,000-photo throughput benchmark. Run one feature audit at a time on the MSI and keep receipts for rejected matches and resource limits.

## Native Canva scene contract

For an isolated amendment to existing native Canva art, retain complete `read_design`
before/after records and an explicit private plan, then run:

```powershell
node scripts/poster-studio/native-amendment-guard.mjs <before.json> <after.json> <plan.json> --out <new-receipt.json>
node --test tests/nativeAmendmentGuard.test.mjs
```

The plan is `schemaVersion:1`, exact `designId`, `baselineSha256` from exported
`nativeDocumentHash(before)`, and nonempty `changes`. Each change declares stable
`pageId`, full `locatorId`, an element-relative JSON Pointer `path` such as
`/textRegions/0/characters`, and exact scalar `before`/`after` values. Plans cannot
replace whole layers/formatting blocks or change element identity/type. Declare
necessary reflow height/position separately. Complete documents and unique stable
IDs are required; partial page reads fail. Object key order and transport page
metadata are ignored, while actual page/element order, notes, native fonts/media
and hidden imageBox crop remain protected. The baseline hash is a local binding,
not remote authentication or page-edit authority.
Capture both reads without page or element filters. Page-count checks can detect
missing pages; the helper cannot discover fields/elements omitted from both
caller-supplied snapshots or authenticate the remote capture.

The comparator builds the exact expected document and reports every missing or
unexpected change. Exit1 on a mismatch; `automaticCommitAllowed` is always false.
Use the existing lane/ownership check before editing and inspect actual previews
before save, then genuine HD after export. A native pass does not certify pixels,
creative quality, brand/source approval or delivery. All file output is exclusive
creation.29November live unsaved one-word test passed across4pages/35elements;
cancelling and rereading reproduced the original saved native hash exactly.

`native-safe-area.mjs` checks important native frames against a specified inset.
Its private specification supplies exact `pageIds`, a visually reviewed inventory
of `logoElementIds`, and `insetPx`. All nonempty native text on those pages is
included. Full-bleed backgrounds and unrelated history stay outside this check.
It fails closed on stale IDs/invalid frames and refuses to overwrite its inputs.
This measures frame geometry, not glyphs, image alpha, overlap or creative quality;
fresh previews/export review remain necessary. The Piek feedback pass reproduced
34 failed frames and cleared45 text plus23 logo frames at64px on1080×1350.

Use `schemaVersion: 1`, `status: "internal-draft"`, `title`, `canvas`, verified `brandScopes` and individually composed `pages`. Each page has a stable `id`, exact `brandScope`, `label`, accurate internal `notes`, verified `background` and ordered `layers`. Supported layers are `text`, `image`, `rect` and declared `nativeAsset`; unknown types fail instead of flattening silently. Each layer needs stable `id`, `x`, `y`, `width` and `height`.

Text declares an exact scope `fontFamily`, `fontSize`, `colour`, explicit `lines` or `text`, and retained `lineHeight`. Image paths must resolve inside the private job directory; source hashes are recorded and an optional `expectedSha256` detects source changes. Prepare sRGB derivatives without private EXIF/XMP/IPTC/text metadata before packaging. The output embeds exact supplied image bytes and therefore stays private and outside Git.

Native asset layers declare the verified Canva `assetId` and either `replace-frame` or `delete-and-insert` binding mode. The imported placeholder is deliberately marked `UNBOUND NATIVE ASSET`; use `verifyNativeBindings(manifest, state)` after actual binding. It requires exact page/asset identity, unique placement and dimensions within observed half-pixel native quantisation, with no remaining placeholder. This proves binding only, not font family metadata, PSD editability, final export or creative approval.

For uncropped logos, cutouts and graphic overlays, also declare `sourceDimensions: { width, height }` from the actual native asset metadata. The packager rejects a disproportionate frame, allowing native half-pixel rounding. This catches the real Engen footer failure: 1728×155 source in a 1080×116 frame cropped the logo at the right edge; 1080×96.875 preserves the whole source. Source dimensions from rounded thumbnails are insufficient. Review actual HD exports as well: valid frame records cannot detect incorrect alpha, unwanted source-edge cuts or a foreground layer covering live text. The Piek graphic round exercised nine new native compositions, 27 live text records and 68 independent photo/mask/logo/graphic records; the tested caption amendment preserved every non-target record. Gradients, texture and curved fields in that proof are independent raster layers, not falsely advertised as editable vector paths or PSD effects.

The actual shared CLI generated the 1,462,279-byte Sasol night candidate, imported with three live text records and separate photo/logo assets, then transferred into the official file with all non-target records unchanged. See the Piek production evidence. Browser/connector export and sender permissions are not bypassed by this local packager.

## Original foundation exercises

```powershell
node scripts/poster-studio/foundations-lab.mjs <new-private-study-directory>
```

This creates four original1600×1000 teaching boards, editable JSON/SVG/PNG outputs,
an overview and a study record using the existing renderer. No client assets,
Canva template extraction, paid generation, embedded font file or new dependency.
The output folder must not exist; prior studies are preserved. The small contrast
calculation describes declared solid sRGB pairs and checks the1:1/21:1 reference
cases; it does not certify a photo background or whole-design accessibility.
The low-contrast example is intentionally bad. The studies demonstrate principles,
not client-ready posters, attention/conversion outcomes or a new production editor.
Read the official foundations playbook and actual critique record before reuse.

## Privacy and provenance

Before another delivery attempt, run the read-only guard on the private current
manifest and retained prior manifests:

```powershell
node scripts/poster-studio/delivery-guard.mjs <manifest.json> --history <earlier-manifest.json> --out <new-receipt.json>
node --test tests/posterDeliveryGuard.test.mjs tests/captionGuard.test.mjs
```

The manifest names exact `clientId`, `scopeKey`, `designId`, `recipient`, `feedbackReceipt`
and `entries`. Each
entry binds `poster`, stable `pageId`, job-relative `png`/`caption`, artwork
`sha256`, canonical `captionSha256` and actual `dimensions: [width,height]`.
Each new still-poster approval attachment also needs `creativeReceipt`, the
job-relative receipt written by `design-preflight.mjs`. The guard stops if the
receipt is missing, held, expired, on an old checklist version, or bound to
another client, brand scope, stage, PNG or exact caption bytes. The caption's
transport hash normalises line endings. Its preflight hash covers the raw bytes.
Keep the generated receipt next to the review JSON. The attachment guard reopens
the saved approved and rejected comparison files, binds them to the current
export, and requires a different approved benchmark for each new artwork in the
batch and in supplied exact-scope history. Retain the audit receipt as comparison
history. Use a stable archive locator such as a Canva design and page ID.

Give each new still-poster entry a job-relative `productionProof` JSON file.
Use a stable, scoped `jobId` in the manifest entry (client, campaign, month and item).
Keep it through revisions. DP01 alone can refer to many different jobs.
For new attachments the production proof also needs these fields, even on service ads.
Keep all actual evidence in the private job.

```json
{
  "photoOnly": true,
  "photos": [{
    "file": "original.jpg", "sha256": "<64 lowercase hex characters>",
    "origin": "original", "generated": false, "locator": "<asset ID>",
    "rights": "<actual release or licence record>", "depicts": "<what is visible>",
    "reuse": {
      "live": {"result": "clear", "evidence": "<live comparison record>"},
      "queued": {"result": "clear", "evidence": "<schedule comparison record>"},
      "approvals": {"result": "clear", "evidence": "<review comparison record>"}
    }
  }],
  "phoneReview": {
    "typeClear": true, "contrastEvidence": "<specific letter and background check>",
    "integration": "<what the type and image do together>",
    "differenceFromSeries": "<how this varies the adjacent composition>"
  }
}
```

Replace all example values. Include every depicted photographic source, including
each identified product's original. Deduplicate masks from the same original.
For `origin: licensed_stock` also supply `creator`, `licenseEvidence` and
`use: generic`. Retain licence proof independently. A search result is insufficient.
Run against actual recent history. An older receipt lacking photo hashes still
requires visual checks. Successful checks cannot establish honesty or coverage.

For potential white text collisions on an upright sRGB proof use Python 3.11+
and Pillow, e.g. `python scripts/poster-studio/type-surround.py export.png --line 80 160 720 90 --ink ffffff --ratio 3`.
Give tight visible ink x, y, width, height in export pixels. Repeat the line
argument for the same ink. The read-only report highlights contiguous x ranges
of low contrast in strips above and below the ink. It can miss detail inside
letters and flag nearby decorations. Inspect the real artwork either way.
The 3:1 example is a triage setting, never a typography certification.

Include `schemaVersion: 1`, the exact `designId`, `pageId`, `artworkSha256`
and canonical `captionSha256`, `authoring: "canva_native"`, and short
`layerEvidence` and `imageHeadlineRelationship` records from the real editor
and export. Review the full caption and artwork before declaring
`productReview: {kind: "no_product_specific_claims", items: []}`.
Otherwise set its kind to `identified_products` or `product_variant_comparison`.
For each identified product retain its `claim`, `claimedId`, independently
established `verifiedId`, `authorityKind` (`client_confirmation`,
`client_product_reference`, or `readable_source_label`), `authorityLocator`,
the job-relative original `sourceFile` and its `sourceSha256`, and the
job-relative `cropFile` and its `cropSha256`. Variant
comparisons additionally require distinct crops and verified identities sharing
one `productFamilyId`. A Photoshop-finished asset can be placed independently
in Canva. Record native composition provenance honestly. The guard verifies
the recorded bindings, original bytes and crop bytes. It cannot authenticate an external
reference or identify the product itself.

`feedbackReceipt` is a job-relative JSON file for the exact `clientId` and
`scopeKey`, with `schemaVersion: 1`, `observedAt` (ISO timestamp), `locator` (the
private evidence recording the approval and owner history inspected),
`latestRelevantAt` (latest relevant feedback timestamp, or `null` after checking
and finding none), and `rejectedArtwork` (array of `{sha256, locator}` for exact
owner-rejected exports from that scope). Carry forward known rejections from
earlier rounds across all review destinations. A rejection holds the matching
artwork even when the caption, page or recipient changes. A review performed
before newer feedback is held even if the preflight was re-run later. Refresh
the feedback evidence immediately before sending. Record private locators and
artwork hashes in the job only. Block visual repeats through the actual export
comparison, which can catch variants that have different hashes.

Retain observed `messageId`/`deliveryStatus` once sent. The guard checks local
hashes, PNG header dimensions, allocated unsigned UTF-8 caption and containment;
it never changes a file or resets a delivery. Existing receipts cannot be overwritten.
Any matching message witness, including Sent/unknown, stops blind replay. Matching
payloads in the same exact client/destination remain recorded across renamed
pages/workbenches. A status without a message ID is held for live investigation.

Exit 1 means a creative receipt or transport hold, or an already-recorded
delivery. Exit 0 means the supplied files, receipt and history passed these local
checks. It is not send authority, fresh chat identity, complete
history, HD source-quality, PNG pixel validation, creative approval, source/reuse
clearance or schedule verification. `automaticSendAllowed` is always false.
After an uncertain UI action, read the exact live chat before retrying. Run on the
four actual Bloem26November exports on28November: transport passed, four recorded,
zero unrecorded, so a repeated full-set attempt was refused. No media was resent.

For allocated forwardable captions, run `node scripts/poster-studio/caption-guard.mjs
<caption.txt> <canonical-utf8-lf-sha256> --out <new-receipt.json>`. It rejects malformed
UTF-8, common punctuation corruption, stale copy, controls and standalone agent
signatures. Windows CRLF compares with canonical LF; other content is not trimmed,
normalised or rewritten. Seven regression tests cover actual transport failures.
This does not verify claims, image correspondence, approval or posting order and
cannot authorise a send. Never recover captions from appended production notes.

For an offline source-preserving alpha mask, use `local-cutout.py` with an explicit
reviewed U2-Net model path. The runner never downloads or hosts anything and pins
the exact model hash; Pillow/NumPy/ONNX Runtime are optional local tooling only.
See the designer skill's `references/local-production.md` for actual Windows
measurements, model/licence provenance and the required light/dark/HD inspection.
Source-preserving RGB and a usable subject mask are separate checks.

Scene files and client assets stay outside Git. Image layers embed the exact source bytes as data URLs so the SVG remains portable across Affinity, browsers and another workstation; the manifest records each original path, size and digest. The engine never mutates a source asset.

## Supported layer types

`image`, `text`, `rect`, `ellipse`, `path` and nested `group` layers are supported, alongside gradients, clip paths and explicit SVG filters. Layer IDs must remain stable across versions so a change receipt can prove isolated amendments.
