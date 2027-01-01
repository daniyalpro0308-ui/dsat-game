/* DSAT CITY: drifting. Handbrake + steering makes the car slide: it keeps moving where it was going while the nose points
   into the corner. Hold the direction to keep sliding, steer the other way to swing over, let go to straighten.
   Also: tyre marks, smoke, screech, drift points (money and nitro) and the drift counter on screen. */
window.DSAT_DRIFT = { install(ctx) {
  'use strict';
  const { T, scene, angDiff } = ctx, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), can = (v) => !v.cfg.two && !v.cfg.boat && !v.towing && v.cfg.max >= 30;
  let best = 0; try { best = +localStorage.getItem('dsatcity_drift') || 0; } catch (e) { /* storage blocked */ }
  function end(v) { v.dr = false; v.drT = 0; }
  let hintT = 0; const hint = (t) => { const n = performance.now(); if (ctx.toast && n - hintT > 6000) { hintT = n; ctx.toast(t, 2.5); } };
  function step(v, inp, dt, k) { // k: acc and max with boost and upgrades. Returns true while the car slides
    v.inp = inp; const sp = Math.hypot(v.vel.x, v.vel.z); if (!v.dr) { const fs = v.vel.x * Math.sin(v.heading) + v.vel.z * Math.cos(v.heading); const turn = Math.abs(inp.steer) > 0.25;
      v.hbT = inp.handbrake ? 0.7 : Math.max(0, (v.hbT || 0) - dt); v.brT = inp.throttle < 0 && turn && fs > 6 ? (v.brT || 0) + dt : 0; // Space counts for a moment after you let go; the foot brake works too
      const foot = v.brT > 0.12 && fs > 9; if (!turn || !(v.hbT > 0 || foot)) return false;
      if (!can(v)) { if (inp.handbrake && fs > 5 && !v.cfg.boat) hint('Is gaari mein drift nahi hoti. Koi car lo'); return false; }
      if (fs < 6.5) { if (inp.handbrake && fs > 1) hint('Drift ke liye thori speed pakro (25 km/h se upar)'); return false; }
      v.dr = true; v.drT = 0; v.brT = 0; v.kick = 0.45; }
    if (dt <= 0) return true; let dir = Math.atan2(v.vel.x, v.vel.z), b = angDiff(dir, v.heading); if (sp < 5 || Math.abs(b) > 1.45 || inp.throttle < 0 && sp < 6) { end(v); return false; }
    v.kick = Math.max(0, (v.kick || 0) - dt); const slide = inp.handbrake || inp.throttle < 0 || v.kick > 0;
    const want = clamp(inp.steer * (slide ? 1 : 0.76), -1, 1) * (inp.throttle || slide ? 1 : 0.85); b += clamp(want - b, -1, 1) * Math.min(1, dt * (Math.sign(want) !== Math.sign(b) ? 3.4 : slide ? 4.2 : 2.7));
    dir += b * Math.min(1.75, 27 / sp) * dt; let s = sp; const top = k.max * 0.5; if (inp.throttle > 0) s += k.acc * 0.55 * dt * clamp((1 - s / top) * 1.6, -1, 1); else if (inp.throttle < 0) s -= 6 * dt; else s *= Math.exp(-0.45 * dt); if (inp.handbrake) s *= Math.exp(-0.42 * dt); s = Math.max(0, s);
    v.vel.set(Math.sin(dir) * s, 0, Math.cos(dir) * s); v.heading = dir + b; v.pos.x += v.vel.x * dt; v.pos.z += v.vel.z * dt; v.steer += (clamp(inp.steer * 0.18 - b * 0.7, -0.6, 0.6) - v.steer) * Math.min(1, dt * 9); v.drift = Math.abs(Math.sin(b)) * s; v.slip = b;
    v.drT = Math.abs(b) < 0.13 ? v.drT + dt : 0; if (v.drT > 0.32) end(v); return true;
  }

  /* ---------- tyre marks: black rubber, one mesh, the oldest marks are used again ---------- */
  const N = 3600, TR = 4, pos = new Float32Array(N * 12), col = new Float32Array(N * 16), uv = new Float32Array(N * 8), idx = new Uint16Array(N * 6), geo = new T.BufferGeometry(); for (let i = 0; i < N; i++) { idx.set([0, 1, 2, 2, 1, 3].map((q) => q + i * 4), i * 6); uv.set([0, 0, 1, 0, 0, 1, 1, 1], i * 8); }
  const attr = new T.BufferAttribute(pos, 3), cattr = new T.BufferAttribute(col, 4); attr.setUsage(T.DynamicDrawUsage); cattr.setUsage(T.DynamicDrawUsage); geo.setAttribute('position', attr); geo.setAttribute('color', cattr); geo.setAttribute('uv', new T.BufferAttribute(uv, 2)); geo.setIndex(new T.BufferAttribute(idx, 1)); geo.setDrawRange(0, 0);
  const tc = document.createElement('canvas'); tc.width = 64; tc.height = 4; { const q = tc.getContext('2d'); for (let x = 0; x < 64; x++) { const e = Math.min(1, Math.min(x, 63 - x) / 7), groove = x % 16 < 3 ? 0.62 : 1; q.fillStyle = 'rgba(255,255,255,' + (e * groove).toFixed(3) + ')'; q.fillRect(x, 0, 1, 4); } }
  const marks = new T.Mesh(geo, new T.MeshBasicMaterial({ map: new T.CanvasTexture(tc), vertexColors: true, transparent: true, opacity: 0.92, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -40 })); marks.frustumCulled = false; marks.renderOrder = 1; marks.name = 'tyre-marks'; marks.raycast = () => {}; scene.add(marks);
  let mi = 0, used = 0; const lastW = new Array(TR).fill(null), lift = () => lastW.fill(null);
  function mark(w, x, y, z, nx, nz, str, half) {
    const l = lastW[w]; if (l && Math.hypot(x - l.x, z - l.z) < 0.3) return; const p = [x - nx * half, y, z - nz * half, x + nx * half, y, z + nz * half];
    if (l && Math.hypot(x - l.x, z - l.z) < 9) { pos.set(l.p, mi * 12); pos.set(p, mi * 12 + 6); for (let i = 0; i < 4; i++) { const o = mi * 16 + i * 4; col[o] = col[o + 1] = col[o + 2] = 0.004; col[o + 3] = i < 2 ? l.str : str; } mi = (mi + 1) % N; used++; geo.setDrawRange(0, Math.min(N, used) * 6); attr.needsUpdate = cattr.needsUpdate = true; }
    lastW[w] = { x, z, p, str: l ? str : str * 0.3 }; // every mark starts soft
  }
  // rubber is left by a slide, by hard braking, by the handbrake and by a hard start
  function rubber(v, sp) {
    const inp = v.inp; if (!inp || v.air || !v.alive || v.cfg.boat) return 0; if (v.dr) return clamp(0.55 + v.drift / 14, 0.6, 1); const fs = v.vel.x * Math.sin(v.heading) + v.vel.z * Math.cos(v.heading);
    if (inp.handbrake && sp > 3) return 0.9; if (inp.throttle < 0 && fs > 5) return 0.75; if (inp.throttle > 0 && fs > 0.4 && fs < 6 && v.cfg.max >= 30) return 0.7; return 0;
  }
  function lay(v, str, sp) {
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading), m = sp || 1, nx = v.vel.z / m, nz = -v.vel.x / m, two = v.cfg.two, L = v.cfg.L, W = v.cfg.W, start = v.inp.throttle > 0 && !v.dr && !v.inp.handbrake;
    for (let w = 0; w < TR; w++) { const front = w > 1, s = w % 2 ? 1 : -1; if (two && s > 0 || front && start) continue; const u = L * (front ? 0.3 : -0.3), q = two ? 0 : s * W * 0.42, x = v.pos.x + fx * u + fz * q, z = v.pos.z + fz * u - fx * q, g = ctx.groundY ? ctx.groundY(x, z) : v.pos.y, y = Math.abs(g - v.pos.y) < 0.7 ? Math.max(g, v.pos.y) : v.pos.y; mark(w, x, y + 0.085, z, nx, nz, front ? str * (v.dr ? 0.45 : 0.9) : str, two ? 0.08 : 0.15); }
  }

  /* ---------- counter on screen ---------- */
  const el = document.createElement('div'); el.id = 'driftHud'; el.style.cssText = 'position:fixed;left:50%;top:19%;transform:translateX(-50%);text-align:center;color:#fff;font-family:Oswald,Impact,sans-serif;pointer-events:none;z-index:13;opacity:0;transition:opacity .2s;text-shadow:0 2px 10px rgba(0,0,0,.7)'; const num = document.createElement('div'), sub = document.createElement('div'); num.style.cssText = 'font-size:44px;font-weight:700;line-height:1;font-variant-numeric:tabular-nums'; sub.style.cssText = 'font-size:16px;letter-spacing:.12em;color:#ffc23a;margin-top:4px'; el.append(num, sub); document.body.appendChild(el);
  const S = { pts: 0, time: 0, idle: 0, show: 0, last: 0 }; let snd = null, car = null;
  function sound(vol) { const A = ctx.A; if (!A.ctx) return; if (!snd) { const c = A.ctx, buf = c.createBuffer(1, c.sampleRate, c.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const src = c.createBufferSource(); src.buffer = buf; src.loop = true; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 7; const g = c.createGain(); g.gain.value = 0; src.connect(f); f.connect(g); g.connect(A.master); src.start(); snd = { f, g }; } const t = A.ctx.currentTime; snd.g.gain.setTargetAtTime(vol * 0.55, t, 0.06); snd.f.frequency.setTargetAtTime(760 + vol * 520 + Math.random() * 90, t, 0.05); }
  function finish(lost) { const p = Math.round(S.pts); S.pts = S.time = S.idle = 0; S.last = lost ? 0 : p; if (p < 150) { S.show = 0; return; } S.show = 1.8; if (lost) { num.textContent = 'DRIFT TOOT GAYA'; num.style.color = '#ff5a4d'; sub.textContent = p.toLocaleString('en-US') + ' points gaye'; return; }
    const cash = Math.min(500, Math.round(p / 40)); ctx.addMoney(cash); if (car) car.nos = Math.min(ctx.nosCap(car), (car.nos == null ? 0 : car.nos) + p / 90); num.textContent = p.toLocaleString('en-US'); num.style.color = '#5fdc7a'; const rec = p > best; if (rec) { best = p; try { localStorage.setItem('dsatcity_drift', best); } catch (e) { /* storage blocked */ } } sub.textContent = (rec ? 'NAYA RECORD · ' : p > 4000 ? 'USTAAD · ' : p > 1500 ? 'ZABARDAST · ' : 'ACHA DRIFT · ') + '+$' + cash; }
  function update(dt) {
    const v = ctx.P().car; if (v !== car) { if (car) end(car); if (S.pts) finish(false); car = v; lift(); }
    const on = !!v && v.alive && !v.air && v.dr && Math.abs(v.slip) > 0.2, sp = v ? Math.hypot(v.vel.x, v.vel.z) : 0; sound(on ? clamp(v.drift / 12, 0.15, 1) : 0);
    if (v && v.driftHit) { v.driftHit = 0; if (v.dr) end(v); if (S.pts) finish(true); }
    const str = v ? rubber(v, sp) : 0; if (str) lay(v, str, sp); else lift();
    if (on) {
      const fx = Math.sin(v.heading), fz = Math.cos(v.heading); [-1, 1].forEach((s, w) => { const x = v.pos.x - fx * v.cfg.L * 0.3 - fz * s * v.cfg.W * 0.42, z = v.pos.z - fz * v.cfg.L * 0.3 + fx * s * v.cfg.W * 0.42, y = v.pos.y; if (Math.random() < dt * 34) ctx.emit('drift', x, y + 0.25, z, -v.vel.x * 0.05 + (Math.random() - 0.5), 0.5 + Math.random() * 0.8, -v.vel.z * 0.05 + (Math.random() - 0.5), 1.6, 1.5); });
      S.idle = 0; S.time += dt; S.pts += Math.abs(v.slip) * sp * dt * 26 * Math.min(4, 1 + S.time * 0.35); num.style.color = '#fff'; num.textContent = Math.round(S.pts).toLocaleString('en-US'); sub.textContent = 'DRIFT ' + Math.round(Math.abs(v.slip) * 57.3) + '°  x' + Math.min(4, 1 + S.time * 0.35).toFixed(1);
    } else { if (S.pts && (S.idle += dt) > 1) finish(false); }
    if (S.show > 0) S.show -= dt; el.style.opacity = S.pts > 60 || S.show > 0 ? 1 : 0;
  }
  return { mesh: marks, step, update, state: S, end, get best() { return best; }, get marks() { return used; } };
} };
