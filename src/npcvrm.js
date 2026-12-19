/* Session 17: cel-shaded anime VRM bodies for the Lowline NPCs (replaces the blocky toon figures).
   - 3 CC0 VRoid sample bases (Sakurada Fumiriya = male, Sendagaya Shino = female, Darkness Shibu = gothic) plus
     light copies of the ECHO-7 / Kaizen player models for the story stand-ins.
   - Each base is downloaded and parsed once; every NPC is a SkeletonUtils clone that shares geometry and textures.
     Per-NPC variety comes from hair colour (MToon colour factors) and garment recolours baked into cloned textures.
   - Idle_Loop.vrma plays on every NPC with its own random phase. The placeholder figure stays visible until the
     model is attached and stays for good if loading fails. */
import { clone as skeletonClone } from "three/addons/utils/SkeletonUtils.js";
import { VRMSpringBoneManager, VRMSpringBoneJoint, VRMSpringBoneCollider } from "@pixiv/three-vrm";

const BASE = "./assets/char/npc/";
export const NPC_BASES = {
  saku: BASE + "saku.vrm",
  shino: BASE + "shino.vrm",
  dark: BASE + "dark.vrm",
  echo7: BASE + "echo7.vrm",
  kaizen: BASE + "kaizen.vrm",
  vivi: "./assets/vrm/vivi_crowd.vrm",
  victoria: "./assets/vrm/victoria_crowd.vrm",
  shibu: "./assets/vrm/shibu_crowd.vrm"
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
  kaizen:         { base: "kaizen" },
  evacuee_a:      { base: "vivi", height: 1.66, hair: "#6e5147", garment: { Tops: { color: "#9a6870", light: 0.86, keep: [[0, 0.12]] }, Shoes: { color: "#514c5c", light: 0.82, keep: [[0, 0.12]] } } },
  evacuee_b:      { base: "shibu", height: 1.72, hair: "#3e5960", garment: { Tops: { color: "#5f8f8a", light: 1.05, keep: [[0, 0.03]] }, Bottoms: { color: "#77716a", light: 0.82, keep: [[0, 0.12]] }, AccessoryNeck: { color: "#a77b3c", light: 0.82 }, Shoes: { color: "#55515f", light: 0.8 } } },
  witness:        { base: "victoria", height: 1.75, hair: "#65788d", garment: { Tops: { color: "#71869a", light: 0.88, keep: [[0, 0.12]] }, Shoes: { color: "#555e70", light: 0.85, keep: [[0, 0.12]] } } },
};

const UNIQUE_ORIGINALS = new Set(['echo7', 'kaizen']);
const TARGET_HEIGHT = 1.84; // metres, a little shorter than the 2.12 m player figures

