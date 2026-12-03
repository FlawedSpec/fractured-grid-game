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
    shell(`${side}UpperArm`, `${side}LowerArm`, 0.22, 0.88, 0.023, 0.019);
    shell(`${side}LowerArm`, `${side}Hand`, 0.2, 0.9, 0.021, 0.017);
    shell(`${side}UpperLeg`, `${side}LowerLeg`, 0.12, 0.88, 0.039, 0.030);
    shell(`${side}LowerLeg`, `${side}Foot`, 0.12, 0.9, 0.030, 0.021);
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
  }

  if (vrm.lookAt) { const proxy = new VRMLookAtQuaternionProxy(vrm.lookAt); proxy.name = "lookAtQuaternionProxy"; vrm.scene.add(proxy); }
  const mixer = new THREE.AnimationMixer(vrm.scene);
  const make = (g) => mixer.clipAction(createVRMAnimationClip(g.userData.vrmAnimations[0], vrm));
  const actions = { idle: make(idleG), walk: make(walkG), run: make(runG) };
  for (const a of Object.values(actions)) { a.setLoop(THREE.LoopRepeat, Infinity); a.play(); a.setEffectiveWeight(0); }
  actions.idle.setEffectiveWeight(1);
  let loco = 0; // 0 idle, 1 walk, 2 run
  const state = { loco: 0, weights: { idle: 1, walk: 0, run: 0 } };

  function update(delta, target) {
    loco += (target - loco) * (1 - Math.exp(-7 * delta));
    const w = { idle: Math.max(0, 1 - loco), walk: loco <= 1 ? loco : Math.max(0, 2 - loco), run: Math.max(0, loco - 1) };
    for (const k of Object.keys(actions)) actions[k].setEffectiveWeight(w[k]);
    actions.walk.timeScale = 1.45; // Walk_Loop reads ~1.7 m/s at this size; world walk is 2.8
    actions.run.timeScale = 1.35; // Jog_Fwd_Loop ~3.8 m/s; world run is 5.2
    state.loco = loco; state.weights = w;
    mixer.update(delta);
    vrm.update(delta);
  }
  group.userData.vrmController = { update, state, vrm };
  return group;
}
