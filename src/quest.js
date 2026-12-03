/* Data-driven quest system for Fractured Grid.
   createQuests({ scene, THREE, ui, onEvent, quests?, storageKey?, talkMode? }) ->
     { register(def), load(url), start(id), update(dt, playerPos), notify(event), setActive(bool),
       reset(), getState(), dispose() }
   Objective types: goto {x,z,r} | talk {npc} | collect {item,count,spawn[]} | defeat {enemy,count,spawn?}
   Events out (onEvent): questStarted, objectiveChanged, objectiveProgress, questComplete,
                         spawnEnemies {enemy,count,at:{x,z,radius}}, interact {npc,quest}
   Events in  (notify):  {type:'defeat',enemy} {type:'talk',npc} {type:'collect',item}
                         {type:'questStart',id}  (also: window CustomEvent 'questStart', detail = id or {id}) */
import { injectStyles, el, isTouchDevice, getActionCluster, makeButton } from "./hudkit.js";

const SAVE_VERSION = 1;

export function createQuests({
  scene, THREE, ui = {}, onEvent = () => {}, quests = {}, storageKey = "fractured-grid-quests-v1",
  talkMode = "direct", talkRange = 2.6, now = () => performance.now()
}) {
  injectStyles();
  const defs = new Map(Object.entries(quests));
  const touch = isTouchDevice();
  let active = false;
  let save = readSave();
  let current = null; // { def, step, progress, markers[] }
  let hudTimer = 0;
  let nearNpc = null;
  let disposed = false;

  /* ---------- DOM ---------- */
  const tracker = el("aside", "fg-hud fg-panel fg-tracker");
  tracker.hidden = true;
  tracker.setAttribute("aria-live", "polite");
  document.body.appendChild(tracker);
  const toastWrap = el("div", "fg-hud fg-toast-wrap");
  document.body.appendChild(toastWrap);
  const prompt = el("div", "fg-hud fg-panel fg-talk-prompt", "<kbd>F</kbd><span></span>");
  prompt.hidden = true;
  document.body.appendChild(prompt);
  const cluster = getActionCluster();
  const talkButton = makeButton(cluster, { cls: "talk", label: "Talk", icon: "talk", onPress: () => interact() });
  talkButton.hidden = true;

  /* ---------- 3D markers ---------- */
  const markerGroup = new THREE.Group();
  markerGroup.name = "quest-markers";
  markerGroup.visible = false;
  scene.add(markerGroup);
  const disposables = [];
  const track = (o) => { disposables.push(o); return o; };
  const beamGeo = track(new THREE.CylinderGeometry(0.55, 0.55, 7, 24, 1, true));
  const ringGeo = track(new THREE.TorusGeometry(1, 0.05, 8, 48));
  const shardGeo = track(new THREE.OctahedronGeometry(0.28, 0));
  const shardHull = track(new THREE.OctahedronGeometry(0.28 * 1.28, 0));
  const orbGeo = track(new THREE.SphereGeometry(0.3, 20, 14));
  const hullMat = track(new THREE.MeshBasicMaterial({ color: "#160d22", side: THREE.BackSide }));
  const gradient = track(new THREE.DataTexture(new Uint8Array([80, 74, 110, 255, 150, 140, 185, 255, 230, 225, 255, 255]), 3, 1, THREE.RGBAFormat));
  gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
  gradient.needsUpdate = true;
  function toonMat(color, emissive = color, intensity = 1.1) {
    return track(new THREE.MeshToonMaterial({ color, gradientMap: gradient, emissive, emissiveIntensity: intensity }));
  }
  function glowMat(color, opacity) {
    return track(new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  }

  function clearMarkers() {
    for (const child of [...markerGroup.children]) markerGroup.remove(child);
    current && (current.markers = []);
  }
  function buildMarkers() {
    clearMarkers();
    if (!current) return;
    const obj = objective();
    if (!obj) return;
    if (obj.type === "goto") {
      const g = new THREE.Group();
      g.position.set(obj.x, 0, obj.z);
      const beam = new THREE.Mesh(beamGeo, glowMat("#b84cff", 0.28));
      beam.position.y = 3.5;
      const ring = new THREE.Mesh(ringGeo, glowMat("#48e8ec", 0.85));
      ring.rotation.x = Math.PI / 2;
      ring.scale.setScalar(obj.r ?? 1.6);
      ring.position.y = 0.05;
      g.add(beam, ring);
      g.userData = { kind: "goto", ring, beam };
      markerGroup.add(g);
      current.markers.push(g);
    } else if (obj.type === "collect") {
      for (const p of current.collectLeft) {
        const g = new THREE.Group();
        g.position.set(p.x, 0.9, p.z);
        const col = obj.color || "#48e8ec", em = obj.accent || col;
        const core = new THREE.Mesh(shardGeo, toonMat(col, em, 1.6));
        const hull = new THREE.Mesh(shardHull, hullMat);
        hull.renderOrder = -1;
        const halo = new THREE.Mesh(ringGeo, glowMat(em, 0.5));
        halo.rotation.x = Math.PI / 2;
        halo.scale.setScalar(0.5);
        halo.position.y = -0.7;
        g.add(core, hull, halo);
        g.userData = { kind: "shard", p, core, hull };
        markerGroup.add(g);
        current.markers.push(g);
      }
    } else if (obj.type === "talk") {
      const npc = resolveNpc(obj.npc);
      if (npc) {
        const g = new THREE.Group();
        g.position.set(npc.x, 1.15, npc.z);
        const core = new THREE.Mesh(orbGeo, toonMat(npc.color || "#48e8ec", npc.color || "#48e8ec", 1.2));
        const hull = new THREE.Mesh(orbGeo, hullMat);
        hull.scale.setScalar(1.12);
        hull.renderOrder = -1;
        const ring = new THREE.Mesh(ringGeo, glowMat("#ffffff", 0.7));
        ring.scale.setScalar(0.52);
        const beam = new THREE.Mesh(beamGeo, glowMat(npc.color || "#48e8ec", 0.18));
        beam.position.y = 2.5;
        g.add(core, hull, ring, beam);
        g.userData = { kind: "npc", npc, ring, core };
        markerGroup.add(g);
        current.markers.push(g);
      }
    }
  }

  /* ---------- quest data helpers ---------- */
  function objective() {
    return current ? current.def.objectives[current.step] : null;
  }
  function resolveNpc(id) {
    const n = current?.def.npcs?.[id];
    return n ? { id, ...n } : null;
  }
  function describe(obj, index) {
    let text = obj.text || obj.type;
    if (obj.type === "collect" || obj.type === "defeat") {
      const have = index === current.step ? current.progress : index < current.step ? obj.count : 0;
      text += ` (${Math.min(have, obj.count)}/${obj.count})`;
    }
    return text;
  }

  /* ---------- persistence ---------- */
  function readSave() {
    try {
      const raw = JSON.parse(localStorage.getItem(storageKey) || "null");
      if (raw && raw.v === SAVE_VERSION) return raw;
    } catch { /* storage unavailable or corrupt */ }
    return { v: SAVE_VERSION, active: null, done: [] };
  }
  function writeSave() {
    try {
      save.active = current ? { id: current.def.id, step: current.step, progress: current.progress, collected: current.collected } : null;
      localStorage.setItem(storageKey, JSON.stringify(save));
    } catch { /* ignore */ }
  }

  /* ---------- toasts / tracker ---------- */
  function toast(kicker, message, big = false, ms = 3200) {
    const t = el("div", "fg-panel fg-toast" + (big ? " big" : ""), `<span class="k"></span><span class="m"></span>`);
    t.children[0].textContent = kicker;
    t.children[1].textContent = message;
    toastWrap.appendChild(t);
    while (toastWrap.children.length > 3) toastWrap.firstChild.remove();
    setTimeout(() => t.classList.add("out"), ms);
    setTimeout(() => t.remove(), ms + 550);
  }
  function placeTracker() {
    const anchor = ui.hud;
    if (anchor && !anchor.hidden) {
      const r = anchor.getBoundingClientRect();
      if (r.height > 0) tracker.style.top = Math.round(r.bottom + 8) + "px";
    }
  }
  function renderTracker() {
    if (!current || !active) { tracker.hidden = true; return; }
    tracker.hidden = false;
    const { def } = current;
    tracker.innerHTML = "";
    tracker.appendChild(el("div", "t-kick", "Quest"));
    const title = el("div", "t-title");
    title.textContent = def.title;
    tracker.appendChild(title);
    def.objectives.forEach((obj, i) => {
      const row = el("div", "t-obj " + (i < current.step ? "done" : i === current.step ? "now" : ""), "<i></i><span></span>");
      row.children[1].textContent = describe(obj, i) + (i === current.step && current.distance != null ? ` · ${current.distance} m` : "");
      if (i <= current.step) tracker.appendChild(row);
    });
    placeTracker();
  }

  /* ---------- flow ---------- */
  function register(def) {
    if (!def?.id || !Array.isArray(def.objectives)) throw new Error("quest needs id + objectives");
    defs.set(def.id, def);
    if (save.active?.id === def.id && !current) resume();
    return def;
  }
  async function load(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error("quest load failed: " + url);
    return register(await res.json());
  }
  function resume() {
    const def = defs.get(save.active.id);
    if (!def) return;
    current = { def, step: Math.min(save.active.step, def.objectives.length - 1), progress: save.active.progress || 0, collected: save.active.collected || [], markers: [], collectLeft: [] };
    beginStep(true);
  }
  function start(id) {
    const def = defs.get(id);
    if (!def) { console.warn("[quest] unknown quest", id); return false; }
    if (current?.def.id === id) return false;
    if (save.done.includes(id)) return false;
    current = { def, step: 0, progress: 0, collected: [], markers: [], collectLeft: [] };
    writeSave();
    onEvent({ type: "questStarted", id, title: def.title });
    toast("New quest", def.title, true);
    beginStep(false);
    return true;
  }
  function beginStep(silent) {
    const obj = objective();
    if (!obj) return;
    current.distance = null;
    if (obj.type === "collect") {
      current.collectLeft = obj.spawn.map((p, i) => ({ ...p, i })).filter((p) => !current.collected.includes(p.i));
    } else current.collected = [];
    if (obj.type === "defeat" && obj.spawn && !silent) {
      const remaining = Math.max(0, obj.count - current.progress);
      onEvent({ type: "spawnEnemies", enemy: obj.enemy, count: obj.spawn.count ?? remaining, at: { x: obj.spawn.x, z: obj.spawn.z, radius: obj.spawn.radius ?? 3 } });
    }
    if (!silent) {
      onEvent({ type: "objectiveChanged", id: current.def.id, step: current.step, objective: obj });
      if (current.step > 0) toast("Objective", obj.text || obj.type);
    }
    buildMarkers();
    renderTracker();
    writeSave();
  }
  function advance() {
    const q = current;
    q.step++;
    q.progress = 0;
    q.collected = [];
    if (q.step >= q.def.objectives.length) return finish();
    beginStep(false);
  }
  function finish() {
    const q = current;
    clearMarkers();
    current = null;
    if (!save.done.includes(q.def.id)) save.done.push(q.def.id);
    writeSave();
    onEvent({ type: "questComplete", id: q.def.id, title: q.def.title, reward: q.def.reward || null });
    toast("Quest complete", q.def.title + (q.def.reward?.text ? " · " + q.def.reward.text : ""), true, 4800);
    if (q.def.complete) setTimeout(() => !disposed && toast(q.def.zone || "Neon Plaza", q.def.complete, false, 5200), 900);
    renderTracker();
    updatePrompt(null);
  }
  function progressBy(n = 1) {
    const obj = objective();
    current.progress += n;
    onEvent({ type: "objectiveProgress", id: current.def.id, step: current.step, progress: current.progress, count: obj.count });
    if (current.progress >= obj.count) { toast("Objective complete", obj.text || obj.type); advance(); } else { renderTracker(); writeSave(); }
  }

  function notify(event) {
    if (!event || disposed) return;
    if (event.type === "questStart") { start(event.id ?? event.quest); return; }
    if (!current) return;
    const obj = objective();
    if (!obj || event.type !== obj.type) return;
    if (obj.type === "defeat" && (!obj.enemy || obj.enemy === event.enemy)) progressBy(1);
    else if (obj.type === "talk" && obj.npc === event.npc) { toast("Objective complete", obj.text || "Talked"); advance(); }
    else if (obj.type === "collect" && obj.item === event.item) progressBy(1);
    else if (obj.type === "goto") { toast("Objective complete", obj.text || "Arrived"); advance(); }
  }

  /* ---------- interaction (talk) ---------- */
  function updatePrompt(npc) {
    nearNpc = npc;
    const show = !!npc && active;
    talkButton.hidden = !(show && touch);
    prompt.hidden = !(show && !touch);
    if (show) prompt.lastElementChild.textContent = "Talk to " + npc.name;
    document.getElementById("fg-actions")?.classList.toggle("on", touch && active);
  }
  function interact() {
    if (!nearNpc || !current) return;
    const npc = nearNpc;
    onEvent({ type: "interact", npc: npc.id, quest: current.def.id, line: npc.line });
    if (talkMode === "direct") {
      if (npc.line) toast(npc.name, npc.line, false, 5200);
      notify({ type: "talk", npc: npc.id });
    }
  }
  const onKey = (event) => {
    if (!active) return;
    if (event.target?.matches?.("input, textarea, select, [contenteditable='true']")) return;
    if (event.key.toLowerCase() === "f" && !event.repeat) interact();
  };
  const onQuestStartEvent = (event) => {
    const d = event.detail;
    start(typeof d === "string" ? d : d?.id ?? d?.quest);
  };
  window.addEventListener("keydown", onKey);
  window.addEventListener("questStart", onQuestStartEvent);
  window.addEventListener("resize", placeTracker);

  /* ---------- per-frame ---------- */
  function update(dt, playerPos) {
    if (!active || disposed) return;
    const t = now() / 1000;
    for (const m of markerGroup.children) {
      const u = m.userData;
      if (u.kind === "shard") { u.core.rotation.y += dt * 2; u.hull.rotation.y = u.core.rotation.y; m.position.y = 0.95 + Math.sin(t * 2 + u.p.x) * 0.12; }
      else if (u.kind === "goto") { u.ring.scale.setScalar((objective()?.r ?? 1.6) * (1 + Math.sin(t * 3) * 0.04)); u.beam.rotation.y += dt; }
      else if (u.kind === "npc") { m.position.y = 1.15 + Math.sin(t * 2.2) * 0.1; u.ring.rotation.x += dt * 1.4; u.ring.rotation.z += dt; }
    }
    if (!current || !playerPos) { if (nearNpc) updatePrompt(null); return; }
    const obj = objective();
    let target = null;
    if (obj.type === "goto") {
      target = obj;
      if (Math.hypot(playerPos.x - obj.x, playerPos.z - obj.z) < (obj.r ?? 1.6)) { notify({ type: "goto" }); return; }
    } else if (obj.type === "collect") {
      for (const p of [...current.collectLeft]) {
        const d = Math.hypot(playerPos.x - p.x, playerPos.z - p.z);
        if (d < 1.2) {
          current.collectLeft = current.collectLeft.filter((q) => q !== p);
          current.collected.push(p.i);
          const marker = current.markers.find((m) => m.userData.p === p);
          if (marker) markerGroup.remove(marker);
          notify({ type: "collect", item: obj.item });
          if (!current || objective() !== obj) return;
        } else if (!target || d < Math.hypot(playerPos.x - target.x, playerPos.z - target.z)) target = p;
      }
    } else if (obj.type === "talk") {
      const npc = resolveNpc(obj.npc);
      target = npc;
      updatePrompt(npc && Math.hypot(playerPos.x - npc.x, playerPos.z - npc.z) < talkRange ? npc : null);
    }
    if (obj.type !== "talk" && nearNpc) updatePrompt(null);
    hudTimer -= dt;
    if (hudTimer <= 0) {
      hudTimer = 0.25;
      const dist = target ? Math.round(Math.hypot(playerPos.x - target.x, playerPos.z - target.z)) : null;
      if (dist !== current.distance) { current.distance = dist; renderTracker(); }
    }
  }

  function setActive(on) {
    active = !!on;
    markerGroup.visible = active;
    if (!active) { tracker.hidden = true; updatePrompt(null); } else { renderTracker(); }
    document.getElementById("fg-actions")?.classList.toggle("on", touch && active);
  }
  function reset() {
    current = null;
    save = { v: SAVE_VERSION, active: null, done: [] };
    writeSave();
    clearMarkers();
    renderTracker();
  }
  function dispose() {
    disposed = true;
    window.removeEventListener("keydown", onKey);
    window.removeEventListener("questStart", onQuestStartEvent);
    window.removeEventListener("resize", placeTracker);
    tracker.remove(); toastWrap.remove(); prompt.remove(); talkButton.remove();
    scene.remove(markerGroup);
    for (const d of disposables) d.dispose?.();
  }

  if (save.active) { const d = defs.get(save.active.id); if (d) resume(); }
  return {
    register, load, start, update, notify, setActive, reset, dispose,
    getState: () => ({ active: current ? { id: current.def.id, step: current.step, progress: current.progress } : null, done: [...save.done] })
  };
}
