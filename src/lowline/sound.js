/* Session 44: Lowline sound layer (design 2d), synthesized with WebAudio only (no audio files).
   - low monument hum at The Fracture (0,-7.6): a soft low drone with a faint beating "interference"
     that eases (does not vanish) once Cracked Signal is complete. No meaning is revealed.
   - market clinks at Coil Market (-28,8): occasional soft little clinks.
   - distant scanner pulse at Glasswatch Lane (-40,-28): a slow, soft pulse.
   Each layer fades with the player's distance. Nothing plays before the first user gesture
   (browsers block autoplay). Settings > Sound: On/Off mutes it; the choice is remembered. */
export function createLowlineSound({ world, characterRoot }) {
  const KEY = "fractured-grid-sound";
  let muted = false; try { muted = localStorage.getItem(KEY) === "off"; } catch {}
  let ctx = null, master = null, started = false, gesture = false;
  const st = { started: false, muted, gesture: false, state: "none", hum: 0, clinks: 0, scanner: 0, interference: 1, cracked: false, clinkCount: 0, pulseCount: 0 };
  const nodes = {};
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const fall = (d, near, far) => clamp01(1 - (d - near) / (far - near));

  // settings row (same style as the other settings rows)
  let btn = null;
  const panel = document.querySelector("#hud-settings-panel");
  if (panel) {
    btn = document.createElement("button"); btn.className = "settings-row"; btn.id = "sound-toggle"; btn.type = "button";
    btn.setAttribute("aria-label", "Toggle sound");
    const label = () => { btn.textContent = muted ? "Sound: Off" : "Sound: On"; btn.setAttribute("aria-pressed", muted ? "false" : "true"); };
    label();
    btn.addEventListener("click", () => { muted = !muted; try { localStorage.setItem(KEY, muted ? "off" : "on"); } catch {} label(); unlock(); });
    panel.insertBefore(btn, panel.querySelector("#hud-difficulty") || null);
  }

  function noiseBuffer(c, secs) {
    const b = c.createBuffer(1, Math.floor(c.sampleRate * secs), c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  function build() {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 5200;
    master.connect(lp); lp.connect(ctx.destination);
    // --- monument hum ---
    const humG = ctx.createGain(); humG.gain.value = 0; humG.connect(master);
    const humLp = ctx.createBiquadFilter(); humLp.type = "lowpass"; humLp.frequency.value = 260; humLp.Q.value = 0.8; humLp.connect(humG);
    const mk = (type, f, g) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; const gg = ctx.createGain(); gg.gain.value = g; o.connect(gg); gg.connect(humLp); o.start(); return o; };
    mk("sine", 55, 0.9); mk("sine", 110, 0.28); mk("triangle", 82.5, 0.08);
    // interference: a detuned pair beating against the fundamental, plus a slow filtered hiss
    const intG = ctx.createGain(); intG.gain.value = 0.55; intG.connect(humLp);
    const mkI = (f, g) => { const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = f; const gg = ctx.createGain(); gg.gain.value = g; o.connect(gg); gg.connect(intG); o.start(); };
    mkI(56.3, 0.5); mkI(165.9, 0.12);
    const hiss = ctx.createBufferSource(); hiss.buffer = noiseBuffer(ctx, 3); hiss.loop = true;
    const hissBp = ctx.createBiquadFilter(); hissBp.type = "bandpass"; hissBp.frequency.value = 900; hissBp.Q.value = 2.5;
    const hissG = ctx.createGain(); hissG.gain.value = 0.05;
    hiss.connect(hissBp); hissBp.connect(hissG); hissG.connect(intG); hiss.start();
    // slow breathing of the hum
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.11; const lfoG = ctx.createGain(); lfoG.gain.value = 0.18;
    const humBase = ctx.createGain(); humBase.gain.value = 1; lfo.connect(lfoG);
    nodes.humG = humG; nodes.intG = intG; nodes.humBreath = ctx.createGain(); nodes.humBreath.gain.value = 1;
    lfo.start();
    // --- market clinks bus ---
    const mktG = ctx.createGain(); mktG.gain.value = 0; mktG.connect(master); nodes.mktG = mktG;
    // --- scanner pulse bus ---
    const scnG = ctx.createGain(); scnG.gain.value = 0; scnG.connect(master); nodes.scnG = scnG;
    started = true; st.started = true;
    return true;
  }
  function clink() {
    if (!ctx) return; const t = ctx.currentTime;
    const f = 1700 + Math.random() * 1500;
    for (const [mul, g, dur] of [[1, 0.5, 0.16], [2.76, 0.22, 0.09], [5.4, 0.08, 0.05]]) {
      const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = f * mul;
      const gg = ctx.createGain(); gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(g, t + 0.004); gg.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      o.connect(gg); gg.connect(nodes.mktG); o.start(t); o.stop(t + dur + 0.02);
    }
    st.clinkCount++;
  }
  function pulse() {
    if (!ctx) return; const t = ctx.currentTime, dur = 0.55;
    const o = ctx.createOscillator(); o.type = "sine"; o.frequency.setValueAtTime(640, t); o.frequency.exponentialRampToValueAtTime(430, t + dur);
    const gg = ctx.createGain(); gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(0.5, t + 0.06); gg.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(gg); gg.connect(nodes.scnG); o.start(t); o.stop(t + dur + 0.02);
    st.pulseCount++;
  }
  function unlock() {
    gesture = true; st.gesture = true;
    if (!started && !build()) return;
    if (ctx && ctx.state !== "running") ctx.resume().catch(() => {});
  }
  const onGesture = () => unlock();
  for (const ev of ["pointerdown", "touchend", "keydown", "click"]) window.addEventListener(ev, onGesture, { passive: true, capture: true });

  let nextClink = 1.5, nextPulse = 2.0, clock = 0, intNow = 1;
  function doneList() { try { return window.__quests?.getState?.().done || []; } catch { return []; } }
  function update(dt) {
    const active = !!world.isActive?.() && !world.room;
    if (!started) { st.state = "waiting-gesture"; return; }
    const px = characterRoot.position.x, pz = characterRoot.position.z;
    const dM = Math.hypot(px - 0, pz + 7.6), dC = Math.hypot(px + 28, pz - 8), dG = Math.hypot(px + 40, pz + 28);
    const hum = 0.05 * (0.35 + 0.65 * fall(dM, 6, 48));
    const mkt = 0.07 * fall(dC, 5, 34);
    const scn = 0.05 * (0.25 + 0.75 * fall(dG, 6, 60));
    const cracked = doneList().includes("cracked_signal");
    const intTarget = cracked ? 0.18 : 1;
    intNow += (intTarget - intNow) * (1 - Math.exp(-0.8 * dt));
    const on = active && !muted && ctx.state === "running";
    const tc = ctx.currentTime;
    master.gain.setTargetAtTime(on ? 1 : 0, tc, 0.4);
    nodes.humG.gain.setTargetAtTime(hum, tc, 0.5);
    nodes.mktG.gain.setTargetAtTime(mkt, tc, 0.4);
    nodes.scnG.gain.setTargetAtTime(scn, tc, 0.5);
    nodes.intG.gain.setTargetAtTime(0.55 * intNow, tc, 0.8);
    if (on) {
      clock += dt;
      nextClink -= dt; if (nextClink <= 0) { if (mkt > 0.004) clink(); nextClink = 0.7 + Math.random() * 1.9; }
      nextPulse -= dt; if (nextPulse <= 0) { pulse(); nextPulse = cracked ? 4.2 : 3.4; }
    }
    Object.assign(st, { started, muted, gesture, state: ctx.state, hum: +hum.toFixed(4), clinks: +mkt.toFixed(4), scanner: +scn.toFixed(4), interference: +intNow.toFixed(3), cracked, on, dM: +dM.toFixed(1), dC: +dC.toFixed(1), dG: +dG.toFixed(1) });
   
  }
 
  return { update };
}
