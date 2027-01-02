import {STOPS, stopIndex, lastIndex, clamp, mix, smooth, glide} from './stops.mjs';
import {studio} from './studio.mjs';
import {opening, LENS} from './opening.mjs';
import {crawl} from './crawl.mjs';
import {tell, rules} from './stories/index.mjs';

const $ = s => document.querySelector(s);
const sections = [...document.querySelectorAll('section')];
const titles = ['Introduction', 'Experience', 'Toolkit', 'Paid once', 'Less waiting', 'Rules that hold', 'Read, then checked', 'Playground', 'About me', 'Contact'];
// Stories have no file: their picture is drawn when the list opens.
const tiles = ['Surya-hero.png', 'projects/wall.webp', 'Cert_Node.png', '', '', '', '', 'Snake Game.png', 'Cert_FullStack.png', 'Surya-hero.png'];
const pad = i => String(i + 1).padStart(2, '0');
const root = document.body.classList;
const ranges = sections.map(s => [stopIndex(s.id), lastIndex(s.id)]);
const LAST = STOPS.length - 1;
const LAB = stopIndex('lab'), EDU = stopIndex('education'), CONTACT = stopIndex('contact');

// ------------------------------------------------------------ chapters
const tale = tell();
const dialog = $('#chapter-list'), notes = $('#notes'), certs = $('#certificates');
$('.tiles').innerHTML = sections.map((el, i) => `<a href="#${el.id}"${tiles[i] ? ` style="--image:url('Assets/${encodeURI(tiles[i])}')"` : ' class="drawn"'}><i>${pad(i)}</i><span>${tiles[i] ? '' : '<small>Cause &amp; fix</small>'}${titles[i]}</span></a>`).join('');
$('.meter').innerHTML = '<span><b></b></span>'.repeat(sections.length);
const meter = [...document.querySelectorAll('.meter b')];
$('.count').textContent = pad(sections.length - 1);
$('#chapters').onclick = $('#menu').onclick = () => {
  for (const s of tale.stories) {
    const tile = $(`.tiles a[href="#${s.story.id}"]`);
    if (!tile.style.length) tile.style.setProperty('--image', `url(${tale.still(s).toDataURL('image/webp', .8)})`);
  }
  dialog.showModal();
};
for (const d of [dialog, notes, certs]) {
  d.querySelector('.dialogTop button').onclick = () => d.close();
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
}

// ------------------------------------------------------------ scroll <-> stops
const starts = STOPS.reduce((list, s) => [...list, list.at(-1) + s.span], [0]);
const total = starts[LAST];
$('main').style.height = 100 * (1 + total) + 'svh';
const unit = () => (document.documentElement.scrollHeight - innerHeight) / total;
const scrollFor = p => { const i = Math.min(Math.floor(p), LAST - 1); return unit() * mix(starts[i], starts[i + 1], p - i); };
function destination() {
  const at = clamp(scrollY / unit(), 0, total);
  let i = 0;
  while (i < LAST - 1 && at >= starts[i + 1]) i++;
  return clamp(i + (at - starts[i]) / STOPS[i].span, 0, LAST);
}

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let motion = !reduced.matches, playing = false;
let progress = destination(), x = 0, y = 0, px = 0, py = 0, t = 0, last = 0, frame, model, current = -1, stopNow = -1, flight = null;
const orbit = {x: 0, y: 0, tx: 0, ty: 0, grab: null};
const schedule = () => { frame ||= requestAnimationFrame(render); };

const stage = $('.stage'), photo = $('.portrait'), portrait = photo.querySelector('img'), shade = $('.shade'), veil = $('.veil');
const live = stage.querySelector('canvas');
const mobile = matchMedia('(max-aspect-ratio:1/1)');

