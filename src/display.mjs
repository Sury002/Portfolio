// The laptop and phone displays: slides between pages,
// and dims everything except the feature being shown.
import * as T from 'three';
import {SCREENS} from './stops.mjs';

const vertexShader = `uniform vec2 size;varying vec2 vUv;varying vec3 eye;
void main(){vUv=uv;eye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz-position;eye.xy*=size;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;

const fragmentShader = `
uniform sampler2D pageA,pageB,code;
uniform vec4 viewA,viewB;   // scroll, visible fraction, unused, has the receipt
uniform vec4 focus;         // centre and half size, 0..1 from the top left
uniform vec4 sub;           // part of the display this mesh shows
uniform vec2 size;          // mesh size in world units
uniform float glass,change,codeMix,dim,radius,opacity,edge,scan,power,island;
varying vec2 vUv;varying vec3 eye;

// Four rotated samples of a sharper mip level, then a light sharpen against the blurrier one.
// A single sample is either blurred or shimmers on small text.
vec3 crisp(sampler2D tex,vec2 uv,vec2 dx,vec2 dy){
  vec3 c=.25*(texture2D(tex,uv+.125*dx+.375*dy,-1.2).rgb+texture2D(tex,uv-.125*dx-.375*dy,-1.2).rgb
    +texture2D(tex,uv+.375*dx-.125*dy,-1.2).rgb+texture2D(tex,uv-.375*dx+.125*dy,-1.2).rgb);
  return clamp(c+.4*(c-texture2D(tex,uv,.8).rgb),0.,1.);
}

// Receipt reading: a light passes over the bill and the fields fill in behind it.
// m is in the page's own pixels, so it stays put while the page slides.
vec3 receipt(vec3 c,vec2 m){
  float row=scan*4.;
  if(m.x>80.&&m.x<560.){
    if(m.y>846.&&m.y<906.&&(row<1.6||m.x>mix(80.,220.,smoothstep(1.6,2.1,row))))c=vec3(1.);
    if(m.y>1016.&&m.y<1076.&&(row<2.3||m.x>mix(80.,300.,smoothstep(2.3,2.8,row))))c=vec3(1.);
  }
  if(m.x>60.&&m.x<172.&&m.y>644.&&m.y<756.){
    float beam=644.+112.*fract(row*.72);
    float on=smoothstep(0.,.12,row)*(1.-smoothstep(2.9,3.3,row));
    c=mix(c,vec3(.03,.32,1.),on*(exp(-abs(m.y-beam)/4.)+.3*step(m.y,beam)*exp(-(beam-m.y)/36.)));
  }
  return c;
}

vec3 page(sampler2D tex,vec4 view,vec2 p){
  vec2 uv=vec2(p.x,1.-(view.x+p.y*view.y)),flip=vec2(1.,-view.y);
  vec2 q=sub.xy+vec2(vUv.x,1.-vUv.y)*sub.zw; // smooth across the seam between two pages
  vec3 c=crisp(tex,uv,dFdx(q)*flip,dFdy(q)*flip);
  if(view.w>.5)c=receipt(c,vec2(p.x,1.-uv.y)*vec2(824.,1780.));
  return c;
}
float box(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}

