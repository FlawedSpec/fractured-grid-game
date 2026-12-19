/* Session 39: Stylized Cel-Shaded Anime Architecture (Where Winds Meet x Neo-Tokyo).
   Emits sweeping curved eaves, upturned corner rooflines, hip-and-gable crowns,
   projecting ribbed storefront canopies with hanging lanterns, slatted upper balconies,
   and vertical neon-ink holo-banners directly into Lowline's merged Builder batches.
   Zero colliders on streets/doorways; sits cleanly above pedestrian height (y >= 3.0 m). */

function norm3(a, b, c) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const l = Math.hypot(nx, ny, nz) || 1;
  return [nx / l, ny / l, nz / l];
}

function quadAuto(acc, a, b, c, d, uv = [[0, 0], [1, 0], [1, 1], [0, 1]]) {
  const n = norm3(a, b, c);
  acc.quad(a, b, c, d, n, uv);
}

function triAuto(acc, a, b, c, ua = [0, 0], ub = [1, 0], uc = [0.5, 1]) {
  const n = norm3(a, b, c);
  acc.tri(a, b, c, n, ua, ub, uc);
}

export function pickDistrictStyle(x, z, seed) {
  const dRelay = Math.hypot(x - 60, z + 4);
  const dTransit = Math.hypot(x - 30, z - 54);
  const dMarket = Math.hypot(x + 28, z - 8);
  const dPlaza = Math.hypot(x, z);

  if (dRelay < 26) {
    return {
      roof: "roofJade",
      neon: seed % 2 === 0 ? "neonAmber" : "neonCyan",
      lantern: "warm",
      bannerCol: seed % 2 === 0 ? 2 : 0, // amber / cyan
    };
  }
  if (dTransit < 26) {
    return {
      roof: "roofJade",
      neon: seed % 2 === 0 ? "neonCyan" : "dimCyan",
      lantern: "neonCyan",
      bannerCol: seed % 2 === 0 ? 3 : 0, // emerald / cyan
    };
  }
  if (dMarket < 24) {
    return {
      roof: seed % 3 === 0 ? "roofJade" : "roofTile",
      neon: seed % 2 === 0 ? "neonPink" : "neonAmber",
      lantern: "warm",
      bannerCol: seed % 2 === 0 ? 1 : 2, // magenta / amber
    };
  }
  if (dPlaza < 30) {
    return {
      roof: seed % 3 === 0 ? "roofJade" : "roofTile",
      neon: seed % 3 === 0 ? "neonPink" : seed % 3 === 1 ? "neonCyan" : "neonViolet",
      lantern: seed % 2 === 0 ? "warm" : "neonCyan",
      bannerCol: seed % 4,
    };
  }
  return {
    roof: seed % 2 === 0 ? "roofTile" : "roofJade",
    neon: ["neonCyan", "neonPink", "neonAmber", "neonViolet"][seed % 4],
    lantern: seed % 2 === 0 ? "warm" : "neonPink",
    bannerCol: seed % 4,
  };
}

/**
 * Sweeping curved 4-sided pagoda/anime eave with upturned corners and glowing under-eave trim.
 * Built from two concave slope stages + flared upturned corner wings so the silhouette
 * reads unmistakably Where Winds Meet x Neo-Tokyo from both street level and wide skyline shots.
 */
