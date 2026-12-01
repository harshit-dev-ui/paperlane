import JSZip from 'jszip';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

export type ConversionResult = { blob: Blob; filename: string; mimeType: string };

const WORD_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const DRAWING_NS = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const SPREADSHEET_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const OFFICE_REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE_REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';

function stem(name: string): string { return name.replace(/\.[^.]+$/, '') || 'document'; }

function parseXml(xml: string): Document {
  const document = new DOMParser().parseFromString(xml, 'application/xml');
  if (document.getElementsByTagName('parsererror').length) throw new Error('This Office document contains malformed XML.');
  return document;
}

async function bytesOf(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') return blob.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

function wordParagraphs(xml: string): string[] {
  const document = parseXml(xml);
  return Array.from(document.getElementsByTagNameNS(WORD_NS, 'p')).map((paragraph) =>
    Array.from(paragraph.getElementsByTagNameNS(WORD_NS, 't')).map((text) => text.textContent ?? '').join(''),
  ).filter((line) => line.trim());
}

function drawWrappedText(pdf: PDFDocument, lines: string[]): Promise<Uint8Array> {
  return (async () => {
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    let page = pdf.addPage([595.28, 841.89]);
    let y = 790;
    for (const paragraph of lines) {
      const words = paragraph.split(/\s+/);
      let line = '';
      for (const word of words) {
        if (font.widthOfTextAtSize(word, 11) > 490) throw new Error('Some text does not fit on a PDF page. Break up long unspaced text before converting.');
        const candidate = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(candidate, 11) > 490 && line) {
          if (y < 55) { page = pdf.addPage([595.28, 841.89]); y = 790; }
          page.drawText(line, { x: 52, y, font, size: 11 }); y -= 17;
          line = word;
        } else line = candidate;
      }
      if (line) {
        if (y < 55) { page = pdf.addPage([595.28, 841.89]); y = 790; }
        page.drawText(line, { x: 52, y, font, size: 11 }); y -= 24;
      }
    }
    return pdf.save();
  })();
}

export async function convertDocxToPdf(file: File): Promise<ConversionResult> {
  if (!/\.docx$/i.test(file.name)) throw new Error('Choose a DOCX file. Older .doc files are not supported.');
  const zip = await JSZip.loadAsync(await bytesOf(file));
  const documentPart = zip.file('word/document.xml');
  if (!documentPart) throw new Error('The DOCX has no word/document.xml part.');
  const paragraphs = wordParagraphs(await documentPart.async('string'));
  if (!paragraphs.length) throw new Error('No paragraph text was found. This converter does not render images, tables, or complex formatting.');
  try {
    const bytes = await drawWrappedText(await PDFDocument.create(), paragraphs);
    return { blob: new Blob([Uint8Array.from(bytes)], { type: 'application/pdf' }), filename: `${stem(file.name)}.pdf`, mimeType: 'application/pdf' };
  } catch (error) {
    if (error instanceof Error && /WinAnsi|encode|character/i.test(error.message)) throw new Error('This document uses characters the bundled PDF font cannot represent.');
    throw error;
  }
}

function indexedParts(zip: JSZip, pattern: RegExp): string[] {
  return Object.keys(zip.files).filter((name) => pattern.test(name)).sort((a, b) => {
    const number = (path: string) => Number(path.match(/(\d+)\.xml$/)?.[1] ?? 0);
    return number(a) - number(b);
  });
}

async function orderedParts(zip: JSZip, fallback: string[], documentPath: string, relationshipsPath: string, itemNamespace: string, itemName: string): Promise<string[]> {
  const documentPart = zip.file(documentPath);
  const relationshipsPart = zip.file(relationshipsPath);
  if (!documentPart || !relationshipsPart) return fallback;
  const document = parseXml(await documentPart.async('string'));
  const relationships = parseXml(await relationshipsPart.async('string'));
  const targets = new Map(Array.from(relationships.getElementsByTagNameNS(PACKAGE_REL_NS, 'Relationship')).map((relationship) => [relationship.getAttribute('Id'), relationship.getAttribute('Target')]));
  const base = documentPath.slice(0, documentPath.lastIndexOf('/') + 1);
  const ordered = Array.from(document.getElementsByTagNameNS(itemNamespace, itemName)).map((item) => {
    const target = targets.get(item.getAttributeNS(OFFICE_REL_NS, 'id'));
    if (!target) return '';
    const path = target.startsWith('/') ? target.slice(1) : `${base}${target}`;
    const segments: string[] = [];
    for (const segment of path.split('/')) {
      if (segment === '..') segments.pop();
      else if (segment && segment !== '.') segments.push(segment);
    }
    return segments.join('/');
  }).filter((path) => fallback.includes(path));
  return ordered.length === fallback.length ? ordered : fallback;
}

