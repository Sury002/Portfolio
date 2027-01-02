// The made-up business app the stories run in. It copies no real product.
// Everything is drawn in the app's own pixels; `screen` scales them up to the display. Narrow
// windows get fewer, larger pixels, so the app rearranges itself the way a real one does.
import {clamp, mix, smooth} from '../stops.mjs';
import {text, box, stroke, tick, cross} from './kit.mjs';

export const U = {
  page: '#edf0f5', card: '#fbfcfe', line: '#d9dfe9', ink: '#1a2235', soft: '#56627a', faint: '#8b96aa',
  accent: '#2f5bea', side: '#161d30', sideOn: '#2a3654', sideText: '#a9b4ca',
};
// [background, text]
export const TONE = {
  blue: ['#dfe8ff', '#1d49c9'], green: ['#d3f2e1', '#0a7246'], amber: ['#ffebc2', '#855000'], red: ['#ffdde1', '#b81f34'], grey: ['#e5e9f1', '#525d74'],
};

const PATHS = Object.fromEntries(Object.entries({
  home: 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6',
  people: 'M9 11a3.5 3.5 0 1 0 0-7a3.5 3.5 0 0 0 0 7zM2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5c2.3.8 3.5 2.8 3.5 5.5',
  money: 'M3 6h18v12H3zM12 9.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5z',
  book: 'M4 5h5a3 3 0 0 1 3 3v12a3 3 0 0 0-3-2H4zM20 5h-5a3 3 0 0 0-3 3v12a3 3 0 0 1 3-2h5z',
  receipt: 'M5 3h14v18l-3.5-2-3.5 2-3.5-2L5 21zM9 8h6M9 12h6',
  sliders: 'M4 8h9M17 8h3M4 16h3M11 16h9M15 5.5v5M9 13.5v5',
  search: 'M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14zM20 20l-4-4',
  bell: 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  alert: 'M12 4l9 16H3zM12 10v4.5M12 17.4v.1',
  info: 'M12 3.5a8.5 8.5 0 1 0 0 17a8.5 8.5 0 0 0 0-17zM12 11v5M12 7.6v.1',
  back: 'M14 6l-6 6 6 6', down: 'M7 10l5 5 5-5', bank: 'M4 9l8-5 8 5zM6 12v5M10 12v5M14 12v5M18 12v5M4 20h16',
}).map(([k, d]) => [k, new Path2D(d)]));

export function icon(c, name, x, y, size, color, width = 2) {
  c.save();
  c.translate(x, y); c.scale(size / 24, size / 24);
  c.strokeStyle = color; c.lineWidth = width; c.lineCap = c.lineJoin = 'round';
  c.stroke(PATHS[name]);
  c.restore();
}

// Runs `draw` in app pixels. W is the width of the app in those.
export function screen(c, width, W, draw) {
  c.save();
  c.scale(width / W, width / W);
  draw(W);
  c.restore();
}

// Side menu and top bar. Returns where the page goes.
const NAV = [['home', 'Home'], ['people', 'People'], ['money', 'Payments'], ['book', 'Ledger'], ['receipt', 'Expenses'], ['sliders', 'Settings']];
export function app(c, W, H, page, {side = W >= 860 ? 150 : W >= 640 ? 50 : 0, org = 'Sample Co'} = {}) {
  c.fillStyle = U.page; c.fillRect(0, 0, W, H);
  const top = W >= 640 ? 46 : 40;
  c.fillStyle = U.card; c.fillRect(side, 0, W - side, top);
  c.fillStyle = U.line; c.fillRect(side, top - 1, W - side, 1);
  if (side) { c.fillStyle = U.side; c.fillRect(0, 0, side, H); }
  const mark = (x, y) => { box(c, x, y, 24, 24, 7, {fill: U.accent}); c.fillStyle = '#fff'; for (const [dx, h] of [[6, 7], [10.5, 12], [15, 9]]) { c.beginPath(); c.roundRect(x + dx, y + 18 - h, 3.2, h, 1.6); c.fill(); } };
  if (side) {
    mark(13, 11);
    if (side > 100) text(c, org, 45, 28.5, 14.5, '#fff', {weight: 600});
    NAV.forEach(([i, label], k) => {
      const y = 58 + k * 38, on = label === page;
      if (on) { box(c, 8, y, side - 16, 32, 8, {fill: U.sideOn}); box(c, 0, y + 6, 3, 20, 1.5, {fill: U.accent}); }
      icon(c, i, side > 100 ? 17 : 15, y + 6, 20, on ? '#fff' : U.sideText, 1.8);
      if (side > 100) text(c, label, 46, y + 21, 14, on ? '#fff' : U.sideText, {weight: on ? 600 : 480});
    });
  } else mark(12, 8);
  text(c, page, side + (side ? 20 : 46), top / 2 + 5.5, 15.5, U.ink, {weight: 620});
  avatar(c, W - 26, top / 2, 13, 'MR', '#7a5bd0');
  icon(c, 'bell', W - 68, top / 2 - 10, 20, U.soft, 1.8);
  if (W - side > 560) {
    box(c, W - 262, top / 2 - 14, 174, 28, 8, {fill: U.page, stroke: U.line, width: 1});
    icon(c, 'search', W - 254, top / 2 - 8, 16, U.faint);
    text(c, 'Search', W - 232, top / 2 + 4.5, 13, U.faint);
  }
  return {x: side, y: top, w: W - side, h: H - top};
}

