import { Builder, Frame } from "./geo.js";

/* Surface detail only: etched stone, inlaid comms strips and route studs.
   Batches by material, adds no lights or colliders, and keeps the center clear. */
export function buildPlazaArt(T, root, materials, fracture) {
  const batch = new Builder(T);
  const origin = new Frame();
  const slab = new T.BoxGeometry(1, 1, 1);
  const chip = new T.CylinderGeometry(.70, .70, 1, 4, 1);
  const xform = new T.Object3D();
  function bar(key, x1, z1, x2, z2, width, y=.008, height=.012){
    const length=Math.hypot(x2-x1,z2-z1);
    xform.position.set((x1+x2)*.5,y,(z1+z2)*.5);
    xform.rotation.set(0,Math.atan2(x2-x1,z2-z1),0);
    xform.scale.set(width,height,length);xform.updateMatrix();
    batch.geom(key,slab,xform.matrix);
  }
  const point = (cx,cz,r,a) => [cx+r*Math.cos(a),cz+r*Math.sin(a)];
  function arc(cx,cz,r,from,to,segments,key,width,y=.008){
    for(let i=0;i<segments;i++){
      const p=point(cx,cz,r,from+(to-from)*i/segments);
      const q=point(cx,cz,r,from+(to-from)*(i+1)/segments);
      bar(key,...p,...q,width,y);
    }
  }
  const { x, z } = fracture;
  for (let i=0;i<8;i++) {
    const a=i*Math.PI/4+.09,b=(i+1)*Math.PI/4-.09;
    arc(x,z,5.65,a,b,5,"foundation",.22);
    arc(x,z,5.65,a+.07,b-.07,5,"etched",.052,.016);
    arc(x,z,6.05,a+.12,b-.12,4,i%2?"amber":"violet",.046,.011);
    const mid=(a+b)*.5;
    for(const offset of [-.038,0,.038]){
      const p=point(x,z,5.20,mid+offset),q=point(x,z,5.49,mid+offset);
      bar("etched",...p,...q,.055);
    }
  }
  // An intermittent arrival lane. These sit flush and do not narrow the path.
  for (const s of [-1,1]) {
    for (let i=0;i<5;i++){
      const pz=4.65+i*1.57, x0=s*2.05;
      bar("foundation",x0,pz-.62,x0,pz+.62,.24);
      bar("amber",x0,pz-.38,x0,pz+.38,.054,.016);
      if(i%2===0) {
        xform.position.set(s*2.42,.008,pz);
        xform.rotation.set(0,Math.PI/4,0);xform.scale.set(.15,.012,.15);xform.updateMatrix();
        batch.geom("etched",chip,xform.matrix);
      }
    }
    for(let i=0;i<3;i++){
      const h=z+3.1+i*.32;
      bar("violet",x+s*(1.19+i*.20),h,x+s*(1.44+i*.20),h+.14,.037);
    }
  }
  // Recessed apron immediately under each half. It stays inside the dais mask.
  for(const s of [-1,1]){
    batch.box(origin,x+s*.72-.34,x+s*.72+.34,.663,.685,z+.92,z+1.18,"foundation","unit");
    bar("etched",x+s*.50,z+1.12,x+s*.96,z+1.12,.038,.692);
  }
  slab.dispose();chip.dispose();
  const group = new T.Group();group.name = "Fracture plaza inlays";
  const amber = new T.MeshBasicMaterial({color:"#ba856e"});
  const violet = new T.MeshBasicMaterial({color:"#a370c5"});
  batch.build({foundation:materials.stone,etched:materials.stoneLight, amber,violet},group,{receiveShadow:true});
  root.add(group);
  return { owned:[amber,violet] };
}
