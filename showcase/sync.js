// Showcase subtitle sync: works out how far a subtitle is off for the video being watched.
//  1. Subtitles packed inside the video always have the right timing, so their time stamps are
//     used as the ruler. Only the small index of the file is read, never the whole video.
//  2. Without those, a few short pieces of the sound are checked for speech, and the subtitle is
//     lined up with where people talk.
// Runs as its own process, on this computer only, and says "no" rather than guess.
'use strict';
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const FFMPEG = path.join(__dirname, '..', 'ffmpeg.exe');
const VOICE = path.join(__dirname, 'theme', 'voice.bin');
const SPEEDS = [1, 25 / 23.976, 23.976 / 25, 24 / 23.976, 23.976 / 24, 25 / 24, 24 / 25];

/* ---------- Reading a piece of a file from its address ---------- */
const read = (...a) => readOnce(...a).catch((e) => { // A dropped connection gets one more try
  if (!/ECONNRESET|socket hang up|timed out/.test(e.message)) throw e;
  return new Promise((done) => setTimeout(done, 700)).then(() => readOnce(...a));
});
const readOnce = (url, from, to, headers = {}, hops = 0) => new Promise((resolve, reject) => {
  const u = new URL(url);
  if (!/^https?:$/.test(u.protocol)) { reject(new Error('address not supported')); return; }
  const req = (u.protocol === 'https:' ? https : http).get(u, { headers: { ...headers, range: `bytes=${from}-${to}` }, timeout: 20000 }, (r) => {
    if ([301, 302, 303, 307, 308].includes(r.statusCode) && r.headers.location && hops < 5) {
      r.resume();
      const next = new URL(r.headers.location, u);
      read(next.href, from, to, next.host === u.host ? headers : {}, hops + 1).then(resolve, reject);
      return;
    }
    if (r.statusCode !== 206) { req.destroy(); reject(new Error(`answer ${r.statusCode}`)); return; }
    const parts = [];
    let got = 0;
    r.on('data', (d) => { parts.push(d); got += d.length; if (got > to - from + 65536) req.destroy(new Error('too much')); });
    r.on('error', reject);
    r.on('end', () => resolve({ body: Buffer.concat(parts), size: Number((r.headers['content-range'] || '').split('/')[1]) || 0, url }));
  });
  req.on('timeout', () => req.destroy(new Error('timed out')));
  req.on('error', reject);
});

/* ---------- MKV: which subtitles are inside, and when each line starts ---------- */
const ID = { segment: 0x18538067, seekHead: 0x114D9B74, seek: 0x4DBB, seekId: 0x53AB, seekPos: 0x53AC, info: 0x1549A966, scale: 0x2AD7B1, length: 0x4489, tracks: 0x1654AE6B, track: 0xAE, num: 0xD7, type: 0x83, codec: 0x86, lang: 0x22B59C, lang2: 0x22B59D, name: 0x536E, forced: 0x55AA, cues: 0x1C53BB6B, point: 0xBB, time: 0xB3, where: 0xB7, cueTrack: 0xF7, cluster: 0x1F43B675 };
const vint = (b, at, keep) => {
  if (at >= b.length || !b[at]) return null;
  let n = 1;
  for (let m = 0x80; !(b[at] & m); m >>= 1) n++;
  if (at + n > b.length) return null;
  let v = keep ? b[at] : b[at] & (0xff >> n);
  let open = v === (0xff >> n);
  for (let i = 1; i < n; i++) { v = v * 256 + b[at + i]; if (b[at + i] !== 0xff) open = false; }
  return { v, n, open };
};
function* parts(b, at = 0, end = b.length) {
  while (at < end) {
    const id = vint(b, at, true);
    const size = id && vint(b, at + id.n, false);
    if (!size) return;
    const from = at + id.n + size.n;
    const to = size.open ? Infinity : from + size.v;
    yield { id: id.v, at, from, to, whole: to <= b.length };
    if (to === Infinity) return;
    at = to;
  }
}
const uint = (b, p) => { let v = 0; for (let i = p.from; i < p.to; i++) v = v * 256 + b[i]; return v; };
const real = (b, p) => (p.to - p.from === 4 ? b.readFloatBE(p.from) : b.readDoubleBE(p.from));
const text = (b, p) => b.toString('utf8', p.from, p.to).replace(/\0+$/, '');

