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

export function createPostFx({ THREE, renderer, scene, camera }) {
  let quality = pickQuality();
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
    renderer.setPixelRatio(high ? Math.min(devicePixelRatio || 1, 1.75) : 1);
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
      if (reflect.enabled) renderReflection();
      composer.render();
    },
    onChange: null
  };
  apply();
  return api;
}
