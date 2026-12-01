import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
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
});
