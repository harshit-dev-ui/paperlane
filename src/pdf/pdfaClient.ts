import type { PdfaResult } from './pdfa';

type PdfaResponse = { bytes: ArrayBuffer; filename: string } | { error: string };

export async function convertPdfToPdfaInWorker(file: File): Promise<PdfaResult> {
  const bytes = await file.arrayBuffer();
  const worker = new Worker(new URL('./pdfa.worker.ts', import.meta.url), { type: 'module' });
  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<PdfaResponse>) => {
      worker.terminate();
      if ('error' in data) { reject(new Error(data.error)); return; }
      resolve({ blob: new Blob([data.bytes], { type: 'application/pdf' }), filename: data.filename, mimeType: 'application/pdf' });
    };
    worker.onerror = () => { worker.terminate(); reject(new Error('Could not convert this PDF to PDF/A.')); };
    worker.postMessage({ bytes, name: file.name }, [bytes]);
  });
}
