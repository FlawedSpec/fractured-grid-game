import { mountCompanions, COMPANION_QUEST } from "./companions/index.js";
import * as abilities from "./abilities/save.js";
import {mountBuilder} from "./abilities/builder.js";
import {createVfx} from "./abilities/vfx.js";
import {buildPowerDef} from "./abilities/runtime.js";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import { VRMAnimationLoaderPlugin, VRMLookAtQuaternionProxy, createVRMAnimationClip } from "@pixiv/three-vrm-animation";
import { loadEcho7Vrm } from "./echo7vrm.js";
import { loadKaizenVrm } from "./kaizenvrm.js";
import { loadCustomVrm } from "./customvrm.js";
import { createProceduralHair } from "./custom.js";
import { createPostFx } from "./lowline/postfx.js";
import { createCreatorFraming } from "./creatorframe.js";
import "./kaizenpower.js";
import { createEcho7 } from "./echo7.js";
import {
  CUSTOM_STORAGE_KEY, DEFAULT_CUSTOM_LOOK, EYE_COLOR_PRESETS, HAIR_COLOR_PRESETS, HAIRSTYLE_PRESETS, SKIN_TONE_PRESETS,
  createCustomFigure, applyCustomLook, loadCustomLook, saveCustomLook, randomCustomLook
} from "./custom.js";
import { createWorld } from "./world.js";
import { onQuestStart } from "./dialogue.js";
import { createQuests } from "./quest.js";
import { createWaypoint } from "./waypoint.js";
import { createCitizens } from "./citizens.js";
import { createTravel } from "./travel.js";
import { createMinimap } from "./minimap.js";
import { createShrines } from "./shrines.js";
import { createAmbient } from "./lowline/ambient.js";
import { createLowlineSound } from "./lowline/sound.js"; /* Session 44 */
import { createCombat } from "./combat.js";

const canvas = document.querySelector("#scene");
const status = document.querySelector("#status");
const editor = document.querySelector("#editor-panel");
const toggleEditor = document.querySelector("#editor-toggle");
const nameInput = document.querySelector("#name-input");
const bodyElement = document.body;
const enterButton = document.querySelector("#enter-world");
const settingsWrap = document.querySelector("#hud-settings-wrap");
const settingsButton = document.querySelector("#hud-settings");
const settingsPanel = document.querySelector("#hud-settings-panel");
const deleteCharacterBtn = document.querySelector("#delete-character");
const deleteConfirm = document.querySelector("#delete-confirm");
const deleteConfirmYes = document.querySelector("#delete-confirm-yes");
const deleteConfirmNo = document.querySelector("#delete-confirm-no");
const worldHud = document.querySelector("#world-hud");
const worldCharacter = document.querySelector("#world-character");
const worldHint = document.querySelector("#world-hint");
const joystick = document.querySelector("#joystick");
const joystickBase = document.querySelector("#joystick-base");
const joystickStick = document.querySelector("#joystick-stick");
const bottomUI = document.querySelector("#bottom-ui");

const scene = new THREE.Scene();
scene.background = new THREE.Color("#090610");
scene.fog = new THREE.FogExp2("#11091b", 0.035);
const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80);
camera.position.set(0, 2.35, 7.2);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, matchMedia("(pointer: coarse)").matches ? 1.5 : 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.enablePan = false;
controls.enableZoom = true;
controls.zoomSpeed = 0.8;
controls.rotateSpeed = 0.65;
controls.minDistance = 4.1;
controls.maxDistance = 10.5;
controls.minPolarAngle = 0.42;
controls.maxPolarAngle = Math.PI * 0.49;
controls.target.set(0, 1.55, 0);
controls.touches.ONE = THREE.TOUCH.ROTATE;
controls.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;

const toonGradient = new THREE.DataTexture(
  new Uint8Array([72,65,100,255,126,116,157,255,190,183,211,255,245,242,255,255]),
  4, 1, THREE.RGBAFormat
);
toonGradient.magFilter = THREE.NearestFilter;
toonGradient.minFilter = THREE.NearestFilter;
toonGradient.generateMipmaps = false;
toonGradient.needsUpdate = true;
const makeMaterial = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: toonGradient, ...extra });
const mats = { line: new THREE.MeshBasicMaterial({ color: "#21152f", side: THREE.BackSide }) };

