# Session 26 fix: extract the Hair001 meshes (+ their textures) from a CC0 VRoid sample VRM into a small GLB,
# baked into vivi_player raw model space aligned by the head bone. Usage: python3 tools/extract_hair_glb.py donor.vrm assets/hair/out.glb
import sys, struct

from glb_rw import read_glb, write_glb, read_accessor
import numpy as np

BASE='/workspace/gg/s26fix/assets/vrm/vivi_player.vrm'

def _trs(nd):
    if 'matrix' in nd: return np.array(nd['matrix'],dtype=float).reshape(4,4).T
    t=nd.get('translation',[0,0,0]); x,y,z,w=nd.get('rotation',[0,0,0,1]); sc=nd.get('scale',[1,1,1])
    R=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
    M=np.eye(4); M[:3,:3]=R*np.array(sc); M[:3,3]=t; return M

def head_pos(js):
    nodes=js['nodes']; parent={}
    for i,nd in enumerate(nodes):
        for c in nd.get('children',[]): parent[c]=i
    for bn in js['extensions']['VRM']['humanoid']['humanBones']:
        if bn.get('bone')=='head':
            i=bn['node']; M=_trs(nodes[i])
            while i in parent:
                i=parent[i]; M=_trs(nodes[i])@M
            return M[:3,3].copy()
    raise Exception('no head')

COMP={5120:('b',1),5121:('B',1),5122:('h',2),5123:('H',2),5125:('I',4),5126:('f',4)}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}

class Builder:
    def __init__(self):
        self.bin=bytearray(); self.views=[]; self.accs=[]
    def add_view(self,data,target=None):
        while len(self.bin)%4: self.bin.append(0)
        v={'buffer':0,'byteOffset':len(self.bin),'byteLength':len(data)}
        if target: v['target']=target
        self.bin+=data; self.views.append(v); return len(self.views)-1
    def add_floats(self,arr,typ):
        a=np.asarray(arr,dtype='<f4'); vi=self.add_view(a.tobytes(),34962)
        acc={'bufferView':vi,'componentType':5126,'count':len(a),'type':typ}
        if typ=='VEC3': acc['min']=a.min(0).tolist(); acc['max']=a.max(0).tolist()
        self.accs.append(acc); return len(self.accs)-1
    def add_indices(self,arr):
        a=np.asarray(arr,dtype='<u4'); vi=self.add_view(a.tobytes(),34963)
        self.accs.append({'bufferView':vi,'componentType':5125,'count':len(a),'type':'SCALAR'}); return len(self.accs)-1

def extract(donor,out,scale=1.0,offset=(0,0,0)):
    bjs,bbin=read_glb(BASE); base_head=head_pos(bjs)
    js,bin_=read_glb(donor); dh=head_pos(js)
    B=Builder()
    mats=[]; images=[]; textures=[]; prims=[]
    img_map={}
    vrm_mats = js['extensions']['VRM']['materialProperties']
    for nd in js['nodes']:
        if 'mesh' in nd and nd.get('name')=='Hair001':
            for p in js['meshes'][nd['mesh']]['primitives']:
                mi=p['material']; m=js['materials'][mi]
                pos=np.array(read_accessor(js,bin_,p['attributes']['POSITION']),dtype=float)
                idx=np.array(read_accessor(js,bin_,p['indices']),dtype=np.int64).reshape(-1)
                used=np.unique(idx); remap=-np.ones(len(pos),dtype=np.int64); remap[used]=np.arange(len(used))
                pos=pos[used]
                pos=(pos-dh)*scale + base_head + np.array(offset)
                attrs={'POSITION':B.add_floats(pos,'VEC3')}
                if 'NORMAL' in p['attributes']:
                    nrm=np.array(read_accessor(js,bin_,p['attributes']['NORMAL']),dtype=float)[used]
                    attrs['NORMAL']=B.add_floats(nrm,'VEC3')
                if 'TEXCOORD_0' in p['attributes']:
                    uv=np.array(read_accessor(js,bin_,p['attributes']['TEXCOORD_0']),dtype=float)[used]
                    attrs['TEXCOORD_0']=B.add_floats(uv,'VEC2')
                ii=B.add_indices(remap[idx])
                # material: copy gltf material + keep matching VRM materialProperties
                nm={'name':m.get('name',''),'pbrMetallicRoughness':dict(m.get('pbrMetallicRoughness',{})),'alphaMode':m.get('alphaMode','OPAQUE'),'doubleSided':m.get('doubleSided',False)}
                if m.get('alphaCutoff') is not None: nm['alphaCutoff']=m['alphaCutoff']
                # textures
                def cp_tex(ti):
                    t=dict(js['textures'][ti]); t.pop('sampler',None); src=t.get('source')
                    if src is not None:
                        if src not in img_map:
                            im=dict(js['images'][src]); bv=js['bufferViews'][im['bufferView']]
                            data=bin_[bv.get('byteOffset',0):bv.get('byteOffset',0)+bv['byteLength']]
                            im['bufferView']=B.add_view(data); images.append(im); img_map[src]=len(images)-1
                        t['source']=img_map[src]
                    textures.append(t); return len(textures)-1
                pbr=dict(nm.get('pbrMetallicRoughness',{}))
                if 'baseColorTexture' in pbr:
                    bt=dict(pbr['baseColorTexture']); bt['index']=cp_tex(bt['index']); pbr['baseColorTexture']=bt
                nm['pbrMetallicRoughness']=pbr
                mats.append(nm)
                prims.append({'attributes':attrs,'indices':ii,'material':len(mats)-1})
    out_js={'asset':{'version':'2.0','generator':'s26fix hair extract'},
            'scene':0,'scenes':[{'nodes':[0]}],
            'nodes':[{'name':'donorHair','mesh':0}],
            'meshes':[{'name':'donorHair','primitives':prims}],
            'materials':mats,'accessors':B.accs,'bufferViews':B.views,'buffers':[{'byteLength':len(B.bin)}]}
    if images: out_js['images']=images; out_js['textures']=textures
    write_glb(out,out_js,bytes(B.bin))
    import os
    print(out, os.path.getsize(out), 'prims',len(prims),'base_head',base_head.round(4).tolist(),'donor_head',dh.round(4).tolist())

if __name__=='__main__':
    extract(sys.argv[1],sys.argv[2])
