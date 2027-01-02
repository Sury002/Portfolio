// Copies the website into dist/, the only folder Netlify publishes: node publish.cjs
// Nothing is public unless it is listed here, and the build stops if an internal name turns up.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const at = (...p) => path.join(__dirname, ...p);
const papers = ['Database', 'Frontend', 'FullStack', 'JS_Advanced', 'JS_Basics', 'Node', 'React', 'TypeScript'];
const files = ['index.html', 'depth.css', 'Assets/studio.js', 'Assets/studio-assets.js', 'Assets/vendor/geist.woff2',
  'Assets/Surya-hero.png', 'Assets/Surya-cutout.webp', 'Assets/SuryaK_Resume_Updated.pdf', 'Assets/Snake Game.png', 'Assets/projects/wall.webp',
  ...papers.flatMap(p => [`Assets/certificates/${p}.webp`, `Assets/Cert_${p}.png`])];

// Internal product names, kept as hashes so that this list does not give them away.
// To add one: node publish.cjs hash "the name"
const BANNED = new Set(['9c6b3362a064b891', 'ea9479918794600e', '879cc20b7042e71b', 'a128958eb91d29cf', '0ebf8b8a5d4a3340', 'a202296544bd5370', '17f165d5a5ba695f']);
const hash = s => crypto.createHash('sha256').update(s).digest('hex').slice(0, 16);
if (process.argv[2] === 'hash') { console.log(hash(process.argv[3].toLowerCase())); process.exit(); }
const problems = [];
for (const f of files.filter(f => /\.(html|css|js)$/.test(f) && !f.endsWith('studio-assets.js'))) {
  const words = fs.readFileSync(at(f), 'utf8').toLowerCase().match(/[a-z0-9]+/g), seen = new Set();
  words.forEach((w, i) => { seen.add(w); seen.add(w + ' ' + words[i + 1]); });
  for (const w of seen) if (BANNED.has(hash(w))) problems.push(`${f} mentions "${w}"`);
}
// Only the room and its materials belong in the 3D pack.
const ROOM = ['desk', 'desk-rough', 'wall-near', 'wall-far', 'ao', 'grain', 'leather', 'smudge', 'speckle', 'pages'];
const pack = JSON.parse(fs.readFileSync(at('Assets/studio-assets.js'), 'utf8').slice('window.studioAssets='.length, -1));
for (const name of Object.keys(pack.images)) if (!ROOM.includes(name)) problems.push(`studio-assets.js contains the picture "${name}"`);
for (const f of files) if (!fs.existsSync(at(f))) problems.push(`${f} is missing`);
if (problems.length) { console.error('Not published:\n  ' + problems.join('\n  ')); process.exit(1); }

fs.rmSync(at('dist'), {recursive: true, force: true});
for (const f of files) { fs.mkdirSync(path.dirname(at('dist', f)), {recursive: true}); fs.copyFileSync(at(f), at('dist', f)); }
console.log(`dist: ${files.length} files`);