const hemi = new THREE.HemisphereLight("#e9ddff", "#21152c", 2.0);
scene.add(hemi);
const keyLight = new THREE.DirectionalLight("#fff4ff", 3.0);
keyLight.position.set(-3.5, 6, 5);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.camera.left = -4;
keyLight.shadow.camera.right = 4;
keyLight.shadow.camera.top = 6;
keyLight.shadow.camera.bottom = -3;
scene.add(keyLight);
const violetFill = new THREE.PointLight("#9d35ff", 22, 9, 2);
violetFill.position.set(3, 2.1, -2.2);
scene.add(violetFill);
const pinkRim = new THREE.PointLight("#c646ff", 15, 8, 2);
pinkRim.position.set(-2.5, 3.2, -2.5);
scene.add(pinkRim);

const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshBasicMaterial({ color: "#0c0812" }));
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.04;
floor.receiveShadow = true;
scene.add(floor);
const platform = new THREE.Group();
scene.add(platform);
const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.28, 1.38, 0.18, 96, 1), new THREE.MeshToonMaterial({
  color: "#21152e", gradientMap: toonGradient, emissive: "#270d3b", emissiveIntensity: 0.55
}));
disc.position.y = 0.09;
disc.castShadow = true;
disc.receiveShadow = true;
platform.add(disc);
const discTop = new THREE.Mesh(new THREE.CircleGeometry(1.24, 96), new THREE.MeshBasicMaterial({ color: "#160f20" }));
discTop.rotation.x = -Math.PI / 2;
discTop.position.y = 0.185;
platform.add(discTop);
const ring = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.026, 8, 128), new THREE.MeshBasicMaterial({
  color: "#d15cff", transparent: true, opacity: 0.95
}));
ring.rotation.x = Math.PI / 2;
ring.position.y = 0.205;
platform.add(ring);
const innerRing = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.008, 6, 128), new THREE.MeshBasicMaterial({
  color: "#8f44df", transparent: true, opacity: 0.8
}));
innerRing.rotation.x = Math.PI / 2;
innerRing.position.y = 0.198;
platform.add(innerRing);
const grid = new THREE.GridHelper(28, 56, "#542c73", "#241a31");
grid.position.y = -0.03;
grid.material.transparent = true;
grid.material.opacity = 0.18;
scene.add(grid);

const characterRoot = new THREE.Group();
characterRoot.position.y = 0.2;
scene.add(characterRoot);
const figureOptions = { THREE, toonGradient, mats, makeMaterial };
const echo7 = createEcho7(figureOptions);
characterRoot.add(echo7);
const customFigure = createCustomFigure(figureOptions);
const initialLook = loadCustomLook();
applyCustomLook(customFigure, initialLook);
characterRoot.add(customFigure);
customFigure.visible = false;

let echoVrmFailed = false;
let echoVrm = null; /* skinned ECHO-7, set once loaded */
const echoFigure = () => echoVrm || echo7;
let kaizenVrm = null; /* skinned Kaizen, loaded on first use */
let kaizenLoading = null;
let customVrm = null;
let customVrmLoading = null;
const vrmDeps = { getProceduralHair: (style) => createProceduralHair(customFigure, style), THREE, GLTFLoader, VRMLoaderPlugin, VRMUtils, VRMAnimationLoaderPlugin, VRMLookAtQuaternionProxy, createVRMAnimationClip };
function ensureCustomVrm() {
  customVrmLoading ||= loadCustomVrm(vrmDeps).then(group => {
    customVrm = group; group.visible = false; characterRoot.add(group);
    group.userData.applyLook?.(customLook);
    if (!world.isActive()) setSelectedCharacter(selectedCharacter);
    return group;
  }).catch(error => { console.warn("Create Your Own VRM unavailable; keeping procedural fallback.", error); customVrmLoading = null; return null; });
  return customVrmLoading;
}
function ensureKaizen() {
  kaizenLoading ||= loadKaizenVrm(vrmDeps).then((group) => {
    kaizenVrm = group; group.visible = false; characterRoot.add(group); window.__kaizenVrm = group;
    if (!world.isActive()) setSelectedCharacter(selectedCharacter);
    return group;
  }).catch((error) => { console.warn("Kaizen failed to load", error); kaizenLoading = null; return null; });
  return kaizenLoading;
}
const currentFigure = () => selectedCharacter === "create" ? (customVrm || customFigure) : selectedCharacter === "kaizen" ? (kaizenVrm || echoFigure()) : echoFigure();
let currentVrm = null;
let vrmWrapper = null;
let selectedCharacter = "create";
let customLook = initialLook;
let statusTimer = 0;
let editorExpanded = false;

