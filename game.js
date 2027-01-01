/* DSAT CITY — an original open-world crime/driving game.
   Characters: Daniyal, Jarvis, Yarwish (+ Amenda, Yarwish's wife).
   Engine: three.js r149 (lib/three.min.js). No build step — just open index.html. */
(function () {
'use strict';
const $ = (id) => document.getElementById(id);
if (!window.THREE) { $('loadError').hidden = false; return; }
const T = THREE;
const ADD = window.THREE_ADDONS || null;
let HUMAN = null;
const MODEL_YAW = Math.PI;
// Bakes the soldier's Idle / Walk / Run clips onto another Mixamo-style skeleton.
// Both skeletons are put in T-pose; every frame each bone gets the same WORLD rotation change (from T-pose) as the source bone.
function retargetClips(T, srcScene, srcClips, dstScene, mapName, dstTPose, yawFix, calm) {
  // the two models may face different ways: turn the source's world rotations into the target's frame
  const Y = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), yawFix || 0), Yi = Y.clone().invert();
  const tpose = srcClips.find((c) => c.name === 'TPose');
  const srcBones = {}, dstBones = {};
  srcScene.traverse((o) => { if (o.isBone) srcBones[o.name] = o; });
  dstScene.traverse((o) => { if (o.isBone) dstBones[o.name] = o; });
  const pairs = [];
  for (const n in srcBones) { const d = dstBones[mapName(n)]; if (d) pairs.push([srcBones[n], d]); }
  // (the pose is copied out by hand: stopping a mixer action restores the original pose)
  const poseWith = (scene, clip) => { if (clip) { const mx = new T.AnimationMixer(scene); mx.clipAction(clip).play(); mx.update(0); const q = new Map(); scene.traverse((o) => q.set(o, o.quaternion.clone())); mx.stopAllAction(); mx.uncacheRoot(scene); scene.traverse((o) => o.quaternion.copy(q.get(o))); } scene.updateMatrixWorld(true); };
  const wq = (o) => o.getWorldQuaternion(new T.Quaternion());
  // remember the original local rotations so we can restore both rigs afterwards
  const saveS = new Map(), saveD = new Map();
  srcScene.traverse((o) => saveS.set(o, o.quaternion.clone())); dstScene.traverse((o) => saveD.set(o, o.quaternion.clone()));
  poseWith(srcScene, tpose); poseWith(dstScene, dstTPose);
  if (!dstTPose) {
    // no T-pose clip: bend the target's arms / legs so every limb points the same way as the source's T-pose
    const sOf = new Map(pairs.map(([s, d]) => [d, s]));
    const wp = (o) => o.getWorldPosition(new T.Vector3());
    const limbs = []; dstScene.traverse((o) => { if (o.isBone && sOf.has(o) && /(Shoulder|Arm|UpLeg|Leg|Foot)$/.test(o.name)) limbs.push(o); });
    for (const d of limbs) {
      const s = sOf.get(d); const dc = d.children.find((c) => sOf.has(c)); if (!dc) continue; const sc = sOf.get(dc);
      const dirS = wp(sc).sub(wp(s)).normalize().applyQuaternion(Y), dirD = wp(dc).sub(wp(d)).normalize();
      const q = new T.Quaternion().setFromUnitVectors(dirD, dirS);
      const pw = d.parent.getWorldQuaternion(new T.Quaternion()), w = q.multiply(wq(d));
      d.quaternion.copy(pw.invert().multiply(w)); d.updateMatrixWorld(true);
    }
  }
  const restS = new Map(), restD = new Map(), restDLocal = new Map();
  for (const [s, d] of pairs) { restS.set(s, wq(s)); restD.set(d, wq(d)); }
  dstScene.traverse((o) => restDLocal.set(o, o.quaternion.clone()));
  // calm: the soldier waits in a fighting stance; ordinary people stand upright with their arms and legs hanging down
  const boneDir = new Map(), bend = new Map(), ID = new T.Quaternion();
  if (calm) for (const [, d] of pairs) { const m = /(Left|Right)(Arm|ForeArm|UpLeg|Leg)$/.exec(d.name), c = m && d.children.find((k) => k.isBone && /(ForeArm|Hand|Leg|Foot)$/.test(k.name)); if (!c) continue; const v = c.getWorldPosition(new T.Vector3()).sub(d.getWorldPosition(new T.Vector3())).normalize(), arm = /Arm/.test(m[2]), side = Math.sign(d.getWorldPosition(new T.Vector3()).x) || 1; boneDir.set(d, { v, arm, to: new T.Vector3(side * (m[2] === 'Arm' ? 0.2 : arm ? 0.06 : 0.05), -1, m[2] === 'ForeArm' ? 0.22 : 0).normalize() }); }
  const relax = (b, w, delta) => {
    const i = boneDir.get(b); if (i) { const q = new T.Quaternion().setFromUnitVectors(i.v.clone().applyQuaternion(delta).normalize(), i.to); q.copy(ID.clone().slerp(q, i.arm ? 0.85 : 0.9)); bend.set(b, q); return q.clone().multiply(w); }
    if (/Hand$/.test(b.name)) { const q = bend.get(b.parent); return q ? q.clone().multiply(w) : w; }
    return /(Hips|Spine\d?|Neck|Head|Shoulder|Foot|ToeBase)$/.test(b.name) ? w.clone().slerp(restD.get(b), 0.8) : w;
  };
  // order the destination bones parent-first
  const order = []; dstScene.traverse((o) => { if (o.isBone) order.push(o); });
  const srcOf = new Map(pairs.map(([s, d]) => [d, s]));
  const out = [];
  for (const clip of srcClips) {
    if (!/^(Idle|Walk|Run)$/.test(clip.name)) continue;
    const fps = 30, n = Math.max(2, Math.round(clip.duration * fps) + 1), times = new Float32Array(n);
    const vals = new Map(order.map((b) => [b, new Float32Array(n * 4)]));
    const mx = new T.AnimationMixer(srcScene); const act = mx.clipAction(clip); act.play();
    const worldD = new Map();
    for (let f = 0; f < n; f++) {
      const t = Math.min(clip.duration, f / fps); times[f] = t; act.time = t; mx.update(0); srcScene.updateMatrixWorld(true);
      worldD.clear();
      for (const b of order) {
        const s = srcOf.get(b); let w;
        const pw = b.parent && worldD.has(b.parent) ? worldD.get(b.parent) : b.parent ? b.parent.getWorldQuaternion(new T.Quaternion()) : new T.Quaternion();
        if (s) { const delta = Y.clone().multiply(wq(s).multiply(restS.get(s).clone().invert())).multiply(Yi); w = delta.clone().multiply(restD.get(b)); if (calm && clip.name === 'Idle') w = relax(b, w, delta); }
        else w = pw.clone().multiply(restDLocal.get(b));
        worldD.set(b, w);
        const local = pw.clone().invert().multiply(w); local.toArray(vals.get(b), f * 4);
      }
    }
    mx.stopAllAction(); mx.uncacheRoot(srcScene);
    const tracks = order.filter((b) => srcOf.has(b)).map((b) => new T.QuaternionKeyframeTrack(b.name + '.quaternion', times, vals.get(b)));
    out.push(new T.AnimationClip(clip.name, clip.duration, tracks));
  }
  srcScene.traverse((o) => saveS.has(o) && o.quaternion.copy(saveS.get(o))); dstScene.traverse((o) => saveD.has(o) && o.quaternion.copy(saveD.get(o)));
  srcScene.updateMatrixWorld(true); dstScene.updateMatrixWorld(true);
  return out;
}

let PEOPLE = null, CONCEPT_GLTF = null; // realistic men / women: { male: {scene, clips, scale, gray}, fem: {...} }
function glbParse(b64) {
  return new Promise((res, rej) => { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); new ADD.GLTFLoader().parse(u.buffer, '', res, rej); });
}
function boneHeight(scene) { scene.updateMatrixWorld(true); const bb = new T.Box3(), v = new T.Vector3(); scene.traverse((o) => { if (o.isBone) bb.expandByPoint(o.getWorldPosition(v)); }); return bb.max.y - bb.min.y; }
// grey copy of a texture: keeps folds, buttons and stitching, takes any colour through material.color
function grayTex(tex, gain) {
  const im = tex.image, c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height), a = d.data; let sum = 0;
  for (let i = 0; i < a.length; i += 4) { const l = 0.3 * a[i] + 0.59 * a[i + 1] + 0.11 * a[i + 2]; a[i] = a[i + 1] = a[i + 2] = l; sum += l; }
  const k = (gain || 215) / Math.max(1, sum / (a.length / 4)); for (let i = 0; i < a.length; i += 4) { const l = Math.min(255, a[i] * k); a[i] = a[i + 1] = a[i + 2] = l; }
  g.putImageData(d, 0, 0); const t = new T.CanvasTexture(c); t.flipY = tex.flipY; t.encoding = tex.encoding; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; return t;
}
// the woman's texture: repaint her (yellow) trousers in another colour, everything else stays
function femVariant(tex, hex) {
  const im = tex.image, c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height), a = d.data; const col = new T.Color(hex), hsl = {}; col.getHSL(hsl);
  for (let i = 0; i < a.length; i += 4) {
    const r = a[i] / 255, gg = a[i + 1] / 255, b = a[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
    if (mx - mn < 0.25 || b > gg * 0.75 || r < 0.35 || gg < r * 0.7) continue;         // only strong yellow
    const l = (mx + mn) / 2 / 0.6; const c2 = new T.Color().setHSL(hsl.h, hsl.s, clampN(hsl.l * l, 0.04, 0.97));
    a[i] = c2.r * 255; a[i + 1] = c2.g * 255; a[i + 2] = c2.b * 255;
  }
  g.putImageData(d, 0, 0); const t = new T.CanvasTexture(c); t.flipY = tex.flipY; t.encoding = tex.encoding; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; return t;
}
function clampN(v, a, b) { return v < a ? a : v > b ? b : v; }
/* Realistic people (Microsoft Rocketbox, MIT licence): one small file each. A few load before the game starts, the rest while you play. */
const RBX = { ready: {}, w: [], m: [], cop: [], turn: { w: 0, m: 0, cop: 0 } };
const RB_FIRST = ['f05', 'f04', 'f06', 'm05', 'm03', 'cop0'], RB_LATER = ['f10', 'm01', 'f02', 'm04', 'f00', 'm06', 'inm0', 'inf0', 'cop1', 'cop2', 'f07', 'm00', 'f03', 'm02', 'f08', 'm08', 'f01', 'm07', 'f09', 'm09'];
const rbScript = (k) => new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'lib/rb/' + k + '.js'; s.onload = res; s.onerror = () => rej(new Error('missing ' + k)); document.head.appendChild(s); });
async function loadRB(k) {
  if (RBX.ready[k]) return;
  await rbScript(k); const g = await glbParse(window.RB[k]); window.RB[k] = null;
  g.scene.traverse((o) => { if (!o.isMesh) return; const hair = /opacity/.test(o.material.name); Object.assign(o.material, { roughness: hair ? 0.6 : 0.78, metalness: 0, envMapIntensity: 1.2, transparent: false, depthWrite: true, alphaTest: hair ? 0.35 : 0, side: hair ? T.DoubleSide : T.FrontSide }); o.material.color.setScalar(1.3); o.frustumCulled = false; });
  RBX.ready[k] = { scene: g.scene, clips: retargetClips(T, HUMAN.scene, HUMAN.clips, g.scene, (n) => n.replace('mixamorig', ''), null, Math.PI, true), scale: (boneHeight(HUMAN.scene) / boneHeight(g.scene)) * (k[0] === 'f' || k === 'inf0' || k === 'cop2' ? 0.95 : 1) };
  if (k[0] === 'f') RBX.w.push(k); else if (k[0] === 'm') RBX.m.push(k); else if (/^cop/.test(k)) RBX.cop.push(k);
}
async function loadRBRest() { for (const k of RB_LATER) { try { await loadRB(k); } catch (e) { console.warn('person skipped', k, e.message); } await new Promise((r) => setTimeout(r, 350)); } }
function rbPick(o) { // everybody gets a turn, so the street is not full of twins
  if (o.hero || o.soldier || (o.cap && !o.cop)) return null; if (o.rb && RBX.ready[o.rb]) return RBX.ready[o.rb];
  const g = o.cop ? 'cop' : o.hairStyle === 'long' || o.dress ? 'w' : 'm', l = RBX[g]; return l.length ? RBX.ready[l[RBX.turn[g]++ % l.length]] : null;
}
async function loadPeople() {
  let simple = false; try { simple = JSON.parse(localStorage.getItem('dsatcity_settings') || '{}').people === 'simple'; } catch (e) { /* ignore */ }
  if (HUMAN && !simple) { await Promise.all(RB_FIRST.map((k) => loadRB(k).catch((e) => console.warn('person skipped', k, e.message)))); setTimeout(loadRBRest, 9000); }
  try { if (window.CAR_GLB_B64 && JSON.parse(localStorage.getItem('dsatcity_settings') || '{}').cars !== 'simple') CONCEPT_GLTF = await glbParse(window.CAR_GLB_B64); } catch (e) { console.warn('car model failed', e); }
  if (!HUMAN || !window.MALE_GLB_B64 || !window.FEMALE_GLB_B64) return;
  try { if (JSON.parse(localStorage.getItem('dsatcity_settings') || '{}').people === 'simple') return; } catch (e) { /* ignore */ }
  const [m, f] = await Promise.all([glbParse(window.MALE_GLB_B64), glbParse(window.FEMALE_GLB_B64)]);
  const solH = boneHeight(HUMAN.scene);
  const male = { scene: m.scene, clips: retargetClips(T, HUMAN.scene, HUMAN.clips, m.scene, (n) => n.replace('mixamorig', ''), null, Math.PI), scale: solH / boneHeight(m.scene), gray: {} };
  const fem = { scene: f.scene, clips: retargetClips(T, HUMAN.scene, HUMAN.clips, f.scene, (n) => n, f.animations.find((c) => c.name === 'TPose'), Math.PI), scale: (solH / boneHeight(f.scene)) * 0.97, variants: {} };
  m.scene.traverse((o) => { if (o.isMesh && o.material.map && /Outfit|Headwear/.test(o.material.name)) male.gray[o.material.name] = grayTex(o.material.map, /Footwear/.test(o.material.name) ? 160 : 215); });
  f.scene.traverse((o) => { if (o.isMesh) fem.base = o.material; });
  for (const [k, hex] of [['blue', 0x2e6fd8], ['white', 0xf2f2f2], ['pink', 0xff6fae], ['black', 0x1c1c1c]]) fem.variants[k] = femVariant(fem.base.map, hex);
  PEOPLE = { male, fem };
}

(function loadModel(done) {
  if (!ADD || !window.HUMAN_GLB_B64) return done();
  try {
    const bin = atob(window.HUMAN_GLB_B64); const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    const fin = () => loadPeople().catch((e) => console.warn('people load failed', e)).then(done);
    new ADD.GLTFLoader().parse(u.buffer, '', (g) => { HUMAN = { scene: g.scene, clips: g.animations }; fin(); }, (e) => { console.warn('model load failed', e); done(); });
  } catch (e) { console.warn('model load failed', e); done(); }
})(boot);
function boot() {

/* ================= helpers ================= */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
let seed = 20261114;
const srand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const sr = (a, b) => a + srand() * (b - a);
const dist2 = (ax, az, bx, bz) => (ax - bx) * (ax - bx) + (az - bz) * (az - bz);
const fmtMoney = (n) => '$' + Math.round(n).toLocaleString('en-US');

/* ================= world constants ================= */
const N = 8, BLOCK = 60, ROAD = 14, CELL = BLOCK + ROAD, HALF = (N * CELL) / 2;
const node = (i) => i * CELL - HALF;
const blockMin = (i) => node(i) + ROAD / 2;
const SHORE = HALF + 46;
const PIER = { x: blockMin(5) + 30, hw: 5, z0: HALF + 8, z1: HALF + 150, y: 1.0 };
const DOCK = { x0: node(7) - 18, x1: node(8) + 44, z0: HALF + 9, z1: HALF + 72, y: 0.45 };
const WORLD = { minX: node(0) - 420, maxX: node(N) + 70, minZ: node(0) - 340 }; // west reaches the airport, north the raceway // north side reaches the raceway
const LANE = 3.4;

/* ================= renderer ================= */
const canvas = $('city');
const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
let lowGfx = false;
let resScale = 1, autoBloomOff = false;
function basePR() { return lowGfx ? 0.85 : Math.min(window.devicePixelRatio || 1, 1.25); }
function applyRes() {
  renderer.setPixelRatio(basePR() * resScale); renderer.setSize(innerWidth, innerHeight);
  if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight); }
}
function applyQuality() {
  renderer.setPixelRatio(basePR() * resScale);
  renderer.shadowMap.enabled = !lowGfx;
  renderer.setSize(innerWidth, innerHeight);
  if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight); }
  scene.traverse((o) => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => (m.needsUpdate = true)); } });
  $('gfxBtn').textContent = 'GRAPHICS: ' + (lowGfx ? 'LOW' : 'HIGH');
}
renderer.shadowMap.type = T.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
const scene = new T.Scene();
const camera = new T.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 1700);
scene.fog = new T.Fog(0xbcd2e6, 140, 720);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;

// If the graphics driver crashes, every texture turns black and cannot be recovered in place: save and start again.
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault(); if (photo && photo.state.active) photo.close(); let n = 0;
  try { if (started) saveAll(); } catch (err) { /* keep going */ } try { const s = JSON.parse(sessionStorage.getItem('dsat_gl') || '[]').filter((t) => Date.now() - t < 180000); s.push(Date.now()); n = s.length; sessionStorage.setItem('dsat_gl', JSON.stringify(s)); } catch (err) { n = 9; }
  const d = document.createElement('div'); d.setAttribute('role', 'alert'); d.style.cssText = 'position:fixed;inset:0;z-index:999;display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;background:#0b0f14;color:#fff;font:600 20px Inter,system-ui,sans-serif';
  d.textContent = n < 3 ? 'The graphics card restarted. Your game is saved, reloading…' : 'The graphics card keeps restarting. Close other tabs, then press F5 and choose LOW graphics.'; document.body.appendChild(d); if (n < 3) setTimeout(() => location.reload(), 1800);
});
let composer = null, bloom = null;
if (ADD) {
  try {
    composer = new ADD.EffectComposer(renderer); // passes (scene + fog, bloom, DOF + grade) are added in the cinematic FX section below
  } catch (e) { console.warn('bloom off', e); composer = null; }
}
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight); }
  if (!$('bigMap').hidden) drawBigMap();
});

/* ================= materials & textures ================= */
const matCache = {};
function M(color, opts) {
  const key = color + '|' + (opts ? JSON.stringify(opts) : '');
  if (!matCache[key]) matCache[key] = new T.MeshStandardMaterial(Object.assign({ color, roughness: 0.75, metalness: 0.05 }, opts || {}));
  return matCache[key];
}
const UNIT_BOX = new T.BoxGeometry(1, 1, 1);
function box(parent, w, h, d, mat, x = 0, y = 0, z = 0, shadow = true) {
  const m = new T.Mesh(UNIT_BOX, mat);
  m.scale.set(w, h, d); m.position.set(x, y, z);
  m.castShadow = shadow; m.receiveShadow = shadow;
  parent.add(m); return m;
}
function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, rx = 1, ry = 1) {
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry);
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t;
}
function speckle(x, w, h, n, a, light) {
  for (let i = 0; i < n; i++) {
    const v = light ? 255 : 0; x.fillStyle = `rgba(${v},${v},${v},${Math.random() * a})`;
    x.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
}
function solidTex(base, n, a, size = 256, lines) {
  const c = makeCanvas(size, size), x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, size, size); speckle(x, size, size, n, a, false); speckle(x, size, size, n * 0.6, a * 0.6, true);
  if (lines) lines(x, size);
  return c;
}
const asphaltTex = tex(solidTex('#3b3e43', 5000, 0.28), (N * CELL + ROAD) / 9, (N * CELL + ROAD) / 9);
const walkTex = tex(solidTex('#aaa69d', 1500, 0.18, 128, (x, s) => { x.strokeStyle = 'rgba(0,0,0,.22)'; x.lineWidth = 2; for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * s / 4, 0); x.lineTo(i * s / 4, s); x.stroke(); x.beginPath(); x.moveTo(0, i * s / 4); x.lineTo(s, i * s / 4); x.stroke(); } }), BLOCK / 4, BLOCK / 4);
const grassTex = tex(solidTex('#5d7d3c', 6000, 0.25), 120, 120);
const parkGrassTex = tex(solidTex('#5f8a3e', 3000, 0.25), 12, 12);
const sandTex = tex(solidTex('#e0cb98', 4000, 0.2), 60, 6);
const woodTex = tex(solidTex('#8a6542', 800, 0.3, 128, (x, s) => { x.strokeStyle = 'rgba(40,20,5,.55)'; x.lineWidth = 3; for (let i = 0; i < 8; i++) { x.beginPath(); x.moveTo(0, i * s / 8); x.lineTo(s, i * s / 8); x.stroke(); } }), 2, 30);
const concreteTex = tex(solidTex('#8d9096', 3000, 0.2), 10, 10);

const dashC = makeCanvas(16, 128); { const x = dashC.getContext('2d'); x.fillStyle = '#f0d36a'; x.fillRect(2, 0, 12, 64); }
const dashTex = tex(dashC, 1, 1);
const zebraC = makeCanvas(128, 16); { const x = zebraC.getContext('2d'); x.fillStyle = '#e8e8e8'; for (let i = 0; i < 8; i++) x.fillRect(i * 16 + 3, 0, 10, 16); }
const zebraTex = tex(zebraC, 1, 1);
const glowC = makeCanvas(64, 64); { const x = glowC.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }
const glowTex = new T.CanvasTexture(glowC);

/* building facades: 8 columns x 8 floors cover 32m x 28m */
const STYLES = [
  { wall: '#b8b2a6', glass: '#2a3846', mx: 10, my: 12, rough: 0.8, metal: 0.05, map: '#8f8a80' },
  { wall: '#d7c39f', glass: '#2e3f50', mx: 12, my: 13, rough: 0.8, metal: 0.05, map: '#a39577' },
  { wall: '#203041', glass: '#6c9cc7', mx: 3, my: 3, rough: 0.18, metal: 0.6, map: '#51677e' },
  { wall: '#8a4a39', glass: '#22292f', mx: 14, my: 12, rough: 0.85, metal: 0.02, map: '#7a4b3e' },
  { wall: '#e8eaec', glass: '#3a5a75', mx: 5, my: 17, rough: 0.6, metal: 0.1, map: '#9aa1a8' },
  { wall: '#10151c', glass: '#2b4a6c', mx: 2, my: 4, rough: 0.15, metal: 0.7, map: '#3b4a5c' },
  { wall: '#6f7c86', glass: '#1e2b36', mx: 8, my: 10, rough: 0.7, metal: 0.1, map: '#69737b' },
];
function facade(s) {
  const W = 512, H = 448, cw = 64, ch = 56;
  const c = makeCanvas(W, H), x = c.getContext('2d');
  const e = makeCanvas(W, H), y = e.getContext('2d');
  x.fillStyle = s.wall; x.fillRect(0, 0, W, H); speckle(x, W, H, 2500, 0.12, false);
  y.fillStyle = '#000'; y.fillRect(0, 0, W, H);
  const lit = ['#ffd38a', '#ffe9b8', '#fff4dc', '#c9e6ff', '#ffc66b'];
  for (let r = 0; r < 8; r++) for (let k = 0; k < 8; k++) {
    const wx = k * cw + s.mx, wy = r * ch + s.my, ww = cw - s.mx * 2, wh = ch - s.my * 2;
    const g = x.createLinearGradient(wx, wy, wx + ww, wy + wh);
    g.addColorStop(0, s.glass); g.addColorStop(1, '#0b1118');
    x.fillStyle = g; x.fillRect(wx, wy, ww, wh);
    x.fillStyle = 'rgba(255,255,255,.08)'; x.fillRect(wx, wy, ww, 3);
    if (Math.random() < 0.42) { y.fillStyle = pick(lit); y.globalAlpha = rand(0.55, 1); y.fillRect(wx, wy, ww, wh); }
  }
  y.globalAlpha = 1;
  const map = tex(c), emis = tex(e);
  return { map, emis };
}
const buildingMats = STYLES.map((s) => {
  const f = facade(s);
  return new T.MeshStandardMaterial({ map: f.map, emissiveMap: f.emis, emissive: new T.Color(0xffffff), emissiveIntensity: 0, roughness: s.rough, metalness: s.metal });
});
const roofMat = M(0x3a3d42, { roughness: 0.95 });
function scaleBoxUV(geo, w, h, d, ou, ov) {
  const uv = geo.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / 32 + ou, uv.getY(i) * dims[f][1] / 28 + ov);
  }
}

/* ================= sky & lights ================= */
const skyMat = new T.ShaderMaterial({
  uniforms: { top: { value: new T.Color() }, bottom: { value: new T.Color() }, sunDir: { value: new T.Vector3(0, 1, 0) }, sunColor: { value: new T.Color(1, 0.9, 0.7) }, night: { value: 0 }, time: { value: 0 }, cloud: { value: 0.15 }, rain: { value: 0 }, hdr: { value: 4 } },
  vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform vec3 top; uniform vec3 bottom; uniform vec3 sunDir; uniform vec3 sunColor; uniform float night; uniform float time; uniform float cloud; uniform float rain; uniform float hdr; varying vec3 vDir;
    float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + vec2(1,1)), f.x), f.y); }
    float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * vn(p); p *= 2.03; a *= 0.5; } return v; }
    float hash(vec3 p){ p = fract(p*0.3183099+.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
    void main(){ vec3 d = normalize(vDir); float h = clamp(d.y,0.0,1.0);
      vec3 col = mix(bottom, top, pow(h, 0.55));
      if (d.y < 0.0) col = bottom * (1.0 - 0.15 * smoothstep(0.25, 0.7, -d.y)); // same colour as the fog at the horizon
      float s = max(dot(d, normalize(sunDir)), 0.0);
      col += sunColor * (pow(s, 900.0) * 6.0 * hdr + smoothstep(0.99986, 0.99993, s) * 9.0 * hdr + pow(s, 160.0) * 0.6 * hdr + pow(s, 12.0) * 0.28); // HDR sun: far brighter than 1.0, lights reflections + bloom
      float st = step(0.9975, hash(floor(d * 380.0))) * night * smoothstep(0.02, 0.25, d.y);
      col += vec3(st) * 0.9 * (1.0 - cloud);
      float mo = max(dot(d, normalize(vec3(-sunDir.x, -sunDir.y, -sunDir.z + 0.36))), 0.0); // moon
      col += night * (smoothstep(0.99972, 0.99982, mo) * vec3(1.5, 1.55, 1.7) + pow(mo, 500.0) * vec3(0.16, 0.18, 0.24)) * (1.0 - cloud * 0.8);
      if (d.y > 0.0) {
        vec2 uv = d.xz / (d.y + 0.12) * 1.4 + vec2(time * 0.012, time * 0.004);
        float n = fbm(uv);
        float c = smoothstep(1.0 - cloud * 0.95 - 0.12, 1.0 - cloud * 0.95 + 0.28, n) * smoothstep(0.0, 0.18, d.y);
        vec3 cc = mix(vec3(1.0, 0.98, 0.95), vec3(0.45, 0.48, 0.52), rain * 0.8 + cloud * 0.25) * (1.0 - night * 0.82);
        cc *= mix(0.7, 1.1, clamp((n - fbm(uv + sunDir.xz * 0.3)) * 2.6 + 0.6, 0.0, 1.0)); // sunny side and shaded side of the clouds
        cc += sunColor * pow(max(dot(d, normalize(sunDir)), 0.0), 6.0) * 0.25;
        col = mix(col, cc, c * 0.9);
      }
      col = mix(col, vec3(0.36, 0.39, 0.43) * (1.0 - night * 0.8), rain * 0.55);
      gl_FragColor = vec4(col, 1.0); }`,
  side: T.BackSide, depthWrite: false, fog: false,
});
const sky = new T.Mesh(new T.SphereGeometry(1200, 32, 16), skyMat);
sky.renderOrder = -1; scene.add(sky);

const hemi = new T.HemisphereLight(0xbfd8ff, 0x4a4236, 0.5); scene.add(hemi);
const sun = new T.DirectionalLight(0xffffff, 1.5);
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -52, right: 52, top: 52, bottom: -52, near: 1, far: 500 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
scene.add(sun); scene.add(sun.target);
const flashLight = new T.PointLight(0xffb060, 0, 30, 2); scene.add(flashLight);
const pmrem = new T.PMREMGenerator(renderer);
const envScene = new T.Scene(); envScene.add(new T.Mesh(new T.SphereGeometry(10, 24, 12), skyMat));
let envRT = null;
function rebuildEnv() { const rt = pmrem.fromScene(envScene, 0.04); if (envRT) envRT.dispose(); envRT = rt; scene.environment = rt.texture; }

/* ================= cinematic FX =================
   HDR sky (above) -> planar reflection on wet roads + sea -> roughness-mapped puddles -> ray-marched volumetric fog
   -> bloom -> depth of field -> colour grading. FX.level: 2 = everything, 1 = no planar reflection + cheaper fog
   (the auto-tuner steps down to 1 before it turns the whole post chain off). */
const FX = { level: 2, frame: 0 };
let gfx = null, photo = null, town = null, prison = null, coral = null, verd = null; // graphics.js and pathtracer.js, installed at the end of boot()
// tileable value noise for procedural textures (wraps every `per` cells on both axes)
function tnoise(x, y, per, seed) {
  const h = (a, b) => { a = ((a % per) + per) % per; b = ((b % per) + per) % per; let k = (a * 374761393 + b * 668265263 + seed * 1442695041) | 0; k = Math.imul(k ^ (k >>> 13), 1274126177); return ((k ^ (k >>> 16)) >>> 0) / 4294967295; };
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = h(ix, iy), b = h(ix + 1, iy), c = h(ix, iy + 1), d = h(ix + 1, iy + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
function tfbm(u, v, cells, seed, oct) { let s = 0, a = 0.5, n = 0; for (let o = 0; o < oct; o++) { const f = cells << o; s += a * tnoise(u * f, v * f, f, seed + o * 31); n += a; a *= 0.5; } return s / n; }
function noiseCanvas(size, fn) {
  const c = makeCanvas(size, size), x = c.getContext('2d'), img = x.createImageData(size, size);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const v = fn(i / size, j / size, i, j), k = (j * size + i) * 4; img.data[k] = v[0]; img.data[k + 1] = v[1]; img.data[k + 2] = v[2]; img.data[k + 3] = 255; }
  x.putImageData(img, 0, 0); return c;
}
// ROUGHNESS MAP for the asphalt, sampled in world space (one tile = 72 m): bright = dry and rough, dark = standing water
const wetRoughTex = (() => {
  const c = noiseCanvas(256, (u, v) => { const p = tfbm(u, v, 4, 5, 5), g = tfbm(u, v, 32, 9, 2); const r = Math.max(0.05, Math.min(1, 1 - (p - 0.5) * 7)) * (0.9 + g * 0.1); const b = r * 255; return [b, b, b]; });
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t;
})();
// PLANAR REFLECTION: the scene rendered from a camera mirrored under the ground plane (y = 0)
const reflRT = new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType });
const REFL = { tRefl: { value: reflRT.texture }, texM: { value: new T.Matrix4() }, reflOn: { value: 0 }, wet: { value: 0 }, tWetRough: { value: wetRoughTex }, rt: { value: 0 } };
// expanding rings where rain drops land (two layers of cells, returns a slope)
const RIPPLE_GLSL = `
    vec2 ripple(vec2 p){ vec2 s = vec2(0.0); for (int l = 0; l < 2; l++) { vec2 q = p * (l == 0 ? 1.6 : 2.7) + float(l) * 7.3, c = floor(q); vec3 r = fract(sin(vec3(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)), dot(c, vec2(419.2, 371.9)))) * 43758.5453);
      vec2 d = fract(q) - 0.3 - 0.4 * r.xy; float a = fract(rt * 1.3 + r.z), k = length(d), w = k - a * 0.45; s += d / max(k, 0.01) * sin(clamp(w * 42.0, -3.1416, 3.1416)) * (1.0 - a) * smoothstep(0.5, 0.3, k); } return s; }
`;
function addReflection(mat, kind) { // kind 0 = road (roughness-mapped puddles), 1 = water (fresnel, wave distorted)
  mat.customProgramCacheKey = () => 'fxrefl' + kind;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, REFL);
    sh.vertexShader = 'varying vec3 vRWP;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n  vRWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    let f = 'uniform sampler2D tRefl, tWetRough; uniform mat4 texM; uniform float reflOn, wet, rt; varying vec3 vRWP;\n' + RIPPLE_GLSL + sh.fragmentShader;
    if (kind === 0) f = f.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      float rm = texture2D(tWetRough, vRWP.xz / 72.0).g;
      rm = mix(rm, rm * rm * 0.35, wet);                       // rain floods more of the road
      roughnessFactor = min(roughnessFactor, rm);
      float wetK = 1.0 - smoothstep(0.08, 0.6, roughnessFactor);
      diffuseColor.rgb *= 1.0 - wetK * 0.45;                    // wet asphalt is darker`).replace('#include <normal_fragment_maps>', `vec3 flatN = normal;
      #include <normal_fragment_maps>
      normal = normalize(mix(normal, flatN, wetK));            // water fills the grain of the road
      vec2 rip = wet > 0.02 && length(vViewPosition) < 45.0 ? ripple(vRWP.xz) * wet * wetK * (1.0 - length(vViewPosition) / 45.0) : vec2(0.0);
      normal = normalize(normal + (viewMatrix * vec4(rip.x, 0.0, rip.y, 0.0)).xyz * 0.22);`);
    f = f.replace('#include <output_fragment>', `{
        vec4 rp = texM * vec4(vRWP, 1.0);
        ${kind === 1 ? 'rp.xy += normal.xy * 0.035 * rp.w;' : 'rp.xy += rip * 0.02 * rp.w;'}
        vec3 refl = texture2DProj(tRefl, rp).rgb;
        float fr = 0.04 + 0.96 * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 5.0);
        float k = ${kind === 1 ? '0.15 + 0.7 * fr' : 'pow(1.0 - roughnessFactor, 2.0) * (0.3 + 0.7 * fr)'};
        outgoingLight = mix(outgoingLight, refl, clamp(k, 0.0, 0.9) * reflOn);
      }
      #include <output_fragment>`);
    sh.fragmentShader = f;
  };
}
const reflCam = new T.PerspectiveCamera(), _rp = new T.Vector3(), _rd = new T.Vector3(), _ru = new T.Vector3(), _rpl = new T.Plane(), _rc = new T.Vector4(), _cc = new T.Color();
const _bias = new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
function renderReflection() {
  camera.getWorldPosition(_rp); camera.getWorldDirection(_rd); _ru.set(0, 1, 0).applyQuaternion(camera.quaternion);
  reflCam.copy(camera); reflCam.far = Math.min(camera.far, 600); reflCam.updateProjectionMatrix();
  reflCam.position.set(_rp.x, -_rp.y, _rp.z); reflCam.up.set(_ru.x, -_ru.y, _ru.z);
  reflCam.lookAt(_rp.x + _rd.x, -(_rp.y + _rd.y), _rp.z + _rd.z); reflCam.updateMatrixWorld();
  REFL.texM.value.copy(_bias).multiply(reflCam.projectionMatrix).multiply(reflCam.matrixWorldInverse);
  if (_rp.y > 0.05) { // move the near plane onto the surface, so nothing below it shows up in the mirror
    _rpl.set(_ru.set(0, 1, 0), 0).applyMatrix4(reflCam.matrixWorldInverse); const p = reflCam.projectionMatrix.elements, c = _rc.set(_rpl.normal.x, _rpl.normal.y, _rpl.normal.z, _rpl.constant);
    c.multiplyScalar(2 / (c.x * (Math.sign(c.x) + p[8]) / p[0] + c.y * (Math.sign(c.y) + p[9]) / p[5] - c.z + c.w * (1 + p[10]) / p[14])); p[2] = c.x; p[6] = c.y; p[10] = c.z + 1; p[14] = c.w;
  }
  const av = asphalt.visible, wv = water.visible; asphalt.visible = false; water.visible = false;
  renderer.getClearColor(_cc); const ca = renderer.getClearAlpha(); renderer.setClearColor(scene.fog.color, 1); // the cut-away part takes the colour of the horizon
  renderer.setRenderTarget(reflRT); renderer.clear(); renderer.render(scene, reflCam); renderer.setClearColor(_cc, ca);
  asphalt.visible = av; water.visible = wv;
}
// scene + depth, rendered into our own target so later passes can read depth
const sceneRT = new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType });
sceneRT.depthTexture = new T.DepthTexture(2, 2); sceneRT.depthTexture.type = T.UnsignedIntType;
const fxQuadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), fxQuad = new T.Mesh(new T.PlaneGeometry(2, 2)), fxQuadScene = new T.Scene();
fxQuad.frustumCulled = false; fxQuadScene.add(fxQuad);
const FXVS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
// VOLUMETRIC FOG: ray-marched height mist with drifting 3D noise and sun in-scattering
const volFogMat = new T.ShaderMaterial({
  depthTest: false, depthWrite: false,
  uniforms: { tColor: { value: sceneRT.texture }, tDepth: { value: sceneRT.depthTexture }, projInv: { value: new T.Matrix4() }, camWorld: { value: new T.Matrix4() }, camPos: { value: new T.Vector3() },
    sunDir: { value: new T.Vector3(0, 1, 0) }, fogCol: { value: new T.Color() }, sunCol: { value: new T.Color() }, time: { value: 0 }, density: { value: 0.0016 }, steps: { value: 20 }, lamps: { value: Array.from({ length: 6 }, () => new T.Vector3(0, -999, 0)) }, lampCol: { value: new T.Color(0, 0, 0) } },
  vertexShader: FXVS,
  fragmentShader: `
    uniform sampler2D tColor, tDepth; uniform mat4 projInv, camWorld; uniform vec3 camPos, sunDir, fogCol, sunCol; uniform float time, density, steps; uniform vec3 lamps[6], lampCol; varying vec2 vUv;
    float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
    void main(){
      vec3 col = texture2D(tColor, vUv).rgb;
      if (density <= 0.0) { gl_FragColor = vec4(col, 1.0); return; }
      float d = texture2D(tDepth, vUv).x;
      vec4 vp = projInv * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); vp /= vp.w;
      vec3 rd = (camWorld * vec4(vp.xyz, 1.0)).xyz - camPos; float L = length(rd); rd /= L;
      L = d >= 0.99999 ? 700.0 : min(L, 700.0);
      float st = L / steps, jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      float mu = dot(rd, sunDir), g = 0.55, ph = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) * 0.25;
      vec3 light = fogCol + sunCol * ph; float Tr = 1.0; vec3 Sc = vec3(0.0);
      for (int i = 0; i < 24; i++) {
        if (float(i) >= steps) break;
        vec3 p = camPos + rd * ((float(i) + jit) * st);
        float n = 0.62 * n3(p * 0.012 + vec3(time * 0.05, -time * 0.02, time * 0.03)) + 0.38 * n3(p * 0.031 - vec3(time * 0.04, 0.0, 0.0));
        float dens = density * exp(-max(p.y, 0.0) * 0.045) * (0.2 + 1.6 * n * n);
        float e = exp(-dens * st); Sc += Tr * (1.0 - e) * light; Tr *= e;
      }
      if (lampCol.r > 0.0) for (int i = 0; i < 6; i++) {          // light scattered by the mist around each lamp (closed form integral)
        vec3 q = camPos - lamps[i]; float b = dot(rd, q), s = inversesqrt(max(dot(q, q) - b * b, 0.03));
        Sc += lampCol * s * (atan((L + b) * s) - atan(b * s));
      }
      gl_FragColor = vec4(col * Tr + Sc, 1.0);
    }`
});
// DEPTH OF FIELD + COLOUR GRADING (final pass to screen)
const gradeMat = new T.ShaderMaterial({
  depthTest: false, depthWrite: false,
  uniforms: { tColor: { value: null }, tDepth: { value: sceneRT.depthTexture }, res: { value: new T.Vector2(1, 1) }, near: { value: 0.1 }, far: { value: 1700 }, focus: { value: 8 }, dof: { value: 1 }, time: { value: 0 }, night: { value: 0 }, exposure: { value: 1 }, lens: { value: 0 }, gradeK: { value: 1 } },
  vertexShader: FXVS,
  fragmentShader: `
    uniform sampler2D tColor, tDepth; uniform vec2 res; uniform float near, far, focus, dof, time, night, exposure, lens, gradeK; varying vec2 vUv;
    vec2 drops(vec2 p){ vec2 o = vec2(0.0); for (int l = 0; l < 2; l++) { vec2 g = p * vec2(res.x / res.y, 1.0) * (l == 0 ? 7.0 : 13.0) + float(l) * 3.7, c = floor(g); vec3 r = fract(sin(vec3(dot(c, vec2(12.9, 78.2)), dot(c, vec2(39.3, 11.1)), dot(c, vec2(73.1, 52.2)))) * 43758.5453);
      float a = fract(time * 0.12 + r.z); vec2 d = fract(g) - 0.25 - 0.5 * r.xy; d.y += a * a * 0.15; float m = smoothstep(0.17, 0.05, length(d)) * step(0.78, r.x) * (1.0 - a); o += d * m; } return o; }
    float lin(float d){ float z = d * 2.0 - 1.0; return 2.0 * near * far / (far + near - z * (far - near)); }
    float coc(float z){ float px = res.y / 1080.0; return dof * px * (smoothstep(focus + 30.0, focus + 420.0, z) * 6.5 + smoothstep(focus * 0.45, 0.4, z) * 9.0); }
    vec3 shoulder(vec3 x){ return mix(x, 0.8 + 0.2 * (1.0 - exp(-(x - 0.8) / 0.2)), step(0.8, x)); }
    void main(){
      vec2 uv0 = lens > 0.01 ? clamp(vUv - drops(vUv) * lens * 0.55, 0.001, 0.999) : vUv;
      float zc = lin(texture2D(tDepth, uv0).x), cc = coc(zc);
      vec3 acc = texture2D(tColor, uv0).rgb; float ws = 1.0;
      if (cc > 0.6) for (int i = 0; i < 24; i++) {           // depth-aware golden-angle bokeh gather
        float fi = float(i), r = sqrt((fi + 0.5) / 24.0) * cc, a = fi * 2.39996;
        vec2 uv = uv0 + vec2(cos(a), sin(a)) * r / res;
        float zs = lin(texture2D(tDepth, uv).x), w = zs >= zc * 0.97 ? 1.0 : smoothstep(r - 1.0, r, coc(zs));
        acc += texture2D(tColor, uv).rgb * w; ws += w;
      }
      vec3 c = shoulder(max(acc / ws * exposure, 0.0));      // soft roll-off for the HDR sun / bloom
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); vec3 plain = c;
      vec3 shadowTint = mix(vec3(-0.01, 0.008, 0.03), vec3(-0.02, 0.0, 0.05), night), highTint = mix(vec3(0.03, 0.012, -0.025), vec3(0.01, 0.0, 0.02), night);
      c += mix(shadowTint, highTint, smoothstep(0.15, 0.85, l));  // split toning: teal shadows, warm highlights
      c = mix(vec3(l), c, 1.1);                                   // saturation
      c = c * c * (3.0 - 2.0 * c) * 0.18 + c * 0.82;              // gentle S-curve contrast
      c = mix(plain, c, gradeK);
      vec2 q = (vUv - 0.5) * vec2(res.x / res.y, 1.0); c *= 1.0 - 0.32 * smoothstep(0.4, 1.1, length(q)); // vignette
      c += (fract(sin(dot(gl_FragCoord.xy + fract(time) * 91.7, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.018; // film grain
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`
});
const _sunC = new T.Color();
function fxActive() { return !!(composer && !lowGfx && !autoBloomOff); }
const fxScenePass = {
  enabled: true, needsSwap: false, clear: false, renderToScreen: false,
  setSize(w, h) { sceneRT.setSize(w, h); reflRT.setSize(Math.max(2, Math.ceil(w / 2)), Math.max(2, Math.ceil(h / 2))); },
  render(r, writeBuffer, readBuffer) {
    const inside = !!curHouse;
    FX.frame++;
    const refl = FX.level >= 2 && !inside && camera.position.y < 450;
    REFL.reflOn.value = refl ? 1 : 0; REFL.wet.value = Math.min(1, WX.rain * 1.4);
    if (refl && (FX.frame & 1)) renderReflection(); // every 2nd frame: texM is kept from that render, so static reflections stay exact
    r.setRenderTarget(sceneRT); r.clear(); r.render(scene, camera);
    const u = volFogMat.uniforms;
    camera.updateMatrixWorld(); u.projInv.value.copy(camera.projectionMatrixInverse); u.camWorld.value.copy(camera.matrixWorld); camera.getWorldPosition(u.camPos.value);
    u.sunDir.value.copy(skyMat.uniforms.sunDir.value).normalize(); u.fogCol.value.copy(scene.fog.color).multiplyScalar(0.85);
    u.sunCol.value.copy(skyMat.uniforms.sunColor.value).multiplyScalar(0.9 * (1 - WX.rain * 0.7));
    u.time.value = performance.now() / 1000; u.steps.value = FX.level >= 2 ? 20 : 12;
    u.density.value = inside ? 0 : 0.0014 * (1 + WX.fog * 5 + WX.rain * 1.5) * (gfx ? gfx.OPT.fog : 1);
    fxQuad.material = volFogMat; r.setRenderTarget(readBuffer); r.render(fxQuadScene, fxQuadCam);
  }
};
const fxGradePass = {
  enabled: true, needsSwap: true, clear: false, renderToScreen: false,
  setSize(w, h) { gradeMat.uniforms.res.value.set(w, h); },
  render(r, writeBuffer, readBuffer) {
    const u = gradeMat.uniforms; u.tColor.value = readBuffer.texture; u.near.value = camera.near; u.far.value = camera.far;
    const ref = typeof P !== 'undefined' && started ? (P.car ? P.car.pos : P.pos) : null;
    u.focus.value = ref ? Math.max(2, camera.position.distanceTo(ref)) : 260; u.dof.value = curHouse ? 0 : 1;
    u.time.value = performance.now() / 1000; u.night.value = skyMat.uniforms.night.value; u.gradeK.value = gfx ? gfx.OPT.grade : 1;
    fxQuad.material = gradeMat; r.setRenderTarget(this.renderToScreen ? null : writeBuffer); r.render(fxQuadScene, fxQuadCam);
  }
};
if (composer) {
  composer.addPass(fxScenePass);
  bloom = new ADD.UnrealBloomPass(new T.Vector2(innerWidth / 2, innerHeight / 2), 0.35, 0.55, 0.82);
  composer.addPass(bloom);
  composer.addPass(fxGradePass);
  composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight);
}

/* ================= collision & map data ================= */
const colliders = [];      // {minX,maxX,minZ,maxZ,h}
const blockers = [];       // meshes that stop bullets
const mapRects = [];       // minimap drawing
function addCollider(cx, cz, w, d, h, color) {
  colliders.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, h });
  if (color) mapRects.push({ x: cx - w / 2, z: cz - d / 2, w, d, c: color });
}
function collideCircle(pos, r, y) {
  let hit = null;
  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    if (y != null && b.h <= y + 0.35) continue; // you are above it (standing on top)
    if (pos.x < b.minX - r || pos.x > b.maxX + r || pos.z < b.minZ - r || pos.z > b.maxZ + r) continue;
    const cx = clamp(pos.x, b.minX, b.maxX), cz = clamp(pos.z, b.minZ, b.maxZ);
    let dx = pos.x - cx, dz = pos.z - cz; const d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    let nx, nz;
    if (d2 < 1e-8) {
      const pl = pos.x - b.minX, pr = b.maxX - pos.x, pt = pos.z - b.minZ, pb = b.maxZ - pos.z;
      const m = Math.min(pl, pr, pt, pb);
      if (m === pl) { nx = -1; nz = 0; pos.x = b.minX - r; } else if (m === pr) { nx = 1; nz = 0; pos.x = b.maxX + r; }
      else if (m === pt) { nx = 0; nz = -1; pos.z = b.minZ - r; } else { nx = 0; nz = 1; pos.z = b.maxZ + r; }
    } else {
      const d = Math.sqrt(d2); nx = dx / d; nz = dz / d; pos.x = cx + nx * r; pos.z = cz + nz * r;
    }
    hit = { x: nx, z: nz, b };
  }
  return hit;
}
// highest roof / top surface right under (x, z) that is not above y + step
function roofUnder(x, z, y) {
  let top = -Infinity;
  for (let i = 0; i < colliders.length; i++) { const b = colliders[i]; if (x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && b.h <= y + 0.35 && b.h > top) top = b.h; }
  return top;
}
function pointBlocked(x, y, z) {
  for (let i = 0; i < colliders.length; i++) { const b = colliders[i]; if (x > b.minX - 0.3 && x < b.maxX + 0.3 && z > b.minZ - 0.3 && z < b.maxZ + 0.3 && y < b.h + 0.5) return true; }
  return false;
}
const onPier = (x, z) => Math.abs(x - PIER.x) < PIER.hw && z > PIER.z0 && z < PIER.z1;
const onDock = (x, z) => x > DOCK.x0 && x < DOCK.x1 && z > DOCK.z0 && z < DOCK.z1;
function inBlock(x, z) {
  const ux = x + HALF - ROAD / 2, uz = z + HALF - ROAD / 2;
  if (ux < 0 || uz < 0 || ux >= N * CELL - ROAD || uz >= N * CELL - ROAD) return false;
  return ux % CELL < BLOCK && uz % CELL < BLOCK;
}
var splash = null; // water thrown up in the rain (splash.js)
var taxi = null; // phone taxi (taxi.js)
var lands = null; // Sandstone, Frostvale and Neon Bay (lands.js)
var rail = null; // railway stations and the train between the countries (train.js)
var drift = null; // sliding, tyre marks, drift points (drift.js)
var jail = null, bol = null, homes = null, roads = null, fourd = null, perf = null, khirki = null, WINS = [], shadowStep = 2; // prison and station inside (jail.js), people who speak Hindi (bol.js)
var life = null; // sunset road, forest, islands and street life (life.js)
let planeFloor = null; // the cabin you are flying in (set while aboard)
function groundY(x, z) {
  if (rail && rail.riding) return rail.floorY;
  if (planeFloor && Math.abs(x - planeFloor.ox) < 3 && Math.abs(z - planeFloor.oz) < 14) return planeFloor.floorY;
  if (onPier(x, z)) return z < PIER.z0 + 12 ? lerp(0.3, PIER.y, (z - PIER.z0) / 12) : PIER.y;
  if (onDock(x, z)) return DOCK.y;
  if (roads) { const ry = roads.height(x, z); if (ry != null) return ry; } if (homes) { const ry = homes.height(x, z); if (ry != null) return ry; }
  if (town) { const ty = town.height(x, z); if (ty != null) return ty; } if (life) { const ly = life.height(x, z); if (ly != null) return ly; }
  if (inBlock(x, z)) return 0.3; if (isSea(x, z)) return seaY(x, z); return HILLS.length ? hillY(x, z) : 0;
}
const walkable = (x, z) => curHouse ? Math.abs(x - curHouse.ox) < (curHouse.hw || 10.6) && Math.abs(z - curHouse.oz) < (curHouse.hd || 7.6) : inAnyRegion(x, z) || (x > WORLD.minX && x < WORLD.maxX && z > WORLD.minZ && (z < SHORE || onPier(x, z) || onDock(x, z))) || !!(town && town.inside(x, z));
const REGION_RECTS = [[-1100, 320, -5000, -4100], [-1100, 320, -10000, -9100], [-1100, 320, -15000, -14100], [-1100, 320, -20000, -19100]];
const inAnyRegion = (x, z) => REGION_RECTS.some(([a, b, c, d]) => x > a && x < b && z > c && z < d);
/* No invisible walls: you may go anywhere. Past the coast there is sea (swim or take a boat), far north are the other countries. */
const LAND = { x: 1690, z0: -1690 }, OCEAN = { x0: -3400, x1: 2200, z0: -22500, z1: 3200 }, HILLS = [];
const canGo = (x, z) => (curHouse ? walkable(x, z) : x > OCEAN.x0 && x < OCEAN.x1 && z > OCEAN.z0 && z < OCEAN.z1);
const isSea = (x, z) => !(x > 2300 || (roads && roads.on(x, z)) || inAnyRegion(x, z) || (Math.abs(x) < LAND.x && z > LAND.z0 && z < SHORE) || onPier(x, z) || onDock(x, z) || (town && (town.inside(x, z) || town.height(x, z) != null)) || (life && life.height(x, z) != null));
const seaY = (x, z) => (Math.abs(x) < 1300 && z > SHORE - 5 && z < SHORE + 895 ? -0.15 : -0.7);
function addHill(m) { // the mountains outside the city are solid: you can climb and drive on them
  m.updateMatrixWorld(true); const p = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : p.count, v = new T.Vector3(), tri = [], b = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, tri };
  for (let i = 0; i < n; i += 3) { const t = []; for (let k = 0; k < 3; k++) { v.fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).applyMatrix4(m.matrixWorld); t.push(v.x, v.y, v.z); b.x0 = Math.min(b.x0, v.x); b.x1 = Math.max(b.x1, v.x); b.z0 = Math.min(b.z0, v.z); b.z1 = Math.max(b.z1, v.z); } if (Math.max(t[1], t[4], t[7]) > 0) tri.push(t); }
  HILLS.push(b);
}
function hillY(x, z) {
  if ((x > WORLD.minX && x < WORLD.maxX && z > WORLD.minZ) || (town && town.inside(x, z))) return 0; let top = 0;
  for (const h of HILLS) { if (x < h.x0 || x > h.x1 || z < h.z0 || z > h.z1) continue; for (const t of h.tri) { const d = (t[5] - t[8]) * (t[0] - t[6]) + (t[6] - t[3]) * (t[2] - t[8]); if (Math.abs(d) < 1e-6) continue; const a = ((t[5] - t[8]) * (x - t[6]) + (t[6] - t[3]) * (z - t[8])) / d, b = ((t[8] - t[2]) * (x - t[6]) + (t[0] - t[6]) * (z - t[8])) / d; if (a < 0 || b < 0 || a + b > 1) continue; top = Math.max(top, a * t[1] + b * t[4] + (1 - a - b) * t[7]); } }
  return top;
}

/* ================= city build ================= */
const SPECIAL = { '2,3': 'park', '0,7': 'villa', '6,2': 'police', '1,1': 'hospital', '7,4': 'garage', '4,3': 'tower', '5,6': 'park2' };
const blinkMat = new T.MeshBasicMaterial({ color: 0xff2020 });
const antennaGeo = new T.CylinderGeometry(0.12, 0.2, 1, 6);

function addBuilding(cx, cz, w, d, h, style) {
  const geo = new T.BoxGeometry(w, h, d);
  scaleBoxUV(geo, w, h, d, Math.floor(srand() * 8) / 8, Math.floor(srand() * 8) / 8);
  const mat = buildingMats[style];
  const mesh = new T.Mesh(geo, [mat, mat, roofMat, roofMat, mat, mat]);
  mesh.position.set(cx, h / 2 + 0.3, cz); mesh.castShadow = true; mesh.receiveShadow = true;
  scene.add(mesh); blockers.push(mesh);
  addCollider(cx, cz, w, d, h + 0.3, '#2b3139');
  const top = h + 0.3;
  // roof edge + rooftop units
  const units = 1 + ((srand() * 2) | 0);
  for (let i = 0; i < units; i++) box(scene, sr(1.5, 3.5), sr(1, 2.2), sr(1.5, 3.5), M(0x9aa0a6), cx + sr(-w / 3, w / 3), top + 0.8, cz + sr(-d / 3, d / 3));
  if (h > 55) {
    const ant = new T.Mesh(antennaGeo, M(0x777c82)); ant.scale.set(1, 12, 1); ant.position.set(cx + w * 0.2, top + 6, cz); scene.add(ant);
    const b = new T.Mesh(UNIT_BOX, blinkMat); b.scale.setScalar(0.5); b.position.set(cx + w * 0.2, top + 12.2, cz); scene.add(b);
  }
  if (h < 22 && srand() < 0.6) { // shop awning on a random side
    const col = pick([0xc0392b, 0x2e86de, 0x27ae60, 0xf39c12, 0x8e44ad]);
    const side = (srand() * 4) | 0;
    if (side < 2) box(scene, w * 0.8, 0.2, 1.8, M(col), cx, 3.8, cz + (side ? 1 : -1) * (d / 2 + 0.9));
    else box(scene, 1.8, 0.2, d * 0.8, M(col), cx + (side === 2 ? 1 : -1) * (w / 2 + 0.9), 3.8, cz);
  }
  return mesh;
}
function signTexture(text, bg, fg, w = 512, h = 128, font = 'bold 84px Oswald, Impact, sans-serif') {
  const c = makeCanvas(w, h), x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = fg; x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, h / 2 + 4);
  return new T.CanvasTexture(c);
}
function addSign(text, bg, fg, x, y, z, w, h, rotY, glow) {
  const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: signTexture(text, bg, fg), transparent: bg === 'rgba(0,0,0,0)' }));
  m.position.set(x, y, z); m.rotation.y = rotY; scene.add(m); if (glow) neonSigns.push(m); return m;
}
const neonSigns = [];

// ground, asphalt, beach, water
const groundMesh = new T.Mesh(new T.PlaneGeometry(3400, 2042, 68, 40), new T.MeshStandardMaterial({ map: grassTex, roughness: 1, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 }));
{ const uv = groundMesh.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 0.6); } groundMesh.position.z = -679; // stops at the shore: it used to poke up through the sea
groundMesh.rotation.x = -Math.PI / 2; groundMesh.position.y = -0.06; groundMesh.receiveShadow = true; scene.add(groundMesh);
const asphalt = new T.Mesh(new T.PlaneGeometry(N * CELL + ROAD, N * CELL + ROAD), new T.MeshStandardMaterial({ map: asphaltTex, roughness: 0.92 }));
asphalt.rotation.x = -Math.PI / 2; asphalt.position.y = 0.0; asphalt.receiveShadow = true; scene.add(asphalt);
addReflection(asphalt.material, 0); // roughness-mapped puddles + planar reflection
const sandGeo = new T.PlaneGeometry(N * CELL + 300, 80, 1, 80);
{ const p = sandGeo.attributes.position, zc = HALF + ROAD / 2 + 40; for (let i = 0; i < p.count; i++) { const d = zc - p.getY(i) - SHORE; if (d > -1) p.setZ(i, d < 0 ? -0.17 * (d + 1) : -0.17 - 0.13 * d); } sandGeo.computeVertexNormals(); } // slopes down under the water
const sand = new T.Mesh(sandGeo, new T.MeshStandardMaterial({ map: sandTex, roughness: 1 }));
sand.rotation.x = -Math.PI / 2; sand.position.set(0, 0.01, HALF + ROAD / 2 + 40); sand.receiveShadow = true; scene.add(sand);
const waterGeo = new T.PlaneGeometry(2600, 900, 320, 110); // dense grid: the waves come from a DISPLACEMENT MAP on the GPU
waterGeo.rotateX(-Math.PI / 2);
// tileable wave height field (one tile = 65 m) + its matching normal map; scrolled every frame for moving swell
const waveH = (() => { const n = 128, a = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) a[j * n + i] = tfbm(i / n, j / n, 3, 41, 4); return { n, a }; })();
const waveDisp = tex(noiseCanvas(waveH.n, (u, v, i, j) => { const b = waveH.a[j * waveH.n + i] * 255; return [b, b, b]; }), 2600 / 65, 900 / 65);
const waveNrm = tex(noiseCanvas(waveH.n, (u, v, i, j) => {
  const n = waveH.n, at = (x, y) => waveH.a[((y + n) % n) * n + ((x + n) % n)], s = 1.1 * n / 65 * 4;
  const nx = -(at(i + 1, j) - at(i - 1, j)) * s, ny = (at(i, j + 1) - at(i, j - 1)) * s, l = Math.hypot(nx, ny, 1);
  return [(nx / l * 0.5 + 0.5) * 255, (ny / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255];
}), 2600 / 65, 900 / 65);
const waterMat = new T.MeshStandardMaterial({ color: 0x1d6a86, roughness: 0.08, metalness: 0.35, transparent: true, opacity: 0.93, displacementMap: waveDisp, displacementScale: 1.1, displacementBias: -0.55, normalMap: waveNrm });
addReflection(waterMat, 1);
const water = new T.Mesh(waterGeo, waterMat); water.position.set(0, -0.15, SHORE + 450 - 4); water.receiveShadow = true; scene.add(water);
const waterBase = Float32Array.from(waterGeo.attributes.position.array);
function waveY(x, z) { // height of the drawn sea surface, same maths as the displacement map
  const y = seaY(x, z); if (y < -0.5) return y; const n = waveH.n, fr = (q) => q - Math.floor(q);
  const u = fr(((x - water.position.x) / 2600 + 0.5) * waveDisp.repeat.x + waveDisp.offset.x) * n - 0.5, w = fr(1 - fr((0.5 - (z - water.position.z) / 900) * waveDisp.repeat.y + waveDisp.offset.y)) * n - 0.5;
  const i = Math.floor(u), j = Math.floor(w), at = (a, b) => waveH.a[((b + n) % n) * n + ((a + n) % n)];
  return y - 0.55 + 1.1 * lerp(lerp(at(i, j), at(i + 1, j), u - i), lerp(at(i, j + 1), at(i + 1, j + 1), u - i), w - j);
}

// sidewalks (one shared geometry)
const walkGeo = new T.BoxGeometry(BLOCK, 0.3, BLOCK);
const walkMat = new T.MeshStandardMaterial({ map: walkTex, roughness: 0.9 });
const treeSpots = [], lampSpots = [];
const palmParts = { trunk: M(0x8b6b45, { roughness: 0.9 }), leaf: new T.MeshStandardMaterial({ color: 0x3f8a3a, roughness: 0.8, side: T.DoubleSide }) };
const leafGeo = new T.PlaneGeometry(0.9, 3.6); leafGeo.translate(0, 1.8, 0);
function addPalm(x, z, h = 8) {
  const g = new T.Group(); g.position.set(x, groundY(x, z), z); g.rotation.y = srand() * 6;
  const lean = sr(-0.15, 0.15);
  const t = new T.Mesh(new T.CylinderGeometry(0.18, 0.3, h, 7), palmParts.trunk); t.position.y = h / 2; t.rotation.z = lean; t.castShadow = true; g.add(t);
  const topX = -Math.sin(lean) * h;
  for (let i = 0; i < 7; i++) {
    const l = new T.Mesh(leafGeo, palmParts.leaf); l.position.set(topX, h, 0); l.rotation.set(0, (i / 7) * Math.PI * 2, 1.15 + sr(-0.2, 0.2), 'YXZ'); l.castShadow = true; g.add(l);
  }
  scene.add(g);
}


for (let bx = 0; bx < N; bx++) for (let bz = 0; bz < N; bz++) {
  const x0 = blockMin(bx), z0 = blockMin(bz), cx = x0 + BLOCK / 2, cz = z0 + BLOCK / 2;
  const s = new T.Mesh(walkGeo, walkMat); s.position.set(cx, 0.15, cz); s.receiveShadow = true; scene.add(s);
  mapRects.push({ x: x0, z: z0, w: BLOCK, d: BLOCK, c: '#4a525c', base: true });
  // lamps on each edge
  for (let e = 0; e < 4; e++) for (const t of [10, 30, 50]) {
    let lx, lz, nx = 0, nz = 0;
    if (e === 0) { lx = x0 + t; lz = z0 + 0.9; nz = -1; } else if (e === 1) { lx = x0 + BLOCK - 0.9; lz = z0 + t; nx = 1; }
    else if (e === 2) { lx = x0 + t; lz = z0 + BLOCK - 0.9; nz = 1; } else { lx = x0 + 0.9; lz = z0 + t; nx = -1; }
    lampSpots.push({ x: lx, z: lz, nx, nz });
    if (t !== 30 && srand() < 0.5 && !SPECIAL[bx + ',' + bz]) treeSpots.push([lx - nx * 0.6 + (e % 2 ? 0 : 8), lz - nz * 0.6 + (e % 2 ? 8 : 0)]);
  }
  const sp = SPECIAL[bx + ',' + bz];
  if (sp) { buildSpecial(sp, x0, z0); continue; }
  const dt = clamp(1 - Math.hypot(bx - 3.5, bz - 3.0) / 4.6, 0, 1);
  const base = 9 + dt * dt * 95;
  const tallStyles = [2, 5, 2, 4, 6], lowStyles = [0, 1, 3, 4, 6, 0, 1, 3];
  if (dt > 0.45 && srand() < 0.35) {
    const w = sr(30, 40), d = sr(30, 40), h = base * sr(0.9, 1.3);
    addBuilding(cx, cz, w, d, h, pick(tallStyles));
  } else {
    for (const ox of [17, 43]) for (const oz of [17, 43]) {
      if (srand() < 0.12) continue; // small plaza / lot
      const w = sr(15, 22), d = sr(15, 22), h = Math.max(7, base * sr(0.45, 1.25));
      addBuilding(x0 + ox, z0 + oz, w, d, h, dt > 0.35 ? pick(tallStyles) : pick(lowStyles));
    }
  }
}

// road markings: dashed centre lines per segment + zebra crossings
{
  const segGeo = new T.PlaneGeometry(0.26, BLOCK - 4); segGeo.rotateX(-Math.PI / 2);
  const uv = segGeo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 9);
  const segMat = new T.MeshBasicMaterial({ map: dashTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const count = (N + 1) * N * 2; const segs = new T.InstancedMesh(segGeo, segMat, count);
  const zGeo = new T.PlaneGeometry(ROAD - 1, 3); zGeo.rotateX(-Math.PI / 2);
  const zMat = new T.MeshBasicMaterial({ map: zebraTex, transparent: true, depthWrite: false, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -2 });
  const zebras = new T.InstancedMesh(zGeo, zMat, (N + 1) * (N + 1) * 4);
  const o = new T.Object3D(); let si = 0, zi = 0;
  for (let i = 0; i <= N; i++) for (let j = 0; j < N; j++) {
    o.position.set(node(i), 0.02, node(j) + CELL / 2); o.rotation.set(0, 0, 0); o.updateMatrix(); segs.setMatrixAt(si++, o.matrix);
    o.position.set(node(j) + CELL / 2, 0.02, node(i)); o.rotation.set(0, Math.PI / 2, 0); o.updateMatrix(); segs.setMatrixAt(si++, o.matrix);
  }
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      o.position.set(node(i) + dx * (ROAD / 2 + 2), 0.021, node(j) + dz * (ROAD / 2 + 2));
      o.rotation.set(0, dx ? Math.PI / 2 : 0, 0); o.updateMatrix(); zebras.setMatrixAt(zi++, o.matrix);
    }
  }
  scene.add(segs, zebras);
  const edgeGeo = new T.PlaneGeometry(0.16, BLOCK - 2); edgeGeo.rotateX(-Math.PI / 2);
  const edges = new T.InstancedMesh(edgeGeo, new T.MeshBasicMaterial({ color: 0xdedede, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), (N + 1) * N * 4);
  let ei = 0;
  for (let i = 0; i <= N; i++) for (let j = 0; j < N; j++) for (const s of [-1, 1]) {
    o.position.set(node(i) + s * (ROAD / 2 - 0.7), 0.02, node(j) + CELL / 2); o.rotation.set(0, 0, 0); o.updateMatrix(); edges.setMatrixAt(ei++, o.matrix);
    o.position.set(node(j) + CELL / 2, 0.02, node(i) + s * (ROAD / 2 - 0.7)); o.rotation.set(0, Math.PI / 2, 0); o.updateMatrix(); edges.setMatrixAt(ei++, o.matrix);
  }
  scene.add(edges);
}
// traffic lights at every inner junction (traffic actually obeys them)
const lightEW = new T.MeshBasicMaterial({ color: 0x00ff55 }), lightNS = new T.MeshBasicMaterial({ color: 0xff2020 });
let lightPhase = 0;
{
  const spots = [];
  for (let i = 1; i < N; i++) for (let j = 1; j < N; j++) for (const [sx, sz] of [[1, 1], [-1, -1]]) spots.push([node(i) + sx * (ROAD / 2 + 0.6), node(j) + sz * (ROAD / 2 + 0.6), sx]);
  const poleGeo = new T.CylinderGeometry(0.1, 0.12, 5.6, 6); poleGeo.translate(0, 2.8 + 0.3, 0);
  const n = spots.length;
  const poles = new T.InstancedMesh(poleGeo, M(0x2a2d31, { metalness: 0.5, roughness: 0.5 }), n);
  const armX = new T.InstancedMesh(new T.BoxGeometry(4.2, 0.12, 0.12).translate(-2.1, 5.7, 0), M(0x2a2d31), n);
  const armZ = new T.InstancedMesh(new T.BoxGeometry(0.12, 0.12, 4.2).translate(0, 5.7, -2.1), M(0x2a2d31), n);
  const houseX = new T.InstancedMesh(new T.BoxGeometry(0.35, 1.0, 0.35).translate(-4, 5.2, 0), M(0x16181b), n);
  const houseZ = new T.InstancedMesh(new T.BoxGeometry(0.35, 1.0, 0.35).translate(0, 5.2, -4), M(0x16181b), n);
  const lampX = new T.InstancedMesh(new T.BoxGeometry(0.38, 0.28, 0.38).translate(-4, 5.35, 0), lightNS, n);
  const lampZ = new T.InstancedMesh(new T.BoxGeometry(0.38, 0.28, 0.38).translate(0, 5.35, -4), lightEW, n);
  const o = new T.Object3D();
  spots.forEach(([x, z, sx], i) => { o.position.set(x, 0, z); o.rotation.set(0, sx > 0 ? 0 : Math.PI, 0); o.updateMatrix(); for (const m of [poles, armX, armZ, houseX, houseZ, lampX, lampZ]) m.setMatrixAt(i, o.matrix); });
  poles.castShadow = true; scene.add(poles, armX, armZ, houseX, houseZ, lampX, lampZ);
}
function axisGreen(ew) { const t = lightPhase % 16; return ew ? t < 7 : t >= 8 && t < 15; }
const greenLeft = (ew) => { const t = lightPhase % 16; return ew ? 7 - t : 15 - t; };
function updateLights(dt) {
  lightPhase += dt; const t = lightPhase % 16;
  lightEW.color.setHex(t < 7 ? 0x00ff55 : t < 8 ? 0xffb000 : 0xff2020);
  lightNS.color.setHex(t >= 8 && t < 15 ? 0x00ff55 : t >= 15 ? 0xffb000 : 0xff2020);
}

// street lamps (instanced) + fake light pools
const lampBulbMat = new T.MeshBasicMaterial({ color: 0x777777 });
const lampGlowMat = new T.MeshBasicMaterial({ map: glowTex, color: 0xffc878, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false });
{
  const n = lampSpots.length;
  const poleGeo = new T.CylinderGeometry(0.08, 0.13, 7, 6); poleGeo.translate(0, 3.5, 0);
  const armGeo = new T.BoxGeometry(0.1, 0.1, 1.8); armGeo.translate(0, 7, 0.8);
  const bulbGeo = new T.BoxGeometry(0.45, 0.14, 0.7); bulbGeo.translate(0, 6.9, 1.6);
  const poolGeo = new T.PlaneGeometry(10, 10); poolGeo.rotateX(-Math.PI / 2); poolGeo.translate(0, 0.04, 2.6);
  const poles = new T.InstancedMesh(poleGeo, M(0x2c3036, { metalness: 0.6, roughness: 0.4 }), n);
  const arms = new T.InstancedMesh(armGeo, M(0x2c3036, { metalness: 0.6, roughness: 0.4 }), n);
  const bulbs = new T.InstancedMesh(bulbGeo, lampBulbMat, n);
  const pools = new T.InstancedMesh(poolGeo, lampGlowMat, n);
  const o = new T.Object3D();
  lampSpots.forEach((l, i) => {
    o.position.set(l.x, 0.3, l.z); o.rotation.set(0, Math.atan2(l.nx, l.nz), 0); o.updateMatrix();
    poles.setMatrixAt(i, o.matrix); arms.setMatrixAt(i, o.matrix); bulbs.setMatrixAt(i, o.matrix);
    o.position.y = 0; o.updateMatrix(); pools.setMatrixAt(i, o.matrix);
  });
  poles.castShadow = true; scene.add(poles, arms, bulbs, pools);
}

// trees (instanced)
function buildTrees() {
  const n = treeSpots.length;
  const trunkGeo = new T.CylinderGeometry(0.16, 0.24, 3, 6); trunkGeo.translate(0, 1.5, 0);
  const crownGeo = new T.IcosahedronGeometry(1.9, 1); crownGeo.translate(0, 4.2, 0);
  const trunks = new T.InstancedMesh(trunkGeo, M(0x5a3d26), n);
  const crowns = new T.InstancedMesh(crownGeo, new T.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), n);
  const o = new T.Object3D(), c = new T.Color();
  treeSpots.forEach(([x, z, s = 1], i) => {
    o.position.set(x, groundY(x, z), z); o.rotation.set(0, srand() * 6, 0); o.scale.setScalar(s * sr(0.8, 1.25)); o.updateMatrix();
    trunks.setMatrixAt(i, o.matrix); crowns.setMatrixAt(i, o.matrix);
    c.setHSL(sr(0.22, 0.32), sr(0.35, 0.55), sr(0.22, 0.33)); crowns.setColorAt(i, c);
  });
  trunks.castShadow = crowns.castShadow = true; crowns.receiveShadow = true;
  scene.add(trunks, crowns);
}
function buildSpecial(type, x0, z0) {
  const cx = x0 + BLOCK / 2, cz = z0 + BLOCK / 2;
  if (type === 'park' || type === 'park2') {
    const g = new T.Mesh(new T.PlaneGeometry(BLOCK - 6, BLOCK - 6), new T.MeshStandardMaterial({ map: parkGrassTex, roughness: 1 }));
    g.rotation.x = -Math.PI / 2; g.position.set(cx, 0.31, cz); g.receiveShadow = true; scene.add(g);
    mapRects.push({ x: x0 + 3, z: z0 + 3, w: BLOCK - 6, d: BLOCK - 6, c: '#3f7a3b' });
    const path = M(0xcbb98f, { roughness: 1 });
    box(scene, BLOCK - 6, 0.04, 3, path, cx, 0.33, cz, false); box(scene, 3, 0.04, BLOCK - 6, path, cx, 0.33, cz, false);
    if (type === 'park') {
      const pond = new T.Mesh(new T.CircleGeometry(8, 28), waterMat); pond.rotation.x = -Math.PI / 2; pond.position.set(cx + 13, 0.34, cz - 13); scene.add(pond);
      mapRects.push({ x: cx + 6, z: cz - 20, w: 14, d: 14, c: '#3f7fb5' });
      // fountain
      const f = new T.Mesh(new T.CylinderGeometry(3, 3.4, 0.8, 20), M(0xd9d4c7)); f.position.set(cx, 0.7, cz); f.castShadow = true; scene.add(f);
      addCollider(cx, cz, 6, 6, 1.1);
    }
    for (let i = 0; i < 26; i++) {
      const tx = x0 + sr(5, BLOCK - 5), tz = z0 + sr(5, BLOCK - 5);
      if (Math.abs(tx - cx) < 3 || Math.abs(tz - cz) < 3) continue;
      if (type === 'park' && Math.hypot(tx - cx - 13, tz - cz + 13) < 10) continue;
      treeSpots.push([tx, tz, sr(1, 1.5)]);
    }
    for (const [bxp, bzp] of [[-6, 4], [6, -4], [4, 7]]) box(scene, 2.2, 0.5, 0.7, M(0x6b4a2b), cx + bxp, 0.6, cz + bzp);
  } else if (type === 'villa') {
    const wallM = M(0xe9e1d2);
    // perimeter wall with a gate on the north side
    box(scene, 22, 1.8, 0.5, wallM, x0 + 16, 1.2, z0 + 5); addCollider(x0 + 16, z0 + 5, 22, 0.5, 2.1);
    box(scene, 18, 1.8, 0.5, wallM, x0 + 46, 1.2, z0 + 5); addCollider(x0 + 46, z0 + 5, 18, 0.5, 2.1);
    box(scene, 0.5, 1.8, 50, wallM, x0 + 5, 1.2, z0 + 30); addCollider(x0 + 5, z0 + 30, 0.5, 50, 2.1);
    box(scene, 0.5, 1.8, 50, wallM, x0 + 55, 1.2, z0 + 30); addCollider(x0 + 55, z0 + 30, 0.5, 50, 2.1);
    box(scene, 50, 1.8, 0.5, wallM, x0 + 30, 1.2, z0 + 55); addCollider(x0 + 30, z0 + 55, 50, 0.5, 2.1);
    const lawn = new T.Mesh(new T.PlaneGeometry(49, 49), new T.MeshStandardMaterial({ map: parkGrassTex, roughness: 1 }));
    lawn.rotation.x = -Math.PI / 2; lawn.position.set(cx, 0.31, cz); lawn.receiveShadow = true; scene.add(lawn);
    mapRects.push({ x: x0 + 5, z: z0 + 5, w: 50, d: 50, c: '#3f7a3b' });
    box(scene, 8, 0.05, 30, M(0x9c9488), x0 + 32, 0.33, z0 + 20, false); // driveway
    // house: two stacked white volumes with glass band
    const white = M(0xf4f2ee, { roughness: 0.6 }), glass = M(0x1d2a36, { metalness: 0.8, roughness: 0.08 });
    box(scene, 30, 4, 13, white, x0 + 28, 2.3, z0 + 45); box(scene, 30.2, 2, 13.2, glass, x0 + 28, 2.3, z0 + 45);
    box(scene, 22, 3.6, 12, white, x0 + 24, 6.1, z0 + 46); box(scene, 22.2, 1.8, 12.2, glass, x0 + 24, 6.2, z0 + 46);
    box(scene, 25, 0.35, 15, M(0x2d2f33), x0 + 24, 8.1, z0 + 46);
    addCollider(x0 + 28, z0 + 45, 30, 13, 8.3, '#d8d2c6');
    // pool
    const pool = new T.Mesh(new T.PlaneGeometry(14, 7), new T.MeshStandardMaterial({ color: 0x35c3e0, roughness: 0.05, metalness: 0.2, emissive: 0x0a4a5a, emissiveIntensity: 0.6 }));
    pool.rotation.x = -Math.PI / 2; pool.position.set(x0 + 18, 0.34, z0 + 28); scene.add(pool);
    box(scene, 15.2, 0.12, 8.2, M(0xe0d8c8), x0 + 18, 0.3, z0 + 28, false);
    mapRects.push({ x: x0 + 11, z: z0 + 24.5, w: 14, d: 7, c: '#35c3e0' });
    for (const [px, pz] of [[9, 10], [9, 22], [9, 36], [52, 12], [52, 30], [27, 22]]) addPalm(x0 + px, z0 + pz, sr(7, 10));
    addSign('YARWISH', '#1b1d22', '#ffb547', x0 + 30, 2.6, z0 + 4.7, 4, 1, Math.PI, true);
  } else if (type === 'police') {
    addBuilding(cx, cz + 6, 40, 30, 14, 4);
    box(scene, 40.4, 1.2, 30.4, M(0x1f4fa8, { roughness: 0.5 }), cx, 4.2, cz + 6);
    addSign('POLICE', '#1f4fa8', '#ffffff', cx, 10, cz - 9.1, 14, 3.2, Math.PI, true);
    box(scene, 12, 0.4, 3.2, M(0xcfd6df), cx, 0.5, cz - 10.6); box(scene, 10, 0.4, 2, M(0xcfd6df), cx, 0.9, cz - 10.1);   // steps
    box(scene, 9, 0.35, 4.2, M(0x1f4fa8), cx, 4.6, cz - 11); for (const sx of [-4, 4]) box(scene, 0.4, 4.4, 0.4, M(0xe8ecf1), cx + sx, 2.5, cz - 12.6);
    box(scene, 3.2, 3.2, 0.12, M(0x121a24, { metalness: 0.9, roughness: 0.06 }), cx, 1.9, cz - 9.05, false);
    for (const sx of [-17, 17]) { box(scene, 0.12, 9, 0.12, M(0xd0d4da, { metalness: 0.8 }), cx + sx, 4.8, cz - 12); box(scene, 2.2, 1.3, 0.04, M(sx < 0 ? 0x1f4fa8 : 0xffffff), cx + sx + 1.15, 8.6, cz - 12, false); }
    box(scene, 40.6, 0.25, 0.3, new T.MeshBasicMaterial({ color: 0x3b7bff }), cx, 13.8, cz - 9.05, false); box(scene, 40.6, 0.25, 0.3, new T.MeshBasicMaterial({ color: 0xff3b3b }), cx, 13.4, cz - 9.05, false);
    for (let i = 0; i < 6; i++) box(scene, 0.25, 0.9, 0.25, M(i % 2 ? 0xffffff : 0xd62828), cx - 14 + i * 1.6, 0.75, cz - 22, false);
  } else if (type === 'hospital') {
    addBuilding(cx, cz + 4, 42, 34, 24, 4);
    addSign('+ HOSPITAL', '#ffffff', '#d62828', cx, 18, cz - 13.1, 18, 4, Math.PI, true);
    box(scene, 4, 3.2, 0.12, M(0x121a24, { metalness: 0.9, roughness: 0.06 }), cx, 1.9, cz - 13.05, false); box(scene, 4.6, 0.25, 0.2, M(0xd62828), cx, 3.6, cz - 13.1, false);
    for (const sx of [-6, 6]) box(scene, 0.45, 4.3, 0.45, M(0xf2f2f2), cx + sx, 2.45, cz - 17.5);
    box(scene, 6, 0.06, 1.2, new T.MeshBasicMaterial({ color: 0xffffff }), cx, 21 + 0.35, cz + 4, false); box(scene, 1.2, 0.06, 6, new T.MeshBasicMaterial({ color: 0xffffff }), cx, 21 + 0.35, cz + 4, false); // roof cross / helipad
    const hp = new T.Mesh(new T.CylinderGeometry(7, 7, 0.2, 28), M(0x2f3a44)); hp.position.set(cx, 24.4, cz + 4); scene.add(hp);
    box(scene, 1.2, 0.05, 5, new T.MeshBasicMaterial({ color: 0xffffff }), cx - 1.6, 24.55, cz + 4, false); box(scene, 1.2, 0.05, 5, new T.MeshBasicMaterial({ color: 0xffffff }), cx + 1.6, 24.55, cz + 4, false); box(scene, 2.2, 0.05, 1, new T.MeshBasicMaterial({ color: 0xffffff }), cx, 24.55, cz + 4, false);
    for (let i = 0; i < 3; i++) box(scene, 2.6, 0.05, 5, new T.MeshBasicMaterial({ color: 0xffffff }), cx - 16 + i * 3.6, 0.36, cz - 22.5, false);
    box(scene, 14, 0.3, 6, M(0xd62828), cx, 4.5, cz - 15, false);
  } else if (type === 'garage') {
    const corr = tex(solidTex('#6e737a', 600, 0.2, 128, (x, s) => { for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? 'rgba(0,0,0,.18)' : 'rgba(255,255,255,.08)'; x.fillRect(i * 8, 0, 8, s); } }), 6, 2);
    const wh = new T.Mesh(new T.BoxGeometry(30, 11, 34), new T.MeshStandardMaterial({ map: corr, roughness: 0.6, metalness: 0.4 }));
    wh.position.set(cx + 6, 5.8, cz); wh.castShadow = wh.receiveShadow = true; scene.add(wh); blockers.push(wh);
    addCollider(cx + 6, cz, 30, 34, 11.3, '#2b3139');
    box(scene, 0.3, 7, 12, M(0x2c2f34, { metalness: 0.5 }), cx - 9.1, 3.8, cz);
    addSign("JARVIS' GARAGE", '#111', '#5fdc7a', cx - 9.3, 9, cz, 14, 2.2, -Math.PI / 2, true);
    box(scene, 18, 0.04, 14, concreteMatShared(), cx - 16, 0.33, cz, false);
  } else if (type === 'tower') {
    const m = addBuilding(cx, cz, 30, 30, 168, 5);
    box(scene, 22, 14, 22, M(0x10151c, { metalness: 0.8, roughness: 0.2 }), cx, 168 + 7.3, cz);
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      addSign('DSAT', 'rgba(0,0,0,0)', '#ffb547', cx + Math.sin(a) * 11.2, 175, cz + Math.cos(a) * 11.2, 18, 4.5, a, true);
    }
    const spire = new T.Mesh(new T.CylinderGeometry(0.3, 1.2, 26, 8), M(0xb0b6bd, { metalness: 0.9, roughness: 0.2 })); spire.position.set(cx, 195, cz); scene.add(spire);
    const b = new T.Mesh(UNIT_BOX, blinkMat); b.scale.setScalar(1); b.position.set(cx, 208.5, cz); scene.add(b);
    void m;
  }
}
function concreteMatShared() { return M(0x8d9096, { roughness: 0.95 }); }
buildTrees();

// beach palms, pier, ferris wheel, docks, hills, boats
for (let x = node(0) + 10; x < node(N) - 10; x += sr(18, 34)) if (Math.abs(x - PIER.x) > 10 && x < DOCK.x0 - 4) addPalm(x, HALF + ROAD / 2 + sr(3, 8), sr(7, 11));
{
  const deck = new T.Mesh(new T.BoxGeometry(PIER.hw * 2, 0.5, PIER.z1 - PIER.z0 - 12), new T.MeshStandardMaterial({ map: woodTex, roughness: 0.9 }));
  deck.position.set(PIER.x, PIER.y - 0.25, (PIER.z0 + 12 + PIER.z1) / 2); deck.receiveShadow = deck.castShadow = true; scene.add(deck);
  const ramp = new T.Mesh(new T.BoxGeometry(PIER.hw * 2, 0.4, 12.2), deck.material); ramp.position.set(PIER.x, 0.45, PIER.z0 + 6); ramp.rotation.x = -Math.atan2(0.7, 12); scene.add(ramp);
  mapRects.push({ x: PIER.x - PIER.hw, z: PIER.z0, w: PIER.hw * 2, d: PIER.z1 - PIER.z0, c: '#8a6a46' });
  for (let z = PIER.z0 + 16; z < PIER.z1; z += 8) for (const s of [-1, 1]) {
    const p = new T.Mesh(new T.CylinderGeometry(0.25, 0.25, 5, 6), M(0x5c4630)); p.position.set(PIER.x + s * (PIER.hw - 0.3), -1.6, z); scene.add(p);
    box(scene, 0.15, 1.1, 8, M(0x6b5238), PIER.x + s * (PIER.hw - 0.1), PIER.y + 0.55, z - 4);
  }
}
const ferris = new T.Group(); const ferrisCabins = [];
const ferrisLightMat = new T.MeshBasicMaterial({ color: 0x444444 });
{
  const fz = PIER.z1 - 16, fy = 22;
  ferris.position.set(PIER.x, fy, fz); scene.add(ferris);
  const steel = M(0xe8e8ea, { metalness: 0.6, roughness: 0.35 });
  for (const s of [-1.6, 1.6]) {
    const ring = new T.Mesh(new T.TorusGeometry(18, 0.3, 6, 64), steel); ring.position.z = s; ferris.add(ring);
    const lights = new T.Mesh(new T.TorusGeometry(18.4, 0.12, 4, 64), ferrisLightMat); lights.position.z = s; ferris.add(lights);
  }
  for (let i = 0; i < 16; i++) { const sp = box(ferris, 0.2, 36, 0.2, steel, 0, 0, 0, false); sp.rotation.z = (i / 16) * Math.PI; }
  const hub = new T.Mesh(new T.CylinderGeometry(1.2, 1.2, 4.2, 12), steel); hub.rotation.x = Math.PI / 2; ferris.add(hub);
  const cabCols = [0xe74c3c, 0xf1c40f, 0x3498db, 0x2ecc71, 0x9b59b6, 0xe67e22];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2; const c = new T.Group(); c.position.set(Math.cos(a) * 18, Math.sin(a) * 18, 0);
    box(c, 2.2, 2, 2.4, M(cabCols[i % 6]), 0, -1.6, 0); box(c, 0.1, 1, 0.1, steel, 0, -0.4, 0); ferris.add(c); ferrisCabins.push(c);
  }
  for (const s of [-3, 3]) for (const lx of [-8, 8]) {
    const leg = box(scene, 0.7, 25, 0.7, steel, PIER.x + lx * 0.55, fy / 2 + 0.6, fz + s); leg.rotation.z = lx > 0 ? 0.33 : -0.33;
  }
}
{
  const pad = new T.Mesh(new T.BoxGeometry(DOCK.x1 - DOCK.x0, 3, DOCK.z1 - DOCK.z0), new T.MeshStandardMaterial({ map: concreteTex, roughness: 0.95 }));
  pad.position.set((DOCK.x0 + DOCK.x1) / 2, DOCK.y - 1.5, (DOCK.z0 + DOCK.z1) / 2); pad.receiveShadow = true; scene.add(pad);
  mapRects.push({ x: DOCK.x0, z: DOCK.z0, w: DOCK.x1 - DOCK.x0, d: DOCK.z1 - DOCK.z0, c: '#6f747b' });
  const cc = [0xc0392b, 0x2471a3, 0x1e8449, 0xd68910, 0x7d3c98, 0x566573];
  for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) {
    const x = DOCK.x0 + 22 + k * 14, z = DOCK.z0 + 30 + r * 12; const stack = 1 + ((srand() * 3) | 0);
    for (let s = 0; s < stack; s++) box(scene, 12, 2.6, 2.6 * 2, M(pick(cc), { roughness: 0.7, metalness: 0.3 }), x, DOCK.y + 1.3 + s * 2.6, z);
    addCollider(x, z, 12, 5.2, DOCK.y + stack * 2.6, '#7b5d4a');
  }
  const crane = M(0xf1c40f, { metalness: 0.4, roughness: 0.5 });
  const kx = DOCK.x1 - 10, kz = DOCK.z1 - 8;
  for (const [a, b] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) box(scene, 0.8, 30, 0.8, crane, kx + a, DOCK.y + 15, kz + b);
  box(scene, 9, 3, 40, crane, kx, DOCK.y + 30, kz + 8);
  addCollider(kx, kz, 9, 9, 31);
}
{
  const hillMat = new T.MeshStandardMaterial({ color: 0x5f7347, roughness: 1, flatShading: true });
  const rockMat = new T.MeshStandardMaterial({ color: 0x7a7266, roughness: 1, flatShading: true });
  for (let i = 0; i < 16; i++) {
    const a = Math.PI + (i / 15) * Math.PI + sr(-0.05, 0.05); const r = sr(560, 760);
    const h = new T.Mesh(new T.IcosahedronGeometry(1, 1), i % 3 ? hillMat : rockMat);
    h.scale.set(sr(120, 220), sr(60, 150), sr(100, 160)); h.position.set(Math.cos(a) * r, -10, Math.sin(a) * r * 0.9 - 40); if (Math.hypot(h.position.x, h.position.z + 480) < 420 || Math.abs(h.position.x + 560) < 320 || (h.position.x + h.scale.x > 295 && h.position.x - h.scale.x < 525 && h.position.z + h.scale.z > -305 && h.position.z - h.scale.z < -105)) continue; scene.add(h); addHill(h);
  }
}
const boats = [];
for (let i = 0; i < 3; i++) {
  const b = new T.Group(); box(b, 3.2, 1.4, 10, M(0xf5f5f5, { roughness: 0.4 }), 0, 0.4, 0); box(b, 2.4, 1.4, 4, M(0x2a3b4f, { metalness: 0.6, roughness: 0.2 }), 0, 1.6, -0.5);
  b.position.set(PIER.x + (i - 1) * 70 + 30, 0, SHORE + 60 + i * 35); b.rotation.y = sr(0, 6); scene.add(b); boats.push(b);
}

/* ================= characters ================= */
const animated = new Set();
const hitMat = new T.MeshBasicMaterial({ visible: false });
const tintCache = {};
function tinted(mat, color, amt) {
  const key = mat.uuid + '|' + color + '|' + amt;
  if (!tintCache[key]) { const m = mat.clone(); m.color = new T.Color(0xffffff).lerp(new T.Color(color), amt); m.roughness = 0.75; m.metalness = 0.05; tintCache[key] = m; }
  return tintCache[key];
}
const _awp = new T.Vector3();
var WORK_READY = false;
function wantWork(p, kind) { p.workKind = kind; if (WORK_READY) setWork(p, kind); }
function jobKind(job) { return /builder/.test(job) ? 'hammer' : /guard/.test(job) ? 'guard' : /sweeper/.test(job) ? 'sweep' : /fisher/.test(job) ? 'fish' : /dispatcher/.test(job) ? 'phone' : /newspaper/.test(job) ? 'talk' : /chaiwala/.test(job) ? 'pour' : 'counter'; }
let LOD_FAR = 85;
const personMats = {};
const personMat = (key, make) => personMats[key] || (personMats[key] = make());
function skinRatio(hex) { const c = new T.Color(hex), b = new T.Color(0xf1c9a5); return new T.Color(Math.min(1, (c.r / b.r) * 1.08), Math.min(1, (c.g / b.g) * 1.08), Math.min(1, (c.b / b.b) * 1.08)); }
function femPick(hex) { const hsl = {}; new T.Color(hex || 0).getHSL(hsl); if (hsl.l > 0.85) return 'white'; if (hsl.l < 0.12) return 'black'; if (hsl.h > 0.5 && hsl.h < 0.75) return 'blue'; if (hsl.h > 0.8 || hsl.h < 0.03) return 'pink'; return 'yellow'; }
function makeHuman(o) {
  if (!HUMAN) return makeBoxHuman(o);
  const RBD = rbPick(o), kind = RBD ? 'rb' : PEOPLE && !o.soldier ? (o.hairStyle === 'long' || o.dress ? 'fem' : 'male') : 'sol';
  const D = RBD || (kind === 'sol' ? null : PEOPLE[kind]);
  const g = new T.Group();
  const model = ADD.SkeletonUtils.clone(D ? D.scene : HUMAN.scene); g.add(model); if (RBD) g.userData.rbKey = Object.keys(RBX.ready).find((k) => RBX.ready[k] === RBD);
  if (D) model.scale.setScalar(D.scale); else model.rotation.y = MODEL_YAW;
  const beard = o.beard != null ? o.beard : Math.random() < 0.3, capCol = o.cap || (o.cop ? (o.visor || o.shirt) : (o.hair || 0x15110e));
  const tintGray = (m, mn, hex) => { m.material = personMat(mn + '|' + (hex | 0), () => { const x = m.material.clone(); x.map = D.gray[mn] || x.map; x.color = new T.Color(hex); return x; }); };
  model.traverse((m) => {
    if (!m.isMesh) return;
    m.receiveShadow = false; m.raycast = () => {};
    if (!D) { m.castShadow = true; m.material = /visor/i.test(m.name) ? tinted(m.material, o.visor || 0x222222, 0.6) : tinted(m.material, o.shirt, o.tint == null ? 0.5 : o.tint); return; }
    const mn = m.material.name; m.castShadow = /Outfit_Top|Ch03|body/.test(mn); if (RBD) return;
    if (kind === 'fem') { const v = femPick(o.shirt); m.material = personMat('fem|' + v, () => { const x = m.material.clone(); if (D.variants[v]) x.map = D.variants[v]; return x; }); return; }
    if (/Teeth/.test(mn)) { m.visible = false; return; }
    if (/Beard/.test(mn)) { m.visible = beard; m.material = personMat('beard|' + (o.hair | 0), () => { const x = m.material.clone(); x.color = new T.Color(o.hair || 0x15110e); return x; }); return; }
    if (/Headwear/.test(mn)) { m.visible = o.hairStyle !== 'bald' || o.cop; tintGray(m, mn, capCol); return; }
    if (/Outfit_Top/.test(mn)) tintGray(m, mn, o.shirt || 0x888888);
    else if (/Outfit_Bottom/.test(mn)) tintGray(m, mn, o.pants || 0x23262d);
    else if (/Footwear/.test(mn)) tintGray(m, mn, o.shoes || 0x222222);
    else if (/Skin|Body/.test(mn)) m.material = personMat('skin|' + mn + '|' + (o.skin | 0), () => { const x = m.material.clone(); x.color = skinRatio(o.skin || 0xe2ae8b); return x; });
  });
  const mixer = new T.AnimationMixer(model); const acts = {};
  for (const c of D ? D.clips : HUMAN.clips) acts[c.name] = mixer.clipAction(c);
  for (const n of ['Idle', 'Walk', 'Run']) if (acts[n]) { acts[n].play(); acts[n].setEffectiveWeight(n === 'Idle' ? 1 : 0); }
  if (acts.Idle) acts.Idle.time = Math.random() * 3;
  mixer.update(0);
  g.userData.anim = { mixer, acts, w: { Idle: 1, Walk: 0, Run: 0 }, tgt: 'Idle', frozen: false };
  g.userData.model = model;
  { const all = [], detail = []; model.traverse((m) => { if (m.isMesh) { m.userData.v0 = m.visible; all.push(m); if (/Eye|Beard|Teeth/.test(m.material.name)) detail.push(m); } }); g.userData.lod = { all, detail, lv: 0 }; }
  const hb = new T.Mesh(UNIT_BOX, hitMat); hb.scale.set(0.6, 1.8, 0.5); hb.position.y = 0.9; g.add(hb);
  if (o.scale) g.scale.setScalar(o.scale);
  animated.add(g);
  return g;
}
// point a bone (an arm, a forearm…) along a world direction — used for the traffic police hand signals
const _lv1 = new T.Vector3(), _lv2 = new T.Vector3(), _lq1 = new T.Quaternion(), _lq2 = new T.Quaternion(), _lq3 = new T.Quaternion();
function aimBone(bone, dir) {
  const child = bone && bone.children.find((c) => c.isBone); if (!child) return;
  bone.updateMatrixWorld(true); const a = bone.getWorldPosition(_lv1), b = child.getWorldPosition(_lv2).sub(a).normalize();
  _lq1.setFromUnitVectors(b, dir); bone.getWorldQuaternion(_lq2); bone.parent.getWorldQuaternion(_lq3);
  bone.quaternion.copy(_lq3.invert().multiply(_lq1.multiply(_lq2))); bone.updateMatrixWorld(true);
}
function updateAnimated(dt) {
  const cx = camera.position.x, cz = camera.position.z, eye = khirki && khirki.focus;
  for (const g of animated) {
    if (!g.parent) { if (!g.userData.keep) animated.delete(g); continue; }
    const a = g.userData.anim; if (a.frozen || !g.userData.model.visible) continue;
    const wp = g.parent === scene ? g.position : g.getWorldPosition(_awp);
    let d2 = (wp.x - cx) * (wp.x - cx) + (wp.z - cz) * (wp.z - cz); if (eye) d2 = Math.min(d2, (wp.x - eye.x) * (wp.x - eye.x) + (wp.z - eye.z) * (wp.z - eye.z));
    const L = g.userData.lod;
    if (L) { const lv = d2 > LOD_FAR * LOD_FAR ? 2 : d2 > 25 * 25 ? 1 : 0; if (lv !== L.lv) { L.lv = lv; for (const m of L.all) m.visible = lv < 2 && m.userData.v0; for (const m of L.detail) m.visible = lv === 0 && m.userData.v0; } if (lv === 2) continue; }
    if (d2 > 110 * 110) continue;
    a.acc = (a.acc || 0) + dt; const step = d2 > 45 * 45 ? 0.12 : d2 > 20 * 20 ? 0.06 : 0; if (a.acc < step) continue; const adt = a.acc; a.acc = 0;
    const k = Math.min(1, adt * 8);
    for (const n of ['Idle', 'Walk', 'Run']) { const t = n === a.tgt ? 1 : 0; a.w[n] += (t - a.w[n]) * k; if (a.acts[n]) a.acts[n].setEffectiveWeight(a.w[n]); }
    a.mixer.update(adt);
    if (g.userData.pose && d2 < 45 * 45) g.userData.pose(g.userData.model, adt);
  }
}
function makeBoxHuman(o) {
  const g = new T.Group(); const body = new T.Group(); g.add(body);
  const skin = M(o.skin), shirt = M(o.shirt), pants = M(o.pants), hairM = M(o.hair, { roughness: 0.95 }), shoe = M(o.shoes || 0x222222);
  box(body, 0.46, 0.6, 0.26, shirt, 0, 1.27, 0);
  box(body, 0.48, 0.15, 0.28, pants, 0, 0.98, 0);
  if (o.dress) box(body, 0.56, 0.52, 0.36, shirt, 0, 0.78, 0);
  box(body, 0.12, 0.1, 0.12, skin, 0, 1.6, 0);
  box(body, 0.24, 0.27, 0.25, skin, 0, 1.76, 0);
  const eye = M(0x111111);
  box(body, 0.04, 0.035, 0.02, eye, 0.055, 1.78, 0.126, false); box(body, 0.04, 0.035, 0.02, eye, -0.055, 1.78, 0.126, false);
  if (o.hairStyle !== 'bald') { box(body, 0.26, 0.09, 0.27, hairM, 0, 1.92, 0); box(body, 0.26, 0.2, 0.06, hairM, 0, 1.8, -0.11); }
  if (o.hairStyle === 'long') box(body, 0.29, 0.5, 0.08, hairM, 0, 1.62, -0.14);
  if (o.beard) box(body, 0.22, 0.09, 0.05, hairM, 0, 1.665, 0.115, false);
  if (o.glasses) box(body, 0.23, 0.05, 0.03, M(0x050505, { metalness: 0.8, roughness: 0.2 }), 0, 1.785, 0.135, false);
  if (o.tie) { box(body, 0.07, 0.42, 0.02, M(o.tie), 0, 1.3, 0.135, false); box(body, 0.18, 0.07, 0.02, M(0xffffff), 0, 1.54, 0.132, false); }
  if (o.cap) box(body, 0.28, 0.08, 0.36, M(o.cap), 0, 1.95, 0.04);
  function limb(x, y, len, w, mat, endMat, endLong) {
    const p = new T.Group(); p.position.set(x, y, 0); body.add(p);
    box(p, w, len, w, mat, 0, -len / 2, 0); box(p, w * 0.95, 0.11, endLong ? w * 1.6 : w * 0.9, endMat, 0, -len - 0.03, endLong ? 0.06 : 0);
    return p;
  }
  const sleeve = o.sleeve === 'short' ? skin : shirt;
  const armL = limb(0.31, 1.54, 0.56, 0.12, sleeve, skin), armR = limb(-0.31, 1.54, 0.56, 0.12, sleeve, skin);
  const legL = limb(0.12, 0.93, 0.84, 0.17, o.dress ? skin : pants, shoe, true), legR = limb(-0.12, 0.93, 0.84, 0.17, o.dress ? skin : pants, shoe, true);
  g.userData.parts = { body, armL, armR, legL, legR };
  g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  if (o.scale) g.scale.setScalar(o.scale);
  return g;
}
function animateHuman(g, phase, amt, aim) {
  if (g.userData.anim) { const a = g.userData.anim; a.frozen = false; a.tgt = amt > 0.8 ? 'Run' : amt > 0.05 ? 'Walk' : 'Idle'; if (a.acts.Walk) a.acts.Walk.timeScale = amt > 0.58 ? 1.45 : 1.05; return; }
  const p = g.userData.parts; const s = Math.sin(phase);
  p.legL.rotation.x = s * 0.75 * amt; p.legR.rotation.x = -s * 0.75 * amt;
  p.armL.rotation.x = -s * 0.6 * amt; p.armR.rotation.x = aim ? -1.5 : s * 0.6 * amt;
  p.armL.rotation.z = 0; p.armR.rotation.z = 0;
  p.body.position.y = Math.abs(s) * 0.05 * amt;
}
function seatHuman(g) {
  if (g.userData.model) { g.userData.model.visible = false; return; }
  const p = g.userData.parts;
  p.legL.rotation.x = p.legR.rotation.x = -1.45; p.armL.rotation.x = p.armR.rotation.x = -1.0; p.body.position.y = 0;
}

const CHARS = {
  daniyal: { key: 'daniyal', name: 'DANIYAL', role: 'THE HUSTLER', color: '#4fb3ff', letter: 'D',
    look: { tint: 0.62, visor: 0x0b0b0b, skin: 0xc08559, shirt: 0x2b3442, pants: 0x1c1f26, hair: 0x15110e, shoes: 0x0e0e0e, beard: false },
    spawn: [node(3) - ROAD / 2 - 3, blockMin(5) + 30], car: ['sport', 0xe63232, node(3) - 5.3, blockMin(5) + 22, 0] },
  jarvis: { key: 'jarvis', name: 'JARVIS', role: 'THE STRATEGIST', color: '#5fdc7a', letter: 'J',
    look: { tint: 0.6, visor: 0x101010, skin: 0x8a5a3c, shirt: 0x2f7d4f, pants: 0x3a4250, hair: 0x0c0c0c, shoes: 0xf2f2f2, hairStyle: 'short', beard: false },
    spawn: [blockMin(7) + 3, blockMin(4) + 22], car: ['suv', 0x14161a, node(7) + 5, blockMin(4) + 14, 0] },
  yarwish: { key: 'yarwish', name: 'YARWISH', role: 'THE FAMILY MAN', color: '#ffb547', letter: 'Y',
    look: { tint: 0.62, visor: 0x3a2a1c, skin: 0xd59d77, shirt: 0x8c3b2a, pants: 0x4a4f3a, hair: 0x5d5a57, shoes: 0x3a2a1c, beard: true, sleeve: 'short' },
    spawn: [blockMin(0) + 30, blockMin(7) + 14], car: ['sedan', 0x1f3a6e, blockMin(0) + 32, blockMin(7) + 22, Math.PI] },
};
const AMENDA_HOME = new T.Vector3(blockMin(0) + 26, 0.3, blockMin(7) + 33);
const amenda = makeHuman({ rb: 'f05', tint: 0.6, visor: 0xff6fae, skin: 0xe2ae8b, shirt: 0xb0124f, pants: 0xb0124f, hair: 0x3a1f10, hairStyle: 'long', shoes: 0x111111, dress: true, scale: 0.95 });
amenda.position.copy(AMENDA_HOME); amenda.rotation.y = Math.PI; scene.add(amenda); amenda.userData.keep = true;

const players = {};
for (const k in CHARS) {
  const c = CHARS[k]; const h = makeHuman(Object.assign({ hero: true }, c.look)); scene.add(h); h.userData.keep = true;
  players[k] = { ammo: { fist: Infinity, pistol: 150 }, weapon: 'fist', key: k, def: c, human: h, pos: new T.Vector3(c.spawn[0], 0.3, c.spawn[1]), y: 0.3, vy: 0, face: Math.PI, health: 100, money: 1500, car: null, phase: 0, onGround: true, hurtT: 0 };
}
let P = players.daniyal;

/* ================= vehicles ================= */
const KINDS = {
  sedan: { L: 4.95, W: 1.94, H: 0.63, cab: [1.7, 0.5, 2.3, -0.2], max: 44, acc: 12, name: 'MERIDIAN' },
  sport: { L: 4.6, W: 2.0, H: 0.52, cab: [1.66, 0.42, 1.85, -0.25], max: 60, acc: 18, name: 'VORTEX GT' },
  suv: { L: 4.95, W: 2.04, H: 0.82, cab: [1.86, 0.66, 2.6, -0.25], max: 42, acc: 11.5, name: 'BASTION' },
  van: { L: 5.3, W: 2.1, H: 0.86, cab: [1.98, 0.95, 0.7, 1.55], max: 34, acc: 8.5, name: 'HAULER' },
  taxi: { L: 4.95, W: 1.94, H: 0.63, cab: [1.7, 0.5, 2.3, -0.2], max: 42, acc: 11.5, name: 'CITY CAB' },
  police: { L: 4.95, W: 1.94, H: 0.63, cab: [1.7, 0.5, 2.3, -0.2], max: 54, acc: 15.5, name: 'INTERCEPTOR' },
  muscle: { L: 4.95, W: 1.98, H: 0.6, cab: [1.66, 0.47, 2.1, -0.35], max: 55, acc: 16.5, name: 'BRAWLER' },
  bike: { L: 2.2, W: 0.9, H: 0.55, cab: [0.5, 0.3, 0.6, -0.2], max: 60, acc: 21, name: 'SPEEDSTER', two: true },
  desibike: { L: 2.1, W: 0.85, H: 0.55, cab: [0.5, 0.3, 0.6, -0.2], max: 30, acc: 13, name: 'PATAKA 100', two: true },
  auto: { L: 2.9, W: 1.45, H: 1.2, cab: [1.2, 0.9, 1.4, 0.35], max: 21, acc: 9, name: 'DSAT AUTO RICKSHAW', desi: true },
  tractor: { L: 3.8, W: 1.9, H: 1.74, cab: [1.0, 1.0, 1.0, -0.95], max: 16, acc: 7, name: 'KISAN TRACTOR', desi: true },
  truck: { L: 8.0, W: 2.5, H: 1.69, cab: [2.3, 1.3, 1.6, 2.9], max: 29, acc: 5.5, name: 'RANGEELA TRUCK', desi: true },
  bus: { L: 10.5, W: 2.6, H: 1.6, cab: [2.5, 1.4, 2.0, 4.15], max: 26, acc: 5, name: 'CITY BUS', desi: true },
  jeep: { L: 4.1, W: 1.95, H: 1.6, cab: [1.8, 0.7, 1.6, -0.35], max: 47, acc: 15, name: 'SHERA 4X4', desi: true },
  tank: { L: 6.6, W: 3.3, H: 1.0, cab: [2.2, 0.8, 2.8, -0.4], max: 18, acc: 7, name: 'IRONCLAD TANK' },
  warcar: { L: 4.9, W: 2.1, H: 0.8, cab: [1.8, 0.55, 2.0, -0.3], max: 52, acc: 16, name: 'WARHOG' },
};
if (window.DSAT_RIDES) Object.assign(KINDS, window.DSAT_RIDES.KINDS);
const glassMat = M(0x121a24, { metalness: 0.9, roughness: 0.06 });
const tireMat = new T.MeshStandardMaterial({ color: 0x161616, roughness: 0.9, side: T.DoubleSide }), rimMat = new T.MeshStandardMaterial({ color: 0xc9cdd2, metalness: 0.95, roughness: 0.22, envMapIntensity: 1.3 });
const trimMat = M(0x15171a, { roughness: 0.6 });
const headMat = new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d0, emissiveIntensity: 0.3 });
const tailMat = new T.MeshStandardMaterial({ color: 0x550000, emissive: 0xff1a1a, emissiveIntensity: 0.3 });
const sirenR = new T.MeshBasicMaterial({ color: 0xff2020 }), sirenB = new T.MeshBasicMaterial({ color: 0x2050ff });
const burntMat = M(0x161412, { roughness: 1 });
// tyre with a rounded sidewall
const WHEEL_GEO = (() => { const pts = [[0.25, -0.13], [0.33, -0.14], [0.365, -0.125], [0.38, -0.07], [0.38, 0.07], [0.365, 0.125], [0.33, 0.14], [0.25, 0.13]].map(([r, y]) => new T.Vector2(r, y)); const g = new T.LatheGeometry(pts, 28); g.rotateZ(Math.PI / 2); return g; })();
// five-spoke alloy rim (the gaps show the brake disc)
const RIM_GEO = (() => {
  const sh = new T.Shape(); sh.absarc(0, 0, 0.245, 0, Math.PI * 2, false);
  for (let i = 0; i < 5; i++) { const a0 = (i * 2 * Math.PI) / 5 + 0.2, a1 = ((i + 1) * 2 * Math.PI) / 5 - 0.2; const h = new T.Path(); h.absarc(0, 0, 0.205, a0, a1, false); h.absarc(0, 0, 0.075, a1, a0, true); sh.holes.push(h); }
  const g = new T.ExtrudeGeometry(sh, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.012, bevelSegments: 2, curveSegments: 14 }); g.translate(0, 0, -0.1); g.rotateY(Math.PI / 2); return g;
})();
const TRAFFIC_COLORS = [0xb9bdc2, 0x9a9ea3, 0x3a3f45, 0xe9e9e6, 0x6b1420, 0x7a1526, 0xd9d9d9, 0x1b1b1b, 0x8a1c1c, 0x1d4e89, 0x6b7a8f, 0xf0f0f0, 0x2f5233, 0xb8860b, 0x5a189a, 0xc0c4c8, 0x7b3f00];
const SHIRTS = [0xc0392b, 0x2980b9, 0x27ae60, 0xf39c12, 0x8e44ad, 0xecf0f1, 0x34495e, 0xd35400, 0x16a085, 0xe84393];

const bodyGeoCache = {};
function extrudeSide(pts, width, bevel) {
  const sh = new T.Shape(); sh.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]); sh.closePath();
  const g = new T.ExtrudeGeometry(sh, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 3 });
  g.translate(0, 0, -(width - bevel * 2) / 2); g.rotateY(-Math.PI / 2); g.computeVertexNormals(); return g;
}
function extrudeShape(sh, width, bevel) {
  const g = new T.ExtrudeGeometry(sh, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 10 });
  g.translate(0, 0, -(width - bevel * 2) / 2); g.rotateY(-Math.PI / 2); g.computeVertexNormals(); return g;
}
const ARCH_GEO = new T.TorusGeometry(0.5, 0.045, 6, 14, Math.PI); ARCH_GEO.rotateY(Math.PI / 2);
const whiteMat = M(0xf2f2f2, { roughness: 0.35 });
const plateMat = M(0xf2f2f2, { roughness: 0.4 });
function carGeos(kind) {
  if (bodyGeoCache[kind]) return bodyGeoCache[kind];
  if (window.DSAT_CARS && window.DSAT_CARS.has(kind)) return (bodyGeoCache[kind] = window.DSAT_CARS.geos(T, KINDS[kind], kind));
  const k = KINDS[kind], L = k.L, H = k.H, belt = 0.33 + H; const [cw, ch, cl, cz] = k.cab;
  const hoodDrop = kind === 'sport' ? 0.16 : kind === 'muscle' ? 0.06 : 0.1;
  const wz = L / 2 - 0.85, ar = 0.47;
  const bodyShape = new T.Shape();
  bodyShape.moveTo(-L / 2, 0.42); bodyShape.lineTo(-L / 2 + 0.08, 0.3);
  bodyShape.lineTo(-wz - ar, 0.3); bodyShape.absarc(-wz, 0.38, ar, Math.PI, 0, true);
  bodyShape.lineTo(wz - ar, 0.3); bodyShape.absarc(wz, 0.38, ar, Math.PI, 0, true);
  bodyShape.lineTo(L / 2 - 0.08, 0.3); bodyShape.lineTo(L / 2, 0.42); bodyShape.lineTo(L / 2, belt - hoodDrop - 0.12);
  bodyShape.quadraticCurveTo(L / 2, belt - hoodDrop, L / 2 - 0.35, belt - hoodDrop);
  bodyShape.lineTo(cz + cl / 2 + 0.5, belt); bodyShape.lineTo(-L / 2 + 0.3, belt);
  bodyShape.quadraticCurveTo(-L / 2, belt, -L / 2, belt - 0.12); bodyShape.closePath();
  let cabin;
  if (kind === 'van') cabin = [[-L / 2 + 0.02, belt - 0.02], [cz + cl / 2 + 0.25, belt - 0.02], [cz + cl / 2 - 0.15, belt + ch], [-L / 2 + 0.02, belt + ch]];
  else { const slopeF = kind === 'sport' ? 0.85 : 0.6, slopeR = kind === 'suv' ? 0.15 : kind === 'sport' ? 0.6 : 0.45; cabin = [[cz - cl / 2 - slopeR, belt - 0.02], [cz + cl / 2 + slopeF, belt - 0.02], [cz + cl / 2, belt + ch], [cz - cl / 2, belt + ch]]; }
  const r = { body: extrudeShape(bodyShape, k.W, 0.08), cabin: extrudeSide(cabin, kind === 'van' ? k.W : cw, 0.06) };
  bodyGeoCache[kind] = r; return r;
}
function makeCar(kind, color) {
  const k = KINDS[kind], g = new T.Group(); const paint = M(color, { metalness: 0.55, roughness: 0.28 });
  const geos = carGeos(kind); const by = 0.33 + k.H / 2, topY = 0.33 + k.H; const [cw, ch, cl, cz] = k.cab;
  const bodyM = new T.Mesh(geos.body, paint); bodyM.castShadow = true; g.add(bodyM);
  if (kind === 'van' && !geos.roof) {
    const cab = new T.Mesh(geos.cabin, paint); cab.castShadow = true; g.add(cab);
    box(g, k.W * 0.9, ch * 0.7, 0.05, glassMat, 0, topY + ch * 0.45, cz + cl / 2 + 0.02, false);
    for (const sx of [-1, 1]) box(g, 0.04, ch * 0.6, 0.9, glassMat, sx * (k.W / 2 + 0.005), topY + ch * 0.5, cz, false);
  } else {
    const cab = new T.Mesh(geos.cabin, glassMat); cab.castShadow = true; g.add(cab);
    if (geos.roof) window.DSAT_CARS.dress(T, g, k, kind, geos, { paint, chrome: chromeMat, dark: trimMat, line: grilleMat, white: whiteMat, head: headMat, tail: tailMat }, box);
    else box(g, cw * 0.98, 0.07, cl * 0.98, paint, 0, topY + ch + 0.02, cz);
  }
  if (!geos.roof) {
  box(g, k.W * 0.96, 0.2, 0.16, trimMat, 0, 0.42, k.L / 2 + 0.02); box(g, k.W * 0.96, 0.2, 0.16, trimMat, 0, 0.42, -k.L / 2 - 0.02);
  box(g, k.W * 0.42, 0.14, 0.05, trimMat, 0, by - 0.02, k.L / 2 + 0.02, false);
  for (const sx of [-1, 1]) {
    box(g, 0.44, 0.12, 0.08, headMat, sx * (k.W / 2 - 0.34), by + 0.05, k.L / 2, false);
    box(g, 0.46, 0.12, 0.08, tailMat, sx * (k.W / 2 - 0.32), by + 0.08, -k.L / 2, false);
    box(g, 0.1, 0.1, 0.2, paint, sx * (k.W / 2 + 0.06), topY + 0.06, cz + cl / 2 + 0.25, false);
    box(g, 0.03, 0.26, k.L * 0.62, trimMat, sx * (k.W / 2 + 0.003), 0.5, 0, false);
  }
  }
  if (kind === 'police') {
    if (!geos.roof) for (const sx of [-1, 1]) box(g, 0.02, k.H * 0.6, 1.9, M(0xf2f2f2), sx * (k.W / 2 + 0.01), by + 0.02, 0.1, false);
    box(g, 1.25, 0.12, 0.3, trimMat, 0, topY + ch + 0.12, cz);
    box(g, 0.55, 0.14, 0.26, sirenR, 0.32, topY + ch + 0.2, cz, false); box(g, 0.55, 0.14, 0.26, sirenB, -0.32, topY + ch + 0.2, cz, false);
  }
  if (kind === 'taxi') { box(g, 0.75, 0.24, 0.32, new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffd21f, emissiveIntensity: 0.6 }), 0, topY + ch + 0.17, cz, false); if (!geos.roof) for (const sx of [-1, 1]) box(g, 0.02, 0.1, k.L * 0.7, M(0x111111), sx * (k.W / 2 + 0.01), by + 0.1, 0, false); }
  if ((kind === 'sport' || kind === 'muscle') && !geos.roof) {
    box(g, k.W * 0.9, 0.05, 0.36, paint, 0, topY + 0.22, -k.L / 2 + 0.28); for (const sx of [-0.6, 0.6]) box(g, 0.06, 0.24, 0.1, trimMat, sx, topY + 0.1, -k.L / 2 + 0.28, false);
    if (kind === 'muscle') { box(g, 0.7, 0.12, 1.1, trimMat, 0, topY - 0.02, k.L / 2 - 0.9); for (const sx of [-0.3, 0.3]) box(g, 0.14, 0.02, k.L * 0.95, M(0xf5f5f5), sx, topY - 0.06, 0, false); }
  }
  const wheels = [], fronts = [];
  for (const sz of [1, -1]) for (const sx of [-1, 1]) {
    const piv = new T.Group(); piv.position.set(sx * (k.W / 2 - 0.2), 0.38, sz * (k.L / 2 - 0.85)); g.add(piv);
    const arch = geos.roof ? new T.Object3D() : new T.Mesh(ARCH_GEO, trimMat); arch.position.set(sx * (k.W / 2 + 0.005), 0.38, sz * (k.L / 2 - 0.85)); g.add(arch);
    const w = new T.Mesh(WHEEL_GEO, tireMat); w.castShadow = true; piv.add(w); w.add(new T.Mesh(RIM_GEO, rimMat));
    wheels.push(w); if (sz > 0) fronts.push(piv);
  }
  box(g, 0.52, 0.12, 0.02, plateMat, 0, 0.5, k.L / 2 + 0.11, false); box(g, 0.52, 0.12, 0.02, plateMat, 0, 0.62, -k.L / 2 - 0.11, false);
  if (!geos.roof) for (const sx of [-1, 1]) { box(g, 0.01, k.H * 0.7, 0.02, trimMat, sx * (k.W / 2 + 0.004), by + 0.02, cz + cl / 2 + 0.05, false); box(g, 0.01, k.H * 0.7, 0.02, trimMat, sx * (k.W / 2 + 0.004), by + 0.02, cz - 0.15, false); box(g, 0.02, 0.03, 0.18, rimMat, sx * (k.W / 2 + 0.01), by + 0.15, cz + 0.4, false); }
  const drv = new T.Group();
  box(drv, 0.42, 0.45, 0.26, M(pick(SHIRTS)), 0, 0, 0, false); box(drv, 0.22, 0.24, 0.22, M(pick([0xc08559, 0xe2ae8b, 0x8a5a3c, 0xf1c9a5])), 0, 0.36, 0, false);
  drv.position.set(0.42, topY + Math.min(0.1, ch - 0.56), cz + (geos.roof ? 0.05 : 0.15)); drv.visible = false; g.add(drv);
  return { group: g, wheels, fronts, driverMesh: drv, paint };
}
function makeCarOld(kind, color) {
  const k = KINDS[kind], g = new T.Group(); const paint = M(color, { metalness: 0.5, roughness: 0.3 });
  const by = 0.33 + k.H / 2, topY = 0.33 + k.H;
  box(g, k.W, k.H, k.L, paint, 0, by, 0);
  const [cw, ch, cl, cz] = k.cab;
  if (kind === 'van') {
    box(g, k.W, 1.05, 3.5, paint, 0, topY + 0.52, -0.85);
    box(g, cw, ch, cl, glassMat, 0, topY + ch / 2, cz); box(g, cw, 0.1, cl, paint, 0, topY + ch + 0.05, cz);
  } else {
    box(g, cw, ch, cl, glassMat, 0, topY + ch / 2, cz);
    box(g, cw * 0.97, 0.07, cl * 0.86, paint, 0, topY + ch + 0.03, cz);
    for (const sx of [-1, 1]) box(g, 0.08, ch, 0.12, paint, sx * cw * 0.48, topY + ch / 2, cz + cl / 2 - 0.06, false);
  }
  box(g, k.W * 0.98, 0.24, 0.2, trimMat, 0, 0.45, k.L / 2 + 0.04); box(g, k.W * 0.98, 0.24, 0.2, trimMat, 0, 0.45, -k.L / 2 - 0.04);
  box(g, k.W * 0.45, 0.16, 0.04, trimMat, 0, by + 0.02, k.L / 2 + 0.01, false);
  for (const sx of [-1, 1]) {
    box(g, 0.42, 0.13, 0.05, headMat, sx * (k.W / 2 - 0.32), by + 0.12, k.L / 2 + 0.01, false);
    box(g, 0.42, 0.12, 0.05, tailMat, sx * (k.W / 2 - 0.32), by + 0.14, -k.L / 2 - 0.01, false);
    box(g, 0.08, 0.1, 0.18, paint, sx * (k.W / 2 + 0.05), topY + 0.08, cz + cl / 2 - 0.2, false);
  }
  if (kind === 'police') {
    for (const sx of [-1, 1]) box(g, 0.02, k.H * 0.75, 1.9, M(0xf2f2f2), sx * (k.W / 2 + 0.006), by, 0.1, false);
    box(g, 1.25, 0.12, 0.3, trimMat, 0, topY + ch + 0.12, cz);
    box(g, 0.55, 0.14, 0.26, sirenR, 0.32, topY + ch + 0.2, cz, false); box(g, 0.55, 0.14, 0.26, sirenB, -0.32, topY + ch + 0.2, cz, false);
  }
  if (kind === 'taxi') { box(g, 0.75, 0.24, 0.32, new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffd21f, emissiveIntensity: 0.6 }), 0, topY + ch + 0.17, cz, false); box(g, k.W + 0.01, 0.08, k.L * 0.9, M(0x111111), 0, by + 0.05, 0, false); }
  if (kind === 'sport' || kind === 'muscle') {
    box(g, k.W * 0.9, 0.06, 0.38, paint, 0, topY + 0.28, -k.L / 2 + 0.25); for (const sx of [-0.6, 0.6]) box(g, 0.06, 0.26, 0.1, trimMat, sx, topY + 0.13, -k.L / 2 + 0.25, false);
    if (kind === 'muscle') box(g, 0.7, 0.14, 1.2, trimMat, 0, topY + 0.07, k.L / 2 - 0.8);
  }
  const wheels = [], fronts = [];
  for (const sz of [1, -1]) for (const sx of [-1, 1]) {
    const piv = new T.Group(); piv.position.set(sx * (k.W / 2 - 0.12), 0.38, sz * (k.L / 2 - 0.85)); g.add(piv);
    const w = new T.Mesh(WHEEL_GEO, tireMat); w.castShadow = true; piv.add(w); w.add(new T.Mesh(RIM_GEO, rimMat));
    wheels.push(w); if (sz > 0) fronts.push(piv);
  }
  const drv = new T.Group();
  box(drv, 0.42, 0.45, 0.26, M(pick(SHIRTS)), 0, 0, 0, false); box(drv, 0.22, 0.24, 0.22, M(pick([0xc08559, 0xe2ae8b, 0x8a5a3c, 0xf1c9a5])), 0, 0.36, 0, false);
  drv.position.set(0.42, topY + 0.1, cz + 0.15); drv.visible = false; g.add(drv);
  g.traverse((m) => { if (m.isMesh) m.receiveShadow = false; });
  return { group: g, wheels, fronts, driverMesh: drv, paint };
}

/* ================= realistic car finish: clear-coat paint, see-through glass with an interior, real wheels, plates, contact shadow ================= */
const paintCache = {};
function carPaint(hex) {
  // CLEARCOAT: metallic base coat under a glossy lacquer layer (second specular lobe)
  return paintCache[hex] || (paintCache[hex] = new T.MeshPhysicalMaterial({ color: hex, metalness: 0.6, roughness: 0.34, envMapIntensity: 1.35, clearcoat: 1, clearcoatRoughness: 0.03 }));
}
const realGlass = new T.MeshPhysicalMaterial({ color: 0x0b1118, metalness: 0.1, roughness: 0.04, transparent: true, opacity: 0.55, envMapIntensity: 1.6, clearcoat: 1, depthWrite: false });
const chromeMat = new T.MeshStandardMaterial({ color: 0xe6e9ee, metalness: 1, roughness: 0.12, envMapIntensity: 1.4 });
const seatMat = M(0x1d1f23, { roughness: 0.85 }), dashMat = M(0x16181b, { roughness: 0.7 }), grilleMat = M(0x0c0d0f, { roughness: 0.5, metalness: 0.4 });
const discMat = new T.MeshStandardMaterial({ color: 0x8a8f96, metalness: 0.9, roughness: 0.35 }), caliperMat = M(0xc0392b, { roughness: 0.4 });
const DISC_GEO = new T.CylinderGeometry(0.2, 0.2, 0.03, 20); DISC_GEO.rotateZ(Math.PI / 2);
const STEER_GEO = new T.TorusGeometry(0.16, 0.022, 6, 18);
const EXHAUST_GEO = new T.CylinderGeometry(0.05, 0.05, 0.16, 10); EXHAUST_GEO.rotateX(Math.PI / 2);
const shadowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 8, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); })();
const shadowMat = new T.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, toneMapped: false });
const PLATE_MATS = [];
for (let i = 0; i < 8; i++) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, 256, 64); g.strokeStyle = '#111'; g.lineWidth = 5; g.strokeRect(3, 3, 250, 58);
  g.fillStyle = '#1d4e89'; g.fillRect(3, 3, 34, 58); g.fillStyle = '#fff'; g.font = '700 16px Arial'; g.textAlign = 'center'; g.fillText('DS', 20, 38);
  g.fillStyle = '#111'; g.font = '700 38px Arial'; g.fillText(String.fromCharCode(65 + ((i * 7) % 26), 65 + ((i * 11 + 3) % 26)) + '-' + (1000 + ((i * 2731) % 9000)), 146, 46);
  const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; PLATE_MATS.push(new T.MeshStandardMaterial({ map: t, roughness: 0.4 }));
}
const PLATE_GEO = new T.PlaneGeometry(0.52, 0.13);
// merge the static pieces of one car into one mesh per material (far fewer draw calls)
function mergeCarParts(g, keepFirst) {
  const byMat = new Map();
  for (const m of g.children.slice()) {
    if (!m.isMesh || m.userData.noMerge || m.material.transparent && m.material !== realGlass) continue;
    if (!byMat.has(m.material)) byMat.set(m.material, []); byMat.get(m.material).push(m);
  }
  const out = [];
  for (const [mat, list] of byMat) {
    if (list.length < 2 && mat !== keepFirst) continue;
    const pos = [], nor = [];
    for (const m of list) {
      m.updateMatrix(); let geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); geo.applyMatrix4(m.matrix);
      if (!geo.attributes.normal) geo.computeVertexNormals();
      pos.push(geo.attributes.position.array); nor.push(geo.attributes.normal.array); geo.dispose(); g.remove(m);
    }
    const n = pos.reduce((a, b) => a + b.length, 0), P = new Float32Array(n), Nn = new Float32Array(n); let o = 0;
    for (let i = 0; i < pos.length; i++) { P.set(pos[i], o); Nn.set(nor[i], o); o += pos[i].length; }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(P, 3)); geo.setAttribute('normal', new T.BufferAttribute(Nn, 3));
    const mm = new T.Mesh(geo, mat); mm.castShadow = list.some((m) => m.castShadow); mm.receiveShadow = false; out.push(mm);
    g.add(mm); if (mat === keepFirst) { g.children.splice(g.children.indexOf(mm), 1); g.children.unshift(mm); }
  }
  return out;
}
function upgradeCar(c, kind) {
  const g = c.group, k = KINDS[kind]; if (kind === 'tank') return;
  const old = c.paint, paint = carPaint(old.color.getHex()); c.paint = paint;
  g.traverse((m) => { if (m.isMesh && m.material === old) m.material = paint; });
  for (const m of g.children) if (m.isMesh && m.material === glassMat) m.material = realGlass;
  const two = k.two, belt = 0.33 + k.H, [cw, ch, cl, cz] = k.cab;
  // interior you can see through the glass
  const lofted = !!(window.DSAT_CARS && window.DSAT_CARS.has(kind)), sh0 = Math.min(0.6, ch + 0.02);
  if (!two && !k.desi && (lofted || kind !== 'van')) {
    for (const sx of [-0.42, 0.42]) { box(g, 0.46, 0.12, 0.48, seatMat, sx, belt - 0.12, cz + 0.12, false); const bk = box(g, 0.46, sh0, 0.1, seatMat, sx, belt - 0.14 + sh0 / 2, cz - 0.16, false); bk.rotation.x = -0.18; }
    if (cl > 1.9) { box(g, cw * 0.86, 0.12, 0.5, seatMat, 0, belt - 0.12, cz - 0.75, false); box(g, cw * 0.86, 0.55, 0.1, seatMat, 0, belt + 0.14, cz - 1.02, false); }
    box(g, cw * 0.92, 0.2, 0.32, dashMat, 0, belt + (lofted ? -0.03 : 0.02), cz + cl / 2 + (lofted ? -0.05 : 0.12), false);
    const sw = new T.Mesh(STEER_GEO, dashMat); sw.position.set(0.42, belt + 0.22, cz + cl / 2 - 0.12); sw.rotation.x = -0.35; g.add(sw);
  }
  if (!two && !k.desi && !(window.DSAT_CARS && window.DSAT_CARS.has(kind))) {
    // grille, exhaust tips, number plates
    box(g, k.W * 0.46, 0.16, 0.03, grilleMat, 0, 0.33 + k.H / 2 - 0.02, k.L / 2 + 0.035, false);
    box(g, k.W * 0.48, 0.03, 0.035, chromeMat, 0, 0.33 + k.H / 2 + 0.07, k.L / 2 + 0.04, false);
    for (const sx of kind === 'sport' || kind === 'muscle' ? [-0.35, 0.35] : [0.45]) { const e = new T.Mesh(EXHAUST_GEO, chromeMat); e.position.set(sx, 0.36, -k.L / 2 - 0.08); g.add(e); }
  }
  if (!two) {
    const pm = PLATE_MATS[(Math.random() * PLATE_MATS.length) | 0];
    const pf = new T.Mesh(PLATE_GEO, pm); pf.userData.noMerge = true; pf.position.set(0, k.desi ? 0.6 : 0.5, k.L / 2 + 0.125); g.add(pf);
    const pr = new T.Mesh(PLATE_GEO, pm); pr.userData.noMerge = true; pr.position.set(0, k.desi ? 0.6 : 0.62, -k.L / 2 - 0.125); pr.rotation.y = Math.PI; g.add(pr);
  }
  // wheels: brake disc + caliper behind the rim
  for (const w of c.wheels) { const d = new T.Mesh(DISC_GEO, discMat); w.add(d); }
  for (const f of c.fronts) { const cp = new T.Mesh(UNIT_BOX, caliperMat); cp.scale.set(0.06, 0.12, 0.08); cp.position.set(0, 0.12, -0.08); f.add(cp); }
  mergeCarParts(g, paint);
  { const DET = new Set([seatMat, dashMat, grilleMat, chromeMat, discMat, caliperMat, ...PLATE_MATS]); const lod = [];
    for (const m of g.children) if (m.isMesh && DET.has(m.material)) lod.push(m);
    for (const w of c.wheels) for (const ch of w.children) lod.push(ch);
    for (const f of c.fronts) for (const ch of f.children) if (ch.isMesh && ch.material === caliperMat) lod.push(ch);
    c.lodDetail = lod; c.lodFar = false; }
  // soft shadow on the road under the car (grounds it like a real car)
  const sh = new T.Mesh(new T.PlaneGeometry(k.W + 0.7, k.L + 0.8), shadowMat); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.03; sh.renderOrder = -1; sh.userData.noMerge = true; g.add(sh);
}

/* ================= realistic sports car (Khronos "Car Concept", CC BY 4.0 — Eric Chadwick, Darmstadt Graphics Group) ================= */
let CONCEPT = null; let conceptCount = 0; const CONCEPT_MAX = 6;
// merge meshes (already in car space) into one mesh per material; keeps uv so normal maps still work
function mergeInto(list, parent) {
  const byMat = new Map();
  for (const [geo0, mat, mtx] of list) { if (!byMat.has(mat)) byMat.set(mat, []); byMat.get(mat).push([geo0, mtx]); }
  for (const [mat, parts] of byMat) {
    const pos = [], nor = [], uv = []; let hasUv = parts.every(([g]) => g.attributes.uv);
    for (const [g0, mtx] of parts) { const g = (g0.index ? g0.toNonIndexed() : g0.clone()).applyMatrix4(mtx); if (!g.attributes.normal) g.computeVertexNormals(); pos.push(g.attributes.position.array); nor.push(g.attributes.normal.array); if (hasUv) uv.push(g.attributes.uv.array); }
    const cat = (arrs) => { const n = arrs.reduce((a, b) => a + b.length, 0), out = new Float32Array(n); let o = 0; for (const a of arrs) { out.set(a, o); o += a.length; } return out; };
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(cat(pos), 3)); geo.setAttribute('normal', new T.BufferAttribute(cat(nor), 3)); if (hasUv) geo.setAttribute('uv', new T.BufferAttribute(cat(uv), 2));
    geo.computeBoundingSphere(); const m = new T.Mesh(geo, mat); m.castShadow = !mat.transparent; parent.add(m);
  }
}
function prepConcept(gltf) {
  const root = gltf.scene; root.updateMatrixWorld(true);
  const bb = new T.Box3().setFromObject(root); const off = new T.Matrix4().makeTranslation(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
  const HIDE = /Wipers|BrakePad|HoodInterior|SeatsFrame|InteriorCage|Pedal|Engine|Axles|SteeringEmblem|HoodUnder|InteriorRearHatch/;
  const mats = {}; // fix up materials once
  const fixMat = (m) => {
    if (mats[m.uuid]) return mats[m.uuid]; let x = m;
    if (m.transmission) { x = new T.MeshPhysicalMaterial({ color: 0x0c1218, metalness: 0.1, roughness: 0.03, transparent: true, opacity: 0.42, envMapIntensity: 1.8, clearcoat: 1, depthWrite: false }); x.name = m.name; }
    else if (m.name === 'Tireside') { x = m.clone(); x.map = null; x.normalMap = null; x.color.setHex(0x1a1a1a); }   // no logos on the tyres
    else if (m.name === 'License') { x = PLATE_MATS[0]; }
    return (mats[m.uuid] = x);
  };
  const body = [], wheels = { };
  root.traverse((o) => {
    if (!o.isMesh || HIDE.test(o.name) || HIDE.test(o.parent && o.parent.name || '')) return;
    let w = o; while (w && !/^Wheel(Front|Rear)[LR]$/.test(w.name)) w = w.parent;
    const mat = fixMat(o.material), mtx = new T.Matrix4().multiplyMatrices(off, o.matrixWorld);
    if (w) { (wheels[w.name] = wheels[w.name] || { node: w, parts: [] }).parts.push([o.geometry, mat, mtx]); }
    else body.push([o.geometry, mat, mtx]);
  });
  // paint materials: the main colour is swapped per car, the second colour stays dark
  const paint1 = Object.values(mats).find((m) => m.name === 'Paint 1 Carmine');
  const tmpl = new T.Group(); mergeInto(body, tmpl);
  const order = tmpl.children.slice().sort((a, b) => (b.material === paint1) - (a.material === paint1)); tmpl.children.length = 0; for (const c of order) { c.parent = null; tmpl.add(c); }
  const wheelT = [];
  for (const name in wheels) {
    const wd = wheels[name], c = new T.Vector3().setFromMatrixPosition(off.clone().multiply(wd.node.matrixWorld));
    const inv = new T.Matrix4().makeTranslation(-c.x, -c.y, -c.z);
    const g = new T.Group(); mergeInto(wd.parts.map(([geo, mat, mtx]) => [geo, mat, inv.clone().multiply(mtx)]), g);
    wheelT.push({ name, pos: c, g, front: /Front/.test(name) });
  }
  const size = new T.Vector3(); new T.Box3().setFromObject(tmpl).getSize(size);
  CONCEPT = { tmpl, wheelT, paint1, size };
}
const CONCEPT_DETAIL = /^$|Interior|Floormat|Dashboard|Hardware|Mechanical|Brake|Disc|Panel Sides|Mirror/;
function makeConceptCar(color) {
  const lod = [];
  const g = new T.Group(); const paint = CONCEPT.paint1.clone(); paint.color.setHex(color); paint.clearcoat = 1; paint.clearcoatRoughness = 0.03; paint.metalness = 0.6; paint.roughness = 0.3;
  for (const m of CONCEPT.tmpl.children) { const c = new T.Mesh(m.geometry, m.material === CONCEPT.paint1 ? paint : m.material); c.castShadow = m.material === CONCEPT.paint1; c.receiveShadow = false; if (CONCEPT_DETAIL.test(m.material.name || '')) lod.push(c); g.add(c); }
  const wheels = [], fronts = [];
  for (const w of CONCEPT.wheelT) {
    const piv = new T.Group(); piv.position.copy(w.pos); g.add(piv);
    const spin = new T.Group(); piv.add(spin); for (const m of w.g.children) { const c = new T.Mesh(m.geometry, m.material); c.castShadow = false; if (/Rim1|Brake|Disc/.test(m.material.name || '')) lod.push(c); spin.add(c); }
    wheels.push(spin); if (w.front) fronts.push(piv);
  }
  const drv = new T.Group();
  box(drv, 0.42, 0.45, 0.26, M(pick(SHIRTS)), 0, 0, 0, false); box(drv, 0.22, 0.24, 0.22, M(pick([0xc08559, 0xe2ae8b, 0x8a5a3c, 0xf1c9a5])), 0, 0.36, 0, false);
  drv.position.set(0.42, 0.72, -0.05); drv.visible = false; g.add(drv);
  const sh = new T.Mesh(new T.PlaneGeometry(CONCEPT.size.x * 0.85, CONCEPT.size.z + 0.6), shadowMat); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.03; sh.renderOrder = -1; g.add(sh);
  return { group: g, wheels, fronts, driverMesh: drv, paint, concept: true, lodDetail: lod, lodFar: false };
}

if (CONCEPT_GLTF) { try { prepConcept(CONCEPT_GLTF); } catch (e) { console.warn('concept car prep failed', e); CONCEPT = null; } CONCEPT_GLTF = null; }
const vehicles = [];
let shootDirty = true;
function createVehicle(kind, color, x, z, h, role) {
  const c = kind === 'sport' && CONCEPT && conceptCount < CONCEPT_MAX ? makeConceptCar(color) : KINDS[kind].own ? window.DSAT_RIDES.make(T, M, kind, color) : kind === 'bike' ? makeBike(color) : kind === 'desibike' ? makeDesiBike(color) : KINDS[kind].desi ? makeDesi(kind, color) : kind === 'tank' ? makeTank(color) : makeCar(kind, color); if (kind === 'warcar') armCar(c.group, KINDS.warcar); if (c.concept) conceptCount++; else if (!KINDS[kind].own) upgradeCar(c, kind); scene.add(c.group);
  const v = Object.assign(c, { colorHex: color, isVehicle: true, kind, cfg: KINDS[kind], pos: new T.Vector3(x, groundY(x, z), z), vel: new T.Vector3(), heading: h, speed: 0, steer: 0,
    health: 100, role, alive: true, ai: null, stun: 0, spin: 0, smokeT: 0, fireT: 0, wreckT: 0, owner: null, blockedT: 0, mission: null, honkT: 0, stuck: 0, reverseT: 0 });
  c.group.traverse((o) => (o.userData.entity = v));
  vehicles.push(v); shootDirty = true; syncVehicle(v, 0); return v;
}
// realistic sports cars: full detail close up, lighter far away, hidden very far away
function updateConceptLOD() {
  const cx = camera.position.x, cz = camera.position.z, eye = khirki && khirki.focus;
  for (const v of vehicles) {
    if (!v.lodDetail) continue; let d2 = (v.pos.x - cx) * (v.pos.x - cx) + (v.pos.z - cz) * (v.pos.z - cz); if (eye) d2 = Math.min(d2, (v.pos.x - eye.x) * (v.pos.x - eye.x) + (v.pos.z - eye.z) * (v.pos.z - eye.z));
    const far = d2 > 40 * 40 && v !== P.car; if (far !== v.lodFar) { v.lodFar = far; for (const m of v.lodDetail) m.visible = !far; }
    v.group.visible = d2 < (v.concept ? 220 : 300) ** 2 || v === P.car || v === P.ride;
  }
}
function removeVehicle(v) { if (v.concept && vehicles.includes(v)) conceptCount--; scene.remove(v.group); const i = vehicles.indexOf(v); if (i >= 0) vehicles.splice(i, 1); shootDirty = true; }
const isPhysics = (v) => v.role !== 'traffic' || v.stun > 0;
function fwdSpeed(v) { return isPhysics(v) ? v.vel.x * Math.sin(v.heading) + v.vel.z * Math.cos(v.heading) : v.speed; }
function velOf(v, out) { if (isPhysics(v)) return out.copy(v.vel); return out.set(Math.sin(v.heading) * v.speed, 0, Math.cos(v.heading) * v.speed); }
function bodyLean(v, dt) { // springs: the nose dives under braking, lifts under power, and the body leans out of a corner
  if (dt <= 0 || v.cfg.two) return 0; const fs = fwdSpeed(v), acc = (fs - (v.fs0 == null ? fs : v.fs0)) / dt, yaw = angDiff(v.head0 == null ? v.heading : v.head0, v.heading) / dt; v.fs0 = fs; v.head0 = v.heading;
  const k = Math.min(1, dt * 7); v.susP = (v.susP || 0) + (-clamp(acc * 0.0028, -0.05, 0.035) - (v.susP || 0)) * k; v.susR = (v.susR || 0) + (clamp(yaw * fs * 0.0042, -0.06, 0.06) - (v.susR || 0)) * k; v.group.rotation.z = v.susR; return v.susP;
}
function syncVehicle(v, dt) {
  if (v.group.rotation.order !== 'YXZ') v.group.rotation.order = 'YXZ';
  v.group.position.copy(v.pos); v.group.rotation.y = v.heading; if (v.cfg.boat) v.group.position.y += Math.sin(performance.now() / 600 + v.pos.x) * 0.09 - 0.05;
  { const want = v.cfg.boat ? -clamp(fwdSpeed(v) / v.cfg.max, -0.3, 1) * 0.13 + Math.sin(performance.now() / 800 + v.pos.z) * 0.02 : v.air ? clamp(-v.vy * 0.025, -0.45, 0.45) : v.onRamp ? -Math.atan2(v.onRamp.r.H, v.onRamp.r.L) * Math.sign(Math.sin(v.heading) * v.onRamp.r.dx + Math.cos(v.heading) * v.onRamp.r.dz) : bodyLean(v, dt) - (roads ? roads.slope(v) : 0); v.group.rotation.x += (want - v.group.rotation.x) * Math.min(1, dt * 10); }
  if (v.cfg.two) { const lean = -v.steer * clamp(Math.abs(fwdSpeed(v)) / 18, 0, 1) * 0.9; v.lean = (v.lean || 0) + (lean - (v.lean || 0)) * Math.min(1, dt * 8); v.group.rotation.z = v.lean; }
  const fs = fwdSpeed(v); v.spin += (fs * dt) / 0.38;
  for (const w of v.wheels) w.rotation.x = v.spin;
  for (const f of v.fronts) f.rotation.y = v.steer;
}

/* personal cars */
for (const k in CHARS) {
  const c = CHARS[k].car; const v = createVehicle(c[0], c[1], c[2], c[3], c[4], 'parked'); v.owner = k;
}
// parked police cars at the station
createVehicle('police', 0x101318, blockMin(6) + 14, blockMin(2) + 4, Math.PI / 2, 'parked');
createVehicle('police', 0x101318, blockMin(6) + 22, blockMin(2) + 4, Math.PI / 2, 'parked');
// a few random parked cars
for (let i = 0; i < 10; i++) {
  const bx = (srand() * N) | 0, bz = (srand() * N) | 0; const side = srand() < 0.5;
  const x = side ? node(bx) + ROAD / 2 - 1.3 : blockMin(bx) + sr(8, 50); const z = side ? blockMin(bz) + sr(8, 50) : node(bz) + ROAD / 2 - 1.3;
  createVehicle(pick(['sedan', 'suv', 'taxi', 'sedan', 'muscle']), pick(TRAFFIC_COLORS), x, z, side ? 0 : Math.PI / 2, 'parked').locked = true;
}

/* ================= traffic AI ================= */
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function laneTarget(ai) {
  const rx = -ai.dz, rz = ai.dx; // right of travel direction
  return [node(ai.i) + rx * LANE, node(ai.j) + rz * LANE];
}
function chooseDir(v, prefer) {
  const ai = v.ai; const opts = []; if (!prefer && roads && v.role === 'traffic' && ai.i === 0 && ai.j === 5 && Math.random() < 0.45 && roads.takeCity(v)) return; // out to the motorway
  for (const [dx, dz] of DIRS) {
    const ni = ai.i + dx, nj = ai.j + dz; if (ni < 0 || nj < 0 || ni > N || nj > N) continue;
    if (dx === -ai.dx && dz === -ai.dz) continue; opts.push([dx, dz]);
  }
  if (!opts.length) opts.push([-ai.dx, -ai.dz]);
  let d;
  if (prefer) {
    let best = Infinity;
    for (const o of opts) { const x = node(ai.i + o[0]), z = node(ai.j + o[1]); let s = dist2(x, z, prefer.x, prefer.z) * (prefer.flee ? -1 : 1) + Math.random() * 400; if (s < best) { best = s; d = o; } }
  } else {
    const straight = opts.find((o) => o[0] === ai.dx && o[1] === ai.dz);
    d = straight && Math.random() < 0.55 ? straight : pick(opts);
  }
  ai.dx = d[0]; ai.dz = d[1]; ai.i += d[0]; ai.j += d[1];
}
function spawnTraffic(minDist) {
  for (let tries = 0; tries < 30; tries++) {
    const near = started && tries < 24, ri = Math.round((P.pos.x + HALF) / CELL), rj = Math.round((P.pos.z + HALF) / CELL), i = near ? ri + ((Math.random() * 5) | 0) - 2 : (Math.random() * (N + 1)) | 0, j = near ? rj + ((Math.random() * 5) | 0) - 2 : (Math.random() * (N + 1)) | 0; const [dx, dz] = pick(DIRS); // most of them close to you, so the streets are full
    if (i < 0 || j < 0 || i > N || j > N) continue;
    if (i + dx < 0 || i + dx > N || j + dz < 0 || j + dz > N) continue;
    const t = rand(0.25, 0.75); const rx = -dz, rz = dx;
    const x = node(i) + dx * CELL * t + rx * LANE, z = node(j) + dz * CELL * t + rz * LANE;
    if (minDist && dist2(x, z, P.pos.x, P.pos.z) < minDist * minDist) continue;
    if (vehicles.some((o) => dist2(o.pos.x, o.pos.z, x, z) < 64)) continue;
    const kind = pick(['sedan', 'sedan', 'suv', 'taxi', 'van', 'sport', 'muscle', 'sedan', 'auto', 'auto', 'auto', 'desibike', 'desibike', 'truck', 'bus', 'jeep', 'tractor']);
    const DESI_COL = { auto: [0x1e8449, 0x111111, 0x1e8449, 0x2e86de], truck: [0xe67e22, 0x2980b9, 0xc0392b, 0x27ae60], bus: [0xc0392b, 0x2980b9, 0xf39c12, 0x16a085], tractor: [0xc0392b, 0x1e8449, 0x2e86de], desibike: [0x111111, 0xc0392b, 0x1d4e89, 0x7f8c8d] };
    const v = createVehicle(kind, kind === 'taxi' ? 0xf5c518 : DESI_COL[kind] ? pick(DESI_COL[kind]) : pick(TRAFFIC_COLORS), x, z, Math.atan2(dx, dz), 'traffic');
    v.ai = { i: i + dx, j: j + dz, dx, dz }; v.speed = 8; v.cruise = Math.min(rand(9, 13), v.cfg.max * 0.6); v.driverMesh.visible = true;
    return v;
  }
  return null;
}
function updateTraffic(v, dt) {
  const ai = v.ai; const [tx, tz] = laneTarget(ai);
  const ddx = tx - v.pos.x, ddz = tz - v.pos.z, d = Math.hypot(ddx, ddz);
  if (d < 3.2 || (ddx * Math.sin(v.heading) + ddz * Math.cos(v.heading) < 0 && d < 9)) chooseDir(v);
  const want = Math.atan2(ddx, ddz); const diff = angDiff(v.heading, want);
  v.heading += clamp(diff, -2.4 * dt, 2.4 * dt);
  let target = v.cruise * (Math.abs(diff) > 0.35 ? 0.45 : 1);
  if (ai.i > 0 && ai.i < N && ai.j > 0 && ai.j < N && d > 7 && d < 16 && !axisGreen(ai.dx !== 0)) target = 0;
  const blocked = blockedAhead(v);
  if (blocked && v.blockedT < 4) { target = 0; v.blockedT += dt; if (v.blockedT > 1.5 && v.honkT <= 0 && started && dist2(v.pos.x, v.pos.z, P.pos.x, P.pos.z) < 400) { sfx.horn(0.25); v.honkT = 4; } }
  else if (blocked) { target *= 0.4; v.blockedT += dt; if (v.blockedT > 6) v.blockedT = 0; }
  else v.blockedT = 0;
  v.honkT -= dt;
  v.speed += clamp(target - v.speed, -16 * dt, 5 * dt);
  v.pos.x += Math.sin(v.heading) * v.speed * dt; v.pos.z += Math.cos(v.heading) * v.speed * dt;
  v.steer = clamp(diff, -0.5, 0.5);
}
function blockedAhead(v) {
  const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
  const check = (x, z, rng) => { const dx = x - v.pos.x, dz = z - v.pos.z; const a = dx * fx + dz * fz; if (a <= 0 || a > rng) return false; return Math.abs(dx * fz - dz * fx) < 2.3; };
  for (const o of vehicles) if (o !== v && check(o.pos.x, o.pos.z, 7 + (v.cfg.L + o.cfg.L) * 0.25)) return true;
  if (ANIMALS && animalAhead(v, fx, fz, 4 + v.cfg.L * 0.5 + 4)) return true;
  if (!P.car && check(P.pos.x, P.pos.z, 8)) return true;
  for (const p of peds) if (p.state !== 'walk' && p.state !== 'down' && check(p.pos.x, p.pos.z, 7)) return true;
  return false;
}

/* physics driving (player, police, racers, parked coasting) */
function driveVehicle(v, inp, dt) {
  let h = v.heading; let fx = Math.sin(h), fz = Math.cos(h);
  let fs = v.vel.x * fx + v.vel.z * fz, ls = v.vel.x * -fz + v.vel.z * fx;
  const k0 = v.cfg; const md = v.mods || { engine: 0 }; const boost = (v === P.car ? 1 + SK.drive / 1000 : 1) * (v === P.car && nitroT > 0 ? 1.9 : 1) * (v === P.car && boostOn ? 1.35 : 1) * (1 + 0.08 * md.engine); const k = { acc: k0.acc * boost * (v === P.car && boostOn ? 1.6 : 1) * (1 + 0.12 * md.engine), max: k0.max * boost }; const healthF = v.health < 25 ? 0.6 : 1;
  if (drift && v === P.car && drift.step(v, inp, dt, k)) return;
  if (inp.throttle > 0) { if (fs < -0.5) fs += 26 * dt; else fs += k.acc * inp.throttle * healthF * dt * Math.max(0, 1 - fs / k.max); }
  else if (inp.throttle < 0) { if (fs > 0.5) fs -= 26 * dt; else fs -= k.acc * 0.55 * dt * Math.max(0, 1 + fs / (k.max * 0.3)); }
  else fs *= Math.exp(-0.32 * dt);
  fs -= Math.sign(fs) * Math.min(Math.abs(fs), 0.4 * dt);
  if (inp.handbrake) fs *= Math.exp(-1.1 * dt);
  ls *= Math.exp(-(inp.handbrake ? 1.4 : 9) * dt);
  const steerT = inp.steer * (0.62 / (1 + Math.abs(fs) * 0.035));
  v.steer += (steerT - v.steer) * Math.min(1, dt * 9);
  h += (fs * Math.tan(v.steer) / 2.7) * dt * (inp.handbrake ? 1.4 : 1);
  v.heading = h; fx = Math.sin(h); fz = Math.cos(h);
  v.vel.set(fx * fs + -fz * ls, 0, fz * fs + fx * ls);
  v.pos.x += v.vel.x * dt; v.pos.z += v.vel.z * dt;
  v.drift = Math.abs(ls);
}
function boatCollide(v, dt) {
  const fx = Math.sin(v.heading), fz = Math.cos(v.heading), o = v.cfg.L * 0.42; let hit = !canGo(v.pos.x, v.pos.z);
  for (const s of [1, -1]) if (!isSea(v.pos.x + fx * o * s, v.pos.z + fz * o * s)) hit = true;
  if (!hit) { v.seaX = v.pos.x; v.seaZ = v.pos.z; v.seaH = v.heading; return; }
  if (v.seaX != null) { v.pos.x = v.seaX; v.pos.z = v.seaZ; v.heading = v.seaH; } if (v === P.car && v.vel.length() > 8) sfx.crash(0.3); v.vel.multiplyScalar(-0.25);
}
function vehicleWorldCollide(v, dt) {
  if (v.cfg.boat) { boatCollide(v, dt); return; }
  const fx = Math.sin(v.heading), fz = Math.cos(v.heading), off = v.cfg.L * 0.27, r = v.cfg.W * 0.55;
  let impact = 0;
  for (const s of [1, -1]) {
    const c = { x: v.pos.x + fx * off * s, z: v.pos.z + fz * off * s }; const ox = c.x, oz = c.z;
    const n = collideCircle(c, r);
    if (n) {
      v.pos.x += c.x - ox; v.pos.z += c.z - oz;
      const vn = v.vel.x * n.x + v.vel.z * n.z;
      if (vn < 0) { v.vel.x -= n.x * vn * 1.35; v.vel.z -= n.z * vn * 1.35; v.vel.multiplyScalar(0.82); impact = Math.max(impact, -vn); if (-vn > 6 && isNearPlayer(v)) dentCar(v, c.x - n.x * r, c.z - n.z * r, -vn); }
    }
  }
  if (!canGo(v.pos.x, v.pos.z) || groundY(v.pos.x, v.pos.z) - v.pos.y > 2.6) { v.pos.x -= v.vel.x * dt * 1.5; v.pos.z -= v.vel.z * dt * 1.5; impact = Math.max(impact, v.vel.length()); v.vel.multiplyScalar(-0.3); }
  if (impact > 6) { damageVehicle(v, (impact - 5) * 1.6, false); if (isNearPlayer(v)) sfx.crash(Math.min(1, impact / 25)); if (v === P.car) { shake = Math.min(1, impact / 20); v.driftHit = 1; } }
}
function isNearPlayer(v) { return v === P.car || dist2(v.pos.x, v.pos.z, P.pos.x, P.pos.z) < 2500; }
const _va = new T.Vector3(), _vb = new T.Vector3();
function vehicleVehicleCollide() {
  for (let a = 0; a < vehicles.length; a++) for (let b = a + 1; b < vehicles.length; b++) {
    const A = vehicles[a], B = vehicles[b];
    if (dist2(A.pos.x, A.pos.z, B.pos.x, B.pos.z) > 49) continue;
    const ra = A.cfg.W * 0.55, rb = B.cfg.W * 0.55, oa = A.cfg.L * 0.27, ob = B.cfg.L * 0.27;
    for (const sa of [1, -1]) for (const sb of [1, -1]) {
      const ax = A.pos.x + Math.sin(A.heading) * oa * sa, az = A.pos.z + Math.cos(A.heading) * oa * sa;
      const bx = B.pos.x + Math.sin(B.heading) * ob * sb, bz = B.pos.z + Math.cos(B.heading) * ob * sb;
      let dx = bx - ax, dz = bz - az; const d = Math.hypot(dx, dz), R = ra + rb;
      if (d >= R || d < 1e-4) continue;
      dx /= d; dz /= d; const pen = R - d;
      for (const V of [A, B]) if (V.role === 'traffic' && V.stun <= 0) { V.vel.set(Math.sin(V.heading) * V.speed, 0, Math.cos(V.heading) * V.speed); }
      A.pos.x -= dx * pen / 2; A.pos.z -= dz * pen / 2; B.pos.x += dx * pen / 2; B.pos.z += dz * pen / 2;
      velOf(A, _va); velOf(B, _vb);
      const rv = (_vb.x - _va.x) * dx + (_vb.z - _va.z) * dz;
      if (rv < 0) {
        const j = (-1.3 * rv) / 2;
        const hard = -rv > 3;
        if (-rv > 5 && (isNearPlayer(A) || isNearPlayer(B))) { dentCar(A, ax + dx * ra, az + dz * ra, -rv * 1.5); dentCar(B, bx - dx * rb, bz - dz * rb, -rv * 1.5); }
        if (hard) for (const V of [A, B]) if (V.role === 'traffic') { V.stun = 2.5; V.vel.set(Math.sin(V.heading) * V.speed, 0, Math.cos(V.heading) * V.speed); }
        if (isPhysics(A)) { A.vel.x -= dx * j; A.vel.z -= dz * j; }
        if (isPhysics(B)) { B.vel.x += dx * j; B.vel.z += dz * j; }
        if (-rv > 5) {
          const byPlayer = A === P.car || B === P.car;
          damageVehicle(A, -rv * 1.3, byPlayer && B === P.car); damageVehicle(B, -rv * 1.3, byPlayer && A === P.car);
          if (byPlayer) { sfx.crash(Math.min(1, -rv / 20)); shake = Math.min(1, -rv / 18); }
        }
      }
    }
  }
}
function damageVehicle(v, amt, byPlayer) {
  if (!v.alive) return;
  if (v === P.car && godT > 0) return;
  if (v.mods && v.mods.armor) amt *= 1 - 0.22 * v.mods.armor;
  v.health -= amt;
  if (byPlayer && v.role === 'police') addHeat(1.5);
  if (v.health <= 0) explodeVehicle(v, byPlayer);
}
function explodeVehicle(v, byPlayer) {
  if (!v.alive) return;
  v.alive = false; v.health = 0; v.wreckT = 40; v.driverMesh.visible = false;
  if (v.role === 'traffic') { v.role = 'wreck'; } else v.role = v.role === 'player' ? 'player' : 'wreck';
  // keep people (player / Amenda) out of the burn so their model and hitbox stay intact
  const riders = v.group.children.filter((c) => c.userData && (c.userData.anim || c.userData.parts));
  riders.forEach((c) => v.group.remove(c));
  v.group.traverse((o) => { if (o.isMesh && o.material !== tireMat && o.material !== rimMat && o.material !== hitMat) o.material = burntMat; });
  riders.forEach((c) => v.group.add(c));
  explosion(v.pos.x, v.pos.y + 1, v.pos.z);
  if (byPlayer) addHeat(v.kind === 'police' ? 5 : 2);
  for (const p of peds) if (p.state !== 'down' && dist2(p.pos.x, p.pos.z, v.pos.x, v.pos.z) < 64) knockPed(p, p.pos.x - v.pos.x, p.pos.z - v.pos.z, 12, false);
  for (const o of vehicles) if (o !== v && o.alive && dist2(o.pos.x, o.pos.z, v.pos.x, v.pos.z) < 49) setTimeout(() => damageVehicle(o, 45, byPlayer), 250);
  if (P.car === v) { exitVehicle(true); hurtPlayer(55); }
  else if (!P.car && dist2(P.pos.x, P.pos.z, v.pos.x, v.pos.z) < 64) hurtPlayer(45);
}

/* ================= police ================= */
let heat = 0, wanted = 0, evadeT = 0, seen = false, bustT = 0, policeShotT = 0;
const LEVELS = [0, 1, 4, 9, 16, 26];
function addHeat(n) {
  heat = Math.min(40, heat + n); let w = 0; for (let i = 1; i <= 5; i++) if (heat >= LEVELS[i]) w = i;
  if (w > wanted) { wanted = w; evadeT = 0; }
}
function setWantedMin(l) { if (wanted < l) { wanted = l; heat = Math.max(heat, LEVELS[l]); } evadeT = 0; }
function clearWanted() { wanted = 0; heat = 0; evadeT = 0; for (const v of vehicles.slice()) if (v.role === 'police') v.role = 'leaving'; }
function spawnPolice() {
  const cands = [];
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    const d = Math.hypot(node(i) - P.pos.x, node(j) - P.pos.z); if (d > 100 && d < 230) cands.push([i, j]);
  }
  if (!cands.length) return;
  const [i, j] = pick(cands);
  if (vehicles.some((o) => dist2(o.pos.x, o.pos.z, node(i), node(j)) < 64)) return;
  const v = createVehicle('police', 0x101318, node(i), node(j), 0, 'police');
  v.ai = { i, j, dx: 0, dz: 0 }; v.driverMesh.visible = true;
  v.heading = Math.atan2(P.pos.x - node(i), P.pos.z - node(j));
}
function aiDrive(v, tx, tz, desired, dt) {
  const fs = fwdSpeed(v); const want = Math.atan2(tx - v.pos.x, tz - v.pos.z); const d = angDiff(v.heading, want);
  let inp = { throttle: fs < desired ? 1 : 0.0, steer: clamp(d * 2.2, -1, 1), handbrake: false };
  if (Math.abs(d) > 1.0 && fs > desired * 0.6) inp.throttle = -0.6;
  if (Math.abs(d) > 1.6 && fs > 14) inp.handbrake = true;
  if (v.reverseT > 0) { v.reverseT -= dt; inp = { throttle: -1, steer: -inp.steer, handbrake: false }; }
  else if (Math.abs(fs) < 1.5 && desired > 3) { v.stuck += dt; if (v.stuck > 1.3) { v.reverseT = 1.1; v.stuck = 0; } } else v.stuck = 0;
  driveVehicle(v, inp, dt);
}
function updateRoadChaser(v, dt, target, speed, flee) {
  const d = Math.hypot(target.x - v.pos.x, target.z - v.pos.z);
  if (!flee && d < 42) { aiDrive(v, target.x, target.z, Math.min(speed, d * 0.9 + 6), dt); return; }
  const ai = v.ai; const tx = node(ai.i), tz = node(ai.j);
  if (dist2(v.pos.x, v.pos.z, tx, tz) < 50 || (ai.dx === 0 && ai.dz === 0)) { chooseDir(v, { x: target.x, z: target.z, flee }); }
  const nx = node(v.ai.i), nz = node(v.ai.j);
  const near = Math.hypot(nx - v.pos.x, nz - v.pos.z);
  aiDrive(v, nx, nz, near < 22 ? speed * 0.55 : speed, dt);
}

/* ================= pedestrians ================= */
const peds = [];
const SKINS = [0xc08559, 0xe2ae8b, 0x8a5a3c, 0xf1c9a5, 0x5c3a24, 0xd59d77];
const PANTS = [0x23262d, 0x2c3e50, 0x5d4037, 0x1b2631, 0x7f8c8d, 0x34495e];
const HAIRS = [0x15110e, 0x3a1f10, 0x8d6e63, 0x111111, 0x9e9e9e, 0xd4a35a];
function pedPerim(p) { const x0 = blockMin(p.bx) + 2.6, z0 = blockMin(p.bz) + 2.6, S = BLOCK - 5.2; return { x0, z0, S }; }
function pedPosAt(p, out) {
  const { x0, z0, S } = pedPerim(p); let t = ((p.t % (4 * S)) + 4 * S) % (4 * S); const e = Math.floor(t / S); const f = t - e * S;
  if (e === 0) out.set(x0 + f, 0, z0); else if (e === 1) out.set(x0 + S, 0, z0 + f); else if (e === 2) out.set(x0 + S - f, 0, z0 + S); else out.set(x0, 0, z0 + S - f);
  return out;
}
function spawnPed(far) {
  let bx, bz;
  for (let k = 0; k < 20; k++) {
    bx = (Math.random() * N) | 0; bz = (Math.random() * N) | 0;
    const cx = blockMin(bx) + 30, cz = blockMin(bz) + 30; const d = Math.hypot(cx - P.pos.x, cz - P.pos.z);
    if (far ? d > 90 && d < 260 : d < 230) break;
  }
  const female = Math.random() < 0.45;
  const h = makeHuman({ skin: pick(SKINS), shirt: female ? pick([0x2e86de, 0x1d4e89, 0xf4f6f8, 0xffffff, 0xff6fae, 0xe84393]) : pick([0xff7a1a, 0xe67e22, 0x8e44ad, 0x6a1b9a, 0xc0392b, 0xe02020]), pants: pick(PANTS), hair: pick(HAIRS), shoes: pick([0x111111, 0xeeeeee, 0x5d4037]), hairStyle: female ? 'long' : Math.random() < 0.15 ? 'bald' : 'short', dress: female && Math.random() < 0.5, scale: rand(0.9, 1.05), sleeve: Math.random() < 0.5 ? 'short' : 'long' });
  const p = { isPed: true, h, bx, bz, t: Math.random() * 220, dir: Math.random() < 0.5 ? 1 : -1, speed: rand(1.1, 1.6), state: 'walk', timer: 0, pos: new T.Vector3(), vel: new T.Vector3(), phase: Math.random() * 6, fall: 0, from: null };
  h.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  p.female = female; pedPosAt(p, p.pos); p.pos.y = 0.3; h.position.copy(p.pos); scene.add(h); h.traverse((o) => (o.userData.entity = p));
  peds.push(p); shootDirty = true; return p;
}
function removePed(p) { scene.remove(p.h); peds.splice(peds.indexOf(p), 1); shootDirty = true; }
function knockPed(p, dx, dz, force, byPlayer) {
  if (p.state === 'down') return;
  onWardenHit(p, byPlayer); onGangHit(p, byPlayer);
  const l = Math.hypot(dx, dz) || 1; p.vel.set((dx / l) * force, Math.min(7, force * 0.45), (dz / l) * force);
  p.state = 'down'; p.timer = 25; p.fall = 0; p.h.rotation.y = Math.atan2(dx, dz) + Math.PI;
  if (byPlayer) { addHeat(2); cashPop(p.pos, rand(5, 60)); }
  alertPeds(p.pos, 18);
}
function alertPeds(pos, r) {
  for (const p of peds) if (p.state === 'walk' || p.state === 'return' || p.state === 'pause') { if (dist2(p.pos.x, p.pos.z, pos.x, pos.z) < r * r) { p.state = 'flee'; p.timer = rand(4, 7); p.from = { x: pos.x, z: pos.z }; } }
}
const _pt = new T.Vector3();
function updatePed(p, dt) {
  const h = p.h; if (life && life.ped(p, dt)) { h.position.copy(p.pos); return; }
  if (p.state === 'walk') {
    p.t += p.dir * p.speed * dt; const prev = p.pos.clone(); pedPosAt(p, p.pos); p.pos.y = 0.3;
    const dx = p.pos.x - prev.x, dz = p.pos.z - prev.z; if (dx * dx + dz * dz > 1e-6) h.rotation.y = Math.atan2(dx, dz);
    p.phase += dt * p.speed * 5.5; animateHuman(h, p.phase, 0.55);
    if (WORK_READY && !p.local && Math.random() < dt * 0.02 && dist2(p.pos.x, p.pos.z, P.pos.x, P.pos.z) < 90 * 90) { if (!p.work) setWork(p, pick(['phone', 'phone', 'talk', 'clip'])); p.state = 'pause'; p.timer = rand(6, 14); animateHuman(h, 0, 0); }
  } else if (p.state === 'pause') {
    p.timer -= dt; if (p.timer <= 0) p.state = 'walk';
  } else if (p.state === 'flee' || p.state === 'return') {
    let tx, tz;
    if (p.state === 'flee') { const ax = p.pos.x - p.from.x, az = p.pos.z - p.from.z, l = Math.hypot(ax, az) || 1; tx = p.pos.x + ax / l; tz = p.pos.z + az / l; }
    else { pedPosAt(p, _pt); tx = _pt.x; tz = _pt.z; }
    const ax = tx - p.pos.x, az = tz - p.pos.z, l = Math.hypot(ax, az);
    const spd = p.state === 'flee' ? 5.5 : 1.8;
    if (l > 0.05) { const ox = p.pos.x, oz = p.pos.z; p.pos.x += (ax / l) * spd * dt; p.pos.z += (az / l) * spd * dt; collideCircle(p.pos, 0.35); if (!walkable(p.pos.x, p.pos.z)) { p.pos.x = ox; p.pos.z = oz; } h.rotation.y = Math.atan2(ax, az); }
    p.pos.y = groundY(p.pos.x, p.pos.z);
    p.phase += dt * spd * 2.3; animateHuman(h, p.phase, p.state === 'flee' ? 1 : 0.55);
    p.timer -= dt;
    if (p.state === 'flee' && p.timer <= 0) p.state = 'return';
    if (p.state === 'return' && l < 0.4) p.state = 'walk';
    if (p.state === 'return' && p.timer < -25) { p.state = 'walk'; }
  } else if (p.state === 'down') {
    p.vel.y -= 20 * dt; p.pos.addScaledVector(p.vel, dt); const gy = groundY(p.pos.x, p.pos.z);
    if (p.pos.y <= gy) { p.pos.y = gy; p.vel.y = 0; p.vel.x *= Math.exp(-6 * dt); p.vel.z *= Math.exp(-6 * dt); }
    collideCircle(p.pos, 0.3);
    p.fall = Math.min(1, p.fall + dt * 4); h.rotation.x = -p.fall * Math.PI / 2 * 0.98;
    p.timer -= dt; const pr = h.userData.parts; if (pr) { pr.legL.rotation.x = pr.legR.rotation.x = 0.1; pr.armL.rotation.z = 0.9; pr.armR.rotation.z = -0.9; } else if (p.fall >= 1) h.userData.anim.frozen = true;
    if (p.timer <= 0) { removePed(p); return; }
  }
  h.position.set(p.pos.x, p.pos.y + (p.state === 'down' ? 0.15 * p.fall : 0), p.pos.z);
}

/* ================= effects ================= */
const particles = [];
const fireTex = (() => { const c = makeCanvas(64, 64), x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,240,200,1)'); g.addColorStop(0.35, 'rgba(255,150,40,.8)'); g.addColorStop(1, 'rgba(255,60,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
const smokeTex = (() => { const c = makeCanvas(64, 64), x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(200,200,200,.75)'); g.addColorStop(1, 'rgba(120,120,120,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
/* PARTICLE SYSTEM: GPU point pools (one draw call per pool, no per-particle materials).
   Same emit() API as before: smoke / tire / fire / spark, plus floating dust motes around the camera. */
const pScale = { value: 600 };
function particlePool(max, map, blending) {
  const geo = new T.BufferGeometry(), pos = new Float32Array(max * 3), col = new Float32Array(max * 3), size = new Float32Array(max), alpha = new Float32Array(max);
  geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('aColor', new T.BufferAttribute(col, 3));
  geo.setAttribute('aSize', new T.BufferAttribute(size, 1)); geo.setAttribute('aAlpha', new T.BufferAttribute(alpha, 1));
  const mat = new T.ShaderMaterial({
    uniforms: { map: { value: map }, scale: pScale }, transparent: true, depthWrite: false, blending,
    vertexShader: 'attribute float aSize, aAlpha; attribute vec3 aColor; uniform float scale; varying float vA; varying vec3 vC; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * scale / max(0.2, -mv.z); gl_Position = projectionMatrix * mv; vA = aAlpha; vC = aColor; }',
    fragmentShader: 'uniform sampler2D map; varying float vA; varying vec3 vC; void main(){ if (vA <= 0.0) discard; vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC * t.rgb, t.a * vA); }'
  });
  const pts = new T.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 2; scene.add(pts);
  const vel = new Float32Array(max * 3), life = new Float32Array(max), maxL = new Float32Array(max), s0 = new Float32Array(max), kind = new Uint8Array(max);
  let next = 0, live = 0;
  return {
    emit(k, x, y, z, vx, vy, vz, L, sz, r, g, b) {
      const i = next; next = (next + 1) % max; const j = i * 3;
      pos[j] = x; pos[j + 1] = y; pos[j + 2] = z; vel[j] = vx; vel[j + 1] = vy; vel[j + 2] = vz; col[j] = r; col[j + 1] = g; col[j + 2] = b;
      life[i] = L; maxL[i] = L; s0[i] = sz; kind[i] = k; live = max;
    },
    update(dt) {
      if (!live) return; let any = 0;
      for (let i = 0; i < max; i++) {
        if (life[i] <= 0) { if (alpha[i]) { alpha[i] = 0; size[i] = 0; } continue; }
        any = 1; life[i] -= dt; const j = i * 3, kk = kind[i], k = Math.max(0, life[i] / maxL[i]);
        if (kk === 3) vel[j + 1] -= 15 * dt;                     // sparks fall
        if (kk === 4) { vel[j] += Math.sin(life[i] * 3 + i) * dt * 0.3; } // motes wander
        pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt;
        if (kk === 3 && pos[j + 1] < 0.05) { pos[j + 1] = 0.05; vel[j + 1] *= -0.3; vel[j] *= 0.6; vel[j + 2] *= 0.6; }
        alpha[i] = kk === 0 || kk === 1 ? k * 0.7 : kk === 4 ? Math.min(1, (1 - k) * 6) * k * 0.8 : k;
        size[i] = s0[i] * (kk === 2 ? 0.6 + k * 0.6 : kk === 3 || kk === 4 ? 1 : 1 + (1 - k) * 2.2);
      }
      if (!any) live = 0;
      for (const n of ['position', 'aColor', 'aSize', 'aAlpha']) geo.attributes[n].needsUpdate = true;
    }
  };
}
const smokePool = particlePool(500, smokeTex, T.NormalBlending), glowPool = particlePool(500, smokeTex, T.AdditiveBlending), firePool = particlePool(700, fireTex, T.AdditiveBlending);
const P_KIND = { smoke: 0, tire: 1, fire: 2, spark: 3, drift: 5 };
function emit(kind, x, y, z, vx, vy, vz, life, size) {
  const k = P_KIND[kind] ?? 0;
  if (k === 0) smokePool.emit(k, x, y, z, vx, vy, vz, life, size, 1, 1, 1);
  else if (k === 5) smokePool.emit(0, x, y, z, vx, vy, vz, life, size, 1.15, 1.15, 1.18);  // white smoke of sliding tyres
  else if (k === 1) glowPool.emit(k, x, y, z, vx, vy, vz, life, size, 0.87, 0.87, 0.87);
  else if (k === 2) firePool.emit(k, x, y, z, vx, vy, vz, life, size, 1.6, 1.4, 1.2);   // HDR: fire feeds the bloom
  else firePool.emit(k, x, y, z, vx, vy, vz, life, size * 0.35, 3, 2.2, 1.2);        // sparks: small, very bright
}
let moteAcc = 0;
function updateParticles(dt) {
  pScale.value = renderer.getDrawingBufferSize(_pv).y * 0.5 / Math.tan(camera.fov * Math.PI / 360);
  // dust motes / pollen drifting around the camera, catching the sun by day and the street lights by night
  if (!curHouse && camera.position.y < 120) {
    moteAcc += dt * 26; const nt = skyMat.uniforms.night.value;
    while (moteAcc > 1) {
      moteAcc--; const a = Math.random() * 6.283, r = 4 + Math.random() * 34;
      glowPool.emit(4, camera.position.x + Math.cos(a) * r, Math.max(0.3, camera.position.y + rand(-6, 5)), camera.position.z + Math.sin(a) * r, rand(-0.3, 0.3), rand(-0.05, 0.12), rand(-0.3, 0.3), rand(3, 6), rand(0.05, 0.11), 1.3 - nt * 0.6, 1.05 - nt * 0.4, 0.7 - nt * 0.1);
    }
  }
  smokePool.update(dt); glowPool.update(dt); firePool.update(dt);
}
const _pv = new T.Vector2();
const flashes = [];
function explosion(x, y, z) {
  const m = new T.Mesh(new T.SphereGeometry(1, 16, 12), new T.MeshBasicMaterial({ color: 0xffa040, transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
  m.position.set(x, y, z); scene.add(m); flashes.push({ m, t: 0 });
  for (let i = 0; i < 18; i++) emit('fire', x, y, z, rand(-6, 6), rand(2, 9), rand(-6, 6), rand(0.4, 0.9), rand(2, 4));
  for (let i = 0; i < 14; i++) emit('smoke', x, y + 1, z, rand(-2, 2), rand(2, 5), rand(-2, 2), rand(2, 4), rand(2, 4));
  flashLight.position.set(x, y + 2, z); flashLight.intensity = 14; flashLight.distance = 45;
  const d = Math.sqrt(dist2(x, z, P.pos.x, P.pos.z)); sfx.explosion(clamp(1 - d / 160, 0.05, 1)); shake = Math.max(shake, clamp(1 - d / 60, 0, 1));
}
function updateFlashes(dt) {
  for (let i = flashes.length - 1; i >= 0; i--) {
    const f = flashes[i]; f.t += dt; f.m.scale.setScalar(1 + f.t * 16); f.m.material.opacity = Math.max(0, 1 - f.t * 2.2);
    if (f.t > 0.5) { scene.remove(f.m); f.m.geometry.dispose(); f.m.material.dispose(); flashes.splice(i, 1); }
  }
  flashLight.intensity = Math.max(0, flashLight.intensity - dt * 30);
}
const tracers = [];
function tracer(a, b, color = 0xffe08a) {
  const g = new T.BufferGeometry().setFromPoints([a, b]); const l = new T.Line(g, new T.LineBasicMaterial({ color, transparent: true }));
  scene.add(l); tracers.push({ l, t: 0.07 });
}
function updateTracers(dt) { for (let i = tracers.length - 1; i >= 0; i--) { const t = tracers[i]; t.t -= dt; t.l.material.opacity = t.t / 0.07; if (t.t <= 0) { scene.remove(t.l); t.l.geometry.dispose(); t.l.material.dispose(); tracers.splice(i, 1); } } }

/* ================= pickups ================= */
const pickups = [];
const cashMat = new T.MeshStandardMaterial({ color: 0x2ecc71, emissive: 0x1e8449, emissiveIntensity: 0.6, roughness: 0.5 });
const healthMat = new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xff3333, emissiveIntensity: 0.8 });
function addPickup(type, x, z, value, missionTag) {
  const g = new T.Group();
  if (type === 'cash') { box(g, 0.7, 0.3, 0.4, cashMat, 0, 0, 0); box(g, 0.72, 0.06, 0.12, M(0xf1c40f), 0, 0, 0, false); }
  else { box(g, 0.7, 0.22, 0.22, healthMat, 0, 0, 0); box(g, 0.22, 0.7, 0.22, healthMat, 0, 0, 0); }
  const glow = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: type === 'cash' ? 0x55ff88 : 0xff5555, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); glow.scale.setScalar(2.4); g.add(glow);
  g.position.set(x, groundY(x, z) + 1, z); scene.add(g);
  const p = { type, g, x, z, value, missionTag, respawn: 0 }; pickups.push(p); return p;
}
function randomSidewalk() { const bx = (Math.random() * N) | 0, bz = (Math.random() * N) | 0; const p = { bx, bz, t: Math.random() * 220 }; pedPosAt(p, _pt); return [_pt.x, _pt.z]; }
for (let i = 0; i < 14; i++) { const [x, z] = randomSidewalk(); addPickup('cash', x, z, Math.round(rand(100, 600) / 10) * 10); }
for (const [x, z] of [[blockMin(1) + 24, blockMin(1) + 3], [blockMin(5) + 30, blockMin(3) + 2], [blockMin(2) + 30, blockMin(6) + 30], [PIER.x, PIER.z1 - 40]]) addPickup('health', x, z, 50);
function cashPop(pos, amt) { const pk = addPickup('cash', pos.x + rand(-1, 1), pos.z + rand(-1, 1), Math.round(amt)); pk.temp = 30; }
function updatePickups(dt, time) {
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i];
    if (p.temp !== undefined) { p.temp -= dt; if (p.temp <= 0) { scene.remove(p.g); pickups.splice(i, 1); continue; } }
    if (p.respawn > 0) { p.respawn -= dt; if (p.respawn <= 0) p.g.visible = true; continue; }
    p.g.rotation.y = time * 2; p.g.position.y = groundY(p.x, p.z) + 1 + Math.sin(time * 3 + i) * 0.15;
    const r = P.car ? 3.2 : 1.6;
    if (dist2(P.pos.x, P.pos.z, p.x, p.z) < r * r) {
      if (p.type === 'cash') { addMoney(p.value); sfx.pickup(); toast('+' + fmtMoney(p.value)); }
      else { if (P.health >= 100) continue; P.health = Math.min(100, P.health + p.value); sfx.pickup(); toast('+ Health'); }
      if (p.missionTag && mission) mission.data.collected = (mission.data.collected || 0) + 1;
      if (p.missionTag || p.temp !== undefined) { scene.remove(p.g); pickups.splice(i, 1); } else { p.g.visible = false; p.respawn = 90; }
    }
  }
}

/* ================= markers ================= */
function makeMarker(color) {
  const g = new T.Group();
  const cyl = new T.Mesh(new T.CylinderGeometry(2.2, 2.2, 2.6, 32, 1, true), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.32, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
  cyl.position.y = 1.3; g.add(cyl);
  const ring = new T.Mesh(new T.RingGeometry(1.9, 2.3, 32), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: T.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g.add(ring);
  const arrow = new T.Mesh(new T.ConeGeometry(0.6, 1.2, 4), new T.MeshBasicMaterial({ color })); arrow.rotation.x = Math.PI; arrow.position.y = 4; g.add(arrow);
  g.userData.arrow = arrow; g.visible = false; scene.add(g); return g;
}
const objMarker = makeMarker(0xffc23a), nextMarker = makeMarker(0x4fb3ff);
const targetArrows = [0, 1, 2].map(() => { const a = new T.Mesh(new T.ConeGeometry(0.7, 1.4, 4), new T.MeshBasicMaterial({ color: 0xff3b3b })); a.rotation.x = Math.PI; a.visible = false; scene.add(a); return a; });
function setMarker(m, x, z, scale = 1) { m.visible = true; m.position.set(x, groundY(x, z), z); m.scale.set(scale, 1, scale); }

/* ================= audio ================= */
const A = { ctx: null, on: true, radio: true };
function initAudio() {
  if (A.ctx) { if (A.ctx.state === 'suspended') A.ctx.resume(); return; }
  try { A.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  const c = A.ctx; A.master = c.createGain(); A.master.gain.value = A.on ? 0.55 : 0; A.master.connect(c.destination);
  A.eng1 = c.createOscillator(); A.eng1.type = 'sawtooth'; A.eng2 = c.createOscillator(); A.eng2.type = 'square';
  A.engF = c.createBiquadFilter(); A.engF.type = 'lowpass'; A.engF.frequency.value = 500; A.engG = c.createGain(); A.engG.gain.value = 0;
  A.eng1.connect(A.engF); A.eng2.connect(A.engF); A.engF.connect(A.engG); A.engG.connect(A.master); A.eng1.start(); A.eng2.start();
  A.sir = c.createOscillator(); A.sir.type = 'triangle'; A.sirG = c.createGain(); A.sirG.gain.value = 0; A.sir.connect(A.sirG); A.sirG.connect(A.master); A.sir.start();
  const len = c.sampleRate; A.noise = c.createBuffer(1, len, c.sampleRate); const d = A.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  A.music = c.createGain(); A.music.gain.value = 0; A.music.connect(A.master); A.nextBeat = c.currentTime + 0.1; A.step = 0;
}
function noiseHit(dur, freq, vol, type = 'lowpass') {
  if (!A.ctx || !A.on) return; const c = A.ctx, t = c.currentTime;
  const s = c.createBufferSource(); s.buffer = A.noise; const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; const g = c.createGain();
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f); f.connect(g); g.connect(A.master); s.start(t); s.stop(t + dur + 0.05);
}
function tone(freq, dur, vol, type = 'sine', drop, dest) {
  if (!A.ctx || !A.on) return; const c = A.ctx, t = c.currentTime; const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
  if (drop) o.frequency.exponentialRampToValueAtTime(drop, t + dur); const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(dest || A.master); o.start(t); o.stop(t + dur + 0.05);
}
const sfx = {
  gun: (v = 1) => { noiseHit(0.22, 2400, 0.8 * v); tone(140, 0.15, 0.5 * v, 'sine', 50); },
  crash: (v = 1) => { noiseHit(0.45, 700, 0.9 * v); tone(80, 0.3, 0.5 * v, 'sine', 35); },
  explosion: (v = 1) => { noiseHit(1.8, 380, 1.3 * v); tone(70, 1.2, 0.9 * v, 'sine', 25); },
  horn: (v = 1) => { tone(392, 0.35, 0.2 * v, 'square'); tone(494, 0.35, 0.16 * v, 'square'); },
  pickup: () => { tone(880, 0.12, 0.25); setTimeout(() => tone(1320, 0.18, 0.25), 90); },
  pass: () => { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.4, 0.25, 'triangle'), i * 140)); },
  fail: () => { [392, 311, 233].forEach((f, i) => setTimeout(() => tone(f, 0.5, 0.25, 'sawtooth'), i * 200)); },
  whoosh: () => noiseHit(0.9, 900, 0.5, 'bandpass'),
};
const STATIONS = [
  { name: 'DSAT FM', bpm: 96, ch: [[110, 130.8, 164.8], [87.3, 110, 130.8], [130.8, 164.8, 196], [98, 123.5, 146.8]], kick: [0, 8, 10], snare: [4, 12], bass: [0, 3, 6, 10, 14], hat: 2, lead: 'square' },
  { name: 'DESI DHOL', bpm: 116, ch: [[98, 123.5, 146.8], [98, 116.5, 146.8], [87.3, 110, 130.8], [98, 123.5, 146.8]], kick: [0, 3, 6, 8, 11, 14], snare: [2, 5, 10, 13], bass: [0, 8], hat: 1, lead: 'sawtooth' },
  { name: 'RAAT LOFI', bpm: 74, ch: [[82.4, 98, 123.5], [110, 130.8, 164.8], [73.4, 87.3, 110], [98, 123.5, 146.8]], kick: [0, 7, 10], snare: [4, 12], bass: [0, 10], hat: 4, lead: 'sine' },
  { name: 'NEON DRIVE', bpm: 124, ch: [[110, 130.8, 164.8], [130.8, 164.8, 196], [98, 123.5, 146.8], [87.3, 110, 130.8]], kick: [0, 4, 8, 12], snare: [4, 12], bass: [2, 3, 6, 7, 10, 11, 14, 15], hat: 2, lead: 'triangle' },
];
const inClubNow = () => !!curHouse && curHouse.id === 'club', radioSt = () => STATIONS[inClubNow() ? 3 : A.station || 0];
function nextStation() { if (!A.radio) { A.radio = true; A.station = 0; } else if ((A.station || 0) + 1 < STATIONS.length) A.station = (A.station || 0) + 1; else A.radio = false; toast(A.radio ? '♪ ' + radioSt().name : 'Radio off'); }
function musicTick() {
  const c = A.ctx, ST = radioSt(), CHORDS = ST.ch; const stepDur = 60 / ST.bpm / 4;
  while (A.nextBeat < c.currentTime + 0.15) {
    const t = A.nextBeat, s = A.step % 16, bar = Math.floor(A.step / 16) % 4, ch = CHORDS[bar];
    const play = (freq, dur, vol, type, drop) => { const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t); if (drop) o.frequency.exponentialRampToValueAtTime(drop, t + dur); const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); g.connect(A.music); o.start(t); o.stop(t + dur + 0.02); };
    if (ST.kick.includes(s)) play(120, 0.3, 0.9, 'sine', 40);
    if (ST.snare.includes(s)) { const n = c.createBufferSource(); n.buffer = A.noise; const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1500; const g = c.createGain(); g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18); n.connect(f); f.connect(g); g.connect(A.music); n.start(t, Math.random() * 0.5); n.stop(t + 0.2); }
    if (ST.hat === 1 || s % ST.hat === 1) { const n = c.createBufferSource(); n.buffer = A.noise; const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000; const g = c.createGain(); g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05); n.connect(f); f.connect(g); g.connect(A.music); n.start(t, Math.random() * 0.5); n.stop(t + 0.06); }
    if (ST.bass.includes(s)) play(ch[0] / 2, stepDur * 2.2, 0.4, 'sawtooth');
    if (s === 0) ch.forEach((f) => play(f * 2, stepDur * 15, 0.06, 'triangle'));
    if (s % 4 === 2) play(ch[(s / 4 + bar) % 3 | 0] * 4, stepDur * 1.5, 0.05, ST.lead);
    A.nextBeat += stepDur; A.step++;
  }
}
function updateAudio(dt, time) {
  if (!A.ctx) return; const c = A.ctx, t = c.currentTime;
  const car = P.car && P.car.alive ? P.car : null;
  const sp = car ? Math.abs(fwdSpeed(car)) : 0; const gear = (sp % 14) / 14; const rpm = car ? 0.25 + gear * 0.6 + sp / 160 : 0;
  A.eng1.frequency.setTargetAtTime(40 + rpm * 120, t, 0.05); A.eng2.frequency.setTargetAtTime(20 + rpm * 60, t, 0.05);
  A.engF.frequency.setTargetAtTime(300 + rpm * 900 + (keys.KeyW ? 300 : 0), t, 0.1);
  A.engG.gain.setTargetAtTime(car ? 0.09 + rpm * 0.05 : 0, t, 0.1);
  let pd = Infinity; for (const v of vehicles) if (v.role === 'police' && v.alive) pd = Math.min(pd, Math.hypot(v.pos.x - P.pos.x, v.pos.z - P.pos.z));
  A.sir.frequency.setTargetAtTime(760 + Math.sin(time * 5) * 260, t, 0.02);
  A.sirG.gain.setTargetAtTime(pd < 220 ? 0.07 * (1 - pd / 220) : 0, t, 0.1);
  const musicOn = (car && A.radio && !mission?.data?.noRadio) || inClubNow();
  A.music.gain.setTargetAtTime(musicOn ? 0.22 : 0, t, 0.4);
  if (musicOn || A.music.gain.value > 0.01) musicTick(); else A.nextBeat = t + 0.05;
}

/* ================= input ================= */
const keys = Object.create(null);
let pointerLocked = false, fireHeld = false, aimHeld = false, runLock = false;
let camYaw = Math.PI, camPitch = 0.28, camDistMode = 0, lastMouse = 0;
let isTouch = matchMedia('(pointer: coarse)').matches;
// a touch-screen laptop reports itself as a touch device: the first real mouse movement switches to mouse controls
addEventListener('pointermove', (e) => { if (!isTouch || e.pointerType !== 'mouse' || !(e.movementX || e.movementY)) return; isTouch = false; document.body.classList.remove('is-touch'); $('touch').hidden = true; }, true);
// when the browser refuses to lock the mouse, moving it still turns the camera; holding it at the screen edge keeps turning
let lockFailed = false, edgeX = 0;
const softLook = () => started && !pointerLocked && !isTouch && !freeCursor && !uiOpen();
function lockRefused() { lockFailed = true; if (document.pointerLockElement || !started || uiOpen() || isTouch) return; $('mouseHint').textContent = 'Move the mouse to look around · click the game for full mouse control'; $('mouseHint').hidden = false; clearTimeout(lockRefused.t); lockRefused.t = setTimeout(() => { if (!freeCursor) $('mouseHint').hidden = true; }, 4000); }
document.addEventListener('pointerlockerror', lockRefused);
document.addEventListener('mouseleave', () => { edgeX = 0; });
function edgeLook(dt) { if (edgeX && !wwOpen && softLook()) { camYaw -= edgeX * 2.2 * dt * SET.sens; lastMouse = performance.now(); } }
addEventListener('keydown', (e) => {
  if (!started) return;
  if (cheatOpen) { if (e.code === 'Escape') closeCheats(); return; }
  if (talkOpen) { if (e.code === 'Escape') closeTalk(); return; }
  if (shopOpen) { if (e.code === 'Escape' || e.code === 'KeyE') closeShop(); return; }
  if (mpOpen) { if (e.code === 'Escape') closeMp(); return; }
  if (setOpen) { if (e.code === 'Escape') closeSettings(); return; }
  if (modeOpen) { if (e.code === 'Escape') closeModes(); return; }
  if (phoneOpen) { if (e.code === 'Escape' || e.code === 'KeyU') closePhone(); return; }
  if (e.code === 'KeyU' && !paused && !e.repeat) { openPhone(); return; }
  if (e.code === 'KeyV' && !e.repeat) { vcToggleMic(); return; }
  if (e.code === 'KeyK' && !e.repeat) { vcToggleSpk(); return; }
  if (e.code === 'KeyO' && !paused && !e.repeat) { openModes(); return; }
  if (e.code === 'KeyX' && !buildMode && !e.repeat) { holster(); return; }
  if (e.code === 'KeyG' && !P.car && !e.repeat) { if (P.ride) endRide(); else if (taxi && taxi.board(true)) { /* in the cab */ } else if (!curHouse) { const v = nearestRideable(4.2); if (v) startRide(v); else toast('No car with a driver nearby'); } return; }
  if (chatOpen) return;
  if (e.code === 'Escape' && !e.repeat && softLook()) { setPaused(true); return; }
  if (e.code === 'KeyJ' && !paused && !e.repeat) { e.preventDefault(); openMp(); return; }
  if (e.code === 'Enter' && !paused && !e.repeat) { e.preventDefault(); openChat(); return; }
  if (e.code === 'CapsLock' && !e.repeat) { runLock = !runLock; toast(runLock ? 'Auto-run ON (CapsLock)' : 'Auto-run OFF'); }
  if (e.code === 'KeyT' && !paused && !e.repeat) { const t = talkTarget(); if (t) { e.preventDefault(); openTalk(t); } return; }
  if (e.code === 'KeyF' && !paused) { e.preventDefault(); openCheats(); return; }
  if (e.code === 'KeyQ' && !paused) { if (!e.repeat) openWeaponWheel(); return; }
  if (e.code === 'Tab') { e.preventDefault(); if (!e.repeat) showWheel(true); keys.Tab = true; return; }
  if (keys[e.code] && e.repeat) return;
  keys[e.code] = true;
  if (paused) return;
  if (e.code === 'KeyE') { if (!tryShop()) toggleVehicle(); }
  if (e.code === 'KeyB') toggleBuild();
  if (e.code === 'KeyX' && buildMode) deleteNearestItem();
  if (e.code === 'Digit1') switchTo('daniyal'); if (e.code === 'Digit2') switchTo('jarvis'); if (e.code === 'Digit3') switchTo('yarwish');
  if (e.code === 'KeyM') toggleBigMap();
  if (e.code === 'Digit4') useItem('med'); if (e.code === 'Digit5') useItem('energy'); if (e.code === 'KeyY') toggleTow();
  if (e.code === 'KeyR' && !buildMode && smashLocked()) { /* window broken */ } else if (e.code === 'KeyR' && buildMode) { buildRot = (buildRot + 1) % 4; refreshGhost(); } else if (e.code === 'KeyR') { if (P.car) nextStation(); }
  if (e.code === 'KeyH' && P.car) { sfx.horn(0.6); if (bol) bol.event('horn'); alertPeds(P.pos, 12); }
  if (e.code === 'KeyN' && !P.car && !P.heli && !P.ride && !e.repeat) P.crouch = !P.crouch;
  if (e.code === 'KeyC') camDistMode = (camDistMode + 1) % 3;
  if (e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', (e) => {
  keys[e.code] = false;
  if (e.code === 'Tab') { e.preventDefault(); showWheel(false); }
  if (e.code === 'KeyQ') closeWeaponWheel();
});
addEventListener('wheel', (e) => { if (!started || paused || cheatOpen) return; if (buildMode) { buildIdx = (buildIdx + (e.deltaY > 0 ? 1 : -1) + FURN_KEYS.length) % FURN_KEYS.length; refreshGhost(); } else cycleWeapon(e.deltaY > 0 ? 1 : -1); }, { passive: true });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; fireHeld = false; });
canvas.addEventListener('mousedown', (e) => {
  if (!started || paused || cheatOpen) return;
  if (!pointerLocked && !isTouch) { freeCursor = false; $('mouseHint').hidden = true; relockMouse(); if (!lockFailed) return; }
  if (e.button === 0 && buildMode) { placeItem(); return; }
  if (e.button === 0) { fireHeld = true; firePressed = true; } if (e.button === 2) aimHeld = true;
});
addEventListener('mouseup', (e) => { if (e.button === 0) fireHeld = false; if (e.button === 2) aimHeld = false; });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => {
  if (paused) return;
  if (!pointerLocked) { if (!softLook()) { edgeX = 0; return; } const q = e.clientX / innerWidth; edgeX = q < 0.06 ? q / 0.06 - 1 : q > 0.94 ? (q - 0.94) / 0.06 : 0; } else edgeX = 0;
  if (wwOpen) { wwVec.x += e.movementX; wwVec.y += e.movementY; updateWheelSel(); return; }
  camYaw -= e.movementX * 0.0024 * SET.sens; camPitch = clamp(camPitch + e.movementY * 0.0022 * SET.sens, -0.35, 1.2); lastMouse = performance.now();
});
const uiOpen = () => phoneOpen || paused || cheatOpen || talkOpen || shopOpen || mpOpen || chatOpen || setOpen || modeOpen || !$('bigMap').hidden;
let freeCursor = false, lockAskT = 0;
function relockMouse() {
  if (isTouch || !started || uiOpen() || freeCursor || document.pointerLockElement === canvas) return;
  const now = performance.now(); if (now - lockAskT < 300) return; lockAskT = now;
  try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(lockRefused); } catch (e) { /* needs a click/key first */ }
}
let uiClosedT = 0;
function uiClosed() { uiClosedT = performance.now(); relockMouse(); }
document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === canvas;
  if (pointerLocked) { lockFailed = false; edgeX = 0; freeCursor = false; $('mouseHint').hidden = true; return; }
  if (!started || isTouch || uiOpen() || freeCursor) return;
  if (performance.now() - uiClosedT < 2000) { $('mouseHint').textContent = 'Click the game (or press any key) to control the camera again'; $('mouseHint').hidden = false; relockMouse(); return; }
  setPaused(true);
});
// any key press or click brings the mouse back into the game automatically
addEventListener('keydown', (e) => { if (e.code === 'AltLeft' || e.code === 'AltRight') return; setTimeout(relockMouse, 0); }, true);
addEventListener('mousedown', (e) => { if (e.target.closest && e.target.closest('button, input, #carCtl, #vcBar, .cheat-box, .talk-box')) return; setTimeout(relockMouse, 0); }, true);
// Alt = free the cursor (to click on-screen buttons) without pausing; Alt again or click the world = lock again
addEventListener('keydown', (e) => {
  if (!started || isTouch || (e.code !== 'AltLeft' && e.code !== 'AltRight') || e.repeat) return;
  e.preventDefault();
  if (document.pointerLockElement === canvas) { freeCursor = true; document.exitPointerLock(); $('mouseHint').hidden = false; }
  else { freeCursor = false; $('mouseHint').hidden = true; relockMouse(); }
});
setInterval(() => { if (!document.pointerLockElement && freeCursor && !$('mouseHint').hidden) $('mouseHint').hidden = false; }, 1000);
if (isTouch) {
  document.body.classList.add('is-touch');
  document.querySelectorAll('#touch button').forEach((b) => {
    const k = b.dataset.key;
    const down = (e) => { e.preventDefault(); if (k === 'Fire') fireHeld = true; else if (k === 'KeyE') toggleVehicle(); else keys[k] = true; };
    const up = (e) => { e.preventDefault(); if (k === 'Fire') fireHeld = false; else keys[k] = false; };
    b.addEventListener('touchstart', down); b.addEventListener('touchend', up); b.addEventListener('touchcancel', up);
  });
  let lastTX = null, lastTY = null;
  canvas.addEventListener('touchstart', (e) => { const t = e.touches[0]; lastTX = t.clientX; lastTY = t.clientY; });
  canvas.addEventListener('touchmove', (e) => { const t = e.touches[0]; if (lastTX !== null) { camYaw -= (t.clientX - lastTX) * 0.006; camPitch = clamp(camPitch + (t.clientY - lastTY) * 0.004, -0.35, 1.2); lastMouse = performance.now(); } lastTX = t.clientX; lastTY = t.clientY; e.preventDefault(); }, { passive: false });
}

/* ================= HUD helpers ================= */
let toastT = 0, bannerT = 0, subT = 0, subQueue = [], damageT = 0;
function toast(msg, d = 2.2) { const el = $('toast'); el.textContent = msg; el.hidden = false; toastT = d; }
function banner(title, sub, color, d = 4) { $('bannerTitle').textContent = title; $('bannerTitle').style.color = color || ''; $('bannerSub').textContent = sub || ''; $('banner').hidden = false; bannerT = d; }
function say(lines) { subQueue.push(...lines); if (subT <= 0) nextSub(); }
const SPEAKER_COL = { DANIYAL: '#4fb3ff', JARVIS: '#5fdc7a', YARWISH: '#ffb547', AMENDA: '#ff6fae' };
function nextSub() {
  const el = $('subtitle'); const l = subQueue.shift(); if (!l) { el.hidden = true; subT = 0; return; }
  el.innerHTML = ''; const b = document.createElement('b'); b.textContent = l[0] + ':'; b.style.color = SPEAKER_COL[l[0]] || '#fff';
  el.append(b, document.createTextNode(l[1])); el.hidden = false; subT = 1.6 + l[1].length * 0.055;
}
function addMoney(n) { P.money = Math.max(0, P.money + n); const el = $('money'); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); save(); }
function hurtPlayer(n) { if (godT > 0) return; P.health -= n; P.hurtT = 0; damageT = 0.5; if (P.health <= 0) playerDown('FLATLINED'); }
function setObjective(text) { $('missionText').textContent = text; }

/* ================= save ================= */
const progress = { daniyal: 0, jarvis: 0, yarwish: 0 };
function save() { try { localStorage.setItem('dsatcity_save', JSON.stringify({ money: { daniyal: players.daniyal.money, jarvis: players.jarvis.money, yarwish: players.yarwish.money }, progress })); } catch (e) { /* storage blocked */ } }
function load() {
  try { const s = JSON.parse(localStorage.getItem('dsatcity_save') || 'null'); if (!s) return; for (const k in players) { if (s.money && typeof s.money[k] === 'number') players[k].money = s.money[k]; if (s.progress && typeof s.progress[k] === 'number') progress[k] = s.progress[k]; } } catch (e) { /* ignore */ }
}
load();

/* ================= player actions ================= */
function nearestVehicle(r) {
  let best = null, bd = r * r;
  for (const v of vehicles) { if (!v.alive || v.role === 'player') continue; const d = Math.max(0, Math.sqrt(dist2(v.pos.x, v.pos.z, P.pos.x, P.pos.z)) - (v.cfg.boat ? 3 : 0)) ** 2; if (d < bd) { bd = d; best = v; } }
  return best;
}
function enterVehicle(v) {
  if (v.role === 'traffic' || v.role === 'tour' || (v.role === 'police' && v.driverMesh.visible) || v.role === 'target' || v.role === 'racer') {
    const side = { x: v.pos.x + Math.cos(v.heading) * 2.3, z: v.pos.z - Math.sin(v.heading) * 2.3 };
    const p = spawnPedAt(side.x, side.z); p.state = 'flee'; p.timer = 6; p.from = { x: P.pos.x, z: P.pos.z };
    if (v.role === 'traffic') addHeat(1); else if (v.role === 'police') addHeat(5);
    if (v.role === 'traffic') v.vel.set(Math.sin(v.heading) * v.speed, 0, Math.cos(v.heading) * v.speed);
    if (v.mission === 'target') { /* stealing the target's car also works */ }
  } else if (v.kind === 'police') addHeat(4);
  v.driverMesh.visible = false; v.role = 'player'; v.stun = 0; P.car = v;
  const h = P.human; v.group.add(h); h.position.set(0.42, v.cfg.H + 0.33 - 1.47, v.cfg.cab[3] + 0.1); h.rotation.set(0, 0, 0); seatHuman(h);
  if (HUMAN) { v.driverMesh.visible = true; v.driverMesh.children[0].material = M(P.def.look.shirt); }
  if (v.cfg.two) v.driverMesh.children[0].material = M(P.def.look.shirt);
  setTimeout(updateCarCtl, 0);
  headSpot.parent?.remove(headSpot); v.group.add(headSpot); headSpot.position.set(0, 0.9, v.cfg.L / 2); headSpot.target.position.set(0, 0, v.cfg.L / 2 + 25); v.group.add(headSpot.target);
}
function spawnPedAt(x, z) { const p = spawnPed(false); p.pos.set(x, groundY(x, z), z); p.bx = clamp(Math.floor((x + HALF) / CELL), 0, N - 1); p.bz = clamp(Math.floor((z + HALF) / CELL), 0, N - 1); return p; }
function exitVehicle(force) {
  const v = P.car; if (!v) return;
  if (!force && Math.abs(fwdSpeed(v)) > 10) { toast('Slow down to get out'); return; }
  const h = P.human; v.group.remove(h); scene.add(h); v.driverMesh.visible = false; if (h.userData.model) h.userData.model.visible = true;
  const lx = Math.cos(v.heading), lz = -Math.sin(v.heading);
  P.pos.set(v.pos.x + lx * 2.2, 0, v.pos.z + lz * 2.2);
  if (!canGo(P.pos.x, P.pos.z) || pointBlocked(P.pos.x, 1, P.pos.z)) P.pos.set(v.pos.x - lx * 2.2, 0, v.pos.z - lz * 2.2);
  if (v.cfg.boat) shore: for (const r of [2.5, 4, 6, 8]) for (let a = 0; a < 12; a++) { const x = v.pos.x + Math.cos(a * 0.5236) * r, z = v.pos.z + Math.sin(a * 0.5236) * r; if (!isSea(x, z) && !pointBlocked(x, 1, z)) { P.pos.set(x, 0, z); break shore; } }
  P.y = groundY(P.pos.x, P.pos.z); P.face = v.heading; h.rotation.set(0, v.heading, 0);
  if (v.role === 'player') v.role = v.alive ? 'parked' : 'wreck';
  if (v.mission === 'amenda' && v.alive) v.role = 'parked';
  P.car = null; headSpot.intensity = 0;
  vpad.steer = vpad.gas = vpad.brake = 0; vpad.boost = vpad.hb = false; updateCarCtl();
}
function toggleVehicle() {
  if (switching || playerDownT > 0) return;
  if (flying) { planeInteract(); return; }
  if (rail && rail.board()) return;
  { const pl = nearGate(); if (pl && !P.car && !P.heli) { boardPlane(pl); return; } }
  if (P.heli) { exitHeli(false); return; }
  if (P.ride) { endRide(); return; }
  if (P.car) { exitVehicle(false); return; }
  if (taxi && taxi.board()) return;
  if (tryDoor()) return;
  if (curHouse) return;
  if (nearHeli()) { enterHeli(); return; }
  if (tryTakeCharCar()) return;
  const v = nearestVehicle(3.6); if (v) { if (v.locked) startPick(v); else enterVehicle(v); }
}
const headSpot = new T.SpotLight(0xfff0d0, 0, 70, 0.55, 0.55, 1.4); scene.add(headSpot); scene.add(headSpot.target);

const raycaster = new T.Raycaster(); let shootables = [], fireCD = 0;
function rebuildShootables() {
  shootables = blockers.slice(); for (const p of peds) shootables.push(p.h); for (const v of vehicles) shootables.push(v.group); for (const r of MP.remotes.values()) { shootables.push(r.h); if (r.car) shootables.push(r.car.group); } shootDirty = false;
}
const _from = new T.Vector3(), _to = new T.Vector3();
/* ================= weapons ================= */
const WEAPONS = {
  fist: { name: 'FISTS', icon: '✊', cd: 0.45, melee: true },
  pistol: { name: 'PISTOL', icon: '🔫', cd: 0.22, dmg: 9, ped: 4, spread: 0.004, pellets: 1, range: 180, vol: 1 },
  smg: { name: 'SMG', icon: '⚡', cd: 0.075, auto: true, dmg: 6, ped: 3, spread: 0.025, pellets: 1, range: 120, vol: 0.7 },
  shotgun: { name: 'SHOTGUN', icon: '💥', cd: 0.85, dmg: 8, ped: 7, spread: 0.08, pellets: 8, range: 45, vol: 1.4 },
  rifle: { name: 'ASSAULT RIFLE', icon: '🎖️', cd: 0.11, auto: true, dmg: 9, ped: 4, spread: 0.012, pellets: 1, range: 220, vol: 0.9 },
  sniper: { name: 'SNIPER RIFLE', icon: '🎯', cd: 1.1, dmg: 70, ped: 9, spread: 0, pellets: 1, range: 600, vol: 1.5 },
  mg: { name: 'MACHINE GUN', icon: '🔥', cd: 0.06, auto: true, dmg: 11, ped: 5, spread: 0.022, pellets: 1, range: 220, vol: 0.9 },
  elec: { name: 'ELECTRIC GUN', icon: '🌩️', cd: 0.55, elec: true },
  minigun: { name: 'MINIGUN', icon: '⚙️', cd: 0.035, auto: true, dmg: 7, ped: 5, spread: 0.035, pellets: 1, range: 200, vol: 0.6 },
  rpg: { name: 'ROCKET LAUNCHER', icon: '🚀', cd: 1.3, proj: 'rocket' },
  grenade: { name: 'GRENADES', icon: '💣', cd: 0.9, proj: 'grenade' },
};
const WORDER = Object.keys(WEAPONS);
let firePressed = false;
const ownsWeapon = (w) => w === 'fist' || P.ammo[w] > 0;
function giveAllWeapons() { for (const w of WORDER) P.ammo[w] = w === 'fist' ? Infinity : w === 'rpg' || w === 'grenade' ? 60 : 999; }
function cycleWeapon(dir) {
  const owned = WORDER.filter(ownsWeapon); let i = owned.indexOf(P.weapon); if (i < 0) i = 0;
  P.weapon = owned[(i + dir + owned.length) % owned.length]; toast(WEAPONS[P.weapon].icon + ' ' + WEAPONS[P.weapon].name, 1.2);
}
function muzzle() {
  if (P.car) _from.set(P.car.pos.x, P.car.pos.y + 1.4, P.car.pos.z);
  else _from.set(P.pos.x + Math.sin(P.face) * 0.5 - Math.cos(P.face) * 0.3, P.y + 1.45, P.pos.z + Math.cos(P.face) * 0.5 + Math.sin(P.face) * 0.3);
  return _from;
}
function fire() {
  if (fireCD > 0 || playerDownT > 0 || switching || buildMode || wwOpen) return;
  const id = P.weapon, w = WEAPONS[id];
  if (id !== 'fist' && !(P.ammo[id] > 0)) { P.weapon = 'fist'; toast('Out of ammo — switched to fists'); return; }
  fireCD = w.cd; if (id !== 'fist' && P.ammo[id] !== Infinity) P.ammo[id]--; if (id !== 'fist') skillGain('shoot', 0.04);
  if (w.melee) { if (!P.car) punch(); return; }
  muzzle();
  if (w.elec) { zap(); return; }
  raycaster.setFromCamera({ x: 0, y: 0 }, camera);
  if (w.proj) {
    launchProjectile(w.proj, _from.clone(), raycaster.ray.direction.clone());
    if (w.proj === 'rocket') { sfx.whoosh(); noiseHit(0.4, 900, 0.7); } else tone(320, 0.1, 0.2, 'triangle');
    alertPeds(P.pos, 40); return;
  }
  if (shootDirty) rebuildShootables();
  let nearPeople = false; for (const p of peds) if (p.state !== 'down' && dist2(p.pos.x, p.pos.z, P.pos.x, P.pos.z) < 900) { nearPeople = true; break; }
  const from = _from.clone();
  for (let k = 0; k < w.pellets; k++) {
    const spr = w.spread * (1 - SK.shoot / 200); raycaster.setFromCamera({ x: (Math.random() * 2 - 1) * spr, y: (Math.random() * 2 - 1) * spr }, camera); raycaster.far = w.range;
    const hits = raycaster.intersectObjects(shootables, true);
    let hit = null;
    for (const h of hits) { const e = h.object.userData.entity; if (e && (e === P.car || e === P.ride)) continue; if (P.human.getObjectById(h.object.id)) continue; if (h.point.distanceTo(camera.position) < 3) continue; hit = h; break; }
    if (hit) _to.copy(hit.point); else _to.copy(raycaster.ray.origin).addScaledVector(raycaster.ray.direction, w.range);
    if (k < 4) tracer(from, _to.clone());
    if (k === 0 && mpOn()) mpSend({ t: 'fx', id: MP.id, a: [from.x, from.y, from.z], b: [_to.x, _to.y, _to.z] });
    if (hit) {
      const e = hit.object.userData.entity;
      for (let i = 0; i < 3; i++) emit('spark', _to.x, _to.y, _to.z, rand(-3, 3), rand(1, 4), rand(-3, 3), 0.25, 0.35);
      if (e && e.isRemote) mpHit(e, w.dmg * 0.9);
      else if (e && e.isPed) knockPed(e, raycaster.ray.direction.x, raycaster.ray.direction.z, w.ped, true);
      else if (e && e.isVehicle) { damageVehicle(e, w.dmg, true); if (e.role === 'police') addHeat(1); else if (e.role === 'traffic' && e.alive) { e.stun = 1; e.vel.set(Math.sin(e.heading) * e.speed, 0, Math.cos(e.heading) * e.speed); } }
    }
  }
  sfx.gun(w.vol); flashLight.position.copy(from); flashLight.intensity = 4; flashLight.distance = 12;
  if (nearPeople && !curHouse) addHeat(0.4);
  alertPeds(P.pos, 45);
}
function punch() {
  const fx = Math.sin(P.face), fz = Math.cos(P.face); let best = null, bd = 4;
  for (const p of peds) { if (p.state === 'down') continue; const dx = p.pos.x - P.pos.x, dz = p.pos.z - P.pos.z, d2 = dx * dx + dz * dz; if (d2 < bd && dx * fx + dz * fz > 0) { bd = d2; best = p; } }
  tone(110, 0.08, 0.3, 'square');
  if (best) { knockPed(best, fx, fz, hulkT > 0 ? 26 : 5, true); noiseHit(0.15, 600, 0.5); if (hulkT > 0) shake = 0.3; }
  else if (hulkT > 0) superPunchCars(fx, fz);
}
const projectiles = [];
const rocketGeo = new T.CylinderGeometry(0.08, 0.08, 0.8, 6); rocketGeo.rotateX(Math.PI / 2);
const grenadeGeo = new T.SphereGeometry(0.14, 8, 6);
function launchProjectile(type, from, dir) {
  const m = new T.Mesh(type === 'rocket' ? rocketGeo : grenadeGeo, M(type === 'rocket' ? 0x55602f : 0x2f3b1f));
  m.position.copy(from); m.lookAt(from.clone().add(dir)); scene.add(m);
  const vel = dir.clone().multiplyScalar(type === 'rocket' ? 70 : 17); if (type === 'grenade') vel.y += 5;
  projectiles.push({ type, m, vel, t: 0 });
  if (type === 'rocket' && mpOn()) mpSend({ t: 'rocket', id: MP.id, a: [from.x, from.y, from.z], d: [dir.x, dir.y, dir.z] });
}
function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i]; p.t += dt; const pos = p.m.position;
    if (p.type === 'grenade') p.vel.y -= 20 * dt;
    const ox = pos.x, oz = pos.z; pos.addScaledVector(p.vel, dt);
    const gy = groundY(pos.x, pos.z); let boom = false;
    if (p.type === 'rocket') {
      if (Math.random() < 0.8) emit('smoke', pos.x, pos.y, pos.z, 0, 0.5, 0, 0.8, 0.8);
      if (pos.y <= gy + 0.05 || pointBlocked(pos.x, pos.y, pos.z) || p.t > 5) boom = true;
      for (const v of vehicles) if (!boom && v !== (p.enemy ? p.owner : P.car) && v.alive && dist2(v.pos.x, v.pos.z, pos.x, pos.z) < 6 && pos.y < v.pos.y + 2.2) boom = true;
      if (p.enemy && !boom && !P.car && dist2(P.pos.x, P.pos.z, pos.x, pos.z) < 2.5 && pos.y < P.y + 2.2) boom = true;
      if (p.enemy && !boom && P.heli && HELI.pos.distanceTo(pos) < 4) boom = true;
      for (const q of peds) if (!boom && q.state !== 'down' && dist2(q.pos.x, q.pos.z, pos.x, pos.z) < 1.4 && pos.y < q.pos.y + 2) boom = true;
    } else {
      if (pos.y < gy + 0.14) { pos.y = gy + 0.14; p.vel.y = -p.vel.y * 0.35; p.vel.x *= 0.6; p.vel.z *= 0.6; }
      if (pointBlocked(pos.x, pos.y, pos.z)) { pos.x = ox; pos.z = oz; p.vel.x *= -0.4; p.vel.z *= -0.4; }
      p.m.rotation.x += dt * 8;
      if (p.t > 2.4) boom = true;
    }
    if (boom) { scene.remove(p.m); projectiles.splice(i, 1); if (p.remote) explosion(pos.x, pos.y, pos.z); else if (p.enemy) { blast(pos.x, pos.y, pos.z, false); if (P.car && dist2(P.car.pos.x, P.car.pos.z, pos.x, pos.z) < 64) hurtPlayer(12); if (P.heli && HELI.pos.distanceTo(pos) < 8) crashHeli(); } else { blast(pos.x, pos.y, pos.z, true); mpBlastHits(pos.x, pos.z); if (p.type !== 'rocket') mpSend({ t: 'boom', id: MP.id, x: pos.x, y: pos.y, z: pos.z }); } }
  }
}
function blast(x, y, z, byPlayer) {
  explosion(x, y, z);
  for (const v of vehicles.slice()) { if (!v.alive) continue; const d = Math.sqrt(dist2(v.pos.x, v.pos.z, x, z)); if (d < 10) damageVehicle(v, 30 + 90 * (1 - d / 10), byPlayer); }
  for (const p of peds) { if (p.state === 'down') continue; const d = Math.sqrt(dist2(p.pos.x, p.pos.z, x, z)); if (d < 9) knockPed(p, p.pos.x - x, p.pos.z - z, 4 + 14 * (1 - d / 9), byPlayer); }
  const pd = Math.sqrt(dist2(P.pos.x, P.pos.z, x, z)); if (pd < 7 && !P.car) hurtPlayer(70 * (1 - pd / 7));
  if (byPlayer && !curHouse) addHeat(2);
  alertPeds({ x, z }, 60);
}

/* weapon wheel (hold Q) */
let wwOpen = false, wwSel = 'pistol'; const wwVec = { x: 0, y: 0 };
function renderWheel() {
  const ring = $('wwRing'); ring.innerHTML = ''; const n = WORDER.length;
  WORDER.forEach((id, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2; const el = document.createElement('div');
    el.className = 'ww-item' + (ownsWeapon(id) ? '' : ' off') + (id === wwSel ? ' sel' : '');
    el.style.left = (330 + Math.cos(a) * 262) + 'px'; el.style.top = (250 + Math.sin(a) * 202) + 'px';
    const ic = document.createElement('i'); ic.textContent = ownsWeapon(id) ? WEAPONS[id].icon : '+'; const am2 = P.ammo[id], b2 = document.createElement('b'); b2.textContent = !ownsWeapon(id) ? '' : id === 'fist' ? 'UNARMED' : am2 === Infinity ? '∞' : am2; el.append(ic, b2); ring.append(el);
  });
  $('wwName').textContent = wwSel === 'fist' ? 'UNARMED' : WEAPONS[wwSel].name; { const it = P.items || { med: 2, energy: 2 }; $('wwMed').textContent = it.med; $('wwEnergy').textContent = it.energy; }
  const am = P.ammo[wwSel]; $('wwAmmo').textContent = !ownsWeapon(wwSel) ? 'not owned — try cheat ALLGUNS' : wwSel === 'fist' ? '' : 'ammo ' + (am === Infinity ? '∞' : am);
}
function openWeaponWheel() { if (buildMode || switching || playerDownT > 0) return; wwOpen = true; wwVec.x = wwVec.y = 0; wwSel = P.weapon; $('weaponWheel').hidden = false; renderWheel(); }
function updateWheelSel() {
  if (Math.hypot(wwVec.x, wwVec.y) < 25) return;
  const n = WORDER.length; const a = Math.atan2(wwVec.y, wwVec.x) + Math.PI / 2;
  const idx = ((Math.round((a / (Math.PI * 2)) * n) % n) + n) % n; if (WORDER[idx] !== wwSel) { wwSel = WORDER[idx]; renderWheel(); }
  const l = Math.hypot(wwVec.x, wwVec.y); if (l > 120) { wwVec.x *= 120 / l; wwVec.y *= 120 / l; }
}
function closeWeaponWheel() {
  if (!wwOpen) return; wwOpen = false; $('weaponWheel').hidden = true;
  if (ownsWeapon(wwSel)) P.weapon = wwSel; else toast('You do not have that weapon yet');
  last = performance.now();
}

/* ================= cheat codes (press F) ================= */
let godT = 0, nitroT = 0, jumpT = 0, flashT = 0, cheatOpen = false;
function spawnCheatCar(kind, color) {
  if (curHouse) { toast('Go outside first'); return; }
  const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
  let x = P.pos.x + fx * 6, z = P.pos.z + fz * 6; const c = { x, z }; collideCircle(c, 2.5);
  const v = createVehicle(kind, color, c.x, c.z, camYaw + Math.PI / 2, 'parked'); v.driverMesh.visible = false;
}
const CHEATS = [
  { code: 'GODMODE', num: '1000', desc: 'Invincible for 5 minutes — police bullets, crashes and explosions do nothing, no arrests', fn: () => { godT = 300; P.health = 100; } },
  { code: 'ALLGUNS', num: '1111', desc: 'All weapons with full ammo', fn: () => giveAllWeapons() },
  { code: 'RICHBOY', num: '2222', desc: '+$1,000,000 cash', fn: () => addMoney(1000000) },
  { code: 'HEALME', num: '3333', desc: 'Full health + repair your car', fn: () => { P.health = 100; if (P.car) { P.car.health = 100; P.car.fireT = 0; } } },
  { code: 'NOCOPS', num: '4444', desc: 'Clear your wanted level', fn: () => { clearWanted(); } },
  { code: 'HOTSTUFF', num: '5555', desc: '+2 wanted stars (more cops!)', fn: () => setWantedMin(Math.min(5, wanted + 2)) },
  { code: 'SPORTCAR', num: '6000', desc: 'Spawn a VORTEX GT sports car', fn: () => spawnCheatCar('sport', pick([0xe63232, 0xf1c40f, 0x2e86de, 0x111111])) },
  { code: 'MUSCLE', num: '6001', desc: 'Spawn a BRAWLER muscle car', fn: () => spawnCheatCar('muscle', pick([0x111111, 0xd35400, 0x1e8449])) },
  { code: 'COPCAR', num: '6002', desc: 'Spawn a police INTERCEPTOR', fn: () => spawnCheatCar('police', 0x101318) },
  { code: 'BIGSUV', num: '6003', desc: 'Spawn a BASTION SUV', fn: () => spawnCheatCar('suv', pick([0x14161a, 0xf2f2f2, 0x5d6d7e])) },
  { code: 'TAXI', num: '6004', desc: 'Spawn a CITY CAB', fn: () => spawnCheatCar('taxi', 0xf5c518) },
  { code: 'VAN', num: '6005', desc: 'Spawn a HAULER van', fn: () => spawnCheatCar('van', 0xf2f2f2) },
  { code: 'TANK', num: '6011', desc: 'Spawn your own IRONCLAD tank (click = cannon)', fn: () => spawnCheatCar('tank', 0x4b5a32) },
  { code: 'CHOPPER', num: '6010', desc: 'Your helicopter lands next to you', fn: () => { const fx = Math.sin(P.face), fz = Math.cos(P.face); const c = { x: P.pos.x + fx * 10, z: P.pos.z + fz * 10 }; collideCircle(c, 6); spawnHeli(c.x, c.z, P.face); } },
  { code: 'RAINY', num: '9100', desc: 'Rain storm with thunder', fn: () => setWeather('rain') },
  { code: 'SUNNY', num: '9101', desc: 'Clear blue sky', fn: () => setWeather('clear') },
  { code: 'FOGGY', num: '9102', desc: 'Thick fog', fn: () => setWeather('fog') },
  { code: 'BIKE', num: '6007', desc: 'Spawn a SPEEDSTER motorbike', fn: () => spawnCheatCar('bike', pick([0xe63232, 0x111111, 0x2e86de, 0xf1c40f])) },
  { code: 'WARCAR', num: '6006', desc: 'Spawn WARHOG armed car (click = guns, right-click = rockets)', fn: () => spawnCheatCar('warcar', 0x3d4a2f) },
  { code: 'NITRO', num: '7000', desc: 'Super fast car for 5 minutes', fn: () => { nitroT = 300; } },
  { code: 'SUPERJUMP', num: '7001', desc: 'Super jump for 5 minutes', fn: () => { jumpT = 300; } },
  { code: 'FLASH', num: '7002', desc: 'Super running speed for 5 minutes', fn: () => { flashT = 300; } },
  { code: 'BOOM', num: '8000', desc: 'Blow up every car near you', fn: () => { for (const v of vehicles.slice()) if (v !== P.car && v.alive && dist2(v.pos.x, v.pos.z, P.pos.x, P.pos.z) < 1600) explodeVehicle(v, false); } },
  { code: 'PANIC', num: '8001', desc: 'Everyone on the street runs away', fn: () => alertPeds(P.pos, 9999) },
  { code: 'MIDNIGHT', num: '9000', desc: 'Jump to midnight', fn: () => { gameMin = 0; } },
  { code: 'NOON', num: '9001', desc: 'Jump to midday', fn: () => { gameMin = 720; } },
  { code: 'SUNSET', num: '9002', desc: 'Jump to sunset', fn: () => { gameMin = 18 * 60 + 20; } },
  { code: 'SKIPIT', num: '9900', desc: 'Pass the current story mission', fn: () => { if (mission) passMission(); else toast('No mission running'); } },
];
function buildCheatList() {
  const list = $('cheatList'); list.innerHTML = '';
  for (const c of CHEATS) {
    const row = document.createElement('button'); row.type = 'button'; row.className = 'cheat-row';
    const b = document.createElement('b'); b.textContent = c.code; const n = document.createElement('code'); n.textContent = c.num; const d = document.createElement('span'); d.textContent = c.desc;
    row.append(b, n, d); row.addEventListener('click', () => tryCheat(c.code)); list.append(row);
  }
}
buildCheatList();
function openCheats() {
  if (switching) return;
  cheatOpen = true; for (const k in keys) keys[k] = false; fireHeld = false; aimHeld = false;
  $('cheatPanel').hidden = false; $('cheatMsg').textContent = ''; $('cheatInput').value = '';
  if (document.pointerLockElement) document.exitPointerLock();
  setTimeout(() => $('cheatInput').focus(), 30);
}
function closeCheats() {
  cheatOpen = false; $('cheatPanel').hidden = true; $('cheatInput').blur(); last = performance.now();
  if (!isTouch) canvas.requestPointerLock?.();
}
function tryCheat(raw) {
  const c = String(raw).toUpperCase().replace(/\s+/g, '');
  const ch = CHEATS.find((x) => x.code === c || x.num === c);
  const msg = $('cheatMsg');
  if (!ch) { msg.textContent = 'Wrong code — check the list below'; msg.classList.add('bad'); tone(160, 0.25, 0.25, 'sawtooth'); return; }
  msg.classList.remove('bad');
  try { ch.fn(); } catch (e) { console.warn(e); }
  sfx.pickup(); banner('CHEAT ACTIVATED', ch.desc, '#ffb547', 2.6); closeCheats();
}
$('cheatInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); tryCheat(e.target.value); } else if (e.key === 'Escape') closeCheats(); e.stopPropagation(); });
$('cheatGo').addEventListener('click', () => tryCheat($('cheatInput').value));
$('cheatClose').addEventListener('click', () => closeCheats());
const fmtT = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
function cheatTimerHtml() {
  const out = [];
  if (godT > 0) out.push('<span>🛡 GOD MODE ' + fmtT(godT) + '</span>');
  if (nitroT > 0) out.push('<span>🔥 NITRO ' + fmtT(nitroT) + '</span>');
  if (jumpT > 0) out.push('<span>⬆ SUPER JUMP ' + fmtT(jumpT) + '</span>');
  if (flashT > 0) out.push('<span>⚡ FLASH ' + fmtT(flashT) + '</span>');
  if (flyT > 0) out.push('<span>🦸 FLY ' + fmtT(flyT) + '</span>');
  if (hulkT > 0) out.push('<span>💪 SUPER PUNCH ' + fmtT(hulkT) + '</span>');
  return out.join('');
}
function updateCheatTimers(dt) {
  const tick = (v, name) => { if (v > 0 && v - dt <= 0) toast(name + ' ended'); return Math.max(0, v - dt); };
  flyT = tick(flyT, 'Flying'); hulkT = tick(hulkT, 'Super punch');
  godT = tick(godT, 'God mode'); nitroT = tick(nitroT, 'Nitro'); jumpT = tick(jumpT, 'Super jump'); flashT = tick(flashT, 'Flash');
}

/* ================= enterable houses + furniture building ================= */
const FURN = {
  sofa: { name: 'Sofa', make(g) { const c = M(0x3d5a80, { roughness: 0.9 }); box(g, 2.2, 0.45, 0.9, c, 0, 0.32, 0); box(g, 2.2, 0.62, 0.22, c, 0, 0.76, -0.34); box(g, 0.22, 0.36, 0.9, c, -1.0, 0.62, 0); box(g, 0.22, 0.36, 0.9, c, 1.0, 0.62, 0); box(g, 0.9, 0.12, 0.6, M(0x5b7fb0), -0.5, 0.6, 0.05); box(g, 0.9, 0.12, 0.6, M(0x5b7fb0), 0.5, 0.6, 0.05); } },
  armchair: { name: 'Armchair', make(g) { const c = M(0x7b4b2a, { roughness: 0.8 }); box(g, 1, 0.45, 0.9, c, 0, 0.32, 0); box(g, 1, 0.62, 0.2, c, 0, 0.76, -0.35); box(g, 0.18, 0.34, 0.9, c, -0.45, 0.62, 0); box(g, 0.18, 0.34, 0.9, c, 0.45, 0.62, 0); } },
  bed: { name: 'Bed', make(g) { const f = M(0x5b3a22); box(g, 1.8, 0.35, 2.2, f, 0, 0.2, 0); box(g, 1.7, 0.25, 2.1, M(0xf2f2f2), 0, 0.5, 0); box(g, 1.72, 0.08, 1.3, M(0x8e44ad), 0, 0.66, 0.35); box(g, 1.2, 0.15, 0.4, M(0xffffff), 0, 0.7, -0.75); box(g, 1.8, 1.1, 0.12, f, 0, 0.6, -1.1); } },
  table: { name: 'Table', make(g) { const w = M(0x8b5a2b, { roughness: 0.6 }); box(g, 1.6, 0.08, 0.9, w, 0, 0.76, 0); for (const [x, z] of [[-0.7, -0.38], [0.7, -0.38], [-0.7, 0.38], [0.7, 0.38]]) box(g, 0.08, 0.72, 0.08, w, x, 0.36, z); } },
  chair: { name: 'Chair', make(g) { const w = M(0x6d4c2f); box(g, 0.5, 0.06, 0.5, w, 0, 0.46, 0); box(g, 0.5, 0.55, 0.06, w, 0, 0.75, -0.22); for (const [x, z] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) box(g, 0.05, 0.45, 0.05, w, x, 0.22, z); } },
  tv: { name: 'Big TV', make(g) { box(g, 1.8, 0.5, 0.45, M(0x1c1c1c), 0, 0.25, 0); box(g, 1.6, 0.9, 0.06, M(0x050505, { metalness: 0.5, roughness: 0.2 }), 0, 1.0, 0); box(g, 1.5, 0.8, 0.02, new T.MeshStandardMaterial({ color: 0x0a2a4a, emissive: 0x2a7fd4, emissiveIntensity: 0.9 }), 0, 1.0, 0.035, false); } },
  plant: { name: 'Plant', make(g) { box(g, 0.45, 0.45, 0.45, M(0xb5651d), 0, 0.22, 0); const l = new T.Mesh(new T.IcosahedronGeometry(0.55, 1), new T.MeshStandardMaterial({ color: 0x2e7d32, flatShading: true })); l.position.y = 0.95; l.castShadow = true; g.add(l); } },
  lamp: { name: 'Floor lamp', make(g) { box(g, 0.35, 0.05, 0.35, M(0x222222), 0, 0.03, 0); box(g, 0.05, 1.5, 0.05, M(0x222222), 0, 0.78, 0); box(g, 0.45, 0.35, 0.45, new T.MeshStandardMaterial({ color: 0xfff1d0, emissive: 0xffd48a, emissiveIntensity: 1.2 }), 0, 1.6, 0, false); } },
  bookshelf: { name: 'Bookshelf', make(g) { const w = M(0x4e342e); box(g, 1.3, 2, 0.35, w, 0, 1, 0); const cols = [0xc0392b, 0x2980b9, 0x27ae60, 0xf39c12, 0x8e44ad, 0xecf0f1]; for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) box(g, 0.14, 0.32, 0.25, M(cols[(r + i) % 6]), -0.48 + i * 0.19, 0.3 + r * 0.46, 0.06, false); } },
  fridge: { name: 'Fridge', make(g) { box(g, 0.8, 1.9, 0.7, M(0xdfe3e6, { metalness: 0.6, roughness: 0.25 }), 0, 0.95, 0); box(g, 0.04, 0.6, 0.04, M(0x888888), 0.32, 1.2, 0.37, false); } },
  rug: { name: 'Rug', make(g) { box(g, 2.6, 0.02, 1.8, M(0x9c3d2e, { roughness: 1 }), 0, 0.01, 0, false); box(g, 2.2, 0.025, 1.4, M(0xd9b382, { roughness: 1 }), 0, 0.012, 0, false); } },
  pooltable: { name: 'Pool table', make(g) { const w = M(0x5d3a1a); box(g, 2.5, 0.7, 1.4, w, 0, 0.35, 0); box(g, 2.3, 0.06, 1.2, M(0x1e7a3c, { roughness: 1 }), 0, 0.73, 0); } },
  arcade: { name: 'Arcade machine', make(g) { box(g, 0.75, 1.8, 0.7, M(0x6a1b9a), 0, 0.9, 0); box(g, 0.6, 0.45, 0.04, new T.MeshStandardMaterial({ color: 0x111111, emissive: 0x00e5ff, emissiveIntensity: 0.9 }), 0, 1.35, 0.36, false); box(g, 0.6, 0.12, 0.3, M(0x222222), 0, 1.0, 0.45); } },
  safe: { name: 'Money safe', make(g) { box(g, 0.8, 0.9, 0.7, M(0x37474f, { metalness: 0.7, roughness: 0.3 }), 0, 0.45, 0); box(g, 0.2, 0.2, 0.04, M(0xd4af37, { metalness: 0.9, roughness: 0.2 }), 0.15, 0.5, 0.37, false); } },
  gunrack: { name: 'Gun rack', make(g) { box(g, 1.6, 1.4, 0.1, M(0x3e2723), 0, 1.2, 0); for (let i = 0; i < 4; i++) box(g, 0.08, 1.0, 0.08, M(0x111111, { metalness: 0.6 }), -0.55 + i * 0.37, 1.2, 0.09, false); } },
  car: { name: 'Showroom car', make(g) { const c = makeCar('sport', pick([0xe63232, 0xf1c40f, 0x2e86de, 0x111111, 0xffffff])); g.add(c.group); } },
};
const FURN_KEYS = Object.keys(FURN);
function makeFurniture(t) { const g = new T.Group(); (FURN[t] || FURN.plant).make(g); g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return g; }

function doorFromSpawn(px, pz) {
  let best = null, bd = Infinity;
  for (const b of colliders) { const cx = clamp(px, b.minX, b.maxX), cz = clamp(pz, b.minZ, b.maxZ); const d = dist2(px, pz, cx, cz); if (d < bd && b.h > 6) { bd = d; best = { cx, cz }; } }
  const dx = px - best.cx, dz = pz - best.cz, l = Math.hypot(dx, dz) || 1;
  return [best.cx + (dx / l) * 1.3, best.cz + (dz / l) * 1.3, Math.atan2(dx, dz)];
}
const HOUSE_DEFS = [
  { id: 'villa', name: "YARWISH'S VILLA", door: () => [blockMin(0) + 28, blockMin(7) + 37.2, Math.PI], wall: 0xf1ece4, floor: '#8a6a4a',
    items: [['rug', -4, -4.5, 0], ['tv', -4, -7.2, 0], ['sofa', -4, -2.6, 2], ['plant', -9.8, -7, 0], ['lamp', 0.5, -7, 0], ['bed', 7, -5.5, 0], ['table', 4, 3, 0], ['chair', 4, 4.1, 2], ['chair', 4, 1.9, 0], ['bookshelf', 10.4, 2, 3], ['armchair', -8, 2, 1], ['fridge', -10.3, 5.5, 1]] },
  { id: 'apartment', name: "DANIYAL'S APARTMENT", door: () => doorFromSpawn(CHARS.daniyal.spawn[0], CHARS.daniyal.spawn[1]), wall: 0x9c5b45, floor: '#5a4636',
    items: [['bed', 7.5, -5.5, 0], ['tv', -3, -7.2, 0], ['sofa', -3, -3.5, 2], ['arcade', -9.8, -6.5, 1], ['fridge', -10.3, 5.5, 1], ['table', 3, 3, 0], ['plant', 10, 6.5, 0], ['rug', -3, -5, 0]] },
  { id: 'garage', name: "JARVIS' GARAGE", door: () => [blockMin(7) + 19.6, blockMin(4) + 30, -Math.PI / 2], wall: 0x6e737a, floor: '#5b5f66',
    items: [['car', -4, -2, 1], ['gunrack', 0, -7.6, 0], ['safe', 9.8, -6.8, 3], ['table', 6, 2, 0], ['chair', 6, 3.1, 2], ['armchair', 9, 5, 2], ['lamp', 10, 1, 0]] },
  { id: 'hospital', pub: true, name: 'CITY HOSPITAL', door: () => [blockMin(1) + 30, blockMin(1) + 15.2, Math.PI], wall: 0xf4f7f9, floor: '#c9d3d8',
    items: [['bed', -8, -5.6, 0], ['bed', -4, -5.6, 0], ['bed', 0, -5.6, 0], ['bed', 4, -5.6, 0], ['plant', 10, -7, 0], ['plant', -10.2, 6.6, 0], ['table', 6, 3, 0], ['chair', 6, 4.1, 2], ['chair', 7.6, 3, 3], ['armchair', -8, 3, 1], ['armchair', -8, 5.2, 1], ['tv', 9.8, 0, 3], ['lamp', 1, 2, 0], ['fridge', 10.3, 5, 3]] },
  { id: 'police', pub: true, name: 'POLICE STATION', door: () => [blockMin(6) + 30, blockMin(2) + 19.2, Math.PI], wall: 0xb9c4d4, floor: '#4a5566',
    items: [['table', -6, -3, 0], ['chair', -6, -1.9, 2], ['table', -1, -3, 0], ['chair', -1, -1.9, 2], ['bookshelf', -10.4, -3, 1], ['gunrack', 4, -7.6, 0], ['safe', 9.8, -6.8, 3], ['tv', 10.2, 1, 3], ['plant', -10, 6.6, 0], ['armchair', 7, 4.5, 2], ['lamp', 2.5, 3, 0], ['rug', -3.5, 2.5, 0]] },
  { id: 'dawat', pub: true, name: 'DAWAT RESTAURANT', door: () => [377, -159.4, 0], wall: 0xe9d3a6, floor: '#6b3f24',
    items: [['table', -2, 2.5, 0], ['chair', -2, 3.6, 2], ['chair', -2, 1.4, 0], ['table', 3, 2.5, 0], ['chair', 3, 3.6, 2], ['chair', 3, 1.4, 0], ['table', 8, 2.5, 0], ['chair', 8, 3.6, 2], ['chair', 8, 1.4, 0], ['table', 3, -3, 0], ['chair', 3, -1.9, 2], ['table', 8, -3, 0], ['chair', 8, -1.9, 2], ['fridge', -10, -6, 1], ['plant', 10, 6.6, 0], ['plant', -10, 6.6, 0], ['lamp', 10, -6.8, 0], ['tv', 0, -7.2, 0]] },
  { id: 'club', pub: true, name: 'CLUB NEON', door: () => [480, -160.4, 0], wall: 0x1a1226, floor: '#1d1430',
    items: [['sofa', 8.6, -5.4, 0], ['sofa', 8.6, 5.6, 2], ['armchair', -9, 5, 1], ['armchair', -9, 3, 1], ['arcade', -10, -1, 1], ['arcade', -10, 0.6, 1], ['pooltable', 7, 0, 1], ['fridge', -9.8, -6.6, 1], ['plant', 10, -7, 0], ['lamp', -3, -7, 0], ['lamp', 3, -7, 0], ['tv', 0, -7.2, 0]] },
  { id: 'loft', name: 'DSAT TOWER LOFT', door: () => [blockMin(4) + 30, blockMin(3) + 13.6, Math.PI], wall: 0x1d232b, floor: '#3a2f28',
    items: [['pooltable', 4, -3, 0], ['sofa', -5, 2, 2], ['tv', -5, -1.6, 0], ['arcade', 9.8, 5.5, 3], ['plant', -10, -7, 0], ['plant', 10, -7, 0], ['bookshelf', -10.4, 3, 1], ['fridge', 10.3, 1, 3], ['rug', -5, 0.2, 0]] },
  { id: 'hill', name: "DANIYAL'S HILL HOUSE", door: () => [-846, 35.4, 0], wall: 0xf2f0ea, floor: '#b59a78',
    items: [['bed', 7.5, -5.6, 0], ['tv', -3, -7, 0], ['sofa', -3, -2.4, 2], ['arcade', -9.9, 6, 1], ['fridge', 10.2, 5.6, 3], ['plant', 10.2, -7, 0], ['plant', -10.2, -7, 0], ['pooltable', -5.5, 3.6, 0], ['lamp', 5.2, -7, 0]] },
  { id: 'trailer', name: "JARVIS' TRAILER", door: () => [-838, -420.9, 0], wall: 0x8a7a58, floor: '#5d4a34',
    items: [['bed', 6.4, 3, 0], ['tv', -5.2, 1.9, 0], ['armchair', -5.2, 4.6, 2], ['table', 2.4, 3, 1], ['chair', 1.2, 3, 1], ['gunrack', 2.6, 7.3, 2], ['lamp', 4.6, 1.8, 0]] },
];
const HOUSES = [];
let curHouse = null, buildMode = false, buildIdx = 0, buildRot = 0, ghost = null;
const roomLight = new T.PointLight(0xffe6c0, 0, 34, 1.4); scene.add(roomLight);
const ghostMat = new T.MeshBasicMaterial({ color: 0x5fdc7a, transparent: true, opacity: 0.45, depthWrite: false });
function cityViewTex() {
  const c = makeCanvas(512, 128), x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#0b1730'); g.addColorStop(1, '#ff8a4c'); x.fillStyle = g; x.fillRect(0, 0, 512, 128);
  for (let i = 0; i < 40; i++) { const w = rand(12, 34), h = rand(30, 110), bx = rand(0, 512); x.fillStyle = '#0d1118'; x.fillRect(bx, 128 - h, w, h); x.fillStyle = 'rgba(255,214,140,.85)'; for (let k = 0; k < 14; k++) if (Math.random() < 0.5) x.fillRect(bx + rand(2, w - 4), 128 - rand(4, h - 4), 2, 3); }
  return new T.CanvasTexture(c);
}
let homesSave = {};
try { homesSave = JSON.parse(localStorage.getItem('dsatcity_homes') || '{}') || {}; } catch (e) { homesSave = {}; }
function saveHomes() { try { const o = {}; for (const h of HOUSES) o[h.id] = h.items; localStorage.setItem('dsatcity_homes', JSON.stringify(o)); } catch (e) { /* storage blocked */ } }
function spawnItem(h, it) { const g = makeFurniture(it.t); g.position.set(h.ox + it.x, 0, h.oz + it.z); g.rotation.y = (it.r * Math.PI) / 2; scene.add(g); h.objs.push({ it, g }); }
HOUSE_DEFS.forEach((d, idx) => {
  const [dx, dz, face] = d.door();
  const h = { pub: !!d.pub, id: d.id, name: d.name, out: [dx, dz], outFace: face, ox: 2600 + idx * 60, oz: 0, objs: [] };
  const { ox, oz } = h;
  const floorTex = tex(solidTex(d.floor, 900, 0.25, 128, (x, s) => { x.strokeStyle = 'rgba(20,10,0,.45)'; x.lineWidth = 2; for (let i = 0; i <= 8; i++) { x.beginPath(); x.moveTo(0, i * s / 8); x.lineTo(s, i * s / 8); x.stroke(); } }), 6, 4);
  box(scene, 22, 0.2, 16, new T.MeshStandardMaterial({ map: floorTex, roughness: 0.6 }), ox, -0.1, oz);
  const wm = M(d.wall, { roughness: 0.9 });
  box(scene, 22.6, 4.8, 0.3, wm, ox, 2.4, oz - 8); box(scene, 22.6, 4.8, 0.3, wm, ox, 2.4, oz + 8);
  box(scene, 0.3, 4.8, 16, wm, ox - 11, 2.4, oz); box(scene, 0.3, 4.8, 16, wm, ox + 11, 2.4, oz);
  box(scene, 22.6, 0.2, 16.6, M(0xe8e4dc), ox, 4.8, oz);
  for (const [cx, cz, w, dd] of [[ox, oz - 8, 22.6, 0.3], [ox, oz + 8, 22.6, 0.3], [ox - 11, oz, 0.3, 16], [ox + 11, oz, 0.3, 16]]) addCollider(cx, cz, w, dd, 5);
  const win = new T.Mesh(new T.PlaneGeometry(13, 2.6), new T.MeshBasicMaterial({ map: cityViewTex() })); win.position.set(ox, 2.5, oz - 7.84); scene.add(win); WINS.push([h, win]);
  const bars = [box(scene, 13.4, 0.12, 0.2, M(0x222222), ox, 1.15, oz - 7.8, false), box(scene, 13.4, 0.12, 0.2, M(0x222222), ox, 3.85, oz - 7.8, false)]; WINS[WINS.length - 1].push(bars);
  box(scene, 1.7, 2.7, 0.12, M(0x4a3020), ox, 1.35, oz + 7.84, false);
  for (const lx of [-6, 0, 6]) box(scene, 2.2, 0.06, 1.2, new T.MeshBasicMaterial({ color: 0xfff6e0 }), ox + lx, 4.68, oz, false);
  h.exit = [ox, oz + 6.6];
  h.inMarker = makeMarker(0x5fdc7a); setMarker(h.inMarker, ox, oz + 6.6, 0.45);
  h.marker = makeMarker(0x5fdc7a); setMarker(h.marker, dx, dz, 0.5);
  const saved = homesSave[d.id];
  h.items = Array.isArray(saved) ? saved.filter((it) => it && FURN[it.t]) : d.items.map(([t, x, z, r]) => ({ t, x, z, r }));
  h.items.forEach((it) => spawnItem(h, it));
  HOUSES.push(h);
});
function enterHouse(h) {
  curHouse = h; P.pos.set(h.ox, 0, h.oz + 5.2); P.y = 0; P.vy = 0; P.face = Math.PI; camYaw = Math.PI; camPitch = 0.2;
  roomLight.position.set(h.ox, 3.9, h.oz); roomLight.intensity = 1.5;
  if (h.id === 'hospital') { const c = P.health < 100 && ending !== '1' ? 100 : 0; P.health = 100; if (c) addMoney(-c); banner(h.name, c ? 'Doctors treated you — health full (-$100)' : 'Welcome · E at the door to leave', '#ff4d4d', 2.6); }
  else if (h.id === 'police') { P.ammo.pistol = Math.max(P.ammo.pistol || 0, 150); banner(h.name, 'Pistol ammo refilled · E at the door to leave', '#4fb3ff', 2.6); }
  else banner(h.name, h.pub ? 'Welcome · walk to the green marker and press E to leave' : 'Press B to decorate · E at the door to leave', '#5fdc7a', 2.6);
  tone(520, 0.15, 0.2, 'triangle');
}
function exitHouse() {
  const h = curHouse; if (!h) return; if (jail && jail.on && !jail.loose) return;
  if (buildMode) { buildMode = false; refreshGhost(); }
  curHouse = null; roomLight.intensity = 0;
  P.pos.set(h.out[0], 0, h.out[1]); P.y = groundY(h.out[0], h.out[1]); P.face = h.outFace; camYaw = h.outFace; camPitch = 0.25; if (jail) jail.left(h);
}
function tryDoor() {
  if (P.car) return false; if (jail && jail.on && jail.key()) return true;
  if (curHouse) { if (dist2(P.pos.x, P.pos.z, curHouse.exit[0], curHouse.exit[1]) < 5) { exitHouse(); return true; } return false; }
  for (const h of HOUSES) if (dist2(P.pos.x, P.pos.z, h.out[0], h.out[1]) < 7) {
    if (wanted > 0) { toast('Lose the cops before going inside'); return true; }
    if (mission) { toast('Finish the mission first'); return true; }
    if (jail && jail.door(h)) return true; enterHouse(h); return true;
  }
  return false;
}
function toggleBuild() {
  if (!curHouse) { toast('Go inside a house (green door marker) to build'); return; }
  if (curHouse.pub) { toast('You can only decorate your own houses'); return; }
  buildMode = !buildMode; fireHeld = false; refreshGhost();
  if (buildMode) toast('Build mode — scroll to pick furniture, click to place'); else saveHomes();
}
function refreshGhost() {
  if (ghost && ghost.parent) ghost.parent.remove(ghost); ghost = null;
  if (!buildMode) return;
  ghost = makeFurniture(FURN_KEYS[buildIdx]); ghost.traverse((o) => { if (o.isMesh) { o.material = ghostMat; o.castShadow = false; } });
  ghost.rotation.y = (buildRot * Math.PI) / 2; scene.add(ghost);
}
function ghostSpot() {
  const h = curHouse; let x = P.pos.x + Math.sin(camYaw) * 2.8, z = P.pos.z + Math.cos(camYaw) * 2.8;
  x = clamp(Math.round(x * 2) / 2, h.ox - 9.8, h.ox + 9.8); z = clamp(Math.round(z * 2) / 2, h.oz - 7, h.oz + 7); return [x, z];
}
function placeItem() {
  if (!curHouse || !buildMode) return; const [x, z] = ghostSpot();
  const it = { t: FURN_KEYS[buildIdx], x: x - curHouse.ox, z: z - curHouse.oz, r: buildRot };
  curHouse.items.push(it); spawnItem(curHouse, it); saveHomes(); tone(660, 0.1, 0.2, 'triangle');
}
function deleteNearestItem() {
  if (!curHouse) return; const [x, z] = ghostSpot(); let best = -1, bd = 6.5;
  curHouse.objs.forEach((o, i) => { const d = dist2(o.g.position.x, o.g.position.z, x, z); if (d < bd) { bd = d; best = i; } });
  if (best < 0) { toast('Nothing here to remove'); return; }
  const o = curHouse.objs.splice(best, 1)[0]; scene.remove(o.g); curHouse.items.splice(curHouse.items.indexOf(o.it), 1); saveHomes(); tone(220, 0.12, 0.2, 'square');
}
function updateHouses(dt) {
  for (const h of HOUSES) { h.marker.userData.arrow.rotation.y += dt * 2; h.inMarker.userData.arrow.rotation.y += dt * 2; }
  if (curHouse && (curHouse.isPlane || curHouse.isTrain)) return;
  if (!curHouse) {
    if (!P.car) for (const h of HOUSES) if (dist2(P.pos.x, P.pos.z, h.out[0], h.out[1]) < 7) showPrompt('Press E to enter ' + h.name);
    return;
  }
  if (dist2(P.pos.x, P.pos.z, curHouse.exit[0], curHouse.exit[1]) < 5) showPrompt('Press E to go outside');
  else if (!buildMode && !curHouse.pub) showPrompt('Press B to decorate your place');
  if (buildMode && ghost) { const [x, z] = ghostSpot(); ghost.position.set(x, 0, z); }
}

/* ================= character switching ================= */
let switching = null;
function showWheel(on) {
  const w = $('switchWheel'); w.hidden = !on;
  w.querySelectorAll('.sw').forEach((el) => el.classList.toggle('active', el.dataset.k === P.key));
}
document.querySelectorAll('#switchWheel .sw').forEach((el) => el.addEventListener('mousedown', () => switchTo(el.dataset.k)));
function switchTo(k) {
  showWheel(false);
  if (switching || k === P.key || playerDownT > 0) return; if (jail && jail.on) { toast('Pehle jail se niklo!'); return; }
  if (mission) { toast('Finish or fail the current mission first'); return; }
  if (wanted > 0) { toast('Lose the cops before switching'); return; }
  if (P.heli) { toast('Land and get out of the helicopter first'); return; }
  if (flying || rail && rail.riding) { toast(flying ? 'Wait until the plane lands' : 'Pehle train ko pahunchne do'); return; }
  switching = { t: 0, to: k, start: camera.position.clone(), swapped: false }; sfx.whoosh();
}
function updateSwitch(dt) {
  const s = switching; s.t += dt;
  if (s.t < 0.9) { const k = smooth(0, 0.9, s.t); camera.position.set(s.start.x, lerp(s.start.y, 260, k), s.start.z); camera.lookAt(s.start.x, 0, s.start.z + 0.01); }
  else if (!s.swapped) {
    s.swapped = true; const prev = P; P = players[s.to]; for (const v of vehicles.slice()) if (v.role === 'police' || v.role === 'leaving') removeVehicle(v);
    void prev;
    if (P.car) { P.car.role = 'player'; P.car.coming = false; P.car.arrived = false; }          // you take the wheel again
    if (P.ride) { const rv = P.ride; rv.passenger = P; if (charOfCar(rv) && rv.role !== 'traffic') { rv.role = 'chauffeur'; rv.ai = null; } }  // the other character drives you
    camYaw = P.car ? P.car.heading : P.face; updateHudStatic(); sfx.whoosh();
    if (P.car) { headSpot.parent?.remove(headSpot); P.car.group.add(headSpot); P.car.group.add(headSpot.target); headSpot.position.set(0, 0.9, P.car.cfg.L / 2); headSpot.target.position.set(0, 0, P.car.cfg.L / 2 + 25); }
  } else {
    const k = smooth(0.9, 1.9, s.t); const tx = P.car ? P.car.pos.x : P.pos.x, tz = P.car ? P.car.pos.z : P.pos.z;
    camera.position.set(tx, lerp(260, 14, k), tz + lerp(0.01, -8, k)); camera.lookAt(tx, 1, tz);
    if (s.t >= 1.9) { switching = null; if (P.asleep && homes) homes.wake(P); }
  }
}

/* ================= death / busted ================= */
let playerDownT = 0, downKind = '';
function playerDown(kind) {
  if (playerDownT > 0) return;
  if (P.ride) endRide();
  if (P.heli) exitHeli(true);
  playerDownT = 3.6; downKind = kind;
  if (kind === 'FLATLINED') banner('FLATLINED', 'Hospital bill: $500', '#ff4d4d'); else banner('CUFFED', jail ? 'Chalo jail!' : 'Bail: 10% of your cash', '#4fb3ff');
  sfx.fail();
  if (mission) failMission(kind === 'FLATLINED' ? 'You went down.' : 'You got arrested.', true);
  if (P.car) exitVehicle(true);
  if (kind === 'FLATLINED') { const pr = P.human.userData.parts; P.human.rotation.x = -Math.PI / 2; void pr; }
}
/* ================= boats, sea, towing, locked cars, vitals ================= */
const farSea = new T.Mesh(new T.PlaneGeometry(9000, 9000), new T.MeshStandardMaterial({ color: 0x2a6a96, roughness: 0.25, metalness: 0.1 })); farSea.rotation.x = -Math.PI / 2; farSea.position.y = -1.5; scene.add(farSea); farSea.material.polygonOffset = true; farSea.material.polygonOffsetFactor = 3; farSea.material.polygonOffsetUnits = 60;
const COUNTRIES = [['LOS AZULES', 0, 0], ['VERDANTIA', -390, -4550], ['SANDSTONE', -390, -9550], ['FROSTVALE', -390, -14550], ['NEON BAY', -390, -19550]];
if (window.DSAT_RIDES) {
  for (const [k, c, x, z, h] of [['boat', 0xc22f2f, PIER.x + 7.6, SHORE + 34, 0], ['boat', 0x1f5fa8, PIER.x - 7.6, SHORE + 58, Math.PI], ['jetski', 0xf2c230, 40, SHORE + 9, 0], ['jetski', 0x2ea58c, 52, SHORE + 9, 0], ['boat', 0xf07a1c, 560, 350, Math.PI / 2], ['jetski', 0xd9407f, -120, SHORE + 9, 0]]) createVehicle(k, c, x, z, h, 'parked');
  for (const z of [-4550, -9550, -14550, -19550]) createVehicle('boat', 0xf4f4f1, 330, z, 0, 'parked');
}
let landName = 'LOS AZULES', towHint = 0;
function navHint() { // nearest other countries with direction and distance
  const x = P.pos.x, z = P.pos.z, dir = (dx, dz) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(Math.atan2(dx, -dz) / (Math.PI / 4) + 8) % 8];
  return COUNTRIES.map(([n, cx, cz]) => ({ n, dx: cx - x, dz: cz - z, d: Math.hypot(cx - x, cz - z) })).filter((c) => c.d > 900).sort((a, b) => a.d - b.d).slice(0, 2).map((c) => '✈ ' + c.n + ' ' + dir(c.dx, c.dz) + ' ' + (c.d / 1000).toFixed(1) + ' km').join('  ·  ');
}
function startPick(v) { if (P.pick) return; P.pick = { v, t: 0, x: P.pos.x, z: P.pos.z }; tone(900, 0.05, 0.05); }
function smashLocked() {
  if (P.car || P.heli || P.ride || curHouse) return false; const v = nearestVehicle(3.6); if (!v || !v.locked || v.role !== 'parked') return false;
  v.locked = false; v.alarm = 9; P.pick = null; noiseHit(0.35, 2600, 0.4); damageVehicle(v, 6, false); alertPeds(P.pos, 30); addHeat(2); toast('💥 Window smashed. The alarm is on!', 2.5); enterVehicle(v); return true;
}
function toggleTow() {
  const t = P.car; if (!t || !t.cfg.tow) return;
  if (t.towing) { const v = t.towing; t.towing = null; if (coral && coral.lot(v.pos.x, v.pos.z) && t.towDist > 150) { addMoney(150); banner('TOW JOB DONE', '+$150 for bringing the car to the lot', '#ffb547', 2.5); } else toast('Car released', 2); return; }
  const bx = t.pos.x - Math.sin(t.heading) * 6, bz = t.pos.z - Math.cos(t.heading) * 6; let best = null, bd = 30;
  for (const v of vehicles) { if (v === t || v.cfg.boat || v.role !== 'parked') continue; const d = dist2(v.pos.x, v.pos.z, bx, bz); if (d < bd) { bd = d; best = v; } }
  if (!best) { toast('Back up to a parked car first', 2.5); return; } t.towing = best; t.towDist = 0; toast('Hooked! Y = release · bring it to the lot at Coral Plaza for $150', 4);
}
function useItem(k) {
  P.items = P.items || { med: 2, energy: 2 }; const name = k === 'med' ? 'MEDKIT' : 'ENERGY DRINK', cost = k === 'med' ? 100 : 25;
  if (k === 'med' && P.health >= 100) { toast('You are not hurt', 1.5); return; }
  if (P.items[k] > 0) P.items[k]--; else if (P.money >= cost) { addMoney(-cost); toast('Bought a ' + name + ' for $' + cost, 1.5); } else { toast('No ' + name + ' left and not enough cash', 2); return; }
  if (k === 'med') P.health = Math.min(100, P.health + 50); else { P.stam = P.focus = 100; P.tired = false; } sfx.pickup(); if (P.items[k] >= 0) toast((k === 'med' ? '❤ +50 health' : '⚡ Full stamina and focus') + ' · ' + P.items[k] + ' left', 2);
}
function updateRides(dt) {
  farSea.position.x = P.pos.x; farSea.position.z = P.pos.z;
  // stamina and focus
  const st = P.stam == null ? 100 : P.stam; P.stam = clamp(st + (P.sprinting && !P.car && !P.heli && flashT <= 0 ? -6.5 : 14) * dt, 0, 100); if (P.stam <= 0) P.tired = true; else if (P.stam > 25) P.tired = false; P.sprinting = false;
  if (P.focus == null) P.focus = 100; if (keys.KeyZ && !P.soaring && !P.heli && P.focus > 0 && !P.unfocused && !mpOn()) { slowMo = Math.max(slowMo, 0.08); P.focus -= 45 * dt; if (P.focus <= 0) P.unfocused = true; } else { P.focus = Math.min(100, P.focus + 5 * dt); if (!keys.KeyZ) P.unfocused = false; }
  // quiet door opening
  if (P.pick) { const k = P.pick; k.t += dt; if (P.car || P.heli || !k.v.locked || dist2(k.x, k.z, P.pos.x, P.pos.z) > 1) P.pick = null; else if (k.t > 2.2) { k.v.locked = false; P.pick = null; toast('🔓 Door open, nobody noticed', 2); enterVehicle(k.v); } }
  for (const v of vehicles.slice()) {
    if (v.alarm > 0) { const a = v.alarm; v.alarm -= dt; if ((a * 2 | 0) !== (v.alarm * 2 | 0) && dist2(v.pos.x, v.pos.z, P.pos.x, P.pos.z) < 3600) sfx.horn(0.12); }
    if (v.cfg.boat) { const w = v.group.userData.wake; if (w) w.opacity = clamp((Math.abs(fwdSpeed(v)) - 3) / 26, 0, 0.55); if (v === P.car && Math.abs(fwdSpeed(v)) > 26 && v.pos.z < -1750) { v.pos.x += v.vel.x * dt * 1.4; v.pos.z += v.vel.z * dt * 1.4; } continue; }
    if (v.air || !isSea(v.pos.x, v.pos.z)) { v.sink = 0; continue; }
    // cars sink
    v.sink = (v.sink || 0) + dt; v.vel.multiplyScalar(Math.exp(-2.2 * dt)); v.pos.y = seaY(v.pos.x, v.pos.z) - v.sink * 0.75; v.group.position.y = v.pos.y; v.group.rotation.x = Math.min(0.5, v.sink * 0.2);
    if (v === P.car && v.sink > 1.3) { exitVehicle(true); toast('Your car sank. Swim to the shore or find a boat!', 4); }
    if (v.sink > 4.5 && v !== P.car) { if (v.owner && CHARS[v.owner]) { const c = CHARS[v.owner].car; v.pos.set(c[2], groundY(c[2], c[3]), c[3]); v.heading = c[4]; v.vel.set(0, 0, 0); v.sink = 0; v.group.rotation.x = 0; } else if (!v.mission) removeVehicle(v); }
  }
  const t = P.car; if (t && t.cfg.tow) {
    const c = t.towing; if (c && (!c.alive || !vehicles.includes(c))) t.towing = null;
    else if (c) { const hx = t.pos.x - Math.sin(t.heading) * (t.cfg.L / 2 + 0.2), hz = t.pos.z - Math.cos(t.heading) * (t.cfg.L / 2 + 0.2); const a = Math.atan2(hx - c.pos.x, hz - c.pos.z); c.heading += angDiff(c.heading, a) * Math.min(1, dt * 6); c.pos.set(hx - Math.sin(c.heading) * c.cfg.L / 2, t.pos.y, hz - Math.cos(c.heading) * c.cfg.L / 2); c.vel.set(0, 0, 0); syncVehicle(c, dt); c.group.position.y += 0.25; c.group.rotation.x = -0.12; t.towDist += t.vel.length() * dt; if (coral && coral.lot(c.pos.x, c.pos.z) && !promptText) showPrompt('Y: release the car here'); }
    else if (!promptText) showPrompt('Y: hook the car behind you');
  }
  if (P.car && P.car.cfg.boat && !promptText && P.pos.z < 200) showPrompt(navHint().replace(/✈/g, '⛵'));
  // welcome message when you arrive by boat, helicopter or swimming
  if (!curHouse && !flying) { let n = null; const i = REGION_RECTS.findIndex(([a, b, c, d]) => P.pos.x > a && P.pos.x < b && P.pos.z > c && P.pos.z < d); if (i >= 0) n = COUNTRIES[i + 1][0]; else if (P.pos.z > -1600 && !isSea(P.pos.x, P.pos.z)) n = 'LOS AZULES'; if (n && n !== landName) { landName = n; if (P.heli || (P.car && P.car.cfg.boat) || P.swim || P.soaring) banner('WELCOME TO ' + n, 'You crossed the sea', '#4fb3ff', 3); } }
}
function respawnPlayer() {
  if (jail && jail.revive()) { clearWanted(); return; }
  const hospital = [blockMin(1) + 30, blockMin(1) + 2.5], station = [blockMin(6) + 30, blockMin(2) + 2.5];
  let [x, z] = downKind === 'FLATLINED' ? hospital : prison ? prison.release : station;
  { const rg = regionAt(P.pos.x, P.pos.z); if (rg) { const c = rg.clinic(); if (c) { x = c.x; z = c.z; } } }
  if (downKind === 'FLATLINED' || !prison) { const hr = hotelReg[P.key] && HOTELS.find((h) => h.id === hotelReg[P.key]); if (hr) { x = hr.out[0]; z = hr.out[1]; toast('You wake up at ' + hr.name, 3); } }
  const lockUp = downKind !== 'FLATLINED' && jail && prison && x === prison.release[0];
  if (downKind === 'FLATLINED') P.money = Math.max(0, P.money - 500); else if (!lockUp) P.money = Math.floor(P.money * 0.9);
  P.pos.set(x, 0.3, z); P.y = 0.3; P.health = 100; P.human.rotation.set(0, Math.PI, 0); P.face = Math.PI; camYaw = Math.PI;
  if (lockUp) { clearWanted(); jail.arrest(); }
  else if (downKind !== 'FLATLINED' && prison && x === prison.release[0]) { P.pos.y = P.y = 0; toast('You served your time at the State Prison. The gate is open.', 5); }
  clearWanted(); for (const v of vehicles.slice()) if (v.role === 'police' || v.role === 'leaving') removeVehicle(v);
  save();
}

/* ================= missions ================= */
let mission = null, missionCooldown = 0;
const villaMarker = [blockMin(0) + 32, blockMin(7) + 11];
const danMarker = [node(3) + LANE, node(6) + 16];
const garageMarker = [blockMin(7) + 4, blockMin(4) + 30];
const pierEnd = [PIER.x, PIER.z0 + 30];
const RACE_ROUTE = [[3, 6], [3, 2], [6, 2], [6, 7], [8, 7], [8, 8], [1, 8], [1, 6], [3, 6]];
function routeCps(route) {
  const cps = [];
  for (let k = 1; k < route.length; k++) {
    const [ai, aj] = route[k - 1], [bi, bj] = route[k]; const steps = Math.max(Math.abs(bi - ai), Math.abs(bj - aj));
    for (let s = 1; s <= steps; s++) { const i = ai + ((bi - ai) * s) / steps, j = aj + ((bj - aj) * s) / steps; cps.push({ x: node(i), z: node(j), turn: s === steps && k < route.length - 1 }); }
  }
  return cps;
}
const passenger = new T.Group(); box(passenger, 0.4, 0.45, 0.26, M(0xb0124f), 0, 0, 0, false); box(passenger, 0.22, 0.24, 0.22, M(0xe2ae8b), 0, 0.36, 0, false); box(passenger, 0.26, 0.34, 0.1, M(0x3a1f10), 0, 0.33, -0.12, false);
function amendaToCar(v) { if (HUMAN) { v.group.add(passenger); passenger.position.set(-0.42, v.driverMesh.position.y, v.cfg.cab[3] + 0.15); } v.group.add(amenda); amenda.position.set(-0.42, v.cfg.H + 0.33 - 1.47, v.cfg.cab[3] + 0.1); amenda.rotation.set(0, 0, 0); seatHuman(amenda); }
function amendaOut(x, z, face) { if (passenger.parent) passenger.parent.remove(passenger); if (amenda.userData.model) amenda.userData.model.visible = true; if (amenda.parent !== scene) { amenda.parent.remove(amenda); scene.add(amenda); } amenda.position.set(x, groundY(x, z), z); amenda.rotation.set(0, face || 0, 0); animateHuman(amenda, 0, 0); }

const MISSIONS = {
  yarwish: [
    { title: 'Date Night', reward: 2500, where: () => villaMarker,
      start(m) { amendaOut(AMENDA_HOME.x, AMENDA_HOME.z, Math.PI); say([['AMENDA', 'Twenty years, Yarwish. You promised me dinner on the pier tonight.'], ['YARWISH', 'And I keep my promises. Grab your bag — I\'ll bring the car round.'], ['AMENDA', 'The good car. Not the one that smells like your fishing trip.']]); },
      update(m) {
        if (!m.data.inCar) {
          if (!P.car) { setObjective('Get in a car.'); m.mark = null; return; }
          setObjective('Pick up Amenda by the pool.'); m.mark = [AMENDA_HOME.x, AMENDA_HOME.z]; m.markScale = 1.3;
          if (dist2(P.car.pos.x, P.car.pos.z, AMENDA_HOME.x, AMENDA_HOME.z) < 64 && Math.abs(fwdSpeed(P.car)) < 4) {
            m.data.inCar = true; m.data.car = P.car; P.car.mission = 'amenda'; amendaToCar(P.car);
            say([['AMENDA', 'Look at you, on time for once.'], ['YARWISH', 'Seatbelt on. The pier, madam.'], ['AMENDA', 'Drive nice. I did my hair.']]);
          }
          return;
        }
        const car = m.data.car;
        if (!car.alive) return 'Amenda\'s ride got wrecked.';
        if (P.car !== car) { setObjective('Get back in the car — Amenda is waiting.'); m.mark = [car.pos.x, car.pos.z]; return; }
        setObjective('Drive Amenda to Vesper Pier.'); m.mark = pierEnd; m.markScale = 1.6;
        if (dist2(car.pos.x, car.pos.z, pierEnd[0], pierEnd[1]) < 49 && Math.abs(fwdSpeed(car)) < 3) {
          amendaOut(car.pos.x - 2.2, car.pos.z, 0); car.mission = null;
          say([['AMENDA', 'The lights on the wheel… you remembered I love this place.'], ['YARWISH', 'Twenty years. I remember everything.']]);
          return 'pass';
        }
      },
      cleanup(m) { if (m.data.car) m.data.car.mission = null; if (amenda.parent !== scene) amendaOut(AMENDA_HOME.x, AMENDA_HOME.z, Math.PI); } },
    { title: 'The Admirer', reward: 6000, where: () => villaMarker,
      start(m) {
        say([['AMENDA', '(phone) Yarwish, a man in a red Brawler has followed me from the mall to the bank.'], ['YARWISH', 'Stay inside. I\'ll handle him.'], ['AMENDA', 'Don\'t do anything stupid.'], ['YARWISH', 'Only a little stupid.']]);
        let best = null; for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { const d = Math.hypot(node(i) - P.pos.x, node(j) - P.pos.z); if (d > 160 && d < 260 && (!best || Math.random() < 0.3)) best = [i, j]; }
        const [i, j] = best || [4, 4];
        const v = createVehicle('muscle', 0xd91e1e, node(i), node(j), 0, 'target'); v.ai = { i, j, dx: 0, dz: 0 }; v.health = 70; v.driverMesh.visible = true; v.mission = 'target';
        m.data.target = v; m.time = 150;
      },
      update(m) {
        const v = m.data.target;
        if (!v.alive) { say([['YARWISH', '(phone) He won\'t be following anyone for a while, my love.'], ['AMENDA', 'My hero. A slightly scary hero.']]); return 'pass'; }
        if (v.role === 'player') { setObjective('You took his car. Now wreck it!'); }
        else { setObjective('Wreck the red Brawler — ram it or shoot it.'); const d = Math.hypot(v.pos.x - P.pos.x, v.pos.z - P.pos.z); if (d > 420) return 'He got away.'; }
        m.targets = [v]; m.mark = null;
        if (m.time <= 0) return 'Out of time — he got away.';
      },
      updateAI(m, dt) { const v = m.data.target; if (v.alive && v.role === 'target') updateRoadChaser(v, dt, P.car ? P.car.pos : P.pos, 30, true); },
      cleanup(m) { const v = m.data.target; if (v && v.alive && v.role === 'target') { v.role = 'leaving'; } } },
  ],
  daniyal: [
    { title: 'Street Kings', reward: 5000, needCar: true, where: () => danMarker,
      start(m) {
        const car = P.car; car.pos.set(node(3) + LANE, car.pos.y, node(6) + 16); car.vel.set(0, 0, 0); car.heading = Math.PI; camYaw = Math.PI;
        m.data.cps = routeCps(RACE_ROUTE); m.data.idx = 0; m.data.count = 3.99; m.data.noRadio = false;
        m.data.racers = [[-LANE + 0.5, 16], [LANE, 24], [-LANE + 0.5, 24]].map(([ox, oz], n) => { const v = createVehicle('sport', [0x2ecc71, 0xf1c40f, 0x9b59b6][n], node(3) + ox, node(6) + oz, Math.PI, 'racer'); v.driverMesh.visible = true; v.idx = 0; v.top = 33 + n * 1.5; return v; });
        say([['DANIYAL', 'Three crews, one loop around the city. Winner takes the pot.'], ['DANIYAL', 'Let\'s make some noise.']]);
      },
      update(m, dt) {
        const d = m.data;
        if (d.count > 0) { d.count -= dt; const n = Math.ceil(d.count); if (n !== d.lastN) { d.lastN = n; banner(n > 0 ? String(n) : 'GO!', '', '#ffb547', 0.9); tone(n > 0 ? 440 : 880, 0.3, 0.3, 'square'); } setObjective('Get ready…'); m.freeze = d.count > 0; }
        else m.freeze = false;
        if (!P.car) { setObjective('Get back in a car!'); }
        const cp = d.cps[d.idx];
        if (P.car && dist2(P.car.pos.x, P.car.pos.z, cp.x, cp.z) < 110) { d.idx++; tone(1046, 0.12, 0.25, 'triangle'); if (d.idx >= d.cps.length) { say([['DANIYAL', 'Kings of the street, baby!']]); return 'pass'; } }
        const c2 = d.cps[Math.min(d.idx, d.cps.length - 1)], c3 = d.cps[d.idx + 1];
        m.mark = [c2.x, c2.z]; m.markScale = 2.2; m.mark2 = c3 ? [c3.x, c3.z] : null;
        let place = 1; const me = d.idx * 1e4 - Math.hypot(c2.x - P.pos.x, c2.z - P.pos.z);
        for (const r of d.racers) { const rc = d.cps[Math.min(r.idx, d.cps.length - 1)]; const s = r.idx * 1e4 - Math.hypot(rc.x - r.pos.x, rc.z - r.pos.z); if (s > me) place++; if (r.idx >= d.cps.length) return 'A rival crew won the race.'; }
        if (d.count <= 0) setObjective(`Checkpoint ${d.idx + 1}/${d.cps.length}  ·  Position ${place}/${d.racers.length + 1}`);
      },
      updateAI(m, dt) {
        const d = m.data;
        for (const r of d.racers) {
          if (!r.alive || r.role !== 'racer') continue;
          if (d.count > 0) { driveVehicle(r, { throttle: 0, steer: 0, handbrake: true }, dt); continue; }
          const cp = d.cps[Math.min(r.idx, d.cps.length - 1)]; const dd = Math.hypot(cp.x - r.pos.x, cp.z - r.pos.z);
          if (dd < 9 && r.idx < d.cps.length) r.idx++;
          aiDrive(r, cp.x, cp.z, cp.turn && dd < 34 ? 15 : r.top, dt);
        }
      },
      cleanup(m) { for (const r of m.data.racers || []) if (r.role === 'racer') r.role = 'leaving'; } },
    { title: 'Cash Run', reward: 4000, where: () => danMarker,
      start(m) {
        say([['DANIYAL', 'My cousin dropped eight bags of cash all over town. Long story.'], ['DANIYAL', 'Two minutes before the street sweepers do. Go!']]);
        m.data.collected = 0; m.data.tags = [];
        for (let i = 0; i < 8; i++) { let x, z; do { [x, z] = randomSidewalk(); } while (dist2(x, z, P.pos.x, P.pos.z) < 2500); m.data.tags.push(addPickup('cash', x, z, 250, true)); }
        m.time = 130;
      },
      update(m) {
        const left = m.data.tags.filter((p) => pickups.includes(p));
        setObjective(`Collect the cash bags: ${8 - left.length}/8`);
        m.blips = left.map((p) => [p.x, p.z]); m.mark = null;
        if (!left.length) return 'pass';
        if (m.time <= 0) return 'The sweepers got the rest.';
      },
      cleanup(m) { for (const p of m.data.tags || []) { const i = pickups.indexOf(p); if (i >= 0) { scene.remove(p.g); pickups.splice(i, 1); } } } },
  ],
  jarvis: [
    { title: 'Clean Package', reward: 10000, where: () => garageMarker,
      start(m) { say([['JARVIS', 'A client left a case at the docks. We collect it. Nobody opens it.'], ['JARVIS', 'Expect attention. Plan for it.']]); m.data.stage = 0; },
      update(m) {
        const dock = [node(7) + 18, HALF + 24];
        if (m.data.stage === 0) {
          setObjective('Collect the package at the docks.'); m.mark = dock;
          if (dist2(P.pos.x, P.pos.z, dock[0], dock[1]) < (P.car ? 25 : 9)) { m.data.stage = 1; setWantedMin(3); sfx.pickup(); say([['JARVIS', 'Of course the harbor patrol was watching. Lose them.'], ['JARVIS', 'Bring it to the garage — clean. No tail.']]); }
          return;
        }
        if (wanted > 0) { setObjective('Lose the cops, then go to the garage.'); m.mark = null; return; }
        setObjective('Deliver the package to Jarvis\' garage.'); m.mark = garageMarker;
        if (dist2(P.pos.x, P.pos.z, garageMarker[0], garageMarker[1]) < (P.car ? 30 : 9)) { say([['JARVIS', 'Clean. Professional. That is how it\'s done.']]); return 'pass'; }
      } },
    { title: 'Paper Trail', reward: 7000, where: () => garageMarker,
      start(m) {
        say([['JARVIS', 'Three vans carry files with my name in them.'], ['JARVIS', 'Paper burns. So do vans. You have three minutes.']]);
        m.data.vans = []; m.time = 180;
        const spots = [[1, 3], [5, 1], [6, 6], [2, 0], [4, 5], [0, 4]].sort(() => Math.random() - 0.5).slice(0, 3);
        for (const [bx, bz] of spots) { const v = createVehicle('van', 0xe8e8e8, node(bx) + ROAD / 2 - 1.4, blockMin(bz) + 30, 0, 'parked'); v.health = 45; v.mission = 'evidence'; m.data.vans.push(v); }
      },
      update(m) {
        const left = m.data.vans.filter((v) => v.alive);
        setObjective(`Destroy the evidence vans: ${3 - left.length}/3`); m.targets = left; m.mark = null;
        if (!left.length) { say([['JARVIS', 'Ashes. Nothing left to read. Good work.']]); return 'pass'; }
        if (m.time <= 0) return 'Too slow — the files were moved.';
      },
      cleanup(m) { for (const v of m.data.vans || []) v.mission = null; } },
  ],
};
function nextMissionFor(k) { return MISSIONS[k][progress[k]] || null; }
function startMission(def) {
  mission = { def, data: {}, time: null, mark: null, mark2: null, targets: null, blips: null, freeze: false, markScale: 1 };
  def.start(mission);
  $('missionCard').hidden = false; $('missionKicker').textContent = P.def.name + ' · STORY MISSION ' + (progress[P.key] + 1);
  $('missionTitle').textContent = def.title; banner(def.title.toUpperCase(), P.def.name, P.def.color, 2.5);
}
function endMission() {
  if (mission && mission.def.cleanup) mission.def.cleanup(mission);
  mission = null; objMarker.visible = nextMarker.visible = false; targetArrows.forEach((a) => (a.visible = false));
  $('missionTimer').hidden = true; missionCooldown = 6;
}
function passMission() {
  const def = mission.def; addMoney(def.reward); progress[P.key]++; save();
  banner('MISSION PASSED', '+' + fmtMoney(def.reward), '#ffb547'); sfx.pass(); endMission();
  if (!nextMissionFor(P.key)) setTimeout(() => toast(P.def.name + ': all story missions done! Try another character (1-3).', 4), 4200);
}
function failMission(reason, quiet) { if (!mission) return; endMission(); if (!quiet) { banner('MISSION FAILED', reason, '#ff4d4d'); sfx.fail(); } }
function updateMissions(dt) {
  if (CUT) { fireHeld = false; return; }
  if (missionCooldown > 0) missionCooldown -= dt;
  if (!mission) {
    const def = nextMissionFor(P.key); objMarker.visible = false;
    if (def && def.requires && !def.requires()) { $('missionCard').hidden = false; $('missionKicker').textContent = 'FINALE LOCKED'; $('missionTitle').textContent = def.title; setObjective('Pehle Daniyal, Jarvis aur Yarwish teeno ki kahani poori karo (1-2-3 se kirdaar badlo).'); return; }
    if (!def || missionCooldown > 0 || switching) { $('missionCard').hidden = !def; if (def) { $('missionKicker').textContent = 'NEXT MISSION'; $('missionTitle').textContent = def.title; setObjective('Go to the yellow marker on the map.'); } return; }
    const [x, z] = def.where(); setMarker(objMarker, x, z);
    $('missionCard').hidden = false; $('missionKicker').textContent = P.def.name + ' · NEXT MISSION'; $('missionTitle').textContent = def.title; setObjective('Go to the yellow marker on the map.' + (def.needCar ? ' (Bring a car)' : ''));
    const r = P.car ? 5 : 2.6;
    if (dist2(P.pos.x, P.pos.z, x, z) < r * r && playerDownT <= 0) {
      if (def.needCar && !P.car) { showPrompt('You need a car to start this race'); return; }
      startMission(def);
    }
    return;
  }
  if (mission.time !== null) { mission.time -= dt; const t = Math.max(0, mission.time); const el = $('missionTimer'); el.hidden = false; el.textContent = Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0'); el.classList.toggle('low', t < 20); }
  mission.targets = null; mission.blips = null; mission.mark2 = null;
  const r = mission.def.update(mission, dt);
  if (r === 'pass') { passMission(); return; }
  if (typeof r === 'string') { failMission(r); return; }
  if (mission.mark) setMarker(objMarker, mission.mark[0], mission.mark[1], mission.markScale || 1); else objMarker.visible = false;
  if (mission.mark2) setMarker(nextMarker, mission.mark2[0], mission.mark2[1], 1.6); else nextMarker.visible = false;
  targetArrows.forEach((a, i) => { const t = mission.targets && mission.targets[i]; a.visible = !!t; if (t) a.position.set(t.pos.x, t.pos.y + 4.2 + Math.sin(performance.now() / 200) * 0.3, t.pos.z); });
}

/* ================= camera ================= */
let shake = 0; const camPos = new T.Vector3(), camTarget = new T.Vector3();
function updateCamera(dt) {
  if (CUT) { updateCutscene(dt); return; }
  if (P.heli) { heliCamera(dt); return; }
  const car = P.car || P.ride;
  let tx, ty, tz, dist;
  const distMul = [1, 1.45, 0.75][camDistMode];
  if (car) {
    tx = car.pos.x; ty = car.pos.y + 1.6 + Math.max(0, car.cfg.L - 5) * 0.25; tz = car.pos.z;
    const sp = Math.abs(fwdSpeed(car));
    dist = (7.5 + sp * 0.07 + Math.max(0, car.cfg.L - 4.8) * 0.95) * distMul;
    if (performance.now() - lastMouse > 1400 || isTouch) {
      const back = fwdSpeed(car) < -2 ? car.heading + Math.PI : car.dr ? car.heading - car.slip * 0.55 : car.heading;
      camYaw += angDiff(camYaw, back) * Math.min(1, dt * 2.5);
      camPitch += (0.2 - camPitch) * Math.min(1, dt * 2);
    }
    camera.fov += ((62 + Math.min(18, sp * 0.35)) - camera.fov) * Math.min(1, dt * 3);
  } else {
    tx = P.pos.x; ty = P.y + (P.seat ? 1.05 : 1.65) - (P.crouchK || 0) * 0.45; tz = P.pos.z; dist = (aimHeld ? 2.8 : P.seat ? 3.2 : 4.6) * distMul;
    if (isTouch && performance.now() - lastMouse > 1500 && (keys.KeyW || keys.KeyA || keys.KeyD)) camYaw += angDiff(camYaw, P.face) * Math.min(1, dt * 1.5);
    camera.fov += ((aimHeld && P.weapon === 'sniper' ? 16 : aimHeld ? 48 : 62) - camera.fov) * Math.min(1, dt * 6);
  }
  camera.updateProjectionMatrix();
  const side = car ? 0 : 0.55;
  const cx = -Math.sin(camYaw) * Math.cos(camPitch), cy = Math.sin(camPitch), cz = -Math.cos(camYaw) * Math.cos(camPitch);
  const rx = -Math.cos(camYaw), rz = Math.sin(camYaw);
  camTarget.set(tx + rx * side, ty, tz + rz * side);
  let d = dist;
  for (let s = 0.6; s <= dist; s += 0.4) { if (pointBlocked(camTarget.x + cx * s, camTarget.y + cy * s, camTarget.z + cz * s)) { d = Math.max(0.6, s - 0.5); break; } }
  camPos.set(camTarget.x + cx * d, Math.max(groundY(camTarget.x + cx * d, camTarget.z + cz * d) + 0.4, camTarget.y + cy * d), camTarget.z + cz * d);
  if (curHouse && curHouse.isPlane) { // stay inside the fuselage, whichever way it points
    const pl = flying, c = Math.cos(pl.yaw), s = Math.sin(pl.yaw), dx = camPos.x - pl.x, dz = camPos.z - pl.z, lx = clamp(dx * c - dz * s, -1.7, 1.7), lz = clamp(dx * s + dz * c, -12.4, 11.9);
    const [x, z] = planeLocal(pl, lx, lz), fy = curHouse.floorY + Math.sin(pl.pitch || 0) * lz; camPos.set(x, clamp(camPos.y, fy + 0.8, fy + 2.5), z);
  }
  else if (curHouse && curHouse.isTrain) camPos.set(clamp(camPos.x, curHouse.ox - 1.2, curHouse.ox + 1.2), clamp(camPos.y, curHouse.floorY + 0.7, curHouse.floorY + 2.2), clamp(camPos.z, curHouse.oz - 8.6, curHouse.oz + 8.6));
  else if (curHouse) camPos.y = Math.min(camPos.y, 4.0);
  camera.position.copy(camPos);
  if (shake > 0) { camera.position.x += rand(-1, 1) * shake * 0.35; camera.position.y += rand(-1, 1) * shake * 0.35; shake = Math.max(0, shake - dt * 2.5); }
  camera.lookAt(camTarget);
}

/* ================= time of day ================= */
let gameMin = 17 * 60 + 30, night = 0, envTimer = 0, envNight = -1;
const C = (h) => new T.Color(h);
const SKY = { dayTop: C(0x3d7fd6), dayBot: C(0xc6dcef), duskTop: C(0x3a4a7c), duskBot: C(0xff9b5e), nightTop: C(0x040711), nightBot: C(0x101a30) };
const _c1 = new T.Color(), _c2 = new T.Color(), sunDir = new T.Vector3();
function updateSky(dt) {
  gameMin = (gameMin + dt * 2) % 1440;
  const a = ((gameMin - 360) / 720) * Math.PI; const elev = Math.sin(a);
  sunDir.set(Math.cos(a) * 0.85, elev, 0.42).normalize();
  const day = smooth(-0.12, 0.3, elev); night = 1 - day;
  const dusk = (1 - smooth(0.05, 0.42, Math.abs(elev))) * smooth(-0.3, -0.02, elev);
  _c1.copy(SKY.nightTop).lerp(SKY.dayTop, day).lerp(SKY.duskTop, dusk * 0.6);
  _c2.copy(SKY.nightBot).lerp(SKY.dayBot, day).lerp(SKY.duskBot, dusk * 0.85);
  skyMat.uniforms.top.value.copy(_c1); skyMat.uniforms.bottom.value.copy(_c2); skyMat.uniforms.sunDir.value.copy(sunDir); skyMat.uniforms.night.value = night;
  skyMat.uniforms.sunColor.value.setRGB(1, 0.75 + day * 0.2, 0.5 + day * 0.4).multiplyScalar(elev > -0.05 ? 1 : 0);
  scene.fog.color.copy(_c2);
  const sunI = 2.5 * smooth(-0.04, 0.22, elev);
  const moonI = 0.32 * night;
  const ref = P.car ? P.car.pos : P.pos;
  if (sunI >= moonI) { sun.position.set(ref.x + sunDir.x * 220, sunDir.y * 220 + 5, ref.z + sunDir.z * 220); sun.intensity = sunI; sun.color.setRGB(1, 0.78 + day * 0.16, 0.6 + day * 0.24); }
  else { sun.position.set(ref.x - sunDir.x * 220, Math.max(60, -sunDir.y * 220), ref.z - sunDir.z * 220 + 80); sun.intensity = moonI; sun.color.setRGB(0.6, 0.7, 1); }
  sun.target.position.set(ref.x, 0, ref.z);
  hemi.intensity = 0.16 + 0.2 * day; hemi.color.copy(_c1).lerp(C(0xffffff), 0.3); hemi.groundColor.setRGB(0.25 * day + 0.05, 0.22 * day + 0.05, 0.2 * day + 0.07);
  renderer.toneMappingExposure = (0.92 + night * 0.48) * (curHouse && curHouse.id === 'cafe' ? 0.62 : 1);
  if (bloom) { bloom.strength = 0.22 + smooth(0.2, 0.8, night) * 0.7; bloom.threshold = 0.85 - night * 0.2; }
  const wi = 0.02 + smooth(0.15, 0.7, night) * 1.15;
  for (const m of buildingMats) m.emissiveIntensity = wi;
  lampBulbMat.color.setRGB(0.45 + night * 0.55, 0.45 + night * 0.45, 0.45 + night * 0.2);
  lampGlowMat.opacity = smooth(0.3, 0.8, night) * 0.6;
  headMat.emissiveIntensity = 0.3 + night * 2.2; tailMat.emissiveIntensity = 0.4 + night * 1.6;
  ferrisLightMat.color.setHSL((performance.now() / 4000) % 1, 0.9, 0.25 + night * 0.4);
  for (const s of neonSigns) s.material.color.setScalar(0.7 + night * 0.5);
  headSpot.intensity = P.car && P.car.alive ? night * 3.2 : 0;
  envTimer -= dt; if (envTimer <= 0) { envTimer = 3; if (Math.abs(night - envNight) > 0.06) { envNight = night; rebuildEnv(); } }
  const hh = Math.floor(gameMin / 60), mm = Math.floor(gameMin % 60);
  return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
}

/* ================= minimap ================= */
/* ================= DSAT RACEWAY: racing circuit north of the city ================= */
const TRACK = { cx: 0, cz: -480, W: 16, pts: [], tan: [], NP: 420 };
{
  const ctrl = [[-160, 60], [0, 80], [160, 60], [200, 5], [170, -60], [90, -55], [30, -95], [-70, -90], [-150, -60], [-200, 0]];
  const curve = new T.CatmullRomCurve3(ctrl.map(([x, z]) => new T.Vector3(TRACK.cx + x, 0, TRACK.cz + z)), true, 'centripetal');
  let pts = curve.getSpacedPoints(TRACK.NP).slice(0, TRACK.NP);
  // index 0 = start/finish line on the north-facing top straight near x = 0
  let si = 0, bd = Infinity; pts.forEach((p, i) => { const d = Math.hypot(p.x - 0, p.z - (TRACK.cz + 80)); if (d < bd) { bd = d; si = i; } });
  pts = pts.slice(si).concat(pts.slice(0, si));
  TRACK.pts = pts;
  TRACK.tan = pts.map((p, i) => { const a = pts[(i - 1 + TRACK.NP) % TRACK.NP], b = pts[(i + 1) % TRACK.NP]; const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; });
  TRACK.len = curve.getLength();
  const NP = TRACK.NP;
  // ribbon helper: band between lateral offsets o1..o2 (left normal = (-tz, tx))
  function ribbon(o1, o2, y, mat, colorAt) {
    const pos = [], col = [], uv = [], idx = [];
    for (let i = 0; i <= NP; i++) {
      const k = i % NP, p = pts[k], [tx, tz] = TRACK.tan[k], nx = -tz, nz = tx;
      pos.push(p.x + nx * o1, y, p.z + nz * o1, p.x + nx * o2, y, p.z + nz * o2);
      uv.push(0, i * 0.35, 1, i * 0.35);
      if (colorAt) { const c = colorAt(k); col.push(c.r, c.g, c.b, c.r, c.g, c.b); }
      if (i < NP) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    if (colorAt) g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    mat.side = T.DoubleSide; const m = new T.Mesh(g, mat); m.receiveShadow = true; scene.add(m); return m;
  }
  const asphalt = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#2c2f34'; x.fillRect(0, 0, 128, 128); for (let i = 0; i < 900; i++) { const v = 30 + Math.random() * 40; x.fillStyle = 'rgb(' + v + ',' + v + ',' + (v + 4) + ')'; x.fillRect(Math.random() * 128, Math.random() * 128, 2, 2); } const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.encoding = T.sRGBEncoding; return t; })();
  const W = TRACK.W / 2;
  ribbon(-W, W, 0.04, new T.MeshStandardMaterial({ map: asphalt, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2 }));
  const white = new T.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3 });
  ribbon(-W + 0.3, -W + 0.7, 0.05, white); ribbon(W - 0.7, W - 0.3, 0.05, white);
  // red/white kerbs on the corners only
  const turn = pts.map((p, i) => { const a = TRACK.tan[(i - 3 + NP) % NP], b = TRACK.tan[(i + 3) % NP]; return Math.abs(Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1])); });
  const red = new T.Color(0xd62828), wht = new T.Color(0xf4f4f4), grass = new T.Color(0x3f6b34);
  const kerbMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 });
  const kc = (k) => (turn[k] < 0.05 ? grass : ((k / 2) | 0) % 2 ? red : wht);
  ribbon(-W - 1.4, -W, 0.06, kerbMat, kc); ribbon(W, W + 1.4, 0.06, kerbMat, kc);
  // run-off gravel band
  ribbon(W + 1.4, W + 6, 0.02, new T.MeshStandardMaterial({ color: 0xb9a57a, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 }));
  ribbon(-W - 6, -W - 1.4, 0.02, new T.MeshStandardMaterial({ color: 0xb9a57a, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 }));
  // tyre walls on the outside of corners (visual)
  const tyreSpots = []; for (let i = 0; i < NP; i += 2) if (turn[i] > 0.05) for (const s of [-1, 1]) { const p = pts[i], [tx, tz] = TRACK.tan[i]; tyreSpots.push([p.x - tz * s * (W + 7), p.z + tx * s * (W + 7)]); }
  const tyres = new T.InstancedMesh(new T.CylinderGeometry(0.45, 0.45, 0.9, 10), M(0x151515, { roughness: 0.9 }), tyreSpots.length);
  const _m = new T.Matrix4(); tyreSpots.forEach(([x, z], i) => { _m.makeTranslation(x, 0.45, z); tyres.setMatrixAt(i, _m); }); tyres.castShadow = true; scene.add(tyres);
  // chequered start / finish line
  { const c = document.createElement('canvas'); c.width = 128; c.height = 32; const x = c.getContext('2d'); for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#fff'; x.fillRect(i * 8, j * 8, 8, 8); }
    const t = new T.CanvasTexture(c); const line = new T.Mesh(new T.PlaneGeometry(TRACK.W, 2), new T.MeshStandardMaterial({ map: t, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -4 }));
    const p = pts[0], [tx, tz] = TRACK.tan[0]; line.rotation.x = -Math.PI / 2; line.rotation.z = Math.atan2(tx, tz) + Math.PI / 2; line.position.set(p.x, 0.06, p.z); scene.add(line);
    // gantry over the line
    const ang = Math.atan2(tx, tz), nx = -tz, nz = tx, steel = M(0x2a2f36, { metalness: 0.7, roughness: 0.4 });
    for (const s of [-1, 1]) { const post = new T.Mesh(new T.BoxGeometry(0.6, 8, 0.6), steel); post.position.set(p.x + nx * s * (W + 1.5), 4, p.z + nz * s * (W + 1.5)); scene.add(post); addCollider(post.position.x, post.position.z, 0.8, 0.8, 8); }
    const beam = new T.Mesh(new T.BoxGeometry(TRACK.W + 4, 1.2, 0.6), steel); beam.position.set(p.x, 8, p.z); beam.rotation.y = ang + Math.PI / 2; scene.add(beam);
    addSign('DSAT RACEWAY', '#111418', '#ffb547', p.x, 9.4, p.z, 14, 2, ang + Math.PI, true);
    addSign('DSAT RACEWAY', '#111418', '#ffb547', p.x, 9.4, p.z, 14, 2, ang, true);
  }
  // grandstand + pit building in the infield next to the main straight
  {
    const gx = TRACK.cx, gz = TRACK.cz + 80 - W - 16;
    const conc = M(0xbfc4ca, { roughness: 0.9 }), seatC = [0xd62828, 0x1f4fa8, 0xffb547];
    for (let r = 0; r < 7; r++) { const step = new T.Mesh(new T.BoxGeometry(90, 1, 2.2), conc); step.position.set(gx, 0.5 + r * 1, gz - r * 2.2); step.castShadow = step.receiveShadow = true; scene.add(step);
      const seats = new T.Mesh(new T.BoxGeometry(88, 0.4, 0.6), M(seatC[r % 3])); seats.position.set(gx, 1.2 + r * 1, gz - r * 2.2 + 0.4); scene.add(seats); }
    const roof = new T.Mesh(new T.BoxGeometry(92, 0.5, 18), M(0xe8ecf1, { metalness: 0.4 })); roof.position.set(gx, 12, gz - 7); roof.castShadow = true; scene.add(roof);
    for (const sx of [-44, -15, 15, 44]) { const c = new T.Mesh(new T.BoxGeometry(0.5, 12, 0.5), M(0x9aa1a9)); c.position.set(gx + sx, 6, gz - 15.5); scene.add(c); }
    addCollider(gx, gz - 7, 92, 17, 12, '#9aa1a9');
    const pit = new T.Mesh(new T.BoxGeometry(60, 7, 12), M(0x2a3038, { roughness: 0.6 })); pit.position.set(gx + 10, 3.5, gz - 34); pit.castShadow = true; scene.add(pit); blockers.push(pit);
    addCollider(gx + 10, gz - 34, 60, 12, 7, '#2a3038');
    for (let i = 0; i < 6; i++) { const door = new T.Mesh(new T.PlaneGeometry(7, 5), M(i % 2 ? 0x8a1c1c : 0x1d4e89)); door.position.set(gx - 15 + i * 10, 2.6, gz - 27.9); scene.add(door); }
    addSign('PIT LANE', '#111418', '#ffffff', gx + 10, 8.5, gz - 27.8, 12, 2, 0, true);
    // flood-light towers
    for (const [lx, lz] of [[-240, -40], [240, -40], [0, -125], [-120, 108], [120, 108], [100, -115]]) {
      const tw = new T.Mesh(new T.CylinderGeometry(0.35, 0.5, 22, 8), M(0x6a7078)); tw.position.set(TRACK.cx + lx, 11, TRACK.cz + lz); scene.add(tw);
      const hd = new T.Mesh(new T.BoxGeometry(4, 1.6, 0.6), new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4d6, emissiveIntensity: 1.2 })); hd.position.set(TRACK.cx + lx, 22.5, TRACK.cz + lz); hd.lookAt(TRACK.cx, 0, TRACK.cz); scene.add(hd);
      addCollider(TRACK.cx + lx, TRACK.cz + lz, 1.2, 1.2, 22);
    }
  }
  // access road from the city's north edge down to the circuit
  {
    const z0 = node(0) - ROAD / 2, z1 = TRACK.cz + 80 + W + 1.4;
    const road = new T.Mesh(new T.PlaneGeometry(ROAD, z0 - z1), new T.MeshStandardMaterial({ map: asphalt, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2 }));
    road.rotation.x = -Math.PI / 2; road.position.set(0, 0.04, (z0 + z1) / 2); road.receiveShadow = true; scene.add(road);
    for (let z = z1 + 3; z < z0 - 2; z += 8) { const d = new T.Mesh(new T.PlaneGeometry(0.3, 3.5), white); d.rotation.x = -Math.PI / 2; d.position.set(0, 0.05, z); scene.add(d); }
    mapRects.push({ x: -ROAD / 2, z: z1, w: ROAD, d: z0 - z1, c: '#c9ced4' });
  }
}

const MAP = { minX: -HALF - 610, minZ: -HALF - 330, w: 2 * HALF + 1000, h: 2 * HALF + 510 }; // wide enough for Sakura Town in the east
const mapC = makeCanvas(MAP.w, MAP.h);
{
  const x = mapC.getContext('2d'); const X = (wx) => wx - MAP.minX, Z = (wz) => wz - MAP.minZ;
  x.fillStyle = '#2f4430'; x.fillRect(0, 0, MAP.w, MAP.h);
  x.fillStyle = '#d6c08a'; x.fillRect(0, Z(HALF + ROAD / 2), MAP.w, SHORE - HALF);
  x.fillStyle = '#2f6f9f'; x.fillRect(0, Z(SHORE), MAP.w, MAP.h);
  x.fillStyle = '#c9ced4'; x.fillRect(X(-HALF - ROAD / 2), Z(-HALF - ROAD / 2), N * CELL + ROAD, N * CELL + ROAD);
  for (const r of mapRects.filter((r) => r.base)) { x.fillStyle = r.c; x.fillRect(X(r.x), Z(r.z), r.w, r.d); }
  for (const r of mapRects.filter((r) => !r.base)) { x.fillStyle = r.c; x.fillRect(X(r.x), Z(r.z), r.w, r.d); }
  x.lineJoin = 'round'; x.beginPath(); TRACK.pts.forEach((pt, i) => (i ? x.lineTo(X(pt.x), Z(pt.z)) : x.moveTo(X(pt.x), Z(pt.z)))); x.closePath();
  x.strokeStyle = '#d62828'; x.lineWidth = TRACK.W + 4; x.stroke(); x.strokeStyle = '#3a3d42'; x.lineWidth = TRACK.W; x.stroke();
}
const mini = $('minimap'), mctx = mini.getContext('2d');
function blipList() {
  const b = [];
  if (objMarker.visible) b.push({ x: objMarker.position.x, z: objMarker.position.z, c: '#ffc23a', r: 7, edge: true });
  if (nextMarker.visible) b.push({ x: nextMarker.position.x, z: nextMarker.position.z, c: '#4fb3ff', r: 5 });
  if (mission && mission.targets) for (const t of mission.targets) b.push({ x: t.pos.x, z: t.pos.z, c: '#ff3b3b', r: 6, edge: true });
  if (mission && mission.blips) for (const [x, z] of mission.blips) b.push({ x, z, c: '#5fdc7a', r: 5, edge: true });
  if (mission && mission.data.racers) for (const r of mission.data.racers) b.push({ x: r.pos.x, z: r.pos.z, c: '#ffffff', r: 3 });
  const blink = Math.floor(performance.now() / 250) % 2;
  for (const v of vehicles) if (v.role === 'police' && v.alive) b.push({ x: v.pos.x, z: v.pos.z, c: blink ? '#ff3b3b' : '#3b7bff', r: 4 });
  for (const d of DESI_PLACES) b.push({ x: d.x, z: d.z, c: d.c, r: 3, letter: d.l });
  for (const h of HOUSES) b.push({ x: h.out[0], z: h.out[1], c: h.hotel ? '#ffd27a' : h.id === 'hospital' ? '#ff4d4d' : h.id === 'police' ? '#4fb3ff' : '#5fdc7a', r: h.pub ? 6 : 4, letter: h.hotel ? 'H' : h.id === 'hospital' ? '+' : h.id === 'police' ? 'P' : '' });
  if (HELI.alive && !P.heli) b.push({ x: HELI.pos.x, z: HELI.pos.z, c: '#e8edf2', r: 6, letter: 'H' });
  for (const v of vehicles) if (v.coming && v.role === 'chauffeur') { const w = charOfCar(v); if (w) b.push({ x: v.pos.x, z: v.pos.z, c: w.def.color, r: 6, letter: w.def.letter, edge: true }); }
  for (const v of vehicles) if (v.taxi && !v.passenger && v.role === 'chauffeur') b.push({ x: v.pos.x, z: v.pos.z, c: '#f5c518', r: 6, letter: 'T', edge: true });
  for (const v of vehicles) if (v.kind === 'tank' && v.alive && v.role !== 'player') b.push({ x: v.pos.x, z: v.pos.z, c: '#8bc34a', r: 7, letter: '✚', edge: true });
  if (COPTER.g) b.push({ x: COPTER.pos.x, z: COPTER.pos.z, c: '#3b7bff', r: 6, letter: 'H' });
  for (const r of MP.remotes.values()) b.push({ x: r.pos.x, z: r.pos.z, c: r.color, r: 6, letter: '*', edge: true });
  for (const s of SHOPS) b.push({ x: s.x, z: s.z, c: s.color, r: 6, letter: s.id === 'show' ? 'S' : s.id === 'repair' ? 'R' : s.id === 'track' ? 'T' : s.id === 'guns' ? 'G' : s.id === 'air' ? '✈' : s.id === 'rail' ? '🚆' : 'M' });
  if (gameMode && gameMode.type === 'track') for (const o of gameMode.ais) b.push({ x: o.v.pos.x, z: o.v.pos.z, c: '#ffffff', r: 4 });
  if (gpsWaypoint) b.push({ x: gpsWaypoint.x, z: gpsWaypoint.z, c: '#b44cff', r: 7, edge: true });
  for (const k in players) if (players[k] !== P) { const o = players[k]; const p = o.car ? o.car.pos : o.pos; b.push({ x: p.x, z: p.z, c: o.def.color, r: 4, letter: o.def.letter }); }
  return b;
}
function drawRoads(c, to, s, z0, span) { // highways and bridges on both maps
  if (!roads) return; c.save(); c.lineCap = 'butt'; for (const l of roads.LINES) { const v = l.ax === 'z', a = v ? Math.max(l.a, z0 - span) : l.a, b = v ? Math.min(l.b, z0 + span) : l.b; if (a >= b || !v && Math.abs(l.c - z0) > span) continue; const p = to(v ? l.c : a, v ? a : l.c), q = to(v ? l.c : b, v ? b : l.c); for (const [w, col] of [[l.w + 5, '#1c2126'], [l.w, l.id === 'main' ? '#f0b72c' : '#e6c98a']]) { c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.lineWidth = Math.max(2, w * s); c.strokeStyle = col; c.stroke(); } } c.restore();
}
function drawMinimap() {
  if (curHouse) { const W = mini.width; mctx.clearRect(0, 0, W, W); mctx.fillStyle = '#20262e'; mctx.beginPath(); mctx.arc(W / 2, W / 2, W / 2, 0, Math.PI * 2); mctx.fill(); mctx.fillStyle = '#fff'; mctx.font = '700 18px Oswald, sans-serif'; mctx.textAlign = 'center'; mctx.fillText('INDOORS', W / 2, W / 2 - 4); mctx.font = '500 11px Inter'; mctx.fillText(curHouse.name, W / 2, W / 2 + 14); return; }
  const W = mini.width, H = mini.height, cx = W / 2, cy = H / 2; const ref = P.car ? P.car.pos : P.pos;
  const zoom = P.car ? clamp(1.0 - Math.abs(fwdSpeed(P.car)) / 90, 0.55, 1) : 1.1;
  mctx.save(); mctx.clearRect(0, 0, W, H); mctx.beginPath(); mctx.arc(cx, cy, W / 2, 0, Math.PI * 2); mctx.clip();
  mctx.fillStyle = isSea(ref.x, ref.z) ? '#2f6f9f' : '#2f4430'; mctx.fillRect(0, 0, W, H);
  mctx.translate(cx, cy); mctx.rotate(camYaw - Math.PI); mctx.scale(zoom, zoom);
  { const cm = curMap(); mctx.drawImage(cm.c, -(ref.x - cm.m.minX), -(ref.z - cm.m.minZ)); drawTurfs(mctx, (x, z) => [x - ref.x, z - ref.z]); drawRoads(mctx, (x, z) => [x - ref.x, z - ref.z], 1, ref.z, 400); }
  mctx.restore();
  const rot = camYaw - Math.PI, cs = Math.cos(rot), sn = Math.sin(rot);
  const toMap = (x, z) => { const dx = (x - ref.x) * zoom, dz = (z - ref.z) * zoom; return [cx + dx * cs - dz * sn, cy + dx * sn + dz * cs]; };
  mctx.save(); mctx.beginPath(); mctx.arc(cx, cy, W / 2, 0, Math.PI * 2); mctx.clip(); drawRoute(mctx, toMap, 4); mctx.restore();
  for (const b of blipList()) {
    let [mx, my] = toMap(b.x, b.z); const dx = mx - cx, dy = my - cy, d = Math.hypot(dx, dy), R = W / 2 - 8;
    if (d > R) { if (!b.edge) continue; mx = cx + (dx / d) * R; my = cy + (dy / d) * R; }
    mctx.beginPath(); mctx.arc(mx, my, b.r, 0, Math.PI * 2); mctx.fillStyle = b.c; mctx.fill(); mctx.lineWidth = 1.5; mctx.strokeStyle = '#000'; mctx.stroke();
    if (b.letter) { mctx.fillStyle = '#000'; mctx.font = 'bold 8px Inter'; mctx.textAlign = 'center'; mctx.fillText(b.letter, mx, my + 3); }
  }
  const h = P.car ? P.car.heading : P.face; const ang = h + rot; // direction on map
  const ax = Math.sin(ang) * -1, ay = Math.cos(ang) * -1; void ax; void ay;
  const fx = Math.sin(h), fz = Math.cos(h); const [tx, ty] = toMap(ref.x + fx * 9 / zoom, ref.z + fz * 9 / zoom);
  const dx = tx - cx, dy = ty - cy, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
  mctx.beginPath(); mctx.moveTo(cx + ux * 9, cy + uy * 9); mctx.lineTo(cx - ux * 6 + uy * 6, cy - uy * 6 - ux * 6); mctx.lineTo(cx - ux * 3, cy - uy * 3); mctx.lineTo(cx - ux * 6 - uy * 6, cy - uy * 6 + ux * 6); mctx.closePath();
  mctx.fillStyle = '#fff'; mctx.fill(); mctx.strokeStyle = '#000'; mctx.lineWidth = 1.5; mctx.stroke();
  // north marker
  const [nx, ny] = toMap(ref.x, ref.z - 1000); const nd = Math.hypot(nx - cx, ny - cy); const npx = cx + (nx - cx) / nd * (W / 2 - 12), npy = cy + (ny - cy) / nd * (W / 2 - 12);
  mctx.fillStyle = '#fff'; mctx.font = 'bold 12px Oswald, sans-serif'; mctx.textAlign = 'center'; mctx.fillText('N', npx, npy + 4);
}
const big = $('bigMap'), bctx = big.getContext('2d');
function toggleBigMap() { big.hidden = !big.hidden; if (!big.hidden) { drawBigMap(); if (document.pointerLockElement) document.exitPointerLock(); } else relockMouse(); }
let bigTo = null;
const wpMarker = makeMarker(0xb44cff); wpMarker.visible = false;
big.addEventListener('contextmenu', (e) => e.preventDefault());
big.addEventListener('mousedown', (e) => {
  if (!bigTo) return; const cmm = curMap().m; const x = (e.clientX - bigTo.ox) / bigTo.s + cmm.minX, z = (e.clientY - bigTo.oy) / bigTo.s + cmm.minZ;
  if (e.button === 2 || (gpsWaypoint && Math.hypot(gpsWaypoint.x - x, gpsWaypoint.z - z) < 12)) { gpsWaypoint = null; wpMarker.visible = false; toast('GPS route removed'); }
  else { gpsWaypoint = { x, z }; setMarker(wpMarker, x, z, 0.6); toast('GPS set — follow the purple line', 2); tone(880, 0.08, 0.15); }
  gpsCache = null; drawBigMap();
});
function drawBigMap() {
  const CMP = curMap(), CM = CMP.m, CMC = CMP.c;
  big.width = innerWidth; big.height = innerHeight; const s = Math.min(innerWidth / CM.w, innerHeight / CM.h) * 0.92;
  const ox = (innerWidth - CM.w * s) / 2, oy = (innerHeight - CM.h * s) / 2;
  bctx.fillStyle = '#05080c'; bctx.fillRect(0, 0, big.width, big.height); bctx.drawImage(CMC, ox, oy, CM.w * s, CM.h * s);
  const toB = (x, z) => [ox + (x - CM.minX) * s, oy + (z - CM.minZ) * s];
  bctx.save(); bctx.beginPath(); bctx.rect(ox, oy, CM.w * s, CM.h * s); bctx.clip(); drawRoads(bctx, toB, s, CM.minZ + CM.h / 2, CM.h / 2 + 20); bctx.restore();
  const labels = CM !== MAP && CM !== MAP2 ? townLabels() : CM !== MAP ? [['VERDANTIA AIRPORT', RWX + 40, -4560], ['MERCADO', -272, -4632], ['CATHEDRAL', -204, -4612], ['RESORT', -136, -4712], ['CLINIC', -340, -4564], ['PARK', -136, -4564], ['VINEYARDS', -34, -4710], ['LIGHTHOUSE', 280, -4815], ['BEACH', 275, -4550]] : [['HIGHWAY M1', -680, -590], ['AIRPORT', RWX + 40, -150], ['SUNSET ROAD', 405, -125], ['FOREST', 415, -262], ['VIPER KINGS', (GANGS[0].rect.x0 + GANGS[0].rect.x1) / 2, (GANGS[0].rect.z0 + GANGS[0].rect.z1) / 2], ['IRON LIONS', (GANGS[1].rect.x0 + GANGS[1].rect.x1) / 2, (GANGS[1].rect.z0 + GANGS[1].rect.z1) / 2], ['HELIPAD', HELIPAD.x, HELIPAD.z - 14], ['DSAT RACEWAY', TRACK.cx, TRACK.cz], ['VESPER PIER', PIER.x, PIER.z1 - 10], ['DOCKS', node(7) + 30, HALF + 40], ['DSAT TOWER', blockMin(4) + 30, blockMin(3) + 30], ['HOSPITAL', blockMin(1) + 30, blockMin(1) + 30], ['POLICE', blockMin(6) + 30, blockMin(2) + 30], ["YARWISH'S VILLA", blockMin(0) + 30, blockMin(7) + 30], ["JARVIS' GARAGE", blockMin(7) + 30, blockMin(4) + 30], ['CENTRAL PARK', blockMin(2) + 30, blockMin(3) + 30], ['SAKURA TOWN', 540, 140], ['STATE PRISON', 364, 5], ['CORAL PLAZA', -530, 92]];
  bctx.font = '600 12px Inter'; bctx.textAlign = 'center';
  for (const [t, x, z] of labels) { const [px, py] = toB(x, z); bctx.fillStyle = 'rgba(0,0,0,.6)'; bctx.fillText(t, px + 1, py + 1); bctx.fillStyle = '#fff'; bctx.fillText(t, px, py); }
  drawTurfs(bctx, toB); drawRoute(bctx, toB, 4); bigTo = { ox, oy, s };
  for (const b of blipList()) { const [px, py] = toB(b.x, b.z); bctx.beginPath(); bctx.arc(px, py, b.r + 1, 0, Math.PI * 2); bctx.fillStyle = b.c; bctx.fill(); bctx.strokeStyle = '#000'; bctx.stroke(); }
  const ref = P.car ? P.car.pos : P.pos; const [px, py] = toB(ref.x, ref.z); bctx.beginPath(); bctx.arc(px, py, 7, 0, Math.PI * 2); bctx.fillStyle = '#fff'; bctx.fill(); bctx.strokeStyle = '#000'; bctx.lineWidth = 2; bctx.stroke();
  bctx.fillStyle = '#fff'; bctx.font = '700 28px Oswald, sans-serif'; bctx.textAlign = 'left'; bctx.fillText('LOS AZULES', 24, 44);
  bctx.font = '500 13px Inter'; bctx.fillStyle = '#aab'; bctx.fillText('Press M to close · White = you · Yellow = mission · Left-click = set purple GPS route · Right-click = remove · S showroom · R repair · M modify', 24, 66);
}

/* ================= HUD update ================= */
function updateHudStatic() {
  $('charAv').textContent = P.def.letter; $('charAv').style.background = P.def.color; $('charName').textContent = P.def.name; $('charRole').textContent = P.def.role;
}
let promptText = '';
function showPrompt(t) { promptText = t; }
let hudT = 0;
function updateHud(dt, clock) {
  hudT -= dt; if (hudT > 0) return; hudT = 0.1;
  $('clock').textContent = clock; $('money').textContent = fmtMoney(P.money);
  const stars = $('wanted').children; for (let i = 0; i < 5; i++) stars[i].classList.toggle('on', i < wanted);
  $('wanted').classList.toggle('blink', wanted > 0 && !seen);
  $('healthBar').style.width = clamp(P.health, 0, 100) + '%'; updateTopHealth();
  const car = P.car; $('carBar').parentElement.style.opacity = car ? 1 : 0.25; $('carBar').style.width = car ? clamp(car.health, 0, 100) + '%' : '0%';
  $('speedo').hidden = !car && !P.heli;
  if (car) { $('speed').textContent = Math.round(Math.abs(fwdSpeed(car)) * 3.6); $('vehicleName').textContent = car.cfg.name; $('radioName').textContent = A.radio ? '♪ ' + radioSt().name : 'RADIO OFF'; $('boostBar').style.width = (car.nos == null ? 100 : car.nos / nosCap(car) * 100) + '%'; $('boostWrap').classList.toggle('on', boostOn); $('carGunsHint').hidden = car.kind !== 'warcar'; }
  $('crosshair').classList.toggle('hidden', (!!car && !fireHeld) || buildMode || P.weapon === 'fist');
  const wa = P.ammo[P.weapon]; $('weaponName').textContent = WEAPONS[P.weapon].name + (P.weapon === 'fist' ? '' : '  ' + (wa === Infinity ? '∞' : wa));
  $('cheatTimers').innerHTML = cheatTimerHtml();
  $('buildHint').hidden = !buildMode; if (buildMode) $('buildItem').textContent = FURN[FURN_KEYS[buildIdx]].name;
  const pr = $('prompt'); if (promptText) { pr.textContent = promptText; pr.hidden = false; } else pr.hidden = true;
  $('damageFlash').style.opacity = damageT > 0 ? 1 : P.health < 30 ? 0.45 : 0;
  if (!big.hidden) drawBigMap();
}

/* ================= main update ================= */
let started = false, paused = false, last = performance.now(), elapsed = 0;
let TRAFFIC_N = 46, PED_N = 34, waterTick = 0;
function updatePlayerFoot(dt) {
  const h = P.human;
  if (playerDownT > 0) return;
  if (P.seat) { if (flying || rail && rail.riding) { animateHuman(h, 0, 0, false); return; } P.seat = null; if (h.userData.model) h.userData.model.position.y = 0; }
  if (P.soaring) { if (flyT > 0 && !curHouse && !flying) { updateFly(dt); return; } P.soaring = false; }
  h.rotation.x = 0; h.rotation.z = 0;
  if (flyT > 0 && keys.Space && !curHouse && !flying) { flyHold += dt; if (flyHold > 0.3) { flyHold = 0; takeOff(); return; } } else flyHold = 0;
  const fw = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const rt = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  const fx = Math.sin(camYaw), fz = Math.cos(camYaw), rx = -fz, rz = fx;
  let mx = fx * fw + rx * rt, mz = fz * fw + rz * rt; const len = Math.hypot(mx, mz);
  const sprint = (keys.ShiftLeft || keys.ShiftRight || runLock) && !P.tired; P.sprinting = sprint && len > 0; const spd = (P.swim ? 0.62 : P.crouch && !sprint ? 0.5 : 1) * (sprint ? 8.2 * (1 + SK.stamina / 700) : 3.8) * (flashT > 0 ? 2.3 : 1);
  const ox = P.pos.x, oz = P.pos.z;
  if (len > 0) { mx /= len; mz /= len; P.pos.x += mx * spd * dt; P.pos.z += mz * spd * dt; P.face += angDiff(P.face, Math.atan2(mx, mz)) * Math.min(1, dt * 12); }
  const aiming = aimHeld || fireHeld;
  if (aiming) P.face += angDiff(P.face, camYaw) * Math.min(1, dt * 18);
  // camera swings round behind the character when you turn with A / D (mouse still overrides)
  if (len > 0 && !aiming && fw >= 0 && rt !== 0 && performance.now() - lastMouse > 350) camYaw += angDiff(camYaw, P.face) * Math.min(1, dt * (sprint ? 3.2 : 2.6));
  let climbing = false;
  const hitC = collideCircle(P.pos, 0.38, P.y);
  if (hitC && hitC.b && len > 0 && !curHouse) {
    const top = hitC.b.h, rise = top - P.y;
    if (rise > 0 && rise < 1.3) { P.y = top; P.vy = 0; P.pos.x -= hitC.x * 0.45; P.pos.z -= hitC.z * 0.45; }       // step / vault onto low things
    else if (keys.Space && rise > 0 && rise < 80) {                                                                // climb walls
      climbing = true; P.vy = 0; P.y += 3.4 * dt; P.onGround = false; P.face = Math.atan2(-hitC.x, -hitC.z);
      if (rise < 0.25) { P.y = top; P.pos.x -= hitC.x * 0.9; P.pos.z -= hitC.z * 0.9; }
      if (!promptText) showPrompt('Climbing… hold Space');
    } else if (rise >= 1.3 && !promptText) showPrompt('Hold Space to climb');
  }
  for (const v of vehicles) {
    const fxv = Math.sin(v.heading), fzv = Math.cos(v.heading), off = v.cfg.L * 0.27, r = v.cfg.W * 0.55 + 0.35;
    for (const s of [1, -1]) {
      const cx = v.pos.x + fxv * off * s, cz = v.pos.z + fzv * off * s; let dx = P.pos.x - cx, dz = P.pos.z - cz; const d = Math.hypot(dx, dz);
      if (d < r && d > 1e-4) { P.pos.x = cx + (dx / d) * r; P.pos.z = cz + (dz / d) * r; }
    }
    const sp = Math.abs(fwdSpeed(v));
    if (v.alive && sp > 6 && v.role !== 'parked' && dist2(v.pos.x, v.pos.z, P.pos.x, P.pos.z) < 6.5 && P.hurtT > 0.6) { hurtPlayer(sp * 1.4); P.vy = 5; P.onGround = false; P.hurtT = 0; }
  }
  if (!canGo(P.pos.x, P.pos.z) || (!curHouse && groundY(P.pos.x, P.pos.z) - P.y > 1.6 && hillY(P.pos.x, P.pos.z) > 1)) { P.pos.x = ox; P.pos.z = oz; }
  const water = !curHouse && isSea(P.pos.x, P.pos.z), depth = !water ? 0 : Math.abs(P.pos.x) < 446 && P.pos.z > 0 && P.pos.z < SHORE + 40 ? clamp((P.pos.z - SHORE) * 0.13, 0, 1.2) : 1.2;
  P.swim = water && depth > 0.9 && P.y < 0.4;
  const gy = curHouse ? groundY(P.pos.x, P.pos.z) : water ? seaY(P.pos.x, P.pos.z) - depth : Math.max(groundY(P.pos.x, P.pos.z), roofUnder(P.pos.x, P.pos.z, P.y));
  if (water && P.vy < -16) P.vy = -16; // water breaks the fall
  if (!climbing && keys.Space && P.onGround && !buildMode) { P.vy = jumpT > 0 ? 17 : 6.2; P.onGround = false; }
  if (!climbing) { P.vy -= 20 * dt; P.y += P.vy * dt; if (P.y <= gy) { if (P.vy < -17 && godT <= 0) { hurtPlayer((-P.vy - 17) * 5); shake = 0.5; } P.y = gy; P.vy = 0; P.onGround = true; } else if (P.y - gy > 0.4) P.onGround = false; }
  P.phase += dt * (sprint ? 12.5 : 7.5) * (len > 0 ? 1 : 0);
  animateHuman(h, P.phase, len > 0 ? (sprint ? 1 : 0.6) : 0, aiming);
  if (life) life.foot(P, len > 0, sprint, depth > 0.05, dt);
  if (!P.onGround && h.userData.parts) { const pr = h.userData.parts; pr.legL.rotation.x = -0.5; pr.legR.rotation.x = 0.3; }
  h.rotation.order = 'YXZ'; h.position.set(P.pos.x, P.y, P.pos.z); h.rotation.y = P.face;
  if (P.swim) { const lay = (P.lay = lerp(P.lay || 0, len > 0 ? 1.32 : 0, Math.min(1, dt * 5))); h.rotation.x = lay; h.position.y = waveY(P.pos.x, P.pos.z) + lerp(-1.42, -0.2, lay / 1.32) + Math.sin(elapsed * 2) * 0.04; if (!promptText) showPrompt('Swimming · Shift = faster · E near a boat to get in'); } else P.lay = 0;
  const v = nearestVehicle(3.6);
  if (v && v.locked && v.role === 'parked') showPrompt(P.pick ? 'Opening the door… ' + Math.round(100 * P.pick.t / 2.2) + '%' : 'E: SLIM JIM (quiet) · R: SMASH WINDOW (fast, loud)');
  else if (v) showPrompt('Press E to ' + (v.role === 'traffic' || v.role === 'tour' || (v.role === 'police' && v.driverMesh.visible) || v.role === 'target' || v.role === 'racer' ? 'jack the ' : 'drive the ') + v.cfg.name);
  { const rv = nearestRideable(4.2); if (rv) { const o = charOfCar(rv); showPrompt((promptText ? promptText + ' · ' : '') + (o ? 'E: take ' + cap(o.def.name) + "'s car · G: ride with " + cap(o.def.name) : 'G: ride as passenger')); } }
}
function updatePlayerCar(dt) {
  const v = P.car; if (!v.alive) return;
  if (!v.cfg.boat && updateCarStunt(v, dt)) { P.pos.copy(v.pos); return; }
  const fw = clamp((keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) + vpad.gas - vpad.brake, -1, 1);
  const st = clamp((keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0) + vpad.steer, -1, 1);
  const freeze = (mission && mission.freeze) || (gameMode && gameMode.type === 'track' && gameMode.count > 0);
  driveVehicle(v, { throttle: freeze ? 0 : fw, steer: st, handbrake: freeze || !!keys.Space || vpad.hb }, dt);
  if (freeze) v.vel.multiplyScalar(0.5);
  P.pos.copy(v.pos);
  if (!v.cfg.boat && !v.dr && v.drift > 4.5 && Math.abs(fwdSpeed(v)) > 6 && Math.random() < 0.6) { const bx = v.pos.x - Math.sin(v.heading) * 1.8, bz = v.pos.z - Math.cos(v.heading) * 1.8; emit('tire', bx + rand(-0.8, 0.8), 0.3, bz, rand(-0.5, 0.5), rand(0.3, 1), rand(-0.5, 0.5), 1.2, 1.4); }
}
function updateVehicles(dt) {
  for (let i = vehicles.length - 1; i >= 0; i--) {
    const v = vehicles[i];
    if (!v.alive) {
      if (v.role !== 'player') { v.vel.multiplyScalar(Math.exp(-2 * dt)); v.pos.addScaledVector(v.vel, dt); }
      v.wreckT -= dt; if (Math.random() < dt * 12 && v.wreckT > 25) emit('fire', v.pos.x + rand(-1, 1), v.pos.y + 1.2, v.pos.z + rand(-1, 1), 0, rand(1, 3), 0, 0.6, 1.6);
      if (Math.random() < dt * 6) emit('smoke', v.pos.x, v.pos.y + 1.5, v.pos.z, rand(-0.5, 0.5), rand(2, 3), rand(-0.5, 0.5), 3, 2.2);
      if (v.wreckT <= 0 && dist2(v.pos.x, v.pos.z, P.pos.x, P.pos.z) > 3600 && v !== P.car) removeVehicle(v);
      syncVehicle(v, dt); continue;
    }
    if (v.role === 'traffic') { if (v.stun > 0) { v.stun -= dt; driveVehicle(v, { throttle: 0, steer: 0, handbrake: true }, dt); vehicleWorldCollide(v, dt); if (v.stun <= 0) v.speed = Math.max(0, fwdSpeed({ ...v, stun: 1, role: 'x' })); } else updateTraffic(v, dt); }
    else if (v.role === 'police') {
      updateRoadChaser(v, dt, P.car ? P.car.pos : P.pos, 30 + wanted * 2.5, false); vehicleWorldCollide(v, dt);
    } else if (v.role === 'leaving') {
      if (!v.ai) v.ai = { i: clamp(Math.round((v.pos.x + HALF) / CELL), 0, N), j: clamp(Math.round((v.pos.z + HALF) / CELL), 0, N), dx: 0, dz: 0 };
      updateRoadChaser(v, dt, P.car ? P.car.pos : P.pos, 20, true); vehicleWorldCollide(v, dt);
      if (dist2(v.pos.x, v.pos.z, P.pos.x, P.pos.z) > 180 * 180) { removeVehicle(v); continue; }
    } else if (v.role === 'chauffeur') { updateChauffeur(v, dt); }
    else if (v.role === 'army') { updateArmyTank(v, dt); }
    else if (v.role === 'player') { if (v !== P.car && v.vel.lengthSq() > 0.01) driveVehicle(v, { throttle: 0, steer: 0, handbrake: true }, dt); vehicleWorldCollide(v, dt); }
    else if (v.role === 'parked' || v.role === 'racer' || v.role === 'target') {
      if (v.role === 'parked') { if (v.vel.lengthSq() > 0.01) { driveVehicle(v, { throttle: 0, steer: 0, handbrake: true }, dt); vehicleWorldCollide(v, dt); } }
      else vehicleWorldCollide(v, dt);
    }
    if (!v.air && !v.onRamp) v.pos.y += (groundY(v.pos.x, v.pos.z) - v.pos.y) * Math.min(1, dt * 12);
    if (v.health < 35) { v.smokeT -= dt; if (v.smokeT <= 0) { v.smokeT = v.health < 15 ? 0.05 : 0.15; emit(v.health < 15 ? 'fire' : 'smoke', v.pos.x + Math.sin(v.heading) * v.cfg.L * 0.38, v.pos.y + 1.1, v.pos.z + Math.cos(v.heading) * v.cfg.L * 0.38, rand(-0.3, 0.3), rand(1.5, 3), rand(-0.3, 0.3), v.health < 15 ? 0.5 : 1.8, v.health < 15 ? 1 : 1.5); } }
    if (v.health < 15) { v.fireT += dt; if (v.fireT > 5) explodeVehicle(v, v === P.car); }
    syncVehicle(v, dt);
    // car vs pedestrian
    const sp = Math.abs(fwdSpeed(v));
    if (sp > 4.5) for (const p of peds) {
      if (p.state === 'down') continue;
      if (dist2(p.pos.x, p.pos.z, v.pos.x, v.pos.z) < 5.5) { const vel = velOf(v, _va); knockPed(p, vel.x, vel.z, sp * 0.8, v === P.car); if (v === P.car) { sfx.crash(0.4); damageVehicle(v, 1, false); } }
    }
  }
  vehicleVehicleCollide();
  if (mission && mission.def.updateAI) mission.def.updateAI(mission, dt);
}
function updatePolice(dt) {
  const ref = P.car ? P.car.pos : P.pos;
  let near = Infinity, nearV = null;
  for (const v of vehicles) if (v.role === 'police' && v.alive) { const d = Math.hypot(v.pos.x - ref.x, v.pos.z - ref.z); if (d < near) { near = d; nearV = v; } }
  const flash = Math.floor(elapsed * 6) % 2;
  sirenR.color.setRGB(flash ? 1 : 0.25, 0.05, 0.05); sirenB.color.setRGB(0.05, 0.1, flash ? 0.25 : 1);
  if (wanted <= 0) { seen = false; return; }
  if (inRegion2(P.pos.x, P.pos.z)) { townWanted(dt); return; }
  const want = [0, 1, 2, 3, 5, 6][wanted]; let count = 0; for (const v of vehicles) if (v.role === 'police' && v.alive) count++;
  if (count < want && Math.random() < dt * 0.8) spawnPolice();
  seen = near < (P.crouch && !P.car ? 32 : 75); // crouching hides you
  if (seen) evadeT = 0; else { evadeT += dt; if (evadeT > 6 + wanted * 2.5) { wanted--; heat = LEVELS[wanted]; evadeT = 0; if (wanted === 0) { clearWanted(); toast('You lost the cops'); } } }
  const pSpeed = P.car ? Math.abs(fwdSpeed(P.car)) : 0;
  if (nearV && near < 7.5 && pSpeed < 2.5 && playerDownT <= 0 && godT <= 0) { bustT += dt; showPrompt('Police! Move or get cuffed…'); if (bustT > 2.6) { bustT = 0; playerDown('CUFFED'); } } else bustT = Math.max(0, bustT - dt);
  if (wanted >= 2) {
    policeShotT -= dt;
    if (policeShotT <= 0) {
      policeShotT = 1.1 - wanted * 0.12;
      for (const v of vehicles) if (v.role === 'police' && v.alive) {
        const d = Math.hypot(v.pos.x - ref.x, v.pos.z - ref.z); if (d > 40) continue;
        tracer(new T.Vector3(v.pos.x, v.pos.y + 1.5, v.pos.z), new T.Vector3(ref.x + rand(-1, 1), (P.car ? ref.y : P.y) + 1.2, ref.z + rand(-1, 1)), 0xffc080);
        sfx.gun(clamp(1 - d / 80, 0.1, 0.6));
        if (Math.random() < 0.38) { if (P.car) { damageVehicle(P.car, 4, false); hurtPlayer(1.5); } else hurtPlayer(rand(4, 8)); }
        break;
      }
    }
  }
}
function maintainPopulation() {
  if (inRegion2(P.pos.x, P.pos.z)) return; // Verdantia has its own locals, no city traffic
  let traffic = 0; for (const v of vehicles) if (v.role === 'traffic') traffic++;
  const inCity = Math.abs(P.pos.x) < HALF + 120 && Math.abs(P.pos.z) < HALF + 120; for (let k = 0; k < (traffic < TRAFFIC_N - 12 ? 3 : 1) && traffic + k < TRAFFIC_N && inCity; k++) spawnTraffic(started ? (traffic < 20 ? 50 : 80) : 0);
  for (const v of vehicles.slice()) if (v.role === 'traffic' && dist2(v.pos.x, v.pos.z, P.pos.x, P.pos.z) > (v.hw ? 96100 : 57600)) removeVehicle(v);
  let walkers = 0; for (const p of peds) if (!p.local && !p.gang && !p.warden) walkers++; // shop staff and gangs do not count as people on the street
  if (walkers < PED_N * (night > 0.7 ? 0.6 : 1)) spawnPed(started); // fewer people late at night
  for (const p of peds.slice()) if (!p.warden && !p.gang && !p.local && dist2(p.pos.x, p.pos.z, P.pos.x, P.pos.z) > 300 * 300) removePed(p);
}
function update(dt) {
  elapsed += dt; edgeLook(dt);
  promptText = '';
  const clock = updateSky(dt); updateWeather(dt); if (gfx) gfx.update(dt); const scenery = () => { if (town) town.update(dt); if (prison) prison.update(dt); if (coral) coral.update(dt); }; if (khirki) khirki.outside(scenery); else scenery(); if (verd) verd.update(dt); if (life) life.update(dt); if (jail) jail.update(dt); if (roads) { if (khirki) khirki.outside(() => roads.update(dt), true); else roads.update(dt); } if (homes) homes.update(dt); if (bol) bol.update(dt); if (taxi) taxi.update(dt); if (rail) rail.update(dt); if (lands) lands.update(dt); if (drift) drift.update(dt); if (splash) splash.update(dt);
  if (++waterTick % 2 === 0 && !curHouse) {
    waveDisp.offset.set(elapsed * 0.012, elapsed * 0.007); // the displacement map scrolls (normal map follows the same UV transform)
  }
  ferris.rotation.z += dt * 0.08; for (const c of ferrisCabins) c.rotation.z = -ferris.rotation.z;
  boats.forEach((b, i) => { b.position.y = Math.sin(elapsed + i) * 0.25 - 0.2; b.rotation.z = Math.sin(elapsed * 0.8 + i) * 0.04; });
  blinkMat.color.setScalar(Math.sin(elapsed * 3) > 0.6 ? 1 : 0.15); blinkMat.color.g = blinkMat.color.b = 0.05;
  if (!started) { updateVehicles(dt); for (let i = peds.length - 1; i >= 0; i--) updatePed(peds[i], dt); updateAnimated(dt); return clock; }
  if (paused || cheatOpen) return clock;

  if (switching) updateSwitch(dt);
  else if (playerDownT > 0) { playerDownT -= dt; if (playerDownT <= 0) respawnPlayer(); }
  else if (P.heli) updateHeli(dt); else if (P.car) updatePlayerCar(dt); else if (P.ride) updatePassenger(dt); else updatePlayerFoot(dt);
  P.hurtT += dt; if (P.hurtT > 6 && P.health < 100 && playerDownT <= 0) P.health = Math.min(100, P.health + dt * 2.5);
  if (P.car && !P.car.alive) exitVehicle(true);
  fireCD -= dt;
  if (carGuns(dt)) { /* armed car weapons */ } else if (!switching && $('bigMap').hidden && !buildMode && !talkOpen && !shopOpen) { const w = WEAPONS[P.weapon]; if ((w.auto && fireHeld) || firePressed) fire(); }
  firePressed = false;
  updateProjectiles(dt); updateCheatTimers(dt); updateHouses(dt); updateLights(dt); updateTalk(); updateShops(dt); updateBoost(dt); updateMode(dt); updateHeldGun(); updateWardens(dt); updatePackages(dt); updateSpeedFx(); updateHeliWorld(dt); updatePoliceHeli(dt); updateTanks(dt); updatePlanes(dt); updateGangs(dt); updateSkills(dt); updateTownCops(dt); updateHotels(); updateAnimals(dt); updateWorkplaces(); updateRedLight(dt); updateAirport(dt); updateConceptLOD(); updateAirport2(dt); updateTerminal(dt); updateZones();
  updatePals(dt);
  // idle characters
  for (const k in players) { const o = players[k]; if (o !== P && o.ride) { if (!o.ride.alive || !vehicles.includes(o.ride)) endRide(o); else { o.pos.set(o.ride.pos.x, 0, o.ride.pos.z); o.y = o.ride.pos.y + 0.4; } continue; } if (o !== P && !o.car && !o.asleep && !pals.some((a) => a.hero === o)) { animateHuman(o.human, 0, 0); o.human.position.set(o.pos.x, o.y, o.pos.z); } }
  if (!homes && amenda.parent === scene && !pals.some((a) => a.amenda) && (!mission || mission.def.title !== 'Date Night') && dist2(amenda.position.x, amenda.position.z, AMENDA_HOME.x, AMENDA_HOME.z) > 4 && dist2(P.pos.x, P.pos.z, amenda.position.x, amenda.position.z) > 150 * 150) amendaOut(AMENDA_HOME.x, AMENDA_HOME.z, Math.PI);

  updateVehicles(dt); updateRides(dt);
  for (let i = peds.length - 1; i >= 0; i--) updatePed(peds[i], dt);
  updatePolice(dt);
  updateMissions(dt);
  updatePickups(dt, elapsed);
  updateParticles(dt); updateFlashes(dt); updateTracers(dt); updateAnimated(dt);
  if ((elapsed * 4 | 0) % 2 === 0) { if (!curHouse) maintainPopulation(); else if (khirki && khirki.active()) khirki.outside(maintainPopulation, true); }
  for (const m of [objMarker, nextMarker]) if (m.visible) { m.userData.arrow.position.y = 4 + Math.sin(elapsed * 3) * 0.4; m.userData.arrow.rotation.y += dt * 2; }
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').hidden = true; }
  if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $('banner').hidden = true; }
  if (subT > 0) { subT -= dt; if (subT <= 0) nextSub(); }
  if (damageT > 0) damageT -= dt;
  if (!switching) updateCamera(dt);
  updateAudio(dt, elapsed);
  updateHud(dt, clock);
  if (frames % 4 === 0) drawMinimap();
  return clock;
}
let frames = 0;
function loop(now) {
  requestAnimationFrame(loop);
  if (photo && photo.state.active) { photo.frame(); last = now; tuneT0 = 0; return; } // the world is frozen while a photo renders
  const realDt = Math.max(0, Math.min(0.05, (now - last) / 1000)); slowMo = Math.max(0, slowMo - realDt);
  const dt = realDt * (wwOpen ? 0.2 : 1) * (slowMo > 0 ? 0.35 : 1); last = now;
  const js0 = performance.now(); update(dt);
  if (!started) { // slow orbit on the title screen
    const a = now / 14000; camera.position.set(Math.cos(a) * 260, 120, Math.sin(a) * 260 + 60); camera.lookAt(0, 30, 40);
  }
  mpUpdate(dt);
  sky.position.copy(camera.position);
  autoTune(now); // before drawing: changing the size clears the screen, which used to flash black
  if (frames % shadowStep === 0) renderer.shadowMap.needsUpdate = true;
  if (fourd) { fourd.update(dt); fourd.before(); } if (perf) perf.before(); if (khirki && started && khirki.render()) scene.matrixWorldAutoUpdate = false; if (fxActive()) composer.render(dt); else { REFL.reflOn.value = 0; renderer.render(scene, camera); } scene.matrixWorldAutoUpdate = true; if (fourd) fourd.after(); for (const h of HOUSES) for (const m of [h.inMarker, h.marker]) if (m) { const near = (m.position.x - camera.position.x) ** 2 + (m.position.z - camera.position.z) ** 2 < 9; if (near !== !!m.userData.close) { m.userData.close = near; for (const c of m.children) c.visible = !near; } } // you never look out from inside the light if (perf) perf.state.js += (performance.now() - js0 - perf.state.js) * 0.1; frames++;
}

/* ================= talk to people (Urdu voice chat) ================= */
// what people say is in baat.js (topics, memory, directions); this part is the window, the microphone and the phone line
const PED_NAMES = ['Ahmed', 'Bilal', 'Sana', 'Ayesha', 'Usman', 'Hamza', 'Zara', 'Fatima', 'Ali', 'Hina', 'Kamran', 'Nida', 'Faisal', 'Maria', 'Imran', 'Saad'];
const FEMALE_NAMES = /^(Sana|Ayesha|Zara|Fatima|Hina|Nida|Maria|Amenda)$/;
const NAMES_UR = { Ahmed: 'احمد', Bilal: 'بلال', Sana: 'ثنا', Ayesha: 'عائشہ', Usman: 'عثمان', Hamza: 'حمزہ', Zara: 'زارا', Fatima: 'فاطمہ', Ali: 'علی', Hina: 'حنا', Kamran: 'کامران', Nida: 'ندا', Faisal: 'فیصل', Maria: 'ماریہ', Imran: 'عمران', Saad: 'سعد', Amenda: 'امینڈا', Daniyal: 'دانیال', Jarvis: 'جارویس', Yarwish: 'یارویش' };
const NAMES_HI = { Ahmed: 'अहमद', Bilal: 'बिलाल', Sana: 'सना', Ayesha: 'आयशा', Usman: 'उस्मान', Hamza: 'हमज़ा', Zara: 'ज़ारा', Fatima: 'फ़ातिमा', Ali: 'अली', Hina: 'हिना', Kamran: 'कामरान', Nida: 'निदा', Faisal: 'फ़ैसल', Maria: 'मारिया', Imran: 'इमरान', Saad: 'साद', Amenda: 'अमेंडा', Daniyal: 'दानियाल', Jarvis: 'जार्विस', Yarwish: 'यारविश' };

let talkOpen = false, talkWith = null, talkVoiceOn = true, talkRec = null, talkListening = false;
try { talkVoiceOn = localStorage.getItem('dsatcity_voice') !== 'off'; } catch (e) { /* ignore */ }
const cap = (s) => s[0] + s.slice(1).toLowerCase();
function talkTarget() {
  if (P.car) return null;
  const fx = Math.sin(P.face), fz = Math.cos(P.face); let best = null, bd = 4.5;
  const check = (pos, mk) => {
    const dx = pos.x - P.pos.x, dz = pos.z - P.pos.z, d = Math.hypot(dx, dz);
    if (d < bd && d > 0.2 && (dx * fx + dz * fz) / d > 0.3) { bd = d; best = mk; }
  };
  for (const p of peds) if (p.state !== 'down' && p.state !== 'flee') check(p.pos, () => ({ kind: 'ped', p, pos: p.pos, name: p.name || (p.name = p.female ? pick(['Sana', 'Ayesha', 'Zara', 'Fatima', 'Hina', 'Nida', 'Maria']) : pick(['Ahmed', 'Bilal', 'Usman', 'Hamza', 'Ali', 'Kamran', 'Faisal', 'Imran', 'Saad'])) }));
  if (amenda.parent === scene) check(amenda.position, () => ({ kind: 'amenda', pos: amenda.position, name: 'Amenda', h: amenda }));
  for (const k in players) { const o = players[k]; if (o !== P && !o.car) check(o.asleep ? o.human.position : o.pos, () => ({ kind: k, pos: o.asleep ? o.human.position : o.pos, name: cap(o.def.name), h: o.human })); }
  return best ? best() : null;
}
let talkVoice = null;
function pickVoice() {
  if (talkVoice) return talkVoice;
  const vs = speechSynthesis.getVoices();
  talkVoice = (bol && bol.voice(!!(talkWith && FEMALE_NAMES.test(talkWith.name)))) || vs.find((v) => /^hi/i.test(v.lang)) || vs.find((v) => /^ur/i.test(v.lang)) || null;
  return talkVoice;
}
if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => { talkVoice = null; };
function speakLine(line) {
  if (!talkVoiceOn || !('speechSynthesis' in window)) return;
  speechSynthesis.cancel(); talkVoice = null;
  const v = pickVoice(); const useUr = v && /^ur/i.test(v.lang) && !!line[0];
  const u = new SpeechSynthesisUtterance(useUr ? line[0] : v ? line[2] : line[1]);
  if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'ur-PK';
  const female = talkWith && FEMALE_NAMES.test(talkWith.name);
  u.pitch = female ? 1.3 : 0.8; u.rate = 0.95; speechSynthesis.speak(u);
}
function talkLog(who, ur, roman, cls) {
  const row = document.createElement('div'); row.className = 'tk-row ' + cls;
  const b = document.createElement('b'); b.textContent = who;
  row.append(b);
  if (ur) { const u = document.createElement('span'); u.className = 'tk-ur'; u.dir = 'rtl'; u.textContent = ur; row.append(u); }
  if (roman) { const r = document.createElement('small'); r.textContent = roman; row.append(r); }
  const log = $('talkLog'); log.append(row); log.scrollTop = log.scrollHeight;
}
let baat = null, lastBaat = null; const pals = [], CONTACTS = []; try { CONTACTS.push(...(JSON.parse(localStorage.getItem('dsatcity_contacts') || '[]') || []).slice(0, 12)); } catch (e) { /* ignore */ }
const whoIs = (w) => ({ name: w.name, hi: NAMES_HI[w.name], kind: w.kind, call: !!w.call, female: FEMALE_NAMES.test(w.name) || !!(w.p && w.p.female), persona: w.persona || (w.p && (w.p.persona || (w.p.warden || /officer|guard/i.test(w.p.name || '') ? 'cop' : /inmate/i.test(w.p.name || '') ? 'inmate' : null))) || null });
const baatLine = (l) => ['', l[0], l[1]];
function npcReply(text) {
  const who = talkWith; if (!who || !baat) return;
  const r = baat.reply(whoIs(who), text); lastBaat = r;
  setTimeout(() => {
    if (talkWith !== who) return;
    const say2 = talkAct(r, who) || r.line; talkLog(who.name, '', say2[0], 'npc'); speakLine(baatLine(say2));
    if (r.angry && who.kind === 'ped' && !who.call && !who.p.local) { setTimeout(() => { if (talkWith !== who) return; closeTalk(); who.p.state = 'flee'; who.p.timer = 5; who.p.from = { x: P.pos.x, z: P.pos.z }; }, 1800); }
    else if (r.bye || r.act === 'follow') setTimeout(() => { if (talkWith === who) closeTalk(); }, 2200);
  }, 450);
}
// things an answer can do: show the way, save a number, come to you, walk with you
function talkAct(r, who) {
  if (r.act === 'gps') { gpsWaypoint = { x: r.at[0], z: r.at[1] }; setMarker(wpMarker, r.at[0], r.at[1], 0.6); gpsCache = null; }
  else if (r.act === 'number') { if (!CONTACTS.some((c) => c.name === who.name) && !players[who.kind] && who.kind !== 'amenda' && !players[who.persona]) { CONTACTS.unshift({ name: who.name, female: FEMALE_NAMES.test(who.name), rb: who.p && who.p.h.userData.rbKey || null }); CONTACTS.length = Math.min(12, CONTACTS.length); try { localStorage.setItem('dsatcity_contacts', JSON.stringify(CONTACTS)); } catch (e) { /* ignore */ } } }
  else if (r.act === 'follow' && !who.call) { if (jail && jail.on || who.p && who.p.local) return ['Main yahan se hil nahi sakta, duty aur saza dono ka sawal hai. Par baat kar lo!', 'मैं यहाँ से हिल नहीं सकता, ड्यूटी का सवाल है। पर बात कर लो!']; palAdd(who, 'follow'); }
  else if (r.act === 'stay') palDrop(who.name);
  else if (r.act === 'come') {
    if (!who.call) return ['Main to yahin hoon, tumhare saamne! Saath chalna ho to "mere saath chalo" bolo.', 'मैं तो यहीं हूँ, तुम्हारे सामने! साथ चलना हो तो "मेरे साथ चलो" बोलो।'];
    if (jail && jail.on) { const s = jail.invite(who.kind === 'ped' ? 'f:' + (who.rb || '') + ':' + (who.female ? 1 : 0) : who.kind, who.name); return [s, s]; }
    if (players[who.kind] && !curHouse) { const o = players[who.kind]; if (o.car && o.car === P.car) return ['Main to tumhari hi gaari mein baitha hoon!', 'मैं तो तुम्हारी ही गाड़ी में बैठा हूँ!']; palDrop(who.name); return callCharacter(who.kind) ? null : ['Abhi raasta band hai, thori der baad call karo.', 'अभी रास्ता बंद है, थोड़ी देर बाद कॉल करो।']; }
    palAdd(who, 'come');
  }
  return null;
}
function palAdd(who, mode) { // somebody who comes to you, or walks with you
  palDrop(who.name); const o = players[who.kind], a = { name: who.name, kind: who.kind, mode, t: 0, phase: 0 }, back = curHouse ? null : { x: P.pos.x - Math.sin(P.face) * 16, z: P.pos.z - Math.cos(P.face) * 16 }; if (back) collideCircle(back, 0.5); const from = curHouse ? { x: curHouse.exit[0], z: curHouse.exit[1] } : back;
  if (o) { if (o.car) { const v = o.car; v.group.remove(o.human); scene.add(o.human); o.human.rotation.set(0, 0, 0); if (o.human.userData.model) o.human.userData.model.visible = true; o.car = null; v.role = 'parked'; v.coming = v.arrived = false; v.driverMesh.visible = false; } a.h = o.human; a.pos = o.pos; a.hero = o; }
  else if (who.kind === 'amenda') { if (amenda.parent !== scene) amendaOut(from.x, from.z, 0); a.h = amenda; a.pos = amenda.position; a.amenda = true; }
  else if (who.p && !who.call) { a.p = who.p; a.h = who.p.h; a.pos = who.p.pos; }
  else { const p = spawnPedAt(from.x, from.z); scene.remove(p.h); p.h = makeHuman({ rb: who.rb || (who.female ? 'f04' : 'm01'), skin: 0xc08559, shirt: 0x2e86de, pants: 0x22262b, hair: 0x15110e, shoes: 0x111111, hairStyle: who.female ? 'long' : 'short' }); p.h.traverse((m) => (m.userData.entity = p)); scene.add(p.h); p.female = who.female; p.name = who.name; a.p = p; a.h = p.h; a.pos = p.pos; }
  if (a.p) { a.p.local = true; a.p.state = 'post'; a.p.pal = true; } if (mode === 'come') a.pos.set(from.x, 0, from.z); pals.push(a); return a;
}
function palDrop(name) { const i = pals.findIndex((a) => a.name === name); if (i < 0) return; const a = pals[i]; pals.splice(i, 1); if (a.p) { a.p.local = a.p.pal = false; if (peds.includes(a.p)) { if (curHouse) removePed(a.p); else { a.p.state = 'return'; a.p.timer = 0; } } } a.h.visible = true; }
function updatePals(dt) {
  for (const a of pals.slice()) {
    if (a.p && (!peds.includes(a.p) || a.p.state === 'down' || a.p.state === 'flee')) { a.p.local = false; pals.splice(pals.indexOf(a), 1); continue; } if (a.hero && (a.hero === P || a.hero.car || a.hero.ride) || a.amenda && amenda.parent !== scene || mission && !a.p) { palDrop(a.name); continue; }
    if (a.p && a.p.state !== 'talk') a.p.state = 'post'; const q = P.car ? P.car.pos : P.pos; if (P.car || P.heli || P.ride || P.seat) { a.h.visible = false; a.pos.set(q.x, 0, q.z); a.hid = true; continue; } // they sit in the back
    if (a.hid) { a.hid = false; a.h.visible = true; a.pos.set(P.pos.x - Math.cos(P.face) * 1.8, 0, P.pos.z + Math.sin(P.face) * 1.8); collideCircle(a.pos, 0.35); }
    let dx = P.pos.x - a.pos.x, dz = P.pos.z - a.pos.z, d = Math.hypot(dx, dz); if (d > 45) { const c = curHouse ? { x: curHouse.exit[0], z: curHouse.exit[1] } : { x: P.pos.x - Math.sin(P.face) * 10, z: P.pos.z - Math.cos(P.face) * 10 }; collideCircle(c, 0.5); a.pos.set(c.x, 0, c.z); dx = P.pos.x - c.x; dz = P.pos.z - c.z; d = Math.hypot(dx, dz); }
    const go = a.moving ? d > 1.9 : d > 3; a.moving = go; const sp = go ? (d > 7 ? 6.2 : d > 4 ? 3.4 : 1.7) : 0; if (go) { a.pos.x += dx / d * sp * dt; a.pos.z += dz / d * sp * dt; if (!curHouse || d > 5) collideCircle(a.pos, 0.35); a.phase += dt * (sp > 3 ? 11 : 7); a.h.rotation.y = Math.atan2(dx, dz); }
    const y = curHouse ? 0 : groundY(a.pos.x, a.pos.z); a.pos.y = y; if (a.hero) a.hero.y = y; a.h.position.set(a.pos.x, y, a.pos.z); if (!(talkOpen && talkWith.h === a.h)) animateHuman(a.h, a.phase, sp > 3 ? 1 : sp ? 0.5 : 0);
    if (a.mode === 'come' && !go) { a.mode = 'here'; a.t = 90; toast(a.name + ' aa gaya milne · T = baat karo', 3); } if (a.mode === 'here' && (a.t -= dt) <= 0) { toast(a.name + ': "Achha, main chalta hoon. Khuda hafiz!"', 3); palDrop(a.name); }
  }
}
function talkSend(text) {
  text = (text || '').trim(); if (!text || !talkWith) return;
  $('talkInput').value = ''; const urdu = /[؀-ۿ]/.test(text);
  talkLog(cap(P.def.name), urdu ? text : '', urdu ? '' : text, 'me');
  npcReply(text);
}
function renderQuick(t) { // ready-made lines for people who do not want to type
  const el = $('talkQuick'); el.innerHTML = ''; const L = t.call ? [jail && jail.on ? 'Jail milne aao' : 'Mere paas aao', 'Kya kar rahe ho?', 'Kahan rehte ho?', 'Koi khabar sunao', 'Khuda hafiz'] : ['Kya haal hai?', 'Kya kaam karte ho?', 'Mere saath chalo', 'Apna number do', 'Hospital kahan hai?', 'Koi joke sunao', 'Khuda hafiz'];
  for (const s of L) { const b = document.createElement('button'); b.type = 'button'; b.textContent = s; b.addEventListener('click', () => talkSend(s)); el.append(b); }
}
function openTalk(target) {
  talkWith = target; talkOpen = true;
  for (const k in keys) keys[k] = false;
  if (target.kind === 'ped') { target.p.state = 'talk'; }
  $('talkName').textContent = (target.call ? '📞 ' : '') + target.name; $('talkClose').textContent = target.call ? 'END CALL' : '✕'; $('talkLog').innerHTML = ''; renderQuick(target); $('talkHint').textContent = 'Press 🎤 MIC and speak in Urdu — or type below and press Enter.'; $('talkPanel').hidden = false;
  updateTalkButtons();
  if (document.pointerLockElement) document.exitPointerLock();
  const hi = baat ? baat.hello(whoIs(target)) : ['Salam!', 'सलाम!'];
  setTimeout(() => { if (talkWith === target) { talkLog(target.name, '', hi[0], 'npc'); speakLine(baatLine(hi)); } }, 250);
  setTimeout(() => $('talkInput').focus(), 50);
}
function closeTalk() {
  if (!talkOpen) return;
  stopListening();
  if (talkWith && talkWith.kind === 'ped' && talkWith.p.state === 'talk') { talkWith.p.state = talkWith.p.local ? 'post' : 'return'; talkWith.p.timer = 0; }
  talkOpen = false; talkWith = null; $('talkPanel').hidden = true;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  last = performance.now();
  if (!isTouch) canvas.requestPointerLock?.();
}
function updateTalkButtons() {
  $('talkMic').classList.toggle('on', talkListening);
  $('talkMic').textContent = talkListening ? '🎙️ Listening…' : '🎤 MIC';
  $('talkSpk').classList.toggle('off', !talkVoiceOn);
  $('talkSpk').textContent = talkVoiceOn ? '🔊 SPEAKER ON' : '🔇 SPEAKER OFF';
}
function stopListening() { if (talkRec && talkListening) { try { talkRec.stop(); } catch (e) { /* ignore */ } } talkListening = false; if (talkOpen) updateTalkButtons(); }
function startListening() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { $('talkHint').textContent = 'This browser has no speech input — use Chrome or Edge, or type and press Enter.'; return; }
  if (talkListening) { stopListening(); return; }
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  talkRec = new SR(); talkRec.lang = 'ur-PK'; talkRec.interimResults = true; talkRec.maxAlternatives = 1;
  let finalText = '';
  talkRec.onresult = (e) => {
    let interim = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) finalText += r[0].transcript; else interim += r[0].transcript; }
    $('talkInput').value = finalText + interim;
  };
  talkRec.onerror = (e) => {
    $('talkHint').textContent = e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'Microphone permission denied — click Allow in the browser, or type instead.'
      : e.error === 'network' ? 'Speech input needs internet. Type for now.' : e.error === 'no-speech' ? 'Didn\'t hear anything — press 🎤 and speak again.' : 'Mic error: ' + e.error;
  };
  talkRec.onend = () => { talkListening = false; if (talkOpen) updateTalkButtons(); if (finalText.trim()) talkSend(finalText); };
  try { talkRec.start(); talkListening = true; $('talkHint').textContent = 'Speak in Urdu… (stops automatically when you pause)'; } catch (e) { talkListening = false; }
  updateTalkButtons();
}
$('talkMic').addEventListener('click', startListening);
$('talkSpk').addEventListener('click', () => { talkVoiceOn = !talkVoiceOn; try { localStorage.setItem('dsatcity_voice', talkVoiceOn ? 'on' : 'off'); } catch (e) { /* ignore */ } if (!talkVoiceOn && 'speechSynthesis' in window) speechSynthesis.cancel(); updateTalkButtons(); });
$('talkClose').addEventListener('click', closeTalk);
$('talkGo').addEventListener('click', () => talkSend($('talkInput').value));
$('talkInput').addEventListener('keydown', (e) => {
  e.stopPropagation();
  if (e.key === 'Enter') { e.preventDefault(); talkSend(e.target.value); }
  else if (e.key === 'Escape') closeTalk();
});
function updateTalk() {
  if (talkOpen) {
    if (!talkWith) return; if (talkWith.call) { if (playerDownT > 0 || switching) closeTalk(); return; }
    const tp = talkWith.pos, ang = Math.atan2(P.pos.x - tp.x, P.pos.z - tp.z);
    if (talkWith.kind === 'ped') { const p = talkWith.p; p.h.rotation.y = ang; animateHuman(p.h, 0, 0); if (p.state !== 'talk') { closeTalk(); return; } }
    else if (talkWith.h && !talkWith.h.rotation.x) talkWith.h.rotation.y = ang;
    if (Math.hypot(tp.x - P.pos.x, tp.z - P.pos.z) > 8 || P.car || playerDownT > 0) closeTalk();
    return;
  }
  if (!promptText && !P.car && !buildMode && playerDownT <= 0 && !switching) { const t = talkTarget(); if (t) showPrompt('T  —  ' + t.name + ' — talk 🎤'); }
}

/* ================= car shops: showroom, repair, modify ================= */
function shopSign(text, color, x, z, faceX) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#0b0f15'; g.fillRect(0, 0, 512, 128); g.strokeStyle = color; g.lineWidth = 10; g.strokeRect(6, 6, 500, 116);
  g.fillStyle = color; g.font = '700 64px Oswald, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 68);
  const tex = new T.CanvasTexture(c); tex.encoding = T.sRGBEncoding;
  const grp = new T.Group();
  const board = new T.Mesh(new T.PlaneGeometry(7, 1.75), new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide, toneMapped: false }));
  board.position.y = 4.6; grp.add(board);
  for (const s of [-1, 1]) { const p = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 4.6, 6), M(0x333a44)); p.position.set(s * 3.2, 2.3, 0); grp.add(p); }
  grp.position.set(x, 0.3, z); grp.rotation.y = faceX < 0 ? -Math.PI / 2 : Math.PI / 2; scene.add(grp);
  neonSigns.push(board);
}
function makeShop(id, name, bx, bz, color, hex) {
  const x = blockMin(bx) - 3.6, z = blockMin(bz) + 30;
  const m = makeMarker(hex); m.position.set(x, groundY(x, z), z); m.visible = true;
  shopSign(name, color, blockMin(bx) + 1.2, z, -1);
  return { id, name, x, z, m, color };
}
const SHOPS = [
  makeShop('show', 'CAR SHOWROOM', 3, 5, '#4fb3ff', 0x4fb3ff),
  makeShop('repair', 'REPAIR SHOP', 5, 4, '#5fdc7a', 0x5fdc7a),
  makeShop('mod', 'MODIFY SHOP', 2, 1, '#ff9f1a', 0xff9f1a),
];
const SHOWROOM = [
  { kind: 'bike', price: 5000, color: 0xe63232, desc: 'Fast motorbike, leans in corners' },
  { kind: 'sedan', price: 8000, color: 0xc0c4c8, desc: 'Comfortable family sedan' },
  { kind: 'taxi', price: 6000, color: 0xf5c518, desc: 'Yellow cab' },
  { kind: 'van', price: 9000, color: 0xf2f2f2, desc: 'Big van for cargo' },
  { kind: 'muscle', price: 25000, color: 0x8a1c1c, desc: 'Powerful muscle car' },
  { kind: 'suv', price: 30000, color: 0x111111, desc: 'Tough SUV' },
  { kind: 'police', price: 45000, color: 0x101318, desc: 'Police interceptor (civilian)' },
  { kind: 'sport', price: 60000, color: 0xe63232, desc: 'Fastest sports car' },
  { kind: 'warcar', price: 150000, color: 0x3d4a2f, desc: 'Mounted machine guns + rockets! Click = guns, Right-click = rockets' },
];
const PAINTS = [['Red', 0xc0392b], ['Black', 0x111111], ['White', 0xf0f0f0], ['Blue', 0x1d4e89], ['Yellow', 0xf1c40f], ['Green', 0x2f7d32], ['Purple', 0x6a1b9a], ['Orange', 0xe67e22], ['Silver', 0xc0c4c8], ['Pink', 0xff6fae]];
const MOD_COST = { engine: [6000, 12000, 25000], nos: [8000, 16000], armor: [6000, 12000, 24000] };
let shopOpen = false, shopNow = null, repairCD = 0;
function nearShop(r = 4.5) { const ref = P.car ? P.car.pos : P.pos; for (const s of SHOPS) if (dist2(ref.x, ref.z, s.x, s.z) < r * r) return s; return null; }
function modsOf(v) { return v.mods || (v.mods = { engine: 0, nos: 0, armor: 0 }); }
function repaint(v, hex) {
  const body = v.group.children[0]; if (!body || !body.material) return;
  const old = body.material, nm = old.clone(); nm.color.setHex(hex); v.colorHex = hex;
  v.group.traverse((o) => { if (o.isMesh && o.material === old) o.material = nm; });
}
function shopRow(title, desc, price, fn, disabled, label) {
  const row = document.createElement('div'); row.className = 'cheat-row shop-row';
  const b = document.createElement('b'); b.textContent = title; const s = document.createElement('span'); s.textContent = desc;
  const btn = document.createElement('button'); btn.type = 'button';
  btn.textContent = disabled ? disabled : price ? '$' + price.toLocaleString() : label || 'FREE';
  btn.disabled = !!disabled || (price > 0 && P.money < price);
  if (!disabled && price > P.money) btn.textContent = '$' + price.toLocaleString() + ' (not enough cash)';
  btn.addEventListener('click', () => { if (price && P.money < price) return; if (price) addMoney(-price); fn(); sfx.pickup ? sfx.pickup() : tone(880, 0.12, 0.2); renderShop(); });
  row.append(b, s, btn); $('shopList').append(row);
}
function renderShop() {
  const s = shopNow; if (!s) return; $('shopTitle').textContent = s.name; $('shopList').innerHTML = ''; $('shopMoney').textContent = 'Your cash: ' + fmtMoney(P.money);
  if (life && life.renderShop(s, shopRow)) return; if (jail && jail.shop(s, shopRow)) return;
  if (s.id === 'choice') { ENDINGS.forEach((o, i) => shopRow(o.title, o.desc, 0, () => pickEnding(i))); return; }
  if (s.id === 'show') {
    for (const c of SHOWROOM) shopRow(KINDS[c.kind].name, c.desc + ' · top speed ' + Math.round(KINDS[c.kind].max * 3.6) + ' km/h', c.price, () => buyCar(c));
  } else if (s.id === 'food') { renderDesiFood(s);
  } else if (s.id === 'hotel') { renderHotelDesk(s);
  } else if (s.id === 'air') { renderAirDesk(s);
  } else if (s.id === 'rail') { rail.desk(s, shopRow);
  } else if (s.id === 'guns') { renderGunShop();
  } else if (s.id === 'mod') {
    const v = P.car; if (!v) { $('shopList').textContent = 'Drive a car in here to modify it.'; return; }
    const md = modsOf(v);
    const lvl = (key, label, desc) => { const n = md[key], max = MOD_COST[key].length; shopRow(label + ' ' + '★'.repeat(n) + '☆'.repeat(max - n), desc, n < max ? MOD_COST[key][n] : 0, () => { md[key]++; v.nos = nosCap(v); toast(label + ' upgraded!'); }, n >= max ? 'MAX' : ''); };
    lvl('engine', 'ENGINE', 'More top speed and faster acceleration');
    lvl('nos', 'NITRO TANK', 'Boost lasts longer (Shift)');
    lvl('armor', 'ARMOR', 'Less damage from bullets and crashes');
    for (const [n, hex] of PAINTS) shopRow('PAINT · ' + n.toUpperCase(), 'Change the car colour', 500, () => repaint(v, hex));
  }
}
function openShop(s) {
  shopNow = s; shopOpen = true; for (const k in keys) keys[k] = false; fireHeld = false; aimHeld = false;
  $('shopPanel').hidden = false; renderShop(); if (document.pointerLockElement) document.exitPointerLock();
}
function closeShop() { if (!shopOpen || (shopNow && shopNow.id === 'choice')) return; shopOpen = false; shopNow = null; $('shopPanel').hidden = true; last = performance.now(); uiClosed(); }
$('shopClose').addEventListener('click', closeShop);
function buyCar(c) {
  const s = shopNow && shopNow.id === 'show' ? shopNow : SHOPS[0]; const x = s.x, z = s.z + 9; const cc = { x, z }; collideCircle(cc, 2.5);
  const v = createVehicle(c.kind, c.color, cc.x, cc.z, 0, 'parked'); v.owner = P.key || null; v.driverMesh.visible = false; v.bought = true; setTimeout(saveAll, 100);
  toast(KINDS[c.kind].name + ' bought! It is parked outside the showroom — press E.', 4);
  banner('NEW CAR', KINDS[c.kind].name, '#4fb3ff', 2.5);
}
function tryShop() {
  const s = nearShop(); if (!s) return false;
  if (s.id === 'air' || s.id === 'rail') { if (P.car) exitVehicle(false); openShop(s); return true; }
  if (s.id === 'track') { if (mission) { toast('Finish the current mission first'); return true; } if (gameMode) endMode(true); startRace(); return true; }
  if (s.id === 'repair') return false;
  if (s.id === 'mod' && !P.car) { toast('Bring a car to the modify shop'); return true; }
  if (s.id === 'show' && P.car) { exitVehicle(false); }
  openShop(s); return true;
}
function updateShops(dt) {
  repairCD -= dt;
  if (gpsWaypoint) {
    wpMarker.userData.arrow.position.y = 4 + Math.sin(elapsed * 3) * 0.4; wpMarker.userData.arrow.rotation.y += dt * 2;
    const ref = P.car ? P.car.pos : P.pos; if (!curHouse && dist2(ref.x, ref.z, gpsWaypoint.x, gpsWaypoint.z) < 14 * 14) { gpsWaypoint = null; wpMarker.visible = false; gpsCache = null; banner('ARRIVED', 'You reached your GPS point', '#b44cff', 2); tone(660, 0.12, 0.2); tone(990, 0.15, 0.2); }
  }
  for (const s of SHOPS) { s.m.userData.arrow.position.y = 4 + Math.sin(elapsed * 3) * 0.4; s.m.userData.arrow.rotation.y += dt * 2; }
  const s = nearShop(); if (!s || shopOpen) return;
  if (s.id === 'repair') {
    if (!P.car) { showPrompt('Bring a car here to repair it'); return; }
    const v = P.car, need = v.health < 99.5 || wanted > 0;
    if (!need) { showPrompt('Your car is in perfect shape'); return; }
    if (Math.abs(fwdSpeed(v)) > 4) { showPrompt('Stop the car to get it repaired'); return; }
    if (repairCD > 0) return;
    const cost = (v.health < 99.5 ? 500 : 0) + (wanted > 0 ? 1000 : 0);
    if (P.money < cost) { showPrompt('You need ' + fmtMoney(cost) + ' for the repair'); return; }
    addMoney(-cost); v.health = 100; undent(v); v.smokeT = 0; v.fireT = 0; const hadW = wanted > 0; if (hadW) { wanted = 0; heat = 0; }
    repairCD = 3; toast('Car repaired' + (hadW ? ' and the cops lost you' : '') + ' — ' + fmtMoney(cost), 3); tone(660, 0.15, 0.25); tone(990, 0.2, 0.2);
  } else showPrompt('E  —  ' + s.name + (s.id === 'mod' && !P.car ? ' (needs a car)' : ''));
}

/* ================= booster (Shift in car) ================= */
const nosCap = (v) => 100 * (1 + 0.6 * modsOf(v).nos);
let boostOn = false;
function updateBoost(dt) {
  const v = P.car; boostOn = false; if (!v || !v.alive) return;
  if (v.nos == null) v.nos = nosCap(v);
  const want = vpad.boost || ((keys.ShiftLeft || keys.ShiftRight || keys.KeyN) && (keys.KeyW || keys.ArrowUp || vpad.gas));
  if (want && v.nos > 0) {
    boostOn = true; v.nos = Math.max(0, v.nos - 32 * dt);
    const bx = v.pos.x - Math.sin(v.heading) * (v.cfg.L / 2 + 0.2), bz = v.pos.z - Math.cos(v.heading) * (v.cfg.L / 2 + 0.2);
    for (const s of [-0.45, 0.45]) emit('fire', bx + Math.cos(v.heading) * s, 0.55, bz - Math.sin(v.heading) * s, -Math.sin(v.heading) * 4, 0.3, -Math.cos(v.heading) * 4, 0.18, 0.55);
    shake = Math.max(shake, 0.12);
  } else if (!want) v.nos = Math.min(nosCap(v), v.nos + 9 * dt);
}

/* ================= GPS route (purple line like a sat-nav) ================= */
function gpsTarget() { return gpsWaypoint || gpsTarget0(); } // your own map click always wins
function gpsTarget0() {
  if (objMarker.visible) return objMarker.position;
  if (mission && mission.targets && mission.targets.length) return mission.targets[0].pos;
  if (mission && mission.blips && mission.blips.length) return { x: mission.blips[0][0], z: mission.blips[0][1] };
  return null;
}
let gpsWaypoint = null, gpsCache = null, gpsT = 0;
const nearLine = (v) => clamp(Math.round((v + HALF) / CELL), 0, N);
function gpsRoute() {
  const t = gpsTarget(); if (!t || curHouse || inRegion2(P.pos.x, P.pos.z)) return null;
  gpsT -= 1; if (gpsCache && gpsT > 0) return gpsCache; gpsT = 10;
  const ref = P.car ? P.car.pos : P.pos;
  const snap = (x, z) => { const i = nearLine(x), j = nearLine(z); const dx = Math.abs(x - node(i)), dz = Math.abs(z - node(j)); return { i, j, p: dx < dz ? [node(i), z] : [x, node(j)] }; };
  const a = snap(ref.x, ref.z), b = snap(t.x, t.z);
  const pts = [[ref.x, ref.z], a.p, [node(a.i), node(a.j)]];
  // go along the longer axis first so the line follows real roads
  if (Math.abs(b.i - a.i) >= Math.abs(b.j - a.j)) pts.push([node(b.i), node(a.j)]); else pts.push([node(a.i), node(b.j)]);
  pts.push([node(b.i), node(b.j)], b.p, [t.x, t.z]);
  gpsCache = pts; return pts;
}
function drawRoute(ctx, toXY, width) {
  const pts = gpsRoute(); if (!pts) return;
  ctx.save(); ctx.lineJoin = ctx.lineCap = 'round';
  ctx.beginPath(); pts.forEach(([x, z], i) => { const [px, py] = toXY(x, z); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
  ctx.strokeStyle = 'rgba(30,0,50,.7)'; ctx.lineWidth = width + 3; ctx.stroke();
  ctx.strokeStyle = '#b44cff'; ctx.lineWidth = width; ctx.stroke(); ctx.restore();
}

/* ================= electric gun + armed car ================= */
function bolt(a, b) {
  const pts = [a.clone()]; const n = 9;
  for (let i = 1; i < n; i++) { const p = a.clone().lerp(b, i / n); p.x += rand(-0.5, 0.5); p.y += rand(-0.5, 0.5); p.z += rand(-0.5, 0.5); pts.push(p); }
  pts.push(b.clone());
  for (const c of [0x9fe4ff, 0xffffff]) { const l = new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: c, transparent: true })); scene.add(l); tracers.push({ l, t: 0.07 }); }
}
function shockEntity(e, dir) {
  if (e.isPed) { knockPed(e, dir.x, dir.z, 5, true); for (let i = 0; i < 4; i++) emit('spark', e.pos.x, e.pos.y + 1, e.pos.z, rand(-3, 3), rand(1, 4), rand(-3, 3), 0.3, 0.4); }
  else if (e.isRemote) mpHit(e, 20);
  else if (e.isVehicle && e.alive) { damageVehicle(e, 18, true); if (e.role === 'police') addHeat(1); if (e.role === 'traffic') { e.stun = 2.5; e.vel.set(0, 0, 0); e.speed = 0; } else e.vel.multiplyScalar(0.2); }
}
function zap() {
  raycaster.setFromCamera({ x: 0, y: 0 }, camera); raycaster.far = 70;
  if (shootDirty) rebuildShootables();
  let hit = null;
  for (const h of raycaster.intersectObjects(shootables, true)) { const e = h.object.userData.entity; if (e && (e === P.car || e === P.ride)) continue; if (P.human.getObjectById(h.object.id)) continue; if (h.point.distanceTo(camera.position) < 3) continue; hit = h; break; }
  const from = _from.clone(); const to = hit ? hit.point.clone() : raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, 70);
  bolt(from, to); mpSend({ t: 'fx', k: 'zap', id: MP.id, a: [from.x, from.y, from.z], b: [to.x, to.y, to.z] }); tone(95, 0.25, 0.3, 'sawtooth'); noiseHit(0.15, 3000, 0.25, 'highpass');
  flashLight.position.copy(to); flashLight.color.setHex(0x7fd4ff); flashLight.intensity = 6; flashLight.distance = 18; setTimeout(() => flashLight.color.setHex(0xffb060), 120);
  const e = hit && hit.object.userData.entity; if (!e) return;
  shockEntity(e, raycaster.ray.direction);
  // chain lightning to up to 2 more nearby targets
  let last = to, n = 0; const done = new Set([e]);
  const cand = [...peds.filter((p) => p.state !== 'down'), ...vehicles.filter((v) => v.alive && v !== P.car)];
  for (const c of cand) { if (n >= 2 || done.has(c)) continue; if (dist2(c.pos.x, c.pos.z, to.x, to.z) < 100) { const p = new T.Vector3(c.pos.x, c.pos.y + 1, c.pos.z); bolt(last, p); shockEntity(c, raycaster.ray.direction); last = p; done.add(c); n++; } }
  alertPeds(P.pos, 30);
}
let carGunCD = 0, carRocketCD = 0, carGunSide = 1;
function armCar(g, k) {
  const gunM = M(0x1c1f22, { metalness: 0.8, roughness: 0.35 }), podM = M(0x3a3f2a, { roughness: 0.6 });
  const topY = 0.33 + k.H;
  for (const s of [-1, 1]) {
    const mount = new T.Mesh(new T.BoxGeometry(0.28, 0.22, 0.9), gunM); mount.position.set(s * (k.W / 2 - 0.25), topY + 0.12, k.L / 2 - 1.0); g.add(mount);
    const barrel = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 1.3, 8), gunM); barrel.rotation.x = Math.PI / 2; barrel.position.set(s * (k.W / 2 - 0.25), topY + 0.14, k.L / 2 - 0.2); g.add(barrel);
  }
  const pod = new T.Mesh(new T.BoxGeometry(1.1, 0.42, 1.3), podM); pod.position.set(0, topY + k.cab[1] + 0.25, k.cab[3]); g.add(pod);
  for (let i = 0; i < 4; i++) { const t = new T.Mesh(new T.CylinderGeometry(0.11, 0.11, 0.05, 10), M(0x111111)); t.rotation.x = Math.PI / 2; t.position.set(-0.3 + (i % 2) * 0.6, topY + k.cab[1] + 0.18 + ((i / 2) | 0) * 0.2, k.cab[3] + 0.66); g.add(t); }
  const plate = new T.Mesh(new T.BoxGeometry(k.W * 0.95, 0.35, 0.12), gunM); plate.position.set(0, 0.55, k.L / 2 + 0.02); g.add(plate);
}
function carGuns(dt) {
  const v = P.car; carGunCD -= dt; carRocketCD -= dt;
  if (v && v.kind === 'tank' && v.alive && !shopOpen && !talkOpen) {
    const tur = v.group.userData.turret; const want = angDiff(v.heading, camYaw); tur.rotation.y += angDiff(tur.rotation.y, want) * Math.min(1, dt * 3);
    if (fireHeld && carRocketCD <= 0) { carRocketCD = 1.4; raycaster.setFromCamera({ x: 0, y: 0 }, camera); const a = v.heading + tur.rotation.y;
      const from = new T.Vector3(v.pos.x + Math.sin(a) * 5, v.pos.y + 2.0, v.pos.z + Math.cos(a) * 5); const dir = raycaster.ray.direction.clone(); dir.y = clamp(dir.y, -0.1, 0.3); dir.normalize();
      launchProjectile('rocket', from, dir); noiseHit(0.5, 260, 0.9); shake = Math.max(shake, 0.3); alertPeds(v.pos, 60); }
    return true;
  }
  if (!v || v.kind !== 'warcar' || !v.alive || shopOpen || talkOpen) return false;
  const k = v.cfg, fx = Math.sin(v.heading), fz = Math.cos(v.heading), rx = Math.cos(v.heading), rz = -Math.sin(v.heading);
  if (fireHeld && carGunCD <= 0) {
    carGunCD = 0.07; carGunSide = -carGunSide;
    const off = carGunSide * (k.W / 2 - 0.25);
    const from = new T.Vector3(v.pos.x + fx * (k.L / 2 + 0.5) + rx * off, v.pos.y + 0.33 + k.H + 0.14, v.pos.z + fz * (k.L / 2 + 0.5) + rz * off);
    if (shootDirty) rebuildShootables();
    raycaster.setFromCamera({ x: rand(-0.015, 0.015), y: rand(-0.015, 0.015) }, camera); raycaster.far = 200;
    let hit = null;
    for (const h of raycaster.intersectObjects(shootables, true)) { const e = h.object.userData.entity; if (e === v) continue; if (h.point.distanceTo(camera.position) < 4) continue; hit = h; break; }
    const to = hit ? hit.point.clone() : raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, 200);
    tracer(from, to); mpSend({ t: 'fx', id: MP.id, a: [from.x, from.y, from.z], b: [to.x, to.y, to.z] }); sfx.gun(0.6); emit('fire', from.x, from.y, from.z, 0, 0, 0, 0.06, 0.6);
    if (hit) {
      const e = hit.object.userData.entity; emit('spark', to.x, to.y, to.z, rand(-3, 3), rand(1, 4), rand(-3, 3), 0.25, 0.35);
      if (e && e.isRemote) mpHit(e, 8);
      else if (e && e.isPed) knockPed(e, raycaster.ray.direction.x, raycaster.ray.direction.z, 6, true);
      else if (e && e.isVehicle) { damageVehicle(e, 9, true); if (e.role === 'police') addHeat(1); else if (e.role === 'traffic' && e.alive) { e.stun = 1; e.vel.set(Math.sin(e.heading) * e.speed, 0, Math.cos(e.heading) * e.speed); } }
    }
    alertPeds(v.pos, 40);
  }
  if ((aimHeld || keys.KeyG) && carRocketCD <= 0) {
    carRocketCD = 0.8;
    raycaster.setFromCamera({ x: 0, y: 0 }, camera);
    const from = new T.Vector3(v.pos.x + fx * (k.L / 2 + 1), v.pos.y + 0.33 + k.H + k.cab[1] + 0.25, v.pos.z + fz * (k.L / 2 + 1));
    const dir = raycaster.ray.direction.clone(); dir.y = Math.max(-0.08, Math.min(0.25, dir.y)); dir.normalize();
    launchProjectile('rocket', from, dir); sfx.whoosh(); noiseHit(0.4, 900, 0.7); alertPeds(v.pos, 50);
  }
  return true;
}

const mpLastPos = new T.Vector3(); let mpSpeed = 0;
/* ================= online multiplayer: play with friends (PeerJS, room code) ================= */
// Star network: the host relays every message, so up to 4 players (host + 3 friends) see each other.
// Each player still has their own traffic / police / missions; friends, their cars, shots and chat are shared.
const MP = { peer: null, host: false, conns: [], id: null, code: null, remotes: new Map(), sendT: 0, myName: '' };
const MP_PREFIX = 'dsatcity-room-';
const mpOn = () => !!MP.peer && (MP.host || MP.conns.length > 0);
function mpStatus(t, bad) { const el = $('mpStatus'); el.textContent = t; el.classList.toggle('bad', !!bad); }
function mpName() { const v = ($('mpName').value || '').trim().slice(0, 16); return v || cap(P.def.name); }
function mpLeave(silent) {
  for (const c of MP.conns) { try { c.close(); } catch (e) { /* ignore */ } }
  if (MP.peer) { try { MP.peer.destroy(); } catch (e) { /* ignore */ } }
  MP.peer = null; MP.conns = []; MP.host = false; MP.code = null;
  for (const id of [...MP.remotes.keys()]) mpRemoveRemote(id);
  $('mpCode').textContent = '—'; $('mpLeave').hidden = true; $('mpHostBtn').disabled = $('mpJoinBtn').disabled = false;
  if (!silent) mpStatus('You are offline.'); mpUpdateList();
}
function mpNeedLib() { if (window.Peer) return true; mpStatus('Online library failed to load (lib/peerjs.min.js). Check your internet.', true); return false; }
function mpHost() {
  if (!mpNeedLib()) return; mpLeave(true);
  const code = String(Math.floor(100000 + Math.random() * 900000));
  mpStatus('Creating room…');
  const peer = new Peer(MP_PREFIX + code); MP.peer = peer; MP.host = true; MP.code = code; vcWirePeer(peer);
  peer.on('open', (id) => { MP.id = id; $('mpCode').textContent = code; $('mpLeave').hidden = false; $('mpHostBtn').disabled = $('mpJoinBtn').disabled = true; mpStatus('Room ready! Send this code to your friends: ' + code); });
  peer.on('connection', (c) => {
    if (MP.conns.length >= 3) { c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 300); }); return; }
    mpWire(c);
  });
  peer.on('error', (e) => { mpStatus(e.type === 'unavailable-id' ? 'That code is busy — press Create Room again.' : e.type === 'network' || e.type === 'server-error' ? 'Could not reach the internet / server.' : 'Error: ' + e.type, true); if (e.type === 'unavailable-id' || e.type === 'network' || e.type === 'server-error') mpLeave(true); });
  peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) { /* ignore */ } });
}
function mpJoin() {
  if (!mpNeedLib()) return;
  const code = ($('mpJoinCode').value || '').replace(/\D/g, '');
  if (code.length !== 6) { mpStatus('Enter the 6-digit room code.', true); return; }
  mpLeave(true); mpStatus('Joining…');
  const peer = new Peer(); MP.peer = peer; MP.host = false; MP.code = code; vcWirePeer(peer);
  peer.on('open', (id) => {
    MP.id = id; const c = peer.connect(MP_PREFIX + code, { reliable: true }); mpWire(c);
    setTimeout(() => { if (MP.peer === peer && !MP.conns.length) mpStatus('Room not found — check the code and make sure your friend\'s game is open.', true); }, 9000);
  });
  peer.on('error', (e) => { mpStatus(e.type === 'peer-unavailable' ? 'No room with that code.' : e.type === 'network' || e.type === 'server-error' ? 'Could not reach the internet / server.' : 'Error: ' + e.type, true); if (MP.peer === peer && !MP.conns.length) mpLeave(true); });
}
function mpWire(c) {
  c.on('open', () => {
    MP.conns.push(c); c.send({ t: 'hello', id: MP.id, name: mpName(), char: P.key });
    if (!MP.host) { $('mpCode').textContent = MP.code; $('mpLeave').hidden = false; $('mpHostBtn').disabled = $('mpJoinBtn').disabled = true; mpStatus('Connected! Room ' + MP.code); }
    mpUpdateList();
  });
  c.on('data', (m) => mpRecv(m, c));
  c.on('close', () => {
    MP.conns = MP.conns.filter((x) => x !== c);
    for (const [id, r] of MP.remotes) if (r.conn === c) { toast(r.name + ' left the game', 3); mpRemoveRemote(id); if (MP.host) mpBroadcast({ t: 'bye', id }); }
    if (!MP.host) { mpStatus('Lost connection to the host.', true); mpLeave(true); }
    mpUpdateList();
  });
}
function mpBroadcast(m, except) { for (const c of MP.conns) if (c !== except && c.open) { try { c.send(m); } catch (e) { /* ignore */ } } }
function mpSend(m) { if (mpOn()) mpBroadcast(m); }
function mpRecv(m, c) {
  if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
  if (MP.host && m.t !== 'hello') mpBroadcast(m, c); // relay to everyone else
  const id = typeof m.id === 'string' ? m.id.slice(0, 64) : null;
  if (m.t === 'full') { mpStatus('Room is full (4 players).', true); mpLeave(true); return; }
  if (m.t === 'hello' && id) {
    if (MP.host) { mpBroadcast(m, c); c.send({ t: 'hello', id: MP.id, name: mpName(), char: P.key }); for (const [rid, r] of MP.remotes) c.send({ t: 'hello', id: rid, name: r.name, char: r.char }); }
    const r = mpRemote(id, m, c); toast('🎮 ' + r.name + ' joined the game!', 3.5); mpUpdateList(); if (VC.mic) setTimeout(vcCallAll, 500); return;
  }
  if (!id || id === MP.id) return;
  if (m.t === 'bye') { mpRemoveRemote(id); mpUpdateList(); return; }
  const r = MP.remotes.get(id) || (m.t === 's' ? mpRemote(id, m, c) : null); if (!r) return;
  if (m.t === 's') mpApplyState(r, m);
  else if (m.t === 'fx' && Array.isArray(m.a) && Array.isArray(m.b)) { const a = new T.Vector3(+m.a[0], +m.a[1], +m.a[2]), b = new T.Vector3(+m.b[0], +m.b[1], +m.b[2]); if (m.k === 'zap') bolt(a, b); else tracer(a, b); if (dist2(a.x, a.z, P.pos.x, P.pos.z) < 6400) sfx.gun(0.25); }
  else if (m.t === 'boom') { explosion(+m.x, +m.y, +m.z); }
  else if (m.t === 'rocket' && Array.isArray(m.a) && Array.isArray(m.d)) { mpRocket(new T.Vector3(+m.a[0], +m.a[1], +m.a[2]), new T.Vector3(+m.d[0], +m.d[1], +m.d[2])); }
  else if (m.t === 'hit' && m.to === MP.id) { const d = clamp(+m.dmg || 0, 0, 100); if (P.car) damageVehicle(P.car, d, false); else hurtPlayer(d); if (P.health <= 0 || (P.car && !P.car.alive)) mpSend({ t: 'kill', id: MP.id, by: id }); }
  else if (m.t === 'kill' && m.by === MP.id) { toast('💀 You took down ' + r.name + '!', 3); addMoney(200); }
  else if (m.t === 'chat' && typeof m.text === 'string') { mpChatLine(r.name, m.text.slice(0, 160), r.color); }
}
const MP_COLORS = ['#ff6fae', '#ffd000', '#b44cff', '#ff7a2f'];
function mpRemote(id, m, conn) {
  let r = MP.remotes.get(id);
  const ch = CHARS[m.char] ? m.char : 'daniyal';
  if (!r) {
    const look = Object.assign({ hero: true }, CHARS[ch].look); const h = makeHuman(look); scene.add(h); h.userData.keep = true;
    const color = MP_COLORS[MP.remotes.size % MP_COLORS.length];
    r = { id, name: 'Friend', char: ch, h, color, conn, pos: new T.Vector3(), tgt: new T.Vector3(), face: 0, tFace: 0, y: 0.3, car: null, carKey: '', last: performance.now(), speed: 0, tag: null, hp: 100, isRemote: true };
    h.traverse((o) => (o.userData.entity = r));
    r.tag = mpNameTag(); h.add(r.tag);
    MP.remotes.set(id, r); shootDirty = true;
  }
  if (typeof m.name === 'string') { r.name = m.name.slice(0, 16) || 'Friend'; mpDrawTag(r); }
  return r;
}
function mpNameTag() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), depthTest: false, transparent: true }));
  s.scale.set(2.4, 0.6, 1); s.position.y = 2.35; s.renderOrder = 5; s.userData.c = c; s.raycast = () => {}; return s;
}
function mpDrawTag(r) {
  const c = r.tag.userData.c, g = c.getContext('2d'); g.clearRect(0, 0, 256, 64);
  g.fillStyle = 'rgba(0,0,0,.6)'; g.beginPath(); g.roundRect ? g.roundRect(8, 8, 240, 44, 12) : g.rect(8, 8, 240, 44); g.fill();
  g.fillStyle = r.color; g.font = '700 28px Oswald, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(r.name.toUpperCase(), 128, 31);
  r.tag.material.map.needsUpdate = true;
}
function mpRemoveRemote(id) {
  const r = MP.remotes.get(id); if (!r) return;
  scene.remove(r.h); animated.delete(r.h); if (r.car) scene.remove(r.car.group); vcCleanup(id);
  MP.remotes.delete(id); shootDirty = true;
}
function mpApplyState(r, m) {
  const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
  r.tgt.set(clamp(num(m.x), -3000, 6000), num(m.y, 0.3), clamp(num(m.z), -3000, 3000)); r.tFace = num(m.f); r.speed = num(m.sp); r.hp = num(m.hp, 100); r.last = performance.now();
  if (CHARS[m.char] && m.char !== r.char) { r.char = m.char; }
  const car = m.car;
  if (car && KINDS[car.k]) {
    const key = car.k + ':' + (car.c | 0);
    if (r.carKey !== key) {
      if (r.car) scene.remove(r.car.group);
      r.car = makeCar(car.k, car.c | 0); if (car.k === 'warcar') armCar(r.car.group, KINDS.warcar);
      r.car.group.traverse((o) => (o.userData.entity = r)); scene.add(r.car.group); r.carKey = key; shootDirty = true;
      r.car.group.position.set(num(car.x), 0.3, num(car.z)); r.car.group.rotation.y = num(car.h);
    }
    r.car.tx = num(car.x); r.car.tz = num(car.z); r.car.th = num(car.h); r.car.ty = num(car.y, 0.3); r.car.st = num(car.s);
  } else if (r.car) { scene.remove(r.car.group); r.car = null; r.carKey = ''; shootDirty = true; }
}
function mpUpdate(dt) {
  if (!MP.peer) return;
  // send my state ~12 times a second
  if (dt > 0) { const d = Math.hypot(P.pos.x - mpLastPos.x, P.pos.z - mpLastPos.z); mpSpeed += (Math.min(20, d / dt) - mpSpeed) * Math.min(1, dt * 8); mpLastPos.copy(P.pos); }
  MP.sendT -= dt;
  if (MP.sendT <= 0 && mpOn()) {
    MP.sendT = 1 / 12; const v = P.car;
    const st = { t: 's', id: MP.id, name: mpName(), char: P.key, x: +P.pos.x.toFixed(2), y: +P.y.toFixed(2), z: +P.pos.z.toFixed(2), f: +P.face.toFixed(3), sp: +mpSpeed.toFixed(2), hp: Math.round(P.health) };
    if (curHouse) { st.x = 99999; }
    if (v && v.alive) st.car = { k: v.kind, c: v.colorHex | 0, x: +v.pos.x.toFixed(2), y: +v.pos.y.toFixed(2), z: +v.pos.z.toFixed(2), h: +v.heading.toFixed(3), s: +v.steer.toFixed(2) };
    mpBroadcast(st);
  }
  // smooth remote players
  const k = Math.min(1, dt * 10);
  for (const [id, r] of MP.remotes) {
    if (performance.now() - r.last > 15000) { mpRemoveRemote(id); continue; }
    const away = r.tgt.x > 50000; r.h.visible = !away && !r.car;
    if (r.car) {
      const g = r.car.group; g.visible = !away;
      g.position.x += (r.car.tx - g.position.x) * k; g.position.z += (r.car.tz - g.position.z) * k; g.position.y = r.car.ty;
      g.rotation.y += angDiff(g.rotation.y, r.car.th) * k;
      for (const f of r.car.fronts) f.rotation.y = r.car.st;
      r.pos.set(g.position.x, g.position.y, g.position.z);
      if (r.car.driverMesh) r.car.driverMesh.visible = true;
    } else if (!away) {
      if (r.pos.distanceTo(r.tgt) > 30) r.pos.copy(r.tgt); else r.pos.lerp(r.tgt, k);
      r.face += angDiff(r.face, r.tFace) * k;
      r.h.position.copy(r.pos); r.h.rotation.y = r.face;
      animateHuman(r.h, elapsed * 6, clamp(r.speed / 8.2, 0, 1));
    }
  }
}
function mpRocket(from, dir) {
  const m = new T.Mesh(rocketGeo, M(0x55602f)); m.position.copy(from); m.lookAt(from.clone().add(dir)); scene.add(m);
  // visual-only rocket from a friend: flies and explodes locally, no damage to you (the shooter sends a hit if it lands on you)
  projectiles.push({ type: 'rocket', m, vel: dir.clone().multiplyScalar(70), t: 0, remote: true });
}
function mpHit(r, dmg) { if (mpOn()) mpSend({ t: 'hit', id: MP.id, to: r.id, dmg: Math.round(dmg) }); for (let i = 0; i < 3; i++) emit('spark', r.pos.x, r.pos.y + 1.2, r.pos.z, rand(-3, 3), rand(1, 4), rand(-3, 3), 0.25, 0.35); }
function mpBlastHits(x, z) { for (const r of MP.remotes.values()) { const d = Math.sqrt(dist2(r.pos.x, r.pos.z, x, z)); if (d < 8) mpHit(r, 60 * (1 - d / 8) + 10); } }
function mpChatLine(name, text, color) {
  const row = document.createElement('div'); const b = document.createElement('b'); b.textContent = name + ': '; b.style.color = color || '#fff';
  row.append(b, document.createTextNode(text)); const box = $('mpChatLog'); box.append(row); while (box.children.length > 6) box.firstChild.remove();
  box.hidden = false; row.dataset.t = performance.now(); tone(1200, 0.06, 0.15);
}
function mpUpdateList() {
  const el = $('mpPlayers'); el.innerHTML = '';
  if (!MP.peer) { el.textContent = ''; return; }
  const me = document.createElement('div'); me.textContent = '⭐ ' + mpName() + (MP.host ? ' (host)' : ''); el.append(me);
  for (const r of MP.remotes.values()) { const d = document.createElement('div'); d.textContent = '🎮 ' + r.name; d.style.color = r.color; el.append(d); }
  vcUi(); $('mpBadge').hidden = !MP.remotes.size; $('mpBadge').textContent = '🌐 ONLINE · ' + (MP.remotes.size + 1) + ' players · Room ' + (MP.code || '');
}
let mpOpen = false, chatOpen = false;
function openMp() { mpOpen = true; for (const k in keys) keys[k] = false; fireHeld = aimHeld = false; $('mpPanel').hidden = false; if (!$('mpName').value) $('mpName').value = cap(P.def.name); mpUpdateList(); if (document.pointerLockElement) document.exitPointerLock(); }
function closeMp() { if (!mpOpen) return; mpOpen = false; $('mpPanel').hidden = true; last = performance.now(); uiClosed(); }
function openChat() { if (!mpOn()) { toast('Press J and join a room with friends first'); return; } chatOpen = true; for (const k in keys) keys[k] = false; $('mpChatBox').hidden = false; $('mpChatIn').value = ''; $('mpChatIn').focus(); }
function closeChat() { chatOpen = false; $('mpChatBox').hidden = true; $('mpChatIn').blur(); last = performance.now(); }
$('mpHostBtn').addEventListener('click', mpHost);
$('mpJoinBtn').addEventListener('click', mpJoin);
$('mpLeave').addEventListener('click', () => mpLeave(false));
$('mpClose').addEventListener('click', closeMp);
$('mpCopy').addEventListener('click', () => { if (MP.code && navigator.clipboard) navigator.clipboard.writeText(MP.code).then(() => mpStatus('Code copied: ' + MP.code)).catch(() => {}); });
for (const id of ['mpName', 'mpJoinCode']) $(id).addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') closeMp(); if (e.key === 'Enter' && id === 'mpJoinCode') mpJoin(); });
$('mpChatIn').addEventListener('keydown', (e) => {
  e.stopPropagation();
  if (e.key === 'Enter') { const t = e.target.value.trim(); if (t) { mpSend({ t: 'chat', id: MP.id, text: t.slice(0, 160) }); mpChatLine(mpName(), t.slice(0, 160), P.def.color); } closeChat(); }
  else if (e.key === 'Escape') closeChat();
});
$('mpOpenStart').addEventListener('click', () => { $('mpPanel').hidden = false; mpOpen = true; if (!$('mpName').value) $('mpName').value = cap(players[chosen].def.name); });
$('mpPauseBtn').addEventListener('click', () => { setPaused(false); openMp(); });
setInterval(() => { const box = $('mpChatLog'); for (const r of [...box.children]) if (performance.now() - +r.dataset.t > 12000) r.remove(); if (!box.children.length) box.hidden = true; }, 1000);

/* ================= settings (English) ================= */
const SET = { ctl: 'keyboard', gfx: 'auto', sens: 1, vol: 0.55, music: true, cam: 0, aimAssist: false, people: 'real', cars: 'real', fx4: !matchMedia('(prefers-reduced-motion: reduce)').matches };
try { Object.assign(SET, JSON.parse(localStorage.getItem('dsatcity_settings') || '{}')); } catch (e) { /* ignore */ }
function saveSettings() { try { localStorage.setItem('dsatcity_settings', JSON.stringify(SET)); } catch (e) { /* ignore */ } }
function renderSettings() {
  document.querySelectorAll('#setPanel [data-set]').forEach((b) => b.classList.toggle('on', String(SET[b.dataset.set]) === b.dataset.val));
  $('setSens').value = SET.sens; $('setVol').value = SET.vol; $('setSensV').textContent = SET.sens.toFixed(1) + 'x'; $('setVolV').textContent = Math.round(SET.vol * 100) + '%';
}
function applySettings() {
  if (A.master) A.master.gain.value = A.on ? SET.vol : 0;
  A.radio = SET.music; camDistMode = SET.cam | 0;
  if (SET.gfx === 'low' && !lowGfx) { lowGfx = true; applyQuality(); } else if (SET.gfx !== 'low' && lowGfx) { lowGfx = false; applyQuality(); }
  if (SET.gfx === 'high') { autoBloomOff = false; resScale = 1; applyRes(); }
  if (fourd) fourd.set(SET.fx4); updateCarCtl();
}
let setOpen = false;
function openSettings() { setOpen = true; for (const k in keys) keys[k] = false; fireHeld = aimHeld = false; $('setPanel').hidden = false; renderSettings(); if (document.pointerLockElement) document.exitPointerLock(); }
function closeSettings() { setOpen = false; $('setPanel').hidden = true; saveSettings(); applySettings(); last = performance.now(); uiClosed(); }
document.querySelectorAll('#setPanel [data-set]').forEach((b) => b.addEventListener('click', () => {
  const k = b.dataset.set, v = b.dataset.val; const old = SET[k]; SET[k] = v === 'true' ? true : v === 'false' ? false : isNaN(+v) ? v : +v; renderSettings(); saveSettings(); applySettings();
  if ((k === 'people' || k === 'cars') && old !== SET[k]) toast('Saved — reload the game (F5) to apply', 4);
}));
$('setSens').addEventListener('input', (e) => { SET.sens = +e.target.value; renderSettings(); saveSettings(); });
$('setVol').addEventListener('input', (e) => { SET.vol = +e.target.value; renderSettings(); saveSettings(); applySettings(); });
$('setClose').addEventListener('click', closeSettings);
$('setBtnPause').addEventListener('click', openSettings);
$('setBtnStart').addEventListener('click', openSettings);

/* ================= on-screen car controls: buttons or steering wheel ================= */
const vpad = { steer: 0, gas: 0, brake: 0, boost: false, hb: false };
const padOn = () => SET.ctl !== 'keyboard';
function updateCarCtl() {
  const show = started && !!P.car && padOn();
  $('carCtl').hidden = !show; document.body.classList.toggle('pad-on', show); if (!show) return;
  $('carCtl').classList.toggle('wheel-mode', SET.ctl === 'wheel');
}
function holdBtn(id, on, off) {
  const el = $(id);
  const d = (e) => { e.preventDefault(); e.stopPropagation(); on(); el.classList.add('down'); };
  const u = (e) => { e.preventDefault(); off(); el.classList.remove('down'); };
  el.addEventListener('pointerdown', (e) => { el.setPointerCapture?.(e.pointerId); d(e); });
  el.addEventListener('pointerup', u); el.addEventListener('pointercancel', u); el.addEventListener('lostpointercapture', u);
}
holdBtn('ccLeft', () => (vpad.steer = 1), () => (vpad.steer = 0));
holdBtn('ccRight', () => (vpad.steer = -1), () => (vpad.steer = 0));
holdBtn('ccGas', () => (vpad.gas = 1), () => (vpad.gas = 0));
holdBtn('ccBrake', () => (vpad.brake = 1), () => (vpad.brake = 0));
holdBtn('ccBoost', () => (vpad.boost = true), () => (vpad.boost = false));
holdBtn('ccHb', () => (vpad.hb = true), () => (vpad.hb = false));
$('ccExit').addEventListener('click', (e) => { e.stopPropagation(); toggleVehicle(); });
{ // steering wheel drag
  const w = $('ccWheel'); let drag = null, ang = 0;
  const angleOf = (e) => { const r = w.getBoundingClientRect(); return Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2))); };
  w.addEventListener('pointerdown', (e) => { e.preventDefault(); w.setPointerCapture?.(e.pointerId); drag = { a0: angleOf(e), base: ang }; });
  w.addEventListener('pointermove', (e) => { if (!drag) return; let d = angleOf(e) - drag.a0; d = Math.atan2(Math.sin(d), Math.cos(d)); ang = clamp(drag.base + d, -2.1, 2.1); vpad.steer = -ang / 2.1; w.style.transform = 'rotate(' + ang + 'rad)'; });
  const end = () => { drag = null; const back = () => { if (drag) return; ang *= 0.6; if (Math.abs(ang) < 0.02) ang = 0; vpad.steer = -ang / 2.1; w.style.transform = 'rotate(' + ang + 'rad)'; if (ang) requestAnimationFrame(back); }; back(); };
  w.addEventListener('pointerup', end); w.addEventListener('pointercancel', end);
}

/* ================= top health bar + low-health red screen ================= */
let lastHealth = 100;
function updateTopHealth() {
  const hp = clamp(P.health, 0, 100);
  $('topHpFill').style.width = hp + '%'; $('topHpNum').textContent = Math.ceil(hp);
  $('topHp').classList.toggle('low', hp < 35);
  if (hp < lastHealth - 0.5) { const f = $('hitFlash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
  lastHealth = hp;
  $('vHealth').style.width = hp + '%'; $('vStam').style.width = (P.stam == null ? 100 : P.stam) + '%'; $('vFocus').style.width = (P.focus == null ? 100 : P.focus) + '%'; $('vitals').classList.toggle('tired', !!P.tired);
  $('lowHpVignette').style.opacity = hp >= 60 ? 0 : ((60 - hp) / 60).toFixed(2);
}

/* ================= weapons in hand: draw first, then fire ================= */
const GUN_MAT = M(0x1b1d20, { metalness: 0.7, roughness: 0.35 }), GUN_MAT2 = M(0x5a4a36, { roughness: 0.7 }), GUN_TUBE = M(0x4b5a2c, { roughness: 0.6 }), GUN_ELEC = new T.MeshStandardMaterial({ color: 0x1c2a3a, emissive: 0x3fb6ff, emissiveIntensity: 1.2 });
function gunModel(id) {
  const g = new T.Group();
  const b = (w, h, d, m, x, y, z) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
  if (id === 'pistol') { b(0.05, 0.08, 0.2, GUN_MAT, 0, 0, 0.06); b(0.045, 0.12, 0.06, GUN_MAT, 0, -0.08, 0); }
  else if (id === 'smg') { b(0.06, 0.09, 0.36, GUN_MAT, 0, 0, 0.12); b(0.04, 0.16, 0.05, GUN_MAT, 0, -0.1, 0.12); b(0.045, 0.1, 0.05, GUN_MAT, 0, -0.08, 0); }
  else if (id === 'shotgun') { b(0.06, 0.08, 0.8, GUN_MAT, 0, 0, 0.3); b(0.07, 0.12, 0.3, GUN_MAT2, 0, -0.04, -0.15); }
  else if (id === 'rifle' || id === 'mg') { b(0.06, 0.1, 0.75, GUN_MAT, 0, 0, 0.25); b(0.05, 0.18, 0.07, GUN_MAT, 0, -0.12, 0.2); b(0.06, 0.12, 0.25, id === 'mg' ? GUN_MAT : GUN_MAT2, 0, -0.03, -0.18); if (id === 'mg') b(0.12, 0.12, 0.14, GUN_MAT2, 0.07, -0.08, 0.15); }
  else if (id === 'sniper') { b(0.05, 0.08, 1.05, GUN_MAT, 0, 0, 0.35); b(0.05, 0.05, 0.25, GUN_MAT, 0, 0.08, 0.2); b(0.06, 0.12, 0.3, GUN_MAT2, 0, -0.03, -0.2); }
  else if (id === 'minigun') { for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const c = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, 0.8, 6), GUN_MAT); c.rotation.x = Math.PI / 2; c.position.set(Math.cos(a) * 0.06, Math.sin(a) * 0.06, 0.35); g.add(c); } b(0.18, 0.18, 0.3, GUN_MAT, 0, 0, -0.05); }
  else if (id === 'rpg') { const t = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 1.1, 10), GUN_TUBE); t.rotation.x = Math.PI / 2; t.position.z = 0.2; g.add(t); b(0.05, 0.14, 0.06, GUN_MAT, 0, -0.12, 0.1); }
  else if (id === 'grenade') { const s = new T.Mesh(new T.SphereGeometry(0.07, 10, 8), GUN_TUBE); g.add(s); }
  else if (id === 'elec') { b(0.07, 0.1, 0.32, GUN_MAT, 0, 0, 0.1); const c = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.16, 8), GUN_ELEC); c.rotation.x = Math.PI / 2; c.position.set(0, 0.02, 0.32); g.add(c); b(0.045, 0.12, 0.06, GUN_MAT, 0, -0.08, 0); }
  return g;
}
const heldGuns = new Map();
function updateHeldGun() {
  for (const k in players) {
    const o = players[k]; const h = o.human; let cur = heldGuns.get(h);
    const want = o === P && !P.car && !P.ride && !P.heli && !P.seat && playerDownT <= 0 && P.weapon !== 'fist' ? P.weapon : null;
    if (!want) { if (cur) cur.g.visible = false; continue; }
    if (!cur || cur.id !== want) { if (cur) h.remove(cur.g); cur = { id: want, g: gunModel(want) }; h.add(cur.g); heldGuns.set(h, cur); }
    cur.g.visible = true;
    const aiming = aimHeld || fireHeld; const heavy = want === 'rpg' || want === 'minigun';
    if (aiming || heavy) { cur.g.position.set(heavy ? 0.28 : 0.22, heavy ? 1.42 : 1.36, 0.42); cur.g.rotation.set(-camPitch * 0.5 + 0.05, 0, 0); }
    else { cur.g.position.set(0.26, 0.92, 0.12); cur.g.rotation.set(0.9, 0, 0); }
    cur.g.position.y -= (o.crouchK || 0) * 0.32;
  }
}
function holster() { if (P.weapon !== 'fist') { P.weapon = 'fist'; toast('Weapon put away'); } }

/* ================= voice chat (mic + speaker, like squad games) ================= */
const VC = { mic: false, spk: true, stream: null, calls: new Map(), audios: new Map(), asking: false };
function vcUi() {
  $('vcMic').classList.toggle('on', VC.mic); $('vcMic').querySelector('b').textContent = VC.mic ? 'MIC ON' : 'MIC OFF';
  $('vcSpk').classList.toggle('on', VC.spk); $('vcSpk').querySelector('b').textContent = VC.spk ? 'SPEAKER ON' : 'SPEAKER OFF';
  $('vcBar').hidden = !MP.peer;
}
async function vcGetMic() {
  if (VC.stream) return VC.stream;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('Microphone is not supported in this browser'); return null; }
  try { VC.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); return VC.stream; }
  catch (e) { toast('Microphone permission denied — allow it in the browser address bar', 4); return null; }
}
function vcCallAll() {
  if (!VC.stream || !MP.peer || !MP.peer.call) return;
  for (const r of MP.remotes.values()) if (!VC.calls.has(r.id)) {
    try { const c = MP.peer.call(r.id, VC.stream, { metadata: { from: MP.id } }); if (c) { VC.calls.set(r.id, c); c.on('stream', (s) => vcPlay(r.id, s)); c.on('close', () => VC.calls.delete(r.id)); } } catch (e) { /* ignore */ }
  }
}
function vcPlay(id, stream) {
  let a = VC.audios.get(id);
  if (!a) { a = new Audio(); a.autoplay = true; VC.audios.set(id, a); }
  a.srcObject = stream; a.muted = !VC.spk; a.play().catch(() => {});
}
function vcWirePeer(peer) {
  peer.on('call', (call) => {
    const from = call.peer; call.answer(VC.stream || undefined);
    call.on('stream', (s) => vcPlay(from, s));
  });
}
async function vcToggleMic() {
  if (!mpOn()) { toast('Join a room first (press J) to use voice chat'); return; }
  if (!VC.mic) {
    const s = await vcGetMic(); if (!s) return;
    s.getAudioTracks().forEach((t) => (t.enabled = true)); VC.mic = true; vcCallAll(); toast('🎤 Mic ON — your friends can hear you');
  } else { if (VC.stream) VC.stream.getAudioTracks().forEach((t) => (t.enabled = false)); VC.mic = false; toast('🎤 Mic OFF'); }
  vcUi();
}
function vcToggleSpk() {
  VC.spk = !VC.spk; for (const a of VC.audios.values()) { a.muted = !VC.spk; if (VC.spk) a.play().catch(() => {}); }
  toast(VC.spk ? '🔊 Speaker ON' : '🔇 Speaker OFF'); vcUi();
}
function vcCleanup(id) { const c = VC.calls.get(id); if (c) { try { c.close(); } catch (e) { /* ignore */ } VC.calls.delete(id); } const a = VC.audios.get(id); if (a) { a.srcObject = null; VC.audios.delete(id); } }
$('vcMic').addEventListener('click', (e) => { e.stopPropagation(); vcToggleMic(); });
$('vcSpk').addEventListener('click', (e) => { e.stopPropagation(); vcToggleSpk(); });

/* ================= motorbike ================= */
function makeBike(color) {
  const g = new T.Group(); const paint = M(color, { metalness: 0.55, roughness: 0.3 });
  const b = (w, h, d, m, x, y, z, rx) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); if (rx) o.rotation.x = rx; o.castShadow = true; g.add(o); return o; };
  b(0.32, 0.34, 1.0, paint, 0, 0.78, 0.05);        // tank + body
  b(0.3, 0.12, 0.7, M(0x111111), 0, 0.98, -0.35);  // seat
  b(0.26, 0.22, 0.5, paint, 0, 0.86, -0.75, -0.25); // tail
  b(0.28, 0.3, 0.45, M(0x2a2d33, { metalness: 0.6 }), 0, 0.5, 0.05); // engine
  b(0.08, 0.08, 0.7, M(0xbfc3c8, { metalness: 0.9, roughness: 0.2 }), 0.18, 0.42, -0.45); // exhaust
  b(0.06, 0.6, 0.06, M(0x888c92, { metalness: 0.8 }), 0, 0.72, 0.72, 0.35); // fork
  b(0.7, 0.05, 0.05, M(0x111111), 0, 1.12, 0.62); // handlebar
  b(0.22, 0.16, 0.08, new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d0, emissiveIntensity: 0.8 }), 0, 0.98, 0.84); // headlight
  b(0.16, 0.06, 0.04, new T.MeshStandardMaterial({ color: 0x550000, emissive: 0xff2020, emissiveIntensity: 0.8 }), 0, 0.92, -1.02);
  const wheels = [], fronts = [];
  for (const sz of [0.78, -0.78]) {
    const piv = new T.Group(); piv.position.set(0, 0.38, sz); g.add(piv);
    const w = new T.Mesh(WHEEL_GEO, tireMat); w.scale.set(0.45, 1, 1); w.castShadow = true; piv.add(w); w.add(new T.Mesh(RIM_GEO, rimMat));
    wheels.push(w); if (sz > 0) fronts.push(piv);
  }
  const drv = new T.Group();
  box(drv, 0.42, 0.5, 0.26, M(pick(SHIRTS)), 0, 0.25, 0, false); box(drv, 0.24, 0.26, 0.26, M(0x111111), 0, 0.68, 0.02, false);
  box(drv, 0.14, 0.5, 0.14, M(0x23262d), -0.13, -0.15, 0.2, false); box(drv, 0.14, 0.5, 0.14, M(0x23262d), 0.13, -0.15, 0.2, false);
  drv.position.set(0, 1.05, -0.25); drv.rotation.x = 0.25; drv.visible = false; g.add(drv);
  return { group: g, wheels, fronts, driverMesh: drv, paint };
}

/* ================= desi vehicles: auto rickshaw, tractor, truck, bus, jeep, commuter bike ================= */
function desiWheel(g, x, y, z, r, w, front, wheels, fronts) {
  const piv = new T.Group(); piv.position.set(x, y, z); g.add(piv);
  const t = new T.Mesh(WHEEL_GEO, tireMat); t.scale.set(w / 0.28, r / 0.38, r / 0.38); t.castShadow = true; piv.add(t);
  const rim = new T.Mesh(RIM_GEO, rimMat); t.add(rim);
  wheels.push(t); if (front) fronts.push(piv);
}
function desiDriver(g, x, y, z) {
  const drv = new T.Group();
  box(drv, 0.42, 0.45, 0.26, M(pick(SHIRTS)), 0, 0, 0, false); box(drv, 0.22, 0.24, 0.22, M(pick([0xc08559, 0xe2ae8b, 0x8a5a3c, 0xf1c9a5])), 0, 0.36, 0, false);
  drv.position.set(x, y, z); drv.visible = false; g.add(drv); return drv;
}
function makeDesi(kind, color) {
  const k = KINDS[kind], g = new T.Group(), paint = M(color, { metalness: 0.35, roughness: 0.45 });
  const wheels = [], fronts = [], L = k.L, W = k.W;
  const black = M(0x15171a, { roughness: 0.7 }), chrome = M(0xd0d4d8, { metalness: 0.9, roughness: 0.2 });
  const yellow = M(0xf1c40f, { roughness: 0.5 }), wood = M(0x8d5a2b, { roughness: 0.9 }), cream = M(0xf3ead2, { roughness: 0.6 });
  const head = (x, y, z) => box(g, 0.26, 0.2, 0.08, headMat, x, y, z, false), tail = (x, y, z) => box(g, 0.3, 0.14, 0.06, tailMat, x, y, z, false);
  let drv;
  if (kind === 'auto') {
    box(g, W * 0.92, 0.55, L * 0.62, paint, 0, 0.62, -0.25);                 // passenger tub (body = children[0])
    box(g, 0.95, 0.75, 0.8, paint, 0, 0.78, L / 2 - 0.55);                     // driver nose
    box(g, W, 0.08, L * 0.82, yellow, 0, 1.92, -0.1);                          // canopy roof
    box(g, W * 0.98, 1.0, 0.06, yellow, 0, 1.4, -L / 2 + 0.12);                // back panel
    box(g, 0.9, 0.6, 0.04, glassMat, 0, 1.45, L / 2 - 0.42, false);            // windscreen
    for (const sx of [-1, 1]) for (const sz of [L / 2 - 0.42, -L / 2 + 0.14]) box(g, 0.06, 1.1, 0.06, black, sx * (W / 2 - 0.05), 1.38, sz, false);
    box(g, W * 0.85, 0.16, 0.6, black, 0, 1.0, -0.75);                         // back seat
    box(g, 0.5, 0.06, 0.06, chrome, 0, 1.25, L / 2 - 0.3, false);              // handlebar
    for (const sx of [-1, 1]) box(g, 0.05, 0.08, L * 0.6, M(0x111111), sx * (W * 0.46 + 0.01), 0.85, -0.25, false);
    head(0, 0.95, L / 2 - 0.14); for (const sx of [-1, 1]) tail(sx * 0.5, 0.7, -L / 2 + 0.05);
    desiWheel(g, 0, 0.3, L / 2 - 0.45, 0.3, 0.18, true, wheels, fronts);
    for (const sx of [-1, 1]) desiWheel(g, sx * 0.62, 0.3, -0.85, 0.3, 0.18, false, wheels, fronts);
    drv = desiDriver(g, 0, 1.15, L / 2 - 0.95);
  } else if (kind === 'tractor') {
    box(g, 0.95, 0.85, 1.9, paint, 0, 1.05, 0.65);                             // engine hood
    box(g, 0.9, 0.7, 0.08, M(0x2b2b2b), 0, 1.0, 1.62, false);                   // grille
    box(g, 1.2, 0.25, 1.4, M(0x333333), 0, 0.75, -0.5);                         // chassis
    box(g, 0.55, 0.12, 0.5, black, 0, 1.45, -0.9);                              // seat
    box(g, 0.55, 0.5, 0.08, black, 0, 1.72, -1.14);                             // seat back
    for (const sx of [-1, 1]) box(g, 0.5, 0.08, 1.4, paint, sx * 0.85, 1.62, -0.9); // rear fenders
    { const p = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 1.2, 8), black); p.position.set(0.32, 1.9, 1.25); g.add(p); }
    box(g, 0.08, 0.6, 0.08, chrome, 0, 1.6, -0.25, false); box(g, 0.45, 0.04, 0.04, chrome, 0, 1.92, -0.28, false); // steering column
    for (const sx of [-1, 1]) head(sx * 0.3, 1.3, 1.67);
    for (const sx of [-1, 1]) desiWheel(g, sx * 0.62, 0.42, 1.2, 0.42, 0.24, true, wheels, fronts);
    for (const sx of [-1, 1]) desiWheel(g, sx * 0.85, 0.75, -0.9, 0.75, 0.42, false, wheels, fronts);
    drv = desiDriver(g, 0, 1.75, -0.85);
  } else if (kind === 'truck') {
    const art = [0xe74c3c, 0x27ae60, 0xf1c40f, 0x2980b9, 0xe67e22, 0x8e44ad];
    box(g, W, 2.3, 2.0, paint, 0, 1.75, L / 2 - 1.05);                          // cab
    box(g, W * 0.9, 0.9, 0.05, glassMat, 0, 2.2, L / 2 - 0.04, false);            // windscreen
    for (const sx of [-1, 1]) box(g, 0.05, 0.7, 0.9, glassMat, sx * (W / 2 + 0.01), 2.2, L / 2 - 0.8, false);
    box(g, W * 1.02, 0.6, 0.5, M(art[0]), 0, 3.2, L / 2 - 0.3);                   // painted crown above the cab
    for (let i = 0; i < 6; i++) box(g, W * 0.15, 0.5, 0.06, M(art[(i + 1) % 6]), -W / 2 + W * (i + 0.5) / 6, 3.2, L / 2 - 0.04, false);
    box(g, W, 0.35, L - 2.2, M(0x2a2a2a), 0, 0.75, -1.1);                         // chassis
    box(g, W, 1.9, L - 2.3, wood, 0, 1.9, -1.15);                                 // cargo body
    for (let i = 0; i < 4; i++) for (const sx of [-1, 1]) box(g, 0.04, 0.18, L - 2.35, M(art[i]), sx * (W / 2 + 0.01), 1.3 + i * 0.32, -1.15, false);
    box(g, W * 0.9, 1.4, 0.04, M(art[3]), 0, 1.9, -L / 2 + 0.01, false);           // painted back door
    box(g, W * 1.02, 0.25, 0.3, chrome, 0, 0.72, L / 2 + 0.02);                   // bumper
    for (const sx of [-1, 1]) { head(sx * (W / 2 - 0.3), 1.0, L / 2 + 0.05); tail(sx * (W / 2 - 0.3), 1.0, -L / 2 - 0.03); }
    for (const sx of [-1, 1]) { desiWheel(g, sx * (W / 2 - 0.3), 0.52, L / 2 - 1.3, 0.52, 0.34, true, wheels, fronts); desiWheel(g, sx * (W / 2 - 0.3), 0.52, -1.6, 0.52, 0.4, false, wheels, fronts); desiWheel(g, sx * (W / 2 - 0.3), 0.52, -2.9, 0.52, 0.4, false, wheels, fronts); }
    drv = desiDriver(g, 0.55, 1.8, L / 2 - 1.0);
  } else if (kind === 'bus') {
    box(g, W, 2.6, L, paint, 0, 1.85, 0);                                          // body
    box(g, W * 1.005, 0.25, L * 1.0, cream, 0, 2.4, 0, false);                      // stripe
    for (const sx of [-1, 1]) for (let i = 0; i < 7; i++) box(g, 0.04, 0.8, 1.05, glassMat, sx * (W / 2 + 0.01), 2.55, -L / 2 + 1.4 + i * 1.25, false);
    box(g, W * 0.92, 1.2, 0.05, glassMat, 0, 2.5, L / 2 + 0.01, false);              // windscreen
    box(g, W * 0.9, 0.35, 0.05, M(0x111111), 0, 3.0, L / 2 + 0.02, false);            // destination board
    box(g, W * 0.94, 0.1, L * 0.7, M(0x333333), 0, 3.2, -0.5);                       // roof rack
    box(g, 0.04, 1.8, 0.95, M(0x222222), W / 2 + 0.01, 1.4, L / 2 - 1.6, false);       // door
    box(g, W * 1.02, 0.3, 0.25, chrome, 0, 0.62, L / 2 + 0.05);
    for (const sx of [-1, 1]) { head(sx * (W / 2 - 0.35), 0.95, L / 2 + 0.03); tail(sx * (W / 2 - 0.3), 1.0, -L / 2 - 0.03); }
    for (const sx of [-1, 1]) { desiWheel(g, sx * (W / 2 - 0.3), 0.55, L / 2 - 1.9, 0.55, 0.36, true, wheels, fronts); desiWheel(g, sx * (W / 2 - 0.3), 0.55, -L / 2 + 2.2, 0.55, 0.4, false, wheels, fronts); }
    drv = desiDriver(g, 0.6, 1.7, L / 2 - 1.0);
  } else { // jeep
    box(g, W, 0.7, L * 0.95, paint, 0, 0.85, 0);                                   // body tub
    box(g, W * 0.98, 0.18, 1.3, paint, 0, 1.25, L / 2 - 0.75);                     // hood
    box(g, W * 0.9, 0.55, 0.05, glassMat, 0, 1.6, L / 2 - 1.45, false);             // windscreen
    box(g, W * 0.92, 0.06, 0.06, black, 0, 1.88, L / 2 - 1.45, false);
    for (const sx of [-1, 1]) { box(g, 0.07, 0.9, 0.07, black, sx * (W / 2 - 0.1), 1.65, -0.6, false); }
    box(g, W - 0.1, 0.07, 0.07, black, 0, 2.1, -0.6, false);                        // roll bar
    for (const sx of [-1, 1]) box(g, 0.5, 0.15, 0.55, black, sx * 0.45, 1.25, -0.2);   // seats
    box(g, W * 0.9, 0.35, 0.12, black, 0, 0.75, L / 2 + 0.05);                       // bull bar
    { const sp = new T.Mesh(WHEEL_GEO, tireMat); sp.scale.set(0.9, 1.15, 1.15); sp.rotation.y = Math.PI / 2; sp.position.set(0, 1.2, -L / 2 - 0.2); g.add(sp); }
    for (const sx of [-1, 1]) box(g, 0.35, 0.12, 0.85, black, sx * (W / 2 + 0.02), 0.95, L / 2 - 0.85);  // fender flares
    for (const sx of [-1, 1]) { head(sx * (W / 2 - 0.35), 1.1, L / 2 + 0.01); tail(sx * (W / 2 - 0.25), 0.95, -L / 2 - 0.01); }
    for (const sz of [1, -1]) for (const sx of [-1, 1]) desiWheel(g, sx * (W / 2 - 0.15), 0.45, sz * (L / 2 - 0.8), 0.45, 0.34, sz > 0, wheels, fronts);
    drv = desiDriver(g, 0.42, 1.55, -0.1);
  }
  g.traverse((m) => { if (m.isMesh) m.receiveShadow = false; });
  return { group: g, wheels, fronts, driverMesh: drv, paint };
}
function makeDesiBike(color) {
  const c = makeBike(color); const g = c.group;
  // commuter style: chrome rear carrier, crash guard and a long flat seat
  const chrome = M(0xd0d4d8, { metalness: 0.9, roughness: 0.2 });
  box(g, 0.34, 0.05, 0.45, chrome, 0, 1.06, -0.85, false);
  box(g, 0.62, 0.06, 0.06, chrome, 0, 0.55, 0.35, false);
  box(g, 0.32, 0.1, 0.95, M(0x2b1a10), 0, 1.02, -0.4, false);
  return c;
}

/* ================= game modes (free roam / police chase / checkpoint rush) ================= */
let gameMode = null; // { type, t, ... }
const MODES = [
  { id: 'free', name: 'FREE ROAM', desc: 'Explore the city, missions, shops — no timer.' },
  { id: 'taxijob', name: 'TAXI DRIVER JOB', desc: 'Pick up passengers and drive them across town. Faster rides = bigger fares and tips.' },
  { id: 'delivery', name: 'DELIVERY JOB', desc: 'Deliver 6 parcels on a bike against the clock. $1,000 bonus for all six.' },
  { id: 'track', name: 'GRAND PRIX (RACEWAY)', desc: '3 laps on the DSAT Raceway vs 3 AI drivers. 1st $10,000 · 2nd $5,000 · 3rd $2,000.' },
  { id: 'chase', name: 'POLICE CHASE', desc: 'Survive 2 minutes with 3+ wanted stars. Reward $5,000.' },
  { id: 'rush', name: 'CHECKPOINT RUSH', desc: 'Drive through 8 checkpoints before time runs out. Reward $4,000.' },
  { id: 'bike', name: 'BIKE STUNT RUN', desc: 'Get a bike and hit 6 checkpoints fast. Reward $3,000.' },
];
function renderModes() {
  const el = $('modeList'); el.innerHTML = '';
  for (const m of MODES) {
    const row = document.createElement('button'); row.type = 'button'; row.className = 'mode-row' + ((gameMode ? gameMode.type : 'free') === m.id ? ' on' : '');
    const b = document.createElement('b'); b.textContent = m.name; const s = document.createElement('span'); s.textContent = m.desc; row.append(b, s);
    row.addEventListener('click', () => { closeModes(); startMode(m.id); }); el.append(row);
  }
}
let modeOpen = false;
function openModes() { modeOpen = true; for (const k in keys) keys[k] = false; $('modePanel').hidden = false; renderModes(); if (document.pointerLockElement) document.exitPointerLock(); }
function closeModes() { modeOpen = false; $('modePanel').hidden = true; last = performance.now(); uiClosed(); }
$('modeClose').addEventListener('click', closeModes);
$('modeBtnPause').addEventListener('click', () => { setPaused(false); openModes(); });
function modeCheckpoints(n, from) {
  const pts = []; let i = nearLine(from.x), j = nearLine(from.z);
  for (let k = 0; k < n; k++) {
    let ni, nj, tries = 0;
    do { if (Math.random() < 0.5) { ni = clamp(i + pick([-2, -1, 1, 2]), 0, N); nj = j; } else { ni = i; nj = clamp(j + pick([-2, -1, 1, 2]), 0, N); } tries++; } while (ni === i && nj === j && tries < 10);
    i = ni; j = nj; pts.push([node(i), node(j)]);
  }
  return pts;
}
function startMode(id) {
  endMode(true);
  if (id === 'free') { toast('Free roam'); return; }
  if (mission) { toast('Finish or fail the current mission first'); return; }
  if (id === 'track') { if (curHouse) exitHouse(); startRace(); return; }
  if (id === 'taxijob' || id === 'delivery') { startJob(id); return; }
  if (curHouse) exitHouse();
  if (id === 'chase') { gameMode = { type: 'chase', t: 120 }; addHeat(12); banner('POLICE CHASE', 'Survive for 2:00', '#4fb3ff', 2.5); }
  else if (id === 'rush' || id === 'bike') {
    if (id === 'bike' && !(P.car && P.car.cfg.two)) { if (P.car) exitVehicle(true); spawnCheatCar('bike', 0xe63232); const v = vehicles[vehicles.length - 1]; enterVehicle(v); }
    else if (id === 'rush' && !P.car) { spawnCheatCar('sport', 0xf1c40f); enterVehicle(vehicles[vehicles.length - 1]); }
    const ref = P.car ? P.car.pos : P.pos; const n = id === 'bike' ? 6 : 8;
    gameMode = { type: id, pts: modeCheckpoints(n, ref), idx: 0, t: id === 'bike' ? 70 : 95, reward: id === 'bike' ? 3000 : 4000 };
    banner(id === 'bike' ? 'BIKE STUNT RUN' : 'CHECKPOINT RUSH', 'Follow the purple GPS line', '#b44cff', 2.5);
    setMarker(objMarker, gameMode.pts[0][0], gameMode.pts[0][1], 0.4); objMarker.visible = true; gpsCache = null;
  }
  $('modeCard').hidden = false;
}
function endMode(silent, win) {
  if (!gameMode) return;
  if (gameMode.type === 'track') { endRace(false, 'Race cancelled'); return; }
  if (gameMode.type === 'taxijob' || gameMode.type === 'delivery') { endJob('Job cancelled', false); return; }
  const m = gameMode; gameMode = null; $('modeCard').hidden = true;
  if (m.type !== 'chase' && !mission) objMarker.visible = false;
  gpsCache = null;
  if (silent) return;
  if (win) { addMoney(m.reward || 5000); banner('MODE COMPLETE', '+' + fmtMoney(m.reward || 5000), '#5fdc7a', 3); sfx.pickup(); }
  else { banner('MODE FAILED', m.type === 'chase' ? 'The cops got you' : 'Out of time', '#ff4d4d', 3); }
}
function updateMode(dt) {
  const m = gameMode; if (!m) return;
  if (playerDownT > 0) { endMode(false, false); return; }
  if (m.type === 'track') { updateRace(dt); return; }
  if (m.type === 'taxijob' || m.type === 'delivery') { updateJob(m, dt); return; }
  m.t -= dt;
  const mm = Math.max(0, m.t); $('modeTimer').textContent = Math.floor(mm / 60) + ':' + String(Math.floor(mm % 60)).padStart(2, '0');
  if (m.type === 'chase') {
    $('modeTitle').textContent = 'POLICE CHASE'; $('modeText').textContent = 'Stay alive and free. Wanted: ' + wanted + '★';
    if (wanted < 3) addHeat(3);
    if (m.t <= 0) { clearWanted(); endMode(false, true); }
  } else {
    $('modeTitle').textContent = m.type === 'bike' ? 'BIKE STUNT RUN' : 'CHECKPOINT RUSH'; $('modeText').textContent = 'Checkpoint ' + (m.idx + 1) + ' / ' + m.pts.length;
    const [x, z] = m.pts[m.idx]; const ref = P.car ? P.car.pos : P.pos;
    if (dist2(ref.x, ref.z, x, z) < 36) {
      m.idx++; m.t += 4; tone(880, 0.1, 0.25); tone(1320, 0.12, 0.2);
      if (m.idx >= m.pts.length) { endMode(false, true); return; }
      setMarker(objMarker, m.pts[m.idx][0], m.pts[m.idx][1], 0.4); objMarker.visible = true; gpsCache = null;
    }
    if (m.t <= 0) endMode(false, false);
  }
}

/* ================= Grand Prix race on the DSAT RACEWAY ================= */
const RACE_LAPS = 3, RACE_PRIZE = [10000, 5000, 2000, 0];
const RACE_START = { x: 0, z: node(0) - ROAD / 2 - 30 };
SHOPS.push((() => { const m = makeMarker(0xff3b3b); m.position.set(RACE_START.x, 0, RACE_START.z); m.visible = true; return { id: 'track', name: 'DSAT RACEWAY GRAND PRIX', x: RACE_START.x, z: RACE_START.z, m, color: '#ff3b3b' }; })());
function trackIdx(c, guess) {
  const NP = TRACK.NP; let best = guess, bd = Infinity;
  for (let o = -8; o <= 40; o++) { const i = (guess + o + NP) % NP, p = TRACK.pts[i]; const d = (p.x - c.pos.x) ** 2 + (p.z - c.pos.z) ** 2; if (d < bd) { bd = d; best = i; } }
  if (bd > 900) { for (let i = 0; i < NP; i++) { const p = TRACK.pts[i]; const d = (p.x - c.pos.x) ** 2 + (p.z - c.pos.z) ** 2; if (d < bd) { bd = d; best = i; } } }
  return best;
}
function gridPlace(v, slot) {
  const NP = TRACK.NP, i = (NP - 6 - Math.floor(slot / 2) * 5) % NP, p = TRACK.pts[i], [tx, tz] = TRACK.tan[i], s = slot % 2 ? -1 : 1;
  v.pos.set(p.x - tz * s * 3.2, 0, p.z + tx * s * 3.2); v.heading = Math.atan2(tx, tz); v.vel.set(0, 0, 0); v.speed = 0; v.steer = 0; syncVehicle(v, 0);
  return i;
}
function racerTrack(o, i) { o.idx = i; o.lap = 0; o.done = false; return o; }
function startRace() {
  if (P.car && P.car.kind === 'bike') { /* bikes are allowed too */ }
  if (!P.car || !P.car.alive) { spawnCheatCar('sport', 0xf1c40f); enterVehicle(vehicles[vehicles.length - 1]); }
  const me = P.car; const rs = { type: 'track', count: 3.9, t: 0, ais: [], me: null, place: 0, finished: [] };
  rs.me = racerTrack({ v: me, name: 'YOU' }, gridPlace(me, 0));
  const AI = [['sport', 0xe63232, 'RED VIPER', 0.9], ['muscle', 0x1d4e89, 'BLUE THUNDER', 0.86], ['sport', 0x2f7d32, 'GREEN GHOST', 0.83]];
  AI.forEach(([kind, col, name, skill], k) => {
    const v = createVehicle(kind, col, 0, 0, 0, 'racer'); v.driverMesh.visible = true;
    v.cfg = Object.assign({}, KINDS[kind], { max: KINDS.sport.max * skill, acc: KINDS.sport.acc * (0.85 + skill * 0.2) });
    rs.ais.push(racerTrack({ v, name, skill }, gridPlace(v, k + 1)));
  });
  gameMode = rs; camYaw = me.heading; objMarker.visible = false; gpsCache = null;
  $('modeCard').hidden = false; banner('GRAND PRIX', RACE_LAPS + ' laps · get ready', '#ff3b3b', 1.6);
}
function raceProgress(o) { return o.lap * TRACK.NP + o.idx; }
function raceStep(o) {
  const NP = TRACK.NP, ni = trackIdx(o.v, o.idx);
  if (ni < o.idx - NP / 2) o.lap++; else if (ni > o.idx + NP / 2) o.lap--;
  o.idx = ni;
}
function driveAI(o, dt, go) {
  const v = o.v; if (!v.alive) return;
  const sp = Math.abs(fwdSpeed(v)); const look = 6 + Math.round(sp * 0.35);
  const tp = TRACK.pts[(o.idx + look) % TRACK.NP]; const want = Math.atan2(tp.x - v.pos.x, tp.z - v.pos.z);
  const err = angDiff(v.heading, want);
  const ahead = TRACK.tan[(o.idx + look * 2) % TRACK.NP], now = TRACK.tan[o.idx];
  const bend = Math.abs(Math.atan2(now[0] * ahead[1] - now[1] * ahead[0], now[0] * ahead[0] + now[1] * ahead[1]));
  const target = v.cfg.max * (bend > 0.6 ? 0.55 : bend > 0.3 ? 0.75 : 1);
  const throttle = !go ? 0 : o.done ? 0.25 : sp > target ? -0.4 : 1;
  driveVehicle(v, { throttle, steer: clamp(err * 2.4, -1, 1), handbrake: !go }, dt);
}
function updateRace(dt) {
  const r = gameMode;
  if (r.count > 0) {
    const before = Math.ceil(r.count); r.count -= dt; const after = Math.ceil(r.count);
    if (after !== before && after > 0 && after <= 3) { banner(String(after), '', '#ffb547', 0.8); tone(520, 0.18, 0.3); }
    if (r.count <= 0) { banner('GO!', '', '#5fdc7a', 1); tone(1040, 0.35, 0.35); }
  }
  const go = r.count <= 0; if (go) r.t += dt;
  for (const o of r.ais) { driveAI(o, dt, go); raceStep(o); if (!o.done && o.lap > RACE_LAPS) { o.done = true; r.finished.push(o.name); } }
  if (!r.me.v.alive || P.car !== r.me.v) { endRace(false, P.car ? 'Your car was wrecked' : 'You left your car'); return; }
  raceStep(r.me);
  const all = [r.me, ...r.ais.filter((o) => !o.done)].sort((a, b) => raceProgress(b) - raceProgress(a));
  const pos = r.finished.length + all.indexOf(r.me) + 1;
  const lap = clamp(r.me.lap, 1, RACE_LAPS);
  const tt = r.t; const fmt = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0') + '.' + String(Math.floor((t % 1) * 10));
  $('modeTitle').textContent = 'GRAND PRIX · P' + pos + ' / 4'; $('modeText').textContent = 'Lap ' + lap + ' / ' + RACE_LAPS + (r.count > 0 ? ' · starting…' : ''); $('modeTimer').textContent = fmt(tt);
  if (r.me.lap > RACE_LAPS) {
    const place = r.finished.length + 1; const prize = RACE_PRIZE[place - 1] || 0;
    endRace(true, 'Finished P' + place + ' in ' + fmt(tt), prize);
  } else if (r.t > 300) endRace(false, 'Too slow');
}
function endRace(ok, msg, prize) {
  const r = gameMode; if (!r || r.type !== 'track') return;
  gameMode = null; $('modeCard').hidden = true;
  for (const o of r.ais) { const v = o.v; setTimeout(() => { if (vehicles.includes(v) && v !== P.car) removeVehicle(v); }, 4000); }
  if (ok) { if (prize) addMoney(prize); banner(prize ? 'RACE WON' : 'RACE OVER', msg + (prize ? ' · +' + fmtMoney(prize) : ''), prize ? '#5fdc7a' : '#ffb547', 3.5); if (prize) sfx.pickup(); }
  else banner('RACE FAILED', msg, '#ff4d4d', 3);
}

/* ================= traffic police on the streets + officers in the station ================= */
const COP_LOOK = { tint: 0.7, visor: 0x1f3a6e, skin: 0xc08559, shirt: 0x1f3a6e, pants: 0x14161a, hair: 0x111111, shoes: 0x0e0e0e, cop: true, beard: false };
const WARDEN_POSTS = [];
for (const [i, j] of [[2, 2], [4, 2], [6, 4], [3, 4], [5, 6], [2, 6], [4, 5], [6, 1], [1, 2], [3, 1], [5, 2], [1, 4], [5, 4], [7, 3], [3, 6], [7, 6]]) {
  // stand on the corner kerb of the crossing, facing the junction
  WARDEN_POSTS.push({ x: node(i) + ROAD / 2 + 1.3, z: node(j) + ROAD / 2 + 1.3, face: Math.atan2(-1, -1), inside: null, p: null, t: 0, podium: true });
}
// two guards at the police station door
for (const dx of [-3.5, 3.5]) WARDEN_POSTS.push({ x: blockMin(6) + 30 + dx, z: blockMin(2) + 19.6, face: Math.PI, guard: true, p: null, t: 0 });
const STATION_OFFICERS = [[-6, -0.6, Math.PI], [-1, -0.6, Math.PI], [6, -5, 0.5], [8, 3, -1.6]];
// podium + striped umbrella for each traffic officer
{
  const podG = new T.CylinderGeometry(0.62, 0.7, 0.4, 16), podM = M(0xf2f2f2), stripeM = M(0xd62828), umbG = new T.ConeGeometry(1.5, 0.55, 12), poleG = new T.CylinderGeometry(0.04, 0.04, 2.6, 6);
  for (const post of WARDEN_POSTS) {
    if (!post.podium) continue; const y = groundY(post.x, post.z);
    const pd = new T.Mesh(podG, podM); pd.position.set(post.x, y + 0.2, post.z); pd.castShadow = true; scene.add(pd);
    const st = new T.Mesh(new T.CylinderGeometry(0.705, 0.705, 0.1, 16), stripeM); st.position.set(post.x, y + 0.22, post.z); scene.add(st);
    const pole = new T.Mesh(poleG, M(0x777777)); pole.position.set(post.x + 0.5, y + 1.7, post.z + 0.5); scene.add(pole);
    const u = new T.Mesh(umbG, new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 })); u.position.set(post.x + 0.5, y + 3.1, post.z + 0.5); scene.add(u);
    const u2 = new T.Mesh(new T.ConeGeometry(1.52, 0.56, 12, 1, true, 0, Math.PI / 2), stripeM); u2.position.copy(u.position); scene.add(u2);
    const u3 = u2.clone(); u3.rotation.y = Math.PI; scene.add(u3);
    addCollider(post.x, post.z, 1.2, 1.2, 0.4); post.y = y + 0.4;
  }
}
function wardenPose(post) {
  // right arm controls the road along z, left arm the road along x (the officer faces the middle of the crossing)
  let bones = null; const fwd = new T.Vector3(Math.sin(post.face), 0, Math.cos(post.face));
  return (model) => {
    const p = post.p; if (!p || p.state !== 'post') return;
    if (!bones) { bones = {}; model.traverse((b) => { if (b.isBone) for (const n of ['LeftArm', 'LeftForeArm', 'RightArm', 'RightForeArm']) if (b.name.endsWith(n) && !(n === 'LeftArm' && b.name.endsWith('ForeArm')) && !(n === 'RightArm' && b.name.endsWith('ForeArm'))) bones[n] = b; }); }
    const t = performance.now() / 1000, ew = axisGreen(true), ns = axisGreen(false);
    const roadX = new T.Vector3(-1, 0, 0), roadZ = new T.Vector3(0, 0, -1), up = new T.Vector3(0, 1, 0);
    const wave = (arm, fore, road) => { const k = 0.5 + 0.5 * Math.sin(t * 5); const d = road.clone().multiplyScalar(1 - k).add(fwd.clone().multiplyScalar(k)).normalize(); d.y = -0.1; d.normalize(); aimBone(arm, d); aimBone(fore, d); };
    const stop = (arm, fore, road) => { aimBone(arm, road.clone().setY(0.05).normalize()); aimBone(fore, up); };
    if (bones.LeftArm) { if (ew) wave(bones.LeftArm, bones.LeftForeArm, roadX); else stop(bones.LeftArm, bones.LeftForeArm, roadX); }
    if (bones.RightArm) { if (ns) wave(bones.RightArm, bones.RightForeArm, roadZ); else stop(bones.RightArm, bones.RightForeArm, roadZ); }
  };
}
let whistleAxis = null;
function spawnWarden(post) {
  const h = makeHuman(Object.assign({}, COP_LOOK, { skin: pick(SKINS) }));
  const p = { isPed: true, warden: true, h, bx: 0, bz: 0, t: 0, dir: 1, speed: 0, state: 'post', timer: 0, pos: new T.Vector3(post.x, groundY(post.x, post.z), post.z), vel: new T.Vector3(), phase: 0, female: false, name: 'Officer ' + pick(['Asad', 'Kamal', 'Rehan', 'Tariq', 'Nadia', 'Saima']) };
  if (post.y != null) p.pos.y = post.y;
  h.position.copy(p.pos); h.rotation.y = post.face; scene.add(h); h.traverse((o) => (o.userData.entity = p));
  if (post.guard) wantWork(p, 'guard');
  if (post.podium) { h.userData.pose = wardenPose(post); p.name = 'Traffic Officer ' + p.name.replace('Officer ', ''); }
  peds.push(p); shootDirty = true; post.p = p; return p;
}
function updateWardens(dt) {
  const insideStation = curHouse && curHouse.id === 'police';
  { // whistle when the officers switch the traffic
    const ax = axisGreen(true) ? 'ew' : axisGreen(false) ? 'ns' : 'none';
    if (whistleAxis !== null && ax !== whistleAxis && ax !== 'none' && !curHouse && WARDEN_POSTS.some((q) => q.podium && q.p && dist2(q.x, q.z, P.pos.x, P.pos.z) < 45 * 45)) { tone(2900, 0.16, 0.07, 'square'); setTimeout(() => tone(2900, 0.32, 0.07, 'square', 2700), 200); }
    whistleAxis = ax;
  }
  for (const post of WARDEN_POSTS) {
    const p = post.p;
    if (!p || !peds.includes(p)) { post.p = null; post.t += dt; if (post.t > 45 && !curHouse && dist2(post.x, post.z, P.pos.x, P.pos.z) > 80 * 80) { post.t = 0; spawnWarden(post); } continue; }
    if (p.state === 'post' && !post.guard) {
      // wave traffic through: turn toward the axis that has a green light
      p.h.rotation.y = post.face; p.h.position.set(p.pos.x, p.pos.y, p.pos.z);
      p.h.visible = dist2(p.pos.x, p.pos.z, P.pos.x, P.pos.z) < 200 * 200;
    }
  }
  // officers inside the station (only exist while you are inside)
  if (insideStation && !stationCops.length) {
    for (const [x, z, f] of STATION_OFFICERS) { const p = spawnWarden({ x: curHouse.ox + x, z: curHouse.oz + z, face: f }); p.indoor = true; stationCops.push(p); }
  } else if (!insideStation && stationCops.length) { for (const p of stationCops) if (peds.includes(p)) removePed(p); stationCops.length = 0; }
}
const stationCops = [];
function onWardenHit(p, byPlayer) { if (byPlayer && p.warden) { addHeat(3); toast('You attacked a police officer!', 2.5); } }

/* ================= weapon shop ================= */
const GUNSHOP = makeShop('guns', 'DSAT ARMS', 6, 5, '#ff4d4d', 0xff4d4d);
GUNSHOP.name = 'DSAT ARMS (WEAPON SHOP)';
SHOPS.push(GUNSHOP);
const GUN_PRICES = { pistol: [500, 100, 60], smg: [1500, 300, 150], shotgun: [2000, 250, 40], rifle: [3500, 400, 180], mg: [6000, 600, 250], sniper: [5000, 400, 30], elec: [7000, 500, 40], minigun: [15000, 1500, 500], rpg: [12000, 1500, 6], grenade: [3000, 800, 10] };
function renderGunShop() {
  for (const id of Object.keys(GUN_PRICES)) {
    const [buy, ammoCost, ammoN] = GUN_PRICES[id], w = WEAPONS[id]; if (!w) continue;
    const owned = ownsWeapon(id);
    if (!owned) shopRow(w.icon + ' ' + w.name, 'Buy the weapon with ' + ammoN + ' rounds', buy, () => { P.ammo[id] = ammoN; P.weapon = id; toast(w.name + ' bought — it is in your hands'); });
    else shopRow(w.icon + ' ' + w.name + ' AMMO', 'You have ' + (P.ammo[id] === Infinity ? '∞' : P.ammo[id]) + ' · +' + ammoN + ' rounds', ammoCost, () => { P.ammo[id] = (P.ammo[id] || 0) + ammoN; });
  }
  shopRow('❤ FIRST AID KIT', 'Restore full health', 250, () => { P.health = 100; });
}

/* ================= ride as a passenger (G) + take another character's car ================= */
function charOfCar(v) { for (const k in players) { const o = players[k]; if (o !== P && o.car === v) return o; } return null; }
function nearestRideable(r) {
  let best = null, bd = r * r;
  for (const v of vehicles) {
    if (!v.alive || v === P.car) continue;
    const ok = v.role === 'traffic' || v.role === 'chauffeur' || !!charOfCar(v) || (v.role === 'racer' && v.driverMesh.visible);
    if (!ok) continue; const d = dist2(v.pos.x, v.pos.z, P.pos.x, P.pos.z); if (d < bd) { bd = d; best = v; }
  }
  return best;
}
function startRide(v) {
  const h = P.human; scene.remove(h); v.group.add(h); h.position.set(-0.42, v.cfg.H + 0.33 - 1.47, v.cfg.cab[3] + 0.1); h.rotation.set(0, 0, 0); seatHuman(h);
  const pm = new T.Group(); box(pm, 0.42, 0.45, 0.26, M(P.def.look.shirt), 0, 0, 0, false); box(pm, 0.22, 0.24, 0.22, M(P.def.look.skin || 0xc08559), 0, 0.36, 0, false);
  pm.position.copy(v.driverMesh.position); pm.position.x = v.cfg.two ? 0 : -Math.abs(v.driverMesh.position.x || 0.42); if (v.cfg.two) { pm.position.z -= 0.55; pm.position.y += 0.05; } v.group.add(pm); v.passMesh = pm;
  P.ride = v; v.passenger = P; v.coming = false; v.arrived = false;
  const o = charOfCar(v);
  if (v.taxi && taxi) taxi.start(v);
  else if (v.taxi) { addMoney(-50); toast(gpsWaypoint ? '🚕 Taking you to your GPS point · E to get out' : '🚕 Open the map (M) and click where you want to go', 4); }
  else if (o) { v.role = 'chauffeur'; v.ai = null; toast(cap(o.def.name) + ' is driving · set a GPS point on the map (M) to choose where · E to get out', 4.5); }
  else toast('You are riding as a passenger · E to get out · you can still shoot', 3.5);
}
function endRide(who = P) {
  const v = who.ride; if (!v) return; if (taxi && v.taxi) taxi.ended(v);
  if (v.passMesh) { v.group.remove(v.passMesh); v.passMesh = null; }
  const h = who.human; v.group.remove(h); scene.add(h); if (h.userData.model) h.userData.model.visible = true;
  const lx = Math.cos(v.heading), lz = -Math.sin(v.heading);
  who.pos.set(v.pos.x - lx * 2.2, 0, v.pos.z - lz * 2.2);
  if (!walkable(who.pos.x, who.pos.z) || pointBlocked(who.pos.x, 1, who.pos.z)) who.pos.set(v.pos.x + lx * 2.2, 0, v.pos.z + lz * 2.2);
  who.y = groundY(who.pos.x, who.pos.z); who.face = v.heading; h.rotation.set(0, v.heading, 0); h.position.set(who.pos.x, who.y, who.pos.z);
  if (who === P && Math.abs(fwdSpeed(v)) > 12) hurtPlayer(10);
  if (v.role === 'chauffeur') { v.role = v.taxi ? 'parked' : 'player'; v.vel.multiplyScalar(0.3); if (v.taxi) setTimeout(() => { if (vehicles.includes(v) && v !== P.car) removeVehicle(v); }, 20000); }
  v.passenger = null; who.ride = null;
}
function updatePassenger(dt) {
  const v = P.ride;
  if (!v.alive || !vehicles.includes(v)) { endRide(); return; }
  P.pos.set(v.pos.x, 0, v.pos.z); P.y = v.pos.y + 0.4; P.face = v.heading;
}
function updateChauffeur(v, dt) {
  if (v.taxi && taxi) { taxi.drive(v, dt); return; }
  if (!v.ai) v.ai = { i: clamp(Math.round((v.pos.x + HALF) / CELL), 0, N), j: clamp(Math.round((v.pos.z + HALF) / CELL), 0, N), dx: 0, dz: 0 };
  if ((v.taxi || v.coming) && !v.passenger) {
    const d = Math.hypot(P.pos.x - v.pos.x, P.pos.z - v.pos.z); const who = charOfCar(v);
    if (d < 9) { driveVehicle(v, { throttle: 0, steer: 0, handbrake: true }, dt); if (v.coming && !v.arrived) { v.arrived = true; banner(who ? cap(who.def.name).toUpperCase() + ' IS HERE' : 'ARRIVED', 'G = ride along · E = take the car', who ? who.def.color : '#f5c518', 2.5); } if (!P.car && !P.ride && !promptText) showPrompt(v.taxi ? '🚕 Your taxi is here · press G to get in' : 'G: ride with ' + (who ? cap(who.def.name) : 'them') + ' · E: take the car'); }
    else updateRoadChaser(v, dt, P.pos, 18, false);
    vehicleWorldCollide(v, dt); return;
  }
  let t = gpsTarget();
  if (!t) { if (!v.wander || dist2(v.pos.x, v.pos.z, v.wander.x, v.wander.z) < 400) v.wander = { x: node((Math.random() * (N + 1)) | 0), z: node((Math.random() * (N + 1)) | 0) }; t = v.wander; }
  if (dist2(v.pos.x, v.pos.z, t.x, t.z) < 15 * 15 && t !== v.wander) { driveVehicle(v, { throttle: 0, steer: 0, handbrake: true }, dt); if (Math.abs(fwdSpeed(v)) < 1) showPrompt('Arrived · E to get out'); }
  else updateRoadChaser(v, dt, t, 20, false);
  vehicleWorldCollide(v, dt);
}
// E next to another character's car: pull them out and take the wheel
function tryTakeCharCar() {
  let best = null, bd = 3.8 * 3.8;
  for (const k in players) { const o = players[k]; if (o === P || !o.car || !o.car.alive) continue; const d = dist2(o.car.pos.x, o.car.pos.z, P.pos.x, P.pos.z); if (d < bd) { bd = d; best = o; } }
  if (!best) return false;
  const v = best.car, h = best.human; v.group.remove(h); scene.add(h); if (h.userData.model) h.userData.model.visible = true;
  const lx = Math.cos(v.heading), lz = -Math.sin(v.heading);
  best.pos.set(v.pos.x - lx * 2.4, 0, v.pos.z - lz * 2.4); best.y = groundY(best.pos.x, best.pos.z); h.position.set(best.pos.x, best.y, best.pos.z); h.rotation.set(0, v.heading + Math.PI / 2, 0);
  best.car = null; v.role = 'parked'; v.coming = false; v.arrived = false; v.driverMesh.visible = false;
  toast('You took ' + cap(best.def.name) + "'s car", 2.5);
  enterVehicle(v); return true;
}

WARDEN_POSTS.forEach(spawnWarden);

/* ================= weather: clear / cloudy / rain / fog ================= */
const WX = { type: 'clear', cloud: 0.15, rain: 0, fog: 0, tgt: { cloud: 0.15, rain: 0, fog: 0 }, t: 200, flashT: 0 };
const WX_TYPES = { clear: { cloud: 0.12, rain: 0, fog: 0 }, cloudy: { cloud: 0.7, rain: 0, fog: 0.15 }, rain: { cloud: 0.95, rain: 1, fog: 0.35 }, fog: { cloud: 0.5, rain: 0, fog: 1 } };
function setWeather(type, instant) { WX.type = type; WX.tgt = WX_TYPES[type]; WX.t = 180 + Math.random() * 240; if (instant) Object.assign(WX, { cloud: WX.tgt.cloud, rain: WX.tgt.rain, fog: WX.tgt.fog }); }
const rainN = 1800, rainGeo = new T.BufferGeometry(), rainPos = new Float32Array(rainN * 6);
for (let i = 0; i < rainN; i++) { const x = rand(-40, 40), y = rand(0, 30), z = rand(-40, 40); rainPos.set([x, y, z, x + 0.05, y + 0.7, z], i * 6); }
rainGeo.setAttribute('position', new T.BufferAttribute(rainPos, 3));
const rainMat = new T.LineBasicMaterial({ color: 0xaab8c8, transparent: true, opacity: 0, depthWrite: false });
const rainLines = new T.LineSegments(rainGeo, rainMat); rainLines.frustumCulled = false; scene.add(rainLines);
let rainAudio = null;
function updateWeather(dt) {
  WX.t -= dt;
  if (WX.t <= 0) setWeather(pick(['clear', 'clear', 'cloudy', 'cloudy', 'rain', 'fog']));
  const k = Math.min(1, dt * 0.08); for (const key of ['cloud', 'rain', 'fog']) WX[key] += (WX.tgt[key] - WX[key]) * k;
  skyMat.uniforms.cloud.value = WX.cloud; skyMat.uniforms.rain.value = WX.rain; skyMat.uniforms.time.value = elapsed;
  const indoor = !!curHouse;
  // dim the sun under cloud, thicken the fog
  sun.intensity *= 1 - 0.7 * WX.cloud; hemi.intensity *= 1 - 0.25 * WX.cloud;
  scene.fog.near = lerp(140, 25, WX.fog) * (1 - WX.rain * 0.3); scene.fog.far = lerp(720, 190, WX.fog) * (1 - WX.rain * 0.25);
  if (WX.rain > 0.02) scene.fog.color.lerp(_wxGrey.setRGB(0.42, 0.45, 0.5).multiplyScalar(1 - night * 0.8), WX.rain * 0.6);
  // wet, shiny roads
  asphalt.material.roughness = lerp(0.92, 0.32, WX.rain); asphalt.material.color.setScalar(1 - WX.rain * 0.35);
  // rain streaks follow the camera
  const view = indoor && khirki && khirki.active(); rainMat.opacity = indoor && !view ? 0 : WX.rain * 0.55; rainLines.visible = rainMat.opacity > 0.01;
  if (rainLines.visible) {
    rainLines.position.set(camera.position.x, camera.position.y - 12, camera.position.z);
    const fall = dt * 34;
    for (let i = 0; i < rainN; i++) { const o = i * 6; let y = rainPos[o + 1] - fall; if (y < 0) y += 30; rainPos[o + 1] = y; rainPos[o + 4] = y + 0.7; }
    rainGeo.attributes.position.needsUpdate = true; if (view) rainLines.visible = false; // only behind the glass
  }
  // thunder + lightning during heavy rain
  WX.flashT -= dt;
  if (WX.rain > 0.7 && !indoor && Math.random() < dt * 0.05) { WX.flashT = 0.18; setTimeout(() => noiseHit(2.2, 160, 0.6), 600 + Math.random() * 1200); }
  if (WX.flashT > 0) { hemi.intensity += 2.5; }
  // rain sound
  if (A.ctx && !rainAudio) {
    const c = A.ctx, buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = buf; src.loop = true; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400; const g = c.createGain(); g.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(A.master); src.start(); rainAudio = g;
  }
  if (rainAudio) rainAudio.gain.value = indoor ? 0 : WX.rain * 0.22;
}
const _wxGrey = new T.Color();

/* ================= stunt ramps ================= */
const RAMPS = [];
const JUMP_LINES = [[25, 100], [45, 300], [60, 600], [75, 1000]], JUMP_COLORS = [0xffffff, 0x5fdc7a, 0xffb547, 0xff4d4d];
{
  const stripe = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#f1c40f'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#111'; for (let i = -64; i < 128; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 8, 0); x.lineTo(i + 72, 64); x.lineTo(i + 64, 64); x.fill(); } const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(2, 4); return t; })();
  const rampMat = new T.MeshStandardMaterial({ map: stripe, roughness: 0.6, metalness: 0.2 }), sideMat = M(0x3a3f46, { metalness: 0.6 });
  const spots = [[node(1) + 20, HALF + 25, Math.PI / 2], [node(7) - 20, HALF + 22, -Math.PI / 2], [-60, -322, Math.PI], [60, -322, Math.PI], [node(0) - 35, -60, Math.PI], [node(0) - 35, 60, 0]];
  for (const [x, z, a] of spots) {
    const L = 10, Wd = 5, H = 2.4, dx = Math.sin(a), dz = Math.cos(a);
    const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = a; scene.add(g);
    const slope = Math.atan2(H, L), len = Math.hypot(L, H);
    const top = new T.Mesh(new T.BoxGeometry(Wd, 0.25, len), rampMat); top.position.set(0, H / 2, L / 2); top.rotation.x = -slope; top.castShadow = top.receiveShadow = true; g.add(top);
    for (const s of [-1, 1]) { const sh = new T.Shape(); sh.moveTo(0, 0); sh.lineTo(L, 0); sh.lineTo(L, H); sh.closePath(); const side = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: false }), sideMat); side.rotation.y = -Math.PI / 2; side.position.set(s * Wd / 2 + (s > 0 ? 0 : 0.12), 0, 0); g.add(side); }
    const back = new T.Mesh(new T.BoxGeometry(Wd, H, 0.2), sideMat); back.position.set(0, H / 2, L); g.add(back);
    RAMPS.push({ x, z, dx, dz, L, W: Wd, H });
    for (let li = 0; li < JUMP_LINES.length; li++) {
      const [dist, cash] = JUMP_LINES[li], cxl = x + dx * (L + dist), czl = z + dz * (L + dist);
      const line = new T.Mesh(new T.PlaneGeometry(12, 0.5), new T.MeshBasicMaterial({ color: JUMP_COLORS[li], polygonOffset: true, polygonOffsetFactor: -3 }));
      line.rotation.x = -Math.PI / 2; line.rotation.z = -a; line.position.set(cxl, groundY(cxl, czl) + 0.05, czl); scene.add(line);
      const c = document.createElement('canvas'); c.width = 256; c.height = 96; const g2 = c.getContext('2d');
      g2.fillStyle = 'rgba(10,13,18,.75)'; g2.fillRect(0, 0, 256, 96); g2.fillStyle = '#' + JUMP_COLORS[li].toString(16).padStart(6, '0');
      g2.font = '700 46px Oswald, Arial'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillText('$' + cash.toLocaleString(), 128, 38); g2.font = '600 22px Inter, Arial'; g2.fillStyle = '#ffffff'; g2.fillText(dist + ' m', 128, 78);
      const label = new T.Mesh(new T.PlaneGeometry(3.6, 1.35), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 }));
      label.rotation.x = -Math.PI / 2; label.rotation.z = -a + Math.PI; label.position.set(cxl - dz * 7.6 + dx * 0.9, groundY(cxl, czl) + 0.06, czl + dx * 7.6 + dz * 0.9); scene.add(label);
    }
    mapRects.push({ x: x - 2.5, z: z - 2.5, w: 5, d: 5, c: '#f1c40f' });
  }
}
let slowMo = 0, stuntsDone = 0;
try { stuntsDone = +localStorage.getItem('dsatcity_stunts') || 0; } catch (e) { /* ignore */ }
function rampAt(v) {
  for (const r of RAMPS) {
    const ax = v.pos.x - r.x, az = v.pos.z - r.z, along = ax * r.dx + az * r.dz, side = ax * r.dz - az * r.dx;
    if (Math.abs(side) < r.W / 2 + 0.4 && along > -0.5 && along < r.L + 0.6) return { r, along: clamp(along, 0, r.L) };
  }
  return null;
}
// returns true when the car is airborne (the normal driving code is skipped)
function updateCarStunt(v, dt) {
  if (v.air) {
    v.vy -= 22 * dt; v.pos.x += v.vel.x * dt; v.pos.z += v.vel.z * dt; v.pos.y += v.vy * dt; v.airT += dt;
    const gy = groundY(v.pos.x, v.pos.z);
    if (v.airT > 0.35 && v.pos.y - gy > 3) slowMo = Math.max(slowMo, 0.08);
    if (v.pos.y <= gy) {
      const hit = -v.vy; v.pos.y = gy; v.air = false; v.vy = 0;
      if (hit > 14) damageVehicle(v, (hit - 14) * 2, false); shake = Math.min(1, hit / 25); sfx.crash(Math.min(1, hit / 30));
      if (v.launch && v === P.car) {
        const r = v.launch; v.launch = null;
        const d = (v.pos.x - (r.x + r.dx * r.L)) * r.dx + (v.pos.z - (r.z + r.dz * r.L)) * r.dz;
        let cash = 0; for (const [dist, c] of JUMP_LINES) if (d >= dist) cash = c;
        if (cash) { stuntsDone++; try { localStorage.setItem('dsatcity_stunts', stuntsDone); } catch (e) { /* ignore */ } addMoney(cash); banner('JUMP ' + Math.max(0, Math.round(d)) + ' m', '+' + fmtMoney(cash), '#f1c40f', 2.4); sfx.pickup(); }
        else banner('JUMP ' + Math.max(0, Math.round(d)) + ' m', 'No prize — reach the first line (' + JUMP_LINES[0][0] + ' m)', '#9aa5b3', 2.2);
      }
    }
    return true;
  }
  const on = rampAt(v), fs = fwdSpeed(v);
  if (on) { v.rampY = (on.along / on.r.L) * on.r.H; v.onRamp = on; v.pos.y = Math.max(v.pos.y, v.rampY + groundY(v.pos.x, v.pos.z)); }
  else if (v.onRamp) {
    const r = v.onRamp.r, sp = v.vel.x * r.dx + v.vel.z * r.dz;
    if (v.onRamp.along > r.L - 1.5 && sp > 9) { v.launch = r; v.air = true; v.airT = 0; v.vy = sp * (r.H / r.L) * 1.25 + 2; v.pos.y = r.H + groundY(v.pos.x, v.pos.z); }
    v.onRamp = null; v.rampY = 0;
  }
  void fs; return false;
}

/* ================= hidden packages (20) ================= */
const PKG_KEY = 'dsatcity_pkgs';
let pkgGot = []; try { pkgGot = JSON.parse(localStorage.getItem(PKG_KEY) || '[]') || []; } catch (e) { pkgGot = []; }
const PKGS = [];
{
  const spots = [];
  for (let n = 0; n < 12; n++) { const i = (n * 5 + 3) % N, j = (n * 3 + 1) % N; const s = [blockMin(i) + 2, blockMin(j) + 2]; if (!SPECIAL[i + ',' + j] || n % 2) spots.push(s); }
  spots.push([PIER.x + 2, PIER.z1 - 4], [node(2) + 10, HALF + 30], [node(6), HALF + 34], [TRACK.cx + 150, TRACK.cz - 10], [TRACK.cx - 175, TRACK.cz + 20], [node(0) - 50, node(4)], [node(8) + 50, node(2)], [0, -320], [node(4) + 3, node(4) + 3], [blockMin(2) + 30, blockMin(3) + 30]);
  const boxGeo = new T.BoxGeometry(0.7, 0.7, 0.7), mat = new T.MeshStandardMaterial({ color: 0x2ecc71, emissive: 0x1aff7a, emissiveIntensity: 0.9, roughness: 0.4 });
  spots.slice(0, 20).forEach(([x, z], id) => {
    if (pkgGot.includes(id)) return;
    const m = new T.Mesh(boxGeo, mat); m.position.set(x, groundY(x, z) + 0.9, z); scene.add(m);
    PKGS.push({ id, m, x, z });
  });
}
function updatePackages(dt) {
  const ref = P.car ? P.car.pos : P.pos;
  for (let i = PKGS.length - 1; i >= 0; i--) {
    const k = PKGS[i]; k.m.rotation.y += dt * 1.8; k.m.position.y = groundY(k.x, k.z) + 0.9 + Math.sin(elapsed * 2 + k.id) * 0.15;
    if (!curHouse && dist2(ref.x, ref.z, k.x, k.z) < 2.8 * 2.8) {
      scene.remove(k.m); PKGS.splice(i, 1); pkgGot.push(k.id); try { localStorage.setItem(PKG_KEY, JSON.stringify(pkgGot)); } catch (e) { /* ignore */ }
      addMoney(1000); sfx.pickup();
      if (pkgGot.length >= 20) { addMoney(50000); banner('ALL 20 PACKAGES!', '+$50,000 bonus', '#2ecc71', 4); }
      else banner('HIDDEN PACKAGE', pkgGot.length + ' / 20 · +$1,000', '#2ecc71', 2.4);
    }
  }
}

/* ================= speed effect + cinematic grade ================= */
function updateSpeedFx() {
  const v = P.car; const sp = v ? Math.abs(fwdSpeed(v)) : 0;
  $('speedFx').style.opacity = clamp((sp - 26) / 26, 0, 0.75) * (boostOn ? 1.3 : 1);
}
if (composer && ADD && ADD.ShaderPass) {
  try {
    const grade = new ADD.ShaderPass({
      uniforms: { tDiffuse: { value: null }, vig: { value: 0.32 }, sat: { value: 1.12 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float vig; uniform float sat; varying vec2 vUv;
        void main(){ vec4 c = texture2D(tDiffuse, vUv); float l = dot(c.rgb, vec3(0.299,0.587,0.114));
          c.rgb = mix(vec3(l), c.rgb, sat); c.rgb = (c.rgb - 0.5) * 1.05 + 0.5;
          vec2 d = vUv - 0.5; c.rgb *= 1.0 - vig * smoothstep(0.25, 0.85, dot(d, d) * 2.2);
          gl_FragColor = c; }`,
    });
    composer.addPass(grade);
  } catch (e) { console.warn('grade off', e); }
}
setWeather('clear', true);

/* ================= flyable helicopter ================= */
const HELIPAD = { x: 210, z: -345 };
{
  const pad = new T.Mesh(new T.CylinderGeometry(9, 9, 0.3, 32), M(0x2f3a44, { roughness: 0.8 })); pad.position.set(HELIPAD.x, 0.15, HELIPAD.z); pad.receiveShadow = true; scene.add(pad);
  const wm = new T.MeshBasicMaterial({ color: 0xffffff });
  for (const [w, d, x] of [[1.1, 6, -1.6], [1.1, 6, 1.6], [2.2, 1, 0]]) { const b = new T.Mesh(new T.BoxGeometry(w, 0.05, d), wm); b.position.set(HELIPAD.x + x, 0.32, HELIPAD.z); scene.add(b); }
  const ring = new T.Mesh(new T.RingGeometry(7.6, 8.2, 40), new T.MeshBasicMaterial({ color: 0xffb547, side: T.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.set(HELIPAD.x, 0.32, HELIPAD.z); scene.add(ring);
  mapRects.push({ x: HELIPAD.x - 9, z: HELIPAD.z - 9, w: 18, d: 18, c: '#2f3a44' });
}
function makeHeliModel(color, police) {
  const g = new T.Group(); const paint = M(color, { metalness: 0.5, roughness: 0.3 }), dark = M(0x1b1e22, { metalness: 0.6, roughness: 0.4 });
  const body = new T.Mesh(new T.SphereGeometry(1.6, 18, 12), paint); body.scale.set(1, 0.85, 1.6); body.position.y = 1.7; body.castShadow = true; g.add(body);
  const glass = new T.Mesh(new T.SphereGeometry(1.25, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2.2), new T.MeshStandardMaterial({ color: 0x0e1824, metalness: 0.9, roughness: 0.08 })); glass.scale.set(1, 0.9, 1.3); glass.position.set(0, 1.9, 1.0); glass.rotation.x = -0.5; g.add(glass);
  const boom = new T.Mesh(new T.CylinderGeometry(0.22, 0.4, 5.5, 10), paint); boom.rotation.x = Math.PI / 2; boom.position.set(0, 2.0, -4.2); boom.castShadow = true; g.add(boom);
  const fin = new T.Mesh(new T.BoxGeometry(0.12, 1.4, 0.9), paint); fin.position.set(0, 2.6, -6.8); g.add(fin);
  const tail = new T.Group(); tail.position.set(0.18, 2.6, -6.9); g.add(tail);
  for (let i = 0; i < 2; i++) { const b = new T.Mesh(new T.BoxGeometry(0.04, 1.4, 0.16), dark); b.rotation.x = i * Math.PI / 2; tail.add(b); }
  for (const s of [-1, 1]) { const skid = new T.Mesh(new T.CylinderGeometry(0.07, 0.07, 3.8, 6), dark); skid.rotation.x = Math.PI / 2; skid.position.set(s * 1.1, 0.12, 0.2); g.add(skid);
    for (const z of [-0.8, 1.0]) { const st = new T.Mesh(new T.BoxGeometry(0.08, 0.9, 0.08), dark); st.position.set(s * 1.0, 0.55, z); st.rotation.z = s * 0.25; g.add(st); } }
  const mast = new T.Mesh(new T.CylinderGeometry(0.14, 0.14, 0.6, 8), dark); mast.position.y = 3.2; g.add(mast);
  const rotor = new T.Group(); rotor.position.y = 3.5; g.add(rotor);
  for (let i = 0; i < 4; i++) { const b = new T.Mesh(new T.BoxGeometry(0.32, 0.05, 6.2), dark); b.position.z = 3.1; const arm = new T.Group(); arm.rotation.y = i * Math.PI / 2; arm.add(b); rotor.add(arm); }
  if (police) { const bar = new T.Mesh(new T.BoxGeometry(2.2, 0.25, 0.4), new T.MeshBasicMaterial({ color: 0x3b7bff })); bar.position.set(0, 0.95, 0); g.add(bar); }
  g.userData.rotor = rotor; g.userData.tail = tail; return g;
}
const HELI = { g: null, pos: new T.Vector3(), vel: new T.Vector3(), yaw: Math.PI, pitch: 0, roll: 0, rotor: 0, alive: true, deadT: 0 };
function spawnHeli(x, z, yaw) {
  if (HELI.g) scene.remove(HELI.g);
  HELI.g = makeHeliModel(0xd8dde3, false); scene.add(HELI.g); HELI.pos.set(x, 0, z); HELI.vel.set(0, 0, 0); HELI.yaw = yaw; HELI.pitch = HELI.roll = 0; HELI.alive = true; HELI.rotor = 0;
  syncHeli(0);
}
function syncHeli(dt) {
  const g = HELI.g; if (!g) return;
  g.position.copy(HELI.pos); g.rotation.set(HELI.pitch, HELI.yaw, HELI.roll, 'YXZ');
  g.userData.rotor.rotation.y += HELI.rotor * dt * 28; g.userData.tail.rotation.x += HELI.rotor * dt * 40;
}
spawnHeli(HELIPAD.x, HELIPAD.z, Math.PI);
function nearHeli() { return HELI.alive && !P.car && !P.heli && dist2(P.pos.x, P.pos.z, HELI.pos.x, HELI.pos.z) < 5.5 * 5.5 && P.y < HELI.pos.y + 2; }
function enterHeli() {
  P.heli = true; const h = P.human; scene.remove(h); HELI.g.add(h); h.position.set(0.5, 0.95, 0.9); h.rotation.set(0, 0, 0); seatHuman(h);
  if (!HELI.pilot) { const d = new T.Group(); box(d, 0.42, 0.45, 0.26, M(P.def.look.shirt), 0, 0, 0, false); box(d, 0.24, 0.26, 0.26, M(0x111111), 0, 0.36, 0, false); d.position.set(0.5, 1.9, 0.9); HELI.g.add(d); HELI.pilot = d; }
  HELI.pilot.visible = true;
  toast('Helicopter: W/S tilt forward/back · A/D turn · Space up · Shift down · E get out (near the ground)', 6);
}
function exitHeli(force) {
  if (!P.heli) return;
  const gy = groundY(HELI.pos.x, HELI.pos.z);
  if (!force && HELI.pos.y - gy > 4) { toast('Land first (get close to the ground)'); return; }
  P.heli = false; const h = P.human; HELI.g.remove(h); scene.add(h); if (h.userData.model) h.userData.model.visible = true; if (HELI.pilot) HELI.pilot.visible = false;
  const lx = Math.cos(HELI.yaw), lz = -Math.sin(HELI.yaw);
  P.pos.set(HELI.pos.x + lx * 3, 0, HELI.pos.z + lz * 3); P.y = groundY(P.pos.x, P.pos.z); P.vy = 0; P.face = HELI.yaw; h.rotation.set(0, HELI.yaw, 0);
}
function crashHeli() {
  HELI.alive = false; HELI.deadT = 40; explosion(HELI.pos.x, HELI.pos.y + 1, HELI.pos.z); sfx.crash(1); shake = 1;
  if (P.heli) { exitHeli(true); hurtPlayer(65); }
  HELI.g.traverse((o) => { if (o.isMesh) o.material = burntMat; }); HELI.rotor = 0;
}
function updateHeliWorld(dt) {
  if (!HELI.alive) { HELI.deadT -= dt; if (HELI.deadT <= 0 && dist2(P.pos.x, P.pos.z, HELIPAD.x, HELIPAD.z) > 60 * 60) spawnHeli(HELIPAD.x, HELIPAD.z, Math.PI); return; }
  if (!P.heli) {
    // parked or falling without a pilot
    HELI.rotor = Math.max(0, HELI.rotor - dt * 0.3);
    const gy = groundY(HELI.pos.x, HELI.pos.z);
    if (HELI.pos.y > gy) { HELI.vel.y -= 14 * dt; HELI.pos.addScaledVector(HELI.vel, dt); if (HELI.pos.y <= gy) { if (HELI.vel.y < -12) crashHeli(); HELI.pos.y = gy; HELI.vel.set(0, 0, 0); } }
    HELI.pitch *= 0.95; HELI.roll *= 0.95; syncHeli(dt);
    if (nearHeli() && !promptText) showPrompt('Press E to fly the helicopter');
  }
}
function updateHeli(dt) {
  const fw = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const turn = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0);
  const up = (keys.Space ? 1 : 0) - (keys.ShiftLeft || keys.ShiftRight ? 1 : 0);
  HELI.rotor = Math.min(1, HELI.rotor + dt * 0.6);
  const power = HELI.rotor;
  HELI.yaw += turn * dt * 1.4;
  HELI.pitch += ((fw * 0.32) - HELI.pitch) * Math.min(1, dt * 3);
  HELI.roll += ((-turn * 0.18) - HELI.roll) * Math.min(1, dt * 3);
  const fx = Math.sin(HELI.yaw), fz = Math.cos(HELI.yaw);
  const jet = isSea(HELI.pos.x, HELI.pos.z) || HELI.pos.z < -700 ? 1 + 2.2 * clamp((HELI.pos.y - 25) / 40, 0, 1) : 1; // cruise speed over open water
  HELI.vel.x += fx * HELI.pitch * 70 * jet * dt * power; HELI.vel.z += fz * HELI.pitch * 70 * jet * dt * power;
  HELI.vel.y += (up * 14 * power - HELI.vel.y * 1.6) * dt;
  if (power < 0.95) HELI.vel.y -= 4 * dt;
  HELI.vel.x *= Math.exp(-0.55 * dt); HELI.vel.z *= Math.exp(-0.55 * dt);
  const ox = HELI.pos.x, oy = HELI.pos.y, oz = HELI.pos.z;
  HELI.pos.addScaledVector(HELI.vel, dt);
  HELI.pos.y = Math.min(HELI.pos.y, 260);
  const gy = groundY(HELI.pos.x, HELI.pos.z);
  if (HELI.pos.y < gy) { if (HELI.vel.y < -14) { crashHeli(); return; } HELI.pos.y = gy; HELI.vel.y = Math.max(0, HELI.vel.y); HELI.vel.x *= 0.9; HELI.vel.z *= 0.9; }
  // buildings
  if (pointBlocked(HELI.pos.x, HELI.pos.y + 1.6, HELI.pos.z) || pointBlocked(HELI.pos.x + fx * 3, HELI.pos.y + 2, HELI.pos.z + fz * 3)) {
    const sp = HELI.vel.length(); HELI.pos.set(ox, oy, oz); HELI.vel.multiplyScalar(-0.3);
    if (sp > 16) { crashHeli(); return; } shake = Math.min(1, sp / 20); sfx.crash(Math.min(1, sp / 25));
  }
  if (!canGo(HELI.pos.x, HELI.pos.z)) { HELI.pos.x = ox; HELI.pos.z = oz; HELI.vel.x *= -0.5; HELI.vel.z *= -0.5; toast('Only open ocean from here. Turn back!', 3); }
  P.pos.set(HELI.pos.x, 0, HELI.pos.z); P.y = HELI.pos.y; P.face = HELI.yaw;
  syncHeli(dt);
  const alt = Math.round(HELI.pos.y - gy), spd = Math.round(Math.hypot(HELI.vel.x, HELI.vel.z) * 3.6);
  $('speedo').hidden = false; $('speed').textContent = spd; $('vehicleName').textContent = 'DSAT HAWK · ALT ' + alt + ' m'; showPromptOnce(navHint());
}
function heliCamera(dt) {
  const tx = HELI.pos.x, ty = HELI.pos.y + 2.4, tz = HELI.pos.z;
  if (performance.now() - lastMouse > 1400) { camYaw += angDiff(camYaw, HELI.yaw) * Math.min(1, dt * 2); camPitch += (0.3 - camPitch) * Math.min(1, dt * 2); }
  const dist = 16 * [1, 1.45, 0.75][camDistMode];
  const cx = -Math.sin(camYaw) * Math.cos(camPitch), cy = Math.sin(camPitch), cz = -Math.cos(camYaw) * Math.cos(camPitch);
  camTarget.set(tx, ty, tz); camPos.set(tx + cx * dist, Math.max(groundY(tx + cx * dist, tz + cz * dist) + 0.6, ty + cy * dist), tz + cz * dist);
  camera.position.copy(camPos); camera.fov += (66 - camera.fov) * Math.min(1, dt * 3); camera.updateProjectionMatrix();
  if (shake > 0) { camera.position.x += rand(-1, 1) * shake * 0.4; camera.position.y += rand(-1, 1) * shake * 0.4; shake = Math.max(0, shake - dt * 2.5); }
  camera.lookAt(camTarget);
}

/* ================= police helicopter (4+ stars) ================= */
const COPTER = { g: null, pos: new T.Vector3(), spot: null, shootT: 2 };
function updatePoliceHeli(dt) {
  const want = wanted >= 4 && !curHouse && started;
  if (want && !COPTER.g) {
    COPTER.g = makeHeliModel(0x14161a, true); scene.add(COPTER.g); COPTER.pos.set(P.pos.x + 160, 70, P.pos.z + 160);
    COPTER.spot = new T.SpotLight(0xe8f0ff, 0, 120, 0.22, 0.5, 1); COPTER.g.add(COPTER.spot); COPTER.spot.position.set(0, 0.6, 1.2); scene.add(COPTER.spot.target);
    toast('🚁 Police helicopter is after you!', 3);
  }
  if (!COPTER.g) return;
  const ref = P.heli ? HELI.pos : P.car ? P.car.pos : P.pos;
  const leaving = !want; const ty = leaving ? 120 : Math.max(38, (P.heli ? HELI.pos.y : 0) + 28);
  const tgt = leaving ? new T.Vector3(ref.x + 400, ty, ref.z + 400) : new T.Vector3(ref.x + Math.sin(elapsed * 0.3) * 24, ty, ref.z + Math.cos(elapsed * 0.3) * 24);
  const d = tgt.clone().sub(COPTER.pos); const l = d.length();
  COPTER.pos.addScaledVector(d, Math.min(1, dt * 0.6)); COPTER.g.position.copy(COPTER.pos);
  COPTER.g.rotation.set(Math.min(0.3, l * 0.004), Math.atan2(d.x, d.z), 0, 'YXZ');
  COPTER.g.userData.rotor.rotation.y += dt * 28; COPTER.g.userData.tail.rotation.x += dt * 40;
  COPTER.spot.intensity = leaving ? 0 : 2 + night * 6; COPTER.spot.target.position.set(ref.x, 0, ref.z);
  if (!leaving) {
    COPTER.shootT -= dt;
    if (COPTER.shootT <= 0) { COPTER.shootT = 1.6; const from = COPTER.pos.clone(); from.y -= 1; tracer(from, new T.Vector3(ref.x + rand(-2, 2), (P.heli ? HELI.pos.y : P.y) + 1, ref.z + rand(-2, 2)), 0xffc080); if (Math.random() < 0.3) { if (P.heli) { if (Math.random() < 0.1) crashHeli(); } else if (P.car) damageVehicle(P.car, 5, false); else hurtPlayer(rand(4, 7)); } }
  }
  if (leaving && dist2(COPTER.pos.x, COPTER.pos.z, ref.x, ref.z) > 380 * 380) { scene.remove(COPTER.g); scene.remove(COPTER.spot.target); COPTER.g = null; }
}

/* ================= dents: crashes bend the car body ================= */
function dentCar(v, wx, wz, amount) {
  if (v.cfg.two || v.cfg.desi || v.concept) return;
  const body = v.group.children[0]; if (!body || !body.geometry) return;
  if (!v.dentBase) { body.geometry = body.geometry.clone(); v.dentBase = body.geometry.attributes.position.array.slice(); }
  const pos = body.geometry.attributes.position, c = Math.cos(-v.heading), s = Math.sin(-v.heading);
  const dx = wx - v.pos.x, dz = wz - v.pos.z; const lx = dx * c + dz * s, lz = -dx * s + dz * c;
  const R = 1.3, push = Math.min(0.32, amount * 0.012);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); const d = Math.hypot(x - lx, z - lz); if (d > R) continue;
    const f = (1 - d / R) * push, ox = v.dentBase[i * 3], oz = v.dentBase[i * 3 + 2];
    let nx = x - Math.sign(lx || 1e-6) * f * Math.abs(lx) / (Math.abs(lx) + Math.abs(lz) + 1e-6) * 1.4, nz = z - Math.sign(lz || 1e-6) * f * Math.abs(lz) / (Math.abs(lx) + Math.abs(lz) + 1e-6) * 1.4;
    nx = clamp(nx, ox - 0.35, ox + 0.35); nz = clamp(nz, oz - 0.35, oz + 0.35);
    pos.setXYZ(i, nx, y - f * 0.3, nz);
  }
  pos.needsUpdate = true; body.geometry.computeVertexNormals();
}
function undent(v) { const body = v.group.children[0]; if (!v.dentBase || !body) return; body.geometry.attributes.position.array.set(v.dentBase); body.geometry.attributes.position.needsUpdate = true; body.geometry.computeVertexNormals(); }

/* ================= phone (U) ================= */
let phoneOpen = false;
const PHONE_APPS = [
  { name: '📊 My stats', desc: 'Skills, packages, stunts, gang turfs', fn: () => { $('phoneList').innerHTML = statsHtml(); return 'keep'; } },
  { name: '🚕 Taxi bulao', desc: 'Jagah chuno, taxi aap ke paas aayegi · $20 se shuru', fn: () => (taxi ? taxi.menu() : callTaxi()) },
  { name: '🚗 Deliver my car', desc: 'Your own car is brought next to you · $200', cost: 200, fn: () => deliverCar() },
  { name: '🔧 Call a mechanic', desc: 'Fix the car you are in · $300', cost: 300, fn: () => { if (!P.car) { toast('Get in a car first'); return false; } P.car.health = 100; undent(P.car); toast('Mechanic fixed your car'); } },
  { name: '🤝 Bribe the police', desc: 'Clear your wanted level · $5,000', cost: 5000, fn: () => { if (!wanted) { toast('You are not wanted'); return false; } clearWanted(); toast('The cops look the other way…'); } },
  { name: '🚁 Helicopter pickup', desc: 'Your helicopter flies to you (outside) · $1,500', cost: 1500, fn: () => { if (curHouse) { toast('Go outside first'); return false; } const fx = Math.sin(P.face), fz = Math.cos(P.face); const c = { x: P.pos.x + fx * 10, z: P.pos.z + fz * 10 }; collideCircle(c, 6); spawnHeli(c.x, c.z, P.face); toast('Helicopter delivered — walk up and press E'); } },
];
const CALL_LINES = { daniyal: 'Daniyal: "Say less, I am coming!"', jarvis: 'Jarvis: "On my way. Send me your location."', yarwish: 'Yarwish: "Okay okay, I will be there soon."' };
function callCharacter(k) {
  const o = players[k]; if (!o || o === P) return false;
  if (curHouse) { toast('Go outside first'); return false; }
  if (o.car && o.car === P.car) { toast(cap(o.def.name) + ' is already with you'); return false; }
  let v = o.car && o.car.alive ? o.car : null;
  if (!v) {
    // put them in their own car, a little way down the road
    let spot = null; const tv = spawnTraffic(70); if (tv) { spot = { x: tv.pos.x, z: tv.pos.z, h: tv.heading }; removeVehicle(tv); }
    if (!spot) spot = { x: P.pos.x + 60, z: P.pos.z, h: 0 };
    const mine = vehicles.find((c) => c.owner === k && c.alive && c !== P.car && !charOfCar(c));
    const [kind, col] = o.def.car;
    v = mine || createVehicle(kind, col, spot.x, spot.z, spot.h, 'parked'); v.owner = k;
    if (mine && dist2(mine.pos.x, mine.pos.z, P.pos.x, P.pos.z) > 140 * 140) { mine.pos.set(spot.x, 0, spot.z); mine.heading = spot.h; mine.vel.set(0, 0, 0); }
    const h = o.human; if (h.parent) h.parent.remove(h); v.group.add(h); h.position.set(0.42, v.cfg.H + 0.33 - 1.47, v.cfg.cab[3] + 0.1); h.rotation.set(0, 0, 0); seatHuman(h);
    o.car = v; v.driverMesh.visible = true; if (v.driverMesh.children[0]) v.driverMesh.children[0].material = M(o.def.look.shirt);
  }
  v.role = 'chauffeur'; v.coming = true; v.ai = null; v.stun = 0;
  toast('📞 ' + CALL_LINES[k] + ' · watch the minimap', 4);
  return true;
}
function renderPhone() {
  const el = $('phoneList'); el.innerHTML = ''; $('phoneCash').textContent = fmtMoney(P.money);
  const head = document.createElement('div'); head.className = 'ph-sec'; head.textContent = 'CONTACTS — tap to call'; el.append(head);
  const grid = document.createElement('div'); grid.className = 'ph-contacts'; el.append(grid);
  const people = Object.keys(players).filter((k) => players[k] !== P).map((k) => ({ key: k, name: cap(players[k].def.name), letter: players[k].def.letter, color: players[k].def.color }));
  people.push({ key: 'amenda', name: 'Amenda', letter: 'A', color: '#ff6fae' }); for (const c of CONTACTS) people.push({ key: 'ped', name: c.name, letter: c.name[0], color: c.female ? '#b06fff' : '#4fb37f', rb: c.rb, female: c.female });
  for (const c of people) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'ph-contact';
    const av = document.createElement('span'); av.className = 'ph-av'; av.textContent = c.letter; av.style.background = c.color;
    const nm = document.createElement('b'); nm.textContent = c.name; b.append(av, nm);
    b.addEventListener('click', () => phoneCall(c)); grid.append(b);
  }
  const head2 = document.createElement('div'); head2.className = 'ph-sec'; head2.textContent = jail && jail.on ? 'Jail mein sirf call ho sakti hai. Dost ko bulao: wo milne aayega' : 'SERVICES'; el.append(head2);
  if (!(jail && jail.on)) for (const a of PHONE_APPS) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'phone-app';
    const t = document.createElement('b'); t.textContent = a.name; const d = document.createElement('span'); d.textContent = a.desc; b.append(t, d);
    b.addEventListener('click', () => { if (a.cost && P.money < a.cost) { toast('Not enough cash'); return; } const r = a.fn(); if (r === 'keep') return; if (r !== false && a.cost) addMoney(-a.cost); closePhone(); });
    el.append(b);
  }
}
let callTimer = null;
function phoneCall(c) {
  const el = $('phoneList'); el.innerHTML = '';
  const scr = document.createElement('div'); scr.className = 'ph-calling';
  const av = document.createElement('span'); av.className = 'ph-av big'; av.textContent = c.letter; av.style.background = c.color;
  const nm = document.createElement('b'); nm.textContent = c.name.toUpperCase();
  const st = document.createElement('span'); st.className = 'ph-status'; st.textContent = 'Ghanti ja rahi hai…';
  const end = document.createElement('button'); end.type = 'button'; end.className = 'ph-end'; end.textContent = 'END CALL';
  end.addEventListener('click', () => { clearTimeout(callTimer); closePhone(); });
  scr.append(av, nm, st, end); el.append(scr);
  const ring = () => { tone(440, 0.35, 0.18); setTimeout(() => tone(480, 0.35, 0.18), 400); };
  ring(); callTimer = setTimeout(() => {
    ring(); callTimer = setTimeout(() => {
      tone(660, 0.1, 0.15); st.textContent = 'Connected'; closePhone(); openTalk({ kind: c.key, name: c.name, call: true, pos: P.pos, rb: c.rb, female: c.female });
    }, 900);
  }, 900);
}
function openPhone() { phoneOpen = true; for (const k in keys) keys[k] = false; fireHeld = aimHeld = false; $('phone').hidden = false; renderPhone(); if (document.pointerLockElement) document.exitPointerLock(); }
function closePhone() { clearTimeout(callTimer); phoneOpen = false; $('phone').hidden = true; last = performance.now(); uiClosed(); }
$('phoneClose').addEventListener('click', closePhone);
function deliverCar() {
  if (curHouse) { toast('Go outside first'); return false; }
  const mine = vehicles.find((v) => v.owner === P.key && v.alive && v !== P.car);
  const fx = Math.sin(P.face), fz = Math.cos(P.face); const c = { x: P.pos.x + fx * 6, z: P.pos.z + fz * 6 }; collideCircle(c, 2.5);
  if (mine) { mine.pos.set(c.x, groundY(c.x, c.z), c.z); mine.heading = P.face + Math.PI / 2; mine.vel.set(0, 0, 0); mine.role = 'parked'; syncVehicle(mine, 0); }
  else { const [kind, col] = P.def.car; const v = createVehicle(kind, col, c.x, c.z, P.face + Math.PI / 2, 'parked'); v.owner = P.key; }
  toast('Your car is here'); return true;
}
function callTaxi() {
  if (curHouse) { toast('Go outside first'); return false; }
  if (P.money < 50) { toast('Not enough cash'); return false; }
  const v = spawnTraffic(60) || spawnTraffic(30); if (!v) { toast('No taxi available, try again'); return false; }
  removeVehicle(v);
  const t = createVehicle('taxi', 0xf5c518, v.pos.x, v.pos.z, v.heading, 'chauffeur'); t.taxi = true; t.driverMesh.visible = true;
  toast('🚕 Taxi on the way — look for the yellow blip', 3.5); return true;
}

/* ================= army tanks at 5 wanted stars ================= */
function makeTank(color) {
  const g = new T.Group(); const armor = M(color, { roughness: 0.75, metalness: 0.35 }), dark = M(0x1c1f1a, { roughness: 0.9 });
  const hull = new T.Mesh(new T.BoxGeometry(3.0, 1.0, 6.2), armor); hull.position.y = 1.05; hull.castShadow = true; g.add(hull);
  const glacis = new T.Mesh(new T.BoxGeometry(3.0, 0.5, 1.2), armor); glacis.position.set(0, 1.35, 3.0); glacis.rotation.x = 0.45; g.add(glacis);
  const wheels = [];
  for (const s of [-1, 1]) {
    const track = new T.Mesh(new T.BoxGeometry(0.75, 0.95, 6.6), dark); track.position.set(s * 1.65, 0.55, 0); track.castShadow = true; g.add(track);
    for (let i = 0; i < 6; i++) { const w = new T.Mesh(WHEEL_GEO, tireMat); w.scale.set(1.2, 1, 1); w.position.set(s * 1.65, 0.45, -2.6 + i * 1.04); g.add(w); wheels.push(w); }
  }
  const turret = new T.Group(); turret.position.set(0, 1.55, -0.3); g.add(turret);
  const tb = new T.Mesh(new T.CylinderGeometry(1.25, 1.45, 0.8, 12), armor); tb.position.y = 0.4; tb.castShadow = true; turret.add(tb);
  const hatch = new T.Mesh(new T.CylinderGeometry(0.35, 0.35, 0.2, 10), dark); hatch.position.set(0.4, 0.9, -0.3); turret.add(hatch);
  const barrel = new T.Mesh(new T.CylinderGeometry(0.13, 0.17, 4.2, 10), dark); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.45, 2.6); barrel.castShadow = true; turret.add(barrel);
  const star = new T.Mesh(new T.CircleGeometry(0.35, 5), new T.MeshBasicMaterial({ color: 0xf2f2f2 })); star.position.set(1.51, 1.1, 0); star.rotation.y = Math.PI / 2; g.add(star);
  const drv = new T.Group(); drv.visible = false; g.add(drv);
  g.userData.turret = turret;
  return { group: g, wheels, fronts: [], driverMesh: drv, paint: armor };
}
let tankSpawnT = 0;
function tankShell(v, from, dir) {
  const m = new T.Mesh(rocketGeo, M(0x2b2b2b)); m.position.copy(from); m.lookAt(from.clone().add(dir)); scene.add(m);
  projectiles.push({ type: 'rocket', m, vel: dir.clone().multiplyScalar(55), t: 0, enemy: true, owner: v });
  noiseHit(0.5, 260, 0.9); shake = Math.max(shake, 0.25);
  emit('smoke', from.x, from.y, from.z, dir.x * 3, 1, dir.z * 3, 1.2, 2.2);
}
function updateTanks(dt) {
  // spawn tanks while you are at 5 stars
  const tanks = vehicles.filter((v) => v.kind === 'tank' && v.role === 'army' && v.alive);
  if (wanted >= 5 && !curHouse && started) {
    tankSpawnT -= dt;
    if (tanks.length < 2 && tankSpawnT <= 0) {
      tankSpawnT = 12;
      const ref = P.car ? P.car.pos : P.pos;
      for (let tries = 0; tries < 20; tries++) {
        const i = (Math.random() * (N + 1)) | 0, j = (Math.random() * (N + 1)) | 0; const x = node(i), z = node(j); const d = Math.hypot(x - ref.x, z - ref.z);
        if (d < 110 || d > 220) continue;
        const v = createVehicle('tank', 0x4b5a32, x, z, 0, 'army'); v.health = 450; v.ai = { i, j, dx: 0, dz: 0 }; v.shootT = 3;
        toast('🪖 The ARMY sent a tank!', 3); break;
      }
    }
  } else if (tanks.length && wanted < 5) { for (const v of tanks) { v.role = 'leaving'; v.ai = v.ai || { i: clamp(Math.round((v.pos.x + HALF) / CELL), 0, N), j: clamp(Math.round((v.pos.z + HALF) / CELL), 0, N), dx: 0, dz: 0 }; } }
}
function updateArmyTank(v, dt) {
  const target = P.heli ? HELI.pos : P.car ? P.car.pos : P.pos;
  const d = Math.hypot(target.x - v.pos.x, target.z - v.pos.z);
  if (d > 25) updateRoadChaser(v, dt, target, 16, false); else driveVehicle(v, { throttle: 0, steer: 0, handbrake: true }, dt);
  vehicleWorldCollide(v, dt);
  // aim the turret and fire shells
  const tur = v.group.userData.turret; const want = Math.atan2(target.x - v.pos.x, target.z - v.pos.z) - v.heading;
  tur.rotation.y += angDiff(tur.rotation.y, want) * Math.min(1, dt * 1.6);
  v.shootT -= dt;
  if (v.shootT <= 0 && d < 90 && Math.abs(angDiff(tur.rotation.y, want)) < 0.12) {
    v.shootT = 4 + Math.random() * 2;
    const a = v.heading + tur.rotation.y; const from = new T.Vector3(v.pos.x + Math.sin(a) * 5, v.pos.y + 2.0, v.pos.z + Math.cos(a) * 5);
    const ty = (P.heli ? HELI.pos.y : P.car ? P.car.pos.y : P.y) + 0.8; const dir = new T.Vector3(target.x + rand(-2, 2) - from.x, ty - from.y, target.z + rand(-2, 2) - from.z).normalize();
    tankShell(v, from, dir);
  }
}

/* ================= second country: VERDANTIA + airports + real-time flights ================= */
const R2 = { x0: -1100, x1: 320, z0: -5000, z1: -4100 };
const inRegion2 = (x, z) => inAnyRegion(x, z); // true anywhere outside Los Azules
const RWX = -560; // both runways run north-south on this line
const AIRPORTS = {
  city: { id: 'city', name: 'LOS AZULES INTERNATIONAL', to: 'ver', park: { x: RWX + 40, z: -110 }, dir: -1, runway: [40, -440], desk: { x: RWX + 46, z: -150 }, gate: { x: RWX + 6, z: 20 } },
  ver: { id: 'ver', name: 'VERDANTIA AIRPORT', to: 'city', park: { x: RWX + 40, z: -4490 }, dir: 1, runway: [-4300, -4760], desk: { x: RWX + 46, z: -4530 }, gate: { x: RWX + 6, z: -4740 } },
};
const runwayTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#34373c'; x.fillRect(0, 0, 128, 128); for (let i = 0; i < 700; i++) { const v = 40 + Math.random() * 30; x.fillStyle = 'rgb(' + v + ',' + v + ',' + (v + 3) + ')'; x.fillRect(Math.random() * 128, Math.random() * 128, 2, 2); } const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(4, 30); t.encoding = T.sRGBEncoding; return t; })();
function flatBox(w, d, mat, x, y, z) { const m = new T.Mesh(new T.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); return m; }
const paintW = new T.MeshBasicMaterial({ color: 0xf2f2f2, polygonOffset: true, polygonOffsetFactor: -4 }), paintY = new T.MeshBasicMaterial({ color: 0xffc23a, polygonOffset: true, polygonOffsetFactor: -4 });
function buildAirport(ap, label) {
  const [za, zb] = ap.runway, zc = (za + zb) / 2, len = Math.abs(za - zb);
  flatBox(48, len, new T.MeshStandardMaterial({ map: runwayTex, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }), RWX, 0.03, zc);
  for (let z = Math.min(za, zb) + 20; z < Math.max(za, zb) - 20; z += 24) flatBox(0.8, 10, paintW, RWX, 0.05, z);
  for (const zz of [za, zb]) for (let i = -4; i <= 4; i++) if (i) flatBox(1.6, 14, paintW, RWX + i * 4.4, 0.05, zz + (zz === Math.max(za, zb) ? -12 : 12));
  for (const s of [-1, 1]) flatBox(0.5, len, paintW, RWX + s * 22.5, 0.05, zc);
  // apron + taxi line to the terminal
  flatBox(60, 160, new T.MeshStandardMaterial({ map: runwayTex, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }), RWX + 54, 0.025, ap.desk.z);
  flatBox(0.5, 150, paintY, RWX + 40, 0.05, ap.desk.z);
  // terminal: glass box with a roof canopy
  const tx = RWX + 76, tz = ap.desk.z;
  const term = new T.Mesh(new T.BoxGeometry(22, 12, 90), new T.MeshStandardMaterial({ color: 0x9fc4e0, metalness: 0.7, roughness: 0.12, transparent: true, opacity: 0.85 })); term.position.set(tx, 6.3, tz); term.castShadow = true; scene.add(term); blockers.push(term);
  addCollider(tx, tz, 22, 90, 12, '#7b8fa3');
  const roof = new T.Mesh(new T.BoxGeometry(30, 0.8, 100), M(0xe8ecf1, { metalness: 0.3 })); roof.position.set(tx - 2, 12.8, tz); roof.castShadow = true; scene.add(roof);
  addSign(label, '#0f1720', '#ffb547', tx - 11.2, 9.5, tz, 26, 2.4, -Math.PI / 2, true);
  // control tower
  const tw = new T.Mesh(new T.CylinderGeometry(2.2, 3, 30, 12), M(0xd8dde3)); tw.position.set(tx + 22, 15, tz - 60); tw.castShadow = true; scene.add(tw); addCollider(tx + 22, tz - 60, 6, 6, 30);
  const cab = new T.Mesh(new T.CylinderGeometry(5, 4, 4, 12), new T.MeshStandardMaterial({ color: 0x1b2836, metalness: 0.8, roughness: 0.1 })); cab.position.set(tx + 22, 32, tz - 60); scene.add(cab);
  // runway edge lights
  const lm = new T.MeshBasicMaterial({ color: 0x7fd4ff });
  for (let z = Math.min(za, zb); z <= Math.max(za, zb); z += 30) for (const s of [-1, 1]) { const l = new T.Mesh(new T.BoxGeometry(0.5, 0.4, 0.5), lm); l.position.set(RWX + s * 25, 0.25, z); scene.add(l); }
  return { tx, tz };
}

/* --- Verdantia island: sea, land, a small coastal town --- */
{
  const sea = new T.Mesh(new T.PlaneGeometry(5200, 5200), new T.MeshStandardMaterial({ color: 0x2a6a96, roughness: 0.25, metalness: 0.1 })); sea.rotation.x = -Math.PI / 2; sea.position.set(-400, -0.7, -3000); scene.add(sea); sea.material.polygonOffset = true; sea.material.polygonOffsetFactor = 3; sea.material.polygonOffsetUnits = 40; // the sea never shows through the land from far away
  const land = new T.Mesh(new T.PlaneGeometry(R2.x1 - R2.x0, R2.z1 - R2.z0), new T.MeshStandardMaterial({ map: grassTex, roughness: 1 })); land.rotation.x = -Math.PI / 2; land.position.set((R2.x0 + R2.x1) / 2, 0, (R2.z0 + R2.z1) / 2); land.receiveShadow = true; scene.add(land); land.userData.verLand = true;
  const sand = flatBox(70, R2.z1 - R2.z0, new T.MeshStandardMaterial({ color: 0xe0cc95, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 }), R2.x1 - 35, 0.02, (R2.z0 + R2.z1) / 2); void sand;
}
const VER = { towns: [], locals: [], clinic: { x: -150, z: -4410 }, old: null };
const V_ROAD = (() => { const m = new T.MeshStandardMaterial({ map: runwayTex.clone(), roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }); m.map.repeat.set(2, 2); return m; })();
const map2Rects = [];
{
  // 4 x 3 blocks of 56 m with 12 m streets, east of the airport. verdantia.js replaces these plain boxes with the real town
  const n0 = scene.children.length, c0 = colliders.length, b0 = blockers.length;
  const bx0 = -380, bz0 = -4740, B = 56, Rd = 12, nx = 4, nz = 3;
  const W = nx * (B + Rd) + Rd, Dd = nz * (B + Rd) + Rd;
  flatBox(W, Dd, V_ROAD, bx0 + W / 2, 0.03, bz0 + Dd / 2); map2Rects.push({ x: bx0, z: bz0, w: W, d: Dd, c: '#c9ced4' });
  const colors = [0xf4d35e, 0xee964b, 0xf95738, 0x9bc1bc, 0xf4f1bb, 0xe6ebe0, 0xed6a5a, 0x5ca4a9];
  let k = 0;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x0 = bx0 + Rd + i * (B + Rd), z0 = bz0 + Rd + j * (B + Rd);
    flatBox(B, B, new T.MeshStandardMaterial({ color: 0xcfc6b4, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -3 }), x0 + B / 2, 0.05, z0 + B / 2);
    map2Rects.push({ x: x0, z: z0, w: B, d: B, c: '#4a525c' });
    if (i === 1 && j === 1) { // market square
      for (let s = 0; s < 6; s++) { const sx = x0 + 10 + (s % 3) * 16, sz = z0 + 14 + ((s / 3) | 0) * 26;
        const stall = new T.Mesh(new T.BoxGeometry(6, 1, 3), M(0x8d6e63)); stall.position.set(sx, 0.6, sz); scene.add(stall);
        const canopy = new T.Mesh(new T.BoxGeometry(7, 0.2, 4), M(colors[s % colors.length])); canopy.position.set(sx, 3, sz); scene.add(canopy);
        for (const px of [-3, 3]) { const pole = new T.Mesh(new T.BoxGeometry(0.15, 3, 0.15), M(0x5d4037)); pole.position.set(sx + px, 1.5, sz + 1.6); scene.add(pole); }
        VER.locals.push([sx, sz + 3.2]); }
      addSign('MERCADO', '#2b2118', '#ffd27a', x0 + B / 2, 6, z0 + 2, 10, 1.8, Math.PI, true);
      continue;
    }
    if (i === 3 && j === 0) { // seaside resort
      const h = new T.Mesh(new T.BoxGeometry(44, 26, 30), M(0xf2efe6, { roughness: 0.6 })); h.position.set(x0 + B / 2, 13.3, z0 + B / 2); h.castShadow = h.receiveShadow = true; scene.add(h); blockers.push(h);
      addCollider(x0 + B / 2, z0 + B / 2, 44, 30, 26, '#e8e2d2');
      for (let f = 0; f < 6; f++) { const band = new T.Mesh(new T.BoxGeometry(44.4, 0.5, 30.4), M(0x5ca4a9)); band.position.set(x0 + B / 2, 4 + f * 4, z0 + B / 2); scene.add(band); }
      addSign('VERDANTIA RESORT', '#0f2a2e', '#ffffff', x0 + B / 2 + 22.3, 22, z0 + B / 2, 18, 2.4, Math.PI / 2, true);
      continue;
    }
    if (i === 0 && j === 2) { // clinic
      addBuilding(x0 + B / 2, z0 + B / 2 + 6, 30, 26, 9, 4); addSign('+ CLINIC', '#ffffff', '#d62828', x0 + B / 2, 7.5, z0 + B / 2 - 7.1, 10, 2, Math.PI, true);
      VER.clinic = { x: x0 + B / 2, z: z0 + 4 }; continue;
    }
    // colourful low-rise houses around each block
    for (let q = 0; q < 4; q++) {
      const cx = x0 + 14 + (q % 2) * 28, cz = z0 + 14 + ((q / 2) | 0) * 28, h = 6 + ((k * 7 + q * 3) % 8);
      const m = new T.Mesh(new T.BoxGeometry(20, h, 20), M(colors[(k + q) % colors.length], { roughness: 0.85 })); m.position.set(cx, h / 2 + 0.05, cz); m.castShadow = m.receiveShadow = true; scene.add(m); blockers.push(m);
      const roofM = new T.Mesh(new T.ConeGeometry(15, 4, 4), M(0xa1442b, { roughness: 0.8 })); roofM.rotation.y = Math.PI / 4; roofM.position.set(cx, h + 2, cz); roofM.castShadow = true; scene.add(roofM);
      for (const [wx, wz, ry] of [[0, 10.05, 0], [0, -10.05, Math.PI], [10.05, 0, Math.PI / 2], [-10.05, 0, -Math.PI / 2]]) for (let w = -1; w <= 1; w++) {
        const win = new T.Mesh(new T.PlaneGeometry(2, 2.2), M(0x24384d, { metalness: 0.6, roughness: 0.2 })); win.position.set(cx + wx + (wz ? w * 5 : 0), Math.min(h - 1.5, 3.2), cz + wz + (wx ? w * 5 : 0)); win.rotation.y = ry; scene.add(win);
      }
      addCollider(cx, cz, 20, 20, h, null); map2Rects.push({ x: cx - 10, z: cz - 10, w: 20, d: 20, c: '#' + colors[(k + q) % colors.length].toString(16).padStart(6, '0') });
    }
    k++;
  }
  for (let z = R2.z0 + 40; z < R2.z1 - 40; z += 26) addPalm(R2.x1 - 60 + (z % 3) * 4, z, 8 + (z % 4));
  for (let x = bx0; x < bx0 + W; x += 34) { addPalm(x, bz0 - 8, 7); addPalm(x, bz0 + Dd + 8, 7); }
  addSign('WELCOME TO VERDANTIA', '#0f2a2e', '#ffd27a', bx0 - 10, 7, bz0 + Dd / 2, 20, 2.6, -Math.PI / 2, true);
  // a few cars to borrow
  createVehicle('sedan', 0xf4d35e, bx0 + 1.2, bz0 + 30, 0, 'parked'); createVehicle('muscle', 0xed6a5a, bx0 + 34, bz0 + 1.2, Math.PI / 2, 'parked');
  createVehicle('suv', 0x5ca4a9, bx0 + 137.2, bz0 + 100, 0, 'parked'); createVehicle('bike', 0xe63232, bx0 + 205, bz0 + 176, Math.PI, 'parked');
  VER.old = { objs: scene.children.filter((o, i) => o.userData.verLand || i >= n0 && o.isMesh), colliders: colliders.slice(c0), blockers: blockers.slice(b0) };
}
const AP_CITY = buildAirport(AIRPORTS.city, 'LOS AZULES INTERNATIONAL');
const AP_VER = buildAirport(AIRPORTS.ver, 'VERDANTIA AIRPORT');
/* ================= LOS AZULES INTERNATIONAL: a big, busy airport ================= */
// a light airliner (outside only, merged into a few meshes) for gates, hangars and the landing traffic
function makeJetLite(livery, scale) {
  const g = new T.Group(); const white = M(0xf4f6f8, { roughness: 0.35, metalness: 0.3 }), stripe = M(livery, { roughness: 0.4, metalness: 0.2 }), dark = M(0x2a2f36, { metalness: 0.6, roughness: 0.4 }), win = M(0x16202b, { roughness: 0.15, metalness: 0.5 });
  const L = 34, R = 2.4, CY = 3.4; const add = (geo, mat, x, y, z, rx, ry, rz) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, rz || 0); m.castShadow = true; g.add(m); return m; };
  add(new T.CylinderGeometry(R, R, L, 18), white, 0, CY, 0, Math.PI / 2);
  add(new T.SphereGeometry(R, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), white, 0, CY, L / 2, Math.PI / 2).scale.set(1, 1.6, 1);
  add(new T.ConeGeometry(R, 7, 18), white, 0, CY + 0.6, -L / 2 - 3.4, -Math.PI / 2);
  add(new T.BoxGeometry(0.05, 0.42, L * 0.82), win, R + 0.01, CY + 0.65, 0); add(new T.BoxGeometry(0.05, 0.42, L * 0.82), win, -R - 0.01, CY + 0.65, 0);
  add(new T.BoxGeometry(0.05, 0.6, L * 0.95), stripe, R * 0.86 + 0.02, CY - 1.15, 0, 0, 0, -0.5); add(new T.BoxGeometry(0.05, 0.6, L * 0.95), stripe, -R * 0.86 - 0.02, CY - 1.15, 0, 0, 0, 0.5);
  add(new T.BoxGeometry(1.4, 0.5, 0.05), win, 0, CY + 1.0, L / 2 + 2.6, -0.5);
  for (const s of [-1, 1]) {
    add(new T.BoxGeometry(14, 0.35, 5), white, s * 8.5, CY - 1.2, 1, 0, s * -0.35);
    add(new T.CylinderGeometry(0.9, 0.9, 3.4, 12), dark, s * 6, CY - 2.1, 2.2, Math.PI / 2);
    add(new T.CylinderGeometry(0.92, 0.92, 0.5, 12), stripe, s * 6, CY - 2.1, 3.8, Math.PI / 2);
    add(new T.BoxGeometry(5.5, 0.25, 2.2), white, s * 3, CY + 0.6, -L / 2 - 4.5);
  }
  add(new T.BoxGeometry(0.35, 6, 4.5), stripe, 0, CY + 3.6, -L / 2 - 4.2, -0.35);
  for (const [gx, gz] of [[0, 13], [-2.6, -1], [2.6, -1]]) { add(new T.CylinderGeometry(0.12, 0.12, 1.4, 6), dark, gx, 0.9, gz); add(new T.CylinderGeometry(0.45, 0.45, 0.4, 12), dark, gx, 0.45, gz, 0, 0, Math.PI / 2); }
  mergeCarParts(g); if (scale) g.scale.setScalar(scale); return g;
}
const AIR = { jets: [], radar: null, tug: null, ai: null, beacon: null };
{
  const ap = AIRPORTS.city, tx = AP_CITY.tx, tz = AP_CITY.tz, face = tx - 11; // west face of the terminal
  const steel = M(0xd9dee4, { metalness: 0.6, roughness: 0.3 }), glassT = new T.MeshStandardMaterial({ color: 0x5f8db3, metalness: 0.8, roughness: 0.08, envMapIntensity: 1.5 });
  // more apron for the extra gates
  flatBox(60, 70, new T.MeshStandardMaterial({ map: runwayTex, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }), RWX + 54, 0.025, tz - 112);
  // curved roof + glass facade with steel mullions
  { const arch = new T.CylinderGeometry(16, 16, 112, 24, 1, true, 0, Math.PI); arch.rotateZ(Math.PI / 2); arch.rotateY(Math.PI / 2); const r = new T.Mesh(arch, new T.MeshStandardMaterial({ color: 0xeef2f6, metalness: 0.5, roughness: 0.25, side: T.DoubleSide })); r.scale.set(1, 0.35, 1); r.position.set(tx - 2, 12.6, tz); r.castShadow = true; scene.add(r); }
  { const mg = new T.Group(); for (let z = tz - 44; z <= tz + 44; z += 4) box(mg, 0.25, 12, 0.25, steel, face - 0.15, 6.3, z); for (const y of [4, 8]) box(mg, 0.2, 0.2, 90, steel, face - 0.15, y, tz); mergeCarParts(mg); scene.add(mg); }
  // second pier with more gates
  { const p2 = new T.Mesh(new T.BoxGeometry(16, 9, 60), glassT); p2.position.set(tx - 3, 4.8, tz - 75); p2.castShadow = true; scene.add(p2); addCollider(tx - 3, tz - 75, 16, 60, 9);
    const r2 = new T.Mesh(new T.BoxGeometry(20, 0.6, 64), M(0xeef2f6, { metalness: 0.4 })); r2.position.set(tx - 3, 9.6, tz - 75); scene.add(r2); }
  // gate airliners with jet bridges
  const liveries = [0xd62828, 0x2e86de, 0x27ae60, 0xffb547];
  [[tz - 25, 0], [tz - 65, 1], [tz - 100, 2]].forEach(([z, i]) => {
    const jx = face - 21.5; const j = makeJetLite(liveries[i]); j.position.set(jx, 0, z); j.rotation.y = Math.PI / 2; scene.add(j); AIR.jets.push(j);
    addCollider(jx, z, 34, 5, 5.8); addCollider(jx, z, 5, 4, 5.8);
    const bx0 = jx + 13, bx1 = face; const len = bx1 - bx0; const br = new T.Group();
    box(br, len, 2.8, 3, M(0x8d9aa6, { metalness: 0.5, roughness: 0.4 }), 0, 0, 0); for (let k = -len / 2 + 1; k < len / 2; k += 1.6) box(br, 0.9, 0.7, 0.05, win2(), k, 0.4, 1.53, false);
    box(br, 0.5, 4.2, 0.5, steel, -len / 2 + 2, -3.4, 0); br.position.set(bx0 + len / 2, 5.0, z - 4.4); scene.add(br);
  });
  function win2() { return M(0x1b2836, { metalness: 0.7, roughness: 0.1 }); }
  // fuel truck + baggage train
  { const ft = new T.Group(); box(ft, 2.3, 1.6, 2.2, M(0xffc23a), 0, 1.2, 2.6); box(ft, 2.3, 1.8, 5, M(0xe6e9ed, { metalness: 0.6, roughness: 0.3 }), 0, 1.4, -1.2); for (const zz of [2.4, -2.5]) for (const sx of [-1, 1]) box(ft, 0.3, 0.8, 0.8, tireMat, sx * 1.1, 0.4, zz); ft.position.set(face - 20, 0.3, tz - 40); ft.rotation.y = 0.3; scene.add(ft); addCollider(face - 20, tz - 40, 3, 7, 2.4); }
  { const tug = new T.Group(); box(tug, 1.6, 1.0, 2.4, M(0xffc23a), 0, 0.8, 0); box(tug, 1.4, 0.9, 1, glassMat, 0, 1.7, -0.5); for (let c = 1; c <= 3; c++) { box(tug, 1.6, 0.9, 2.2, M(0x3a4048), 0, 0.85, -c * 3); box(tug, 1.5, 0.5, 1.9, M(pick([0x2e86de, 0xc0392b, 0x27ae60])), 0, 1.5, -c * 3); }
    mergeCarParts(tug); scene.add(tug); AIR.tug = { g: tug, path: [[RWX + 30, -268], [RWX + 58, -268], [RWX + 58, -282], [RWX + 30, -282]], seg: 0, t: 0 }; }
  // hangars with private jets (south of the terminal)
  const hangM = new T.MeshStandardMaterial({ color: 0xb8c2cc, metalness: 0.5, roughness: 0.5, side: T.DoubleSide });
  for (let i = 0; i < 3; i++) {
    const hz = -300 - i * 42, hx = RWX + 66; if (!walkable(hx, hz)) continue;
    const a = new T.CylinderGeometry(15, 15, 32, 20, 1, true, 0, Math.PI); a.rotateZ(Math.PI / 2); const h = new T.Mesh(a, hangM); h.scale.set(1, 0.75, 1); h.position.set(hx, 0, hz); h.castShadow = true; scene.add(h);
    const back = new T.Mesh(new T.CircleGeometry(15, 20, 0, Math.PI), hangM); back.rotation.y = Math.PI / 2; back.scale.set(1, 0.75, 1); back.position.set(hx + 16, 0, hz); scene.add(back);
    flatBox(32, 28, new T.MeshStandardMaterial({ color: 0x8a9096, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }), hx, 0.04, hz);
    addCollider(hx, hz - 14.5, 32, 1, 10); addCollider(hx, hz + 14.5, 32, 1, 10); addCollider(hx + 16, hz, 1, 30, 11);
    const pj = makeJetLite(liveries[3 - i], 0.45); pj.position.set(hx + 2, 0, hz); pj.rotation.y = -Math.PI / 2; scene.add(pj);
    addSign('HANGAR ' + (i + 1), '#0f1720', '#ffb547', hx - 15.6, 8.6, hz, 9, 1.4, -Math.PI / 2, true);
  }
  // control tower radar + red beacon
  { const radar = new T.Group(); box(radar, 4, 1.2, 0.3, M(0xf2f2f2), 0, 0, 0); box(radar, 0.3, 1.4, 0.3, M(0x777777), 0, -0.9, 0); radar.position.set(tx + 22, 37, tz - 60); scene.add(radar); AIR.radar = radar;
    const b = new T.Mesh(new T.SphereGeometry(0.35, 8, 6), new T.MeshBasicMaterial({ color: 0xff2020 })); b.position.set(tx + 22, 38.4, tz - 60); scene.add(b); AIR.beacon = b; }
  // windsock
  { const p = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 7, 6), M(0xdddddd)); p.position.set(RWX - 34, 3.5, 20); scene.add(p); const s = new T.Mesh(new T.ConeGeometry(0.6, 3, 10, 1, true), new T.MeshStandardMaterial({ color: 0xff7a1a, side: T.DoubleSide })); s.rotation.z = Math.PI / 2; s.position.set(RWX - 32.5, 6.8, 20); scene.add(s); }
  // runway centre lights, approach lights and green / red threshold bars (one mesh each)
  { const lw = new T.MeshBasicMaterial({ color: 0xfff6dc }), lg = new T.MeshBasicMaterial({ color: 0x3dff6a }), lr = new T.MeshBasicMaterial({ color: 0xff3030 }); const grp = new T.Group();
    const [za, zb] = ap.runway, z0 = Math.min(za, zb), z1 = Math.max(za, zb);
    for (let z = z0 + 10; z < z1; z += 15) box(grp, 0.35, 0.12, 0.6, lw, RWX, 0.08, z, false);
    for (let k = 1; k <= 8; k++) for (let i = -2; i <= 2; i++) { box(grp, 0.5, 0.3, 0.5, lw, RWX + i * 2.2, 0.4, z1 + k * 15, false); box(grp, 0.5, 0.3, 0.5, lw, RWX + i * 2.2, 0.4, z0 - k * 15, false); }
    for (let i = -10; i <= 10; i++) { box(grp, 0.6, 0.2, 0.6, lg, RWX + i * 2.2, 0.1, z1 - 1, false); box(grp, 0.6, 0.2, 0.6, lr, RWX + i * 2.2, 0.1, z0 + 1, false); }
    mergeCarParts(grp); scene.add(grp); }
  // car park behind the terminal
  { const px = tx + 34, pz = tz + 20; if (walkable(px, pz)) {
      flatBox(34, 70, new T.MeshStandardMaterial({ map: runwayTex, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }), px, 0.035, pz);
      for (let k = 0; k < 12; k++) flatBox(0.2, 5, paintW, px - 15 + k * 2.8, 0.05, pz + 30);
      for (let k = 0; k < 6; k++) { const v = createVehicle(pick(['sedan', 'suv', 'taxi', 'sedan', 'van']), pick(TRAFFIC_COLORS), px - 13 + k * 5.6, pz + 30, 0, 'parked'); v.driverMesh.visible = false; }
    } }
  // a passenger jet lands and takes off again every few minutes (only scenery — it never hits anything)
  { const j = makeJetLite(0x8e44ad); j.visible = false; scene.add(j); AIR.ai = { g: j, t: 30 + Math.random() * 30 }; }
}
function updateAirport(dt) {
  if (AIR.radar) AIR.radar.rotation.y += dt * 1.6;
  if (AIR.beacon) AIR.beacon.visible = (performance.now() / 600 | 0) % 2 === 0;
  const near = dist2(P.pos.x, P.pos.z, RWX, -150) < 900 * 900; if (!near) { if (AIR.ai) AIR.ai.g.visible = false; return; }
  const tg = AIR.tug; if (tg) {
    const a = tg.path[tg.seg], b = tg.path[(tg.seg + 1) % tg.path.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); tg.t += (6 * dt) / L;
    if (tg.t >= 1) { tg.t = 0; tg.seg = (tg.seg + 1) % tg.path.length; }
    tg.g.position.set(a[0] + (b[0] - a[0]) * tg.t, 0.3, a[1] + (b[1] - a[1]) * tg.t); tg.g.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]);
  }
  const ai = AIR.ai; if (!ai) return;
  const home = PLANES && PLANES.city; const runwayBusy = flying || (home && home.state !== 'parked');
  ai.t -= dt;
  if (ai.t > 0 || (runwayBusy && !ai.on)) { ai.g.visible = false; return; }
  if (!ai.on) { ai.on = true; ai.s = 0; tone(70, 2.5, 0.08, 'sawtooth'); }
  // 0..1 over 80 s: final approach from the north → touchdown → roll → take-off → climb out to the south
  ai.s += dt / 80; const s = ai.s; const [za, zb] = AIRPORTS.city.runway; const zN = Math.max(za, zb), zS = Math.min(za, zb);
  let z, alt;
  if (s < 0.4) { const k = s / 0.4; z = zN + 3200 * (1 - k); alt = 190 * (1 - k); }
  else if (s < 0.55) { const k = (s - 0.4) / 0.15; z = zN - 20 - (zN - zS) * 0.55 * (1 - (1 - k) * (1 - k)); alt = 0; }
  else if (s < 0.65) { const k = (s - 0.55) / 0.1; z = zN - 20 - (zN - zS) * 0.55 - (zN - zS) * 0.4 * k * k; alt = 0; }
  else { const k = (s - 0.65) / 0.35; z = zS + 25 - 4000 * k; alt = 300 * k * k + 40 * k; }
  const pz = ai.g.position.z, pa = ai.g.position.y; ai.g.visible = true; ai.g.position.set(RWX, alt, z);
  const slope = (alt - pa) / Math.max(0.01, Math.abs(z - pz)); ai.g.rotation.set(-clamp(slope, -0.25, 0.3) * 0.8, Math.PI, 0, 'YXZ');
  if (s >= 1) { ai.on = false; ai.t = 120 + Math.random() * 60; ai.g.visible = false; }
}

map2Rects.push({ x: RWX - 24, z: -4760, w: 48, d: 460, c: '#34373c' }, { x: AP_VER.tx - 11, z: AP_VER.tz - 45, w: 22, d: 90, c: '#7b8fa3' });
{ const mx = mapC.getContext('2d'); const put = (x, z, w, d, c) => { mx.fillStyle = c; mx.fillRect(x - MAP.minX, z - MAP.minZ, w, d); }; put(RWX - 24, -440, 48, 480, '#34373c'); put(RWX + 24, -230, 60, 160, '#3d4148'); put(AP_CITY.tx - 11, AP_CITY.tz - 45, 22, 90, '#7b8fa3'); put(AP_CITY.tx + 12, AIRPORTS.city.desk.z - 7, node(0) - ROAD / 2 - (AP_CITY.tx + 12), 14, '#c9ced4'); }
// access road from the city's west edge to the terminal
flatBox(node(0) - ROAD / 2 - (AP_CITY.tx + 12), 14, V_ROAD, (node(0) - ROAD / 2 + AP_CITY.tx + 12) / 2, 0.03, AIRPORTS.city.desk.z);

/* --- the airliner (one per airport) --- */
function makeAirliner() {
  const g = new T.Group(); const white = new T.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.35, metalness: 0.3, side: T.DoubleSide }), stripe = M(0xffb547), dark = M(0x2a2f36, { metalness: 0.6 });
  const L = 34, R = 2.4, CY = 3.4;
  const body = new T.Mesh(new T.CylinderGeometry(R, R, L, 24, 1, true), white); body.rotation.x = Math.PI / 2; body.position.y = CY; body.castShadow = true; g.add(body);
  const nose = new T.Mesh(new T.SphereGeometry(R, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), white); nose.rotation.x = Math.PI / 2; nose.scale.set(1, 1.6, 1); nose.position.set(0, CY, L / 2); g.add(nose);
  const tail = new T.Mesh(new T.ConeGeometry(R, 7, 24, 1, true), white); tail.rotation.x = -Math.PI / 2; tail.position.set(0, CY + 0.6, -L / 2 - 3.4); g.add(tail);
  const band = new T.Mesh(new T.CylinderGeometry(R + 0.02, R + 0.02, L, 24, 1, true, Math.PI * 0.42, Math.PI * 0.16), stripe); band.rotation.x = Math.PI / 2; band.position.y = CY; g.add(band);
  const band2 = band.clone(); band2.rotation.z = Math.PI; g.add(band2);
  for (const s of [-1, 1]) {
    const wing = new T.Mesh(new T.BoxGeometry(14, 0.35, 5), white); wing.position.set(s * 8.5, CY - 1.2, 1); wing.rotation.y = s * -0.35; wing.castShadow = true; g.add(wing);
    const eng = new T.Mesh(new T.CylinderGeometry(0.9, 0.9, 3.4, 14), dark); eng.rotation.x = Math.PI / 2; eng.position.set(s * 6, CY - 2.1, 2.2); g.add(eng);
    const hs = new T.Mesh(new T.BoxGeometry(5.5, 0.25, 2.2), white); hs.position.set(s * 3, CY + 0.6, -L / 2 - 4.5); g.add(hs);
    for (let w = 0; w < 13; w++) { const win = new T.Mesh(new T.PlaneGeometry(0.5, 0.65), new T.MeshBasicMaterial({ color: 0x1a2a3a, side: T.DoubleSide })); win.position.set(s * (R + 0.01), CY + 0.6, -12 + w * 2); win.rotation.y = s * Math.PI / 2; g.add(win); }
  }
  const fin = new T.Mesh(new T.BoxGeometry(0.35, 6, 4.5), stripe); fin.position.set(0, CY + 3.6, -L / 2 - 4.2); fin.rotation.x = -0.35; g.add(fin);
  for (const [gx, gz] of [[0, 13], [-2.6, -1], [2.6, -1]]) { const leg = new T.Mesh(new T.CylinderGeometry(0.12, 0.12, 1.2, 6), dark); leg.position.set(gx, 0.9, gz); g.add(leg); const wh = new T.Mesh(WHEEL_GEO, tireMat); wh.position.set(gx, 0.38, gz); g.add(wh); }
  // cabin inside the fuselage
  const floorY = CY - 1.0;
  const floor = new T.Mesh(new T.BoxGeometry(3.9, 0.12, 27), M(0x30353d)); floor.position.set(0, floorY - 0.06, -0.5); g.add(floor);
  const carpet = new T.Mesh(new T.BoxGeometry(0.9, 0.02, 26), M(0x7a1f2b)); carpet.position.set(0, floorY + 0.01, -0.5); g.add(carpet);
  const seatM = M(0x2b4c7e, { roughness: 0.8 }); const seats = [];
  for (let r = 0; r < 10; r++) for (const sx of [-1.45, -0.95, 0.95, 1.45]) {
    const z = 9 - r * 2.0; const seat = new T.Mesh(new T.BoxGeometry(0.46, 0.45, 0.5), seatM); seat.position.set(sx, floorY + 0.25, z); g.add(seat);
    const back = new T.Mesh(new T.BoxGeometry(0.46, 0.92, 0.12), seatM); back.position.set(sx, floorY + 0.83, z - 0.25); g.add(back);
    const spot = { x: sx, z: z + 0.02, box: null }; seats.push(spot);
    if ((r * 4 + (sx > 0 ? 2 : 0) + (sx === -0.95 || sx === 1.45 ? 1 : 0)) % 3 === 0) { // passengers
      const p = new T.Group(); box(p, 0.4, 0.5, 0.26, M(pick(SHIRTS)), 0, 0, 0, false); box(p, 0.22, 0.24, 0.22, M(pick([0xc08559, 0xe2ae8b, 0x8a5a3c, 0xf1c9a5])), 0, 0.38, 0, false); p.position.set(sx, floorY + 0.75, z + 0.02); g.add(p); spot.box = p;
    }
  }
  const bins = M(0xe6e9ed);
  for (const s of [-1, 1]) { const b = new T.Mesh(new T.BoxGeometry(0.8, 0.5, 24), bins); b.position.set(s * 1.55, CY + 1.3, -0.5); g.add(b); }
  const lights = new T.Mesh(new T.BoxGeometry(0.3, 0.05, 24), new T.MeshBasicMaterial({ color: 0xfff4dc })); lights.position.set(0, CY + 2.0, -0.5); g.add(lights);
  const galley = new T.Mesh(new T.BoxGeometry(3.6, 2.2, 0.8), M(0xbfc6ce, { metalness: 0.5 })); galley.position.set(0, floorY + 1.1, -13.2); g.add(galley);
  const door = new T.Mesh(new T.PlaneGeometry(1.0, 1.9), M(0xc9cfd6)); door.position.set(R + 0.02, floorY + 1, 11.5); door.rotation.y = Math.PI / 2; g.add(door);
  const lamp = new T.PointLight(0xfff1d6, 0, 26, 1.6); lamp.position.set(0, CY + 1.6, 0); g.add(lamp);
  g.userData = { floorY, lamp, seats };
  return g;
}
function planeLocal(pl, lx, lz) { const c = Math.cos(pl.yaw), s = Math.sin(pl.yaw); return [pl.x + lx * c + lz * s, pl.z - lx * s + lz * c]; }
const PLANES = {};
for (const id of ['city', 'ver']) {
  const ap = AIRPORTS[id]; const g = makeAirliner(); scene.add(g);
  PLANES[id] = { home: id, ap, g, state: 'parked', s: 0, speed: 0, alt: 0, from: ap, to: AIRPORTS[ap.to], t: 0, returnT: 0, x: ap.park.x, z: ap.park.z, yaw: Math.PI, atHome: true };
  const pl = PLANES[id]; g.position.set(pl.x, 0, pl.z); g.rotation.y = pl.yaw;
  pl.gateMarker = makeMarker(0x4fb3ff); const [gmx, gmz] = planeLocal(pl, 4.5, 11.5); setMarker(pl.gateMarker, gmx, gmz, 0.5);
}
let ticket = null, flying = null; // flying = the plane you are in
const CABIN = { isPlane: true, pub: true, id: 'plane', name: 'DSAT AIR · FLIGHT', hw: 1.85, hd: 12.5, ox: 0, oz: 0, floorY: 0, exit: [0, 0] };
function syncCabin(pl) {
  const [cx, cz] = planeLocal(pl, 0, -0.5); CABIN.ox = cx; CABIN.oz = cz; CABIN.floorY = pl.alt + pl.g.userData.floorY;
  CABIN.exit = planeLocal(pl, 1.6, 11.5);
}
/* sitting in the cabin: you and the other passengers use the real seats */
const _sv = new T.Vector3();
function sitPose(model, yaw, scale) {
  const B = bonesOf(model); model.position.y = -0.47 / (scale || 1); if (!B.LeftUpLeg) return;
  const sy = Math.sin(yaw), cy = Math.cos(yaw), D = (fw, rt, up) => new T.Vector3(sy * fw - cy * rt, up, cy * fw + sy * rt).normalize();
  aimBone(B.LeftUpLeg, D(1, -0.1, -0.05)); aimBone(B.LeftLeg, D(0.12, -0.02, -1)); aimBone(B.RightUpLeg, D(1, 0.1, -0.05)); aimBone(B.RightLeg, D(0.12, 0.02, -1));
  aimBone(B.LeftArm, D(0.3, -0.25, -0.9)); aimBone(B.LeftForeArm, D(1, 0.1, -0.45)); aimBone(B.RightArm, D(0.3, 0.25, -0.9)); aimBone(B.RightForeArm, D(1, -0.1, -0.45));
}
function beltOn(pl) { return pl.state !== 'arrived' && !(pl.state === 'air' && (pl.touch - pl.z) * pl.dirT > 3000); }
function sitInPlane(pl, seat) {
  const h = P.human; P.seat = seat; P.crouch = false; P.crouchK = 0; P.vy = 0; P.onGround = true; P.sprinting = false;
  if (h.userData.model && !h.userData.seatPose) {
    h.userData.seatPose = true; const old = h.userData.pose, who = P;
    h.userData.pose = (model, dt) => { if (old) old(model, dt); const on = flying || rail && rail.riding; if (who.seat && on) sitPose(model, on.yaw, h.scale.y); };
  }
  camYaw = pl.yaw + Math.PI + 0.5 * -Math.sign(seat.x); camPitch = 0.16;
}
function standInPlane(pl) {
  const s = P.seat, h = P.human; if (!s) return; P.seat = null; if (h.userData.model) h.userData.model.position.y = 0;
  const [x, z] = planeLocal(pl, 0, s.z); P.pos.set(x, 0, z); P.y = CABIN.floorY; P.vy = 0; P.face = pl.yaw; h.rotation.set(0, pl.yaw, 0); camYaw = pl.yaw; camPitch = 0.12;
}
function placeSeated(pl) {
  const s = P.seat, h = P.human; pl.g.updateMatrixWorld(); pl.g.localToWorld(_sv.set(s.x, pl.g.userData.floorY, s.z));
  P.pos.set(_sv.x, 0, _sv.z); P.y = _sv.y; P.vy = 0; P.face = pl.yaw;
  if (!h.userData.model) { seatHuman(h); _sv.y -= 0.45; }
  h.rotation.order = 'YXZ'; h.position.copy(_sv); h.rotation.set(-(pl.pitch || 0), pl.yaw, 0);
}
// real people in the seats; one is added per frame so boarding does not stutter
function seatPassengers(pl) {
  const s = pl.g.userData.seats.find((q) => q.box && !q.man); if (!s) return;
  const female = Math.random() < 0.45, h = makeHuman({ skin: pick(SKINS), shirt: pick(SHIRTS), pants: pick(PANTS), hair: pick(HAIRS), shoes: 0x111111, hairStyle: female ? 'long' : 'short', beard: false });
  h.position.set(s.x, pl.g.userData.floorY - (h.userData.model ? 0 : 0.45), s.z); if (h.userData.model) h.userData.pose = (m) => sitPose(m, pl.yaw, h.scale.y); else seatHuman(h);
  pl.g.add(h); s.man = h; s.box.visible = false;
}
function clearPassengers(pl) { for (const s of pl.g.userData.seats) if (s.man) { pl.g.remove(s.man); s.man = null; s.box.visible = true; } }
const planeVeil = document.createElement('div'); planeVeil.id = 'planeVeil'; planeVeil.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity .45s;z-index:12'; document.body.appendChild(planeVeil);
// the quick flight: you sit in the cabin for a few seconds, the screen fades, and you stand outside the airport of the other country
function quickFlight(pl, dt) {
  if (keys.Space && pl.quick > 0.6) { pl.quick = 0; toast('Poori flight dekho · hawa mein E se uth sakte ho', 3); return; }
  const before = pl.quick; pl.quick -= dt;
  if (before > 0.6 && pl.quick <= 0.6) { planeVeil.style.opacity = 1; sfx.whoosh(); }
  if (pl.quick > 0) return;
  pl.quick = 0; const to = pl.to, z = to.desk.z; pl.state = 'arrived'; pl.x = RWX; pl.z = z; pl.yaw = Math.PI; pl.alt = 0; pl.speed = 0; pl.pitch = 0; syncCabin(pl); CABIN.yaw = pl.yaw; leavePlane();
  let x = -466; for (const q of [-466, -462, -458, -454, -450]) if (!pointBlocked(q, 1, z)) { x = q; break; }
  P.pos.set(x, 0, z); P.y = groundY(x, z); P.vy = 0; P.face = camYaw = Math.PI / 2; camPitch = 0.12; P.human.position.set(x, P.y, z); P.human.rotation.set(0, P.face, 0);
  setTimeout(() => { planeVeil.style.opacity = 0; }, 350);
}
function boardPlane(pl) {
  if (wanted > 0) { toast('Lose the cops before you fly'); return; }
  if (!ticket || ticket.from !== pl.home) { toast('Buy a ticket at the terminal desk first (green marker)'); return; }
  pl.from = AIRPORTS[pl.home]; pl.to = AIRPORTS[ticket.to]; ticket = null; flying = pl; pl.state = 'boarding'; pl.t = 2.5; pl.atHome = false; pl.quick = 8.5; // a short look at the cabin, then straight to the other airport
  if (P.car) exitVehicle(true);
  syncCabin(pl); curHouse = CABIN; planeFloor = CABIN; CABIN.name = 'FLIGHT TO ' + regionName(pl.to.id);
  sitInPlane(pl, pl.g.userData.seats.find((s) => !s.box && s.x === -0.95 && s.z < 8)); placeSeated(pl);
  pl.g.userData.lamp.intensity = 1.6;
  banner('WELCOME ABOARD', 'Flight to ' + regionName(pl.to.id) + ' · seat belt laga lo', '#4fb3ff', 3);
}
function leavePlane() {
  const pl = flying; if (!pl) return;
  if (pl.state !== 'arrived') { toast('The door stays locked until we land'); return; }
  standInPlane(pl); clearPassengers(pl);
  curHouse = null; planeFloor = null; flying = null; pl.g.userData.lamp.intensity = 0;
  const [ex, ez] = planeLocal(pl, 4.5, 11.5); P.pos.set(ex, 0, ez); P.y = 0; P.vy = 0; P.face = pl.yaw + Math.PI / 2; camYaw = P.face;
  pl.returnT = 25;
  banner('WELCOME TO ' + regionName(pl.to.id), pl.to.id === 'city' ? 'Back in Los Azules' : 'Explore ' + regionName(pl.to.id) + ' · the terminal sells tickets to every country', '#5fdc7a', 3);
}
function parkHome(pl) {
  const ap = AIRPORTS[pl.home]; pl.state = 'parked'; pl.atHome = true; pl.x = ap.park.x; pl.z = ap.park.z; pl.yaw = Math.PI; pl.alt = 0; pl.speed = 0; pl.pitch = 0; pl.from = ap; pl.to = null;
  const [gx, gz] = planeLocal(pl, 4.5, 11.5); setMarker(pl.gateMarker, gx, gz, 0.5);
}
function planRoute(pl) {
  const from = pl.from, to = pl.to;
  const toMid = (to.runway[0] + to.runway[1]) / 2, dir = Math.sign(toMid - pl.z) || -1;
  const fMin = Math.min(...from.runway), fMax = Math.max(...from.runway), tMin = Math.min(...to.runway), tMax = Math.max(...to.runway);
  const ahead = dir < 0 ? pl.z - fMin : fMax - pl.z;
  pl.rollZ = ahead >= 380 ? clamp(pl.z, fMin + 8, fMax - 8) : (dir < 0 ? fMax - 8 : fMin + 8);
  pl.dirT = dir; pl.touch = dir < 0 ? tMax - 15 : tMin + 15;
  pl.total = Math.abs(pl.touch - pl.rollZ); pl.cruise = clamp(pl.total / 45, 110, 420); pl.announced = false;
  pl.state = 'taxi';
}
function updatePlanes(dt) {
  for (const id in PLANES) {
    const pl = PLANES[id];
    pl.gateMarker.visible = pl.state === 'parked' && pl.atHome !== false;
    if (pl.gateMarker.visible) pl.gateMarker.userData.arrow.rotation.y += dt * 2;
    if (pl.state === 'arrived' && flying !== pl) { pl.returnT -= dt; if (pl.returnT <= 0 && dist2(P.pos.x, P.pos.z, pl.x, pl.z) > 400 * 400) parkHome(pl); }
    if (pl.state === 'boarding') { pl.t -= dt; if (pl.t <= 0) { planRoute(pl); toast('Captain: "We are taxiing to the runway."', 3); } }
    else if (pl.state === 'taxi') {
      const dx = RWX - pl.x, dz = pl.rollZ - pl.z, d = Math.hypot(dx, dz);
      if (d < 1) { pl.x = RWX; pl.z = pl.rollZ; pl.yaw = pl.dirT < 0 ? Math.PI : 0; pl.state = 'roll'; pl.speed = 0; tone(300, 0.6, 0.15); toast('Captain: "Cabin crew, prepare for take-off."', 3); }
      else { const st = Math.min(d, 12 * dt); pl.x += (dx / d) * st; pl.z += (dz / d) * st; pl.yaw += angDiff(pl.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 2); }
    }
    else if (pl.state === 'roll' || pl.state === 'air' || pl.state === 'landing') {
      const dir = pl.dirT, rem = (pl.touch - pl.z) * dir;
      if (pl.state === 'roll') { pl.speed = Math.min(80, pl.speed + 9 * dt); if (pl.speed >= 75) { pl.state = 'air'; toast('We are airborne ✈', 2); } }
      else if (pl.state === 'air') {
        const tgt = Math.min(pl.cruise, 72 + Math.max(0, rem) * 0.05); pl.speed += (tgt - pl.speed) * Math.min(1, dt * (rem < 6000 ? 1.5 : 0.5));
        const tgtAlt = rem < 3000 ? 210 * Math.max(0, rem) / 3000 : 210; pl.alt += clamp(tgtAlt - pl.alt, -20 * dt, 11 * dt);
        if (rem < 3000 && !pl.announced) { pl.announced = true; toast('Captain: "We are starting our descent into ' + regionName(pl.to.id) + '."', 4); }
        if (rem <= 0) { pl.state = 'landing'; pl.alt = 0; pl.speed = Math.min(pl.speed, 85); pl.brake = pl.speed * pl.speed / (2 * 380); toast('Touchdown!', 2); shake = 0.4; }
      } else { pl.speed = Math.max(0, pl.speed - (pl.brake || 6.5) * dt); if (pl.speed <= 0) { pl.state = 'arrived'; if (flying === pl) { syncCabin(pl); standInPlane(pl); } banner('WE HAVE LANDED', 'Walk to the door (front, right side) and press E', '#5fdc7a', 3); } }
      pl.z += dir * pl.speed * dt; pl.x = RWX; pl.yaw = dir < 0 ? Math.PI : 0;
      const climb = pl.state === 'air' ? (pl.alt < 205 && rem > 3000 ? 0.09 : rem < 3000 ? -0.05 : 0) : 0;
      pl.pitch = (pl.pitch || 0) + (climb - (pl.pitch || 0)) * Math.min(1, dt * 1.5);
    }
    if (flying === pl && pl.quick > 0) quickFlight(pl, dt);
    pl.g.position.set(pl.x, pl.alt, pl.z); pl.g.rotation.set(-(pl.pitch || 0), pl.yaw, 0, 'YXZ');
    if (flying === pl) {
      const ox = CABIN.ox, oz = CABIN.oz, dyaw = pl.yaw - (CABIN.yaw == null ? pl.yaw : CABIN.yaw); syncCabin(pl); CABIN.yaw = pl.yaw; seatPassengers(pl);
      if (!P.seat && beltOn(pl)) { toast('Seat belt sign on · you sit down', 2.5); sitInPlane(pl, freeSeat(pl)); }
      if (P.seat) { camYaw += dyaw; placeSeated(pl); }
      else {
        P.pos.x += CABIN.ox - ox; P.pos.z += CABIN.oz - oz;
        if (P.y < CABIN.floorY) { P.y = CABIN.floorY; P.vy = Math.max(0, P.vy); }
        const lz = (P.pos.z - pl.z) * Math.cos(pl.yaw); P.human.position.set(P.pos.x, P.y + Math.sin(pl.pitch || 0) * lz, P.pos.z); // keep the feet on the moving floor
      }
      if (pl.state === 'roll' || pl.state === 'air' || pl.state === 'landing') { const rem = Math.max(0, (pl.touch - pl.z) * pl.dirT); const prog = clamp(1 - rem / Math.max(1, pl.total), 0, 1); showPromptOnce('✈ ' + regionName(pl.to.id) + ' · ' + Math.round(prog * 100) + '% · ALT ' + Math.round(pl.alt) + ' m · ' + Math.round(pl.speed * 3.6) + ' km/h · ' + (!P.seat ? 'E by a seat: sit · snacks at the back' : beltOn(pl) ? 'seat belt on' : 'E: get up')); }
      else if (pl.state === 'taxi') showPromptOnce(pl.quick > 0 ? '✈ ' + regionName(pl.to.id) + ' ja rahe hain… · Space: poori flight dekho' : '✈ Taxiing to the runway · seat belt on');
      else if (pl.state === 'boarding') showPromptOnce(pl.quick > 0 ? '✈ ' + regionName(pl.to.id) + ' ja rahe hain… · Space: poori flight dekho' : '✈ Boarding · seat belt on');
      if (P.weapon !== 'fist' && fireHeld) { fireHeld = false; toast('No weapons on the plane!'); }
    }
  }
}
function showPromptOnce(t) { if (!promptText) showPrompt(t); }
function freeSeat(pl) {
  let best = null, bd = Infinity;
  for (const s of pl.g.userData.seats) { if (s.box) continue; const [x, z] = planeLocal(pl, s.x, s.z), d = dist2(x, z, P.pos.x, P.pos.z); if (d < bd) { bd = d; best = s; } }
  return best;
}
function planeInteract() {
  if (!flying) return false;
  if (P.seat) { if (beltOn(flying)) toast('Seat belt sign is on. You can get up once we are in the air'); else standInPlane(flying); return true; }
  const pl = flying; const [gx, gz] = planeLocal(pl, 0, -12.6);
  if (pl.state === 'arrived') if (dist2(P.pos.x, P.pos.z, CABIN.exit[0], CABIN.exit[1]) < 3.2 * 3.2) { leavePlane(); return true; }
  if (dist2(P.pos.x, P.pos.z, gx, gz) < 2.6 * 2.6) { if (P.money >= 10) { addMoney(-10); P.health = Math.min(100, P.health + 25); toast('🥤 Snack and a drink · +25 health · -$10'); } else toast('Not enough cash'); return true; }
  const s = freeSeat(pl), [qx, qz] = planeLocal(pl, s.x, s.z);
  if (pl.state !== 'arrived' && dist2(P.pos.x, P.pos.z, qx, qz) < 2.4 * 2.4) { sitInPlane(pl, s); return true; }
  if (dist2(P.pos.x, P.pos.z, CABIN.exit[0], CABIN.exit[1]) < 3.2 * 3.2) { leavePlane(); return true; }
  toast('Door: front right · Snacks: back of the cabin'); return true;
}
function nearGate() { for (const id in PLANES) { const pl = PLANES[id]; if (pl.state === 'parked' && dist2(P.pos.x, P.pos.z, pl.gateMarker.position.x, pl.gateMarker.position.z) < 4.5 * 4.5) return pl; } return null; }
for (const id in AIRPORTS) { const ap = AIRPORTS[id]; const m = makeMarker(0x2ecc71); m.position.set(ap.desk.x, 0, ap.desk.z); m.visible = true; SHOPS.push({ id: 'air', ap, name: ap.name + ' · TICKETS', x: ap.desk.x, z: ap.desk.z, m, color: '#2ecc71' }); }
function renderAirDesk(s) {
  const ap = s.ap, pl = PLANES[ap.id];
  if (ticket && ticket.from === ap.id) { shopRow('🎫 TICKET TO ' + regionName(ticket.to), 'Walk to the blue gate marker by the plane and press E to board', 0, () => {}, 'READY'); return; }
  for (const id in AIRPORTS) {
    if (id === ap.id) continue; const dest = AIRPORTS[id];
    const km = Math.abs((dest.runway[0] + dest.runway[1]) / 2 - (ap.runway[0] + ap.runway[1]) / 2) / 1000, price = 300 + Math.round(km) * 120;
    shopRow('✈ ' + regionName(id), 'About ' + Math.max(1, Math.round(km / 5)) + ' min in the air · ' + km.toFixed(1) + ' km', price, () => { ticket = { from: ap.id, to: id }; toast('Ticket to ' + regionName(id) + ' — go to the blue gate marker next to the plane'); }, pl && pl.state === 'parked' && pl.atHome !== false ? '' : 'PLANE NOT READY');
  }
}

/* ================= gangs ================= */
const GANGS = [
  { id: 'vipers', name: 'VIPER KINGS', color: '#9b59b6', look: { tint: 0.75, visor: 0xf1c40f, shirt: 0x6a1b9a, pants: 0x1a1a1a, shoes: 0x111111 }, blocks: [[0, 3], [0, 4], [1, 4]], members: [], hostile: 0, warnT: 0, gunT: 0, taken: false, respawnT: 0 },
  { id: 'lions', name: 'IRON LIONS', color: '#e74c3c', look: { tint: 0.75, visor: 0x111111, shirt: 0xc0392b, pants: 0x222222, shoes: 0x111111 }, blocks: [[6, 6], [7, 6], [6, 7]], members: [], hostile: 0, warnT: 0, gunT: 0, taken: false, respawnT: 0 },
];
let gangSave = {}; try { gangSave = JSON.parse(localStorage.getItem('dsatcity_gangs') || '{}') || {}; } catch (e) { gangSave = {}; }
for (const g of GANGS) {
  g.taken = !!gangSave[g.id];
  const xs = g.blocks.map(([i]) => i), zs = g.blocks.map(([, j]) => j);
  g.rect = { x0: blockMin(Math.min(...xs)) - ROAD / 2, x1: blockMin(Math.max(...xs)) + BLOCK + ROAD / 2, z0: blockMin(Math.min(...zs)) - ROAD / 2, z1: blockMin(Math.max(...zs)) + BLOCK + ROAD / 2 };
  g.posts = []; for (const [i, j] of g.blocks) g.posts.push([blockMin(i) + 3, blockMin(j) + 3], [blockMin(i) + BLOCK - 3, blockMin(j) + BLOCK - 3]);
}
const inTurf = (g, x, z) => x > g.rect.x0 && x < g.rect.x1 && z > g.rect.z0 && z < g.rect.z1;
function spawnGang(g) {
  g.members = g.members.filter((p) => peds.includes(p) && p.state !== 'down');
  for (let k = g.members.length; k < g.posts.length; k++) {
    const [x, z] = g.posts[k]; const h = makeHuman(Object.assign({}, g.look, { skin: pick(SKINS), cap: g.look.shirt, beard: Math.random() < 0.6, hairStyle: Math.random() < 0.25 ? 'bald' : 'short' }));
    const p = { isPed: true, gang: g, h, bx: 0, bz: 0, t: 0, dir: 1, speed: 0, state: 'post', timer: 0, pos: new T.Vector3(x, groundY(x, z), z), home: { x, z }, vel: new T.Vector3(), phase: Math.random() * 6, female: false, name: pick(['Rocco', 'Kash', 'Zed', 'Bruno', 'Tariq', 'Vince', 'Omar', 'Dex']) + ' (' + g.name + ')' };
    h.position.copy(p.pos); h.rotation.y = Math.random() * 6; scene.add(h); h.traverse((o) => (o.userData.entity = p)); peds.push(p); g.members.push(p); shootDirty = true; wantWork(p, pick(['armed', 'armed', 'guard', 'talk', 'phone']));
  }
}
function onGangHit(p, byPlayer) { if (p.gang && p.gang.temp) return; if (p.gang && byPlayer && !p.gang.taken) { if (p.gang.hostile <= 0) toast('⚠ ' + p.gang.name + ' are coming for you!', 3); p.gang.hostile = 60; } }
function updateGangs(dt) {
  if (!started || flying) return;
  const ref = P.car ? P.car.pos : P.pos;
  for (const g of GANGS) {
    if (g.taken) continue;
    const here = inTurf(g, ref.x, ref.z);
    const far = dist2(ref.x, ref.z, (g.rect.x0 + g.rect.x1) / 2, (g.rect.z0 + g.rect.z1) / 2) > 260 * 260;
    const alive = g.members.filter((p) => peds.includes(p) && p.state !== 'down');
    if (g.hostile <= 0 && alive.length < g.posts.length) { g.respawnT -= dt; if (g.respawnT <= 0 && far) { spawnGang(g); g.respawnT = 40; } }
    // walking around their turf with a gun out is asking for trouble
    if (here && !P.car && P.weapon !== 'fist' && g.hostile <= 0) {
      g.warnT += dt; if (g.warnT > 0.1 && g.warnT < 0.2) toast('You are in ' + g.name + ' turf · put your gun away (X) or they will attack', 3.5);
      if (g.warnT > 7) { g.hostile = 45; toast('⚠ ' + g.name + ' open fire!', 3); }
    } else if (!here) g.warnT = 0;
    if (g.hostile > 0 && !here) g.hostile -= dt;
    if (!g.temp && g.hostile > 0 && g.members.length && !alive.length) {
      g.taken = true; g.hostile = 0; gangSave[g.id] = 1; try { localStorage.setItem('dsatcity_gangs', JSON.stringify(gangSave)); } catch (e) { /* ignore */ }
      addMoney(5000); banner('TURF TAKEN', g.name + ' are gone · +$5,000', '#5fdc7a', 3.5); sfx.pickup(); continue;
    }
    for (const p of alive) {
      if (p.state !== 'post') continue;
      const dx = ref.x - p.pos.x, dz = ref.z - p.pos.z, d = Math.hypot(dx, dz);
      if (g.hostile > 0 && d < 70) {
        p.h.rotation.y = Math.atan2(dx, dz);
        if (d > 13) { const ox = p.pos.x, oz = p.pos.z; p.pos.x += (dx / d) * 3.4 * dt; p.pos.z += (dz / d) * 3.4 * dt; collideCircle(p.pos, 0.35); if (!walkable(p.pos.x, p.pos.z)) { p.pos.x = ox; p.pos.z = oz; } p.phase += dt * 8; animateHuman(p.h, p.phase, 0.55, true); }
        else animateHuman(p.h, 0, 0, true);
        p.shootT = (p.shootT || Math.random() * 1.5) - dt;
        if (p.shootT <= 0 && d < 40) {
          p.shootT = 1.1 + Math.random() * 0.8;
          const from = new T.Vector3(p.pos.x, p.pos.y + 1.4, p.pos.z), to = new T.Vector3(ref.x + rand(-1, 1), (P.car ? ref.y : P.y) + 1.2, ref.z + rand(-1, 1));
          tracer(from, to, 0xffc080); sfx.gun(clamp(1 - d / 60, 0.1, 0.5));
          if (Math.random() < 0.32) { if (P.car) { damageVehicle(P.car, 3, false); } else hurtPlayer(rand(4, 7)); }
        }
      } else if (dist2(p.pos.x, p.pos.z, p.home.x, p.home.z) > 2) {
        const hx = p.home.x - p.pos.x, hz = p.home.z - p.pos.z, hd = Math.hypot(hx, hz); p.pos.x += (hx / hd) * 1.6 * dt; p.pos.z += (hz / hd) * 1.6 * dt; p.h.rotation.y = Math.atan2(hx, hz); p.phase += dt * 5; animateHuman(p.h, p.phase, 0.5);
      } else animateHuman(p.h, 0, 0);
    }
  }
}
function drawTurfs(ctx, toXY, scale) {
  for (const g of GANGS) {
    const [x0, y0] = toXY(g.rect.x0, g.rect.z0), [x1, y1] = toXY(g.rect.x1, g.rect.z1);
    ctx.save(); ctx.globalAlpha = g.taken ? 0.18 : 0.28; ctx.fillStyle = g.taken ? '#5fdc7a' : g.color; ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0)); ctx.restore();
    void scale;
  }
}
// Verdantia locals: shoppers at the market (girls blue/white/pink, boys orange/purple/red)
for (const [x, z] of VER.locals) {
  const female = Math.random() < 0.5;
  const h = makeHuman({ skin: pick(SKINS), shirt: female ? pick([0x2e86de, 0xf4f6f8, 0xff6fae]) : pick([0xff7a1a, 0x8e44ad, 0xc0392b]), pants: pick(PANTS), hair: pick(HAIRS), shoes: 0x111111, hairStyle: female ? 'long' : 'short' });
  const p = { isPed: true, local: true, h, bx: 0, bz: 0, t: 0, dir: 1, speed: 0, state: 'post', timer: 0, pos: new T.Vector3(x, 0, z), vel: new T.Vector3(), phase: 0, female, name: female ? pick(['Lucia', 'Ines', 'Sofia', 'Marta']) : pick(['Mateo', 'Joao', 'Rafael', 'Tomas']) };
  h.position.copy(p.pos); h.rotation.y = Math.PI; scene.add(h); h.traverse((o) => (o.userData.entity = p)); peds.push(p);
}
/* map of Verdantia */
const MAP2 = { minX: R2.x0, minZ: R2.z0, w: R2.x1 - R2.x0, h: R2.z1 - R2.z0 };
const mapC2 = makeCanvas(MAP2.w, MAP2.h);
{
  const x = mapC2.getContext('2d'); x.fillStyle = '#2f4430'; x.fillRect(0, 0, MAP2.w, MAP2.h);
  x.fillStyle = '#d6c08a'; x.fillRect(MAP2.w - 70, 0, 70, MAP2.h);
  for (const r of map2Rects) { x.fillStyle = r.c; x.fillRect(r.x - MAP2.minX, r.z - MAP2.minZ, r.w, r.d); }
}
const curMap = () => { const r = typeof regionAt === 'function' ? regionAt(P.pos.x, P.pos.z) : null; return r && r.map ? r.map : { m: MAP, c: mapC }; };

for (const g of GANGS) if (!g.taken) spawnGang(g);

/* ================= skills: driving, shooting, stamina ================= */
const SK = { drive: 0, shoot: 0, stamina: 0 };
const SK_NAMES = { drive: 'DRIVING', shoot: 'SHOOTING', stamina: 'STAMINA' };
function skillGain(k, n) {
  const before = Math.floor(SK[k] / 10); SK[k] = Math.min(100, SK[k] + n);
  if (Math.floor(SK[k] / 10) > before) toast('⬆ ' + SK_NAMES[k] + ' skill ' + Math.floor(SK[k]) + ' / 100', 2.5);
}
let skillSaveT = 15;
function updateSkills(dt) {
  if (P.car && Math.abs(fwdSpeed(P.car)) > 15) skillGain('drive', dt * 0.05);
  if (!P.car && !P.ride && !P.heli && (keys.ShiftLeft || keys.ShiftRight || runLock) && (keys.KeyW || keys.KeyA || keys.KeyS || keys.KeyD)) skillGain('stamina', dt * 0.06);
  skillSaveT -= dt; if (skillSaveT <= 0) { skillSaveT = 15; saveAll(); }
}

/* ================= full save: character, place, weapons, cars, skills ================= */
const SAVE2 = 'dsatcity_save2';
function saveAll() {
  if (!started || flying) return;
  try {
    const chars = {};
    for (const k in players) { const o = players[k]; const ref = o.car ? o.car.pos : o.ride ? o.ride.pos : o.pos; chars[k] = { x: +ref.x.toFixed(1), z: +ref.z.toFixed(1), ammo: Object.fromEntries(Object.entries(o.ammo).filter(([, n]) => n !== Infinity)), weapon: o.weapon, health: Math.round(o.health) }; }
    const cars = vehicles.filter((v) => v.bought && v.alive).slice(0, 12).map((v) => ({ kind: v.kind, color: v.colorHex | 0, x: +v.pos.x.toFixed(1), z: +v.pos.z.toFixed(1), h: +v.heading.toFixed(2), mods: v.mods || null }));
    localStorage.setItem(SAVE2, JSON.stringify({ cur: P.key, chars, cars, skills: SK, house: !!curHouse }));
  } catch (e) { /* storage blocked */ }
}
function loadAll() {
  let s = null; try { s = JSON.parse(localStorage.getItem(SAVE2) || 'null'); } catch (e) { s = null; }
  if (!s) return;
  if (s.skills) for (const k in SK) if (typeof s.skills[k] === 'number') SK[k] = clamp(s.skills[k], 0, 100);
  if (s.chars) for (const k in players) {
    const c = s.chars[k], o = players[k]; if (!c) continue;
    if (Number.isFinite(c.x) && Number.isFinite(c.z) && canGo(c.x, c.z) && !pointBlocked(c.x, 1, c.z)) { o.pos.set(c.x, 0, c.z); o.y = groundY(c.x, c.z); o.human.position.set(c.x, o.y, c.z); }
    if (c.ammo) for (const w in c.ammo) if (WEAPONS[w] && Number.isFinite(c.ammo[w])) o.ammo[w] = clamp(c.ammo[w], 0, 9999);
    if (Number.isFinite(c.health)) o.health = clamp(c.health, 30, 100);
  }
  if (Array.isArray(s.cars)) for (const c of s.cars) {
    if (!KINDS[c.kind] || !Number.isFinite(c.x) || !Number.isFinite(c.z)) continue;
    const v = createVehicle(c.kind, c.color | 0, c.x, c.z, +c.h || 0, 'parked'); v.bought = true; v.driverMesh.visible = false;
    if (c.mods && typeof c.mods === 'object') v.mods = { engine: clamp(c.mods.engine | 0, 0, 3), nos: clamp(c.mods.nos | 0, 0, 2), armor: clamp(c.mods.armor | 0, 0, 3) };
  }
  if (s.cur && players[s.cur]) { chosen = s.cur; document.querySelectorAll('.char').forEach((b) => b.classList.toggle('selected', b.dataset.k === s.cur)); }
}
addEventListener('beforeunload', saveAll);

/* ================= side jobs: taxi driver + parcel delivery ================= */
function roadSpot(near, minD, maxD) {
  for (let t = 0; t < 60; t++) {
    const vertical = Math.random() < 0.5, i = (Math.random() * (N + 1)) | 0, j = (Math.random() * N) | 0;
    const x = vertical ? node(i) + ROAD / 2 - 2.2 : blockMin(j) + 30, z = vertical ? blockMin(j) + 30 : node(i) + ROAD / 2 - 2.2;
    const d = Math.hypot(x - near.x, z - near.z); if (d >= minD && d <= maxD) return { x, z };
  }
  return { x: node(4), z: node(4) };
}
function startJob(id) {
  if (curHouse) exitHouse();
  if (id === 'taxijob') {
    if (!P.car || P.car.kind !== 'taxi') { if (P.car) exitVehicle(true); spawnCheatCar('taxi', 0xf5c518); enterVehicle(vehicles[vehicles.length - 1]); }
    gameMode = { type: 'taxijob', car: P.car, phase: 'pickup', fares: 0, earned: 0, t: 0, spot: null, pax: null };
    nextFare(gameMode); banner('TAXI DRIVER', 'Pick up passengers (yellow marker) and drive them home', '#f5c518', 2.6);
  } else {
    if (!P.car || P.car.kind !== 'bike') { if (P.car) exitVehicle(true); spawnCheatCar('bike', 0xff7a1a); enterVehicle(vehicles[vehicles.length - 1]); }
    gameMode = { type: 'delivery', car: P.car, done: 0, total: 6, earned: 0, t: 0, spot: null };
    nextParcel(gameMode); banner('DELIVERY RUN', 'Deliver 6 parcels before the timer runs out', '#ff7a1a', 2.6);
  }
  $('modeCard').hidden = false; gpsCache = null;
}
function nextFare(m) {
  const ref = P.car.pos; m.phase = 'pickup'; m.spot = roadSpot(ref, 60, 220); m.t = 60;
  setMarker(objMarker, m.spot.x, m.spot.z, 0.5); objMarker.visible = true; gpsCache = null;
  if (m.paxMesh) { m.car.group.remove(m.paxMesh); m.paxMesh = null; }
}
function nextParcel(m) {
  const ref = P.car.pos; m.spot = roadSpot(ref, 90, 260); m.t = 18 + Math.hypot(m.spot.x - ref.x, m.spot.z - ref.z) / 11;
  setMarker(objMarker, m.spot.x, m.spot.z, 0.5); objMarker.visible = true; gpsCache = null;
}
function endJob(msg, good) {
  const m = gameMode; if (!m) return;
  if (m.paxMesh && m.car) m.car.group.remove(m.paxMesh);
  gameMode = null; $('modeCard').hidden = true; if (!mission) objMarker.visible = false; gpsCache = null;
  banner(good ? 'SHIFT OVER' : 'JOB ENDED', msg, good ? '#5fdc7a' : '#ffb547', 3); saveAll();
}
function updateJob(m, dt) {
  if (P.car !== m.car || !m.car.alive) { endJob('You left the vehicle · earned ' + fmtMoney(m.earned), m.earned > 0); return; }
  m.t -= dt; const v = m.car, sp = Math.abs(fwdSpeed(v)), d = Math.hypot(v.pos.x - m.spot.x, v.pos.z - m.spot.z);
  const tt = Math.max(0, m.t); $('modeTimer').textContent = Math.floor(tt / 60) + ':' + String(Math.floor(tt % 60)).padStart(2, '0');
  if (m.type === 'taxijob') {
    $('modeTitle').textContent = 'TAXI · ' + m.fares + ' fares · ' + fmtMoney(m.earned);
    $('modeText').textContent = m.phase === 'pickup' ? 'Drive to the passenger and stop next to them' : 'Take the passenger to the marker · fare grows with speed';
    if (d < 8 && sp < 3) {
      if (m.phase === 'pickup') {
        m.phase = 'drop'; const pm = new T.Group(); box(pm, 0.42, 0.45, 0.26, M(pick(SHIRTS)), 0, 0, 0, false); box(pm, 0.22, 0.24, 0.22, M(pick([0xc08559, 0xe2ae8b, 0x8a5a3c, 0xf1c9a5])), 0, 0.36, 0, false);
        pm.position.copy(v.driverMesh.position); pm.position.x = -Math.abs(pm.position.x); pm.position.z -= 1.0; v.group.add(pm); m.paxMesh = pm;
        m.from = { x: v.pos.x, z: v.pos.z }; m.spot = roadSpot(v.pos, 150, 420); m.t = 20 + Math.hypot(m.spot.x - v.pos.x, m.spot.z - v.pos.z) / 10; m.limit = m.t;
        setMarker(objMarker, m.spot.x, m.spot.z, 0.5); gpsCache = null; toast('Passenger: "' + pick(['Downtown please, quick!', 'To my office, thanks.', 'Take me home, long day…', 'Follow that road, I am late!']) + '"', 3);
      } else {
        const dist = Math.hypot(m.spot.x - m.from.x, m.spot.z - m.from.z); const fare = Math.round(25 + dist * 0.25 + Math.max(0, m.t) * 3);
        m.fares++; m.earned += fare; addMoney(fare); tone(880, 0.1, 0.2); tone(1320, 0.12, 0.2); banner('FARE PAID', '+' + fmtMoney(fare) + (m.t > m.limit * 0.4 ? ' · fast ride tip!' : ''), '#f5c518', 2);
        nextFare(m);
      }
    }
    if (m.t <= 0) { if (m.phase === 'drop') { toast('The passenger got out angry — too slow'); nextFare(m); } else nextFare(m); }
  } else {
    $('modeTitle').textContent = 'DELIVERY · ' + m.done + ' / ' + m.total; $('modeText').textContent = 'Ride to the marker before the time runs out';
    if (d < 7) {
      m.done++; const pay = Math.round(120 + Math.max(0, m.t) * 6); m.earned += pay; addMoney(pay); tone(880, 0.1, 0.2); banner('DELIVERED', '+' + fmtMoney(pay), '#ff7a1a', 1.6);
      if (m.done >= m.total) { addMoney(1000); m.earned += 1000; endJob('All parcels delivered · bonus $1,000 · total ' + fmtMoney(m.earned), true); return; }
      nextParcel(m);
    }
    if (m.t <= 0) endJob('Too slow · ' + m.done + ' parcels · earned ' + fmtMoney(m.earned), m.done > 0);
  }
}
function statsHtml() {
  const bar = (n) => '<span class="st-bar"><i style="width:' + Math.round(n) + '%"></i></span>';
  let turfs = 0; for (const g of GANGS) if (g.taken) turfs++;
  return '<div class="ph-stats"><b>' + P.def.name + '</b>' +
    '<div>Driving ' + bar(SK.drive) + Math.floor(SK.drive) + '</div><div>Shooting ' + bar(SK.shoot) + Math.floor(SK.shoot) + '</div><div>Stamina ' + bar(SK.stamina) + Math.floor(SK.stamina) + '</div>' +
    '<p>Hidden packages: ' + pkgGot.length + ' / 20<br>Stunt jumps: ' + stuntsDone + '<br>Gang turfs taken: ' + turfs + ' / ' + GANGS.length + '<br>Cash: ' + fmtMoney(P.money) + '</p>' +
    '<small>Skills grow as you play: drive fast, shoot, sprint. Higher driving = faster cars, shooting = tighter aim, stamina = faster running.</small></div>';
}

/* ================= more countries: SANDSTONE · FROSTVALE · NEON BAY (+ Verdantia) ================= */
const TOWN_DEFS = [
  { id: 'sand', name: 'SANDSTONE', zc: -9550, ground: '#d8b57a', road: 0x6b5a45, walls: [0xd9a066, 0xc98a4b, 0xe8c39e, 0xb5651d, 0xe3b778], roof: 'flat', tree: 'cactus', copLook: { shirt: 0xb59a6a, pants: 0x5d4a2e, visor: 0x3a2a1c }, gang: { name: 'DUST RIDERS', color: '#c08a3e', look: { tint: 0.75, visor: 0x111111, shirt: 0x8d6e3f, pants: 0x2b2118, shoes: 0x111111 } } },
  { id: 'frost', name: 'FROSTVALE', zc: -14550, ground: '#eef2f5', road: 0x4a5560, walls: [0x5d4037, 0x6d7b8a, 0x8d6e63, 0x455a64, 0xa1887f], roof: 'snow', tree: 'pine', copLook: { shirt: 0x1b5e20, pants: 0x1a1a1a, visor: 0x0d3b12 }, gang: { name: 'ICE WOLVES', color: '#7fd4ff', look: { tint: 0.75, visor: 0x7fd4ff, shirt: 0xe8f4fb, pants: 0x1d3557, shoes: 0x111111 } } },
  { id: 'neon', name: 'NEON BAY', zc: -19550, ground: '#22262e', road: 0x15171c, walls: [0x1b1f2a, 0x232838, 0x2a1f33, 0x16202a, 0x1f2633], roof: 'neon', tree: 'palm', copLook: { shirt: 0x111111, pants: 0x111111, visor: 0xff3ea5 }, gang: { name: 'NEON GHOSTS', color: '#3ef0ff', look: { tint: 0.8, visor: 0x3ef0ff, shirt: 0x0e1a24, pants: 0x0a0a0a, shoes: 0x3ef0ff } } },
];
const TOWNS = [];
// Verdantia is region 0 (built earlier); the others are built here
const REG = [{ id: 'ver', name: 'VERDANTIA', x0: R2.x0, x1: R2.x1, z0: R2.z0, z1: R2.z1, map: null, clinic: () => VER.clinic }];
{ const sea = new T.Mesh(new T.PlaneGeometry(5200, 15000), new T.MeshStandardMaterial({ color: 0x2a6a96, roughness: 0.25, metalness: 0.1 })); sea.rotation.x = -Math.PI / 2; sea.position.set(-400, -0.7, -12600); scene.add(sea); }
function townTree(kind, x, z) {
  if (kind === 'palm') { addPalm(x, z, 8); return; }
  const g = new T.Group(); g.position.set(x, 0, z); scene.add(g);
  if (kind === 'cactus') {
    const m = M(0x4c7a34, { roughness: 0.9 }); const c = new T.Mesh(new T.CylinderGeometry(0.45, 0.5, 4, 8), m); c.position.y = 2; g.add(c);
    for (const s of [-1, 1]) { const a = new T.Mesh(new T.CylinderGeometry(0.3, 0.3, 1.6, 8), m); a.position.set(s * 0.9, 2.4, 0); g.add(a); const b = new T.Mesh(new T.CylinderGeometry(0.3, 0.3, 0.9, 8), m); b.rotation.z = Math.PI / 2; b.position.set(s * 0.5, 1.7, 0); g.add(b); }
  } else {
    const trunk = new T.Mesh(new T.CylinderGeometry(0.25, 0.35, 2, 7), M(0x4e342e)); trunk.position.y = 1; g.add(trunk);
    for (let i = 0; i < 3; i++) { const cone = new T.Mesh(new T.ConeGeometry(2.6 - i * 0.6, 3, 9), M(0x1e4d2b, { roughness: 0.9 })); cone.position.y = 2.6 + i * 1.6; cone.castShadow = true; g.add(cone); const cap = new T.Mesh(new T.ConeGeometry(1.2 - i * 0.3, 0.8, 9), M(0xf4f8fb)); cap.position.y = 3.9 + i * 1.6; g.add(cap); }
  }
}
function placeShop(id, name, x, z, color, hex) { const m = makeMarker(hex); m.position.set(x, groundY(x, z), z); m.visible = true; shopSign(name, color, x + 5.5, z, 1); const s = { id, name, x, z, m, color }; SHOPS.push(s); return s; }
function buildTown(def) {
  const zc = def.zc, R = { id: def.id, name: def.name, x0: -1100, x1: 320, z0: zc - 450, z1: zc + 450 };
  const rects = []; const T0 = { def, R, rects, locals: [], cops: [], clinic: null, old: [], oldC: [], oldB: [] };
  const old = (o) => { T0.old.push(o); scene.add(o); return o; }; // lands.js replaces these plain shapes with the real town
  // land
  const groundTex = tex(solidTex(def.ground, 3000, def.id === 'neon' ? 0.15 : 0.25), 60, 40);
  const land = new T.Mesh(new T.PlaneGeometry(R.x1 - R.x0, R.z1 - R.z0), new T.MeshStandardMaterial({ map: groundTex, roughness: 1 })); land.rotation.x = -Math.PI / 2; land.position.set((R.x0 + R.x1) / 2, 0, zc); land.receiveShadow = true; scene.add(land);
  // airport
  const ap = { id: def.id, name: def.name + ' AIRPORT', park: { x: RWX + 40, z: zc + 40 }, dir: -1, runway: [zc + 230, zc - 230], desk: { x: RWX + 46, z: zc }, gate: { x: RWX + 6, z: zc + 220 } };
  AIRPORTS[def.id] = ap; const apB = buildAirport(ap, def.name + ' AIRPORT');
  rects.push({ x: RWX - 24, z: zc - 230, w: 48, d: 460, c: '#34373c' }, { x: apB.tx - 11, z: apB.tz - 45, w: 22, d: 90, c: '#7b8fa3' });
  // street grid 4 x 3
  const bx0 = -380, bz0 = zc - 190, B = 56, Rd = 12, nx = 4, nz = 3, W = nx * (B + Rd) + Rd, Dd = nz * (B + Rd) + Rd;
  T0.old.push(flatBox(W, Dd, new T.MeshStandardMaterial({ color: def.road, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }), bx0 + W / 2, 0.03, bz0 + Dd / 2)); rects.push({ x: bx0, z: bz0, w: W, d: Dd, c: '#9aa1a9' });
  const blockAt = (i, j) => ({ x0: bx0 + Rd + i * (B + Rd), z0: bz0 + Rd + j * (B + Rd) });
  let k = 0;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const { x0, z0 } = blockAt(i, j);
    T0.old.push(flatBox(B, B, new T.MeshStandardMaterial({ color: def.id === 'frost' ? 0xdfe6ec : def.id === 'neon' ? 0x2c313b : 0xcbb48a, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -3 }), x0 + B / 2, 0.05, z0 + B / 2));
    rects.push({ x: x0, z: z0, w: B, d: B, c: '#4a525c' });
    if (i === 1 && j === 1) { // market
      for (let s = 0; s < 6; s++) { const sx = x0 + 10 + (s % 3) * 16, sz = z0 + 14 + ((s / 3) | 0) * 26;
        const stall = new T.Mesh(new T.BoxGeometry(6, 1, 3), M(0x8d6e63)); stall.position.set(sx, 0.6, sz); old(stall); addCollider(sx, sz, 6, 3, 1.1);
        const canopy = new T.Mesh(new T.BoxGeometry(7, 0.2, 4), M(def.walls[s % def.walls.length] | 0x202020)); canopy.position.set(sx, 3, sz); old(canopy);
        T0.locals.push([sx, sz + 3.2, pick(['fruit seller', 'tea stall', 'spice trader', 'shopkeeper', 'bread seller', 'tailor'])]); }
      continue;
    }
    if (i === 3 && j === 0) { // hotel tower
      const h = def.id === 'neon' ? 48 : 22; const hm = new T.Mesh(new T.BoxGeometry(40, h, 28), M(def.id === 'neon' ? 0x101826 : 0xf1ece4, { roughness: 0.5, metalness: def.id === 'neon' ? 0.6 : 0.1 })); hm.position.set(x0 + B / 2, h / 2 + 0.05, z0 + B / 2 + 6); hm.castShadow = hm.receiveShadow = true; old(hm); blockers.push(hm); T0.oldB.push(hm);
      addCollider(x0 + B / 2, z0 + B / 2 + 6, 40, 28, h); rects.push({ x: x0 + B / 2 - 20, z: z0 + B / 2 - 8, w: 40, d: 28, c: '#d9c9a8' });
      T0.old.push(addSign('HOTEL ' + def.name, '#111418', '#ffd27a', x0 + B / 2, Math.min(h - 3, 14), z0 + B / 2 - 8.1, 18, 2.4, Math.PI, true));
      T0.hotelDoor = [x0 + B / 2, z0 + B / 2 - 10.5, Math.PI]; continue;
    }
    if (i === 0 && j === 2) { // clinic + police post side by side
      addBuilding(x0 + 15, z0 + B / 2 + 6, 24, 26, 9, 4); addSign('+ CLINIC', '#ffffff', '#d62828', x0 + 15, 7.5, z0 + B / 2 - 7.1, 9, 1.8, Math.PI, true); T0.clinic = { x: x0 + 15, z: z0 + 4 };
      addBuilding(x0 + B - 14, z0 + B / 2 + 6, 22, 26, 8, 2); addSign('POLICE', '#1f4fa8', '#ffffff', x0 + B - 14, 6.5, z0 + B / 2 - 7.1, 9, 1.8, Math.PI, true); T0.station = { x: x0 + B - 14, z: z0 + 4 };
      rects.push({ x: x0 + 3, z: z0 + 19, w: 24, d: 26, c: '#e8e8e8' }, { x: x0 + B - 25, z: z0 + 19, w: 22, d: 26, c: '#1f4fa8' });
      continue;
    }
    // themed houses / towers
    for (let q = 0; q < 4; q++) {
      const cx = x0 + 14 + (q % 2) * 28, cz = z0 + 14 + ((q / 2) | 0) * 28;
      const h = def.roof === 'neon' ? 22 + ((k * 13 + q * 7) % 40) : 6 + ((k * 7 + q * 3) % 8);
      const col = def.walls[(k + q) % def.walls.length];
      const m = new T.Mesh(new T.BoxGeometry(20, h, 20), M(col, { roughness: def.roof === 'neon' ? 0.35 : 0.85, metalness: def.roof === 'neon' ? 0.5 : 0 })); m.position.set(cx, h / 2 + 0.05, cz); m.castShadow = m.receiveShadow = true; old(m); blockers.push(m); T0.oldB.push(m);
      if (def.roof === 'snow') { const r = new T.Mesh(new T.ConeGeometry(15, 4.5, 4), M(0xf6f9fb)); r.rotation.y = Math.PI / 4; r.position.set(cx, h + 2.25, cz); r.castShadow = true; old(r); }
      else if (def.roof === 'flat') { const r = new T.Mesh(new T.BoxGeometry(21, 0.6, 21), M(0xb08350)); r.position.set(cx, h + 0.3, cz); old(r); }
      else { for (const yy of [h * 0.33, h * 0.66, h - 0.6]) { const strip = new T.Mesh(new T.BoxGeometry(20.3, 0.35, 20.3), new T.MeshBasicMaterial({ color: (k + q) % 2 ? 0xff3ea5 : 0x3ef0ff })); strip.position.set(cx, yy, cz); old(strip); } }
      for (const [wx, wz, ry] of [[0, 10.05, 0], [0, -10.05, Math.PI], [10.05, 0, Math.PI / 2], [-10.05, 0, -Math.PI / 2]]) for (let w = -1; w <= 1; w++) {
        const lit = def.roof === 'neon'; const win = new T.Mesh(new T.PlaneGeometry(2, 2.2), lit ? new T.MeshBasicMaterial({ color: 0xffe2a8 }) : M(0x24384d, { metalness: 0.6, roughness: 0.2 }));
        win.position.set(cx + wx + (wz ? w * 5 : 0), Math.min(h - 1.5, 3.2), cz + wz + (wx ? w * 5 : 0)); win.rotation.y = ry; old(win);
      }
      addCollider(cx, cz, 20, 20, h); T0.oldC.push(colliders[colliders.length - 1]); rects.push({ x: cx - 10, z: cz - 10, w: 20, d: 20, c: '#' + col.toString(16).padStart(6, '0') });
    }
    k++;
  }
  // trees
  if (!window.DSAT_LANDS) for (let x = bx0; x < bx0 + W; x += 30) { townTree(def.tree, x, bz0 - 8); townTree(def.tree, x, bz0 + Dd + 8); }
  if (!window.DSAT_LANDS) for (let z = R.z0 + 60; z < R.z1 - 60; z += 40) townTree(def.tree, R.x1 - 40, z);
  T0.old.push(addSign('WELCOME TO ' + def.name, '#111418', '#ffd27a', bx0 - 10, 7, bz0 + Dd / 2, 20, 2.6, -Math.PI / 2, true));
  // shops
  const g1 = blockAt(2, 2), g2 = blockAt(2, 0), g3 = blockAt(0, 0);
  placeShop('guns', 'ARMS · ' + def.name, g1.x0 - 3.6, g1.z0 + 30, '#ff4d4d', 0xff4d4d);
  placeShop('repair', 'REPAIR · ' + def.name, g2.x0 - 3.6, g2.z0 + 30, '#5fdc7a', 0x5fdc7a);
  placeShop('show', 'CARS · ' + def.name, g3.x0 - 3.6, g3.z0 + 30, '#4fb3ff', 0x4fb3ff);
  // cars to borrow
  createVehicle('sedan', def.walls[0], bx0 + 6, bz0 + 30, 0, 'parked'); createVehicle(def.id === 'frost' ? 'suv' : 'sport', def.walls[2], bx0 + 74, bz0 + 6, Math.PI / 2, 'parked'); createVehicle('bike', 0xe63232, bx0 + 142, bz0 + 74, 0, 'parked');
  // gang turf: the block in the south-east corner
  const gb = blockAt(3, 2);
  const gang = { id: 'g_' + def.id, name: def.gang.name, color: def.gang.color, look: def.gang.look, members: [], hostile: 0, warnT: 0, gunT: 0, taken: !!gangSave['g_' + def.id], respawnT: 0,
    rect: { x0: gb.x0 - Rd / 2, x1: gb.x0 + B + Rd / 2, z0: gb.z0 - Rd / 2, z1: gb.z0 + B + Rd / 2 }, posts: [[gb.x0 + 3, gb.z0 + 3], [gb.x0 + B - 3, gb.z0 + 3], [gb.x0 + 3, gb.z0 + B - 3], [gb.x0 + B - 3, gb.z0 + B - 3], [gb.x0 + B / 2, gb.z0 - 2]] };
  GANGS.push(gang); if (!gang.taken) spawnGang(gang);
  T0.R = R; T0.ap = ap; REG.push({ id: def.id, name: def.name, x0: R.x0, x1: R.x1, z0: R.z0, z1: R.z1, map: null, clinic: () => T0.clinic, town: T0 });
  // map canvas
  const c = makeCanvas(R.x1 - R.x0, R.z1 - R.z0), x = c.getContext('2d'); x.fillStyle = def.ground; x.fillRect(0, 0, c.width, c.height);
  for (const r of rects) { x.fillStyle = r.c; x.fillRect(r.x - R.x0, r.z - R.z0, r.w, r.d); }
  REG[REG.length - 1].map = { m: { minX: R.x0, minZ: R.z0, w: R.x1 - R.x0, h: R.z1 - R.z0 }, c };
  TOWNS.push(T0); return T0;
}
for (const d of TOWN_DEFS) buildTown(d);
REG[0].map = { m: MAP2, c: mapC2 };
const regionAt = (x, z) => REG.find((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) || null;

/* --- flights between every airport (real time, the plane taxis, takes off, flies and lands) --- */
for (const id of Object.keys(AIRPORTS)) if (!PLANES[id]) {
  const ap = AIRPORTS[id]; const g = makeAirliner(); scene.add(g);
  const pl = { home: id, ap, g, state: 'parked', s: 0, speed: 0, alt: 0, from: ap, to: null, t: 0, returnT: 0, x: ap.park.x, z: ap.park.z, yaw: Math.PI };
  PLANES[id] = pl; g.position.set(pl.x, 0, pl.z); g.rotation.y = pl.yaw;
  pl.gateMarker = makeMarker(0x4fb3ff); const [gx, gz] = planeLocal(pl, 4.5, 11.5); setMarker(pl.gateMarker, gx, gz, 0.5);
}
for (const id in AIRPORTS) if (id !== 'city' && id !== 'ver') { const ap = AIRPORTS[id]; const m = makeMarker(0x2ecc71); m.position.set(ap.desk.x, 0, ap.desk.z); m.visible = true; SHOPS.push({ id: 'air', ap, name: ap.name + ' · TICKETS', x: ap.desk.x, z: ap.desk.z, m, color: '#2ecc71' }); }
const regionName = (id) => (id === 'city' ? 'LOS AZULES' : (AIRPORTS[id].name || id).replace(' AIRPORT', '').replace(' INTERNATIONAL', ''));

/* --- town police on foot: chase you when you are wanted inside their town --- */
for (const tw of TOWNS) {
  const posts = [[tw.station.x - 4, tw.station.z], [tw.station.x + 4, tw.station.z], [tw.R.x0 + 720, tw.def.zc - 200], [tw.R.x0 + 900, tw.def.zc + 160]];
  for (const [x, z] of posts) {
    const h = makeHuman(Object.assign({ tint: 0.7, skin: pick(SKINS), hair: 0x111111, shoes: 0x0e0e0e, cop: true }, tw.def.copLook));
    const p = { isPed: true, local: true, townCop: tw, h, bx: 0, bz: 0, t: 0, dir: 1, speed: 0, state: 'post', timer: 0, pos: new T.Vector3(x, 0, z), home: { x, z }, vel: new T.Vector3(), phase: 0, female: false, name: 'Officer (' + tw.def.name + ' Police)' };
    h.position.copy(p.pos); scene.add(h); h.traverse((o) => (o.userData.entity = p)); peds.push(p); tw.cops.push(p);
  }
  for (const [x, z, job] of tw.locals) {
    const female = Math.random() < 0.5;
    const h = makeHuman({ skin: pick(SKINS), shirt: female ? pick([0x2e86de, 0xf4f6f8, 0xff6fae]) : pick([0xff7a1a, 0x8e44ad, 0xc0392b]), pants: pick(PANTS), hair: pick(HAIRS), shoes: 0x111111, hairStyle: female ? 'long' : 'short' });
    const p = { isPed: true, local: true, h, bx: 0, bz: 0, t: 0, dir: 1, speed: 0, state: 'post', timer: 0, pos: new T.Vector3(x, 0, z), vel: new T.Vector3(), phase: 0, female, name: (female ? pick(['Amal', 'Lina', 'Noor', 'Sara']) : pick(['Karim', 'Yusuf', 'Adam', 'Hadi'])) + ' (' + job + ')' };
    h.position.copy(p.pos); h.rotation.y = Math.PI; scene.add(h); h.traverse((o) => (o.userData.entity = p)); peds.push(p); wantWork(p, pick(['counter', 'counter', 'talk', 'phone']));
  }
}
function townWanted(dt) {
  // lose the town cops (stay 70 m away from all of them for 15 s) to clear the stars
  let near = Infinity; for (const tw of TOWNS) for (const p of tw.cops) if (peds.includes(p) && p.state === 'post') near = Math.min(near, Math.hypot(p.pos.x - P.pos.x, p.pos.z - P.pos.z));
  if (near > 70) { evadeT += dt; if (evadeT > 15) { clearWanted(); toast('You lost the police'); } } else evadeT = 0;
}
function updateTownCops(dt) {
  const reg = regionAt(P.pos.x, P.pos.z), ref = P.car ? P.car.pos : P.pos;
  for (const tw of TOWNS) for (const p of tw.cops) {
    if (!peds.includes(p) || p.state !== 'post') continue;
    const active = wanted > 0 && reg && reg.town === tw && !curHouse;
    const dx = ref.x - p.pos.x, dz = ref.z - p.pos.z, d = Math.hypot(dx, dz);
    if (active && d < 90) {
      p.h.rotation.y = Math.atan2(dx, dz);
      if (d > 10) { const ox = p.pos.x, oz = p.pos.z; p.pos.x += (dx / d) * 4.2 * dt; p.pos.z += (dz / d) * 4.2 * dt; collideCircle(p.pos, 0.35); if (!walkable(p.pos.x, p.pos.z)) { p.pos.x = ox; p.pos.z = oz; } p.phase += dt * 9; animateHuman(p.h, p.phase, 0.7, true); }
      else { animateHuman(p.h, 0, 0, true); if (!P.car && wanted <= 2 && Math.random() < dt * 0.4) playerDown('CUFFED'); }
      p.shootT = (p.shootT || 1 + Math.random()) - dt;
      if (p.shootT <= 0 && d < 45 && wanted >= 2) { p.shootT = 1.3 + Math.random(); tracer(new T.Vector3(p.pos.x, p.pos.y + 1.4, p.pos.z), new T.Vector3(ref.x + rand(-1, 1), (P.car ? ref.y : P.y) + 1.2, ref.z + rand(-1, 1)), 0xffc080); sfx.gun(0.3); if (Math.random() < 0.3) { if (P.car) damageVehicle(P.car, 3, false); else hurtPlayer(rand(4, 7)); } }
    } else if (dist2(p.pos.x, p.pos.z, p.home.x, p.home.z) > 2) { const hx = p.home.x - p.pos.x, hz = p.home.z - p.pos.z, hd = Math.hypot(hx, hz); p.pos.x += (hx / hd) * 1.6 * dt; p.pos.z += (hz / hd) * 1.6 * dt; p.h.rotation.y = Math.atan2(hx, hz); p.phase += dt * 5; animateHuman(p.h, p.phase, 0.5); }
  }
  // outside Los Azules the wanted level cools down once the local cops lose you
  if (reg && wanted > 0) { evadeT = (evadeT || 0) + dt; }
}

/* ================= hotels: register a character, wake up here after going down ================= */
let hotelReg = {}; try { hotelReg = JSON.parse(localStorage.getItem('dsatcity_hotels') || '{}') || {}; } catch (e) { hotelReg = {}; }
const HOTELS = [];
function makeInterior(def) {
  const idx = HOUSES.length; const [dx, dz, face] = def.door;
  const h = { pub: true, hotel: def.hotel, id: def.id, name: def.name, out: [dx, dz], outFace: face, ox: 2600 + idx * 60, oz: 0, objs: [], items: [] };
  const { ox, oz } = h;
  box(scene, 22, 0.2, 16, M(0x7a5c43, { roughness: 0.6 }), ox, -0.1, oz);
  const wm = M(def.wall, { roughness: 0.85 });
  box(scene, 22.6, 4.8, 0.3, wm, ox, 2.4, oz - 8); box(scene, 22.6, 4.8, 0.3, wm, ox, 2.4, oz + 8); box(scene, 0.3, 4.8, 16, wm, ox - 11, 2.4, oz); box(scene, 0.3, 4.8, 16, wm, ox + 11, 2.4, oz);
  box(scene, 22.6, 0.2, 16.6, M(0xf3efe7), ox, 4.8, oz);
  for (const [cx, cz, w, d] of [[ox, oz - 8, 22.6, 0.3], [ox, oz + 8, 22.6, 0.3], [ox - 11, oz, 0.3, 16], [ox + 11, oz, 0.3, 16]]) addCollider(cx, cz, w, d, 5);
  box(scene, 7, 1.1, 1.2, M(0x3e2723, { roughness: 0.5 }), ox, 0.55, oz - 4); addCollider(ox, oz - 4, 7, 1.2, 1.1);   // reception desk
  box(scene, 7.4, 0.08, 1.5, M(0xd7ccc8), ox, 1.14, oz - 4, false);
  addSign(def.name, '#111418', '#ffd27a', ox, 3.4, oz - 7.8, 9, 1.4, 0, true);
  for (const [t, x, z, r] of [['sofa', -7, 3, 1], ['sofa', 7, 3, 3], ['plant', -10, -7, 0], ['plant', 10, -7, 0], ['rug', 0, 2, 0], ['lamp', -9.5, 6.5, 0], ['table', 0, 2.5, 0]]) spawnItem(h, { t, x, z, r });
  h.exit = [ox, oz + 6.6];
  h.inMarker = makeMarker(0x5fdc7a); setMarker(h.inMarker, ox, oz + 6.6, 0.45);
  h.marker = makeMarker(0xffd27a); setMarker(h.marker, dx, dz, 0.5);
  HOUSES.push(h); HOTELS.push(h);
  const desk = { id: 'hotel', hotel: h, name: def.name + ' · RECEPTION', x: ox, z: oz - 2.6, m: makeMarker(0xffd27a), color: '#ffd27a' }; desk.m.position.set(ox, 0, oz - 2.6); desk.m.visible = true; desk.m.scale.setScalar(0.4); SHOPS.push(desk);
  h.desk = desk; return h;
}
{
  // Los Azules: the GRAND DSAT HOTEL on block (4,6)
  const hx = blockMin(4) + 30, hz = blockMin(6) - 1.5; shopSign('GRAND DSAT HOTEL', '#ffd27a', hx, hz - 4, -1);
  makeInterior({ id: 'hotel_city', hotel: 'city', name: 'GRAND DSAT HOTEL', door: [hx, hz, Math.PI], wall: 0xe8dcc8 });
  for (const tw of TOWNS) makeInterior({ id: 'hotel_' + tw.def.id, hotel: tw.def.id, name: 'HOTEL ' + tw.def.name, door: tw.hotelDoor, wall: tw.def.id === 'neon' ? 0x2a2f3a : tw.def.id === 'frost' ? 0xd7e3ea : 0xe9d6b5 });
}
const receptionists = [];
function updateHotels() {
  const inHotel = curHouse && curHouse.hotel;
  if (inHotel && !receptionists.length) { const h = curHouse; const p = spawnWarden({ x: h.ox, z: h.oz - 5.2, face: 0 }); p.name = pick(['Sana', 'Imran', 'Maria', 'Faisal']) + ' (receptionist)'; wantWork(p, 'counter'); p.h.traverse((o) => { if (o.isMesh && o.material && o.material.color) { /* keep uniform look */ } }); receptionists.push(p); }
  else if (!inHotel && receptionists.length) { for (const p of receptionists) if (peds.includes(p)) removePed(p); receptionists.length = 0; }
}
function townLabels() {
  const r = regionAt(P.pos.x, P.pos.z); const tw = r && r.town; if (!tw) return [];
  const z = tw.def.zc; return [[tw.def.name + ' AIRPORT', RWX + 40, z], ['MARKET', -230, z - 40], ['HOTEL', tw.hotelDoor[0], tw.hotelDoor[1] - 20], ['CLINIC · POLICE', tw.station.x - 20, tw.station.z - 20], [tw.def.gang.name, -40, z + 120]];
}
function renderHotelDesk(s) {
  const h = s.hotel, cur = hotelReg[P.key];
  const curName = cur ? (HOTELS.find((x) => x.id === cur) || {}).name : null;
  if (cur === h.id) shopRow('✅ ' + P.def.name + ' IS REGISTERED HERE', 'When ' + cap(P.def.name) + ' goes down, they wake up at this hotel', 0, () => {}, 'REGISTERED');
  else shopRow('🛎 REGISTER ' + P.def.name, (curName ? 'Moves the registration from ' + curName + ' · ' : '') + 'Respawn here instead of the hospital', 200, () => { hotelReg[P.key] = h.id; try { localStorage.setItem('dsatcity_hotels', JSON.stringify(hotelReg)); } catch (e) { /* ignore */ } toast(cap(P.def.name) + ' is registered at ' + h.name); });
  shopRow('🛏 REST IN A ROOM', 'Full health and skip a few hours', 80, () => { P.health = 100; gameMin = (gameMin + 240) % 1440; toast('You feel rested'); });
}

/* --- people at work around Los Azules (they stand at their job spot; the model has no work animations) --- */
{
  const JOBS = [['street vendor', blockMin(2) + 2, blockMin(2) + 30], ['newspaper seller', blockMin(4) + 30, blockMin(4) + 2], ['builder', blockMin(4) + 58, blockMin(3) + 30], ['builder', blockMin(4) + 30, blockMin(3) + 58], ['security guard', blockMin(5) + 2, blockMin(5) + 2], ['flower seller', blockMin(2) + 58, blockMin(5) + 30], ['traffic sweeper', blockMin(3) + 30, blockMin(1) + 2], ['ice-cream seller', node(3), HALF + 20], ['fisherman', PIER.x + 3, PIER.z1 - 8], ['taxi dispatcher', blockMin(5) + 30, blockMin(4) + 58]];
  for (const [job, x, z] of JOBS) {
    const look = job === 'builder' ? { shirt: 0xff7a1a, visor: 0xf1c40f, pants: 0x34495e } : job === 'security guard' ? { shirt: 0x1d1d1d, visor: 0x111111, pants: 0x1d1d1d } : { shirt: pick([0xff7a1a, 0x8e44ad, 0xc0392b]), pants: pick(PANTS) };
    const h = makeHuman(Object.assign({ tint: 0.65, skin: pick(SKINS), hair: pick(HAIRS), shoes: 0x111111 }, look));
    const p = { isPed: true, local: true, h, bx: 0, bz: 0, t: 0, dir: 1, speed: 0, state: 'post', timer: 0, pos: new T.Vector3(x, groundY(x, z), z), vel: new T.Vector3(), phase: 0, female: false, name: pick(['Bilal', 'Usman', 'Hamza', 'Kamran', 'Saad', 'Ali']) + ' (' + job + ')' };
    h.position.copy(p.pos); h.rotation.y = Math.random() * 6; scene.add(h); h.traverse((o) => (o.userData.entity = p)); peds.push(p); wantWork(p, jobKind(job));
    if (job.includes('seller') || job.includes('vendor')) { const cart = new T.Mesh(new T.BoxGeometry(1.6, 1, 0.9), M(0xc0392b)); cart.position.set(x + 1.4, groundY(x, z) + 0.6, z); scene.add(cart); const um = new T.Mesh(new T.ConeGeometry(1.4, 0.6, 8), M(0xf1c40f)); um.position.set(x + 1.4, groundY(x, z) + 2.4, z); scene.add(um); }
  }
}

/* ================= DESI STREETS: chai dhabas, paan & mithai shops, fruit carts, bunting, cows & goats, landmarks ================= */
let dseed = 7331; const drnd = () => { dseed = (dseed * 16807) % 2147483647; return (dseed - 1) / 2147483646; };
const dpick = (a) => a[(drnd() * a.length) | 0];
function areaFree(x, z, hw, hd) {
  for (const b of colliders) if (b.maxX > x - hw && b.minX < x + hw && b.maxZ > z - hd && b.minZ < z + hd) return false;
  for (const s of SHOPS) if (Math.abs(s.x - x) < hw + 6 && Math.abs(s.z - z) < hd + 6) return false;
  return walkable(x, z);
}
function smallSign(text, bg, fg, w, h) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 160; const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 512, 160); g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(8, 8, 496, 144);
  g.fillStyle = fg; g.font = '700 70px Oswald, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 84);
  const tex = new T.CanvasTexture(c); tex.encoding = T.sRGBEncoding;
  return new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide, toneMapped: false }));
}
// spots along the block edges (the pavement), each facing the road
const DESI_SPOTS = [];
for (let bx = 0; bx < N; bx++) for (let bz = 0; bz < N; bz++) {
  if (SPECIAL[bx + ',' + bz]) continue;
  const x0 = blockMin(bx), z0 = blockMin(bz);
  for (const t of [20, 40]) {
    DESI_SPOTS.push({ x: x0 + t, z: z0 + 3.2, yaw: Math.PI }, { x: x0 + t, z: z0 + BLOCK - 3.2, yaw: 0 });
    DESI_SPOTS.push({ x: x0 + 3.2, z: z0 + t, yaw: -Math.PI / 2 }, { x: x0 + BLOCK - 3.2, z: z0 + t, yaw: Math.PI / 2 });
  }
}
for (let i = DESI_SPOTS.length - 1; i > 0; i--) { const j = (drnd() * (i + 1)) | 0; [DESI_SPOTS[i], DESI_SPOTS[j]] = [DESI_SPOTS[j], DESI_SPOTS[i]]; }
function takeSpot(hw, hd) {
  for (let i = 0; i < DESI_SPOTS.length; i++) { const s = DESI_SPOTS[i]; if (areaFree(s.x, s.z, hw, hd)) { DESI_SPOTS.splice(i, 1); return s; } }
  return null;
}
const DESI_MENUS = {
  chai: [['☕ Doodh patti chai', 'Garam garam chai · +15 health', 5, 15], ['🥟 Samosa (2)', 'Aloo wale, chutney ke saath · +25 health', 8, 25], ['🫓 Aloo paratha', 'Makhan ke saath · +40 health', 12, 40], ['🍛 Biryani plate', 'Full plate · full health', 25, 100]],
  paan: [['🍃 Meetha paan', 'Gulkand wala · +10 health', 5, 10], ['🌿 Saunf supari', 'Mouth freshener · +5 health', 2, 5], ['🥤 Thanda soda', 'Nimbu masala soda · +12 health', 4, 12]],
  fruit: [['🥭 Aam', 'Meetha aam · +12 health', 4, 12], ['🍌 Kele (darjan)', '+10 health', 3, 10], ['🥤 Ganne ka ras', 'Taaza ganna · +20 health', 6, 20]],
  mithai: [['🟤 Gulab jamun', 'Garam, chashni wale · +20 health', 6, 20], ['🟠 Jalebi', 'Kurkuri · +18 health', 5, 18], ['🟡 Laddoo box', '+30 health', 10, 30]],
};
const DESI_EAT_LINES = ['Wah! Mazedaar 😋', 'Shukriya bhai, phir aana!', 'Ek dum first class!', 'Paise vasool!'];
function renderDesiFood(s) {
  for (const [t, d, price, hp] of DESI_MENUS[s.menu]) shopRow(t, d, price, () => { P.health = Math.min(100, P.health + hp); toast(dpick(DESI_EAT_LINES) + ' (+' + hp + ' health)'); });
}
function desiWorker(x, z, yaw, name, shirt) {
  const h = makeHuman({ tint: 0.65, skin: pick(SKINS), hair: pick(HAIRS), shoes: 0x111111, shirt, pants: pick(PANTS) });
  const p = { isPed: true, local: true, h, bx: 0, bz: 0, t: 0, dir: 1, speed: 0, state: 'post', timer: 0, pos: new T.Vector3(x, groundY(x, z), z), vel: new T.Vector3(), phase: 0, female: false, name };
  h.position.copy(p.pos); h.rotation.y = yaw; scene.add(h); h.traverse((o) => (o.userData.entity = p)); peds.push(p); wantWork(p, jobKind(name)); return p;
}
function desiShop(menu, name, x, z) { const m = makeMarker(0xffb547); m.position.set(x, groundY(x, z), z); m.visible = true; m.scale.setScalar(0.6); const s = { id: 'food', menu, name, x, z, m, color: '#ffb547' }; SHOPS.push(s); return s; }
const DESI_PLACES = [];
function buildDhaba(sp) {
  const g = new T.Group(); g.position.set(sp.x, 0.3, sp.z); g.rotation.y = sp.yaw; scene.add(g);
  const wall = M(dpick([0xf5e6c8, 0xd9b38c, 0xb3d9c7])), tin = M(0x8a9399, { metalness: 0.6, roughness: 0.5 }), wood = M(0x7a4a24, { roughness: 0.9 });
  box(g, 4.2, 2.6, 2.4, wall, 0, 1.3, 1.2);                       // hut (back towards the block)
  { const r = box(g, 5.2, 0.08, 3.6, tin, 0, 2.75, -0.4); r.rotation.x = -0.12; }   // tin roof / awning
  for (const sx of [-2.4, 2.4]) box(g, 0.1, 2.6, 0.1, wood, sx, 1.3, -2.0, false);
  box(g, 3.0, 1.0, 0.7, wood, 0, 0.5, -0.2);                       // counter
  { const k = new T.Mesh(new T.CylinderGeometry(0.22, 0.28, 0.4, 10), M(0xc0c4c8, { metalness: 0.9, roughness: 0.25 })); k.position.set(-0.8, 1.2, -0.2); g.add(k); }
  { const f = new T.Mesh(new T.CylinderGeometry(0.35, 0.35, 0.08, 10), new T.MeshBasicMaterial({ color: 0xff6a1a })); f.position.set(-0.8, 1.02, -0.2); g.add(f); }
  for (let i = 0; i < 5; i++) { const c = new T.Mesh(new T.CylinderGeometry(0.05, 0.04, 0.1, 6), M(0xf3ead2)); c.position.set(0.2 + i * 0.18, 1.05, -0.3); g.add(c); }
  for (const sx of [-1.8, 1.8]) {                                  // charpai beds
    const cp = new T.Group(); cp.position.set(sx, 0, -3.3); cp.rotation.y = sx > 0 ? 0.3 : -0.2; g.add(cp);
    box(cp, 1.0, 0.08, 2.0, M(0xd8c79a, { roughness: 1 }), 0, 0.5, 0); for (const lx of [-0.45, 0.45]) for (const lz of [-0.9, 0.9]) box(cp, 0.08, 0.5, 0.08, wood, lx, 0.25, lz, false);
  }
  const sign = smallSign('CHAI DHABA', '#c0392b', '#ffe08a', 3.4, 1.0); sign.position.set(0, 3.25, -2.1); sign.rotation.y = Math.PI; g.add(sign);
  const wx = (lx, lz) => [sp.x + Math.cos(sp.yaw) * lx + Math.sin(sp.yaw) * lz, sp.z - Math.sin(sp.yaw) * lx + Math.cos(sp.yaw) * lz];
  const [hx, hz] = wx(0, 1.2); const side = Math.abs(Math.sin(sp.yaw)) > 0.5; addCollider(hx, hz, side ? 2.4 : 4.2, side ? 4.2 : 2.4, 2.9);
  const [cx, cz] = wx(0, 0.5); desiWorker(cx, cz, sp.yaw + Math.PI, pick(['Rafiq', 'Chotu', 'Imran', 'Pappu']) + ' (chaiwala)', 0xf3ead2);
  const [sx, sz] = wx(0, -1.6); desiShop('chai', 'CHAI DHABA', sx, sz); DESI_PLACES.push({ x: sp.x, z: sp.z, c: '#ffb547', l: 'C' });
}
function buildKiosk(sp, menu, title, bg, fg, body) {
  const g = new T.Group(); g.position.set(sp.x, 0.3, sp.z); g.rotation.y = sp.yaw; scene.add(g);
  box(g, 2.2, 2.4, 1.8, M(body), 0, 1.2, 0.5);
  box(g, 2.6, 0.12, 1.2, M(dpick([0xe67e22, 0x27ae60, 0xc0392b, 0x2980b9])), 0, 2.5, -0.6);
  for (let i = 0; i < 7; i++) box(g, 0.14, 0.5 + (i % 3) * 0.1, 0.02, M(dpick([0xe74c3c, 0xf1c40f, 0x2ecc71, 0x3498db, 0xff6fae])), -0.9 + i * 0.3, 2.1, -0.42, false); // hanging packets
  box(g, 2.0, 0.9, 0.5, M(0x6d4c2a), 0, 0.45, -0.55);
  const sign = smallSign(title, bg, fg, 2.4, 0.75); sign.position.set(0, 2.95, -0.45); sign.rotation.y = Math.PI; g.add(sign);
  const wx = (lx, lz) => [sp.x + Math.cos(sp.yaw) * lx + Math.sin(sp.yaw) * lz, sp.z - Math.sin(sp.yaw) * lx + Math.cos(sp.yaw) * lz];
  const [hx, hz] = wx(0, 0.5); addCollider(hx, hz, 2.0, 2.0, 2.6);
  const [cx, cz] = wx(0, -0.05); desiWorker(cx, cz, sp.yaw + Math.PI, pick(['Aslam', 'Shakeel', 'Babloo', 'Nadeem']) + ' (' + menu + ' wala)', pick([0x27ae60, 0xe67e22, 0x8e44ad]));
  const [sx, sz] = wx(0, -1.7); desiShop(menu, title, sx, sz); DESI_PLACES.push({ x: sp.x, z: sp.z, c: '#ffb547', l: '' });
}
function buildThela(sp) {
  const g = new T.Group(); g.position.set(sp.x, 0.3, sp.z); g.rotation.y = sp.yaw; scene.add(g);
  const wood = M(0x8d5a2b, { roughness: 0.9 });
  box(g, 2.2, 0.15, 1.1, wood, 0, 0.85, 0); box(g, 2.2, 0.25, 0.06, wood, 0, 1.0, 0.55, false); box(g, 2.2, 0.25, 0.06, wood, 0, 1.0, -0.55, false);
  for (const sx of [-0.6, 0.6]) { const w = new T.Mesh(WHEEL_GEO, tireMat); w.scale.set(0.3, 1.2, 1.2); w.position.set(0, 0.45, 0); const piv = new T.Group(); piv.position.set(0, 0, sx); piv.rotation.y = Math.PI / 2; piv.add(w); g.add(piv); }
  const fruitG = new T.SphereGeometry(0.12, 7, 5), fm = [M(0xf39c12), M(0xf1c40f), M(0xc0392b), M(0x27ae60)];
  for (let i = 0; i < 24; i++) { const f = new T.Mesh(fruitG, fm[i % 4]); f.position.set(-0.95 + (i % 8) * 0.27, 1.0 + ((i / 8) | 0) * 0.08, -0.35 + ((i / 8) | 0) * 0.35); g.add(f); }
  { const p = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 1.8, 6), M(0x444444)); p.position.set(0.9, 1.8, 0); g.add(p); }
  { const u = new T.Mesh(new T.ConeGeometry(1.4, 0.5, 8), M(dpick([0xe74c3c, 0x2980b9, 0xf1c40f]))); u.position.set(0.9, 2.8, 0); g.add(u); }
  const wx = (lx, lz) => [sp.x + Math.cos(sp.yaw) * lx + Math.sin(sp.yaw) * lz, sp.z - Math.sin(sp.yaw) * lx + Math.cos(sp.yaw) * lz];
  addCollider(sp.x, sp.z, 1.6, 1.6, 1.15);
  const [cx, cz] = wx(0, 1.2); desiWorker(cx, cz, sp.yaw + Math.PI, pick(['Ramzan', 'Guddu', 'Salim']) + ' (phal wala)', pick([0xf1c40f, 0xecf0f1]));
  const [sx, sz] = wx(0, -1.4); desiShop('fruit', 'FRUIT THELA', sx, sz); DESI_PLACES.push({ x: sp.x, z: sp.z, c: '#ffb547', l: '' });
}
for (let i = 0; i < 6; i++) { const s = takeSpot(3.2, 3.2); if (s) buildDhaba(s); }
for (let i = 0; i < 4; i++) { const s = takeSpot(1.8, 1.8); if (s) buildKiosk(s, 'paan', 'PAAN SHOP', '#1e8449', '#ffffff', 0x2e8b57); }
for (let i = 0; i < 3; i++) { const s = takeSpot(1.8, 1.8); if (s) buildKiosk(s, 'mithai', 'MITHAI', '#ff6fae', '#ffffff', 0xf5c542); }
for (let i = 0; i < 6; i++) { const s = takeSpot(1.6, 1.6); if (s) buildThela(s); }

/* bunting (colourful flag strings) across the streets */
{
  const pos = [], col = [], cols = [[0.9, 0.2, 0.2], [0.95, 0.75, 0.1], [0.15, 0.7, 0.3], [0.2, 0.45, 0.9], [0.95, 0.4, 0.7], [0.95, 0.5, 0.1]];
  const str = [];
  for (let n = 0; n < 26; n++) {
    const alongX = drnd() < 0.5, line = 1 + ((drnd() * (N - 1)) | 0), blk = (drnd() * N) | 0, t = 12 + drnd() * 36;
    const cx = alongX ? blockMin(blk) + t : node(line), cz = alongX ? node(line) : blockMin(blk) + t;
    const ax = alongX ? 0 : 1, az = alongX ? 1 : 0; const span = ROAD + 2, y0 = 6.8;
    const x0 = cx - ax * span / 2, z0 = cz - az * span / 2; str.push([x0, z0, cx + ax * span / 2, cz + az * span / 2, y0]);
    const nf = 16;
    for (let f = 0; f < nf; f++) {
      const u0 = f / nf, u1 = (f + 0.8) / nf, um = (u0 + u1) / 2;
      const sag = (u) => y0 - Math.sin(u * Math.PI) * 0.9;
      const p0 = [x0 + ax * span * u0, sag(u0), z0 + az * span * u0], p1 = [x0 + ax * span * u1, sag(u1), z0 + az * span * u1], p2 = [x0 + ax * span * um, sag(um) - 0.55, z0 + az * span * um];
      pos.push(...p0, ...p1, ...p2); const c = cols[(f + n) % cols.length]; col.push(...c, ...c, ...c);
    }
  }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  scene.add(new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })));
  const poleM = M(0x555b63), poleG = new T.CylinderGeometry(0.06, 0.06, 7, 5);
  for (const [x0, z0, x1, z1] of str) for (const [px, pz] of [[x0, z0], [x1, z1]]) { const p = new T.Mesh(poleG, poleM); p.position.set(px, 3.5, pz); scene.add(p); }
}

/* landmarks: a domed hall with minarets and a tall temple tower (decoration, solid to climb) */
{
  const found = [];
  for (let bx = 0; bx < N && found.length < 2; bx++) for (let bz = 0; bz < N && found.length < 2; bz++) {
    if (SPECIAL[bx + ',' + bz]) continue;
    for (const ox of [17, 43]) for (const oz of [17, 43]) { const x = blockMin(bx) + ox, z = blockMin(bz) + oz; if (found.length < 2 && !found.some((f) => Math.abs(f[0] - x) < 30 && Math.abs(f[1] - z) < 30) && areaFree(x, z, 9, 9)) found.push([x, z]); }
  }
  const land = (x, z, kind) => {
    const g = new T.Group(); g.position.set(x, 0.3, z); scene.add(g);
    if (kind === 0) {
      const wall = M(0xf3ead2, { roughness: 0.7 }), dome = M(0xf7f7f2, { roughness: 0.35, metalness: 0.1 }), trim = M(0x1e8449);
      box(g, 14, 6, 14, wall, 0, 3, 0); box(g, 14.2, 0.4, 14.2, trim, 0, 6.1, 0);
      const d = new T.Mesh(new T.SphereGeometry(5, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), dome); d.position.y = 6.3; d.castShadow = true; g.add(d);
      { const s = new T.Mesh(new T.ConeGeometry(0.25, 1.6, 8), M(0xf1c40f, { metalness: 0.7, roughness: 0.3 })); s.position.y = 12.1; g.add(s); }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const m = new T.Mesh(new T.CylinderGeometry(0.6, 0.75, 16, 10), wall); m.position.set(sx * 7.2, 8, sz * 7.2); m.castShadow = true; g.add(m);
        const c = new T.Mesh(new T.SphereGeometry(0.85, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), dome); c.position.set(sx * 7.2, 16, sz * 7.2); g.add(c);
        box(g, 1.7, 0.25, 1.7, trim, sx * 7.2, 12, sz * 7.2, false);
      }
      for (let i = -1; i <= 1; i++) { const a = new T.Mesh(new T.TorusGeometry(1.1, 0.12, 6, 12, Math.PI), trim); a.position.set(i * 3.6, 3.2, -7.05); g.add(a); box(g, 2.2, 3.2, 0.05, M(0x2c2016), i * 3.6, 1.6, -7.03, false); }
      addCollider(x, z, 14, 14, 6.3); for (const sx of [-1, 1]) for (const sz of [-1, 1]) addCollider(x + sx * 7.2, z + sz * 7.2, 1.4, 1.4, 16);
    } else {
      const stone = M(0xe8a25a, { roughness: 0.8 }), red = M(0xc0392b, { roughness: 0.7 });
      box(g, 16, 1.2, 16, M(0xd9c7a6), 0, 0.6, 0); box(g, 10, 5, 10, stone, 0, 3.7, 0);
      let w = 8, y = 6.2; for (let i = 0; i < 6; i++) { box(g, w, 1.6, w, i % 2 ? red : stone, 0, y + 0.8, 0); y += 1.6; w *= 0.8; }
      { const c = new T.Mesh(new T.ConeGeometry(w * 0.6, 2.4, 8), M(0xf1c40f, { metalness: 0.6, roughness: 0.3 })); c.position.y = y + 1.2; g.add(c); }
      { const p = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 3, 5), M(0x555555)); p.position.set(0, y + 3.6, 0); g.add(p); const f = new T.Mesh(new T.PlaneGeometry(1.4, 0.8), new T.MeshBasicMaterial({ color: 0xff7a1a, side: T.DoubleSide })); f.position.set(0.7, y + 4.6, 0); g.add(f); }
      for (const sx of [-1, 1]) { const b = new T.Mesh(new T.CylinderGeometry(0.15, 0.15, 0.4, 8), M(0xb08d3c, { metalness: 0.8 })); b.position.set(sx * 1.4, 4.9, -5.3); g.add(b); }
      box(g, 3, 3.6, 0.05, M(0x2c2016), 0, 3.0, -5.03, false);
      addCollider(x, z, 16, 16, 1.5); addCollider(x, z, 10, 10, y);
    }
  };
  found.forEach(([x, z], i) => land(x, z, i));
}

/* ================= cows & goats wander the streets (traffic waits for them) ================= */
var ANIMALS = [];
function makeAnimal(type) {
  const g = new T.Group(); const cow = type === 'cow';
  const col = cow ? pick([0xf2efe8, 0xe8e0d0, 0x8a5a3c, 0xd9c7a6]) : pick([0x3b2f2a, 0xe8e0d0, 0x8a5a3c, 0x2a2a2a]);
  const bm = M(col, { roughness: 0.9 }), dark = M(0x2a2520, { roughness: 0.9 }), horn = M(0xe0d6c0);
  const s = cow ? 1 : 0.55;
  box(g, 0.75 * s, 0.7 * s, 1.6 * s, bm, 0, 1.05 * s, 0);
  if (cow) box(g, 0.45, 0.25, 0.4, bm, 0, 1.5, 0.45);                     // hump
  const head = new T.Group(); head.position.set(0, 1.25 * s, 0.85 * s); g.add(head);
  box(head, 0.38 * s, 0.4 * s, 0.55 * s, bm, 0, 0, 0.18 * s); box(head, 0.32 * s, 0.2 * s, 0.12 * s, dark, 0, -0.1 * s, 0.47 * s, false);
  for (const sx of [-1, 1]) { const h = box(head, 0.06, 0.28 * s, 0.06, horn, sx * 0.15 * s, 0.28 * s, 0.05, false); h.rotation.z = -sx * 0.5; box(head, 0.18 * s, 0.07, 0.1, bm, sx * 0.26 * s, 0.08 * s, 0, false); }
  if (!cow) box(head, 0.06, 0.18, 0.06, M(0x6d6d6d), 0, -0.28 * s, 0.3 * s, false); // goat beard
  const legs = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const lg = new T.Group(); lg.position.set(sx * 0.25 * s, 0.75 * s, sz * 0.6 * s); g.add(lg); box(lg, 0.14 * s, 0.75 * s, 0.14 * s, bm, 0, -0.37 * s, 0, false); box(lg, 0.15 * s, 0.1, 0.15 * s, dark, 0, -0.72 * s, 0, false); legs.push(lg); }
  { const t = box(g, 0.05, 0.6 * s, 0.05, bm, 0, 0.95 * s, -0.82 * s, false); t.rotation.x = 0.2; }
  return { g, legs, head, s };
}
function spawnAnimal(type, x, z, rad) {
  const m = makeAnimal(type); m.g.position.set(x, groundY(x, z), z); scene.add(m.g);
  const a = Object.assign(m, { type, pos: m.g.position, home: { x, z }, rad, yaw: Math.random() * 6.28, speed: 0, t: Math.random() * 5, phase: 0, scared: 0, callT: 4 + Math.random() * 10 });
  ANIMALS.push(a); return a;
}
for (let i = 0; i < 12; i++) { const ii = 1 + ((drnd() * (N - 1)) | 0), jj = 1 + ((drnd() * (N - 1)) | 0); spawnAnimal(i < 8 ? 'cow' : 'goat', node(ii) + (drnd() - 0.5) * 30, node(jj) + 3, 55); }
if (typeof TOWNS !== 'undefined') for (const tw of TOWNS) for (let i = 0; i < 4; i++) spawnAnimal(i < 2 ? 'cow' : 'goat', -230 + (drnd() - 0.5) * 30, tw.def.zc - 40 + (drnd() - 0.5) * 30, 40);
function updateAnimals(dt) {
  for (const a of ANIMALS) {
    const dP = dist2(a.pos.x, a.pos.z, P.pos.x, P.pos.z); if (dP > 260 * 260) { a.g.visible = false; continue; } a.g.visible = true;
    a.t -= dt; a.scared = Math.max(0, a.scared - dt);
    if (a.t <= 0) { a.t = 3 + Math.random() * 6; a.walk = Math.random() < 0.6; if (Math.hypot(a.pos.x - a.home.x, a.pos.z - a.home.z) > a.rad) a.yaw = Math.atan2(a.home.x - a.pos.x, a.home.z - a.pos.z); else a.yaw += (Math.random() - 0.5) * 2.2; }
    const want = a.scared > 0 ? 3.2 : a.walk ? 0.7 : 0; a.speed += (want - a.speed) * Math.min(1, dt * 3);
    const nx = a.pos.x + Math.sin(a.yaw) * a.speed * dt, nz = a.pos.z + Math.cos(a.yaw) * a.speed * dt;
    const c = { x: nx, z: nz }; const hit = collideCircle(c, 0.6 * a.s + 0.2, 0);
    if (walkable(c.x, c.z) && !hit) { a.pos.x = c.x; a.pos.z = c.z; } else { a.yaw += Math.PI * (0.5 + Math.random() * 0.5); a.t = 2; }
    a.pos.y = groundY(a.pos.x, a.pos.z);
    a.g.rotation.y += angDiff(a.g.rotation.y, a.yaw) * Math.min(1, dt * 3);
    a.phase += dt * a.speed * 4.5; const sw = Math.sin(a.phase) * Math.min(1, a.speed) * 0.5;
    a.legs[0].rotation.x = a.legs[3].rotation.x = sw; a.legs[1].rotation.x = a.legs[2].rotation.x = -sw;
    a.head.rotation.x = a.speed < 0.2 ? 0.35 + Math.sin(performance.now() / 700 + a.home.x) * 0.15 : 0;  // grazing
    // the player's car bumps them: they jump aside and run; nobody gets hurt
    const car = P.car;
    if (car && dist2(car.pos.x, car.pos.z, a.pos.x, a.pos.z) < (car.cfg.L * 0.5 + 0.8) ** 2) {
      const sp = Math.abs(fwdSpeed(car)); const ax = a.pos.x - car.pos.x, az = a.pos.z - car.pos.z, d = Math.hypot(ax, az) || 1;
      a.pos.x += (ax / d) * 1.2; a.pos.z += (az / d) * 1.2; a.yaw = Math.atan2(ax, az); a.scared = 4; a.walk = true; a.t = 4;
      if (sp > 4) { car.vel.multiplyScalar(0.55); shake = 0.25; if (a.callT > 1) { a.callT = 0.8; moo(a); } }
    }
    if (!P.car && dP < (0.7 + a.s * 0.5) ** 2 && !P.heli) { const ax = P.pos.x - a.pos.x, az = P.pos.z - a.pos.z, d = Math.sqrt(dP) || 1, r = 0.7 + a.s * 0.5; P.pos.x = a.pos.x + (ax / d) * r; P.pos.z = a.pos.z + (az / d) * r; }
    a.callT -= dt; if (a.callT <= 0) { a.callT = 8 + Math.random() * 14; if (dP < 30 * 30) moo(a); }
  }
}
function moo(a) {
  if (a.type === 'cow') { tone(150, 0.7, 0.12, 'sawtooth', 95); tone(152, 0.7, 0.05, 'triangle', 100); }
  else { tone(520, 0.12, 0.06, 'sawtooth', 430); setTimeout(() => tone(500, 0.18, 0.06, 'sawtooth', 380), 140); }
}
function animalAhead(v, fx, fz, rng) {
  for (const a of ANIMALS) { const dx = a.pos.x - v.pos.x, dz = a.pos.z - v.pos.z; const f = dx * fx + dz * fz; if (f > 0 && f < rng && Math.abs(dx * fz - dz * fx) < 2.3) return true; }
  return false;
}

/* ================= super powers: flying, super punch (plus the old god mode / jump / flash cheats) ================= */
let flyT = 0, hulkT = 0, flyHold = 0;
function updateFly(dt) {
  const h = P.human;
  const fw = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0), rt = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  const up = (keys.Space ? 1 : 0) - (keys.KeyZ || keys.ControlLeft ? 1 : 0);
  const fast = keys.ShiftLeft || keys.ShiftRight || runLock; const sp = fast ? 60 : 22;
  const fx = Math.sin(camYaw), fz = Math.cos(camYaw); let mx = fx * fw - fz * rt, mz = fz * fw + fx * rt; const len = Math.hypot(mx, mz); if (len) { mx /= len; mz /= len; }
  P.fv = P.fv || new T.Vector3(); P.fv.x += (mx * sp - P.fv.x) * Math.min(1, dt * 3); P.fv.z += (mz * sp - P.fv.z) * Math.min(1, dt * 3); P.fv.y += (up * (fast ? 30 : 14) - P.fv.y) * Math.min(1, dt * 4);
  P.pos.x += P.fv.x * dt; P.pos.z += P.fv.z * dt; P.y = Math.min(450, P.y + P.fv.y * dt);
  collideCircle(P.pos, 0.45, P.y);
  const gy = Math.max(groundY(P.pos.x, P.pos.z), roofUnder(P.pos.x, P.pos.z, P.y));
  if (P.y <= gy) { P.y = gy; if (up < 0 || (P.fv.y < 0 && !len)) { P.soaring = false; P.vy = 0; P.onGround = true; toast('Landed · hold Space to fly again', 2); } }
  if (len > 0.1) P.face += angDiff(P.face, Math.atan2(mx, mz)) * Math.min(1, dt * 6);
  if (flyT < 3) { // power running out: glide down safely (over water: keep flying until you reach land)
    { flyT = Math.max(flyT, 0.5); P.fv.y = Math.min(P.fv.y, -16); showPrompt('Power almost gone — landing…'); }
  }
  const hz = Math.hypot(P.fv.x, P.fv.z), tilt = clamp(hz / 40, 0, 1) * 1.3;
  h.rotation.order = 'YXZ'; h.rotation.set(tilt, P.face, 0);
  const pr = h.userData.parts; if (pr) { pr.armL.rotation.x = pr.armR.rotation.x = -2.9 * clamp(hz / 15, 0.3, 1); pr.armL.rotation.z = pr.armR.rotation.z = 0; pr.legL.rotation.x = 0.08; pr.legR.rotation.x = -0.08; }
  else animateHuman(h, 0, 0, false);
  h.position.set(P.pos.x, P.y + tilt * 0.4, P.pos.z);
  if (Math.random() < hz / 120) emit('smoke', P.pos.x, P.y + 1, P.pos.z, -P.fv.x * 0.05, 0, -P.fv.z * 0.05, 0.4, 0.6);
  if (!promptText) showPrompt('🦸 FLYING · WASD move · Space up · Z down · Shift fast · ' + fmtT(flyT));
}
function superPunchCars(fx, fz) {
  for (const v of vehicles) {
    if (!v.alive || v === P.car) continue; const dx = v.pos.x - P.pos.x, dz = v.pos.z - P.pos.z;
    if (dx * dx + dz * dz < 30 && dx * fx + dz * fz > 0) {
      if (v.role === 'traffic') { v.vel.set(Math.sin(v.heading) * v.speed, 0, Math.cos(v.heading) * v.speed); }
      v.stun = 3; v.vel.x += fx * 32; v.vel.z += fz * 32; v.health -= 25; shake = 0.5; noiseHit(0.4, 300, 0.6);
      if (v.role !== 'player') { if (v.driverMesh.visible && v.role === 'traffic') addHeat(1); }
      if (v.health <= 0) explodeVehicle(v, true);
      return true;
    }
  }
  return false;
}
const POWERS = [
  { key: 'fly', name: '🦸 FLY', desc: 'Fly like a superhero for 5 min · hold Space to take off, Z to go down', on: () => flyT > 0, fn: () => { if (flyT > 0) { flyT = 0.01; } else { flyT = 300; takeOff(); } } },
  { key: 'hulk', name: '💪 SUPER PUNCH', desc: 'Punches throw people and cars far away (5 min)', on: () => hulkT > 0, fn: () => { hulkT = hulkT > 0 ? 0 : 300; } },
  { key: 'god', name: '🛡 GOD MODE', desc: 'No damage, no arrests (5 min)', on: () => godT > 0, fn: () => { godT = godT > 0 ? 0 : 300; P.health = 100; } },
  { key: 'jump', name: '⬆ SUPER JUMP', desc: 'Jump over houses (5 min)', on: () => jumpT > 0, fn: () => { jumpT = jumpT > 0 ? 0 : 300; } },
  { key: 'flash', name: '⚡ SUPER SPEED', desc: 'Run super fast (5 min)', on: () => flashT > 0, fn: () => { flashT = flashT > 0 ? 0 : 300; } },
];
function takeOff() {
  if (curHouse || P.car || P.heli || P.ride || flying) { toast('Go outside and get out of the vehicle to fly'); return; }
  P.soaring = true; P.fv = new T.Vector3(0, 10, 0); P.onGround = false; P.y += 0.5; banner('FLYING!', 'Space up · Z down · Shift fast', '#4fb3ff', 2);
}
function renderPowers() {
  const el = $('phoneList'); el.innerHTML = '';
  const head = document.createElement('div'); head.className = 'ph-sec'; head.textContent = 'SUPER POWERS — tap to switch on / off'; el.append(head);
  for (const p of POWERS) {
    const row = document.createElement('button'); row.type = 'button'; row.className = 'phone-app';
    const b = document.createElement('b'); b.textContent = p.name + (p.on() ? '  ✅ ON' : ''); const s = document.createElement('span'); s.textContent = p.desc; row.append(b, s);
    row.addEventListener('click', () => { p.fn(); sfx.pickup(); renderPowers(); }); el.append(row);
  }
}
PHONE_APPS.unshift(
  { name: '📟 Cheat dialer', desc: 'Dial a cheat number (vehicles, powers, cash…) · same as pressing F', fn: () => { closePhone(); setTimeout(openCheats, 60); return 'keep'; } },
  { name: '🦸 Super powers', desc: 'Fly, super punch, god mode, super jump, super speed', fn: () => { renderPowers(); return 'keep'; } },
);
CHEATS.push(
  { code: 'FLY', num: '7003', desc: 'Fly like a superhero for 5 minutes (Space up, Z down)', fn: () => { flyT = 300; takeOff(); } },
  { code: 'HULK', num: '7004', desc: 'Super punch for 5 minutes — throw people and cars', fn: () => { hulkT = 300; } },
  { code: 'SUPERHERO', num: '7777', desc: 'All powers: fly, god mode, super punch, jump, speed (5 min)', fn: () => { flyT = godT = hulkT = jumpT = flashT = 300; P.health = 100; takeOff(); } },
  { code: 'AUTO', num: '6020', desc: 'Spawn an auto rickshaw', fn: () => spawnCheatCar('auto', pick([0x1e8449, 0x111111, 0x2e86de])) },
  { code: 'TRACTOR', num: '6021', desc: 'Spawn a farm tractor', fn: () => spawnCheatCar('tractor', pick([0xc0392b, 0x1e8449, 0x2e86de])) },
  { code: 'TRUCK', num: '6022', desc: 'Spawn a painted cargo truck', fn: () => spawnCheatCar('truck', pick([0xe67e22, 0x2980b9, 0xc0392b])) },
  { code: 'BUS', num: '6023', desc: 'Spawn a city bus', fn: () => spawnCheatCar('bus', pick([0xc0392b, 0x2980b9, 0xf39c12])) },
  { code: 'JEEP', num: '6024', desc: 'Spawn a 4x4 jeep', fn: () => spawnCheatCar('jeep', pick([0x111111, 0x4b5a32, 0xc0392b, 0xf2f2f2])) },
  { code: 'DESIBIKE', num: '6025', desc: 'Spawn a commuter bike', fn: () => spawnCheatCar('desibike', pick([0x111111, 0xc0392b, 0x1d4e89])) },
  { code: 'GAAY', num: '8002', desc: 'Three cows walk up to you', fn: () => { for (let i = 0; i < 3; i++) spawnAnimal('cow', P.pos.x + (Math.random() - 0.5) * 12, P.pos.z + (Math.random() - 0.5) * 12, 30); } },
);
CHEATS.sort((a, b) => a.num.localeCompare(b.num)); buildCheatList();
SHOWROOM.unshift(
  { kind: 'desibike', price: 2500, color: 0x111111, desc: 'Cheap commuter bike, great mileage' },
  { kind: 'auto', price: 4000, color: 0x1e8449, desc: 'Three-wheel auto rickshaw' },
  { kind: 'tractor', price: 7000, color: 0xc0392b, desc: 'Slow but goes anywhere' },
);
SHOWROOM.push(
  { kind: 'jeep', price: 20000, color: 0x111111, desc: 'Open-top 4x4 jeep' },
  { kind: 'truck', price: 18000, color: 0xe67e22, desc: 'Painted cargo truck — big and heavy' },
  { kind: 'bus', price: 22000, color: 0xc0392b, desc: 'City bus' },
);

/* ================= people at work: hand-made work poses (typing, hammering, sweeping, phone calls…) ================= */
const WORK_BONES = ['Spine', 'LeftArm', 'LeftForeArm', 'RightArm', 'RightForeArm', 'LeftUpLeg', 'LeftLeg', 'RightUpLeg', 'RightLeg', 'RightHand'];
function bonesOf(model) {
  if (model.userData.wb) return model.userData.wb; const b = {};
  model.traverse((o) => { if (o.isBone) for (const n of WORK_BONES) if (!b[n] && o.name.endsWith(n)) b[n] = o; });
  return (model.userData.wb = b);
}
const _wd = new T.Vector3(), _wh = new T.Vector3(), _wq = new T.Quaternion();
// props are built along +Z so lookAt() points them
function makeProp(kind) {
  const g = new T.Group(); const dark = M(0x1a1a1a, { roughness: 0.5 }), wood = M(0x8d5a2b, { roughness: 0.9 });
  if (kind === 'broom') { box(g, 0.035, 0.035, 1.3, wood, 0, 0, 0.55, false); box(g, 0.3, 0.08, 0.16, M(0xc9a94e), 0, 0, 1.22, false); }
  else if (kind === 'rod') { box(g, 0.025, 0.025, 2.6, dark, 0, 0, 1.2, false); }
  else if (kind === 'hammer') { box(g, 0.04, 0.04, 0.38, wood, 0, 0, 0.12, false); box(g, 0.08, 0.16, 0.07, M(0x555b63, { metalness: 0.8 }), 0, 0, 0.3, false); }
  else if (kind === 'gun') { box(g, 0.05, 0.1, 0.24, dark, 0, -0.02, 0.1, false); box(g, 0.04, 0.12, 0.05, dark, 0, -0.08, 0.02, false); }
  else if (kind === 'phone') { box(g, 0.075, 0.015, 0.15, M(0x111111, { roughness: 0.2 }), 0, 0, 0.04, false); }
  else if (kind === 'clip') { box(g, 0.24, 0.02, 0.3, M(0xf2f2f2), 0, 0, 0.08, false); }
  return g;
}
const POSE_PROPS = { sweep: 'broom', fish: 'rod', hammer: 'hammer', armed: 'gun', phone: 'phone', sitphone: 'phone', clip: 'clip' };
function setWork(p, kind) {
  if (!p || !p.h || !kind) return; p.work = kind; const g = p.h; const seed = Math.random() * 10;
  let prop = null; if (POSE_PROPS[kind]) { prop = makeProp(POSE_PROPS[kind]); prop.visible = false; g.add(prop); }
  g.userData.pose = (model) => {
    const ok = (p.state === 'post' || p.state === 'pause') && !(p.gang && p.gang.hostile > 0) && (p.actor || peds.includes(p));
    if (!ok) { if (model.position.y) model.position.y = 0; if (prop) prop.visible = false; return; }
    const B = bonesOf(model); if (!B.RightArm) return;
    const yaw = g.rotation.y, sy = Math.sin(yaw), cy = Math.cos(yaw), t = performance.now() / 1000 + seed;
    const D = (fw, rt, up) => _wd.set(sy * fw - cy * rt, up, cy * fw + sy * rt).normalize().clone();
    const arms = (la, lf, ra, rf) => { if (la) aimBone(B.LeftArm, la); if (lf) aimBone(B.LeftForeArm, lf); if (ra) aimBone(B.RightArm, ra); if (rf) aimBone(B.RightForeArm, rf); };
    let k = p.work; if (k === 'counter' || k === 'browse') { const s = Math.sin(t * 1.3) * 0.08; arms(D(0.55, -0.15, -0.8), D(1, -0.05, -0.25 + s), D(0.55, 0.15, -0.8), D(1, 0.05, -0.25 - s)); }
    else if (k === 'hammer') { const s = Math.sin(t * 6); arms(D(0.5, -0.1, -0.85), D(1, 0, -0.35), D(0.7, 0.15, 0.15 + 0.35 * s), D(0.6, 0.05, s)); }
    else if (k === 'sweep') { const s = 0.45 * Math.sin(t * 2.4); arms(D(0.6, -0.05 + s, -0.75), D(0.8, s, -0.6), D(0.55, 0.1 + s, -0.8), D(0.8, s, -0.6)); }
    else if (k === 'phone') arms(null, null, D(0.15, 0.55, -0.7), D(-0.05, -0.35, 0.95));
    else if (k === 'talk') { const s = Math.sin(t * 3), s2 = Math.sin(t * 2.3 + 1); arms(D(0.35, -0.3, -0.85), D(1, -0.25, 0.1 + 0.3 * s2), D(0.35, 0.3, -0.85), D(1, 0.25, 0.1 + 0.3 * s)); }
    else if (k === 'dance') { const s = Math.sin(t * 6.2), s2 = Math.cos(t * 3.1); model.position.y = -0.05 * Math.abs(s); arms(D(0.4, -0.7, 0.2 + 0.4 * s), D(0.3, -0.3, 1), D(0.4, 0.7, 0.2 - 0.4 * s), D(0.3, 0.3, 1)); if (B.LeftUpLeg) { aimBone(B.LeftUpLeg, D(0.18 + 0.16 * s, -0.2, -1)); aimBone(B.RightUpLeg, D(0.18 - 0.16 * s, 0.2, -1)); } if (B.Spine) aimBone(B.Spine, D(0.05, 0.16 * s2, 1)); }
    else if (k === 'guard') arms(D(0.4, 0.2, -0.85), D(0.25, 1, 0.08), D(0.4, -0.2, -0.85), D(0.25, -1, 0.12));
    else if (k === 'pour') { const s = Math.max(0, Math.sin(t * 1.4)); arms(D(0.55, -0.15, -0.8), D(1, 0, -0.2), D(0.7, 0.1, -0.45), D(0.8, -0.1, 0.05 + 0.35 * s)); }
    else if (k === 'fish') arms(D(0.7, -0.1, -0.45), D(1, 0.1, 0.35), D(0.7, 0.1, -0.45), D(1, -0.1, 0.35));
    else if (k === 'armed') arms(D(0.4, 0.2, -0.85), D(0.3, 1, 0.1), D(0.25, 0.15, -0.95), D(0.9, 0, -0.35));
    else if (k === 'clip') arms(D(0.4, -0.15, -0.85), D(1, 0.25, 0.2), D(0.3, 0.2, -0.9), D(0.9, 0.1, 0.25 + 0.1 * Math.sin(t * 2)));
    else if (k === 'type' || k === 'sit' || k === 'sitphone') {
      // sitting (at a desk typing, or waiting on a bench)
      model.position.y = -0.47 / (g.scale.y || 1);
      if (B.LeftUpLeg) { aimBone(B.LeftUpLeg, D(1, -0.1, -0.05)); aimBone(B.LeftLeg, D(0.12, -0.02, -1)); aimBone(B.RightUpLeg, D(1, 0.1, -0.05)); aimBone(B.RightLeg, D(0.12, 0.02, -1)); }
      const s = Math.sin(t * 14) * 0.05, s2 = Math.sin(t * 13 + 2) * 0.05;
      if (k === 'type') arms(D(0.5, -0.22, -0.8), D(1, 0.12, -0.08 + s), D(0.5, 0.22, -0.8), D(1, -0.12, -0.08 + s2));
      else if (k === 'sit') arms(D(0.3, -0.25, -0.9), D(1, 0.1, -0.45), D(0.3, 0.25, -0.9), D(1, -0.1, -0.45));
      else arms(D(0.3, -0.25, -0.9), D(1, 0.1, -0.45), D(0.15, 0.55, -0.7), D(-0.05, -0.35, 0.95));
    }
    if (prop && B.RightHand) {
      prop.visible = true; B.RightHand.getWorldPosition(_wh); const fa = B.RightForeArm;
      const dir = fa ? B.RightHand.getWorldPosition(new T.Vector3()).sub(fa.getWorldPosition(new T.Vector3())).normalize() : D(1, 0, 0);
      if (k === 'sweep') dir.set(dir.x * 0.4, -1, dir.z * 0.4).normalize();
      if (k === 'phone' || k === 'sitphone') dir.set(0, 1, 0);
      prop.position.copy(g.worldToLocal(_wh.clone())); prop.lookAt(_wh.clone().add(dir));
    }
  };
}

/* ================= workplaces you can walk into: an office and a supermarket ================= */
DESI_MENUS.mart = [['🍞 Bread & butter', '+20 health', 6, 20], ['🥛 Milk pack', '+15 health', 4, 15], ['🧃 Juice box', '+12 health', 3, 12], ['🍫 Chocolate', '+10 health', 3, 10], ['🍱 Ready meal', 'Full health', 30, 100]];
const WORKPLACES = [];
function makeWorkplace(def) {
  const idx = HOUSES.length; const [dx, dz, face] = def.door;
  const h = { pub: true, work: def.kind, id: def.id, name: def.name, out: [dx, dz], outFace: face, ox: 2600 + idx * 60, oz: 0, objs: [], items: [], crew: [] };
  const { ox, oz } = h;
  box(scene, 22, 0.2, 16, M(def.kind === 'office' ? 0x5d6670 : 0xe7e3da, { roughness: 0.6 }), ox, -0.1, oz);
  const wm = M(def.wall, { roughness: 0.85 });
  box(scene, 22.6, 4.8, 0.3, wm, ox, 2.4, oz - 8); box(scene, 22.6, 4.8, 0.3, wm, ox, 2.4, oz + 8); box(scene, 0.3, 4.8, 16, wm, ox - 11, 2.4, oz); box(scene, 0.3, 4.8, 16, wm, ox + 11, 2.4, oz);
  box(scene, 22.6, 0.2, 16.6, M(0xf3efe7), ox, 4.8, oz);
  for (const [cx, cz, w, d] of [[ox, oz - 8, 22.6, 0.3], [ox, oz + 8, 22.6, 0.3], [ox - 11, oz, 0.3, 16], [ox + 11, oz, 0.3, 16]]) addCollider(cx, cz, w, d, 5);
  for (const lx of [-6, 0, 6]) box(scene, 2.2, 0.06, 1.2, new T.MeshBasicMaterial({ color: 0xfff6e0 }), ox + lx, 4.68, oz, false);
  addSign(def.name, '#111418', def.color, ox, 3.6, oz - 7.8, 9, 1.2, 0, true);
  h.seats = [];
  if (def.kind === 'office') {
    const win = new T.Mesh(new T.PlaneGeometry(13, 2.2), new T.MeshBasicMaterial({ map: cityViewTex() })); win.position.set(ox, 2.0, oz - 7.84); scene.add(win); WINS.push([h, win]);
    const deskM = M(0xd7ccc8, { roughness: 0.5 }), legM = M(0x333333), scrM = new T.MeshStandardMaterial({ color: 0x0c1a2a, emissive: 0x2d6cdf, emissiveIntensity: 0.9 });
    for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
      const x = ox - 6 + c * 6, z = oz - 3.5 + r * 4.5;
      box(scene, 2.2, 0.06, 1.0, deskM, x, 0.76, z); for (const lx of [-1, 1]) box(scene, 0.06, 0.76, 0.9, legM, x + lx * 1.0, 0.38, z, false);
      box(scene, 0.75, 0.45, 0.04, M(0x111111), x, 1.08, z - 0.3, false); box(scene, 0.68, 0.38, 0.02, scrM, x, 1.08, z - 0.275, false);
      box(scene, 0.1, 0.22, 0.1, M(0x111111), x, 0.9, z - 0.32, false); box(scene, 0.5, 0.02, 0.16, M(0x222222), x, 0.8, z + 0.05, false);
      box(scene, 0.5, 0.08, 0.5, M(0x1d1f23), x, 0.45, z + 0.85); box(scene, 0.5, 0.6, 0.08, M(0x1d1f23), x, 0.8, z + 1.1); box(scene, 0.06, 0.42, 0.06, legM, x, 0.21, z + 0.85, false);
      addCollider(x, z, 2.2, 1.0, 0.8);
      h.seats.push([x, z + 0.78, Math.PI, 'type']);
    }
    for (const [t, x, z, r] of [['plant', -10, -7, 0], ['plant', 10, -7, 0], ['bookshelf', -10.4, 3, 1], ['sofa', 7, 6, 2], ['plant', -10, 6.5, 0]]) spawnItem(h, { t, x, z, r });
    box(scene, 0.45, 1.3, 0.45, M(0xe8f4fb), ox + 10, 0.65, oz + 2); box(scene, 0.35, 0.4, 0.35, new T.MeshStandardMaterial({ color: 0x6fb6ff, transparent: true, opacity: 0.7 }), ox + 10, 1.5, oz + 2, false);
    h.seats.push([ox + 4, oz + 4.5, Math.PI * 0.8, 'phone'], [ox - 3, oz + 5.5, Math.PI * 1.1, 'clip'], [ox + 9.2, oz + 2.8, -Math.PI / 2, 'talk']);
  } else {
    const shelfM = M(0xe0e0e0, { roughness: 0.6 }), cols = [0xe74c3c, 0xf1c40f, 0x27ae60, 0x2980b9, 0xe67e22, 0x8e44ad, 0xffffff];
    for (let r = 0; r < 3; r++) {
      const z = oz - 5 + r * 3.6; box(scene, 12, 1.9, 0.9, shelfM, ox - 2, 0.95, z); addCollider(ox - 2, z, 12, 0.9, 1.9);
      for (let lv = 0; lv < 3; lv++) for (let i = 0; i < 20; i++) for (const sd of [-1, 1]) box(scene, 0.42, 0.34, 0.12, M(cols[(i + lv + r) % cols.length]), ox - 7.6 + i * 0.58, 0.45 + lv * 0.6, z + sd * 0.47, false);
    }
    box(scene, 3.2, 1.0, 1.0, M(0x37474f), ox + 7, 0.5, oz + 4); addCollider(ox + 7, oz + 4, 3.2, 1.0, 1.0);
    box(scene, 0.5, 0.35, 0.4, M(0x111111), ox + 7.6, 1.18, oz + 4, false); box(scene, 1.2, 0.05, 0.6, M(0x222222), ox + 6.4, 1.03, oz + 4, false);
    for (const [t, x, z, r] of [['plant', 10, -7, 0], ['fridge', 10.3, -3, 3], ['fridge', 10.3, -1, 3]]) spawnItem(h, { t, x, z, r });
    h.seats.push([ox + 7, oz + 3.1, 0, 'counter'], [ox - 3, oz - 3.2, Math.PI, 'browse'], [ox + 1, oz + 0.4, 0, 'browse'], [ox - 6, oz + 2.2, Math.PI, 'phone'], [ox + 1.5, oz + 6.8, Math.PI, 'guard']);
    const till = { id: 'food', menu: 'mart', name: def.name + ' · CASHIER', x: ox + 7, z: oz + 5.3, m: makeMarker(0xffb547), color: '#ffb547' }; till.m.position.set(till.x, 0, till.z); till.m.visible = true; till.m.scale.setScalar(0.4); SHOPS.push(till);
  }
  h.exit = [ox, oz + 6.6];
  h.inMarker = makeMarker(0x5fdc7a); setMarker(h.inMarker, ox, oz + 6.6, 0.45);
  h.marker = makeMarker(0x5fdc7a); setMarker(h.marker, dx, dz, 0.5);
  shopSign(def.name, def.color, dx, dz - 3, -1);
  HOUSES.push(h); WORKPLACES.push(h); return h;
}
makeWorkplace({ id: 'office', kind: 'office', name: 'DSAT CORP OFFICE', color: '#4fb3ff', wall: 0xdfe6ec, door: [blockMin(3) + 30, blockMin(2) + 1.4, Math.PI] });
makeWorkplace({ id: 'mart', kind: 'mart', name: 'CITY SUPERMARKET', color: '#5fdc7a', wall: 0xf4efe6, door: [blockMin(5) + 30, blockMin(5) + 1.4, Math.PI] });
function updateWorkplaces() {
  for (const h of WORKPLACES) {
    const inside = curHouse === h;
    if (inside && !h.crew.length) {
      for (const [x, z, face, kind] of h.seats) {
        const female = Math.random() < 0.4;
        const office = h.work === 'office';
        const look = { skin: pick(SKINS), shirt: office ? pick([0xf2f2f2, 0x9fc5e8, 0x2b3442, 0xdfe6ec]) : kind === 'counter' || kind === 'guard' ? 0x1e8449 : pick(SHIRTS), pants: office ? pick([0x1c1f26, 0x2c3e50, 0x34495e]) : pick(PANTS), hair: pick(HAIRS), shoes: 0x111111, hairStyle: female ? 'long' : 'short', beard: false };
        const hm = makeHuman(look);
        const p = { isPed: true, local: true, indoor: true, h: hm, bx: 0, bz: 0, t: 0, dir: 1, speed: 0, state: 'post', timer: 0, pos: new T.Vector3(x, 0, z), vel: new T.Vector3(), phase: 0, female,
          name: (female ? pick(['Sana', 'Ayesha', 'Hina', 'Maria', 'Nida']) : pick(['Ahmed', 'Bilal', 'Faisal', 'Imran', 'Saad'])) + ' (' + (office ? (kind === 'type' ? 'office worker' : 'manager') : kind === 'counter' ? 'cashier' : kind === 'guard' ? 'guard' : 'shopper') + ')' };
        hm.position.copy(p.pos); hm.rotation.y = face; scene.add(hm); hm.traverse((o) => (o.userData.entity = p)); peds.push(p); setWork(p, kind); h.crew.push(p);
      }
    } else if (!inside && h.crew.length) { for (const p of h.crew) if (peds.includes(p)) removePed(p); h.crew.length = 0; }
  }
}

/* ================= red light camera: jumping a red light costs $100,000 ================= */
const RED_FINE = 100000; let rlLast = null, rlCD = 0;
const camFlash = (() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:40;transition:opacity .5s'; document.body.appendChild(d); return d; })();
function updateRedLight(dt) {
  rlCD -= dt; const v = P.car;
  if (!v || curHouse || flying || inRegion2(v.pos.x, v.pos.z) || (gameMode && gameMode.type === 'track')) { rlLast = null; return; }
  const i = Math.round((v.pos.x + HALF) / CELL), j = Math.round((v.pos.z + HALF) / CELL);
  const inBox = i > 0 && i < N && j > 0 && j < N && Math.abs(v.pos.x - node(i)) < ROAD / 2 && Math.abs(v.pos.z - node(j)) < ROAD / 2;
  const key = inBox ? i + ',' + j : null;
  if (key && key !== rlLast && rlCD <= 0) {
    const vx = v.vel.x, vz = v.vel.z, sp = Math.hypot(vx, vz), ew = Math.abs(vx) > Math.abs(vz);
    if (sp > 4 && axisGreen(!ew)) issueChallan();
  }
  rlLast = key;
}
function issueChallan() {
  rlCD = 5; const paid = Math.min(Math.max(0, P.money), RED_FINE); addMoney(-paid);
  camFlash.style.transition = 'none'; camFlash.style.opacity = '0.85'; requestAnimationFrame(() => { camFlash.style.transition = 'opacity .6s'; camFlash.style.opacity = '0'; });
  tone(1800, 0.05, 0.12, 'square'); setTimeout(() => tone(900, 0.25, 0.1, 'sawtooth', 600), 90);
  if (paid < RED_FINE) { setWantedMin(Math.max(wanted, 1)); banner('🚦 CHALLAN · RED LIGHT', 'Fine $100,000 · you only had ' + fmtMoney(paid) + ' — the police are coming for the rest!', '#ff4d4d', 3.5); }
  else banner('🚦 CHALLAN · RED LIGHT', 'The signal camera caught you · -$100,000', '#ff4d4d', 3);
}

// everyone created before this module loaded gets their work pose now
WORK_READY = true;
for (const p of peds) if (p.workKind && !p.work) setWork(p, p.workKind);

/* ================= airport, part 2: second runway, cargo, fences, entrance, and a terminal you can walk through ================= */
{
  const RW2 = RWX - 80, z0 = -60, z1 = -580, zc = (z0 + z1) / 2, len = z0 - z1;
  AIR.rw2 = { x: RW2, z0, z1 };
  const asphalt = new T.MeshStandardMaterial({ map: runwayTex, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 });
  flatBox(44, len, asphalt, RW2, 0.03, zc);
  for (let z = z1 + 20; z < z0 - 20; z += 24) flatBox(0.8, 10, paintW, RW2, 0.05, z);
  for (const s of [-1, 1]) flatBox(0.5, len, paintW, RW2 + s * 20.5, 0.05, zc);
  for (const zz of [z0 - 12, z1 + 12]) for (let i = -4; i <= 4; i++) if (i) flatBox(1.5, 14, paintW, RW2 + i * 4, 0.05, zz);
  // taxiways joining the two runways
  for (const tz of [-80, -330, -560]) { flatBox(60, 22, asphalt, (RW2 + RWX) / 2, 0.028, tz); flatBox(58, 0.4, paintY, (RW2 + RWX) / 2, 0.05, tz); }
  // edge lights (one mesh)
  { const g = new T.Group(), lb = new T.MeshBasicMaterial({ color: 0x7fd4ff }); for (let z = z1; z <= z0; z += 30) for (const s of [-1, 1]) box(g, 0.5, 0.35, 0.5, lb, RW2 + s * 23, 0.22, z, false); mergeCarParts(g); scene.add(g); }
  // perimeter fence along the west edge and the south end
  { const g = new T.Group(), pm = M(0x8c939a, { metalness: 0.6 }), wire = new T.MeshStandardMaterial({ color: 0x9aa3ab, metalness: 0.5, transparent: true, opacity: 0.8, side: T.DoubleSide, depthWrite: false }), mesh = (w) => { const c = document.createElement('canvas'); c.width = c.height = 64; const q = c.getContext('2d'); q.strokeStyle = '#fff'; q.lineWidth = 5; q.beginPath(); q.moveTo(0, 0); q.lineTo(64, 64); q.moveTo(64, 0); q.lineTo(0, 64); q.stroke(); const t = new T.CanvasTexture(c), m = wire.clone(); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(w * 2.5, 7); t.anisotropy = 4; m.map = t; return m; };
    const fx = WORLD.minX + 4, fz0 = WORLD.minZ + 4;
    for (let z = fz0; z < 40; z += 6) box(g, 0.12, 3, 0.12, pm, fx, 1.5, z, false);
    for (let x = fx; x < RWX + 140; x += 6) box(g, 0.12, 3, 0.12, pm, x, 1.5, fz0, false);
    mergeCarParts(g); scene.add(g);
    const w1 = new T.Mesh(new T.PlaneGeometry(40 - fz0, 2.8), mesh(40 - fz0)); w1.rotation.y = Math.PI / 2; w1.position.set(fx, 1.5, (fz0 + 40) / 2); scene.add(w1);
    const w2 = new T.Mesh(new T.PlaneGeometry(RWX + 140 - fx, 2.8), mesh(RWX + 140 - fx)); w2.position.set((fx + RWX + 140) / 2, 1.5, fz0); scene.add(w2);
    addCollider(fx, (fz0 + 40) / 2, 0.4, 40 - fz0, 3); addCollider((fx + RWX + 140) / 2, fz0, RWX + 140 - fx, 0.4, 3); }
  // flood lights over the apron (they glow at night with the street lamps)
  { const g = new T.Group(), pole = M(0x6d757d, { metalness: 0.6 }), head = new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d0, emissiveIntensity: 1.2 });
    for (const z of [-60, -130, -200, -270]) { box(g, 0.5, 22, 0.5, pole, RWX + 86 - 24, 11, z); box(g, 3, 0.6, 1.2, head, RWX + 86 - 24, 22.2, z, false); }
    mergeCarParts(g); scene.add(g); for (const z of [-60, -130, -200, -270]) addCollider(RWX + 62, z, 0.6, 0.6, 22); }
  // cargo terminal: container stacks, cargo jet and fuel tanks
  { const cx = RWX + 118, cz = -340; if (walkable(cx, cz)) {
      flatBox(70, 90, asphalt, cx, 0.03, cz);
      const cols = [0xc0392b, 0x2980b9, 0x27ae60, 0xe67e22, 0x7f8c8d, 0xf1c40f], cg = new T.Group();
      for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) { const h = 1 + ((r * 7 + c * 3) % 3); for (let k = 0; k < h; k++) box(cg, 2.5, 2.6, 6.1, M(cols[(r + c + k) % cols.length], { roughness: 0.7, metalness: 0.3 }), cx - 20 + c * 3.2, 1.3 + k * 2.62, cz - 30 + r * 7); addCollider(cx - 20 + c * 3.2, cz - 30 + r * 7, 2.5, 6.1, h * 2.62); }
      mergeCarParts(cg); scene.add(cg);
      const cj = makeJetLite(0x6d4c2a); cj.position.set(cx + 8, 0, cz + 20); cj.rotation.y = Math.PI; scene.add(cj); addCollider(cx + 8, cz + 20, 5, 34, 5.8);
      addSign('DSAT CARGO', '#0f1720', '#ffb547', cx + 30, 6, cz - 30, 12, 2, -Math.PI / 2, true);
      const tg = new T.Group(); for (let i = 0; i < 3; i++) { const t = new T.Mesh(new T.CylinderGeometry(5, 5, 9, 20), M(0xe6e9ed, { metalness: 0.6, roughness: 0.35 })); t.position.set(cx + 26, 4.5, cz + 10 - i * 12); t.castShadow = true; tg.add(t); addCollider(cx + 26, cz + 10 - i * 12, 9, 9, 9); }
      mergeCarParts(tg); scene.add(tg);
    } }
  // entrance arch on the road into the airport
  { const ex = AP_CITY.tx + 40, ez = AP_CITY.tz - 70; if (walkable(ex, ez)) {
      const st = M(0xdfe5ea, { metalness: 0.4, roughness: 0.4 }); const g = new T.Group(); box(g, 1.5, 11, 1.5, st, ex, 5.5, ez - 9); box(g, 1.5, 11, 1.5, st, ex, 5.5, ez + 9); box(g, 2, 2.2, 21, st, ex, 11.4, ez); mergeCarParts(g); scene.add(g);
      addSign('LOS AZULES INTERNATIONAL AIRPORT', '#0f1720', '#4fb3ff', ex - 1.05, 11.4, ez, 19, 1.8, -Math.PI / 2, true); addSign('LOS AZULES INTERNATIONAL AIRPORT', '#0f1720', '#4fb3ff', ex + 1.05, 11.4, ez, 19, 1.8, Math.PI / 2, true);
      addCollider(ex, ez - 9, 1.5, 1.5, 11); addCollider(ex, ez + 9, 1.5, 1.5, 11);
    } }
  // a second passenger jet uses the new runway (scenery)
  { const j = makeJetLite(0x16a085); j.visible = false; scene.add(j); AIR.ai2 = { g: j, t: 70 + Math.random() * 40 }; }
}
function updateAirport2(dt) {
  const ai = AIR.ai2; if (!ai) return;
  if (dist2(P.pos.x, P.pos.z, RWX, -200) > 1000 * 1000) { ai.g.visible = false; return; }
  ai.t -= dt; if (ai.t > 0) { ai.g.visible = false; return; }
  if (!ai.on) { ai.on = true; ai.s = 0; }
  // line up at the south end, take off to the north, climb away
  ai.s += dt / 55; const s = ai.s, R = AIR.rw2; let z, alt;
  if (s < 0.12) { z = R.z1 + 20; alt = 0; }
  else if (s < 0.42) { const k = (s - 0.12) / 0.3; z = R.z1 + 20 + (R.z0 - R.z1 - 60) * k * k; alt = 0; }
  else { const k = (s - 0.42) / 0.58; z = R.z0 - 40 + 3800 * k; alt = 260 * k * k + 30 * k; }
  const pz = ai.g.position.z, pa = ai.g.position.y; ai.g.visible = true; ai.g.position.set(R.x, alt, z);
  const slope = (alt - pa) / Math.max(0.01, Math.abs(z - pz)); ai.g.rotation.set(-clamp(slope, 0, 0.3) * 0.8, 0, 0, 'YXZ');
  if (s >= 1) { ai.on = false; ai.t = 100 + Math.random() * 60; ai.g.visible = false; }
}

/* --- terminal interior: check-in, departures board, security, seating, cafe, duty free, ticket desk --- */
DESI_MENUS.cafe = [['☕ Cappuccino', '+15 health', 6, 15], ['🥪 Club sandwich', '+30 health', 12, 30], ['🍔 Airport burger', '+45 health', 18, 45], ['🍩 Donut', '+12 health', 5, 12]];
const TERM = (() => {
  const idx = HOUSES.length, ox = 2600 + idx * 60 + 20, oz = 0, hw = 19.4, hd = 11.4;
  const door = [AP_CITY.tx + 13, AP_CITY.tz, Math.PI / 2];
  const h = { pub: true, work: 'terminal', id: 'terminal', name: 'TERMINAL · LOS AZULES INTERNATIONAL', out: [door[0], door[1]], outFace: door[2], ox, oz, hw, hd, objs: [], items: [], crew: [], seats: [] };
  const floorM = new T.MeshStandardMaterial({ color: 0xe9ecef, roughness: 0.25, metalness: 0.1, envMapIntensity: 0.6 });
  box(scene, 40, 0.2, 24, floorM, ox, -0.1, oz);
  const wm = M(0xdfe6ec, { roughness: 0.7 }), glassW = new T.MeshStandardMaterial({ color: 0x5f8db3, metalness: 0.8, roughness: 0.08 });
  box(scene, 40.6, 7, 0.3, glassW, ox, 3.5, oz - 12); box(scene, 40.6, 7, 0.3, wm, ox, 3.5, oz + 12); box(scene, 0.3, 7, 24, wm, ox - 20, 3.5, oz); box(scene, 0.3, 7, 24, wm, ox + 20, 3.5, oz);
  box(scene, 40.6, 0.2, 24.6, M(0xf5f7f9), ox, 7, oz);
  for (const [cx, cz, w, d] of [[ox, oz - 12, 40.6, 0.3], [ox, oz + 12, 40.6, 0.3], [ox - 20, oz, 0.3, 24], [ox + 20, oz, 0.3, 24]]) addCollider(cx, cz, w, d, 7);
  { const lg = new T.Group(), lm = new T.MeshBasicMaterial({ color: 0xfff8ea }); for (let x = -16; x <= 16; x += 8) for (let z = -8; z <= 8; z += 8) box(lg, 3, 0.06, 1.2, lm, ox + x, 6.85, oz + z, false); mergeCarParts(lg); scene.add(lg); }
  { const win = new T.Mesh(new T.PlaneGeometry(38, 5), new T.MeshBasicMaterial({ map: cityViewTex() })); win.position.set(ox, 3.6, oz - 11.83); scene.add(win); WINS.push([h, win]); }
  // departures board
  const board = (() => { const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; const m = new T.Mesh(new T.PlaneGeometry(9, 4.5), new T.MeshBasicMaterial({ map: t, toneMapped: false })); m.position.set(ox, 4.4, oz + 11.83); m.rotation.y = Math.PI; scene.add(m); return { c, t }; })();
  h.drawBoard = () => {
    const g = board.c.getContext('2d'); g.fillStyle = '#0a0f16'; g.fillRect(0, 0, 1024, 512); g.fillStyle = '#ffb547'; g.font = '700 54px Oswald, Arial'; g.fillText('DEPARTURES', 30, 70);
    g.font = '700 30px Arial'; g.fillStyle = '#8fa3b8'; g.fillText('TIME     FLIGHT    DESTINATION          GATE   STATUS', 30, 120);
    const dests = Object.keys(AIRPORTS).filter((k) => k !== 'city'); const now = gameMin | 0;
    dests.forEach((k, i) => {
      const tm = (now + 25 + i * 35) % 1440, hh = String((tm / 60) | 0).padStart(2, '0'), mm = String(tm % 60).padStart(2, '0'); const st = i === 0 ? 'BOARDING' : i === 1 ? 'ON TIME' : i === 2 ? 'DELAYED' : 'ON TIME';
      g.fillStyle = '#f2f2f2'; g.fillText(hh + ':' + mm + '    DS' + (101 + i * 7) + '     ' + regionName(k).padEnd(18, ' ') + '   A' + (i + 1), 30, 175 + i * 60);
      g.fillStyle = st === 'BOARDING' ? '#5fdc7a' : st === 'DELAYED' ? '#ff4d4d' : '#ffd27a'; g.fillText(st, 800, 175 + i * 60);
    });
    board.t.needsUpdate = true;
  };
  // check-in counters along the glass wall
  { const g = new T.Group(); for (let i = 0; i < 4; i++) { const x = ox - 14 + i * 6; box(g, 4.2, 1.1, 1.0, M(0x2b3442, { roughness: 0.4 }), x, 0.55, oz - 8.5); box(g, 4.4, 0.06, 1.2, M(0xdfe6ec), x, 1.13, oz - 8.5, false); box(g, 1.2, 0.35, 1.6, M(0x222222), x + 1.6, 0.18, oz - 7.4, false); addCollider(x, oz - 8.5, 4.2, 1.0, 1.1); h.seats.push([x - 0.8, oz - 9.4, 0, 'counter']); }
    mergeCarParts(g); scene.add(g); for (let i = 0; i < 4; i++) addSign('CHECK-IN ' + (i + 1), '#0f1720', '#4fb3ff', ox - 14 + i * 6, 2.6, oz - 9.2, 3.4, 0.6, 0, true); }
  // security: two arch scanners + x-ray belt
  { const g = new T.Group(), sm = M(0xc9cfd5, { metalness: 0.5 }); for (const x of [ox + 8, ox + 12]) { box(g, 0.3, 2.3, 0.8, sm, x - 0.6, 1.15, oz - 1); box(g, 0.3, 2.3, 0.8, sm, x + 0.6, 1.15, oz - 1); box(g, 1.5, 0.3, 0.8, sm, x, 2.35, oz - 1); }
    box(g, 1.0, 0.9, 4, M(0x37474f), ox + 15.5, 0.45, oz - 1); box(g, 1.1, 1.2, 1.6, M(0x263238), ox + 15.5, 1.3, oz - 1); mergeCarParts(g); scene.add(g); addCollider(ox + 15.5, oz - 1, 1.1, 4, 1.4);
    addSign('SECURITY', '#0f1720', '#ff4d4d', ox + 10, 3.4, oz - 1.4, 4, 0.7, 0, true); h.seats.push([ox + 10, oz + 0.2, Math.PI, 'guard'], [ox + 16.5, oz - 1, -Math.PI / 2, 'counter']); }
  // waiting area: rows of seats with passengers
  { const g = new T.Group(), seatM = M(0x2e86de, { roughness: 0.6 }), legM = M(0x888888, { metalness: 0.7 });
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) { const x = ox - 15 + i * 1.0, z = oz + 1 + r * 2.6; box(g, 0.8, 0.1, 0.6, seatM, x, 0.48, z); box(g, 0.8, 0.6, 0.1, seatM, x, 0.8, z + 0.3); box(g, 0.06, 0.45, 0.06, legM, x, 0.23, z, false); if ((i + r) % 2 === 0) h.seats.push([x, z - 0.05, Math.PI, pick(['sit', 'sitphone', 'sit'])]); }
    mergeCarParts(g); scene.add(g); for (let r = 0; r < 3; r++) addCollider(ox - 12.5, oz + 1.15 + r * 2.6, 6, 0.8, 0.55); }
  // cafe + duty free + ticket desk
  { box(scene, 5, 1.1, 1.2, M(0x6d4c41), ox - 3, 0.55, oz + 9.6); addCollider(ox - 3, oz + 9.6, 5, 1.2, 1.1); addSign('SKY CAFE', '#3e2723', '#ffd27a', ox - 3, 3.0, oz + 11.7, 5, 0.9, Math.PI, true); h.seats.push([ox - 3, oz + 10.5, Math.PI, 'pour']);
    const cafe = { id: 'food', menu: 'cafe', name: 'SKY CAFE', x: ox - 3, z: oz + 8.2, m: makeMarker(0xffb547), color: '#ffb547' }; cafe.m.position.set(cafe.x, 0, cafe.z); cafe.m.visible = true; cafe.m.scale.setScalar(0.4); SHOPS.push(cafe);
    const dg = new T.Group(); for (let i = 0; i < 3; i++) { box(dg, 1.6, 1.8, 0.6, M(0xf5f5f5), ox + 5 + i * 2, 0.9, oz + 11.3); for (let k = 0; k < 8; k++) box(dg, 0.16, 0.3, 0.16, M([0xc0392b, 0xf1c40f, 0x8e44ad, 0x16a085][k % 4], { metalness: 0.3, roughness: 0.2 }), ox + 4.4 + i * 2 + (k % 4) * 0.4, 1.0 + ((k / 4) | 0) * 0.5, oz + 11.0, false); }
    mergeCarParts(dg); scene.add(dg); addSign('DUTY FREE', '#111418', '#ff6fae', ox + 7, 3.0, oz + 11.7, 5, 0.9, Math.PI, true); addCollider(ox + 7, oz + 11.3, 6, 0.6, 1.8);
    box(scene, 3, 1.1, 1, M(0x1d4e89), ox - 14, 0.55, oz + 9.8); addCollider(ox - 14, oz + 9.8, 3, 1, 1.1); addSign('TICKETS', '#0f1720', '#5fdc7a', ox - 14, 3.0, oz + 11.7, 4, 0.9, Math.PI, true); h.seats.push([ox - 14, oz + 10.6, Math.PI, 'counter']);
    const td = { id: 'air', ap: AIRPORTS.city, name: 'LOS AZULES INTERNATIONAL · TICKETS', x: ox - 14, z: oz + 8.6, m: makeMarker(0x5fdc7a), color: '#5fdc7a' }; td.m.position.set(td.x, 0, td.z); td.m.visible = true; td.m.scale.setScalar(0.45); SHOPS.push(td); }
  // travellers pulling suitcases up and down the hall
  h.walkers = [[ox - 17, oz - 4, ox + 4, oz - 4], [ox + 4, oz + 0.2, ox - 17, oz + 0.2], [ox - 10, oz - 5.5, ox + 17, oz - 5.5], [ox + 17, oz + 4, ox + 2, oz + 4]];
  h.exit = [ox + 17.5, oz + 9]; h.inMarker = makeMarker(0x5fdc7a); setMarker(h.inMarker, h.exit[0], h.exit[1], 0.45);
  h.marker = makeMarker(0x5fdc7a); setMarker(h.marker, door[0], door[1], 0.5);
  HOUSES.push(h); return h;
})();
function updateTerminal(dt) {
  const h = TERM, inside = curHouse === h;
  if (inside && !h.crew.length) {
    h.drawBoard();
    for (const [x, z, face, kind] of h.seats) {
      const female = Math.random() < 0.45, staff = kind === 'counter' || kind === 'guard' || kind === 'pour';
      const hm = makeHuman({ skin: pick(SKINS), shirt: staff ? (kind === 'guard' ? 0x1f3a6e : 0x1d4e89) : pick(SHIRTS), pants: staff ? 0x1c1f26 : pick(PANTS), hair: pick(HAIRS), shoes: 0x111111, hairStyle: female ? 'long' : 'short', cop: kind === 'guard', beard: false });
      const p = { isPed: true, local: true, indoor: true, h: hm, bx: 0, bz: 0, t: 0, dir: 1, speed: 0, state: 'post', timer: 0, pos: new T.Vector3(x, 0, z), vel: new T.Vector3(), phase: 0, female, name: (female ? pick(['Sana', 'Maria', 'Hina', 'Lina']) : pick(['Ahmed', 'Omar', 'Faisal', 'Adam'])) + ' (' + (staff ? (kind === 'guard' ? 'security' : 'airport staff') : 'passenger') + ')' };
      hm.position.copy(p.pos); hm.rotation.y = face; scene.add(hm); hm.traverse((o) => (o.userData.entity = p)); peds.push(p); setWork(p, kind); h.crew.push(p);
    }
    for (const [ax, az, bx, bz] of h.walkers) {
      const female = Math.random() < 0.5; const hm = makeHuman({ skin: pick(SKINS), shirt: pick(SHIRTS), pants: pick(PANTS), hair: pick(HAIRS), shoes: 0x111111, hairStyle: female ? 'long' : 'short' });
      box(hm, 0.42, 0.6, 0.25, M(pick([0x111111, 0xc0392b, 0x2e86de, 0x7f8c8d]), { roughness: 0.4 }), -0.45, 0.35, -0.35); // suitcase
      const p = { isPed: true, local: true, indoor: true, walker: { a: [ax, az], b: [bx, bz], k: Math.random() }, h: hm, bx: 0, bz: 0, t: 0, dir: 1, speed: 0, state: 'post', timer: 0, pos: new T.Vector3(ax, 0, az), vel: new T.Vector3(), phase: 0, female, name: (female ? 'Traveller Noor' : 'Traveller Hamid') };
      scene.add(hm); hm.traverse((o) => (o.userData.entity = p)); peds.push(p); h.crew.push(p);
    }
  } else if (!inside && h.crew.length) { for (const p of h.crew) if (peds.includes(p)) removePed(p); h.crew.length = 0; }
  if (!inside) return;
  for (const p of h.crew) {
    const w = p.walker; if (!w || p.state !== 'post') continue;
    w.k += dt * 0.06; if (w.k >= 1) { w.k = 0; const t = w.a; w.a = w.b; w.b = t; }
    p.pos.set(w.a[0] + (w.b[0] - w.a[0]) * w.k, 0, w.a[1] + (w.b[1] - w.a[1]) * w.k); p.h.position.copy(p.pos); p.h.rotation.y = Math.atan2(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    p.phase += dt * 6; animateHuman(p.h, p.phase, 0.55);
  }
}

/* ================= speed: only draw the country you are in, and only the room you are inside ================= */
// every static object is put in a zone once (by where it stands); each frame only the current zone is visible
const ZONE_OF = (x, z) => (x > 2300 ? -1 : z > -2500 ? 0 : z > -7000 ? 1 : z > -12000 ? 2 : z > -17000 ? 3 : 4);
// merge everything that never moves into a few big meshes per 120 m patch (one draw call per material per patch)
function mergeStatic(roots, keepSet) {
  scene.updateMatrixWorld(true);
  const buckets = new Map(); const removed = [];
  const ok = (m) => m.isMesh && !m.isSkinnedMesh && !m.isInstancedMesh && m.visible && m.geometry && m.geometry.attributes.position && !Array.isArray(m.material) && !m.material.vertexColors && !m.geometry.morphAttributes.position && m.geometry !== waterGeo;
  for (const root of roots) {
    root.traverse((m) => {
      if (!ok(m)) return;
      for (let q = m; q; q = q.parent) if (keepSet.has(q) || !q.visible || q.userData.arrow || q.userData.rotor || q.userData.lamp) return;
      const e = m.matrixWorld.elements, x = e[12], z = e[14];
      const key = m.material.uuid + '|' + ((x / 120) | 0) + ',' + ((z / 120) | 0) + '|' + (m.castShadow ? 1 : 0) + (m.receiveShadow ? 1 : 0) + '|' + (m.renderOrder | 0);
      if (!buckets.has(key)) buckets.set(key, []); buckets.get(key).push(m);
    });
  }
  const out = [];
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    const mat = list[0].material, needUv = !!(mat.map || mat.normalMap || mat.roughnessMap || mat.emissiveMap || mat.alphaMap);
    if (needUv && list.some((m) => !m.geometry.attributes.uv)) continue;
    let nv = 0, ni = 0; for (const m of list) { const g = m.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    if (nv > 65000 * 40) continue;
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = needUv ? new Float32Array(nv * 2) : null, idx = new Uint32Array(ni);
    let vo = 0, io = 0; const v = new T.Vector3(), nm = new T.Matrix3();
    for (const m of list) {
      const g = m.geometry, P0 = g.attributes.position, N0 = g.attributes.normal, U0 = g.attributes.uv; nm.getNormalMatrix(m.matrixWorld);
      for (let i = 0; i < P0.count; i++) {
        v.fromBufferAttribute(P0, i).applyMatrix4(m.matrixWorld); pos[(vo + i) * 3] = v.x; pos[(vo + i) * 3 + 1] = v.y; pos[(vo + i) * 3 + 2] = v.z;
        if (N0) { v.fromBufferAttribute(N0, i).applyMatrix3(nm).normalize(); nor[(vo + i) * 3] = v.x; nor[(vo + i) * 3 + 1] = v.y; nor[(vo + i) * 3 + 2] = v.z; }
        if (uv) { uv[(vo + i) * 2] = U0.getX(i); uv[(vo + i) * 2 + 1] = U0.getY(i); }
      }
      const flip = m.matrixWorld.determinant() < 0, n = g.index ? g.index.count : P0.count;
      for (let i = 0; i < n; i += 3) { const a = g.index ? g.index.getX(i) : i, b = g.index ? g.index.getX(i + 1) : i + 1, c = g.index ? g.index.getX(i + 2) : i + 2; idx[io++] = a + vo; idx[io++] = (flip ? c : b) + vo; idx[io++] = (flip ? b : c) + vo; }
      vo += P0.count;
    }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.BufferAttribute(nor, 3)); if (uv) geo.setAttribute('uv', new T.BufferAttribute(uv, 2)); geo.setIndex(new T.BufferAttribute(idx, 1));
    geo.computeBoundingSphere(); geo.computeBoundingBox();
    const mm = new T.Mesh(geo, mat); mm.castShadow = list[0].castShadow; mm.receiveShadow = list[0].receiveShadow; mm.renderOrder = list[0].renderOrder; mm.matrixAutoUpdate = false; mm.updateMatrix();
    scene.add(mm); out.push(mm);
    for (const m of list) { m.parent.remove(m); removed.push(m); }
  }
  return out;
}

const ZONES = { built: false, lists: new Map(), interiors: [], cur: null, room: null };
function buildZones() {
  ZONES.built = true;
  if (gfx && !lowGfx) gfx.buildDetails(); // balconies, ledges, roofs, street props: added first so they get merged and zoned below
  const skip = new Set([sky, camera]); if (town) skip.add(town.group); if (prison) { skip.add(prison.group); skip.add(prison.hq); } if (coral) skip.add(coral.group); if (verd) skip.add(verd.group); if (rail) skip.add(rail.group); if (drift) skip.add(drift.mesh); skip.add(rainLines); /* these follow you everywhere */ if (lands) for (const g of lands.groups) skip.add(g); if (roads) skip.add(roads.near); if (homes) { skip.add(homes.out); for (const k in homes.rooms) skip.add(homes.rooms[k].parent); } skip.add(farSea);
  for (const k in PLANES) skip.add(PLANES[k].g);
  if (HELI.g) skip.add(HELI.g);
  if (typeof AIR !== 'undefined') { if (AIR.ai) skip.add(AIR.ai.g); if (AIR.ai2) skip.add(AIR.ai2.g); if (AIR.tug) skip.add(AIR.tug.g); }
  const bb = new T.Box3(), c = new T.Vector3(), sz = new T.Vector3();
  for (const o of scene.children.slice()) {
    if (skip.has(o) || (o.frustumCulled === false && !o.isInstancedMesh) /* smoke, rain, tyre marks: needed in every country */ || o.isLight || o.isCamera || !o.visible) continue;
    let dyn = false; o.traverse((q) => { if (q.userData.entity || q.isSkinnedMesh) dyn = true; }); if (dyn) continue;
    bb.setFromObject(o); if (bb.isEmpty()) continue; bb.getCenter(c); bb.getSize(sz);
    if (Math.max(sz.x, sz.z) > 2500) continue;                          // sea, huge ground planes: always drawn
    const zn = ZONE_OF(c.x, c.z);
    if (zn === -1) ZONES.interiors.push({ o, x: c.x });
    else { if (!ZONES.lists.has(zn)) ZONES.lists.set(zn, []); ZONES.lists.get(zn).push(o); }
  }
  // things that move or blink must stay separate
  const keep = new Set([sky, ferris, ...ferrisCabins, ...boats, ...PKGS.map((k) => k.m), ...ANIMALS.map((a) => a.g), ...[...skip]].filter(Boolean));
  if (typeof AIR !== 'undefined') for (const o of [AIR.radar, AIR.beacon]) if (o) keep.add(o);
  if (COPTER.g) keep.add(COPTER.g);
  for (const [, list] of ZONES.lists) { const merged = mergeStatic(list.slice(), keep); for (const mm of merged) list.push(mm); }
}
function updateZones() {
  if (!started) return; if (!ZONES.built) buildZones();
  const inRoom = curHouse && !curHouse.isPlane ? curHouse : null;
  const ref = P.car ? P.car.pos : P.pos;
  const win = inRoom && khirki && khirki.focus, zn = win ? ZONE_OF(win.x, win.z) : inRoom ? 'room' : ZONE_OF(ref.x, ref.z); // the city stays awake behind a window
  if (zn !== ZONES.cur) { ZONES.cur = zn; for (const [k, list] of ZONES.lists) { const on = k === zn; for (const o of list) o.visible = on; } }
  const room = inRoom ? inRoom.ox : null;
  if (room !== ZONES.room) { ZONES.room = room; for (const it of ZONES.interiors) it.o.visible = room != null && Math.abs(it.x - room) < 32; }
  // nothing is drawn past the fog
  const far = Math.max(260, scene.fog.far + 40); if (Math.abs(camera.far - far) > 5) { camera.far = far; camera.updateProjectionMatrix(); }
  sky.scale.setScalar((camera.far * 0.9) / 1200);
}

/* ================= STORY MODE: cutscenes, enemy crews, 12 new missions and THE BIG HEIST ================= */
Object.assign(SPEAKER_COL, { RAZA: '#ff4d4d', OFFICER: '#4fb3ff', GUARD: '#9aa5b3', VIPER: '#b44cff', PILOT: '#7fd4ff' });
// --- spoken lines (Roman Urdu) with subtitles
function storySay(lines) {
  say(lines);
  try {
    if (!talkVoiceOn || !('speechSynthesis' in window)) return;
    for (const [who, text] of lines) { const u = new SpeechSynthesisUtterance(text.replace(/\(.*?\)/g, '')); u.lang = 'hi-IN'; { const v = bol && bol.voice(who === 'AMENDA'); if (v) u.voice = v; } u.rate = 1; u.pitch = who === 'AMENDA' ? 1.35 : who === 'RAZA' ? 0.6 : 0.9; speechSynthesis.speak(u); }
  } catch (e) { /* no voice */ }
}
// --- cinematic camera: letterbox bars, camera moves from A to B looking at a point, subtitles; Enter skips
let CUT = null;
const cutBars = (() => { const mk = (top) => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;right:0;height:0;background:#000;z-index:35;transition:height .5s;pointer-events:none;' + (top ? 'top:0' : 'bottom:0'); document.body.appendChild(d); return d; }; return [mk(true), mk(false)]; })();
const cutSkip = (() => { const d = document.createElement('div'); d.textContent = 'ENTER — skip'; d.style.cssText = 'position:fixed;right:18px;bottom:18px;z-index:36;color:#fff;opacity:.6;font:700 12px Inter,Arial;letter-spacing:.1em;display:none'; document.body.appendChild(d); return d; })();
function cutscene(shots, done) {
  CUT = { shots, i: -1, t: 0, done }; for (const k in keys) keys[k] = false; fireHeld = aimHeld = false;
  cutBars.forEach((b) => (b.style.height = '11vh')); cutSkip.style.display = 'block'; nextShot();
}
function nextShot() {
  CUT.i++; CUT.t = 0; const s = CUT.shots[CUT.i]; if (!s) { endCut(); return; }
  if (s.lines) storySay(s.lines); if (s.fn) s.fn();
}
function endCut() { const c = CUT; CUT = null; cutBars.forEach((b) => (b.style.height = '0')); cutSkip.style.display = 'none'; subQueue.length = 0; try { speechSynthesis.cancel(); } catch (e) { /* ignore */ } if (c && c.done) c.done(); }
addEventListener('keydown', (e) => { if (CUT && (e.code === 'Enter' || e.code === 'NumpadEnter')) { e.preventDefault(); const d = CUT.done; CUT.done = null; endCut(); if (d) d(); } });
const _ca = new T.Vector3(), _cb = new T.Vector3();
function updateCutscene(dt) {
  const s = CUT.shots[CUT.i]; if (!s) return; CUT.t += dt; for (const k in keys) keys[k] = false;
  const k = smooth(0, s.dur, CUT.t); _ca.fromArray(s.from); _cb.fromArray(s.to || s.from); camera.position.lerpVectors(_ca, _cb, k);
  camera.lookAt(s.look[0], s.look[1], s.look[2]);
  if (CUT.t >= s.dur) nextShot();
}
// camera helper: orbit around a point
const orbitShot = (x, z, y, r, a0, a1, dur, lines, fn) => ({ from: [x + Math.sin(a0) * r, y, z + Math.cos(a0) * r], to: [x + Math.sin(a1) * r, y, z + Math.cos(a1) * r], look: [x, 1.4, z], dur, lines, fn });
// put the other heroes next to the player for a scene
function gatherCrew(x, z) {
  let i = 0;
  for (const k in players) { const o = players[k]; if (o === P || o.car || o.ride || o.heli) continue; i++; o.pos.set(x + (i === 1 ? 2.2 : -2.2), 0, z + 1.5); o.y = groundY(o.pos.x, o.pos.z); o.human.position.set(o.pos.x, o.y, o.pos.z); o.human.rotation.y = Math.atan2(P.pos.x - o.pos.x, P.pos.z - o.pos.z); }
}
// --- temporary enemy crews (they use the gang AI: walk up, take cover distance, shoot)
const CREW_LOOKS = {
  vipers: { tint: 0.75, visor: 0xf1c40f, shirt: 0x6a1b9a, pants: 0x1a1a1a, shoes: 0x111111 },
  guards: { tint: 0.7, visor: 0x111111, shirt: 0x2b3442, pants: 0x14161a, shoes: 0x0e0e0e },
  raza: { tint: 0.75, visor: 0x111111, shirt: 0x1a1a1a, pants: 0x111111, shoes: 0x111111 },
};
function enemyCrew(name, look, spots) {
  const g = { id: 'tmp_' + Math.random().toString(36).slice(2), name, color: '#ff4d4d', look: CREW_LOOKS[look] || CREW_LOOKS.raza, blocks: [], members: [], hostile: 1e9, warnT: 0, gunT: 0, taken: false, respawnT: 1e9, temp: true, posts: spots.map((s) => s.slice()), rect: { x0: 0, x1: 0, z0: 0, z1: 0 } };
  GANGS.push(g); spawnGang(g); for (const p of g.members) { p.health = 60; p.state = 'post'; } return g;
}
function dropCrew(g) { if (!g) return; for (const p of g.members) if (peds.includes(p) && p.state !== 'down') removePed(p); const i = GANGS.indexOf(g); if (i >= 0) GANGS.splice(i, 1); }
const crewLeft = (g) => (g ? g.members.filter((p) => peds.includes(p) && p.state !== 'down') : []);
const ring = (x, z, r, n) => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * 6.283) * r, z + Math.sin((i / n) * 6.283) * r]);
const nearP = (x, z, r) => { const ref = P.car ? P.car.pos : P.pos; return dist2(ref.x, ref.z, x, z) < r * r; };
function farNode(minD, maxD) { let best = null; for (let i = 1; i < N; i++) for (let j = 1; j < N; j++) { const d = Math.hypot(node(i) - P.pos.x, node(j) - P.pos.z); if (d > minD && d < maxD && (!best || Math.random() < 0.3)) best = [i, j]; } return best || [4, 4]; }

// --- places in the story
const BANK = { x: blockMin(5) + 30, z: blockMin(3) + 1.4 };
shopSign('DSAT CENTRAL BANK', '#ffd27a', BANK.x, BANK.z - 4, -1);
const SAFEHOUSE = [CHARS.daniyal.spawn[0], CHARS.daniyal.spawn[1]];
const WAREHOUSE = [blockMin(7) + 30, blockMin(1) + 2];

/* ---------- DANIYAL ---------- */
MISSIONS.daniyal.push(
  { title: 'Viper ka Peecha', reward: 7000, where: () => [SAFEHOUSE[0] + 4, SAFEHOUSE[1]],
    start(m) {
      cutscene([orbitShot(P.pos.x, P.pos.z, 2.2, 6, 0.3, 1.2, 5, [['JARVIS', '(phone) Daniyal, Raza Malik ke Viper Kings ne hamara maal utha liya.'], ['DANIYAL', 'Raza Malik... yeh naam pehli baar suna aur pehle hi bura laga.'], ['JARVIS', 'Ek jaamni Brawler shehar se nikal raha hai. Rok usko!']])]);
      const [i, j] = farNode(150, 260); const v = createVehicle('muscle', 0x6a1b9a, node(i), node(j), 0, 'target'); v.ai = { i, j, dx: 0, dz: 0 }; v.health = 80; v.driverMesh.visible = true; v.mission = 'target'; m.data.v = v; m.time = 160;
    },
    update(m) { const v = m.data.v; if (!v.alive) { storySay([['DANIYAL', 'Viper ka zehar nikal gaya.'], ['JARVIS', 'Shabash. Ab Raza ko pata chal gaya hai ke hum kaun hain.']]); return 'pass'; }
      setObjective('Jaamni Brawler ko tabah karo — takkar maaro ya goli chalao.'); m.targets = [v]; if (Math.hypot(v.pos.x - P.pos.x, v.pos.z - P.pos.z) > 450) return 'Woh nikal gaya.'; if (m.time <= 0) return 'Waqt khatam.'; },
    updateAI(m, dt) { const v = m.data.v; if (v.alive && v.role === 'target') updateRoadChaser(v, dt, P.car ? P.car.pos : P.pos, 31, true); },
    cleanup(m) { const v = m.data.v; if (v && v.alive && v.role === 'target') v.role = 'leaving'; } },
  { title: 'Raftaar ka Imtihaan', reward: 9000, needCar: true, where: () => [node(3), node(3)],
    start(m) { storySay([['DANIYAL', 'Raza ke log kehte hain unka driver sab se tez hai.'], ['DANIYAL', 'Chalo dekhte hain. 8 checkpoint, 100 second.']]); m.data.pts = modeCheckpoints(8, P.car ? P.car.pos : P.pos); m.data.i = 0; m.time = 100; },
    update(m) { const p = m.data.pts[m.data.i]; if (!P.car) { setObjective('Gaari me baitho!'); m.mark = null; return; }
      setObjective('Checkpoint ' + (m.data.i + 1) + ' / 8'); m.mark = p; m.markScale = 1.8; m.mark2 = m.data.pts[m.data.i + 1] || null;
      if (nearP(p[0], p[1], 9)) { m.data.i++; tone(880, 0.12, 0.2); if (m.data.i >= m.data.pts.length) { storySay([['DANIYAL', 'Shehar ka sab se tez driver? Woh main hoon.']]); return 'pass'; } }
      if (m.time <= 0) return 'Bahut dheere!'; } },
  { title: 'Godown par Hamla', reward: 12000, where: () => [WAREHOUSE[0], WAREHOUSE[1] - 40],
    start(m) {
      cutscene([orbitShot(WAREHOUSE[0], WAREHOUSE[1] + 10, 6, 22, -0.6, 0.6, 5, [['JARVIS', 'Is godown me Raza ka asla rakha hai.'], ['DANIYAL', 'Ab nahi rahega.']])]);
      m.data.g = enemyCrew('VIPER KINGS', 'vipers', ring(WAREHOUSE[0], WAREHOUSE[1] + 12, 10, 6));
    },
    update(m) { const left = crewLeft(m.data.g); setObjective('Viper Kings ko khatam karo: ' + (6 - left.length) + ' / 6'); m.targets = left; m.mark = null;
      if (!left.length) { storySay([['DANIYAL', 'Godown khaali.'], ['RAZA', '(phone) Tum log ghalti kar rahe ho, Daniyal. Bahut badi ghalti.']]); return 'pass'; } },
    cleanup(m) { dropCrew(m.data.g); } },
  { title: 'Jarvis ko Bachao', reward: 15000, where: () => [SAFEHOUSE[0] + 4, SAFEHOUSE[1]],
    start(m) {
      storySay([['RAZA', '(phone) Tumhara dost Jarvis mere paas hai. Aao, le jao... agar le ja sako.'], ['DANIYAL', 'Main aa raha hoon, Raza.']]);
      const [i, j] = farNode(160, 300); m.data.spot = [node(i) + 9, node(j) + 9]; m.data.phase = 0;
    },
    update(m) {
      const [x, z] = m.data.spot;
      if (m.data.phase === 0) { setObjective('Jarvis ko jahan rakha hai wahan pahuncho.'); m.mark = [x, z]; m.markScale = 1.5; if (nearP(x, z, 40)) { m.data.phase = 1; m.data.g = enemyCrew('RAZA KE AADMI', 'raza', ring(x, z, 8, 5)); storySay([['DANIYAL', 'Paanch aadmi... bas?']]); } return; }
      if (m.data.phase === 1) { const left = crewLeft(m.data.g); setObjective('Agwa karne walon ko hatao: ' + (5 - left.length) + ' / 5'); m.targets = left; m.mark = null; if (!left.length) { m.data.phase = 2; } return; }
      if (m.data.phase === 2) { setObjective('Jarvis ko kholo (marker par jao).'); m.mark = [x, z]; m.markScale = 0.8; if (nearP(x, z, 3)) { m.data.phase = 3; setWantedMin(2); storySay([['JARVIS', 'Der kar di, bhai. Lekin aa gaye.'], ['DANIYAL', 'Police aa rahi hai — nikal!']]); } return; }
      setObjective('Police se bacho — stars khatam karo.'); m.mark = null; if (wanted <= 0) { storySay([['JARVIS', 'Raza ne galat logon se panga liya hai.']]); return 'pass'; }
    },
    cleanup(m) { dropCrew(m.data.g); } },
);

/* ---------- JARVIS ---------- */
MISSIONS.jarvis.push(
  { title: 'Laptop Chori', reward: 8000, where: () => [CHARS.jarvis.spawn[0] - 3, CHARS.jarvis.spawn[1]],
    start(m) { storySay([['JARVIS', 'DSAT Corp office me ek laptop hai — Raza ke saare hisaab us me hain.'], ['JARVIS', 'Andar jao, uthao, aur police se pehle nikal jao.']]); m.data.phase = 0; },
    update(m) { const o = WORKPLACES[0];
      if (m.data.phase === 0) { setObjective('DSAT Corp Office jao (laptop uthane).'); m.mark = o.out; if (nearP(o.out[0], o.out[1], 4)) { m.data.phase = 1; setWantedMin(2); storySay([['JARVIS', 'Mil gaya! Alarm baj gaya — bhago!']]); } return; }
      setObjective('Police se bacho — stars khatam karo.'); m.mark = null; if (wanted <= 0) { storySay([['JARVIS', 'Ab Raza ke saare raaz hamare paas hain.']]); return 'pass'; } } },
  { title: 'Aasmani Nazar', reward: 11000, where: () => [CHARS.jarvis.spawn[0] - 3, CHARS.jarvis.spawn[1]],
    start(m) {
      storySay([['JARVIS', 'Teen chhaton par Raza ke log nazar rakhte hain. Upar se photo chahiye.'], ['JARVIS', 'Helicopter tumhare paas utar raha hai.']]);
      if (!curHouse) { const fx = Math.sin(P.face), fz = Math.cos(P.face); const c = { x: P.pos.x + fx * 12, z: P.pos.z + fz * 12 }; collideCircle(c, 6); spawnHeli(c.x, c.z, P.face); }
      m.data.pts = [[node(3) + 20, node(3) + 20], [node(5) - 20, node(4) + 25], [node(4) + 25, node(2) + 25]]; m.data.i = 0; m.time = 240;
    },
    update(m) { const p = m.data.pts[m.data.i];
      if (!P.heli) { setObjective('Helicopter me baitho (E).'); m.mark = HELI.g ? [HELI.pos.x, HELI.pos.z] : null; return; }
      setObjective('Chhat ke upar 25 m+ ki oonchai par jao: photo ' + (m.data.i + 1) + ' / 3'); m.mark = p; m.markScale = 2;
      if (Math.hypot(HELI.pos.x - p[0], HELI.pos.z - p[1]) < 18 && HELI.pos.y > 25) { m.data.i++; tone(1400, 0.08, 0.2); if (m.data.i >= 3) { storySay([['JARVIS', 'Teeno photo mil gayi. Raza ka network ab naqshe par hai.']]); return 'pass'; } }
      if (m.time <= 0) return 'Waqt khatam.'; } },
  { title: 'Police ka Peecha', reward: 13000, where: () => [CHARS.jarvis.spawn[0] - 3, CHARS.jarvis.spawn[1]],
    start(m) {
      storySay([['JARVIS', 'Ek police officer Raza ke liye kaam karta hai. Uski gaari ka peecha karo.'], ['JARVIS', 'Bahut paas mat jaana — usko pata nahi chalna chahiye.']]);
      const [i, j] = farNode(70, 140); const v = createVehicle('police', 0x101318, node(i), node(j), 0, 'target'); v.ai = { i, j, dx: 0, dz: 0 }; v.driverMesh.visible = true; v.mission = 'target'; v.health = 200;
      const [di, dj] = farNode(300, 600); m.data.v = v; m.data.dest = [node(di), node(dj)]; m.data.close = 0; m.time = 200;
    },
    update(m, dt) { const v = m.data.v; if (!v.alive) return 'Officer ki gaari tabah ho gayi — saboot gaya.';
      const ref = P.car ? P.car.pos : P.pos, d = Math.hypot(v.pos.x - ref.x, v.pos.z - ref.z); m.targets = [v]; m.mark = null;
      setObjective('Police gaari ka peecha karo — 15 se 80 meter door raho (' + Math.round(d) + ' m)');
      if (d < 15) { m.data.close += dt; if (m.data.close > 3) return 'Officer ne tumhe dekh liya!'; } else m.data.close = 0;
      if (d > 95) return 'Woh nazar se nikal gaya.';
      if (Math.hypot(v.pos.x - m.data.dest[0], v.pos.z - m.data.dest[1]) < 20) { storySay([['OFFICER', '(radio) Raza sahab, maal Friday ko bank se niklega.'], ['JARVIS', 'Bank... toh wahin jaana hai hamein.']]); return 'pass'; }
      if (m.time <= 0) return 'Waqt khatam.'; },
    updateAI(m, dt) { const v = m.data.v; if (v.alive && v.role === 'target') updateRoadChaser(v, dt, { x: m.data.dest[0], z: m.data.dest[1] }, 13, false); },
    cleanup(m) { const v = m.data.v; if (v && v.alive && v.role === 'target') v.role = 'leaving'; } },
  { title: 'Cargo ka Saboot', reward: 14000, where: () => [CHARS.jarvis.spawn[0] - 3, CHARS.jarvis.spawn[1]],
    start(m) {
      storySay([['JARVIS', 'Airport ke cargo area me Raza ki teen vans hain — un me naqli kaghazat.'], ['JARVIS', 'Teeno ko jala do.']]);
      m.data.vans = []; for (const [x, z] of [[RWX + 100, -300], [RWX + 108, -322], [RWX + 135, -360]]) { const v = createVehicle('van', 0x1a1a1a, x, z, 0, 'parked'); v.health = 45; v.mission = 'evidence'; m.data.vans.push(v); }
      m.data.g = enemyCrew('CARGO GUARDS', 'guards', ring(RWX + 115, -330, 14, 4)); m.time = 240;
    },
    update(m) { const left = m.data.vans.filter((v) => v.alive); setObjective('Airport cargo area: vans tabah karo ' + (3 - left.length) + ' / 3'); m.targets = left; m.mark = left.length ? null : null;
      if (!left.length) { storySay([['JARVIS', 'Saboot khatam. Ab bas ek kaam baaki hai...'], ['JARVIS', 'Bank.']]); return 'pass'; } if (m.time <= 0) return 'Vans nikal gayi.'; },
    cleanup(m) { for (const v of m.data.vans || []) v.mission = null; dropCrew(m.data.g); } },
);

/* ---------- YARWISH ---------- */
MISSIONS.yarwish.push(
  { title: 'Amenda ki Shopping', reward: 6000, where: () => villaMarker,
    start(m) { amendaOut(AMENDA_HOME.x, AMENDA_HOME.z, Math.PI); storySay([['AMENDA', 'Ghar me kuch nahi hai, Yarwish. Supermarket le chalo.'], ['YARWISH', 'Haan haan, gaari laata hoon.']]); m.data.phase = 0; },
    update(m) { const mart = WORKPLACES[1];
      if (m.data.phase === 0) { if (!P.car) { setObjective('Gaari me baitho.'); m.mark = null; return; } setObjective('Amenda ko ghar se uthao.'); m.mark = [AMENDA_HOME.x, AMENDA_HOME.z]; m.markScale = 1.3;
        if (dist2(P.car.pos.x, P.car.pos.z, AMENDA_HOME.x, AMENDA_HOME.z) < 64 && Math.abs(fwdSpeed(P.car)) < 4) { m.data.phase = 1; m.data.car = P.car; P.car.mission = 'amenda'; amendaToCar(P.car); storySay([['AMENDA', 'Aaram se chalana, anday bhi lene hain.']]); } return; }
      const car = m.data.car; if (!car.alive) return 'Gaari tabah ho gayi.';
      if (P.car !== car) { setObjective('Wapas gaari me baitho.'); m.mark = [car.pos.x, car.pos.z]; return; }
      setObjective('Amenda ko City Supermarket le jao.'); m.mark = mart.out; m.markScale = 1.5;
      if (dist2(car.pos.x, car.pos.z, mart.out[0], mart.out[1]) < 144 && Math.abs(fwdSpeed(car)) < 3) { amendaOut(mart.out[0] + 2, mart.out[1] + 2, 0); car.mission = null; storySay([['AMENDA', 'Bees minute. Tum yahin intezaar karo.'], ['YARWISH', 'Bees minute... yaani do ghante.']]); return 'pass'; } },
    cleanup(m) { if (m.data.car) m.data.car.mission = null; if (amenda.parent !== scene) amendaOut(AMENDA_HOME.x, AMENDA_HOME.z, Math.PI); } },
  { title: 'Ghar ki Hifazat', reward: 12000, where: () => villaMarker,
    start(m) {
      cutscene([orbitShot(AMENDA_HOME.x, AMENDA_HOME.z, 7, 26, 0, 1.4, 5, [['RAZA', '(phone) Yarwish, tumhara khoobsurat ghar... afsos, aaj raat jal jayega.'], ['YARWISH', 'Amenda, andar raho. Darwaza band karo.'], ['AMENDA', 'Yarwish! Dhyan se!']])]);
      m.data.g = enemyCrew('RAZA KE AADMI', 'raza', ring(AMENDA_HOME.x, AMENDA_HOME.z, 20, 7)); m.time = 200;
    },
    update(m) { const left = crewLeft(m.data.g); setObjective('Ghar ko bachao: ' + (7 - left.length) + ' / 7'); m.targets = left; m.mark = null;
      if (!left.length) { storySay([['AMENDA', 'Khatam? Sab chale gaye?'], ['YARWISH', 'Haan. Aur ab Raza ki baari hai.']]); return 'pass'; } if (m.time <= 0) return 'Woh ghar tak pahunch gaye.'; },
    cleanup(m) { dropCrew(m.data.g); } },
  { title: 'Samundar Paar', reward: 15000, where: () => villaMarker,
    start(m) { storySay([['YARWISH', 'Verdantia me ek purana dost hai — Raza ka sab se bada dushman.'], ['YARWISH', 'Airport se ticket lo aur udd chalo.']]); },
    update(m) { const r = regionAt(P.pos.x, P.pos.z);
      if (r && r.name === 'VERDANTIA' && !flying) { storySay([['YARWISH', 'Verdantia... yahan ki hawa hi alag hai.'], ['YARWISH', '(phone) Dost ne kaha: bank ka vault Friday ko khulega. Hum tayyar hain.']]); return 'pass'; }
      setObjective(flying ? 'Jahaz me ho — Verdantia pahunchne ka intezaar karo.' : 'Airport jao, Verdantia ka ticket lo aur jahaz me baitho.'); m.mark = flying ? null : [AIRPORTS.city.desk.x, AIRPORTS.city.desk.z]; } },
  { title: 'Police se Takkar', reward: 16000, where: () => villaMarker,
    start(m) { storySay([['YARWISH', 'Raza ne police ko mere peeche laga diya hai.'], ['YARWISH', 'Theek hai. 100 second zinda raho — phir dekhte hain.']]); setWantedMin(4); m.time = 100; },
    update(m) { setObjective('100 second tak zinda raho (4 stars).'); m.mark = null; if (m.time <= 0) { clearWanted(); storySay([['YARWISH', 'Police thak gayi. Main nahi.']]); return 'pass'; } } },
);

/* ---------- FINALE: THE BIG HEIST (any hero, after all three stories) ---------- */
// the last decision: three endings
const ENDINGS = [
  { title: 'BHAI-CHAARA', desc: 'Paisa teeno mein barabar baanto. Har kisi ko +$80,000', end: 'Teen dost, ek shehar.', col: '#5fdc7a', lines: [['DANIYAL', 'Teen hisse. Barabar. Bas.'], ['YARWISH', 'Isi liye tu mera bhai hai.']], fn() { for (const k in players) if (players[k] !== P) players[k].money += 80000; addMoney(80000); } },
  { title: 'SHEHAR KE HERO', desc: 'Aadha paisa hospital ko daan karo. Police sab bhool jati hai, zindagi bhar muft ilaaj', end: 'Los Azules tumhe yaad rakhega.', col: '#4fb3ff', lines: [['DANIYAL', 'Yeh paisa logon ka tha. Aadha hospital jayega.'], ['JARVIS', 'Pehli baar kuch sahi kiya hai humne.']], fn() { addMoney(-Math.min(P.money, 125000)); clearWanted(); } },
  { title: 'AKELA BAADSHAH', desc: 'Sab paisa khud rakho: +$250,000. Lekin police ko khabar ho chuki hai', end: 'Taaj mila, dost gaye.', col: '#ff4d4d', lines: [['DANIYAL', 'Maaf karna. Is shehar ka ek hi baadshah hota hai.'], ['JARVIS', 'Bhaago! Kisi ne police ko bula liya hai!']], fn() { addMoney(250000); setWantedMin(4); } },
];
let ending = null; try { ending = localStorage.getItem('dsatcity_ending'); } catch (e) { /* storage blocked */ }
function pickEnding(i) {
  const o = ENDINGS[i]; shopNow = { id: 'done', name: '' }; closeShop(); ending = String(i); try { localStorage.setItem('dsatcity_ending', ending); } catch (e) { /* storage blocked */ }
  cutscene([orbitShot(P.pos.x, P.pos.z, 2.4, 6, 0.2, 1.4, 6, [o.lines[0]]), { from: [P.pos.x, 50, P.pos.z + 40], to: [P.pos.x, 130, P.pos.z + 120], look: [P.pos.x, 0, P.pos.z], dur: 6, lines: [o.lines[1]] }], () => { o.fn(); save(); saveAll(); banner('THE END: ' + o.title, o.end + ' Free roam jaari hai!', o.col, 7); });
}
const storyDone = (k) => progress[k] >= MISSIONS[k].length - 1;
const HEIST = { title: 'THE BIG HEIST', reward: 250000, finale: true, where: () => [SAFEHOUSE[0] + 4, SAFEHOUSE[1]],
  requires: () => ['daniyal', 'jarvis', 'yarwish'].every(storyDone),
  start(m) {
    m.data.phase = 0; m.data.drill = 0; m.data.bags = 0;
    gatherCrew(P.pos.x, P.pos.z);
    cutscene([
      orbitShot(P.pos.x, P.pos.z, 2.4, 6.5, 0, 0.9, 5, [['JARVIS', 'DSAT Central Bank. Raza ka saara paisa wahan ke vault me hai.'], ['DANIYAL', 'Guards, alarm, police... aur hum teen.']]),
      orbitShot(P.pos.x, P.pos.z, 3.5, 9, 0.9, 2.0, 5, [['YARWISH', 'Plan simple hai: guards hatao, vault drill karo, paisa uthao, police se bacho.'], ['JARVIS', 'Aur safehouse wapas. Koi hero banne ki koshish nahi.']]),
      { from: [BANK.x - 30, 22, BANK.z - 40], to: [BANK.x - 8, 12, BANK.z - 22], look: [BANK.x, 4, BANK.z], dur: 5, lines: [['DANIYAL', 'Chalo. Aaj Raza ka hisaab barabar.']] },
    ]);
  },
  update(m, dt) {
    const ph = m.data.phase;
    if (ph === 0) { setObjective(P.car ? 'DSAT Central Bank pahuncho.' : 'Gaari lo aur bank pahuncho.'); m.mark = [BANK.x, BANK.z]; m.markScale = 1.6;
      if (nearP(BANK.x, BANK.z, 10)) { m.data.phase = 1; m.data.g = enemyCrew('BANK GUARDS', 'guards', ring(BANK.x, BANK.z - 8, 11, 6)); setWantedMin(2); storySay([['GUARD', 'Ruko! Haath upar!'], ['DANIYAL', 'Maaf karna, aaj nahi.']]); } return; }
    if (ph === 1) { const left = crewLeft(m.data.g); setObjective('Bank guards ko hatao: ' + (6 - left.length) + ' / 6'); m.targets = left; m.mark = null;
      if (!left.length) { m.data.phase = 2; dropCrew(m.data.g); m.data.g = enemyCrew('RAZA KE AADMI', 'raza', ring(BANK.x, BANK.z - 10, 26, 4)); setWantedMin(3); storySay([['JARVIS', 'Ab vault! Drill lagao aur 40 second wahan raho.']]); } return; }
    if (ph === 2) { const inZone = !P.car && nearP(BANK.x, BANK.z, 4); if (inZone) m.data.drill += dt;
      setObjective('Vault drill: ' + Math.min(100, Math.round((m.data.drill / 40) * 100)) + '% ' + (inZone ? '' : '— vault darwaze par khade raho (gaari se bahar)')); m.mark = [BANK.x, BANK.z]; m.markScale = 0.9; m.targets = crewLeft(m.data.g);
      if (m.data.drill >= 40) { m.data.phase = 3; tone(300, 0.6, 0.3, 'sawtooth'); storySay([['YARWISH', 'Vault khul gaya! Teen bag — utha lo!']]); m.data.bagSpots = [[BANK.x - 3, BANK.z + 2], [BANK.x + 3, BANK.z + 2.5], [BANK.x, BANK.z + 4]]; } return; }
    if (ph === 3) { const s = m.data.bagSpots[m.data.bags]; setObjective('Paise ke bag uthao: ' + m.data.bags + ' / 3'); m.mark = s; m.markScale = 0.6; m.mark2 = m.data.bagSpots[m.data.bags + 1] || null;
      if (nearP(s[0], s[1], 2.2)) { m.data.bags++; sfx.pickup(); if (m.data.bags >= 3) { m.data.phase = 4; setWantedMin(4); dropCrew(m.data.g); storySay([['DANIYAL', 'Paisa mil gaya! Ab bhaago — gaari lo!'], ['JARVIS', 'Chaar star! Police helicopter bhi aa raha hai!']]); } } return; }
    if (ph === 4) { setObjective('Police se bacho — saare stars khatam karo.'); m.mark = null; if (wanted <= 0) { m.data.phase = 5; storySay([['JARVIS', 'Police peeche reh gayi. Safehouse chalo.']]); } return; }
    setObjective('Safehouse wapas jao.'); m.mark = SAFEHOUSE; m.markScale = 1.4;
    if (nearP(SAFEHOUSE[0], SAFEHOUSE[1], 6)) {
      m.data.phase = 6; gatherCrew(P.pos.x, P.pos.z);
      cutscene([
        orbitShot(P.pos.x, P.pos.z, 2.3, 6, 0.4, 1.5, 6, [['YARWISH', 'Dhai lakh dollar... Amenda ko kya bataun?'], ['DANIYAL', 'Bata dena bank ne loan de diya.']]),
        { from: [P.pos.x, 60, P.pos.z + 40], to: [P.pos.x, 140, P.pos.z + 120], look: [P.pos.x, 0, P.pos.z], dur: 6, lines: [['JARVIS', 'Raza Malik ka khel khatam. Los Azules ab hamara hai.']] },
      ], () => { if (mission && mission.def === HEIST) { passMission(); for (const k of ['daniyal', 'jarvis', 'yarwish']) progress[k] = MISSIONS[k].length; save(); openShop({ id: 'choice', name: 'AAKHRI FAISLA' }); } });
    }
  },
  cleanup(m) { dropCrew(m.data.g); },
};
for (const k of ['daniyal', 'jarvis', 'yarwish']) MISSIONS[k].push(HEIST);

// adaptive quality: lower render resolution / bloom when FPS drops, raise it back when smooth
let tuneT0 = 0, tuneN = 0, tuneSlow = 0;
function autoTune(now) {
  if (!started || paused || document.hidden) { tuneT0 = 0; return; }
  if (!tuneT0) { tuneT0 = now; tuneN = 0; return; }
  tuneN++; const span = now - tuneT0; if (span < 1500) return;
  const fps = tuneN * 1000 / span; tuneT0 = now; tuneN = 0;
  // Find out what is slow first. A slow processor is not helped by a blurred picture, so then there is less to draw; shadows always stay on.
  const busy = perf ? perf.state.js * fps / 1000 : 0, cpu = busy > 0.6;
  if (fps < 42) {
    tuneSlow++;
    if (cpu) {
      if (FX.level > 1) FX.level = 1; // the mirror on the road draws everything a second time
      else if (perf.state.k < 0.016) perf.state.k += 0.0035;
      else if (shadowStep < 4) shadowStep++;
      else if (PED_N > 20 && tuneSlow > 3) { PED_N = 20; TRAFFIC_N = 26; LOD_FAR = 60; if (roads) roads.max = 9; }
      else if (fps < 24 && SET.gfx !== 'high' && tuneSlow > 8) autoBloomOff = true;
    } else if (FX.level > 1) FX.level = 1;
    else if (SET.gfx !== 'high' && !autoBloomOff && fps < 32) autoBloomOff = true;
    else if (resScale > 0.8) { resScale = Math.max(0.78, resScale - 0.08); applyRes(); }
  } else if (fps > 57) {
    tuneSlow = 0; if (perf && perf.state.k > 0.009) perf.state.k -= 0.001;
    if (resScale < 1) { resScale = Math.min(1, resScale + 0.05); applyRes(); }
  }
}

/* ================= UI wiring ================= */
let chosen = 'daniyal';
document.querySelectorAll('.char').forEach((b) => b.addEventListener('click', () => { document.querySelectorAll('.char').forEach((x) => x.classList.remove('selected')); b.classList.add('selected'); chosen = b.dataset.k; }));
$('playButton').addEventListener('click', () => {
  lowGfx = $('lowGfx').checked; applyQuality(); if (lowGfx) { TRAFFIC_N = 24; PED_N = 18; if (roads) roads.max = 9; }
  initAudio(); P = players[chosen]; camYaw = P.face; started = true; updateHudStatic();
  $('startScreen').hidden = true; $('hud').hidden = false; if (isTouch) $('touch').hidden = false;
  relockMouse();
  for (let i = 0; i < 30; i++) maintainPopulation();
  banner('LOS AZULES', 'Playing as ' + P.def.name, P.def.color, 3);
  setTimeout(() => toast('Move the mouse to look around · Tab / 1-2-3 to switch characters', 5), 3200);
});
function setPaused(p) {
  paused = p; $('pauseMenu').hidden = !p;
  if (A.ctx) { if (p) A.ctx.suspend(); else A.ctx.resume(); }
  if (!p) relockMouse();
  last = performance.now();
}
$('resumeBtn').addEventListener('click', () => setPaused(false));
$('gfxBtn').addEventListener('click', () => { lowGfx = !lowGfx; applyQuality(); });
$('soundBtn').addEventListener('click', () => { A.on = !A.on; if (A.master) A.master.gain.value = A.on ? 0.55 : 0; $('soundBtn').textContent = 'SOUND: ' + (A.on ? 'ON' : 'OFF'); });
$('resetBtn').addEventListener('click', () => { try { for (const k of Object.keys(localStorage)) if (k.startsWith('dsatcity_') && k !== 'dsatcity_settings') localStorage.removeItem(k); } catch (e) { /* ignore */ } removeEventListener('beforeunload', saveAll); location.reload(); });
addEventListener('keydown', (e) => { if (e.code === 'KeyP' && started) setPaused(!paused); if (e.code === 'Escape' && started && !big.hidden) { big.hidden = true; } });

// warm up: populate a little so the title flyover has life
for (let i = 0; i < 18; i++) spawnTraffic(0);
for (let i = 0; i < 20; i++) spawnPed(false);
try {
  if (window.DSAT_TOWN) {
    const mx = mapC.getContext('2d');
    const tctx = ({ T, scene, camera, renderer, colliders, addCollider, lampSpots, HOUSES, WORKPLACES, SHOPS, DESI_MENUS, makeMarker, setMarker, makeHuman, animateHuman, peds, removePed, vehicles, damageVehicle, hurtPlayer, groundY, tone, setWork, createVehicle, addPalm, police: [blockMin(6) + 30, blockMin(2) + 30], extra: (x, z) => !!(prison && prison.inside(x, z)),
      audio: () => A.ctx, night: () => night, curHouse: () => (khirki && khirki.out ? null : curHouse), P: () => P, mapRect: (x, z, w, d, c) => { mx.fillStyle = c; mx.fillRect(x - MAP.minX, z - MAP.minZ, w, d); } });
    town = window.DSAT_TOWN.install(tctx); if (window.DSAT_PRISON) prison = window.DSAT_PRISON.install(tctx, town.kit); if (window.DSAT_CORAL) coral = window.DSAT_CORAL.install(tctx, town.kit);
    if (window.DSAT_VERDANTIA) try { const m2 = mapC2.getContext('2d'); verd = window.DSAT_VERDANTIA.install(Object.assign({}, tctx, { blockers, removeVehicle, old: VER.old, clinic: VER.clinic, map: (x, z, w, d, c) => { m2.fillStyle = c; m2.fillRect(x - MAP2.minX, z - MAP2.minZ, w, d); } }), town.kit); } catch (e) { console.warn('verdantia off', e); }
    const goTown = () => { if (curHouse || P.heli || P.ride) { toast('Go outside first', 2.5); return; } const [x, z] = town.spawn; if (P.car) { P.car.pos.set(x + 1.5, groundY(x, z), z); P.car.vel.set(0, 0, 0); P.car.heading = Math.PI; } else { P.pos.set(x, 0, z); P.y = groundY(x, z); P.vy = 0; P.face = Math.PI; } camYaw = Math.PI; };
    town.go = goTown; CHEATS.push({ code: 'SAKURA', num: '9200', desc: 'Travel to Sakura Town (or drive east past the city)', fn: goTown });
    const hop = (x, z, a) => () => { if (curHouse || P.car || P.heli || P.ride) { toast('Get out first', 2.5); return; } P.pos.set(x, 0, z); P.y = groundY(x, z); P.vy = 0; P.face = camYaw = a; };
    if (verd) CHEATS.push({ code: 'VERDE', num: '9950', desc: 'Visit Verdantia, the second city', fn: hop(-420, -4530, Math.PI / 2) });
    if (coral) CHEATS.push({ code: 'CORAL', num: '9400', desc: 'Visit Coral Plaza (murals, car park, old town)', fn: hop(-430, 219, -Math.PI / 2) });
    if (window.DSAT_LIFE) try {
      life = window.DSAT_LIFE.install(Object.assign({}, tctx, { aimBone, bonesOf, pointBlocked, axisGreen, greenLeft, blockMin, BLOCK, N, HALF, SHORE, WX, A, $, keys, players, roomLight, isSea, onPier, inBlock, dist2, noiseHit, emit, toast, banner, addMoney, showPrompt, roadSpot, fwdSpeed, enterVehicle, exitVehicle, closeShop, nosCap, undent, gps: (x, z) => { gpsWaypoint = x == null ? null : { x, z }; gpsCache = null; if (gpsWaypoint) setMarker(wpMarker, x, z); wpMarker.visible = false; } }), town.kit);
      CHEATS.push({ code: 'SUNSET', num: '9600', desc: 'Sunset Road: petrol pump, fire station, restaurant, club, clothes', fn: hop(320, -141, Math.PI / 2) }, { code: 'FOREST', num: '9700', desc: 'Forest camp behind Sunset Road', fn: hop(410, -236, Math.PI) }, { code: 'ISLAND', num: '9800', desc: 'Palm Island in the south sea', fn: hop(-180, 612, 0) });
    } catch (e) { console.warn('life off', e); }
    if (window.DSAT_JAIL && prison) try {
      jail = window.DSAT_JAIL.install(Object.assign({}, tctx, { enterHouse, leaveRoom() { curHouse = null; roomLight.intensity = 0; }, clearWanted() { if (wanted || heat) clearWanted(); }, wanted: () => wanted, collide: collideCircle, cuff: () => playerDown('CUFFED'), started: () => started && !CUT && !P.car && !curHouse && !mission && !switching, train() { SK.stamina = Math.min(100, SK.stamina + 2); }, panel: (s) => openShop(s), closePanel: () => closeShop(), removeVehicle, heroLook: (k) => (/^f:/.test(k) ? { rb: k.split(':')[1] || (k.split(':')[2] === '1' ? 'f04' : 'm01'), skin: 0xc08559, shirt: 0x2e86de, pants: 0x22262b, hair: 0x15110e, shoes: 0x111111, hairStyle: k.split(':')[2] === '1' ? 'long' : 'short' } : k === 'amenda' ? { rb: 'f05', tint: 0.6, skin: 0xe2ae8b, shirt: 0xb0124f, pants: 0xb0124f, hair: 0x3a1f10, hairStyle: 'long', dress: true } : Object.assign({ hero: true }, CHARS[k].look)), addHeat, addMoney, toast, banner, showPrompt, keys, get bol() { return bol; }, setCam: (y, p) => { camYaw = y; camPitch = p; } }), town.kit, prison);
      STATION_OFFICERS.length = 0; // jail.js puts its own officers behind the desks
      CHEATS.push({ code: 'JAIL', num: '9900', desc: 'Get locked up in the state prison (bail, wait or pick the lock)', fn: () => { if (curHouse || P.car || P.heli || P.ride || mission) { toast('Get out first', 2.5); return; } jail.lock(); } });
    } catch (e) { console.warn('jail off', e); }
    CHEATS.push({ code: 'BOAT', num: '9500', desc: 'Go to the boats at the pier', fn: hop(PIER.x + 3.8, SHORE + 30, 0) });
    if (prison) CHEATS.push({ code: 'PRISON', num: '9300', desc: 'Visit the State Prison', fn: () => { if (curHouse || P.car || P.heli || P.ride) { toast('Get out first', 2.5); return; } P.pos.set(310, 0, 74); P.y = 0; P.face = camYaw = Math.PI / 2; } });
  }
} catch (e) { console.warn('town off', e); }
loadAll();
try {
  if (window.DSAT_GFX) {
    const gctx = { window: () => khirki && khirki.focus, T, scene, camera, renderer, sky, skyMat, sun, headSpot, volFogMat, gradeMat, REFL, bloom, WX, STYLES, blockers, lampSpots, groundY, rebuildEnv, tfbm, wetRoughTex,
      night: () => night, curHouse: () => (khirki && khirki.out ? null : curHouse), lowGfx: () => lowGfx, quality: () => (lowGfx ? 0 : !fxActive() ? 35 : FX.level > 1 ? 260 : 110), onClose: (err) => { last = performance.now(); for (const k in keys) keys[k] = false; fireHeld = aimHeld = false; if (err) toast(err, 4); uiClosed(); },
      mats: { asphalt: asphalt.material, walk: walkMat, sand: sand.material, buildings: buildingMats, palmLeaf: palmParts.leaf, grass: [groundMesh.material], wood: [], concrete: [] } };
    const seen = new Set([groundMesh.material]);
    scene.traverse((o) => { const m = o.material; if (!m || Array.isArray(m) || seen.has(m) || !m.map) return; seen.add(m); if (m.map === parkGrassTex) gctx.mats.grass.push(m); else if (m.map === woodTex) gctx.mats.wood.push(m); else if (m.map === concreteTex) gctx.mats.concrete.push(m); });
    gfx = window.DSAT_GFX.install(gctx);
    if (window.DSAT_PT) photo = window.DSAT_PT.create(gctx, gfx);
  }
} catch (e) { console.warn("graphics pack off", e); }
function togglePhoto() {
  if (!photo || !started) return;
  if (!photo.state.active && (switching || playerDownT > 0 || CUT)) return;
  if (!photo.state.active && mpOn()) { toast("Leave the online room first: photo mode freezes the game", 3.5); return; }
  if (paused) setPaused(false);
  if (!photo.toggle()) toast(photo.state.error, 4);
}
addEventListener("keydown", (e) => {
  if (photo && photo.state.active) { if (e.code === "KeyL" || e.code === "Escape") { e.preventDefault(); photo.close(); } if (e.code !== "F5" && e.code !== "F12") e.stopImmediatePropagation(); return; }
  if (e.code === "KeyL" && !e.repeat && !cheatOpen && !talkOpen && !shopOpen && !setOpen && !chatOpen && !mpOpen && !phoneOpen && !modeOpen) togglePhoto();
}, true);
$("photoBtn").addEventListener("click", togglePhoto);
const mapAt = (id, x, z, w, d, c) => { const r = REG.find((q) => q.id === id), q = id === 'city' ? mapC.getContext('2d') : id === 'ver' ? mapC2.getContext('2d') : r.map.c.getContext('2d'), m = id === 'city' ? MAP : r.map.m; q.fillStyle = c; q.fillRect(x - m.minX, z - m.minZ, w, d); };
if (window.DSAT_LANDS && town) try {
  lands = window.DSAT_LANDS.install({ T, scene, camera, colliders, blockers, addCollider, vehicles, peds, removePed, removeVehicle, createVehicle, makeHuman, animateHuman, setWork, mapAt, towns: TOWNS, night: () => night, curHouse: () => (khirki && khirki.out ? null : curHouse), P: () => P }, town.kit);
} catch (e) { console.warn('lands off', e); }
if (window.DSAT_TRAIN && town) try {
  rail = window.DSAT_TRAIN.install({ T, scene, camera, keys, SHOPS, makeMarker, setMarker, pointBlocked, groundY, toast, banner, addCollider, P: () => P, curHouse: () => (khirki && khirki.out ? null : curHouse), wanted: () => wanted, down: () => playerDownT > 0,
    countries: Object.keys(AIRPORTS).map((id) => ({ id, name: regionName(id), z: AIRPORTS[id].desk.z })),
    mapAt,
    enter(room) { curHouse = room; fireHeld = false; }, leave(room) { if (curHouse === room) curHouse = null; },
    sit: (c, s) => { sitInPlane(c, s); camPitch = 0.2; }, place: placeSeated, fill: seatPassengers, clear: clearPassengers, stand() { P.seat = null; if (P.human.userData.model) P.human.userData.model.position.y = 0; }, face(a) { P.face = camYaw = a; camPitch = 0.14; },
    lamp(p, k) { if (p) roomLight.position.set(p[0], p[1], p[2]); roomLight.intensity = k; }, prompt: (t) => showPromptOnce(t), horn: () => { tone(330, 0.5, 0.12, 'triangle'); tone(415, 0.6, 0.1, 'triangle'); }, clack: () => { noiseHit(0.05, 420, 0.12); setTimeout(() => noiseHit(0.05, 380, 0.09), 130); },
    man(rb, x, z, face, kind) { const fem = rb[0] === 'f', h = makeHuman({ rb, skin: 0xc08559, shirt: 0x8a4f6a, pants: 0x2f3f5a, hair: 0x15110e, shoes: 0x222222, hairStyle: fem ? 'long' : 'short', beard: false }), p = { isPed: true, local: true, h, bx: 0, bz: 0, t: 0, dir: 1, speed: 0, state: 'post', timer: 0, pos: new T.Vector3(x, 0, z), vel: new T.Vector3(), phase: 0, female: fem, name: 'Musafir' }; h.position.copy(p.pos); h.rotation.y = face; scene.add(h); h.traverse((o) => (o.userData.entity = p)); peds.push(p); setWork(p, kind); return p; },
    unman(p) { if (peds.includes(p)) removePed(p); } }, town.kit);
} catch (e) { console.warn('train off', e); }
if (window.DSAT_TAXI) try {
  const cityPlaces = () => [['✈ Airport', -455, AIRPORTS.city.desk.z], ['🚆 Railway station', -421, AIRPORTS.city.desk.z - 14], ['🏥 Hospital', blockMin(1) + 30, blockMin(1) - 4], ['👮 Police station', blockMin(6) + 30, blockMin(2) - 4], ['🏙 DSAT Tower', blockMin(4) + 30, blockMin(3) - 4], ['🌳 Central Park', blockMin(2) + 30, blockMin(3) - 4], ["🏡 Yarwish ka ghar", blockMin(0) + 30, blockMin(7) - 4], ['🔧 Jarvis ka garage', blockMin(7) + 30, blockMin(4) - 4], ['🎡 Vesper Pier', PIER.x, SHORE - 26], ['🌇 Sunset Road', 320, -145], ['🌸 Sakura Town', town ? town.spawn[0] : 528, town ? town.spawn[1] : 296], ['🎨 Coral Plaza', -430, 221], ['⛓ State Prison', 297, 66]];
  const awayPlaces = (r) => { const zc = (r.z0 + r.z1) / 2, ap = AIRPORTS[r.id], l = [['✈ Airport', -455, ap ? ap.desk.z : zc], ['🚆 Railway station', -421, (ap ? ap.desk.z : zc) - 14]]; if (r.id === 'ver') l.push(['🧺 Bazaar', -272, -4598], ['⛪ Cathedral', -204, -4598], ['🏨 Resort', -136, -4666], ['🏥 Clinic', -340, -4598], ['🏖 Beach', 230, -4640], ['🌊 Lighthouse', 230, -4790]); else { const c = r.clinic && r.clinic(); l.push(['🏘 Bazaar', -272, zc - 48], ['🛣 Sheher ka doosra kona', -170, zc - 48]); if (c) l.push(['🏥 Clinic', c.x, c.z]); } return l; };
  taxi = window.DSAT_TAXI.install({ $, vehicles, peds, keys, angDiff, toast, banner, showPrompt, addMoney, pointBlocked, isSea, inBlock, groundY, createVehicle, removeVehicle, driveVehicle, startRide, endRide, nearestVehicle, closePhone, renderPhone, roadChaser(v, dt, to, sp, flee) { if (!v.ai) v.ai = { i: clamp(Math.round((v.pos.x + HALF) / CELL), 0, N), j: clamp(Math.round((v.pos.z + HALF) / CELL), 0, N), dx: 0, dz: 0 }; updateRoadChaser(v, dt, to, sp, flee); }, worldCollide: vehicleWorldCollide, P: () => P, curHouse: () => (khirki && khirki.out ? null : curHouse), flying: () => flying, gps: () => gpsWaypoint,
    clearGps() { gpsWaypoint = null; wpMarker.visible = false; gpsCache = null; }, openMap() { if ($('bigMap').hidden) toggleBigMap(); }, mapOpen: () => !$('bigMap').hidden, honk: () => sfx.horn(0.4), beep: () => tone(660, 0.12, 0.15), inGrid: (x, z) => Math.abs(x) < HALF + 8 && Math.abs(z) < HALF + 8,
    places() { const r = regionAt(P.pos.x, P.pos.z), l = r ? awayPlaces(r) : cityPlaces(), t = r ? null : gpsTarget0() || (nextMarker.visible ? nextMarker.position : null); if (gpsWaypoint && regionAt(gpsWaypoint.x, gpsWaypoint.z) === r) l.unshift(['📍 Mera GPS point', gpsWaypoint.x, gpsWaypoint.z, 2]); if (t && !regionAt(t.x, t.z)) l.unshift(['⭐ Mission ki jagah', t.x, t.z, 1]); return l; } });
} catch (e) { console.warn('taxi off', e); }
if (window.DSAT_PERF) try { perf = window.DSAT_PERF.install({ T, scene, camera, P: () => P, window: () => khirki && khirki.focus }); perf.tidy(); } catch (e) { console.warn('perf off', e); }
if (window.DSAT_4D) try {
  fourd = window.DSAT_4D.install({ T, camera, canvas: renderer.domElement, on: SET.fx4, low: () => lowGfx, touch: () => isTouch, audio: () => A.ctx && A.on && A.ctx.state === 'running' ? A : null, shake: () => shake, P: () => P, room: () => !!curHouse, heli: () => HELI.vel, aim: () => aimHeld,
    live: () => started && !paused && !cheatOpen && !CUT && !switching && !flying && $('bigMap').hidden, rain: () => WX.rain, cold: () => { const q = P.car ? P.car.pos : P.pos, r = regionAt(q.x, q.z); return !!r && r.id === 'frost'; }, fire: () => flashes.length > 0 });
  CHEATS.push({ code: '4D', num: '4040', desc: '4D effects on / off', fn: () => { SET.fx4 = !SET.fx4; saveSettings(); fourd.set(SET.fx4); toast('4D ' + (SET.fx4 ? 'ON' : 'OFF'), 2); } });
} catch (e) { console.warn('4d off', e); }
if (window.DSAT_DRIFT) try { drift = window.DSAT_DRIFT.install({ groundY, T, scene, A, angDiff, emit, addMoney, nosCap, toast, P: () => P }); } catch (e) { console.warn('drift off', e); }
if (window.DSAT_SPLASH) try { splash = window.DSAT_SPLASH.install({ T, WX, tfbm, HALF, ROAD, inBlock, peds, vehicles, velOf, keys, noiseHit, P: () => P, bol: () => bol, curHouse: () => (khirki && khirki.out ? null : curHouse), pool: (n) => particlePool(n, smokeTex, T.NormalBlending) }); } catch (e) { console.warn('splash off', e); }
if (window.DSAT_BOL) try {
  bol = window.DSAT_BOL.install({ T, camera, peds, vehicles, keys, P: () => P, wanted: () => wanted, night: () => night, rain: () => WX.rain, voiceOn: () => talkVoiceOn && A.on, jail: () => jail, busy: () => !started || paused || !!CUT || talkOpen || shopOpen || switching || playerDownT > 0 || cheatOpen || subT > 0 || !!flying || !!(rail && rail.riding) });
} catch (e) { console.warn('bol off', e); }
rebuildEnv(); updateSky(0);
$('loading').textContent = 'Ready.';
requestAnimationFrame(loop);
window.addEventListener('error', (e) => console.log('GAME_ERROR ' + e.message + ' @' + e.lineno));
window.addEventListener('error', (e) => console.log('GAME_ERROR ' + e.message + ' @' + e.lineno));
window.addEventListener('error', (e) => console.log('GAME_ERROR ' + e.message + ' @' + e.lineno));
try {
  const big = Object.assign({}, { window: () => khirki && khirki.focus, T, scene, camera, colliders, addCollider, HOUSES, players, vehicles, peds, amenda, pals, makeHuman, animateHuman, setWork, createVehicle, removePed, removeVehicle, spawnPedAt, groundY, enterHouse, toast, banner, blockMin, P: () => P, curHouse: () => (khirki && khirki.out ? null : curHouse), mission: () => mission, switching: () => !!switching, collide: collideCircle, min: () => gameMin, cityView: cityViewTex, light: (x, y, z) => roomLight.position.set(x, y, z), home: AMENDA_HOME, talkH: () => (talkOpen && talkWith && talkWith.h) || null, setCam: (y, p) => { camYaw = y; camPitch = p; }, raised: (x, z) => { const a = roads && roads.height(x, z); return a != null ? a : homes && homes.height(x, z); } });
  if (window.DSAT_ROADS && town) { try { roads = window.DSAT_ROADS.install(Object.assign({}, big, { town: (i) => i ? lands && lands.all[['', 'sand', 'frost', 'neon'][i]] : verd }), town.kit); } catch (e) { console.warn('roads off', e); } }
  if (window.DSAT_GHAR && town) { try { homes = window.DSAT_GHAR.install(big, town.kit); } catch (e) { console.warn('homes off', e); } }
  CHEATS.push({ code: 'HIGHWAY', num: '9600', desc: 'Go to highway M1', fn: () => { const q = P.car; if (curHouse || P.heli || P.ride) { toast('Get out first', 2.5); return; } if (q) { q.pos.set(-731, 0, 30); q.heading = camYaw = Math.PI; q.vel.set(0, 0, 0); } else { P.pos.set(-746, 0, 30); P.y = 0; P.face = camYaw = Math.PI; } } });
} catch (e) { console.warn('roads and homes off', e); }
if (window.DSAT_KHIRKI) try { // real views through the windows
  const K = khirki = window.DSAT_KHIRKI.install({ T, scene, camera, renderer, sun, sky, REFL, WX, rain: rainLines, perf: () => perf, P: () => P, curHouse: () => curHouse });
  if (homes) homes.windows(K); const UP = { loft: 38, apartment: 5.6, villa: 6.2 };
  for (const [h, win, bars] of WINS) { if (h.id === 'police' && jail) continue; if (K.rooms[h.id]) { win.visible = false; if (bars) for (const b of bars) if (b) b.visible = false; continue; } const f = h.outFace, d = h.id === 'villa' ? 3.6 : 0.7; if (h.id === 'terminal') K.add(h.id, [win], [h.out[0] - 27, 5, h.out[1]], -Math.PI / 2); else K.add(h.id, [win], [h.out[0] + Math.sin(f) * d, UP[h.id] || 2.6, h.out[1] + Math.cos(f) * d], f); }
} catch (e) { console.warn('windows off', e); khirki = null; }
try {
  const PL = { hospital: () => [blockMin(1) + 30, blockMin(1) - 4], police: () => [blockMin(6) + 30, blockMin(2) - 4], show: () => [SHOPS[0].x, SHOPS[0].z], repair: () => [SHOPS[1].x, SHOPS[1].z], mod: () => [SHOPS[2].x, SHOPS[2].z], airport: () => [-455, AIRPORTS.city.desk.z], station: () => [-421, AIRPORTS.city.desk.z - 14], prison: () => [297, 66], villa: () => [blockMin(0) + 30, blockMin(7) - 4], beach: () => [PIER.x, SHORE - 26], daniyal: () => homes && homes.at('daniyal'), jarvis: () => homes && homes.at('jarvis'), highway: () => roads && roads.start };
  if (window.DSAT_BAAT) baat = window.DSAT_BAAT.install({ clock: () => $('clock').textContent, night: () => night > 0.5, rain: () => WX.rain || 0, money: () => P.money, wanted: () => wanted, hero: () => cap(P.def.name), pos: () => [P.pos.x, P.pos.z], place: (id) => { try { return PL[id] ? PL[id]() : null; } catch (e) { return null; } } });
} catch (e) { console.warn('baat off', e); }
window.__dsat = { node, get khirki() { return khirki; }, get perf() { return perf; }, composer, FX, scene0: scene, get tune() { return { resScale, autoBloomOff, shadowStep, level: FX.level, PED_N, TRAFFIC_N, shadows: renderer.shadowMap.enabled }; }, fxOff(v) { autoBloomOff = v; }, get fourd() { return fourd; }, get roads() { return roads; }, get homes() { return homes; }, amenda, switchTo, get switching() { return !!switching; }, get min() { return gameMin; }, get baat() { return baat; }, pals, get contacts() { return CONTACTS; }, get gps() { return gpsWaypoint; }, pedAt: spawnPedAt, key: (c) => dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true })), phoneCall: (k) => { openPhone(); phoneCall({ key: k, name: k[0].toUpperCase() + k.slice(1), letter: k[0].toUpperCase(), color: '#888' }); }, talk: { get open() { return talkOpen; }, get who() { return talkWith; }, send: talkSend, close: closeTalk }, get why() { return [paused, !!switching, !!P.car, playerDownT, downKind, +camYaw.toFixed(2), !!P.seat, !!P.ride, !!P.heli, !!P.soaring, flying ? 1 : 0, JSON.stringify(keys)]; }, get lands() { return lands; }, get rail() { return rail; }, get taxi() { return taxi; }, toggleVehicle, get verd() { return verd; }, colliders, PLANES, planeInteract, fly(id, to) { ticket = { from: id, to }; boardPlane(PLANES[id]); }, get flying() { return flying; }, get splash() { return splash; }, get drift() { return drift; }, get jail() { return jail; }, get bol() { return bol; }, playerDown, tryDoor, respawnPlayer, get wanted() { return wanted; }, get house() { return curHouse && curHouse.id; }, setWeapon(w) { P.weapon = w; }, get life() { return life; }, WX, STATIONS, nextStation, get station() { return A.radio ? radioSt().name : null; }, A, openEnding() { openShop({ id: 'choice', name: 'AAKHRI FAISLA' }); }, get ending() { return ending; }, get cut() { return !!CUT; }, get shop() { return shopNow && shopNow.id; }, openShop, closeShop, SHOPS, HOUSES, exitHouse, get camYaw() { return camYaw; }, get isTouch() { return isTouch; }, get mouseLocked() { return pointerLocked; }, players, vehicles, peds, get P() { return P; }, get frames() { return frames; }, scene, renderer, camera, get gfx() { return gfx; }, get photo() { return photo; }, makeHuman, animateHuman, get town() { return town; }, get prison() { return prison; }, get coral() { return coral; }, createVehicle, enterVehicle, exitVehicle, enterHeli, HELI, keys, isSea, groundY, openWeaponWheel, closeWeaponWheel, toggleTow, get prompt() { return promptText; }, step(s) { for (let t = 0; t < s; t += 0.05) update(0.05); }, get P2() { return { x: Math.round(P.pos.x), y: +P.y.toFixed(1), z: Math.round(P.pos.z), swim: !!P.swim, car: P.car && P.car.kind, heli: !!P.heli, hp: Math.round(P.health) }; }, RBX, makeCar(k, c) { const v = makeCar(k, c); upgradeCar(v, k); return v; }, T, look(x, z, yaw, pitch) { P.pos.set(x, 0, z); P.y = groundY(x, z); P.face = camYaw = yaw; camPitch = pitch == null ? 0.12 : pitch; }, enter(h) { enterHouse(h); }, setWeather, setTime(m) { gameMin = m; }, get fx() { return { level: FX.level, on: fxActive(), res: resScale }; } };
}
})();
