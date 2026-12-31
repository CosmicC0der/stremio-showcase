// Showcase helper: shows Stremio's own interface with the Showcase look added on top.
// Listens on this computer only. Stremio's program files are never changed.
'use strict';
const http = require('http');
const https = require('https');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const mirror = require('./mirror.js');

const PORT = 47470; // Keep this fixed: Stremio's sign-in is remembered per address.
const ORIGIN = `http://localhost:${PORT}`;
const SITE = 'web.stremio.com';
const ENGINE = { host: '127.0.0.1', port: 11470 }; // Stremio's local streaming server
const CACHE = path.join(__dirname, 'cache');
const THEME = path.join(__dirname, 'theme');
const SHELL = path.join(__dirname, '..', 'stremio-shell-ng.exe');
const BUILD = /^\/([0-9a-f]{40})\//;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };

// Requests for the streaming server go through this helper, because that server
// only answers Stremio's own web addresses.
const BRIDGE = `(function (g) {
  var engine = /^https?:\\/\\/(127\\.0\\.0\\.1|localhost):11470(?=\\/|$)/, real = g.fetch;
  var to = function (u) { return ${JSON.stringify(ORIGIN + '/__engine')} + u.replace(engine, ''); };
  g.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : input instanceof URL ? input.href : input && input.url;
    if (!engine.test(url || '')) return real.apply(g, arguments);
    if (!(input instanceof Request)) return real.call(g, to(url), init);
    var r = new Request(input, init), o = { method: r.method, headers: r.headers, signal: r.signal };
    if (r.method === 'GET' || r.method === 'HEAD') return real.call(g, to(url), o);
    return r.arrayBuffer().then(function (body) { o.body = body; return real.call(g, to(url), o); });
  };
  if (g.XMLHttpRequest) {
    var open = g.XMLHttpRequest.prototype.open;
    g.XMLHttpRequest.prototype.open = function (method, url) {
      var args = [].slice.call(arguments);
      if (engine.test(String(url))) args[1] = to(String(url));
      return open.apply(this, args);
    };
  }
})(self);\n`;

const send = (res, status, type, body) => {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
  res.end(body);
};

const download = (url) => new Promise((resolve, reject) => {
  const req = https.get({ host: SITE, path: url, timeout: 12000 }, (r) => {
    const parts = [];
    r.on('data', (d) => parts.push(d));
    r.on('error', reject);
    r.on('end', () => (r.statusCode === 200
      ? resolve({ body: Buffer.concat(parts), type: r.headers['content-type'] })
      : reject(Object.assign(new Error(`${url}: ${r.statusCode}`), { status: r.statusCode }))));
  });
  req.on('timeout', () => req.destroy(new Error(`${url}: timed out`)));
  req.on('error', reject);
});

const inside = (root, name) => {
  const file = path.join(root, name);
  return file.startsWith(root + path.sep) ? file : null;
};

const save = (file, body) => {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(`${file}.part`, body);
    fs.renameSync(`${file}.part`, file);
  } catch (e) { console.error('cache:', e.message); }
};

// Files of one build never change, so they are kept. Everything else is
// fetched fresh, with the kept copy as a fallback when offline.
const load = async (url) => {
  const clean = decodeURIComponent(url.split('?')[0]);
  const file = inside(CACHE, clean === '/' ? 'index.html' : clean.slice(1));
  if (!file) throw Object.assign(new Error('bad path'), { status: 400 });
  const kept = () => ({ body: fs.readFileSync(file), type: TYPES[path.extname(file)] || 'application/octet-stream' });
  if (BUILD.test(clean) && fs.existsSync(file)) return kept();
  try {
    const got = await download(url);
    save(file, got.body);
    return got;
  } catch (e) {
    if (fs.existsSync(file)) return kept();
    throw e;
  }
};

const stamp = (name) => Math.floor(fs.statSync(path.join(THEME, name)).mtimeMs);
const script = (name) => (fs.existsSync(path.join(THEME, name)) ? `<script src="/__showcase/${name}?${stamp(name)}"></script>` : '');

// For Arabic: the same style sheet, turned around. Kept in memory, because it takes a moment to make.
const turned = new Map();
const turn = (name, css) => {
  const old = turned.get(name);
  if (old && old.css === css) return old.out;
  const out = mirror(css);
  turned.set(name, { css, out });
  return out;
};

