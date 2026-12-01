import DOMPurify from 'dompurify';
import { jsPDF } from 'jspdf';

export function sanitizeLocalHtml(source: string): HTMLDivElement {
  const container = document.createElement('div');
  container.innerHTML = DOMPurify.sanitize(source, {
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'link', 'form', 'video', 'audio'],
    FORBID_ATTR: ['style', 'srcset'],
  });
  // Conversion must not request assets or navigate to a URL from the document.
  container.querySelectorAll('[src]').forEach((element) => {
    const source = element.getAttribute('src') ?? '';
    if (!/^data:image\/(?:png|jpe?g|gif|webp);base64,/i.test(source)) element.remove();
  });
  container.querySelectorAll('[href]').forEach((element) => element.removeAttribute('href'));
  if (!container.textContent?.trim() && !container.querySelector('img')) {
    throw new Error('This HTML file has no visible content to convert.');
  }
  return container;
}

export async function convertHtmlToPdf(file: File): Promise<{ blob: Blob; filename: string; mimeType: string }> {
  if (!/\.html?$/i.test(file.name)) throw new Error('Choose an HTML file (.html or .htm).');
  if (file.size > 5_000_000) throw new Error('Choose an HTML file smaller than 5 MB.');
  const element = sanitizeLocalHtml(await file.text());
  element.style.cssText = 'position:fixed;left:0;top:0;z-index:-1;width:760px;background:#fff;color:#111;padding:20px;font:16px/1.45 Arial,sans-serif;';
  document.body.append(element);
  try {
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    await pdf.html(element, { x: 10, y: 10, width: 190, windowWidth: 800, autoPaging: 'text' });
    const blob = new Blob([pdf.output('arraybuffer')], { type: 'application/pdf' });
    return { blob, filename: file.name.replace(/\.html?$/i, '') + '.pdf', mimeType: 'application/pdf' };
  } finally {
    element.remove();
  }
}
