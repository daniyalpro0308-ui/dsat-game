/* DSAT CITY: highways and bridges. One motorway runs from Los Azules over four sea bridges to Verdantia, Sandstone, Frostvale and Neon Bay,
   with a link road into every country, a hump bridge at the airport and a bridge to Palm Island. Only the pieces near you are drawn. */
window.DSAT_ROADS = { install(ctx, kit) {
  'use strict';
  const { T, scene, camera } = ctx, { bx, tube, flat, at, flush, rr } = kit, PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sm = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const MX = -738, W = 20, UP = 9, SEAS = [[-1690, -4100], [-5000, -9100], [-10000, -14100], [-15000, -19100]], END = -19266, ZC = [-4550, -9550, -14550, -19550], NAMES = ['VERDANTIA', 'SANDSTONE', 'FROSTVALE', 'NEON BAY'];
  // deck height along each road (s = the coordinate it runs along); 0 = on the ground
  const over = (s, a, b, h, r) => h * Math.min(sm((s - a) / r), sm((b - s) / r)); // a < b
  const LINES = [
    { id: 'main', ax: 'z', c: MX, a: END - 12, b: 84, w: W, H: (z) => { for (const [n, f] of SEAS) if (z < n + 130 && z > f - 130) return over(z, f - 130, n + 130, UP, 120); return 0; } },
    { id: 'city', ax: 'x', c: 74, a: MX + 10, b: -303, w: 14, H: (x) => over(x, -690, -492, 6, 50) },
    { id: 'isle', ax: 'z', c: -148, a: 303, b: 626, w: 12, H: (z) => over(z, 316, 760, 5, 50) * (1 - sm((z - 588) / 36) * 0.67) },
    ...ZC.map((zc, i) => ({ id: 'link' + i, ax: 'x', c: zc + 284, a: MX + 10, b: -368, w: 14, H: () => 0 })),
    ...ZC.map((zc, i) => ({ id: 'gate' + i, ax: 'z', c: -374, a: zc + 26, b: zc + 277, w: 12, H: () => 0 })), // from the link road down into the town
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
    if (w > 15 && !open) { tube('metal', [h + 0.9, 0, 0], [h + 0.9, 8, 0], 0.12, 0.08, '#70777c', 8); tube('metal', [h + 0.9, 8, 0], [h - 2, 8.5, 0], 0.07, 0.05, '#70777c', 6); bx('glow', h - 2.2, 8.45, 0, 1.1, 0.12, 0.4, '#fff1cf'); tube('metal', [-h - 0.9, 0, 30], [-h - 0.9, 8, 30], 0.12, 0.08, '#70777c', 8); tube('metal', [-h - 0.9, 8, 30], [-h + 2, 8.5, 30], 0.07, 0.05, '#70777c', 6); bx('glow', -h + 2.2, 8.45, 30, 1.1, 0.12, 0.4, '#fff1cf'); }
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

  /* ---------- motorway traffic: cars keep their lane, turn off at the junctions and drive on into the towns ---------- */
  const cars = [], KIND = [['sedan', 0xc4c8cc], ['sedan', 0x1f3a6e], ['suv', 0x22262b], ['sport', 0xc8281e], ['van', 0xf0f0ec], ['taxi', 0xf2b632], ['muscle', 0x1c1c20], ['truck', 0x2980b9], ['bus', 0xc0392b], ['sedan', 0x7a1f26], ['suv', 0xe8e6df], ['jeep', 0x4a5a3a]]; let spawnT = 0, serial = 0, MAX = 14;
  const TR = 10, CROSS = [[74, 1], ...ZC.map((zc, i) => [zc + 284, 3 + i])], stats = { turns: 0, toCity: 0, toTown: 0, fromCity: 0, fromTown: 0, far: 0 };
  const side = (li, dir, lane) => LINES[li].ax === 'z' ? LINES[li].c - dir * lane : LINES[li].c + dir * lane, face = (li, dir) => LINES[li].ax === 'z' ? (dir > 0 ? 0 : PI) : dir * PI / 2, ang = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const along = (c) => LINES[c.li].ax === 'z' ? c.v.pos.z : c.v.pos.x;
  function newCar(v, li, dir, lane, sp) { const big = v.kind === 'truck' || v.kind === 'bus', c = { v, li, dir, lane, sp, nx: null, turn: null, wait: 0, hold: 0, want: 0, big }; pace(c); cars.push(c); return c; }
  function pace(c) { c.want = (c.li === 0 ? (c.lane < 4 ? rr(23, 29) : rr(16, 21)) : c.li < 7 ? rr(13, 17) : rr(9, 12)) * (c.big ? 0.8 : 1); }
  function next(c) { // where this car leaves its road
    const s = along(c), li = c.li, d = c.dir;
    if (li === 0) { let b = null, bd = 1e9; for (const j of CROSS) { const q = (j[0] - s) * d; if (q > TR + 6 && q < bd) { bd = q; b = j; } } if (!b) return { end: 'far', s: s + d * 20 }; const must = d > 0 ? b[1] === 1 : b[1] === 6; return must || Math.random() < 0.3 ? { to: b[1], dir: 1, lane: 3.5, s: side(b[1], 1, 3.5), from: d < 0 ? 7.1 : 2.7, left: d > 0, at: b[0] } : { pass: true, s: b[0] }; }
    if (li === 1 && d > 0) return { end: 'city', s: -307 }; if (li >= 7 && d < 0) return { end: 'town', s: ZC[li - 7] + 27 };
    if (li >= 7) return { to: li - 4, dir: -1, lane: 3.5, s: side(li - 4, -1, 3.5) }; if (li > 1 && d > 0) return { to: li + 4, dir: -1, lane: 2.4, s: side(li + 4, -1, 2.4) };
    const nd = li === 1 ? -1 : li === 6 ? 1 : Math.random() < 0.5 ? 1 : -1, ln = nd < 0 ? 7.1 : 2.7; return { to: 0, dir: nd, lane: ln, s: side(0, nd, ln), left: nd > 0, merge: true, at: LINES[li].c };
  }
  function busy(c, n) { // give way to cars on the motorway before crossing or joining it
    if (n.at == null || !n.left && !n.merge) return false; for (const o of ctx.vehicles) { if (o === c.v || Math.abs(o.pos.x - MX) > 10) continue; const vz = o.vel.z; if (Math.abs(vz) < 4) continue; const q = (n.at - o.pos.z) * Math.sign(vz); if (q < -6 || q > 8 + Math.abs(vz) * 2.1) continue; if (vz < 0 || n.merge && n.left) return true; } return false;
  }
  function spawn(P, q, mainNear) {
    const ahead = P.car && Math.hypot(P.car.vel.x, P.car.vel.z) > 9 ? P.car.vel : null;
    for (let k = 0; k < 10; k++) { const li = mainNear && Math.random() < 0.7 ? 0 : 1 + (Math.random() * (LINES.length - 1) | 0); if (li === 2) continue; const l = LINES[li], z = l.ax === 'z', s = (z ? q.z : q.x) + rr(-310, 310); if (s < l.a + 26 || s > l.b - 26 || li === 0 && CROSS.some((j) => Math.abs(j[0] - s) < 30)) continue;
      const dir = serial++ & 1 ? 1 : -1, lane = li === 0 ? (Math.random() < 0.5 ? 2.7 : 7.1) : li < 7 ? 3.5 : 2.4, x = z ? side(li, dir, lane) : s, zz = z ? s : side(li, dir, lane), dx = x - q.x, dz = zz - q.z, d = Math.hypot(dx, dz); if (d < 150 || d > 310 || ahead && dx * ahead.x + dz * ahead.z < 0 && Math.random() < 0.7) continue;
      if (ctx.vehicles.some((v) => Math.hypot(v.pos.x - x, v.pos.z - zz) < 15)) continue; const [kind, col] = KIND[Math.random() * KIND.length | 0], v = ctx.createVehicle(kind, col, x, zz, face(li, dir), 'tour'); if (v.driverMesh) v.driverMesh.visible = true; newCar(v, li, dir, lane, li === 0 ? 18 : 12); return; }
  }
  function takeCity(v) { // a city car at the west end of the link road goes out to the motorway
    if (!KIND.some((k) => k[0] === v.kind) || cars.length >= MAX + 4) return false; v.role = 'tour'; v.ai = null; newCar(v, 1, -1, 3.5, Math.min(7, v.speed || 5)); stats.fromCity++; return true;
  }
  const base = {}; function takeTown(i) { const t = ctx.town && ctx.town(i); if (!t || !t.cars.length) return; base[i] = base[i] || t.cars.length; if (t.cars.length <= base[i] || cars.length >= MAX + 4) return; const k = t.cars.findIndex((c) => c.loop === t.LOOPS[0] && c.to === 3 && c.v.kind !== 'bike' && Math.hypot(c.v.pos.x + 371.8, c.v.pos.z - ZC[i] - 17.8) < 9); if (k < 0) return; const c = t.cars.splice(k, 1)[0]; newCar(c.v, 7 + i, 1, 2.4, c.sp); stats.fromTown++; }
  function traffic(dt) {
    const P = ctx.P(), q = P.car ? P.car.pos : P.pos, room = !!ctx.curHouse(); let on = false; if (!room) for (let i = 0; i < LINES.length && !on; i++) { if (i === 2) continue; const l = LINES[i], z = l.ax === 'z', s = z ? q.z : q.x; on = Math.abs((z ? q.x : q.z) - l.c) < 260 && s > l.a - 260 && s < l.b + 260; }
    const mainNear = Math.abs(q.x - MX) < 300; spawnT -= dt; if (on && spawnT <= 0 && cars.length < (mainNear ? MAX : 6)) { spawnT = 0.3; spawn(P, q, mainNear); } if (on) for (let i = 0; i < 4; i++) if (Math.abs(q.z - ZC[i]) < 800) takeTown(i);
    for (let i = cars.length - 1; i >= 0; i--) { const c = cars[i], v = c.v; if (v.role !== 'tour' || !v.alive || !ctx.vehicles.includes(v)) { cars.splice(i, 1); continue; } if (!on || Math.hypot(v.pos.x - q.x, v.pos.z - q.z) > 340) { ctx.removeVehicle(v); cars.splice(i, 1); stats.far++; continue; }
      const sh = Math.sin(v.heading), ch = Math.cos(v.heading), reach = c.turn ? 9 : 12 + c.sp * 0.9; let want = c.turn ? 6.5 : c.want, block = false;
      if (c.hold <= 0) for (const o of ctx.vehicles) if (o !== v && Math.abs(o.pos.y - v.pos.y) < 3) { const ax = o.pos.x - v.pos.x, az = o.pos.z - v.pos.z, f = ax * sh + az * ch; if (f > 0 && f < reach && Math.abs(ax * ch - az * sh) < (c.turn ? 1.9 : 2.3)) { const w = Math.max(0, (f - (c.turn ? 6 : 9)) * 1.1); if (w < want) { want = w; if (w < 1) block = o !== P.car; } } }
      if (!P.car) { const ax = P.pos.x - v.pos.x, az = P.pos.z - v.pos.z, f = ax * sh + az * ch; if (f > 0 && f < 30 && Math.abs(ax * ch - az * sh) < 2.4) want = Math.min(want, Math.max(0, f - 8)); }
      c.hold -= dt; if (c.turn || c.li !== 0) { c.wait = block ? c.wait + dt : 0; if (c.wait > 6) { c.hold = 2.5; c.wait = 0; } } else { c.wait = want < 1 ? c.wait + dt : 0; if (c.wait > 3 && !(c.nx && c.nx.to)) { c.lane = c.lane < 4 ? 7.1 : 2.7; c.wait = 0; c.hold = 1; } } // round a stopped car
      if (!c.turn) { if (!c.nx) c.nx = next(c); const n = c.nx, left = (n.s - along(c)) * c.dir;
        if (n.pass) { if (left < -4) c.nx = null; } else if (n.end) { want = Math.min(want, Math.sqrt(64 + 8 * Math.max(0, left)));
          if (left <= 0) { if (n.end === 'city') { cars.splice(i, 1); v.role = 'traffic'; v.hw = true; v.ai = { i: 0, j: 5, dx: 1, dz: 0 }; v.speed = c.sp; v.cruise = rr(9, 13); v.blockedT = 0; stats.toCity++; continue; } const t = n.end === 'town' && ctx.town && ctx.town(c.li - 7); if (t && t.cars.length) { base[c.li - 7] = base[c.li - 7] || t.cars.length; cars.splice(i, 1); t.cars.push({ v, loop: t.LOOPS[0], to: 0, sp: c.sp, wait: 0, gone: 0 }); stats.toTown++; continue; } ctx.removeVehicle(v); cars.splice(i, 1); stats.far++; continue; } }
        else { const d = left - TR; if (n.from && d < 110) c.lane = n.from; want = Math.min(want, Math.sqrt(40 + 9 * Math.max(0, d))); if (d < 16 && d > -1 && busy(c, n) && (c.give = (c.give || 0) + dt) < 9) want = Math.min(want, Math.max(0, (d - 1.5) * 1.2)); else if (d <= 0) { c.give = 0; const a = side(c.li, c.dir, c.lane), z = LINES[c.li].ax === 'z', kx = z ? v.pos.x : n.s, kz = z ? n.s : v.pos.z, bz = LINES[n.to].ax === 'z'; c.turn = { n, t: 0, a: [v.pos.x, v.pos.z], k: [kx, kz], b: [kx + (bz ? 0 : n.dir * TR), kz + (bz ? n.dir * TR : 0)] }; } }
      }
      c.sp += clamp(want - c.sp, -17 * dt, 5 * dt); if (c.sp < 0.02) c.sp = 0;
      if (c.turn) { const u = c.turn, t = u.t, ex = 2 * (1 - t) * (u.k[0] - u.a[0]) + 2 * t * (u.b[0] - u.k[0]), ez = 2 * (1 - t) * (u.k[1] - u.a[1]) + 2 * t * (u.b[1] - u.k[1]); u.t = Math.min(1, t + c.sp * dt / Math.max(4, Math.hypot(ex, ez))); const w = u.t, e = 1 - w; const was = v.heading; if (c.sp > 0) v.heading += ang(Math.atan2(ex, ez) - v.heading) * Math.min(1, dt * 9); v.steer = clamp(ang(v.heading - was) / Math.max(dt, 1e-3) * 0.4, -0.5, 0.5); v.pos.x = e * e * u.a[0] + 2 * e * w * u.k[0] + w * w * u.b[0]; v.pos.z = e * e * u.a[1] + 2 * e * w * u.k[1] + w * w * u.b[1]; v.vel.set(sh * c.sp, 0, ch * c.sp);
        if (u.t >= 1) { c.li = u.n.to; c.dir = u.n.dir; c.lane = u.n.lane; c.turn = c.nx = null; pace(c); stats.turns++; } }
      else { const z = LINES[c.li].ax === 'z', e = side(c.li, c.dir, c.lane) - (z ? v.pos.x : v.pos.z), lim = c.sp < 9 ? 0.45 : 0.25, tilt = clamp(e * 0.07, -lim, lim) * (z ? c.dir : -c.dir), off = ang(face(c.li, c.dir) + tilt - v.heading); if (Math.abs(off) > 0.5) c.sp = Math.min(c.sp, 6); v.heading += off * Math.min(1, dt * 3) * Math.min(1, c.sp / 3); v.steer = clamp(off, -0.4, 0.4); v.vel.set(Math.sin(v.heading) * c.sp, 0, Math.cos(v.heading) * c.sp); v.pos.x += v.vel.x * dt; v.pos.z += v.vel.z * dt; }
      v.speed = c.sp; }
  }
  let told = '';
  function update(dt) {
    near.visible = !ctx.curHouse(); scan -= dt; if (scan <= 0 && near.visible) { scan = 0.25; chunks(); } traffic(dt); if (ctx.curHouse()) return; const P = ctx.P(), b = boat();
    if (!P.car && !P.heli && !b) rail(P.pos, 0.5); for (const v of ctx.vehicles) if (!(v.cfg && v.cfg.boat)) rail(v.pos, 1.3, v.vel);
    const q = P.car ? P.car.pos : P.pos; if (Math.abs(q.x - MX) < 11 && !P.heli) { const i = SEAS.findIndex(([n, f]) => q.z < n && q.z > f), k = i < 0 ? '' : 'b' + i; if (k && k !== told) ctx.banner('HIGHWAY M1', (i ? NAMES[i - 1] : 'LOS AZULES') + ' ⇄ ' + NAMES[i], '#5fdc7a', 3); told = k; }
  }
  const slope = (v) => { const x = v.pos.x, z = v.pos.z; if (x > -130 || x < -910) return 0; const s = Math.sin(v.heading) * 1.6, c = Math.cos(v.heading) * 1.6, a = ctx.raised(x + s, z + c), b = ctx.raised(x - s, z - c); return a == null && b == null ? 0 : Math.atan2((a || 0) - (b || 0), 3.2); };
  return { update, slope, height, near, LINES, cars, live, takeCity, stats, MX, END, SEAS, ZC, NAMES, start: [-330, 74], on: (x, z) => height(x, z) != null, get max() { return MAX; }, set max(v) { MAX = v; } };
} };
