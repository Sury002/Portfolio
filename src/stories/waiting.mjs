// Less waiting: the app opening twice at the speed it was measured, then a ledger page filled two ways.
import {seg, number, text, box, stroke, tick} from './kit.mjs';
import {U, screen, app, card, chip, icon, skeleton, spinner, avatar} from './ui.mjs';
import {clamp, mix, glide} from '../stops.mjs';

const START = 1.7, BEFORE = 6.3, AFTER = 3.2; // seconds; the last two were measured on staging
const SPLIT = 5, ENTRIES = 12;

// A browser window. While `got` is below 1 the page is still on its way.
function browser(c, x, y, w, h, {got, total, color, ready, t, solo}) {
  const bar = solo ? 24 : 30;
  box(c, x, y + 10, w, h, 13, {fill: '#00000040'});
  c.save();
  c.beginPath(); c.roundRect(x, y, w, h, 12); c.clip();
  c.fillStyle = '#d4dae5'; c.fillRect(x, y, w, bar);
  ['#f2726b', '#f5bd4f', '#5cc46a'].forEach((f, i) => { c.fillStyle = f; c.beginPath(); c.arc(x + 15 + i * (solo ? 11 : 15), y + bar / 2, solo ? 3.4 : 4.5, 0, 7); c.fill(); });
  const ax = x + (solo ? 54 : 72);
  box(c, ax, y + 5, x + w - ax - 10, bar - 10, 7, {fill: '#f3f5f9'});
  text(c, 'app.example', ax + 10, y + bar / 2 + (solo ? 3.8 : 4.5), solo ? 10.5 : 13, U.soft);
  const X = x, Y = y + bar, W = w, H = h - bar;
  c.fillStyle = '#fbfcfe'; c.fillRect(X, Y, W, H);
  if (ready < 1) {
    // The file arriving
    c.fillStyle = color; c.fillRect(X, Y, W * got, 3.5);
    const cx = X + W / 2, cy = Y + H * .4;
    spinner(c, cx, cy, solo ? 13 : 20, t, color);
    text(c, got ? 'Loading' : 'Starting', cx, cy + (solo ? 37 : 54), solo ? 14 : 18, U.ink, {align: 'center', weight: 600});
    text(c, `${(got * total).toFixed(1)} of ${total} MB`, cx, cy + (solo ? 55 : 78), solo ? 13 : 16, U.soft, {align: 'center'});
  }
  if (ready > 0) {
    c.globalAlpha = ready;
    c.fillStyle = U.page; c.fillRect(X, Y, W, H);
    const side = solo ? 24 : 44, top = solo ? 22 : 34, pad = solo ? 8 : 14, L = X + side + pad, inner = W - side - pad * 2;
    c.fillStyle = U.side; c.fillRect(X, Y, side, H);
    ['home', 'people', 'money', 'book', 'receipt', 'sliders'].forEach((n, i) => icon(c, n, X + side / 2 - (solo ? 6 : 9), Y + (solo ? 9 : 14) + i * (solo ? 21 : 34), solo ? 12 : 18, i ? U.sideText : '#fff'));
    c.fillStyle = U.card; c.fillRect(X + side, Y, W - side, top);
    text(c, 'Home', L, Y + top / 2 + (solo ? 4 : 5.5), solo ? 12 : 16, U.ink, {weight: 640});
    avatar(c, X + W - (solo ? 14 : 22), Y + top / 2, solo ? 7 : 11, 'MR', '#7a5bd0');
    const cw = (inner - pad) / 2, ch = solo ? 42 : 66, cy = Y + top + pad;
    [['People', '24'], ['Open tasks', '7']].forEach(([a, b], i) => {
      const cx = L + i * (cw + pad);
      card(c, cx, cy, cw, ch, {r: 9});
      text(c, a, cx + (solo ? 8 : 13), cy + (solo ? 15 : 24), solo ? 10 : 14, U.soft);
      text(c, b, cx + (solo ? 8 : 13), cy + (solo ? 34 : 53), solo ? 18 : 27, U.ink, {weight: 660});
    });
    const gy = cy + ch + pad, gh = Y + H - gy - pad;
    card(c, L, gy, inner, gh, {r: 9});
    text(c, 'Hours this week', L + (solo ? 8 : 13), gy + (solo ? 16 : 25), solo ? 10.5 : 14.5, U.ink, {weight: 600});
    [.62, .8, .7, .95, .5].forEach((v, i) => {
      const bw = inner / 5 * .5, tall = (gh - (solo ? 34 : 54)) * v * ready;
      box(c, L + inner / 5 * (i + .25), gy + gh - (solo ? 8 : 14) - tall, bw, tall, 4, {fill: i === 3 ? U.accent : '#a9bcf2'});
    });
    c.globalAlpha = 1;
  }
  c.restore();
}