function statusForSelection() {
  if (selectedCharacter === "create") return `Fractured Grid · ${customLook.name.trim() || "Custom"}`;
  if (selectedCharacter === "kaizen") return kaizenVrm ? "Fractured Grid · Kaizen" : "Fractured Grid · Kaizen (loading…)";
  return "Fractured Grid · ECHO-7";
}
function refreshStatus() { status.textContent = statusForSelection(); }

function updateControlState() {
  document.querySelectorAll("[data-choice-group]").forEach((group) => {
    const key = group.dataset.choiceGroup;
    group.querySelectorAll("[data-value]").forEach((button) => {
      button.setAttribute("aria-pressed", button.dataset.value === customLook[key] ? "true" : "false");
    });
  });
  for (const [id, key] of [
    ["hair-color", "hairColor"], ["eye-color", "eyeColor"], ["skin-color", "skinTone"],
    ["outfit-primary", "outfitPrimary"], ["outfit-accent", "outfitAccent"], ["glow-color", "glowColor"]
  ]) document.getElementById(id).value = customLook[key];
  nameInput.value = customLook.name;
  document.querySelectorAll("[data-swatch-type]").forEach((button) => {
    const key = SWATCH_KEYS[button.dataset.swatchType];
    button.setAttribute("aria-pressed", button.dataset.color.toLowerCase() === customLook[key].toLowerCase() ? "true" : "false");
  });
}

function createChoiceButtons(container, presets) {
  for (const preset of presets) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "choice-button";
    button.dataset.value = preset.id;
    button.textContent = preset.label;
    container.append(button);
  }
}
createChoiceButtons(document.querySelector("#hairstyle-choices"), HAIRSTYLE_PRESETS);

function createSwatches(container, presets, type) {
  for (const preset of presets) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "swatch";
    button.dataset.color = preset.color;
    button.dataset.swatchType = type;
    button.style.setProperty("--swatch", preset.color);
    button.setAttribute("aria-label", preset.name);
    button.title = preset.name;
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => {
      customLook[SWATCH_KEYS[type]] = preset.color;
      updateControlState();
      persistLook();
    });
    container.append(button);
  }
}
createSwatches(document.querySelector("#hair-swatches"), HAIR_COLOR_PRESETS, "hair");
createSwatches(document.querySelector("#skin-swatches"), SKIN_TONE_PRESETS, "skin");
const SWATCH_KEYS = { hair: "hairColor", skin: "skinTone", eye: "eyeColor" };
createSwatches(document.querySelector("#eye-swatches"), EYE_COLOR_PRESETS, "eye");

function persistLook() {
  customLook.name = nameInput.value.slice(0, 16).trim();
  customLook = saveCustomLook(customLook);
  applyCustomLook(customFigure, customLook);
  customVrm?.userData.applyLook?.(customLook);
  updateControlState();
  if (selectedCharacter === "create") refreshStatus();
}
updateControlState();
document.querySelectorAll("[data-choice-group]").forEach((group) => {
  group.addEventListener("click", (event) => {
    const button = event.target.closest("[data-value]");
    if (!button) return;
    customLook[group.dataset.choiceGroup] = button.dataset.value;
    persistLook();
  });
});
for (const [id, key] of [
  ["hair-color", "hairColor"], ["eye-color", "eyeColor"], ["skin-color", "skinTone"],
  ["outfit-primary", "outfitPrimary"], ["outfit-accent", "outfitAccent"], ["glow-color", "glowColor"]
]) document.getElementById(id).addEventListener("input", (event) => {
  customLook[key] = event.target.value;
  persistLook();
});
nameInput.addEventListener("input", () => {
  customLook.name = nameInput.value.slice(0, 16);
  saveCustomLook(customLook);
  if (selectedCharacter === "create") refreshStatus();
});
nameInput.addEventListener("change", persistLook);
document.querySelector("#randomize").addEventListener("click", () => {
  customLook = randomCustomLook(customLook.name);
  nameInput.value = customLook.name;
  persistLook();
});
document.querySelector("#reset-look").addEventListener("click", () => {
  customLook = { ...DEFAULT_CUSTOM_LOOK };
  nameInput.value = customLook.name;
  persistLook();
});

function setEditorExpanded(expanded) {
  editorExpanded = expanded;
  editor.dataset.open = expanded ? "true" : "false";
  toggleEditor.textContent = expanded ? "Collapse" : "Customize";
  toggleEditor.setAttribute("aria-expanded", expanded ? "true" : "false");
  bodyElement.classList.toggle("editor-expanded", expanded);
  bodyElement.classList.toggle("editor-collapsed", !expanded);
}
toggleEditor.addEventListener("click", () => setEditorExpanded(!editorExpanded));
const characterButtons = [...document.querySelectorAll(".character-button")];

