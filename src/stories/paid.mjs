// Paid once: a payment whose answer never comes back.
// view() is the whole story as data. The laptop, the bank's phone, the signal crossing the desk
// (src/signal.mjs) and the single-screen version for narrow windows are all drawn from it.
import {C, seg, text, box, stroke, tick, cross, person} from './kit.mjs';
import {U, screen, app, card, chip, button, banner, avatar, icon, cursor, visit} from './ui.mjs';
import {clamp, mix} from '../stops.mjs';

// What the payments page shows in each state: [label on every row, its colour, button, kind of button, message colour, title, text]
const STATUS = {
  approved: ['Approved', 'grey', 'Send to bank', 'primary'],
  sent: ['Sent', 'blue', 'Sending', 'busy', 'blue', 'Waiting for the bank', 'The payment has been sent.'],
  silent: ['No answer', 'amber', 'Send again', 'plain', 'amber', 'No answer from the bank', 'Did the payment arrive? We can’t tell.'],
  unconfirmed: ['Unconfirmed', 'amber', 'Send again', 'off', 'amber', 'Sending again is blocked', 'The bank may already have this payment.'],
  asking: ['Unconfirmed', 'amber', 'Checking', 'busy', 'blue', 'Asking the bank', 'What did you receive?'],
  safe: ['Approved', 'grey', 'Send to bank', 'primary', 'blue', 'The bank never received it', 'It is safe to send again.'],
  settled: ['Paid', 'green', 'Settled', 'done', 'green', 'The bank has it', 'Paid once, not twice.'],
};
export const KINDS = {request: C.blue, reply: C.green, ask: C.amber, yes: C.green, none: C.blue};

// Packets travel from us (u = 0) to the bank (u = 1) on the upper lane and back on the lower one.
export function view({beat, t, input}) {
  const back = input.cut === 'back';
  const v = {status: 'approved', since: 0, count: 0, bank: 'waiting', packets: [], plate: 0, hit: 0};
  const send = (kind, u, more) => v.packets.push({kind, u, lane: kind === 'request' || kind === 'ask' ? 0 : 1, alpha: 1, broken: 0, fall: 0, ...more});
  const say = (status, since) => { v.status = status; v.since = since; };
  const lost = alpha => back ? send('reply', .5, {broken: 1, fall: 1, alpha}) : send('request', .5, {broken: 1, fall: 1, alpha});
  if (beat > 0) { v.bank = back ? 'received' : 'nothing'; v.count = back ? 24 : 0; }

  if (beat === 0) {
    if (t > .6) { say('sent', .6); send('request', .4 * seg(t, .7, 2.3), {alpha: seg(t, .6, .8)}); }
  } else if (beat === 1) {
    say('sent', -9);
    if (back) {
      if (t < 1) send('request', mix(.4, 1, seg(t, 0, .9)), {alpha: 1 - seg(t, .8, .95)});
      if (t < .9) v.bank = 'waiting';
      v.count = 24 * seg(t, .9, 1.5);
      if (t > 1.5) send('reply', mix(1, .5, seg(t, 1.5, 2.3)), {alpha: seg(t, 1.5, 1.65), broken: seg(t, 2.3, 2.5), fall: clamp((t - 2.45) / .7)});
    } else {
      if (t < 1.2) v.bank = 'waiting';
      send('request', mix(.4, .5, seg(t, 0, .4)), {broken: seg(t, .4, .6), fall: clamp((t - .55) / .7)});
    }
    if (t > 3.1) say('silent', 3.1); // the same moment and the same words, whichever way it broke
  } else if (beat === 2) {
    say('silent', -9);
    if (t > .35) say('unconfirmed', .35);
    lost(.75);
    v.plate = seg(t, .3, .7);
    v.hit = Math.exp(-Math.max(0, t - 1.1) * 5) * (t > 1.1);
    if (t > .7 && t < 2.1) send('request', t < 1.1 ? mix(0, .3, ((t - .7) / .4) ** 2) : mix(.3, .12, seg(t, 1.1, 1.5)), {alpha: seg(t, .7, .8) * (1 - seg(t, 1.6, 2.1))});
  } else {
    say('asking', 0);
    v.plate = 1 - seg(t, 0, .4);
    if (t < .7) lost(.75 * (1 - seg(t, 0, .6)));
    if (t > .4 && t < 1.5) send('ask', seg(t, .4, 1.3), {alpha: seg(t, .4, .55) * (1 - seg(t, 1.25, 1.4))});
    if (t > 1.6 && t < 2.7) send(back ? 'yes' : 'none', 1 - seg(t, 1.6, 2.5), {alpha: seg(t, 1.6, 1.75) * (1 - seg(t, 2.45, 2.6))});
    if (back) { if (t > 2.5) say('settled', 2.5); }
    else {
      if (t > 2.5) say('safe', 2.5);
      if (t > 3.5) { say('sent', 3.5); if (t < 4.5) send('request', seg(t, 3.5, 4.4), {alpha: seg(t, 3.5, 3.65) * (1 - seg(t, 4.3, 4.45))}); }
      if (t > 4.4) { v.bank = 'received'; v.count = 24 * seg(t, 4.4, 4.9); }
      if (t > 4.9 && t < 5.9) send('yes', 1 - seg(t, 4.9, 5.7), {alpha: seg(t, 4.9, 5.05) * (1 - seg(t, 5.65, 5.8))});
      if (t > 5.7) say('settled', 5.7);
    }
  }
  return v;
}

