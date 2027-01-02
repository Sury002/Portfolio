// Read, then checked: an expense app reads a made-up receipt, and the code decides what to accept.
import {seg, fade, text, box, stroke, tick, cross} from './kit.mjs';
import {U, screen, card, chip, button, field, icon, spinner, skeleton} from './ui.mjs';
import {clamp, mix} from '../stops.mjs';

// The card that floats beside the phone, in its own pixels.
export const PANEL = {width: 1000, height: 1000};
// [label, value, where it is on the receipt, can a smudge hide it, is it accepted]
const FIELDS = [
  ['Amount', '18.40', 788, false, true],
  ['Date', '14 Feb 2026', 262, true, true],
  ['Currency', 'EUR', 788, false, true],
  ['Expense type', 'Pet grooming', 108, false, false],
];
const TYPES = ['Meals', 'Travel', 'Hotel', 'Fuel', 'Office supplies'];
const SCAN = 2.2, LOOK = 1.9; // when the scan ends, and when the expense type is looked up
const readAt = i => .5 + FIELDS[i][2] / 880 * (SCAN - .5);
const arrived = ({beat, t}, i) => beat ? 1 : seg(t, readAt(i) + .1 + i * .1, readAt(i) + .6 + i * .1);
const checked = ({beat, t}, i) => beat ? i === 3 ? seg(t, LOOK + .95, LOOK + 1.2) : seg(t, .35 + i * .45, .6 + i * .45) : 0;
export const panelIn = ({beat, t}) => beat ? 1 : seg(t, .9, 1.5);

// The paper, 560 x 880.
function receipt(c, smudged) {
  c.save();
  c.shadowColor = '#000c'; c.shadowBlur = 50; c.shadowOffsetY = 24;
  c.fillStyle = '#ece7db';
  c.beginPath(); c.moveTo(0, 0); c.lineTo(560, 0); c.lineTo(560, 880);
  for (let i = 1; i <= 14; i++) c.lineTo(560 - i * 40, i % 2 ? 852 : 880);
  c.closePath(); c.fill();
  c.restore();
  const ink = '#20242f', mono = (s, x, y, size, o) => text(c, s, x, y, size, ink, {mono: true, ...o});
  mono('CORNER CAFE', 280, 128, 62, {weight: 700, align: 'center'});
  mono('12 Sample Street', 280, 184, 36, {align: 'center'});
  mono('14 Feb 2026', 280, 276, 46, {align: 'center'});
  stroke(c, [[44, 330], [516, 330]], ink, 3, {dash: [10, 12]});
  [['Flat white', '4.20'], ['Flat white', '4.20'], ['Sandwich', '10.00']].forEach(([a, b], i) => { mono(a, 44, 412 + i * 74, 42); mono(b, 516, 412 + i * 74, 42, {align: 'right'}); });
  stroke(c, [[44, 636], [516, 636]], ink, 3, {dash: [10, 12]});
  mono('TOTAL', 44, 712, 46, {weight: 700});
  mono('EUR 18.40', 516, 792, 66, {weight: 700, align: 'right'});
  if (smudged) {
    c.save();
    c.beginPath(); c.rect(0, 0, 560, 850); c.clip();
    for (const [x, y, rx, ry, a] of [[250, 262, 190, 34, .8], [330, 272, 170, 42, .75], [200, 250, 120, 30, .6], [300, 480, 200, 60, .16]]) {
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, fade('#8a7a63', a)); g.addColorStop(.7, fade('#8a7a63', a * .75)); g.addColorStop(1, fade('#8a7a63', 0));
      c.save(); c.translate(x, y); c.rotate(-.12); c.scale(rx, ry); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore();
    }
    c.restore();
  }
}

