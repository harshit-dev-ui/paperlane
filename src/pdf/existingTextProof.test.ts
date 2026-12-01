import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist';
import { readFileSync } from 'node:fs';
import { listEditableWords, replaceTextObjectsAtIndices } from './existingTextProof';

async function textOf(bytes: Uint8Array): Promise<string> {
  if (!('withResolvers' in Promise)) {
    Object.defineProperty(Promise, 'withResolvers', { value: () => {
      let resolve!: (value: unknown) => void;
      let reject!: (reason?: unknown) => void;
      const promise = new Promise((onResolve, onReject) => { resolve = onResolve; reject = onReject; });
      return { promise, resolve, reject };
    } });
  }
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  const document = await task.promise;
  try {
    const page = await document.getPage(1);
    const content = await page.getTextContent();
    return content.items.map((item) => 'str' in item ? item.str : '').join(' ');
  } finally {
    await task.destroy();
  }
}

describe('PDFium existing page text proof', () => {
  it('replaces a selected text object in the PDF content, surviving reopen and extraction', async () => {
    const document = await PDFDocument.create();
    const font = await document.embedFont(StandardFonts.Helvetica);
    document.addPage([300, 200]).drawText('OriginalWord', { x: 40, y: 100, font, size: 18 });
    const source = await document.save();
    expect(await textOf(source)).toContain('OriginalWord');

    const wasmBinary = readFileSync(new URL('../../node_modules/@embedpdf/pdfium/dist/pdfium.wasm', import.meta.url));
    const word = (await listEditableWords(source, 0, wasmBinary))[0];
    const selected = { pageIndex: 0, objectIndex: word.objectIndex, originalText: word.objectText, replacementText: 'EditedWord' };
    const changed = await replaceTextObjectsAtIndices(source, [selected], wasmBinary);

    expect(await textOf(changed)).toContain('EditedWord');
    expect(await textOf(changed)).not.toContain('OriginalWord');
    expect((await PDFDocument.load(changed)).getPageCount()).toBe(1);
    await expect(replaceTextObjectsAtIndices(source, [{ ...selected, originalText: 'AbsentWord' }], wasmBinary))
      .rejects.toThrow('selected text changed');
  });

  it('selects and changes one clicked word without changing another identical word', async () => {
    const document = await PDFDocument.create();
    const font = await document.embedFont(StandardFonts.Helvetica);
    const page = document.addPage([300, 200]);
    page.drawText('Alpha Beta', { x: 40, y: 140, font, size: 18 });
    page.drawText('Beta', { x: 40, y: 80, font, size: 18 });
    const source = await document.save();
    const wasmBinary = readFileSync(new URL('../../node_modules/@embedpdf/pdfium/dist/pdfium.wasm', import.meta.url));
    const words = await listEditableWords(source, 0, wasmBinary);
    const target = words.find((word) => word.text === 'Beta' && word.y > 100);
    expect(target).toBeDefined();
    expect(words.filter((word) => word.text === 'Beta')).toHaveLength(2);
    const changed = await replaceTextObjectsAtIndices(source, [{
      pageIndex: 0, objectIndex: target!.objectIndex, originalText: target!.objectText,
      replacementText: target!.objectText.slice(0, target!.start) + 'Gamma' + target!.objectText.slice(target!.end),
    }], wasmBinary);
    const text = await textOf(changed);
    expect(text).toContain('Alpha Gamma');
    expect(text).toContain('Beta');
    expect(text).not.toContain('Alpha Beta');
  });

  it('recognizes accented characters and the other words in the same text object', async () => {
    const document = await PDFDocument.create();
    const font = await document.embedFont(StandardFonts.Helvetica);
    document.addPage([320, 200]).drawText('Café résumé 2026', { x: 30, y: 100, font, size: 18 });
    const source = await document.save();
    const wasmBinary = readFileSync(new URL('../../node_modules/@embedpdf/pdfium/dist/pdfium.wasm', import.meta.url));

    const words = await listEditableWords(source, 0, wasmBinary);
    expect(words.map((word) => word.text)).toEqual(['Café', 'résumé', '2026']);

    const target = words[1];
    const changed = await replaceTextObjectsAtIndices(source, [{
      pageIndex: 0, objectIndex: target.objectIndex, originalText: target.objectText,
      replacementText: target.objectText.slice(0, target.start) + 'école' + target.objectText.slice(target.end),
    }], wasmBinary);
    expect(await textOf(changed)).toContain('Café école 2026');
  });

  it('exposes visible punctuation and symbols for selection too', async () => {
    const document = await PDFDocument.create();
    const font = await document.embedFont(StandardFonts.Helvetica);
    document.addPage([320, 200]).drawText('Paid: $50?', { x: 30, y: 100, font, size: 18 });
    const source = await document.save();
    const wasmBinary = readFileSync(new URL('../../node_modules/@embedpdf/pdfium/dist/pdfium.wasm', import.meta.url));

    const words = await listEditableWords(source, 0, wasmBinary);
    expect(words.map((word) => word.text)).toEqual(['Paid', ':', '$', '50', '?']);
  });

  it('detects text inside nested Form XObjects and trailing-space objects', async () => {
    const inner = await PDFDocument.create();
    const font = await inner.embedFont(StandardFonts.HelveticaBold);
    inner.addPage([320, 200]).drawText('Nested Title ', { x: 24, y: 120, font, size: 16 });
    const outer = await PDFDocument.create();
    const [embedded] = await outer.embedPdf(inner, [0]);
    outer.addPage([320, 200]).drawPage(embedded, { x: 0, y: 0 });
    const source = await outer.save();
    const wasmBinary = readFileSync(new URL('../../node_modules/@embedpdf/pdfium/dist/pdfium.wasm', import.meta.url));

    const words = await listEditableWords(source, 0, wasmBinary);
    expect(words.map((word) => word.text)).toEqual(['Nested', 'Title']);
    expect(words[0].fontFamily).toBe('helvetica');
  });
});
