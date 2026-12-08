import json, struct
def read_glb(path):
    d=open(path,'rb').read()
    magic,ver,length=struct.unpack('<III',d[:12])
    off=12; js=None; bin_=b''
    while off < len(d):
        clen,ctype=struct.unpack('<II',d[off:off+8])
        chunk=d[off+8:off+8+clen]
        if ctype==0x4E4F534A: js=json.loads(chunk)
        elif ctype==0x004E4942: bin_=chunk
        off+=8+clen
    return js, bin_
def write_glb(path, js, bin_):
    jb=json.dumps(js,separators=(',',':')).encode()
    jb+=b' '*((4-len(jb)%4)%4)
    bb=bin_+b'\0'*((4-len(bin_)%4)%4)
    total=12+8+len(jb)+8+len(bb)
    out=struct.pack('<III',0x46546C67,2,total)+struct.pack('<II',len(jb),0x4E4F534A)+jb+struct.pack('<II',len(bb),0x004E4942)+bb
    open(path,'wb').write(out)
COMP={5120:('b',1),5121:('B',1),5122:('h',2),5123:('H',2),5125:('I',4),5126:('f',4)}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def read_accessor(js,bin_,idx):
    a=js['accessors'][idx]
    bv=js['bufferViews'][a['bufferView']]
    fmt,sz=COMP[a['componentType']]; n=NC[a['type']]
    stride=bv.get('byteStride', sz*n)
    base=bv.get('byteOffset',0)+a.get('byteOffset',0)
    out=[]
    for i in range(a['count']):
        out.append(struct.unpack_from('<'+fmt*n, bin_, base+i*stride))
    return out