export function addSweepingEave(B, f, hw, hd, y, style, { proj = 1.25, rise = 0.62, flare = 0.42, glow = true } = {}) {
  const R = B.acc(style.roof);
  const D = B.acc("dark");
  const midProj = proj * 0.56;
  const midY = y + rise * 0.34;
  const outerY = y;
  const topY = y + rise;
  const cornerUp = outerY + flare;
  const cornerProj = proj * 1.24;

  // Helper for each of the 4 sides: builds inner slope + outer upturned lip
  // Side order: +Z (front), -Z (back), +X (right), -X (left)
  const sides = [
    // [inL, inR, midL, midR, outL, outR, uRep]
    [
      [-hw, topY, hd], [hw, topY, hd],
      [-hw - midProj * 0.85, midY, hd + midProj], [hw + midProj * 0.85, midY, hd + midProj],
      [-hw - cornerProj, cornerUp, hd + cornerProj], [hw + cornerProj, cornerUp, hd + cornerProj],
      Math.max(2, Math.round(hw * 0.9)),
    ],
    [
      [hw, topY, -hd], [-hw, topY, -hd],
      [hw + midProj * 0.85, midY, -hd - midProj], [-hw - midProj * 0.85, midY, -hd - midProj],
      [hw + cornerProj, cornerUp, -hd - cornerProj], [-hw - cornerProj, cornerUp, -hd - cornerProj],
      Math.max(2, Math.round(hw * 0.9)),
    ],
    [
      [hw, topY, hd], [hw, topY, -hd],
      [hw + midProj, midY, hd + midProj * 0.85], [hw + midProj, midY, -hd - midProj * 0.85],
      [hw + cornerProj, cornerUp, hd + cornerProj], [hw + cornerProj, cornerUp, -hd - cornerProj],
      Math.max(2, Math.round(hd * 0.9)),
    ],
    [
      [-hw, topY, -hd], [-hw, topY, hd],
      [-hw - midProj, midY, -hd - midProj * 0.85], [-hw - midProj, midY, hd + midProj * 0.85],
      [-hw - cornerProj, cornerUp, -hd - cornerProj], [-hw - cornerProj, cornerUp, hd + cornerProj],
      Math.max(2, Math.round(hd * 0.9)),
    ],
  ];

  for (const [iL, iR, mL, mR, oL, oR, rep] of sides) {
    // Center point of outer lip dips lower than the upturned corners -> classic curved anime eave sweep!
    const oMid = [
      (oL[0] + oR[0]) * 0.5,
      outerY,
      (oL[2] + oR[2]) * 0.5,
    ];
    // Push outer center slightly inward relative to corner flare for concave plan sweep
    const mMid = [(mL[0] + mR[0]) * 0.5, midY, (mL[2] + mR[2]) * 0.5];
    const iMid = [(iL[0] + iR[0]) * 0.5, topY, (iL[2] + iR[2]) * 0.5];

    const pIL = f.p(...iL), pIR = f.p(...iR), pIM = f.p(...iMid);
    const pML = f.p(...mL), pMR = f.p(...mR), pMM = f.p(...mMid);
    const pOL = f.p(...oL), pOR = f.p(...oR), pOM = f.p(...oMid);

    // Upper concave slope (2 quads split at center for crisp shading)
    quadAuto(R, pML, pMM, pIM, pIL, [[0, 0.5], [rep * 0.5, 0.5], [rep * 0.5, 1], [0, 1]]);
    quadAuto(R, pMM, pMR, pIR, pIM, [[rep * 0.5, 0.5], [rep, 0.5], [rep, 1], [rep * 0.5, 1]]);

    // Lower sweeping upturned skirt (dips at center, flares UP at both corners!)
    quadAuto(R, pOL, pOM, pMM, pML, [[0, 0], [rep * 0.5, 0], [rep * 0.5, 0.5], [0, 0.5]]);
    quadAuto(R, pOM, pOR, pMR, pMM, [[rep * 0.5, 0], [rep, 0], [rep, 0.5], [rep * 0.5, 0.5]]);

    // Dark soffit fascia trim along the underside lip
    const pOLb = f.p(oL[0], oL[1] - 0.12, oL[2]);
    const pOMb = f.p(oMid[0], oMid[1] - 0.12, oMid[2]);
    const pORb = f.p(oR[0], oR[1] - 0.12, oR[2]);
    quadAuto(D, pOLb, pOMb, pOM, pOL);
    quadAuto(D, pOMb, pORb, pOR, pOM);
  }

  // Glowing neon under-eave accent bar along the street-facing (+Z) edge
  if (glow) {
    const N = B.acc(style.neon);
    const zGlow = hd + midProj * 0.85;
    const yGlow = outerY - 0.06;
    const gL = f.p(-hw - 0.25, yGlow, zGlow);
    const gR = f.p(hw + 0.25, yGlow, zGlow);
    const gR2 = f.p(hw + 0.25, yGlow + 0.1, zGlow + 0.06);
    const gL2 = f.p(-hw - 0.25, yGlow + 0.1, zGlow + 0.06);
    quadAuto(N, gL, gR, gR2, gL2);
  }

  // Corner upturned ornamental finial tips
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const cx = sx * (hw + cornerProj);
      const cz = sz * (hd + cornerProj);
      const tip = f.p(cx + sx * 0.32, cornerUp + 0.34, cz + sz * 0.32);
      const b1 = f.p(cx - sx * 0.16, cornerUp - 0.06, cz);
      const b2 = f.p(cx, cornerUp - 0.06, cz - sz * 0.16);
      const b3 = f.p(cx + sx * 0.06, cornerUp + 0.08, cz + sz * 0.06);
      triAuto(R, b1, b3, tip);
      triAuto(R, b3, b2, tip);
    }
  }
}

