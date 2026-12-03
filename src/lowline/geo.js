/* Tiny static-geometry accumulator: everything static in Lowline is merged per material
   (one draw call per material), built from quads, boxes, cylinders and arbitrary geometries. */
export class Acc {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = null; }
  tri(a, b, c, n, ua, ub, uc) {
    this.p.push(...a, ...b, ...c); this.n.push(...n, ...n, ...n); this.u.push(...ua, ...ub, ...uc);
  }
  quad(a, b, c, d, n, uv = [[0, 0], [1, 0], [1, 1], [0, 1]]) { this.tri(a, b, c, n, uv[0], uv[1], uv[2]); this.tri(a, c, d, n, uv[0], uv[2], uv[3]); }
  geometry(THREE) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.u, 2));
    if (this.c) g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    return g;
  }
}
/* A frame = translation + yaw. Points are given in the local frame (x right, z front/out, y up). */
export class Frame {
  constructor(x = 0, z = 0, yaw = 0, y = 0) { this.x = x; this.z = z; this.y = y; this.c = Math.cos(yaw); this.s = Math.sin(yaw); this.yaw = yaw; }
  p(x, y, z) { return [this.x + x * this.c + z * this.s, this.y + y, this.z - x * this.s + z * this.c]; }
  v(x, y, z) { return [x * this.c + z * this.s, y, -x * this.s + z * this.c]; }
}
export class Builder {
  constructor(THREE) { this.THREE = THREE; this.accs = new Map(); }
  acc(key) { if (!this.accs.has(key)) this.accs.set(key, new Acc()); return this.accs.get(key); }
  /* Axis-aligned box in frame f. mats: {side, top, bottom?}; uv: {su, sv, ou, ov} world-scale (meters per texture repeat) or "unit". */
  box(f, x0, x1, y0, y1, z0, z1, mats, uv = { su: 4, sv: 4, ou: 0, ov: 0 }) {
    const side = typeof mats === "string" ? mats : mats.side, top = typeof mats === "string" ? mats : mats.top;
    const A = this.acc(side);
    const faces = [
      [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], x1 - x0],
      [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], x1 - x0],
      [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], z1 - z0],
      [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], z1 - z0]
    ];
    for (const [a, b, c, d, n, len] of faces) {
      let uvs;
      if (uv === "unit") uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
      else if (uv.band) uvs = [[uv.band[0], 0], [uv.band[1], 0], [uv.band[1], 1], [uv.band[0], 1]];
      else { const u0 = uv.ou || 0, u1 = u0 + len / uv.su, v0 = (uv.ov || 0) + y0 / uv.sv, v1 = (uv.ov || 0) + y1 / uv.sv; uvs = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]; }
      A.quad(f.p(...a), f.p(...b), f.p(...c), f.p(...d), f.v(...n), uvs);
    }
    if (top) {
      const T = this.acc(top);
      T.quad(f.p(x0, y1, z1), f.p(x1, y1, z1), f.p(x1, y1, z0), f.p(x0, y1, z0), [0, 1, 0], [[x0 / 4, z1 / 4], [x1 / 4, z1 / 4], [x1 / 4, z0 / 4], [x0 / 4, z0 / 4]]);
      if (mats.bottom) this.acc(mats.bottom).quad(f.p(x0, y0, z0), f.p(x1, y0, z0), f.p(x1, y0, z1), f.p(x0, y0, z1), [0, -1, 0]);
    }
  }
  /* Single faced quad (e.g. sign panels), normal along +z in frame. */
  panel(f, x0, x1, y0, y1, z, mat, uvs, back = false) {
    const A = this.acc(mat);
    A.quad(f.p(x0, y0, z), f.p(x1, y0, z), f.p(x1, y1, z), f.p(x0, y1, z), f.v(0, 0, 1), uvs);
    if (back) A.quad(f.p(x1, y0, z), f.p(x0, y0, z), f.p(x0, y1, z), f.p(x1, y1, z), f.v(0, 0, -1), uvs);
  }
  cyl(f, x, z, r0, r1, y0, y1, mat, seg = 10, cap = true) {
    const A = this.acc(mat);
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2, am = (a0 + a1) / 2;
      const P = (a, r, y) => f.p(x + Math.cos(a) * r, y, z + Math.sin(a) * r);
      A.quad(P(a1, r0, y0), P(a0, r0, y0), P(a0, r1, y1), P(a1, r1, y1), f.v(Math.cos(am), (r0 - r1) / Math.max(0.01, y1 - y0) * 0.5, Math.sin(am)), [[(i + 1) / seg, 0], [i / seg, 0], [i / seg, 1], [(i + 1) / seg, 1]]);
      if (cap) A.tri(f.p(x, y1, z), P(a1, r1, y1), P(a0, r1, y1), [0, 1, 0], [0.5, 0.5], [0, 0], [1, 0]);
    }
  }
  /* Any THREE geometry, transformed by a Matrix4. */
  geom(mat, geometry, matrix) {
    const g = (geometry.index ? geometry.toNonIndexed() : geometry.clone()).applyMatrix4(matrix);
    const A = this.acc(mat), p = g.attributes.position.array, n = g.attributes.normal.array, u = g.attributes.uv?.array;
    for (let i = 0; i < p.length; i++) { A.p.push(p[i]); A.n.push(n[i]); }
    for (let i = 0; i < p.length / 3; i++) A.u.push(u ? u[i * 2] : 0, u ? u[i * 2 + 1] : 0);
    g.dispose();
  }
  build(materials, parent, opts = {}) {
    const meshes = [];
    for (const [key, A] of this.accs) {
      if (!A.p.length) continue;
      const m = materials[key];
      if (!m) { console.warn("Lowline: no material", key); continue; }
      const mesh = new this.THREE.Mesh(A.geometry(this.THREE), m);
      mesh.name = "lowline:" + key; mesh.receiveShadow = !!opts.receiveShadow; mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      parent.add(mesh); meshes.push(mesh);
    }
    this.accs.clear();
    return meshes;
  }
}
