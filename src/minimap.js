/* Session 36: Live Anime HUD Minimap / Navigation Radar.
   - Pure 2D <canvas> DOM overlay (ZERO WebGL draw calls, zero phone perf impact).
   - Shows color-coded district footprints, street network, player position + facing arrow,
     Transit Gates (cyan), Enterable Buildings (gold), Story NPCs (violet), and Active Quest Objective.
   - Responsive: neat top-right on desktop; compact tap-to-expand corner radar on phone so it never
     overlaps touch controls or fails phonevis28. */
import { PATHS, LANDMARKS } from "./lowline/layout.js";
import { PLACES } from "./travel.js";

const ENTER_DOORS = [
  { id: "shelter", name: "Shelter", x: 12, z: 34.5 },
  { id: "safehouse", name: "Safehouse", x: -5, z: -22 },
  { id: "tea", name: "Tea House", x: -16, z: 13 },
  { id: "relay", name: "Relay Annex", x: 60, z: -8 },
  { id: "transit", name: "Transit Annex", x: 30, z: 50 },
];

const DISTRICT_ZONES = [
  { id: "plaza", name: "Neon Plaza", x: 0, z: 0, r: 16, fill: "rgba(53,227,255,0.16)", stroke: "#35e3ff", label: "PLAZA" },
  { id: "market", name: "Coil Market", x: -28, z: 8, r: 11, fill: "rgba(255,82,184,0.17)", stroke: "#ff52b8", label: "MARKET" },
  { id: "relay", name: "Relay Galleries", x: 60, z: -4, r: 11, fill: "rgba(255,184,77,0.20)", stroke: "#ffb84d", label: "RELAY" },
  { id: "transit", name: "Transit Court", x: 30, z: 54, r: 11, fill: "rgba(52,232,158,0.20)", stroke: "#34e89e", label: "TRANSIT" },
  { id: "lantern", name: "Lantern Court", x: 24, z: 29, r: 9, fill: "rgba(255,190,110,0.16)", stroke: "rgba(255,201,120,0.6)", label: "LANTERN" },
  { id: "skyrail", name: "Skyrail Steps", x: 37, z: -23, r: 8, fill: "rgba(91,224,204,0.14)", stroke: "rgba(91,224,204,0.6)", label: "SKYRAIL" },
  /* Session 41: Memory Wall and Glasswatch Lane labelled on the minimap */
  { id: "wall", name: "Memory Wall", x: -15, z: -25, r: 7, fill: "rgba(200,180,255,0.14)", stroke: "rgba(214,200,255,0.6)", label: "MEMORY" },
  { id: "glasswatch", name: "Glasswatch Lane", x: -40, z: -28, r: 8, fill: "rgba(230,236,255,0.10)", stroke: "rgba(230,236,255,0.55)", label: "GLASSWATCH" },
];

