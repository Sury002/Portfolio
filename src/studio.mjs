// The desk: models from desk-set.py, light, displays, and the camera path.
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import KEYS from '../build/keys.json';
import {STOPS, stopIndex, clamp, mix, smooth, glide} from './stops.mjs';
import {display, live} from './display.mjs';
import {signal} from './signal.mjs';
import {view as payment} from './stories/paid.mjs';
import {PANEL, panelIn} from './stories/read.mjs';
import {editor, keyFor, TOTAL} from './editor.mjs';
import {snake} from './snake.mjs';

const FLOOR = -1.165;
const LAB = stopIndex('lab'), PHONE = stopIndex('receipts'), WORK = stopIndex('work'), SPEED = stopIndex('speed'), EDU = stopIndex('education');

const DATA = new Set(['desk-rough', 'ao', 'grain', 'leather', 'smudge']);
const TILED = new Set(['grain', 'leather', 'smudge', 'speckle', 'pages']);

// `tale` plays the stories and owns the pictures shown on both displays; see stories/index.mjs.
export async function studio(canvas, assets, tale) {
  const renderer = new T.WebGLRenderer({canvas, antialias: true, powerPreference: 'high-performance'});
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const scene = new T.Scene();
  scene.background = new T.Color(0x04060b);
  const camera = new T.PerspectiveCamera(33, 1, .1, 60);

  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const textures = {};
  const [gltf] = await Promise.all([
    new GLTFLoader().parseAsync(bytes(assets.model), ''),
    ...Object.entries(assets.images).map(async ([name, src]) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      const t = textures[name] = new T.Texture(image);
      t.colorSpace = DATA.has(name) ? T.NoColorSpace : T.SRGBColorSpace;
      if (name === 'ao') t.flipY = false;
      if (TILED.has(name)) t.wrapS = t.wrapT = T.RepeatWrapping;
      if (name.startsWith('wall')) t.wrapS = t.wrapT = T.MirroredRepeatWrapping;
      t.anisotropy = maxAniso;
      t.needsUpdate = true;
    }),
  ]);

  // ------------------------------------------------------------ light
  // A dark studio with a window to the right, a warm lamp to the left and an overhead softbox.
  // It only exists to be reflected in the metal and glass.
  const room = new T.Scene();
  room.background = new T.Color(0x0e1424);
  function panel(x, y, z, w, h, color, power, soft = true) {
    const material = new T.MeshBasicMaterial({color: new T.Color(color).multiplyScalar(power), side: T.DoubleSide});
    if (soft) { material.alphaMap = falloff(); material.transparent = true; }
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), material);
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  }
  // Two strip softboxes overhead with a dark gap, so metal shows a gradient instead of one flat tone.
  panel(-1.6, 6, .4, 2.6, 9, 0xf4f6ff, 9);
  panel(3.2, 6, .8, 1.5, 8, 0xdfe8ff, 6);
  panel(-6, 2.4, 1.5, 2.2, 4.6, 0xffbf80, 8);
  for (const z of [-2.6, -.6, 1.4]) panel(6.5, 2.4, z, 1.5, 5, 0x6f98f2, 3.6, false);
  panel(-2.5, 3, 8, 6, 5, 0xcbd6f0, 1.5);
  // The room itself, so its shelves, lamp and city lights turn up in the reflections.
  const view = new T.Mesh(new T.PlaneGeometry(26, 26 * 941 / 1672), new T.MeshBasicMaterial({map: textures['wall-near'], color: new T.Color(2.6, 2.6, 2.6)}));
  view.position.set(0, 3.2, -9);
  const table = new T.Mesh(new T.PlaneGeometry(24, 18), new T.MeshBasicMaterial({color: 0x120c08}));
  table.rotation.x = -Math.PI / 2;
  table.position.y = -1.2;
  room.add(view, table);
  const pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(room, .012).texture;
  pmrem.dispose();

  const key = new T.DirectionalLight(0xffeedd, 2.1);
  key.position.set(-4.5, 7.5, 4.5);
  key.target.position.set(0, -.6, .4);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, {left: -7, right: 7, top: 5, bottom: -5, near: 1, far: 20});
  key.shadow.radius = 5;
  key.shadow.bias = -.0004;
  key.shadow.normalBias = .018;
  scene.add(key, key.target);
  function lamp(color, power, x, y, z, reach = 14) {
    const l = new T.PointLight(color, power, reach);
    l.position.set(x, y, z);
    scene.add(l);
    return l;
  }
  lamp(0xff9b4a, 30, -4.9, 1.45, -1.2);
  lamp(0x7ea4ff, 26, 6.4, 2.8, -2.2);
  const glow = lamp(0x9db9ff, 5, 0, .7, .6, 5);

  // ------------------------------------------------------------ room and desk
  const far = {uniforms: {
    sharp: {value: textures['wall-near']}, soft: {value: textures['wall-far']}, blur: {value: 0}, level: {value: 1},
  }};
  const WALL = 28, TALL = WALL * 941 / 1672;
  const wall = new T.Mesh(new T.PlaneGeometry(WALL * 2, TALL * 2), new T.ShaderMaterial({
    uniforms: far.uniforms,
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv*2.-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D sharp,soft;uniform float blur,level;varying vec2 vUv;
      void main(){
      // The photograph has a lamp at its left edge; ours stands there instead.
      float edge=mix(.1,1.,smoothstep(.02,.2,vUv.x));
      gl_FragColor=vec4(mix(texture2D(sharp,vUv).rgb,texture2D(soft,vUv).rgb,blur)*level*edge,1.);
      #include <colorspace_fragment>
      }`,
  }));
  // The photograph's own desk edge (74.5% down) sits just below ours.
  wall.position.set(0, FLOOR - 1.05 + TALL * (.745 - .5), -9);
  scene.add(wall);

  const deskMaterial = new T.MeshStandardMaterial({
    map: textures.desk, roughnessMap: textures['desk-rough'], roughness: 1, metalness: 0, envMapIntensity: .42,
  });
  const desk = new T.Mesh(new T.PlaneGeometry(20, 11.25), deskMaterial);
  desk.rotation.x = -Math.PI / 2;
  desk.position.set(0, FLOOR, 2.025);
  const lip = new T.Mesh(new T.BoxGeometry(20, .16, .04), new T.MeshStandardMaterial({color: 0x2a1a10, roughness: .5}));
  lip.position.set(0, FLOOR - .081, -3.6);
  // The baked texture stops at z = 7.65; tall phone screens can see past that.
  const near = new T.Mesh(new T.PlaneGeometry(40, 14), new T.MeshStandardMaterial({color: 0x24170e, roughness: .6}));
  near.rotation.x = -Math.PI / 2;
  near.position.set(0, FLOOR - .02, 12);
  scene.add(desk, lip, near);

  // ------------------------------------------------------------ models
  // [map, tiles per unit, strength]
  const SKIN = {
    alloy: {normal: ['grain', 1.6, .09], rough: .42, color: 0xb4b7bd}, alloyDark: {normal: ['grain', 1.6, .1], rough: .42},
    titanium: {normal: ['grain', 1.2, .08], rough: .34}, satin: {normal: ['grain', 2, .14], rough: .44, color: 0x3a3e48},
    shell: {normal: ['grain', 1.5, .2], rough: .56, color: 0x23262e}, stick: {normal: ['grain', 2.6, .4], rough: .85},
    rubber: {normal: ['leather', 1.5, .5], rough: .68, color: 0x1b1d23}, cover: {normal: ['leather', 1.1, .7], rough: .72},
    key: {normal: null, rough: .52}, glaze: {normal: ['leather', .35, .05], rough: .2, color: 0x222a3c},
    glass: {rough: .16, env: .7}, backglass: {rough: .5, color: 0x46506a}, coffee: {env: 1.6, plain: true}, lens: {plain: true},
    cork: {map: ['speckle', 1.4]}, soil: {map: ['speckle', 2.4]}, paper: {map: ['pages', 1.9]},
    leaf: {color: 0xffffff, rough: .42, env: 1.3, normal: ['grain', .8, .25]}, leafEdge: {color: 0xffffff, rough: .5},
  };
  const white = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  white.colorSpace = T.SRGBColorSpace;
  white.needsUpdate = true;
  const tiled = {};
  const tile = (name, n) => tiled[name + n] ??= Object.assign(textures[name].clone(), {repeat: new T.Vector2(n, n)});
  function finish(m) {
    const k = SKIN[m.name] ?? {};
    m.envMapIntensity = k.env ?? 1;
    if (k.color !== undefined) m.color.set(k.color);
    if (m.name === 'cork') m.color.multiplyScalar(1.5);
    // Every material uses the same set of maps, even where one does nothing, so they share a
    // single shader. Compiling one each is what makes a scene like this slow to open.
    const worn = m.name !== 'key' && !k.plain; // fingerprints change how sharp a reflection is
    m.roughness = Math.min(1, (k.rough ?? m.roughness) * (worn ? 1.1 : 1));
    m.aoMap = textures.ao;
    m.aoMap.channel = 1;
    m.aoMapIntensity = m.name === 'bulb' ? 0 : .85;
    m.roughnessMap = worn ? tile('smudge', .42) : white;
    m.metalnessMap = null;
    m.normalMap = tile(k.normal?.[0] ?? 'grain', k.normal?.[1] ?? 1);
    m.normalScale.setScalar(k.normal?.[2] ?? 0);
    m.map = k.map ? tile(k.map[0], k.map[1]) : white;
    if (m.name === 'well') { m.emissive = new T.Color(0x16305f); m.emissiveIntensity = .5; }
    if (m.name === 'accent') { m.emissive = new T.Color(0x2c5cff); m.emissiveIntensity = .3; }
    if (m.name === 'bulb') { m.emissive = new T.Color(0xffb066); m.emissiveIntensity = 5; }
    // Lamps have no shadows of their own, so let the baked shading hold their light back in corners too.
    m.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
      #ifdef USE_AOMAP
        reflectedLight.directDiffuse *= mix(.55, 1., ambientOcclusion);
        reflectedLight.directSpecular *= mix(.4, 1., ambientOcclusion);
      #endif`);
    };
  }
  const set = gltf.scene;
  set.position.y = FLOOR;
  scene.add(set);
  const get = name => set.getObjectByName(name);
  const seen = new Set();
  set.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    const m = o.material;
    if (seen.has(m)) return;
    seen.add(m);
    finish(m);
  });
  const lid = get('lid'), phone = get('phone'), handheld = get('console');
  const deck = get('deck'), plant = get('plant'), headphones = get('headphones');

  const code = editor();
  // One texture per picture. It is sent again only after the picture changes, and only if it is on show.
  const sheets = new Map();
  function sheet(surface) {
    if (!sheets.has(surface)) {
      sheets.set(surface, {t: live(surface.canvas, maxAniso), version: surface.version});
    }
    const s = sheets.get(surface);
    if (s.version !== surface.version) { s.version = surface.version; s.t.needsUpdate = true; }
    return s.t;
  }
  const [paid, , , read] = tale.stories;
  const screen = display(4.42, 4.42 / 1.6, {radius: .06});
  screen.mesh.position.set(0, 1.545, .0375);
  screen.uniforms.code.value = code.texture;
  lid.add(screen.mesh);
  const PANEL_W = 1.85, handset = display(PANEL_W, PANEL_W * 1780 / 824, {radius: .25, island: 1});
  handset.mesh.position.set(0, 0, .1135);
  phone.add(handset.mesh);

  // A card that floats beside the phone while it reads the receipt.
  const PANEL_SIZE = 2.05;
  const note = new T.Mesh(new T.PlaneGeometry(PANEL_SIZE, PANEL_SIZE * PANEL.height / PANEL.width), new T.ShaderMaterial({
    transparent: true, uniforms: {map: {value: sheet(read.surfaces.panel)}, opacity: {value: 1}},
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    // The picture is already in screen colours, so it goes straight through, dimmed like the displays.
    fragmentShader: 'uniform sampler2D map;uniform float opacity;varying vec2 vUv;void main(){vec4 c=texture2D(map,vec2(vUv.x,1.-vUv.y),-.7);gl_FragColor=vec4(c.rgb*.94,c.a*opacity);}',
  }));
  const noteShade = new T.Mesh(new T.PlaneGeometry(PANEL_SIZE * 1.3, PANEL_SIZE * 1.3), new T.MeshBasicMaterial({map: softShadow(), transparent: true, depthWrite: false, toneMapped: false}));
  noteShade.position.set(.03, -.1, -.05);
  note.renderOrder = 6; noteShade.renderOrder = 5;
  note.add(noteShade);
  phone.add(note);
  function float(show) {
    const up = show && panelIn(read);
    note.visible = up > .01;
    if (!note.visible) return;
    note.position.set(mix(.5, 1.98, up), mix(-.1, .05, up), mix(.15, .42, up));
    note.rotation.y = mix(.5, -.1, up);
    note.scale.setScalar(mix(.75, 1, up));
    note.material.uniforms.opacity.value = up * show;
    noteShade.material.opacity = up * show * .8;
  }

  const game = snake();
  const gamePanel = new T.Mesh(new T.PlaneGeometry(2.86, 2.86 * 15 / 25), new T.MeshBasicMaterial({map: game.texture, toneMapped: false}));
  gamePanel.position.z = .1775;
  handheld.add(gamePanel);
  const letters = decal(256, 256, c => {
    c.font = '600 34px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle';
    [['A', 206, 128, '#6fe6b4'], ['X', 128, 50, '#7fb0ff'], ['Y', 50, 128, '#ffd479'], ['B', 128, 206, '#ff8b9b']]
      .forEach(([t, x, y, color]) => { c.fillStyle = color; c.fillText(t, x, y); });
  }, .656, .656);
  letters.position.set(1.97, .5, .2295);
  handheld.add(letters);

  // Keycap legends, and a glow for each key as it is typed.
  const legendW = 4.02, legendH = 1.62;
  const legends = decal(2048, 826, c => {
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#dfe9ff';
    for (const k of KEYS) {
      const x = (k.x / legendW + .5) * 2048, y = ((k.z - .98) / legendH + .5) * 826;
      const small = k.k.length > 1 && k.k !== '⏻';
      c.font = `${small ? (k.k[0] === 'F' && k.k !== 'fn' ? 24 : 26) : 44}px Arial`;
      c.fillText(k.k, x, y + 2);
    }
  }, legendW, legendH);
  legends.rotation.x = -Math.PI / 2;
  legends.position.set(0, .2138, .98);
  legends.material.opacity = .82;
  deck.parent.add(legends);
  const keyGlow = Array.from({length: 5}, () => {
    const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({
      map: falloff(), color: 0x4f8cff, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false}));
    m.rotation.x = -Math.PI / 2;
    m.position.y = .216;
    deck.parent.add(m);
    return m;
  });
  const keycaps = get('keys');
  const caps = keycaps.geometry, pos = caps.attributes.position, tags = caps.attributes.uv;
  const keyVertices = KEYS.map(() => []);
  for (let i = 0; i < pos.count; i++) keyVertices[Math.round(tags.getX(i)) - 1]?.push(i);
  const rest = pos.array.slice();
  const pressed = new Map();
  let strike = 0;
  function press(label) {
    const i = KEYS.findIndex(k => k.k === label);
    if (i < 0) return;
    pressed.set(i, 1);
    const g = keyGlow[strike++ % keyGlow.length], k = KEYS[i];
    g.position.x = k.x; g.position.z = k.z;
    g.scale.set(k.w + .3, k.h + .3, 1);
    g.material.opacity = .95;
  }
  function keyboard(dt) {
    let moved = false;
    for (const g of keyGlow) g.material.opacity *= Math.exp(-dt * 5);
    for (const [i, v] of pressed) {
      const next = v - dt * 7;
      const depth = Math.max(0, Math.sin(clamp(next) * Math.PI)) * .024;
      for (const j of keyVertices[i]) pos.setY(j, rest[j * 3 + 1] - depth);
      next <= 0 ? pressed.delete(i) : pressed.set(i, next);
      moved = true;
    }
    if (moved) pos.needsUpdate = true;
  }

  const lampGlow = new T.Sprite(new T.SpriteMaterial({map: round(), color: 0xff9a45, transparent: true, opacity: .34, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false}));
  lampGlow.position.set(-4.9, FLOOR + 2.62, -2.1);
  lampGlow.scale.set(4.6, 2.6, 1);
  scene.add(lampGlow);

  // Steam over the coffee and dust in the lamp light.
  const steam = new T.Mesh(new T.PlaneGeometry(.9, 1.7), new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: {time: {value: 0}},
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 vUv;uniform float time;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
      void main(){vec2 p=vUv;p.x+=(n(vec2(p.y*2.4-time*.35,time*.12))-.5)*.5*p.y;
      float s=n(vec2(p.x*5.,p.y*2.2-time*.42))*n(vec2(p.x*9.+4.,p.y*3.4-time*.6));
      float m=smoothstep(.5,.08,abs(p.x-.5)/(.45+.55*p.y))*smoothstep(0.,.12,p.y)*smoothstep(1.,.3,p.y);
      gl_FragColor=vec4(.78,.84,1.,s*m*.5);}`,
  }));
  steam.position.set(-4.66, FLOOR + 1.75, -.48);
  scene.add(steam);
  const dust = new T.Points(new T.BufferGeometry(), new T.PointsMaterial({
    map: falloff(), color: 0xaac4ff, size: .035, transparent: true, opacity: .5, depthWrite: false, blending: T.AdditiveBlending}));
  const motes = Float32Array.from({length: 270}, (_, i) => [Math.random() * 16 - 8, Math.random() * 4.4 - .9, Math.random() * 7 - 3][i % 3]);
  dust.geometry.setAttribute('position', new T.BufferAttribute(motes, 3));
  dust.frustumCulled = false;
  scene.add(dust);

  const stand = {position: phone.position.clone(), quaternion: phone.quaternion.clone(), scale: phone.scale.clone()};
  // Where the phone ends up in mid-air. The camera frames this, not the phone while it is turning.
  const wires = signal(falloff());
  set.add(wires.group);
  // And where it waits beside the laptop while it stands in for the bank.
  const beside = new T.Object3D();
  beside.position.set(-3.86, 1.72, 1.05);
  beside.rotation.y = .16;
  beside.scale.setScalar(.56);
  const held = new T.Object3D();
  held.position.set(-3.13, 1.62, 1.35);
  held.rotation.y = .12;
  held.scale.copy(phone.scale);
  set.add(held);
  let drawnTo = 0, typedAt = null, shadowKey = '';

  // ------------------------------------------------------------ camera
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const q = new T.Quaternion(), spin = new T.Quaternion(), UP = V(0, 1, 0), RIGHT = V(1, 0, 0);
  let heldAmount = 0, bankAmount = 0;
  function posePhone(p) {
    // Floats up beside the laptop for the first story, if there is room for both.
    bankAmount = paid.solo ? 0 : glide(WORK - .7, WORK - .12, p) * (1 - glide(SPEED - .85, SPEED - .2, p));
    // Leaves the stand while the camera crosses the desk, turning once to show its back.
    const rise = glide(PHONE - .8, PHONE - .2, p) * (1 - glide(LAB - .9, LAB - .25, p));
    heldAmount = rise;
    const turn = (1 - glide(PHONE - .62, PHONE - .06, p)) * -Math.PI * 2;
    const to = bankAmount ? beside : held, k = bankAmount || rise;
    phone.position.lerpVectors(stand.position, to.position, k);
    phone.quaternion.slerpQuaternions(stand.quaternion, to.quaternion, k);
    phone.scale.lerpVectors(stand.scale, to.scale, k);
    phone.quaternion.premultiply(spin.setFromAxisAngle(UP, turn));
    phone.updateMatrixWorld(true);
  }

  function shot(i, aspect, orbit) {
    const s = STOPS[i], narrow = aspect <= 1, half = Math.tan(camera.fov * Math.PI / 360);
    const fit = Math.max(1, 1.12 / aspect);
    if (s.device) {
      const pair = s.device === 'pair' && !paid.solo; // narrow windows show both ends on the laptop instead
      const phoneStop = s.device === 'phone', d = phoneStop ? handset : screen, host = phoneStop ? held : lid;
      const scale = host.getWorldScale(V()).x, noteToo = phoneStop && !read.solo;
      // The size of what has to fit, and its centre.
      const w = pair ? 7 : noteToo ? 4.05 * scale : d.width * scale, h = pair ? 3.1 : d.height * scale;
      const short = aspect > .52; // a small phone: the words reach further down
      const room = narrow ? [.98, phoneStop && short ? .44 : .5] : pair ? [.6, .66] : phoneStop ? [.54, .84] : [.555, s.wide ?? .66];
      const distance = Math.max(w / (2 * half * aspect * room[0]), h / (2 * half * room[1])) + .12;
      const target = pair ? V(-1, FLOOR + 1.45, -.2) : host.localToWorld(d.local(.5, .5).add(V(noteToo ? 1 : 0, 0, 0)));
      pair ? q.identity() : host.getWorldQuaternion(q);
      const k = narrow ? .6 : 1;
      const dir = V(0, 0, 1).applyAxisAngle(RIGHT, -s.pitch * k - orbit.y).applyAxisAngle(UP, s.yaw * k + orbit.x).applyQuaternion(q);
      return {position: dir.multiplyScalar(distance).add(target), target, shift: narrow ? [0, phoneStop ? short ? -.48 : -.4 : short ? -.47 : -.42] : [pair ? .41 : phoneStop ? .42 : .4, phoneStop ? -.02 : 0]};
    }
    const arrival = fit ** .77;
    switch (s.section) {
      case 'intro': return {position: V(-1.65, 1.62, 9.6 * arrival), target: V(0, .07, 0), shift: [0, 0]};
      case 'experience': return narrow
        ? {position: V(-2.4, 2, 14), target: V(-.75, .1, 0), shift: [0, -.4]}
        : {position: V(-3.3, 1.55, 8.3 * fit), target: V(-1.35, .2, 0), shift: [.4, 0]};
      case 'stack': return narrow
        ? {position: V(1.9, 3.6, 13.4), target: V(0, .1, 0), shift: [0, -.4]}
        : {position: V(2.5, 2.9, 8.3 * fit), target: V(.05, .12, -.1), shift: [.44, 0]};
      case 'lab': {
        const target = V(4.96, -.5, .82);
        const dir = V(Math.sin(-.36 + orbit.x) * Math.cos(.24 + orbit.y), Math.sin(.24 + orbit.y), Math.cos(-.36 + orbit.x) * Math.cos(.24 + orbit.y));
        const distance = Math.max(2.55 / (2 * half * aspect * (narrow ? .9 : .5)), 3.1);
        return {position: dir.multiplyScalar(distance).add(target), target, shift: narrow ? [0, -.36] : [.45, 0]};
      }
      default: return {position: V(-1.6, 2.1, 12.5 * arrival), target: V(.2, .7, -1), shift: [0, 0]};
    }
  }

  const position = V(), target = V();
  function frame(p, aspect, orbit, wander) {
    const i = Math.min(Math.floor(p), STOPS.length - 2), f = p - i;
    const A = shot(i, aspect, orbit), B = shot(i + 1, aspect, orbit);
    // Settle on every stop. The aim leads the move a little, the way an operator would.
    const [a, b] = i === 0 ? [.72, 1] : [.1, .92];
    const u = glide(a, b, f), v = glide(a, mix(a, b, .9), f);
    position.lerpVectors(A.position, B.position, u);
    target.lerpVectors(A.target, B.target, v);
    // Pull back in an arc on the longer moves so the camera flies between things, not through them.
    const from = STOPS[i], to = STOPS[i + 1];
    const reach = A.target.distanceTo(B.target);
    const arc = Math.sin(Math.PI * u);
    if (from.device !== to.device && i > 1) { position.y += arc * .32 * reach * .5; position.z += arc * reach * .62; }
    else if (from.device && from.section !== to.section) position.z += arc * 1.5;
    else if (from.device) position.z += arc * .55;
    const close = heldClose(p);
    position.x += wander.x * mix(.62, .2, close) + Math.sin(wander.t * .43) * .05 * (1 - close);
    position.y += wander.y * mix(.35, .12, close);
    camera.position.copy(position);
    camera.lookAt(target);
    // Bank into the longer moves.
    if (i > 1) camera.rotateZ(Math.sin(Math.PI * u) * clamp((B.target.x - A.target.x) * .012, -.045, .045));
    if (camera.aspect !== aspect) camera.aspect = aspect;
    camera.updateProjectionMatrix();
    const sx = mix(A.shift[0], B.shift[0], u), sy = mix(A.shift[1], B.shift[1], u);
    camera.projectionMatrix.elements[8] = -sx;
    camera.projectionMatrix.elements[9] = -sy;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
  const heldClose = p => smooth(WORK - .6, WORK, p) * (1 - smooth(LAB - .6, LAB - .1, p));

  // ------------------------------------------------------------ displays
  function displays(p) {
    const i = Math.min(Math.floor(p), STOPS.length - 2), f = p - i;
    const change = glide(.2, .8, f);
    // Before its stories the laptop shows code, and after them it keeps the last one.
    const story = n => sheet(tale.stories[clamp(tale.stories.findLastIndex(s => s.first <= n), 0, 2)].surfaces.main);
    screen.show(story(i), story(i + 1), change);
    // The phone tells the time, then is the bank, then holds the receipt. It changes to that one out of sight.
    if (p > SPEED + .5 || (paid.solo && p > SPEED - .5)) handset.show(sheet(read.surfaces.main), null, 0);
    else if (paid.solo) handset.show(sheet(tale.clock), null, 0);
    else handset.show(sheet(tale.clock), sheet(paid.surfaces.bank), glide(WORK - .55, WORK - .2, p));
    sheet(read.surfaces.panel);
    float(read.solo ? 0 : smooth(PHONE - .3, PHONE - .1, p) * (1 - smooth(LAB - .92, LAB - .7, p)));
    wires.draw(payment(paid), camera, paid.solo ? 0 : smooth(WORK - .22, WORK - .05, p) * (1 - smooth(SPEED - .9, SPEED - .7, p)));
    screen.uniforms.codeMix.value = 1 - smooth(WORK - .62, WORK - .3, p);
    // The other device's display sleeps down so it does not compete.
    const day = smooth(WORK - .62, WORK - .3, p); // the app is light, so it is turned down a little to suit the room
    handset.uniforms.power.value = mix(mix(.5, .12, smooth(WORK - .7, WORK - .2, p)), mix(1, .84, day), Math.max(heldAmount, bankAmount))
      * (1 - smooth(SPEED - .5, SPEED - .2, p) * (1 - smooth(PHONE - .9, PHONE - .6, p))); // off while the laptop is being read
    screen.uniforms.power.value = mix(1, .8, day) * (1 - heldAmount) * (1 - smooth(LAB - .5, LAB - .05, p));
  }

  function type(p, t, motion) {
    if (p < 1.3) typedAt = null;
    else typedAt ??= t;
    const timed = typedAt === null ? 0 : clamp((t - typedAt) / 6);
    const n = motion ? Math.floor(mix(18, TOTAL, Math.max(timed, smooth(2, 2.32, p)))) : TOTAL;
    if (p > WORK) return;
    if (motion && n > drawnTo && n - drawnTo < 6) for (let i = drawnTo; i < n; i++) press(keyFor(i));
    drawnTo = n;
    code.draw(n);
  }

  // Compile and upload everything before the first scroll, so nothing hitches on arrival.
  const full = () => Math.min(devicePixelRatio, 1.75); // changes with the browser's zoom
  let ratio = full(), resting = false, calmSince = 0;
  // One upload per frame, so the page can be scrolled meanwhile.
  for (const s of tale.stories) tale.paint(s);
  const drawn = [tale.clock, ...tale.stories.flatMap(s => Object.values(s.surfaces))].map(sheet);
  for (const t of [...Object.values(textures), ...Object.values(tiled), ...drawn, ...wires.ready()]) {
    renderer.initTexture(t);
    await new Promise(r => setTimeout(r));
  }
  renderer.setSize(320, 180, false);
  displays(WORK);
  camera.position.set(0, 3, 16); camera.lookAt(0, 0, 0);
  await renderer.compileAsync(scene, camera); // in the background, so the opening keeps moving
  renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, camera);

  const slow = {sum: 0, count: 0};
  const spot = V();
  // Something small and still for the snake: where its cells are on the page.
  const cells = () => game.cells.map(([x, y]) => {
    spot.set((x - .5) * 2.86, (.5 - y) * 2.86 * 15 / 25, 0);
    gamePanel.localToWorld(spot).project(camera);
    return [(spot.x + 1) / 2 * canvas.clientWidth, (1 - spot.y) / 2 * canvas.clientHeight];
  });
  return {
    game, cells,
    replay() { typedAt = null; drawnTo = 0; },
    resize(w, h) {
      renderer.setPixelRatio(resting ? full() : Math.min(full(), ratio));
      renderer.setSize(w, h, false);
    },
    // Full sharpness whenever the camera rests, whatever was needed to keep the move smooth.
    settle(moving, now, w, h) {
      if (moving) calmSince = now;
      const rest = now - calmSince > 260;
      if (rest === resting) return;
      resting = rest;
      if (ratio < full()) this.resize(w, h);
    },
    get resting() { return resting; },
    // Lower the resolution of moving shots if the machine cannot keep up.
    measure(dt, w, h) {
      if (resting || dt > 120 || ratio <= .9) return;
      slow.sum += dt; slow.count++;
      if (slow.count < 50) return;
      if (slow.sum / slow.count > 25) { ratio = Math.max(.9, ratio * .8); this.resize(w, h); }
      slow.sum = slow.count = 0;
    },
    paint(p, t, dt, x, y, aspect, motion, orbit) {
      type(p, t, motion);
      if (motion) keyboard(dt);
      const open = glide(.12, 1.7, p);
      lid.rotation.x = mix(.62, -.24, open);
      posePhone(p);
      set.updateMatrixWorld(true);
      frame(p, aspect, orbit, {x, y, t});
      displays(p);
      // On a phone the copy sits where these would be.
      plant.visible = headphones.visible = aspect > 1 || p < WORK;
      const lab = smooth(LAB - .5, LAB, p) * (1 - smooth(EDU - .6, EDU - .2, p));
      if (motion && lab > .3) game.tick(dt);
      const close = heldClose(p);
      far.uniforms.blur.value = mix(.12, 1, Math.max(close, lab, smooth(EDU - .7, EDU, p)));
      far.uniforms.level.value = mix(1, .62, close);
      glow.intensity = mix(5, 1.6, Math.max(heldAmount, lab));
      glow.color.set(p > WORK - .4 ? 0xe4ebff : 0x7fa4ff);
      steam.visible = dust.visible = motion;
      steam.material.uniforms.time.value = t;
      steam.rotation.y = Math.atan2(camera.position.x - steam.position.x, camera.position.z - steam.position.z);
      dust.position.set(Math.sin(t * .11) * .3, Math.sin(t * .17) * .16, Math.cos(t * .09) * .3);
      const shadows = lid.rotation.x.toFixed(2) + phone.position.y.toFixed(2) + phone.rotation.y.toFixed(1);
      if (shadows !== shadowKey) { shadowKey = shadows; renderer.shadowMap.needsUpdate = true; }
      renderer.render(scene, camera);
      return {still: close > .99};
    },
  };

  // ------------------------------------------------------------ helpers
  function decal(w, h, paint, width, height) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    paint(c.getContext('2d'));
    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = maxAniso;
    return new T.Mesh(new T.PlaneGeometry(width, height), new T.MeshBasicMaterial({map, transparent: true, depthWrite: false}));
  }
}

let shadowTexture;
function softShadow() {
  if (shadowTexture) return shadowTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  x.filter = 'blur(11px)';
  x.fillStyle = '#000';
  x.fillRect(24, 24, 80, 80);
  return shadowTexture = new T.CanvasTexture(c);
}
let falloffTexture;
function falloff() {
  if (falloffTexture) return falloffTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, 128, 128);
  x.filter = 'blur(14px)'; x.fillStyle = '#fff';
  x.beginPath(); x.roundRect(32, 32, 64, 64, 14); x.fill();
  return falloffTexture = new T.CanvasTexture(c);
}
// A glow that reaches nothing before the edge of its square.
function round() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (let i = 0; i <= 8; i++) { const v = Math.round(255 * (1 - i / 8) ** 2.2); g.addColorStop(i / 8, `rgb(${v},${v},${v})`); }
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(c);
}
function bytes(base64) {
  const s = atob(base64), a = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  return a.buffer;
}
