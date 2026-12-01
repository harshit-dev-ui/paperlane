import { initWGhostscript } from '@wasmedia/wghostscript';

export type PdfaResult = { blob: Blob; filename: string; mimeType: 'application/pdf' };

export async function convertPdfToPdfa(file: File): Promise<PdfaResult> {
  if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') throw new Error('Choose a PDF file.');
  if (file.size > 50_000_000) throw new Error('Choose a PDF smaller than 50 MB for PDF/A conversion.');
  const wasmPath = typeof location === 'undefined' ? undefined : new URL(`${import.meta.env.BASE_URL}ghostscript/wghostscript.js`, location.origin).href;
  const gs = await initWGhostscript(wasmPath ? { wasmPath } : undefined);
  const bytes = await gs.ops.convertPdf(new Uint8Array(await file.arrayBuffer()), { target: 'PDF/A-2b' });
  return {
    blob: new Blob([Uint8Array.from(bytes)], { type: 'application/pdf' }),
    filename: `${file.name.replace(/\.pdf$/i, '')}-pdfa.pdf`,
    mimeType: 'application/pdf',
  };
}
