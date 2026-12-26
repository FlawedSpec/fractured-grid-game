/* Session 34: travel between the Grid's places + cues on enterable buildings.
   - Transit gates: one bright cyan gate in each outdoor place (Neon Plaza, Relay Galleries, Transit Court).
     Walk up to a gate: a "Travel" prompt appears (E on computer, tap on phone). It opens a travel menu listing the
     other places; picking one fades and moves the player to that place's arrival spot.
   - Enter markers: every door that the interiors module actually lets you enter (its room triggers) gets a glowing
     cyan door frame plus a small floating diamond marker over the door.
   - Place names come from the existing landmark / location names. No new lore.
   - Cheap: gates and markers are a few merged meshes + one sprite each; markers only exist outdoors. */
import { LANDMARKS } from "./lowline/layout.js";

/* Places you can travel between. Arrival spots are just outside each gate, on open ground. */
export const PLACES = [
  { id: "plaza", name: "Neon Plaza", gate: [7.5, 5.5], arrive: [7.5, 8.6] },
  { id: "relay", name: LANDMARKS.relay.name, gate: [56.5, -1.5], arrive: [56.5, 1.0] },
  { id: "transit", name: LANDMARKS.transit.name, gate: [37.5, 54], arrive: [35.2, 54] }
];

/* Doors the interiors module (src/interiors.js build(...) calls) uses as enter triggers: [x, z, dir].
   Outward (street side) is +dir along z. */
const DOORS = [
  { id: "shelter", x: 12, z: 34.5, dir: -1 },
  { id: "safehouse", x: -5, z: -22, dir: 1 },
  { id: "tea", x: -16, z: 13, dir: -1 },
  { id: "relay", x: 60, z: -8, dir: 1 },
  { id: "transit", x: 30, z: 50, dir: 1 }
];

const HINT_KEY = "fractured-grid-travel-hint-v1";

function iconTexture(kind) {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d");
  g.shadowColor = "#35e3ff"; g.shadowBlur = 14;
  g.strokeStyle = "#9ff4ff"; g.lineWidth = 7; g.lineJoin = "round";
  if (kind === "travel") {
    // travel icon: a diamond ring with an arrow through it
    g.beginPath(); g.moveTo(64, 12); g.lineTo(116, 64); g.lineTo(64, 116); g.lineTo(12, 64); g.closePath(); g.stroke();
    g.strokeStyle = "#ffffff"; g.lineWidth = 9;
    g.beginPath(); g.moveTo(36, 64); g.lineTo(88, 64); g.moveTo(70, 46); g.lineTo(90, 64); g.lineTo(70, 82); g.stroke();
  } else {
    // enter icon: a door outline with an arrow going in
    g.strokeRect(40, 18, 50, 94);
    g.strokeStyle = "#ffffff"; g.lineWidth = 9;
    g.beginPath(); g.moveTo(14, 66); g.lineTo(70, 66); g.moveTo(54, 50); g.lineTo(72, 66); g.lineTo(54, 82); g.stroke();
  }
  return c;
}
function labelTexture(text) {
  const c = document.createElement("canvas"); c.width = 512; c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = "#160f24"; g.fillRect(0, 0, 512, 128);
  g.strokeStyle = "#35e3ff"; g.lineWidth = 8; g.strokeRect(6, 6, 500, 116);
  g.fillStyle = "#b8f7ff"; g.font = "bold 58px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(text, 256, 68, 470);
  const t = c; t.colorSpace = "srgb";
  return c;
}