function setSelectedCharacter() {
 selectedCharacter="create"; echo7.visible=false; customFigure.visible=!customVrm; if(customVrm)customVrm.visible=true; else ensureCustomVrm();
 if(echoVrm)echoVrm.visible=false;if(kaizenVrm)kaizenVrm.visible=false;if(vrmWrapper)vrmWrapper.visible=false;
 editor.dataset.visible="true";editor.setAttribute("aria-hidden","false");bodyElement.classList.add("editor-visible");setEditorExpanded(true);refreshStatus();try{localStorage.setItem("fractured-grid-selected-character","create");}catch{}
}
function fitVrm(vrm) {
  const model = vrm.scene;
  model.position.set(0, 0, 0);
  const bounds = new THREE.Box3().setFromObject(model);
  const height = Math.max(bounds.max.y - bounds.min.y, 0.1);
  model.scale.setScalar(2.3 / height);
  const scaledBounds = new THREE.Box3().setFromObject(model);
  model.position.y -= scaledBounds.min.y;
  if (vrm.meta?.metaVersion === "0") VRMUtils.rotateVRM0(vrm);
  vrmWrapper = new THREE.Group();
  vrmWrapper.add(model);
  characterRoot.add(vrmWrapper);
  vrmWrapper.visible = false;
}
async function loadVrmFromQuery() {
  const vrmUrl = new URLSearchParams(window.location.search).get("vrm");
  if (!vrmUrl) return;
  try {
    status.textContent = "Loading character";
    const loader = new GLTFLoader();
    loader.register((parser) => new VRMLoaderPlugin(parser));
    const gltf = await loader.loadAsync(vrmUrl);
    currentVrm = gltf.userData.vrm;
    if (!currentVrm) throw new Error("The file did not contain a VRM avatar.");
    fitVrm(currentVrm);
    refreshStatus();
  } catch (error) {
    console.warn("Could not load the VRM model:", error);
    refreshStatus();
  }
}