/**
 * Crowning cel-shaded hip-and-gable anime roof (replaces flat rectangular rooftop).
 * Includes curved pitched slopes, glowing ridge crest, upturned gable finials,
 * and optional miniature spirit-lantern cupola on prominent buildings.
 */
export function addAnimeCrownRoof(B, f, hw, hd, y, style, seed) {
  const R = B.acc(style.roof);
  const D = B.acc("dark");
  const M = B.acc("metal");
  const N = B.acc(style.neon);

  // First add the sweeping main roof eave base
  addSweepingEave(B, f, hw, hd, y, style, { proj: 1.45, rise: 0.72, flare: 0.54, glow: true });

  // Upper pitched hip-and-gable cap sitting above the eave
  const baseY = y + 0.68;
  const ridgeH = Math.min(3.4, Math.max(1.5, Math.min(hw, hd) * 0.52));
  const peakY = baseY + ridgeH;
  const alongX = hw >= hd;
  const rLen = (alongX ? hw : hd) * 0.64;

  const pFL = f.p(-hw, baseY, hd);
  const pFR = f.p(hw, baseY, hd);
  const pBR = f.p(hw, baseY, -hd);
  const pBL = f.p(-hw, baseY, -hd);

  if (alongX) {
    const rL = f.p(-rLen, peakY, 0);
    const rR = f.p(rLen, peakY, 0);
    // Front & back sweeping roof slopes
    const rep = Math.max(2, Math.round(hw));
    quadAuto(R, pFL, pFR, rR, rL, [[0, 0], [rep, 0], [rep, 1.5], [0, 1.5]]);
    quadAuto(R, pBR, pBL, rL, rR, [[0, 0], [rep, 0], [rep, 1.5], [0, 1.5]]);
    // Left & right hipped gable triangles
    triAuto(R, pFR, pBR, rR);
    triAuto(R, pBL, pFL, rL);
    // Dark ridge beam + glowing neon crest
    B.box(f, -rLen - 0.25, rLen + 0.25, peakY - 0.08, peakY + 0.26, -0.18, 0.18, "dark", "unit");
    B.box(f, -rLen - 0.18, rLen + 0.18, peakY + 0.26, peakY + 0.38, -0.10, 0.10, style.neon, "unit");
    // Upturned dragon-horn / anime gable finials at both ends of the ridge
    for (const s of [-1, 1]) {
      const fx = s * (rLen + 0.22);
      const tip = f.p(fx + s * 0.55, peakY + 0.92, 0);
      const a = f.p(fx - s * 0.15, peakY + 0.18, 0.14);
      const b = f.p(fx - s * 0.15, peakY + 0.18, -0.14);
      const c = f.p(fx + s * 0.18, peakY + 0.05, 0);
      triAuto(M, a, c, tip);
      triAuto(M, c, b, tip);
      triAuto(N, b, a, tip);
    }
  } else {
    const rF = f.p(0, peakY, rLen);
    const rB = f.p(0, peakY, -rLen);
    const rep = Math.max(2, Math.round(hd));
    quadAuto(R, pFR, pBR, rB, rF, [[0, 0], [rep, 0], [rep, 1.5], [0, 1.5]]);
    quadAuto(R, pBL, pFL, rF, rB, [[0, 0], [rep, 0], [rep, 1.5], [0, 1.5]]);
    triAuto(R, pFL, pFR, rF);
    triAuto(R, pBR, pBL, rB);
    B.box(f, -0.18, 0.18, peakY - 0.08, peakY + 0.26, -rLen - 0.25, rLen + 0.25, "dark", "unit");
    B.box(f, -0.10, 0.10, peakY + 0.26, peakY + 0.38, -rLen - 0.18, rLen + 0.18, style.neon, "unit");
    for (const s of [-1, 1]) {
      const fz = s * (rLen + 0.22);
      const tip = f.p(0, peakY + 0.92, fz + s * 0.55);
      const a = f.p(0.14, peakY + 0.18, fz - s * 0.15);
      const b = f.p(-0.14, peakY + 0.18, fz - s * 0.15);
      const c = f.p(0, peakY + 0.05, fz + s * 0.18);
      triAuto(M, a, c, tip);
      triAuto(M, c, b, tip);
      triAuto(N, b, a, tip);
    }
  }

  // Optional glowing rooftop spirit-lantern spire on ~45% of buildings
  if (seed % 5 < 2) {
    const sy = peakY + 0.36;
    B.cyl(f, 0, 0, 0.34, 0.22, sy, sy + 0.95, "dark", 6);
    B.cyl(f, 0, 0, 0.24, 0.24, sy + 0.22, sy + 0.72, style.lantern, 6, false);
    B.cyl(f, 0, 0, 0.52, 0.05, sy + 0.95, sy + 1.55, style.roof, 6);
    // Subtle dark ring cap
    quadAuto(D, f.p(-0.2, sy, 0.2), f.p(0.2, sy, 0.2), f.p(0.2, sy, -0.2), f.p(-0.2, sy, -0.2));
  }
}

