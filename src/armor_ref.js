/* REFERENCE ONLY (Session 24 art-a): prototype of black-glass / white-faceless armor attached to normalized VRM bones. Not imported by the game yet. Session 24 should port it into src/enemyart.js. NOTE: VRM 0.x models face -z in the normalized bone frame, so every plate hangs under a PI-yawed holder group (see `holders`). */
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
    const parent = hb(bone); if (!parent) return null; own(geo);
    const m = new T.Mesh(geo, mat); m.onBeforeRender = () => syncMaterial(mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(...rot); m.name = 'FG armor'; parent.add(m);
    if (edge) { const o = new T.Mesh(geo, outline); o.onBeforeRender = () => syncMaterial(outline); o.scale.setScalar(1.07); m.add(o); armorOutlines.push(o); }
    return m;
  }
  const sph = (r = 1) => new T.SphereGeometry(r, 16, 10);
  const cap = (r, l) => new T.CapsuleGeometry(r, l, 4, 10);
  const cyl = (rt, rb, h) => new T.CylinderGeometry(rt, rb, h, 14);
  const heavy = kind === 'enforcer', S = scale;
  const slit = own(wire(new T.MeshBasicMaterial({ color: new T.Color(kind === 'redactor' ? '#dff4ff' : '#c58bff').multiplyScalar(2.2) })));
  if (kind === 'trooper' || kind === 'enforcer' || kind === 'scout') {
    // helmet: dark glossy shell covering hair + face, thin glowing slit visor
    put('head', sph(), glass, 0, 0.1, -0.005, 0.118, 0.134, 0.124);
    put('head', sph(), plate, 0, 0.005, 0.03, 0.078, 0.055, 0.075); // jaw / chin guard
    /* 24b: explicit glowing slit visor on the FRONT of the helmet (local -z of the head holder = body front) */
    put('head', new T.BoxGeometry(0.17, 0.026, 0.03), slit, 0, 0.088, -0.118, 1, 1, 1, [0, 0, 0], false);
    put('head', new T.BoxGeometry(0.2, 0.05, 0.02), plate, 0, 0.088, -0.104, 1, 1, 1, [0, 0, 0], false); // dark visor housing behind the slit
    if (heavy) { put('head', new T.ConeGeometry(0.022, 0.16, 6), plate, 0, 0.245, -0.05, 1, 1, 1, [-0.45, 0, 0]); }
    // chest plate + glass-eye sigil
    put('upperChest', sph(), plate, 0, 0.0, 0.03, heavy ? 0.215 : 0.175, heavy ? 0.18 : 0.145, 0.12);
    put('chest', sph(), glass, 0, -0.04, 0.0, heavy ? 0.2 : 0.165, 0.12, 0.11);
    put('upperChest', new T.TorusGeometry(0.045, 0.006, 8, 28), trim, 0, 0.0, 0.145, 1, 1, 1, [0, 0, 0], false);
    put('upperChest', sph(0.022), glass, 0, 0.0, 0.147, 1, 1, 0.5, [0, 0, 0], false);
    put('upperChest', new T.BoxGeometry(0.006, 0.2, 0.006), trim, 0, -0.1, 0.15, 1, 1, 1, [0, 0, 0], false); // vertical trim line
    // pauldrons, bracers, greaves, belt
    for (const s of [-1, 1]) {
      const sk = s < 0 ? 'left' : 'right';
      put(sk + 'UpperArm', sph(), plate, s * 0.08, 0.03, 0, heavy ? 0.2 : 0.1, heavy ? 0.13 : 0.065, heavy ? 0.17 : 0.095, [0, 0, s * -0.25]);
      put(sk + 'UpperArm', new T.TorusGeometry(heavy ? 0.15 : 0.095, 0.005, 6, 24), trim, s * 0.06, -0.02, 0, 1, 1, 1, [0, s * -0.25, 0], false);
      if (heavy) put(sk + 'UpperArm', sph(), glass, s * 0.13, 0.11, -0.01, 0.13, 0.085, 0.12, [0, 0, s * -0.3]);
      put(sk + 'LowerArm', cap(heavy ? 0.05 : 0.038, 0.1), plate, 0, 0, 0, 1, 1, 1, [0, 0, 0]);
      put(sk + 'UpperLeg', cap(heavy ? 0.08 : 0.066, 0.12), plate, 0, -0.12, 0.0, 1, 1, 1);
      put(sk + 'LowerLeg', cap(heavy ? 0.064 : 0.05, 0.14), glass, 0, -0.14, 0.012);
      put(sk + 'Foot', sph(), plate, 0, 0.0, 0.05, 0.052, 0.04, 0.095);
    }
    put('hips', cyl(heavy ? 0.17 : 0.145, heavy ? 0.185 : 0.16, 0.07), plate, 0, 0.02, 0, 1, 1, 1);
    put('hips', new T.TorusGeometry(heavy ? 0.18 : 0.155, 0.005, 6, 28), trim, 0, 0.0, 0, 1, 1, 1, [Math.PI / 2, 0, 0], false);
    put('chest', sph(), glass, 0, 0.02, -0.07, heavy ? 0.19 : 0.15, 0.17, 0.07); // back plate
  }
  const dark = own(wire(new T.MeshToonMaterial({ color: '#2a2f48', emissive: '#10142a', emissiveIntensity: 1 })));
  if (kind === 'redactor') { // tall dark figure, long dark coat, sharp light trim, dark helmet with a pale slit
    for (const s of [-1, 1]) { const w = s < 0 ? 'left' : 'right'; put(w + 'Hand', sph(), dark, 0, -0.03, 0, 0.05, 0.065, 0.045); put(w + 'Foot', sph(), dark, 0, 0.0, 0.04, 0.05, 0.04, 0.1); }
    put('head', sph(), glass, 0, 0.1, -0.005, 0.112, 0.136, 0.124);
    put('head', new T.ConeGeometry(0.075, 0.22, 5), plate, 0, 0.25, -0.02, 1, 1, 1, [-0.25, 0, 0]); // peaked crown
    put('head', new T.BoxGeometry(0.15, 0.022, 0.03), slit, 0, 0.088, -0.116, 1, 1, 1, [0, 0, 0], false); // pale slit visor on the front
    put('head', new T.BoxGeometry(0.18, 0.046, 0.02), plate, 0, 0.088, -0.103, 1, 1, 1, [0, 0, 0], false);
    const pts = [[0.17, 0.0], [0.2, -0.02], [0.22, -0.3], [0.29, -0.78], [0.33, -1.0], [0.26, -1.02], [0.18, -0.3], [0.16, -0.02]].map(([x, y]) => new T.Vector2(x, y));
    const coat = new T.LatheGeometry(pts, 24); own(coat);
    const parent = hb('hips'); if (parent) { const coatMat = own(wire(new T.MeshToonMaterial({ color: '#15172a', emissive: '#08091a', emissiveIntensity: 1, side: T.DoubleSide }))); const m = new T.Mesh(coat, coatMat); m.position.set(0, 0.06, -0.01); m.scale.set(1, 1, 0.8); parent.add(m); }
    for (const s of [-1, 1]) put((s < 0 ? 'left' : 'right') + 'Shoulder', sph(), plate, s * 0.05, 0.04, 0, 0.1, 0.055, 0.09);
    put('hips', new T.TorusGeometry(0.3, 0.007, 6, 40), slit, 0, -0.97, -0.01, 1, 0.8, 1, [Math.PI / 2, 0, 0], false); // pale hem line
    put('upperChest', new T.TorusGeometry(0.11, 0.006, 6, 24), slit, 0, 0.14, 0, 1, 1, 1, [Math.PI / 2, 0, 0], false);
    put('upperChest', new T.ConeGeometry(0.1, 0.35, 12, 1, true), plate, 0, 0.1, -0.06, 1, 1, 1, [Math.PI, 0, 0]); // high collar
  }
  return { eyeMat: mirror, setQuality(high) { for (const o of armorOutlines) o.visible = !!high; }, dispose() { for (const o of owned) o.dispose?.(); for (const h of holders.values()) h.removeFromParent(); } };
}
