/* Session 46: Open-sightline distant cel-shaded megacity & elevated outer skyrail viaduct.
   - Calibrated directly to the default gameplay camera's +4°..+18° sky band with natural silhouette breathing room
     so stepped tower crowns, spires, twin-tower skybridges, and the outer skyrail viaduct read crisply against
     open twilight sky from Neon Plaza (desktop & phone portrait), Skyrail Steps deck, and Sealed Crossing.
   - Purely visual (zero colliders) and merged into existing skyline material batches (0 extra draw calls).
   - No new lore, names, text or places. */
import { Builder, Frame } from "./geo.js";

function makeRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function angDiff(a, b) {
  const d = a - b;
  return Math.atan2(Math.sin(d), Math.cos(d));
}

export function buildHorizon(THREE, root, M, signCell, owned) {
  const rand = makeRand(20261225);
  const S = new Builder(THREE);
  const colors = [];

  function pushVertColor(before, haze, winLit, warmTint) {
    const after = S.acc("sky").p.length;
    for (let i = before; i < after; i += 3) colors.push(haze, winLit, warmTint);
  }

  const exitAng = Math.atan2(-53, 0);      // -PI/2 (north: Neon Plaza & Sealed Crossing vista)
  const skyrailAng = -0.17;                // east / ENE overlook from Skyrail Steps deck

  /* ---- 1. Outer-district midground silhouettes (r = 86..112 m, h = 11..20 m) ----
     Skipped across the open north & east vista corridors so they frame, never block, the viaduct & megacity. */
  const outerCount = 52;
  for (let i = 0; i < outerCount; i++) {
    const a = (i / outerCount) * Math.PI * 2 + (rand() - 0.5) * 0.04;
    if (Math.abs(angDiff(a, exitAng)) < 0.28) continue;
    if (Math.abs(angDiff(a, skyrailAng)) < 0.28) continue;

    const r = 86 + rand() * 24;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const yaw = Math.atan2(-x, -z);
    const w = 10 + rand() * 9;
    const d = 9 + rand() * 8;
    const h = 11 + rand() * 9;
    const haze = 0.12 + ((r - 86) / 24) * 0.08;
    const warm = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(a * 1.5 + 0.6));
    const f = new Frame(x, z, yaw);

    let b = S.acc("sky").p.length;
    S.box(f, -w / 2, w / 2, 0, h, -d / 2, d / 2, { side: "sky", top: "sky" }, { su: 14, sv: 18, ou: rand() * 4, ov: rand() });
    pushVertColor(b, haze, 0.72 + rand() * 0.28, warm);

    b = S.acc("sky").p.length;
    S.box(f, -w / 2 - 1.1, w / 2 + 1.1, h - 0.4, h + 0.35, -d / 2 - 1.1, d / 2 + 1.1, { side: "sky", top: "sky" }, "unit");
    if (rand() < 0.6) {
      const pw = w * (0.45 + rand() * 0.24), pd = d * (0.45 + rand() * 0.22), ph = 2.2 + rand() * 3.5;
      S.box(f, -pw / 2, pw / 2, h + 0.35, h + ph, -pd / 2, pd / 2, { side: "sky", top: "sky" }, { su: 18, sv: 20, ou: rand() * 2, ov: 0 });
      if (rand() < 0.5) S.cyl(f, pw * 0.22, 0, 0.15, 0.06, h + ph, h + ph + 4.0 + rand() * 3.5, "sky", 5);
    }
    pushVertColor(b, haze * 0.85, 0.0, warm);

    const neonCol = ["neonViolet", "neonCyan", "neonPink"][i % 3];
    if (rand() < 0.55) {
      S.box(f, -w * 0.38, w * 0.38, h - 0.7, h - 0.3, d / 2 + 0.15, d / 2 + 0.42, neonCol, "unit");
    }
  }

  /* ---- 2. Elevated outer skyrail viaduct (r = 96 m, y = 12.2 m) ----
     Curves across the midground below the distant megacity skyline so all 3 depth planes separate cleanly. */
  {
    const vr = 96, vy = 12.2, segs = 40;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const x0 = Math.cos(a0) * vr, z0 = Math.sin(a0) * vr;
      const x1 = Math.cos(a1) * vr, z1 = Math.sin(a1) * vr;
      const mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5;
      const len = Math.hypot(x1 - x0, z1 - z0);
      const yaw = Math.atan2(x1 - x0, z1 - z0);
      const vf = new Frame(mx, mz, yaw);
      const before = S.acc("sky").p.length;
      S.box(vf, -2.0, 2.0, vy, vy + 1.25, -len * 0.53, len * 0.53, { side: "sky", top: "sky" }, "unit");
      S.box(vf, -2.15, -1.85, vy + 1.2, vy + 2.0, -len * 0.53, len * 0.53, { side: "sky", top: "sky" }, "unit");
      S.box(vf, 1.85, 2.15, vy + 1.2, vy + 2.0, -len * 0.53, len * 0.53, { side: "sky", top: "sky" }, "unit");
      if (i % 2 === 0) {
        S.box(vf, -0.95, 0.95, 0, vy, -1.0, 1.0, { side: "sky", top: "sky" }, "unit");
        S.box(vf, -2.3, 2.3, vy - 1.0, vy + 0.1, -1.3, 1.3, { side: "sky", top: "sky" }, "unit");
        S.box(vf, -2.1, -1.85, vy + 1.95, vy + 4.9, -0.22, 0.22, { side: "sky", top: "sky" }, "unit");
        S.box(vf, 1.85, 2.1, vy + 1.95, vy + 4.9, -0.22, 0.22, { side: "sky", top: "sky" }, "unit");
        S.box(vf, -2.25, 2.25, vy + 4.65, vy + 5.05, -0.26, 0.26, { side: "sky", top: "sky" }, "unit");
      }
      pushVertColor(before, 0.14, 0.0, 0.35);
      const railCol = i % 3 === 0 ? "neonViolet" : "neonCyan";
      S.box(vf, -2.26, -2.06, vy + 0.5, vy + 0.88, -len * 0.51, len * 0.51, railCol, "unit");
      S.box(vf, 2.06, 2.26, vy + 0.5, vy + 0.88, -len * 0.51, len * 0.51, railCol, "unit");
      if (i % 2 === 0) {
        S.box(vf, -2.25, 2.25, vy + 5.02, vy + 5.24, -0.2, 0.2, "neonCyan", "unit");
      }
    }
    // 2 sleek glowing distant skyrail shuttles framed cleanly along the north & east overlook arcs
    for (const [ang, col] of [[-Math.PI / 2 - 0.09, "neonPink"], [-0.28, "neonCyan"]]) {
      const sx = Math.cos(ang) * vr, sz = Math.sin(ang) * vr;
      const yaw = Math.atan2(-Math.sin(ang), Math.cos(ang));
      const tf = new Frame(sx, sz, yaw);
      const before = S.acc("sky").p.length;
      S.box(tf, -1.35, 1.35, vy + 1.3, vy + 3.25, -8.0, 8.0, { side: "sky", top: "sky" }, "unit");
      pushVertColor(before, 0.06, 0.0, 0.5);
      S.box(tf, -1.46, 1.46, vy + 2.15, vy + 2.6, -7.4, 7.4, col, "unit");
      S.box(tf, -1.4, 1.4, vy + 1.55, vy + 1.85, -8.1, 8.1, "neonCyan", "unit");
    }
  }

  /* ---- 3. Sealed Crossing North Vista Avenue (z = -78..-126) ----
     Receding flanking towers & slim high transit gantries framing the open Sealed Crossing gate window. */
  {
    const zs = [-78, -106];
    for (let idx = 0; idx < zs.length; idx++) {
      const z = zs[idx];
      const span = 18.0 + idx * 4.0;
      const archH = 14.5 + idx * 3.5;
      const haze = 0.16 + idx * 0.07;
      const gf = new Frame(0, z, 0);
      const before = S.acc("sky").p.length;
      for (const s of [-1, 1]) {
        S.box(gf, s * span - 3.8, s * span + 3.8, 0, archH + 7 + idx * 4, -3.8, 3.8, { side: "sky", top: "sky" }, { su: 14, sv: 18 });
        S.box(gf, s * span - 4.6, s * span + 4.6, archH + 3.5 + idx * 2, archH + 4.2 + idx * 2, -4.6, 4.6, { side: "sky", top: "sky" }, "unit");
      }
      S.box(gf, -span + 3.6, span - 3.6, archH, archH + 1.0, -0.8, 0.8, { side: "sky", top: "sky" }, "unit");
      pushVertColor(before, haze, 0.80, 0.55);
      S.box(gf, -span + 4.0, span - 4.0, archH + 0.3, archH + 0.65, 0.82, 1.05, idx % 2 === 0 ? "neonViolet" : "neonCyan", "unit");
    }
  }

  /* ---- 4. Layered distant cel-shaded megacity skyline (r = 138..330 m) ----
     Sculpted with natural skyline valleys so open twilight sky, stars & clouds breathe above the stepped
     crowns, spires & twin-tower skybridges from all 3 viewpoints (desktop & phone portrait). */
  const towers = [];
  const layers = [
    [138, 174, 46, 15, 27, 0.22],
    [184, 248, 56, 26, 46, 0.40],
    [258, 330, 48, 38, 62, 0.58],
  ];
  for (const [r0, r1, n, hmin, hmax, haze] of layers) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (rand() - 0.5) * 0.08;
      // Leave crisp breathing gaps right beside the central north & east hero clusters so hero silhouettes pop against sky
      if (r0 < 180 && (Math.abs(angDiff(a, exitAng)) < 0.14 || Math.abs(angDiff(a, skyrailAng)) < 0.14)) continue;
      const r = r0 + rand() * (r1 - r0);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const w = 10 + rand() * 13, d = 10 + rand() * 13, h = hmin + rand() * (hmax - hmin);
      towers.push([x, z, w, d, h, haze, a, false]);
    }
  }

  // Hero megatowers intentionally composed along the 3 key sightlines (plus 360° anchors)
  towers.push(
    // North Hero Cluster — visible from Neon Plaza (desktop & phone portrait) and Sealed Crossing
    [2, -245, 22, 22, 50, 0.34, -Math.PI / 2, true],     // Central North Megaspire (crown ~65m, spire ~76m)
    [-34, -218, 19, 19, 44, 0.30, -1.72, true],          // NW Hero Tower (frames left of Fracture on phone!)
    [35, -222, 19, 19, 46, 0.32, -1.41, true],           // NE Hero Tower (frames right of Fracture on phone!)
    [-82, -205, 19, 19, 42, 0.36, -1.94, true],          // Far NW flanking tower
    [86, -206, 19, 19, 43, 0.36, -1.18, true],           // Far NE flanking tower
    // East / ENE Hero Cluster — framed right above the outer viaduct from Skyrail Steps deck
    [224, -76, 20, 20, 48, 0.34, -0.33, true],           // ENE Megaspire (crown ~63m, spire ~74m)
    [238, -20, 19, 19, 44, 0.32, -0.08, true],           // East Hero Tower
    [212, 36, 18, 18, 40, 0.36, 0.17, true],             // ESE Hero Tower
    // West / South 360° anchors
    [-205, -56, 20, 20, 48, 0.36, -2.87, true],
    [-195, 76, 21, 21, 46, 0.38, 2.76, true],
    [112, 200, 19, 19, 44, 0.40, 1.06, true]
  );

  for (const [x, z, w, d, h, haze, a, hero] of towers) {
    const f = new Frame(x, z, Math.atan2(-x, -z));
    const warm = 0.25 + 0.65 * (0.5 + 0.5 * Math.sin(a * 1.0 + 0.8));
    const before = S.acc("sky").p.length;
    const su = hero ? 16 : 15, sv = hero ? 20 : 19;
    S.box(f, -w / 2, w / 2, 0, h, -d / 2, d / 2, { side: "sky", top: "sky" }, { su, sv, ou: rand() * 4, ov: rand() });
    if (hero) {
      S.box(f, -w / 2 + 2.6, w / 2 - 2.6, h, h + 9.0, -d / 2 + 2.6, d / 2 - 2.6, { side: "sky", top: "sky" }, { su: 20, sv: 24 });
      S.box(f, -w / 2 + 5.2, w / 2 - 5.2, h + 9.0, h + 15.0, -d / 2 + 5.2, d / 2 - 5.2, { side: "sky", top: "sky" }, "unit");
      pushVertColor(before, haze, 1.0, warm);
      for (let k = 0; k < 3; k++) {
        const yRing = h + 1.8 + k * 2.9;
        S.box(f, -w / 2 + 2.1, w / 2 - 2.1, yRing, yRing + 0.75, -d / 2 + 2.1, d / 2 - 2.1, ["neonCyan", "neonPink", "neonViolet"][k], "unit");
      }
      for (const sx of [-1, 1]) {
        S.box(f, sx * (w / 2 - 0.55) - 0.3, sx * (w / 2 - 0.55) + 0.3, h * 0.25, h - 0.5, d / 2 + 0.05, d / 2 + 0.4, sx < 0 ? "neonCyan" : "neonPink", "unit");
      }
      S.cyl(f, 0, 0, 0.55, 0.16, h + 15.0, h + 26.5, "neonPink", 6);
      S.panel(f, -w / 2 + 1.4, w / 2 - 1.4, h * 0.52, h * 0.52 + w * 0.58, d / 2 + 0.5, "sign", signCell(Math.floor(rand() * 16)));
    } else {
      if (rand() < 0.52) {
        const sh = 4.0 + rand() * 7.5;
        S.box(f, -w * 0.34, w * 0.34, h, h + sh, -d * 0.34, d * 0.34, { side: "sky", top: "sky" }, { su: 18, sv: 22 });
        if (rand() < 0.45) S.cyl(f, 0, 0, 0.35, 0.10, h + sh, h + sh + 6.5 + rand() * 5.5, "sky", 5);
      }
      pushVertColor(before, haze, 0.80 + rand() * 0.20, warm);
      if (rand() < 0.48) {
        S.box(f, -w / 2, w / 2, h - 0.95, h - 0.3, d / 2, d / 2 + 0.4, ["neonCyan", "neonPink", "neonViolet"][Math.floor(rand() * 3)], "unit");
      }
    }
  }

  // Iconic Twin-Tower Skybridges framed cleanly against open twilight sky
  const skybridges = [
    [-34, -218, 2, -245, 31, "neonCyan"],   // North-West <-> Central North
    [2, -245, 35, -222, 28, "neonPink"],    // Central North <-> North-East
    [224, -76, 238, -20, 30, "neonCyan"],   // Skyrail Steps East Twin-Tower Skybridge
  ];
  for (const [ax, az, bx, bz, y, col] of skybridges) {
    const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
    const dist = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az);
    const sf = new Frame(mx, mz, yaw);
    const before = S.acc("sky").p.length;
    S.box(sf, -1.8, 1.8, y, y + 3.0, -dist * 0.46, dist * 0.46, { side: "sky", top: "sky" }, "unit");
    pushVertColor(before, 0.28, 0.2, 0.55);
    S.box(sf, -2.0, 2.0, y + 0.65, y + 1.35, -dist * 0.45, dist * 0.45, col, "unit");
  }

  S.acc("sky").c = colors;

  const uTime = { value: 0 };
  const skyMat = new THREE.MeshBasicMaterial({
    map: M.facade1.emissiveMap,
    color: "#ffffff",
    vertexColors: true,
    fog: false,
  });
  const fragColorChunk = [
    "float hz = vColor.r;",
    "float winLit = vColor.g;",
    "float warmT = vColor.b;",
    "float shimmer = 0.94 + 0.06 * sin(uTime * 1.4 + vH * 0.22);",
    "vec3 baseBody = mix(vec3(0.068, 0.052, 0.155), vec3(0.115, 0.072, 0.205), warmT);",
    "vec3 winGlow = diffuseColor.rgb * (1.28 * winLit * shimmer);",
    "vec3 rim = vec3(0.28, 0.36, 0.62) * step(0.55, vUp) * (1.0 - hz * 0.45);",
    "float lowHaze = 1.0 - smoothstep(4.0, 32.0, vH);",
    "vec3 hazeCol = mix(uHazeHigh, mix(uHazeLow, uWarmGlow, warmT * 0.55), lowHaze);",
    "vec3 bodyHazed = mix(baseBody + rim, hazeCol, clamp(hz * 0.48 + lowHaze * 0.30, 0.0, 0.66));",
    "diffuseColor.rgb = bodyHazed + winGlow * (1.0 - hz * 0.35);",
  ].join("\n");
  skyMat.onBeforeCompile = (sh) => {
    sh.uniforms.uHazeLow = { value: new THREE.Color("#4a2868") };
    sh.uniforms.uHazeHigh = { value: new THREE.Color("#212b58") };
    sh.uniforms.uWarmGlow = { value: new THREE.Color("#6e367a") };
    sh.uniforms.uTime = uTime;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vH; varying float vUp;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvH = (modelMatrix * vec4(transformed,1.0)).y; vUp = normal.y;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uHazeLow, uHazeHigh, uWarmGlow; uniform float uTime; varying float vH; varying float vUp;")
      .replace("#include <color_fragment>", fragColorChunk);
  };

  const meshes = S.build(
    { sky: skyMat, neonPink: M.neonPink, neonCyan: M.neonCyan, neonViolet: M.neonViolet, neonRed: M.neonRed, sign: M.sign },
    root
  );
  for (const m of meshes) {
    if (m.material !== skyMat) {
      m.material = m.material.clone();
      m.material.fog = false;
      owned.push(m.material);
    }
  }
  owned.push(skyMat);

  return { update(t) { uTime.value = t; } };
}
