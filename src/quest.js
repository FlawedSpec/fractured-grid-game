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

const SAVE_VERSION = 2;

export function createQuests({
  scene, THREE, ui = {}, onEvent = () => {}, quests = {}, storageKey = "fractured-grid-quests-v2",
  talkMode = "direct", talkRange = 2.6, now = () => performance.now(), heightAt = () => 0
}) {
  injectStyles();
  const defs = new Map(Object.entries(quests));
  const touch = isTouchDevice();
  let active = false;
  let save = readSave();
  let current = null;
  const accepted = new Map();
  let enemyOwner = null; // { def, step, progress, markers[] }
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
  const journal = el("div", "fg-hud fg-journal"); journal.hidden = true;
  const panel = el("section", "fg-panel fg-journal-panel"); journal.append(panel); document.body.append(journal);
  const log = el("button", "fg-log", "Log"); log.type = "button"; log.hidden = true; tracker.append(log);
  log.onclick = () => openJournal(); journal.onclick = e => { if(e.target === journal) closeJournal(); };
  function closeJournal(){ journal.hidden = true; }
  function openJournal(){ if(!active || document.body.classList.contains("story-busy")) return; renderJournal(); journal.hidden = false; }
  function available(){ return [...defs.values()].filter(d => !accepted.has(d.id) && !save.done.includes(d.id) && (d.requires || []).every(id => save.done.includes(id))).map(d=>d.id); }
  function renderJournal(){
    panel.replaceChildren();
    const head = el("header", "fg-journal-head");
    const heading = el("h2", "", "Quest Journal");
    const close = el("button", "", "Close"); close.type = "button"; close.onclick = closeJournal;
    head.append(heading, close);
    const tabs = el("nav", "fg-journal-tabs"); tabs.setAttribute("aria-label", "Quest categories");
    const body = el("div", "fg-journal-body");
    const list = el("div", "fg-journal-list");
    const detail = el("article", "fg-journal-detail");
    body.append(list, detail); panel.append(head, tabs, body);
    const eligible = [...defs.values()].filter(d => save.done.includes(d.id) || accepted.has(d.id) || available().includes(d.id));
    const category = d => save.done.includes(d.id) ? "Completed" : ["cracked_signal", "missing_glyph","unfinished_sentence","false_footprints","a_voice_not_an_order","listening_wall","knowledge_shared","heat_of_the_hunt","not_alone","permission_to_leave","i_chose"].includes(d.id) ? "Main" : "Side";
    function showDetail(d){
      detail.replaceChildren();
      if(!d){ detail.append(el("p", "", "No quests in this section.")); return; }
      const q = accepted.get(d.id), done = save.done.includes(d.id);
      const title = el("h3"); title.textContent = d.title;
      const summary = el("p"); summary.textContent = d.summary || "";
      const objectives = el("ol");
      d.objectives.forEach((obj,i) => {
        const item = el("li", done || (q && i < q.step) ? "done" : q && i === q.step ? "now" : "");
        item.textContent = (done || (q && i < q.step) ? "✓ " : "") + (obj.text || obj.type);
        objectives.append(item);
      });
      detail.append(title, summary, el("h4", "", "Objectives"), objectives);
      if(done && d.reward?.text){ const reward = el("p"); reward.textContent = d.reward.text; detail.append(el("h4", "", "Reward"), reward); }
    }
    function select(section){
      for(const tab of tabs.children) tab.setAttribute("aria-selected", String(tab.textContent === section));
      list.replaceChildren();
      const entries = eligible.filter(d => category(d) === section);
      const selected = entries.find(d => d.id === current?.def.id) || entries[0];
      for(const d of entries){
        const q = accepted.get(d.id), done = save.done.includes(d.id);
        const row = el("button", "fg-journal-row"); row.type = "button";
        const title = el("span"); title.textContent = d.title;
        const status = el("small", "", done ? "Completed" : q ? "Accepted" : "Available");
        row.append(title,status); row.setAttribute("aria-current", String(d === selected));
        const preview = () => { for(const r of list.children) r.setAttribute("aria-current", String(r === row)); showDetail(d); };
        row.onfocus = preview; row.onpointerenter = preview;
        row.onclick = () => { if(q){ trackQuest(d.id); closeJournal(); } else preview(); };
        list.append(row);
      }
      showDetail(selected);
    }
    for(const section of ["Main", "Side", "Completed"]){
      const tab = el("button", "", section); tab.type = "button"; tab.onclick = () => select(section); tabs.append(tab);
    }
    select(current ? category(current.def) : "Main");
  }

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
    if (obj.type === "goto" || obj.type === "stealth" || obj.type === "escape" || obj.type === "cast") {
      const g = new THREE.Group();
      g.position.set(obj.x, heightAt(obj.x,obj.z), obj.z);
      const beam = new THREE.Mesh(beamGeo, glowMat("#b84cff", 0.28));
      beam.position.y = 3.5;
      const ring = new THREE.Mesh(ringGeo, glowMat("#48e8ec", 0.85));
      ring.rotation.x = Math.PI / 2;
      ring.scale.setScalar(obj.r ?? 1.6);
      ring.position.y = 0.05;
      /* Session 41: a cast objective marks the spot the player must stand in to use their ability, so the tall beam
         stood right over the player (worst in phone landscape). Cast markers show only the ring. */
      if (obj.type === "cast") g.add(ring); else g.add(beam, ring);
      g.userData = { kind: "goto", ring, beam };
      markerGroup.add(g);
      current.markers.push(g);
    } else if (obj.type === "collect") {
      for (const p of (obj.ordered?current.collectLeft.slice(0,1):current.collectLeft)) {
        const g = new THREE.Group();
        g.position.set(p.x, heightAt(p.x,p.z)+0.9, p.z);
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
    } else if (obj.type === "talk" && talkMode !== "external") {
      const npc = resolveNpc(obj.npc);
      if (npc) {
        const g = new THREE.Group();
        g.position.set(npc.x, heightAt(npc.x,npc.z)+1.15, npc.z);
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
    if (obj.type === "collect" || obj.type === "defeat" || obj.type === "defend" || obj.type === "cast") {
      const have = index === current.step ? current.progress : index < current.step ? obj.count : 0;
      text += ` (${Math.min(have, obj.count)}/${obj.count})`;
    }
    return text;
  }

  /* ---------- persistence ---------- */
  function readSave() {
    try {
      if(new URLSearchParams(location.search).get("story")==="reset"){localStorage.removeItem(storageKey);localStorage.removeItem("fractured-grid-quests-v1");}
      const raw=JSON.parse(localStorage.getItem(storageKey)||localStorage.getItem("fractured-grid-quests-v1")||"null");
      if(raw?.v===2)return raw;
      if(raw?.v===1)return {v:2,tracked:raw.active?.id||null,accepted:raw.active?{[raw.active.id]:raw.active}:{},done:raw.done||[]};
    }catch{}
    return {v:2,tracked:null,accepted:{},done:[]};
  }
  function writeSave(){
    for(const [id,q] of accepted) save.accepted[id]={step:q.step,progress:q.progress,collected:q.collected};
    try{localStorage.setItem(storageKey,JSON.stringify(save));}catch{}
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
    if (!active) { tracker.hidden = true; return; }
    if (!current) { tracker.hidden=false; tracker.innerHTML="<div>No quest tracked</div><div class=\"t-hint\" style=\"font-size:11px;opacity:.8;margin-top:4px;line-height:1.3\">Talk to a marked contact in Neon Plaza or visit a Resonance Shrine</div>"; tracker.append(log); placeTracker(); return; }
    tracker.hidden = false;
    const { def } = current;
    tracker.innerHTML = "";
    tracker.appendChild(el("div", "t-kick", "Quest"));
    const title = el("div", "t-title");
    title.textContent = def.title;
    tracker.appendChild(title);
    def.objectives.forEach((obj, i) => {
      const row = el("div", "t-obj " + (i < current.step ? "done" : i === current.step ? "now" : ""), "<i></i><span></span>");
      row.children[1].textContent = describe(obj, i) + (i===current.step && obj.type==="stealth" ? " · UNDETECTED" : "") + (i === current.step && current.distance != null ? ` · ${current.distance} m` : "") + (i===current.step && current.remaining>0 ? ` · ${Math.ceil(current.remaining)}s` : "");
      if (i <= current.step) tracker.appendChild(row);
    });
    tracker.append(log); placeTracker();
  }

  /* ---------- flow ---------- */
  function register(def) {
    if (!def?.id || !Array.isArray(def.objectives)) throw new Error("quest needs id + objectives");
    defs.set(def.id, def);
    const saved=save.accepted[def.id];
    if(saved && !accepted.has(def.id) && !save.done.includes(def.id)){
      const q={def,step:Math.min(saved.step,def.objectives.length-1),progress:saved.progress||0,collected:saved.collected||[],markers:[],collectLeft:[]}; accepted.set(def.id,q);
      if(save.tracked===def.id){current=q;beginStep(true);}
    }
    return def;
  }
  async function load(url){const res=await fetch(url);if(!res.ok)throw Error("quest load failed: "+url);return register(await res.json());}
  function accept(id){
    if(!available().includes(id))return false;
    const def=defs.get(id); accepted.set(id,{def,step:0,progress:0,collected:[],markers:[],collectLeft:[]});
    onEvent({type:"questStarted",id,title:def.title});toast("New quest",def.title,true);
    if(!current)trackQuest(id);writeSave();return true;
  }
  function trackQuest(id){if(!accepted.has(id))return false;if(current?.def.id===id)return true;clearMarkers();current=accepted.get(id);save.tracked=id;beginStep(true);return true;}
  function start(id){if(!accepted.has(id)&&!accept(id))return false;return trackQuest(id);}
  function reconcileEnemies(){
    if(!active)return;
    const main=accepted.get("cracked_signal");
    const isCombat=o=>o&&(o.type==="defeat"||o.type==="defend"||(o.type==="stealth"&&o.enemy));
    const desired=isCombat(main?.def.objectives[main.step])?(current===main?main:null):isCombat(current?.def.objectives[current.step])?current:null;
    if(enemyOwner===desired)return;
    if(enemyOwner)onEvent({type:"clearQuestEnemies"});enemyOwner=desired;
    if(desired){const o=desired.def.objectives[desired.step], sp=o.spawn;if(sp)onEvent({type:"spawnEnemies",quest:desired.def.id,enemy:o.enemy,count:Math.max(0,(o.count||sp.count||2)-desired.progress),points:sp.points||sp,at:{x:sp.x??sp[0]?.x,z:sp.z??sp[0]?.z,radius:sp.radius??3}});}
  }
  function beginStep(silent) {
    const obj = objective();
    if (!obj) return;
    current.distance = null; current.elapsed = 0; current.timerDone = false; current.remaining = obj.duration || obj.time || obj.limit || 0; if(obj.type==="escape"||obj.type==="defend"){current.remaining *= diffFactor();}
    if (obj.type === "collect") {
      current.collectLeft = obj.spawn.map((p, i) => ({ ...p, i })).filter((p) => !current.collected.includes(p.i));
    } else if(obj.type!=="defeat") current.collected = [];
    if (!silent) {
      onEvent({ type: "objectiveChanged", id: current.def.id, step: current.step, objective: obj });
      if (current.step > 0) toast("Objective", obj.text || obj.type);
    }
    buildMarkers();
    renderTracker();
    writeSave();
    reconcileEnemies();
  }
  function advance() {
    const q = current;
    if (objective()) onEvent({ type: "objectiveComplete", id: q.def.id, step: q.step, objective: objective() }); /* Session 22 fix: checkpoint on completed goto */
    q.step++;
    q.progress = 0;
    q.collected = [];
    if (q.step >= q.def.objectives.length) return finish();
    beginStep(false);
  }
  function finish() {
    const q = current;
    clearMarkers();
    accepted.delete(q.def.id); delete save.accepted[q.def.id];
    current = null; save.tracked=null;
    if (!save.done.includes(q.def.id)) save.done.push(q.def.id);
    writeSave();
    onEvent({ type: "questComplete", id: q.def.id, title: q.def.title, reward: q.def.reward || null });
    toast("Quest complete", q.def.title + (q.def.reward?.text ? " · " + q.def.reward.text : ""), true, 4800);
    if (q.def.complete) setTimeout(() => !disposed && toast(q.def.zone || "Neon Plaza", q.def.complete, false, 5200), 900);
    renderTracker();
    updatePrompt(null);
    reconcileEnemies();
  }
  function progressBy(n = 1) {
    const obj = objective();
    current.progress += n;
    onEvent({ type: "objectiveProgress", id: current.def.id, step: current.step, progress: current.progress, count: obj.count });
    if (current.progress >= obj.count) { toast("Objective complete", obj.text || obj.type); advance(); } else { renderTracker(); writeSave(); }
  }

  /* Session 22 fix: defend / escape countdowns were initialised but never ticked. Defend succeeds when the timer runs out; escape fails (retry) when it does. */
  function diffFactor(){const d=window.__combat?.getState?.().difficulty||"Normal";return d==="Story"?1.25:d==="Hard"?0.82:1;}
  /* Session 32: the frame delta is capped at 0.05 s, so on slow devices (under 20 fps) defend countdowns ran in slow motion
     and "16s" could take much longer in real time. Defend steps now count real elapsed time, capped per tick at 1 s so a
     backgrounded tab or a long stall can't skip the defend. Escape timers are unchanged. */
  let lastDefendTick=0;
  function defendStep(dt){
    const t=performance.now(); const real=lastDefendTick?(t-lastDefendTick)/1000:dt; lastDefendTick=t;
    return Math.max(dt, Math.min(real, 1));
  }
  function tickTimers(dt){
    if(!current || current.paused){lastDefendTick=0;return;}
    const obj=objective(); if(!obj || !(obj.type==="defend"||obj.type==="escape")){lastDefendTick=0;return;}
    if(obj.type!=="defend")lastDefendTick=0;
    if(!(current.remaining>0)){ if(current.timerDone)return; current.remaining=(obj.duration||obj.time||obj.limit||0)*diffFactor(); if(!(current.remaining>0))return; }
    current.remaining-= obj.type==="defend" ? defendStep(dt) : dt;
    if(current.remaining<=0){current.remaining=0;current.timerDone=true;if(obj.type==="defend"){toast("Objective complete",obj.text||obj.type);advance();}else retryObjective("time");}
  }
  function retryObjective(reason="retry") {
    if(!current)return;
    const obj=objective(); current.progress=0; current.collected=[]; current.elapsed=0; current.timerDone=false; current.remaining=obj?.duration||obj?.time||obj?.limit||0; if(obj?.type==="escape"||obj?.type==="defend"){current.remaining*=diffFactor();}
    onEvent({type:"clearQuestEnemies"});
    enemyOwner=null;
    if(obj?.type==="stealth"||obj?.type==="escape"||obj?.type==="goto") onEvent({type:"objectiveRetry",objective:obj,reason});
    toast("Retry",reason==="spotted"?"Spotted — return to the approach and try again":"Objective reset. Try again.",false,2600);
    buildMarkers(); renderTracker(); writeSave(); reconcileEnemies();
  }
  let lastCastHint = -1e9;
  function notify(event) {
    if (!event || disposed) return;
    if (event.type === "questStart") { start(event.id ?? event.quest); return; }
    if(event.type==="talk"){
      for(const q of [...accepted.values()]){
        const o=q.def.objectives[q.step];if(o?.type!=="talk"||o.npc!==event.npc)continue;
        if(q===current){advance();continue;}
        q.step++;q.progress=0;q.collected=[];
        if(q.step>=q.def.objectives.length){accepted.delete(q.def.id);delete save.accepted[q.def.id];save.done.push(q.def.id);onEvent({type:"questComplete",id:q.def.id,title:q.def.title,reward:q.def.reward});toast("Quest complete",q.def.title,true);}
        else onEvent({type:"objectiveChanged",id:q.def.id,step:q.step,objective:q.def.objectives[q.step]});
      }writeSave();renderTracker();return;
    }
    if(!current)return;const obj=objective();if(!obj)return;
    if(event.type==="objectiveFailed" && (obj.type==="defend"||obj.type==="defeat"||obj.type==="stealth"||obj.type==="escape"||obj.type==="goto")){retryObjective(event.reason||"attempt failed");return;}
    if(event.type==="spotted" && obj.type==="stealth"){retryObjective("spotted");return;}
    if(obj.type==="defend" && event.type==="defeat" && event.quest===current.def.id && obj.enemy===event.enemy && event.id!=null && !current.collected.includes(event.id)){current.collected.push(event.id);current.progress++;renderTracker();writeSave();return;}
    /* Session 41: training objective. Counts ability casts made while standing inside the marked practice ring. */
    if(obj.type==="cast" && event.type==="cast"){
      const pp = window.__characterRoot?.position;
      if(!pp || Math.hypot(pp.x-obj.x, pp.z-obj.z) > (obj.r ?? 4)){ if(now() - lastCastHint > 2500){ lastCastHint = now(); toast("Training", obj.hint || "Step into the marked ring to practise"); } return; }
      progressBy(); return;
    }
    if(event.type!==obj.type && !(["stealth","escape"].includes(obj.type)&&event.type==="goto"))return;
    if(obj.type==="defeat" && enemyOwner===current && event.quest===current.def.id && obj.enemy===event.enemy && event.id!=null && !current.collected.includes(event.id)){current.collected.push(event.id);progressBy();}
    else if(obj.type==="collect" && obj.item===event.item && event.quest===current.def.id && event.id!=null && !current.collected.includes(event.id)){current.collected.push(event.id);progressBy();}
    else if(obj.type==="goto"||obj.type==="stealth"||obj.type==="escape"||obj.type==="interact")advance();
  }

  /* ---------- interaction (talk) ---------- */
  function updatePrompt(npc) {
    nearNpc = npc;
    const show = !!npc && active && talkMode !== "external";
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
    if(event.key.toLowerCase()==="l"&&!event.repeat){journal.hidden?openJournal():closeJournal();}
    if(event.key==="Escape")closeJournal();
    if (talkMode!=="external" && event.key.toLowerCase() === "f" && !event.repeat) interact();
  };
  const onQuestStartEvent = (event) => {
    const d = event.detail;
    accept(typeof d === "string" ? d : d?.id ?? d?.quest);
  };
  window.addEventListener("keydown", onKey);
  window.addEventListener("questStart", onQuestStartEvent);
  window.addEventListener("resize", placeTracker);

  /* ---------- per-frame ---------- */
  function update(dt, playerPos) {
    if (!active || disposed) return;
    reconcileEnemies();
    if(!document.body.classList.contains("story-busy"))tickTimers(dt); else lastDefendTick=0; /* Session 32: story scenes pause the real-time defend clock */ /* Session 22 fix: J is also Strike, so an open journal must not freeze defend/escape timers */
    if(!journal.hidden || document.body.classList.contains("story-busy"))return;
    const t = now() / 1000;
    for (const m of markerGroup.children) {
      const u = m.userData;
      if (u.kind === "shard") { u.core.rotation.y += dt * 2; u.hull.rotation.y = u.core.rotation.y; m.position.y = heightAt(u.p.x,u.p.z)+0.95 + Math.sin(t * 2 + u.p.x) * 0.12; }
      else if (u.kind === "goto") { u.ring.scale.setScalar((objective()?.r ?? 1.6) * (1 + Math.sin(t * 3) * 0.04)); u.beam.rotation.y += dt; }
      else if (u.kind === "npc") { m.position.y = heightAt(u.npc.x,u.npc.z)+1.15 + Math.sin(t * 2.2) * 0.1; u.ring.rotation.x += dt * 1.4; u.ring.rotation.z += dt; }
    }
    if (!current || !playerPos) { if (nearNpc) updatePrompt(null); return; }
    const obj = objective();
    let target = null;
    if (obj.type === "goto" || obj.type === "stealth" || obj.type === "escape") {
      target = obj;
      if ((!obj.room||window.__world?.room===obj.room) && Math.hypot(playerPos.x - obj.x, playerPos.z - obj.z) < (obj.r ?? 1.6) && Math.abs(playerPos.y-heightAt(obj.x,obj.z))<1.5) { notify({ type: "goto" }); return; }
    } else if (obj.type === "collect") {
      for (const p of (obj.ordered ? current.collectLeft.slice(0,1) : [...current.collectLeft])) {
        const d = Math.hypot(playerPos.x - p.x, playerPos.z - p.z);
        if ((!obj.room||window.__world?.room===obj.room) && d < 1.2 && Math.abs(playerPos.y-heightAt(p.x,p.z))<1.5) {
          current.collectLeft = current.collectLeft.filter((q) => q !== p);

          const marker = current.markers.find((m) => m.userData.p === p);
          if (marker) markerGroup.remove(marker);
          notify({ type: "collect", item: obj.item, quest:current.def.id,id:p.i });
          if(current && objective()===obj && obj.ordered)buildMarkers();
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
      if (dist !== current.distance || ["defend","escape"].includes(obj.type)) { current.distance = dist; renderTracker(); }
    }
  }

  function setActive(on) {
    active = !!on; log.hidden=!active; if(!active){closeJournal();enemyOwner=null;}
    markerGroup.visible = active;
    if (!active) { tracker.hidden = true; updatePrompt(null); } else { renderTracker(); }
    document.getElementById("fg-actions")?.classList.toggle("on", touch && active);
  }
  function reset() {
    current = null;
    if(enemyOwner)onEvent({type:"clearQuestEnemies"}); accepted.clear(); enemyOwner=null; save = { v: SAVE_VERSION, tracked:null, accepted:{}, done: [] };
    writeSave();
    clearMarkers();
    renderTracker();
  }
  function dispose() {
    disposed = true;
    window.removeEventListener("keydown", onKey);
    window.removeEventListener("questStart", onQuestStartEvent);
    window.removeEventListener("resize", placeTracker);
    journal.remove(); tracker.remove(); toastWrap.remove(); prompt.remove(); talkButton.remove();
    scene.remove(markerGroup);
    for (const d of disposables) d.dispose?.();
  }

  for(const d of [...defs.values()])register(d);
  return {register,load,start,accept,track:trackQuest,update,notify,setActive,reset,dispose,openJournal,closeJournal,
    getState:()=>({active:current?{id:current.def.id,step:current.step,progress:current.progress,remaining:current.remaining??null}:null,done:[...save.done],accepted:Object.fromEntries([...accepted].map(([id,q])=>[id,{step:q.step,progress:q.progress,collected:[...q.collected],collectLeft:q.collectLeft.map(c=>({x:c.x,z:c.z})),objective:q.def.objectives[q.step]}])),available:available()})};
}
