// Shows the site on this computer only. Usage, from the repository root: node tools/preview.mjs [port]
// It also runs the form server in test mode. While it runs, type a command and press Enter:
//   clear  removes everything from TEST STORAGE
//   fail   makes TEST STORAGE fail, to see what happens
//   ok     makes it work again
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { answer, createApp } from '../server/app.mjs';
import { config } from '../server/config.mjs';
import { createTestStorage } from '../server/storage.mjs';

const site = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'site');
const port = Number(process.argv[2] ?? 4173);
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};

const storage = createTestStorage();
const app = createApp({ config, storage });

// Passes a request to the form server. A body over the limit is read to its end, so the sender
// gets the answer, but only its beginning is kept.
const api = async (request, path) => {
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
      if (size <= config.bodyLimit) chunks.push(chunk);
      size += chunk.length;
    }
    return await app(new Request(`http://${request.headers.host}${path}`, {
      method: request.method,
      headers: Object.entries(request.headers),
      body: size ? Buffer.concat(chunks) : undefined,
    }));
  } catch {
    return answer('unreadable');
  }
};

const server = createServer(async (request, response) => {
  const end = (status, body = '', headers = {}) => response.writeHead(status, headers).end(body);
  try {
    const url = new URL(request.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) {
      const reply = await api(request, url.pathname);
      const body = await reply.text();
      // Without the length, Windows PowerShell hides the reason when a request is refused.
      return end(reply.status, body, { ...Object.fromEntries(reply.headers), 'content-length': Buffer.byteLength(body) });
    }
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
server.listen(port, '127.0.0.1', () => console.log(`CleanProof is at http://localhost:${port}
Press Ctrl+C to stop.

Form server: test mode with ${storage.name}. Send only made-up details.
Commands: clear, fail, ok`));

const commands = {
  clear: () => `${storage.name} is empty. Requests removed: ${storage.clear()}`,
  fail: () => (storage.fail(true), `${storage.name} now fails, on purpose. Type ok to end this.`),
  ok: () => (storage.fail(false), `${storage.name} works again.`),
};
createInterface({ input: process.stdin }).on('line', (line) => {
  const command = line.trim().toLowerCase();
  if (command) console.log(Object.hasOwn(commands, command) ? commands[command]() : 'Commands: clear, fail, ok');
});
