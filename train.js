/* DSAT CITY: DSAT RAIL. A railway station in every country: buy a ticket at the green marker, board at the blue marker with E,
   sit in the coach while the country goes past the windows, and get out at the station of the other country.
   Everything is drawn in code and is original. */
window.DSAT_TRAIN = { install(ctx, kit) {
  'use strict';
  const { T, scene, camera, keys } = ctx, { bx, tube, at, flush, solid, rnd, rr } = kit;
  const group = new T.Group(); group.name = 'rail'; scene.add(group);
  const PI = Math.PI, CX = -420, RED = '#a8261f', CREAM = '#f0e6cf', DARK = '#23272c', IRON = '#3a4046', S = { ticket: null, t: 0, to: null, from: null, faded: false, trips: 0 };
  const LOOK = { city: ['#7f9a55', '#4a7038', '#cdbfa6'], ver: ['#8fae5c', '#7a8f52', '#e8a06c'], sand: ['#d8b57a', '#7f9a4a', '#c98a4b'], frost: ['#eef2f5', '#2f5a3c', '#8d6e63'], neon: ['#2a2f3a', '#33506a', '#ff3ea5'] };
  const signs = {};
  function sign(par, text, bg, fg, x, y, z, w, h, ry) {
    const k = text + bg; if (!signs[k]) { const c = document.createElement('canvas'); c.width = 512; c.height = Math.max(48, Math.round(512 * h / w)); const q = c.getContext('2d'); q.fillStyle = bg; q.fillRect(0, 0, 512, c.height); let px = c.height * 0.6; q.font = `700 ${px}px Arial, sans-serif`; const l = q.measureText(text).width; if (l > 470) { px *= 470 / l; q.font = `700 ${px}px Arial, sans-serif`; } q.fillStyle = fg; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(text, 256, c.height / 2 + 2); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; signs[k] = new T.MeshBasicMaterial({ map: t }); }
    const m = new T.Mesh(new T.PlaneGeometry(w, h), signs[k]); m.position.set(x, y, z); m.rotation.y = ry || 0; par.add(m); return m;
  }

  /* ---------- the train you see at the platform (along z, engine to the north) ---------- */
  function coach(z, eng) {
    const L = 19; bx('metal', 0, 0.55, z, 2.5, 0.5, L - 1, DARK); bx('paint', 0, 1.25, z, 2.9, 1.1, L, RED); bx('paint', 0, 1.86, z, 2.92, 0.12, L, '#ffcf5a'); bx('paint', 0, 3.3, z, 2.9, 0.5, L, CREAM); bx('metal', 0, 3.62, z, 2.5, 0.2, L - 0.3, '#8d9296');
    bx('glass', 0, 2.5, z, 2.8, 1.2, L - 0.2, '#26343c'); for (let i = 0; i <= 8; i++) bx('paint', 0, 2.5, z - L / 2 + 0.15 + i * (L - 0.3) / 8, 2.9, 1.2, 0.3, CREAM);
    for (const q of [-7.2, 7.2]) for (const s of [-1, 1]) { bx('paint', s * 1.46, 1.95, z + q, 0.05, 2.3, 1.3, '#7c1a15'); bx('glass', s * 1.49, 2.5, z + q, 0.03, 0.9, 0.8, '#26343c'); }
    for (const q of [-6.6, -4.8, 4.8, 6.6]) for (const s of [-0.72, 0.72]) tube('metal', [s - 0.08, 0.42, z + q], [s + 0.08, 0.42, z + q], 0.42, 0.42, '#1a1c1f', 12, true);
    if (eng) { const n = z - L / 2; bx('paint', 0, 1.5, n - 0.7, 2.7, 1.7, 1.4, RED); bx('glass', 0, 2.75, n - 0.35, 2.5, 0.9, 0.9, '#1c262c', 0.35); for (const s of [-0.9, 0.9]) bx('glow', s, 1.3, n - 1.43, 0.36, 0.26, 0.06, '#fff3cf'); bx('metal', 0, 0.55, n - 1.3, 2.4, 0.5, 0.5, DARK); }
  }

  /* ---------- stations ---------- */
  const stations = {};
  function build(id, name, zc) {
    const g = new T.Group(), z = zc - 48, X = CX; group.add(g);
    let blocked = 0; for (let x = X - 8; x <= X + 9; x += 1) for (let q = z - 32; q <= z + 25; q += 1) if (ctx.pointBlocked(x, 1, q)) blocked++;
    at(X, z);
    bx('pave', -1.5, 0.05, 0, 9, 0.1, 50, '#cfc6b4'); bx('pave', -1.5, 0.05, 29.5, 5, 0.1, 9, '#cfc6b4'); bx('paint', 2.4, 0.11, 0, 0.35, 0.02, 48, '#ffc83a'); bx('dirt', 6, 0.06, -3, 5.4, 0.12, 58, '#8b8378');
    for (let q = -31; q < 25; q += 1.1) bx('wood', 6, 0.14, q, 2.7, 0.08, 0.28, '#5d4636'); for (const s of [-0.72, 0.72]) bx('metal', 6 + s, 0.22, -3, 0.08, 0.1, 56, '#9aa1a8');
    bx('metal', 6, 0.9, 24.6, 2.6, 0.5, 0.4, RED); for (const s of [-0.9, 0.9]) { bx('metal', 6 + s, 0.55, 24.9, 0.25, 1.1, 0.5, DARK); tube('metal', [6 + s, 0.95, 23.9], [6 + s, 0.95, 24.5], 0.22, 0.22, '#15171a', 10, true); }
    // tunnel mouth at the far end
    bx('stone', 3.4, 2.7, -29, 1.4, 5.4, 6, '#a59b8a'); bx('stone', 8.6, 2.7, -29, 1.4, 5.4, 6, '#a59b8a'); bx('stone', 6, 5.8, -29, 8, 1.2, 6.4, '#b7ad9b'); bx('paint', 6, 2.6, -31.6, 3.9, 5.2, 0.3, '#050607');
    // roof on one row of pillars, benches, lamps, ticket office
    for (const q of [-21, -11, -1, 9, 21]) { tube('metal', [-5.3, 0, q], [-5.3, 4.4, q], 0.16, 0.13, IRON, 8); bx('metal', -1.4, 4.5, q, 8.4, 0.2, 0.2, IRON); solid(X - 5.3, z + q, 0.4, 0.4, 4); bx('glow', -1, 4.36, q, 2.2, 0.06, 0.22, '#fff0cc'); }
    bx('paint', -1.4, 4.72, 0, 8.8, 0.16, 48, RED); bx('paint', 3.02, 4.62, 0, 0.12, 0.42, 48, CREAM);
    for (const q of [-16, -6, 4]) { for (let i = 0; i < 4; i++) bx('wood', -4.5 + i * 0.13, 0.5, q, 0.1, 0.05, 2.2, '#8a5a36'); for (let i = 0; i < 3; i++) bx('wood', -4.72, 0.7 + i * 0.14, q, 0.05, 0.1, 2.2, '#8a5a36'); for (const s of [-0.9, 0.9]) bx('metal', -4.3, 0.28, q + s, 0.5, 0.5, 0.06, IRON); solid(X - 4.4, z + q, 0.7, 2.2, 0.6); }
    bx('plaster', -4.1, 1.7, 15, 2.8, 3.4, 4.6, CREAM); bx('paint', -4.1, 3.46, 15, 3.1, 0.14, 4.9, RED); bx('glass', -2.68, 1.9, 15, 0.06, 1.3, 2.2, '#36505c'); bx('wood', -2.5, 1.12, 15, 0.5, 0.08, 2.6, '#6b4a30'); solid(X - 4.1, z + 15, 2.8, 4.6, 3.4);
    at(X + 6, z); coach(11.5); coach(-8.2, true); bx('metal', 0, 0.9, 1.65, 0.8, 1.4, 0.8, DARK); solid(X + 6, z + 1, 2.9, 42, 3.8);
    flush(g);
    sign(g, 'TICKETS', RED, '#ffffff', X - 2.67, 2.95, z + 15, 2.2, 0.5, PI / 2);
    const nm = name + ' STATION'; for (const s of [-1, 1]) sign(g, nm, '#123a5a', '#ffffff', X - 1.4, 5.5, z + 24.2 * s, 8, 1.2, s > 0 ? 0 : PI); sign(g, nm, '#123a5a', '#ffffff', X + 3.1, 5.45, z, 12, 1.2, PI / 2); sign(g, nm, '#123a5a', '#ffffff', X - 5.85, 5.45, z, 12, 1.2, -PI / 2);
    const gate = ctx.makeMarker(0x4fb3ff); ctx.setMarker(gate, X + 2.3, z + 4.3, 0.5); g.add(gate);
    const m = ctx.makeMarker(0x2ecc71); ctx.setMarker(m, X - 0.6, z + 15, 0.6);
    ctx.SHOPS.push({ id: 'rail', st: id, name: 'DSAT RAIL · ' + nm + ' · TICKETS', x: X - 0.6, z: z + 15, m, color: '#e0524a' });
    ctx.mapAt(id, X - 6, z - 25, 9, 50, '#d9cfbb'); ctx.mapAt(id, X + 4.5, z - 32, 3, 57, RED);
    stations[id] = { id, name, x: X, z, g, gate, blocked, out: [X - 1.2, z + 8], crew: [] };
  }
  for (const c of ctx.countries) build(c.id, c.name, c.z);

  /* ---------- the coach you sit in: a room high above the empty east, the country moves past it ---------- */
  const OX = 3600, OZ = 1500, FY = 60, ride = new T.Group(), g = new T.Group(); ride.position.set(OX, FY, OZ); ride.visible = false; group.add(ride); ride.add(g);
  const cab = { g, yaw: 0, pitch: 0 }, ROOM = { isTrain: true, pub: true, id: 'train', name: 'DSAT RAIL', hw: 1.3, hd: 8.6, ox: OX, oz: OZ, floorY: FY, exit: [OX, OZ + 900] }, seats = [];
  at(0, 0);
  bx('wood', 0, -0.06, 0, 2.9, 0.12, 18, '#7a6450'); bx('paint', 0, 0.01, 0, 0.62, 0.02, 17.6, '#7c1a15');
  for (const s of [-1, 1]) { bx('paint', s * 1.45, 0.42, 0, 0.1, 0.84, 18, CREAM); bx('wood', s * 1.38, 0.86, 0, 0.16, 0.06, 18, '#8a5a36'); bx('paint', s * 1.45, 2.2, 0, 0.1, 0.5, 18, CREAM); for (let i = 0; i <= 8; i++) bx('paint', s * 1.45, 1.42, -8.8 + i * 2.2, 0.1, 1.1, 0.22, CREAM); bx('metal', s * 1.15, 1.98, 0, 0.5, 0.05, 17, '#b9bec4'); bx('metal', s * 0.9, 2.02, 0, 0.04, 0.1, 17, '#d5d9dd'); }
  bx('paint', 0, 2.5, 0, 2.95, 0.12, 18, '#f7f1e2'); bx('glow', 0, 2.42, 0, 0.3, 0.05, 16, '#fff2d2');
  for (const s of [-1, 1]) { bx('wood', s * 0.95, 1.2, 8.95, 1, 2.5, 0.1, '#8a5a36'); bx('wood', s * 0.95, 1.2, -8.95, 1, 2.5, 0.1, '#8a5a36'); bx('glass', 0, 1.25, s * 8.95, 0.9, 2.4, 0.06, '#26343c'); }
  for (let r = 0; r < 8; r++) for (const x of [-1.08, -0.6, 0.6, 1.08]) { const z = 7 - r * 2, o = new T.Group(); o.visible = false; g.add(o); bx('paint', x, 0.26, z, 0.45, 0.42, 0.5, '#27506e'); bx('paint', x, 0.82, z - 0.27, 0.45, 0.84, 0.12, '#2d5d80'); bx('paint', x, 1.16, z - 0.2, 0.36, 0.16, 0.05, '#f0e6cf'); const i = seats.length; seats.push({ x, z: z + 0.02, box: i % 5 === 1 || i % 7 === 3 ? o : null }); }
  const mine = seats.find((s) => s.x === -0.6 && s.z < 4 && s.z > 0) || seats[9]; mine.box = null;
  flush(g, false); g.userData = { floorY: 0, seats };

  // the country outside: a 240 m strip that repeats, one look for every land
  const strips = {}, LEN = 240;
  function strip(id) {
    if (strips[id]) return strips[id]; const [land, leaf, wall] = LOOK[id] || LOOK.city, a = new T.Group(); at(0, 0);
    bx('paint', 0, -1.35, 0, 420, 0.3, LEN, land); bx('dirt', 0, -1.12, 0, 5, 0.2, LEN, '#8b8378');
    for (let z = -LEN / 2; z < LEN / 2; z += 30) { tube('metal', [-5, -1.2, z], [-5, 5.4, z], 0.12, 0.09, IRON, 6); bx('metal', -3.4, 5, z, 3.4, 0.1, 0.1, IRON); }
    for (let i = 0; i < 90; i++) { const s = i & 1 ? 1 : -1, x = s * rr(9, 75), z = rr(-LEN / 2 + 4, LEN / 2 - 4), h = rr(3, 6.5); if (id === 'sand' && i % 3) { tube('paint', [x, -1.2, z], [x, h * 0.6, z], 0.35, 0.28, leaf, 7, true); bx('paint', x, h * 0.25, z, 1.8, 0.35, 0.35, leaf); continue; } tube('wood', [x, -1.2, z], [x, h * 0.4, z], 0.22, 0.16, '#5d4636', 6); for (let k = 0; k < 3; k++) tube('paint', [x, h * (0.2 + k * 0.26), z], [x, h * (0.62 + k * 0.26), z], h * (0.32 - k * 0.07), 0.05, leaf, 8); }
    for (let i = 0; i < 16; i++) { const s = i & 1 ? 1 : -1, x = s * rr(26, 80), z = -LEN / 2 + 8 + i * 14, w = rr(6, 10), h = id === 'neon' ? rr(12, 38) : rr(3.5, 6); bx('plaster', x, h / 2 - 1.2, z, w, h, w * 0.8, id === 'neon' ? '#1d2330' : wall); if (id === 'neon') for (let y = 2; y < h - 2; y += 3) bx('glow', x - s * (w / 2 + 0.04), y, z, 0.06, 0.4, w * 0.7, i % 3 ? '#3ef0ff' : wall); else { bx('paint', x, h - 1, z, w + 0.8, 0.5, w * 0.8 + 0.8, id === 'frost' ? '#f6fafc' : '#9c4a34'); for (const q of [-1.4, 1.4]) bx('glass', x - s * (w / 2 + 0.03), 0.9, z + q, 0.05, 1.2, 1, '#26343c'); } }
    flush(a, false); const b = a.clone(); a.visible = b.visible = false; ride.add(a, b); return (strips[id] = [a, b]);
  }
  // the tunnel under the sea between the two countries
  const tunnel = new T.Group(); at(0, 0); for (const s of [-1, 1]) bx('stone', s * 3.4, 1.4, 0, 0.6, 6, 150, '#5c5a57'); bx('stone', 0, 4.6, 0, 7.4, 0.6, 150, '#4c4a48'); for (let z = -72; z < 75; z += 8) for (const s of [-1, 1]) bx('glow', s * 3.05, 2.3, z, 0.08, 0.16, 1.3, '#ffcf8a'); flush(tunnel, false); tunnel.visible = false; ride.add(tunnel);

  const veil = document.createElement('div'); veil.id = 'trainVeil'; veil.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity .45s;z-index:12'; document.body.appendChild(veil);
  const TIME = 9.5, V = 34; let riding = false, scroll = 0, clack = 0, spaceWas = false;
  const price = (a, b) => 60 + Math.round(Math.abs(stations[a].z - stations[b].z) / 1000) * 25;

  /* ---------- ticket office ---------- */
  function desk(s, row) {
    if (S.ticket && S.ticket.from === s.st) { row('🎫 TICKET: ' + stations[S.ticket.to].name, 'Neele marker par jao aur E dabao', 0, () => {}, 'READY'); return; }
    for (const id in stations) if (id !== s.st) row('🚆 ' + stations[id].name, 'Train · ' + (Math.abs(stations[id].z - stations[s.st].z) / 1000).toFixed(1) + ' km · jahaz se sasti', price(s.st, id), () => { S.ticket = { from: s.st, to: id }; ctx.toast('Ticket mil gaya: ' + stations[id].name + ' · neele marker par jao aur E dabao', 4); });
  }
  function atGate() { const p = ctx.P().pos; for (const id in stations) { const q = stations[id].gate.position; if (Math.hypot(p.x - q.x, p.z - q.z) < 3.2) return stations[id]; } return null; }

  /* ---------- the trip ---------- */
  function board() {
    const P = ctx.P(); if (riding) { ctx.toast('Train chal rahi hai · Space: foran pahuncho'); return true; } if (P.car || P.heli || P.ride || ctx.curHouse()) return false;
    const st = atGate(); if (!st) return false; if (ctx.wanted() > 0) { ctx.toast('Pehle police se bacho, phir train milegi'); return true; }
    if (!S.ticket || S.ticket.from !== st.id) { ctx.toast('Pehle ticket lo: counter par hara marker'); return true; }
    go(st.id, S.ticket.to); return true;
  }
  function go(from, to) {
    S.ticket = null; S.from = stations[from]; S.to = stations[to]; S.t = 0; S.faded = false; S.trips++; riding = true; spaceWas = true; scroll = 0; strip(from); strip(to); ROOM.name = 'TRAIN · ' + S.to.name;
    ctx.enter(ROOM); ride.visible = true; ctx.lamp([OX, FY + 2.2, OZ], 0.9); ctx.sit(cab, mine); ctx.place(cab); show(0); ctx.horn(); ctx.banner('DSAT RAIL', S.to.name + ' ja rahe hain', '#ffcf5a', 1.6);
  }
  function show(t) {
    const inTunnel = t > 3.6 && t < 6.4, id = (t < 5 ? S.from : S.to).id; tunnel.visible = inTunnel; tunnel.position.z = -(scroll % 8);
    for (const k in strips) strips[k].forEach((o, i) => { o.visible = k === id; let z = i * LEN - (scroll % LEN); o.position.z = z; });
  }
  function close() { riding = false; ride.visible = false; ctx.clear(cab); ctx.lamp(null, 0); ctx.leave(ROOM); }
  function arrive() {
    const to = S.to, P = ctx.P(); ctx.stand(); close(); const [x, z] = to.out; P.pos.set(x, 0, z); P.y = ctx.groundY(x, z); P.vy = 0; ctx.face(0); P.human.position.set(x, P.y, z); P.human.rotation.set(0, 0, 0);
    ctx.horn(); ctx.banner('WELCOME TO ' + to.name, 'Station se bahar jao · wapsi ka ticket isi counter par', '#5fdc7a', 3); setTimeout(() => { veil.style.opacity = 0; }, 350);
  }
  function update(dt) {
    const P = ctx.P(), me = P.car ? P.car.pos : P.pos;
    if (riding) {
      if (ctx.curHouse() !== ROOM || ctx.down()) { ctx.stand(); close(); veil.style.opacity = 0; return; } // taken out of the coach by something else
      S.t += dt; const sp = V * Math.min(1, 0.25 + S.t / 2.5); scroll += sp * dt; clack -= dt; if (clack <= 0) { clack = 0.62; ctx.clack(); }
      if (keys.Space && !spaceWas && S.t < TIME - 0.6) S.t = TIME - 0.6; spaceWas = !!keys.Space;
      if (!S.faded && S.t >= TIME - 0.6) { S.faded = true; veil.style.opacity = 1; } if (S.t >= TIME) { arrive(); return; }
      show(S.t); ctx.fill(cab); ctx.place(cab); P.human.position.y += Math.sin(S.t * 11) * 0.006; ctx.prompt('🚆 ' + S.to.name + ' ja rahe hain… · Space: foran pahuncho'); return;
    }
    const room = !!ctx.curHouse();
    for (const id in stations) {
      const s = stations[id], d = Math.hypot(me.x - s.x, me.z - s.z); s.g.visible = !room && d < 620; s.gate.userData.arrow.rotation.y += dt * 2;
      if (!room && d < 70 && !s.crew.length) { for (const [rb, x, z, f, k] of [['f04', -1.4, -9, 1.2, 'phone'], ['m05', -2.6, 1.5, 1.6, 'talk'], ['f08', -1.7, 1.9, -1.9, 'talk'], ['m02', -3.6, 11.4, 0.4, 'guard']]) s.crew.push(ctx.man(rb, s.x + x, s.z + z, f, k)); } else if (s.crew.length && (room || d > 130)) { for (const p of s.crew) ctx.unman(p); s.crew.length = 0; }
    }
    if (!room && !P.car && !P.heli) { const st = atGate(); if (st) ctx.prompt(S.ticket && S.ticket.from === st.id ? '🚆 E: train mein baitho · ' + stations[S.ticket.to].name : '🚆 Pehle counter se ticket lo (hara marker)'); }
  }
  return { floorY: FY, update, board, desk, go, stations, group, state: S, seats, cab, price, get riding() { return riding ? cab : null; } };
} };