export async function convertPptxToPdf(file: File): Promise<ConversionResult> {
  if (!/\.pptx$/i.test(file.name)) throw new Error('Choose a PPTX file. Older .ppt files are not supported.');
  const zip = await JSZip.loadAsync(await bytesOf(file));
  const slideNames = await orderedParts(zip, indexedParts(zip, /^ppt\/slides\/slide\d+\.xml$/), 'ppt/presentation.xml', 'ppt/_rels/presentation.xml.rels', 'http://schemas.openxmlformats.org/presentationml/2006/main', 'sldId');
  if (!slideNames.length) throw new Error('No slides were found in this PPTX.');
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const slideName of slideNames) {
    const document = parseXml(await zip.file(slideName)!.async('string'));
    const paragraphs = Array.from(document.getElementsByTagNameNS(DRAWING_NS, 'p')).map((paragraph) =>
      Array.from(paragraph.getElementsByTagNameNS(DRAWING_NS, 't')).map((text) => text.textContent ?? '').join(''),
    ).filter((text) => text.trim());
    const page = pdf.addPage([960, 540]);
    let y = 480;
    for (const text of paragraphs) {
      let line = '';
      const words = text.split(/\s+/);
      for (const word of words) {
        if (font.widthOfTextAtSize(word, 19) > 840) throw new Error('Slide text does not fit in the simplified PDF layout. Shorten the text before converting.');
        const candidate = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(candidate, 19) > 840 && line) {
          if (y < 40) throw new Error('Slide text does not fit in the simplified PDF layout. Shorten the text before converting.');
          page.drawText(line, { x: 58, y, size: 19, font }); y -= 28;
          line = word;
        } else line = candidate;
      }
      if (line) {
        if (y < 40) throw new Error('Slide text does not fit in the simplified PDF layout. Shorten the text before converting.');
        page.drawText(line, { x: 58, y, size: 19, font }); y -= 39;
      }
    }
  }
  return { blob: new Blob([Uint8Array.from(await pdf.save())], { type: 'application/pdf' }), filename: `${stem(file.name)}.pdf`, mimeType: 'application/pdf' };
}