// The cursor presses the button: to send, to try again, and to send a payment that never arrived.
const PRESS = [.6, null, 1.05, 3.5];

// A phone-sized crowd of other payments makes it a real account, but only the first one matters.
const STAFF = [['Ben Carter', '48,000', '#3f7cc4'], ['Chloe Martin', '52,500', '#b0577f'], ['Diego Silva', '45,000', '#3c8f74'], ['Emma Novak', '61,000', '#8661c1'], ['Finn Larsen', '39,500', '#b5713a'], ['Grace Okoro', '57,000', '#4a6fa8'], ['Hana Sato', '44,000', '#a14f4f'], ['Ivan Petrov', '50,500', '#5d8a3e']];
const initials = name => name.split(' ').map(w => w[0]).join('');

function payments(c, s, v, W, room) {
  const H = W * .625, solo = s.solo, press = PRESS[s.beat], since = s.t - v.since;
  const R = app(c, W, H, 'Payments');
  const [label, tone, action, kind, colour, title, body] = STATUS[v.status], x = R.x + (solo ? 12 : 20), w = R.w - (solo ? 24 : 40) - room;
  const turning = Math.floor(s.t * 12) / 12;
  text(c, 'March salaries', x, R.y + (solo ? 31 : 36), solo ? 18 : 22, U.ink, {weight: 660, track: -.03});
  text(c, solo ? '24 people' : '24 people · 1,184,500 in total', x, R.y + (solo ? 48 : 57), solo ? 13.5 : 14, U.soft);

  const shake = Math.sin(s.t * 60) * 6 * v.hit, hx = x + w;
  const b = button(c, hx + shake, R.y + (solo ? 14 : 18), action, kind, {align: 'right', h: solo ? 36 : 40, size: solo ? 14.5 : 16, glyph: kind === 'off' ? 'lock' : null, spin: kind === 'busy' ? turning : -1, down: press && s.t > press ? clamp(1 - (s.t - press) / .25) : 0});

  // The message pushes the table down as it opens.
  const open = title ? seg(since, 0, .3) : 0, settledIn = v.status === 'sent' && s.beat === 1 ? 1 : open;
  const by = R.y + (solo ? 62 : 72), bh = solo ? 50 : 56, ty = by + (bh + 10) * (title ? (['sent', 'safe'].includes(v.status) && s.beat % 3 === 0 && v.since < 1 ? open : 1) : 0);
  if (title) banner(c, x, by, w, bh, colour, title, solo ? null : body, settledIn, {spin: kind === 'busy' ? turning : -1, size: solo ? 15 : 16.5});

  card(c, x, ty, w, H - ty + 30);
  const row = solo ? 41 : 46, head = 30;
  text(c, 'Employee', x + 14, ty + 20, 13, U.soft, {weight: 560});
  if (!solo) text(c, 'Amount', x + w * .62, ty + 20, 13, U.soft, {weight: 560, align: 'right'});
  text(c, 'Status', x + w - 14, ty + 20, 13, U.soft, {weight: 560, align: 'right'});
  STAFF.forEach(([name, amount, color], i) => {
    const y = ty + head + row * i, cy = y + row / 2;
    if (y > H) return;
    c.fillStyle = U.line; c.fillRect(x, y, w, 1);
    avatar(c, x + 28, cy, solo ? 12 : 14, initials(name), color);
    text(c, solo ? name.split(' ')[0] : name, x + (solo ? 48 : 52), cy + 5.5, solo ? 15 : 16, U.ink, {weight: 540});
    if (!solo) text(c, amount, x + w * .62, cy + 5.5, 16, U.ink, {align: 'right'});
    // Every row changes, one after the other.
    chip(c, x + w - 12, cy, label, tone, {align: 'right', size: solo ? 13 : 14.5, alpha: seg(since, i * .05, .18 + i * .05)});
  });
  if (press) {
    const at = visit(s.t, press, [x + w * .55, H * .9], [b.cx - 4, b.cy + 3], [x + w * .8, H * .78]);
    cursor(c, at.x, at.y, {...at, size: solo ? 1.1 : 1.35});
  }
  return R;
}

