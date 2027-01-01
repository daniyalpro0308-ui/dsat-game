/* DSAT CITY: Sunset Road (petrol pump, fire station, restaurant, night club, clothes shop), a forest, two islands,
   clothes, crouching, footsteps, sea and rain sounds, umbrellas, people who cross the road and visit buildings,
   car light beams and the firefighter job. All shapes and signs are original and built in code. */
window.DSAT_LIFE = { install(ctx, kit) {
  'use strict';
  const { T, scene, camera, WX, A } = ctx, { bx, tube, flat, at, flush, poly, leaves, solid, rnd, rr } = kit;
  const group = new T.Group(), wild = new T.Group(), sea = new T.Group(); group.name = 'sunset-road'; const TAU = Math.PI * 2, pk = (a) => a[Math.floor(rnd() * a.length)], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem('dsatcity_' + k) || 'null'); localStorage.setItem('dsatcity_' + k, JSON.stringify(v)); } catch (e) { /* storage blocked */ } return null; };

  /* ---------- signs ---------- */
  function sign(parent, text, bg, fg, x, y, z, w, h, ry, glow) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w); const q = c.getContext('2d'); q.fillStyle = bg; q.fillRect(0, 0, c.width, c.height); q.strokeStyle = fg; q.lineWidth = 10; q.strokeRect(12, 12, c.width - 24, c.height - 24);
    let px = c.height * 0.62; q.textAlign = 'center'; q.textBaseline = 'middle'; do { q.font = '900 ' + px + 'px Oswald, Impact, sans-serif'; px -= 4; } while (q.measureText(text).width > c.width * 0.9 && px > 20); q.fillStyle = fg; q.fillText(text, c.width / 2, c.height * 0.54);
    const t = new T.CanvasTexture(c); t.anisotropy = 4; const m = new T.Mesh(new T.PlaneGeometry(w, h), glow ? new T.MeshBasicMaterial({ map: t }) : new T.MeshStandardMaterial({ map: t, roughness: 0.6 })); m.position.set(x, y, z); m.rotation.y = ry || 0; parent.add(m); return m;
  }

  /* ---------- Sunset Road: x 303..502, middle line z = -148 ---------- */
  const RZ = -148, XA = 303, XB = 502;
  at(0, 0); for (let x = XA - 8; x < XB; x += 9) flat('asphalt', x, RZ - 6, Math.min(XB, x + 9), RZ + 6, 0.02, '#8d8f94'); flat('pave', XA, RZ - 10, XB, RZ - 6, 0.06, '#c9c4ba'); flat('pave', XA, RZ + 6, XB, RZ + 10, 0.06, '#c9c4ba'); flat('asphalt', XB - 2, RZ - 10, XB + 16, RZ + 10, 0.015, '#8d8f94');
  for (let x = XA; x < XB - 4; x += 7) bx('paint', x + 2, 0.03, RZ, 3.4, 0.02, 0.18, '#e9c23a'); for (const x of [360, 402, 455]) for (let k = -5; k <= 5; k += 1.25) bx('paint', x, 0.035, RZ + k, 3, 0.02, 0.6, '#ece9e0');
  for (let x = 312; x < XB; x += 27) for (const s of [-1, 1]) { at(x, RZ + s * 9.3); tube('metal', [0, 0, 0], [0, 6.2, 0], 0.11, 0.07, '#2a2d31', 8); bx('metal', 0, 6.2, -s * 0.9, 0.12, 0.1, 1.9, '#2a2d31'); bx('glow', 0, 6.1, -s * 1.7, 0.35, 0.08, 0.7, '#ffe2ae'); solid(x, RZ + s * 9.3, 0.35, 0.35, 6); }
  // a plain modern building: glass front towards the road (front = +z in local space)
  function block(x, z, ry, w, h, d, col, trim, door = 3) {
    at(x, z, ry); const f = d / 2; bx('plaster', 0, h / 2, 0, w, h, d, col); bx('plaster', 0, h + 0.15, 0, w + 0.5, 0.35, d + 0.5, trim); bx('stone', 0, 0.3, 0, w + 0.12, 0.6, d + 0.12, '#8f8a80');
    const n = Math.max(2, Math.round(w / 4)); for (let fl = 0; fl < Math.floor(h / 3.6); fl++) for (let i = 0; i < n; i++) { const u = -w / 2 + (i + 0.5) * w / n, y = 1.9 + fl * 3.6; if (!fl && Math.abs(u) < door) continue; bx('metal', u, y, f + 0.03, w / n - 0.7, fl ? 1.9 : 2.6, 0.1, '#23272b'); bx(rnd() < 0.5 ? 'lit' : 'glass', u, y, f + 0.07, w / n - 0.95, fl ? 1.65 : 2.35, 0.08, '#4b5d68'); }
    bx('metal', 0, 1.45, f + 0.05, door * 0.9, 2.9, 0.12, '#1b1e22'); for (const s of [-1, 1]) bx('glass', s * door * 0.21, 1.4, f + 0.1, door * 0.38, 2.6, 0.08, '#5a7482');
    const side = Math.abs(Math.sin(ry)) > 0.5; solid(x, z, side ? d : w, side ? w : d, h + 0.3);
  }
  // petrol pump
  at(0, 0); flat('pave', 311, RZ - 34, 349, RZ - 10, 0.05, '#b9b6ae'); block(330, RZ - 30, 0, 22, 4.2, 8, '#efece4', '#d8452f');
  for (const x of [320, 340]) for (const z of [RZ - 22, RZ - 13]) { at(x, z); tube('metal', [0, 0, 0], [0, 5, 0], 0.22, 0.22, '#d9dcdf', 10); solid(x, z, 0.5, 0.5, 5); } at(330, RZ - 17.5); bx('paint', 0, 5.3, 0, 27, 0.7, 13, '#f4f2ec'); bx('paint', 0, 5.3, 6.55, 27.1, 0.4, 0.06, '#d8452f'); for (const x of [-8, 0, 8]) bx('glow', x, 4.92, 0, 2.4, 0.06, 1.2, '#fff6e0');
  for (const x of [325, 335]) { at(x, RZ - 17.5); bx('stone', 0, 0.1, 0, 1.6, 0.2, 4.4, '#9a978e'); for (const z of [-1.1, 1.1]) { bx('paint', 0, 1.05, z, 0.75, 1.75, 0.62, '#d8452f'); bx('paint', 0, 2.02, z, 0.8, 0.22, 0.66, '#f4f2ec'); bx('glass', 0.38, 1.45, z, 0.04, 0.42, 0.44, '#1c2a33'); tube('metal', [0.42, 1.2, z + 0.2], [0.62, 0.5, z + 0.26], 0.025, 0.025, '#15171a', 5); } solid(x, RZ - 17.5, 1.6, 4.4, 2); }
  // restaurant, club, fire station, clothes shop, three small shops
  block(377, RZ - 21, 0, 24, 7.6, 16, '#b5532f', '#f2d9a8'); at(377, RZ - 12.2); for (let i = 0; i < 23; i++) bx('paint', -11 + i, 3.45, 0.2, 1, 0.08, 1.9, i & 1 ? '#f7f1e2' : '#a72f22', 0.3);
  for (const x of [367.5, 372, 382, 386.5]) { const z = RZ - 9.2; at(x, z); tube('wood', [0, 0.72, 0], [0, 0.78, 0], 0.62, 0.62, '#efe6d2', 14, true); tube('metal', [0, 0, 0], [0, 0.72, 0], 0.05, 0.05, '#2b2c2e', 6); for (const s of [-1, 1]) { bx('wood', s * 0.95, 0.45, 0, 0.44, 0.05, 0.44, '#7a4a2e'); bx('wood', s * 1.15, 0.74, 0, 0.05, 0.55, 0.44, '#7a4a2e'); bx('metal', s * 0.95, 0.22, 0, 0.05, 0.44, 0.36, '#1d2023'); } solid(x, z, 1.2, 1.2, 0.8); }
  block(480, RZ - 24, 0, 30, 10, 20, '#1b1726', '#ff3fa4', 4); at(480, RZ - 13.7); for (const [y, c] of [[4.2, '#ff3fa4'], [6.7, '#38d6ff'], [9.2, '#b44cff']]) bx('glow', 0, y, -0.18, 29, 0.14, 0.1, c); bx('paint', 0, 0.05, 2, 3, 0.03, 4, '#8a1030'); for (const s of [-1, 1]) for (const z of [0.6, 3.6]) tube('metal', [s * 1.8, 0, z], [s * 1.8, 1, z], 0.05, 0.05, '#e0b84a', 8);
  { const x = 428, z = RZ - 23; at(x, z); const R = '#a3271f'; bx('brick', 0, 4.6, 0, 34, 9.2, 18, R); bx('plaster', 0, 9.4, 0, 34.6, 0.4, 18.6, '#efe9dc'); bx('plaster', 0, 5.1, 9.05, 34.1, 0.5, 0.2, '#efe9dc'); for (const u of [-10.5, 0, 10.5]) { bx('paint', u, 2.35, 9.04, 7.6, 4.5, 0.14, '#efe9dc'); bx('metal', u, 2.2, 9.1, 6.9, 4.2, 0.12, '#c8ccd0'); for (let k = 1; k < 6; k++) bx('metal', u, k * 0.72, 9.18, 6.9, 0.05, 0.04, '#7b8086'); bx('glass', u, 3, 9.19, 6, 0.55, 0.04, '#33424c'); } for (let i = 0; i < 8; i++) { bx('plaster', -14.8 + i * 4.23, 7, 9.05, 2.2, 1.9, 0.12, '#efe9dc'); bx(i % 3 ? 'glass' : 'lit', -14.8 + i * 4.23, 7, 9.1, 1.8, 1.5, 0.1, '#4b5d68'); }
    bx('brick', 14, 8, -4, 5, 16, 5, R); bx('plaster', 14, 16.2, -4, 5.8, 0.5, 5.8, '#efe9dc'); solid(x, z, 34, 18, 9.6); solid(x + 14, z - 4, 5, 5, 16.4); at(0, 0); flat('asphalt', x - 16, RZ - 14, x + 16, RZ - 6, 0.065, '#9a9ca1'); }
  block(334, RZ + 20, Math.PI, 26, 8, 14, '#e9e4da', '#1f2a44'); block(377, RZ + 20, Math.PI, 22, 11.4, 14, '#7f9a8b', '#efe3c6'); block(425, RZ + 20, Math.PI, 26, 8, 14, '#d8a25c', '#5a2f2a'); block(474, RZ + 20, Math.PI, 28, 15, 14, '#8f9fb3', '#23272b');
  sign(group, 'DSAT FUEL', '#d8452f', '#ffffff', 330, 5.35, RZ - 10.9, 9, 1.1, 0, true); sign(group, 'DAWAT RESTAURANT', '#7a1f14', '#ffe3a6', 377, 6.1, RZ - 12.75, 15, 1.5, 0, true); sign(group, 'FIRE STATION 7', '#efe9dc', '#a3271f', 428, 5.15, RZ - 13.7, 14, 1.1, 0); sign(group, 'CLUB NEON', '#12081c', '#ff5cc0', 480, 7.9, RZ - 13.75, 14, 2, 0, true); sign(group, 'DSAT WEAR', '#1f2a44', '#ffffff', 334, 5.7, RZ + 12.75, 11, 1.5, Math.PI, true); sign(group, 'BOOKS & GAMES', '#27453a', '#f5ecd2', 377, 5, RZ + 12.75, 10, 1.1, Math.PI); sign(group, 'SURF SHACK', '#5a2f2a', '#ffd27a', 425, 5, RZ + 12.75, 10, 1.2, Math.PI); sign(group, 'SUNSET HOTEL', '#23272b', '#ffffff', 474, 11.9, RZ + 12.75, 14, 1.4, Math.PI);
  for (const [x, z] of [[355, RZ + 12], [400, RZ + 12], [450, RZ + 12], [353, RZ - 12], [454, RZ - 12]]) { at(x, z); bx('stone', 0, 0.3, 0, 2.4, 0.6, 2.4, '#c9b591'); tree(x, z, 1.1); }
  function tree(x, z, s, dark) { at(x, z, rnd() * 6); tube('wood', [0, 0, 0], [0.25 * s, 2.4 * s, 0.1], 0.26 * s, 0.17 * s, '#5f4a3a', 7); const C = dark ? ['#3f5f2c', '#4c6e33', '#35522a'] : ['#7d9443', '#97a853', '#5f7a35']; for (let k = 0; k < 3; k++) { const a = k * 2.1 + rnd(), r = 0.9 * s; leaves('leaf', 0.2 * s + Math.cos(a) * r, (3 + k * 0.6) * s, Math.sin(a) * r, 1.35 * s, 15, 0.75 * s, C, 0.8); } solid(x, z, 0.8, 0.8, 4); }
  function pine(x, z, s) { at(x, z, rnd() * 6); tube('wood', [0, 0, 0], [0, 6.4 * s, 0], 0.24 * s, 0.06 * s, '#5b4433', 6); for (let k = 0; k < 4; k++) leaves('leaf', 0, (1.9 + k * 1.25) * s, 0, (1.75 - k * 0.38) * s, 13 - k * 2, 0.62 * s, ['#2f5130', '#3a6038', '#27442a'], 0.45); solid(x, z, 0.7, 0.7, 5); }
  flush(group); scene.add(group);

  /* ---------- forest with a camp: x 312..520, z -300..-196 ---------- */
  const CAMP = [420, -248], clear = (x, z) => Math.hypot(x - CAMP[0], z - CAMP[1]) < 14 || Math.abs(x - 402 - (z + 180) * -0.27) < 3.2;
  at(0, 0); for (let i = 0; i < 12; i++) { const z0 = -186 - i * 5.4, z1 = z0 - 5.4, x0 = 402 + (z0 + 180) * -0.27, x1 = 402 + (z1 + 180) * -0.27; poly('dirt', [[x0 - 1.8, 0.03, z0], [x0 + 1.8, 0.03, z0], [x1 + 1.8, 0.03, z1], [x1 - 1.8, 0.03, z1]], [[0, 0], [1, 0], [1, 1.4], [0, 1.4]], '#b39a73', null, 0); }
  for (let i = 0, n = 0; i < 900 && n < 120; i++) { const x = rr(312, 520), z = rr(-300, -197); if (clear(x, z)) continue; n++; if (rnd() < 0.55) pine(x, z, rr(1, 1.8)); else tree(x, z, rr(1.1, 1.7), true); }
  { const [x, z] = CAMP; at(x, z); for (let i = 0; i < 9; i++) { const a = i * TAU / 9; tube('stone', [Math.cos(a) * 0.8, 0, Math.sin(a) * 0.8], [Math.cos(a) * 0.8, 0.28, Math.sin(a) * 0.8], 0.2, 0.14, '#8d8880', 6, true); } for (let i = 0; i < 4; i++) { const a = i * 1.57; tube('wood', [Math.cos(a) * 0.5, 0.05, Math.sin(a) * 0.5], [0, 0.6, 0], 0.08, 0.06, '#4a3325', 6); } for (const a of [0.6, 2.7, 4.6]) tube('wood', [Math.cos(a) * 2.6 - Math.sin(a), 0.28, Math.sin(a) * 2.6 + Math.cos(a)], [Math.cos(a) * 2.6 + Math.sin(a), 0.28, Math.sin(a) * 2.6 - Math.cos(a)], 0.27, 0.27, '#6b4c36', 9, true);
    for (const [dx, dz, c] of [[-7, -4, '#d9662f'], [6, -6, '#2f7f8a']]) { at(x + dx, z + dz, dx > 0 ? -0.5 : 0.5); for (const s of [-1, 1]) { const q = [[s * 1.5, 0, 1.8], [s * 1.5, 0, -1.8], [0, 1.9, -1.8], [0, 1.9, 1.8]], u = [[0, 0], [1, 0], [1, 1], [0, 1]]; poly('paint', q, u, c); poly('paint', q.slice().reverse(), u, c); } const b = [[-1.5, 0, -1.8], [0, 1.9, -1.8], [1.5, 0, -1.8]]; poly('paint', b, [[0, 0], [0, 1], [1, 0]], c); poly('paint', b.slice().reverse(), [[0, 0], [0, 1], [1, 0]], c); solid(x + dx, z + dz, 2.6, 3.4, 1.8); } }
  flush(wild); scene.add(wild);

  /* ---------- two islands in the south sea ---------- */
  const ISLES = [{ x: -180, z: 640, r: 50, h: 3.2, name: 'PALM ISLAND' }, { x: 430, z: 800, r: 34, h: 4.5, name: 'LIGHTHOUSE ROCK' }];
  const isleY = (o, d) => o.h - d * d * (o.h - 0.05) / (o.r * o.r);
  function height(x, z) { if (z < 500 || z > 900) return null; for (const o of ISLES) { const d = Math.hypot(x - o.x, z - o.z); if (d < o.r) return isleY(o, d); } return null; }
  function palm(x, z, h) { const y = height(x, z) || 0; at(x, z, rnd() * 6, y - 0.1); const l = rr(0.4, 1.5); tube('wood', [0, 0, 0], [l * 0.4, h * 0.55, 0], 0.24, 0.17, '#8b6b45', 7); tube('wood', [l * 0.4, h * 0.55, 0], [l, h, 0], 0.17, 0.12, '#8b6b45', 7); for (let i = 0; i < 9; i++) { const a = i * TAU / 9 + rnd() * 0.3, c = Math.cos(a), s = Math.sin(a), g = pk(['#4b8a3a', '#5f9a43', '#3d7431']); let p = [l, h, 0], w = 0.12; for (const [r, dy, w2] of [[1.2, 0.35, 0.42], [2.5, -0.15, 0.36], [3.5, -1.2, 0.05]]) { const q = [l + c * r, h + dy, s * r], P = [[p[0] - s * w, p[1], p[2] + c * w], [p[0] + s * w, p[1], p[2] - c * w], [q[0] + s * w2, q[1], q[2] - c * w2], [q[0] - s * w2, q[1], q[2] + c * w2]], u = [[0, 0], [1, 0], [1, 1], [0, 1]]; poly('paint', P, u, g); poly('paint', P.slice().reverse(), u, g); p = q; w = w2; } } solid(x, z, 0.6, 0.6, y + h); }
  for (const o of ISLES) {
    at(o.x, o.z); const R = [0, 0.3, 0.55, 0.78, 1, 1.3], N = 28, P = (i, j) => { const a = (i / N) * TAU, r = R[j] * o.r; return [Math.cos(a) * r, isleY(o, r), Math.sin(a) * r]; };
    for (let j = 0; j < 5; j++) for (let i = 0; i < N; i++) { const q = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]; poly(j < 2 ? 'grass' : 'dirt', q, q.map((p) => [p[0] / 4, p[2] / 4]), j < 2 ? '#9fc05a' : '#f7e6bd', q.map(() => [0, 1, 0]), 0.03); }
  }
  for (let i = 0; i < 16; i++) { const a = i * 2.4, r = rr(12, 40); palm(-180 + Math.cos(a) * r, 640 + Math.sin(a) * r, rr(6, 9)); } for (let i = 0; i < 5; i++) { const a = i * 1.3 + 0.4; palm(430 + Math.cos(a) * 19, 800 + Math.sin(a) * 19, rr(5, 7)); }
  { at(-176, 634, 0.4, 3); for (const a of [-1.8, 1.8]) for (const b of [-1.5, 1.5]) tube('wood', [a, -0.3, b], [a, 2.6, b], 0.09, 0.09, '#6b4c36', 6); tube('wood', [0, 2.5, 0], [0, 4, 0], 3.3, 0.1, '#c9a35c', 12); bx('wood', 0, 0.95, 1.4, 3.4, 0.1, 0.6, '#8a5a36'); solid(-176, 634, 0.3, 0.3, 6);
    at(430, 800, 0, 4.4); for (let k = 0; k < 6; k++) tube('plaster', [0, k * 2.6, 0], [0, k * 2.6 + 2.6, 0], 2.5 - k * 0.2, 2.3 - k * 0.2, k & 1 ? '#c93a2c' : '#f5f2ea', 20); tube('metal', [0, 15.6, 0], [0, 15.9, 0], 2.1, 2.1, '#2b2f33', 20, true); tube('glow', [0, 15.9, 0], [0, 17.7, 0], 0.95, 0.95, '#fff2c0', 14); tube('metal', [0, 17.7, 0], [0, 19, 0], 1.5, 0.1, '#2b2f33', 16); solid(430, 800, 4.6, 4.6, 20.3); }
  flush(sea); scene.add(sea);

  ctx.mapRect(312, -300, 208, 104, '#3f6b38'); ctx.mapRect(XA - 8, RZ - 6, XB - XA + 24, 12, '#c9ced6'); for (const [x, w] of [[330, 22], [377, 24], [428, 34], [480, 30]]) ctx.mapRect(x - w / 2, RZ - 33, w, 17, '#7b5d4a'); for (const [x, w] of [[334, 26], [377, 22], [425, 26], [474, 28]]) ctx.mapRect(x - w / 2, RZ + 13, w, 14, '#7b5d4a');

  /* ---------- treasure chests ---------- */
  const got = store('chests') || [], chests = [[-160, 660], [444, 812], [414, -257]].map(([x, z], id) => { const g = new T.Group(), w = new T.MeshStandardMaterial({ color: 0x7a4a24, roughness: 0.8 }), m = new T.MeshStandardMaterial({ color: 0xe0b84a, metalness: 0.8, roughness: 0.3, emissive: 0x6b4a00 }); const add = (a, b, c, y, mt) => { const o = new T.Mesh(new T.BoxGeometry(a, b, c), mt); o.position.y = y; g.add(o); }; add(1.1, 0.5, 0.7, 0.25, w); add(1.14, 0.24, 0.74, 0.62, w); add(1.16, 0.07, 0.76, 0.5, m); add(0.18, 0.24, 0.8, 0.5, m); g.position.set(x, height(x, z) || 0, z); g.visible = !got.includes(id); scene.add(g); return { id, g, x, z }; });

  /* ---------- shops on the road ---------- */
  function shop(id, name, x, z, hex, color, extra) { const m = ctx.makeMarker(hex); m.position.set(x, 0, z); m.visible = true; const s = Object.assign({ id, name, x, z, m, color }, extra); ctx.SHOPS.push(s); return s; }
  shop('wear', 'DSAT WEAR · CLOTHES', 334, RZ + 11, 0xffffff, '#ffffff'); shop('gas', 'DSAT FUEL', 330, RZ - 12, 0xff6a4d, '#ff6a4d'); shop('firejob', 'FIRE STATION 7 · FIREFIGHTER JOB', 428, RZ - 9.5, 0xff3b3b, '#ff3b3b');
  ctx.DESI_MENUS.dawat = [['🍛 Chicken karahi', 'Full health', 45, 100], ['🍢 Seekh kabab', '+45 health', 20, 45], ['🍚 Biryani', '+60 health', 28, 60], ['🥤 Lassi', '+20 health', 8, 20]]; ctx.DESI_MENUS.club = [['🥤 Mocktail', '+15 health', 12, 15], ['🍟 Loaded fries', '+30 health', 16, 30], ['⚡ Energy drink', '+20 health', 10, 20]];
  for (const [id, menu, name] of [['dawat', 'dawat', 'DAWAT · ORDER FOOD'], ['club', 'club', 'CLUB NEON · BAR']]) { const h = ctx.HOUSES.find((q) => q.id === id); if (h) { const s = shop('food', name, h.ox - 6, -3.4, 0xffb547, '#ffb547', { menu }); s.m.scale.setScalar(0.35); } }

  /* ---------- clothes ---------- */
  const WEAR = [['City black', 'Black shirt, black trousers', 0, 0x1b1d22, 0x15171b, 0x0e0e0e], ['Beach white', 'White shirt, sand trousers', 120, 0xf4f1e8, 0xc9b185, 0xe8e2d4], ['Red street', 'Red top, dark jeans, white shoes', 180, 0xb3202a, 0x25304a, 0xf2f2f2], ['Royal blue', 'Blue top, grey trousers', 180, 0x1f4fa8, 0x5a5f68, 0x222222], ['Forest', 'Green top, brown trousers', 200, 0x3f5f2c, 0x5b4433, 0x3a2a1c], ['Sunset orange', 'Orange top, black trousers', 220, 0xe0701f, 0x1b1d22, 0xf2f2f2], ['Purple night', 'Purple top, black trousers', 260, 0x5b2a86, 0x15171b, 0x15171b], ['Gold boss', 'Gold top, white trousers', 900, 0xc99a2e, 0xf1ede2, 0xc99a2e], ['Mint summer', 'Mint top, white trousers', 240, 0x7fc8a9, 0xefeae0, 0xffffff], ['Desert camo', 'Sand top, olive trousers', 300, 0xb79f74, 0x5a5f3a, 0x4a3a28]];
  const wear = store('wear') || {}; // { daniyal: { on: 2, own: [0, 2] } }
  function dress(p, i) { const o = WEAR[i]; if (!o || !p.human.userData.model) return 0; let n = 0; p.human.userData.model.traverse((m) => { if (!m.isMesh || Array.isArray(m.material)) return; const k = /Outfit_Top/.test(m.material.name) ? 3 : /Outfit_Bottom/.test(m.material.name) ? 4 : /Footwear/.test(m.material.name) ? 5 : 0; if (!k) return; m.material = m.material.clone(); m.material.color = new T.Color(o[k]); n++; }); p.def.look.shirt = o[3]; return n; }
  for (const k in ctx.players) if (wear[k]) dress(ctx.players[k], wear[k].on);
  function renderShop(s, row) {
    const P = ctx.P();
    if (s.id === 'wear') { const w = wear[P.key] || (wear[P.key] = { on: -1, own: [0] }); WEAR.forEach((o, i) => { const own = w.own.includes(i); row((own ? '✓ ' : '') + o[0].toUpperCase(), o[1], own ? 0 : o[2], () => { if (!own) w.own.push(i); w.on = i; dress(P, i); store('wear', wear); ctx.toast('New look: ' + o[0]); }, w.on === i ? 'WEARING' : ''); }); return true; }
    if (s.id === 'gas') { const v = P.car; if (!v) { row('SNACK', '+15 health', 8, () => { P.health = Math.min(100, P.health + 15); }); return true; } row('FULL TANK', 'Refills the boost tank', 60, () => { v.nos = ctx.nosCap(v); ctx.toast('Boost tank full'); }); row('QUICK REPAIR', 'Engine and body back to 100%', 400, () => { v.health = 100; v.fireT = 0; ctx.undent(v); ctx.toast('Car repaired'); }, v.health > 99 ? 'NOT NEEDED' : ''); return true; }
    if (s.id === 'firejob') { row('START SHIFT', 'Drive the fire truck to 3 fires and put them out. $400 each, $1,000 bonus', 0, startFire, FJ ? 'ON SHIFT' : ''); return true; }
    return false;
  }

  /* ---------- crouch ---------- */
  const d3 = new T.Vector3();
  function crouchPose(P) {
    const h = P.human; if (h.userData.crouchPose || !h.userData.model) return; h.userData.crouchPose = true; const old = h.userData.pose;
    h.userData.pose = (model, dt) => { if (old) old(model, dt); const k = P.crouchK || 0; if (k < 0.02) { if (h.userData.low) { model.position.y = 0; h.userData.low = false; } return; } h.userData.low = true; const B = ctx.bonesOf(model); if (!B.LeftUpLeg) return; const sy = Math.sin(h.rotation.y), cy = Math.cos(h.rotation.y), D = (fw, rt, up) => d3.set(sy * fw - cy * rt, up, cy * fw + sy * rt).normalize().clone(), s = P.crouchMove ? Math.sin(P.phase) * 0.45 : 0.12;
      const bend = (a) => 1 - 1 / Math.hypot(1, a * k); model.position.y = -0.42 * (bend(Math.max(0, 0.95 - Math.abs(s))) + bend(0.75)); // the lower foot stays on the ground
      if (B.Spine) ctx.aimBone(B.Spine, D(0.55 * k, 0, 1)); ctx.aimBone(B.LeftUpLeg, D((0.95 + s) * k, -0.12, -1)); ctx.aimBone(B.LeftLeg, D(-0.75 * k, 0, -1)); ctx.aimBone(B.RightUpLeg, D((0.95 - s) * k, 0.12, -1)); ctx.aimBone(B.RightLeg, D(-0.75 * k, 0, -1)); };
  }
  function crouch(P, dt, sprint) { if (P.swim || sprint || P.car || !P.onGround) P.crouch = false; P.crouchK = (P.crouchK || 0) + ((P.crouch ? 1 : 0) - (P.crouchK || 0)) * Math.min(1, dt * 9); if (P.crouch) crouchPose(P); }

  /* ---------- sounds: steps, sea, rain ---------- */
  let stepT = 0; const steps = { n: 0, last: '' };
  function foot(P, moving, sprint, wet, dt) {
    crouch(P, dt, sprint && moving); P.crouchMove = moving; if (!moving || !P.onGround && !P.swim) { stepT = Math.min(stepT, 0.12); return; } stepT -= dt; if (stepT > 0) return; stepT = P.swim ? 0.7 : P.crouch ? 0.62 : sprint ? 0.29 : 0.43;
    const { x, z } = P.pos, v = (P.crouch ? 0.25 : sprint ? 1 : 0.6), pier = ctx.onPier(x, z), s = wet ? 'water' : ctx.curHouse() ? 'floor' : pier ? 'wood' : Math.abs(x) < 446 && z > ctx.HALF + 14 && z < ctx.SHORE + 1 || height(x, z) != null ? 'sand' : ctx.inBlock(x, z) || Math.abs(x) < ctx.HALF + 7 && Math.abs(z) < ctx.HALF + 7 || group.visible && Math.abs(z - RZ) < 11 && x > 295 && x < 520 ? 'street' : 'grass';
    steps.n++; steps.last = s; const R = 0.9 + Math.random() * 0.2; if (s === 'water') ctx.noiseHit(0.28, 1100 * R, 0.16 * v, 'bandpass'); else if (s === 'wood') { ctx.noiseHit(0.09, 420 * R, 0.32 * v); ctx.tone(130 * R, 0.08, 0.1 * v, 'sine', 70); } else if (s === 'sand') ctx.noiseHit(0.16, 700 * R, 0.13 * v, 'bandpass'); else if (s === 'grass') ctx.noiseHit(0.13, 1900 * R, 0.08 * v, 'bandpass'); else { ctx.noiseHit(0.06, 1300 * R, 0.2 * v); ctx.noiseHit(0.05, 260 * R, 0.24 * v); }
  }
  let amb = null, wave = 0;
  function ambience(dt, P) {
    if (!A.ctx) return; const c = A.ctx, t = c.currentTime; if (!amb) { const mk = (type, f) => { const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = A.noise; s.loop = true; b.type = type; b.frequency.value = f; g.gain.value = 0; s.connect(b); b.connect(g); g.connect(A.master); s.start(); return g; }; amb = { sea: mk('lowpass', 520), rain: mk('highpass', 2600), wind: mk('lowpass', 190) }; }
    const room = !!ctx.curHouse(); wave += dt; let d = Math.max(0, ctx.SHORE - P.pos.z); if (ctx.isSea(P.pos.x, P.pos.z)) d = 0; const near = room ? 0 : clamp(1 - d / 130, 0, 1);
    amb.sea.gain.setTargetAtTime(near * near * (0.1 + 0.09 * Math.sin(wave * 0.8) + 0.04 * Math.sin(wave * 1.9)), t, 0.25); amb.rain.gain.setTargetAtTime(WX.rain * (room ? 0.02 : 0.1), t, 0.4); amb.wind.gain.setTargetAtTime(room ? 0 : clamp((P.y - 12) / 90, 0, 1) * 0.16, t, 0.4);
  }

  /* ---------- umbrellas ---------- */
  const canopy = new T.ConeGeometry(0.78, 0.3, 10, 1, true), stick = new T.CylinderGeometry(0.012, 0.012, 0.95, 5), stickM = new T.MeshStandardMaterial({ color: 0x222222 }), UM = [0x15171b, 0xb3202a, 0x1f4fa8, 0xe0b84a, 0x3f7f78, 0xf2f2f2].map((c) => new T.MeshStandardMaterial({ color: c, roughness: 0.7, side: T.DoubleSide }));
  function umbrella(p, on) {
    if (!p.umb) { if (!on) return; const g = p.umb = new T.Group(), a = new T.Mesh(canopy, UM[Math.floor(Math.random() * UM.length)]), b = new T.Mesh(stick, stickM); a.position.y = 2.18; b.position.y = 1.72; g.add(a, b); g.position.set(-0.2, 0, 0.24); g.traverse((o) => { o.raycast = () => {}; }); p.h.add(g); const h = p.h, old = h.userData.pose; if (h.userData.model) h.userData.pose = (m, dt) => { if (old) old(m, dt); if (!g.visible) return; const B = ctx.bonesOf(m); if (!B.RightArm) return; const sy = Math.sin(h.rotation.y), cy = Math.cos(h.rotation.y), D = (fw, rt, up) => d3.set(sy * fw - cy * rt, up, cy * fw + sy * rt).normalize().clone(); ctx.aimBone(B.RightArm, D(0.4, 0.15, -0.9)); ctx.aimBone(B.RightForeArm, D(0.75, -0.05, 0.75)); }; }
    p.umb.visible = on;
  }

  /* ---------- people cross at the zebra and go into buildings ---------- */
  const S = ctx.BLOCK - 5.2, CX = { '1,1': [1, 0, 0], '2,1': [1, 0, 3], '0,-1': [-1, 0, 1], '3,-1': [-1, 0, 2], '3,2': [0, 1, 0], '2,2': [0, 1, 1], '0,-2': [0, -1, 3], '1,-2': [0, -1, 2] }, stats = { cross: 0, visit: 0, umb: 0 };
  const corner = (bx0, bz0, c) => [ctx.blockMin(bx0) + 2.6 + (c === 1 || c === 2 ? S : 0), ctx.blockMin(bz0) + 2.6 + (c > 1 ? S : 0)];
  function ped(p, dt) { // returns true while this module moves the person
    umbrella(p, WX.rain > 0.25 && p.state !== 'down' && ctx.dist2(p.pos.x, p.pos.z, camera.position.x, camera.position.z) < 4900 && !p.warden);
    const L = p.life; if (L && p.state !== 'cross' && p.state !== 'visit') { p.life = null; p.h.visible = true; return false; }
    if (p.state === 'walk' && !p.local && !p.gang && !p.warden) {
      if (WX.rain > 0.25) p.t += p.dir * p.speed * 0.45 * dt; const c = Math.floor((((p.t % (4 * S)) + 4 * S) % (4 * S)) / S); if (p.lastEdge == null) p.lastEdge = c;
      if (c !== p.lastEdge) { const at0 = p.dir > 0 ? c : p.lastEdge; p.lastEdge = c; if (Math.random() < 0.45) { const ways = [1, -1, 2, -2].map((w) => CX[at0 + ',' + w]).filter((w) => w && p.bx + w[0] >= 0 && p.bx + w[0] < ctx.N && p.bz + w[1] >= 0 && p.bz + w[1] < ctx.N); if (ways.length) return goCross(p, at0, ways[Math.floor(Math.random() * ways.length)]); } }
      if (Math.random() < dt * (WX.rain > 0.25 ? 0.05 : 0.018)) return goVisit(p, c); return false;
    }
    if (p.state === 'cross') {
      if (L.wait) { L.t += dt; ctx.animateHuman(p.h, 0, 0); p.h.rotation.y = Math.atan2(L.to[0] - p.pos.x, L.to[1] - p.pos.z); if (ctx.axisGreen(L.ew) && ctx.greenLeft(L.ew) > 5.5 || L.t > 20) L.wait = false; return true; }
      if (walk(p, L.to, 3.2, dt)) { p.bx = L.bx; p.bz = L.bz; p.t = L.c * S + p.dir * 0.4; p.lastEdge = null; p.pos.y = 0.3; p.state = 'walk'; p.life = null; stats.cross++; } else { const e = Math.min(Math.hypot(p.pos.x - L.from[0], p.pos.z - L.from[1]), Math.hypot(p.pos.x - L.to[0], p.pos.z - L.to[1])); p.pos.y = e < 2.6 ? 0.3 : 0.03; } return true;
    }
    if (p.state === 'visit') { if (L.k === 0) { if (walk(p, L.to, p.speed, dt)) { L.k = 1; L.t = 5 + Math.random() * 9; p.h.visible = false; stats.visit++; } } else if (L.k === 1) { L.t -= dt; if (L.t <= 0) { L.k = 2; p.h.visible = true; } } else if (walk(p, L.from, p.speed, dt)) { p.state = 'walk'; p.life = null; } return true; }
    return false;
  }
  function walk(p, to, sp, dt) { const dx = to[0] - p.pos.x, dz = to[1] - p.pos.z, l = Math.hypot(dx, dz), s = sp * dt; if (l <= s + 0.05) { p.pos.x = to[0]; p.pos.z = to[1]; return true; } p.pos.x += dx / l * s; p.pos.z += dz / l * s; p.h.rotation.y = Math.atan2(dx, dz); p.phase += dt * sp * 4; ctx.animateHuman(p.h, p.phase, sp > 2.4 ? 0.59 : 0.55); return false; }
  function goCross(p, c0, w) { const from = corner(p.bx, p.bz, c0), nbx = p.bx + w[0], nbz = p.bz + w[1]; p.pos.x = from[0]; p.pos.z = from[1]; p.life = { from, to: corner(nbx, nbz, w[2]), bx: nbx, bz: nbz, c: w[2], ew: w[0] !== 0, wait: true, t: 0 }; p.state = 'cross'; return true; }
  function goVisit(p, e) { const n = [[0, 1], [-1, 0], [0, -1], [1, 0]][e]; for (let k = 2; k < 14; k += 0.5) if (ctx.pointBlocked(p.pos.x + n[0] * k, 1, p.pos.z + n[1] * k)) { p.life = { k: 0, from: [p.pos.x, p.pos.z], to: [p.pos.x + n[0] * (k - 0.45), p.pos.z + n[1] * (k - 0.45)], t: 0 }; p.state = 'visit'; return true; } return false; }

  /* ---------- locals on Sunset Road ---------- */
  const crew = []; let on = false; const POST = [['m05', 477, RZ - 11.5, 0, 'guard'], ['m01', 325.5, RZ - 14.6, 0.6, 'phone'], ['f06', 384, RZ + 9, 2.8, 'talk'], ['m04', 385.4, RZ + 9.4, -1.6, 'talk'], ['m06', 420, RZ - 10.5, 0.3, 'clip'], ['m03', CAMP[0] + 2.2, CAMP[1] + 1.4, -2.1, 'sit'], ['f04', CAMP[0] - 2.3, CAMP[1] + 1, 2, 'sit']], WALK = [['f10', [[368, RZ - 8.3], [377, RZ - 12.6]]], ['m08', [[350, RZ + 8], [334, RZ + 12.7]]], ['f02', [[495, RZ - 8], [480, RZ - 13.4]]], ['m07', [[312, RZ + 8], [440, RZ + 8]]], ['f08', [[460, RZ - 8], [312, RZ - 8]]]];
  function man(rb, x, z, face, kind, path) { const fem = rb[0] === 'f', h = ctx.makeHuman({ rb, skin: 0xc08559, shirt: 0x8a4f6a, pants: 0x2f3f5a, hair: 0x15110e, shoes: 0x222222, hairStyle: fem ? 'long' : 'short', beard: false }), p = { isPed: true, local: true, h, bx: 0, bz: 0, t: 0, dir: 1, speed: rr(1, 1.4), state: 'post', timer: 0, pos: new T.Vector3(x, 0, z), vel: new T.Vector3(), phase: 0, female: fem, name: 'Local', path, to: 1, hide: 0 }; h.position.copy(p.pos); h.rotation.y = face; scene.add(h); h.traverse((o) => (o.userData.entity = p)); ctx.peds.push(p); crew.push(p); if (kind) ctx.setWork(p, kind); }
  function locals(dt, c, room) {
    const d = Math.hypot(Math.max(0, XA - c.x, c.x - 520), Math.max(0, -300 - c.z, c.z + 112)); group.visible = !room && d < 420; wild.visible = !room && d < 330; sea.visible = !room && c.z > 120;
    if (!on && !room && d < 60) { on = true; for (const a of POST) man(...a); for (const [rb, w] of WALK) man(rb, w[0][0], w[0][1], 0, null, w); } else if (on && (room || d > 120)) { on = false; for (const p of crew) if (ctx.peds.includes(p)) ctx.removePed(p); crew.length = 0; }
    for (const p of crew) { if (p.state === 'flee' && (p.calm = (p.calm || 0) + dt) > 5 || p.state === 'return' || p.state === 'walk') { p.state = 'post'; p.calm = 0; } if (p.state !== 'post' || !p.path) continue; if (p.hide > 0) { p.hide -= dt; if (p.hide <= 0) p.h.visible = true; continue; } if (walk(p, p.path[p.to], p.speed, dt)) { p.to = 1 - p.to; if (p.to === 0 && ctx.pointBlocked(p.pos.x, 1, p.pos.z + (p.pos.z < RZ ? -1.2 : 1.2))) { p.hide = 6; p.h.visible = false; } } }
  }

  /* ---------- light beams and brake glow on the road ---------- */
  const spot = (stops, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), g = x.createRadialGradient(w / 2, h * 0.8, 2, w / 2, h * 0.62, h * 0.6); stops.forEach(([a, b]) => g.addColorStop(a, b)); x.fillStyle = g; x.fillRect(0, 0, w, h); const e = x.createLinearGradient(0, 0, w, 0); e.addColorStop(0, '#000'); e.addColorStop(0.25, 'rgba(0,0,0,0)'); e.addColorStop(0.75, 'rgba(0,0,0,0)'); e.addColorStop(1, '#000'); x.fillStyle = e; x.fillRect(0, 0, w, h); return new T.CanvasTexture(c); };
  const NB = 44, mkI = (tex, w, l) => { const m = new T.InstancedMesh(new T.PlaneGeometry(w, l).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: tex, transparent: true, blending: T.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, fog: false }), NB); m.frustumCulled = false; m.count = 0; m.renderOrder = 2; scene.add(m); return m; };
  const beams = mkI(spot([[0, '#fff0cf'], [0.35, '#8a7a58'], [1, '#000000']], 64, 128), 5.6, 14), brakes = mkI(spot([[0, '#ff3a2a'], [0.5, '#5a0f0a'], [1, '#000000']], 64, 64), 3.4, 3), M4 = new T.Object3D();
  function lights(dt, c, room) {
    const n = ctx.night(); let a = 0, b = 0; beams.visible = !room && n > 0.25; brakes.visible = !room; beams.material.opacity = clamp((n - 0.25) * 1.3, 0, 0.75); brakes.material.opacity = 0.12 + 0.88 * n;
    if (!room) for (const v of ctx.vehicles) { const sp = ctx.fwdSpeed(v), was = v.lsp || 0; v.lsp = was + (sp - was) * Math.min(1, dt * 6); if (!v.alive || v.cfg.boat || v.air || !(v.driverMesh.visible || v.role === 'player') || ctx.dist2(v.pos.x, v.pos.z, c.x, c.z) > 16900) continue; const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
      if (beams.visible && a < NB) { const o = v.cfg.L / 2 + 6.6; M4.position.set(v.pos.x + fx * o, v.pos.y + 0.07, v.pos.z + fz * o); M4.rotation.set(0, v.heading + Math.PI, 0); M4.updateMatrix(); beams.setMatrixAt(a++, M4.matrix); }
      if (b < NB && (sp - v.lsp < -0.55 || v === ctx.P().car && sp > 1 && (ctx.keys.KeyS || ctx.keys.Space))) { const o = -v.cfg.L / 2 - 0.9; M4.position.set(v.pos.x + fx * o, v.pos.y + 0.075, v.pos.z + fz * o); M4.rotation.set(0, v.heading, 0); M4.updateMatrix(); brakes.setMatrixAt(b++, M4.matrix); } }
    beams.count = a; brakes.count = b; beams.instanceMatrix.needsUpdate = brakes.instanceMatrix.needsUpdate = true;
  }

  /* ---------- firefighter job ---------- */
  let FJ = null; const NJ = 160, jp = new Float32Array(NJ * 3).fill(-50), jv = Array.from({ length: NJ }, () => [0, 0, 0]), jg = new T.BufferGeometry(); jg.setAttribute('position', new T.BufferAttribute(jp, 3)); const jet = new T.Points(jg, new T.PointsMaterial({ color: 0xcfeaff, size: 0.32, transparent: true, opacity: 0.8, depthWrite: false })); jet.frustumCulled = false; jet.visible = false; scene.add(jet); let ji = 0;
  const fm = ctx.makeMarker(0xff5a1f); fm.visible = false; const card = (t, x) => { const q = ctx.$; q('modeCard').hidden = !t; if (t) { q('modeTitle').textContent = t; q('modeText').textContent = x; } };
  function startFire() { const P = ctx.P(); if (FJ) return; if (P.car) ctx.exitVehicle(true); const v = ctx.createVehicle('firetruck', 0xc0241c, 428, RZ - 4, Math.PI / 2, 'parked'); FJ = { car: v, n: 0, earned: 0, fires: 3 }; ctx.closeShop(); ctx.enterVehicle(v); nextFire(); ctx.banner('FIREFIGHTER', 'Stop next to the fire · hold Space to spray water', '#ff5a1f', 3.5); }
  function nextFire() { const s = ctx.roadSpot(FJ.car.pos, 110, 420); FJ.x = s.x; FJ.z = s.z; FJ.hp = 1; FJ.t = 40 + Math.hypot(s.x - FJ.car.pos.x, s.z - FJ.car.pos.z) / 7; ctx.setMarker(fm, s.x, s.z, 0.8); ctx.gps(s.x, s.z); }
  function endFire(msg, good) { fm.visible = false; card(null); ctx.gps(null); const e = FJ.earned; FJ = null; ctx.banner(good ? 'SHIFT OVER' : 'JOB ENDED', msg + ' · earned $' + e, good ? '#5fdc7a' : '#ffb547', 3.5); }
  function fireJob(dt) {
    for (let i = 0; i < NJ; i++) { const o = i * 3; if (jp[o + 1] < -20) continue; const w = jv[i]; w[1] -= 9 * dt; jp[o] += w[0] * dt; jp[o + 1] += w[1] * dt; jp[o + 2] += w[2] * dt; if (jp[o + 1] < 0) jp[o + 1] = -50; } jg.attributes.position.needsUpdate = true;
    if (!FJ) { jet.visible = false; return; } jet.visible = true; const v = FJ.car, P = ctx.P(); if (P.car !== v || !v.alive) { endFire('You left the fire truck', false); return; }
    FJ.t -= dt; const d = Math.hypot(v.pos.x - FJ.x, v.pos.z - FJ.z), y = ctx.groundY(FJ.x, FJ.z); fm.userData.arrow.rotation.y += dt * 2; if (Math.random() < dt * 26 * FJ.hp && d < 260) ctx.emit('fire', FJ.x + (Math.random() - 0.5) * 3 * FJ.hp, y + 0.4, FJ.z + (Math.random() - 0.5) * 3 * FJ.hp, 0, 2 + Math.random() * 2, 0, 0.8, 2.2 * FJ.hp + 0.4); if (Math.random() < dt * 5 && d < 260) ctx.emit('smoke', FJ.x, y + 2.5, FJ.z, 0.4, 2.4, 0.2, 3.2, 2.4);
    if (d < 17 && ctx.keys.Space && Math.abs(ctx.fwdSpeed(v)) < 4) { const sx = v.pos.x, sy = v.pos.y + 3.1, sz = v.pos.z, T1 = 0.55 + d * 0.03; for (let k = 0; k < 4; k++) { ji = (ji + 1) % NJ; const o = ji * 3, r = () => (Math.random() - 0.5) * 1.1; jp[o] = sx; jp[o + 1] = sy; jp[o + 2] = sz; jv[ji] = [(FJ.x - sx + r()) / T1, (y + 0.4 - sy) / T1 + 4.5 * T1, (FJ.z - sz + r()) / T1]; } FJ.hp -= dt / 4.5; if (Math.random() < dt * 9) ctx.noiseHit(0.2, 3200, 0.12, 'highpass'); if (Math.random() < dt * 8) ctx.emit('smoke', FJ.x, y + 1, FJ.z, 0, 2, 0, 1.6, 1.6); }
    else if (d < 17) ctx.showPrompt('Hold Space to spray water');
    card('FIRE ' + (FJ.n + 1) + ' / ' + FJ.fires + ' · ' + Math.max(0, Math.ceil(FJ.t)) + 's', d < 17 ? 'Fire left: ' + Math.max(0, Math.round(FJ.hp * 100)) + '%' : 'Follow the marker to the fire · ' + Math.round(d) + ' m');
    if (FJ.hp <= 0) { FJ.n++; FJ.earned += 400; ctx.addMoney(400); ctx.tone(880, 0.12, 0.2); ctx.tone(1320, 0.15, 0.2); if (FJ.n >= FJ.fires) { FJ.earned += 1000; ctx.addMoney(1000); endFire('All fires are out. Shabash!', true); } else { ctx.toast('Fire out! +$400', 2.5); nextFire(); } } else if (FJ.t <= 0) endFire('Too late, the fire spread', false);
  }

  /* ---------- club lights and dancers ---------- */
  const dancers = []; let inClub = false;
  function club(dt, h) {
    const is = !!h && h.id === 'club'; if (is && !inClub) { inClub = true; [['f07', -2, 0], ['m02', -0.4, 1.4], ['f03', 1.6, 0.2], ['f09', 3, 1.8], ['m09', 0.4, -1.6], ['f01', -3.2, 2.2]].forEach(([rb, x, z], i) => { man(rb, h.ox + x, h.oz + z, i, 'dance'); dancers.push(crew.pop()); }); } else if (!is && inClub) { inClub = false; for (const p of dancers) if (ctx.peds.includes(p)) ctx.removePed(p); dancers.length = 0; ctx.roomLight.color.setHex(0xffe6c0); }
    if (is) { const t = performance.now() / 1000; ctx.roomLight.color.setHSL((t * 0.22) % 1, 0.75, 0.6); ctx.roomLight.intensity = 1.3 + 0.7 * Math.abs(Math.sin(t * 5)); for (const p of dancers) if (p.state !== 'down' && p.state !== 'post') p.state = 'post'; }
  }

  const c = new T.Vector3(); let near = null;
  function update(dt) {
    const P = ctx.P(), h = ctx.curHouse(), room = !!h; camera.getWorldPosition(c); locals(dt, c, room); lights(dt, c, room); fireJob(dt); club(dt, h); ambience(dt, P);
    if (wild.visible && Math.random() < dt * 9 && ctx.dist2(c.x, c.z, CAMP[0], CAMP[1]) < 8000) ctx.emit('fire', CAMP[0] + (Math.random() - 0.5) * 0.5, 0.4, CAMP[1] + (Math.random() - 0.5) * 0.5, 0, 1.4, 0, 0.6, 0.8);
    if (room) return; const isle = ISLES.find((o) => ctx.dist2(P.pos.x, P.pos.z, o.x, o.z) < o.r * o.r) || null; if (isle && isle !== near) ctx.banner(isle.name, 'Find the treasure chest', '#ffd27a', 3); near = isle;
    for (const q of chests) if (q.g.visible && !P.car && ctx.dist2(P.pos.x, P.pos.z, q.x, q.z) < 4) { q.g.visible = false; got.push(q.id); store('chests', got); ctx.addMoney(5000); ctx.banner('TREASURE!', '+$5,000 · ' + got.length + ' / 3 chests', '#ffd27a', 3.5); ctx.tone(660, 0.15, 0.2); ctx.tone(990, 0.2, 0.2); }
  }
  return { update, height, foot, ped, renderShop, group, wild, sea, stats, steps, get fire() { return FJ; }, startFire, dress, WEAR, wear, chests, CAMP, ISLES, road: [320, RZ + 7] };
} };
