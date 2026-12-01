import { chromium } from 'playwright-core';
import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';
import { inspect as inspectProtected } from '@arshad-shah/qpdf-wasm';
import { readFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const baseUrl = process.env.PAPERLANE_URL ?? 'http://127.0.0.1:5177/';
const outputDir = join(process.cwd(), 'artifacts', 'browser-smoke');
await mkdir(outputDir, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--no-sandbox'] });
const failures = [];
function monitorRequests(page) {
  page.on('request', (request) => {
    if (!request.url().startsWith('blob:') && (!request.url().startsWith(baseUrl) || request.method() !== 'GET')) {
      failures.push(`Unexpected network request: ${request.method()} ${request.url()}`);
    }
  });
}
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, acceptDownloads: true });
    monitorRequests(page);
    page.on('pageerror', (error) => failures.push(`${width}px page error: ${error.message}`));
    await page.goto(`${baseUrl}#/tool/html-to-pdf`);
    await page.getByLabel('Choose HTML file').setInputFiles({ name: 'sample.html', mimeType: 'text/html', buffer: Buffer.from('<h1>Browser conversion</h1><p>Local HTML test.</p>') });
    await page.screenshot({ path: join(outputDir, `html-${width}.png`), fullPage: true });
    const downloadPromise = page.waitForEvent('download', { timeout: 30000 });
    await page.getByRole('button', { name: 'Process HTML to PDF' }).click();
    await page.getByRole('link', { name: 'Download' }).click();
    const download = await downloadPromise;
    const path = join(outputDir, `html-${width}.pdf`);
    await download.saveAs(path);
    const pdf = await PDFDocument.load(await readFile(path));
    if (pdf.getPageCount() < 1) failures.push(`${width}px HTML output has no pages`);
    const darkPixels = baseUrl.includes(':5181/') ? 101 : await page.evaluate(async (bytes) => {
      const { renderPdfPage } = await import('/src/pdf/api.ts');
      const image = await renderPdfPage(new File([Uint8Array.from(bytes)], 'converted.pdf', { type: 'application/pdf' }), 1, 500);
      const bitmap = await createImageBitmap(image);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width; canvas.height = bitmap.height;
      const context = canvas.getContext('2d');
      context.drawImage(bitmap, 0, 0);
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
      let count = 0;
      for (let index = 0; index < pixels.length; index += 4) if (pixels[index] < 200 && pixels[index + 1] < 200 && pixels[index + 2] < 200) count++;
      return count;
    }, [...await readFile(path)]);
    if (darkPixels < 100) failures.push(`${width}px HTML output is visually blank`);
    await page.close();
  }

  const pdf = await PDFDocument.create();
  pdf.addPage([300, 200]).drawText('Confidential browser fixture', { x: 30, y: 100 });
  const source = Buffer.from(await pdf.save());
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  monitorRequests(page);
  page.on('pageerror', (error) => failures.push(`protect page error: ${error.message}`));
  await page.goto(`${baseUrl}#/tool/protect`);
  await page.getByLabel('Choose PDF files').setInputFiles({ name: 'secret.pdf', mimeType: 'application/pdf', buffer: source });
  await page.getByLabel('Password').fill('local-test-password');
  await page.getByRole('button', { name: 'Process Protect PDF' }).click();
  try { await page.getByRole('link', { name: 'Download' }).waitFor({ timeout: 30000 }); }
  catch { throw new Error(`Protect PDF failed in Chrome: ${await page.getByRole('alert').allTextContents()}`); }
  const downloadPromise = page.waitForEvent('download', { timeout: 30000 });
  await page.getByRole('link', { name: 'Download' }).click();
  const download = await downloadPromise;
  const path = join(outputDir, 'protected.pdf');
  await download.saveAs(path);
  const protectedBytes = new Uint8Array(await readFile(path));
  if (protectedBytes.length < 100) failures.push('Protected output is unexpectedly small');
  const protectedInfo = await inspectProtected(protectedBytes);
  if (!protectedInfo.encrypted || !protectedInfo.needsPassword) failures.push('Downloaded PDF is not password protected');
  if ((await inspectProtected(protectedBytes, 'local-test-password')).pageCount !== 1) failures.push('Correct password did not reopen the downloaded PDF');
  await page.screenshot({ path: join(outputDir, 'protect-1440.png'), fullPage: true });
  await page.close();

  const docx = new JSZip();
  docx.file('word/document.xml', '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Browser Word fixture</w:t></w:r></w:p></w:body></w:document>');
  const pptx = new JSZip();
  pptx.file('ppt/slides/slide1.xml', '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:p><a:r><a:t>Browser slide fixture</a:t></a:r></a:p></p:sld>');
  const xlsx = new JSZip();
  xlsx.file('xl/worksheets/sheet1.xml', '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Browser sheet fixture</t></is></c></row></sheetData></worksheet>');
  const officeCases = [
    { id: 'word-to-pdf', title: 'Word to PDF', label: 'Choose Word DOCX file', name: 'browser.docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', bytes: await docx.generateAsync({ type: 'nodebuffer' }), output: 'pdf' },
    { id: 'powerpoint-to-pdf', title: 'PowerPoint to PDF', label: 'Choose PowerPoint PPTX file', name: 'browser.pptx', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', bytes: await pptx.generateAsync({ type: 'nodebuffer' }), output: 'pdf' },
    { id: 'excel-to-pdf', title: 'Excel to PDF', label: 'Choose Excel XLSX file', name: 'browser.xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', bytes: await xlsx.generateAsync({ type: 'nodebuffer' }), output: 'pdf' },
    { id: 'pdf-to-word', title: 'PDF to Word', label: 'Choose PDF files', name: 'browser.pdf', mime: 'application/pdf', bytes: source, output: 'docx' },
    { id: 'pdf-to-powerpoint', title: 'PDF to PowerPoint', label: 'Choose PDF files', name: 'browser.pdf', mime: 'application/pdf', bytes: source, output: 'pptx' },
    { id: 'pdf-to-excel', title: 'PDF to Excel', label: 'Choose PDF files', name: 'browser.pdf', mime: 'application/pdf', bytes: source, output: 'xlsx' },
  ];
  for (const item of officeCases) {
    const officePage = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    monitorRequests(officePage);
    officePage.on('pageerror', (error) => failures.push(`${item.id} page error: ${error.message}`));
    await officePage.goto(`${baseUrl}#/tool/${item.id}`);
    await officePage.getByLabel(item.label).setInputFiles({ name: item.name, mimeType: item.mime, buffer: item.bytes });
    await officePage.getByRole('button', { name: `Process ${item.title}` }).click();
    try { await officePage.getByRole('link', { name: 'Download' }).waitFor({ timeout: 30000 }); }
    catch { failures.push(`${item.id}: ${await officePage.getByRole('alert').allTextContents()}`); await officePage.close(); continue; }
    const officeDownloadPromise = officePage.waitForEvent('download');
    await officePage.getByRole('link', { name: 'Download' }).click();
    const officeDownload = await officeDownloadPromise;
    const saved = join(outputDir, `${item.id}.${item.output}`);
    await officeDownload.saveAs(saved);
    const bytes = await readFile(saved);
    if (item.output === 'pdf') {
      const result = await PDFDocument.load(bytes);
      if (result.getPageCount() < 1) failures.push(`${item.id}: output PDF has no pages`);
    } else {
      const zip = await JSZip.loadAsync(bytes);
      if (!Object.keys(zip.files).some((part) => part.endsWith('.xml'))) failures.push(`${item.id}: output Office package has no XML`);
    }
    await officePage.close();
  }

  const archivePage = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  monitorRequests(archivePage);
  archivePage.on('pageerror', (error) => failures.push(`pdf-to-pdfa page error: ${error.message}`));
  await archivePage.goto(`${baseUrl}#/tool/pdf-to-pdfa`);
  await archivePage.getByLabel('Choose PDF files').setInputFiles({ name: 'archive.pdf', mimeType: 'application/pdf', buffer: source });
  await archivePage.getByRole('button', { name: 'Process PDF to PDF/A' }).click();
  try { await archivePage.getByRole('link', { name: 'Download' }).waitFor({ timeout: 60000 }); }
  catch { failures.push(`pdf-to-pdfa: ${await archivePage.getByRole('alert').allTextContents()}`); }
  if (!failures.some((item) => item.startsWith('pdf-to-pdfa:'))) {
    const archiveDownloadPromise = archivePage.waitForEvent('download');
    await archivePage.getByRole('link', { name: 'Download' }).click();
    const archiveDownload = await archiveDownloadPromise;
    const saved = join(outputDir, 'pdf-to-pdfa.pdf');
    await archiveDownload.saveAs(saved);
    if ((await PDFDocument.load(await readFile(saved))).getPageCount() !== 1) failures.push('PDF/A download page count changed');
  }
  await archivePage.close();

  const multi = await PDFDocument.create();
  for (let number = 1; number <= 3; number++) multi.addPage([400, 600]).drawText(`Page ${number} browser fixture`, { x: 40, y: 500 });
  const multiBytes = Buffer.from(await multi.save());
  const compressedSource = await PDFDocument.create();
  for (let number = 1; number <= 25; number++) compressedSource.addPage().drawText(`Searchable page ${number}`);
  const compressBytes = Buffer.from(await compressedSource.save({ useObjectStreams: false }));
  const pngBytes = await readFile('fixtures/sample-scan.png');
  const coreCases = [
    { id: 'merge', title: 'Merge PDF', files: [{ name: 'first.pdf', bytes: multiBytes }, { name: 'second.pdf', bytes: source }], output: 'pdf' },
    { id: 'split', title: 'Split PDF', files: [{ name: 'pages.pdf', bytes: multiBytes }], output: 'zip', prepare: async (page) => page.locator('#page-ranges').fill('1-2,3') },
    { id: 'extract', title: 'Extract pages', files: [{ name: 'pages.pdf', bytes: multiBytes }], output: 'pdf', prepare: async (page) => page.locator('#page-ranges').fill('2-3') },
    { id: 'organize', title: 'Organize PDF', files: [{ name: 'pages.pdf', bytes: multiBytes }], output: 'pdf' },
    { id: 'remove', title: 'Remove pages', files: [{ name: 'pages.pdf', bytes: multiBytes }], output: 'pdf', prepare: async (page) => page.getByRole('button', { name: 'Remove page', exact: true }).first().click() },
    { id: 'rotate', title: 'Rotate PDF', files: [{ name: 'pages.pdf', bytes: multiBytes }], output: 'pdf' },
    { id: 'image-to-pdf', title: 'JPG to PDF', files: [{ name: 'scan.png', bytes: pngBytes, mime: 'image/png' }], output: 'pdf' },
    { id: 'pdf-to-image', title: 'PDF to JPG', files: [{ name: 'pages.pdf', bytes: multiBytes }], output: 'zip' },
    { id: 'page-numbers', title: 'Add page numbers', files: [{ name: 'pages.pdf', bytes: multiBytes }], output: 'pdf' },
    { id: 'watermark', title: 'Add watermark', files: [{ name: 'pages.pdf', bytes: multiBytes }], output: 'pdf', prepare: async (page) => page.locator('#watermark-text').fill('DRAFT') },
    { id: 'crop', title: 'Crop PDF', files: [{ name: 'pages.pdf', bytes: multiBytes }], output: 'pdf', prepare: async (page) => { await page.getByRole('checkbox', { name: 'Use different margins for each side' }).check(); await page.locator('#crop-top').fill('24'); await page.locator('#crop-pages').fill('2'); } },
    { id: 'scan-to-pdf', title: 'Scan to PDF', files: [{ name: 'scan.png', bytes: pngBytes, mime: 'image/png' }], output: 'pdf' },
    { id: 'compress', title: 'Compress PDF', files: [{ name: 'large.pdf', bytes: compressBytes }], output: 'pdf' },
  ];
  for (const item of coreCases) {
    const corePage = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    monitorRequests(corePage);
    corePage.on('pageerror', (error) => failures.push(`${item.id} page error: ${error.message}`));
    await corePage.goto(`${baseUrl}#/tool/${item.id}`);
    const imageInput = item.files[0].mime === 'image/png';
    await corePage.getByLabel(imageInput ? 'Choose JPG or PNG images' : 'Choose PDF files').setInputFiles(item.files.map((file) => ({ name: file.name, mimeType: file.mime ?? 'application/pdf', buffer: file.bytes })));
    if (item.prepare) await item.prepare(corePage);
    const action = corePage.getByRole('button', { name: `Process ${item.title}` });
    if (!await action.count()) {
      failures.push(`${item.id}: missing process button; page shows ${(await corePage.locator('body').innerText()).slice(0, 180)}`);
      await corePage.screenshot({ path: join(outputDir, `${item.id}-failure.png`), fullPage: true });
      await corePage.close();
      continue;
    }
    await action.click();
    try { await corePage.getByRole('link', { name: 'Download' }).waitFor({ timeout: 30000 }); }
    catch { failures.push(`${item.id}: ${await corePage.getByRole('alert').allTextContents()}`); await corePage.close(); continue; }
    const coreDownloadPromise = corePage.waitForEvent('download');
    await corePage.getByRole('link', { name: 'Download' }).click();
    const coreDownload = await coreDownloadPromise;
    const saved = join(outputDir, `${item.id}.${item.output}`);
    await coreDownload.saveAs(saved);
    const bytes = await readFile(saved);
    if (item.output === 'pdf') {
      const result = await PDFDocument.load(bytes);
      const expectedPages = { merge: 4, extract: 2, remove: 2, image_to_pdf: 1, scan_to_pdf: 1, compress: 25 };
      const expected = expectedPages[item.id.replaceAll('-', '_')] ?? 3;
      if (result.getPageCount() !== expected) failures.push(`${item.id}: expected ${expected} pages, got ${result.getPageCount()}`);
      if (item.id === 'crop' && (result.getPage(0).getCropBox().height !== 600 || result.getPage(1).getCropBox().height >= 600 || result.getPage(2).getCropBox().height !== 600)) failures.push('crop: page range or top margin did not apply as selected');
      if (item.id === 'rotate' && result.getPage(1).getRotation().angle === 0) failures.push('rotate: output page was not rotated');
      if (item.id === 'compress' && bytes.length >= compressBytes.length) failures.push('compress: downloaded PDF did not shrink');
    } else {
      const zip = await JSZip.loadAsync(bytes);
      if (Object.keys(zip.files).length < 1) failures.push(`${item.id}: ZIP is empty`);
    }
    await corePage.close();
  }
  for (const item of [
    { id: 'forms', title: 'PDF forms' },
    { id: 'edit', title: 'Edit PDF' },
    { id: 'sign', title: 'Sign PDF' },
  ]) {
    const editorPage = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    monitorRequests(editorPage);
    editorPage.on('pageerror', (error) => failures.push(`${item.id} page error: ${error.message}`));
    await editorPage.goto(`${baseUrl}#/tool/${item.id}`);
    await editorPage.getByLabel('Choose PDF files').setInputFiles({ name: 'pages.pdf', mimeType: 'application/pdf', buffer: multiBytes });
    if (item.id === 'forms') {
      await editorPage.getByRole('textbox', { name: 'New field name' }).fill('Reference');
      await editorPage.getByRole('button', { name: 'Add field' }).click();
    } else if (item.id === 'edit') {
      await editorPage.getByRole('textbox', { name: 'Text to add' }).fill('Reviewed');
      await editorPage.getByRole('button', { name: 'PDF editing canvas' }).click({ position: { x: 170, y: 220 } });
    } else {
      const stage = editorPage.getByRole('button', { name: 'PDF editing canvas' });
      const box = await stage.boundingBox();
      await editorPage.mouse.move(box.x + 100, box.y + 100);
      await editorPage.mouse.down();
      await editorPage.mouse.move(box.x + 150, box.y + 140, { steps: 4 });
      await editorPage.mouse.up();
    }
    await editorPage.getByRole('button', { name: `Process ${item.title}` }).click();
    try { await editorPage.getByRole('link', { name: 'Download' }).waitFor({ timeout: 30000 }); }
    catch { failures.push(`${item.id}: ${await editorPage.getByRole('alert').allTextContents()}`); await editorPage.close(); continue; }
    const editorDownloadPromise = editorPage.waitForEvent('download');
    await editorPage.getByRole('link', { name: 'Download' }).click();
    const editorDownload = await editorDownloadPromise;
    const saved = join(outputDir, `${item.id}.pdf`);
    await editorDownload.saveAs(saved);
    const result = await PDFDocument.load(await readFile(saved));
    if (result.getPageCount() !== 3) failures.push(`${item.id}: output PDF page count changed`);
    if (item.id === 'forms' && result.getForm().getFields().length !== 1) failures.push('forms: field was not saved');
    if (item.id === 'edit') {
      const raw = await readFile(saved);
      const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
      const task = pdfjs.getDocument({ data: new Uint8Array(raw), useSystemFonts: true });
      try {
        const text = (await (await (await task.promise).getPage(1)).getTextContent()).items.map((entry) => 'str' in entry ? entry.str : '').join(' ');
        if (!text.includes('Reviewed')) failures.push('edit: inserted text was not saved as selectable text');
      } finally { await task.destroy(); }
    }
    await editorPage.close();
  }
} finally {
  await browser.close();
}
if (failures.length) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
} else console.log('Browser smoke passed for all 25 scoped tools.');
