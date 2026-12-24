import { createInteriors } from "./interiors.js";
import { buildLowline } from "./lowline/region.js";
import { RADIUS, NPC_ANCHORS } from "./lowline/layout.js";
import { createStory } from './dialogue.js';

export function createWorld({
  THREE,
  scene,
  camera,
  controls,
  renderer,
  toonGradient,
  makeMaterial,
  characterRoot,
  creatorObjects,
  ui
}) {
  const group = new THREE.Group();
  group.name = "Neon Plaza · Fractured Grid";
  group.visible = false;
  scene.add(group);
  const boxGeometry = new THREE.BoxGeometry(1, 1, 1);
  const outlineMaterial = new THREE.MeshBasicMaterial({
    color: "#160d22",
    side: THREE.BackSide
  });
  const toon = (color, extra = {}) => makeMaterial(color, extra);
  const materials = {
    building: toon("#171221"),
    buildingAlt: toon("#21152e"),
    trim: toon("#38224d", {
      emissive: "#742dba",
      emissiveIntensity: 0.55
    }),
    violet: toon("#b64cff", {
      emissive: "#922de9",
      emissiveIntensity: 1.5
    }),
    cyan: toon("#48e8ec", {
      emissive: "#13b7cb",
      emissiveIntensity: 1.5
    }),
    magenta: toon("#ef50cf", {
      emissive: "#aa238c",
      emissiveIntensity: 1.4
    }),
    pylon: toon("#302044", {
      emissive: "#56218c",
      emissiveIntensity: 0.8
    })
  };

  function outlinedMesh(geometry, material, position, scale, outline = true) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    if (scale) mesh.scale.set(...scale);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    group.add(mesh);
    if (outline) {
      const hull = new THREE.Mesh(geometry, outlineMaterial);
      hull.position.copy(mesh.position);
      hull.scale.copy(mesh.scale).multiplyScalar(1.025);
      hull.renderOrder = -1;
      group.add(hull);
    }
    return mesh;
  }
  /* Session 15: the whole district (Lowline / Neon Plaza, radius 57) comes from lowline/region.js.
     It is built on first enter and kept; its colliders stay at the front of the shared array. */
  let region = null;
  let interiors = null;
  const colliders = [];
  let baseColliderCount = 0;
  let heightNow = 0;
  const story = createStory({ THREE, group, camera, controls, characterRoot, toonGradient, colliders, ui, heightAt: (x,z)=>region?.heightAt(x,z)??0 });
  let active = false;
  let figure = null;
  let moveX = 0;
  let moveY = 0;
  let yaw = 0;
  let walkAmount = 0;
  let joystickPointer = null;
  const keys = new Set();
  const playerRadius = 0.42;
  const joystick = ui.joystick;
  const stick = ui.stick;
  const joystickBase = ui.joystickBase;
  const saved = {};
  const savedCameraPosition = new THREE.Vector3();
  const desiredTarget = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const desiredCamera = new THREE.Vector3();
  const cameraOffset = new THREE.Vector3();
  const joystickRange = 42;

  function keyDown(event) {
    if (!active) return;
    const target = event.target;
    if (target?.matches?.("input, textarea, select, [contenteditable='true']")) return;
    const key = event.key.toLowerCase();
    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "shift"].includes(key)) {
      event.preventDefault();
      keys.add(key);
    }
  }

  function keyUp(event) {
    keys.delete(event.key.toLowerCase());
  }
  window.addEventListener("keydown", keyDown);
  window.addEventListener("keyup", keyUp);
  window.addEventListener("blur", () => keys.clear());

  function setStick(event) {
    const rect = joystickBase.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    const length = Math.hypot(dx, dy);
    const scale = Math.min(1, joystickRange / Math.max(length, 1));
    moveX = dx * scale / joystickRange;
    moveY = -dy * scale / joystickRange;
    stick.style.transform = `translate(${moveX * joystickRange}px, ${-moveY * joystickRange}px)`;
  }
  joystick.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    event.stopPropagation();
    joystickPointer = event.pointerId;
    joystick.setPointerCapture(event.pointerId);
    setStick(event);
  });
  joystick.addEventListener("pointermove", (event) => {
    if (event.pointerId !== joystickPointer) return;
    event.preventDefault();
    event.stopPropagation();
    setStick(event);
  });
  const releaseStick = (event) => {
    if (event.pointerId !== joystickPointer) return;
    joystickPointer = null;
    moveX = 0;
    moveY = 0;
    stick.style.transform = "translate(0, 0)";
  };
  joystick.addEventListener("pointerup", releaseStick);
  joystick.addEventListener("pointercancel", releaseStick);
  joystick.addEventListener("lostpointercapture", releaseStick);

  function collides(x, z) {
    /* Session 19: inside a room only the room walls block; the shared list already holds the outdoor shells (synced on build). */
    for (const collider of interiors?.current ? interiors.colliders : colliders) {
      if (!collider) continue;
      if (collider.r) {
        if (Math.hypot(x - collider.x, z - collider.z) < collider.r + playerRadius) return true;
      } else if (collider.c !== undefined) {
        const dx = x - collider.x, dz = z - collider.z;
        const lx = dx * collider.c - dz * collider.s, lz = dx * collider.s + dz * collider.c;
        if (Math.abs(lx) < collider.hx + playerRadius && Math.abs(lz) < collider.hz + playerRadius) return true;
      } else if (Math.abs(x - collider.x) < collider.hx + playerRadius && Math.abs(z - collider.z) < collider.hz + playerRadius) return true;
    }
    return false;
  }

  function saveControls() {
    savedCameraPosition.copy(camera.position);
    saved.target = controls.target.clone();
    saved.minDistance = controls.minDistance;
    saved.maxDistance = controls.maxDistance;
    saved.minPolarAngle = controls.minPolarAngle;
    saved.maxPolarAngle = controls.maxPolarAngle;
    saved.fog = scene.fog;
    saved.background = scene.background;
    saved.environment = scene.environment;
    saved.backgroundIntensity = scene.backgroundIntensity;
    saved.backgroundBlurriness = scene.backgroundBlurriness;
    saved.environmentIntensity = scene.environmentIntensity;
    saved.exposure = renderer.toneMappingExposure;
    saved.far = camera.far;
    saved.fov = camera.fov;
    /* The four creator lights are direct scene children; world lights are nested in group. */
    saved.lights = scene.children.filter((object) => object.isHemisphereLight || object.isDirectionalLight || object.isPointLight).map((light) => [light, light.intensity]);
  }


  /* ---- Procedural skeleton: groups the rigid toon meshes into hip/knee/shoulder/elbow pivots at runtime. ---- */
  let rig = null;
  const rigBox = new THREE.Box3();
  const rigCenter = new THREE.Vector3();
  const rigBase = new THREE.Vector3();
  let gaitPhase = 0;
  let runBlend = 0;

  function buildRig(fig) {
    fig.updateWorldMatrix(true, true);
    fig.getWorldPosition(rigBase);
    const mk = (parent, x, y, z) => {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      parent.add(g);
      return g;
    };
    const r = { fig, items: [], pivots: [], hip: {}, knee: {}, shoulder: {}, elbow: {} };
    for (const side of [-1, 1]) {
      r.hip[side] = mk(fig, side * 0.155, 1.14, 0);
      r.knee[side] = mk(r.hip[side], side * -0.005, -0.45, 0);
      r.knee[side].position.set(0, 0.69 - 1.14, 0);
      r.shoulder[side] = mk(fig, side * 0.3, 1.76, 0);
      r.elbow[side] = mk(r.shoulder[side], 0.09 * side, 1.48 - 1.76, 0.005);
      r.pivots.push(r.hip[side], r.shoulder[side]);
    }
    const objs = [];
    fig.traverse((o) => { if (o !== fig && (o.isMesh || o.isLight || o.parent && !o.isGroup && o.children.length === 0)) objs.push(o); });
    for (const o of objs) {
      if (o.parent === fig && r.pivots.includes(o)) continue;
      if (o.isMesh) {
        rigBox.setFromObject(o);
        if (rigBox.isEmpty()) continue;
        rigBox.getCenter(rigCenter);
        rigCenter.sub(rigBase);
      } else {
        o.getWorldPosition(rigCenter);
        rigCenter.sub(rigBase);
      }
      const side = rigCenter.x < 0 ? -1 : 1;
      const ax = Math.abs(rigCenter.x);
      let target = null;
      if (rigCenter.y < 1.12 && ax > 0.03) target = rigCenter.y < 0.68 ? r.knee[side] : r.hip[side];
      else if (ax > 0.25 && rigCenter.y > 1.1 && rigCenter.y < 1.9) target = rigCenter.y < 1.46 ? r.elbow[side] : r.shoulder[side];
      if (!target) continue;
      r.items.push([o, o.parent]);
      target.attach(o);
    }
    return r;
  }

  function releaseRig() {
    if (!rig) return;
    for (const g of [...Object.values(rig.hip), ...Object.values(rig.knee), ...Object.values(rig.shoulder), ...Object.values(rig.elbow)]) g.rotation.set(0, 0, 0);
    rig.fig.position.set(0, 0, 0);
    for (const [o, parent] of rig.items) parent.attach(o);
    for (const side of [-1, 1]) rig.fig.remove(rig.hip[side], rig.shoulder[side]);
    rig = null;
  }

  function animateRig(delta, time, moving, run) {
    if (!rig) return;
    const k = 1 - Math.exp(-8 * delta);
    runBlend += ((run && moving ? 1 : 0) - runBlend) * k;
    const w = walkAmount;
    gaitPhase += delta * (moving ? (7.4 + 4.2 * runBlend) * (0.6 + 0.4 * w) : 0);
    const breathe = Math.sin(time * 1.6);
    const legAmp = (0.5 + 0.5 * runBlend) * w;
    const armAmp = (0.42 + 0.55 * runBlend) * w;
    for (const side of [-1, 1]) {
      const ph = gaitPhase + (side > 0 ? 0 : Math.PI);
      const s = Math.sin(ph);
      const c = Math.cos(ph);
      /* Rotation about X with +Z forward: negative x-rotation swings the limb forward. */
      rig.hip[side].rotation.x = -s * legAmp + 0.02 * breathe * (1 - w);
      rig.knee[side].rotation.x = Math.max(0, c) * (0.7 + 0.8 * runBlend) * w + 0.0;
      rig.shoulder[side].rotation.x = s * armAmp + 0.03 * breathe * (1 - w);
      rig.shoulder[side].rotation.z = side * (0.05 + 0.02 * breathe * (1 - w));
      rig.elbow[side].rotation.x = -(0.15 + 0.5 * runBlend) * w - 0.08 * (1 - w) * (1 + breathe) * 0.5 - Math.max(0, -s) * 0.3 * runBlend * w;
    }
    rig.fig.rotation.x = -(0.04 + 0.12 * runBlend) * w;
    rig.fig.rotation.y = Math.sin(gaitPhase) * 0.07 * w;
    rig.fig.position.y = -Math.abs(Math.sin(gaitPhase)) * 0.0 + Math.abs(Math.cos(gaitPhase)) * (0.035 + 0.04 * runBlend) * w + breathe * 0.006 * (1 - w);
  }

  function enter({
    figure: selectedFigure,
    characterName
  }) {
    if (active) return;
    saveControls();
    active = true;
    figure = selectedFigure;
    group.visible = true;
    if (!region) {
      region = buildLowline({ THREE, renderer, toonGradient, quality: ui.quality?.() || "high", npcs: NPC_ANCHORS });
      group.add(region.root);
      colliders.unshift(...region.colliders);
      window.__region = region;
      interiors = createInteriors({THREE,group,region,characterRoot,camera,controls,story});
      /* interiors adds the Safehouse / Tea House outdoor shells to region.colliders after the copy above: keep the shared list in sync
         so leaving the world (colliders.length = baseColliderCount) never leaves holes or drops the shells. */
      for (const c of region.colliders) if (!colliders.includes(c)) colliders.push(c);
    }
    region.anchors.forEach(a=>a.visible=false);
    baseColliderCount = region.colliders.length;
    creatorObjects.forEach((object) => {
      object.visible = false;
    });
    ui.bottomUI.hidden = true;
    ui.editor.hidden = true;
    ui.enterButton.hidden = true;
    (ui.settingsButton || ui.backButton).hidden = false;
    ui.hud.hidden = false;
    joystick.hidden = !window.matchMedia("(pointer: coarse)").matches;
    ui.hudHint.textContent = matchMedia("(pointer: coarse)").matches ? "Use the joystick" : "WASD to move";
    ui.hudHint.classList.remove("fade");
    window.clearTimeout(ui.hudHint.fadeTimer);
    ui.hudHint.fadeTimer = window.setTimeout(() => ui.hudHint.classList.add("fade"), 4200);
    const hEnter = region ? region.heightAt(2.6, 3.1) : 0;
    heightNow = hEnter;
    characterRoot.position.set(2.6, hEnter, 3.1);
    characterRoot.rotation.set(0, 0, 0);
    if (figure) {
      figure.rotation.set(0, 0, 0);
      figure.scale.set(1, 1, 1);
      figure.visible = true;
      rig = figure.userData.vrmController ? null : buildRig(figure);
      gaitPhase = 0;
      runBlend = 0;
    }
    scene.fog = new THREE.FogExp2("#1d0d30", 0.0105);
    camera.far = 700;
    camera.fov = 52;
    camera.updateProjectionMatrix();
    for (const [light, intensity] of saved.lights) {
      light.intensity = 0; // the district brings its own hemisphere, moon, neon and lantern lights
      light.visible = false; /* Session 21 perf: zero-intensity lights still cost shader work per pixel; hide the creator lights while in the world (restored on exit). */
      if (light.castShadow) { light.userData.fgShadow = true; light.castShadow = false; }
    }
    scene.background = new THREE.Color("#0a0616");
    scene.environment = region.env;
    scene.environmentIntensity = 1;
    scene.backgroundIntensity = 1;
    renderer.toneMappingExposure = 1.05;
    controls.target.set(2.6, 1.85, 3.1);
    controls.minDistance = 4.3;
    controls.maxDistance = 10;
    controls.minPolarAngle = 0.55;
    controls.maxPolarAngle = Math.PI * 0.48;
    camera.position.set(2.6, 2.7, 10.2);
    controls.update();
    cameraOffset.copy(camera.position).sub(controls.target);
    story.enter({ characterName });
  }

  function exit() {
    if (!active) return;
    active = false;
    interiors?.reset();
    story.exit();
    colliders.length = baseColliderCount;
    releaseRig();
    keys.clear();
    moveX = 0;
    moveY = 0;
    joystickPointer = null;
    stick.style.transform = "translate(0, 0)";
    group.visible = false;
    creatorObjects.forEach((object) => {
      object.visible = true;
    });
    ui.bottomUI.hidden = false;
    ui.editor.hidden = false;
    ui.enterButton.hidden = false;
    (ui.settingsButton || ui.backButton).hidden = true;
    ui.hud.hidden = true;
    joystick.hidden = true;
    characterRoot.position.set(0, 0.2, 0);
    characterRoot.rotation.set(0, 0, 0);
    if (figure) {
      figure.rotation.set(0, 0, 0);
      figure.scale.set(1, 1, 1);
    }
    scene.fog = saved.fog;
    scene.background = saved.background;
    scene.environment = saved.environment;
    scene.backgroundIntensity = saved.backgroundIntensity;
    scene.backgroundBlurriness = saved.backgroundBlurriness;
    scene.environmentIntensity = saved.environmentIntensity;
    renderer.toneMappingExposure = saved.exposure;
    camera.far = saved.far;
    camera.fov = saved.fov;
    camera.updateProjectionMatrix();
    for (const [light, intensity] of saved.lights) { light.intensity = intensity; light.visible = true; if (light.userData.fgShadow) light.castShadow = true; }
    camera.position.copy(savedCameraPosition);
    controls.target.copy(saved.target);
    controls.minDistance = saved.minDistance;
    controls.maxDistance = saved.maxDistance;
    controls.minPolarAngle = saved.minPolarAngle;
    controls.maxPolarAngle = saved.maxPolarAngle;
    controls.update();
    figure = null;
  }

  function update(delta, time) {
    if (!active) return;
    if(!interiors?.current) region?.update(delta, time, camera);
    const st = story.update(delta, time);
    interiors?.update(delta);
    if(interiors?.transitioning) return;
    if (st.cutscene) {
      animateRig(delta, time, false, false);
      figure?.userData.vrmController?.update(delta, 0);
      return;
    }
    const keyX = (keys.has("d") || keys.has("arrowright") ? 1 : 0) - (keys.has("a") || keys.has("arrowleft") ? 1 : 0);
    const keyY = (keys.has("w") || keys.has("arrowup") ? 1 : 0) - (keys.has("s") || keys.has("arrowdown") ? 1 : 0);
    const inputX = st.frozen ? 0 : keyX || moveX;
    const inputY = st.frozen ? 0 : keyY || moveY;
    const inputLength = Math.hypot(inputX, inputY);
    const moving = inputLength > 0.08;
    controls.update();
    forward.set(controls.target.x - camera.position.x, 0, controls.target.z - camera.position.z);
    if (forward.lengthSq() < 0.001) forward.set(0, 0, -1);
    forward.normalize();
    right.set(-forward.z, 0, forward.x).normalize();
    const run = keys.has("shift") || (joystickPointer !== null && inputLength > 0.7);
    const speed = (run ? 5.2 : 2.8)*(ui.moveScale?.()??1);
    let actualSpeed = 0;
    if (moving) {
      const nx = inputX / inputLength;
      const ny = inputY / inputLength;
      const dx = (right.x * nx + forward.x * ny) * speed * delta;
      const dz = (right.z * nx + forward.z * ny) * speed * delta;
      const px = characterRoot.position.x;
      const pz = characterRoot.position.z;
      let nextX = px + dx, nextZ = pz + dz;
      const rr = Math.hypot(nextX, nextZ);
      if (rr > RADIUS) { nextX *= RADIUS / rr; nextZ *= RADIUS / rr; }
      if (!collides(nextX, pz)) characterRoot.position.x = nextX;
      if (!collides(characterRoot.position.x, nextZ)) characterRoot.position.z = nextZ;
      actualSpeed = delta > 1e-4 ? Math.hypot(characterRoot.position.x - px, characterRoot.position.z - pz) / delta : speed;
      const facingX = dx;
      const facingZ = dz;
      const targetYaw = Math.atan2(facingX, facingZ);
      let difference = targetYaw - yaw;
      difference = Math.atan2(Math.sin(difference), Math.cos(difference));
      yaw += difference * (1 - Math.exp(-9 * delta));
      characterRoot.rotation.y = yaw;
      walkAmount = Math.min(1, walkAmount + delta * (run ? 5 : 3.2));
    } else {
      walkAmount *= Math.exp(-5 * delta);
    }
    const hTarget = interiors?.current ? 0 : region ? region.heightAt(characterRoot.position.x, characterRoot.position.z) : 0;
    heightNow += (hTarget - heightNow) * (1 - Math.exp(-14 * delta));
    if (Math.abs(hTarget - heightNow) > 1.5) heightNow = hTarget;
    characterRoot.position.y = heightNow;
    region?.followShadow(characterRoot.position.x, characterRoot.position.z);
    animateRig(delta, time, moving, run);
    figure?.userData.vrmController?.update(delta, moving ? (run ? 2 : 1) : 0, actualSpeed);
    desiredTarget.set(characterRoot.position.x, 1.65 + heightNow, characterRoot.position.z);
    const targetYBefore = controls.target.y;
    controls.target.lerp(desiredTarget, 1 - Math.exp(-5 * delta));
    /* Session 41: coming down from the Skyrail deck the follow target drops, but the camera kept its old height, so the
       view turned into a dark overhead shot. Carry the camera down with the target when the player descends. */
    const targetDrop = controls.target.y - targetYBefore;
    if (targetDrop < 0 && !interiors?.current) camera.position.y += targetDrop;
    cameraOffset.copy(camera.position).sub(controls.target);
    if (cameraOffset.length() < 4 && !interiors?.current) cameraOffset.set(0, 1.6, 6); // interiors keep a closer follow camera
    desiredCamera.copy(controls.target).add(cameraOffset);
    camera.position.lerp(desiredCamera, 1 - Math.exp(-5 * delta));
    interiors?.clampCamera?.();
  }
  return {
    enter,
    exit,
    isActive: () => active,
    story,
    update,
    collides: (x, z) => collides(x, z),
    get room(){return interiors?.current?.id||null;},
    warmInteriors(compile){interiors?.warm?.(compile);},
    heightAt: (x, z) => interiors?.current ? 0 : region ? region.heightAt(x, z) : 0,
    get region() { return region; },
    setFacing(a) { yaw = a; characterRoot.rotation.y = a; },
    resize() {}
  };
}
