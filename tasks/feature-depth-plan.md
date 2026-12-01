# Feature depth plan

Research basis: `SPEC.md`, `tasks/todo.md`, the ready-tool UI in `src/App.tsx`, and processors in `src/pdf/api.ts`. PDF.js renders and extracts text; pdf-lib writes page content, page geometry, and forms. All processing must stay in the browser. A tool is ready only when its output reopens and the promised options survive in the output.

| Ready tool | Current user control | Next useful depth and output check |
| --- | --- | --- |
| Merge | File order | Page-level inclusion and ordering; reopen and check page identity. |
| Split | Page ranges | Output naming and per-range review; reopen each ZIP entry. |
| Extract | Page ranges | Selection order and output naming; reopen and check order. |
| Organize | Page order | Multi-page selection, duplication, and reversal; reopen and check order. |
| Remove | Selected pages | Range selection and undo; reopen and verify kept content. |
| Rotate | One angle for every page | Per-page angles and selection; reopen and verify rotations. |
| JPG to PDF | Image order | Page size, fit, margins, orientation; reopen and verify geometry. |
| PDF to JPG | Format and pages | Resolution and JPEG quality; verify exported dimensions. |
| Page numbers | Start and two positions | Font, size, color, margins, page selection, label format; reopen and extract text and coordinates. |
| Watermark | Font, size, color, opacity, angle, position, pages | Visual preview and stronger placement fixtures; compare rendered output. |
| Crop | One margin for all sides | Separate sides and selected pages; verify crop boxes and disclose retained content. |
| Forms | Field text and basic field placement | Field size, required status, and naming; reopen in two readers. |
| Scan to PDF | Camera or image files | Page sizing, orientation, and crop; reopen and inspect geometry. |
| Edit PDF | Mark type and page placement | Typography, stroke, color, layering, undo per mark; reopen and compare rendering. |
| Sign PDF | Drawn mark | Stroke color and width, placement and resizing; reopen and verify visible mark. |
| Compress PDF | Lossless repacking | Advanced image mode only with explicit quality and searchability warnings; compare image-heavy and text-heavy fixtures. |

## Order and gate

1. Page numbers: extend options, keep defaults compatible, verify page selection, numbering, and placement in reopened PDFs.
2. Image conversions and rotation: improve the controls users use most often; verify dimensions, quality, and per-page output.
3. Merge/split/extract/organize/remove: refine selection and output naming together, with round-trip page identity tests.
4. Crop, forms, editor, sign, scan, compression: add controls only with matching output fixtures and clear limits.
5. Revisit watermark preview and run a cross-tool keyboard, mobile, and offline check.

## Plan review before implementation

The original roadmap orders new catalog tools before improving existing controls. User feedback makes depth and trustworthy outputs the current priority. Adding every option at once would obscure whether each one actually affects the saved file, so each change must connect UI input to processor validation and a reopened output assertion. Page numbers is first because its current controls are demonstrably narrow and pdf-lib already supports the needed text geometry without a new dependency or backend. Do not mark the later rows complete until their output gates pass.

## Retrospective after step 1

Page numbering now exposes start value, prefix, suffix, three fonts, size, color, six positions, edge margin, and ordered page selection. The processor rejects invalid pages, duplicate selections, and labels that cannot fit. Focused tests reopen output through PDF.js and check text and placement. This validates the first step's UI-to-output path. It does not validate visual consistency across all viewers or complete the remaining rows. Before proceeding to image conversion, add a representative browser visual check when desktop control is available, and keep the same output-based acceptance standard.

## UI correction and step 2

The first pass added controls faster than the narrow settings column could display them. Shared select styling was missing and adjacent labels had no vertical separation. Settings are now grouped into labeled sections with full-width controls and consistent spacing. Every later feature change must include a layout check at desktop and mobile widths before it is considered finished. PDF-to-image now adds output width and JPEG quality controls, validated by the canvas dimensions and encoding quality used for export. A visual browser check remains necessary because the headless Chromium capture did not complete in this environment.

## Image-to-PDF output review

JPG-to-PDF and Scan-to-PDF now offer original, A4, or US Letter pages; automatic, portrait, or landscape orientation; margins; and contain or fill placement. Fill placement uses a PDF clipping path to keep images within the selected margins. Output tests reopen the PDF, inspect page dimensions, and check the clipping operator. This improves user control but does not complete the remaining tool rows.

## Rotation selection

Rotate PDF now accepts page ranges. The selected pages receive the chosen angle while other pages retain their original rotation; the generated PDF is reopened to verify that distinction. The settings use the same grouped layout as other expanded tools.
