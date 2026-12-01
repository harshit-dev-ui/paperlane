# Browser-only PDF tools: product requirements

Status: requirements agreed in principle, 2026-11-29. The target is the iLovePDF tool-picker flow and its full PDF tool catalog, with Sejda-style editing of existing PDF text. Processing must happen in the visitor's browser. Releases will be phased.

## Product goal

Build a responsive PDF website. A visitor chooses an operation, selects or drops local files, adjusts that operation's options, processes the files locally, previews the result where useful, and downloads the output. This should feel like a single collection of focused tools rather than one overloaded editor.

## Non-negotiable constraints

- No uploaded document, image, extracted text, password, or signature is sent to an application server or third-party API. There is no backend in the current product scope. This rule takes priority over exact parity with remote-only features.
- Bundle processing libraries, workers, fonts, and OCR/model files with the site or serve them as static assets. Once loaded, operations must work without network access.
- Files remain in browser memory for the active session unless the visitor explicitly downloads them. Provide a clear reset action. Do not silently store documents in localStorage or IndexedDB.
- Be honest about fidelity and security. A visible black box is not redaction; a drawn signature is not a cryptographic signature; an image-only PDF is not a searchable PDF; and a converted Office file must not be described as layout-faithful without validation.
- Use distinct branding and visual design. The cited sites are functional references, not assets to copy.

## Main user flow

1. Land on a searchable, categorized tool grid.
2. Choose one tool, for example Merge PDF.
3. Add one or more files; show name, size, page count, errors, and draggable order where relevant.
4. Set options and see a preview for visual operations.
5. Run the operation with progress, cancellation when possible, and a useful failure message.
6. Download a PDF, image, Office file, text file, or ZIP as appropriate; start another operation without re-uploading if the user chooses.

## Tool catalog target

The selected tool catalog has 30 tools. Each must have its own route/card and a defined input, options, output, and verification fixture before it is claimed as implemented.

| Category | Tools | Browser-only assessment |
| --- | --- | --- |
| Organize | Merge PDF; Split PDF; Remove pages; Extract pages; Organize PDF; Scan to PDF | Core PDF page operations are straightforward. Scanning uses the device camera when available. |
| Optimize | Compress PDF; Repair PDF; OCR PDF | Require careful quality checks, recovery limits, and locally bundled OCR/WASM resources. |
| Convert to PDF | JPG to PDF; Word to PDF; PowerPoint to PDF; Excel to PDF; HTML to PDF | Images and user-supplied HTML are practical. Office rendering needs a separate fidelity proof. A remote HTML URL cannot be fetched reliably across site origins. |
| Convert from PDF | PDF to JPG; PDF to Word; PDF to PowerPoint; PDF to Excel; PDF to PDF/A | Images are practical. Editable Office output and PDF/A compliance need dedicated conversion and validation engines. |
| Edit | Rotate PDF; Add page numbers; Add watermark; Crop PDF; Edit PDF; PDF Forms | Page tools and added content are practical. Editing existing page text in place, as Sejda offers, is a required advanced capability with its own feasibility and fidelity gate. |
| Security | Unlock PDF; Protect PDF; Sign PDF; Redact PDF; Compare PDF | Need local crypto/PDF engine and security tests. Local drawn signatures are possible; asking another person to sign requires a delivery service and is outside strict local processing. True redaction must remove underlying content. |
| Automation | Reusable workflows that chain supported tools | Store only user-created operation settings locally, with explicit consent; process each document in memory. A chain cannot include an unavailable tool. |

## Processing design

- Static frontend application with a tool registry for titles, accepted file types, options, output type, and processing module.
- PDF.js for rendering and text extraction, with its worker bundled locally; pdf-lib for page manipulation, added content, and form operations. Larger jobs use Web Workers so the interface remains responsive.
- Each processor accepts local `File`/`ArrayBuffer` data and returns a downloadable `Blob` plus metadata. No processor may call a remote API with file contents.
- Reuse a common file intake, page range parser, thumbnail/preview, progress, error, and download layer. Keep each tool's options and processor separate.
- Add further local engines only after a fixture proves a real browser-only result. PDF.js renders but is not an editor; pdf-lib explicitly does not edit arbitrary existing page text or encrypted PDFs. For existing-text editing, prototype a permissively licensed PDFium WebAssembly engine and validate edits across embedded fonts, subset fonts, rotated text, and multi-language fixtures before enabling the tool.

## Release gates

1. **Core workflow:** tool grid, local file handling, Merge, Split, Organize, Remove, Extract, Rotate, JPG to PDF, and PDF to JPG. These must produce correct downloadable files.
2. **Document editing:** added text/images/shapes, freehand markups, local signatures, page numbers, watermark, crop, fillable forms, and direct editing of existing PDF text. Direct editing must have tested document support and clear limits; an opaque overlay does not count as changing existing text.
3. **Advanced local tools:** compression, OCR, repair, protection/unlocking, actual redaction, compare, and converters that pass feasibility fixtures.
4. **Parity review:** every catalog item and reusable workflow must be either verified working with documented limits or explicitly identified as blocked by the browser-only constraint. Never expose a tool card as working before its processor passes.

## Quality and acceptance

- A sample multi-page PDF survives a merge/split/organize round trip with expected page count and order.
- All processing stays local: test with network disabled after initial load and inspect requests while using private fixture files.
- Test malformed, password-protected, zero-page, image-only, large, and multi-language input where relevant; failures must not produce a misleading success download.
- Generated PDFs reopen in at least two independent viewers. For text-preserving tools, extracted text remains selectable and in expected order.
- Keyboard users can choose files, configure options, process, and download. Mobile layouts keep all primary actions reachable.
- Compression reports before/after size and whether text/searchability or image quality changed. Redaction tests must confirm removed content cannot be extracted from the output.

## Settled product decisions

- Browser-only processing takes priority over features that would require a service. Such features must show an honest explanation, never a fake local result.
- Direct editing of existing PDF page text is required, following Sejda's behavior rather than limiting the editor to added text.
- Ship working releases in phases, starting with the core tool flow.

## Open implementation question

- Which browsers and minimum devices should advanced OCR support? Use current desktop Chrome/Edge/Firefox and mobile Safari/Chrome as the provisional test targets.

## Research sources

- iLovePDF current catalog: https://www.ilovepdf.com/
- iLovePDF edit flow: https://www.ilovepdf.com/edit-pdf
- Sejda current catalog and editor: https://www.sejda.com/ and https://www.sejda.com/pdf-editor
- PDF.js rendering architecture: https://mozilla.github.io/pdf.js/getting_started/
- pdf-lib capabilities and limitations: https://github.com/Hopding/pdf-lib#limitations
- Tesseract.js browser OCR scope: https://github.com/naptha/tesseract.js#project-scope
- PDFium text-editing API: https://pdfium.googlesource.com/pdfium/+/refs/heads/main/public/fpdf_edit.h