const postfx = createPostFx({ THREE, renderer, scene, camera });
const world = createWorld({
  THREE, scene, camera, controls, renderer, toonGradient, makeMaterial, characterRoot,
  creatorObjects: [platform, floor, grid],
  ui: { enterButton, settingsButton: settingsWrap, backButton: settingsButton, hud: worldHud, hudHint: worldHint, joystick, joystickBase, stick: joystickStick, bottomUI, editor, quality: () => postfx.quality, moveScale:()=>combat.getMoveScale() }
});
/* Graphics chip in the world HUD: High (bloom + wet reflections + shadows) / Low (phones default). */
const gfxChip = document.querySelector("#gfx-toggle");
const difficultyChip = document.querySelector("#hud-difficulty");
function syncGfx() {
  if (gfxChip) gfxChip.textContent = postfx.quality === "high" ? "Gfx: High" : "Gfx: Low";
  const region = world.region;
  if (region) {
    region.setReflection(postfx.reflect.target.texture, postfx.reflect.matrix, postfx.reflect.enabled);
    region.moon.castShadow = postfx.quality === "high";
    postfx.reflect.hide = region.reflectHide;
  }
}
postfx.onChange = syncGfx;
gfxChip?.addEventListener("click", () => { postfx.setQuality(postfx.quality === "high" ? "low" : "high"); syncGfx(); });
difficultyChip?.addEventListener("click",()=>{const order=["Story","Normal","Hard"],cur=combat.getState().difficulty;combat.setDifficulty(order[(order.indexOf(cur)+1)%order.length]);syncDifficulty();});
window.__postfx = postfx;
let spawnOwner=null; const questEnemyIds=new Set();
function syncDifficulty(){const v=combat?.getState?.().difficulty||localStorage.getItem("fractured-grid-difficulty")||"Normal";if(difficultyChip)difficultyChip.textContent="Difficulty: "+v;}
function routeEvent(ev) {
  if(ev.type==="playerTeleport"){controls.target.x+=ev.dx;controls.target.z+=ev.dz;return;} /* Session 23: camera follows respawns */
  if(ev.type==="clearQuestEnemies"){pendingSpawn=null;combat.clearEnemies();questEnemyIds.clear();spawnOwner=null;return;}
  if(ev.type==="objectiveComplete" && ev.objective?.type==="goto")combat?.setCheckpoint({x:ev.objective.x,z:ev.objective.z},ev.objective.room||world.room||null);
  if(ev.type==="objectiveRetry"){
    if(["stealth","escape"].includes(ev.objective?.type)){
      /* Session 23 fix: the stealth / escape retry start sits a few metres from the objective, so only snap there when the player
         is near it. A spotted event from an unrelated enemy while the player is far away no longer teleports them across the map. */
      const cp=combat.getCheckpoint(), sx=ev.objective.start?.x??cp.x, sz=ev.objective.start?.z??cp.z;
      const ox=Number.isFinite(ev.objective.x)?ev.objective.x:sx, oz=Number.isFinite(ev.objective.z)?ev.objective.z:sz;
      if(Math.hypot(characterRoot.position.x-ox,characterRoot.position.z-oz)<=30){const dx=sx-characterRoot.position.x,dz=sz-characterRoot.position.z;characterRoot.position.x=sx;characterRoot.position.z=sz;camera.position.x+=dx;camera.position.z+=dz;controls.target.x+=dx;controls.target.z+=dz;}
    }
    return;
  }
  if (ev.type === "spawnEnemies") {
    pendingSpawn = ev;
    flushSpawn();
    return;
  }
  combat.onQuestEvent(ev);
  if (ev.type === "special") quests.notify({ type: "cast", power: ev.power }); /* Session 41: ability training objective */
  if (ev.type === "defeat") quests.notify({...ev,quest:questEnemyIds.has(ev.id)?spawnOwner:null});
  if(ev.type==="playerDown") quests.notify({type:"objectiveFailed",reason:"playerDown"});
  if(ev.type==="spotted") quests.notify(ev);
  if(ev.type==="bossWithdraw"){const w=document.createElement("div");w.className="fg-hud fg-toast big";w.innerHTML='<span class="k">ERASURE DIVISION</span><span class="m">The Redactor withdraws into the static.</span>';w.style.cssText="position:fixed;left:50%;top:26%;transform:translateX(-50%);z-index:40;pointer-events:none";document.body.append(w);setTimeout(()=>w.remove(),4200);}
  if(ev.type==="questComplete" && ev.id==="i_chose"){const screen=document.createElement("div");screen.className="fg-hud fg-toast big";screen.innerHTML='<span class="k">INCOMING BROADCAST · DIRECTOR HALCYON VOSS</span><span class="m">You have drawn my attention. Continue, and the Grid will remember.</span>';screen.style.cssText="position:fixed;left:50%;top:34%;transform:translateX(-50%);z-index:40;pointer-events:none";document.body.append(screen);setTimeout(()=>screen.remove(),6200);}
  if (ev.type === "interact") world.story.talkTo(ev.npc);
  const flags = world.story.flags();
  if (flags && ev.type === "objectiveChanged" && ev.id === "cracked_signal") {
    if (ev.step >= 3) flags.set("drones_cleared", true);
  }
  if(flags && ev.type==="questComplete")flags.set(ev.id+"_complete",true);
 if(ev.type==="questComplete")refreshAbilities();
  if (flags && ev.type === "questComplete" && ev.id === "cracked_signal") {
    flags.set("drones_cleared", true);
    flags.set("cracked_signal_complete", true);
  }
}
let pendingSpawn = null;
/* Session 22 fix: authored spawn points that sit inside a prop/shell collider are nudged to the nearest clear spot. */
function clearSpot(pos){
  if(!pos||!Number.isFinite(pos.x)||!world.collides(pos.x,pos.z))return pos;
  for(let r=0.6;r<=3.6;r+=0.6)for(let k=0;k<12;k++){const a=k*Math.PI/6,x=pos.x+Math.cos(a)*r,z=pos.z+Math.sin(a)*r;if(!world.collides(x,z))return {x,z};}
  return pos;
}
function flushSpawn() {
  if (!pendingSpawn) return;
  if (world.story?.busy()) return;
  const ev=pendingSpawn; combat.clearAmbient(); spawnOwner=ev.quest;questEnemyIds.clear();
  for(let i=0;i<ev.count;i++){const a=i*2*Math.PI/ev.count;const pos=ev.points?.[i]||{x:ev.at.x+Math.cos(a)*ev.at.radius,z:ev.at.z+Math.sin(a)*ev.at.radius};const e=combat.spawn(ev.enemy,clearSpot(pos),{points:ev.points||ev.path,quest:true});if(e)questEnemyIds.add(e.id);}

  pendingSpawn = null;
}
function syncStoryFlags(def, state) {
  const flags = world.story.flags();
  if (!flags || !state) return;
  if (state.done?.includes("cracked_signal")) {
    flags.set("drones_cleared", true);
    flags.set("cracked_signal_complete", true);
    return;
  }
  if (!state.accepted?.cracked_signal || !def) return;
  flags.set("quest_cracked_signal_started",true);
  if (state.accepted.cracked_signal.step >= 3) flags.set("drones_cleared", true);
}
function queueResumeSpawn(def,state) { /* The quest engine reconciles the remaining scoped enemies on update. */ }
const quests = createQuests({ scene, THREE, ui: { hud: worldHud }, onEvent: routeEvent, talkMode: "external", heightAt:(x,z)=>world.heightAt(x,z) });
const combat = createCombat({ scene, THREE, camera, player: characterRoot, canvas, toonGradient,
  collides: world.collides, setFacing: world.setFacing, ui: { backButton: settingsButton }, onEvent: routeEvent, bounds: 68, respawn:{x:2.6,z:3.1}, roomOf:()=>world.room||null,
  animator: () => (selectedCharacter === "kaizen" ? kaizenVrm : selectedCharacter === "create" ? customVrm : echoVrm)?.userData.vrmController });
