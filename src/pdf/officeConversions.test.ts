// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { convertDocxToPdf, convertPdfToDocx, convertPdfToPptx, convertPdfToXlsx, convertPptxToPdf, convertXlsxToPdf } from './officeConversions';

async function readBlob(blob: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

async function docxFile(text: string): Promise<File> {
  const zip = new JSZip();
  zip.file('word/document.xml', `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`);
  const blob = await zip.generateAsync({ type: 'blob' });
  return Object.assign(blob, { name: 'notes.docx' }) as File;
}

async function pdfFile(): Promise<File> {
  const pdf = await PDFDocument.create();
  pdf.addPage([300, 200]).drawText('Editable words', { x: 20, y: 100 });
  return Object.assign(new Blob([Uint8Array.from(await pdf.save())], { type: 'application/pdf' }), { name: 'notes.pdf' }) as File;
}

describe('text-first Word conversions', () => {
  it('turns DOCX paragraph text into a reopenable PDF', async () => {
    const result = await convertDocxToPdf(await docxFile('Meeting notes'));
    expect(result.filename).toBe('notes.pdf');
    expect(result.mimeType).toBe('application/pdf');
    const pdf = await PDFDocument.load(await readBlob(result.blob));
    expect(pdf.getPageCount()).toBe(1);
    const bytes = new Uint8Array(await readBlob(result.blob));
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const task = pdfjs.getDocument({ data: bytes, useSystemFonts: true });
    try {
      const page = await (await task.promise).getPage(1);
      expect((await page.getTextContent()).items.some((item) => 'str' in item && item.str.includes('Meeting notes'))).toBe(true);
    } finally { await task.destroy(); }
  });

  it('turns extractable PDF text into a DOCX with a real document part', async () => {
    const result = await convertPdfToDocx(await pdfFile());
    expect(result.filename).toBe('notes.docx');
    const zip = await JSZip.loadAsync(await readBlob(result.blob));
    const documentXml = await zip.file('word/document.xml')!.async('string');
    expect(documentXml).toContain('Editable words');
    expect(zip.file('[Content_Types].xml')).toBeTruthy();
    expect(zip.file('_rels/.rels')).toBeTruthy();
  });

  it('rejects a DOCX without a main document and a scanned PDF without text', async () => {
    const empty = Object.assign(await new JSZip().generateAsync({ type: 'blob' }), { name: 'empty.docx' }) as File;
    await expect(convertDocxToPdf(empty)).rejects.toThrow(/document.xml/);
    const blank = await PDFDocument.create(); blank.addPage();
    const file = Object.assign(new Blob([Uint8Array.from(await blank.save())], { type: 'application/pdf' }), { name: 'scan.pdf' }) as File;
    await expect(convertPdfToDocx(file)).rejects.toThrow(/extractable text/i);
  });
});

describe('text-first slide and sheet imports', () => {
  it('creates one PDF page per PPTX slide', async () => {
    const zip = new JSZip();
    zip.file('ppt/slides/slide1.xml', '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:p><a:r><a:t>First slide</a:t></a:r></a:p></p:sld>');
    zip.file('ppt/slides/slide2.xml', '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:p><a:r><a:t>Second slide</a:t></a:r></a:p></p:sld>');
    const source = Object.assign(await zip.generateAsync({ type: 'blob' }), { name: 'deck.pptx' }) as File;
    const result = await convertPptxToPdf(source);
    expect((await PDFDocument.load(await readBlob(result.blob))).getPageCount()).toBe(2);
  });

  it('rejects slide text that will not fit instead of dropping it', async () => {
    const zip = new JSZip();
    zip.file('ppt/slides/slide1.xml', `<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:p><a:r><a:t>${'Long slide text '.repeat(300)}</a:t></a:r></a:p></p:sld>`);
    const source = Object.assign(await zip.generateAsync({ type: 'blob' }), { name: 'long.pptx' }) as File;
    await expect(convertPptxToPdf(source)).rejects.toThrow(/does not fit/i);
  });

  it('follows the presentation slide order rather than XML filename order', async () => {
    const zip = new JSZip();
    const ns = 'http://schemas.openxmlformats.org/presentationml/2006/main';
    const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    for (const number of [1, 2]) zip.file(`ppt/slides/slide${number}.xml`, `<p:sld xmlns:p="${ns}" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:p><a:r><a:t>Slide ${number}</a:t></a:r></a:p></p:sld>`);
    zip.file('ppt/presentation.xml', `<p:presentation xmlns:p="${ns}" xmlns:r="${rel}"><p:sldIdLst><p:sldId r:id="rId2"/><p:sldId r:id="rId1"/></p:sldIdLst></p:presentation>`);
    zip.file('ppt/_rels/presentation.xml.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="slides/slide1.xml"/><Relationship Id="rId2" Target="slides/slide2.xml"/></Relationships>');
    const source = Object.assign(await zip.generateAsync({ type: 'blob' }), { name: 'reordered.pptx' }) as File;
    const result = await convertPptxToPdf(source);
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const task = pdfjs.getDocument({ data: new Uint8Array(await readBlob(result.blob)), useSystemFonts: true });
    try {
      const text = (await (await (await task.promise).getPage(1)).getTextContent()).items.map((item) => 'str' in item ? item.str : '').join(' ');
      expect(text).toContain('Slide 2');
    } finally { await task.destroy(); }
  });

  it('renders shared-string and numeric XLSX cells into PDF text', async () => {
    const zip = new JSZip();
    zip.file('xl/sharedStrings.xml', '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>Revenue</t></si></sst>');
    zip.file('xl/worksheets/sheet1.xml', '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1"><v>42</v></c></row></sheetData></worksheet>');
    const source = Object.assign(await zip.generateAsync({ type: 'blob' }), { name: 'numbers.xlsx' }) as File;
    const result = await convertXlsxToPdf(source);
    expect((await PDFDocument.load(await readBlob(result.blob))).getPageCount()).toBe(1);
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const task = pdfjs.getDocument({ data: new Uint8Array(await readBlob(result.blob)), useSystemFonts: true });
    try {
      const text = (await (await (await task.promise).getPage(1)).getTextContent()).items.map((item) => 'str' in item ? item.str : '').join(' ');
      expect(text).toContain('Revenue');
      expect(text).toContain('42');
    } finally { await task.destroy(); }
  });

  it('keeps worksheet names and sparse cell coordinates in the PDF', async () => {
    const zip = new JSZip();
    const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
    const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    zip.file('xl/workbook.xml', `<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets><sheet name="Budget" sheetId="1" r:id="rId1"/></sheets></workbook>`);
    zip.file('xl/_rels/workbook.xml.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>');
    zip.file('xl/worksheets/sheet1.xml', `<worksheet xmlns="${ns}"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Item</t></is></c><c r="C1"><v>42</v></c></row></sheetData></worksheet>`);
    const source = Object.assign(await zip.generateAsync({ type: 'blob' }), { name: 'budget.xlsx' }) as File;
    const result = await convertXlsxToPdf(source);
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const task = pdfjs.getDocument({ data: new Uint8Array(await readBlob(result.blob)), useSystemFonts: true });
    try {
      const text = (await (await (await task.promise).getPage(1)).getTextContent()).items.map((item) => 'str' in item ? item.str : '').join(' ');
      expect(text).toContain('Worksheet Budget');
      expect(text).toContain('A1: Item');
      expect(text).toContain('C1: 42');
    } finally { await task.destroy(); }
  });
});

describe('text-first PDF exports', () => {
  it('creates a PPTX with one slide containing extracted text', async () => {
    const result = await convertPdfToPptx(await pdfFile());
    const zip = await JSZip.loadAsync(await readBlob(result.blob));
    expect(result.filename).toBe('notes.pptx');
    expect(await zip.file('ppt/slides/slide1.xml')!.async('string')).toContain('Editable words');
    const roundTrip = await convertPptxToPdf(Object.assign(result.blob, { name: result.filename }) as File);
    expect((await PDFDocument.load(await readBlob(roundTrip.blob))).getPageCount()).toBe(1);
  });

  it('creates an XLSX with page number and extracted text cells', async () => {
    const result = await convertPdfToXlsx(await pdfFile());
    const zip = await JSZip.loadAsync(await readBlob(result.blob));
    expect(result.filename).toBe('notes.xlsx');
    const xml = await zip.file('xl/sharedStrings.xml')?.async('string') ?? await zip.file('xl/worksheets/sheet1.xml')!.async('string');
    expect(xml).toContain('Editable words');
    const roundTrip = await convertXlsxToPdf(Object.assign(result.blob, { name: result.filename }) as File);
    expect((await PDFDocument.load(await readBlob(roundTrip.blob))).getPageCount()).toBe(1);
  });
});
