# Credits

- **ECHO-7 base model:** "Vita" beta sample from VRoid Studio (pixiv Inc.), VRM 0.x, **CC0 1.0** (the model's own VRM metadata says licenseName "CC0"; commercial use allowed, modification allowed). Source: https://github.com/madjin/vrm-samples/blob/master/vroid/beta/Vita.vrm . Restyled (recolored and re-textured, thumbnail removed, textures downsized) by `tools/make_echo7_vrm.py`. Credit is not required; "VRoid Studio sample model by pixiv" is appreciated.
- **Animations (idle, walk, run):** Universal Animation Library (Standard) by Quaternius, **CC0 1.0**, https://quaternius.com/packs/universalanimationlibrary.html . Used as VRMA clips converted by sanamiy/open-vrma (conversion CC0, tool MIT): https://huggingface.co/datasets/Sanami/open-vrma (`quaternius/ual1/Idle_Loop.vrma`, `Walk_Loop.vrma`, `Jog_Fwd_Loop.vrma`). Appreciated credit: "Animations by Quaternius (https://quaternius.com/)".
- **Libraries:** three.js (MIT), @pixiv/three-vrm and @pixiv/three-vrm-animation 3.5.5 (MIT), loaded from jsDelivr.
- **Sky and floor:** Poly Haven CC0, see NOTES.md session 6 (Qwantani Night Puresky HDRI, Large Floor Tiles 02).

- **Session 9 attachments:** armor shells, pauldron rings and the head module are procedural three.js meshes (no new assets). The restyle recolors the CC0 Vita textures only; no official art is copied into the repo.

- **Session 10 hair:** procedural three.js hair strands (no new assets); Vita's hair meshes are hidden.

- **Session 11 plaza details:** procedural three.js props, holograms, Fracture landmark and particles (no new assets).

- **Session 13 quest and combat:** procedural drones, beacons and HUD only (no new assets). Quest data is in src/quests/cracked_signal.json.

- **Session 14 animations (ECHO-7 and Kaizen):** Universal Animation Library (Standard) and Universal Animation Library 2 by Quaternius, **CC0 1.0** (https://quaternius.com/). Converted to VRMA by sanamiy/open-vrma (conversion CC0, tool MIT): https://huggingface.co/datasets/Sanami/open-vrma . Files in `assets/char/`: `Punch_Jab`, `Punch_Cross`, `Roll`, `Hit_Chest`, `Death01` (quaternius/ual1) and `Melee_Hook`, `LayToIdle`, `Shield_OneShot`, `Sword_Regular_A`, `Sword_Regular_B`, `Sword_Regular_C` (quaternius/ual2). Credit text: "Animations by Quaternius (https://quaternius.com/), CC0 1.0".
- **Kaizen base model:** the same CC0 "Vita" VRoid beta sample (pixiv Inc.) as ECHO-7, restyled by `tools/make_kaizen_vrm.py` (skin, hair and clothing recolors only). Her blade, armor shells, cape and glitch cubes are procedural three.js meshes (no new assets). Her hair is Vita's own hair mesh recolored; a VRoid pass is planned.

- **Session 15 "Lowline" world overhaul:** all new world art is procedural three.js geometry and shaders (sky, buildings, plaza, landmarks, The Fracture, skyline). Window, shopfront, sign, chalk and rune textures are drawn at runtime on a canvas, with abstract glyphs only. No new asset files were added (0 MB). The ground still uses the Poly Haven **Large Floor Tiles 02** maps (CC0, https://polyhaven.com/a/large_floor_tiles_02) as detail texture. The Qwantani Night Puresky HDRI is no longer loaded; it is still in `assets/world/` but unused.

- **Session 17 NPC VRM characters:** cel-shaded VRoid sample models from https://github.com/madjin/vrm-samples (`vroid/` folder), restyled and shrunk for the game. Every model's own VRM metadata says **licenseName "CC0"** and commercial use allowed; credit is not required; "VRoid Studio sample model by pixiv" is appreciated. Files in `assets/char/npc/`:
  - `saku.vrm` — Sakurada Fumiriya (male student) from `vroid/beta/Sakurada_Fumiriya.vrm`, **CC0 1.0**. Used for Cipher, the Repair Vendor, the Night Watch and the Porter, with per-NPC hair and garment tints.
  - `shino.vrm` — Sendagaya Shino (female student) from `vroid/beta/Sendagaya_Shino.vrm`, **CC0 1.0**. Used for the Courier, the Roof Runner and the Tea Vendor, with per-NPC hair and garment tints.
  - `dark.vrm` — Darkness Shibu (gothic dress) from `vroid/beta/Darkness_Shibu.vrm`, **CC0 1.0**. Used for the Wall Keeper, the Signal Tinker and the Shelter Keeper, with per-NPC hair and garment tints.
  - `echo7.vrm` and `kaizen.vrm` — lighter copies of the existing ECHO-7 and Kaizen models (same CC0 Vita sample, already credited above) used only as story stand-ins when the other character is in the plaza.
  Optimization (thumbnail, unused maps and unused morphs dropped; textures capped at 512; primitives merged) is in `tools/opt_npc_base.py` and `tools/shrink_npc_vrm.py`. Idle pose is the existing Quaternius `Idle_Loop.vrma` (CC0), already credited.

- **Session 24 VRoid bodies (assets/vrm/):** three more VRoid Studio beta sample models from https://github.com/madjin/vrm-samples (`vroid/beta/`), each with VRM metadata **licenseName "CC0"**: `Vivi.vrm`, `Victoria_Rubin.vrm`, `Sendagaya_Shibu.vrm`. Game-ready copies (textures downsized to 512 px, unused maps and morph normals dropped, hair/skin/clothes meshes decimated with meshoptimizer, primitives merged, unused expression morphs dropped) by `tools/artbench/` scripts: `vivi_crowd.vrm`, `victoria_crowd.vrm`, `shibu_crowd.vrm` (about 11k triangles each) and `vivi_player.vrm` (about 17.8k triangles). Credit is not required; "VRoid Studio sample models by pixiv" is appreciated. Armor plates, visors, sigils and coats on these bodies are procedural three.js meshes (`src/armor_ref.js`), no new assets.
- **Session 24 reference only (not shipped):** an AI-generated "Anime City Street" scene was looked at for mood only; none of it is in the game. If Polyfork (https://polyfork.dev) CC BY 4.0 props are added later, each needs a line here, for example: `Utility Pole by Polyfork (https://polyfork.dev/asset/utility-pole-574130), CC BY 4.0`.

- **Session 24b enemy bodies:** `assets/vrm/saku_crowd.vrm` is a decimated crowd copy of the CC0 Sakurada Fumiriya VRoid beta sample (same file already credited above as `assets/char/npc/saku.vrm`; VRM metadata licenseName "CC0"). Enemy armor, helmets, slit visors and the Redactor's dark coat are procedural three.js meshes (`src/armor_ref.js`).

- **Lowline, creator, abilities and companion update:** shopfronts, plaza paving, street props, sky, lighting effects, procedural hair, ability effects, and companion meshes are original code-generated art for Fractured Grid, available under CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/). Existing credited game assets remain in use. No external models, textures, font files, or other new asset downloads were added by this update.

- **Enemy and Lowline art pass:** Original procedurally modeled armor, masks, split coat, and plaza inlays. The Dominion Enforcer and The Redactor retain the CC0 Sakurada Fumiriya VRoid skeleton and existing Quaternius clips; no third-party game assets or new runtime dependencies were added.
