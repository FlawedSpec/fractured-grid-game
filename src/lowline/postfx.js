/* World post-processing and quality tiers.
   high: bloom, half-res planar reflection for the wet ground, moon shadows, pixel ratio up to 1.75.
   Compact mobile: one finishing pass for glow and color, capped draw work, no second scene pass.
   Override with ?quality=low|high or the HUD "Gfx" chip (saved to localStorage). */
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { createRenderBudget, PHONE_BUDGET } from "./renderbudget.js";

const compactScreen=()=>matchMedia("(pointer: coarse)").matches || Math.min(innerWidth,innerHeight)<600;

export function pickQuality() {
  if(compactScreen())return "low";
  const q = new URLSearchParams(location.search).get("quality");
  if (q === "low" || q === "high") return q;
  try { const s = localStorage.getItem("fg-quality"); if (s === "low" || s === "high") return s; } catch {}
  const coarse = matchMedia("(pointer: coarse)").matches;
  const small = Math.min(innerWidth, innerHeight) < 600;
  return coarse || small ? "low" : "high";
}

const AUTOQ = new URLSearchParams(location.search).get("autoq") !== "0";


export function createPostFx({ THREE, renderer, scene, camera }) {
  let quality = pickQuality(), compact = compactScreen();
  let frameStats = {calls:0,triangles:0,trimmed:0,guarded:0};
  const budget = createRenderBudget(THREE,renderer,scene,camera);
  /* Session 21 perf fix: auto quality step-down (high -> low -> minimal) when the median frame time stays above ~45 ms (< ~22 fps). */
  let minimal = false;
  const fts = [], AQ = { last: 0, since: 0, bad: 0, frames: 0 };
  const size = new THREE.Vector2();
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: compact ? 0 : 4 }));
  const renderPass = new RenderPass(scene, camera);
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.66, 0.48, 0.84);
  const output = new OutputPass();
  const U=output.uniforms;
  U.fgInverseResolution={value:new THREE.Vector2(1,1)};
  U.fgGlow={value:0};
  output.material.fragmentShader=output.material.fragmentShader
    .replace("varying vec2 vUv;",`varying vec2 vUv;
      uniform vec2 fgInverseResolution;
      uniform float fgGlow;
      vec3 glowAt(vec2 p) {
        vec3 c = texture2D(tDiffuse, p).rgb;
        return c * smoothstep(0.72,1.55,max(c.r,max(c.g,c.b)));
      }`)
    .replace("// tone mapping",`
      if(fgGlow > 0.0) {
        vec2 a = fgInverseResolution * 3.3;
        vec2 b = fgInverseResolution * 7.4;
        vec3 haze = glowAt(vUv + vec2(a.x,0.0)) + glowAt(vUv - vec2(a.x,0.0))
          + glowAt(vUv + vec2(0.0,a.y)) + glowAt(vUv - vec2(0.0,a.y));
        haze += 0.45 * (glowAt(vUv+b) + glowAt(vUv-b) + glowAt(vUv+vec2(-b.x,b.y)) + glowAt(vUv+vec2(b.x,-b.y)));
        gl_FragColor.rgb += haze * fgGlow * 0.091;
      }
      float luma = dot(gl_FragColor.rgb,vec3(0.2126,0.7152,0.0722));
      float shadow = 1.0-smoothstep(0.04,0.42,luma);
      float light = smoothstep(0.20,1.8,luma);
      vec3 neutral = mix(vec3(luma),gl_FragColor.rgb,0.94+light*.11);
      neutral *= mix(vec3(0.95,1.03,1.10), vec3(1.04,1.015,0.955), light);
      gl_FragColor.rgb = neutral + vec3(0.009,0.011,0.019)*shadow;
      // tone mapping`);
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
    compact=compactScreen();
    const high = quality === "high"&&!compact;
    renderer.setPixelRatio(minimal ? 0.75 : high ? Math.min(devicePixelRatio || 1,1.75) : 1);
    bloom.enabled = !minimal&&!compact;
    U.fgGlow.value=compact&&!minimal?1:0;
    const gfx=document.querySelector("#gfx-toggle");
    if(gfx){gfx.disabled=compact;if(compact)gfx.title="Phone graphics use the mobile performance budget";else gfx.removeAttribute("title");}
    renderer.getSize(size);
    const pr = renderer.getPixelRatio();
    composer.setPixelRatio(pr); composer.setSize(size.x, size.y);
    U.fgInverseResolution.value.set(1/Math.max(1,size.x*pr),1/Math.max(1,size.y*pr));
    bloom.resolution.set(size.x * pr * (high ? 0.5 : 0.35), size.y * pr * (high ? 0.5 : 0.35));
    bloom.setSize(Math.round(size.x * pr * (high ? 0.5 : 0.35)), Math.round(size.y * pr * (high ? 0.5 : 0.35)));
    reflect.enabled = high;
    if (high) reflect.target.setSize(Math.round(size.x * pr * 0.5), Math.round(size.y * pr * 0.5));
    renderer.shadowMap.enabled = !compact;
    api.onChange?.(quality);
  }
  const api = {
    get quality() { return compact?"low":quality; },
    get compact() { return compact; },
    budget: PHONE_BUDGET,
    getFrameStats: ()=>({...frameStats}),
    reflect,
    bloom,
    setQuality(q) { if(compact)return; quality = q; try { localStorage.setItem("fg-quality", q); } catch {} apply(); },
    resize() { apply(); },
    render() {
      /* Session 21 perf: the half-res wet-ground reflection (a whole extra scene pass, ~40% of draw calls on High) is refreshed every other frame. */
      const oldReset=renderer.info.autoReset;
      renderer.info.autoReset=false;renderer.info.reset();
      try {
        let trim={trimmed:0,guarded:0};
        if(compact)trim=budget.draw(()=>composer.render());
        else{
          if (reflect.enabled && (reflect.skip = !reflect.skip)) renderReflection();
          composer.render();
        }
        const {calls,triangles}=renderer.info.render;
        frameStats={calls,triangles,...trim};
      } finally {renderer.info.autoReset=oldReset;}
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
        if (quality === "high"&&!compact) { quality = "low"; try { localStorage.setItem("fg-quality", "low"); } catch {} apply(); console.info("[fg] auto quality: high -> low (no shadows / reflection, half-res bloom)"); }
        else if (!minimal) { minimal = true; apply(); console.info("[fg] auto quality: low -> minimal (no bloom, 0.75x pixels)"); }
      }
    }
  };
  apply();
  return api;
}
