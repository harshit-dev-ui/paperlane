import { init } from '@embedpdf/pdfium';

export type EditableWord = {
  pageIndex: number;
  objectIndex: number;
  objectText: string;
  start: number;
  end: number;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type TextObjectEdit = {
  pageIndex: number;
  objectIndex: number;
  originalText: string;
  replacementText: string;
};

async function openPdfium(source: Uint8Array, wasmBinary: Uint8Array) {
  const pdfium = await init({ wasmBinary: wasmBinary.buffer.slice(wasmBinary.byteOffset, wasmBinary.byteOffset + wasmBinary.byteLength) } as Parameters<typeof init>[0]);
  pdfium.PDFiumExt_Init();
  const memory = pdfium.pdfium.wasmExports;
  const heap = () => (pdfium.pdfium as unknown as { HEAPU8: Uint8Array }).HEAPU8;
  const sourcePointer = memory.malloc(source.length);
  heap().set(source, sourcePointer);
  const document = pdfium.FPDF_LoadMemDocument(sourcePointer, source.length, '');
  if (!document) {
    memory.free(sourcePointer);
    throw new Error(`PDFium could not open the PDF (${pdfium.FPDF_GetLastError()}).`);
  }
  return { pdfium, memory, heap, document, close: () => { pdfium.FPDF_CloseDocument(document); memory.free(sourcePointer); } };
}

function objectText(pdfium: Awaited<ReturnType<typeof openPdfium>>['pdfium'], memory: Awaited<ReturnType<typeof openPdfium>>['memory'], heap: () => Uint8Array, object: number, textPage: number): string {
  const bytes = pdfium.FPDFTextObj_GetText(object, textPage, 0, 0);
  if (!bytes) return '';
  const pointer = memory.malloc(bytes);
  try {
    pdfium.FPDFTextObj_GetText(object, textPage, pointer, bytes);
    return new TextDecoder('utf-16le').decode(heap().slice(pointer, pointer + bytes)).replace(/\0$/, '');
  } finally { memory.free(pointer); }
}

export async function listEditableWords(source: Uint8Array, pageIndex: number, wasmBinary: Uint8Array): Promise<EditableWord[]> {
  const { pdfium, memory, heap, document, close } = await openPdfium(source, wasmBinary);
  try {
    const page = pdfium.FPDF_LoadPage(document, pageIndex);
    if (!page) throw new Error('Could not open this PDF page for text editing.');
    try {
      const textPage = pdfium.FPDFText_LoadPage(page);
      if (!textPage) throw new Error('Could not read text on this PDF page.');
      try {
        const objectIndices = new Map<number, number>();
        for (let index = 0; index < pdfium.FPDFPage_CountObjects(page); index++) {
          const object = pdfium.FPDFPage_GetObject(page, index);
          if (pdfium.FPDFPageObj_GetType(object) === 1) objectIndices.set(object, index);
        }
        const boundsPointer = memory.malloc(32);
        const chars = new Map<number, { text: string; box: { x: number; y: number; right: number; top: number } | null }[]>();
        try {
          for (let index = 0; index < pdfium.FPDFText_CountChars(textPage); index++) {
            const object = pdfium.FPDFText_GetTextObject(textPage, index);
            if (!objectIndices.has(object)) continue;
            const codePoint = pdfium.FPDFText_GetUnicode(textPage, index);
            if (!codePoint || codePoint > 0x10ffff) continue;
            const found = pdfium.FPDFText_GetCharBox(textPage, index, boundsPointer, boundsPointer + 8, boundsPointer + 16, boundsPointer + 24);
            const floats = new Float64Array(heap().buffer, boundsPointer, 4);
            const box = found ? { x: floats[0], right: floats[1], y: floats[2], top: floats[3] } : null;
            const list = chars.get(object) ?? [];
            list.push({ text: String.fromCodePoint(codePoint), box });
            chars.set(object, list);
          }
        } finally { memory.free(boundsPointer); }
        const words: EditableWord[] = [];
        for (const [object, list] of chars) {
          const text = objectText(pdfium, memory, heap, object, textPage);
          if (!text || list.map((char) => char.text).join('') !== text) continue;
          for (const match of text.matchAll(/[\p{L}\p{M}\p{N}]+(?:['’\-\u2010-\u2015][\p{L}\p{M}\p{N}]+)*|[^\s]/gu)) {
            const start = match.index;
            const end = start + match[0].length;
            const firstCharacter = Array.from(text.slice(0, start)).length;
            const characterCount = Array.from(match[0]).length;
            const boxes = list.slice(firstCharacter, firstCharacter + characterCount).map((char) => char.box);
            if (boxes.some((box) => !box)) continue;
            const left = Math.min(...boxes.map((box) => box!.x));
            const right = Math.max(...boxes.map((box) => box!.right));
            const bottom = Math.min(...boxes.map((box) => box!.y));
            const top = Math.max(...boxes.map((box) => box!.top));
            if (![left, right, bottom, top].every(Number.isFinite) || right <= left || top <= bottom) continue;
            words.push({ pageIndex, objectIndex: objectIndices.get(object)!, objectText: text, start, end, text: match[0], x: left, y: bottom, width: right - left, height: top - bottom });
          }
        }
        return words;
      } finally { pdfium.FPDFText_ClosePage(textPage); }
    } finally { pdfium.FPDF_ClosePage(page); }
  } finally { close(); }
}

export async function replaceTextObjectsAtIndices(source: Uint8Array, edits: TextObjectEdit[], wasmBinary: Uint8Array): Promise<Uint8Array> {
  if (!edits.length) throw new Error('Select a word to edit.');
  const { pdfium, memory, heap, document, close } = await openPdfium(source, wasmBinary);
  try {
    for (const edit of edits) {
      if (!Number.isInteger(edit.pageIndex) || edit.pageIndex < 0 || !Number.isInteger(edit.objectIndex) || edit.objectIndex < 0 || !edit.replacementText || /[\u0000-\u001f\u007f]/.test(edit.replacementText)) {
        throw new Error('This text change is not supported. Use visible text characters.');
      }
      const page = pdfium.FPDF_LoadPage(document, edit.pageIndex);
      if (!page) throw new Error('Could not open the selected page.');
      try {
        const object = pdfium.FPDFPage_GetObject(page, edit.objectIndex);
        if (!object || pdfium.FPDFPageObj_GetType(object) !== 1) throw new Error('The selected text is no longer available.');
        const textPage = pdfium.FPDFText_LoadPage(page);
        if (!textPage) throw new Error('Could not read selected text.');
        try {
          if (objectText(pdfium, memory, heap, object, textPage) !== edit.originalText) throw new Error('The selected text changed. Select it again.');
          const pointer = memory.malloc((edit.replacementText.length + 1) * 2);
          try {
            pdfium.pdfium.stringToUTF16(edit.replacementText, pointer, (edit.replacementText.length + 1) * 2);
            if (!pdfium.FPDFText_SetText(object, pointer)) throw new Error('This PDF font cannot accept the new text.');
          } finally { memory.free(pointer); }
          if (!pdfium.FPDFPage_GenerateContent(page)) throw new Error('Could not rebuild the edited page.');
        } finally { pdfium.FPDFText_ClosePage(textPage); }
      } finally { pdfium.FPDF_ClosePage(page); }
    }
    const writer = pdfium.PDFiumExt_OpenFileWriter();
    if (!writer) throw new Error('Could not start saving the edited PDF.');
    try {
      if (!pdfium.PDFiumExt_SaveAsCopy(document, writer)) throw new Error('Could not save the edited PDF.');
      const size = pdfium.PDFiumExt_GetFileWriterSize(writer);
      const pointer = memory.malloc(size);
      try {
        if (pdfium.PDFiumExt_GetFileWriterData(writer, pointer, size) !== size) throw new Error('Could not copy the edited PDF.');
        return heap().slice(pointer, pointer + size);
      } finally { memory.free(pointer); }
    } finally { pdfium.PDFiumExt_CloseFileWriter(writer); }
  } finally { close(); }
}
