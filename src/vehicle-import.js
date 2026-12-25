/** Runtime rig for sMoKi's CC BY 4.0 VAZ-2104 FREE. See assets/VEHICLE-SOURCES.md. */
import source from '../assets/vaz2104-data.js';
const caches=new WeakMap();
function library(T){if(caches.has(T))return caches.get(T);let geos=[];
  const bytes=s=>{const raw=atob(s),a=new Uint8Array(raw.length);for(let i=0;i<a.length;i++)a[i]=raw.charCodeAt(i);return a.buffer};
  for(const p of source.parts){const g=new T.BufferGeometry(),s=new Int16Array(bytes(p.p)),pos=new Float32Array(s.length);for(let i=0;i<s.length;i++)pos[i]=s[i]*.0001;
    g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.Int8BufferAttribute(new Int8Array(bytes(p.n)),3,true));g.setAttribute('uv',new T.Uint16BufferAttribute(new Uint16Array(bytes(p.uv)),2,true));g.setIndex(new T.Uint16BufferAttribute(new Uint16Array(bytes(p.i)),1));g.computeBoundingSphere();g.userData.sharedWagon=true;geos.push({g,role:p.role,wheel:p.wheel,name:p.name});}
  const textures=[];let loader=(typeof document!=='undefined')?new T.TextureLoader():null;
  function tex(i){if(!loader)return null;if(!textures[i]){const t=loader.load(source.maps[i]);t.flipY=false;t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=i%3===0?T.SRGBColorSpace:T.NoColorSpace;t.name='sMoKi / '+i;textures[i]=t;}return textures[i]}
  const cache={geos,tex,textures};caches.set(T,cache);return cache;
}
export function makeImportedWagon(T,body,wheels,dirt,options={}){
  const {geos,tex}=library(T);const mats={};
  const base=(name,i,more={})=>{const m=new T.MeshStandardMaterial({color:0xffffff,roughness:.88,metalness:.72,map:tex(i),metalnessMap:tex(i+1),roughnessMap:tex(i+1),...more});if(!options.npc&&i!==6){m.normalMap=tex(i+2);m.normalScale.set(.65,.65)}m.name='Imported / '+name;return m};
  mats.body=base('paint, trim and lamps',9,{side:T.FrontSide,roughness:.88,metalness:.53});mats.tire=base('tyres and steel rims',0,{roughness:.97,metalness:.62});mats.cap=base('decorative hubcaps',3,{roughness:.86,metalness:.57});
  mats.window=new T.MeshStandardMaterial({name:'Slightly reflective cabin glass',color:0x688d93,transparent:true,opacity:.24,depthWrite:false,roughness:.12,metalness:.14,side:T.DoubleSide});
  mats.light=base('authored headlamp lenses',6,{emissive:0xffe1ae,emissiveIntensity:.16,roughness:.37,metalness:.22,side:T.DoubleSide});
  const power={value:new T.Vector3()}; // x=headlamp y=brake z=reverse
  dirt(mats.body);dirt(mats.tire,true);dirt(mats.cap,true);
  const prev=mats.body.onBeforeCompile.bind(mats.body);mats.body.onBeforeCompile=sh=>{
    prev(sh);sh.uniforms.wagonLampPower=power;
    sh.fragmentShader=sh.fragmentShader.replace('uniform float uWagonMud;','uniform float uWagonMud; uniform vec3 wagonLampPower;').replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      if(vWagonLocal.z>1.75&&abs(vWagonLocal.x)>.56&&vWagonLocal.y>.43&&vWagonLocal.y<.92){
        float tailLamp=smoothstep(.050,.24,diffuseColor.r-max(diffuseColor.g,diffuseColor.b)*1.55);
        totalEmissiveRadiance+=vec3(1.,.037,.013)*tailLamp*(.05*wagonLampPower.x+1.22*wagonLampPower.y);
      }`).replace('#include <opaque_fragment>',`// Subtle sky reflection follows the actual incoming light, not self-luminous paint.
      float rimCoat=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
      float filmWeight=1.-.8*uWagonMud*(1.-smoothstep(.38,.81,vWagonLocal.y));
      outgoingLight+=rimCoat*filmWeight*vec3(.070,.081,.084)*min(1.2,.12+length(reflectedLight.indirectDiffuse)+.38*length(reflectedLight.directDiffuse));
      #include <opaque_fragment>`);
  };mats.body.customProgramCacheKey=()=> 'author2104_paint_v02f';
  const bodyMeshes=[],capMeshes=[];let windows;
  for(const {g,role,wheel,name} of geos){const o=new T.Mesh(g,mats[role]);o.name='sMoKi: '+name;o.castShadow=role!=='window'&&role!=='light';o.receiveShadow=true;
    if(role==='window'){windows=o;o.renderOrder=3}if(role==='cap')capMeshes.push(o);
    if(wheel>=0)wheels[wheel].rot.add(o);else {body.add(o);bodyMeshes.push(o)} }
  // Additional AT / mud chevrons are real geometry following each imported wheel.
  const lugs=new T.MeshStandardMaterial({color:0x37352d,roughness:.96}),lugSets=[];
  for(let kind=0;kind<2;kind++){
    const count=kind?19:28,box=new T.BoxGeometry(1,1,1),pos=[],norm=[],pt=new T.Vector3(),nn=new T.Vector3();
    for(let j=0;j<count;j++)for(const side of [-1,1]){const a=2*Math.PI*(j+(side>0?.22:0))/count,ori=new T.Quaternion().setFromEuler(new T.Euler(-a,0,0)).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),side*(kind?.55:.34))),m=new T.Matrix4().compose(new T.Vector3(side*(kind?.042:.040),.292*Math.sin(a),.292*Math.cos(a)),ori,new T.Vector3(kind?.118:.102,kind?.027:.018,kind?.025:.014));const nm=new T.Matrix3().getNormalMatrix(m);for(let i=0;i<box.index.count;i++){const k=box.index.getX(i);pt.fromBufferAttribute(box.attributes.position,k).applyMatrix4(m);nn.fromBufferAttribute(box.attributes.normal,k).applyMatrix3(nm).normalize();pos.push(pt.x,pt.y,pt.z);norm.push(nn.x,nn.y,nn.z)}}
    box.dispose();const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(norm,3));g.computeBoundingSphere();const seq=[];for(const w of wheels){const o=new T.Mesh(g,lugs);o.name=kind?'M/T self-clearing tread':'A/T siped tread';o.visible=false;o.receiveShadow=true;w.rot.add(o);seq.push(o)}lugSets.push(seq);
  }
  return {source:source.credit,bodyMeshes,window:windows,capMeshes,setTires(type){for(let i=0;i<2;i++)for(const o of lugSets[i])o.visible=type===(i?'mud':'at');for(const o of capMeshes)o.visible=true;mats.cap.color.set(type==='mud'?0xa3a299:type==='at'?0xd8d7cc:0xffffff);mats.cap.roughness=type==='mud'?.96:.86;},setLights(on,br,rev){power.value.set(on?1:0,br?1:0,rev?1:0);mats.light.emissiveIntensity=on?.49:.035;},dispose(){for(const m of Object.values(mats))m.dispose();lugs.dispose()}};
}
