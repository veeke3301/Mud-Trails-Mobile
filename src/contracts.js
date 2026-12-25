// Local mission props. No external meshes, textures, or hosted resources.
import {createTowPhysics} from './tow-physics.js';
export const jobList={
 cargo:{name:'Запчасти для пилорамы',tag:'01 · ЗАПАСНЫЕ ЧАСТИ',desc:'Забери ящик на делянке и доставь его на пилораму.',start:'logging',end:'mill'},
 logs:{name:'Лесовозный прицеп',tag:'02 · ПРИЦЕП',desc:'Подъедь к дышлу на делянке. Включи L. Подцепи прицеп с брёвнами и довези его на пилораму; на подъёме поможет трос.',start:'logging',end:'mill'},
 rescue:{name:'Машина в колее',tag:'03 · БУКСИРОВКА',desc:'Найди застрявший универсал у развилки, подай кормой к его передку и буксируй в гараж. В грязи помогут MT, L и дерево впереди.',start:'rescue',end:'garage'},
 swamp:{name:'Насос на болото',tag:'04 · БОЛОТНЫЙ КОРДОН',desc:'Загрузи помпу в гараже, пройди через Ольховый мост и выгрузи на заболоченной кромке.',start:'garage',end:'swamp'}
};
export const isTowJob=k=>k==='logs'||k==='rescue';
export function createContractProps(T,scene,terrain,vehicle,createVehicle){
 const mat=(c,r=.8,m=.0)=>new T.MeshStandardMaterial({color:c,roughness:r,metalness:m});
 const frame=mat(0x38433e,.68,.36),iron=mat(0x6b7270,.68,.48),wood=mat(0x876645),bark=mat(0x68523a),bark2=mat(0x806247),cut=mat(0xd4a171,.9),band=mat(0xc67e35,.69,.17),rubber=mat(0x252822),green=mat(0x456057,.61,.13),lens=mat(0x8f2c18,.5,.16);lens.emissive=new T.Color(0x632016);lens.emissiveIntensity=.3;
 function box(g,w,h,d,m,x=0,y=0,z=0){const a=new T.Mesh(new T.BoxGeometry(w,h,d),m);a.position.set(x,y,z);a.castShadow=true;a.receiveShadow=true;g.add(a);return a}
 function rod(g,A,B,r,m,segments=9){const from=new T.Vector3(...A),to=new T.Vector3(...B),line=to.clone().sub(from);const a=new T.Mesh(new T.CylinderGeometry(r,r,line.length(),segments),m);a.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),line.normalize());a.position.copy(from.add(to).multiplyScalar(.5));a.castShadow=true;a.receiveShadow=true;g.add(a);return a}
 const rack=new T.Group();rack.name='Экспедиционная корзина';vehicle.root.add(rack);rack.position.set(0,.84,.38);
 for(const x of [-.56,.56]){for(const z of [-.67,.67]){box(rack,.08,.13,.11,frame,x,.053,z);rod(rack,[x,.10,z],[x,.24,z],.024,iron)}for(const h of [.11,.24])rod(rack,[x,h,-.72],[x,h,.72],.022,iron)}
 for(const z of [-.70,-.42,-.14,.14,.42,.70])rod(rack,[-.57,.115,z],[.57,.115,z],.019,frame);for(const z of [-.72,.72])rod(rack,[-.56,.24,z],[.56,.24,z],.022,iron);
 const pump=new T.Group();pump.name='Насос и шланг';vehicle.root.add(pump);pump.position.set(0,.86,.35);
 box(pump,.67,.08,.55,frame,0,.04,0);box(pump,.40,.24,.37,green,-.07,.19,.01);box(pump,.15,.19,.21,iron,.21,.16,-.07);
 for(const z of [-.23,.23]){rod(pump,[-.3,.08,z],[-.25,.43,z],.022,frame);rod(pump,[.3,.08,z],[.25,.43,z],.022,frame);rod(pump,[-.25,.43,z],[.25,.43,z],.022,frame)}
 const tor=new T.Mesh(new T.TorusGeometry(.16,.037,7,18),rubber);tor.position.set(.01,.30,.04);tor.rotation.x=Math.PI*.5;pump.add(tor);
 let pin=null,sim=null,hauled=null,trailer=null,rescue=null,job=null;const roller=[];
 const cableG=new T.BufferGeometry(),pts=new Float32Array(13*3);cableG.setAttribute('position',new T.BufferAttribute(pts,3));const cable=new T.Line(cableG,new T.LineBasicMaterial({color:0xd4a773}));cable.visible=false;cable.frustumCulled=false;scene.add(cable);
 function makeTrailer(){
  const g=new T.Group();g.name='Двухколёсный лесовозный прицеп';box(g,1.37,.13,2.72,frame,0,.08,0);for(let i=0;i<8;i++)box(g,.16,.055,2.66,wood,(i-3.5)*.17,.17,0);
  for(const x of [-.66,.66]){for(const z of [-1.12,1.12]){rod(g,[x,.12,z],[x,.85,z],.035,iron);box(g,.14,.13,.055,lens,x,.12,1.37)}rod(g,[x,.07,-1.35],[0,-.09,-2.40],.047,frame)}
  for(const s of [-1,1]){const w=new T.Group();w.position.set(s*.79,-.17,.10);g.add(w);const tyre=new T.Mesh(new T.CylinderGeometry(.32,.32,.19,20),rubber);tyre.rotation.z=Math.PI*.5;w.add(tyre);const rim=new T.Mesh(new T.CylinderGeometry(.175,.175,.199,14),iron);rim.rotation.z=Math.PI*.5;w.add(rim);for(let k=0;k<5;k++){const dot=new T.Mesh(new T.BoxGeometry(.204,.03,.07),frame);const a=k*Math.PI*2/5;dot.position.y=Math.sin(a)*.105;dot.position.z=Math.cos(a)*.105;dot.rotation.x=-a;w.add(dot)}roller.push(w)}
  const logSeeds=[[-.46,.345,.112],[-.19,.345,.13],[.09,.345,.124],[.39,.345,.153],[-.33,.58,.132],[-.03,.56,.117],[.23,.58,.125]];
  for(let i=0;i<logSeeds.length;i++){const [x,y,r]=logSeeds[i],len=2.22+(i*37%9)*.06,off=(i%3-1)*.09;
   rod(g,[x,y,len*.5+off],[x,y,-len*.5+off],r,i%2?bark:bark2,10);
   for(const sign of [-1,1]){const z=sign*len*.5+off;const end=new T.Mesh(new T.CircleGeometry(r*.985,10),cut);end.position.set(x,y,z+sign*.001);end.rotation.y=sign<0?Math.PI:0;g.add(end);const crown=new T.Mesh(new T.TorusGeometry(r*.66,.006,4,10),bark);crown.position.set(x,y,z+sign*.003);g.add(crown)}
  }
  for(const z of [-.71,.78]){rod(g,[-.65,.29,z],[-.46,.68,z],.016,band);rod(g,[-.46,.68,z],[.34,.71,z],.016,band);rod(g,[.34,.71,z],[.65,.29,z],.016,band)}
  scene.add(g);return g;
 }
 function tune(t){rack.visible=t.rack==='expedition';pump.position.y=rack.visible?.980:.855;vehicle.setTuning?.(t)}
 function stop(){if(trailer)trailer.visible=false;if(rescue)rescue.root.visible=false;pump.visible=false;cable.visible=false;sim=null;hauled=null;pin=null;job=null}
 function start(k){stop();job=k;if(!isTowJob(k))return;const poi=terrain.pois.find(p=>p.id===jobList[k].start),dest=terrain.pois.find(p=>p.id===jobList[k].end);if(!poi||!dest)return;
  // Near the marked loading area, on a valid surface. Do not spawn a prop on top of a player.
  const hx=dest.x-poi.x,hz=dest.z-poi.z,yaw=Math.atan2(-hx,-hz);sim=createTowPhysics(terrain,{x:poi.x,z:poi.z,yaw},{kind:k==='logs'?'trailer':'car'});
  if(k==='logs'){if(!trailer)trailer=makeTrailer();hauled=trailer}else{if(!rescue){rescue=createVehicle(T,{npc:true,initialMud:.78});scene.add(rescue.root);rescue.setCockpit?.(false);rescue.setTuning?.({tires:'road',suspension:'stock',rack:'stock'})}hauled=rescue.root}
  hauled.visible=true;pull(0,{x:terrain.spawn.x,y:terrain.height(terrain.spawn.x,terrain.spawn.z)+.60,z:terrain.spawn.z,yaw:0,speed:0});}
 function pos(){return sim?.state||null}
 // Parked job vehicles are physical obstacles. Once coupled, the two-body solver owns contacts.
 const naturalContact=terrain.collide?.bind(terrain);
 terrain.collide=(x,z,r=1)=>{const base=naturalContact?.(x,z,r)||null,q=pos();if(!q||q.attached)return base;
   let best=base,depth=base?r+(base.r||0)-Math.hypot(x-base.x,z-base.z):0,rad=job==='logs'?.67:.75;
   const dx=-Math.sin(q.yaw),dz=-Math.cos(q.yaw);for(const offset of (job==='logs'?[-.75,0,.75]:[-.96,0,1.00])){
     const px=q.x+dx*offset,pz=q.z+dz*offset,v=r+rad-Math.hypot(x-px,z-pz);if(v>depth){depth=v;best={x:px,z:pz,r:rad,kind:'parked-vehicle'}}}return best;};
 function pull(dt,p){if(!sim||!hauled)return;sim.step(dt,p);const q=sim.state;
  hauled.position.set(q.x,q.y,q.z);hauled.rotation.set(q.pitch||0,q.yaw||0,-(q.roll||0),'YXZ');if(job==='logs')for(const w of roller)w.rotation.x=q.wheelSpin||0;else{
   const wheels=q.wheels?.length===4?q.wheels:[0,1,2,3].map((_,i)=>({spin:q.wheelSpin||0,steer:i<2?q.steer||0:0,compression:0}));
   rescue.update?.({...q,wheels,mud:.88,gear:0,brake:0,slip:0,speedKmh:Math.abs(q.speed||0)*3.6},dt);rescue.setLights?.(false)}
  cable.visible=!!q.attached;if(cable.visible){const sh=Math.sin(p.yaw),ch=Math.cos(p.yaw),fh=Math.sin(q.yaw),fc=Math.cos(q.yaw);
  const A=q.hitch||{x:p.x+sh*2.0,y:p.y-.15,z:p.z+ch*2.0},B=q.attachment||{x:q.x-fh*(job==='logs'?2.35:2.05),y:q.y-.08,z:q.z-fc*(job==='logs'?2.35:2.05)};const ay=Number.isFinite(A.y)?A.y:p.y-.15,by=Number.isFinite(B.y)?B.y:q.y-.08;
   for(let j=0;j<13;j++){const f=j/12,sag=(job==='logs'?.025:.09+.18*(1-Math.min(1,(q.tension||0)/800)))*4*f*(1-f),x=A.x+(B.x-A.x)*f,z=A.z+(B.z-A.z)*f;pts.set([x,Math.max(terrain.height(x,z)+.075,ay+(by-ay)*f-sag),z],j*3)}cableG.attributes.position.needsUpdate=true}
 }
 return {start,stop,pull,tune,pos,get job(){return job},attach:p=>sim?.attach(p)===true,detach:()=>sim?.detach(),pump(v){pump.visible=!!v},getActor:()=>hauled};
}
