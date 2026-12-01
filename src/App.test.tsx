// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { catalog, categories } from './ui/toolCatalog';

const pdfMocks = vi.hoisted(() => ({
  inspectPdf: vi.fn(async () => ({ pageCount: 3, pageSizes: [{ width: 612, height: 792 }, { width: 612, height: 792 }, { width: 612, height: 792 }] })),
  renderPdfPage: vi.fn(async () => new Blob(['preview'], { type: 'image/png' })),
  inspectFormFields: vi.fn(async () => [{ name: 'Full name', value: '', type: 'text' }]),
  inspectFormFieldWidgets: vi.fn(async () => []),
  inspectEditableWords: vi.fn(async () => [{ pageIndex: 0, objectIndex: 3, objectText: 'Alpha Beta', start: 6, end: 10, text: 'Beta', x: 100, y: 100, width: 42, height: 18 }]),
  runTool: vi.fn(async () => ({ blob: new Blob(['output'], { type: 'application/pdf' }), filename: 'result.pdf', mimeType: 'application/pdf' })),
}));

vi.mock('./pdf/api', () => ({
  ...pdfMocks,
  supportedTools: ['merge', 'split', 'extract', 'organize', 'remove', 'rotate', 'image-to-pdf', 'pdf-to-image', 'page-numbers', 'watermark', 'crop', 'forms', 'scan-to-pdf', 'edit', 'sign', 'compress', 'html-to-pdf', 'protect', 'word-to-pdf', 'powerpoint-to-pdf', 'excel-to-pdf', 'pdf-to-word', 'pdf-to-powerpoint', 'pdf-to-excel', 'pdf-to-pdfa'],
}));

