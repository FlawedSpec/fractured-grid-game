/* Session 39 (Big Overhaul #3): Playable Cel-Shaded Resonance Shrines
   - Two shrines: Relay Resonance Shrine (Relay Galleries: 61.5, -3.5) and Transit Resonance Shrine (Transit Court: 29.5, 55.2).
   - Built with Builder/Frame static merging so BOTH shrines combined use <= 6 WebGL draw calls total (zero lights, zero textures).
   - Interacting (walk near & press E or tap prompt) triggers a cel-shaded resonance burst, unlocks A2/A3, and grants Cost Mastery I / II (~20% cost/cooldown reduction each).
   - Also handles locked A2/A3 HUD tap guidance (toast + temporary waypoint & minimap guide target). */
import { Builder, Frame } from "./lowline/geo.js";

export const SHRINES = [
  {
    id: "relay_shrine",
    name: "Relay Resonance Shrine",
    shortName: "Relay Shrine",
    district: "Relay Galleries",
    slot: 2,
    x: 61.5,
    z: -3.5,
    color: "#ffb84d",
    accent: "#35e3ff",
    masteryLabel: "Cost Mastery I (-20% Cost)",
    lockedHint: "Train at the Relay Galleries Shrine to unlock A2"
  },
  {
    id: "transit_shrine",
    name: "Transit Resonance Shrine",
    shortName: "Transit Shrine",
    district: "Transit Court",
    slot: 3,
    x: 29.5,
    z: 55.2,
    color: "#34e89e",
    accent: "#62eaff",
    masteryLabel: "Cost Mastery II (-36% Cost)",
    lockedHint: "Train at the Transit Court Shrine to unlock A3"
  }
];

function toast(kicker, msg, accent = "#ffb84d") {
  const n = document.createElement("div");
  n.className = "fg-hud fg-toast big fg-shrine-toast";
  n.style.cssText = `position:fixed;top:20%;left:50%;transform:translateX(-50%);z-index:42;text-align:center;max-width:min(88vw,420px);border-color:${accent};box-shadow:0 10px 30px rgba(0,0,0,.45),0 0 18px ${accent}44;pointer-events:none`;
  n.innerHTML = `<span class="k" style="color:${accent}">${kicker}</span><span class="m">${msg}</span>`;
  document.body.append(n);
  setTimeout(() => n.remove(), 4600);
}

