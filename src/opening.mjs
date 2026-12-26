// The opening: the name is out of focus until a pair of glasses passes over it.
// The glasses then fly to the portrait and land on the real pair as the photo lights up.
import {clamp, mix, smooth, glide} from './stops.mjs';

// Traced from the 1672 x 941 portrait.
export const LENS = {x: 1217, y: 325, points: [1173,309,1174,290,1190,286,1217,286,1247,286,1260,290,1260,310,1261,348,1251,363,1218,364,1186,365,1173,347,1173,309]};
const OTHER = {x: 1097, y: 326, points: [1055,310,1056,290,1068,288,1094,288,1124,288,1139,293,1139,311,1139,348,1129,365,1101,365,1069,365,1055,351,1055,310]};
const MID = {x: 1157, y: 326};
const WIDTH = 212, HEIGHT = 80;
const curve = (points, at) => {
  const p = points.map((v, i) => at(v, i % 2));
  return `M${p.slice(0, 2).join(' ')}C${p.slice(2).join(' ')}Z`;
};
const rim = l => curve(l.points, (v, y) => (y ? l.y : l.x) + (v - (y ? l.y : l.x)) * 1.035);

export function opening({reel, name, photo, landing, onLand}) {
  reel.innerHTML = `<svg viewBox="1027 246 260 160" aria-hidden="true">
    <defs><linearGradient id="metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff4dc"/><stop offset=".45" stop-color="#d9b98a"/><stop offset="1" stop-color="#8fb2ff"/></linearGradient>
    <linearGradient id="pane" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#cfe0ff" stop-opacity=".2"/><stop offset=".42" stop-color="#7fa6ff" stop-opacity=".03"/><stop offset=".5" stop-color="#fff" stop-opacity=".12"/><stop offset=".58" stop-color="#7fa6ff" stop-opacity=".03"/><stop offset="1" stop-color="#3b6dff" stop-opacity=".16"/></linearGradient></defs>
    <path d="${rim(LENS)}${rim(OTHER)}" fill="url(#pane)"/>
    <path d="${rim(LENS)}${rim(OTHER)}M1141 306Q1155 299 1171 306M1262 309L1286 307M1053 309L1038 309" fill="none" stroke="url(#metal)" stroke-width="2.1" stroke-linecap="round"/>
  </svg>`;
  const glasses = reel.firstChild, soft = name.cloneNode(true);
  reel.prepend(soft);
  let path, box, frame, focused = 0, start = 0, before = 0, ready = false, done = false, land;
  const landed = new Promise(r => { land = r; });
  const picture = photo.querySelector('img');
  picture.decode().catch(() => {}).then(() => { ready = true; });

  function measure() {
    const range = document.createRange();
    range.selectNodeContents(name);
    const text = range.getBoundingClientRect(), own = name.getBoundingClientRect();
    box = own;
    Object.assign(soft.style, {left: own.left + 'px', top: own.top + 'px', width: own.width + 'px'});
    const scale = parseFloat(getComputedStyle(name).fontSize) * 1.16 / HEIGHT;
    const y = own.top + own.height * .5, wide = WIDTH * scale;
    path = {scale, from: {x: text.left + wide * .44, y}, to: {x: Math.max(text.right - wide * .2, text.left + wide * .5), y}};
  }
  // Put the glasses somewhere, and focus the name inside the lenses and everywhere they have been.
  function place(x, y, scale, turn) {
    glasses.style.transform = `translate(${x}px,${y}px) rotate(${turn}deg) scale(${scale})`;
    const c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180);
    const on = l => {
      let px = 0;
      const out = [];
      l.points.forEach((v, i) => {
        if (i % 2 === 0) { px = (v - MID.x) * scale; return; }
        const py = (v - MID.y) * scale;
        out.push(x + px * c - py * s - box.left, y + px * s + py * c - box.top);
      });
      return curve(out, v => v.toFixed(1));
    };
    focused = Math.max(focused, x + (OTHER.x - MID.x) * scale - box.left);
    const lenses = on(OTHER) + on(LENS), far = 4000;
    name.style.clipPath = `path("M-200 -300H${focused}V900H-200Z${lenses}")`;
    soft.style.clipPath = `path(evenodd,"M${focused} -300H${far}V900H${focused}Z${lenses}")`;
  }
  function finish() {
    if (done) return;
    done = true;
    cancelAnimationFrame(frame);
    name.style.clipPath = photo.style.maskImage = photo.style.opacity = '';
    reel.replaceChildren();
    document.body.classList.remove('opening', 'focusing', 'reveal');
    land();
  }
  function step(now) {
    if (done) return;
    // A frame that took too long, or a photo still on its way, holds the glasses rather than skipping them ahead.
    const gap = now - before;
    before = now;
    if (gap > 50) start += gap - 17;
    else if (!ready && now - start > 900) start += gap;
    const t = now - start, end = landing();
    const sweep = glide(0, 1250, t), fly = glide(980, 1980, t);
    const x = mix(mix(path.from.x, path.to.x, sweep), end.x, fly);
    const y = mix(path.from.y, end.y, fly) - Math.sin(Math.PI * fly) * innerHeight * .05;
    const turn = -5 * (1 - sweep) + Math.sin(Math.PI * fly) * 7;
    place(x, y, path.scale * (end.scale / path.scale) ** fly, turn);
    if (t > 1250) focused = 4000;
    // The photo is lit from the glasses outwards.
    const lit = smooth(1620, 2750, t);
    photo.style.opacity = smooth(1600, 1900, t);
    photo.style.maskImage = `radial-gradient(circle at ${end.x}px ${end.y}px,#000 ${lit * 95}%,transparent ${lit * 95 + 22}%)`;
    const flash = smooth(1780, 1980, t) * (1 - smooth(1980, 2500, t));
    glasses.style.filter = `drop-shadow(0 0 ${6 + flash * 10}px rgba(110,160,255,${.35 + flash * .65})) brightness(${1 + flash * 1.4})`;
    glasses.style.opacity = 1 - smooth(2050, 2500, t);
    if (t > 1500 && !document.body.classList.contains('reveal')) onLand();
    if (t > 2850) return finish();
    frame = requestAnimationFrame(step);
  }
  return {
    finish, measure,
    async play() {
      await document.fonts.ready;
      if (!done) {
        measure();
        document.body.classList.add('focusing');
        start = before = performance.now();
        frame = requestAnimationFrame(step);
      }
      return landed;
    },
  };
}
