/* Authored court furniture; keep the central walking lanes open. */
export function buildDistricts(T,root,colliders){
 const mats=new Map();
 function box(x,y,z,w,h,d,c,solid=false,glow=false){const key=c+glow;if(!mats.has(key))mats.set(key,new T.MeshToonMaterial({color:c,emissive:glow?c:0,emissiveIntensity:glow?.25:0}));const m=new T.Mesh(new T.BoxGeometry(w,h,d),mats.get(key));m.position.set(x,y,z);root.add(m);if(solid)colliders.push({x,z,hx:w/2,hz:d/2,t:'district'});}
 for(const [x,z] of [[60,-4],[30,54]]){box(x,-.025,z,12,.06,10,'#40394d');for(const dx of [-5,5]){box(x+dx,1.3,z,.16,2.6,.16,'#534357',true);box(x+dx,2.6,z,.42,.5,.42,'#ffbd80',false,true);box(x+dx,.4,z+2,1,.8,1,'#69516a',true);box(x+dx,.85,z+2,.75,.12,.7,'#83c4c8',false,true);}}
 for(const x of [55,65]){box(x,.2,-1,2,.4,2,'#63516d',true);box(x,.55,-1,1.5,.3,1.5,'#89728c');}
 for(const x of [25,35]){box(x,1.4,57,.18,2.8,.18,'#69516a',true);box(x,2.85,57,2,.15,3,'#54435e');}
 box(64,1,3,.2,2,2,'#73536e',true);box(64,2.1,3,.3,.15,2,'#e8b079',false,true);
}