const inside = async (url, headers) => {
  const first = await read(url, 0, 262143, headers);
  const head = first.body;
  if (head.length < 64 || head.readUInt32BE(0) !== 0x1A45DFA3) return { size: first.size, mkv: false, lists: [] };
  let seg = null;
  for (const p of parts(head)) if (p.id === ID.segment) { seg = p; break; }
  if (!seg) return { size: first.size, mkv: true, lists: [] };
  const spot = {};
  const have = {};
  for (const p of parts(head, seg.from)) {
    if (p.id === ID.cluster) break;
    if (p.id === ID.seekHead && p.whole) {
      for (const s of parts(head, p.from, p.to)) {
        if (s.id !== ID.seek) continue;
        let id; let pos;
        for (const x of parts(head, s.from, s.to)) { if (x.id === ID.seekId) id = uint(head, x); if (x.id === ID.seekPos) pos = uint(head, x); }
        if (id && pos !== undefined) spot[id] = seg.from + pos;
      }
    } else if ([ID.info, ID.tracks, ID.cues].includes(p.id)) { spot[p.id] = p.at; if (p.whole) have[p.id] = head.subarray(p.from, p.to); }
  }
  const part = async (id, most) => {
    if (have[id]) return have[id];
    if (spot[id] === undefined) return null;
    const start = await read(url, spot[id], Math.min(spot[id] + 1048575, first.size - 1), headers);
    const [p] = parts(start.body);
    if (!p || p.id !== id || p.to === Infinity || p.to > most) return null;
    if (p.whole) return start.body.subarray(p.from, p.to);
    const rest = await read(url, spot[id] + start.body.length, spot[id] + p.to - 1, headers);
    return Buffer.concat([start.body, rest.body]).subarray(p.from, p.to);
  };
  const info = await part(ID.info, 1e6);
  const tracks = await part(ID.tracks, 8e6);
  let scale = 1e6;
  let length = 0;
  if (info) for (const p of parts(info)) { if (p.id === ID.scale) scale = uint(info, p); if (p.id === ID.length) length = real(info, p); }
  const lists = [];
  if (tracks) for (const t of parts(tracks)) {
    if (t.id !== ID.track) continue;
    const x = { lang: 'eng', codec: '', name: '', forced: false, starts: [] };
    for (const p of parts(tracks, t.from, t.to)) {
      if (p.id === ID.num) x.num = uint(tracks, p);
      if (p.id === ID.type) x.type = uint(tracks, p);
      if (p.id === ID.codec) x.codec = text(tracks, p);
      if (p.id === ID.lang || p.id === ID.lang2) x.lang = text(tracks, p);
      if (p.id === ID.name) x.name = text(tracks, p);
      if (p.id === ID.forced) x.forced = !!uint(tracks, p);
    }
    if (x.type === 17) lists.push(x);
  }
  const out = { size: first.size, length: (length * scale) / 1e6, mkv: true, lists };
  if (!lists.length) return out;
  const cues = await part(ID.cues, 40e6);
  if (!cues) return out;
  const by = new Map(lists.map((x) => [x.num, x]));
  for (const c of parts(cues)) {
    if (c.id !== ID.point) continue;
    let time = 0;
    for (const p of parts(cues, c.from, c.to)) {
      if (p.id === ID.time) time = (uint(cues, p) * scale) / 1e6;
      if (p.id !== ID.where) continue;
      for (const q of parts(cues, p.from, p.to)) if (q.id === ID.cueTrack) by.get(uint(cues, q))?.starts.push(time);
    }
  }
  for (const x of lists) x.starts = [...new Set(x.starts.map(Math.round))].sort((a, b) => a - b);
  return out;
};

