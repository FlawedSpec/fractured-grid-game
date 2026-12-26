/* Static procedural scenery & cel-shaded 3D anime interiors, batched by material using the Lowline accumulator. */
import { Builder, Frame } from './lowline/geo.js';

let _toonGrad = null;
function toonGrad(T) {
  if (_toonGrad) return _toonGrad;
  const data = new Uint8Array([88, 88, 88, 255, 178, 178, 178, 255, 255, 255, 255, 255]);
  const tex = new T.DataTexture(data, 3, 1, T.RGBAFormat);
  tex.minFilter = T.NearestFilter;
  tex.magFilter = T.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  _toonGrad = tex;
  return tex;
}

let _glowTex = null;
function glowTex(T) {
  if (_glowTex) return _glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.38, 'rgba(255,255,255,0.48)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  _glowTex = new T.CanvasTexture(c);
  return _glowTex;
}

/* Kept for districts.js and dressFacade compatibility */
export function art(T, root, colliders, x = 0, z = 0, dir = -1) {
  const b = new Builder(T), mats = {};
  const grad = toonGrad(T);
  /* Local coordinates: positive v points into the room; preserve world east for u. */
  const frame = (u, v, yaw = 0) => new Frame(x + u, z - dir * v, yaw);
  function mat(c, glow = false, extra = null) {
    const k = c + (glow ? ':g' : ':n') + (extra ? ':' + extra : '');
    if (!mats[k]) {
      if (extra === 'holo') {
        mats[k] = new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.42, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
      } else if (extra === 'glass') {
        mats[k] = new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.72 });
      } else if (glow) {
        mats[k] = new T.MeshToonMaterial({ color: c, emissive: c, emissiveIntensity: 0.62, gradientMap: grad });
      } else {
        mats[k] = new T.MeshToonMaterial({ color: c, emissive: '#3b304d', emissiveIntensity: 0.12, gradientMap: grad });
      }
    }
    return k;
  }
  function box(u, y, v, w, h, d, c, solid = false, glow = false, extra = null) {
    b.box(frame(u, v), -w / 2, w / 2, y - h / 2, y + h / 2, -d / 2, d / 2, mat(c, glow, extra));
    if (solid) colliders.push({ x: x + u, z: z - dir * v, hx: w / 2, hz: d / 2, t: 'art' });
  }
  function rbox(u, y, v, w, h, d, yaw, c, solid = false, glow = false, extra = null) {
    b.box(frame(u, v, yaw), -w / 2, w / 2, y - h / 2, y + h / 2, -d / 2, d / 2, mat(c, glow, extra));
    if (solid) {
      const r = Math.max(w, d) * 0.46;
      colliders.push({ x: x + u, z: z - dir * v, hx: r, hz: r, t: 'art' });
    }
  }
  function cyl(u, y, v, r, h, c, glow = false, rTop = r, seg = 12, extra = null) {
    b.cyl(frame(u, v), 0, 0, r, rTop, y - h / 2, y + h / 2, mat(c, glow, extra), seg);
  }
  function sign(u, y, v, w, h, title, accent, face = dir) {
    const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 128;
    const g = canvas.getContext('2d');
    g.fillStyle = '#211b30'; g.fillRect(0, 0, 512, 128);
    g.strokeStyle = accent; g.lineWidth = 6; g.strokeRect(8, 8, 496, 112);
    g.fillStyle = accent; g.font = 'bold 36px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(title, 256, 64, 460);
    const map = new T.CanvasTexture(canvas); map.colorSpace = T.SRGBColorSpace;
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map }));
    mesh.position.set(x + u, y, z - dir * v);
    mesh.rotation.y = face === 1 ? 0 : Math.PI;
    root.add(mesh);
  }
  function canvasPanel(u, y, v, w, h, cw, ch, drawFn, face = dir, rotX = 0) {
    const canvas = document.createElement('canvas'); canvas.width = cw; canvas.height = ch;
    const g = canvas.getContext('2d');
    drawFn(g, cw, ch);
    const map = new T.CanvasTexture(canvas); map.colorSpace = T.SRGBColorSpace;
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, side: T.DoubleSide }));
    mesh.position.set(x + u, y, z - dir * v);
    if (rotX) mesh.rotation.x = rotX;
    else if (face === 'right') mesh.rotation.y = -Math.PI / 2;
    else if (face === 'left') mesh.rotation.y = Math.PI / 2;
    else mesh.rotation.y = face === 1 ? 0 : Math.PI;
    root.add(mesh);
  }
  function pool(u, v, radius, color, opacity = 0.24, y = 0.028) {
    const m = new T.Mesh(
      new T.PlaneGeometry(radius * 2, radius * 2),
      new T.MeshBasicMaterial({ map: glowTex(T), color, transparent: true, opacity, blending: T.AdditiveBlending, depthWrite: false })
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(x + u, y, z - dir * v);
    root.add(m);
  }
  function lamp(u, v, y, c, ceilY = 3.36) {
    const cordH = Math.max(0.18, ceilY - (y + 0.22));
    cyl(u, y + 0.22 + cordH / 2, v, 0.022, cordH, '#3f3042', false, 0.022, 8);
    cyl(u, y, v, 0.21, 0.36, c, true, 0.17, 12);
    for (const dy of [-0.19, 0.19]) cyl(u, y + dy, v, 0.19, 0.045, '#523b4c', false, 0.19, 12);
    cyl(u, y - 0.28, v, 0.025, 0.14, '#c46a55', false, 0.015, 6);
  }
  return { box, rbox, cyl, sign, canvasPanel, pool, lamp, finish: () => b.build(mats, root) };
}