const GREEN = '#0c5a49';
const count = v => String(Math.round(v.count));
function shape(c, x, y, size, color) { icon(c, 'bank', x - size / 2, y - size / 2, size, color, 2); }

export const paid = {
  id: 'work', width: 1600, height: 1000,
  seconds: [2.5, 3.6, 2.4, 6.4],
  input: {cut: 'back'},
  view,
  say: ({beat, input}) => beat === 1 ? (input.cut === 'back' ? 'The bank received the request, but its reply was lost.' : 'The request was lost before it reached the bank.') + ' Our system sees no answer.'
    : beat === 2 ? 'Sending again is refused.'
    : beat === 3 ? (input.cut === 'back' ? 'The bank confirms it has the payment. Settled, and everyone is paid once.' : 'The bank never received it, so it is sent again. Settled, and everyone is paid once.') : '',
  // On one screen the signal is part of the picture, so that one always changes.
  stamp(s) {
    const v = view(s), since = s.t - v.since, press = PRESS[s.beat];
    const busy = STATUS[v.status][3] === 'busy' && s.t < this.seconds[s.beat] ? Math.floor(s.t * 12) : 0, moving = press && s.t > press - 1 && s.t < press + 1.25 ? s.t : 0;
    return s.solo ? [s.input.cut, s.beat, s.t].join() : [s.beat, v.status, Math.min(1, since).toFixed(2), v.hit > .01 ? v.hit : 0, busy, moving].join();
  },
  bankStamp(s) { const v = view(s); return [v.bank, count(v), Math.min(3, s.t - (v.got ?? -9)).toFixed(2)].join(); },
  draw(c, s) {
    const v = view(s);
    if (s.solo) return screen(c, 1600, 500, W => both(c, s, v, W));
    screen(c, 1600, 640, W => payments(c, s, v, W, 0));
  },
  // The phone, standing in for the bank.
  bank(c, s) {
    const v = view(s), got = v.count > 0, H = 432;
    screen(c, 824, 200, W => {
      c.fillStyle = '#edf2f1'; c.fillRect(0, 0, W, H);
      text(c, '9:41', 24, 19, 11.5, U.ink, {weight: 640});
      box(c, 14, 36, 30, 30, 9, {fill: GREEN}); shape(c, 29, 51, 21, '#fff');
      text(c, 'The bank', 52, 57, 19, U.ink, {weight: 660, track: -.035});
      // The account
      const g = c.createLinearGradient(14, 78, 186, 200);
      g.addColorStop(0, '#12735d'); g.addColorStop(1, '#08403a');
      box(c, 14, 78, 172, 124, 18, {fill: g});
      text(c, 'Salaries received', 28, 101, 13.5, '#c4e6dc', {weight: 540});
      text(c, count(v), 27, 174, 74, '#fff', {weight: 660, track: -.06, alpha: got ? 1 : .45});
      if (got) { box(c, 139, 139, 32, 32, 16, {fill: '#ffffff26'}); tick(c, 155, 155, 18, '#8ff0c6', seg(v.count, 18, 24)); }
      text(c, 'Activity', 15, 230, 15, U.ink, {weight: 640});
      const line = (y, name, more, tone, label, k = 1) => {
        if (k <= 0) return;
        c.save(); c.globalAlpha *= k;
        box(c, 14, y, 172, 50, 13, {fill: '#fff', stroke: '#dbe4e2', width: 1});
        text(c, name, 25, y + 21, 14, U.ink, {weight: 600});
        text(c, more, 25, y + 38, 12, U.soft);
        if (label) chip(c, 177, y + 25, label, tone, {align: 'right', size: 12});
        c.restore();
      };
      const shift = got ? 57 * seg(v.count, 0, 14) : 57;
      if (got) line(240, 'Salaries', '24 people', 'green', 'Received', seg(v.count, 4, 20));
      else {
        box(c, 15, 241, 170, 48, 13, {stroke: '#b3c2bf', width: 1.5, dash: [5, 5]});
        text(c, v.bank === 'nothing' ? 'Nothing received' : 'No new payments', 100, 270, 14, v.bank === 'nothing' ? '#8a5300' : U.soft, {align: 'center', weight: 580});
      }
      line(240 + shift, 'Office rent', '1 March', 'grey', 'Paid');
      line(240 + shift + 57, 'Electricity', '27 February', 'grey', 'Paid');
      line(240 + shift + 114, 'Insurance', '20 February', 'grey', 'Paid');
    });
  },
};

