/* Mud Trails: original compact, deterministic four-contact vehicle dynamics.
   Y up. The wagon's nose is local -Z; Three Euler YXZ = (pitch,yaw,-roll).
   This is a sprung rigid body + four contact patches, not an OEM vehicle simulation. */
const G=9.81, MASS=1060, WB=2.424, R=.295, RIDE=.6, DT=1/120, MAX_BUMP=.225;
const IY=1450,IP=1160,IR=410,WHEEL_I=1.16, FINAL=4.10;
const GEARS=[0,3.67,2.10,1.36,1.0], SF=1.145, SR=SF-WB;
const XS=[-.6825,.6825,-.6605,.6605], FS=[SF,SF,SR,SR];
const K=[31500,31500,30000,30000], REST=K.map((k,i)=>MASS*G*.5*(i<2?-SR:SF)/WB/k);
const clamp=(a,lo,hi)=>Math.min(hi,Math.max(lo,a)), n=(x,d=0)=>Number.isFinite(x)?x:d;
const toward=(x,to,d)=>x+clamp(to-x,-d,d), wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const cap1=x=>clamp(n(x),0,1), smooth=v=>v/(1+Math.abs(v));
export const vehicleSpec=Object.freeze({massKg:MASS,wheelbase:WB,frontTrack:1.365,rearTrack:1.321,wheelRadius:R,rideHeight:RIDE,drivetrain:'RWD',dt:DT,frontZ:-SF,rearZ:-SR});