export function createMinimap({ world, characterRoot, camera, quests, combat, shrines }) {
  const style = document.createElement("style");
  style.textContent = `
#fg-minimap{position:fixed;right:max(14px,env(safe-area-inset-right));top:144px;z-index:18;width:162px;display:none;flex-direction:column;align-items:stretch;gap:4px;padding:6px;border-radius:14px;background:rgba(13,9,24,0.78);border:1px solid rgba(72,232,236,0.48);box-shadow:0 8px 26px rgba(0,0,0,0.42),inset 0 0 14px rgba(72,232,236,0.1);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);pointer-events:auto;user-select:none;transition:width .18s ease}
#fg-minimap.on{display:flex}
#fg-minimap canvas{width:100%;aspect-ratio:1/1;border-radius:9px;display:block;background:radial-gradient(circle at 50% 50%,rgba(34,24,58,0.92),rgba(13,9,24,0.96))}
#fg-minimap .mm-bar{display:flex;align-items:center;justify-content:space-between;gap:4px;padding:0 2px;font-family:var(--fg-sans,sans-serif)}
#fg-minimap .mm-loc{font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#d6f9ff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#fg-minimap .mm-n{font-size:9px;font-weight:700;color:#48e8ec;opacity:.85;flex:0 0 auto}
#fg-minimap .mm-leg{display:flex;justify-content:space-between;gap:3px;padding:2px 2px 0;border-top:1px solid rgba(255,255,255,0.09);font:600 9px var(--fg-sans,sans-serif);color:rgba(232,226,248,0.82)}
#fg-minimap .mm-leg span{display:inline-flex;align-items:center;gap:3px;white-space:nowrap}
#fg-minimap .mm-leg i{display:inline-block;width:6px;height:6px;border-radius:50%}
#fg-minimap .mm-leg i.g{background:#35e3ff;border-radius:1px;transform:rotate(45deg)}
#fg-minimap .mm-leg i.d{background:#ffd166;border-radius:1px}
#fg-minimap .mm-leg i.n{background:#c57bff}
#fg-minimap .mm-leg i.q{background:#ffffff;box-shadow:0 0 5px #35e3ff;transform:rotate(45deg);border-radius:1px}
@media(max-width:699px),(pointer:coarse){
  #fg-minimap{top:calc(max(10px,env(safe-area-inset-top)) + 122px);right:max(10px,env(safe-area-inset-right));width:78px;padding:3px;border-radius:11px;cursor:pointer}
  #fg-minimap .mm-leg{display:none}
  #fg-minimap .mm-loc{font-size:8.5px;letter-spacing:.05em}
  #fg-minimap .mm-n{display:none}
  #fg-minimap.expanded{width:162px;padding:6px;z-index:26}
  #fg-minimap.expanded .mm-leg{display:flex}
  #fg-minimap.expanded .mm-loc{font-size:10px}
}
@media(max-height:500px){
  #fg-minimap{top:126px;width:70px;padding:3px}
  #fg-minimap .mm-loc{font-size:7.5px}
  #fg-minimap.expanded{width:144px}
}
body.story-busy #fg-minimap,
body:has(.fg-journal:not([hidden])) #fg-minimap,
body:has(#fg-travel-menu) #fg-minimap{display:none!important}
`;
  document.head.appendChild(style);

  const el = document.createElement("aside");
  el.id = "fg-minimap";
  el.setAttribute("aria-label", "Navigation minimap");
  el.innerHTML = `<canvas width="240" height="240"></canvas><div class="mm-bar"><span class="mm-loc">Neon Plaza</span><span class="mm-n">N</span></div><div class="mm-leg"><span><i class="g"></i>Gate</span><span><i class="d"></i>Door</span><span><i class="n"></i>NPC</span><span><i class="q"></i>Goal</span></div>`;
  document.body.appendChild(el);

  const canvas = el.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const locEl = el.querySelector(".mm-loc");

  // Tap to expand/collapse on phone
  el.addEventListener("click", (e) => {
    e.stopPropagation();
    el.classList.toggle("expanded");
  });

  // World bounds covering all streets & districts (-48..72 in x, -58..64 in z)
  const CX = 12, CZ = 4, SPAN = 128; // full map view centered cleanly over the Grid
  function toCanvas(wx, wz, W) {
    return [((wx - CX) / SPAN + 0.5) * W, ((wz - CZ) / SPAN + 0.5) * W];
  }

  function detectDistrict(px, pz) {
    if (Math.hypot(px - 60, pz + 4) < 15) return "Relay Galleries";
    if (Math.hypot(px - 30, pz - 54) < 15) return "Transit Court";
    if (Math.hypot(px + 28, pz - 8) < 14) return "Coil Market";
    if (Math.hypot(px - 12, pz - 35) < 9) return "Shelter";
    if (Math.hypot(px - 24, pz - 29) < 14) return "Lantern Court";
    if (Math.hypot(px - 37, pz + 23) < 12) return "Skyrail Steps";
    if (Math.hypot(px + 15, pz + 25) < 11) return "Memory Wall";
    if (Math.hypot(px + 40, pz + 28) < 12) return "Glasswatch Lane";
    return "Neon Plaza";
  }

  let npcCache = [], npcAt = 0;
  function getNpcs() {
    const now = performance.now();
    if (now - npcAt > 1200) {
      npcAt = now;
      try { npcCache = world.story?.npcPositions?.() || []; } catch { npcCache = []; }
    }
    return npcCache;
  }

  function activeGoal() {
    const st = quests?.getState?.();
    const a = st?.active;
    const obj = a && st.accepted?.[a.id]?.objective;
    if (!obj) return null;
    const p = characterRoot.position;
    const near = (list) => list.reduce((b, q) => !b || Math.hypot(q.x - p.x, q.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? q : b, null);
    if (["goto", "stealth", "escape", "cast"].includes(obj.type) && Number.isFinite(obj.x)) return { x: obj.x, z: obj.z };
    if (obj.type === "collect") {
      const left = st.accepted?.[a.id]?.collectLeft;
      if (left?.length) { const q = near(obj.ordered ? left.slice(0, 1) : left); return { x: q.x, z: q.z }; }
    }
    if (obj.type === "talk") {
      const n = getNpcs().find(n => n.id === obj.npc);
      if (n) return { x: n.x, z: n.z };
    }
    if (obj.type === "defeat" || obj.type === "defend") {
      const live = (combat?.getState?.()?.enemies || []).filter(e => e.state !== "dying");
      if (live.length) { const e = near(live); return { x: e.x, z: e.z }; }
      if (obj.spawn && Number.isFinite(obj.spawn.x)) return { x: obj.spawn.x, z: obj.spawn.z };
    }
    return null;
  }

  let shown = false, lastLoc = "", acc = 0, pulseT = 0;

  function draw(px, pz) {
    const W = canvas.width;
    ctx.clearRect(0, 0, W, W);

    // Subtle radar grid
    ctx.strokeStyle = "rgba(130,110,180,0.14)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const p = (W / 4) * i;
      ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, W); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(W, p); ctx.stroke();
    }

    // Color-coded district zones
    for (const z of DISTRICT_ZONES) {
      const [cx, cy] = toCanvas(z.x, z.z, W);
      const r = (z.r / SPAN) * W;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = z.fill;
      ctx.fill();
      ctx.strokeStyle = z.stroke;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Street network
    ctx.strokeStyle = "rgba(218,210,255,0.34)";
    ctx.lineWidth = 3.5;
    ctx.lineCap = "round";
    for (const [a, b] of PATHS) {
      const [x0, y0] = toCanvas(a[0], a[1], W);
      const [x1, y1] = toCanvas(b[0], b[1], W);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }

    // District labels
    ctx.font = "bold 11px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const z of DISTRICT_ZONES) {
      if (!z.label) continue;
      const [cx, cy] = toCanvas(z.x, z.z, W);
      ctx.fillStyle = z.stroke;
      ctx.fillText(z.label, cx, cy - (z.r / SPAN) * W - 6);
    }

    // Enterable buildings (gold squares)
    for (const d of ENTER_DOORS) {
      const [dx, dy] = toCanvas(d.x, d.z, W);
      ctx.fillStyle = "#ffd166";
      ctx.fillRect(dx - 3.5, dy - 3.5, 7, 7);
      ctx.strokeStyle = "#140e24";
      ctx.lineWidth = 1.2;
      ctx.strokeRect(dx - 3.5, dy - 3.5, 7, 7);
    }

    // Transit Gates (cyan diamonds)
    for (const p of PLACES) {
      const [gx, gy] = toCanvas(p.gate[0], p.gate[1], W);
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = "#35e3ff";
      ctx.fillRect(-4, -4, 8, 8);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-4, -4, 8, 8);
      ctx.restore();
    }

    // Resonance Shrines (glowing gold/emerald double-diamonds, dimmed + check when attuned)
    const shrineList = shrines?.list?.() || [];
    const guided = shrines?.getGuideTarget?.();
    for (const s of shrineList) {
      const [sx, sy] = toCanvas(s.x, s.z, W);
      ctx.save();
      ctx.translate(sx, sy);
      if (guided && guided.id === s.id) {
        const pulse = 1 + Math.sin(pulseT * 6) * 0.28;
        ctx.beginPath();
        ctx.arc(0, 0, 10 * pulse, 0, Math.PI * 2);
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = s.attuned ? "rgba(255,255,255,0.28)" : s.color;
      ctx.shadowColor = s.color;
      ctx.shadowBlur = s.attuned ? 2 : 9;
      ctx.fillRect(-5, -5, 10, 10);
      ctx.strokeStyle = s.attuned ? s.color : "#ffffff";
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-5, -5, 10, 10);
      ctx.restore();
      if (s.attuned) {
        ctx.save();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(sx - 3, sy);
        ctx.lineTo(sx - 0.5, sy + 2.5);
        ctx.lineTo(sx + 3.5, sy - 2.5);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Story NPCs (violet dots)
    for (const n of getNpcs()) {
      const [nx, ny] = toCanvas(n.x, n.z, W);
      ctx.beginPath();
      ctx.arc(nx, ny, 3.0, 0, Math.PI * 2);
      ctx.fillStyle = "#c57bff";
      ctx.fill();
    }

    // Active Quest Objective (pulsing cyan/white diamond)
    const goal = activeGoal();
    if (goal) {
      const [qx, qy] = toCanvas(goal.x, goal.z, W);
      const pulse = 1 + Math.sin(pulseT * 5) * 0.25;
      ctx.save();
      ctx.translate(qx, qy);
      ctx.beginPath();
      ctx.arc(0, 0, 8 * pulse, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(72,232,236,0.65)";
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(-4.5, -4.5, 9, 9);
      ctx.restore();
    }

    // Player position + facing arrow
    const [ux, uy] = toCanvas(px, pz, W);
    // Compute facing angle in XZ plane (north = -z -> up on canvas = -y)
    let yaw = characterRoot.rotation.y;
    if (camera) {
      const fx = px - camera.position.x, fz = pz - camera.position.z;
      if (Math.hypot(fx, fz) > 0.1) yaw = Math.atan2(fx, fz);
    }
    ctx.save();
    ctx.translate(ux, uy);
    // Canvas angle: 0 points up (-z), +PI/2 points right (+x)
    const canvasAng = Math.atan2(Math.sin(yaw), -Math.cos(yaw));
    ctx.rotate(canvasAng);
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = "#35e3ff";
    ctx.shadowBlur = 8;
    ctx.fill();
    ctx.strokeStyle = "#160e26";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  function update(dt) {
    const out = !!(world.isActive?.() && !world.room);
    if (!out) {
      if (shown) { el.classList.remove("on"); shown = false; }
      return;
    }
    if (!shown) { el.classList.add("on"); shown = true; }
    pulseT += dt;
    acc += dt;
    if (acc < 0.08) return; // ~12 Hz redraw is ultra smooth and near-zero CPU
    acc = 0;

    const p = characterRoot.position;
    const loc = detectDistrict(p.x, p.z);
    if (loc !== lastLoc) { locEl.textContent = loc; lastLoc = loc; }
    draw(p.x, p.z);
  }

  const api = { update, element: el, district: () => lastLoc };
  window.__minimap = api;
  return api;
}
