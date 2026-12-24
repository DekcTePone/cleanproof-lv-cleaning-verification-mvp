// Checks finished pages: links, files, and texts in both languages. Used by build-site.mjs and build-launch.mjs.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Reads scripts/translations.js of a site.
export const readTexts = (site) => new Function(`${readFileSync(join(site, 'scripts', 'translations.js'), 'utf8')}; return { EN, LV };`)();

const text = (html) => html.replace(/&nbsp;/g, '\u00a0').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ').trim();

export function checkPages(site, pages) {
  const { EN, LV } = readTexts(site);
  const problems = [];
  const used = new Set();

  for (const key of new Set([...Object.keys(EN), ...Object.keys(LV)])) {
    if (!EN[key] || !LV[key]) problems.push(`translation "${key}" is missing in ${EN[key] ? 'Latvian' : 'English'}`);
  }
  for (const page of pages) {
    const html = readFileSync(join(site, page), 'utf8');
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
  return { problems, count: used.size };
}
