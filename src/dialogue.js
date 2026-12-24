import { createCompanionArt } from "./companions/art.js";
import { COMPANION_QUEST, companionNodes } from "./companions/nodes.js";
import { buildFigure as buildToonFigure, questMark } from "./npcs.js";
import { createNpcVrmSystem } from "./npcvrm.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import { VRMAnimationLoaderPlugin, createVRMAnimationClip } from "@pixiv/three-vrm-animation";
/* Fractured Grid · story layer: dialogue box, flags, cutscene player, plaza NPCs.
   Exports: createFlags, storyEvents, onQuestStart, createStory.
   Quest hook: every quest start dispatches `questStart` ({ id, title, summary }) on both `storyEvents`
   (an EventTarget) and `window`; src/quest.js can listen to either, or call onQuestStart(fn). */

export const storyEvents = new EventTarget();
export function emitStoryEvent(name, detail) {
  const event = new CustomEvent(name, { detail });
  storyEvents.dispatchEvent(event);
  window.dispatchEvent(new CustomEvent(name, { detail }));
}
export function onQuestStart(fn) {
  const handler = (event) => fn(event.detail);
  storyEvents.addEventListener("questStart", handler);
  return () => storyEvents.removeEventListener("questStart", handler);
}

const FLAGS_KEY = "fractured-grid-story-flags";
export function createFlags(defaults = {}, persist = true) {
  let data = { ...defaults };
  if (persist) {
    try { Object.assign(data, JSON.parse(localStorage.getItem(FLAGS_KEY) || "{}")); } catch { /* ignore */ }
  }
  const save = () => { if (persist) try { localStorage.setItem(FLAGS_KEY, JSON.stringify(data)); } catch { /* ignore */ } };
  const api = {
    get: (key) => data[key],
    has: (key) => Boolean(data[key]),
    set(key, value) {
      if (typeof value === "string" && /^[+-]\d+$/.test(value)) value = (Number(data[key]) || 0) + Number(value);
      data[key] = value; save();
    },
    all: () => ({ ...data }),
    reset() { data = { ...defaults }; if (persist) try { localStorage.removeItem(FLAGS_KEY); } catch { /* ignore */ } },
    test(cond) {
      if (!cond) return true;
      return Object.entries(cond).every(([key, want]) => {
        const have = data[key];
        if (want && typeof want === "object") {
          if ("gte" in want && !((Number(have) || 0) >= want.gte)) return false;
          if ("lt" in want && !((Number(have) || 0) < want.lt)) return false;
          return true;
        }
        return want === false ? !have : have === want || (want === true && Boolean(have));
      });
    }
  };
  return api;
}

