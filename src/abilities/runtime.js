/* Session 25 ability runtime: turns a built ability (source + form + modifier + costs, tier, eased costs) into combat behaviour.
   buildPowerDef(built, tier, eased) -> power def for combat.setLoadout; createRuntime(ctx, P) is created inside combat.js.
   Costs: hp_drain floors at 1 HP; every cast costs 20 EN unless energy_hog / fewer_charges is chosen. */
import { createVfx } from "./vfx.js";
export function buildPowerDef(built, tier = 1, eased = [], opts = {}) { const mastery = Math.max(0, Math.min(2, opts.mastery || 0)); const mScale = Math.pow(0.8, mastery); return { ...built, tier, eased, mastery, colors: { main: built.tint, accent: built.tint }, key: opts.key || "q", label: opts.label || "A1", cooldown: +(4 * mScale).toFixed(2), cost: Math.round(20 * mScale) }; }
export function createRuntime(ctx, P) {
  let d = null, cd = 0, heat = 0, idle = 0, lock = 0, charges = 2, refill = 0, timers = {}, jobs = [], healCap = 0, why = "", sparkT = 0;
  const vfx = createVfx({ THREE: ctx.THREE, scene: ctx.scene });
  const level = (id) => { const c = d?.costs.find((c) => c.id === id); return !c ? 0 : d.eased.includes(id) ? (c.level === 2 ? 1 : 0.65) : c.level; };
  const severity = (id, a, b) => { const l = level(id); return l === 2 ? b : a * l; };
  const mod = (m) => d.modifier === m;
  const duration = (n) => n * (mod("lingering") ? 1.5 : 1);
  const size = (n) => n * (d.tier >= 3 ? 1.2 : d.tier === 2 ? 1.1 : 1) * (mod("wide") ? 1.3 : mod("focused") ? 0.75 : 1);
  const damage = (n) => n * (d.tier >= 3 ? 1.45 : d.tier === 2 ? 1.25 : 1) * (mod("focused") ? 1.3 : 1);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const ground = () => ctx.player?.position?.y != null ? ctx.player.position.y - .2 : 0;
  const list = () => { const a = []; ctx.eachEnemy((e) => a.push(e)); return a; };
  function clearLine(a, b) { const n = Math.ceil(dist(a, b) / 0.2); for (let i = 1; i <= n; i++) if (ctx.collides(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n)) return false; return true; }
  function pull(e, p, n) { const r = dist(e, p) || 1, dx = (p.x - e.x) / r, dz = (p.z - e.z) / r; for (let i = 0; i < n; i += 0.1) { const s = Math.min(0.1, n - i), x = e.x + dx * s, z = e.z + dz * s; if (ctx.collides(x, z)) break; e.x = x; e.z = z; } }
  function hit(e, n, p, scale = 1, chain = true) {
    let k = 4, stun = 0;
    switch (d.source) {
      case "volt": if (e.type.includes("drone") || e.type.includes("scout")) n *= 1.15; break;
      case "flame": e.abilityBurn = 3; e.abilityBurnRate = 3; break;
      case "plasma": n *= 1.1; e.abilityBurn = 2; e.abilityBurnRate = 2; break;
      case "ice": e.abilitySlow = 2.5; e.abilitySpeed = 0.75; break;
      case "gravity": e.abilitySlow = 1.5; e.abilitySpeed = 0.6; break;
      case "void": pull(e, p, 0.8); break;
      case "glitch": case "shadow": e.abilityBlind = 1; break;
      case "sound": k *= 1.3; break;
      case "light": e.abilityLight = 2; break;
      case "nature": stun = 0.8; break;
      case "life": { const h = Math.min(2, 6 - healCap); P.hp = Math.min(P.maxHp, P.hp + h); healCap += h; break; }
      case "data": e.abilityMark = true; break;
      case "sand": e.abilitySand = 2; break;
    }
    ctx.hurt(e, damage(n) * scale, p, k, stun);
    vfx.impact({ x: e.x, y: ground() + 1, z: e.z, tint: d.tint });
    if (chain && mod("chain")) { const other = list().filter((x) => x !== e && dist(x, e) <= 4 && clearLine(e, x)).sort((a, b) => dist(a, e) - dist(b, e))[0]; if (other) hit(other, n, e, scale * 0.6, false); }
  }
  function job(t, fn) { const j = { t, fn }; jobs.push(j); return j; }
  const here = () => ctx.playerPos();
  function form(scale = 1) {
    const p = ctx.playerPos(), f = ctx.facing(), tint = d.tint, y = ground();
    const area = (r, n) => { for (const e of list()) if (dist(e, p) <= size(r) && clearLine(p, e)) hit(e, n, p, scale); };
    switch (d.form) {
      case "burst": vfx.play("burst", { x: p.x, y, z: p.z, tint, r: size(3.6) }); area(3.6, 18); break;
      case "shield": {
        timers.shield = duration(2.5);
        vfx.play("shield", { x: p.x, y, z: p.z, tint, r: size(1.4), life: timers.shield, follow: here });
        job(timers.shield, () => { const q = here(); vfx.play("burst", { x: q.x, y: ground(), z: q.z, tint, r: size(2) }); for (const e of list()) if (dist(e, q) <= size(2) && clearLine(q, e)) hit(e, 12, q, scale); return true; });
        break;
      }
      case "buff": timers.buff = duration(6); vfx.play("buff", { x: p.x, y, z: p.z, tint, life: timers.buff, follow: here }); break;
      case "heal": {
        let left = duration(1.5); const total = left;
        vfx.play("heal", { x: p.x, y, z: p.z, tint, life: total, follow: here });
        job(0, (dt) => { const s = Math.min(dt, left); P.hp = Math.min(P.maxHp, P.hp + damage(18) * scale * s / total); left -= s; return left <= 0; });
        break;
      }
      case "decoy": ctx.decoy(p.x + f.x, p.z + f.z, duration(3)); vfx.play("decoy", { x: p.x + f.x, y, z: p.z + f.z, fx: f.x, fz: f.z, tint, life: duration(3) }); break;
      case "grab": {
        const e = list().filter((e) => dist(e, p) <= 7 && clearLine(p, e)).sort((a, b) => dist(a, p) - dist(b, p))[0];
        if (e) { const q = { x: p.x + f.x * 1.5, z: p.z + f.z * 1.5 }; vfx.play("grab", { x: p.x, y, z: p.z, tx: e.x, tz: e.z, tint }); pull(e, q, dist(e, q)); hit(e, 8, p, scale); }
        else vfx.play("burst", { x: p.x, y, z: p.z, tint, r: 1 });
        break;
      }
      case "trap": {
        if (jobs.filter((j) => j.trap).length >= 2) break;
        let left = duration(12);
        const h = vfx.play("trap", { x: p.x, y, z: p.z, tint, r: size(1.6), life: left });
        const j = job(0, (dt) => { left -= dt; const e = list().find((e) => dist(e, p) <= size(1.6) && clearLine(p, e)); if (e) { hit(e, 20, p, scale); h.pop(); } else if (left <= 0) h.end(); return !!e || left <= 0; });
        j.trap = true;
        break;
      }
      case "dash": {
        let left = 4.5, since = 0; const seen = new Set();
        P.iframes = Math.max(P.iframes, 0.25);
        vfx.play("dash", { x: p.x, y, z: p.z, fx: f.x, fz: f.z, tint });
        job(0, (dt) => {
          const step = Math.min(left, 18 * dt, 1);
          for (let i = 0; i < step; i += 0.1) {
            const s = Math.min(0.1, step - i), q = ctx.playerPos();
            if (ctx.collides(q.x + f.x * s, q.z + f.z * s)) return true;
            ctx.move(f.x * s, f.z * s);
            since += s; if (since > 0.55) { since = 0; vfx.play("dash", { x: q.x, y: ground(), z: q.z, fx: f.x, fz: f.z, tint }); }
            for (const e of list()) if (!seen.has(e) && dist(e, q) < size(1)) { seen.add(e); hit(e, 10, q, scale); }
          }
          left -= step; return left <= 0;
        });
        break;
      }
      case "projectile": case "beam": {
        const beam = d.form === "beam"; let traveled = 0; const seen = new Set();
        const h = vfx.play(d.form, { x: p.x, y, z: p.z, fx: f.x, fz: f.z, tint });
        const advance = () => {
          if (beam) h.len(traveled);
          else h.move(p.x + f.x * traveled, p.z + f.z * traveled);
        };
        const finish = () => { advance(); h.pop(); };
        job(0, (dt) => {
          const end = Math.min(beam ? 9 : 12, traveled + (beam ? 15 : 14) * dt);
          for (; traveled < end; traveled += 0.15) {
            const q = { x: p.x + f.x * traveled, z: p.z + f.z * traveled };
            if (ctx.collides(q.x, q.z)) { finish(); return true; }
            for (const e of list()) if (!seen.has(e) && dist(e, q) < size(0.65)) { seen.add(e); hit(e, beam ? 22 : 16, q, scale); if (!mod("piercing")) { finish(); return true; } }
          }
          if (traveled >= (beam ? 9 : 12)) { finish(); return true; }
          advance();
          return false;
        });
        break;
      }
    }
  }
  const overlay = document.createElement("div"); overlay.className = "ability-glitch"; document.body.append(overlay);
  function set(def) { d = def; cd = heat = idle = lock = refill = 0; charges = level("fewer_charges") === 2 ? 1 : 2; timers = {}; jobs = []; why = ""; vfx.clear(); overlay.classList.remove("on"); }
  function cast() {
    why = "";
    if (!d || P.down) return false;
    if (lock) { why = "Overheated"; return false; }
    if (timers.lag) return false;
    const charge = level("fewer_charges");
    if (cd && !charge) { why = ""; return false; }
    const mScale = Math.pow(0.8, Math.max(0, Math.min(2, d?.mastery || 0)));
    const en = Math.round((level("energy_hog") ? severity("energy_hog", 35, 50) : charge ? 0 : 20) * mScale), hp = Math.max(0, Math.round(severity("hp_drain", 8, 14) * mScale));
    if (charge && !charges) { why = "No charges"; return false; }
    if (P.en < en) { why = "Low energy"; return false; }
    if (P.hp <= hp) { why = "Too hurt"; return false; }
    P.en -= en; P.hp = Math.max(1, P.hp - hp);
    if (charge) { charges--; if (!refill) refill = severity("fewer_charges", 12, 16) * mScale; }
    else cd = (level("long_cooldown") ? severity("long_cooldown", 9, 14) : 4) * (mod("swift") ? 0.8 : 1) * mScale;
    heat += severity("overheat", 34, 50); idle = 0; if (heat >= 100) { heat = 100; lock = 6; }
    timers.regen = level("energy_hog") ? 4 : 0;
    timers.slow = level("self_slow") ? (level("self_slow") === 2 ? 4 : 3) : 0;
    timers.exposed = level("exposed") ? (level("exposed") === 2 ? 4 : 3) : 0;
    timers.glitch = severity("visual_glitch", 2, 3.5);
    timers.lag = severity("ability_lag", 0.45, 0.8);
    if (Math.random() < severity("backlash", 0.3, 0.6)) { const e = list().find((e) => dist(e, ctx.playerPos()) < 10); if (e) { e.alert = 1; e.spotted = true; e.state = "chase"; e.abilitySlow = 3; e.abilitySpeed = 1.2; } }
    healCap = 0;
    form();
    if (mod("echo")) job(0.8, () => { form(0.5); return true; });
    return true;
  }
  function tick(dt) {
    vfx.tick(dt);
    if (!d) return;
    cd = Math.max(0, cd - dt); lock = Math.max(0, lock - dt); idle += dt; if (idle > 2) heat = Math.max(0, heat - 12 * dt);
    for (const k in timers) timers[k] = Math.max(0, timers[k] - dt);
    if (refill > 0) { refill -= dt; if (refill <= 0) { charges++; refill = charges < (level("fewer_charges") === 2 ? 1 : 2) ? severity("fewer_charges", 12, 16) : 0; } }
    for (const j of [...jobs]) { j.t -= dt; if (j.t <= 0 && j.fn(dt)) jobs.splice(jobs.indexOf(j), 1); }
    overlay.classList.toggle("on", !!timers.glitch);
    sparkT -= dt; if (sparkT <= 0) { sparkT = 0.28; for (const e of list()) { if (e.abilityBurn > 0) vfx.impact({ x: e.x, y: ground() + 1.2, z: e.z, tint: "#ff8a3d", r:.42 }); else if (e.abilitySlow > 0 || e.abilityBlind > 0 || e.abilitySand > 0 || e.abilityLight > 0) vfx.impact({ x: e.x, y: ground() + 1.3, z: e.z, tint: d.tint, r:.34 }); } }
  }
  const max = () => (level("fewer_charges") === 2 ? 1 : 2);
  return {
    set, cast, tick, dispose: () => { vfx.dispose(); overlay.remove(); }, vfx,
    get cd() { return cd; }, get charges() { return charges; }, get heat() { return heat; }, get locked() { return !!lock; }, get lag() { return !!timers.lag; }, get shield() { return !!timers.shield; },
    get why() { return why; },
    get badge() { const a = []; if (level("fewer_charges")) a.push("●".repeat(charges) + "○".repeat(Math.max(0, max() - charges))); if (level("overheat")) a.push(lock ? "HOT" : Math.round(heat) + "%"); return a.join(" "); },
    get regen() { return timers.regen ? 1 - 0.5 * level("energy_hog") / (level("energy_hog") === 2 ? 2 : 1) : 1; },
    get move() { return (timers.buff ? 1.1 : 1) * (timers.slow ? 1 - severity("self_slow", 0.3, 0.45) : 1); },
    get exposed() { return timers.exposed ? 1 + severity("exposed", 0.3, 0.5) : 1; },
    get strike() { return timers.buff ? 1.25 : 1; }
  };
}
