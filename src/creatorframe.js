/* Creator camera framing. Phone fits the whole avatar and pedestal to the
   unobstructed portion of the canvas. Projection-only changes preserve orbit,
   and the authored world camera receives no creator projection offsets. */
import * as THREE from "three";

export function createCreatorFraming({ camera, controls, characterRoot, getFigure, isWorldActive, editor }) {
  const box = new THREE.Box3(), hairBox = new THREE.Box3(), tmp = new THREE.Vector3();
  const coarse = matchMedia("(pointer: coarse)");
  const homeDistance = Math.max(1, camera.position.distanceTo(controls.target));
  let pedestalDisc, lastLayout = "", debugBounds;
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
    // Optional hair-polish pack: fit actual silhouettes when they exceed the
    // padded bone bounds without shifting the eye-editing close-up upward.
    if(n && focus==="body")fig.traverseVisible(o=>{
      if(!o.isMesh||!["sculptedHair","hairTie"].includes(o.name))return;
      if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
      if(o.geometry.boundingBox)box.union(hairBox.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld));
    });
    return box;
  }

  /* Screen rect (CSS px) that is free of creator UI. */
  function freeRect() {
    const W = window.innerWidth, H = window.innerHeight;
    let top = 8, bottom = H - 8, left = 8, right = W - 8;
    const st = document.getElementById("status");
    if (st && st.getClientRects().length) top = Math.max(top, st.getBoundingClientRect().bottom + 6);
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
    const landscape = W > H;
    const phone = coarse.matches || W < 700 || (landscape && H < 600);
    return { left, top, right, bottom, mode, W, H, phone, landscape };
  }

  function project(p) {
    const v = p.project(camera);
    return [(v.x + 1) / 2 * window.innerWidth, (1 - v.y) / 2 * window.innerHeight];
  }
  function screenBox(bb) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) {
      const [sx, sy] = project(tmp.set(x, y, z));
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
    return { x0, y0, x1, y1 };
  }

  // The disc is the only horizontal CylinderGeometry on a creator scene group.
  // Read its authored dimensions rather than duplicating radius or height.
  function findDisc() {
    const stage = characterRoot.parent;
    for (const group of stage?.children || []) {
      if (!group.isGroup || group === characterRoot) continue;
      const disc = group.children.find(o => {
        const g = o.geometry;
        return g?.type === "CylinderGeometry" && g.parameters.radiusBottom > .8 &&
          g.parameters.height > 0 && g.parameters.height < .5 &&
          group.children.some(k => k.geometry?.type === "TorusGeometry");
      });
      if (disc) return disc;
    }
    return null;
  }

  function padForDisc(bounds) {
    pedestalDisc ||= findDisc();
    if (!pedestalDisc) return;
    pedestalDisc.updateWorldMatrix(true, false);
    const { radiusBottom, radiusTop, height } = pedestalDisc.geometry.parameters;
    // Project the two rims, not the corners of an axis-aligned square around
    // the disc: square corners would waste the phone's scarce vertical room.
    for (const [radius, y] of [[radiusBottom, -height / 2], [radiusTop, height / 2 + .063]]) {
      for (let i = 0; i < 28; i++) {
        const angle = i * Math.PI / 14;
        const [sx, sy] = project(tmp.set(radius * Math.cos(angle), y, radius * Math.sin(angle)).applyMatrix4(pedestalDisc.matrixWorld));
        bounds.x0 = Math.min(bounds.x0, sx); bounds.x1 = Math.max(bounds.x1, sx);
        bounds.y0 = Math.min(bounds.y0, sy); bounds.y1 = Math.max(bounds.y1, sy);
      }
    }
  }

  function clear() {
    if (!applied) return;
    camera.clearViewOffset(); camera.zoom = 1; camera.updateProjectionMatrix();
    applied = false; curZoom = 1; curOx = 0; curOy = 0; lastLayout = ""; debugBounds = undefined;
  }

  function update() {
    const now = performance.now(), dt = Math.min((now - lastT) / 1000, 0.1); lastT = now;
    if (isWorldActive()) { clear(); return; }
    const bb = charBox();
    if (!bb) return;
    if (focus === "face" && faceUntil && now > faceUntil) { focus = "body"; faceUntil = 0; }

    // Base projection: no view offset, zoom 1.
    camera.clearViewOffset(); camera.zoom = 1; camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const free = freeRect();
    // Portrait: the status label is a small top-left caption, and the avatar
    // is centred, so the avatar may use the strip beside it.
    if (free.phone && !free.landscape && focus === "body") free.top = 8;
    const freeW = Math.max(40, free.right - free.left), freeH = Math.max(40, free.bottom - free.top);
    const sb = screenBox(bb);
    const frame = { ...sb };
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
      if (free.phone) {
        padForDisc(frame);
        const fit = Math.min(
          freeW * .97 / Math.max(1, frame.x1 - frame.x0),
          freeH * .97 / Math.max(1, frame.y1 - frame.y0)
        );
        // Use the left docked preview to its full height in landscape.
        // A near orbit zoom may fill the available rect, never cut the disc.
        const pinch = homeDistance / Math.max(1, camera.position.distanceTo(controls.target));
        zoom = Math.min(fit, fit * pinch * (free.landscape ? .98 : .95), 3.2);
        // Portrait: the disc-inclusive fit left the avatar at ~33% of the
        // screen. Size the avatar itself to ~56% of the viewport, capped so
        // the avatar (not the pedestal) stays inside the unobstructed rect.
        if (!free.landscape && focus === "body") {
          const charH = Math.max(1, sb.y1 - sb.y0), charW = Math.max(1, sb.x1 - sb.x0);
          const want = free.H * .56 / charH;
          const room = Math.min((freeH - 6) / charH, (freeW - 10) / charW);
          zoom = Math.min(Math.max(zoom, want), room, 3.2);
        }
      } else {
        const fit = Math.min(freeH * .94 / Math.max(1, sb.y1 - sb.y0), 1);
        zoom = Math.max(.5, fit);
      }
      cx = (frame.x0 + frame.x1) / 2; cy = (frame.y0 + frame.y1) / 2;
      if (free.phone && !free.landscape) { cx = (sb.x0 + sb.x1) / 2; cy = (sb.y0 + sb.y1) / 2; }
    }
    // Screen position scales around the viewport centre with zoom.
    const W = free.W, H = free.H;
    const zcx = W / 2 + (cx - W / 2) * zoom, zcy = H / 2 + (cy - H / 2) * zoom;
    let tx = (free.left + free.right) / 2, ty = (free.top + free.bottom) / 2;
    if (focus !== "face") {
      const scaledH = (frame.y1 - frame.y0) * zoom;
      if (scaledH > freeH) ty = free.bottom - scaledH / 2;
    }
    const targetOx = zcx - tx, targetOy = zcy - ty;
    const layout = `${W}/${H}/${free.mode}/${editor.dataset.open}`;
    const k = layout !== lastLayout ? 1 : 1 - Math.exp(-10 * dt);
    lastLayout = layout;
    curZoom += (zoom - curZoom) * k; curOx += (targetOx - curOx) * k; curOy += (targetOy - curOy) * k;
    const clampedZoom = free.phone && focus === "body"
      ? (free.landscape
        ? Math.min(curZoom, (freeW - 6) / Math.max(1, frame.x1 - frame.x0), (freeH - 6) / Math.max(1, frame.y1 - frame.y0))
        : Math.min(curZoom, (freeW - 6) / Math.max(1, sb.x1 - sb.x0), (freeH - 6) / Math.max(1, sb.y1 - sb.y0)))
      : curZoom;
    // Smooth focus changes, but do not display a clipped silhouette while
    // leaving the face view or dragging the orbit near the edge of the sheet.
    if (free.phone && focus === "body") {
      const kb = free.landscape ? frame : sb;
      const lx = W / 2 + (kb.x0 - W / 2) * clampedZoom;
      const rx = W / 2 + (kb.x1 - W / 2) * clampedZoom;
      const ty0 = H / 2 + (kb.y0 - H / 2) * clampedZoom;
      const by = H / 2 + (kb.y1 - H / 2) * clampedZoom;
      curOx = THREE.MathUtils.clamp(curOx, rx - free.right + 3, lx - free.left - 3);
      curOy = THREE.MathUtils.clamp(curOy, by - free.bottom + 3, ty0 - free.top - 3);
    }
    debugBounds = focus === "body" ? {
      left: W / 2 + (frame.x0 - W / 2) * clampedZoom - curOx,
      right: W / 2 + (frame.x1 - W / 2) * clampedZoom - curOx,
      top: H / 2 + (frame.y0 - H / 2) * clampedZoom - curOy,
      bottom: H / 2 + (frame.y1 - H / 2) * clampedZoom - curOy
    } : undefined;
    if (Math.abs(clampedZoom - 1) < .002 && Math.abs(curOx) < .5 && Math.abs(curOy) < .5) { applied = false; return; }
    camera.zoom = clampedZoom;
    camera.setViewOffset(W, H, curOx, curOy, W, H);
    applied = true;
  }

  return {
    update,
    focusFace(ms = 6000) { focus = "face"; faceUntil = ms ? performance.now() + ms : 0; },
    focusBody() { focus = "body"; faceUntil = 0; },
    get focus() { return focus; },
    debug() { return { focus, curZoom, curOx, curOy, free: freeRect(), bounds: debugBounds }; }
  };
}
