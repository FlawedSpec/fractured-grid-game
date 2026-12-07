/* Lowline / Neon Plaza layout, from design/world-and-quest-design.md section 2a.
   x east, z south, meters. Playable radius 57 (boundary fence at 57.6, inside the 60 m design radius). */
export const RADIUS = 68;
export const LANDMARKS = {
  fracture: { name: "The Fracture", x: 0, z: -7.6, r: 3 },
  market: { name: "Coil Market", x: -28, z: 8, r: 10 },
  wall: { name: "Memory Wall", x: -15, z: -25, r: 7 },
  skyrail: { name: "Skyrail Steps", x: 37, z: -23, r: 9 },
  glasswatch: { name: "Glasswatch Lane", x: -40, z: -28, r: 8 },
  lantern: { name: "Lantern Court", x: 24, z: 29, r: 13 },
  shelter: { name: "Shelter", x: 12, z: 35, r: 4 },
  relay: {name:"Relay Galleries",x:60,z:-4,r:8},
  transit: {name:"Transit Court",x:30,z:54,r:8},
  exit: { name: "Sealed Crossing", x: 0, z: -53, r: 4 }
};
export const NODES = {
  P: [0, 0], C: [-28, 8], Gn: [-35, -19], G: [-40, -28], M: [-15, -25], Rf: [23, -20], Rk: [30, -9],
  L: [24, 29], S16: [0, 16], E1: [-7, -40], EX: [0, -50], SH: [12, 33], RG:[60,-4], RA:[60,-8], TC:[30,54], TA:[30,50], TW:[22,50]
};
/* Two loops (P-C-G-M-P and P-R-L-P), the direct C-L pedestrian path via (0,16), the Glasswatch spur,
   the shelter spur and the road to the sealed crossing. */
export const PATHS = [
  ["P", "C"], ["C", "Gn"], ["Gn", "M"], ["M", "P"],
  ["P", "Rf"], ["Rf", "Rk"], ["Rk", "L"], ["L", "P"],
  ["C", "S16"], ["S16", "L"],
  ["Gn", "G"], ["L", "SH"], ["M", "E1"], ["E1", "EX"], ["Rk","RG"], ["RG","RA"], ["L","TW"], ["TW","TC"], ["TC","TA"]
].map(([a, b]) => [NODES[a], NODES[b]]);
/* Skyrail deck: solid raised terrace at y = 4, reached by a west stair (with side walls). */
export const DECK = { x0: 33, x1: 41, z0: -27, z1: -19, y: 4, stair: { x0: 26, x1: 33, z0: -24.8, z1: -21.2 } };
export const BEACONS = [[-22, 1], [19, -10], [9, 26]];
export const DRONE_POCKETS = { main: [-37, -22], side: [-42, -30] };

export function segDist(px, pz, [ax, az], [bx, bz]) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (l2 || 1)));
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}
export function pathDist(x, z) { let d = Infinity; for (const s of PATHS) d = Math.min(d, segDist(x, z, s[0], s[1])); return d; }
export function nearestPath(x, z) {
  let best = null, bd = Infinity;
  for (const s of PATHS) { const d = segDist(x, z, s[0], s[1]); if (d < bd) { bd = d; best = s; } }
  return { seg: best, d: bd };
}
export function heightAt(x, z) {
  const D = DECK, S = D.stair;
  if (x >= D.x0 - 0.05 && x <= D.x1 && z >= D.z0 && z <= D.z1) return D.y;
  if (x >= S.x0 && x < D.x0 && z >= S.z0 && z <= S.z1) return D.y * (x - S.x0) / (S.x1 - S.x0);
  return 0;
}

/* Placeholder anchors from design/npcs.json (positions only; side quests are wired next session). */
export const NPC_ANCHORS = [{"id": "lumi", "name": "Lumi", "role": "Companion / entrance guide", "pos": {"x": 2.6, "z": 3.1}}, {"id": "kaizen", "name": "Kaizen", "role": "Main story / optional ally", "pos": {"x": -3, "z": -6}}, {"id": "cipher", "name": "Cipher", "role": "Main story scholar", "pos": {"x": 0, "z": -12}}, {"id": "kage", "name": "Kage", "role": "Independent cyber wolf", "pos": {"x": -5, "z": -6}}, {"id": "scribe", "name": "Scribe", "role": "Cyber owl / scholar companion", "pos": {"x": 1, "z": -12}}, {"id": "repair_vendor", "name": "Repair Vendor", "role": "Side quest giver / repair stall", "pos": {"x": -25, "z": 5}}, {"id": "courier", "name": "Courier", "role": "Side quest giver / dispatch", "pos": {"x": 8, "z": 17}}, {"id": "wall_keeper", "name": "Wall Keeper", "role": "Side quest giver / memorial caretaker", "pos": {"x": -12, "z": -18}}, {"id": "roof_runner", "name": "Roof Runner", "role": "Side quest giver / route practice", "pos": {"x": 28, "z": -12}}, {"id": "watcher", "name": "Night Watch", "role": "Side quest giver / local defense", "pos": {"x": -32, "z": -20}}, {"id": "signal_tinker", "name": "Signal Tinker", "role": "Side quest giver / signal puzzle", "pos": {"x": 22, "z": 22}}, {"id": "tea_vendor", "name": "Tea Vendor", "role": "Ambient stall", "pos": {"x": -18, "z": 8}}, {"id": "porter", "name": "Porter", "role": "Ambient worker", "pos": {"x": -22, "z": 12}}, {"id": "shelter_keeper", "name": "Shelter Keeper", "role": "Ambient refuge contact", "pos": {"x": 12, "z": 35}}];

export function locationName(x,z){
  let name="Neon Plaza", best=Infinity;
  for(const l of Object.values(LANDMARKS)){const d=Math.hypot(x-l.x,z-l.z);if(d<=l.r&&d<best){best=d;name=l.name;}}
  return name;
}
