/* DSAT CITY: SAKURA TOWN, a small seaside quarter east of the city. Wooden houses, a narrow lane, cherry trees,
   a level crossing with a running train, a harbour and a cafe you can walk into. Everything is generated in code and
   packed into one mesh per material, so the whole town costs about twenty draw calls. */
window.DSAT_TOWN = { install(ctx) {
  'use strict';
  const { T, scene, camera, renderer } = ctx;
  let seed = 4711; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, rr = (a, b) => a + rnd() * (b - a), pk = (a) => a[(rnd() * a.length) | 0];
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const SX = 530, RZ = 262, AZ = 222, LZ = 202, QY = 0.6, QZ = 314, EDGE = 343, X0 = 300, X1 = 672, Z0 = 146, QX = 452;
  const inside = (x, z) => x > X0 && x < X1 && z > Z0 && z < EDGE - 0.5 && !(x < 440 && z > 300) || (ctx.extra ? ctx.extra(x, z) : false);
  const height = (x, z) => (x < QX || x > X1 + 6 || z < QZ - 8 || z > EDGE ? null : QY * clamp((z - QZ + 8) / 8, 0, 1));

  /* ---------- textures: near-white, tinted by vertex colour; the normal map comes from the brightness ---------- */
  const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  function wrap(c, clampIt) { const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = clampIt ? T.ClampToEdgeWrapping : T.RepeatWrapping; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t; }
  function normalOf(c, k) {
    const w = c.width, h = c.height, s = c.getContext('2d').getImageData(0, 0, w, h).data, o = cv(w, h), x = o.getContext('2d'), im = x.createImageData(w, h), at = (i, j) => s[(((j + h) % h) * w + ((i + w) % w)) * 4 + 1] / 255;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const nx = (at(i - 1, j) - at(i + 1, j)) * k, ny = (at(i, j + 1) - at(i, j - 1)) * k, l = 1 / Math.hypot(nx, ny, 1), p = (j * w + i) * 4; im.data[p] = (nx * l * 0.5 + 0.5) * 255; im.data[p + 1] = (ny * l * 0.5 + 0.5) * 255; im.data[p + 2] = (l * 0.5 + 0.5) * 255; im.data[p + 3] = 255; }
    x.putImageData(im, 0, 0); return wrap(o);
  }
  const g = (v, a = 1) => `rgba(${v},${v},${v},${a})`;
  const speck = (x, S, n, a) => { for (let i = 0; i < n; i++) { x.fillStyle = rnd() < 0.6 ? `rgba(0,0,0,${rnd() * a})` : `rgba(255,255,255,${rnd() * a})`; x.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2, 1 + rnd() * 2); } };
  const paintTex = (S, base, fn) => { const c = cv(S, S), x = c.getContext('2d'); x.fillStyle = g(base); x.fillRect(0, 0, S, S); fn(x, S); return c; };
  const TX = {
    wood: paintTex(256, 215, (x, S) => { for (let i = 0; i < 8; i++) { x.fillStyle = g(180 + rnd() * 60 | 0); x.fillRect(i * 32, 0, 32, S); for (let k = 0; k < 9; k++) { x.fillStyle = `rgba(0,0,0,${rnd() * 0.16})`; x.fillRect(i * 32 + rnd() * 30, 0, 1, S); } x.fillStyle = g(50); x.fillRect(i * 32, 0, 2.5, S); } }),
    plaster: paintTex(256, 232, (x, S) => { for (let i = 0; i < 26; i++) { const r = 20 + rnd() * 50, a = rnd() * S, b = rnd() * S, q = x.createRadialGradient(a, b, 0, a, b, r); q.addColorStop(0, `rgba(90,80,60,${rnd() * 0.12})`); q.addColorStop(1, 'rgba(90,80,60,0)'); x.fillStyle = q; x.fillRect(0, 0, S, S); } speck(x, S, 5000, 0.09); }),
    tile: paintTex(256, 150, (x, S) => { for (let r = 0; r < 8; r++) for (let k = 0; k < 8; k++) { const q = x.createLinearGradient(k * 32, 0, k * 32 + 32, 0), v = 150 + rnd() * 50; q.addColorStop(0, g(60)); q.addColorStop(0.35, g(v + 45 | 0)); q.addColorStop(0.7, g(v | 0)); q.addColorStop(1, g(70)); x.fillStyle = q; x.fillRect(k * 32, r * 32, 32, 32); const s = x.createLinearGradient(0, r * 32, 0, r * 32 + 9); s.addColorStop(0, 'rgba(0,0,0,.65)'); s.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = s; x.fillRect(k * 32, r * 32, 32, 9); } }),
    stone: paintTex(256, 70, (x, S) => { for (let r = 0; r < 6; r++) { const n = 5, h = S / 6, w = S / n; for (let k = -1; k <= n; k++) { const px = k * w + (r % 2 ? w / 2 : 0), v = 165 + rnd() * 70; const q = x.createRadialGradient(px + w * 0.4, r * h + h * 0.35, 2, px + w / 2, r * h + h / 2, w * 0.62); q.addColorStop(0, g(v | 0)); q.addColorStop(1, g(v * 0.62 | 0)); x.fillStyle = q; x.beginPath(); x.roundRect(px + 2, r * h + 2, w - 4, h - 4, 9); x.fill(); } } speck(x, S, 3000, 0.14); }),
    block: paintTex(256, 120, (x, S) => { for (let r = 0; r < 8; r++) for (let k = -1; k <= 4; k++) { x.fillStyle = g(195 + rnd() * 45 | 0); x.fillRect(k * 64 + (r % 2 ? 32 : 0) + 1, r * 32 + 1, 62, 30); } speck(x, S, 3500, 0.12); }),
    brick: paintTex(256, 140, (x, S) => { for (let r = 0; r < 16; r++) for (let k = -1; k <= 6; k++) { x.fillStyle = g(218 + rnd() * 32 | 0); x.fillRect(k * 42.67 + (r % 2 ? 21.3 : 0) + 1, r * 16 + 1, 40, 14); } }),
    asphalt: paintTex(512, 178, (x, S) => { speck(x, S, 26000, 0.2); for (let i = 0; i < 5; i++) { x.strokeStyle = 'rgba(0,0,0,.5)'; x.lineWidth = 1.3; x.beginPath(); let a = rnd() * S, b = rnd() * S; x.moveTo(a, b); for (let k = 0; k < 8; k++) x.lineTo(a += rr(-26, 26), b += rr(4, 24)); x.stroke(); } for (let i = 0; i < 3; i++) { x.fillStyle = 'rgba(0,0,0,.16)'; x.fillRect(rnd() * 400, rnd() * 400, rr(40, 110), rr(40, 160)); } }),
    pave: paintTex(512, 90, (x, S) => { for (let r = 0; r < 16; r++) for (let k = -1; k < 8; k++) { x.fillStyle = g(150 + rnd() * 95 | 0); x.fillRect(k * 64 + ((r * 23) % 64) + 1, r * 32 + 1, 62, 30); } speck(x, S, 9000, 0.1); }),
    dirt: paintTex(256, 200, (x, S) => speck(x, S, 9000, 0.22)),
    grass: paintTex(256, 150, (x, S) => { for (let i = 0; i < 5200; i++) { const v = 95 + rnd() * 150 | 0; x.strokeStyle = g(v, 0.7); x.beginPath(); const a = rnd() * S, b = rnd() * S; x.moveTo(a, b); x.lineTo(a + rr(-3, 3), b - rr(3, 8)); x.stroke(); } }),
    plain: paintTex(64, 246, (x, S) => speck(x, S, 260, 0.05)),
  };
  function cardTex(kind) {
    const c = cv(256, 256), x = c.getContext('2d');
    if (kind === 'tuft') { for (let i = 0; i < 70; i++) { const a = rr(20, 236), v = 130 + rnd() * 125 | 0; x.strokeStyle = g(v); x.lineWidth = rr(3, 6); x.beginPath(); x.moveTo(a, 256); x.quadraticCurveTo(a + rr(-10, 10), 150, a + rr(-40, 40), rr(10, 130)); x.stroke(); } }
    else for (let i = 0; i < (kind === 'blossom' ? 230 : 170); i++) {
      const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 110, px = 128 + Math.cos(a) * r, py = 128 + Math.sin(a) * r;
      if (kind === 'blossom') { const v = 205 + rnd() * 50 | 0, s = rr(5, 8); x.fillStyle = g(v); for (let k = 0; k < 5; k++) { const b = a + k * 1.2566; x.beginPath(); x.arc(px + Math.cos(b) * s * 0.75, py + Math.sin(b) * s * 0.75, s * 0.62, 0, 6.3); x.fill(); } x.fillStyle = 'rgba(190,70,110,.55)'; x.beginPath(); x.arc(px, py, s * 0.32, 0, 6.3); x.fill(); }
      else { const v = 125 + rnd() * 130 | 0; x.save(); x.translate(px, py); x.rotate(rnd() * 6.3); x.fillStyle = g(v); x.beginPath(); x.ellipse(0, 0, rr(8, 15), rr(3, 6), 0, 0, 6.3); x.fill(); x.restore(); }
    }
    return wrap(c, true);
  }
  // one picture that holds every sign and road marking
  const AT = cv(1024, 2048), ax = AT.getContext('2d'), SG = {}; let ay = 0;
  function sign(name, h, bg, fn) { ax.save(); ax.beginPath(); ax.rect(0, ay, 1024, h); ax.clip(); ax.translate(0, ay); if (bg) { ax.fillStyle = bg; ax.fillRect(0, 0, 1024, h); } ax.textAlign = 'center'; ax.textBaseline = 'middle'; fn(ax, h); ax.restore(); SG[name] = [0, 1 - (ay + h - 1) / 2048, 1, 1 - (ay + 1) / 2048]; ay += h; }
  const JP = '"Yu Gothic","Meiryo","Hiragino Sans","Noto Sans JP",sans-serif', txt = (x, s, px, X, Y, c, w = 700) => { x.font = `${w} ${px}px ${JP}`; x.fillStyle = c; x.fillText(s, X, Y); };
  sign('flower', 150, '#f4f0e6', (x, h) => { x.strokeStyle = '#3d7a4a'; x.lineWidth = 8; x.strokeRect(8, 8, 1008, h - 16); for (let k = 0; k < 5; k++) { x.fillStyle = '#e2607c'; x.beginPath(); x.arc(150 + Math.cos(k * 1.2566) * 24, 75 + Math.sin(k * 1.2566) * 24, 18, 0, 6.3); x.fill(); } txt(x, '花屋 さくら', 86, 570, 80, '#2f5f3b'); });
  sign('cafe', 130, '#3a2417', (x, h) => txt(x, '喫茶 ダニ  CAFE', 78, 512, h / 2 + 4, '#f3d9a4'));
  sign('barber', 120, '#fbfbf7', (x, h) => txt(x, '理容 アサヒ', 80, 512, h / 2 + 4, '#1f3f7a'));
  sign('station', 120, '#ffffff', (x, h) => { txt(x, '桜町踏切  SAKURA CROSSING', 54, 512, h / 2 - 8, '#1c1c1c'); x.fillStyle = '#1f7a4a'; x.fillRect(0, h - 18, 1024, 18); });
  sign('shop', 110, '#b3352b', (x, h) => txt(x, 'たばこ・お菓子', 72, 512, h / 2 + 4, '#ffffff'));
  sign('train', 60, '#e9e2c8', (x, h) => { for (let i = 0; i < 4; i++) txt(x, 'D S A T', 34, 128 + i * 256, h / 2 + 2, '#1f6b48'); });
  sign('caution', 80, '#f3c21c', (x, h) => txt(x, '踏切注意', 60, 512, h / 2 + 4, '#111111', 900));
  sign('prison', 120, '#2b2f33', (x, h) => { x.fillStyle = '#e0b62c'; x.fillRect(0, 0, 1024, 8); x.fillRect(0, h - 8, 1024, 8); txt(x, 'LOS AZULES STATE PRISON', 68, 512, h / 2 + 4, '#f2f0e8', 800); });
  sign('police', 118, '#1f4fa8', (x, h) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, 1024, 7); x.fillRect(0, h - 7, 1024, 7); txt(x, '★ POLICE DEPARTMENT ★', 72, 512, h / 2 + 4, '#ffffff', 800); });
  sign('blockA', 110, '#d8d3c4', (x, h) => txt(x, 'A - BLOCK', 88, 512, h / 2 + 4, '#2b2f33', 800)); sign('blockB', 110, '#d8d3c4', (x, h) => txt(x, 'B - BLOCK', 88, 512, h / 2 + 4, '#2b2f33', 800));
  sign('stop', 170, null, (x, h) => { x.scale(1, 1); txt(x, '止まれ', 165, 512, h / 2 + 6, '#f2f2ee', 900); });
  sign('manhole', 60, null, (x) => { x.save(); x.scale(1024 / 60, 1); x.fillStyle = '#4a4b4d'; x.beginPath(); x.arc(30, 30, 29, 0, 6.3); x.fill(); x.strokeStyle = '#1d1e20'; x.lineWidth = 2; for (const r of [26, 18, 10]) { x.beginPath(); x.arc(30, 30, r, 0, 6.3); x.stroke(); } for (let k = 0; k < 12; k++) { x.beginPath(); x.moveTo(30, 30); x.lineTo(30 + Math.cos(k * 0.5236) * 26, 30 + Math.sin(k * 0.5236) * 26); x.stroke(); } x.restore(); });

  const std = (map, k, o) => new T.MeshStandardMaterial(Object.assign({ map: map.isTexture ? map : wrap(map), normalMap: k ? normalOf(map, k) : null, vertexColors: true, roughness: 0.85, metalness: 0 }, o));
  const card = (kind, o) => new T.MeshStandardMaterial(Object.assign({ map: cardTex(kind), alphaTest: 0.42, side: T.DoubleSide, vertexColors: true, roughness: 0.9, envMapIntensity: 0.7 }, o));
  const MT = {
    wood: std(TX.wood, 2.2), plaster: std(TX.plaster, 1.5, { roughness: 0.92 }), tile: std(TX.tile, 2.6, { roughness: 0.55, metalness: 0.1 }), stone: std(TX.stone, 2.6, { roughness: 0.95 }), block: std(TX.block, 2, { roughness: 0.95 }), brick: std(TX.brick, 1.6, { roughness: 0.35 }),
    asphalt: std(TX.asphalt, 1.6, { roughness: 0.93 }), pave: std(TX.pave, 1.6, { roughness: 0.85 }), dirt: std(TX.dirt, 1.6, { roughness: 1 }), grass: std(TX.grass, 1.6, { roughness: 1 }),
    paint: std(TX.plain, 0, { roughness: 0.5 }), metal: std(TX.plain, 0, { roughness: 0.35, metalness: 0.7 }), glass: std(TX.plain, 0, { roughness: 0.06, metalness: 0.55, envMapIntensity: 1.5 }), lit: std(TX.plain, 0, { roughness: 0.2, emissive: 0xffc070, emissiveIntensity: 0 }), glow: new T.MeshBasicMaterial({ vertexColors: true }), haze: new T.MeshBasicMaterial({ vertexColors: true }),
    leaf: card('leaf'), blossom: card('blossom', { emissive: 0x3a2229, emissiveIntensity: 0.5 }), tuft: card('tuft'),
    sign: new T.MeshStandardMaterial({ map: wrap(AT, true), alphaTest: 0.35, vertexColors: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }),
  };
  { const c = cv(64, 64), x = c.getContext('2d'); x.strokeStyle = '#fff'; x.lineWidth = 3; for (const s of [0, 32, 64, -32]) { x.beginPath(); x.moveTo(s, 0); x.lineTo(s + 64, 64); x.moveTo(s + 32, 0); x.lineTo(s - 32, 64); x.stroke(); } MT.fence = new T.MeshStandardMaterial({ map: wrap(c), alphaTest: 0.32, side: T.DoubleSide, vertexColors: true, roughness: 0.5, metalness: 0.4 }); }
  MT.grass.color.setRGB(0.66, 0.74, 0.5); MT.pave.color.setRGB(0.68, 0.66, 0.62); MT.dirt.color.setRGB(0.76, 0.71, 0.62); MT.asphalt.color.setRGB(0.62, 0.62, 0.64);
  MT.tuft.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 geometryNormal = normal;'); }; MT.tuft.customProgramCacheKey = () => 'tuft'; // lit from above on both sides
  const SIZE = { wood: 1.6, plaster: 4, tile: 2, stone: 3, block: 3.2, brick: 1.3, asphalt: 9, pave: 6.4, dirt: 4, grass: 3.5 };

  /* ---------- mesh builder ---------- */
  const rgb = {}; let bufs = {}, X = new T.Matrix4(); const L = new T.Matrix4(), v = new T.Vector3(), n3 = new T.Vector3(), eu = new T.Euler(), qu = new T.Quaternion(), va = new T.Vector3(), vb = new T.Vector3(), one = new T.Vector3(1, 1, 1), tc = new T.Color();
  const buf = (m) => bufs[m] || (bufs[m] = { p: [], n: [], u: [], c: [], i: [] });
  const at = (x, z, ry = 0, y = 0) => { X = new T.Matrix4().makeRotationY(ry); X.setPosition(x, y, z); };
  function poly(m, pts, uvs, col, normals, vary = 0.05) {
    const b = buf(m), o = b.p.length / 3, e = X.elements, w = pts.map((p) => [e[0] * p[0] + e[4] * p[1] + e[8] * p[2] + e[12], e[1] * p[0] + e[5] * p[1] + e[9] * p[2] + e[13], e[2] * p[0] + e[6] * p[1] + e[10] * p[2] + e[14]]), C = rgb[col] || (tc.set(col), rgb[col] = [tc.r, tc.g, tc.b]), k = 1 - rnd() * vary; let N = null;
    if (!normals) { const ax = w[1][0] - w[0][0], ay = w[1][1] - w[0][1], az = w[1][2] - w[0][2], bx2 = w[2][0] - w[0][0], by = w[2][1] - w[0][1], bz = w[2][2] - w[0][2], nx = ay * bz - az * by, ny = az * bx2 - ax * bz, nz = ax * by - ay * bx2, l = Math.hypot(nx, ny, nz) || 1; N = [nx / l, ny / l, nz / l]; }
    for (let i = 0; i < w.length; i++) { const p = w[i]; b.p.push(p[0], p[1], p[2]); if (normals) { v.set(normals[i][0], normals[i][1], normals[i][2]).transformDirection(X); b.n.push(v.x, v.y, v.z); } else b.n.push(N[0], N[1], N[2]); b.u.push(uvs[i][0], uvs[i][1]); b.c.push(C[0] * k, C[1] * k, C[2] * k); }
    for (let i = 2; i < w.length; i++) b.i.push(o, o + i - 1, o + i);
  }
  const F = [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]];
  function bx(m, x, y, z, w, h, d, col, rx = 0, ry = 0, rz = 0) { // box, uv in metres
    const S = [w, h, d], s = SIZE[m] || 1, keep = X; L.compose(v.set(x, y, z), qu.setFromEuler(eu.set(rx, ry, rz, 'YXZ')), one); X = keep.clone().multiply(L); const ou = rnd();
    for (const [n, a, b] of F) { const la = Math.abs(a[0]) * w + Math.abs(a[2]) * d, lb = Math.abs(b[1]) * h + Math.abs(b[2]) * d; poly(m, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [0, 1, 2].map((k) => (n[k] + a[k] * i + b[k] * j) * 0.5 * S[k])), [[0, 0], [la / s, 0], [la / s, lb / s], [0, lb / s]].map(([p, q]) => [p + ou, q]), col); }
    X = keep;
  }
  function tube(m, a, b, r0, r1, col, n = 7, cap = false) {
    const d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length(); d.normalize(); const u = new T.Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(), w = new T.Vector3().crossVectors(d, u);
    const ring = (k) => { const t = (k / n) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); return [u.x * c + w.x * s, u.y * c + w.y * s, u.z * c + w.z * s]; };
    for (let k = 0; k < n; k++) { const p = ring(k), q = ring(k + 1), P = (o, r, e) => [o[0] + e[0] * r, o[1] + e[1] * r, o[2] + e[2] * r]; poly(m, [P(a, r0, p), P(a, r0, q), P(b, r1, q), P(b, r1, p)], [[k / n, 0], [(k + 1) / n, 0], [(k + 1) / n, len / 2], [k / n, len / 2]], col, [p, q, q, p], 0); if (cap) poly(m, [b, P(b, r1, p), P(b, r1, q)], [[0, 0], [1, 0], [0, 1]], col, null, 0); }
  }
  function ball(m, x, y, z, r, col, sy = 1, n = 8) { const P = (i, j) => { const t = (i / n) * Math.PI * 2, f = (j / 5) * Math.PI; return [Math.sin(f) * Math.cos(t), Math.cos(f), Math.sin(f) * Math.sin(t)]; }; for (let j = 0; j < 5; j++) for (let i = 0; i < n; i++) { const q = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]; poly(m, q.map((e) => [x + e[0] * r, y + e[1] * r * sy, z + e[2] * r]), [[0, 0], [1, 0], [1, 1], [0, 1]], col, q, 0); } }
  function flat(m, x0, z0, x1, z1, y, col, y2 = y) { const s = SIZE[m] || 1; poly(m, [[x0, y2, z1], [x1, y2, z1], [x1, y, z0], [x0, y, z0]], [[x0 / s, -z1 / s], [x1 / s, -z1 / s], [x1 / s, -z0 / s], [x0 / s, -z0 / s]], col, null, 0); }
  function sgn(name, x, y, z, w, h, ry = 0, rx = 0, col = '#ffffff') { const s = SG[name], keep = X; L.compose(v.set(x, y, z), qu.setFromEuler(eu.set(rx, ry, 0, 'YXZ')), one); X = keep.clone().multiply(L); poly('sign', [[-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0]], [[s[0], s[1]], [s[2], s[1]], [s[2], s[3]], [s[0], s[3]]], col, null, 0); X = keep; }
  function leaves(m, cx, cy, cz, r, n, size, cols, sy = 0.8) {
    const a = new T.Vector3(), b = new T.Vector3(), q = new T.Vector3();
    for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + 0.5) / n, k = Math.sqrt(1 - y * y), t = i * 2.39996 + rnd(); q.set(Math.cos(t) * k, y, Math.sin(t) * k); a.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(); b.crossVectors(a, q).normalize(); a.crossVectors(b, q).addScaledVector(q, rr(-0.6, 0.6)).normalize(); const R = r * rr(0.55, 1), s = size * rr(0.75, 1.25), c = [cx + q.x * R, cy + q.y * R * sy, cz + q.z * R], N = [q.x, q.y * 0.8 + 0.35, q.z];
      poly(m, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i2, j]) => [c[0] + (a.x * i2 + b.x * j) * s, c[1] + (a.y * i2 + b.y * j) * s, c[2] + (a.z * i2 + b.z * j) * s]), [[0, 0], [1, 0], [1, 1], [0, 1]], pk(cols), [N, N, N, N], 0.12); }
  }
  const solid = (x, z, w, d, h) => ctx.addCollider(x, z, w, d, h);

  /* ---------- plants ---------- */
  const PINK = ['#ffe3ea', '#ffd3df', '#fff0f3', '#f9c6d5'], GREEN = ['#5d8a3c', '#6f9a45', '#4c7634', '#86a84e'], DARK = ['#3f6331', '#4a7038', '#35562b'];
  function tree(x, z, kind = 'sakura', s = 1, y = 0) {
    at(x, z, rnd() * 6.3, y); const m = kind === 'sakura' ? 'blossom' : 'leaf', cols = kind === 'sakura' ? PINK : kind === 'pine' ? DARK : GREEN, bark = kind === 'pine' ? '#7a5236' : '#5a463c', h = (kind === 'pine' ? 3.6 : 1.9) * s;
    tube('wood', [0, -0.2, 0], [0.15 * s, h, 0], 0.24 * s, 0.17 * s, bark, 8);
    for (let k = 0; k < 6; k++) { const a = k * 1.05 + rnd() * 0.5, r = rr(1.3, 2.1) * s, e = [0.15 * s + Math.cos(a) * r, h + rr(0.7, 1.7) * s, Math.sin(a) * r]; tube('wood', [0.15 * s, h - 0.15, 0], e, 0.11 * s, 0.045 * s, bark, 5); leaves(m, e[0], e[1] + 0.25 * s, e[2], 1.2 * s, kind === 'sakura' ? 26 : 20, 0.62 * s, cols, kind === 'pine' ? 0.4 : 0.75); }
    leaves(m, 0.15 * s, h + 2 * s, 0, 1.4 * s, 26, 0.66 * s, cols);
    if (kind === 'orange') for (let k = 0; k < 34; k++) { const a = rnd() * 6.3, r = rr(1.3, 2.7) * s; ball('paint', Math.cos(a) * r, h + rr(0.1, 2.6) * s, Math.sin(a) * r, 0.12, '#f28a1c', 1, 4); }
    solid(x, z, 0.6, 0.6, y + 3);
  }
  function pot(x, y, z, s = 1) { const c = pk(['#b5623c', '#a9552f', '#2f5f8f', '#e6dfd0', '#5f8f6a', '#c98a5a']); tube('paint', [x, y, z], [x, y + 0.3 * s, z], 0.13 * s, 0.19 * s, c, 6); leaves('leaf', x, y + 0.46 * s, z, 0.2 * s, 6, 0.17 * s, GREEN, 1); const f = pk(['#e23b3b', '#ff7fa5', '#ffffff', '#ffcf3b', null]); if (f) leaves('blossom', x, y + 0.62 * s, z, 0.17 * s, 4, 0.13 * s, [f], 1); }
  function tufts(x0, z0, x1, z1, n, cols = GREEN, h = 0.4, y = 0) { X.identity(); for (let i = 0; i < n; i++) { const x = rr(x0, x1), z = rr(z0, z1), a = rnd() * 3.14, s = h * rr(0.6, 1.3), c = Math.cos(a) * s, d = Math.sin(a) * s; poly('tuft', [[x - c, y - 0.03, z - d], [x + c, y - 0.03, z + d], [x + c, y + s, z + d], [x - c, y + s, z - d]], [[0, 0], [1, 0], [1, 1], [0, 1]], pk(cols), [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]], 0.15); } }

  /* ---------- houses: front faces local +z ---------- */
  function roof(w, d, y, rise, over, col = '#5b6470') {
    const half = d / 2 + over, a = Math.atan2(rise, d / 2), t = rise / (d / 2), len = half / Math.cos(a);
    for (const s of [1, -1]) { bx('tile', 0, y + rise - t * half / 2 + 0.08, s * half / 2, w + over * 1.4, 0.14, len, col, s * a); tube('metal', [-w / 2 - over * 0.7, y - t * over - 0.04, s * half], [w / 2 + over * 0.7, y - t * over - 0.04, s * half], 0.07, 0.07, '#6b5a4c', 6); }
    bx('tile', 0, y + rise + 0.14, 0, w + over * 1.5, 0.26, 0.34, col); for (const s of [-1, 1]) { ball('tile', s * (w / 2 + over * 0.72), y + rise + 0.2, 0, 0.24, col, 1.2); poly('plaster', s > 0 ? [[w / 2, y, d / 2], [w / 2, y, -d / 2], [w / 2, y + rise, 0]] : [[-w / 2, y, -d / 2], [-w / 2, y, d / 2], [-w / 2, y + rise, 0]], [[0, 0], [2, 0], [1, 1]], '#d9cfb8'); }
  }
  function pane(x, y, z, w, h, frame = '#4a3021', bars = 3) { // window or sliding door on the front face
    bx('wood', x, y, z, w + 0.16, h + 0.16, 0.1, frame); bx(rnd() < 0.45 ? 'lit' : 'glass', x, y, z + 0.05, w, h, 0.05, '#33424c'); for (let i = 0; i <= bars; i++) bx('wood', x - w / 2 + (i * w) / bars, y, z + 0.09, 0.05, h, 0.05, frame); bx('wood', x, y, z + 0.09, w, 0.05, 0.05, frame);
  }
  function rail(x, y, z, w, col, h = 0.95) { bx('metal', x, y + h, z, w, 0.06, 0.06, col); bx('metal', x, y + 0.08, z, w, 0.05, 0.05, col); for (let i = 0; i <= w / 0.2; i++) bx('metal', x - w / 2 + i * 0.2, y + h / 2, z, 0.03, h, 0.03, col); }
  function laundry(x, y, z, w) { tube('metal', [x - w / 2, y + 1.7, z], [x + w / 2, y + 1.7, z], 0.02, 0.02, '#cfd4d8', 5); let p = x - w / 2 + 0.35; while (p < x + w / 2 - 0.3) { const c = pk(['#ffffff', '#f2f4f7', '#a9c8e8', '#3f6fa8', '#f3d27a', '#e9a3a3', '#cfe3d2']), q = rnd() < 0.4; bx('plaster', p, y + 1.7 - (q ? 0.55 : 0.33), z, q ? 0.75 : 0.42, q ? 1.1 : 0.62, 0.05, c); if (!q) bx('plaster', p, y + 1.58, z, 0.72, 0.2, 0.05, c); p += q ? 0.95 : 0.8; } }
  function aircon(x, y, z) { bx('paint', x, y, z, 0.8, 0.58, 0.32, '#e4e2da'); tube('metal', [x - 0.12, y, z + 0.14], [x - 0.12, y, z + 0.175], 0.22, 0.22, '#3b3d40', 10, true); }
  function shelf(x, z, w) { for (let r = 0; r < 3; r++) { bx('wood', x, 0.3 + r * 0.32, z + 0.5 - r * 0.34, w, 0.05, 0.34, '#8a6a48'); for (const s of [-1, 1]) bx('wood', x + s * (w / 2 - 0.08), (0.3 + r * 0.32) / 2, z + 0.5 - r * 0.34, 0.06, 0.3 + r * 0.32, 0.28, '#6f5238'); for (let i = 0; i < w / 0.42 - 0.5; i++) pot(x - w / 2 + 0.25 + i * 0.42, 0.33 + r * 0.32, z + 0.5 - r * 0.34, rr(0.7, 1)); } }
  function house(x, z, w, d, ry, o = {}) {
    at(x, z, ry); const old = o.old, wall = o.wall || (old ? '#6d4a34' : pk(['#d8cfb4', '#b9c9ae', '#cfc4b0', '#e2dccb', '#c7b48f'])), tim = old ? '#3d291d' : '#6a5a4a', H = 5.7, f = d / 2, m = old ? 'wood' : 'plaster';
    bx('stone', 0, 0.2, 0, w + 0.2, 0.4, d + 0.2, '#8d897f'); bx(m, 0, 1.6, 0, w, 2.6, d, wall); bx('plaster', 0, 4.35, 0, w, 2.9, d, old ? '#e0d6bd' : wall);
    for (const y of [0.45, 2.95, 5.65]) bx('wood', 0, y, 0, w + 0.12, 0.16, d + 0.12, tim); for (let i = 0; i <= 4; i++) bx('wood', -w / 2 + (i * w) / 4, 3, f, 0.15, 5.4, 0.14, tim); for (const s of [-1, 1]) for (let i = 0; i <= 3; i++) bx('wood', s * w / 2, 3, -f + (i * d) / 3, 0.14, 5.4, 0.15, tim);
    pane(-w / 4, 1.5, f + 0.03, w / 2 - 0.9, 2, tim, 5); pane(w / 4, 1.45, f + 0.03, w / 2 - 1.4, 2.1, tim, 4); for (const s of [-1, 1]) pane(s * w / 4, 4.4, f + 0.03, w / 2 - 1.3, 1.35, tim, 3);
    for (const s of [-1, 1]) { const k = X; X = X.clone().multiply(new T.Matrix4().makeRotationY(s * Math.PI / 2)); pane(0, 4.4, w / 2 + 0.03, 2, 1.1, tim, 2); aircon(rr(-2, 2), 0.75, w / 2 + 0.3); X = k; }
    bx('tile', 0, 3.05, f + 0.62, w + 0.8, 0.12, 1.45, '#59626d', 0.34); roof(w, d, H, 1.9, 0.85, o.roof); // lower roof + main roof
    if (o.balcony !== false) { bx('wood', w / 4, 3.42, f + 0.75, w / 2 - 0.4, 0.12, 1.2, tim); rail(w / 4, 3.45, f + 1.32, w / 2 - 0.4, old ? '#4a3021' : '#4f8f78'); if (rnd() < 0.7) laundry(w / 4, 3.6, f + 0.9, w / 2 - 0.7); }
    tube('metal', [w / 2 + 0.06, 0.2, f + 0.1], [w / 2 + 0.06, 5.5, f + 0.1], 0.05, 0.05, '#6b5a4c', 6); bx('metal', -w / 2 + 0.6, 1.5, f + 0.12, 0.3, 0.42, 0.14, '#9aa0a3'); tube('metal', [0.8, 7.4, 0], [0.8, 9.1, 0], 0.03, 0.03, '#555b60', 5); for (let i = 0; i < 4; i++) bx('metal', 0.8, 8.4 + i * 0.18, 0, 1.1 - i * 0.18, 0.025, 0.025, '#555b60');
    if (o.plants !== false) { if (rnd() < 0.5 || o.shelf) shelf(-w / 4, f + 0.35, w / 2 - 1); else for (let i = 0; i < 6; i++) pot(-w / 2 + 0.6 + i * 0.55, 0, f + rr(0.35, 0.6), rr(0.9, 1.4)); }
    if (o.sign) sgn(o.sign, 0, 3.75, f + 0.2, w * 0.62, w * 0.62 * 0.12);
    const side = Math.abs(Math.sin(ry)) > 0.5; solid(x, z, side ? d : w, side ? w : d, 7.6);
  }
  function wallRun(x0, z0, x1, z1, h, m = 'stone', col = '#a39c8c') { X.identity(); const w = Math.max(0.4, x1 - x0), d = Math.max(0.4, z1 - z0); bx(m, (x0 + x1) / 2, h / 2, (z0 + z1) / 2, w, h, d, col); bx('plaster', (x0 + x1) / 2, h + 0.05, (z0 + z1) / 2, w + 0.1, 0.12, d + 0.1, '#b9b3a6'); solid((x0 + x1) / 2, (z0 + z1) / 2, w, d, h); }

  /* ---------- ground ---------- */
  X.identity();
  flat('grass', X0 + 4, Z0 - 70, X1 + 60, QZ - 8, 0, '#6f9147'); flat('asphalt', 303, AZ - 4, SX - 4, AZ + 4, 0.03, '#8c8d8f'); flat('asphalt', SX - 4, Z0 - 20, SX + 4, QZ - 8, 0.032, '#8c8d8f'); flat('asphalt', SX - 4, QZ - 8, SX + 4, QZ, 0.032, '#8c8d8f', QY + 0.03);
  flat('pave', SX + 4, LZ - 1.8, X1 - 14, LZ + 1.8, 0.035, '#a9a59b'); flat('dirt', SX - 26, Z0, SX - 4, AZ - 4, 0.02, '#b9a585'); flat('dirt', SX + 4, Z0, SX + 26, RZ - 5, 0.02, '#b9a585'); flat('dirt', SX - 26, AZ + 4, SX - 4, QZ - 8, 0.02, '#b9a585'); flat('dirt', SX + 4, RZ + 5, SX + 26, QZ - 8, 0.02, '#b9a585');
  flat('grass', QX, QZ - 8, SX - 4, QZ, 0, '#6f9147', QY); flat('grass', SX + 4, QZ - 8, X1 + 6, QZ, 0, '#6f9147', QY); flat('pave', QX, QZ, X1 + 6, EDGE, QY, '#cbc3b1');
  bx('plaster', (QX + X1 + 6) / 2, QY - 2.02, EDGE + 0.15, X1 + 6 - QX, 4, 0.7, '#8e8b84'); bx('plaster', QX, QY - 2.02, (QZ + EDGE) / 2, 0.5, 4, EDGE - QZ, '#8e8b84');
  for (const s of [-1, 1]) { for (let z = Z0 + 4; z < QZ - 10; z += 1) if (Math.abs(z - RZ) > 6 && !(s < 0 && Math.abs(z - AZ) < 5) && !(s > 0 && Math.abs(z - LZ) < 3)) flat('paint', SX + s * 3.55 - 0.07, z, SX + s * 3.55 + 0.07, z + 1.01, 0.045, '#e9e8e2'); for (let x = 306; x < SX - 6; x += 4) flat('paint', x, AZ + s * 3.6 - 0.07, x + 4, AZ + s * 3.6 + 0.07, 0.045, '#e9e8e2'); }
  for (const s of [-1, 1]) { flat('paint', SX - 3.4, RZ + s * 7 - 0.2, SX + 3.4, RZ + s * 7 + 0.2, 0.046, '#f0efe9'); sgn('stop', SX, 0.05, RZ + s * 10.2, 5.4, 3.2, s > 0 ? 0 : Math.PI, -Math.PI / 2); }
  for (const [x, z] of [[SX + 1, 290], [SX - 1.2, 236], [SX + 0.6, 180], [560, LZ], [604, LZ], [500, AZ]]) sgn('manhole', x, 0.055, z, 1, 1, 0, -Math.PI / 2);

  /* ---------- houses and shops ---------- */
  const E = Math.PI / 2, W = -Math.PI / 2;
  house(517.5, 158, 12, 10, E, { old: true }); house(517.5, 173, 12, 10, E); house(517.5, 188, 12, 10, E, { old: true, shelf: true }); house(517.5, 205, 13, 10, E, { sign: 'shop', balcony: false });
  house(542.5, 160, 12, 10, W); house(542.5, 175, 12, 10, W, { old: true, shelf: true }); house(542.5, 191, 12, 10, W, { old: true });
  house(568, 191, 13, 10, 0); house(592, 190, 12, 10, 0, { old: true, shelf: true }); house(616, 191, 13, 10, 0); house(640, 190, 12, 10, 0, { old: true });
  house(574, 215, 13, 10, Math.PI, { old: true }); house(612, 216, 13, 10, Math.PI);
  house(517.5, 300, 11, 10, E, { sign: 'barber', balcony: false }); house(542.5, 281, 13, 10, W, { old: true, shelf: true }); house(542.5, 298, 12, 10, W, { old: true });
  house(517.5, 281, 15, 10, E, { old: true, sign: 'cafe', balcony: false, shelf: true });
  at(524.2, 295.4); tube('paint', [0, 1.1, 0], [0, 2.5, 0], 0.16, 0.16, '#f6f6f6', 10, true); for (let i = 0; i < 6; i++) tube('paint', [0, 1.15 + i * 0.22, 0], [0, 1.24 + i * 0.22, 0], 0.167, 0.167, i % 2 ? '#2457b0' : '#d03030', 10); ball('glow', 0, 2.66, 0, 0.18, '#fff6e6');
  { // three storey flats with the flower shop, right beside the crossing
    at(543.5, 240, W); const w = 24, d = 12, f = 6, c = '#d9ccaa';
    bx('brick', 0, 1.7, 0, w, 3.4, d, '#d8c9a4'); bx('plaster', 0, 6.7, 0, w, 6.6, d, c); bx('plaster', 0, 10.1, 0, w + 0.8, 0.4, d + 0.8, '#c4b896'); solid(543.5, 240, d, w, 10.3);
    for (let r = 0; r < 2; r++) { const y = 3.5 + r * 3.2; bx('plaster', 0, y, f + 0.8, w, 0.25, 1.8, '#cdbf9c'); bx('plaster', 0, y + 0.5, f + 1.65, w, 0.8, 0.14, c); tube('metal', [-w / 2, y + 1.1, f + 1.65], [w / 2, y + 1.1, f + 1.65], 0.035, 0.035, '#e8e6df', 6); for (let i = 0; i < 4; i++) { const x = -9 + i * 6; pane(x, y + 1.35, f + 0.04, 3.4, 2.1, '#5b6066', 4); bx('plaster', x + 3, y + 1.5, f + 0.85, 0.14, 2.8, 1.7, '#cdbf9c'); if ((i + r) % 2) laundry(x, y + 0.65, f + 1.2, 4.2); else for (let k = 0; k < 4; k++) pot(x - 1.4 + k * 0.7, y + 0.9, f + 1.62, 0.7); aircon(x + 2.2, y + 0.45, f + 0.4); } }
    for (let i = 0; i < 26; i++) { bx('plaster', -10.6 + i * 0.5, 3.0, f + 1.05, 0.5, 0.05, 2.1, i % 2 ? '#3f8a5a' : '#f7f4ea', 0.5); bx('plaster', -10.6 + i * 0.5, 2.38, f + 1.97, 0.5, 0.3, 0.04, i % 2 ? '#3f8a5a' : '#f7f4ea'); }
    sgn('flower', -4.4, 3.98, f + 1.76, 5.4, 0.8); bx('glass', -4.4, 1.4, f + 0.05, 11, 2.3, 0.08, '#2c3a40'); for (let i = 0; i < 5; i++) bx('metal', -9.9 + i * 2.75, 1.4, f + 0.1, 0.08, 2.4, 0.08, '#4b4f52'); shelf(-7.6, f + 0.5, 4.2); shelf(-1.6, f + 0.5, 4.2); for (let i = 0; i < 9; i++) pot(-9.8 + i * 1.3, 0, f + 1.6, rr(1, 1.7));
    pane(5, 1.4, f + 0.04, 3, 2.2, '#5b6066', 2); for (let i = 0; i < 6; i++) { bx('metal', 8.6 + (i % 3) * 0.6, 1.3 + (i > 2 ? 0.75 : 0), f + 0.15, 0.45, 0.6, 0.2, '#8e979c'); tube('paint', [8.6 + (i % 3) * 0.6, 1.4 + (i > 2 ? 0.75 : 0), f + 0.25], [8.6 + (i % 3) * 0.6, 1.4 + (i > 2 ? 0.75 : 0), f + 0.29], 0.13, 0.13, '#f1f1ee', 9, true); }
  }
  // vending machines, post box, chalk board, bins
  at(524.6, 209.5, E); for (const [i, c] of [[0, '#d5322d'], [1, '#2a63b8']]) { bx('paint', i * 1.15 - 3.2, 0.95, 0, 1.05, 1.9, 0.75, c); bx('glow', i * 1.15 - 3.2, 1.35, 0.385, 0.85, 0.85, 0.02, '#dfeaf2'); for (let k = 0; k < 15; k++) tube('paint', [i * 1.15 - 3.52 + (k % 5) * 0.16, 1.05 + ((k / 5) | 0) * 0.27, 0.41], [i * 1.15 - 3.52 + (k % 5) * 0.16, 1.22 + ((k / 5) | 0) * 0.27, 0.41], 0.05, 0.05, pk(['#d13b2a', '#2f7d4a', '#e0a51c', '#23508f', '#f1f1f1']), 6); }
  solid(524.6, 212.2, 0.8, 2.4, 2); at(525.2, 288.8, E); tube('paint', [0, 0, 0], [0, 1.25, 0], 0.26, 0.26, '#cf2a20', 12, true); ball('paint', 0, 1.27, 0, 0.29, '#cf2a20', 0.5, 12); bx('paint', 0, 1, 0.25, 0.3, 0.05, 0.05, '#1c1c1c'); solid(525.2, 288.8, 0.6, 0.6, 1.4);
  at(524.4, 276.6, E + 0.3); bx('wood', 0, 0.6, 0, 0.7, 1.1, 0.06, '#7a5a3c', -0.15); bx('paint', 0, 0.65, 0.05, 0.58, 0.85, 0.03, '#1f3a2c', -0.15);

  /* ---------- walls, gardens, field ---------- */
  wallRun(551, 204.2, 566, 204.6, 1.1, 'block', '#a9a598'); wallRun(583, 204.2, 604, 204.6, 1.5); wallRun(621, 204.2, 656, 204.6, 1.3); wallRun(551, 199.2, 560, 199.6, 1.2); wallRun(576, 199.2, 584.5, 199.6, 1.1, 'block', '#a9a598'); wallRun(600, 199.2, 608, 199.6, 1.4);
  wallRun(504, 228, 524, 228.4, 1.0); wallRun(504, 252, 524, 252.4, 1.0); wallRun(503.6, 228, 504, 252.4, 1.0);
  tree(514, 240, 'sakura', 1.7); tree(507, 232, 'green', 1); tree(592, 211, 'orange', 1.15); tree(598, 220, 'green', 1.1); tree(628, 212, 'orange', 1); tree(585, 222, 'sakura', 1.3); tree(556, 214, 'sakura', 1.25); tree(580, 183, 'sakura', 1.3); tree(604, 183, 'green', 1.2); tree(628, 184, 'sakura', 1.5); tree(652, 208, 'sakura', 1.6); tree(505, 181, 'sakura', 1.4); tree(505, 212, 'green', 1.2);
  tree(509, 292, 'green', 1.2); tree(552, 290, 'sakura', 1.5); for (let x = 466; x < 668; x += 17) if (Math.abs(x - SX) > 8) tree(x + rr(-2, 2), QZ + 3.2, (x / 17 | 0) % 3 ? 'sakura' : 'pine', rr(1.35, 1.7), QY);
  X.identity(); for (let i = 0; i < 14; i++) { const x = 326 + i * 13; if (x < 500) tree(x, AZ + (i % 2 ? 9 : -9), i % 3 ? 'sakura' : 'green', rr(1.2, 1.6)); }
  flat('dirt', 560, 230, 664, 252, 0.02, '#8f7a52'); tufts(560, 230, 664, 252, 620, ['#e8d23a', '#d6c433', '#9db04a', '#f2de56'], 0.62); tufts(584, 205, 603, 226, 130); tufts(504.5, 229, 523, 251, 110); tufts(536, 268, 668, 274, 90); tufts(440, 268, 508, 300, 170); tufts(560, 276, 668, 305, 240); tufts(536, 251.5, 664, 256, 130); tufts(320, 229, 500, 240, 130); tufts(320, 205, 500, 215, 130);

  /* ---------- forest hills at the back and the two tunnels ---------- */
  function mound(x, z, rx, rz, h, trees, col = '#6b8445') { X.identity(); const P = (i, j) => { const a = (i / 14) * 6.2832, r = j / 5, k = Math.cos(r * Math.PI / 2); return [x + Math.cos(a) * rx * r, h * k * (0.9 + 0.1 * Math.sin(a * 3)) - 0.3, z + Math.sin(a) * rz * r]; }; for (let j = 0; j < 5; j++) for (let i = 0; i < 14; i++) { const q = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]; poly('grass', q, q.map((p) => [p[0] / 3.5, (p[2] + p[1]) / 3.5]), col, q.map((p) => { v.set((p[0] - x) / rx, 0.8, (p[2] - z) / rz).normalize(); return [v.x, v.y, v.z]; }), 0.05); }
    for (let i = 0; i < trees; i++) { const a = rnd() * 6.3, r = Math.sqrt(rnd()) * 0.93, y = h * Math.cos(r * Math.PI / 2), s = rr(2.2, 3.6), p = rnd() < 0.2; leaves(p ? 'blossom' : 'leaf', x + Math.cos(a) * rx * r, y + s * 0.75, z + Math.sin(a) * rz * r, s, 15, s * 0.62, p ? PINK : pk([GREEN, DARK, ['#93a94e', '#7d9a46']]), 0.9); } }
  mound(478, 128, 62, 30, 24, 85); mound(560, 112, 70, 34, 34, 110); mound(640, 130, 56, 36, 26, 80); mound(690, 215, 26, 34, 18, 34); 
  for (const [x, s] of [[392, 1], [694, -1]]) { mound(x - s * 14, RZ, 26, 15, 13, 22); X.identity(); bx('stone', x + s * 9, 3.4, RZ - 4.4, 3.4, 6.8, 3.2, '#8f897d'); bx('stone', x + s * 9, 3.4, RZ + 4.4, 3.4, 6.8, 3.2, '#8f897d'); bx('stone', x + s * 9, 7.2, RZ, 3.4, 2.2, 12, '#8f897d'); bx('paint', x + s * 7.6, 3, RZ, 0.2, 6.2, 5.8, '#050505'); solid(x - s * 6, RZ, 32, 26, 12); }
  solid(478, 130, 90, 34, 20); solid(585, 125, 130, 42, 20); solid(688, 215, 30, 60, 16);

  /* ---------- railway ---------- */
  X.identity(); flat('dirt', 400, RZ - 3.2, 686, RZ + 3.2, 0.04, '#8b8378'); for (let x = 402; x < 685; x += 1.1) if (Math.abs(x - SX) > 4.6) bx('wood', x, 0.07, RZ, 0.26, 0.12, 2.5, '#5a4636'); for (const s of [-1, 1]) { bx('metal', 543, 0.17, RZ + s * 0.72, 286, 0.14, 0.09, '#8a6a55'); }
  flat('paint', SX - 4.4, RZ - 2.6, SX + 4.4, RZ + 2.6, 0.13, '#77726a'); flat('paint', SX - 4.4, RZ - 5.4, SX + 4.4, RZ - 2.6, 0.03, '#85868a', 0.13); flat('paint', SX - 4.4, RZ + 2.6, SX + 4.4, RZ + 5.4, 0.13, '#85868a', 0.03);
  for (const s of [-1, 1]) for (const [a, b] of [[410, SX - 6.4], [SX + 6.4, 676]]) { const z = RZ + s * 5.2; for (let x = a; x <= b; x += 2.4) bx('paint', x, 0.55, z, 0.12, 1.1, 0.12, '#eeece4'); for (const y of [0.45, 0.95]) bx('paint', (a + b) / 2, y, z, b - a, 0.09, 0.07, '#eeece4'); solid((a + b) / 2, z, b - a, 0.3, 1.1); }
  const stripes = (x, y0, y1, z, r) => { const n = Math.round((y1 - y0) / 0.3); for (let i = 0; i < n; i++) tube('paint', [x, y0 + i * 0.3, z], [x, y0 + (i + 1) * 0.3, z], r, r, i % 2 ? '#18181a' : '#f2c119', 8, i === n - 1); };
  const lampA = new T.MeshBasicMaterial({ color: 0x300505 }), lampB = new T.MeshBasicMaterial({ color: 0x300505 }), movers = [], group = new T.Group(); group.name = 'sakura-town';
  const lampGeo = new T.CylinderGeometry(0.2, 0.2, 0.06, 14).rotateX(Math.PI / 2);
  for (const s of [-1, 1]) { const x = SX - s * 5.2, z = RZ + s * 5.2, r = s > 0 ? 0 : Math.PI; at(x, z, r); stripes(0, 0, 3.9, 0, 0.09); for (const q of [-1, 1]) for (let i = -3; i <= 2; i++) bx('paint', (i + 0.5) * 0.28 * Math.SQRT1_2, 3.75 + q * (i + 0.5) * 0.28 * Math.SQRT1_2, 0.12 + q * 0.02, 0.28, 0.2, 0.04, i % 2 ? '#18181a' : '#f2c119', 0, 0, q * Math.PI / 4); bx('paint', 0, 2.75, 0.08, 1.25, 0.12, 0.12, '#18181a');
    for (const q of [-1, 1]) { tube('paint', [q * 0.42, 2.75, 0.05], [q * 0.42, 2.75, 0.2], 0.3, 0.3, '#18181a', 14, true); const l = new T.Mesh(lampGeo, q > 0 ? lampA : lampB); l.position.set(x + Math.cos(r) * q * 0.42, 2.75, z + Math.cos(r) * 0.24); group.add(l); }
    bx('paint', -0.75, 0.65, 0, 0.8, 1.3, 0.6, '#f2c119'); bx('paint', -0.75, 0.2, 0.01, 0.82, 0.26, 0.62, '#18181a'); sgn('caution', 0, 2.05, 0.16, 1.7, 0.42); sgn('station', -2.4, 1.6, 0.05, 2.4, 0.5); for (const q of [-3.4, -1.45]) tube('metal', [q, 0, 0], [q, 1.9, 0], 0.04, 0.04, '#8c9296', 6); solid(x - Math.cos(r) * 0.6, z, 1.2, 0.7, 2); }
  X.identity();

  /* ---------- poles, wires, lamps ---------- */
  const wires = [], polesA = [], polesB = [];
  function pole(x, z, dir, list) { at(x, z); tube('plaster', [0, 0, 0], [0, 9.2, 0], 0.19, 0.13, '#a9a59c', 9); stripes(0, 0.4, 1.6, 0, 0.2); for (const y of [8.7, 8]) bx('metal', 0, y, 0, dir ? 0.1 : 1.9, 0.1, dir ? 1.9 : 0.1, '#8c9296'); tube('metal', [0.42, 6.9, 0], [0.42, 7.7, 0], 0.24, 0.24, '#9ba1a4', 9, true); for (const o of [-0.85, 0, 0.85]) for (const y of [8.85, 8.15]) tube('paint', [dir ? 0 : o, y - 0.08, dir ? o : 0], [dir ? 0 : o, y + 0.05, dir ? o : 0], 0.05, 0.05, '#e9e9e4', 6); list.push([x, z, dir]); solid(x, z, 0.45, 0.45, 9);
    const nx = dir ? 0 : x < SX ? 1 : -1, nz = dir ? (z < AZ ? 1 : -1) : 0; bx('metal', nx * 0.8, 6.95, nz * 0.8, nx ? 1.6 : 0.07, 0.07, nz ? 1.6 : 0.07, '#8c9296'); bx('glow', nx * 1.55, 6.88, nz * 1.55, 0.5, 0.08, 0.5, '#fff1cf'); ctx.lampSpots.push({ x, z, nx, nz, town: true }); }
  for (let z = 152; z < 312; z += 19) pole(z % 2 ? SX + 5.1 : SX + 5.1, Math.abs(z - RZ) < 8 ? z + 11 : z, 0, polesA); for (let x = 316; x < 520; x += 25) pole(x, AZ - 5.6, 1, polesB);
  function span(a, b, o, y, sag = 0.7) { const p = (l) => [l[0] + (l[2] ? 0 : o), y, l[1] + (l[2] ? o : 0)], A = p(a), B = p(b); for (let i = 0; i < 9; i++) for (const k of [i, i + 1]) { const t = k / 9; wires.push(A[0] + (B[0] - A[0]) * t, y - sag * 4 * t * (1 - t), A[2] + (B[2] - A[2]) * t); } }
  for (const l of [polesA, polesB]) for (let i = 1; i < l.length; i++) { for (const o of [-0.85, 0, 0.85]) { span(l[i - 1], l[i], o, 8.9); span(l[i - 1], l[i], o, 8.2, 0.9); } }
  for (const [x, z] of [[523, 158], [523, 173], [523, 188], [523, 205], [523, 281], [523, 300], [548, 281]]) { let b = polesA[0]; for (const q of polesA) if (Math.abs(q[1] - z) < Math.abs(b[1] - z)) b = q; span(b, [x, z, 0], 0, 7.2, 0.5); }
  span(polesA[4], polesB[polesB.length - 1], 0, 8.5, 1);

  /* ---------- harbour ---------- */
  X.identity(); for (let x = QX + 1; x < X1 + 5; x += 1.2) bx('paint', x, QY + 0.14, EDGE - 0.25, 1.2, 0.28, 0.36, ((x / 1.2) | 0) % 2 ? '#18181a' : '#f2c119'); solid((QX + X1) / 2, EDGE - 0.1, X1 - QX + 12, 0.3, QY + 0.3);
  for (let x = QX + 10; x < X1; x += 14) { at(x, EDGE - 1.5, 0, QY); tube('metal', [0, 0, 0], [0, 0.45, 0], 0.2, 0.16, '#18181a', 10); ball('paint', 0, 0.5, 0, 0.32, '#f2c119', 0.5, 12); }
  for (const x of [563, 611]) { at(x, EDGE - 3, 0, QY); for (let k = 0; k < 3; k++) for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832, b = ((i + 1) / 16) * 6.2832, r = 0.75 - k * 0.12; tube('plaster', [Math.cos(a) * r, 0.06 + k * 0.06, Math.sin(a) * r], [Math.cos(b) * r, 0.06 + k * 0.06, Math.sin(b) * r], 0.05, 0.05, '#cdb98c', 5); } }
  for (const [x, c] of [[486, '#3f7fb5'], [500, '#c9793a'], [640, '#4d9a78']]) { at(x, 336, 0, QY); for (let i = 0; i < 5; i++) { bx('paint', (i % 3) * 0.95, 0.22 + (i > 2 ? 0.44 : 0), 0, 0.88, 0.4, 0.6, c); bx('paint', (i % 3) * 0.95, 0.4 + (i > 2 ? 0.44 : 0), 0, 0.7, 0.03, 0.45, '#222'); } solid(x + 0.95, 336, 2.9, 0.7, QY + 0.9); }
  for (const x of [476, 512, 552, 590, 630]) { at(x, 326, Math.PI, QY); for (let i = 0; i < 3; i++) bx('wood', 0, 0.45, -0.18 + i * 0.18, 1.9, 0.06, 0.15, '#8a6a48'); for (const s of [-0.75, 0.75]) bx('stone', s, 0.21, 0, 0.16, 0.42, 0.5, '#8d897f'); solid(x, 326, 1.9, 0.6, QY + 0.5); }
  X.identity(); bx('stone', 640, 0.2, 420, 170, 2.2, 5, '#8d897f'); bx('plaster', 562, 3.4, 420, 1.8, 5, 1.8, '#f4f4f0'); bx('glow', 562, 6.2, 420, 1, 0.7, 1, '#ff4b3a'); // breakwater + light
  for (const [x, z, w, h] of [[500, 760, 150, 46], [620, 800, 210, 70], [380, 790, 120, 34]]) { const n = 16; for (let i = 0; i < n; i++) { const y = (k) => h * Math.pow(Math.sin((k / n) * Math.PI), 1.6) * (0.85 + 0.15 * Math.sin(k * 2.1)); const xa = x - w + (i / n) * 2 * w, xb = x - w + ((i + 1) / n) * 2 * w; poly('haze', [[xb, -2, z], [xa, -2, z], [xa, y(i), z], [xb, y(i + 1), z]], [[0, 0], [1, 0], [1, 1], [0, 1]], '#9fb4c2', null, 0); } }

  /* ---------- pack ---------- */
  function flush(parent, shadows = true) { for (const k in bufs) { const b = bufs[k]; if (k === 'tuft') for (let i = 0; i < b.n.length; i++) b.n[i] = i % 3 === 1 ? 1 : 0; const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(b.p, 3)); q.setAttribute('normal', new T.Float32BufferAttribute(b.n, 3)); q.setAttribute('uv', new T.Float32BufferAttribute(b.u, 2)); q.setAttribute('color', new T.Float32BufferAttribute(b.c, 3)); q.setIndex(b.p.length / 3 > 65535 ? new T.Uint32BufferAttribute(b.i, 1) : new T.Uint16BufferAttribute(b.i, 1)); const m = new T.Mesh(q, MT[k]); m.castShadow = shadows && !/asphalt|pave|dirt|grass|glow|haze|sign|tuft|fence/.test(k); m.receiveShadow = k !== 'glow'; m.name = 'town-' + k; parent.add(m); stats.tris += b.i.length / 3; } bufs = {}; X = new T.Matrix4(); }
  const stats = { tris: 0 }; flush(group);
  { const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(wires, 3)); group.add(new T.LineSegments(q, new T.LineBasicMaterial({ color: 0x15171a }))); }

  /* ---------- moving things: gates, train, boat ---------- */
  function mover(fn, shadows = true) { const o = new T.Group(); X = new T.Matrix4(); fn(); flush(o, shadows); group.add(o); movers.push(o); return o; }
  const gates = [-1, 1].map((s) => { const o = mover(() => { for (let i = 0; i < 13; i++) bx('paint', 0.35 + i * 0.6, 0, 0, 0.6, 0.11, 0.09, i % 2 ? '#18181a' : '#f2c119'); for (let i = 0; i < 4; i++) ball('paint', 1.4 + i * 1.9, -0.02, 0.07, 0.07, '#e02a22', 1, 6); }); o.position.set(SX - s * 4.6, 1.05, RZ + s * 5.2); o.rotation.y = s > 0 ? 0 : Math.PI; return o; });
  const CAR = 15, train = mover(() => {
    for (const c of [-1, 1]) { const x = c * (CAR / 2 + 0.3), G = '#1f7a52', K = '#efe6cb'; bx('paint', x, 1.75, 0, CAR, 1.25, 2.7, G); bx('paint', x, 2.95, 0, CAR, 1.15, 2.7, K); bx('paint', x, 3.62, 0, CAR - 0.2, 0.2, 2.5, '#b9bcba'); bx('paint', x, 3.78, 0, CAR - 0.8, 0.16, 1.9, '#a6aaa9'); bx('metal', x, 0.95, 0, CAR - 0.6, 0.35, 2.3, '#26282b'); for (const k of [-1, 1]) bx('metal', x + k * 4.6, 0.55, 0, 3, 0.5, 1.9, '#1b1c1f');
      for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) if (i !== 0 && i !== 5) bx('glass', x - 5.6 + i * 2.25, 2.9, s * 1.355, 1.75, 0.85, 0.04, '#26343c'); for (const k of [-5.9, 5.75]) { bx('metal', x + k, 2.2, s * 1.36, 1.05, 2.05, 0.03, '#d9d2b8'); bx('glass', x + k, 2.75, s * 1.375, 0.6, 0.85, 0.03, '#26343c'); } sgn('train', x, 1.75, s * 1.36, 5, 0.32, s > 0 ? 0 : Math.PI); }
      bx('glass', x + c * (CAR / 2 + 0.01), 2.85, 0, 0.05, 1, 2.2, '#1c272d'); bx('glow', x + c * (CAR / 2 + 0.03), 3.5, 0, 0.05, 0.22, 1, '#ffb24a'); for (const s of [-0.95, 0.95]) bx('glow', x + c * (CAR / 2 + 0.03), 1.6, s, 0.06, 0.24, 0.24, '#fff6dd'); }
    tube('metal', [-5, 3.8, 0], [-4, 4.9, 0], 0.05, 0.05, '#333', 5); tube('metal', [-4, 4.9, 0], [-5, 5.6, 0], 0.05, 0.05, '#333', 5); bx('metal', -5, 5.62, 0, 0.1, 0.06, 1.6, '#333');
  }); train.position.set(0, 0, RZ); train.visible = false;
  const boat = mover(() => {
    const H = (t) => [t * 5.2, 1.5 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, t), 2.4))) * (t < -0.95 ? 0.94 : 1), 0.9 + Math.max(0, t) ** 2 * 0.9]; const N = 12;
    for (let i = 0; i < N; i++) { const a = H(-1 + (2 * i) / N), b = H(-1 + (2 * (i + 1)) / N); for (const s of [-1, 1]) { const q = [[a[0], -0.7, s * a[1] * 0.55], [b[0], -0.7, s * b[1] * 0.55], [b[0], b[2], s * b[1]], [a[0], a[2], s * a[1]]]; poly('paint', s > 0 ? q : q.reverse(), [[0, 0], [1, 0], [1, 1], [0, 1]], '#37506a', null, 0); tube('paint', [a[0], a[2], s * a[1]], [b[0], b[2], s * b[1]], 0.07, 0.07, '#f3f3ee', 5); } poly('wood', [[a[0], 0.75, a[1]], [b[0], 0.75, b[1]], [b[0], 0.75, -b[1]], [a[0], 0.75, -a[1]]], [[0, 0], [0.5, 0], [0.5, 2], [0, 2]], '#a88a62', null, 0); }
    bx('paint', -5.2, 0.1, 0, 0.1, 1.6, 2.6, '#37506a'); bx('paint', -1.6, 1.85, 0, 2.6, 2.2, 1.9, '#f3f2ec'); bx('paint', -1.6, 3.02, 0, 3.2, 0.14, 2.4, '#dfe3e2'); for (const s of [-1, 1]) for (const k of [-2.3, -1]) bx('glass', k, 2.2, s * 0.96, 0.85, 0.75, 0.04, '#22303a'); bx('glass', -0.29, 2.25, 0, 0.04, 0.8, 1.6, '#22303a'); tube('metal', [-1.6, 3, 0], [-1.6, 6.4, 0], 0.05, 0.03, '#ecebe6', 6); tube('metal', [2.6, 0.8, 0], [2.6, 4.2, 0], 0.05, 0.05, '#ecebe6', 6); tube('metal', [-1.6, 4.4, 0], [2.6, 4.2, 0], 0.04, 0.04, '#ecebe6', 6); for (let i = 0; i < 7; i++) ball('glow', -1 + i * 0.52, 4.08, 0, 0.11, '#fff7e2', 1.4, 7); ball('leaf', 1.2, 0.95, 0, 0.7, '#3f7a56', 0.5);
  }); boat.position.set(585, 0, EDGE + 2.9);

  /* ---------- falling petals ---------- */
  const PN = 240, pp = new Float32Array(PN * 3), ps = new Float32Array(PN), pg = new T.BufferGeometry(); for (let i = 0; i < PN; i++) { pp[i * 3 + 1] = -99; ps[i] = Math.random() * 6; } pg.setAttribute('position', new T.BufferAttribute(pp, 3));
  const pc = cv(16, 16), px = pc.getContext('2d'); px.fillStyle = '#fff'; px.beginPath(); px.ellipse(8, 8, 7, 4, 0.6, 0, 6.3); px.fill();
  const petals = new T.Points(pg, new T.PointsMaterial({ map: new T.CanvasTexture(pc), color: 0xffd9e4, size: 0.11, alphaTest: 0.4, transparent: true })); petals.frustumCulled = false; group.add(petals); scene.add(group);

  /* ---------- cafe interior: a room far from the map, like the other places you can enter ---------- */
  function addCafe() {
    const h = { pub: true, work: 'cafe', id: 'cafe', name: 'CAFE DANI', out: [525.6, 281], outFace: Math.PI / 2, ox: 2600 + ctx.HOUSES.length * 60, oz: 0, objs: [], items: [], crew: [], hw: 7.5, hd: 6.5 }, room = new T.Group(), D = '#4a2c1c';
    at(h.ox, 0); flat('wood', -8, -7, 8, 7, 0.01, '#8a5a3a'); bx('brick', 0, 1.7, -7, 16, 3.4, 0.2, '#e8dab4'); bx('plaster', 0, 3.9, -7, 16, 1, 0.2, '#d9c7a2'); bx('plaster', 0, 2.2, 7, 16, 4.4, 0.2, '#d9c7a2'); for (const s of [-1, 1]) { bx('plaster', s * 8, 2.2, 0, 0.2, 4.4, 14, '#d9c7a2'); bx('wood', s * 7.88, 0.55, 0, 0.08, 1.1, 14, '#6b4129'); } bx('plaster', 0, 4.45, 0, 16, 0.1, 14, '#e7dcc3'); for (let i = 0; i < 6; i++) bx('wood', -7.5 + i * 3, 4.3, 0, 0.22, 0.26, 14, D);
    for (const x of [-7.9, -2.6, 2.6, 7.9]) bx('wood', x, 2.2, -6.85, 0.24, 4.4, 0.16, D); bx('wood', 0, 2.2, -6.86, 4.4, 1.9, 0.12, D); for (const s of [-1, 1]) bx('glow', s * 1.05, 2.2, -6.79, 1.95, 1.6, 0.04, '#b9d2dc'); for (const s of [-1, 1]) leaves('leaf', s * 1.05, 2, -6.72, 0.75, 14, 0.3, GREEN, 0.7); bx('wood', 0, 2.2, -6.72, 4.2, 0.06, 0.06, D); bx('wood', 0, 2.2, -6.72, 0.1, 1.7, 0.06, D);
    bx('wood', 0, 0.45, -6.3, 15.6, 0.9, 1, '#5b3522'); bx('metal', 0, 0.93, -6.3, 15.6, 0.06, 1.06, '#2b2c2e'); bx('wood', 0, 0.52, -3.2, 13, 1.04, 0.9, '#5b3522'); bx('wood', 0, 1.08, -3.2, 13.3, 0.09, 1.2, '#7a4a2e'); for (let i = 0; i < 26; i++) bx('wood', -6.3 + i * 0.505, 0.52, -2.73, 0.05, 0.95, 0.04, D);
    for (const x of [-5.2, 5.2]) for (const y of [2.1, 2.8]) { bx('wood', x, y, -6.7, 4.4, 0.07, 0.42, D); for (let i = 0; i < 9; i++) tube('paint', [x - 1.9 + i * 0.47, y + 0.04, -6.68], [x - 1.9 + i * 0.47, y + 0.2, -6.68], 0.07, 0.1, pk(['#f6f2e8', '#ffffff', '#7fae98', '#2f5a87', '#a84a36', '#e2cfae']), 9); }
    bx('metal', 5.4, 1.06, -6.3, 1.7, 0.2, 0.7, '#e6dfcb'); for (const s of [-0.42, 0.42]) tube('metal', [5.4 + s, 1.17, -6.3], [5.4 + s, 1.21, -6.3], 0.24, 0.24, '#17181a', 12, true); // stove
    for (const s of [-1.6, -0.9]) { tube('wood', [s, 0.97, -6.2], [s, 1, -6.2], 0.16, 0.16, D, 10, true); ball('glass', s, 1.2, -6.2, 0.13, '#8fa6ad'); tube('glass', [s, 1.33, -6.2], [s, 1.62, -6.2], 0.1, 0.11, '#a9bcc2', 9); } at(h.ox, 0); // siphons
    tube('paint', [-4.6, 0.96, -6.2], [-4.6, 1.35, -6.2], 0.17, 0.13, '#8e2320', 10); tube('paint', [-4.6, 1.35, -6.2], [-4.6, 1.75, -6.2], 0.1, 0.22, '#8e2320', 10, true); ball('metal', -3.8, 1.14, -3.3, 0.17, '#b9bfc3', 1.1, 10); tube('metal', [-3.65, 1.14, -3.3], [-3.42, 1.32, -3.3], 0.03, 0.02, '#b9bfc3', 5); tube('wood', [3.4, 1.13, -3.3], [3.4, 1.25, -3.3], 0.14, 0.27, '#6b4129', 12); for (let i = 0; i < 5; i++) ball('paint', 3.4 + Math.cos(i * 1.26) * 0.12, 1.29, -3.3 + Math.sin(i * 1.26) * 0.12, 0.085, '#f4d32a', 1, 8);
    for (const x of [-4.5, -1.5, 1.5, 4.5]) { tube('metal', [x, 4.3, -3.1], [x, 3.35, -3.1], 0.015, 0.015, '#1b1b1b', 5); tube('glow', [x, 3, -3.1], [x, 3.3, -3.1], 0.42, 0.1, '#fff2d2', 16); tube('metal', [x, 3.3, -3.1], [x, 3.44, -3.1], 0.1, 0.07, '#7a5a2c', 10); }
    for (let i = 0; i < 6; i++) { const x = -5 + i * 2; tube('metal', [x, 0, -2.1], [x, 0.68, -2.1], 0.04, 0.04, '#2b2c2e', 6); tube('paint', [x, 0.68, -2.1], [x, 0.78, -2.1], 0.22, 0.22, '#7c2a22', 12, true); }
    for (const x of [-5, 5]) for (const z of [0.8, 4]) { bx('wood', x, 0.74, z, 1.5, 0.07, 1, '#7a4a2e'); tube('metal', [x, 0, z], [x, 0.72, z], 0.06, 0.06, '#2b2c2e', 7); solid(h.ox + x, z, 1.5, 1, 0.8); for (const s of [-1, 1]) { bx('paint', x + s * 1.3, 0.44, z, 0.7, 0.14, 0.95, '#7c2a22'); bx('wood', x + s * 1.6, 0.75, z, 0.1, 0.8, 0.95, D); } tube('paint', [x + 0.3, 0.78, z], [x + 0.3, 0.87, z], 0.05, 0.07, '#ffffff', 9); pot(x - 0.3, 0.78, z, 0.45); }
    sgn('cafe', 0, 3.95, -6.86, 5.6, 0.62); flush(room); scene.add(room);
    solid(h.ox, -3.2, 13.3, 1.2, 1.1); solid(h.ox, -7, 16, 1.2, 5); solid(h.ox, 7, 16, 0.3, 5); for (const s of [-1, 1]) solid(h.ox + s * 8, 0, 0.3, 14, 5);
    h.seats = [[h.ox + 0.4, -4.6, 0, 'counter'], [h.ox - 2.2, -1.2, Math.PI, 'talk'], [h.ox + 2.9, 2.3, -1, 'phone']]; h.exit = [h.ox, 5.7]; h.inMarker = ctx.makeMarker(0x5fdc7a); ctx.setMarker(h.inMarker, h.ox, 5.7, 0.4); h.marker = ctx.makeMarker(0x5fdc7a); ctx.setMarker(h.marker, h.out[0], h.out[1], 0.4);
    ctx.DESI_MENUS.cafe = [['☕ Hand drip coffee', '+25 health', 5, 25], ['🍵 Matcha', '+20 health', 5, 20], ['🍰 Sakura cake', '+35 health', 9, 35], ['🍛 Curry rice', 'Full health', 18, 100]];
    const till = { id: 'food', menu: 'cafe', name: 'CAFE DANI · COUNTER', x: h.ox - 0.2, z: -1.9, m: ctx.makeMarker(0xffb547), color: '#ffb547' }; till.m.position.set(till.x, 0, till.z); till.m.visible = true; till.m.scale.setScalar(0.35); ctx.SHOPS.push(till); ctx.HOUSES.push(h); ctx.WORKPLACES.push(h); return h;
  }
  const cafe = addCafe();

  /* ---------- map ---------- */
  { const R = ctx.mapRect; R(X0 + 4, Z0, X1 - X0, QZ - Z0, '#5c7a45'); R(QX, QZ - 8, X1 - QX, EDGE - QZ + 8, '#cbbf9f'); R(400, RZ - 2, 286, 4, '#6b5a4c'); R(303, AZ - 4, SX - 303, 8, '#c9ced4'); R(SX - 4, Z0, 8, QZ - Z0, '#c9ced4'); R(SX + 4, LZ - 2, 130, 4, '#c9ced4'); for (const c of ctx.colliders) if (c.minX > 505 && c.maxX < 660 && c.h > 7 && c.h < 11 && c.maxX - c.minX > 5) R(c.minX, c.minZ, c.maxX - c.minX, c.maxZ - c.minZ, '#6e4a3a'); }

  /* ---------- people ---------- */
  const folk = []; let folkOn = false;
  const PATHS = [[[SX - 2.8, 170], [SX - 2.8, 250]], [[SX + 2.8, 305], [SX + 2.8, 272]], [[556, LZ], [650, LZ]], [[480, 330], [650, 330]]];
  let bike = null;
  function folkIn() {
    folkOn = true; const looks = [[0x2b3a5a, 0x8a8678, 'short'], [0xe9e4d4, 0x23262d, 'short'], [0xd99aa8, 0x5d4037, 'long'], [0x5f7f6a, 0x34495e, 'long']];
    PATHS.forEach((path, i) => { const [shirt, pants, hairStyle] = looks[i], hm = ctx.makeHuman({ skin: 0xe2ae8b, shirt, pants, hair: 0x15110e, shoes: 0x222222, hairStyle, beard: false }), p = { isPed: true, local: true, h: hm, bx: 0, bz: 0, t: 0, dir: 1, speed: 1.2, state: 'post', timer: 0, pos: new T.Vector3(path[0][0], 0, path[0][1]), vel: new T.Vector3(), phase: 0, female: hairStyle === 'long', name: ['Kenji', 'Haruto', 'Yuki', 'Aiko'][i] + ' (Sakura Town)', path, to: 1 }; hm.position.copy(p.pos); scene.add(hm); hm.traverse((o) => (o.userData.entity = p)); ctx.peds.push(p); folk.push(p); });
  }
  function folkOut() { folkOn = false; for (const p of folk) if (ctx.peds.includes(p)) ctx.removePed(p); folk.length = 0; if (bike) bike.visible = false; }
  function ringYZ(R, x, y) { for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.2832, b = ((i + 1) / 18) * 6.2832; tube('metal', [0, y + Math.sin(a) * R, x + Math.cos(a) * R], [0, y + Math.sin(b) * R, x + Math.cos(b) * R], 0.025, 0.025, '#1b1c1f', 5); } for (let i = 0; i < 6; i++) { const a = i * 0.5236; tube('metal', [0, y + Math.sin(a) * R, x + Math.cos(a) * R], [0, y - Math.sin(a) * R, x - Math.cos(a) * R], 0.006, 0.006, '#b9bfc3', 3); } }
  bike = mover(() => { ringYZ(0.34, -0.52, 0.36); ringYZ(0.34, 0.55, 0.36); const c = '#3c5a78'; for (const [a, b] of [[[0, 0.36, -0.52], [0, 0.4, 0]], [[0, 0.4, 0], [0, 0.85, -0.18]], [[0, 0.4, 0], [0, 0.85, 0.4]], [[0, 0.8, -0.17], [0, 0.83, 0.4]], [[0, 0.36, 0.55], [0, 1.02, 0.36]], [[0, 0.36, -0.52], [0, 0.78, -0.17]]]) tube('metal', a, b, 0.022, 0.022, c, 6); bx('paint', 0, 0.92, -0.2, 0.16, 0.07, 0.28, '#1b1c1f'); tube('metal', [-0.28, 1.05, 0.3], [0.28, 1.05, 0.3], 0.016, 0.016, '#b9bfc3', 6); bx('wood', 0, 0.86, 0.62, 0.36, 0.26, 0.28, '#8a6a48'); }); bike.visible = false;

  /* ---------- per frame ---------- */
  const S = { t: 18, x: 0, dir: 1, run: false, gate: 0, bell: 0, blink: 0 }, _c = new T.Vector3(); let lastHit = 0;
  function update(dt) {
    camera.getWorldPosition(_c); const room = !!ctx.curHouse(), P = ctx.P(), ref = P.car ? P.car.pos : P.pos, near = !room && Math.hypot(_c.x - 545, _c.z - 245) < 430; group.visible = near; { const n0 = ctx.night(), l0 = clamp((n0 - 0.25) / 0.5, 0, 1); MT.lit.emissiveIntensity = 0.03 + l0 * 0.85; MT.glow.color.setScalar(0.62 + l0 * 0.5); }
    if (!near) { if (folkOn) folkOut(); return; }
    const night = ctx.night(), lit = clamp((night - 0.25) / 0.5, 0, 1); MT.lit.emissiveIntensity = 0.03 + lit * 0.85; MT.glow.color.setScalar(0.62 + lit * 0.5); MT.haze.color.setScalar(1 - night * 0.85);
    const d = Math.hypot(ref.x - 560, ref.z - 240); if (!folkOn && d < 190) folkIn(); else if (folkOn && d > 250) folkOut();
    for (const p of folk) {
      if (p.state === 'flee' && (p.calm = (p.calm || 0) + dt) > 5 || p.state === 'return' || p.state === 'walk') { p.state = 'post'; p.calm = 0; } if (p.state !== 'post') continue;
      const [tx, tz] = p.path[p.to], dx = tx - p.pos.x, dz = tz - p.pos.z, l = Math.hypot(dx, dz), wait = S.gate > 0.1 && Math.abs(p.pos.z - RZ) < 9 && Math.abs(p.pos.z - RZ) > 5; if (l < 0.4) { p.to = 1 - p.to; continue; }
      if (!wait) { p.pos.x += (dx / l) * p.speed * dt; p.pos.z += (dz / l) * p.speed * dt; p.phase += dt * p.speed * 5.5; } p.pos.y = ctx.groundY(p.pos.x, p.pos.z); p.h.rotation.y = Math.atan2(dx, dz); ctx.animateHuman(p.h, p.phase, wait ? 0 : 0.55);
    }
    const b = folk[1]; bike.visible = !!b && b.state === 'post'; if (bike.visible) { const a = b.h.rotation.y; bike.position.set(b.pos.x - Math.cos(a) * 0.55 + Math.sin(a) * 0.3, b.pos.y, b.pos.z + Math.sin(a) * 0.55 + Math.cos(a) * 0.3); bike.rotation.y = a; }
    // the crossing closes about five seconds before the train comes out of the tunnel
    S.t -= dt; const warn = S.run || S.t < 5; S.gate = clamp(S.gate + (warn ? dt : -dt) / 2.4, 0, 1); gates.forEach((o) => (o.rotation.z = (1 - S.gate) * 1.42));
    S.blink += dt; const on = warn && S.blink % 1 < 0.5; lampA.color.setHex(on ? 0xff2418 : 0x300505); lampB.color.setHex(warn && !on ? 0xff2418 : 0x300505);
    if (warn && (S.bell -= dt) <= 0) { S.bell = 0.5; const q = Math.hypot(ref.x - SX, ref.z - RZ); if (q < 90 && ctx.audio()) { ctx.tone(740, 0.32, 0.12 * (1 - q / 90), 'triangle'); ctx.tone(1110, 0.24, 0.05 * (1 - q / 90), 'sine'); } }
    if (!S.run && S.t <= 0) { S.run = true; S.dir = -S.dir; S.x = S.dir > 0 ? 384 : 702; train.visible = true; }
    if (S.run) {
      S.x += S.dir * 15 * dt; train.position.x = S.x; const half = CAR + 0.6, hit = (o, r) => Math.abs(o.x - S.x) < half + r && Math.abs(o.z - RZ) < 1.4 + r;
      if (!P.car && hit(P.pos, 0.4) && P.y < 3 && performance.now() - lastHit > 1200) { lastHit = performance.now(); ctx.hurtPlayer(45); P.pos.z = RZ + (P.pos.z < RZ ? -2.6 : 2.6); P.vy = 5; P.onGround = false; }
      for (const c of ctx.vehicles) if (c.alive && hit(c.pos, 1.3)) { const s = c.pos.z < RZ ? -1 : 1; c.pos.z = RZ + s * 3.4; c.vel.set(S.dir * 9, 0, s * 7); ctx.damageVehicle(c, 30, false); }
      if (S.dir > 0 ? S.x > 712 : S.x < 374) { S.run = false; train.visible = false; S.t = 32; }
    }
    const t = performance.now() / 1000; boat.position.y = Math.sin(t * 0.9) * 0.1; boat.rotation.x = Math.sin(t * 0.7) * 0.03;
    for (let i = 0; i < PN; i++) { const o = i * 3; if (pp[o + 1] < 0 || Math.abs(pp[o] - _c.x) > 24 || Math.abs(pp[o + 2] - _c.z) > 24) { pp[o] = _c.x + (Math.random() - 0.5) * 44; pp[o + 1] = Math.random() * 9; pp[o + 2] = _c.z + (Math.random() - 0.5) * 44; } pp[o] += (0.5 + Math.sin(t + ps[i]) * 0.5) * dt; pp[o + 1] -= (0.55 + ps[i] * 0.06) * dt; pp[o + 2] += Math.cos(t * 0.8 + ps[i]) * 0.5 * dt; }
    petals.visible = _c.x > 430; pg.attributes.position.needsUpdate = true;
  }
  const kit = { mat: (k, m, s) => { MT[k] = m; SIZE[k] = s; }, bx, tube, ball, flat, sgn, at, flush, poly, leaves, solid, rnd, rr };
  return { kit, update, inside, height, group, cafe, stats, state: S, spawn: [SX - 1.5, 296] };
} };