const CSS = `
.sb-overlay { position:fixed; inset:0; z-index:4; display:none; touch-action:manipulation; }
.sb-root { position:fixed; z-index:8; left:50%; bottom:max(14px,env(safe-area-inset-bottom)); width:min(100% - 20px,780px); transform:translateX(-50%); display:none; flex-direction:column; align-items:stretch; gap:8px; pointer-events:none; font-family:system-ui,-apple-system,"Segoe UI",sans-serif; }
.sb-root[data-open="true"], .sb-overlay[data-open="true"] { display:flex; }
.sb-choices { display:flex; flex-direction:column; gap:7px; align-items:stretch; pointer-events:auto; }
.sb-choice { min-height:48px; padding:10px 16px; text-align:left; color:#f7f1ff; font:inherit; font-size:clamp(14px,3.6vw,16px); line-height:1.25; border:1px solid rgba(206,160,255,.55); border-radius:14px; background:linear-gradient(100deg,rgba(54,25,88,.94),rgba(24,12,40,.92)); box-shadow:0 4px 18px rgba(0,0,0,.35); cursor:pointer; touch-action:manipulation; -webkit-tap-highlight-color:transparent; }
.sb-choice b { color:#d7a6ff; margin-right:8px; font-weight:700; }
.sb-choice:hover,.sb-choice:focus-visible { border-color:#e8c8ff; background:linear-gradient(100deg,rgba(104,46,160,.96),rgba(40,18,66,.94)); outline:none; }
.sb-box { position:relative; min-height:112px; padding:20px 18px 26px; border:1px solid rgba(214,180,255,.4); border-radius:18px; background:linear-gradient(180deg,rgba(26,14,44,.93),rgba(11,6,20,.95)); box-shadow:0 10px 40px rgba(0,0,0,.5),inset 0 0 0 1px rgba(255,255,255,.04),0 0 24px color-mix(in srgb,var(--accent,#c98bff) 22%,transparent); pointer-events:auto; cursor:pointer; touch-action:manipulation; -webkit-tap-highlight-color:transparent; backdrop-filter:blur(10px); -webkit-backdrop-filter:blur(10px); }
.sb-box::before { content:""; position:absolute; left:14px; right:14px; top:0; height:2px; background:linear-gradient(90deg,var(--accent,#c98bff),transparent 70%); }
.sb-name { position:absolute; left:16px; top:-17px; min-width:96px; padding:6px 22px 6px 16px; font-size:13px; font-weight:700; letter-spacing:.09em; text-transform:uppercase; color:#12081f; background:var(--accent,#c98bff); clip-path:polygon(0 0,100% 0,calc(100% - 12px) 100%,0 100%); border-radius:6px 0 0 0; box-shadow:0 0 14px color-mix(in srgb,var(--accent,#c98bff) 55%,transparent); }
.sb-name[hidden] { display:none; }
.sb-text { margin:0; padding-top:6px; font-size:clamp(15px,4vw,19px); line-height:1.5; color:#f6efff; min-height:3em; white-space:pre-wrap; }
.sb-box[data-caption="true"] .sb-text { text-align:center; font-style:italic; color:#e3d3ff; padding-top:0; }
.sb-next { position:absolute; right:16px; bottom:8px; color:var(--accent,#c98bff); font-size:13px; animation:sbBob 1s ease-in-out infinite; }
.sb-next[hidden] { display:none; }
@keyframes sbBob { 50% { transform:translateY(3px); opacity:.6; } }
.sb-skip { position:absolute; right:10px; top:-24px; min-height:44px; margin-top:-12px; padding:0 16px; color:#efe3ff; font:inherit; font-size:12px; letter-spacing:.08em; text-transform:uppercase; border:1px solid rgba(214,180,255,.4); border-radius:999px; background:rgba(13,8,21,.82); cursor:pointer; pointer-events:auto; touch-action:manipulation; }
.sb-skip[hidden] { display:none; }
.sb-interact { position:fixed; z-index:6; right:max(18px,env(safe-area-inset-right)); bottom:max(30px,env(safe-area-inset-bottom)); min-height:56px; max-width:calc(100vw - 190px); padding:10px 18px; display:none; align-items:center; gap:10px; color:#fbf6ff; font:inherit; font-size:15px; font-weight:600; border:1px solid rgba(214,180,255,.6); border-radius:16px; background:linear-gradient(100deg,rgba(78,34,124,.92),rgba(26,13,44,.92)); box-shadow:0 0 22px rgba(169,76,255,.3); cursor:pointer; touch-action:manipulation; -webkit-tap-highlight-color:transparent; }
.sb-interact[data-open="true"] { display:flex; }
.sb-interact kbd { padding:2px 8px; border-radius:6px; background:#f1e4ff; color:#1b0d2d; font:inherit; font-size:13px; font-weight:800; }
.sb-interact kbd[hidden] { display:none; }
body.story-busy .joystick { display:none !important; }

body.story-busy .joystick, body.story-busy #fg-actions, body.story-busy .fg-keys, body.story-busy .fg-talk-prompt { display:none !important; }
.fg-btn.talk, .fg-talk-prompt { display:none !important; }
@media (pointer:coarse) {
  .sb-interact { right:calc(max(18px,env(safe-area-inset-right)) + 88px); bottom:calc(max(20px,env(safe-area-inset-bottom)) + 66px); width:56px; height:56px; min-height:56px; max-width:56px; padding:0; border-radius:50%; justify-content:center; text-align:center; font-size:10px; font-weight:700; letter-spacing:.06em; text-transform:uppercase; gap:0; box-shadow:0 0 18px rgba(72,232,236,.35); border-color:#48e8ec; }
  .sb-interact .sb-interact-label { font-size:10px; }
}
@media (pointer:coarse) { .sb-interact kbd { display:none; } }
.fg-qmarks{position:fixed;inset:0;pointer-events:none;z-index:6;overflow:hidden}
.fg-qmark{position:absolute;left:0;top:0;display:none;font:800 34px/1 system-ui,-apple-system,"Segoe UI",sans-serif;letter-spacing:0;pointer-events:none;text-shadow:-2px -2px 0 #160d22,2px -2px 0 #160d22,-2px 2px 0 #160d22,2px 2px 0 #160d22,0 4px 10px #000;animation:fgQbob 1.4s ease-in-out infinite}
.fg-qmark[data-on="true"]{display:block}
.fg-qmark[data-mark="!"]{color:#ffd166;filter:drop-shadow(0 0 8px #ffd166)}
.fg-qmark[data-mark="?"]{color:#48e8ec;filter:drop-shadow(0 0 8px #48e8ec)}
@keyframes fgQbob{50%{margin-top:-6px}}
/* Dialogue uses the same translucent night-glass palette as the journal. */
.sb-root{font-family:var(--fg-sans);gap:12px}
.sb-box,.sb-choice,.sb-skip,.sb-interact{background:rgba(13,10,24,.52);border:1px solid var(--fg-line);border-radius:8px;box-shadow:none;backdrop-filter:blur(12px)}
.sb-box{padding:24px 18px 24px}.sb-box::before{height:1px;left:0;right:0;background:linear-gradient(90deg,transparent,var(--accent,#c98bff),transparent)}
.sb-name{font:600 23px/1 var(--fg-serif);letter-spacing:.035em;text-transform:none;color:var(--fg-ink);background:rgba(13,10,24,.55);border:1px solid var(--fg-line);border-radius:4px;clip-path:none;box-shadow:none;padding:4px 12px;top:-16px}
.sb-text{font-size:clamp(15px,3.8vw,19px);line-height:1.5;text-shadow:0 1px 3px #100b1b}
.sb-choice:hover,.sb-choice:focus-visible{background:rgba(55,38,79,.5);border-color:var(--fg-accent)}
.sb-skip{min-width:44px;top:4px;right:8px;margin:0;transform:translateY(-50%);font-size:11px}
.sb-interact{font:600 14px var(--fg-sans);min-width:44px;min-height:44px;padding:8px 14px;border-color:rgba(169,236,235,.45)}
.sb-interact kbd{background:transparent;color:var(--fg-accent);border:1px solid var(--fg-line);border-radius:3px;font-weight:600}
.fg-qmark{font:700 32px/1 var(--fg-serif);text-shadow:0 1px 3px #100b1b,0 0 8px currentColor}.fg-qmark[data-mark="!"],.fg-qmark[data-mark="?"]{filter:none}
@media(pointer:coarse){.sb-interact{width:56px;height:56px;min-height:56px;max-width:56px;padding:0;border-radius:50%;font-size:12px}.sb-interact .sb-interact-label{font-size:12px;letter-spacing:.02em}}

`;

