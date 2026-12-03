/* Kaizen (Glitch Ronin): blade combo + Glitch Step. Registers the "kaizen" power with combat.js.
   Lore (flawedspec.com Founding Characters): "Glitch Step briefly scrambles nearby sensors and leaves a false digital trail.
   Her pulse blade can interrupt exposed Dominion circuits at close range." Limits: gear overheats after repeated bursts;
   glitches cannot carry her through solid walls. So: the step stops at walls, a decoy trail pulls enemy aim for 2 s,
   nearby drones' sensors are scrambled (stunned), the arrival cut hits enemies at close range, and it costs a lot of energy. */
import { registerPower, POWER_KINDS } from "./combat.js";

POWER_KINDS.glitchStep = (ctx, def) => {
  const { THREE } = ctx;
  const p0 = ctx.playerPos(), f = ctx.facing();
  let d = 0;
  for (let s = 0.4; s <= def.distance + 1e-6; s += 0.4) { if (ctx.collides(p0.x + f.x * s, p0.z + f.z * s)) break; d = s; }
  const grp = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: def.colors.main, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.9, 4, 10), mat); body.position.y = 0.95; grp.add(body);
  const strips = [];
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.9 + Math.random() * 0.5, 0.07, 0.07), new THREE.MeshBasicMaterial({ color: i % 2 ? def.colors.accent : def.colors.main, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.set(0, 0.25 + i * 0.35, 0); grp.add(m); strips.push(m);
  }
  grp.position.set(p0.x, 0, p0.z);
  grp.rotation.y = Math.atan2(f.x, f.z);
  ctx.scene.add(grp);
  ctx.decoy(p0.x, p0.z, def.decoy);
  ctx.stunNear(p0, def.radius, def.stun);
  ctx.shockwave(p0, def.radius, def.colors.main);
  ctx.spark({ x: p0.x, y: 1, z: p0.z }, def.colors.main, 10, 4);
  if (d > 0) ctx.move(f.x * d, f.z * d);
  const dest = ctx.playerPos();
  ctx.shockwave(dest, def.hitRadius + 0.6, def.colors.accent);
  ctx.eachEnemy((e) => { if (Math.hypot(e.x - dest.x, e.z - dest.z) < def.hitRadius) ctx.hurt(e, def.damage, dest, 6, 0.8); });
  ctx.cameraKick(0.2);
  let t = 0;
  return {
    blocks: false,
    update(dt) {
      t += dt;
      const k = Math.min(1, t / 1.3);
      mat.opacity = 0.55 * (1 - k);
      strips.forEach((m, i) => { m.material.opacity = 0.9 * (1 - k); m.position.x = (Math.random() - 0.5) * 0.25 * (1 - k); m.scale.x = 1 + Math.sin(t * 30 + i) * 0.2; });
      body.scale.set(1 + k * 0.25, 1, 1 + k * 0.25);
      return t >= 1.3;
    },
    cancel() { t = 9; },
    dispose() { ctx.scene.remove(grp); grp.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
  };
};

registerPower("kaizen", {
  id: "glitchStep", name: "Glitch Step", label: "Glitch", icon: "glitch", key: "q",
  cost: 38, cooldown: 5.5, kind: "glitchStep", distance: 4.6, radius: 3.8, stun: 2.4, decoy: 2.2, hitRadius: 2.0, damage: 20,
  colors: { main: "#19e6ff", accent: "#ffd166" },
  companion: { name: "Kage", color: "#8fa3ff" },
  combo: [
    { name: "Rising Cut", anim: "slashA", dur: 0.3, hitAt: 0.15, damage: 14, range: 2.5, arc: 2.3, knock: 4.5, lunge: 0.9, shape: "arc", flip: 1 },
    { name: "Return Slash", anim: "slashB", dur: 0.34, hitAt: 0.14, damage: 14, range: 2.6, arc: 2.6, knock: 5, lunge: 0.9, shape: "arc", flip: -1 },
    { name: "Broken Blade", anim: "slashC", dur: 0.75, hitAt: 0.22, damage: 24, range: 2.8, arc: Math.PI * 2, knock: 9, lunge: 0.4, shape: "ring", flip: 1 }
  ],
  anim: { dodge: "roll", power: "slashA", powerDur: 0.3, hit: "hit", down: "down", getup: "getup" }
});
