import * as T from 'three';
import {createTerrain} from './terrain.js';
import {createPhysics} from './physics.js';
import {createVehicle} from './vehicle.js';
import {createNavigation} from './navigation.js';
import {createDriveFX,createFoley} from './drive-fx.js';
import {createWeather} from './weather.js';
import {createContractProps,jobList,isTowJob} from './contracts.js';

const $=id=>document.getElementById(id), clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),tau=Math.PI*2,lerp=T.MathUtils.lerp;
const icons={lamp:'M4 8q5-4 9-2v12q-4 2-9-2z M16 7l5-2m-5 6 5-1m-5 5 5 1m-5 3 5 2',mountain:'M2 18l7-12 4 6 3-5 6 11z M6 13l3 1 2-4',crate:'M3 7l9-4 9 4v11l-9 4-9-4z M3 7l9 4 9-4 M12 11v11 M8 5l9 4v4',route:'M5 16a3 3 0 1 0 0 6 3 3 0 0 0 0-6z M17 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6z M5 16v-3a3 3 0 0 1 3-3h3 M18 10v2a3 3 0 0 1-3 3h-3',arrow:'M3 12h17 M14 5l7 7-7 7',sliders:'M3 6h5m5 0h8M3 12h9m5 0h4M3 18h2m5 0h11 M8 3v6m5 0v6M6 15v6',info:'M12 3a9 9 0 1 0 .01 18A9 9 0 0 0 12 3 M12 11v6m0-10v.1',pause:'M7 5h3v14H7z M14 5h3v14h-3z',pin:'M12 22s7-8 7-13a7 7 0 1 0-14 0c0 5 7 13 7 13z M12 7a2 2 0 1 0 .01 4A2 2 0 0 0 12 7',camera:'M3 8h4l2-3h6l2 3h4v11H3z M12 10a3.3 3.3 0 1 0 .01 6.6A3.3 3.3 0 0 0 12 10',chevL:'M15 4l-8 8 8 8',chevR:'M9 4l8 8-8 8',gear:'M5 5v12m7-12v14m7-14v8M5 12h14 M4 4h2m5 0h2m5 0h2',reverse:'M7 8H3l4-5 M3 8h11a6 6 0 0 1 0 12h-4',winch:'M3 7h12v8H3z M6 7v8m3-8v8m3-8v8m4-4h2v6a2 2 0 0 0 4 0v-2',park:'M5 4a10 10 0 0 0 0 16m14-16a10 10 0 0 1 0 16 M9 17V7h3a3 3 0 0 1 0 6H9',brake:'M4 6h16v12H4z M8 9v6m4-6v6m4-6v6',gas:'M8 3h8l2 17H6z M10 7v8m3-8v8',close:'M5 5l14 14M19 5L5 19',play:'M7 4l13 8-13 8z',map:'M3 5l6-2 6 3 6-2v15l-6 2-6-3-6 2z M9 3v15m6-12v15'};
for(const i of document.querySelectorAll('[data-i]'))i.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+(icons[i.dataset.i]||icons.info)+'"/></svg>';
const prefsKey='mudtrails.mobile.settings.1', statsKey='mudtrails.mobile.logbook.1';
function read(k,d){try{return {...d,...JSON.parse(localStorage.getItem(k)||'{}')}}catch{return {...d}}}
function write(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}
const options=read(prefsKey,{quality:'balanced',time:'evening',weather:'dynamic',headlights:'auto',sound:true,sensitivity:100});
if(!['low','balanced','high','ultra'].includes(options.quality))options.quality='balanced';
if(!['day','evening','cycle','night'].includes(options.time))options.time='evening';
if(!['dynamic','clear','rain','fog'].includes(options.weather))options.weather='dynamic';
if(!['auto','on','off'].includes(options.headlights))options.headlights='auto';
const garageKey='mudtrails.mobile.garage.2',rutKey='mudtrails.mobile.ground.2';
const tuning=read(garageKey,{tires:'road',suspension:'stock',rack:'stock'});if(!['road','at','mud'].includes(tuning.tires))tuning.tires='road';if(!['stock','raised'].includes(tuning.suspension))tuning.suspension='stock';if(!['stock','expedition'].includes(tuning.rack))tuning.rack='stock';
let weatherFX,props,garageOrigin='menu',lastRutSave=-1e5;
options.sensitivity=clamp(+options.sensitivity||100,55,135);
const stats=read(statsKey,{completed:0,totalMeters:0});stats.completed=Math.max(0,Math.floor(+stats.completed||0));stats.totalMeters=Math.max(0,+stats.totalMeters||0);
const quality={low:{pr:1,aa:0,shadow:0,fol:'low'},balanced:{pr:1.15,aa:0,shadow:768,fol:'balanced'},high:{pr:1.55,aa:0,shadow:1024,fol:'high'},ultra:{pr:2,aa:0,shadow:1536,fol:'high'}};
const cams=['chase','near','cockpit'];let phase='boot',mode='free',sheetOrigin='menu',mapOrigin='drive',cameraName='chase',camN=0,elf=false,manualOrbit=0,manualPitch=0,orbRelease=0;
let mission,target=null,nav,terrain,phys,vehicle,scene,renderer,camera,hemi,sun,sky,contact,loadBox,marker,fx,foley;
let frame=0,worldClock=0,last=0,pickDist=Infinity,lookFrame=0,lastMini=-1,lastHud=-1,steer=0,reverse=false,low=false,noticeUntil=0,recovered=0,anchor=null,hasTrack=false;
let inputs={steer:0,throttle:0,brake:0,reverse:false,handbrake:false,winch:false,gear:'high'};
const active=new Map(),keys=new Set(),sceneTarget=new T.Vector3(),cameraAim=new T.Vector3(),want=new T.Vector3(),at=new T.Vector3(),lastPos=new T.Vector3(),sunVec=new T.Vector3(),menuAt=new T.Vector3();
function announce(s,sec=2.6){$('toast').textContent=s;$('toast').classList.add('show');noticeUntil=performance.now()+sec*1000}
const act=v=>[...active.values()].includes(v);
function clear(){keys.clear();active.clear();document.querySelectorAll('.held').forEach(b=>b.classList.remove('held'));steer=0;inputs={steer:0,throttle:0,brake:0,reverse,gear:low?'low':'high',handbrake:false,winch:false};anchor=null}
function saveRuts(force=false){if(!terrain?.mudField?.snapshot||(!force&&performance.now()-lastRutSave<18000))return;try{const data=terrain.mudField.snapshot(24);if(data){localStorage.setItem(rutKey,JSON.stringify(data));lastRutSave=performance.now()}}catch{}}
function setPhase(p){const before=phase;phase=p;if(before==='drive'&&p!=='drive')saveRuts();document.body.classList.toggle('garage-active',p==='garage');$('boot').hidden=!['boot','error'].includes(p);$('hud').hidden=p!=='drive';$('menu').hidden=p!=='menu';$('overlay').hidden=!['pause','settings','help','map','garage','contracts'].includes(p);
 for(const [id,q] of [['pausePane','pause'],['settingsPane','settings'],['helpPane','help'],['mapPane','map'],['garagePane','garage'],['contractsPane','contracts']])$(id).hidden=q!==p;
 $('overlay').querySelector('.sheet').classList.toggle('map-sheet',p==='map');$('sheetTitle').textContent={pause:'Бортовая пауза',settings:'Настройки',map:'Карта участка',help:'Памятка водителя',garage:'Лесной гараж',contracts:'Бюро заказов'}[p]||'';
 if(p!=='drive')clear();foley?.live(p==='drive'&&!document.hidden);last=performance.now();
 if(p==='drive'){$('toast').classList.remove('show');}
 if(p==='garage')syncGarage();
 if(p==='pause'){$('dropTow').hidden=!props?.pos()?.attached;const atHome=atGarage();$('pauseGarage').textContent=atHome?'Гараж':'Гараж · на базе';$('pauseGarage').disabled=!atHome;$('pauseRuns').textContent=String(stats.completed);$('pauseDistance').textContent=distance(phys?.state?.distance||0)}
 if(p==='map')refreshMap();if(p==='settings'){syncSettings();}
}
function distance(m){return m>=995?(m/1000).toFixed(1).replace('.',',')+' км':Math.max(0,Math.round(m))+' м'}
function errorMessage(err){console.error(err);phase='error';$('boot').hidden=false;$('menu').hidden=$('overlay').hidden=$('hud').hidden=true;$('bootText').textContent='Не удалось запустить 3D. Открой файл в браузере с WebGL 2 или включи аппаратное ускорение. '+String(err?.message||'');$('boot').querySelector('.loadbar').hidden=true}
function buildSky(){
 const mat=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,uniforms:{sunDir:{value:new T.Vector3()},day:{value:0},night:{value:0},storm:{value:0},skyTime:{value:0}},vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`
 varying vec3 d;uniform vec3 sunDir;uniform float day,night,storm,skyTime;
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
 void main(){vec3 n=normalize(d);float h=max(0.,n.y);vec3 top=mix(vec3(.20,.38,.46),vec3(.21,.38,.48),day);vec3 horizon=mix(vec3(.82,.66,.43),vec3(.68,.78,.77),day);
 vec3 c=mix(horizon,top,pow(h,.48));float sg=max(0.,dot(n,sunDir)); c+=mix(vec3(.46,.24,.075),vec3(.24,.22,.16),day)*pow(sg,12.);
 vec2 p=n.xz/max(.15,n.y+.19)*3.8+vec2(skyTime*.006,-skyTime*.0025);float cl=smoothstep(.51,.75,.57*noise(p)+.28*noise(p*2.31)+.15*noise(p*5.7));c=mix(c,vec3(.77,.75,.66),cl*(.17+.32*day)*smoothstep(.015,.22,h));
 c=mix(c,mix(vec3(.35,.405,.414),vec3(.18,.215,.233),cl),storm*.76);
 vec3 nightSky=mix(vec3(.040,.063,.094),vec3(.009,.017,.038),pow(h,.52));
 float star=pow(max(0.,hash(floor(vec2(atan(n.z,n.x),asin(clamp(n.y,-1.,1.)))*470.))),220.)*smoothstep(.09,.45,h)*(1.-cl)*(1.-storm);
 c=mix(c,nightSky+vec3(.18,.20,.22)*star,night);
 c+=mix(vec3(1.5,1.19,.72),vec3(.60,.72,.88),night)*smoothstep(.9983,.99935,sg)*(1.-.82*storm);gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`});
 const shell=new T.Mesh(new T.SphereGeometry(840,32,16),mat);shell.frustumCulled=false;shell.renderOrder=-50;scene.add(shell);return shell;
}
function setupSun(){if(weatherFX)weatherFX.update(options,worldClock,0,phys?.state,true);else sunVec.set(-.65,.55,-.4).normalize();}
function atGarage(){const g=terrain?.spawn,p=phys?.state;return !!g&&!!p&&Math.hypot(p.x-g.x,p.z-g.z)<19&&Math.abs(p.speed)<1.2;}
function winchRange(){return tuning.rack==='expedition'?30:26}
function selectAnchor(){
 const s=phys.state,r=winchRange(),fx=-Math.sin(s.yaw),fz=-Math.cos(s.yaw);let best=null,score=Infinity;
 for(const a of terrain.anchors||[]){const dx=a.x-s.x,dz=a.z-s.z,d2=dx*dx+dz*dz;if(d2>r*r||d2<2.15*2.15)continue;const d=Math.sqrt(d2),dot=(dx*fx+dz*fz)/d,cost=.33*d+(1-dot)*17+(dot<-.02?16:0);
 if(cost<score){score=cost;best=a}}
 return best||terrain.nearestAnchor?.(s.x,s.z,r)||null;
}
function saveTune(){const before=phys?.state?.rideLift||0;props?.tune(tuning);phys?.setUpgrades?.({tires:tuning.tires==='mud'?3:tuning.tires==='at'?1:0,suspension:tuning.suspension==='raised'?2:0,winch:tuning.rack==='expedition'?1:0,engine:0});
 if(phys?.state&&Number.isFinite(phys.state.y))phys.state.y+=(phys.state.rideLift||0)-before;
 if(loadBox)loadBox.position.y=tuning.rack==='expedition'?.967:.84;write(garageKey,tuning);}
