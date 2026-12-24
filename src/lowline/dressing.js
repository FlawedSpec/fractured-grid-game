/* Session 43 + Session 45 phone-portrait readability & draw-call batching: Lowline dressing + life (design 2d).
   - Patched neon signage, worn Dominion eye posters with bold local chalk over them, unplugged surveillance cameras
     with dangling & coiled severed cables, a cozy sheltered bench with twin lanterns, and stacked ration crates.
   - Cold white is used only on Dominion equipment (eye posters, surveillance boxes); local lights are violet, cyan or amber.
   - Packed into 5 merged draw calls (toon vertex-colored, neon vertex-colored, sign atlas, poster atlas, additive ground glow)
     down from 20 draw calls, freeing 15 draw calls on phone while boosting portrait-view silhouette & contrast.
   - No new names, text or lore: sign faces reuse abstract neon strokes, posters reuse the Dominion eye motif. */
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { pathDist } from "./layout.js";

function canvasTex(T, w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/* 512x512 atlas holding 3 patched neon signs stacked in 3 horizontal bands (y = 0..170, 171..341, 342..512) */
function makeSignAtlas(T) {
  const specs = [
    ["#c48aff", "#45ecff"],
    ["#ffc258", "#ff7ae0"],
    ["#45ecff", "#c48aff"],
  ];
  return canvasTex(T, 512, 512, (g, W, H) => {
    g.fillStyle = "#120d22"; g.fillRect(0, 0, W, H);
    const bandH = 170;
    specs.forEach(([accent, second], idx) => {
      const y0 = idx * bandH;
      g.save(); g.translate(0, y0);
      g.fillStyle = "#18122e"; g.fillRect(4, 4, W - 8, bandH - 8);
      g.strokeStyle = "#4b3f70"; g.lineWidth = 8; g.strokeRect(8, 8, W - 16, bandH - 16);
      const tube = (pts, col, lw = 15) => {
        g.save(); g.shadowColor = col; g.shadowBlur = 22; g.strokeStyle = col; g.lineWidth = lw; g.lineCap = "round"; g.lineJoin = "round";
        g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
        g.shadowBlur = 0; g.strokeStyle = "#ffffff"; g.lineWidth = lw * 0.34; g.globalAlpha = 0.78; g.stroke();
        g.restore();
      };
      // Bold abstract neon strokes, one lower-right segment broken/dead
      tube([[56, 54], [130, 38], [198, 58], [248, 42]], accent);
      tube([[292, 46], [384, 56], [442, 38]], accent);
      tube([[64, 112], [176, 122], [234, 104]], second);
      // Dead tube + spark tip
      g.strokeStyle = "#2d2648"; g.lineWidth = 12; g.lineCap = "round";
      g.beginPath(); g.moveTo(286, 114); g.lineTo(426, 106); g.stroke();
      // High-contrast bolted repair patch plate over lower right
      g.fillStyle = "#5c546e"; g.fillRect(276, 84, 192, 66);
      g.strokeStyle = "#9086ab"; g.lineWidth = 4; g.strokeRect(278, 86, 188, 62);
      // Diagonal patched hazard stripes on plate corner for crisp phone readability
      g.fillStyle = "#d9a94e";
      for (let k = 0; k < 3; k++) { g.fillRect(288 + k * 22, 92, 10, 14); }
      g.fillStyle = "#dce0f2";
      for (const [bx, by] of [[288, 138], [454, 96], [454, 138]]) { g.beginPath(); g.arc(bx, by, 5, 0, Math.PI * 2); g.fill(); }
      // Brighter repair tape strips
      g.fillStyle = "rgba(232,216,180,0.88)";
      g.save(); g.translate(232, 74); g.rotate(-0.48); g.fillRect(-46, -10, 92, 20); g.restore();
      g.save(); g.translate(116, 136); g.rotate(0.28); g.fillRect(-42, -9, 84, 18); g.restore();
      // Loose wire hanging from dead tube
      g.strokeStyle = "#0a0812"; g.lineWidth = 5;
      g.beginPath(); g.moveTo(426, 106); g.quadraticCurveTo(442, 138, 414, 160); g.stroke();
      g.restore();
    });
  });
}

/* 512x256 atlas holding 2 Dominion eye posters side-by-side (left: violet chalk, right: amber chalk) */
function makePosterAtlas(T) {
  const chalks = ["#b37dff", "#ffb84d"];
  return canvasTex(T, 512, 256, (g, W, H) => {
    const pw = 256;
    chalks.forEach((chalk, idx) => {
      g.save(); g.translate(idx * pw, 0);
      // Worn pale-white Dominion paper with crisp dark border
      g.fillStyle = "#d9dfec"; g.fillRect(0, 0, pw, H);
      g.fillStyle = "#c1c8d8"; g.fillRect(0, 0, pw, 22); g.fillRect(0, H - 20, pw, 20);
      g.strokeStyle = "#222536"; g.lineWidth = 6; g.strokeRect(5, 5, pw - 10, H - 10);
      // Torn lower-right corner
      g.fillStyle = "#161420";
      g.beginPath(); g.moveTo(pw - 36, H); g.lineTo(pw, H - 40); g.lineTo(pw, H); g.closePath(); g.fill();
      // Cold Dominion eye motif (bold high contrast)
      g.strokeStyle = "#1b1f30"; g.lineWidth = 9;
      g.beginPath(); g.moveTo(32, 114); g.quadraticCurveTo(128, 52, 224, 114); g.quadraticCurveTo(128, 176, 32, 114); g.stroke();
      g.fillStyle = "#252b40"; g.beginPath(); g.arc(128, 114, 30, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#eef4ff"; g.beginPath(); g.arc(128, 114, 12, 0, Math.PI * 2); g.fill();
      // Abstract Dominion bars (no text)
      g.fillStyle = "#2c3246"; g.fillRect(46, 186, 164, 10); g.fillRect(68, 204, 120, 8);
      // Bold vibrant local chalk X & underline painted over the eye (reads clearly on phone)
      g.save();
      g.shadowColor = chalk; g.shadowBlur = 12; g.strokeStyle = chalk; g.lineWidth = 15; g.lineCap = "round"; g.globalAlpha = 0.96;
      g.beginPath(); g.moveTo(36, 182); g.lineTo(220, 44); g.stroke();
      g.beginPath(); g.moveTo(52, 50); g.quadraticCurveTo(128, 142, 206, 182); g.stroke();
      g.lineWidth = 9; g.beginPath(); g.moveTo(58, 218); g.lineTo(196, 208); g.stroke();
      g.restore();
      g.restore();
    });
  });
}

/* Soft radial ground-glow texture for dressing light pools */
function makeGlowTex(T) {
  return canvasTex(T, 128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
    gr.addColorStop(0, "rgba(255,255,255,0.95)");
    gr.addColorStop(0.45, "rgba(255,255,255,0.42)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}

class PackedBatch {
  constructor(T) { this.T = T; this.m = new Map(); this.d = new T.Object3D(); }
  add(key, geo, pos, rot = [0, 0, 0], scale = [1, 1, 1], colorHex = null, mul = 1, uvRect = null) {
    const d = this.d; d.position.set(...pos); d.rotation.set(...rot); d.scale.set(...scale); d.updateMatrix();
    let g = geo.clone().applyMatrix4(d.matrix);
    if (g.index) g = g.toNonIndexed();
    const count = g.attributes.position.count;
    if (uvRect && g.attributes.uv) {
      const [u0, v0, u1, v1] = uvRect;
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
      }
    }
    if (colorHex) {
      const c = new this.T.Color(colorHex).multiplyScalar(mul);
      const arr = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
      g.setAttribute("color", new this.T.BufferAttribute(arr, 3));
    }
    if (!this.m.has(key)) this.m.set(key, []);
    this.m.get(key).push(g);
  }
  build(mats, parent, prefix) {
    const out = [];
    for (const [key, list] of this.m) {
      const merged = mergeGeometries(list, false);
      for (const g of list) g.dispose();
      const mesh = new this.T.Mesh(merged, mats[key]); mesh.name = prefix + key;
      mesh.castShadow = false; mesh.receiveShadow = key === "toon";
      mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      parent.add(mesh); out.push(mesh);
    }
    return out;
  }
}

export function buildDressing(T, root, colliders, toonGradient) {
  const group = new T.Group(); group.name = "Lowline dressing (S43)"; root.add(group);
  const grad = toonGradient;
  const signAtlas = makeSignAtlas(T);
  const posterAtlas = makePosterAtlas(T);
  const glowTex = makeGlowTex(T);
  const mats = {
    toon: new T.MeshToonMaterial({ color: "#ffffff", vertexColors: true, gradientMap: grad, side: T.DoubleSide }),
    neon: new T.MeshBasicMaterial({ color: "#ffffff", vertexColors: true }),
    signs: new T.MeshBasicMaterial({ map: signAtlas }),
    posters: new T.MeshBasicMaterial({ map: posterAtlas, color: "#ece8f7" }),
    glow: new T.MeshBasicMaterial({ map: glowTex, color: "#ffffff", vertexColors: true, transparent: true, opacity: 0.44, depthWrite: false, blending: T.AdditiveBlending }),
  };

  const B = new PackedBatch(T);
  const box = new T.BoxGeometry(1, 1, 1), cyl = new T.CylinderGeometry(1, 1, 1, 8), plane = new T.PlaneGeometry(1, 1);
  const coil = new T.TorusGeometry(0.36, 0.048, 6, 18);
  const placed = [];
  const solid = (x, z, hx, hz, yaw, t) => colliders.push({ x, z, hx, hz, c: Math.cos(yaw), s: Math.sin(yaw), t });

  const C = {
    wood: "#7c563b", woodDark: "#4a3226", crate: "#9c784f", crateBand: "#332842",
    metal: "#565072", dark: "#171222", cable: "#100d18",
    canopyAmber: "#da8632", canopyViolet: "#6d48bf", cloth: "#e2d4b0", blanket: "#c45a82",
    domBody: "#aeb5c8", copper: "#e69648",
    neonViolet: "#b87cff", neonCyan: "#3ae8ff", neonAmber: "#ffbe52", domWhite: "#ebf0ff", deadRed: "#d84858",
  };

  // UV rects for the 3-band 512x512 sign atlas (CanvasTexture flipY=true -> top band is v=0.668..0.996)
  const SIGN_UV = [
    [0.008, 1 - 169 / 512, 0.992, 1 - 2 / 512],
    [0.008, 1 - 339 / 512, 0.992, 1 - 172 / 512],
    [0.008, 1 - 509 / 512, 0.992, 1 - 342 / 512],
  ];
  const POSTER_UV = {
    posterV: [0.006, 0.008, 0.494, 0.992],
    posterA: [0.506, 0.008, 0.994, 0.992],
  };

  function groundPool(x, z, radius, colorHex) {
    B.add("glow", plane, [x, 0.035, z], [-Math.PI / 2, 0, 0], [radius * 2, radius * 2, 1], colorHex, 1.0);
  }

  /* ---- patched neon signs on posts (bolder frame + top/bottom neon accent + ground pool) ---- */
  function patchedSign(x, z, yaw, signIdx, accentHex) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const P = (lx, ly, lz) => [x + lx * c + lz * s, ly, z - lx * s + lz * c];
    for (const sx of [-1.08, 1.08]) B.add("toon", box, P(sx, 1.72, 0), [0, yaw, 0], [0.12, 3.44, 0.12], C.metal);
    B.add("toon", box, P(0, 2.72, 0), [0, yaw, 0], [2.56, 1.58, 0.14], C.dark);
    for (const sz of [0.08, -0.08]) {
      B.add("signs", plane, P(0, 2.72, sz), [0, yaw + (sz < 0 ? Math.PI : 0), 0], [2.42, 1.44, 1], null, 1, SIGN_UV[signIdx]);
    }
    // Proud bolted metal patch plate + bright glowing top/side accent rails
    B.add("toon", box, P(0.62, 2.46, 0.11), [0, yaw, 0], [0.88, 0.48, 0.06], C.metal);
    B.add("neon", box, P(-0.32, 3.54, 0.09), [0, yaw, 0], [1.55, 0.08, 0.05], accentHex, 2.1);
    B.add("neon", box, P(-1.28, 2.72, 0.06), [0, yaw, 0], [0.06, 1.48, 0.05], accentHex, 1.8);
    B.add("toon", box, P(0, 0.07, 0), [0, yaw, 0], [2.52, 0.14, 0.44], C.dark);
    groundPool(x, z, 2.4, accentHex);
    solid(x, z, 1.25, 0.24, yaw, "s43sign");
    placed.push({ kind: "patched sign", x, z, path: +pathDist(x, z).toFixed(1) });
  }

  /* ---- Dominion eye poster boards with bold chalk over them (double-sided for portrait readability) ---- */
  function posterBoard(x, z, yaw, faceKey, chalkHex) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const P = (lx, ly, lz) => [x + lx * c + lz * s, ly, z - lx * s + lz * c];
    for (const sx of [-0.72, 0.72]) B.add("toon", box, P(sx, 1.35, 0), [0, yaw, 0], [0.1, 2.7, 0.1], C.metal);
    B.add("toon", box, P(0, 1.86, 0), [0, yaw, 0], [1.62, 2.04, 0.1], C.domBody);
    for (const sz of [0.056, -0.056]) {
      B.add("posters", plane, P(0, 1.86, sz), [0, yaw + (sz < 0 ? Math.PI : 0), 0], [1.48, 1.9, 1], null, 1, POSTER_UV[faceKey]);
    }
    // Cold-white Dominion status bar on top + soft cold-white/chalk spill on ground
    B.add("neon", box, P(0, 2.94, 0), [0, yaw, 0], [1.1, 0.08, 0.12], C.domWhite, 1.5);
    B.add("toon", box, P(0, 0.06, 0), [0, yaw, 0], [1.68, 0.12, 0.34], C.dark);
    groundPool(x, z, 1.85, chalkHex);
    solid(x, z, 0.82, 0.14, yaw, "s43poster");
    placed.push({ kind: "eye poster", x, z, path: +pathDist(x, z).toFixed(1) });
  }

  /* ---- unplugged surveillance: chunkier Dominion camera box, dangling cut wire, coiled plug on ground ---- */
  function unpluggedCam(x, z, yaw) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const P = (lx, ly, lz) => [x + lx * c + lz * s, ly, z - lx * s + lz * c];
    B.add("toon", cyl, P(0, 1.85, 0), [0, 0, 0], [0.085, 3.7, 0.085], C.metal);
    B.add("toon", box, P(0, 0.08, 0), [0, yaw, 0], [0.46, 0.16, 0.46], C.dark);
    // Chunky Dominion camera housing + cold-white stripe + dark lens + dim red off indicator
    B.add("toon", box, P(0.22, 3.48, 0.22), [0.28, yaw, 0], [0.44, 0.34, 0.62], C.domBody);
    B.add("neon", box, P(0.22, 3.67, 0.22), [0.28, yaw, 0], [0.45, 0.05, 0.46], C.domWhite, 1.35);
    B.add("toon", cyl, P(0.22, 3.38, 0.56), [Math.PI / 2 + 0.28, yaw, 0], [0.12, 0.1, 0.12], C.dark);
    B.add("neon", box, P(0.36, 3.42, 0.52), [0.28, yaw, 0], [0.06, 0.06, 0.05], C.deadRed, 1.4);
    // Severed dangling cable loop hanging off the pole + coiled loose cable & bright copper plug on ground
    B.add("toon", cyl, P(-0.11, 2.35, 0), [0, 0, 0], [0.032, 2.3, 0.032], C.cable);
    B.add("toon", cyl, P(-0.24, 1.15, 0.12), [0.22, yaw, -0.25], [0.03, 0.85, 0.03], C.cable);
    B.add("toon", coil, P(-0.56, 0.05, 0.38), [Math.PI / 2, 0, 0], [1, 1, 1], C.cable);
    B.add("toon", coil, P(-0.56, 0.13, 0.38), [Math.PI / 2, 0, 0.35], [0.84, 0.84, 1], C.cable);
    B.add("toon", cyl, P(-0.22, 0.05, 0.12), [Math.PI / 2, yaw + 0.7, 0], [0.038, 0.78, 0.038], C.cable);
    B.add("toon", cyl, P(0.02, 0.06, -0.2), [Math.PI / 2, yaw, 0], [0.07, 0.16, 0.07], C.dark);
    B.add("neon", cyl, P(0.05, 0.06, -0.29), [Math.PI / 2, yaw, 0], [0.045, 0.09, 0.045], C.copper, 1.7);
    groundPool(x - 0.35 * c + 0.25 * s, z + 0.35 * s + 0.25 * c, 1.35, C.domWhite);
    solid(x, z, 0.14, 0.14, 0, "s43campole");
    placed.push({ kind: "unplugged camera", x, z, path: +pathDist(x, z).toFixed(1) });
  }

  /* ---- sheltered bench: warm anime cloth canopy, twin hanging lanterns, cushion, warm ground pool ---- */
  function shelteredBench(x, z, yaw) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const P = (lx, ly, lz) => [x + lx * c + lz * s, ly, z - lx * s + lz * c];
    B.add("toon", box, P(0, 0.48, 0.1), [0, yaw, 0], [2.15, 0.11, 0.54], C.wood);
    B.add("toon", box, P(0, 0.82, -0.15), [-0.15, yaw, 0], [2.15, 0.46, 0.09], C.wood);
    B.add("toon", box, P(-0.48, 0.56, 0.12), [0, yaw + 0.08, 0], [0.76, 0.08, 0.44], C.blanket);
    for (const sx of [-0.9, 0.9]) B.add("toon", box, P(sx, 0.22, 0.1), [0, yaw, 0], [0.11, 0.44, 0.46], C.dark);
    for (const sx of [-1.42, 1.42]) for (const sz of [-0.62, 0.78]) B.add("toon", box, P(sx, 1.35, sz), [0, yaw, 0], [0.11, 2.7, 0.11], C.woodDark);
    // Two-tone sloped anime cloth canopy + ridge beam
    B.add("toon", box, P(0, 2.8, -0.34), [0.32, yaw, 0], [3.18, 0.07, 1.0], C.canopyAmber);
    B.add("toon", box, P(0, 2.8, 0.52), [-0.32, yaw, 0], [3.18, 0.07, 0.9], C.canopyViolet);
    B.add("toon", box, P(0, 2.95, 0.08), [0, yaw, 0], [3.22, 0.09, 0.11], C.woodDark);
    // Twin warm glowing paper lanterns hanging from both eaves
    for (const lx of [-1.02, 1.02]) {
      B.add("toon", cyl, P(lx, 2.58, 0.12), [0, 0, 0], [0.018, 0.34, 0.018], C.dark);
      B.add("neon", cyl, P(lx, 2.26, 0.12), [0, 0, 0], [0.16, 0.32, 0.16], C.neonAmber, 2.2);
      B.add("toon", cyl, P(lx, 2.43, 0.12), [0, 0, 0], [0.18, 0.04, 0.18], C.dark);
      B.add("toon", cyl, P(lx, 2.09, 0.12), [0, 0, 0], [0.15, 0.04, 0.15], C.dark);
    }
    groundPool(x, z + 0.2, 2.6, C.neonAmber);
    solid(x, z, 1.45, 0.8, yaw, "s43bench");
    placed.push({ kind: "sheltered bench", x, z, path: +pathDist(x, z).toFixed(1) });
  }

  /* ---- stacked ration crates with draped tarp & glowing supply-tag indicator ---- */
  function crateStack(x, z, yaw, tagHex) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const P = (lx, ly, lz) => [x + lx * c + lz * s, ly, z - lx * s + lz * c];
    const crate = (lx, ly, lz, s0, ry, clothTop = false, tag = false) => {
      B.add("toon", box, P(lx, ly + s0 / 2, lz), [0, yaw + ry, 0], [s0, s0, s0], C.crate);
      for (const k of [-0.28, 0.28]) B.add("toon", box, P(lx, ly + s0 * (0.5 + k), lz), [0, yaw + ry, 0], [s0 * 1.03, s0 * 0.11, s0 * 1.03], C.crateBand);
      B.add("toon", box, P(lx, ly + s0 * 0.5, lz), [0, yaw + ry, 0], [s0 * 0.12, s0 * 1.03, s0 * 1.03], C.crateBand);
      if (clothTop) B.add("toon", box, P(lx, ly + s0 + 0.03, lz), [0, yaw + ry + 0.2, 0], [s0 * 0.96, 0.06, s0 * 0.78], C.cloth);
      if (tag) B.add("neon", box, P(lx, ly + s0 * 0.58, lz + s0 * 0.52), [0, yaw + ry, 0], [s0 * 0.42, s0 * 0.14, 0.04], tagHex, 1.85);
    };
    crate(-0.46, 0, 0, 0.9, 0.05);
    crate(0.46, 0, 0.05, 0.84, -0.12);
    crate(-0.1, 0, 0.84, 0.74, 0.3);
    crate(-0.42, 0.9, 0.02, 0.76, 0.25, true, false);
    crate(0.44, 0.84, 0.08, 0.66, -0.3, false, true);
    crate(-0.36, 1.66, 0.0, 0.58, -0.1, false, true);
    groundPool(x, z, 1.6, tagHex);
    solid(x, z, 1.02, 0.96, yaw, "s43crates");
    placed.push({ kind: "ration crates", x, z, path: +pathDist(x, z).toFixed(1) });
  }

  // Placements kept off authored paths (path distance >= ~3 m), away from quest targets and residents
  patchedSign(-28.0, -17.0, 0.6, 0, C.neonViolet);
  patchedSign(-37.0, 4.0, -0.3, 1, C.neonAmber);
  patchedSign(35.5, 20.0, -0.9, 2, C.neonCyan);
  posterBoard(-29.0, -25.0, 0.9, "posterV", C.neonViolet);
  posterBoard(-19.0, -16.0, 2.6, "posterA", C.neonAmber);
  posterBoard(-22.0, 16.0, 0.2, "posterV", C.neonViolet);
  unpluggedCam(-38.0, -12.0, 1.2);
  unpluggedCam(-23.5, -32.5, -0.4);
  shelteredBench(7.0, 35.0, 0.0);
  crateStack(-27.0, -18.0, 0.3, C.neonAmber);
  crateStack(30.5, 33.5, -0.5, C.neonCyan);
  crateStack(-8.0, 22.0, 0.8, C.neonAmber);

  box.dispose(); cyl.dispose(); plane.dispose(); coil.dispose();
  const meshes = B.build(mats, group, "dressing:");
  group.userData.placed = placed;
  return { group, placed, meshes: meshes.length };
}
