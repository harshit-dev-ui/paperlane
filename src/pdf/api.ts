import JSZip from 'jszip';
import { clip, degrees, endPath, PDFDocument, PDFTextField, popGraphicsState, pushGraphicsState, rectangle, rgb, StandardFonts, type PDFFont } from 'pdf-lib';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import pdfiumWasmUrl from '@embedpdf/pdfium/pdfium.wasm?url';
import { inferPdfFontStyle, type EditableWord, type TextObjectEdit, type VisualWordEdit } from './existingTextProof';

export type ToolId =
  | 'merge'
  | 'split'
  | 'extract'
  | 'organize'
  | 'remove'
  | 'rotate'
  | 'image-to-pdf'
  | 'html-to-pdf'
  | 'word-to-pdf'
  | 'powerpoint-to-pdf'
  | 'excel-to-pdf'
  | 'pdf-to-word'
  | 'pdf-to-powerpoint'
  | 'pdf-to-excel'
  | 'pdf-to-pdfa'
  | 'pdf-to-image'
  | 'page-numbers'
  | 'watermark'
  | 'crop'
  | 'forms'
  | 'scan-to-pdf'
  | 'edit'
  | 'sign'
  | 'compress'
  | 'protect';

export type EditorMark =
  | {
      kind: 'text';
      page: number;
      x: number;
      y: number;
      text: string;
      size?: number;
      font?: 'helvetica' | 'times' | 'courier';
      color?: string;
      opacity?: number;
      rotation?: number;
    }
  | {
      kind: 'rectangle' | 'ellipse';
      page: number;
      x: number;
      y: number;
      width: number;
      height: number;
      color?: string;
      fillColor?: string;
      borderWidth?: number;
      opacity?: number;
      rotation?: number;
    }
  | {
      kind: 'highlight';
      page: number;
      x: number;
      y: number;
      width: number;
      height: number;
      color?: string;
      opacity?: number;
      rotation?: number;
    }
  | {
      kind: 'image';
      page: number;
      x: number;
      y: number;
      width: number;
      height: number;
      dataUrl: string;
      opacity?: number;
      rotation?: number;
    }
  | {
      kind: 'ink' | 'signature';
      page: number;
      points: { x: number; y: number }[];
      thickness?: number;
      color?: string;
      opacity?: number;
    };

export interface NewFormFieldSpec {
  name: string;
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
  fieldType?: 'text' | 'checkbox' | 'dropdown';
  defaultValue?: string;
  checked?: boolean;
  options?: string[];
  fontSize?: number;
  multiline?: boolean;
  required?: boolean;
  readOnly?: boolean;
  rotation?: 0 | 90 | 180 | 270;
  textColor?: string;
  backgroundColor?: string;
  borderColor?: string;
  borderWidth?: number;
}

export interface ToolOptions {
  pageRanges?: string;
  pageOrder?: number[];
  removePages?: number[];
  rotation?: 90 | 180 | 270;
  rotationPages?: string;
  imageFormat?: 'jpg' | 'png';
  imageWidth?: number;
  imageQuality?: number;
  imagePageSize?: 'original' | 'a4' | 'letter';
  imageOrientation?: 'auto' | 'portrait' | 'landscape';
  imageFit?: 'contain' | 'cover';
  imageMargin?: number;
  pageNumberPosition?: 'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right';
  pageNumberStart?: number;
  pageNumberFont?: 'helvetica' | 'times' | 'courier';
  pageNumberSize?: number;
  pageNumberColor?: string;
  pageNumberMargin?: number;
  pageNumberPages?: string;
  pageNumberPrefix?: string;
  pageNumberSuffix?: string;
  watermarkText?: string;
  watermarkOpacity?: number;
  watermarkFont?: 'helvetica' | 'times' | 'courier';
  watermarkSize?: number;
  watermarkRotation?: number;
  watermarkPosition?: 'top-left' | 'top-center' | 'top-right' | 'middle-left' | 'center' | 'middle-right' | 'bottom-left' | 'bottom-center' | 'bottom-right';
  watermarkColor?: string;
  watermarkPages?: string;
  cropMargin?: number;
  cropMargins?: { left: number; right: number; top: number; bottom: number };
  cropPages?: string;
  formValues?: Record<string, string>;
  newFormFields?: NewFormFieldSpec[];
  annotations?: EditorMark[];
  textObjectEdits?: TextObjectEdit[];
  protectPassword?: string;
}

export interface ToolResult {
  blob: Blob;
  filename: string;
  mimeType: string;
}

export const supportedTools: readonly ToolId[] = [
  'merge', 'split', 'extract', 'organize', 'remove', 'rotate', 'image-to-pdf', 'pdf-to-image',
  'page-numbers', 'watermark', 'crop', 'forms', 'scan-to-pdf',
  'edit', 'sign',
  'compress', 'protect', 'html-to-pdf',
  'word-to-pdf', 'powerpoint-to-pdf', 'excel-to-pdf',
  'pdf-to-word', 'pdf-to-powerpoint', 'pdf-to-excel', 'pdf-to-pdfa',
];

const PDF_MIME = 'application/pdf';
const ZIP_MIME = 'application/zip';

function stem(name: string): string {
  return name.replace(/\.[^.]+$/, '') || 'document';
}

function requireFiles(files: File[], minimum: number, maximum = Infinity): void {
  if (files.length < minimum || files.length > maximum) {
    throw new Error(`Choose ${minimum === maximum ? `exactly ${minimum}` : `at least ${minimum}`} file${minimum === 1 ? '' : 's'}.`);
  }
}

function requirePdf(file: File): void {
  if (!/\.pdf$/i.test(file.name) && file.type !== PDF_MIME) {
    throw new Error(`${file.name} is not a PDF file.`);
  }
}

async function loadPdf(file: File): Promise<PDFDocument> {
  requirePdf(file);
  let pdf: PDFDocument;
  try {
    pdf = await PDFDocument.load(await file.arrayBuffer());
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/encrypt/i.test(message)) throw new Error(`${file.name} is password-protected; this tool cannot open it yet.`);
    throw new Error(`${file.name} could not be opened as a PDF.`);
  }
  if (pdf.getPageCount() === 0) throw new Error(`${file.name} has no pages.`);
  return pdf;
}

