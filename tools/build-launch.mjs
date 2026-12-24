// Makes the public launch version in dist/launch. Usage, from the repository root: node tools/build-launch.mjs
// Your name, email, address and date come from launch.local.json, which stays on this computer: Git ignores it.
// The request form is replaced by launch/contact.html, the privacy notice by launch/privacy.html.
// Every page is made twice, in English and in Latvian under /lv/, so that search engines can read both.
// Each pair of files in launch/guides becomes a page too, with its links, its place in sitemap.xml and its preview.
// This tool only reads the project. It writes inside dist/, and if anything looks wrong it stops
// and leaves the last good version as it was.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import '../site/scripts/rules.js';
import { checkPages, readTexts } from './check-pages.mjs';
import { readGuides } from './guides.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const site = join(root, 'site');
const done = join(root, 'dist', 'launch');
const draft = join(root, 'dist', 'launch.new'); // Becomes dist/launch only after every check.
const detailsFile = join(root, 'launch.local.json');
const pages = ['index.html', 'pricing.html', 'faq.html', 'privacy.html', '404.html'];

const website = 'https://cleanproof-lv.pages.dev'; // Where the site is. Change it here when it moves.
const indexNowKey = 'f3b1c0de5a7e4c2f9d86cleanproof'; // Public on purpose: it only shows Bing and others that we own the site.
const homes = { en: '/', lv: '/lv/' };
const guideLists = { en: '/en/guides/', lv: '/lv/padomi/' };
const hidden = ['/privacy', '/lv/privacy', '/demo/*']; // Open to visitors, but not listed by search engines.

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

// Puts the texts of one language into a page that names them with data-i18n.
const translate = (html, words) => html
  .replace(/(<[^>]*\sdata-i18n="([^"]+)"[^>]*>)[^<]*/g, (all, tag, key) => (words[key] ? tag + escape(words[key]) : all))
  .replace(/<[^>]*\sdata-i18n-attr="([^"]+)"[^>]*>/g, (tag, pairs) => pairs.split(' ').reduce((result, pair) => {
    const [attribute, key] = pair.split(':');
    return words[key] ? result.replace(new RegExp(`(\\s${attribute}=")[^"]*`), (_, begin) => begin + quoted(words[key])) : result;
  }, tag));

// One of the site's own pages, without the form and with the launch texts.
const sitePage = (page) => {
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
  return html;
};

// A page around new contents: the head, menu and footer of the questions page.
const newPage = (title, description, main) => sitePage('faq.html')
  .replace(/<title[^>]*>[^<]*<\/title>/, () => `<title>${escape(title)}</title>`)
  .replace(/<meta name="description"[^>]*>/, () => `<meta name="description" content="${quoted(description)}">`)
  .replace(' aria-current="page"', '')
  .replace(/<main id="main">[\s\S]*<\/main>/, () => `<main id="main">\n${main}\n  </main>`);

