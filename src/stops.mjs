// Every place the camera rests. `section` is the id of the copy shown there.
//
// Fixed shots give a camera position and target in studio.mjs. Device shots name what to frame,
// and the camera works out the rest. Each stop of a story is one of its scenes, in order.
//   device   'laptop', 'phone', or 'pair' for both at once
//   wide     share of the view's height the whole screen fills
//   span     scroll distance to the next stop, in viewport heights
export const STOPS = [
  {section: 'intro', span: 2.35},
  {section: 'experience', span: 1.7},
  {section: 'stack', span: 2.1},

  {section: 'work', device: 'pair', yaw: .06, pitch: .17, span: 1},
  {section: 'work', device: 'pair', yaw: .02, pitch: .15, span: .9},
  {section: 'work', device: 'pair', yaw: .1, pitch: .18, span: .9},
  {section: 'work', device: 'pair', yaw: .02, pitch: .14, span: 1.2},

  {section: 'speed', device: 'laptop', wide: .66, yaw: -.05, pitch: .02, span: 1.1},
  {section: 'speed', device: 'laptop', wide: .68, yaw: .04, pitch: .015, span: 1.2},

  {section: 'rules', device: 'laptop', wide: .66, yaw: -.05, pitch: .03, span: 1.1},
  {section: 'rules', device: 'laptop', wide: .69, yaw: .04, pitch: .015, span: 2.2},

  {section: 'receipts', device: 'phone', yaw: .2, pitch: .05, span: 1.1},
  {section: 'receipts', device: 'phone', yaw: .06, pitch: .03, span: 1.9},

  {section: 'lab', span: 1.6},
  {section: 'education', span: 1.5},
  {section: 'contact', span: 0},
];
export const stopIndex = id => STOPS.findIndex(s => s.section === id);
export const lastIndex = id => STOPS.findLastIndex(s => s.section === id);

export const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n));
export const mix = (a, b, t) => a + (b - a) * t;
export function smooth(a, b, v) {
  const n = clamp((v - a) / (b - a));
  return n * n * (3 - 2 * n);
}
// Steeper than smoothstep in the middle and flatter at both ends.
export function glide(a, b, v) {
  const n = clamp((v - a) / (b - a));
  return n * n * n * (n * (n * 6 - 15) + 10);
}
