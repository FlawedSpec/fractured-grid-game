// decimate.mjs in.vrm out.vrm '{"hair":0.3,"skin":0.5,"cloth":0.65,"face":1}'
// Keeps VRM JSON intact (node/mesh/material indices unchanged); simplifies primitives (index-only), compacts vertices per mesh.
import fs from 'fs';
import { MeshoptSimplifier } from 'meshoptimizer';
await MeshoptSimplifier.ready;
const [,, src, dst, rj] = process.argv; const R = Object.assign({hair:.3,skin:.5,cloth:.65,face:1,other:.6}, JSON.parse(rj||'{}'));
const b = fs.readFileSync(src); const jl = b.readUInt32LE(12); const j = JSON.parse(b.slice(20,20+jl).toString()); const bin = b.slice(20+jl+8);
const CT={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}, NU={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
function read(ai){const a=j.accessors[ai];const bv=j.bufferViews[a.bufferView];const T=CT[a.componentType],n=NU[a.type];const out=new T(a.count*n);const es=T.BYTES_PER_ELEMENT;const stride=bv.byteStride||es*n;const off=(bv.byteOffset||0)+(a.byteOffset||0);
  const dv=new DataView(bin.buffer,bin.byteOffset);for(let i=0;i<a.count;i++)for(let k=0;k<n;k++){const o=off+i*stride+k*es;out[i*n+k]=a.componentType===5126?dv.getFloat32(o,true):a.componentType===5125?dv.getUint32(o,true):a.componentType===5123?dv.getUint16(o,true):a.componentType===5122?dv.getInt16(o,true):a.componentType===5121?dv.getUint8(o):dv.getInt8(o);}return out;}
const meshAcc=new Set();for(const m of j.meshes)for(const p of m.primitives){if(p.indices!=null)meshAcc.add(p.indices);for(const v of Object.values(p.attributes))meshAcc.add(v);for(const t of p.targets||[])for(const v of Object.values(t))meshAcc.add(v);}
const newAcc=j.accessors.map(a=>({...a}));const chunks=[];let cur=0;const newViews=[];
function addView(buf,target){while(cur%4){chunks.push(Buffer.from([0]));cur++;}const v={buffer:0,byteOffset:cur,byteLength:buf.length};if(target)v.target=target;chunks.push(Buffer.from(buf.buffer,buf.byteOffset,buf.byteLength));cur+=buf.length;newViews.push(v);return newViews.length-1;}
// copy views for non-mesh accessors + images
const viewMap=new Map();function keepView(vi){if(viewMap.has(vi))return viewMap.get(vi);const v=j.bufferViews[vi];const nb=bin.slice(v.byteOffset||0,(v.byteOffset||0)+v.byteLength);const ni=addView(new Uint8Array(nb));if(v.byteStride)newViews[ni].byteStride=v.byteStride;viewMap.set(vi,ni);return ni;}
function rewriteBytesViewOffset(){}
// keep: images + non-mesh accessors (offsets preserved relative to view)
for(const img of j.images||[])if(img.bufferView!=null)img.bufferView=keepView(img.bufferView);
j.accessors.forEach((a,i)=>{if(!meshAcc.has(i)&&a.bufferView!=null)newAcc[i].bufferView=keepView(a.bufferView);});
function setAcc(i,arr,type,ct,extra={}){const T=CT[ct];const typed=arr instanceof T?arr:T.from(arr);const bytes=new Uint8Array(typed.buffer,typed.byteOffset,typed.byteLength);const target=extra.target;const vi=addView(bytes,target);const n=NU[type];const o={bufferView:vi,componentType:ct,count:typed.length/n,type};if(extra.normalized)o.normalized=true;
 if(type==='VEC3'&&ct===5126){const mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9];for(let k=0;k<typed.length;k+=3)for(let c=0;c<3;c++){mn[c]=Math.min(mn[c],typed[k+c]);mx[c]=Math.max(mx[c],typed[k+c]);}o.min=mn;o.max=mx;}newAcc[i]=o;}
const matName=m=>(j.materials[m].name||'').toLowerCase();
const cls=m=>{const n=matName(m);if(/hair/.test(n))return'hair';if(/(face|eye)/.test(n)&&!/skin/.test(n))return'face';if(/_skin|face_/.test(n)&&/face/.test(n))return'face';if(/skin/.test(n))return'skin';if(/cloth/.test(n))return'cloth';return'other';};
let before=0,after=0;
for(const mesh of j.meshes){
  const prims=mesh.primitives;const nv=j.accessors[prims[0].attributes.POSITION].count;
  const pos=read(prims[0].attributes.POSITION);const hasTargets=!!prims[0].targets?.length;
  const newIdx=[];const used=new Uint8Array(nv);
  for(const p of prims){const idx=read(p.indices);before+=idx.length/3;let out=idx;const c=cls(p.material);const r=hasTargets?1:R[c];
    if(r<1&&idx.length>60){const target=Math.max(6,Math.floor(idx.length*r/3)*3);const [ni]=MeshoptSimplifier.simplify(idx,pos,3,target,0.08,[]);out=ni;}
    after+=out.length/3;newIdx.push(out);for(const v of out)used[v]=1;}
  const remap=new Int32Array(nv).fill(-1);let m=0;for(let i=0;i<nv;i++)if(used[i])remap[i]=m++;
  const gather=(arr,n)=>{const o=new arr.constructor(m*n);for(let i=0;i<nv;i++)if(remap[i]>=0)for(let k=0;k<n;k++)o[remap[i]*n+k]=arr[i*n+k];return o;};
  const done=new Map();const doAttr=ai=>{if(done.has(ai))return done.get(ai);const a=j.accessors[ai];const n=NU[a.type];const g=gather(read(ai),n);const id=ai;setAcc(id,g,a.type,a.componentType,{target:34962,normalized:a.normalized});done.set(ai,id);return id;};
  prims.forEach((p,pi)=>{for(const v of Object.values(p.attributes))doAttr(v);for(const t of p.targets||[])for(const v of Object.values(t))doAttr(v);
    const idxArr=Uint32Array.from(newIdx[pi],v=>remap[v]);const ai=p.indices;setAcc(ai,idxArr,'SCALAR',5125,{target:34963});});
}
// remap bufferView for non-mesh accessors already set; assemble
j.accessors=newAcc;j.bufferViews=newViews;j.buffers=[{byteLength:cur}];
let jb=Buffer.from(JSON.stringify(j));while(jb.length%4)jb=Buffer.concat([jb,Buffer.from(' ')]);let bb=Buffer.concat(chunks);while(bb.length%4)bb=Buffer.concat([bb,Buffer.from([0])]);
const hdr=Buffer.alloc(12);hdr.write('glTF',0);hdr.writeUInt32LE(2,4);const jh=Buffer.alloc(8);jh.writeUInt32LE(jb.length,0);jh.write('JSON',4);const bh=Buffer.alloc(8);bh.writeUInt32LE(bb.length,0);bh.write('BIN\0',4);
const out=Buffer.concat([hdr,jh,jb,bh,bb]);out.writeUInt32LE(out.length,8);fs.writeFileSync(dst,out);console.log(`tris ${before} -> ${after}  ${(out.length/1e6).toFixed(2)}MB`);
