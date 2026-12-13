# Designer redesign and real `.ai` shop file: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A tailor can download a real Illustrator-compatible `.ai` for an order, and the customer studio is a calm, canvas-first screen that works at 390px.

**Architecture:** The `.ai` is built on the server on request from the stored layout SVG (no schema change): split into layers, `rsvg-convert` to PDF per layer, Ghostscript outlines text, FPDI + FPDF merge the layers into one PDF with named layers. The studio keeps its components and state hook; the layout and which controls show change.

**Tech Stack:** Laravel 13, Pest, `setasign/fpdi` + `fpdf/fpdf`, `rsvg-convert`, Ghostscript, poppler (all in the image already except the two PHP packages), React 19, Konva, Tailwind 4, Playwright for checks.

**Spec:** `docs/superpowers/specs/2026-12-05-designer-redesign-and-ai-export-design.md`

## Global Constraints

- No schema change. Nothing new is stored; the `.ai` is built per request.
- Layers top to bottom: `INFO`, `FINAL OUTPUT`, `TEMPLATE`, `ARTWORK` (plus `GUIDES` for the safe inset, hidden by default). Mapping from the stored SVG groups: `*-print` is ARTWORK, `*-outline` is TEMPLATE, `*-bleed` is FINAL OUTPUT, `*-safe` is GUIDES, panel label text is INFO. Names and colours: `TODO(reezal)`.
- 1 mm in the design = 1 mm on the page. Text is outlined: `pdffonts` must list nothing. Colour stays RGB, `TODO(reezal)` for CMYK.
- File name `<order number>-print.ai`. Tailor-only; wrong role is 403, per `tests/Feature/AccessMatrixTest.php`.
- Never write invented shop facts. INFO shows real order data only (number, product, sizes).
- Keep the dark designer theme and `ds-` class names. Respect `prefers-reduced-motion`. 3D stays lazy.
- Unused designer components are deleted, not hidden.
- After each slice: `docker compose exec -T app php artisan test`, `npm run types:check`, Playwright at 390px and 1280px, screenshots under `docs/redesign/designer/<slice>/`, console and Laravel log clean, update `SYSTEM_CONTEXT.md` (sections 9 and the file-storage section). No commits unless asked.

## Review Focus

- A layout SVG with no text, no art or only a raster `<image>`: the `.ai` still builds and has all layers.
- An order with no stored layout (or an uploaded vector instead): the route answers 404, never a 500.
- A design that uses a font with bold or italic: outlined glyphs, not a fallback font.
- Large images: embedded at full resolution, not downsampled.
- A tool failure or timeout (rsvg or Ghostscript): clean error toast, no partial file served, temp files removed.

---

### Task 1: Fonts, packages and `AiExport` (the spike)

**Files:**
- Create: `app/Support/AiExport.php`, `app/Support/LayeredPdf.php`, `resources/fonts/*.ttf` (8 families), `resources/fonts/fonts.conf`
- Modify: `composer.json` (adds `setasign/fpdi`, `fpdf/fpdf`)
- Test: `tests/Feature/AiExportTest.php`, `tests/Fixtures/layout.svg`

**Interfaces:**
- Produces: `AiExport::layers(string $svg): array<string, string>` (keys `ARTWORK`, `TEMPLATE`, `FINAL OUTPUT`, `GUIDES`, `INFO`, each a full SVG); `AiExport::build(string $svg, array $info): string` returns PDF bytes, `$info` is `list<string>` of INFO lines; throws `RuntimeException` with a safe message on tool failure.

