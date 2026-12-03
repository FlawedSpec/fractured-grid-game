/* Real-time action combat for Fractured Grid (cel-shaded, outlined).
   createCombat({ scene, THREE, camera, player, ui, onEvent, character, collides?, setFacing?, toonGradient?, bounds?, canvas? })
     -> { update(dt,time), setActive(bool), spawnDrones(n,{x,z,radius}), spawn(enemyId,{x,z}), onQuestEvent(ev),
          attack(), dodge(), special(), damagePlayer(n,fromPos?), setCharacter(id), clearEnemies(), getState(), dispose() }
   `player` is the Object3D that world.js moves (characterRoot). Events out (onEvent):
     hit {enemy,damage}, defeat {enemy,id}, playerHit {damage,hp}, playerDown, perfectDodge, special {power}
   Powers and enemies are data: add to POWERS / ENEMIES or call registerPower / registerEnemy. */
import { injectStyles, el, isTouchDevice, getActionCluster, makeButton, ICONS } from "./hudkit.js";

/* ---------------- data ---------------- */
export const ENEMIES = {
  glitch_drone: {
    name: "Glitch Drone", hp: 40, speed: 2.7, aggro: 13, attackRange: 1.9, windup: 0.6, strikeSpeed: 9, strikeDur: 0.26,
    recover: 0.9, damage: 12, hitRadius: 1.05, radius: 0.45, hover: 1.15,
    colors: { body: "#2a1740", accent: "#ef50cf", eye: "#ff3f8e" }
  }
};
export function registerEnemy(id, def) { ENEMIES[id] = def; }

/* Player strikes: all characters share the combo shape; a power def may override `combo`. */
export const DEFAULT_COMBO = [
  { name: "Pulse Palm", anim: "jab", dur: 0.38, hitAt: 0.13, damage: 12, range: 2.0, arc: 2.2, knock: 4.5, lunge: 0.7, shape: "arc", flip: 1 },
  { name: "Back Sweep", anim: "cross", dur: 0.4, hitAt: 0.15, damage: 12, range: 2.1, arc: 2.5, knock: 5, lunge: 0.7, shape: "arc", flip: -1 },
  { name: "Aegis Slam", anim: "hook", dur: 0.6, hitAt: 0.26, damage: 20, range: 2.5, arc: Math.PI * 2, knock: 9, lunge: 0.3, shape: "ring", flip: 1 }
];

/* ECHO-7 canon: synthetic humanoid, weapon = defensive energy shields, abilities = energy barriers, system
   interfacing, Resonance Link (coordinates willing compatible machines). Companion = Lumi, a synthetic orb.
   Her power, Aegis Resonance: a hex barrier that blocks everything while it is up, absorbing hits and feeding
   them into a Resonance Pulse when it drops. The pulse overloads (stuns) the hostile machines around her and
   does damage scaled by how much was absorbed. She protects first; the pulse is a shove, not a weapon. */
export const POWERS = {
  echo7: {
    id: "aegisResonance", name: "Aegis Resonance", label: "Aegis", icon: "shield", key: "q",
    cost: 40, cooldown: 8, kind: "barrier", duration: 3.5, radius: 2.2, push: 5,
    pulse: { radius: 4.8, damage: 22, perAbsorb: 6, stun: 2.4, knock: 8 },
    colors: { main: "#b84cff", accent: "#48e8ec" },
    companion: { name: "Lumi", color: "#48e8ec" },
    anim: { dodge: "roll", power: "shield", hit: "hit", down: "down", getup: "getup" }
  }
};
export function registerPower(characterId, def) { POWERS[characterId] = def; }

