// The messages that cross the desk between the laptop and the phone in "Paid once".
// What travels, breaks and falls is decided in stories/paid.mjs; this only gives it a body.
import * as T from 'three';
import {packet, KINDS} from './stories/paid.mjs';
import {clamp, mix} from './stops.mjs';

const W = .5, H = W * .68;

export function signal(falloff) {
  const group = new T.Group();
  const V = (x, y, z) => new T.Vector3(x, y, z);
  // From us (the laptop's edge) to the bank (the phone's edge). Out on the upper lane, back on the lower one.
  const lanes = [
    new T.QuadraticBezierCurve3(V(-2.28, 2.5, -.55), V(-2.72, 2.95, .35), V(-3.3, 2.42, .95)),
    new T.QuadraticBezierCurve3(V(-2.28, 1.5, -.55), V(-2.7, 1.5, .5), V(-3.3, 1.42, .95)),
  ];
  const dots = new T.InstancedMesh(new T.SphereGeometry(.014, 8, 6), new T.MeshBasicMaterial({color: 0x7f9ad8, transparent: true, toneMapped: false}), 30);
  lanes.forEach((lane, k) => { for (let i = 0; i < 15; i++) dots.setMatrixAt(k * 15 + i, new T.Matrix4().setPosition(lane.getPointAt((i + .5) / 15))); });
  group.add(dots);

  const faces = {};
  function face(kind, broken) {
    return faces[kind + broken] ??= (() => {
      const canvas = document.createElement('canvas');
      canvas.width = 320; canvas.height = 220;
      const c = canvas.getContext('2d');
      c.translate(160, 110);
      packet(c, kind, 300, broken ? 1 : 0);
      const map = new T.CanvasTexture(canvas);
      map.colorSpace = T.SRGBColorSpace;
      map.anisotropy = 8;
      return map;
    })();
  }
  const additive = {transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false};
  const cards = Array.from({length: 2}, () => {
    const card = new T.Mesh(new T.PlaneGeometry(W * 320 / 300, W * 220 / 300), new T.MeshBasicMaterial({map: face('request'), transparent: true, side: T.DoubleSide, toneMapped: false}));
    const halo = new T.Mesh(new T.PlaneGeometry(W * 2.6, H * 3), new T.MeshBasicMaterial({map: falloff, ...additive}));
    const pool = new T.Mesh(new T.PlaneGeometry(2, 1.3), new T.MeshBasicMaterial({map: falloff, ...additive})); // its light on the desk
    pool.rotation.x = -Math.PI / 2;
    card.renderOrder = 8; halo.renderOrder = 7;
    group.add(card, halo, pool);
    return {card, halo, pool};
  });
  // The gate that refuses a second send.
  const plate = document.createElement('canvas');
  plate.width = 128; plate.height = 256;
  const g = plate.getContext('2d');
  g.fillStyle = '#ffc46b30'; g.fillRect(0, 0, 128, 256);
  g.strokeStyle = '#ffc46b70'; g.lineWidth = 15;
  for (let y = -128; y < 384; y += 52) { g.beginPath(); g.moveTo(0, y + 128); g.lineTo(128, y); g.stroke(); }
  g.strokeStyle = '#ffdc9f'; g.lineWidth = 9; g.strokeRect(4, 4, 120, 248);
  const plateMap = new T.CanvasTexture(plate);
  plateMap.colorSpace = T.SRGBColorSpace;
  const gate = new T.Mesh(new T.BoxGeometry(.05, .95, .5), new T.MeshBasicMaterial({map: plateMap, transparent: true, toneMapped: false}));
  gate.rotation.y = .95;
  const gateGlow = new T.Mesh(new T.PlaneGeometry(1.1, 1.7), new T.MeshBasicMaterial({map: falloff, color: 0xffa63d, ...additive}));
  gate.renderOrder = 6;
  group.add(gate, gateGlow);

  const flat = new T.Quaternion().setFromEuler(new T.Euler(-Math.PI / 2, 0, .35)), at = V(0, 0, 0);
  // `show` fades the whole thing in and out with the camera move.
  function draw(view, camera, show) {
    group.visible = show > .01;
    if (!group.visible) return;
    dots.material.opacity = .75 * show;
    cards.forEach(({card, halo, pool}, i) => {
      const p = view.packets[i];
      card.visible = halo.visible = pool.visible = Boolean(p && p.alpha > .01);
      if (!card.visible) return;
      const broken = p.broken > .5, color = broken ? '#ff7c86' : KINDS[p.kind], fall = p.fall * p.fall;
      lanes[p.lane].getPointAt(clamp(p.u), at);
      card.position.set(mix(at.x, -2.6, p.fall), mix(at.y, .02, fall), mix(at.z, 1.62, p.fall));
      card.quaternion.copy(camera.quaternion).slerp(flat, clamp(p.fall * 1.25));
      if (p.broken > 0 && p.broken < 1) card.position.x += Math.sin(p.broken * 30) * .03;
      const map = face(p.kind, broken);
      if (card.material.map !== map) card.material.map = map;
      card.material.opacity = p.alpha * show * mix(1, .9, p.fall);
      halo.position.copy(card.position); halo.quaternion.copy(camera.quaternion);
      halo.material.color.set(color); halo.material.opacity = .5 * p.alpha * show * (1 - fall);
      pool.position.set(card.position.x, .012, card.position.z + .25);
      pool.material.color.set(color); pool.material.opacity = .3 * p.alpha * show * mix(1, .6, fall);
    });
    gate.visible = gateGlow.visible = view.plate > .01;
    lanes[0].getPointAt(.52, at);
    gate.position.set(at.x - .03 * view.hit, at.y - .47 * (1 - view.plate) - .05, at.z);
    gate.scale.y = Math.max(.01, view.plate);
    gate.material.opacity = (.8 + .2 * view.hit) * view.plate * show;
    gateGlow.position.copy(gate.position); gateGlow.quaternion.copy(camera.quaternion);
    gateGlow.material.opacity = (.16 + .7 * view.hit) * view.plate * show;
  }
  return {group, draw, ready: () => { for (const k in KINDS) face(k); return [...Object.values(faces), face('request', true), face('reply', true)]; }};
}
