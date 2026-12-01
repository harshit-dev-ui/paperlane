import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { inspect, decrypt } from '@arshad-shah/qpdf-wasm';
import { protectPdf } from './protect';

async function samplePdf(): Promise<File> {
  const pdf = await PDFDocument.create();
  pdf.addPage([300, 200]).drawText('Private document', { x: 25, y: 100 });
  return Object.assign(new Blob([Uint8Array.from(await pdf.save())], { type: 'application/pdf' }), { name: 'private.pdf' }) as File;
}

describe('Protect PDF', () => {
  it('encrypts the PDF and requires the selected password to read it', async () => {
    const result = await protectPdf(await samplePdf(), 'correct horse battery');
    expect(result.filename).toBe('private-protected.pdf');
    const bytes = new Uint8Array(await result.blob.arrayBuffer());
    expect(await inspect(bytes)).toMatchObject({ encrypted: true, needsPassword: true, pageCount: null });
    await expect(inspect(bytes, 'wrong password')).rejects.toMatchObject({ code: 'WRONG_PASSWORD' });
    expect(await inspect(bytes, 'correct horse battery')).toMatchObject({ encrypted: true, needsPassword: false, pageCount: 1 });
    const plain = await decrypt(bytes, 'correct horse battery');
    expect((await PDFDocument.load(plain.bytes)).getPageCount()).toBe(1);
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const task = pdfjs.getDocument({ data: Uint8Array.from(plain.bytes), useSystemFonts: true });
    try {
      const text = await (await (await task.promise).getPage(1)).getTextContent();
      expect(text.items.some((item) => 'str' in item && item.str.includes('Private document'))).toBe(true);
    } finally { await task.destroy(); }
  });

  it('rejects blank passwords', async () => {
    await expect(protectPdf(await samplePdf(), '   ')).rejects.toThrow(/password/i);
  });
});