function validatePageNumbers(numbers: number[], pageCount: number): void {
  for (const number of numbers) {
    if (!Number.isInteger(number) || number < 1 || number > pageCount) {
      throw new Error(`Page ${number} is outside this document (1-${pageCount}).`);
    }
  }
}

export function parsePageRanges(input: string, pageCount: number): number[][] {
  if (!input.trim()) throw new Error('Enter a page or page range, such as 1-3,5.');
  const groups: number[][] = [];
  for (const part of input.split(',')) {
    const token = part.trim();
    const match = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(token);
    if (!match) throw new Error(`Invalid page range: ${token || '(empty)'}.`);
    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : start;
    if (start > end) throw new Error(`Page range ${token} runs backwards.`);
    validatePageNumbers([start, end], pageCount);
    const pages = Array.from({ length: end - start + 1 }, (_, index) => start + index);
    groups.push(pages);
  }
  return groups;
}

async function copyPages(source: PDFDocument, pageNumbers: number[]): Promise<Uint8Array> {
  if (!pageNumbers.length) throw new Error('Select at least one page.');
  validatePageNumbers(pageNumbers, source.getPageCount());
  const output = await PDFDocument.create();
  const pages = await output.copyPages(source, pageNumbers.map((number) => number - 1));
  for (const page of pages) output.addPage(page);
  return output.save();
}

function pdfResult(bytes: Uint8Array, filename: string): ToolResult {
  return { blob: new Blob([Uint8Array.from(bytes)], { type: PDF_MIME }), filename, mimeType: PDF_MIME };
}

function requireFontCharacters(font: PDFFont, text: string): void {
  try { font.encodeText(text); }
  catch { throw new Error('This tool’s current font cannot represent those characters. Use Latin text for now.'); }
}

async function zipResult(entries: { name: string; data: Uint8Array | Blob }[], filename: string): Promise<ToolResult> {
  const zip = new JSZip();
  for (const entry of entries) zip.file(entry.name, entry.data);
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  return { blob, filename, mimeType: ZIP_MIME };
}

export async function inspectPdf(file: File): Promise<{ pageCount: number; pageSizes: { width: number; height: number }[] }> {
  const pdf = await loadPdf(file);
  return { pageCount: pdf.getPageCount(), pageSizes: pdf.getPages().map((page) => {
    const box = page.getCropBox();
    return { width: box.width, height: box.height };
  }) };
}

export type FormFieldWidget = { name: string; page: number; x: number; y: number; width: number; height: number };

export async function inspectFormFields(file: File): Promise<{ name: string; value: string; type: 'text' }[]> {
  const pdf = await loadPdf(file);
  return pdf.getForm().getFields()
    .filter((field): field is PDFTextField => field instanceof PDFTextField)
    .map((field) => ({ name: field.getName(), value: field.getText() ?? '', type: 'text' }));
}

export async function inspectFormFieldWidgets(file: File): Promise<FormFieldWidget[]> {
  const pdf = await loadPdf(file);
  const pages = pdf.getPages();
  const widgets: FormFieldWidget[] = [];
  for (const field of pdf.getForm().getFields()) {
    if (!(field instanceof PDFTextField)) continue;
    for (const widget of field.acroField.getWidgets()) {
      const rect = widget.getRectangle();
      const pageRef = widget.P();
      const pageIndex = pageRef ? pages.findIndex((p) => p.ref === pageRef) : 0;
      const targetPage = pageIndex >= 0 ? pageIndex : 0;
      const box = pages[targetPage]?.getCropBox();
      if (box && rect.width > 0 && rect.height > 0) {
        widgets.push({
          name: field.getName(),
          page: targetPage + 1,
          x: rect.x - box.x,
          y: rect.y - box.y,
          width: rect.width,
          height: rect.height,
        });
      }
    }
  }
  return widgets;
}

let pdfiumBinaryPromise: Promise<Uint8Array> | null = null;
function pdfiumBinary(): Promise<Uint8Array> {
  pdfiumBinaryPromise ??= fetch(pdfiumWasmUrl).then(async (response) => {
    if (!response.ok) throw new Error('The local text-editing engine could not load.');
    return new Uint8Array(await response.arrayBuffer());
  }).catch((error) => { pdfiumBinaryPromise = null; throw error; });
  return pdfiumBinaryPromise;
}

