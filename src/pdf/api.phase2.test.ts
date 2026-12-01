import { describe, expect, it, vi } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { readFileSync } from 'node:fs';
import { inspectEditableWords, inspectFormFields, runTool } from './api';

async function samplePdf(): Promise<File> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < 2; i++) {
    const page = pdf.addPage([400, 600]);
    page.drawText(`Original ${i + 1}`, { x: 45, y: 500, font });
  }
  const bytes = await pdf.save();
  return Object.assign(new Blob([Uint8Array.from(bytes)], { type: 'application/pdf' }), { name: 'sample.pdf' }) as File;
}

async function pageText(bytes: ArrayBuffer, pageNumber: number): Promise<string> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes.slice(0)), useSystemFonts: true });
  try {
    const page = await (await task.promise).getPage(pageNumber);
    return (await page.getTextContent()).items.map((item) => 'str' in item ? item.str : '').join(' ');
  } finally {
    await task.destroy();
  }
}

describe('Phase 2 local PDF tools', () => {
  it('adds numbered text to every page and keeps original text', async () => {
    const result = await runTool('page-numbers', [await samplePdf()], { pageNumberPosition: 'bottom-right', pageNumberStart: 5 });
    const bytes = await result.blob.arrayBuffer();
    expect(await pageText(bytes, 1)).toContain('Original 1');
    expect(await pageText(bytes, 1)).toContain('5');
    expect(await pageText(bytes, 2)).toContain('6');
  });

  it('numbers selected pages in user order with chosen label and placement', async () => {
    const result = await runTool('page-numbers', [await samplePdf()], { pageNumberStart: 8, pageNumberPages: '2,1', pageNumberPrefix: 'Page ', pageNumberSuffix: ' / 2', pageNumberFont: 'times', pageNumberSize: 18, pageNumberColor: '#cc0000', pageNumberMargin: 30, pageNumberPosition: 'top-right' });
    const bytes = await result.blob.arrayBuffer();
    expect(await pageText(bytes, 2)).toContain('Page 8 / 2');
    expect(await pageText(bytes, 1)).toContain('Page 9 / 2');
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const task = pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
    try {
      const page = await (await task.promise).getPage(2);
      const item = (await page.getTextContent()).items.find((entry) => 'str' in entry && entry.str === 'Page 8 / 2');
      expect(item && 'transform' in item ? item.transform[4] : 0).toBeGreaterThan(250);
      expect(item && 'transform' in item ? item.transform[5] : 0).toBeGreaterThan(500);
    } finally { await task.destroy(); }
  });

  it('rejects invalid page numbering settings', async () => {
    const file = await samplePdf();
    await expect(runTool('page-numbers', [file], { pageNumberPages: '3' })).rejects.toThrow(/outside this document/);
    await expect(runTool('page-numbers', [file], { pageNumberPages: '1,1' })).rejects.toThrow(/only once/);
    await expect(runTool('page-numbers', [file], { pageNumberMargin: 200 })).rejects.toThrow(/does not fit/);
  });

  it('adds a watermark as selectable PDF text', async () => {
    const result = await runTool('watermark', [await samplePdf()], { watermarkText: 'DRAFT', watermarkOpacity: 0.3 });
    expect(await pageText(await result.blob.arrayBuffer(), 1)).toContain('DRAFT');
  });

  it('applies watermark settings only to selected pages and preserves original text', async () => {
    const result = await runTool('watermark', [await samplePdf()], { watermarkText: 'PRIVATE', watermarkFont: 'courier', watermarkSize: 24, watermarkRotation: 45, watermarkPosition: 'top-right', watermarkColor: '#cc0000', watermarkOpacity: 0.6, watermarkPages: '2' });
    const bytes = await result.blob.arrayBuffer();
    expect(await pageText(bytes, 1)).toBe('Original 1');
    expect(await pageText(bytes, 2)).toContain('PRIVATE');
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const task = pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
    try {
      const page = await (await task.promise).getPage(2);
      const item = (await page.getTextContent()).items.find((entry) => 'str' in entry && entry.str === 'PRIVATE');
      expect(item && 'transform' in item ? item.transform[1] : 0).toBeGreaterThan(0);
      expect(item && 'transform' in item ? item.transform[4] : 0).toBeGreaterThan(200);
      expect(item && 'transform' in item ? item.transform[5] : 0).toBeGreaterThan(400);
    } finally { await task.destroy(); }
  });

  it('rejects watermark settings that cannot fit or select valid pages', async () => {
    const file = await samplePdf();
    await expect(runTool('watermark', [file], { watermarkText: 'DRAFT', watermarkPages: '3' })).rejects.toThrow(/outside this document/);
    await expect(runTool('watermark', [file], { watermarkText: 'DRAFT', watermarkPages: '1,1' })).rejects.toThrow(/only once/);
    await expect(runTool('watermark', [file], { watermarkText: 'A'.repeat(120), watermarkSize: 120 })).rejects.toThrow(/does not fit/);
  });

  it('crops visible page boxes without deleting original content', async () => {
    const result = await runTool('crop', [await samplePdf()], { cropMargin: 20 });
    const pdf = await PDFDocument.load(await result.blob.arrayBuffer());
    expect(pdf.getPages().map((page) => page.getCropBox())).toEqual([
      { x: 20, y: 20, width: 360, height: 560 },
      { x: 20, y: 20, width: 360, height: 560 },
    ]);
  });

  it('uses separate crop margins only on selected pages', async () => {
    const result = await runTool('crop', [await samplePdf()], {
      cropMargins: { left: 10, right: 20, top: 30, bottom: 40 }, cropPages: '2',
    });
    const pdf = await PDFDocument.load(await result.blob.arrayBuffer());
    expect(pdf.getPages().map((page) => page.getCropBox())).toEqual([
      { x: 0, y: 0, width: 400, height: 600 },
      { x: 10, y: 40, width: 370, height: 530 },
    ]);
    expect(await pageText(await result.blob.arrayBuffer(), 1)).toContain('Original 1');
    expect(await pageText(await result.blob.arrayBuffer(), 2)).toContain('Original 2');
  });

  it('rejects invalid crop sides and page selections', async () => {
    const file = await samplePdf();
    await expect(runTool('crop', [file], { cropMargins: { left: 200, right: 200, top: 0, bottom: 0 } })).rejects.toThrow(/too large/i);
    await expect(runTool('crop', [file], { cropMargins: { left: Number.NaN, right: 0, top: 0, bottom: 0 } })).rejects.toThrow(/finite/i);
    await expect(runTool('crop', [file], { cropMargins: { left: -1, right: 0, top: 0, bottom: 0 } })).rejects.toThrow(/zero or greater/i);
    await expect(runTool('crop', [file], { cropPages: '1,1' })).rejects.toThrow(/only once/i);
    await expect(runTool('crop', [file], { cropPages: '3' })).rejects.toThrow(/outside this document/i);
  });

  it('fills existing text form fields and preserves values on reopen', async () => {
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([400, 600]);
    const field = pdf.getForm().createTextField('fullName');
    field.addToPage(page, { x: 40, y: 500, width: 200, height: 30 });
    const bytes = await pdf.save();
    const file = Object.assign(new Blob([Uint8Array.from(bytes)], { type: 'application/pdf' }), { name: 'form.pdf' }) as File;
    expect(await inspectFormFields(file)).toEqual([{ name: 'fullName', value: '', type: 'text' }]);
    const result = await runTool('forms', [file], { formValues: { fullName: 'Ada Lovelace' } });
    const reopened = await PDFDocument.load(await result.blob.arrayBuffer());
    expect(reopened.getForm().getTextField('fullName').getText()).toBe('Ada Lovelace');
  });

  it('creates a basic text field that remains fillable after reopening', async () => {
    const result = await runTool('forms', [await samplePdf()], {
      newFormFields: [{ name: 'note', page: 2, x: 50, y: 350, width: 180, height: 28 }],
      formValues: { note: 'Review this' },
    });
    const reopened = await PDFDocument.load(await result.blob.arrayBuffer());
    expect(reopened.getForm().getTextField('note').getText()).toBe('Review this');
    expect(reopened.getForm().getFields().map((field) => field.getName())).toContain('note');
  });

  it('rejects a form field placed outside the page', async () => {
    await expect(runTool('forms', [await samplePdf()], {
      newFormFields: [{ name: 'outside', page: 1, x: 350, y: 300, width: 180, height: 28 }],
    })).rejects.toThrow(/outside.*page/i);
  });

  it('turns a local image into a scanned PDF page', async () => {
    const png = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/6gAAAABJRU5ErkJggg==', 'base64'));
    const image = Object.assign(new Blob([png], { type: 'image/png' }), { name: 'scan.png' }) as File;
    const result = await runTool('scan-to-pdf', [image], {});
    expect((await PDFDocument.load(await result.blob.arrayBuffer())).getPageCount()).toBe(1);
  });

  it('adds text, a shape, an image, ink, and a drawn signature to a PDF', async () => {
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/6gAAAABJRU5ErkJggg==';
    const result = await runTool('edit', [await samplePdf()], { annotations: [
      { kind: 'text', page: 1, x: 60, y: 450, text: 'Added note', size: 16 },
      { kind: 'rectangle', page: 1, x: 50, y: 350, width: 100, height: 50 },
      { kind: 'image', page: 1, x: 50, y: 250, width: 40, height: 40, dataUrl: png },
      { kind: 'ink', page: 1, points: [{ x: 40, y: 180 }, { x: 80, y: 170 }], thickness: 2 },
      { kind: 'signature', page: 1, points: [{ x: 40, y: 130 }, { x: 80, y: 120 }], thickness: 2 },
    ] });
    expect(await pageText(await result.blob.arrayBuffer(), 1)).toContain('Added note');
    expect((await PDFDocument.load(await result.blob.arrayBuffer())).getPageCount()).toBe(2);
  });

  it('rejects marks outside the document and empty edits', async () => {
    const file = await samplePdf();
    await expect(runTool('edit', [file], { annotations: [] })).rejects.toThrow(/at least one/i);
    await expect(runTool('edit', [file], { annotations: [{ kind: 'text', page: 3, x: 0, y: 0, text: 'Wrong' }] })).rejects.toThrow(/outside/i);
  });

  it('saves a drawn signature without claiming cryptographic signing', async () => {
    const file = await samplePdf();
    const signature = { kind: 'signature' as const, page: 1, points: [{ x: 50, y: 200 }, { x: 100, y: 210 }] };
    const result = await runTool('sign', [file], { annotations: [signature] });
    expect(result.filename).toBe('sample-signed.pdf');
    expect((await PDFDocument.load(await result.blob.arrayBuffer())).getPageCount()).toBe(2);
    await expect(runTool('sign', [file], { annotations: [{ kind: 'text', page: 1, x: 50, y: 200, text: 'not a signature' }] })).rejects.toThrow(/signature/i);
  });

  it('routes a selected page word through the local PDFium engine', async () => {
    const pdf = await PDFDocument.create();
    pdf.addPage([300, 200]).drawText('OriginalWord', { x: 40, y: 100 });
    const file = Object.assign(new Blob([Uint8Array.from(await pdf.save())], { type: 'application/pdf' }), { name: 'word.pdf' }) as File;
    const wasm = readFileSync(new URL('../../node_modules/@embedpdf/pdfium/dist/pdfium.wasm', import.meta.url));
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(wasm));
    try {
      const word = (await inspectEditableWords(file, 1)).find((item) => item.text === 'OriginalWord');
      expect(word).toBeDefined();
      const result = await runTool('edit', [file], { textObjectEdits: [{ pageIndex: 0, objectIndex: word!.objectIndex, originalText: word!.objectText, replacementText: 'EditedWord' }] });
      const text = await pageText(await result.blob.arrayBuffer(), 1);
      expect(text).toContain('EditedWord');
      expect(text).not.toContain('OriginalWord');
    } finally {
      fetchMock.mockRestore();
    }
  });

  it('explains the current font limit for unsupported characters', async () => {
    const file = await samplePdf();
    await expect(runTool('watermark', [file], { watermarkText: 'हिंदी' })).rejects.toThrow(/font.*characters/i);
    await expect(runTool('edit', [file], { annotations: [{ kind: 'text', page: 1, x: 50, y: 400, text: 'हिंदी' }] })).rejects.toThrow(/font.*characters/i);
    await expect(runTool('forms', [file], { newFormFields: [{ name: 'test', page: 1, x: 50, y: 300, width: 120, height: 28 }], formValues: { test: 'हिंदी' } })).rejects.toThrow(/font.*characters/i);
  });

  it('creates rotated checkbox, dropdown, and text fields alongside styled shapes in edit mode', async () => {
    const file = await samplePdf();
    const result = await runTool('edit', [file], {
      annotations: [
        { kind: 'text', page: 1, x: 80, y: 450, text: 'Rotated note', size: 16, font: 'times', color: '#984e34', rotation: 15, opacity: 0.9 },
        { kind: 'highlight', page: 1, x: 60, y: 350, width: 140, height: 20, color: '#facc15', opacity: 0.35 },
        { kind: 'ellipse', page: 1, x: 100, y: 200, width: 80, height: 50, color: '#1d4ed8', borderWidth: 2 },
      ],
      newFormFields: [
        { name: 'Agree', page: 1, x: 50, y: 120, width: 22, height: 22, fieldType: 'checkbox', checked: true, required: true, rotation: 90 },
        { name: 'Plan', page: 1, x: 100, y: 120, width: 140, height: 26, fieldType: 'dropdown', options: ['Basic', 'Pro'], defaultValue: 'Pro', rotation: 180 },
      ],
    });
    const reopened = await PDFDocument.load(await result.blob.arrayBuffer());
    const form = reopened.getForm();
    expect(form.getCheckBox('Agree').isChecked()).toBe(true);
    expect(form.getCheckBox('Agree').isRequired()).toBe(true);
    expect(form.getDropdown('Plan').getSelected()).toEqual(['Pro']);
    expect(await pageText(await result.blob.arrayBuffer(), 1)).toContain('Rotated note');
  });
});
