# Third-party agent skills

The skill folders in `.agents/skills/` and `.claude/skills/` are unchanged copies
from [Addy Osmani's agent-skills repository](https://github.com/addyosmani/agent-skills),
retrieved on 2026-11-29. They are duplicated so Codex and Claude Code can each
discover the same project-level skills.

Installed upstream skills:

- `planning-and-task-breakdown`
- `incremental-implementation`
- `test-driven-development`
- `debugging-and-error-recovery`
- `code-review-and-quality`
- `code-simplification`
- `source-driven-development`

These skills are distributed under the following license:

MIT License

Copyright (c) 2025 Addy Osmani

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Browser PDF engine and fonts

- `@embedpdf/pdfium` is used for the limited local existing-text editor and is distributed under MIT. Its package includes PDFium WebAssembly; see the package distribution for bundled third-party notices.
- `@fontsource/barlow` and `@fontsource/source-sans-3` are self-hosted under SIL Open Font License 1.1. Their license files are included in their package distributions.
- `@arshad-shah/qpdf-wasm` provides local PDF password encryption and is MIT licensed. Its qpdf engine is distributed in the package.
- `@wasmedia/wghostscript` provides browser-only PDF/A conversion. Its JavaScript and the static `public/ghostscript` WASM assets are **AGPL-3.0-or-later**. Deploying this combined application requires meeting the AGPL source-availability terms or obtaining a commercial Ghostscript license. Upstream source: https://gitlab.com/wasmedia/wghostscript.
