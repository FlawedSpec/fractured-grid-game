#!/usr/bin/env python3
"""Restyle the CC0 VRoid beta sample "Vita" (VRM 0.x) toward Kaizen / Glitch Ronin and shrink it for phones.
Usage: make_kaizen_vrm.py Vita.vrm assets/char/kaizen.vrm
Colors only (deep brown skin, black suit, cyan glow, amber eyes, short silver hair). No official art is copied."""
import sys, struct, json, io
import numpy as np
from PIL import Image
import colorsys

src, dst = sys.argv[1:3]
b = open(src, 'rb').read()
jl = struct.unpack('<I', b[12:16])[0]
j = json.loads(b[20:20 + jl])
binoff = 20 + jl + 8
binchunk = b[binoff:]

def hsv(img):
    a = np.asarray(img.convert('RGBA')).astype(np.float32) / 255
    rgb, al = a[..., :3], a[..., 3]
    mx, mn = rgb.max(-1), rgb.min(-1)
    d = mx - mn
    r, g, bl = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    h = np.zeros_like(mx)
    m = d > 1e-6
    rc = (mx == r) & m; gc = (mx == g) & m & ~rc; bc = m & ~rc & ~gc
    h[rc] = ((g - bl)[rc] / d[rc]) % 6
    h[gc] = (bl - r)[gc] / d[gc] + 2
    h[bc] = (r - g)[bc] / d[bc] + 4
    h = h / 6
    s = np.where(mx > 0, d / np.maximum(mx, 1e-6), 0)
    return h, s, mx, al

