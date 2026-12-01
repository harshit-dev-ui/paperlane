import { PDFDocument } from 'pdf-lib';
import { initWGhostscript } from '@wasmedia/wghostscript';
import { writeFile, mkdir } from 'node:fs/promises';

const source = await PDFDocument.create();
source.addPage([300, 200]).drawText('Archive test', { x: 30, y: 100 });
const gs = await initWGhostscript();
const output = await gs.ops.convertPdf(new Uint8Array(await source.save()), { target: 'PDF/A-2b' });
await mkdir('artifacts/pdfa', { recursive: true });
await writeFile('artifacts/pdfa/probe.pdf', output);
console.log(`Wrote ${output.length} bytes`);