/**
 * Projecting cel-shaded ribbed anime storefront canopy with angled brackets & hanging cyber lanterns.
 */
export function addAnimeCanopy(B, f, hw, hd, shopH, style, seed) {
  const cw = Math.min(hw * 1.72, Math.max(3.6, hw * 1.45));
  const half = cw * 0.5;
  const yTop = shopH - 0.05;
  const yOut = shopH - 0.78;
  const proj = 1.65;
  const flare = 0.24;
  const R = B.acc(style.roof);

  // Curved two-part canopy roof with upturned side corners
  const pIL = f.p(-half, yTop, hd);
  const pIR = f.p(half, yTop, hd);
  const pIM = f.p(0, yTop, hd);
  const pOL = f.p(-half - 0.35, yOut + flare, hd + proj);
  const pOR = f.p(half + 0.35, yOut + flare, hd + proj);
  const pOM = f.p(0, yOut, hd + proj);
  const rep = Math.max(2, Math.round(cw * 0.6));
  quadAuto(R, pOL, pOM, pIM, pIL, [[0, 0], [rep * 0.5, 0], [rep * 0.5, 1], [0, 1]]);
  quadAuto(R, pOM, pOR, pIR, pIM, [[rep * 0.5, 0], [rep, 0], [rep, 1], [rep * 0.5, 1]]);

  // Timber/metal support brackets tucked safely at y = 2.85..3.5 (well above head height)
  for (const s of [-1, 1]) {
    const bx = s * (half - 0.45);
    B.box(f, bx - 0.07, bx + 0.07, yOut - 0.1, yOut + 0.12, hd, hd + proj - 0.15, "wood", "unit");
  }
  // Glowing front fascia edge
  B.box(f, -half - 0.2, half + 0.2, yOut - 0.06, yOut + 0.05, hd + proj - 0.06, hd + proj + 0.05, style.neon, "unit");

  // Two hanging anime cyber-paper lanterns under the canopy corners (at y = 2.75..3.15)
  const lanternCount = cw > 5.8 ? 3 : 2;
  for (let i = 0; i < lanternCount; i++) {
    const u = lanternCount === 1 ? 0.5 : i / (lanternCount - 1);
    const lx = -half * 0.72 + cw * 0.72 * u;
    const ly = yOut - 0.48;
    const lz = hd + proj * 0.78;
    B.cyl(f, lx, lz, 0.16, 0.18, ly, ly + 0.34, style.lantern, 6);
    B.cyl(f, lx, lz, 0.12, 0.12, ly + 0.34, ly + 0.40, "dark", 6);
    B.cyl(f, lx, lz, 0.11, 0.11, ly - 0.05, ly, "dark", 6);
  }
}

