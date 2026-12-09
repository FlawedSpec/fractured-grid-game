/* Visual armor mounted on the normalized skeleton of the cloned enemy VRM. */
import { buildHeroEnemy } from "./heroenemy.js";
/* Prototype: procedural black-glass armor plates + mirrored visor + glass-eye sigil, attached to humanoid bones.
   attachArmor(THREE, vrm, kind, opts) -> { dispose() } ; kind: 'trooper' | 'enforcer' | 'redactor' | 'scout' */
export function attachArmor(T, vrm, kind, scale = 1, visual = null) {
  const hbRaw = (n) => vrm.humanoid.getNormalizedBoneNode(n);
  const isUnder = (o, root) => { let p = o; while (p) { if (p === root) return true; p = p.parent; } return false; };
  /* VRM 0.x models face -z in the normalized bone frame (three-vrm rotateVRM0 only spins the scene), so every plate lives under a PI-yawed holder: local +z = the body's front. */
  const holders = new Map();
  const hb = (n) => { const b = hbRaw(n); if (!b) return null; if (!holders.has(n)) { const h = new T.Group(); h.name = 'FG armor holder'; h.rotation.y = 0; /* 24b: yaw 0 = front plates on the body front (PI put the sigil on the back, confirmed by shots) */ b.add(h); holders.set(n, h); } return holders.get(n); };
  const owned = [];
  const armorOutlines = [];
  const own = (x) => (owned.push(x), x);
  function wire(mat) {
    if (!visual || !mat?.isMaterial) return mat;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.fgFlash = { value: 0 };
      shader.uniforms.fgDissolve = { value: 0 };
      shader.uniforms.fgGlow = { value: 0 };
      shader.uniforms.fgTint = { value: new T.Color("#ffffff") };
      mat.userData.fgShader = shader;
      const snip = `
          float fgArmorN = fract(sin(dot(floor(gl_FragCoord.xy * 0.5), vec2(12.9898,78.233))) * 43758.5453);
          if (fgArmorN < fgDissolve) discard;
          gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0), fgFlash);
          gl_FragColor.rgb += fgTint * fgGlow;
          if (fgDissolve > 0.0 && fgArmorN < fgDissolve + 0.09) gl_FragColor.rgb += vec3(0.3, 1.2, 1.8);
        `;
      /* three 0.180 has <opaque_fragment> (no <output_fragment>) */
      shader.fragmentShader = "uniform float fgFlash, fgDissolve, fgGlow; uniform vec3 fgTint;\n" +
        shader.fragmentShader.replace("#include <opaque_fragment>", "#include <opaque_fragment>\n" + snip);
    };
    mat.customProgramCacheKey = () => "fg-armor-v24b";
    return mat;
  }
  function syncMaterial(mat) {
    const u = mat?.userData?.fgShader?.uniforms;
    if (!u || !visual) return;
    u.fgFlash.value = visual.flash || 0;
    u.fgDissolve.value = visual.dissolve || 0;
    u.fgGlow.value = visual.glow || 0;
    u.fgTint.value.copy(visual.tint || new T.Color("#ffffff"));
  }
  let glass = own(wire(new T.MeshStandardMaterial({ color: '#171b29', metalness: 0.75, roughness: 0.22, emissive: '#07091a', emissiveIntensity: 1 })));
  const plate = own(wire(new T.MeshToonMaterial({ color: '#262c40', emissive: '#0a0d1a', emissiveIntensity: 1 })));
  const trim = own(wire(new T.MeshBasicMaterial({ color: new T.Color('#a855ff').multiplyScalar(2.0) })));
  const outline = own(wire(new T.MeshBasicMaterial({ color: '#06070c', side: T.BackSide })));
  const white = false; /* 24b: all humanoid enemies are dark; the Redactor is dark with light trim */
  // mirrored visor texture: sky-like gradient with a hard highlight streak
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 32; const g = cv.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 128, 0); gr.addColorStop(0, '#1b0f3a'); gr.addColorStop(.35, '#7a4fd6'); gr.addColorStop(.6, '#3fe6ff'); gr.addColorStop(1, '#0b1030'); g.fillStyle = gr; g.fillRect(0, 0, 128, 32);
  g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.moveTo(30, 0); g.lineTo(50, 0); g.lineTo(34, 32); g.lineTo(18, 32); g.fill();
  const visorTex = own(new T.CanvasTexture(cv)); visorTex.colorSpace = T.SRGBColorSpace;
  const mirror = own(wire(new T.MeshBasicMaterial({ map: visorTex })));
  function put(bone, geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, rot = [0, 0, 0], edge = true) {
    const parent = hb(bone); if (!parent) { geo.dispose(); return null; } own(geo);
    const m = new T.Mesh(geo, mat); m.onBeforeRender = () => syncMaterial(mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(...rot); m.name = 'FG armor'; parent.add(m);
    if (edge) { const o = new T.Mesh(geo, outline); o.onBeforeRender = () => syncMaterial(outline); o.scale.setScalar(1.07); m.add(o); armorOutlines.push(o); }
    return m;
  }
  const sph = (r = 1) => new T.SphereGeometry(r, 16, 10);
  const cap = (r, l) => new T.CapsuleGeometry(r, l, 4, 10);
  const cyl = (rt, rb, h) => new T.CylinderGeometry(rt, rb, h, 14);
  const hero = kind === "enforcer" || kind === "redactor";
  const slit = own(wire(new T.MeshBasicMaterial({ color: new T.Color(
    kind === "redactor" ? "#b7edff" : kind === "enforcer" ? "#a6cfff" : "#c58bff"
  ).multiplyScalar(hero ? 1.45 : 2.2) })));
  const finish = (detail = {}) => ({
    eyeMat: hero ? slit : mirror, tick: detail.tick,
    setQuality(high) { for (const o of armorOutlines) o.visible = !!high; },
    dispose() { for (const o of owned) o.dispose?.(); for (const h of holders.values()) h.removeFromParent(); }
  });
  if (hero) {
    const material = (color, emissive) => own(wire(new T.MeshToonMaterial({color, emissive, emissiveIntensity: .47})));
    return finish(buildHeroEnemy(T, {put, material, shell:plate, trim:slit,
      own, sync:syncMaterial, holder:hb, hasBone:n=>!!hbRaw(n)}, kind));
  }
  if (kind === 'trooper' || kind === 'scout') {
    // helmet: dark glossy shell covering hair + face, thin glowing slit visor
    put('head', sph(), glass, 0, 0.1, -0.005, 0.118, 0.134, 0.124);
    put('head', sph(), plate, 0, 0.005, 0.03, 0.078, 0.055, 0.075); // jaw / chin guard
    /* 24b: explicit glowing slit visor on the FRONT of the helmet (local -z of the head holder = body front) */
    put('head', new T.BoxGeometry(0.17, 0.026, 0.03), slit, 0, 0.088, -0.118, 1, 1, 1, [0, 0, 0], false);
    put('head', new T.BoxGeometry(0.2, 0.05, 0.02), plate, 0, 0.088, -0.104, 1, 1, 1, [0, 0, 0], false); // dark visor housing behind the slit
    // chest plate + glass-eye sigil
    put('upperChest', sph(), plate, 0, 0.0, 0.03, 0.175, 0.145, 0.12);
    put('chest', sph(), glass, 0, -0.04, 0.0, 0.165, 0.12, 0.11);
    put('upperChest', new T.TorusGeometry(0.045, 0.006, 8, 28), trim, 0, 0.0, 0.145, 1, 1, 1, [0, 0, 0], false);
    put('upperChest', sph(0.022), glass, 0, 0.0, 0.147, 1, 1, 0.5, [0, 0, 0], false);
    put('upperChest', new T.BoxGeometry(0.006, 0.2, 0.006), trim, 0, -0.1, 0.15, 1, 1, 1, [0, 0, 0], false); // vertical trim line
    // pauldrons, bracers, greaves, belt
    for (const s of [-1, 1]) {
      const sk = s < 0 ? 'left' : 'right';
      put(sk + 'UpperArm', sph(), plate, s * 0.08, 0.03, 0, 0.1, 0.065, 0.095, [0, 0, s * -0.25]);
      put(sk + 'UpperArm', new T.TorusGeometry(0.095, 0.005, 6, 24), trim, s * 0.06, -0.02, 0, 1, 1, 1, [0, s * -0.25, 0], false);
      put(sk + 'LowerArm', cap(0.038, 0.1), plate, 0, 0, 0, 1, 1, 1, [0, 0, 0]);
      put(sk + 'UpperLeg', cap(0.066, 0.12), plate, 0, -0.12, 0.0, 1, 1, 1);
      put(sk + 'LowerLeg', cap(0.05, 0.14), glass, 0, -0.14, 0.012);
      put(sk + 'Foot', sph(), plate, 0, 0.0, 0.05, 0.052, 0.04, 0.095);
    }
    put('hips', cyl(0.145, 0.16, 0.07), plate, 0, 0.02, 0, 1, 1, 1);
    put('hips', new T.TorusGeometry(0.155, 0.005, 6, 28), trim, 0, 0.0, 0, 1, 1, 1, [Math.PI / 2, 0, 0], false);
    put('chest', sph(), glass, 0, 0.02, -0.07, 0.15, 0.17, 0.07); // back plate
  }
  return finish();
}