const FALLBACK_WORD_REGEX = /[\p{L}\p{M}\p{N}]+(?:['’\-\u2010-\u2015][\p{L}\p{M}\p{N}]+)*|[^\s]/gu;

function normalizeCropWord(word: EditableWord, crop: { x: number; y: number }): EditableWord {
  if (!crop.x && !crop.y) return word;
  return { ...word, x: word.x - crop.x, y: word.y - crop.y };
}

function overlapsExistingWord(candidate: { x: number; y: number; width: number; height: number }, existing: EditableWord[]): boolean {
  const cx = candidate.x + candidate.width / 2;
  const cy = candidate.y + candidate.height / 2;
  return existing.some((word) => cx >= word.x - 1 && cx <= word.x + word.width + 1 && cy >= word.y - 1 && cy <= word.y + word.height + 1);
}

async function listWordsViaPdfJs(file: File, pageNumber: number): Promise<EditableWord[]> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  const { document, task } = await loadPdfForRendering(file);
  try {
    const page = await document.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const styles = (content.styles ?? {}) as Record<string, { fontFamily?: string }>;
    const words: EditableWord[] = [];
    for (const rawItem of content.items) {
      if (!('str' in rawItem) || !rawItem.str || !rawItem.str.trim()) continue;
      const item = rawItem;
      const tx = pdfjs.Util.transform(viewport.transform, item.transform);
      const fontHeight = Math.max(6, Math.hypot(tx[2], tx[3]) || Math.hypot(tx[0], tx[1]) || item.height || 12);
      const totalWidth = Math.max(4, Math.abs(item.width) || item.str.length * fontHeight * 0.52);
      const totalChars = Math.max(1, item.str.length);
      const itemLeft = tx[4];
      const itemBottomFromTop = tx[5] + fontHeight * 0.15;
      const itemBottomFromBottom = viewport.height - itemBottomFromTop;
      const styleMeta = inferPdfFontStyle(`${styles[item.fontName]?.fontFamily ?? ''} ${item.fontName ?? ''}`);

      for (const match of item.str.matchAll(FALLBACK_WORD_REGEX)) {
        const start = match.index;
        const end = start + match[0].length;
        const x = itemLeft + (start / totalChars) * totalWidth;
        const width = Math.max(4, ((end - start) / totalChars) * totalWidth);
        const y = itemBottomFromBottom;
        const height = fontHeight * 1.06;
        if (![x, y, width, height].every(Number.isFinite)) continue;
        words.push({
          pageIndex: pageNumber - 1,
          objectIndex: -1,
          objectText: item.str,
          start,
          end,
          text: match[0],
          x,
          y,
          width,
          height,
          fontSize: fontHeight,
          fontFamily: styleMeta.fontFamily,
          bold: styleMeta.bold,
          italic: styleMeta.italic,
          embeddedFont: true,
        });
      }
    }
    return words;
  } finally {
    await task.destroy();
  }
}

export async function inspectEditableWords(file: File, pageNumber: number): Promise<EditableWord[]> {
  const pdf = await loadPdf(file);
  validatePageNumbers([pageNumber], pdf.getPageCount());
  const page = pdf.getPage(pageNumber - 1);
  const crop = page.getCropBox();
  const rotation = ((page.getRotation().angle % 360) + 360) % 360;

  let pdfiumWords: EditableWord[] = [];
  if (rotation === 0) {
    try {
      const { listEditableWords } = await import('./existingTextProof');
      const raw = await listEditableWords(new Uint8Array(await file.arrayBuffer()), pageNumber - 1, await pdfiumBinary());
      pdfiumWords = raw.map((word) => normalizeCropWord(word, crop));
    } catch {
      pdfiumWords = [];
    }
  }

  let fallbackWords: EditableWord[] = [];
  try {
    fallbackWords = await listWordsViaPdfJs(file, pageNumber);
  } catch {
    fallbackWords = [];
  }

  if (!pdfiumWords.length) return fallbackWords;
  const combined = [...pdfiumWords];
  for (const word of fallbackWords) {
    if (!overlapsExistingWord(word, pdfiumWords)) {
      combined.push(word);
    }
  }
  return combined;
}

async function loadPdfForRendering(file: File) {
  requirePdf(file);
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const document = await task.promise;
    if (document.numPages === 0) throw new Error(`${file.name} has no pages.`);
    return { document, task };
  } catch (error) {
    try { await task.destroy(); } catch { /* Keep the original loading error. */ }
    throw error;
  }
}

type PdfJsDocument = Awaited<ReturnType<typeof loadPdfForRendering>>['document'];

async function renderLoadedPage(pdf: PdfJsDocument, pageNumber: number, maxWidth: number, mimeType: string, quality = 0.9): Promise<Blob> {
  if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > pdf.numPages) {
    throw new Error(`Page ${pageNumber} is outside this document (1-${pdf.numPages}).`);
  }
  const page = await pdf.getPage(pageNumber);
  const normal = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: maxWidth / normal.width });
  const canvas = window.document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot render PDF pages.');
  await page.render({ canvasContext: context, viewport }).promise;
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((value) => value ? resolve(value) : reject(new Error('Could not create an image from this page.')), mimeType, quality);
  });
  page.cleanup();
  return blob;
}

export async function renderPdfPage(file: File, pageNumber: number, maxWidth = 260): Promise<Blob> {
  const { document: pdf, task } = await loadPdfForRendering(file);
  try {
    return await renderLoadedPage(pdf, pageNumber, maxWidth, 'image/png');
  } finally {
    await task.destroy();
  }
}

function hexToRgb(hex: string, fallback = '#2b2630') {
  const value = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : fallback;
  return rgb(parseInt(value.slice(1, 3), 16) / 255, parseInt(value.slice(3, 5), 16) / 255, parseInt(value.slice(5, 7), 16) / 255);
}

function rotatedBottomLeft(x: number, y: number, width: number, height: number, clockwiseDeg: number) {
  if (!clockwiseDeg) return { x, y };
  const cx = x + width / 2;
  const cy = y + height / 2;
  const theta = (-clockwiseDeg * Math.PI) / 180;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  return {
    x: cx - ((width / 2) * cos - (height / 2) * sin),
    y: cy - ((width / 2) * sin + (height / 2) * cos),
  };
}

