/* Static procedural scenery, batched by material using the Lowline accumulator. */
import { Builder, Frame } from './lowline/geo.js';
export function art(T, root, colliders, x=0, z=0, dir=-1) {
  const b=new Builder(T), mats={}, f=new Frame(x,z,dir===1?Math.PI:0);
  /* Local coordinates: positive v points into the room; preserve world east for u. */
  const frame=(u,v)=>new Frame(x+u,z-dir*v);
  function mat(c,glow=false){const k=c+glow;if(!mats[k])mats[k]=new T.MeshToonMaterial({color:c,emissive:glow?c:'#514361',emissiveIntensity:glow?.24:.09});return k;}
  function box(u,y,v,w,h,d,c,solid=false,glow=false){b.box(frame(u,v),-w/2,w/2,y-h/2,y+h/2,-d/2,d/2,mat(c,glow));if(solid)colliders.push({x:x+u,z:z-dir*v,hx:w/2,hz:d/2,t:'art'});}
  function cyl(u,y,v,r,h,c,glow=false,rTop=r){b.cyl(frame(u,v),0,0,r,rTop,y-h/2,y+h/2,mat(c,glow),12);}
  function sign(u,y,v,w,h,title,accent,face=dir){const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;const g=canvas.getContext('2d');g.fillStyle='#211b30';g.fillRect(0,0,512,128);g.strokeStyle=accent;g.lineWidth=6;g.strokeRect(8,8,496,112);g.fillStyle=accent;g.font='bold 36px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(title,256,64,460);const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}));mesh.position.set(x+u,y,z-dir*v);mesh.rotation.y=face===1?0:Math.PI;root.add(mesh);}
  function lamp(u,v,y,c){cyl(u,y+.32,v,.025,.38,'#514052');cyl(u,y,v,.19,.36,c,true,.16);for(const dy of [-.19,.19])cyl(u,y+dy,v,.18,.045,'#624858');}
  return {box,cyl,sign,lamp,finish:()=>b.build(mats,root)};
}
export function dressRoom(T,root,walls,id,x,z,dir,w,d){
 const {box:B,cyl:C,sign:S,lamp:L,finish}=art(T,root,walls,x,z,dir);
 const warm=id==='tea'||id==='shelter', wood=warm?'#91654c':'#50546b', trim=warm?'#b58a65':'#77859c', glow=warm?'#e8b477':'#78bfc7', dark='#302b40';
 for(const u of [-2.82,2.82]){B(u,.14,d/2,.12,.28,d,trim);B(u,2.25,d/2,.13,.12,d,trim);for(let v=1;v<d;v+=2)B(u,1.25,v,.12,2.5,.09,wood);}
 B(0,.14,d-.16,5.7,.28,.12,trim);B(0,2.25,d-.16,5.7,.12,.12,trim);
 for(let v=.5;v<d;v+=.5)B(0,.006,v,5.7,.012,.025,wood);
 B(0,.018,d/2,1.65,.025,d-1.2,warm?'#77534d':'#41465e');
 for(const u of [-.78,.78])B(u,.035,d/2,.035,.012,d-1.2,trim);
 /* Session 21 perf fix: no per-room THREE lights (they changed the scene light count and recompiled every shader on enter/exit). interiors.js drives a fixed pool of lights from this spec. */
 const lightSpec={color:glow,pts:[]};
 for(const u of [-1.65,1.65]){L(u,d/2,2.03,glow);lightSpec.pts.push([x+u,2.1,z-dir*d/2]);}
 function desk(u,v,len=1.4){B(u,.43,v,.58,.86,len,wood,true);B(u,.89,v,.68,.1,len+.08,trim);}
 function screen(u,v){B(u,1.13,v,.18,.43,.68,dark);B(u+(u<0?.105:-.105),1.15,v,.035,.29,.53,glow,false,true);}
 let pu=2.35,pv=d-1;
 if(id==='tea'){
   desk(2.35,2.6,2.1);for(let v=2;v<3.6;v+=.48){C(2.35,1.03,v,.12,.2,'#d6b99a');C(2.35,1.15,v,.08,.04,trim);}
   for(const v of [1.55,3.05]){B(-2.25,.32,v,.8,.12,.65,wood,true);B(-2.25,.15,v,.45,.3,.4,dark);B(-1.42,.09,v,.55,.16,.55,'#9b625b');}
   B(0,.025,4.9,2.5,.035,1.4,'#a68b66');desk(2.35,pv,.85);C(pu,1.1,pv,.22,.32,glow,true);C(pu,1.29,pv,.09,.08,dark);
 }else if(id==='shelter'){
   for(const v of [1.7,3.8]){B(-2.35,.28,v,.85,.38,1.7,wood,true);B(-2.35,.52,v,.8,.16,1.6,'#b5a58c');B(-2.35,.63,v+.5,.72,.12,.36,'#d3c1a1');B(-2.35,.62,v-.25,.78,.08,.8,'#777e72');}
   desk(2.35,2.1,1.25);for(let i=0;i<3;i++)B(2.35,1.05+i*.22,2.1,.48,.2,.75,i%2?trim:wood);
   pv=4;B(pu,.35,pv,.65,.7,.7,dark,true);C(pu,.78,pv,.31,.2,wood);C(pu,.9,pv,.22,.06,glow,true);C(pu,1.6,pv,.09,1.2,dark);
 }else if(id==='safehouse'){
   for(const u of [-2.4,2.4]){desk(u,2.1,1.65);screen(u,2.1);B(u,.05,3.8,.07,.08,2.5,glow,false,true);B(u,1.65,2.1,.45,.08,1.4,trim);}
   pu=2.4;pv=3.9;desk(pu,pv,.8);screen(pu,pv);
 }else if(id==='relay'){
   for(const u of [-2.55,2.55]){B(u,1.1,2.4,.45,2,1.5,dark,true);for(let y=.45;y<2;y+=.35){B(u,y,2.4,.5,.22,1.35,wood);B(u+(u<0?.26:-.26),y,2.4,.03,.05,.85,glow,false,true);}B(u,2.25,4,.06,.06,3,trim);}
   for(const [u,v] of [[-1.5,4],[1.5,5],[0,6],[0,6.5]]){B(u,.025,v,.65,.035,.4,glow,false,true);}
   pu=2.5;pv=3.6;desk(pu,pv,.65);screen(pu,pv);S(0,1.85,d-.23,2.7,.55,'LISTENING WALL',glow,dir);
 }else{
   B(-2.4,.42,2.1,.65,.18,1.7,wood,true);B(-2.7,.72,2.1,.12,.5,1.7,trim);for(const v of [1.5,2.7])B(-2.4,.2,v,.45,.4,.12,dark);
   pu=2.4;pv=2.8;desk(pu,pv,1.5);screen(pu,pv);S(0,1.9,d-.23,2.8,.65,'TRANSIT / DISPATCH',glow,dir);
 }
 finish();return {x:x+pu,z:z-dir*pv,node:id+'_inspect',lightSpec};
}
export function dressFacade(T,root,colliders,id,x,z,dir,w,d){
 const {box:B,sign:S,finish}=art(T,root,[],x,z,dir);const accent={tea:'#e6ae72',safehouse:'#c48ac9',relay:'#79c6be',transit:'#83b7e0'}[id];const dark='#393044',trim='#79677e';
 B(0,1.6,d/2+.12,w,3.2,d-.24,dark);B(0,3.25,d/2,w+.45,.26,d+.6,trim);B(0,3.45,d/2,w+.18,.14,d+.25,dark);
 B(0,2.72,.12,w+.2,.24,1.05,trim);B(0,2.58,-.38,w,.045,.06,accent,false,true);
 for(const u of [-2.85,2.85])B(u,1.55,-.04,.24,3.1,.28,trim);
 for(const u of [-2,2]){B(u,1.5,.03,1.42,1.45,.22,'#241f31');B(u,1.5,-.095,1.18,1.2,.08,accent,false,true);for(const a of [-.65,0,.65])B(u+a,1.5,-.18,.09,1.42,.15,trim);for(const y of [.8,1.5,2.2])B(u,y,-.18,1.42,.09,.18,trim);B(u,.74,-.19,1.55,.13,.35,trim);}
 B(0,1.12,.04,1.55,2.24,.18,'#242031');for(const u of [-.83,.83])B(u,1.16,-.12,.18,2.32,.3,trim);B(0,2.3,-.12,1.85,.18,.3,trim);B(.48,1.05,-.08,.08,.32,.1,accent,false,true);
 S(0,2.99,-.16,2.8,.42,{tea:'TEA HOUSE',safehouse:'SAFEHOUSE',relay:'RELAY ANNEX',transit:'TRANSIT ANNEX'}[id],accent);
 for(const u of [-2.5,2.5])for(let v=1;v<d;v+=1.4)B(u,3.39,v,.08,.08,.9,accent,false,true);
 finish();colliders.push({x,z:z-dir*d/2,hx:w/2,hz:d/2,t:id});
}
