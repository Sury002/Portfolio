// The code editor on the laptop, drawn to a canvas as it is typed.
import * as T from 'three';

const LINES = [
  ['const projects = [', '#c7b2ff'],
  ["  'Accounts Guru', 'Payroll', 'AG APK'", '#9be3c1'],
  ['];', '#d7e3f3'], [''],
  ['export default function Work() {', '#99cfff'],
  ['  return projects.map(name => (', '#cfacff'],
  ['    <Project key={name} title={name} />', '#9be3c1'],
  ['  ));', '#c7b2ff'], ['}', '#e0e4ff'],
];
const SOURCE = LINES.map(l => l[0]).join('\n') + '\n';
export const TOTAL = SOURCE.length;

const KEY = {'\n': 'return', '(': '9', ')': '0', '{': '[', '}': ']', '<': ',', '>': '.', '"': "'", ':': ';', '+': '='};
export const keyFor = i => {
  const c = SOURCE[i];
  return c && (KEY[c] ?? c.toUpperCase());
};

export function editor() {
  const canvas = document.createElement('canvas');
  canvas.width = 1408;
  canvas.height = 880;
  const c = canvas.getContext('2d');
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  let previous = -1;
  const label = (str, x, y, size, color, font = 'Consolas,Menlo,monospace') => {
    c.fillStyle = color;
    c.font = size + 'px ' + font;
    c.fillText(str, x, y);
  };
  const rect = (x, y, w, h, color) => { c.fillStyle = color; c.fillRect(x, y, w, h); };

  function draw(n) {
    if (n === previous) return;
    previous = n;
    rect(0, 0, 1408, 880, '#0a0f1b');
    rect(0, 0, 1408, 62, '#141d31');
    rect(0, 62, 272, 818, '#0e1525');
    ['#ff746a', '#ffbc59', '#55d898'].forEach((color, i) => {
      c.fillStyle = color; c.beginPath(); c.arc(34 + 30 * i, 31, 8, 0, 7); c.fill();
    });
    label('surya / portfolio', 590, 39, 23, '#93a3c2');
    ['EXPLORER', '⌄  src', '   ◇  App.jsx', '   #  styles.css', '   ◇  Work.jsx', '⌄  public', '   ▧  images', '   {} package.json'].forEach((line, i) => {
      if (i === 4) rect(0, 84 + 48 * i, 272, 44, '#1d3052');
      label(line, 18, 114 + 48 * i, 21, i === 4 ? '#93caff' : i ? '#95a5c2' : '#5f6f8f');
    });
    rect(272, 62, 1136, 54, '#0e1525');
    rect(272, 62, 236, 54, '#0a0f1b');
    rect(272, 62, 236, 3, '#5b9bff');
    label('◇  Work.jsx    ×', 296, 97, 22, '#a9d3ff');
    let remaining = n;
    LINES.forEach(([str, color], i) => {
      const y = 180 + 52 * i, active = remaining >= 0 && remaining <= str.length;
      if (active) rect(272, y - 36, 1136, 52, '#121a2c');
      label(String(i + 1), 306, y, 23, active ? '#9fb2d6' : '#3d4a66');
      if (remaining < 0) return;
      const visible = str.slice(0, remaining);
      label(visible, 364, y, 34, color || '#fff');
      if (active) rect(367 + c.measureText(visible).width, y - 29, 3, 38, '#8adfff');
      remaining -= str.length + 1;
    });
    rect(272, 690, 1136, 1, '#22304f');
    label('TERMINAL', 304, 730, 19, '#7f91b3');
    const done = n >= TOTAL;
    label('› npm run dev', 304, 772, 24, '#e6edff');
    if (done) label('✓ Ready · 3 projects loaded', 304, 810, 24, '#6fe6b4');
    rect(0, 848, 1408, 32, '#2450b8');
    label('⑂ main', 20, 871, 19, '#fff');
    label('UTF-8    JavaScript JSX', 1130, 871, 19, '#fff');
    texture.needsUpdate = true;
  }
  return {texture, draw};
}