// Finishes a page in one language. "places" has its address in each language; the "page not found" pages have none.
const finish = (html, lang, places) => {
  const other = lang === 'en' ? 'lv' : 'en';
  const link = (path) => {
    const [, name, rest] = path.match(/^\/?([^#?]*)(.*)$/);
    if (/^(?:assets|scripts|styles)\//.test(name)) return `/${name}`;
    if (name === 'demo/index.html') return `/demo/${rest}`;
    return homes[lang] + name.replace(/(?:index)?\.html$/, '') + rest;
  };
  html = html
    .replace(/\n *<script src="\/?scripts\/(?:rules|form|translations)\.js"[^>]*><\/script>/g, '')
    // The draft's placeholder lines about the web address. The real ones are added below.
    .replace(/\n *<(?:!-- Placeholder address|link rel="canonical"|meta (?:name="twitter:card"|property="og:(?:url|image)))[^\n]*/g, '')
    .replace('<html lang="en">', `<html lang="${lang}">`)
    .replace(/<img src="([^"]+)" data-lv-src="([^"]+)"/g, (_, en, lv) => `<img src="${lang === 'lv' ? lv : en}"`)
    // Links that are only a "#" stay on the page, and guides already have full addresses.
    .replace(/(<(?:a|link|script|img)\b[^>]*\s(?:href|src)=")(\/?(?:(?:demo\/)?[a-z0-9-]+\.html|(?:assets|scripts|styles)\/)[^"]*)/g, (_, begin, path) => begin + link(path))
    .replace(/<button type="button" data-lang="(en|lv)" lang="\1" title="([^"]+)"[^>]*>([^<]+)<\/button>/g, (_, to, name, short) => (
      `<a data-lang="${to}" lang="${to}" hreflang="${to}" title="${name}" href="${places?.[to] ?? homes[to]}"${to === lang ? ' aria-current="true"' : ''}>${short}</a>`))
    .replace(/(<footer[\s\S]*?)\n( *)<\/ul>/, (_, begin, indent) => `${begin}\n${indent}  <li><a href="${guideLists[lang]}" data-i18n="nav.guides"></a></li>\n${indent}</ul>`)
    .replace(/(\n *<script src="\/scripts\/main\.js" defer><\/script>)/, places ? '$1\n  <script src="/scripts/visit.js" defer></script>' : '$1');
  if (lang === 'lv') html = html.replace(/(og:locale" content=")en_GB(.*\n.*og:locale:alternate" content=")lv_LV/, '$1lv_LV$2en_GB');
  if (places) {
    const picture = `${website}/assets/images/${lang === 'lv' ? 'og-image-lv.jpg' : 'og-image.jpg'}`;
    html = html.replace(/\n *<meta name="theme-color"/, (rest) => `
  <link rel="canonical" href="${website}${places[lang]}">
  <link rel="alternate" hreflang="${lang}" href="${website}${places[lang]}">
  <link rel="alternate" hreflang="${other}" href="${website}${places[other]}">
  <link rel="alternate" hreflang="x-default" href="${website}${places.en}">
  <meta property="og:url" content="${website}${places[lang]}">
  <meta property="og:image" content="${picture}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="" data-i18n-attr="content:share.alt">
  <meta name="twitter:card" content="summary_large_image">${rest}`);
  }
  html = translate(html, languages[lang]);
  const title = html.match(/<title[^>]*>([^<]*)/)?.[1] ?? '';
  const description = html.match(/<meta name="description" content="([^"]*)/)?.[1] ?? '';
  return html
    .replace(/(<meta property="og:title" content=")[^"]*/, (_, begin) => begin + title.replace(/"/g, '&quot;'))
    .replace(/(<meta property="og:description" content=")[^"]*/, (_, begin) => begin + description);
};

// All pages: file name, contents and address.
const languages = { en: EN, lv: LV };
const { guides, problems: guideProblems } = readGuides(join(root, 'launch', 'guides'), read);
if (guideProblems.length) stop('some guides cannot be published yet.', guideProblems);
const made = {};
const listed = []; // The addresses for sitemap.xml.
const add = (lang, places, html, updated) => {
  const place = places[lang];
  made[place.endsWith('/') ? `${place.slice(1)}index.html` : `${place.slice(1)}.html`] = finish(html, lang, places);
  if (!hidden.includes(place)) listed.push({ place, updated });
};
const button = (guide) => `<a class="btn" href="/demo/${guide.demo && `#${guide.demo}`}">${escape(guide.button)}</a>`;

for (const lang of ['en', 'lv']) {
  for (const page of pages) {
    const places = Object.fromEntries(Object.entries(homes).map(([key, home]) => [key, home + page.replace(/(?:index)?\.html$/, '')]));
    if (page === '404.html') made[`${homes[lang].slice(1)}404.html`] = finish(sitePage(page), lang, null);
    else add(lang, places, sitePage(page));
  }
  const own = guides.filter((guide) => guide.lang === lang);
  add(lang, guideLists, newPage(languages[lang]['guides.meta.title'], languages[lang]['guides.meta.description'], `    <section class="page">
      <div class="wrap">
        <div class="head">
          <h1 data-i18n="guides.title"></h1>
          <p class="lead" data-i18n="guides.text"></p>
        </div>
        <ul class="guides">
${own.map((guide) => `          <li><a href="${guide.address}">${guide.heading}</a><p>${escape(guide.description)}</p></li>`).join('\n')}
        </ul>
      </div>
    </section>`));
  for (const guide of own) {
    const places = Object.fromEntries(guides.filter(({ name: other }) => other === guide.name).map((twin) => [twin.lang, twin.address]));
    const html = newPage(guide.title, guide.description, `    <section class="page">
      <div class="wrap prose guide">
        <p class="up"><a href="${guideLists[lang]}" data-i18n="nav.guides"></a></p>
        <h1>${guide.heading}</h1>
        ${guide.intro.replace('<p>', '<p class="lead">')}
        <div class="actions">
          ${button(guide)}${guide.print ? '\n          <button class="btn quiet" type="button" data-print data-i18n="guides.print"></button>' : ''}
        </div>
${guide.body}
        <div class="close">
          <h2 data-i18n="final.title"></h2>
          <p data-i18n="final.text"></p>
          <div class="actions">
            ${button(guide)}
            <a class="btn quiet" href="index.html#book-demo" data-i18n="cta.book"></a>
          </div>
        </div>
        <h2 data-i18n="guides.more"></h2>
        <ul>
${own.filter((other) => other !== guide).map((other) => `          <li><a href="${other.address}">${other.heading}</a></li>`).join('\n')}
        </ul>${guide.print ? `\n        <p class="source">CleanProof, ${website.replace('https://', '')}${guide.address}</p>` : ''}
      </div>
    </section>`);
    add(lang, places, guide.print ? html.replace('<body>', '<body class="printed">') : html, guide.updated);
  }
}

// 4. Copy the site, without the form's scripts and without files that Windows and macOS add to folders.
const skipped = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini']);
const handled = new Set([...pages, '_headers', 'robots.txt', 'scripts/form.js', 'scripts/rules.js', 'scripts/translations.js']);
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
for (const [file, html] of Object.entries(made)) write(file, html);

// The visit counter: a script for the pages, and the part that Cloudflare runs. It accepts only addresses that exist.
write('scripts/visit.js', read(root, 'launch', 'visit.js'));
const counted = [...Object.values(made).flatMap((html) => html.match(/rel="canonical" href="https:\/\/[^/]+([^"]+)/)?.[1] ?? []), '/demo/', 'email', 'print'];
write('_worker.js', read(root, 'launch', 'worker.js').replace('new Set([])', `new Set(${JSON.stringify(counted)})`));
write('_routes.json', `${JSON.stringify({ version: 1, include: ['/api/visit'], exclude: [] })}\n`);

// What search engines read first.
write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${website}/sitemap.xml\n`);
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${
  listed.map(({ place, updated }) => `  <url><loc>${website}${place}</loc>${updated ? `<lastmod>${updated}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`);
write(`${indexNowKey}.txt`, indexNowKey);

// Only the inline scripts that are on the pages now may run. Each is named by its fingerprint.
const scripts = new Set([...Object.keys(made), 'demo/index.html'].flatMap((page) => [...read(draft, page).matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .map(([, code]) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`)));
const headers = read(site, '_headers').replace(/^#.*\n/gm, '');
const open = "script-src 'self' 'unsafe-inline'";
const complete = /^\/\*\n(?:  [A-Z][A-Za-z-]+: .+(?:\n|$))+$/.test(headers) && headers.includes(open)
  && ['Content-Security-Policy: ', 'X-Robots-Tag: noindex\n'].every((line) => `${headers}\n`.includes(`\n  ${line}`));
if (!complete) stop(`site/_headers is not complete. It needs "/*", ${open} and X-Robots-Tag: noindex.`);
write('_headers', `${headers.trimEnd()}\n`
  .replace(open, `script-src 'self' ${[...scripts].join(' ')}; connect-src 'self'`) // The visit counter sends to this site only.
  .replace('  X-Robots-Tag: noindex\n', '')
  + hidden.map((place) => `${place}\n  X-Robots-Tag: noindex\n`).join(''));

// 5. Check the result. Only file types a website needs may be in it.
const problems = [];
for (const path of list(draft)) {
  const file = relative(draft, path).split(sep).join('/');
  const expected = ['_headers', '_routes.json', 'robots.txt', 'sitemap.xml', `${indexNowKey}.txt`].includes(file)
    || (/\.(?:html|css|js|svg|webp|jpg|woff2)$|(?:^|\/)OFL\.txt$/.test(file)
    && !/(?:^|\/)\.|\.local\b|(?:^|\/)(?:server|tools|launch)\//.test(file));
  if (!expected) problems.push(`${file} does not belong on the website. Move it out of site/.`);
  if (!expected || !/_headers$|\.(?:html|css|js|svg)$/.test(file)) continue;
  const text = read(path);
  if (/"lastUpdated"\s*:/.test(text)) problems.push(`${file} looks like a copy of launch.local.json. Move it out of site/.`);
  if (file.startsWith('demo/vendor/')) continue;
  const placeholder = text.match(/\[[A-Z][A-Z ]{2,}\]|your-domain/)?.[0];
  if (placeholder) problems.push(`${file} still has the placeholder ${placeholder}`);
  if (/['"`]\/api\/(?!visit['"`])|['"]node:/.test(text)) problems.push(`${file} has code for the form server`);
  if (made[file] && /<(?:form|input|select|textarea)\b/.test(text)) problems.push(`${file} has a form`);
}
const inUse = new Set(Object.values(made).flatMap((html) => [...html.matchAll(/\sdata-i18n(?:-attr)?="([^"]+)"/g)].flatMap(([, keys]) => keys.split(' ').map((key) => key.split(':').at(-1)))));
const used = (words) => Object.fromEntries(Object.entries(words).filter(([key]) => inUse.has(key)));
problems.push(...checkPages(draft, Object.keys(made), { EN: used(EN), LV: used(LV) }).problems);
if (problems.length) stop('the launch version is not right.', problems);

// 6. Everything is fine: replace the last version.
try {
  remove(done);
  renameSync(draft, done);
} catch (error) {
  stop(`dist/launch could not be replaced (${error.code}). Close windows and programs that use it, then try again.`);
}
console.log(`The launch version is ready: ${done}
${Object.keys(made).length} pages, ${listed.length} of them for search engines (${guides.length} guides).
Shown on the site: ${name}, ${email}, ${address || 'no address'}, ${date('en-GB')}
Look at it before you publish: node tools/preview.mjs launch`);
