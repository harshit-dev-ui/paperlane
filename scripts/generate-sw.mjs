import { readdir, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';

const root = join(process.cwd(), 'dist');
async function filesUnder(folder) {
  const entries = await readdir(folder, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const path = join(folder, entry.name);
    return entry.isDirectory() ? filesUnder(path) : [relative(root, path).replaceAll('\\', '/')];
  }));
  return nested.flat();
}

const assets = (await filesUnder(root)).filter(
  (name) => name !== 'sw.js' && name !== 'robots.txt' && name !== 'sitemap.xml' && !name.startsWith('tool/') && !/^google[0-9a-f]+\.html$/i.test(name),
);
const version = createHash('sha256').update(assets.join('\n')).digest('hex').slice(0, 12);
const source = `const CACHE = 'paperlane-${version}';
const ASSETS = ${JSON.stringify(assets)};
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(ASSETS.map((path) => new URL(path, self.registration.scope)));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('paperlane-') && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(event.request);
    if (cached) return cached;
    if (event.request.mode === 'navigate') {
      const shell = await cache.match(new URL('index.html', self.registration.scope));
      if (shell) return shell;
    }
    return fetch(event.request);
  })());
});
`;
await writeFile(join(root, 'sw.js'), source);
console.log(`Offline cache prepared for ${assets.length} static files.`);