/* Power kinds: (ctx, def) => { update(dt)->bool done, dispose() } ; ctx exposes helpers below. */
export const POWER_KINDS = {
  barrier(ctx, def) {
    const { THREE } = ctx;
    const grp = new THREE.Group();
    const wire = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshBasicMaterial({ color: def.colors.accent, wireframe: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    const fill = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), new THREE.MeshBasicMaterial({ color: def.colors.main, transparent: true, opacity: 0.14, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    const base = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.0, 48), new THREE.MeshBasicMaterial({ color: def.colors.accent, transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    base.rotation.x = -Math.PI / 2;
    base.position.y = 0.04;
    grp.add(wire, fill, base);
    grp.scale.setScalar(0.1);
    ctx.scene.add(grp);
    let t = 0, absorbed = 0, flash = 0, ended = false;
    const state = {
      get absorbed() { return absorbed; },
      blocks: true,
      radius: def.radius,
      absorb(from) { absorbed++; flash = 1; ctx.spark(from || ctx.playerPos(), def.colors.accent, 7, 4); return true; },
      update(dt) {
        t += dt;
        const open = Math.min(1, t / 0.18);
        const closing = Math.max(0, (t - (def.duration - 0.3)) / 0.3);
        const s = def.radius * (0.1 + 0.9 * open) * (1 - 0.25 * closing);
        grp.scale.setScalar(s);
        grp.position.copy(ctx.playerPos());
        grp.position.y += 1.0 * s / def.radius;
        wire.rotation.y += dt * 0.9;
        wire.rotation.x += dt * 0.3;
        flash = Math.max(0, flash - dt * 4);
        fill.material.opacity = 0.14 + flash * 0.32;
        wire.material.opacity = 0.5 + flash * 0.4 + Math.sin(t * 14) * 0.05;
        base.material.opacity = (0.9 - closing * 0.9);
        ctx.eachEnemy((e) => {
          const dx = e.x - ctx.player.position.x, dz = e.z - ctx.player.position.z;
          const d = Math.hypot(dx, dz);
          if (d < def.radius + 0.7 && d > 0.01) { e.kx += (dx / d) * def.push * dt * 4; e.kz += (dz / d) * def.push * dt * 4; }
        });
        if (t >= def.duration && !ended) { ended = true; this.end(); }
        return ended;
      },
      end() {
        const p = def.pulse;
        ctx.shockwave(ctx.playerPos(), p.radius, def.colors.accent);
        ctx.shockwave(ctx.playerPos(), p.radius * 0.6, def.colors.main);
        const dmg = p.damage + p.perAbsorb * absorbed;
        ctx.eachEnemy((e) => {
          if (Math.hypot(e.x - ctx.player.position.x, e.z - ctx.player.position.z) < p.radius) ctx.hurt(e, dmg, ctx.playerPos(), p.knock, p.stun);
        });
        ctx.cameraKick(0.25);
      },
      cancel() { ended = true; },
      dispose() { ctx.scene.remove(grp); grp.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
    };
    return state;
  },
  burst(ctx, def) {
    let t = 0;
    ctx.shockwave(ctx.playerPos(), def.radius, def.colors.main);
    ctx.eachEnemy((e) => { if (Math.hypot(e.x - ctx.player.position.x, e.z - ctx.player.position.z) < def.radius) ctx.hurt(e, def.damage, ctx.playerPos(), def.knock ?? 8, def.stun ?? 0); });
    return { blocks: false, update(dt) { t += dt; return true; }, dispose() {} };
  }
};

/* ---------------- module ---------------- */
export function createCombat({
  scene, THREE, camera, player, ui = {}, onEvent = () => {}, character = "echo7", collides = () => false,
  setFacing = null, toonGradient = null, bounds = 14.1, canvas = null, respawn = { x: 2.6, z: 3.1 }, animator = () => null
}) {
  injectStyles();
  const touch = isTouchDevice();
  let active = false, disposed = false, time = 0;
  let powerDef = POWERS[character] || POWERS.echo7;
  let COMBO = powerDef.combo || DEFAULT_COMBO;
  const animFx = () => { try { return animator()?.fx || null; } catch { return null; } };

  /* ---- shared GPU resources ---- */
  const owned = [];
  const own = (o) => { owned.push(o); return o; };
  const gradient = toonGradient || (() => {
    const t = own(new THREE.DataTexture(new Uint8Array([72, 65, 100, 255, 150, 140, 185, 255, 245, 242, 255, 255]), 3, 1, THREE.RGBAFormat));
    t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
  })();
  const hullMat = own(new THREE.MeshBasicMaterial({ color: "#160d22", side: THREE.BackSide }));
  const G = {
    core: own(new THREE.OctahedronGeometry(0.34, 0)),
    blade: own(new THREE.BoxGeometry(0.62, 0.05, 0.2)),
    halo: own(new THREE.TorusGeometry(0.5, 0.025, 6, 28)),
    eye: own(new THREE.SphereGeometry(0.09, 12, 8)),
    shard: own(new THREE.TetrahedronGeometry(0.1, 0)),
    spark: own(new THREE.OctahedronGeometry(0.06, 0)),
    disc: own(new THREE.CircleGeometry(1, 32)),
    ring: own(new THREE.RingGeometry(0.9, 1, 48)),
    bar: own(new THREE.PlaneGeometry(1, 1)),
    orb: own(new THREE.SphereGeometry(0.11, 16, 12))
  };
  const arcGeos = new Map();
  const arcGeo = (arc) => {
    const k = arc.toFixed(2);
    if (!arcGeos.has(k)) arcGeos.set(k, own(arc >= Math.PI * 2 - 0.01 ? new THREE.RingGeometry(0.55, 1, 56) : new THREE.RingGeometry(0.4, 1, 40, 1, -Math.PI / 2 - arc / 2, arc)));
    return arcGeos.get(k);
  };
  const glow = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  const toon = (color, emissive, ei = 0.5) => new THREE.MeshToonMaterial({ color, gradientMap: gradient, emissive, emissiveIntensity: ei });
  const sparkMats = new Map();
  const sparkMat = (c) => { if (!sparkMats.has(c)) sparkMats.set(c, own(new THREE.MeshBasicMaterial({ color: c }))); return sparkMats.get(c); };

  const root = new THREE.Group();
  root.name = "combat";
  root.visible = false;
  scene.add(root);

  /* ---- DOM ---- */
  const bars = el("div", "fg-hud fg-panel fg-bars",
    `<div class="fg-bar hp" role="progressbar" aria-label="HP"><b class="lag"></b><b class="now"></b><span>HP</span></div>
     <div class="fg-bar en" role="progressbar" aria-label="Energy"><b class="now"></b><span>EN</span></div>`);
  bars.hidden = true;
  document.body.appendChild(bars);
  const hpLag = bars.querySelector(".hp .lag"), hpNow = bars.querySelector(".hp .now"), enNow = bars.querySelector(".en .now");
  const vignette = el("div", "fg-hud fg-vignette");
  const down = el("div", "fg-hud fg-down", "<div><b>SYSTEM FAULT</b><span>Rebooting…</span></div>");
  document.body.appendChild(vignette);
  document.body.appendChild(down);
  const keysHint = el("div", "fg-hud fg-panel fg-keys",
    `<kbd>J</kbd>Strike<span></span><kbd>Space</kbd>Dodge<span></span><kbd>Q</kbd>${powerDef.name}`);
  keysHint.hidden = true;
  document.body.appendChild(keysHint);
  const cluster = getActionCluster();
  const btnAtk = makeButton(cluster, { cls: "atk", label: "Strike", icon: "strike", onPress: () => attack() });
  const btnDodge = makeButton(cluster, { cls: "dodge", label: "Dodge", icon: "dodge", onPress: () => dodge() });
  const btnSpecial = makeButton(cluster, { cls: "special", label: powerDef.label || "Power", icon: powerDef.icon || "shield", onPress: () => special() });
  const dmgLayer = [];

  /* ---- state ---- */
  const P = {
    hp: 100, maxHp: 100, en: 60, maxEn: 100, combo: -1, comboWindow: 0, atkT: 0, atkDur: 0, atkHit: true, queued: false, swing: null,
    dodgeT: 0, dodgeCD: 0, dodgeDir: new THREE.Vector3(), iframes: 0, specialCD: 0, power: null, vx: 0, vz: 0, down: 0, facing: 0
  };
  const enemies = [];
  const fx = []; // {obj, life, max, update(f,dt), done()}
  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();
  let idCounter = 1;
  let paused = false;
  let kick = 0;
  let attackers = 0;

  /* ---- helpers exposed to power kinds ---- */
  const ctx = {
    THREE, scene: root, player,
    playerPos: () => tmp2.set(player.position.x, 0, player.position.z).clone(),
    eachEnemy: (fn) => { for (const e of [...enemies]) if (e.state !== "dying") fn(e); },
    hurt: (e, dmg, from, knock, stun) => hurtEnemy(e, dmg, from, knock, stun),
    spark: (pos, color, n, speed) => spark(pos, color, n, speed),
    shockwave: (pos, radius, color) => shockwave(pos, radius, color),
    cameraKick: (v) => { kick = Math.max(kick, v); },
    collides: (x, z) => collides(x, z),
    facing: () => facingVec().clone(),
    move: (dx, dz) => pushPlayer(dx, dz),
    decoy: (x, z, life) => { P.decoy = { x, z, t: life }; },
    stunNear: (pos, radius, secs) => { for (const e of enemies) if (e.state !== "dying" && Math.hypot(e.x - pos.x, e.z - pos.z) < radius) { e.stun = Math.max(e.stun, secs); e.state = "stunned"; e.attacking = false; } }
  };

  function addFx(obj, life, update) {
    root.add(obj);
    const f = { obj, life, max: life, update };
    fx.push(f);
    return f;
  }
  function spark(pos, color, n = 6, speed = 3) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(G.spark, sparkMat(color));
      m.position.set(pos.x, (pos.y || 1) + 0.0, pos.z);
      const a = Math.random() * Math.PI * 2, up = Math.random() * 0.8 + 0.2;
      const v = new THREE.Vector3(Math.cos(a), up, Math.sin(a)).multiplyScalar(speed * (0.5 + Math.random()));
      m.scale.setScalar(0.8 + Math.random() * 1.4);
      addFx(m, 0.45, (f, dt) => { v.y -= 9 * dt; m.position.addScaledVector(v, dt); m.scale.multiplyScalar(1 - dt * 2.2); m.rotation.x += dt * 8; });
    }
  }
  function shockwave(pos, radius, color) {
    const m = new THREE.Mesh(G.ring, glow(color, 0.9));
    m.rotation.x = -Math.PI / 2;
    m.position.set(pos.x, 0.06, pos.z);
    m.scale.setScalar(0.3);
    const mat = m.material;
    addFx(m, 0.5, (f) => { const k = 1 - f.life / f.max; m.scale.setScalar(0.3 + (radius - 0.3) * (1 - Math.pow(1 - k, 3))); mat.opacity = 0.9 * (1 - k); });
    const fm = m.clone();
    fm.material = glow(color, 0.18); fm.geometry = G.disc; fm.scale.setScalar(0.3);
    const fmat = fm.material;
    addFx(fm, 0.5, (f) => { const k = 1 - f.life / f.max; fm.scale.setScalar(0.3 + (radius - 0.3) * (1 - Math.pow(1 - k, 3))); fmat.opacity = 0.18 * (1 - k); });
  }
  function floatText(pos, text, cls = "") {
    const node = el("div", "fg-hud fg-dmg " + cls, text);
    document.body.appendChild(node);
    const item = { node, pos: pos.clone(), t: 0 };
    dmgLayer.push(item);
    while (dmgLayer.length > 14) { const o = dmgLayer.shift(); o.node.remove(); }
  }
  const projV = new THREE.Vector3();
  function updateFloatText(dt) {
    const w = window.innerWidth, h = window.innerHeight;
    for (let i = dmgLayer.length - 1; i >= 0; i--) {
      const d = dmgLayer[i];
      d.t += dt;
      if (d.t > 0.9) { d.node.remove(); dmgLayer.splice(i, 1); continue; }
      projV.copy(d.pos); projV.y += d.t * 1.1;
      projV.project(camera);
      const visible = projV.z < 1;
      d.node.style.opacity = visible ? String(1 - Math.pow(d.t / 0.9, 2)) : "0";
      d.node.style.transform = `translate(${(projV.x * 0.5 + 0.5) * w - 10}px,${(-projV.y * 0.5 + 0.5) * h}px) scale(${1 + Math.max(0, 0.25 - d.t)})`;
    }
  }

  /* ---------------- enemies ---------------- */
  function buildDrone(def) {
    const c = def.colors;
    const g = new THREE.Group();
    const body = toon(c.body, c.accent, 0.35);
    const accent = toon(c.accent, c.accent, 1.1);
    const eyeMat = new THREE.MeshBasicMaterial({ color: c.eye });
    const haloMat = glow(c.accent, 0.75);
    const core = new THREE.Mesh(G.core, body); core.scale.set(1, 1.25, 1);
    const coreHull = new THREE.Mesh(G.core, hullMat); coreHull.scale.set(1.14, 1.4, 1.14); coreHull.renderOrder = -1;
    const eye = new THREE.Mesh(G.eye, eyeMat); eye.position.set(0, 0.04, 0.28); eye.scale.set(1.5, 0.8, 0.6);
    const bladeL = new THREE.Mesh(G.blade, accent); bladeL.position.set(-0.42, 0.05, -0.02); bladeL.rotation.z = 0.35;
    const bladeR = new THREE.Mesh(G.blade, accent); bladeR.position.set(0.42, 0.05, -0.02); bladeR.rotation.z = -0.35;
    const hullL = new THREE.Mesh(G.blade, hullMat); hullL.position.copy(bladeL.position); hullL.rotation.copy(bladeL.rotation); hullL.scale.set(1.12, 3, 1.25); hullL.renderOrder = -1;
    const hullR = new THREE.Mesh(G.blade, hullMat); hullR.position.copy(bladeR.position); hullR.rotation.copy(bladeR.rotation); hullR.scale.set(1.12, 3, 1.25); hullR.renderOrder = -1;
    const halo = new THREE.Mesh(G.halo, haloMat); halo.rotation.x = Math.PI / 2; halo.position.y = -0.2;
    const shadow = new THREE.Mesh(G.disc, new THREE.MeshBasicMaterial({ color: "#000", transparent: true, opacity: 0.35, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    const body3d = new THREE.Group();
    body3d.add(core, coreHull, eye, bladeL, bladeR, hullL, hullR, halo);
    g.add(body3d);
    // health bar
    const hb = new THREE.Group();
    const hbBg = new THREE.Mesh(G.bar, new THREE.MeshBasicMaterial({ color: "#12081c", depthTest: false, transparent: true }));
    hbBg.scale.set(0.9, 0.09, 1);
    const hbFill = new THREE.Mesh(G.bar, new THREE.MeshBasicMaterial({ color: "#ff3f8e", depthTest: false, transparent: true }));
    hbFill.position.z = 0.001;
    hbBg.renderOrder = 20; hbFill.renderOrder = 21;
    hb.add(hbBg, hbFill);
    hb.position.y = 1.05;
    hb.visible = false;
    g.add(hb);
    return { g, body3d, mats: { body, accent, eyeMat, haloMat }, parts: { bladeL, bladeR, halo, eye, core }, shadow, hb, hbFill };
  }
  function spawn(enemyId, pos) {
    const def = ENEMIES[enemyId];
    if (!def) return null;
    const m = buildDrone(def);
    const e = {
      id: idCounter++, type: enemyId, def, hp: def.hp, x: pos.x, z: pos.z, kx: 0, kz: 0, state: "idle", t: 0, flash: 0, stun: 0,
      hit: false, dir: new THREE.Vector3(), phase: Math.random() * 6, glitch: 0, glitchT: 0.5 + Math.random(), m, deathT: 0, attacking: false, spawnT: 0
    };
    m.g.position.set(e.x, 0, e.z);
    m.shadow.position.set(e.x, 0.03, e.z);
    root.add(m.g, m.shadow);
    m.g.scale.setScalar(0.01);
    enemies.push(e);
    spark({ x: e.x, y: def.hover, z: e.z }, def.colors.accent, 8, 3);
    return e;
  }
  function spawnDrones(n, { x = 0, z = -6, radius = 3 } = {}) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.6;
      let px = x + Math.cos(a) * radius, pz = z + Math.sin(a) * radius;
      for (let tries = 0; tries < 8 && collides(px, pz); tries++) { px = x + Math.cos(a + tries) * (radius + tries * 0.5); pz = z + Math.sin(a + tries) * (radius + tries * 0.5); }
      spawn("glitch_drone", { x: THREE.MathUtils.clamp(px, -bounds, bounds), z: THREE.MathUtils.clamp(pz, -bounds, bounds) });
    }
  }
  function onQuestEvent(ev) {
    if (ev?.type === "spawnEnemies") {
      if (ev.enemy === "glitch_drone" || ENEMIES[ev.enemy]) {
        const at = ev.at || {};
        if (ev.enemy === "glitch_drone") spawnDrones(ev.count, at); else for (let i = 0; i < ev.count; i++) spawn(ev.enemy, { x: at.x + i, z: at.z });
      }
    }
  }
  function hurtEnemy(e, dmg, from, knock = 4, stun = 0) {
    if (e.state === "dying") return;
    e.hp -= dmg;
    e.flash = 0.14;
    e.m.hb.visible = true;
    const dx = e.x - from.x, dz = e.z - from.z, d = Math.hypot(dx, dz) || 1;
    e.kx += (dx / d) * knock;
    e.kz += (dz / d) * knock;
    if (stun > 0) { e.stun = Math.max(e.stun, stun); e.state = "stunned"; e.attacking = false; }
    else if (e.state === "windup" || e.state === "strike") { e.state = "recover"; e.t = 0.5; e.attacking = false; }
    floatText(tmp.set(e.x, e.def.hover + 0.4, e.z), String(Math.round(dmg)));
    spark({ x: e.x, y: e.def.hover, z: e.z }, "#ffffff", 5, 3.5);
    onEvent({ type: "hit", enemy: e.type, damage: dmg });
    if (e.hp <= 0) kill(e);
  }
  function kill(e) {
    e.state = "dying"; e.deathT = 0; e.attacking = false;
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(G.shard, sparkMat(i % 2 ? e.def.colors.accent : e.def.colors.eye));
      m.position.set(e.x, e.def.hover, e.z);
      const a = Math.random() * Math.PI * 2;
      const v = new THREE.Vector3(Math.cos(a) * 2.6, 1.5 + Math.random() * 2.5, Math.sin(a) * 2.6);
      m.scale.setScalar(1 + Math.random() * 1.5);
      addFx(m, 0.8, (f, dt) => { v.y -= 7 * dt; m.position.addScaledVector(v, dt); m.rotation.x += dt * 9; m.rotation.z += dt * 7; m.scale.multiplyScalar(1 - dt * 1.3); });
    }
    shockwave({ x: e.x, z: e.z }, 1.6, e.def.colors.accent);
    P.en = Math.min(P.maxEn, P.en + 10);
    onEvent({ type: "defeat", enemy: e.type, id: e.id });
  }
  function disposeEnemy(e) {
    root.remove(e.m.g, e.m.shadow);
    for (const m of Object.values(e.m.mats)) m.dispose();
    e.m.shadow.material.dispose();
    e.m.hb.children.forEach((c) => c.material.dispose());
    const i = enemies.indexOf(e);
    if (i >= 0) enemies.splice(i, 1);
  }
  function clearEnemies() { for (const e of [...enemies]) disposeEnemy(e); attackers = 0; }

  function moveEntity(e, dx, dz, radiusScale = 1) {
    const nx = THREE.MathUtils.clamp(e.x + dx, -bounds, bounds), nz = THREE.MathUtils.clamp(e.z + dz, -bounds, bounds);
    if (!collides(nx, e.z)) e.x = nx;
    if (!collides(e.x, nz)) e.z = nz;
  }

  function updateEnemy(e, dt) {
    const def = e.def, m = e.m;
    e.spawnT = Math.min(1, e.spawnT + dt * 3);
    const tgt = P.decoy && P.decoy.t > 0 ? P.decoy : player.position;
    const px = tgt.x, pz = tgt.z;
    let dx = px - e.x, dz = pz - e.z;
    let dist = Math.hypot(dx, dz) || 0.001;
    dx /= dist; dz /= dist;
    if (e.state === "dying") {
      e.deathT += dt;
      const k = e.deathT / 0.65;
      m.body3d.visible = (Math.floor(e.deathT * 30) % 3) !== 0;
      m.body3d.scale.set(1 + k * 0.4, Math.max(0.01, 1 - k), 1 + k * 0.4);
      m.body3d.position.x = (Math.random() - 0.5) * 0.14 * (1 - k);
      m.mats.body.emissive.set("#ffffff"); m.mats.body.emissiveIntensity = 1.5 * (1 - k);
      m.hb.visible = false;
      m.shadow.material.opacity = 0.35 * (1 - k);
      if (k >= 1) disposeEnemy(e);
      return;
    }
    if (e.state === "stunned") {
      e.stun -= dt;
      m.body3d.rotation.y += dt * 9;
      m.mats.accent.color.set("#48e8ec"); m.mats.accent.emissive.set("#48e8ec");
      m.mats.haloMat.color.set("#48e8ec");
      if (e.stun <= 0) { e.state = "chase"; m.mats.accent.color.set(def.colors.accent); m.mats.accent.emissive.set(def.colors.accent); m.mats.haloMat.color.set(def.colors.accent); }
    } else if (!P.down && P.hp > 0) {
      if (e.state === "idle" && dist < def.aggro) e.state = "chase";
      if (e.state === "chase") {
        const want = attackers >= 2 ? 3.0 : def.attackRange * 0.8;
        if (dist > want) moveEntity(e, dx * def.speed * dt, dz * def.speed * dt);
        else if (attackers >= 2) moveEntity(e, -dz * def.speed * 0.55 * dt, dx * def.speed * 0.55 * dt); // strafe while waiting
        if (dist < def.attackRange && attackers < 2) { e.state = "windup"; e.t = def.windup; e.attacking = true; attackers++; e.dir.set(dx, 0, dz); e.hit = false; }
      } else if (e.state === "windup") {
        e.t -= dt;
        e.dir.set(dx, 0, dz);
        moveEntity(e, -dx * 0.5 * dt, -dz * 0.5 * dt);
        if (e.t <= 0) { e.state = "strike"; e.t = def.strikeDur; }
      } else if (e.state === "strike") {
        e.t -= dt;
        moveEntity(e, e.dir.x * def.strikeSpeed * dt, e.dir.z * def.strikeSpeed * dt);
        if (!e.hit && Math.hypot(player.position.x - e.x, player.position.z - e.z) < def.hitRadius && !(P.decoy && P.decoy.t > 0 && Math.hypot(P.decoy.x - e.x, P.decoy.z - e.z) < def.hitRadius)) {
          e.hit = true;
          playerStruck(def.damage, e);
        }
        if (e.t <= 0) { e.state = "recover"; e.t = def.recover; if (e.attacking) { e.attacking = false; attackers = Math.max(0, attackers - 1); } }
      } else if (e.state === "recover") {
        e.t -= dt;
        if (e.t <= 0) e.state = "chase";
      }
    } else if (e.state !== "idle") { e.state = "chase"; if (e.attacking) { e.attacking = false; attackers = Math.max(0, attackers - 1); } }
    if ((e.state === "recover" || e.state === "chase" || e.state === "idle" || e.state === "stunned") && e.attacking) { e.attacking = false; attackers = Math.max(0, attackers - 1); }
    // knockback
    if (Math.abs(e.kx) + Math.abs(e.kz) > 0.01) {
      moveEntity(e, e.kx * dt, e.kz * dt);
      const decay = Math.exp(-9 * dt);
      e.kx *= decay; e.kz *= decay;
    }
    // separation
    for (const o of enemies) {
      if (o === e || o.state === "dying") continue;
      const sx = e.x - o.x, sz = e.z - o.z, sd = Math.hypot(sx, sz);
      if (sd < 1.0 && sd > 0.001) moveEntity(e, (sx / sd) * (1 - sd) * 2 * dt, (sz / sd) * (1 - sd) * 2 * dt);
    }
    // visuals
    e.phase += dt;
    const hover = def.hover + Math.sin(e.phase * 3) * 0.08 + (e.state === "windup" ? 0.25 : 0);
    m.g.position.set(e.x, hover, e.z);
    m.g.scale.setScalar(Math.max(0.01, 1 - Math.pow(1 - e.spawnT, 3) * 0.99));
    m.shadow.position.set(e.x, 0.03 - hover + hover, e.z);
    m.shadow.scale.setScalar(0.5 * (1 - (hover - 1) * 0.3));
    if (e.state !== "stunned") m.body3d.rotation.y = Math.atan2(e.state === "strike" || e.state === "windup" ? e.dir.x : dx, e.state === "strike" || e.state === "windup" ? e.dir.z : dz);
    m.parts.halo.rotation.z += dt * 3;
    const flap = Math.sin(e.phase * 18) * 0.25;
    m.parts.bladeL.rotation.z = 0.35 + flap; m.parts.bladeR.rotation.z = -0.35 - flap;
    // glitch jitter
    e.glitchT -= dt;
    if (e.glitchT <= 0) { e.glitch = 0.08; e.glitchT = 0.7 + Math.random() * 1.4; }
    if (e.glitch > 0) { e.glitch -= dt; m.parts.core.position.set((Math.random() - 0.5) * 0.18, (Math.random() - 0.5) * 0.1, 0); m.parts.eye.position.x = (Math.random() - 0.5) * 0.2; }
    else { m.parts.core.position.set(0, 0, 0); m.parts.eye.position.x = 0; }
    // windup telegraph glow + flash
    const wind = e.state === "windup" ? 1 - Math.max(0, e.t) / def.windup : 0;
    if (e.state !== "stunned") {
      m.mats.eyeMat.color.set(wind > 0 ? (Math.floor(e.phase * 24) % 2 ? "#ffffff" : "#ff1f1f") : def.colors.eye);
      m.mats.body.emissive.set(def.colors.accent);
      m.mats.body.emissiveIntensity = 0.35 + wind * 1.2;
    }
    if (e.flash > 0) {
      e.flash -= dt;
      m.mats.body.emissive.set("#ffffff"); m.mats.body.emissiveIntensity = 2.2;
      m.mats.accent.emissive.set("#ffffff"); m.mats.accent.emissiveIntensity = 2.2;
    } else if (e.state !== "stunned") { m.mats.accent.emissive.set(def.colors.accent); m.mats.accent.emissiveIntensity = 1.1; }
    if (m.hb.visible) {
      const f = Math.max(0, e.hp / def.hp);
      m.hbFill.scale.set(0.86 * f, 0.06, 1);
      m.hbFill.position.x = -0.43 * (1 - f);
      m.hb.quaternion.copy(camera.quaternion);
    }
    // ground telegraph during windup
    if (e.state === "windup" && !e.tele) {
      const t = new THREE.Mesh(G.ring, glow("#ff2a55", 0.8));
      t.rotation.x = -Math.PI / 2;
      e.tele = t; root.add(t);
    }
    if (e.tele) {
      if (e.state === "windup") {
        e.tele.position.set(e.x + e.dir.x * 0.9, 0.05, e.z + e.dir.z * 0.9);
        e.tele.scale.setScalar(def.hitRadius * (0.5 + 0.5 * wind));
        e.tele.material.opacity = 0.35 + 0.55 * wind;
      } else { root.remove(e.tele); e.tele.material.dispose(); e.tele = null; }
    }
  }

  /* ---------------- player ---------------- */
  function facingVec() { return tmp.set(Math.sin(P.facing), 0, Math.cos(P.facing)); }
  function face(angle) {
    P.facing = angle;
    if (setFacing) setFacing(angle); else player.rotation.y = angle;
  }
  function nearestEnemy(range) {
    let best = null, bd = range;
    for (const e of enemies) {
      if (e.state === "dying") continue;
      const d = Math.hypot(e.x - player.position.x, e.z - player.position.z);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }
  function pushPlayer(dx, dz) {
    const nx = THREE.MathUtils.clamp(player.position.x + dx, -bounds, bounds), nz = THREE.MathUtils.clamp(player.position.z + dz, -bounds, bounds);
    if (!collides(nx, player.position.z)) player.position.x = nx;
    if (!collides(player.position.x, nz)) player.position.z = nz;
  }
  function attack() {
    if (!active || paused || document.body.classList.contains("story-busy") || P.down > 0 || P.dodgeT > 0) return;
    if (P.atkT > 0) { if (P.atkT < P.atkDur * 0.75) P.queued = true; return; }
    startSwing();
  }
  function startSwing() {
    P.combo = P.comboWindow > 0 ? (P.combo + 1) % COMBO.length : 0;
    const c = COMBO[P.combo];
    animFx()?.play(c.anim, { hitAt: c.hitAt });
    P.swing = c; P.atkDur = P.atkT = c.dur; P.atkHit = false; P.queued = false; P.comboWindow = 0;
    const t = nearestEnemy(3.6);
    if (t) face(Math.atan2(t.x - player.position.x, t.z - player.position.z));
    else P.facing = player.rotation.y;
    // slash VFX
    const grp = new THREE.Group();
    grp.position.set(player.position.x, 0.9, player.position.z);
    grp.rotation.y = P.facing;
    const mat = glow(c.shape === "ring" ? powerDef.colors.accent : powerDef.colors.main, 0.95);
    const arc = new THREE.Mesh(arcGeo(c.arc), mat);
    arc.rotation.x = -Math.PI / 2; arc.rotation.z = 0;
    arc.scale.set(c.range * 0.45 * c.flip, c.range * 0.45, 1);
    grp.add(arc);
    const core = new THREE.Mesh(arcGeo(c.arc), glow("#ffffff", 0.9));
    core.rotation.x = -Math.PI / 2; core.position.y = 0.01; core.scale.set(c.range * 0.4 * c.flip, c.range * 0.4, 1);
    grp.add(core);
    addFx(grp, 0.26, (f) => {
      const k = 1 - f.life / f.max;
      const s = c.range * (0.45 + 0.55 * (1 - Math.pow(1 - k, 2)));
      arc.scale.set(s * c.flip, s, 1); core.scale.set(s * 0.88 * c.flip, s * 0.88, 1);
      grp.position.x = player.position.x; grp.position.z = player.position.z;
      grp.rotation.y = P.facing + c.flip * (0.5 - k) * 0.7;
      mat.opacity = 0.95 * (1 - k); core.material.opacity = 0.9 * (1 - k * k);
    });
    lumiPulse = 1;
  }
  function applySwingHit() {
    const c = P.swing;
    const f = facingVec();
    let hits = 0;
    for (const e of [...enemies]) {
      if (e.state === "dying") continue;
      const dx = e.x - player.position.x, dz = e.z - player.position.z, d = Math.hypot(dx, dz);
      if (d > c.range + e.def.radius) continue;
      if (c.arc < Math.PI * 2 - 0.01) {
        const dot = (dx * f.x + dz * f.z) / (d || 1);
        if (Math.acos(Math.min(1, Math.max(-1, dot))) > c.arc / 2 + 0.15) continue;
      }
      hurtEnemy(e, c.damage, { x: player.position.x, z: player.position.z }, c.knock, c.shape === "ring" ? 0.5 : 0);
      hits++;
    }
    if (hits) { P.en = Math.min(P.maxEn, P.en + 5 * hits); kick = Math.max(kick, c.shape === "ring" ? 0.22 : 0.1); }
    if (c.shape === "ring") shockwave({ x: player.position.x, z: player.position.z }, c.range, powerDef.colors.accent);
    pushPlayer(f.x * c.lunge * 0.5, f.z * c.lunge * 0.5);
  }
  function dodge() {
    if (!active || paused || document.body.classList.contains("story-busy") || P.down > 0 || P.dodgeT > 0 || P.dodgeCD > 0) return;
    animFx()?.play(powerDef.anim?.dodge, { dur: 0.46 });
    P.dodgeT = 0.24; P.dodgeCD = 0.85; P.iframes = Math.max(P.iframes, 0.4); P.atkT = 0; P.queued = false; P.comboWindow = 0;
    P.facing = player.rotation.y;
    P.dodgeDir.set(Math.sin(P.facing), 0, Math.cos(P.facing));
    shockwave({ x: player.position.x, z: player.position.z }, 1.1, powerDef.colors.accent);
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Mesh(G.disc, glow(powerDef.colors.main, 0.5));
      g.rotation.x = -Math.PI / 2; g.scale.setScalar(0.5);
      g.position.set(player.position.x, 0.05, player.position.z);
      const mat = g.material;
      setTimeout(() => !disposed && addFx(g, 0.35, (f) => { mat.opacity = 0.5 * f.life / f.max; g.scale.setScalar(0.5 * f.life / f.max + 0.1); }), i * 45);
    }
  }
  function special() {
    if (!active || paused || document.body.classList.contains("story-busy") || P.down > 0) return;
    if (P.specialCD > 0 || P.en < powerDef.cost || P.power) return;
    P.en -= powerDef.cost; P.specialCD = powerDef.cooldown;
    const kind = POWER_KINDS[powerDef.kind];
    P.power = kind(ctx, powerDef);
    if (powerDef.anim?.power) animFx()?.play(powerDef.anim.power, { dur: powerDef.anim.powerDur ?? 0.7, start: powerDef.anim.powerStart });
    lumiPulse = 1.5;
    floatText(tmp.set(player.position.x, 2.3, player.position.z), powerDef.name, "");
    onEvent({ type: "special", power: powerDef.id });
  }
  function playerStruck(dmg, e) {
    if (P.power?.blocks) {
      P.power.absorb({ x: (e.x + player.position.x) / 2, y: 1, z: (e.z + player.position.z) / 2 });
      P.en = Math.min(P.maxEn, P.en + 8);
      e.state = "recover"; e.t = 0.7; e.kx += (e.x - player.position.x) * 3; e.kz += (e.z - player.position.z) * 3;
      return false;
    }
    if (P.iframes > 0) {
      if (P.dodgeT > 0 || P.iframes > 0.05) { P.en = Math.min(P.maxEn, P.en + 15); floatText(tmp.set(player.position.x, 2.1, player.position.z), "PERFECT", ""); onEvent({ type: "perfectDodge" }); }
      return false;
    }
    return damagePlayer(dmg, e);
  }
  function damagePlayer(dmg, from) {
    if (P.down > 0) return false;
    P.hp = Math.max(0, P.hp - dmg);
    P.iframes = 0.55;
    vignette.classList.add("hit");
    requestAnimationFrame(() => requestAnimationFrame(() => vignette.classList.remove("hit")));
    floatText(tmp.set(player.position.x, 2.0, player.position.z), "-" + Math.round(dmg), "me");
    spark({ x: player.position.x, y: 1.1, z: player.position.z }, "#ff3f8e", 8, 3);
    if (from) {
      const dx = player.position.x - (from.x ?? 0), dz = player.position.z - (from.z ?? 0), d = Math.hypot(dx, dz) || 1;
      P.vx += (dx / d) * 5; P.vz += (dz / d) * 5;
    }
    P.atkT = 0; P.queued = false;
    kick = Math.max(kick, 0.2);
    onEvent({ type: "playerHit", damage: dmg, hp: P.hp });
    if (P.hp > 0 && powerDef.anim?.hit) animFx()?.play(powerDef.anim.hit, { dur: 0.36 });
    if (P.hp <= 0) {
      if (powerDef.anim?.down) animFx()?.play(powerDef.anim.down, { dur: 1.2, hold: true });
      P.down = 2.2;
      P.power?.cancel?.();
      down.classList.add("on");
      onEvent({ type: "playerDown" });
    }
    return true;
  }
  function reboot() {
    if (powerDef.anim?.getup) animFx()?.play(powerDef.anim.getup, { dur: 1.1 });
    P.hp = P.maxHp; P.en = Math.max(P.en, 40); P.down = 0; P.iframes = 2;
    down.classList.remove("on");
    for (const e of enemies) { if (e.state === "dying") continue; e.kx += (e.x - player.position.x) * 2; e.kz += (e.z - player.position.z) * 2; e.stun = 1.2; e.state = "stunned"; }
    shockwave({ x: player.position.x, z: player.position.z }, 5, powerDef.colors.accent);
  }

  /* Lumi: companion orb that orbits ECHO-7 and flashes with her actions. */
  let lumi = null, lumiPulse = 0;
  function buildLumi() {
    const c = powerDef.companion;
    if (!c) return;
    lumi = new THREE.Group();
    const coreM = new THREE.MeshToonMaterial({ color: c.color, gradientMap: gradient, emissive: c.color, emissiveIntensity: 1.2 });
    const orb = new THREE.Mesh(G.orb, coreM);
    const hull = new THREE.Mesh(G.orb, hullMat); hull.scale.setScalar(1.18); hull.renderOrder = -1;
    const ring = new THREE.Mesh(G.halo, glow("#ffffff", 0.6)); ring.scale.setScalar(0.32);
    lumi.add(orb, hull, ring);
    lumi.userData = { coreM, ring, orb };
    root.add(lumi);
  }
  function updateLumi(dt) {
    if (!lumi) return;
    lumiPulse = Math.max(0, lumiPulse - dt * 3);
    const a = time * 1.6;
    const r = P.power ? 0.1 : 0.8;
    const baseY = P.power ? 2.4 : 1.9 + Math.sin(time * 2.4) * 0.1;
    lumi.position.x += (player.position.x - Math.cos(a) * r - lumi.position.x) * Math.min(1, dt * 7);
    lumi.position.z += (player.position.z + Math.sin(a) * r - lumi.position.z) * Math.min(1, dt * 7);
    lumi.position.y += (baseY - lumi.position.y) * Math.min(1, dt * 7);
    lumi.userData.coreM.emissiveIntensity = 1.2 + lumiPulse * 2.5;
    lumi.scale.setScalar(1 + lumiPulse * 0.35);
    lumi.userData.ring.rotation.x += dt * 3; lumi.userData.ring.rotation.y += dt * 2;
  }

  /* ---------------- frame ---------------- */
  function update(dt, t) {
    if (!active || disposed) return;
    if (paused) { placeBars(); return; }
    time = t ?? time + dt;
    // player timers
    P.iframes = Math.max(0, P.iframes - dt);
    if (P.decoy) P.decoy.t -= dt;
    P.dodgeCD = Math.max(0, P.dodgeCD - dt);
    P.specialCD = Math.max(0, P.specialCD - dt);
    if (P.atkT > 0) {
      P.atkT -= dt;
      const elapsed = P.atkDur - P.atkT;
      if (!P.atkHit && elapsed >= P.swing.hitAt) { P.atkHit = true; applySwingHit(); }
      if (P.atkT <= 0) { P.atkT = 0; P.comboWindow = 0.55; if (P.queued) { P.queued = false; startSwing(); } }
    } else if (P.comboWindow > 0) P.comboWindow = Math.max(0, P.comboWindow - dt);
    if (P.dodgeT > 0) {
      const step = Math.min(dt, P.dodgeT);
      P.dodgeT -= dt;
      pushPlayer(P.dodgeDir.x * (4.2 / 0.24) * step, P.dodgeDir.z * (4.2 / 0.24) * step);
    }
    if (Math.abs(P.vx) + Math.abs(P.vz) > 0.02) { pushPlayer(P.vx * dt, P.vz * dt); const d = Math.exp(-10 * dt); P.vx *= d; P.vz *= d; }
    if (P.power) { if (P.power.update(dt)) { P.power.dispose(); P.power = null; } }
    if (!P.power) P.en = Math.min(P.maxEn, P.en + 3.5 * dt);
    if (P.down > 0) { P.down -= dt; if (P.down <= 0) reboot(); }
    // enemies
    for (const e of [...enemies]) updateEnemy(e, dt);
    // fx
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i];
      f.life -= dt;
      if (f.life <= 0) { root.remove(f.obj); f.obj.traverse((o) => { if (o.material?.blending === THREE.AdditiveBlending) o.material.dispose(); }); fx.splice(i, 1); continue; }
      f.update(f, dt);
    }
    updateLumi(dt);
    updateFloatText(dt);
    if (kick > 0) { kick = Math.max(0, kick - dt * 1.8); camera.position.x += (Math.random() - 0.5) * kick * 0.16; camera.position.y += (Math.random() - 0.5) * kick * 0.12; }
    // HUD
    hpNow.style.width = (P.hp / P.maxHp * 100) + "%";
    hpLag.style.width = (P.hp / P.maxHp * 100) + "%";
    enNow.style.width = (P.en / P.maxEn * 100) + "%";
    bars.children[0].setAttribute("aria-valuenow", Math.round(P.hp));
    bars.children[1].setAttribute("aria-valuenow", Math.round(P.en));
    const cdK = P.specialCD > 0 ? P.specialCD / powerDef.cooldown : 0;
    btnSpecial.querySelector(".cd").style.transform = `scaleY(${cdK})`;
    btnSpecial.classList.toggle("off", P.en < powerDef.cost || P.specialCD > 0);
    btnDodge.querySelector(".cd").style.transform = `scaleY(${P.dodgeCD / 0.85})`;
    placeBars();
  }
  function placeBars() {
    const b = ui.backButton;
    if (b && !b.hidden) { const r = b.getBoundingClientRect(); if (r.height) bars.style.top = Math.round(r.bottom + 8) + "px"; }
  }

  /* ---------------- input ---------------- */
  const onKey = (event) => {
    if (!active || paused || document.body.classList.contains("story-busy") || event.repeat) return;
    if (event.target?.matches?.("input, textarea, select, [contenteditable='true']")) return;
    const k = event.key.toLowerCase();
    if (k === "j") attack();
    else if (k === " " || k === "k") { event.preventDefault(); dodge(); }
    else if (k === (powerDef.key || "q")) special();
  };
  window.addEventListener("keydown", onKey);
  let clickStart = null;
  const onPointerDown = (e) => { if (e.pointerType === "mouse" && e.button === 0) clickStart = { x: e.clientX, y: e.clientY, t: performance.now() }; };
  const onPointerUp = (e) => {
    if (!clickStart || e.pointerType !== "mouse" || paused || document.body.classList.contains("story-busy")) return;
    if (Math.hypot(e.clientX - clickStart.x, e.clientY - clickStart.y) < 6 && performance.now() - clickStart.t < 350) attack();
    clickStart = null;
  };
  if (canvas) { canvas.addEventListener("pointerdown", onPointerDown); canvas.addEventListener("pointerup", onPointerUp); }

  function setPaused(on) { paused = !!on; }
  function setActive(on) {
    active = !!on;
    root.visible = active;
    bars.hidden = !active;
    keysHint.hidden = !(active && !touch);
    document.getElementById("fg-actions")?.classList.toggle("on", touch && active);
    if (active) { P.hp = P.maxHp; P.down = 0; down.classList.remove("on"); P.facing = player.rotation.y; if (!lumi) buildLumi(); }
    else { clearEnemies(); P.power?.dispose?.(); P.power = null; down.classList.remove("on"); while (dmgLayer.length) dmgLayer.pop().node.remove(); }
  }
  function setCharacter(id) {
    powerDef = POWERS[id] || powerDef;
    COMBO = powerDef.combo || DEFAULT_COMBO;
    P.combo = -1; P.comboWindow = 0;
    btnSpecial.querySelector(".lbl").textContent = powerDef.label || "Power";
    if (powerDef.icon && ICONS[powerDef.icon]) btnSpecial.querySelector("svg")?.replaceWith(Object.assign(document.createElement("span"), { innerHTML: ICONS[powerDef.icon] }).firstElementChild);
    keysHint.innerHTML = `<kbd>J</kbd>Strike<span></span><kbd>Space</kbd>Dodge<span></span><kbd>${(powerDef.key || "q").toUpperCase()}</kbd>${powerDef.name}`;
    if (lumi) { root.remove(lumi); lumi = null; buildLumi(); }
  }
  function dispose() {
    disposed = true;
    window.removeEventListener("keydown", onKey);
    if (canvas) { canvas.removeEventListener("pointerdown", onPointerDown); canvas.removeEventListener("pointerup", onPointerUp); }
    clearEnemies();
    P.power?.dispose?.();
    for (const n of [bars, vignette, down, keysHint, btnAtk, btnDodge, btnSpecial]) n.remove();
    while (dmgLayer.length) dmgLayer.pop().node.remove();
    scene.remove(root);
    for (const o of owned) o.dispose?.();
  }
  return {
    update, setActive, setPaused, spawn, spawnDrones, onQuestEvent, attack, dodge, special, damagePlayer: (n, from) => damagePlayer(n, from), setCharacter, clearEnemies, dispose,
    getState: () => ({
      hp: P.hp, en: P.en, combo: P.combo, dodging: P.dodgeT > 0, iframes: P.iframes, down: P.down > 0, power: !!P.power, specialCD: P.specialCD,
      enemies: enemies.map((e) => ({ id: e.id, hp: e.hp, state: e.state, x: e.x, z: e.z }))
    })
  };
}
