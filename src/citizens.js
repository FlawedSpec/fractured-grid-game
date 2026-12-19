/* Session 36: Real cel-shaded anime VRM citizens of the Grid.
   - Replaces procedural sphere-head figures with cloned CC0 crowd VRM bases
     (vivi_crowd, victoria_crowd, shibu_crowd, saku_crowd) playing Walk_Loop, Idle_Loop, Jog_Fwd_Loop.
   - Generic citizens only: never uses echo7, kaizen, the 16 Originals, Trynix, Wesrix or real names.
   - Behaviours: walking routes across Neon Plaza, Relay Galleries, and Transit Court; stall shoppers
     at Coil Market; turning to look at the player when nearby; stepping aside; fleeing enemies within 11 m.
   - Phone performance discipline: tight distance + frustum culling and a hard per-frame visible VRM cap
     so phone stays safely within 180 draw calls and 350k triangles. */
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone as skeletonClone } from "three/addons/utils/SkeletonUtils.js";
import { VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import { VRMAnimationLoaderPlugin, createVRMAnimationClip } from "@pixiv/three-vrm-animation";
import { PATHS, NODES } from "./lowline/layout.js";

const VRM_BASES = {
  vivi: "./assets/vrm/vivi_crowd.vrm",
  victoria: "./assets/vrm/victoria_crowd.vrm",
  shibu: "./assets/vrm/shibu_crowd.vrm",
  saku: "./assets/vrm/saku_crowd.vrm",
};
const BASE_KEYS = Object.keys(VRM_BASES);

const ANIMS = {
  idle: "./assets/char/Idle_Loop.vrma",
  walk: "./assets/char/Walk_Loop.vrma",
  jog: "./assets/char/Jog_Fwd_Loop.vrma",
};

const LOOK_PALETTES = [
  { hair: "#3d2f4a", top: "#2e8b9a", bottom: "#2b283b", shoe: "#23202e" },
  { hair: "#6b4738", top: "#b8557c", bottom: "#30283d", shoe: "#272230" },
  { hair: "#2b3b54", top: "#c78638", bottom: "#2c3140", shoe: "#24242f" },
  { hair: "#8896a8", top: "#5a4ca6", bottom: "#282838", shoe: "#21212e" },
  { hair: "#4a3832", top: "#3a9a76", bottom: "#2a3338", shoe: "#21272b" },
  { hair: "#7a4459", top: "#4f6ca8", bottom: "#2a2b3d", shoe: "#232333" },
  { hair: "#2d4c54", top: "#9e5c9e", bottom: "#2d2738", shoe: "#25202e" },
  { hair: "#946c44", top: "#4a8fa8", bottom: "#2d303c", shoe: "#24252e" },
  { hair: "#46395c", top: "#ba6a4e", bottom: "#2f2a38", shoe: "#26222c" },
  { hair: "#5e4a44", top: "#6f8a48", bottom: "#2b312d", shoe: "#232724" },
];

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createCitizens({ THREE, scene, world, characterRoot, camera, combat }) {
  const isPhone = matchMedia("(pointer: coarse)").matches || Math.min(innerWidth, innerHeight) < 700;
  const count = isPhone ? 11 : 16;
  /* Session 37: phone used to show at most 2 citizens, and the plaza walkers were
     spawned on the lanes behind the follow camera, so phones saw an empty plaza.
     Phones now keep up to 4 VRM citizens on screen. */
  const maxVisible = isPhone ? 4 : 8;
  const maxRange = isPhone ? 26 : 42;
  const rand = mulberry32(3636);

  const root = new THREE.Group();
  root.name = "Grid citizens";
  scene.add(root);

  /* Session 40: Single-draw-call InstancedMesh soft contact shadows under player, visible citizens & visible outdoor NPCs. */
  const MAX_SHADOWS = 32;
  const shadowCanvas = document.createElement("canvas");
  shadowCanvas.width = shadowCanvas.height = 64;
  const sctx = shadowCanvas.getContext("2d");
  const sgrad = sctx.createRadialGradient(32, 32, 3, 32, 32, 30);
  sgrad.addColorStop(0, "rgba(10, 6, 22, 0.56)");
  sgrad.addColorStop(0.55, "rgba(10, 6, 22, 0.28)");
  sgrad.addColorStop(1, "rgba(10, 6, 22, 0)");
  sctx.fillStyle = sgrad;
  sctx.fillRect(0, 0, 64, 64);
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  const shadowGeo = new THREE.PlaneGeometry(1.18, 1.18);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const shadowMesh = new THREE.InstancedMesh(shadowGeo, shadowMat, MAX_SHADOWS);
  shadowMesh.name = "Character contact shadows";
  shadowMesh.frustumCulled = false;
  shadowMesh.renderOrder = 2;
  shadowMesh.count = 0;
  root.add(shadowMesh);
  const shadowDummy = new THREE.Object3D();

  /* ---------- walkway lanes from layout.js ---------- */
  const lanes = [];
  const laneDists = [];
  for (const [a, b] of PATHS) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 6) continue;
    const steps = Math.max(4, Math.round(len / 3));
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      pts.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]);
    }
    lanes.push(pts);
    laneDists.push(len);
  }

  function clear(x, z) {
    if (!world.collides) return true;
    return !world.collides(x, z);
  }

  function nearestLanePoint(tx, tz) {
    let best = null, bd = Infinity;
    for (let li = 0; li < lanes.length; li++) {
      const l = lanes[li];
      for (let pi = 0; pi < l.length; pi++) {
        const p = l[pi];
        const d = Math.hypot(p[0] - tx, p[1] - tz);
        if (d < bd && clear(p[0], p[1])) { bd = d; best = { li, pi, p }; }
      }
    }
    return best;
  }

  /* ---------- spawn roster across Neon Plaza, Coil Market, Relay Galleries & Transit Court ---------- */
  const citizens = [];
  function addCitizen(spec) {
    const idx = citizens.length;
    const baseKey = BASE_KEYS[idx % BASE_KEYS.length];
    const pal = LOOK_PALETTES[idx % LOOK_PALETTES.length];
    const yaw = spec.face ?? rand() * Math.PI * 2;
    citizens.push({
      i: idx,
      kind: spec.kind,
      district: spec.district || "plaza",
      x: spec.x,
      z: spec.z,
      y: 0,
      home: [spec.x, spec.z],
      lane: spec.lane ?? -1,
      pi: spec.pi ?? 0,
      dir: spec.dir ?? (rand() < 0.5 ? 1 : -1),
      yaw,
      targetYaw: yaw,
      face: yaw,
      speed: 0,
      pause: spec.kind === "walk" ? rand() * 1.5 : 0,
      flee: 0,
      loop: !!spec.loop,
      fx: 0,
      fz: 0,
      side: 0,
      baseKey,
      pal,
      height: 1.56 + (idx % 7) * 0.020,
      phase: rand() * 6.28,
      inst: null,
      loading: false,
    });
  }

  /* 1. Neon Plaza walkers (Session 37).
     The follow camera sits behind the spawn point (~z +10 looking toward -Z), so the
     lanes on the +Z side of the plaza (toward S16 / L) are behind the camera at spawn.
     Plaza walkers now patrol short closed loops on the open plaza floor in front of
     the spawn camera, so 3-4 anime citizens are walking in view right away. */
  function plazaLoop(points) {
    const pts = [];
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const steps = Math.max(2, Math.round(len / 1.5));
      for (let k = 0; k < steps; k++) {
        const u = k / steps;
        pts.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]);
      }
    }
    lanes.push(pts);
    return lanes.length - 1;
  }
  const plazaLoops = [
    [[0.6, -1.2], [4.4, -2.4], [4.8, -6.4], [1.0, -7.2], [-0.2, -4.0]],
    [[4.8, -1.0], [5.2, -5.4], [3.2, -8.6], [1.6, -5.0], [2.6, -1.6]],
    [[-0.8, -3.0], [1.4, -6.6], [0.2, -9.6], [-1.8, -6.4]],
    [[5.6, -3.6], [6.4, -8.0], [4.4, -10.6], [3.8, -6.4]],
    [[-3.6, -4.6], [-2.4, -9.0], [-4.6, -12.0], [-5.6, -7.6]],
  ];
  const nPlazaWalk = isPhone ? 4 : 5;
  for (let i = 0; i < nPlazaWalk; i++) {
    const li = plazaLoop(plazaLoops[i % plazaLoops.length]);
    const l = lanes[li];
    const pi = Math.floor((i * 0.37 + 0.1) * l.length) % l.length;
    addCitizen({ kind: "walk", district: "plaza", lane: li, pi, x: l[pi][0], z: l[pi][1], loop: true });
  }

  /* Standing plaza greeter / passerby on the plaza floor in front of the spawn view */
  addCitizen({ kind: "idle", district: "plaza", x: 0.4, z: -4.6, face: 0.6 });

  /* 2. Coil Market stall shoppers (-28, 8) */
  const browseSpots = [
    { x: -24.8, z: 6.4, face: -1.1 },
    { x: -30.5, z: 10.6, face: 1.8 },
  ];
  const nBrowse = isPhone ? 1 : 2;
  for (let i = 0; i < nBrowse; i++) {
    const b = browseSpots[i];
    addCitizen({ kind: "browse", district: "market", x: b.x, z: b.z, face: b.face });
  }

  /* 3. Relay Galleries (60, -4) citizens */
  const relayLanes = lanes.map((l, i) => [l, i]).filter(([l]) => l.some(p => Math.hypot(p[0] - 60, p[1] + 4) < 12)).map(([, i]) => i);
  const nRelay = isPhone ? 2 : 3;
  for (let i = 0; i < nRelay; i++) {
    if (i === 0) {
      addCitizen({ kind: "idle", district: "relay", x: 58.6, z: -3.2, face: -0.9 });
    } else if (relayLanes.length) {
      const li = relayLanes[i % relayLanes.length];
      const l = lanes[li];
      const pts = l.map((p, pi) => [p, pi]).filter(([p]) => Math.hypot(p[0] - 60, p[1] + 4) < 14);
      const [p, pi] = pts.length ? pts[i % pts.length] : [l[0], 0];
      addCitizen({ kind: "walk", district: "relay", lane: li, pi, x: p[0], z: p[1] });
    }
  }

  /* 4. Transit Court (30, 54) citizens */
  const transitLanes = lanes.map((l, i) => [l, i]).filter(([l]) => l.some(p => Math.hypot(p[0] - 30, p[1] - 54) < 14)).map(([, i]) => i);
  const nTransit = isPhone ? 2 : 3;
  for (let i = 0; i < nTransit; i++) {
    if (i === 0) {
      addCitizen({ kind: "idle", district: "transit", x: 31.8, z: 54.4, face: -1.8 });
    } else if (transitLanes.length) {
      const li = transitLanes[i % transitLanes.length];
      const l = lanes[li];
      const pts = l.map((p, pi) => [p, pi]).filter(([p]) => Math.hypot(p[0] - 30, p[1] - 54) < 15);
      const [p, pi] = pts.length ? pts[i % pts.length] : [l[0], 0];
      addCitizen({ kind: "walk", district: "transit", lane: li, pi, x: p[0], z: p[1] });
    }
  }

  /* ---------- VRM loader & texture recoloring (mirrors npcvrm.js) ---------- */
  const loader = new GLTFLoader();
  loader.register((p) => new VRMLoaderPlugin(p));
  loader.register((p) => new VRMAnimationLoaderPlugin(p));

  const baseCache = new Map();
  const animCache = new Map();
  const texCache = new Map();
  const hsl = { h: 0, s: 0, l: 0 };
  let cloneSeq = 0;
  let bootStarted = false;
  let loadedCount = 0;

  function loadBase(key) {
    if (!baseCache.has(key)) {
      baseCache.set(key, loader.loadAsync(VRM_BASES[key]).then((g) => {
        const vrm = g.userData.vrm;
        if (!vrm) throw new Error(key + " is not a VRM");
        try { VRMUtils.removeUnnecessaryVertices(g.scene); } catch { /* optional */ }
        if (vrm.meta?.metaVersion === "0") VRMUtils.rotateVRM0(vrm);
        vrm.scene.traverse((o) => { o.frustumCulled = false; });
        return vrm;
      }).catch((e) => {
        baseCache.delete(key);
        console.warn("[citizens] base load failed:", key, e);
        return null;
      }));
    }
    return baseCache.get(key);
  }

  function loadAnim(key) {
    if (!animCache.has(key)) {
      animCache.set(key, loader.loadAsync(ANIMS[key]).then((g) => g.userData.vrmAnimations?.[0] || null).catch((e) => {
        animCache.delete(key);
        console.warn("[citizens] anim load failed:", key, e);
        return null;
      }));
    }
    return animCache.get(key);
  }

  function recolorImage(img, colorHex, lightMul = 0.92, keepDark = 0.1) {
    const c = document.createElement("canvas");
    c.width = img.width; c.height = img.height;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const id = ctx.getImageData(0, 0, c.width, c.height), d = id.data;
    new THREE.Color(colorHex).getHSL(hsl);
    const th = hsl.h, ts = Math.max(hsl.s, 0.32);
    const tmp = new THREE.Color();
    for (let p = 0; p < d.length; p += 4) {
      tmp.setRGB(d[p] / 255, d[p + 1] / 255, d[p + 2] / 255, THREE.SRGBColorSpace);
      tmp.getHSL(hsl);
      if (hsl.l <= keepDark || hsl.l >= 0.92) continue;
      tmp.setHSL(th, ts, Math.min(0.96, hsl.l * lightMul));
      tmp.convertLinearToSRGB?.();
      d[p] = tmp.r * 255; d[p + 1] = tmp.g * 255; d[p + 2] = tmp.b * 255;
    }
    ctx.putImageData(id, 0, 0);
    return c;
  }

  function recoloredTexture(src, colorHex, lightMul) {
    const key = src.uuid + "|" + colorHex + "|" + lightMul;
    if (!texCache.has(key)) {
      const t = new THREE.CanvasTexture(recolorImage(src.image, colorHex, lightMul));
      t.colorSpace = src.colorSpace; t.flipY = src.flipY; t.wrapS = src.wrapS; t.wrapT = src.wrapT;
      t.channel = src.channel; t.anisotropy = src.anisotropy;
      texCache.set(key, t);
    }
    return texCache.get(key);
  }

  function applyPalette(vrmRoot, pal) {
    const hairShade = new THREE.Color(pal.hair).multiplyScalar(0.52);
    vrmRoot.traverse((o) => {
      if (!(o.isMesh || o.isSkinnedMesh)) return;
      o.castShadow = false; o.receiveShadow = false;
      const mats = [].concat(o.material).map((m) => {
        const n = m.name || "";
        const isHair = /HAIR/i.test(n);
        const isTop = /(Tops|Onepiece|CLOTH)/i.test(n);
        const isBottom = /Bottoms/i.test(n);
        const isShoe = /Shoes/i.test(n);
        if (!isHair && !isTop && !isBottom && !isShoe) return m;
        const c = m.clone();
        c.userData.citizenOwned = true;
        if (isHair) {
          c.color?.set(pal.hair);
          if (c.shadeColorFactor) c.shadeColorFactor.copy(hairShade);
        } else {
          const col = isTop ? pal.top : isBottom ? pal.bottom : pal.shoe;
          const lm = isTop ? 0.96 : 0.85;
          c.color?.set(col);
          if (c.shadeColorFactor) c.shadeColorFactor.set(new THREE.Color(col).multiplyScalar(0.56));
          for (const slot of ["map", "shadeMultiplyTexture"]) {
            if (c[slot] && c[slot].image) c[slot] = recoloredTexture(c[slot], col, lm);
          }
        }
        return c;
      });
      o.material = Array.isArray(o.material) ? mats : mats[0];
    });
  }

  async function buildVrmForCitizen(c) {
    if (c.loading || c.inst) return;
    c.loading = true;
    const [vrm, idleAnim, walkAnim, jogAnim] = await Promise.all([
      loadBase(c.baseKey),
      loadAnim("idle"),
      loadAnim("walk"),
      loadAnim("jog"),
    ]);
    if (!vrm || !idleAnim) { c.loading = false; return; }

    const cloned = skeletonClone(vrm.scene);
    const drop = [];
    cloned.traverse((o) => {
      if (o.colliderMatrix || /Collider/.test(o.type) || /collider/i.test(o.name || "")) drop.push(o);
    });
    for (const o of drop) o.removeFromParent();

    const tag = "CTZ" + (++cloneSeq) + "_";
    const norm = new Map();
    const raw = new Map();
    cloned.traverse((o) => {
      if (/^Normalized_/.test(o.name)) { norm.set(o.name, o); o.name = tag + o.name; }
      else raw.set(o.name, o);
    });

    applyPalette(cloned, c.pal);

    const proxy = {
      scene: cloned,
      humanoid: {
        getNormalizedBoneNode: (n) => {
          const orig = vrm.humanoid.getNormalizedBoneNode(n);
          return orig ? norm.get(orig.name) : null;
        },
        normalizedRestPose: vrm.humanoid.normalizedRestPose,
      },
      meta: vrm.meta,
    };

    const mixer = new THREE.AnimationMixer(cloned);
    const actions = {
      idle: mixer.clipAction(createVRMAnimationClip(idleAnim, proxy)),
      walk: walkAnim ? mixer.clipAction(createVRMAnimationClip(walkAnim, proxy)) : null,
      jog: jogAnim ? mixer.clipAction(createVRMAnimationClip(jogAnim, proxy)) : null,
    };
    actions.idle.play();
    if (actions.walk) { actions.walk.setEffectiveWeight(0); actions.walk.play(); }
    if (actions.jog) { actions.jog.setEffectiveWeight(0); actions.jog.play(); }

    const pairs = [];
    for (const [name, nn] of norm) {
      const r = raw.get(name.replace("Normalized_", ""));
      if (r && r !== nn) pairs.push([nn, r, name === "Normalized_J_Bip_C_Hips"]);
    }

    // Measure & scale to citizen height with feet grounded
    cloned.position.set(0, 0, 0);
    const box = new THREE.Box3();
    cloned.traverse((o) => {
      if (!(o.isMesh || o.isSkinnedMesh)) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      box.union(o.geometry.boundingBox);
    });
    const h = Math.max(box.max.y - box.min.y, 0.1);
    const s = c.height / h;
    cloned.scale.setScalar(s);
    cloned.position.y = -box.min.y * s;

    const wrapper = new THREE.Group();
    wrapper.name = "Citizen VRM " + c.i;
    wrapper.visible = false;
    wrapper.add(cloned);
    root.add(wrapper);

    const inst = { wrapper, cloned, mixer, actions, pairs, mode: "idle", started: false };
    // Initialize pose at random phase
    mixer.update(c.phase % 2.0);
    for (const [nn, r, hips] of pairs) {
      r.quaternion.copy(nn.quaternion);
      if (hips) r.position.copy(nn.position);
    }
    // Calibrate animated foot ground contact so soles sit flush on y = 0 (fixes VRM hips offset hover)
    wrapper.updateWorldMatrix(true, true);
    const footPos = new THREE.Vector3();
    let minToeY = Infinity, minFootY = Infinity;
    cloned.traverse((o) => {
      if (/Normalized/.test(o.name || "")) return;
      if (/ToeBase/i.test(o.name || "")) { o.getWorldPosition(footPos); if (footPos.y < minToeY) minToeY = footPos.y; }
      else if (/_[LR]_Foot$/i.test(o.name || "")) { o.getWorldPosition(footPos); if (footPos.y < minFootY) minFootY = footPos.y; }
    });
    if (isFinite(minToeY)) {
      const soleErr = minToeY - 0.028;
      if (Math.abs(soleErr) > 0.006 && Math.abs(soleErr) < 0.30) cloned.position.y -= soleErr;
    } else if (isFinite(minFootY)) {
      const soleErr = minFootY - 0.082;
      if (Math.abs(soleErr) > 0.006 && Math.abs(soleErr) < 0.30) cloned.position.y -= soleErr;
    }
    inst.started = true;
    c.inst = inst;
    c.loading = false;
    loadedCount++;
  }

  function startLoading() {
    if (bootStarted) return;
    bootStarted = true;
    // Load all citizens sequentially-batched by base so the 4 VRM files download cleanly once
    for (const c of citizens) buildVrmForCitizen(c);
  }

  function setAnimMode(inst, mode, speed = 0) {
    const cur = inst.actions[mode] || inst.actions.idle;
    if (inst.mode !== mode) {
      const prev = inst.actions[inst.mode];
      if (prev && prev !== cur) prev.fadeOut(0.20);
      if (cur) {
        cur.enabled = true;
        cur.setEffectiveWeight(1);
        cur.fadeIn(0.20);
        cur.play();
      }
      inst.mode = mode;
    }
    if (cur) {
      if (mode === "walk") {
        /* Walk_Loop natural stride at ~1.6m citizen height is ~1.22 m/s -> scale cadence to ground speed */
        cur.setEffectiveTimeScale(Math.max(0.75, Math.min(1.85, (speed || 1.45) / 1.22)));
      } else if (mode === "jog") {
        cur.setEffectiveTimeScale(Math.max(0.95, Math.min(1.9, (speed || 3.4) / 2.75)));
      } else {
        cur.setEffectiveTimeScale(1.0);
      }
    }
  }

  function poseInst(inst, dt) {
    inst.mixer.update(dt);
    for (const [nn, r, hips] of inst.pairs) {
      r.quaternion.copy(nn.quaternion);
      if (hips) r.position.copy(nn.position);
    }
  }

  /* ---------- per-frame update ---------- */
  const frustum = new THREE.Frustum();
  const projMat = new THREE.Matrix4();
  const sphere = new THREE.Sphere();
  const ndc = new THREE.Vector3();
  const stats = { count: citizens.length, phone: isPhone, visible: 0, fleeing: 0, loaded: 0 };
  let tick = 0;

  function update(dt) {
    const active = !!world.isActive?.();
    const out = active && !world.room;
    root.visible = out;
    if (!out) { stats.visible = 0; return; }
    if (!bootStarted) startLoading();

    const step = Math.min(dt, 0.05);
    tick++;
    const P = characterRoot.position;
    const enemies = (combat?.getState?.()?.enemies || []).filter(e => e.state !== "dying");

    if (camera) {
      camera.updateMatrixWorld();
      projMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(projMat);
    }

    let fleeing = 0;
    const candidates = [];

    for (const c of citizens) {
      /* 1. Flee nearby enemies within 11 m */
      let fleeX = 0, fleeZ = 0, nearEnemy = false;
      for (const e of enemies) {
        const dx = c.x - e.x, dz = c.z - e.z, d = Math.hypot(dx, dz);
        if (d < 11 && d > 0.01) {
          nearEnemy = true;
          fleeX += (dx / d) * (11 - d);
          fleeZ += (dz / d) * (11 - d);
        }
      }
      if (nearEnemy) {
        const fl = Math.hypot(fleeX, fleeZ) || 1;
        c.fx = fleeX / fl; c.fz = fleeZ / fl;
        c.flee = 1.6;
      } else if (c.flee > 0) {
        c.flee = Math.max(0, c.flee - step);
      }

      const dPlayer = Math.hypot(P.x - c.x, P.z - c.z);

      /* 2. Movement */
      let vx = 0, vz = 0;
      if (c.flee > 0) {
        fleeing++;
        const sp = 3.4;
        const nx = c.x + c.fx * sp * step, nz = c.z + c.fz * sp * step;
        if (clear(nx, nz) && Math.hypot(nx, nz) < 62) { c.x = nx; c.z = nz; vx = c.fx * sp; vz = c.fz * sp; }
      } else if (c.kind === "walk" && c.lane >= 0) {
        if (c.pause > 0) {
          c.pause -= step;
        } else {
          const l = lanes[c.lane];
          const tgt = l[c.pi];
          const dx = tgt[0] - c.x, dz = tgt[1] - c.z, d = Math.hypot(dx, dz);
          if (d < 0.45) {
            c.pi += c.dir;
            if (c.loop && (c.pi >= l.length || c.pi < 0)) {
              // Closed plaza loop: keep walking the same way around
              c.pi = (c.pi + l.length) % l.length;
            } else if (c.pi >= l.length || c.pi < 0) {
              c.dir = -c.dir;
              c.pi = Math.max(0, Math.min(l.length - 1, c.pi + c.dir * 2));
              c.pause = 0.8 + (c.i % 3) * 0.6;
            }
          } else {
            const sp = 1.45;
            let mx = (dx / d) * sp, mz = (dz / d) * sp;
            // Gently step aside if player is very close
            if (dPlayer < 1.8 && dPlayer > 0.05) {
              const px = (c.x - P.x) / dPlayer, pz = (c.z - P.z) / dPlayer;
              mx += px * 0.9; mz += pz * 0.9;
            }
            const nx = c.x + mx * step, nz = c.z + mz * step;
            if (clear(nx, nz)) { c.x = nx; c.z = nz; vx = mx; vz = mz; }
            else { c.dir = -c.dir; c.pause = 0.5; }
          }
        }
      } else {
        // Standing / stall shopper: gently step back toward home if pushed
        const hx = c.home[0] - c.x, hz = c.home[1] - c.z, hd = Math.hypot(hx, hz);
        if (hd > 0.35) {
          const sp = 1.1;
          c.x += (hx / hd) * sp * step; c.z += (hz / hd) * sp * step;
          vx = (hx / hd) * sp; vz = (hz / hd) * sp;
        }
      }

      c.speed = Math.hypot(vx, vz);
      c.y = world.heightAt ? world.heightAt(c.x, c.z) : 0;

      /* 3. Facing: look toward movement, or turn toward player when nearby & paused/idle */
      if (c.speed > 0.25) {
        c.targetYaw = Math.atan2(vx, vz);
      } else if (dPlayer < 4.5 && dPlayer > 0.6) {
        c.targetYaw = Math.atan2(P.x - c.x, P.z - c.z);
      } else if (c.kind !== "walk") {
        c.targetYaw = c.face;
      }
      let diff = c.targetYaw - c.yaw;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      c.yaw += diff * (1 - Math.exp(-6 * step));

      /* 4. Frustum + range visibility candidates */
      if (c.inst) {
        c.inst.wrapper.position.set(c.x, c.y, c.z);
        c.inst.wrapper.rotation.y = c.yaw;
        if (dPlayer <= maxRange) {
          sphere.center.set(c.x, c.y + 0.9, c.z);
          sphere.radius = 1.3;
          /* Session 37: frustum alone counted citizens just off the narrow portrait
             screen edges, and they used up the visible cap. Require the body centre to
             land inside the screen (small margin) as well. */
          if (camera) ndc.set(c.x, c.y + 0.9, c.z).project(camera);
          const inFrust = !camera || (frustum.intersectsSphere(sphere) && Math.abs(ndc.x) < 1.04 && Math.abs(ndc.y) < 1.08 && ndc.z < 1);
          if (inFrust) candidates.push({ c, d: dPlayer });
        }
      }
    }

    /* 5. Enforce hard visible VRM cap (nearest N inside frustum) */
    candidates.sort((a, b) => a.d - b.d);
    const chosen = new Set();
    for (let i = 0; i < Math.min(candidates.length, maxVisible); i++) chosen.add(candidates[i].c);

    let visible = 0;
    let sIdx = 0;
    const putShadow = (x, y, z, scale) => {
      if (sIdx >= MAX_SHADOWS) return;
      shadowDummy.position.set(x, y + 0.018, z);
      shadowDummy.scale.set(scale, 1, scale);
      shadowDummy.updateMatrix();
      shadowMesh.setMatrixAt(sIdx++, shadowDummy.matrix);
    };
    // 1. Player grounded contact shadow
    const pyGround = world.heightAt ? world.heightAt(P.x, P.z) : 0;
    putShadow(P.x, pyGround, P.z, 1.05);

    for (const c of citizens) {
      if (!c.inst) continue;
      const show = chosen.has(c);
      if (c.inst.wrapper.visible !== show) c.inst.wrapper.visible = show;
      if (!show) continue;
      visible++;
      const mode = c.flee > 0 ? "jog" : c.speed > 0.18 ? "walk" : "idle";
      setAnimMode(c.inst, mode, c.speed);
      /* Update every visible citizen's skeleton smoothly every frame (maxVisible <= 4 phone / 8 desktop) to eliminate stutter-glide. */
      poseInst(c.inst, step);
      putShadow(c.x, c.y, c.z, 0.92);
    }

    // 3. Visible outdoor Story NPCs contact shadows
    const storyNpcs = window.__world?.story?.npcPositions?.();
    if (storyNpcs) {
      for (const n of storyNpcs) {
        if (!n.visible || n.room || n.kind !== "figure") continue;
        if (Math.hypot(P.x - n.x, P.z - n.z) <= maxRange + 8) {
          putShadow(n.x, n.y || 0, n.z, 0.98);
        }
      }
    }
    shadowMesh.count = sIdx;
    shadowMesh.instanceMatrix.needsUpdate = true;

    stats.visible = visible;
    stats.fleeing = fleeing;
    stats.loaded = loadedCount;
  }

  const api = {
    update,
    root,
    stats: () => ({
      ...stats,
      maxVisible,
      citizens: citizens.map(c => ({
        kind: c.kind,
        district: c.district,
        base: c.baseKey,
        loaded: !!c.inst,
        visible: !!c.inst?.wrapper.visible,
        x: +c.x.toFixed(2),
        z: +c.z.toFixed(2),
        flee: c.flee > 0,
        speed: +c.speed.toFixed(2),
      })),
    }),
    lanes: () => lanes,
  };
  window.__citizens = api;
  return api;
}
