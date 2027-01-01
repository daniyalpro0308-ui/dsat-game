/* DSAT CITY: less work per picture, with no visible loss. Things too small to see are not drawn, and people and cars
   that are behind you or switched off do not get their joints worked out. The time saved pays for shadows and depth. */
window.DSAT_PERF = { install(ctx) {
  'use strict';
  const { T, scene, camera } = ctx, F = T.Frustum.prototype, hit = F.intersectsObject, S = new T.Sphere(), view = new T.Frustum(), M = new T.Matrix4(), st = { k: 0.009, js: 0, frame: 0, skipped: 0, tiny: 0 }; let cx = 0, cy = 0, cz = 0, n = 0, world = false;
  scene.onBeforeRender = () => { world = true; }; scene.onAfterRender = () => { world = false; }; // only the game world, not the helper pictures of the glow effect
  F.intersectsObject = function (o) {
    if (world && st.k && !o.isInstancedMesh && !o.isSkinnedMesh && o.geometry) { const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); S.copy(g.boundingSphere).applyMatrix4(o.matrixWorld); const x = S.center.x - cx, y = S.center.y - cy, z = S.center.z - cz, r = S.radius; if (r * r < (x * x + y * y + z * z) * st.k * st.k) { st.tiny++; return false; } }
    return hit.call(this, o);
  };
  function before() { // just before drawing
    camera.updateMatrixWorld(); const e = camera.matrixWorld.elements; cx = e[12]; cy = e[13]; cz = e[14]; n++; st.skipped = st.tiny = 0;
    view.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const P = ctx.P(), list = scene.children, w = ctx.window && ctx.window();
    for (let i = 0; i < list.length; i++) { const o = list[i]; if (o === camera) continue; if (!o.visible) { if (o.matrixWorldAutoUpdate) { o.matrixWorldAutoUpdate = false; o.userData.pfOff = true; } st.skipped++; continue; }
      const en = o.userData.entity; let on = true; if (en && o !== P.human && en !== P.car && en !== P.ride) { const p = o.position, d = (p.x - cx) * (p.x - cx) + (p.y - cy) * (p.y - cy) + (p.z - cz) * (p.z - cz); S.center.copy(p); S.center.y += 1; S.radius = en.isVehicle ? 7 : 2.6; if (d > 400) on = view.intersectsSphere(S) && (d < 2500 || (n + i) % (d < 8100 ? 2 : 3) === 0); else S.radius = 0; if (!on && w && (p.x - w.x) ** 2 + (p.z - w.z) ** 2 < 62500) on = true; if (!on) st.skipped++; }
      if (on) { if (o.userData.pfOff) { o.userData.pfOff = false; o.matrixWorldAutoUpdate = true; } } else if (o.matrixWorldAutoUpdate) { o.matrixWorldAutoUpdate = false; o.userData.pfOff = true; } }
  }
  const back = [0, 0, 0, 0]; function eye(x, y, z, k) { if (x == null) { [cx, cy, cz, st.k] = back; return; } back[0] = cx; back[1] = cy; back[2] = cz; back[3] = st.k; cx = x; cy = y; cz = z; st.k = Math.max(st.k, k); } // a picture from another place (windows)
  // a box with six parts where four use the same material becomes two parts: fewer orders to the graphics chip, same picture
  function tidy() {
    const done = new Map(); let cut = 0; scene.traverse((o) => { if (!o.isMesh || !Array.isArray(o.material) || !o.geometry.index || o.geometry.groups.length < 3) return; const g = o.geometry, ids = o.material.map((m) => m.uuid), key = g.uuid + g.groups.map((q) => ids.indexOf(ids[q.materialIndex])).join(); let r = done.get(key);
      if (!r) { const by = new Map(); for (const q of g.groups) { const m = ids.indexOf(ids[q.materialIndex]); if (!by.has(m)) by.set(m, []); by.get(m).push(q); } if (by.size >= g.groups.length) return; const src = g.index.array, out = new src.constructor(g.index.count); let n = 0; r = g.clone(); r.clearGroups(); for (const [m, l] of by) { const s = n; for (const q of l) for (let i = q.start; i < Math.min(q.start + q.count, g.index.count); i++) out[n++] = src[i]; r.addGroup(s, n - s, m); } r.setIndex(new T.BufferAttribute(out.slice(0, n), 1)); done.set(key, r); }
      cut += g.groups.length - r.groups.length; o.geometry = r; }); st.tidied = cut; return cut;
  }
  return { before, eye, tidy, state: st };
} };
