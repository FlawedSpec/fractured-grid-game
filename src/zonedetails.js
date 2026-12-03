// Procedural Neon Plaza dressing. Pass the world's Group as scene to inherit visibility.
export function addZoneDetails(scene, THREE, opts = {}) {
  const root = new THREE.Group();
  root.name = 'Neon Plaza / Zone Details';
  scene.add(root);
  const colliders = [], resources = new Set(), instances = [];
  const own = x => (resources.add(x), x);
  let disposed = false;
  const gradient = opts.toonGradient || own(new THREE.DataTexture(new Uint8Array([65, 155, 255]), 3, 1, THREE.RedFormat));
  if (!opts.toonGradient) {
    gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
    gradient.generateMipmaps = false;
    gradient.needsUpdate = true;
  }
  const toon = (color, emissive = '#000000', intensity = 0) => own(new THREE.MeshToonMaterial({color, emissive, emissiveIntensity: intensity, gradientMap: gradient}));
  const dark = toon('#151324'), metal = toon('#34304c'), seat = toon('#29213d');
  const violet = toon('#b64cff', '#922de9', 1.6), cyan = toon('#48e8ec', '#13b7cb', 1.5), pink = toon('#ef50cf', '#aa238c', 1.4);
  const hull = own(new THREE.MeshBasicMaterial({color: '#100b19', side: THREE.BackSide}));
  const box = own(new THREE.BoxGeometry(1,1,1));
  const cylinder = own(new THREE.CylinderGeometry(.5,.5,1,10));
  const torus = own(new THREE.TorusGeometry(.5,.085,6,24));
  const crystal = own(new THREE.OctahedronGeometry(1,0));
  const dummy = new THREE.Object3D(), batches = new Map();
  function part(g,m,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0) {
    for (const [mat,k] of [[m,1],[hull,1.025]]) {
      const key = `${g.id}/${mat.id}`;
      if (!batches.has(key)) batches.set(key,{g,mat,matrices:[]});
      dummy.position.set(x,y,z); dummy.rotation.set(rx,ry,rz); dummy.scale.set(sx*k,sy*k,sz*k); dummy.updateMatrix();
      batches.get(key).matrices.push(dummy.matrix.clone());
    }
  }
  const block = (m,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0) => part(box,m,x,y,z,sx,sy,sz,rx,ry,rz);
  const circle = (x,z,r) => colliders.push({x,z,r});
  // Side promenades: orient benches along Z, away from central travel lanes.
  for (const side of [-1,1]) {
    const x = side*10.4;
    for (const z of [-3.8,3.8]) {
      block(seat,x,.49,z,.65,.13,1.9);
      block(metal,x+side*.29,.82,z,.12,.58,1.9,0,0,-side*.12);
      for (const dz of [-.72,.72]) {
        block(dark,x,.23,z+dz,.48,.46,.16);
        block(metal,x,.68,z+dz,.67,.07,.09);
        block(cyan,x-side*.34,.46,z+dz,.035,.07,.28);
      }
      circle(x,z-.55,.72);
      circle(x,z+.55,.72);
    }
    for (const z of [-6.5, 0, side > 0 ? 5.5 : 6.2]) {
      const lx=side*12.4;
      part(cylinder,metal,lx,.12,z,.65,.24,.65);
      part(cylinder,dark,lx,1.65,z,.19,3.1,.19);
      block(metal,lx-side*.35,3.18,z,.9,.13,.22);
      block(cyan,lx-side*.69,3.08,z,.46,.13,.36);
      block(violet,lx,1.1,z,.22,.35,.22);
      circle(lx,z,.38);
    }
    // Kiosks face inward, with recessed displays and dispensing slots.
    const kx=side*8.9,kz=-8.1;
    block(dark,kx,.95,kz,.85,1.9,1.15);
    block(metal,kx,1.95,kz,.98,.16,1.24);
    block(violet,kx-side*.44,1.48,kz,.045,.58,.78);
    block(dark,kx-side*.47,.65,kz,.06,.24,.65);
    for(let j=0;j<3;j++) block(cyan,kx-side*.47,1.05,kz-.24+j*.24,.06,.08,.12);
    circle(kx,kz,.77);
    // Low cable coils and terminal boxes, contained in a single collision footprint.
    const cx=side*12.1,cz=2.1;
    for(let j=0;j<3;j++) part(torus,j===1? violet:dark,cx,.12+j*.11,cz, .95,.95,.95,Math.PI/2);
    block(metal,cx,.22,cz,.42,.44,.42);
    circle(cx,cz,.65);
    // Segmented rails leave the middle and both ends open.
    const rx=side*13.1;
    for(const z of [-4.5,-3.3]) {
      block(metal,rx,.48,z,.14,.96,.14);
      circle(rx,z,.16);
    }
    for(const y of [.42,.86]) block(y>.5?metal:dark,rx,y,-3.9,.10,.10,1.2);
    for(const z of [-4.2,-3.9,-3.6]) circle(rx,z,.18);
  }
  // The Fracture: complementary jagged inner edges, extruded bevelled stone.
  const fx=0,fz=-7.6;
  part(cylinder,dark,fx,.16,fz,2.8,.32,2.8);
  part(cylinder,metal,fx,.36,fz,2.35,.12,2.35);
  part(torus,violet,fx,.43,fz,2.12,2.12,2.12,Math.PI/2);
  circle(fx,fz,1.48);
  const seam=[[-.18,.45],[.12,1.25],[-.20,2.05],[.22,2.85],[-.12,3.65],[.15,4.45],[-.08,5.15]];
  function half(side) {
    const shape=new THREE.Shape();
    const edge=seam.map(([x,y])=>[x+side*.13,y]);
    shape.moveTo(...edge[0]); for(const p of edge.slice(1)) shape.lineTo(...p);
    shape.lineTo(side*.82,5.35); shape.lineTo(side*1.02,4.55); shape.lineTo(side*.86,1.05); shape.lineTo(side*.67,.45); shape.closePath();
    const g=own(new THREE.ExtrudeGeometry(shape,{depth:.62,bevelEnabled:true,bevelThickness:.045,bevelSize:.045,bevelSegments:1,steps:1,curveSegments:1}));
    // Center the outline scaling on the geometry rather than the ground.
    g.center(); g.computeBoundingBox();
    const xs=edge.map(p=>p[0]).concat([side*.82,side*1.02,side*.86,side*.67]);
    part(g,side<0?dark:metal,fx+(Math.min(...xs)+Math.max(...xs))/2,2.9,fz,1,1,1);
  }
  half(-1); half(1);
  for(let i=1;i<seam.length;i++) {
    const [ax,ay]=seam[i-1], [bx,by]=seam[i];
    const dx=bx-ax,dy=by-ay;
    block(violet,fx+(ax+bx)/2,(ay+by)/2,fz+.25,.105,Math.hypot(dx,dy)+.05,.12,0,0,-Math.atan2(dx,dy));
  }
  for(const side of [-1,1]) for(let i=0;i<3;i++) {
    block(violet,fx+side*.62,1.3+i*1.05,fz+.37,.055,.57,.035,0,0,side*.27);
    block(metal,fx+side*.62,1.03+i*1.05,fz+.37,.28,.06,.035);
  }
  for(const {g,mat,matrices} of batches.values()) {
    const mesh=new THREE.InstancedMesh(g,mat,matrices.length);
    matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
    mesh.instanceMatrix.needsUpdate=true; mesh.computeBoundingSphere();
    root.add(mesh); instances.push(mesh);
  }
  batches.clear();
  const orbit = new THREE.InstancedMesh(crystal,violet,9);
  const orbitHull = new THREE.InstancedMesh(crystal,hull,9);
  for(const mesh of [orbit,orbitHull]) {mesh.frustumCulled=false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(mesh); instances.push(mesh);}
  const light=new THREE.PointLight('#a34aff',8,8,2); light.position.set(fx,2.7,fz+.7); root.add(light);
  // Canvas glyphs are abstract circuits, never language or logos.
  const canvas=document.createElement('canvas'); canvas.width=256; canvas.height=128;
  const ctx=canvas.getContext('2d');
  ctx.strokeStyle='#70faff'; ctx.lineWidth=3; ctx.shadowColor='#28dfff'; ctx.shadowBlur=9;
  ctx.strokeRect(12,12,232,104); ctx.shadowBlur=3;
  for(let i=0;i<5;i++) {const x=32+i*46; ctx.beginPath(); ctx.moveTo(x,30);ctx.lineTo(x+14,44);ctx.lineTo(x,58);ctx.lineTo(x+14,72);ctx.stroke();ctx.strokeRect(x-5,82,20,9);}
  ctx.beginPath();ctx.moveTo(20,99);ctx.lineTo(95,99);ctx.lineTo(110,88);ctx.lineTo(235,88);ctx.stroke();
  const texture=own(new THREE.CanvasTexture(canvas)); texture.colorSpace=THREE.SRGBColorSpace;
  const plane=own(new THREE.PlaneGeometry(1.8,.9));
  const signs=[];
  for(const [x,y,z,ry] of [[-8.9,2.75,-8.1,Math.PI/2],[8.9,2.75,-8.1,-Math.PI/2],[-10.4,2.2,3.8,Math.PI/2],[10.4,2.2,-3.8,-Math.PI/2],[0,5.85,-7.6,0]]) {
    const m=own(new THREE.MeshBasicMaterial({map:texture,color:'#b4eaff',transparent:true,opacity:.7,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
    const mesh=new THREE.Mesh(plane,m);mesh.position.set(x,y,z);mesh.rotation.y=ry;root.add(mesh);signs.push({mesh,y});
  }
  // Deterministic particles: one draw call, no allocations in update.
  let seed=731; const rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  const n=300, positions=new Float32Array(n*3), base=new Float32Array(n*3), phases=new Float32Array(n), colors=new Float32Array(n*3);
  const palette=['#9b55ff','#ef50cf','#48e8ec'].map(c=>new THREE.Color(c));
  for(let i=0;i<n;i++) {
    let x,z; do {x=rand()*26-13;z=rand()*26-13;} while(Math.hypot(x-2.6,z-3.1)<3.1);
    base.set([x,.4+rand()*5.5,z],i*3); phases[i]=rand()*Math.PI*2; const c=palette[i%3];colors.set([c.r,c.g,c.b],i*3);
  }
  positions.set(base);
  const pg=own(new THREE.BufferGeometry());pg.setAttribute('position',new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));pg.setAttribute('color',new THREE.BufferAttribute(colors,3));
  const dot=document.createElement('canvas');dot.width=dot.height=32;const dc=dot.getContext('2d');const glow=dc.createRadialGradient(16,16,0,16,16,16);glow.addColorStop(0,'rgba(255,255,255,1)');glow.addColorStop(.25,'rgba(255,255,255,.8)');glow.addColorStop(1,'rgba(255,255,255,0)');dc.fillStyle=glow;dc.fillRect(0,0,32,32);
  const pm=own(new THREE.PointsMaterial({size:.105,map:own(new THREE.CanvasTexture(dot)),vertexColors:true,transparent:true,opacity:.7,depthWrite:false,blending:THREE.AdditiveBlending}));
  const particles=new THREE.Points(pg,pm);particles.frustumCulled=false;root.add(particles);
  let clock=0;
  function update(dt,elapsed) {
    if(disposed)return;
    clock=Number.isFinite(elapsed)?elapsed:clock+Math.max(0,dt||0);const t=clock;
    signs.forEach(({mesh,y},i)=>{mesh.position.y=y+.12*Math.sin(t*1.2+i);mesh.material.opacity=.64+.12*Math.sin(t*3+i)+.045*Math.sin(t*17+i*3);});
    light.intensity=8+2*Math.sin(t*1.4);
    for(let i=0;i<9;i++) {
      const a=t*.22+i*Math.PI*2/9, r=1.2+.24*Math.sin(i*2.1+t*.5), s=.10+.045*(i%3);
      dummy.position.set(fx+Math.cos(a)*r,2.1+(i%4)*.85+.18*Math.sin(t+i),fz+Math.sin(a)*r);dummy.rotation.set(t*.3+i,a,t*.2+i);dummy.scale.set(s,s*1.7,s);dummy.updateMatrix();orbit.setMatrixAt(i,dummy.matrix);dummy.scale.multiplyScalar(1.025);dummy.updateMatrix();orbitHull.setMatrixAt(i,dummy.matrix);
    }
    orbit.instanceMatrix.needsUpdate=orbitHull.instanceMatrix.needsUpdate=true;
    for(let i=0;i<n;i++){const j=i*3,p=phases[i];positions[j]=base[j]+.42*Math.sin(t*.28+p);positions[j+1]=base[j+1]+.25*Math.sin(t*.45+p);positions[j+2]=base[j+2]+.42*Math.cos(t*.24+p);}
    pg.attributes.position.needsUpdate=true;
  }
  function dispose(){if(disposed)return;disposed=true;root.removeFromParent();for(const mesh of instances)mesh.dispose();for(const resource of resources)resource.dispose();root.clear();resources.clear();colliders.length=0;}
  update(0,0);
  return {update,colliders,dispose};
}
