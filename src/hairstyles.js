/* The bob stays native to the VRM. Existing CC0 donor meshes supply anime cuts;
   textured cuts use the same original, batched mesh art as the fallback figure. */
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createTexturedHair, makeHairRamp } from "./hairforms.js";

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

export function createHairStyles({ THREE, vrm }) {
  const loader = new GLTFLoader();
  const head = vrm.humanoid.getRawBoneNode("head");
  const baseHair = [], scalpBack = [];
  let hairMat = null;
  vrm.scene.traverse(o => {
    if (isHairMesh(o)) {
      baseHair.push(o);
      hairMat ||= [].concat(o.material).find(m => /Hair_00_HAIR/i.test(m.name || ""));
    } else if ((o.isMesh || o.isSkinnedMesh) && [].concat(o.material)
      .every(m => /HairBack/i.test(m.name || ""))) scalpBack.push(o);
  });
  const donors = new Map();   // file -> { group, promise }
  let proc = null;           // only one custom hair mesh stays resident
  let procStyle = null;
  let currentAccent = "#c7d9d2";
  // Vivi's raw VRM head origin is at the base, with front pointing -Z.
  // Scale in bone-local units, rather than reading a skinned mesh's world AABB
  // before its bind matrices have been refreshed.
  const hairFrame = new THREE.Matrix4().makeTranslation(0, .078, -.037)
    .multiply(new THREE.Matrix4().makeRotationY(Math.PI))
    .multiply(new THREE.Matrix4().makeScale(.53, .43, .51))
    .multiply(new THREE.Matrix4().makeTranslation(0, -2.045, 0));
  const proceduralHair = new THREE.MeshToonMaterial({ color: "#292e3b", vertexColors: true, gradientMap: makeHairRamp(THREE) });
  const proceduralTie = new THREE.MeshToonMaterial({ color: "#c7d9d2" });
  // These meshes ride under the raw head bone but own their tint; the full
  // look traversal should not make cloned materials on every hairstyle swap.
  proceduralHair.name = "sculpted creator hair";
  proceduralTie.name = "sculpted creator tie";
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
    if (!head || !hairMat) return;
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

  function clearProc() {
    if (!proc) return;
    proc.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
    proc.removeFromParent();
    proc = null;
    procStyle = null;
  }

  function buildProc(style) {
    if (!head) return null;
    if (procStyle !== style) {
      clearProc();
      proc = createTexturedHair(THREE, style, proceduralHair, proceduralTie);
      if (!proc) return null;
      procStyle = style;
      proc.matrix.copy(hairFrame);
      proc.matrixAutoUpdate = false;
      proc.traverse(o => {
        if (o.isMesh) o.userData.customOwnedMaterials = [o.material];
      });
      head.add(proc);
    }
    return proc;
  }

  function refresh() {
    const spec = HAIR_STYLE_SOURCES[wanted] || HAIR_STYLE_SOURCES["straight-long"];
    let showBase = spec.kind === "base";
    for (const [file, e] of donors) if (e.group) e.group.visible = false;
    if (spec.kind !== "proc") clearProc();
    if (spec.kind === "donor") {
      const e = donors.get(spec.file);
      if (e?.group) e.group.visible = true; else showBase = true; // until loaded
    } else if (spec.kind === "proc") {
      const h = buildProc(wanted);
      if (h) h.visible = true; else showBase = true;
    }
    baseHair.forEach(o => { o.visible = showBase; });
    scalpBack.forEach(o => { o.visible = spec.kind !== "proc" || showBase; });
  }

  function apply(look = {}) {
    const style = look.hairstyle || "straight-long";
    currentHairColor = look.hairColor || "#292e3b";
    currentAccent = look.outfitAccent || "#c7d9d2";
    wanted = style;
    const spec = HAIR_STYLE_SOURCES[style];
    if (spec?.kind === "donor") loadDonor(spec.file);
    refresh();
    // hair colour on donor + procedural hair
    for (const e of donors.values()) e.group?.traverse(o => { if (o.isMesh) tint(o.material); });
    proceduralHair.color.set(currentHairColor);
    proceduralTie.color.set(currentAccent);
  }

  return { apply, baseHair };
}