const companions = mountCompanions({THREE, scene, world, quests, player: characterRoot, toonGradient});
window.__companions = companions;
onQuestStart(({ title }) => {
  worldHint.textContent = "New quest: " + title;
  worldHint.classList.remove("fade");
  window.clearTimeout(worldHint.fadeTimer);
  worldHint.fadeTimer = window.setTimeout(() => worldHint.classList.add("fade"), 6000);
});
window.addEventListener("talk", (event) => {
  const npc = event.detail?.npc;
  if (npc) quests.notify({ type: "talk", npc });
});
enterButton.addEventListener("click", async () => {
 if(!abilities.getState().created){setEditorExpanded(true);builder.open("Abilities","Build your starting ability");return;}
  if (selectedCharacter === "create" && !customVrm) { enterButton.disabled = true; await ensureCustomVrm(); enterButton.disabled = false; }
  const figure = currentFigure();
  const characterName = selectedCharacter === "create" ? (customLook.name.trim() || "Custom") : selectedCharacter === "kaizen" ? "Kaizen" : "ECHO-7";
  if (vrmWrapper) vrmWrapper.visible = false;
  echo7.visible = figure === echo7;
  if (echoVrm) echoVrm.visible = figure === echoVrm;
  if (kaizenVrm) kaizenVrm.visible = figure === kaizenVrm;
  customFigure.visible = figure === customFigure;
  if (customVrm) customVrm.visible = figure === customVrm;
  worldCharacter.textContent = characterName;
  bodyElement.classList.add("world-mode");
  await Promise.all(["cracked_signal","spare_light","offline_delivery","names_under_paint","above_the_noise","white_eye_patrol","missing_beat","missing_glyph","unfinished_sentence","false_footprints","a_voice_not_an_order","listening_wall","knowledge_shared","heat_of_the_hunt","not_alone","permission_to_leave","i_chose", "skyrail_practice", COMPANION_QUEST].map(id=>quests.load("./src/quests/"+id+".json")));
  world.enter({ figure, characterName });
  lastCombatRoom=world.room;
  refreshAbilities();
  combat.setCheckpoint({x:2.6,z:3.1},null); syncDifficulty();
  combat.setActive(true);
  quests.setActive(true);
  Promise.all(["cracked_signal","spare_light","offline_delivery","names_under_paint","above_the_noise","white_eye_patrol","missing_beat","missing_glyph","unfinished_sentence","false_footprints","a_voice_not_an_order","listening_wall","knowledge_shared","heat_of_the_hunt","not_alone","permission_to_leave","i_chose", "skyrail_practice", COMPANION_QUEST].map(id=>quests.load("./src/quests/"+id+".json"))).then(([def]) => {
    refreshAbilities();
    syncStoryFlags(def, quests.getState());
    queueResumeSpawn(def, quests.getState());
  }).catch((error) => console.warn("Quest data unavailable", error));
});
function setSettingsOpen(open) {
  const on = !!open;
  if (settingsPanel) settingsPanel.hidden = !on;
  settingsButton?.setAttribute("aria-expanded", on ? "true" : "false");
  if (!on && deleteConfirm) deleteConfirm.hidden = true;
}
function leaveWorld() {
  if (world.isActive()) world.exit();
  combat.setActive(false);
  quests.setActive(false);
  companions.leave();
  pendingSpawn = null;
  bodyElement.classList.remove("world-mode");
  setSettingsOpen(false);
}
function wipeCharacterAndReturn() {
 companions.clear();
 abilities.clear();builder.reset();
  try {
    localStorage.removeItem("fractured-grid-selected-character");
    localStorage.removeItem("fractured-grid-quests-v2");
    localStorage.removeItem("fractured-grid-quests-v1");
    localStorage.removeItem("fractured-grid-story-flags");
    localStorage.removeItem(CUSTOM_STORAGE_KEY);
  } catch { /* Storage may be blocked. */ }
  quests.reset();
  world.story.flags()?.reset?.();
  customLook = { ...DEFAULT_CUSTOM_LOOK };
  applyCustomLook(customFigure, customLook);
  customVrm?.userData.applyLook?.(customLook);
  updateControlState();
  leaveWorld();
  setSelectedCharacter("echo7");
}
settingsButton?.addEventListener("click", (event) => {
  event.stopPropagation();
  setSettingsOpen(settingsPanel?.hidden);
});
deleteCharacterBtn?.addEventListener("click", (event) => {
  event.stopPropagation();
  if (deleteConfirm) deleteConfirm.hidden = false;
});
deleteConfirmNo?.addEventListener("click", (event) => {
  event.stopPropagation();
  if (deleteConfirm) deleteConfirm.hidden = true;
});
deleteConfirmYes?.addEventListener("click", (event) => {
  event.stopPropagation();
  wipeCharacterAndReturn();
});
document.addEventListener("pointerdown", (event) => {
  if (!settingsPanel || settingsPanel.hidden) return;
  if (settingsWrap?.contains(event.target)) return;
  setSettingsOpen(false);
});
window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && settingsPanel && !settingsPanel.hidden) setSettingsOpen(false);
});

