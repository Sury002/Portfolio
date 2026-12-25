// The snake leaves the handheld, crosses the page and stretches out into the My path line,
// eating each milestone on the way. Everything follows the scroll, so it also crawls back in.
import {clamp, mix, smooth} from './stops.mjs';

const SAMPLES = 150;

export function crawl(canvas, line, stops) {
  const c = canvas.getContext('2d');
  const length = line.getTotalLength();
  const local = Array.from({length: SAMPLES + 1}, (_, i) => line.getPointAtLength(length * i / SAMPLES));
  // Where each milestone sits along the line.
  const at = stops.map(([x, y]) => {
    let best = 0;
    local.forEach((p, i) => { if (Math.hypot(p.x - x, p.y - y) < Math.hypot(local[best].x - x, local[best].y - y)) best = i; });
    return best / SAMPLES;
  });
  const JOIN = Math.round(SAMPLES * .1); // the first tenth of the line is faded out anyway
  let shown = false;

  const cubic = (a, b, d, e, n, out) => {
    for (let i = 1; i <= n; i++) {
      const t = i / n, u = 1 - t;
      out.push([u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * d[0] + t * t * t * e[0],
        u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * d[1] + t * t * t * e[1]]);
    }
  };

  // Tail to head inside the game, out over the page, then along the line.
  function route(cells, w, h) {
    const m = line.getScreenCTM();
    const path = local.slice(JOIN).map(p => [p.x * m.a + p.y * m.c + m.e, p.x * m.b + p.y * m.d + m.f]);
    const pts = [cells.at(-1)];
    for (let i = cells.length - 1; i > 0; i--) {
      // Round the corners of the grid.
      const a = cells[i], b = cells[i - 1];
      pts.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], b);
    }
    const head = cells[0], neck = cells[1], inGame = pts.length;
    const size = Math.hypot(head[0] - neck[0], head[1] - neck[1]);
    const dir = [(head[0] - neck[0]) / size, (head[1] - neck[1]) / size];
    const S = path[0], T = [path[1][0] - S[0], path[1][1] - S[1]], n = Math.hypot(...T);
    const reach = Math.min(w, h);
    const M = [Math.max(18, S[0] - reach * .16), S[1] - reach * .3]; // swings down here before turning up into the line
    cubic(head, [head[0] + dir[0] * reach * .3, head[1] + dir[1] * reach * .3], [M[0] + reach * .02, M[1] - reach * .5], M, 46, pts);
    cubic(M, [M[0] - reach * .01, M[1] + reach * .27], [S[0] - T[0] / n * reach * .2, S[1] - T[1] / n * reach * .2], S, 26, pts);
    const join = pts.length - 1;
    pts.push(...path.slice(1));
    const s = [0];
    for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return {pts, s, size, body: s[inGame - 1], join: s[join], end: s.at(-1)};
  }
  function point(r, d) {
    let lo = 0, hi = r.s.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; r.s[mid] <= d ? lo = mid : hi = mid; }
    const f = clamp((d - r.s[lo]) / (r.s[hi] - r.s[lo] || 1));
    return [mix(r.pts[lo][0], r.pts[hi][0], f), mix(r.pts[lo][1], r.pts[hi][1], f), lo];
  }

  return {
    // How far along the line the head is when it has travelled u (0..1). Null while it is off the line.
    at,
    clear() {
      if (!shown) return;
      shown = false;
      canvas.hidden = true;
    },
    draw(u, cells, alpha) {
      const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio, 1.5);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      }
      shown = true;
      canvas.hidden = false;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, w, h);
      const r = route(cells, w, h);
      const go = u * u * (1.6 - .6 * u); // gathers speed as it leaves
      const head = mix(r.body, r.end, go);
      const tail = Math.min(r.join, r.join * 1.03 * go ** 1.3); // slower than the head: it grows as it goes
      const along = (head - r.join) / (r.end - r.join) * (1 - JOIN / SAMPLES) + JOIN / SAMPLES;
      const thin = smooth(.5, .97, u), blue = smooth(.36, .82, u);
      const grown = mix(r.size, Math.max(r.size, Math.min(w, h) * .024), smooth(0, .3, u));
      const width = mix(grown * .88, 2.6, thin);

      // Milestones wait as food.
      at.forEach((f, i) => {
        const p = point(r, r.join + (f - JOIN / SAMPLES) / (1 - JOIN / SAMPLES) * (r.end - r.join));
        const show = smooth(.2 + i * .05, .34 + i * .05, u) * (1 - smooth(f - .03, f, along));
        if (show <= .01) return;
        c.globalAlpha = alpha * show * .25; c.fillStyle = '#ff5d73';
        c.beginPath(); c.arc(p[0], p[1], 15 * show, 0, 7); c.fill();
        c.globalAlpha = alpha * show;
        c.beginPath(); c.arc(p[0], p[1], 6.5 * show, 0, 7); c.fill();
      });

      const A = point(r, head), B = point(r, tail);
      c.beginPath();
      c.moveTo(A[0], A[1]);
      for (let i = A[2]; i > B[2]; i--) c.lineTo(r.pts[i][0], r.pts[i][1]);
      c.lineTo(B[0], B[1]);
      const tone = (h1, s1, l1, h2, s2, l2) => `hsl(${mix(h1, h2, blue)} ${mix(s1, s2, blue)}% ${mix(l1, l2, blue)}%)`;
      const paint = c.createLinearGradient(B[0], B[1], A[0] + .01, A[1]);
      paint.addColorStop(0, tone(165, 75, 38, 222, 100, 58));
      paint.addColorStop(1, tone(150, 80, 60, 219, 100, 80));
      c.strokeStyle = paint;
      c.lineJoin = 'round';
      c.lineCap = 'round';
      c.setLineDash([]);
      c.globalAlpha = alpha * .1; c.lineWidth = width + 20; c.stroke();
      c.globalAlpha = alpha * .14; c.lineWidth = width + 9; c.stroke();
      // Segments on the grid close up into one smooth line.
      const gap = r.size * .13 * (1 - smooth(.3, .55, u));
      c.globalAlpha = alpha;
      c.lineWidth = width;
      if (gap > .25) {
        const pitch = mix(r.size, grown, .5 * smooth(0, .3, u));
        c.lineCap = 'butt';
        c.setLineDash([pitch - gap, gap]);
        c.lineDashOffset = pitch / 2 - gap / 2;
      }
      c.stroke();
      c.setLineDash([]);

      // Head and eyes.
      const back = point(r, Math.max(0, head - Math.max(6, width * .6)));
      const a = Math.atan2(A[1] - back[1], A[0] - back[0]);
      const size = mix(width * .56, 4, thin);
      c.save();
      c.translate(A[0], A[1]); c.rotate(a);
      c.fillStyle = tone(150, 85, 66, 218, 100, 88);
      c.beginPath(); c.roundRect(-size * .95, -size, size * 2.1, size * 2, size * mix(.55, 1, smooth(0, .25, u))); c.fill();
      const eyes = smooth(.02, .1, u) * (1 - smooth(.72, .9, u));
      if (eyes > 0) {
        c.globalAlpha = alpha * eyes;
        for (const s of [-1, 1]) {
          c.fillStyle = '#fff'; c.beginPath(); c.arc(size * .35, s * size * .48, size * .3, 0, 7); c.fill();
          c.fillStyle = '#0a1326'; c.beginPath(); c.arc(size * .45, s * size * .48, size * .15, 0, 7); c.fill();
        }
      }
      c.restore();
      c.globalAlpha = 1;
      return head > r.join ? along : 0;
    },
  };
}
