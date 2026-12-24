// Counts this visit without cookies. launch/worker.js keeps only daily totals. Visitors who ask not to be tracked are not counted.
(() => {
  const page = document.querySelector('link[rel="canonical"]'); // The "page not found" pages have none.
  if (!page || navigator.globalPrivacyControl || navigator.doNotTrack === '1' || navigator.webdriver) return;
  let from = new URLSearchParams(location.search).get('from') ?? ''; // Links in our own posts end with ?from=linkedin and so on.
  try { from ||= new URL(document.referrer).hostname; } catch { /* opened directly */ }
  const count = (what) => navigator.sendBeacon('/api/visit', JSON.stringify({ page: what, from }));

  count(new URL(page.href).pathname);
  document.addEventListener('click', (event) => {
    const link = event.target.closest('a');
    if (link?.pathname === '/demo/') count('/demo/');
    if (link?.protocol === 'mailto:') count('email');
    if (event.target.closest('[data-print]')) count('print');
  });
})();
