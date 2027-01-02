// Rules that hold: a settings page with two valid pay rules, then a save that used to overwrite too much.
import {seg, number, text, box, stroke, tick} from './kit.mjs';
import {U, TONE, screen, app, card, chip, button, field, toast, cursor, visit, avatar} from './ui.mjs';
import {clamp, mix, glide} from '../stops.mjs';

const PAY = 60000, DAY = PAY / 30, RATE = .1;
// Unpaid days come off before the percentage (A) or after it (B).
export function result(policy, days) {
  const unpaid = days * DAY, base = policy ? PAY : PAY - unpaid, cut = base * RATE;
  return {unpaid, cut, total: PAY - unpaid - cut};
}
const SWAP = 2.1; // when the cursor picks the other rule, unless the visitor got there first

function policies(c, s, W) {
  const {shown, solo, t} = s, H = W * .625, q = shown.policy, u = glide(0, 1, q), second = q > .5;
  const A = result(0, shown.days), B = result(1, shown.days), cut = mix(A.cut, B.cut, q), total = PAY - A.unpaid - cut, days = Math.round(shown.days);
  const R = app(c, W, H, 'Settings'), pad = solo ? 12 : 20, y = R.y + (solo ? 46 : 74);
  text(c, 'Pay rules', R.x + pad, R.y + (solo ? 31 : 45), solo ? 18 : 25, U.ink, {weight: 660, track: -.035});
  chip(c, W - pad, R.y + (solo ? 25 : 37), second ? 'Organisation B' : 'Organisation A', 'blue', {align: 'right', size: solo ? 14.5 : 17});

  // ---- the setting
  const x = R.x + pad, lw = solo ? 222 : 318, h = H - y - pad, p = solo ? 12 : 18;
  card(c, x, y, lw, h);
  text(c, 'Unpaid days come off', x + p, y + (solo ? 25 : 34), solo ? 14.5 : 17, U.ink, {weight: 620});
  const option = (i, title, more) => {
    const oh = solo ? 54 : 76, oy = y + (solo ? 36 : 50) + i * (oh + (solo ? 8 : 11)), on = Number(second) === i, r = solo ? 8 : 10, cy = oy + oh / 2;
    box(c, x + p, oy, lw - p * 2, oh, 11, {fill: on ? '#e9efff' : '#fff', stroke: on ? U.accent : '#ccd4e1', width: on ? 2.2 : 1.2});
    c.beginPath(); c.arc(x + p + r + 11, cy, r, 0, 7); c.fillStyle = '#fff'; c.fill(); c.strokeStyle = on ? U.accent : '#9aa6ba'; c.lineWidth = 2; c.stroke();
    if (on) { c.fillStyle = U.accent; c.beginPath(); c.arc(x + p + r + 11, cy, r * .52, 0, 7); c.fill(); }
    text(c, title, x + p + r * 2 + 22, cy - (solo ? 2 : 3), solo ? 14.5 : 17, U.ink, {weight: 600});
    text(c, more, x + p + r * 2 + 22, cy + (solo ? 15 : 20), solo ? 12.5 : 14.5, U.soft);
    return [x + p + r + 11, cy];
  };
  option(0, 'Before deductions', 'Reduces the pay first');
  const other = option(1, 'After deductions', 'Comes off at the end');
  const by = y + (solo ? 166 : 246);
  text(c, 'Unpaid days', x + p, by + (solo ? 21 : 27), solo ? 14 : 16.5, U.ink);
  const sw = solo ? 84 : 112, sx = x + lw - p - sw, sh = solo ? 31 : 40;
  box(c, sx, by, sw, sh, 9, {fill: '#fff', stroke: '#c6cedc', width: 1.2});
  text(c, '−', sx + sw * .17, by + sh * .67, solo ? 17 : 21, U.soft, {align: 'center'}); text(c, '+', sx + sw * .83, by + sh * .67, solo ? 17 : 21, U.soft, {align: 'center'});
  text(c, String(days), sx + sw / 2, by + sh * .67, solo ? 16 : 19, U.ink, {align: 'center', weight: 640});
  if (!solo) {
    text(c, 'Deductions', x + p, by + 75, 16.5, U.ink);
    box(c, sx, by + 50, sw, sh, 9, {fill: '#fff', stroke: '#c6cedc', width: 1.2});
    text(c, '10%', sx + sw / 2, by + 77, 18, U.ink, {align: 'center', weight: 600});
  }

  // ---- the payslip it produces
  const px = x + lw + (solo ? 12 : 20), pw = W - px - pad, pp = solo ? 13 : 22;
  card(c, px, y, pw, h);
  text(c, 'Payslip', px + pp, y + (solo ? 26 : 38), solo ? 16 : 21, U.ink, {weight: 650, track: -.03});
  text(c, solo ? 'March' : 'Ben Carter · March', px + pw - pp, y + (solo ? 25 : 37), solo ? 13 : 15.5, U.soft, {align: 'right'});
  const row = solo ? 35 : 62, top = y + (solo ? 38 : 56), size = solo ? 15 : 18.5, swing = Math.sin(Math.PI * u);
  const line = (at, label, value, tone, lift = 0) => {
    const ly = top + at * row;
    if (tone) box(c, px + pp * .5 + lift * 10, ly + 4, pw - pp, row - 8, 9, {fill: TONE[tone][0], stroke: lift > .02 ? TONE[tone][1] + '66' : null, width: 1.5});
    text(c, label, px + pp + lift * 10, ly + row * .6, size, tone ? TONE[tone][1] : U.ink, {weight: 560});
    text(c, value, px + pw - pp + lift * 10, ly + row * .6, size, tone ? TONE[tone][1] : U.ink, {weight: 620, align: 'right'});
  };
  line(0, 'Pay', number(PAY));
  line(mix(2, 1, u), 'Deductions 10%', '−' + number(cut), 'grey', -swing * .6);
  line(mix(1, 2, u), solo ? 'Unpaid days' : `Unpaid days (${days})`, '−' + number(A.unpaid), 'amber', swing);
  const ty = top + 3 * row + (solo ? 5 : 9), th = solo ? 44 : 72;
  box(c, px + pp * .5, ty, pw - pp, th, 11, {fill: '#0f7a50'});
  text(c, 'Take-home', px + pp + 3, ty + th * .6, solo ? 15.5 : 20, '#d5f5e6', {weight: 580});
  text(c, number(total), px + pw - pp - 3, ty + th * .655, solo ? 24 : 35, '#fff', {weight: 680, align: 'right', track: -.045});
  const cy = H - pad - (solo ? 11 : 20);
  const pick = (left, name, r, on) => { text(c, name, left, cy, solo ? 14 : 17, on ? U.ink : U.faint, {weight: 640}); text(c, number(r.total), left + (solo ? 15 : 20), cy, solo ? 14 : 17, on ? '#0f7a50' : U.faint, {weight: on ? 650 : 500}); };
  pick(px + pp, 'A', A, !second); pick(px + pp + (solo ? 73 : 98), 'B', B, second);
  text(c, solo ? 'Both valid' : 'Both are valid', px + pw - pp, cy, solo ? 13 : 16, U.soft, {align: 'right'});

  if (!s.touched) { const m = visit(t, SWAP, [x + lw * .8, H * .93], other, [x + lw * .7, H * .8]); cursor(c, m.x, m.y, {...m, size: solo ? 1.1 : 1.5}); }
}

