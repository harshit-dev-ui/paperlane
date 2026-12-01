// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { renderPdfPage, runTool } from './api';

const rendering = vi.hoisted(() => ({ pages: 2, destroy: vi.fn(async () => {}), cleanup: vi.fn() }));

vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: { workerSrc: '' },
  getDocument: () => ({
    promise: Promise.resolve({
      get numPages() { return rendering.pages; },
      getPage: async () => ({
        getViewport: ({ scale }: { scale: number }) => ({ width: 100 * scale, height: 140 * scale }),
        render: () => ({ promise: Promise.resolve() }),
        cleanup: rendering.cleanup,
      }),
    }),
    destroy: rendering.destroy,
  }),
}));

async function mockPdf(): Promise<File> {
  const pdf = await PDFDocument.create();
  pdf.addPage([100, 140]);
  pdf.addPage([100, 140]);
  const bytes = await pdf.save();
  const file = new File([Uint8Array.from(bytes)], 'mock.pdf', { type: 'application/pdf' });
  Object.defineProperty(file, 'arrayBuffer', { value: async () => Uint8Array.from(bytes).buffer });
  return file;
}

function readBlob(blob: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

beforeEach(() => {
  rendering.pages = 2;
  rendering.destroy.mockClear();
  rendering.cleanup.mockClear();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback, type) => {
    callback(new Blob(['rendered page'], { type: type ?? 'image/png' }));
  });
});

describe('PDF page rendering and image export', () => {
  it('renders a preview and rejects an invalid page number', async () => {
    const file = await mockPdf();
    expect((await renderPdfPage(file, 1)).type).toBe('image/png');
    await expect(renderPdfPage(file, 3)).rejects.toThrow(/outside this document/);
    expect(rendering.destroy).toHaveBeenCalledTimes(2);
  });

  it('exports each page to a JPG inside a ZIP', async () => {
    const result = await runTool('pdf-to-image', [await mockPdf()], { imageFormat: 'jpg' });
    expect(result.filename).toBe('mock-images.zip');
    const zip = await JSZip.loadAsync(await readBlob(result.blob));
    expect(Object.keys(zip.files).sort()).toEqual(['mock-page-1.jpg', 'mock-page-2.jpg']);
    expect(rendering.cleanup).toHaveBeenCalledTimes(2);
    expect(rendering.destroy).toHaveBeenCalledTimes(1);
  });

  it('downloads a single page directly as PNG', async () => {
    rendering.pages = 1;
    const result = await runTool('pdf-to-image', [await mockPdf()], { imageFormat: 'png' });
    expect(result.filename).toBe('mock-page-1.png');
    expect(result.mimeType).toBe('image/png');
  });

  it('exports only selected PDF pages and rejects invalid or repeated selections', async () => {
    const file = await mockPdf();
    const single = await runTool('pdf-to-image', [file], { imageFormat: 'jpg', pageRanges: '2' });
    expect(single.filename).toBe('mock-page-2.jpg');
    expect(single.mimeType).toBe('image/jpeg');
    expect(rendering.cleanup).toHaveBeenCalledTimes(1);

    rendering.pages = 3;
    const multiple = await runTool('pdf-to-image', [file], { imageFormat: 'png', pageRanges: '1,3' });
    const zip = await JSZip.loadAsync(await readBlob(multiple.blob));
    expect(Object.keys(zip.files).sort()).toEqual(['mock-page-1.png', 'mock-page-3.png']);

    await expect(runTool('pdf-to-image', [file], { imageFormat: 'jpg', pageRanges: '4' })).rejects.toThrow(/outside this document/);
    await expect(runTool('pdf-to-image', [file], { imageFormat: 'jpg', pageRanges: '1,1' })).rejects.toThrow(/only once/);
  });
});