- [ ] **Step 1: Add packages.** `docker compose exec app composer require setasign/fpdi fpdf/fpdf`. Record installed sizes for the report.
- [ ] **Step 2: Add fonts.** Download the OFL TTFs for Inter, Poppins, Montserrat, Oswald, Playfair Display, Bebas Neue, Roboto, Open Sans (regular, bold, italic, bold italic, or the variable file) from `github.com/google/fonts` under `ofl/<family>`. Write `fonts.conf` pointing at that directory, passed to `rsvg-convert` through the `FONTCONFIG_FILE` environment variable. Record total size.
- [ ] **Step 3: Write the failing test** `tests/Feature/AiExportTest.php` against a fixture `layout.svg` made by running the real exporter once (two panels, one text element in "Bebas Neue" bold, one gradient rect, one embedded PNG). Tests: `it builds one page sized to the layout in millimetres` (pdfinfo page size within 0.5 pt of mm x 72/25.4); `it has the five layers by name` (the PDF's optional content group names include `INFO`, `FINAL OUTPUT`, `TEMPLATE`, `ARTWORK`, `GUIDES`); `it lists no fonts` (`pdffonts` output has no rows); `it keeps the picture at full resolution` (`pdfimages -list` width/height equal the embedded PNG's); `it matches the source drawing` (render both with `pdftocairo`/`rsvg-convert` at 50 dpi and compare with `spatie/pixelmatch-php`, under 1% differing); `it builds with no text and no art`.
- [ ] **Step 4: Run it, see it fail.** `docker compose exec -T app php artisan test tests/Feature/AiExportTest.php`.
- [ ] **Step 5: Implement `AiExport`.** `layers()` loads with `DOMDocument`, removes the groups whose id suffix belongs to another layer (INFO keeps only the `<text>` labels; the others drop those labels). `build()` writes each layer to a temp dir, runs `rsvg-convert -f pdf` then `gs -o … -sDEVICE=pdfwrite -dNoOutputFonts -dCompatibilityLevel=1.6 -dDownsampleColorImages=false -dAutoFilterColorImages=false -dColorImageFilter=/FlateEncode`, with `Symfony\Component\Process` (array arguments, 60 s timeout, same as `VectorRasterizer`), then merges with `LayeredPdf` (FPDI subclass with the standard FPDF optional-content-group add-on: `addLayer(string $name, bool $visible)`, `openLayer(int $id)`, `closeLayer()`, catalog `/OCProperties`). Temp files removed in `finally`. Page size is taken from the first layer.
- [ ] **Step 6: Run the tests until they pass; fix the code, not the tolerances.** Also run `composer types:check` and `composer lint:check`.
- [ ] **Step 7: Hand over the spike.** Build a sample from a real saved design in the dev database, copy it to `docs/redesign/designer/spike/sample.ai`, and tell the owner to open it in Illustrator and report: opens or not, layer panel names, text editable or outlined, size on the artboard. This does not block Tasks 2 to 7.

### Task 2: Tailor route and download

**Files:**
- Modify: `routes/web.php` (tailor group), `app/Http/Controllers/FileController.php`, `resources/js/components/orders/DesignPreview.tsx`
- Test: `tests/Feature/AiDownloadTest.php`, `tests/Feature/AccessMatrixTest.php`

**Interfaces:**
- Consumes: `AiExport::build`.
- Produces: `GET orders/{order}/print.ai`, route name `orders.ai`, `FileController::ai(Request $request, Order $order)` returning an `attachment` response named `<number>-print.ai` with `Content-Type: application/octet-stream` and `X-Content-Type-Options: nosniff`. `throttle:20,1`.

- [ ] **Step 1: Write failing tests.** `tailor gets an .ai download named TE-…-print.ai`, `customer gets 403`, `guest is redirected`, `order without a stored layout is 404`, `a tool failure answers with an error toast redirect, not a 500` (bind a failing `AiExport`), and add `orders/{order}/print.ai` to the matrix.
- [ ] **Step 2: Run, see them fail.**
- [ ] **Step 3: Implement.** Read the layout from `design_layout_svg_path` or else `design_print_path` through `StoredFile::disk()`; refuse legacy paths as `send()` does. INFO lines: order number, product name, sizes as `S×2, M×5`. In `DesignPreview.tsx` add a ".ai file" link first in the production group, shown only when the viewer is a tailor and there is a layout; use the Wayfinder `orders.ai` helper.
- [ ] **Step 4: Run tests and the full suite.** Expected: all pass.
- [ ] **Step 5: Check in the browser** as the tailor on an order with a design (1280px), download works, file opens with `pdfinfo`.

### Task 3: Studio shell, canvas first