export function createStory({ THREE, group, camera, controls, characterRoot, toonGradient, colliders, ui, heightAt = () => 0 }) {
  /* ---------- DOM ---------- */
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);
  const overlay = document.createElement("div");
  overlay.className = "sb-overlay";
  const root = document.createElement("div");
  root.className = "sb-root";
  root.setAttribute("aria-live", "polite");
  root.innerHTML = `<div class="sb-choices"></div><div class="sb-box" role="button" tabindex="0" aria-label="Advance dialogue"><div class="sb-name"></div><p class="sb-text"></p><span class="sb-next" hidden>▼</span><button class="sb-skip" type="button" hidden>Skip ▸▸</button></div>`;
  const interact = document.createElement("button");
  interact.type = "button";
  interact.className = "sb-interact";
  interact.innerHTML = `<kbd>E</kbd><span class="sb-interact-label">Talk</span>`;
  const markLayer = document.createElement("div");
  markLayer.className = "fg-qmarks";
  document.body.append(overlay, root, interact, markLayer);
  const el = {
    choices: root.querySelector(".sb-choices"), box: root.querySelector(".sb-box"), name: root.querySelector(".sb-name"),
    text: root.querySelector(".sb-text"), next: root.querySelector(".sb-next"), skip: root.querySelector(".sb-skip"),
    label: interact.querySelector(".sb-interact-label")
  };

  /* ---------- state ---------- */
  let data = null;
  let loading = null;
  let flags = createFlags({}, true);
  let active = false;
  let playerName = "ECHO-7";
  let isEcho7 = true;
  let playerKey = "echo7"; // echo7 | kaizen | custom (custom reads like the echo7 script)
  let npcs = [];
  let npcGroup = null;
  const npcVrm = createNpcVrmSystem({ THREE, GLTFLoader, VRMLoaderPlugin, VRMUtils, VRMAnimationLoaderPlugin, createVRMAnimationClip });
  window.__npcVrm = npcVrm;
  let nearest = null;
  let currentNode = null;
  let currentNpc = null;
  let cutscene = null; // { beats, beat, line, t, saved }
  let typed = "", full = "", typedCount = 0, typing = false, choiceList = [];
  let room = null;
  const busy = () => root.dataset.open === "true" || document.body.classList.contains("fg-transition");
  function resolve(npc,state){const id=npc?.def.id;const done=state?.done||[];
    /* Companion side quest (Session 29 fix): it is offered right after Cracked Signal, but must never hide Lumi's
       main-story quests. A main Lumi quest that is accepted and waiting for its turn-in wins; otherwise the companion
       quest comes first and the companion offer/mid gets an extra choice that opens the main Lumi quest. */
    const mainLumi=["a_voice_not_an_order","permission_to_leave","i_chose"];
    if(id==="lumi"){
      const turnIn=mainLumi.find(q=>state?.accepted?.[q]?.objective?.type==="talk");
      if(turnIn)return turnIn;
      if(state?.available?.includes(COMPANION_QUEST)||state?.accepted?.[COMPANION_QUEST])return COMPANION_QUEST;
    }
        if(id==="cipher")return done.includes("listening_wall")?"knowledge_shared":done.includes("unfinished_sentence")?"listening_wall":done.includes("missing_glyph")?"unfinished_sentence":done.includes("cracked_signal")?"missing_glyph":npc.def.quest;if(done.includes("cracked_signal")){if(id==="kaizen")return done.includes("heat_of_the_hunt")?"not_alone":done.includes("false_footprints")?"heat_of_the_hunt":"false_footprints";if(id===(isEcho7?"lumi":"echo7"))return done.includes("permission_to_leave")?"i_chose":done.includes("a_voice_not_an_order")?"permission_to_leave":"a_voice_not_an_order";}if(id==="roof_runner"&&done.includes("above_the_noise")&&flags.has("above_the_noise_exchange"))return "skyrail_practice"; /* Session 41 */ return npc?.def.quest;}
  const sub = (s) => (s || "").replaceAll("{{player}}", playerName);
  const speakerOf = (id) => data.speakers[id] || { name: id, color: "#c98bff" };

  /* ---------- dialogue box ---------- */
  function showLine(speakerId, text, { choices = [], canSkip = false } = {}) {
    const sp = speakerOf(speakerId);
    root.style.setProperty("--accent", sp.color);
    el.box.style.setProperty("--accent", sp.color);
    el.name.textContent = sub(sp.name);
    el.name.hidden = !sp.name;
    el.box.dataset.caption = sp.caption ? "true" : "false";
    full = sub(text); typedCount = 0; typing = full.length > 0; el.text.textContent = "";
    el.next.hidden = true;
    el.skip.hidden = !canSkip;
    choiceList = choices;
    el.choices.replaceChildren();
    root.dataset.open = "true";
    overlay.dataset.open = "true";
    document.body.classList.add("story-busy");
    interact.dataset.open = "false";
  }
  function finishTyping() {
    typing = false; typedCount = full.length; el.text.textContent = full;
    if (choiceList.length) {
      choiceList.forEach((choice, index) => {
        const button = document.createElement("button");
        button.type = "button"; button.className = "sb-choice";
        button.innerHTML = `<b>${index + 1}</b>`;
        button.append(document.createTextNode(sub(choice.text)));
        button.addEventListener("click", (event) => { event.stopPropagation(); pickChoice(index); });
        el.choices.appendChild(button);
      });
      el.next.hidden = true;
    } else el.next.hidden = false;
  }
  function hideBox() {
    root.dataset.open = "false"; overlay.dataset.open = "false";
    el.choices.replaceChildren(); choiceList = []; typing = false;
    document.body.classList.remove("story-busy");
  }
  function advance() {
    if (!busy()) return;
    if (typing) { finishTyping(); return; }
    if (choiceList.length) return;
    if (cutscene) { nextCutsceneLine(); return; }
    const node = currentNode;
    if (node?.next && !node.end) runNode(node.next); else closeConversation();
  }
  function pickChoice(index) {
    const choice = choiceList[index];
    if (!choice) return;
    applySet(choice.set);
    runNode(choice.next);
  }
  el.box.addEventListener("click", advance);
  overlay.addEventListener("click", advance);
  el.skip.addEventListener("click", (event) => { event.stopPropagation(); endCutscene(); });
  interact.addEventListener("click", () => { if (nearest && !busy()) talk(nearest); });

  /* ---------- node engine ---------- */
  function applySet(set) { if (set) for (const [key, value] of Object.entries(set)) flags.set(key, value); }
  function runNode(id, depth = 0) {
    const node = data.nodes[id];
    if (!node || depth > 8) { closeConversation(); return; }
    if (node.branch) {
      const hit = node.branch.find((b) => flags.test(b.if));
      runNode(hit ? hit.next : node.branch[node.branch.length - 1].next, depth + 1);
      return;
    }
    currentNode = node;
    applySet(node.set);
    let choices = (node.choices || []).filter((c) => flags.test(c.if) && (!c.only || (c.only === "echo7") === isEcho7));
    if ((id === COMPANION_QUEST + "_offer" || id === COMPANION_QUEST + "_mid") && currentNpc?.def.id === "lumi") {
      const st = window.__quests?.getState();
      const mainLumi = ["a_voice_not_an_order","permission_to_leave","i_chose"];
      const acc = mainLumi.find((q) => st?.accepted?.[q]);
      const avail = mainLumi.find((q) => st?.available?.includes(q));
      if (acc) { const n = acc + (st.accepted[acc]?.objective?.type === "talk" ? "_complete" : "_mid"); if (data.nodes[n]) choices = [...choices, { text: "About our other task…", next: n }]; }
      else if (avail) choices = [...choices, { text: "About the other signal…", next: avail + "_offer" }];
    }
    showLine(node.speaker === "lumi" && currentNpc?.def.id === "echo7" && /^(a_voice_not_an_order|permission_to_leave|i_chose)/.test(id) ? "echo7" : node.speaker, node.text, { choices });
    if (node.event?.questStart) {
      const q = data.quest && data.quest.id === node.event.questStart ? data.quest : { id: node.event.questStart };
      emitStoryEvent("questStart", { id: q.id, title: q.title || q.id, summary: q.summary || "" });
      if (q.id === COMPANION_QUEST) window.__quests?.start(q.id);
    }
  }
  function talk(npc) {
    currentNpc = npc;
    const state=window.__quests?.getState(); const id=npc.def.id;
    const qid=resolve(npc,state);
    if(["copy_terminal","consent_machine","evacuee_a","evacuee_b"].includes(id)){runNode(id+"_choice");return;}
    if(id==="shelter_resident" && state?.accepted.a_voice_not_an_order?.objective?.npc===id){runNode("resident_consent");return;}
    if(id==="shelter_keeper"&&state?.accepted.offline_delivery?.objective?.npc===id){runNode("shelter_delivery");return;}
    if(qid&&state){const q=state.accepted[qid];
      if(state.available.includes(qid)){runNode(qid+"_offer");return;}
      if((state.done.includes(qid)||q?.objective?.type==="talk"&&(q.objective.npc===id || ["a_voice_not_an_order","permission_to_leave","i_chose"].includes(qid)&&id==="echo7"&&q.objective.npc==="lumi")&&!(qid==="missing_glyph"&&q.step===0))&&!flags.has(qid+"_exchange")){runNode(qid+"_complete");return;}
      if(q&&data.nodes[qid+"_mid"]){runNode(qid+"_mid");return;}
      if(npc.def.quest){runNode(id+"_idle");return;}
    }
    const entry = npc.def.entry.find((e) => flags.test(e.if));
    runNode(entry.node);
  }
  function closeConversation() {
    const npc = currentNpc?.def?.id;
    const qid=resolve(currentNpc,window.__quests?.getState());
    const consentOK=(npc!=="shelter_resident"||currentNode===data.nodes.resident_yes)&&(!["copy_terminal","consent_machine","evacuee_a","evacuee_b"].includes(npc)||currentNode===data.nodes[npc+"_yes"]||currentNode===data.nodes[npc+"_leave"]);
    if(qid && currentNode===data.nodes[qid+"_complete2"])flags.set(qid+"_exchange",true);
    currentNode = null; currentNpc = null; hideBox();
    if (npc && consentOK) emitStoryEvent("talk", { type: "talk", npc: npc === "echo7" && ["a_voice_not_an_order","permission_to_leave","i_chose"].includes(qid) ? "lumi" : npc });
  }
  function talkTo(id) {
    const npc = npcs.find((n) => n.def.id === id);
    if (npc && npc.holder.visible && !busy() && !cutscene) talk(npc);
  }

  /* ---------- cutscene player ---------- */
  const camFrom = new THREE.Vector3(), camTo = new THREE.Vector3(), lookFrom = new THREE.Vector3(), lookTo = new THREE.Vector3();
  const lookNow = new THREE.Vector3();
  function startBeat() {
    const beat = cutscene.beats[cutscene.beat];
    camFrom.fromArray(beat.cam.pos); lookFrom.fromArray(beat.cam.look);
    camTo.fromArray((beat.to || beat.cam).pos); lookTo.fromArray((beat.to || beat.cam).look);
    cutscene.t = 0; cutscene.dur = Math.max(0.01, (beat.to || beat.cam).move || 0.01);
    cutscene.line = -1;
    nextCutsceneLine();
  }
  function nextCutsceneLine() {
    const beat = cutscene.beats[cutscene.beat];
    cutscene.line += 1;
    if (cutscene.line >= beat.lines.length) {
      cutscene.beat += 1;
      if (cutscene.beat >= cutscene.beats.length) { endCutscene(); return; }
      startBeat(); return;
    }
    const line = beat.lines[cutscene.line];
    showLine(line.speaker, line.text, { canSkip: true });
  }
  function startCutscene(id) {
    const def = data.cutscenes[id];
    if (!def) return;
    const beats = def.beats.filter((b) => !b.only || b.only === playerKey);
    cutscene = { def, beats, beat: 0, line: -1, t: 0, dur: 1, saved: { pos: camera.position.clone(), target: controls.target.clone() } };
    startBeat();
  }
  function endCutscene() {
    if (!cutscene) return;
    const { def, saved } = cutscene;
    cutscene = null;
    applySet(def.set);
    camera.position.copy(saved.pos);
    controls.target.copy(saved.target);
    hideBox();
  }

  /* ---------- NPCs ---------- */
  function outlined(geometry, material, parent, scale = 1.07) {
    const mesh = new THREE.Mesh(geometry, material);
    const hull = new THREE.Mesh(geometry, outlineMat);
    hull.scale.setScalar(scale); hull.renderOrder = -1;
    mesh.add(hull);
    parent.add(mesh);
    return mesh;
  }
  const outlineMat = new THREE.MeshBasicMaterial({ color: "#160d22", side: THREE.BackSide });
  const toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: toonGradient, ...extra });
  function buildNpcs() {
    npcGroup = new THREE.Group(); npcGroup.name = "Story NPCs"; group.add(npcGroup);
    for (const original of data.npcs) {
 const def=playerKey==="custom"&&original.id==="echo7"?{...original,pos:[-3,-9]}:original;
      if (playerKey!=="custom"&&(def.hideFor === playerKey || (def.showFor && def.showFor !== playerKey))) continue;
      const holder = new THREE.Group(); holder.position.set(def.pos[0], heightAt(...def.pos), def.pos[1]); holder.userData.npcId = def.id; /* Session 42: lets ambient routines find a resident */
      let parts = {};
      if (def.kind === "orb") {
        const orb = outlined(new THREE.SphereGeometry(0.2, 16, 12), toon(def.tint, { emissive: def.tint, emissiveIntensity: 1.6 }), holder, 1.12);
        orb.position.y = 1.5; parts.orb = orb;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.012, 6, 28), new THREE.MeshBasicMaterial({ color: def.tint }));
        ring.position.y = 1.5; holder.add(ring); parts.ring = ring;
      } else if(def.kind==='owl'){
        const owl=new THREE.Group();holder.add(owl);
        const plumage=toon('#82728f',{emissive:'#665578',emissiveIntensity:.18});
        const pale=toon('#c0a9b6',{emissive:'#a28a9d',emissiveIntensity:.12});
        function feather(r,x,y,z,sx,sy,sz,mat=plumage){const m=outlined(new THREE.SphereGeometry(r,12,9),mat,owl);m.position.set(x,y,z);m.scale.set(sx,sy,sz);return m;}
        feather(.34,0,.65,0,.9,1.15,.85);
        feather(.27,0,.99,.04,1.15,.88,.95);
        feather(.23,0,.65,.22,.9,1.1,.4,pale);
        for(const dx of [-1,1]){
          feather(.19,dx*.27,.65,-.015,.55,1.5,.85).rotation.z=dx*.2;
          feather(.12,dx*.2,1.2,0,.55,1.5,.6).rotation.z=-dx*.3;
          feather(.135,dx*.135,1,.245,1,1,.35,pale);
          feather(.085,dx*.135,1,.29,1,1,.6,toon('#efc17c',{emissive:'#efc17c',emissiveIntensity:.25}));
          feather(.038,dx*.135,1,.337,1,1,.5,toon('#241b30'));
          feather(.018,dx*.135-.012,1.025,.357,1,1,.5,toon('#fff0d5'));
        }
        const beak=outlined(new THREE.ConeGeometry(.075,.15,5),toon('#c68d5e'),owl);beak.position.set(0,.91,.31);beak.rotation.x=Math.PI;
        parts.fig=owl;
      } else {
        const built = buildToonFigure(THREE, def, toonGradient); holder.add(built.g); parts = built.tags; parts.fig = built.g;
        if (!/[?&]npcvrm=off/.test(location.search)) {
          for (const ch of built.g.children) ch.visible = false; // keep boxy placeholder hidden while anime VRM loads
        }
        if (def.id === "kaizen") { // Kage waits at her side
          const wolf = createCompanionArt(THREE, toonGradient, { form: "hound", wolf: true, coat: "#566083", accent: "#59e8ff" });
          wolf.name = "Kage"; wolf.scale.set(1.2, 1.17, 1.29);
          wolf.position.set(-2, 0, 0); holder.add(wolf); parts.wolf=wolf;
          colliders.push({ x: def.pos[0] - 2, z: def.pos[1], r: 0.35, story: true });
        }
        /* Side/ambient residents stand on the authored walkways; only story figures block movement. */
        if (["kaizen", "cipher", "echo7"].includes(def.id)) colliders.push({ x: def.pos[0], z: def.pos[1], r: 0.55, story: true });
      }
      const marker = questMark(THREE);
      marker.position.y = 2.55; holder.add(marker);
      const floor = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.02, 6, 36), new THREE.MeshBasicMaterial({ color: def.accent || def.tint, transparent: true, opacity: 0.7 }));
      floor.rotation.x = Math.PI / 2; floor.position.y = 0.03; holder.add(floor);
      npcGroup.add(holder);
      const chip = document.createElement("div");
      chip.className = "fg-qmark";
      chip.dataset.npc = def.id;
      markLayer.append(chip);
      npcs.push({ def, holder, marker, floor, parts, yaw: Math.PI, chip });
    }
  }
  function destroyNpcs() {
    for (let i = colliders.length - 1; i >= 0; i--) if (colliders[i].story) colliders.splice(i, 1);
    if (npcGroup) {
      npcGroup.traverse((o) => {
        if (o.name && o.name.startsWith("NPC VRM ")) {
          // VRM clones share geometry and textures with the cached base models: free only per-NPC cloned materials
          o.traverse((m) => { if (m.isMesh || m.isSkinnedMesh) for (const mat of [].concat(m.material)) if (mat.userData?.npcOwned) mat.dispose(); });
          o.userData.skipDispose = true;
          return;
        }
        let q = o, shared = false;
        while (q) { if (q.userData?.skipDispose) { shared = true; break; } q = q.parent; }
        if (shared) return;
        o.geometry?.dispose?.(); if (o.material && o.material !== outlineMat) o.material.dispose?.();
      });
      npcGroup.removeFromParent();
    }
    markLayer.replaceChildren();
    npcGroup = null; npcs = [];
    npcVrm.releaseAll();
  }

  /* ---------- lifecycle ---------- */
  async function load() {
    if (data) return data;
    loading ||= Promise.all(["act1","side_npcs","wave1"].map(async id=>{const r=await fetch("./src/story/"+id+".json");if(!r.ok)throw Error(id);return r.json();})).then(([a,b,c])=>({...a,npcs:[...a.npcs,...b.npcs,...c.npcs],nodes:{...a.nodes,...b.nodes,...c.nodes,...companionNodes},speakers:{...a.speakers,...b.speakers,...c.speakers},flags:{...a.flags,...b.flags,...c.flags}}));
    data = await loading;
    flags = createFlags(data.flags, true);
    return data;
  }
  async function enter({ characterName = "ECHO-7" } = {}) {
    active = true;
    playerName = characterName;
    isEcho7 = false;
    playerKey = "custom";
    try { await load(); } catch (error) { console.warn("Story data unavailable", error); return; }
    if (!active) return;
    if (/[?&]story=reset/.test(location.search)) flags.reset();
    flags.set("player_kaizen", true);
    buildNpcs();
    const groupAtAttach = npcGroup;
    if (!/[?&]npcvrm=off/.test(location.search)) npcVrm.attachAll(npcs, () => active && npcGroup === groupAtAttach);
    if (!flags.has("intro_seen") || /[?&]story=intro/.test(location.search)) startCutscene("intro");
  }
  function exit() {
    active = false;
    cutscene = null; currentNode = null; currentNpc = null; nearest = null;
    hideBox(); interact.dataset.open = "false";
    destroyNpcs();
  }

  /* ---------- per-frame ---------- */
  const tmp = new THREE.Vector3();
  function ease(x) { return x * x * (3 - 2 * x); }
  function update(delta, time) {
    if (!active || !data) return { frozen: false, cutscene: false };
    npcVrm.update(Math.min(delta, 0.1), characterRoot.position, camera);
    if (typing) {
      typedCount = Math.min(full.length, typedCount + Math.max(1, Math.round(delta * 55)));
      el.text.textContent = full.slice(0, typedCount);
      if (typedCount >= full.length) finishTyping();
    }
    const px = characterRoot.position.x, pz = characterRoot.position.z;
    let best = null, bestD = 2.5;
    const questState = window.__quests?.getState();
    for (const npc of npcs) {
      npc.holder.visible=(npc.def.room||null)===room;
      if(!npc.holder.visible){npc.chip.dataset.on="false";continue;}
      const wp = npc.holder.position;
      const d = Math.hypot(wp.x - px, wp.z - pz);
      if (npc.def.kind === "figure" || npc.def.kind === "owl") {
        const target = Math.atan2(px - wp.x, pz - wp.z);
        const near = d < 4.5 || currentNpc === npc;
        const goal = near ? target : (npc.def.id === "kaizen" || npc.def.id === "cipher" ? Math.atan2(-wp.x, -7.6 - wp.z) : Math.PI);
        let diff = goal - npc.yaw; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        npc.yaw += diff * (1 - Math.exp(-5 * delta));
        npc.parts.fig.rotation.y = npc.yaw;
        npc.parts.fig.position.y = npc.vrmInst ? 0 : Math.sin(time * 1.6 + wp.x) * 0.012;
        if (npc.parts.wolf) npc.parts.wolf.rotation.y = npc.yaw;
        if (npc.parts.book) npc.parts.book.position.y = 1.12 + Math.sin(time * 2) * 0.03;
        if (npc.parts.owl) npc.parts.owl.position.y = 1.72 + Math.sin(time * 3 + 1) * 0.015;
      } else {
        npc.parts.orb.position.y = 1.5 + Math.sin(time * 2.1) * 0.08;
        npc.parts.ring.position.y = npc.parts.orb.position.y;
        npc.parts.ring.rotation.set(time * 0.9, time * 1.3, 0);
      }
      npc.marker.position.y = 2.55 + Math.sin(time * 2.6 + wp.z) * 0.08;
      const id = npc.def.id;
      const qid = resolve(npc, questState) || (id === "cipher" ? "cracked_signal" : null);
      const target = Object.entries(questState?.accepted || {}).some(([quest, q]) =>
        q.objective?.type === "talk" && (q.objective.npc === id ||
          id === "echo7" && q.objective.npc === "lumi" && quest !== COMPANION_QUEST));
      const mark = target ? "?" : questState?.available.includes(qid) ? "!" : "";
      npc.marker.visible = !busy() && !!mark;
      for (const c of npc.marker.children) c.visible = c.name === mark;
      const chip=npc.chip;
      if(chip){
        chip.dataset.mark=mark||"";
        let on=false;
        if(!busy()&&mark){
          tmp.set(wp.x, 2.08, wp.z).project(camera);
          const inFront=tmp.z>-1&&tmp.z<1&&tmp.x>-1.15&&tmp.x<1.15&&tmp.y>-1.2&&tmp.y<1.2;
          if(inFront && d<20){
            const sx=(tmp.x*0.5+0.5)*window.innerWidth;
            const sy=(-tmp.y*0.5+0.5)*window.innerHeight;
            const sc=Math.max(0.72, Math.min(1.25, 1.15-d/42));
            chip.textContent=mark;
            chip.style.transform=`translate(${sx}px,${sy}px) translate(-50%,-100%) scale(${sc})`;
            on=true;
          }
        }
        chip.dataset.on=on?"true":"false";
        if(!on) chip.textContent="";
      }
      npc.floor.material.opacity = 0.5 + Math.sin(time * 2.2) * 0.2;
      if (d < bestD && Math.abs(characterRoot.position.y-wp.y)<1.5) { best = npc; bestD = d; }
    }
    nearest = best;
    const showPrompt = Boolean(best) && !busy();
    interact.dataset.open = showPrompt ? "true" : "false";
    if (showPrompt) el.label.textContent = window.matchMedia("(pointer: coarse)").matches ? "Talk" : "Talk to " + best.def.label;
    if (cutscene) {
      cutscene.t = Math.min(cutscene.dur, cutscene.t + delta);
      const k = ease(cutscene.t / cutscene.dur);
      camera.position.lerpVectors(camFrom, camTo, k);
      lookNow.lerpVectors(lookFrom, lookTo, k);
      camera.lookAt(lookNow);
      controls.target.copy(lookNow);
      return { frozen: true, cutscene: true };
    }
    return { frozen: busy(), cutscene: false };
  }

  /* ---------- keyboard ---------- */
  window.addEventListener("keydown", (event) => {
    if (!active || document.body.classList.contains("fg-transition")) return;
    if (event.target?.matches?.("input, textarea, select, [contenteditable='true']")) return;
    const key = event.key.toLowerCase();
    if (busy()) {
      if (key === " " || key === "enter" || (key === "e" || key === "f")) { event.preventDefault(); if (!event.repeat) advance(); }
      else if (key === "escape" && cutscene) endCutscene();
      else if (/^[1-9]$/.test(key) && choiceList.length && !typing) pickChoice(Number(key) - 1);
    } else if ((key === "e" || key === "f") && nearest && !event.repeat && !cutscene) {
      event.preventDefault(); talk(nearest);
    }
  });

  return {
    enter, exit, update,
    setLocation(value){room=value;nearest=null;interact.dataset.open="false";},
    inspect(node){if(!busy()) {currentNpc=null;runNode(node);}},
    reposition(id,x,z){const n=npcs.find(n=>n.def.id===id);if(n)n.holder.position.set(x,heightAt(x,z),z);},
    busy: () => busy(),
    flags: () => flags,
    skip: () => endCutscene(),
    replayIntro: () => data && startCutscene("intro"),
    talkTo,
    npcPositions: () => npcs.map((n) => ({ id: n.def.id, kind: n.def.kind, room: n.def.room || null, visible: !!n.holder.visible && (!n.vrmInst || !!n.vrmInst.wrapper.visible), x: n.holder.position.x, y: n.holder.position.y, z: n.holder.position.z }))
  };
}