// ------------------------------------------------------------ the glasses
const lens = LENS; // the one we travel through
let eyeX, eyeY, photoScale, viewW, viewH;
function focusPortrait() {
  viewW = stage.offsetWidth; viewH = stage.offsetHeight;
  const w = photo.offsetWidth, h = photo.offsetHeight;
  photoScale = Math.max(w / 1672, h / 941);
  eyeX = (w - 1672 * photoScale) * (mobile.matches ? .85 : .70) + lens.x * photoScale;
  eyeY = (h - 941 * photoScale) * (mobile.matches ? .30 : .24) + lens.y * photoScale;
  portrait.style.transformOrigin = eyeX + 'px ' + eyeY + 'px';
}
// Ease the reflected viewport into full resolution independently of the frame.
function placeLens(cx, cy, scale, glint, softness) {
  const fit = n => n < .78 ? n : n >= 1.22 ? 1 : 1 - (1.22 - n) ** 2 / .88;
  const sx = fit(scale * 96 / viewW), sy = fit(scale * 86 / viewH);
  const path = lens.points.map((v, i) => i % 2 ? viewH / 2 + (v - lens.y) * scale / sy : viewW / 2 + (v - lens.x) * scale / sx);
  stage.style.clipPath = 'path("M ' + path.slice(0, 2).join(' ') + ' C ' + path.slice(2).join(' ') + ' Z")';
  stage.style.transform = `translate(${cx - viewW * sx / 2}px,${cy - viewH * sy / 2}px) scale(${sx},${sy})`;
  // Only defocus the reflected light. Leave the portrait and rims sharp.
  const blur = Math.min(12, softness / Math.sqrt(sx * sy));
  stage.style.setProperty('--glint', glint * .42);
  stage.style.filter = glint > 0 ? `blur(${blur}px) brightness(${1 + glint * .18}) saturate(${1 - glint * .32})` : 'none';
  stage.style.maskImage = glint > 0 ? `radial-gradient(ellipse 36% 29% at 61% 45%,rgba(0,0,0,${1 - .85 * glint * glint}) 12%,black 100%)` : 'none';
  return viewW * sx / (viewH * sy);
}
function reflection(pos) {
  const zoom = smooth(0, .74, pos), center = smooth(.01, .48, pos);
  const cx = mix(eyeX, viewW / 2, center) - px * 11 * (1 - center);
  const cy = mix(eyeY, viewH / 2, center) - py * 9 * (1 - center);
  const initial = photoScale * 1.027;
  const scale = initial * Math.pow(Math.max(viewW, viewH) / (38 * initial), zoom);
  const depth = smooth(.04, .56, pos), softness = .82 * (1 - smooth(.05, .43, pos)), glint = 1 - depth;
  portrait.style.transform = `translate(${cx - eyeX}px,${cy - eyeY}px) scale(${scale / photoScale})`;
  portrait.style.filter = 'none';
  photo.style.overflow = pos > .001 ? 'visible' : 'hidden';
  if (!root.contains('opening')) photo.style.opacity = 1 - smooth(.55, .73, pos);
  // Clear glass at rest. The desk only appears in it as we get closer.
  stage.style.opacity = model ? depth ** 1.25 : 0;
  return placeLens(cx, cy, scale, glint, softness);
}