export function dressRoom(T, root, walls, id, x, z, dir, w, d) {
  const { box: B, rbox: RB, cyl: C, canvasPanel: CP, pool: PL, lamp: L, finish } = art(T, root, walls, x, z, dir);
  const H = 3.45;
  const hw = w / 2;

  /* Theme palettes per interior */
  const pal = {
    tea: {
      floor: '#5c3f30', wall: '#4b3640', wainscot: '#382528', ceil: '#2e2028',
      wood: '#8f5e42', trim: '#c79668', accent: '#f7c272', accent2: '#e8765c',
      dark: '#2a1f2d', hemiSky: '#ffdfb8', hemiGnd: '#5e3c4c', hemiI: 1.2, ptI: 3.1,
    },
    shelter: {
      floor: '#4d3f47', wall: '#3e3346', wainscot: '#2e2536', ceil: '#262030',
      wood: '#8a624b', trim: '#bfa07e', accent: '#f2b872', accent2: '#7eb8e8',
      dark: '#2a2436', hemiSky: '#f5d9bc', hemiGnd: '#473c5e', hemiI: 1.15, ptI: 3.0,
    },
    safehouse: {
      floor: '#2b2740', wall: '#231e36', wainscot: '#1a162b', ceil: '#161224',
      wood: '#454863', trim: '#7082a3', accent: '#48e8ec', accent2: '#c57bff',
      dark: '#1c182c', hemiSky: '#9ed8f2', hemiGnd: '#382654', hemiI: 1.15, ptI: 3.2,
    },
    relay: {
      floor: '#322e42', wall: '#2a263a', wainscot: '#201c2e', ceil: '#1a1726',
      wood: '#4f4a63', trim: '#8c7e96', accent: '#ffb65c', accent2: '#5ed9cf',
      dark: '#1e1b2c', hemiSky: '#ffd9a8', hemiGnd: '#3a3052', hemiI: 1.15, ptI: 3.3,
    },
    transit: {
      floor: '#2d3948', wall: '#253142', wainscot: '#1c2636', ceil: '#182130',
      wood: '#465a70', trim: '#7aa4bf', accent: '#48e8ec', accent2: '#57e3a8',
      dark: '#1a2330', hemiSky: '#b6f0f5', hemiGnd: '#2c3d59', hemiI: 1.2, ptI: 3.2,
    },
  }[id] || {
    floor: '#47374f', wall: '#30233e', wainscot: '#251c30', ceil: '#1d1628',
    wood: '#6b5570', trim: '#9c86a6', accent: '#e8b477', accent2: '#78bfc7',
    dark: '#251e33', hemiSky: '#ffe0c4', hemiGnd: '#554080', hemiI: 1.1, ptI: 2.8,
  };

  /* ---------- Merged architectural shell (floor, 4 walls, ceiling, doorway, trim, rafters) ---------- */
  const center = d / 2;
  // Floor slab
  B(0, -0.12, center, w + 0.2, 0.24, d + 0.2, pal.floor);
  // 4 outer walls + colliders (matching original room bounds)
  const addWall = (u, v, ww, dd) => {
    B(u, H / 2, v, ww, H, dd, pal.wall);
    walls.push({ x: x + u, z: z - dir * v, hx: ww / 2, hz: dd / 2 });
  };
  addWall(-hw, center, 0.22, d);
  addWall(hw, center, 0.22, d);
  addWall(0, 0, w, 0.22);
  addWall(0, d, w, 0.22);
  // Ceiling slab (leaves skylight opening in Shelter via glowing recessed panel below it)
  B(0, H + 0.08, center, w + 0.2, 0.16, d + 0.2, pal.ceil);

  // Wainscoting + baseboard + crown molding along left, right, and back walls
  for (const s of [-1, 1]) {
    const wu = s * (hw - 0.14);
    B(wu, 0.48, center, 0.07, 0.96, d - 0.24, pal.wainscot);
    B(wu, 0.98, center, 0.1, 0.07, d - 0.24, pal.trim);
    B(wu, 0.09, center, 0.1, 0.18, d - 0.24, pal.trim);
    B(wu, H - 0.14, center, 0.12, 0.14, d - 0.24, pal.trim);
    for (let v = 1.1; v < d - 0.4; v += 1.9) {
      B(wu, H / 2, v, 0.12, H - 0.1, 0.12, pal.wood);
    }
  }
  B(0, 0.48, d - 0.14, w - 0.24, 0.96, 0.07, pal.wainscot);
  B(0, 0.98, d - 0.14, w - 0.24, 0.07, 0.1, pal.trim);
  B(0, 0.09, d - 0.14, w - 0.24, 0.18, 0.1, pal.trim);
  B(0, H - 0.14, d - 0.14, w - 0.24, 0.14, 0.12, pal.trim);

  // Exposed ceiling rafters / structural beams
  for (let v = 1.2; v < d - 0.5; v += 1.8) {
    B(0, H - 0.08, v, w - 0.28, 0.16, 0.14, pal.wood);
  }

  // Interior exit doorway frame (on v = 0.15 wall)
  B(0, 1.15, 0.14, 1.56, 2.3, 0.1, pal.dark);
  for (const s of [-0.82, 0.82]) B(s, 1.18, 0.17, 0.14, 2.36, 0.14, pal.trim);
  B(0, 2.4, 0.17, 1.9, 0.15, 0.18, pal.accent, false, true);

  let pu = 2.25, pv = d - 1.0;
  const lightSpec = {
    hemiSky: pal.hemiSky,
    hemiGnd: pal.hemiGnd,
    hemiI: pal.hemiI,
    pts: [],
  };

  /* =========================================================================
     1. TEA HOUSE (6x6) — warm hanging paper lanterns, cedar counter + steaming
        teapot/cups, low chabudai tables & zabuton cushions, backlit shoji
        screens, framed kakejiku wall scroll & menu board.
     ========================================================================= */
  if (id === 'tea') {
    // Plank floor lines
    for (let v = 0.6; v < d - 1.4; v += 0.55) B(0, 0.008, v, w - 0.4, 0.014, 0.025, pal.wainscot);
    // Raised tatami platform at the back
    B(0, 0.05, 5.15, w - 0.4, 0.1, 1.45, '#b6a87c');
    B(0, 0.105, 4.44, w - 0.4, 0.03, 0.09, '#3e2d38');
    for (const u of [-1.45, 0, 1.45]) B(u, 0.103, 5.15, 0.05, 0.018, 1.45, '#3e2d38');
    // Warm woven runner down center
    B(0, 0.016, 2.55, 1.55, 0.02, 3.6, '#874b46');
    for (const u of [-0.74, 0.74]) B(u, 0.028, 2.55, 0.04, 0.01, 3.6, pal.accent);

    // Backlit shoji-style glowing screens along left wall & back-left/right
    for (const v of [1.85, 3.75]) {
      B(-hw + 0.16, 1.88, v, 0.04, 1.55, 1.36, '#ffe5b0', false, true);
      for (const dv of [-0.68, -0.23, 0.23, 0.68]) B(-hw + 0.19, 1.88, v + dv, 0.03, 1.58, 0.045, pal.wainscot);
      for (const dy of [-0.76, -0.25, 0.25, 0.76]) B(-hw + 0.19, 1.88 + dy, v, 0.03, 0.045, 1.38, pal.wainscot);
    }
    for (const u of [-1.95, 1.95]) {
      B(u, 1.95, d - 0.16, 1.35, 1.45, 0.04, '#ffe2aa', false, true);
      for (const du of [-0.66, -0.22, 0.22, 0.66]) B(u + du, 1.95, d - 0.19, 0.04, 1.48, 0.03, pal.wainscot);
      for (const dy of [-0.71, -0.24, 0.24, 0.71]) B(u, 1.95 + dy, d - 0.19, 1.36, 0.04, 0.03, pal.wainscot);
    }

    // 4 warm hanging paper/neon lanterns + soft warm floor pools
    L(-1.35, 2.0, 2.36, '#ffcf80', H);
    L(1.35, 2.0, 2.36, '#ff9a73', H);
    L(-1.25, 4.15, 2.34, '#ff9a73', H);
    L(1.25, 4.15, 2.34, '#ffcf80', H);
    PL(-1.35, 2.0, 1.6, '#ffc875', 0.26);
    PL(1.35, 2.0, 1.6, '#ff9c6e', 0.24);
    PL(0, 4.2, 2.1, '#ffd48a', 0.28);
    lightSpec.pts.push(
      { pos: [x - 1.1, 2.35, z - dir * 2.2], color: '#ffca7a', intensity: 3.1 },
      { pos: [x + 1.1, 2.35, z - dir * 4.3], color: '#ffa474', intensity: 2.9 },
    );

    // Wooden counter (right side) + steaming teapot, cups, canisters, stools
    B(2.18, 0.45, 2.65, 0.72, 0.9, 2.45, pal.wood, true);
    B(2.12, 0.93, 2.65, 0.88, 0.08, 2.56, pal.trim);
    // Warm recessed under-counter glow strip
    B(1.78, 0.84, 2.65, 0.04, 0.04, 2.3, pal.accent, false, true);
    // Steaming ceramic teapot on counter
    C(2.05, 1.09, 2.35, 0.14, 0.18, '#d96b52', false, 0.11, 12);
    C(2.05, 1.2, 2.35, 0.08, 0.05, '#f0d8b8', false, 0.05, 10);
    B(1.9, 1.1, 2.35, 0.12, 0.04, 0.04, '#d96b52'); // spout
    // Soft steam wisps rising above teapot
    C(2.04, 1.38, 2.35, 0.045, 0.22, '#fff5e6', false, 0.09, 8, 'holo');
    C(2.08, 1.56, 2.38, 0.06, 0.18, '#fff5e6', false, 0.11, 8, 'holo');
    // Ceramic teacups & tea canisters along counter
    for (const v of [1.8, 2.02, 2.75, 2.98, 3.25]) {
      C(2.05, 1.02, v, 0.055, 0.09, '#e6d3b8', false, 0.065, 10);
    }
    // Back-counter wall shelf with tea jars
    B(2.72, 1.65, 2.65, 0.28, 0.06, 2.2, pal.trim);
    for (let i = 0; i < 5; i++) {
      const sv = 1.85 + i * 0.4;
      C(2.72, 1.81, sv, 0.09, 0.24, i % 2 ? '#c4745a' : '#6c8f7a', false, 0.08, 10);
      C(2.72, 1.95, sv, 0.07, 0.05, pal.trim, false, 0.07, 10);
    }
    // 3 wooden counter stools
    for (const v of [1.85, 2.65, 3.45]) {
      C(1.42, 0.3, v, 0.04, 0.56, pal.dark, false, 0.04, 8);
      C(1.42, 0.59, v, 0.19, 0.06, pal.wood, false, 0.19, 10);
      C(1.42, 0.63, v, 0.16, 0.04, '#a64d4d', false, 0.16, 10);
    }

    // Two low chabudai tea tables + zabuton cushions (left side)
    for (const v of [1.85, 3.55]) {
      B(-2.05, 0.34, v, 0.92, 0.08, 0.72, pal.wood, true);
      for (const du of [-0.36, 0.36]) for (const dv of [-0.26, 0.26]) B(-2.05 + du, 0.16, v + dv, 0.07, 0.32, 0.07, pal.wainscot);
      // Mini tea tray + 2 cups
      B(-2.05, 0.4, v, 0.42, 0.03, 0.28, pal.dark);
      C(-2.14, 0.45, v, 0.045, 0.07, '#e8d6bc', false, 0.05, 8);
      C(-1.95, 0.45, v, 0.045, 0.07, '#e8d6bc', false, 0.05, 8);
      // Plump zabuton floor cushions
      B(-1.28, 0.07, v, 0.54, 0.12, 0.54, v < 2.5 ? '#a84b4b' : '#4a5d82');
      B(-1.28, 0.135, v, 0.44, 0.03, 0.44, pal.accent);
    }

    // Inspect node: glowing brass tea urn & ledger on back-right tatami stand
    pu = 2.15; pv = 5.05;
    B(pu, 0.42, pv, 0.78, 0.76, 0.78, pal.wood, true);
    B(pu, 0.83, pv, 0.86, 0.07, 0.86, pal.trim);
    C(pu, 1.08, pv, 0.22, 0.42, pal.accent, true, 0.18, 12);
    C(pu, 1.33, pv, 0.1, 0.09, pal.dark, false, 0.06, 10);

    // Hero kakejiku hanging scroll on back center wall
    B(0, 1.88, d - 0.17, 1.34, 1.62, 0.05, pal.wainscot);
    C(0, 2.68, d - 0.19, 0.035, 1.44, pal.trim, false, 0.035, 8);
    CP(0, 1.88, d - 0.21, 1.2, 1.46, 256, 320, (g, cw, ch) => {
      const bg = g.createLinearGradient(0, 0, 0, ch);
      bg.addColorStop(0, '#f3e5c8'); bg.addColorStop(1, '#dfc99e');
      g.fillStyle = bg; g.fillRect(0, 0, cw, ch);
      g.strokeStyle = '#7a4b38'; g.lineWidth = 8; g.strokeRect(8, 8, cw - 16, ch - 16);
      // Stylized moon & anime mountain silhouettes
      g.fillStyle = '#e8905e'; g.beginPath(); g.arc(178, 92, 34, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#47364d';
      g.beginPath(); g.moveTo(16, 250); g.lineTo(86, 148); g.lineTo(156, 250); g.closePath(); g.fill();
      g.fillStyle = '#2f2238';
      g.beginPath(); g.moveTo(92, 250); g.lineTo(176, 130); g.lineTo(240, 250); g.closePath(); g.fill();
      g.fillStyle = '#8f3932'; g.fillRect(28, 34, 34, 34);
      g.fillStyle = '#f3e5c8'; g.font = 'bold 20px sans-serif'; g.textAlign = 'center'; g.fillText('茶', 45, 58);
      g.fillStyle = '#3b2833'; g.font = 'bold 24px sans-serif'; g.fillText('LOWLINE TEA', cw / 2, 286);
    }, dir);

    // Menu board on right wall above counter
    CP(hw - 0.21, 2.32, 2.65, 1.5, 0.68, 384, 176, (g, cw, ch) => {
      g.fillStyle = '#241a26'; g.fillRect(0, 0, cw, ch);
      g.strokeStyle = '#f7c272'; g.lineWidth = 6; g.strokeRect(6, 6, cw - 12, ch - 12);
      g.fillStyle = '#f7c272'; g.font = 'bold 28px sans-serif'; g.textAlign = 'center'; g.fillText('HOUSE BREWS', cw / 2, 46);
      g.fillStyle = '#f5e8d5'; g.font = '600 20px sans-serif';
      g.fillText('AMBER OOLONG · ROASTED MATCHA', cw / 2, 94);
      g.fillText('GINGER STEAM · LANTERN BUNS', cw / 2, 134);
    }, 'right');

  /* =========================================================================
     2. SHELTER (6x7) — cozy lived-in refuge: bunks/cots & folded blankets,
        glowing supply shelves & med crate, warm floor rug, workbench lamp,
        rain-lit skylight, noticeboard. NPCs at (-1.0, 5.1) & (+1.0, 5.3) clear!
     ========================================================================= */
  } else if (id === 'shelter') {
    // Cozy woven floor rug in the center
    B(0, 0.018, 3.1, 2.1, 0.024, 3.1, '#8c4b45');
    B(0, 0.025, 3.1, 1.72, 0.016, 2.7, '#b57b52');
    B(0, 0.03, 3.1, 1.15, 0.012, 2.1, '#4a546e');
    for (const v of [1.52, 4.68]) B(0, 0.016, v, 2.1, 0.014, 0.12, '#d8c3a5');

    // Rain-lit skylight in the ceiling (cool blue rain contrast vs warm lamps!)
    B(0, H - 0.06, 3.4, 2.1, 0.12, 1.7, pal.dark);
    B(0, H - 0.1, 3.4, 1.86, 0.04, 1.46, '#7ec0f0', false, true);
    for (const du of [-0.46, 0.46]) B(du, H - 0.12, 3.4, 0.06, 0.05, 1.5, pal.dark);
    B(0, H - 0.12, 3.4, 1.9, 0.05, 0.06, pal.dark);
    PL(0, 3.4, 1.85, '#7ec0f0', 0.16);

    // Warm hanging lanterns at front & back
    L(-1.15, 2.0, 2.55, '#ffca78', H);
    L(1.15, 4.6, 2.55, '#ffb86c', H);
    PL(-1.15, 2.0, 1.5, '#ffca78', 0.22);
    PL(1.6, 4.2, 1.8, '#ffb86c', 0.28);
    lightSpec.pts.push(
      { pos: [x - 1.0, 2.4, z - dir * 2.1], color: '#ffc878', intensity: 2.9 },
      { pos: [x + 1.3, 2.2, z - dir * 4.4], color: '#ffb066', intensity: 3.0 },
    );

    // Two cozy bunks/cots & folded blankets along left wall
    for (const [v, bCol] of [[1.65, '#687d6d'], [3.75, '#9e5d56']]) {
      B(-2.22, 0.24, v, 1.02, 0.34, 1.76, pal.wood, true);
      for (const du of [-0.44, 0.44]) for (const dv of [-0.8, 0.8]) B(-2.22 + du, 0.44, v + dv, 0.08, 0.72, 0.08, pal.wainscot);
      B(-2.22, 0.46, v, 0.94, 0.16, 1.66, '#ccbca4'); // mattress
      B(-2.22, 0.58, v + 0.56, 0.78, 0.14, 0.36, '#e6d8be'); // pillow
      B(-2.22, 0.56, v - 0.18, 0.96, 0.09, 1.06, bCol); // draped blanket
      // Folded spare blanket stacked at the foot
      B(-2.22, 0.65, v - 0.62, 0.76, 0.1, 0.32, '#c99b66');
    }

    // Glowing supply shelves & med crate (right wall, front)
    B(2.38, 1.05, 2.0, 0.62, 2.05, 1.55, pal.dark, true);
    for (const y of [0.35, 0.9, 1.45, 1.98]) B(2.38, y, 2.0, 0.66, 0.06, 1.58, pal.trim);
    // Supply canisters & rolled blankets on shelves
    for (const [sv, c] of [[1.55, '#c98e5b'], [1.95, '#6f8f7b'], [2.35, '#d4b483']]) {
      B(2.32, 1.08, sv, 0.34, 0.28, 0.28, c);
      C(2.32, 1.62, sv, 0.11, 0.28, '#88b4cc', false, 0.1, 8);
    }
    // Warm LED shelf strip
    B(2.06, 1.42, 2.0, 0.03, 0.03, 1.45, pal.accent, false, true);
    // Crisp white & coral med crate with glowing medical cross beside shelf
    B(2.26, 0.24, 3.12, 0.58, 0.44, 0.48, '#e8e4ee', true);
    B(2.26, 0.48, 3.12, 0.62, 0.06, 0.52, '#d95b6a');
    B(1.96, 0.25, 3.12, 0.03, 0.2, 0.07, '#ff5c72', false, true);
    B(1.96, 0.25, 3.12, 0.03, 0.07, 0.2, '#ff5c72', false, true);

    // Workbench + warm gooseneck lamp + radio + glowing hearth heater (inspect prop at right-mid)
    pu = 2.22; pv = 4.25;
    B(pu, 0.42, pv, 0.78, 0.82, 1.35, pal.wood, true);
    B(pu, 0.85, pv, 0.86, 0.08, 1.42, pal.trim);
    // Warm desk lamp
    C(pu + 0.12, 0.92, pv - 0.38, 0.1, 0.05, pal.dark, false, 0.09, 10);
    C(pu + 0.12, 1.18, pv - 0.38, 0.025, 0.48, pal.trim, false, 0.025, 8);
    C(pu - 0.02, 1.36, pv - 0.38, 0.14, 0.14, '#ffd080', true, 0.07, 10);
    // Radio & tool kit on workbench
    B(pu, 0.99, pv + 0.22, 0.34, 0.2, 0.42, pal.dark);
    B(pu - 0.18, 1.0, pv + 0.22, 0.03, 0.09, 0.26, '#7ce0c3', false, true);
    // Small warm stove/heater at back-left corner (clear of shelter_keeper at u=-1.0, v=5.1)
    C(-2.3, 0.45, 5.95, 0.3, 0.85, pal.dark, false, 0.28, 10);
    C(-2.3, 0.48, 5.95, 0.31, 0.18, '#ff944d', true, 0.31, 10);
    C(-2.3, 2.05, 5.95, 0.09, 2.6, '#3b3248', false, 0.09, 8);

    // Back-wall community noticeboard (clear of both shelter NPCs)
    B(0, 1.82, d - 0.16, 2.3, 1.08, 0.06, pal.wood);
    CP(0, 1.82, d - 0.2, 2.16, 0.94, 448, 208, (g, cw, ch) => {
      g.fillStyle = '#2a2736'; g.fillRect(0, 0, cw, ch);
      g.strokeStyle = '#bfa07e'; g.lineWidth = 6; g.strokeRect(4, 4, cw - 8, ch - 8);
      g.fillStyle = '#f2b872'; g.font = 'bold 28px sans-serif'; g.textAlign = 'center'; g.fillText('LOWLINE REFUGE · NO SCANNERS', cw / 2, 44);
      // Pinned paper notes
      const notes = [[34, 68, 92, 66, '#f2e4c4'], [148, 76, 118, 74, '#cfe6f5'], [290, 68, 116, 78, '#f5d2c6']];
      for (const [nx, ny, nw, nh, nc] of notes) {
        g.fillStyle = nc; g.fillRect(nx, ny, nw, nh);
        g.fillStyle = '#4a3d4f'; g.fillRect(nx + 10, ny + 16, nw - 20, 6); g.fillRect(nx + 10, ny + 30, nw - 32, 6); g.fillRect(nx + 10, ny + 44, nw - 26, 6);
        g.fillStyle = '#d95b6a'; g.beginPath(); g.arc(nx + nw / 2, ny + 6, 5, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = '#d9d0e8'; g.font = '600 18px sans-serif'; g.fillText('FRESH WATER · DRY BLANKETS · OPEN DOOR', cw / 2, 184);
    }, dir);

  /* =========================================================================
     3. CIPHER'S SAFEHOUSE (6x8) — glowing holographic Grid map table in the
        center, server/data racks with blinking-style status strips, pinned
        clue/signal wall board, crates & folding chairs. Scribe at (+0.6, 6.4) clear!
     ========================================================================= */
  } else if (id === 'safehouse') {
    // Recessed glowing floor cable conduits radiating from center holo-table
    for (const u of [-1.2, 1.2]) B(u, 0.015, 4.5, 0.06, 0.018, 4.8, pal.accent, false, true);
    B(0, 0.015, 4.5, 4.4, 0.018, 0.06, pal.accent2, false, true);
    // Overhead cool cyber ceiling light strips
    for (const u of [-1.5, 1.5]) B(u, H - 0.14, 4.0, 0.12, 0.06, 5.4, pal.accent, false, true);

    PL(0, 4.45, 2.3, '#48e8ec', 0.3);
    PL(-2.2, 2.8, 1.4, '#c57bff', 0.2);
    PL(2.2, 3.8, 1.5, '#48e8ec', 0.22);
    lightSpec.pts.push(
      { pos: [x, 2.25, z - dir * 4.45], color: '#5ceeff', intensity: 3.4 },
      { pos: [x - 1.4, 2.3, z - dir * 2.4], color: '#c57bff', intensity: 2.6 },
    );

    // CENTERPIECE: Glowing Holographic Grid Map Table at (u = 0, v = 4.45) — clear of spawn (0, 2.4) & Scribe (+0.6, 6.4)
    B(0, 0.42, 4.45, 1.45, 0.78, 1.05, pal.dark, true);
    B(0, 0.84, 4.45, 1.66, 0.09, 1.24, pal.wood);
    B(0, 0.895, 4.45, 1.48, 0.03, 1.06, '#2cd8eb', false, true);
    // Floating 3D holographic city blocks & grid rings hovering above table
    const holoTowers = [
      [-0.44, 0.24, -0.22, 0.16, 0.42, 0.16, '#48e8ec'],
      [-0.18, 0.32, 0.14, 0.18, 0.58, 0.18, '#c57bff'],
      [0.06, 0.42, -0.05, 0.22, 0.76, 0.22, '#48e8ec'],
      [0.34, 0.26, 0.18, 0.16, 0.46, 0.16, '#48e8ec'],
      [0.45, 0.18, -0.24, 0.14, 0.32, 0.14, '#c57bff'],
      [-0.42, 0.15, 0.24, 0.15, 0.26, 0.15, '#48e8ec'],
    ];
    for (const [hu, hy, hv, hw2, hh2, hd2, hc] of holoTowers) {
      B(hu, 0.94 + hy, 4.45 + hv, hw2, hh2, hd2, hc, false, false, 'holo');
    }
    C(0, 1.28, 4.45, 0.62, 0.02, '#48e8ec', false, 0.62, 20, 'holo');
    C(0, 1.52, 4.45, 0.42, 0.02, '#c57bff', false, 0.42, 16, 'holo');

    // Server / data racks along left wall & front-right wall with glowing status strips
    for (const [su, sv] of [[-2.42, 1.85], [-2.42, 3.65], [-2.42, 5.45], [2.42, 1.85]]) {
      B(su, 1.15, sv, 0.68, 2.25, 1.28, pal.dark, true);
      B(su, 2.3, sv, 0.72, 0.08, 1.32, pal.trim);
      const faceU = su < 0 ? su + 0.35 : su - 0.35;
      for (let i = 0; i < 6; i++) {
        const y = 0.42 + i * 0.32;
        B(faceU, y, sv, 0.03, 0.18, 1.08, pal.wood);
        B(faceU + (su < 0 ? 0.02 : -0.02), y + 0.03, sv - 0.24, 0.02, 0.04, 0.42, i % 3 === 0 ? pal.accent2 : pal.accent, false, true);
        B(faceU + (su < 0 ? 0.02 : -0.02), y - 0.04, sv + 0.28, 0.02, 0.04, 0.18, i % 2 ? '#ffd166' : pal.accent, false, true);
      }
      // Overhead conduit curving up from rack
      B(su, 2.82, sv, 0.12, 1.05, 0.16, pal.wood);
    }

    // Tactical crates & folding chairs
    RB(-1.35, 0.24, 6.55, 0.64, 0.46, 0.56, 0.25, pal.wood, true);
    RB(-1.32, 0.64, 6.52, 0.46, 0.34, 0.42, -0.18, pal.trim);
    // Two folding chairs angled near the holo-table
    for (const [cu, cv, cyaw] of [[-1.15, 3.65, 0.55], [1.18, 5.25, -2.5]]) {
      RB(cu, 0.24, cv, 0.44, 0.44, 0.06, cyaw, pal.dark);
      RB(cu, 0.45, cv, 0.46, 0.06, 0.44, cyaw, pal.trim);
      RB(cu, 0.72, cv - 0.18 * Math.cos(cyaw), 0.44, 0.48, 0.06, cyaw, pal.wood);
    }

    // Cipher's inspect desk + dual monitors (right-mid)
    pu = 2.32; pv = 3.9;
    B(pu, 0.42, pv, 0.76, 0.82, 1.65, pal.wood, true);
    B(pu, 0.86, pv, 0.84, 0.07, 1.72, pal.trim);
    for (const dv of [-0.36, 0.36]) {
      B(pu + 0.14, 1.18, pv + dv, 0.08, 0.46, 0.64, pal.dark);
      B(pu + 0.09, 1.18, pv + dv, 0.03, 0.36, 0.54, dv < 0 ? pal.accent : pal.accent2, false, true);
    }

    // Wide pinned clue / signal wall board on back wall
    B(0, 1.82, d - 0.16, 3.6, 1.36, 0.06, pal.trim);
    CP(0, 1.82, d - 0.2, 3.46, 1.24, 512, 224, (g, cw, ch) => {
      g.fillStyle = '#181429'; g.fillRect(0, 0, cw, ch);
      // Grid lines
      g.strokeStyle = 'rgba(72,232,236,0.16)'; g.lineWidth = 1;
      for (let gx = 0; gx < cw; gx += 32) { g.beginPath(); g.moveTo(gx, 0); g.lineTo(gx, ch); g.stroke(); }
      for (let gy = 0; gy < ch; gy += 32) { g.beginPath(); g.moveTo(0, gy); g.lineTo(cw, gy); g.stroke(); }
      // Red & cyan evidence threads linking clue cards
      const pts = [[88, 92], [204, 68], [268, 150], [386, 86], [438, 156]];
      g.strokeStyle = '#ff4f8b'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(88, 92); g.lineTo(204, 68); g.lineTo(386, 86); g.lineTo(438, 156); g.stroke();
      g.strokeStyle = '#48e8ec'; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(88, 92); g.lineTo(268, 150); g.lineTo(386, 86); g.stroke();
      // Clue cards & signal waveform
      for (const [px, py] of pts) {
        g.fillStyle = '#2a2346'; g.fillRect(px - 34, py - 24, 68, 48);
        g.strokeStyle = '#48e8ec'; g.lineWidth = 2; g.strokeRect(px - 34, py - 24, 68, 48);
        g.fillStyle = '#ff4f8b'; g.beginPath(); g.arc(px, py - 18, 4, 0, Math.PI * 2); g.fill();
      }
      g.strokeStyle = '#c57bff'; g.lineWidth = 3; g.beginPath();
      for (let i = 0; i < 40; i++) {
        const sx = 32 + i * 11, sy = 192 + Math.sin(i * 0.7) * 14 * Math.cos(i * 0.25);
        if (i === 0) g.moveTo(sx, sy); else g.lineTo(sx, sy);
      }
      g.stroke();
      g.fillStyle = '#48e8ec'; g.font = 'bold 20px sans-serif'; g.textAlign = 'left'; g.fillText('SIGNAL BOARD // FRACTURED GRID', 18, 28);
    }, dir);

  /* =========================================================================
     4. RELAY ANNEX (6x8) — humming amber-lit relay coils, curved/angled
        console banks with diagnostic waveforms, overhead cable conduits,
        insulated floor grating.
     ========================================================================= */
  } else if (id === 'relay') {
    // Insulated floor grating + glowing amber under-floor busbars
    for (let v = 0.8; v < d - 0.6; v += 0.65) B(0, 0.012, v, w - 0.5, 0.02, 0.14, pal.dark);
    for (const u of [-1.15, 0, 1.15]) B(u, 0.008, center, 0.09, 0.016, d - 0.9, '#ffb65c', false, true);

    // Overhead heavy cable conduits & ceiling amber signal bus
    for (const u of [-1.85, 0, 1.85]) {
      B(u, H - 0.22, center, 0.16, 0.12, d - 0.5, pal.dark);
      B(u, H - 0.29, center, 0.05, 0.04, d - 0.7, u === 0 ? pal.accent2 : pal.accent, false, true);
    }

    PL(-1.95, 3.6, 2.0, '#ffb65c', 0.26);
    PL(1.95, 3.6, 2.0, '#ffb65c', 0.26);
    PL(0, 6.4, 2.1, '#5ed9cf', 0.24);
    lightSpec.pts.push(
      { pos: [x - 1.2, 2.3, z - dir * 3.5], color: '#ffb85c', intensity: 3.3 },
      { pos: [x + 1.2, 2.3, z - dir * 5.8], color: '#6be3d8', intensity: 2.9 },
    );

    // 4 tall humming amber-lit relay coils (2 left, 2 right)
    for (const [cu, cv] of [[-2.2, 1.95], [-2.2, 4.75], [2.2, 1.95], [2.2, 5.2]]) {
      B(cu, 0.14, cv, 0.84, 0.28, 0.84, pal.dark, true);
      C(cu, 1.32, cv, 0.22, 2.1, '#ffb65c', true, 0.22, 12);
      for (let y = 0.52; y <= 2.15; y += 0.32) {
        C(cu, y, cv, 0.34, 0.09, pal.dark, false, 0.34, 12);
      }
      C(cu, 2.48, cv, 0.3, 0.22, pal.trim, false, 0.18, 12);
      // Vertical conduit connecting coil top to overhead tray
      C(cu, 2.95, cv, 0.07, 0.85, pal.wood, false, 0.07, 8);
    }

    // Curved / angled console bank at the back bay with diagnostic waveforms
    B(0, 0.48, 6.85, 2.3, 0.92, 0.72, pal.dark, true);
    B(0, 0.96, 6.85, 2.42, 0.08, 0.8, pal.trim);
    RB(-1.55, 0.48, 6.52, 1.05, 0.92, 0.68, 0.38, pal.dark, true);
    RB(1.55, 0.48, 6.52, 1.05, 0.92, 0.68, -0.38, pal.dark, true);
    B(0, 1.02, 6.72, 1.85, 0.04, 0.38, pal.accent, false, true);

    // Inspect terminal (right-mid, between the two right coils)
    pu = 2.32; pv = 3.6;
    B(pu, 0.46, pv, 0.74, 0.9, 1.1, pal.wood, true);
    B(pu, 0.94, pv, 0.82, 0.07, 1.16, pal.trim);
    B(pu + 0.12, 1.24, pv, 0.09, 0.46, 0.76, pal.dark);
    B(pu + 0.06, 1.24, pv, 0.03, 0.36, 0.64, pal.accent2, false, true);

    // Hero diagnostic waveform display ("LISTENING WALL") on back wall
    B(0, 1.86, d - 0.16, 3.8, 1.32, 0.06, pal.trim);
    CP(0, 1.86, d - 0.2, 3.66, 1.18, 512, 192, (g, cw, ch) => {
      g.fillStyle = '#171524'; g.fillRect(0, 0, cw, ch);
      g.strokeStyle = 'rgba(255,182,92,0.18)'; g.lineWidth = 1;
      for (let gx = 0; gx < cw; gx += 32) { g.beginPath(); g.moveTo(gx, 0); g.lineTo(gx, ch); g.stroke(); }
      for (let gy = 0; gy < ch; gy += 32) { g.beginPath(); g.moveTo(0, gy); g.lineTo(cw, gy); g.stroke(); }
      // Amber & teal diagnostic waveforms
      g.strokeStyle = '#ffb65c'; g.lineWidth = 3.5; g.beginPath();
      for (let i = 0; i < 64; i++) {
        const sx = 18 + i * 7.4, sy = 84 + Math.sin(i * 0.45) * 24 + Math.cos(i * 1.1) * 10;
        if (i === 0) g.moveTo(sx, sy); else g.lineTo(sx, sy);
      }
      g.stroke();
      g.strokeStyle = '#5ed9cf'; g.lineWidth = 2.5; g.beginPath();
      for (let i = 0; i < 64; i++) {
        const sx = 18 + i * 7.4, sy = 142 + Math.sin(i * 0.8 + 1.2) * 16;
        if (i === 0) g.moveTo(sx, sy); else g.lineTo(sx, sy);
      }
      g.stroke();
      // Spectrum bars on right
      for (let b = 0; b < 8; b++) {
        const bh = 22 + ((b * 19) % 58);
        g.fillStyle = b % 2 ? '#ffb65c' : '#5ed9cf';
        g.fillRect(390 + b * 13, 174 - bh, 9, bh);
      }
      g.fillStyle = '#ffb65c'; g.font = 'bold 22px sans-serif'; g.textAlign = 'left'; g.fillText('LISTENING WALL // RELAY ARRAY', 18, 30);
    }, dir);

  /* =========================================================================
     5. TRANSIT ANNEX (6x8) — cyan-emerald transit hub: glowing route schedule
        board, sleek turnstile gates, waiting benches under canopy lamps,
        luggage/parcel lockers. copy_terminal at (+1.7, 5.5) clear!
     ========================================================================= */
  } else {
    // Sleek station floor tactile cyan-emerald guide strips
    for (const u of [-0.65, 0.85]) B(u, 0.014, center, 0.08, 0.016, d - 0.8, u < 0 ? pal.accent : pal.accent2, false, true);
    // Overhead ribbed transit canopy lamps
    for (const v of [2.1, 4.4, 6.4]) {
      B(0, H - 0.16, v, 3.6, 0.08, 0.34, pal.dark);
      B(0, H - 0.21, v, 3.3, 0.04, 0.16, v === 4.4 ? pal.accent2 : pal.accent, false, true);
    }

    PL(-1.7, 2.2, 1.8, '#57e3a8', 0.22);
    PL(0.3, 4.2, 2.0, '#48e8ec', 0.24);
    PL(0, 6.6, 2.0, '#48e8ec', 0.24);
    lightSpec.pts.push(
      { pos: [x - 0.8, 2.45, z - dir * 2.8], color: '#5ceee6', intensity: 3.1 },
      { pos: [x + 0.8, 2.45, z - dir * 6.0], color: '#57e3a8', intensity: 3.0 },
    );

    // Sleek turnstile gates (left-center, leaving right walkway u = 0..+2.0 wide open!)
    for (const tu of [-1.7, -0.58]) {
      B(tu, 0.5, 3.55, 0.24, 0.96, 1.05, pal.wood, true);
      B(tu, 1.0, 3.55, 0.28, 0.06, 1.08, pal.trim);
      B(tu, 0.84, 3.02, 0.18, 0.16, 0.05, pal.accent2, false, true);
      B(tu, 0.62, 3.55, 0.04, 0.05, 0.95, pal.accent, false, true);
    }
    // Translucent holographic gate wings between turnstile pillars
    B(-1.14, 0.56, 3.55, 0.82, 0.58, 0.04, pal.accent, false, false, 'holo');

    // Waiting benches under glowing emerald-cyan canopy lamps (left wall, front & back)
    for (const bv of [1.75, 5.65]) {
      B(-2.32, 0.44, bv, 0.62, 0.1, 1.68, pal.wood, true);
      B(-2.6, 0.78, bv, 0.1, 0.58, 1.68, pal.trim);
      for (const dv of [-0.62, 0.62]) B(-2.32, 0.22, bv + dv, 0.5, 0.42, 0.1, pal.dark);
      // Canopy overhang lamp above bench
      B(-2.32, 2.28, bv, 0.86, 0.09, 1.78, pal.dark);
      B(-2.32, 2.22, bv, 0.72, 0.04, 1.56, pal.accent2, false, true);
    }

    // Luggage / parcel lockers (right wall front & back-right, clear of copy_terminal at u=+1.7, v=5.5)
    for (const lv of [1.5, 6.75]) {
      B(2.45, 1.05, lv, 0.62, 2.05, 1.38, pal.wood, true);
      B(2.45, 2.1, lv, 0.66, 0.07, 1.42, pal.trim);
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 2; c++) {
          const ly = 0.44 + r * 0.62, lz = lv + (c ? 0.31 : -0.31);
          B(2.13, ly, lz, 0.04, 0.52, 0.56, pal.dark);
          B(2.1, ly + 0.16, lz + 0.16, 0.03, 0.05, 0.09, (r + c) % 2 ? pal.accent2 : pal.accent, false, true);
        }
      }
    }

    // Transit Dispatch inspect desk (right-mid, v = 3.2)
    pu = 2.32; pv = 3.2;
    B(pu, 0.45, pv, 0.74, 0.88, 1.35, pal.wood, true);
    B(pu, 0.92, pv, 0.82, 0.07, 1.42, pal.trim);
    B(pu + 0.12, 1.24, pv, 0.08, 0.46, 0.82, pal.dark);
    B(pu + 0.06, 1.24, pv, 0.03, 0.36, 0.7, pal.accent, false, true);

    // Wide glowing route schedule board on back wall
    B(0, 1.86, d - 0.16, 3.8, 1.32, 0.06, pal.trim);
    CP(0, 1.86, d - 0.2, 3.66, 1.18, 512, 192, (g, cw, ch) => {
      g.fillStyle = '#121c29'; g.fillRect(0, 0, cw, ch);
      g.fillStyle = '#1c3247'; g.fillRect(0, 0, cw, 40);
      g.fillStyle = '#48e8ec'; g.font = 'bold 22px sans-serif'; g.textAlign = 'left';
      g.fillText('TRANSIT HUB // ROUTE SCHEDULE', 18, 28);
      const rows = [
        ['01', 'NEON PLAZA', 'OPEN', '#57e3a8'],
        ['02', 'RELAY GALLERIES', 'ACTIVE', '#48e8ec'],
        ['03', 'TRANSIT COURT', 'BOARDING', '#57e3a8'],
        ['04', 'SEALED CROSSING', 'RESTRICTED', '#ff7b89'],
      ];
      rows.forEach(([num, dest, stat, col], i) => {
        const y = 66 + i * 31;
        g.fillStyle = 'rgba(72,232,236,0.08)'; g.fillRect(14, y - 20, cw - 28, 25);
        g.fillStyle = '#48e8ec'; g.font = 'bold 17px monospace'; g.fillText(num, 24, y);
        g.fillStyle = '#eaf8ff'; g.font = '600 17px sans-serif'; g.fillText(dest, 72, y);
        g.fillStyle = col; g.font = 'bold 16px monospace'; g.textAlign = 'right'; g.fillText(stat, cw - 24, y);
        g.textAlign = 'left';
      });
    }, dir);
  }

  finish();
  return { x: x + pu, z: z - dir * pv, node: id + '_inspect', lightSpec };
}

export function dressFacade(T, root, colliders, id, x, z, dir, w, d) {
  const { box: B, sign: S, finish } = art(T, root, [], x, z, dir);
  const accent = { tea: '#e6ae72', safehouse: '#c48ac9', relay: '#79c6be', transit: '#83b7e0' }[id];
  const dark = '#393044', trim = '#79677e';
  B(0, 1.6, d / 2 + 0.12, w, 3.2, d - 0.24, dark);
  B(0, 3.25, d / 2, w + 0.45, 0.26, d + 0.6, trim);
  B(0, 3.45, d / 2, w + 0.18, 0.14, d + 0.25, dark);
  B(0, 2.72, 0.12, w + 0.2, 0.24, 1.05, trim);
  B(0, 2.58, -0.38, w, 0.045, 0.06, accent, false, true);
  for (const u of [-2.85, 2.85]) B(u, 1.55, -0.04, 0.24, 3.1, 0.28, trim);
  for (const u of [-2, 2]) {
    B(u, 1.5, 0.03, 1.42, 1.45, 0.22, '#241f31');
    B(u, 1.5, -0.095, 1.18, 1.2, 0.08, accent, false, true);
    for (const a of [-0.65, 0, 0.65]) B(u + a, 1.5, -0.18, 0.09, 1.42, 0.15, trim);
    for (const y of [0.8, 1.5, 2.2]) B(u, y, -0.18, 1.42, 0.09, 0.18, trim);
    B(u, 0.74, -0.19, 1.55, 0.13, 0.35, trim);
  }
  B(0, 1.12, 0.04, 1.55, 2.24, 0.18, '#242031');
  for (const u of [-0.83, 0.83]) B(u, 1.16, -0.12, 0.18, 2.32, 0.3, trim);
  B(0, 2.3, -0.12, 1.85, 0.18, 0.3, trim);
  B(0.48, 1.05, -0.08, 0.08, 0.32, 0.1, accent, false, true);
  S(0, 2.99, -0.16, 2.8, 0.42, { tea: 'TEA HOUSE', safehouse: 'SAFEHOUSE', relay: 'RELAY ANNEX', transit: 'TRANSIT ANNEX' }[id], accent);
  for (const u of [-2.5, 2.5]) for (let v = 1; v < d; v += 1.4) B(u, 3.39, v, 0.08, 0.08, 0.9, accent, false, true);
  finish();
  colliders.push({ x, z: z - dir * d / 2, hx: w / 2, hz: d / 2, t: id });
}
