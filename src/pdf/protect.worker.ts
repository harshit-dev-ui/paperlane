import { protectPdf } from './protect';

type ProtectRequest = { bytes: ArrayBuffer; name: string; password: string };

self.onmessage = async ({ data }: MessageEvent<ProtectRequest>) => {
  try {
    const file = new File([data.bytes], data.name, { type: 'application/pdf' });
    const result = await protectPdf(file, data.password);
    const bytes = await result.blob.arrayBuffer();
    self.postMessage({ bytes, filename: result.filename }, { transfer: [bytes] });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : 'Could not protect this PDF.' });
  }
};
