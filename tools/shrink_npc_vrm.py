#!/usr/bin/env python3
"""Shrink an optimized VRoid sample VRM for NPC use (lossless-ish geometry compression):
 - drop morph targets not referenced by any VRM blendShapeGroup (VRoid face 'Fcl_*' parts)
 - indices uint32 -> uint16 when possible
 - skin weights float32 -> normalized uint8, UVs float32 -> normalized uint16
 - merge primitives that share material + vertex attributes (fewer draw calls)
 - compact unreferenced bufferViews / accessors
Usage: shrink_npc_vrm.py in.vrm out.vrm"""
import struct, json, sys
import numpy as np

src, dst = sys.argv[1], sys.argv[2]
b = open(src, 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]
j = json.loads(b[20:20 + jl]); bo = 20 + jl + 8; bin_ = b[bo:]
COMP = {5120: (np.int8, 1), 5121: (np.uint8, 1), 5122: (np.int16, 2), 5123: (np.uint16, 2), 5125: (np.uint32, 4), 5126: (np.float32, 4)}
NUM = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

def read_acc(a):
    ac = j['accessors'][a]
    assert 'sparse' not in ac
    bv = j['bufferViews'][ac['bufferView']]
    dt, sz = COMP[ac['componentType']]; n = NUM[ac['type']]
    stride = bv.get('byteStride', sz * n)
    o = bv.get('byteOffset', 0) + ac.get('byteOffset', 0)
    out = np.zeros((ac['count'], n), dtype=dt)
    for i in range(ac['count']):
        out[i] = np.frombuffer(bin_, dtype=dt, count=n, offset=o + i * stride)
    return out

# new buffer builder
newbin = bytearray(); newviews = []
def add_view(data, target=None):
    while len(newbin) % 4: newbin.append(0)
    v = {'buffer': 0, 'byteOffset': len(newbin), 'byteLength': len(data)}
    if target: v['target'] = target
    newbin.extend(data); newviews.append(v); return len(newviews) - 1

# 1) morph targets: keep only those bound by blend shape groups
vrm = j['extensions']['VRM']
used = set()
for g in vrm.get('blendShapeMaster', {}).get('blendShapeGroups', []):
    for bb in g.get('binds', []): used.add(bb['index'])
for m in j['meshes']:
    for pr in m['primitives']:
        ts = pr.get('targets')
        if not ts: continue
        keep = [i for i in range(len(ts)) if i in used]
        remap = {old: k for k, old in enumerate(keep)}
        pr['targets'] = [ts[i] for i in keep]
        if 'extras' in pr and 'targetNames' in pr['extras']:
            tn = pr['extras']['targetNames']
            pr['extras']['targetNames'] = [tn[i] for i in keep if i < len(tn)]
        pr['_morphRemap'] = remap
for g in vrm.get('blendShapeMaster', {}).get('blendShapeGroups', []):
    for bb in g.get('binds', []):
        pass
# remap binds: per mesh index
mesh_remap = {}
for mi, m in enumerate(j['meshes']):
    for pr in m['primitives']:
        if '_morphRemap' in pr: mesh_remap[mi] = pr['_morphRemap']
for g in vrm.get('blendShapeMaster', {}).get('blendShapeGroups', []):
    nb = []
    for bb in g.get('binds', []):
        r = mesh_remap.get(bb.get('mesh'))
        if r is None or bb['index'] in r:
            if r is not None: bb['index'] = r[bb['index']]
            nb.append(bb)
    g['binds'] = nb
for m in j['meshes']:
    for pr in m['primitives']:
        pr.pop('_morphRemap', None)
        if pr.get('targets') == []: del pr['targets']

# 2) merge primitives with same material + attributes + targets
for m in j['meshes']:
    groups = []; keymap = {}
    for pr in m['primitives']:
        key = (pr.get('material'), json.dumps(sorted(pr['attributes'].items())), json.dumps(pr.get('targets')), pr.get('mode', 4))
        if key in keymap and 'indices' in pr and 'indices' in keymap[key]:
            keymap[key]['_merge'].append(pr)
        else:
            pr['_merge'] = []
            keymap[key] = pr; groups.append(pr)
    for pr in groups:
        if pr['_merge']:
            idx = [read_acc(pr['indices']).reshape(-1)] + [read_acc(q['indices']).reshape(-1) for q in pr['_merge']]
            pr['_idx'] = np.concatenate(idx)
        pr.pop('_merge')
    m['primitives'] = groups