const page = async () => {
  const html = (await load('/')).body.toString('utf8');
  const add = `<script>${BRIDGE}</script><link rel="stylesheet" href="/__showcase/showcase.css?${stamp('showcase.css')}">${script('arabic.js')}${script('showcase.js')}`;
  return html.replace(/src="\/\//g, 'src="https://').replace('</head>', () => `${add}</head>`);
};

const engine = (req, res) => {
  // Only this app's own window may use the bridge.
  if (req.headers['sec-fetch-site'] !== 'same-origin') return send(res, 403, 'text/plain', 'Not allowed');
  const headers = { ...req.headers, host: `${ENGINE.host}:${ENGINE.port}` };
  for (const h of ['origin', 'referer', 'cookie']) delete headers[h];
  const up = http.request({ ...ENGINE, method: req.method, path: req.url.slice('/__engine'.length) || '/', headers }, (r) => {
    res.writeHead(r.statusCode, r.headers);
    r.pipe(res);
  });
  up.on('error', () => (res.headersSent ? res.destroy() : send(res, 502, 'text/plain', 'Streaming server is not running')));
  res.on('close', () => up.destroy());
  req.pipe(up);
};

// Skip timings: where the intro, recap and credits are, from free community
// databases (IntroDB, TheIntroDB, and AniSkip for anime). Only the episode's
// public id is sent. Answers are kept, so each episode is looked up once.
const SKIPS = path.join(CACHE, 'skips.json');
const DAY = 864e5;
let skips;
// Resolves to the answer, null when there is none, or undefined when it couldn't be asked.
const ask = (url, patience = 7000) => new Promise((resolve) => {
  const req = https.get(url, { timeout: patience, headers: { accept: '*/*', 'user-agent': 'home-theater' } }, (r) => {
    const parts = [];
    let size = 0;
    r.on('data', (d) => { size += d.length; if (size > 1e6) req.destroy(new Error('too large')); else parts.push(d); });
    r.on('error', () => resolve(undefined));
    r.on('end', () => {
      if (r.statusCode === 404 || r.statusCode === 400) return resolve(null);
      try { resolve(r.statusCode === 200 ? JSON.parse(Buffer.concat(parts).toString('utf8')) : undefined); } catch { resolve(undefined); }
    });
  });
  req.on('timeout', () => req.destroy(new Error('timed out')));
  req.on('error', () => resolve(undefined));
});
const span = (from, to) => (Number.isFinite(from) || from === null ? [Math.max(0, Math.round(from || 0)), Number.isFinite(to) ? Math.round(to) : null] : null);
const findSkips = async (id, season, episode) => {
  const out = { intro: [], recap: [], credits: [] };
  const add = (kind, from, to) => { const x = span(from, to); if (x) out[kind].push(x); };
  let answers;
  const anime = id.match(/^(kitsu|mal):(\d+)$/);
  if (anime) {
    let mal = anime[2];
    if (anime[1] === 'kitsu') {
      const map = await ask(`https://kitsu.io/api/edge/anime/${mal}/mappings`);
      mal = map && (map.data || []).map((x) => x.attributes || {}).find((x) => x.externalSite === 'myanimelist/anime')?.externalId;
      if (!/^\d+$/.test(mal || '')) return { ...out, sure: map !== undefined };
    }
    answers = [await ask(`https://api.aniskip.com/v2/skip-times/${mal}/${episode}?types=op&types=ed&types=mixed-op&types=mixed-ed&types=recap&episodeLength=0`)];
    for (const x of answers[0]?.results || []) {
      const kind = /op$/.test(x.skipType) ? 'intro' : /ed$/.test(x.skipType) ? 'credits' : 'recap';
      add(kind, x.interval?.startTime * 1000, x.interval?.endTime * 1000);
    }
  } else {
    const q = `imdb_id=${id}&season=${season}&episode=${episode}`;
    answers = await Promise.all([ask(`https://api.introdb.app/segments?${q}`), ask(`https://api.theintrodb.org/v2/media?${q}`)]);
    const [a, b] = answers;
    if (a?.intro) add('intro', a.intro.start_ms, a.intro.end_ms);
    if (a?.recap) add('recap', a.recap.start_ms, a.recap.end_ms);
    if (a?.outro) add('credits', a.outro.start_ms, a.outro.end_ms);
    for (const k of ['intro', 'recap', 'credits']) for (const x of Array.isArray(b?.[k]) ? b[k] : []) add(k, x.start_ms, x.end_ms);
  }
  return { ...out, sure: answers.every((x) => x !== undefined) };
};
const getSkips = async (q) => {
  const id = q.get('id') || '';
  const [s, e] = [q.get('s') || '0', q.get('e') || ''];
  if (!/^(tt\d{7,8}|(kitsu|mal):\d{1,7})$/.test(id) || !/^\d{1,4}$/.test(s) || !/^\d{1,5}$/.test(e)) throw Object.assign(new Error('bad episode'), { status: 400 });
  if (!skips) { try { skips = JSON.parse(fs.readFileSync(SKIPS, 'utf8')); } catch { skips = {}; } }
  const key = `${id}:${s}:${e}`;
  const old = skips[key];
  if (old && Date.now() - old.at < (old.credits.length ? 30 : 1) * DAY) return old;
  const { sure, ...found } = await findSkips(id, s, e);
  if (!sure && old) return old;
  if (sure) {
    skips[key] = { ...found, at: Date.now() };
    const all = Object.entries(skips);
    if (all.length > 3000) skips = Object.fromEntries(all.sort((x, y) => y[1].at - x[1].at).slice(0, 2000));
    save(SKIPS, JSON.stringify(skips));
  }
  return found;
};

// Film series ("collections"). collections.json holds a ready list, in the order it is
// shown, so the row works at once and offline. Anything else, and new parts, come from
// the free TMDB Collections add-on. Only a series number, film id or search is sent.
const SERIES = 'https://61ab9c85a149-tmdb-collections.baby-beamup.club/en';
const KEPT = path.join(CACHE, 'collections.json');
const WEEK = 7 * DAY;
let shelf; // The ready list, by number
let kept; // What was looked up since: { sets: { number: series }, films: { film id: series number } }
const readJson = (file, or) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return or; } };
const openShelf = () => {
  if (shelf) return;
  shelf = new Map(readJson(path.join(__dirname, 'collections.json'), []).map((x) => [x.id, x]));
  kept = { sets: {}, films: {}, ...readJson(KEPT, {}) };
};
const keep = () => {
  for (const [k, max] of [['sets', 400], ['films', 3000]]) {
    const all = Object.entries(kept[k]);
    if (all.length > max) kept[k] = Object.fromEntries(all.sort((x, y) => y[1].at - x[1].at).slice(0, max * 0.7));
  }
  save(KEPT, JSON.stringify(kept));
};
const picture = (u) => (typeof u === 'string' && /^https:\/\/(image\.tmdb\.org|assets\.fanart\.tv|images\.metahub\.space)\//.test(u) ? u : '');
// Turns the add-on's answer into a short record with the films in release order.
const toSet = (m) => {
  // Films that are only talked about carry the year 9999: leave those out until they get a date.
  const films = (m?.videos || []).filter((v) => /^tt\d{7,10}$/.test(v.id || '') && /^(19|20)\d\d-/.test(v.released || '')).map((v) => ({
    id: v.id,
    name: String(v.title || v.name || ''),
    date: String(v.released || '').slice(0, 10),
    score: (String(v.ratings || '').match(/(\d\.\d)/) || [])[1] || '',
    still: picture(v.thumbnail),
  })).filter((x, i, all) => all.findIndex((y) => y.id === x.id) === i);
  films.sort((a, b) => (a.date || '9').localeCompare(b.date || '9'));
  if (!films.length) return null;
  return { id: Number(String(m.id).replace(/\D/g, '')), name: String(m.name || '').replace(/\s*Collection$/i, ''), poster: picture(m.poster), art: picture(m.background), logo: picture(m.logo), about: String(m.description || ''), films };
};
const asking = new Map();
const fetchSet = (id) => {
  if (!asking.has(id)) asking.set(id, ask(`${SERIES}/meta/movie/ctmdb.${id}.json`, 30000).then((r) => {
    const set = r && toSet(r.meta);
    if (set) { const mine = shelf.get(id); // The ready list has tidier names.
      kept.sets[id] = { ...set, name: mine?.name || set.name, about: set.about, at: Date.now() }; keep(); }
    return set ? kept.sets[id] : r === undefined ? undefined : null;
  }).finally(() => asking.delete(id)));
  return asking.get(id);
};
const getSet = async (id) => {
  const have = kept.sets[id] || shelf.get(id);
  if (!have) return fetchSet(id);
  if (Date.now() - (have.at || 0) < WEEK) return have;
  const fresh = fetchSet(id); // New parts show up the next time.
  if (have.about !== undefined) return have;
  // The ready list has no description yet: wait a moment for it, but never hold the page up.
  return (await Promise.race([fresh, new Promise((done) => setTimeout(done, 4000))])) || have;
};
const outNow = (x) => { const today = new Date().toISOString().slice(0, 10); return x.films.filter((v) => v.date <= today); };
const brief = (x) => ({ id: x.id, name: x.name, poster: x.poster, count: outNow(x).length, films: x.films.slice(0, 3).map((v) => v.id) });
const fail = (status, text) => Object.assign(new Error(text), { status });
// The series a film belongs to, or null.
const setOf = async (film) => {
  let id = [...Object.values(kept.sets), ...shelf.values()].find((x) => x.films.some((v) => v.id === film))?.id;
  if (!id) {
    const old = kept.films[film];
    if (old && Date.now() - old.at < WEEK) id = old.id;
    else {
      const r = await ask(`${SERIES}/stream/movie/${film}.json`, 20000);
      if (r === undefined) throw fail(502, 'collections: no answer');
      id = Number((JSON.stringify(r || {}).match(/ctmdb\.(\d+)/) || [])[1]) || 0;
      kept.films[film] = { id, at: Date.now() };
      keep();
    }
  }
  return (id && await getSet(id)) || null;
};
const plain = (t) => t.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const getCollections = async (q) => {
  openShelf();
  if (q.get('film') !== null) {
    if (!/^tt\d{7,10}$/.test(q.get('film'))) throw fail(400, 'bad film');
    return setOf(q.get('film'));
  }
  if (q.get('id') !== null) {
    if (!/^\d{1,8}$/.test(q.get('id'))) throw fail(400, 'bad collection');
    const set = await getSet(Number(q.get('id')));
    if (!set) throw fail(set === null ? 404 : 502, 'collection: no answer');
    return set;
  }
  const words = plain((q.get('search') || '').slice(0, 60));
  if (!words) return [...shelf.values()].map((x) => brief(kept.sets[x.id] || x));
  const all = [...shelf.values(), ...Object.values(kept.sets).filter((x) => !shelf.has(x.id) && x.films.length > 1)];
  const hits = (what) => all.filter((x) => what(x).some((t) => ` ${plain(t)}`.includes(` ${words}`)));
  const found = new Map([...hits((x) => [x.name]), ...hits((x) => x.films.map((v) => v.name))].map((x) => [x.id, x]));
  if (!q.get('near')) {
    // Look the words up as film titles, then see which series those films belong to.
    const r = await ask(`https://v3-cinemeta.strem.io/catalog/movie/top/search=${encodeURIComponent(words)}.json`);
    const fits = (name) => words.split(' ').every((w) => ` ${plain(String(name || ''))}`.includes(` ${w}`));
    const films = (r?.metas || []).filter((m) => /^tt\d{7,10}$/.test(m.id) && fits(m.name)).map((m) => m.id).slice(0, 10);
    for (const x of await Promise.all(films.map((f) => setOf(f).catch(() => null)))) if (x && x.films.length > 1 && !found.has(x.id)) found.set(x.id, x);
  }
  return [...found.values()].map(brief);
};

// Subtitle sync (sync.js) runs as its own process, one at a time and behind everything else,
// so the film never has to wait for it. The page sends the video's address and the subtitle.
let syncing;
const syncSubs = (req, res) => {
  if (req.headers['sec-fetch-site'] !== 'same-origin') return send(res, 403, 'text/plain', 'Not allowed');
  const body = [];
  let size = 0;
  req.on('data', (d) => { size += d.length; if (size > 4e6) req.destroy(); else body.push(d); });
  req.on('end', () => {
    let job;
    try { job = JSON.parse(Buffer.concat(body).toString('utf8')); } catch { /* answered below */ }
    if (!/^https?:\/\//.test(job?.url || '') || typeof job.body !== 'string') return send(res, 400, 'text/plain', 'Not a sync job');
    syncing?.kill();
    const p = spawn(process.execPath, [path.join(__dirname, 'sync.js')], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    syncing = p;
    try { os.setPriority(p.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* not important */ }
    const late = setTimeout(() => p.kill(), 180000);
    const out = [];
    p.stdout.on('data', (d) => out.push(d));
    p.stdin.on('error', () => {});
    p.on('error', (e) => { console.error('sync:', e.message); if (!res.headersSent) send(res, 502, 'text/plain', 'Not available'); });
    p.on('close', () => {
      clearTimeout(late);
      if (syncing === p) syncing = null;
      if (!res.headersSent) send(res, out.length ? 200 : 502, TYPES['.json'], out.length ? Buffer.concat(out) : '{}');
    });
    res.on('close', () => p.kill());
    p.stdin.end(JSON.stringify({ url: job.url, body: job.body, time: Number(job.time) || 0, torrent: !!job.torrent }));
  });
};

const server = http.createServer(async (req, res) => {
  if (req.headers.host !== `localhost:${PORT}`) return send(res, 403, 'text/plain', 'Not allowed');
  if (req.url.startsWith('/__engine')) return engine(req, res);
  if (req.method === 'POST' && req.url === '/__showcase/sync') return syncSubs(req, res);
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'text/plain', 'Not allowed');
  const [url, query = ''] = req.url.split('?');
  const rtl = url.endsWith('.css') && /(^|&)rtl$/.test(query);
  try {
    if (url === '/__showcase/ping') return send(res, 200, 'text/plain', 'showcase');
    const answer = { '/__showcase/skips': getSkips, '/__showcase/collections': getCollections }[url];
    if (answer) {
      if (req.headers['sec-fetch-site'] !== 'same-origin') return send(res, 403, 'text/plain', 'Not allowed');
      return send(res, 200, TYPES['.json'], JSON.stringify(await answer(new URL(req.url, ORIGIN).searchParams)));
    }
    if (url.startsWith('/__showcase/')) {
      const file = inside(THEME, decodeURIComponent(url.slice(12)));
      if (!file || !fs.existsSync(file)) return send(res, 404, 'text/plain', 'Not found');
      return send(res, 200, TYPES[path.extname(file)] || 'application/octet-stream', rtl ? turn(url, fs.readFileSync(file, 'utf8')) : fs.readFileSync(file));
    }
    if (url === '/' || url === '/index.html') return send(res, 200, TYPES['.html'], await page());
    // An empty worker: the real one would keep serving an old page without the theme.
    if (url === '/service-worker.js') return send(res, 200, TYPES['.js'], "self.addEventListener('install', () => self.skipWaiting());");
    const { body, type } = await load(req.url);
    if (/\/scripts\/worker\.js$/.test(url)) return send(res, 200, TYPES['.js'], BRIDGE + body.toString('utf8'));
    send(res, 200, type, rtl ? turn(url, body.toString('utf8')) : body);
  } catch (e) {
    console.error(e.message);
    send(res, e.status || 502, 'text/plain', url === '/' ? 'Stremio could not be reached. Check your internet connection, then reopen the app.' : 'Not available');
  }
});

// Remove files of older builds once a newer one is in use.
const tidy = () => {
  try {
    const current = (fs.readFileSync(path.join(CACHE, 'index.html'), 'utf8').match(/[0-9a-f]{40}/) || [])[0];
    for (const d of fs.readdirSync(CACHE)) if (current && /^[0-9a-f]{40}$/.test(d) && d !== current) fs.rmSync(path.join(CACHE, d), { recursive: true, force: true });
  } catch (e) { if (e.code !== 'ENOENT') console.error('tidy:', e.message); }
};

// Subtitles inside a video file are drawn by Stremio's player, not by the page. It takes its
// font from the "Custom mpv config" setting, so that is lent to Showcase while the app is open
// and handed back afterwards. A file you picked there yourself always stays.
const PLAYER = path.join(CACHE, 'player.conf');
const PICKED = path.join(process.env.APPDATA || '', 'Stremio', 'mpv-config.txt');
const picked = () => { try { return fs.readFileSync(PICKED, 'utf8'); } catch { return ''; } };
const lendFont = () => {
  try {
    const now = picked();
    if (now && now !== PLAYER) return;
    const fonts = path.join(THEME, 'fonts');
    save(PLAYER, [
      '# Written by Showcase each time it opens: the look of ordinary subtitles.',
      'sub-font="Showcase Sans"',
      `sub-fonts-dir=%${Buffer.byteLength(fonts)}%${fonts}`,
      'sub-font-size=53', // The same size as subtitles from add-ons
      'sub-outline-size=3',
      'sub-blur=3',
      '',
    ].join('\n'));
    save(PICKED, PLAYER);
  } catch (e) { console.error('subtitles:', e.message); }
};
const returnFont = () => { try { if (picked() === PLAYER) fs.rmSync(PICKED); } catch (e) { console.error('subtitles:', e.message); } };

const openApp = (onExit) => {
  lendFont();
  const app = spawn(SHELL, [`--webui-url=${ORIGIN}/`], { cwd: path.dirname(SHELL), detached: true, stdio: 'ignore' });
  app.on('error', (e) => { console.error(e.message); returnFont(); process.exit(1); });
  app.on('exit', onExit);
};

const launch = process.argv.includes('--launch');
server.on('error', (e) => {
  if (e.code !== 'EADDRINUSE') throw e;
  if (!launch) { console.log('Showcase is already running.'); process.exit(0); }
  openApp(() => process.exit(0)); // A helper is already running: just bring up the app.
});
server.listen(PORT, '127.0.0.1', () => {
  console.log(`Showcase ready on ${ORIGIN}`);
  if (launch) openApp(() => { returnFont(); tidy(); process.exit(0); });
});
