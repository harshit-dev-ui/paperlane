import { mkdir, writeFile } from 'node:fs/promises';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const output = new URL('../fixtures/', import.meta.url);
await mkdir(output, { recursive: true });

async function make(name, labels) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  labels.forEach((label, index) => {
    const page = pdf.addPage([420, 594]);
    page.drawRectangle({ x: 36, y: 490, width: 348, height: 64, color: rgb(0.88, 0.93, 1) });
    page.drawText(label, { x: 52, y: 512, size: 24, font, color: rgb(0.1, 0.22, 0.43) });
    page.drawText(`Page ${index + 1} of ${labels.length}`, { x: 52, y: 458, size: 14, font });
  });
  await writeFile(new URL(name, output), await pdf.save());
}

await make('sample-a.pdf', ['Alpha page', 'Beta page']);
await make('sample-b.pdf', ['Gamma page']);

const formPdf = await PDFDocument.create();
const formPage = formPdf.addPage([420, 594]);
formPage.drawText('Local form fixture', { x: 40, y: 530, size: 20 });
formPdf.getForm().createTextField('Full name').addToPage(formPage, { x: 40, y: 465, width: 240, height: 30 });
await writeFile(new URL('sample-form.pdf', output), await formPdf.save());

const pixelPng = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/6gAAAABJRU5ErkJggg==';
await writeFile(new URL('sample-scan.png', output), Buffer.from(pixelPng, 'base64'));