function syncGarage(){$('tireSelect').value=tuning.tires;$('suspensionSelect').value=tuning.suspension;$('rackSelect').value=tuning.rack;
 $('garageRead').textContent=({road:'Шоссейные: тихий ход, меньше тяги в вязкой грязи.',at:'AT: сбалансированное сцепление на лесной дороге.',mud:'MT: глубокий протектор, больше тяги на раскисшем грунте.'})[tuning.tires]+(tuning.suspension==='raised'?' Подвеска поднята.':' Штатная высота.')+(tuning.rack==='expedition'?' Корзина и усиленная лебёдка установлены.':'');}
function openGarage(){if(phase!=='menu'&&!(phase==='pause'&&atGarage()))return;garageOrigin=phase;setPhase('garage');hasTrack=false;}
function cycleLights(){const a=['auto','on','off'];options.headlights=a[(a.indexOf(options.headlights)+1)%3];write(prefsKey,options);setupSun();refreshHud();announce('Фары: '+({auto:'авто',on:'включены',off:'выключены'})[options.headlights],1.4);}
function syncSettings(){$('qualitySelect').value=options.quality;$('timeSelect').value=options.time;$('weatherSelect').value=options.weather;$('headlightSelect').value=options.headlights;$('audioCheck').checked=!!options.sound;$('sensitivity').value=options.sensitivity}
function resize(){if(!renderer)return;const w=Math.max(1,innerWidth),h=Math.max(1,innerHeight),q=quality[options.quality];const scale=Math.min(devicePixelRatio||1,q.pr,1840/Math.max(w,h));renderer.setPixelRatio(Math.max(.4,scale));renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();if(phase==='map')refreshMap()}
function setGraphics(){const q=quality[options.quality];renderer.shadowMap.enabled=q.shadow>0;sun.castShadow=q.shadow>0;if(q.shadow&&sun.shadow.mapSize.width!==q.shadow){sun.shadow.map?.dispose();sun.shadow.map=null;sun.shadow.mapSize.set(q.shadow,q.shadow)}
 if(terrain?.setQuality)terrain.setQuality(q.fol);resize();setupSun();write(prefsKey,options)}
