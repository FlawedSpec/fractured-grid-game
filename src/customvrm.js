import { attachActions, makeClipLoader } from "./vrmactions.js";
import { applyTintHooks } from "./looktint.js";
import { createHairStyles } from "./hairstyles.js";
import { createOutfitStyles } from "./outfitstyle.js";

/* The Create avatar uses the dedicated crowd-quality player VRM. The procedural figure remains the fallback. */
export async function loadCustomVrm({ THREE, getProceduralHair, GLTFLoader, VRMLoaderPlugin, VRMUtils, VRMAnimationLoaderPlugin, VRMLookAtQuaternionProxy, createVRMAnimationClip }) {
  const loader = new GLTFLoader();
  loader.register(p => new VRMLoaderPlugin(p));
  loader.register(p => new VRMAnimationLoaderPlugin(p));
  const [modelG, idleG, walkG, runG] = await Promise.all([
    loader.loadAsync("./assets/vrm/vivi_player.vrm"),
    loader.loadAsync("./assets/char/Idle_Loop.vrma"),
    loader.loadAsync("./assets/char/Walk_Loop.vrma"),
    loader.loadAsync("./assets/char/Jog_Fwd_Loop.vrma")
  ]);
  const vrm = modelG.userData.vrm;
  if (!vrm) throw new Error("vivi_player.vrm is not a VRM");
  try { VRMUtils.removeUnnecessaryVertices(modelG.scene); } catch {}
  if (vrm.meta?.metaVersion === "0") VRMUtils.rotateVRM0(vrm);
  vrm.scene.traverse(o => { if (o.isMesh || o.isSkinnedMesh) { o.frustumCulled = false; o.castShadow = true; } });
  if (vrm.lookAt) {
    const proxy = new VRMLookAtQuaternionProxy(vrm.lookAt);
    proxy.name = "lookAtQuaternionProxy";
    vrm.scene.add(proxy);
  }
  const group = new THREE.Group();
  group.name = "Create Your Own VRM";
  const box = new THREE.Box3().setFromObject(vrm.scene);
  const h = Math.max(0.1, box.max.y - box.min.y);
  const scale = 2.12 / h;
  vrm.scene.scale.setScalar(scale);
  vrm.scene.position.y = -box.min.y * scale;
  group.add(vrm.scene);

  const hairStyles = createHairStyles({ THREE, vrm, group, getProceduralHair });
  const outfitStyles = createOutfitStyles({ THREE, vrm, group });
  const owned = [];
  const tintMats = { iris: [], tops: [] };
  function applyLook(look = {}) {
    const hair = look.hairColor || "#292e3b", skin = look.skinTone || "#bd8461";
    const outfit = look.outfitPrimary || "#315b65", accent = look.outfitAccent || "#c7d9d2";
    vrm.scene.traverse(o => {
      if (!o.isMesh && !o.isSkinnedMesh) return;
      if (!o.userData.customOwnedMaterials) {
        const originals = [].concat(o.material);
        o.userData.customOwnedMaterials = originals.map(src => {
          const m = src.clone(); owned.push(m);
          m.userData.fgOrigColor = src.color ? src.color.clone() : null;
          return m;
        });
        o.material = Array.isArray(o.material) ? o.userData.customOwnedMaterials : o.userData.customOwnedMaterials[0];
      }
      const mats = o.userData.customOwnedMaterials;
      mats.forEach(m => {
        const n = (m.name || "") + " " + (o.name || "");
        if (/HAIR/i.test(m.name || "")) {
          m.color?.set(hair);
          m.shadeColorFactor?.set(new THREE.Color(hair).multiplyScalar(0.52));
        } else if (/(EyeIris|Iris|EyeColor)/i.test(n)) {
          if (!tintMats.iris.includes(m)) tintMats.iris.push(m);
        } else if (/_SKIN/.test(m.name || "")) {
          m.color?.set(skin);
          m.shadeColorFactor?.set(new THREE.Color(skin).multiplyScalar(0.72));
        } else if (/(Tops|Shoes)/i.test(n)) {
          m.color?.set(outfit);
          m.shadeColorFactor?.set(new THREE.Color(outfit).multiplyScalar(0.55));
          if (!/Outline/i.test(m.name || "") && !tintMats.tops.includes(m)) tintMats.tops.push(m);
        } else if (/Accessory|Bottoms/i.test(n)) {
          m.color?.set(accent);
          m.shadeColorFactor?.set(new THREE.Color(accent).multiplyScalar(0.58));
        }
      });
    });
    /* Session 26 fix: eye colour + outfit accent via shader tint (see looktint.js). The accent ratio uses the
       current primary colour so changing primary never shifts the accent regions. */
    const pc = new THREE.Color(outfit);
    applyTintHooks(THREE, tintMats, look, [pc.r, pc.g, pc.b]);
    hairStyles?.apply(look);
    outfitStyles?.apply(look);
    const build = look.build === "athletic" ? 1.06 : look.build === "slim" ? 0.97 : 1;
    const height = look.height === "short" ? 0.97 : look.height === "tall" ? 1.03 : 1;
    vrm.scene.scale.set(scale * build, scale * height, scale * build);
  }
  const mixer = new THREE.AnimationMixer(vrm.scene);
  const loco = (g) => mixer.clipAction(createVRMAnimationClip(g.userData.vrmAnimations[0], vrm));
  const actions = { idle: loco(idleG), walk: loco(walkG), run: loco(runG) };
  const fx = await attachActions({ THREE, vrm, mixer, createVRMAnimationClip, loadClip: makeClipLoader(loader, "./assets/char/"), names: ["jab", "cross", "hook", "roll", "hit", "down", "getup", "shield"] });
  for (const a of Object.values(actions)) { a.setLoop(THREE.LoopRepeat, Infinity); a.play(); a.setEffectiveWeight(0); }
  actions.idle.setEffectiveWeight(1);
  let locomotion = 0;
  const state = { loco: 0, weights: { idle: 1, walk: 0, run: 0 } };
  function update(delta, target = 0) {
    locomotion += (target - locomotion) * (1 - Math.exp(-7 * delta));
    const overlay = fx.step(delta);
    const w = { idle: Math.max(0, 1 - locomotion) * (1 - overlay), walk: (locomotion <= 1 ? locomotion : Math.max(0, 2 - locomotion)) * (1 - overlay), run: Math.max(0, locomotion - 1) * (1 - overlay) };
    for (const k of Object.keys(actions)) actions[k].setEffectiveWeight(w[k]);
    actions.walk.timeScale = 1.45; actions.run.timeScale = 1.35;
    state.loco = locomotion; state.weights = w;
    mixer.update(delta); vrm.update(delta);
  }
  group.userData.vrmController = { update, state, vrm, fx };
  group.userData.applyLook = applyLook;
  group.userData.dispose = () => { fx.clear(); mixer.stopAllAction(); owned.forEach(m => m.dispose()); };
  return group;
}