def from_hsv(h, s, v, al):
    h6 = (h % 1) * 6
    i = np.floor(h6).astype(int) % 6
    f = h6 - np.floor(h6)
    p = v * (1 - s); q = v * (1 - s * f); t = v * (1 - s * (1 - f))
    r = np.choose(i, [v, q, p, p, t, v]); g = np.choose(i, [t, v, v, q, p, p]); bl = np.choose(i, [p, p, t, v, v, q])
    out = np.stack([r, g, bl, al], -1)
    return Image.fromarray((np.clip(out, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA')

CYAN = 0.50     # ~180 deg
GOLD = 0.115

def skin(img):
    # warm skin -> deep brown; cool suit pixels -> black with cyan glow
    h, s, v, al = hsv(img)
    warm = (h < 0.12) | (h > 0.93)
    cool = (h > 0.42) & (h < 0.72)
    dark = v < 0.62
    h2 = np.where(warm, 0.058, h); s2 = np.where(warm, 0.58 + s * 0.12, s); v2 = np.where(warm, v * 0.46 + 0.07, v)
    glow = cool & (v >= 0.62); suit = cool & dark
    h2 = np.where(cool, CYAN, h2)
    s2 = np.where(glow, np.minimum(1, s * 0.9 + 0.2), s2)
    s2 = np.where(suit, s * 0.35, s2)
    v2 = np.where(suit, v * 0.2, v2)
    return from_hsv(h2, s2, v2, al)

def cloth(img):
    # tops: navy -> black, cyan glow stays cyan
    h, s, v, al = hsv(img)
    cool = (h > 0.42) & (h < 0.72)
    glow = cool & (v >= 0.62) & (s > 0.25)
    pale = cool & (v >= 0.62) & (s <= 0.25)
    body = cool & (v < 0.62)
    h2 = np.where(cool, CYAN, h)
    s2 = np.where(glow, np.minimum(1, s * 0.9 + 0.25), np.where(body, 0.18 + s * 0.1, np.where(pale, 0.18, s)))
    v2 = np.where(body, 0.07 + v * 0.20, np.where(pale, 0.22, v))
    return from_hsv(h2, s2, np.minimum(v2, 1), al)

def iris(img):
    h, s, v, al = hsv(img)
    m = s > 0.12
    return from_hsv(np.where(m, 0.105, h), np.where(m, np.minimum(1, s * 1.1 + 0.15), s), np.where(m, np.minimum(1, v * 1.05 + 0.08), v), al)

def hair(img):
    # tidy short silver-white: strip the hue, keep the shading
    h, s, v, al = hsv(img)
    m = s > 0.22
    return from_hsv(np.where(m, GOLD, 0.62), np.where(m, np.minimum(1, s * 0.9), s * 0.18), np.where(m, v, np.minimum(1, v * 0.96 + 0.02)), al)

def shoes(img):
    h, s, v, al = hsv(img)
    dark = v < 0.6
    return from_hsv(np.where(dark, 0.62, CYAN), np.where(dark, 0.12, s * 0.8), np.where(dark, 0.14, v * 0.8), al)

ops = {11: (skin, 1024), 15: (skin, 1024), 17: (cloth, 1024), 9: (iris, 512), 14: (iris, 256), 18: (shoes, 512),
       19: (hair, 1024), 22: (hair, 512), 25: (hair, 512), 26: (hair, 512)}
shrink = {12: 512, 16: 512, 20: 512, 23: 512, 24: 512}

def img_bytes(i):
    im = j['images'][i]; bv = j['bufferViews'][im['bufferView']]
    o = bv.get('byteOffset', 0)
    return binchunk[o:o + bv['byteLength']]

new = {}
for i, im in enumerate(j['images']):
    if i == 27:  # embedded thumbnail, 2 MB, unused by the game
        t = Image.new('RGBA', (8, 8), (0, 0, 0, 255)); buf = io.BytesIO(); t.save(buf, 'PNG'); new[i] = buf.getvalue(); continue
    if i in ops or i in shrink:
        img = Image.open(io.BytesIO(img_bytes(i))).convert('RGBA')
        if i in ops: img = ops[i][0](img)
        mx = ops[i][1] if i in ops else shrink[i]
        if max(img.size) > mx:
            sc = mx / max(img.size)
            img = img.resize((max(1, int(img.size[0] * sc)), max(1, int(img.size[1] * sc))), Image.LANCZOS)
        buf = io.BytesIO(); img.save(buf, 'PNG', optimize=True); new[i] = buf.getvalue()

# rebuild BIN: keep every bufferView, swapping image bytes
imgview = {im['bufferView']: i for i, im in enumerate(j['images'])}
out = bytearray()
for k, bv in enumerate(j['bufferViews']):
    o = bv.get('byteOffset', 0)
    data = new[imgview[k]] if (k in imgview and imgview[k] in new) else binchunk[o:o + bv['byteLength']]
    while len(out) % 4: out.append(0)
    bv['byteOffset'] = len(out); bv['byteLength'] = len(data)
    out += data
while len(out) % 4: out.append(0)
j['buffers'][0]['byteLength'] = len(out)

# material tweaks in the VRM 0.x block: silver hair tint, brown shade, dark brows/lashes
for m in j['extensions']['VRM']['materialProperties']:
    v = m['vectorProperties']
    if 'HAIR' in m['name']:
        v['_Color'] = [0.80, 0.84, 0.93, 1]
        if '_ShadeColor' in v: v['_ShadeColor'] = [0.55, 0.58, 0.70, 1]
    if 'SKIN' in m['name'] or 'FACE' in m['name']:
        if '_ShadeColor' in v: v['_ShadeColor'] = [0.42, 0.24, 0.18, 1]
    if 'FaceBrow' in m['name'] or 'FaceEyelash' in m['name'] or 'FaceEyeline' in m['name']:
        v['_Color'] = [0.12, 0.09, 0.13, 1]
        if '_ShadeColor' in v: v['_ShadeColor'] = [0.06, 0.05, 0.08, 1]
    if 'CLOTH' in m['name'] and '_ShadeColor' in v:
        v['_ShadeColor'] = [0.28, 0.32, 0.4, 1]
j['extensions']['VRM']['meta']['title'] = 'Kaizen (restyled from VRoid beta sample Vita, CC0)'

jb = json.dumps(j, separators=(',', ':')).encode()
while len(jb) % 4: jb += b' '
glb = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(jb) + 8 + len(out))
glb += struct.pack('<II', len(jb), 0x4E4F534A) + jb + struct.pack('<II', len(out), 0x004E4942) + bytes(out)
open(dst, 'wb').write(glb)
print(dst, len(glb))