const previewVfx=createVfx({THREE,scene});
const builder=mountBuilder({preview(b){previewVfx.clear();const ry=characterRoot.rotation.y;previewVfx.demo(b.form,{x:characterRoot.position.x,z:characterRoot.position.z,fx:Math.sin(ry),fz:Math.cos(ry),tint:b.tint});},onConfirm(){refreshAbilities();}});
function refreshAbilities(){abilities.evaluate(quests.getState().done,msg=>{const n=document.createElement('div');n.className='fg-hud fg-toast big';n.textContent=msg;n.style.cssText='position:fixed;top:22%;left:50%;transform:translateX(-50%);z-index:40;text-align:center;max-width:86vw';document.body.append(n);setTimeout(()=>n.remove(),4000);},costs=>[...costs].sort((a,b)=>b.level-a.level)[0].id);const a=abilities.getState();if(a.created){const m=a.mastery||0;combat.setLoadout([buildPowerDef(a.abilities.a1,a.tiers.a1,a.eased.a1,{key:'q',label:'A1',mastery:m}),a.abilities.a2?buildPowerDef(a.abilities.a2,a.tiers.a2||1,a.eased.a2||[],{key:'r',label:'A2',mastery:m}):null,a.abilities.a3?buildPowerDef(a.abilities.a3,a.tiers.a3||1,a.eased.a3||[],{key:'t',label:'A3',mastery:m}):null]);}}
window.__abilities={getState:abilities.getState,evaluate:refreshAbilities,setBuild:abilities.setBuild};
setSelectedCharacter();refreshAbilities();await loadVrmFromQuery();
window.__world = world; window.__renderer = renderer; window.__scene = scene;
window.__cam = camera;
window.__controls = controls;
window.__characterRoot = characterRoot;
window.__customVrm = () => customVrm;
window.__quests = quests;
const shrines = createShrines({ THREE, scene, world, characterRoot, toonGradient, abilities, onAttuned: () => refreshAbilities() }); /* Session 39: Resonance Shrines */
combat.setOnLockedTap((slotNum) => shrines.guideToSlot(slotNum));
const waypoint = createWaypoint({ camera, characterRoot, quests, combat, world, shrines });
window.__combat = combat;
const ambient = createAmbient({ THREE, scene, world, characterRoot, combat }); /* Session 42: ambient routines + reactive world states */
const lowlineSound = createLowlineSound({ world, characterRoot }); /* Session 44: Lowline sound layer */
const citizens = createCitizens({ THREE, scene, world, characterRoot, camera, combat }); /* Session 33: ambient citizens */
const travel = createTravel({ THREE, scene, world, characterRoot, camera, controls, story: world.story }); /* Session 34: transit gates + enter markers */
const minimap = createMinimap({ world, characterRoot, camera, quests, combat, shrines }); /* Session 36: live minimap */
const clock = new THREE.Clock();
const initialY = characterRoot.position.y;
function resize() {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, matchMedia("(pointer: coarse)").matches ? 1.5 : 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  world.resize();
  postfx.resize();
}
window.addEventListener("resize", resize, { passive: true });
resize();