/* ---------- The lines of the chosen subtitle ---------- */
const clock = (h, m, s, f) => (Number(h || 0) * 3600 + Number(m) * 60 + Number(s)) * 1000 + Number(String(f).padEnd(3, '0').slice(0, 3));
const lines = (body) => {
  const out = [];
  if (/^\s*Dialogue:/m.test(body)) {
    for (const m of body.matchAll(/^\s*Dialogue:[^,]*,\s*(\d+):(\d+):(\d+)[.:](\d+),\s*(\d+):(\d+):(\d+)[.:](\d+),(.*)$/gm)) {
      if (/\\(pos|move|p[1-9]|k[of]?\d)/i.test(m[9])) continue; // Signs, drawings and song words
      out.push({ a: clock(m[1], m[2], m[3], m[4]), b: clock(m[5], m[6], m[7], m[8]), say: m[9].split(',').slice(6).join(',').replace(/\{[^}]*\}/g, '') });
    }
  } else {
    const at = /(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})[ \t]*-->[ \t]*(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})[^\n]*\n([\s\S]*?)(?=\n\s*\n|\n[^\n]*-->|$)/g;
    for (const m of body.replace(/\r\n?/g, '\n').matchAll(at)) out.push({ a: clock(m[1], m[2], m[3], m[4]), b: clock(m[5], m[6], m[7], m[8]), say: m[9].replace(/<[^>]*>|\{[^}]*\}/g, '') });
  }
  out.sort((x, y) => x.a - y.a);
  return out.filter((x, i) => x.b > x.a && x.b - x.a < 30000 && (!i || x.a !== out[i - 1].a));
};
// Sound descriptions and song words say nothing about when people talk.
const spoken = (x) => { const s = x.say.replace(/[[(（【][^\])）】]*[\])）】]/g, '').trim(); return s && !/^[\s♪♫#*-]*$/.test(s) && !/^[♪♫#]/.test(s); };

/* ---------- Lining up with the time stamps inside the video ---------- */
const BIN = 50; // ms
const REACH = 180000; // Look this far to either side
const near = (list, x) => { // Distance from x to the closest entry
  let lo = 0; let hi = list.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (list[m] < x) lo = m + 1; else hi = m; }
  const p = lo > 0 ? x - list[lo - 1] : Infinity;
  const n = lo < list.length ? list[lo] - x : Infinity;
  return p < n ? -p : n; // What has to be added to x to land on the entry
};
const middle = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
const peaks = (starts, ruler, most) => {
  const n = Math.round((2 * REACH) / BIN) + 1;
  const h = new Float32Array(n);
  let lo = 0;
  for (const s of starts) {
    while (lo < ruler.length && ruler[lo] < s - REACH) lo++;
    for (let j = lo; j < ruler.length && ruler[j] <= s + REACH; j++) h[Math.round((ruler[j] - s + REACH) / BIN)]++;
  }
  const soft = new Float32Array(n);
  for (let i = 0; i < n; i++) soft[i] = (h[i - 3] || 0) * 0.3 + (h[i - 2] || 0) * 0.7 + (h[i - 1] || 0) + h[i] + (h[i + 1] || 0) + (h[i + 2] || 0) * 0.7 + (h[i + 3] || 0) * 0.3;
  const out = [];
  const order = [...soft.keys()].filter((i) => soft[i] >= (soft[i - 1] || 0) && soft[i] > (soft[i + 1] || 0)).sort((a, b) => soft[b] - soft[a]);
  for (const i of order) { if (out.every((x) => Math.abs(x.i - i) > 8)) out.push({ i, shift: i * BIN - REACH, n: soft[i] }); if (out.length >= most) break; }
  return out;
};
const CLOSE = 260; // Lines in two languages rarely start at exactly the same moment
const toRuler = (subs, ruler) => {
  const starts = subs.map((x) => x.a);
  if (starts.length < 12 || ruler.length < 12) return null;
  let best = null;
  const trial = (speed) => {
    const s = speed === 1 ? starts : starts.map((x) => x * speed);
    const p = peaks(s, ruler, 10);
    if (!p.length) return;
    // Different cuts of an episode are off by a different amount after each break, so let the
    // shift change along the way, but only when that explains clearly more lines.
    const cand = p.map((x) => { const d = s.map((v) => near(ruler, v + x.shift)).filter((v) => Math.abs(v) < 400); return x.shift + (d.length ? middle(d) : 0); });
    const TURN = 7;
    let cost = cand.map(() => 0);
    const back = [];
    for (const v of s) {
      const low = Math.min(...cost);
      const from = cost.indexOf(low);
      const step = cand.map((c, i) => (cost[i] <= low + TURN ? i : from));
      cost = cand.map((c, i) => Math.min(cost[i], low + TURN) + (Math.abs(near(ruler, v + c)) <= CLOSE ? 0 : 1));
      back.push(step);
    }
    let at = cost.indexOf(Math.min(...cost));
    const pick = new Array(s.length);
    for (let i = s.length - 1; i >= 0; i--) { pick[i] = at; at = back[i][at]; }
    const pieces = [];
    for (let i = 0; i < s.length; i++) { const l = pieces.at(-1); if (l && l.c === pick[i]) l.to = i; else pieces.push({ c: pick[i], from: i, to: i }); }
    let hits = 0;
    for (const q of pieces) {
      const d = s.slice(q.from, q.to + 1).map((v) => near(ruler, v + cand[q.c])).filter((v) => Math.abs(v) <= CLOSE);
      hits += d.length;
      q.hits = d.length;
      q.shift = cand[q.c] + middle(d);
    }
    // How many lines would land close to something by pure luck
    const span = Math.max(1, Math.min(ruler.at(-1), s.at(-1)) - Math.max(ruler[0], s[0]));
    const luck = 1 - Math.exp((-ruler.length * 2 * CLOSE) / Math.max(span, 60000));
    const share = hits / s.length;
    const sure = (share - luck) / Math.max(0.05, 1 - luck);
    const score = sure - (speed === 1 ? 0 : 0.06) - (pieces.length - 1) * 0.012;
    if (!best || score > best.score) best = { score, sure, share, luck, speed, pieces, s, n: s.length };
  };
  SPEEDS.forEach(trial);
  // A shift that keeps growing evenly is really a slightly different speed: measure that instead.
  for (let go = 0; go < 2 && best && best.pieces.length > 2; go++) {
    let k = 0; let mx = 0; let my = 0; let xy = 0; let xx = 0;
    const pairs = best.pieces.flatMap((q) => best.s.slice(q.from, q.to + 1).map((v, i) => [starts[q.from + i], v + q.shift + near(ruler, v + q.shift)]).filter(([, y], i) => Math.abs(y - best.s[q.from + i] - q.shift) <= CLOSE));
    for (const [x, y] of pairs) { k++; mx += x; my += y; }
    mx /= k; my /= k;
    for (const [x, y] of pairs) { xy += (x - mx) * (y - my); xx += (x - mx) ** 2; }
    const speed = xx > 0 ? xy / xx : 1;
    if (Math.abs(speed / best.speed - 1) > 0.004 || Math.abs(speed / best.speed - 1) < 1e-5) break;
    const was = best;
    trial(speed);
    if (best === was) break;
  }
  return best;
};

