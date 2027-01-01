/* DSAT CITY: 4D mode. Things on the screen are also felt: the camera moves with the road and the wind, rain and sea water run down the lens,
   ice grows at the edges in the snow, air roars past at speed, blasts thump, and a phone or a game controller shakes along. */
window.DSAT_4D = { install(ctx) {
  'use strict';
  const { T, camera, canvas } = ctx, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), R = Math.random;
  let on = !!ctx.on;
  const cv = document.createElement('canvas'), q = cv.getContext('2d'); cv.id = 'fx4d'; cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none'; canvas.after(cv);
  const drops = [], streaks = [], st = { speed: 0, roll: 0, thumps: 0, buzz: 0, drops: 0, heat: 0, frost: 0, beat: 0, wind: 0, wet: 0 };
  let W = 0, H = 0, t = 0, lastShake = 0, lastHp = null, lastHead = 0, lastV = 0, lean = 0, pitch = 0, beatT = 0, buzzT = 0, dirty = false, wind = null, flash = 0, frostImg = null, active = false;
  function size() { const k = ctx.low() ? 0.4 : 0.6, w = Math.round(innerWidth * k), h = Math.round(innerHeight * k); if (w !== W || h !== H) { W = cv.width = w; H = cv.height = h; frostImg = null; } }

  /* ---------- what you feel: phone motor and controller ---------- */
  function buzz(power, ms) { // 0..1
    if (!on || power < 0.05) return; st.buzz++; try { if (navigator.vibrate && ctx.touch()) navigator.vibrate(Math.round(clamp(ms * (0.4 + power), 10, 400))); } catch (e) { /* not allowed */ }
    try { for (const p of navigator.getGamepads ? navigator.getGamepads() : []) if (p && p.vibrationActuator) p.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: clamp(power, 0, 1), weakMagnitude: clamp(power * 0.7, 0, 1) }).catch(() => {}); } catch (e) { /* no controller */ }
  }
  /* ---------- what you hear in the chest: deep thump, heart, wind ---------- */
  function thump(p, f = 44, len = 0.5) { const a = ctx.audio(); if (!a) return; const c = a.ctx, n = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f * 1.9, n); o.frequency.exponentialRampToValueAtTime(f * 0.7, n + len * 0.6); g.gain.setValueAtTime(0.0001, n); g.gain.exponentialRampToValueAtTime(clamp(p, 0.01, 1) * 0.8, n + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, n + len); o.connect(g); g.connect(a.master); o.start(n); o.stop(n + len + 0.05); }
  function air(v, turn) {
    const a = ctx.audio(); if (!a) return; if (!wind) { const c = a.ctx, b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); let y = 0; for (let i = 0; i < d.length; i++) { y = y * 0.86 + (R() * 2 - 1) * 0.14; d[i] = y * 2.4; } const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : null; s.buffer = b; s.loop = true; f.type = 'bandpass'; f.Q.value = 0.5; g.gain.value = 0; s.connect(f); f.connect(g); if (p) { g.connect(p); p.connect(a.master); } else g.connect(a.master); s.start(); wind = { f, g, p }; }
    const n = a.ctx.currentTime, gust = 0.8 + Math.sin(t * 0.9) * 0.12 + Math.sin(t * 2.3) * 0.08; wind.g.gain.setTargetAtTime(v * 0.3 * gust, n, 0.15); wind.f.frequency.setTargetAtTime(260 + v * 1100, n, 0.2); if (wind.p) wind.p.pan.setTargetAtTime(clamp(turn * 0.7 + Math.sin(t * 0.5) * 0.15, -1, 1), n, 0.2);
  }

  /* ---------- what runs down the lens ---------- */
  const splash = (n, big) => { for (let i = 0; i < n && drops.length < (ctx.low() ? 40 : 90); i++) drops.push({ x: R() * W, y: R() * H, r: (big ? 5 : 2.5) + R() * (big ? 9 : 6), v: 0, life: 2.5 + R() * 3, wait: R() * 1.4 }); };
  function frostPic() { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.lineCap = 'round'; const grow = (x, y, a, l, d) => { if (d < 0 || l < 2) return; const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l; g.lineWidth = 0.5 + d * 0.4; g.strokeStyle = 'rgba(232,246,255,' + (0.14 + d * 0.07) + ')'; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); grow(x2, y2, a + (R() - 0.5) * 0.4, l * 0.82, d - 1); if (R() < 0.8) grow(x2, y2, a + 0.9, l * 0.55, d - 1); if (R() < 0.8) grow(x2, y2, a - 0.9, l * 0.55, d - 1); };
    for (let i = 0; i < 64; i++) { const s = i % 4, x = s === 0 ? 0 : s === 1 ? W : R() * W, y = s === 2 ? 0 : s === 3 ? H : R() * H, a = Math.atan2(H / 2 - y, W / 2 - x) + (R() - 0.5); grow(x, y, a, H * 0.035 + R() * H * 0.03, 5); } const v = g.createRadialGradient(W / 2, H / 2, H * 0.5, W / 2, H / 2, Math.hypot(W, H) * 0.54); v.addColorStop(0, 'rgba(225,242,255,0)'); v.addColorStop(1, 'rgba(225,242,255,0.5)'); g.fillStyle = v; g.fillRect(0, 0, W, H); return c; }
  function draw(dt, hp) {
    size(); if (dirty) { q.clearRect(0, 0, W, H); dirty = false; }
    if (st.frost > 0.02) { if (!frostImg) frostImg = frostPic(); q.globalAlpha = st.frost * 0.75; q.drawImage(frostImg, 0, 0); q.globalAlpha = 1; dirty = true; }
    const sp = clamp((st.speed - 26) / 40, 0, 1); if (sp > 0) { while (streaks.length < sp * 46) streaks.push({ a: R() * 6.283, d: 0.55 + R() * 0.5, l: 0.05 + R() * 0.12 }); q.strokeStyle = 'rgba(255,255,255,' + (0.1 + sp * 0.2) + ')'; q.lineWidth = 1.2; q.beginPath(); const L = Math.hypot(W, H) / 2; for (let i = streaks.length - 1; i >= 0; i--) { const s = streaks[i]; s.d += dt * (1.2 + sp * 2); if (s.d > 1.1) { if (streaks.length > sp * 46) { streaks.splice(i, 1); continue; } s.d = 0.55 + R() * 0.2; s.a = R() * 6.283; } const c = Math.cos(s.a) * L, n = Math.sin(s.a) * L; q.moveTo(W / 2 + c * s.d, H / 2 + n * s.d); q.lineTo(W / 2 + c * (s.d + s.l), H / 2 + n * (s.d + s.l)); } q.stroke(); dirty = true; } else streaks.length = 0;
    for (let i = drops.length - 1; i >= 0; i--) { const d = drops[i]; d.life -= dt; d.wait -= dt; if (d.wait < 0) d.v = Math.min(H * 0.5, d.v + H * 0.16 * dt * (d.r / 6)); d.y += d.v * dt; d.x += (d.x - W / 2) * st.speed * 0.006 * dt; if (d.life <= 0 || d.y > H + 20) { drops.splice(i, 1); continue; } const a = clamp(d.life, 0, 1), h = d.r * (1 + Math.min(0.8, d.v / H * 3)); if (d.v > 8) { const g = q.createLinearGradient(0, d.y - h * 5, 0, d.y); g.addColorStop(0, 'rgba(215,235,250,0)'); g.addColorStop(1, 'rgba(215,235,250,' + 0.2 * a + ')'); q.fillStyle = g; q.fillRect(d.x - d.r * 0.35, d.y - h * 5, d.r * 0.7, h * 5); }
      q.fillStyle = 'rgba(30,48,66,' + 0.22 * a + ')'; q.beginPath(); q.ellipse(d.x, d.y, d.r, h, 0, 0, 7); q.fill(); q.strokeStyle = 'rgba(235,247,255,' + 0.5 * a + ')'; q.lineWidth = 1; q.beginPath(); q.ellipse(d.x, d.y, d.r * 0.9, h * 0.9, 0, 0.3, 2.6); q.stroke(); q.fillStyle = 'rgba(255,255,255,' + 0.8 * a + ')'; q.beginPath(); q.arc(d.x - d.r * 0.35, d.y - h * 0.4, d.r * 0.2, 0, 7); q.fill(); dirty = true; }
    st.drops = drops.length; const edge = (rgb, al) => { const g = q.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, Math.hypot(W, H) * 0.55); g.addColorStop(0, 'rgba(' + rgb + ',0)'); g.addColorStop(1, 'rgba(' + rgb + ',' + al + ')'); q.fillStyle = g; q.fillRect(0, 0, W, H); dirty = true; };
    if (st.heat > 0.02) edge('255,120,30', st.heat * 0.55); if (st.beat > 0.02) edge('170,0,10', st.beat * 0.5);
  }

  function update(dt) { // once a frame, after the game has moved
    const P = ctx.P(), v = P.car || P.ride || null, live = ctx.live(); active = on && live; t += dt;
    if (!active) { if (wind) air(0, 0); if (dirty) { q.clearRect(0, 0, W, H); dirty = false; } drops.length = streaks.length = 0; lastShake = ctx.shake(); lastHp = P.health; lean = pitch = st.heat = st.beat = 0; return; }
    const room = ctx.room(), vel = P.heli ? ctx.heli() : v ? v.vel : null, sp = vel ? Math.hypot(vel.x, vel.y || 0, vel.z) : 0, fall = !v && !P.heli && P.vy < -6 ? -P.vy : 0; st.speed += ((room ? 0 : Math.max(sp, fall * 1.6)) - st.speed) * Math.min(1, dt * 4);
    // lean into a bend, dip under braking
    let turn = 0; if (v && dt > 0) { const d = Math.atan2(Math.sin(v.heading - lastHead), Math.cos(v.heading - lastHead)) / dt; turn = clamp(d * sp / 28, -1, 1); lastHead = v.heading; const acc = clamp((sp - lastV) / dt / 18, -1, 1); pitch += (acc * 0.012 - pitch) * Math.min(1, dt * 5); } else pitch *= 1 - Math.min(1, dt * 5); lastV = sp; lean += (turn * (v && v.cfg && v.cfg.boat ? 0.05 : 0.032) - lean) * Math.min(1, dt * 4); st.roll = lean;
    // blasts and hits
    const s = ctx.shake(), j = s - lastShake; lastShake = s; if (j > 0.05) { buzz(j, 120 + j * 260); if (j > 0.2) { thump(j); st.thumps++; } if (j > 0.45 && ctx.fire()) st.heat = Math.max(st.heat, j); } st.heat *= Math.exp(-dt * 1.6);
    if (lastHp != null && P.health < lastHp - 2) { buzz(clamp((lastHp - P.health) / 30, 0.15, 1), 160); } lastHp = P.health;
    buzzT -= dt; if (buzzT <= 0 && v && sp > 30) { buzzT = 0.5; if (!ctx.touch()) buzz(clamp(sp / 260, 0.05, 0.25), 420); }
    // the heart when you are badly hurt
    st.beat *= Math.exp(-dt * 4); if (P.health > 0 && P.health < 30) { beatT -= dt; if (beatT <= 0) { beatT = 0.55 + P.health / 60; st.beat = 1 - P.health / 60; thump(0.35, 52, 0.16); setTimeout(() => active && thump(0.25, 46, 0.18), 170); buzz(0.3, 70); } }
    // water and ice
    const rain = room ? 0 : ctx.rain(); st.wet = rain; if (rain > 0.1 && R() < dt * rain * (7 + st.speed * 0.25)) splash(1); if (v && v.cfg && v.cfg.boat && sp > 9 && R() < dt * sp * 0.22) splash(1 + (R() * 2 | 0), true); if (P.swim && !st.swam) splash(18, true); st.swam = !!P.swim;
    st.frost += ((!room && ctx.cold() ? (v ? 0.55 : 0.8) : 0) - st.frost) * Math.min(1, dt * 0.5); st.wind = room ? 0 : clamp(st.speed / 70, 0, 1) + (P.heli || P.y > 25 ? 0.15 : 0.02) + rain * 0.06; air(clamp(st.wind, 0, 1), lean * 20); draw(dt);
  }
  /* the movement is put on the camera only while the picture is drawn, so aiming stays exact */
  const p0 = new T.Vector3(), q0 = new T.Quaternion(); let moved = false;
  function before() { moved = false; if (!active || ctx.aim()) return; const P = ctx.P(), v = P.car || P.ride, k = clamp(st.speed / 60, 0, 1), rough = v && !(v.cfg && v.cfg.boat) ? k * k : 0, boat = v && v.cfg && v.cfg.boat ? 1 : 0; p0.copy(camera.position); q0.copy(camera.quaternion); moved = true; camera.position.y += (Math.sin(t * 31) * 0.5 + Math.sin(t * 47.3) * 0.5) * 0.014 * rough + Math.sin(t * 1.7) * 0.1 * boat; camera.rotateZ(lean + Math.sin(t * 1.1) * 0.012 * boat + (P.heli ? Math.sin(t * 1.4) * 0.006 : 0) + Math.sin(t * 23) * 0.0012 * rough); camera.rotateX(pitch + Math.sin(t * 1.9) * 0.006 * boat); }
  function after() { if (moved) { camera.position.copy(p0); camera.quaternion.copy(q0); moved = false; } }
  function set(v) { if (on === !!v) return; on = !!v; if (on) buzz(0.5, 200); }
  return { update, before, after, set, splash, buzz, thump, state: st, canvas: cv, get on() { return on; }, get active() { return active; } };
} };
