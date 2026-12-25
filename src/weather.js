// Original local atmosphere and headlights. No external textures, audio or shader downloads.
export function createWeather(T,scene,{vehicle,hemi,sun,sky,sunDir,terrain}) {
 const clamp=(x,l=0,h=1)=>Math.max(l,Math.min(h,x)),smooth=(a,b,n)=>{const x=clamp((n-a)/(b-a));return x*x*(3-2*x)};
 let age=0,lastUpdate=-1,wet=.10,initialized=false,lastWeather=null,lastTime=null,mode='';
 const state={rain:0,wetness:wet,fog:0,daylight:1,night:0,headlights:false,phase:'вечер',condition:'ясно'};
 const lamps=[],targets=[];for(const x of [-.57,.57]){
  const l=new T.SpotLight(0xffeab7,0,58,.37,.59,2),t=new T.Object3D();l.castShadow=false;l.position.set(x,.135,-1.90);t.position.set(x*1.26,-.53,-19.5);
  vehicle.root.add(l,t);l.target=t;lamps.push(l);targets.push(t);
 }
 // The two physical sources illuminate meshes, with no shadow render added; the distant beam is visibly cut by fog.
 let seed=58221;const R=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const count=680,buf=new Float32Array(count*2*3),end=new Float32Array(count*2);
 for(let i=0;i<count;i++){const x=R(),y=R(),z=R();for(let j=0;j<2;j++){buf.set([x,y,z],(i*2+j)*3);end[i*2+j]=j}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(buf,3));g.setAttribute('tip',new T.BufferAttribute(end,1));
 const m=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.NormalBlending,uniforms:{origin:{value:new T.Vector3()},clock:{value:0},rain:{value:0},night:{value:0},aim:{value:new T.Vector2(0,-1)},lampsOn:{value:0}},
 vertexShader:`attribute float tip;uniform vec3 origin;uniform vec2 aim;uniform float clock,rain,night,lampsOn;varying float alpha,lit;
 void main(){vec3 s=position;float t=mod(clock,4096.);vec3 d=vec3(fract(s.x+t*.033+s.y*.14)-.5,fract(s.y-t*(.61+.19*s.x)),fract(s.z+t*.014)-.5)*vec3(52.,20.,52.);
 vec3 w=origin+d-vec3(0.,2.5,0.);w+=tip*vec3(.10,-.51-.28*s.z,.07);
 float dist=length(d.xz);float fw=dot(aim,d.xz);float crossv=abs(dot(d.xz,vec2(aim.y,-aim.x)));
 lit=lampsOn*smoothstep(1.,5.,fw)*(1.-smoothstep(18.,29.,fw))*(1.-smoothstep(1.,2.+.27*max(fw,0.),crossv))*(1.-smoothstep(1.,5.,abs(d.y-2.)));
 alpha=rain*smoothstep(1.7,4.,dist)*(1.-smoothstep(18.,28.,dist))*(.24+.40*lit)*mix(1.,.40+.58*lit,night);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
 fragmentShader:`varying float alpha,lit;void main(){if(alpha<.012)discard;gl_FragColor=vec4(mix(vec3(.60,.71,.78),vec3(1.,.84,.62),lit),alpha);
 #include <colorspace_fragment>
 }`});
 const drops=new T.LineSegments(g,m);drops.name='Local rainfall';drops.frustumCulled=false;drops.renderOrder=6;scene.add(drops);
 const C={warm:new T.Color(0xffc58a),day:new T.Color(0xfff0ce),moon:new T.Color(0x8cb9e2),over:new T.Color(0xc1ced1),hemiday:new T.Color(0xdce8e5),heminight:new T.Color(0x7a9bbb),earth:new T.Color(0x766444),earthnight:new T.Color(0x3a404e),haze:new T.Color(0xcdbaa0),fog:new T.Color(0x97aaa6),night:new T.Color(0x27394a),daySky:new T.Color(0xb4c5c2)};
 function update(options,clock,dt,s,force=false){
  age+=Math.max(0,dt);const change=options.time!==lastTime||options.weather!==lastWeather;force||=change||!initialized;lastTime=options.time;lastWeather=options.weather;
  const auto=options.time==='cycle';const light=options.time==='night'?.025:options.time==='day'?.99:options.time==='evening'?.64:.02+.97*smooth(.03,.89,.5+.5*Math.cos(clock*Math.PI/290+.68));
  const night=1-smooth(.08,.48,light);const storm=options.weather==='rain'?1:options.weather==='dynamic'?smooth(.30,.85,.48+.36*Math.sin(clock*.026-.45)+.23*Math.sin(clock*.049+1.2)):0;
  const mist=options.weather==='fog'?1:options.weather==='rain'?.41:options.weather==='dynamic'?.20+.48*smooth(.21,.80,.5+.45*Math.sin(clock*.021+1.0)):.045;
  const h=force?1:1-Math.exp(-dt*.34);state.rain+=(storm-state.rain)*h;state.fog+=(mist-state.fog)*h;state.daylight=light;state.night=night;
  wet=force?clamp(Math.max(wet*.65,storm*.69,options.weather==='fog'?.28:.09)):clamp(wet+(state.rain*.91+.085-wet)*(1-Math.exp(-dt*(state.rain>.3?.055:.012))));
  state.wetness=wet;state.headlights=options.headlights==='on'||(options.headlights==='auto'&&(light<.58||state.fog>.64||state.rain>.55));
  state.phase=light<.24?'ночь':light<.62?'сумерки':light<.82?'вечер':'день';state.condition=state.rain>.54?'дождь':state.fog>.62?'туман':state.rain>.15?'морось':'ясно';
  initialized=true;const low=options.quality==='low',lowLights=low||options.quality==='balanced';
  for(let i=0;i<2;i++){const l=lamps[i];l.visible=state.headlights&&(!lowLights||i===0);l.intensity=l.visible?(lowLights?395:260)*(1+night*.18):0;l.position.x=lowLights?0:i? .57:-.57;l.angle=lowLights?.46:.35;}
  state.lampCount=lamps.filter(l=>l.visible&&l.intensity>0).length;vehicle.setLights?.(state.headlights,s?.brake>.1,s?.gear===-1);
  drops.visible=state.rain>.045;g.setDrawRange(0,(low?160:options.quality==='balanced'?330:count)*2);m.uniforms.rain.value=state.rain;m.uniforms.night.value=night;m.uniforms.clock.value=clock;m.uniforms.lampsOn.value=+state.headlights;
  if(s){m.uniforms.origin.value.set(s.x,s.y,s.z);m.uniforms.aim.value.set(-Math.sin(s.yaw||0),-Math.cos(s.yaw||0));}
  if(force||age-lastUpdate>.12||lastUpdate<0){
   lastUpdate=age;const storminess=.58*state.rain+.38*state.fog;
   hemi.color.copy(C.hemiday).lerp(C.heminight,night);hemi.groundColor.copy(C.earth).lerp(C.earthnight,night);hemi.intensity=(1.30+.22*light)*(1.-.19*storminess)*(1.-.78*night);
   sun.color.copy(C.warm).lerp(C.day,smooth(.62,1.,light)).lerp(C.over,clamp(storminess)).lerp(C.moon,night);sun.intensity=(2.16-.37*light)*(1.-.72*storminess)*(1.-.85*night);
   sunDir.set(-.80+.36*light,night>.7?.48:.17+.60*light,-.46+.24*light).normalize();scene.fog.color.copy(C.haze).lerp(C.daySky,smooth(.60,.99,light)).lerp(C.fog,storminess).lerp(C.night,night);scene.fog.density=.00144+.0008*state.rain+.0045*state.fog+.00065*night;scene.background.copy(scene.fog.color);
   const u=sky.material.uniforms;u.sunDir.value.copy(sunDir);u.day.value=smooth(.60,.99,light);u.night.value=night;u.storm.value=clamp(storminess);u.skyTime.value=clock;
   terrain.setWeather?.({wetness:wet,rain:state.rain,daylight:light,night,fog:state.fog,headlights:+state.headlights,sunDirection:sunDir,skyColor:scene.fog.color});
  }return state;
 }
 return {state,update};
}
