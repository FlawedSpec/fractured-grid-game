/* Kaizen (Glitch Ronin, she/her) as a skinned VRM: recolored CC0 "Vita" (tools/make_kaizen_vrm.py) plus simple procedural gear
   (black armor shells with cyan seams, a glowing katana, gold ear rings, a torn cape and floating glitch cubes).
   Hair is the base model's hair, recolored silver: no procedural hair. Same VRMA clips as ECHO-7. */
import { attachActions, makeClipLoader } from "./vrmactions.js";
export async function loadKaizenVrm({ THREE, GLTFLoader, VRMLoaderPlugin, VRMUtils, VRMAnimationLoaderPlugin, VRMLookAtQuaternionProxy, createVRMAnimationClip, base = "./assets/char/" }) {
  const loader = new GLTFLoader();
  loader.register((parser) => new VRMLoaderPlugin(parser));
  loader.register((parser) => new VRMAnimationLoaderPlugin(parser));
  const [modelGltf, idleG, walkG, runG] = await Promise.all([
    loader.loadAsync(base + "kaizen.vrm"),
    loader.loadAsync(base + "Idle_Loop.vrma"),
    loader.loadAsync(base + "Walk_Loop.vrma"),
    loader.loadAsync(base + "Jog_Fwd_Loop.vrma")
  ]);
  const vrm = modelGltf.userData.vrm;
  if (!vrm) throw new Error("kaizen.vrm is not a VRM");
  VRMUtils.removeUnnecessaryVertices(modelGltf.scene);
  VRMUtils.combineSkeletons?.(modelGltf.scene);
  if (vrm.meta?.metaVersion === "0") VRMUtils.rotateVRM0(vrm);
  vrm.scene.traverse((o) => { o.frustumCulled = false; if (o.isMesh) o.castShadow = true; });
  vrm.scene.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (/Tops|Body/.test(m.name) && m.map && "emissive" in m) { m.emissiveMap = m.map; m.emissive.set("#19e6ff"); m.emissiveIntensity = 0.25; m.needsUpdate = true; }
    }
  });
  const group = new THREE.Group();
  group.name = "Kaizen VRM";
  const box = new THREE.Box3().setFromObject(vrm.scene);
  const height = Math.max(box.max.y - box.min.y, 0.1);
  const scale = 2.12 / height;
  vrm.scene.scale.setScalar(scale);
  vrm.scene.position.y = -box.min.y * scale;
  group.add(vrm.scene);

  const gradient = new THREE.DataTexture(new Uint8Array([60, 60, 70, 255, 150, 150, 165, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
  gradient.minFilter = gradient.magFilter = THREE.NearestFilter; gradient.needsUpdate = true;
  const black = new THREE.MeshToonMaterial({ color: "#17141f", gradientMap: gradient });
  const steel = new THREE.MeshToonMaterial({ color: "#3a3d4d", gradientMap: gradient });
  const gold = new THREE.MeshToonMaterial({ color: "#e8b23c", gradientMap: gradient, emissive: "#6b4a00", emissiveIntensity: 0.5 });
  const cyan = new THREE.MeshBasicMaterial({ color: "#19e6ff" });
  const lineMat = new THREE.MeshBasicMaterial({ color: "#0b0a14", side: THREE.BackSide });
  const H = height;
  const hb = (n) => vrm.humanoid.getNormalizedBoneNode(n);
  const part = (bone, mesh, x, y, z, outline = 1.08) => {
    mesh.position.set(x, y, z); bone.add(mesh);
    if (outline) { const o = new THREE.Mesh(mesh.geometry, lineMat); o.position.copy(mesh.position); o.quaternion.copy(mesh.quaternion); o.scale.copy(mesh.scale).multiplyScalar(outline); bone.add(o); }
    return mesh;
  };
  const toLocal = (from, to) => { vrm.scene.updateMatrixWorld(true); const v = new THREE.Vector3(); to.getWorldPosition(v); return from.worldToLocal(v); };
  function shell(boneName, childName, f0, f1, r0, r1, mat = black) {
    const bone = hb(boneName), child = hb(childName); if (!bone || !child) return;
    const dir = toLocal(bone, child); const len = dir.length();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1 * H, r0 * H, len * (f1 - f0), 12, 1), mat);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    const mid = dir.clone().multiplyScalar((f0 + f1) / 2);
    part(bone, m, mid.x, mid.y, mid.z);
    for (const f of [f0 + 0.02, f1 - 0.02]) {
      const t = new THREE.Mesh(new THREE.TorusGeometry((f === f0 + 0.02 ? r0 : r1) * H * 1.02, H * 0.003, 6, 18), cyan);
      t.quaternion.copy(m.quaternion); t.rotateX(Math.PI / 2); t.position.copy(dir.clone().multiplyScalar(f)); bone.add(t);
    }
  }
  /* Left arm and both lower legs armored; right forearm gets a heavier gauntlet (Kaizen's blade arm). */
  shell("leftLowerArm", "leftHand", 0.25, 0.9, 0.024, 0.019);
  shell("rightLowerArm", "rightHand", 0.2, 0.92, 0.026, 0.02);
  for (const side of ["left", "right"]) {
    shell(`${side}LowerLeg`, `${side}Foot`, 0.2, 0.88, 0.032, 0.022);
    shell(`${side}UpperLeg`, `${side}LowerLeg`, 0.12, 0.6, 0.04, 0.033);
  }
  /* Single asymmetric pauldron (left) with a cyan seam, like the art. */
  const lArm = hb("leftUpperArm");
  if (lArm) {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(H * 0.034, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), steel);
    part(lArm, pad, 0, H * 0.012, 0);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(H * 0.03, H * 0.003, 6, 22), cyan); ring.rotation.x = Math.PI / 2; ring.position.set(0, H * 0.012, 0); lArm.add(ring);
  }
  /* Gold ear rings and a thin cyan headband. */
  const head = hb("head");
  if (head) {
    for (const sx of [-1, 1]) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(H * 0.009, H * 0.0025, 6, 14), gold); r.rotation.y = Math.PI / 2;
      r.position.set(sx * H * 0.062, H * 0.034, H * 0.0); head.add(r);
    }
    const band = new THREE.Mesh(new THREE.TorusGeometry(H * 0.066, H * 0.0035, 6, 36, Math.PI * 1.2), cyan);
    band.rotation.set(Math.PI / 2 - 0.15, 0, Math.PI * 0.9); band.position.set(0, H * 0.064, 0); head.add(band);
  }
  /* Torn cape: three black panels with cyan "glitch" edges on the upper back. */
  const chest = hb("upperChest") || hb("chest") || hb("spine");
  const capes = [];
  if (chest) {
    for (let i = 0; i < 3; i++) {
      const w = H * (0.06 - i * 0.012), len = H * (0.20 + i * 0.04);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(w, len, H * 0.004), black);
      panel.position.set((i - 1) * H * 0.036, -len * 0.45 + H * 0.01, -H * 0.045);
      panel.rotation.x = 0.12; chest.add(panel); capes.push(panel);
      const edge = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, H * 0.004, H * 0.006), cyan);
      edge.position.set(panel.position.x, panel.position.y - len / 2, panel.position.z); edge.rotation.x = 0.12; chest.add(edge);
    }
  }
  /* Katana in the right hand: handle, guard, glowing blade. Axis chosen so the blade extends past the knuckles. */
  const rh = hb("rightHand");
  const blade = new THREE.Group(); blade.name = "kaizen-blade";
  if (rh) {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.006, H * 0.006, H * 0.07, 8), black); handle.rotation.z = Math.PI / 2; handle.position.x = -H * 0.012; blade.add(handle);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(H * 0.004, H * 0.028, H * 0.012), gold); guard.position.x = -H * 0.05; blade.add(guard);
    const edgeGeo = new THREE.BoxGeometry(H * 0.34, H * 0.012, H * 0.0035);
    const core = new THREE.Mesh(edgeGeo, cyan); core.position.x = -H * 0.222; blade.add(core);
    const hull = new THREE.Mesh(edgeGeo, lineMat); hull.scale.set(1.01, 1.7, 3.4); hull.position.copy(core.position); blade.add(hull);
    const halo = new THREE.Mesh(new THREE.BoxGeometry(H * 0.34, H * 0.03, H * 0.002), new THREE.MeshBasicMaterial({ color: "#19e6ff", transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false })); halo.position.copy(core.position); blade.add(halo);
    blade.userData = { core, halo };
    rh.add(blade);
  }
  /* Glitch accents: small cyan/gold cubes that jitter around the shoulders. */
  const cubes = [];
  const hips = hb("spine") || hb("hips");
  if (hips) {
    for (let i = 0; i < 7; i++) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(H * 0.012, H * 0.012, H * 0.012), i % 3 ? cyan : new THREE.MeshBasicMaterial({ color: "#ffd166" }));
      c.userData = { a: i * 0.9, r: H * (0.07 + (i % 3) * 0.02), y: H * (0.12 + (i % 4) * 0.03) };
      hips.add(c); cubes.push(c);
    }
  }

  if (vrm.lookAt) { const proxy = new VRMLookAtQuaternionProxy(vrm.lookAt); proxy.name = "lookAtQuaternionProxy"; vrm.scene.add(proxy); }
  const mixer = new THREE.AnimationMixer(vrm.scene);
  const make = (g) => mixer.clipAction(createVRMAnimationClip(g.userData.vrmAnimations[0], vrm));
  const actions = { idle: make(idleG), walk: make(walkG), run: make(runG) };
  const fx = await attachActions({ THREE, vrm, mixer, createVRMAnimationClip, loadClip: makeClipLoader(loader, base), names: ["slashA", "slashB", "slashC", "roll", "hit", "down", "getup"] });
  for (const a of Object.values(actions)) { a.setLoop(THREE.LoopRepeat, Infinity); a.play(); a.setEffectiveWeight(0); }
  actions.idle.setEffectiveWeight(1);
  let loco = 0, t = 0;
  const state = { loco: 0, weights: { idle: 1, walk: 0, run: 0 } };
  function update(delta, target) {
    loco += (target - loco) * (1 - Math.exp(-7 * delta));
    const ov = fx.step(delta);
    const w = { idle: Math.max(0, 1 - loco) * (1 - ov), walk: (loco <= 1 ? loco : Math.max(0, 2 - loco)) * (1 - ov), run: Math.max(0, loco - 1) * (1 - ov) };
    for (const k of Object.keys(actions)) actions[k].setEffectiveWeight(w[k]);
    actions.walk.timeScale = 1.45; actions.run.timeScale = 1.35;
    state.loco = loco; state.weights = w;
    t += delta;
    for (const c of cubes) { const u = c.userData; c.position.set(Math.cos(t * 0.8 + u.a) * u.r, u.y + Math.sin(t * 1.7 + u.a) * H * 0.01, Math.sin(t * 0.8 + u.a) * u.r - H * 0.02); c.visible = (Math.floor(t * 9 + u.a * 3) % 7) !== 0; c.rotation.set(t * 2 + u.a, t * 1.4, 0); }
    for (const p of capes) p.rotation.x = 0.12 + 0.16 * loco + Math.sin(t * 2 + p.position.x * 40) * 0.03;
    if (blade.userData.halo) blade.userData.halo.material.opacity = 0.24 + Math.sin(t * 6) * 0.06;
    mixer.update(delta);
    vrm.update(delta);
  }
  group.userData.vrmController = { update, state, vrm, fx, blade };
  return group;
}
