/* DSAT CITY car bodies: smooth lofted shells with real proportions, wheel openings, wrapped lamps, panel gaps, a glass cabin,
   pillars, grille and bumpers. Used for sedan, taxi, police, SUV, van, sports and muscle cars. All shapes are original. */
window.DSAT_CARS = (() => {
  'use strict';
  // cut: windscreen base, roof front, roof rear, rear window base (metres from the cabin centre); tp: how far the roof leans in
  const FOUR = { hood: 0.15, tail: 0.04, crown: 0.045, tp: 0.79, cut: [1.5, 0.5, -0.72, -1.72], panel: 0.36, doors: [1.12, 0.02, -1.02], bow: 0.26 };
  const SHAPE = {
    sedan: FOUR, taxi: FOUR, police: FOUR,
    suv: { hood: 0.11, tail: 0.02, crown: 0.045, tp: 0.86, cut: [1.5, 0.78, -1.75, -2.02], panel: 0.2, doors: [1.14, 0.04, -1.05], bow: 0.2, tall: true },
    van: { hood: 0.16, tail: 0.0, crown: 0.03, tp: 0.93, cut: [0.62, -0.3, -3.92, -4.1], panel: 2.75, doors: [0.2, -0.95], bow: 0.18, tall: true },
    sport: { hood: 0.17, tail: -0.03, crown: 0.05, tp: 0.74, cut: [1.42, 0.25, -0.45, -1.72], panel: 0.55, doors: [0.98, -0.42], bow: 0.34, two: true },
    muscle: { hood: 0.07, tail: 0.02, crown: 0.05, tp: 0.78, cut: [1.2, 0.35, -0.5, -1.5], panel: 0.42, doors: [0.92, -0.46], bow: 0.12, classic: true, two: true },
  };
  const cl01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t), smooth = (t) => { t = cl01(t); return t * t * (3 - 2 * t); };
  function grid(T, rows) { // rows of [x,y,z] lists -> smooth indexed mesh
    const n = rows[0].length, p = [], ix = []; for (const r of rows) for (const v of r) p.push(v[0], v[1], v[2]);
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + 1, c = a + n, d = c + 1; ix.push(a, b, c, b, d, c); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
  }
  function join(T, list) { const p = [], n = []; for (let g of list) { g = g.index ? g.toNonIndexed() : g; const a = g.attributes.position.array, b = g.attributes.normal.array; for (let i = 0; i < a.length; i++) { p.push(a[i]); n.push(b[i]); } } const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(p, 3)); o.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); return o; }
  const pipe = (T, pts, r, seg = 24, side = 6) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((q) => new T.Vector3(...q))), seg, r, side, false);
  // width of the side at height t (0 = sill, 1 = shoulder): tucked sill, full middle, a crease under the windows
  const PROF = [[0, 0.925], [0.1, 0.955], [0.3, 0.982], [0.52, 0.992], [0.7, 1], [0.78, 0.996], [0.86, 0.975], [1, 0.925]];
  const prof = (t) => { t = cl01(t); for (let i = 1; i < PROF.length; i++) if (t <= PROF[i][0]) { const a = PROF[i - 1], b = PROF[i]; return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]); } return 0.925; };

  function geos(T, k, kind) {
    const S = SHAPE[kind], L2 = k.L / 2, W2 = k.W / 2, belt = 0.33 + k.H, [cw, ch, cl, cz] = k.cab, wz = L2 - 0.85, ar = S.tall ? 0.45 : 0.42, SILL = S.tall ? 0.3 : 0.24;
    const zf = cz + S.cut[0], zb = Math.max(-L2 + 0.1, cz + S.cut[3]), top0 = cz + S.cut[2], top1 = cz + S.cut[1], up = (t) => 1 - Math.pow(1 - cl01(t), 1.6);
    /* ---------- lower body ---------- */
    const deck = (z) => { let y = belt; if (z > zf) y -= S.hood * Math.pow((z - zf) / (L2 - zf), 1.6); if (z < zb) y -= S.tail * (zb - z) / (L2 + zb + 0.01); const e = L2 - Math.abs(z); if (e < 0.4) y -= 0.1 * Math.pow(1 - e / 0.4, 2.2); return y; };
    const wide = (z) => { const n = Math.abs(z) / L2, e = L2 - Math.abs(z), d = Math.abs(Math.abs(z) - wz); return W2 * (0.985 - 0.035 * n ** 4 - (e < 0.3 ? 0.035 * Math.pow(1 - e / 0.3, 2) : 0)) + 0.022 * smooth((0.72 - d) / 0.3); };
    const low = (z) => { const e = L2 - Math.abs(z); let y = SILL + (e < 0.4 ? 0.06 * (1 - e / 0.4) ** 1.5 : 0); const d = Math.abs(Math.abs(z) - wz); if (d < ar) y = Math.max(y, 0.38 + Math.sqrt(ar * ar - d * d)); return y; };
    const bend = (v) => { const e = L2 - Math.abs(v[2]); if (e < 1) v[2] -= Math.sign(v[2]) * S.bow * (v[2] < 0 ? 0.7 : 1) * Math.pow(1 - Math.max(0, e), 1.6) * Math.pow(Math.min(1, Math.abs(v[0]) / W2), 2.6); return v; }; // round corners seen from above
    const zs = new Set(); for (let i = 0; i <= 40; i++) zs.add(+(-L2 + (i / 40) * k.L).toFixed(4)); for (const s of [-1, 1]) for (let i = 0; i <= 18; i++) zs.add(+(s * wz + Math.cos((i / 18) * Math.PI) * (ar + 0.0005)).toFixed(4)); for (const e of [0.03, 0.08, 0.17]) { zs.add(L2 - e); zs.add(-L2 + e); }
    const TT = [0, 0.08, 0.2, 0.36, 0.54, 0.7, 0.78, 0.87, 1];
    const ring = (z) => { const y1 = deck(z), sh = y1 - 0.085, y0 = Math.min(low(z), sh - 0.06), w = wide(z), half = [[0, y0, z], [w * 0.7, y0, z], [w * prof((y0 - SILL) / (sh - SILL)) - 0.05, y0, z]];
      for (const t of TT) { const y = y0 + (sh - y0) * t; half.push([w * prof((y - SILL) / (sh - SILL)), y, z]); }
      half.push([w * 0.9, y1 - 0.048, z], [w * 0.86, y1 - 0.018, z], [w * 0.78, y1 + S.crown * 0.1, z], [w * 0.55, y1 + S.crown * 0.6, z], [w * 0.28, y1 + S.crown * 0.92, z]);
      return [...half, [0, y1 + S.crown, z], ...half.slice(1).reverse().map((q) => [-q[0], q[1], q[2]]), [0, y0, z]]; };
    const dome = (r, d) => { let a = 9, b = 0; for (const v of r) { a = Math.min(a, v[1]); b = Math.max(b, v[1]); } const c = (a + b) / 2; return [[0.97, 0.03], [0.88, 0.062], [0.66, 0.085], [0.34, 0.096], [0, 0.1]].map(([s, o]) => r.map((v) => [v[0] * s, c + (v[1] - c) * s, v[2] + d * o])); };
    const rows = [...zs].sort((a, b) => a - b).map(ring), rear = dome(rows[0], -1).reverse(), front = dome(rows[rows.length - 1], 1), all = [...rear, ...rows, ...front];
    for (const r of all) for (const v of r) bend(v); const body = grid(T, all);

    /* ---------- put a point on the finished surface (seen from the side, the end or above) ---------- */
    const pa = body.attributes.position.array, ia = body.index.array;
    const NB = 40, bins = [0, 1, 2].map((ax) => { // triangles sorted into a grid, so that finding the surface is quick
      const A = ax === 0 ? 1 : 0, B = ax === 2 ? 1 : 2; let l0 = 1e9, l1 = 1e9, h0 = -1e9, h1 = -1e9; for (let i = 0; i < pa.length; i += 3) { const p = pa[i + A], q = pa[i + B]; if (p < l0) l0 = p; if (p > h0) h0 = p; if (q < l1) l1 = q; if (q > h1) h1 = q; }
      const s0 = NB / (h0 - l0 + 1e-6), s1 = NB / (h1 - l1 + 1e-6), cell = []; for (let i = 0; i < NB * NB; i++) cell.push([]);
      for (let i = 0; i < ia.length; i += 3) { const a = ia[i] * 3, b = ia[i + 1] * 3, c = ia[i + 2] * 3, x0 = pa[a + A], x1 = pa[b + A], x2 = pa[c + A], y0 = pa[a + B], y1 = pa[b + B], y2 = pa[c + B]; if (Math.abs((x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)) < 1e-9) continue;
        const i0 = ((Math.min(x0, x1, x2) - l0) * s0) | 0, i1 = ((Math.max(x0, x1, x2) - l0) * s0) | 0, j0 = ((Math.min(y0, y1, y2) - l1) * s1) | 0, j1 = ((Math.max(y0, y1, y2) - l1) * s1) | 0; for (let m = i0; m <= i1; m++) for (let n = j0; n <= j1; n++) cell[m * NB + n].push(i); }
      return (u, v) => { const m = Math.floor((u - l0) * s0), n = Math.floor((v - l1) * s1); return m < 0 || n < 0 || m >= NB || n >= NB ? [] : cell[m * NB + n]; }; });
    function hit(ax, u, v, dir, zc) { // ax = axis looked along; u, v = the other two coordinates in x, y, z order
      const A = ax === 0 ? 1 : 0, B = ax === 2 ? 1 : 2; let best = null;
      for (const i of bins[ax](u, v)) { const a = ia[i] * 3, b = ia[i + 1] * 3, c = ia[i + 2] * 3, x0 = pa[a + A], y0 = pa[a + B], x1 = pa[b + A], y1 = pa[b + B], x2 = pa[c + A], y2 = pa[c + B]; if (u < Math.min(x0, x1, x2) || u > Math.max(x0, x1, x2) || v < Math.min(y0, y1, y2) || v > Math.max(y0, y1, y2)) continue; const D = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2); if (Math.abs(D) < 1e-10) continue; const p = ((y1 - y2) * (u - x2) + (x2 - x1) * (v - y2)) / D, q = ((y2 - y0) * (u - x2) + (x0 - x2) * (v - y2)) / D, r = 1 - p - q; if (p < -1e-4 || q < -1e-4 || r < -1e-4) continue; const h = p * pa[a + ax] + q * pa[b + ax] + r * pa[c + ax]; if (best === null || h * dir > best * dir) best = h; }
      return best === null ? zc : best; }
    const sideX = (y, z) => hit(0, y, z, 1, W2 * 0.9), endZ = (x, y, d) => hit(2, x, y, d, d * (L2 - 0.22)), topY = (x, z) => hit(1, x, z, 1, belt);
    const out = { paint: [], dark: [], line: [], chrome: [], head: [], tail: [], white: [] };
    // a panel on the nose or tail: corners (x, y) = inner bottom, outer bottom, outer top, inner top
    const endPatch = (mat, d, c, off = 0.008, nu = 16, nv = 4) => { const a = []; for (let i = 0; i <= nu; i++) { const u = i / nu, r = []; for (let j = 0; j <= nv; j++) { const v = j / nv; let x = (c[0][0] * (1 - u) + c[1][0] * u) * (1 - v) + (c[3][0] * (1 - u) + c[2][0] * u) * v; const y = (c[0][1] * (1 - u) + c[1][1] * u) * (1 - v) + (c[3][1] * (1 - u) + c[2][1] * u) * v; let z = endZ(x, y, d); for (let t = 0; t < 40 && z * d < L2 - 0.46; t++) { x *= 0.993; z = endZ(x, y, d); } const h = Math.sign(x || 1) * 0.012, g = Math.min(3.5, Math.max(0, (z - endZ(x + h, y, d)) * d / 0.012)), l = Math.hypot(1, g); r.push([x + Math.sign(x) * off * g / l, y, z + d * off / l]); } a.push(r); } out[mat].push(face(a, 2, d)); };
    const sidePatch = (mat, s, z0, z1, y0, y1, off = 0.006, nu = 12, nv = 5, k0 = 0, k1 = 0) => { const a = []; for (let i = 0; i <= nu; i++) { const u = i / nu, r = []; for (let j = 0; j <= nv; j++) { const v = j / nv, z = z0 + (z1 - z0) * u + k0 * v * (1 - u) + k1 * v * u, y = (typeof y0 === 'function' ? y0(z) : y0) * (1 - v) + (typeof y1 === 'function' ? y1(z) : y1) * v; r.push([s * (sideX(y, z) + off), y, z]); } a.push(r); } out[mat].push(face(a, 0, s)); };
    function face(a, ax, d) { const g = grid(T, a), n = g.attributes.normal.array; let t = 0; for (let i = ax; i < n.length; i += 3) t += n[i]; return t * d < 0 ? grid(T, a.map((r) => r.slice().reverse())) : g; }
    const line = (mat, pts, r = 0.0055, seg) => out[mat].push(pipe(T, pts, r, seg || Math.max(5, Math.round(pts.length * 1.3)), 3));
    const box = (mat, x, y, z, w, h, d, ry = 0, rx = 0) => { const g = new T.BoxGeometry(w, h, d); g.rotateX(rx); g.rotateY(ry); g.translate(x, y, z); out[mat].push(g); };
    const disc = (mat, x, y, z, r, d, seg = 20) => { const g = new T.CylinderGeometry(r, r, d, seg); g.rotateX(Math.PI / 2); g.translate(x, y, z); out[mat].push(g); };

    /* ---------- glass cabin, roof and pillars ---------- */
    const rf = (z) => belt + ch * Math.min(up((zf - z) / (zf - top1)), up((z - zb) / (top0 - zb))) - 0.018 * ((z - cz) / (S.panel > 1 ? 6 : cl)) ** 2;
    const sect = (z, lift = 0) => { const y = Math.max(rf(z), belt + 0.012), t = (y - belt) / ch, xb = cw / 2 * 1.04, xt = xb - (xb - cw / 2 * S.tp) * t, b = deck(z) - 0.03, fw = z > (top0 + top1) / 2, e = cl01(fw ? (z - top1) / (zf - top1) : (top0 - z) / (top0 - zb)), bw = (x) => (fw ? 1 : -1) * 0.14 * smooth(e) * (1 - (x / xb) ** 2);
      return [[xb, b], [xb + (xt - xb) * 0.35 + 0.022 * t, b + (y - b) * 0.4], [xb + (xt - xb) * 0.75 + 0.018 * t, b + (y - b) * 0.76], [xt, y - 0.05 * t + lift], [xt * 0.92, y - 0.012 * t + lift], [xt * 0.7, y + 0.012 * t + lift], [xt * 0.35, y + 0.03 * t + lift], [0, y + 0.036 * t + lift]].map(([x, h]) => [x, h, z + bw(x)]); };
    const mir = (h) => [...h, ...h.slice(0, -1).reverse().map((q) => [-q[0], q[1], q[2]])], CZ = []; for (let i = 0; i <= 40; i++) { const u = i / 40; CZ.push(zb + (zf - zb) * u); }
    const cabin = grid(T, CZ.map((z) => mir(sect(z)))), RZ = []; for (let i = 0; i <= 16; i++) RZ.push(top0 - 0.16 + (i / 16) * (top1 - top0 + 0.3));
    const roof = [grid(T, RZ.map((z) => mir(sect(z, 0.007).slice(3))))];
    const sideStrip = (z0, z1, m0, m1, s, off, n = 8, lean = 0) => { const a = []; for (let i = 0; i <= n; i++) { const r = []; for (let m = m0; m <= m1; m++) { const c = sect(z0 + (z1 + lean * m / 3 - z0) * i / n); r.push([s * (c[m][0] + off), c[m][1], c[m][2]]); } a.push(r); } return face(a, 0, s); };
    for (const s of [-1, 1]) {
      const rail = CZ.filter((z, i) => i % 2 === 0).map((z, i, a) => { const q = sect(z)[3]; return [s * q[0], q[1] + (i === 0 || i === a.length - 1 ? -0.07 : 0.004), q[2]]; }); roof.push(pipe(T, rail, 0.036, 44, 6));                                    // A pillar, roof rail, C pillar in one line
      roof.push(sideStrip(zb + 0.04, zb + 0.04 + S.panel + (S.tall ? 0 : 0.1), 0, 3, s, 0.009, S.panel > 1 ? 16 : 8, kind === 'van' ? 0 : 0.24)); roof.push(sideStrip(zf - 0.02, zf - 0.32, 0, 2, s, 0.007, 4)); // solid C pillar, mirror corner
      if (!S.two || kind === 'van') { const zp = cz + S.doors[1]; out.dark.push(sideStrip(zp - 0.055, zp + 0.055, 0, 3, s, 0.01, 2)); } if (!S.two && kind !== 'van') out.dark.push(sideStrip(cz + S.doors[2] + 0.12, cz + S.doors[2] + 0.17, 0, 3, s, 0.008, 2));
      const sill = CZ.filter((z) => z > zb + 0.1 && z < zf - 0.08).map((z) => [s * (sect(z)[0][0] + 0.012), deck(z) + 0.012, sect(z)[0][2]]); out[S.classic ? 'chrome' : kind === 'sedan' || kind === 'suv' ? 'chrome' : 'dark'].push(pipe(T, sill, 0.011, 30, 5));
    }
    { const a = []; for (let i = 0; i <= 12; i++) { const x = -0.92 + i * 1.84 / 12, q = cw / 2 * 1.04 * x, z = zf + 0.14 * (1 - x * x); a.push([q, topY(q, z) + 0.012, z - 0.01]); } out.dark.push(pipe(T, a, 0.026, 22, 6)); for (const s of [0.12, -0.5]) out.dark.push(pipe(T, [[s, belt + 0.075, zf + 0.09], [s + 0.24, belt + 0.09, zf + 0.075], [s + 0.5, belt + 0.085, zf + 0.045]], 0.009, 8, 4)); } // scuttle and wipers

    /* ---------- panel gaps ---------- */
    const hw = W2 * 0.76, hood = [], boot = [];
    for (const s of [-1, 1]) {
      const D = S.doors.map((d) => cz + d), y0 = SILL + 0.12;
      D.forEach((z, i) => { const p = [], lean = i === 0 ? 0.05 : i === D.length - 1 ? -0.12 : 0; for (let n = 0; n <= 9; n++) { const y = y0 + (belt - 0.055 - y0) * n / 9, q = z - lean * (n / 9 - 0.5); const d = Math.abs(Math.abs(q) - wz), arch = 0.38 + Math.sqrt(Math.max(0, 0.27 - d * d)); if (d < 0.52 && y < arch) continue; p.push([s * (sideX(y, q) + 0.001), y, q]); } if (p.length > 2) line('line', p, 0.0075); });
      { const p = []; for (let n = 0; n <= 12; n++) { const z = D[0] + (Math.max(D[D.length - 1], -wz + 0.53) - D[0]) * n / 12; p.push([s * (sideX(y0, z) + 0.001), y0, z]); } line('line', p, 0.007); }
      for (let i = 0; i < D.length - 1; i++) { const z = D[i + 1] + 0.17, y = belt - 0.2, x = sideX(y, z); box(S.classic || kind === 'suv' ? 'chrome' : 'paint', s * (x + 0.026), y, z, 0.022, 0.03, 0.2); box('line', s * (x + 0.004), y - 0.004, z, 0.008, 0.052, 0.15); }
      const e = L2 - 0.36; { const p = []; for (let i = 0; i <= 10; i++) { const z = zf + 0.02 + (e - zf) * i / 10; p.push([s * hw * (1 - 0.1 * i / 10), 0, z]); } for (const q of p) q[1] = topY(q[0], q[2]) + 0.001; line('line', p, 0.0065); }
      // black sill, wheel arch lining
      if (kind !== 'van') { const a = []; for (let i = 0; i <= 10; i++) { const z = -wz + ar + 0.06 + (2 * wz - 2 * ar - 0.12) * i / 10; a.push([s * (sideX(SILL + 0.05, z) + 0.004), SILL + 0.045, z]); } out.dark.push(pipe(T, a, 0.045, 14, 6)); }
      for (const q of [-1, 1]) { const a = []; for (let i = 0; i <= 18; i++) { const t = i / 18 * Math.PI, z = q * wz + Math.cos(t) * (ar - 0.004), y = 0.38 + Math.sin(t) * (ar - 0.004); const x = sideX(Math.min(y + 0.03, belt - 0.1), z); a.push([[s * (x - 0.012), y, z], [s * (x - 0.36), y, z]]); } out.dark.push(grid(T, a), grid(T, a.map((r) => r.slice().reverse()))); if (S.tall) out.dark.push(pipe(T, a.map((r) => [r[0][0] + s * 0.012, r[0][1] + 0.02, r[0][2]]), 0.03, 26, 5)); }
      // mirror
      { const z = zf - 0.36, x = cw / 2 * 1.04; const m = new T.SphereGeometry(0.11, 14, 10); m.scale(1.05, 0.68, 0.72); m.translate(s * (x + 0.15), belt + 0.12, z); out[S.classic ? 'chrome' : 'paint'].push(m); box('dark', s * (x + 0.05), belt + 0.06, z, 0.14, 0.035, 0.06); box('chrome', s * (x + 0.15), belt + 0.12, z - 0.074, 0.15, 0.09, 0.012); }
    }
    { const z = L2 - 0.36, p = []; for (let i = 0; i <= 14; i++) { const x = (-1 + i / 7) * hw * 0.9; p.push([x, topY(x, z + 0.1 * (1 - (i / 7 - 1) ** 2)) + 0.001, z + 0.1 * (1 - (i / 7 - 1) ** 2)]); } if (!S.classic) line('line', p, 0.0065); }
    if (!S.tall && zb - (-L2) > 0.4) for (const z of [zb - 0.1]) { const p = []; for (let i = 0; i <= 12; i++) { const x = (-1 + i / 6) * hw; p.push([x, topY(x, z) + 0.001, z]); } line('line', p, 0.0065); for (const s of [-1, 1]) line('line', [0, 1, 2, 3, 4].map((i) => { const q = z - (z + L2 - 0.12) * i / 4; return [s * hw, topY(s * hw, q) + 0.001, q]; }), 0.0065); }

    /* ---------- nose ---------- */
    const yh = deck(L2 - 0.3) - 0.125, W = W2;
    if (S.classic) {
      endPatch('line', 1, [[-W * 0.86, yh - 0.12], [W * 0.86, yh - 0.12], [W * 0.84, yh + 0.045], [-W * 0.84, yh + 0.045]], 0.006, 20, 3);
      for (const s of [-1, 1]) for (const x of [0.76, 0.55]) { const q = s * W * x, z = endZ(q, yh - 0.04, 1); disc('chrome', q, yh - 0.038, z + 0.01, 0.088, 0.05); disc('head', q, yh - 0.038, z + 0.02, 0.072, 0.05); }
      for (let i = 0; i < 4; i++) line('chrome', [-1, -0.5, 0, 0.5, 1].map((t) => { const x = t * W * 0.42, y = yh - 0.095 + i * 0.038; return [x, y, endZ(x, y, 1) + 0.014]; }), 0.006);
    } else {
      const lt = kind === 'sport' ? 0.75 : 1, hy = yh - (S.tall ? 0.03 : 0), hh = (S.tall ? 0.15 : 0.105) * lt;
      for (const s of [-1, 1]) {
        const q = (a, b) => [s * W * a, b]; endPatch('line', 1, [q(0.5, hy - hh * 0.62), q(0.93, hy - hh * 0.3), q(0.94, hy + hh * 0.62), q(0.52, hy + hh * 0.35)], 0.006, 22, 5);     // dark lamp housing round the corner
        endPatch('head', 1, [q(0.53, hy - hh * 0.5), q(0.92, hy - hh * 0.2), q(0.922, hy - hh * 0.02), q(0.53, hy - hh * 0.3)], 0.016, 22, 2);                                         // light strip
        for (const [x, r] of [[0.62, 0.036], [0.76, 0.034]]) { const y = hy + hh * 0.16, z = endZ(s * W * x, y, 1); const b = new T.SphereGeometry(r * (S.tall ? 1.25 : 1), 14, 10); b.scale(1, 1, 0.5); b.translate(s * W * x, y, z + 0.004); out.head.push(b); }
        endPatch('dark', 1, [q(0.62, SILL + 0.14), q(0.86, SILL + 0.16), q(0.84, SILL + 0.27), q(0.68, SILL + 0.25)], 0.006, 6, 2); const z = endZ(s * W * 0.75, SILL + 0.2, 1); disc('head', s * W * 0.75, SILL + 0.2, z + 0.008, 0.034, 0.02, 14);
      }
      const g0 = hy - hh * (S.tall ? 1 : 0.75), g1 = hy + hh * 0.42, gw = W * (kind === 'sport' ? 0.36 : 0.43); if (kind !== 'sport') { endPatch('line', 1, [[-gw * 0.86, g0], [gw * 0.86, g0], [gw, g1], [-gw, g1]], 0.006, 20, 5); const n = S.tall ? 4 : 4; for (let i = 0; i <= n; i++) { const v = i / n, w = gw * (0.86 + 0.14 * v), y = g0 + (g1 - g0) * v; line(i === 0 || i === n || kind !== 'police' ? 'chrome' : 'dark', [-1, -0.6, 0, 0.6, 1].map((t) => [t * w, y, endZ(t * w, y, 1) + 0.015]), i === 0 || i === n ? 0.009 : 0.0045); } for (const s of [-1, 1]) line('chrome', [[s * gw * 0.86, g0, endZ(s * gw * 0.86, g0, 1) + 0.012], [s * gw, g1, endZ(s * gw, g1, 1) + 0.012]], 0.009, 3); }
      endPatch('dark', 1, [[-W * 0.52, SILL + 0.1], [W * 0.52, SILL + 0.1], [W * 0.58, SILL + 0.21], [-W * 0.58, SILL + 0.21]], 0.006, 12, 3);
    }
    /* ---------- tail ---------- */
    const yt = deck(-L2 + 0.3) - (kind === 'van' ? 0.24 : S.tall ? 0.17 : 0.14), th = kind === 'van' ? 0.2 : S.tall ? 0.13 : kind === 'sport' ? 0.055 : 0.085;
    for (const s of [-1, 1]) {
      const q = (a, b) => [s * W * a, b];
      if (S.classic) for (let i = 0; i < 3; i++) { const x = 0.4 + i * 0.16; endPatch('tail', -1, [q(x, yt - 0.06), q(x + 0.13, yt - 0.06), q(x + 0.13, yt + 0.06), q(x, yt + 0.06)], 0.012, 3, 2); }
      else { const a = kind === 'van' ? 0.82 : 0.5; endPatch('line', -1, [q(a - 0.02, yt - th * 0.62), q(0.955, yt - th * 0.72), q(0.955, yt + th * 0.72), q(a - 0.02, yt + th * 0.55)], 0.005, 22, 5); endPatch('tail', -1, [q(a, yt - th * 0.45), q(0.95, yt - th * 0.58), q(0.95, yt + th * 0.6), q(a, yt + th * 0.42)], 0.014, 22, 5); if (kind !== 'sport') endPatch('white', -1, [q(a + 0.05, yt - th * 0.16), q(a + 0.17, yt - th * 0.18), q(a + 0.17, yt + th * 0.12), q(a + 0.05, yt + th * 0.1)], 0.02, 6, 1); }
      const x = s * W * (kind === 'sport' || S.classic ? 0.5 : 0.62); if (S.classic || kind !== 'van' && (s > 0 || kind !== 'taxi')) { const z = endZ(x, SILL + 0.1, -1); disc('chrome', x, SILL + 0.045, z + 0.02, 0.042, 0.16, 16); disc('line', x, SILL + 0.045, z + 0.018, 0.033, 0.165, 14); }
    }
    if (!S.classic) { endPatch('dark', -1, [[-W * 0.6, SILL + 0.09], [W * 0.6, SILL + 0.09], [W * 0.68, SILL + 0.2], [-W * 0.68, SILL + 0.2]], 0.006, 12, 2); if (kind === 'sedan' || kind === 'suv') line('chrome', [-1, -0.5, 0, 0.5, 1].map((t) => [t * W * 0.44, yt + th * 0.3, endZ(t * W * 0.44, yt + th * 0.3, -1) - 0.01]), 0.011); }
    // bumper gap line round both ends
    if (!S.classic) for (const d of [-1, 1]) { const y = SILL + (S.tall ? 0.34 : 0.27), p = []; for (let i = 0; i <= 12; i++) { const x = (-1 + i / 6) * W * 0.8; p.push([x, y, endZ(x, y, d) + d * 0.003]); } line('line', p, 0.0075, 22); }
    if (S.classic) for (const d of [-1, 1]) { const p = []; for (let i = 0; i <= 12; i++) { const t = -1 + i / 6, x = t * W * 0.95; p.push([x, 0.46, endZ(x * 0.97, 0.46, d) + d * 0.035]); } out.chrome.push(pipe(T, p, 0.058, 28, 8)); }
    if (S.classic) { box('paint', 0, belt + 0.07, zf + 0.6, 0.6, 0.07, 0.75); box('line', 0, belt + 0.075, zf + 0.98, 0.48, 0.045, 0.03); }
    if (kind === 'sport') { box('dark', 0, belt + 0.2, -L2 + 0.24, k.W * 0.84, 0.035, 0.3, 0, -0.1); for (const s of [-0.55, 0.55]) box('dark', s, belt + 0.1, -L2 + 0.26, 0.05, 0.2, 0.14); }
    if (kind === 'suv') for (const s of [-1, 1]) { const p = [0, 1, 2, 3, 4, 5].map((i) => { const z = top0 + 0.05 + (top1 - top0 - 0.1) * i / 5, q = sect(z)[4]; return [s * q[0], q[1] + (i === 0 || i === 5 ? 0.02 : 0.075), z]; }); out.dark.push(pipe(T, p, 0.02, 24, 6)); }
    if (kind === 'police') for (const s of [-1, 1]) sidePatch('white', s, cz + S.doors[2] + 0.08, cz + S.doors[0], SILL + 0.14, belt - 0.07, 0.003, 14, 6);
    if (kind === 'taxi') for (const s of [-1, 1]) sidePatch('dark', s, -wz + 0.55, wz - 0.55, belt - 0.34, belt - 0.27, 0.004, 14, 1);
    if (!S.tall && !S.classic) { const f = new T.BoxGeometry(0.03, 0.05, 0.13); f.translate(0, rf(top0) + 0.055, top0 + 0.1); out.paint.push(f); } // roof antenna
    const det = {}; for (const m in out) if (out[m].length) det[m] = join(T, out[m]);
    return { body, cabin, roof: join(T, roof), det, S, belt };
  }
  function dress(T, g, k, kind, q, m, box) {
    const add = (geo, mat, sh) => { const o = new T.Mesh(geo, mat); o.castShadow = !!sh; g.add(o); return o; };
    add(q.roof, m.paint, true); for (const n in q.det) if (m[n]) add(q.det[n], m[n]); box(g, k.W - 0.64, k.H - 0.22, k.L - 1, m.dark, 0, 0.29 + (k.H - 0.22) / 2, 0, false); // floor
  }
  return { has: (k) => !!SHAPE[k], geos, dress };
})();