export function createNpcVrmSystem({ THREE, GLTFLoader, VRMLoaderPlugin, VRMUtils, VRMAnimationLoaderPlugin, createVRMAnimationClip }) {
  const loader = new GLTFLoader();
  loader.register((p) => new VRMLoaderPlugin(p));
  loader.register((p) => new VRMAnimationLoaderPlugin(p));
  const bases = new Map();   // key -> Promise<{ vrm, normNames }>
  let idlePromise = null;
  const texCache = new Map(); // recolour cache: texture uuid + spec -> texture
  const instances = [];       // live NPC instances { mixer, root }
  const stats = { basesLoaded: [], failed: [], attached: 0, baseKeys: Object.keys(NPC_BASES) };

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
        const isHair = /HAIR/i.test(n), isCloth = /(CLOTH|Tops|Bottoms|AccessoryNeck|Shoes)/i.test(n);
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
              c.color?.set(spec.color);
              if (c.shadeColorFactor) c.shadeColorFactor.set(spec.shade || new THREE.Color(spec.color).multiplyScalar(0.58));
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
  const genericPalette = [
    { hair: "#5a4654", top: "#74616f" }, { hair: "#455b63", top: "#5f7d80" },
    { hair: "#6a5942", top: "#8a7653" }, { hair: "#51516b", top: "#77738f" }
  ];
  function lookFor(id) {
    if (NPC_LOOKS[id]) return NPC_LOOKS[id];
    let hash = 0; for (const ch of String(id)) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    const p = genericPalette[hash % genericPalette.length];
    return { base: ["vivi", "victoria", "shibu"][hash % 3], height: 1.66 + (hash % 13) * 0.01,
      hair: p.hair, garment: { Tops: { color: p.top, light: 0.86, keep: [[0, 0.12]] }, Shoes: { color: "#555361", light: 0.82, keep: [[0, 0.12]] } } };
  }
  /* Session 24: SkeletonUtils.clone drops the spring-bone colliders' shapes and never copies the manager, so cloned NPCs had static hair.
     Rebuild a light per-clone VRMSpringBoneManager from the base's joint settings + collider shapes (nodes matched by name). Only updated for the nearest few NPCs on the High tier. */
  function buildSprings(baseVrm, root) {
    const base = baseVrm.springBoneManager; if (!base || !base.joints.size) return null;
    const nodes = new Map(); root.traverse((o) => { if (!/^Normalized_|^C\d+_Normalized_/.test(o.name) && !nodes.has(o.name)) nodes.set(o.name, o); });
    const groupMap = new Map();
    const cloneGroup = (g) => {
      if (groupMap.has(g)) return groupMap.get(g);
      const cg = { colliders: [] };
      for (const c of g.colliders) {
        const parent = c.parent && nodes.get(c.parent.name); if (!parent) continue;
        const nc = new VRMSpringBoneCollider(c.shape); nc.position.copy(c.position); nc.name = "fgcollider"; parent.add(nc); cg.colliders.push(nc);
      }
      groupMap.set(g, cg); return cg;
    };
    const mgr = new VRMSpringBoneManager();
    for (const j of base.joints) {
      const bone = nodes.get(j.bone.name); if (!bone) continue;
      const child = j.child ? nodes.get(j.child.name) : null;
      mgr.addJoint(new VRMSpringBoneJoint(bone, child || null, j.settings, j.colliderGroups.map(cloneGroup)));
    }
    return mgr.joints.size ? mgr : null;
  }
  async function makeInstance(id, isActive) {
    const look = lookFor(id);
    if (!look) return null;
    const [{ vrm }, idleAnim] = await Promise.all([loadBase(look.base), loadIdle()]);
    if (!isActive()) return null;
    // Originals are one NPC each. Their custom rigs can have non-identity
    // rest rotations, so animate the actual humanoid, rather than applying
    // the lightweight crowd clone's direct quaternion copy.
    if (UNIQUE_ORIGINALS.has(id)) {
      const root = vrm.scene, wrapper = new THREE.Group();
      wrapper.name = "NPC VRM " + id;
      root.position.set(0, 0, 0);
      root.scale.setScalar(1);
      vrm.humanoid.resetNormalizedPose();
      vrm.humanoid.update();
      root.updateWorldMatrix(true, true);
      const box = new THREE.Box3().setFromObject(root);
      const h = Math.max(box.max.y - box.min.y, 0.1);
      const scale = (look.height || TARGET_HEIGHT) / h;
      root.scale.setScalar(scale); root.position.y = -box.min.y * scale;
      root.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
      wrapper.add(root);
      const mixer = new THREE.AnimationMixer(root);
      const action = mixer.clipAction(createVRMAnimationClip(idleAnim, vrm));
      action.play();
      const inst = { root, wrapper, mixer, vrm, id, phase: Math.random() * action.getClip().duration, started: false };
      pose(inst, 0);
      groundVrmToFloor(wrapper, root, vrm);
      instances.push(inst);
      return inst;
    }
    const root = skeletonClone(vrm.scene);
    // SkeletonUtils.clone copies spring-bone collider objects without their collider shape; drop them (NPC hair is static).
    const drop = [];
    root.traverse((o) => { if (o.colliderMatrix || /Collider/.test(o.type) || /collider/i.test(o.name || "")) drop.push(o); });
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
    const inst = { root, mixer, pairs, phase, started: false, id, springs: null, springsInit: false };
    inst.springs = buildSprings(vrm, root);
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
    groundVrmToFloor(wrapper, root, null);
    inst.wrapper = wrapper;
    instances.push(inst);
    return inst;
  }
  const _footPos = new THREE.Vector3();
  function groundVrmToFloor(wrapper, root, vrm) {
    wrapper.updateWorldMatrix(true, true);
    let minToeY = Infinity;
    let minFootY = Infinity;
    if (vrm?.humanoid) {
      for (const b of ["leftToes", "rightToes"]) {
        const n = vrm.humanoid.getRawBoneNode?.(b);
        if (n) { n.getWorldPosition(_footPos); if (_footPos.y < minToeY) minToeY = _footPos.y; }
      }
      for (const b of ["leftFoot", "rightFoot"]) {
        const n = vrm.humanoid.getRawBoneNode?.(b);
        if (n) { n.getWorldPosition(_footPos); if (_footPos.y < minFootY) minFootY = _footPos.y; }
      }
    } else {
      root.traverse((o) => {
        if (/Normalized/.test(o.name || "")) return;
        if (/ToeBase/i.test(o.name || "")) { o.getWorldPosition(_footPos); if (_footPos.y < minToeY) minToeY = _footPos.y; }
        else if (/_[LR]_Foot$/i.test(o.name || "")) { o.getWorldPosition(_footPos); if (_footPos.y < minFootY) minFootY = _footPos.y; }
      });
    }
    // Toe bone sits ~0.032m above shoe sole; foot/ankle bone sits ~0.088m above shoe sole.
    if (isFinite(minToeY)) {
      const targetSole = minToeY - 0.032;
      if (Math.abs(targetSole) > 0.008 && Math.abs(targetSole) < 0.35) root.position.y -= targetSole;
    } else if (isFinite(minFootY)) {
      const targetSole = minFootY - 0.088;
      if (Math.abs(targetSole) > 0.008 && Math.abs(targetSole) < 0.35) root.position.y -= targetSole;
    }
  }
  function pose(inst, delta) {
    inst.mixer.update(delta);
    if (inst.vrm) { inst.vrm.humanoid.update(); return; }
    for (const [nn, r, hips] of inst.pairs) {
      r.quaternion.copy(nn.quaternion);
      if (hips) r.position.copy(nn.position);
    }
  }

  /* Attach VRM bodies to story NPC records ({ def, parts }). Prioritizes nearest Neon Plaza NPCs first
     and attaches each NPC immediately once its own base finishes loading (never stalls behind distant bases). */
  function attachAll(npcs, isActive) {
    const jobs = npcs
      .filter((n) => n.def.kind === "figure" && n.parts?.fig)
      .slice()
      .sort((a, b) => {
        const ra = a.def.room ? 1000 : 0, rb = b.def.room ? 1000 : 0;
        const da = ra + Math.hypot((a.def.pos?.[0] || 0) - 2.6, (a.def.pos?.[1] || 0) - 3.1);
        const db = rb + Math.hypot((b.def.pos?.[0] || 0) - 2.6, (b.def.pos?.[1] || 0) - 3.1);
        return da - db;
      });
    const run = async () => {
      await loadIdle().catch(() => null);
      // Kick off the nearest 3 plaza bases immediately in parallel, then attach each NPC as soon as its base is ready.
      const firstBases = [...new Set(jobs.slice(0, 4).map((n) => lookFor(n.def.id).base))];
      firstBases.forEach((k) => { loadBase(k).catch(() => {}); });
      for (const npc of jobs) {
        if (!isActive()) return;
        try {
          const inst = await makeInstance(npc.def.id, isActive);
          if (!inst) continue;
          if (!isActive() || !npc.parts.fig.parent) { disposeInstance(inst); continue; }
          for (const child of npc.parts.fig.children) child.visible = false; // placeholder hidden, kept as fallback
          npc.parts.fig.add(inst.wrapper);
          npc.vrmInst = inst;
          stats.attached++;
        } catch (e) {
          console.warn("NPC VRM unavailable, keeping placeholder for", npc.def.id, e);
          for (const child of npc.parts.fig.children) child.visible = true;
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
  const _p = new THREE.Vector3(), _f = new THREE.Vector3(), _proj = new THREE.Matrix4(), _frustum = new THREE.Frustum(), _sphere = new THREE.Sphere(); let tick = 0; const springCand = [];
  function update(delta, focus, cam) {
    tick++;
    if (cam) { cam.getWorldDirection(_f); _proj.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); _frustum.setFromProjectionMatrix(_proj); }
    for (const inst of instances) {
      let near = true, mid = false, df = 0;
      if (focus && inst.wrapper) {
        inst.wrapper.getWorldPosition(_p);
        const dx = _p.x - (cam ? cam.position.x : focus.x), dz = _p.z - (cam ? cam.position.z : focus.z), d = Math.hypot(dx, dz);
        df = Math.hypot(_p.x - focus.x, _p.z - focus.z);
        const behind = cam && d > 7 && (dx * _f.x + dz * _f.z) / d < -0.3;
        _sphere.center.set(_p.x, _p.y + 0.9, _p.z); _sphere.radius = 1.4;
        const inFrustum = !cam || _frustum.intersectsSphere(_sphere);
        const outside = df >= 36 || behind || !inFrustum;
        inst.outsideT = outside ? (inst.outsideT || 0) + delta : 0;
        near = df < 36 && !behind && !(inst.outsideT > 1 && !inFrustum);
        mid = df > 18;
        if (inst.wrapper.visible !== near) inst.wrapper.visible = near;
      }
      if (!inst.started) { inst.started = true; pose(inst, inst.phase); }
      else if (!near) { /* paused off-screen */ }
      else if (mid) { if ((tick + inst.phase * 7 | 0) % 2 === 0) pose(inst, delta * 2); }
      else pose(inst, delta);
      if (near && inst.springs && df < 14) springCand.push([df, inst]);
    }
    /* spring hair: High tier only, nearest few NPCs */
    const pf = window.__postfx;
    if (springCand.length && !(pf && (pf.minimal || pf.quality === "low"))) {
      springCand.sort((a, b) => a[0] - b[0]);
      const dts = Math.min(delta, 0.05);
      for (let i = 0; i < Math.min(springCand.length, 6); i++) {
        const inst = springCand[i][1];
        if (!inst.springsInit) { inst.root.updateWorldMatrix(true, true); inst.springs.setInitState(); inst.springsInit = true; }
        else inst.springs.update(dts);
      }
    }
    springCand.length = 0;
  }
  function disposeInstance(inst) {
    const i = instances.indexOf(inst); if (i >= 0) instances.splice(i, 1);
    inst.mixer.stopAllAction();
    if (inst.vrm) { inst.vrm.humanoid.resetNormalizedPose(); inst.vrm.humanoid.update(); }
    inst.root.traverse((o) => {
      if (!(o.isMesh || o.isSkinnedMesh)) return;
      for (const m of [].concat(o.material)) if (m.userData?.npcOwned) m.dispose(); // geometry/textures are shared with the base
    });
    inst.wrapper?.removeFromParent();
  }
  function releaseAll() { for (const inst of instances.slice()) disposeInstance(inst); }

  return { attachAll, update, releaseAll, stats, looks: NPC_LOOKS };
}
