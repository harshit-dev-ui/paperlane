import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(join(process.cwd(), 'package.json'));
const esbuild = require('esbuild');

async function loadTsModule(relPath) {
  const source = await readFile(join(process.cwd(), relPath), 'utf8');
  const transformed = await esbuild.transform(source, { loader: 'ts', format: 'esm' });
  const encoded = Buffer.from(transformed.code, 'utf8').toString('base64');
  return import(`data:text/javascript;base64,${encoded}`);
}

const { catalog } = await loadTsModule('src/ui/toolCatalog.ts');
const { seoForTool, DEFAULT_SEO } = await loadTsModule('src/ui/seo.ts');

const rawOrigin = process.env.SITE_URL || process.env.CF_PAGES_URL || 'https://paperlane.pages.dev';
const siteOrigin = rawOrigin.replace(/\/+$/, '');
const distDir = join(process.cwd(), 'dist');
const baseHtml = await readFile(join(distDir, 'index.html'), 'utf8');

function escapeHtml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function escapeXml(value) {
  return escapeHtml(value).replaceAll("'", '&apos;');
}

// 1. robots.txt
const robotsTxt = `User-agent: *
Allow: /

Sitemap: ${siteOrigin}/sitemap.xml
`;
await writeFile(join(distDir, 'robots.txt'), robotsTxt, 'utf8');

// 2. sitemap.xml
const today = new Date().toISOString().slice(0, 10);
const urls = [
  { loc: `${siteOrigin}/`, priority: '1.0', changefreq: 'weekly' },
  ...catalog.map((tool) => ({
    loc: `${siteOrigin}/tool/${encodeURIComponent(tool.id)}`,
    priority: '0.8',
    changefreq: 'monthly',
  })),
];
const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url>\n    <loc>${escapeXml(u.loc)}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`).join('\n')}
</urlset>
`;
await writeFile(join(distDir, 'sitemap.xml'), sitemapXml, 'utf8');

// 3. Ensure root index.html has canonical + semantic noscript fallback
const rootWithCanonical = baseHtml.replace(
  '</head>',
  `    <link rel="canonical" href="${escapeHtml(siteOrigin + DEFAULT_SEO.path)}" />\n  </head>`,
);
await writeFile(join(distDir, 'index.html'), rootWithCanonical, 'utf8');

// 4. Static per-tool HTML shells (dist/tool/<id>/index.html) for Cloudflare Pages zero-JS crawler visibility
for (const tool of catalog) {
  const meta = seoForTool(tool);
  const canonical = `${siteOrigin}${meta.path}`;
  let html = baseHtml;
  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(meta.title)}</title>`);
  html = html.replace(/<meta name="description" content="[^"]*"\s*\/?>/, `<meta name="description" content="${escapeHtml(meta.description)}" />`);
  html = html.replace(/<meta property="og:title" content="[^"]*"\s*\/?>/, `<meta property="og:title" content="${escapeHtml(meta.title)}" />`);
  html = html.replace(/<meta property="og:description" content="[^"]*"\s*\/?>/, `<meta property="og:description" content="${escapeHtml(meta.description)}" />`);
  html = html.replace(/<meta name="twitter:title" content="[^"]*"\s*\/?>/, `<meta name="twitter:title" content="${escapeHtml(meta.title)}" />`);
  html = html.replace(/<meta name="twitter:description" content="[^"]*"\s*\/?>/, `<meta name="twitter:description" content="${escapeHtml(meta.description)}" />`);
  html = html.replace('</head>', `    <link rel="canonical" href="${escapeHtml(canonical)}" />\n  </head>`);
  html = html.replace(
    '<div id="root"></div>',
    `<div id="root"><main style="max-width:720px;margin:48px auto;padding:0 20px;font-family:system-ui,sans-serif"><h1>${escapeHtml(tool.title)}</h1><p>${escapeHtml(meta.description)}</p></main></div>`,
  );
  const outFolder = join(distDir, 'tool', tool.id);
  await mkdir(outFolder, { recursive: true });
  await writeFile(join(outFolder, 'index.html'), html, 'utf8');
  await writeFile(join(distDir, 'tool', `${tool.id}.html`), html, 'utf8');
}

console.log(`Generated SEO artifacts: robots.txt, sitemap.xml (${urls.length} URLs), and ${catalog.length} static tool pages.`);
