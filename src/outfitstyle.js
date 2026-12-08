/* Session 26 fix: Outfit style (Armor / Jacket / Techwear) for the Create Your Own VRM.
   The VRM wears one dress, so the style adds simple cel-shaded pieces on top of it:
   - jacket (default): nothing added, so the default look is unchanged.
   - armor: shoulder pauldrons with a rim, a chest plate with an accent gem, a belt, forearm bracers.
   - techwear: crossed chest harness straps, a high collar with a trim ring, a belt and hip pouches.
   Pieces are authored in the unscaled outer-group frame (metres, +z = front; same frame as the procedural figure
   scaled to the VRM) and then attached to the matching humanoid bone so they follow animation.
   Colours come from Outfit primary / Outfit accent so the pieces match the outfit. */

const DARK = "#1b2328";

export function createOutfitStyles({ THREE, vrm, group }) {
  let topsMat = null;
  vrm.scene.traverse(o => {
    for (const m of [].concat(o.material || [])) if (/Tops_01_CLOTH$/.test(m.name || "") && !topsMat) topsMat = m;
  });
  const styles = new Map(); // style -> { holder, mats: {primary, accent, dark} }

  function celMat(hex, shadeK) {
    const m = topsMat ? topsMat.clone() : new THREE.MeshStandardMaterial();
    m.map = null;
    if ("shadeMultiplyTexture" in m) m.shadeMultiplyTexture = null;
    m.name = "FG outfit style piece";
    m.color?.set(hex);
    m.shadeColorFactor?.set(new THREE.Color(hex).multiplyScalar(shadeK));
    m.side = THREE.DoubleSide;
    return m;
  }

  function build(style) {
    if (styles.has(style)) return styles.get(style);
    if (!topsMat || style === "jacket") { styles.set(style, null); return null; }
    const mats = { primary: celMat("#315b65", 0.55), accent: celMat("#c7d9d2", 0.58), dark: celMat(DARK, 0.6) };
    const holder = new THREE.Group();
    holder.name = "Outfit style " + style;
    const parts = [];
    const add = (geo, mat, pos, rot, scl, bone) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(...pos);
      if (rot) mesh.rotation.set(...rot);
      if (scl) mesh.scale.set(...scl);
      mesh.frustumCulled = false;
      holder.add(mesh);
      parts.push([mesh, bone]);
      return mesh;
    };
    if (style === "armor") {
      for (const s of [-1, 1]) {
        add(new THREE.SphereGeometry(0.085, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), mats.primary, [s * 0.2, 1.60, -0.03], [0, 0, -s * 0.35], [1.3, 0.8, 1.1], "chest");
        add(new THREE.TorusGeometry(0.088, 0.012, 8, 20), mats.accent, [s * 0.2, 1.575, -0.03], [Math.PI / 2, 0, -s * 0.35], [1.3, 1.1, 1], "chest");
        add(new THREE.CylinderGeometry(0.05, 0.058, 0.13, 12, 1, true), mats.dark, [s * 0.2, 1.33, -0.05], [0, 0, s * 0.3], null, s < 0 ? "rightLowerArm" : "leftLowerArm");
      }
      add(new THREE.SphereGeometry(0.1, 16, 10), mats.primary, [0, 1.47, 0.06], [0, 0, 0], [1.25, 0.85, 0.42], "chest");
      add(new THREE.SphereGeometry(0.1, 16, 10), mats.accent, [0, 1.50, 0.075], [0, 0, 0], [0.55, 0.28, 0.3], "chest");
      add(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 20, 1, true), mats.dark, [0, 1.27, -0.02], [0, 0, 0], [1.0, 1, 0.75], "hips");
    } else if (style === "techwear") {
      for (const s of [-1, 1]) {
        add(new THREE.BoxGeometry(0.04, 0.40, 0.022), mats.dark, [s * 0.02, 1.45, 0.085], [0, 0, s * 0.62], null, "chest");
        add(new THREE.BoxGeometry(0.085, 0.07, 0.05), mats.dark, [s * 0.19, 1.20, 0.02], [0, 0, 0], null, "hips");
        add(new THREE.BoxGeometry(0.06, 0.012, 0.052), mats.accent, [s * 0.19, 1.215, 0.02], [0, 0, 0], null, "hips");
      }
      add(new THREE.CylinderGeometry(0.066, 0.075, 0.08, 16, 1, true), mats.dark, [0.008, 1.665, -0.03], [0, 0, 0], null, "neck");
      add(new THREE.TorusGeometry(0.068, 0.008, 6, 20), mats.accent, [0.008, 1.70, -0.03], [Math.PI / 2, 0, 0], null, "neck");
      add(new THREE.CylinderGeometry(0.165, 0.165, 0.035, 20, 1, true), mats.dark, [0, 1.27, -0.02], [0, 0, 0], [1.0, 1, 0.75], "hips");
    }
    holder.visible = false;
    group.add(holder);
    group.updateMatrixWorld(true);
    for (const [mesh, bone] of parts) {
      const bn = vrm.humanoid.getRawBoneNode(bone);
      if (bn) bn.attach(mesh);
    }
    const entry = { holder, mats, meshes: parts.map(x => x[0]) };
    styles.set(style, entry);
    return entry;
  }

  function apply(look = {}) {
    const style = look.outfit || "jacket";
    const primary = look.outfitPrimary || "#315b65";
    const accent = look.outfitAccent || "#c7d9d2";
    build(style);
    for (const [name, e] of styles) {
      if (!e) continue;
      const vis = name === style;
      e.holder.visible = vis;
      e.meshes.forEach(m => { m.visible = vis; }); // pieces are re-parented to bones by attach()
      e.mats.primary.color.set(primary);
      e.mats.primary.shadeColorFactor?.set(new THREE.Color(primary).multiplyScalar(0.55));
      e.mats.accent.color.set(accent);
      e.mats.accent.shadeColorFactor?.set(new THREE.Color(accent).multiplyScalar(0.58));
    }
  }

  return { apply };
}