// ------------------------------------------------------------ copy
function chapter(i) {
  current = i;
  sections.forEach((s, j) => { s.inert = j !== i; });
  $('#chapters i').textContent = pad(i);
  $('#chapters').setAttribute('aria-label', titles[i] + ' — Open chapters');
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('active', a.hash === '#' + sections[i].id || (a.hash === '#work' && i >= 3 && i <= 7)));
  if (sections[i].id !== 'lab') model?.game.stop();
}
const features = sections.map(s => [...s.querySelectorAll('.features button')]);
features.forEach((list, i) => list.forEach((b, j) => { b.onclick = () => flyTo(ranges[i][0] + j); }));
function arrive(i) {
  stopNow = i;
  const s = sections.findIndex(e => e.id === STOPS[i].section);
  if (s !== current) chapter(s);
  const feature = i - ranges[s][0];
  features[s].forEach((b, j) => {
    b.parentElement.classList.toggle('on', j === feature);
    b.parentElement.classList.toggle('past', j < feature);
    b.setAttribute('aria-current', j === feature);
  });
  sections[s].classList.toggle('detail', feature > 0 && features[s].length > 0);
  for (const el of sections[s].querySelectorAll('[data-beats]')) el.hidden = !el.dataset.beats.includes(feature);
  const again = sections[s].querySelector('.replay span');
  if (again) again.textContent = again.parentElement.dataset.labels.split('|')[feature];
  flat();
  const next = STOPS[i + 1];
  $('#next').href = '#' + (next ? next.section : 'intro');
  $('#next span').textContent = next ? '↓' : '↑';
  const label = !next ? 'Back to top' : next.section !== STOPS[i].section ? 'Next: ' + titles[s + 1] : 'Next scene';
  $('#next b').textContent = i ? label : 'Scroll to explore';
  $('#next').setAttribute('aria-label', $('#next b').textContent);
}
// Without 3D, the story's own drawing stands on the page.
function flat() {
  const s = root.contains('flat') && tale.at(stopNow);
  $('#fallback').replaceChildren(...s ? [s.surfaces.main.canvas] : []);
}
function copy(pos) {
  sections.forEach((s, j) => {
    const [a, b] = ranges[j];
    let alpha = smooth(a - (j > 2 ? .34 : .44), a - .06, pos) * (1 - smooth(b + .2, b + .46, pos));
    if (j === 0) alpha = 1 - smooth(.035, .32, pos);
    if (j === 1) alpha = smooth(.78, 1, pos) * (1 - smooth(1.2, 1.5, pos));
    if (j === sections.length - 1) alpha = smooth(a - .4, a - .06, pos);
    s.style.visibility = alpha > .002 ? 'visible' : 'hidden';
    if (alpha <= .002) return;
    // My path brings its own portrait in, so only its words fade.
    (s.id === 'education' ? s.querySelector('.copy') : s).style.opacity = alpha;
    const delta = pos < a ? pos - a : Math.max(0, pos - b);
    const box = s.querySelector('.copy');
    box.style.transform = j === 0 ? `scale(${Math.exp(delta * .98)})` : `translateY(${-Math.sign(delta) * (1 - alpha) * 46}px)`;
    box.style.filter = alpha < .98 && motion ? `blur(${(1 - alpha) * 7}px)` : 'none';
  });
  meter.forEach((b, j) => {
    const [a, z] = ranges[j], end = j < ranges.length - 1 ? ranges[j + 1][0] : z;
    b.style.transform = `scaleX(${j === ranges.length - 1 ? smooth(a - .5, a, pos) : clamp((pos - a + .5) / (end - a))})`;
  });
}

// ------------------------------------------------------------ my path
// The snake from the game becomes the line, and each milestone lights up as it is eaten.
const me = $('.journey'), trail = [...me.querySelectorAll('path')], marks = [...me.querySelectorAll('li')];
const halo = me.querySelector('ellipse'), dates = me.querySelector('ol');
const worm = crawl($('.crawl'), trail.at(-1), [[150, 500], [210, 236], [690, 190]]);
const OUT = LAB + .1, HOME = EDU - .02;
function journey(pos) {
  const near = smooth(EDU - .78, EDU - .25, pos), gone = smooth(EDU + .26, EDU + .56, pos), sink = motion ? glide(EDU + .24, EDU + .72, pos) : 0;
  const crawling = Boolean(motion && model && pos > OUT && pos < EDU + .04);
  const over = motion ? sink === 1 : gone === 1;
  me.style.visibility = near > 0 && !over ? 'visible' : 'hidden';
  model?.game.release(crawling);
  const up = motion ? glide(EDU - .62, EDU - .08, pos) : 1; // steps up from below as the snake climbs
  me.style.setProperty('--rise', (1 - up + sink) * 108 + '%');
  me.style.setProperty('--px', px); me.style.setProperty('--py', py);
  // The finished line takes over from the snake once they look the same.
  const settled = crawling ? smooth(EDU - .1, EDU + .01, pos) : 1;
  let drawn = 1;
  if (crawling) drawn = worm.draw(clamp((pos - OUT) / (HOME - OUT)), model.cells(), 1 - smooth(EDU - .02, EDU + .04, pos));
  else worm.clear();
  if (!near || over) return;
  // The line and dates fade; the portrait steps back down in front of the next one.
  if (!motion) me.style.opacity = 1 - gone;
  else { me.style.opacity = 1; dates.style.opacity = 1 - gone; }
  halo.style.opacity = near * (1 - gone);
  trail.forEach(l => { l.style.opacity = settled * (1 - gone) * (l.classList.contains('bloom') ? .28 : 1); });
  marks.forEach((m, i) => m.classList.toggle('lit', drawn >= Math.min(worm.at[i], .985)));
}

