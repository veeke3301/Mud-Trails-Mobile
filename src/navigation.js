// Original, offline topographic map and road-connected shortest paths.
export function createNavigation(terrain){
 const B=terrain.bounds,SZ=768,range=B.maxX-B.minX,roads=terrain.roads||[],pois=terrain.pois||[];
 const xpx=x=>(x-B.minX)/range*SZ,zpx=z=>(z-B.minZ)/range*SZ;
 const nodes=[],keys=new Map();function node(p){const key=Math.round(p.x*20)+':'+Math.round(p.z*20);if(keys.has(key))return keys.get(key);const i=nodes.length;keys.set(key,i);nodes.push({x:p.x,z:p.z,links:[]});return i}
 for(const road of roads){let pre=null;for(const p of road){let i=node(p);if(pre!==null&&i!==pre){let dist=Math.hypot(nodes[pre].x-p.x,nodes[pre].z-p.z);nodes[pre].links.push([i,dist]);nodes[i].links.push([pre,dist]);}pre=i}}
 function nearest(p){let d=Infinity,n=-1;for(let i=0;i<nodes.length;i++){const q=nodes[i],v=(q.x-p.x)**2+(q.z-p.z)**2;if(v<d){d=v;n=i}}return n}
 const pathCache=new Map();function toward(target,blocked=-1){if(!target)return null;if(blocked<0&&pathCache.has(target.id))return pathCache.get(target.id);const root=nearest(target),next=new Int32Array(nodes.length).fill(-1),dist=new Float64Array(nodes.length).fill(Infinity),heap=[];
 function push(j,d){let k=heap.length;heap.push([j,d]);while(k>0){let h=(k-1)>>1;if(heap[h][1]<=d)break;heap[k]=heap[h];k=h}heap[k]=[j,d]}
 function pop(){const r=heap[0],v=heap.pop();if(heap.length){let k=0;while(true){let c=k*2+1;if(c>=heap.length)break;if(c+1<heap.length&&heap[c+1][1]<heap[c][1])c++;if(heap[c][1]>=v[1])break;heap[k]=heap[c];k=c}heap[k]=v}return r}
 if(root>=0){push(root,0);dist[root]=0}while(heap.length){const [i,d]=pop();if(d!==dist[i])continue;for(const [j,len] of nodes[i].links)if(j!==blocked&&dist[j]>d+len){dist[j]=d+len;next[j]=i;push(j,d+len)}}const t={root,next,dist};if(blocked<0)pathCache.set(target.id,t);return t}
 const base=document.createElement('canvas');base.width=base.height=SZ;const g=base.getContext('2d'),terrainTile=document.createElement('canvas'),N=180;terrainTile.width=terrainTile.height=N;const tctx=terrainTile.getContext('2d'),im=tctx.createImageData(N,N);
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){let x=B.minX+(i+.5)/N*range,z=B.minZ+(j+.5)/N*range;const h=terrain.ground(x,z),h1=terrain.ground(x+3,z+1),v=12*Math.max(-1,Math.min(1,(h-h1)*.45)),line=Math.abs((h+1000)%5-2.5)<.22?5:0,k=(j*N+i)*4;im.data[k]=40+h*.29+v+line;im.data[k+1]=57+h*.32+v+line;im.data[k+2]=43+h*.24+v+line;im.data[k+3]=255;if(Math.abs(x-245)<95&&Math.abs(z-6)<95&&terrain.sample(x,z).water>.15){im.data[k]=49;im.data[k+1]=84;im.data[k+2]=83}}
 tctx.putImageData(im,0,0);g.drawImage(terrainTile,0,0,SZ,SZ);
 g.strokeStyle='#aebf9f25';g.lineWidth=1;for(let i=0;i<=12;i++){let n=i/12*SZ;g.beginPath();g.moveTo(n,0);g.lineTo(n,SZ);g.moveTo(0,n);g.lineTo(SZ,n);g.stroke()}
 function roadsAt(width,color){g.strokeStyle=color;g.lineWidth=width;g.lineJoin=g.lineCap='round';for(const line of roads){g.beginPath();line.forEach((p,i)=>i?g.lineTo(xpx(p.x),zpx(p.z)):g.moveTo(xpx(p.x),zpx(p.z)));g.stroke()}}
 roadsAt(6,'#242a22');roadsAt(3.5,'#ab9370');
 let latest=[],length=0,curId=null,cx=1e6,cz=1e6;
 let pinned=null,towing=false;
 function planFromNose(p,target){
   if(!p||!target)return null;const first=nearest(p),end=nearest(target);if(first<0||first===end)return null;
   const avoidUturn=toward(target,first),fx=-Math.sin(p.yaw||0),fz=-Math.cos(p.yaw||0);
   const choices=nodes[first].links.flatMap(([j,len])=>{const n=nodes[j],k=nodes[first],dot=((n.x-k.x)*fx+(n.z-k.z)*fz)/Math.max(.01,len);
    return dot>.05&&Number.isFinite(avoidUturn.dist[j])?[{j,score:avoidUturn.dist[j]+(1-dot)*90}]:[]}).sort((a,b)=>a.score-b.score);
   if(!choices.length)return null;let i=choices[0].j,a=[nodes[first]],limit=0;
   while(i>=0&&limit++<nodes.length){a.push(nodes[i]);if(i===end)break;i=avoidUturn.next[i]}
   if(i!==end)return null;return {id:target.id,a,n:0};
 }
 function setTow(v,p,target){towing=!!v;pinned=towing?planFromNose(p,target):null;curId=null;}
 function route(p,target){if(!target){latest=[];length=0;curId=null;return}if(curId===target.id&&Math.hypot(cx-p.x,cz-p.z)<5)return;curId=target.id;cx=p.x;cz=p.z;if(towing&&pinned&&pinned.id===target.id){
   let best=pinned.n,err=Infinity;for(let j=Math.max(0,pinned.n-4);j<Math.min(pinned.a.length,pinned.n+27);j++){let v=pinned.a[j],d=(v.x-p.x)**2+(v.z-p.z)**2;if(d<err){err=d;best=j}}
   if(err<28*28){pinned.n=best;latest=[{x:p.x,z:p.z},...pinned.a.slice(best).map(n=>({x:n.x,z:n.z})),{x:target.x,z:target.z}];length=0;for(let j=1;j<latest.length;j++)length+=Math.hypot(latest[j].x-latest[j-1].x,latest[j].z-latest[j-1].z);return}
   pinned=null;
  }
  const data=toward(target);let i=nearest(p);latest=[{x:p.x,z:p.z}];let count=0;while(i>=0&&count++<nodes.length){const n=nodes[i];latest.push({x:n.x,z:n.z});if(i===data.root)break;i=data.next[i]}
 latest.push({x:target.x,z:target.z});length=0;for(let i=1;i<latest.length;i++)length+=Math.hypot(latest[i].x-latest[i-1].x,latest[i].z-latest[i-1].z)}
 function render(canvas,p,target,large){const ctx=canvas.getContext('2d'),W=canvas.width,H=canvas.height;ctx.clearRect(0,0,W,H);ctx.fillStyle='#1b2b25';ctx.fillRect(0,0,W,H);
 let scale=large?Math.min(W,H)*.93/range:W/168,ox=large?(W-range*scale)*.5-B.minX*scale:W/2-p.x*scale,oz=large?(H-range*scale)*.5-B.minZ*scale:H/2-p.z*scale;
 const X=x=>ox+x*scale,Y=z=>oz+z*scale;ctx.drawImage(base,X(B.minX),Y(B.minZ),range*scale,range*scale);
 if(latest.length){ctx.beginPath();ctx.strokeStyle=large?'#edb272':'#f1b56d';ctx.lineJoin=ctx.lineCap='round';ctx.lineWidth=large?3.8:4.2;latest.forEach((q,i)=>i?ctx.lineTo(X(q.x),Y(q.z)):ctx.moveTo(X(q.x),Y(q.z)));ctx.stroke()}
 for(const q of pois){const x=X(q.x),y=Y(q.z),active=target?.id===q.id;if(x<0||y<0||x>W||y>H)continue;ctx.fillStyle=active?'#f3ae66':'#cbd7be';ctx.strokeStyle='#223426';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,large?(active?7:5.3):(active?6:3.7),0,Math.PI*2);ctx.fill();ctx.stroke();if(large){ctx.fillStyle='#18221c';ctx.font='bold 15px system-ui';ctx.lineWidth=3;ctx.strokeText(q.name,x+9,y-5);ctx.fillStyle='#e9ebd8';ctx.fillText(q.name,x+9,y-5)}}
 ctx.save();ctx.translate(X(p.x),Y(p.z));ctx.rotate(-p.yaw);ctx.fillStyle='#f0f6dd';ctx.strokeStyle='#0b2422';ctx.lineWidth=2.8;ctx.beginPath();ctx.moveTo(0,-10);ctx.lineTo(6.7,7);ctx.lineTo(0,4);ctx.lineTo(-6.7,7);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
 ctx.fillStyle='#f0e8d0';ctx.font=large?'bold 19px system-ui':'bold 12px system-ui';ctx.fillText('С',W-(large?37:17),large?34:15);
 if(large){ctx.fillStyle='#e4ead3';const x=22,y=H-20;ctx.fillRect(x,y-2,100*scale,3);ctx.font='12px system-ui';ctx.fillText('100 м',x,y-7)}
 }
 return {route,render,setTow,get routePoints(){return latest},get distance(){return length}};
}