function setCamera(n,popup=true){camN=(n+cams.length)%cams.length;cameraName=cams[camN];vehicle?.setCockpit?.(camN===2);if(loadBox)loadBox.visible=!!mission?.hasCargo&&mission?.job==='cargo';manualOrbit=manualPitch=0;orbRelease=0;hasTrack=false;
 if(popup)announce(['Камера: от третьего лица','Камера: ближе к машине','Камера: из салона'][camN],1.4)}
function newMission(job='cargo'){return {job,stage:'pickup',completed:stats.completed,hasCargo:false,attached:false,towDistance:0,bridgePassed:false}}
function poi(id){return terrain.pois.find(p=>p.id===id)||null}
function propWaypoint(){const q=props?.pos();if(!q)return null;return {id:'tow-'+mission.job+'-'+Math.round(q.x/5)+'-'+Math.round(q.z/5),name:mission.job==='logs'?'Лесовозный прицеп':'Застрявший универсал',x:q.x,z:q.z,kind:'job'}}
function newDrive(m,job='cargo'){mode=m;job=jobList[job]?job:'cargo';mission=newMission(job);low=false;reverse=false;recovered=0;anchor=null;phys.reset(terrain.spawn);saveTune();fx.reset();props.start(m==='cargo'?job:null);setCamera(0,false);lastMini=lastHud=-1;lastPos.set(phys.state.x,phys.state.y,phys.state.z);
 target=m==='cargo'?(isTowJob(job)?propWaypoint():poi(jobList[job].start)):poi('tower');nav.setTow(false);nav.route(phys.state,target);updateMarkers();setPhase('drive');refreshHud();announce(m==='cargo'?jobList[job].desc:'Свободный заезд. Выбери ориентир на карте.',4)}