beforeEach(() => {
  window.PointerEvent = window.MouseEvent as unknown as typeof PointerEvent;
  window.history.replaceState({}, '', '/');
  window.location.hash = '';
  window.scrollTo = vi.fn();
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function mockPdf(name = 'sample.pdf') {
  return new File(['%PDF-1.4 mock'], name, { type: 'application/pdf' });
}

function openTool(id: string) {
  window.location.hash = `#/tool/${id}`;
  render(<App />);
  return userEvent.setup();
}

async function uploadPdf(user: ReturnType<typeof userEvent.setup>, name = 'sample.pdf') {
  const file = mockPdf(name);
  await user.upload(screen.getByLabelText('Choose PDF files'), file);
  await within(screen.getByRole('region', { name: 'Selected files' }).querySelector('.file-list')!).findByText(name);
  return file;
}

describe('PDF workspace controls', () => {
  it('accepts local HTML and does not try to preview it as a PDF', async () => {
    const user = openTool('html-to-pdf');
    await user.upload(screen.getByLabelText('Choose HTML file'), new File(['<h1>Hello</h1>'], 'page.html', { type: 'text/html' }));
    expect(screen.getByText('Source preview is unavailable for this format. Review the generated PDF before using it.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Process HTML to PDF' }));
    expect(pdfMocks.runTool).toHaveBeenCalledWith('html-to-pdf', [expect.objectContaining({ name: 'page.html' })], {});
  });

  it('requires a password for Protect PDF and clears it with the file', async () => {
    const user = openTool('protect');
    await uploadPdf(user);
    const action = screen.getByRole('button', { name: 'Process Protect PDF' });
    expect(action.hasAttribute('disabled')).toBe(true);
    await user.type(screen.getByLabelText('Password'), 'private-passphrase');
    await user.click(action);
    expect(pdfMocks.runTool).toHaveBeenCalledWith('protect', [expect.objectContaining({ name: 'sample.pdf' })], { protectPassword: 'private-passphrase' });
    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(screen.queryByLabelText('Password')).toBeNull();
  });
  it('moves from focused upload to a page preview and settings workspace', async () => {
    const user = openTool('watermark');
    expect(screen.getByRole('heading', { name: 'Add your PDF files' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Choose your settings' })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Primary' })).toBeNull();
    expect(screen.queryByRole('contentinfo')).toBeNull();
    fireEvent.drop(screen.getByRole('button', { name: 'Choose files' }).parentElement!, { dataTransfer: { files: [new File(['image'], 'wrong.png', { type: 'image/png' })] } });
    expect(screen.getByRole('alert').textContent).toContain('Choose PDF files');
    await uploadPdf(user);
    expect(screen.getByRole('heading', { name: 'Choose your settings' })).toBeTruthy();
    const preview = screen.getByLabelText('Document preview');
    expect(within(preview).getByText('Page 1 of 3')).toBeTruthy();
    await user.click(within(preview).getByRole('button', { name: 'Next' }));
    expect(within(preview).getByText('Page 2 of 3')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(screen.queryByLabelText('Document preview')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Choose your settings' })).toBeNull();
  });

  it('clears an uploaded PDF and its preview without crashing', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Start merging PDFs' }));
    await screen.findByRole('heading', { name: 'Merge PDF' });
    await user.upload(screen.getByLabelText('Choose PDF files'), mockPdf());
    await within(screen.getByRole('region', { name: 'Selected files' }).querySelector('.file-list')!).findByText('sample.pdf');
    await waitFor(() => expect(screen.getByText('Page 1 of 3')).toBeTruthy());

    await user.click(screen.getByRole('button', { name: 'Clear all' }));

    expect(screen.getByRole('heading', { name: 'Add your PDF files' })).toBeTruthy();
    expect(screen.queryByText('sample.pdf')).toBeNull();
    expect(screen.queryByText('Page 1 of 3')).toBeNull();
  });

  it('opens every ready and planned tool card and returns to the catalog', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Start merging PDFs' }));
    await screen.findByRole('heading', { name: 'Merge PDF' });
    await user.click(within(screen.getByRole('main')).getByRole('button', { name: 'All tools' }));
    await screen.findByRole('heading', { name: 'Choose a tool' });

    for (const tool of catalog) {
      const ready = ['merge', 'split', 'extract', 'organize', 'remove', 'rotate', 'image-to-pdf', 'pdf-to-image', 'page-numbers', 'watermark', 'crop', 'forms', 'scan-to-pdf', 'edit', 'sign', 'compress', 'html-to-pdf', 'protect', 'word-to-pdf', 'powerpoint-to-pdf', 'excel-to-pdf', 'pdf-to-word', 'pdf-to-powerpoint', 'pdf-to-excel', 'pdf-to-pdfa'].includes(tool.id);
      if (!ready) await user.click(screen.getByRole('button', { name: 'Explore upcoming tools' }));
      await user.click(screen.getByRole('button', { name: `${tool.title}, ${ready ? 'ready to use' : 'planned'}` }));
      await screen.findByRole('heading', { name: tool.title, level: 1 });
      if (!ready) expect(screen.getByRole('heading', { name: 'On the roadmap' })).toBeTruthy();
      await user.click(ready
        ? within(screen.getByRole('main')).getByRole('button', { name: 'All tools' })
        : screen.getByRole('button', { name: 'Back to all tools' }));
      await screen.findByRole('heading', { name: 'Choose a tool' });
    }
  }, 30000);

  it('uses each category, search, clear filters, and the planned-tools toggle', async () => {
    const user = userEvent.setup();
    render(<App />);
    for (const category of categories) {
      await user.click(screen.getByRole('button', { name: category }));
      expect(screen.getByRole('heading', { name: category })).toBeTruthy();
    }
    await user.click(within(screen.getByRole('group', { name: 'Filter PDF tools by category' })).getByRole('button', { name: 'All tools' }));
    await user.type(screen.getByRole('searchbox', { name: 'Search PDF tools' }), 'rotate');
    expect(screen.getByRole('button', { name: 'Rotate PDF, ready to use' })).toBeTruthy();
    await user.clear(screen.getByRole('searchbox', { name: 'Search PDF tools' }));
    await user.type(screen.getByRole('searchbox', { name: 'Search PDF tools' }), 'no-match');
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByRole('button', { name: 'Merge PDF, ready to use' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Explore upcoming tools' }));
    expect(screen.getByRole('button', { name: 'Compress PDF, ready to use' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Show ready tools only' }));
    expect(screen.getByRole('button', { name: 'Compress PDF, ready to use' })).toBeTruthy();
  });

  it('shows measured savings for a compressed PDF download', async () => {
    const user = openTool('compress');
    const file = new File(['%PDF-1.4 '.padEnd(100, 'x')], 'large.pdf', { type: 'application/pdf' });
    await user.upload(screen.getByLabelText('Choose PDF files'), file);
    await user.click(await screen.findByRole('button', { name: 'Process Compress PDF' }));
    expect(pdfMocks.runTool).toHaveBeenCalledWith('compress', [file], {});
    expect(screen.getByText(/94 B smaller/)).toBeTruthy();
  });

  it('keeps tool pages focused and returns to the catalog', async () => {
    const user = openTool('rotate');
    expect(screen.queryByRole('navigation', { name: 'Primary' })).toBeNull();
    expect(screen.queryByRole('contentinfo')).toBeNull();
    await user.click(within(screen.getByRole('main')).getByRole('button', { name: 'All tools' }));
    await screen.findByRole('heading', { name: 'Choose a tool' });
  });

  it('chooses, adds, reorders, removes, and merges PDF files', async () => {
    const user = openTool('merge');
    const input = screen.getByLabelText('Choose PDF files') as HTMLInputElement;
    const click = vi.spyOn(input, 'click');
    await user.click(screen.getByRole('button', { name: 'Choose files' }));
    expect(click).toHaveBeenCalled();
    const a = mockPdf('a.pdf');
    const b = mockPdf('b.pdf');
    await user.upload(input, [a, b]);
    await within(screen.getByRole('region', { name: 'Selected files' }).querySelector('.file-list')!).findByText('a.pdf');
    await within(screen.getByRole('region', { name: 'Selected files' }).querySelector('.file-list')!).findByText('b.pdf');
    await user.click(screen.getByRole('button', { name: 'Add more files' }));
    expect(click).toHaveBeenCalledTimes(2);
    await user.click(screen.getByRole('button', { name: 'Move b.pdf up' }));
    await user.click(screen.getByRole('button', { name: 'Move b.pdf down' }));
    await user.click(screen.getByRole('button', { name: 'Move b.pdf up' }));
    await user.click(screen.getByRole('button', { name: 'Process Merge PDF' }));
    await screen.findByRole('link', { name: 'Download' });
    expect(pdfMocks.runTool).toHaveBeenCalledWith('merge', [b, a], {});
    expect(screen.getByRole('link', { name: 'Download' }).getAttribute('download')).toBe('result.pdf');
    await user.click(screen.getByRole('button', { name: 'Remove b.pdf' }));
    expect(screen.queryByText('b.pdf')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Download' })).toBeNull();
  });

  it('replaces a single PDF and clears the preview', async () => {
    const user = openTool('pdf-to-image');
    const input = screen.getByLabelText('Choose PDF files') as HTMLInputElement;
    await uploadPdf(user);
    await screen.findByText('Page 1 of 3');
    const click = vi.spyOn(input, 'click');
    await user.click(screen.getByRole('button', { name: 'Replace file' }));
    expect(click).toHaveBeenCalled();
    await user.upload(input, mockPdf('replacement.pdf'));
    await within(screen.getByRole('region', { name: 'Selected files' }).querySelector('.file-list')!).findByText('replacement.pdf');
    expect(screen.queryByText('sample.pdf')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Remove replacement.pdf' }));
    expect(screen.getByRole('heading', { name: 'Add your PDF files' })).toBeTruthy();
  });

  it.each(['split', 'extract'] as const)('validates ranges and processes %s', async (id) => {
    const user = openTool(id);
    const file = await uploadPdf(user);
    const run = screen.getByRole('button', { name: `Process ${id === 'split' ? 'Split PDF' : 'Extract pages'}` }) as HTMLButtonElement;
    expect(run.disabled).toBe(true);
    await user.type(screen.getByRole('textbox', { name: 'Page ranges' }), '4');
    expect(run.disabled).toBe(true);
    await user.clear(screen.getByRole('textbox', { name: 'Page ranges' }));
    await user.type(screen.getByRole('textbox', { name: 'Page ranges' }), '1-2,3');
    expect(run.disabled).toBe(false);
    await user.click(run);
    await screen.findByRole('link', { name: 'Download' });
    expect(pdfMocks.runTool).toHaveBeenCalledWith(id, [file], { pageRanges: '1-2,3' });
  });

  it('moves pages in the visual organizer and processes that order', async () => {
    const user = openTool('organize');
    const file = await uploadPdf(user);
    await user.click(await screen.findByRole('button', { name: 'Move page 1 later' }));
    await user.click(screen.getByRole('button', { name: 'Move page 1 earlier' }));
    await user.click(screen.getByRole('button', { name: 'Move page 1 later' }));
    await user.click(screen.getByRole('button', { name: 'Process Organize PDF' }));
    expect(pdfMocks.runTool).toHaveBeenCalledWith('organize', [file], { pageOrder: [2, 1, 3] });
    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(screen.queryByRole('button', { name: 'Move page 1 earlier' })).toBeNull();
  });

  it('marks and unmarks pages for removal and keeps one page', async () => {
    const user = openTool('remove');
    const file = await uploadPdf(user);
    const run = screen.getByRole('button', { name: 'Process Remove pages' }) as HTMLButtonElement;
    expect(run.disabled).toBe(true);
    await user.click((await screen.findAllByRole('button', { name: 'Remove page' }))[0]);
    expect(run.disabled).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Keep page' }));
    expect(run.disabled).toBe(true);
    await user.click(screen.getAllByRole('button', { name: 'Remove page' })[1]);
    await user.click(run);
    expect(pdfMocks.runTool).toHaveBeenCalledWith('remove', [file], { removePages: [2] });
  });

  it('changes rotation and exports the PDF', async () => {
    const user = openTool('rotate');
    const file = await uploadPdf(user);
    await user.click(screen.getByRole('button', { name: '180°' }));
    await user.click(screen.getByRole('button', { name: '270°' }));
    await user.click(screen.getByRole('button', { name: 'Process Rotate PDF' }));
    expect(pdfMocks.runTool).toHaveBeenCalledWith('rotate', [file], { rotation: 270, rotationPages: '' });
  });

  it('rotates only requested pages', async () => {
    const user = openTool('rotate');
    const file = await uploadPdf(user);
    await user.type(screen.getByRole('textbox', { name: 'Pages to rotate' }), '2-3');
    await user.click(screen.getByRole('button', { name: '180°' }));
    await user.click(screen.getByRole('button', { name: 'Process Rotate PDF' }));
    expect(pdfMocks.runTool).toHaveBeenCalledWith('rotate', [file], { rotation: 180, rotationPages: '2-3' });
  });

  it('switches JPG and PNG output for PDF to image', async () => {
    const user = openTool('pdf-to-image');
    const file = await uploadPdf(user);
    await user.click(screen.getByRole('button', { name: 'PNG' }));
    await user.click(screen.getByRole('button', { name: 'JPG' }));
    await user.click(screen.getByRole('button', { name: 'PNG' }));
    await user.click(screen.getByRole('button', { name: 'Process PDF to JPG' }));
    expect(pdfMocks.runTool).toHaveBeenCalledWith('pdf-to-image', [file], { imageFormat: 'png', imageWidth: 1600, imageQuality: 0.9, pageRanges: '1-3' });
  });

  it('passes custom image resolution and JPG quality to processing', async () => {
    const user = openTool('pdf-to-image');
    const file = await uploadPdf(user);
    await user.clear(screen.getByRole('spinbutton', { name: 'Output width (pixels)' }));
    await user.type(screen.getByRole('spinbutton', { name: 'Output width (pixels)' }), '2400');
    await user.clear(screen.getByRole('spinbutton', { name: 'JPG quality (percent)' }));
    await user.type(screen.getByRole('spinbutton', { name: 'JPG quality (percent)' }), '72');
    await user.click(screen.getByRole('button', { name: 'Process PDF to JPG' }));
    expect(pdfMocks.runTool).toHaveBeenCalledWith('pdf-to-image', [file], { imageFormat: 'jpg', imageWidth: 2400, imageQuality: 0.72, pageRanges: '1-3' });
  });

  it('lets a user export just one or several chosen PDF pages to images', async () => {
    const user = openTool('pdf-to-image');
    const file = await uploadPdf(user);
    const pages = await screen.findByRole('textbox', { name: 'Pages to convert' });
    expect((pages as HTMLInputElement).value).toBe('1-3');
    await user.clear(pages);
    expect((screen.getByRole('button', { name: 'Process PDF to JPG' }) as HTMLButtonElement).disabled).toBe(true);
    await user.type(pages, '2');
    await user.click(screen.getByRole('button', { name: 'Process PDF to JPG' }));
    expect(pdfMocks.runTool).toHaveBeenLastCalledWith('pdf-to-image', [file], { imageFormat: 'jpg', imageWidth: 1600, imageQuality: 0.9, pageRanges: '2' });
    await user.clear(pages);
    await user.type(pages, '1, 3');
    await user.click(screen.getByRole('button', { name: 'Process PDF to JPG' }));
    expect(pdfMocks.runTool).toHaveBeenLastCalledWith('pdf-to-image', [file], { imageFormat: 'jpg', imageWidth: 1600, imageQuality: 0.9, pageRanges: '1, 3' });
  });

  it('accepts PNG images for JPG to PDF and rejects an invalid type', async () => {
    const user = openTool('image-to-pdf');
    const image = new File(['image'], 'page.png', { type: 'image/png' });
    await user.upload(screen.getByLabelText('Choose JPG or PNG images'), image);
    await screen.findByText('page.png');
    await user.click(screen.getByRole('button', { name: 'Process JPG to PDF' }));
    expect(pdfMocks.runTool).toHaveBeenCalledWith('image-to-pdf', [image], { imagePageSize: 'original', imageOrientation: 'auto', imageFit: 'contain', imageMargin: 0 });
    fireEvent.drop(screen.getByText('or drop images here').parentElement!, { dataTransfer: { files: [mockPdf('wrong.pdf')] } });
    expect(screen.getByRole('alert').textContent).toMatch(/JPG or PNG/);
  });

  it('passes page size, orientation, margin, and fit choices to image conversion', async () => {
    const user = openTool('image-to-pdf');
    const image = new File(['image'], 'page.png', { type: 'image/png' });
    await user.upload(screen.getByLabelText('Choose JPG or PNG images'), image);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Page size' }), 'a4');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Orientation' }), 'landscape');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Fit' }), 'cover');
    await user.clear(screen.getByRole('spinbutton', { name: 'Margin (points)' }));
    await user.type(screen.getByRole('spinbutton', { name: 'Margin (points)' }), '36');
    await user.click(screen.getByRole('button', { name: 'Process JPG to PDF' }));
    expect(pdfMocks.runTool).toHaveBeenCalledWith('image-to-pdf', [image], { imagePageSize: 'a4', imageOrientation: 'landscape', imageFit: 'cover', imageMargin: 36 });
  });

  it('shows uploaded image previews and honors their order in JPG to PDF', async () => {
    const user = openTool('image-to-pdf');
    const first = new File(['first'], 'first.jpg', { type: 'image/jpeg' });
    const second = new File(['second'], 'second.png', { type: 'image/png' });
    await user.upload(screen.getByLabelText('Choose JPG or PNG images'), [first, second]);
    await screen.findByText('first.jpg');
    expect(within(screen.getByLabelText('Document preview')).getByRole('img', { name: 'Preview of first.jpg' })).toBeTruthy();
    expect(within(screen.getByLabelText('Document preview')).getByRole('img', { name: 'Preview of second.png' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Move second.png up' }));
    await user.click(screen.getByRole('button', { name: 'Process JPG to PDF' }));
    expect(pdfMocks.runTool).toHaveBeenCalledWith('image-to-pdf', [second, first], { imagePageSize: 'original', imageOrientation: 'auto', imageFit: 'contain', imageMargin: 0 });
  });

  it('shows PDF inspection and processing errors without a blank screen', async () => {
    const user = openTool('rotate');
    pdfMocks.inspectPdf.mockRejectedValueOnce(new Error('Unreadable PDF'));
    await user.upload(screen.getByLabelText('Choose PDF files'), mockPdf('broken.pdf'));
    await screen.findByText('Unreadable PDF');
    expect((screen.getByRole('button', { name: 'Process Rotate PDF' }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    await uploadPdf(user, 'good.pdf');
    pdfMocks.runTool.mockRejectedValueOnce(new Error('Processing failed'));
    await user.click(screen.getByRole('button', { name: 'Process Rotate PDF' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Processing failed/);
    expect(screen.getByRole('heading', { name: 'Rotate PDF' })).toBeTruthy();
  });

  it('adds page numbers with a chosen start and position, then clears safely', async () => {
    const user = openTool('page-numbers');
    const file = await uploadPdf(user);
    await user.clear(screen.getByRole('spinbutton', { name: 'First page number' }));
    await user.type(screen.getByRole('spinbutton', { name: 'First page number' }), '5');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Position' }), 'top-right');
    await user.type(screen.getByRole('textbox', { name: 'Prefix' }), 'Page ');
    await user.type(screen.getByRole('textbox', { name: 'Pages to number' }), '2-3');
    await user.click(screen.getByRole('button', { name: 'Process Add page numbers' }));
    await screen.findByRole('link', { name: 'Download' });
    expect(pdfMocks.runTool).toHaveBeenCalledWith('page-numbers', [file], { pageNumberStart: 5, pageNumberPosition: 'top-right', pageNumberFont: 'helvetica', pageNumberSize: 12, pageNumberColor: '#2b2630', pageNumberMargin: 24, pageNumberPages: '2-3', pageNumberPrefix: 'Page ', pageNumberSuffix: '' });
    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(screen.getByRole('heading', { name: 'Add your PDF files' })).toBeTruthy();
  });

  it('applies entered watermark text and opacity', async () => {
    const user = openTool('watermark');
    const file = await uploadPdf(user);
    expect((screen.getByRole('button', { name: 'Process Add watermark' }) as HTMLButtonElement).disabled).toBe(true);
    await user.type(screen.getByRole('textbox', { name: 'Watermark text' }), 'DRAFT');
    await user.clear(screen.getByRole('spinbutton', { name: 'Opacity percent' }));
    await user.type(screen.getByRole('spinbutton', { name: 'Opacity percent' }), '40');
    await user.click(screen.getByRole('button', { name: 'Process Add watermark' }));
    await screen.findByRole('link', { name: 'Download' });
    expect(pdfMocks.runTool).toHaveBeenCalledWith('watermark', [file], { watermarkText: 'DRAFT', watermarkOpacity: 0.4, watermarkFont: 'helvetica', watermarkSize: 48, watermarkRotation: -35, watermarkPosition: 'center', watermarkColor: '#777777', watermarkPages: '' });
  });

  it('lets the user set watermark font, size, color, angle, position, and pages', async () => {
    const user = openTool('watermark');
    const file = await uploadPdf(user);
    await user.type(screen.getByRole('textbox', { name: 'Watermark text' }), 'CONFIDENTIAL');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Font' }), 'times');
    await user.clear(screen.getByRole('spinbutton', { name: 'Font size (points)' }));
    await user.type(screen.getByRole('spinbutton', { name: 'Font size (points)' }), '24');
    await user.clear(screen.getByRole('spinbutton', { name: 'Angle (degrees)' }));
    await user.type(screen.getByRole('spinbutton', { name: 'Angle (degrees)' }), '45');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Position' }), 'top-right');
    fireEvent.change(screen.getByLabelText('Color'), { target: { value: '#cc0000' } });
    await user.type(screen.getByRole('textbox', { name: 'Pages' }), '2-3');
    await user.click(screen.getByRole('button', { name: 'Process Add watermark' }));
    expect(pdfMocks.runTool).toHaveBeenCalledWith('watermark', [file], { watermarkText: 'CONFIDENTIAL', watermarkOpacity: 0.3, watermarkFont: 'times', watermarkSize: 24, watermarkRotation: 45, watermarkPosition: 'top-right', watermarkColor: '#cc0000', watermarkPages: '2-3' });
  });

  it('validates crop margin before processing', async () => {
    const user = openTool('crop');
    const file = await uploadPdf(user);
    const margin = screen.getByRole('spinbutton', { name: 'Margin to remove from each side' });
    await user.clear(margin);
    await user.type(margin, '201');
    expect((screen.getByRole('button', { name: 'Process Crop PDF' }) as HTMLButtonElement).disabled).toBe(true);
    await user.clear(margin);
    await user.type(margin, '12');
    await user.click(screen.getByRole('button', { name: 'Process Crop PDF' }));
    await screen.findByRole('link', { name: 'Download' });
    expect(pdfMocks.runTool).toHaveBeenCalledWith('crop', [file], { cropMargin: 12, cropPages: '' });
  });

  it('passes per-side crop margins and selected pages to processing', async () => {
    const user = openTool('crop');
    const file = await uploadPdf(user);
    await user.click(screen.getByRole('checkbox', { name: 'Use different margins for each side' }));
    const top = screen.getByRole('spinbutton', { name: 'Top' });
    await user.clear(top); await user.type(top, '24');
    await user.type(screen.getByRole('textbox', { name: 'Pages to crop' }), '2');
    await user.click(screen.getByRole('button', { name: 'Process Crop PDF' }));
    expect(pdfMocks.runTool).toHaveBeenCalledWith('crop', [file], { cropMargin: 12, cropMargins: { top: 24, right: 12, bottom: 12, left: 12 }, cropPages: '2' });
  });

  it('loads and fills existing PDF text form fields', async () => {
    const user = openTool('forms');
    const file = await uploadPdf(user);
    await user.type(await screen.findByRole('textbox', { name: 'Full name' }), 'Ada Lovelace');
    await user.click(screen.getByRole('button', { name: 'Process PDF forms' }));
    await screen.findByRole('link', { name: 'Download' });
    expect(pdfMocks.inspectFormFields).toHaveBeenCalledWith(file);
    expect(pdfMocks.runTool).toHaveBeenCalledWith('forms', [file], { formValues: { 'Full name': 'Ada Lovelace' } });
    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(screen.queryByRole('textbox', { name: 'Full name' })).toBeNull();
  });

  it('uses image intake for scan to PDF and names the camera action', async () => {
    const user = openTool('scan-to-pdf');
    const image = new File(['image'], 'scan.png', { type: 'image/png' });
    await user.upload(screen.getByLabelText('Choose JPG or PNG images'), image);
    await screen.findByText('scan.png');
    expect(screen.getByRole('button', { name: 'Capture with camera' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Process Scan to PDF' }));
    await screen.findByRole('link', { name: 'Download' });
    expect(pdfMocks.runTool).toHaveBeenCalledWith('scan-to-pdf', [image], { imagePageSize: 'original', imageOrientation: 'auto', imageFit: 'contain', imageMargin: 0 });
  });

  it('creates a new fillable field when a PDF has none', async () => {
    pdfMocks.inspectFormFields.mockResolvedValueOnce([]);
    const user = openTool('forms');
    const file = await uploadPdf(user);
    await screen.findByText('No fillable text fields were found in this PDF.');
    await user.type(screen.getByRole('textbox', { name: 'New field name' }), 'Reference');
    await user.click(screen.getByRole('button', { name: 'Add field' }));
    expect(screen.getByText('Reference, page 1')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Process PDF forms' }));
    await screen.findByRole('link', { name: 'Download' });
    expect(pdfMocks.runTool).toHaveBeenCalledWith('forms', [file], {
      formValues: {},
      newFormFields: [{ name: 'Reference', page: 1, x: 48, y: 48, width: 180, height: 24 }],
    });
  });

  it('places text and a shape on the visible PDF canvas before exporting', async () => {
    const user = openTool('edit');
    const file = await uploadPdf(user);
    await user.type(screen.getByRole('textbox', { name: 'Text to add' }), 'Reviewed');
    const stage = screen.getByRole('button', { name: 'PDF editing canvas' });
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 500, height: 500, right: 500, bottom: 500, x: 0, y: 0, toJSON: () => ({}) });
    fireEvent.click(stage, { clientX: 250, clientY: 250 });
    await user.click(screen.getByRole('button', { name: 'Rectangle' }));
    fireEvent.click(stage, { clientX: 250, clientY: 250 });
    expect(screen.getByText('2 additions')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Process Edit PDF' }));
    await screen.findByRole('link', { name: 'Download' });
    expect(pdfMocks.runTool).toHaveBeenCalledWith('edit', [file], { annotations: [
      { kind: 'text', page: 1, x: 306, y: 396, text: 'Reviewed', size: 18 },
      { kind: 'rectangle', page: 1, x: 306, y: 396, width: 100, height: 60 },
    ] });
  });

  it('draws a signature on a PDF and enables export', async () => {
    const user = openTool('sign');
    const file = await uploadPdf(user);
    const stage = screen.getByRole('button', { name: 'PDF editing canvas' });
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 500, height: 500, right: 500, bottom: 500, x: 0, y: 0, toJSON: () => ({}) });
    fireEvent.pointerDown(stage, { clientX: 100, clientY: 100, buttons: 1 });
    fireEvent.pointerMove(stage, { clientX: 150, clientY: 150, buttons: 1 });
    fireEvent.pointerUp(stage, { clientX: 200, clientY: 200 });
    expect(screen.getByText('1 addition')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Process Sign PDF' }));
    await screen.findByRole('link', { name: 'Download' });
    expect(pdfMocks.runTool).toHaveBeenCalledWith('sign', [file], { annotations: [{ kind: 'signature', page: 1, points: [{ x: 122, y: 634 }, { x: 184, y: 554 }, { x: 245, y: 475 }], thickness: 2 }] });
  });

  it('prevents native page dragging and draws from the preview image', async () => {
    const user = openTool('sign');
    const file = await uploadPdf(user);
    const stage = screen.getByRole('button', { name: 'PDF editing canvas' });
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 500, height: 500, right: 500, bottom: 500, x: 0, y: 0, toJSON: () => ({}) });
    const preview = await screen.findByRole('img', { name: 'Page 1 preview' }) as HTMLImageElement;
    expect(preview.draggable).toBe(false);
    expect(fireEvent.dragStart(preview)).toBe(false);
    expect(fireEvent.doubleClick(preview)).toBe(false);
    expect(fireEvent.pointerDown(preview, { pointerId: 7, clientX: 100, clientY: 100, buttons: 1 })).toBe(false);
    fireEvent.pointerMove(preview, { pointerId: 7, clientX: 150, clientY: 150, buttons: 1 });
    fireEvent.pointerUp(preview, { pointerId: 7, clientX: 200, clientY: 200 });
    await user.click(screen.getByRole('button', { name: 'Process Sign PDF' }));
    expect(pdfMocks.runTool).toHaveBeenCalledWith('sign', [file], { annotations: [expect.objectContaining({ kind: 'signature' })] });
  });

  it('does not save a stray signature when double-clicking without drawing', async () => {
    const user = openTool('sign');
    await uploadPdf(user);
    const stage = screen.getByRole('button', { name: 'PDF editing canvas' });
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 500, height: 500, right: 500, bottom: 500, x: 0, y: 0, toJSON: () => ({}) });
    for (let click = 0; click < 2; click++) {
      fireEvent.pointerDown(stage, { pointerId: click + 1, clientX: 100, clientY: 100, buttons: 1 });
      fireEvent.pointerUp(stage, { pointerId: click + 1, clientX: 100, clientY: 100 });
    }
    expect((screen.getByRole('button', { name: 'Process Sign PDF' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('0 additions')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Process Sign PDF' }));
    expect(pdfMocks.runTool).not.toHaveBeenCalled();
  });

  it('places an image and a freehand mark, then undoes the last mark', async () => {
    const user = openTool('edit');
    await uploadPdf(user);
    const stage = screen.getByRole('button', { name: 'PDF editing canvas' });
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 500, height: 500, right: 500, bottom: 500, x: 0, y: 0, toJSON: () => ({}) });
    await user.click(screen.getByRole('button', { name: 'Image' }));
    await user.upload(screen.getByLabelText('Choose image to add'), new File(['image'], 'logo.png', { type: 'image/png' }));
    await screen.findByRole('button', { name: 'Replace selected image' });
    fireEvent.click(stage, { clientX: 150, clientY: 200 });
    await user.click(screen.getByRole('button', { name: 'Draw' }));
    fireEvent.pointerDown(stage, { clientX: 100, clientY: 100, buttons: 1 });
    fireEvent.pointerMove(stage, { clientX: 150, clientY: 150, buttons: 1 });
    fireEvent.pointerUp(stage, { clientX: 200, clientY: 200 });
    expect(screen.getByText('2 additions')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Undo last' }));
    expect(screen.getByText('1 addition')).toBeTruthy();
  });

  it('explains when a page has no directly editable text', async () => {
    pdfMocks.inspectEditableWords.mockResolvedValueOnce([]);
    const user = openTool('edit');
    await uploadPdf(user);
    await user.click(screen.getByRole('button', { name: 'Edit existing text' }));
    expect(await screen.findByText(/No editable text was found/i)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Process Edit PDF' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('edits a clicked existing word in place and saves that page object', async () => {
    const user = openTool('edit');
    const file = await uploadPdf(user);
    await user.click(screen.getByRole('button', { name: 'Edit existing text' }));
    const word = await screen.findByRole('button', { name: 'Edit word Beta' });
    await user.click(word);
    expect(screen.getByRole('textbox', { name: 'Edit selected word' })).toBeTruthy();
    await user.keyboard('{backspace}Gamma{enter}');
    expect(screen.getByRole('button', { name: 'Edit word Gamma' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Process Edit PDF' }));
    expect(pdfMocks.runTool).toHaveBeenCalledWith('edit', [file], { annotations: [], textObjectEdits: [{
      pageIndex: 0, objectIndex: 3, originalText: 'Alpha Beta', replacementText: 'Alpha Gamma',
    }] });
  });

  it('accepts accented text in the on-page word editor', async () => {
    pdfMocks.inspectEditableWords.mockResolvedValueOnce([{ pageIndex: 0, objectIndex: 3, objectText: 'Café résumé', start: 5, end: 11, text: 'résumé', x: 100, y: 100, width: 60, height: 18 }]);
    const user = openTool('edit');
    const file = await uploadPdf(user);
    await user.click(screen.getByRole('button', { name: 'Edit existing text' }));
    await user.click(await screen.findByRole('button', { name: 'Edit word résumé' }));
    await user.keyboard('{backspace}école{enter}');
    expect(screen.getByRole('button', { name: 'Edit word école' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Process Edit PDF' }));
    expect(pdfMocks.runTool).toHaveBeenCalledWith('edit', [file], { annotations: [], textObjectEdits: [{ pageIndex: 0, objectIndex: 3, originalText: 'Café résumé', replacementText: 'Café école' }] });
  });

  it('keeps shapes inside the page and runs text replacement separately from added marks', async () => {
    const user = openTool('edit');
    const file = await uploadPdf(user);
    const stage = screen.getByRole('button', { name: 'PDF editing canvas' });
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 500, height: 500, right: 500, bottom: 500, x: 0, y: 0, toJSON: () => ({}) });
    await user.click(screen.getByRole('button', { name: 'Rectangle' }));
    fireEvent.click(stage, { clientX: 498, clientY: 2 });
    await user.click(screen.getByRole('button', { name: 'Edit existing text' }));
    await user.click(await screen.findByRole('button', { name: 'Edit word Beta' }));
    await user.keyboard('{backspace}Gamma{enter}');
    await user.click(screen.getByRole('button', { name: 'Process Edit PDF' }));
    await screen.findByRole('link', { name: 'Download' });
    expect(pdfMocks.runTool).toHaveBeenCalledWith('edit', [file], { annotations: [], textObjectEdits: [{ pageIndex: 0, objectIndex: 3, originalText: 'Alpha Beta', replacementText: 'Alpha Gamma' }] });
    await user.click(screen.getByRole('button', { name: 'Rectangle' }));
    await user.click(screen.getByRole('button', { name: 'Process Edit PDF' }));
    expect(pdfMocks.runTool).toHaveBeenLastCalledWith('edit', [file], { annotations: [{ kind: 'rectangle', page: 1, x: 512, y: 732, width: 100, height: 60 }] });
  });

  it('lets a user click first, type text on the page, and save it', async () => {
    const user = openTool('edit');
    const file = await uploadPdf(user);
    const stage = screen.getByRole('button', { name: 'PDF editing canvas' });
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 500, height: 500, right: 500, bottom: 500, x: 0, y: 0, toJSON: () => ({}) });
    fireEvent.click(stage, { clientX: 200, clientY: 150 });
    const inline = await screen.findByRole('textbox', { name: 'Text on page' });
    await user.type(inline, 'Placed here{enter}');
    expect(screen.getByText('Placed here')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Process Edit PDF' }));
    expect(pdfMocks.runTool).toHaveBeenCalledWith('edit', [file], { annotations: [expect.objectContaining({ kind: 'text', page: 1, text: 'Placed here' })] });
  });

  it('places a new form field at a chosen point on the PDF page', async () => {
    pdfMocks.inspectFormFields.mockResolvedValueOnce([]);
    const user = openTool('forms');
    const file = await uploadPdf(user);
    await screen.findByText('No fillable text fields were found in this PDF.');
    await user.type(screen.getByRole('textbox', { name: 'New field name' }), 'Reference');
    const stage = screen.getByRole('button', { name: 'PDF form canvas' });
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 500, height: 500, right: 500, bottom: 500, x: 0, y: 0, toJSON: () => ({}) });
    fireEvent.click(stage, { clientX: 350, clientY: 300 });
    expect(screen.getByText('Reference, page 1')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Process PDF forms' }));
    expect(pdfMocks.runTool).toHaveBeenCalledWith('forms', [file], {
      formValues: {},
      newFormFields: [expect.objectContaining({ name: 'Reference', page: 1, x: 428, y: 317 })],
    });
  });

  it('moves an added text mark by choosing a new point', async () => {
    const user = openTool('edit');
    const file = await uploadPdf(user);
    await user.type(screen.getByRole('textbox', { name: 'Text to add' }), 'Move me');
    const stage = screen.getByRole('button', { name: 'PDF editing canvas' });
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 500, height: 500, right: 500, bottom: 500, x: 0, y: 0, toJSON: () => ({}) });
    fireEvent.click(stage, { clientX: 100, clientY: 100 });
    await user.click(screen.getByRole('button', { name: 'Move addition 1' }));
    fireEvent.click(stage, { clientX: 300, clientY: 250 });
    await user.click(screen.getByRole('button', { name: 'Process Edit PDF' }));
    expect(pdfMocks.runTool).toHaveBeenCalledWith('edit', [file], { annotations: [expect.objectContaining({ kind: 'text', x: 367, y: 396 })] });
  });

  it('moves a new form field after placing it', async () => {
    pdfMocks.inspectFormFields.mockResolvedValueOnce([]);
    const user = openTool('forms');
    const file = await uploadPdf(user);
    await screen.findByText('No fillable text fields were found in this PDF.');
    await user.type(screen.getByRole('textbox', { name: 'New field name' }), 'Reference');
    const stage = screen.getByRole('button', { name: 'PDF form canvas' });
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 500, height: 500, right: 500, bottom: 500, x: 0, y: 0, toJSON: () => ({}) });
    fireEvent.click(stage, { clientX: 100, clientY: 100 });
    await user.click(screen.getByRole('button', { name: 'Move field Reference' }));
    fireEvent.click(stage, { clientX: 300, clientY: 250 });
    await user.click(screen.getByRole('button', { name: 'Process PDF forms' }));
    expect(pdfMocks.runTool).toHaveBeenCalledWith('forms', [file], {
      formValues: {}, newFormFields: [expect.objectContaining({ name: 'Reference', x: 367, y: 396 })],
    });
  });

  it('resets the form page when replacing a longer PDF', async () => {
    pdfMocks.inspectPdf.mockResolvedValueOnce({ pageCount: 3, pageSizes: Array(3).fill({ width: 612, height: 792 }) });
    pdfMocks.inspectPdf.mockResolvedValueOnce({ pageCount: 1, pageSizes: [{ width: 612, height: 792 }] });
    const user = openTool('forms');
    await uploadPdf(user, 'long.pdf');
    await user.click(await screen.findByRole('button', { name: 'Next page' }));
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByText('Page 3 of 3')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    await uploadPdf(user, 'short.pdf');
    expect(await screen.findByText('Page 1 of 1')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'PDF form canvas' })).toBeTruthy();
  });

  it('clears unfinished on-page text with the PDF', async () => {
    const user = openTool('edit');
    await uploadPdf(user);
    const stage = screen.getByRole('button', { name: 'PDF editing canvas' });
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 500, height: 500, right: 500, bottom: 500, x: 0, y: 0, toJSON: () => ({}) });
    fireEvent.click(stage, { clientX: 200, clientY: 150 });
    await user.type(await screen.findByRole('textbox', { name: 'Text on page' }), 'Draft');
    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(screen.queryByRole('textbox', { name: 'Text on page' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Add your PDF files' })).toBeTruthy();
  });

  it('shows live watermark, page numbers, and crop overlays and toggles original comparison', async () => {
    const user = openTool('watermark');
    await uploadPdf(user);
    await user.type(screen.getByRole('textbox', { name: 'Watermark text' }), 'CONFIDENTIAL');
    const preview = screen.getByLabelText('Document preview');
    expect(within(preview).getByText('CONFIDENTIAL')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Original' }));
    expect(within(preview).queryByText('CONFIDENTIAL')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Live preview' }));
    expect(within(preview).getByText('CONFIDENTIAL')).toBeTruthy();
  });

  it('shows live page number and crop dimensions on the document stage', async () => {
    const user = openTool('page-numbers');
    await uploadPdf(user);
    await user.type(screen.getByRole('textbox', { name: 'Prefix' }), 'P-');
    const preview = screen.getByLabelText('Document preview');
    expect(within(preview).getByText('P-1')).toBeTruthy();
    await user.click(within(preview).getByRole('button', { name: 'Next' }));
    expect(within(preview).getByText('P-2')).toBeTruthy();

    cleanup();
    const cropUser = openTool('crop');
    await uploadPdf(cropUser);
    expect(within(screen.getByLabelText('Document preview')).getByText(/Kept area: 588 × 768 pt/)).toBeTruthy();
  });

  it('supports undo, redo, and removing individual marks in the PDF editor', async () => {
    const user = openTool('edit');
    await uploadPdf(user);
    const stage = screen.getByRole('button', { name: 'PDF editing canvas' });
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 500, height: 500, right: 500, bottom: 500, x: 0, y: 0, toJSON: () => ({}) });
    await user.type(screen.getByRole('textbox', { name: 'Text to add' }), 'Stamp');
    fireEvent.click(stage, { clientX: 200, clientY: 200 });
    expect(screen.getByText('1 addition')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Undo last' }));
    expect(screen.getByText('0 additions')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Redo last' }));
    expect(screen.getByText('1 addition')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Remove addition 1' }));
    expect(screen.getByText('0 additions')).toBeTruthy();
  });

  it('switches to Applied output after processing and supports handing off to another tool', async () => {
    const user = openTool('rotate');
    await uploadPdf(user);
    await user.click(screen.getByRole('button', { name: 'Process Rotate PDF' }));
    await screen.findByRole('link', { name: 'Download' });
    expect(screen.getByRole('button', { name: 'Applied output' }).getAttribute('aria-pressed')).toBe('true');
    await user.click(screen.getByRole('button', { name: 'Edit PDF' }));
    await screen.findByRole('heading', { name: 'Edit PDF', level: 1 });
    expect(await screen.findByRole('button', { name: 'PDF editing canvas' })).toBeTruthy();
  });

  it('inserts a rotatable, resizable field inside Edit PDF and allows configuring its type and dimensions', async () => {
    const user = openTool('edit');
    const file = await uploadPdf(user);
    await user.click(screen.getByRole('button', { name: 'Insert field' }));
    const stage = screen.getByRole('button', { name: 'PDF editing canvas' });
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 500, height: 500, right: 500, bottom: 500, x: 0, y: 0, toJSON: () => ({}) });
    await user.type(screen.getByRole('textbox', { name: 'New field name' }), 'SignatureDate');
    fireEvent.click(stage, { clientX: 200, clientY: 200 });
    expect(screen.getByText('Selected field: SignatureDate')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: '90°' }));
    const widthInput = screen.getByRole('spinbutton', { name: 'Width (pt)' });
    await user.clear(widthInput);
    await user.type(widthInput, '220');
    await user.click(screen.getByRole('button', { name: 'Process Edit PDF' }));
    expect(pdfMocks.runTool).toHaveBeenCalledWith('edit', [file], {
      annotations: [],
      newFormFields: [expect.objectContaining({ name: 'SignatureDate', width: 220, rotation: 90 })],
    });
  });

  it('places highlight and ellipse marks and lets users transform them in Select mode', async () => {
    const user = openTool('edit');
    const file = await uploadPdf(user);
    const stage = screen.getByRole('button', { name: 'PDF editing canvas' });
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 500, height: 500, right: 500, bottom: 500, x: 0, y: 0, toJSON: () => ({}) });
    await user.click(screen.getByRole('button', { name: 'Highlight' }));
    fireEvent.click(stage, { clientX: 150, clientY: 150 });
    await user.click(screen.getByRole('button', { name: 'Ellipse' }));
    fireEvent.click(stage, { clientX: 250, clientY: 250 });
    expect(screen.getByText('2 additions')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Select' }));
    await user.click(screen.getByRole('button', { name: '+90°' }));
    await user.click(screen.getByRole('button', { name: 'Process Edit PDF' }));
    expect(pdfMocks.runTool).toHaveBeenCalledWith('edit', [file], {
      annotations: [
        expect.objectContaining({ kind: 'highlight', page: 1 }),
        expect.objectContaining({ kind: 'ellipse', page: 1, rotation: 90 }),
      ],
    });
  });

  it('supports draggable, resizable, rotatable checkbox and dropdown fields in PDF forms', async () => {
    pdfMocks.inspectFormFields.mockResolvedValueOnce([]);
    const user = openTool('forms');
    const file = await uploadPdf(user);
    await screen.findByText('No fillable text fields were found in this PDF.');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Field type' }), 'checkbox');
    await user.type(screen.getByRole('textbox', { name: 'New field name' }), 'Consent');
    await user.click(screen.getByRole('button', { name: 'Add field' }));
    expect(screen.getByText('Selected field: Consent')).toBeTruthy();
    await user.click(screen.getByRole('checkbox', { name: 'Checked by default' }));
    await user.click(screen.getByRole('button', { name: '180°' }));
    await user.click(screen.getByRole('button', { name: 'Process PDF forms' }));
    expect(pdfMocks.runTool).toHaveBeenCalledWith('forms', [file], {
      formValues: {},
      newFormFields: [expect.objectContaining({ name: 'Consent', fieldType: 'checkbox', checked: true, rotation: 180 })],
    });
  });

  it('opens Convert PDF and All PDF tools mega-dropdowns and navigates via header', async () => {
    const user = userEvent.setup();
    render(<App />);

    const convertBtn = screen.getByRole('button', { name: /Convert PDF/i });
    await user.click(convertBtn);
    const convertRegion = screen.getByRole('region', { name: 'Convert PDF tools' });
    expect(within(convertRegion).getByRole('button', { name: 'PDF to JPG' })).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Convert PDF tools' })).toBeNull();

    const allBtn = screen.getByRole('button', { name: /All PDF tools/i });
    await user.click(allBtn);
    const allRegion = screen.getByRole('region', { name: 'All PDF tools menu' });
    for (const category of categories) {
      expect(within(allRegion).getByText(category, { selector: '.mega-col-title' })).toBeTruthy();
    }
    await user.click(within(allRegion).getByRole('button', { name: 'Compress PDF' }));
    expect(await screen.findByRole('heading', { name: 'Compress PDF', level: 1 })).toBeTruthy();
    expect(window.location.pathname).toBe('/tool/compress');
    expect(document.title).toContain('Compress PDF');
    expect(document.querySelector('meta[name="description"]')?.getAttribute('content')).toContain('lossless compression');
  });
});
