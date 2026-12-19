import { attachActions, makeClipLoader } from "./vrmactions.js";
import { applyTintHooks } from "./looktint.js";
import { createHairStyles } from "./hairstyles.js";
import { createOutfitStyles } from "./outfitstyle.js";

/* Clean the painted brown laced socks off vivi_player's Body_00_SKIN texture so bare legs match skin tone cleanly. */
function cleanBodySkinTexture(THREE, mat) {
  const srcTex = mat?.map;
  const img = srcTex?.image;
  if (!img || !img.width || !img.height) return;
  try {
    const w = img.width, h = img.height;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    const ctx = cv.getContext("2d");
    ctx.drawImage(img, 0, 0, w, h);
    // In vivi_player Body_00_SKIN (512x512), brown laced socks occupy x:[0..126] & x:[386..512], y:[406..512].
    const sy0 = Math.floor(h * 0.66), sy1 = Math.floor(h * 0.735), sh = Math.max(4, sy1 - sy0);
    const dy0 = Math.floor(h * 0.738);
    const lw = Math.ceil(w * 0.252), rx = Math.floor(w * 0.748), rw = w - rx;
    for (let y = dy0; y < h; y += sh) {
      const dh = Math.min(sh, h - y);
      ctx.drawImage(cv, 0, sy0, lw, dh, 0, y, lw, dh);
      ctx.drawImage(cv, rx, sy0, rw, dh, rx, y, rw, dh);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = srcTex.colorSpace;
    tex.flipY = srcTex.flipY;
    tex.wrapS = srcTex.wrapS;
    tex.wrapT = srcTex.wrapT;
    tex.needsUpdate = true;
    mat.map = tex;
    if ("shadeMultiplyTexture" in mat && mat.shadeMultiplyTexture) {
      mat.shadeMultiplyTexture = tex;
    }
    mat.needsUpdate = true;
  } catch {}
}

/* The Create avatar uses the dedicated crowd-quality player VRM. The procedural figure remains the fallback. */
export async function loadCustomVrm({ THREE, getProceduralHair, GLTFLoader, VRMLoaderPlugin, VRMUtils, VRMAnimationLoaderPlugin, VRMLookAtQuaternionProxy, createVRMAnimationClip }) {
  const loader = new GLTFLoader();
  loader.register(p => new VRMLoaderPlugin(p));
  loader.register(p => new VRMAnimationLoaderPlugin(p));
  const [modelG, idleG, walkG, runG, shibuG, sakuG] = await Promise.all([
    loader.loadAsync("./assets/vrm/vivi_player.vrm"),
    loader.loadAsync("./assets/char/Idle_Loop.vrma"),
    loader.loadAsync("./assets/char/Walk_Loop.vrma"),
    loader.loadAsync("./assets/char/Jog_Fwd_Loop.vrma"),
    loader.loadAsync("./assets/vrm/shibu_crowd.vrm").catch(() => null),
    loader.loadAsync("./assets/vrm/saku_crowd.vrm").catch(() => null),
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
  const donorVrms = {};
  for (const [key, g] of [["shibu", shibuG], ["saku", sakuG]]) {
    const dv = g?.userData?.vrm;
    if (dv) {
      if (dv.meta?.metaVersion === "0") VRMUtils.rotateVRM0(dv);
      dv.scene.updateMatrixWorld(true);
      donorVrms[key] = dv;
    }
  }

  const group = new THREE.Group();
  group.name = "Create Your Own VRM";
  const box = new THREE.Box3().setFromObject(vrm.scene);
  const h = Math.max(0.1, box.max.y - box.min.y);
  const scale = 2.12 / h;
  group.add(vrm.scene);

  // Build outfit styles while vrm.scene is in unscaled T-pose so SkinnedMesh retargeting has exact bind poses,
  // then scale vrm.scene and attach bone-anchored pieces.
  vrm.scene.updateMatrixWorld(true);
  const outfitStyles = createOutfitStyles({ THREE, vrm, group, donorVrms, scale, offsetY: -box.min.y * scale });

  vrm.scene.scale.setScalar(scale);
  vrm.scene.position.y = -box.min.y * scale;
  group.updateMatrixWorld(true);
  outfitStyles?.finalize?.();

  const hairStyles = createHairStyles({ THREE, vrm, group, getProceduralHair });
  const owned = [];
  const tintMats = { iris: [], tops: [] };
  function applyLook(look = {}) {
    const hair = look.hairColor || "#292e3b", skin = look.skinTone || "#bd8461";
    const outfit = look.outfitPrimary || "#315b65", accent = look.outfitAccent || "#c7d9d2";
    vrm.scene.traverse(o => {
      if ((!o.isMesh && !o.isSkinnedMesh) || o.userData.fgOutfitManaged) return;
      if (!o.userData.customOwnedMaterials) {
        const originals = [].concat(o.material);
        o.userData.customOwnedMaterials = originals.map(src => {
          const m = src.clone(); owned.push(m);
          m.userData.fgOrigColor = src.color ? src.color.clone() : null;
          if (/Body_00_SKIN/.test(m.name || "")) cleanBodySkinTexture(THREE, m);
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
  function update(delta, target = 0, moveSpeed = 0) {
    locomotion += (target - locomotion) * (1 - Math.exp(-10 * delta));
    if (target === 0 && locomotion < 0.01) locomotion = 0;
    const overlay = fx.step(delta);
    const w = { idle: Math.max(0, 1 - locomotion) * (1 - overlay), walk: (locomotion <= 1 ? locomotion : Math.max(0, 2 - locomotion)) * (1 - overlay), run: Math.max(0, locomotion - 1) * (1 - overlay) };
    for (const k of Object.keys(actions)) actions[k].setEffectiveWeight(w[k]);
    /* Match stride cadence to actual ground speed (Walk_Loop ~1.68 m/s, Jog_Fwd_Loop ~3.65 m/s at 2.12 m height). */
    const walkScale = moveSpeed > 0.1 ? Math.max(0.85, Math.min(2.0, moveSpeed / 1.68)) : 1.65;
    const runScale = moveSpeed > 0.1 ? Math.max(0.95, Math.min(1.85, moveSpeed / 3.65)) : 1.42;
    actions.walk.timeScale = walkScale;
    actions.run.timeScale = runScale;
    state.loco = locomotion; state.weights = w;
    mixer.update(delta); vrm.update(delta);
  }
  group.userData.vrmController = { update, state, vrm, fx };
  group.userData.applyLook = applyLook;
  group.userData.dispose = () => { fx.clear(); mixer.stopAllAction(); outfitStyles?.dispose?.(); owned.forEach(m => m.dispose()); };
  return group;
}
