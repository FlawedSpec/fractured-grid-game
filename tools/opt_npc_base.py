"""Shrink a VRoid sample VRM for NPC use: drop the thumbnail, drop normal/matcap/emission maps
(byte-identical duplicates are shared), drop zero morph-target normals, cap textures at 512."""
import struct,json,io,sys
from PIL import Image
src,dst=sys.argv[1],sys.argv[2]
maxtex=int(sys.argv[3]) if len(sys.argv)>3 else 512
b=open(src,'rb').read(); jl=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+jl]); bo=20+jl+8
bin_=b[bo:]
texs=j['textures']
thumb=j['extensions']['VRM']['meta'].get('texture')
# roles per texture index
roles={}
for mp in j['extensions']['VRM']['materialProperties']:
    for k,t in mp.get('textureProperties',{}).items():
        roles.setdefault(t,set()).add(k)
drop_roles={'_BumpMap','_SphereAdd','_EmissionMap'}
drop_tex=set()
emis_nonzero=set()
for mp in j['extensions']['VRM']['materialProperties']:
    t=mp.get('textureProperties',{}).get('_EmissionMap')
    ec=mp.get('vectorProperties',{}).get('_EmissionColor',[0,0,0,0])
    if t is not None and max(ec[:3])>0.001: emis_nonzero.add(t)
for t,rs in roles.items():
    if rs and rs<=drop_roles and t not in emis_nonzero: drop_tex.add(t)
# remove those from vrm material props
for mp in j['extensions']['VRM']['materialProperties']:
    tp=mp.get('textureProperties',{})
    for k in list(tp):
        if tp[k] in drop_tex: del tp[k]
if thumb is not None and thumb>=0:
    drop_tex.add(thumb); j['extensions']['VRM']['meta']['texture']=-1
# gltf material textures
for m in j['materials']:
    pbr=m.get('pbrMetallicRoughness',{})
    for k in ('normalTexture','occlusionTexture'):
        if k in m and m[k]['index'] in drop_tex: del m[k]
    if 'emissiveTexture' in m and m['emissiveTexture']['index'] in drop_tex: del m['emissiveTexture']
# morph normal targets that are all zero
import numpy as np
drop_acc=set()
def acc_bytes(a):
    ac=j['accessors'][a]; bv=j['bufferViews'][ac['bufferView']]
    o=bv.get('byteOffset',0)+ac.get('byteOffset',0)
    n={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[ac['type']]
    dt={5126:np.float32,5123:np.uint16,5125:np.uint32,5121:np.uint8}[ac['componentType']]
    return np.frombuffer(bin_,dtype=dt,count=ac['count']*n,offset=o)
for m in j['meshes']:
    for pr in m['primitives']:
        for t in pr.get('targets',[]):
            if 'NORMAL' in t:
                d=acc_bytes(t['NORMAL'])
                if np.abs(d).max()<=1e-6:
                    drop_acc.add(t['NORMAL']); del t['NORMAL']
# rebuild buffer: collect used bufferViews
used=set()
for a_i,ac in enumerate(j['accessors']):
    if a_i in drop_acc: continue
    if 'bufferView' in ac: used.add(ac['bufferView'])
    sp=ac.get('sparse')
    if sp:
        used.add(sp['indices']['bufferView']); used.add(sp['values']['bufferView'])
img_of_bv={}
for i,im in enumerate(j.get('images',[])):
    img_of_bv[im['bufferView']]=i
# which images are referenced by kept textures
kept_img=set()
for ti,t in enumerate(texs):
    if ti in drop_tex: continue
    if 'source' in t: kept_img.add(t['source'])
new_img={}
for i,im in enumerate(j.get('images',[])):
    bv=j['bufferViews'][im['bufferView']]
    if i not in kept_img:
        used.discard(im['bufferView']); continue
    used.add(im['bufferView'])
    o=bv.get('byteOffset',0); data=bin_[o:o+bv['byteLength']]
    img=Image.open(io.BytesIO(data))
    if max(img.size)>maxtex:
        sc=maxtex/max(img.size)
        img=img.resize((max(1,round(img.size[0]*sc)),max(1,round(img.size[1]*sc))),Image.LANCZOS)
    buf=io.BytesIO()
    if img.mode=='P': img=img.convert('RGBA')
    img.save(buf,'PNG',optimize=True)
    new_img[im['bufferView']]=buf.getvalue()
out=bytearray(); remap={}
dedup={}
for k,bv in enumerate(j['bufferViews']):
    if k not in used: 
        bv['byteLength']=0; bv['byteOffset']=0; continue
    o=bv.get('byteOffset',0)
    data=new_img.get(k, bin_[o:o+bv['byteLength']])
    key=(len(data),hash(data))
    if key in dedup:
        remap[k]=dedup[key]; continue
    while len(out)%4: out.append(0)
    bv['byteOffset']=len(out); bv['byteLength']=len(data)
    out+=data
    dedup[key]=k; remap[k]=k
for bv in j['bufferViews']:
    pass
# remap references
def rm(k): return remap.get(k,k)
for ac in j['accessors']:
    if 'bufferView' in ac: ac['bufferView']=rm(ac['bufferView'])
    sp=ac.get('sparse')
    if sp:
        sp['indices']['bufferView']=rm(sp['indices']['bufferView']); sp['values']['bufferView']=rm(sp['values']['bufferView'])
for im in j.get('images',[]):
    im['bufferView']=rm(im['bufferView'])
while len(out)%4: out.append(0)
j['buffers'][0]['byteLength']=len(out)
jb=json.dumps(j,separators=(',',':')).encode()
while len(jb)%4: jb+=b' '
glb=struct.pack('<III',0x46546C67,2,12+8+len(jb)+8+len(out))+struct.pack('<II',len(jb),0x4E4F534A)+jb+struct.pack('<II',len(out),0x004E4942)+bytes(out)
open(dst,'wb').write(glb)
print(dst,len(glb)//1024,'k; dropped textures',sorted(drop_tex),'dropped morph normals',len(drop_acc))
