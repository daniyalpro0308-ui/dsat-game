/* DSAT CITY: highways and bridges. One motorway runs from Los Azules over four sea bridges to Verdantia, Sandstone, Frostvale and Neon Bay,
   with a link road into every country, a hump bridge at the airport and a bridge to Palm Island. Only the pieces near you are drawn. */
window.DSAT_ROADS = { install(ctx, kit) {
  'use strict';
  const { T, scene, camera } = ctx, { bx, tube, flat, at, flush, rr } = kit, PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sm = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const MX = -738, W = 20, UP = 9, SEAS = [[-1690, -4100], [-5000, -9100], [-10000, -14100], [-15000, -19100]], END = -19266, ZC = [-4550, -9550, -14550, -19550], NAMES = ['VERDANTIA', 'SANDSTONE', 'FROSTVALE', 'NEON BAY'];
  // deck height along each road (s = the coordinate it runs along); 0 = on the ground
  const over = (s, a, b, h, r) => h * Math.min(sm((s - a) / r), sm((b - s) / r)); // a < b
  const LINES = [
    { id: 'main', ax: 'z', c: MX, a: END, b: 84, w: W, H: (z) => { for (const [n, f] of SEAS) if (z < n + 130 && z > f - 130) return over(z, f - 130, n + 130, UP, 120); return 0; } },
    { id: 'city', ax: 'x', c: 74, a: MX + 10, b: -303, w: 14, H: (x) => over(x, -690, -492, 6, 50) },
    { id: 'isle', ax: 'z', c: -148, a: 303, b: 626, w: 12, H: (z) => over(z, 316, 760, 5, 50) * (1 - sm((z - 588) / 36) * 0.67) },
    ...ZC.map((zc, i) => ({ id: 'link' + i, ax: 'x', c: zc + 284, a: MX + 10, b: -374, w: 14, H: () => 0 })),
  ];
  const boat = () => { const P = ctx.P(); return P.car && P.car.cfg.boat || P.swim; };
  function height(x, z, y) { // null = no raised road here
    if (x > -130 || x < MX - 12) return null; for (const l of LINES) { const s = l.ax === 'z' ? z : x, o = (l.ax === 'z' ? x : z) - l.c; if (Math.abs(o) > l.w / 2 + 0.5 || s < l.a || s > l.b) continue; const h = l.H(s); if (h < 0.05) continue;
      const P = ctx.P(), q = P.car ? P.car.pos : P.pos; if (boat() && Math.hypot(q.x - x, q.z - z) < 30) return null; return h; } return null; // boats and swimmers pass under it
  }

  /* ---------- the pieces: 60 m each, one drawing shared by every copy ---------- */
  const SEG = 60, near = new T.Group(); near.name = 'highways'; scene.add(near);
  function piece(w, kind) { // runs along +z from -30 to 30, deck top at y 0
    const g = new T.Group(), h = w / 2, br = kind === 'bridge', open = kind === 'open'; at(0, 0); flat('asphalt', -h, -SEG / 2, h, SEG / 2, 0.06, '#77797d');
    for (const s of [-1, 1]) { flat('paint', s * (h - 0.7) - 0.09, -SEG / 2, s * (h - 0.7) + 0.09, SEG / 2, 0.085, '#f4f2ea'); if (w > 15) flat('paint', s * 0.22 - 0.08, -SEG / 2, s * 0.22 + 0.08, SEG / 2, 0.085, '#f0b72c'); if (w > 15) for (let i = 0; i < 5; i++) flat('paint', s * 4.9 - 0.08, -28 + i * 12, s * 4.9 + 0.08, -23 + i * 12, 0.085, '#f4f2ea'); }
    if (w <= 15) for (let i = 0; i < 5; i++) flat('paint', -0.09, -28 + i * 12, 0.09, -23 + i * 12, 0.085, '#f0b72c');
    if (br) { bx('plaster', 0, -0.72, 0, w + 0.6, 1.4, SEG, '#9c9a92'); bx('plaster', 0, -1.7, 0, w * 0.5, 0.8, SEG, '#85837c'); for (const s of [-1, 1]) { bx('plaster', s * (h + 0.1), 0.4, 0, 0.35, 0.85, SEG, '#c9c5ba'); tube('metal', [s * (h + 0.1), 1.15, -30], [s * (h + 0.1), 1.15, 30], 0.06, 0.06, '#8d959b', 6); for (let i = 0; i < 10; i++) bx('metal', s * (h + 0.1), 0.98, -27 + i * 6, 0.08, 0.4, 0.08, '#8d959b'); } }
    else if (!open) for (const s of [-1, 1]) { if (w > 15) { bx('metal', s * (h + 0.5), 0.68, 0, 0.1, 0.34, SEG, '#aeb5ba'); for (let i = 0; i < 15; i++) bx('metal', s * (h + 0.58), 0.35, -28 + i * 4, 0.1, 0.7, 0.14, '#7d858b'); } flat('pave', s > 0 ? h : -h - 1, -30, s > 0 ? h + 1 : -h, 30, 0.04, '#a79f8c'); }
    if (w > 15) { tube('metal', [h + 0.9, 0, 0], [h + 0.9, 8, 0], 0.12, 0.08, '#70777c', 8); tube('metal', [h + 0.9, 8, 0], [h - 2, 8.5, 0], 0.07, 0.05, '#70777c', 6); bx('glow', h - 2.2, 8.45, 0, 1.1, 0.12, 0.4, '#fff1cf'); tube('metal', [-h - 0.9, 0, 30], [-h - 0.9, 8, 30], 0.12, 0.08, '#70777c', 8); tube('metal', [-h - 0.9, 8, 30], [-h + 2, 8.5, 30], 0.07, 0.05, '#70777c', 6); bx('glow', -h + 2.2, 8.45, 30, 1.1, 0.12, 0.4, '#fff1cf'); }
    flush(g); return g;
  }
  function pier(w) { const g = new T.Group(); at(0, 0); for (const s of [-1, 1]) tube('stone', [s * w * 0.28, -UP - 4, 0], [s * w * 0.28, -2, 0], 1.1, 0.9, '#a3a097', 10); bx('stone', 0, -2.3, 0, w * 0.86, 0.9, 2.2, '#a3a097'); bx('stone', 0, -UP - 0.2, 0, w * 0.86, 1.3, 3.6, '#8a877e'); flush(g); return g; }
  function tower() { const g = new T.Group(), h = W / 2 + 1.1; at(0, 0); for (const s of [-1, 1]) { bx('paint', s * h, 11, 0, 1.3, 48, 2, '#b8452f'); for (let i = 1; i < 12; i++) for (const q of [-1, 1]) tube('metal', [s * h, 34.5 - (12 - i) * 1.3, 0], [s * h, 0.9, q * i * 8.6], 0.07, 0.07, '#e8e3d6', 5); bx('glow', s * h, 35.4, 0, 0.6, 0.5, 0.6, '#ff4a3a'); } for (const y of [10, 22, 33]) bx('paint', 0, y, 0, h * 2, 1.1, 1.2, '#a63d2a'); flush(g); return g; }
  const SH = {}, shape = (k) => SH[k] || (SH[k] = k === 'pier' ? pier(W) : k === 'pier12' ? pier(12) : k === 'tower' ? tower() : piece(+k.split('|')[0], k.split('|')[1]));
  const boards = {}; function board(title, sub, w, h) { const k = title + sub; if (!boards[k]) { const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w); const q = c.getContext('2d'); q.fillStyle = '#0d6b45'; q.fillRect(0, 0, 1024, c.height); q.strokeStyle = '#fff'; q.lineWidth = 10; q.strokeRect(12, 12, 1000, c.height - 24); q.fillStyle = '#fff'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.font = '700 110px Arial'; q.fillText(title, 512, c.height * 0.36); q.font = '600 66px Arial'; q.fillText(sub, 512, c.height * 0.74); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; boards[k] = new T.MeshBasicMaterial({ map: t }); } return new T.Mesh(new T.PlaneGeometry(w, h), boards[k]); }
  // signs over the motorway: [line, s, direction you drive (+1 / -1 along the axis), big text, small text]
  const SIGNS = [[0, 20, -1, 'HIGHWAY M1  ↑', 'Verdantia 4 km · Sandstone 9 km'], [1, -330, -1, 'HIGHWAY M1', 'Airport · doosre mulk  ↑']];
  ZC.forEach((zc, i) => { const s = zc + 284; SIGNS.push([0, s + 90, -1, NAMES[i] + '  →', i < 3 ? NAMES[i + 1] + ' 5 km  ↑' : 'Highway khatam'], [0, s - 90, 1, NAMES[i] + '  ←', (i ? NAMES[i - 1] : 'LOS AZULES') + ' 5 km  ↑'], [3 + i, -470, -1, 'HIGHWAY M1  ↑', 'Los Azules · ' + NAMES[i ? i - 1 : 1]]); });
  const gantry = (() => { let g = null; return () => { if (g) return g; g = new T.Group(); at(0, 0); for (const s of [-1, 1]) tube('metal', [s * 11.6, 0, 0], [s * 11.6, 9.6, 0], 0.22, 0.18, '#6d757b', 8); for (const y of [7.2, 9.4]) tube('metal', [-11.6, y, 0], [11.6, y, 0], 0.13, 0.13, '#6d757b', 7); for (let i = 0; i < 9; i++) tube('metal', [-11 + i * 2.5, 7.2, 0], [-9.8 + i * 2.5, 9.4, 0], 0.06, 0.06, '#6d757b', 5); flush(g); return g; }; })();

  const live = new Map(); let scan = 0; const V3 = new T.Vector3();
  function put(key, k, line, s, y, pitch, scaleZ) { const o = shape(k).clone(); o.traverse((m) => { m.userData.keep = true; }); place(o, line, s, y); if (pitch) o.rotation.x = pitch; if (scaleZ) o.scale.z = scaleZ; near.add(o); return o; }
  function place(o, line, s, y) { const z = line.ax === 'z'; o.rotation.order = 'YXZ'; o.position.set(z ? line.c : s, y, z ? s : line.c); o.rotation.y = z ? 0 : PI / 2; }
  function chunks() { // keep the pieces around the camera, drop the rest
    camera.getWorldPosition(V3); const R = Math.min(560, Math.max(300, camera.far + 40)), want = new Set(); if (V3.x < 1500) LINES.forEach((l, li) => {
      const s0 = l.ax === 'z' ? V3.z : V3.x, o0 = (l.ax === 'z' ? V3.x : V3.z) - l.c; if (Math.abs(o0) > R) return; const r = Math.sqrt(R * R - o0 * o0), i0 = Math.max(0, Math.floor((s0 - r - l.a) / SEG)), i1 = Math.min(Math.ceil((l.b - l.a) / SEG) - 1, Math.floor((s0 + r - l.a) / SEG));
      for (let i = i0; i <= i1; i++) { const key = li + ':' + i; want.add(key); if (live.has(key)) continue; const g = [], a = l.a + i * SEG, b = Math.min(l.b, a + SEG), ha = l.H(a), hb = l.H(b), hm = l.H((a + b) / 2), up = Math.max(ha, hb, hm) > 0.05, n = up && Math.abs(ha - hb) + Math.abs(hm * 2 - ha - hb) > 0.02 ? 6 : 1;
        for (let k = 0; k < n; k++) { const p = a + (b - a) * k / n, q = a + (b - a) * (k + 1) / n, hp = l.H(p), hq = l.H(q), len = Math.hypot(q - p, hq - hp), m = put(key, l.w + '|' + (up ? 'bridge' : l.id === 'main' && (a > 20 || [74, -420, 40, ...ZC.map((q) => q + 284)].some((q) => b > q - 12 && a < q + 12)) ? 'open' : 'land'), l, (p + q) / 2, (hp + hq) / 2, -Math.atan2(hq - hp, q - p), (len + (n > 1 ? 0.25 : 0)) / SEG); g.push(m); }
        if (hm > 3.4) { g.push(put(key, l.w === W ? 'pier' : 'pier12', l, (a + b) / 2, hm)); } if (l.id === 'main' && hm > UP - 0.1 && i % 8 === 3) { const t = put(key, 'tower', l, (a + b) / 2, hm); g.push(t); } live.set(key, g); }
      SIGNS.forEach(([sl, s, dir, a, b], i) => { if (sl !== li || Math.abs(s - s0) > r) return; const key = 's' + i; want.add(key); if (live.has(key)) return; const g = new T.Group(), y = l.H(s), m = board(a, b, 11, 3.4), gt = gantry().clone(); g.add(gt); m.position.set(0, 8.4, dir * -0.3); m.rotation.y = dir > 0 ? PI : 0; g.add(m); place(g, l, s, y); near.add(g); live.set(key, [g]); });
    });
    for (const [k, g] of live) if (!want.has(k)) { for (const o of g) near.remove(o); live.delete(k); }
  }

  /* ---------- edges: nobody falls through a railing ---------- */
  function rail(pos, r, vel) { for (const l of LINES) { const z = l.ax === 'z', s = z ? pos.z : pos.x, o = (z ? pos.x : pos.z) - l.c; if (s < l.a || s > l.b || Math.abs(o) > l.w / 2 + 2) continue; const h = l.H(s); if (h < 1.4 || pos.y < h - 1.2 || pos.y > h + 1.1) continue; const lim = l.w / 2 - r; if (Math.abs(o) > lim) { const q = Math.sign(o) * lim + l.c; if (z) pos.x = q; else pos.z = q; if (vel) { if (z) vel.x *= -0.25; else vel.z *= -0.25; } return true; } } return false; }

  /* ---------- motorway traffic ---------- */
  const cars = [], KIND = [['sedan', 0xc4c8cc], ['sedan', 0x1f3a6e], ['suv', 0x22262b], ['sport', 0xc8281e], ['van', 0xf0f0ec], ['taxi', 0xf2b632], ['muscle', 0x1c1c20], ['truck', 0x2980b9], ['bus', 0xc0392b], ['sedan', 0x7a1f26], ['suv', 0xe8e6df], ['jeep', 0x4a5a3a]]; let spawnT = 0, serial = 0, MAX = 14;
  function traffic(dt) {
    const P = ctx.P(), q = P.car ? P.car.pos : P.pos, on = !ctx.curHouse() && Math.abs(q.x - MX) < 260 && q.z < 260 && q.z > END - 200; spawnT -= dt;
    if (on && spawnT <= 0 && cars.length < MAX) { spawnT = 0.35; const dir = serial++ & 1 ? 1 : -1, ahead = P.car && Math.abs(P.car.vel.z) > 9 ? Math.sign(P.car.vel.z) : 0; let z = q.z + (ahead && Math.random() < 0.8 ? ahead : Math.random() < 0.5 ? -1 : 1) * rr(cars.length < 6 && !ahead ? 50 : 130, 290); if (z > END + 30 && z < 50) { const lane = Math.random() < 0.5 ? 2.7 : 7.1, x = MX - dir * lane; if (!ctx.vehicles.some((v) => Math.abs(v.pos.x - x) < 3 && Math.abs(v.pos.z - z) < 16)) { const [k, c] = KIND[Math.random() * KIND.length | 0], v = ctx.createVehicle(k, c, x, z, dir > 0 ? 0 : PI, 'tour'); if (v.driverMesh) v.driverMesh.visible = true; cars.push({ v, dir, lane, sp: lane < 4 ? 24 : 18, want: (lane < 4 ? rr(23, 29) : rr(16, 21)) * (k === 'truck' || k === 'bus' ? 0.8 : 1) }); } } }
    for (let i = cars.length - 1; i >= 0; i--) { const c = cars[i], v = c.v; if (v.role !== 'tour' || !v.alive || !ctx.vehicles.includes(v)) { cars.splice(i, 1); continue; } if (!on || Math.abs(v.pos.z - q.z) > 340 || v.pos.z > 66 || v.pos.z < END + 14) { ctx.removeVehicle(v); cars.splice(i, 1); continue; }
      let want = c.want; const fwd = c.dir; for (const o of ctx.vehicles) if (o !== v) { const d = (o.pos.z - v.pos.z) * fwd; if (d > 0 && d < 12 + c.sp * 0.9 && Math.abs(o.pos.x - v.pos.x) < 2.3) want = Math.min(want, Math.max(0, (d - 9) * 1.1)); } if (!P.car) { const d = (P.pos.z - v.pos.z) * fwd; if (d > 0 && d < 30 && Math.abs(P.pos.x - v.pos.x) < 2.4) want = Math.min(want, Math.max(0, d - 8)); }
      c.sp += clamp(want - c.sp, -17 * dt, 5 * dt); const tx = MX - c.dir * c.lane, ex = tx - v.pos.x, base = c.dir > 0 ? 0 : PI, tilt = clamp(ex * 0.07, -0.25, 0.25) * c.dir; v.heading += Math.atan2(Math.sin(base + tilt - v.heading), Math.cos(base + tilt - v.heading)) * Math.min(1, dt * 3); v.steer = 0; v.vel.set(Math.sin(v.heading) * c.sp, 0, Math.cos(v.heading) * c.sp); v.pos.x += v.vel.x * dt; v.pos.z += v.vel.z * dt; v.speed = c.sp; }
  }
  let told = '';
  function update(dt) {
    near.visible = !ctx.curHouse(); scan -= dt; if (scan <= 0 && near.visible) { scan = 0.25; chunks(); } traffic(dt); if (ctx.curHouse()) return; const P = ctx.P(), b = boat();
    if (!P.car && !P.heli && !b) rail(P.pos, 0.5); for (const v of ctx.vehicles) if (!(v.cfg && v.cfg.boat)) rail(v.pos, 1.3, v.vel);
    const q = P.car ? P.car.pos : P.pos; if (Math.abs(q.x - MX) < 11 && !P.heli) { const i = SEAS.findIndex(([n, f]) => q.z < n && q.z > f), k = i < 0 ? '' : 'b' + i; if (k && k !== told) ctx.banner('HIGHWAY M1', (i ? NAMES[i - 1] : 'LOS AZULES') + ' ⇄ ' + NAMES[i], '#5fdc7a', 3); told = k; }
  }
  const slope = (v) => { const x = v.pos.x, z = v.pos.z; if (x > -130 || x < -910) return 0; const s = Math.sin(v.heading) * 1.6, c = Math.cos(v.heading) * 1.6, a = ctx.raised(x + s, z + c), b = ctx.raised(x - s, z - c); return a == null && b == null ? 0 : Math.atan2((a || 0) - (b || 0), 3.2); };
  return { update, slope, height, near, LINES, cars, live, MX, END, SEAS, ZC, NAMES, start: [-330, 74], on: (x, z) => height(x, z) != null, get max() { return MAX; }, set max(v) { MAX = v; } };
} };
