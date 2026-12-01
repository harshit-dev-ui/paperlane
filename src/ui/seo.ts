import type { CatalogTool } from './toolCatalog';

export const DEFAULT_SEO = {
  title: 'Paperlane — Free Browser PDF Editor, Compressor & Converter',
  description:
    'Edit PDF text, compress, merge, split, convert, sign, and protect PDFs free in your browser. Zero file uploads, no account required, works offline.',
  path: '/',
};

const TOOL_KEYWORDS: Record<string, string> = {
  edit: 'Edit PDF Free Online — Click Existing Text, Annotate & Add Fields',
  compress: 'Compress PDF Free Online — Lossless Size Reducer (No Upload)',
  merge: 'Merge PDF Free Online — Combine PDF Files Locally',
  split: 'Split PDF Free Online — Extract Page Ranges Into Separate PDFs',
  'pdf-to-word': 'PDF to Word Converter Free — Extract PDF Text to DOCX',
  'word-to-pdf': 'Word to PDF Converter Free — Convert DOCX to PDF Locally',
  'pdf-to-image': 'PDF to JPG & PNG Converter Free — Export Pages Locally',
  'image-to-pdf': 'JPG to PDF Converter Free — Convert Images to PDF Locally',
  protect: 'Protect PDF With Password Free — Local AES-256 Encryption',
  sign: 'Sign PDF Free Online — Draw & Place Signatures Locally',
  forms: 'PDF Form Filler & Creator Free — Fill or Add Fields Online',
  'pdf-to-pdfa': 'PDF to PDF/A Converter Free — Archive Documents Locally',
};

export function seoForTool(tool?: CatalogTool | null): { title: string; description: string; path: string } {
  if (!tool) return DEFAULT_SEO;
  const customHead = TOOL_KEYWORDS[tool.id];
  const title = customHead
    ? `${customHead} | Paperlane`
    : `${tool.title} Free Online — Browser Tool | Paperlane`;
  const description = `${tool.description} Runs 100% locally in your browser on Paperlane with zero file uploads and no limits.`;
  return { title, description, path: `/tool/${encodeURIComponent(tool.id)}` };
}

function upsertMeta(selector: string, attrs: Record<string, string>, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function applyDocumentSeo(tool?: CatalogTool | null) {
  const meta = seoForTool(tool);
  document.title = meta.title;
  upsertMeta('meta[name="description"]', { name: 'description' }, meta.description);
  upsertMeta('meta[property="og:title"]', { property: 'og:title' }, meta.title);
  upsertMeta('meta[property="og:description"]', { property: 'og:description' }, meta.description);
  upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title' }, meta.title);
  upsertMeta('meta[name="twitter:description"]', { name: 'twitter:description' }, meta.description);

  const canonicalUrl = typeof window !== 'undefined' && window.location.origin !== 'null'
    ? `${window.location.origin}${meta.path}`
    : meta.path;
  let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.setAttribute('rel', 'canonical');
    document.head.appendChild(canonical);
  }
  canonical.setAttribute('href', canonicalUrl);
}
