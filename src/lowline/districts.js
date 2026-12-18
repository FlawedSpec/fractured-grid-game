/* Session 36: Distinct District Identities, Landmarks & Diegetic Signage.
   - All static geometry is batched by material via Builder (src/lowline/geo.js) for minimal draw calls.
   - Uses ONLY existing landmark & building names (no new lore).
   - Zero colliders placed on authored paths, doorways, or quest routes. */
import { art } from '../interior_art.js';
import { NODES } from './layout.js';

function makeOverheadSign(T, text, subtext, accentHex, bgHex = '#140e24') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 144;
  const g = c.getContext('2d');
  // Dark stylized anime nameplate with double glow border
  g.fillStyle = bgHex;
  g.fillRect(0, 0, 512, 144);
  g.strokeStyle = accentHex;
  g.lineWidth = 8;
  g.strokeRect(6, 6, 500, 132);
  g.strokeStyle = 'rgba(255,255,255,0.28)';
  g.lineWidth = 2;
  g.strokeRect(16, 16, 480, 112);
  // Corner accent bars
  g.fillStyle = accentHex;
  g.fillRect(16, 16, 18, 112);
  g.fillRect(478, 16, 18, 112);
  // Main crisp text
  g.shadowColor = accentHex;
  g.shadowBlur = 12;
  g.fillStyle = '#f8fbff';
  g.font = subtext ? 'bold 50px sans-serif' : 'bold 56px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, subtext ? 58 : 74, 430);
  if (subtext) {
    g.shadowBlur = 6;
    g.fillStyle = accentHex;
    g.font = 'bold 26px sans-serif';
    g.fillText(subtext, 256, 106, 420);
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function buildDistricts(T, root, colliders) {
  const { box: B, cyl: C, lamp: L, finish } = art(T, root, colliders);
  const stone = '#3d364d', metal = '#5d526e', dark = '#2b253b', wood = '#5c4033';
  const cyan = '#35e3ff', magenta = '#ff52b8', amber = '#ffb84d', gold = '#ffd166';
  const teal = '#5be0cc', emerald = '#34e89e', blue = '#4da6ff', sakura = '#e868b8', leafTeal = '#2cc4a8';

  const signGroup = new T.Group();
  signGroup.name = 'District signs';
  root.add(signGroup);

  function addBoard(x, y, z, w, h, rotY, text, subtext, accent) {
    const tex = makeOverheadSign(T, text, subtext, accent);
    const mat = new T.MeshBasicMaterial({ map: tex, side: T.FrontSide });
    const geo = new T.PlaneGeometry(w, h);
    const holder = new T.Group();
    holder.position.set(x, y, z);
    holder.rotation.y = rotY;
    const front = new T.Mesh(geo, mat); front.position.z = 0.025;
    const back = new T.Mesh(geo, mat); back.position.z = -0.025; back.rotation.y = Math.PI;
    holder.add(front, back);
    signGroup.add(holder);
  }

  /* Helper: stylized cel-shaded planter with tiered anime tree (placed cleanly outside paths) */
  function addPlanterTree(x, z, foliageCol, accentCol) {
    // Low stone planter
    B(x, 0.28, z, 2.2, 0.56, 2.2, stone, true);
    B(x, 0.58, z, 2.35, 0.08, 2.35, accentCol, false, true);
    // Sculpted trunk
    C(x, 1.55, z, 0.2, 1.9, wood, false, 0.14);
    // Tiered stylized cel-shaded foliage canopy (layered discs/cones feel Zelda/anime, not boxy!)
    C(x, 2.85, z, 1.55, 0.85, foliageCol, false, 1.05);
    C(x, 3.55, z, 1.18, 0.72, foliageCol, false, 0.65);
    C(x, 4.15, z, 0.68, 0.55, accentCol, true, 0.12);
    // Small accent side branch tuft
    C(x + 0.65, 2.55, z + 0.45, 0.65, 0.48, foliageCol, false, 0.3);
  }

  /* Helper: overhead glowing lantern garland between two points (high at y=5.5+, zero collision) */
  function addGarland(x0, z0, x1, z1, y, colA, colB, count = 7) {
    for (let i = 0; i <= count; i++) {
      const u = i / count;
      const sag = Math.sin(u * Math.PI) * 0.55;
      const lx = x0 + (x1 - x0) * u;
      const lz = z0 + (z1 - z0) * u;
      const ly = y - sag;
      // Glowing lantern bulb
      B(lx, ly, lz, 0.24, 0.32, 0.24, i % 2 === 0 ? colA : colB, false, true);
      B(lx, ly + 0.2, lz, 0.28, 0.06, 0.28, dark);
    }
  }

  /* Helper: dashed glowing floor guide strip between two nodes (flush at y=0.025, zero colliders) */
  function addGuideStrip(pA, pB, col, step = 3.2) {
    const dx = pB[0] - pA[0], dz = pB[1] - pA[1];
    const len = Math.hypot(dx, dz);
    const n = Math.max(2, Math.floor(len / step));
    const ux = dx / len, uz = dz / len;
    // Slight lateral offset (+1.1 m) so it frames the edge of the street cleanly
    const ox = -uz * 1.15, oz = ux * 1.15;
    for (let i = 1; i < n; i++) {
      const u = i / n;
      const x = pA[0] + dx * u + ox;
      const z = pA[1] + dz * u + oz;
      B(x, 0.022, z, 0.34, 0.03, 0.34, col, false, true);
    }
  }

  /* =========================================================================
     1. NEON PLAZA (Central Hub — Cyan & Magenta Skyline Landmark + Greenery)
     ========================================================================= */
  // Stylized cel-shaded anime trees in glowing planters framing the plaza corners (well off paths)
  addPlanterTree(-10.5, 13.0, sakura, magenta);
  addPlanterTree(12.0, 13.2, leafTeal, cyan);
  addPlanterTree(-13.5, -12.5, leafTeal, cyan);
  addPlanterTree(13.2, -11.8, sakura, magenta);

  // Sculpted Neon Plaza South Gateway Arch (wide 12.8 m span at z = 16.5 framing the plaza!)
  for (const sx of [-6.4, 6.4]) {
    B(sx, 2.9, 16.5, 0.55, 5.8, 0.55, dark, true);
    B(sx, 2.9, 16.5, 0.62, 4.6, 0.16, cyan, false, true);
    B(sx * 0.91, 5.95, 16.5, 1.5, 0.24, 0.9, metal);
  }
  B(0, 6.05, 16.5, 14.2, 0.36, 0.72, dark);
  B(0, 6.38, 16.5, 15.0, 0.18, 1.15, magenta, false, true);
  addBoard(0, 5.45, 16.95, 4.4, 1.18, 0, 'NEON PLAZA', 'CENTRAL HUB', cyan);

  // Overhead warm glowing lantern garlands crisscrossing Neon Plaza
  addGarland(-10.5, 13.0, 12.0, 13.2, 5.8, cyan, magenta, 8);
  addGarland(-13.5, -12.5, 13.2, -11.8, 6.1, magenta, amber, 8);
  addGarland(-10.5, 13.0, -13.5, -12.5, 5.9, amber, cyan, 7);
  addGarland(12.0, 13.2, 13.2, -11.8, 5.9, cyan, amber, 7);

  /* =========================================================================
     2. COIL MARKET (-28, 8 — Vibrant Angled Market Awnings & Lanterns)
     ========================================================================= */
  // Market entrance arch at (-20.5, 6.5)
  for (const sz of [3.4, 9.6]) {
    B(-20.5, 2.5, sz, 0.42, 5.0, 0.42, dark, true);
    B(-20.5, 2.5, sz, 0.14, 4.2, 0.48, magenta, false, true);
  }
  B(-20.5, 5.1, 6.5, 0.65, 0.34, 7.2, dark);
  B(-20.5, 5.38, 6.5, 0.95, 0.14, 7.8, amber, false, true);
  addBoard(-20.1, 4.65, 6.5, 3.8, 1.05, Math.PI / 2, 'COIL MARKET', 'STREET STALLS', magenta);

  // Colorful stepped market stall canopies around Coil Market perimeter
  const marketCanopies = [
    [-26.5, 2.8, 3.4, 2.2, magenta],
    [-31.2, 4.2, 3.2, 2.2, amber],
    [-32.5, 11.4, 3.2, 2.2, cyan],
    [-26.0, 13.0, 3.4, 2.2, sakura],
  ];
  for (const [mx, mz, mw, md, col] of marketCanopies) {
    B(mx, 3.15, mz, mw, 0.16, md, col, false, true);
    B(mx, 3.32, mz, mw * 0.82, 0.14, md * 0.82, dark);
  }
  addGarland(-24.5, 3.0, -32.0, 11.5, 4.8, amber, magenta, 6);

  /* =========================================================================
     3. RELAY GALLERIES (East, 60, -4 — Warm Amber, Gold & Teal Arcade)
     ========================================================================= */
  // Court floor accent
  B(60, -0.025, -4, 13, 0.06, 11, stone);
  for (const x of [54.8, 65.2]) {
    B(x, 0.03, -4, 0.18, 0.04, 10.2, amber, false, true);
    for (const z of [-7.3, 1.2]) {
      B(x, 0.24, z, 1.35, 0.48, 1.35, metal, true);
      C(x, 0.6, z, 0.48, 0.24, dark);
      C(x, 0.88, z, 0.28, 0.34, metal);
      C(x, 1.12, z, 0.52, 0.16, amber, true);
    }
  }
  // Glowing arched colonnade ribs spanning the gallery arcade
  for (const z of [-6.2, -3.6, -1.0, 1.4]) {
    for (const sx of [54.8, 65.2]) {
      B(sx, 2.35, z, 0.32, 4.7, 0.32, dark, true);
      B(sx, 2.35, z, 0.38, 3.8, 0.12, amber, false, true);
    }
    // Stepped anime arch crown spanning x = 54.8..65.2
    B(60, 4.85, z, 11.0, 0.24, 0.36, dark);
    B(60, 5.12, z, 8.2, 0.22, 0.42, metal);
    B(60, 4.68, z, 10.2, 0.09, 0.14, gold, false, true);
    // Hanging warm-gold & teal vertical banners
    B(55.6, 3.6, z, 0.08, 1.6, 0.55, z % 2 === 0 ? amber : teal, false, true);
    B(64.4, 3.6, z, 0.08, 1.6, 0.55, z % 2 === 0 ? teal : amber, false, true);
    L(55.2, z, 4.1, amber);
    L(64.8, z, 4.1, gold);
  }
  for (let z = -7; z <= 1; z += 1.2) B(60, 0.015, z, 2.4, 0.018, 0.08, amber, false, true);

  // Tall Golden-Teal Relay Beacon Spire at (66.8, -4) — visible from Neon Plaza!
  B(66.8, 0.5, -4, 2.2, 1.0, 2.2, dark, true);
  C(66.8, 7.2, -4, 0.58, 13.0, metal, false, 0.24);
  for (const ry of [4.2, 7.4, 10.6, 13.2]) {
    C(66.8, ry, -4, 1.25 - ry * 0.04, 0.22, ry === 13.2 ? gold : amber, true);
  }
  C(66.8, 14.3, -4, 0.55, 1.1, teal, true, 0.06);

  // Relay Galleries West Gateway Arch Sign (visible as you approach from Neon Plaza)
  for (const sz of [-8.2, -2.8]) {
    B(51.8, 2.6, sz, 0.42, 5.2, 0.42, dark, true);
    B(51.8, 2.6, sz, 0.14, 4.4, 0.48, gold, false, true);
  }
  B(51.8, 5.25, -5.5, 0.65, 0.34, 6.2, dark);
  B(51.8, 5.52, -5.5, 0.9, 0.14, 6.8, amber, false, true);
  addBoard(51.4, 4.78, -5.5, 4.0, 1.1, -Math.PI / 2, 'RELAY GALLERIES', 'EAST ARCADE', gold);

  /* =========================================================================
     4. TRANSIT COURT (South, 30, 54 — Cool Emerald & Electric-Blue Concourse)
     ========================================================================= */
  B(30, -0.025, 54, 13, 0.06, 11, stone);
  for (const x of [24.6, 35.4]) {
    B(x, 0.035, 55, 0.9, 0.07, 7.6, metal);
    B(x + (x < 30 ? 0.52 : -0.52), 0.05, 55, 0.14, 0.03, 7.6, emerald, false, true);
    B(x, 0.48, 55, 0.65, 0.18, 2.0, metal, true);
    B(x + (x < 30 ? -0.3 : 0.3), 0.78, 55, 0.12, 0.5, 2.0, dark);
  }
  // Sleek angled overhead transit canopy spanning Transit Court (y = 4.9..5.9 m)
  for (const sx of [24.8, 35.2]) {
    for (const sz of [51.6, 57.6]) {
      B(sx, 2.55, sz, 0.36, 5.1, 0.36, dark, true);
      B(sx, 2.55, sz, 0.42, 4.2, 0.12, emerald, false, true);
    }
    L(sx, 54.6, 4.4, blue);
  }
  for (const sz of [51.6, 54.6, 57.6]) {
    B(30, 5.15, sz, 11.4, 0.22, 0.42, dark);
    B(30, 5.42, sz, 9.2, 0.18, 0.58, metal);
    B(30, 4.98, sz, 10.6, 0.09, 0.16, sz === 54.6 ? emerald : blue, false, true);
  }
  // Longitudinal translucent-feel glowing canopy ribs
  for (const sx of [27.2, 30, 32.8]) {
    B(sx, 5.56, 54.6, 0.22, 0.14, 6.8, sx === 30 ? emerald : blue, false, true);
  }
  // Glowing emerald/turquoise floor transit lanes leading to Gate (37.5, 54) & Annex (30, 50)
  for (let x = 26; x <= 36.5; x += 1.2) B(x, 0.02, 54, 0.75, 0.022, 0.16, emerald, false, true);
  for (let z = 50.8; z <= 56.8; z += 1.2) B(30, 0.02, z, 0.18, 0.022, 0.72, blue, false, true);

  // Tall Emerald Transit Beacon Tower at (23.2, 58.2) — skyline landmark!
  B(23.2, 0.5, 58.2, 2.0, 1.0, 2.0, dark, true);
  C(23.2, 6.8, 58.2, 0.52, 12.2, metal, false, 0.22);
  for (const ry of [3.8, 6.8, 9.8, 12.4]) {
    C(23.2, ry, 58.2, 1.15 - ry * 0.04, 0.2, ry === 12.4 ? emerald : blue, true);
  }
  C(23.2, 13.4, 58.2, 0.48, 0.95, emerald, true, 0.06);

  // Transit Court Approach Gateway Sign at (23.5, 51.2)
  addBoard(24.0, 4.65, 51.2, 3.9, 1.08, -Math.PI / 4, 'TRANSIT COURT', 'SOUTH CONCOURSE', emerald);

  /* =========================================================================
     5. COLOR-CODED FLOOR GUIDE STRIPS CONNECTING THE DISTRICTS
     ========================================================================= */
  // Neon Plaza -> Relay Galleries (warm amber/gold)
  addGuideStrip(NODES.P, NODES.Rk, amber, 3.2);
  addGuideStrip(NODES.Rk, NODES.RG, gold, 3.0);
  // Neon Plaza -> Transit Court (cool emerald/blue)
  addGuideStrip(NODES.P, NODES.L, blue, 3.2);
  addGuideStrip(NODES.L, NODES.TW, emerald, 3.0);
  addGuideStrip(NODES.TW, NODES.TC, emerald, 2.6);
  // Neon Plaza -> Coil Market (magenta/cyan)
  addGuideStrip(NODES.P, NODES.C, magenta, 3.2);

  /* =========================================================================
     6. CRISP BUILDING SIGNS OVER ALL 5 ENTERABLE DOORS
     ========================================================================= */
  const DOOR_SIGNS = [
    { x: 12, z: 34.5, dir: -1, name: 'SHELTER', accent: cyan },
    { x: -5, z: -22, dir: 1, name: 'SAFEHOUSE', accent: magenta },
    { x: -16, z: 13, dir: -1, name: 'TEA HOUSE', accent: amber },
    { x: 60, z: -8, dir: 1, name: 'RELAY ANNEX', accent: gold },
    { x: 30, z: 50, dir: 1, name: 'TRANSIT ANNEX', accent: emerald },
  ];
  for (const d of DOOR_SIGNS) {
    addBoard(d.x, 3.95, d.z + d.dir * 0.25, 2.6, 0.72, d.dir < 0 ? Math.PI : 0, d.name, 'ENTER', d.accent);
  }

  finish();
}