async function applyNewFormFields(source: PDFDocument, newFields: NewFormFieldSpec[], pageCount: number, defaultFont: PDFFont): Promise<void> {
  const form = source.getForm();
  for (const next of newFields) {
    validatePageNumbers([next.page], pageCount);
    const trimmedName = next.name.trim();
    if (!trimmedName || next.width <= 0 || next.height <= 0) throw new Error('Give each new field a name and positive size.');
    const page = source.getPage(next.page - 1);
    const box = page.getCropBox();
    if (![next.x, next.y, next.width, next.height].every(Number.isFinite)) throw new Error('Form field coordinates must be finite numbers.');
    if (next.x < 0 || next.y < 0 || next.x + next.width > box.width || next.y + next.height > box.height) {
      throw new Error('The new form field falls outside the visible page.');
    }

    const screenRot = ((next.rotation ?? 0) % 360 + 360) % 360;
    const pdfAngle = (360 - screenRot) % 360;
    const cx = next.x + next.width / 2;
    const cy = next.y + next.height / 2;
    let widgetX = next.x;
    let widgetY = next.y;
    if (pdfAngle === 90) { widgetX = cx + next.height / 2; widgetY = cy - next.width / 2; }
    else if (pdfAngle === 180) { widgetX = cx + next.width / 2; widgetY = cy + next.height / 2; }
    else if (pdfAngle === 270) { widgetX = cx - next.height / 2; widgetY = cy + next.width / 2; }

    const appearance = {
      x: box.x + widgetX,
      y: box.y + widgetY,
      width: next.width,
      height: next.height,
      textColor: next.textColor ? hexToRgb(next.textColor) : rgb(0.17, 0.15, 0.19),
      backgroundColor: next.backgroundColor ? hexToRgb(next.backgroundColor, '#ffffff') : rgb(1, 1, 1),
      borderColor: next.borderColor ? hexToRgb(next.borderColor, '#302734') : rgb(0.19, 0.15, 0.2),
      borderWidth: next.borderWidth ?? 1,
      rotate: degrees(pdfAngle),
    };

    const type = next.fieldType ?? 'text';
    if (type === 'checkbox') {
      const cb = form.createCheckBox(trimmedName);
      cb.addToPage(page, appearance);
      if (next.checked) cb.check();
      if (next.required) cb.enableRequired();
      if (next.readOnly) cb.enableReadOnly();
    } else if (type === 'dropdown') {
      const dd = form.createDropdown(trimmedName);
      const opts = (next.options ?? []).map((o) => o.trim()).filter(Boolean);
      const safeOpts = opts.length ? opts : ['Option 1', 'Option 2'];
      safeOpts.forEach((o) => requireFontCharacters(defaultFont, o));
      dd.addOptions(safeOpts);
      dd.addToPage(page, { ...appearance, font: defaultFont });
      if (next.defaultValue && safeOpts.includes(next.defaultValue)) dd.select(next.defaultValue);
      if (next.fontSize && Number.isFinite(next.fontSize)) dd.setFontSize(Math.max(6, Math.min(48, next.fontSize)));
      if (next.required) dd.enableRequired();
      if (next.readOnly) dd.enableReadOnly();
    } else {
      const tf = form.createTextField(trimmedName);
      tf.addToPage(page, { ...appearance, font: defaultFont });
      if (next.multiline) tf.enableMultiline();
      if (next.fontSize && Number.isFinite(next.fontSize)) tf.setFontSize(Math.max(6, Math.min(48, next.fontSize)));
      if (next.defaultValue) {
        requireFontCharacters(defaultFont, next.defaultValue);
        tf.setText(next.defaultValue);
      }
      if (next.required) tf.enableRequired();
      if (next.readOnly) tf.enableReadOnly();
    }
  }
}

function hasOnlySourceChars(originalText: string, replacementText: string): boolean {
  const allowed = new Set(Array.from(originalText));
  return Array.from(replacementText).every((ch) => allowed.has(ch));
}

function selectStandardFont(family?: 'helvetica' | 'times' | 'courier', bold?: boolean, italic?: boolean): StandardFonts {
  if (family === 'times') {
    if (bold && italic) return StandardFonts.TimesRomanBoldItalic;
    if (bold) return StandardFonts.TimesRomanBold;
    if (italic) return StandardFonts.TimesRomanItalic;
    return StandardFonts.TimesRoman;
  }
  if (family === 'courier') {
    if (bold && italic) return StandardFonts.CourierBoldOblique;
    if (bold) return StandardFonts.CourierBold;
    if (italic) return StandardFonts.CourierOblique;
    return StandardFonts.Courier;
  }
  if (bold && italic) return StandardFonts.HelveticaBoldOblique;
  if (bold) return StandardFonts.HelveticaBold;
  if (italic) return StandardFonts.HelveticaOblique;
  return StandardFonts.Helvetica;
}

async function applyVisualWordEdits(pdfBytes: Uint8Array, visualEdits: { pageIndex: number; word: VisualWordEdit }[]): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfBytes);
  const fontCache = new Map<StandardFonts, PDFFont>();
  const getStandardFont = async (key: StandardFonts) => {
    let font = fontCache.get(key);
    if (!font) {
      font = await doc.embedFont(key);
      fontCache.set(key, font);
    }
    return font;
  };
  for (const { pageIndex, word } of visualEdits) {
    const page = doc.getPage(pageIndex);
    const crop = page.getCropBox();
    const padX = 1.2;
    const padY = 1.5;
    const rx = Math.max(crop.x, crop.x + word.x - padX);
    const ry = Math.max(crop.y, crop.y + word.y - padY);
    const rw = Math.min(crop.x + crop.width - rx, word.width + padX * 2);
    const rh = Math.min(crop.y + crop.height - ry, word.height + padY * 2);
    if (rw > 0 && rh > 0) {
      page.drawRectangle({ x: rx, y: ry, width: rw, height: rh, borderWidth: 0, color: rgb(1, 1, 1) });
    }
    const replacement = word.replacement.trim();
    if (replacement) {
      const font = await getStandardFont(selectStandardFont(word.fontFamily, word.bold, word.italic));
      requireFontCharacters(font, replacement);
      const size = Math.max(7, Math.min(96, word.fontSize ?? word.height));
      page.drawText(replacement, {
        x: crop.x + word.x,
        y: crop.y + word.y + size * 0.14,
        size,
        font,
        color: rgb(0.1, 0.1, 0.12),
      });
    }
  }
  return doc.save();
}

