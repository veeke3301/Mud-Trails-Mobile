"""Convert author's CC BY 4.0 'VAZ-2104 FREE' official Objaverse GLB into small synchronous game geometry.
Usage: python assets/convert-vaz2104.py downloaded-original.glb .  Uses numpy and Pillow.
Original source SHA expected below; no external fetch at build/runtime. Original archive not required to run the game.
"""
from pathlib import Path
import base64,struct,json,sys,hashlib,io
from PIL import Image
import numpy as np
source=Path(sys.argv[1]);dest=Path(sys.argv[2])/'assets/vaz2104-data.js'
s=source.read_bytes();assert hashlib.sha256(s).hexdigest()=='45525e64a67ffa049833aa4049a527a28e37e0798b80b5052cdc0fca0e3b37dd'
sz=struct.unpack_from('<I',s,12)[0];g=json.loads(s[20:20+sz]);buf=s[28+sz:];ex=g['asset']['extras'];assert ex['title']=='VAZ-2104 FREE' and 'CC-BY-4.0' in ex['license']
def enc(b):return base64.b64encode(b).decode('ascii')
def acc(i):
 a=g['accessors'][i];v=g['bufferViews'][a['bufferView']];dt={5126:'<f4',5123:'<u2',5125:'<u4',5121:'u1'}[a['componentType']];n={'VEC3':3,'VEC2':2,'VEC4':4,'SCALAR':1}[a['type']];return np.ndarray((a['count'],n),dtype=dt,buffer=buf,offset=v.get('byteOffset',0)+a.get('byteOffset',0),strides=(v.get('byteStride',np.dtype(dt).itemsize*n),np.dtype(dt).itemsize)).copy()
parts=[];images=[]
def walk(i,par):
 n=g['nodes'][i];m=par@np.array(n.get('matrix',np.eye(4).flatten())).reshape(4,4).T
 if 'mesh'in n:
  p=g['meshes'][n['mesh']]['primitives'][0];a=p['attributes'];v=acc(a['POSITION'])@m[:3,:3].T+m[:3,3];norm=acc(a['NORMAL'])@np.linalg.inv(m[:3,:3]);norm/=np.maximum(1e-15,np.linalg.norm(norm,axis=1))[:,None];ix=acc(p['indices']).reshape(-1,3).copy();# Correct winding if source parent contains mirror transforms.
  if np.linalg.det(m[:3,:3])<0:ix=ix[:,[0,2,1]]
  # World-space wheel references, wheelbase 2.424m. Keep authored geometry intact; centre its four separately named rims and tyres onto their axles.
  fac=2.424/(96.736+66.194);wh=v.mean(0);front=wh[2]>20;left=wh[0]>0;idx=(0 if front else 2)+(0 if left else 1);wc=np.array([47.959 if left else -47.03,19.29,96.736 if front else -66.194]);k=p['material'];role=['tire','cap','light' if n['mesh']==2 else 'window','body'][k];rot=np.array([-1,1,-1]);
  if k in (0,1):
   v=(v-wc)*rot*(.295/(41.372/2.)); # wheels local to animated pivots, nominal diameter .590 m
  else:
   v=(v-np.array([.4645,19.29,96.736]))*rot*np.array([fac*.971,fac,fac])+np.array([0,.295,-1.145]);idx=-1
  norm=norm*rot;uv=acc(a['TEXCOORD_0']);
  parts.append({'role':role,'wheel':idx,'name':n.get('name',''),'p':enc(np.rint(v*1.e4).astype('<i2').tobytes()),'n':enc(np.rint(np.clip(norm,-1,1)*127).astype('i1').tobytes()),'uv':enc(np.rint(np.clip(uv,0,1)*65535).astype('<u2').tobytes()),'i':enc(ix.astype('<u2').tobytes())})
 for c in n.get('children',[]):walk(c,m)
for i in g['scenes'][0]['nodes']:walk(i,np.eye(4))
for i,im0 in enumerate(g['images']):
 v=g['bufferViews'][im0['bufferView']];im=Image.open(io.BytesIO(buf[v['byteOffset']:v['byteOffset']+v['byteLength']])).convert('RGBA' if i==6 else 'RGB');dim=1024 if i==9 else 768 if i in (10,11) else 512 if i in (0,3,6) else 256;im.thumbnail((dim,dim),Image.Resampling.LANCZOS);f=io.BytesIO();im.save(f,'WEBP',quality=87 if i%3==0 else 85,method=4);images.append('data:image/webp;base64,'+enc(f.getvalue()))
obj={'credit':ex,'parts':parts,'maps':images};dest.write_text('// VAZ-2104 FREE, by sMoKi (Sketchfab/SevKa). CC BY 4.0. See VEHICLE-SOURCES.md.\nexport default '+json.dumps(obj,ensure_ascii=True,separators=(',',':'))+';\n');print('Verified CC BY metadata,',len(parts),'mesh parts,',sum(len(base64.b64decode(p['i']))//6 for p in parts),'triangles,',dest.stat().st_size,'bytes')
