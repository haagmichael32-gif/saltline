// models.js - loads the .glb models made in Blender (players, zombies, dogs, guns, hands, vehicles) and hands them to the rest of the game.
// If a file is missing or broken the game keeps the older model that is drawn by code: G.models.get(name) is then null.
(function () {
  const G = globalThis.G, T = globalThis.THREE, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Q = () => new T.Quaternion();
  const have = {}, bad = {}, M = (G.models = { have, bad });
  // Every file, with its size in kilobytes for the loading bar.
  M.FILES = { soldier: 1994, walkers: 3070, crawler: 572, spitter: 617, exploder: 626, tank: 584, screamer: 540, dog: 532, hands: 609, gun_gear: 2326, gun_ar: 646, gun_smg: 780, gun_lmg: 870, gun_shotgun: 539, gun_sniper: 813, gun_pistol: 638, gun_stark: 755, gun_zapotron: 897, vehicles: 7163 };
  M.OFFLINE = ['models-offline.js', 'models-offline-2.js']; // the same models as text, only read when index.html is opened from a folder without the server
  M.LOOKS = { walker: ['walker1', 'walker2', 'walker3', 'walker4', 'walker5', 'walker6'], crawler: ['crawler'], spitter: ['spitter'], exploder: ['exploder'], tank: ['tank'], screamer: ['screamer'], dog: ['dog'] }; // which files a kind of zombie can look like

  /* ---------- reading a .glb file ---------- */
  const ARR = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  const read = async (buf, half) => {
    const d = new DataView(buf); if (d.getUint32(0, true) !== 0x46546c67) throw new Error('not a model file'); const jl = d.getUint32(12, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl))), base = 28 + jl;
    const view = (i) => { const v = J.bufferViews[i]; return new Uint8Array(buf, base + (v.byteOffset || 0), v.byteLength); }, made = new Map();
    const attr = (i) => { if (made.has(i)) return made.get(i); const a = J.accessors[i], v = J.bufferViews[a.bufferView], C = ARR[a.componentType], n = v.byteStride ? v.byteStride / C.BYTES_PER_ELEMENT : SIZE[a.type], r = new T.BufferAttribute(new C(buf, base + (v.byteOffset || 0) + (a.byteOffset || 0), a.count * n), n, !!a.normalized); made.set(i, r); return r; };
    const pics = await Promise.all((J.images || []).map(async (im) => { const b = new Blob([view(im.bufferView)], { type: im.mimeType }), o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }; let p = await createImageBitmap(b, o); if (half && p.width > 512) { const s = p.width / 2; p.close(); p = await createImageBitmap(b, { ...o, resizeWidth: s, resizeHeight: s, resizeQuality: 'high' }); } return p; }));
    const tex = {}, texture = (t, srgb) => { if (!t) return null; const e = J.textures[t.index], s = e.extensions ? e.extensions.EXT_texture_webp.source : e.source, k = s + (srgb ? 'c' : ''); if (tex[k]) return tex[k]; const x = (tex[k] = new T.Texture(pics[s])); x.flipY = false; x.wrapS = x.wrapT = T.RepeatWrapping; x.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; x.anisotropy = 4; x.needsUpdate = true; return x; };
    const mats = (J.materials || []).map((m) => { const p = m.pbrMetallicRoughness || {}; return { name: m.name, map: texture(p.baseColorTexture, true), normal: texture(m.normalTexture), orm: texture(p.metallicRoughnessTexture), extras: m.extras || {} }; });
    const geo = (m) => { // parts that share their points become one shape with several materials
      const g = new T.BufferGeometry(), P = m.primitives, A = P[0].attributes, N = { POSITION: 'position', NORMAL: 'normal', TEXCOORD_0: 'uv', JOINTS_0: 'skinIndex', WEIGHTS_0: 'skinWeight', COLOR_0: 'color' }; for (const k in A) if (N[k]) g.setAttribute(N[k], attr(A[k]));
      const ix = P.map((p) => attr(p.indices).array), all = new (ix[0].constructor)(ix.reduce((s, a) => s + a.length, 0)); let at = 0; ix.forEach((a, i) => { all.set(a, at); if (P.length > 1) g.addGroup(at, a.length, i); at += a.length; }); g.setIndex(new T.BufferAttribute(all, 1)); g.userData = { mats: P.map((p) => p.material), extras: m.extras || {} }; g.computeBoundingSphere(); return g;
    };
    const root = (J.scenes[0] || {}).extras || {}, model = (q) => { // q: which part of the file belongs to this model. A file can hold several (walkers.glb)
    const cut = (s) => s.slice(s.indexOf(':') + 1), out = { mats: mats.slice(...q.mats), geo: {}, at: {}, extras: q.extras || {} };
    for (const n of J.nodes.slice(...q.nodes)) { if (n.mesh !== undefined) out.geo[cut(n.name)] = geo(J.meshes[n.mesh]); if (n.translation) out.at[cut(n.name)] = n.translation; }
    if (J.skins) { const s = J.skins[q.skin], ib = attr(s.inverseBindMatrices).array; out.joints = s.joints.map((j, i) => { const n = J.nodes[j]; return { name: cut(n.name), pos: V(...n.translation), quat: new T.Quaternion(...n.rotation), inv: new T.Matrix4().fromArray(ib, i * 16) }; }); }
    out.lods = [0, 1, 2].map((i) => out.geo['lod' + i]).filter(Boolean); if (J.animations) out.moves = J.animations.map((a) => ({ name: a.name, extras: a.extras || {}, ch: a.channels.map((c) => { const s = a.samplers[c.sampler]; return { node: J.nodes[c.target.node].name, path: c.target.path, t: attr(s.input).array, v: attr(s.output).array }; }) }));
    return out; };
    if (!root.models) return model({ nodes: [0], mats: [0], skin: 0, extras: root }); return { many: Object.fromEntries(Object.entries(root.models).map(([n, q]) => [n, model(q)])) };
  };

  /* ---------- getting the files ---------- */
  const b64 = (s) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
  const script = (src) => new Promise((ok, no) => { const t = document.createElement('script'); t.src = src; t.onload = ok; t.onerror = () => no(new Error('missing ' + src)); document.head.appendChild(t); });
  M.load = async (progress) => {
    const names = Object.keys(M.FILES), got = {}, total = names.reduce((s, n) => s + M.FILES[n], 0), low = G.settings && G.settings.quality === 'low', local = location.protocol === 'file:', off = (globalThis.G.MODEL_PARTS = globalThis.G.MODEL_PARTS || {}); let todo = names.slice();
    const tell = () => progress && progress(Math.min(1, names.reduce((s, n) => s + (got[n] || 0) * M.FILES[n], 0) / total));
    if (local) for (const f of M.OFFLINE || []) await script(f).catch((e) => console.warn('Model pack', e.message)); // opened from a folder: the browser may not read .glb files, so they are also packed into scripts
    const one = async (n) => {
      try {
        if (M.fail && M.fail.includes(n)) throw new Error('left out for a test'); let buf; if (local) { if (!off[n]) throw new Error('not in the model packs'); buf = b64(off[n]); delete off[n]; }
        else {
          const stop = new AbortController(); let quiet = setTimeout(() => stop.abort(), 30000); const r = await fetch(n + '.glb', { signal: stop.signal }); if (!r.ok) throw new Error('answer ' + r.status);
          if (r.body && r.body.getReader) { const R = r.body.getReader(), parts = []; let size = 0; for (;;) { const { done, value } = await R.read(); if (done) break; clearTimeout(quiet); quiet = setTimeout(() => stop.abort(), 30000); parts.push(value); size += value.length; got[n] = Math.min(0.95, size / 1024 / M.FILES[n]); tell(); } const a = new Uint8Array(size); let at = 0; for (const p of parts) { a.set(p, at); at += p.length; } buf = a.buffer; } else buf = await r.arrayBuffer(); clearTimeout(quiet);
        }
        const m = await read(buf, low); if (m.many) Object.assign(have, m.many); else have[n] = m;
      } catch (e) { bad[n] = e.message; console.warn('Model ' + n + ' could not be loaded, using the older one:', e.message); }
      got[n] = 1; tell();
    };
    await Promise.all([0, 1, 2, 3].map(async () => { while (todo.length) await one(todo.shift()); }));
  };
  M.get = (n) => have[n] || null;
  M.looks = (kind) => { const l = (M.LOOKS[kind] || []).filter((n) => have[n]); return l.length ? l : [0]; }; // [0]: only the older body
  M.look = (kind, i) => { if (typeof i === 'string') return i; const l = (M.LOOKS[kind] || []).filter((n) => have[n]); return l.length ? l[(Math.abs(i | 0) * 7 + (Math.abs(i | 0) >> 3)) % l.length] : null; };

  /* ---------- materials ---------- */
  // One material of a model. Its light is set by whoever wears it (envMapIntensity), as with every moving thing.
  M.dress = (m, k) => { m.map = k.map; m.normalMap = k.normal; m.roughnessMap = m.metalnessMap = m.aoMap = k.orm; m.needsUpdate = true; return m; };
  M.mat = (k, o = {}) => M.dress(G.makeMat('dyn', null, { vc: false, rough: 1, metal: 1, key: 'glb', ...o }), k);

  /* ---------- bodies ---------- */
  // The skeleton: the 16 bones the game moves, then helpers that follow them so that shoulders, wrists and necks bend like real ones.
  const E = new T.Euler(), q1 = Q(), q2 = Q(), v1 = V(), NEAR = [13, 30];
  M.body = (name, mats) => {
    const A = have[name]; if (!A) return null; const bones = A.joints.map((j) => { const b = new T.Bone(); b.position.copy(j.pos); b.quaternion.copy(j.quat); return b; }), root = new T.Group(), sk = new T.Skeleton(bones, A.joints.map((j) => j.inv)), at = {}; A.joints.forEach((j, i) => (at[j.name] = i));
    const meshes = A.lods.map((g, i) => { const m = new T.SkinnedMesh(g, g.groups.length ? mats : mats[0]); m.castShadow = m.receiveShadow = true; m.boundingSphere = new T.Sphere(V(0, 0.9, 0), 1.7); m.visible = !i; m.bind(sk, new T.Matrix4()); root.add(m); return m; }); for (const b of bones) root.add(b);
    const R = A.joints, rel = (a, b) => V().copy(R[at[b]].pos).sub(R[at[a]].pos).applyQuaternion(R[at[a]].quat.clone().invert()), toe = at.toeR === undefined ? null : [rel('footR', 'toeR'), rel('footL', 'toeL')], jaw = at.jaw === undefined ? null : rel('head', 'jaw'), tail = at.tail1 === undefined ? null : [rel('hips', 'tail1'), rel('tail1', 'tail2'), rel('tail2', 'tail3')];
    const B = { A, root, bones, meshes, sk, at, toes: [0, 0], jaw: 0, tail: [0, 0, 0], lod: 0, meshBound(r) { for (const m of meshes) m.boundingSphere.radius = r; },
      follow() { // place the helpers; call it after the 16 bones have been set
        const b = bones; if (at.neck !== undefined) { b[at.neck].position.copy(b[3].position); b[at.neck].quaternion.copy(b[2].quaternion).slerp(b[3].quaternion, 0.5); }
        if (jaw) { b[at.jaw].position.copy(v1.copy(jaw).applyQuaternion(b[3].quaternion)).add(b[3].position); b[at.jaw].quaternion.copy(b[3].quaternion).multiply(q2.setFromEuler(E.set(-B.jaw, 0, 0))); }
        if (tail) { let o = b[0]; for (let i = 0; i < 3; i++) { const t = b[at.tail1 + i]; t.position.copy(v1.copy(tail[i]).applyQuaternion(o.quaternion)).add(o.position); t.quaternion.copy(o.quaternion).multiply(q2.setFromEuler(E.set(B.tail[0], B.tail[1], 0))); o = t; } } // tail: [up and down, side to side] for each piece
        for (let i = 0; i < 2; i++) { const u = i ? 7 : 4, s = i ? at.shlL : at.shlR, t = i ? at.twL : at.twR; if (s !== undefined) { b[s].position.copy(b[u].position); b[s].quaternion.copy(b[2].quaternion).multiply(R[s].quat).slerp(b[u].quaternion, 0.5); }
          if (t !== undefined) { const f = b[u + 1].quaternion; q1.copy(f).invert().multiply(b[u + 2].quaternion); let a = 2 * Math.atan2(q1.y, q1.w); if (a > Math.PI) a -= 2 * Math.PI; else if (a < -Math.PI) a += 2 * Math.PI; b[t].position.copy(b[u + 1].position); b[t].quaternion.copy(f).multiply(q2.setFromEuler(E.set(0, a * 0.85, 0))); }
          if (toe) { const f = b[i ? 15 : 12], o = b[i ? at.toeL : at.toeR]; o.position.copy(v1.copy(toe[i]).applyQuaternion(f.quaternion)).add(f.position); o.quaternion.copy(f.quaternion).multiply(q2.setFromEuler(E.set(B.toes[i], 0, 0))); } }
      },
      far(d) { const n = meshes.length - 1, k = G.view && G.view.cam ? G.view.cam.fov / 70 : 1, e = (d * k) / M.reach, c = B.lod; let l = e > NEAR[1] * M.room[1] ? 2 : e > NEAR[0] * M.room[0] ? 1 : 0; if (l < c && e > NEAR[l] * M.room[l] * 0.9) l = c; l = Math.min(l, n); if (root.visible) seen[l]++; if (l !== c) { meshes[c].visible = false; meshes[l].visible = true; B.lod = l; } } };
    return B;
  };
  M.reach = 1; // how far away the detailed versions are still used; set with the graphics quality
  // In a crowd only the nearest few are drawn in full: when there are too many, the distances slowly shrink, and they grow back afterwards.
  const seen = [0, 0, 0], MOST = { low: [3, 6], medium: [5, 8], high: [10, 12] }; M.room = [1, 1]; M.seen = [0, 0, 0];
  M.frame = () => { const most = MOST[G.settings.quality] || MOST.high; for (let i = 0; i < 2; i++) { const n = seen[i], r = M.room[i]; M.room[i] = n > most[i] ? Math.max(i ? 0.3 : 0.22, r * 0.97) : n < most[i] - 1 && r < 1 ? Math.min(1, r * 1.004) : r; } if (M.room[1] < M.room[0] * 0.7) M.room[1] = M.room[0] * 0.7; for (let i = 0; i < 3; i++) { M.seen[i] = seen[i]; seen[i] = 0; } };
})();