/* ---------- Is somebody talking? (Silero VAD v5, MIT licence; see "Voice model licence.txt") ---------- */
const half = (h) => { const e = (h >> 10) & 31; const m = h & 1023; const v = e ? 2 ** (e - 15) * (1 + m / 1024) : m * 2 ** -24; return h & 0x8000 ? -v : v; };
const voice = () => {
  const b = fs.readFileSync(VOICE);
  let at = 12;
  const t = Array.from({ length: b.readInt32LE(8) }, () => {
    const n = b.readInt32LE(at);
    const a = new Float32Array(n);
    for (let i = 0; i < n; i++) a[i] = half(b.readUInt16LE(at + 4 + i * 2));
    at += 4 + n * 2;
    return a;
  });
  const [N, HOP, BINS] = [256, 128, 129];
  const win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  const cos = Float32Array.from({ length: N }, (_, i) => Math.cos((2 * Math.PI * i) / N));
  const sin = Float32Array.from({ length: N }, (_, i) => Math.sin((2 * Math.PI * i) / N));
  const flip = Uint8Array.from({ length: N }, (_, i) => { let r = 0; for (let k = 0; k < 8; k++) if (i & (1 << k)) r |= 128 >> k; return r; });
  const re = new Float32Array(N);
  const im = new Float32Array(N);
  const spectrum = (x, from, out, col) => {
    for (let i = 0; i < N; i++) { re[flip[i]] = x[from + i] * win[i]; im[i] = 0; }
    for (let len = 2; len <= N; len *= 2) {
      const h = len / 2;
      const jump = N / len;
      for (let i = 0; i < N; i += len) for (let k = 0; k < h; k++) {
        const c = cos[k * jump]; const s = -sin[k * jump];
        const p = i + k; const q = p + h;
        const xr = re[q] * c - im[q] * s; const xi = re[q] * s + im[q] * c;
        re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi;
      }
    }
    for (let k = 0; k < BINS; k++) out[k * 4 + col] = Math.hypot(re[k], im[k]);
  };
  // One layer: three neighbours in time, then keep what is positive.
  const layer = (x, inside_, long, w, bias, outside, stride) => {
    const steps = Math.floor((long - 1) / stride) + 1;
    const out = new Float32Array(outside * steps);
    for (let o = 0; o < outside; o++) for (let k = 0; k < steps; k++) {
      const c = k * stride;
      let v = bias[o];
      let j = o * inside_ * 3;
      for (let i = 0; i < inside_; i++, j += 3) {
        const r = i * long + c;
        v += w[j + 1] * x[r];
        if (c > 0) v += w[j] * x[r - 1];
        if (c + 1 < long) v += w[j + 2] * x[r + 1];
      }
      out[o * steps + k] = v > 0 ? v : 0;
    }
    return out;
  };
  const sig = (x) => 1 / (1 + Math.exp(-x));
  // Sound at 16 kHz in, the chance of speech for every 32 ms out.
  return (pcm) => {
    const chunks = Math.floor(pcm.length / 512);
    const out = new Float32Array(chunks);
    const x = new Float32Array(640);
    const spec = new Float32Array(BINS * 4);
    const hid = new Float32Array(128);
    const cell = new Float32Array(128);
    const gate = new Float32Array(512);
    for (let c = 0; c < chunks; c++) {
      x.copyWithin(0, 512, 576);
      x.set(pcm.subarray(c * 512, c * 512 + 512), 64);
      for (let i = 0; i < 64; i++) x[576 + i] = x[574 - i];
      for (let f = 0; f < 4; f++) spectrum(x, f * HOP, spec, f);
      const e = layer(layer(layer(layer(spec, BINS, 4, t[0], t[1], 128, 1), 128, 4, t[2], t[3], 64, 2), 64, 2, t[4], t[5], 64, 2), 64, 1, t[6], t[7], 128, 1);
      for (let g = 0; g < 512; g++) {
        let v = t[10][g] + t[11][g];
        const r = g * 128;
        for (let i = 0; i < 128; i++) v += t[8][r + i] * e[i] + t[9][r + i] * hid[i];
        gate[g] = v;
      }
      let y = t[13][0];
      for (let i = 0; i < 128; i++) {
        cell[i] = sig(gate[128 + i]) * cell[i] + sig(gate[i]) * Math.tanh(gate[256 + i]);
        hid[i] = sig(gate[384 + i]) * Math.tanh(cell[i]);
        if (hid[i] > 0) y += t[12][i] * hid[i];
      }
      out[c] = sig(y);
    }
    return out;
  };
};

