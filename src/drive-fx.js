// Gameplay feedback made from geometry and procedural noise; no external media.
export function createDriveFX(T,scene,terrain){
 const CAP=220, P=new Float32Array(CAP*6*3),uv=new Float32Array(CAP*6*2),born=new Float32Array(CAP*6).fill(-1000),wet=new Float32Array(CAP*6);
 const g=new T.BufferGeometry(),pos=new T.BufferAttribute(P,3).setUsage(T.DynamicDrawUsage),tm=new T.BufferAttribute(born,1).setUsage(T.DynamicDrawUsage),dirt=new T.BufferAttribute(wet,1).setUsage(T.DynamicDrawUsage);
 for(let i=0;i<CAP;i++)uv.set([0,0,1,0,0,1,0,1,1,0,1,1],i*12);g.setAttribute('position',pos);g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setAttribute('born',tm);g.setAttribute('wet',dirt);
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,uniforms:{clock:{value:0}},vertexShader:'attribute float born;attribute float wet;varying float age,moist;varying vec2 tex;uniform float clock;void main(){age=clock-born;moist=wet;tex=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying float age,moist;varying vec2 tex;void main(){float edge=smoothstep(0.,.22,min(tex.x,1.-tex.x));float alpha=.42*edge*(1.-smoothstep(22.,59.,age))*(.4+.6*moist);if(alpha<.007)discard;gl_FragColor=vec4(.058,.039,.024,alpha);}'});
 const tracks=new T.Mesh(g,mat);tracks.frustumCulled=false;tracks.renderOrder=2;scene.add(tracks);
 let cursor=0,t=0,previous=[],rng=309;function rnd(){rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng/4294967296}
 const Q=95;let q=0;const qp=new Float32Array(Q*3),qc=new Float32Array(Q*3),sizes=new Float32Array(Q),life=new Float32Array(Q),vx=new Float32Array(Q),vy=new Float32Array(Q),vz=new Float32Array(Q);
 const pg=new T.BufferGeometry();pg.setAttribute('position',new T.BufferAttribute(qp,3).setUsage(T.DynamicDrawUsage));pg.setAttribute('color',new T.BufferAttribute(qc,3).setUsage(T.DynamicDrawUsage));pg.setAttribute('radius',new T.BufferAttribute(sizes,1).setUsage(T.DynamicDrawUsage));
 const pm=new T.ShaderMaterial({transparent:true,depthWrite:false,vertexColors:true,uniforms:{pixels:{value:560}},vertexShader:'attribute float radius;uniform float pixels;varying vec3 col;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(pixels*radius/max(.25,-mv.z),.1,15.);col=color;}',fragmentShader:'varying vec3 col;void main(){float q=dot(gl_PointCoord-.5,gl_PointCoord-.5);if(q>.24)discard;gl_FragColor=vec4(col,.77*(1.-smoothstep(.10,.25,q)));}'});const spray=new T.Points(pg,pm);spray.frustumCulled=false;scene.add(spray);
 const ropeGeo=new T.BufferGeometry();const rp=new Float32Array(9*3);ropeGeo.setAttribute('position',new T.BufferAttribute(rp,3).setUsage(T.DynamicDrawUsage));const rope=new T.Line(ropeGeo,new T.LineBasicMaterial({color:0xe18845,transparent:true,opacity:.9}));rope.visible=false;rope.frustumCulled=false;scene.add(rope);
 function reset(){born.fill(-1000);tm.needsUpdate=true;life.fill(0);sizes.fill(0);previous=[];rope.visible=false}
 function update(s,dt,quality){
  t+=dt;mat.uniforms.clock.value=t;const sn=Math.sin(s.yaw),cs=Math.cos(s.yaw),l=Math.hypot(s.speed||0,0);let changed=false;
  for(let i=0;i<4;i++){const w=s.wheels?.[i];if(!w)continue;const x=w.x,z=w.z,old=previous[i],d=old?Math.hypot(x-old.x,z-old.z):999;const mud=s.mud||0,sm=w.contact!==false;
   if(sm && mud>.15 && old && d>.29 && d<4){
    const wid=.112+(mud*.035),ax=cs*wid,az=-sn*wid,pairs=[[old.x-ax,old.z-az],[old.x+ax,old.z+az],[x-ax,z-az],[x-ax,z-az],[old.x+ax,old.z+az],[x+ax,z+az]];
    for(let j=0;j<6;j++){const [a,b]=pairs[j],n=cursor*6+j;P[n*3]=a;P[n*3+1]=terrain.height(a,b)+.021;P[n*3+2]=b;born[n]=t;wet[n]=mud}
    cursor=(cursor+1)%CAP;changed=true;
   }if(!old||d>.29)previous[i]={x,z};
   if(sm && (l>.7||s.slip>.24)&&rnd()<Math.min(.7,dt*(.8+l*.8+Math.abs(w.slip||s.slip||0)*2.8))*(quality==='low'?.48:1)){
    const k=q++%Q,water=(s.water||0)>.08;life[k]= .3+rnd()*.45;qp[k*3]=x;qp[k*3+1]=Math.max(w.y-.17,terrain.height(x,z)+.055);qp[k*3+2]=z;
    const back=Math.sign(s.speed||1)*(1.1+rnd()*2.8),side=(rnd()-.5)*1.25;vx[k]=sn*back+cs*side;vz[k]=cs*back-sn*side;vy[k]=.7+rnd()*1.65;sizes[k]=water?.035+rnd()*.045:.04+rnd()*.053;
    const c=.55+rnd()*.5;qc.set(water?[.43*c,.54*c,.50*c]:[.18*c,.115*c,.057*c],k*3);
   }
  }
  if(changed)pos.needsUpdate=tm.needsUpdate=dirt.needsUpdate=true;let n=0;for(let i=0;i<Q;i++){if(life[i]<=0){sizes[i]=0;continue}life[i]-=dt;if(life[i]<=0)sizes[i]=0;else{n++;qp[i*3]+=vx[i]*dt;qp[i*3+1]+=vy[i]*dt;qp[i*3+2]+=vz[i]*dt;vy[i]-=dt*5.4;}}
  spray.visible=n>0;if(n){pg.attributes.position.needsUpdate=pg.attributes.color.needsUpdate=pg.attributes.radius.needsUpdate=true;pm.uniforms.pixels.value=Math.min(1000,Math.max(320,innerHeight))}
  rope.visible=!!(s.winching&&s.winchAnchor);if(rope.visible){const a=s.winchAnchor,x=s.x-sn*1.92,z=s.z-cs*1.92,y=s.y-.13,ey=terrain.height(a.x,a.z)+.65;for(let i=0;i<=8;i++){const f=i/8;rp.set([x+(a.x-x)*f,y+(ey-y)*f-4*f*(1-f)*.12,z+(a.z-z)*f],i*3)}ropeGeo.attributes.position.needsUpdate=true}
 }
 return {reset,update};
}
export function createFoley(){
 let a=null,bus,osc,osc2,lp,rumble,rev,wind,noiseFilter,tireGate,active=false,allowed=true;
 function init(){if(a||!allowed)return;const C=window.AudioContext||window.webkitAudioContext;if(!C)return;try{
  a=new C();bus=a.createGain();bus.gain.value=0;bus.connect(a.destination);
  osc=a.createOscillator();osc.type='sawtooth';osc2=a.createOscillator();osc2.type='triangle';osc2.detune.value=-3;lp=a.createBiquadFilter();lp.type='lowpass';lp.Q.value=.8;rumble=a.createGain();rev=a.createGain();rev.gain.value=.11;osc.connect(lp);osc2.connect(rev).connect(lp);lp.connect(rumble).connect(bus);
  const buf=a.createBuffer(1,Math.ceil(a.sampleRate*1.8),a.sampleRate),d=buf.getChannelData(0);let r=19123,previous=0;for(let i=0;i<d.length;i++){r=(Math.imul(r,1664525)+1013904223)>>>0;previous=.56*previous+.44*(r/2147483648-1);d[i]=previous;}
  wind=a.createBufferSource();wind.buffer=buf;wind.loop=true;noiseFilter=a.createBiquadFilter();noiseFilter.type='bandpass';noiseFilter.Q.value=.7;tireGate=a.createGain();wind.connect(noiseFilter).connect(tireGate).connect(bus);osc.start();osc2.start();wind.start();
 }catch{a=null}}
 function live(v){active=!!v;if(active&&allowed){init();if(a?.state==='suspended')a.resume().catch(()=>{});if(a)bus.gain.setTargetAtTime(.36,a.currentTime,.08)}else if(a){bus.gain.cancelScheduledValues(a.currentTime);bus.gain.setValueAtTime(0,a.currentTime);a.suspend().catch(()=>{})}}
 function setEnabled(v){allowed=!!v;live(active)}
 function update(s,inp){if(!a||!allowed||!active)return;const t=a.currentTime,r=Math.max(700,s.rpm||800),v=Math.abs(s.speed||0),gas=inp.throttle||0;
  osc.frequency.setTargetAtTime(24+r*.024,t,.055);osc2.frequency.setTargetAtTime(12+r*.012,t,.08);lp.frequency.setTargetAtTime(190+r*.13+gas*260,t,.09);rumble.gain.setTargetAtTime(.085+.059*gas,t,.08);
  tireGate.gain.setTargetAtTime(Math.min(.27,v*.007+(s.slip||0)*.06)*(1+(s.water||0)*.5),t,.12);noiseFilter.frequency.setTargetAtTime(350+Math.min(v,18)*40+(s.mud||0)*170,t,.15)}
 return {live,update,setEnabled};
}
