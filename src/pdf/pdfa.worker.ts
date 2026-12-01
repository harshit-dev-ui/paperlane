import { convertPdfToPdfa } from './pdfa';

self.onmessage = async ({ data }: MessageEvent<{ bytes: ArrayBuffer; name: string }>) => {
  try {
    const file = new File([data.bytes], data.name, { type: 'application/pdf' });
    const result = await convertPdfToPdfa(file);
    const bytes = await result.blob.arrayBuffer();
    self.postMessage({ bytes, filename: result.filename }, { transfer: [bytes] });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : 'Could not convert this PDF to PDF/A.' });
  }
};
