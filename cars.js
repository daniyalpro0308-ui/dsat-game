/* DSAT CITY car bodies: smooth lofted shells with real wheel openings, a glass cabin, pillars, chrome and lamps.
   Used for the sedan, taxi, police car, SUV and the classic muscle car. All shapes are original. */
window.DSAT_CARS = (() => {
  'use strict';
  const SHAPE = {
    sedan: { hood: 0.13, front: 0.8, rear: 0.7, tail: 0.05, crown: 0.03 }, taxi: { hood: 0.13, front: 0.8, rear: 0.7, tail: 0.05, crown: 0.03 }, police: { hood: 0.12, front: 0.8, rear: 0.7, tail: 0.05, crown: 0.03 },
    suv: { hood: 0.1, front: 0.6, rear: 0.28, tail: 0.02, crown: 0.03 }, muscle: { hood: 0.07, front: 0.62, rear: 1.05, tail: 0.02, crown: 0.045, classic: true },
  };
  // glass: windscreen base, roof front, roof rear, rear window base (metres from the cabin centre)
  for (const k in SHAPE) SHAPE[k].cut = k === 'suv' ? [1.45, 0.7, -1.7, -1.95] : k === 'muscle' ? [1.12, 0.3, -0.5, -1.55] : [1.32, 0.45, -0.72, -1.5];
  const smooth = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
  function grid(T, rows, caps) { // rows of [x,y,z] lists -> smooth indexed mesh
    const n = rows[0].length, p = [], ix = []; for (const r of rows) for (const v of r) p.push(v[0], v[1], v[2]);
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + 1, c = a + n, d = c + 1; ix.push(a, b, c, b, d, c); }
    if (caps) for (const [i, flip] of [[0, true], [rows.length - 1, false]]) { const o = p.length / 3, r = rows[i]; let cy = 0; for (const v of r) cy += v[1] / n; p.push(0, cy, r[0][2]); for (const v of r) p.push(v[0], v[1], v[2]); for (let j = 0; j < n; j++) { const a = o + 1 + j, b = o + 1 + ((j + 1) % n); flip ? ix.push(o, b, a) : ix.push(o, a, b); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
  }
  function join(T, list) { const p = [], n = []; for (let g of list) { g = g.index ? g.toNonIndexed() : g; p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); } const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(p, 3)); o.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); return o; }
  const pipe = (T, pts, r, seg = 24, side = 6) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((q) => new T.Vector3(...q))), seg, r, side, false);
  function geos(T, k, kind) {
    const S = SHAPE[kind], L2 = k.L / 2, W2 = k.W / 2, belt = 0.33 + k.H, [cw, ch, cl, cz] = k.cab, wz = L2 - 0.85, ar = 0.46;
    const zf = cz + S.cut[0], zb = Math.max(-L2 + 0.18, cz + S.cut[3]), up = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return 1 - Math.pow(1 - t, 1.45); };
    const deck = (z) => { let y = belt; if (z > zf) y -= S.hood * Math.pow((z - zf) / (L2 - zf), 1.7); if (z < zb) y -= S.tail * (zb - z) / (L2 + zb + 0.01); const e = L2 - Math.abs(z); if (e < 0.3) y -= 0.15 * Math.pow(1 - e / 0.3, 2.2); return y; };
    const wide = (z) => { const n = Math.abs(z) / L2, e = L2 - Math.abs(z); return W2 * (1 - 0.055 * n ** 4 - (e < 0.35 ? 0.13 * Math.pow(1 - e / 0.35, 2.4) : 0)); };
    const low = (z) => { const e = L2 - Math.abs(z); let y = 0.27 + (e < 0.35 ? 0.08 * (1 - e / 0.35) : 0); const d = Math.abs(Math.abs(z) - wz); if (d < ar) y = Math.max(y, 0.38 + Math.sqrt(ar * ar - d * d)); return y; };
    const zs = new Set(); for (let i = 0; i <= 44; i++) zs.add(+(-L2 + (i / 44) * k.L).toFixed(4)); for (const s of [-1, 1]) for (let i = 0; i <= 16; i++) zs.add(+(s * wz + Math.cos((i / 16) * Math.PI) * (ar + 0.0005)).toFixed(4)); for (const e of [0.03, 0.08, 0.15]) { zs.add(L2 - e); zs.add(-L2 + e); }
    const Z = [...zs].sort((a, b) => a - b), rows = Z.map((z) => {
      const y1 = deck(z), sh = y1 - 0.1, y0 = Math.min(low(z), sh - 0.05), w = wide(z), half = [];
      for (const [t, m] of [[0, 0.955], [0.25, 0.99], [0.55, 1], [0.8, 0.985], [1, 0.95]]) half.push([w * m, y0 + (sh - y0) * t, z]);
      half.push([w * 0.905, y1 - 0.035, z], [w * 0.83, y1 - 0.004, z], [w * 0.45, y1 + S.crown * 0.7, z]); return [...half, [0, y1 + S.crown, z], ...half.slice().reverse().map((q) => [-q[0], q[1], q[2]])];
    });
    const body = grid(T, rows, true);
    const top0 = cz + S.cut[2], top1 = cz + S.cut[1], rf = (z) => { const f = up((zf - z) / (zf - top1)), b = up((z - zb) / (top0 - zb)); return belt + ch * (S.classic ? 0.92 : 1) * Math.min(f, b) - 0.02 * ((z - cz) / cl) ** 2; };
    const sect = (z, lift = 0) => { const y = Math.max(rf(z), belt + 0.012), t = (y - belt) / ch, xb = cw / 2 * 1.03, xt = xb - (xb - cw / 2 * 0.8) * t, b = deck(z) - 0.02; return [[xb, b, z], [(xb + xt) / 2 + 0.02 * t, (b + y) / 2, z], [xt, y - 0.045 * t + lift, z], [xt * 0.9, y + lift, z], [xt * 0.45, y + 0.02 * t + lift, z], [0, y + 0.028 * t + lift, z]]; };
    const mir = (h) => [...h, ...h.slice(0, -1).reverse().map((q) => [-q[0], q[1], q[2]])], CZ = []; for (let i = 0; i <= 26; i++) CZ.push(zb + (i / 26) * (zf - zb));
    const cabin = grid(T, CZ.map((z) => mir(sect(z))), false), RZ = []; for (let i = 0; i <= 10; i++) RZ.push(top0 - 0.04 + (i / 10) * (top1 - top0 + 0.08));
    const roofRows = RZ.map((z) => mir(sect(z, 0.012).slice(2))), parts = [grid(T, roofRows, false)];
    for (const s of [-1, 1]) { parts.push(pipe(T, CZ.map((z) => { const q = sect(z)[2]; return [s * q[0], q[1] + 0.004, z]; }), 0.034, 40)); const zp = cz - 0.12, q = sect(zp); parts.push(pipe(T, [q[0], q[1], q[2]].map((v) => [s * (v[0] + 0.004), v[1], zp]), 0.032, 8));
      if (kind !== 'suv') { const a = [], n = 6; for (let i = 0; i <= n; i++) { const z = zb + 0.12 + (i / n) * (top0 - zb + (S.classic ? 0.1 : -0.02)); const c = sect(z); a.push([0, 1, 2].map((m) => [s * (c[m][0] + 0.008), c[m][1], z])); } const g = grid(T, s > 0 ? a : a.map((r) => r.slice().reverse()), false); parts.push(g); } }
    const trim = []; for (const s of [-1, 1]) trim.push(pipe(T, CZ.map((z) => [s * (cw / 2 * 1.03 + 0.008), deck(z) + 0.004, z]), 0.014, 30, 5));
    return { body, cabin, roof: join(T, parts), trim: join(T, trim), S, deck, wide, low, zf, zb, belt };
  }
  function dress(T, g, k, kind, q, m, box) {
    const S = q.S, L2 = k.L / 2, by = 0.33 + k.H / 2, cy = (r, d, seg = 20) => new T.CylinderGeometry(r, r, d, seg).rotateX(Math.PI / 2), add = (geo, mat, x, y, z) => { const o = new T.Mesh(geo, mat); o.position.set(x, y, z); g.add(o); return o; };
    add(q.roof, m.paint, 0, 0, 0).castShadow = true; add(q.trim, m.chrome, 0, 0, 0); box(g, k.W - 0.62, k.H - 0.02, k.L - 0.3, m.dark, 0, 0.29 + k.H / 2 - 0.06, 0, false); // floor and wheel wells
    for (const s of [-1, 1]) {
      const zl = L2 - 0.075, xl = k.W / 2 - 0.4;
      if (S.classic) { for (const o of [0, 0.24]) { add(cy(0.115, 0.1), m.chrome, s * (xl + 0.06 - o), by + 0.07, zl + 0.05); add(cy(0.092, 0.12), m.head, s * (xl + 0.06 - o), by + 0.07, zl + 0.055); } for (let i = 0; i < 3; i++) box(g, 0.13, 0.15, 0.06, m.tail, s * (0.36 + i * 0.17), by + 0.1, -L2 - 0.005, false); }
      else { const h = box(g, 0.42, kind === 'suv' ? 0.17 : 0.11, 0.12, m.head, s * xl, by + 0.1, zl - 0.01, false); h.rotation.y = s * 0.3; h.rotation.z = s * 0.08; box(g, 0.3, 0.05, 0.05, m.head, s * (xl - 0.02), 0.42, zl + 0.05, false); const t = box(g, 0.46, 0.12, 0.1, m.tail, s * (xl + 0.02), by + 0.15, -zl + 0.005, false); t.rotation.y = -s * 0.28; }
      const zm = q.zf - 0.42, xm = k.W / 2 + 0.06; add(new T.SphereGeometry(0.1, 12, 8).scale(1.15, 0.72, 0.6), S.classic ? m.chrome : m.paint, s * xm, q.belt + 0.1, zm); box(g, 0.14, 0.03, 0.05, S.classic ? m.chrome : m.dark, s * (xm - 0.1), q.belt + 0.04, zm, false);
      for (const z of [q.zf - 0.5, k.cab[3] - 0.14, ...(S.classic ? [] : [k.cab[3] - 1.02])]) box(g, 0.012, k.H * 0.62, 0.014, m.dark, s * (q.wide(z) - 0.004), by + 0.06, z, false);
      for (const z of S.classic ? [k.cab[3] + 0.06] : [k.cab[3] + 0.04, k.cab[3] - 0.86]) box(g, 0.035, 0.03, 0.17, m.chrome, s * (q.wide(z) + 0.004), q.belt - 0.17, z, false);
      box(g, 0.05, 0.09, k.L - 2.85, S.classic ? m.chrome : m.dark, s * (k.W / 2 * 0.965), 0.3, 0, false);
    }
    const bar = (z, y, mat, r) => { const w = k.W / 2 * 0.9, d = Math.sign(z), o = new T.Mesh(pipe(T, [[-w, y, z - d * 0.24], [-w * 0.82, y, z - d * 0.05], [0, y, z], [w * 0.82, y, z - d * 0.05], [w, y, z - d * 0.24]], r, 26, 8), mat); o.castShadow = true; g.add(o); };
    bar(L2 + 0.05, 0.43, S.classic ? m.chrome : m.dark, S.classic ? 0.075 : 0.09); bar(-L2 - 0.05, 0.45, S.classic ? m.chrome : m.dark, S.classic ? 0.075 : 0.09);
    if (S.classic) { box(g, k.W * 0.4, 0.17, 0.05, m.dark, 0, by + 0.07, L2 + 0.01, false); for (let i = 0; i < 4; i++) box(g, k.W * 0.38, 0.012, 0.02, m.chrome, 0, by + 0.01 + i * 0.04, L2 + 0.04, false); box(g, 0.62, 0.07, 0.8, m.paint, 0, q.belt + 0.05, q.zf + 0.55, false); box(g, 0.5, 0.045, 0.04, m.dark, 0, q.belt + 0.055, q.zf + 0.96, false); }
  }
  return { has: (k) => !!SHAPE[k], geos, dress };
})();
