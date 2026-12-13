# Designer redesign and real `.ai` shop file

Status: draft, waiting for approval. Nothing is built yet.

## Why

- The studio feels cluttered. The owner would not use it. Screens taken on 2026-12-05 show why:
  - 1280px: the top bar holds 8 controls, three side panels plus a bottom dock surround the canvas, "Live 3D Split" squeezes the 2D canvas into a small tile, and the Properties panel takes a whole column while nothing is selected.
  - 390px: the left sidebar fills the screen and the canvas is not visible at all.
- The shop file is an SVG. Reezal's shop sends the file straight to the print machine, and someone may need to fix it in Illustrator first. So it must be a real `.ai`, not an SVG.
- Reference files (`docs/references illustrator file/`): both are Illustrator PDF-compatible files (PDF 1.6, layers as optional content groups). Sublimation sheets: panels laid flat in 1:1 scale, art runs past the cut line (bleed), text is outlined, vector gradients kept. Layers in the big file: ARTWORK, CLIPPING MASK, GUIDES, TAG, SIZING GUIDES. The small file has a black "template" outline, a red "final output" line, a size label on top and a note in the corner.

## Goals

1. A calmer studio that works at 390px and 1280px, and keeps the existing look.
2. A tailor-only **Download .ai** that opens in Illustrator with editable vectors, outlined text, and layers that match the reference files.
3. Checked output: every `.ai` is verified by tests, not by eye.

## Non-goals and anti-goals

- No new design features (no new tools, effects, templates).
- No schema change. The `.ai` is built when the tailor asks for it, from files already stored. Nothing new is saved.
- Do not touch uploaded AI/PDF/EPS/SVG files; they remain the authoritative shop file and are served as before.
- Failure condition: a file that looks right here but opens with missing fonts, wrong size or flattened artwork in Illustrator.

## Approaches considered

| | How | Verdict |
|---|---|---|
| A. In the browser | svg2pdf.js + jsPDF + pdf-lib + opentype.js, with font files shipped to the browser | Heavy for phones, and text layout would be written twice. Rejected. |
| **B. On the server** (chosen) | Split the stored layout SVG into layers, `rsvg-convert` each layer to PDF, Ghostscript turns text into outlines, FPDI + FPDF merge the layers into one PDF with named layers, serve as `.ai` | Reuses tools already in the image. Testable in Pest. Needs the 8 designer fonts on the server. |
| C. Write the PDF by hand | Own PDF writer | Most code, most risk. Rejected. |

## The file

- One page, 1 mm = 1 mm (the designer already works in millimetres). The page is the bounding box of the panels plus a margin.
- Layers, top to bottom: **INFO** (size, order number, note), **FINAL OUTPUT** (red, the print edge), **TEMPLATE** (black, garment outline), **ARTWORK** (the print, full bleed).
- Text converted to outlines. Gradients and shapes stay vector. Customer pictures stay embedded images at full resolution.
- File name: `<order number>-print.ai`.
- Colour is RGB, as the studio is. TODO(reezal): confirm whether the RIP wants CMYK; layer names and colours above copy the reference files and need Reezal's OK.

## Where it lives

- A new tailor-only route `GET /tailor/orders/{order}/print.ai` (policy: tailor only, customers get 403/404 as elsewhere). Added to the AccessMatrix test.
- Built on the server from `design_layout_svg_path` / `design_print_path`. An order with an uploaded vector file offers that file instead.
- Dependencies: `setasign/fpdi` and `fpdf/fpdf` (about 1 MB, server only) and the font files in `resources/fonts` (about 3–5 MB, server only, nothing added to the browser bundle).

## Checks ("no mistakes")

- Pest test builds a `.ai` from a fixture design and asserts: `%PDF-` header, page size equals the layout in mm, layer names present, `pdffonts` lists none, no raster fallback of vector art, and a rendered image matches a render of the source SVG within a small tolerance.
- Spike first: one real saved design through the whole chain, with the sample file handed to the owner to open in Illustrator. Illustrator is the only real judge of layers, so its result decides whether layers need more work. Plain PDF layers are expected to import, but this is unproven until opened there.

## The studio redesign

- **Canvas first.** Default view is 2D full width. 3D is a toggle, no longer a permanent split.
- **Top bar:** Back, name, undo/redo, 2D/3D, Save, Send to shop. Inspector, Showcase, Export formats and shortcuts move into a "More" menu.
- **Left rail:** Text, Image, Shape (all nine shapes in one popover), Stickers, Colour. Templates are folded into Stickers.
- **Properties:** appears only when something is selected, showing only that element's controls. Layers sit in the same panel. On a phone it is a bottom sheet.
- **Pieces** (front, back, sleeves) are one segmented control above the canvas. The bottom dock is removed.
- Keeps the dark designer theme and `ds-` class names. Works with reduced motion. 3D stays lazy.
- Code stays in the same components; unused ones (dock, extra toolbars) are deleted, not hidden.

## Left to the builder

Exact icons and spacing, which of the nine shapes appear first, how the sheet animates.

## Open items

- TODO(reezal): layer names, colours, CMYK or RGB, size label wording, the note text.
- Spike result in Illustrator decides whether layers need extra work.
