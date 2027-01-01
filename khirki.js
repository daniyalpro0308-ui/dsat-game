/* DSAT CITY: real windows. The room is far away from the city, so a second camera stands at the true place of the window outside and
   shows what is there right now: traffic, people, weather, day and night. Move your head and the view moves like through real glass. */
window.DSAT_KHIRKI = { install(ctx) {
  'use strict';
  const { T, scene, camera, renderer, sun, sky, REFL } = ctx, PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), WIN = {}, st = { drawn: 0, ms: 0, every: 1, calls: 0, rect: null };
  const rt = new T.WebGLRenderTarget(1024, 512, { type: T.HalfFloatType, samples: 2 }), cam = new T.PerspectiveCamera(); cam.matrixAutoUpdate = cam.matrixWorldAutoUpdate = false;
  const bias = new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1), texM = new T.Matrix4(), G = new T.Matrix4(), A = new T.Matrix4(), V = new T.Vector4(), N = new T.Vector3(), C = new T.Vector3(), pl = new T.Plane(), q0 = new T.Quaternion(), q1 = new T.Quaternion(), cc = new T.Color(), eye = new T.Vector3();
  const mat = new T.ShaderMaterial({ toneMapped: false, uniforms: { tView: { value: rt.texture }, texM: { value: texM }, rain: { value: 0 }, time: { value: 0 }, wet: { value: new T.Vector2() } },
    vertexShader: 'uniform mat4 texM; varying vec4 vT; varying vec3 vW; varying vec3 vN; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vT = texM * w; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D tView; uniform float rain, time; varying vec4 vT; varying vec3 vW; varying vec3 vN;
      float h1(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      vec3 drops(vec2 p, float s){ p *= s; p.y += time * 0.35 * h1(vec2(floor(p.x), s)) * s * 0.06; vec2 c = floor(p), f = fract(p) - 0.5; float a = h1(c), r = 0.1 + 0.22 * h1(c + 7.0); vec2 d = f - (vec2(h1(c + 3.0), h1(c + 5.0)) - 0.5) * 0.4; float k = step(a, rain * 0.7) * smoothstep(r, r * 0.55, length(d)); return vec3(d * k, k); }
      void main(){
        vec2 uv = vT.xy / vT.w; float shine = 0.0;
        if (rain > 0.02) { vec3 a = drops(vW.xy, 7.0), b = drops(vW.xy + 3.7, 15.0); uv -= a.xy * 0.16 + b.xy * 0.08; shine = (a.z * max(0.0, a.y) + b.z * max(0.0, b.y)) * 0.5; }
        vec3 c = texture2D(tView, clamp(uv, 0.002, 0.998)).rgb;
        float f = pow(1.0 - abs(dot(normalize(cameraPosition - vW), vN)), 4.0);
        c = mix(c * vec3(0.95, 0.985, 0.98), vec3(0.3, 0.28, 0.25), f * 0.4) + shine;
        gl_FragColor = vec4(c, 1.0);
        #include <encodings_fragment>
      }` });
  mat.color = new T.Color(0x8fb0c4); let cur = null, n = 0, shN = 0, shadow = null, fresh = true;
  // room: the house id. meshes: panes on one wall that looks to -z. at: where the middle of that wall is outside, f: where it looks (0 = +z)
  function add(room, meshes, at, f) {
    const b = new T.Box3(); for (const m of meshes) { m.updateWorldMatrix(true, false); m.geometry.computeBoundingBox(); b.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld)); m.material = mat; m.castShadow = false; } const c = b.getCenter(new T.Vector3());
    WIN[room] = { meshes, b, c, at: new T.Vector3(...at), f, to: new T.Matrix4().makeTranslation(...at).multiply(new T.Matrix4().makeRotationY(f + PI)).multiply(new T.Matrix4().makeTranslation(-c.x, -c.y, -c.z)), dir: new T.Vector3(Math.sin(f), 0, Math.cos(f)) };
  }
  const active = () => { const h = ctx.curHouse(), w = h && WIN[h.id] || null; if (w !== cur) { cur = w; fresh = true; } return w; };
  // run the outside world as if you stood at the window, so that its cars, people and streets are awake
  const c0 = new T.Vector3(), p0 = new T.Vector3(); let out = false;
  function outside(fn, move) { const w = active(); if (!w || out) return fn(); const p = ctx.P().pos; c0.copy(camera.position); p0.copy(p); camera.position.copy(w.at); if (move) p.set(w.at.x, 0, w.at.z); out = true; try { fn(); } finally { out = false; camera.position.copy(c0); camera.updateMatrixWorld(); if (move) p.copy(p0); } }
  function rect(w) { // the part of the screen the window covers, a bit more for quick turns
    A.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); let x0 = 9, x1 = -9, y0 = 9, y1 = -9, behind = 0; for (let i = 0; i < 4; i++) { V.set(i & 1 ? w.b.max.x : w.b.min.x, i & 2 ? w.b.max.y : w.b.min.y, w.c.z, 1).applyMatrix4(A); if (V.w < 0.05) { behind++; continue; } x0 = Math.min(x0, V.x / V.w); x1 = Math.max(x1, V.x / V.w); y0 = Math.min(y0, V.y / V.w); y1 = Math.max(y1, V.y / V.w); }
    if (behind === 4) return null; if (behind) { x0 = y0 = -1.3; x1 = y1 = 1.3; } if (x1 < -1 || x0 > 1 || y1 < -1 || y0 > 1) return null; const m = 0.04; return [clamp(x0 - m, -1.3, 1), clamp(x1 + m, -1, 1.3), clamp(y0 - m, -1.3, 1), clamp(y1 + m, -1, 1.3)];
  }
  function render() { // just before the normal picture
    const w = active(); if (!w) return false; camera.updateMatrixWorld(); const r = rect(w); st.rect = r; if (!r) return false; mat.uniforms.time.value = performance.now() / 1000 % 1000; mat.uniforms.rain.value = ctx.WX.rain;
    q1.setFromRotationMatrix(camera.matrixWorld); if (!fresh && ++n % st.every && q1.angleTo(q0) < 0.15) return false; q0.copy(q1); const t0 = performance.now();
    const sx = 2 / (r[1] - r[0]), sy = 2 / (r[3] - r[2]), P = cam.projectionMatrix; A.set(sx, 0, 0, -(r[0] + r[1]) / 2 * sx, 0, sy, 0, -(r[2] + r[3]) / 2 * sy, 0, 0, 1, 0, 0, 0, 0, 1); P.multiplyMatrices(A, camera.projectionMatrix);
    texM.copy(bias).multiply(P).multiply(camera.matrixWorldInverse); cam.matrixWorld.multiplyMatrices(w.to, camera.matrixWorld); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); cam.far = camera.far; eye.setFromMatrixPosition(cam.matrixWorld);
    // nothing on this side of the glass (the house itself) may be in the picture: the near plane lies in the window
    pl.setFromNormalAndCoplanarPoint(w.dir, w.at).applyMatrix4(cam.matrixWorldInverse); const e = P.elements; cam.projectionMatrixInverse.copy(P).invert(); const I = cam.projectionMatrixInverse.elements, cp = (i) => I[i] * pl.normal.x + I[i + 1] * pl.normal.y + I[i + 2] * pl.normal.z + I[i + 3] * pl.constant; V.set(Math.sign(cp(0)), Math.sign(cp(4)), 1, 1).applyMatrix4(cam.projectionMatrixInverse); const k = 2 / (pl.normal.x * V.x + pl.normal.y * V.y + pl.normal.z * V.z + pl.constant * V.w);
    e[2] = pl.normal.x * k - e[3]; e[6] = pl.normal.y * k - e[7]; e[10] = pl.normal.z * k - e[11]; e[14] = pl.constant * k - e[15]; cam.projectionMatrixInverse.copy(P).invert();
    // the sun and its shadows move to the street for this picture, with their own shadow map
    const s = sun.shadow, sp = sun.position.clone(), tp = sun.target.position.clone(), map = s.map, sm = s.matrix, need = renderer.shadowMap.needsUpdate; if (!shadow) shadow = { map: null, matrix: new T.Matrix4() }; C.copy(w.at).addScaledVector(w.dir, 40); C.y = 0; N.copy(C).sub(tp); sun.position.add(N); sun.target.position.add(N); s.map = shadow.map; s.matrix = shadow.matrix; renderer.shadowMap.needsUpdate = fresh || shN++ % (st.ms > 18 ? 8 : 3) === 0;
    const skyP = sky.position.clone(), rl = ctx.rain, rv = rl.visible, rp = rl.position.clone(), ro = REFL.reflOn.value, rw = REFL.wet.value, old = renderer.getRenderTarget(); sky.position.copy(eye); rl.visible = ctx.WX.rain > 0.02; rl.position.set(w.at.x + w.dir.x * 14, w.at.y - 12, w.at.z + w.dir.z * 14); REFL.reflOn.value = 0; REFL.wet.value = Math.min(1, ctx.WX.rain * 1.4); if (ctx.perf()) ctx.perf().eye(eye.x, eye.y, eye.z, st.ms > 18 ? 0.02 : 0.014);
    renderer.getClearColor(cc); const ca = renderer.getClearAlpha(); renderer.setClearColor(scene.fog.color, 1); renderer.setRenderTarget(rt); renderer.clear();
    try { renderer.render(scene, cam); st.calls = renderer.info.render.calls; } finally {
      renderer.setRenderTarget(old); renderer.setClearColor(cc, ca); shadow.map = s.map; s.map = map; s.matrix = sm; sun.position.copy(sp); sun.target.position.copy(tp); sun.updateMatrixWorld(); sun.target.updateMatrixWorld(); sky.position.copy(skyP); sky.updateMatrixWorld(); rl.position.copy(rp); rl.visible = rv; REFL.reflOn.value = ro; REFL.wet.value = rw; renderer.shadowMap.needsUpdate = need; if (ctx.perf()) ctx.perf().eye(); }
    fresh = false; st.drawn++; const ms = performance.now() - t0; st.ms += (ms - st.ms) * 0.15; st.every = st.ms < 7 ? 1 : st.ms < 18 ? 2 : st.ms < 30 ? 3 : 4; return true;
  }
  return { add, render, outside, active, rooms: WIN, state: st, rt, mat, get out() { return out; }, get focus() { const w = active(); return w ? w.at : null; } };
} };