const HALF = 3.6;
// [field, before, after]. The form has no box for the correction: that was added somewhere else.
const FIELDS = [['Base pay', '60,000', '62,000'], ['Allowance', '5,000', '5,000'], ['Correction', '1,200', ''], ['Start date', '1 April', '1 April']];
function saving(c, {t, solo}, W) {
  const all = solo ? FIELDS.slice(0, 3) : FIELDS; // a small screen has room for three
  const H = W * .625, after = t >= HALF, e = after ? t - HALF : t, PRESS = .55;
  const R = app(c, W, H, 'People'), pad = solo ? 12 : 20, y = R.y + (solo ? 50 : 76), h = H - y - (solo ? 48 : 70); // leaves room for the message at the bottom
  const fly = glide(.75, 1.55, e), landed = e > 1.55, show = seg(e, 1.55, 1.85);
  avatar(c, R.x + pad + (solo ? 13 : 18), R.y + (solo ? 26 : 38), solo ? 13 : 18, 'BC', '#3f7cc4');
  text(c, 'Ben Carter', R.x + pad + (solo ? 34 : 47), R.y + (solo ? 32 : 46), solo ? 18 : 25, U.ink, {weight: 660, track: -.035});
  chip(c, W - pad, R.y + (solo ? 26 : 38), after ? 'After the fix' : 'Before the fix', after ? 'green' : 'amber', {align: 'right', size: solo ? 14.5 : 17});

  const gap = solo ? 14 : 24, lw = (W - R.x - pad * 2 - gap) * .46, x = R.x + pad, rx = x + lw + gap, rw = W - pad - rx, p = solo ? 11 : 18, fh = solo ? 33 : 44, size = solo ? 14.5 : 17.5;
  card(c, x, y, lw, h); card(c, rx, y, rw, h);
  const title = (left, s, more) => { text(c, s, left, y + (solo ? 24 : 32), solo ? 15 : 18, U.ink, {weight: 640}); if (!solo) text(c, more, left, y + 52, 14, U.soft); };
  title(x + p, solo ? 'Edit pay' : 'Edit pay details', 'One person is changing the pay');
  title(rx + p, solo ? 'Saved record' : 'Saved record', 'Someone else added the correction');

  // ---- the form
  const first = y + (solo ? 52 : 86), step = solo ? 52 : 71;
  const form = all.filter(f => f[0] !== 'Correction');
  form.forEach(([name, , next], i) => field(c, x + p, first + i * step, lw - p * 2, name, next, {h: fh, size, state: i ? '' : 'on'}));
  const b = button(c, x + p, y + h - p - (solo ? 34 : 44), e > PRESS && !landed ? 'Saving' : landed ? 'Saved' : 'Save', e > PRESS && !landed ? 'busy' : landed ? 'done' : 'primary', {h: solo ? 34 : 44, size: solo ? 15 : 17.5, w: lw - p * 2, spin: e > PRESS && !landed ? Math.floor(t * 12) / 12 : -1, down: e > PRESS ? clamp(1 - (e - PRESS) / .25) : 0});

  // ---- the record it is saved to
  const rstep = (h - (solo ? 38 : 74)) / all.length, ry = i => y + (solo ? 34 : 66) + i * rstep, rh = rstep - (solo ? 7 : 11);
  const line = (left, top, w, name, value, tone, {alpha = 1, edge} = {}) => {
    c.save(); c.globalAlpha *= alpha;
    box(c, left, top, w, rh, 9, {fill: tone ? TONE[tone][0] : '#f1f4f9', stroke: edge ?? (tone ? TONE[tone][1] + '55' : '#dbe1eb'), width: edge || tone ? 2 : 1.2});
    text(c, name, left + 12, top + rh / 2 + size * .36, size * .94, tone ? TONE[tone][1] : U.soft, {weight: 540});
    text(c, value, left + w - 12, top + rh / 2 + size * .36, size, tone ? TONE[tone][1] : U.ink, {weight: 640, align: 'right'});
    c.restore();
  };
  all.forEach(([name, old, next], i) => {
    const mine = name !== 'Correction', wiped = !after && !mine && landed, glow = landed && mine ? 1 - seg(e, 1.9, 2.8) : 0;
    line(rx + p, ry(i), rw - p * 2, name, wiped ? 'Wiped' : landed && mine ? next : !mine && after && landed ? old + '  ✓' : old, wiped ? 'red' : mine ? null : 'green', {edge: glow > .05 ? U.accent : null});
  });
  // ---- what travels: the whole record before, only the form's own fields after
  const gone = 1 - seg(e, 1.5, 1.75), lift = seg(e, .6, .8);
  if (lift && gone) all.forEach(([name, , next], i) => {
    const mine = name !== 'Correction';
    if (after && !mine) return;
    const k = after ? glide(.75 + i * .07, 1.45 + i * .07, e) : fly;
    line(mix(x + p, rx + p, k), ry(i), mix(lw - p * 2, rw - p * 2, k), name, mine ? next : 'empty', mine ? 'blue' : 'red', {alpha: lift * gone});
  });
  toast(c, R.x + R.w / 2, H - (solo ? 24 : 35), after ? 'Saved. The correction is still there.' : 'Saved, but the correction is gone.', after ? 'green' : 'red', show, solo ? 14.5 : 18);
  const m = visit(e, PRESS, [x + lw * .9, H * .6], [b.cx + 12, b.cy + 4], [x + lw + gap / 2, H * .9]);
  cursor(c, m.x, m.y, {...m, alpha: e < PRESS ? seg(e, 0, .1) : m.alpha, size: solo ? 1.1 : 1.5});
}

export const rules = {
  id: 'rules', width: 1600, height: 1000,
  seconds: [4, HALF * 2 - .4],
  input: {policy: 0, days: 2},
  HALF,
  mark: s => s.beat ? s.t >= HALF : s.input.policy, // tells the page which button to light up
  // Shows both policies once, until the visitor takes over.
  auto(s) { if (!s.touched && s.beat === 0) s.input.policy = s.t > SWAP ? 1 : 0; },
  say: ({beat, input}) => beat ? '' : `Organisation ${input.policy ? 'B' : 'A'}, ${input.days} unpaid days: ${number(result(input.policy, input.days).total)} paid.`,
  draw(c, s) { screen(c, 1600, s.solo ? 520 : 860, W => s.beat ? saving(c, s, W) : policies(c, s, W)); },
};
