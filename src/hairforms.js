/* Original mesh art for the textured creator styles. Continuous curved surfaces,
 * shared shading, and no textures or per-coil meshes. Coordinates match custom.js:
 * head center (0, 2.045, 0), +Z forward. */
export const TEXTURED_HAIR_STYLES = new Set([
  "afro", "afro-puff", "two-puffs", "twa", "curly", "locs", "box-braids", "cornrows"
]);
const TAU = Math.PI * 2;
const sat = x => Math.max(0, Math.min(1, x));
const mix = (a, b, w) => a + (b - a) * w;
const ease = x => { x = sat(x); return x * x * (3 - 2 * x); };

// A tiny generated toon ramp with eased joins. This keeps ink-like tonal
// bands but avoids polygon-edge stair steps on the rounded curls.
export function makeHairRamp(T) {
  const n = 64, bytes = new Uint8Array(n);
  for (let i=0;i<n;i++) {
    const x=i/(n-1);
    const light=.29+.20*ease((x-.31)/.15)+.33*ease((x-.55)/.18)+.18*ease((x-.82)/.15);
    bytes[i]=Math.round(light*255);
  }
  const g=new T.DataTexture(bytes,n,1,T.RedFormat);
  g.magFilter=T.LinearFilter;
  g.minFilter=T.LinearFilter;
  g.needsUpdate=true;
  return g;
}

