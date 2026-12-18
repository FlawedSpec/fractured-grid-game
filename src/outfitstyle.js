/* Session 38 (Big Overhaul #2): Real outfit swaps for Create Your Own VRM (Jacket / Armor / Techwear).
   - Hides vivi_player's base green maid dress (Tops_01_CLOTH) for all three styles.
   - Retargets CC0 VRoid garment SkinnedMeshes (shibu top & pleated skirt, saku full-length pants)
     directly onto vivi_player's live skeleton for smooth GPU-skinned animation with zero clipping.
   - Combines skinned garments with bone-anchored cel-shaded anime pieces so each outfit has an
     unmistakable silhouette from BOTH front and back, on desktop and phone:
       * jacket: long-sleeve street bomber jacket with folded collar, open-jacket lapels & inner shirt,
                 cuffed sleeves, ribbed hem, back yoke stripe + pleated skirt + clean boots.
       * armor:  sculpted cyber-knight cuirass & armored backplate with glowing spine core,
                 layered shoulder pauldrons, armored gauntlets, waist belt + contoured hip/back tassets,
                 dark armored undersuit pants, and knee guards + shin greaves.
       * techwear: high storm-collar cropped tech shell, fitted sleeves with wrist straps,
                 front & back tactical X-harness + compact cyber back-pack with glow strip,
                 utility belt + flush hip & thigh cargo pouches, and full-length tapered techwear pants. */

const DARK_CHARCOAL = "#1d242c";
const DARK_SLATE = "#26303b";
const GUNMETAL = "#2b333d";
const NEAR_BLACK = "#151a20";