export function createVehiclePhysics(terrain, spawn=terrain.start||{x:0,z:0,yaw:0}){
  const upgrades={tires:0,suspension:0,winch:0,engine:0};let lift=0,kSpring=1,kDamp=1,markTick=0;
  function setUpgrades(o={}){for(const name of Object.keys(upgrades))if(Number.isFinite(o[name]))upgrades[name]=Math.round(clamp(o[name],0,3));lift=upgrades.suspension*.038;kSpring=1+upgrades.suspension*.075;kDamp=1+upgrades.suspension*.065;s.rideLift=lift;return {...upgrades};}
  const start={x:n(spawn.x),z:n(spawn.z),yaw:n(spawn.yaw,n(spawn.heading))};
  const wheels=XS.map((lx,i)=>({name:['FL','FR','RL','RR'][i],localX:lx,localZ:-FS[i],radius:R,
    x:0,y:0,z:0,spin:0,steer:0,contact:true,compression:0,travel:REST[i],slip:0,slipRatio:0,
    springVelocity:0,normalLoad:MASS*G/4,omega:0,sink:0,mud:0,water:0,traction:1,groundY:0,
    rutDepth:0,deformation:0,_bridge:false,_prevMarkX:NaN,_prevMarkZ:NaN,_raw:REST[i],_wx:0,_wz:0,_d:0,_u:0,_v:0,_side:0,_fwd:0,_cs:1,_sn:0,_grip:.85}));
  const s={wheels,x:start.x,y:RIDE,z:start.z,yaw:start.yaw,heading:start.yaw,pitch:0,roll:0,
    speed:0,speedKmh:0,vx:0,vy:0,vz:0,yawRate:0,pitchRate:0,rollRate:0,time:0,
    upgrades,rideLift:0,rutDepth:0,maxRutDepth:0,cargoMass:0,towMass:0,effectiveMass:MASS,wetness:0,rpm:860,gear:1,low:false,steer:0,wheelSpin:0,slip:0,mud:0,water:0,stuck:0,
    winching:false,winchAnchor:null,winchForce:0,collision:false,collisionCount:0,recoveryCount:0,
    distance:0,travelled:0,verticalG:1,needsRecovery:false,grounded:4,brake:0,throttle:0,handbrake:false,
    reversing:false,surface:'dirt',speedAbs:0};
  let acc=0,steerInput=0,gear=1,shiftTime=0,shiftGuard=0,stuckTime=0,lastSafe=0,hitGuard=0;
  let safe={...start};const pose={};
  function ground(x,z){
    const p=terrain.sample?.(x,z)||terrain.surface?.(x,z)||{};
    return {rd:clamp(n(p.rutDepth),0,.26),off:clamp(n(p.deformation),-.26,.06),bridge:!!p.onBridge,h:n(p.height,n(p.y,Number.NaN)),mud:cap1(p.mud),water:clamp(n(p.water),0,2),grip:clamp(n(p.grip,.86-.53*cap1(p.mud)),.05,1.55)};
  }
  function sample(w,i){
    const f=FS[i],lx=XS[i],ax=f*pose.fx+lx*pose.rx,az=f*pose.fz+lx*pose.rz;
    w._wx=ax;w._wz=az;w.x=s.x+ax;w.z=s.z+az;
    const p=ground(w.x,w.z);w.groundY=Number.isFinite(p.h)?p.h:n(terrain.height?.(w.x,w.z));
    w._bridge=p.bridge;w.rutDepth=p.bridge?0:p.rd;w.deformation=p.bridge?0:p.off;
    w.mud=p.bridge?p.mud:clamp(p.mud+p.mud*(1-p.mud)*s.wetness*.50,0,1);w.water=p.water;w._grip=p.grip;
  }
  function orient(){
    pose.fx=-Math.sin(s.yaw);pose.fz=-Math.cos(s.yaw);pose.rx=-pose.fz;pose.rz=pose.fx;
  }
  function reset(sp=start){
    const x=n(sp.x,start.x),z=n(sp.z,start.z),h=n(sp.yaw,n(sp.heading,start.yaw));
    Object.assign(s,{x,z,yaw:h,heading:h,speed:0,speedKmh:0,vx:0,vy:0,vz:0,yawRate:0,pitchRate:0,rollRate:0,
      time:0,rpm:860,gear:1,low:false,steer:0,wheelSpin:0,slip:0,mud:0,water:0,stuck:0,winching:false,winchAnchor:null,
      winchForce:0,distance:0,travelled:0,collision:false,collisionCount:0,recoveryCount:0,needsRecovery:false,grounded:4,verticalG:1,
      reversing:false,brake:0,throttle:0,handbrake:false,surface:'dirt',speedAbs:0});
    s.rutDepth=0;s.maxRutDepth=0;s.cargoMass=0;s.towMass=0;s.effectiveMass=MASS;s.wetness=0;markTick=0;
    acc=steerInput=shiftTime=shiftGuard=stuckTime=lastSafe=hitGuard=0;gear=1;safe={x,z,yaw:h};orient();
    wheels.forEach((w,i)=>{sample(w,i);Object.assign(w,{omega:0,spin:0,steer:0,sink:0,slip:0,slipRatio:0,springVelocity:0,contact:true,_d:0,_prevMarkX:NaN,_prevMarkZ:NaN,normalLoad:K[i]*REST[i],traction:w._grip});});
    const hh=wheels.map(w=>w.groundY),hf=(hh[0]+hh[1])/2,hr=(hh[2]+hh[3])/2;
    s.pitch=clamp(Math.atan2(hf-hr,WB),-.60,.60);
    s.roll=clamp(Math.atan2((hh[0]+hh[2]-hh[1]-hh[3])*.5,1.343),-.52,.52);
    s.y=RIDE+lift+(hf*(-SR)+hr*SF)/WB;
    wheels.forEach((w,i)=>{w.y=w.groundY+R;w._raw=clamp(REST[i]/kSpring+(w.groundY+RIDE+lift-s.y)-FS[i]*Math.sin(s.pitch)+XS[i]*Math.sin(s.roll),0,MAX_BUMP);w.travel=w._raw;w.compression=w.travel-REST[i]/kSpring;});
    s.mud=wheels.reduce((a,w)=>a+w.mud,0)*.25;s.water=wheels.reduce((a,w)=>a+w.water,0)*.25;return s;
  }
  function recover(){const d=s.distance,t=s.time,count=s.collisionCount,rc=s.recoveryCount+1;reset(safe);s.distance=d;s.travelled=d;s.time=t;lastSafe=t;s.collisionCount=count;s.recoveryCount=rc;return s;}
  function checkCollision(){
    if(typeof terrain.collide==='function')for(const a of [1.10,-1.12,0]){
      const rr=.79,cx=s.x+pose.fx*a,cz=s.z+pose.fz*a,o=terrain.collide(cx,cz,rr);if(!o)continue;
      const ox=n(o.x,NaN),oz=n(o.z,NaN),radius=n(o.r,n(o.radius));if(!Number.isFinite(ox+oz)||radius<0)continue;
      let dx=cx-ox,dz=cz-oz,dist=Math.hypot(dx,dz),depth=rr+radius-dist;if(depth<=0)continue;
      if(dist<1e-5){dx=pose.rx;dz=pose.rz;dist=1;}
      const nx=dx/dist,nz=dz/dist;s.x+=nx*(depth+.003);s.z+=nz*(depth+.003);
      const lever=a*(pose.fz*nx-pose.fx*nz),along=s.vx*nx+s.vz*nz+s.yawRate*lever;
      if(along<0){const j=-along*1.04/(1/MASS+lever*lever/IY);s.vx+=nx*j/MASS;s.vz+=nz*j/MASS;s.yawRate+=j*lever/IY;
        if(along<-.65&&hitGuard<=0){s.collision=true;s.collisionCount++;hitGuard=.55;}}
    }
    const b=terrain.bounds;if(b){const x0=n(b.minX,-598),x1=n(b.maxX,598),z0=n(b.minZ,-598),z1=n(b.maxZ,598);
      const x=clamp(s.x,x0+1,x1-1),z=clamp(s.z,z0+1,z1-1);
      if(s.x!==x){s.x=x;s.vx=0;} if(s.z!==z){s.z=z;s.vz=0;}}
  }
  function tick(input){
    const dt=DT;orient();s.time+=dt;
    s.wetness=cap1(input.wetness??input.rain); const tires=upgrades.tires/3;
    const cargo=clamp(n(input.cargoMass),0,250),tow=clamp(n(input.towMass),0,1800),pull=input.towForce;
    const coupled=!!pull&&Number.isFinite(pull.x)&&Number.isFinite(pull.z),supported=MASS+cargo;
    const effective=supported+(coupled?0:tow*.76),inertial=effective/MASS;
    s.cargoMass=cargo;s.towMass=tow;s.effectiveMass=effective;hitGuard=Math.max(0,hitGuard-dt);
    let u=s.vx*pose.fx+s.vz*pose.fz,v=s.vx*pose.rx+s.vz*pose.rz;
    const absU=Math.abs(u),absV=Math.hypot(s.vx,s.vz);
    const throttle=cap1(input.throttle),foot=cap1(input.brake),hb=input.handbrake?1:0;
    const rev=!!input.reverse,low=input.gear==='low';
    const steer=clamp(n(input.steer),-1,1);steerInput=toward(steerInput,steer,(steer===0?5.8:3.65)*dt);
    const delta=steerInput*(.568/(1+.018*absU));s.steer=-delta;
    s.low=low;s.reversing=rev;s.brake=foot;s.handbrake=!!hb;s.throttle=throttle;
    // Do not engage reverse under forward load (or first gear while rolling backwards fast).
    const blocking=rev?u>1.5:u< -1.5,autoBrake=blocking?throttle:0,gas=blocking?0:throttle;
    const brake=Math.max(foot,autoBrake);s.brake=brake;
    if(!rev&&!low){const t=[0,8.2,14.5,23,99];shiftGuard=Math.max(0,shiftGuard-dt);
      if(shiftGuard<=0&&gear<4&&u>t[gear]*(.79+.25*gas)){gear++;shiftTime=.19;shiftGuard=.6;}
      else if(shiftGuard<=0&&gear>1&&u<t[gear-1]*.64){gear--;shiftTime=.13;shiftGuard=.45;}}
    else gear=1;
    s.gear=rev?-1:gear;shiftTime=Math.max(0,shiftTime-dt);
    const ratio=(rev?3.53:low?5.4:GEARS[gear])*FINAL;
    const avgDriven=Math.abs((wheels[2].omega+wheels[3].omega)*.5),rpmWheel=avgDriven*ratio*9.5493;
    const floor=850+650*gas*(1-clamp(absU/4,0,1));
    const targetRPM=clamp(Math.max(floor,rpmWheel),800,5680);
    s.rpm+=(targetRPM-s.rpm)*(1-Math.exp(-dt*9.5));
    const tractionCut=1-.96*clamp((rpmWheel-5200)/520,0,1);
    const peakNm=109*(1+.035*upgrades.engine)*(.73+.27*Math.max(0,1-Math.abs(s.rpm-3300)/2700));
    let driveNm=gas*peakNm*ratio*.86*tractionCut*(shiftTime>0?.13:1)*(rev?-1:1);
    if(gas<.06&&Math.abs(u)>.4)driveNm-=Math.sign(u)*(5+.002*Math.max(0,s.rpm-900))*ratio*.78;
    let fY=-supported*G,pitchM=cargo*G*.74,rollM=0,fX=0,fZ=0,yawM=0,mud=0,water=0,touch=0;
    const P=Math.sin(s.pitch),L=Math.sin(s.roll);
    for(let i=0;i<4;i++){
      const w=wheels[i];sample(w,i);mud+=w.mud;water+=w.water;
      // Soft material supports the tyre below the visible surface; driven wheelspin excavates a shallow rut.
      const slow=1/(1+.18*absU),wheelspin=clamp(Math.abs(w.omega*R-w._u)/4,0,1);
      const sinkTarget=(1-clamp(w.rutDepth/.18,0,.76))*(1-.20*tires)*w.mud*w.mud*(.021+slow*(.052+.065*wheelspin+.018*clamp(w.water/.4,0,1)));
      if(w._bridge)w.sink=0; // A rigid deck immediately supports the wheel; no inherited soft-soil sink.
      else w.sink+=(sinkTarget-w.sink)*(1-Math.exp(-dt*(sinkTarget>w.sink?2.5:5)));
      const gy=w.groundY-w.sink,mount=s.y+P*FS[i]-L*XS[i];
      const raw=gy+RIDE+lift+REST[i]/kSpring-mount;
      const vel=clamp((raw-w._raw)/dt,-3.0,3.0);w._raw=raw;
      const c=Math.max(0,raw),over=Math.max(0,c-(.162+.012*upgrades.suspension));
      w.springVelocity=c>0?vel:0;w.contact=raw>=-.002;
      w.travel=clamp(raw,0,MAX_BUMP+upgrades.suspension*.012);w.compression=w.travel-REST[i]/kSpring;
      w.y=w.contact?gy+R:mount-(RIDE-R+lift+REST[i]/kSpring);
      const damp=vel>=0?2250:3150;
      w.normalLoad=w.contact?clamp(K[i]*kSpring*c+damp*kDamp*vel+520000*over*over,0,15500):0;
      if(w.contact)touch++;
      // Ackermann on the front axle; common steer + independent inner/outer radian angles.
      let turn=0;if(i<2&&Math.abs(delta)>.0001){const r=WB/Math.tan(Math.abs(delta));turn=Math.sign(delta)*Math.atan(WB/Math.max(.9,r-Math.sign(delta)*XS[i]));}
      w.steer=-turn;w._sn=Math.sin(s.yaw-turn);w._cs=Math.cos(s.yaw-turn);
      const vx=s.vx+s.yawRate*w._wz,vz=s.vz-s.yawRate*w._wx;
      w._u=-vx*w._sn-vz*w._cs;w._v=vx*w._cs-vz*w._sn;
    }
    // Axle anti-roll transfers load but cannot pull an airborne tyre down through the ground.
    for(const i of [0,2]){const a=wheels[i],b=wheels[i+1];if(a.contact&&b.contact){
      const k=(i===0?7000:4400)*(a.travel-b.travel),load=clamp(k,-a.normalLoad,b.normalLoad);
      a.normalLoad+=load;b.normalLoad-=load;}}
    const hf=(wheels[0].groundY+wheels[1].groundY)/2,hr=(wheels[2].groundY+wheels[3].groundY)/2;
    const du=clamp((hf-hr)/WB,-.85,.85),dv=clamp(((wheels[1].groundY-wheels[0].groundY)/1.365+(wheels[3].groundY-wheels[2].groundY)/1.321)*.5,-.85,.85);
    let slip=0;const stepT=dt/WHEEL_I;
    for(let i=0;i<4;i++){
      const w=wheels[i],rear=i>=2,load=w.normalLoad;
      // Torque is split equally by the open rear differential. No front axle drive torque.
      const tq=rear?driveNm*.5:0;
      const free=w.omega+tq*stepT,brNm=brake*(rear?445:810)+(rear?hb*950:0),brImpulse=brNm*stepT;
      const braked=toward(free,0,brImpulse),resBr=Math.max(0,brImpulse-Math.abs(free));
      const rel=braked*R-w._u;
      const wet=clamp(w.water/.70,0,1),rut=clamp(w.rutDepth/.19,0,1),loose=w.mud;
      const rubber=1+tires*(.52*loose-.035*(1-loose)); // road tyres retain a small advantage on hard dry track.
      const mu=clamp(w._grip*rubber*(1-.17*wet)*(1-.105*s.wetness)*(1-.10*loose*wheelspinFactor(rel))*(1-.23*rut*(1-.48*tires)),.065,1.45);
      const maxF=load*mu;
      const stiff=4100*(1-.45*w.mud),long=stiff*rel/(1+dt*stiff*((braked===0&&resBr>.01?0:R*R/WHEEL_I)+1/(.27*effective)));
      const corner=-load*mu*4.8*Math.atan2(w._v,Math.max(Math.abs(w._u),2.6));
      // An elliptical tyre force limit shares the available grip between braking and turning.
      const lat=corner*(rear&&hb?.50:1),ellipse=Math.hypot(long,lat/.95);
      const scalar=ellipse>maxF&&ellipse>0?maxF/ellipse:1;
      const F=long*scalar,side=lat*scalar;
      w.omega=toward(braked-F*R*stepT,0,resBr);w.omega*=Math.exp(-dt*(load<1?.43:.012));w.omega=clamp(w.omega,-195,195);
      w.spin-=w.omega*dt;
      w.slipRatio=clamp((w.omega*R-w._u)/Math.max(1.1,Math.abs(w._u)),-4,4);
      w.slip=cap1(Math.max(Math.abs(w.slipRatio)*.70,Math.abs(w._v)/(2+Math.abs(w._u))));w.traction=mu;
      slip=Math.max(slip,rear?w.slip:w.slip*.7);
      const digging=clamp(w.sink/.11,0,1.3);
      const resist=-load*(.014+(.059*w.mud+.053*w.mud*digging+.064*rut)*(1-.2*tires)+.093*wet)*smooth(w._u/.29);
      const add=F+resist;
      const wx=-w._sn*add+w._cs*side,wz=-w._cs*add-w._sn*side;
      fX+=wx;fZ+=wz;yawM+=w._wz*wx-w._wx*wz;
      fY+=load;pitchM+=load*FS[i]+(wx*pose.fx+wz*pose.fz)*.49;rollM-=load*XS[i]+(wx*pose.rx+wz*pose.rz)*.49;
    }
    mud*=.25;water*=.25;s.slip=slip;s.mud=mud;s.water=water;s.grounded=touch;
    s.surface=water>.14?'water':mud>.42?'mud':'dirt';
    const gs=supported*G/(1+du*du+dv*dv)*touch*.25;
    fX-=gs*(du*pose.fx+dv*pose.rx);fZ-=gs*(du*pose.fz+dv*pose.rz);
    // Optional two-way hitch reaction at rear. With no follower-force provider use mass/rolling resistance, never both.
    if(coupled){const hm=Math.hypot(pull.x,pull.z),k=hm>10400?10400/hm:1,tx=pull.x*k,tz=pull.z*k;
      fX+=tx;fZ+=tz;yawM+=-1.82*(pose.fz*tx-pose.fx*tz);}
    else if(tow>0){const dr=-tow*G*(.021+.070*mud+.07*water)*smooth(u/.32);fX+=dr*pose.fx;fZ+=dr*pose.fz;}
    const drag=(.52+12*water+2*mud)*absV;
    fX-=s.vx*drag;fZ-=s.vz*drag;
    // A taut line can only pull to an actual anchor; it is not a forward-speed bonus.
    const anc=input.winchAnchor;s.winching=false;s.winchForce=0;s.winchAnchor=null;
    if(input.winch&&anc&&Number.isFinite(anc.x+anc.z)){
      const ox=(s.x+1.65*pose.fx),oz=(s.z+1.65*pose.fz),dx=anc.x-ox,dz=anc.z-oz,d=Math.hypot(dx,dz);
      if(d>1.15&&d<=28+upgrades.winch*4){const nx=dx/d,nz=dz/d,closing=s.vx*nx+s.vz*nz;
        const pull=clamp((1.7-closing)*2950*(1+.20*upgrades.winch),0,5100*(1+.29*upgrades.winch))*clamp((d-1.15)/1.6,0,1);
        if(pull>1){fX+=nx*pull;fZ+=nz*pull;yawM+=(1.65*pose.fz*nx-1.65*pose.fx*nz)*pull;
          s.winching=true;s.winchForce=pull;s.winchAnchor=anc;}}
    }
    // Static parking friction holds on a grade; don't introduce regularized-tyre creep below walking pace.
    // Only contact patches with braking torque reserve count, and a taut winch may still move the car.
    const hold=brake>.40||hb>0;
    const staticGrip=hold?wheels.reduce((sum,w,i)=>sum+w.normalLoad*w.traction*(brake>.40?brake:(i>=2?1:0)),0):0;
    const park=hold&&touch===4&&absV<.18&&Math.abs(s.yawRate)<.22&&gas<.08&&!s.winching&&supported*G*Math.hypot(du,dv)<.93*staticGrip;
    s.vx+=dt*fX/effective;s.vz+=dt*fZ/effective;
    if(park){s.vx=0;s.vz=0;s.yawRate=0;yawM=0;for(const w of wheels)w.omega=0;}
    s.vy+=dt*clamp(fY/supported-.22*s.vy,-18,45);s.y+=s.vy*dt;
    s.pitchRate+=dt*clamp(pitchM/(IP*(supported/MASS))-1.1*s.pitchRate,-23,23);s.rollRate+=dt*clamp(rollM/(IR*(supported/MASS))-1.6*s.rollRate,-40,40);
    s.pitch=clamp(s.pitch+s.pitchRate*dt,-.80,.80);s.roll=clamp(s.roll+s.rollRate*dt,-.83,.83);
    if(Math.abs(s.pitch)>.795)s.pitchRate*=.8;if(Math.abs(s.roll)>.825)s.rollRate*=.8;
    s.yawRate+=dt*(yawM/(IY*inertial)-.14*s.yawRate);s.yawRate=clamp(s.yawRate,-3.25,3.25);
    s.yaw=wrap(s.yaw+s.yawRate*dt);s.heading=s.yaw;s.x+=s.vx*dt;s.z+=s.vz*dt;
    orient();checkCollision();
    for(let i=0;i<4;i++){const w=wheels[i];w.x=s.x+XS[i]*pose.rx+FS[i]*pose.fx;w.z=s.z+XS[i]*pose.rz+FS[i]*pose.fz;
      w.y=s.y+Math.sin(s.pitch)*FS[i]-Math.sin(s.roll)*XS[i]-(RIDE-R+lift)+w.compression;}
    s.speed=s.vx*pose.fx+s.vz*pose.fz;s.speedAbs=Math.hypot(s.vx,s.vz);s.speedKmh=Math.abs(s.speed)*3.6;
    s.distance+=s.speedAbs*dt;s.travelled=s.distance;s.verticalG=clamp(1+fY/(supported*G),0,6);
    // Contacts excavate persistent soil at 12 Hz of simulation time, decoupled from render FPS.
    s.rutDepth=(wheels[0].rutDepth+wheels[1].rutDepth+wheels[2].rutDepth+wheels[3].rutDepth)*.25;
    s.maxRutDepth=Math.max(wheels[0].rutDepth,wheels[1].rutDepth,wheels[2].rutDepth,wheels[3].rutDepth);
    if(++markTick>=10){markTick=0;const f=terrain.mudField;if(f){f.begin();
      for(const w of wheels){if(w.contact&&!w._bridge&&w.normalLoad>40){
        f.stamp({x:w.x,z:w.z,prevX:w._prevMarkX,prevZ:w._prevMarkZ,yaw:s.yaw+w.steer,soil:w.mud,load:w.normalLoad,slip:w.slip,water:w.water,width:.180+.030*tires,dt:10*DT});
        w._prevMarkX=w.x;w._prevMarkZ=w.z;
      }else {w._prevMarkX=NaN;w._prevMarkZ=NaN;}}f.end();}}
    s.wheelSpin=(wheels[2].spin+wheels[3].spin)*.5;
    stuckTime=gas>.55&&s.speedAbs<1&&mud>.42?Math.min(7,stuckTime+dt):Math.max(0,stuckTime-dt*2);
    s.stuck=clamp((stuckTime-1)/3,0,1);s.needsRecovery=s.stuck>.72||Math.abs(s.roll)>.62;
    if(s.time-lastSafe>2.5&&mud<.38&&water<.12&&touch===4&&Math.abs(s.roll)<.21&&Math.abs(s.pitch)<.31&&hitGuard<=0){safe={x:s.x,z:s.z,yaw:s.yaw};lastSafe=s.time;}
    if(!Number.isFinite(s.x+s.y+s.z+s.yaw+s.vx+s.vz+s.pitch+s.roll))recover();
  }
  function wheelspinFactor(rel){return Math.min(1,Math.abs(rel)/4);}
  function update(realDt,input={}){
    s.collision=false;acc+=clamp(n(realDt),0,.25);
    while(acc+1e-10>=DT){acc-=DT;if(acc<0)acc=0;tick(input);}
    return s;
  }
  reset(start);
  return Object.freeze({state:s,spec:vehicleSpec,step:update,update,reset,recover,setUpgrades});
}
export const createPhysics=createVehiclePhysics;