function switchDirection(){if(phase!=='drive')return;if(Math.abs(phys.state.speed)>1.7){announce('Сначала притормози',1.5);return}reverse=!reverse;refreshHud();announce(reverse?'Включён задний ход':'Движение вперёд',1.4)}
function switchRange(){if(phase!=='drive')return;low=!low;refreshHud();announce(low?'Тяговый режим: первая передача':'Обычный режим: автоматическое переключение',1.8)}
function interact(){if(phase!=='drive'||mode!=='cargo'||!target||mission.stage==='done')return;const s=phys.state,k=mission.job,q=props.pos();pickDist=Math.hypot(s.x-target.x,s.z-target.z);if(pickDist>12){announce('Подъедь ближе к метке');return}if(Math.abs(s.speed)>=1.8){announce('Сначала остановись');return}
 if(mission.stage==='via'){if(pickDist<=12){mission.bridgePassed=true;mission.stage='deliver';target=poi('swamp');announce('Мост пройден. Впереди болотный кордон.',3)}}
 else if(mission.stage==='pickup'){
  if(isTowJob(k)){if(q&&Math.cos((s.yaw||0)-q.yaw)<-.27){announce('Сначала развернись носом '+(k==='logs'?'к пилораме':'к гаражу')+' и подай назад к сцепке.',4);return}if(!q||!props.attach(s)){announce('Остановись и подай задним бампером ближе к передней сцепке.',3);return}mission.attached=true;mission.towStart=q.travelled||0;mission.hasCargo=k==='logs';mission.stage='deliver';target=poi(jobList[k].end);nav.setTow(true,s,target);announce(k==='logs'?'Прицеп сцеплен. Бревна нужно довезти на пилораму.':'Трос натянут. Довези вторую машину в гараж.',3.6);}
  else {mission.hasCargo=true;mission.stage=k==='swamp'?'via':'deliver';target=poi(k==='swamp'?'bridge':jobList[k].end);announce(k==='swamp'?'Насос закреплён. Следуй к Ольховому мосту.':'Ящик закреплён. Теперь на пилораму!',3.7)}
 }else{
  if(isTowJob(k)){const dist=q?Math.hypot(q.x-target.x,q.z-target.z):Infinity;if(!q?.attached||dist>19||mission.towDistance<15){announce('Заведи буксируемый груз целиком в зону (до 19 м).');return}props.detach();nav.setTow(false);}
  if(k==='swamp'&&!mission.bridgePassed){announce('Сначала отметься у Ольхового моста.');return}
  mission.stage='done';mission.hasCargo=false;mission.attached=false;target=null;stats.completed++;stats.jobs={...(stats.jobs||{}),[k]:Math.max(0,+(stats.jobs?.[k]||0))+1};mission.completed=stats.completed;write(statsKey,stats);announce('Контракт выполнен: '+jobList[k].name+'!',4.5)}
 nav.route(s,target);updateMarkers();refreshHud();
}
function detachTow(silent=false){if(!props?.pos()?.attached)return false;props.detach();nav.setTow(false);mission.stage='pickup';mission.attached=false;mission.hasCargo=false;target=propWaypoint();nav.route(phys.state,target);updateMarkers();if(!silent)announce('Сцепка снята. Груз остался здесь.');return true}
function recovery(){detachTow(true);const met=phys.state.distance||0;phys.reset(terrain.spawn);saveTune();stats.totalMeters+=met;write(statsKey,stats);recovered++;reverse=false;low=false;fx.reset();hasTrack=false;nav.route(phys.state,target);setPhase('drive');refreshHud();announce('Эвакуация завершена. Машина в гараже.',3)}

function back(){if(phase==='garage'){hasTrack=false;setPhase(garageOrigin);return true}if(phase==='contracts'){setPhase('menu');return true}if(phase==='drive'){setPhase('pause');return true}if(phase==='pause'){setPhase('drive');return true}if(phase==='settings'||phase==='help'){setPhase(sheetOrigin);return true}if(phase==='map'){setPhase(mapOrigin);return true}return false}
function openMap(){if(!['drive','pause'].includes(phase))return;mapOrigin=phase;setPhase('map')}
function refreshMap(){if(!nav||!phys)return;const st=phys.state;nav.route(st,target);nav.render($('bigMap'),st,target,true);const L=$('mapKeys');L.replaceChildren();
 for(const p of terrain.pois){const b=document.createElement('button');b.type='button';b.className='maptag'+(target?.id===p.id?' active':'');b.textContent=p.name;if(mode==='free'||mission?.stage==='done')b.onclick=()=>{target=p;nav.route(st,target);updateMarkers();refreshMap()};else b.disabled=target?.id!==p.id;L.append(b)}
 $('mapHint').textContent=mode==='cargo'&&mission.stage!=='done'?'Оранжевая линия показывает маршрут по дорогам. Метка: '+target?.name+'.':'Нажми на название, чтобы проложить маршрут по лесным дорогам.'}