/* ---------- Lining up with the speech ---------- */
const tools = new Set();
process.on('exit', () => tools.forEach((p) => p.kill()));
const listen = (url, from, secs, headers) => new Promise((resolve, reject) => {
  const extra = Object.entries(headers).map(([k, v]) => `${k}: ${v}\r\n`).join('');
  const p = spawn(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-protocol_whitelist', 'http,https,tcp,tls,crypto', ...(extra ? ['-headers', extra] : []),
    '-ss', String(from), '-t', String(secs), '-i', url, '-map', '0:a:0', '-vn', '-sn', '-dn', '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  tools.add(p);
  const got = [];
  let bad = '';
  const stop = setTimeout(() => p.kill(), 35000);
  p.stdout.on('data', (d) => got.push(d));
  p.stderr.on('data', (d) => { bad = (bad + d).slice(-400); });
  p.on('error', (e) => { clearTimeout(stop); reject(e); });
  p.on('close', () => {
    tools.delete(p);
    clearTimeout(stop);
    const b = Buffer.concat(got);
    // Under 8 seconds says nothing; otherwise use whatever did arrive.
    if (b.length < 16000 * 4 * 8) { reject(new Error(`no sound: ${bad.replace(/https?:\S+/g, '(address)').trim()}`)); return; }
    resolve(new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3))));
  });
});
const STEP = 32; // ms per speech value
// When a line is showing, as [from, to) in steps, without overlaps.
const showing = (subs, speed) => {
  const out = [];
  for (const x of subs) {
    const a = Math.max(0, Math.round((x.a * speed) / STEP));
    const b = Math.min(Math.round((x.b * speed) / STEP), a + Math.round((900 + x.say.length * 75) / STEP)); // Lines often stay up after the words
    const l = out.at(-1);
    if (l && a <= l[1]) l[1] = Math.max(l[1], b); else if (b > a) out.push([a, b]);
  }
  return out;
};
const totals = (w) => { // Running sums, so a stretch of speech is added up in one go
  if (!w.sum) { w.sum = new Float64Array(w.p.length + 1); w.sq = 0; for (let i = 0; i < w.p.length; i++) { w.sum[i + 1] = w.sum[i] + w.p[i]; w.sq += w.p[i] * w.p[i]; } }
  return w;
};
// How well speech and lines go together with the subtitle moved later by d steps (-1 to 1).
const together = (on, heard, d) => {
  let xy = 0; let x1 = 0; let y1 = 0; let xx = 0; let k = 0;
  for (const w of heard) {
    const base = Math.round((w.from * 1000) / STEP) - d;
    const n = w.p.length;
    let lo = 0; let hi = on.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (on[m][1] <= base) lo = m + 1; else hi = m; }
    for (let i = lo; i < on.length && on[i][0] < base + n; i++) {
      const s = Math.max(0, on[i][0] - base); const e = Math.min(n, on[i][1] - base);
      xy += w.sum[e] - w.sum[s]; y1 += e - s;
    }
    x1 += w.sum[n]; xx += w.sq; k += n;
  }
  const vx = xx - (x1 * x1) / k; const vy = y1 - (y1 * y1) / k;
  return vx > 0 && vy > k * 0.01 ? (xy - (x1 * y1) / k) / Math.sqrt(vx * vy) : 0;
};
const EDGE = 0.05; // Another speed has to be clearly better than the ordinary one
const toSpeech = (subs, heard, reach) => {
  heard.forEach(totals);
  const side = Math.round(reach / STEP);
  const gap = Math.round(1200 / STEP);
  const all = SPEEDS.slice(0, 5).map((speed) => {
    const on = showing(subs, speed);
    const sum = Float64Array.from({ length: 2 * side + 1 }, (_, i) => together(on, heard, i - side));
    let top = 0;
    for (let i = 1; i < sum.length; i++) if (sum[i] > sum[top]) top = i;
    let next = 0; // The best rival that is not the same peak
    let mean = 0; let sq = 0;
    for (let i = 0; i < sum.length; i++) { if (Math.abs(i - top) > gap && sum[i] > next) next = sum[i]; mean += sum[i]; sq += sum[i] * sum[i]; }
    mean /= sum.length;
    const sd = Math.sqrt(Math.max(1e-9, sq / sum.length - mean * mean));
    let a = top; let b = top; // The middle of everything close to the highest value
    while (a > 0 && sum[a - 1] > sum[top] * 0.97) a--;
    while (b < sum.length - 1 && sum[b + 1] > sum[top] * 0.97) b++;
    return { speed, on, shift: ((a + b) / 2 - side) * STEP, match: sum[top], next, z: (sum[top] - mean) / sd };
  });
  const worth = (x) => x.match - (x.speed === 1 ? 0 : EDGE);
  const best = all.reduce((x, y) => (worth(y) > worth(x) ? y : x));
  best.rival = Math.max(best.next, ...all.filter((x) => Math.abs(x.speed - best.speed) > 0.002).map((x) => x.match)); // 24 and 23.976 are as good as equal
  return best;
};
const agrees = (r, w) => together(r.on, [totals(w)], Math.round(r.shift / STEP));
// Limits chosen from about 1,200 trials with right and wrong subtitles: a match has to stand out,
// and then a piece of sound that wasn't used to find it has to agree.
const clear = (r, secs) => secs >= 90 && r.match >= 0.35 && r.match - r.rival >= 0.1 && r.z >= 4.5;
const AGREE = 0.35;

