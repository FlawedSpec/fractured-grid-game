# assets/vrm (Session 24)

All four files are processed VRoid beta samples (CC0). They are **VRM 0.x** (glTF `extensions.VRM`, MToon), not VRM 1.0. three-vrm 3.5.5 loads them with `VRMLoaderPlugin`; call `VRMUtils.rotateVRM0(vrm)` when `vrm.meta.metaVersion === "0"` (same as `src/npcvrm.js`). In the normalized bone frame these models face **-z** (see `src/armor_ref.js`).

| file | source sample | triangles | size | spring groups / colliders | garment material slots (substring) |
|---|---|---|---|---|---|
| vivi_crowd.vrm | Vivi | 11,011 | 2,172,724 B | 22 / 12 | Tops, Shoes |
| victoria_crowd.vrm | Victoria Rubin | 11,485 | 1,971,864 B | 16 / 12 | Tops, Shoes |
| shibu_crowd.vrm | Sendagaya Shibu | 11,727 | 2,266,376 B | 16 / 12 | Tops, AccessoryNeck, Bottoms, Shoes |
| vivi_player.vrm | Vivi (higher detail) | 17,811 | 2,389,052 B | 22 / 12 | Tops, Shoes |

Common: textures 512 px, 15 expression groups (neutral, a, i, u, e, o, blink, blink_l, blink_r, angry, fun, joy, sorrow + 2 unknown), humanoid bones intact, meshes `Face.baked` (face untouched, morph targets kept), `Body.baked`, `Hair001.baked`. Materials are named like `F00_002_01_Tops_01_CLOTH`, `F00_000_Hair_00_HAIR_01`, `F00_002_02_Body_00_SKIN`, `F00_000_00_Face_00_SKIN`, `..._EYE`.
All three bodies are the female F00 VRoid body (about 1.6-1.7 m raw, scale to target height at runtime).

**Session 24b:** `saku_crowd.vrm` — Sakurada Fumiriya (male student: jacket/coat and pants), from `vroid/beta/Sakurada_Fumiriya.vrm`, VRM metadata licenseName **CC0**. 10,975 triangles, 2,178,340 B, 512 px textures, VRM 0.x. Used for ALL humanoid enemy bodies (Dominion troopers, Enforcer, Erasure scout, Redactor) so they wear pants and a coat instead of a dress. Made with `tools/opt_npc_base.py` + `tools/artbench/decimate.mjs` + `tools/shrink_npc_vrm.py`.
