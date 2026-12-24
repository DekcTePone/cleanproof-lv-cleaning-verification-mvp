// Counts visits on the live site as daily totals. Cloudflare runs this only for /api/visit (see _routes.json in the
// launch version); all pages are plain files and open even if this stops working.
// Kept: the day, the page and the kind of source. Not kept: the IP address, the browser, the address the visitor came
// from, or anything else about the visitor.
const PAGES = new Set([]); // tools/build-launch.mjs writes the site's addresses here.
const SOURCES = [
  ['ai', /chatgpt|openai|perplexity|claude|gemini|copilot/],
  ['google', /google/],
  ['bing', /bing/],
  ['other search', /duckduckgo|yandex|ya\.ru|yahoo|ecosia|qwant|seznam/],
  ['facebook', /facebook|^fb\.|instagram|messenger/],
  ['linkedin', /linkedin|lnkd/],
  ['reddit', /reddit/],
  ['youtube', /youtube|^youtu\.be$/],
  ['github', /github/],
];

export default {
  async fetch(request, env) {
    const { origin, hostname, pathname } = new URL(request.url);
    if (pathname !== '/api/visit') return env.ASSETS.fetch(request);
    const reply = (status) => new Response(null, { status, headers: { 'cache-control': 'no-store' } });
    if (request.method !== 'POST') return reply(405);
    if (request.headers.get('origin') !== origin) return reply(403);
    if (!(Number(request.headers.get('content-length')) <= 500)) return reply(413);

    let visit = null;
    try { visit = JSON.parse(await request.text()); } catch { /* refused below */ }
    if (!PAGES.has(visit?.page)) return reply(400);
    const from = typeof visit.from === 'string' ? visit.from.toLowerCase() : '';
    const source = from === hostname ? 'this site' : SOURCES.find(([, name]) => name.test(from))?.[0] ?? (from ? 'other site' : 'direct');
    const day = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Riga' });
    try {
      await env.VISITS.prepare('INSERT INTO visits (day, page, source, total) VALUES (?, ?, ?, 1) ON CONFLICT DO UPDATE SET total = total + 1')
        .bind(day, visit.page, source).run();
    } catch {
      return reply(503);
    }
    return reply(204);
  },
};