export const read = {
  id: 'receipts', width: 824, height: 1780,
  seconds: [3.6, LOOK + 1.6],
  input: {smudged: false},
  say: ({input}) => input.smudged ? 'The date could not be read and the expense type was not allowed. Both are left for the person.' : 'Amount, date and currency are accepted. The expense type is not on the allowed list, so it is left for the person.',
  draw(c, s) {
    const {beat, t, input} = s, W = 275, H = 594;
    screen(c, 824, W, () => {
      c.fillStyle = U.page; c.fillRect(0, 0, W, H);
      text(c, '9:41', 32, 21, 13, U.ink, {weight: 640});
      icon(c, 'back', 11, 39, 24, U.ink, 2.2);
      text(c, 'New expense', 40, 57, 19, U.ink, {weight: 650, track: -.03});

      // ---- the photo
      const px = 14, py = 74, pw = W - 28, ph = 214, k = (ph - 16) / 880, rx = px + (pw - 560 * k) / 2, ry = py + 8;
      const g = c.createLinearGradient(0, py, 0, py + ph);
      g.addColorStop(0, '#3a2e26'); g.addColorStop(1, '#241b17');
      box(c, px, py, pw, ph, 16, {fill: g});
      c.save();
      c.beginPath(); c.roundRect(px, py, pw, ph, 16); c.clip();
      c.translate(rx, ry); c.scale(k, k);
      receipt(c, input.smudged);
      FIELDS.forEach(([, , line, smudges], i) => {
        const [top, tall] = {108: [62, 88], 262: [226, 74], 788: [728, 90]}[line];
        if (i !== 2) box(c, 22, top, 516, tall, 16, {stroke: smudges && input.smudged ? '#d98b12' : U.accent, width: 11, alpha: beat ? 1 : seg(t, readAt(i), readAt(i) + .2)});
      });
      const beam = beat ? 2 : clamp((t - .5) / (SCAN - .5)) * 1.1 - .05;
      if (t > .5 && beam < 1.04) {
        const b = c.createLinearGradient(0, beam * 880 - 220, 0, beam * 880);
        b.addColorStop(0, fade('#6999ff', 0)); b.addColorStop(1, fade('#6999ff', .55));
        c.fillStyle = b; c.fillRect(-200, beam * 880 - 220, 960, 220);
        c.fillStyle = '#a9c4ff'; c.fillRect(-200, beam * 880 - 5, 960, 11);
      }
      c.restore();
      for (const [x, y, dx, dy] of [[px + 12, py + 12, 1, 1], [px + pw - 12, py + 12, -1, 1], [px + 12, py + ph - 12, 1, -1], [px + pw - 12, py + ph - 12, -1, -1]]) stroke(c, [[x + dx * 18, y], [x, y], [x, y + dy * 18]], '#ffffffcc', 3);

      // ---- the form it fills in
      const done = beat && t > this.seconds[1] - .45, reading = !beat && t < SCAN + .3;
      text(c, done ? 'Checked by code' : beat ? 'Checking the answers' : reading ? 'Reading the receipt' : 'Read by AI', 16, 311, 15.5, done ? '#0f7a50' : U.ink, {weight: 640});
      if (!done && (beat || reading)) spinner(c, W - 25, 306, 7, t, U.accent); else if (done) tick(c, W - 26, 306, 17, '#1d9a64');
      FIELDS.forEach(([label, value, , smudges, allowed], i) => {
        const missing = smudges && input.smudged, in_ = arrived(s, i), ok = checked(s, i), y = 324 + i * 51, h = 43, good = allowed && !missing;
        const state = ok > .5 ? good ? 'ok' : 'bad' : in_ > .5 && !missing ? 'on' : '';
        const shake = !good && ok > 0 && ok < 1 ? Math.sin(ok * 24) * 5 * (1 - ok) : 0, x = 14 + shake, w = W - 28;
        box(c, x, y, w, h, 11, {fill: state === 'bad' ? '#fff3da' : U.card, stroke: {ok: '#27a871', bad: '#d98b12', on: U.accent}[state] ?? '#cbd3e0', width: state ? 2 : 1.2});
        text(c, label, x + 12, y + 27, 13.5, state === 'bad' ? '#8a5300' : U.soft);
        const right = x + w - (state === 'ok' || state === 'bad' ? 34 : 12);
        if (in_ < .5) skeleton(c, right - 70, y + 17, 70, 10);
        else text(c, state === 'bad' ? missing ? 'Type it in' : 'Choose one' : missing ? 'Not readable' : value, right, y + 27.5, 16, state === 'bad' ? '#8a5300' : missing ? U.faint : U.ink, {weight: 630, align: 'right', alpha: (in_ - .5) * 2, track: -.03});
        if (state === 'ok') tick(c, x + w - 18, y + h / 2, 17, '#1d9a64');
        if (state === 'bad') icon(c, missing ? 'alert' : 'down', x + w - 30, y + 11.5, 20, '#a86400');
      });
      const left = input.smudged ? '2 things to fill in' : '1 thing to fill in';
      button(c, 14, 532, done ? left : 'Submit', 'off', {w: W - 28, h: 44, size: 16.5});
    });
  },
  // Beside the phone: first what the model answered, then the list the code checks it against.
  panelStamp: s => [s.input.smudged, s.beat, s.beat || s.t < 4 ? s.t.toFixed(2) : ''].join(),
  panel(c, s) {
    const {beat, t, input} = s, W = 330, H = 330;
    c.clearRect(0, 0, PANEL.width, PANEL.height);
    screen(c, 1000, W, () => {
      box(c, 5, 5, W - 10, H - 10, 20, {fill: U.card, stroke: '#cdd5e2', width: 1.5});
      if (!beat) {
        text(c, 'What the model answers', 24, 42, 18.5, U.ink, {weight: 650, track: -.03});
        box(c, 20, 60, W - 40, H - 82, 13, {fill: U.side});
        text(c, '{', 36, 90, 17, '#8fa3cf', {mono: true});
        [['amount', '18.40', '#ffc46b'], ['date', input.smudged ? 'null' : '"2026-02-14"', input.smudged ? '#ff9aa4' : '#8ff0c6'], ['currency', '"EUR"', '#8ff0c6'], ['type', '"Pet grooming"', '#8ff0c6']].forEach(([a, b, color], i) => {
          const k = seg(t, readAt(i) + .1, readAt(i) + .4), y = 126 + i * 40;
          const w = text(c, a + ': ', 54, y, 17, '#a9bcf2', {mono: true, alpha: k});
          text(c, b, 54 + w, y, 17, color, {mono: true, alpha: k});
        });
        text(c, '}', 36, 284, 17, '#8fa3cf', {mono: true});
        return;
      }
      text(c, 'Allowed expense types', 24, 42, 18.5, U.ink, {weight: 650, track: -.03});
      const look = clamp((t - LOOK) / .8) * TYPES.length;
      TYPES.forEach((name, i) => {
        const y = 60 + i * 35, seen = look > i + .6, now = look > i && look < i + 1;
        box(c, 18, y, W - 36, 31, 8, {fill: now ? '#e3ebff' : '#f1f4f9'});
        text(c, name, 32, y + 21.5, 16, seen ? U.faint : U.ink, {weight: 540});
        if (seen) cross(c, W - 36, y + 15.5, 15, '#c0c9d8');
      });
      const k = seg(t, LOOK + .9, LOOK + 1.2);
      if (k) {
        box(c, 18, 243, W - 36, 64, 12, {fill: '#ffebc2', stroke: '#e3b65a', width: 1.5, alpha: k});
        text(c, '“Pet grooming” isn’t on the list', 32, 270, 16, '#7a4a00', {weight: 640, alpha: k, track: -.03});
        text(c, 'So it is left for the person to choose', 32, 292, 14.5, '#7a4a00', {alpha: k});
      } else if (t > .1) text(c, 'Is “Pet grooming” here?', 32, 281, 16.5, U.soft, {alpha: seg(t, LOOK - .6, LOOK - .3) * (1 - k), weight: 560});
    });
  },
};
