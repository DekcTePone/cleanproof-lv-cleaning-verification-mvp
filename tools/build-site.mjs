// Builds site/demo/index.html from the existing demo, then checks the site's pages.
// Usage, from the repository root: node tools/build-site.mjs
// It only reads demo/src.html. Edit the demo there, never in site/demo/index.html.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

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
const { EN, LV } = new Function(`${read(site, 'scripts', 'translations.js')}; return { EN, LV };`)();
const pages = ['index.html', 'pricing.html', 'faq.html', 'privacy.html'];
const text = (html) => html.replace(/&amp;/g, '&').replace(/&nbsp;/g, '\u00a0').replace(/\s+/g, ' ').trim();
const problems = [];
const used = new Set();

for (const key of new Set([...Object.keys(EN), ...Object.keys(LV)])) {
  if (!EN[key] || !LV[key]) problems.push(`translation "${key}" is missing in ${EN[key] ? 'Latvian' : 'English'}`);
}
for (const page of pages) {
  const html = read(site, page);
  const same = (key, shown) => {
    used.add(key);
    if (EN[key] !== text(shown)) problems.push(`${page}: "${key}" reads "${text(shown)}" in the page and "${EN[key]}" in translations.js`);
  };
  for (const [, key, shown] of html.matchAll(/data-i18n="([^"]+)"[^>]*>([^<]*)</g)) same(key, shown);
  for (const [tag, pairs] of html.matchAll(/<[^>]*data-i18n-attr="([^"]+)"[^>]*>/g)) {
    for (const pair of pairs.split(' ')) {
      const [name, key] = pair.split(':');
      same(key, tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? '');
    }
  }
  for (const [, link] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (/^(https?:|mailto:|data:)/.test(link)) continue;
    const [path, anchor] = link.split('#');
    const target = join(site, path || page);
    if (!existsSync(target)) problems.push(`${page}: ${link} does not exist`);
    // The demo reads its own # addresses, so only the site's pages are checked for them.
    else if (anchor && !path.startsWith('demo/') && !readFileSync(target, 'utf8').includes(`id="${anchor}"`)) problems.push(`${page}: nothing has the id in ${link}`);
  }
  for (const [, image] of html.matchAll(/data-lv-src="([^"]+)"/g)) if (!existsSync(join(site, image))) problems.push(`${page}: ${image} does not exist`);
}
for (const key of Object.keys(EN)) if (!used.has(key)) problems.push(`translation "${key}" is not used on any page`);

if (problems.length) {
  console.error(`\n${problems.length} problem(s) found:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(`Checked ${pages.length} pages: links, files and ${used.size} translations are fine`);