// Both ends on one screen, for narrow windows and when 3D is unavailable.
function both(c, s, v, W) {
  const H = W * .625, pw = 128, px = W - pw - 12, gap = 62;
  payments(c, s, v, W, pw + gap);
  const got = v.count > 0, py = 52, ph = H - py - 10;
  box(c, px - 2, py + 4, pw + 4, ph, 22, {fill: '#1a223526'});
  box(c, px, py, pw, ph, 20, {fill: '#edf2f1', stroke: '#1b2336', width: 5});
  box(c, px + 11, py + 14, 24, 24, 7, {fill: GREEN}); shape(c, px + 23, py + 26, 17, '#fff');
  text(c, 'The bank', px + 41, py + 32, 16, U.ink, {weight: 660, track: -.035});
  const g = c.createLinearGradient(px, py + 50, px + pw, py + 170);
  g.addColorStop(0, '#12735d'); g.addColorStop(1, '#08403a');
  box(c, px + 10, py + 48, pw - 20, 112, 15, {fill: g});
  text(c, 'Salaries', px + 21, py + 70, 14.5, '#c4e6dc', {weight: 540});
  text(c, count(v), px + 20, py + 136, 64, '#fff', {weight: 660, track: -.06, alpha: got ? 1 : .45});
  chip(c, px + pw / 2, py + 184, {waiting: 'Waiting', nothing: 'Nothing came', received: 'Received'}[v.bank], got ? 'green' : v.bank === 'nothing' ? 'amber' : 'grey', {align: 'center', size: 14.5});
  for (const i of [0, 1]) box(c, px + 12, py + 206 + i * 22, pw - 24, 15, 7, {fill: '#dbe4e2', alpha: py + 206 + i * 22 < H - 26 ? 1 : 0});

  const A = px - gap - 2, B = px + 2, lanes = [118, 176];
  lanes.forEach(y => stroke(c, [[A + 6, y], [B - 8, y]], '#8fa0bf', 3, {dash: [.5, 7]}));
  if (v.plate) box(c, (A + B) / 2 - 3 - v.hit * 4, lanes[0] - 34 * v.plate, 7, 68 * v.plate, 3.5, {fill: '#e69a1c'});
  for (const p of v.packets) {
    const fall = p.fall ** 2;
    c.save();
    c.translate(mix(A + 2, B - 2, p.u), mix(lanes[p.lane], H - 26, fall)); c.rotate(-.25 * p.fall);
    c.globalAlpha = p.alpha * mix(1, .85, p.fall);
    packet(c, p.kind, 42, p.broken);
    c.restore();
  }
}
// A message, drawn around the origin. Also painted onto the cards in src/signal.mjs.
export function packet(c, kind, w, broken = 0) {
  const color = broken > .5 ? C.red : KINDS[kind], h = w * .68;
  box(c, -w / 2, -h / 2, w, h, w * .13, {fill: color});
  if (broken > .5) cross(c, 0, 0, h * .8, '#1d0b10');
  else if (kind === 'request') person(c, 0, 0, h * .8, '#0a1730');
  else if (kind === 'ask' || kind === 'none') text(c, kind === 'ask' ? '?' : '0', 0, h * .25, h * .74, '#0a1730', {weight: 700, align: 'center'});
  else tick(c, 0, 0, h * .7, '#08251a');
}