export function createTravel({ THREE, scene, world, characterRoot, camera, controls, story }) {
  const root = new THREE.Group(); root.name = "Transit gates and enter markers"; scene.add(root);
  const cyan = new THREE.MeshBasicMaterial({ color: new THREE.Color("#35e3ff").multiplyScalar(1.6) });
  const cyanSoft = new THREE.MeshBasicMaterial({ color: new THREE.Color("#35e3ff").multiplyScalar(1.15) });
  const dark = new THREE.MeshToonMaterial({ color: "#221b31" });

  /* ---------- gates ---------- */
  const gates = [];
  for (const p of PLACES) {
    const g = new THREE.Group(); g.position.set(p.gate[0], 0, p.gate[1]);
    // face the arrival spot
    g.rotation.y = Math.atan2(p.arrive[0] - p.gate[0], p.arrive[1] - p.gate[1]);
    for (const x of [-1.25, 1.25]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.26, 3.3, 0.26), dark); post.position.set(x, 1.65, 0); g.add(post);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.0, 0.05), cyan); strip.position.set(x, 1.6, 0.15); g.add(strip);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.5), dark); base.position.set(x, 0.09, 0); g.add(base);
    }
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.24, 0.3), dark); top.position.set(0, 3.38, 0); g.add(top);
    const topStrip = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.07, 0.06), cyan); topStrip.position.set(0, 3.24, 0.16); g.add(topStrip);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.58), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(labelTexture("TRAVEL · " + p.name.toUpperCase())) }));
    sign.position.set(0, 3.95, 0.02); g.add(sign);
    const signBack = sign.clone(); signBack.rotation.y = Math.PI; signBack.position.z = -0.02; g.add(signBack);
    const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(iconTexture("travel")), transparent: true, depthWrite: false }));
    icon.scale.set(1.1, 1.1, 1); icon.position.set(0, 5.0, 0); g.add(icon);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.9, 7, 12, 1, true), new THREE.MeshBasicMaterial({ color: "#35e3ff", transparent: true, opacity: 0.10, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.set(0, 3.5, 0); g.add(beam);
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.3, 1.5, 32), cyanSoft); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; g.add(ring);
    root.add(g);
    gates.push({ place: p, group: g, icon });
  }

  /* ---------- enter markers on enterable doors ---------- */
  const markers = new THREE.Group(); markers.name = "Enter markers"; root.add(markers);
  const enterTex = new THREE.CanvasTexture(iconTexture("enter"));
  const markerIcons = [];
  for (const d of DOORS) {
    const zz = d.z + d.dir * 0.2; // just on the street side of the door
    const frame = new THREE.Group();
    for (const x of [-0.98, 0.98]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.5, 0.06), cyan); s.position.set(d.x + x, 1.25, zz); frame.add(s); }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.09, 0.06), cyan); lintel.position.set(d.x, 2.5, zz); frame.add(lintel);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.05, 0.5), cyanSoft); strip.position.set(d.x, 0.03, d.z + d.dir * 0.55); frame.add(strip);
    markers.add(frame);
    const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: enterTex, transparent: true, depthWrite: false }));
    icon.scale.set(0.62, 0.62, 1); icon.position.set(d.x, 3.25, d.z + d.dir * 0.3); markers.add(icon);
    markerIcons.push(icon);
  }

  /* ---------- UI ---------- */
  const css = document.createElement("style");
  css.textContent = `
#fg-travel-btn{position:fixed;left:50%;bottom:calc(210px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:31;min-height:48px;min-width:120px;padding:8px 20px;background:#10283a;color:#e8fbff;border:2px solid #35e3ff;border-radius:12px;font:600 16px var(--fg-sans,sans-serif);box-shadow:0 0 14px #35e3ff88}
#fg-travel-btn kbd{margin-right:6px;padding:1px 6px;border:1px solid #9ff4ff;border-radius:5px}
#fg-travel-menu{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;background:#0b0714cc;font-family:var(--fg-sans,sans-serif)}
#fg-travel-menu .tv-card{background:#1a1129;border:2px solid #35e3ff;border-radius:16px;padding:18px;min-width:min(86vw,340px);color:#fff;box-shadow:0 0 24px #35e3ff55}
#fg-travel-menu h2{margin:0 0 4px;font-size:22px;color:#9ff4ff}
#fg-travel-menu p{margin:0 0 12px;font-size:14px;opacity:.8}
#fg-travel-menu button{display:block;width:100%;min-height:52px;margin:8px 0 0;padding:10px 16px;font:600 17px var(--fg-sans,sans-serif);text-align:left;background:#241736;color:#fff;border:1px solid #7a5aa8;border-radius:12px;cursor:pointer}
#fg-travel-menu button.tv-go{border-color:#35e3ff}
#fg-travel-menu button.tv-close{text-align:center;background:#2c1d3f}
#fg-travel-hint{position:fixed;top:18%;left:50%;transform:translateX(-50%);z-index:40;background:#10283aee;color:#e8fbff;border:2px solid #35e3ff;border-radius:12px;padding:10px 18px;font:600 16px var(--fg-sans,sans-serif);text-align:center;max-width:86vw;pointer-events:none}
@media(max-width:699px) and (orientation:portrait){#fg-travel-hint{top:auto;bottom:calc(212px + env(safe-area-inset-bottom));padding:7px 14px;font-size:13px;border-width:1.5px;max-width:min(82vw,280px)}}
@media(pointer:coarse){#fg-travel-btn kbd{display:none}#fg-travel-btn{bottom:calc(292px + env(safe-area-inset-bottom))}}`;
  document.head.append(css);
  const btn = document.createElement("button"); btn.id = "fg-travel-btn"; btn.hidden = true; btn.innerHTML = "<kbd>E</kbd> Travel"; document.body.append(btn);
  let menu = null, fadeEl = null, trip = null, nearGate = null, hintShown = false, hintReadyT = 0, t = 0;

  const outdoors = () => world.isActive?.() && !world.room;
  function blocked() {
    if (document.body.classList.contains("story-busy") || story?.busy?.()) return true;
    const j = document.querySelector(".fg-journal"); if (j && !j.hidden) return true;
    const sp = document.querySelector("#hud-settings-panel"); if (sp && !sp.hidden) return true;
    if (document.querySelector(".sb-interact")?.dataset.open === "true") return true; // a nearby NPC's Talk prompt wins
    const eb = document.querySelector("#fg-enter"); if (eb && !eb.hidden) return true; // a door prompt wins
    return false;
  }
  function openMenu() {
    if (menu || !nearGate || trip) return;
    menu = document.createElement("div"); menu.id = "fg-travel-menu";
    const card = document.createElement("div"); card.className = "tv-card";
    card.innerHTML = "<h2>Travel</h2><p>You are at " + nearGate.place.name + ". Choose where to go:</p>";
    for (const p of PLACES) {
      if (p === nearGate.place) continue;
      const b = document.createElement("button"); b.className = "tv-go"; b.textContent = "➤ " + p.name; b.dataset.place = p.id;
      b.onclick = () => { closeMenu(); startTrip(p); };
      card.append(b);
    }
    const c = document.createElement("button"); c.className = "tv-close"; c.textContent = "Close"; c.onclick = closeMenu; card.append(c);
    menu.append(card); menu.onclick = (e) => { if (e.target === menu) closeMenu(); };
    document.body.append(menu); btn.hidden = true;
  }
  function closeMenu() { menu?.remove(); menu = null; }
  function startTrip(p) {
    fadeEl = document.createElement("div");
    fadeEl.style.cssText = "position:fixed;inset:0;background:#10091d;z-index:9998;opacity:0;pointer-events:auto;transition:opacity .25s";
    document.body.append(fadeEl); requestAnimationFrame(() => { fadeEl.style.opacity = "1"; });
    trip = { p, t: 0, moved: false };
  }
  function arrive(p) {
    const [x, z] = p.arrive;
    const dx = x - characterRoot.position.x, dz = z - characterRoot.position.z;
    characterRoot.position.set(x, world.heightAt(x, z), z);
    characterRoot.rotation.y = Math.atan2(p.gate[0] - x, p.gate[1] - z) + Math.PI; // face away from the gate, into the place
    controls.target.set(x, 1.6, z);
    camera.position.x += dx; camera.position.z += dz; camera.position.y = world.heightAt(x, z) + 3.0;
    controls.update();
  }
  btn.onclick = openMenu;
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && menu) { closeMenu(); return; }
    if (e.key.toLowerCase() === "e" && !e.repeat && !btn.hidden && !menu) openMenu();
  });

  function showHintOnce() {
    if (hintShown) return; hintShown = true;
    let seen = false; try { seen = localStorage.getItem(HINT_KEY) === "1"; } catch {}
    if (seen) return;
    try { localStorage.setItem(HINT_KEY, "1"); } catch {}
    const h = document.createElement("div"); h.id = "fg-travel-hint"; h.textContent = "Use transit gates to travel";
    document.body.append(h); setTimeout(() => h.remove(), 6000);
  }

  function update(dt) {
    t += dt;
    const out = !!outdoors();
    root.visible = out;
    for (const g of gates) g.icon.position.y = 5.0 + Math.sin(t * 2) * 0.12;
    for (const m of markerIcons) m.position.y = 3.25 + Math.sin(t * 2.4) * 0.08;
    if (trip) {
      trip.t += dt;
      if (!trip.moved && trip.t >= 0.28) { arrive(trip.p); trip.moved = true; fadeEl.style.opacity = "0"; }
      if (trip.t >= 0.6) { fadeEl.remove(); trip = null; }
      btn.hidden = true; return;
    }
    if (!out) { btn.hidden = true; nearGate = null; closeMenu(); return; }
    const flags = story?.flags?.();
    const introDone = !!(flags && flags.has("intro_seen"));
    const storyBusy = !!(story?.busy?.() || document.body.classList.contains("story-busy"));
    if (introDone && !storyBusy) {
      hintReadyT += dt;
      if (hintReadyT >= 0.45) showHintOnce();
    } else {
      hintReadyT = 0;
    }
    const P = characterRoot.position; nearGate = null;
    for (const g of gates) if (Math.hypot(P.x - g.place.gate[0], P.z - g.place.gate[1]) < 3.0) nearGate = g;
    btn.hidden = !nearGate || !!menu || blocked();
    if (menu && blocked() && !document.body.classList.contains("story-busy")) closeMenu();
  }

  const api = { update, places: PLACES, travelTo: (id) => { const p = PLACES.find(q => q.id === id); if (p) startTrip(p); }, openMenu,
    state: () => ({ near: nearGate?.place.id || null, menu: !!menu, trip: !!trip, doors: DOORS.map(d => d.id) }) };
  window.__travel = api;
  return api;
}
