/* Session 25: form visuals for built abilities. Shared geometry, one additive material per effect (disposed when it ends).
   createVfx({ THREE, scene }) -> { play(form, o), tick(dt), clear(), dispose() }
   o = { x, z, fx, fz (facing), tint, r (radius), life (s), y }
   Returns a handle { end(), move(x,z), len(l) } for the forms that the mechanics drive (projectile, beam, trap). */
export function createVfx({ THREE, scene }) {
  const G = {
    sph: new THREE.SphereGeometry(1, 16, 12),
    ring: new THREE.RingGeometry(0.88, 1, 48),
    disc: new THREE.CircleGeometry(1, 40),
    box: new THREE.BoxGeometry(1, 1, 1),
    cap: new THREE.CapsuleGeometry(0.26, 0.9, 4, 10),
    wall: new THREE.CylinderGeometry(1, 1, 1, 36, 1, true),
    tor: new THREE.TorusGeometry(1, 0.05, 6, 44),
    cone: new THREE.ConeGeometry(0.5, 1, 5)
  };
  const items = [];
  const mat = (c, o = 0.7) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const mesh = (g, c, o) => new THREE.Mesh(g, mat(c, o));
  /* life <= 0 means "until end()" */
  function add(obj, life, update, base = 1) {
    obj.traverse?.((m) => { if (m.material) m.userData.base = m.material.opacity; });
    scene.add(obj);
    const it = { obj, life: life || 1e9, max: life || 1e9, update, ended: false, base };
    items.push(it);
    return it;
  }
  function fade(it, k) { it.obj.traverse((m) => { if (m.material) m.material.opacity = (m.userData.base ?? 0.6) * Math.max(0, k); }); }
  function handle(it) { return { end(d = 0.0001) { it.life = Math.min(it.life, d); }, it }; }
  function flatRing(x, z, c, r0, r1, life, y = 0.07) {
    const m = mesh(G.ring, c, 0.9); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z);
    return add(m, life, (it, k) => { const r = r0 + (r1 - r0) * k; m.scale.setScalar(Math.max(0.01, r)); fade(it, 1 - k); });
  }
  const yawOf = (fx, fz) => Math.atan2(fx, fz);

  function play(form, o = {}) {
    const x = o.x ?? 0, z = o.z ?? 0, fx = o.fx ?? 0, fz = o.fz ?? 1, c = o.tint || "#7fd8ff", r = o.r || 1, y = o.y ?? 0;
    const follow = o.follow; /* () => {x,z} */
    switch (form) {
      case "projectile": {
        const g = new THREE.Group();
        const core = mesh(G.sph, "#ffffff", 0.95); core.scale.setScalar(0.2);
        const halo = mesh(G.sph, c, 0.45); halo.scale.setScalar(0.42);
        g.add(core, halo); g.position.set(x, y + 1, z);
        const it = add(g, 0, (i) => { halo.scale.setScalar(0.4 + Math.sin(performance.now() / 60) * 0.06); });
        const h = handle(it); let last = { x, z }, acc = 0;
        h.move = (nx, nz) => {
          g.position.set(nx, y + 1, nz); acc += Math.hypot(nx - last.x, nz - last.z); last = { x: nx, z: nz };
          while (acc > 0.5) { acc -= 0.5; const t = mesh(G.sph, c, 0.55); t.scale.setScalar(0.17); t.position.set(nx, y + 1, nz); add(t, 0.35, (ti, k) => { t.scale.setScalar(0.17 * (1 - k)); fade(ti, 1 - k); }); }
        };
        return h;
      }
      case "beam": {
        const g = new THREE.Group();
        const core = mesh(G.box, "#ffffff", 0.9), glow = mesh(G.box, c, 0.5);
        g.add(core, glow); g.position.set(x, y + 1, z); g.rotation.y = yawOf(fx, fz);
        const it = add(g, 0, (i) => { glow.scale.y = glow.scale.z = 0.45 + Math.sin(performance.now() / 40) * 0.08; if (i.life < 0.25) fade(i, i.life / 0.25); });
        const h = handle(it);
        h.len = (l) => { l = Math.max(0.05, l); core.scale.set(0.12, 0.12, l); glow.scale.set(0.42, 0.42, l); core.position.z = glow.position.z = l / 2; };
        h.len(0.3); return h;
      }
      case "burst": {
        flatRing(x, z, c, 0.3, r, 0.45);
        flatRing(x, z, "#ffffff", 0.2, r * 0.7, 0.3);
        const w = mesh(G.wall, c, 0.5); w.position.set(x, y + 0.4, z);
        add(w, 0.4, (it, k) => { w.scale.set(0.5 + (r - 0.5) * k, 0.8 + k * 0.6, 0.5 + (r - 0.5) * k); fade(it, 1 - k); });
        return null;
      }
      case "shield": {
        const g = new THREE.Group();
        const bubble = mesh(G.sph, c, 0.16), wire = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: c, wireframe: true, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
        g.add(bubble, wire); g.scale.setScalar(r); g.position.set(x, y + 1, z);
        const it = add(g, o.life || 2.5, (i, k) => { const p = follow?.(); if (p) g.position.set(p.x, y + 1, p.z); wire.rotation.y += 0.04; fade(i, k > 0.85 ? (1 - k) / 0.15 : 1); });
        const geoOwn = wire.geometry; it.dispose = () => geoOwn.dispose(); return handle(it);
      }
      case "buff": {
        const g = new THREE.Group();
        const a = mesh(G.tor, c, 0.8), b = mesh(G.tor, "#ffffff", 0.5);
        a.rotation.x = b.rotation.x = Math.PI / 2; g.add(a, b); g.position.set(x, y, z);
        add(g, o.life || 6, (i, k) => { const p = follow?.(); if (p) g.position.set(p.x, y, p.z); const t = performance.now() / 700; a.position.y = ((t % 1)) * 1.9; b.position.y = (((t + 0.5) % 1)) * 1.9; a.scale.setScalar(0.62); b.scale.setScalar(0.5); fade(i, k > 0.9 ? (1 - k) / 0.1 : 1); });
        return null;
      }
      case "heal": {
        const g = new THREE.Group(); const dots = [];
        for (let i = 0; i < 6; i++) { const d = mesh(G.sph, i % 2 ? "#ffffff" : c, 0.85); d.scale.setScalar(0.07); g.add(d); dots.push(d); }
        flatRing(x, z, c, 0.2, 1.1, 0.7);
        g.position.set(x, y, z);
        add(g, o.life || 1.5, (i, k) => { const p = follow?.(); if (p) g.position.set(p.x, y, p.z); dots.forEach((d, n) => { const a = k * 7 + n * 1.05, rise = ((k * 2.2 + n / 6) % 1); d.position.set(Math.cos(a) * 0.6, 0.2 + rise * 1.8, Math.sin(a) * 0.6); }); fade(i, k > 0.8 ? (1 - k) / 0.2 : 1); });
        return null;
      }
      case "decoy": {
        const g = new THREE.Group();
        const body = mesh(G.cap, c, 0.5), halo = mesh(G.disc, c, 0.35); body.position.y = 0.95; halo.rotation.x = -Math.PI / 2; halo.position.y = 0.04; halo.scale.setScalar(0.8);
        g.add(body, halo); g.position.set(x, y, z); g.rotation.y = yawOf(fx, fz);
        add(g, o.life || 3, (i, k) => { body.material.opacity = (0.3 + 0.25 * Math.sin(performance.now() / 55)) * (k > 0.8 ? (1 - k) / 0.2 : 1); body.scale.x = 1 + Math.sin(performance.now() / 90) * 0.06; });
        flatRing(x, z, c, 0.3, 1.3, 0.5);
        return null;
      }
      case "trap": {
        const g = new THREE.Group();
        const ring = mesh(G.ring, c, 0.85), star = mesh(G.tor, "#ffffff", 0.6), glow = mesh(G.disc, c, 0.18);
        ring.rotation.x = -Math.PI / 2; ring.scale.setScalar(r); glow.rotation.x = -Math.PI / 2; glow.scale.setScalar(r); star.rotation.x = Math.PI / 2; star.scale.setScalar(r * 0.55);
        g.add(ring, glow, star); g.position.set(x, 0.06, z);
        const it = add(g, o.life || 12, (i, k) => { star.rotation.z += 0.05; ring.scale.setScalar(r * (1 + Math.sin(performance.now() / 180) * 0.04)); fade(i, k > 0.9 ? (1 - k) / 0.1 : 1); });
        const h = handle(it); h.pop = () => { flatRing(x, z, c, r, r * 2.2, 0.35); h.end(); }; return h;
      }
      case "grab": {
        const dx = (o.tx ?? x + fx) - x, dz = (o.tz ?? z + fz) - z, l = Math.hypot(dx, dz) || 1;
        const t = mesh(G.box, c, 0.8); t.scale.set(0.1, 0.1, l); t.position.set(x + dx / 2, y + 1, z + dz / 2); t.rotation.y = Math.atan2(dx, dz);
        add(t, 0.4, (i, k) => { t.scale.x = t.scale.y = 0.1 * (1 - k * 0.7); fade(i, 1 - k); });
        flatRing(o.tx ?? x, o.tz ?? z, c, 0.2, 1.0, 0.4);
        return null;
      }
      case "dash": {
        const gh = mesh(G.cap, c, 0.55); gh.position.set(x, y + 0.95, z); gh.rotation.y = yawOf(fx, fz);
        add(gh, 0.45, (i, k) => { gh.scale.set(1 - k * 0.5, 1, 1 - k * 0.5); fade(i, 1 - k); });
        return null;
      }
      default: flatRing(x, z, c, 0.3, r, 0.4); return null;
    }
  }
  /* Self-driven showcase of a form (used by the creator preview). */
  function demo(form, o = {}) {
    const x = o.x ?? 0, z = o.z ?? 0, fx = o.fx ?? 0, fz = o.fz ?? 1, tint = o.tint;
    const drv = (life, fn) => add(new THREE.Object3D(), life, (i, k, dt) => fn(k, dt));
    if (form === "projectile") { const h = play("projectile", o); drv(0.9, (k) => { h.move(x + fx * k * 6, z + fz * k * 6); if (k > 0.97) h.end(); }); }
    else if (form === "beam") { const h = play("beam", o); drv(0.8, (k) => { h.len(Math.min(7, k * 14)); if (k > 0.55) h.end(0.25); }); }
    else if (form === "trap") { const h = play("trap", { ...o, life: 1.6, x: x + fx * 1.5, z: z + fz * 1.5 }); let done = false; drv(1.6, (k) => { if (!done && k > 0.6) { done = true; h.pop(); } }); }
    else if (form === "grab") { play("grab", { ...o, tx: x + fx * 4, tz: z + fz * 4 }); }
    else if (form === "dash") { let n = 0; drv(0.6, (k) => { if (k * 4 >= n) { n++; play("dash", { ...o, x: x + fx * k * 5, z: z + fz * k * 5 }); } }); }
    else if (form === "burst") play("burst", { ...o, r: 3.2 });
    else if (form === "decoy") play("decoy", { ...o, x: x + fx, z: z + fz, life: 1.8 });
    else play(form, { ...o, life: 1.8 });
  }
  function remove(it) { scene.remove(it.obj); it.obj.traverse((m) => { m.material?.dispose?.(); }); it.dispose?.(); }
  function tick(dt) {
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      it.life -= dt;
      const k = it.max > 1e8 ? 0 : 1 - Math.max(0, it.life) / it.max;
      if (it.life <= 0) { remove(it); items.splice(i, 1); continue; }
      it.update?.(it, k, dt);
    }
  }
  function clear() { for (const it of items) remove(it); items.length = 0; }
  function dispose() { clear(); for (const g of Object.values(G)) g.dispose(); }
  return { play, demo, tick, clear, dispose };
}