function buildExtras(){const mt=(c,r=.8,m=.0)=>new T.MeshStandardMaterial({color:c,roughness:r,metalness:m});
 const group=new T.Group(),wood=mt(0x997349),band=mt(0x273c34,.75),edge=mt(0xa88a5f);function box(parent,w,h,d,mat,x,y,z){const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),mat);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh}
 box(group,.57,.25,.40,wood,0,.16,0);for(const x of [-.26,.26]){box(group,.047,.29,.42,edge,x,.15,0)}for(const x of [-.18,.18])box(group,.032,.286,.416,band,x,.15,0);
 for(const z of [-.15,.15])box(group,.72,.032,.045,band,0,.020,z);
 group.position.set(0,.84,.6);group.visible=false;vehicle.root.add(group);loadBox=group;
 const circle=new T.Group();const ring=new T.Mesh(new T.TorusGeometry(3.3,.075,6,52),new T.MeshBasicMaterial({color:0xf2b575,transparent:true,opacity:.89}));ring.rotation.x=Math.PI/2;circle.add(ring);
 const post=new T.Mesh(new T.CylinderGeometry(.045,.045,3.0,7),mt(0xbeb294));post.position.set(0,1.52,0);circle.add(post);const flag=new T.Mesh(new T.PlaneGeometry(1.18,.52),new T.MeshBasicMaterial({color:0xfcb46a,side:T.DoubleSide}));flag.position.set(.57,2.64,0);circle.add(flag);scene.add(circle);marker=circle;
 const cv=document.createElement('canvas');cv.width=cv.height=96;const c=cv.getContext('2d'),grad=c.createRadialGradient(48,48,3,48,48,45);grad.addColorStop(0,'rgba(10,15,9,.82)');grad.addColorStop(.58,'rgba(10,15,9,.50)');grad.addColorStop(1,'rgba(10,15,9,0)');c.fillStyle=grad;c.fillRect(0,0,96,96);
 contact=new T.Mesh(new T.PlaneGeometry(2.4,4.9),new T.MeshBasicMaterial({map:new T.CanvasTexture(cv),transparent:true,depthWrite:false,opacity:.66,polygonOffset:true,polygonOffsetFactor:-4,side:T.DoubleSide}));scene.add(contact);return group}
function updateMarkers(){if(!marker)return;marker.visible=!!target;loadBox.visible=!!mission?.hasCargo&&mission?.job==='cargo';props?.pump(!!mission?.hasCargo&&mission?.job==='swamp');if(target){marker.position.set(target.x,terrain.height(target.x,target.z)+.08,target.z)}}
function refreshHud(){const s=phys.state,sp=s.speedKmh??Math.abs(s.speed)*3.6;
 $('kmh').textContent=String(Math.round(sp));$('engGear').textContent=reverse?'R':low?'L':'D'+Math.max(1,s.gear||1);
 $('odo').textContent=((s.distance||0)/1000).toFixed(2).replace('.',',')+' КМ';const surf=s.water>.12?'БРОД':s.mud>.66?'ГРЯЗЬ':s.mud>.37?'КОЛЕЯ':'ГРУНТ';$('surfaceName').textContent=surf;$('rpmBar').style.width=clamp((s.rpm||800)/56,8,100)+'%';
 $('rangeBtn').classList.toggle('on',low);$('rangeBtn').querySelector('b').textContent=low?'L':'D';$('reverseBtn').classList.toggle('on',reverse);$('winchBtn').classList.toggle('on',!!s.winching);
 const k=mission.job,cargo=mode==='cargo'&&mission.stage!=='done';$('objectiveTag').textContent=cargo?jobList[k].tag:'НАВИГАЦИЯ';
 const objectiveText={cargo:mission.hasCargo?'Отвези ящик: пилорама':'Забери ящик: делянка',logs:mission.attached?'Прицеп → пилорама':'Сцепка с прицепом',rescue:mission.attached?'Буксир → гараж':'Помощь универсалу',swamp:mission.stage==='pickup'?'Забери насос в гараже':mission.stage==='via'?'Промежуточная точка: мост':'Насос → болотный кордон'};
 $('objectiveName').textContent=target?(cargo?objectiveText[k]:target.name):(mission.stage==='done'?'Контракт выполнен':'Свободный заезд');pickDist=target?Math.hypot(s.x-target.x,s.z-target.z):Infinity;$('objectiveDist').textContent=target?distance(nav.distance||pickDist):'✓';
 const b=$('interactBtn');b.hidden=!(cargo&&pickDist<=12);b.disabled=sp>6.45;b.querySelector('span').textContent=sp>6.45?'Остановись':mission.stage==='via'?'Отметиться на мосту':isTowJob(k)?(mission.attached?'Завершить буксировку':'Подцепить '+(k==='logs'?'прицеп':'машину')):(mission.hasCargo?'Передать груз':'Загрузить '+(k==='swamp'?'насос':'ящик'));
 if(cargo&&mission.stage==='pickup'&&isTowJob(k)&&pickDist<=12&&props.pos()&&Math.cos((s.yaw||0)-props.pos().yaw)<-.27)b.querySelector('span').textContent=k==='rescue'?'Развернись к гаражу':'Развернись к пилораме';
 if(weatherFX){const w=weatherFX.state;$('lightsBtn').classList.toggle('on',w.headlights);$('lightsBtn').setAttribute('aria-pressed',String(w.headlights));$('weatherRead').textContent=(w.phase+' · '+w.condition).toUpperCase();}
}

function drawCar(dt){const s=phys.state;vehicle.root.position.set(s.x,s.y,s.z);vehicle.root.rotation.set(s.pitch||0,s.yaw||0,-(s.roll||0),'YXZ');vehicle.update?.(s,dt);
 contact.position.set(s.x,terrain.height(s.x,s.z)+.03,s.z);contact.rotation.order='YXZ';contact.rotation.set(-Math.PI/2+(s.pitch||0),s.yaw||0,-(s.roll||0),'YXZ');}
