/* Session 45: Static silhouettes beyond the Lowline boundary (design 2d) + layered distant skyline depth.
   - Outer-district silhouettes (r = 80..118 m): tiered anime-cyberpunk rooftops, pitched eaves, catwalk bridges,
     rooftop masts/tanks, glowing alley slits, an elevated outer skyrail viaduct loop, and a framed Sealed Crossing
     vista avenue to the north.
   - Distant skyline (r = 122..345 m): stepped megatowers, skybridges, angled spires, neon crowns, and two-tone
     twilight atmospheric perspective.
   - Purely visual (zero colliders) and merged into the existing skyline material batches (no extra draw calls).
   - No new lore, names, text or places. */
import { Builder, Frame } from "./geo.js";

function makeRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildHorizon(THREE, root, M, signCell, owned) {
  const rand = makeRand(20261224);
  const S = new Builder(THREE);
  const colors = [];

  function pushVertColor(before, haze, winLit, warmTint) {
    const after = S.acc("sky").p.length;
    for (let i = before; i < after; i += 3) colors.push(haze, winLit, warmTint);
  }

  /* ---- 1. Outer-district static silhouettes just beyond the Lowline boundary (r = 84..114 m) ---- */
  const exitAng = Math.atan2(-53, 0);
  const outerCount = 54;
  const outerBlocks = [];
  for (let i = 0; i < outerCount; i++) {
    const a = (i / outerCount) * Math.PI * 2 + (rand() - 0.5) * 0.04;
    let da = a - exitAng;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    if (Math.abs(da) < 0.14) continue;

    const r = 84 + rand() * 26;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const yaw = Math.atan2(-x, -z);
    const w = 10 + rand() * 11;
    const d = 9 + rand() * 9;
    const h = 46 + rand() * 34; /* GG-54: taller so rooftops clear the boundary blocks */
    const haze = 0.06 + ((r - 84) / 26) * 0.08; /* GG-54: less haze so silhouettes read */
    const warm = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(a * 1.5 + 0.6));
    const f = new Frame(x, z, yaw);
    outerBlocks.push({ x, z, a, r, w, d, h, f, haze, warm });

    let b = S.acc("sky").p.length;
    S.box(f, -w / 2, w / 2, 0, h, -d / 2, d / 2, { side: "sky", top: "sky" }, { su: 18, sv: 24, ou: rand() * 4, ov: rand() });
    pushVertColor(b, haze, 0.55 + rand() * 0.35, warm);

    b = S.acc("sky").p.length;
    const eaveY = h;
    S.box(f, -w / 2 - 1.4, w / 2 + 1.4, eaveY - 0.5, eaveY + 0.45, -d / 2 - 1.4, d / 2 + 1.4, { side: "sky", top: "sky" }, "unit");
    if (rand() < 0.72) {
      const pw = w * (0.45 + rand() * 0.28), pd = d * (0.45 + rand() * 0.25), ph = 3.5 + rand() * 6.5;
      S.box(f, -pw / 2, pw / 2, eaveY + 0.4, eaveY + ph, -pd / 2, pd / 2, { side: "sky", top: "sky" }, { su: 22, sv: 26, ou: rand() * 2, ov: 0 });
      S.box(f, -pw / 2 - 1.0, pw / 2 + 1.0, eaveY + ph - 0.3, eaveY + ph + 0.35, -pd / 2 - 1.0, pd / 2 + 1.0, { side: "sky", top: "sky" }, "unit");
      if (rand() < 0.55) {
        S.cyl(f, pw * 0.22, 0, 0.18, 0.08, eaveY + ph, eaveY + ph + 7 + rand() * 8, "sky", 5);
      } else {
        S.cyl(f, -pw * 0.2, 0, 1.35, 1.35, eaveY + ph + 0.3, eaveY + ph + 3.1, "sky", 7);
      }
    }
    pushVertColor(b, haze * 0.85, 0.0, warm);

    const neonCol = ["neonViolet", "neonCyan", "neonPink"][i % 3];
    if (rand() < 0.48) {
      S.box(f, -w * 0.38, w * 0.38, eaveY - 0.7, eaveY - 0.35, d / 2 + 0.15, d / 2 + 0.45, neonCol, "unit");
    }
    if (rand() < 0.35) {
      S.box(f, w / 2 + 0.8, w / 2 + 1.4, 1.5, 8.5, d * 0.1, d * 0.3, i % 2 ? "neonViolet" : "neonCyan", "unit");
    }
  }

  for (let i = 0; i < outerBlocks.length - 1; i += 3) {
    const A = outerBlocks[i], B = outerBlocks[i + 1];
    const dist = Math.hypot(B.x - A.x, B.z - A.z);
    if (dist < 10 || dist > 28) continue;
    const mx = (A.x + B.x) * 0.5, mz = (A.z + B.z) * 0.5;
    const yaw = Math.atan2(B.x - A.x, B.z - A.z);
    const y = Math.min(A.h, B.h) * 0.72;
    const bf = new Frame(mx, mz, yaw);
    const before = S.acc("sky").p.length;
    S.box(bf, -1.2, 1.2, y, y + 1.9, -dist * 0.48, dist * 0.48, { side: "sky", top: "sky" }, "unit");
    pushVertColor(before, (A.haze + B.haze) * 0.5, 0.0, A.warm);
    S.box(bf, -1.25, -1.12, y + 0.15, y + 0.42, -dist * 0.45, dist * 0.45, i % 2 ? "neonCyan" : "neonViolet", "unit");
  }

  /* ---- 2. Elevated outer skyrail viaduct curving beyond the boundary (r = 96 m, y = 13.5 m) ---- */
  {
    const vr = 96, vy = 41.0, segs = 36; /* GG-54: raised above the boundary roofline */
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      if (a0 > 2.25 && a0 < 2.85) continue;
      const x0 = Math.cos(a0) * vr, z0 = Math.sin(a0) * vr;
      const x1 = Math.cos(a1) * vr, z1 = Math.sin(a1) * vr;
      const mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5;
      const len = Math.hypot(x1 - x0, z1 - z0);
      const yaw = Math.atan2(x1 - x0, z1 - z0);
      const vf = new Frame(mx, mz, yaw);
      const before = S.acc("sky").p.length;
      S.box(vf, -1.9, 1.9, vy, vy + 1.25, -len * 0.52, len * 0.52, { side: "sky", top: "sky" }, "unit");
      S.box(vf, -2.05, -1.75, vy + 1.2, vy + 2.1, -len * 0.52, len * 0.52, { side: "sky", top: "sky" }, "unit");
      S.box(vf, 1.75, 2.05, vy + 1.2, vy + 2.1, -len * 0.52, len * 0.52, { side: "sky", top: "sky" }, "unit");
      if (i % 2 === 0) {
        S.box(vf, -1.05, 1.05, 0, vy, -1.1, 1.1, { side: "sky", top: "sky" }, "unit");
        S.box(vf, -2.3, 2.3, vy - 1.2, vy + 0.1, -1.35, 1.35, { side: "sky", top: "sky" }, "unit");
        S.box(vf, -2.1, -1.8, vy + 2.0, vy + 6.4, -0.25, 0.25, { side: "sky", top: "sky" }, "unit");
        S.box(vf, 1.8, 2.1, vy + 2.0, vy + 6.4, -0.25, 0.25, { side: "sky", top: "sky" }, "unit");
        S.box(vf, -2.2, 2.2, vy + 6.1, vy + 6.6, -0.3, 0.3, { side: "sky", top: "sky" }, "unit");
      }
      pushVertColor(before, 0.24, 0.0, 0.35);
      S.box(vf, -2.12, -1.96, vy + 0.55, vy + 0.85, -len * 0.5, len * 0.5, i % 4 === 0 ? "neonViolet" : "neonCyan", "unit");
    }
  }

  /* ---- 3. Sealed Crossing North Vista Avenue (z = -74..-134) ---- */
  {
    const zs = [-74, -94, -114, -134];
    for (let idx = 0; idx < zs.length; idx++) {
      const z = zs[idx];
      const span = 12 + idx * 2.2;
      const archH = 30 + idx * 6.0; /* GG-54 */
      const haze = 0.22 + idx * 0.08;
      const gf = new Frame(0, z, 0);
      const before = S.acc("sky").p.length;
      for (const s of [-1, 1]) {
        S.box(gf, s * span - 4.5, s * span + 4.5, 0, archH + 22 + idx * 6, -4.5, 4.5, { side: "sky", top: "sky" }, { su: 20, sv: 24 });
        S.box(gf, s * span - 5.6, s * span + 5.6, archH + 9.8 + idx * 4, archH + 10.6 + idx * 4, -5.6, 5.6, { side: "sky", top: "sky" }, "unit");
      }
      S.box(gf, -span + 4.2, span - 4.2, archH, archH + 1.8, -1.2, 1.2, { side: "sky", top: "sky" }, "unit");
      pushVertColor(before, Math.min(haze, 0.14), 0.6, 0.55);
      S.box(gf, -span + 4.8, span - 4.8, archH + 0.5, archH + 0.85, 1.22, 1.45, idx % 2 === 0 ? "neonViolet" : "neonCyan", "unit");
    }
  }

  /* ---- 4. Layered distant skyline (r = 122..345 m) with stepped megatowers & skybridges ---- */
  const towers = [];
  const layers = [
    [122, 165, 58, 32, 78, 0.40],
    [172, 240, 66, 48, 130, 0.62],
    [250, 345, 52, 70, 185, 0.82],
  ];
  for (const [r0, r1, n, hmin, hmax, haze] of layers) {
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2, r = r0 + rand() * (r1 - r0);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const w = 11 + rand() * 18, d = 11 + rand() * 18, h = hmin + rand() * (hmax - hmin);
      towers.push([x, z, w, d, h, haze, a, false]);
    }
  }
  towers.push(
    [0, -178, 28, 28, 225, 0.46, -Math.PI / 2, true],
    [-44, -155, 25, 25, 205, 0.44, -2.0, true],
    [48, -185, 22, 22, 178, 0.54, -1.2, true],
    [152, -68, 24, 24, 168, 0.54, -0.4, true],
    [-142, 58, 26, 26, 158, 0.58, 2.7, true],
    [92, 152, 22, 22, 148, 0.60, 1.0, true],
    [-112, -120, 24, 24, 172, 0.52, -2.3, true]
  );

  for (const [x, z, w, d, h, haze, a, hero] of towers) {
    const f = new Frame(x, z, Math.atan2(-x, -z));
    const warm = 0.25 + 0.65 * (0.5 + 0.5 * Math.sin(a * 1.0 + 0.8));
    const before = S.acc("sky").p.length;
    S.box(f, -w / 2, w / 2, 0, h, -d / 2, d / 2, { side: "sky", top: "sky" }, { su: 19.2 * 1.6, sv: 25.6 * 1.6, ou: rand() * 4, ov: rand() });
    if (hero) {
      S.box(f, -w / 2 + 3.2, w / 2 - 3.2, h, h + 24, -d / 2 + 3.2, d / 2 - 3.2, { side: "sky", top: "sky" }, { su: 30, sv: 40 });
      S.box(f, -w / 2 + 6.5, w / 2 - 6.5, h + 24, h + 40, -d / 2 + 6.5, d / 2 - 6.5, { side: "sky", top: "sky" }, "unit");
      pushVertColor(before, haze, 0.95, warm);
      for (let k = 0; k < 4; k++) {
        S.box(f, -w / 2 + 2.7, w / 2 - 2.7, h + 5 + k * 5.2, h + 5.75 + k * 5.2, -d / 2 + 2.7, d / 2 - 2.7, ["neonPink", "neonCyan", "neonViolet", "neonCyan"][k], "unit");
      }
      S.cyl(f, 0, 0, 0.7, 0.22, h + 40, h + 76, "neonRed", 6);
      S.panel(f, -w / 2 + 1, w / 2 - 1, h * 0.54, h * 0.54 + w * 0.72, d / 2 + 0.55, "sign", signCell(Math.floor(rand() * 16)));
    } else {
      if (rand() < 0.45) {
        const sh = 8 + rand() * 18;
        S.box(f, -w * 0.34, w * 0.34, h, h + sh, -d * 0.34, d * 0.34, { side: "sky", top: "sky" }, { su: 26, sv: 34 });
        if (rand() < 0.4) S.cyl(f, 0, 0, 0.45, 0.14, h + sh, h + sh + 14 + rand() * 12, "sky", 5);
      }
      pushVertColor(before, haze, 0.75 + rand() * 0.25, warm);
      if (rand() < 0.38) {
        S.box(f, -w / 2, w / 2, h - 1.3, h - 0.55, d / 2, d / 2 + 0.35, ["neonPink", "neonCyan", "neonViolet"][Math.floor(rand() * 3)], "unit");
      }
    }
  }

  // Twin-tower skybridge between north-west hero megatowers
  {
    const ax = -44, az = -155, bx = 0, bz = -178;
    const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
    const dist = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az);
    const sf = new Frame(mx, mz, yaw);
    const before = S.acc("sky").p.length;
    S.box(sf, -2.4, 2.4, 128, 134, -dist * 0.45, dist * 0.45, { side: "sky", top: "sky" }, "unit");
    pushVertColor(before, 0.46, 0.2, 0.6);
    S.box(sf, -2.55, 2.55, 129.5, 130.6, -dist * 0.43, dist * 0.43, "neonCyan", "unit");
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
    "float shimmer = 0.94 + 0.06 * sin(uTime * 1.4 + vH * 0.17);",
    "vec3 baseBody = mix(vec3(0.105, 0.080, 0.190), vec3(0.140, 0.095, 0.215), warmT); /* GG-54: lift silhouette body so it separates from foreground blocks */",
    "vec3 baseC = baseBody + diffuseColor.rgb * (0.92 * winLit * shimmer);",
    "baseC += vec3(0.13, 0.14, 0.24) * smoothstep(0.5, 0.95, vUp) * (1.0 - hz * 0.5);",
    "float lowHaze = 1.0 - smoothstep(0.0, 95.0, vH);",
    "vec3 hazeCol = mix(uHazeHigh, mix(uHazeLow, uWarmGlow, warmT * 0.6), lowHaze);",
    "diffuseColor.rgb = mix(baseC, hazeCol, clamp(hz * 0.55 + lowHaze * 0.22, 0.0, 0.80));",
  ].join("\n");
  skyMat.onBeforeCompile = (sh) => {
    sh.uniforms.uHazeLow = { value: new THREE.Color("#3b2354") };
    sh.uniforms.uHazeHigh = { value: new THREE.Color("#1c2448") };
    sh.uniforms.uWarmGlow = { value: new THREE.Color("#5a2d66") };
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
