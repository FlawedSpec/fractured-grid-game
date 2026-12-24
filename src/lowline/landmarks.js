/* Session 41 (Big Overhaul #4): Landmark identities for the Lowline places outside Neon Plaza.
   - Memory Wall, Skyrail Steps, Glasswatch Lane and Lantern Court get named gateway signboards (same style as
     Coil Market / Relay Galleries / Transit Court from Session 36), a signature silhouette and colour, and
     colour-coded floor guide strips leading from Neon Plaza.
   - Uses ONLY existing landmark names (no new lore). Static geometry is batched by material (few draw calls).
   - Sign posts are the only colliders and sit off the authored paths and quest routes. */
import { art } from '../interior_art.js';
import { NODES, pathDist } from './layout.js';

function makeSignTexture(T, text, subtext, accentHex, bgHex = '#140e24') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 144;
  const g = c.getContext('2d');
  g.fillStyle = bgHex;
  g.fillRect(0, 0, 512, 144);
  g.strokeStyle = accentHex;
  g.lineWidth = 8;
  g.strokeRect(6, 6, 500, 132);
  g.strokeStyle = 'rgba(255,255,255,0.28)';
  g.lineWidth = 2;
  g.strokeRect(16, 16, 480, 112);
  g.fillStyle = accentHex;
  g.fillRect(16, 16, 18, 112);
  g.fillRect(478, 16, 18, 112);
  g.shadowColor = accentHex;
  g.shadowBlur = 12;
  g.fillStyle = '#f8fbff';
  g.font = 'bold 50px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, 58, 430);
  g.shadowBlur = 6;
  g.fillStyle = accentHex;
  g.font = 'bold 26px sans-serif';
  g.fillText(subtext, 256, 106, 420);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function buildLandmarks(T, root, colliders) {
  const { box: B, cyl: C, finish } = art(T, root, colliders);
  const dark = '#2b253b', stone = '#4a4258';
  const cyan = '#35e3ff', violet = '#b478ff', chalk = '#e8e2ff', white = '#e6ecff';
  const amber = '#ffb84d', warm = '#ffc978', sakura = '#ff8fc8', teal = '#5be0cc';

  const signGroup = new T.Group();
  signGroup.name = 'Landmark signs';
  root.add(signGroup);

  /* Gateway: two posts + cross beam + double-sided nameplate, facing rotY. */
  function gateway(x, z, rotY, text, sub, accent, span = 5.2, h = 4.6) {
    const ux = Math.cos(rotY), uz = -Math.sin(rotY); // local +x axis in world
    for (const s of [-1, 1]) {
      const px = x + ux * s * span / 2, pz = z + uz * s * span / 2;
      B(px, h / 2, pz, 0.36, h, 0.36, dark, true);
      B(px, h / 2 - 0.2, pz, 0.1, h - 0.9, 0.4, accent, false, true);
      B(px, 0.12, pz, 0.62, 0.24, 0.62, stone);
    }
    B(x, h + 0.05, z, span + 0.5, 0.3, 0.42, dark);
    // Session 45: tall sightline beacon finials so each district signature reads from Neon Plaza & phone portrait
    for (const s of [-1, 1]) {
      const px = x + ux * s * span / 2, pz = z + uz * s * span / 2;
      B(px, h + 1.05, pz, 0.12, 1.9, 0.12, accent, false, true);
      B(px, h + 2.08, pz, 0.24, 0.18, 0.24, accent, false, true);
    }
    // rotate beam: art() boxes are axis aligned, so draw the beam as posts segments is fine for small spans
    const tex = makeSignTexture(T, text, sub, accent);
    addBoard(x, h - 0.62, z, rotY, Math.min(span - 0.6, 4.0), 1.1, tex);
    beam(x, h - 0.62, z, rotY, Math.min(span - 0.5, 4.1), 1.2, 0.06, '#140e24');
  }

  /* Small signpost (single post) for tighter spots. */
  function signpost(x, z, rotY, text, sub, accent) {
    B(x, 1.75, z, 0.22, 3.5, 0.22, dark, true);
    B(x, 0.1, z, 0.5, 0.2, 0.5, stone);
    const tex = makeSignTexture(T, text, sub, accent);
    addBoard(x, 3.95, z, rotY, 3.4, 0.95, tex);
    beam(x, 3.95, z, rotY, 3.5, 1.03, 0.06, '#140e24');
    B(x, 3.5, z, 0.12, 0.3, 0.12, accent, false, true);
    // Session 45: tall sightline finial needle above signpost
    B(x, 5.2, z, 0.1, 1.45, 0.1, accent, false, true);
    B(x, 6.0, z, 0.22, 0.16, 0.22, accent, false, true);
  }

  function guideStrip(pA, pB, col, step = 3.0, offset = 1.15) {
    const dx = pB[0] - pA[0], dz = pB[1] - pA[1];
    const len = Math.hypot(dx, dz);
    const n = Math.max(2, Math.floor(len / step));
    const ux = dx / len, uz = dz / len;
    const ox = -uz * offset, oz = ux * offset;
    for (let i = 1; i < n; i++) {
      const u = i / n;
      B(pA[0] + dx * u + ox, 0.022, pA[1] + dz * u + oz, 0.34, 0.03, 0.34, col, false, true);
    }
  }

  function lanternPost(x, z, col, h = 3.2) {
    C(x, h / 2, z, 0.09, h, dark);
    B(x, h + 0.2, z, 0.42, 0.5, 0.42, col, false, true);
    B(x, h + 0.5, z, 0.52, 0.1, 0.52, dark);
  }


  /* Board: front plane + back plane rotated PI, so text reads correctly from both sides (DoubleSide mirrors the back). */
  function addBoard(x, y, z, rotY, w, h, tex) {
    const mat = new T.MeshBasicMaterial({ map: tex, side: T.FrontSide });
    const geo = new T.PlaneGeometry(w, h);
    const nx = Math.sin(rotY), nz = Math.cos(rotY);
    const front = new T.Mesh(geo, mat); front.position.set(x + nx * 0.045, y, z + nz * 0.045); front.rotation.y = rotY;
    const back = new T.Mesh(geo, mat); back.position.set(x - nx * 0.045, y, z - nz * 0.045); back.rotation.y = rotY + Math.PI;
    signGroup.add(front, back);
  }
  /* Oriented box (rotY around Y) batched with the static art. */
  function beam(x, y, z, rotY, w, h, d, col) {
    const c = Math.cos(rotY), s = Math.sin(rotY);
    const g = new T.BoxGeometry(w, h, d);
    oriented.push({ g, x, y, z, rotY, col });
  }
  const oriented = [];

  const face = (x, z, tx, tz) => Math.atan2(tx - x, tz - z); // rotY so plane normal points from (x,z) toward (tx,tz)... see below
  // PlaneGeometry faces +z; rotating by rotY maps +z to (sin rotY, cos rotY). We want normal toward the approach point (ax,az).
  const faceTo = (x, z, ax, az) => Math.atan2(ax - x, az - z);

  /* =========================================================================
     1. MEMORY WALL (-15, -25): chalk-white & soft violet memorial garden
     ========================================================================= */
  {
    const M = NODES.M; // [-15,-25]
    // Approach from Neon Plaza: signpost on the plaza side of the memorial, facing the plaza
    signpost(-9.6, -18.4, faceTo(-9.6, -18.4, -4, -10), 'MEMORY WALL', 'CHALK MEMORIAL', chalk);
    // Memorial lantern posts (chalk white) flanking the approach
    for (const [x, z] of [[-8.2, -21.5], [-11.6, -16.2]]) if (pathDist(x, z) > 2.2) lanternPost(x, z, chalk, 2.6);
    // Violet chalk-ring paving accent near the memorial front
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2, x = -15 + Math.cos(a) * 5.2, z = -21.2 + Math.sin(a) * 2.2;
      if (pathDist(x, z) > 1.6) B(x, 0.02, z, 0.3, 0.028, 0.3, violet, false, true);
    }
    // Guide strip Neon Plaza -> Memory Wall (chalk violet)
    guideStrip(NODES.P, M, violet, 3.0, -1.15);
  }

  /* =========================================================================
     2. SKYRAIL STEPS (37, -23): cyan pennants, stair gateway, practice deck
     ========================================================================= */
  {
    // Gateway at the foot of the west stair (stair runs x 26..33, z -24.8..-21.2)
    gateway(24.3, -23.0, -Math.PI / 2, 'SKYRAIL STEPS', 'RAISED DECK', cyan, 5.4, 4.8);
    // Cyan pennant poles flanking the stair approach
    for (const z of [-26.4, -19.6]) {
      C(22.6, 3.0, z, 0.07, 6.0, dark);
      for (let k = 0; k < 4; k++) B(23.05, 5.4 - k * 0.55, z, 0.7, 0.34, 0.04, k % 2 ? '#e8f6ff' : cyan, false, true);
    }
    // Guide strip Neon Plaza -> Skyrail stair foot (cyan)
    guideStrip(NODES.P, [24.3, -21.5], cyan, 3.0, 1.15);
    guideStrip([24.3, -21.5], [30, -9], teal, 3.0, 1.15);
  }

  /* =========================================================================
     3. GLASSWATCH LANE (-40, -28): cold white watch-light, black glass, hazard marks
     ========================================================================= */
  {
    signpost(-34.3, -20.6, faceTo(-34.3, -20.6, -29, -15), 'GLASSWATCH LANE', 'WATCH LIGHT', white);
    // Paired black-glass marker pylons with cold white caps at the lane mouth
    for (const [x, z] of [[-36.6, -19.4], [-32.2, -23.2]]) {
      if (pathDist(x, z) < 2.0) continue;
      B(x, 1.6, z, 0.5, 3.2, 0.5, '#15121f');
      B(x, 3.3, z, 0.62, 0.22, 0.62, white, false, true);
      B(x, 0.9, z, 0.54, 0.08, 0.54, white, false, true);
    }
    // Hazard dashes across the lane mouth (cold white)
    guideStrip(NODES.Gn, NODES.G, white, 2.4, -1.15);
  }

  /* =========================================================================
     4. LANTERN COURT (24, 29): warm amber lantern canopy and sakura accents
     ========================================================================= */
  {
    gateway(17.2, 21.6, faceTo(17.2, 21.6, 8, 11) , 'LANTERN COURT', 'LANTERN CANOPY', warm, 6.2, 4.8);
    // Warm paper-lantern posts at the court edge
    for (const [x, z] of [[14.2, 24.8], [20.6, 18.4]]) if (pathDist(x, z) > 2.0) lanternPost(x, z, amber, 3.0);
    // Sakura + amber floor dots ringing the court
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * Math.PI * 2, x = 24 + Math.cos(a) * 9.5, z = 29 + Math.sin(a) * 9.5;
      if (pathDist(x, z) > 1.8) B(x, 0.02, z, 0.32, 0.028, 0.32, i % 2 ? sakura : amber, false, true);
    }
    // Guide strip from the plaza south path into Lantern Court (warm amber)
    guideStrip([0, 16], [24, 29], amber, 3.0, -1.15);
  }

  finish();
  const byCol = new Map();
  for (const o of oriented) {
    o.g.rotateY(o.rotY); o.g.translate(o.x, o.y, o.z);
    if (!byCol.has(o.col)) byCol.set(o.col, []);
    byCol.get(o.col).push(o.g);
  }
  for (const [col, geos] of byCol) {
    const pos = [], nor = [], idx = [];
    let base = 0;
    for (const g of geos) {
      const p = g.attributes.position, n = g.attributes.normal;
      for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); }
      const ix = g.index;
      for (let i = 0; i < ix.count; i++) idx.push(ix.getX(i) + base);
      base += p.count;
      g.dispose();
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    geo.setIndex(idx);
    root.add(new T.Mesh(geo, new T.MeshToonMaterial({ color: col })));
  }
}