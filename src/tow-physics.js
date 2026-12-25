/* Original planar hitch / flexible tow rope with follower inertia, wheels and obstacle contacts.
   Both towed bodies retain their own world position; no teleport-to-player follower constraint. */
const G=9.81,STEP=1/120,clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),num=(v,d=0)=>Number.isFinite(v)?v:d;
const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
export function createTowPhysics(terrain,spawn={},opts={}){
 const car=opts.kind==='car',kind=car?'car':'trailer',mass=clamp(num(opts.massKg,car?1050:465),90,1800),ride=car?.60:.50;
 const eye=car?1.74:2.40,rearHitch=1.93,inertia=mass*(car?1.42:1.18),width=car?.68:.79;
 const pts=car?[[-width,1.145],[width,1.145],[-width,-1.279],[width,-1.279]]:[[-width,-.10],[width,-.10]];
 const wheels=pts.map(([x,f])=>({localX:x,localZ:-f,x:0,y:0,z:0,spin:0,steer:0,compression:0,contact:true,slip:0,normalLoad:mass*G/pts.length,radius:car?.295:.32,previousX:NaN,previousZ:NaN}));
 const s={kind,massKg:mass,x:0,y:0,z:0,yaw:0,heading:0,pitch:0,roll:0,attached:false,tension:0,separation:0,restLength:0,travelled:0,distance:0,wheelSpin:0,steer:0,speed:0,speedAbs:0,speedKmh:0,vx:0,vz:0,yawRate:0,wheels,slip:0,mud:0,water:0,collisionCount:0,stuck:false,
  hitch:{x:0,y:0,z:0},attachment:{x:0,y:0,z:0},reaction:{x:0,z:0},lastDetach:''};s.followerHitch=s.hitch;s.playerHitch=s.attachment;
 let acc=0,collCool=0,bogTime=0,mark=0,lastP=null;
 const g=(x,z)=>terrain.sample?.(x,z)||{height:num(terrain.height?.(x,z)),mud:0,water:0,grip:.85};
 function anchors(p){const fx=-Math.sin(s.yaw),fz=-Math.cos(s.yaw),pyaw=num(p.yaw,num(p.heading));
  s.hitch.x=s.x+eye*fx;s.hitch.z=s.z+eye*fz;s.hitch.y=s.y-(car?.18:.09)+eye*Math.sin(s.pitch);
  s.attachment.x=p.x+rearHitch*Math.sin(pyaw);s.attachment.z=p.z+rearHitch*Math.cos(pyaw);
  s.attachment.y=num(p.y,num(terrain.height?.(p.x,p.z))+.6)-.19-rearHitch*Math.sin(num(p.pitch));s.separation=Math.hypot(s.hitch.x-s.attachment.x,s.hitch.z-s.attachment.z);}
 function stance(dt,init=false){const fx=-Math.sin(s.yaw),fz=-Math.cos(s.yaw),rx=-fz,rz=fx;
  let left=0,right=0,front=0,back=0,hy=0,mu=0,wa=0;for(const w of wheels){const f=-w.localZ;w.x=s.x+w.localX*rx+f*fx;w.z=s.z+w.localX*rz+f*fz;const q=g(w.x,w.z);
   w._q=q;const h=num(q.height);hy+=h;mu+=num(q.mud);wa+=num(q.water);w.y=h+w.radius;w.steer=(car&&f>0)?s.steer:0;
   if(w.localX<0)left+=h;else right+=h;if(f>0)front+=h;else back+=h;}
  const n=wheels.length,lat=(left-right)/(n/2)/(width*2);let longitud;
  if(car)longitud=(front-back)/2/2.424;else{const ah=g(s.x+fx*.99,s.z+fz*.99),bh=g(s.x-fx*.99,s.z-fz*.99);longitud=(num(ah.height)-num(bh.height))/1.98;}
  const m=init?1:1-Math.exp(-dt*12),y=ride+hy/n+(car?.067:.10)*longitud;
  s.y+=(y-s.y)*m;s.pitch+=(clamp(Math.atan(longitud),-.7,.7)-s.pitch)*m;s.roll+=(clamp(Math.atan(lat),-.60,.60)-s.roll)*m;
  s.mud=mu/n;s.water=wa/n;return {du:longitud,dv:-lat};}
 function reset(pos=spawn){Object.assign(s,{x:num(pos.x),z:num(pos.z),yaw:num(pos.yaw,num(pos.heading)),vx:0,vz:0,yawRate:0,pitch:0,roll:0,tension:0,attached:false,travelled:0,distance:0,wheelSpin:0,steer:0,separation:0,restLength:0,speed:0,speedAbs:0,speedKmh:0,collisionCount:0,lastDetach:'',stuck:false});s.heading=s.yaw;acc=0;bogTime=0;collCool=0;mark=0;lastP=null;s.reaction.x=s.reaction.z=0;for(const w of wheels){w.spin=0;w.previousX=w.previousZ=NaN;}stance(0,true);s.hitch.x=s.x-eye*Math.sin(s.yaw);s.hitch.z=s.z-eye*Math.cos(s.yaw);s.hitch.y=s.y-(car?.18:.09);return s;}
 function detach(reason='manual'){s.attached=false;s.lastDetach=reason;s.tension=0;s.reaction.x=s.reaction.z=0;s.vx=s.vz=s.yawRate=s.speed=s.speedAbs=s.speedKmh=0;s.stuck=false;lastP=null;acc=0;return true;}
 function attach(p){if(!p||!Number.isFinite(p.x+p.z))return false;if(s.attached)return true;anchors(p);
  if(s.separation>(car?8.5:9))return false;s.attached=true;s.restLength=car?clamp(s.separation,3.2,5.6):s.separation;
  s.lastDetach='';for(const w of wheels)w.previousX=w.previousZ=NaN;acc=0;lastP={x:p.x,y:num(p.y,s.y),z:p.z,yaw:num(p.yaw,num(p.heading)),pitch:num(p.pitch)};return true;}
 function contact(x,z,r,radX,radZ,obj){if(!obj)return;const ox=num(obj.x,NaN),oz=num(obj.z,NaN),rr=num(obj.r,num(obj.radius));if(!Number.isFinite(ox+oz))return;
  let dx=x-ox,dz=z-oz,d=Math.hypot(dx,dz),depth=r+rr-d;if(depth<=0)return;if(d<.0001){dx=Math.cos(s.yaw);dz=-Math.sin(s.yaw);d=1;}const nx=dx/d,nz=dz/d;
  s.x+=nx*(depth+.001);s.z+=nz*(depth+.001);const lever=radZ*nx-radX*nz,rel=(s.vx-num(obj.vx))*nx+(s.vz-num(obj.vz))*nz+s.yawRate*lever;
  if(rel<0){const j=-1.02*rel/(1/mass+lever*lever/inertia);s.vx+=nx*j/mass;s.vz+=nz*j/mass;s.yawRate+=j*lever/inertia;if(rel<-.7&&collCool<=0){s.collisionCount++;collCool=.5;}}}
 function tick(p,pvx,pvz){const dt=STEP,fx=-Math.sin(s.yaw),fz=-Math.cos(s.yaw),rx=-fz,rz=fx;
  anchors(p);const d=s.separation;if(d>27){detach('distance');return;}collCool=Math.max(0,collCool-dt);
  if(!car)s.restLength=Math.max(.07,s.restLength-dt*1.75);const nx=(s.attachment.x-s.hitch.x)/Math.max(.001,d),nz=(s.attachment.z-s.hitch.z)/Math.max(.001,d),lever=eye*(fz*nx-fx*nz);
  const relative=(pvx-s.vx)*nx+(pvz-s.vz)*nz-s.yawRate*lever;
  const spring=car?4300:11500,damping=car?1750:2700;let pull=clamp((d-s.restLength)*spring+relative*damping,0,car?8700:8200);
  if(car&&d<s.restLength-.035)pull=0;s.tension=pull;const tx=nx*pull,tz=nz*pull;s.reaction.x=-tx;s.reaction.z=-tz;
  const slopes=stance(dt);let Fx=tx,Fz=tz,M=lever*pull;
  const GS=mass*G/(1+slopes.du*slopes.du+slopes.dv*slopes.dv);Fx-=GS*(slopes.du*fx+slopes.dv*rx);Fz-=GS*(slopes.du*fz+slopes.dv*rz);
  const signed=s.vx*fx+s.vz*fz,fwdAngle=Math.atan2(-nx,-nz),angleTo=angle(fwdAngle-s.yaw);
  s.steer=car?clamp(angleTo,-.40,.40)*clamp(pull/1100,0,1):0;
  for(const w of wheels){const f=-w.localZ,ox=w.localX*rx+f*fx,oz=w.localX*rz+f*fz;
   const head=s.yaw+((car&&f>0)?s.steer:0),sn=Math.sin(head),cs=Math.cos(head),ux=s.vx+s.yawRate*oz,uz=s.vz-s.yawRate*ox;
   const u=-ux*sn-uz*cs,v=ux*cs-uz*sn,q=w._q||{},soil=clamp(num(q.mud),0,1),depth=clamp(num(q.rutDepth),0,.22),water=clamp(num(q.water),0,1),load=mass*G/wheels.length,gri=clamp(num(q.grip,.8)*(1-.13*water),.08,1.3);
   const side=clamp(-v*load*1.48/Math.max(1.1,Math.abs(u)*.3),-load*gri,load*gri),roll=-Math.tanh(u/.4)*load*(.022+.071*soil+.11*water+.24*depth);
   const wx=-sn*roll+cs*side,wz=-cs*roll-sn*side;Fx+=wx;Fz+=wz;M+=oz*wx-ox*wz;w.spin-=u/w.radius*dt;w.slip=clamp(Math.abs(v)/(1.4+Math.abs(u)),0,1);w.normalLoad=load;}
  const drag=.5+.9*s.water,abs=Math.hypot(s.vx,s.vz);s.vx+=(Fx-drag*abs*s.vx)*dt/mass;s.vz+=(Fz-drag*abs*s.vz)*dt/mass;
  s.yawRate=clamp(s.yawRate+(M/inertia-.42*s.yawRate)*dt,-2.4,2.4);s.yaw=angle(s.yaw+s.yawRate*dt);s.heading=s.yaw;s.x+=s.vx*dt;s.z+=s.vz*dt;
  const pf=-Math.sin(p.yaw),pz=-Math.cos(p.yaw);for(const f of (car?[-1.11,0,1.07]:[-.83,0,.57])){
   const ox=fx*f,oz=fz*f,cx=s.x+ox,cz=s.z+oz,r=car?.79:.84;contact(cx,cz,r,ox,oz,terrain.collide?.(cx,cz,r));
   for(const ofst of [-1.03,1.02])contact(s.x+ox,s.z+oz,r,ox,oz,{x:p.x+pf*ofst,z:p.z+pz*ofst,r:.79,vx:pvx,vz:pvz});}
  const bounds=terrain.bounds;if(bounds){const xx=clamp(s.x,num(bounds.minX,-598)+1,num(bounds.maxX,598)-1),zz=clamp(s.z,num(bounds.minZ,-598)+1,num(bounds.maxZ,598)-1);if(xx!==s.x){s.x=xx;s.vx=0;}if(zz!==s.z){s.z=zz;s.vz=0;}}
  s.speed=s.vx*fx+s.vz*fz;s.speedAbs=Math.hypot(s.vx,s.vz);s.speedKmh=Math.abs(s.speed)*3.6;s.travelled+=s.speedAbs*dt;s.distance=s.travelled;s.wheelSpin=wheels[0].spin;
  bogTime=pull>2500&&s.speedAbs<.8?bogTime+dt:Math.max(0,bogTime-2*dt);s.stuck=bogTime>1.7;
  if(++mark>=10&&terrain.mudField){mark=0;const mf=terrain.mudField;mf.begin();for(const w of wheels){const q=w._q;if(q&&!q.onBridge){mf.stamp({x:w.x,z:w.z,prevX:w.previousX,prevZ:w.previousZ,yaw:s.yaw,load:w.normalLoad,soil:q.mud,water:q.water,slip:w.slip,width:.19,dt:10*dt});w.previousX=w.x;w.previousZ=w.z;}else w.previousX=w.previousZ=NaN;}mf.end();}
 }
 function step(dt,p){if(!s.attached||!p||!Number.isFinite(p.x+p.z))return s;dt=clamp(num(dt),0,.25);if(dt<=0)return s;
  if(lastP&&Math.hypot(lastP.x-p.x,lastP.z-p.z)>22){detach('player-reset');return s;}
  const l=lastP||p,dx=p.x-l.x,dz=p.z-l.z,dy=num(p.y,s.y)-num(l.y,s.y),pyaw=num(p.yaw,num(p.heading)),da=angle(pyaw-num(l.yaw,pyaw)),pit=num(p.pitch);
  let frac=STEP-acc;acc+=dt;while(s.attached&&acc+1e-10>=STEP){acc=Math.max(0,acc-STEP);const f=clamp(frac/dt,0,1);tick({x:l.x+dx*f,y:num(l.y,s.y)+dy*f,z:l.z+dz*f,yaw:angle(num(l.yaw,pyaw)+da*f),pitch:pit},dx/dt,dz/dt);frac+=STEP;}
  if(s.attached){anchors(p);lastP={x:p.x,y:num(p.y,s.y),z:p.z,yaw:pyaw,pitch:pit};}return s;}
 reset(spawn);return {state:s,attach,detach,step,update:step,reset};
}