function race(c, {t, solo}, W) {
  const H = W * .625, e = Math.max(0, t - START);
  const g = c.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#1b2b57'); g.addColorStop(.55, '#31427c'); g.addColorStop(1, '#16213f');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  const pad = solo ? 14 : 28, gap = solo ? 14 : 26, w = (W - pad * 2 - gap) / 2, y = solo ? 62 : 88, h = H - y - (solo ? 56 : 92);
  const squeeze = glide(.4, 1.3, t);
  [[13.2, BEFORE, 'Before', '#e08a12'], [3.4, AFTER, 'After', '#179a63']].forEach(([total, time, name, color], i) => {
    const x = pad + i * (w + gap), done = e >= time;
    const size = i ? mix(13.2, 3.4, squeeze) : 13.2;
    text(c, name, x + 2, solo ? 28 : 40, solo ? 16 : 22, '#fff', {weight: 640});
    text(c, size.toFixed(1) + ' MB', x + w - 2, solo ? 30 : 42, solo ? 20 : 29, i ? '#7ff0bd' : '#ffd08a', {weight: 660, align: 'right', track: -.04});
    // The size of the file, to scale
    const by = solo ? 40 : 56, bh = solo ? 9 : 13;
    box(c, x, by, w, bh, bh / 2, {fill: '#ffffff1f'});
    box(c, x, by, w * size / 13.2, bh, bh / 2, {fill: i ? '#5fdca6' : '#ffc46b'});
    browser(c, x, y, w, h, {got: clamp(e / time), total, color, ready: seg(e, time, time + .3), t: t < START + time ? t : 0, solo});
    if (done) chip(c, x + w / 2, y + h - (solo ? 3 : 4), `Arrived in ${time} s`, i ? 'green' : 'amber', {align: 'center', size: solo ? 14 : 19, alpha: seg(e, time, time + .3)});
  });
  const over = seg(e, BEFORE + .2, BEFORE + .7), by = H - (solo ? 15 : 26);
  text(c, t < START ? (t > .4 ? 'Compressing the file' : 'The same app, opened twice') : Math.min(e, BEFORE).toFixed(1) + ' s', pad, by, solo ? 23 : 36, '#fff', {weight: 660, track: -.045, alpha: 1 - over});
  text(c, 'real speed, as measured on staging', W - pad, by - 1, solo ? 14 : 19, '#c3cdec', {align: 'right', alpha: seg(e, 0, .2) * (1 - over)});
  text(c, '74% smaller. Half the wait.', pad, by, solo ? 23 : 36, '#fff', {weight: 660, alpha: over, track: -.045});
}

