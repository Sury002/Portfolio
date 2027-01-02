// Drawing helpers shared by the stories. Every picture is drawn for one moment in time.
import {clamp, mix, smooth} from '../stops.mjs';

export const C = {
  panel: '#0e1627', edge: '#2a3650', line: '#3a4a6e', ink: '#ffffff', text: '#c9d3e6', dim: '#8d9ab3',
  blue: '#6999ff', green: '#5fdca6', amber: '#ffc46b', red: '#ff7c86',
};
export const fade = (hex, a) => hex + Math.round(clamp(a) * 255).toString(16).padStart(2, '0');
export const seg = (t, a, b) => smooth(a, b, t);
export const number = n => Math.round(n).toLocaleString('en-US');

export function backdrop(c, w, h) {
  const g = c.createLinearGradient(0, 0, w * .3, h);
  g.addColorStop(0, '#0d1527'); g.addColorStop(1, '#060a13');
  c.globalAlpha = 1;
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
}
export function text(c, string, x, y, size, color = C.text, {weight = 480, align = 'left', mono = false, alpha = 1, track = -.02} = {}) {
  if (alpha <= 0) return 0;
  c.save();
  c.globalAlpha *= alpha;
  c.font = `${weight} ${size}px ${mono ? 'Consolas,Menlo,monospace' : 'Geist,Arial,sans-serif'}`;
  c.letterSpacing = (mono ? 0 : size * track) + 'px';
  c.textAlign = align; c.textBaseline = 'alphabetic'; c.fillStyle = color;
  c.fillText(string, x, y);
  const width = c.measureText(string).width;
  c.restore();
  return width;
}
export function box(c, x, y, w, h, r, {fill, stroke, width = 4, dash, alpha = 1} = {}) {
  if (alpha <= 0) return;
  c.save();
  c.globalAlpha *= alpha;
  c.beginPath(); c.roundRect(x, y, w, h, r);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; if (dash) c.setLineDash(dash); c.stroke(); }
  c.restore();
}
export function stroke(c, points, color, width, {dash, alpha = 1} = {}) {
  if (alpha <= 0) return;
  c.save();
  c.globalAlpha *= alpha;
  c.beginPath();
  points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
  c.strokeStyle = color; c.lineWidth = width; c.lineCap = c.lineJoin = 'round';
  if (dash) c.setLineDash(dash);
  c.stroke();
  c.restore();
}
export function pill(c, x, y, h, string, color, solid, {align = 'center', alpha = 1} = {}) {
  const size = h * .5;
  c.save();
  c.font = `600 ${size}px Geist,Arial,sans-serif`;
  const w = c.measureText(string).width + h * .9;
  c.restore();
  const left = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  box(c, left, y, w, h, h / 2, {fill: solid ? color : fade(color, .1), stroke: color, width: h * .045, alpha});
  text(c, string, left + w / 2, y + h * .675, size, solid ? '#07101f' : color, {weight: 600, align: 'center', alpha});
  return w;
}
// A tick or a cross, drawn in as k goes from 0 to 1.
export function tick(c, x, y, size, color, k = 1) {
  if (k <= 0) return;
  const a = [x - size * .42, y + size * .04], b = [x - size * .1, y + size * .34], d = [x + size * .46, y - size * .34];
  const first = clamp(k / .35), second = clamp((k - .35) / .65);
  stroke(c, [a, [mix(a[0], b[0], first), mix(a[1], b[1], first)], ...(second ? [[mix(b[0], d[0], second), mix(b[1], d[1], second)]] : [])], color, size * .2);
}
export function cross(c, x, y, size, color, alpha = 1) {
  const r = size * .36;
  stroke(c, [[x - r, y - r], [x + r, y + r]], color, size * .18, {alpha});
  stroke(c, [[x + r, y - r], [x - r, y + r]], color, size * .18, {alpha});
}
export function person(c, x, y, size, color) {
  c.fillStyle = color;
  c.beginPath(); c.arc(x, y - size * .2, size * .2, 0, 7); c.fill();
  c.beginPath(); c.roundRect(x - size * .34, y + size * .07, size * .68, size * .36, [size * .3, size * .3, size * .08, size * .08]); c.fill();
}
export function padlock(c, x, y, size, color) {
  c.save();
  c.strokeStyle = c.fillStyle = color; c.lineWidth = size * .13;
  c.beginPath(); c.arc(x, y - size * .14, size * .22, Math.PI, 0); c.lineTo(x + size * .22, y + size * .05); c.moveTo(x - size * .22, y - size * .14); c.lineTo(x - size * .22, y + size * .05); c.stroke();
  c.beginPath(); c.roundRect(x - size * .36, y, size * .72, size * .5, size * .1); c.fill();
  c.restore();
}