export function createTexturedHair(T, style, hairMaterial, tieMaterial) {
  if (!TEXTURED_HAIR_STYLES.has(style)) return null;
  function batch() {
    const pos = [], rgb = [], ix = [];
    return {
      vertex(x, y, z, shade = 1) {
        const i = pos.length / 3;
        pos.push(x, y, z); rgb.push(shade, shade, shade);
        return i;
      },
      tri(a, b, c) { ix.push(a, b, c); },
      mesh(material, name) {
        if (!ix.length) return null;
        const g = new T.BufferGeometry();
        g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
        g.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
        g.setIndex(ix);
        g.computeVertexNormals();
        g.computeBoundingSphere();
        const m = new T.Mesh(g, material);
        m.name = name; m.castShadow = true;
        return m;
      }
    };
  }
  const fiber = batch(), ties = batch();
  const ring = (dst, rows, sides, sample, tip, final) => {
    const ids = [];
    for (let k = 0; k <= rows; k++) {
      const point = new Array(sides);
      for (let j = 0; j < sides; j++) point[j] = dst.vertex(...sample(j / sides * TAU, k / rows));
      ids.push(point);
    }
    for (let k = 0; k < rows; k++) for (let j = 0; j < sides; j++) {
      const n = (j + 1) % sides, a = ids[k][j], b = ids[k][n], c = ids[k + 1][j], d = ids[k + 1][n];
      dst.tri(a, c, b); dst.tri(b, c, d);
    }
    if (tip) {
      const p = dst.vertex(...tip);
      for (let j = 0; j < sides; j++) dst.tri(p, ids[0][j], ids[0][(j+1)%sides]);
    }
    if (final) {
      const p = dst.vertex(...final), last = ids[rows];
      for (let j = 0; j < sides; j++) dst.tri(p, last[(j+1)%sides], last[j]);
    }
  };

  function dome(cx, cy, cz, rx, ry, rz, kind, seed = 0) {
    // Low-frequency sculpted locks shape the edge; raised mid-frequency curls
    // give texture without the old disconnected bead surface.
    const scalp = kind === "scalp", mini = kind === "twa", cloud = kind === "cloud" || mini;
    const lobe = scalp ? .015 : mini ? .042 : .058;
    const curl = scalp ? .005 : mini ? .013 : .019;
    ring(fiber, scalp ? 15 : 29, scalp ? 42 : 72, (a, v) => {
      const f = Math.cos(a);
      const front = ease((f + .12) / .93);
      const limit = kind === "scalp" ? mix(2.18, 1.09 + .085 * Math.cos(3*a + seed), front) :
        cloud ? mix(2.68, 1.83 + .045 * Math.cos(3*a + seed), front) : Math.PI - .018;
      const p = mix(.018, limit, v), h = Math.sin(p);
      const wave = a * (mini ? 10 : 7) + 5.1 * p + Math.sin(a * 3 - p * 4.5 + seed) * .48 + seed;
      const wr = Math.cos(wave);
      const sw = Math.cos(a * 15 + Math.cos(p * 9.1 + seed) * .9 - p * 13.7);
      const swell = 1 + h * (lobe * wr + curl * sw) +
        h * .017 * Math.cos(4 * a + p * 3.4 + seed);
      const silhouette = cloud ? mix(1, mini ? .86 : .72, ease((v - .66) / .34)) : 1;
      const x = cx + Math.sin(a) * h * rx * swell * silhouette;
      const y = cy + Math.cos(p) * ry * swell;
      const z = cz + Math.cos(a) * h * rz * swell * silhouette;
      // Broad specular-like bands read as painted anime highlights, not metallic glare.
      const band = ease(1 - Math.abs(p - (.77 + .11 * Math.sin(a * 2 - seed))) / .26) *
        (.56 + .44 * Math.cos(a + .72));
      const fibers = .037 * Math.cos((scalp ? 10 : 14) * a + p * 2.4 + seed);
      const value = Math.min(1.33, .925 + (scalp ? .17 : .25) * band + h * (fibers + wr * .045 + sw * .025));
      return [x, y, z, value];
    }, [cx, cy+ry, cz, 1], cloud || scalp ? null : [cx,cy-ry,cz,.95]);
  }

  function sweep(points, radius, { mode = "smooth", phase = 0, steps = 15, sides = 9,
    shade = 1, flat = .91 } = {}) {
    const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
    const centers = [], U = [], V = [];
    let prev, u;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, tan = curve.getTangent(t).normalize();
      if (!u) {
        u = new T.Vector3(0,0,1).cross(tan);
        if (u.lengthSq() < .00001) u.set(1,0,0).cross(tan);
        u.normalize();
      } else {
        u.applyQuaternion(new T.Quaternion().setFromUnitVectors(prev, tan)).normalize();
      }
      prev = tan;
      centers.push(curve.getPoint(t)); U.push(u.clone()); V.push(u.clone().cross(tan).normalize());
    }
    const last = centers[steps], first = centers[0];
    ring(fiber, steps, sides, (a, t) => {
      const i = Math.round(t * steps), c = centers[i], u = U[i], v = V[i];
      const twist = 3 * a + t * (mode === "braid" ? 8.4 : 3.7) * TAU + phase;
      const weave = mode === "braid" ? Math.cos(twist) : Math.cos(a * 2 + t * 15 + phase) * .38;
      const broad = Math.pow(Math.max(0, .5 + .5 * Math.cos(a + t * 3.2 + phase)), 3);
      const taper = mix(1.05, .76, ease(t * 1.04)) * mix(1, .14, ease((t - .83) / .17));
      const r = radius * taper * (1 + (mode === "braid" ? .24 : .12) * weave);
      const du = Math.cos(a) * r, dv = Math.sin(a) * r * flat;
      return [
        c.x + u.x*du + v.x*dv, c.y + u.y*du + v.y*dv, c.z + u.z*du + v.z*dv,
        shade * (.90 + broad * .22 + (.08 + .035 * broad) * weave)
      ];
    }, [...first.toArray(), shade], [...last.toArray(), shade]);
  }

  const cap = (seed = 0) => dome(0,2.052,-.014,.209,.290,.176,"scalp",seed);
  function tie(x, y, z, size) {
    // Satin band is a compact closed torus; it never needs its own texture.
    const width = size * .14;
    ring(ties, 22, 7, (a,v) => {
      const around = v*TAU, r = size + width * Math.cos(a);
      return [x+Math.cos(around)*r,y-Math.sin(a)*width,z+Math.sin(around)*r,1];
    });
  }
  const hanging = (isBraid, x, y, z, x1, y1, z1, seed, radius) => {
    const s = Math.sign(x1 || x || 1);
    if (z > -.035) {
      // Side framing locks flow around the cheek and clear the shoulder.
      const spread = Math.max(.222, Math.abs(x1));
      x1 = s * spread; z1 = Math.max(z1, .104);
    }
    sweep([[x,y,z],[mix(x,x1,.5)+s*.018,mix(y,y1,.26),mix(z,z1,.25)+.014],
      [mix(x,x1,.87)-s*.013,mix(y,y1,.66),mix(z,z1,.74)-.018],
      [x1,y1,z1]], radius, { mode:isBraid?"braid":"loc", phase:seed * 1.79,
        steps:isBraid?28:16, sides:isBraid?10:9, shade:.88+(seed%6)*.036, flat:.93 });
  };

  if (style === "afro" || style === "twa") {
    const short = style === "twa";
    cap(.33);
    dome(0, short ? 2.213 : 2.266, -.039, short ? .223 : .353,
      short ? .161 : .355, short ? .201 : .290, short ? "twa" : "cloud", 1.8);
  } else if (style === "afro-puff" || style === "two-puffs") {
    const single = style === "afro-puff";
    cap(single ? .6 : 1.2);
    const pieces = single ? [[0,2.485,-.065,.233,.239,.216]] :
      [[-.221,2.398,-.073,.198,.201,.186],[.221,2.405,-.077,.198,.201,.186]];
    for (const [i,[x,y,z,rx,ry,rz]] of pieces.entries()) {
      tie(x * .75,single?2.287:2.26,z, single ? .094 : .077);
      dome(x,y,z,rx,ry,rz,"puff", i*1.79+.3);
    }
  } else if (style === "locs" || style === "box-braids") {
    const braid = style === "box-braids";
    cap(.49);
    for (const s of [-1,1]) for (let i=0;i<(braid?4:3);i++) {
      const topX = s * (.12 + i*.026), topY=2.235-(i%2)*.04, z=.050-i*.021;
      const bottomX=s*(.239+i*.027);
      const length = (braid?.70:.58) + ((i*3+(s>0?2:1))%5)*.041;
      hanging(braid,topX,topY,z,bottomX,topY-length,.145-i*.063,i+(s>0?4:0),braid?.019:.027);
    }
    for (let row=0;row<2;row++) {
      const count = braid?8:7;
      for (let i=0;i<count;i++) {
        const x=(i/(count-1)-.5)*.342;
        const y=2.216-row*.083, z=-.149-row*.018;
        const len=(braid?.70:.58)+((i*7+row*2)%5)*.043;
        hanging(braid,x,y,z,x*1.23+.02*Math.sin(i),y-len,z-.083-row*.026,i+2*row+3,braid?.019:.027);
      }
    }
    if (!braid) for (const s of [-1,1]) {
      sweep([[s*.035,2.324,.039],[s*.11,2.291,.128],[s*.166,2.247,.151],
        [s*.195,2.199,.127]], .033, {phase:s*.5,steps:13});
    }
  } else if (style === "cornrows") {
    // The rails interleave over a continuous scalp, with braided relief.
    dome(0,2.043,-.011,.198,.269,.165,"scalp",1.2);
    for(let i=0;i<8;i++) {
      const u=(i/7-.5)*2, x=u*.173, dep=Math.pow(Math.abs(u),1.65)*.079;
      sweep([[x*.84,2.194-dep*.46,.152],[x*.91,2.26-dep,.114],[x,2.333-dep,.017],
        [x*.93,2.288-dep,-.113],[x*.80,2.194-dep*.88,-.173],[x*.70,2.105-dep*.35,-.171]],
        .021, {mode:"braid",phase:i*1.22,steps:35,sides:10,flat:.77,shade:.96+(i%3)*.058});
    }
    for(const s of [-1,0,1]) hanging(true, s*.066,2.114,-.176,s*.110,1.88,-.203,s+4,.023);
  } else if (style === "curly") {
    cap(3.15);
    for (let i=0;i<5;i++) {
      const x= (i-2)*.067;
      sweep([[x-.051,2.316,-.035],[x-.035,2.329,.082],[x+.028,2.293,.143],
        [x+.050,2.247,.151],[x+.020,2.207,.132]],.047-i*.002,{steps:15,sides:10,phase:i*.69});
    }
    for (let i=0;i<12;i++) {
      const side=i<6?-1:1, k=i%6, back=k>=3;
      const baseX=side*(.161+(k%3)*.037), baseZ=(back?-.178:.064)-(k%3)*.018;
      const endY=1.81+((i*7)%5)*.047, pts=[];
      for(let j=0;j<=15;j++) {
        const t=j/15, a=(t*(1.10+(i%3)*.24)+i*.37)*TAU;
        const r=(.050+(i%3)*.008)*(.73+.27*Math.sin(t*Math.PI));
        const x=baseX+side*t*.087+Math.cos(a)*r*.71;
        pts.push([x, mix(2.239,endY,t), baseZ+Math.sin(a)*r]);
      }
      sweep(pts,.038-(k%3)*.003,{steps:26,sides:10,phase:i*.54,shade:.90+(i%4)*.047});
    }
  }


  /* Session 37: back-of-head + nape coverage. The shared scalp cap is sized for the
   * old procedural figure; on the VRM head its back surface sits inside the skull
   * (skull back ~0.098 in head-bone units, cap back ~0.06), so from the
   * behind-the-player camera every textured style showed a bare scalp dome under
   * the style. This shell is authored in VRM head-bone space (origin at the head
   * base, +Z = back of the head) and converted into the authored hair frame, so it
   * sits just outside the skull from the crown down to the nape, fading out toward
   * the temples and never reaching the face. */
  function backShell(kind, seed = 0) {
    const puff = kind === "puff";
    const cy = 0.080, cz = -0.004;
    const rx = puff ? 0.122 : 0.124, ry = 0.130, rz = puff ? 0.122 : 0.124;
    const rows = 22, sides = 48;
    const toAuthored = (x, y, z) => [-x / 0.53, 2.045 + (y - 0.078) / 0.43, -(z + 0.037) / 0.51];
    ring(fiber, rows, sides, (a, v) => {
      // a: 0 = back (+Z), +-PI = front (-Z)
      const ca = Math.cos(a), sa = Math.sin(a);
      const back = Math.max(0, ca), side = Math.abs(sa), front = Math.max(0, -ca);
      let pMax = 1.30 + 0.80 * Math.pow(back, 0.8) - 0.62 * Math.pow(front, 0.7) - 0.10 * side * front;
      pMax += 0.05 * Math.cos(a * 5 + seed);
      const p = mix(0.012, pMax, v), h = Math.sin(p);
      const amp = kind === "cloud" ? 0.030 : kind === "twa" ? 0.018 : 0.010;
      const bump = 1 + amp * Math.cos(a * 9 + p * 6 + seed) * Math.sin(p) + 0.008 * Math.cos(a * 17 - p * 11 + seed);
      const rim = 1 - 0.05 * ease((v - 0.86) / 0.14);
      const x = sa * h * rx * bump * rim;
      const y = cy + Math.cos(p) * ry * bump;
      const z = cz + ca * h * rz * bump * rim;
      const band = ease(1 - Math.abs(p - 0.8) / 0.3) * (0.5 + 0.5 * Math.cos(a));
      const value = Math.min(1.25, 0.90 + 0.18 * band + 0.03 * Math.cos(a * 13 + p * 3 + seed));
      return [...toAuthored(x, y, z), value];
    }, [...toAuthored(0, cy + ry, cz), 1], null);
  }

  backShell(style === "afro" ? "cloud" : style === "twa" ? "twa" : (style === "afro-puff" || style === "two-puffs") ? "puff" : "smooth", style.length * 0.37);

  const group = new T.Group();
  group.name = "Sculpted hair " + style;
  const base = fiber.mesh(hairMaterial,"sculptedHair");
  const accessory = ties.mesh(tieMaterial,"hairTie");
  if (base) group.add(base);
  if (accessory) group.add(accessory);
  return group;
}