/**
 * Ornate upper-floor anime balcony with slatted balusters, glowing handrail, and corner lantern.
 */
export function addAnimeBalcony(B, f, bx, bw, by, z1, style) {
  const depth = 1.25;
  // Stepped dark floor slab with bracket supports
  B.box(f, bx - 0.1, bx + bw + 0.1, by - 0.18, by, z1, z1 + depth, { side: "dark", top: "concreteDark" }, "unit");
  for (const x of [bx + 0.25, bx + bw - 0.25]) {
    B.box(f, x - 0.08, x + 0.08, by - 0.55, by - 0.18, z1, z1 + depth * 0.65, "wood", "unit");
  }
  // Slatted vertical anime railing + top glowing bar
  const railTop = by + 0.96;
  B.box(f, bx, bx + bw, railTop - 0.08, railTop, z1 + depth - 0.08, z1 + depth + 0.02, "dark", "unit");
  B.box(f, bx, bx + bw, railTop, railTop + 0.06, z1 + depth - 0.04, z1 + depth + 0.03, style.neon, "unit");
  // Side rails
  for (const x of [bx, bx + bw - 0.08]) {
    B.box(f, x, x + 0.08, railTop - 0.08, railTop, z1, z1 + depth, "dark", "unit");
  }
  const posts = Math.max(3, Math.min(7, Math.round(bw * 1.4)));
  for (let i = 0; i <= posts; i++) {
    const px = bx + (bw - 0.06) * (i / posts);
    B.box(f, px, px + 0.06, by, railTop - 0.06, z1 + depth - 0.06, z1 + depth, "metal", "unit");
  }
  // Corner glowing lantern
  B.cyl(f, bx + bw - 0.16, z1 + depth - 0.12, 0.13, 0.14, railTop + 0.06, railTop + 0.36, style.lantern, 6);
}

/**
 * Tall glowing vertical neon-ink holo-banner hanging from an upper bracket arm on the street face.
 */
export function addHoloBanner(B, f, hw, hd, y0, y1, side, colIdx, style) {
  const x = side * (hw - 0.25);
  const zIn = hd + 0.35;
  const zOut = hd + 1.45;
  // Bracket arm at top & bottom
  B.box(f, x - 0.06, x + 0.06, y1, y1 + 0.12, hd, zOut + 0.12, "dark", "unit");
  B.box(f, x - 0.05, x + 0.05, y0 - 0.10, y0, hd, zOut + 0.08, "dark", "unit");
  B.box(f, x - 0.07, x + 0.07, y1 + 0.02, y1 + 0.10, zOut + 0.02, zOut + 0.16, style.neon, "unit");

  // Double-sided vertical holo-banner quad sampled from 4-column holoBanner atlas
  const u0 = (colIdx % 4) / 4 + 0.01;
  const u1 = ((colIdx % 4) + 1) / 4 - 0.01;
  const uv = [[u0, 0.02], [u1, 0.02], [u1, 0.98], [u0, 0.98]];
  const A = B.acc("holoBanner");
  const a = f.p(x, y0, zIn), b = f.p(x, y0, zOut), c = f.p(x, y1, zOut), d = f.p(x, y1, zIn);
  A.quad(a, b, c, d, f.v(side, 0, 0), uv);
  A.quad(b, a, d, c, f.v(-side, 0, 0), uv);
}
