// Language switcher and mobile menu. Nothing here sends data anywhere.
(() => {
  // The launch version has no translations.js: each language has its own pages there.
  const languages = typeof EN === 'object' ? { en: EN, lv: LV } : {};
  const root = document.documentElement;
  const find = (selector) => document.querySelectorAll(selector);

  // Browsers can block storage, and then choices simply last for one page.
  const load = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
  const keep = (key, value) => { try { localStorage.setItem(key, value); } catch { /* not remembered */ } };

  const show = (language) => {
    const words = languages[language];
    root.lang = language;
    for (const element of find('[data-i18n]')) element.textContent = words[element.dataset.i18n];
    for (const element of find('[data-i18n-attr]')) {
      for (const pair of element.dataset.i18nAttr.split(' ')) {
        const [name, key] = pair.split(':');
        element.setAttribute(name, words[key]);
      }
    }
    for (const image of find('[data-lv-src]')) {
      image.dataset.enSrc ??= image.getAttribute('src');
      image.src = language === 'lv' ? image.dataset.lvSrc : image.dataset.enSrc;
    }
    for (const button of find('[data-lang]')) button.setAttribute('aria-pressed', String(button.dataset.lang === language));
  };

  // The demo keeps its own languages (cl: cleaner, ml: manager) with the visitor's entries.
  const demoKey = 'cleanproof-demo';
  const tellDemo = (language) => {
    let saved = null;
    try { saved = JSON.parse(load(demoKey)); } catch { /* start fresh */ }
    keep(demoKey, JSON.stringify({ v: 1, ...saved, cl: language, ml: language }));
  };

  // ?lang=lv makes a link that opens in Latvian.
  const asked = new URLSearchParams(location.search).get('lang');
  if (Object.hasOwn(languages, asked ?? '')) keep('cleanproof-lang', asked);
  const chosen = [asked, load('cleanproof-lang')].find((language) => Object.hasOwn(languages, language ?? ''));
  if (chosen && chosen !== 'en') show(chosen);

  for (const button of find('button[data-lang]')) {
    button.addEventListener('click', () => {
      const language = button.dataset.lang;
      show(language);
      keep('cleanproof-lang', language);
      if (load(demoKey)) tellDemo(language);
      if (asked) history.replaceState(null, '', location.pathname + location.hash);
    });
  }
  // In the launch version, the languages are links to the same page in the other language.
  for (const link of find('a[data-lang]')) {
    if (asked === link.lang && asked !== root.lang) location.replace(link.href + location.hash);
    link.addEventListener('click', () => { if (load(demoKey)) tellDemo(link.lang); });
  }
  for (const link of find('a[href^="demo/"], a[href^="/demo/"]')) {
    link.addEventListener('click', () => { if (!load(demoKey)) tellDemo(root.lang); });
  }

  for (const button of find('[data-print]')) button.addEventListener('click', () => print());

  const menu = document.querySelector('.menu');
  const nav = document.getElementById('nav');
  const openMenu = (open) => {
    nav.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', String(open));
  };
  menu.addEventListener('click', () => openMenu(!nav.classList.contains('open')));
  nav.addEventListener('click', (event) => { if (event.target.closest('a')) openMenu(false); });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && nav.classList.contains('open')) { openMenu(false); menu.focus(); }
  });
})();