/* Session 28: frame the creator preview in the screen area not covered by the editor (phone bottom sheet / side panel). */
const creatorFraming = createCreatorFraming({ camera, controls, characterRoot, getFigure: () => customVrm || customFigure, isWorldActive: () => world.isActive(), editor });
window.__creatorFraming = creatorFraming;
/* Session 28: eye-colour editing zooms the creator preview to the face; any other look option returns to full body. */
{
  const eyeCtl = document.querySelector("#eye-color")?.closest(".control");
  const lookRoot = document.querySelector("#editor-body");
  const isEye = (t) => !!(eyeCtl && t instanceof Node && eyeCtl.contains(t)) || !!(t instanceof Element && t.closest('[data-swatch-type="eye"]'));
  const onLook = (e) => { if (isEye(e.target)) creatorFraming.focusFace(0); else if (e.target instanceof Element && e.target.closest(".control, .ability-tabs")) creatorFraming.focusBody(); };
  lookRoot?.addEventListener("pointerdown", onLook, true);
  lookRoot?.addEventListener("input", onLook, true);
  lookRoot?.addEventListener("focusin", onLook, true);
  document.querySelector(".editor-header")?.addEventListener("click", (e) => { if (e.target instanceof Element && e.target.closest('[data-tab]')) creatorFraming.focusBody(); }, true);
}
let lastCombatRoom = null;
function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.05);
  previewVfx.tick(delta);
  const time = clock.elapsedTime;
  if (world.isActive()) {
    world.update(delta, time);
    const roomNow=world.room;
    if(roomNow!==lastCombatRoom && world.isActive()){
      if(roomNow)combat.setCheckpoint({x:characterRoot.position.x,z:characterRoot.position.z},roomNow);
      else if(lastCombatRoom && !world.collides(characterRoot.position.x,characterRoot.position.z))combat.setCheckpoint({x:characterRoot.position.x,z:characterRoot.position.z},null);
      lastCombatRoom=roomNow;
    }
    const busy = world.story.busy();
    combat.setPaused(busy || companions.editing);
    if (!busy) flushSpawn();
    combat.update(delta, time);
    quests.update(delta, characterRoot.position);
    companions.update(delta, time);
  } else {
    if (currentVrm && vrmWrapper?.visible) currentVrm.update(delta);
    const visibleFigure = currentFigure();
    visibleFigure.userData.vrmController?.update(delta, 0);
    characterRoot.position.y = initialY + Math.sin(time * 1.5) * 0.018;
    visibleFigure.rotation.y = Math.sin(time * 0.55) * 0.018;
    visibleFigure.rotation.z = Math.sin(time * 0.75) * 0.006;
    visibleFigure.scale.y = 1 + Math.sin(time * 2.1) * 0.003;
    ring.material.opacity = 0.72 + Math.sin(time * 2.1) * 0.2;
    controls.update();
  }
  waypoint?.update(); /* Session 31: quest guide marker / edge arrow */
  citizens.update(delta); /* Session 33: citizens of the Grid */
  ambient.update(delta, time); /* Session 42 */
  lowlineSound.update(delta); /* Session 44 */
  travel.update(delta); /* Session 34: transit gates + enter markers */
  shrines.update(delta, time); /* Session 39: Resonance Shrines */
  minimap.update(delta); /* Session 36: live minimap */
  creatorFraming.update(); /* Session 28: frames the creator preview; clears the view offset once the world is active */
  if (world.isActive()) {
    if (!syncedRegion && world.region) { syncedRegion = true; syncGfx(); world.warmInteriors(() => postfx.precompile()); }
    const shake=combat.getShake();
    const sx=Math.sin(time*91)*shake*.65, sy=Math.cos(time*73)*shake*.35;
    camera.position.x+=sx;camera.position.y+=sy;
    try { postfx.render(); } finally { camera.position.x-=sx;camera.position.y-=sy; }
    postfx.autoTune(performance.now());
  } else renderer.render(scene, camera);
}
let syncedRegion = false;
animate();
