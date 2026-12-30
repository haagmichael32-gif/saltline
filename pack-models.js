// pack-models.js - run "npm run pack-models" after changing any .glb file: it writes models-offline.js, a copy of all models as text.
// The game only reads that copy when index.html is opened by double-click, because browsers may not read .glb files from a folder.
const fs = require('fs'), path = require('path'), list = fs.readdirSync(__dirname).filter((f) => f.endsWith('.glb')).sort();
const out = ['// models-offline.js - made by pack-models.js from the .glb files. Do not edit.\nObject.assign((globalThis.G.MODEL_PARTS = globalThis.G.MODEL_PARTS || {}), {'];
for (const f of list) out.push(`'${path.basename(f, '.glb')}': '${fs.readFileSync(path.join(__dirname, f)).toString('base64')}',`);
fs.writeFileSync(path.join(__dirname, 'models-offline.js'), out.join('\n') + '\n});\n'); console.log(list.length + ' models packed, ' + (fs.statSync(path.join(__dirname, 'models-offline.js')).size / 1048576).toFixed(1) + ' MB');
