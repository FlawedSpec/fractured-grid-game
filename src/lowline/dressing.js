/* Session 43: Lowline dressing + life (design 2d "Environmental layers"), Lowline only.
   - Patched neon signage, worn Dominion eye posters with local chalk over them, unplugged surveillance cables,
     a sheltered bench and stacked ration crates, placed off the authored paths and quest targets.
   - Cold white is used only on Dominion equipment (eye posters, surveillance boxes); local lights are violet, cyan or amber.
   - Solid props (bench, crate stacks, sign posts, poster boards) get colliders; cables and wall decals get none.
   - Geometry is merged per material, so the whole layer costs a handful of draw calls.
   - No new names, text or lore: sign faces reuse abstract neon strokes, posters reuse the Dominion eye motif. */
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { pathDist } from "./layout.js";

function canvasTex(T, w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/* patched neon sign face: broken tube strokes, a bolted repair plate over one corner, tape strips */
function patchedSignTex(T, accent, second) {
  return canvasTex(T, 256, 160, (g, w, h) => {
    g.fillStyle = "#16112a"; g.fillRect(0, 0, w, h);
    g.strokeStyle = "#3a3158"; g.lineWidth = 6; g.strokeRect(4, 4, w - 8, h - 8);
    const tube = (pts, col, lw = 9) => {
      g.save(); g.shadowColor = col; g.shadowBlur = 16; g.strokeStyle = col; g.lineWidth = lw; g.lineCap = "round"; g.lineJoin = "round";
      g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); g.restore();
    };
    // main strokes, one segment dead (dark)
    tube([[34, 50], [70, 38], [104, 54], [128, 40]], accent);
    tube([[150, 44], [196, 52], [222, 36]], accent);
    tube([[40, 104], [92, 112], [120, 98]], second);
    g.strokeStyle = "#2a2440"; g.lineWidth = 8; g.lineCap = "round"; g.beginPath(); g.moveTo(146, 106); g.lineTo(214, 100); g.stroke(); // dead tube
    // repair plate bolted over the lower right
    g.fillStyle = "#4a4258"; g.fillRect(138, 84, 96, 56);
    g.strokeStyle = "#6a6280"; g.lineWidth = 2; g.strokeRect(140, 86, 92, 52);
    g.fillStyle = "#b8b0c8"; for (const [x, y] of [[146, 92], [226, 92], [146, 132], [226, 132]]) { g.beginPath(); g.arc(x, y, 3.2, 0, Math.PI * 2); g.fill(); }
    // tape strips
    g.fillStyle = "rgba(214,200,170,.75)";
    g.save(); g.translate(118, 70); g.rotate(-0.5); g.fillRect(-26, -6, 52, 12); g.restore();
    g.save(); g.translate(60, 128); g.rotate(0.3); g.fillRect(-24, -5, 48, 10); g.restore();
    // a loose wire hanging from the dead tube
    g.strokeStyle = "#0c0a14"; g.lineWidth = 3; g.beginPath(); g.moveTo(214, 100); g.quadraticCurveTo(222, 130, 206, 150); g.stroke();
  });
}

