// Showcase: a calm, art-first look for Stremio with a bubble menu in the middle.
// Works on top of Stremio's own interface: it reads the real catalogs, library
// and progress, and uses Stremio's own links and actions.
(() => {
  'use strict';
  const root = document.documentElement;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  // Stremio's class names end in a random code, so match on the readable part.
  const part = (name) => `[class^="${name}-"], [class*=" ${name}-"]`;
  const one = (name, el) => $(part(name), el);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const cssUrl = (u) => `url("${String(u).replace(/["\\\n]/g, encodeURIComponent)}")`;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- Arabic ----------
     With Stremio set to Arabic, everything runs from right to left. arabic.js holds the words, the
     helper serves both style sheets turned around, and `side` turns the sums here. The player keeps
     its own direction: time runs from left to right there. */
  const AR = window.showcaseArabic;
  const language = () => { try { return (localStorage.getItem('profile').match(/"interfaceLanguage":"([^"]*)"/) || [])[1] || ''; } catch { return ''; } };
  const isArabic = () => !!AR && /^ar/i.test(language());
  const arabic = isArabic();
  const side = arabic ? -1 : 1;
  const AUTO = arabic ? ' dir="auto"' : ''; // For names and plots, which can be in any language
  const DATES = arabic ? 'ar-EG-u-ca-gregory-nu-latn' : 'en-US';
  // Keeps a name in other letters from mixing up the order of the words around it.
  const iso = (x) => (arabic && x ? `${/\p{L}/u.test(x) ? '\u2068' : '\u2067'}${x}\u2069` : x);
  const tr = (text, ...v) => {
    const w = arabic && AR.words[text];
    if (typeof w === 'function') return w(...v);
    return (w || text).replace(/\{(\d)\}/g, (_, n) => (/\p{L}/u.test(v[n]) && !/\u2068/.test(v[n]) ? iso(v[n]) : v[n]));
  };
  const years = (x) => (arabic && x ? `\u2067${String(x).replace(/-/g, '–')}\u2069` : x);
  const kinds = (list) => (arabic ? list.map((g) => AR.genres[g] || g) : list);
  let turnPage = () => {};
  if (arabic) {
    root.lang = 'ar';
    root.classList.add('sc-ar');
    const sheets = $$('link[rel~="stylesheet"]').filter((x) => /\/(main|showcase)\.css(\?|$)/.test(x.href)).map((x) => {
      const y = document.createElement('link');
      y.rel = 'stylesheet';
      y.href = `${x.href}${x.href.includes('?') ? '&' : '?'}rtl`;
      x.after(y);
      return [x, y];
    });
    turnPage = () => {
      const to = document.body && $(part('player-container')) ? 'ltr' : 'rtl';
      if (root.dir === to) return;
      root.dir = to;
      for (const [x, y] of sheets) { x.media = to === 'ltr' ? 'all' : 'not all'; y.media = to === 'rtl' ? 'all' : 'not all'; }
    };
    turnPage();
    // Stremio asks for "ar-AR" dates. Keep the figures the same everywhere: 2026, not ٢٠٢٦.
    const plain = (l) => (/^ar\b/i.test(String(Array.isArray(l) ? l[0] : l)) ? DATES : l);
    for (const k of ['DateTimeFormat', 'NumberFormat', 'RelativeTimeFormat']) {
      Intl[k] = new Proxy(Intl[k], { construct: (T, [l, o]) => new T(plain(l), o), apply: (T, _, [l, o]) => new T(plain(l), o) });
    }
    for (const k of ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString']) {
      const was = Date.prototype[k];
      Date.prototype[k] = function (l, o) { return was.call(this, plain(l), o); };
    }
  }
  // From right to left, browsers count scrolling below zero. These rows give the distance from their
  // beginning instead, which is what Stremio's arrows and the dragging here expect.
  const levelled = new WeakSet();
  const level = (el) => {
    if (!arabic || !el || levelled.has(el)) return el;
    levelled.add(el);
    const own = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollLeft');
    Object.defineProperty(el, 'scrollLeft', { configurable: true, get() { return Math.abs(own.get.call(el)); }, set(x) { own.set.call(el, root.dir === 'rtl' ? -x : x); } });
    // Chrome jumps ahead when a right-to-left row grows while it glides, so it is moved here, step by step.
    let gliding = 0;
    const stop = () => { cancelAnimationFrame(gliding); gliding = 0; };
    el.scrollBy = (o) => {
      const from = el.scrollLeft;
      const to = Math.max(0, Math.min(el.scrollWidth - el.clientWidth, from + (o.left || 0)));
      stop();
      if (o.behavior !== 'smooth' || calm.matches || Math.abs(to - from) < 1) { el.scrollLeft = to; return; }
      const start = performance.now();
      const step = (now) => {
        const p = Math.min(1, Math.max(0, (now - start) / 480));
        el.scrollLeft = from + (to - from) * (1 - (1 - p) ** 3);
        gliding = p < 1 ? requestAnimationFrame(step) : 0;
      };
      gliding = requestAnimationFrame(step);
    };
    ['pointerdown', 'wheel'].forEach((k) => el.addEventListener(k, stop, { passive: true }));
    let was = el.scrollLeft;
    let wide = el.scrollWidth;
    el.addEventListener('scroll', () => {
      const grown = el.scrollWidth - wide;
      const jump = el.scrollLeft - was - grown;
      if (grown > 0 && was > 0 && Math.abs(jump) < Math.min(grown, el.clientWidth) * .6) el.scrollLeft -= grown; // The same jump, under a wheel or a touchpad.
      was = el.scrollLeft;
      wide = el.scrollWidth;
    }, { passive: true });
    return el;
  };

  const PATHS = {
    synced: '<path d="M4 12h2l2-5 4 10 3-7 1.5 2H20"/>',
    menu: '<circle cx="8" cy="8" r="2.1"/><circle cx="16" cy="8" r="2.1"/><circle cx="8" cy="16" r="2.1"/><circle cx="16" cy="16" r="2.1"/>',
    home: '<path d="M4 11.2 12 4.5l8 6.7V19a1.2 1.2 0 0 1-1.2 1.2h-4.3v-5.7h-5v5.7H5.2A1.2 1.2 0 0 1 4 19z"/>',
    search: '<circle cx="11" cy="11" r="6.2"/><path d="m15.7 15.7 4.3 4.3"/>',
    discover: '<circle cx="12" cy="12" r="8.2"/><path d="m15.4 8.6-2 4.8-4.8 2 2-4.8z"/>',
    library: '<path d="M5 4.5v15M9.5 4.5v15M13.8 5l4.7 14.3"/>',
    calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="2.6"/><path d="M4 10.2h16M8.5 3.5v3.6M15.5 3.5v3.6"/>',
    addons: '<path d="M8.5 3.5v5M15.5 3.5v5M6 8.5h12v2.8a6 6 0 0 1-12 0zM12 17.3v3.2"/>',
    settings: '<path d="M4 8h8.5M17.5 8H20M4 16h2.5M11.500 16H20"/><circle cx="15" cy="8" r="2.4"/><circle cx="9" cy="16" r="2.4"/>',
    stack: '<rect x="7.500" y="3.500" width="12" height="15" rx="2.200"/><path d="M4.500 7v11.300A2.200 2.200 0 0 0 6.700 20.500H15"/>',
    back: '<path d="m14.500 5.500-6.500 6.500 6.500 6.500"/>',
    play: '<path d="M7.500 5.200v13.600L18.800 12z" fill="currentColor" stroke-linejoin="round"/>',
    plus: '<path d="M12 5.500v13M5.500 12h13"/>',
    check: '<path d="m5.500 12.500 4.300 4.300 8.700-9.300"/>',
    episodes: '<rect x="3.500" y="5" width="10.500" height="6" rx="1.600"/><rect x="3.500" y="14" width="10.500" height="6" rx="1.600"/><path d="M17.500 8h3M17.500 17h3"/>',
    info: '<circle cx="12" cy="12" r="8.200"/><path d="M12 11.200v4.600M12 8.100v.1"/>',
    trailer: '<rect x="3.500" y="6" width="17" height="12.500" rx="2.600"/><path d="M10.500 9.700v5l4-2.500z" fill="currentColor"/>',
    checks: '<path d="m3.500 12.500 4 4 8-8.800M12 15.800l.8.700 8-8.800"/>',
    unseen: '<circle cx="12" cy="12" r="8.200"/><path d="M8.500 12h7"/>',
    minus: '<path d="M5.500 12h13"/>',
    close: '<path d="m7 7 10 10M17 7 7 17"/>',
    bin: '<path d="M5 7h14M9.500 7V4.500h5V7M7 7l.8 12.500h8.400L17 7M10.500 10.500v5.500M13.500 10.500v5.500"/>',
    saved: '<path d="M12 4v10.500M7.500 10.500 12 15l4.500-4.500M5 19.500h14"/>',
    trash: '<path d="M4.500 7h15M9.500 7V4.500h5V7M6.500 7l.9 12.500h9.200L17.500 7M10.200 10.500v5.500M13.800 10.500v5.500"/>',
    bell: '<path d="M6.500 16.500V11a5.500 5.500 0 0 1 11 0v5.500l1.500 1.500H5zM10.200 20.500h3.600"/>',
    belloff: '<path d="M6.500 16.500V11a5.500 5.500 0 0 1 11 0v5.500l1.500 1.500H5zM10.200 20.500h3.600M4 4l16 16"/>',
    skip: '<path d="M5 6.200v11.600L13.200 12zM13.200 6.200v11.600L21.400 12z" fill="currentColor"/>',
  };
  if (arabic) for (const n of ['back', 'episodes', 'library']) PATHS[n] = `<g transform="matrix(-1 0 0 1 24 0)">${PATHS[n]}</g>`;
  const icon = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="${n === 'menu' ? 'currentColor' : 'none'}" stroke="${n === 'menu' ? 'none' : 'currentColor'}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${PATHS[n]}</svg>`;

  const MENU = [
    ['board', 'Home', 'home', '#/'],
    ['search', 'Search', 'search', '#/search'],
    ['discover', 'Discover', 'discover', '#/discover'],
    ['collections', 'Collections', 'stack', '#/?collections'],
    ['library', 'Library', 'library', '#/library'],
    ['calendar', 'Calendar', 'calendar', '#/calendar'],
    ['addons', 'Add-ons', 'addons', '#/addons'],
    ['settings', 'Settings', 'settings', '#/settings'],
  ];

  const route = () => (/^#\/?\?collection/.test(location.hash) ? 'collections' : '') || location.hash.replace(/^#\/?/, '').split(/[/?]/)[0].replace('metadetails', 'detail') || 'board';

  // Crossfades a background picture inside an element.
  const fader = (el, seen) => {
    let want;
    const fade = (url) => {
      if (url === want) return;
      want = url;
      if (!url) { $$('.sc-fade', el).forEach((x) => x.classList.remove('in')); return; }
      const im = new Image();
      im.onload = () => {
        if (want !== url) return;
        seen?.(url);
        const n = document.createElement('div');
        n.className = 'sc-fade';
        n.style.backgroundImage = cssUrl(url);
        el.append(n);
        n.offsetWidth;
        n.classList.add('in');
        if (fade.way) { // Going to another season: the picture comes from that side.
          const late = performance.now() - (fade.since ||= performance.now());
          if (late < 1000) n.animate([{ transform: `translateX(${fade.way * side * 3}%) scale(1.07)` }, { transform: 'none' }], { duration: 1000, easing: 'cubic-bezier(.22, 1, .36, 1)' }).currentTime = late;
        }
        setTimeout(() => { while (n.parentNode === el && el.firstChild !== n) el.firstChild.remove(); }, 1100);
      };
      im.src = url;
    };
    // No fade: this very picture has just been slid into place.
    fade.now = (url) => {
      want = url;
      el.innerHTML = '<div class="sc-fade in" style="transition:none"></div>';
      el.firstChild.style.backgroundImage = cssUrl(url);
    };
    return fade;
  };
  const small = (u) => String(u).replace(/(metahub\.space\/background\/)\w+/, '$1small');
  const large = (u) => String(u).replace(/(metahub\.space\/background\/)\w+/, '$1large');

  /* ---------- Room light: the current picture, blurred, behind everything ---------- */
  const glowEl = document.createElement('div');
  glowEl.id = 'sc-glow';
  glowEl.setAttribute('aria-hidden', 'true');
  const fadeGlow = fader(glowEl);
  // Remember the last light, so a page opened directly isn't left in the dark.
  const LIGHT = 'showcase:light';
  const saved = () => { try { return localStorage.getItem(LIGHT); } catch { return null; } };
  const glow = (url) => { fadeGlow(url); if (url) root.style.setProperty('--sc-pic', cssUrl(url)); try { localStorage.setItem(LIGHT, url); } catch { /* not important */ } };

  /* ---------- Bubble menu ---------- */
  const nav = document.createElement('nav');
  nav.id = 'sc-nav';
  nav.setAttribute('aria-label', tr('Main menu'));
  nav.innerHTML = `<button type="button" class="sc-hub" aria-label="${tr('Open menu')}" aria-expanded="false">${icon('menu')}</button>
    <div class="sc-items">${MENU.map(([id, name, ic, href]) => `<a href="${href}" data-id="${id}">${icon(ic)}<span>${tr(name)}</span></a>`).join('')}</div>`;
  const hub = $('.sc-hub', nav);
  const links = $$('a', nav);
  let closing;
  const setOpen = (open) => {
    clearTimeout(closing);
    nav.classList.toggle('open', open);
    hub.setAttribute('aria-expanded', String(open));
    if (!open) links.forEach((a) => a.style.removeProperty('--m'));
  };
  nav.addEventListener('pointerenter', () => setOpen(true));
  nav.addEventListener('pointerleave', () => { closing = setTimeout(() => setOpen(false), 240); });
  nav.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) setOpen(true); });
  nav.addEventListener('focusout', (e) => { if (!nav.contains(e.relatedTarget)) setOpen(false); });
  nav.addEventListener('keydown', (e) => { if (e.key === 'Escape') { setOpen(false); document.activeElement?.blur(); } });
  hub.addEventListener('click', () => setOpen(true));
  // Buttons swell as the pointer gets close.
  nav.addEventListener('pointermove', (e) => {
    if (calm.matches) return;
    links.forEach((a) => {
      const r = a.getBoundingClientRect();
      const d = Math.abs(e.clientX - r.left - r.width / 2) / (r.width || 1);
      a.style.setProperty('--m', (1 + Math.max(0, 1 - d / 2) * 0.34).toFixed(3));
    });
  });
  links.forEach((a) => a.addEventListener('click', () => {
    setTimeout(() => { setOpen(false); a.blur(); }, 160);
    if (a.dataset.id === 'search') focusSearch(20);
  }));
  const focusSearch = (tries) => {
    const box = $$(`${part('search-bar-container')}`).find((b) => b.offsetParent && $('input', b));
    if (box) $('input', box).focus();
    else if (tries) setTimeout(() => focusSearch(tries - 1), 60);
  };
  // Use Stremio's own (translated) names, and hide entries it hides.
  const syncMenu = () => {
    const own = $$(`${part('vertical-nav-bar-container')}`).pop();
    const now = route();
    links.forEach((a) => {
      const id = a.dataset.id;
      const cur = id === now || (id === 'library' && now === 'continuewatching');
      a.classList.toggle('cur', cur);
      if (cur) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      if (!own || id === 'search') return;
      const mine = $$('a', own).find((x) => (x.getAttribute('href') || '').replace(/^#\/?/, '') === a.getAttribute('href').replace(/^#\/?/, ''));
      if (mine && !arabic) { const own1 = mine.title || mine.textContent; const t = { Board: "Home", Addons: "Add-ons" }[own1] || own1; if (t && $('span', a).textContent !== t) $('span', a).textContent = t; }
      a.hidden = !mine && id === 'addons';
    });
  };

  /* ---------- Home hero ---------- */
  const inMinutes = (s) => { const h = String(s).match(/(\d+)\s*h\D*(\d*)/); return h ? h[1] * 60 + +h[2] : parseInt(s, 10) || 0; };
  const minutes = (s) => {
    const n = inMinutes(s);
    return !n ? '' : /h/.test(s) && !arabic ? s : n < 60 ? tr('{0}m', n) : tr('{0}h {1}m', Math.floor(n / 60), String(n % 60).padStart(2, '0'));
  };
  const lasting = (s) => (arabic && inMinutes(s) ? tr('{0} min', inMinutes(s)) : s);
  const link = (m) => m.deepLinks?.metaDetailsVideos || m.deepLinks?.metaDetailsStreams || '#/';
  const facts = (m) => {
    const tag = (c) => (m.links || []).filter((l) => l.category === c).map((l) => l.name);
    const score = tag('imdb')[0];
    return [years(m.releaseInfo), minutes(m.runtime), kinds(tag('Genres').slice(0, 2)).join(tr(', '))].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join('')
      + (score ? `<span class="sc-star" aria-label="${tr('IMDb rating {0}', esc(score))}">★ ${esc(score)}</span>` : '');
  };
  const pickHero = async () => {
    const board = await window.core.getState('board');
    const lists = ['movie', 'series'].map((type) => (board?.catalogs || [])
      .filter((c) => c.type === type && c.content?.type === 'Ready')
      .flatMap((c) => c.content.content)
      .filter((m, i, all) => m.type === type && m.background && m.logo && all.findIndex((x) => x.id === m.id) === i));
    const out = [];
    for (let i = 0; i < 6 && out.length < 6; i++) for (const l of lists) if (l[i] && out.length < 6) out.push(l[i]);
    return out;
  };

  const hero = document.createElement('section');
  hero.id = 'sc-hero';
  hero.setAttribute('aria-label', tr('Featured'));
  hero.innerHTML = '<div class="sc-frame"><div class="sc-art"></div><div class="sc-info"></div></div><div class="sc-shelf"></div>';
  const artEl = $('.sc-art', hero);
  const art = fader(artEl);
  const info = $('.sc-info', hero);
  const shelf = $('.sc-shelf', hero);
  let films = [];
  let at = -1;
  let hold = false;
  let restUntil = 0; // You just turned the page yourself: leave it there for a while.
  const show = (i) => {
    if (i === at || !films[i]) return;
    at = i;
    const m = films[i];
    art(large(m.background));
    if (route() === 'board') glow(small(m.background));
    info.innerHTML = infoOf(m);
    $('img', info).addEventListener('error', (e) => { e.target.replaceWith(Object.assign(document.createElement('strong'), { textContent: m.name, ...(arabic && { dir: 'auto' }) })); });
    paintAdd();
    $$('.sc-tile', shelf).forEach((x, k) => { x.classList.toggle('on', k === i); });
  };
  const infoOf = (m) => `<a class="sc-logo" href="${esc(link(m))}" title="${esc(m.name)}"><img src="${esc(m.logo)}" alt="${esc(m.name)}"></a>
      <p class="sc-facts">${facts(m)}</p>
      <div class="sc-acts"><a class="sc-play" href="${esc(link(m))}">${icon('play')}<span>${tr('Watch')}</span></a>
      <button type="button" class="sc-add">${icon(m.inLibrary ? 'check' : 'plus')}</button></div>`;
  const paintAdd = () => {
    const m = films[at];
    const b = $('.sc-add', info);
    if (!m || !b || b.getAttribute("aria-pressed") === String(!!m.inLibrary)) return;
    b.innerHTML = icon(m.inLibrary ? 'check' : 'plus');
    b.title = tr(m.inLibrary ? 'Remove from library' : 'Add to library');
    b.setAttribute('aria-label', b.title);
    b.setAttribute('aria-pressed', String(!!m.inLibrary));
  };
  info.addEventListener('click', (e) => {
    if (!e.target.closest('.sc-add')) return;
    const m = films[at];
    window.core.dispatch({ action: 'Ctx', args: m.inLibrary ? { action: 'RemoveFromLibrary', args: m.id } : { action: 'AddToLibrary', args: m } });
    films[at] = { ...m, inLibrary: !m.inLibrary };
    paintAdd();
  });
  shelf.addEventListener('pointerover', (e) => { if ('swipe' in hero.dataset) return; const t = e.target.closest('.sc-tile'); if (t) { hold = true; show(+t.dataset.i); } });
  shelf.addEventListener('focusin', (e) => { const t = e.target.closest('.sc-tile'); if (t) { hold = true; show(+t.dataset.i); } });
  shelf.addEventListener('pointerleave', () => { hold = false; });
  shelf.addEventListener('focusout', () => { hold = false; });
  hero.addEventListener('pointermove', (e) => {
    if (calm.matches) return;
    const r = hero.getBoundingClientRect();
    artEl.style.transform = `translate(${((e.clientX - r.left) / r.width - 0.5) * -2.2}%, ${((e.clientY - r.top) / r.height - 0.5) * -2.2}%) scale(1.05)`;
  });
  setInterval(() => {
    if (hold || held || glide?.r.page || Date.now() < restUntil || calm.matches || document.hidden || !films.length || !hero.isConnected || route() !== 'board' || nav.classList.contains('open')) return;
    if (hero.parentNode.scrollTop > 200) return;
    show((at + 1) % films.length);
  }, 9000);

  let picking = false;
  const fillHero = async () => {
    if (picking || !window.core) return;
    picking = true;
    try {
      const next = await pickHero();
      if (next.length < 2) return;
      const same = next.map((m) => m.id).join() === films.map((m) => m.id).join();
      const keep = films[at]?.id;
      films = next;
      if (same) { paintAdd(); return; }
      const tile = (m, i) => `<a class="sc-tile" data-i="${i}" href="${esc(link(m))}" aria-label="${esc(m.name)}"><i style="background-image:${esc(cssUrl(small(m.background)))}"></i><img src="${esc(m.logo)}" alt="" loading="lazy"><em></em></a>`;
      const half = Math.ceil(films.length / 2);
      shelf.innerHTML = `<div class="sc-side">${films.slice(0, half).map(tile).join('')}</div><span class="sc-gap"></span><div class="sc-side">${films.slice(half).map((m, i) => tile(m, i + half)).join('')}</div>`;
      at = -1;
      show(Math.max(0, films.findIndex((m) => m.id === keep)));
      hero.classList.add('ready');
      place();
    } catch (e) { console.warn('Showcase hero:', e); } finally { picking = false; }
  };
  // Ask for fresh catalogs at a gentle pace, and keep asking until there is something to show.
  let lastAsk = 0;
  let askTimer = 0;
  const askHero = () => {
    const wait = lastAsk + (films.length ? 4000 : 500) - Date.now();
    if (wait <= 0) { lastAsk = Date.now(); fillHero(); }
    if ((wait > 0 || !films.length) && !askTimer) askTimer = setTimeout(() => { askTimer = 0; if (route() === "board") askHero(); }, Math.max(wait, 500));
  };
  const boardBox = () => $$('[class*="board-content-"]:not([class*="container"])').pop();
  const putHero = () => {
    const box = boardBox();
    if (!box) return;
    if (hero.parentNode !== box) { box.prepend(hero); box.addEventListener('scroll', place, { passive: true }); }
    else if (box.firstElementChild !== hero) box.prepend(hero);
    hero.classList.toggle('peek', !!one('continue-watching-row', box));
  };

  // The bubble sits between the tiles, then drops to the bottom once you scroll.
  const place = () => {
    const gap = $('.sc-gap', hero);
    const home = route() === 'board' && gap && hero.isConnected && hero.parentNode.scrollTop < 40;
    let y = 0;
    if (home) {
      const r = gap.getBoundingClientRect();
      y = Math.max(0, innerHeight - r.top - r.height / 2);
    }
    nav.classList.toggle('docked', !!home);
    // The profile corner sits inside the corner of the big picture, and makes way for the rows below it.
    const on = route();
    const big = on === 'board' && hero.isConnected ? $('.sc-frame', hero) : on === 'collections' && colEl.dataset.view === 'one' ? oneEl : null;
    const gone = on === 'board' && hero.isConnected ? hero.parentNode.scrollTop : 0;
    const r = big?.getBoundingClientRect();
    if (r?.width) {
      root.style.setProperty('--sc-corner-top', `${Math.round(r.top + gone)}px`);
      root.style.setProperty('--sc-corner-side', `${Math.round(arabic ? r.left : innerWidth - r.right)}px`);
    }
    root.toggleAttribute('data-corner', !!r?.width);
    root.toggleAttribute('data-below', gone > 90);
    nav.style.setProperty('--y', `${y}px`);
  };

  /* ---------- Continue Watching: wide stills with the title art and episode ---------- */
  const okArt = new Map();
  const sharp = new Set();
  const test = (u) => {
    if (!okArt.has(u)) okArt.set(u, new Promise((done) => { const im = new Image(); im.onload = () => { sharp.add(u); done(true); }; im.onerror = () => done(false); im.src = u; }));
    return okArt.get(u);
  };
  const dressRow = (row) => {
    for (const card of $$(part('meta-item-container'), row)) {
      addResume(card);
      const href = $('a', card)?.getAttribute('href') || '';
      if (card.dataset.sc === href) continue;
      card.dataset.sc = href;
      // Marked with data attributes: Stremio rewrites the class list on every hover.
      delete card.dataset.look;
      // No wide artwork: show the whole poster over a blurred copy of itself.
      const wholePoster = () => {
        const src = $('img', card)?.src;
        if (!src || card.dataset.sc !== href) return;
        card.style.setProperty('--sc-bg', cssUrl(src));
        card.dataset.look = 'poster';
      };
      const bits = href.split('/').slice(2).map((x) => { try { return decodeURIComponent(x); } catch { return x; } });
      const [, id = '', video = ''] = bits;
      // "tt123:1:4" is season 1, episode 4; "kitsu:7442:5" is only episode 5.
      const ep = id && video.startsWith(`${id}:`) ? video.slice(id.length + 1).match(/^(?:(\d+):)?(\d+)$/) : null;
      const label = one('title-label', card);
      if (label) { if (ep) label.dataset.ep = ep[1] ? tr('Season {0}, Episode {1}', ep[1], ep[2]) : tr('Episode {0}', ep[2]); else delete label.dataset.ep; }
      if (!/^tt\d+$/.test(id)) { wholePoster(); continue; }
      const bg = `https://images.metahub.space/background/small/${id}/img`;
      const logo = `https://images.metahub.space/logo/medium/${id}/img`;
      test(bg).then((ok) => {
        if (!ok) { wholePoster(); return; }
        if (card.dataset.sc !== href) return;
        card.style.setProperty('--sc-bg', cssUrl(bg));
        card.dataset.look = 'wide';
      });
      test(logo).then((ok) => { if (card.dataset.sc === href) card.style.setProperty('--sc-logo', ok ? cssUrl(logo) : 'none'); });
    }
  };

  /* ---------- One click carries on from where you stopped ---------- */
  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
  const go = (href) => { location.hash = String(href).replace(/^#/, ''); };
  // Takes the place of the page you are on, so Back skips it.
  const swap = (href) => { const to = `#${String(href).replace(/^#/, '')}`; if (to === location.hash) return; swapped = true; location.replace(to); };
  /* Stremio numbers the pages it opens, and its back arrow only goes back from a page with a number.
     Pages opened by this theme, or by a plain link, get theirs here, so the arrow works from all of them. */
  let depth = history.state?.idx ?? 0;
  let swapped = false;
  const mark = () => {
    const n = history.state?.idx;
    if (Number.isInteger(n)) { depth = n; swapped = false; return; }
    if (!swapped) depth++;
    history.replaceState({ usr: null, key: Math.random().toString(36).slice(2, 10), ...history.state, idx: depth }, '');
  };
  const clean = (href) => { try { return decodeURIComponent(href || ''); } catch { return href || ''; } };
  const addResume = (card) => {
    const pic = one('poster-container', card);
    if (!pic || $('.sc-resume', pic)) return;
    card.dataset.resume = '';
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sc-resume';
    b.title = tr('Resume');
    b.setAttribute('aria-label', b.title);
    b.innerHTML = icon('play');
    pic.append(b);
  };
  const cardItem = async (href) => {
    const st = await window.core.getState(route() === 'board' ? 'continue_watching_preview' : 'continue_watching');
    return (st?.items || st?.catalog || []).flat().find((x) => Object.values(x.deepLinks || {}).some((l) => typeof l === 'string' && clean(l) === clean(href)));
  };
  // The add-on you played from most recently, to prefer it when a title has no source yet.
  const usualAddon = () => {
    try {
      const all = JSON.parse(localStorage.getItem('streams'))?.items || [];
      return all.map((x) => x[1]).sort((a, b) => String(b._mtime || b.mtime || '').localeCompare(String(a._mtime || a.mtime || '')))[0]?.streamTransportUrl;
    } catch { return null; }
  };
  // Stremio remembers the source per title on this device. When it has none yet
  // (say, you were watching on another device), look one up in the background.
  const findSource = async (page, alive, load = true) => {
    const [, type, id, video] = page.replace(/^#?\//, '').split('/').map(clean);
    if (!video) return null;
    if (load) window.core.dispatch({ action: 'Load', args: { model: 'MetaDetails', args: { metaPath: { resource: 'meta', type, id, extra: [] }, streamPath: { resource: 'stream', type, id: video, extra: [] }, guessStream: false } } }, 'meta_details');
    const end = Date.now() + 20000;
    let first = 0;
    while (alive() && Date.now() < end) {
      await sleep(200);
      const st = await window.core.getState('meta_details');
      if (st?.selected?.streamPath?.id !== video) continue;
      const groups = st.streams || [];
      const found = groups.filter((g) => g.content?.type === 'Ready').flatMap((g) => g.content.content.map((x) => ({ ...x, addon: g.addon?.transportUrl }))).filter((x) => x.deepLinks?.player && !x.externalUrl);
      const last = found.find((x) => x.lastUsed);
      if (last) return last.deepLinks.player;
      if (found.length && !first) first = Date.now();
      const busy = !groups.length || groups.some((g) => g.content?.type === 'Loading') || st.metaItem?.content?.type === 'Loading';
      if (busy && !(first && Date.now() - first > 5000)) continue;
      const usual = usualAddon();
      return (found.find((x) => usual && x.addon === usual) || found[0])?.deepLinks.player || null;
    }
    return null;
  };
  let turn = 0;
  // A film's page opens on the film itself; this is the way to its list of sources.
  const listPage = (href) => (/^#?\/(meta)?detail(s)?\/movie\//.test(href) && !href.includes('?') ? `${href}?sources` : href);
  const resume = async (card) => {
    const href = $('a', card)?.getAttribute('href');
    if (!href || card.dataset.resume === 'finding') return;
    const mine = ++turn;
    const from = location.hash;
    const alive = () => mine === turn && location.hash === from;
    $$('[data-resume="finding"]').forEach((x) => { x.dataset.resume = ''; });
    card.dataset.resume = 'finding';
    try {
      const links = (await cardItem(href))?.deepLinks || {};
      const page = links.metaDetailsStreams || href;
      const target = links.player || await findSource(page, alive);
      if (alive()) go(target || listPage(page));
    } catch (e) { console.warn('Showcase resume:', e); if (alive()) go(href); } finally { card.dataset.resume = ''; }
  };
  // Play carries on where you stopped; the rest of the card opens the show, at your season.
  const showPage = (type, links) => (type === 'movie' ? links.metaDetailsStreams || links.metaDetailsVideos : links.metaDetailsVideos || links.metaDetailsStreams);
  const openShow = async (card) => {
    const href = $('a', card)?.getAttribute('href');
    if (!href) return;
    const item = await cardItem(href).catch(() => null);
    go((item && showPage(item.type, item.deepLinks)) || href);
  };
  document.addEventListener('click', (e) => {
    if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const card = e.target.closest?.('[data-resume]');
    if (!card || !e.target.closest('a') || e.target.closest(part('dismiss-icon-layer'))) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.target.closest('.sc-resume')) resume(card); else openShow(card);
  }, true);

  /* ---------- The menu behind a right click, or the three dots ---------- */
  const menuEl = document.createElement('div');
  menuEl.id = 'sc-menu';
  menuEl.innerHTML = '<div class="sc-sheet" role="menu" tabindex="-1"></div>';
  const sheet = menuEl.firstChild;
  let menuFrom = null; // The card it belongs to, and what had the focus before
  let menuActs = [];
  const EPISODE = ':is([class^="row-"], [class*=" row-"]) > :is([class^="video-"], [class*=" video-"])';
  const CARD = `${part('meta-item-container')}, .sc-tile, a[data-film], .sc-ep, ${EPISODE}`;
  // Cards on Discover carry only the basics; the rest is in that page's own list.
  let listed = new Map();
  const readListed = async () => {
    const pages = [(await window.core.getState('discover'))?.catalog || []].flat();
    listed = new Map(pages.flatMap((x) => (Array.isArray(x?.content?.content) ? x.content.content : [])).map((x) => [x.deepLinks && link(x), x]));
  };
  // What Stremio itself knows about a card, and the actions it offers for it.
  const cardFacts = (card) => {
    if (card.matches('.sc-tile')) return films[+card.dataset.i];
    if (card.matches('.sc-ep')) {
      const v = f.list[+card.dataset.k];
      if (v?.film) return { id: v.id, type: 'movie', name: v.title, poster: v.poster, releaseInfo: v.year, part: v };
      const own = v && ownRow(v);
      return own && { ...own, episode: v, name: v.title || v.id, poster: v.thumbnail, seasonWatched: f.list.every((x) => x.watched) };
    }
    if (card.dataset.film) return { id: card.dataset.film, type: 'movie', name: $('b, strong', card)?.textContent || '', deepLinks: { metaDetailsStreams: card.getAttribute('href') } };
    const key = Object.keys(card).find((k) => k.startsWith('__reactFiber$'));
    let found = null;
    for (let f = key && card[key], i = 0; f && i < 9; f = f.return, i++) {
      const p = f.memoizedProps;
      if (p?.video && p.onMarkVideoWatched) return { ...p, episode: p.video, name: p.video.title || p.video.id, poster: p.video.thumbnail };
      if (p?.deepLinks && typeof p.name === 'string') found = { ...p, ...found };
    }
    const more = found && typeof found.inLibrary !== 'boolean' && listed.get(link(found));
    return more ? { ...found, ...more } : found;
  };
  // Rows keep an old answer after you add or remove something, so look in the library itself.
  const inLibrary = (p) => {
    try {
      for (const k of ['library_recent', 'library']) {
        const x = JSON.parse(localStorage.getItem(k))?.items?.[p.id];
        if (x) return !x.removed && !x.temp;
      }
      return false;
    } catch { return p.inLibrary; }
  };
  // Plays an episode at once: from its own source when Stremio knows it, or the best one it finds.
  const playEpisode = async (v, download) => {
    const links = v.deepLinks || {};
    const known = download?.deepLinks?.player || links.player;
    if (known) { go(known); return; }
    const mine = ++turn;
    go(links.metaDetailsStreams);
    const here = location.hash;
    const alive = () => mine === turn && location.hash === here;
    const target = await findSource(links.metaDetailsStreams, alive).catch(() => null);
    if (target && alive()) swap(target);
  };
  const episodeList = (card, p) => {
    const v = p.episode;
    const list = v.deepLinks || p.download?.deepLinks ? [['play', v.progress > 0 ? 'Resume' : 'Play', () => (p.row ? playNow(v) : playEpisode(v, p.download))]] : [];
    if (v.upcoming) list.pop();
    if (!v.deepLinks) return list;
    list.push(['episodes', 'Choose a source', () => (p.row || card).click()]);
    list.push(v.watched ? ['unseen', 'Mark as not watched', () => p.onMarkVideoWatched({ id: v.id, released: v.released }, false)] : ['check', 'Mark as watched', () => p.onMarkVideoWatched({ id: v.id, released: v.released }, true)]);
    if (Number.isFinite(v.season)) list.push(['checks', p.seasonWatched ? 'Mark season as not watched' : 'Mark whole season as watched', () => p.onMarkSeasonWatched(v.season, !p.seasonWatched)]);
    if (p.download && p.onRemoveDownload) list.push(['trash', 'Remove download', Object.assign(() => p.onRemoveDownload(p.download.id), { sure: 'Remove it from this computer?' }), true]);
    return list;
  };
  const menuList = (card, p) => {
    if (p.episode) return episodeList(card, p);
    if (p.part) return filmList(p.part);
    const links = p.deepLinks || {};
    const stremio = (value) => (e) => p.optionOnSelect({ type: 'select-option', value, dataset: p.dataset, reactEvent: e, nativeEvent: e });
    const offers = new Map((p.options || []).map((o) => [o.value, o.label]));
    const list = [];
    if ('resume' in card.dataset) list.push(['play', 'Resume', () => resume(card)]);
    else if (offers.has('play')) list.push(['play', p.progress > 0 ? 'Resume' : 'Play', stremio('play')]);
    const page = showPage(p.type, links);
    if (page) list.push(p.type === 'series' ? ['episodes', 'Episodes', () => go(page)] : ['info', 'Details', () => go(page)]);
    const trailer = p.trailerStreams?.[0]?.deepLinks?.player;
    if (trailer) list.push(['trailer', 'Trailer', () => go(trailer)]);
    if (offers.has('watched')) list.push([p.watched ? 'unseen' : 'check', offers.get('watched'), stremio('watched')]);
    if (typeof p.inLibrary === 'boolean' && p.id) {
      const mine = inLibrary(p);
      list.push(mine
        ? ['minus', 'Remove from library', () => window.core.dispatch({ action: 'Ctx', args: { action: 'RemoveFromLibrary', args: p.id } })]
        : ['plus', 'Add to library', () => { const { className, notifications, onClick, onDoubleClick, onSelect, children, ...meta } = p; window.core.dispatch({ action: 'Ctx', args: { action: 'AddToLibrary', args: meta } }); }]);
      if (card.matches('.sc-tile')) { const act = list.at(-1)[2]; list.at(-1)[2] = () => { act(); const i = +card.dataset.i; films[i] = { ...films[i], inLibrary: !mine }; paintAdd(); }; }
    }
    const last = [];
    if (offers.has('dismiss')) last.push(['close', 'resume' in card.dataset ? 'Remove from Continue Watching' : offers.get('dismiss'), stremio('dismiss')]);
    if (offers.has('remove')) last.push(['bin', offers.get('remove'), stremio('remove')]);
    if (last.length) last[0][3] = true; // A thin line before anything that takes something away
    return [...list, ...last];
  };
  const shutMenu = () => {
    if (!menuFrom) return;
    const { card, focus, keys } = menuFrom;
    menuFrom = null;
    delete card.dataset.menu;
    menuEl.classList.remove('open');
    if (keys && focus?.isConnected) focus.focus({ preventScroll: true });
  };
  const openMenu = (card, at) => {
    const p = cardFacts(card);
    const list = p && menuList(card, p);
    if (!list?.length) return false;
    shutMenu();
    menuFrom = { card, focus: document.activeElement, keys: at.keys };
    card.dataset.menu = '';
    menuActs = list.map((x) => x[2]);
    const id = p.id || p._id || '';
    const ep = $('[data-ep]', card)?.dataset.ep;
    const v = p.episode;
    const sub = v ? [v.season && tr('Season {0}', v.season), v.episode && tr('Episode {0}', v.episode)].filter(Boolean).join(tr(', ')) : ep || [years(p.releaseInfo), { movie: tr('Film'), series: tr('Series') }[p.type]].filter(Boolean).join(' · ');
    const poster = typeof p.poster === 'object' ? p.poster?.src : p.poster;
    const wide = !v && /^tt\d+$/.test(id) ? `https://images.metahub.space/background/small/${id}/img` : '';
    sheet.setAttribute('aria-label', p.name);
    sheet.innerHTML = `<header><i style="background-image:${esc([wide, poster].filter(Boolean).map(cssUrl).join(','))}"></i><div><strong${AUTO}>${esc(p.name)}</strong>${sub ? `<small>${esc(sub)}</small>` : ''}</div></header>
      ${list.map(([ic, label, , line], i) => `${line ? '<hr>' : ''}<button type="button" role="menuitem" data-n="${i}">${icon(ic)}<span>${esc(tr(label))}</span></button>`).join('')}`;
    // Opens from the pointer, and always stays inside the window.
    const { offsetWidth: w, offsetHeight: h } = sheet;
    const edge = 12;
    const right = arabic ? at.x - w >= edge : at.x + w > innerWidth - edge; // It opens the way you read.
    const up = at.y + h > innerHeight - edge;
    const x = Math.min(Math.max(edge, right ? at.x - w : at.x), innerWidth - w - edge);
    const y = Math.min(Math.max(edge, up ? at.y - h : at.y), innerHeight - h - edge);
    sheet.style.left = `${x}px`;
    sheet.style.top = `${y}px`;
    sheet.style.transformOrigin = `${Math.min(w, Math.max(0, at.x - x))}px ${Math.min(h, Math.max(0, at.y - y))}px`;
    menuEl.classList.add('open');
    (at.keys ? $('button', sheet) : sheet).focus({ preventScroll: true });
    return true;
  };
  document.addEventListener('contextmenu', (e) => {
    if (e.ctrlKey || e.shiftKey) return;
    let hit = e.target;
    if (menuEl.contains(hit)) { // Already open: a right click elsewhere moves it to that card.
      e.preventDefault();
      if (sheet.contains(hit)) return;
      shutMenu();
      hit = document.elementsFromPoint(e.clientX, e.clientY).find((x) => !menuEl.contains(x));
    }
    const card = hit?.closest?.(CARD);
    if (!card || (route() === 'player' && !card.matches(EPISODE))) return;
    const keys = e.button !== 2;
    const r = card.getBoundingClientRect();
    const at = keys ? { x: r.left + r.width / 2, y: r.top + r.height / 2, keys } : { x: e.clientX, y: e.clientY };
    if (route() === 'discover') {
      e.preventDefault();
      e.stopPropagation();
      readListed().catch(() => {}).then(() => openMenu(card, at));
    } else if (openMenu(card, at)) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  // The three dots next to a title open the same menu.
  document.addEventListener('click', (e) => {
    const dots = e.target.closest?.(part('menu-label-container'));
    const card = dots?.closest(part('meta-item-container'));
    if (!card) return;
    const r = dots.getBoundingClientRect();
    if (openMenu(card, { x: arabic ? r.left : r.right, y: r.bottom + 4, keys: e.detail === 0 })) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  menuEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-n]');
    if (!b) { if (!sheet.contains(e.target)) shutMenu(); return; }
    const act = menuActs[+b.dataset.n];
    if (act.sure && !('sure' in b.dataset)) { b.dataset.sure = ''; $('span', b).textContent = tr(act.sure); return; } // Asks once before it takes anything away.
    shutMenu();
    act(e);
  });
  menuEl.addEventListener('wheel', shutMenu, { passive: true });
  menuEl.addEventListener('pointerover', (e) => { const b = e.target.closest('[data-n]'); if (b) b.focus({ preventScroll: true }); });
  menuEl.addEventListener('keydown', (e) => {
    const all = $$('button', sheet);
    const i = all.indexOf(document.activeElement);
    const to = { ArrowDown: i + 1, ArrowUp: i < 0 ? all.length - 1 : i - 1, Home: 0, End: all.length - 1 }[e.key];
    if (to !== undefined) all[(to + all.length) % all.length].focus();
    else if (e.key === 'Escape' || e.key === 'Tab') shutMenu();
    else if (e.key !== 'Enter' && e.key !== ' ') return;
    if (e.key !== 'Enter' && e.key !== ' ') e.preventDefault();
    e.stopPropagation(); // Arrows and Escape are for the menu only while it is open.
  });
  for (const ev of ['hashchange', 'resize', 'blur']) addEventListener(ev, shutMenu);

  /* ---------- Front Row: the episodes of a show ----------
     The episode you point at fills the screen, the others wait in one row along the bottom.
     Stremio's own page stays underneath, out of sight, and still does the real work: opening
     episodes, changing season, remembering what you watched. */
  const viewEl = document.createElement('div');
  viewEl.id = 'sc-view';
  viewEl.setAttribute('aria-hidden', 'true');
  viewEl.innerHTML = '<div></div><i></i>';
  const fadeView = fader(viewEl.firstChild, (url) => root.style.setProperty('--sc-pic', cssUrl(url)));
  const frontEl = document.createElement('section');
  frontEl.id = 'sc-front';
  frontEl.setAttribute('aria-label', tr('Episodes'));
  frontEl.innerHTML = `<div class="sc-words"><div class="sc-name"></div><p class="sc-when"></p><h1${AUTO}></h1><p class="sc-plot"${AUTO}></p><p class="sc-cast"></p>
      <div class="sc-do"><button type="button" class="sc-go" data-do="play">${icon('play')}<span></span><small></small></button>
      <button type="button" data-do="sources">${icon('episodes')}<span>${tr('Choose a source')}</span></button>
      <button type="button" class="round" data-do="trailer" title="${tr('Trailer')}" aria-label="${tr('Trailer')}" hidden>${icon('trailer')}</button>
      <button type="button" class="round" data-do="library"></button>
      <button type="button" class="round" data-do="about" title="${tr('About the show')}" aria-label="${tr('About the show')}">${icon('info')}</button></div></div>
    <div class="sc-line"><div class="sc-seasons" role="group" aria-label="${tr('Season')}"></div><div class="sc-jumps" role="group" aria-label="${tr('Jump to episodes')}"></div>
      <label class="sc-find">${icon('search')}<input type="text" placeholder="${tr('Find an episode')}" aria-label="${tr('Find an episode')}" spellcheck="false"></label></div>
    <div class="sc-track"></div>
    <button type="button" class="sc-turn" data-turn="-1" aria-label="${tr('Earlier episodes')}">${icon('back')}</button><button type="button" class="sc-turn" data-turn="1" aria-label="${tr('Later episodes')}">${icon('back')}</button>
    <p class="sc-lost">${tr('No episode by that name in this season.')}</p>
    <p class="sc-soon" role="status"><i></i><span></span></p>`;
  const words = $('.sc-words', frontEl);
  const track = $('.sc-track', frontEl);
  const findBox = $('.sc-find input', frontEl);
  const roomy = matchMedia('(min-width: 801px)');
  const f = { id: '', season: null, list: [], shown: [], i: 0, shift: 0, unit: 1, tall: 900, meta: null, last: null, hide: false, got: new Set() };
  const kept = new Map(); // Which episode you were looking at, per season
  const lostEl = $('.sc-lost', frontEl);
  $$('.sc-seasons, .sc-jumps', frontEl).forEach(level);

  const here = () => {
    const [path, query = ''] = location.hash.split('?');
    const [, type = '', id = '', video = ''] = path.replace(/^#\/?/, '').split('/').map(clean);
    const q = new URLSearchParams(query);
    const s = q.get('season');
    return { type, id, video, season: s && Number.isFinite(+s) ? +s : null, sources: q.has('sources') };
  };
  const near = (el, test, most = 9) => {
    const key = el && Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
    for (let x = key && el[key], i = 0; x && i < most; x = x.return, i++) if (x.memoizedProps && test(x.memoizedProps)) return x.memoizedProps;
    return null;
  };
  const page = () => $$(part('details')).filter((x) => one('content', x) && x.offsetParent !== null).pop();
  const ownList = () => near($$(part('panel'), page() || document).pop(), (p) => typeof p.onSeasonSelect === 'function');
  // Stremio's own row for an episode, and what it can do with it.
  const ownRow = (v) => {
    for (const row of $$(EPISODE, page() || document)) {
      const p = near(row, (x) => x.video && x.onMarkVideoWatched);
      if (p?.video.id === v.id) return { ...p, row };
    }
    return null;
  };

  /* Pictures: the large copy where there is one, the show's own artwork where there is none. */
  const inSize = (u, size) => String(u).replace(/(episodes\.metahub\.space\/.*\/)w\d+(?=\.\w+$)/, `$1${size}`).replace(/(image\.tmdb\.org\/t\/p\/)\w+(?=\/)/, `$1${size}`);
  const widths = new Map();
  const wide = (u) => {
    if (!u) return Promise.resolve(0);
    if (!widths.has(u)) widths.set(u, new Promise((done) => { const im = new Image(); im.onload = () => done(im.naturalWidth); im.onerror = () => { widths.delete(u); done(0); }; im.src = u; }));
    return widths.get(u);
  };
  const cardPic = async (v) => {
    if (v.film) { for (const u of v.pics) if (await wide(u)) return u; return ''; }
    for (const u of v.thumbnail ? [inSize(v.thumbnail, 'w1280'), v.thumbnail] : []) if (await wide(u)) return u;
    return f.meta?.background ? small(f.meta.background) : '';
  };
  const veiled = (v) => f.hide && typeof v.season === 'number' && typeof v.episode === 'number' && !v.watched;
  let viewing = '';
  const showView = async (v) => {
    if (v?.film) {
      if (viewing === v.id) return;
      viewing = v.id;
      const first = await cardPic(v);
      if (viewing !== v.id) return;
      viewEl.classList.toggle('soft', !first); // No wide picture anywhere: the poster, out of focus.
      if (!first) fadeView('');
      if (first || (v.poster && await wide(v.poster) && viewing === v.id)) fadeView(first || v.poster);
      return;
    }
    viewEl.classList.remove('soft');
    const cover = f.meta?.background ? large(f.meta.background) : '';
    const key = v && v.thumbnail && !veiled(v) ? v.thumbnail : cover;
    if (viewing === key) return;
    viewing = key;
    const now = () => viewing === key;
    if (key === cover) { fadeView(cover); return; }
    // The row has this picture already, so it can come up at once; the sharpest copy follows.
    const first = await cardPic(v);
    if (!now()) return;
    if (await wide(first) < 640) { fadeView(cover || first); return; }
    if (!now()) return;
    fadeView(first);
    const best = inSize(v.thumbnail, 'original');
    if (best !== first && await wide(best) && now()) fadeView(best);
  };

  // Some logos carry empty space in front or underneath; this says how much, so the lettering starts in line with the words.
  const emptyLeft = (u, under = false) => new Promise((done) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onerror = () => done(0);
    im.onload = () => {
      try {
        const c = document.createElement('canvas');
        const w = c.width = 200;
        const h = c.height = Math.max(1, Math.round((200 * im.naturalHeight) / im.naturalWidth));
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(im, 0, 0, w, h);
        const px = g.getImageData(0, 0, w, h).data;
        let x = 0;
        while (x < w / 2 && !Array.from({ length: h }, (_, y) => px[(y * w + (arabic ? w - 1 - x : x)) * 4 + 3]).some((a) => a > 60)) x++;
        let y = 0;
        if (under) while (y < h / 2 && !Array.from({ length: w }, (_, k) => px[((h - 1 - y) * w + k) * 4 + 3]).some((a) => a > 60)) y++;
        done(under ? [x / w >= 0.5 ? 0 : x / w, y / h >= 0.5 ? 0 : y / h, im.naturalWidth / im.naturalHeight] : x / w >= 0.5 ? 0 : x / w);
      } catch { done(0); }
    };
    im.src = u;
  });

  /* What an episode is to you */
  const dayOf = (d, full = true) => { const t = d ? new Date(d) : null; return t && !Number.isNaN(+t) ? t.toLocaleDateString(DATES, { month: 'short', day: 'numeric', ...(full && { year: 'numeric' }) }) : ''; };
  const left = (v) => { const s = v.film ? v.state : f.last?.state; return s && s.video_id === v.id && s.duration > 0 && s.timeOffset > 0 ? Math.max(1, Math.ceil((s.duration - s.timeOffset) / 60000)) : 0; };
  const isNew = (v) => !v.watched && !v.upcoming && !(v.progress > 0) && Date.now() - Date.parse(v.released) < 14 * 864e5;
  const label = (v) => `${typeof v.episode === 'number' ? `${v.episode}. ` : ''}${v.short || v.title || v.id}`;
  const seasonName = (n) => (n === 0 ? tr('Specials') : tr('Season {0}', n));
  // The episode to carry on with: the one you are in, or else the one after the last you finished.
  const nowAt = (list) => {
    const s = f.last?.state;
    const k = list.findIndex((v) => v.id === s?.video_id);
    if (k >= 0) return list[k].watched && !(list[k].progress > 0) && list[k + 1] && !list[k + 1].upcoming ? k + 1 : k;
    const p = list.findIndex((v) => v.progress > 0);
    if (p >= 0) return p;
    const u = list.findIndex((v) => !v.watched && !v.upcoming);
    return list.some((v) => v.watched) && u >= 0 ? u : 0;
  };

  // Tabs that run on past an edge fade out there.
  const fadeEnds = () => $$('.sc-seasons, .sc-jumps', frontEl).forEach((x) => {
    x.style.setProperty('--a', x.scrollLeft > 2 ? '2.6em' : '0em');
    x.style.setProperty('--b', x.scrollLeft < x.scrollWidth - x.clientWidth - 2 ? '2.6em' : '0em');
  });
  const STEP = 318; // One still and the gap after it, on a window 1600 wide
  const span = () => (frontEl.clientWidth || innerWidth) / f.unit;
  // Whole steps only, so the first still always lines up with the words above it.
  const farEnd = () => Math.max(0, Math.ceil((f.shown.length * STEP - 22 + 144 - span()) / STEP)) * STEP;
  const slide = (to) => {
    const mine = held?.on && held.r.el === track;
    const rolling = glide?.r.el === track;
    if (mine || (rolling && to === f.shift)) { dressTrack(); return; } // Your hand is moving it.
    if (rolling) { halt(); track.classList.remove('still'); }
    f.shift = Math.min(Math.max(0, to), farEnd());
    track.style.translate = `${-f.shift * f.unit * side}px 0`;
    dressTrack();
  };
  // The arrows, and the pictures that are in view or about to be.
  const dressTrack = (shift = f.shift) => {
    $('[data-turn="-1"]', frontEl).disabled = shift < 1;
    $('[data-turn="1"]', frontEl).disabled = shift >= farEnd() - 1;
    const a = Math.floor(shift / STEP) - 2;
    const b = Math.ceil((shift + span()) / STEP) + 2;
    f.shown.slice(Math.max(0, a), b).forEach((k) => {
      const pic = track.children[k] && $('i', track.children[k]); // A film on its own has no cards.
      const v = f.list[k];
      if (v.film && k !== f.i) learn(v.id);
      if (!pic || pic.dataset.for === String(v.thumbnail)) return;
      pic.dataset.for = String(v.thumbnail);
      cardPic(v).then((u) => { if (u && pic.dataset.for === String(v.thumbnail)) { pic.style.backgroundImage = cssUrl(u); pic.classList.add('in'); } });
    });
  };
  const STEPS = (n) => (n <= 30 ? 0 : n <= 200 ? 25 : n <= 500 ? 50 : 100);
  const paintWords = () => {
    const v = f.list[f.i];
    if (!v) return;
    if (v.film) { paintFilm(v); return; }
    const mins = left(v);
    const place = [typeof v.season === 'number' && seasonName(v.season), typeof v.episode === 'number' && tr('Episode {0}', v.episode)].filter(Boolean).join(tr(', '));
    $('.sc-when', words).innerHTML = `<b>${iso(esc(f.meta.name))}  ·  </b>${esc([place, dayOf(v.released), mins ? tr('{0} min left', mins) : lasting(f.meta.runtime)].filter(Boolean).join('  ·  '))}`;
    $('h1', words).textContent = v.title || v.id;
    const plot = $('.sc-plot', words);
    plot.textContent = veiled(v) ? tr('Hidden, because spoilers are turned off in Settings.') : v.overview || (v.upcoming ? tr('This one is not out yet.') : '');
    const b = $('.sc-go', words);
    b.disabled = !!v.upcoming;
    $('span', b).textContent = v.upcoming ? (dayOf(v.released) ? tr('Comes out {0}', dayOf(v.released)) : tr('Not out yet')) : tr(v.progress > 0 ? 'Resume' : v.watched ? 'Watch again' : 'Play');
    $('small', b).textContent = !v.upcoming && mins ? tr('{0} min left', mins) : '';
    paintLibrary(!!f.meta.inLibrary);
  };
  const paintLibrary = (has) => {
    const lib = $('[data-do="library"]', words);
    if (lib.getAttribute('aria-pressed') !== String(has)) {
      lib.innerHTML = icon(has ? 'check' : 'plus');
      lib.setAttribute('aria-pressed', String(has));
      lib.title = tr(has ? 'Remove from library' : 'Add to library');
      lib.setAttribute('aria-label', lib.title);
    }
  };
  const pick = (i, how = '') => {
    const v = f.list[i];
    if (!v) return;
    const moved = i !== f.i || how === 'new';
    f.i = i;
    if (!v.film) kept.set(`${f.id}:${f.season}`, { id: v.id, now: f.list[nowAt(f.list)]?.id });
    [...track.children].forEach((c, k) => { c.classList.toggle('on', k === i); c.tabIndex = k === i ? 0 : -1; if (k === i) c.setAttribute('aria-current', 'true'); else c.removeAttribute('aria-current'); });
    $$('.sc-jumps button', frontEl).forEach((b) => b.setAttribute('aria-pressed', String(i >= +b.dataset.from && i < +b.dataset.to)));
    if (moved) {
      $('.sc-plot', words).classList.remove('whole');
      if (!calm.matches && how !== 'new') $$(`.sc-when, h1, .sc-plot${v.film ? ', .sc-name, .sc-cast' : ''}`, words).forEach((x) => x.animate([{ opacity: 0, transform: 'translateY(.35em)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.22, 1, .36, 1)' }));
    }
    paintWords();
    showView(v);
    // Pointing at a still never moves the row away from under the pointer.
    if (how !== 'point') slide((f.shown.indexOf(i) - 1) * STEP);
  };
  const move = (by) => { const k = f.shown.indexOf(f.i); const to = f.shown[Math.min(f.shown.length - 1, Math.max(0, k + by))]; if (to !== undefined && to !== f.i) pick(to); return to; };

  const cardInside = (v) => `<span class="sc-still"><i class="${veiled(v) ? 'veiled' : ''}"></i>${v.progress > 0 ? `<u style="--p:${Math.min(1, v.progress / 100)}"></u>` : ''}${v.watched ? `<em class="seen" title="${tr('Watched')}">${icon('check')}</em>` : v.upcoming ? `<em>${esc((v.film ? v.released && when(String(v.released).slice(0, 10)) : dayOf(v.released, false)) || tr('Soon'))}</em>` : isNew(v) ? `<em class="new">${tr('New')}</em>` : ''}${f.got.has(v.id) ? `<em class="got" title="${tr('Downloaded')}">${icon('saved')}</em>` : ''}<span class="sc-hit">${icon('play')}</span></span><b${AUTO}>${esc(label(v))}</b>`;
  const narrow = (text) => {
    const want = text.trim().toLowerCase();
    const n = want.match(/^\d+$/) ? +want : null;
    f.shown = f.list.map((v, k) => k).filter((k) => !want || (n !== null && String(f.list[k].episode ?? '').startsWith(want)) || (f.list[k].title || '').toLowerCase().includes(want));
    [...track.children].forEach((c, k) => { c.hidden = !f.shown.includes(k); });
    frontEl.classList.toggle('nothing', !f.shown.length);
    if (!f.shown.length) return;
    const exact = n === null ? -1 : f.shown.find((k) => f.list[k].episode === n) ?? -1;
    if (want) pick(exact >= 0 ? exact : f.shown[0]); else pick(f.i);
  };

  const paintName = (meta) => {
    const name = $('.sc-name', words);
    if (name.dataset.for === meta.id) return;
    name.dataset.for = meta.id;
    name.innerHTML = meta.logo ? `<img src="${esc(meta.logo)}" alt="${esc(meta.name)}">` : `<strong${AUTO}>${esc(meta.name)}</strong>`;
    const art = $('img', name);
    if (art) Promise.all([emptyLeft(meta.logo), art.decode().catch(() => 0)]).then(([part]) => {
      if (!art.isConnected || !part) return;
      const drawn = Math.min(1, (art.clientHeight * art.naturalWidth) / art.naturalHeight / art.clientWidth) || 0;
      art.style.translate = `${-part * drawn * 100 * side}% 0`;
    });
    art?.addEventListener('error', () => { if (name.dataset.for === meta.id) name.innerHTML = `<strong${AUTO}>${esc(meta.name)}</strong>`; });
  };

  const mode = (m) => {
    if (root.dataset.front === m || (!m && !root.dataset.front)) return;
    if (m) root.dataset.front = m; else { delete root.dataset.front; viewing = ''; fadeView(''); }
  };
  const measure = () => {
    const box = page();
    if (!box) return;
    const { clientWidth: w, clientHeight: h } = box;
    f.unit = Math.min(2.6, Math.max(0.8, Math.min(w / 1600, h / 840)));
    // The menu bubble and the back button keep their size, so a small window lifts the row over the one
    // and gives up the show's logo before it reaches the other.
    const lift = Math.max(0, 98 - 98 * f.unit);
    f.tall = (h - lift - 112) / f.unit;
    root.style.setProperty('--fu', `${f.unit}px`);
    root.style.setProperty('--lift', `${lift}px`);
    root.style.setProperty('--tall', f.tall.toFixed(1));
    const tight = f.tall < 685 ? '2' : f.tall < 746 ? '1' : '0';
    if (root.dataset.tight !== tight) root.dataset.tight = tight;
  };
  // The light behind the chosen season slides to the next one: its front edge leaves first, the back edge follows.
  const light = (season, smooth) => {
    const tabs = $('.sc-seasons', frontEl);
    const pill = $('.sc-lit', tabs);
    const on = $(`[data-season="${season}"]`, tabs);
    if (!pill || !on) return;
    $$('[data-season]', tabs).forEach((b) => b.setAttribute('aria-pressed', String(b === on)));
    const left = on.offsetLeft;
    const right = tabs.clientWidth - left - on.offsetWidth;
    if (pill.style.left === `${left}px` && pill.style.right === `${right}px`) return;
    const ahead = left > (parseFloat(pill.style.left) || 0);
    pill.style.transition = !smooth || calm.matches ? 'none' : `left ${ahead ? '.62s .05s' : '.34s'} var(--sc-ease), right ${ahead ? '.34s' : '.62s .05s'} var(--sc-ease)`;
    Object.assign(pill.style, { left: `${left}px`, right: `${right}px` });
    tabs.scrollTo({ left: left - tabs.clientWidth / 2 + on.offsetWidth / 2, behavior: smooth && !calm.matches ? 'smooth' : 'auto' });
  };
  /* Another season of the same show. The frames stay where they are and the pictures roll through them,
     one after the other, towards the season you chose. The words and the big picture follow. */
  const EASE = 'cubic-bezier(.22, 1, .36, 1)';
  const lookBack = (season) => {
    const way = Math.sign((season || 1e9) - (f.season || 1e9));
    const start = Math.round(f.shift / STEP);
    const slots = new Map();
    f.shown.forEach((k, n) => {
      const c = track.children[k];
      if (!c || n - start < -1 || n - start > Math.ceil(span() / STEP)) return;
      const still = $('.sc-still', c).cloneNode(true);
      $('.sc-was', still)?.remove();
      $$('i', still).forEach((x) => { x.style.transition = ''; });
      slots.set(n - start, { still: still.innerHTML, name: $('b:not(.sc-was)', c).textContent, on: c.classList.contains('on') });
    });
    const ghost = words.cloneNode(true);
    ghost.classList.add('sc-ghost');
    ghost.inert = true;
    return { way, slots, ghost };
  };
  const roll = ({ way, slots, ghost }) => {
    const start = Math.round(f.shift / STEP);
    const last = Math.ceil(span() / STEP);
    const wave = (n) => 45 * Math.max(0, way > 0 ? n : Math.floor((span() - 144) / STEP) - n);
    for (let n = -1; n <= last; n++) {
      const old = slots.get(n);
      const k = f.shown[n + start];
      const c = track.children[k];
      const wait = wave(n);
      if (!c && !old) continue;
      if (!c) { // The season you left had more episodes: these frames go.
        const g = document.createElement('div');
        g.className = 'sc-gone';
        g.style[arabic ? 'right' : 'left'] = `calc(var(--fu) * ${72 + (n + start) * STEP})`;
        g.innerHTML = `<span class="sc-still">${old.still}</span><b${AUTO}></b>`;
        $('b', g).textContent = old.name;
        frontEl.insertBefore(g, track);
        g.animate([{ opacity: 0.74, transform: 'none' }, { opacity: 0, transform: `translateX(${way * side * -3}em) scale(.94)` }], { duration: 340, delay: wait * 0.6, easing: 'ease-in', fill: 'both' }).finished.catch(() => {}).then(() => g.remove());
        continue;
      }
      if (!old) { // And here it has more: these come in.
        c.animate([{ opacity: 0, transform: `translateX(${way * side * 5}em) scale(.94)` }, { transform: 'none' }], { duration: 620, delay: wait + 60, easing: EASE, fill: 'backwards' });
        continue;
      }
      const still = $('.sc-still', c);
      const was = document.createElement('span');
      was.className = 'sc-was';
      was.innerHTML = old.still;
      const pic = $(':scope > i', still);
      const rest = $$(':scope > em, :scope > u', still);
      pic.after(was);
      const name = $('b', c);
      const wasName = document.createElement('b');
      wasName.className = 'sc-was';
      if (arabic) wasName.dir = 'auto';
      wasName.textContent = old.name;
      c.append(wasName);
      name.style.visibility = 'hidden';
      rest.forEach((x) => { x.style.visibility = 'hidden'; });
      c.classList.add('rolling');
      const began = performance.now();
      // A frame keeps its old picture until the new one has arrived.
      Promise.race([cardPic(f.list[k]).catch(() => ''), sleep(900)]).then(() => {
        if (!was.isConnected) return;
        const delay = Math.max(0, wait - (performance.now() - began));
        const o = { duration: 640, delay, easing: EASE, fill: 'both' };
        pic.style.transition = 'none';
        pic.before(was); // Now underneath the new one
        const a = pic.animate([{ transform: `translateX(${way * side * 101}%)` }, { transform: 'none' }], o);
        was.animate([{ transform: 'none', filter: 'brightness(1)' }, { transform: `translateX(${way * side * -42}%)`, filter: 'brightness(.35)' }], o);
        rest.forEach((x) => { x.style.visibility = ''; x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: delay + 300, fill: 'backwards' }); });
        name.style.visibility = '';
        wasName.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${way * side * -1.1}em)` }], { duration: 220, delay, easing: 'ease-in', fill: 'both' });
        name.animate([{ opacity: 0, transform: `translateX(${way * side * 1.6}em)` }, { opacity: 1, transform: 'none' }], { duration: 480, delay: delay + 190, easing: EASE, fill: 'backwards' });
        a.finished.catch(() => {}).then(() => { was.remove(); wasName.remove(); pic.style.transition = ''; c.classList.remove('rolling'); a.cancel(); });
      });
    }
    // The white frame moves over from the episode that was chosen before.
    const from = [...slots].find(([, x]) => x.on)?.[0];
    const now = track.children[f.i];
    const then = from !== undefined && track.children[f.shown[from + start]];
    if (then && now && then !== now) {
      now.classList.remove('on'); then.classList.add('on');
      track.offsetWidth;
      now.classList.add('on'); then.classList.remove('on');
    }
    words.after(ghost);
    ghost.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${way * side * -1.6}em)` }], { duration: 200, easing: 'ease-in', fill: 'both' }).finished.catch(() => {}).then(() => ghost.remove());
    $$('.sc-when, h1, .sc-plot', words).forEach((x, n) => x.animate([{ opacity: 0, transform: `translateX(${way * side * 2.2}em)` }, { opacity: 1, transform: 'none' }], { duration: 620, delay: 170 + n * 55, easing: EASE, fill: 'backwards' }));
  };
  const drawFront = (st) => {
    const at = here();
    if (route() !== 'detail') return;
    const mine = st?.selected?.metaPath?.id === at.id && st.selected.metaPath.type === at.type;
    const meta = mine && st.metaItem?.content?.type === 'Ready' ? st.metaItem.content.content : null;
    if (!meta) {
      const failed = mine && (!st.metaItem || st.metaItem.content?.type === 'Err');
      if (at.type === 'movie') { // Another film of the same series keeps the row in place while it loads.
        const mineToo = f.list.some((v) => v.film && v.id === at.id);
        if (!mineToo) { f.sig = ''; f.id = ''; f.list = []; track.innerHTML = ''; root.dataset.film = 'solo'; }
        mode(failed ? '' : !mineToo ? 'wait' : at.sources ? 'sources' : 'row');
        return;
      }
      if (f.id !== at.id) { f.sig = ''; track.innerHTML = ''; }
      mode(!failed && at.type === 'series' && !at.video ? (f.id === at.id && f.sig ? 'row' : 'wait') : f.id === at.id && at.video && !failed ? 'sources' : '');
      return;
    }
    f.meta = meta;
    f.last = st.libraryItem;
    if (at.type === 'movie' && st.selected.streamPath) { drawFilm(st, at, meta); return; }
    delete root.dataset.film;
    if (f.list[0]?.film) { f.id = ''; f.list = []; }
    const own = ownList();
    f.hide = !!own?.hideSpoilers;
    f.got = new Set((own?.title?.items || []).map((x) => x.videoId));
    const videos = meta.videos || [];
    if (at.video) { // Choosing a source: the same picture, with Stremio's list of sources beside it
      const v = at.type !== 'tv' && !meta.behaviorHints?.defaultVideoId && videos.find((x) => x.id === at.video);
      f.id = at.id;
      mode(v ? 'sources' : '');
      if (v) showView(v);
      return;
    }
    if (st.selected.streamPath || !videos.length || at.type === 'tv' || at.type === 'movie' || !$$(EPISODE, page() || document).length) { mode(''); return; }

    const seasons = [...new Set(videos.map((v) => v.season).filter((n) => typeof n === 'number'))].sort((a, b) => (a || 1e9) - (b || 1e9));
    const lastSeason = videos.find((v) => v.id === f.last?.state?.video_id)?.season;
    const season = [at.season, lastSeason].find((n) => n !== null && seasons.includes(n)) ?? seasons.find((n) => n !== 0) ?? seasons[0] ?? null;
    const list = videos.filter((v) => season === null || v.season === season).sort((a, b) => (a.episode ?? 0) - (b.episode ?? 0));
    const fresh = f.id !== at.id || f.season !== season || f.list.length !== list.length || f.list.some((v, k) => v.id !== list[k].id);
    const sig = JSON.stringify([at.id, season, f.hide, meta.inLibrary, f.last?.state, list.map((v) => [v.id, f.got.has(v.id), v.title, v.watched, v.progress, v.upcoming, v.thumbnail, v.overview?.length])]);
    mode(root.dataset.front === 'about' && f.id === at.id && !fresh ? 'about' : 'row');
    const about = root.dataset.front === 'about';
    if (sig === f.sig) { showView(about ? null : f.list[f.i]); return; }
    const before = f.list;
    const hadGot = f.drawn;
    if (fresh) letGo(track);
    const flow = fresh && !about && f.id === at.id && f.season !== season && before.length && !before[0].film && frontEl.offsetParent && !calm.matches ? lookBack(season) : null;
    if (fresh) { fadeView.way = flow?.way || 0; fadeView.since = 0; }
    f.drawn = f.got;
    Object.assign(f, { id: at.id, season, list, sig });

    paintName(meta);
    dressFront(false);
    const tabs = $('.sc-seasons', frontEl);
    const names = '<i class="sc-lit"></i>' + seasons.map((n) => `<button type="button" data-season="${n}">${seasonName(n)}</button>`).join('');
    if (tabs.dataset.html !== names) {
      tabs.dataset.html = names;
      tabs.innerHTML = names;
      light(season, false);
    } else light(season, flow);
    if (!fresh) { // Same episodes, new facts: something was watched, marked or added.
      list.forEach((v, k) => {
        const was = before[k];
        if (['title', 'watched', 'progress', 'upcoming', 'thumbnail'].every((x) => was[x] === v[x]) && hadGot?.has(v.id) === f.got.has(v.id)) return;
        const c = track.children[k];
        c.innerHTML = cardInside(v);
      });
      paintWords();
      slide(f.shift);
      return;
    }
    const step = STEPS(list.length);
    $('.sc-jumps', frontEl).innerHTML = !step ? '' : Array.from({ length: Math.ceil(list.length / step) }, (_, k) => [k * step, Math.min(list.length, (k + 1) * step)])
      .map(([a, b]) => `<button type="button" data-from="${a}" data-to="${b}">${list[a].episode ?? a + 1}–${list[b - 1].episode ?? b}</button>`).join('');
    findBox.value = '';
    frontEl.classList.toggle('few', list.length < 9);
    frontEl.classList.remove('nothing');
    f.shown = list.map((v, k) => k);
    fadeEnds();
    track.classList.add('still'); // A new season starts in place instead of sliding there.
    track.innerHTML = list.map((v, k) => `<button type="button" class="sc-ep" data-k="${k}" title="${esc(label(v))}">${cardInside(v)}</button>`).join('');
    const now = nowAt(list);
    const old = kept.get(`${at.id}:${season}`);
    const back = old && old.now === list[now]?.id ? list.findIndex((v) => v.id === old.id) : -1;
    pick(back >= 0 ? back : now, 'new');
    if (flow) roll(flow);
    track.offsetWidth;
    requestAnimationFrame(() => track.classList.remove('still'));
  };
  /* A film's page: the same screen with one film on it. When the film belongs to a series, the row
     holds the films of that series, and pointing at one shows it the way pointing at an episode does. */
  const told = new Map(); // The other films in the row: Stremio only loads the one that is open.
  const learn = (id) => {
    if (told.has(id) || !/^tt\d+$/.test(id)) return;
    told.set(id, null);
    fetch(`https://v3-cinemeta.strem.io/meta/movie/${id}.json`).then((r) => r.json()).then((r) => { if (r?.meta?.id) { told.set(id, r.meta); askFront(); } }).catch(() => setTimeout(() => told.delete(id), 8000));
  };
  const dressFront = (film, many) => {
    frontEl.setAttribute('aria-label', tr(film ? 'Film' : 'Episodes'));
    findBox.placeholder = tr(film ? 'Find a film' : 'Find an episode');
    findBox.setAttribute('aria-label', findBox.placeholder);
    lostEl.textContent = tr(film ? 'No film by that name in this series.' : 'No episode by that name in this season.');
    const b = $('[data-do="about"]', words);
    b.title = tr(film ? 'About the film' : 'About the show');
    b.setAttribute('aria-label', b.title);
    if (!film) { $('[data-do="trailer"]', words).hidden = true; $('.sc-cast', words).textContent = ''; words.classList.remove('art'); }
  };
  const named = (m, kind) => (m?.links || []).filter((l) => l.category === kind).map((l) => l.name);
  const filmOf = (x, short, n, at, st, seen) => {
    const open = x.id === at.id;
    const m = open ? f.meta : told.get(x.id);
    const state = open ? st.libraryItem?.state : seen.get(x.id);
    const s = status(state);
    const released = m?.released || (x.date ? `${x.date}T12:00:00` : '');
    const has = open && (st.streams || []).some((g) => g.content?.type === 'Ready' && g.content.content.length);
    const pics = [open && f.meta.background && large(f.meta.background), /^tt\d+$/.test(x.id) && filmArt(x.id), x.still] // The same copy for the card and the screen: sizes can hold different pictures.
     .filter((u, i, all) => u && all.indexOf(u) === i);
    return {
      film: true, id: x.id, title: m?.name || x.name || x.id, short, episode: n, released, pics, thumbnail: pics[0] || x.id,
      poster: m?.poster || (/^tt\d+$/.test(x.id) ? filmPoster(x.id) : ''), logo: m ? m.logo || '' : `https://images.metahub.space/logo/medium/${x.id}/img`,
      overview: m?.description || '', runtime: m?.runtime || '', year: m?.releaseInfo || String(released).slice(0, 4), score: named(m, 'imdb')[0] || x.score || '',
      genres: named(m, 'Genres').slice(0, 3), cast: named(m, 'Cast').slice(0, 3), by: named(m, 'Directors').slice(0, 2), known: !!m,
      state, progress: s.part * 100, watched: open ? !!f.meta.watched : s.done,
      upcoming: !has && (released ? Date.parse(released) > Date.now() : !open),
      inLibrary: open ? !!f.meta.inLibrary : inLibrary({ id: x.id }), trailer: !!m?.trailerStreams?.length,
      deepLinks: { metaDetailsStreams: `#/detail/movie/${encodeURIComponent(x.id)}/${encodeURIComponent(open ? st.selected.streamPath.id : x.id)}`, player: open ? f.meta.deepLinks?.player : null },
    };
  };
  const drawFilm = (st, at, meta) => {
    f.hide = false;
    // Its series may already be known from another film in it.
    const set = partOf.get(at.id) || [...partOf.values()].find((x) => x?.films.some((v) => v.id === at.id));
    let all = set?.films.length > 1 && set.films.some((x) => x.id === at.id) ? set.films : null;
    // A series that answers late makes room for its row; never while you are reaching for a button.
    if (all && f.id === at.id && f.list.length === 1 && words.matches(':hover')) { all = null; setTimeout(askFront, 600); }
    const saved1 = near($$(part('panel'), page() || document).pop(), (p) => 'downloadItem' in p, 16)?.downloadItem;
    f.got = new Set(saved1 ? [at.id] : []);
    f.saved = saved1;
    const seen = all ? seenBefore() : new Map();
    const short = all ? shortNames(all.map((x) => x.name)) : [];
    const list = (all || [{ id: at.id, name: meta.name }]).map((x, k) => filmOf(x, short[k], all ? k + 1 : undefined, at, st, seen));
    const mine = Math.max(0, list.findIndex((v) => v.id === at.id));
    const same = f.list.length === list.length && list.every((v, k) => v.id === f.list[k].id);
    const turned = f.id !== at.id;
    root.dataset.film = all ? 'set' : 'solo';
    mode(at.sources ? 'sources' : root.dataset.front === 'about' && !turned ? 'about' : 'row');
    const sig = JSON.stringify([at.id, set?.id, ...list.map((v) => ({ ...v, state: v.state?.timeOffset, got: f.got.has(v.id) }))]);
    const alone = root.dataset.front !== 'row'; // The list of sources and "about" always speak of the film that is open.
    if (sig === f.sig) { if (alone && f.i !== mine) pick(mine); else showView(f.list[f.i]); return; }
    const before = f.list;
    const hadGot = f.drawn;
    f.drawn = f.got;
    Object.assign(f, { id: at.id, season: null, list, sig });
    dressFront(true);
    const tabs = $('.sc-seasons', frontEl);
    const head = all ? `<a class="sc-of" href="#/?collection=${set.id}" title="${tr('See the whole series')}">${icon('stack')}<span${AUTO}>${esc(set.name)}</span><small>${many(all.length)}</small></a>` : '';
    if (tabs.dataset.html !== head) { tabs.dataset.html = head; tabs.innerHTML = head; tabs.scrollLeft = 0; }
    if (all) known.set(set.id, set);
    if (same) {
      list.forEach((v, k) => {
        const was = before[k];
        if (was.watched !== v.watched || was.progress !== v.progress || was.upcoming !== v.upcoming || (v.upcoming && was.released !== v.released) || hadGot?.has(v.id) !== f.got.has(v.id) || was.thumbnail !== v.thumbnail) { track.children[k].innerHTML = cardInside(v); }
      });
      if (turned || alone) pick(mine); else { paintWords(); slide(f.shift); }
      return;
    }
    $('.sc-jumps', frontEl).innerHTML = '';
    findBox.value = '';
    frontEl.classList.toggle('few', list.length < 9);
    frontEl.classList.remove('nothing');
    f.shown = list.map((v, k) => k);
    track.classList.add('still');
    track.innerHTML = all ? list.map((v, k) => `<button type="button" class="sc-ep" data-k="${k}" title="${esc(v.title)}">${cardInside(v)}</button>`).join('') : '';
    if (all && !calm.matches) track.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500 });
    pick(mine, 'new');
    fadeEnds();
    track.offsetWidth;
    requestAnimationFrame(() => track.classList.remove('still'));
  };
  // The film's title art is its title. Plain letters take over where there is no art.
  const nameFilm = async (v) => {
    const name = $('.sc-name', words);
    const key = `${v.id} ${v.logo}`;
    if (name.dataset.for === key) return;
    const other = !String(name.dataset.for).startsWith(`${v.id} `);
    name.dataset.for = key;
    const slow = other && setTimeout(() => { if (name.dataset.for === key) name.innerHTML = ''; }, 90);
    const [ok, look, gap] = v.logo ? await Promise.all([wide(v.logo), titleLook(v.logo), emptyLeft(v.logo, true)]) : [0];
    clearTimeout(slow);
    if (name.dataset.for !== key) return;
    words.classList.toggle('art', !!ok);
    name.innerHTML = ok ? `<img src="${esc(v.logo)}" alt="" class="${look}">` : '';
    const art = $('img', name);
    if (!art || !gap) return;
    // Kept in shares of the picture, so it stays right when the window changes size.
    name.style.setProperty('--shape', gap[2]);
    art.style.setProperty('--dx', -gap[0]);
    art.style.setProperty('--dy', gap[1]);
  };
  const paintFilm = (v) => {
    nameFilm(v);
    const mins = v.progress > 0 ? left(v) : 0;
    $('h1', words).textContent = v.title;
    $('.sc-when', words).innerHTML = [years(v.year), lasting(v.runtime), v.score && `★ ${v.score}`, kinds(v.genres).join(tr(', ')), v.watched && !mins && tr('Watched')].filter(Boolean).map((x) => iso(esc(x))).join('  ·  ').replace('★', '<span class="sc-star">★</span>');
    $('.sc-plot', words).textContent = v.overview || (v.upcoming && v.known ? tr('This one is not out yet.') : '');
    const who = [v.cast.map(iso).join(tr(', ')), v.by.length && tr('Directed by {0}', v.by.map(iso).join(tr(' and ')))].filter(Boolean);
    $('.sc-cast', words).textContent = who.join('  ·  ').length > 82 ? who[0] : who.join('  ·  ');
    const b = $('.sc-go', words);
    b.disabled = !!v.upcoming;
    $('span', b).textContent = v.upcoming ? (dayOf(v.released) ? tr('Comes out {0}', dayOf(v.released)) : tr('Not out yet')) : tr(v.progress > 0 ? 'Resume' : v.watched ? 'Watch again' : 'Play');
    $('small', b).textContent = !v.upcoming && mins ? tr('{0} min left', mins) : '';
    $('[data-do="trailer"]', words).hidden = !v.trailer;
    paintLibrary(v.inLibrary);
  };
  // Buttons work on the film you are looking at, so that film becomes the page first.
  const adopt = async (v) => {
    if (here().id !== v.id) swap(v.deepLinks.metaDetailsStreams);
    for (let i = 0; i < 250; i++, await sleep(40)) {
      if (here().id !== v.id) return null;
      const st = await window.core.getState('meta_details');
      if (st?.selected?.metaPath?.id !== v.id || !st.selected.streamPath) continue;
      if (st.metaItem?.content?.type === 'Ready') { drawFront(st); return st; }
      if (st.metaItem?.content?.type === 'Err') return null;
    }
    return null;
  };
  const filmSources = async (v) => { turn++; soon(''); if (await adopt(v)) go(listPage(f.list[f.i].deepLinks.metaDetailsStreams)); };
  const filmTrailer = async (v) => { const m = (await adopt(v))?.metaItem.content.content; const to = m?.trailerStreams?.[0]?.deepLinks?.player; if (to) go(to); };
  const filmWatched = async (v) => { if (await adopt(v)) near($$(part('secondary'), page()).pop(), (p) => typeof p.onToggleWatched === 'function', 6)?.onToggleWatched(); setTimeout(askFront, 120); setTimeout(askFront, 700); };
  const playFilm = async (v) => {
    const mine = ++turn;
    soon(tr('Starting {0}. You can also pick a source yourself.', v.title));
    const st = await adopt(v);
    const now = f.list.find((x) => x.id === v.id);
    const from = location.hash;
    const alive = () => mine === turn && location.hash === from;
    const page1 = now?.deepLinks.metaDetailsStreams;
    const target = st && page1 && (f.saved?.deepLinks?.player || now.deepLinks.player || await findSource(page1, alive, false).catch(() => null));
    if (mine === turn) soon('');
    if (st && page1 && alive()) go(target || listPage(page1)); // Back from the player lands here again.
  };
  const filmList = (v) => [
    !v.upcoming && ['play', v.progress > 0 ? 'Resume' : 'Play', () => playFilm(v)],
    ['episodes', 'Choose a source', () => filmSources(v)],
    v.trailer && ['trailer', 'Trailer', () => filmTrailer(v)],
    !v.upcoming && [v.watched ? 'unseen' : 'check', v.watched ? 'Mark as not watched' : 'Mark as watched', () => filmWatched(v)],
    v.inLibrary ? ['minus', 'Remove from library', () => { pick(f.list.findIndex((x) => x.id === v.id), 'point'); toLibrary(); }] : ['plus', 'Add to library', () => { pick(f.list.findIndex((x) => x.id === v.id), 'point'); toLibrary(); }],
  ].filter(Boolean);
  let asking = false, askAgain = false;
  const askFront = async () => {
    if (asking) { askAgain = true; return; }
    asking = true;
    try { do { askAgain = false; drawFront(await window.core.getState('meta_details')); } while (askAgain); } catch (e) { console.warn('Showcase episodes:', e); mode(''); } finally { asking = false; }
  };
  const syncFront = () => {
    const box = roomy.matches && window.core && page();
    if (!box) { mode(''); return; }
    const content = one('content', box);
    if (viewEl.parentNode !== box) box.prepend(viewEl);
    if (frontEl.parentNode !== content) content.append(frontEl);
    const was = f.unit;
    measure();
    if (was !== f.unit && f.list.length) { slide(f.shift); light(f.season, false); }
    fadeEnds();
    const at = here();
    if (at.type === 'series' ? !at.video && f.id !== at.id && !root.dataset.front : at.type === 'movie' && !root.dataset.front && f.id !== at.id) { if (at.type === 'movie') root.dataset.film = 'solo'; else delete root.dataset.film; mode('wait'); }
    putAbout();
    askFront();
  };

  /* Your way into an episode */
  const soon = (text) => { frontEl.classList.toggle('finding', !!text); if (text) $('.sc-soon span', frontEl).textContent = text; };
  const openSources = (v) => { if (v.film) { filmSources(v); return; } const own = ownRow(v); if (own) own.row.click(); else go(v.deepLinks.metaDetailsStreams); };
  const playNow = async (v) => {
    if (!v || v.upcoming) return;
    if (v.film) { playFilm(v); return; }
    const own = ownRow(v);
    const known = own?.download?.deepLinks?.player || v.deepLinks?.player;
    if (known) { go(known); return; }
    if (!v.deepLinks?.metaDetailsStreams) return;
    const mine = ++turn;
    openSources(v);
    for (let i = 0; i < 40 && here().video !== v.id; i++) await sleep(25);
    const from = location.hash;
    if (here().video !== v.id) return;
    const alive = () => mine === turn && location.hash === from;
    soon(typeof v.episode === 'number' ? tr('Starting {0}. You can also pick a source yourself.', tr('episode {0}', v.episode)) : tr('Starting it. You can also pick a source yourself.'));
    const target = await findSource(v.deepLinks.metaDetailsStreams, alive, false).catch(() => null);
    if (mine === turn) soon('');
    if (target && alive()) swap(target);
  };
  const toLibrary = async () => {
    const v = f.list[f.i];
    const m = v?.film ? (await adopt(v))?.metaItem.content.content : f.meta;
    if (!m) return;
    window.core.dispatch({ action: 'Ctx', args: m.inLibrary ? { action: 'RemoveFromLibrary', args: m.id } : { action: 'AddToLibrary', args: m } });
    setTimeout(askFront, 120);
    setTimeout(askFront, 700);
  };

  /* About the show: Stremio's own description, genres, cast and buttons, in the place of the words. */
  const backEl = document.createElement('button');
  backEl.type = 'button';
  backEl.id = 'sc-episodes';
  backEl.innerHTML = `${icon('back')}<span>${tr('Episodes')}</span>`;
  backEl.addEventListener('click', () => mode('row'));
  const bellEl = document.createElement('button');
  bellEl.type = 'button';
  bellEl.id = 'sc-bell';
  bellEl.addEventListener('click', () => { ownList()?.onToggleNotifications?.(); setTimeout(askFront, 120); setTimeout(putAbout, 400); });
  const putAbout = () => {
    const host = root.dataset.front === 'about' && $$(part('secondary'), page()).filter((h) => h.closest(part('hero'))).pop();
    if (!host) { backEl.remove(); bellEl.remove(); return; }
    if (backEl.parentNode !== host) host.prepend(backEl);
    const say = tr(f.list[0]?.film ? 'Back' : 'Episodes');
    if ($('span', backEl).textContent !== say) $('span', backEl).textContent = say;
    const can = f.meta?.inLibrary && f.last && !f.list[0]?.film;
    if (!can) { bellEl.remove(); return; }
    const on = !f.last.state.noNotif;
    if (bellEl.getAttribute('aria-pressed') !== String(on)) {
      bellEl.setAttribute('aria-pressed', String(on));
      bellEl.title = tr(on ? 'New episodes: you get a notification' : 'New episodes: no notifications');
      bellEl.setAttribute('aria-label', bellEl.title);
      bellEl.innerHTML = icon(on ? 'bell' : 'belloff');
    }
    if (bellEl.parentNode !== host) host.append(bellEl);
  };

  frontEl.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (e.target.closest('.sc-plot')) { e.target.closest('.sc-plot').classList.toggle('whole'); return; }
    if (!b) return;
    const d = b.dataset;
    if (d.k) { // A finger first chooses, then plays. A mouse has chosen by pointing already.
      const on = +d.k === f.i;
      if (!on) pick(+d.k, 'point');
      if (root.dataset.front === 'about') { mode('row'); return; }
      if (on || e.pointerType !== 'touch') playNow(f.list[+d.k]);
    } else if (d.season) {
      const own = ownList();
      if (+d.season !== f.season) light(d.season, true); // At once, before the episodes are here.
      if (+d.season !== f.season) { if (own) own.onSeasonSelect(+d.season); else swap(`${location.hash.split('?')[0]}?season=${d.season}`); }
    } else if (d.from) {
      const now = nowAt(f.list);
      findBox.value = '';
      narrow('');
      pick(now >= +d.from && now < +d.to ? now : +d.from);
    } else if (d.turn) slide(f.shift + d.turn * Math.max(1, Math.floor((span() - 144) / STEP)) * STEP);
    else if (d.do === 'play') playNow(f.list[f.i]);
    else if (d.do === 'sources') openSources(f.list[f.i]);
    else if (d.do === 'library') toLibrary();
    else if (d.do === 'trailer') filmTrailer(f.list[f.i]);
    else if (d.do === 'about') {
      const v = f.list[f.i];
      if (v?.film) adopt(v).then((st) => { if (st) { mode('about'); putAbout(); } });
      else { mode('about'); showView(null); putAbout(); }
    }
  });
  // The picture follows the pointer after a short rest, so nothing jumps on the way past.
  let resting, px = -1, py = -1;
  frontEl.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || (e.clientX === px && e.clientY === py)) return;
    px = e.clientX; py = e.clientY;
    const c = e.target.closest('.sc-ep');
    if (c === frontEl.over) return;
    frontEl.over = c;
    clearTimeout(resting);
    if (c && (+c.dataset.k !== f.i || root.dataset.front === 'about')) resting = setTimeout(() => { if (!c.isConnected || menuFrom) return; mode('row'); pick(+c.dataset.k, 'point'); }, 220);
  });
  frontEl.addEventListener('pointerleave', () => { clearTimeout(resting); frontEl.over = null; });
  frontEl.addEventListener('focusin', (e) => { const c = e.target.closest('.sc-ep'); if (c?.matches(':focus-visible') && +c.dataset.k !== f.i) pick(+c.dataset.k); });
  let rolled = 0;
  frontEl.addEventListener('wheel', (e) => {
    const by = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX * side : e.deltaY;
    const tabs = e.target.closest('.sc-seasons, .sc-jumps');
    if (tabs && tabs.scrollWidth > tabs.clientWidth + 2) { tabs.scrollLeft += by; return; }
    if (e.ctrlKey || Math.abs(by) < 8 || Date.now() - rolled < 110) return;
    rolled = Date.now();
    clearTimeout(resting);
    if (root.dataset.front === 'about') mode('row');
    move(Math.sign(by));
  }, { passive: true });
  $$('.sc-seasons, .sc-jumps', frontEl).forEach((x) => x.addEventListener('scroll', fadeEnds, { passive: true }));
  findBox.addEventListener('input', () => narrow(findBox.value));
  findBox.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && findBox.value) { findBox.value = ''; narrow(''); e.stopPropagation(); } else if (e.key === 'Escape' || e.key === 'Enter' || e.key === 'ArrowDown') { findBox.blur(); track.children[f.i]?.focus(); e.preventDefault(); e.stopPropagation(); }
  });
  document.addEventListener('keydown', (e) => {
    const m = root.dataset.front;
    if ((m !== 'row' && m !== 'about') || route() !== 'detail' || e.ctrlKey || e.altKey || e.metaKey || menuFrom || nav.classList.contains('open') || $('.modals-container .modal-container')) return;
    const on = document.activeElement;
    if (on?.matches('input, textarea, [contenteditable]')) return;
    if (e.key === 'Escape' && m === 'about') { mode('row'); showView(f.list[f.i]); } else if (m !== 'row') return;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const to = move(e.key === 'ArrowRight' ? side : -side); if (to !== undefined && on?.closest('.sc-track')) track.children[to].focus({ preventScroll: true }); } else if (e.key === 'Enter' && (!on || on === document.body)) playNow(f.list[f.i]);
    else return;
    e.preventDefault();
    e.stopPropagation();
  }, true);

  /* ---------- Player: skip intro, recap and credits, and the next episode ---------- */
  const skipEl = document.createElement('div');
  skipEl.id = 'sc-skip';
  let play = { hash: '' };
  // What Stremio's own control bar currently knows and can do.
  const controls = (host) => {
    const bar = one('control-bar-container', host);
    const key = bar && Object.keys(bar).find((k) => k.startsWith('__reactFiber$'));
    for (let f = key && bar[key], i = 0; f && i < 12; f = f.return, i++) {
      const p = f.memoizedProps;
      if (p && typeof p.onSeekRequested === 'function' && 'nextVideo' in p) return p;
    }
    return null;
  };
  const episodeNow = async () => {
    const st = await window.core.getState('player');
    if (!st?.selected) return undefined;
    const video = st.selected.streamRequest?.path?.id || '';
    const meta = st.selected.metaRequest?.path?.id || '';
    let m = video.match(/^(tt\d+):(\d+):(\d+)$/);
    if (m) return { id: m[1], s: m[2], e: m[3] };
    m = video.match(/^((?:kitsu|mal):\d+):(\d+)$/);
    if (m) return { id: m[1], s: 0, e: m[2] };
    if (/^tt\d+$/.test(meta) && st.seriesInfo) return { id: meta, s: st.seriesInfo.season, e: st.seriesInfo.episode };
    return null;
  };
  const readMarks = async (now) => {
    try {
      let ep;
      for (let i = 0; i < 40 && ep === undefined && play === now; i++) { ep = await episodeNow(); if (ep === undefined) await sleep(250); }
      if (!ep || play !== now) return;
      const set = (await window.core.getState('ctx'))?.profile?.settings || {};
      now.wantNext = set.bingeWatching !== false && set.nextVideoNotificationDuration > 0;
      const r = await fetch(`/__showcase/skips?${new URLSearchParams(ep)}`);
      if (r.ok) now.marks = await r.json();
    } catch (e) { console.warn('Showcase skip:', e); }
  };
  // Keep only timings that make sense for the length of this file.
  const fit = (m, length) => {
    const early = ([a, b]) => b && b - a >= 4000 && b < length * 0.6;
    const end = m.credits.filter(([a]) => a > length * 0.6 && length - a >= 8000).sort((x, y) => y[0] - x[0])[0];
    return {
      recap: m.recap.find(early),
      intro: m.intro.find(early),
      // A scene after the credits is worth stopping at; otherwise they run to the end.
      credits: end && [end[0], end[1] && end[1] > end[0] && length - end[1] > 10000 ? end[1] : null],
    };
  };
  const LABEL = { recap: 'Skip recap', intro: 'Skip intro', credits: 'Skip credits' };
  const drawSkip = (zone, next, show) => {
    const key = [zone, next && next.id].join();
    if (skipEl.dataset.key === key) return;
    skipEl.dataset.key = key;
    const where = next && [next.season && tr('S{0}', next.season), next.episode && tr('E{0}', next.episode)].filter(Boolean).join(' ');
    skipEl.innerHTML = (zone ? `<button type="button" class="sc-pill" data-do="skip">${icon('skip')}<span>${tr(LABEL[zone])}</span></button>` : '')
      + (next ? `<section class="sc-next" aria-label="${tr('Next episode')}">${next.thumbnail ? `<img src="${esc(next.thumbnail)}" alt="">` : ''}
        <div><small>${tr('Next episode')}${where ? ` · ${esc(where)}` : ''}</small><strong${AUTO}>${esc(next.title || show || '')}</strong>
        <p><button type="button" data-do="dismiss">${tr('Dismiss')}</button><button type="button" class="sc-now" data-do="next">${icon('play')}<span>${tr('Watch now')}</span></button></p></div></section>` : '');
    $('img', skipEl)?.addEventListener('error', (e) => e.target.remove());
  };
  const tick = () => {
    if (route() !== 'player') { if (play.hash) { play = { hash: '' }; skipEl.remove(); } return; }
    if (play.hash !== location.hash) { play = { hash: location.hash }; drawSkip(null, null); readMarks(play); }
    const host = $$(part('player-container')).pop();
    const c = host && controls(host);
    if (!c || c.live || !play.marks || !(c.duration > 0) || !Number.isFinite(c.time)) { drawSkip(null, null); return; }
    if (skipEl.parentNode !== host) host.append(skipEl);
    if (play.length !== c.duration) { play.length = c.duration; play.fit = fit(play.marks, c.duration); }
    const still = c.nextVideo?.thumbnail; // Fetched early, so the card never shows up without its picture.
    if (still && play.still !== still) { play.still = still; new Image().src = still; }
    const { recap, intro, credits } = play.fit;
    const own = c.introOutro || {}; // Stremio's own skip button goes first when it has one.
    const inside = (x, last) => x && c.time >= x[0] && c.time < (x[1] ?? last) - 1000;
    const zone = inside(recap, 0) ? 'recap' : inside(intro, 0) && !own.intro ? 'intro' : inside(credits, c.duration + 1000) && !own.outro ? 'credits' : null;
    if (zone !== play.zone) { play.zone = zone; play.since = Date.now(); }
    const next = zone === 'credits' && play.wantNext && !play.dismissed ? c.nextVideo : null;
    play.now = c;
    drawSkip(zone, next, c.metaItem?.content?.name);
    // After a while the button only comes back together with the controls.
    skipEl.classList.toggle('quiet', !next && Date.now() - play.since > 12000);
    // One card is enough: put Stremio's late popup away once ours has been shown.
    const late = one('next-video-popup-container', host);
    if (late && !own.outro && (next || (play.dismissed && zone === 'credits'))) $$(part('button-container'), late).find((b) => !/play-button/.test(b.className))?.click();
  };
  const nextUp = async (c) => {
    if (!c.nextVideo) { c.onSeekRequested(c.duration); return; }
    const links = c.nextVideo.deepLinks || {};
    if (links.player || !links.metaDetailsStreams) { c.onNextVideoRequested(); return; }
    // No matching source remembered: find one here instead of showing the list.
    if (play.busy) return;
    const mine = play;
    mine.busy = true;
    $$("[data-do=\"next\"] span, [data-do=\"skip\"] span", skipEl).forEach((x) => { x.textContent = tr('Opening…'); });
    const target = await findSource(links.metaDetailsStreams, () => play === mine).catch(() => null);
    if (play !== mine) return;
    c.onNextVideoRequested();
    if (target) swap(target);
  };
  skipEl.addEventListener('click', (e) => {
    const what = e.target.closest('[data-do]')?.dataset.do;
    const c = play.now;
    if (!what || !c) return;
    e.stopPropagation();
    document.activeElement?.blur();
    if (what === 'dismiss') play.dismissed = true;
    else if (what === 'next') { nextUp(c); return; }
    else if (play.zone === 'credits' && !play.fit.credits[1]) { nextUp(c); return; }
    else if (play.zone) c.onSeekRequested(play.fit[play.zone][1]);
    if (what !== 'dismiss') drawSkip(null, null); else tick();
  });
  setInterval(() => { try { tick(); } catch (e) { console.warn('Showcase skip:', e); } }, 300);

  /* ---------- Player: subtitles that run early or late are put right ----------
     sync.js (in the helper) works out how far the chosen add-on subtitle is off for this very file.
     The answer goes through Stremio's own subtitle delay, so it shows in the menu, and whatever you
     change there yourself stays on top of it. Subtitles inside the video are already in time. */
  const SYNC = 'showcase:auto-sync'; // "off" when switched off
  const SYNCED = 'showcase:synced'; // The last delay set here, so it isn't taken for one of yours
  const keepIn = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { /* not important */ } return null; };
  const syncOn = () => keepIn(SYNC) !== 'off';
  let opened = ''; // The address the player says it is playing
  let job = null;
  const noteEl = document.createElement('div');
  noteEl.id = 'sc-note';
  noteEl.setAttribute('role', 'status');
  let noteOff;
  const note = (host, title, small) => {
    noteEl.innerHTML = `${icon('synced')}<div><strong>${esc(title)}</strong>${small ? `<small>${esc(small)}</small>` : ''}</div>`;
    if (noteEl.parentNode !== host) host.append(noteEl);
    requestAnimationFrame(() => noteEl.classList.add('on'));
    clearTimeout(noteOff);
    noteOff = setTimeout(() => noteEl.classList.remove('on'), 4500);
  };
  // Stremio's own player object: which subtitle is on, the time, and the delay in use.
  let film = { host: null, ref: null };
  const filmNow = (host) => {
    if (film.host === host && film.ref) return film.ref.current;
    const bar = one('control-bar-container', host);
    const key = bar && Object.keys(bar).find((k) => k.startsWith('__reactFiber$'));
    for (let f = key && bar[key], i = 0; f && i < 40; f = f.return, i++) {
      if (typeof f.type !== 'function' && typeof f.type !== 'object') continue;
      for (let h = f.memoizedState, n = 0; h && typeof h === 'object' && 'next' in h && n < 400; h = h.next, n++) {
        const v = h.memoizedState?.current;
        if (v && typeof v === 'object' && v.state && 'selectedExtraSubtitlesTrackId' in v.state) { film = { host, ref: h.memoizedState }; return v; }
      }
    }
    return null;
  };
  const setDelay = async (j, ms, last) => {
    j.wait = Date.now() + 2000;
    const now = (await window.core.getState('player'))?.streamState;
    if (job !== j && !last) return;
    keepIn(SYNCED, JSON.stringify({ key: j.key, ms }));
    j.set = ms;
    j.wait = Date.now() + 1500;
    window.core.dispatch({ action: 'Player', args: { action: 'StreamStateChanged', args: { state: { ...now, subtitleDelay: ms } } } }, 'player');
  };
  const planned = (plan, t) => { let x = plan[0]; for (const p of plan) if (t >= p.from) x = p; return x.add + x.grow * t; };
  const moved = (ms) => tr(ms > 0 ? '{0} s later' : '{0} s earlier', (Math.abs(ms) / 1000).toFixed(1));
  const subText = async (track) => {
    if (typeof track.content === 'string') return track.content;
    if (track.buffer instanceof ArrayBuffer) return new TextDecoder().decode(track.buffer);
    for (const u of [track.url, track.fallbackUrl]) {
      if (typeof u !== 'string') continue;
      try { const r = await fetch(u); if (r.ok) return await r.text(); } catch { /* try the other one */ }
    }
    throw new Error('subtitle could not be read');
  };
  const work = async (j, v, host) => {
    // What is set right now: nothing, something of ours from before, or your own correction.
    const now = (await window.core.getState('player'))?.streamState?.subtitleDelay || 0;
    let ours = {};
    try { ours = JSON.parse(keepIn(SYNCED)) || {}; } catch { /* nothing kept */ }
    if (job !== j) return;
    j.set = now;
    if (now && ours.ms !== now) { j.state = 'yours'; return; }
    if (now && ours.key !== j.key) await setDelay(j, 0);
    j.state = 'busy';
    const track = (v.state.extraSubtitlesTracks || []).find((x) => x.id === j.id);
    if (!track) throw new Error('subtitle not found');
    const body = await subText(track);
    const url = opened || v.state.stream?.url;
    if (job !== j || !/^https?:/.test(url || '')) return;
    j.stop = new AbortController();
    const r = await fetch('/__showcase/sync', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: j.stop.signal,
      body: JSON.stringify({ url, body, time: v.state.time || 0, torrent: /^https?:\/\/[^/]+:11470\/[0-9a-f]{40}\//i.test(url) }) });
    const found = r.ok ? await r.json() : { how: 'none' };
    if (job !== j) return;
    if (!found.plan) { j.state = 'unsure'; if (j.set && ours.key === j.key) j.plan = null; return; }
    const at = planned(found.plan, v.state.time || 0);
    const varies = found.plan.length > 1 || Math.abs(found.plan[0].grow) > 1e-4;
    // Speech is a rougher ruler than time stamps: leave a subtitle alone that is already close.
    if (!varies && Math.abs(at) < (found.how === 'speech' ? 400 : 150)) { j.state = 'fine'; if (j.set) await setDelay(j, 0); return; }
    j.plan = found.plan;
    j.mine = 0;
    j.state = 'synced';
    j.says = varies ? tr('Follows the film as it goes') : moved(at);
    const same = !varies && Math.abs(at - j.set) < 60; // Still right from last time: no need to say it again
    follow(j, v);
    if (!same) note(host, tr('Subtitles synced'), varies ? j.says : tr('Now {0}', j.says));
  };
  const follow = (j, v) => {
    if (!j.plan || Date.now() < (j.wait || 0)) return;
    const real = v.state.extraSubtitlesDelay;
    const want = Math.round(planned(j.plan, v.state.time || 0) / 50) * 50;
    if (Number.isFinite(real) && Math.abs(real - j.set) > 20) { j.mine += real - j.set; j.set = real; } // You changed it: keep that
    if (Math.abs(want + j.mine - j.set) >= (j.plan.length > 1 || j.plan[0].grow ? 100 : 50)) setDelay(j, want + j.mine).catch(() => {});
  };
  const drop = () => { job?.stop?.abort(); job = null; };
  const watchSubs = () => {
    if (route() !== 'player') { if (job || film.host) { drop(); film = { host: null, ref: null }; opened = ''; } return; }
    const host = $$(part('player-container')).pop();
    const v = host && filmNow(host);
    if (!v) return;
    drawSwitch(host, v);
    const { selectedExtraSubtitlesTrackId: id, stream, duration, time, buffering } = v.state;
    if (!syncOn() || !id || !stream || !(duration > 60000)) { if (job) drop(); return; }
    if (!job || job.id !== id || job.stream !== stream) {
      drop();
      job = { id, stream, state: 'waiting', since: 0, key: `${location.hash.split('/').slice(-2).join('/')}|${id}` };
    }
    // Let the film get going first.
    if (job.state === 'waiting') {
      if (buffering || !(time > 0)) { job.since = 0; return; }
      job.since ||= Date.now();
      if (Date.now() - job.since < 3000) return;
      const j = job;
      j.state = 'starting';
      work(j, v, host).catch((e) => { if (job === j && e.name !== 'AbortError') { j.state = 'unsure'; console.warn('Showcase sync:', e.message); } });
    } else if (job.state === 'synced') follow(job, v);
  };
  const SAYS = { waiting: 'Starting…', starting: 'Starting…', busy: 'Checking the timing…', fine: 'Already in time', unsure: 'No sure match, so nothing was changed', yours: 'Using the delay you set' };
  // The switch sits on top of the settings in Stremio's subtitles menu.
  const drawSwitch = (host, v) => {
    const list = $$(part('subtitles-menu-container'), host).map((m) => one('settings-list', m)).find(Boolean);
    if (!list) return;
    let row = $('.sc-autosync', list);
    if (!row) {
      row = document.createElement('button');
      row.type = 'button';
      row.className = 'sc-autosync';
      row.setAttribute('role', 'switch');
      row.innerHTML = '<span><strong></strong><small></small></span><i></i>';
      $('strong', row).textContent = tr('Auto-sync');
      row.addEventListener('click', (e) => {
        e.stopPropagation();
        const on = !syncOn();
        keepIn(SYNC, on ? 'on' : 'off');
        const j = job;
        if (!on && j?.plan) { const back = j.mine; j.plan = null; setDelay(j, back, true).catch(() => {}).then(watchSubs); } else watchSubs();
        const again = filmNow(host);
        if (again) drawSwitch(host, again);
      });
      list.append(row);
    }
    const on = syncOn();
    const says = !on ? tr('Off') : v.state.selectedSubtitlesTrackId ? tr('Not needed: part of the video') : !v.state.selectedExtraSubtitlesTrackId ? tr('On') : job?.state === 'synced' ? (job.plan?.length > 1 || job.plan?.[0].grow ? job.says : tr('Synced: {0}', job.says)) : tr(SAYS[job?.state] || 'On');
    if (row.getAttribute('aria-checked') !== String(on)) row.setAttribute('aria-checked', String(on));
    const small = $('small', row);
    if (small.textContent !== says) small.textContent = says;
  };
  window.chrome?.webview?.addEventListener?.('message', (e) => {
    if (typeof e.data !== 'string' || !e.data.includes('"path"')) return;
    try { const a = JSON.parse(e.data).args; if (a?.[0] === 'mpv-prop-change' && a[1].name === 'path') opened = String(a[1].data || ''); } catch { /* not for us */ }
  });
  setInterval(() => { try { watchSubs(); } catch (e) { console.warn('Showcase sync:', e); } }, 500);

  /* ---------- Collections: one poster per film series, with its films in order inside ----------
     "#/?collections" is the full list and "#/?collection=264" one series. Stremio reads both
     as Home, so its Back button works and Home keeps its place underneath. */
  const askSets = (q) => fetch(`/__showcase/collections?${new URLSearchParams(q)}`).then((r) => {
    if (r.ok) return r.json();
    throw new Error(`collections: ${r.status}`);
  });
  const filmPoster = (id) => `https://images.metahub.space/poster/small/${id}/img`;
  const filmArt = (id) => `https://images.metahub.space/background/large/${id}/img`;
  const filmPage = (id) => `#/detail/movie/${id}/${id}`;
  const sized = (u, w) => String(u || '').replace(/(image\.tmdb\.org\/t\/p\/)\w+/, `$1${w}`);
  const many = (n) => (arabic ? tr('{0} films', n) : `${n} film${n === 1 ? '' : 's'}`);
  // A series card is a small deck: two of its films wait behind the cover and fan out on hover.
  const setCard = (x) => {
    const back = [x.films[1], x.films[2] || x.films[0]].filter((id, i, all) => id && all.indexOf(id) === i);
    return `<a class="sc-set" href="#/?collection=${x.id}" aria-label="${esc(x.name)}${x.count ? `, ${many(x.count)}` : ''}"><span class="sc-deck">${back.map((id) => `<img class="sc-under" src="${filmPoster(id)}" alt="" loading="lazy">`).join('')}
      <span class="sc-cover"><b${AUTO}>${esc(x.name)}</b><img src="${esc(sized(x.poster, 'w342'))}" alt="" loading="lazy"></span></span><strong${AUTO}>${esc(x.name)}</strong>${x.count ? `<em>${many(x.count)}</em>` : ''}</a>`;
  };
  let sets = null;
  let setsAsked = 0;
  const loadSets = () => {
    if (sets || Date.now() - setsAsked < 15000) return;
    setsAsked = Date.now();
    askSets({}).then((r) => { sets = r; later(); }).catch((e) => console.warn('Showcase:', e));
  };

  // The row on Home, right after Continue Watching. Its heading is a copy of Stremio's own.
  const setRow = document.createElement('section');
  setRow.id = 'sc-sets';
  setRow.setAttribute('aria-label', tr('Collections'));
  const setArrows = () => {
    const strip = $('.sc-strip', setRow);
    const [prev, next] = $$(part('scroll-button'), setRow);
    prev?.classList.toggle('disabled', strip.scrollLeft < 4);
    next?.classList.toggle('disabled', strip.scrollLeft + strip.clientWidth > strip.scrollWidth - 4);
  };
  const putSets = () => {
    const box = boardBox();
    if (!box) return;
    if (!sets) { loadSets(); return; }
    const row = $$(part('board-row'), box).find((r) => one('see-all-container', r) && one('meta-item', r) && !r.matches(part('continue-watching-row')));
    if (!setRow.firstChild) {
      if (!row || !sets.length) return;
      const head = one('header-container', row).cloneNode(true);
      const name = $$(part('title'), head).pop();
      name.textContent = tr('Collections');
      name.title = name.textContent;
      const all = one('see-all-container', head);
      all.href = '#/?collections';
      const strip = level(document.createElement('div'));
      strip.className = 'sc-strip';
      strip.innerHTML = sets.slice(0, 30).map(setCard).join('');
      strip.addEventListener('scroll', setArrows, { passive: true });
      $$(part('scroll-button'), head).forEach((b, i) => b.addEventListener('click', () => strip.scrollBy({ left: (i ? 0.8 : -0.8) * strip.clientWidth, behavior: calm.matches ? 'auto' : 'smooth' })));
      setRow.className = [...row.classList].filter((c) => /^(board-row-(?!poster|square|landscape)|meta-row-container-)/.test(c)).join(" ");
      setRow.append(head, strip);
    }
    const before = one('continue-watching-row', box) || hero;
    if (before.parentNode === box && before.nextElementSibling !== setRow) { before.after(setRow); setArrows(); }
    const w = row && one('meta-item', row).offsetWidth;
    if (w && setRow.dataset.w !== String(w)) { setRow.dataset.w = w; setRow.style.setProperty('--w', `${w}px`); setArrows(); }
  };

  // The two pages.
  const colEl = document.createElement('main');
  colEl.id = 'sc-col';
  colEl.innerHTML = `<section class="sc-all" aria-label="${tr('Collections')}"><header><h1>${tr('Collections')}</h1><label>${icon('search')}<input type="search" placeholder="${tr('Find a film series')}" aria-label="${tr('Find a film series')}" spellcheck="false"></label></header><div class="sc-grid"></div><p class="sc-more" role="status" hidden>${tr('Looking for more…')}</p><p class="sc-none" hidden></p><footer>${tr('Series information from TMDB')}</footer></section>
    <section class="sc-one"></section>`;
  const [allEl, oneEl] = colEl.children;
  const field = $('input', allEl);
  const known = new Map();
  let drawn = '';
  let cameFrom = false;
  const leave = () => { if (cameFrom) history.back(); else go('/'); };

  const more = $('.sc-more', allEl);
  const showGrid = (list, words) => {
    $('.sc-grid', allEl).innerHTML = list.map(setCard).join('');
    const none = $('.sc-none', allEl);
    none.hidden = !!list.length || !more.hidden;
    none.textContent = words ? tr('No film series found for “{0}”.', words) : tr('The list could not be loaded. Check your connection and try again.');
  };
  let typing = 0;
  field.addEventListener('input', () => {
    clearTimeout(typing);
    const words = field.value.trim();
    more.hidden = words.length < 2;
    if (!words) { showGrid(sets || []); return; }
    // The ready list answers at once; everything else TMDB knows follows.
    typing = setTimeout(async () => {
      const still = () => field.value.trim() === words;
      const mine = await askSets({ search: words, near: 1 }).catch(() => []);
      if (!still()) return;
      showGrid(mine, words);
      allEl.scrollTop = 0;
      if (words.length < 2) return;
      const all = await askSets({ search: words }).catch(() => mine);
      if (!still()) return;
      more.hidden = true;
      if (all.length !== mine.length || !all.length) showGrid(all, words);
    }, 200);
  });
  const drawAll = () => {
    if (!sets) { loadSets(); return; }
    if (!$('.sc-grid', allEl).firstChild && !field.value) showGrid(sets);
  };

  // What you've seen, from the library Stremio keeps on this device.
  const seenBefore = () => {
    const out = new Map();
    for (const k of ['library', 'library_recent']) {
      try { for (const [id, it] of Object.entries(JSON.parse(localStorage.getItem(k))?.items || {})) if (/^tt\d+$/.test(id) && it?.state) out.set(id, it.state); } catch { /* nothing kept yet */ }
    }
    return out;
  };
  const status = (s) => {
    const part1 = s && s.duration > 0 ? s.timeOffset / s.duration : 0;
    return { done: !!s && (s.timesWatched > 0 || s.flaggedWatched > 0 || part1 > 0.92), part: part1 > 0.01 && part1 <= 0.92 ? part1 : 0, when: s?.lastWatched || '' };
  };
  const when = (d) => { const t = new Date(`${d}T12:00:00`); return d && !Number.isNaN(+t) ? t.toLocaleDateString(DATES, { month: 'short', year: 'numeric' }) : ''; };
  // "Harry Potter and the Chamber of Secrets" is just "Chamber of Secrets" among its own kind.
  const shortNames = (names) => {
    const same = [...names[0]].findIndex((c, i) => names.some((n) => n[i] !== c));
    const start = names[0].slice(0, same < 0 ? 0 : same);
    const cut = Math.max(...[': ', ' and the ', ' & the '].map((x) => (start.lastIndexOf(x) < 0 ? 0 : start.lastIndexOf(x) + x.length)));
    return cut && names.length > 1 && names.every((n) => n.length > cut) ? names.map((n) => n.slice(cut)) : names;
  };
  // Dark title art would vanish on these dark pages. Plain or thin lettering is shown in white
  // ("dark"); art with a drawing inside keeps its look and gets a light edge ("edge").
  const titleLook = (url) => new Promise((done) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onerror = () => done('');
    im.onload = () => {
      try {
        const w = 160;
        const h = Math.max(1, Math.round((w * im.height) / im.width));
        const c = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d');
        c.drawImage(im, 0, 0, w, h);
        const p = c.getImageData(0, 0, w, h).data;
        let [n, sum, squares, colour] = [0, 0, 0, 0];
        for (let i = 0; i < p.length; i += 4) {
          if (p[i + 3] <= 100) continue;
          const l = p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11;
          n++;
          sum += l;
          squares += l * l;
          colour += Math.max(p[i], p[i + 1], p[i + 2]) - Math.min(p[i], p[i + 1], p[i + 2]);
        }
        const light = sum / n;
        if (!n || !(light < 48 || (light < 80 && colour / n < 42))) return done('');
        return done(n / (w * h) < 0.1 || Math.sqrt(squares / n - light * light) < 32 ? 'dark' : 'edge');
      } catch { return done(''); }
    };
    im.src = url;
  });
  const drawOne = async (id) => {
    let x = known.get(id);
    if (!x) {
      oneEl.innerHTML = `<div class="sc-stage"><div class="sc-art"></div></div><button type="button" class="sc-back" aria-label="${tr('Back')}">${icon('back')}</button><div class="sc-wait" role="status">${tr('Loading…')}</div>`;
      try { x = await askSets({ id }); known.set(id, x); } catch (e) {
        if (drawn === String(id)) $('.sc-wait', oneEl).innerHTML = `<p>${tr('This collection could not be loaded.')}</p><button type="button" class="sc-play" data-again>${tr('Try again')}</button>`;
        return;
      }
      if (drawn !== String(id)) return;
    }
    const seen = seenBefore();
    const today = new Date().toLocaleDateString('sv');
    const short = shortNames(x.films.map((v) => v.name));
    const list = x.films.map((v, i) => ({ ...v, n: i + 1, short: short[i], out: !!v.date && v.date <= today, ...status(seen.get(v.id)) }));
    const ready = list.filter((v) => v.out);
    const open = ready.filter((v) => v.part && !v.done).sort((a, b) => String(b.when).localeCompare(String(a.when)))[0];
    const next = open || ready.find((v) => !v.done) || ready[0];
    const say = !next ? '' : open ? 'Resume {0}' : ready.every((v) => v.done) ? 'Start again with {0}' : next.n === 1 || !ready.some((v) => v.done) ? 'Start with {0}' : 'Continue with {0}';
    const from = [...new Set([list[0], ready[ready.length - 1] || list[0]].map((v) => v.date.slice(0, 4)).filter(Boolean))].join(' – ');
    const scores = ready.map((v) => +v.score).filter(Boolean);
    const score = scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : '';
    oneEl.style.setProperty("--n", list.length);
    oneEl.innerHTML = `<div class="sc-stage"><div class="sc-art"></div></div>
      <button type="button" class="sc-back" aria-label="${tr('Back')}">${icon('back')}</button>
      <div class="sc-about"><h1${AUTO}>${x.logo ? `<img src="${esc(x.logo)}" alt="${esc(x.name)}">` : esc(x.name)}</h1>
        <p class="sc-facts"><span>${many(ready.length)}</span>${list.length > ready.length ? `<span>${tr('{0} coming', list.length - ready.length)}</span>` : ''}${from ? `<span>${years(from)}</span>` : ''}${score ? `<span class="sc-star" aria-label="${tr('Average IMDb rating {0}', score)}">★ ${score}</span>` : ''}</p>
        ${x.about ? `<p class="sc-text"${AUTO}>${esc(x.about)}</p>` : ''}
        ${next ? `<a class="sc-play" href="${filmPage(next.id)}"${open ? ` data-carry="${next.id}"` : ''}>${icon('play')}<span>${tr(say, esc(next.name))}</span></a>` : ''}</div>
      <ol class="sc-path">${list.map((v) => `<li class="${v.done ? 'done' : ''}${v === next ? ' next' : ''}${v.out ? '' : ' later'}"><a href="${filmPage(v.id)}" data-film="${v.id}">
        <span class="sc-poster"><b${AUTO}>${esc(v.name)}</b><img src="${filmPoster(v.id)}" alt="">${v.part ? `<i style="--p:${(v.part * 100).toFixed(1)}%"></i>` : ''}</span>
        <span class="sc-step">${v.done ? icon('check') : v.n}</span><strong title="${esc(v.name)}"${AUTO}>${esc(v.short)}</strong>
        <small>${v.out ? `${v.date.slice(0, 4)}${v.score ? ` <span class="sc-star">★ ${esc(v.score)}</span>` : ''}` : esc(when(v.date) ? tr('Coming {0}', when(v.date)) : tr('Coming soon'))}</small></a></li>`).join('')}</ol>`;
    const logo = $('h1 img', oneEl);
    logo?.addEventListener('error', () => logo.replaceWith(x.name));
    if (logo) titleLook(x.logo).then((look) => { if (look) logo.classList.add(look); });
    const art1 = fader($('.sc-art', oneEl));
    const home = x.art || filmArt(x.films[0].id);
    // A quick version first, then the sharp one once it has arrived.
    let want = '';
    const light = (big, quick, tiny) => {
      want = big;
      if (route() === 'collections') glow(tiny);
      art1(quick);
      test(big).then((ok) => { if (ok && want === big) art1(big); });
    };
    const showSeries = () => light(home, sized(home, 'w1280'), sized(small(home), 'w300'));
    const showFilm = (id) => light(filmArt(id), small(filmArt(id)), small(filmArt(id)));
    showSeries();
    // Pointing at a film brings its own picture up behind it.
    const path = level($('.sc-path', oneEl));
    let waiting = 0;
    const point = (e) => { const a = e.target.closest('[data-film]'); clearTimeout(waiting); if (a) waiting = setTimeout(() => showFilm(a.dataset.film), 180); };
    path.addEventListener('pointerover', point);
    path.addEventListener('focusin', point);
    path.addEventListener('pointerleave', () => { clearTimeout(waiting); waiting = setTimeout(showSeries, 500); });
    // Long series scroll sideways: start at the film that's up next.
    const li = $('.next', path);
    if (li && path.scrollWidth > path.clientWidth + 4) path.scrollLeft = (li.offsetLeft - path.clientWidth / 2 + li.offsetWidth / 2) * side;
    path.addEventListener('wheel', (e) => { if (path.scrollWidth > path.clientWidth + 4 && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); path.scrollLeft += e.deltaY; } }, { passive: false });
  };
  colEl.addEventListener('error', (e) => { if (e.target.matches?.('.sc-under, .sc-cover img, .sc-poster img')) e.target.remove(); }, true);
  setRow.addEventListener('error', (e) => { if (e.target.matches?.('.sc-under, .sc-cover img')) e.target.remove(); }, true);
  colEl.addEventListener('click', async (e) => {
    if (e.target.closest('.sc-back')) { leave(); return; }
    if (e.target.closest('[data-again]')) { drawOne(Number(drawn)); return; }
    const a = e.target.closest('[data-carry]');
    if (!a || e.button || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    if (a.classList.contains('busy')) return;
    a.classList.add('busy');
    $('span', a).textContent = tr('Opening…');
    const from = location.hash;
    const page = filmPage(a.dataset.carry);
    const target = await findSource(page, () => location.hash === from).catch(() => null);
    if (location.hash === from) go(target || listPage(page));
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && route() === 'collections' && !nav.classList.contains('open')) { e.stopPropagation(); if (field.value && document.activeElement === field) { field.value = ''; field.dispatchEvent(new Event('input')); } else leave(); } }, true);
  const drawCollections = (entered) => {
    const id = (location.hash.match(/\?collection=(\d+)/) || [])[1];
    colEl.dataset.view = id ? 'one' : 'all';
    if (!id) { drawn = 'all'; drawAll(); if (saved()) glow(saved()); return; }
    if (drawn === id && !entered) return;
    drawn = id;
    drawOne(Number(id));
  };

  // On a film's own page: which series it belongs to, and which part it is.
  const partEl = document.createElement('a');
  partEl.id = 'sc-part';
  const partOf = new Map();
  const putPart = () => {
    const film = (location.hash.match(/^#\/?(?:detail|metadetails)\/movie\/(tt\d+)/) || [])[1];
    const x = film && partOf.get(film);
    if (film && x === undefined) {
      partOf.set(film, null);
      askSets({ film }).then((r) => { partOf.set(film, r); later(); }).catch((e) => console.warn('Showcase:', e));
    }
    const n = x && x.films.length > 1 ? x.films.findIndex((v) => v.id === film) + 1 : 0;
    const host = n && $$(part('secondary')).filter((h) => h.closest(part('hero')) && h.offsetParent).pop();
    if (!host) { partEl.remove(); return; }
    if (partEl.dataset.for !== film) {
      partEl.dataset.for = film;
      partEl.href = `#/?collection=${x.id}`;
      partEl.title = tr('{0}: see all {1} in order', x.name, many(x.films.length));
      partEl.innerHTML = `${icon('stack')}<span${AUTO}>${esc(x.name)}</span><small>${tr('{0} of {1}', n, x.films.length)}</small>`;
      known.set(x.id, x);
    }
    if (partEl.parentNode !== host) host.append(partEl);
  };

  /* ---------- Posters and stills tilt under the pointer ---------- */
  const TILT = `.sc-tile, .sc-poster, ${part('poster-container')}`;
  let tilted;
  const flat = () => { tilted?.style.removeProperty('--rx'); tilted?.style.removeProperty('--ry'); tilted = null; };
  document.addEventListener('pointermove', (e) => {
    if (calm.matches || route() === 'player') return;
    const n = e.target.closest?.(TILT);
    if (n !== tilted) flat();
    if (!n) return;
    tilted = n;
    const r = n.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    n.style.setProperty('--rx', `${(-y * 12).toFixed(1)}deg`);
    n.style.setProperty('--ry', `${(x * 14).toFixed(1)}deg`);
    n.style.setProperty('--sx', `${((x + 0.5) * 100).toFixed(0)}%`);
    n.style.setProperty('--sy', `${((y + 0.5) * 100).toFixed(0)}%`);
  }, { passive: true });

  /* ---------- Rows you can drag ----------
     Hold a row and move it. It follows the pointer, glides on when you let go, and comes to rest with
     a card lined up at the edge. The big picture on Home turns like a page in the same way. */
  const STRIPS = `${part('meta-items-container')}, .sc-strip, .sc-path, .sc-seasons, .sc-jumps`;
  let held = null; // Being held right now
  let glide = null; // Still moving by itself
  let dragged = false; // The click that ends a drag must not open anything
  // Past the end a row gives way a little, then less and less.
  const soft = (over, wide) => { const most = Math.min(260, wide * 0.2); return Math.sign(over) * most * (1 - 1 / (Math.abs(over) * 0.5 / most + 1)); };
  const split = (x, end) => { const inside = Math.min(end, Math.max(0, x)); return [inside, x - inside]; };
  const stripReel = (el) => ({
    el,
    at: () => el.scrollLeft,
    end: () => el.scrollWidth - el.clientWidth,
    start: () => { el.style.scrollSnapType = 'none'; el.style.scrollBehavior = 'auto'; },
    put: (x) => {
      const [inside, over] = split(x, el.scrollWidth - el.clientWidth);
      el.scrollLeft = inside;
      el.style.translate = over ? `${-soft(over, el.clientWidth) * side}px 0` : '';
    },
    rest: (x) => {
      const end = el.scrollWidth - el.clientWidth;
      if (x <= 0 || x >= end || el.matches('.sc-seasons, .sc-jumps')) return split(x, end)[0];
      const items = [...el.children].filter((c) => c.offsetWidth);
      const edge = (c) => (arabic ? -c.offsetLeft - c.offsetWidth : c.offsetLeft);
      const stops = items.map((c) => edge(c) - edge(items[0])).filter((v) => v < end).concat(end);
      return stops.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
    },
    stop: () => { el.style.translate = el.style.scrollSnapType = el.style.scrollBehavior = ''; },
  });
  const trackReel = {
    el: track,
    at: () => f.shift * f.unit,
    end: () => farEnd() * f.unit,
    start: () => track.classList.add('still'),
    put: (x) => {
      const [inside, over] = split(x, farEnd() * f.unit);
      track.style.translate = `${(-inside - soft(over, frontEl.clientWidth)) * side}px 0`;
      if (held?.on) f.shift = inside / f.unit;
      dressTrack(inside / f.unit);
    },
    rest: (x) => split(Math.round(x / f.unit / STEP) * STEP, farEnd())[0] * f.unit,
    aim: (x) => { f.shift = Math.round(x / f.unit / STEP) * STEP; },
    stop: () => { slide(f.shift); track.offsetWidth; track.classList.remove('still'); },
  };

  // The big picture: the one before or after comes in from the side with its own title.
  const page1 = { art: null, info: null, to: -1, way: 0 };
  const heroReel = {
    el: hero,
    page: true,
    at: () => 0,
    start: () => { hero.dataset.swipe = ''; },
    put: (x) => {
      const wide = artEl.parentNode.clientWidth;
      const way = Math.sign(x);
      if (way && way !== page1.way) {
        page1.art?.remove(); page1.info?.remove();
        page1.way = way;
        page1.to = (at + way + films.length) % films.length;
        const m = films[page1.to];
        page1.art = document.createElement('div');
        page1.art.className = 'sc-turned';
        page1.art.innerHTML = '<i></i>';
        const pic = page1.art.firstChild;
        pic.style.transform = artEl.style.transform;
        pic.style.backgroundImage = `${cssUrl(large(m.background))}, ${cssUrl(small(m.background))}`;
        test(large(m.background));
        page1.info = document.createElement('div');
        page1.info.className = 'sc-info';
        page1.info.inert = true;
        page1.info.innerHTML = infoOf(m);
        artEl.after(page1.art);
        info.after(page1.info);
      }
      const go = Math.max(-wide, Math.min(wide, x));
      const far = Math.abs(go) / wide;
      artEl.style.translate = `${-go * 0.35 * side}px 0`;
      info.style.translate = `${-go * side}px 0`;
      info.style.opacity = Math.max(0, 1 - far * 1.7);
      if (!page1.way) return;
      page1.art.style.translate = `${(page1.way * wide - go) * side}px 0`;
      page1.info.style.translate = `${(page1.way * wide - go) * 0.55 * side}px 0`;
      page1.info.style.opacity = Math.max(0, far * 1.7 - 0.7);
    },
    // Far enough, or a quick flick: turn the page. Otherwise it falls back.
    land: (x, speed) => {
      const wide = artEl.parentNode.clientWidth;
      const way = Math.sign(x);
      return way && (Math.abs(x) > wide * 0.24 || speed * way > 0.45) && speed * way > -0.25 ? way * wide : 0;
    },
    stop: (x) => {
      const old = [page1.art, page1.info];
      if (x && page1.way) {
        const m = films[page1.to];
        restUntil = Date.now() + 9000;
        art.now(sharp.has(large(m.background)) ? large(m.background) : small(m.background));
        show(page1.to);
        // Its own title stays up until the real one is ready to be drawn.
        const logo = $('img', info);
        Promise.resolve(logo?.decode?.()).catch(() => {}).then(() => old.forEach((n) => n?.remove()));
      } else old.forEach((n) => n?.remove());
      Object.assign(page1, { art: null, info: null, to: -1, way: 0 });
      artEl.style.translate = info.style.translate = info.style.opacity = '';
      delete hero.dataset.swipe;
    },
  };

  const reelAt = (e) => {
    const n = e.target;
    if (!n.closest || route() === 'player' || n.closest('input, textarea, select')) return null;
    if (n.closest('.sc-track')) return farEnd() > 0 ? trackReel : null;
    if (n.closest('#sc-hero')) return films.length > 1 ? heroReel : null;
    // A finger already scrolls these by itself.
    const el = e.pointerType === 'mouse' && n.closest(STRIPS);
    return !el || el.scrollWidth < el.clientWidth + 5 ? null : glide?.r.el === el ? glide.r : stripReel(el);
  };
  const halt = () => { cancelAnimationFrame(glide?.frame); const g = glide; glide = null; if (g) delete g.r.el.dataset.moving; return g; };
  // Ends whatever a row is doing, at once: its content has changed, or something else moves it now.
  const letGo = (el) => {
    if (glide && (!el || glide.r.el === el)) { const g = halt(); g.r.stop(g.to); }
    if (held && (!el || held.r.el === el)) { const h = held; held = null; if (h.on) { delete root.dataset.grab; delete h.r.el.dataset.moving; h.r.stop(0); } }
  };
  // A spring without a bounce: it starts at the speed of your hand and slows down into its place.
  const settle = (r, from, to, speed, pull) => {
    r.aim?.(to);
    if (calm.matches) { r.put(to); delete r.el.dataset.moving; r.stop(to); return; }
    const g = { r, x: from, to, frame: 0 };
    const began = performance.now();
    const a = from - to;
    const b = speed + pull * a;
    glide = g;
    const step = (now) => {
      const t = Math.max(0, now - began);
      const fade = Math.exp(-pull * t);
      g.x = to + (a + b * t) * fade;
      const slow = Math.abs((b - pull * (a + b * t)) * fade);
      if (!r.el.isConnected || (Math.abs(g.x - to) < 0.4 && slow < 0.02)) { halt(); r.put(to); r.stop(to); return; }
      if (Math.abs(g.x - to) < 14 && slow < 0.12) delete r.el.dataset.moving; // As good as still: cards can be used again.
      r.put(g.x);
      g.frame = requestAnimationFrame(step);
    };
    g.frame = requestAnimationFrame(step);
  };
  const begin = (e) => {
    const same = glide && glide.r.el === held.r.el;
    if (same && held.r.page) letGo(held.r.el); // A page that is still turning is turned first.
    held.base = same && glide ? halt().x : held.r.at();
    if (glide) letGo(glide.r.el);
    held.on = true;
    held.x0 = e.clientX;
    held.marks = [[performance.now(), held.base]];
    held.r.start();
    held.r.el.dataset.moving = '';
    root.dataset.grab = '';
    try { held.r.el.setPointerCapture(e.pointerId); } catch {}
    if (held.r.el.contains(document.activeElement)) document.activeElement.blur();
    getSelection()?.removeAllRanges();
    clearTimeout(resting);
    frontEl.over = null;
    flat();
  };
  addEventListener('pointerdown', (e) => {
    dragged = false;
    if (held || e.button || !e.isPrimary) return;
    if (glide && e.target.closest?.(part('scroll-button'))) letGo(glide.r.el);
    const r = reelAt(e);
    if (!r) return;
    held = { r, id: e.pointerId, x0: e.clientX, y0: e.clientY, on: false };
    // Pressing a row that is still gliding catches it, the way a finger does.
    if (glide?.r.el === r.el && !r.page && 'moving' in r.el.dataset) begin(e);
  }, true);
  addEventListener('pointermove', (e) => {
    if (!held || e.pointerId !== held.id) return;
    if (!(e.buttons & 1)) { letFall(0); return; }
    if (!held.on) {
      const dx = Math.abs(e.clientX - held.x0);
      if (dx < 6 || dx < Math.abs(e.clientY - held.y0)) return;
      begin(e);
    }
    e.stopPropagation();
    const x = held.base - (e.clientX - held.x0) * side;
    const now = performance.now();
    held.marks.push([now, x]);
    while (held.marks.length > 2 && now - held.marks[0][0] > 90) held.marks.shift();
    held.r.put(x);
  }, true);
  const letFall = (keep) => {
    const h = held;
    held = null;
    if (!h?.on) return;
    delete root.dataset.grab;
    const [t0, x0] = h.marks[0];
    const [t1, x] = h.marks.at(-1);
    const now = performance.now();
    // Held still before letting go: no speed left.
    const speed = keep && now - t1 < 70 && now > t0 ? Math.max(-7, Math.min(7, (x - x0) / (now - t0))) : 0;
    if (h.r.page) { settle(h.r, x, h.r.land(x, speed), speed, 0.011); return; }
    const end = h.r.end();
    const aim = x + speed * 340;
    settle(h.r, x, h.r.rest(aim), speed, aim < 0 || aim > end ? 0.012 : Math.abs(speed) < 0.2 ? 0.01 : 0.0062);
  };
  addEventListener('pointerup', (e) => {
    if (!held || e.pointerId !== held.id) return;
    if (held.on) { dragged = true; setTimeout(() => { dragged = false; }, 60); }
    letFall(1);
  }, true);
  addEventListener('pointercancel', (e) => { if (held?.id === e.pointerId) letFall(0); }, true);
  addEventListener('blur', () => letFall(0));
  addEventListener('click', (e) => { if (!dragged) return; dragged = false; e.preventDefault(); e.stopImmediatePropagation(); }, true);
  // Without this the browser would carry off a copy of the poster or its link.
  addEventListener('dragstart', (e) => { if (held) e.preventDefault(); }, true);
  addEventListener('wheel', (e) => { if (glide && !glide.r.page && glide.r.el !== track && glide.r.el.contains(e.target) && (e.deltaX || !glide.r.el.matches(part('meta-items-container')))) letGo(glide.r.el); }, { capture: true, passive: true });
  addEventListener('keydown', () => { if (glide && glide.r.el !== track) letGo(glide.r.el); }, true);

  /* ---------- Menus that open and fold ----------
     Stremio takes a menu away at once when it closes. This lets it fold back first: the profile card
     into the round picture, a drop-down into its button. */
  const LIST = `:is(${part('multiselect-menu')}, ${part('menu-popup')}) > [role="listbox"]`;
  const FOLDS = [[part('menu-container'), part('nav-menu-popup-label')], ['[role="listbox"]', part('multiselect-menu')], [part('portal-layer'), '*']];
  const scrolled = new WeakMap(); // How far a list was scrolled: it forgets that when it is taken away.
  root.addEventListener('scroll', (e) => { if (e.target.matches?.(LIST)) scrolled.set(e.target, e.target.scrollTop); }, true);
  const fold = (n, home) => {
    const list = n.matches('[role="listbox"]') ? n : $(LIST, n);
    n.dataset.folding = '';
    n.inert = true;
    home.append(n);
    if (list && scrolled.has(list)) list.scrollTop = scrolled.get(list);
    setTimeout(() => n.remove(), 260);
  };
  // Two add-ons can have a list with the same name. Then the add-on is named as well.
  const twins = (list) => {
    const rows = $$('[role="option"]', list).map((x) => [x.firstElementChild, x.firstElementChild?.textContent, x]);
    for (const [label, name, row] of rows) {
      if (!label || rows.filter((r) => r[1] === name).length < 2) continue;
      let at = row[Object.keys(row).find((k) => k.startsWith('__reactFiber'))];
      for (let i = 0; at && i < 4 && !at.memoizedProps?.option; i++) at = at.return;
      const from = at?.memoizedProps?.option?.description;
      if (from) label.dataset.from = from;
    }
  };
  new MutationObserver((all) => {
    for (const m of all) {
      for (const n of m.removedNodes) {
        if (calm.matches || n.nodeType !== 1 || 'folding' in n.dataset || !m.target.isConnected || !FOLDS.some(([what, home]) => n.matches(what) && m.target.matches(home))) continue;
        if (n.matches(part('portal-layer')) && !$(LIST, n)) continue;
        fold(n, m.target);
      }
      for (const n of m.addedNodes) {
        if (n.nodeType !== 1 || 'folding' in n.dataset) continue;
        const list = n.matches(LIST) ? n : n.matches(part('portal-layer')) ? $(LIST, n) : null;
        if (!list) continue;
        twins(list);
        const from = $$(`${part('multiselect-menu')} > [aria-expanded="true"]`).pop();
        if (from && list.getBoundingClientRect().bottom <= from.getBoundingClientRect().top + 1) list.dataset.up = ''; // No room below: it opens upwards.
        const float = arabic && from && list.closest(part('menu-popup'));
        if (float && float.style.left) float.style.left = `${Math.max(8, Math.round(from.getBoundingClientRect().right - float.offsetWidth))}px`; // Stremio lines it up on the left.
      }
    }
  }).observe(root, { childList: true, subtree: true });

  /* ---------- Arabic, on Stremio's own pages ---------- */
  // Names and texts that come from outside: each is set in its own direction.
  const FOREIGN = ['title-label', 'name-label', 'name-container', 'description-container', 'description-label', 'release-info-label', 'logo-placeholder', 'title-container', 'addon-name', 'description', 'text-container', 'email-label', 'name', 'url'];
  // Stremio cuts everything off right at the letters, and Arabic ones reach lower and higher than Latin ones.
  const fitted = new WeakSet();
  const giveRoom = () => {
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const x = walk.currentNode.parentElement;
      if (fitted.has(x) || !/[\u0600-\u06ff]/.test(walk.currentNode.nodeValue)) continue;
      const line = document.createRange();
      line.selectNodeContents(walk.currentNode);
      const r = line.getClientRects()[0];
      if (!r) continue; // Not on the page yet.
      fitted.add(x);
      const em = parseFloat(getComputedStyle(x).fontSize);
      for (let p = x, n = 0; n < 5 && p && p !== document.body && p.clientHeight < em * 9; p = p.parentElement, n += 1) {
        const s = getComputedStyle(p);
        if (s.overflowY !== 'hidden' || s.display === 'inline' || s.webkitLineClamp !== 'none' || !p.clientHeight) continue;
        const b = p.getBoundingClientRect();
        const cut = b.bottom - r.bottom < em * .25 || r.top - b.top < em * .12;
        if (cut && (p.clientHeight < em * 1.8 || (!$('img, video', p) && p.scrollHeight < p.clientHeight + em * .5))) p.dataset.tall = '';
      }
    }
  };
  const reword = (what, to) => $$(what).forEach((x) => {
    const n = x.childNodes.length === 1 && x.firstChild.nodeType === 3 && x.firstChild;
    const now = n && to(n.nodeValue);
    if (now && now !== n.nodeValue) n.nodeValue = now;
  });
  const inArabic = () => {
    reword(part('fact'), (x) => (/^\d+\s*(h|min)/.test(x) ? lasting(x) : /^\d{4}/.test(x) ? years(x) : x));
    reword(part('types-container'), (x) => (/^[a-z]/.test(x) ? x.split(/, | & /).map((k) => AR.types[k] || k).join(tr(', ')) : x));
    reword(`:is(${part('streams')}) :is(${part('title')})`, (x) => x.replace(/^S(\d+) E(\d+)/, (_, s, e) => tr('Season {0}, Episode {1}', s, e)));
    if (route() === 'settings') reword(part('text'), (x) => x.replace(/\((.+)\)$/, (all, k) => (AR.looks[k] ? `(${AR.looks[k]})` : all)));
    $$(part('meta-items-container')).forEach(level);
    $$(FOREIGN.map(part).join(',')).forEach((x) => { if (!x.hasAttribute('dir') && !x.firstElementChild) x.dir = 'auto'; });
  };
  // Another language was chosen: Showcase starts again in it.
  const heed = () => {
    if (!AR || isArabic() === arabic || Date.now() - (+sessionStorage.getItem('showcase:turned') || 0) < 8000) return;
    sessionStorage.setItem('showcase:turned', Date.now());
    location.reload();
  };
  setInterval(() => { if (route() !== 'player') heed(); }, 1500);

  /* ---------- Keep up with Stremio as pages change ---------- */
  const sync = () => {
    const now = route();
    const was = root.dataset.sc;
    if (was !== now) { root.dataset.sc = now; flat(); letGo(); if (now === 'player') setOpen(false); if (now === 'collections') cameFrom = !!was; }
    if (now !== 'detail') mode('');
    if (arabic) giveRoom();
    if (now === 'player') { liftSubs(); return; }
    if (arabic) inArabic();
    syncMenu();
    if (now === 'board') {
      putHero();
      $$(part('continue-watching-row')).forEach(dressRow);
      putSets();
      if (films[at]) glow(small(films[at].background));
      askHero();
    } else if (now === 'collections') {
      drawCollections(was !== now);
    } else {
      if (now === 'detail') { putPart(); syncFront(); }
      if (now === 'continuewatching') $$(part('meta-item-container')).forEach(addResume);
      const holder = { detail: 'background', discover: 'art' }[now];
      const pic = holder && $$(part(holder)).map((b) => $('img', b)).filter((x) => x?.offsetParent).pop();
      if (pic?.src) glow(small(pic.src));
      else if (saved()) (now === 'detail' ? fadeGlow : glow)(saved()); // A show brings its own picture.
    }
    place();
  };
  /* ---------- Subtitles ---------- */
  // Anime subtitles often carry their own fonts, colours and movement. Stremio removes all of
  // that unless "Style ASS subtitles" is on, so it is turned on once for each account. After
  // that the switch in Settings is yours.
  const STYLED = 'showcase:styled-subtitles';
  const styleSubs = async () => {
    for (let i = 0; i < 60; i++, await sleep(500)) {
      const profile = await Promise.resolve(window.core?.getState('ctx')).then((c) => c?.profile, () => null);
      if (!profile?.settings) continue;
      const who = profile.auth?.user?._id || 'guest';
      let done;
      try { done = localStorage.getItem(STYLED); } catch { return; }
      if (done === who) return;
      if (!profile.settings.assSubtitlesStyling) {
        window.core.dispatch({ action: 'Ctx', args: { action: 'UpdateSettings', args: { ...profile.settings, assSubtitlesStyling: true } } });
        continue; // Look again: it only counts once the setting has really changed.
      }
      localStorage.setItem(STYLED, who);
      return;
    }
  };
  // Subtitles from add-ons are drawn on the page: keep the edge colour chosen in Settings.
  const dressSubs = async () => {
    const set = (await window.core?.getState('ctx'))?.profile?.settings;
    const edge = String(set?.subtitlesOutlineColor || '');
    if (/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(edge)) root.style.setProperty('--sc-sub-edge', edge);
    else root.style.removeProperty('--sc-sub-edge');
  };

  // Styled subtitles are shown at their own size. Going from those to an ordinary track, Stremio
  // forgets to bring your size back, which leaves the text half as big again: do that here.
  const keepSize = () => {
    const app = window.chrome?.webview;
    if (!app?.addEventListener) return; // Only the desktop app has a player of its own.
    let tracks = [], scale;
    const restore = async () => {
      const [ctx, player] = await Promise.all([window.core.getState('ctx'), window.core.getState('player')]);
      const want = (player?.streamState?.subtitleSize ?? ctx?.profile?.settings?.subtitlesSize) * 0.0066; // Stremio's own measure
      if (scale === 1 && want > 0 && Math.abs(want - 1) > 0.01) app.postMessage(JSON.stringify({ id: 0, type: 6, args: ['mpv-set-prop', ['sub-scale', want]] }));
    };
    app.addEventListener('message', (e) => {
      if (typeof e.data !== 'string' || !/"(sid|track-list|sub-scale)"/.test(e.data)) return;
      let args;
      try { args = JSON.parse(e.data).args; } catch { return; }
      const { name, data } = (args?.[0] === 'mpv-prop-change' && args[1]) || {};
      if (name === 'track-list') tracks = data || [];
      if (name === 'sub-scale') scale = data;
      if (name !== 'sid') return;
      const now = tracks.find((x) => x.type === 'sub' && String(x.id) === String(data));
      if (now && !/^(ass|ssa)$/i.test(now.codec)) setTimeout(() => restore().catch((err) => console.warn('Showcase subtitles:', err)), 250);
    });
  };
  // While the controls show, Stremio lifts the subtitles by the height of its control bar. This bar
  // floats, so the gap under it (and a little air above) has to count as well.
  const liftSubs = () => {
    const bar = $$(part('control-bar-layer')).pop();
    if (!bar || Object.hasOwn(bar, 'getBoundingClientRect')) return;
    bar.getBoundingClientRect = function () {
      const r = Element.prototype.getBoundingClientRect.call(this);
      const air = parseFloat(getComputedStyle(root).fontSize) * 0.9;
      return new DOMRect(r.x, r.y - air, r.width, r.height + air + (parseFloat(getComputedStyle(this).bottom) || 0));
    };
  };

  let queued = false;
  const later = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; try { sync(); } catch (e) { console.warn('Showcase:', e); } }); } };

  const start = () => {
    document.body.prepend(glowEl);
    document.body.prepend(colEl);
    document.body.append(nav, menuEl);
    root.classList.add('sc');
    for (const k of ['pushState', 'replaceState']) {
      const was = history[k];
      history[k] = function () { const r = was.apply(this, arguments); mark(); later(); return r; };
    }
    addEventListener('popstate', mark, true);
    addEventListener('hashchange', mark, true);
    addEventListener('hashchange', later);
    const subs = () => (route() === 'player' ? dressSubs() : styleSubs()).catch((e) => console.warn('Showcase subtitles:', e));
    addEventListener('hashchange', subs);
    keepSize();
    subs();
    addEventListener('popstate', later);
    addEventListener('resize', later);
    // Changes this theme makes in the episode row are no news.
    new MutationObserver((all) => { turnPage(); if (all.some((r) => !frontEl.contains(r.target) && !viewEl.contains(r.target))) later(); }).observe($('#app') || document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['href', 'src'] });
    later();
  };
  if (document.body) start(); else addEventListener('DOMContentLoaded', start);
})();