export function createShrines({ THREE, scene, world, characterRoot, toonGradient, abilities, onAttuned }) {
  const root = new THREE.Group();
  root.name = "resonance-shrines";
  scene.add(root);

  const owned = [];
  const own = (o) => { owned.push(o); return o; };

  // Materials: 1 shared toon stone/slate, 1 relay amber glow, 1 transit emerald glow (3 static draw calls!)
  const stoneMat = own(new THREE.MeshToonMaterial({ color: "#393352", gradientMap: toonGradient || null }));
  const relayGlowMat = own(new THREE.MeshBasicMaterial({ color: "#ffb84d" }));
  const transitGlowMat = own(new THREE.MeshBasicMaterial({ color: "#34e89e" }));

  const b = new Builder(THREE);

  function addShrineStatic(s, glowKey) {
    const f = new Frame(s.x, s.z, 0, 0);
    // Two-tier stepped octagonal-feel shrine dais
    b.cyl(f, 0, 0, 2.35, 2.15, 0.0, 0.22, "stone", 8, true);
    b.cyl(f, 0, 0, 1.55, 1.42, 0.22, 0.42, "stone", 8, true);
    // Glowing inlay trim rings around both steps
    b.cyl(f, 0, 0, 2.4, 2.4, 0.14, 0.21, glowKey, 8, false);
    b.cyl(f, 0, 0, 1.58, 1.58, 0.35, 0.43, glowKey, 8, false);
    // Central pedestal plinth
    b.cyl(f, 0, 0, 0.56, 0.42, 0.42, 1.05, "stone", 6, true);
    b.cyl(f, 0, 0, 0.46, 0.46, 0.96, 1.06, glowKey, 6, false);

    // Sculpted Zelda / Where Winds Meet spirit-arch frame behind dais (two tapered pillars + curved swept top lintel)
    for (const sx of [-1.45, 1.45]) {
      b.box(f, sx - 0.2, sx + 0.2, 0.2, 3.65, -0.95, -0.55, "stone");
      b.box(f, sx - 0.24, sx + 0.24, 0.45, 3.35, -0.82, -0.68, glowKey);
      // Pillar base lantern cap
      b.box(f, sx - 0.28, sx + 0.28, 3.65, 3.85, -1.05, -0.45, "stone");
    }
    // Lower tie-beam
    b.box(f, -1.85, 1.85, 3.12, 3.32, -0.9, -0.6, "stone");
    b.box(f, -1.75, 1.75, 3.18, 3.26, -0.94, -0.56, glowKey);
    // Sweeping anime torii/spirit crown lintel with upturned wing tips
    b.box(f, -2.25, 2.25, 3.72, 3.98, -1.05, -0.45, "stone");
    b.box(f, -2.55, -2.05, 3.86, 4.16, -1.02, -0.48, "stone");
    b.box(f, 2.05, 2.55, 3.86, 4.16, -1.02, -0.48, "stone");
    b.box(f, -2.42, 2.42, 3.98, 4.08, -1.08, -0.42, glowKey);
    // Central spirit crest tablet
    b.box(f, -0.35, 0.35, 3.32, 3.78, -0.92, -0.58, glowKey);
  }

  addShrineStatic(SHRINES[0], "relayGlow");
  addShrineStatic(SHRINES[1], "transitGlow");

  const staticMeshes = b.build({ stone: stoneMat, relayGlow: relayGlowMat, transitGlow: transitGlowMat }, root);
  for (const m of staticMeshes) own(m.geometry);

  // 2 draw calls for the two floating rotating octahedral sigil crystals
  const crystalGeo = own(new THREE.OctahedronGeometry(0.46, 0));
  const crystals = SHRINES.map((s) => {
    const mat = own(new THREE.MeshBasicMaterial({ color: s.color }));
    const m = new THREE.Mesh(crystalGeo, mat);
    m.position.set(s.x, 1.85, s.z);
    m.scale.set(0.85, 1.35, 0.85);
    root.add(m);
    return { shrine: s, mesh: m, mat };
  });

  // 1 shared cel-shaded resonance burst ring (hidden unless bursting!)
  const burstGeo = own(new THREE.RingGeometry(0.55, 0.95, 24));
  burstGeo.rotateX(-Math.PI / 2);
  const burstMat = own(new THREE.MeshBasicMaterial({ color: "#ffb84d", transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
  const burstMesh = new THREE.Mesh(burstGeo, burstMat);
  burstMesh.visible = false;
  root.add(burstMesh);
  let burst = null; // { t, dur, x, z }

  // Interact prompt UI (clean pill above touch cluster, matches travel/quest style)
  const style = document.createElement("style");
  style.textContent = `
#fg-shrine-prompt{position:fixed;left:50%;bottom:max(88px,env(safe-area-inset-bottom,16px) + 74px);transform:translateX(-50%);z-index:24;display:none;align-items:center;gap:8px;padding:9px 16px;border-radius:999px;background:rgba(14,10,28,0.88);border:1.5px solid #ffb84d;color:#fff7e6;font:700 13px var(--fg-sans,sans-serif);letter-spacing:.03em;box-shadow:0 8px 24px rgba(0,0,0,0.45),0 0 16px rgba(255,184,77,0.35);cursor:pointer;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
#fg-shrine-prompt.on{display:inline-flex}
#fg-shrine-prompt kbd{padding:2px 6px;border-radius:6px;background:rgba(255,255,255,0.16);font:700 11px monospace;color:#fff}
@media(pointer:coarse){#fg-shrine-prompt kbd{display:none}#fg-shrine-prompt{bottom:max(146px,env(safe-area-inset-bottom,16px) + 132px);font-size:12.5px;padding:9px 14px}}
body.story-busy #fg-shrine-prompt{display:none!important}
`;
  document.head.appendChild(style);

  const promptBtn = document.createElement("button");
  promptBtn.id = "fg-shrine-prompt";
  promptBtn.type = "button";
  document.body.appendChild(promptBtn);

  let nearShrine = null;
  let guideTarget = null; // { id, x, z, color, until }

  function isAttuned(id) {
    return !!(abilities.getState().shrines || []).includes(id);
  }

  function triggerBurst(shrine) {
    burst = { t: 0, dur: 1.15, x: shrine.x, z: shrine.z };
    burstMat.color.set(shrine.color);
    burstMat.opacity = 0.95;
    burstMesh.position.set(shrine.x, 0.45, shrine.z);
    burstMesh.scale.setScalar(1);
    burstMesh.visible = true;
  }

  function attune(shrineOrId) {
    const shrine = typeof shrineOrId === "string" ? SHRINES.find(s => s.id === shrineOrId) : shrineOrId;
    if (!shrine) return { ok: false, reason: "not_found" };
    const res = abilities.attuneShrine(shrine.id);
    if (!res.ok) return res;
    triggerBurst(shrine);
    if (guideTarget && guideTarget.id === shrine.id) guideTarget = null;
    if (typeof onAttuned === "function") onAttuned(shrine, res);
    const slotTag = "A" + shrine.slot;
    const masteryRoman = res.mastery >= 2 ? "Cost Mastery II" : "Cost Mastery I";
    if (res.already) {
      toast(shrine.name.toUpperCase(), `${slotTag} (${res.ability?.name || slotTag}) & ${masteryRoman} active`, shrine.color);
    } else {
      toast("RESONANCE ATTUNED", `${slotTag} Unlocked: ${res.ability?.name || slotTag} · ${masteryRoman} (-20% Cost)`, shrine.color);
    }
    return res;
  }

  function guideToSlot(slotNum) {
    const shrine = SHRINES.find(s => s.slot === slotNum);
    if (!shrine) return false;
    guideTarget = { id: shrine.id, x: shrine.x, z: shrine.z, color: shrine.color, until: performance.now() + 30000 };
    toast("RESONANCE SHRINE", shrine.lockedHint, shrine.color);
    return true;
  }

  function getGuideTarget() {
    if (!guideTarget) return null;
    if (performance.now() > guideTarget.until || isAttuned(guideTarget.id)) {
      guideTarget = null;
      return null;
    }
    return guideTarget;
  }

  promptBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (nearShrine) attune(nearShrine);
  });

  const onKey = (e) => {
    if (e.repeat || !nearShrine || !world.isActive?.() || world.room) return;
    if (document.body.classList.contains("story-busy")) return;
    if (e.target?.matches?.("input, textarea, select, [contenteditable='true']")) return;
    if (e.key.toLowerCase() === "e") {
      e.preventDefault();
      attune(nearShrine);
    }
  };
  window.addEventListener("keydown", onKey);

  let lastPromptKey = "";

  function update(dt, time) {
    const out = !!(world.isActive?.() && !world.room);
    root.visible = out;
    if (!out) {
      if (nearShrine) { nearShrine = null; promptBtn.classList.remove("on"); lastPromptKey = ""; }
      return;
    }

    // Animate floating sigil crystals (faster + brighter when attuned)
    for (let i = 0; i < crystals.length; i++) {
      const c = crystals[i];
      const att = isAttuned(c.shrine.id);
      c.mesh.rotation.y = time * (att ? 1.8 : 0.95) + i * 1.4;
      c.mesh.position.y = 1.88 + Math.sin(time * 2.4 + i * 1.7) * 0.14;
      c.mat.color.set(att ? c.shrine.accent : c.shrine.color);
    }

    // Animate cel-shaded resonance burst ring
    if (burst) {
      burst.t += dt;
      const u = Math.min(1, burst.t / burst.dur);
      burstMesh.scale.setScalar(1 + u * 8.5);
      burstMesh.position.y = 0.45 + u * 1.8;
      burstMat.opacity = (1 - u) * 0.95;
      if (u >= 1) { burst = null; burstMesh.visible = false; }
    }

    // Proximity prompt check
    const p = characterRoot.position;
    let found = null;
    for (const s of SHRINES) {
      if (Math.hypot(p.x - s.x, p.z - s.z) <= 3.8) { found = s; break; }
    }
    nearShrine = found;
    if (found) {
      const att = isAttuned(found.id);
      const key = found.id + ":" + (att ? 1 : 0);
      if (key !== lastPromptKey) {
        lastPromptKey = key;
        promptBtn.style.borderColor = found.color;
        promptBtn.innerHTML = att
          ? `<kbd>E</kbd><span>${found.shortName} · Attuned ✓</span>`
          : `<kbd>E</kbd><span>Attune ${found.shortName} (Unlock A${found.slot})</span>`;
      }
      promptBtn.classList.add("on");
    } else if (lastPromptKey) {
      lastPromptKey = "";
      promptBtn.classList.remove("on");
    }
  }

  function dispose() {
    window.removeEventListener("keydown", onKey);
    promptBtn.remove();
    style.remove();
    scene.remove(root);
    for (const o of owned) o.dispose?.();
  }

  const api = {
    list: () => SHRINES.map(s => ({ ...s, attuned: isAttuned(s.id) })),
    isAttuned,
    attune,
    guideToSlot,
    getGuideTarget,
    update,
    dispose
  };
  window.__shrines = api;
  return api;
}
