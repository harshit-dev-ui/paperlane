import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { readFile } from 'node:fs/promises';
import { inspectPdf, parsePageRanges, runTool } from './api';

async function makePdf(name: string, widths: number[]): Promise<File> {
  const pdf = await PDFDocument.create();
  for (const width of widths) pdf.addPage([width, 200]);
  const bytes = await pdf.save();
  return Object.assign(new Blob([Uint8Array.from(bytes)], { type: 'application/pdf' }), { name }) as File;
}

async function widthsOf(blob: Blob): Promise<number[]> {
  const pdf = await PDFDocument.load(await blob.arrayBuffer());
  return pdf.getPages().map((page) => page.getWidth());
}

describe('PDF page processing', () => {
  it('losslessly repacks an uncompressed PDF and keeps its pages and extractable text', async () => {
    const source = await PDFDocument.create();
    const font = await source.embedFont(StandardFonts.Helvetica);
    for (let index = 0; index < 25; index++) {
      source.addPage().drawText(`Searchable page ${index + 1}`, { font });
    }
    const bytes = await source.save({ useObjectStreams: false });
    const file = Object.assign(new Blob([Uint8Array.from(bytes)], { type: 'application/pdf' }), { name: 'large.pdf' }) as File;
    const result = await runTool('compress', [file]);
    expect(result.blob.size).toBeLessThan(file.size);
    expect(result.filename).toBe('large-compressed.pdf');
    const reopened = await PDFDocument.load(await result.blob.arrayBuffer());
    expect(reopened.getPageCount()).toBe(25);
    const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const document = await getDocument({ data: new Uint8Array(await result.blob.arrayBuffer()), useSystemFonts: true }).promise;
    try {
      const text = await (await document.getPage(25)).getTextContent();
      expect(text.items.some((item) => 'str' in item && item.str === 'Searchable page 25')).toBe(true);
    } finally { await document.destroy(); }
  });

  it('does not offer a larger PDF as a compressed result', async () => {
    await expect(runTool('compress', [await makePdf('small.pdf', [100])])).rejects.toThrow(/cannot be made smaller/);
  });

  it('counts pages and merges files in selected file order', async () => {
    const a = await makePdf('a.pdf', [101, 102]);
    const b = await makePdf('b.pdf', [201]);
    expect((await inspectPdf(a)).pageCount).toBe(2);
    const output = await runTool('merge', [b, a], {});
    expect(output.mimeType).toBe('application/pdf');
    expect(await widthsOf(output.blob)).toEqual([201, 101, 102]);
  });

  it('parses page ranges and rejects reversed or out-of-bounds ranges', () => {
    expect(parsePageRanges('1, 3-4', 5)).toEqual([[1], [3, 4]]);
    expect(() => parsePageRanges('4-2', 5)).toThrow(/range/i);
    expect(() => parsePageRanges('6', 5)).toThrow(/page/i);
    expect(() => parsePageRanges('1-9999999999', 5)).toThrow(/page/i);
  });

  it('extracts selected pages into one PDF in requested order', async () => {
    const source = await makePdf('source.pdf', [101, 102, 103, 104]);
    const output = await runTool('extract', [source], { pageRanges: '4,1-2' });
    expect(await widthsOf(output.blob)).toEqual([104, 101, 102]);
  });

  it('splits ranges into separate PDFs inside a ZIP', async () => {
    const source = await makePdf('source.pdf', [101, 102, 103]);
    const output = await runTool('split', [source], { pageRanges: '1-2,3' });
    expect(output.mimeType).toBe('application/zip');
    const zip = await JSZip.loadAsync(await output.blob.arrayBuffer());
    const names = Object.keys(zip.files).sort();
    expect(names).toEqual(['source-part-1.pdf', 'source-part-2.pdf']);
    expect(await widthsOf(new Blob([Uint8Array.from(await zip.files[names[0]].async('uint8array'))]))).toEqual([101, 102]);
    expect(await widthsOf(new Blob([Uint8Array.from(await zip.files[names[1]].async('uint8array'))]))).toEqual([103]);
  });

  it('reorders and removes pages without changing the source', async () => {
    const source = await makePdf('source.pdf', [101, 102, 103]);
    const organized = await runTool('organize', [source], { pageOrder: [3, 1, 2] });
    expect(await widthsOf(organized.blob)).toEqual([103, 101, 102]);
    const removed = await runTool('remove', [source], { removePages: [2] });
    expect(await widthsOf(removed.blob)).toEqual([101, 103]);
    expect(await widthsOf(source)).toEqual([101, 102, 103]);
  });

  it('rejects a result with zero pages', async () => {
    const source = await makePdf('source.pdf', [101]);
    await expect(runTool('remove', [source], { removePages: [1] })).rejects.toThrow(/all pages/i);
  });

  it('rejects a valid but empty PDF instead of producing empty results', async () => {
    const zeroPagePdf = '%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [] /Count 0 >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF';
    const empty = Object.assign(new Blob([zeroPagePdf], { type: 'application/pdf' }), { name: 'empty.pdf' }) as File;
    await expect(inspectPdf(empty)).rejects.toThrow(/no pages/i);
    await expect(runTool('split', [empty])).rejects.toThrow(/no pages/i);
    await expect(runTool('rotate', [empty])).rejects.toThrow(/no pages/i);
  });

  it('rotates pages by the requested angle', async () => {
    const source = await makePdf('source.pdf', [101, 102]);
    const result = await runTool('rotate', [source], { rotation: 270 });
    const pdf = await PDFDocument.load(await result.blob.arrayBuffer());
    expect(pdf.getPages().map((page) => page.getRotation().angle)).toEqual([270, 270]);
  });

  it('rotates selected pages and keeps the remaining page unchanged', async () => {
    const source = await makePdf('source.pdf', [101, 102, 103]);
    const result = await runTool('rotate', [source], { rotation: 180, rotationPages: '2-3' });
    const pdf = await PDFDocument.load(await result.blob.arrayBuffer());
    expect(pdf.getPages().map((page) => page.getRotation().angle)).toEqual([0, 180, 180]);
    await expect(runTool('rotate', [source], { rotationPages: '1,1' })).rejects.toThrow(/only once/);
  });

  it('converts local PNG files into PDF pages', async () => {
    const png = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/6gAAAABJRU5ErkJggg==', 'base64'));
    const image = Object.assign(new Blob([png], { type: 'image/png' }), { name: 'pixel.png' }) as File;
    const result = await runTool('image-to-pdf', [image, image]);
    expect(result.mimeType).toBe('application/pdf');
    expect((await PDFDocument.load(await result.blob.arrayBuffer())).getPageCount()).toBe(2);
  });

  it('converts real JPG and PNG fixtures into ordered PDF pages', async () => {
    const jpgBytes = await readFile(new URL('../../fixtures/sample-photo.jpg', import.meta.url));
    const pngBytes = await readFile(new URL('../../fixtures/sample-scan.png', import.meta.url));
    const photo = Object.assign(new Blob([jpgBytes], { type: 'image/jpeg' }), { name: 'sample-photo.jpg' }) as File;
    const scan = Object.assign(new Blob([pngBytes], { type: 'image/png' }), { name: 'sample-scan.png' }) as File;
    const result = await runTool('image-to-pdf', [photo, scan]);
    const output = await PDFDocument.load(await result.blob.arrayBuffer());
    expect(output.getPageCount()).toBe(2);
    expect(output.getPages().map((page) => page.getWidth())).toEqual([4, 1]);
  });

  it('lays images onto chosen paper size and orientation', async () => {
    const jpgBytes = await readFile(new URL('../../fixtures/sample-photo.jpg', import.meta.url));
    const photo = Object.assign(new Blob([jpgBytes], { type: 'image/jpeg' }), { name: 'sample-photo.jpg' }) as File;
    const result = await runTool('image-to-pdf', [photo], { imagePageSize: 'a4', imageOrientation: 'landscape', imageFit: 'contain', imageMargin: 36 });
    const reopened = await PDFDocument.load(await result.blob.arrayBuffer());
    expect(reopened.getPageCount()).toBe(1);
    expect(reopened.getPage(0).getSize()).toEqual({ width: 841.89, height: 595.28 });
    const covered = await runTool('image-to-pdf', [photo], { imagePageSize: 'a4', imageOrientation: 'landscape', imageFit: 'cover', imageMargin: 36 });
    const { getDocument, OPS } = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const task = getDocument({ data: new Uint8Array(await covered.blob.arrayBuffer()) });
    try {
      const operators = await (await (await task.promise).getPage(1)).getOperatorList();
      expect(operators.fnArray).toContain(OPS.clip);
    } finally { await task.destroy(); }
    await expect(runTool('image-to-pdf', [photo], { imagePageSize: 'letter', imageMargin: 144 })).resolves.toBeDefined();
    await expect(runTool('image-to-pdf', [photo], { imagePageSize: 'original', imageMargin: -1 })).rejects.toThrow(/margin/);
  });
});