export function createOutfitStyles({ THREE, vrm, group, donorVrms = {} }) {
  // Locate base MToon cloth material for cloning cel-shaded materials, and hide base green dress.
  let topsMat = null;
  const baseDressMeshes = [];
  const baseShoeMeshes = [];
  vrm.scene.traverse(o => {
    if (!o.isMesh && !o.isSkinnedMesh) return;
    const mats = [].concat(o.material || []);
    for (const m of mats) {
      const name = m?.name || "";
      if (/Tops_01_CLOTH/.test(name)) {
        if (!topsMat) topsMat = m;
        if (!baseDressMeshes.includes(o)) baseDressMeshes.push(o);
      } else if (/Shoes_01_CLOTH/.test(name)) {
        if (!baseShoeMeshes.includes(o)) baseShoeMeshes.push(o);
      }
    }
  });

  // Hide the base green dress immediately.
  for (const m of baseDressMeshes) m.visible = false;

  // Build destination bone lookup for vivi_player (in unscaled T-pose).
  vrm.scene.updateMatrixWorld(true);
  const dstBoneByName = new Map();
  vrm.scene.traverse(o => { if (o.isBone && o.name) dstBoneByName.set(o.name, o); });

  const boneWorldPos = (targetVrm, humanName) => {
    const n = targetVrm?.humanoid?.getRawBoneNode?.(humanName);
    if (!n) return null;
    return n.getWorldPosition(new THREE.Vector3());
  };

  function mapToDstBone(srcBone) {
    let cur = srcBone;
    while (cur) {
      if (cur.name && dstBoneByName.has(cur.name)) return dstBoneByName.get(cur.name);
      cur = cur.parent;
    }
    return vrm.humanoid?.getRawBoneNode?.("hips") || dstBoneByName.get("J_Bip_C_Hips") || vrm.scene;
  }

  // Create a neutral lightened grayscale CanvasTexture from a donor cloth texture so MToon tinting stays crisp.
  function neutralFoldTexture(srcTex) {
    const img = srcTex?.image;
    if (!img || !img.width || !img.height) return null;
    try {
      const w = img.width, h = img.height;
      const cv = document.createElement("canvas");
      cv.width = w; cv.height = h;
      const ctx = cv.getContext("2d");
      ctx.drawImage(img, 0, 0, w, h);
      const id = ctx.getImageData(0, 0, w, h);
      const d = id.data;
      for (let i = 0; i < d.length; i += 4) {
        const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
        const v = Math.round(Math.min(1, 0.56 + lum * 0.65) * 255);
        d[i] = d[i + 1] = d[i + 2] = v;
      }
      ctx.putImageData(id, 0, 0);
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.flipY = srcTex.flipY;
      tex.wrapS = srcTex.wrapS;
      tex.wrapT = srcTex.wrapT;
      tex.needsUpdate = true;
      return tex;
    } catch { return null; }
  }

  const ownedMaterials = [];
  const ownedGeometries = [];
  const ownedTextures = [];

  function celMat(hex, shadeK = 0.56, opts = {}) {
    const m = topsMat ? topsMat.clone() : new THREE.MeshStandardMaterial();
    const tex = opts.map || null;
    m.map = tex;
    if ("shadeMultiplyTexture" in m) m.shadeMultiplyTexture = tex;
    m.name = "FG outfit style " + (opts.tag || "piece");
    m.color?.set(hex);
    m.shadeColorFactor?.set(new THREE.Color(hex).multiplyScalar(shadeK));
    if (opts.emissive && m.emissive) {
      m.emissive.set(hex);
      if ("emissiveIntensity" in m) m.emissiveIntensity = opts.emissiveIntensity ?? 0.65;
    }
    m.side = THREE.DoubleSide;
    m.needsUpdate = true;
    ownedMaterials.push(m);
    return m;
  }

  // Retarget a donor VRM garment SkinnedMesh onto vivi_player's live skeleton (unscaled T-pose).
  function retargetGarment(donorKey, matPattern, fitFn, material, opts = {}) {
    const donorVrm = donorVrms[donorKey];
    if (!donorVrm) return null;
    let srcMesh = null;
    donorVrm.scene.traverse(o => {
      if (srcMesh || !o.isSkinnedMesh) return;
      const mats = [].concat(o.material || []);
      if (mats.some(m => matPattern.test(m?.name || ""))) srcMesh = o;
    });
    if (!srcMesh || !srcMesh.skeleton) return null;

    const srcGeo = srcMesh.geometry;
    const geo = srcGeo.clone();
    if (geo.morphAttributes) {
      for (const k of Object.keys(geo.morphAttributes)) delete geo.morphAttributes[k];
    }

    const pos = geo.attributes.position;
    const norm = geo.attributes.normal;
    const matW = srcMesh.matrixWorld;
    const normMat = new THREE.Matrix3().getNormalMatrix(matW);
    const v = new THREE.Vector3();
    const n = new THREE.Vector3();

    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(matW);
      fitFn(v);
      pos.setXYZ(i, v.x, v.y, v.z);
      if (norm) {
        n.fromBufferAttribute(norm, i).applyMatrix3(normMat).normalize();
        norm.setXYZ(i, n.x, n.y, n.z);
      }
    }
    pos.needsUpdate = true;
    if (norm) norm.needsUpdate = true;
    geo.computeBoundingSphere();
    ownedGeometries.push(geo);

    const dstBones = srcMesh.skeleton.bones.map(b => mapToDstBone(b));
    const dstInverses = dstBones.map(b => b.matrixWorld.clone().invert());
    const skeleton = new THREE.Skeleton(dstBones, dstInverses);

    if (opts.useDonorFoldTex && !material.map) {
      const srcMat = [].concat(srcMesh.material)[0];
      const ftex = neutralFoldTexture(srcMat?.map);
      if (ftex) {
        ownedTextures.push(ftex);
        material.map = ftex;
        if ("shadeMultiplyTexture" in material) material.shadeMultiplyTexture = ftex;
        material.needsUpdate = true;
      }
    }

    const mesh = new THREE.SkinnedMesh(geo, material);
    mesh.name = "FG_Garment_" + donorKey + "_" + (opts.name || "part");
    mesh.bind(skeleton, new THREE.Matrix4());
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.visible = false;
    mesh.userData.fgOutfitManaged = true;
    vrm.scene.add(mesh);
    return mesh;
  }

  // Exact anatomical T-pose reference coordinates (unscaled) for shibu & saku -> vivi.
  const vNeck = boneWorldPos(vrm, "neck") || new THREE.Vector3(0, 1.129, 0.014);
  const vHips = boneWorldPos(vrm, "hips") || new THREE.Vector3(0, 0.776, -0.007);
  const vULegL = boneWorldPos(vrm, "leftUpperLeg") || new THREE.Vector3(0.066, 0.743, -0.001);
  const vLLegL = boneWorldPos(vrm, "leftLowerLeg") || new THREE.Vector3(0.048, 0.445, 0.005);
  const vFootL = boneWorldPos(vrm, "leftFoot") || new THREE.Vector3(0.040, 0.112, 0.023);

  const sNeck = boneWorldPos(donorVrms.shibu, "neck") || new THREE.Vector3(0, 1.315, 0.017);
  const shibuScale = vNeck.y / Math.max(0.1, sNeck.y);

  const kHips = boneWorldPos(donorVrms.saku, "hips") || new THREE.Vector3(0, 1.147, -0.013);
  const kULegL = boneWorldPos(donorVrms.saku, "leftUpperLeg") || new THREE.Vector3(0.084, 1.103, -0.009);
  const kLLegL = boneWorldPos(donorVrms.saku, "leftLowerLeg") || new THREE.Vector3(0.055, 0.577, 0.008);
  const kFootL = boneWorldPos(donorVrms.saku, "leftFoot") || new THREE.Vector3(0.043, 0.121, 0.039);

  const fitShibuTop = (v) => {
    v.multiplyScalar(shibuScale);
    v.x *= 1.03;
    v.z *= 1.045;
  };
  const fitShibuSkirt = (v) => {
    v.multiplyScalar(shibuScale);
    v.x *= 1.035;
    v.z *= 1.045;
  };

  // Saku pants -> Vivi legs/hips piecewise anatomical fit with full glute/hip clearance so skin never pokes through.
  const fitSakuPants = (v) => {
    const sy = v.y;
    let ny;
    let sLegX, vLegX, rScale;
    if (sy <= kFootL.y) {
      const t = Math.max(0, sy / Math.max(0.01, kFootL.y));
      ny = t * vFootL.y;
      sLegX = Math.abs(kFootL.x); vLegX = Math.abs(vFootL.x); rScale = 0.90;
    } else if (sy <= kLLegL.y) {
      const t = (sy - kFootL.y) / Math.max(0.01, kLLegL.y - kFootL.y);
      ny = vFootL.y + t * (vLLegL.y - vFootL.y);
      sLegX = Math.abs(kFootL.x) + t * (Math.abs(kLLegL.x) - Math.abs(kFootL.x));
      vLegX = Math.abs(vFootL.x) + t * (Math.abs(vLLegL.x) - Math.abs(vFootL.x));
      rScale = 0.90;
    } else if (sy <= kULegL.y) {
      const t = (sy - kLLegL.y) / Math.max(0.01, kULegL.y - kLLegL.y);
      ny = vLLegL.y + t * (vULegL.y - vLLegL.y);
      sLegX = Math.abs(kLLegL.x) + t * (Math.abs(kULegL.x) - Math.abs(kLLegL.x));
      vLegX = Math.abs(vLLegL.x) + t * (Math.abs(vULegL.x) - Math.abs(vLLegL.x));
      rScale = 0.90 + t * 0.06;
    } else {
      ny = vULegL.y + (sy - kULegL.y) * 0.68;
      sLegX = Math.abs(kULegL.x); vLegX = Math.abs(vULegL.x); rScale = 0.95;
    }

    // Smooth hip/glute clearance bell curve centered at upper thigh / hips so F00 pelvis is 100% enclosed
    const hipBell = Math.exp(-Math.pow((sy - (kULegL.y - 0.02)) / 0.16, 2));
    if (sy < kULegL.y - 0.08 && Math.abs(v.x) > 0.015) {
      const side = v.x >= 0 ? 1 : -1;
      const localX = v.x - side * sLegX;
      v.x = side * vLegX + localX * (rScale + hipBell * 0.10);
    } else {
      v.x *= (0.89 + hipBell * 0.08);
    }
    v.y = ny;
    const zScale = 0.90 + hipBell * 0.14;
    v.z = v.z * zScale + (vHips.z - kHips.z * zScale);
  };

  const styleData = {
    jacket: {
      mats: {
        primary: celMat("#315b65", 0.54, { tag: "jacket-primary" }),
        accent: celMat("#c7d9d2", 0.58, { tag: "jacket-accent" }),
        skirt: celMat(DARK_SLATE, 0.54, { tag: "jacket-skirt" }),
        dark: celMat(DARK_CHARCOAL, 0.56, { tag: "jacket-dark" }),
        glow: celMat("#5ce8d0", 0.85, { tag: "jacket-glow", emissive: true, emissiveIntensity: 0.7 }),
      },
      skinned: [],
      holder: null,
      parts: [],
    },
    armor: {
      mats: {
        primary: celMat("#315b65", 0.50, { tag: "armor-primary" }),
        accent: celMat("#c7d9d2", 0.56, { tag: "armor-accent" }),
        dark: celMat(GUNMETAL, 0.52, { tag: "armor-dark" }),
        undersuit: celMat(NEAR_BLACK, 0.55, { tag: "armor-undersuit" }),
        glow: celMat("#5ce8d0", 0.85, { tag: "armor-glow", emissive: true, emissiveIntensity: 0.85 }),
      },
      skinned: [],
      holder: null,
      parts: [],
    },
    techwear: {
      mats: {
        primary: celMat("#315b65", 0.54, { tag: "tech-primary" }),
        accent: celMat("#c7d9d2", 0.58, { tag: "tech-accent" }),
        pants: celMat(DARK_CHARCOAL, 0.54, { tag: "tech-pants" }),
        dark: celMat(NEAR_BLACK, 0.56, { tag: "tech-dark" }),
        glow: celMat("#5ce8d0", 0.85, { tag: "tech-glow", emissive: true, emissiveIntensity: 0.85 }),
      },
      skinned: [],
      holder: null,
      parts: [],
    },
  };

  // Skinned VRM garments per outfit
  const jTop = retargetGarment("shibu", /Tops_01_CLOTH/, fitShibuTop, styleData.jacket.mats.primary, { name: "jTop" });
  const jSkirt = retargetGarment("shibu", /Bottoms_01_CLOTH/, fitShibuSkirt, styleData.jacket.mats.skirt, { name: "jSkirt", useDonorFoldTex: true });
  if (jTop) styleData.jacket.skinned.push(jTop);
  if (jSkirt) styleData.jacket.skinned.push(jSkirt);

  const aTop = retargetGarment("shibu", /Tops_01_CLOTH/, fitShibuTop, styleData.armor.mats.undersuit, { name: "aTop" });
  const aPants = retargetGarment("saku", /Bottoms_01_CLOTH/, fitSakuPants, styleData.armor.mats.undersuit, { name: "aPants", useDonorFoldTex: true });
  if (aTop) styleData.armor.skinned.push(aTop);
  if (aPants) styleData.armor.skinned.push(aPants);

  const tTop = retargetGarment("shibu", /Tops_01_CLOTH/, fitShibuTop, styleData.techwear.mats.primary, { name: "tTop" });
  const tPants = retargetGarment("saku", /Bottoms_01_CLOTH/, fitSakuPants, styleData.techwear.mats.pants, { name: "tPants", useDonorFoldTex: true });
  if (tTop) styleData.techwear.skinned.push(tTop);
  if (tPants) styleData.techwear.skinned.push(tPants);

  let finalized = false;

  function buildScaledPieces() {
    if (finalized) return;
    finalized = true;
    group.updateMatrixWorld(true);

    const gPos = (humanName) => {
      const n = vrm.humanoid?.getRawBoneNode?.(humanName);
      if (!n) return new THREE.Vector3();
      return group.worldToLocal(n.getWorldPosition(new THREE.Vector3()));
    };

    const pHips = gPos("hips");
    const pSpine = gPos("spine");
    const pChest = gPos("chest");
    const pUChest = gPos("upperChest");
    const pNeck = gPos("neck");
    const pLUA = gPos("leftUpperArm"), pLLA = gPos("leftLowerArm"), pLH = gPos("leftHand");
    const pRUA = gPos("rightUpperArm"), pRLA = gPos("rightLowerArm"), pRH = gPos("rightHand");
    const pLUL = gPos("leftUpperLeg"), pLLL = gPos("leftLowerLeg"), pLF = gPos("leftFoot");
    const pRUL = gPos("rightUpperLeg"), pRLL = gPos("rightLowerLeg"), pRF = gPos("rightFoot");

    const UP = new THREE.Vector3(0, 1, 0);

    function makeBuilder(key) {
      const sd = styleData[key];
      const holder = new THREE.Group();
      holder.name = "Outfit style " + key;
      sd.holder = holder;
      group.add(holder);

      const add = (geo, mat, pos, rot, scl, bone) => {
        ownedGeometries.push(geo);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(pos[0], pos[1], pos[2]);
        if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
        if (scl) mesh.scale.set(scl[0], scl[1], scl[2]);
        mesh.frustumCulled = false;
        mesh.castShadow = true;
        mesh.userData.fgOutfitManaged = true;
        holder.add(mesh);
        sd.parts.push([mesh, bone]);
        return mesh;
      };

      const addLimbTube = (a, b, rA, rB, mat, bone, segs = 14, extendA = 0, extendB = 0, scaleXZ = null) => {
        const dir = new THREE.Vector3().subVectors(b, a);
        const len = dir.length();
        if (len < 1e-4) return null;
        dir.normalize();
        const p0 = a.clone().addScaledVector(dir, -extendA);
        const p1 = b.clone().addScaledVector(dir, extendB);
        const totalLen = p0.distanceTo(p1);
        const mid = p0.clone().add(p1).multiplyScalar(0.5);
        const geo = new THREE.CylinderGeometry(rB, rA, totalLen, segs, 1, false);
        ownedGeometries.push(geo);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(mid);
        mesh.quaternion.setFromUnitVectors(UP, dir);
        if (scaleXZ) mesh.scale.set(scaleXZ[0], 1, scaleXZ[1]);
        mesh.frustumCulled = false;
        mesh.castShadow = true;
        mesh.userData.fgOutfitManaged = true;
        holder.add(mesh);
        sd.parts.push([mesh, bone]);
        return mesh;
      };

      const addLimbRing = (a, b, t, r, h, mat, bone, segs = 14) => {
        const dir = new THREE.Vector3().subVectors(b, a);
        const len = dir.length();
        if (len < 1e-4) return null;
        dir.normalize();
        const pos = a.clone().lerp(b, t);
        const geo = new THREE.CylinderGeometry(r, r, h, segs, 1, false);
        ownedGeometries.push(geo);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(pos);
        mesh.quaternion.setFromUnitVectors(UP, dir);
        mesh.frustumCulled = false;
        mesh.castShadow = true;
        mesh.userData.fgOutfitManaged = true;
        holder.add(mesh);
        sd.parts.push([mesh, bone]);
        return mesh;
      };

      return { add, addLimbTube, addLimbRing, mats: sd.mats, sd };
    }

    // =========================================================================
    // 1. JACKET: Long-sleeve anime street bomber jacket + folded collar + hem + pleated skirt
    // =========================================================================
    {
      const { add, addLimbTube, addLimbRing, mats } = makeBuilder("jacket");
      // Long cuffed sleeves on both arms
      addLimbTube(pLUA, pLLA, 0.064, 0.056, mats.primary, "leftUpperArm", 14, 0.03, 0.02);
      addLimbTube(pRUA, pRLA, 0.064, 0.056, mats.primary, "rightUpperArm", 14, 0.03, 0.02);
      addLimbTube(pLLA, pLH, 0.055, 0.045, mats.primary, "leftLowerArm", 14, 0.015, -0.025);
      addLimbTube(pRLA, pRH, 0.055, 0.045, mats.primary, "rightLowerArm", 14, 0.015, -0.025);
      // Ribbed wrist cuffs + shoulder racing stripes
      addLimbRing(pLLA, pLH, 0.86, 0.048, 0.042, mats.accent, "leftLowerArm", 14);
      addLimbRing(pRLA, pRH, 0.86, 0.048, 0.042, mats.accent, "rightLowerArm", 14);
      addLimbRing(pLUA, pLLA, 0.25, 0.065, 0.024, mats.accent, "leftUpperArm", 14);
      addLimbRing(pRUA, pRLA, 0.25, 0.065, 0.024, mats.accent, "rightUpperArm", 14);

      // Folded street-jacket collar (open in front, folded outward cleanly around back of neck)
      add(new THREE.CylinderGeometry(0.112, 0.098, 0.072, 18, 1, true, -Math.PI * 0.78, Math.PI * 1.56),
        mats.primary, [0, pNeck.y - 0.005, pNeck.z - 0.008], [0, Math.PI, 0], [1.06, 1, 1.0], "upperChest");
      add(new THREE.TorusGeometry(0.110, 0.013, 8, 20, Math.PI * 1.54),
        mats.accent, [0, pNeck.y + 0.028, pNeck.z - 0.008], [Math.PI / 2, 0, Math.PI * 0.73], [1.06, 1.0, 1], "upperChest");

      // Sleek curved inner shirt + open jacket front zipper/lapel panels (contoured to torso)
      add(new THREE.CylinderGeometry(0.142, 0.136, 0.34, 16, 1, true, -0.40, 0.80),
        mats.accent, [0, (pChest.y + pUChest.y) * 0.5 - 0.035, pChest.z + 0.014], [0, 0, 0], [1.05, 1, 0.88], "chest");
      for (const s of [-1, 1]) {
        // Angled front jacket lapel trim flanking the inner shirt
        add(new THREE.BoxGeometry(0.022, 0.34, 0.024), mats.dark, [s * 0.056, (pChest.y + pUChest.y) * 0.5 - 0.035, pChest.z + 0.096], [0.05, s * 0.25, 0], null, "chest");
        // Front slant pocket welts
        add(new THREE.BoxGeometry(0.068, 0.018, 0.020), mats.accent, [s * 0.102, pSpine.y + 0.035, pSpine.z + 0.088], [0, s * 0.35, -s * 0.24], null, "spine");
      }

      // Snug ribbed bomber jacket waist hem wrapping 360°
      add(new THREE.CylinderGeometry(0.162, 0.156, 0.058, 22, 1, false),
        mats.dark, [0, pSpine.y - 0.022, pSpine.z + 0.004], [0, 0, 0], [1.04, 1, 0.78], "spine");
      add(new THREE.CylinderGeometry(0.165, 0.163, 0.015, 22, 1, false),
        mats.accent, [0, pSpine.y + 0.005, pSpine.z + 0.004], [0, 0, 0], [1.04, 1, 0.78], "spine");

      // Back jacket yoke, bold vertical racing stripe & glow seam (distinct from behind!)
      add(new THREE.BoxGeometry(0.24, 0.075, 0.028), mats.accent, [0, pUChest.y + 0.015, pUChest.z - 0.094], [-0.08, 0, 0], null, "upperChest");
      add(new THREE.BoxGeometry(0.052, 0.26, 0.024), mats.accent, [0, pChest.y, pChest.z - 0.094], [-0.04, 0, 0], null, "chest");
      add(new THREE.BoxGeometry(0.018, 0.18, 0.028), mats.glow, [0, pChest.y + 0.02, pChest.z - 0.100], [-0.04, 0, 0], null, "chest");
    }

    // =========================================================================
    // 2. ARMOR: Full cyber-knight cuirass + backplate + chest-mounted pauldrons + tassets + greaves
    // =========================================================================
    {
      const { add, addLimbTube, addLimbRing, mats } = makeBuilder("armor");

      // Full sculpted torso cuirass (wraps front & back cleanly)
      add(new THREE.CylinderGeometry(0.172, 0.145, 0.27, 18, 1, false),
        mats.primary, [0, (pChest.y + pUChest.y) * 0.5 - 0.01, pChest.z + 0.008], [0, 0, 0], [1.08, 1, 0.78], "chest");
      // Sculpted front breastplate bevel + sternum crest + glowing core
      add(new THREE.SphereGeometry(0.135, 16, 12),
        mats.primary, [0, pUChest.y - 0.03, pUChest.z + 0.068], [0, 0, 0], [1.22, 0.86, 0.55], "chest");
      add(new THREE.BoxGeometry(0.062, 0.155, 0.040),
        mats.accent, [0, pUChest.y - 0.03, pUChest.z + 0.118], [0.12, 0, 0], null, "chest");
      add(new THREE.OctahedronGeometry(0.032, 0),
        mats.glow, [0, pUChest.y - 0.015, pUChest.z + 0.142], [0, 0, 0], [0.85, 1.3, 0.45], "chest");

      // Armored gorget / collar
      add(new THREE.CylinderGeometry(0.095, 0.125, 0.072, 16, 1, false),
        mats.dark, [0, pNeck.y - 0.01, pNeck.z - 0.005], [0, 0, 0], [1.05, 1, 0.92], "upperChest");
      add(new THREE.TorusGeometry(0.098, 0.013, 8, 20),
        mats.accent, [0, pNeck.y + 0.023, pNeck.z - 0.005], [Math.PI / 2, 0, 0], [1.05, 0.92, 1], "upperChest");

      // Armored backplate: twin shoulder-blade armor plates + spine ridge + glowing back core
      add(new THREE.BoxGeometry(0.24, 0.25, 0.052),
        mats.primary, [0, pUChest.y - 0.04, pUChest.z - 0.092], [-0.05, 0, 0], null, "chest");
      add(new THREE.BoxGeometry(0.072, 0.28, 0.064),
        mats.dark, [0, pUChest.y - 0.04, pUChest.z - 0.105], [-0.05, 0, 0], null, "chest");
      add(new THREE.BoxGeometry(0.028, 0.18, 0.072),
        mats.glow, [0, pUChest.y - 0.03, pUChest.z - 0.112], [-0.05, 0, 0], null, "chest");
      for (const s of [-1, 1]) {
        add(new THREE.BoxGeometry(0.092, 0.155, 0.040),
          mats.accent, [s * 0.092, pUChest.y - 0.01, pUChest.z - 0.112], [-0.08, -s * 0.22, s * 0.18], null, "chest");
      }

      // Layered angular Valkyrie shoulder pauldrons attached to upperChest so they sit cleanly ON TOP of shoulders in idle/walk/run!
      for (const s of [-1, 1]) {
        const ua = s > 0 ? pLUA : pRUA;
        // Main sweeping shoulder cap
        add(new THREE.SphereGeometry(0.105, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
          mats.primary, [ua.x + s * 0.042, ua.y + 0.022, ua.z], [0, 0, -s * 0.36], [1.32, 0.72, 1.12], "upperChest");
        // Accent beveled rim
        add(new THREE.TorusGeometry(0.104, 0.014, 8, 20),
          mats.accent, [ua.x + s * 0.044, ua.y + 0.002, ua.z], [Math.PI / 2, -s * 0.36, 0], [1.32, 1.12, 1], "upperChest");
        // Lower layered shoulder vane
        add(new THREE.SphereGeometry(0.092, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.45),
          mats.dark, [ua.x + s * 0.068, ua.y - 0.032, ua.z], [0, 0, -s * 0.58], [1.15, 0.65, 1.02], "upperChest");
      }

      // Armored forearm gauntlets / bracers
      addLimbTube(pLLA, pLH, 0.060, 0.050, mats.primary, "leftLowerArm", 12, -0.02, -0.04);
      addLimbTube(pRLA, pRH, 0.060, 0.050, mats.primary, "rightLowerArm", 12, -0.02, -0.04);
      addLimbRing(pLLA, pLH, 0.22, 0.064, 0.026, mats.accent, "leftLowerArm", 12);
      addLimbRing(pRLA, pRH, 0.22, 0.064, 0.026, mats.accent, "rightLowerArm", 12);
      addLimbRing(pLLA, pLH, 0.78, 0.055, 0.026, mats.accent, "leftLowerArm", 12);
      addLimbRing(pRLA, pRH, 0.78, 0.055, 0.026, mats.accent, "rightLowerArm", 12);

      // Armored waist + belt + contoured battle tassets/faulds (front, sides, AND back!)
      add(new THREE.CylinderGeometry(0.145, 0.168, 0.12, 18, 1, false),
        mats.dark, [0, pSpine.y + 0.01, pSpine.z + 0.005], [0, 0, 0], [1.05, 1, 0.78], "spine");
      add(new THREE.CylinderGeometry(0.175, 0.175, 0.052, 20, 1, false),
        mats.accent, [0, pHips.y + 0.02, pHips.z + 0.005], [0, 0, 0], [1.06, 1, 0.82], "hips");
      add(new THREE.BoxGeometry(0.062, 0.062, 0.038),
        mats.glow, [0, pHips.y + 0.02, pHips.z + 0.145], [0, 0, 0], null, "hips");

      // Flared armored hip tassets (conical segmented plates with clean clearance over dark undersuit pants)
      add(new THREE.CylinderGeometry(0.194, 0.258, 0.24, 10, 1, true, -0.45, 0.90),
        mats.primary, [0, pHips.y - 0.11, pHips.z + 0.006], [0, 0, 0], [1.06, 1, 0.92], "hips");
      add(new THREE.CylinderGeometry(0.252, 0.264, 0.030, 10, 1, true, -0.45, 0.90),
        mats.accent, [0, pHips.y - 0.225, pHips.z + 0.006], [0, 0, 0], [1.06, 1, 0.92], "hips");
      add(new THREE.CylinderGeometry(0.198, 0.262, 0.25, 10, 1, true, Math.PI - 0.55, 1.10),
        mats.primary, [0, pHips.y - 0.115, pHips.z + 0.002], [0, 0, 0], [1.06, 1, 0.94], "hips");
      add(new THREE.CylinderGeometry(0.256, 0.268, 0.030, 10, 1, true, Math.PI - 0.55, 1.10),
        mats.accent, [0, pHips.y - 0.235, pHips.z + 0.002], [0, 0, 0], [1.06, 1, 0.94], "hips");
      for (const s of [-1, 1]) {
        const a0 = s > 0 ? Math.PI * 0.5 - 0.42 : -Math.PI * 0.5 - 0.42;
        add(new THREE.CylinderGeometry(0.196, 0.260, 0.23, 8, 1, true, a0, 0.84),
          mats.primary, [0, pHips.y - 0.105, pHips.z + 0.004], [0, 0, 0], [1.08, 1, 0.92], "hips");
        add(new THREE.CylinderGeometry(0.254, 0.266, 0.028, 8, 1, true, a0, 0.84),
          mats.accent, [0, pHips.y - 0.215, pHips.z + 0.004], [0, 0, 0], [1.08, 1, 0.92], "hips");
      }

      // Armored knee guards & shin greaves on both lower legs (generous clearance over pants)
      for (const [ll, ft, bone] of [[pLLL, pLF, "leftLowerLeg"], [pRLL, pRF, "rightLowerLeg"]]) {
        addLimbTube(ll, ft, 0.088, 0.070, mats.primary, bone, 14, -0.015, -0.025);
        addLimbRing(ll, ft, 0.12, 0.092, 0.034, mats.accent, bone, 14);
        addLimbRing(ll, ft, 0.84, 0.076, 0.030, mats.dark, bone, 14);
        add(new THREE.SphereGeometry(0.060, 12, 10),
          mats.accent, [ll.x, ll.y + 0.01, ll.z + 0.062], [0, 0, 0], [0.95, 1.25, 0.65], bone);
      }
    }

    // =========================================================================
    // 3. TECHWEAR: High storm collar + tactical sleeves + X-harness + cyber back-pack + flush cargo pouches
    // =========================================================================
    {
      const { add, addLimbTube, addLimbRing, mats } = makeBuilder("techwear");

      // High wrap-around techwear storm collar with glowing rim
      add(new THREE.CylinderGeometry(0.098, 0.108, 0.112, 18, 1, false),
        mats.dark, [0, pNeck.y + 0.018, pNeck.z - 0.005], [0, 0, 0], [1.05, 1, 0.96], "upperChest");
      add(new THREE.TorusGeometry(0.099, 0.011, 8, 20),
        mats.accent, [0, pNeck.y + 0.070, pNeck.z - 0.005], [Math.PI / 2, 0, 0], [1.05, 0.96, 1], "upperChest");
      add(new THREE.TorusGeometry(0.102, 0.007, 6, 20),
        mats.glow, [0, pNeck.y + 0.036, pNeck.z - 0.005], [Math.PI / 2, 0, 0], [1.05, 0.96, 1], "upperChest");

      // Fitted two-tone techwear windbreaker sleeves (dark upper, primary forearm, accent strap)
      addLimbTube(pLUA, pLLA, 0.058, 0.050, mats.dark, "leftUpperArm", 14, 0.025, 0.015);
      addLimbTube(pRUA, pRLA, 0.058, 0.050, mats.dark, "rightUpperArm", 14, 0.025, 0.015);
      addLimbTube(pLLA, pLH, 0.050, 0.042, mats.primary, "leftLowerArm", 14, 0.01, -0.025);
      addLimbTube(pRLA, pRH, 0.050, 0.042, mats.primary, "rightLowerArm", 14, 0.01, -0.025);
      addLimbRing(pLLA, pLH, 0.80, 0.046, 0.028, mats.accent, "leftLowerArm", 14);
      addLimbRing(pRLA, pRH, 0.80, 0.046, 0.028, mats.accent, "rightLowerArm", 14);
      addLimbRing(pLUA, pLLA, 0.50, 0.057, 0.022, mats.accent, "leftUpperArm", 14);
      addLimbRing(pRUA, pRLA, 0.50, 0.057, 0.022, mats.accent, "rightUpperArm", 14);

      // Front tactical X-harness straps + chest rig buckle
      for (const s of [-1, 1]) {
        add(new THREE.BoxGeometry(0.036, 0.35, 0.022),
          mats.dark, [s * 0.020, (pChest.y + pUChest.y) * 0.5 - 0.02, pChest.z + 0.096], [0.06, 0, s * 0.58], null, "chest");
        add(new THREE.BoxGeometry(0.040, 0.026, 0.185),
          mats.dark, [s * 0.105, pUChest.y + 0.066, pUChest.z], [0, 0, -s * 0.12], null, "upperChest");
      }
      add(new THREE.BoxGeometry(0.082, 0.058, 0.030),
        mats.accent, [0, pChest.y + 0.03, pChest.z + 0.106], [0.06, 0, 0], null, "chest");
      add(new THREE.BoxGeometry(0.046, 0.014, 0.034),
        mats.glow, [0, pChest.y + 0.03, pChest.z + 0.110], [0.06, 0, 0], null, "chest");

      // Compact cyber tech-pack / spine rig on the back (unmistakable from behind!)
      add(new THREE.BoxGeometry(0.20, 0.25, 0.090),
        mats.dark, [0, pUChest.y - 0.05, pUChest.z - 0.130], [-0.05, 0, 0], null, "chest");
      add(new THREE.BoxGeometry(0.158, 0.175, 0.034),
        mats.primary, [0, pUChest.y - 0.045, pUChest.z - 0.168], [-0.05, 0, 0], null, "chest");
      add(new THREE.BoxGeometry(0.172, 0.026, 0.038),
        mats.accent, [0, pUChest.y + 0.050, pUChest.z - 0.164], [-0.05, 0, 0], null, "chest");
      add(new THREE.BoxGeometry(0.172, 0.026, 0.038),
        mats.accent, [0, pUChest.y - 0.140, pUChest.z - 0.164], [-0.05, 0, 0], null, "chest");
      add(new THREE.BoxGeometry(0.022, 0.14, 0.040),
        mats.glow, [0, pUChest.y - 0.045, pUChest.z - 0.174], [-0.05, 0, 0], null, "chest");

      // Tactical utility belt + flush hip pouches + flush thigh cargo pockets
      add(new THREE.CylinderGeometry(0.168, 0.168, 0.050, 20, 1, false),
        mats.dark, [0, pHips.y + 0.02, pHips.z + 0.004], [0, 0, 0], [1.05, 1, 0.80], "hips");
      add(new THREE.BoxGeometry(0.060, 0.056, 0.034),
        mats.accent, [0, pHips.y + 0.02, pHips.z + 0.142], [0, 0, 0], null, "hips");
      for (const s of [-1, 1]) {
        add(new THREE.BoxGeometry(0.056, 0.088, 0.105),
          mats.dark, [s * 0.172, pHips.y - 0.02, pHips.z + 0.01], [0, 0, s * 0.06], null, "hips");
        add(new THREE.BoxGeometry(0.060, 0.020, 0.108),
          mats.accent, [s * 0.173, pHips.y + 0.012, pHips.z + 0.01], [0, 0, s * 0.06], null, "hips");
        const ul = s > 0 ? pLUL : pRUL;
        const ll = s > 0 ? pLLL : pRLL;
        const legBone = s > 0 ? "leftUpperLeg" : "rightUpperLeg";
        addLimbRing(ul, ll, 0.44, 0.084, 0.028, mats.dark, legBone, 14);
        add(new THREE.BoxGeometry(0.036, 0.125, 0.095),
          mats.primary, [ul.x + s * 0.072, (ul.y + ll.y) * 0.50, ul.z + 0.005], [0, 0, 0], null, legBone);
        add(new THREE.BoxGeometry(0.040, 0.022, 0.098),
          mats.accent, [ul.x + s * 0.073, (ul.y + ll.y) * 0.50 + 0.044, ul.z + 0.005], [0, 0, 0], null, legBone);
      }
    }

    // Merge static meshes sharing the same (boneName, material) to cut ~20-25 draw calls on mobile.
    function mergeGroupGeos(meshes) {
      let totalVerts = 0;
      const prepped = [];
      for (const mesh of meshes) {
        mesh.updateMatrix();
        const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
        g.applyMatrix4(mesh.matrix);
        const pos = g.attributes.position;
        if (!pos) { g.dispose(); continue; }
        if (!g.attributes.normal) g.computeVertexNormals();
        totalVerts += pos.count;
        prepped.push(g);
      }
      const posArr = new Float32Array(totalVerts * 3);
      const normArr = new Float32Array(totalVerts * 3);
      let off = 0;
      for (const g of prepped) {
        const p = g.attributes.position.array;
        const n = g.attributes.normal.array;
        posArr.set(p, off * 3);
        normArr.set(n, off * 3);
        off += g.attributes.position.count;
        g.dispose();
      }
      const merged = new THREE.BufferGeometry();
      merged.setAttribute("position", new THREE.BufferAttribute(posArr, 3));
      merged.setAttribute("normal", new THREE.BufferAttribute(normArr, 3));
      merged.computeBoundingSphere();
      ownedGeometries.push(merged);
      return merged;
    }

    group.updateMatrixWorld(true);
    for (const key of Object.keys(styleData)) {
      const sd = styleData[key];
      const buckets = new Map(); // boneName -> Map(mat -> Mesh[])
      for (const [mesh, boneName] of sd.parts) {
        let bm = buckets.get(boneName);
        if (!bm) { bm = new Map(); buckets.set(boneName, bm); }
        let arr = bm.get(mesh.material);
        if (!arr) { arr = []; bm.set(mesh.material, arr); }
        arr.push(mesh);
      }
      const mergedParts = [];
      for (const [boneName, matMap] of buckets) {
        const node = vrm.humanoid?.getRawBoneNode?.(boneName);
        for (const [mat, list] of matMap) {
          let finalMesh;
          if (list.length === 1) {
            finalMesh = list[0];
          } else {
            const mGeo = mergeGroupGeos(list);
            for (const old of list) sd.holder.remove(old);
            finalMesh = new THREE.Mesh(mGeo, mat);
            finalMesh.frustumCulled = false;
            finalMesh.castShadow = true;
            finalMesh.userData.fgOutfitManaged = true;
            sd.holder.add(finalMesh);
          }
          finalMesh.visible = false;
          if (node) node.attach(finalMesh);
          mergedParts.push([finalMesh, boneName]);
        }
      }
      sd.parts = mergedParts;
      if (sd.holder) sd.holder.visible = false;
    }
  }

  function setMatColor(m, hex, shadeK) {
    if (!m) return;
    m.color?.set(hex);
    m.shadeColorFactor?.set(new THREE.Color(hex).multiplyScalar(shadeK));
  }

  let currentStyle = null;

  function apply(look = {}) {
    if (!finalized) buildScaledPieces();
    const raw = look.outfit || "jacket";
    const want = styleData[raw] ? raw : "jacket";
    const primary = look.outfitPrimary || "#315b65";
    const accent = look.outfitAccent || "#c7d9d2";
    const glow = look.glowColor || "#5ce8d0";

    for (const m of baseDressMeshes) m.visible = false;

    for (const sm of baseShoeMeshes) {
      const mats = [].concat(sm.material || []);
      for (const m of mats) {
        if (!m) continue;
        if (want === "armor") setMatColor(m, GUNMETAL, 0.5);
        else if (want === "techwear") setMatColor(m, NEAR_BLACK, 0.55);
        else setMatColor(m, DARK_CHARCOAL, 0.55);
      }
    }

    for (const key of Object.keys(styleData)) {
      const sd = styleData[key];
      const on = key === want;
      for (const sm of sd.skinned) sm.visible = on;
      for (const [mesh] of sd.parts) mesh.visible = on;
      if (sd.holder) sd.holder.visible = on;
    }

    const active = styleData[want];
    if (active) {
      const m = active.mats;
      setMatColor(m.primary, primary, want === "armor" ? 0.50 : 0.54);
      setMatColor(m.accent, accent, 0.58);
      if (m.glow) {
        setMatColor(m.glow, glow, 0.85);
        m.glow.emissive?.set(glow);
      }
      if (want === "jacket" && m.skirt) {
        const sc = new THREE.Color(DARK_SLATE).lerp(new THREE.Color(primary), 0.25);
        m.skirt.color?.copy(sc);
        m.skirt.shadeColorFactor?.copy(sc.clone().multiplyScalar(0.52));
      }
      if (want === "techwear" && m.pants) {
        const pc = new THREE.Color(DARK_CHARCOAL).lerp(new THREE.Color(primary), 0.16);
        m.pants.color?.copy(pc);
        m.pants.shadeColorFactor?.copy(pc.clone().multiplyScalar(0.52));
      }
    }
    currentStyle = want;
  }

  function dispose() {
    for (const m of ownedMaterials) { try { m.dispose(); } catch {} }
    for (const g of ownedGeometries) { try { g.dispose(); } catch {} }
    for (const t of ownedTextures) { try { t.dispose(); } catch {} }
  }

  return { apply, finalize: buildScaledPieces, dispose, getCurrentStyle: () => currentStyle };
}
