import { batchPhoneEnemy } from "./lowline/enemy_lod.js";
import {createRuntime} from "./abilities/runtime.js";
import { createEnemyArt } from "./enemyart.js";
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
    name: "Survey Drone", hp: 40, speed: 2.7, aggro: 13, vision: 15, cone: 1.05, suspicion: 1.5, attackRange: 1.9, windup: 0.6, strikeSpeed: 9, strikeDur: 0.26,
    recover: 0.9, damage: 12, hitRadius: 1.05, radius: 0.45, hover: 1.15, patrolSpeed: 1.15,
    colors: { body: "#171522", accent: "#c8d6e8", eye: "#f4fbff" }
  },
  dominion_guard: { name:"Dominion Guard", hp:78, speed:2.15, aggro:15, vision:16, cone:1.15, suspicion:1.25, attackRange:2, windup:0.72, strikeSpeed:8, strikeDur:0.3, recover:1.0, damage:15, hitRadius:1.15, radius:0.55, hover:1.0, patrolSpeed:0.85, humanoid:true, colors:{body:"#171522",accent:"#c9d3e4",eye:"#ffffff"} },
  dominion_patrol: { name:"Dominion Patrol", hp:68, speed:2.35, aggro:15, vision:16, cone:1.1, suspicion:1.25, attackRange:2, windup:0.68, strikeSpeed:8.5, strikeDur:0.3, recover:0.95, damage:14, hitRadius:1.1, radius:0.55, hover:1.0, patrolSpeed:1.0, humanoid:true, colors:{body:"#171522",accent:"#c9d3e4",eye:"#ffffff"} },
  dominion_response: { name:"Dominion Response", hp:82, speed:2.5, aggro:16, vision:17, cone:1.2, suspicion:1.1, attackRange:2, windup:0.65, strikeSpeed:9, strikeDur:0.3, recover:0.9, damage:16, hitRadius:1.1, radius:0.58, hover:1.0, patrolSpeed:1.0, humanoid:true, colors:{body:"#171522",accent:"#dce5f5",eye:"#ffffff"} },
  dominion_enforcer: { name:"Dominion Enforcer", hp:190, speed:1.55, aggro:18, vision:18, cone:1.3, suspicion:0.9, attackRange:2.7, windup:1.25, strikeSpeed:6, strikeDur:0.38, recover:1.25, damage:26, hitRadius:1.55, radius:0.8, hover:1.05, patrolSpeed:0.55, heavy:true, humanoid:true, colors:{body:"#0d1019",accent:"#d9e3f3",eye:"#ffffff"} },
  erasure_drone: { name:"Erasure Drone", hp:52, speed:2.9, aggro:15, vision:15, cone:1.0, suspicion:1.15, attackRange:1.8, windup:0.58, strikeSpeed:9.5, strikeDur:0.25, recover:0.85, damage:13, hitRadius:1.0, radius:0.48, hover:1.15, patrolSpeed:1.2, colors:{body:"#f1f4fa",accent:"#a9dfff",eye:"#ffffff"} },
  the_redactor: { name:"The Redactor", hp:360, speed:1.45, aggro:22, vision:22, cone:1.5, suspicion:0.6, attackRange:2.8, windup:1.1, strikeSpeed:7, strikeDur:0.34, recover:1.0, damage:22, hitRadius:1.5, radius:0.85, hover:1.65, patrolSpeed:0.4, heavy:true, boss:true, humanoid:true, colors:{body:"#f7f8ff",accent:"#d8e8ff",eye:"#ffffff"} },
  erasure_scout: { name:"Erasure Scout", hp:38, speed:3.5, aggro:16, vision:17, cone:0.95, suspicion:0.85, attackRange:1.7, windup:0.5, strikeSpeed:10, strikeDur:0.22, recover:0.8, damage:11, hitRadius:0.95, radius:0.42, hover:1.12, patrolSpeed:1.5, colors:{body:"#ffffff",accent:"#b9eaff",eye:"#ffffff"} }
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
  setFacing = null, toonGradient = null, bounds = 68, canvas = null, respawn = { x: 2.6, z: 3.1 }, animator = () => null, roomOf = null
}) {
  injectStyles();
  const touch = isTouchDevice();
  let active = false, disposed = false, time = 0, difficulty = ["Story","Normal","Hard"].includes(localStorage.getItem("fractured-grid-difficulty")) ? localStorage.getItem("fractured-grid-difficulty") : "Normal";
  let checkpoint = { x: respawn?.x ?? 2.6, z: respawn?.z ?? 3.1, room: null };
  const LUNGE_TIME = 0.12;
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
    orb: own(new THREE.SphereGeometry(0.11, 16, 12)),
    guardTorso: own(new THREE.CylinderGeometry(0.25,0.34,0.9,8)), guardHead: own(new THREE.OctahedronGeometry(0.23,0)), guardLimb: own(new THREE.CylinderGeometry(0.09,0.12,0.62,6))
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
  const bossHud=el("div","fg-hud fg-panel fg-boss","<b></b><span><i></i></span>"); bossHud.hidden=true; document.body.appendChild(bossHud);

  /* ---- state ---- */
  const P = {
    hp: 100, maxHp: 100, en: 60, maxEn: 100, combo: -1, comboWindow: 0, atkT: 0, atkDur: 0, atkHit: true, queued: false, swing: null,
    dodgeT: 0, dodgeCD: 0, dodgeDir: new THREE.Vector3(), iframes: 0, specialCD: 0, power: null, vx: 0, vz: 0, lvx: 0, lvz: 0, lungeT: 0, down: 0, facing: 0
  };
  const enemies = [];
  const fx = []; // {obj, life, max, update(f,dt), done()}
  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();
  let idCounter = 1;
  let paused = false;
  let kick = 0, hitstop=0, lastTarget=null;
  const targetRing=new THREE.Mesh(G.ring,own(glow("#62eaff",.8))); targetRing.rotation.x=-Math.PI/2;targetRing.visible=false;root.add(targetRing);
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
    stunNear: (pos, radius, secs) => { for (const e of enemies) if (e.state !== "dying" && Math.hypot(e.x - pos.x, e.z - pos.z) < radius) { e.stun = Math.max(e.stun, secs); e.state = "stunned"; if(e.attacking){e.attacking=false;attackers=Math.max(0,attackers-1);} } }
  };

  const runtime=createRuntime(ctx,P);
  const extraRuntimes=[createRuntime(ctx,P),createRuntime(ctx,P)];
  const slotDefs=[null,null,null];
  let onLockedTap=null;
  const badge=btnSpecial.appendChild(Object.assign(document.createElement('span'),{className:'ab-badge'}));badge.style.display='none';
  const lockedButtons=[2,3].map((slotNum,idx)=>{
    const b=makeButton(cluster,{cls:'ability-lock a'+slotNum,label:'🔒 A'+slotNum,onPress:()=>{
      if(slotDefs[idx+1]) specialSlot(idx+1);
      else onLockedTap?.(slotNum);
    }});
    b.dataset.slot=String(slotNum);
    b.dataset.locked='1';
    return b;
  });
  function setLoadout(slots){
    if(!slots||!slots[0])return;
    powerDef=slots[0];slotDefs[0]=slots[0];slotDefs[1]=slots[1]||null;slotDefs[2]=slots[2]||null;
    COMBO=DEFAULT_COMBO;runtime.set(powerDef);
    btnSpecial.querySelector('.lbl').textContent='A1';btnSpecial.style.borderColor=powerDef.tint;
    for(let idx=0;idx<2;idx++){
      const def=slotDefs[idx+1], b=lockedButtons[idx], slotNum=idx+2;
      extraRuntimes[idx].set(def);
      if(def){
        b.classList.remove('ability-lock');b.classList.add('ability-slot');
        b.dataset.locked='0';
        b.querySelector('.lbl').textContent='A'+slotNum;
        b.style.borderColor=def.tint;
        b.title=def.name;
      }else{
        b.classList.add('ability-lock');b.classList.remove('ability-slot');
        b.dataset.locked='1';
        b.querySelector('.lbl').textContent='🔒 A'+slotNum;
        b.style.borderColor='';
        b.title='Locked — train at a Resonance Shrine';
      }
    }
    const rTxt=slotDefs[1]?slotDefs[1].name:'🔒';
    const tTxt=slotDefs[2]?slotDefs[2].name:'🔒';
    keysHint.textContent='J Strike  Space Dodge  Q '+powerDef.name+'  R '+rTxt+'  T '+tTxt;
  }
  function addFx(obj, life, update) {
    root.add(obj);
    const f = { obj, life, max: life, update };
    fx.push(f);
    return f;
  }
  const particlePool=Array.from({length:96},()=>({obj:new THREE.Mesh(G.spark,own(new THREE.MeshBasicMaterial())),v:new THREE.Vector3(),life:0}));
  const wavePool=Array.from({length:12},()=>({obj:new THREE.Mesh(G.ring,own(glow('#ffffff'))),life:0,radius:1}));
  for(const f of [...particlePool,...wavePool]){f.obj.visible=false;f.obj.userData.fgBudgetDetail=60;root.add(f.obj);}
  function spark(pos,color,n=6,speed=3,shards=false){
    const available = touch ? Math.max(0, 12 - particlePool.filter(f=>f.life>0).length) : Infinity;
    for(let i=0;i<Math.min(n,[4,10,22][tier()],available);i++){
      const f=particlePool.find(p=>p.life<=0);if(!f)break;
      const a=Math.random()*Math.PI*2;f.life=f.max=shards?.65:.32;f.obj.visible=true;f.obj.geometry=shards?G.shard:G.spark;f.obj.material.color.set(color);f.obj.position.set(pos.x,pos.y||1,pos.z);f.v.set(Math.cos(a),.4+Math.random(),Math.sin(a)).multiplyScalar(speed*(.5+Math.random()));f.obj.scale.set(.7,2.2,.7);f.obj.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),f.v.clone().normalize());
    }
  }
  function shockwave(pos,radius,color){const f=wavePool.find(p=>p.life<=0);if(!f)return;f.life=.5;f.radius=radius;f.obj.visible=true;f.obj.material.color.set(color);f.obj.material.opacity=.9;f.obj.position.set(pos.x,.06,pos.z);f.obj.rotation.x=-Math.PI/2;f.obj.scale.setScalar(.3);}
  function tickPools(dt){for(const f of particlePool){if(f.life<=0)continue;f.life-=dt;f.obj.visible=f.life>0;f.v.y-=9*dt;f.obj.position.addScaledVector(f.v,dt);f.obj.scale.multiplyScalar(Math.max(.1,1-dt*2));}for(const f of wavePool){if(f.life<=0)continue;f.life-=dt;f.obj.visible=f.life>0;f.obj.scale.setScalar(.3+(f.radius-.3)*(1-Math.pow(Math.max(0,f.life/.5),3)));f.obj.material.opacity=Math.max(0,f.life/.5);}}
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
      d.node.style.transform = `translate(${(projV.x * 0.5 + 0.5) * w - 10}px,${(-projV.y * 0.5 + 0.5) * h}px) scale(${1 + Math.max(0, 0.55 - d.t*3)})`;
    }
  }

  /* ---------------- enemies ---------------- */
  const buildArt = createEnemyArt(THREE, own, gradient);
  let enemyBasesStarted = false;
  const syncEnemyArtDebug = () => { const s = buildArt.stats?.() || {}; window.__enemyArt = { loaded: s.loaded || [], failed: s.failed || [], vrmEnemies: s.vrmEnemies || 0, mode: s.mode || "procedural" }; };
  const tier = () => window.__postfx?.minimal ? 0 : window.__postfx?.quality === "low" ? 1 : 2;
  function buildDrone(def, id) {
    const g = new THREE.Group();
    const art = buildArt(id, def), {body3d} = art;
    if(touch){
      batchPhoneEnemy(THREE,art);
      art.outlines.forEach(o=>o.visible=false);
    }
    const shadow = new THREE.Mesh(G.disc, new THREE.MeshBasicMaterial({color:0,transparent:true,opacity:.35,depthWrite:false}));
    shadow.rotation.x=-Math.PI/2; shadow.userData.fgBudgetDetail=70; g.add(body3d);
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
    const alert = new THREE.Mesh(G.halo, glow("#f4c542", 0.9));
    alert.rotation.x = Math.PI / 2; alert.position.y = def.hover + 0.75; alert.scale.setScalar(0.38); g.add(alert);
    /* Session 22: visible patrol vision cone on the ground (half-angle = def.cone, length = def.vision). */
    const half = def.cone || 1.05, vlen = def.vision || def.aggro || 12;
    const coneMesh = new THREE.Mesh(own(new THREE.CircleGeometry(vlen, 28, Math.PI / 2 - half, half * 2)), new THREE.MeshBasicMaterial({ color:"#f4c542", transparent:true, opacity:0.2, depthWrite:false, side:THREE.DoubleSide }));
    coneMesh.rotation.x = -Math.PI / 2; coneMesh.position.y = 0.04 - def.hover; coneMesh.renderOrder = 2;
    g.add(coneMesh);
    return { g, ...art, shadow, hb, hbFill, alert, cone: coneMesh };
  }
  function spawn(enemyId, pos, options = {}) {
    const def = ENEMIES[enemyId];
    if (!enemyBasesStarted) { enemyBasesStarted = true; buildArt.preload?.(); }
    const cap = options.quest ? (touch ? 6 : 8) : (touch ? 4 : 6);
    if (!def || enemies.filter(e=>e.state!=="dying").length >= cap) return null;
    const m = buildDrone(def, enemyId);
    const suppliedPath=options.points || options.path || [];
    const patrolPath=suppliedPath.length ? suppliedPath.map(p=>({x:p.x,z:p.z})) : [
      {x:pos.x-1.3,z:pos.z-0.8},{x:pos.x+1.2,z:pos.z-0.8},{x:pos.x+1.2,z:pos.z+0.9},{x:pos.x-1.3,z:pos.z+0.9}
    ];
    const e = {
      id: idCounter++, type: enemyId, def, hp: def.hp * (difficulty==="Hard"?1.22:difficulty==="Story"?0.82:1), maxHp:def.hp * (difficulty==="Hard"?1.22:difficulty==="Story"?0.82:1), x: pos.x, z: pos.z, kx: 0, kz: 0, state: "idle", t: 0, flash: 0, stun: 0,
      hit: false, dir: new THREE.Vector3(), patrol: patrolPath, patrolIndex: 0, alert: 0, spotted: false, searchT: 0, quest: !!options.quest, ambient: !!options.ambient, phase: Math.random() * 6, glitch: 0, glitchT: 0.5 + Math.random(), m, deathT: 0, attacking: false, spawnT: 0
    };
    m.g.position.set(e.x, def.hover, e.z);
    m.shadow.position.set(e.x, 0.03, e.z);
    root.add(m.g, m.shadow);
    m.g.scale.setScalar(0.01);
    m.setState?.("idle");
    enemies.push(e); syncEnemyArtDebug();
    spark({ x: e.x, y: def.hover, z: e.z }, def.colors.accent, 8, 3);
    return e;
  }
  function spawnDrones(n, { x = 0, z = -6, radius = 3 } = {}) {
    const remaining=Math.max(0,(touch?4:6)-enemies.filter(e=>e.state!=="dying").length);
    for (let i = 0; i < Math.min(n,remaining); i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.6;
      let px = x + Math.cos(a) * radius, pz = z + Math.sin(a) * radius;
      for (let tries = 0; tries < 8 && collides(px, pz); tries++) { px = x + Math.cos(a + tries) * (radius + tries * 0.5); pz = z + Math.sin(a + tries) * (radius + tries * 0.5); }
      spawn("glitch_drone", { x: px, z: pz }, { quest: true });
    }
  }
  function onQuestEvent(ev) {
    if (ev?.type === "spawnEnemies") {
      if (ev.enemy === "glitch_drone" || ENEMIES[ev.enemy]) {
        const at = ev.at || {};
        if (ev.enemy === "glitch_drone") spawnDrones(ev.count, at); else for (let i = 0; i < ev.count; i++) spawn(ev.enemy, ev.points?.[i] || { x: at.x + i, z: at.z }, { points: ev.points || ev.path, quest: true });
      }
    }
  }
  function hurtEnemy(e, dmg, from, knock = 4, stun = 0) {
    if (e.state === "dying") return;
    e.hp -= dmg;
    if(e.def.boss && e.hp <= e.maxHp*0.52 && !e.phaseTwo){
      kick=Math.max(kick,.24); e.phaseTwo=true; e.hp=Math.max(e.hp,e.maxHp*0.48); e.phaseSpeed=1.22; e.phaseDamage=1.12;
      onEvent({type:"bossPhase",boss:e.type,phase:2});
      spawn("erasure_drone",{x:e.x-2,z:e.z+1},{quest:true,points:[{x:e.x-2,z:e.z+1},{x:e.x-3,z:e.z+3}]});
      spawn("erasure_scout",{x:e.x+2,z:e.z+1},{quest:true,points:[{x:e.x+2,z:e.z+1},{x:e.x+3,z:e.z+3}]});
    }
    e.m.visual.flash=1; e.flash = 0.09; e.flinch=.22; lastTarget=e; hitstop=Math.max(hitstop, e.def.boss||dmg>=20?.105:.065);
    e.m.hb.visible = true;
    const dx = e.x - from.x, dz = e.z - from.z, d = Math.hypot(dx, dz) || 1;
    e.kx += (dx / d) * knock;
    e.kz += (dz / d) * knock;
    if (e.def.heavy && dmg >= 20) { e.stun = Math.max(e.stun, 1.15); e.state = "stunned"; if(e.attacking){e.attacking=false;attackers=Math.max(0,attackers-1);} }
    if (stun > 0) { e.stun = Math.max(e.stun, stun); e.state = "stunned"; if(e.attacking){e.attacking=false;attackers=Math.max(0,attackers-1);} }
    else if (e.state === "windup" || e.state === "strike") { e.state = "recover"; e.t = 0.5; e.attacking = false; }
    floatText(tmp.set(e.x, e.def.hover + 0.4, e.z), String(Math.round(dmg)), dmg>=20?"heavy":"");
    spark({ x: e.x, y: e.def.hover, z: e.z }, "#ffffff", dmg>=20?22:12, 5);
    onEvent({ type: "hit", enemy: e.type, damage: dmg });
    if (e.hp <= 0) kill(e);
  }
  function kill(e) {
    e.state = "dying"; e.deathT = 0; if(e.attacking)attackers=Math.max(0,attackers-1); e.attacking = false;
    if(e.def.boss){ onEvent({type:"bossWithdraw",boss:e.type}); spark({x:e.x,y:e.def.hover,z:e.z},"#eaf5ff",18,4.5); }
    else spark({x:e.x,y:e.def.hover,z:e.z},e.def.colors.accent,18,4,true);
    shockwave({ x: e.x, z: e.z }, 1.6, e.def.colors.accent);
    P.en = Math.min(P.maxEn, P.en + 10);
    onEvent({ type: "defeat", enemy: e.type, id: e.id });
  }
  function disposeEnemy(e) {
    if(e.tele){root.remove(e.tele);e.tele.userData.fill?.material.dispose(); e.tele.material.dispose();e.tele=null;}
    root.remove(e.m.g, e.m.shadow); e.m.dispose?.(); if(e.def.boss)bossHud.hidden=true;
    e.m.alert.material.dispose(); e.m.cone?.material.dispose();
    e.m.shadow.material.dispose();
    e.m.hb.children.forEach((c) => c.material.dispose());
    const i = enemies.indexOf(e);
    if (i >= 0) enemies.splice(i, 1);
  }
  function clearEnemies() { for (const e of [...enemies]) disposeEnemy(e); attackers = 0; bossHud.hidden=true; }
  function clearAmbient() { for(const e of [...enemies])if(e.ambient){if(e.attacking)attackers=Math.max(0,attackers-1);disposeEnemy(e);} }

  function clampBounds(x, z) { const r = Math.hypot(x, z); return r > bounds ? [x * bounds / r, z * bounds / r] : [x, z]; }
  function moveEntity(e, dx, dz, radiusScale = 1) {
    const [nx, nz] = clampBounds(e.x + dx, e.z + dz);
    const x0 = e.x, z0 = e.z;
    if (!collides(nx, e.z)) e.x = nx;
    if (!collides(e.x, nz)) e.z = nz;
    /* Session 22 fix: if the straight step is fully blocked, steer around the obstacle (try angled headings, prefer the one closest to the goal). */
    if (e.x === x0 && e.z === z0 && (dx || dz)) {
      const len = Math.hypot(dx, dz), base = Math.atan2(dz, dx);
      for (const off of [0.6, -0.6, 1.1, -1.1, 1.5, -1.5]) {
        const a = base + off, sx = x0 + Math.cos(a) * len, sz = z0 + Math.sin(a) * len;
        const [cx, cz] = clampBounds(sx, sz);
        if (!collides(cx, cz)) { e.x = cx; e.z = cz; break; }
      }
    }
  }

  function updateEnemy(e, dt, allowVrm = true) {
    const def = e.def, m = e.m;
    for(const k of ['abilitySlow','abilityBlind','abilityLight','abilitySand'])e[k]=Math.max(0,(e[k]||0)-dt);
    if(e.abilityBurn>0&&e.state!=='dying'){const n=Math.min(dt,e.abilityBurn);e.abilityBurn-=n;e.hp-=n*e.abilityBurnRate;if(e.hp<=0)kill(e);}

    e.spawnT = Math.min(1, e.spawnT + dt * 3);
    const tgt = P.decoy && P.decoy.t > 0 ? P.decoy : player.position;
    const px = tgt.x, pz = tgt.z;
    let dx = px - e.x, dz = pz - e.z;
    let dist = Math.hypot(dx, dz) || 0.001;
    dx /= dist; dz /= dist;
    if (e.state === "dying") {
      if (e._artState !== "dying") { e._artState = "dying"; m.setState?.("dying"); }
      e.deathT += dt;
      const k = e.deathT / 0.65;
      m.visual.dissolve = tier() ? Math.min(1,k) : 0;
      m.visual.flash=0; m.visual.glow=0;
      m.outlines.forEach(o=>o.visible=false);
      if (!tier()) m.body3d.scale.copy(m.baseScale).multiplyScalar(Math.max(.01,1-k));
      if(def.boss)m.body3d.position.y=k*4.5;
      m.hb.visible=false; m.shadow.material.opacity=.35*(1-k);
      m.update?.(dt, Math.hypot(e.x-player.position.x,e.z-player.position.z), allowVrm);
      if(k>=1)disposeEnemy(e); return;
    }
    if (e.state === "stunned") {
      e.stun -= dt;
      if (e.stun <= 0) { e.state = e.spotted ? "chase" : "patrol"; if(!e.spotted){e.alert=0;e.alertSent=false;} }
    } else if (!P.down && P.hp > 0) {
      const playerDx = player.position.x - e.x, playerDz = player.position.z - e.z;
      const playerDist = Math.hypot(playerDx, playerDz) || 0.001;
      const decoyActive = P.decoy && P.decoy.t > 0;
      const seeX = decoyActive ? P.decoy.x : player.position.x;
      const seeZ = decoyActive ? P.decoy.z : player.position.z;
      const seeDx = seeX - e.x, seeDz = seeZ - e.z, seeDist = Math.hypot(seeDx, seeDz) || 0.001;
      const forward = e.dir.lengthSq() > 0.01 ? e.dir : new THREE.Vector3(0,0,1);
      const dot = (forward.x * seeDx + forward.z * seeDz) / seeDist;
      let blocked = false;
      for (let k=1;k<5;k++) { const f=k/5; if(collides(e.x+seeDx*f,e.z+seeDz*f)){blocked=true;break;} }
      const cone = (def.cone || 1.05) * (difficulty==="Hard" ? 0.9 : difficulty==="Story" ? 1.12 : 1);
      const visible = !e.abilityBlind && !e.stun && !blocked && seeDist < (def.vision || def.aggro)*(e.abilitySand?.7:1) && dot > Math.cos(cone);
      if (visible) {
        e.alert = Math.min(1, e.alert + dt / ((def.suspicion || 1.5) * (difficulty==="Hard"?0.82:difficulty==="Story"?1.25:1)));
        e.spotted = e.alert >= 1;
        if (e.spotted && !decoyActive && !e.alertSent) { e.alertSent=true; markFightCheckpoint(); onEvent({type:"spotted",enemy:e.type,id:e.id}); }
      } else {
        e.alert = Math.max(0, e.alert - dt * 0.55);
        if (e.alert < 0.12) { e.spotted=false; e.alertSent=false; }
      }
      if (e.state === "idle" || e.state === "patrol") {
        if (e.spotted) { e.state = "chase"; e.searchT = 4; }
        else {
          e.state = "patrol";
          if (e.patrol.length) {
            const pt=e.patrol[e.patrolIndex % e.patrol.length], pdx=pt.x-e.x, pdz=pt.z-e.z, pd=Math.hypot(pdx,pdz);
            if(pd<0.65)e.patrolIndex=(e.patrolIndex+1)%e.patrol.length;
            else { e.dir.set(pdx/(pd||1),0,pdz/(pd||1)); moveEntity(e,e.dir.x*(def.patrolSpeed||1)*dt,e.dir.z*(def.patrolSpeed||1)*dt); }
          } else { e.dir.set(Math.sin(e.phase*.35),0,Math.cos(e.phase*.35)); }
        }
      }
      if (e.state === "chase") {
        if (!e.spotted) e.searchT -= dt; else e.searchT = 4;
        if (e.searchT <= 0) { e.state = "patrol"; e.alert=0; e.spotted=false; }
        else {
          const tx=decoyActive?P.decoy.x:player.position.x, tz=decoyActive?P.decoy.z:player.position.z;
          const vx=tx-e.x,vz=tz-e.z,vd=Math.hypot(vx,vz)||1, nx=vx/vd,nz=vz/vd;
          const speed=def.speed*(e.abilitySlow?e.abilitySpeed:1)*(e.phaseSpeed||1)*(difficulty==="Hard"?1.12:difficulty==="Story"?0.82:1);
          const want = attackers >= 2 ? 3.0 : def.attackRange * 0.8;
          if (vd > want) moveEntity(e,nx*speed*dt,nz*speed*dt);
          else if (attackers >= 2) moveEntity(e,-nz*speed*.45*dt,nx*speed*.45*dt);
          if (vd < (def.heavy ? Math.max(def.attackRange, 3.6) : def.attackRange) && attackers < 2) { e.state="windup"; e.t=def.windup*(e.abilityLight?1.25:1); e.attacking=true; attackers++; e.dir.set(nx,0,nz); e.hit=false; }
        }
      } else if (e.state === "windup") {
        e.t -= dt;
        if(def.heavy) e.dir.set(playerDx/(playerDist||1),0,playerDz/(playerDist||1));
        moveEntity(e,-e.dir.x*.35*dt,-e.dir.z*.35*dt);
        if(e.t<=0){e.state="strike";e.t=def.strikeDur;if(def.heavy){shockwave({x:e.x,z:e.z},def.hitRadius,"#ff354f");spark({x:e.x,y:.2,z:e.z},"#ffcf35",20,4);kick=Math.max(kick,.22);}}
      } else if (e.state === "strike") {
        e.t-=dt;
        moveEntity(e,e.dir.x*def.strikeSpeed*dt,e.dir.z*def.strikeSpeed*dt);
        if(!e.hit && Math.hypot(player.position.x-e.x,player.position.z-e.z)<def.hitRadius && !(decoyActive&&Math.hypot(P.decoy.x-e.x,P.decoy.z-e.z)<def.hitRadius)){
          e.hit=true; playerStruck(def.damage*(e.phaseDamage||1),e);
        }
        if(e.t<=0){e.state="recover";e.t=def.recover;if(e.attacking){e.attacking=false;attackers=Math.max(0,attackers-1);}}
      } else if(e.state==="recover") { e.t-=dt; if(e.t<=0)e.state=e.spotted?"chase":"patrol"; }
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
    // VRM animation is visual-only: the logical enemy x/z remains authoritative.
    if (e._artState !== e.state) { e._artState = e.state; m.setState?.(e.state); }
    const artDistance = Math.hypot(e.x - player.position.x, e.z - player.position.z);
    m.update?.(dt, artDistance, allowVrm);
    // visuals
    e.phase += dt;
    const hover = def.hover + Math.sin(e.phase * 3) * 0.08 + (e.state === "windup" ? 0.25 : 0);
    m.g.position.set(e.x, hover, e.z);
    m.g.scale.setScalar(Math.max(0.01, 1 - Math.pow(1 - e.spawnT, 3) * 0.99));
    m.shadow.position.set(e.x, 0.03 - hover + hover, e.z);
    m.shadow.scale.setScalar(0.5 * (1 - (hover - 1) * 0.3));
    if (e.state !== "stunned") m.body3d.rotation.y = Math.atan2(e.state === "strike" || e.state === "windup" ? e.dir.x : dx, e.state === "strike" || e.state === "windup" ? e.dir.z : dz);
    m.parts.halo.rotation.z += dt * 3;
    m.alert.position.y = def.hover + 0.72 + Math.sin(e.phase*5)*0.035;
    m.alert.material.color.set(e.alert>=1?"#ff354f":e.alert>0.02?"#f4c542":"#6d7180");
    m.alert.material.opacity = e.alert>0.02 ? 0.35+0.65*e.alert : 0.12;
    m.alert.scale.setScalar(0.28+0.18*e.alert);
    if (m.cone) { const fd = e.dir.lengthSq() > 0.01 ? e.dir : null; if (fd) m.cone.rotation.z = Math.atan2(-fd.x, fd.z); m.cone.visible = e.state !== "dying";
      m.cone.material.color.set(e.alert>=1?"#ff354f":e.alert>0.02?"#f4c542":"#9fb4d8"); m.cone.material.opacity = e.alert>=1 ? 0.42 : 0.2 + 0.18*e.alert; }
    const flap = Math.sin(e.phase * 18) * 0.25;
    m.parts.bladeL.rotation.z = 0.35 + flap; m.parts.bladeR.rotation.z = -0.35 - flap;
    const wind = e.state === "windup" ? 1-Math.max(0,e.t)/def.windup : 0;
    e.flash=Math.max(0,e.flash-dt); e.flinch=Math.max(0,(e.flinch||0)-dt);
    m.visual.flash=e.flash>0?1:0;
    m.visual.tint.set(e.state==='stunned'?'#48e8ec':wind>.7?'#ff354f':wind?'#ffd54a':'#b9eaff');
    m.visual.glow=wind*.8+(e.phaseTwo?.22:0)+(e.state==='stunned'?.25:0);
    m.body3d.rotation.x=(e.flinch/.22)*(def.heavy?.13:.30)+(e.state==='stunned'?.12:0)-(wind*.12);
    m.body3d.rotation.z=e.state==='stunned'?Math.sin(e.phase*8)*.08:0;
    m.outlines.forEach(o=>o.visible=!touch&&tier()===2);
    m.tails.forEach((o,i)=>o.rotation.x=tier()?Math.sin(e.phase*4+i)*.12:0);
    if(e.def.boss){bossHud.hidden=false;bossHud.querySelector("b").textContent=e.def.name+(e.phaseTwo?" · PHASE 2":" · PHASE 1");bossHud.querySelector("i").style.width=Math.max(0,e.hp/(e.phaseTwo?e.maxHp*.52:e.maxHp)*100)+"%";}
    if (m.hb.visible) {
      const f = Math.max(0, e.hp / e.maxHp);
      m.hbFill.scale.set(0.86 * f, 0.06, 1);
      m.hbFill.position.x = -0.43 * (1 - f);
      m.hb.quaternion.copy(camera.quaternion);
    }
    // ground telegraph during windup
    if (e.state === "windup" && !e.tele) {
      const t = new THREE.Mesh(G.ring, glow("#ff2a55", 0.8));
      t.rotation.x = -Math.PI / 2;
      e.tele = t; root.add(t); if(def.heavy){const fill=new THREE.Mesh(G.disc,glow("#ffcf35",.16));t.add(fill);t.userData.fill=fill;}
    }
    if (e.tele) {
      if (e.state === "windup") {
        e.tele.position.set(e.x + e.dir.x * 0.9, 0.05, e.z + e.dir.z * 0.9);
        e.tele.scale.setScalar(def.hitRadius * (0.5 + 0.5 * wind));
        e.tele.material.opacity = 0.55 + 0.45 * wind; e.tele.material.color.set(wind>.65?"#ff2448":"#ffcf35"); if(e.tele.userData.fill){e.tele.userData.fill.material.color.copy(e.tele.material.color);e.tele.userData.fill.material.opacity=.12+wind*.2;}
      } else { root.remove(e.tele); e.tele.userData.fill?.material.dispose(); e.tele.material.dispose(); e.tele = null; }
    }
  }

  function setDifficulty(value) {
    if(!["Story","Normal","Hard"].includes(value)) return difficulty;
    difficulty=value; try{localStorage.setItem("fractured-grid-difficulty",value);}catch{} return difficulty;
  }
  /* Session 22 fix: on reboot return to the last checkpoint (with a small nudge if it is blocked). */
  function placeAtCheckpoint() {
    const wantRoom = checkpoint.room || null, here = roomOf ? (roomOf() || null) : null;
    if (wantRoom !== here) return;
    let x = checkpoint.x, z = checkpoint.z;
    if (collides(x, z)) {
      let found = false;
      for (const r of [0.8, 1.6, 2.4]) { for (let k = 0; k < 8 && !found; k++) { const a = k * Math.PI / 4, cx = x + Math.cos(a) * r, cz = z + Math.sin(a) * r; if (!collides(cx, cz)) { x = cx; z = cz; found = true; } } }
      if (!found) return;
    }
    /* Session 23: move the camera with the player so a respawn never sweeps the view across the map. */
    const ddx = x - player.position.x, ddz = z - player.position.z;
    player.position.x = x; player.position.z = z;
    if (ddx || ddz) { camera.position.x += ddx; camera.position.z += ddz; onEvent({ type: "playerTeleport", dx: ddx, dz: ddz }); }
  }
  /* Session 23 fix: a fight never sends the player across the map. Checkpoints used to be set only by completed goto
     objectives and door transitions, so the checkpoint stayed at the world-entry spawn (2.6, 3.1) and reboot() snapped the
     player there (measured: 50 m in one frame in a Neon Plaza fight). Now the checkpoint follows the player:
     - while no hostile is engaged, it is re-recorded at the player's position every 0.75 s (a safe stand before the fight);
     - once an enemy spots the player (or hits them), it is locked for that fight;
     - it unlocks again 6 s after no hostile is engaged.
     A down therefore retries at the safe stand just before the fight started. */
  let cpLocked = false, cpClock = 0, calmT = 99;
  /* ambient / patrol drones never lock the fight checkpoint; only quest hostiles, or non-quest hostiles within 14 m of the player (or a direct hit), do. */
  function engaged() { return enemies.some((e) => e.state !== "dying" && (e.quest || Math.hypot(e.x - player.position.x, e.z - player.position.z) < 14) && (e.spotted || ["chase", "windup", "strike", "recover"].includes(e.state))); }
  function tickCheckpoint(dt) {
    if (P.down > 0) return;
    if (engaged()) { if (!cpLocked) recordCheckpoint(); /* lock at the pre-fight stand */ cpLocked = true; calmT = 0; return; }
    calmT += dt;
    if (cpLocked && calmT < 6) return;
    cpLocked = false;
    cpClock += dt;
    if (cpClock < 0.75) return;
    cpClock = 0;
    recordCheckpoint();
  }
  function markFightCheckpoint() {
    if (P.down > 0) return;
    if (!cpLocked) { recordCheckpoint(); cpLocked = true; }
    calmT = 0;
  }
  function recordCheckpoint() {
    if (P.down > 0) return;
    const here = roomOf ? (roomOf() || null) : null;
    let x = player.position.x, z = player.position.z;
    if (collides(x, z)) {
      let found = false;
      for (const r of [0.8, 1.6, 2.4]) { for (let k = 0; k < 8 && !found; k++) { const a = k * Math.PI / 4, cx = x + Math.cos(a) * r, cz = z + Math.sin(a) * r; if (!collides(cx, cz)) { x = cx; z = cz; found = true; } } }
      if (!found) return;
    }
    checkpoint = { x, z, room: here };
  }
  function setCheckpoint(pos, room=null) { if(pos&&Number.isFinite(pos.x)&&Number.isFinite(pos.z)) checkpoint={x:pos.x,z:pos.z,room}; }
  function getCheckpoint(){return {...checkpoint};}
  function spawnAmbient() {
    if(!active||difficulty==="Story")return;
    const cap=touch?4:6, alive=enemies.filter(e=>e.state!=="dying").length;
    if(alive>=cap)return;
    const hard=difficulty==="Hard";
    const spots=[{x:-40,z:-28,enemy:"glitch_drone",points:[{x:-38,z:-27},{x:-43,z:-30}]},{x:-43,z:-31,enemy:"dominion_patrol",points:[{x:-41,z:-29},{x:-45,z:-32}]},{x:65,z:-5,enemy:"glitch_drone",points:[{x:64,z:-2},{x:66,z:-8}]},{x:38,z:60,enemy:"erasure_drone",points:[{x:38,z:60},{x:40,z:61}]}];
    if(hard&&Math.random()<0.08)spots[1]={x:66,z:-7,enemy:"dominion_enforcer",points:[{x:65,z:-6},{x:67,z:-8}]};
    for(const spot of spots.slice(0,hard?4:2)){if(enemies.some(e=>e.ambient&&Math.hypot(e.x-spot.x,e.z-spot.z)<8))continue;if(Math.hypot(player.position.x-spot.x,player.position.z-spot.z)<22||collides(spot.x,spot.z))continue;spawn(spot.enemy,{x:spot.x,z:spot.z},{ambient:true,points:spot.points});if(enemies.filter(e=>e.state!=="dying").length>=cap)break;}
  }
  let ambientClock=0;
  function tickAmbient(dt){ ambientClock+=dt; if(ambientClock<6)return; ambientClock=0; if(enemies.some(e=>e.quest&&e.state!=="dying"))return; spawnAmbient(); }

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
    const [nx, nz] = clampBounds(player.position.x + dx, player.position.z + dz);
    if (!collides(nx, player.position.z)) player.position.x = nx;
    if (!collides(player.position.x, nz)) player.position.z = nz;
  }
  function attack() {
    if (runtime.lag || !active || paused || document.body.classList.contains("story-busy") || P.down > 0 || P.dodgeT > 0) return;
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
    if(!tier()){lumiPulse=1;return;}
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
    /* Session 23 fix: facingVec() returns the shared `tmp` vector, and hurtEnemy() -> floatText() overwrites `tmp` with the
       enemy's world position. Copy the facing now, or the strike lunge below uses map coordinates (e.g. 30, 60) as a
       direction and throws the player several metres in one frame. */
    const faceX = f.x, faceZ = f.z;
    let hits = 0;
    for (const e of [...enemies]) {
      if (e.state === "dying") continue;
      const dx = e.x - player.position.x, dz = e.z - player.position.z, d = Math.hypot(dx, dz);
      if (d > c.range + e.def.radius) continue;
      if (c.arc < Math.PI * 2 - 0.01) {
        const dot = (dx * faceX + dz * faceZ) / (d || 1); /* Session 23: use the saved facing (tmp may be overwritten) */
        if (Math.acos(Math.min(1, Math.max(-1, dot))) > c.arc / 2 + 0.15) continue;
      }
      hurtEnemy(e, c.damage*runtime.strike*(e.abilityMark?1.2:1), { x: player.position.x, z: player.position.z }, c.knock, c.shape === "ring" ? 0.5 : 0); e.abilityMark=false;
      hits++;
    }
    if (hits) { P.en = Math.min(P.maxEn, P.en + 5 * hits); kick = Math.max(kick, c.shape === "ring" ? 0.22 : 0.1); }
    if (c.shape === "ring") shockwave({ x: player.position.x, z: player.position.z }, c.range, powerDef.colors.accent);
    /* Session 23: smooth strike lunge (was an instant 0.15-0.35 m push at the hit frame). */
    P.lvx += faceX * c.lunge * 0.5 / LUNGE_TIME; P.lvz += faceZ * c.lunge * 0.5 / LUNGE_TIME; P.lungeT = LUNGE_TIME;
  }
  function dodge() {
    if (runtime.lag || !active || paused || document.body.classList.contains("story-busy") || P.down > 0 || P.dodgeT > 0 || P.dodgeCD > 0) return;
    animFx()?.play(powerDef.anim?.dodge, { dur: 0.46 });
    P.dodgeT = 0.24; P.dodgeCD = 0.85; P.iframes = Math.max(P.iframes, difficulty==="Story"?0.55:difficulty==="Hard"?0.32:0.4); P.atkT = 0; P.queued = false; P.comboWindow = 0;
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
  function specialSlot(idx){
    if(!active||paused||document.body.classList.contains('story-busy')||P.down>0)return;
    const rt=idx===0?runtime:extraRuntimes[idx-1];
    const def=idx===0?powerDef:slotDefs[idx];
    if(!def){onLockedTap?.(idx+1);return;}
    P.facing=player.rotation.y;
    if(rt.cast()){floatText(tmp.set(player.position.x,2.3,player.position.z),def.name);onEvent({type:'special',power:def.id});}
    else if(rt.why){floatText(tmp.set(player.position.x,2.3,player.position.z),rt.why);}
  }
  function special(){specialSlot(0);}
  function playerStruck(dmg, e) {
    if(runtime.shield)return false;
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
    dmg *= runtime.exposed;
    dmg *= difficulty==="Hard"?1.28:difficulty==="Story"?0.62:1;
    if (from) markFightCheckpoint(); /* Session 23: lock the pre-fight safe stand */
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
    placeAtCheckpoint();
    for (const e of enemies) { if (e.state === "dying" || e.quest) continue; e.kx += (e.x - player.position.x) * 2; e.kz += (e.z - player.position.z) * 2; e.stun = 1.2; e.state = "stunned"; }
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
    if (paused) { kick=0; placeBars(); return; }
    time = t ?? time + dt;
    const realDt=dt;
    if(hitstop>0){hitstop=Math.max(0,hitstop-dt);tickPools(dt);updateFloatText(dt);kick=Math.max(0,kick-dt*1.1);return;}
    runtime.tick(dt);extraRuntimes[0].tick(dt);extraRuntimes[1].tick(dt);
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
    if (P.lungeT > 0) { const step = Math.min(dt, P.lungeT); P.lungeT -= step; pushPlayer(P.lvx * step, P.lvz * step); if (P.lungeT <= 0) { P.lungeT = 0; P.lvx = 0; P.lvz = 0; } }
    if (P.power) { if (P.power.update(dt)) { P.power.dispose(); P.power = null; } }
    if (!P.power) P.en = Math.min(P.maxEn, P.en + 3.5 * dt * runtime.regen);
    if (P.down > 0) { P.down -= dt; if (P.down <= 0) reboot(); }
    // enemies
    tickAmbient(dt);
    const vrmCap = touch ? 2 : window.__postfx?.minimal ? 3 : 6;
    const distance = (e) => Math.hypot(e.x-player.position.x,e.z-player.position.z);
    const nearestVrm = new Set(enemies.filter(e=>e.def.humanoid).map(e=>({e,d:distance(e)}))
      .sort((a,b) => (a.d-(a.e.def.boss&&a.d<18?10:0))-(b.d-(b.e.def.boss&&b.d<18?10:0)))
      .slice(0,vrmCap).map(({e})=>e));
    for (const e of [...enemies]) updateEnemy(e, dt, nearestVrm.has(e));
    syncEnemyArtDebug();
    tickCheckpoint(dt);
    // fx
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i];
      f.life -= realDt;
      if (f.life <= 0) { root.remove(f.obj); f.obj.traverse((o) => { if (o.material?.blending === THREE.AdditiveBlending) o.material.dispose(); }); fx.splice(i, 1); continue; }
      f.update(f, realDt);
    }
    tickPools(realDt);
    updateLumi(dt);
    updateFloatText(realDt);
    const target=lastTarget&&enemies.includes(lastTarget)&&lastTarget.state!=="dying"&&Math.hypot(lastTarget.x-player.position.x,lastTarget.z-player.position.z)<6?lastTarget:enemies.filter(e=>e.state!=="dying"&&Math.hypot(e.x-player.position.x,e.z-player.position.z)<6&&((e.x-player.position.x)*Math.sin(player.rotation.y)+(e.z-player.position.z)*Math.cos(player.rotation.y))>0).sort((a,b)=>Math.hypot(a.x-player.position.x,a.z-player.position.z)-Math.hypot(b.x-player.position.x,b.z-player.position.z))[0];
    targetRing.visible=!!target;if(target){targetRing.position.set(target.x,.045,target.z);targetRing.scale.setScalar(target.def.radius+.24+Math.sin(time*7)*.04);}
    kick=Math.max(0,kick-realDt*1.1);
    // Render-only shake is applied and restored by main.js.
    // HUD
    hpNow.style.width = (P.hp / P.maxHp * 100) + "%";
    hpLag.style.width = (P.hp / P.maxHp * 100) + "%";
    enNow.style.width = (P.en / P.maxEn * 100) + "%";
    bars.children[0].setAttribute("aria-valuenow", Math.round(P.hp));
    bars.children[1].setAttribute("aria-valuenow", Math.round(P.en));
    const cdK = Math.min(1,runtime.cd / powerDef.cooldown);
    btnSpecial.querySelector(".cd").style.transform = `scaleY(${cdK})`;
    btnSpecial.title=`Heat ${Math.round(runtime.heat)} · Charges ${runtime.charges}`;
    if(badge){const t=runtime.badge;if(badge.textContent!==t){badge.textContent=t;badge.style.display=t?'block':'none';}}
    btnSpecial.classList.toggle("off", runtime.locked || runtime.cd > 0);
    for(let idx=0;idx<2;idx++){
      const def=slotDefs[idx+1], b=lockedButtons[idx], rt=extraRuntimes[idx];
      if(def){
        b.querySelector(".cd").style.transform=`scaleY(${Math.min(1,rt.cd/(def.cooldown||4))})`;
        b.classList.toggle("off", rt.locked || rt.cd > 0);
      }else{
        b.querySelector(".cd").style.transform="scaleY(0)";
        b.classList.remove("off");
      }
    }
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
    else if (k === "r") specialSlot(1);
    else if (k === "t") specialSlot(2);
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
    if (active) { P.hp = P.maxHp; P.down = 0; down.classList.remove("on"); P.facing = player.rotation.y;  }
    else { runtime.set(null); extraRuntimes[0].set(null); extraRuntimes[1].set(null); clearEnemies(); P.power?.dispose?.(); P.power = null; down.classList.remove("on"); while (dmgLayer.length) dmgLayer.pop().node.remove(); }
  }
  function setCharacter(id) {
    powerDef = POWERS[id] || powerDef;
    COMBO = powerDef.combo || DEFAULT_COMBO;
    P.combo = -1; P.comboWindow = 0;
    btnSpecial.querySelector(".lbl").textContent = powerDef.label || "Power";
    if (powerDef.icon && ICONS[powerDef.icon]) btnSpecial.querySelector("svg")?.replaceWith(Object.assign(document.createElement("span"), { innerHTML: ICONS[powerDef.icon] }).firstElementChild);
    keysHint.innerHTML = `<kbd>J</kbd>Strike<span></span><kbd>Space</kbd>Dodge<span></span><kbd>${(powerDef.key || "q").toUpperCase()}</kbd>${powerDef.name}`;
    if (lumi) { root.remove(lumi); lumi = null; }
  }
  function dispose() {
    disposed = true; runtime.dispose();extraRuntimes.forEach(r=>r.dispose());lockedButtons.forEach(b=>b.remove());
    window.removeEventListener("keydown", onKey);
    if (canvas) { canvas.removeEventListener("pointerdown", onPointerDown); canvas.removeEventListener("pointerup", onPointerUp); }
    clearEnemies();
    P.power?.dispose?.();
    for (const n of [bars, vignette, down, keysHint, btnAtk, btnDodge, btnSpecial,bossHud]) n.remove();
    while (dmgLayer.length) dmgLayer.pop().node.remove();
    scene.remove(root);
    for (const o of owned) o.dispose?.();
  }
  return {
    getShake: () => kick, update, setActive, setPaused, spawn, spawnDrones, onQuestEvent, attack, dodge, special, specialSlot, setOnLockedTap: (fn) => { onLockedTap = fn; }, damagePlayer: (n, from) => damagePlayer(n, from), setCharacter, setLoadout, getMoveScale:()=>runtime.move, clearEnemies, setDifficulty, setCheckpoint, getCheckpoint, clearAmbient, dispose,
    getState: () => ({
      hp: P.hp, en: P.en, combo: P.combo, dodging: P.dodgeT > 0, iframes: P.iframes, down: P.down > 0, power: !!P.power, specialCD: P.specialCD, ability:{cd:runtime.cd,heat:runtime.heat,charges:runtime.charges,locked:runtime.locked,lag:runtime.lag,shield:runtime.shield,move:runtime.move}, abilitySlots:{a1:!!slotDefs[0],a2:!!slotDefs[1],a3:!!slotDefs[2],mastery:slotDefs[0]?.mastery||0},
      difficulty, checkpoint:{x:checkpoint.x,z:checkpoint.z}, enemies: enemies.map((e) => ({ id: e.id, type:e.type, hp: e.hp, state: e.state, x: e.x, z: e.z, alert:e.alert, patrol:e.patrol }))
    })
  };
}
