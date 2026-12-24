// Builds site/demo/index.html from the existing demo, then checks the site's pages.
// Usage, from the repository root: node tools/build-site.mjs
// It only reads demo/src.html. Edit the demo there, never in site/demo/index.html.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkPages } from './check-pages.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const site = join(root, 'site');
const read = (...path) => readFileSync(join(...path), 'utf8');

// 1. Run the demo's own build.
execFileSync(process.execPath, [join(root, 'demo', 'build.mjs')], { stdio: 'inherit' });

// 2. Copy the result, loading fonts and libraries from this site instead of outside servers.
const local = [
  [/<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com\/[^"]+">/, '<link rel="stylesheet" href="../styles/fonts.css">'],
  [/https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/qrcode-generator\/[^"]+/, 'vendor/qrcode-generator-1.4.4.js'],
  [/https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/jspdf\/[^"]+/, 'vendor/jspdf-4.2.1.umd.min.js'],
];
let demo = read(root, 'demo', 'index.html');
for (const [outside, ours] of local) {
  if (!outside.test(demo)) throw new Error(`demo/src.html changed: nothing matches ${outside}. Update tools/build-site.mjs.`);
  demo = demo.replace(outside, ours);
}
const missed = demo.match(/(?:src|href)="https?:\/\/[^"]+"/);
if (missed) throw new Error(`The demo still loads something from outside: ${missed[0]}`);
writeFileSync(join(site, 'demo', 'index.html'), demo);
console.log('Built site/demo/index.html');

// 3. Check links, files and translations, so a mistake stops the build instead of reaching a visitor.
const pages = ['index.html', 'pricing.html', 'faq.html', 'privacy.html', '404.html'];
const { problems, count } = checkPages(site, pages);
if (problems.length) {
  console.error(`\n${problems.length} problem(s) found:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(`Checked ${pages.length} pages: links, files and ${count} translations are fine`);
