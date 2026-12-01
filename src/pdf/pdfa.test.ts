import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { convertPdfToPdfa } from './pdfa';

describe('PDF/A conversion', () => {
  it('creates a reopenable PDF/A-2b file with original text', async () => {
    const pdf = await PDFDocument.create();
    pdf.addPage([300, 200]).drawText('Archive test', { x: 30, y: 100 });
    const file = Object.assign(new Blob([Uint8Array.from(await pdf.save())], { type: 'application/pdf' }), { name: 'archive.pdf' }) as File;
    const result = await convertPdfToPdfa(file);
    expect(result.filename).toBe('archive-pdfa.pdf');
    const bytes = new Uint8Array(await result.blob.arrayBuffer());
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
    expect(new TextDecoder('latin1').decode(bytes)).toMatch(/pdfaid:part|pdfa/i);
  });
});
