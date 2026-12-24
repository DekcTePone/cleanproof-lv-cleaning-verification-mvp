// Shows the site on this computer only. Usage, from the repository root: node tools/preview.mjs [port]
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const site = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'site');
const port = Number(process.argv[2] ?? 4173);
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};

const server = createServer(async (request, response) => {
  const end = (status, body = '', headers = {}) => response.writeHead(status, headers).end(body);
  try {
    const url = new URL(request.url, 'http://localhost');
    const file = normalize(join(site, decodeURIComponent(url.pathname)));
    if (file !== site && !file.startsWith(site + sep)) return end(403, 'Forbidden');
    // Folders are shown with a closing slash (/demo/), as web hosts do.
    if (url.pathname.endsWith('/index.html')) return end(302, '', { location: url.pathname.slice(0, -10) + url.search });
    const folder = (await stat(file)).isDirectory();
    if (folder && !url.pathname.endsWith('/')) return end(302, '', { location: `${url.pathname}/${url.search}` });
    const path = folder ? join(file, 'index.html') : file;
    end(200, await readFile(path), { 'content-type': types[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
  } catch {
    end(404, 'Not found', { 'content-type': 'text/plain' });
  }
});
server.on('error', (error) => {
  console.error(error.code === 'EADDRINUSE' ? `Port ${port} is in use. Try: node tools/preview.mjs ${port + 1}` : error.message);
  process.exit(1);
});
server.listen(port, '127.0.0.1', () => console.log(`CleanProof is at http://localhost:${port}\nPress Ctrl+C to stop.`));