// ------------------------------------------------------------ frame
function render(now) {
  frame = 0;
  const raw = now - last, dt = Math.min(64, raw);
  last = now;
  if (flight) {
    const f = clamp((now - flight.start) / flight.duration);
    scrollTo(0, scrollFor(mix(flight.from, flight.to, f < .5 ? 2 * f * f : 1 - 2 * (1 - f) ** 2)));
    if (f === 1) flight = null;
  }
  const goal = destination();
  if (goal > .004 && root.contains('opening') && !direct) intro.finish();
  const ease = motion ? 1 - Math.exp(-dt / 135) : 1;
  progress += (goal - progress) * ease;
  if (Math.abs(goal - progress) < .00005) progress = goal;
  px += ((motion ? x : 0) - px) * ease; py += ((motion ? y : 0) - py) * ease;
  if (!orbit.grab) { orbit.tx *= Math.exp(-dt / 420); orbit.ty *= Math.exp(-dt / 420); }
  orbit.x += (orbit.tx - orbit.x) * (1 - Math.exp(-dt / 70)); orbit.y += (orbit.ty - orbit.y) * (1 - Math.exp(-dt / 70));
  if (motion) t += dt * .001;
  const pos = motion ? progress : Math.round(progress);
  const at = Math.round(pos);
  if (stopNow !== at) arrive(at);
  copy(pos);
  // Wake-ups after a rest start gently; while something plays, time is real time.
  playing = tale.update(pos, now, Math.min(raw, playing ? 400 : 16) / 1000, motion, mobile.matches || root.contains('flat'));

  const entering = pos < .74, contact = smooth(CONTACT - .62, CONTACT - .2, pos), leave = smooth(EDU - .62, EDU - .1, pos);
  let aspect = viewW / viewH;
  if (entering) aspect = reflection(pos);
  else {
    stage.style.opacity = model ? (1 - leave * .62) * (1 - contact) : 0;
    stage.style.transform = stage.style.clipPath = stage.style.filter = stage.style.maskImage = 'none';
    stage.style.setProperty('--glint', 0);
    photo.style.opacity = contact;
    photo.style.overflow = 'hidden';
    if (contact) {
      portrait.style.filter = 'grayscale(1)';
      portrait.style.transform = `translate(${-px * 11}px,${-py * 9}px) scale(${1.027 + (1 - contact) * .12})`;
    }
  }
  let still = true;
  if (model && contact < 1) {
    shade.style.opacity = smooth(.76, 1, pos);
    model.settle(Boolean(flight || progress !== goal || orbit.grab), now, viewW, viewH);
    const state = model.paint(pos, t, dt / 1000, px, py, aspect, motion, orbit);
    still = state.still;
    if (!still && raw < 200) model.measure(raw, viewW, viewH);
  }
  journey(pos);
  const moving = flight || progress !== goal || Math.abs(px - x) + Math.abs(py - y) > .001 || orbit.grab || Math.abs(orbit.x) + Math.abs(orbit.y) > .0005;
  const unsharp = model && contact < 1 && !model.resting; // one last frame at full resolution
  if (moving || unsharp || playing || (motion && model && contact < 1 && pos > .2 && !still)) schedule();
}

// ------------------------------------------------------------ getting around
function flyTo(i) {
  const from = progress, distance = Math.abs(i - from);
  if (motion && model && distance <= 3.2) {
    const span = Math.abs(scrollFor(i) - scrollFor(from)) / innerHeight;
    flight = {start: performance.now(), from, to: i, duration: clamp(span * 900, 900, 6200)};
  } else if (motion) {
    // Too far to fly: dip to black and come up on the new shot, already moving.
    flight = null;
    veil.classList.add('down');
    setTimeout(() => {
      progress = i + (i < from ? .14 : -.14);
      if (i === 0) progress = 0;
      scrollTo(0, scrollFor(i));
      veil.classList.remove('down');
      schedule();
    }, 330);
  } else { progress = i; scrollTo(0, scrollFor(i)); }
  schedule();
}
function open(hash, instant) {
  const id = hash.slice(1), i = stopIndex(['payroll', 'ag-mobile'].includes(id) ? 'work' : id); // those sections are gone
  if (i < 0) return;
  if (dialog.open) dialog.close();
  if (instant) { progress = i; scrollTo(0, scrollFor(i)); schedule(); } else flyTo(i);
}
document.querySelectorAll('a[href^="#"]').forEach(a => a.onclick = e => {
  e.preventDefault();
  if (a.id === 'next') return flyTo(stopNow < LAST ? stopNow + 1 : 0);
  history.pushState(null, '', a.hash);
  open(a.hash);
});
addEventListener('popstate', () => open(location.hash || '#intro'));

