// Makes the public launch version in dist/launch. Usage, from the repository root: node tools/build-launch.mjs
// Your name, email, address and date come from launch.local.json, which stays on this computer: Git ignores it.
// The request form is replaced by launch/contact.html, the privacy notice by launch/privacy.html.
// This tool only reads the project. It writes inside dist/, and if anything looks wrong it stops
// and leaves the last good version as it was.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import '../site/scripts/rules.js';
import { checkPages, readTexts } from './check-pages.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const site = join(root, 'site');
const done = join(root, 'dist', 'launch');
const draft = join(root, 'dist', 'launch.new'); // Becomes dist/launch only after every check.
const detailsFile = join(root, 'launch.local.json');
const pages = ['index.html', 'pricing.html', 'faq.html', 'privacy.html', '404.html'];

const remove = (folder) => rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
const stop = (message, problems = []) => {
  remove(draft);
  console.error([`Stopped: ${message}`, ...problems.map((problem) => `- ${problem}`)].join('\n'));
  process.exit(1);
};
// Windows may save files with other line endings. Browsers read them as "\n", and so does this tool.
const read = (...path) => readFileSync(join(...path), 'utf8').replace(/^\ufeff/, '').replace(/\r\n/g, '\n');
const list = (folder) => readdirSync(folder, { withFileTypes: true })
  .flatMap((entry) => (entry.isDirectory() ? list(join(folder, entry.name)) : [join(folder, entry.name)]));

// 1. Your details.
if (!existsSync(detailsFile)) {
  writeFileSync(detailsFile, `${JSON.stringify({ name: '[NAME]', email: '[EMAIL]', address: '[ADDRESS]', lastUpdated: '[DATE]' }, null, 2)}\n`);
  stop('your details are missing. I made launch.local.json for them. Fill it in and run this again.');
}
let details = null;
try { details = JSON.parse(read(detailsFile)); } catch { /* explained below */ }
if (!details || typeof details !== 'object') stop('launch.local.json cannot be read. Check the quotes and commas, and save it as UTF-8.');

const [name, email, address, lastUpdated] = ['name', 'email', 'address', 'lastUpdated'].map((key) => (typeof details[key] === 'string' ? details[key].trim() : ''));
const day = new Date(`${lastUpdated}T00:00:00Z`);
const reserved = /[@.](?:example(?:\.(?:com|net|org))?|test|invalid)$/i; // Addresses that nobody can receive email at.
const unsafe = /[[\]\p{Cc}\ufffd]/u; // A placeholder, a second line or a damaged letter.
const wrong = [];
if (!name || name.length > 150 || unsafe.test(name)) wrong.push('name: write your full name, on one line. If its letters look damaged, save the file as UTF-8.');
if (requestRules.email(email) || reserved.test(email)) wrong.push('email: write one real email address.');
if (typeof (details.address ?? '') !== 'string' || address.length > 200 || unsafe.test(address)) wrong.push('address: write it on one line, or leave it empty ("") to show none. If its letters look damaged, save the file as UTF-8.');
if (!/^\d{4}-\d{2}-\d{2}$/.test(lastUpdated) || Number.isNaN(day.getTime()) || !day.toISOString().startsWith(lastUpdated)) wrong.push('lastUpdated: write a date like 2026-12-24.');
if (wrong.length) stop('fill in launch.local.json.', wrong);

const at = email.lastIndexOf('@');
const date = (locale) => new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(day);
const values = { NAME: name, EMAIL: email, ADDRESS: address, MAILTO: `mailto:${encodeURIComponent(email.slice(0, at))}${email.slice(at)}` };
const fill = (text, locale, safe = (value) => value) => text
  .replace(/\[(NAME|EMAIL|ADDRESS|MAILTO|DATE)\]/g, (_, key) => safe(key === 'DATE' ? date(locale) : values[key]));

// 2. The texts: the site's own, with the launch texts on top.
const { EN, LV } = readTexts(site);
for (const [key, [en, lv]] of Object.entries(JSON.parse(read(root, 'launch', 'texts.json')))) {
  EN[key] = fill(en, 'en-GB');
  LV[key] = fill(lv, 'lv-LV');
}

