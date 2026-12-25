/* Original bounded deformable terrain field, Y-up. Values are signed metres; four-wheel
   contact pressure removes soil near the tread and deposits some in narrow side berms.
   Surface depth influences actual support height; not merely a texture trail. */
const CELL=.125, INV=1/CELL, T=24, TILE=CELL*T, CMAX=.220, BMAX=.045;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), finite=(x,v=0)=>Number.isFinite(x)?x:v;
const key=(x,z)=>x*65536+z;
const CHARS='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function encode(bytes){let out='';for(let i=0;i<bytes.length;i+=3){const a=bytes[i],b=bytes[i+1]||0,c=bytes[i+2]||0;out+=CHARS[a>>2]+CHARS[((a&3)<<4)|(b>>4)]+(i+1<bytes.length?CHARS[((b&15)<<2)|(c>>6)]:'=')+(i+2<bytes.length?CHARS[c&63]:'=');}return out;}
function decode(s,n){if(typeof s!=='string'||s.length!==4*Math.ceil(n/3)||!/^[A-Za-z0-9+/]+={0,2}$/.test(s))return null;const a=new Uint8Array(n);for(let j=0,i=0;j<s.length;j+=4){const p=CHARS.indexOf(s[j]),q=CHARS.indexOf(s[j+1]),r=CHARS.indexOf(s[j+2]),t=CHARS.indexOf(s[j+3]);a[i++]=(p<<2)|(q>>4);if(i<n)a[i++]=((q&15)<<4)|(r>>2);if(i<n)a[i++]=((r&3)<<6)|t;}return a;}
export function createMudField(options={}){
 const maxTiles=clamp(Math.trunc(finite(options.maxTiles,1024)),8,4096),tiles=new Map(),history=[];
 let rev=0,epoch=0,active=false,dirty=null,cut=0,stamps=0,evicted=0;
 function mark(x0,z0,x1,z1){if(!dirty)dirty={minX:x0,minZ:z0,maxX:x1,maxZ:z1};else{dirty.minX=Math.min(dirty.minX,x0);dirty.minZ=Math.min(dirty.minZ,z0);dirty.maxX=Math.max(dirty.maxX,x1);dirty.maxZ=Math.max(dirty.maxZ,z1);}}
 function begin(){if(!active){active=true;epoch++;dirty=null;}}
 function end(){if(!active)return;active=false;if(!dirty)return;history.push({rev:++rev,box:dirty});if(history.length>96)history.shift();dirty=null;}
 function clear(){tiles.clear();cut=0;stamps=0;evicted=0;active=false;dirty=null;history.length=0;history.push({rev:++rev,box:null});}
 function tile(tx,tz,write=false){const k=key(tx,tz);let t=tiles.get(k);if(write&&!t){if(tiles.size>=maxTiles){const first=tiles.keys().next().value,old=tiles.get(first);tiles.delete(first);evicted++;mark(old.tx*TILE-CELL,old.tz*TILE-CELL,(old.tx+1)*TILE+CELL,(old.tz+1)*TILE+CELL);}t={tx,tz,a:new Float32Array(T*T),epoch:-1};tiles.set(k,t);}if(write&&t.epoch!==epoch){t.epoch=epoch;tiles.delete(k);tiles.set(k,t);}return t;}
 function at(ix,iz){const tx=Math.floor(ix/T),tz=Math.floor(iz/T),t=tile(tx,tz);return t?t.a[(iz-tz*T)*T+ix-tx*T]:0;}
 function offset(x,z){if(!tiles.size||!Number.isFinite(x+z))return 0;const fx=x*INV,fz=z*INV,ix=Math.floor(fx),iz=Math.floor(fz),u=fx-ix,v=fz-iz,tx=Math.floor(ix/T),tz=Math.floor(iz/T),lx=ix-tx*T,lz=iz-tz*T;let a,b,c,d;
  if(lx<T-1&&lz<T-1){const q=tile(tx,tz);if(!q)return 0;const i=lz*T+lx,y=q.a;a=y[i];b=y[i+1];c=y[i+T];d=y[i+T+1];}else{a=at(ix,iz);b=at(ix+1,iz);c=at(ix,iz+1);d=at(ix+1,iz+1);}return (a+(b-a)*u)*(1-v)+(c+(d-c)*u)*v;}
 function footprint(x,z,cs,sn,amount,settling,soil,width){
  const r=.43,w=width*.5,cap=.016+(.204*soil**1.15),loX=Math.floor((x-r)*INV),hiX=Math.ceil((x+r)*INV),loZ=Math.floor((z-r)*INV),hiZ=Math.ceil((z+r)*INV);let changed=false;
  for(let j=loZ;j<=hiZ;j++){const dz=j*CELL-z;for(let i=loX;i<=hiX;i++){const dx=i*CELL-x,l=Math.abs(dx*cs-dz*sn),lon=Math.abs(dx*sn+dz*cs);if(l>.35||lon>.37)continue;
   const long=Math.max(0,1-(lon/.37)**2),core=Math.max(0,1-(l/(w+.082))**2),ridge=Math.max(0,1-Math.abs(l-(w+.122))/.090);if(!core&&!ridge)continue;
   const tx=Math.floor(i/T),tz=Math.floor(j/T),t=tile(tx,tz,true),idx=(j-tz*T)*T+i-tx*T,old=t.a[idx];let next=old;
   if(core){const depth=Math.max(0,-old);const excess=amount*(1-Math.min(1,depth/cap))**1.5+settling*Math.max(0,.007+.012*soil-depth);next-=long*core*excess;}
   else if(ridge)next+=ridge*long*(amount*.25+settling*.0015)*Math.max(0,1-old/BMAX);
   next=clamp(next,Math.min(old,-cap),BMAX);if(Math.abs(next-old)>1e-7){t.a[idx]=next;cut=Math.max(cut,-next);changed=true;}
  }}if(changed)mark(x-r-CELL,z-r-CELL,x+r+CELL,z+r+CELL);return changed;
 }
 function stamp(w){
  if(!w||!Number.isFinite(w.x+w.z)||Math.abs(w.x)>4096||Math.abs(w.z)>4096||w.bridge||finite(w.load)<40)return false;
  const soil=clamp(finite(w.soil),0,1);if(soil<.105)return false;
  const dt=clamp(finite(w.dt,.083),0,.24),lastX=finite(w.prevX,w.x),lastZ=finite(w.prevZ,w.z),dx=w.x-lastX,dz=w.z-lastZ;
  let dist=Math.hypot(dx,dz);if(dist>10)return false;const count=Math.max(1,Math.ceil(dist/.15)),load=clamp(w.load/2600,.12,1.7),slip=clamp(finite(w.slip),0,1),water=clamp(finite(w.water)*1.9,0,1),yaw=finite(w.yaw),width=clamp(finite(w.width,.20),.15,.32);
  const weight=load*.55+.45,pass=(.007+.053*soil*soil)*weight,spinning=(.025+.125*soil+.022*water)*slip*soil*weight;
  const amount=(dist/.50*pass+spinning*dt)/count,settle=dt*.32*weight/count,cs=Math.cos(yaw),sn=Math.sin(yaw),standalone=!active;
  if(standalone)begin();let changed=false;for(let k=1;k<=count;k++){const t=k/count;changed=footprint(lastX+dx*t,lastZ+dz*t,cs,sn,amount,settle,soil,width)||changed;}stamps++;if(standalone)end();return changed;
 }
 function visitChanged(since,callback){if(since===rev)return true;if(!Number.isInteger(since)||since<0||since>rev||!history.length||since<history[0].rev-1)return false;
  for(const h of history){if(h.rev>since){if(!h.box)return false;callback(h.box);}}return true;}
 function snapshot(limit=128){limit=clamp(Math.floor(finite(limit,128)),1,Math.min(256,maxTiles));const rec=[];
  for(const t of [...tiles.values()].slice(-limit)){const bytes=new Uint8Array(T*T);let used=false;for(let i=0;i<bytes.length;i++){// 2 mm signed steps, quantized only on save.
    const q=Math.round(clamp(t.a[i],-CMAX,BMAX)*500);bytes[i]=q&255;used||=q!==0;}if(used)rec.push([t.tx,t.tz,encode(bytes)]);}return {v:1,cell:CELL,stride:T,tiles:rec};}
 function restore(data){if(!data||data.v!==1||data.cell!==CELL||data.stride!==T||!Array.isArray(data.tiles)||data.tiles.length>256)return false;
  const parsed=[];for(const row of data.tiles){if(!Array.isArray(row)||row.length!==3||!Number.isInteger(row[0])||!Number.isInteger(row[1])||Math.abs(row[0])>1366||Math.abs(row[1])>1366)return false;const bytes=decode(row[2],T*T);if(!bytes)return false;parsed.push([row[0],row[1],bytes]);}
  clear();begin();for(const [tx,tz,bytes] of parsed){const t=tile(tx,tz,true);for(let i=0;i<bytes.length;i++){const q=bytes[i]>=128?bytes[i]-256:bytes[i];t.a[i]=clamp(q/500,-CMAX,BMAX);cut=Math.max(cut,-t.a[i]);}mark(tx*TILE-CELL,tz*TILE-CELL,(tx+1)*TILE+CELL,(tz+1)*TILE+CELL);}end();return true;}
 return {cell:CELL,maxDepth:CMAX,maxBerm:BMAX,get revision(){return rev},begin,end,stamp,depth:(x,z)=>Math.max(0,-offset(x,z)),offset,clear,visitChanged,snapshot,restore,stats:()=>({revision:rev,tiles:tiles.size,tileCap:maxTiles,bytes:tiles.size*T*T*4,peakDepth:cut,stamps,evicted})};
}
