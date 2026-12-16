/* Session 33: Citizens of the Grid.
   Ambient, generic anime townsfolk walking the Neon Plaza streets on their own.
   - Built from simple cel-shaded toon parts (same toon gradient as the rest of the game) with an ink outline hull,
     drawn as InstancedMeshes: about 20 draw calls for the whole crowd, no skinning, no new assets.
   - Looks vary by outfit, hair, skin and trouser colours; four hair shapes (short, bob, long, puff) and two builds.
   - Walk routes follow the authored walkways (layout PATHS), staying on one side; walkers avoid colliders.
   - Idle pauses at spots, a few pairs standing and chatting, stepping aside / stopping when the player is close,
     and scattering away from active enemies.
   - Citizens are NOT colliders: they never block the player, quests or combat.
   - No names, dialogue or text. None of the Originals or owner avatars are used. */
import { PATHS } from "./lowline/layout.js";

const DESKTOP_COUNT = 20, PHONE_COUNT = 10;
const WALK = 1.25, RUN = 2.6;

function phoneLike() {
  try { return matchMedia("(pointer: coarse)").matches || Math.min(innerWidth, innerHeight) < 600; } catch { return false; }
}
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function createCitizens({ THREE, scene, world, characterRoot, camera, combat }) {
  const phone = phoneLike();
  const count = phone ? PHONE_COUNT : DESKTOP_COUNT;
  const rand = mulberry(3317);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];

  const gradient = new THREE.DataTexture(new Uint8Array([72,65,100,255,126,116,157,255,190,183,211,255,245,242,255,255]), 4, 1, THREE.RGBAFormat);
  gradient.magFilter = gradient.minFilter = THREE.NearestFilter; gradient.generateMipmaps = false; gradient.needsUpdate = true;
  const toon = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: gradient });
  const ink = new THREE.MeshBasicMaterial({ color: "#160d22", side: THREE.BackSide });

  const root = new THREE.Group();
  root.name = "Citizens of the Grid";
  root.visible = false;
  scene.add(root);

  /* ---------- part geometry (unit-ish, positioned in body space, feet at y=0, facing +z) ---------- */
  const G = {};
  const place = (g, x, y, z, sx = 1, sy = 1, sz = 1) => { g.scale(sx, sy, sz); g.translate(x, y, z); return g; };
  G.torso = place(new THREE.CylinderGeometry(0.2, 0.17, 0.52, 10, 1), 0, 1.08, 0, 1, 1, 0.78);
  G.hipsF = place(new THREE.CylinderGeometry(0.17, 0.3, 0.42, 10, 1), 0, 0.66, 0, 1, 1, 0.8);   // dress / coat skirt
  G.hipsM = place(new THREE.CylinderGeometry(0.18, 0.17, 0.2, 10, 1), 0, 0.78, 0, 1, 1, 0.8);
  G.neck = place(new THREE.CylinderGeometry(0.05, 0.055, 0.08, 8, 1), 0, 1.37, 0);
  G.head = place(new THREE.SphereGeometry(0.15, 14, 12), 0, 1.52, 0, 0.92, 1.08, 0.95);
  G.eye = new THREE.SphereGeometry(0.024, 6, 5);
  G.leg = (() => { const g = new THREE.CylinderGeometry(0.062, 0.05, 0.7, 7, 1); g.translate(0, -0.35, 0); return g; })(); // pivot at hip
  G.shoe = place(new THREE.BoxGeometry(0.1, 0.07, 0.2), 0, -0.68, 0.035);
  G.arm = (() => { const g = new THREE.CylinderGeometry(0.048, 0.04, 0.5, 7, 1); g.translate(0, -0.25, 0); return g; })();  // pivot at shoulder
  G.hand = place(new THREE.SphereGeometry(0.045, 7, 6), 0, -0.52, 0);
  // hair shapes
  G.hairShort = place(new THREE.SphereGeometry(0.166, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), 0, 1.535, -0.012, 0.96, 1.08, 1.0);
  G.hairBob = place(new THREE.SphereGeometry(0.172, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.78), 0, 1.53, -0.02, 0.98, 1.1, 1.02);
  G.hairLongTop = G.hairBob;
  G.hairLongBack = place(new THREE.BoxGeometry(0.25, 0.42, 0.09), 0, 1.3, -0.13);
  G.hairPuffTop = G.hairShort;
  G.hairPuff = place(new THREE.SphereGeometry(0.1, 10, 8), 0, 1.66, -0.1, 1.1, 1, 1);
  const HAIR = [
    ["hairShort"], ["hairBob"], ["hairBob", "hairLongBack"], ["hairShort", "hairPuff"]
  ];

  const OUTFITS = ["#d9557a", "#3f7fd1", "#e0a33a", "#4fae8a", "#8a5cc7", "#d8d3e6", "#c9553f", "#3b8fa8", "#b8c94a", "#e07fb0", "#5a6a8f", "#f0c27a"];
  const HAIRS = ["#1d1a26", "#3b2a24", "#6b4632", "#b98a55", "#d9c27a", "#8a8fa8", "#7a4fb0", "#c8557a", "#2f6f8a", "#e8e2d6"];
  const SKINS = ["#f1c9a8", "#e2b08a", "#c68a62", "#9c6444", "#74462f", "#f6d6bf"];
  const PANTS = ["#2c2a3d", "#3d3a52", "#4a3f36", "#26364a", "#565066"];

  /* ---------- routes along the walkways ---------- */
  const collides = (x, z) => world.collides(x, z);
  const heightAt = (x, z) => world.heightAt(x, z);
  function clear(x, z, pad = 0.45) {
    if (Math.hypot(x, z) > 64) return false;
    if (heightAt(x, z) > 0.05) return false; // keep off the Skyrail stair and deck
    for (const [dx, dz] of [[0, 0], [pad, 0], [-pad, 0], [0, pad], [0, -pad]]) if (collides(x + dx, z + dz)) return false;
    return true;
  }
  // Build routes: chains of connected PATHS segments, offset sideways so two directions pass each other.
  const routes = [];
  {
    const segs = PATHS.map(([a, b]) => [a, b]);
    const used = new Set();
    for (let i = 0; i < segs.length; i++) {
      if (used.has(i)) continue;
      const chain = [segs[i][0], segs[i][1]]; used.add(i);
      let grew = true;
      while (grew) {
        grew = false;
        for (let j = 0; j < segs.length; j++) {
          if (used.has(j)) continue;
          const end = chain[chain.length - 1], start = chain[0];
          const same = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.01;
          if (same(segs[j][0], end)) { chain.push(segs[j][1]); used.add(j); grew = true; }
          else if (same(segs[j][1], end)) { chain.push(segs[j][0]); used.add(j); grew = true; }
          else if (same(segs[j][1], start)) { chain.unshift(segs[j][0]); used.add(j); grew = true; }
          else if (same(segs[j][0], start)) { chain.unshift(segs[j][1]); used.add(j); grew = true; }
        }
      }
      routes.push(chain);
    }
  }
  function offsetPoint(chain, i, off) {
    const p = chain[i], a = chain[Math.max(0, i - 1)], b = chain[Math.min(chain.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    return [p[0] - dz / l * off, p[1] + dx / l * off];
  }
  // densify a route into waypoints ~2 m apart, dropping blocked stretches
  function lane(chain, off) {
    const pts = [];
    for (let i = 0; i < chain.length - 1; i++) {
      const a = offsetPoint(chain, i, off), b = offsetPoint(chain, i + 1, off);
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len / 2));
      for (let k = 0; k < n; k++) { const t = k / n; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    pts.push(offsetPoint(chain, chain.length - 1, off));
    return pts;
  }
  const lanes = [];
  for (const chain of routes) for (const off of [1.35, -1.35, 0.6]) { const l = lane(chain, off); if (l.length > 4) lanes.push(l); }

  /* ---------- citizens ---------- */
  const citizens = [];
  function nearestLanePoint(x, z) {
    let best = null;
    lanes.forEach((l, li) => l.forEach((p, pi) => { const d = Math.hypot(p[0] - x, p[1] - z); if ((!best || d < best.d) && clear(p[0], p[1])) best = { li, pi, d }; }));
    return best;
  }
  function spawnWalker(laneIdx, idx) {
    const l = lanes[laneIdx];
    let pi = Math.floor(rand() * l.length), tries = 0;
    while (!clear(l[pi][0], l[pi][1]) && tries++ < 30) pi = Math.floor(rand() * l.length);
    return { kind: "walk", lane: laneIdx, pi, dir: rand() < 0.5 ? 1 : -1, x: l[pi][0], z: l[pi][1] };
  }
  const pairSpots = [[-6.5, 9.5], [9, -4.5], [-13, 14], [17, 12], [-24, 2]];
  const idleSpots = [[5.5, 11], [-10, -3], [12, 6.5], [-4, 15.5], [20, -8]];
  const nPairs = phone ? 1 : 2, nIdle = phone ? 1 : 3;
  let laneCursor = 0;
  for (let i = 0; i < nPairs * 2; i++) {
    const spot = pairSpots[Math.floor(i / 2) % pairSpots.length];
    const p = nearestLanePoint(spot[0], spot[1]);
    const base = p ? lanes[p.li][p.pi] : spot;
    const side = i % 2 ? 0.55 : -0.55;
    citizens.push({ kind: "pair", x: base[0] + side, z: base[1], home: [base[0] + side, base[1]], face: i % 2 ? -Math.PI / 2 : Math.PI / 2, pairSide: side });
  }
  for (let i = 0; i < nIdle; i++) {
    const spot = idleSpots[i % idleSpots.length];
    const p = nearestLanePoint(spot[0], spot[1]);
    const base = p ? lanes[p.li][p.pi] : spot;
    citizens.push({ kind: "idle", x: base[0], z: base[1], home: [base[0], base[1]], face: rand() * Math.PI * 2 });
  }
  while (citizens.length < count) {
    const li = laneCursor++ % lanes.length;
    citizens.push(spawnWalker(li, citizens.length));
  }
  citizens.forEach((c, i) => {
    c.i = i;
    c.y = 0; c.yaw = c.face ?? rand() * Math.PI * 2; c.speed = 0; c.phase = rand() * 6.28;
    c.pause = 0; c.scale = 0.92 + rand() * 0.12;
    c.female = rand() < 0.5;
    c.hair = Math.floor(rand() * HAIR.length);
    if (!c.female && c.hair === 1) c.hair = 0;
    c.outfit = pick(OUTFITS); c.hairCol = pick(HAIRS); c.skin = pick(SKINS); c.pants = c.female && rand() < 0.5 ? c.outfit : pick(PANTS);
    c.flee = 0; c.fx = 0; c.fz = 0; c.side = 0; c.hidden = false; c.step = 0;
    c.targetYaw = c.yaw;
  });

  /* ---------- instanced parts ---------- */
  const meshes = [];
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  function makeSet(geo, n, outlineScale) {
    const m = new THREE.InstancedMesh(geo, toon, n);
    const o = new THREE.InstancedMesh(geo, ink, n);
    for (const im of [m, o]) { im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.count = 0; root.add(im); }
    m.castShadow = false; o.castShadow = false;
    m.userData.outline = o; m.userData.os = outlineScale;
    meshes.push(m);
    return m;
  }
  const N = citizens.length;
  const parts = {
    torso: makeSet(G.torso, N, 1.06), hipsF: makeSet(G.hipsF, N, 1.06), hipsM: makeSet(G.hipsM, N, 1.06),
    neck: makeSet(G.neck, N, 1.08), head: makeSet(G.head, N, 1.06), eyes: makeSet(G.eye, N * 2, 1),
    legL: makeSet(G.leg, N, 1.08), legR: makeSet(G.leg, N, 1.08), shoeL: makeSet(G.shoe, N, 1.1), shoeR: makeSet(G.shoe, N, 1.1),
    armL: makeSet(G.arm, N, 1.1), armR: makeSet(G.arm, N, 1.1), handL: makeSet(G.hand, N, 1.1), handR: makeSet(G.hand, N, 1.1),
    hairShort: makeSet(G.hairShort, N, 1.06), hairBob: makeSet(G.hairBob, N, 1.06), hairLongBack: makeSet(G.hairLongBack, N, 1.08), hairPuff: makeSet(G.hairPuff, N, 1.08)
  };
  parts.eyes.material = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  const counters = new Map();

  const body = new THREE.Object3D();   // citizen root transform
  const local = new THREE.Object3D();  // part in body space
  const m4 = new THREE.Matrix4();
  function put(mesh, color, outlineScale) {
    const k = counters.get(mesh) || 0;
    if (k >= mesh.instanceMatrix.count && k >= N * 2) return;
    body.updateMatrix(); local.updateMatrix();
    m4.multiplyMatrices(body.matrix, local.matrix);
    mesh.setMatrixAt(k, m4);
    if (color) { col.set(color); mesh.setColorAt(k, col); }
    const o = mesh.userData.outline;
    if (outlineScale !== 0) {
      local.scale.multiplyScalar(mesh.userData.os); local.updateMatrix();
      m4.multiplyMatrices(body.matrix, local.matrix);
      o.setMatrixAt(k, m4);
    }
    counters.set(mesh, k + 1);
  }
  function L(x, y, z, rx = 0, ry = 0, rz = 0, s = 1) { local.position.set(x, y, z); local.rotation.set(rx, ry, rz); local.scale.setScalar(s); }

  let time = 0, built = false, visible = 0;
  const stats = { count: N, phone, visible: 0, fleeing: 0, walks: 0 };

  function enemiesNow() {
    try { return (combat?.getState?.().enemies || []).filter(e => e.state !== "dying"); } catch { return []; }
  }

  function stepToward(c, tx, tz, sp, dt) {
    const dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz);
    if (d < 1e-4) return d;
    c.targetYaw = Math.atan2(dx, dz);
    const mv = Math.min(d, sp * dt);
    const nx = c.x + dx / d * mv, nz = c.z + dz / d * mv;
    if (!collides(nx, nz) || collides(c.x, c.z)) { c.x = nx; c.z = nz; c.speed = sp; }
    else { c.speed = 0; c.blocked = (c.blocked || 0) + dt; }
    return d;
  }
  function turn(c, dt) {
    let d = c.targetYaw - c.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    c.yaw += d * Math.min(1, dt * 6);
  }

  function nextWaypoint(c) {
    const l = lanes[c.lane];
    let tries = 0;
    do {
      c.pi += c.dir;
      if (c.pi >= l.length) { c.dir = -1; c.pi = l.length - 2; }
      if (c.pi < 0) { c.dir = 1; c.pi = 1; }
      tries++;
    } while (!clear(l[c.pi][0], l[c.pi][1]) && tries < l.length);
  }

  function update(dt) {
    const group = scene.getObjectByName("Neon Plaza · Fractured Grid");
    const active = world.isActive() && !world.room;
    root.visible = !!active && !(group && !group.visible);
    if (!root.visible) { stats.visible = 0; return; }
    dt = Math.min(dt, 0.1);
    time += dt;
    const P = characterRoot.position;
    const enemies = enemiesNow();
    counters.clear();
    visible = 0; let fleeing = 0;
    const cam = camera.position;
    for (const c of citizens) {
      c.speed = 0;
      const dp = Math.hypot(P.x - c.x, P.z - c.z);
      // active enemies nearby: scatter away
      let threat = null, td = 11;
      for (const e of enemies) { const d = Math.hypot(e.x - c.x, e.z - c.z); if (d < td) { td = d; threat = e; } }
      if (threat) { c.flee = 1.6; c.fx = threat.x; c.fz = threat.z; }
      else c.flee = Math.max(0, c.flee - dt);

      if (c.flee > 0) {
        fleeing++;
        const dx = c.x - c.fx, dz = c.z - c.fz, d = Math.hypot(dx, dz) || 1;
        if (d < 15) stepToward(c, c.x + dx / d * 3, c.z + dz / d * 3, RUN, dt);
        else c.targetYaw = Math.atan2(-dx, -dz);
      } else if (c.kind === "walk") {
        if (c.pause > 0) { c.pause -= dt; }
        else if (dp < 1.35) {
          // player close: stop and step aside
          c.speed = 0;
        } else {
          const l = lanes[c.lane], w = l[c.pi];
          const d = stepToward(c, w[0], w[1], WALK * (0.85 + (c.i % 4) * 0.08), dt);
          if (d < 0.35 || (c.blocked || 0) > 1.2) {
            c.blocked = 0;
            if (d < 0.35 && rand() < 0.07) c.pause = 1.5 + rand() * 3.5; // idle pause at a spot
            nextWaypoint(c);
          }
        }
      } else {
        // idle / pair: stand at home spot, step aside when the player comes close
        let tx = c.home[0], tz = c.home[1];
        if (dp < 1.5) { const dx = c.x - P.x, dz = c.z - P.z, d = dp || 1; tx = c.home[0] + dx / d * 1.1; tz = c.home[1] + dz / d * 1.1; if (!clear(tx, tz, 0.3)) { tx = c.home[0]; tz = c.home[1]; } }
        const d = Math.hypot(tx - c.x, tz - c.z);
        if (d > 0.08) stepToward(c, tx, tz, 0.9, dt);
        if (c.kind === "pair") {
          const other = citizens.find(o => o !== c && o.kind === "pair" && Math.hypot(o.home[0] - c.home[0], o.home[1] - c.home[1]) < 1.6);
          if (other && d <= 0.08) c.targetYaw = Math.atan2(other.x - c.x, other.z - c.z);
        } else if (d <= 0.08) {
          c.look = (c.look || 0) - dt;
          if (c.look <= 0) { c.look = 3 + rand() * 4; c.targetYaw = c.face + (rand() - 0.5) * 1.6; }
        }
      }
      // walkers also sidestep away from the player when very close
      if (c.kind === "walk" && dp < 1.35 && c.flee <= 0) {
        const dx = c.x - P.x, dz = c.z - P.z, d = dp || 1;
        const nx = c.x + dx / d * 0.8 * dt, nz = c.z + dz / d * 0.8 * dt;
        if (!collides(nx, nz)) { c.x = nx; c.z = nz; }
        c.targetYaw = Math.atan2(-dx, -dz);
      }
      turn(c, dt);
      c.y = heightAt(c.x, c.z);

      // distance / frustum-free cheap culling: hide far citizens
      const dc = Math.hypot(cam.x - c.x, cam.z - c.z);
      if (dc > (phone ? 34 : 48)) continue;
      visible++;

      const moving = c.speed > 0.05;
      if (moving) c.phase += dt * (c.speed > 2 ? 11 : 7.2);
      const sw = moving ? Math.sin(c.phase) * 0.55 : 0;
      const bob = moving ? Math.abs(Math.cos(c.phase)) * 0.035 : Math.sin(time * 1.6 + c.i) * 0.008;
      const talk = c.kind === "pair" && !moving ? Math.sin(time * 2.3 + c.i) * 0.12 : 0;
      const s = c.scale;
      body.position.set(c.x, c.y + bob, c.z); body.rotation.set(0, c.yaw, 0); body.scale.setScalar(s);

      L(0, 0, 0); put(parts.torso, c.outfit);
      L(0, 0, 0); put(c.female ? parts.hipsF : parts.hipsM, c.female ? c.outfit : c.pants);
      L(0, 0, 0); put(parts.neck, c.skin);
      L(0, 0, 0); put(parts.head, c.skin);
      for (const ex of [-0.052, 0.052]) { L(ex, 1.535, 0.132, 0, 0, 0, 1); local.scale.set(1, 1.35, 0.6); put(parts.eyes, "#2a2238", 0); }
      for (const key of HAIR[c.hair]) { L(0, 0, 0); put(parts[key], c.hairCol); }
      const hipY = c.female ? 0.74 : 0.8;
      const legScale = hipY / 0.72;
      for (const [side, mesh, shoe, arm, hand] of [[-1, parts.legL, parts.shoeL, parts.armL, parts.handL], [1, parts.legR, parts.shoeR, parts.armR, parts.handR]]) {
        const a = sw * side;
        L(side * 0.085, hipY, 0, a, 0, 0); local.scale.set(1, legScale, 1); put(mesh, c.pants);
        L(side * 0.085, hipY, 0, a, 0, 0); local.scale.set(1, legScale, 1); put(shoe, "#26222f");
        const aa = -sw * side * 0.8 + (side > 0 ? talk : -talk * 0.4);
        L(side * 0.225, 1.29, 0, aa, 0, side * 0.08); put(arm, c.outfit);
        L(side * 0.225, 1.29, 0, aa, 0, side * 0.08); put(hand, c.skin);
      }
    }
    for (const m of meshes) {
      const k = counters.get(m) || 0;
      m.count = k; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
      const o = m.userData.outline; o.count = m === parts.eyes ? 0 : k; o.instanceMatrix.needsUpdate = true;
    }
    stats.visible = visible; stats.fleeing = fleeing;
    built = true;
  }

  const api = {
    update,
    root,
    stats: () => ({ ...stats, citizens: citizens.map(c => ({ kind: c.kind, x: +c.x.toFixed(2), z: +c.z.toFixed(2), flee: c.flee > 0, speed: +c.speed.toFixed(2) })) }),
    lanes: () => lanes
  };
  window.__citizens = api;
  return api;
}