export async function runTool(tool: ToolId, files: File[], options: ToolOptions = {}): Promise<ToolResult> {
  if (['word-to-pdf', 'powerpoint-to-pdf', 'excel-to-pdf', 'pdf-to-word', 'pdf-to-powerpoint', 'pdf-to-excel'].includes(tool)) {
    requireFiles(files, 1, 1);
    const converters = await import('./officeConversions');
    const processor = {
      'word-to-pdf': converters.convertDocxToPdf,
      'powerpoint-to-pdf': converters.convertPptxToPdf,
      'excel-to-pdf': converters.convertXlsxToPdf,
      'pdf-to-word': converters.convertPdfToDocx,
      'pdf-to-powerpoint': converters.convertPdfToPptx,
      'pdf-to-excel': converters.convertPdfToXlsx,
    }[tool as 'word-to-pdf' | 'powerpoint-to-pdf' | 'excel-to-pdf' | 'pdf-to-word' | 'pdf-to-powerpoint' | 'pdf-to-excel'];
    return processor(files[0]);
  }
  if (tool === 'html-to-pdf') {
    requireFiles(files, 1, 1);
    const { convertHtmlToPdf } = await import('./htmlToPdf');
    return convertHtmlToPdf(files[0]);
  }
  if (tool === 'protect') {
    requireFiles(files, 1, 1);
    const { protectPdfInWorker } = await import('./protectClient');
    return protectPdfInWorker(files[0], options.protectPassword ?? '');
  }
  if (tool === 'pdf-to-pdfa') {
    requireFiles(files, 1, 1);
    const { convertPdfToPdfaInWorker } = await import('./pdfaClient');
    return convertPdfToPdfaInWorker(files[0]);
  }
  if (tool === 'merge') {
    requireFiles(files, 2);
    const output = await PDFDocument.create();
    for (const file of files) {
      const source = await loadPdf(file);
      const pages = await output.copyPages(source, source.getPageIndices());
      for (const page of pages) output.addPage(page);
    }
    return pdfResult(await output.save(), 'merged.pdf');
  }

  if (tool === 'image-to-pdf' || tool === 'scan-to-pdf') {
    requireFiles(files, 1);
    const pageSize = options.imagePageSize ?? 'original';
    if (!['original', 'a4', 'letter'].includes(pageSize)) throw new Error('Choose a supported PDF page size.');
    const orientation = options.imageOrientation ?? 'auto';
    if (!['auto', 'portrait', 'landscape'].includes(orientation)) throw new Error('Choose a supported page orientation.');
    const fit = options.imageFit ?? 'contain';
    if (!['contain', 'cover'].includes(fit)) throw new Error('Choose a supported image fit.');
    const margin = options.imageMargin ?? 0;
    if (!Number.isFinite(margin) || margin < 0 || margin > 144) throw new Error('Image margin must be between 0 and 144 points.');
    const output = await PDFDocument.create();
    for (const file of files) {
      const bytes = await file.arrayBuffer();
      const isJpg = /\.(jpe?g)$/i.test(file.name) || /image\/jpeg/i.test(file.type);
      const isPng = /\.png$/i.test(file.name) || /image\/png/i.test(file.type);
      if (!isJpg && !isPng) throw new Error(`${file.name} must be a JPG or PNG image.`);
      const image = isJpg ? await output.embedJpg(bytes) : await output.embedPng(bytes);
      let [width, height] = pageSize === 'a4' ? [595.28, 841.89] : pageSize === 'letter' ? [612, 792] : [image.width + margin * 2, image.height + margin * 2];
      const desired = orientation === 'auto' ? (image.width > image.height ? 'landscape' : 'portrait') : orientation;
      if ((desired === 'landscape') !== (width > height)) [width, height] = [height, width];
      if (margin * 2 >= Math.min(width, height)) throw new Error('Image margin leaves no space on the PDF page.');
      const availableWidth = width - margin * 2, availableHeight = height - margin * 2;
      const scale = fit === 'cover' ? Math.max(availableWidth / image.width, availableHeight / image.height) : Math.min(availableWidth / image.width, availableHeight / image.height);
      const drawWidth = image.width * scale, drawHeight = image.height * scale;
      const page = output.addPage([width, height]);
      if (fit === 'cover') page.pushOperators(pushGraphicsState(), rectangle(margin, margin, availableWidth, availableHeight), clip(), endPath());
      page.drawImage(image, { x: (width - drawWidth) / 2, y: (height - drawHeight) / 2, width: drawWidth, height: drawHeight });
      if (fit === 'cover') page.pushOperators(popGraphicsState());
    }
    return pdfResult(await output.save(), tool === 'scan-to-pdf' ? 'scanned.pdf' : 'images.pdf');
  }

  requireFiles(files, 1, 1);
  const file = files[0];

  if (tool === 'pdf-to-image') {
    const format = options.imageFormat === 'jpg' ? 'jpg' : 'png';
    const mimeType = format === 'jpg' ? 'image/jpeg' : 'image/png';
    const width = options.imageWidth ?? 1600;
    if (!Number.isInteger(width) || width < 300 || width > 4000) throw new Error('Image width must be between 300 and 4000 pixels.');
    const quality = options.imageQuality ?? 0.9;
    if (!Number.isFinite(quality) || quality < 0.1 || quality > 1) throw new Error('JPG quality must be between 10% and 100%.');
    const entries: { name: string; data: Blob }[] = [];
    const { document: pdf, task } = await loadPdfForRendering(file);
    try {
      const selected = options.pageRanges === undefined
        ? Array.from({ length: pdf.numPages }, (_, index) => index + 1)
        : parsePageRanges(options.pageRanges, pdf.numPages).flat();
      if (new Set(selected).size !== selected.length) throw new Error('Select each page only once.');
      for (const pageNumber of selected) {
        entries.push({ name: `${stem(file.name)}-page-${pageNumber}.${format}`, data: await renderLoadedPage(pdf, pageNumber, width, mimeType, quality) });
      }
    } finally {
      await task.destroy();
    }
    if (entries.length === 1) return { blob: entries[0].data, filename: entries[0].name, mimeType };
    return zipResult(entries, `${stem(file.name)}-images.zip`);
  }

  const source = await loadPdf(file);
  const pageCount = source.getPageCount();
  const name = stem(file.name);

  switch (tool) {
    case 'compress': {
      // Repack indirect objects without rasterizing pages or changing image quality.
      const bytes = await source.save({ useObjectStreams: true, updateFieldAppearances: false });
      if (bytes.length >= file.size) {
        throw new Error('This PDF cannot be made smaller with lossless compression. Your original file is unchanged.');
      }
      return pdfResult(bytes, `${name}-compressed.pdf`);
    }
    case 'split': {
      const groups = options.pageRanges?.trim()
        ? parsePageRanges(options.pageRanges, pageCount)
        : Array.from({ length: pageCount }, (_, index) => [index + 1]);
      const entries = await Promise.all(groups.map(async (pages, index) => ({
        name: `${name}-part-${index + 1}.pdf`,
        data: await copyPages(source, pages),
      })));
      return zipResult(entries, `${name}-split.zip`);
    }
    case 'extract': {
      const selected = parsePageRanges(options.pageRanges ?? '', pageCount).flat();
      return pdfResult(await copyPages(source, selected), `${name}-extracted.pdf`);
    }
    case 'organize': {
      const order = options.pageOrder ?? source.getPageIndices().map((index) => index + 1);
      return pdfResult(await copyPages(source, order), `${name}-organized.pdf`);
    }
    case 'remove': {
      const removed = options.removePages ?? [];
      if (!removed.length) throw new Error('Select at least one page to remove.');
      validatePageNumbers(removed, pageCount);
      const keep = source.getPageIndices().map((index) => index + 1).filter((number) => !removed.includes(number));
      if (!keep.length) throw new Error('Cannot remove all pages from a PDF.');
      return pdfResult(await copyPages(source, keep), `${name}-pages-removed.pdf`);
    }
    case 'rotate': {
      const angle = options.rotation ?? 90;
      if (![90, 180, 270].includes(angle)) throw new Error('Choose a supported rotation angle.');
      const selected = options.rotationPages?.trim() ? parsePageRanges(options.rotationPages, pageCount).flat() : source.getPageIndices().map((index) => index + 1);
      if (new Set(selected).size !== selected.length) throw new Error('Select each rotation page only once.');
      const chosen = new Set(selected);
      const output = await PDFDocument.create();
      const pages = await output.copyPages(source, source.getPageIndices());
      for (const [index, page] of pages.entries()) {
        if (chosen.has(index + 1)) page.setRotation(degrees((page.getRotation().angle + angle) % 360));
        output.addPage(page);
      }
      return pdfResult(await output.save(), `${name}-rotated.pdf`);
    }
    case 'page-numbers': {
      const start = options.pageNumberStart ?? 1;
      if (!Number.isInteger(start) || start < 1) throw new Error('Starting page number must be a positive whole number.');
      const size = options.pageNumberSize ?? 12;
      if (!Number.isFinite(size) || size < 8 || size > 72) throw new Error('Page number size must be between 8 and 72 points.');
      const margin = options.pageNumberMargin ?? 24;
      if (!Number.isFinite(margin) || margin < 0 || margin > 200) throw new Error('Page number margin must be between 0 and 200 points.');
      const fontName = { helvetica: StandardFonts.Helvetica, times: StandardFonts.TimesRoman, courier: StandardFonts.Courier }[options.pageNumberFont ?? 'helvetica'];
      if (!fontName) throw new Error('Choose a supported page number font.');
      const font = await source.embedFont(fontName);
      const hex = options.pageNumberColor ?? '#2b2630';
      if (!/^#[0-9a-fA-F]{6}$/.test(hex)) throw new Error('Choose a valid page number color.');
      const color = rgb(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255);
      const position = options.pageNumberPosition ?? 'bottom-center';
      if (!['top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-center', 'bottom-right'].includes(position)) throw new Error('Choose a supported page number position.');
      const selected = options.pageNumberPages?.trim() ? parsePageRanges(options.pageNumberPages, pageCount).flat() : source.getPageIndices().map((index) => index + 1);
      if (new Set(selected).size !== selected.length) throw new Error('Select each numbered page only once.');
      selected.forEach((number, index) => {
        const page = source.getPage(number - 1);
        const label = `${options.pageNumberPrefix ?? ''}${start + index}${options.pageNumberSuffix ?? ''}`;
        requireFontCharacters(font, label);
        const width = font.widthOfTextAtSize(label, size);
        const height = font.heightAtSize(size);
        const box = page.getCropBox();
        if (width + margin * 2 > box.width || height + margin * 2 > box.height) throw new Error(`Page number does not fit on page ${number}. Reduce size or margin.`);
        const x = position.endsWith('left') ? box.x + margin : position.endsWith('right') ? box.x + box.width - margin - width : box.x + (box.width - width) / 2;
        const y = position.startsWith('top') ? box.y + box.height - margin - height : box.y + margin;
        page.drawText(label, { x, y, size, font, color });
      });
      return pdfResult(await source.save(), `${name}-numbered.pdf`);
    }
    case 'watermark': {
      const label = options.watermarkText?.trim();
      if (!label) throw new Error('Enter watermark text.');
      const opacity = options.watermarkOpacity ?? 0.3;
      if (!Number.isFinite(opacity) || opacity <= 0 || opacity > 1) throw new Error('Watermark opacity must be between 0 and 1.');
      const size = options.watermarkSize ?? 48;
      if (!Number.isFinite(size) || size < 8 || size > 120) throw new Error('Watermark font size must be between 8 and 120 points.');
      const rotation = options.watermarkRotation ?? 0;
      if (!Number.isFinite(rotation) || rotation < -180 || rotation > 180) throw new Error('Watermark angle must be between -180 and 180 degrees.');
      const fontName = { helvetica: StandardFonts.Helvetica, times: StandardFonts.TimesRoman, courier: StandardFonts.Courier }[options.watermarkFont ?? 'helvetica'];
      if (!fontName) throw new Error('Choose a supported watermark font.');
      const font = await source.embedFont(fontName);
      requireFontCharacters(font, label);
      const hex = options.watermarkColor ?? '#777777';
      if (!/^#[0-9a-fA-F]{6}$/.test(hex)) throw new Error('Choose a valid watermark color.');
      const color = rgb(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255);
      const position = options.watermarkPosition ?? 'center';
      const positions = ['top-left', 'top-center', 'top-right', 'middle-left', 'center', 'middle-right', 'bottom-left', 'bottom-center', 'bottom-right'];
      if (!positions.includes(position)) throw new Error('Choose a supported watermark position.');
      const selected = options.watermarkPages?.trim() ? parsePageRanges(options.watermarkPages, pageCount).flat() : source.getPageIndices().map((index) => index + 1);
      if (new Set(selected).size !== selected.length) throw new Error('Select each watermark page only once.');
      const radians = rotation * Math.PI / 180;
      const width = font.widthOfTextAtSize(label, size);
      const height = font.heightAtSize(size);
      const corners = [[0, 0], [width, 0], [0, height], [width, height]].map(([x, y]) => [x * Math.cos(radians) - y * Math.sin(radians), x * Math.sin(radians) + y * Math.cos(radians)]);
      const xs = corners.map(([x]) => x), ys = corners.map(([, y]) => y);
      const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
      for (const number of selected) {
        const page = source.getPage(number - 1);
        const box = page.getCropBox();
        const margin = 20;
        if (maxX - minX > box.width - margin * 2 || maxY - minY > box.height - margin * 2) throw new Error(`Watermark does not fit on page ${number}. Reduce the size or angle.`);
        const [vertical, horizontal] = position === 'center' ? ['middle', 'center'] : position.split('-');
        const targetX = horizontal === 'left' ? box.x + margin + (maxX - minX) / 2 : horizontal === 'right' ? box.x + box.width - margin - (maxX - minX) / 2 : box.x + box.width / 2;
        const targetY = vertical === 'bottom' ? box.y + margin + (maxY - minY) / 2 : vertical === 'top' ? box.y + box.height - margin - (maxY - minY) / 2 : box.y + box.height / 2;
        page.drawText(label, { x: targetX - (minX + maxX) / 2, y: targetY - (minY + maxY) / 2, size, font, opacity, rotate: degrees(rotation), color });
      }
      return pdfResult(await source.save(), `${name}-watermarked.pdf`);
    }
    case 'crop': {
      const margin = options.cropMargin ?? 0;
      const sides = options.cropMargins ?? { left: margin, right: margin, top: margin, bottom: margin };
      const values = Object.values(sides);
      if (values.some((value) => !Number.isFinite(value))) throw new Error('Crop margins must be finite numbers.');
      if (values.some((value) => value < 0)) throw new Error('Crop margins must be zero or greater.');
      const selected = options.cropPages?.trim() ? parsePageRanges(options.cropPages, pageCount).flat() : Array.from({ length: pageCount }, (_, index) => index + 1);
      if (new Set(selected).size !== selected.length) throw new Error('Select each page only once.');
      for (const number of selected) {
        const page = source.getPage(number - 1);
        const box = page.getCropBox();
        if (sides.left + sides.right >= box.width || sides.top + sides.bottom >= box.height) throw new Error(`Crop margins are too large for page ${number}.`);
        page.setCropBox(box.x + sides.left, box.y + sides.bottom, box.width - sides.left - sides.right, box.height - sides.top - sides.bottom);
      }
      return pdfResult(await source.save(), `${name}-cropped.pdf`);
    }
    case 'forms': {
      const values = options.formValues ?? {};
      const form = source.getForm();
      const font = await source.embedFont(StandardFonts.Helvetica);
      if (options.newFormFields?.length) {
        await applyNewFormFields(source, options.newFormFields, pageCount, font);
      }
      const allFields = form.getFields();
      if (!allFields.length) throw new Error('This PDF has no editable text form fields.');
      const textFields = allFields.filter((field): field is PDFTextField => field instanceof PDFTextField);
      for (const field of textFields) {
        if (Object.hasOwn(values, field.getName())) {
          requireFontCharacters(font, values[field.getName()]);
          field.setText(values[field.getName()]);
        }
      }
      form.updateFieldAppearances(font);
      return pdfResult(await source.save(), `${name}-filled.pdf`);
    }
    case 'edit':
    case 'sign': {
      const marks = options.annotations ?? [];
      const newFields = tool === 'edit' ? (options.newFormFields ?? []) : [];
      const objectEdits = tool === 'edit' ? options.textObjectEdits : undefined;
      if (objectEdits?.length) {
        if (marks.length || newFields.length) throw new Error('Save added marks and existing text changes as separate edits.');
        for (const edit of objectEdits) validatePageNumbers([edit.pageIndex + 1], pageCount);

        const nativeEdits: TextObjectEdit[] = [];
        const visualEdits: { pageIndex: number; word: VisualWordEdit }[] = [];

        for (const edit of objectEdits) {
          const targetPage = source.getPage(edit.pageIndex);
          const crop = targetPage.getCropBox();
          const rotatedOrCropped = ((targetPage.getRotation().angle % 360) + 360) % 360 !== 0 || crop.x !== 0 || crop.y !== 0;
          const canUseNative = edit.objectIndex >= 0
            && !edit.useVisualReplacement
            && !rotatedOrCropped
            && edit.replacementText.trim().length > 0
            && (!edit.wordEdits?.length || !edit.embeddedFont || hasOnlySourceChars(edit.originalText, edit.replacementText));

          if (canUseNative) {
            nativeEdits.push(edit);
          } else if (edit.wordEdits?.length) {
            for (const w of edit.wordEdits) visualEdits.push({ pageIndex: edit.pageIndex, word: w });
          } else {
            nativeEdits.push(edit);
          }
        }

        let outputBytes = new Uint8Array(await file.arrayBuffer());
        if (nativeEdits.length) {
          const { replaceTextObjectsAtIndices } = await import('./existingTextProof');
          outputBytes = new Uint8Array(await replaceTextObjectsAtIndices(outputBytes, nativeEdits, await pdfiumBinary()));
        }
        if (visualEdits.length) {
          outputBytes = new Uint8Array(await applyVisualWordEdits(outputBytes, visualEdits));
        }
        return pdfResult(outputBytes, `${name}-text-edited.pdf`);
      }
      if (!marks.length && !newFields.length) throw new Error('Add at least one mark before saving.');
      if (tool === 'sign' && marks.some((mark) => mark.kind !== 'signature')) throw new Error('Add a drawn signature to sign this PDF.');
      const helvetica = await source.embedFont(StandardFonts.Helvetica);
      const fontCache: Partial<Record<'helvetica' | 'times' | 'courier', PDFFont>> = { helvetica };
      const getFont = async (nameKey?: 'helvetica' | 'times' | 'courier') => {
        const key = nameKey ?? 'helvetica';
        if (!fontCache[key]) {
          const std = key === 'times' ? StandardFonts.TimesRoman : key === 'courier' ? StandardFonts.Courier : StandardFonts.Helvetica;
          fontCache[key] = await source.embedFont(std);
        }
        return fontCache[key]!;
      };

      for (const mark of marks) {
        validatePageNumbers([mark.page], pageCount);
        const page = source.getPage(mark.page - 1);
        const box = page.getCropBox();
        const inside = (x: number, y: number) => Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0 && x <= box.width && y <= box.height;
        if (mark.kind === 'text') {
          if (!mark.text.trim()) throw new Error('Added text cannot be empty.');
          const markFont = await getFont(mark.font);
          requireFontCharacters(markFont, mark.text);
          const size = mark.size ?? 16;
          const textW = markFont.widthOfTextAtSize(mark.text, size);
          if (!Number.isFinite(size) || size <= 0 || !inside(mark.x, mark.y) || !inside(mark.x + textW, mark.y + size)) {
            throw new Error('The text mark falls outside the visible page.');
          }
          const rot = mark.rotation ?? 0;
          const origin = rotatedBottomLeft(mark.x, mark.y, textW, size, rot);
          page.drawText(mark.text, {
            x: box.x + origin.x,
            y: box.y + origin.y,
            size,
            font: markFont,
            color: mark.color ? hexToRgb(mark.color) : undefined,
            opacity: mark.opacity,
            rotate: rot ? degrees(-rot) : undefined,
          });
        } else if (mark.kind === 'rectangle') {
          if (mark.width <= 0 || mark.height <= 0) throw new Error('Shape dimensions must be greater than zero.');
          if (!inside(mark.x, mark.y) || !inside(mark.x + mark.width, mark.y + mark.height)) throw new Error('The shape falls outside the visible page.');
          const rot = mark.rotation ?? 0;
          const origin = rotatedBottomLeft(mark.x, mark.y, mark.width, mark.height, rot);
          page.drawRectangle({
            x: box.x + origin.x,
            y: box.y + origin.y,
            width: mark.width,
            height: mark.height,
            borderWidth: mark.borderWidth ?? 2,
            borderColor: mark.color ? hexToRgb(mark.color) : undefined,
            color: mark.fillColor ? hexToRgb(mark.fillColor) : undefined,
            opacity: mark.opacity,
            borderOpacity: mark.opacity,
            rotate: rot ? degrees(-rot) : undefined,
          });
        } else if (mark.kind === 'ellipse') {
          if (mark.width <= 0 || mark.height <= 0) throw new Error('Shape dimensions must be greater than zero.');
          if (!inside(mark.x, mark.y) || !inside(mark.x + mark.width, mark.y + mark.height)) throw new Error('The shape falls outside the visible page.');
          const rot = mark.rotation ?? 0;
          page.drawEllipse({
            x: box.x + mark.x + mark.width / 2,
            y: box.y + mark.y + mark.height / 2,
            xScale: mark.width / 2,
            yScale: mark.height / 2,
            borderWidth: mark.borderWidth ?? 2,
            borderColor: mark.color ? hexToRgb(mark.color) : undefined,
            color: mark.fillColor ? hexToRgb(mark.fillColor) : undefined,
            opacity: mark.opacity,
            borderOpacity: mark.opacity,
            rotate: rot ? degrees(-rot) : undefined,
          });
        } else if (mark.kind === 'highlight') {
          if (mark.width <= 0 || mark.height <= 0) throw new Error('Highlight dimensions must be greater than zero.');
          if (!inside(mark.x, mark.y) || !inside(mark.x + mark.width, mark.y + mark.height)) throw new Error('The highlight falls outside the visible page.');
          const rot = mark.rotation ?? 0;
          const origin = rotatedBottomLeft(mark.x, mark.y, mark.width, mark.height, rot);
          page.drawRectangle({
            x: box.x + origin.x,
            y: box.y + origin.y,
            width: mark.width,
            height: mark.height,
            borderWidth: 0,
            color: hexToRgb(mark.color ?? '#facc15', '#facc15'),
            opacity: mark.opacity ?? 0.35,
            rotate: rot ? degrees(-rot) : undefined,
          });
        } else if (mark.kind === 'image') {
          const match = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(mark.dataUrl);
          if (!match) throw new Error('Choose a PNG or JPG image for the page.');
          const bytes = Uint8Array.from(atob(match[2]), (character) => character.charCodeAt(0));
          const image = match[1] === 'png' ? await source.embedPng(bytes) : await source.embedJpg(bytes);
          if (mark.width <= 0 || mark.height <= 0 || !inside(mark.x, mark.y) || !inside(mark.x + mark.width, mark.y + mark.height)) {
            throw new Error('The image falls outside the visible page.');
          }
          const rot = mark.rotation ?? 0;
          const origin = rotatedBottomLeft(mark.x, mark.y, mark.width, mark.height, rot);
          page.drawImage(image, {
            x: box.x + origin.x,
            y: box.y + origin.y,
            width: mark.width,
            height: mark.height,
            opacity: mark.opacity,
            rotate: rot ? degrees(-rot) : undefined,
          });
        } else if ('points' in mark) {
          if (mark.points.length < 2) throw new Error('Draw at least one stroke segment.');
          if (!mark.points.every((point) => inside(point.x, point.y))) throw new Error('The drawn mark falls outside the visible page.');
          const thickness = mark.thickness ?? 2;
          if (!Number.isFinite(thickness) || thickness <= 0) throw new Error('Stroke thickness must be greater than zero.');
          const lineColor = mark.color ? hexToRgb(mark.color) : undefined;
          for (let index = 1; index < mark.points.length; index++) {
            page.drawLine({
              start: { x: box.x + mark.points[index - 1].x, y: box.y + mark.points[index - 1].y },
              end: { x: box.x + mark.points[index].x, y: box.y + mark.points[index].y },
              thickness,
              color: lineColor,
              opacity: mark.opacity,
            });
          }
        }
      }
      if (newFields.length) {
        await applyNewFormFields(source, newFields, pageCount, helvetica);
        source.getForm().updateFieldAppearances(helvetica);
      }
      return pdfResult(await source.save(), `${name}-${tool === 'sign' ? 'signed' : 'edited'}.pdf`);
    }
  }
  throw new Error('This tool is not available.');
}
