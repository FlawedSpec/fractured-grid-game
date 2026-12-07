/* Session 17: cel-shaded anime VRM bodies for the Lowline NPCs (replaces the blocky toon figures).
   - 3 CC0 VRoid sample bases (Sakurada Fumiriya = male, Sendagaya Shino = female, Darkness Shibu = gothic) plus
     light copies of the ECHO-7 / Kaizen player models for the story stand-ins.
   - Each base is downloaded and parsed once; every NPC is a SkeletonUtils clone that shares geometry and textures.
     Per-NPC variety comes from hair colour (MToon colour factors) and garment recolours baked into cloned textures.
   - Idle_Loop.vrma plays on every NPC with its own random phase. The placeholder figure stays visible until the
     model is attached and stays for good if loading fails. */
import { clone as skeletonClone } from "three/addons/utils/SkeletonUtils.js";

const BASE = "./assets/char/npc/";
export const NPC_BASES = {
  saku: BASE + "saku.vrm",
  shino: BASE + "shino.vrm",
  dark: BASE + "dark.vrm",
  echo7: BASE + "echo7.vrm",
  kaizen: BASE + "kaizen.vrm"
};

/* Garment spec: { color: "#hex" (target hue/sat), light: multiplier on lightness, add: lightness offset,
   sat: override saturation, keep: [[lo, hi], ...] luminance ranges left unchanged (white shirts, black lines) } */
export const NPC_LOOKS = {
  shelter_resident: { base: "dark", hair: "#56415e", garment: { Tops: { color: "#78516a", light: 1.2 } } },
  cipher:         { base: "saku",  hair: "#4a3a78", neck: "#ffb02e", garment: { Tops: { color: "#3b2a66", light: 1.25, keep: [[0.62, 1]] } } },
  repair_vendor:  { base: "saku",  hair: "#3a2a24", garment: { Tops: { color: "#b8742a", light: 1.45, keep: [[0.62, 1]] }, AccessoryNeck: { color: "#ffb84d", light: 1.1 } } },
  courier:        { base: "shino", hair: "#cfd8e6", garment: { Tops: { color: "#9fb4cc", light: 1.9, keep: [[0.7, 1]] }, AccessoryNeck: { color: "#d4f4ff", light: 1.4 } } },
  wall_keeper:    { base: "dark",  hair: "#9a8a78", garment: { Tops: { color: "#8a7560", light: 1.5 } } },
  roof_runner:    { base: "shino", hair: "#2fd6dc", garment: { Tops: { color: "#2a9aa8", light: 1.6, keep: [[0.7, 1]] }, AccessoryNeck: { color: "#48e8ec", light: 1.3 } } },
  watcher:        { base: "saku",  hair: "#2b2f45", garment: { Tops: { color: "#3a4466", light: 1.5, keep: [[0.62, 1]] }, AccessoryNeck: { color: "#e4e9ff", light: 1.2 } } },
  signal_tinker:  { base: "dark",  hair: "#c98249", garment: { Tops: { color: "#a8662f", light: 1.45 } } },
  tea_vendor:     { base: "shino", hair: "#8a4fc0", garment: { Tops: { color: "#8a4fc0", light: 1.6, keep: [[0.7, 1]] }, AccessoryNeck: { color: "#d7a6ff", light: 1.2 } } },
  porter:         { base: "saku",  hair: "#5a4a2a", garment: { Tops: { color: "#7f9a3c", light: 1.6, keep: [[0.62, 1]] }, AccessoryNeck: { color: "#b9d56d", light: 1.1 } } },
  shelter_keeper: { base: "dark",  hair: "#d9a066", garment: { Tops: { color: "#c08a4a", light: 1.5 } } },
  echo7:          { base: "echo7" },
  kaizen:         { base: "kaizen" }
};

const TARGET_HEIGHT = 1.84; // metres, a little shorter than the 2.12 m player figures

