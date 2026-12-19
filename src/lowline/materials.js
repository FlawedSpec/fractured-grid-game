/* Shared Lowline materials: toon (stepped) shading for everything solid, plus a soft cool rim light
   injected into MeshToonMaterial, unlit neon for signage/trim (feeds the bloom pass). */
import { facadeTextures, shopTextures, signAtlas, wayfindingTexture, glowTexture, chalkTexture, runeCircle, roofTileTexture, holoBannerTexture } from "./textures.js";

export function makeMaterials(THREE, toonGradient) {
  const rimColor = { value: new THREE.Color("#6e9bd8") };
  const withRim = (m, strength = 0.55) => {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uRim = rimColor; sh.uniforms.uRimK = { value: strength };
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform vec3 uRim; uniform float uRimK;")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n{ vec3 vd = normalize(vViewPosition); float r = 1.0 - clamp(dot(normal, vd), 0.0, 1.0); float facing = smoothstep(-0.55, 0.65, normal.y); totalEmissiveRadiance += uRim * uRimK * r * r * (0.22 + 0.78 * facing) * smoothstep(0.2, 0.92, r); }");
    };
    m.customProgramCacheKey = () => "rim" + strength;
    return m;
  };
  const toon = (color, extra = {}, rim = 0.45) => withRim(new THREE.MeshToonMaterial({ color, gradientMap: toonGradient, ...extra }), rim);
  const neon = (hex, k = 2.2) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k) });
  const f1 = facadeTextures(THREE, { s: 1, base: "#1d1733", panel: "#2a2145" });
  const f2 = facadeTextures(THREE, { s: 2, base: "#14182c", panel: "#1d2440", lit: ["#9fe8ff", "#c3d4ff", "#ffcf8a"], litChance: 0.3 });
  const f3 = facadeTextures(THREE, { s: 3, base: "#2a1628", panel: "#36203a", lit: ["#ff9fd8", "#ffcf8a", "#ffe3b0"], litChance: 0.45 });
  const shop = shopTextures(THREE);
  const signs = signAtlas(THREE);
  const glow = glowTexture(THREE);
  const wayfinding = wayfindingTexture(THREE);
  const roofTexA = roofTileTexture(THREE, { base: "#272550", rib: "#14122b", hi: "#6b7cd9" });
  const roofTexB = roofTileTexture(THREE, { base: "#1d4f63", rib: "#0f2c3a", hi: "#52d8d6" });
  const holoTex = holoBannerTexture(THREE);
  const facade = (t, color) => toon(color, { map: t.map, emissive: "#ffffff", emissiveMap: t.emissive, emissiveIntensity: 1.0 }, 0.35);
  const M = {
    facade1: facade(f1, "#b9b0d8"), facade2: facade(f2, "#aab6dd"), facade3: facade(f3, "#d0aac0"),
    shop: toon("#ffffff", { map: shop.map, emissive: "#ffffff", emissiveMap: shop.emissive, emissiveIntensity: 1.6 }, 0.2),
    concrete: toon("#3a3150"), concreteDark: toon("#241d33"), roof: toon("#2b2440"),
    roofTile: toon("#95a0e8", { map: roofTexA, emissive: "#1c1a42", emissiveIntensity: 0.35, side: THREE.DoubleSide }, 0.78),
    roofJade: toon("#7be0df", { map: roofTexB, emissive: "#0d3540", emissiveIntensity: 0.35, side: THREE.DoubleSide }, 0.85),
    holoBanner: new THREE.MeshBasicMaterial({ map: holoTex, color: new THREE.Color(1.45, 1.45, 1.45), side: THREE.DoubleSide }),
    metal: toon("#4b4664"), dark: toon("#16121f"), rust: toon("#6b4a52"),
    stone: toon("#2a2540", {}, 0.7), stoneLight: toon("#3d3558", {}, 0.6), monolith: toon("#231d36", { emissive: "#3b1460", emissiveIntensity: 0.25 }, 0.9), monolith2: toon("#30284a", { emissive: "#3b1460", emissiveIntensity: 0.2 }, 0.9),
    fabricAmber: toon("#d9862b", { emissive: "#7a3a05", emissiveIntensity: 0.35, side: THREE.DoubleSide }), fabricTeal: toon("#1f8f92", { side: THREE.DoubleSide }),
    fabricRed: toon("#b8325a", { side: THREE.DoubleSide }), fabricViolet: toon("#6b3cc4", { side: THREE.DoubleSide }),
    wood: toon("#6a4636"), foliage: toon("#c45ab8", { emissive: "#3a0c40", emissiveIntensity: 0.25 }, 0.6), foliage2: toon("#3fbfa8", { emissive: "#0b3a38", emissiveIntensity: 0.3 }, 0.7),
    trunk: toon("#3a2630"), soil: toon("#1d1420"),
    neonPink: neon("#ff3fb0"), neonCyan: neon("#2fe6ff"), dimCyan: neon("#2fe6ff", 1.25), neonAmber: neon("#ffb03a"), neonViolet: neon("#a64dff"), neonWhite: neon("#e8f0ff", 2.6), neonRed: neon("#ff3a4f", 1.6),
    warm: neon("#ffbe6b", 2.4), dimAmber: neon("#ff9a3a", 1.0),
    wayfinding: new THREE.MeshBasicMaterial({map:wayfinding,color:new THREE.Color(1.2,1.2,1.2)}),
    sign: new THREE.MeshBasicMaterial({ map: signs, color: new THREE.Color(1.7, 1.7, 1.7) }),
    glassBlack: new THREE.MeshStandardMaterial({ color: "#07060b", metalness: 0.9, roughness: 0.08, envMapIntensity: 1.6 }),
    chalk: toon("#ffffff", { map: chalkTexture(THREE), emissive: "#ffffff", emissiveMap: null, emissiveIntensity: 0 }, 0.3),
    shutter: toon("#ffffff", { map: shop.map, emissive: "#ffffff", emissiveMap: shop.emissive, emissiveIntensity: 0.6 }, 0.2)
  };
  M.chalk.emissiveMap = M.chalk.map; M.chalk.emissiveIntensity = 0.55;
  M.glowTex = glow; M.signTex = signs; M.rune = runeCircle(THREE);
  M.rimColor = rimColor;
  return M;
}