// 3. The pages.
const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const quoted = (text) => escape(text).replace(/"/g, '&quot;');

// Finds a whole <div>, with everything in it, by how it begins. Returns where its content starts and ends.
const findDiv = (page, html, begin) => {
  const start = html.indexOf(begin);
  if (start < 0) stop(`site/${page} has no ${begin}`);
  let depth = 0;
  for (const { 0: tag, index } of html.slice(start).matchAll(/<\/?div\b[^>]*>/g)) {
    depth += tag[1] === '/' ? -1 : 1;
    if (!depth) return { start, inside: start + begin.length, insideEnd: start + index, end: start + index + tag.length };
  }
  return stop(`site/${page}: ${begin} never ends`);
};
const part = (file, indent) => fill(read(root, 'launch', file), 'en-GB', quoted).replace(/^<!--[\s\S]*?-->\n/, '').trimEnd().replace(/\n/g, `\n${indent}`);

const makePage = (page) => {
  let html = read(site, page);
  if (page === 'index.html') {
    const form = findDiv(page, html, '<div class="request" id="book-demo">');
    html = html.slice(0, form.start) + part('contact.html', '        ') + html.slice(form.end);
  }
  if (page === 'privacy.html') {
    const notice = findDiv(page, html, '<div class="wrap prose">');
    html = `${html.slice(0, notice.inside)}\n        ${part('privacy.html', '        ')}\n      ${html.slice(notice.insideEnd)}`;
    if (!address) html = html.replace(/\n *<p data-i18n="privacy\.who\.address"><\/p>/, '');
  }
  html = html
    .replace(/\n *<script src="scripts\/(?:rules|form)\.js"[^>]*><\/script>/g, '')
    // The site has no final web address yet, and these lines need one.
    .replace(/\n *<(?:!-- Placeholder address|link rel="canonical"|meta (?:name="twitter:card"|property="og:(?:url|image)))[^\n]*/g, '')
    .replace(/(<[^>]*\sdata-i18n="([^"]+)"[^>]*>)[^<]*/g, (all, tag, key) => (EN[key] ? tag + escape(EN[key]) : all))
    .replace(/<[^>]*\sdata-i18n-attr="([^"]+)"[^>]*>/g, (tag, pairs) => pairs.split(' ').reduce((result, pair) => {
      const [attribute, key] = pair.split(':');
      return EN[key] ? result.replace(new RegExp(`(\\s${attribute}=")[^"]*`), (_, begin) => begin + quoted(EN[key])) : result;
    }, tag));
  const title = html.match(/<title[^>]*>([^<]*)/)?.[1] ?? '';
  const description = html.match(/<meta name="description" content="([^"]*)/)?.[1] ?? '';
  return html
    .replace(/(<meta property="og:title" content=")[^"]*/, (_, begin) => begin + title.replace(/"/g, '&quot;'))
    .replace(/(<meta property="og:description" content=")[^"]*/, (_, begin) => begin + description);
};

// 4. Copy the site, without the form's scripts and without files that Windows and macOS add to folders.
const skipped = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini']);
const handled = new Set([...pages, '_headers', 'scripts/form.js', 'scripts/rules.js', 'scripts/translations.js']);
const write = (file, text) => {
  mkdirSync(dirname(join(draft, file)), { recursive: true });
  writeFileSync(join(draft, file), text);
};
remove(draft);
for (const path of list(site)) {
  const file = relative(site, path).split(sep).join('/');
  if (skipped.has(basename(file)) || handled.has(file)) continue;
  mkdirSync(dirname(join(draft, file)), { recursive: true });
  copyFileSync(path, join(draft, file));
}
const made = Object.fromEntries(pages.map((page) => [page, makePage(page)]));
for (const page of pages) write(page, made[page]);

const inUse = new Set(Object.values(made).flatMap((html) => [
  ...[...html.matchAll(/\sdata-i18n="([^"]+)"/g)].map(([, key]) => key),
  ...[...html.matchAll(/\sdata-i18n-attr="([^"]+)"/g)].flatMap(([, pairs]) => pairs.split(' ').map((pair) => pair.split(':')[1])),
]));
const words = (all) => JSON.stringify(Object.fromEntries(Object.entries(all).filter(([key]) => inUse.has(key))), null, 2);
write('scripts/translations.js', `// Text for all pages, in English and Latvian.\nconst EN = ${words(EN)};\n\nconst LV = ${words(LV)};\n`);

// Only the inline scripts that are on the pages now may run. Each is named by its fingerprint.
const scripts = new Set([...pages, 'demo/index.html'].flatMap((page) => [...read(draft, page).matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .map(([, code]) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`)));
const headers = read(site, '_headers').replace(/^#.*\n/gm, '');
const open = "script-src 'self' 'unsafe-inline'";
const complete = /^\/\*\n(?:  [A-Z][A-Za-z-]+: .+(?:\n|$))+$/.test(headers) && headers.includes(open)
  && ['Content-Security-Policy: ', 'X-Robots-Tag: noindex\n'].every((line) => `${headers}\n`.includes(`\n  ${line}`));
if (!complete) stop(`site/_headers is not complete. It needs "/*", ${open} and X-Robots-Tag: noindex.`);
write('_headers', headers.replace(open, `script-src 'self' ${[...scripts].join(' ')}`));

// 5. Check the result. Only file types a website needs may be in it.
const problems = [];
for (const path of list(draft)) {
  const file = relative(draft, path).split(sep).join('/');
  const expected = file === '_headers' || (/\.(?:html|css|js|svg|webp|jpg|woff2)$|(?:^|\/)OFL\.txt$/.test(file)
    && !/(?:^|\/)\.|\.local\b|(?:^|\/)(?:server|tools|launch)\//.test(file));
  if (!expected) problems.push(`${file} does not belong on the website. Move it out of site/.`);
  if (!expected || !/_headers$|\.(?:html|css|js|svg)$/.test(file)) continue;
  const text = read(path);
  if (/"lastUpdated"\s*:/.test(text)) problems.push(`${file} looks like a copy of launch.local.json. Move it out of site/.`);
  if (file.startsWith('demo/vendor/')) continue;
  const placeholder = text.match(/\[[A-Z][A-Z ]{2,}\]|your-domain/)?.[0];
  if (placeholder) problems.push(`${file} still has the placeholder ${placeholder}`);
  if (/['"`]\/api\/|['"]node:/.test(text)) problems.push(`${file} has code for the form server`);
  if (pages.includes(file) && /<(?:form|input|select|textarea)\b/.test(text)) problems.push(`${file} has a form`);
}
problems.push(...checkPages(draft, pages).problems);
if (problems.length) stop('the launch version is not right.', problems);

// 6. Everything is fine: replace the last version.
try {
  remove(done);
  renameSync(draft, done);
} catch (error) {
  stop(`dist/launch could not be replaced (${error.code}). Close windows and programs that use it, then try again.`);
}
console.log(`The launch version is ready: ${done}
Shown on the site: ${name}, ${email}, ${address || 'no address'}, ${date('en-GB')}
Look at it before you publish: node tools/preview.mjs launch`);