/* ---------- Putting it together ---------- */
// Answer: from which moment (ms in the video) which delay (ms) counts: delay = add + grow * time.
const plan = (speed, pieces, s) => pieces.map((q, i) => ({
  from: i ? Math.round((s[pieces[i - 1].to] + pieces[i - 1].shift + s[q.from] + q.shift) / 2) : 0,
  add: q.shift / speed,
  grow: 1 - 1 / speed,
}));
const sync = async ({ url, body, time = 0, headers = {}, torrent = false, log = () => {} }) => {
  const subs = lines(String(body));
  if (subs.length < 12) return { how: 'none', why: 'few lines' };
  let file = { lists: [], size: 0, length: 0 };
  try { file = await inside(url, headers); } catch (e) { log('index', e.message); }
  const rulers = file.lists.filter((x) => x.starts.length >= 25);
  log('inside', file.mkv, file.lists.map((x) => [x.lang, x.codec, x.starts.length].join(':')).join(' '));
  let best = null;
  for (const x of rulers) {
    const r = toRuler(subs, x.starts);
    if (r && (!best || r.score > best.score)) best = { ...r, lang: x.lang };
  }
  if (best) log('ruler', best.lang, 'sure', best.sure.toFixed(2), 'share', best.share.toFixed(2), 'speed', best.speed.toFixed(4), best.pieces.map((p) => `${Math.round(p.shift)}x${p.hits}`).join(' '));
  if (best && best.sure >= 0.38 && best.n * best.share >= 12) {
    const strong = best.pieces.filter((p) => p.hits >= 5);
    return { how: 'inside', sure: +best.sure.toFixed(2), plan: plan(best.speed, strong.length ? strong : best.pieces, best.s) };
  }
  // The film's own full subtitles don't fit this one at all: it is for something else.
  if (rulers.some((x) => x.starts.length >= 200)) return { how: 'none', why: 'made for another version' };
  // No usable subtitles inside: listen to a few pieces of the sound.
  const talk = subs.filter(spoken);
  if (talk.length < 12 || !fs.existsSync(FFMPEG)) return { how: 'none', why: 'nothing to compare with' };
  const total = Math.min(file.length / 1000 || Infinity, talk.at(-1).b / 1000 + 30);
  const rate = file.size && total < Infinity ? file.size / total : 1e6; // Bytes per second of video
  const secs = rate > 6e5 ? 45 : 60;
  const most = torrent ? 6 : Math.min(8, Math.floor(260e6 / (secs * rate))); // Never pull in more than about 260 MB
  if (most < 3) return { how: 'none', why: 'too heavy to listen to' };
  // A download that is still running is only read just ahead of where you are watching.
  const spots = torrent
    ? [0, 1, 2, 3, 4, 5].map((i) => time / 1000 + 5 + i * secs)
    : [0.2, 0.5, 0.8, 0.35, 0.65, 0.1, 0.42, 0.9].map((x) => total * x);
  const hear = voice();
  const heard = [];
  let found = null;
  const until = Date.now() + 110000;
  // One piece at a time: some sources only allow a few connections, and the film needs its own.
  for (const from of spots.slice(0, most)) {
    if (from + 20 >= total) continue;
    if (Date.now() > until) break;
    const pcm = await listen(url, from, secs, headers).catch((e) => { log('sound', e.message); return null; });
    if (!pcm) continue;
    const piece = { from, p: hear(pcm) };
    const fits = found && agrees(found, piece);
    heard.push(piece);
    const long = heard.reduce((n, w) => n + w.p.length * STEP, 0) / 1000;
    const now = toSpeech(talk, heard, 90000);
    log('speech', `${Math.round(long)}s`, 'match', now.match.toFixed(2), 'rival', now.rival.toFixed(2), 'z', now.z.toFixed(1), 'shift', Math.round(now.shift), 'speed', now.speed.toFixed(4), 'agrees', fits ? fits.toFixed(2) : '-');
    if (fits >= AGREE && Math.abs(now.shift - found.shift) < 400 && Math.abs(now.speed - found.speed) < 0.002) return { how: 'speech', sure: +now.match.toFixed(2), plan: [{ from: 0, add: now.shift / now.speed, grow: 1 - 1 / now.speed }] };
    found = clear(now, long) ? now : null;
  }
  return { how: 'none', why: heard.length ? 'not sure' : 'no sound' };
};

module.exports = { sync, inside, lines, toRuler, toSpeech, agrees, voice, listen, spoken, clear };

// Started by the helper with one job on the way in, and one answer on the way out.
if (require.main === module) {
  const got = [];
  process.stdin.on('data', (d) => got.push(d));
  process.stdin.on('end', async () => {
    let answer;
    try { answer = await sync(JSON.parse(Buffer.concat(got).toString('utf8'))); } catch (e) { answer = { how: 'none', why: String(e.message).replace(/https?:\S+/g, '(address)') }; }
    process.stdout.write(JSON.stringify(answer), () => process.exit(0));
  });
}