export function createNpcVrmSystem({ THREE, GLTFLoader, VRMLoaderPlugin, VRMUtils, VRMAnimationLoaderPlugin, createVRMAnimationClip }) {
  const loader = new GLTFLoader();
  loader.register((p) => new VRMLoaderPlugin(p));
  loader.register((p) => new VRMAnimationLoaderPlugin(p));
  const bases = new Map();   // key -> Promise<{ vrm, normNames }>
  let idlePromise = null;
  const texCache = new Map(); // recolour cache: texture uuid + spec -> texture
  const instances = [];       // live NPC instances { mixer, root }
  const stats = { basesLoaded: [], failed: [], attached: 0 };

  function loadBase(key) {
    if (!bases.has(key)) {
      bases.set(key, loader.loadAsync(NPC_BASES[key]).then((g) => {
        const vrm = g.userData.vrm;
        if (!vrm) throw new Error(key + " is not a VRM");
        try { VRMUtils.removeUnnecessaryVertices(g.scene); } catch { /* optional */ }
        if (vrm.meta?.metaVersion === "0") VRMUtils.rotateVRM0(vrm);
        vrm.scene.traverse((o) => { o.frustumCulled = false; });
        stats.basesLoaded.push(key);
        return { vrm };
      }).catch((e) => { stats.failed.push(key); bases.delete(key); throw e; }));
    }
    return bases.get(key);
  }
  function loadIdle() {
    idlePromise ||= loader.loadAsync("./assets/char/Idle_Loop.vrma").then((g) => g.userData.vrmAnimations[0]);
    return idlePromise;
  }

  /* ---------- recolour helpers ---------- */
  const hsl = { h: 0, s: 0, l: 0 };
  function recolorImage(img, spec) {
    const c = document.createElement("canvas");
    c.width = img.width; c.height = img.height;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const id = ctx.getImageData(0, 0, c.width, c.height), d = id.data;
    new THREE.Color(spec.color).getHSL(hsl);
    const th = hsl.h, ts = spec.sat ?? Math.max(hsl.s, 0.35);
    const light = spec.light ?? 1, add = spec.add ?? 0;
    const keep = spec.keep || [];
    const tmp = new THREE.Color();
    for (let p = 0; p < d.length; p += 4) {
      tmp.setRGB(d[p] / 255, d[p + 1] / 255, d[p + 2] / 255, THREE.SRGBColorSpace);
      tmp.getHSL(hsl);
      if (keep.some(([lo, hi]) => hsl.l >= lo && hsl.l <= hi)) continue;
      tmp.setHSL(th, ts, Math.min(1, hsl.l * light + add));
      tmp.convertLinearToSRGB?.();
      d[p] = tmp.r * 255; d[p + 1] = tmp.g * 255; d[p + 2] = tmp.b * 255;
    }
    ctx.putImageData(id, 0, 0);
    return c;
  }
  function recoloredTexture(src, spec) {
    const key = src.uuid + JSON.stringify(spec);
    if (!texCache.has(key)) {
      const t = new THREE.CanvasTexture(recolorImage(src.image, spec));
      t.colorSpace = src.colorSpace; t.flipY = src.flipY; t.wrapS = src.wrapS; t.wrapT = src.wrapT;
      t.channel = src.channel; t.anisotropy = src.anisotropy;
      texCache.set(key, t);
    }
    return texCache.get(key);
  }

  function applyLook(root, look) {
    if (!look.hair && !look.garment && !look.neck) return;
    const shade = look.hair ? new THREE.Color(look.hair).multiplyScalar(0.5) : null;
    root.traverse((o) => {
      if (!(o.isMesh || o.isSkinnedMesh)) return;
      const mats = [].concat(o.material).map((m) => {
        const n = m.name || "";
        const isHair = /HAIR/.test(n), isCloth = /CLOTH/.test(n);
        if (!(isHair && look.hair) && !(isCloth && (look.garment || look.neck))) return m;
        const c = m.clone();
        c.userData.npcOwned = true;
        if (isHair && look.hair) {
          c.color.set(look.hair);
          if (c.shadeColorFactor) c.shadeColorFactor.copy(shade);
        }
        if (isCloth) {
          if (look.neck && /AccessoryNeck/.test(n)) c.color.set(look.neck);
          if (look.garment) {
            for (const [part, spec] of Object.entries(look.garment)) {
              if (!new RegExp(part).test(n)) continue;
              for (const slot of ["map", "shadeMultiplyTexture"]) {
                if (c[slot] && c[slot].image) c[slot] = recoloredTexture(c[slot], spec);
              }
            }
          }
        }
        return c;
      });
      o.material = Array.isArray(o.material) ? mats : mats[0];
    });
  }

  /* ---------- instancing ---------- */
  let cloneSeq = 0;
  async function makeInstance(id) {
    const look = NPC_LOOKS[id];
    if (!look) return null;
    const [{ vrm }, idleAnim] = await Promise.all([loadBase(look.base), loadIdle()]);
    const root = skeletonClone(vrm.scene);
    // SkeletonUtils.clone copies spring-bone collider objects without their collider shape; drop them (NPC hair is static).
    const drop = [];
    root.traverse((o) => { if (/Collider/.test(o.type) || /collider/i.test(o.name || "")) drop.push(o); });
    for (const o of drop) o.removeFromParent();
    const tag = "C" + (++cloneSeq) + "_";
    const norm = new Map();  // original normalized-bone name -> cloned normalized node
    const raw = new Map();   // raw bone name -> cloned raw node
    root.traverse((o) => {
      if (/^Normalized_/.test(o.name)) { norm.set(o.name, o); o.name = tag + o.name; }
      else raw.set(o.name, o);
      if (o.isMesh || o.isSkinnedMesh) { o.castShadow = false; o.receiveShadow = false; }
    });
    applyLook(root, look);
    // animation clip bound to this clone's normalized bones
    const proxy = {
      scene: root,
      humanoid: {
        getNormalizedBoneNode: (n) => { const o = vrm.humanoid.getNormalizedBoneNode(n); return o ? norm.get(o.name) : null; },
        normalizedRestPose: vrm.humanoid.normalizedRestPose
      },
      meta: vrm.meta
    };
    const mixer = new THREE.AnimationMixer(root);
    const action = mixer.clipAction(createVRMAnimationClip(idleAnim, proxy));
    action.play();
    const pairs = [];
    for (const [name, nn] of norm) {
      const r = raw.get(name.replace("Normalized_", ""));
      if (r && r !== nn) pairs.push([nn, r, name === "Normalized_J_Bip_C_Hips"]);
    }
    const phase = Math.random() * action.getClip().duration;
    const inst = { root, mixer, pairs, phase, started: false, id };
    pose(inst, 0);
    // scale to a common NPC height, feet on the ground
    root.position.set(0, 0, 0);
    const box = new THREE.Box3();
    root.traverse((o) => {
      if (!(o.isMesh || o.isSkinnedMesh)) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      box.union(o.geometry.boundingBox);
    });
    const h = Math.max(box.max.y - box.min.y, 0.1);
    const s = (look.height || TARGET_HEIGHT) / h;
    const wrapper = new THREE.Group();
    wrapper.name = "NPC VRM " + id;
    root.scale.setScalar(s);
    root.position.y = -box.min.y * s;
    wrapper.add(root);
    inst.wrapper = wrapper;
    instances.push(inst);
    return inst;
  }
  function pose(inst, delta) {
    inst.mixer.update(delta);
    for (const [nn, r, hips] of inst.pairs) {
      r.quaternion.copy(nn.quaternion);
      if (hips) r.position.copy(nn.position);
    }
  }

  /* Attach VRM bodies to story NPC records ({ def, parts }). Keeps placeholders on failure. */
  function attachAll(npcs, isActive) {
    const jobs = npcs.filter((n) => n.def.kind === "figure" && NPC_LOOKS[n.def.id] && n.parts?.fig);
    const run = async () => {
      // fetch/parse each needed base once, in parallel; then clone per NPC
      const need = [...new Set(jobs.map((n) => NPC_LOOKS[n.def.id].base))];
      await Promise.allSettled([loadIdle(), ...need.map(loadBase)]);
      for (const npc of jobs) {
        if (!isActive()) return;
        try {
          const inst = await makeInstance(npc.def.id);
          if (!inst) continue;
          if (!isActive() || !npc.parts.fig.parent) { disposeInstance(inst); continue; }
          for (const child of npc.parts.fig.children) child.visible = false; // placeholder hidden, kept as fallback
          npc.parts.fig.add(inst.wrapper);
          npc.vrmInst = inst;
          stats.attached++;
        } catch (e) {
          console.warn("NPC VRM unavailable, keeping placeholder for", npc.def.id, e);
        }
        await new Promise((r) => setTimeout(r, 0)); // yield between NPCs
      }
    };
    // lazy: start after the player has spawned and the first frames are drawn
    const start = () => run();
    setTimeout(start, 1500); // lazy: after the player has spawned
  }

  /* Session 21 perf: VRM meshes are frustumCulled=false (bounds are unreliable), so every NPC body (plus its MToon outline pass) was drawn and animated every frame
     wherever the player stood - ~130 k of ~210 k triangles in a plaza frame. Distance / behind-camera LOD: hidden + not animated when far or behind the camera,
     half-rate animation when mid-range. `focus` = player position, `cam` = camera (both optional). */
  const _p = new THREE.Vector3(), _f = new THREE.Vector3(); let tick = 0;
  function update(delta, focus, cam) {
    tick++;
    if (cam) cam.getWorldDirection(_f);
    for (const inst of instances) {
      let near = true, mid = false;
      if (focus && inst.wrapper) {
        inst.wrapper.getWorldPosition(_p);
        const dx = _p.x - (cam ? cam.position.x : focus.x), dz = _p.z - (cam ? cam.position.z : focus.z), d = Math.hypot(dx, dz);
        const df = Math.hypot(_p.x - focus.x, _p.z - focus.z);
        const behind = cam && d > 7 && (dx * _f.x + dz * _f.z) / d < -0.3;
        near = df < 36 && !behind; mid = df > 18;
        if (inst.wrapper.visible !== near) inst.wrapper.visible = near;
      }
      if (!inst.started) { inst.started = true; pose(inst, inst.phase); }
      else if (!near) { /* paused off-screen */ }
      else if (mid) { if ((tick + inst.phase * 7 | 0) % 2 === 0) pose(inst, delta * 2); }
      else pose(inst, delta);
    }
  }
  function disposeInstance(inst) {
    const i = instances.indexOf(inst); if (i >= 0) instances.splice(i, 1);
    inst.mixer.stopAllAction();
    inst.root.traverse((o) => {
      if (!(o.isMesh || o.isSkinnedMesh)) return;
      for (const m of [].concat(o.material)) if (m.userData?.npcOwned) m.dispose(); // geometry/textures are shared with the base
    });
    inst.wrapper?.removeFromParent();
  }
  function releaseAll() { for (const inst of instances.slice()) disposeInstance(inst); }

  return { attachAll, update, releaseAll, stats, looks: NPC_LOOKS };
}
