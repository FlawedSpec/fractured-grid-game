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

  /* Shoulder ring emblems, like the original ECHO-7. */
  const ringMat = new THREE.MeshBasicMaterial({ color: "#b84cff" });
  for (const side of ["Left", "Right"]) {
    const bone = vrm.humanoid.getNormalizedBoneNode(`${side.toLowerCase()}UpperArm`);
    if (!bone) continue;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.008, 8, 32), ringMat);
    ring.position.set(side === "Left" ? 0.0 : -0.0, 0.07, 0);
    ring.rotation.set(0, Math.PI / 2, 0);
    ring.scale.setScalar(1 / scale * 0.9);
    bone.add(ring);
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
    actions.walk.timeScale = 0.9 + 0.2 * Math.min(1, loco);
    actions.run.timeScale = 1.0;
    state.loco = loco; state.weights = w;
    mixer.update(delta);
    vrm.update(delta);
  }
  group.userData.vrmController = { update, state, vrm };
  return group;
}
