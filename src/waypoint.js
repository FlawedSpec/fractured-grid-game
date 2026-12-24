/* Session 31: on-screen quest guide. A glowing diamond + distance sits over the
   tracked objective; when the objective is off screen (or behind the camera) an
   arrow pins to the screen edge and points the way. DOM only: no extra draws,
   so the phone render budget is untouched. No text beyond the distance. */
import * as THREE from "three";

export function createWaypoint({ camera, characterRoot, quests, combat, world, shrines }) {
  const style = document.createElement("style");
  style.textContent = `
#fg-waypoint{position:fixed;left:0;top:0;z-index:22;pointer-events:none;display:none;flex-direction:column;align-items:center;gap:3px;transform:translate(-50%,-50%);will-change:transform;font-family:var(--fg-sans,sans-serif)}
#fg-waypoint.on{display:flex}
#fg-waypoint .wp-icon{position:relative;width:32px;height:32px}
#fg-waypoint .wp-diamond{position:absolute;inset:6px;border:2px solid #e9fbff;background:rgba(72,232,236,.55);transform:rotate(45deg);box-shadow:0 0 10px 3px rgba(72,232,236,.75),inset 0 0 6px rgba(255,255,255,.8);border-radius:3px}
#fg-waypoint .wp-arrow{position:absolute;inset:0;display:none}
#fg-waypoint.edge .wp-arrow{display:block}
#fg-waypoint.edge .wp-diamond{inset:10px}
#fg-waypoint .wp-arrow i{position:absolute;left:50%;top:-11px;width:0;height:0;margin-left:-9px;border-left:9px solid transparent;border-right:9px solid transparent;border-bottom:13px solid #d38bff;filter:drop-shadow(0 0 4px #b84cff)}
#fg-waypoint .wp-dist{font-size:12px;font-weight:700;color:#eafcff;background:rgba(22,13,34,.72);border:1px solid rgba(72,232,236,.55);border-radius:8px;padding:1px 6px;white-space:nowrap;text-shadow:0 1px 2px #000}
@media(pointer:coarse){#fg-waypoint .wp-icon{width:30px;height:30px}#fg-waypoint .wp-dist{font-size:11px}}
`;
  document.head.appendChild(style);
  const el = document.createElement("div");
  el.id = "fg-waypoint";
  el.setAttribute("aria-hidden", "true");
  el.innerHTML = `<div class="wp-icon"><div class="wp-arrow"><i></i></div><div class="wp-diamond"></div></div><div class="wp-dist"></div>`;
  document.body.appendChild(el);
  const arrow = el.querySelector(".wp-arrow"), distEl = el.querySelector(".wp-dist");
  const v = new THREE.Vector3(), camDir = new THREE.Vector3();
  let npcCache = [], npcAt = 0, shown = false, lastText = "";

  function npcPos(id) {
    const now = performance.now();
    if (now - npcAt > 1000) { npcAt = now; try { npcCache = world.story?.npcPositions?.() || []; } catch { npcCache = []; } }
    return npcCache.find(n => n.id === id) || null;
  }
  function target() {
    const sg = shrines?.getGuideTarget?.();
    if (sg) return { x: sg.x, z: sg.z };
    const st = quests.getState();
    const a = st.active;
    const obj = a && st.accepted?.[a.id]?.objective;
    if (!obj) return null;
    const p = characterRoot.position;
    const near = (list) => list.reduce((b, q) => !b || Math.hypot(q.x - p.x, q.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? q : b, null);
    if (["goto", "stealth", "escape", "cast"].includes(obj.type) && Number.isFinite(obj.x)) return { x: obj.x, z: obj.z, room: obj.room };
    if (obj.type === "collect") {
      const left = st.accepted?.[a.id]?.collectLeft;
      if (left?.length) { const q = near(obj.ordered ? left.slice(0, 1) : left); return { x: q.x, z: q.z, room: obj.room }; }
      return null;
    }
    if (obj.type === "talk") {
      const n = npcPos(obj.npc);
      return n ? { x: n.x, z: n.z } : null;
    }
    if (obj.type === "defeat" || obj.type === "defend") {
      const live = (combat.getState().enemies || []).filter(e => e.state !== "dying" && (!obj.enemy || e.type === obj.enemy || obj.type === "defend"));
      if (live.length) { const e = near(live); return { x: e.x, z: e.z }; }
      const sp = obj.spawn;
      if (sp && Number.isFinite(sp.x)) return { x: sp.x, z: sp.z };
    }
    return null;
  }
  function hide() { if (shown) { el.classList.remove("on"); shown = false; } }

  function update() {
    if (!world.isActive?.() || document.body.classList.contains("story-busy")) return hide();
    const journal = document.querySelector(".fg-journal");
    if (journal && !journal.hidden) return hide();
    const t = target();
    if (!t) return hide();
    const p = characterRoot.position;
    const dist = Math.hypot(t.x - p.x, t.z - p.z);
    const W = window.innerWidth, H = window.innerHeight;
    const y = (world.heightAt ? world.heightAt(t.x, t.z) : 0) + 2.6;
    v.set(t.x, y, t.z);
    camera.updateMatrixWorld();
    const cam = v.clone().applyMatrix4(camera.matrixWorldInverse);
    const behind = cam.z > -camera.near;
    v.project(camera);
    let sx = (v.x + 1) / 2 * W, sy = (1 - v.y) / 2 * H;
    if (behind) { sx = W - sx; sy = H - sy; }
    const coarse = matchMedia("(pointer: coarse)").matches;
    const mx = coarse ? 34 : 44, top = coarse ? 70 : 64, bottom = coarse ? (W > H ? 120 : 210) : 120;
    const inside = !behind && sx > mx && sx < W - mx && sy > top && sy < H - bottom;
    let edge = false, angle = 0;
    if (!inside) {
      edge = true;
      const cx = W / 2, cy = H / 2;
      let dx = sx - cx, dy = sy - cy;
      if (Math.abs(dx) < .01 && Math.abs(dy) < .01) dy = 1;
      const hw = W / 2 - mx, hh = Math.min(cy - top, H - bottom - cy);
      const k = Math.min(hw / Math.max(Math.abs(dx), .01), hh / Math.max(Math.abs(dy), .01));
      sx = cx + dx * k; sy = cy + dy * k;
      angle = Math.atan2(dx, -dy) * 180 / Math.PI;
    }
    el.classList.toggle("edge", edge);
    arrow.style.transform = `rotate(${angle.toFixed(1)}deg)`;
    el.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px) translate(-50%,-50%)`;
    const text = `${Math.round(dist)} m`;
    if (text !== lastText) { distEl.textContent = text; lastText = text; }
    if (!shown) { el.classList.add("on"); shown = true; }
    el.dataset.edge = edge ? "1" : "0";
  }
  return { update, element: el };
}