**Files:**
- Modify: `resources/js/pages/DesignerPage.tsx`, `resources/js/components/designer/Topbar.tsx`, `resources/js/hooks/use-designer.ts` (default `viewMode` becomes `'2d'`)
- Delete: `MultiSidePreviewDock.tsx`

**Interfaces:**
- Produces: `Topbar` props reduced to name, undo/redo, 2D/3D toggle, Save, More menu (Inspector, Showcase, Export JPEG/PNG/SVG, Shortcuts). Split view removed. A `PieceTabs` segmented control (front, back, sleeves, collar when present) above the canvas replaces the dock and the old tab row.

- [ ] **Step 1: Screenshot the current studio** at both sizes into `docs/redesign/designer/before/`.
- [ ] **Step 2: Implement.** Remove the `'split'` branch from `DesignerPage`; 2D fills the width, 3D shows on toggle and stays lazy. Move Inspector, Showcase and the shortcuts button into the More menu. Remove the dock and its state. The preflight check runs on Save and shows the same modal only when it finds problems.
- [ ] **Step 3: `npm run types:check` and `npm run lint:check`.** Expected: clean.
- [ ] **Step 4: Screenshots at 390px and 1280px, light and dark pages around it; console clean.** Expected: canvas visible and at least 70% of the width at 390px.

### Task 4: Left rail

**Files:**
- Modify: `resources/js/components/designer/LeftSidebar.tsx`, `AssetLibrary.tsx`
- Create: `resources/js/components/designer/ShapePopover.tsx`

**Interfaces:**
- Produces: a rail of five tools: Text, Image, Shape (opens `ShapePopover` with the nine shapes and the line), Stickers (the library; the four templates move into the top of it), Colour (shirt colour swatches). The rail is a vertical strip on desktop and a bottom bar at 390px.

- [ ] **Step 1: Implement** with the existing `useDesigner` actions (`addText`, `addImage`, `addShape`, sticker add, shirt colour); no new state.
- [ ] **Step 2: Remove the unused collapsed-sidebar code and styles from `designer.css`.**
- [ ] **Step 3: Types and lint; screenshots at both sizes; try each tool by hand and with Playwright (add text, add shape, change colour).** Expected: element appears on the canvas and in layers.

### Task 5: Properties on demand

**Files:**
- Modify: `resources/js/components/designer/RightSidebar.tsx`, `AlignmentToolbar.tsx`, `CanvasToolbar.tsx`, `TextEffectsPanel.tsx`, `resources/css/designer.css`

**Interfaces:**
- Produces: the properties panel renders only when `selectedElement` exists, with only the controls for its type (text: text, font, size, style, colour, spacing, effects; shape: fill, corners, stroke; image: size, rotation, opacity; line: colour, style, ends). Layers sit in the same panel. At 390px it is a bottom sheet that can be dragged shut. Alignment actions sit at the top of this panel; the floating alignment bar is deleted.

- [ ] **Step 1: Implement** by hiding sections per element type and moving layers into the panel; keep every control that exists today.
- [ ] **Step 2: Remove the empty "No Element Selected" column; the canvas takes the width.**
- [ ] **Step 3: Types and lint; Playwright: select each element type and confirm its controls; screenshots both sizes.** Expected: nothing selected means no panel.

### Task 6: Polish and cleanup

- [ ] **Step 1: Run the full flow as customer** (open from the order form, design, save, return to the order) at 390px and 1280px, light and dark; fix what breaks.
- [ ] **Step 2: Delete dead code and CSS left from Tasks 3 to 5**; `npm run lint:check`, `npm run format:check`, `npm run types:check`.
- [ ] **Step 3: Full suite**: `docker compose exec -T app php artisan test`, `composer lint:check`, `composer types:check`, `npm test`.
- [ ] **Step 4: Update `SYSTEM_CONTEXT.md`** section 9 (designer files, shell, tools), the file-storage section (the `.ai` route and fonts), the **Last updated** lines, and the route table.
- [ ] **Step 5: Report** what changed, what was deleted, new `TODO(reezal)` items, and the Illustrator spike result. Stop for OK.
