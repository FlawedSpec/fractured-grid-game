/* World post-processing and quality tiers.
   high: bloom, half-res planar reflection for the wet ground, moon shadows, pixel ratio up to 1.75.
   low (auto on touch / small screens): half-res bloom only, no planar reflection or shadows, pixel ratio 1.
   Override with ?quality=low|high or the HUD "Gfx" chip (saved to localStorage). */
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

export function pickQuality() {
  const q = new URLSearchParams(location.search).get("quality");
  if (q === "low" || q === "high") return q;
  try { const s = localStorage.getItem("fg-quality"); if (s === "low" || s === "high") return s; } catch {}
  const coarse = matchMedia("(pointer: coarse)").matches;
  const small = Math.min(innerWidth, innerHeight) < 600;
  return coarse || small ? "low" : "high";
}

const AUTOQ = new URLSearchParams(location.search).get("autoq") !== "0";
const coarsePointer = matchMedia("(pointer: coarse)").matches;

export function createPostFx({ THREE, renderer, scene, camera }) {
  let quality = pickQuality();
  /* Session 21 perf fix: auto quality step-down (high -> low -> minimal) when the median frame time stays above ~45 ms (< ~22 fps). */
  let minimal = false;
  const fts = [], AQ = { last: 0, since: 0, bad: 0, frames: 0 };
  const size = new THREE.Vector2();
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
  const renderPass = new RenderPass(scene, camera);
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.62, 0.55, 0.82);
  const output = new OutputPass();
  composer.addPass(renderPass); composer.addPass(bloom); composer.addPass(output);

  /* Planar reflection for the y=0 ground (only the ground shader samples it). */
  const reflect = { target: new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }), matrix: new THREE.Matrix4(), cam: camera.clone(), enabled: false, hide: [] };
  const clipPlane = new THREE.Vector4(), q = new THREE.Vector4();
  const camPos = new THREE.Vector3(), look = new THREE.Vector3(), rot = new THREE.Matrix4(), tgt = new THREE.Vector3();
  const plane = new THREE.Plane();
  /* Mirror camera built like three's Reflector: reflect the eye and look target about y = 0. */
  function renderReflection() {
    const rc = reflect.cam;
    camPos.setFromMatrixPosition(camera.matrixWorld);
    if (camPos.y <= 0.01) return;
    rot.extractRotation(camera.matrixWorld);
    look.set(0, 0, -1).applyMatrix4(rot).add(camPos);
    rc.position.set(camPos.x, -camPos.y, camPos.z);
    tgt.set(look.x, -look.y, look.z);
    rc.up.set(0, 1, 0).applyMatrix4(rot); rc.up.y *= -1;
    rc.lookAt(tgt);
    rc.far = camera.far; rc.near = camera.near; rc.fov = camera.fov; rc.aspect = camera.aspect;
    rc.updateMatrixWorld(); rc.updateProjectionMatrix();
    reflect.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(rc.projectionMatrix).multiply(rc.matrixWorldInverse);
    plane.set(new THREE.Vector3(0, 1, 0), 0).applyMatrix4(rc.matrixWorldInverse);
    clipPlane.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const e = rc.projectionMatrix.elements;
    q.x = (Math.sign(clipPlane.x) + e[8]) / e[0]; q.y = (Math.sign(clipPlane.y) + e[9]) / e[5]; q.z = -1; q.w = (1 + e[10]) / e[14];
    clipPlane.multiplyScalar(2 / clipPlane.dot(q));
    e[2] = clipPlane.x; e[6] = clipPlane.y; e[10] = clipPlane.z + 1; e[14] = clipPlane.w;
    rc.projectionMatrixInverse.copy(rc.projectionMatrix).invert();
    for (const o of reflect.hide) o.visible = false;
    const prevTarget = renderer.getRenderTarget(), prevShadow = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(reflect.target); renderer.clear(); renderer.render(scene, rc);
    renderer.setRenderTarget(prevTarget); renderer.shadowMap.autoUpdate = prevShadow;
    for (const o of reflect.hide) o.visible = true;
  }
  function apply() {
    const high = quality === "high";
    renderer.setPixelRatio(minimal ? 0.75 : high ? Math.min(devicePixelRatio || 1, coarsePointer ? 1.5 : 1.75) : 1);
    bloom.enabled = !minimal;
    renderer.getSize(size);
    const pr = renderer.getPixelRatio();
    composer.setPixelRatio(pr); composer.setSize(size.x, size.y);
    bloom.resolution.set(size.x * pr * (high ? 0.5 : 0.35), size.y * pr * (high ? 0.5 : 0.35));
    bloom.setSize(Math.round(size.x * pr * (high ? 0.5 : 0.35)), Math.round(size.y * pr * (high ? 0.5 : 0.35)));
    reflect.enabled = high;
    if (high) reflect.target.setSize(Math.round(size.x * pr * 0.5), Math.round(size.y * pr * 0.5));
    renderer.shadowMap.enabled = true;
    api.onChange?.(quality);
  }
  const api = {
    get quality() { return quality; },
    reflect,
    bloom,
    setQuality(q) { quality = q; try { localStorage.setItem("fg-quality", q); } catch {} apply(); },
    resize() { apply(); },
    render() {
      /* Session 21 perf: the half-res wet-ground reflection (a whole extra scene pass, ~40% of draw calls on High) is refreshed every other frame. */
      if (reflect.enabled && (reflect.skip = !reflect.skip)) renderReflection();
      composer.render();
    },
    onChange: null,
    get minimal() { return minimal; },
    /* Compile (link) shader programs for everything currently visible against the composer's own render target, so the keys match the real frame. */
    precompile() {
      const prev = renderer.getRenderTarget();
      renderer.setRenderTarget(composer.readBuffer);
      try { return renderer.compileAsync(scene, camera); } finally { renderer.setRenderTarget(prev); }
    },
    /* Call once per rendered world frame. */
    autoTune(now) {
      if (!AUTOQ || document.hidden) { AQ.last = 0; return; }
      const dt = AQ.last ? now - AQ.last : 0; AQ.last = now;
      if (!AQ.since) { AQ.since = now; AQ.tick = now; }
      if (dt <= 0 || dt > 1500 || now - AQ.since < 6000) return; /* ignore the first 6 s (startup compile) and tab-switch gaps */
      fts.push(dt); if (fts.length > 120) fts.shift();
      if (now - AQ.tick < 1000 || fts.length < 20) return; /* evaluate once per second */
      AQ.tick = now;
      const med = [...fts].sort((a, b) => a - b)[fts.length >> 1];
      AQ.bad = med > 25 ? AQ.bad + 1 : 0; /* median frame > 25 ms = under ~40 fps */
      if (AQ.bad >= 3) { /* ... for 3 seconds in a row */
        AQ.bad = 0; fts.length = 0; AQ.since = now - 3000; AQ.tick = now;
        if (quality === "high") { quality = "low"; try { localStorage.setItem("fg-quality", "low"); } catch {} apply(); console.info("[fg] auto quality: high -> low (no shadows / reflection, half-res bloom)"); }
        else if (!minimal) { minimal = true; apply(); console.info("[fg] auto quality: low -> minimal (no bloom, 0.75x pixels)"); }
      }
    }
  };
  apply();
  return api;
}
