/* DSAT CITY: speedboat, jet ski and tow truck. All shapes are original and built in code. Front = +z. */
window.DSAT_RIDES = (() => {
  'use strict';
  const KINDS = {
    boat: { L: 7.6, W: 2.7, H: 0.75, cab: [1.6, 0.6, 1.2, -0.4], max: 40, acc: 13, name: 'WAVE RUNNER 28', boat: true, own: true },
    jetski: { L: 3.2, W: 1.2, H: 0.55, cab: [0.5, 0.3, 0.6, -0.35], max: 36, acc: 17, name: 'SPLASH JET', boat: true, own: true, two: true },
    tow: { L: 6.4, W: 2.2, H: 1.0, cab: [1.9, 0.85, 1.5, 1.0], max: 36, acc: 10, name: 'RUSTY TOW TRUCK', desi: true, own: true, tow: true },
  };
  function hull(T, L, W, H, y0) { // pointed bow, V bottom, flat stern
    const n = 18, rows = [], p = [], ix = [];
    for (let i = 0; i <= n; i++) { const t = i / n, z = -L / 2 + t * L, w = (W / 2) * (t < 0.55 ? 0.94 + 0.06 * Math.sin(t * 2.8) : Math.pow(Math.max(0, 1 - Math.pow((t - 0.55) / 0.45, 2.1)), 0.62)), top = y0 + H + 0.32 * t * t, keel = y0 - 0.32 + 0.62 * Math.pow(t, 4); rows.push([[-w, top], [-w * 1.02, top - 0.12], [-w * 0.86, y0 + 0.12 + 0.3 * t * t], [0, keel], [w * 0.86, y0 + 0.12 + 0.3 * t * t], [w * 1.02, top - 0.12], [w, top]].map((q) => [q[0], q[1], z])); }
    for (const r of rows) for (const q of r) p.push(...q); const m = 7; for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + 1, c = a + m, d = c + 1; ix.push(a, c, b, b, c, d); }
    const o = p.length / 3; for (const q of rows[0]) p.push(...q); for (let j = 1; j < m - 1; j++) ix.push(o, o + j, o + j + 1);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return { g, rows };
  }
  function make(T, M, kind, color) {
    const g = new T.Group(), paint = new T.MeshStandardMaterial({ color, roughness: 0.22, metalness: 0.25, side: T.DoubleSide }), white = M(0xf4f4f1, { roughness: 0.35 }), dark = M(0x1a1d21, { roughness: 0.5 }), chrome = M(0xcfd4d8, { metalness: 0.95, roughness: 0.15 }), wheels = [], fronts = [];
    const b = (w, h, d, m, x, y, z, rx = 0, ry = 0) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.set(rx, ry, 0); o.castShadow = true; g.add(o); return o; };
    const cy = (r, h, m, x, y, z, rz = 0, rx = 0) => { const o = new T.Mesh(new T.CylinderGeometry(r, r, h, 16), m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); o.castShadow = true; g.add(o); return o; };
    const drv = new T.Group(); { const t = new T.Mesh(new T.BoxGeometry(0.42, 0.5, 0.26), M(0x2b3442)), h = new T.Mesh(new T.SphereGeometry(0.14, 12, 9), M(0xc08559)); h.position.y = 0.42; drv.add(t, h); drv.visible = false; }
    if (KINDS[kind].boat) {
      const k = KINDS[kind], s = hull(T, k.L, k.W, k.H, 0.12), h = new T.Mesh(s.g, paint); h.castShadow = true; g.add(h);
      const fl = [], fi = [], sink = kind === 'boat' ? 0.42 : 0.05; s.rows.forEach((r) => fl.push(r[0][0] * 0.98, r[0][1] - sink, r[0][2], r[6][0] * 0.98, r[6][1] - sink, r[6][2])); for (let i = 0; i < s.rows.length - 1; i++) { const a = i * 2; fi.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      const f = new T.BufferGeometry(); f.setAttribute('position', new T.Float32BufferAttribute(fl, 3)); f.setIndex(fi); f.computeVertexNormals(); const deck = new T.Mesh(f, kind === 'boat' ? M(0xc9a878, { roughness: 0.8 }) : white); deck.material.side = T.DoubleSide; g.add(deck);
      if (kind === 'boat') {
        const fore = new T.Mesh(f.clone(), white); fore.position.set(0, 0.43, 0); fore.geometry.setIndex(fi.slice(Math.floor(fi.length * 0.62 / 6) * 6)); fore.material.side = T.DoubleSide; g.add(fore);
        for (const sx of [-1, 1]) { const pts = s.rows.map((r) => new T.Vector3(sx * r[6][0], r[6][1] + 0.03, r[6][2])); g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 30, 0.055, 6), chrome)); b(0.5, 0.42, 0.5, white, sx * 0.62, 0.72, -0.55); b(0.5, 0.6, 0.12, white, sx * 0.62, 1.15, -0.82, 0.12); }
        b(2.2, 0.45, 0.6, white, 0, 0.72, -2.6); b(2.2, 0.55, 0.14, paint, 0, 1.1, -2.95, 0.15); b(1.0, 0.5, 0.4, dark, 0.62, 0.98, 0.62, -0.35); const gl = new T.Mesh(new T.CylinderGeometry(1.15, 1.3, 0.62, 20, 1, true, -1.15, 2.3), new T.MeshStandardMaterial({ color: 0x24394a, metalness: 0.7, roughness: 0.06, transparent: true, opacity: 0.55, side: T.DoubleSide })); gl.position.set(0, 1.42, 0.05); g.add(gl);
        const w = new T.Mesh(new T.TorusGeometry(0.19, 0.025, 6, 18), dark); w.position.set(0.62, 1.2, 0.36); w.rotation.x = -0.45; g.add(w); for (const sx of [-0.5, 0.5]) { b(0.42, 0.62, 0.5, dark, sx, 1.02, -3.95); b(0.16, 0.9, 0.2, dark, sx, 0.35, -4.0); } drv.position.set(0.62, 1.25, -0.5);
      } else { b(0.5, 0.36, 1.5, dark, 0, 0.92, -0.45); b(0.62, 0.36, 0.8, paint, 0, 0.98, 0.55, -0.35); b(0.85, 0.05, 0.05, dark, 0, 1.28, 0.32); b(0.4, 0.2, 0.05, dark, 0, 1.24, 0.6, -0.6); drv.position.set(0, 1.36, -0.35); }
      const wm = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide }); g.userData.wake = wm;
      const wg = new T.BufferGeometry(); const a = k.W / 2, L2 = k.L / 2; wg.setAttribute('position', new T.Float32BufferAttribute([a * 0.6, 0.12, L2 * 0.4, a * 1.2, 0.1, L2 * 0.2, a * 3.4, 0.1, -L2 * 4, a * 2.3, 0.1, -L2 * 4, -a * 0.6, 0.12, L2 * 0.4, -a * 1.2, 0.1, L2 * 0.2, -a * 3.4, 0.1, -L2 * 4, -a * 2.3, 0.1, -L2 * 4, -a * 0.7, 0.13, -L2, a * 0.7, 0.13, -L2, a * 0.5, 0.1, -L2 * 3.4, -a * 0.5, 0.1, -L2 * 3.4], 3)); wg.setIndex([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 8, 9, 10, 8, 10, 11]); const wk = new T.Mesh(wg, wm); wk.userData.noMerge = true; g.add(wk);
    } else {
      b(2.0, 0.34, 6.1, dark, 0, 0.72, 0); b(2.1, 0.62, 1.55, paint, 0, 1.12, 2.35); b(2.0, 0.08, 1.4, paint, 0, 1.46, 2.35, 0.04); b(2.1, 0.8, 1.5, paint, 0, 1.2, 0.95); b(1.9, 0.08, 1.35, paint, 0, 2.34, 0.85); for (const sx of [-1, 1]) for (const [z, r] of [[1.62, -0.5], [0.2, 0.05]]) b(0.08, 0.86, 0.08, paint, sx * 0.93, 1.95, z - (r < 0 ? 0.15 : 0), r);
      const gm = new T.MeshStandardMaterial({ color: 0x1d2a33, metalness: 0.6, roughness: 0.08 }); b(1.78, 0.78, 0.04, gm, 0, 1.94, 1.5, -0.45); b(1.78, 0.66, 0.04, gm, 0, 1.94, 0.18); for (const sx of [-1, 1]) b(0.04, 0.64, 1.1, gm, sx * 0.94, 1.94, 0.78);
      b(1.5, 0.36, 0.08, dark, 0, 1.12, 3.14); for (let i = 0; i < 5; i++) b(1.4, 0.03, 0.03, chrome, 0, 1.0 + i * 0.06, 3.19); b(2.2, 0.2, 0.2, chrome, 0, 0.68, 3.2); const lamp = new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d0, emissiveIntensity: 0.7 }), red = new T.MeshStandardMaterial({ color: 0x660000, emissive: 0xff2020, emissiveIntensity: 0.6 }); for (const sx of [-1, 1]) { b(0.24, 0.24, 0.06, lamp, sx * 0.86, 1.14, 3.15); b(0.2, 0.14, 0.05, red, sx * 0.88, 0.86, -3.08); }
      const steel = M(0x6f7478, { metalness: 0.6, roughness: 0.5 }), amber = new T.MeshStandardMaterial({ color: 0xff9a1f, emissive: 0xff7a00, emissiveIntensity: 0.9 }); b(2.15, 0.12, 3.1, steel, 0, 0.98, -1.5); for (const sx of [-1, 1]) { b(0.2, 0.42, 3.0, paint, sx * 1.0, 1.1, -1.5); b(0.12, 1.3, 0.12, steel, sx * 0.55, 1.65, -0.35, 0.18); b(0.1, 0.1, 2.9, steel, sx * 0.3, 1.95, -1.95, 0.4); } b(1.3, 0.12, 0.12, steel, 0, 2.25, -0.25); b(0.8, 0.14, 0.14, steel, 0, 2.5, -3.3); cy(0.16, 0.7, dark, 0, 1.3, -0.7, Math.PI / 2); cy(0.02, 1.5, dark, 0, 1.75, -3.35); b(1.5, 0.12, 0.16, steel, 0, 0.98, -3.4); b(1.5, 0.16, 0.26, amber, 0, 2.47, 0.85);
      for (const z of [2.15, -1.75]) for (const sx of [-1, 1]) { const pv = new T.Group(); pv.position.set(sx * 0.98, 0.45, z); g.add(pv); const w = new T.Group(); pv.add(w); const ty = new T.Mesh(new T.CylinderGeometry(0.45, 0.45, 0.3, 20).rotateZ(Math.PI / 2), M(0x151617, { roughness: 0.95 })), ri = new T.Mesh(new T.CylinderGeometry(0.24, 0.24, 0.32, 8).rotateZ(Math.PI / 2), chrome); ty.castShadow = true; w.add(ty, ri); wheels.push(w); if (z > 0) fronts.push(pv); } drv.position.set(0.42, 1.72, 0.75);
    }
    g.add(drv); return { group: g, wheels, fronts, driverMesh: drv, paint };
  }
  return { KINDS, make };
})();