const spots = n => Array.from({length: ENTRIES}, (_, i) => Math.floor((((i * 7 + 3) % ENTRIES + .5) / ENTRIES) * n + (i * 37 % 11) - 5));
function ledger(c, {t, input, shown, solo}, W) {
  const H = W * .625, R = app(c, W, H, 'Ledger'), pad = solo ? 12 : 20;
  const n = Math.round(shown.rows / 10) * 10, before = t < SPLIT;
  const run = clamp(t / (SPLIT - .5)) * ENTRIES, e = Math.min(ENTRIES - 1, Math.floor(run)), f = clamp(run - e);
  const reach = seg(t, SPLIT + .35, SPLIT + .85), turning = Math.floor(t * 12) / 12;
  // ---- the page people see
  const x = R.x + pad, lw = solo ? 212 : 348, ty = R.y + (solo ? 46 : 66), rows = solo ? 6 : 10, row = (H - ty - (solo ? 34 : 48)) / rows;
  text(c, 'Entries', x, R.y + (solo ? 30 : 42), solo ? 18 : 24, U.ink, {weight: 660, track: -.03});
  const state = before ? ['Loading', 'amber'] : ['Ready', 'green'];
  chip(c, x + lw, R.y + (solo ? 24 : 34), ...state, {align: 'right', size: solo ? 13.5 : 15.5, alpha: before ? 1 : reach});
  card(c, x, ty, lw, H - ty - (solo ? 12 : 18));
  const mid = x + lw * .5, hs = solo ? 12.5 : 14;
  text(c, 'Entry', x + 13, ty + 19, hs, U.soft, {weight: 560});
  text(c, 'Belongs to', mid, ty + 19, hs, U.soft, {weight: 560});
  for (let i = 0; i < rows; i++) {
    const y = ty + (solo ? 24 : 28) + row * i, cy = y + row / 2, mine = Math.floor(i * ENTRIES / rows);
    c.fillStyle = U.line; c.fillRect(x, y, lw, 1);
    text(c, `Receipt ${301 + i}`, x + 13, cy + 5, solo ? 14 : 16, U.ink, {weight: 540});
    const have = before ? e > mine || t > SPLIT - .5 : reach > .5, now = before && !have && e === mine;
    if (have) text(c, `Invoice ${88 + (i * 7) % 23}`, mid, cy + 5, solo ? 14 : 16, U.accent, {weight: 560});
    else if (now) spinner(c, mid + 8, cy, solo ? 5.5 : 7, turning, '#d98b12');
    else skeleton(c, mid, cy - 5, lw * .32, 10);
  }
  // ---- what the database does for it
  const qx = x + lw + (solo ? 12 : 20), qw = W - qx - pad, qy = R.y + (solo ? 12 : 20), qh = H - qy - (solo ? 12 : 18), p = solo ? 11 : 18;
  box(c, qx, qy, qw, qh, 13, {fill: U.side});
  text(c, 'Database', qx + p, qy + (solo ? 23 : 31), solo ? 15 : 18, '#fff', {weight: 620});
  text(c, `${number(n)} rows`, qx + qw - p, qy + (solo ? 23 : 31), solo ? 13.5 : 16, U.sideText, {align: 'right'});
  const G = {x: qx + p, y: qy + (solo ? 34 : 46), w: qw - p * 2, h: qh - (solo ? 138 : 196)};
  const cols = Math.max(1, Math.round(Math.sqrt(n * G.w / G.h))), lines = Math.ceil(n / cols), px = G.w / cols, py = G.h / lines, gp = Math.min(px, py) * .2;
  const head = before ? f * n : 0, hits = spots(n), at = i => [G.x + (i % cols + .5) * px, G.y + (Math.floor(i / cols) + .5) * py];
  for (let i = 0; i < n; i++) {
    const swept = before && i <= head && t > 0;
    c.fillStyle = swept ? `rgba(255,196,107,${.3 + .65 * Math.max(0, 1 - (head - i) / (n * .2))})` : '#33415f';
    c.fillRect(G.x + (i % cols) * px + gp / 2, G.y + Math.floor(i / cols) * py + gp / 2, px - gp, py - gp);
  }
  hits.forEach((h, i) => {
    const k = before ? (i < e || t > SPLIT - .5 ? 1 : 0) : reach;
    if (!k) return;
    const [hx, hy] = at(h), sx = Math.max(px - gp, solo ? 6 : 9), sy = Math.max(py - gp, solo ? 6 : 9);
    if (!before) stroke(c, [[G.x - p * .5, G.y + G.h / 2], [mix(G.x, hx, reach), mix(G.y + G.h / 2, hy, reach)]], '#5fdca6', 1.4, {alpha: .55 * reach});
    box(c, hx - sx / 2, hy - sy / 2, sx, sy, 2, {fill: '#5fdca6', alpha: k});
  });
  const by = G.y + G.h + (solo ? 22 : 32);
  const say = (y, label, value, color, alpha) => {
    text(c, label, qx + p, y, solo ? 13 : 16, '#c5cee0', {alpha});
    text(c, value, qx + p, y + (solo ? 23 : 32), solo ? 22 : 30, color, {weight: 660, alpha, track: -.04});
    text(c, 'rows read', qx + qw - p, y + (solo ? 22 : 31), solo ? 12.5 : 15, U.sideText, {align: 'right', alpha});
  };
  say(by, 'A search for every entry', (before ? '' : 'up to ') + number(before ? (e + f) * n : ENTRIES * n), '#ffc46b', 1);
  say(by + (solo ? 44 : 64), 'One indexed query', before ? '–' : '12', before ? '#56658a' : '#5fdca6', before ? .6 : 1);
}

export const waiting = {
  id: 'speed', width: 1600, height: 1000,
  seconds: [START + BEFORE + .9, SPLIT + 1.1],
  input: {rows: 400},
  say: ({beat, input}) => beat ? `With ${number(input.rows)} rows, separate searches read up to ${number(input.rows * ENTRIES)} rows. One indexed query reads 12.` : '13.2 megabytes arrives in 6.3 seconds. 3.4 megabytes arrives in 3.2 seconds.',
  draw(c, s) { screen(c, 1600, s.solo ? 520 : 860, W => s.beat ? ledger(c, s, W) : race(c, s, W)); },
};