function placeCamera(dt){const s=phys.state,home=phase==='menu'||phase==='garage'||(['settings','help'].includes(phase)&&sheetOrigin==='menu');const dprtr=innerHeight>innerWidth;
 if(home){const y=phys.state.yaw||0,ang=.65+.18*Math.sin(worldClock*.084);const side=dprtr?.06:(phase==='garage'?-1.75:1.70);
  want.set(s.x+Math.sin(ang+y)*6.65,s.y+1.5+Math.sin(worldClock*.1)*.12,s.z-Math.cos(ang+y)*6.65);
  at.set(s.x+side*Math.cos(y),s.y+(dprtr?.18:.41),s.z-side*Math.sin(y));camera.fov=dprtr?53:48;}
 else if(camN===2){const q=vehicle.cockpitEye||{x:-.34,y:.58,z:-.20};want.set(q.x,q.y,q.z).applyQuaternion(vehicle.root.quaternion).add(vehicle.root.position);const oy=manualOrbit*.55;
  at.set(-Math.sin(oy)*10,Math.tan(manualPitch)*8,-Math.cos(oy)*10).applyQuaternion(vehicle.root.quaternion).add(want);camera.fov=dprtr?75:68;}
 else {const dist=(camN===0?6.2:4.12)+(dprtr?1.55:0)+Math.min(1.45,Math.abs(s.speed)*.11),lift=(camN===0?2.95:1.82)+manualPitch*3.2;
  const y=s.yaw+manualOrbit;want.set(s.x+Math.sin(y)*dist,s.y+lift,s.z+Math.cos(y)*dist);want.y=Math.max(want.y,terrain.height(want.x,want.z)+.58);const lead=Math.min(1.4,.33+Math.abs(s.speed)*.085);
  at.set(s.x-Math.sin(s.yaw)*lead,s.y+.56,s.z-Math.cos(s.yaw)*lead);camera.fov=dprtr?67:60;}
 if(!hasTrack||camN===2||dt<=0){camera.position.copy(want);cameraAim.copy(at);hasTrack=true}else{camera.position.lerp(want,1-Math.exp(-5.8*dt));cameraAim.lerp(at,1-Math.exp(-8.5*dt))}
 camera.up.set(0,1,0);camera.lookAt(cameraAim);camera.updateProjectionMatrix();sky.position.copy(camera.position);
 const tx=Math.round(s.x*2)/2,tz=Math.round(s.z*2)/2;sun.target.position.set(tx,s.y,tz);sun.position.copy(sun.target.position).addScaledVector(sunVec,58);
}
function anyKey(...ks){return ks.some(k=>keys.has(k))}
function readInput(dt){const gp=(()=>{try{return navigator.getGamepads?.()[0]}catch{return null}})();let rawSteer=(act('right')||anyKey('KeyD','ArrowRight')?1:0)-(act('left')||anyKey('KeyA','ArrowLeft')?1:0);
 if(!rawSteer&&gp?.connected)rawSteer=Math.abs(gp.axes[0])>.10?gp.axes[0]:0;
 const k=1-Math.exp(-dt*(rawSteer?7.9:10)*(options.sensitivity/100));steer+=(rawSteer-steer)*k;
 const pulling=act('winch')||anyKey('KeyF');if(pulling&&!anchor)anchor=selectAnchor();if(!pulling)anchor=null;
 return {steer,throttle:Math.max(act('gas')||anyKey('KeyW','ArrowUp')?1:0,gp?.buttons?.[7]?.value||0),brake:Math.max(act('brake')||anyKey('KeyS','ArrowDown')?1:0,gp?.buttons?.[6]?.value||0),
 reverse,gear:low?'low':'high',handbrake:act('hand')||anyKey('Space'),winch:pulling,winchAnchor:anchor,
 cargoMass:(mission?.hasCargo?(mission.job==='swamp'?72:mission.job==='cargo'?43:0):0)+(tuning.rack==='expedition'?17:0),rain:weatherFX?.state.rain||0,wetness:weatherFX?.state.wetness||0,
 towMass:props?.pos()?.attached?props.pos().massKg:0,towForce:props?.pos()?.attached?props.pos().reaction:null};
}
function hold(id,name){const b=$(id);b.addEventListener('pointerdown',e=>{if(phase!=='drive')return;e.preventDefault();b.setPointerCapture?.(e.pointerId);active.set(e.pointerId,name);b.classList.add('held');if(name==='winch'&&!terrain.nearestAnchor?.(phys.state.x,phys.state.z,winchRange()))announce('Нет опоры ближе '+winchRange()+' м',1.6)});
 const off=e=>{active.delete(e.pointerId);if(!act(name))b.classList.remove('held')};for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,off)}
