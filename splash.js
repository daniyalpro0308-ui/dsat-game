/* DSAT CITY: water on the road. In the rain cars throw up water: a little on wet asphalt, a lot where the road really has a
   puddle (the same noise picture that draws the puddles is read here). People who get soaked stop and shout. */
window.DSAT_SPLASH = { install(ctx) {
  'use strict';
  const { T, WX, tfbm, HALF, ROAD } = ctx, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), fr = (q) => q - Math.floor(q), R = (a, b) => a + Math.random() * (b - a);
  const drops = ctx.pool(1400), S = { drops: 0, bursts: 0, soaked: 0 }, vel = new T.Vector3(); let sndT = 0, footT = 0, heroT = 0;
  const paved = (x, z) => Math.abs(x) < HALF + ROAD / 2 && Math.abs(z) < HALF + ROAD / 2 ? !ctx.inBlock(x, z) : Math.abs(z + 148) < 6 && x > 295 && x < 502;
  function puddle(x, z) { return clamp((tfbm(fr(x / 72), 1 - fr(z / 72), 4, 5, 5) - 0.47) * 7, 0, 1); } // 0 = no standing water, 1 = deep
  function depth(x, z) { const wet = Math.min(1, WX.rain * 1.4); return wet < 0.05 || !paved(x, z) ? 0 : wet * (0.1 + 0.9 * puddle(x, z)); }
  function drop(x, y, z, vx, vy, vz, size, life) { S.drops++; drops.emit(3, x, y, z, vx, vy, vz, life, size * 1.7, 1.22, 1.3, 1.36); }
  function mist(x, y, z, vx, vy, vz, size) { drops.emit(0, x, y, z, vx, vy, vz, 0.7, size * 1.25, 1.1, 1.18, 1.24); }
  function soak(p, v, mine) {
    p.soakT = 9; S.soaked++; for (let i = 0; i < 16; i++) drop(p.pos.x + R(-0.3, 0.3), p.pos.y + R(0.8, 1.9), p.pos.z + R(-0.3, 0.3), R(-1.5, 1.5), R(0.5, 2.5), R(-1.5, 1.5), R(0.1, 0.2), 0.7);
    if (p.state === 'walk' || p.state === 'pause') { p.state = 'pause'; p.timer = 5; p.h.rotation.y = Math.atan2(v.pos.x - p.pos.x, v.pos.z - p.pos.z); }
    const B = ctx.bol(); if (B) B.say(p, 'soak', mine ? 0.6 : 0, mine);
  }
  function update(dt) {
    drops.update(dt); sndT -= dt; footT -= dt; heroT -= dt; const P = ctx.P(), me = P.car ? P.car.pos : P.pos; for (const p of ctx.peds) if (p.soakT > 0) { p.soakT -= dt; if (p.soakT > 4 && Math.random() < dt * 14) drop(p.pos.x + R(-0.25, 0.25), p.pos.y + R(0.5, 1.6), p.pos.z + R(-0.25, 0.25), 0, 0, 0, 0.09, 0.45); }
    if (dt <= 0 || WX.rain < 0.05 || ctx.curHouse()) return;
    for (const v of ctx.vehicles) {
      const dx = v.pos.x - me.x, dz = v.pos.z - me.z; if (v.cfg.boat || v.air || !v.alive || dx * dx + dz * dz > 4900) continue; ctx.velOf(v, vel); const sp = Math.hypot(vel.x, vel.z); if (sp < 3.5) { v.wetD = 0; continue; }
      const mine = v === P.car, fx = Math.sin(v.heading), fz = Math.cos(v.heading), rx = -fz, rz = fx, half = v.cfg.W * 0.45; let big = 0;
      for (const s of [-1, 1]) {
        const x = v.pos.x + fx * v.cfg.L * 0.3 + rx * s * half, z = v.pos.z + fz * v.cfg.L * 0.3 + rz * s * half, d = depth(x, z); if (!d) continue; const amt = d * clamp(sp / 18, 0.2, 1.5); big = Math.max(big, amt);
        let n = amt * dt * (mine ? 170 : 70); n = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); for (let i = 0; i < n; i++) { const side = s * R(1, 2 + amt * 6), up = R(0.8, 1.6 + amt * 4.6); drop(x + R(-0.2, 0.2), v.pos.y + 0.12, z + R(-0.2, 0.2), vel.x * R(0.15, 0.45) + rx * side, up, vel.z * R(0.15, 0.45) + rz * side, R(0.09, 0.14 + amt * 0.16), R(0.45, 0.9)); }
        if (Math.random() < amt * dt * 30) mist(x, v.pos.y + 0.3, z, vel.x * 0.2 + rx * s * 1.5, 0.9, vel.z * 0.2 + rz * s * 1.5, 0.5 + amt * 0.7);
      }
      if (big > 0.55 && (v.wetD || 0) < 0.35) { // just hit a deep puddle: a sheet of water on both sides
        S.bursts++; for (const s of [-1, 1]) for (let i = 0; i < (mine ? 80 : 26); i++) { if (i % 6 === 0) mist(v.pos.x + fx * v.cfg.L * 0.25 + rx * s * half, v.pos.y + 0.4, v.pos.z + fz * v.cfg.L * 0.25 + rz * s * half, vel.x * 0.3 + rx * s * R(1, 5), R(1, 3.2), vel.z * 0.3 + rz * s * R(1, 5), 0.9); const side = s * R(2, 3 + big * 6); drop(v.pos.x + fx * v.cfg.L * R(0.1, 0.4) + rx * s * half, v.pos.y + 0.12, v.pos.z + fz * v.cfg.L * R(0.1, 0.4) + rz * s * half, vel.x * 0.35 + rx * side, R(1.5, 2.5 + big * 4), vel.z * 0.35 + rz * side, R(0.12, 0.34), R(0.5, 1)); }
        if (sndT <= 0) { sndT = 0.2; const near = 1 - Math.sqrt(dx * dx + dz * dz) / 70; ctx.noiseHit(0.55, 1300, 0.5 * big * near, 'bandpass'); ctx.noiseHit(0.3, 420, 0.35 * big * near); }
      } else if (mine && big > 0.25 && sndT <= 0) { sndT = 0.16; ctx.noiseHit(0.24, 1700, 0.14 * big, 'bandpass'); }
      v.wetD = v.wetD == null ? big : v.wetD + (big - v.wetD) * Math.min(1, dt * 6); if (big < 0.35 || sp < 6) continue;
      const reach = half + 1.6 + big * 4.4, hit = (q) => { const ax = q.x - v.pos.x, az = q.z - v.pos.z, f = ax * fx + az * fz, l = Math.abs(ax * rx + az * rz); return f > -4 && f < v.cfg.L * 0.5 + 1 && l > half + 0.3 && l < reach; };
      for (const p of ctx.peds) if (!(p.soakT > 0) && !p.indoor && p.state !== 'down' && p.h.visible && hit(p.pos)) soak(p, v, mine);
      if (!mine && !P.car && !P.swim && heroT <= 0 && hit(P.pos)) { heroT = 14; S.hero = (S.hero || 0) + 1; for (let i = 0; i < 16; i++) drop(P.pos.x + R(-0.3, 0.3), P.y + R(0.8, 1.8), P.pos.z + R(-0.3, 0.3), R(-1.5, 1.5), R(0.5, 2.5), R(-1.5, 1.5), R(0.1, 0.2), 0.7); const B = ctx.bol(); if (B) B.hero('soak'); }
    }
    if (!P.car && !P.heli && !P.swim && footT <= 0 && (ctx.keys.KeyW || ctx.keys.KeyA || ctx.keys.KeyS || ctx.keys.KeyD)) { const d = depth(P.pos.x, P.pos.z); if (d > 0.4 && P.y < 0.3) { footT = P.sprinting ? 0.26 : 0.42; const n = P.sprinting ? 12 : 5; for (let i = 0; i < n; i++) drop(P.pos.x + R(-0.15, 0.15), 0.1, P.pos.z + R(-0.15, 0.15), R(-1.6, 1.6) * d, R(0.8, P.sprinting ? 2.8 : 1.6), R(-1.6, 1.6) * d, R(0.06, 0.13), 0.45); ctx.noiseHit(0.16, 1500, 0.12 * d, 'bandpass'); } }
  }
  return { update, depth, puddle, stats: S };
} };
