import type { ProtectedPdfResult } from './protect';

type ProtectResponse = { bytes: ArrayBuffer; filename: string } | { error: string };

export async function protectPdfInWorker(file: File, password: string): Promise<ProtectedPdfResult> {
  if (!password.trim()) throw new Error('Enter a password to protect this PDF.');
  const bytes = await file.arrayBuffer();
  const worker = new Worker(new URL('./protect.worker.ts', import.meta.url), { type: 'module' });
  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<ProtectResponse>) => {
      worker.terminate();
      if ('error' in data) { reject(new Error(data.error)); return; }
      resolve({ blob: new Blob([data.bytes], { type: 'application/pdf' }), filename: data.filename, mimeType: 'application/pdf' });
    };
    worker.onerror = () => { worker.terminate(); reject(new Error('Could not protect this PDF. Please try another file.')); };
    worker.postMessage({ bytes, name: file.name, password }, [bytes]);
  });
}
