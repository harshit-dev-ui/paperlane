# Browser-only PDF tools: task checklist

For each task, use the project's actual focused test command and build command once the frontend stack exists. A task is complete only after its output file is inspected or reopened, not just after the UI renders.

- [ ] **1. App shell and tool registry** — Acceptance: tool categories and all 30 named entries render, search/filter works, unavailable tools are clearly marked, keyboard navigation works. Verify: component test plus desktop/mobile manual check. Depends on: none. Likely files: `src/app/*`, `src/tools/registry.ts`, `src/styles/*`. Size: M.
- [ ] **2. Local file workflow** — Acceptance: drag/drop and picker validate type/size, reset clears data, processing never uploads file bytes, result downloads. Verify: unit tests for validation; network inspection and offline check. Depends on: 1. Likely files: `src/components/FileInput*`, `src/lib/files*`, `src/lib/download*`. Size: M.
- [ ] **3. PDF preview** — Acceptance: page count and thumbnails match fixtures; loading and malformed-file errors are actionable; rendering does not freeze the UI. Verify: browser fixture with multi-page and malformed PDFs. Depends on: 2. Likely files: `src/components/PdfPreview*`, `src/lib/pdf-render*`. Size: M.
- [ ] **4. Merge PDF** — Acceptance: two or more inputs produce one PDF in selected order; output reopens with the expected pages. Verify: processor unit test and browser download test. Depends on: 2–3. Likely files: `src/tools/merge/*`, `src/lib/pdf-write*`. Size: M.
- [ ] **5. Split and Extract** — Acceptance: ranges reject invalid indices; selected pages download in order; multi-output downloads have clear names. Verify: range parser tests and reopened output fixtures. Depends on: 3–4. Likely files: `src/tools/split/*`, `src/tools/extract/*`, `src/lib/page-range*`. Size: M.
- [ ] **6. Organize, Remove, Rotate** — Acceptance: thumbnail order, deletion, and rotation match downloaded PDF; zero-page output is blocked. Verify: processor tests and visual browser check. Depends on: 3–4. Likely files: `src/tools/organize/*`, `src/tools/rotate/*`. Size: M.
- [ ] **7. Image conversions** — Acceptance: selected JPG/PNG images become ordered PDF pages; PDF pages export to selected image format and resolution. Verify: output dimensions/page count fixture. Depends on: 3–4. Likely files: `src/tools/image-to-pdf/*`, `src/tools/pdf-to-image/*`. Size: M.

Checkpoint: run the full suite and build; process a private fixture with network disabled after load and confirm no file data leaves the browser.

- [ ] **8. Visual editor** — Acceptance: added text, image, shape, mark, and drawn signature appear in preview and output at matching positions. Verify: coordinate tests and reopened PDF visual check. Depends on: 3–4. Likely files: `src/tools/edit/*`. Size: M per element type.
- [ ] **8a. Existing text editor** — Acceptance: a supported PDF's existing word can be replaced in place and the old word is absent from extractable content; unsupported PDFs get a clear reason. Verify: extract text and compare rendered output before/after across fixtures. Depends on: 3–4. Likely files: `src/tools/edit-existing-text/*`. Size: M for the initial supported subset.
- [ ] **9. Page numbers, watermark, crop** — Acceptance: options apply to specified pages and output reflects preview. Verify: page geometry and visual fixtures. Depends on: 3–4. Likely files: `src/tools/page-numbers/*`, `src/tools/watermark/*`, `src/tools/crop/*`. Size: M per tool.
- [ ] **10. PDF forms** — Acceptance: existing fields can be filled; basic fields can be added and reopened. Verify: form field tests with two viewers. Depends on: 8. Likely files: `src/tools/forms/*`. Size: M.
- [ ] **11. Scan to PDF** — Acceptance: camera capture works with permission and a local image upload fallback exists. Verify: mobile device and desktop fallback. Depends on: 7. Likely files: `src/tools/scan/*`. Size: M.

Checkpoint: full suite, build, and visual output review across desktop and mobile.

- [ ] **12. Compression** — Acceptance: report size change and any loss of searchability; never claim savings when output grew. Verify: image-heavy and text-heavy fixtures. Depends on: 4. Likely files: `src/tools/compress/*`. Size: M.
- [ ] **13. OCR** — Acceptance: scanned fixture gains searchable text with documented language/accuracy limits. Verify: extracted text and resource-use fixtures. Depends on: 3. Likely files: `src/tools/ocr/*`. Size: M.
- [ ] **14. Repair, protect, unlock, redact** — Acceptance: each tool passes separate corruption/crypto/content-removal fixtures; no visual-only redaction is accepted. Verify: independent PDF reader and extraction checks. Depends on: 4. Likely files: one `src/tools/<tool>/*` module per tool. Size: M per tool.
- [ ] **15. Compare PDF** — Acceptance: page count changes and visual/text differences are reported without false equality. Verify: identical, reordered, and altered-page fixtures. Depends on: 3. Likely files: `src/tools/compare/*`. Size: M.
- [ ] **16. HTML to PDF** — Acceptance: local HTML input becomes a PDF with disclosed rendering limits. Verify: structured fixtures. Depends on: 3–4. Likely files: `src/tools/html-to-pdf/*`. Size: M.
- [ ] **17. Office and PDF/A converters** — Acceptance: Word/PowerPoint/Excel import/export and PDF/A output are enabled only after formatting, editability, and conformance fixtures pass. Verify: independent validators and representative documents. Depends on: 3–4. Likely files: one `src/tools/<converter>/*` module per converter. Size: M per converter.

Checkpoint: test all advanced processors on supported devices; record limits and failures.

- [ ] **18. Reusable workflows** — Acceptance: users can chain supported tools, review step order and options, run locally, and download the final output; unsupported combinations are blocked clearly. Verify: two-step workflow fixture and offline network inspection. Depends on: completed processors. Likely files: `src/workflows/*`. Size: M.
- [ ] **19. Catalog audit** — Acceptance: all 30 tools and workflows have a tested working flow or an explicit browser-only constraint message; no dummy downloads. Verify: catalog matrix review against `SPEC.md`. Depends on: 1–18. Likely files: `src/tools/registry.ts`, `docs/feature-status.md`. Size: M.
- [ ] **20. Final quality gate** — Acceptance: keyboard/mobile/browser/offline checks pass, no file contents appear in network requests, generated files reopen, and known limits are visible. Verify: full suite, build, browser checks, and independent PDF-reader check. Depends on: 19. Likely files: tests and targeted fixes. Size: M.
