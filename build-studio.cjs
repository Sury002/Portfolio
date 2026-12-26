// Packs the 3D studio for the browser: npm run build:studio
// Assets are inlined because WebGL cannot read image files when the page is opened from disk.
const fs = require('fs'), path = require('path');
const at = (...p) => path.join(__dirname, ...p);
const detail = ['wall-near', 'wall-far', 'ao', 'grain', 'leather', 'smudge', 'speckle', 'pages'];
// Screens are 2560 px wide here; the 4K originals in Assets/projects open from "View screen".
const names = ['ag-projects', 'ag-overview', 'ag-biometric', 'ag-planning', 'ag-timesheet', 'ag-performance',
  'ag-invoices', 'ag-studio', 'payroll', 'payroll-approve',
  'payroll-payslips', 'payroll-cycle', 'payroll-bank', 'apk-timesheet', 'apk-entry', 'apk-bills'];
const inline = dir => n => [n, 'data:image/webp;base64,' + fs.readFileSync(at(dir, n + '.webp')).toString('base64')];
const images = Object.fromEntries([...['desk', 'desk-rough'].map(inline('Assets/projects')), ...names.map(inline('build/screens')), ...detail.map(inline('build'))]);
const model = trim(fs.readFileSync(at('build/studio.glb'))).toString('base64');
fs.writeFileSync(at('Assets/studio-assets.js'), 'window.studioAssets=' + JSON.stringify({model, images}) + ';');
require('esbuild').buildSync({entryPoints: [at('src/main.mjs')], bundle: true, minify: true, format: 'iife', target: 'es2022', outfile: at('Assets/studio.js'), logLevel: 'info'});
fs.copyFileSync(at('node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2'), at('Assets/vendor/geist.woff2'));

// Drops precision nobody can see, so the model compresses to about half the download.
function trim(glb) {
  const jsonLength = glb.readUInt32LE(12), json = JSON.parse(glb.subarray(20, 20 + jsonLength)), start = 28 + jsonLength;
  const steps = {POSITION: 8192, NORMAL: 512, TEXCOORD_0: 512, TEXCOORD_1: 8192};
  const done = new Set();
  for (const {primitives} of json.meshes) for (const {attributes} of primitives) for (const [name, index] of Object.entries(attributes)) {
    const a = json.accessors[index], step = steps[name];
    if (!step || a.componentType !== 5126 || done.has(index)) continue;
    done.add(index);
    const v = json.bufferViews[a.bufferView], n = {VEC2: 2, VEC3: 3}[a.type], stride = v.byteStride ?? n * 4;
    for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) {
      const o = start + (v.byteOffset ?? 0) + (a.byteOffset ?? 0) + i * stride + k * 4;
      glb.writeFloatLE(Math.round(glb.readFloatLE(o) * step) / step, o);
    }
  }
  return glb;
}