export function card(c, x, y, w, h, {r = 12, fill = U.card, stroke: line = U.line, width = 1} = {}) {
  box(c, x, y + 2, w, h, r, {fill: '#1a22350d'});
  box(c, x, y, w, h, r, {fill, stroke: line, width});
}
const wide = (c, s, size, weight) => { c.save(); c.font = `${weight} ${size}px Geist,Arial,sans-serif`; c.letterSpacing = size * -.02 + 'px'; const w = c.measureText(s).width; c.restore(); return w; };

export function chip(c, x, y, label, tone, {align = 'left', size = 13, alpha = 1, h = size * 1.75} = {}) {
  const [back, ink] = TONE[tone], w = wide(c, label, size, 600) + h * .85, left = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
  box(c, left, y - h / 2, w, h, h / 2, {fill: back, alpha});
  text(c, label, left + w / 2, y + size * .35, size, ink, {weight: 600, align: 'center', alpha});
  return w;
}
// kind: primary, plain, off or done. Anchored to its right edge with align 'right'.
export function button(c, x, y, label, kind = 'primary', {h = 36, size = 14.5, glyph, spin = -1, down = 0, align = 'left', w} = {}) {
  const gap = glyph || spin >= 0 || kind === 'done' ? size * 1.5 : 0;
  w ??= wide(c, label, size, 600) + gap + h * .85;
  const left = align === 'right' ? x - w : x;
  const [fill, ink, line] = {primary: [U.accent, '#fff'], plain: [U.card, U.ink, '#c3ccdb'], off: ['#dfe4ed', '#6d788e'], done: TONE.green, busy: ['#8aa4f3', '#fff']}[kind];
  const s = 1 - .05 * down;
  c.save();
  c.translate(left + w / 2, y + h / 2); c.scale(s, s); c.translate(-w / 2, -h / 2);
  box(c, 0, 0, w, h, 9, {fill: down && kind === 'primary' ? '#1f46c4' : fill, stroke: line, width: 1.2});
  const tx = (w - wide(c, label, size, 600) - gap) / 2;
  if (spin >= 0) spinner(c, tx + size * .5, h / 2, size * .5, spin, ink);
  else if (kind === 'done') tick(c, tx + size * .5, h / 2, size, ink);
  else if (glyph) icon(c, glyph, tx - 1, h / 2 - size * .6, size * 1.2, ink, 2.2);
  text(c, label, tx + gap, h / 2 + size * .35, size, ink, {weight: 600});
  c.restore();
  return {x: left, y, w, h, cx: left + w / 2, cy: y + h / 2};
}
export function avatar(c, x, y, r, initials, color) {
  c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
  text(c, initials, x, y + r * .32, r * .86, '#fff', {weight: 600, align: 'center'});
}
export function spinner(c, x, y, r, t, color) {
  c.save();
  c.strokeStyle = color; c.lineWidth = r * .34; c.lineCap = 'round';
  c.globalAlpha *= .3; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke();
  c.globalAlpha /= .3; c.beginPath(); c.arc(x, y, r, t * 7, t * 7 + 1.9); c.stroke();
  c.restore();
}
// A message across the page. k slides it open.
export function banner(c, x, y, w, h, tone, title, body, k, {spin = -1, size = 15} = {}) {
  if (k <= 0) return;
  const [back, ink] = TONE[tone];
  c.save();
  c.globalAlpha *= k;
  box(c, x, y, w, h, 11, {fill: back, stroke: ink + '38', width: 1.2});
  const cy = y + h / 2;
  if (spin >= 0) spinner(c, x + 23, cy, 8.5, spin, ink);
  else if (tone === 'green') tick(c, x + 23, cy, 19, ink);
  else icon(c, tone === 'amber' || tone === 'red' ? 'alert' : 'info', x + 12, cy - 11, 22, ink, 2.1);
  text(c, title, x + 44, body ? cy - 3 : cy + size * .35, size, ink, {weight: 640});
  if (body) text(c, body, x + 44, cy + size * 1.02, size * .88, ink);
  c.restore();
}
// A form field: label above, value inside. state: '', on, ok, bad, wait
export function field(c, x, y, w, label, value, {state = '', h = 38, size = 15, glyph, alpha = 1, faint, hint} = {}) {
  c.save();
  c.globalAlpha *= alpha;
  if (label) text(c, label, x, y - 7, size * .86, U.soft);
  const line = {on: U.accent, ok: '#27a871', bad: '#d98b12'}[state] ?? '#c6cedc';
  box(c, x, y, w, h, 8, {fill: state === 'bad' ? '#fff6e3' : U.card, stroke: line, width: state ? 2 : 1.2});
  if (state === 'on') box(c, x - 3, y - 3, w + 6, h + 6, 11, {stroke: U.accent + '33', width: 3});
  if (state === 'wait') skeleton(c, x + 12, y + h / 2 - 5, w * .45, 10);
  else text(c, value, x + 12, y + h / 2 + size * .36, size, faint ? U.faint : U.ink, {weight: faint ? 480 : 560});
  if (state === 'ok') tick(c, x + w - 18, y + h / 2, 17, '#1d9a64');
  if (glyph) icon(c, glyph, x + w - 29, y + h / 2 - 10, 20, state === 'bad' ? '#a86400' : U.soft);
  if (hint) text(c, hint, x, y + h + 16, size * .84, '#8a5300', {weight: 560});
  c.restore();
}
export function skeleton(c, x, y, w, h, alpha = 1) { box(c, x, y, w, h, h / 2, {fill: '#d5dce8', alpha}); }
// A short message at the bottom of the page.
export function toast(c, x, y, message, tone, k, size = 15) {
  if (k <= 0) return;
  const w = wide(c, message, size, 600) + 58, h = size * 2.7;
  c.save();
  c.globalAlpha *= k; c.translate(0, (1 - k) * 14);
  box(c, x - w / 2, y - h / 2 + 5, w, h, 12, {fill: '#0b112033'});
  box(c, x - w / 2, y - h / 2, w, h, 12, {fill: '#1a2236'});
  if (tone === 'green') tick(c, x - w / 2 + 23, y, 18, '#5fdca6'); else cross(c, x - w / 2 + 23, y, 18, '#ff8f9a');
  text(c, message, x - w / 2 + 42, y + size * .35, size, '#fff', {weight: 600});
  c.restore();
}
// The visitor's stand-in. `click` is 1 at the moment it presses.
export function cursor(c, x, y, {click = 0, alpha = 1, size = 1.25} = {}) {
  if (alpha <= 0) return;
  c.save();
  c.globalAlpha *= alpha;
  c.translate(x, y);
  if (click > 0) { c.strokeStyle = U.accent; c.globalAlpha *= click; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 8 + 20 * (1 - click), 0, 7); c.stroke(); c.globalAlpha = alpha; }
  const k = size * (1 - .14 * click);
  c.scale(k, k);
  c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 17); c.lineTo(4.2, 13.2); c.lineTo(7, 19.6); c.lineTo(9.8, 18.4); c.lineTo(7.1, 12.2); c.lineTo(12.4, 11.8); c.closePath();
  c.lineJoin = 'round'; c.strokeStyle = '#fff'; c.lineWidth = 3.2; c.stroke();
  c.fillStyle = '#10182b'; c.fill();
  c.restore();
}
// Moves between two points, presses at `at` and fades in and out around it.
export function visit(t, at, from, to, away = to) {
  const go = smooth(at - .85, at - .08, t), leave = smooth(at + .45, at + 1.2, t);
  return {
    x: mix(mix(from[0], to[0], go), away[0], leave), y: mix(mix(from[1], to[1], go), away[1], leave),
    click: t >= at ? clamp(1 - (t - at) / .4) : 0, alpha: smooth(at - .95, at - .75, t) * (1 - smooth(at + .8, at + 1.2, t)),
  };
}
