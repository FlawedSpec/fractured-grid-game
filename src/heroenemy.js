/* Original Lowline armor silhouettes. Shapes are bone-mounted on the existing
   licensed anime rig; animation, hitboxes and enemy AI do not depend on them. */
export function buildHeroEnemy(T, kit, kind) {
  const { put, material, shell, trim } = kit;
  const enforcer = kind === "enforcer";
  const face = material(enforcer ? "#48637e" : "#d4e5f2", enforcer ? "#132034" : "#26384b");
  const muted = material(enforcer ? "#283949" : "#323653", "#0b1125");
  const inset = material("#131827", "#050912");
  const loft = (poly, depth = .02, bevel = .008) => {
    const shape = new T.Shape(poly.map(p => new T.Vector2(...p)));
    shape.closePath();
    const g = new T.ExtrudeGeometry(shape, {
      depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel,
      bevelSegments: 1, curveSegments: 1, steps: 1
    });
    g.translate(0, 0, -depth / 2);
    return g;
  };
  const add = (bone, poly, mat, x, y, z, depth, bevel, rz = 0, edge = false) =>
    put(bone, loft(poly, depth, bevel), mat, x, y, z, 1, 1, 1, [0, 0, rz], edge);
  const box = (bone, mat, x, y, z, w, h, d, rz = 0) =>
    put(bone, new T.BoxGeometry(w, h, d), mat, x, y, z, 1, 1, 1, [0, 0, rz], false);
  const shellHead = (width, height, depth) =>
    put("head", new T.SphereGeometry(1, 14, 9), shell, 0, .088, -.005, width, height, depth);
  function strip(bone, x1, y1, x2, y2, z, w, mat) {
    return box(bone, mat, (x1 + x2) / 2, (y1 + y2) / 2, z, w,
      Math.hypot(x2 - x1, y2 - y1), .008, -Math.atan2(x2 - x1, y2 - y1));
  }
  const chest = kit.hasBone("upperChest") ? "upperChest" : "chest";
  const shield = [[-.157,.078],[-.109,.131],[.109,.131],[.157,.078],[.125,-.072],[0,-.137],[-.125,-.072]];
  const diamond = [[0,.043],[.039,0],[0,-.043],[-.039,0]];
  if (enforcer) {
    shellHead(.138, .132, .142);
    add("head", [[-.119,.112],[-.091,.162],[.091,.162],[.119,.112],[.128,.049],[.094,-.021],[0,-.039],[-.094,-.021],[-.128,.049]], face, 0, .01, -.111, .05, .013, 0, true);
    add("head", [[-.105,.027],[.105,.027],[.093,-.015],[-.093,-.015]], inset, 0, .088, -.15, .015, .005);
    box("head", trim, 0, .09, -.162, .175,.015,.009);
    add(chest, shield, shell, 0, -.025, -.116, .058, .016, 0, true);
    add(chest, diamond, trim, 0, -.008, -.166, .015, 0);
    for (const s of [-1,1]) {
      const side = s < 0 ? "left" : "right";
      const flip = q => q.map(([x,y]) => [s*x,y]);
      for (const z of [-.037,.052]) {
        add(side+"UpperArm", flip([[-.09,.075],[.11,.083],[.20,.01],[.157,-.078],[-.072,-.064]]),
          z < 0 ? muted : shell, s*.043, .012, z, .137, .017, 0, z < 0);
      }
      strip(side+"UpperArm", s*.082,.061,s*.185,.002,-.116,.012,trim);
      add(side+"LowerArm", flip([[-.071,.068],[.07,.09],[.092,-.069],[.029,-.13],[-.058,-.12]]), face, 0,-.05,-.046,.078,.012);
      add(side+"LowerLeg", [[-.067,.097],[.06,.11],[.061,-.075],[0,-.118],[-.061,-.075]], shell, 0,-.127,-.045,.059,.011);
      box(side+"LowerLeg", muted, 0,-.147,-.085,.085,.11,.014);
      add(side+"UpperLeg", flip([[-.087,.104],[.058,.096],[.074,-.018],[.035,-.127],[-.060,-.092]]),
        muted, 0,-.107,-.07,.038,.008);
      add(side+"Hand", [[-.036,.034],[.032,.031],[.039,-.034],[-.032,-.05]],
        shell,0,-.018,-.018,.045,.007);
      strip(side+"LowerArm",s*.005,.009,s*.015,-.11,-.092,.013,face);
    }
    add("chest", shield, muted, 0,.006,.103,.054,.011);
    add("hips", [[-.132,.049],[.132,.049],[.102,-.05],[-.10,-.05]],shell,0,.02,-.095,.073,.012);
    box("hips",face,0,.018,-.143,.079,.042,.014);
    add("chest",diamond,face,0,.016,.144,.008,.003);
    return {};
  }

  shellHead(.12, .14, .128);
  // Porcelain, split down the center. The black underlayer makes the eyes
  // readable under strong bloom instead of washing out into a white rectangle.
  for (const s of [-1,1]) {
    const flip = q => q.map(([x,y]) => [s*x,y]);
    add("head", flip([[.01,.14],[.08,.122],[.11,.079],[.093,.012],[.047,-.048],[.012,-.024]]),
      face, 0,.04,-.112,.046,.009,0,true);
    strip("head",s*.025,.106,s*.088,.087,-.147,.015,inset);
    strip("head",s*.032,.106,s*.08,.091,-.155,.005,trim);
    const shoulder = (s<0?"left":"right")+"UpperArm";
    add(shoulder, flip([[-.062,.072],[.05,.102],[.13,.045],[.058,-.038],[-.06,-.012]]),
      muted,s*.031,.041,.006,.127,.012);
    add(chest, flip([[.036,.138],[.124,.089],[.086,-.029],[.021,-.118],[.034,-.008]]),
      muted,0,0,-.111,.027,.009);
    strip(chest,s*.109,.092,s*.029,-.103,-.142,.012,face);
  }
  add(chest, [[-.025,.045],[.025,.045],[.016,-.035],[0,-.058],[-.016,-.035]], trim, 0,-.028,-.153,.015,0);
  const collar = put("head", new T.CylinderGeometry(.173,.102,.133,8,1,true,Math.PI*.20,Math.PI*1.60),
    muted,0,-.069,.038,1,1,1,[0,Math.PI/2,0],false);
  const tails = [];
  for (const s of [-1,1]) {
    const tail = new T.Group();
    const shape = [[-.092,.055],[.076,.069],[.122,-.25],[.181,-.62],[.081,-.723],[-.099,-.66],[-.074,-.38]];
    const g = loft(shape.map(([x,y])=>[s*x,y]),.025,.008); g.translate(s*.137,0,0);
    kit.own(g);
    const m = new T.Mesh(g, muted);
    m.onBeforeRender=()=>kit.sync(muted);
    tail.add(m);
    const lapel = new T.Mesh(kit.own(new T.BoxGeometry(.017,.49,.013)),face);
    lapel.position.set(s*.211,-.27,.024);
    lapel.rotation.z=s*.10;lapel.onBeforeRender=()=>kit.sync(face);
    tail.add(lapel);
    tail.position.set(0,.007,.137);tail.rotation.y=-s*.14;
    kit.holder("hips")?.add(tail); tails.push(tail);
  }
  // An interrupted crown, recognizable from behind as well as from the front.
  const crown = [];
  for (const s of [-1,1]) {
    const arc = put("head",new T.TorusGeometry(.188,.009,5,13,Math.PI*.66),
      trim,0,.146,.067,1,1,1,[0,0,s>0?-.17:Math.PI-.17],false);
    if(arc) crown.push([arc,arc.rotation.z]);
  }
  let phase = 0;
  return { tick(dt, high, state) {
    phase += Math.min(dt,.05);
    for(let i=0;i<tails.length;i++){
      const s=i===0?-1:1;
      const swing=state==="strike"?.12:state==="chase"?.085:.027;
      tails[i].rotation.x=-.055+s*swing*Math.sin(phase*(state==="chase"?9:4));
    }
    for(const [arc,start] of crown) arc.rotation.z=start+Math.sin(phase*1.4)*.13;
    if(collar) collar.rotation.z=high?Math.sin(phase*2)*.012:0;
  }};
}
