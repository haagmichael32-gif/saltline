// pack-models.js - run "npm run pack-models" after changing any .glb file: it writes models-offline.js and models-offline-2.js, copies of all models as text.
// The game only reads those copies when index.html is opened by double-click, because browsers may not read .glb files from a folder. There are two because GitHub's upload page takes files up to 25 MB.
const fs = require('fs'), path = require('path'), list = fs.readdirSync(__dirname).filter((f) => f.endsWith('.glb')).sort(), size = (f) => fs.statSync(path.join(__dirname, f)).size, half = list.reduce((s, f) => s + size(f), 0) / 2;
const packs = [[], []]; let sum = 0; for (const f of list) { packs[sum + size(f) / 2 < half ? 0 : 1].push(f); sum += size(f); }
packs.forEach((files, i) => {
  const name = i ? `models-offline-${i + 1}.js` : 'models-offline.js', out = [`// ${name} - made by pack-models.js from the .glb files. Do not edit.\nObject.assign((globalThis.G.MODEL_PARTS = globalThis.G.MODEL_PARTS || {}), {`];
  for (const f of files) out.push(`'${path.basename(f, '.glb')}': '${fs.readFileSync(path.join(__dirname, f)).toString('base64')}',`);
  fs.writeFileSync(path.join(__dirname, name), out.join('\n') + '\n});\n'); console.log(`${name}: ${files.length} models, ${(size(name) / 1048576).toFixed(1)} MB`);
});