export async function convertXlsxToPdf(file: File): Promise<ConversionResult> {
  if (!/\.xlsx$/i.test(file.name)) throw new Error('Choose an XLSX file. Older .xls files are not supported.');
  const zip = await JSZip.loadAsync(await bytesOf(file));
  const sheetNames = await orderedParts(zip, indexedParts(zip, /^xl\/worksheets\/sheet\d+\.xml$/), 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', SPREADSHEET_NS, 'sheet');
  if (!sheetNames.length) throw new Error('No worksheets were found in this XLSX.');
  const workbookXml = await zip.file('xl/workbook.xml')?.async('string');
  const displayNames = workbookXml ? Array.from(parseXml(workbookXml).getElementsByTagNameNS(SPREADSHEET_NS, 'sheet')).map((sheet) => sheet.getAttribute('name') ?? '') : [];
  const sharedXml = await zip.file('xl/sharedStrings.xml')?.async('string');
  const sharedStrings = sharedXml ? Array.from(parseXml(sharedXml).getElementsByTagNameNS(SPREADSHEET_NS, 'si')).map((item) =>
    Array.from(item.getElementsByTagNameNS(SPREADSHEET_NS, 't')).map((text) => text.textContent ?? '').join(''),
  ) : [];
  const paragraphs: string[] = [];
  for (const [sheetIndex, sheetName] of sheetNames.entries()) {
    paragraphs.push(`Worksheet ${displayNames[sheetIndex] || sheetName.match(/(\d+)\.xml$/)?.[1]}`);
    const document = parseXml(await zip.file(sheetName)!.async('string'));
    for (const row of Array.from(document.getElementsByTagNameNS(SPREADSHEET_NS, 'row'))) {
      const values = Array.from(row.getElementsByTagNameNS(SPREADSHEET_NS, 'c')).map((cell) => {
        const value = cell.getElementsByTagNameNS(SPREADSHEET_NS, 'v')[0]?.textContent ?? '';
        const cellValue = cell.getAttribute('t') === 's' ? sharedStrings[Number(value)] ?? ''
          : cell.getAttribute('t') === 'inlineStr' ? cell.getElementsByTagNameNS(SPREADSHEET_NS, 't')[0]?.textContent ?? '' : value;
        return `${cell.getAttribute('r') ?? '?'}: ${cellValue}`;
      });
      paragraphs.push(values.join('  |  '));
    }
  }
  if (!paragraphs.some((line) => !line.startsWith('Worksheet ') && line.trim())) throw new Error('No cell values were found. This converter does not render charts or images.');
  const bytes = await drawWrappedText(await PDFDocument.create(), paragraphs);
  return { blob: new Blob([Uint8Array.from(bytes)], { type: 'application/pdf' }), filename: `${stem(file.name)}.pdf`, mimeType: 'application/pdf' };
}

function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

async function pdfTextPages(file: File): Promise<string[]> {
  if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') throw new Error('Choose a PDF file.');
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  if (typeof process === 'undefined' || !process.versions?.node) pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  const task = pdfjs.getDocument({ data: new Uint8Array(await bytesOf(file)), useSystemFonts: true });
  const paragraphs: string[] = [];
  try {
    const pdf = await task.promise;
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const content = await page.getTextContent();
      const text = content.items.map((item) => 'str' in item ? item.str : '').join(' ').trim();
      paragraphs.push(text);
      page.cleanup();
    }
  } finally { await task.destroy(); }
  if (!paragraphs.some(Boolean)) throw new Error('This PDF has no extractable text. Scanned pages need OCR first.');
  return paragraphs;
}

export async function convertPdfToDocx(file: File): Promise<ConversionResult> {
  const paragraphs = await pdfTextPages(file);

  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="${WORD_NS}"><w:body>${paragraphs.map((text) => `<w:p><w:r><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`).join('')}<w:sectPr/></w:body></w:document>`);
  const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  return { blob: new Blob([Uint8Array.from(bytes)], { type: DOCX_MIME }), filename: `${stem(file.name)}.docx`, mimeType: DOCX_MIME };
}

export async function convertPdfToPptx(file: File): Promise<ConversionResult> {
  const pages = await pdfTextPages(file);
  const { default: PptxGenJS } = await import('pptxgenjs');
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  for (const text of pages) {
    const slide = pptx.addSlide();
    slide.background = { color: 'FFFFFF' };
    slide.addText(text || '[No extractable text on this page]', { x: 0.7, y: 0.7, w: 11.9, h: 5.9, fontFace: 'Arial', fontSize: 22, breakLine: false, valign: 'top', margin: 0 });
  }
  const output = await pptx.write({ outputType: 'arraybuffer', compression: true });
  if (!(output instanceof ArrayBuffer)) throw new Error('Could not create the PowerPoint file.');
  const mimeType = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  return { blob: new Blob([output], { type: mimeType }), filename: `${stem(file.name)}.pptx`, mimeType };
}

export async function convertPdfToXlsx(file: File): Promise<ConversionResult> {
  const pages = await pdfTextPages(file);
  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Extracted text');
  worksheet.addRow(['Page', 'Text']);
  pages.forEach((text, index) => worksheet.addRow([index + 1, text]));
  worksheet.getColumn(1).width = 12;
  worksheet.getColumn(2).width = 80;
  const output = await workbook.xlsx.writeBuffer();
  const mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  return { blob: new Blob([new Uint8Array(output as unknown as ArrayBuffer)], { type: mimeType }), filename: `${stem(file.name)}.xlsx`, mimeType };
}
