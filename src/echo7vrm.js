import { attachActions, makeClipLoader } from "./vrmactions.js";
/* ECHO-7 as a skinned VRM with VRMA idle / walk / run clips, crossfaded by speed. */
export async function loadEcho7Vrm({ THREE, GLTFLoader, VRMLoaderPlugin, VRMUtils, VRMAnimationLoaderPlugin, VRMLookAtQuaternionProxy, createVRMAnimationClip, base = "./assets/char/" }) {
  const loader = new GLTFLoader();
  loader.register((parser) => new VRMLoaderPlugin(parser));
  loader.register((parser) => new VRMAnimationLoaderPlugin(parser));
  const [modelGltf, idleG, walkG, runG] = await Promise.all([
    loader.loadAsync(base + "echo7.vrm"),
    loader.loadAsync(base + "Idle_Loop.vrma"),
    loader.loadAsync(base + "Walk_Loop.vrma"),
    loader.loadAsync(base + "Jog_Fwd_Loop.vrma")
  ]);
  const vrm = modelGltf.userData.vrm;
  if (!vrm) throw new Error("echo7.vrm is not a VRM");
  VRMUtils.removeUnnecessaryVertices(modelGltf.scene);
  VRMUtils.combineSkeletons?.(modelGltf.scene);
  if (vrm.meta?.metaVersion === "0") VRMUtils.rotateVRM0(vrm);
  vrm.scene.traverse((o) => { o.frustumCulled = false; if (o.isMesh) { o.castShadow = true; } });

  /* Glow: let the violet light seams on the suit emit a little, and keep the toon look from MToon. */
  vrm.scene.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (/Tops|Body/.test(m.name) && m.map && "emissive" in m) {
        m.emissiveMap = m.map;
        m.emissive.set("#b05cff");
        m.emissiveIntensity = 0.9;
        m.needsUpdate = true;
      }
    }
  });

  const group = new THREE.Group();
  group.name = "ECHO-7 VRM";
  const box = new THREE.Box3().setFromObject(vrm.scene);
  const height = Math.max(box.max.y - box.min.y, 0.1);
  const scale = 2.12 / height;
  vrm.scene.scale.setScalar(scale);
  vrm.scene.position.y = -box.min.y * scale;
  group.add(vrm.scene);

  /* Armor shells and head module, rigidly attached to the humanoid bones (toon material + outline hulls). */
  const gradient = new THREE.DataTexture(new Uint8Array([70, 70, 70, 255, 170, 170, 175, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
  gradient.minFilter = gradient.magFilter = THREE.NearestFilter; gradient.needsUpdate = true;
  const pearl = new THREE.MeshToonMaterial({ color: "#f1ecff", gradientMap: gradient });
  const black = new THREE.MeshToonMaterial({ color: "#1b1526", gradientMap: gradient });
  const glow = new THREE.MeshBasicMaterial({ color: "#c27bff" });
  const lineMat = new THREE.MeshBasicMaterial({ color: "#1c1230", side: THREE.BackSide });
  const H = height; // model height in its own (unscaled) units
  const hb = (n) => vrm.humanoid.getNormalizedBoneNode(n);
  const part = (bone, mesh, x, y, z, outline = 1.08) => {
    mesh.position.set(x, y, z); bone.add(mesh);
    if (outline) { const o = new THREE.Mesh(mesh.geometry, lineMat); o.position.copy(mesh.position); o.quaternion.copy(mesh.quaternion); o.scale.copy(mesh.scale).multiplyScalar(outline); bone.add(o); }
    return mesh;
  };
  const toLocal = (from, to) => { vrm.scene.updateMatrixWorld(true); const v = new THREE.Vector3(); to.getWorldPosition(v); return from.worldToLocal(v); };
  /* A shell along a bone: from f0..f1 of the bone-to-child vector. */
  function shell(boneName, childName, f0, f1, r0, r1, mat = pearl) {
    const bone = hb(boneName), child = hb(childName); if (!bone || !child) return;
    const dir = toLocal(bone, child); const len = dir.length();
    const geo = new THREE.CylinderGeometry(r1 * H, r0 * H, len * (f1 - f0), 14, 1);
    const m = new THREE.Mesh(geo, mat);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    const mid = dir.clone().multiplyScalar((f0 + f1) / 2);
    part(bone, m, mid.x, mid.y, mid.z);
    // glowing seam ring at each end
    for (const f of [f0 + 0.02, f1 - 0.02]) {
      const t = new THREE.Mesh(new THREE.TorusGeometry((f === f0 + 0.02 ? r0 : r1) * H * 1.02, H * 0.0035, 6, 20), glow);
      t.quaternion.copy(m.quaternion); t.rotateX(Math.PI / 2);
      const p = dir.clone().multiplyScalar(f); t.position.copy(p); bone.add(t);
    }
  }
  for (const side of ["left", "right"]) {
    shell(`${side}UpperArm`, `${side}LowerArm`, 0.16, 0.72, 0.023, 0.019);
    shell(`${side}LowerArm`, `${side}Hand`, 0.3, 0.86, 0.021, 0.017);
    shell(`${side}UpperLeg`, `${side}LowerLeg`, 0.1, 0.72, 0.039, 0.030);
    shell(`${side}LowerLeg`, `${side}Foot`, 0.24, 0.86, 0.030, 0.021);
    /* Pauldron with the violet ring emblem, facing outward. */
    const arm = hb(`${side}UpperArm`); if (!arm) continue;
    const dirOut = side === "left" ? 1 : -1;
    const pad = new THREE.Mesh(new THREE.SphereGeometry(H * 0.036, 18, 14), pearl);
    pad.scale.set(1, 0.95, 1);
    part(arm, pad, 0, H * 0.008, 0);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(H * 0.02, H * 0.0035, 8, 28), glow);
    ring.rotation.x = Math.PI / 2; ring.position.set(0, H * 0.036, 0); arm.add(ring);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.022, H * 0.022, H * 0.003, 20), black);
    core.position.copy(ring.position).add(new THREE.Vector3(0, -H * 0.002, 0)); arm.add(core);
  }
  /* Head module: ear unit with violet ring ports on her left (screen right in front view) and a crown ring. */
  let hairBack = new THREE.Group();
  const head = hb("head");
  if (head) {
    const hz = H * 0.014;
    const ear = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.022, H * 0.022, H * 0.012, 24), black);
    ear.rotation.z = Math.PI / 2; part(head, ear, -H * 0.062, H * 0.04, -hz, 1.1);
    for (const [r, y, z] of [[0.016, 0.04, -hz], [0.008, 0.04, -hz]]) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(H * r, H * 0.0036, 8, 24), glow);
      t.rotation.y = Math.PI / 2; t.position.set(-H * 0.069, H * y, z); head.add(t);
    }
    const band = new THREE.Mesh(new THREE.TorusGeometry(H * 0.066, H * 0.0055, 8, 40, Math.PI * 1.15), black);
    band.rotation.set(0, Math.PI / 2, Math.PI / 2 + 0.2); band.position.set(0, H * 0.052, 0); head.add(band);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.022, H * 0.022, H * 0.008, 20), black);
    crown.position.set(-H * 0.02, H * 0.097, H * 0.03); crown.rotation.set(0.5, 0, 0.35); head.add(crown);
    const crownRing = new THREE.Mesh(new THREE.TorusGeometry(H * 0.014, H * 0.003, 8, 20), glow);
    crownRing.position.copy(crown.position).add(new THREE.Vector3(H * 0.002, H * 0.005, H * 0.002)); crownRing.rotation.copy(crown.rotation); crownRing.rotateX(Math.PI / 2); head.add(crownRing);

  /* Hair: hide Vita's hair and build layered, swept, messy white anime hair on the head bone (toon + outlines). */
  vrm.scene.traverse((o) => { if (o.isMesh && [].concat(o.material).some((m) => /HAIR/.test(m.name || ""))) o.visible = false; });
  const hairGroup = new THREE.Group(); hairGroup.name = "echo7-hair";
  hairBack.position.set(0, 0, 0); hairGroup.add(hairBack); // pivot for lag sway
  const hairMat = new THREE.MeshToonMaterial({ color: "#f7f3ff", gradientMap: gradient, side: THREE.DoubleSide });
  const hairShade = new THREE.MeshToonMaterial({ color: "#e9e1fb", gradientMap: gradient, side: THREE.DoubleSide });
  const hairLine = new THREE.MeshBasicMaterial({ color: "#2a1a45", side: THREE.BackSide });
  const C = new THREE.Vector3(0, H * 0.044, H * 0.002);
  const ax = H * 0.06, ay = H * 0.057, az = H * 0.062;
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const surf = (th, ph, k = 1) => new THREE.Vector3(ax * k * Math.sin(ph) * Math.sin(th), ay * k * Math.cos(ph), -az * k * Math.cos(th) * Math.sin(ph)).add(C);
  function bladeGeometry(pts, w, thick, grow) {
    const n = pts.length, pos = [], idx = [];
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const t = (pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)])).normalize();
      const out = pts[i].clone().sub(C).normalize();
      let side = new THREE.Vector3().crossVectors(t, out); if (side.lengthSq() < 1e-6) side.set(1, 0, 0); side.normalize();
      const nrm = new THREE.Vector3().crossVectors(side, t).normalize();
      const wi = (w * Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.85 + 0.15)), 0.6) * (1 - u * 0.92)) + grow;
      const ti = thick * (1 - u * 0.8) + grow;
      for (const v of [side.clone().multiplyScalar(wi), nrm.clone().multiplyScalar(ti), side.clone().multiplyScalar(-wi), nrm.clone().multiplyScalar(-ti * 0.5)]) pos.push(pts[i].x + v.x, pts[i].y + v.y, pts[i].z + v.z);
    }
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < 4; k++) { const a = i * 4 + k, b = i * 4 + (k + 1) % 4, c = (i + 1) * 4 + k, d = (i + 1) * 4 + (k + 1) % 4; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  function strand(parent, th, ph, len, o = {}) {
    const steps = 9, pts = [];
    let p = surf(th, ph, 0.98);
    const nrm = p.clone().sub(C).normalize();
    const tang = new THREE.Vector3(Math.cos(th), 0, Math.sin(th)).multiplyScalar(o.sweep ?? 0).add(new THREE.Vector3(0, -1, 0).multiplyScalar(o.fall ?? 1)).add(nrm.clone().multiplyScalar(o.puff ?? 0.25));
    let d = tang.normalize();
    pts.push(p.clone());
    for (let i = 1; i <= steps; i++) {
      p = p.clone().add(d.clone().multiplyScalar(len / steps));
      d.add(new THREE.Vector3(o.curveX ?? 0, -(o.gravity ?? 0.08), o.curveZ ?? 0)).normalize();
      const q = p.clone().sub(C); const e = Math.hypot(q.x / (ax * 1.06), q.y / (ay * 1.06), q.z / (az * 1.06));
      if (e < 1) p.copy(C).add(q.multiplyScalar(1 / e));   // keep strands outside the skull
      pts.push(p.clone());
    }
    const w = (o.w ?? 0.016) * H, t = (o.t ?? 0.006) * H;
    const m = new THREE.Mesh(bladeGeometry(pts, w, t, 0), o.shade ? hairShade : hairMat);
    const l = new THREE.Mesh(bladeGeometry(pts, w, t, H * 0.0022), hairLine);
    parent.add(l); parent.add(m);
  }
  /* Skull caps (top + back) give volume under the strands. */
  const capTop = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 16, 0, Math.PI * 2, 0, 1.05), hairShade);
  capTop.scale.set(ax * 1.04, ay * 1.04, az * 1.04); capTop.position.copy(C); hairGroup.add(capTop);
  const capBack = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 16, -Math.PI * 0.08, Math.PI * 1.16, 0.9, 1.15), hairShade);
  capBack.scale.set(ax * 1.04, ay * 1.04, az * 1.04); capBack.position.copy(C); hairGroup.add(capBack);
  // crown: swept clumps over the top (kept off the face), flowing toward her right
  for (let i = 0; i < 34; i++) { const top = rnd() < 0.45; strand(hairGroup, top ? -3.1 + rnd() * 6.2 : 1.1 + rnd() * 4.1, top ? 0.1 + rnd() * 0.4 : 0.45 + rnd() * 0.45, H * (0.05 + rnd() * 0.04), { sweep: 1.1, fall: top ? 0.12 : 0.7, puff: 0.35, gravity: 0.1, w: 0.028 + rnd() * 0.014, t: 0.009, shade: rnd() < 0.4 }); }
  // back layers (these sway), ending around the nape
  for (let i = 0; i < 18; i++) strand(hairBack, (rnd() < 0.5 ? 1 : -1) * (1.9 + rnd() * 1.2), 1.0 + rnd() * 0.7, H * (0.06 + rnd() * 0.05), { sweep: (rnd() - 0.5) * 0.4, fall: 1, puff: 0.2, gravity: 0.03, w: 0.024 + rnd() * 0.01, t: 0.008, shade: rnd() < 0.45 });
  // side locks framing the face, ending near the jaw
  for (const sd of [-1, 1]) for (let i = 0; i < 4; i++) strand(hairGroup, sd * (1.3 + i * 0.12), 1.05 + i * 0.1, H * (0.07 + rnd() * 0.03), { sweep: -sd * 0.05, fall: 1, puff: 0.15, w: 0.02, t: 0.007, shade: i % 2 === 0 });
  // bangs: pointed blades from the hairline, swept diagonally across the forehead
  for (let i = 0; i < 9; i++) { const th = -0.8 + i * 0.2 + (rnd() - 0.5) * 0.05; strand(hairGroup, th, 0.5 + 0.05 * Math.sin(i * 1.7), H * (0.04 + rnd() * 0.02), { sweep: -1.3, fall: 0.3, puff: 0.7, gravity: 0.1, w: 0.024, t: 0.007, shade: i % 3 === 1 }); }
  // a few messy flyaways
  for (let i = 0; i < 5; i++) strand(hairGroup, -3 + rnd() * 6, 0.25 + rnd() * 0.3, H * (0.035 + rnd() * 0.03), { sweep: (rnd() - 0.5) * 2, fall: 0, puff: 1.0, gravity: 0.1, w: 0.012, t: 0.005 });
  head.add(hairGroup);

  }

  if (vrm.lookAt) { const proxy = new VRMLookAtQuaternionProxy(vrm.lookAt); proxy.name = "lookAtQuaternionProxy"; vrm.scene.add(proxy); }
  const mixer = new THREE.AnimationMixer(vrm.scene);
  const make = (g) => mixer.clipAction(createVRMAnimationClip(g.userData.vrmAnimations[0], vrm));
  const actions = { idle: make(idleG), walk: make(walkG), run: make(runG) };
  const fx = await attachActions({ THREE, vrm, mixer, createVRMAnimationClip, loadClip: makeClipLoader(loader, base), names: ["jab", "cross", "hook", "roll", "hit", "down", "getup", "shield"] });
  for (const a of Object.values(actions)) { a.setLoop(THREE.LoopRepeat, Infinity); a.play(); a.setEffectiveWeight(0); }
  actions.idle.setEffectiveWeight(1);
  let swayT = 0;
  let loco = 0; // 0 idle, 1 walk, 2 run
  const state = { loco: 0, weights: { idle: 1, walk: 0, run: 0 } };

  function update(delta, target) {
    loco += (target - loco) * (1 - Math.exp(-7 * delta));
    const ov = fx.step(delta);
    const w = { idle: Math.max(0, 1 - loco) * (1 - ov), walk: (loco <= 1 ? loco : Math.max(0, 2 - loco)) * (1 - ov), run: Math.max(0, loco - 1) * (1 - ov) };
    for (const k of Object.keys(actions)) actions[k].setEffectiveWeight(w[k]);
    actions.walk.timeScale = 1.45; // Walk_Loop reads ~1.7 m/s at this size; world walk is 2.8
    actions.run.timeScale = 1.35; // Jog_Fwd_Loop ~3.8 m/s; world run is 5.2
    state.loco = loco; state.weights = w;
    swayT += delta; hairBack.rotation.x += ((-0.07 * loco + Math.sin(swayT * 1.7) * 0.012) - hairBack.rotation.x) * (1 - Math.exp(-6 * delta));
    hairBack.rotation.z = Math.sin(swayT * 2.3) * 0.012 * (0.3 + loco);
    mixer.update(delta);
    vrm.update(delta);
  }
  group.userData.vrmController = { update, state, vrm, fx };
  return group;
}
