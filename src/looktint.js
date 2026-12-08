/* Session 26 fix: eye-colour and outfit-accent tints for the Create Your Own VRM.
   The VRM's iris texture is teal and its blouse/apron/boots share the Tops/Shoes materials with the green dress,
   so multiplying material.color never showed the chosen eye colour and the accent had no material of its own.
   These hooks run inside the MToon fragment shader (after alpha test):
   - iris: recolour by luminance, keeping the painted iris shading, so any chosen colour reads as that colour.
   - tops/shoes: texels whose texture is green fabric = outfit primary (unchanged behaviour via material.color);
     every other texel (cream blouse, sleeves, apron, trim, boots) = outfit accent.
   - glow: the painted red/orange trim details of the Tops/Shoes textures take the glow colour (diffuse + emissive).
   When the chosen colour is the default, the hook is a no-op so the default look is pixel-identical. */

export const DEFAULT_EYE = "#65d9d1";
export const DEFAULT_ACCENT = "#c7d9d2";
export const DEFAULT_GLOW = "#67e8d4";
/* Average linear colour of the rendered iris with material colour forced to white (measured). */
const EYE_BASE_LUM = 0.2126 * 0.016 + 0.7152 * 0.175 + 0.0722 * 0.165;

const HSV_GLSL = `
vec3 fgRgb2Hsv(vec3 c){ vec4 K=vec4(0.0,-1.0/3.0,2.0/3.0,-1.0); vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g)); vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r)); float d=q.x-min(q.w,q.y); float e=1.0e-10; return vec3(abs(q.z+(q.w-q.y)/(6.0*d+e)), d/(q.x+e), q.x); }
`;

function hook(THREE, m, kind) {
  if (m.userData.fgTintKind) return m.userData.fgTint;
  m.userData.fgTintKind = kind;
  const state = {
    eyeTint: new THREE.Vector3(1, 1, 1), eyeOn: 0,
    accTint: new THREE.Vector3(1, 1, 1),
    glowTint: new THREE.Vector3(1, 1, 1), glowOn: 0
  };
  m.userData.fgTint = state;
  const prior = m.onBeforeCompile;
  m.onBeforeCompile = (shader, renderer) => {
    prior?.call(m, shader, renderer);
    shader.uniforms.fgEyeTint = { value: state.eyeTint };
    shader.uniforms.fgEyeOn = { value: state.eyeOn };
    shader.uniforms.fgAccTint = { value: state.accTint };
    shader.uniforms.fgGlowTint = { value: state.glowTint };
    shader.uniforms.fgGlowOn = { value: state.glowOn };
    state.shader = shader;
    let fs = shader.fragmentShader;
    fs = `uniform vec3 fgEyeTint; uniform float fgEyeOn; uniform vec3 fgAccTint; uniform vec3 fgGlowTint; uniform float fgGlowOn;\n${HSV_GLSL}\n` + fs;
    const anchor = "#include <alphatest_fragment>";
    let snip = "";
    if (kind === "eye") {
      snip = `\n{ float fgL = dot(diffuseColor.rgb, vec3(0.2126,0.7152,0.0722)); float fgR = fgL / ${EYE_BASE_LUM.toFixed(5)}; diffuseColor.rgb = mix(diffuseColor.rgb, fgEyeTint * mix(fgR, pow(max(fgR,0.0), 0.6), 0.5), fgEyeOn); }\n`;
    } else if (kind === "tops") {
      snip = `\n#ifdef USE_MAP\n{ vec3 fgH = fgRgb2Hsv(sampledDiffuseColor.rgb); bool fgPrim = (fgH.x*360.0>55.0 && fgH.x*360.0<170.0 && fgH.y>0.12); if(!fgPrim) diffuseColor.rgb *= fgAccTint;
  float fgHue = fgH.x*360.0;
  float fgTrim = (((fgHue < 12.0) || (fgHue > 348.0)) && fgH.y > 0.30) ? 1.0 : 0.0;
  float fgOrange = ((fgHue >= 15.0) && (fgHue < 45.0) && fgH.y > 0.45) ? 1.0 : 0.0;
  float fgG = max(fgTrim, fgOrange) * fgGlowOn;
  diffuseColor.rgb = mix(diffuseColor.rgb, fgGlowTint, fgG * 0.85);
  totalEmissiveRadiance += fgGlowTint * fgG * 0.9;
}\n#endif\n`;
    }
    if (fs.includes(anchor)) fs = fs.replace(anchor, anchor + snip);
    shader.fragmentShader = fs;
  };
  const prevKey = m.customProgramCacheKey?.bind(m);
  m.customProgramCacheKey = () => (prevKey ? prevKey() : "") + "|fg-look-" + kind;
  m.needsUpdate = true;
  return state;
}

function syncUniforms(state) {
  const u = state.shader?.uniforms;
  if (!u) return;
  if (u.fgEyeOn) u.fgEyeOn.value = state.eyeOn;
  if (u.fgEyeTint) u.fgEyeTint.value.copy(state.eyeTint);
  if (u.fgAccTint) u.fgAccTint.value.copy(state.accTint);
  if (u.fgGlowOn) u.fgGlowOn.value = state.glowOn;
  if (u.fgGlowTint) u.fgGlowTint.value.copy(state.glowTint);
}

const lin = (THREE, hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

/* mats: { iris: Material[], tops: Material[] } owned clones; baseColor: original (pre-look) linear colour of the tops material */
export function applyTintHooks(THREE, mats, look, baseTopsColor) {
  const eye = String(look.eyeColor || DEFAULT_EYE).toLowerCase();
  const accent = String(look.outfitAccent || DEFAULT_ACCENT).toLowerCase();
  for (const m of mats.iris) {
    const st = hook(THREE, m, "eye");
    const on = eye !== DEFAULT_EYE ? 1 : 0;
    st.eyeOn = on;
    const [r, g, b] = lin(THREE, eye);
    st.eyeTint.set(r, g, b);
    /* default eye: keep the old behaviour (material colour = default eye colour) so the default look is unchanged */
    if (on) m.color.set("#ffffff"); else m.color.set(DEFAULT_EYE);
    syncUniforms(st);
  }
  for (const m of mats.tops) {
    const st = hook(THREE, m, "tops");
    if (accent === DEFAULT_ACCENT) st.accTint.set(1, 1, 1);
    else {
      const [r, g, b] = lin(THREE, accent);
      const bl = baseTopsColor;
      st.accTint.set(r / Math.max(bl[0], 1e-3), g / Math.max(bl[1], 1e-3), b / Math.max(bl[2], 1e-3));
    }
    // glow colour: the painted red/orange trims (collar bow, buttons, cross-stitches, hem flowers, boot laces) take the glow colour
    const glow = String(look.glowColor || DEFAULT_GLOW).toLowerCase();
    if (glow === DEFAULT_GLOW) st.glowOn = 0;
    else { st.glowOn = 1; const [gr, gg, gb] = lin(THREE, glow); st.glowTint.set(gr, gg, gb); }
    syncUniforms(st);
  }
}
