/* DSAT CITY path-traced photo mode (key L). Freezes the game, copies the triangles around the camera into a BVH,
   and path traces them on the graphics card: soft sun shadows, bounced light, real reflections, glowing windows and lamps.
   The picture starts noisy and gets cleaner the longer you wait. Needs WebGL 2 with float render targets. */
window.DSAT_PT = { create(ctx, gfx) {
  'use strict';
  const { T, scene, camera, renderer } = ctx;
  const MAX_TRI = 420000, LAYER = 512, MAX_LAYERS = 64, TARGET = 600, W = 4096;
  const S = { active: false, busy: false, samples: 0, tris: 0, error: '' };
  let res = null, bar = null, hudWas = false;

  /* ---------- scene -> triangles ---------- */
  function collect() {
    scene.updateMatrixWorld(true);
    const eye = camera.getWorldPosition(new T.Vector3()), list = [], sph = new T.Sphere(), box = new T.Box3();
    (function walk(o) {
      if (!o.visible) return;
      if (o.isMesh && !o.isSprite && o !== ctx.sky && o.geometry.attributes.position) {
        const m0 = Array.isArray(o.material) ? o.material[0] : o.material;
        if (m0 && !m0.isShaderMaterial && m0.visible !== false && m0.blending !== T.AdditiveBlending && !(m0.transparent && m0.opacity < 0.05)) {
          let d = 0;
          if (!o.isInstancedMesh) { if (o.isSkinnedMesh) d = eye.distanceTo(sph.center.setFromMatrixPosition(o.matrixWorld)); else { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); sph.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld); d = Math.max(0, eye.distanceTo(sph.center) - sph.radius); } }
          const g = o.geometry, tris = (g.index ? g.index.count : g.attributes.position.count) / 3, big = Array.isArray(o.material) && ctx.mats.buildings.includes(o.material[0]);
          if (d < 750 && !(tris > 2500 && d > 60 && !o.isInstancedMesh)) list.push({ o, d: big || m0 === ctx.mats.asphalt || m0 === ctx.mats.walk ? d - 1000 : d });   // the city itself first, far-away detailed models are skipped
        }
      }
      for (const c of o.children) walk(c);
    })(scene);
    list.sort((a, b) => a.d - b.d);
    let cap = 0; for (const { o } of list) cap += ((o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : 1);
    cap = Math.min(MAX_TRI, Math.ceil(cap)); const P = new Float32Array(cap * 9), N = new Float32Array(cap * 9), UV = new Float32Array(cap * 6), MI = new Uint16Array(cap), CO = new Float32Array(cap); let n = 0;
    const mats = [], matId = new Map(), layers = [], layId = new Map();
    const cv = document.createElement('canvas'); cv.width = cv.height = LAYER; const cx = cv.getContext('2d', { willReadFrequently: true });
    function layer(t) {
      if (!t || !t.image) return -1; const key = t.image; if (layId.has(key)) return layId.get(key);
      if (layers.length >= MAX_LAYERS) return -1; let id = -1;
      try { cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, LAYER, LAYER); if (t.flipY) cx.setTransform(1, 0, 0, -1, 0, LAYER); cx.drawImage(t.image, 0, 0, LAYER, LAYER); layers.push(cx.getImageData(0, 0, LAYER, LAYER).data); id = layers.length - 1; } catch (e) { /* unreadable picture: use the plain colour */ }
      layId.set(key, id); return id;
    }
    const avg = (t) => { try { cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, 8, 8); cx.drawImage(t.image, 0, 0, 8, 8); const p = cx.getImageData(0, 0, 8, 8).data; let r = 0, g = 0, b = 0, a = 0; for (let i = 0; i < 256; i += 4) { const w = p[i + 3]; r += p[i] * w; g += p[i + 1] * w; b += p[i + 2] * w; a += w; } return a ? [r / a / 255, g / a / 255, b / a / 255] : [1, 1, 1]; } catch (e) { return [0.6, 0.6, 0.6]; } };
    const wet = layer(ctx.wetRoughTex); for (const m of [ctx.mats.asphalt, ctx.mats.walk, ...ctx.mats.buildings]) for (const t of [m.map, m.emissiveMap, m.roughnessMap, m.normalMap]) layer(t);   // slots for the city are reserved first
    function material(m) {
      if (matId.has(m)) return matId.get(m);
      const c = m.color || new T.Color(1, 1, 1), basic = !!m.isMeshBasicMaterial, paint = basic && m.polygonOffset, e = m.emissive, k = m.emissiveIntensity == null ? 1 : m.emissiveIntensity;
      const map = layer(m.map), em = layer(m.emissiveMap), orm = layer(m.roughnessMap || m.metalnessMap), nm = layer(m.normalMap);
      let er = 0, eg = 0, eb = 0; if (e) { er = e.r * k; eg = e.g * k; eb = e.b * k; } if (basic && !paint) er = eg = eb = -1; // negative = shows its own colour
      const flag = m === ctx.mats.asphalt ? 1 : 0, op = m.transparent || m.alphaTest > 0 ? m.opacity : 1, srgb = m.map && m.map.encoding === T.sRGBEncoding ? 1 : 0;
      let cr = c.r, cg = c.g, cb = c.b; if (m.map && map < 0) { const q = avg(m.map), f = srgb ? 2.2 : 1; cr *= q[0] ** f; cg *= q[1] ** f; cb *= q[2] ** f; } if (m.emissiveMap && em < 0) { const q = avg(m.emissiveMap); er *= q[0]; eg *= q[1]; eb *= q[2]; }   // no slot left: use the average colour
      mats.push(cr, cg, cb, op, er, eg, eb, m.roughness == null ? 0.8 : m.roughness, m.metalness || 0, map, em, orm, nm, m.alphaTest || 0, srgb + flag * 2, m.normalScale ? m.normalScale.x : 1);
      const id = mats.length / 16 - 1; matId.set(m, id); return id;
    }
    const v = new T.Vector3(), mw = new T.Matrix4(), nmx = new T.Matrix3(), ic = new T.Color(), uvm = new T.Matrix3(), u2 = new T.Vector2();
    let full = false;
    function add(o, matrix, instCol) {
      const g = o.geometry, pa = g.attributes.position, na = g.attributes.normal, ua = g.attributes.uv, ix = g.index, vc = pa.count; nmx.getNormalMatrix(matrix); const flip = matrix.determinant() < 0;
      const vp = new Float32Array(vc * 3), vn = new Float32Array(vc * 3);
      for (let i = 0; i < vc; i++) { v.fromBufferAttribute(pa, i); if (o.isSkinnedMesh) o.boneTransform(i, v); v.applyMatrix4(matrix); vp[i * 3] = v.x; vp[i * 3 + 1] = v.y; vp[i * 3 + 2] = v.z; }
      const total = ix ? ix.count : vc, at = (i) => (ix ? ix.getX(i) : i);
      if (o.isSkinnedMesh || !na) {   // posed people: rebuild smooth normals from the posed shape
        for (let i = 0; i + 2 < total; i += 3) { const a = at(i) * 3, b = at(i + 1) * 3, c = at(i + 2) * 3, ax = vp[b] - vp[a], ay = vp[b + 1] - vp[a + 1], az = vp[b + 2] - vp[a + 2], bx = vp[c] - vp[a], by = vp[c + 1] - vp[a + 1], bz = vp[c + 2] - vp[a + 2]; const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; for (const q of [a, b, c]) { vn[q] += nx; vn[q + 1] += ny; vn[q + 2] += nz; } }
        for (let i = 0; i < vc * 3; i += 3) { const l = Math.hypot(vn[i], vn[i + 1], vn[i + 2]) || 1; vn[i] /= l; vn[i + 1] /= l; vn[i + 2] /= l; }
      } else for (let i = 0; i < vc; i++) { v.fromBufferAttribute(na, i).applyMatrix3(nmx).normalize(); vn[i * 3] = v.x; vn[i * 3 + 1] = v.y; vn[i * 3 + 2] = v.z; }
      const multi = Array.isArray(o.material), groups = multi && g.groups.length ? g.groups : [{ start: 0, count: Infinity, materialIndex: 0 }], dr = g.drawRange;
      for (const gr of groups) {
        const m = multi ? o.material[gr.materialIndex] : o.material; if (!m) continue; const mi = material(m), t = m.map || m.normalMap || m.roughnessMap || m.emissiveMap; if (t) { t.updateMatrix(); uvm.copy(t.matrix); }
        const vcA = m.vertexColors && g.attributes.color, end = Math.min(total, gr.start + gr.count, dr.start + dr.count);
        for (let i = Math.max(gr.start, dr.start); i + 2 < end; i += 3) {
          if (n >= cap) { full = true; return; }
          const a = at(i), b = at(flip ? i + 2 : i + 1), c = at(flip ? i + 1 : i + 2), q = [a, b, c];
          const ex = vp[b * 3] - vp[a * 3], ey = vp[b * 3 + 1] - vp[a * 3 + 1], ez = vp[b * 3 + 2] - vp[a * 3 + 2], fx = vp[c * 3] - vp[a * 3], fy = vp[c * 3 + 1] - vp[a * 3 + 1], fz = vp[c * 3 + 2] - vp[a * 3 + 2];
          if (!((ey * fz - ez * fy) ** 2 + (ez * fx - ex * fz) ** 2 + (ex * fy - ey * fx) ** 2 > 1e-16)) continue;   // also drops NaN
          for (let k = 0; k < 3; k++) { const s = q[k]; for (let j = 0; j < 3; j++) { P[n * 9 + k * 3 + j] = vp[s * 3 + j]; N[n * 9 + k * 3 + j] = vn[s * 3 + j]; } if (ua) { u2.set(ua.getX(s), ua.getY(s)); if (t) u2.applyMatrix3(uvm); UV[n * 6 + k * 2] = u2.x; UV[n * 6 + k * 2 + 1] = u2.y; } }
          let r = 1, gg = 1, bb = 1; if (instCol) { r = instCol.r; gg = instCol.g; bb = instCol.b; } if (vcA) { r *= vcA.getX(a); gg *= vcA.getY(a); bb *= vcA.getZ(a); }
          const by = (x) => Math.max(0, Math.min(255, Math.round(x * 255))); CO[n] = by(r) * 65536 + by(gg) * 256 + by(bb); MI[n] = mi; n++;
        }
      }
    }
    for (const { o } of list) {
      if (full) break;
      if (o.isInstancedMesh) for (let i = 0; i < o.count && !full; i++) { o.getMatrixAt(i, mw); mw.premultiply(o.matrixWorld); const e = mw.elements; if (Math.hypot(e[12] - eye.x, e[14] - eye.z) > 260) continue; let col = null; if (o.instanceColor) { o.getColorAt(i, ic); col = ic; } add(o, mw, col); }
      else add(o, o.matrixWorld, null);
    }
    return { n, P, N, UV, MI, CO, mats, layers, wet };
  }

  /* ---------- binned SAH BVH ---------- */
  function buildBVH(P, n) {
    const order = new Uint32Array(n), tb = new Float32Array(n * 6), ce = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { order[i] = i; for (let a = 0; a < 3; a++) { const x = P[i * 9 + a], y = P[i * 9 + 3 + a], z = P[i * 9 + 6 + a], lo = Math.min(x, y, z), hi = Math.max(x, y, z); tb[i * 6 + a] = lo; tb[i * 6 + 3 + a] = hi; ce[i * 3 + a] = (lo + hi) / 2; } }
    const nodes = new Float32Array(Math.max(1, n * 2) * 8); let used = 1; const B = 12, stack = [[0, 0, n, 0]];
    const cnt = new Uint32Array(B), bb = new Float32Array(B * 6), la = new Float32Array(B), area = (b, o) => { const x = b[o + 3] - b[o], y = b[o + 4] - b[o + 1], z = b[o + 5] - b[o + 2]; return x * y + y * z + z * x; };
    const grow = (d, o, s, p) => { for (let a = 0; a < 3; a++) { if (s[p + a] < d[o + a]) d[o + a] = s[p + a]; if (s[p + 3 + a] > d[o + 3 + a]) d[o + 3 + a] = s[p + 3 + a]; } };
    const reset = (d, o) => { for (let a = 0; a < 3; a++) { d[o + a] = Infinity; d[o + 3 + a] = -Infinity; } };
    const nb = new Float32Array(6), run = new Float32Array(6);
    while (stack.length) {
      const [id, st, c, depth] = stack.pop(); reset(nb, 0); const cl = [Infinity, Infinity, Infinity], chh = [-Infinity, -Infinity, -Infinity];
      for (let i = st; i < st + c; i++) { const t = order[i]; grow(nb, 0, tb, t * 6); for (let a = 0; a < 3; a++) { const v = ce[t * 3 + a]; if (v < cl[a]) cl[a] = v; if (v > chh[a]) chh[a] = v; } }
      const o = id * 8; for (let a = 0; a < 3; a++) { nodes[o + a] = nb[a]; nodes[o + 4 + a] = nb[3 + a]; }
      const leaf = () => { nodes[o + 3] = st; nodes[o + 7] = c; }; if (c <= 4) { leaf(); continue; }
      let best = Infinity, bAx = -1, bS = 0;
      if (depth < 20) for (let a = 0; a < 3; a++) {
        const ext = chh[a] - cl[a]; if (ext < 1e-6) continue; cnt.fill(0); for (let b = 0; b < B; b++) reset(bb, b * 6); const k = B / ext * 0.9999;
        for (let i = st; i < st + c; i++) { const t = order[i], b = ((ce[t * 3 + a] - cl[a]) * k) | 0; cnt[b]++; grow(bb, b * 6, tb, t * 6); }
        reset(run, 0); let m = 0; for (let b = 0; b < B - 1; b++) { if (cnt[b]) grow(run, 0, bb, b * 6); m += cnt[b]; la[b] = m ? area(run, 0) * m : 0; }
        reset(run, 0); m = 0; for (let b = B - 1; b > 0; b--) { if (cnt[b]) grow(run, 0, bb, b * 6); m += cnt[b]; const cost = la[b - 1] + (m ? area(run, 0) * m : 0); if (m && m < c && cost < best) { best = cost; bAx = a; bS = b; } }
      }
      let mid;
      if (bAx >= 0) { const k = B / (chh[bAx] - cl[bAx]) * 0.9999; let i = st, j = st + c - 1; while (i <= j) { if ((((ce[order[i] * 3 + bAx] - cl[bAx]) * k) | 0) < bS) i++; else { const t = order[i]; order[i] = order[j]; order[j--] = t; } } mid = i; }
      else { let a = 0; for (let b = 1; b < 3; b++) if (chh[b] - cl[b] > chh[a] - cl[a]) a = b; order.subarray(st, st + c).sort((x, y) => ce[x * 3 + a] - ce[y * 3 + a]); mid = st + (c >> 1); }
      if (mid <= st || mid >= st + c) mid = st + (c >> 1);
      const L = used; used += 2; nodes[o + 3] = L; nodes[o + 7] = 0; stack.push([L, st, mid - st, depth + 1], [L + 1, mid, st + c - mid, depth + 1]);
    }
    return { nodes, used, order };
  }

  /* ---------- upload ---------- */
  function dataTex(src, texels) { const h = Math.max(1, Math.ceil(texels / W)), a = new Float32Array(W * h * 4); a.set(src.subarray(0, texels * 4)); const t = new T.DataTexture(a, W, h, T.RGBAFormat, T.FloatType); t.needsUpdate = true; return t; }
  function upload(d) {
    const { nodes, used, order } = buildBVH(d.P, d.n), pos = new Float32Array(d.n * 12), att = new Float32Array(d.n * 12);
    for (let i = 0; i < d.n; i++) { const t = order[i]; for (let k = 0; k < 3; k++) {
      const o = i * 12 + k * 4; for (let a = 0; a < 3; a++) pos[o + a] = d.P[t * 9 + k * 3 + a]; pos[o + 3] = k === 0 ? d.MI[t] : k === 1 ? d.CO[t] : 0;
      let x = d.N[t * 9 + k * 3], y = d.N[t * 9 + k * 3 + 1], z = d.N[t * 9 + k * 3 + 2]; const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; x /= l; y /= l; if (z < 0) { const ox = x; x = (1 - Math.abs(y)) * (ox >= 0 ? 1 : -1); y = (1 - Math.abs(ox)) * (y >= 0 ? 1 : -1); }
      att[o] = x; att[o + 1] = y; att[o + 2] = d.UV[t * 6 + k * 2]; att[o + 3] = d.UV[t * 6 + k * 2 + 1]; } }
    const nl = Math.max(1, d.layers.length), px = new Uint8Array(LAYER * LAYER * 4 * nl); d.layers.forEach((l, i) => px.set(l, i * LAYER * LAYER * 4));
    const arr = new T.DataArrayTexture(px, LAYER, LAYER, nl); arr.format = T.RGBAFormat; arr.type = T.UnsignedByteType; arr.minFilter = arr.magFilter = T.LinearFilter; arr.wrapS = arr.wrapT = T.RepeatWrapping; arr.needsUpdate = true;
    return { tPos: dataTex(pos, d.n * 3), tAtt: dataTex(att, d.n * 3), tNode: dataTex(nodes, used * 2), tMat: dataTex(new Float32Array(d.mats), d.mats.length / 4), tLay: arr };
  }

  const VS = 'out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const PT_FS = `
    precision highp float; precision highp int; precision highp sampler2DArray;
    in vec2 vUv; out vec4 outC;
    uniform sampler2D tPos, tAtt, tNode, tMat, tSky; uniform sampler2DArray tLay;
    uniform mat4 projInv, camWorld; uniform vec3 camPos, sunDir, sunCol, fogCol; uniform vec2 res; uniform int frame, wetLayer, nLamps; uniform float wet, fogNear, fogFar, sunVis;
    uniform vec4 lampP[9], lampD[9]; uniform vec3 lampC[9];
    const float PI = 3.14159265; uint st;
    float rnd(){ st = st * 747796405u + 2891336453u; uint w = ((st >> ((st >> 28u) + 4u)) ^ st) * 277803737u; w = (w >> 22u) ^ w; return float(w) / 4294967296.0; }
    ivec2 ix(int i){ return ivec2(i % ${W}, i / ${W}); }
    vec3 oct(vec2 e){ vec3 v = vec3(e, 1.0 - abs(e.x) - abs(e.y)); if (v.z < 0.0) v.xy = (1.0 - abs(v.yx)) * vec2(v.x >= 0.0 ? 1.0 : -1.0, v.y >= 0.0 ? 1.0 : -1.0); return normalize(v); }
    float slab(vec3 lo, vec3 hi, vec3 o, vec3 inv, float tm){ vec3 a = (lo - o) * inv, b = (hi - o) * inv, mn = min(a, b), mx = max(a, b); float n = max(max(mn.x, mn.y), max(mn.z, 0.0)), f = min(min(mx.x, mx.y), min(mx.z, tm)); return n <= f ? n : 1e30; }
    bool trace(vec3 o, vec3 d, float tmax, bool any, out float t, out int tri, out vec2 bc){
      vec3 inv = 1.0 / (d + vec3(equal(d, vec3(0.0))) * 1e-9); int stack[32]; int sp = 0, node = 0; t = tmax; tri = -1; bc = vec2(0.0);
      for (int it = 0; it < 700; it++) {
        vec4 a = texelFetch(tNode, ix(node * 2), 0), b = texelFetch(tNode, ix(node * 2 + 1), 0); int c = int(b.w), s = int(a.w);
        if (c > 0) {
          for (int i = s; i < s + c; i++) {
            vec3 p0 = texelFetch(tPos, ix(i * 3), 0).xyz, e1 = texelFetch(tPos, ix(i * 3 + 1), 0).xyz - p0, e2 = texelFetch(tPos, ix(i * 3 + 2), 0).xyz - p0;
            vec3 h = cross(d, e2); float det = dot(e1, h); if (abs(det) < 1e-12) continue; float f = 1.0 / det; vec3 q = o - p0; float u = f * dot(q, h); if (u < 0.0 || u > 1.0) continue;
            vec3 r = cross(q, e1); float v = f * dot(d, r); if (v < 0.0 || u + v > 1.0) continue; float tt = f * dot(e2, r); if (tt > 1e-4 && tt < t) { t = tt; tri = i; bc = vec2(u, v); }
          }
          if (any && tri >= 0) return true;
        } else {
          vec4 l0 = texelFetch(tNode, ix(s * 2), 0), l1 = texelFetch(tNode, ix(s * 2 + 1), 0), r0 = texelFetch(tNode, ix(s * 2 + 2), 0), r1 = texelFetch(tNode, ix(s * 2 + 3), 0);
          float dl = slab(l0.xyz, l1.xyz, o, inv, t), dr = slab(r0.xyz, r1.xyz, o, inv, t); int n0 = s, n1 = s + 1; if (dr < dl) { float x = dl; dl = dr; dr = x; n0 = s + 1; n1 = s; }
          if (dl < 1e29) { if (dr < 1e29 && sp < 32) stack[sp++] = n1; node = n0; continue; }
        }
        if (sp == 0) break; node = stack[--sp];
      }
      return tri >= 0;
    }
    vec4 lay(float l, vec2 uv){ return textureLod(tLay, vec3(uv, l), 0.0); }
    struct Mt { vec4 col; vec4 em; vec4 a; vec4 b; };
    Mt mat(int i){ return Mt(texelFetch(tMat, ix(i * 4), 0), texelFetch(tMat, ix(i * 4 + 1), 0), texelFetch(tMat, ix(i * 4 + 2), 0), texelFetch(tMat, ix(i * 4 + 3), 0)); }
    vec2 uvAt(int t, vec2 b){ return texelFetch(tAtt, ix(t * 3), 0).zw * (1.0 - b.x - b.y) + texelFetch(tAtt, ix(t * 3 + 1), 0).zw * b.x + texelFetch(tAtt, ix(t * 3 + 2), 0).zw * b.y; }
    float alphaOf(Mt m, vec2 uv){ float a = m.col.a; if (m.a.y >= 0.0 && (m.b.y > 0.0 || a < 0.999)) a *= lay(m.a.y, uv).a; else if (m.a.y >= 0.0 && m.b.y == 0.0 && m.col.a >= 0.999) a = 1.0; if (m.b.y > 0.0) a = a < m.b.y ? 0.0 : 1.0; return a; }
    float vis(vec3 o, vec3 d, float tm){ // shadow ray; leaves and glass let light through
      float t; int tri; vec2 b;
      for (int i = 0; i < 5; i++) { if (!trace(o, d, tm, false, t, tri, b)) return 1.0; Mt m = mat(int(texelFetch(tPos, ix(tri * 3), 0).w)); if (rnd() < alphaOf(m, uvAt(tri, b))) return 0.0; o += d * (t + 2e-3); tm -= t; }
      return 0.0;
    }
    vec3 skyL(vec3 d){ return texture(tSky, vec2(atan(d.z, d.x) / (2.0 * PI) + 0.5, asin(clamp(d.y, -1.0, 1.0)) / PI + 0.5)).rgb; }
    void basis(vec3 n, out vec3 t, out vec3 b){ t = normalize(abs(n.y) < 0.99 ? cross(vec3(0, 1, 0), n) : cross(vec3(1, 0, 0), n)); b = cross(n, t); }
    vec3 brdf(vec3 n, vec3 v, vec3 l, vec3 dif, vec3 f0, float r){ // returned value already contains PI, to match the light units of the game
      vec3 h = normalize(v + l); float nl = max(dot(n, l), 0.0), nv = max(dot(n, v), 0.05), nh = max(dot(n, h), 0.0), a = max(r * r, 0.02), a2 = a * a, q = nh * nh * (a2 - 1.0) + 1.0;
      float D = a2 / (PI * q * q), G = 0.5 / max(mix(2.0 * nl * nv, nl + nv, a), 1e-3); vec3 F = f0 + (1.0 - f0) * pow(1.0 - max(dot(v, h), 0.0), 5.0); return (dif * (1.0 - F) + min(F * D * G * PI, vec3(24.0))) * nl; }
    void main(){
      st = uint(gl_FragCoord.x) * 1973u + uint(gl_FragCoord.y) * 9277u + uint(frame) * 26699u + 1u; rnd(); rnd();
      vec2 j = (gl_FragCoord.xy + vec2(rnd(), rnd()) - 0.5) / res * 2.0 - 1.0; vec4 vp = projInv * vec4(j, 1.0, 1.0); vec3 o = camPos, d = normalize((camWorld * vec4(vp.xyz / vp.w, 0.0)).xyz);
      vec3 L = vec3(0.0), T = vec3(1.0); float firstT = -1.0; int bounce = 0; bool specular = true;
      for (int seg = 0; seg < 12; seg++) {
        float t; int tri; vec2 bc;
        if (!trace(o, d, 2000.0, false, t, tri, bc)) {
          vec3 s = skyL(d); if (specular) { float c = dot(d, sunDir); s += sunCol * sunVis * (smoothstep(0.99986, 0.99993, c) * 12.0 + pow(max(c, 0.0), 900.0) * 3.0); }
          if (bounce == 0) { L = s; firstT = -2.0; } else L += T * min(s, vec3(12.0)); break;
        }
        vec4 p0 = texelFetch(tPos, ix(tri * 3), 0), p1 = texelFetch(tPos, ix(tri * 3 + 1), 0), p2 = texelFetch(tPos, ix(tri * 3 + 2), 0);
        vec4 a0 = texelFetch(tAtt, ix(tri * 3), 0), a1 = texelFetch(tAtt, ix(tri * 3 + 1), 0), a2 = texelFetch(tAtt, ix(tri * 3 + 2), 0);
        vec2 uv = a0.zw * (1.0 - bc.x - bc.y) + a1.zw * bc.x + a2.zw * bc.y; Mt m = mat(int(p0.w)); vec3 pos = o + d * t;
        if (rnd() > alphaOf(m, uv)) { o = pos + d * 2e-3; continue; }          // cut-out leaves, glass
        if (firstT < 0.0) firstT = distance(pos, camPos);
        int pc = int(p1.w); vec3 alb = m.col.rgb * vec3(float(pc / 65536), float((pc / 256) % 256), float(pc % 256)) / 255.0; int flags = int(m.b.z);
        if (m.a.y >= 0.0) { vec3 c = lay(m.a.y, uv).rgb; if ((flags & 1) == 1) c = pow(c, vec3(2.2)); alb *= c; }
        if (m.em.x < 0.0) { L += T * alb * (bounce == 0 ? 1.0 : 0.6); break; }   // signs, lamps: show their own colour
        vec3 em = m.em.rgb; if (m.a.z >= 0.0) em *= lay(m.a.z, uv).rgb; L += T * (bounce == 0 ? em : min(em, vec3(6.0)));
        float rough = m.em.w, metal = m.a.x; if (m.a.w >= 0.0) { vec3 q = lay(m.a.w, uv).rgb; rough *= q.g; metal *= q.b; }
        vec3 ng = normalize(cross(p1.xyz - p0.xyz, p2.xyz - p0.xyz)); vec3 n = normalize(oct(a0.xy) * (1.0 - bc.x - bc.y) + oct(a1.xy) * bc.x + oct(a2.xy) * bc.y); if (dot(ng, d) > 0.0) ng = -ng; if (dot(n, ng) < 0.0) n = -n;
        if (m.b.x >= 0.0) { vec2 u1 = a1.zw - a0.zw, u2 = a2.zw - a0.zw; float dt = u1.x * u2.y - u2.x * u1.y; if (abs(dt) > 1e-10) {
          vec3 tg = ((p1.xyz - p0.xyz) * u2.y - (p2.xyz - p0.xyz) * u1.y) / dt, bt = ((p2.xyz - p0.xyz) * u1.x - (p1.xyz - p0.xyz) * u2.x) / dt; tg = normalize(tg - n * dot(n, tg)); bt = normalize(bt - n * dot(n, bt)); vec3 k = lay(m.b.x, uv).xyz * 2.0 - 1.0; k.xy *= m.b.w; vec3 q = normalize(tg * k.x + bt * k.y + n * max(k.z, 0.1)); if (dot(q, ng) > 0.02) n = q; } }
        if ((flags & 2) == 2 && wetLayer >= 0) { float rm = lay(float(wetLayer), pos.xz / 72.0).g; rm = mix(rm, rm * rm * 0.35, wet); rough = min(rough, rm); float w = 1.0 - smoothstep(0.08, 0.6, rough); alb *= 1.0 - w * 0.45; n = normalize(mix(n, ng, w)); }
        rough = clamp(rough, 0.03, 1.0); vec3 v = -d; if (dot(n, v) < 0.02) n = normalize(n + v * (0.03 - dot(n, v)));
        vec3 f0 = mix(vec3(0.04), alb, metal), dif = alb * (1.0 - metal), org = pos + ng * (2e-3 + t * 2e-5), tt, bb;
        if (sunVis > 0.0) { basis(sunDir, tt, bb); float r = sqrt(rnd()) * 0.012, a = rnd() * 2.0 * PI; vec3 l = normalize(sunDir + (tt * cos(a) + bb * sin(a)) * r); if (dot(n, l) > 0.0 && dot(ng, l) > 0.0) L += T * brdf(n, v, l, dif, f0, rough) * sunCol * vis(org, l, 1500.0); }
        if (nLamps > 0) { int i = min(int(rnd() * float(nLamps)), nLamps - 1); vec3 l = lampP[i].xyz + (vec3(rnd(), rnd(), rnd()) - 0.5) * 0.3 - org; float dist = length(l); l /= dist; float cone = smoothstep(lampD[i].w, lampD[i].w + 0.25, dot(-l, lampD[i].xyz)); if (cone > 0.0 && dot(n, l) > 0.0 && dot(ng, l) > 0.0) L += T * min(brdf(n, v, l, dif, f0, rough) * lampC[i] * cone * float(nLamps) / max(dist * dist, 0.5), vec3(10.0)) * vis(org, l, max(dist - 0.35, 0.01)); }
        if (++bounce > 4) break;
        float fr = pow(1.0 - max(dot(n, v), 0.0), 5.0); vec3 F = f0 + (max(vec3(1.0 - rough), f0) - f0) * fr; float ps = clamp(max(F.r, max(F.g, F.b)), 0.06, 0.95);
        if (rnd() < ps) { float a = rough * rough, x = rnd(), c = sqrt((1.0 - x) / (1.0 + (a * a - 1.0) * x)), s = sqrt(max(0.0, 1.0 - c * c)), ph = rnd() * 2.0 * PI; basis(n, tt, bb); vec3 h = normalize(tt * cos(ph) * s + bb * sin(ph) * s + n * c); d = reflect(-v, h); if (dot(d, ng) <= 0.0) d = reflect(d, ng); T *= F / ps; specular = rough < 0.12; }
        else { float x = rnd(), ph = rnd() * 2.0 * PI, s = sqrt(x); basis(n, tt, bb); d = normalize(tt * cos(ph) * s + bb * sin(ph) * s + n * sqrt(1.0 - x)); if (dot(d, ng) <= 0.0) d = reflect(d, ng); T *= dif * (1.0 - F) / (1.0 - ps); specular = false; }
        o = org; if (bounce > 2) { float p = clamp(max(T.r, max(T.g, T.b)), 0.05, 1.0); if (rnd() > p) break; T /= p; }
      }
      if (firstT > 0.0) L = mix(L, fogCol, smoothstep(fogNear, fogFar, firstT));
      if (any(isnan(L)) || any(isinf(L))) L = vec3(0.0); outC = vec4(min(L, vec3(40.0)), 1.0);
    }`;
  const ACC_FS = 'precision highp float; in vec2 vUv; out vec4 outC; uniform sampler2D tA, tB; uniform float n; void main(){ outC = mix(texture(tA, vUv), texture(tB, vUv), 1.0 / (n + 1.0)); }';
  const OUT_FS = `precision highp float; in vec2 vUv; out vec4 outC; uniform sampler2D tA; uniform vec2 res; uniform float night, grade;
    vec3 sh(vec3 x){ return mix(x, 0.72 + 0.28 * (1.0 - exp(-(x - 0.72) / 0.28)), step(0.72, x)); }
    void main(){ vec3 c = texture(tA, vUv).rgb, g = vec3(0.0); for (int i = 0; i < 24; i++) { float r = sqrt((float(i) + 0.5) / 24.0) * res.y * 0.03, a = float(i) * 2.39996; g += max(min(texture(tA, vUv + vec2(cos(a), sin(a)) * r / res).rgb, vec3(4.0)) - 0.95, 0.0); }
      c = sh(max(c * (1.05 + night * 0.35) + g / 24.0 * 0.4, 0.0)); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); vec3 q = c + mix(mix(vec3(-0.01, 0.008, 0.03), vec3(-0.02, 0.0, 0.05), night), vec3(0.03, 0.012, -0.025), smoothstep(0.15, 0.85, l)) * step(0.001, l); q = mix(vec3(l), q, 1.1); q = q * q * (3.0 - 2.0 * q) * 0.18 + q * 0.82;
      c = mix(c, q, grade); vec2 v = (vUv - 0.5) * vec2(res.x / res.y, 1.0); c *= 1.0 - 0.25 * smoothstep(0.4, 1.1, length(v)); outC = vec4(clamp(c, 0.0, 1.0), 1.0); }`;
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2)), qs = new T.Scene(), qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; qs.add(quad);
  const mk = (fs, uniforms) => new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false });
  function draw(mat, rt) { quad.material = mat; renderer.setRenderTarget(rt); renderer.render(qs, qc); }

  function skyTex() { // the live HDR sky unwrapped to a 360 degree picture, without the sun disc (the sun is traced on its own)
    const u = Object.assign({}, ctx.skyMat.uniforms, { hdr: { value: 0 } });
    const fs = ctx.skyMat.fragmentShader.replace('varying vec3 vDir;', 'varying vec2 vUv; vec3 vDir;').replace('void main(){', 'void main(){ float ph = (vUv.x - 0.5) * 6.2831853, th = (vUv.y - 0.5) * 3.14159265; vDir = vec3(cos(th) * cos(ph), sin(th), cos(th) * sin(ph));');
    const m = new T.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: fs, depthTest: false, depthWrite: false });
    const rt = new T.WebGLRenderTarget(1024, 512, { type: T.HalfFloatType, depthBuffer: false, wrapS: T.RepeatWrapping }); draw(m, rt); m.dispose(); return rt;
  }

  function begin() {
    const d = collect(); if (!d.n) throw new Error('nothing to draw here'); S.tris = d.n;
    const tex = upload(d), size = renderer.getDrawingBufferSize(new T.Vector2()), k = Math.min(1, 1600 / size.x), w = Math.max(2, Math.round(size.x * k)), h = Math.max(2, Math.round(size.y * k));
    const o = { type: T.FloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false }, sample = new T.WebGLRenderTarget(w, h, o), acc = [0, 1].map(() => new T.WebGLRenderTarget(w, h, o)), sky = skyTex();
    camera.updateMatrixWorld(); const night = ctx.night(), wx = ctx.WX, inside = !!ctx.curHouse(), day = ctx.sun.position.clone().sub(ctx.sun.target.position).normalize();
    const lamps = []; const add = (p, dir, cos, col) => { if (lamps.length < 9) lamps.push({ p, dir, cos, col }); };
    if (ctx.headSpot.intensity > 0.05) { const a = ctx.headSpot.getWorldPosition(new T.Vector3()), b = ctx.headSpot.target.getWorldPosition(new T.Vector3()).sub(a).normalize(); add(a.addScaledVector(b, 0.6), b, 0.72, new T.Vector3(1, 0.93, 0.8).multiplyScalar(ctx.headSpot.intensity * 26)); }
    if (inside) scene.traverseVisible((l) => { if (l.isPointLight && l.intensity > 0.05) add(l.getWorldPosition(new T.Vector3()), new T.Vector3(0, -1, 0), -2, new T.Vector3(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity * 8)); });
    else if (night > 0.3) for (const l of gfx.nearestLamps(8, 18)) add(new T.Vector3(l.x, l.y - 0.35, l.z), new T.Vector3(0, -1, 0), 0.1, new T.Vector3(1, 0.76, 0.45).multiplyScalar(26 * Math.min(1, (night - 0.3) / 0.5)));
    const n = lamps.length; while (lamps.length < 9) lamps.push({ p: new T.Vector3(), dir: new T.Vector3(0, -1, 0), cos: 0, col: new T.Vector3() });
    const V = (x) => ({ value: x }), ptm = mk(PT_FS, { tPos: V(tex.tPos), tAtt: V(tex.tAtt), tNode: V(tex.tNode), tMat: V(tex.tMat), tLay: V(tex.tLay), tSky: V(sky.texture), projInv: V(camera.projectionMatrixInverse.clone()), camWorld: V(camera.matrixWorld.clone()), camPos: V(camera.getWorldPosition(new T.Vector3())),
      sunDir: V(day), sunCol: V(new T.Vector3(ctx.sun.color.r, ctx.sun.color.g, ctx.sun.color.b).multiplyScalar(ctx.sun.intensity)), sunVis: V(ctx.sun.intensity > 0.01 ? 1 : 0), fogCol: V(new T.Vector3(scene.fog.color.r, scene.fog.color.g, scene.fog.color.b)), fogNear: V(scene.fog.near), fogFar: V(scene.fog.far), res: V(new T.Vector2(w, h)), frame: V(0), wet: V(Math.min(1, wx.rain * 1.4)), wetLayer: V(d.wet), nLamps: V(n), lampP: V(lamps.map((l) => new T.Vector4(l.p.x, l.p.y, l.p.z, 0))), lampD: V(lamps.map((l) => new T.Vector4(l.dir.x, l.dir.y, l.dir.z, l.cos))), lampC: V(lamps.map((l) => l.col)) });
    res = { tex, sample, acc, sky, w, h, ptm, am: mk(ACC_FS, { tA: V(null), tB: V(sample.texture), n: V(0) }), om: mk(OUT_FS, { tA: V(null), res: V(new T.Vector2(w, h)), night: V(night), grade: V(gfx.OPT.grade) }), tiles: 8, i: 0, last: 0 };
  }
  function free() { if (!res) return; for (const k in res.tex) res.tex[k].dispose(); [res.sample, ...res.acc, res.sky, res.ptm, res.am, res.om].forEach((x) => x.dispose()); res = null; }

  /* one tile of one sample per screen refresh; tile size follows how fast the card is, so slow PCs stay responsive */
  function step() {
    const r = res, ac = renderer.autoClear, now = performance.now(); renderer.autoClear = false;
    if (S.samples < TARGET) {
      const n = r.tiles, tx = r.i % n, ty = (r.i / n) | 0, x0 = Math.floor((tx * r.w) / n), y0 = Math.floor((ty * r.h) / n); r.ptm.uniforms.frame.value = S.samples;
      r.sample.scissorTest = true; r.sample.scissor.set(x0, y0, Math.floor(((tx + 1) * r.w) / n) - x0, Math.floor(((ty + 1) * r.h) / n) - y0); draw(r.ptm, r.sample);
      if (++r.i >= n * n) { r.i = 0; r.am.uniforms.tA.value = r.acc[0].texture; r.am.uniforms.n.value = S.samples; draw(r.am, r.acc[1]); r.acc.reverse(); S.samples++; const dt = (now - r.t0) / (n * n); if (r.t0) { if (dt < 24 && n > 1) r.tiles = n >> 1; else if (dt > 110 && n < 16) r.tiles = n << 1; } r.t0 = now; }
    }
    show(); renderer.autoClear = ac;
  }
  function show() { if (S.samples > 0) { res.om.uniforms.tA.value = res.acc[0].texture; draw(res.om, null); } }

  /* ---------- controls ---------- */
  function ui() {
    if (bar) return; bar = document.createElement('div'); bar.id = 'photoBar'; bar.hidden = true;
    bar.style.cssText = 'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:60;padding:10px 14px;border-radius:12px;background:rgba(8,11,16,.82);color:#fff;font:600 14px Inter,system-ui,sans-serif;white-space:nowrap';
    bar.innerHTML = '<span id="photoInfo" role="status"></span> <button id="photoSave" type="button">SAVE PICTURE</button> <button id="photoExit" type="button">BACK TO GAME (L)</button>';
    document.body.appendChild(bar); bar.querySelectorAll('button').forEach((b) => (b.style.cssText = 'margin-left:10px;padding:7px 12px;border:0;border-radius:8px;background:#ffb547;color:#111;font:inherit;cursor:pointer'));
    document.getElementById('photoSave').addEventListener('click', save); document.getElementById('photoExit').addEventListener('click', close);
  }
  const info = (t) => { document.getElementById('photoInfo').textContent = t; };
  function save() { if (!res || !S.samples) return; show(); renderer.domElement.toBlob((b) => { if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'dsat-city-photo.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }, 'image/png'); }
  function open() {
    if (S.active) return true; S.error = '';
    if (!renderer.capabilities.isWebGL2 || !renderer.extensions.get('EXT_color_buffer_float')) { S.error = 'Photo mode needs a newer graphics card or browser'; return false; }
    ui(); const hud = document.getElementById('hud'); hudWas = hud.hidden; hud.hidden = true; bar.hidden = false; info('Preparing the city…'); S.active = S.busy = true; S.samples = 0; if (document.pointerLockElement) document.exitPointerLock();
    setTimeout(() => { if (!S.active) return; try { begin(); S.busy = false; } catch (e) { console.warn('photo mode', e); S.error = 'Photo mode failed: ' + e.message; close(); } }, 60);
    return true;
  }
  function close() { if (!S.active) return; S.active = S.busy = false; free(); renderer.setRenderTarget(null); bar.hidden = true; document.getElementById('hud').hidden = hudWas; ctx.onClose(S.error); }
  function frame() { if (S.busy || !res) return; try { step(); info(S.samples >= TARGET ? 'Finished' : S.samples ? `Path tracing… ${S.samples} / ${TARGET}` : `First pass… ${Math.round((100 * res.i) / (res.tiles * res.tiles))}%`); } catch (e) { S.error = 'Photo mode failed: ' + e.message; close(); } }
  return { state: S, open, close, frame, toggle() { return S.active ? (close(), true) : open(); } };
} };