function resize() {
  const keep = stopNow >= 0 ? progress : null;
  focusPortrait();
  if (root.contains('focusing')) intro.measure();
  model?.resize(viewW, viewH);
  if (keep !== null && Math.abs(destination() - keep) > .02 && !flight) scrollTo(0, scrollFor(keep));
  schedule();
}
addEventListener('resize', resize);
addEventListener('scroll', schedule, {passive: true});
for (const event of ['wheel', 'touchstart', 'pointerdown', 'keydown']) addEventListener(event, () => { flight = null; }, {passive: true});

// Drag any device to look around it. Touch keeps its normal scrolling.
const draggable = () => STOPS[stopNow]?.device || stopNow === LAB;
addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch' || e.button || !motion || !model || !draggable() || e.target.closest('a,button,label,dialog,header,footer')) return;
  orbit.grab = {x: e.clientX, y: e.clientY, ox: orbit.tx, oy: orbit.ty};
  root.add('grabbing');
  e.preventDefault();
});
addEventListener('pointermove', e => {
  x = e.clientX / innerWidth - .5; y = e.clientY / innerHeight - .5;
  if (orbit.grab) {
    orbit.tx = clamp(orbit.grab.ox - (e.clientX - orbit.grab.x) / innerWidth * 2.6, -.85, .85);
    orbit.ty = clamp(orbit.grab.oy + (e.clientY - orbit.grab.y) / innerHeight * 1.4, -.12, .5);
  }
  root.toggle('can-drag', Boolean(draggable()));
  if (motion) schedule();
});
for (const event of ['pointerup', 'pointercancel', 'blur']) addEventListener(event, () => { orbit.grab = null; root.remove('grabbing'); });

// ------------------------------------------------------------ controls
function setMotion(value) {
  motion = value;
  $('#replay').hidden = !value;
  if (!value) flight = null;
  $('#motion').textContent = motion ? 'Ⅱ  Motion' : '▷  Motion';
  $('#motion').setAttribute('aria-pressed', motion);
  schedule();
}
$('#motion').onclick = () => setMotion(!motion);
$('#replay').onclick = () => { model?.replay(); schedule(); };
const papers = [...certs.querySelectorAll('li button')];
function showPaper(i) {
  const b = papers[i], name = b.firstChild.textContent, img = certs.querySelector('img');
  papers.forEach(o => o.setAttribute('aria-current', o === b));
  img.src = `Assets/certificates/${b.dataset.file}.webp`;
  img.alt = `${name} certificate, awarded to Surya K by GUVI`;
  certs.querySelector('a').href = `Assets/Cert_${b.dataset.file}.png`;
}
papers.forEach((b, i) => { b.onclick = b.onfocus = b.onpointerenter = () => showPaper(i); });
document.querySelectorAll('[data-cert]').forEach(b => b.onclick = () => {
  certs.showModal();
  papers[b.dataset.cert].focus();
});

