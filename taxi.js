/* DSAT CITY: taxi. Phone (U) > Taxi: pick where you want to go, the cab drives up to you, E or G to get in.
   It works everywhere outdoors: a cab that cannot find a way to you, or gets stuck on the road, is put in the right place. */
window.DSAT_TAXI = { install(ctx) {
  'use strict';
  const { $, vehicles, keys, angDiff } = ctx, S = { v: null, state: 'none', dest: null, fare: 0, t: 0, still: 0, best: 0, log: [] };
  let pick = false, spaceWas = false, fading = 0;
  const veil = document.createElement('div'); veil.id = 'taxiVeil'; veil.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity .3s;z-index:12'; document.body.appendChild(veil);
  const say = (t, s) => ctx.toast(t, s || 3), hyp = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), fareOf = (d) => Math.max(20, Math.round(d / 10) * 2);
  const clear = (x, z, r = 1.5) => { for (const [a, b] of [[0, 0], [r, r], [r, -r], [-r, r], [-r, -r]]) if (ctx.pointBlocked(x + a, 0.8, z + b)) return false; return !ctx.isSea(x, z); };
  const free = (x, z, me) => clear(x, z) && !vehicles.some((o) => o !== me && Math.hypot(o.pos.x - x, o.pos.z - z) < 5);
  function near(x, z, r0, me) { for (let r = r0; r < r0 + 45; r += 2.5) for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8 + r, q = x + Math.cos(a) * r, w = z + Math.sin(a) * r; if (free(q, w, me) && Math.abs(ctx.groundY(q, w) - ctx.groundY(x, z)) < 1.5) return { x: q, z: w }; } return null; }
  // a place you can board from (under 8 m); in narrow spots a tighter one, and at worst right beside you
  function beside(p, me) {
    for (const cr of [1.5, 1, 0.5]) for (let r = 4.4; r < 8.2; r += 0.9) for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; if (clear(x, z, cr) && !vehicles.some((o) => o !== me && Math.hypot(o.pos.x - x, o.pos.z - z) < 2 + cr * 2) && Math.abs(ctx.groundY(x, z) - ctx.groundY(p.x, p.z)) < 1.5) return { x, z }; }
    return { x: p.x + 4.6, z: p.z };
  }
  function put(v, s, face) { v.pos.set(s.x, ctx.groundY(s.x, s.z), s.z); v.vel.set(0, 0, 0); if (face != null) v.heading = face; v.ai = null; }

  /* ---------- phone page ---------- */
  function button(name, desc, fn) { const b = document.createElement('button'); b.type = 'button'; b.className = 'phone-app'; const t = document.createElement('b'), d = document.createElement('span'); t.textContent = name; d.textContent = desc; b.append(t, d); b.addEventListener('click', fn); $('phoneList').append(b); return b; }
  function head(t) { const h = document.createElement('div'); h.className = 'ph-sec'; h.textContent = t; $('phoneList').append(h); }
  function why() { const P = ctx.P(); return ctx.curHouse() || ctx.flying() ? 'Pehle bahar niklo, taxi andar nahi aa sakti.' : P.heli ? 'Pehle helicopter se utro.' : P.car ? 'Pehle apni gaari se utro (E).' : P.swim ? 'Pehle paani se bahar aao.' : ''; }
  function menu() {
    const P = ctx.P(), no = why(); $('phoneList').innerHTML = ''; head('🚕 TAXI — KAHAN JANA HAI?');
    if (no) { button('⚠ Taxi abhi nahi aa sakti', no, () => ctx.closePhone()); button('← Wapas', 'Phone ka menu', ctx.renderPhone); return 'keep'; }
    if (S.v) button('✖ Taxi cancel karo', 'Jo taxi bulayi hai use wapas bhej do', () => { drop(); ctx.closePhone(); say('Taxi cancel ho gayi'); });
    const list = ctx.places().map((q) => ({ n: q[0], x: q[1], z: q[2], d: Math.hypot(q[1] - P.pos.x, q[2] - P.pos.z), top: q[3] })).filter((q) => q.d > 40).sort((a, b) => (b.top || 0) - (a.top || 0) || a.d - b.d);
    for (const q of list) { const f = fareOf(q.d); button(q.n, (q.d > 950 ? (q.d / 1000).toFixed(1) + ' km' : Math.round(q.d) + ' m') + ' · $' + f + (P.money < f ? ' · paise kam hain' : ''), () => { if (P.money < f) { say('Paise kam hain. Kiraya $' + f + ' hai'); return; } ctx.closePhone(); book(q, f); }); }
    button('🗺 Map par jagah chuno', 'Map khulega, jahan jana ho wahan click karo', () => { ctx.closePhone(); ctx.clearGps(); pick = true; ctx.openMap(); say('Map par click karo, phir map band karo (M)', 4); });
    button('← Wapas', 'Phone ka menu', ctx.renderPhone); return 'keep';
  }

  /* ---------- the cab comes ---------- */
  function drop() { const v = S.v; S.v = null; S.state = 'none'; if (v && vehicles.includes(v) && !v.passenger && v.role === 'chauffeur') ctx.removeVehicle(v); }
  function book(dest, fare) {
    const no = why(); if (no) { say(no); return false; } drop(); const P = ctx.P(), me = P.pos; let spot = null, score = -1;
    for (const r of [46, 36, 27]) { for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12, x = me.x + Math.cos(a) * r, z = me.z + Math.sin(a) * r; if (!free(x, z)) continue; let ok = true; for (let s = 6; s < r && ok; s += 2) if (!clear(me.x + Math.cos(a) * s, me.z + Math.sin(a) * s, 1.2)) ok = false; if (!ok) continue; const q = (ctx.inBlock(x, z) ? 0 : 1) + (Math.abs(Math.sin(a * 2)) < 0.3 ? 0.5 : 0); if (q > score) { score = q; spot = { x, z }; } } if (spot) break; }
    const far = !!spot; spot = spot || near(me.x, me.z, 5.5); if (!spot) { say('Yahan taxi ke liye jagah nahi hai. Thora khuli jagah par jao'); return false; }
    const v = ctx.createVehicle('taxi', 0xf5c518, spot.x, spot.z, Math.atan2(me.x - spot.x, me.z - spot.z), 'chauffeur'); put(v, spot); v.taxi = true; v.driverMesh.visible = true;
    Object.assign(S, { v, dest, fare, state: 'coming', t: 0, still: 0, best: 1e9, sp: far ? 8 : 0 }); S.log.push('book'); ctx.beep(); say('🚕 Taxi aa rahi hai · ' + dest.n + ' · $' + fare, 3.5); return true;
  }
  function arrive() { S.state = 'wait'; S.t = 0; S.v.vel.set(0, 0, 0); S.log.push('here'); ctx.honk(); ctx.banner('TAXI AA GAYI', 'E dabao aur baith jao', '#f5c518', 2.6); }
  function board(any) {
    const v = S.v, P = ctx.P(); if (!v || !v.alive || (S.state !== 'wait' && S.state !== 'coming') || P.car || P.ride || P.heli) return false; const d = hyp(v.pos, P.pos); if (d > 9) return false;
    if (!any && S.state !== 'wait' && d > 5.5) { const o = ctx.nearestVehicle(3.6); if (o && o !== v) return false; }
    if (P.money < S.fare) { say('Paise kam hain. Kiraya $' + S.fare + ' hai'); return true; }
    ctx.startRide(v); return true;
  }
  function start(v) { // called by startRide
    if (S.v !== v) return; ctx.addMoney(-S.fare); S.state = 'ride'; S.t = S.still = 0; S.best = 1e9; v.ai = null; spaceWas = true; S.log.push('ride'); say('🚕 ' + S.dest.n + ' chalte hain · $' + S.fare, 3);
  }

  /* ---------- the trip ---------- */
  function finish() { const v = S.v, who = v.passenger, n = S.dest.n; S.v = null; S.state = 'none'; S.log.push('done'); v.vel.set(0, 0, 0); if (who) ctx.endRide(who); ctx.banner('PAHUNCH GAYE', n, '#f5c518', 2.6); }
  function skip() { if (fading) return; fading = 0.35; veil.style.opacity = 1; S.log.push('skip'); }
  function drive(v, dt) {
    if (S.v !== v) { v.vel.multiplyScalar(Math.exp(-4 * dt)); if (!v.passenger) v.role = 'parked'; return; }
    S.t += dt; if (S.state === 'coming') v.health = 100; const P = v.passenger || ctx.P();
    if (S.state === 'coming' || S.state === 'wait') {
      const d = hyp(v.pos, P.pos); if (S.state === 'wait') { v.vel.set(0, 0, 0); if (d > 26) { S.state = 'coming'; S.t = 0; S.sp = 0; } else if (S.t > 150) { drop(); say('Taxi wapas chali gayi'); return; } else if (!P.car && !P.ride && d < 9) ctx.showPrompt('🚕 E: taxi mein baitho · ' + S.dest.n); return; }
      if (P.car || P.heli || ctx.curHouse()) { v.vel.set(0, 0, 0); if (S.t > 90) drop(); return; }
      if (d < 6.2) { arrive(); return; }
      if (S.t > 11 || S.still > 2.5) { const s = beside(P.pos, v); S.still = 0; S.t = 0; put(v, s, Math.atan2(P.pos.x - s.x, P.pos.z - s.z) + Math.PI / 2); arrive(); return; }
      let turn = angDiff(v.heading, Math.atan2(P.pos.x - v.pos.x, P.pos.z - v.pos.z)); let want = Math.min(13, 2.2 + (d - 5) * 0.55); if (d < 15) want = Math.min(want, 4.4); const sh = Math.sin(v.heading), ch = Math.cos(v.heading);
      for (const p of ctx.peds) { const ax = p.pos.x - v.pos.x, az = p.pos.z - v.pos.z, f = ax * sh + az * ch; if (f > 0 && f < 9 && Math.abs(ax * ch - az * sh) < 2) want = Math.min(want, 2.5); }
      S.sp += Math.max(-13 * dt, Math.min(6 * dt, want - S.sp)); v.heading += Math.max(-1, Math.min(1, turn * 2.5)) * Math.min(2, S.sp * 0.35) * dt; v.steer = Math.max(-0.5, Math.min(0.5, turn)); v.vel.set(Math.sin(v.heading) * S.sp, 0, Math.cos(v.heading) * S.sp); v.pos.addScaledVector(v.vel, dt); ctx.worldCollide(v, dt);
      if (d < S.best - 0.3) { S.best = d; S.still = 0; } else S.still += dt; return;
    }
    if (S.state === 'fade') { v.vel.set(0, 0, 0); if (S.t > 0.7) finish(); return; }
    if (S.state !== 'ride') return; v.health = Math.max(v.health, 60);
    const D = S.dest, d = hyp(v.pos, D), sp = keys.Space && !spaceWas; spaceWas = !!keys.Space;
    if (fading) { v.vel.multiplyScalar(Math.exp(-3 * dt)); fading -= dt; if (fading <= 0) { fading = 0; const s = near(D.x, D.z, 0, v) || D; put(v, s); P.pos.set(s.x, 0, s.z); S.state = 'fade'; S.t = 0; setTimeout(() => { veil.style.opacity = 0; }, 150); } return; }
    if (d < 13) { ctx.driveVehicle(v, { throttle: 0, steer: 0, handbrake: true }, dt); if (v.vel.length() < 1.5) finish(); return; }
    const grid = ctx.inGrid(v.pos.x, v.pos.z) && ctx.inGrid(D.x, D.z); if (d < S.best - 3) { S.best = d; S.still = 0; } else S.still += dt;
    if (sp || !grid && S.t > 2.2 || S.still > 14) { skip(); return; }
    if (grid) { ctx.roadChaser(v, dt, D, 21, false); ctx.showPrompt('🚕 ' + D.n + ' · ' + Math.round(d) + ' m · SPACE: foran pahuncho · E: utro'); } else { ctx.driveVehicle(v, { throttle: 0.35, steer: 0, handbrake: false }, dt); ctx.showPrompt('🚕 ' + D.n + ' ja rahe hain…'); }
    ctx.worldCollide(v, dt);
  }
  function ended(v) { if (S.v === v) { S.v = null; S.state = 'none'; fading = 0; veil.style.opacity = 0; } }
  function update() {
    if (S.v && (!S.v.alive || !vehicles.includes(S.v) || S.v.role !== 'chauffeur' && !S.v.passenger)) { const alive = S.v.alive; ended(S.v); if (!alive) say('Taxi toot gayi. Dobara bulao'); }
    if (pick && !ctx.mapOpen()) { pick = false; const g = ctx.gps(); if (g) { const P = ctx.P(), d = Math.hypot(g.x - P.pos.x, g.z - P.pos.z), f = fareOf(d); if (P.money < f) say('Paise kam hain. Kiraya $' + f + ' hai'); else book({ n: 'Map wali jagah', x: g.x, z: g.z }, f); } else say('Map par jagah nahi chuni'); }
  }
  return { menu, book, board, start, drive, ended, update, state: S, fareOf };
} };
