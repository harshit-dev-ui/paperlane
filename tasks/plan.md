# Implementation plan: browser-only PDF tools

Source spec: `SPEC.md` (requirements draft, 2026-11-29)

## Overview

Build a local-processing PDF tool website with the iLovePDF-style flow: choose tool, add files, set options, process, download. Deliver core tools first, then validate every advanced catalog item against browser-only and fidelity requirements.

## Architecture decisions

- Static, client-rendered app; no processing endpoint, account, or document storage.
- One tool registry and shared file/preview/download components, with a separate processor for each operation.
- Use PDF.js for rendering and pdf-lib for modification only where their documented capabilities fit. Password protection and Office conversion require browser fixtures.
- UI must never advertise a tool as ready merely because its card exists.

## Dependency order and tasks

Each task below has a matching acceptance and verification entry in `tasks/todo.md`. Implement independent tools in thin, fully verified slices.

### Phase 1: working local PDF workflow

1. App shell, tool registry, responsive navigation, and tool landing pages.
2. Shared local file intake, validation, reset, progress, and download components.
3. PDF render worker, page thumbnails, and preview component.
4. Merge PDF as the first complete choose/upload/process/download flow.
5. Split and Extract pages with a reusable page-range parser.
6. Organize, Remove pages, and Rotate with thumbnail selection and order controls.
7. JPG/PNG to PDF and PDF to JPG/PNG.

Checkpoint: core tools run offline after the site loads, and output page order/count is verified.

### Phase 2: editing and forms

8. Add text, shapes, images, freehand marks, and local drawn signature to PDFs.
8a. Research and implement direct editing of existing PDF page text using a fully local engine. Prove an edited word is changed in the document content, not merely covered by an overlay; publish supported-document limits.
9. Add page numbers, watermark, and crop tools.
10. Fill existing PDF form fields and create basic form fields.
11. Camera scan to PDF on supported devices.

Checkpoint: visual preview and downloaded output agree; added content and form values survive reopening.

Phase 2 verification: the edit canvas supports click-then-type text, positioned shapes and images, drawing, signatures, and moving additions. Drawing and signing disable native preview dragging and require a real stroke. Existing text is selected on the page by word or visible punctuation, then changed in its specific PDF text object. The forms canvas places and moves new fields on a chosen page. Clearing or replacing a file resets drafts and page selection. PDF tests reopen generated documents and check saved text, marks, and form values.

Supported limits: direct text editing needs PDFium-decodable text objects on unrotated pages without offset cropping. Accented text and punctuation are recognized; a PDF font may still reject a replacement glyph. Scanned text and complex PDF text runs need a later engine. Signing adds a visible mark, not a cryptographic signature. Scan to PDF uses a device camera only where the browser exposes file capture. Crop changes visible page boxes and preserves original page content.

### Phase 3: advanced local processing

12. Research and prototype compression; measure size, fidelity, and text preservation on fixtures before enabling it.
13. Protect PDF with a local encryption engine; verify correct and incorrect passwords.
14. Convert locally supplied HTML to PDF and disclose the image-based result.
15. Convert DOCX/PPTX/XLSX to PDF and PDF to DOCX/PPTX/XLSX, with visible fidelity limits.
16. Convert PDF to PDF/A and independently validate conformance.

Checkpoint: each advanced tool has a documented fidelity/security result, an output fixture, and an honest UI limit.

### Phase 4: catalog parity and release

17. Deepen existing tools where their options or interaction are incomplete.
18. Audit all 25 scoped catalog tools against `SPEC.md` and their output fixtures.
19. Run cross-browser, keyboard, mobile, offline, and no-upload checks; fix failures.

## Risks and mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| In-browser memory exhaustion on large PDFs | High | Page-at-a-time rendering, workers, file-size guidance, cancellation, and real-device tests. |
| Office conversion loses layout or editability | High | Fixture gate; never market as faithful until verified. |
| PDF/A output fails conformance | High | Validate independently with veraPDF. |
| Browser-only rule conflicts with remote features | High | Browser-only rule wins; explain unavailable remote-only behavior in the product. |

## Open questions

Direct existing-text editing and Office conversion require feasibility proofs. The first core release is independent of those proofs.
