// The laptop and phone displays. Each shows one picture, or slides from one to the next.
// Pictures change while they are watched, so they are sent the fast way: as drawn, with no colour
// conversion and no flip (see `live`). Converting in the browser costs several frames each time.
import * as T from 'three';

const vertexShader = `uniform vec2 size;varying vec2 vUv;varying vec3 eye;
void main(){vUv=uv;eye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz-position;eye.xy*=size;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;

const fragmentShader = `
uniform sampler2D pageA,pageB,code;
uniform vec2 size;          // mesh size in world units
uniform float change,codeMix,radius,power,island;
varying vec2 vUv;varying vec3 eye;

// Four rotated samples of a sharper mip level, then a light sharpen against the blurrier one.
// A single sample is either blurred or shimmers on small text.
vec3 crisp(sampler2D tex,vec2 uv,vec2 dx,vec2 dy){
  vec3 c=.25*(texture2D(tex,uv+.125*dx+.375*dy,-1.2).rgb+texture2D(tex,uv-.125*dx-.375*dy,-1.2).rgb
    +texture2D(tex,uv+.375*dx-.125*dy,-1.2).rgb+texture2D(tex,uv-.375*dx+.125*dy,-1.2).rgb);
  return clamp(c+.4*(c-texture2D(tex,uv,.8).rgb),0.,1.);
}
vec3 linear(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
vec3 page(sampler2D tex,vec2 p){vec2 f=vec2(1.,-1.);return linear(crisp(tex,p,dFdx(vUv)*f,dFdy(vUv)*f));} // vUv is smooth across the seam
float box(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}

void main(){
  vec2 p=vec2(vUv.x,1.-vUv.y);
  float line=1.-change;
  vec3 c;
  if(change<=0.)c=page(pageA,p);
  else if(p.y>line)c=page(pageB,vec2(p.x,p.y-line));
  else{
    // The outgoing page sinks back and darkens under the incoming one.
    vec2 back=(p-vec2(.5,0.))/(1.-.08*change)+vec2(.5,change*.12);
    c=page(pageA,clamp(back,0.,1.))*(1.-.7*change)*(1.-.35*smoothstep(line-.1,line,p.y));
  }
  if(codeMix>0.)c=mix(c,linear(texture2D(code,p,-.6).rgb),codeMix);
  if(island>.5){
    vec2 m=(p-vec2(.5,.0245))*size;
    c*=smoothstep(-.004,.004,box(m,vec2(.29,.056),.056));
  }
  // Backlight falls off slightly towards the corners of a real panel.
  vec2 v=vUv-.5;c*=power*(1.-.22*dot(v,v));
  // The cover glass picks up a little of the window and the softbox.
  vec3 e=normalize(eye);
  vec2 g=v*vec2(1.,.62)+e.xy*.55;
  float sheen=smoothstep(.10,.0,abs(g.x*.8+g.y-.42)-.05)*.5+smoothstep(.05,.0,abs(g.x*.8+g.y-.16)-.012)*.3;
  c+=vec3(.55,.68,1.)*(sheen*.026+.25*pow(1.-abs(e.z),4.));
  float r=box(v*size,size*.5,radius);
  float aa=fwidth(r)+.0001;
  gl_FragColor=vec4(c,1.-smoothstep(-aa,0.,r));
  #include <colorspace_fragment>
}`;

// A texture for a canvas that keeps changing.
export function live(canvas, anisotropy = 8) {
  const t = new T.CanvasTexture(canvas);
  t.colorSpace = T.NoColorSpace;
  t.flipY = false;
  t.anisotropy = anisotropy;
  return t;
}

export function display(width, height, {radius, island = 0}) {
  const uniforms = {
    pageA: {value: null}, pageB: {value: null}, code: {value: null}, size: {value: new T.Vector2(width, height)},
    change: {value: 0}, codeMix: {value: 0}, radius: {value: radius}, power: {value: 1}, island: {value: island},
  };
  const mesh = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({vertexShader, fragmentShader, uniforms, transparent: true}));
  mesh.scale.set(width, height, 1);
  mesh.renderOrder = 3;
  return {
    mesh, uniforms, width, height,
    // Display position (metres in the device's frame) of a 0..1 point.
    local: (x, y) => new T.Vector3((x - .5) * width, (.5 - y) * height, 0).add(mesh.position),
    show(a, b, change) {
      uniforms.pageA.value = a;
      uniforms.pageB.value = b;
      uniforms.change.value = a === b ? 0 : change;
    },
  };
}