# 3) write accessors into new buffer with quantization
acc_map = {}
attr_of = {}
for m in j['meshes']:
    for pr in m['primitives']:
        for k, a in pr['attributes'].items(): attr_of[a] = k
img_views = {im['bufferView'] for im in j.get('images', [])}

def write_acc(a, override=None):
    key = (a, 'idx' if override is not None else '')
    if key in acc_map: return acc_map[key]
    ac = dict(j['accessors'][a])
    data = override.reshape(-1, NUM[ac['type']]) if override is not None else read_acc(a)
    role = attr_of.get(a, '')
    comp = ac['componentType']
    norm = ac.get('normalized', False)
    if role == 'WEIGHTS_0' and comp == 5126:
        w = data.astype(np.float64)
        s = w.sum(1, keepdims=True); s[s == 0] = 1
        q = np.round(w / s * 255)
        # fix rounding so each row sums to 255
        diff = 255 - q.sum(1)
        for i in np.nonzero(diff)[0]:
            k = np.argmax(q[i]); q[i, k] += diff[i]
        data = q.astype(np.uint8); comp = 5121; norm = True
    elif role == 'TEXCOORD_0' and comp == 5126 and data.min() >= 0 and data.max() <= 1:
        data = np.round(data.astype(np.float64) * 65535).astype(np.uint16); comp = 5123; norm = True
    elif override is not None and comp == 5125 and data.max() < 65535:
        data = data.astype(np.uint16); comp = 5123
    elif comp == 5125 and ac['type'] == 'SCALAR' and override is None and data.max() < 65535:
        # plain indices
        pass
    raw = np.ascontiguousarray(data).tobytes()
    target = 34963 if override is not None else None
    v = add_view(raw, target)
    nac = {k: ac[k] for k in ('type',) if k in ac}
    nac['bufferView'] = v; nac['componentType'] = comp; nac['count'] = int(data.shape[0])
    if norm: nac['normalized'] = True
    for k in ('min', 'max'):
        if k in ac: nac[k] = ac[k]
    if override is not None: nac['count'] = int(data.shape[0])
    newaccs.append(nac); acc_map[key] = len(newaccs) - 1
    return acc_map[key]

newaccs = []
index_accs = set()
for m in j['meshes']:
    for pr in m['primitives']:
        if 'indices' in pr: index_accs.add(pr['indices'])

# images
img_new = {}
for i, im in enumerate(j.get('images', [])):
    bv = j['bufferViews'][im['bufferView']]; o = bv.get('byteOffset', 0)
    img_new[i] = add_view(bin_[o:o + bv['byteLength']])
    im['bufferView'] = img_new[i]

for m in j['meshes']:
    for pr in m['primitives']:
        pr['attributes'] = {k: write_acc(a) for k, a in pr['attributes'].items()}
        if 'indices' in pr:
            if '_idx' in pr:
                pr['indices'] = write_acc(pr['indices'], pr['_idx']); pr.pop('_idx')
            else:
                d = read_acc(pr['indices'])
                pr['indices'] = write_acc(pr['indices'], d.reshape(-1)) if d.max() < 65535 else write_acc(pr['indices'])
        if 'targets' in pr:
            pr['targets'] = [{k: write_acc(a) for k, a in t.items()} for t in pr['targets']]

# skins inverse bind matrices
for s in j.get('skins', []):
    if 'inverseBindMatrices' in s:
        s['inverseBindMatrices'] = write_acc(s['inverseBindMatrices'])
# animations
for an in j.get('animations', []):
    for smp in an['samplers']:
        smp['input'] = write_acc(smp['input']); smp['output'] = write_acc(smp['output'])

j['accessors'] = newaccs
j['bufferViews'] = newviews
while len(newbin) % 4: newbin.append(0)
j['buffers'][0]['byteLength'] = len(newbin)
jb = json.dumps(j, separators=(',', ':')).encode()
while len(jb) % 4: jb += b' '
glb = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(jb) + 8 + len(newbin)) + struct.pack('<II', len(jb), 0x4E4F534A) + jb + struct.pack('<II', len(newbin), 0x004E4942) + bytes(newbin)
open(dst, 'wb').write(glb)
print(dst, len(glb) // 1024, 'k; primitives', sum(len(m['primitives']) for m in j['meshes']))