// ------------------------------------------------------------ story controls
for (const s of tale.stories) {
  const el = document.getElementById(s.story.id), press = (key, value) => el.querySelectorAll(`[data-${key}]`).forEach(b => b.setAttribute('aria-pressed', b.dataset[key] === String(value)));
  const tellWhat = (beat = s.beat) => { el.querySelector('output').textContent = s.story.say({...s, beat}); };
  const scene = n => flyTo(s.first + n);
  const on = (key, act) => el.querySelectorAll(`[data-${key}]`).forEach(b => b.onclick = () => { const beat = act(b.dataset[key]); light(); tellWhat(beat); schedule(); });
  function light() {
    press('cut', s.input.cut);
    press('policy', s.input.policy);
    press('smudged', Number(s.input.smudged));
    press('play', s.t >= rules.HALF ? 'after' : 'before');
  }
  s.light = light;
  on('cut', v => {
    tale.set(s, 'cut', v);
    if (s.beat % 2) return tale.replay(s); // the break itself, or how it ends
    scene(1);
    return 1;
  });
  on('policy', v => tale.set(s, 'policy', Number(v)));
  on('smudged', v => { tale.set(s, 'smudged', v === '1'); tale.replay(s); });
  on('play', v => v === 'before' ? tale.play(s, 0, rules.HALF - .01) : tale.play(s, rules.HALF));
  el.querySelectorAll('[data-range]').forEach(r => r.oninput = () => {
    if (s.story.id === 'speed') tale.finish(s);
    tale.set(s, r.dataset.range, Number(r.value));
    tellWhat(); schedule();
  });
  el.querySelector('.replay').onclick = () => { tale.replay(s); tellWhat(); schedule(); };
  light();
}
tale.onChange(s => s.light());
document.querySelectorAll('[data-notes]').forEach(b => b.onclick = () => {
  const from = b.dataset.notes === 'more' ? $('#more') : b.closest('section').querySelector('template');
  $('#notes-title').textContent = from.dataset.title;
  notes.querySelector('.notes').replaceChildren(from.content.cloneNode(true));
  notes.showModal();
  notes.scrollTop = 0;
});
document.fonts.load('600 40px Geist').then(() => { tale.redraw(); schedule(); });

// ------------------------------------------------------------ the handheld
const arrows = {ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right'};
function handheld(game) {
  const button = $('#play'), pad = $('.pad'), score = $('#score');
  const update = () => {
    button.innerHTML = game.playing ? '■ Stop' : '▶ Play Snake';
    pad.hidden = !game.playing;
    score.textContent = game.playing ? `Score ${game.score}` : game.best ? `Best ${game.best}` : '';
  };
  game.onChange(update);
  button.disabled = false;
  button.onclick = () => {
    if (!motion) setMotion(true);
    game.playing ? game.stop() : game.play();
    schedule();
  };
  pad.querySelectorAll('button').forEach(b => b.onpointerdown = e => { e.preventDefault(); game.turn(b.dataset.turn); });
  addEventListener('keydown', e => {
    if (!game.playing || dialog.open || notes.open) return;
    const turn = arrows[e.key] ?? arrows[e.key.toLowerCase()];
    if (turn) { e.preventDefault(); game.turn(turn); }
    if (e.key === 'Escape') game.stop();
  });
  update();
}

// ------------------------------------------------------------ start
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
setMotion(motion);
focusPortrait();
const direct = location.hash && location.hash !== '#intro';
if (direct) open(location.hash, true);
schedule();
const intro = opening({
  reel: $('.reel'), name: $('#intro h1'), photo,
  // Where the glasses sit in the portrait right now.
  landing: () => {
    const scale = photoScale * 1.027;
    return {x: eyeX - px * 11 + (1157 - lens.x) * scale, y: eyeY - py * 9 + (326 - lens.y) * scale, scale};
  },
  onLand: () => root.add('reveal'),
});
// The glasses set off at once. The studio is downloaded meanwhile, but only built after they land,
// because building it would freeze them.
const landed = direct || !motion || scrollY > 4 ? intro.finish() : intro.play();
const assets = new Promise((done, fail) => {
  const script = document.createElement('script');
  Object.assign(script, {src: 'Assets/studio-assets.js', onload: done, onerror: fail});
  document.head.append(script);
});
assets.catch(() => {});
(async () => {
  await landed;
  try {
    await assets;
    model = await studio(live, window.studioAssets, tale);
    window.studioAssets = null;
    live.animate([{opacity: 0}, {opacity: 1}], 500); // in case someone has already scrolled this far
    handheld(model.game);
    resize();
  } catch (error) {
    console.warn('3D unavailable', error);
    root.add('flat');
    flat();
  }
  schedule();
})();
window.portfolio = {scrollFor, stops: STOPS, jump: p => { progress = p; scrollTo(0, scrollFor(p)); schedule(); }, state: () => ({progress, stopNow, playing: model?.game.playing})};
