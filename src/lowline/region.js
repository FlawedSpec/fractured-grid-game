import { buildPlazaArt } from "./plaza_art.js";
import { streetFace, routePost } from "./streetscape.js";
import { pickDistrictStyle, addSweepingEave, addAnimeCrownRoof, addAnimeCanopy, addAnimeBalcony, addHoloBanner } from "./anime_arch.js";
import { buildDistricts } from "./districts.js";
import { buildLandmarks } from "./landmarks.js";
import { buildDressing } from "./dressing.js"; /* Session 43 */
/* Lowline / Neon Plaza: a radius-57 playable district around The Fracture with six landmarks,
   street-oriented cyberpunk blocks, wet reflective ground, boundary shutters and a layered skyline.
   buildLowline(...) -> { root, colliders, heightAt, update(dt, t, camera), env, reflectHide, landmarks, anchors, dispose } */
import { Builder, Frame } from "./geo.js";
import { makeMaterials } from "./materials.js";
import { createSky } from "./sky.js";
import { rand, reseed, cv, tex } from "./textures.js";
import { RADIUS, LANDMARKS, NODES, PATHS, DECK, BEACONS, DRONE_POCKETS, segDist, pathDist, nearestPath, heightAt } from "./layout.js";

/* Additive light volume with view-angle fade on the silhouette and a vertical fade (uv.y = 0 bottom). */
export function softBeam(THREE, color, k = 1, topFade = 0.0) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: color }, uK: { value: k }, uTop: { value: topFade } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    vertexShader: `varying vec3 vN; varying vec3 vV; varying float vY;
      void main(){ mat4 m = modelMatrix;
        #ifdef USE_INSTANCING
          m = m * instanceMatrix;
        #endif
        vec4 wp = m * vec4(position, 1.0); vec4 mv = viewMatrix * wp;
        vN = normalize((viewMatrix * vec4(mat3(m) * normal, 0.0)).xyz); vV = -mv.xyz; vY = uv.y; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uK, uTop; varying vec3 vN; varying vec3 vV; varying float vY;
      void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float a = pow(f, 2.5) * mix(smoothstep(0.0, 1.0, vY), 1.0 - smoothstep(0.6, 1.0, vY) * 0.0, 0.0);
        a *= (1.0 - smoothstep(1.0 - uTop, 1.0, vY));
        gl_FragColor = vec4(uColor * a * uK, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment> }`
  });
}

