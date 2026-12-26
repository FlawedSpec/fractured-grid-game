/* Session 42: ambient NPC routines + reactive world states (design 2d), Lowline only.
   - Porter walks a short loop between (-22,12) and (-18,8) and stops while nearby enemies are alert/chasing.
   - Reactive states read completed quests from the saved quest state, so they persist across reloads:
       spare_light        -> three Coil Market stall lamps glow warm (were dim)
       names_under_paint  -> chalk rubbings of marks appear on the Memory Wall
       white_eye_patrol   -> Glasswatch white sweep stops, the eye dims
       missing_beat       -> Lantern Court pulse rig pulses steadily
   No new dialogue, names or story text. Visual only; no new colliders. */
export function createAmbient({ THREE, scene, world, characterRoot, combat }) {
  const group = new THREE.Group(); group.name = "Ambient reactions (S42)"; scene.add(group);
  const regionRef = () => world.region;
  const state = { porter: { x: -22, z: 12, moving: false, paused: false, t: 0, dist: 0 }, done: [], lamps: false, marks: false, eyeQuiet: false, rigSteady: false };

  /* ---------- Coil Market lamps ---------- */
  const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#4a3a2a") });
  const capMat = new THREE.MeshBasicMaterial({ color: "#1a1422" });
  /* Session 43: larger paper-lantern shades so the Spare Light change reads clearly in screenshots. */
  const lampGeo = new THREE.CylinderGeometry(0.34, 0.42, 0.72, 10);
  const capGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.07, 10);
  const lamps = new THREE.InstancedMesh(lampGeo, lampMat, 3), caps = new THREE.InstancedMesh(capGeo, capMat, 3);
  const glows = [], pools = [];
  const glowTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d");
    const grd = g.createRadialGradient(32, 32, 2, 32, 32, 31); grd.addColorStop(0, "rgba(255,255,255,1)"); grd.addColorStop(0.4, "rgba(255,255,255,.45)"); grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t; })();
  const LAMP_POS = [[-25.3, 3.6], [-30.2, 5.0], [-31.3, 10.6]];
  const marketLight = new THREE.PointLight("#ffb45c", 0, 9, 1.6);
  {
    const d = new THREE.Object3D();
    LAMP_POS.forEach(([x, z], i) => {
      const y = (regionRef()?.heightAt?.(x, z) ?? 0);
      d.position.set(x, y + 2.62, z); d.updateMatrix(); lamps.setMatrixAt(i, d.matrix);
      d.position.set(x, y + 3.02, z); d.updateMatrix(); caps.setMatrixAt(i, d.matrix);
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color("#ffb45c"), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      s.position.set(x, y + 2.62, z); s.scale.set(3.4, 3.4, 1); group.add(s); glows.push(s);
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), new THREE.MeshBasicMaterial({ map: glowTex, color: new THREE.Color("#ffb45c"), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      pool.rotation.x = -Math.PI / 2; pool.position.set(x, y + 0.04, z); group.add(pool); pools.push(pool);
    });
    lamps.name = "Coil Market stall lamps"; group.add(lamps); group.add(caps);
    marketLight.position.set(-29.0, 3.2, 6.4); group.add(marketLight);
  }

  /* ---------- Memory Wall chalk marks (rubbings) ---------- */
  const marks = new THREE.Group(); marks.name = "Memory Wall recovered marks"; marks.visible = false; group.add(marks);
  {
    const L = regionRef()?.landmarks?.wall || { x: -15, z: -25 };
    // The memorial's front faces away from node E1 (-7,-40) (see region.js Memory Wall), toward the plaza side.
    const ex = -7 - L.x, ez = -40 - L.z, dl = Math.hypot(ex, ez);
    const nx = -ex / dl, nz = -ez / dl;
    const tx = -nz, tz = nx;
    const yaw = Math.atan2(nx, nz);
    // three chalk rubbings: pale paper sheets with chalk strokes, one shared canvas texture
    const tex = (() => {
      const c = document.createElement("canvas"); c.width = 128; c.height = 160; const g = c.getContext("2d");
      g.fillStyle = "#e9e3d2"; g.fillRect(0, 0, 128, 160);
      g.strokeStyle = "rgba(120,90,170,.35)"; g.lineWidth = 3; g.strokeRect(4, 4, 120, 152);
      g.strokeStyle = "#4b3f6b"; g.lineWidth = 5; g.lineCap = "round";
      for (const [x0, y0, x1, y1] of [[22, 40, 104, 36], [26, 62, 96, 66], [20, 84, 108, 80], [30, 106, 90, 110], [24, 128, 100, 124]]) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
      g.fillStyle = "#6a55a0"; g.beginPath(); g.arc(64, 20, 7, 0, Math.PI * 2); g.fill();
      return new THREE.CanvasTexture(c);
    })();
    const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    [[-3.9, 0.35], [3.7, -0.25], [0.0, 0.1]].forEach(([u, tilt], i) => {
      const d = 2.6 + (i === 2 ? 0.5 : 0);
      const x = L.x + nx * d + tx * u, z = L.z + nz * d + tz * u;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.2), mat);
      m.rotation.set(-Math.PI / 2, 0, 0); m.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), yaw + tilt);
      m.position.set(x, (regionRef()?.heightAt?.(x, z) ?? 0) + 0.035, z);
      marks.add(m);
    });
  }

  /* ---------- Session 43: recovered chalk marks on the Memory Wall itself (Names Under Paint) ---------- */
  const wallMarks = new THREE.Group(); wallMarks.name = "Memory Wall recovered chalk"; wallMarks.visible = false; group.add(wallMarks);
  {
    const L = regionRef()?.landmarks?.wall || { x: -15, z: -25 };
    const ex = -7 - L.x, ez = -40 - L.z, el = Math.hypot(ex, ez);
    const yaw = Math.atan2(-ex, -ez), fc = Math.cos(yaw), fs = Math.sin(yaw);
    const ox = L.x + ex / el * 1.5, oz = L.z + ez / el * 1.5;
    const fp = (lx, ly, lz) => [ox + lx * fc + lz * fs, ly, oz - lx * fs + lz * fc];
    const tex = (seed) => {
      const c = document.createElement("canvas"); c.width = 512; c.height = 384; const g = c.getContext("2d");
      let r = seed; const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
      g.lineCap = "round"; g.lineJoin = "round";
      for (let i = 0; i < 4; i++) { g.fillStyle = "rgba(60,52,84,.55)"; g.fillRect(30 + rnd() * 380, 30 + rnd() * 260, 60 + rnd() * 70, 30 + rnd() * 40); }
      const chalk = (pts, col, lw) => { g.strokeStyle = col; g.lineWidth = lw; g.shadowColor = col; g.shadowBlur = 10; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x + (rnd() - 0.5) * 4, y + (rnd() - 0.5) * 4) : g.moveTo(x, y))); g.stroke(); };
      for (let row = 0; row < 4; row++) {
        const y = 70 + row * 78; let x = 36 + rnd() * 30;
        while (x < 440) {
          const wdt = 40 + rnd() * 50;
          const pts = []; for (let k = 0; k <= 6; k++) pts.push([x + (wdt * k) / 6, y + Math.sin(k * 1.7 + row) * 9 + (rnd() - 0.5) * 6]);
          chalk(pts, row % 2 ? "rgba(236,228,255,.95)" : "rgba(214,190,255,.95)", 7);
          x += wdt + 18 + rnd() * 20;
        }
      }
      g.shadowBlur = 8; g.strokeStyle = "rgba(255,214,140,.9)"; g.lineWidth = 5;
      for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(60 + rnd() * 400, 40 + rnd() * 310, 9 + rnd() * 8, 0, Math.PI * 2); g.stroke(); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    };
    [[-4.1, 1], [4.1, 2]].forEach(([u, seed]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 3.3), new THREE.MeshBasicMaterial({ map: tex(seed), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      const [x, y, z] = fp(u, 2.05, 0.465);
      m.position.set(x, y, z); m.rotation.y = yaw; m.renderOrder = 2;
      wallMarks.add(m);
    });
  }

  /* ---------- Session 43: Wall Keeper chalk motion (existing Wall Keeper only, no duplicates) ---------- */
  const wk = { holder: null, sk: null, bones: null, chalk: null, board: null, phase: 0, active: false, hand: new THREE.Vector3() };
  function findKeeper() {
    if (wk.holder && wk.holder.parent) return wk.holder;
    const g = scene.getObjectByName("Story NPCs"); if (!g) return null;
    wk.holder = g.children.find((h) => h.userData.npcId === "wall_keeper") || null; wk.sk = null; return wk.holder;
  }
  function keeperBones() {
    if (wk.bones || !wk.holder) return wk.bones;
    let sk = null; wk.holder.traverse((o) => { if (o.isSkinnedMesh && !sk) sk = o; });
    if (!sk) return null;
    const by = (n) => sk.skeleton.bones.find((b) => b.name === n);
    const bones = { rUpper: by("J_Bip_R_UpperArm"), rLower: by("J_Bip_R_LowerArm"), rHand: by("J_Bip_R_Hand"), lUpper: by("J_Bip_L_UpperArm"), lLower: by("J_Bip_L_LowerArm"), lHand: by("J_Bip_L_Hand") };
    if (!bones.rUpper || !bones.rLower || !bones.rHand) return null;
    wk.sk = sk; wk.bones = bones;
    const N = (n) => { let f = null; wk.holder.traverse((o) => { if (!f && o.name.endsWith("Normalized_" + n)) f = o; }); return f; };
    wk.norm = { rUpper: N("J_Bip_R_UpperArm"), rLower: N("J_Bip_R_LowerArm"), lUpper: N("J_Bip_L_UpperArm"), lLower: N("J_Bip_L_LowerArm") };
    const chalk = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.13, 6), new THREE.MeshBasicMaterial({ color: "#efe6ff" }));
    chalk.name = "Wall Keeper chalk stick"; scene.add(chalk); wk.chalk = chalk;
    const board = new THREE.Group(); board.name = "Wall Keeper chalk board";
    const slab = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.46, 0.025), new THREE.MeshToonMaterial({ color: "#2b2440" }));
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.42), new THREE.MeshBasicMaterial({ color: "#3a3150" })); face.position.z = 0.014;
    const strokes = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.36), new THREE.MeshBasicMaterial({ color: "#d9c8ff", transparent: true, opacity: 0.85 })); strokes.position.z = 0.016;
    board.add(slab, face, strokes); scene.add(board); wk.board = board;
    return bones;
  }
  const _q = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _qh = new THREE.Quaternion();
  function setBone(nb, bone, rx, ry, rz, w) {
    if (!bone || w <= 0) return;
    _e.set(rx, ry, rz); _q.setFromEuler(_e);
    bone.quaternion.slerp(_q, w);
    if (nb && nb !== bone) nb.quaternion.slerp(_q, w);
  }
  function turnBone(bone, rx, ry, rz, w) {
    if (!bone || w <= 0) return;
    _e.set(rx, ry, rz); _q.setFromEuler(_e);
    _q.multiply(bone.quaternion);
    bone.quaternion.slerp(_q, w);
  }
  function updateKeeper(dt, t) {
    const h = findKeeper(); if (!h || !h.visible) { if (wk.chalk) { wk.chalk.visible = false; wk.board.visible = false; } return; }
    const bones = keeperBones(); if (!bones) return;
    // Session 44: station her at the Memory Wall's right chalk panel, facing the wall while she writes.
    if (!wk.stationed && !world.room) {
      const sx = -11.0, sz = -22.15;
      if (!(world.collides?.(sx, sz))) { h.position.x = sx; h.position.z = sz; h.position.y = regionRef()?.heightAt?.(sx, sz) ?? h.position.y; wk.stationed = true; }
    }
    const px = characterRoot.position.x, pz = characterRoot.position.z;
    const talking = !!world.story?.busy?.() && Math.hypot(px - h.position.x, pz - h.position.z) < 3.2;
    const target = talking ? 0 : 1;
    const fig = h.children[0];
    if (fig && !talking && !world.room) {
      fig.rotation.y = Math.PI; // runs after dialogue's turn-to-player, so she keeps facing the wall
    }
    wk.phase += (target - wk.phase) * (1 - Math.exp(-5 * dt));
    const w = wk.phase;
    const sw = Math.sin(t * 3.1), sw2 = Math.sin(t * 6.2 + 0.8);
    // Session 44: writing pose. Absolute bone rotations (idle rest is overwritten each frame before this),
    // chosen so her chalk arm reaches forward to the wall at about shoulder height.
    setBone(wk.norm.rUpper, bones.rUpper, -0.9, 0, -0.7 + sw * 0.05, w);
    setBone(wk.norm.rLower, bones.rLower, 0, -0.6 + sw2 * 0.12, sw * 0.06, w);
    setBone(wk.norm.lUpper, bones.lUpper, 0, 0, 0.75, w * 0.6);
    setBone(wk.norm.lLower, bones.lLower, 0, 0.6, 0.9, w * 0.6);
    h.updateWorldMatrix(true, true);
    bones.rHand.getWorldPosition(wk.hand);
    bones.rHand.getWorldQuaternion(_qp);
    wk.chalk.position.copy(wk.hand).add(_v.set(0, -0.06, 0.04).applyQuaternion(_qp));
    wk.chalk.quaternion.copy(_qp);
    wk.chalk.visible = w > 0.3;
    if (bones.lHand) {
      bones.lHand.getWorldPosition(_s);
      wk.board.position.copy(_s); wk.board.position.y += 0.1;
      h.children[0].getWorldQuaternion(_qh);
      wk.board.quaternion.copy(_qh);
      wk.board.rotateX(-0.6);
      wk.board.visible = false; /* S43: board sat behind her back and read as broken; hidden (fallback) */
    }
    state.wallKeeper = { writing: w > 0.5, talking, vrm: true, hand: [+wk.hand.x.toFixed(2), +wk.hand.y.toFixed(2), +wk.hand.z.toFixed(2)], phase: +w.toFixed(2) };
  }

  /* ---------- helpers ---------- */
  function doneList() { try { return window.__quests?.getState?.().done || []; } catch { return []; } }
  let lastKey = "";
  function applyDone() {
    const done = doneList(); const key = done.slice().sort().join(",");
    if (key === lastKey) return;
    lastKey = key; state.done = done;
    state.lamps = done.includes("spare_light");
    state.marks = done.includes("names_under_paint");
    state.eyeQuiet = done.includes("white_eye_patrol");
    state.rigSteady = done.includes("missing_beat");
    lampMat.color.set(state.lamps ? "#ffc070" : "#4a3a2a");
    if (state.lamps) lampMat.color.multiplyScalar(2.4);
    for (const s of glows) { s.material.opacity = state.lamps ? 0.75 : 0; s.scale.setScalar(state.lamps ? 3.4 : 2.2); }
    marks.visible = state.marks;
    wallMarks.visible = state.marks;
    for (const p of pools) p.material.opacity = state.lamps ? 0.32 : 0;
    marketLight.intensity = state.lamps ? 14 : 0;
    if (regionRef()) { regionRef().eyeQuiet = state.eyeQuiet; regionRef().rigSteady = state.rigSteady; }
  }

  /* ---------- Porter routine ---------- */
  const A = [-22, 12], Bp = [-18, 8];
  const porter = { p: 0, dir: 1, wait: 1.5, pauseHold: 0 };
  let holder = null;
  function findPorter() {
    if (holder && holder.parent) return holder;
    const g = scene.getObjectByName("Story NPCs"); if (!g) return null;
    holder = g.children.find((h) => h.userData.npcId === "porter") || null; return holder;
  }
  function enemyProximity() {
    try {
      const es = combat?.getState?.().enemies || [];
      const h = holder; if (!h) return { alertNear: false, liveNear: false };
      let alertNear = false, liveNear = false;
      for (const e of es) {
        if (e.hp <= 0) continue;
        const d = Math.hypot(e.x - h.position.x, e.z - h.position.z);
        if (d < 13) liveNear = true;
        if (d < 11 && (e.alert > 0 || ["chase", "attack", "alert", "search"].includes(e.state))) alertNear = true;
      }
      return { alertNear, liveNear };
    } catch { return { alertNear: false, liveNear: false }; }
  }
  const SPEED = 0.9, LEN = Math.hypot(Bp[0] - A[0], Bp[1] - A[1]);
  function updatePorter(dt) {
    const h = findPorter(); if (!h) return;
    if (!h.visible) return;
    const st = state.porter;
    const px = characterRoot.position.x, pz = characterRoot.position.z;
    const talking = !!world.story?.busy?.() && Math.hypot(px - h.position.x, pz - h.position.z) < 3.2;
    const { alertNear, liveNear } = enemyProximity();
    if (alertNear) porter.pauseHold = 1.6;
    else if (!liveNear) porter.pauseHold = 0;
    else if (porter.pauseHold > 0) porter.pauseHold = Math.max(0, porter.pauseHold - dt);
    const combatNear = alertNear || porter.pauseHold > 0;
    st.paused = combatNear;
    let moving = false;
    if (!combatNear) {
      if (porter.wait > 0) porter.wait -= dt;
      else {
        porter.p += porter.dir * SPEED * dt / LEN; moving = true;
        if (porter.p >= 1) { porter.p = 1; porter.dir = -1; porter.wait = 2.2; }
        if (porter.p <= 0) { porter.p = 0; porter.dir = 1; porter.wait = 2.2; }
      }
    }
    const e = porter.p * porter.p * (3 - 2 * porter.p);
    const x = A[0] + (Bp[0] - A[0]) * e, z = A[1] + (Bp[1] - A[1]) * e;
    if (!(world.collides?.(x, z))) { h.position.x = x; h.position.z = z; h.position.y = regionRef()?.heightAt?.(x, z) ?? h.position.y; }
    // face the walking direction by turning the holder (dialogue turns the figure inside it toward the player when near)
    const vx = (Bp[0] - A[0]) * porter.dir, vz = (Bp[1] - A[1]) * porter.dir;
    const want = talking ? h.rotation.y : Math.atan2(vx, vz) - Math.PI;
    let diff = want - h.rotation.y; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    h.rotation.y += diff * (1 - Math.exp(-4 * dt));
    st.x = h.position.x; st.z = h.position.z; st.moving = moving; st.talking = talking;
  }

  function update(dt, t) {
    if (!world.isActive?.()) return;
    applyDone();
    if (!world.room) { updatePorter(Math.min(dt, 0.05)); updateKeeper(Math.min(dt, 0.05), t); }
  }
  state.wallKeeper = { writing: false, vrm: false };
  window.__ambient = state;
  return { update, state, group };
}