function bind(){hold('leftBtn','left');hold('rightBtn','right');hold('upBtn','gas');hold('brakeBtn','brake');hold('winchBtn','winch');hold('handBtn','hand');$('startCargo').onclick=()=>newDrive('cargo','cargo');$('contractsBtn').onclick=()=>setPhase('contracts');for(const b of document.querySelectorAll('[data-job]'))b.onclick=()=>newDrive('cargo',b.dataset.job);
 $('garageBtn').onclick=$('pauseGarage').onclick=openGarage;$('garageBack').onclick=back;$('dropTow').onclick=()=>{setPhase('drive');detachTow()};
 for(const [id,key] of [['tireSelect','tires'],['suspensionSelect','suspension'],['rackSelect','rack']])$(id).onchange=e=>{tuning[key]=e.target.value;saveTune();syncGarage()};
 $('lightsBtn').onclick=cycleLights;$('startFree').onclick=()=>newDrive('free');$('pauseBtn').onclick=()=>setPhase('pause');$('resumeBtn').onclick=()=>setPhase('drive');$('cameraBtn').onclick=()=>setCamera(camN+1);$('rangeBtn').onclick=switchRange;$('reverseBtn').onclick=switchDirection;$('interactBtn').onclick=interact;
 $('mapBtn').onclick=$('objective').onclick=$('pauseMap').onclick=openMap;$('mapClose').onclick=$('closeSheet').onclick=back;$('resetBtn').onclick=recovery;$('leaveBtn').onclick=()=>{stats.totalMeters+=phys.state.distance||0;write(statsKey,stats);saveRuts();phys.reset(terrain.spawn);props.stop();fx.reset();mission=newMission();target=null;updateMarkers();setCamera(0,false);setPhase('menu');hasTrack=false};$('homeSettings').onclick=$('settingsBtn').onclick=()=>{sheetOrigin=phase;setPhase('settings')};$('helpBtn').onclick=()=>{sheetOrigin='menu';setPhase('help')};$('settingsBack').onclick=$('helpBack').onclick=back;
 $('qualitySelect').onchange=e=>{options.quality=e.target.value;setGraphics()};$('weatherSelect').onchange=e=>{options.weather=e.target.value;setupSun();write(prefsKey,options)};$('headlightSelect').onchange=e=>{options.headlights=e.target.value;setupSun();write(prefsKey,options)};$('timeSelect').onchange=e=>{options.time=e.target.value;setupSun();write(prefsKey,options)};$('audioCheck').onchange=e=>{options.sound=e.target.checked;foley.setEnabled(options.sound);write(prefsKey,options)};$('sensitivity').oninput=e=>{options.sensitivity=+e.target.value;write(prefsKey,options)};
 addEventListener('keydown',e=>{if(e.altKey||e.metaKey||e.ctrlKey||['INPUT','SELECT','TEXTAREA'].includes(e.target?.tagName))return;if(e.code==='Escape'){if(back())e.preventDefault();return}if(e.code==='KeyM'&&phase==='map'){back();return}if(phase!=='drive')return;if(['ArrowLeft','ArrowRight','ArrowDown','ArrowUp','Space'].includes(e.code))e.preventDefault();if(!e.repeat){if(e.code==='KeyB')cycleLights();if(e.code==='KeyR')switchDirection();if(e.code==='KeyL')switchRange();if(e.code==='KeyC')setCamera(camN+1);if(e.code==='KeyM')openMap();if(e.code==='KeyE')interact();if(e.code==='KeyP')setPhase('pause');if(e.code==='KeyF'&&!terrain.nearestAnchor?.(phys.state.x,phys.state.z,winchRange()))announce('Нет дерева или столба в пределах '+winchRange()+' м')}if(phase==='drive')keys.add(e.code)});
 addEventListener('keyup',e=>keys.delete(e.code));const background=()=>{if(phase==='drive')setPhase('pause');else clear();foley.live(false);last=performance.now()};addEventListener('blur',background);addEventListener('pagehide',background);document.addEventListener('visibilitychange',()=>{if(document.hidden)background();else last=performance.now()});addEventListener('mudtrails:pause',background);addEventListener('mudtrails:resume',()=>{clear();if(phase==='drive')setPhase('pause');last=performance.now()});window.mudTrailsBack=back;
 const canvas=$('world');let gesture=null;canvas.addEventListener('pointerdown',e=>{if(phase!=='drive'||gesture)return;gesture={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture?.(e.pointerId);e.preventDefault()});canvas.addEventListener('pointermove',e=>{if(!gesture||e.pointerId!==gesture.id)return;manualOrbit-=(e.clientX-gesture.x)*.009;manualPitch=clamp(manualPitch+(e.clientY-gesture.y)*.005,-.45,.85);gesture.x=e.clientX;gesture.y=e.clientY;orbRelease=performance.now()+1250});for(const ev of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(ev,e=>{if(gesture?.id===e.pointerId)gesture=null});
 addEventListener('resize',resize);document.addEventListener('contextmenu',e=>e.preventDefault());canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();background();announce('Графика приостановлена',2)});canvas.addEventListener('webglcontextrestored',()=>{setGraphics();last=performance.now();if(phase==='drive')setPhase('pause')});
}
function stepFrame(now){requestAnimationFrame(stepFrame);if(document.hidden||!renderer)return;
 if(phase!=='drive'&&now-last<42)return;const dt=Math.min(.095,Math.max(0,(now-last)*.001));last=now;
 if(phase!=='drive'&&phase!=='menu'&&phase!=='garage'&&!(phase==='settings'&&sheetOrigin==='menu')&&!(phase==='help'&&sheetOrigin==='menu'))return;
 const home=phase!=='drive';worldClock+=dt;weatherFX.update(options,worldClock,dt,phys.state);

 if(!home){inputs=readInput(dt);phys.step(dt,inputs);const s=phys.state;
  if(!Number.isFinite(s.x+s.y+s.z)){phys.reset(terrain.spawn);fx.reset();announce('Машина восстановлена в гараже')}
  props.pull(dt,s);const fol=props.pos();if(fol){const wasAttached=!!mission.attached;
   if(wasAttached&&!fol.attached&&mission.stage==='deliver'){nav.setTow(false);mission.stage='pickup';mission.hasCargo=false;target=propWaypoint();nav.route(s,target);updateMarkers();announce('Сцепка разомкнулась. Вернись к отмеченному грузу.',3)}
   mission.attached=!!fol.attached;mission.towDistance=Math.max(0,(fol.travelled||0)-(mission.towStart||0));}
  if(mission.job==='swamp'&&mission.stage==='via'&&target&&Math.hypot(s.x-target.x,s.z-target.z)<12){mission.stage='deliver';mission.bridgePassed=true;target=poi('swamp');updateMarkers();nav.route(s,target);announce('Мост пройден. Остался болотный участок.',3)}
  fx.update(s,dt,options.quality);foley.update(s,inputs);if(now>orbRelease){manualOrbit*=Math.exp(-dt*1.7);manualPitch*=Math.exp(-dt*1.7)}
  if(now-lastMini>190||lastMini<0){nav.route(s,target);nav.render($('mini'),s,target,false);lastMini=now}
  if(now-lastHud>110||lastHud<0){refreshHud();lastHud=now}if(now>noticeUntil)$('toast').classList.remove('show');
 }
 drawCar(dt);placeCamera(dt);terrain.update?.(dt,phys.state,camera);if(marker?.visible)marker.rotation.y=Math.sin(worldClock*.54)*.13;
 // All native gameplay continues at a fixed physics step; render resolution is bounded separately for mobile GPUs.
 if(!home)terrain.renderReflection?.(renderer,camera,dt);renderer.render(scene,camera);frame++;
}
function snapshot(){const s=phys?.state||{};const safeW=s.wheels?.map(w=>({x:w.x,y:w.y,z:w.z,compression:w.compression,spin:w.spin,steer:w.steer,contact:w.contact,slip:w.slip,springVelocity:w.springVelocity}))||[];
 const q=props?.pos();const field=terrain?.mudField;return {phase,mode,modelSource:vehicle?.modelSource||null,activeLamps:weatherFX?.state?.lampCount||0,mirrorPasses:terrain?.waterPasses?.()||0,garage:{...tuning},weather:{...weatherFX?.state,headlightMode:options.headlights,timeMode:options.time,mode:options.weather},deformation:typeof field?.stats==='function'?field.stats():field?.stats||null,state:{upgrades:s.upgrades?{...s.upgrades}:null,x:s.x,y:s.y,z:s.z,yaw:s.yaw??s.heading,pitch:s.pitch,roll:s.roll,speed:s.speed,speedKmh:s.speedKmh,rpm:s.rpm,gear:s.gear,mud:s.mud,water:s.water,slip:s.slip,stuck:s.stuck,distance:s.distance,time:s.time,winching:s.winching,winchForce:s.winchForce,wheels:safeW},
 mission:{...mission,towState:q?{x:q.x,y:q.y,z:q.z,yaw:q.yaw,attached:q.attached,separation:q.separation,tension:q.tension,travelled:q.travelled,massKg:q.massKg}:null,target:target?{id:target.id,name:target.name,x:target.x,z:target.z}:null},camera:cameraName,quality:options.quality,sound:!!options.sound,inputs:{...inputs},navigation:{distance:nav?.distance||0,points:(nav?.routePoints||[]).map(p=>({...p}))},terrain:terrain?{sample:terrain.sample(s.x,s.z),pois:terrain.pois.map(p=>({...p})),size:terrain.size,stats:terrain.stats}:null,recoveries:recovered,frames:frame,version:'0.2.0'};}
