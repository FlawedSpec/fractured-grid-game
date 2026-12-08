/* Session 26 fix: hairstyle choices for the Create Your Own VRM.
   The player VRM (vivi_player) has one anime hair mesh (a bob), so the hairstyle buttons did nothing.
   - "Anime" styles reuse hair meshes extracted from the other CC0 VRoid sample models already shipped in the repo
     (victoria_crowd, shino, saku_crowd), baked into the player's raw model space aligned by the head bone
     (tools/extract_hair_glb.py). They are plain meshes parented to the head bone, drawn with a clone of the
     player's own hair material (same cel shading) and the donor's hair texture.
   - Textured styles (afro, puffs, locs, braids, cornrows, curly) reuse the procedural hair built by custom.js for the
     fallback figure, re-shaded with the cel hair material and fitted to the VRM head.
   Hair files load lazily the first time a style needs them. */
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export const HAIR_STYLE_SOURCES = {
  "bob": { kind: "base" },
  "ponytail": { kind: "donor", file: "./assets/hair/hair_victoria.glb" },
  "straight-long": { kind: "donor", file: "./assets/hair/hair_shino.glb" },
  "wavy-long": { kind: "donor", file: "./assets/hair/hair_shino.glb" },
  "crop": { kind: "donor", file: "./assets/hair/hair_saku.glb" },
  "spiky": { kind: "donor", file: "./assets/hair/hair_saku.glb" },
  "afro": { kind: "proc" },
  "afro-puff": { kind: "proc" },
  "two-puffs": { kind: "proc" },
  "twa": { kind: "proc" },
  "curly": { kind: "proc" },
  "locs": { kind: "proc" },
  "box-braids": { kind: "proc" },
  "cornrows": { kind: "proc" }
};

const isHairMesh = (o) => (o.isMesh || o.isSkinnedMesh) && [].concat(o.material).some(m => /Hair_00_HAIR/i.test(m.name || "")) && ![].concat(o.material).some(m => /HairBack/i.test(m.name || ""));

export function createHairStyles({ THREE, vrm, group, getProceduralHair, procScale = 0.62 }) {
  const loader = new GLTFLoader();
  const head = vrm.humanoid.getRawBoneNode("head");
  const baseHair = [];
  let hairMat = null;
  vrm.scene.traverse(o => {
    if (isHairMesh(o)) {
      baseHair.push(o);
      hairMat ||= [].concat(o.material).find(m => /Hair_00_HAIR/i.test(m.name || ""));
    }
  });
  const donors = new Map();   // file -> { group, promise }
  const procs = new Map();    // style -> holder
  let wanted = null;
  let currentHairColor = "#292e3b";

  function tint(m) {
    m.color?.set(currentHairColor);
    m.shadeColorFactor?.set(new THREE.Color(currentHairColor).multiplyScalar(0.52));
  }

  function donorMaterial(srcMap) {
    const m = hairMat.clone();
    if (srcMap) { m.map = srcMap; m.map.colorSpace = THREE.SRGBColorSpace; if ("shadeMultiplyTexture" in m) m.shadeMultiplyTexture = srcMap; }
    m.name = hairMat.name;
    tint(m);
    return m;
  }

  function loadDonor(file) {
    if (donors.has(file)) return donors.get(file).promise;
    const entry = { group: null };
    entry.promise = loader.loadAsync(file).then(gltf => {
      const holder = new THREE.Group();
      holder.name = "Donor hair " + file.split("/").pop();
      const meshes = [];
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse(o => { if (o.isMesh) meshes.push(o); });
      for (const o of meshes) {
        const mesh = new THREE.Mesh(o.geometry, donorMaterial(o.material.map));
        mesh.name = "donorHair";
        mesh.frustumCulled = false;
        mesh.castShadow = true;
        holder.add(mesh);
      }
      holder.visible = false;
      vrm.scene.add(holder);
      vrm.scene.updateMatrixWorld(true);
      head.attach(holder);
      entry.group = holder;
      refresh();
      return holder;
    }).catch(err => { console.warn("Hairstyle unavailable:", file, err); return null; });
    donors.set(file, entry);
    return entry.promise;
  }

  function buildProc(style) {
    if (procs.has(style)) return procs.get(style);
    const src = getProceduralHair?.(style);
    if (!src) return null;
    const holder = new THREE.Group();
    holder.name = "Procedural hair " + style;
    const clone = src.clone(true);
    const drop = [];
    clone.traverse(o => {
      if (!o.isMesh) return;
      if (o.material.type === "MeshBasicMaterial" && o.material.side === THREE.BackSide) { drop.push(o); return; }
      const shade = /bbc0cc/i.test(o.material.color?.getHexString?.() || "");
      const m = hairMat.clone();
      m.map = null;
      if ("shadeMultiplyTexture" in m) m.shadeMultiplyTexture = null;
      m.name = hairMat.name;
      m.userData.fgShadeMul = shade ? 0.72 : 1;
      o.material = m;
      o.frustumCulled = false;
    });
    drop.forEach(o => o.parent.remove(o));
    holder.add(clone);
    // Fit: procedural hair is authored around the procedural head centre (0, 2.045, 0), +z = front.
    // Place it on the VRM head using the VRM face-mesh centre, in the unscaled VRM group frame.
    group.updateMatrixWorld(true);
    const face = vrm.scene.getObjectByName("Facebaked_7");
    const target = new THREE.Vector3();
    if (face) new THREE.Box3().setFromObject(face, true).getCenter(target); else head.getWorldPosition(target);
    group.worldToLocal(target);
    const M = new THREE.Matrix4().makeTranslation(target.x, target.y, target.z)
      .multiply(new THREE.Matrix4().makeScale(procScale, procScale, procScale))
      .multiply(new THREE.Matrix4().makeTranslation(0, -2.045, 0));
    clone.applyMatrix4(M);
    holder.visible = false;
    group.add(holder);
    group.updateMatrixWorld(true);
    head.attach(holder); // follow head motion (keeps world transform)
    procs.set(style, holder);
    return holder;
  }

  function refresh() {
    const spec = HAIR_STYLE_SOURCES[wanted] || HAIR_STYLE_SOURCES["straight-long"];
    let showBase = spec.kind === "base";
    for (const [file, e] of donors) if (e.group) e.group.visible = false;
    for (const h of procs.values()) h.visible = false;
    if (spec.kind === "donor") {
      const e = donors.get(spec.file);
      if (e?.group) e.group.visible = true; else showBase = true; // until loaded
    } else if (spec.kind === "proc") {
      const h = buildProc(wanted);
      if (h) h.visible = true; else showBase = true;
    }
    baseHair.forEach(o => { o.visible = showBase; });
  }

  function apply(look = {}) {
    const style = look.hairstyle || "straight-long";
    currentHairColor = look.hairColor || "#292e3b";
    wanted = style;
    const spec = HAIR_STYLE_SOURCES[style];
    if (spec?.kind === "donor") loadDonor(spec.file);
    refresh();
    // hair colour on donor + procedural hair
    for (const e of donors.values()) e.group?.traverse(o => { if (o.isMesh) tint(o.material); });
    for (const h of procs.values()) h.traverse(o => {
      if (o.isMesh) { tint(o.material); if (o.material.userData.fgShadeMul && o.material.userData.fgShadeMul !== 1) { o.material.color.multiplyScalar(o.material.userData.fgShadeMul); } }
    });
  }

  return { apply, baseHair };
}
