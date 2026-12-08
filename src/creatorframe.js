/* Session 28: creator camera framing. Keeps the character preview inside the part of the screen that the editor
   panel / bottom sheet does not cover (top half on phone portrait, left side on landscape / desktop), using a
   projection view offset so orbit controls (drag to spin, pinch to zoom) keep working unchanged.
   Focus "face" (eye colour) zooms in on the head while it is being edited. */
import * as THREE from "three";

export function createCreatorFraming({ camera, controls, characterRoot, getFigure, isWorldActive, editor }) {
  const box = new THREE.Box3(), tmp = new THREE.Vector3();
  let focus = "body", faceUntil = 0, curZoom = 1, curOx = 0, curOy = 0, lastT = performance.now();
  let applied = false;

  function charBox() {
    const fig = getFigure();
    box.makeEmpty();
    if (!fig) return null;
    fig.updateMatrixWorld(true);
    let n = 0;
    fig.traverse((o) => { if (o.isBone) { box.expandByPoint(o.getWorldPosition(tmp)); n++; } });
    if (!n) { box.setFromObject(fig); }
    if (box.isEmpty()) return null;
    box.max.y += 0.14; box.min.y -= 0.03; // hair above the head bone, soles below the foot bones
    return box;
  }

  /* Screen rect (CSS px) that is free of creator UI. */
  function freeRect() {
    const W = window.innerWidth, H = window.innerHeight;
    let top = 8, bottom = H - 8, left = 8, right = W - 8;
    const st = document.getElementById("status");
    if (st && st.offsetParent !== null) top = Math.max(top, st.getBoundingClientRect().bottom + 6);
    const r = editor.getBoundingClientRect();
    const shown = editor.dataset.visible === "true" && getComputedStyle(editor).display !== "none" && r.width > 0 && r.height > 0;
    let mode = "none";
    if (shown) {
      // side panel = docked to the right edge and starting at the top (also true when collapsed to just its header)
      const side = r.left > W * 0.3 && r.top < H * 0.25 && r.right > W - 40;
      if (side) { right = Math.min(right, r.left - 8); mode = "side"; }
      else { bottom = Math.min(bottom, r.top - 8); mode = "bottom"; }
    }
    const bu = document.getElementById("bottom-ui");
    if (bu && getComputedStyle(bu).display !== "none") {
      const b = bu.getBoundingClientRect();
      if (b.height > 0 && b.top > top && b.top < bottom && b.right > left && b.left < right) bottom = b.top - 8;
    }
    return { left, top, right, bottom, mode, W, H };
  }

  function project(p) {
    const v = p.clone().project(camera);
    return [(v.x + 1) / 2 * window.innerWidth, (1 - v.y) / 2 * window.innerHeight];
  }
  function screenBox(bb) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) {
      const [sx, sy] = project(new THREE.Vector3(x, y, z));
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
    return { x0, y0, x1, y1 };
  }

  function clear() {
    if (!applied) return;
    camera.clearViewOffset(); camera.zoom = 1; camera.updateProjectionMatrix();
    applied = false; curZoom = 1; curOx = 0; curOy = 0;
  }

  function update() {
    const now = performance.now(), dt = Math.min((now - lastT) / 1000, 0.1); lastT = now;
    if (isWorldActive()) { clear(); return; }
    const bb = charBox();
    if (!bb) return;
    if (focus === "face" && faceUntil && now > faceUntil) { focus = "body"; faceUntil = 0; }

    // Base projection: no view offset, zoom 1.
    camera.clearViewOffset(); camera.zoom = 1; camera.updateProjectionMatrix();
    const free = freeRect();
    const freeW = Math.max(40, free.right - free.left), freeH = Math.max(40, free.bottom - free.top);
    const sb = screenBox(bb);
    const charH = sb.y1 - sb.y0;
    let zoom = 1, cx, cy;
    if (focus === "face") {
      // head region: top ~22% of the body
      const hgt = bb.max.y - bb.min.y;
      const headBB = bb.clone(); headBB.min.y = bb.max.y - hgt * 0.2;
      // tighten horizontally around the head (the body box includes arms / skirt width)
      const mx = (bb.min.x + bb.max.x) / 2, mz = (bb.min.z + bb.max.z) / 2, hw = hgt * 0.17, hd = hgt * 0.16;
      headBB.min.x = mx - hw; headBB.max.x = mx + hw; headBB.min.z = mz - hd; headBB.max.z = mz + hd;
      const hb = screenBox(headBB);
      zoom = Math.min(3.2, Math.max(1, Math.min(freeH * 0.78 / Math.max(1, hb.y1 - hb.y0), freeW * 0.85 / Math.max(1, hb.x1 - hb.x0))));
      cx = (hb.x0 + hb.x1) / 2; cy = (hb.y0 + hb.y1) / 2;
    } else {
      cx = (sb.x0 + sb.x1) / 2; cy = (sb.y0 + sb.y1) / 2;
      // shrink only if the full body cannot fit the free area (leave orbit zoom alone otherwise)
      const fit = Math.min(freeH * 0.94 / Math.max(1, charH), 1);
      zoom = Math.max(0.5, fit);
    }
    // Screen position scales around the viewport centre with zoom.
    const W = free.W, H = free.H;
    const zcx = W / 2 + (cx - W / 2) * zoom, zcy = H / 2 + (cy - H / 2) * zoom;
    let tx = (free.left + free.right) / 2, ty = (free.top + free.bottom) / 2;
    if (focus !== "face") {
      // keep the feet just above the sheet: if the body is taller than the free area, align bottoms
      const scaledH = charH * zoom;
      if (scaledH > freeH) ty = free.bottom - scaledH / 2;
    }
    const targetOx = zcx - tx, targetOy = zcy - ty;
    const k = 1 - Math.exp(-10 * dt);
    curZoom += (zoom - curZoom) * k; curOx += (targetOx - curOx) * k; curOy += (targetOy - curOy) * k;
    if (Math.abs(curZoom - 1) < 0.002 && Math.abs(curOx) < 0.5 && Math.abs(curOy) < 0.5) { applied = false; return; }
    camera.zoom = curZoom;
    camera.setViewOffset(W, H, curOx, curOy, W, H);
    applied = true;
  }

  return {
    update,
    focusFace(ms = 6000) { focus = "face"; faceUntil = ms ? performance.now() + ms : 0; },
    focusBody() { focus = "body"; faceUntil = 0; },
    get focus() { return focus; },
    debug() { return { focus, curZoom, curOx, curOy, free: freeRect() }; }
  };
}