async function boot(){const loading=async(text)=>{$('bootText').textContent=text;await new Promise(r=>setTimeout(r,0))};try{renderer=new T.WebGLRenderer({canvas:$('world'),antialias:['high','ultra'].includes(options.quality),alpha:false,powerPreference:'high-performance',preserveDrawingBuffer:false});
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;renderer.shadowMap.type=T.PCFSoftShadowMap;
 scene=new T.Scene();scene.background=new T.Color(0xb6b29a);scene.fog=new T.FogExp2(0xb6b29a,.0016);camera=new T.PerspectiveCamera(58,1,.055,1150);sky=buildSky();
 hemi=new T.HemisphereLight(0xdde6dd,0x775c3d,1.4);sun=new T.DirectionalLight(0xffca80,2);sun.shadow.normalBias=.045;sun.shadow.bias=-.00035;sun.shadow.camera.near=10;sun.shadow.camera.far=112;Object.assign(sun.shadow.camera,{left:-31,right:31,top:31,bottom:-31});sun.shadow.camera.updateProjectionMatrix();scene.add(hemi,sun,sun.target);
 await loading('Готовим лесные дороги, ручей и мост…');terrain=createTerrain(T,scene,{quality:quality[options.quality].fol,seed:89037});try{const old=localStorage.getItem(rutKey);if(old&&old.length<1e6)terrain.mudField?.restore?.(JSON.parse(old))}catch{}
 phys=createPhysics(terrain,terrain.spawn);await loading('Собираем универсал и подвеску…');vehicle=createVehicle(T,{});scene.add(vehicle.root);
 await loading('Прокладываем маршруты…');mission=newMission();nav=createNavigation(terrain);fx=createDriveFX(T,scene,terrain);foley=createFoley();foley.setEnabled(options.sound);buildExtras();props=createContractProps(T,scene,terrain,vehicle,createVehicle);props.stop();saveTune();
 weatherFX=createWeather(T,scene,{vehicle,hemi,sun,sky,sunDir:sunVec,terrain});updateMarkers();setGraphics();bind();drawCar(0);placeCamera(0);
 window.__mudTrails=Object.freeze({snapshot});setPhase('menu');renderer.render(scene,camera);requestAnimationFrame(stepFrame);
 }catch(e){errorMessage(e)}}
requestAnimationFrame(()=>setTimeout(boot,0));
