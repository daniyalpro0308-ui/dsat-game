/* DSAT CITY graphics pack: PBR texture sets (colour, normal, roughness, metal, emission), detailed building
   geometry, better trees, street props, rain splashes, lamp glow in the fog, and graphics settings.
   Everything is generated in code, so there is nothing to download. game.js calls DSAT_GFX.install(ctx) once at start-up. */
window.DSAT_GFX = { install(ctx) {
  'use strict';
  const { T, scene, camera, renderer } = ctx, t00 = performance.now();
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  let seed = 90210; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, rr = (a, b) => a + rnd() * (b - a);
  const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const hex = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  function texOf(c, like) {
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = aniso;
    if (like) { t.repeat.copy(like.repeat); t.offset.copy(like.offset); }
    return t;
  }
  // height field (Float32Array, row 0 = top of the picture) -> tangent space normal map
  function normalFrom(H, w, h, strength) {
    const c = canvasOf(w, h), x = c.getContext('2d'), im = x.createImageData(w, h), d = im.data;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const l = H[j * w + (i + w - 1) % w], r = H[j * w + (i + 1) % w], u = H[((j + h - 1) % h) * w + i], b = H[((j + 1) % h) * w + i];
      const nx = (l - r) * strength, ny = (b - u) * strength, k = 1 / Math.hypot(nx, ny, 1), o = (j * w + i) * 4;
      d[o] = (nx * k * 0.5 + 0.5) * 255; d[o + 1] = (ny * k * 0.5 + 0.5) * 255; d[o + 2] = (k * 0.5 + 0.5) * 255; d[o + 3] = 255;
    }
    x.putImageData(im, 0, 0); return c;
  }
  function field(size, fn) { const H = new Float32Array(size * size); for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) H[j * size + i] = fn(i / size, j / size, i, j); return H; }
  const fbm = ctx.tfbm;

  /* ---------- ground surfaces ---------- */
  function surface(mat, H, size, strength, scale, rough) {
    if (!mat) return;
    mat.normalMap = texOf(normalFrom(H, size, size, strength), mat.map); mat.normalScale.set(scale, scale);
    if (rough) {
      const c = canvasOf(size, size), x = c.getContext('2d'), im = x.createImageData(size, size);
      for (let i = 0; i < size * size; i++) { im.data[i * 4 + 1] = clamp(rough(H[i]), 0, 1) * 255; im.data[i * 4 + 3] = 255; }
      x.putImageData(im, 0, 0); mat.roughnessMap = texOf(c, mat.map); mat.roughness = 1;
    }
    mat.needsUpdate = true;
  }
  const grain = field(256, (u, v, i, j) => fbm(u, v, 64, 3, 2) * 0.75 + fbm(u, v, 6, 7, 3) * 0.5);
  surface(ctx.mats.asphalt, grain, 256, 3.2, 0.7);
  const slab = field(256, (u, v) => { const e = Math.min((u * 4) % 1, 1 - (u * 4) % 1, (v * 4) % 1, 1 - (v * 4) % 1); return clamp(e * 22, 0, 1) * 0.9 + fbm(u, v, 48, 11, 2) * 0.28; });
  surface(ctx.mats.walk, slab, 256, 2.6, 0.8, (h) => 0.98 - h * 0.22);
  const blades = field(256, (u, v) => fbm(u, v, 72, 21, 2) * 0.9 + fbm(u, v, 9, 23, 3) * 0.7);
  for (const m of ctx.mats.grass) { surface(m, blades, 256, 2.2, 0.7); m.envMapIntensity = 0.35; m.color.setRGB(0.66, 0.74, 0.5); }
  const dunes = field(256, (u, v) => 0.5 + 0.35 * Math.sin((v * 14 + fbm(u, v, 4, 31, 3) * 2.2) * Math.PI * 2) + fbm(u, v, 64, 33, 1) * 0.25);
  surface(ctx.mats.sand, dunes, 256, 1.6, 0.6); ctx.mats.walk.envMapIntensity = ctx.mats.sand.envMapIntensity = 0.5; ctx.mats.asphalt.envMapIntensity = 0.7; ctx.mats.walk.color.multiplyScalar(0.8);
  const planks = field(256, (u, v) => { const e = Math.min((v * 8) % 1, 1 - (v * 8) % 1); return clamp(e * 14, 0, 1) + fbm(u * 0.999, v, 32, 41, 2) * 0.35; });
  for (const m of ctx.mats.wood) surface(m, planks, 256, 2.4, 0.8, (h) => 0.95 - h * 0.25);
  for (const m of ctx.mats.concrete) surface(m, grain, 256, 1.6, 0.6);

  /* ---------- building facades: full PBR sets ---------- */
  const COLS = 8, ROWS = 8;
  function facadeSet(s, idx) {
    const W = 1024, H = 896, cw = W / COLS, ch = H / ROWS, w2 = W / 2, h2 = H / 2;
    const c = canvasOf(W, H), x = c.getContext('2d'), e = canvasOf(w2, h2), y = e.getContext('2d');
    const o = canvasOf(w2, h2), z = o.getContext('2d'), hc = canvasOf(w2, h2), q = hc.getContext('2d', { willReadFrequently: true });
    y.scale(0.5, 0.5); z.scale(0.5, 0.5); q.scale(0.5, 0.5);
    const glassy = s.metal > 0.5, brick = idx === 3;
    const wall = hex(s.wall), tone = (k, a = 1) => `rgba(${wall.map((v) => clamp(v * k, 0, 255) | 0).join()},${a})`;
    x.fillStyle = s.wall; x.fillRect(0, 0, W, H); y.fillStyle = '#000'; y.fillRect(0, 0, W, H);
    z.fillStyle = `rgb(0,${s.rough * 255 | 0},${s.metal * 255 | 0})`; z.fillRect(0, 0, W, H);
    q.fillStyle = '#a0a0a0'; q.fillRect(0, 0, W, H);
    if (brick) {
      const bh = 7, bw = 21;
      for (let r = 0; r < H / bh; r++) for (let k = -1; k <= W / bw; k++) {
        const bx = k * bw + (r % 2 ? bw / 2 : 0), by = r * bh; x.fillStyle = tone(rr(0.78, 1.18)); x.fillRect(bx, by, bw - 1.5, bh - 1.5);
        q.fillStyle = '#b4b4b4'; q.fillRect(bx, by, bw - 2, bh - 2);
      }
    } else {
      x.strokeStyle = tone(0.72); q.strokeStyle = '#6a6a6a'; x.lineWidth = 2; q.lineWidth = 4;   // panel joints on the floor lines
      for (let r = 0; r <= ROWS; r++) for (const g of [x, q]) { g.beginPath(); g.moveTo(0, r * ch + 2); g.lineTo(W, r * ch + 2); g.stroke(); }
      if (idx % 2) for (let k = 0; k <= COLS; k++) for (const g of [x, q]) { g.beginPath(); g.moveTo(k * cw, 0); g.lineTo(k * cw, H); g.stroke(); }
    }
    for (let i = 0; i < 5000; i++) { x.fillStyle = rnd() < 0.6 ? 'rgba(0,0,0,.06)' : 'rgba(255,255,255,.05)'; x.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 3, 1 + rnd() * 3); }
    const lit = ['#ffd38a', '#ffe2a8', '#fff1d6', '#cfe4ff', '#ffbf62'];
    for (let r = 0; r < ROWS; r++) for (let k = 0; k < COLS; k++) {
      const wx = k * cw + s.mx * 2, wy = r * ch + s.my * 2, ww = cw - s.mx * 4, wh = ch - s.my * 4, f = glassy ? 3 : 6;
      if (!glassy) {                                                            // rain streaks under the sill
        const g = x.createLinearGradient(0, wy + wh, 0, wy + wh + s.my * 3); g.addColorStop(0, 'rgba(20,16,10,.22)'); g.addColorStop(1, 'rgba(20,16,10,0)');
        x.fillStyle = g; x.fillRect(wx, wy + wh, ww, s.my * 3);
      }
      x.fillStyle = glassy ? '#8b949c' : tone(0.55); x.fillRect(wx - f, wy - f, ww + f * 2, wh + f * 2);   // frame
      z.fillStyle = glassy ? 'rgb(0,70,230)' : 'rgb(0,120,60)'; z.fillRect(wx - f, wy - f, ww + f * 2, wh + f * 2);
      q.fillStyle = '#d0d0d0'; q.fillRect(wx - f, wy - f, ww + f * 2, wh + f * 2);
      const g = x.createLinearGradient(wx, wy, wx + ww * 0.6, wy + wh); g.addColorStop(0, s.glass); g.addColorStop(1, '#0c131b');
      x.fillStyle = g; x.fillRect(wx, wy, ww, wh);
      z.fillStyle = 'rgb(0,18,150)'; z.fillRect(wx, wy, ww, wh); q.fillStyle = '#303030'; q.fillRect(wx, wy, ww, wh);
      const kind = rnd();                                                       // curtains, blinds or open
      if (!glassy && kind < 0.35) { x.fillStyle = 'rgba(214,205,188,.38)'; x.fillRect(wx, wy, ww * 0.24, wh); x.fillRect(wx + ww * 0.76, wy, ww * 0.24, wh); }
      else if (kind < 0.55) { const n = 3 + (rnd() * 7 | 0); x.fillStyle = 'rgba(205,205,200,.3)'; for (let b = 0; b < n; b++) x.fillRect(wx, wy + b * 6, ww, 4); }
      if (rnd() < 0.44) {                                                       // a lit room: brighter near the ceiling, with furniture shapes
        const col = lit[rnd() * lit.length | 0], a = rr(0.45, 1), eg = y.createLinearGradient(0, wy, 0, wy + wh);
        y.globalAlpha = a; eg.addColorStop(0, col); eg.addColorStop(1, '#4a3418'); y.fillStyle = eg; y.fillRect(wx, wy, ww, wh);
        y.globalAlpha = 0.7; y.fillStyle = '#120b05'; const fw = ww * rr(0.15, 0.4); y.fillRect(wx + rnd() * (ww - fw), wy + wh * 0.62, fw, wh * 0.38);
        if (kind < 0.35) { y.globalAlpha = 0.45; y.fillRect(wx, wy, ww * 0.24, wh); y.fillRect(wx + ww * 0.76, wy, ww * 0.24, wh); }
        y.globalAlpha = 1;
      }
      if (ww > 40) { const mc = glassy ? '#8b949c' : tone(0.6); for (const [g2, col] of [[x, mc], [q, '#b8b8b8'], [y, '#000']]) { g2.fillStyle = col; g2.fillRect(wx + ww / 2 - 2, wy, 4, wh); } }
      if (!glassy) { x.fillStyle = tone(1.15); x.fillRect(wx - f - 4, wy + wh + f - 2, ww + f * 2 + 8, 7); q.fillStyle = '#ffffff'; q.fillRect(wx - f - 4, wy + wh + f - 2, ww + f * 2 + 8, 7); }
    }
    const px = q.getImageData(0, 0, w2, h2).data, HH = new Float32Array(w2 * h2); for (let i = 0; i < HH.length; i++) HH[i] = px[i * 4] / 255;
    const orm = texOf(o); return { map: texOf(c), emis: texOf(e), nrm: texOf(normalFrom(HH, w2, h2, 1.8)), orm };
  }
  ctx.mats.buildings.forEach((m, i) => {
    const f = facadeSet(ctx.STYLES[i], i); if (m.map) m.map.dispose(); if (m.emissiveMap) m.emissiveMap.dispose();
    Object.assign(m, { map: f.map, emissiveMap: f.emis, normalMap: f.nrm, roughnessMap: f.orm, metalnessMap: f.orm, roughness: 1, metalness: 1, envMapIntensity: 1.25 }); m.needsUpdate = true;
  });

  /* ---------- palms and trees ---------- */
  function frondTex() {
    const c = canvasOf(64, 256), x = c.getContext('2d'); x.strokeStyle = '#fff'; x.lineWidth = 4; x.beginPath(); x.moveTo(32, 256); x.lineTo(32, 6); x.stroke(); x.lineWidth = 3.2;
    for (let i = 0; i < 40; i++) { const y0 = 250 - i * 6.1, l = 30 * Math.sin(Math.PI * clamp((i + 4) / 46, 0, 1)) + 2; for (const s of [-1, 1]) { x.strokeStyle = `rgb(${200 + rnd() * 55 | 0},${215 + rnd() * 40 | 0},190)`; x.beginPath(); x.moveTo(32, y0); x.lineTo(32 + s * l, y0 - l * 0.55); x.stroke(); } }
    return texOf(c);
  }
  { const l = ctx.mats.palmLeaf; l.map = frondTex(); l.alphaTest = 0.4; l.color.setHex(0x5a9a48); l.needsUpdate = true; }
  function leafTex() {
    const c = canvasOf(256, 256), x = c.getContext('2d');
    for (let i = 0; i < 190; i++) {
      const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 104, s = rr(9, 17), k = rr(150, 255) | 0; x.save(); x.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); x.rotate(rnd() * 6.283);
      x.fillStyle = `rgb(${k},${Math.min(255, k + 12)},${k * 0.78 | 0})`; x.beginPath(); x.ellipse(0, 0, s, s * 0.42, 0, 0, 6.283); x.fill(); x.strokeStyle = 'rgba(0,0,0,.25)'; x.beginPath(); x.moveTo(-s, 0); x.lineTo(s, 0); x.stroke(); x.restore();
    }
    const t = texOf(c); t.wrapS = t.wrapT = T.ClampToEdgeWrapping; return t;
  }
  function crownGeometry() { // leaf cards on a lumpy ball, normals point away from the centre so the light wraps softly
    const pos = [], nor = [], uv = [], idx = [], n = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), p = new T.Vector3(), q = new T.Vector3();
    for (let i = 0; i < 40; i++) {
      const y = 1 - 2 * (i + 0.5) / 40, r = Math.sqrt(1 - y * y), t = i * 2.39996; n.set(Math.cos(t) * r, y, Math.sin(t) * r);
      const rad = 1.45 * (0.8 + 0.35 * rnd()) * (y < -0.4 ? 0.75 : 1); a.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(n).normalize(); b.crossVectors(n, a); b.addScaledVector(n, rr(-0.5, 0.5)).normalize();
      const s = rr(0.95, 1.35), o = pos.length / 3; p.copy(n).multiplyScalar(rad); p.y = p.y * 0.9 + 4.2;
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { q.copy(p).addScaledVector(a, u * s).addScaledVector(b, v * s); pos.push(q.x, q.y, q.z); q.y -= 4.2; q.normalize(); nor.push(q.x, q.y, q.z); uv.push((u + 1) / 2, (v + 1) / 2); }
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
  }
  scene.traverse((o) => {
    if (!o.isInstancedMesh || o.geometry.type !== 'IcosahedronGeometry') return;
    o.geometry = crownGeometry(); o.frustumCulled = false;
    o.material = new T.MeshStandardMaterial({ map: leafTex(), alphaTest: 0.45, side: T.DoubleSide, roughness: 0.85, color: 0xffffff, emissive: 0x000000 });
    if (o.instanceColor) { const a = o.instanceColor.array; for (let i = 0; i < a.length; i++) a[i] = Math.min(1, a[i] * 1.45); o.instanceColor.needsUpdate = true; }
  });

  /* ---------- detailed geometry, built once when play starts (skipped on low graphics); game.js then merges it per city patch ---------- */
  const std = (color, roughness, metalness) => new T.MeshStandardMaterial({ color, roughness, metalness });
  const trims = ctx.STYLES.map((s) => { const c = hex(s.wall); return std(new T.Color(c[0] / 255, c[1] / 255, c[2] / 255).multiplyScalar(s.metal > 0.5 ? 1.6 : 0.86), s.metal > 0.5 ? 0.35 : 0.8, s.metal > 0.5 ? 0.8 : 0.03); });
  const dark = std(0x23272c, 0.45, 0.7), steel = std(0xa9b0b6, 0.4, 0.75), glass = std(0x24384a, 0.06, 0.6), tankM = std(0x6b4a33, 0.85, 0), leafM = std(0x3e7034, 0.9, 0), red = std(0xb3261e, 0.45, 0.2), woodM = std(0x7a5230, 0.75, 0), panel = std(0x12203f, 0.15, 0.6);
  const cube = new T.BoxGeometry(1, 1, 1), cyl = new T.CylinderGeometry(1, 1, 1, 12), cone = new T.CylinderGeometry(0.05, 1, 1, 12), ball = new T.IcosahedronGeometry(1, 1);
  function part(g, geo, mat, x, y, z, w, h, d, ry = 0, shadow = false) { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(w, h, d); m.rotation.y = ry; m.castShadow = shadow; m.receiveShadow = true; g.add(m); return m; }
  let built = false;
  const stats = { buildings: 0, parts: 0, props: 0, installMs: 0 }, mine = new Set([...trims, dark, steel, glass, tankM, leafM, red, woodM, panel]);
  let detailMeshes = null, cullT = 0;
  // building details are only drawn close to the camera; the radius shrinks when the auto-tuner reports a slow PC
  function cullDetails() {
    if (!detailMeshes) { detailMeshes = []; scene.traverse((o) => { if (o.isMesh && mine.has(o.material)) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); detailMeshes.push({ o, s: o.geometry.boundingSphere.clone().applyMatrix4(o.matrixWorld) }); } }); }
    camera.getWorldPosition(_p); const w = ctx.window && ctx.window(); if (w) _p.copy(w); const R = ctx.quality(); for (const { o, s } of detailMeshes) o.visible = _p.distanceTo(s.center) - s.radius < R;
  }
  function buildDetails() {
    if (built) return; built = true;
    for (const b of ctx.blockers) {
      const st = Array.isArray(b.material) ? ctx.mats.buildings.indexOf(b.material[0]) : -1, p = b.geometry.parameters; if (st < 0 || !p) continue;
      const w = p.width, h = p.height, d = p.depth, g = new T.Group(), trim = trims[st], glassy = ctx.STYLES[st].metal > 0.5, top = h / 2; g.position.copy(b.position); stats.buildings++;
      for (const s of [-1, 1]) {                                                 // parapet + cornice
        part(g, cube, trim, 0, top + 0.45, s * (d / 2 - 0.12), w + 0.3, 0.9, 0.34, 0, true); part(g, cube, trim, s * (w / 2 - 0.12), top + 0.45, 0, 0.34, 0.9, d - 0.34, 0, true);
        if (!glassy) { part(g, cube, trim, 0, top - 0.3, s * (d / 2 + 0.18), w + 0.8, 0.3, 0.4); part(g, cube, trim, s * (w / 2 + 0.18), top - 0.3, 0, 0.4, 0.3, d); }
      }
      const step = glassy ? 14 : 7;                                              // floor bands, or slim fins on glass towers
      for (let y = 4.2; y < h - 3; y += step) part(g, cube, trim, 0, y - top, 0, w + 0.36, 0.22, d + 0.36);
      if (glassy) for (let i = 0; i <= 4; i++) for (const s of [-1, 1]) { part(g, cube, steel, -w / 2 + (i * w) / 4, 2, s * (d / 2 + 0.12), 0.16, h - 4, 0.3); part(g, cube, steel, s * (w / 2 + 0.12), 2, -d / 2 + (i * d) / 4, 0.3, h - 4, 0.16); }
      else {
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) part(g, cube, trim, sx * (w / 2), 0, sz * (d / 2), 0.7, h, 0.7);   // corner piers
        const side = rnd() < 0.5 ? 1 : -1, floors = Math.min(9, Math.floor((h - 6) / 3.5));
        if (st !== 4) for (let f = 1; f <= floors; f++) for (const bx of [-0.28, 0.28]) {                                       // balconies with railings
          const y = 3.5 * f + 0.9 - top, z = side * (d / 2 + 0.6); if (y > top - 2.5) continue;
          part(g, cube, trim, bx * w, y, z, 3.4, 0.16, 1.2, 0, true); part(g, cube, dark, bx * w, y + 0.95, z + side * 0.56, 3.4, 0.07, 0.07);
          for (let r = -4; r <= 4; r++) part(g, cube, dark, bx * w + r * 0.41, y + 0.5, z + side * 0.56, 0.035, 0.9, 0.035);
          if (rnd() < 0.3) part(g, ball, leafM, bx * w + rr(-1.2, 1.2), y + 0.4, z, 0.32, 0.36, 0.3);
        }
        for (let i = 0; i < Math.min(8, h / 5); i++) {                           // air conditioners with a dark fan face
          const y = 3.5 * (1 + (rnd() * Math.max(1, floors) | 0)) + 0.4 - top, z = rr(-d * 0.38, d * 0.38), s = rnd() < 0.5 ? 1 : -1;
          part(g, cube, steel, s * (w / 2 + 0.26), y, z, 0.42, 0.55, 0.85); const f = part(g, cyl, dark, s * (w / 2 + 0.48), y, z, 0.2, 0.02, 0.2); f.rotation.z = Math.PI / 2;
        }
      }
      for (const s of [-1, 1]) {                                                 // street doors
        part(g, cube, dark, 0, 1.45 - top, s * (d / 2 + 0.04), 3.2, 2.9, 0.12); for (const k of [-1, 1]) part(g, cube, glass, k * 0.74, 1.35 - top, s * (d / 2 + 0.09), 1.3, 2.5, 0.08);
      }
      const px = rr(-w / 4, w / 4), pz = rr(-d / 4, d / 4);                       // rooftop
      if (!glassy && rnd() < 0.55) { for (const lx of [-0.8, 0.8]) for (const lz of [-0.8, 0.8]) part(g, cube, dark, px + lx, top + 0.9, pz + lz, 0.12, 1.8, 0.12); part(g, cyl, tankM, px, top + 2.9, pz, 1.25, 2.3, 1.25, 0, true); part(g, cone, dark, px, top + 4.4, pz, 1.35, 0.8, 1.35); }
      else for (let i = 0; i < 4; i++) { const m = part(g, cube, panel, px + (i % 2) * 2.3 - 1.1, top + 0.75, pz + (i > 1 ? 1.8 : 0), 2.1, 0.06, 1.3); m.rotation.x = 0.42; }
      for (let i = 0; i < 3; i++) part(g, cyl, steel, rr(-w / 2.6, w / 2.6), top + 0.55, rr(-d / 2.6, d / 2.6), 0.16, 1.1, 0.16);
      stats.parts += g.children.length; scene.add(g);
    }
    ctx.lampSpots.forEach((l, i) => {                                            // street props in the kerb strip beside the lamps
      const k = i % 5; if (k === 4 || l.town) return; const tx = -l.nz, tz = l.nx, x = l.x + tx * 2.1, z = l.z + tz * 2.1, ry = Math.atan2(l.nx, l.nz), g = new T.Group(); g.position.set(x, 0.3, z); g.rotation.y = ry;
      if (k === 0) { part(g, cyl, red, 0, 0.32, 0, 0.14, 0.64, 0.14, 0, true); part(g, ball, red, 0, 0.66, 0, 0.16, 0.14, 0.16); const a = part(g, cyl, steel, 0, 0.42, 0, 0.07, 0.42, 0.07); a.rotation.z = Math.PI / 2; part(g, cyl, dark, 0, 0.03, 0, 0.2, 0.06, 0.2); }
      else if (k === 1) { part(g, cyl, dark, 0, 0.45, 0, 0.27, 0.9, 0.27, 0, true); part(g, cyl, steel, 0, 0.93, 0, 0.3, 0.07, 0.3); }
      else if (k === 2) { for (let s = 0; s < 3; s++) part(g, cube, woodM, 0, 0.46, -0.16 + s * 0.16, 1.7, 0.05, 0.13, 0, true); for (let s = 0; s < 2; s++) part(g, cube, woodM, 0, 0.68 + s * 0.2, 0.27, 1.7, 0.14, 0.05); for (const s of [-0.7, 0.7]) { part(g, cube, dark, s, 0.23, 0, 0.07, 0.46, 0.42); part(g, cube, dark, s, 0.68, 0.31, 0.06, 0.5, 0.05); } }
      else { part(g, cube, trims[0], 0, 0.28, 0, 1.3, 0.56, 0.6, 0, true); for (const s of [-0.38, 0, 0.38]) part(g, ball, leafM, s, 0.72, 0, 0.32, 0.36, 0.3); }
      stats.props++; scene.add(g);
    });
  }

  /* ---------- rain splashes ---------- */
  const SN = 420, sp = new Float32Array(SN * 3), sa = new Float32Array(SN), sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(sp, 3)); sg.setAttribute('age', new T.BufferAttribute(sa, 1));
  for (let i = 0; i < SN; i++) sa[i] = Math.random();
  const splashMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 0 }, px: { value: 600 }, lit: { value: 1 } },
    vertexShader: 'attribute float age; varying float vA; uniform float px; void main(){ vA = age; vec4 m = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = clamp(px * 0.24 * (0.4 + age) / -m.z, 1.0, 40.0); }',
    fragmentShader: 'varying float vA; uniform float k, lit; void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; p.y *= 1.6; float r = length(p); float ring = smoothstep(0.22, 0.0, abs(r - 0.25 - vA * 0.6)); float drop = smoothstep(0.3, 0.0, length(p - vec2(0.0, -0.9 + vA * 1.2))) * (1.0 - vA); gl_FragColor = vec4(vec3(0.75, 0.82, 0.9) * lit, (ring * 0.6 + drop) * (1.0 - vA) * k); }' });
  const splashes = new T.Points(sg, splashMat); splashes.frustumCulled = false; splashes.visible = false; scene.add(splashes);

  /* ---------- per frame ---------- */
  const OPT = { bloom: 1, fog: 1, grade: 1 }; try { Object.assign(OPT, JSON.parse(localStorage.getItem('dsatcity_gfx') || '{}')); } catch (e) { /* ignore */ }
  const lampU = ctx.volFogMat.uniforms.lamps.value, _p = new T.Vector3(), _d = new T.Vector3(); let lampT = 0, envC = -1, envT = 0;
  function nearestLamps(n, ahead) {
    camera.getWorldPosition(_p); camera.getWorldDirection(_d); const x = _p.x + _d.x * ahead, z = _p.z + _d.z * ahead;
    return ctx.lampSpots.map((l) => ({ x: l.x + l.nx * 1.6, y: 7.05, z: l.z + l.nz * 1.6, d: (l.x - x) ** 2 + (l.z - z) ** 2 })).sort((a, b) => a.d - b.d).slice(0, n);
  }
  function update(dt) {
    const wx = ctx.WX, night = ctx.night(), inside = !!ctx.curHouse(), low = ctx.lowGfx();
    if ((lampT -= dt) <= 0) { lampT = 0.25; const L = nearestLamps(lampU.length, 22); L.forEach((l, i) => lampU[i].set(l.x, l.y, l.z)); }
    const s = clamp((night - 0.3) / 0.5, 0, 1); ctx.volFogMat.uniforms.lampCol.value.setRGB(1, 0.74, 0.42).multiplyScalar(s * 0.045 * (1 + wx.fog * 0.8 + wx.rain * 0.2) * OPT.fog);
    ctx.REFL.rt.value = performance.now() / 1000; ctx.gradeMat.uniforms.lens.value = inside ? 0 : clamp(wx.rain * 1.3 - 0.3, 0, 1);
    if ((envT -= dt) <= 0) { envT = 2; const c = wx.cloud + wx.rain; if (Math.abs(c - envC) > 0.18) { envC = c; ctx.rebuildEnv(); } }   // reflections follow the weather, not only the time of day
    if (built && (cullT -= dt) <= 0) { cullT = 0.4; cullDetails(); }
    splashes.visible = !inside && !low && wx.rain > 0.05;
    if (splashes.visible) {
      splashMat.uniforms.k.value = wx.rain * 0.8; splashMat.uniforms.lit.value = 1 - night * 0.65; splashMat.uniforms.px.value = renderer.domElement.height; camera.getWorldPosition(_p); camera.getWorldDirection(_d); const cx = _p.x + _d.x * 11, cz = _p.z + _d.z * 11;
      for (let i = 0; i < SN; i++) { sa[i] += dt * 3.2; if (sa[i] >= 1) { sa[i] = Math.random() * 0.2; const x = cx + (Math.random() - 0.5) * 30, z = cz + (Math.random() - 0.5) * 30; sp[i * 3] = x; sp[i * 3 + 1] = ctx.groundY(x, z) + 0.06; sp[i * 3 + 2] = z; } }
      sg.attributes.position.needsUpdate = sg.attributes.age.needsUpdate = true;
    }
    if (ctx.bloom) ctx.bloom.strength *= OPT.bloom;   // updateSky sets the base value every frame
  }

  /* ---------- settings sliders ---------- */
  const note = document.querySelector('#setPanel .mp-note');
  if (note) for (const [k, name, max] of [['bloom', 'Bloom', 2], ['fog', 'Volumetric fog', 2], ['grade', 'Colour grading', 1.5]]) {
    const row = document.createElement('div'); row.className = 'set-row'; row.innerHTML = `<span>${name} <b></b></span><input type="range" min="0" max="${max}" step="0.1" aria-label="${name}">`;
    const inp = row.querySelector('input'), b = row.querySelector('b'), show = () => { b.textContent = Math.round(OPT[k] * 100) + '%'; }; inp.value = OPT[k]; show();
    inp.addEventListener('input', () => { OPT[k] = +inp.value; show(); try { localStorage.setItem('dsatcity_gfx', JSON.stringify(OPT)); } catch (e) { /* ignore */ } }); note.before(row);
  }
  stats.installMs = Math.round(performance.now() - t00);
  return { update, buildDetails, nearestLamps, OPT, stats };
} };
