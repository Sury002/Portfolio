// A small snake game for the handheld. It plays itself until the visitor takes over.
import * as T from 'three';

const W = 25, H = 15, CELL = 32;
const DIRS = {up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0]};

export function snake() {
  const canvas = document.createElement('canvas');
  canvas.width = W * CELL;
  canvas.height = H * CELL + 0;
  const c = canvas.getContext('2d');
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  let body, dir, queue, food, dead, wait = 0, score = 0, playing = false, out = false, listener = () => {};
  let best = 0;
  try { best = Number(localStorage.getItem('surya-snake')) || 0; } catch {}

  function reset() {
    body = [[8, 7], [7, 7], [6, 7], [5, 7]];
    dir = DIRS.right; queue = []; dead = 0; score = 0;
    drop();
  }
  const hits = (x, y) => x < 0 || y < 0 || x >= W || y >= H || body.some(([a, b], i) => i < body.length - 1 && a === x && b === y);
  function drop() {
    do food = [Math.floor(Math.random() * W), 1 + Math.floor(Math.random() * (H - 1))];
    while (body.some(([a, b]) => a === food[0] && b === food[1]));
  }
  function autopilot() {
    const [x, y] = body[0];
    const options = Object.values(DIRS).filter(d => (d[0] !== -dir[0] || d[1] !== -dir[1]) && !hits(x + d[0], y + d[1]));
    options.sort((a, b) => dist(a) - dist(b));
    if (options[0]) dir = options[0];
    function dist(d) { return Math.abs(x + d[0] - food[0]) + Math.abs(y + d[1] - food[1]); }
  }
  function step() {
    if (dead) { if (++dead > 12) { if (playing) { playing = false; listener(); } reset(); } return; }
    if (playing) { const next = queue.shift(); if (next && (next[0] !== -dir[0] || next[1] !== -dir[1])) dir = next; }
    else autopilot();
    const head = [body[0][0] + dir[0], body[0][1] + dir[1]];
    if (hits(...head)) { dead = 1; return; }
    body.unshift(head);
    if (head[0] === food[0] && head[1] === food[1]) {
      score++;
      if (playing && score > best) { best = score; try { localStorage.setItem('surya-snake', best); } catch {} }
      drop(); listener();
    } else body.pop();
  }
  function draw() {
    c.fillStyle = '#060a14'; c.fillRect(0, 0, canvas.width, canvas.height);
    c.fillStyle = '#0c1424';
    for (let y = 0; y < H; y++) for (let x = y % 2; x < W; x += 2) c.fillRect(x * CELL, y * CELL, CELL, CELL);
    c.shadowBlur = 18; c.shadowColor = '#ff5d73'; c.fillStyle = '#ff5d73';
    c.beginPath(); c.arc((food[0] + .5) * CELL, (food[1] + .5) * CELL, CELL * .34, 0, 7); c.fill();
    c.shadowColor = '#3cf0a0';
    if (!out) body.forEach(([x, y], i) => {
      c.shadowBlur = i ? 0 : 20;
      c.fillStyle = dead ? '#64748b' : `hsl(${150 + i * 2.4} 80% ${Math.max(34, 62 - i * 1.4)}%)`;
      c.beginPath(); c.roundRect(x * CELL + 2, y * CELL + 2, CELL - 4, CELL - 4, i ? 9 : 12); c.fill();
    });
    c.shadowBlur = 0;
    c.fillStyle = '#e8f0ff'; c.font = '600 24px Consolas,monospace';
    c.textAlign = 'left'; c.fillText(String(score).padStart(3, '0'), 18, 32);
    c.textAlign = 'right'; c.fillStyle = '#7f93bb'; c.fillText('BEST ' + String(best).padStart(3, '0'), canvas.width - 18, 32);
    if (out || dead || !playing) {
      c.textAlign = 'center'; c.fillStyle = dead ? '#ff8b9b' : '#8fb4ff'; c.font = '600 26px Consolas,monospace';
      c.fillText(out ? 'SNAKE GOT OUT' : dead ? 'GAME OVER' : 'PRESS PLAY', canvas.width / 2, canvas.height - 24);
    }
    texture.needsUpdate = true;
  }
  reset(); draw();
  return {
    texture,
    get playing() { return playing; },
    get score() { return score; },
    get best() { return best; },
    onChange(fn) { listener = fn; },
    play() { reset(); playing = true; wait = -.35; draw(); listener(); },
    stop() { if (playing && !out) { playing = false; reset(); listener(); } },
    // While it is out on the page the board is empty and waits.
    get cells() { return body.map(([x, y]) => [(x + .5) / W, (y + .5) / H]); },
    release(value) {
      if (value === out) return;
      out = value; dead = 0; queue = [];
      if (playing) { playing = false; listener(); }
      draw();
    },
    turn(name) { if (playing && queue.length < 3) queue.push(DIRS[name]); },
    tick(dt) {
      if (out) return;
      wait += dt;
      const pace = playing ? Math.max(.075, .14 - score * .003) : .13;
      if (wait < pace) return;
      wait = 0; step(); draw();
    },
  };
}