export function buildLowline({ THREE, renderer, toonGradient, quality = "high", npcs = [] }) {
  const root = new THREE.Group(); root.name = "Lowline";
  const M = makeMaterials(THREE, toonGradient);
  const B = new Builder(THREE);
  const colliders = [];
  const animated = [];
  const owned = [];
  let ctag = "";
  const box = (x, z, hx, hz, yaw = 0) => colliders.push(yaw ? { x, z, hx, hz, c: Math.cos(yaw), s: Math.sin(yaw), t: ctag } : { x, z, hx, hz, t: ctag });
  const circle = (x, z, r) => colliders.push({ x, z, r, t: ctag });
  const W = new Frame();
  reseed(20261203);

  /* ---------------- sky, fog colours, lights ---------------- */
  const sky = createSky(THREE, { compact:quality!=="high" });
  root.add(sky.mesh);
  const hemi = new THREE.HemisphereLight("#788ab9", "#271b31", 1.42); root.add(hemi);
  const moon = new THREE.DirectionalLight("#b9ccff", 1.5);
  moon.position.set(-18, 30, -26); moon.castShadow = quality === "high";
  moon.shadow.mapSize.set(2048, 2048); moon.shadow.bias = -0.0006; moon.shadow.normalBias = 0.03;
  Object.assign(moon.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 90 });
  root.add(moon, moon.target);
  const warmKey = new THREE.DirectionalLight("#ffd5b7", 0.55); warmKey.position.set(14, 30, 18); root.add(warmKey);
  const pl = (color, i, d, x, y, z) => { const l = new THREE.PointLight(color, i, d, 1.6); l.position.set(x, y, z); root.add(l); return l; };
  const fractureLight = pl("#a24dff", 38, 22, 0, 3.2, -4.6);
  const plazaFill = pl("#ff9a5a", 24, 22, 9, 5, 6);
  const plazaFill2 = pl("#2fd8ff", 22, 22, -9, 5, 3);
  const marketLight = pl("#ffa040", 40, 22, -28, 4.2, 8);
  const lanternLight = pl("#ffb46b", 16, 22, 24, 7.5, 29);
  const eyeLight = pl("#dfe9ff", 18, 20, -40, 8.5, -27);
  const deckLight = pl("#35e3ff", 5, 14, 37, 9.5, -23);

  /* ---------------- ground ---------------- */
  const layoutCanvas = (() => {
    const S = 1024, k = S / 128; const [c, g] = cv(S, S);
    const P = (x, z) => [(x + 64) * k, (z + 64) * k];
    g.fillStyle = "#000"; g.fillRect(0, 0, S, S);
    // G: paved walkways (3 m) with kerb halo
    g.lineCap = "round"; g.lineJoin = "round";
    g.globalCompositeOperation = "lighter";
    for (const [width,green] of [[3.75,60],[3.45,75],[3.2,120]]) for (const [a,b] of PATHS) {
      g.strokeStyle = `rgb(0,${green},0)`; g.lineWidth = width*k;
      g.beginPath(); g.moveTo(...P(...a)); g.lineTo(...P(...b)); g.stroke();
    }
    // B: plaza disc + landmark courts
    const disc = (x, z, r, v = 255) => { g.fillStyle = `rgb(0,0,${v})`; g.beginPath(); g.arc(...P(x, z), r * k, 0, Math.PI * 2); g.fill(); };
    disc(0, 0, 15.5); disc(LANDMARKS.market.x, LANDMARKS.market.z, 9, 200); disc(LANDMARKS.lantern.x, LANDMARKS.lantern.z, 11, 200); disc(LANDMARKS.wall.x, LANDMARKS.wall.z, 6, 180);
    // R: puddles, clustered along kerbs and in the plaza
    for (let i = 0; i < 260; i++) {
      let x, z;
      if (i < 30) { const a = rand() * Math.PI * 2, r = 4 + rand() * 11; x = Math.cos(a) * r; z = Math.sin(a) * r; }
      else { const s = PATHS[Math.floor(rand() * PATHS.length)], t = rand(); x = s[0][0] + (s[1][0] - s[0][0]) * t + (rand() - 0.5) * 7; z = s[0][1] + (s[1][1] - s[0][1]) * t + (rand() - 0.5) * 7; }
      const r = (0.5 + rand() * 1.8) * k;
      const gr = g.createRadialGradient(...P(x, z), 0, ...P(x, z), r);
      gr.addColorStop(0, "rgba(255,0,0,1)"); gr.addColorStop(0.65, "rgba(255,0,0,0.85)"); gr.addColorStop(1, "rgba(255,0,0,0)");
      g.fillStyle = gr; g.save(); g.translate(...P(x, z)); g.scale(1 + rand() * 1.6, 1); g.translate(-P(x, z)[0], -P(x, z)[1]);
      g.beginPath(); g.arc(...P(x, z), r, 0, Math.PI * 2); g.fill(); g.restore();
    }
    g.globalCompositeOperation = "source-over";
    const t = tex(THREE, c, false, false); t.flipY = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
  })();
  owned.push(layoutCanvas);
  const tileLoader = new THREE.TextureLoader();
  const tileMap = tileLoader.load("./assets/world/large_floor_tiles_02_diff_2k.jpg"); tileMap.wrapS = tileMap.wrapT = THREE.RepeatWrapping; tileMap.colorSpace = THREE.SRGBColorSpace; tileMap.anisotropy = 4;
  const tileNor = tileLoader.load("./assets/world/large_floor_tiles_02_nor_gl_2k.jpg"); tileNor.wrapS = tileNor.wrapT = THREE.RepeatWrapping; tileNor.anisotropy = 4;
  owned.push(tileMap, tileNor);
  const groundU = { tLayout: { value: layoutCanvas }, tTile: { value: tileMap }, tTileN: { value: tileNor }, tRefl: { value: null }, mRefl: { value: new THREE.Matrix4() }, uReflOn: { value: 0 }, uTime: { value: 0 } };
  const groundMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.6, metalness: 0.0, envMapIntensity: 0.9 });
  groundMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, groundU);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP;").replace("#include <project_vertex>", "#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vWP; uniform sampler2D tLayout, tTile, tTileN, tRefl; uniform mat4 mRefl; uniform float uReflOn, uTime;
        float gPuddle; float gWalk; float gPlaza;`)
      .replace("#include <map_fragment>", `
        vec4 Lx = texture2D(tLayout, vWP.xz / 128.0 + 0.5);
        float edge = smoothstep(56.0, 64.0, length(vWP.xz));
        gPuddle = smoothstep(0.3, 0.75, Lx.r) * (1.0 - edge); gWalk = Lx.g; gPlaza = Lx.b;
        vec3 tA = texture2D(tTile, vWP.xz * 0.30).rgb;
        vec3 tB = texture2D(tTile, vWP.xz * 0.11 + 0.37).rgb;
        float lum = dot(tB, vec3(0.333));
        vec3 asphalt = vec3(0.060, 0.052, 0.085) * (0.55 + 0.9 * lum);
        vec3 paver = tA * vec3(0.36, 0.33, 0.46);
        vec3 plazaC = texture2D(tTile, vWP.xz * 0.2).rgb * vec3(0.46, 0.40, 0.56);
        float pr = length(vWP.xz);
        float joints = abs(fract(pr / 3.0) - 0.5);
        plazaC *= mix(1.0, 0.76, smoothstep(0.408, 0.465, joints));
        vec3 col = mix(asphalt, paver, gWalk);
        col = mix(col, plazaC, gPlaza * (1.0 - gWalk * 0.4));
        float curb = max(0.0, smoothstep(0.15, 0.44, gWalk) - smoothstep(0.58, 0.95, gWalk));
        col += vec3(0.032, 0.043, 0.062) * curb;
        col *= 1.0 - gPuddle * 0.53;
        diffuseColor.rgb *= col;`)
      .replace("#include <roughnessmap_fragment>", `float roughnessFactor = mix(mix(0.8, 0.62, max(gPlaza, gWalk)), 0.22, gPuddle);`)
      .replace("#include <normal_fragment_maps>", `{ vec3 tn = texture2D(tTileN, vWP.xz * 0.30).xyz * 2.0 - 1.0; float k = (1.0 - gPuddle) * 0.6 * max(gWalk, gPlaza);
          normal = normalize(normal + (viewMatrix * vec4(tn.x * k, 0.0, -tn.y * k, 0.0)).xyz); }`)
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>
        reflectedLight.directSpecular *= mix(0.3, 0.75, gPuddle); // soften grazing glints (bloom turns them into white blobs)`)
      .replace("#include <opaque_fragment>", `
        if (uReflOn > 0.5) {
          vec4 rp = mRefl * vec4(vWP, 1.0);
          vec2 ruv = rp.xy / rp.w;
          float rip = sin(vWP.x * 7.0 + uTime * 1.3) * sin(vWP.z * 6.0 - uTime * 1.1);
          ruv.x += rip * 0.0025 * gPuddle + (1.0 - gPuddle) * 0.004 * (texture2D(tTile, vWP.xz * 0.3).r - 0.5);
          vec3 rc = texture2D(tRefl, ruv).rgb;
          vec3 vdir = normalize(cameraPosition - vWP);
          float fr = 0.2 + 0.8 * pow(1.0 - clamp(vdir.y, 0.0, 1.0), 4.0);
          outgoingLight += rc * fr * (0.035 + 0.75 * gPuddle) * (1.0 - edge);
        }
        outgoingLight = min(outgoingLight, vec3(1.4));
        #include <opaque_fragment>`);
  };
  const ground = new THREE.Mesh(new THREE.CircleGeometry(80, 128), groundMat);
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; ground.name = "Lowline ground"; root.add(ground);
  const outerGround = new THREE.Mesh(new THREE.RingGeometry(79.5, 500, 64, 1), new THREE.MeshBasicMaterial({ color: "#0b0714" }));
  outerGround.rotation.x = -Math.PI / 2; outerGround.position.y = -0.02; root.add(outerGround);

  /* ---------------- building generator ---------------- */
  const facades = ["facade1", "facade2", "facade3"];
  const neons = ["neonPink", "neonCyan", "neonViolet", "neonAmber"];
  const signCell = (i) => { const n = 4, cx = i % n, cy = Math.floor(i / n) % n; return [[cx / n, 1 - (cy + 1) / n], [(cx + 1) / n, 1 - (cy + 1) / n], [(cx + 1) / n, 1 - cy / n], [cx / n, 1 - cy / n]]; };
  function building(f, w, d, h, opts = {}) {
    const fac = opts.facade || facades[Math.floor(rand() * 3)];
    const seed = (Math.imul(Math.round(f.x * 7), 1013) ^ Math.imul(Math.round(f.z * 11), 6971)) >>> 0;
    const style = pickDistrictStyle(f.x, f.z, seed);
    const ou = rand() * 8, ov = Math.floor(rand() * 8) / 8;
    const hw = w / 2, hd = d / 2;
    const shopH = opts.shutter ? 4 : 4.2;
    // ground floor shops (recessed), timber/stone corner pillars, and sweeping anime storefront canopy
    B.box(f, -hw + 0.35, hw - 0.35, 0, shopH, -hd + 0.35, hd - 0.35, { side: opts.shutter ? "shutter" : "shop", top: null }, opts.shutter ? { band: [0.505, 0.745] } : { su: 16, sv: shopH, ou: Math.floor(rand() * 4) / 4, ov: 0 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box(f, sx * hw - (sx > 0 ? 0.5 : 0), sx * hw + (sx < 0 ? 0.5 : 0), 0, shopH, sz * hd - (sz > 0 ? 0.5 : 0), sz * hd + (sz < 0 ? 0.5 : 0), "concreteDark", "unit");
    // Stylized sweeping eave cornice above the ground floor instead of a flat slab
    addSweepingEave(B, f, hw, hd, shopH - 0.15, style, { proj: 1.05, rise: 0.55, flare: 0.36, glow: true });
    if (!opts.shutter) {
      addAnimeCanopy(B, f, hw, hd, shopH - 0.08, style, seed);
      streetFace(B, f, w, d, h);
    }
    // upper tiers with setbacks + curved pagoda eaves + ornate anime balconies
    let y = shopH + 0.45, tw = w, td = d, tier = 0;
    const tiers = h > 16 ? 3 : h > 9 ? 2 : 1;
    let lastTw = w, lastTd = d;
    while (tier < tiers && y < h - 1) {
      const top = tier === tiers - 1 ? h : y + (h - y) * (0.5 + rand() * 0.25);
      const x0 = -tw / 2, x1 = tw / 2, z0 = -td / 2, z1 = td / 2;
      B.box(f, x0, x1, y, top, z0, z1, { side: fac, top: "roof" }, { su: 19.2, sv: 25.6, ou: ou + tier * 0.37, ov });
      // Intermediate tiers get sweeping upturned eaves; top tier gets full hip-and-gable anime crown below
      if (tier < tiers - 1) {
        addSweepingEave(B, f, tw / 2, td / 2, top - 0.1, style, { proj: 1.15, rise: 0.58, flare: 0.42, glow: rand() < 0.85 });
      }
      // Layered anime balconies with slatted railings & corner lanterns on the street face
      if (rand() < 0.68 && top - y > 5.2) {
        for (let by = y + 3.0; by < top - 2.0; by += 3.4) {
          if (rand() < 0.42) continue;
          const bw = Math.min(tw - 1.6, 2.5 + rand() * 1.8);
          if (bw < 1.8) continue;
          const bx = x0 + 0.8 + rand() * Math.max(0.1, tw - bw - 1.6);
          addAnimeBalcony(B, f, bx, bw, by, z1, style);
        }
      }
      // Subtle pipes on the back/sides (less boxy AC clutter)
      if (rand() < 0.45) { const px = x0 + 0.4 + rand() * (tw - 0.8); B.cyl(f, px, z0 - 0.18, 0.11, 0.11, 0, top, "rust", 6, false); }
      lastTw = tw; lastTd = td;
      y = top + 0.25; tier++;
      tw = Math.max(4, tw - 1.2 - rand() * 2.0); td = Math.max(4, td - 1.2 - rand() * 2.0);
    }
    // Crown EVERY building with a curved hip-and-gable anime roofline (Where Winds Meet x Neo-Tokyo)
    addAnimeCrownRoof(B, f, lastTw / 2, lastTd / 2, y - 0.25, style, seed);

    // Tall vertical neon-ink holo-banners on prominent street-facing corners
    if (!opts.shutter && h > 7.5 && rand() < 0.78) {
      const side = rand() < 0.5 ? -1 : 1;
      const bh = Math.min(5.2, Math.max(2.8, h - shopH - 2.2));
      const by0 = shopH + 0.9;
      addHoloBanner(B, f, hw, hd, by0, by0 + bh, side, style.bannerCol, style);
    }
    // Paired vertical blade sign on opposite corner for taller blocks
    if (rand() < 0.48 && h > 9) {
      const sx = rand() < 0.5 ? -1 : 1, sh = 2.8 + rand() * Math.min(4.2, h - 7), sy = shopH + 1.1 + rand() * 1.6;
      const xb = sx * (hw - 0.55);
      const cell = Math.floor(rand() * 16);
      const blade = (x, flip) => {
        const points = [[sy, hd + .2], [sy, hd + 1.35], [sy + sh, hd + 1.35], [sy + sh, hd + .2]];
        const ord = flip ? [1, 0, 3, 2] : [0, 1, 2, 3];
        const n = f.v(flip ? 1 : -1, 0, 0);
        B.acc("sign").quad(...ord.map(i => f.p(x, ...points[i])), n, signCell(cell));
      };
      blade(xb - .065, false); blade(xb + .065, true);
      B.box(f, sx * (hw - 0.55) - 0.06, sx * (hw - 0.55) + 0.06, sy - 0.1, sy + sh + 0.1, hd + 0.15, hd + 1.45, "dark", "unit");
    }
  }

  /* ---------------- placement ---------------- */
  const tall = [
    { x: LANDMARKS.skyrail.x, z: LANDMARKS.skyrail.z, top: 16 },
    { x: LANDMARKS.glasswatch.x, z: LANDMARKS.glasswatch.z, top: 9 },
    { x: LANDMARKS.lantern.x, z: LANDMARKS.lantern.z, top: 11 },
    { x: LANDMARKS.wall.x, z: LANDMARKS.wall.z, top: 4.5 },
    { x: LANDMARKS.market.x, z: LANDMARKS.market.z, top: 4 },
    { x: 0, z: -53, top: 11.5 },
    { x: 0, z: -95, top: 30, cone: 0.42 } // north vista: sky and the megatower behind The Fracture
  ];
  function heightCap(x, z, hr) {
    const d = Math.hypot(x, z); let cap = 99;
    for (const T of tall) {
      const D = Math.hypot(T.x, T.z); if (d > D - 4) continue;
      let da = Math.atan2(z, x) - Math.atan2(T.z, T.x); da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) > (T.cone ?? Math.atan2(hr + 3, d) + 0.05)) continue;
      cap = Math.min(cap, 3.5 + (T.top + 1.5 - 3.5) * d / D - 1.5);
    }
    return cap;
  }
  const keep = [
    ...Object.values(LANDMARKS).map((l) => [l.x, l.z, l.r + 2.5]),
    [0, 0, 18], ...BEACONS.map(([x, z]) => [x, z, 3.5]), [DRONE_POCKETS.main[0], DRONE_POCKETS.main[1], 5],
    [(DECK.x0 + DECK.x1) / 2, (DECK.z0 + DECK.z1) / 2, 8], [DECK.stair.x0 - 2, -23, 4],
    ...npcs.map((n) => [n.pos.x, n.pos.z, 3])
  ];
  const placed = [];
  const corners = (x, z, hw, hd, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([a, b]) => [x + a * c + b * s, z - a * s + b * c]); };
  function overlaps(A, Bq) { // SAT on two convex quads
    for (const poly of [A, Bq]) for (let i = 0; i < 4; i++) {
      const [x1, z1] = poly[i], [x2, z2] = poly[(i + 1) % 4], nx = z2 - z1, nz = x1 - x2;
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const [x, z] of A) { const v = x * nx + z * nz; a0 = Math.min(a0, v); a1 = Math.max(a1, v); }
      for (const [x, z] of Bq) { const v = x * nx + z * nz; b0 = Math.min(b0, v); b1 = Math.max(b1, v); }
      if (a1 < b0 || b1 < a0) return false;
    }
    return true;
  }
  const STREET = 3.6; // half-width kept clear around each walkway centre line (walkway 3 m + kerb + clutter)
  for (let tries = 0; tries < 5000 && placed.length < 150; tries++) {
    const a = rand() * Math.PI * 2, r = 17 + Math.sqrt(rand()) * 37;
    let x = Math.cos(a) * r, z = Math.sin(a) * r;
    const { seg, d } = nearestPath(x, z);
    const yaw0 = Math.atan2(seg[1][0] - seg[0][0], seg[1][1] - seg[0][1]) + Math.PI / 2; // local x runs along the street
    const w = 7 + rand() * 9, dep = 7 + rand() * 7;
    // face the street: local +z points toward the walkway
    const [ax, az] = seg[0], [bx, bz] = seg[1];
    const side = Math.sign((bx - ax) * (z - az) - (bz - az) * (x - ax)) || 1;
    let yaw = Math.atan2(bx - ax, bz - az); // along-street direction as yaw of local +z
    yaw = yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
    // snap so the front sits on the street line
    if (d < 30) {
      const want = STREET + dep / 2 + 0.3 + rand() * 1.5;
      const fx = Math.sin(yaw), fz = Math.cos(yaw); // local +z in world
      const shift = d - want; x += fx * shift; z += fz * shift;
    }
    const C = corners(x, z, w / 2, dep / 2, yaw);
    if (C.some(([cx, cz]) => Math.hypot(cx, cz) > 57 - 2.5)) continue;
    let bad = false;
    for (const s of PATHS) { // corners, edge midpoints and centre must stay out of the street band
      for (let i = 0; i < 4 && !bad; i++) {
        const [x1, z1] = C[i], [x2, z2] = C[(i + 1) % 4];
        for (let t = 0; t <= 1; t += 0.25) if (segDist(x1 + (x2 - x1) * t, z1 + (z2 - z1) * t, s[0], s[1]) < STREET) { bad = true; break; }
      }
      if (bad) break;
      // walkway points inside the footprint
      for (let t = 0; t <= 1 && !bad; t += 0.05) { const px = s[0][0] + (s[1][0] - s[0][0]) * t, pz = s[0][1] + (s[1][1] - s[0][1]) * t; if (Math.hypot(px - x, pz - z) < Math.hypot(w, dep) / 2 + STREET && insideQuad(C, px, pz)) bad = true; }
    }
    if (bad) continue;
    if (keep.some(([kx, kz, kr]) => C.concat([[x, z]]).some(([cx, cz]) => Math.hypot(cx - kx, cz - kz) < kr) || Math.hypot(x - kx, z - kz) < kr + Math.min(w, dep) / 2)) continue;
    if (placed.some((p) => overlaps(p.C, C))) continue;
    const cap = heightCap(x, z, Math.hypot(w, dep) / 2);
    const rr = Math.hypot(x, z);
    let h = 5.8 + Math.max(0, rr - 18) * 0.32 + rand() * 4 + (rr > 42 ? rand() * 6 : 0);
    h = Math.min(h, cap);
    if (h < 5.5) continue;
    placed.push({ x, z, w, dep, yaw, h, C });
  }
  function insideQuad(C, px, pz) { let s = 0; for (let i = 0; i < 4; i++) { const [x1, z1] = C[i], [x2, z2] = C[(i + 1) % 4]; const c = (x2 - x1) * (pz - z1) - (z2 - z1) * (px - x1); if (c > 0) s++; else s--; } return Math.abs(s) === 4; }
  for (const p of placed) {
    building(new Frame(p.x, p.z, p.yaw), p.w, p.dep, p.h);
    ctag="bldg",box(p.x, p.z, p.w / 2, p.dep / 2, p.yaw);
  }

  /* ---------------- boundary: shuttered blocks, fence, sealed crossing ---------------- */
  const exitAng = Math.atan2(LANDMARKS.exit.z, LANDMARKS.exit.x);
  for (let a = 0; a < Math.PI * 2; a += 0.12 + rand() * 0.05) {
    let da = a - exitAng; da = Math.atan2(Math.sin(da), Math.cos(da));
    if (Math.abs(da) < 0.11) continue;
    const r = RADIUS + 9 + rand() * 4, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const yaw = Math.atan2(-x, -z); // local +z faces the plaza
    const w = 2 * r * Math.sin(0.065) + 1, dep = 8 + rand() * 6;
    const cap = heightCap(x * 0.999, z * 0.999, w / 2);
    let h = Math.min(14 + rand() * 18, Math.max(6, cap + 6));
    building(new Frame(x, z, yaw), w, dep, h, { shutter: true });
  }
  // fence ring at 57.6 m: posts, two rails, mesh panels; open only at the sealed gate (which is solid)
  const fenceR = RADIUS + 0.6;
  for (let i = 0; i < 260; i++) {
    const a0 = i / 260 * Math.PI * 2, a1 = (i + 1) / 260 * Math.PI * 2;
    let da = a0 - exitAng; da = Math.atan2(Math.sin(da), Math.cos(da));
    if (Math.abs(da) < 0.075) continue;
    const x0 = Math.cos(a0) * fenceR, z0 = Math.sin(a0) * fenceR, x1 = Math.cos(a1) * fenceR, z1 = Math.sin(a1) * fenceR;
    const f = new Frame(0, 0, 0);
    if (i % 2 === 0) B.cyl(W, x0, z0, 0.07, 0.07, 0, 2.4, "metal", 6, true);
    for (const y of [0.25, 1.2, 2.3]) {
      B.acc("metal").quad([x0, y, z0], [x1, y, z1], [x1, y + 0.08, z1], [x0, y + 0.08, z0], [-Math.cos(a0), 0, -Math.sin(a0)]);
    }
    B.acc("neonViolet").quad([x0, 2.38, z0], [x1, 2.38, z1], [x1, 2.42, z1], [x0, 2.42, z0], [-Math.cos(a0), 0, -Math.sin(a0)]);
  }
  // the sealed crossing at (0,-53): a heavy gate frame with a closed shutter and dormant red seals
  {
    const g = new Frame(LANDMARKS.exit.x, LANDMARKS.exit.z - 1, 0);
    B.box(g, -7.5, -5, 0, 11, -1.5, 1.5, { side: "concreteDark", top: "roof" }, "unit");
    B.box(g, 5, 7.5, 0, 11, -1.5, 1.5, { side: "concreteDark", top: "roof" }, "unit");
    B.box(g, -7.5, 7.5, 8.5, 11.5, -1.6, 1.6, { side: "concrete", top: "roof" }, "unit");
    B.box(g, -5, 5, 0, 8.5, -0.4, 0.2, { side: "shutter", top: "metal" }, { band: [0.505, 0.745] });
    for (const y of [2.5, 5]) B.box(g, -5, 5, y, y + 0.18, 0.2, 0.35, "neonRed", "unit");
    B.box(g, -7.6, 7.6, 11.5, 11.65, 1.6, 1.75, "neonRed", "unit");
    for (const sx of [-1, 1]) { B.box(g, sx * 6.25 - 0.4, sx * 6.25 + 0.4, 1, 7.5, 1.5, 1.62, "neonViolet", "unit"); }
    B.panel(g, -3, 3, 9, 11, 1.62, "sign", signCell(5));
    for (const x of [-3.5, -1.2, 1.2, 3.5]) { B.box(g, x - 0.5, x + 0.5, 0, 0.9, 3.0, 3.4, "metal", "unit"); B.box(g, x - 0.5, x + 0.5, 0.55, 0.7, 3.41, 3.43, "neonRed", "unit"); }
    ctag="exit",box(0, -54, 7.6, 1.8);
    for (const x of [-3.5, -1.2, 1.2, 3.5]) ctag="exitbar",box(x, -50.8, 0.5, 0.25);
  }

  /* ---------------- props helpers ---------------- */
  const lampPools = [];
  const clear = (x, z, r) => pathDist(x, z) > 1.5 + 0.45 + r;
  function lamp(x, z, color = "neonCyan", poolColor = "#6fe8ff", yaw = 0) {
    if (!clear(x, z, 0.3)) return;
    const f = new Frame(x, z, yaw);
    B.cyl(f, 0, 0, 0.22, 0.22, 0, 0.3, "dark", 8);
    B.cyl(f, 0, 0, 0.08, 0.06, 0.3, 4.6, "metal", 6, false);
    B.box(f, -0.06, 0.06, 4.5, 4.62, -0.06, 1.1, "metal", "unit");
    B.box(f, -0.2, 0.2, 4.35, 4.5, 0.7, 1.25, "dark", "unit");
    B.box(f, -0.17, 0.17, 4.3, 4.35, 0.73, 1.22, color, "unit");
    B.cyl(f,0,.97,.19,.19,4.23,4.28,"metal",8);
    B.cyl(f,0,.97,.115,.17,4.28,4.40,color,8);
    B.cyl(f,0,0,.085,.082,1.35,1.48,"metal",8,false);
    ctag="lamp",circle(x, z, 0.3);
    const p = f.p(0, 0.03, 0.95); lampPools.push([p[0], p[2], poolColor, 3.2]);
  }
  function bench(x, z, yaw) {
    if (!clear(x, z, 1.05)) return;
    const f = new Frame(x, z, yaw);
    B.box(f, -1, 1, 0.42, 0.52, -0.25, 0.25, { side: "wood", top: "wood" }, "unit");
    B.box(f, -1, 1, 0.55, 0.95, -0.27, -0.2, "wood", "unit");
    for (const sx of [-0.85, 0.85]) B.box(f, sx - 0.05, sx + 0.05, 0, 0.45, -0.22, 0.22, "dark", "unit");
    ctag="bench",box(x, z, 1.05, 0.35, yaw);
  }
  function vending(x, z, yaw, color = "neonCyan") {
    if (!clear(x, z, 0.75)) return;
    const f = new Frame(x, z, yaw);
    B.box(f, -0.55, 0.55, 0, 2, -0.4, 0.4, { side: "metal", top: "dark" }, "unit");
    B.panel(f, -0.45, 0.25, 0.7, 1.85, 0.41, "shop", [[0.02, 0.15], [0.23, 0.15], [0.23, 0.85], [0.02, 0.85]]);
    B.box(f, 0.3, 0.48, 0.9, 1.5, 0.4, 0.43, color, "unit");
    B.box(f, -0.45, 0.25, 0.25, 0.45, 0.4, 0.45, "dark", "unit");
    ctag="vending",box(x, z, 0.6, 0.45, yaw);
  }
  function tree(x, z, s = 1, mat = "foliage") {
    if (!clear(x, z, 0.95 * s)) return;
    const f = new Frame(x, z, rand() * 6);
    B.cyl(f, 0, 0, 0.9 * s, 0.9 * s, 0, 0.55, "concreteDark", 10);
    B.cyl(f, 0, 0, 0.8 * s, 0.8 * s, 0.55, 0.6, "soil", 10);
    B.cyl(f, 0, 0, 0.12 * s, 0.08 * s, 0.6, 2.6 * s, "trunk", 6, false);
    const m = new THREE.Matrix4();
    const blobs = [[0, 3.2, 0, 1.15], [0.7, 2.8, 0.3, 0.8], [-0.6, 2.9, -0.4, 0.85], [0.1, 3.8, -0.2, 0.75], [-0.3, 2.6, 0.6, 0.7]];
    for (const [bx, by, bz, br] of blobs) {
      m.compose(new THREE.Vector3(x + bx * s, by * s, z + bz * s), new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(), rand(), rand())), new THREE.Vector3(br * s, br * s * 0.85, br * s));
      B.geom(mat, leafMass, m);
    }
    ctag="tree",circle(x, z, 0.95 * s);
  }
  const leafMass = new THREE.SphereGeometry(1,quality==="high"?18:12,quality==="high"?12:8);
  const leafPos=leafMass.attributes.position;
  for(let i=0;i<leafPos.count;i++){
    const x=leafPos.getX(i), y=leafPos.getY(i), z=leafPos.getZ(i);
    const swell=1+.09*Math.sin(7*x+3*y)*Math.sin(5*z-2*y)+.054*Math.cos(8*y+3*z);
    leafPos.setXYZ(i,x*swell,y*swell,z*swell);
  }
  leafMass.computeBoundingSphere();owned.push(leafMass);
  function crate(x, z, s = 1, yaw = 0) { const f = new Frame(x, z, yaw); B.box(f, -0.5 * s, 0.5 * s, 0, s, -0.5 * s, 0.5 * s, { side: "wood", top: "wood" }, "unit"); }
  function cableArc(a, b, sag, color = 0x241a33) {
    const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new THREE.Vector3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t)); }
    return pts;
  }
  const cableSegs = [];
  function cable(a, b, sag) { const p = cableArc(a, b, sag); for (let i = 0; i < p.length - 1; i++) cableSegs.push(p[i], p[i + 1]); return p; }

  /* ---------------- Neon Plaza ---------------- */
  // plaza rim: three stepped seating tiers between the street openings, planters and trees on top
  const openings = PATHS.filter(([a, b]) => (a[0] === 0 && a[1] === 0) || (b[0] === 0 && b[1] === 0)).map(([a, b]) => { const o = a[0] === 0 && a[1] === 0 ? b : a; return Math.atan2(o[1], o[0]); });
  const isOpen = (ang, w = 0.3) => openings.some((o) => Math.abs(Math.atan2(Math.sin(ang - o), Math.cos(ang - o))) < w);
  const RIM = 15.2;
  for (let i = 0; i < 64; i++) {
    const a = (i + 0.5) / 64 * Math.PI * 2;
    if (isOpen(a, 0.24) || !clear(Math.cos(a) * RIM, Math.sin(a) * RIM, 1.1)) continue;
    const x = Math.cos(a) * RIM, z = Math.sin(a) * RIM, yaw = Math.atan2(-x, -z);
    const f = new Frame(x, z, yaw), seg = 2 * RIM * Math.sin(Math.PI / 64) + 0.05;
    for (let t = 0; t < 3; t++) B.box(f, -seg / 2, seg / 2, 0, 0.32 * (t + 1), -0.6 * (2 - t) - 0.3, -0.6 * (2 - t) + 0.3, { side: t === 2 ? "stoneLight" : "stone", top: "stoneLight" }, "unit");
    B.box(f, -seg / 2, seg / 2, 0.96, 1.15, -0.25, 0.25, "concreteDark", "unit");
    if (i % 2 === 0) B.box(f, -seg / 2, seg / 2, 0.30, 0.34, 0.34, 0.38, "neonViolet", "unit");
    ctag="rim",circle(x + Math.cos(a) * 0.2, z + Math.sin(a) * 0.2, 1.05);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i + 0.5) / 12 * Math.PI * 2; if (isOpen(a, 0.42)) continue;
    tree(Math.cos(a) * (RIM + 2.6), Math.sin(a) * (RIM + 2.6), 1.15, i % 3 === 1 ? "foliage2" : "foliage");
  }
  for (let i = 0; i < 10; i++) {
    const a = (i + 0.25) / 10 * Math.PI * 2; if (isOpen(a, 0.2)) continue;
    const x = Math.cos(a) * 12.6, z = Math.sin(a) * 12.6; lamp(x, z, i % 2 ? "neonPink" : "neonCyan", i % 2 ? "#ff7ad0" : "#6fe8ff", Math.atan2(-x, -z));
  }
  for (const [x, z, yaw] of [[9.2, 2.5, -Math.PI / 2], [-9.6, 1.2, Math.PI / 2], [7.5, 8.6, -2.4], [-7.2, 8.9, 2.4]]) bench(x, z, yaw);
  vending(11.4, -4.6, -1.2, "neonPink"); vending(11.9, -3.3, -1.3, "neonCyan"); vending(-11.2, -5.4, 1.15, "neonAmber");
  // overhead cables with small lanterns crossing the plaza edge streets
  for (const o of openings) {
    const c = Math.cos(o), s = Math.sin(o), px = -s, pz = c;
    for (const d of [17, 22]) cable([c * d + px * 4.5, 7.5, s * d + pz * 4.5], [c * d - px * 4.5, 7.2, s * d - pz * 4.5], 1.1);
  }

  /* ---------------- The Fracture (0,-7.6) ---------------- */
  const F = LANDMARKS.fracture;
  owned.push(...buildPlazaArt(THREE, root, M, F).owned);
  for(const o of root.getObjectByName("Fracture plaza inlays").children) o.userData.fgBudgetDetail=6;
  {
    const fr = new Frame(F.x, F.z, 0);
    const oct = (r0, r1, y0, y1, mat) => B.cyl(fr, 0, 0, r0, r1, y0, y1, mat, 8, true);
    oct(3.1, 3.0, 0, 0.22, "stone"); oct(2.6, 2.5, 0.22, 0.44, "stoneLight"); oct(2.1, 2.0, 0.44, 0.66, "stone");
    for (const [r, y] of [[3.06, 0.2], [2.55, 0.42], [2.05, 0.64]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.025, 4, 8), M.neonViolet); ring.rotation.x = Math.PI / 2; ring.rotation.z = Math.PI / 8; ring.position.set(F.x, y, F.z); ring.scale.set(1, 1, 1); root.add(ring);
    }
    ctag="dais",circle(F.x, F.z, 2.45);
    // two split monolith halves, 8 m silhouette, jagged inner seam glowing violet
    const seam = [[-0.2, 0.0], [0.16, 1.1], [-0.25, 2.2], [0.3, 3.4], [-0.16, 4.6], [0.22, 5.8], [-0.1, 6.9], [0.05, 7.6]];
    const outer = { [-1]: [[-1.3, 7.2], [-1.65, 6.0], [-1.45, 4.2], [-1.6, 2.2], [-1.25, 0.6], [-1.05, 0]], [1]: [[1.2, 7.9], [1.55, 6.4], [1.7, 4.4], [1.4, 2.0], [1.3, 0.5], [1.05, 0]] };
    const veinPts = [];
    for (const side of [-1, 1]) {
      const sh = new THREE.Shape();
      const edge = seam.map(([x, y]) => [x + side * 0.16, y]);
      sh.moveTo(...edge[0]); for (const p of edge.slice(1)) sh.lineTo(...p);
      for (const p of outer[side]) sh.lineTo(...p);
      sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: 1.3, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.1, bevelSegments: 1, steps: 1, curveSegments: 1 });
      g.translate(0, 0, -0.65);
      const m = new THREE.Matrix4().compose(new THREE.Vector3(F.x + side * 0.12, 0.66, F.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, side * 0.06, side * 0.035)), new THREE.Vector3(1, 1, 1));
      B.geom(side < 0 ? "monolith" : "monolith2", g, m); g.dispose();
      // glowing veins on the front face
      for (let i = 0; i < 4; i++) {
        const y = 1.2 + i * 1.5, x = side * (0.6 + rand() * 0.4);
        veinPts.push([F.x + x, y + 0.66, F.z + 0.78, 0.04, 0.7 + rand() * 0.6, side * (0.3 + rand() * 0.4)]);
      }
    }
    for (const [x, y, z, w, l, rz] of veinPts) { const f = new Frame(x, z, 0); const g = new THREE.BoxGeometry(w, l, 0.04); const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, rz)), new THREE.Vector3(1, 1, 1)); B.geom("neonViolet", g, m); g.dispose(); }
    // rubble at the base and a broken crown of large fragments hovering over the split
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2 + 0.3, r = 2.2 + rand() * 0.6, s = 0.18 + rand() * 0.22;
      const g = new THREE.DodecahedronGeometry(1, 0);
      B.geom(i % 2 ? "monolith" : "stone", g, new THREE.Matrix4().compose(new THREE.Vector3(F.x + Math.cos(a) * r, 0.66 + s * 0.4, F.z + Math.sin(a) * r * 0.9), new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * 3, rand() * 3, rand() * 3)), new THREE.Vector3(s * 1.3, s, s)));
      g.dispose();
    }
    const crown = new THREE.Group(); crown.position.set(F.x, 9.4, F.z); root.add(crown);
    const crownGeo = new THREE.OctahedronGeometry(1, 0); owned.push(crownGeo);
    const crownMat = M.monolith;
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(crownGeo, crownMat); const a = i / 5 * Math.PI * 2;
      m.position.set(Math.cos(a) * 1.1, Math.sin(i * 1.7) * 0.3, Math.sin(a) * 1.1); m.scale.set(0.22, 0.75, 0.22); m.rotation.set(0.3 * Math.cos(a), a, 0.3 * Math.sin(a));
      crown.add(m);
      const e = new THREE.Mesh(crownGeo, M.neonViolet); e.position.copy(m.position); e.scale.set(0.05, 0.6, 0.05); e.rotation.copy(m.rotation); e.position.y += 0.02; crown.add(e);
    }
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.03, 6, 64), M.neonViolet); halo.rotation.x = Math.PI / 2; crown.add(halo);
    animated.push((dt, t) => { crown.rotation.y = t * 0.15; crown.position.y = 9.4 + Math.sin(t * 0.7) * 0.15; });
    // seam light: a tall additive sheet in the crack plus a sky beam
    const seamMat = new THREE.MeshBasicMaterial({ map: M.glowTex, color: new THREE.Color("#c27bff").multiplyScalar(2.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const seamSheet = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 9), seamMat); seamSheet.position.set(F.x, 4.6, F.z); root.add(seamSheet);
    const seamSheet2 = seamSheet.clone(); seamSheet2.rotation.y = Math.PI / 2; seamSheet2.scale.x = 0.6; root.add(seamSheet2); seamSheet2.userData.fgBudgetDetail=28;
    const beamTex = (() => { const [c, g] = cv(4, 256); const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.7, "rgba(255,255,255,0.35)"); gr.addColorStop(1, "rgba(255,255,255,1)"); g.fillStyle = gr; g.fillRect(0, 0, 4, 256); return tex(THREE, c, true, false); })();
    owned.push(beamTex);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.7, 60, 16, 1, true), new THREE.MeshBasicMaterial({ map: beamTex, color: new THREE.Color("#a64dff").multiplyScalar(0.9), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.set(F.x, 30 + 7, F.z); root.add(beam);
    // rune circle on the ground
    const rune = new THREE.Mesh(new THREE.PlaneGeometry(11, 11), new THREE.MeshBasicMaterial({ map: M.rune, color: new THREE.Color("#b46bff").multiplyScalar(0.9), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    rune.rotation.x = -Math.PI / 2; rune.position.set(F.x, 0.02, F.z); root.add(rune);
    // a few small shards drifting only around the stone
    const shardGeo = new THREE.OctahedronGeometry(1, 0); owned.push(shardGeo);
    const shardMat = new THREE.MeshToonMaterial({ color: "#c58bff", emissive: "#8a32ca", emissiveIntensity: 1.6, gradientMap: toonGradient });
    const shards = new THREE.InstancedMesh(shardGeo, shardMat, 11); shards.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(shards);
    const dummy = new THREE.Object3D();
    animated.push((dt, t) => {
      for (let i = 0; i < 11; i++) {
        const a = t * (0.12 + (i % 3) * 0.03) + i * 2.1, r = 1.9 + (i % 4) * 0.45, s = 0.06 + (i % 3) * 0.035;
        dummy.position.set(F.x + Math.cos(a) * r, 1.8 + (i % 5) * 1.25 + Math.sin(t * 0.8 + i) * 0.25, F.z + Math.sin(a) * r * 0.8);
        dummy.rotation.set(t * 0.4 + i, a, t * 0.3); dummy.scale.set(s, s * 1.9, s); dummy.updateMatrix(); shards.setMatrixAt(i, dummy.matrix);
      }
      shards.instanceMatrix.needsUpdate = true;
      rune.rotation.z = t * 0.03;
      seamMat.opacity = 0.75 + 0.2 * Math.sin(t * 1.7) + 0.05 * Math.sin(t * 13);
      beam.material.opacity = 0.55 + 0.15 * Math.sin(t * 0.9);
      fractureLight.intensity = 34 + 6 * Math.sin(t * 1.7);
    });
    // north wall behind the stone where Cipher reads: low stone wall with glyph boards
    const nw = new Frame(F.x, F.z - 6.2, 0);
    B.box(nw, -6, 6, 0, 1.6, -0.4, 0.4, { side: "stone", top: "stoneLight" }, "unit");
    for (const x of [-4.5, -1.5, 1.5, 4.5]) B.panel(nw, x - 1, x + 1, 1.8, 2.9, 0.1, "sign", signCell([1, 3, 9, 11][Math.abs(x * 2 | 0) % 4]));
    for (const x of [-4.5, -1.5, 1.5, 4.5]) B.box(nw, x - 1.05, x + 1.05, 1.6, 3.0, -0.05, 0.05, "dark", "unit");
    ctag="fwall",box(F.x, F.z - 6.2, 6, 0.45);
  }

  /* ---------------- Coil Market (-28,8): amber stalls, steam, flickering bulbs ---------------- */
  const steamSources = [];
  const flickerBulbs = [];
  {
    const C0 = LANDMARKS.market;
    const stalls = [];
    for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2 + 0.15, dx = Math.cos(a) * 6.4, dz = Math.sin(a) * 6.4; if (pathDist(C0.x + dx, C0.z + dz) > 3.7) stalls.push([dx, dz]); }
    const fabrics = ["fabricAmber", "fabricRed", "fabricTeal", "fabricAmber", "fabricViolet", "fabricAmber", "fabricRed", "fabricTeal"];
    stalls.forEach(([dx, dz, yaw], i) => {
      const x = C0.x + dx, z = C0.z + dz, f = new Frame(x, z, Math.atan2(-dx, -dz));
      B.box(f, -1.4, 1.4, 0, 1.0, -0.4, 0.4, { side: "wood", top: "metal" }, "unit");
      B.box(f, -1.4, 1.4, 0, 2.3, -1.3, -1.1, "concreteDark", "unit");
      for (const sx of [-1.35, 1.35]) for (const sz of [-1.2, 0.7]) B.cyl(f, sx, sz, 0.05, 0.05, 0, 2.9, "metal", 5, false);
      const A = B.acc(fabrics[i]);
      A.quad(f.p(-1.7, 2.6, 1.1), f.p(1.7, 2.6, 1.1), f.p(1.7, 3.05, -1.4), f.p(-1.7, 3.05, -1.4), f.v(0, 1, 0.2));
      A.quad(f.p(1.7, 2.6, 1.1), f.p(-1.7, 2.6, 1.1), f.p(-1.7, 3.05, -1.4), f.p(1.7, 3.05, -1.4), f.v(0, -1, -0.2));
      for (let k = 0; k < 4; k++) { const p = f.p(-1.2 + k * 0.8, 2.35, 0.75); flickerBulbs.push(p); }
      for (let k = 0; k < 3; k++) crate(...(() => { const p = f.p(-1.2 + k * 0.6 + rand() * 0.2, 0, -0.75 + rand() * 0.1); return [p[0], p[2]]; })(), 0.45 + rand() * 0.2, rand());
      B.panel(f, -0.9, 0.9, 1.05, 1.0 + 0.05, 0.41, "neonAmber", "unit");
      const sp = f.p(-0.6, 1.1, 0); steamSources.push(sp);
      ctag="stall",box(x, z, 1.6, 1.4, f.yaw);
    });
    // overhead amber cables with hanging bulbs between the stalls and nearby blocks
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; cable([C0.x + Math.cos(a) * 9, 6.2, C0.z + Math.sin(a) * 9], [C0.x + Math.cos(a + 2.4) * 9, 6.0, C0.z + Math.sin(a + 2.4) * 9], 1.4).forEach((p, k) => { if (k % 3 === 1) flickerBulbs.push([p.x, p.y - 0.15, p.z]); }); }
    // central coil: a stack of copper rings on a plinth (the market's namesake)
    const f = new Frame(C0.x, C0.z, 0);
    B.cyl(f, 0, 0, 1.2, 1.3, 0, 0.6, "concreteDark", 12);
    for (let k = 0; k < 6; k++) { const g = new THREE.TorusGeometry(0.75 - k * 0.05, 0.12, 6, 18); const m = new THREE.Matrix4().compose(new THREE.Vector3(C0.x, 0.8 + k * 0.32, C0.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), new THREE.Vector3(1, 1, 1)); B.geom(k % 2 ? "rust" : "fabricAmber", g, m); g.dispose(); }
    B.box(f, -0.05, 0.05, 2.6, 2.9, -0.05, 0.05, "neonAmber", "unit");
    ctag="coil",circle(C0.x, C0.z, 1.4);
    for (const [dx, dz] of [[-8.5, 7], [8, -6.5]]) lamp(C0.x + dx, C0.z + dz, "neonAmber", "#ffb35a");
  }

  /* ---------------- Memory Wall (-15,-25): chalk-lit arch ---------------- */
  {
    const L = LANDMARKS.wall;
    const E1 = NODES.E1, ex = E1[0] - L.x, ez = E1[1] - L.z, el = Math.hypot(ex, ez);
    const yaw = Math.atan2(-ex, -ez); // front faces away from the south route (toward the plaza side); the arch sits on that route
    const f = new Frame(L.x + ex / el * 1.5, L.z + ez / el * 1.5, yaw);
    const chalkU = (len) => ({ su: 12, sv: 6, ou: 0, ov: 0 });
    for (const sx of [-1, 1]) {
      B.box(f, sx > 0 ? 1.7 : -6.5, sx > 0 ? 6.5 : -1.7, 0, 4, -0.45, 0.45, { side: "chalk", top: "stoneLight" }, { su: 12, sv: 6, ou: sx > 0 ? 0.5 : 0 });
      B.box(f, sx > 0 ? 1.7 : -2.3, sx > 0 ? 2.3 : -1.7, 0, 4.6, -0.6, 0.6, { side: "stone", top: "stoneLight" }, "unit");
      const c = f.p(sx * 4.1, 0, 0); ctag="mwall",box(c[0], c[2], 2.45, 0.55, yaw);
    }
    // the arch over the opening
    const arch = new THREE.TorusGeometry(2.0, 0.28, 6, 16, Math.PI);
    B.geom("stoneLight", arch, new THREE.Matrix4().compose(new THREE.Vector3(...f.p(0, 4.0, 0)), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), new THREE.Vector3(1, 0.6, 1)));
    arch.dispose();
    B.box(f, -2.3, 2.3, 4.6, 4.8, -0.65, 0.65, "concrete", "unit");
    // chalk light: cool white strip lights along the wall foot and candles
    for (const sx of [-1, 1]) B.box(f, sx > 0 ? 1.8 : -6.4, sx > 0 ? 6.4 : -1.8, 0.05, 0.12, 0.5, 0.6, "neonWhite", "unit");
    for (let i = 0; i < 14; i++) { const x = -6 + rand() * 12; if (Math.abs(x) < 2) continue; const p = f.p(x, 0, 0.9 + rand() * 0.5); B.cyl(W, p[0], p[2], 0.05, 0.05, 0, 0.18 + rand() * 0.2, "warm", 5); }
    lamp(...(() => { const p = f.p(-7.5, 0, 2.5); return [p[0], p[2]]; })(), "neonWhite", "#e6ecff", yaw);
    const wl = new THREE.PointLight("#dfe6ff", 16, 12, 1.6); wl.position.set(...f.p(0, 3, 3)); root.add(wl);
  }

  /* ---------------- Skyrail Steps (37,-23): raised deck y=4, west stair, 12 m mast, cyan pennants ---------------- */
  const pennants = [];
  {
    const D = DECK, S = D.stair, f = W;
    const cx = (D.x0 + D.x1) / 2, cz = (D.z0 + D.z1) / 2;
    // solid terrace with a retaining wall, coping and neon edge
    B.box(f, D.x0, D.x1, 0, D.y, D.z0, D.z1, { side: "concreteDark", top: "stoneLight" }, { su: 8, sv: 4 });
    B.box(f, D.x0 - 0.15, D.x1 + 0.15, D.y - 0.2, D.y, D.z0 - 0.15, D.z1 + 0.15, "concrete", "unit");
    // railing (with the stair gap on the west)
    const rail = (x0, x1, z0, z1) => { B.box(f, x0, x1, D.y, D.y + 1.05, z0, z1, "metal", "unit"); B.box(f, x0, x1, D.y + 1.0, D.y + 1.06, z0 - 0.02, z1 + 0.02, "dimCyan", "unit"); };
    rail(D.x0, D.x1, D.z0, D.z0 + 0.12); rail(D.x0, D.x1, D.z1 - 0.12, D.z1); rail(D.x1 - 0.12, D.x1, D.z0, D.z1);
    rail(D.x0, D.x0 + 0.12, D.z0, S.z0); rail(D.x0, D.x0 + 0.12, S.z1, D.z1);
    // stair: 16 steps, side walls with railings
    const n = 16;
    for (let i = 0; i < n; i++) {
      const x0 = S.x0 + (S.x1 - S.x0) * i / n, x1 = S.x0 + (S.x1 - S.x0) * (i + 1) / n, y = D.y * (i + 1) / n;
      B.box(f, x0, x1, 0, y, S.z0, S.z1, { side: "concreteDark", top: "stoneLight" }, "unit");
      B.box(f, x0, x0 + 0.04, y - 0.02, y, S.z0 + 0.1, S.z1 - 0.1, "neonCyan", "unit");
    }
    for (const z of [S.z0 - 0.3, S.z1]) {
      B.box(f, S.x0, S.x1, 0, 0.6, z, z + 0.3, "concrete", "unit");
      const A = B.acc("metal"); // sloped handrail
      A.quad([S.x0, 1.0, z + 0.12], [S.x1, D.y + 1.0, z + 0.12], [S.x1, D.y + 1.08, z + 0.12], [S.x0, 1.08, z + 0.12], [0, 0, 1]);
      A.quad([S.x1, D.y + 1.0, z + 0.18], [S.x0, 1.0, z + 0.18], [S.x0, 1.08, z + 0.18], [S.x1, D.y + 1.08, z + 0.18], [0, 0, -1]);
      for (let i = 0; i <= 4; i++) { const x = S.x0 + (S.x1 - S.x0) * i / 4, y = D.y * i / 4; B.box(f, x - 0.04, x + 0.04, y, y + 1.05, z + 0.11, z + 0.19, "metal", "unit"); }
    }
    // colliders: terrace walls (gap at the stair head), stair side walls
    const t = 0.15;
    box(cx, D.z0, (D.x1 - D.x0) / 2 + t, t); box(cx, D.z1, (D.x1 - D.x0) / 2 + t, t); box(D.x1, cz, t, (D.z1 - D.z0) / 2 + t);
    box(D.x0, (D.z0 + S.z0) / 2, t, (S.z0 - D.z0) / 2); box(D.x0, (S.z1 + D.z1) / 2, t, (D.z1 - S.z1) / 2);
    box((S.x0 + S.x1) / 2, S.z0 - 0.15, (S.x1 - S.x0) / 2, 0.15); box((S.x0 + S.x1) / 2, S.z1 + 0.15, (S.x1 - S.x0) / 2, 0.15);
    // mast: 12 m from the deck, lattice-ish with cross bars, beacon at the top
    const mx = cx + 2, mz = cz;
    B.cyl(f, mx, mz, 0.5, 0.5, D.y, D.y + 0.4, "dark", 8);
    B.cyl(f, mx, mz, 0.16, 0.1, D.y + 0.4, D.y + 12, "metal", 8, true);
    for (let k = 1; k < 6; k++) B.box(f, mx - 0.9 + k * 0.05, mx + 0.9 - k * 0.05, D.y + k * 2, D.y + k * 2 + 0.08, mz - 0.05, mz + 0.05, "metal", "unit");
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), M.neonCyan); beacon.position.set(mx, D.y + 12.2, mz); root.add(beacon);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: M.glowTex, color: new THREE.Color("#35e3ff").multiplyScalar(1.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.set(3, 3, 1); halo.position.copy(beacon.position); root.add(halo);
    // pennant lines from the mast top to the deck corners, triangular cyan flags
    const pGeo = new THREE.BufferGeometry(); pGeo.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 0, -0.22, 0, 0.42, -0.11, 0], 3)); pGeo.computeVertexNormals(); owned.push(pGeo);
    const pMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#35e3ff").multiplyScalar(1.4), side: THREE.DoubleSide });
    const pMat2 = new THREE.MeshBasicMaterial({ color: new THREE.Color("#e8f6ff").multiplyScalar(1.1), side: THREE.DoubleSide });
    for (const [ex, ez] of [[D.x0 + 0.3, D.z0 + 0.3], [D.x1 - 0.3, D.z0 + 0.3], [D.x1 - 0.3, D.z1 - 0.3], [D.x0 + 0.3, D.z1 - 0.3]]) {
      const pts = cable([mx, D.y + 11.6, mz], [ex, D.y + 1.1, ez], 0.4);
      for (let k = 1; k < pts.length - 1; k += 2) { const m = new THREE.Mesh(pGeo, k % 4 === 1 ? pMat : pMat2); m.position.copy(pts[k]); m.rotation.y = Math.atan2(ex - mx, ez - mz) + Math.PI / 2; root.add(m); m.userData.fgBudgetDetail=45; pennants.push(m); }
    }
    /* Session 33: the Skyrail stair used to arrive on a bare deck with nothing on it ("stairs that lead nowhere").
       Give the top a clear destination: a lit gate arch over the stair head, a relay console with a lit screen, and two benches.
       Visual only (no new colliders, no text), so the deck, stair and quest routes are unchanged. */
    {
      const gz0 = S.z0 - 0.25, gz1 = S.z1 + 0.25;
      for (const z of [gz0, gz1 - 0.22]) {
        B.box(f, D.x0 - 0.05, D.x0 + 0.3, D.y, D.y + 3.0, z, z + 0.22, "metal", "unit");
        B.box(f, D.x0 - 0.07, D.x0 + 0.32, D.y + 2.55, D.y + 2.62, z - 0.01, z + 0.23, "neonCyan", "unit");
      }
      B.box(f, D.x0 - 0.08, D.x0 + 0.34, D.y + 3.0, D.y + 3.28, gz0 - 0.05, gz1 + 0.05, "metal", "unit");
      B.box(f, D.x0 - 0.1, D.x0 + 0.36, D.y + 2.92, D.y + 3.0, gz0 - 0.02, gz1 + 0.02, "neonCyan", "unit");
      // relay console against the east railing, facing the stair
      const kx = D.x1 - 0.75, kz = cz + 1.9;
      B.box(f, kx - 0.45, kx + 0.4, D.y, D.y + 1.15, kz - 0.7, kz + 0.7, { side: "dark", top: "metal" }, "unit");
      B.box(f, kx - 0.47, kx - 0.44, D.y + 0.45, D.y + 0.95, kz - 0.5, kz + 0.5, "dimCyan", "unit");
      B.box(f, kx - 0.5, kx + 0.45, D.y + 1.15, D.y + 1.22, kz - 0.75, kz + 0.75, "metal", "unit");
      B.box(f, kx - 0.05, kx + 0.05, D.y + 1.22, D.y + 2.3, kz - 0.05, kz + 0.05, "metal", "unit");
      B.box(f, kx - 0.04, kx + 0.04, D.y + 2.3, D.y + 2.42, kz - 0.04, kz + 0.04, "neonAmber", "unit");
      // benches along the north and south railings
      for (const [bz, face] of [[D.z0 + 0.55, 1], [D.z1 - 0.55, -1]]) {
        B.box(f, cx - 2.2, cx - 0.4, D.y + 0.42, D.y + 0.5, bz - 0.25, bz + 0.25, "wood", "unit");
        for (const bx of [cx - 2.0, cx - 0.6]) B.box(f, bx - 0.05, bx + 0.05, D.y, D.y + 0.42, bz - 0.2, bz + 0.2, "metal", "unit");
      }
    }
    // a stretch of skyrail track overhead, running out past the boundary
    for (let k = 0; k < 7; k++) {
      const x = 22 + k * 7, z = -36 + k * 1.2;
      if (Math.hypot(x, z) > 70) break;
      B.box(f, x - 3.6, x + 3.6, 9.4, 10, z - 0.6, z + 0.6, { side: "metal", top: "dark" }, "unit");
      B.box(f, x - 3.6, x + 3.6, 9.35, 9.42, z + 0.6, z + 0.66, "neonCyan", "unit");
      if (k % 2 === 0 && Math.hypot(x, z) < 56) { B.box(f, x - 0.35, x + 0.35, 0, 9.4, z - 0.35, z + 0.35, "concrete", "unit"); box(x, z, 0.4, 0.4); }
    }
    for (const [x, z] of [[24, -26.5], [24, -18]]) lamp(x, z, "neonCyan", "#6fe8ff", 0);
  }

  /* ---------------- Glasswatch Lane (-40,-28): 9 m black-glass post with a cold white eye, recessed pocket ---------------- */
  let eyeSweep = null;
  {
    const L = LANDMARKS.glasswatch;
    const f = new Frame(L.x, L.z, 0);
    B.cyl(f, 0, 0, 1.1, 1.2, 0, 0.5, "concreteDark", 6);
    const post = new THREE.CylinderGeometry(0.35, 0.62, 8.5, 6, 1);
    B.geom("glassBlack", post, new THREE.Matrix4().makeTranslation(L.x, 0.5 + 4.25, L.z)); post.dispose();
    for (let k = 0; k < 3; k++) B.cyl(f, 0, 0, 0.5 - k * 0.05, 0.5 - k * 0.05, 2 + k * 2.2, 2.06 + k * 2.2, "neonWhite", 6, false);
    ctag="glasspost",circle(L.x, L.z, 1.2);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color("#eef4ff").multiplyScalar(1.8) }));
    eye.position.set(L.x, 9.2, L.z); root.add(eye);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 6, 24), M.metal); ring.position.copy(eye.position); root.add(ring);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: M.glowTex, color: new THREE.Color("#dfe9ff").multiplyScalar(0.7), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.set(3.4, 3.4, 1); halo.position.copy(eye.position); root.add(halo);
    // sweeping scan cone
    const cone = new THREE.Mesh(new THREE.ConeGeometry(3.2, 9, 24, 1, true), softBeam(THREE, new THREE.Color("#cfe0ff").multiplyScalar(0.09)));
    cone.geometry.translate(0, -4.5, 0); const pivot = new THREE.Group(); pivot.position.copy(eye.position); pivot.add(cone); cone.rotation.x = 0.0; root.add(pivot);
    eyeSweep = (t) => { if (api.eyeQuiet) { /* Session 42: White Eye Patrol cleared, the sweep stops and the eye dims */
        pivot.rotation.set(0.55, 0, 0); if (cone.visible) cone.visible = false; eye.material.color.set("#8a94a8"); ring.rotation.set(Math.PI / 2, 0, 0); return; }
        if (!cone.visible) { cone.visible = true; eye.material.color.set("#eef4ff").multiplyScalar(1.8); }
        pivot.rotation.set(0.55, t * 0.5, 0); ring.rotation.set(Math.PI / 2 + Math.sin(t) * 0.2, t * 0.7, 0); };
    // recessed combat pocket behind the corner (around -42,-30 and -37,-22): L-shaped walls, hazard paint, barricades
    const pk = new Frame(-43, -32, 0.35);
    B.box(pk, -6, 6, 0, 5, -4.5, -4, { side: "concreteDark", top: "roof" }, "unit");
    B.box(pk, -6.5, -6, 0, 5, -4.5, 3, { side: "concreteDark", top: "roof" }, "unit");
    B.box(pk, -6, 6, 4.6, 4.75, -4.4, -4.25, "neonWhite", "unit");
    for (let k = 0; k < 6; k++) B.box(pk, -5 + k * 1.8, -4.4 + k * 1.8, 0.01, 0.02, -3.9, -3.5, "neonAmber", "unit");
    const pw = pk.p(0, 0, -4.25); ctag="pocket",box(pw[0], pw[2], 6, 0.3, 0.35);
    const pw2 = pk.p(-6.25, 0, -0.75); ctag="pocket2",box(pw2[0], pw2[2], 0.3, 3.8, 0.35);
    for (const [bx, bz] of [[2, 0.5], [-2.5, 1.5]]) { const p = pk.p(bx, 0, bz); B.box(new Frame(p[0], p[2], 0.35 + bx * 0.2), -0.9, 0.9, 0, 0.9, -0.2, 0.2, "metal", "unit"); B.box(new Frame(p[0], p[2], 0.35 + bx * 0.2), -0.9, 0.9, 0.7, 0.8, 0.2, 0.22, "neonAmber", "unit"); box(p[0], p[2], 0.95, 0.3, 0.35 + bx * 0.2); }
  }

  /* ---------------- Lantern Court (24,29): warm lantern canopy at 5 m, pulse rig, shelter (12,35) ---------------- */
  let lanternMesh = null, pulseRings = [];
  {
    const L = LANDMARKS.lantern, f = new Frame(L.x, L.z, 0);
    const R = 9;
    const posts = [];
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + 0.2; const x = L.x + Math.cos(a) * R, z = L.z + Math.sin(a) * R; posts.push([x, z]); if (!clear(x, z, 0.3)) continue; B.cyl(W, x, z, 0.14, 0.12, 0, 5.4, "wood", 8, true); B.cyl(W, x, z, 0.3, 0.3, 0, 0.3, "concreteDark", 8); circle(x, z, 0.3); }
    const lanternPos = [];
    for (let i = 0; i < posts.length; i++) {
      for (const j of [i + 1, i + 4]) {
        const a = posts[i], b = posts[j % posts.length];
        const pts = cable([a[0], 5.2, a[1]], [b[0], 5.2, b[1]], j === i + 1 ? 0.35 : 0.9);
        for (let k = 2; k < pts.length - 1; k += 3) lanternPos.push(pts[k]);
      }
    }
    const lgeo = new THREE.CylinderGeometry(0.11, 0.13, 0.3, 8); owned.push(lgeo);
    const lmat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffb45c").multiplyScalar(1.6) });
    lanternMesh = new THREE.InstancedMesh(lgeo, lmat, lanternPos.length);
    const d = new THREE.Object3D();
    lanternPos.forEach((p, i) => { d.position.set(p.x, p.y - 0.3, p.z); d.updateMatrix(); lanternMesh.setMatrixAt(i, d.matrix); const c = new THREE.Color(i % 5 === 0 ? "#ff6a7a" : i % 3 === 0 ? "#ffd27a" : "#ffb45c"); lanternMesh.setColorAt(i, c); });
    root.add(lanternMesh);
    // canopy cloth panels between some posts
    for (let i = 0; i < posts.length; i += 2) { const a = posts[i], b = posts[(i + 1) % posts.length]; const A = B.acc("fabricRed"); A.quad([a[0], 5.0, a[1]], [b[0], 5.0, b[1]], [b[0] * 0.75 + L.x * 0.25, 5.8, b[1] * 0.75 + L.z * 0.25], [a[0] * 0.75 + L.x * 0.25, 5.8, a[1] * 0.75 + L.z * 0.25], [0, -1, 0]); A.quad([b[0], 5.0, b[1]], [a[0], 5.0, a[1]], [a[0] * 0.75 + L.x * 0.25, 5.8, a[1] * 0.75 + L.z * 0.25], [b[0] * 0.75 + L.x * 0.25, 5.8, b[1] * 0.75 + L.z * 0.25], [0, 1, 0]); }
    // pulse rig: 11 m antenna with pulsing rings
    B.cyl(f, 0, 0, 1.0, 1.1, 0, 0.6, "concreteDark", 10);
    B.cyl(f, 0, 0, 0.2, 0.12, 0.6, 11, "metal", 8, true);
    for (let k = 0; k < 3; k++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.9 - k * 0.15, 0.04, 6, 28), new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffb45c").multiplyScalar(2.4), transparent: true })); r.rotation.x = Math.PI / 2; r.position.set(L.x, 4 + k * 2.8, L.z); root.add(r); pulseRings.push(r); }
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), M.warm); top.position.set(L.x, 11.2, L.z); root.add(top);
    const th = new THREE.Sprite(new THREE.SpriteMaterial({ map: M.glowTex, color: new THREE.Color("#ffb45c").multiplyScalar(1.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); th.scale.set(3.4, 3.4, 1); th.position.copy(top.position); root.add(th);
    ctag="lanternrig",circle(L.x, L.z, 1.15);
    // tables and benches under the canopy
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + 0.6, x = L.x + Math.cos(a) * 5, z = L.z + Math.sin(a) * 5; if (!clear(x, z, 0.65)) continue; B.cyl(W, x, z, 0.6, 0.6, 0.75, 0.82, "wood", 10); B.cyl(W, x, z, 0.08, 0.08, 0, 0.75, "dark", 6, false); circle(x, z, 0.65); }
    // shelter at (12,35): small warm-lit refuge with an open door
    const S0 = LANDMARKS.shelter, sf = new Frame(S0.x, S0.z + 2, Math.atan2(L.x - S0.x, L.z - S0.z) * 0 + Math.PI);
    B.box(sf, -3, 3, 0, 3.6, -2.5, 2.5, { side: "concrete", top: "roof" }, "unit");
    B.box(sf, -3.4, 3.4, 3.6, 3.9, -2.9, 2.9, { side: "wood", top: "roof" }, "unit");
    B.panel(sf, -0.8, 0.8, 0, 2.3, 2.51, "warm", "unit");
    B.panel(sf, 1.4, 2.5, 1.2, 2.2, 2.51, "dimAmber", "unit");
    B.panel(sf, -2.5, -1.4, 1.2, 2.2, 2.51, "dimAmber", "unit");
    const aw = B.acc("fabricAmber"); aw.quad(sf.p(-1.6, 2.6, 4.0), sf.p(1.6, 2.6, 4.0), sf.p(1.6, 3.2, 2.5), sf.p(-1.6, 3.2, 2.5), sf.v(0, 1, 0.3)); aw.quad(sf.p(1.6, 2.6, 4.0), sf.p(-1.6, 2.6, 4.0), sf.p(-1.6, 3.2, 2.5), sf.p(1.6, 3.2, 2.5), sf.v(0, -1, -0.3));
    ctag="shelter",box(S0.x, S0.z + 2, 3.05, 2.55, Math.PI);
    lamp(S0.x + 3.6, S0.z - 1.2, "warm", "#ffb46b");
    const sl = new THREE.PointLight("#ffb46b", 10, 9, 1.6); sl.position.set(...sf.p(0, 2.2, 3.6)); root.add(sl);
  }

  /* ---------------- walkway lamps, trees, clutter along the routes ---------------- */
  for (const [a, b] of PATHS) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]); const ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len;
    for (let s = 6; s < len - 4; s += 11) {
      const side = (Math.floor(s / 11) % 2) ? 1 : -1, x = a[0] + ux * s - uz * 2.5 * side, z = a[1] + uz * s + ux * 2.5 * side;
      if (Math.hypot(x, z) < 16.5 || Math.hypot(x, z) > RADIUS - 1) continue;
      if (Object.values(LANDMARKS).some((l) => Math.hypot(x - l.x, z - l.z) < l.r * 0.85)) continue;
      if (colliders.some((c) => c.r ? Math.hypot(x - c.x, z - c.z) < c.r + 0.8 : false)) continue;
      if (BEACONS.some(([bx, bz]) => Math.hypot(x - bx, z - bz) < 2.5)) continue;
      const k = Math.floor(rand() * 10);
      if (k < 6) lamp(x, z, ["neonCyan", "neonPink", "neonViolet"][k % 3], ["#6fe8ff", "#ff7ad0", "#b884ff"][k % 3], Math.atan2(uz * side, -ux * side) + Math.PI);
      else if (k < 8) tree(x, z, 0.85, k % 2 ? "foliage2" : "foliage");
      else vending(x, z, Math.atan2(-uz * side, ux * side) * 0 + Math.atan2(uz * side, -ux * side) * 0 + Math.atan2(-(-uz * side), -(ux * side)), "neonPink");
    }
  }

  // Neighborhood wayfinding. Sidewalk clearance and quest endpoints stay untouched.
  const markers = [[-21.2,8.2,.22,8],[-13.9,-19.2,.26,9],[33,-16.7,.1,10],
    [-34,-23.7,1.42,11],[20.4,23.1,-.21,12],[54.7,-2.7,-1.2,13],[26.3,51.2,-.06,14]];
  for (let i=0;i<markers.length;i++) {
    const [x,z,angle,sign]=markers[i];
    if(pathDist(x,z)>2 && heightAt(x,z)<.1 && !colliders.some(c=>{
      const dx=x-c.x,dz=z-c.z;
      if(c.r)return Math.hypot(dx,dz)<c.r+.50;
      const u=dx*(c.c??1)-dz*(c.s??0),v=dx*(c.s??0)+dz*(c.c??1);
      return Math.abs(u)<c.hx+.5&&Math.abs(v)<c.hz+.5;
    })) routePost(B,x,z,angle,sign,i);
  }

  /* ---------------- NPC placeholder anchors (design/npcs.json; not interactive yet) ---------------- */
  const anchors = [];
  const story = new Set(["lumi", "kaizen", "cipher", "kage", "scribe"]);
  const anchorMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffd27a").multiplyScalar(1.3), transparent: true, opacity: 0.85 });
  const anchorRing = new THREE.RingGeometry(0.45, 0.55, 32); owned.push(anchorRing);
  const anchorGem = new THREE.OctahedronGeometry(0.16, 0); owned.push(anchorGem);
  for (const n of npcs) {
    if (story.has(n.id)) continue;
    const g = new THREE.Group(); g.name = "anchor:" + n.id; g.position.set(n.pos.x, heightAt(n.pos.x, n.pos.z), n.pos.z);
    const r = new THREE.Mesh(anchorRing, anchorMat); r.rotation.x = -Math.PI / 2; r.position.y = 0.03; g.add(r);
    const gem = new THREE.Mesh(anchorGem, anchorMat); gem.position.y = 1.6; g.add(gem);
    g.userData = { id: n.id, name: n.name, role: n.role };
    root.add(g); anchors.push(g);
  }
  animated.push((dt, t) => { for (const a of anchors) a.children[1].position.y = 1.6 + Math.sin(t * 2 + a.position.x) * 0.08; });

  /* ---------------- lamp light pools (fake light on the ground) and light shafts ---------------- */
  {
    const geo = new THREE.PlaneGeometry(1, 1); owned.push(geo);
    const shaftTex = (() => { const [c, g] = cv(64, 128); const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, "rgba(255,255,255,0.9)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 128);
      const gx = g.createLinearGradient(0, 0, 64, 0); gx.addColorStop(0, "rgba(0,0,0,1)"); gx.addColorStop(0.5, "rgba(0,0,0,0)"); gx.addColorStop(1, "rgba(0,0,0,1)"); g.globalCompositeOperation = "destination-out"; g.fillStyle = gx; g.fillRect(0, 0, 64, 128); return tex(THREE, c, true, false); })();
    owned.push(shaftTex);
    const byColor = new Map();
    for (const [x, z, c, r] of lampPools) { if (!byColor.has(c)) byColor.set(c, []); byColor.get(c).push([x, z, r]); }
    for (const [c, list] of byColor) {
      const mat = new THREE.MeshBasicMaterial({ map: M.glowTex, color: new THREE.Color(c).multiplyScalar(0.55), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
      const im = new THREE.InstancedMesh(geo, mat, list.length); const d = new THREE.Object3D();
      list.forEach(([x, z, r], i) => { d.position.set(x, 0.025, z); d.rotation.set(-Math.PI / 2, 0, 0); d.scale.set(r * 2, r * 2, 1); d.updateMatrix(); im.setMatrixAt(i, d.matrix); });
      root.add(im);
      const shaftMat = softBeam(THREE, new THREE.Color(c).multiplyScalar(0.22));
      const shaftGeo = new THREE.ConeGeometry(1.3, 4.2, 16, 1, true); shaftGeo.translate(0, -2.1, 0); owned.push(shaftGeo);
      const sh = new THREE.InstancedMesh(shaftGeo, shaftMat, list.length);
      list.forEach(([x, z], i) => { d.position.set(x, 4.3, z); d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1); d.updateMatrix(); sh.setMatrixAt(i, d.matrix); });
      root.add(sh); sh.userData.fgBudgetDetail=40;
    }
  }
  // cables
  if (cableSegs.length) { const g = new THREE.BufferGeometry().setFromPoints(cableSegs); const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: "#2a2036" })); root.add(l); }
  // flicker bulbs (market)
  let bulbMesh = null;
  {
    const g = new THREE.SphereGeometry(0.09, 8, 6); owned.push(g);
    bulbMesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffc070").multiplyScalar(2.6) }), flickerBulbs.length);
    const d = new THREE.Object3D(); flickerBulbs.forEach((p, i) => { d.position.set(p[0] ?? p.x, p[1] ?? p.y, p[2] ?? p.z); d.updateMatrix(); bulbMesh.setMatrixAt(i, d.matrix); }); root.add(bulbMesh);
    animated.push((dt, t) => { const k = 0.85 + 0.15 * Math.sin(t * 9) * Math.sin(t * 23.7); bulbMesh.material.color.setRGB(2.6 * k, 1.95 * k, 1.1 * k); marketLight.intensity = 38 * (0.85 + 0.15 * k + (Math.sin(t * 31) > 0.97 ? -0.4 : 0)); });
  }
  // steam (market) and floating motes (plaza)
  const particleSystems = [];
  function particles(n, spawn, color, size, opacity, speed, life) {
    const pos = new Float32Array(n * 3), ph = new Float32Array(n), org = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const p = spawn(i); org.set(p, i * 3); pos.set(p, i * 3); ph[i] = rand() * life; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({ size, map: M.glowTex, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying float vFade;").replace("#include <project_vertex>", "#include <project_vertex>\nvFade = smoothstep(2.5, 6.0, -mvPosition.z);");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vFade;").replace("#include <premultiplied_alpha_fragment>", "gl_FragColor.a *= vFade;\n#include <premultiplied_alpha_fragment>");
    };
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.userData.fgBudgetDetail=18; root.add(pts); owned.push(g, m);
    particleSystems.push((dt, t) => { for (let i = 0; i < n; i++) { const a = ((t + ph[i]) % life) / life; pos[i * 3] = org[i * 3] + Math.sin(t * 0.7 + i) * 0.3 * a + speed[0] * a; pos[i * 3 + 1] = org[i * 3 + 1] + speed[1] * a; pos[i * 3 + 2] = org[i * 3 + 2] + Math.cos(t * 0.6 + i) * 0.3 * a + speed[2] * a; } g.attributes.position.needsUpdate = true; m.opacity = opacity; });
    return pts;
  }
  particles(quality === "high" ? 140 : 70, (i) => { const s = steamSources[i % steamSources.length]; return [s[0] + (rand() - 0.5) * 0.4, s[1], s[2] + (rand() - 0.5) * 0.4]; }, new THREE.Color("#ffcf9a").multiplyScalar(0.5), 1.4, 0.35, [0.4, 3.2, 0.2], 3.5);
  particles(quality === "high" ? 160 : 80, () => { const a = rand() * Math.PI * 2, r = 2 + rand() * 9; return [F.x + Math.cos(a) * r, 0.5 + rand() * 6, F.z + Math.sin(a) * r * 0.8]; }, new THREE.Color("#c88bff").multiplyScalar(1.2), 0.08, 0.7, [0, 1.2, 0], 8);

  /* ---------------- distant skyline: three hazy layers, megatowers with neon crowns ---------------- */
  {
    const S = new Builder(THREE);
    const towers = [];
    const layers = [[95, 140, 60, 28, 70, 0.35], [150, 220, 70, 40, 120, 0.6], [240, 330, 55, 60, 170, 0.8]];
    for (const [r0, r1, n, hmin, hmax, haze] of layers) {
      for (let i = 0; i < n; i++) {
        const a = rand() * Math.PI * 2, r = r0 + rand() * (r1 - r0), x = Math.cos(a) * r, z = Math.sin(a) * r;
        const w = 10 + rand() * 18, d = 10 + rand() * 18, h = hmin + rand() * (hmax - hmin);
        towers.push([x, z, w, d, h, haze, a]);
      }
    }
    // hero megatowers framing the Fracture view (north) and the east
    towers.push([-38, -150, 26, 26, 210, 0.45, 0, true], [46, -190, 22, 22, 170, 0.55, 0, true], [150, -70, 24, 24, 160, 0.55, 0, true], [-140, 60, 26, 26, 150, 0.6, 0, true], [90, 150, 22, 22, 140, 0.6, 0, true]);
    const colors = [];
    for (const [x, z, w, d, h, haze, a, hero] of towers) {
      const f = new Frame(x, z, Math.atan2(-x, -z));
      const before = S.acc("sky").p.length;
      S.box(f, -w / 2, w / 2, 0, h, -d / 2, d / 2, { side: "sky", top: "sky" }, { su: 19.2 * 1.6, sv: 25.6 * 1.6, ou: rand() * 4, ov: rand() });
      if (hero) {
        S.box(f, -w / 2 + 3, w / 2 - 3, h, h + 25, -d / 2 + 3, d / 2 - 3, { side: "sky", top: "sky" }, { su: 30, sv: 40 });
        for (let k = 0; k < 4; k++) S.box(f, -w / 2 + 2.6, w / 2 - 2.6, h + 5 + k * 5, h + 5.6 + k * 5, -d / 2 + 2.6, d / 2 - 2.6, ["neonPink", "neonCyan", "neonViolet", "neonPink"][k], "unit");
        S.cyl(f, 0, 0, 0.6, 0.2, h + 25, h + 60, "neonRed", 6);
        S.panel(f, -w / 2 + 1, w / 2 - 1, h * 0.55, h * 0.55 + w * 0.7, d / 2 + 0.5, "sign", signCell(Math.floor(rand() * 16)));
      } else if (rand() < 0.35) {
        S.box(f, -w / 2, w / 2, h - 1.2, h - 0.6, d / 2, d / 2 + 0.3, ["neonPink", "neonCyan", "neonViolet"][Math.floor(rand() * 3)], "unit");
      }
      const after = S.acc("sky").p.length;
      for (let i = before; i < after; i += 3) colors.push(haze, 0, 0);
    }
    S.acc("sky").c = colors;
    const skyMat = new THREE.MeshBasicMaterial({ map: M.facade1.emissiveMap, color: "#ffffff", vertexColors: true, fog: false });
    skyMat.onBeforeCompile = (sh) => {
      sh.uniforms.uHaze = { value: new THREE.Color("#262847") };
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying float vH;").replace("#include <project_vertex>", "#include <project_vertex>\nvH = (modelMatrix * vec4(transformed,1.0)).y;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uHaze; varying float vH;")
        .replace("#include <color_fragment>", `float hz = vColor.r; vec3 baseC = vec3(0.035, 0.025, 0.07) + diffuseColor.rgb * 0.9;
          float lowHaze = 1.0 - smoothstep(0.0, 90.0, vH);
          diffuseColor.rgb = mix(baseC, uHaze, clamp(hz * 0.75 + lowHaze * 0.35, 0.0, 0.92));`);
    };
    const meshes = S.build({ sky: skyMat, neonPink: M.neonPink, neonCyan: M.neonCyan, neonViolet: M.neonViolet, neonRed: M.neonRed, sign: M.sign }, root);
    for (const m of meshes) { m.material === skyMat || (m.material = m.material.clone(), m.material.fog = false); }
    owned.push(skyMat);
  }

  /* ---------------- build merged static meshes ---------------- */
  const meshes = B.build(M, root, { receiveShadow: true });

  /* ---------------- environment map for PBR (wet ground, black glass) ---------------- */
  let env = null;
  {
    const envScene = new THREE.Scene();
    const s2 = createSky(THREE, { radius: 50, compact:true }); envScene.add(s2.mesh);
    const cols = ["#ff3fb0", "#2fe6ff", "#a64dff", "#ffb03a"];
    for (let i = 0; i < 26; i++) {
      const a = i / 26 * Math.PI * 2, h = 6 + rand() * 14;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(3 + rand() * 5, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(cols[i % 4]).multiplyScalar(i % 3 ? 0.4 : 1.4), side: THREE.DoubleSide }));
      m.position.set(Math.cos(a) * 30, h / 2 + 1, Math.sin(a) * 30); m.lookAt(0, h / 2, 0); envScene.add(m);
    }
    const pm = new THREE.PMREMGenerator(renderer);
    env = pm.fromScene(envScene, 0.02).texture; pm.dispose();
    envScene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
  }

  let tAcc = 0;
  function update(dt, t, camera) {
    tAcc = t;
    sky.mesh.position.copy(camera.position);
    sky.update(t);
    groundU.uTime.value = t;
    for (const f of animated) f(dt, t);
    for (const f of particleSystems) f(dt, t);
    eyeSweep?.(t);
    pennants.forEach((p, i) => { p.rotation.x = Math.sin(t * 3 + i) * 0.35; });
    pulseRings.forEach((r, i) => { if (api.rigSteady) { /* Session 42: Missing Beat done, the rig pulses steadily */
        const w = 0.5 + 0.5 * Math.sin(t * 2.2 - i * 0.9); r.scale.setScalar(1 + w * 0.35); r.material.opacity = 0.55 + 0.45 * w; return; }
        const k = ((t * 0.5 + i / 3) % 1); r.scale.setScalar(1 + k * 1.4); r.material.opacity = 1 - k; });
    // keep the moon shadow box around the camera target
  }
  function setReflection(target, matrix, on) { groundU.tRefl.value = target; groundU.mRefl.value = matrix; groundU.uReflOn.value = on ? 1 : 0; }
  function followShadow(x, z) { moon.position.set(x - 18, 30, z - 26); moon.target.position.set(x, 0, z); moon.target.updateMatrixWorld(); }
  function dispose() { root.removeFromParent(); root.traverse((o) => { o.geometry?.dispose?.(); }); for (const o of owned) o.dispose?.(); }
  buildDistricts(THREE,root,colliders);
  buildLandmarks(THREE,root,colliders);
  const dressing = buildDressing(THREE, root, colliders, toonGradient); /* Session 43: Lowline dressing */
  const api = {
    root, colliders, heightAt, update, env, setReflection, followShadow, moon, ground, reflectHide: [ground, outerGround],
    dressing, landmarks: LANDMARKS, paths: PATHS, anchors, buildings: placed.length, dispose,
    eyeQuiet: false, rigSteady: false /* Session 42 reactive states */
  };
  return api;
}
