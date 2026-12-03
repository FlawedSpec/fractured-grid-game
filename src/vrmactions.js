/* One-shot combat actions (VRMA) layered over the idle / walk / run mixer.
   attachActions({ THREE, vrm, mixer, loadClip, createVRMAnimationClip, locoActions }) -> controller
   controller.play(name, { hitAt?, dur?, hold?, fade? }) crossfades a one-shot over locomotion; `hitAt` (seconds)
   time-scales the clip so its impact frame lands exactly then (used to sync damage to the swing).
   controller.release(fade) ends a held clip (down). Clip data: Quaternius Universal Animation Library 1 and 2 (CC0). */
export const CLIPS = {
  jab:    { file: "Punch_Jab.vrma",      impact: 0.18, end: 0.50 },
  cross:  { file: "Punch_Cross.vrma",    impact: 0.24, end: 0.60 },
  hook:   { file: "Melee_Hook.vrma",     impact: 0.26, end: 0.47 },
  roll:   { file: "Roll.vrma",           impact: 0,    end: 1.2 },
  hit:    { file: "Hit_Chest.vrma",      impact: 0.1,  end: 0.33 },
  down:   { file: "Death01.vrma",        impact: 0,    end: 2.4 },
  getup:  { file: "LayToIdle.vrma",      impact: 0,    end: 1.5 },
  shield: { file: "Shield_OneShot.vrma", impact: 0.12, end: 0.83 },
  slashA: { file: "Sword_Regular_A.vrma", impact: 0.26, end: 0.43 },
  slashB: { file: "Sword_Regular_B.vrma", impact: 0.24, end: 0.53 },
  slashC: { file: "Sword_Regular_C.vrma", impact: 0.30, end: 0.95 }
};

const gltfCache = new Map();
export function makeClipLoader(loader, base) {
  return (name) => {
    const def = CLIPS[name];
    if (!gltfCache.has(name)) gltfCache.set(name, loader.loadAsync(base + def.file));
    return gltfCache.get(name);
  };
}

export async function attachActions({ THREE, vrm, mixer, loadClip, createVRMAnimationClip, names }) {
  const gltfs = await Promise.all(names.map((n) => loadClip(n)));
  const actions = {};
  names.forEach((n, i) => {
    const clip = createVRMAnimationClip(gltfs[i].userData.vrmAnimations[0], vrm);
    const a = mixer.clipAction(clip);
    a.setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = true;
    actions[n] = { a, clip, meta: CLIPS[n] };
  });
  let layers = []; // { name, a, w, target, life, hold, fadeIn }
  const info = { current: null, weight: 0 };

  function fadeOutAll(rate = 22) { for (const l of layers) { l.target = 0; l.hold = false; l.rate = rate; } }
  function play(name, opts = {}) {
    const def = actions[name];
    if (!def) return 0;
    const { a, meta } = def;
    const start = opts.start ?? 0;
    const end = Math.min(meta.end, def.clip.duration);
    let ts = 1;
    if (opts.hitAt && meta.impact > start) ts = (meta.impact - start) / opts.hitAt;
    else if (opts.dur) ts = (end - start) / opts.dur;
    ts = Math.min(Math.max(ts, 0.5), 4);
    fadeOutAll(opts.crossfade ?? 24);
    layers = layers.filter((l) => l.a !== a);
    a.reset();
    a.time = start;
    a.timeScale = ts;
    a.setEffectiveWeight(0.0001);
    a.paused = false;
    a.play();
    const life = (end - start) / ts;
    layers.push({ name, a, w: 0.0001, target: 1, life, hold: !!opts.hold, rate: opts.fade ?? 24, ts, end });
    info.current = name;
    return life;
  }
  function release(rate = 8) { for (const l of layers) { l.hold = false; l.life = Math.min(l.life, 0); l.target = 0; l.rate = rate; } }
  function clear() { for (const l of layers) l.a.stop(); layers = []; info.current = null; info.weight = 0; }
  function step(delta) {
    let total = 0;
    for (const l of layers) {
      l.life -= delta;
      if (l.a.time >= l.end - 0.001 && !l.hold && l.target === 1) { /* clamped at the final pose: start fading */ l.target = 0; l.rate = 14; }
      if (l.life <= 0 && !l.hold && l.target === 1) { l.target = 0; l.rate = 14; }
      if (l.hold && l.a.time >= l.end - 0.001) l.a.time = l.end; // stay down
      l.w += (l.target - l.w) * (1 - Math.exp(-l.rate * delta));
      if (l.target === 0 && l.w < 0.01) { l.a.stop(); l.dead = true; }
      else { l.a.setEffectiveWeight(Math.max(l.w, 0.0001)); total += l.w; }
    }
    layers = layers.filter((l) => !l.dead);
    if (total > 1) for (const l of layers) l.a.setEffectiveWeight(l.w / total);
    info.weight = Math.min(1, total);
    if (!layers.length) info.current = null;
    return info.weight;
  }
  /* For the sync tests: position of both hands (relative to the hips) with the given clip frozen at time t. */
  function probe(name, times) {
    const def = actions[name];
    const hb = (n) => vrm.humanoid.getNormalizedBoneNode(n);
    const L = hb("leftHand"), R = hb("rightHand"), hips = hb("hips");
    const out = [];
    const v = new THREE.Vector3(), h = new THREE.Vector3();
    clear();
    const saved = [];
    def.a.reset(); def.a.play(); def.a.paused = true; def.a.setEffectiveWeight(1);
    for (const t of times) {
      def.a.time = t; mixer.update(0); vrm.scene.updateMatrixWorld(true);
      hips.getWorldPosition(h);
      const row = [t];
      for (const b of [L, R]) { b.getWorldPosition(v); row.push(v.x - h.x, v.y - h.y, v.z - h.z); }
      out.push(row);
    }
    def.a.stop();
    return out;
  }
  return { play, release, clear, step, probe, info, clips: Object.keys(actions), duration: (n) => actions[n]?.clip.duration ?? 0, meta: (n) => CLIPS[n] };
}
