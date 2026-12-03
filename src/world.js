import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { addZoneDetails } from './zonedetails.js';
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
  /* CC0 night sky and concrete textures from Poly Haven. */
  const nightBackground = new THREE.Color("#090610");
  let skyTexture = null;
  let nightEnvironment = null;
  let environmentTarget = null;
  let assetsStarted = false;
  const plazaMaterial = new THREE.MeshStandardMaterial({
    color: "#777084", roughness: 0.86, metalness: 0,
    normalScale: new THREE.Vector2(0.75, 0.75),
    emissive: "#21182f", emissiveIntensity: 0.16
  });
  const surroundMaterial = plazaMaterial.clone();
  surroundMaterial.color.set("#40394e");
  const plazaFloor = outlinedMesh(new THREE.PlaneGeometry(30, 30), plazaMaterial, [0, -0.08, 0], null, false);
  plazaFloor.rotation.x = -Math.PI / 2;
  const surround = outlinedMesh(new THREE.PlaneGeometry(320, 320), surroundMaterial, [0, -0.10, 0], null, false);
  surround.rotation.x = -Math.PI / 2;
  /* Scale UVs rather than duplicate textures for the surrounding ground. */
  for (const [mesh, scale] of [[plazaFloor, 8], [surround, 320 / 30 * 8]]) {
    const uv = mesh.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * scale, uv.getY(i) * scale);
    mesh.geometry.setAttribute("uv2", uv.clone());
  }
  function applyNightSky() {
    /* Use the original equirectangular HDR for sharp stars; PMREM is filtered for IBL. */
    scene.background = skyTexture || nightBackground;
    scene.environment = nightEnvironment;
    scene.backgroundIntensity = 0.25;
    scene.backgroundBlurriness = 0;
    scene.environmentIntensity = 1.0;
  }
  function loadNightAssets() {
    if (assetsStarted) return;
    assetsStarted = true;
    const loader = new THREE.TextureLoader();
    const groundMaterials = [plazaMaterial, surroundMaterial];
    const maps = [
      ["large_floor_tiles_02_diff_2k.jpg", THREE.SRGBColorSpace, ["map"]],
      ["large_floor_tiles_02_nor_gl_2k.jpg", THREE.NoColorSpace, ["normalMap"]],
      ["large_floor_tiles_02_arm_2k.jpg", THREE.NoColorSpace, ["aoMap", "roughnessMap", "metalnessMap"]]
    ];
    for (const [file, colorSpace, slots] of maps) {
      loader.load("./assets/world/" + file, (texture) => {
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        texture.colorSpace = colorSpace;
        texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
        texture.needsUpdate = true;
        for (const material of groundMaterials) {
          for (const slot of slots) material[slot] = texture;
          if (slots.includes("metalnessMap")) material.metalness = 1;
          material.needsUpdate = true;
        }
      }, undefined, () => console.warn("Neon Plaza: missing " + file));
    }
    new HDRLoader().load("./assets/world/qwantani_night_puresky_2k.hdr", (texture) => {
      let pmrem;
      try {
        texture.mapping = THREE.EquirectangularReflectionMapping;
        pmrem = new THREE.PMREMGenerator(renderer);
        environmentTarget = pmrem.fromEquirectangular(texture);
        nightEnvironment = environmentTarget.texture;
        skyTexture = texture;
        if (active) applyNightSky();
      } catch (error) {
        texture.dispose();
        console.warn("Neon Plaza: HDR environment unavailable", error);
      } finally {
        if (pmrem) pmrem.dispose();
      }
    }, undefined, () => console.warn("Neon Plaza: night sky unavailable"));
  }
  const floorRing = new THREE.Mesh(new THREE.TorusGeometry(13.8, 0.035, 6, 128), new THREE.MeshBasicMaterial({
    color: "#a947ee",
    transparent: true,
    opacity: 0.8
  }));
  floorRing.rotation.x = Math.PI / 2;
  floorRing.position.y = -0.025;
  group.add(floorRing);
  /* Perimeter towers, with their repeated window slits instanced in one draw call. */
  const buildings = [
    [-12, 2.6, -10, 3.3, 5.2, 3.2],
    [-7, 3.5, -12, 3.6, 7, 3],
    [0, 2.4, -12, 4.2, 4.8, 3],
    [7, 3.1, -12, 3.4, 6.2, 3.5],
    [12, 2.5, -9, 3.4, 5, 3.2],
    [-12, 2.8, 10, 3.6, 5.5, 3.2],
    [-7, 3.3, 12, 4.2, 6.5, 3.2],
    [1, 2.5, 12, 3.6, 4.8, 3],
    [8, 2.8, 12, 4.2, 5.6, 3.4],
    [12, 2.5, 8, 3.2, 4.7, 3]
  ];
  buildings.forEach(([x, z, depth, width, height, length], index) => {
    const body = outlinedMesh(boxGeometry, index % 2 ? materials.buildingAlt : materials.building, [x, height / 2 - 0.06, depth], [width, height, length]);
    body.rotation.y = (index % 3) * 0.08;
    outlinedMesh(boxGeometry, materials.trim, [x, height - 0.12, depth], [width + 0.08, 0.12, length + 0.08], false);
  });
  const windowGeometry = new THREE.BoxGeometry(0.11, 0.48, 0.035);
  const windowMaterials = [materials.violet, materials.cyan, materials.magenta];
  const windowInstances = windowMaterials.map((material) => {
    const instance = new THREE.InstancedMesh(windowGeometry, material, 120);
    instance.count = 0;
    instance.frustumCulled = false;
    group.add(instance);
    return instance;
  });
  const temp = new THREE.Object3D();
  const counts = [0, 0, 0];
  buildings.forEach(([x, z, depth, width, height, length], buildingIndex) => {
    const columns = Math.max(2, Math.floor(width / 0.55));
    const rows = Math.max(2, Math.floor((height - 1) / 0.82));
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        if ((row + column + buildingIndex) % 3 === 0) continue;
        const colorIndex = (row + column + buildingIndex) % 3;
        const instance = windowInstances[colorIndex];
        const index = counts[colorIndex]++;
        if (index >= instance.instanceMatrix.count) continue;
        temp.position.set(x - width / 2 + 0.28 + column * 0.48, 0.55 + row * 0.78, depth + length / 2 + 0.035);
        temp.scale.set(1, 1, 1);
        temp.updateMatrix();
        instance.setMatrixAt(index, temp.matrix);
      }
    }
  });
  windowInstances.forEach((instance, index) => {
    instance.count = counts[index];
    instance.instanceMatrix.needsUpdate = true;
  });
  /* Holo-pylon and concentric rings. */
  outlinedMesh(new THREE.CylinderGeometry(0.9, 1.2, 0.24, 8), materials.trim, [0, 0.04, 0], null);
  outlinedMesh(new THREE.CylinderGeometry(0.16, 0.34, 3.6, 6), materials.pylon, [0, 1.92, 0], null);
  const pylonCore = outlinedMesh(new THREE.OctahedronGeometry(0.48, 0), materials.violet, [0, 3.2, 0], null);
  const pylonRing = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.025, 8, 48), new THREE.MeshBasicMaterial({
    color: "#49edf2"
  }));
  pylonRing.position.y = 3.15;
  pylonRing.rotation.x = Math.PI / 2.8;
  group.add(pylonRing);
  /* Floating shards share geometry and material through InstancedMesh. */
  const shardGeometry = new THREE.OctahedronGeometry(0.24, 0);
  const shardMaterial = new THREE.MeshToonMaterial({
    color: "#c56aff",
    gradientMap: toonGradient,
    emissive: "#8a32ca",
    emissiveIntensity: 1.2
  });
  const shardPositions = [
    [-3.5, 2.0, -2],
    [3.2, 2.6, -1.5],
    [-4.2, 1.6, 3],
    [4.4, 2.1, 3],
    [-2.2, 3.1, 4],
    [2.1, 2.8, 4.6],
    [-5.2, 2.4, -4.2],
    [5.1, 1.7, -4]
  ];
  const shards = new THREE.InstancedMesh(shardGeometry, shardMaterial, shardPositions.length);
  shards.frustumCulled = false;
  shardPositions.forEach((position, index) => {
    temp.position.set(...position);
    temp.rotation.set(index * 0.3, index * 0.7, index * 0.2);
    temp.updateMatrix();
    shards.setMatrixAt(index, temp.matrix);
  });
  group.add(shards);
  const worldLights = [new THREE.PointLight("#9d35ff", 45, 24, 2), new THREE.PointLight("#40e6ec", 30, 20, 2), new THREE.PointLight("#f244d2", 28, 18, 2)];
  worldLights[0].position.set(-7, 5, 1);
  worldLights[1].position.set(7, 4, -4);
  worldLights[2].position.set(2, 3, 8);
  worldLights.forEach((light) => group.add(light));
  const colliders = [{
    x: 0,
    z: 0,
    r: 1.35
  }, ...buildings.map(([x, , z, width, , length]) => ({
    x,
    z,
    hx: width / 2 + 0.25,
    hz: length / 2 + 0.25
  }))];
  const baseColliderCount = colliders.length;
  const story = createStory({ THREE, group, camera, controls, characterRoot, toonGradient, colliders, ui });
  let zoneDetails = null;
  let active = false;
  let figure = null;
  let moveX = 0;
  let moveY = 0;
  let yaw = 0;
  let walkAmount = 0;
  let joystickPointer = null;
  const keys = new Set();
  const playerRadius = 0.42;
  const bounds = 14.1;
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
    for (const collider of colliders) {
      if (collider.r) {
        if (Math.hypot(x - collider.x, z - collider.z) < collider.r + playerRadius) return true;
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
    zoneDetails = addZoneDetails(group, THREE, { toonGradient });
    colliders.push(...zoneDetails.colliders);
    creatorObjects.forEach((object) => {
      object.visible = false;
    });
    ui.bottomUI.hidden = true;
    ui.editor.hidden = true;
    ui.enterButton.hidden = true;
    ui.backButton.hidden = false;
    ui.hud.hidden = false;
    joystick.hidden = !window.matchMedia("(pointer: coarse)").matches;
    ui.hudHint.textContent = matchMedia("(pointer: coarse)").matches ? "Use the joystick" : "WASD to move";
    ui.hudHint.classList.remove("fade");
    window.clearTimeout(ui.hudHint.fadeTimer);
    ui.hudHint.fadeTimer = window.setTimeout(() => ui.hudHint.classList.add("fade"), 4200);
    characterRoot.position.set(2.6, 0.2, 3.1);
    characterRoot.rotation.set(0, 0, 0);
    if (figure) {
      figure.rotation.set(0, 0, 0);
      figure.scale.set(1, 1, 1);
      figure.visible = true;
      rig = figure.userData.vrmController ? null : buildRig(figure);
      gaitPhase = 0;
      runBlend = 0;
    }
    scene.fog = new THREE.FogExp2("#13091e", 0.013);
    camera.far = 200;
    camera.fov = 48;
    camera.updateProjectionMatrix();
    for (const [light, intensity] of saved.lights) {
      light.intensity = intensity * (light.isHemisphereLight ? 0.32 : light.isDirectionalLight ? 0.18 : 0.22);
    }
    applyNightSky();
    loadNightAssets();
    controls.target.set(2.6, 1.5, 3.1);
    controls.minDistance = 4.3;
    controls.maxDistance = 10;
    controls.minPolarAngle = 0.55;
    controls.maxPolarAngle = Math.PI * 0.48;
    camera.position.set(2.6, 2.8, 9.5);
    controls.update();
    cameraOffset.copy(camera.position).sub(controls.target);
    story.enter({ characterName });
  }

  function exit() {
    if (!active) return;
    active = false;
    story.exit();
    colliders.length = baseColliderCount;
    zoneDetails?.dispose();
    zoneDetails = null;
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
    ui.backButton.hidden = true;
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
    for (const [light, intensity] of saved.lights) light.intensity = intensity;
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
    zoneDetails?.update(delta, time);
    const st = story.update(delta, time);
    if (st.cutscene) {
      animateRig(delta, time, false, false);
      figure?.userData.vrmController?.update(delta, 0);
      pylonRing.rotation.z = time * 0.35;
      pylonCore.rotation.y = time * 0.5;
      shards.rotation.y = time * 0.045;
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
    const speed = run ? 5.2 : 2.8;
    if (moving) {
      const nx = inputX / inputLength;
      const ny = inputY / inputLength;
      const dx = (right.x * nx + forward.x * ny) * speed * delta;
      const dz = (right.z * nx + forward.z * ny) * speed * delta;
      const px = characterRoot.position.x;
      const pz = characterRoot.position.z;
      const nextX = THREE.MathUtils.clamp(px + dx, -bounds, bounds);
      const nextZ = THREE.MathUtils.clamp(pz + dz, -bounds, bounds);
      if (!collides(nextX, pz)) characterRoot.position.x = nextX;
      if (!collides(characterRoot.position.x, nextZ)) characterRoot.position.z = nextZ;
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
    characterRoot.position.y = 0.2;
    animateRig(delta, time, moving, run);
    figure?.userData.vrmController?.update(delta, moving ? (run ? 2 : 1) : 0);
    desiredTarget.set(characterRoot.position.x, 1.48, characterRoot.position.z);
    controls.target.lerp(desiredTarget, 1 - Math.exp(-5 * delta));
    cameraOffset.copy(camera.position).sub(controls.target);
    if (cameraOffset.length() < 4) cameraOffset.set(0, 1.6, 6);
    desiredCamera.copy(controls.target).add(cameraOffset);
    camera.position.lerp(desiredCamera, 1 - Math.exp(-5 * delta));
    pylonRing.rotation.z = time * 0.35;
    pylonCore.rotation.y = time * 0.5;
    shards.rotation.y = time * 0.045;
    floorRing.material.opacity = 0.62 + Math.sin(time * 1.7) * 0.16;
  }
  return {
    enter,
    exit,
    isActive: () => active,
    story,
    update,
    collides: (x, z) => collides(x, z),
    setFacing(a) { yaw = a; characterRoot.rotation.y = a; },
    resize() {}
  };
}
