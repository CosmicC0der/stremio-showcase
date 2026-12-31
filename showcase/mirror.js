// Turns a style sheet around for right-to-left languages: left becomes right, a shadow or a
// slide to one side goes to the other, and so on. Vertical things and pictures stay as they are.
// A declaration with the comment /*keep*/ in it is left alone, and so are the rules below.
'use strict';

const NUM = /^([+-]?)(\d*\.?\d+)([a-z%]*)$/i;
// Cuts at a separator, but never inside brackets or quotes.
const cut = (s, sep) => {
  const out = [];
  let depth = 0;
  let quote = '';
  let from = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; }
    if (c === '"' || c === "'") quote = c;
    else if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (!depth && (sep === ' ' ? /\s/.test(c) : c === sep)) { out.push(s.slice(from, i)); from = i + 1; }
  }
  out.push(s.slice(from));
  return sep === ' ' ? out.filter(Boolean) : out;
};
const swap = (s) => s.replace(/(^|[^\w-]|-)(left|right)(?![\w])/gi, (_, a, b) => a + (b.toLowerCase() === 'left' ? 'right' : 'left'));
const minus = (v) => {
  const m = v.match(NUM);
  if (m) return +m[2] === 0 ? v : (m[1] === '-' ? '' : '-') + m[2] + m[3];
  return /^calc\(/i.test(v) ? `calc(-1 * (${v.slice(5, -1)}))` : /^(var|min|max|clamp)\(/i.test(v) ? `calc(-1 * ${v})` : v;
};
// The same place measured from the other side.
const across = (v) => {
  const m = v.match(NUM);
  if (!m) return /^(calc|var)\(/i.test(v) ? `calc(100% - ${v})` : swap(v);
  if (m[3] === '%') return `${+(100 - (m[1] + m[2])).toFixed(4)}%`;
  return +m[2] === 0 ? '100%' : `calc(100% - ${v})`;
};
// Four values go top, right, bottom, left.
const sides = (v) => { const p = cut(v, ' '); return p.length === 4 ? [p[0], p[3], p[2], p[1]].join(' ') : v; };
const corners = (v) => cut(v, '/').map((x) => {
  const p = cut(x, ' ');
  return p.length === 4 ? [p[1], p[0], p[3], p[2]].join(' ') : p.length === 3 ? [p[1], p[0], p[1], p[2]].join(' ') : p.length === 2 ? `${p[1]} ${p[0]}` : x.trim();
}).join(' / ');
const LENGTH = /^([+-]?(\d*\.)?\d+[a-z%]*|calc\(.*\)|var\(.*\))$/i;
const shadow = (v) => cut(v, ',').map((layer) => {
  const p = cut(layer, ' ');
  const at = p.findIndex((x, i) => LENGTH.test(x) && p[i + 1] !== undefined && LENGTH.test(p[i + 1])); // Two measures in a row: across, down
  if (at >= 0) p[at] = minus(p[at]);
  return p.join(' ');
}).join(', ');
// Runs f on what stands between the brackets of the named functions.
const inside = (v, names, f) => {
  const re = new RegExp(`(^|[^\\w-])(${names})\\(`, 'gi');
  let out = '';
  let from = 0;
  for (let m; (m = re.exec(v));) {
    const start = m.index + m[0].length;
    let i = start;
    for (let depth = 1; i < v.length && depth; i++) depth += v[i] === '(' ? 1 : v[i] === ')' ? -1 : 0;
    out += v.slice(from, start) + f(v.slice(start, i - 1), m[2].toLowerCase()) + ')';
    from = i;
    re.lastIndex = i;
  }
  return out + v.slice(from);
};
const moves = (v) => inside(v, 'translateX|translate3d|translate|rotateY|rotateZ|rotate|skewX|skewY|skew', (a) => { const p = cut(a, ','); p[0] = minus(p[0].trim()); return p.join(','); });
const place = (v) => { // "center 24%", "0 50%", "right 1rem top"
  const p = cut(v, ' ');
  if (!p.length || /left|right/i.test(v)) return swap(v);
  if (!/^(top|bottom|center)$/i.test(p[0]) && !(p.length === 1 && !NUM.test(p[0]))) p[0] = across(p[0]);
  return p.join(' ');
};
const gradients = (v) => inside(v, '(?:-webkit-)?(?:repeating-)?(?:linear|radial)-gradient', (a, name) => {
  const p = cut(a, ',');
  const first = p[0].trim();
  if (/linear/.test(name)) p[0] = /^to /i.test(first) ? swap(first) : /^-?[\d.]+(deg|turn|rad)$/i.test(first) ? minus(first) : p[0];
  else if (/(^|\s)at\s/i.test(first)) p[0] = first.replace(/(^|\s)at\s+(.*)$/i, (_, s, x) => `${s}at ${place(x)}`);
  return p.join(',');
});
const picture = (v) => cut(v, ',').map((layer) => {
  if (!/gradient\(/i.test(layer) && !/(^|\s)(left|right)(\s|$|\/)/i.test(layer)) return layer;
  return cut(gradients(layer), ' ').map((x) => (/\(/.test(x) ? x : swap(x))).join(' ');
}).join(',');
const shapes = (v) => {
  v = inside(v, 'inset', (a) => { const [box, round] = a.split(/\s+round\s+/); return sides(box) + (round ? ` round ${corners(round)}` : ''); });
  v = inside(v, 'polygon', (a) => cut(a, ',').map((x) => { const p = cut(x, ' '); if (p.length < 2) return x; p[0] = across(p[0]); return p.join(' '); }).join(', '));
  return inside(v, 'circle|ellipse', (a) => a.replace(/(^|\s)at\s+(.*)$/i, (_, s, x) => `${s}at ${place(x)}`));
};

const turn = (name, value) => {
  const n = name.toLowerCase();
  if (n.startsWith('--')) return [name, /gradient\(/i.test(value) ? picture(value) : value];
  const to = swap(name);
  if (/^(margin|padding|inset|border-(width|color|style)|scroll-(margin|padding))$/.test(n)) return [to, sides(value)];
  if (/radius$/.test(n)) return [to, n === 'border-radius' ? corners(value) : value];
  if (/^(box|text)-shadow$/.test(n)) return [to, shadow(value)];
  if (/^(-webkit-)?transform$/.test(n)) return [to, moves(value)];
  if (n === 'translate' || n === 'rotate') { const p = cut(value, ' '); if (p[0] !== 'none') p[0] = minus(p[0]); return [to, p.join(' ')]; }
  if (/^(-webkit-)?(transform|perspective)-origin$/.test(n) || /^(object|(-webkit-)?mask|background)-position(-x)?$/.test(n)) return [to, cut(value, ',').map((x) => place(x.trim())).join(', ')];
  if (/^(background|(-webkit-)?mask)(-image)?$/.test(n)) return [to, picture(value)];
  if (/filter$/.test(n)) return [to, inside(value, 'drop-shadow', shadow)];
  if (/clip-path$/.test(n)) return [to, shapes(value)];
  if (/^(text-align(-last)?|float|clear|justify-(content|items|self)|transition(-property)?|will-change|caption-side)$/.test(n)) return [to, swap(value)];
  return [to, value];
};

// Stremio's script places these itself, measured from the left.
const KEEP = /\.(segmented-control-[\w-]+ \.indicator|route-indicator|logo-[\w-]+\.inked)-/;

module.exports = (css) => {
  let out = '';
  let from = 0;
  let depth = 0;
  let quote = '';
  let still = false;
  const flush = (i) => { // One declaration ends here
    const text = css.slice(from, i);
    const m = !still && !/\/\*\s*keep\s*\*\//.test(text) && text.match(/^((?:\s|\/\*[\s\S]*?\*\/)*)(--[\w-]+|-?[a-z][\w-]*)(\s*:\s*)([\s\S]*?)(\s*!important)?(\s*)$/i);
    if (!m) { out += text; return; }
    const [name, value] = turn(m[2], m[4]);
    out += m[1] + name + m[3] + value + (m[5] || '') + m[6];
  };
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; }
    if (c === '/' && css[i + 1] === '*') { const e = css.indexOf('*/', i + 2); i = e < 0 ? css.length : e + 1; continue; }
    if (c === '"' || c === "'") quote = c;
    else if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (depth <= 0 && c === '{') { still = KEEP.test(css.slice(from, i)); out += css.slice(from, i + 1); from = i + 1; depth = 0; }
    else if (depth <= 0 && (c === ';' || c === '}')) { flush(i); out += c; from = i + 1; depth = 0; }
  }
  return out + css.slice(from);
};
