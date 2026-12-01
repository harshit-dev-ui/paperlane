import { configure, encrypt } from '@arshad-shah/qpdf-wasm';
import qpdfWasmUrl from '@arshad-shah/qpdf-wasm/qpdf.wasm?url';

export interface ProtectedPdfResult {
  blob: Blob;
  filename: string;
  mimeType: 'application/pdf';
}

export async function protectPdf(file: File, password: string): Promise<ProtectedPdfResult> {
  if (!password.trim()) throw new Error('Enter a password to protect this PDF.');
  if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') throw new Error('Choose a PDF file.');

  if (typeof process === 'undefined' || !process.versions?.node) configure({ wasmUrl: qpdfWasmUrl });
  const random = new Uint8Array(32);
  crypto.getRandomValues(random);
  const ownerPassword = Array.from(random, (byte) => byte.toString(16).padStart(2, '0')).join('');
  const { bytes } = await encrypt(new Uint8Array(await file.arrayBuffer()), {
    userPassword: password,
    ownerPassword,
  });
  return {
    blob: new Blob([Uint8Array.from(bytes)], { type: 'application/pdf' }),
    filename: `${file.name.replace(/\.pdf$/i, '')}-protected.pdf`,
    mimeType: 'application/pdf',
  };
}
