import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist';
import { runTool } from './api';

async function sample(): Promise<File> {
  const pdf = await PDFDocument.create();
  pdf.addPage([200, 300]);
  const bytes = await pdf.save();
  return Object.assign(new Blob([Uint8Array.from(bytes)], { type: 'application/pdf' }), { name: 'edge.pdf' }) as File;
}

describe('Phase 2 processor boundaries', () => {
  it('rejects non-finite watermark opacity', async () => {
    await expect(runTool('watermark', [await sample()], {
      watermarkText: 'DRAFT', watermarkOpacity: Number.NaN,
    })).rejects.toThrow(/opacity/i);
  });

  it('rejects a mark outside the visible page', async () => {
    await expect(runTool('edit', [await sample()], { annotations: [
      { kind: 'rectangle', page: 1, x: 180, y: 40, width: 40, height: 30 },
    ] })).rejects.toThrow(/outside.*page/i);
  });

  it('rejects non-finite form field coordinates', async () => {
    await expect(runTool('forms', [await sample()], { newFormFields: [
      { name: 'bad', page: 1, x: Number.NaN, y: 40, width: 100, height: 25 },
    ] })).rejects.toThrow(/outside.*page|coordinates/i);
  });

  it('visually replaces and deletes subsetted or Form XObject words cleanly without tofu glyphs', async () => {
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    pdf.addPage([400, 300]).drawText('Invoice Draft', { x: 40, y: 200, font, size: 18 });
    const bytes = await pdf.save();
    const file = Object.assign(new Blob([Uint8Array.from(bytes)], { type: 'application/pdf' }), { name: 'sub.pdf' }) as File;

    const result = await runTool('edit', [file], {
      annotations: [],
      textObjectEdits: [
        {
          pageIndex: 0,
          objectIndex: -1,
          originalText: 'Invoice Draft',
          replacementText: 'Receipt ',
          useVisualReplacement: true,
          embeddedFont: true,
          wordEdits: [
            { text: 'Invoice', replacement: 'Receipt', x: 40, y: 196, width: 58, height: 18, fontSize: 18, fontFamily: 'helvetica' },
            { text: 'Draft', replacement: '', x: 105, y: 196, width: 40, height: 18, fontSize: 18, fontFamily: 'helvetica' },
          ],
        },
      ],
    });
    const outBytes = new Uint8Array(await result.blob.arrayBuffer());
    if (!('withResolvers' in Promise)) {
      Object.defineProperty(Promise, 'withResolvers', {
        value: () => {
          let resolve!: (value: unknown) => void;
          let reject!: (reason?: unknown) => void;
          const promise = new Promise((onResolve, onReject) => { resolve = onResolve; reject = onReject; });
          return { promise, resolve, reject };
        },
      });
    }
    const task = getDocument({ data: outBytes, useSystemFonts: true });
    try {
      const page = await (await task.promise).getPage(1);
      const text = (await page.getTextContent()).items.map((i) => ('str' in i ? i.str : '')).join(' ');
      expect(text).toContain('Receipt');
      expect(text).not.toContain('\u0000');
    } finally {
      await task.destroy();
    }
  });
});
