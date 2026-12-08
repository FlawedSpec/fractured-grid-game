#!/bin/bash
# build.sh  -> work/*.crowd.vrm (<=12k), Vivi.player.vrm (<=25k)
cd /workspace/gg/art-a/work
SH=/workspace/gg/s23b/tools/shrink_npc_vrm.py
node ../decimate.mjs Vivi.opt.vrm Vivi.dec.vrm '{"hair":0.24,"skin":0.45,"cloth":0.55,"other":0.55}' && python3 $SH Vivi.dec.vrm Vivi.crowd.vrm | tail -1
node ../decimate.mjs Victoria_Rubin.opt.vrm Victoria_Rubin.dec.vrm '{"hair":0.22,"skin":0.45,"cloth":0.55,"other":0.55}' && python3 $SH Victoria_Rubin.dec.vrm Victoria_Rubin.crowd.vrm | tail -1
node ../decimate.mjs Sendagaya_Shibu.opt.vrm Sendagaya_Shibu.dec.vrm '{"hair":0.17,"skin":0.45,"cloth":0.5,"other":0.5}' && python3 $SH Sendagaya_Shibu.dec.vrm Sendagaya_Shibu.crowd.vrm | tail -1
node ../decimate.mjs Vivi.opt.vrm Vivi.pdec.vrm '{"hair":0.5,"skin":0.8,"cloth":0.85,"other":0.85}' && python3 $SH Vivi.pdec.vrm Vivi.player.vrm | tail -1
ls -la *.crowd.vrm *.player.vrm