/* worn Dominion eye poster: cold-white eye on a pale grey sheet, torn corner, local chalk strokes over it */
function eyePosterTex(T, chalk) {
  return canvasTex(T, 192, 256, (g, w, h) => {
    g.fillStyle = "#b9bcc6"; g.fillRect(0, 0, w, h);
    // wear: stains and scratches
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(70,70,90,${0.05 + Math.random() * 0.12})`; g.fillRect(Math.random() * w, Math.random() * h, 6 + Math.random() * 30, 2 + Math.random() * 8); }
    g.strokeStyle = "rgba(40,40,60,.25)"; g.lineWidth = 1; for (let i = 0; i < 14; i++) { g.beginPath(); g.moveTo(Math.random() * w, Math.random() * h); g.lineTo(Math.random() * w, Math.random() * h); g.stroke(); }
    // the eye (cold white / grey)
    g.fillStyle = "#3c4050"; g.beginPath(); g.moveTo(26, 112); g.quadraticCurveTo(96, 44, 166, 112); g.quadraticCurveTo(96, 180, 26, 112); g.fill();
    g.fillStyle = "#f4f7ff"; g.beginPath(); g.moveTo(34, 112); g.quadraticCurveTo(96, 56, 158, 112); g.quadraticCurveTo(96, 168, 34, 112); g.fill();
    g.fillStyle = "#8d93a6"; g.beginPath(); g.arc(96, 112, 28, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#e9edf7"; g.beginPath(); g.arc(96, 112, 13, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#5a6070"; g.fillRect(40, 196, 112, 8); g.fillRect(56, 214, 80, 6);
    // torn bottom-right corner
    g.fillStyle = "#2a2540"; g.beginPath(); g.moveTo(w, h - 46); g.lineTo(w - 40, h); g.lineTo(w, h); g.fill();
    // local chalk over the eye
    g.save(); g.strokeStyle = chalk; g.lineWidth = 9; g.lineCap = "round"; g.globalAlpha = 0.92;
    g.beginPath(); g.moveTo(30, 176); g.lineTo(164, 50); g.stroke();
    g.beginPath(); g.moveTo(44, 60); g.quadraticCurveTo(96, 150, 150, 176); g.stroke();
    g.lineWidth = 5; g.beginPath(); g.moveTo(52, 214); g.lineTo(140, 206); g.stroke();
    g.restore();
  });
}

class Batch {
  constructor(T) { this.T = T; this.m = new Map(); this.d = new T.Object3D(); }
  add(key, geo, pos, rot = [0, 0, 0], scale = [1, 1, 1]) {
    const d = this.d; d.position.set(...pos); d.rotation.set(...rot); d.scale.set(...scale); d.updateMatrix();
    const g = geo.clone().applyMatrix4(d.matrix);
    if (!this.m.has(key)) this.m.set(key, []);
    this.m.get(key).push(g);
  }
  build(mats, parent, prefix) {
    const out = [];
    for (const [key, list] of this.m) {
      const flat = list.map((g) => (g.index ? g.toNonIndexed() : g));
      const merged = mergeGeometries(flat, false);
      const mesh = new this.T.Mesh(merged, mats[key]); mesh.name = prefix + key;
      mesh.castShadow = false; mesh.receiveShadow = true;
      parent.add(mesh); out.push(mesh);
    }
    return out;
  }
}

export function buildDressing(T, root, colliders, toonGradient) {
  const group = new T.Group(); group.name = "Lowline dressing (S43)"; root.add(group);
  const grad = toonGradient;
  const toon = (color, extra = {}) => new T.MeshToonMaterial({ color, gradientMap: grad, ...extra });
  const neon = (hex, k = 2.0) => new T.MeshBasicMaterial({ color: new T.Color(hex).multiplyScalar(k) });
  const signA = patchedSignTex(T, "#b478ff", "#35e3ff"), signB = patchedSignTex(T, "#ffb84d", "#ff6fd8"), signC = patchedSignTex(T, "#35e3ff", "#b478ff");
  const posterV = eyePosterTex(T, "#8f5fe0"), posterA = eyePosterTex(T, "#e0a040");
  const mats = {
    wood: toon("#6a4a34"), woodDark: toon("#4a3226"), crate: toon("#8a6a45"), crateBand: toon("#3c3148"),
    metal: toon("#4b4664"), dark: toon("#16121f"), cable: toon("#0f0d16"),
    canopyAmber: toon("#c97a2c", { side: T.DoubleSide }), canopyViolet: toon("#5b3aa8", { side: T.DoubleSide }),
    cloth: toon("#d8c9a4"),
    neonViolet: neon("#b478ff", 2.0), neonCyan: neon("#35e3ff", 2.0), neonAmber: neon("#ffb84d", 2.0),
    domWhite: neon("#e6ecff", 1.3), domBody: toon("#9aa0b0"),
    signA: new T.MeshBasicMaterial({ map: signA }), signB: new T.MeshBasicMaterial({ map: signB }), signC: new T.MeshBasicMaterial({ map: signC }),
    posterV: new T.MeshToonMaterial({ map: posterV, gradientMap: grad }), posterA: new T.MeshToonMaterial({ map: posterA, gradientMap: grad }),
  };
  const B = new Batch(T);
  const box = new T.BoxGeometry(1, 1, 1), cyl = new T.CylinderGeometry(1, 1, 1, 8), plane = new T.PlaneGeometry(1, 1);
  const placed = [];
  const solid = (x, z, hx, hz, yaw, t) => colliders.push({ x, z, hx, hz, c: Math.cos(yaw), s: Math.sin(yaw), t });

  /* ---- patched neon signs on posts ---- */
  function patchedSign(x, z, yaw, face, accentKey) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const P = (lx, ly, lz) => [x + lx * c + lz * s, ly, z - lx * s + lz * c];
    for (const sx of [-0.95, 0.95]) B.add("metal", box, P(sx, 1.7, 0), [0, yaw, 0], [0.1, 3.4, 0.1]);
    B.add("dark", box, P(0, 2.75, 0), [0, yaw, 0], [2.3, 1.45, 0.12]);
    for (const sz of [0.07, -0.07]) B.add(face, plane, P(0, 2.75, sz), [0, yaw + (sz < 0 ? Math.PI : 0), 0], [2.15, 1.32, 1]);
    // patch plate standing proud of the face, and a strip of the accent neon still lit along the top
    B.add("metal", box, P(0.55, 2.5, 0.09), [0, yaw, 0], [0.8, 0.42, 0.05]);
    B.add(accentKey, box, P(-0.3, 3.42, 0.08), [0, yaw, 0], [1.3, 0.06, 0.04]);
    B.add("dark", box, P(0, 0.06, 0), [0, yaw, 0], [2.3, 0.12, 0.4]);
    solid(x, z, 1.15, 0.22, yaw, "s43sign");
    placed.push({ kind: "patched sign", x, z, path: +pathDist(x, z).toFixed(1) });
  }

  /* ---- Dominion eye poster boards with chalk over them ---- */
  function posterBoard(x, z, yaw, face) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const P = (lx, ly, lz) => [x + lx * c + lz * s, ly, z - lx * s + lz * c];
    for (const sx of [-0.62, 0.62]) B.add("metal", box, P(sx, 1.25, -0.04), [0, yaw, 0], [0.08, 2.5, 0.08]);
    B.add("domBody", box, P(0, 1.75, 0), [0, yaw, 0], [1.45, 1.85, 0.08]);
    B.add(face, plane, P(0, 1.75, 0.045), [0, yaw, 0], [1.32, 1.72, 1]);
    // small cold-white Dominion status lamp on top of the board
    B.add("domWhite", box, P(0.55, 2.72, 0.0), [0, yaw, 0], [0.12, 0.08, 0.1]);
    solid(x, z, 0.75, 0.12, yaw, "s43poster");
    placed.push({ kind: "eye poster", x, z, path: +pathDist(x, z).toFixed(1) });
  }

  /* ---- unplugged surveillance: Dominion camera box on a pole, cable cut and coiled on the ground ---- */
  function unpluggedCam(x, z, yaw) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const P = (lx, ly, lz) => [x + lx * c + lz * s, ly, z - lx * s + lz * c];
    B.add("metal", cyl, P(0, 1.8, 0), [0, 0, 0], [0.07, 3.6, 0.07]);
    B.add("domBody", box, P(0.18, 3.45, 0.2), [0.25, yaw, 0], [0.34, 0.26, 0.5]);
    B.add("dark", cyl, P(0.18, 3.38, 0.48), [Math.PI / 2 + 0.25, yaw, 0], [0.09, 0.08, 0.09]);
    // cable running down the pole, cut, lying loose and coiled
    B.add("cable", cyl, P(-0.09, 2.2, 0), [0, 0, 0], [0.025, 2.4, 0.025]);
    const coil = new T.TorusGeometry(0.32, 0.035, 6, 18);
    B.add("cable", coil, P(-0.55, 0.04, 0.35), [Math.PI / 2, 0, 0]);
    B.add("cable", coil, P(-0.55, 0.1, 0.35), [Math.PI / 2, 0, 0.3], [0.82, 0.82, 1]);
    B.add("cable", cyl, P(-0.25, 0.04, 0.1), [Math.PI / 2, yaw + 0.7, 0], [0.03, 0.7, 0.03]);
    B.add("dark", cyl, P(-0.02, 0.05, -0.2), [Math.PI / 2, yaw, 0], [0.05, 0.12, 0.05]); // loose plug end
    solid(x, z, 0.12, 0.12, 0, "s43campole");
    placed.push({ kind: "unplugged camera", x, z, path: +pathDist(x, z).toFixed(1) });
  }

  /* ---- sheltered bench: bench under a small cloth canopy with a warm amber lantern ---- */
  function shelteredBench(x, z, yaw) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const P = (lx, ly, lz) => [x + lx * c + lz * s, ly, z - lx * s + lz * c];
    B.add("wood", box, P(0, 0.47, 0.1), [0, yaw, 0], [2.0, 0.1, 0.5]);
    B.add("wood", box, P(0, 0.78, -0.14), [-0.15, yaw, 0], [2.0, 0.42, 0.08]);
    for (const sx of [-0.85, 0.85]) B.add("dark", box, P(sx, 0.21, 0.1), [0, yaw, 0], [0.1, 0.42, 0.44]);
    for (const sx of [-1.35, 1.35]) for (const sz of [-0.6, 0.75]) B.add("woodDark", box, P(sx, 1.3, sz), [0, yaw, 0], [0.1, 2.6, 0.1]);
    // canopy: two sloped cloth panels
    B.add("canopyAmber", box, P(0, 2.72, -0.32), [0.32, yaw, 0], [3.0, 0.06, 0.95]);
    B.add("canopyViolet", box, P(0, 2.72, 0.5), [-0.32, yaw, 0], [3.0, 0.06, 0.85]);
    B.add("woodDark", box, P(0, 2.86, 0.08), [0, yaw, 0], [3.05, 0.08, 0.1]);
    // hanging amber lantern
    B.add("dark", cyl, P(0.9, 2.5, 0.08), [0, 0, 0], [0.015, 0.3, 0.015]);
    B.add("neonAmber", cyl, P(0.9, 2.22, 0.08), [0, 0, 0], [0.13, 0.26, 0.13]);
    solid(x, z, 1.45, 0.8, yaw, "s43bench");
    placed.push({ kind: "sheltered bench", x, z, path: +pathDist(x, z).toFixed(1) });
  }

  /* ---- stacked ration crates ---- */
  function crateStack(x, z, yaw) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const P = (lx, ly, lz) => [x + lx * c + lz * s, ly, z - lx * s + lz * c];
    const crate = (lx, ly, lz, s0, ry, clothTop = false) => {
      B.add("crate", box, P(lx, ly + s0 / 2, lz), [0, yaw + ry, 0], [s0, s0, s0]);
      for (const k of [-0.28, 0.28]) B.add("crateBand", box, P(lx, ly + s0 / 2, lz), [0, yaw + ry, 0], [s0 * 1.02, s0 * 0.12, s0 * 1.02]);
      B.add("crateBand", box, P(lx, ly + s0 * 0.5, lz), [0, yaw + ry, 0], [s0 * 0.12, s0 * 1.02, s0 * 1.02]);
      if (clothTop) B.add("cloth", box, P(lx, ly + s0 + 0.02, lz), [0, yaw + ry + 0.2, 0], [s0 * 0.9, 0.05, s0 * 0.7]);
    };
    crate(-0.45, 0, 0, 0.85, 0.05);
    crate(0.45, 0, 0.05, 0.8, -0.12);
    crate(-0.1, 0, 0.8, 0.7, 0.3);
    crate(-0.4, 0.85, 0.02, 0.72, 0.25, true);
    crate(0.42, 0.8, 0.08, 0.62, -0.3);
    crate(-0.35, 1.57, 0.0, 0.55, -0.1);
    solid(x, z, 1.0, 0.95, yaw, "s43crates");
    placed.push({ kind: "ration crates", x, z, path: +pathDist(x, z).toFixed(1) });
  }

  // placements chosen off the authored paths (path distance >= ~3 m), away from quest targets and residents
  patchedSign(-28.0, -17.0, 0.6, "signA", "neonViolet");
  patchedSign(-37.0, 4.0, -0.3, "signB", "neonAmber");
  patchedSign(35.5, 20.0, -0.9, "signC", "neonCyan");
  posterBoard(-29.0, -25.0, 0.9, "posterV");
  posterBoard(-19.0, -16.0, 2.6, "posterA");
  posterBoard(-22.0, 16.0, 0.2, "posterV");
  unpluggedCam(-38.0, -12.0, 1.2);
  unpluggedCam(-23.5, -32.5, -0.4);
  shelteredBench(7.0, 35.0, 0.0);
  crateStack(-27.0, -18.0, 0.3);
  crateStack(30.5, 33.5, -0.5);
  crateStack(-8.0, 22.0, 0.8);

  const meshes = B.build(mats, group, "dressing:");
  group.userData.placed = placed;
  return { group, placed, meshes: meshes.length };
}
