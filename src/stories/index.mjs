// Plays the stories. Scroll picks the scene and time plays it; see stops.mjs for the scenes.
import {STOPS} from '../stops.mjs';
import {C, backdrop, text} from './kit.mjs';
import {paid} from './paid.mjs';
import {waiting} from './waiting.mjs';
import {rules} from './rules.mjs';
import {read, PANEL} from './read.mjs';

const DONE = 99;
const LEAD = .12; // a scene starts this much before the camera has fully settled

// `stamp` names the picture. While the name stays the same there is nothing to redraw.
function surface(width, height, paint, stamp) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const c = canvas.getContext('2d');
  let last;
  // `version` goes up with every change, so the 3D scene knows when to upload it again.
  return {canvas, width, height, version: 0, draw(force) {
    const name = stamp?.();
    if (!force && stamp && name === last) return;
    last = name;
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1;
    paint(c);
    this.version++;
  }};
}

export function tell() {
  const stories = [paid, waiting, rules, read].map(story => {
    const first = STOPS.findIndex(s => s.section === story.id), last = STOPS.findLastIndex(s => s.section === story.id);
    const s = {story, first, last, beat: 0, t: 0, until: DONE, input: {...story.input}, shown: {...story.input}, touched: false, solo: false, dirty: true, drawnAt: -1e9};
    s.surfaces = {main: surface(story.width, story.height, c => story.draw(c, s), story.stamp && (() => story.stamp(s)))};
    if (story.bank) s.surfaces.bank = surface(824, 1780, c => story.bank(c, s), () => story.bankStamp(s));
    if (story.panel) s.surfaces.panel = surface(PANEL.width, PANEL.height, c => story.panel(c, s), () => story.panelStamp(s));
    return s;
  });
  // What the phone on the desk shows before its first part: the time.
  const clock = surface(824, 1780, c => {
    backdrop(c, 824, 1780);
    const g = c.createRadialGradient(412, 1900, 60, 412, 1900, 1300);
    g.addColorStop(0, '#3b6dffcc'); g.addColorStop(.5, '#1c3a8a66'); g.addColorStop(1, '#3b6dff00');
    c.fillStyle = g; c.fillRect(0, 0, 824, 1780);
    const now = new Date();
    text(c, now.toLocaleDateString('en-GB', {weekday: 'long', day: 'numeric', month: 'long'}), 412, 420, 52, C.text, {align: 'center', weight: 560});
    text(c, now.toLocaleTimeString('en-GB', {hour: '2-digit', minute: '2-digit'}), 412, 660, 260, C.ink, {align: 'center', weight: 600, track: -.05});
  });
  let minute = -1, listener = () => {};

  const at = stop => stories.find(s => stop >= s.first && stop <= s.last);
  const length = s => Math.min(s.until, s.story.seconds[s.beat]);

  return {
    stories, clock, at,
    onChange(fn) { listener = fn; },
    // Moves every story to where the page is. Returns true while something is still playing.
    update(p, now, dt, motion, solo) {
      let playing = false;
      if (new Date().getMinutes() !== minute) { minute = new Date().getMinutes(); clock.draw(); }
      for (const s of stories) {
        const inside = p > s.first - .9 && p < s.last + .9;
        const beat = p < s.first ? 0 : Math.min(s.last - s.first, Math.max(0, Math.floor(p - s.first + LEAD)));
        const started = p >= s.first - LEAD;
        if (s.solo !== solo) { s.solo = solo; s.dirty = true; }
        if (!started && (s.beat || s.t)) { s.beat = 0; s.t = 0; s.until = DONE; s.dirty = true; }
        else if (beat !== s.beat) { s.t = beat > s.beat && p < s.last + .5 ? 0 : DONE; s.beat = beat; s.until = DONE; s.dirty = true; listener(s); }
        if (!motion && s.t < DONE && started) { s.t = Math.min(DONE, s.until - .01); s.dirty ||= s.stillAt !== s.t + '/' + s.beat; s.stillAt = s.t + '/' + s.beat; }
        else if (started && s.t < length(s)) { s.t = Math.min(s.t + dt, s.until); s.dirty = true; playing ||= inside; }
        s.story.auto?.(s);
        const mark = s.story.mark?.(s);
        if (mark !== s.mark) { s.mark = mark; listener(s); }
        for (const k in s.input) {
          if (typeof s.input[k] !== 'number' || s.shown[k] === s.input[k]) continue;
          const gap = s.input[k] - s.shown[k];
          s.shown[k] = !motion || Math.abs(gap) < .002 * Math.max(1, Math.abs(s.input[k])) ? s.input[k] : s.shown[k] + gap * (1 - Math.exp(-dt / .17));
          s.dirty = true;
          playing ||= inside;
        }
        // Thirty pictures a second is plenty, and nothing is drawn once a scene has settled.
        if (s.dirty && (now - s.drawnAt > 30 || !motion)) this.paint(s, now);
        else if (s.dirty) playing = true;
      }
      return playing;
    },
    paint(s, now = 0, force) {
      s.dirty = false; s.drawnAt = now;
      for (const k in s.surfaces) if (!(s.solo && k !== 'main')) s.surfaces[k].draw(force);
    },
    replay(s) { s.t = 0; s.until = DONE; s.dirty = true; s.stillAt = ''; },
    // Plays part of a scene only, for the before and after buttons.
    play(s, from, until = DONE) { s.t = from; s.until = until; s.dirty = true; s.stillAt = ''; },
    set(s, key, value) { s.input[key] = value; s.touched = true; s.dirty = true; listener(s); },
    finish(s) { s.t = s.until = DONE; s.dirty = true; },
    // The last moment of a story, for the chapter list.
    still(s) {
      const c = document.createElement('canvas');
      c.width = 640; c.height = 400;
      const x = c.getContext('2d'), k = 640 / s.story.width;
      x.imageSmoothingQuality = 'high';
      const full = surface(s.story.width, s.story.height, d => s.story.draw(d, {...s, solo: false, beat: s.last - s.first, t: DONE, input: s.story.input, shown: s.story.input}));
      full.draw();
      x.drawImage(full.canvas, 0, s.story.height > s.story.width ? -210 * k : 0, 640, s.story.height * k);
      return c;
    },
    redraw() { for (const s of stories) this.paint(s, 0, true); minute = -1; },
  };
}
export {paid, waiting, rules, read};