void main(){
  vec2 q=vec2(vUv.x,1.-vUv.y);
  vec2 p=sub.xy+q*sub.zw;
  float line=1.-change;
  vec3 c;
  if(change<=0.)c=page(pageA,viewA,p);
  else if(p.y>line)c=page(pageB,viewB,vec2(p.x,p.y-line));
  else{
    // The outgoing page sinks back and darkens under the incoming one.
    vec2 back=(p-vec2(.5,0.))/(1.-.08*change)+vec2(.5,change*.12);
    c=page(pageA,viewA,clamp(back,0.,1.))*(1.-.7*change)*(1.-.35*smoothstep(line-.1,line,p.y));
  }
  if(codeMix>0.)c=mix(c,texture2D(code,vec2(p.x,1.-p.y),-.6).rgb,codeMix);
  float d=box((p-focus.xy)*size/sub.zw,focus.zw*size/sub.zw,.05);
  c*=1.-dim*smoothstep(-.004,.03,d);
  c+=vec3(.05,.17,.9)*dim*exp(-abs(d)*26.)*.35;
  if(island>.5){
    vec2 m=(p-vec2(.5,.0245))*size/sub.zw;
    c*=smoothstep(-.004,.004,box(m,vec2(.29,.056),.056));
  }
  // Backlight falls off slightly towards the corners of a real panel.
  vec2 v=vUv-.5;c*=power*(1.-.22*dot(v,v));
  // The cover glass picks up a little of the window and the softbox.
  vec3 e=normalize(eye);
  vec2 g=v*vec2(1.,.62)+e.xy*.55;
  float sheen=smoothstep(.10,.0,abs(g.x*.8+g.y-.42)-.05)*.5+smoothstep(.05,.0,abs(g.x*.8+g.y-.16)-.012)*.3;
  c+=vec3(.55,.68,1.)*glass*(sheen*.026+.25*pow(1.-abs(e.z),4.));
  float r=box(v*size,size*.5,radius);
  float aa=fwidth(r)+.0001;
  c=mix(c,vec3(.30,.46,1.),edge*smoothstep(-.02,-.004,r)*.55);
  gl_FragColor=vec4(c,opacity*(1.-smoothstep(-aa,0.,r)));
  #include <colorspace_fragment>
}`;

export function display(width, height, {radius, textures, island = 0}) {
  const uniforms = {
    pageA: {value: null}, pageB: {value: null}, code: {value: null},
    viewA: {value: new T.Vector4(0, 1)}, viewB: {value: new T.Vector4(0, 1)},
    focus: {value: new T.Vector4(.5, .5, 1, 1)}, sub: {value: new T.Vector4(0, 0, 1, 1)}, size: {value: new T.Vector2(width, height)},
    change: {value: 0}, codeMix: {value: 0}, dim: {value: 0}, radius: {value: radius}, opacity: {value: 1}, edge: {value: 0},
    scan: {value: -1}, power: {value: 1}, glass: {value: 1}, island: {value: island},
  };
  const material = new T.ShaderMaterial({vertexShader, fragmentShader, uniforms, transparent: true});
  const mesh = new T.Mesh(new T.PlaneGeometry(1, 1), material);
  mesh.scale.set(width, height, 1);

  // The feature itself, lifted off the display towards the viewer.
  const cardUniforms = T.UniformsUtils.clone(uniforms);
  cardUniforms.radius.value = .045;
  cardUniforms.edge.value = 1;
  cardUniforms.island.value = 0;
  cardUniforms.glass.value = 0;
  const card = new T.Mesh(mesh.geometry, new T.ShaderMaterial({vertexShader, fragmentShader, uniforms: cardUniforms, transparent: true}));
  card.renderOrder = 6;
  const drop = new T.Mesh(mesh.geometry, new T.MeshBasicMaterial({map: softShadow(), transparent: true, depthWrite: false, toneMapped: false}));
  drop.renderOrder = 5;
  mesh.renderOrder = 3;

  // Pixels in a screenshot -> 0..1 on the display.
  const aspect = width / height;
  function place(stop) {
    const s = SCREENS[stop.screen], view = new T.Vector4(0, 1, 0, stop.screen === 'apk-bills' ? 1 : 0);
    const visible = Math.min(s.height, s.width / aspect);
    view.x = (stop.scroll ?? 0) / s.height;
    view.y = visible / s.height;
    const [x, y, w, h] = stop.focus ?? [0, 0, 0, 0];
    const rect = stop.focus && {
      x: x / s.width, y: (y - (stop.scroll ?? 0)) / visible, w: w / s.width, h: h / visible,
    };
    return {view, rect, texture: textures[stop.screen]};
  }

  return {
    mesh, card, drop, uniforms, width, height, place,
    // Display position (metres in the device's frame) of a 0..1 point.
    local: (x, y) => new T.Vector3((x - .5) * width, (.5 - y) * height, 0).add(mesh.position),
    show(a, b, t, {lift = 0, scan = -1, at} = {}) {
      const A = place(a), B = place(b);
      const same = a.screen === b.screen;
      uniforms.pageA.value = A.texture;
      uniforms.pageB.value = B.texture;
      if (same) {
        uniforms.viewA.value.copy(A.view).lerp(B.view, t);
        uniforms.change.value = 0;
      } else {
        uniforms.viewA.value.copy(A.view);
        uniforms.viewB.value.copy(B.view);
        uniforms.change.value = t;
      }
      uniforms.scan.value = scan;
      const F = at === b ? B : A, r = F.rect;
      const visible = r && lift > .002;
      uniforms.dim.value = visible ? lift * .92 : 0;
      card.visible = drop.visible = Boolean(visible);
      if (!visible) return;
      uniforms.focus.value.set(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, r.h / 2);
      const u = cardUniforms;
      u.pageA.value = F.texture;
      u.viewA.value.copy(same ? uniforms.viewA.value : F.view);
      u.sub.value.set(r.x, r.y, r.w, r.h);
      u.scan.value = scan;
      u.opacity.value = Math.min(1, lift * 3);
      const w = r.w * width, h = r.h * height, grow = 1 + .035 * lift;
      u.size.value.set(w, h);
      card.scale.set(w * grow, h * grow, 1);
      card.position.copy(this.local(r.x + r.w / 2, r.y + r.h / 2));
      card.position.z += .008 + Math.min(.3, .16 * Math.sqrt(w * h)) * lift;
      drop.position.copy(card.position);
      drop.position.z = mesh.position.z + .004;
      drop.position.y -= .05 * lift;
      drop.scale.set(w + .5, h + .5, 1);
      drop.material.opacity = lift * .9;
    },
  };
}

let shadowTexture;
export function softShadow() {
  if (shadowTexture) return shadowTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  x.filter = 'blur(11px)';
  x.fillStyle = '#000';
  x.fillRect(24, 24, 80, 80);
  return shadowTexture = new T.CanvasTexture(c);
}
