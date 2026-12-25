import {makeImportedWagon} from './vehicle-import.js';
/** Mud Trails · original VAZ-2104-inspired wagon mesh, built in metres. No ripped models, images or runtime downloads. */
export function createVehicle(T,options={}){
  const root=new T.Group();root.name='VAZ-2104 by sMoKi · rigged for Mud Trails';
  const body=new T.Group();body.name='Wagon body and cabin';body.position.y=-.60;root.add(body);
  const initialMud=Number.isFinite(options.initialMud)?Math.min(.96,Math.max(.045,options.initialMud)):.045, mud={value:initialMud};let carriedMud=initialMud;
  const M=(c,r=.64,m=.0,o={})=>new T.MeshStandardMaterial({color:c,roughness:r,metalness:m,...o});
  const mats={paint:M(options.color??0xa2ad82,.38,.30,{side:T.DoubleSide}),trim:M(0x22252a,.60,.04),
    chrome:M(0xa4aaac,.28,.63),black:M(0x151719,.85,.02),rubber:M(0x232421,.92),tread:M(0x34322b,.97),
    rims:M(0x989b8f,.42,.47),cabin:M(0x413f32,.90,0,{side:T.DoubleSide}),cloth:M(0x746951,.96),stitch:M(0x9a8b70,.98),
    glass:M(0xa6c4bd,.17,.1,{transparent:true,opacity:.24,side:T.DoubleSide,depthWrite:false}),
    head:M(0xe8dfbd,.24,.22,{emissive:0xffdfa6,emissiveIntensity:.18}),amber:M(0xde7b27,.36,.12),
    brake:M(0xa12b26,.33,.10,{emissive:0xe43720,emissiveIntensity:.10}),white:M(0xe1dfc8,.45,.1),
    darkplate:M(0x383d3c,.50),lensline:M(0xbab794,.38,.15),red:M(0xac6552,.61),marker:M(0xd6d2b3,.62)};
  const {Vector3:V,Matrix4:Mat,Euler,Quaternion,BufferGeometry,Float32BufferAttribute}=T;
  function dirt(mat,wheel=false){
    mat.onBeforeCompile=sh=>{
      sh.uniforms.uWagonMud=mud;
      sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWagonLocal;').replace('#include <begin_vertex>','#include <begin_vertex>\nvWagonLocal=position;');
      sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
        varying vec3 vWagonLocal;uniform float uWagonMud;
        float wagonHash(vec2 p){vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1137,.1379));a+=dot(a,a.yzx+19.27);return fract((a.x+a.y)*a.z);}
        float wagonNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(wagonHash(i),wagonHash(i+vec2(1.,0.)),f.x),mix(wagonHash(i+vec2(0.,1.)),wagonHash(i+vec2(1.,1.)),f.x),f.y);}`)
       .replace('#include <color_fragment>',`#include <color_fragment>
        vec3 wP=vWagonLocal;vec2 uvMud=vec2(wP.z+.28*wP.x,wP.y+.035*wP.z);
        float mudNoisePatch=wagonNoise(uvMud*vec2(8.,15.));float dots=wagonNoise(uvMud*vec2(56.,67.));
        ${wheel?'float coverage=uWagonMud*(.22+.78*mudNoisePatch);':'float rising=.36+.41*uWagonMud+.22*(mudNoisePatch-.5)+.15*(dots-.5); float coverage=uWagonMud*(1.-smoothstep(rising-.075,rising+.08,wP.y));'}
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.096,.061,.033)*(.62+.6*mudNoisePatch+.22*dots),min(.90,coverage));`);
    };mat.customProgramCacheKey=()=>wheel?'mudwheel2':'mudbody2';
  } dirt(mats.paint); dirt(mats.rubber,true); dirt(mats.tread,true);dirt(mats.rims,true);
  // Material bags turn body detail into a few draws instead of one draw per grille bar.
  const cube=new T.BoxGeometry(1,1,1), cyl=new Map();
  function cylinder(N){if(!cyl.has(N))cyl.set(N,new T.CylinderGeometry(1,1,1,N));return cyl.get(N)}
  const tmpP=new V(),tmpN=new V(),nmat=new T.Matrix3(),q=new Quaternion(),mx=new Mat();
  function batches(group){
    const sets=new Map();
    function get(k){if(!sets.has(k))sets.set(k,{p:[],n:[]});return sets.get(k)}
    function geom(k,g,mat){const b=get(k),p=g.attributes.position,n=g.attributes.normal,ix=g.index;nmat.getNormalMatrix(mat);for(let i=0,l=ix?ix.count:p.count;i<l;i++){let j=ix?ix.getX(i):i;tmpP.fromBufferAttribute(p,j).applyMatrix4(mat);tmpN.fromBufferAttribute(n,j).applyMatrix3(nmat).normalize();b.p.push(tmpP.x,tmpP.y,tmpP.z);b.n.push(tmpN.x,tmpN.y,tmpN.z)}}
    function add(k,g,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0){q.setFromEuler(new Euler(rx,ry,rz));mx.compose(new V(x,y,z),q,new V(sx,sy,sz));geom(k,g,mx)}
    function box(k,x,y,z,w,h,d,rx=0,ry=0,rz=0){add(k,cube,x,y,z,w,h,d,rx,ry,rz)}
    function tube(k,a,b,r,n=8){let a0=new V(...a),b0=new V(...b),dir=b0.clone().sub(a0),len=dir.length();if(len<.0001)return;q.setFromUnitVectors(new V(0,1,0),dir.normalize());mx.compose(a0.lerp(b0,.5),q,new V(r,len,r));geom(k,cylinder(n),mx)}
    function tri(k,a,b,c,hint){const norm=new V().crossVectors(new V(...b).sub(new V(...a)),new V(...c).sub(new V(...a))).normalize();if(hint&&norm.dot(new V(...hint))<0){[b,c]=[c,b];norm.negate()}if(norm.lengthSq()<.2)return;const o=get(k);for(const x of [a,b,c]){o.p.push(...x);o.n.push(norm.x,norm.y,norm.z)}}
    function quad(k,a,b,c,d,h){tri(k,a,b,c,h);tri(k,a,c,d,h)}
    function finish(){const out={};for(const [k,b] of sets){const g=new BufferGeometry();g.setAttribute('position',new Float32BufferAttribute(b.p,3));g.setAttribute('normal',new Float32BufferAttribute(b.n,3));g.computeBoundingSphere();const mesh=new T.Mesh(g,mats[k]);mesh.name=group.name+'/'+k;mesh.castShadow=!['glass','lensline','marker','stitch'].includes(k);mesh.receiveShadow=true;if(k==='glass')mesh.renderOrder=2;group.add(mesh);out[k]=mesh}return out}
    return {add,box,tube,quad,tri,finish};
  }
  const outerBatch=batches(body),cabinGroup=new T.Group();cabinGroup.name='Modelled 3D interior';body.add(cabinGroup);
  let b=outerBatch,{box,tube,quad}=b;
  const F=-1.145,R=1.279,Z0=-1.99,Z1=2.085;
  const zSet=[Z0,-1.90,-1.68,-.8,-.69,-.40,.22,.72,.90,1.71,1.97,Z1];
  const archR=.358, archY=.325;
  for(const z of [F,R])for(let j=0;j<=14;j++)zSet.push(z+archR*Math.cos(Math.PI*j/14));
  zSet.sort((a,b)=>a-b);
  function contour(z){let d=Math.min(Math.abs(z-F),Math.abs(z-R));return .301+(d<archR?archY-.301+Math.sqrt(Math.max(0,archR*archR-d*d)):0)}
  function width(z){return .806-.034*Math.max(0,(Math.abs(z-.05)-1.7)/.35)}
  function belt(z){return z<-.79?.898+.042*(z+.79)/1.20:.901-.013*(z+.79)/2.9}
  function side(s,z){const w=width(z),y=belt(z),lo=contour(z);return [[s*(w-.044),lo+.002,z],[s*(w-.012),lo+.036,z],[s*w,.718+.01*Math.cos(z*1.3),z],[s*(w-.004),y-.054,z],[s*(w-.033),y,z]]}
  for(const s of [-1,1]){
    for(let j=1;j<zSet.length;j++){let z=zSet[j-1],z2=zSet[j],a=side(s,z),c=side(s,z2);for(let k=0;k<4;k++)quad('paint',a[k],a[k+1],c[k+1],c[k],[s,0,0]);
      quad('trim',[s*.46,contour(z)-.02,z],a[0],c[0],[s*.46,contour(z2)-.02,z2],[0,-1,0]);
      const w=(width(z)+width(z2))/2; if(Math.min(Math.abs((z+z2)*.5-F),Math.abs((z+z2)*.5-R))>archR+.015)box('trim',s*(w-.028),.337,(z+z2)/2,.032,.05,Math.max(.01,z2-z));
    }
    // Thin pressed arch lip; windows have sills, pillars and glazing, not painted rectangles.
    for(const center of [F,R]){let prev=null;for(let j=0;j<=16;j++){let a=j*Math.PI/16,z=center+archR*Math.cos(a),v=[s*(width(z)-.018),archY+archR*Math.sin(a)+.019,z];if(prev)tube('paint',prev,v,.012,6);prev=v;}box('black',s*.685,.248,center+.356,.181,.195,.030,-.09)}
    let zBreak=[-.66,.23,1.08,1.485];for(const z of zBreak){const w=width(z);let y0=contour(z)+.065;if(z===1.485)continue;tube('trim',[s*(w+.001),y0,z],[s*(w+.002),.723,z+.02],.0045,5);tube('trim',[s*(w+.002),.723,z+.02],[s*(w-.026),.889,z-.011],.0045,5)}
    for(let z of [.125,1.034]){box('black',s*.810,.809,z,.009,.048,.122);box('chrome',s*.818,.815,z,.012,.015,.104)}
    tube('chrome',[s*.796,.774,-1.900],[s*.802,.775,1.958],.008,6);
    for(const [z,d] of [[-.05,1.10],[1.41,.93]])box('trim',s*.791,.897,z,.022,.029,d);
  }
  const hrows=[[Z0,.751,.819],[-1.90,.752,.853],[-.84,.772,.908],[-.72,.773,.924]];
  for(let i=1;i<hrows.length;i++){const q=hrows[i-1],n=hrows[i];quad('paint',[-q[1],q[2],q[0]],[q[1],q[2],q[0]],[n[1],n[2],n[0]],[-n[1],n[2],n[0]],[0,1,0]);}
  for(const s of [-1,1]){tube('paint',[s*.628,.847,-1.86],[s*.585,.917,-.79],.009,6);tube('trim',[s*.716,.859,-1.87],[s*.719,.910,-.78],.004,5)}
  box('black',0,.405,.076,1.23,.19,3.71);box('cabin',0,.432,.62,1.48,.116,2.71);
  // Nose: squared headlamp bowls, corner indicators, recessed seven-bar grille and upright badge.
  box('paint',0,.626,Z0+.045,1.537,.401,.094);box('black',0,.704,Z0-.019,1.497,.244,.040);
  box('trim',0,.698,Z0-.048,.792,.215,.041);
  for(let i=0;i<7;i++)box('chrome',0,.616+i*.026,Z0-.071,.766,.009,.013);
  for(const x of [-.285,-.13,.13,.285])box('black',x,.697,Z0-.076,.009,.165,.012);
  box('chrome',0,.713,Z0-.083,.073,.095,.012);box('red',0,.714,Z0-.092,.049,.066,.008);
  for(const s of [-1,1]){box('chrome',s*.538,.707,Z0-.052,.277,.194,.044);box('head',s*.535,.707,Z0-.079,.248,.164,.019);for(let i=-4;i<5;i++)box('lensline',s*.535+i*.023,.708,Z0-.092,.003,.146,.003);
    box('amber',s*.711,.704,Z0-.049,.078,.152,.024);box('amber',s*.774,.704,Z0+.060,.010,.075,.085);}
  const bump=(z,s)=>{box('chrome',0,.414,z,1.567,.083,.103);box('trim',0,.415,z+s*.056,1.47,.025,.018);for(let x of [-.756,.756])box('trim',x,.414,z-s*.021,.090,.099,.165);for(let x of [-.548,.548])box('trim',x,.417,z+s*.043,.082,.105,.067);box('black',0,.485,z+s*.050,.434,.111,.012);box('white',0,.485,z+s*.059,.412,.091,.008);};bump(-2.009,-1);bump(2.042,1);
  // Plate typography in real geometry (so no remote font, canvas or mipmap assets).
  const ab={'2':'abdeg','1':'bc','0':'abcdef','4':'bcfg'};function digit(ch,x,y,z,k=.024){let ss=ab[ch],w=k,h=k*1.55,t=.005;const p=[['a',x,y+h*.5,w,t],['g',x,y,w,t],['d',x,y-h*.5,w,t],['f',x-w*.5,y+h*.25,t,h*.5],['b',x+w*.5,y+h*.25,t,h*.5],['e',x-w*.5,y-h*.25,t,h*.5],['c',x+w*.5,y-h*.25,t,h*.5]];for(let [n,X,Y,W,H] of p)if(ss.includes(n))box('darkplate',X,Y,z,W,H,.003)}
  for(let [z,d] of [[-2.073,-1],[2.106,1]])for(let i=0;i<4;i++)digit('2104'[i],(i-1.5)*.042*d,.486,z,.027);
  // Long estate greenhouse: front/rear sloping panes and three windows per side.
  const glassGroup=new T.Group();glassGroup.name='Radiused glass and glazing';body.add(glassGroup);const gb=batches(glassGroup);
  const A=[.755,.914,-.753],B=[.656,1.372,-.368],C=[.648,1.392,1.650],D=[.753,.898,1.962];
  function map(p,s){return [s*p[0],p[1],p[2]]}function across(p){return [-p[0],p[1],p[2]]}
  gb.quad('glass',across(A),A,B,across(B),[0,.40,-.85]);
  gb.quad('glass',map(D,-1),D,C,map(C,-1),[0,.35,1]);
  for(const s of [-1,1]){
    const at=(z,y,w)=>[s*w,y,z];
    function windowPanel(loA,loB,topB,topA){gb.quad('glass',loA,loB,topB,topA,[s,0,0]);for(const [a,c] of [[loA,loB],[loB,topB],[topB,topA],[topA,loA]])tube('trim',a,c,.012,6)}
    windowPanel(at(-.708,.915,.755),at(.22,.915,.768),at(.20,1.354,.660),at(-.348,1.344,.662));
    windowPanel(at(.276,.915,.768),at(1.085,.906,.763),at(1.075,1.365,.651),at(.267,1.354,.661));
    windowPanel(at(1.16,.903,.76),at(1.903,.908,.741),at(1.63,1.352,.659),at(1.155,1.364,.650));
    quad('paint',at(-.79,.903,.775),at(-.701,.914,.758),at(-.331,1.362,.657),at(-.405,1.389,.665),[s,.2,-.2]);
    quad('paint',at(.217,.895,.773),at(.280,.895,.773),at(.272,1.375,.657),at(.200,1.375,.658),[s,0,0]);
    quad('paint',at(1.071,.89,.769),at(1.166,.89,.769),at(1.156,1.378,.650),at(1.068,1.378,.650),[s,0,0]);
    quad('paint',at(1.877,.888,.761),at(2.028,.886,.765),at(1.759,1.400,.656),at(1.626,1.379,.655),[s,.2,.4]);
    tube('chrome',at(-.38,1.388,.69),at(1.748,1.403,.675),.012,6);
    tube('trim',at(-.747,.924,.756),at(1.958,.913,.756),.012,6);
    tube('black',at(-.568,.954,.758),at(-.521,.995,.886),.017,7);box('trim',s*.88,1.015,-.532,.132,.080,.068,.05,0,s*.03);box('chrome',s*.88,1.015,-.496,.118,.062,.003);
  }
  const roof=[[-.413,.590,1.371],[-.32,.674,1.413],[.14,.681,1.427],[1.568,.666,1.437],[1.748,.620,1.405]];
  for(let i=1;i<roof.length;i++){const [za,wa,ya]=roof[i-1],[zb,wb,yb]=roof[i];for(const side of [-1,1]){quad('paint',[0,ya+.017,za],[side*wa*.86,ya+.008,za],[side*wb*.86,yb+.008,zb],[0,yb+.017,zb],[0,1,0]);quad('paint',[side*wa*.86,ya+.008,za],[side*wa,ya-.018,za],[side*wb,yb-.018,zb],[side*wb*.86,yb+.008,zb],[side*.2,1,0]);}}
  // Roof pressings, rain channels and hatch surround; rear lamps use the upright estate layout.
  for(let x=-.43;x<=.44;x+=.215)tube('paint',[x,1.440,.01],[x,1.451,1.48],.008,6);
  quad('paint',[-.752,.345,2.056],[.752,.345,2.056],[.75,.883,2.059],[-.75,.883,2.059],[0,0,1]);
  quad('paint',[-.751,.88,2.059],[.751,.88,2.059],D,across(D),[0,.35,1]);
  for(const s of [-1,1]){tube('trim',map(B,s),map(A,s),.014,8);tube('trim',map(C,s),map(D,s),.014,8);tube('trim',[-s*.645,.481,2.059],[-s*.645,.845,2.064],.0055,6);
    box('black',s*.709,.688,2.069,.130,.338,.032);for(const [hi,mat] of [[.791,'amber'],[.702,'brake'],[.624,'white'],[.564,'brake']])box(mat,s*.709,hi,2.088,.106,hi===.564?.049:.074,.012);}
  tube('trim',[-.755,.910,-.755],[.755,.910,-.755],.013,7);tube('trim',[-.650,1.374,-.368],[.650,1.374,-.368],.014,7);
  tube('trim',across(C),C,.014,7);tube('trim',across(D),D,.018,7);
  box('chrome',0,.809,2.067,.259,.027,.013);box('trim',0,.782,2.076,.113,.024,.018);box('black',.318,.820,2.073,.204,.025,.012);
  for(let i=0;i<4;i++)digit('2104'[i],.263+i*.037,.820,2.082,.012);
  tube('black',[-.30,.931,1.958],[.05,1.018,1.893],.008,6);tube('trim',[-.08,.988,1.910],[.285,1.061,1.863],.012,6);
  for(let x of [-.48,.18]){tube('trim',[x,.929,-.740],[x+.19,.977,-.684],.007,6);tube('black',[x+.08,.960,-.704],[x+.43,1.014,-.649],.013,6);}
  b=batches(cabinGroup);({box,tube,quad}=b);
  // Cabin: two reclining front seats, full-width bench, luggage shelf and moulded dash.
  box('cabin',0,.554,1.564,1.35,.08,.75);box('black',0,.835,1.598,1.35,.032,.741,.022);
  for(const x of [-.337,.337]){box('cloth',x,.565,-.038,.489,.128,.473,-.052);box('cloth',x,.760,.183,.467,.396,.115,-.14);box('cloth',x,1.022,.224,.248,.158,.081,-.13);for(const dx of [-.154,.154])box('stitch',x+dx,.753,.120,.010,.32,.013,-.14);}
  box('cloth',0,.582,.918,1.21,.127,.425);box('cloth',0,.762,1.132,1.223,.384,.098,-.104);
  for(let x of [-.335,.335])box('cloth',x,1.005,1.159,.242,.137,.085,-.11);
  for(const s of [-1,1]){box('cabin',s*.735,.695,.43,.055,.341,2.39);box('black',s*.703,.764,-.121,.053,.041,.266);}
  box('cabin',0,.827,-.634,1.397,.204,.255,-.037);box('black',0,.919,-.652,1.4,.042,.252,-.05);box('trim',-.328,.887,-.508,.418,.159,.081,.075);
  // Dials facing the driver: bezels, dial centres, tick marks, needles.
  for(const [x,r] of [[-.414,.057],[-.259,.057],[-.555,.028]]){b.add('chrome',cylinder(24),x,.899,-.463,r,.009,r,Math.PI/2);b.add('black',cylinder(24),x,.899,-.454,r*.87,.008,r*.87,Math.PI/2);for(let j=0;j<9;j++){let a=(-.74+.185*j)*Math.PI;box('marker',x+Math.sin(a)*r*.72,.899+Math.cos(a)*r*.72,-.447,.003,.008,.002,0,0,-a)}tube('red',[x,.899,-.446],[x+r*.47,.899+r*.34,-.446],.002,5);}
  box('black',.004,.807,-.481,.159,.079,.018);for(let i=0;i<4;i++)box('trim',-.05+i*.034,.825,-.467,.018,.027,.009);box('cabin',.339,.835,-.496,.297,.118,.023);box('trim',.341,.873,-.482,.061,.010,.007);
  for(let i=0;i<6;i++)box('black',.56+i*.013,.902,-.538,.007,.037,.012);
  box('black',0,.473,-.056,.141,.048,.321);tube('chrome',[.0,.48,-.10],[.0,.627,-.163],.010,7);b.add('black',new T.SphereGeometry(1,9,6),0,.636,-.169,.031,.034,.031);
  // Interior mirror and its stalk, visors and the broad cargo-side lining.
  tube('trim',[0,1.363,-.319],[0,1.273,-.343],.009,7);box('black',0,1.258,-.35,.188,.053,.026);box('chrome',0,1.26,-.335,.166,.035,.004);
  for(const s of [-1,1]){box('cloth',s*.352,1.353,-.261,.348,.029,.12,-.06);box('cabin',s*.726,.645,1.48,.059,.253,.687);}
  // Upright steering wheel on a raked column mounted behind the instrument cluster.
  const steering=new T.Group();steering.name='Steering wheel';steering.position.set(-.338,.833,-.365);steering.rotation.x=-.34;body.add(steering);const ring=new T.Group();steering.add(ring);const wb=batches(ring);
  wb.add('black',new T.TorusGeometry(.159,.012,8,32),0,0,0,1,1,1);wb.box('trim',0,0,0,.103,.047,.044);for(const a of [.09,Math.PI-.09,Math.PI*1.50])wb.tube('black',[0,0,0],[.153*Math.cos(a),.153*Math.sin(a),0],.011,7);wb.finish();tube('trim',[-.338,.815,-.387],[-.338,.792,-.501],.036,12);
  b.finish();b=outerBatch;({box,tube,quad}=b);
  // Silhouette below the sill: exhaust, rear solid axle, diff and protective crossmember.
  tube('chrome',[.32,.195,-.71],[.30,.184,1.531],.021,8);tube('trim',[.30,.19,1.531],[.38,.205,2.067],.025,8);box('black',0,.283,F,1.19,.075,.140);
  b.add('black',new T.SphereGeometry(1,12,8),0,.280,R,.153,.117,.13);tube('trim',[-.646,.292,R],[.646,.292,R],.038,10);
  b.finish();const glassMeshes=gb.finish();
  // Dimension only the overhangs (not the axles/arches) and top cap. Outer trim
  // ends up 4.115m long; roof 1.443m above the tread. Mirror span is wider.
  for(const o of [...body.children,...glassGroup.children])if(o.isMesh){const g=o.geometry,p=g.attributes.position;
    for(let i=0;i<p.count;i++){const z=p.getZ(i),y=p.getY(i);if(z< -1.52)p.setZ(i,-1.52+(z+1.52)*.9258);else if(z>1.66)p.setZ(i,1.66+(z-1.66)*.8964);if(y>1.14)p.setY(i,1.14+(y-1.14)*.9392)}
    p.needsUpdate=true;g.computeBoundingSphere();}

  // A single reusable wheel mesh per material plus four independent steer/travel/spin pivots.
  const proto=new T.Group(); proto.name='Stamped wheel';const w=batches(proto),N=32;
  const pts=[[-.076,.211],[-.083,.240],[-.080,.266],[-.062,.288],[-.046,.295],[.046,.295],[.062,.288],[.080,.266],[.083,.240],[.076,.211]];
  const P=(x,r,a)=>[x,Math.sin(a)*r,Math.cos(a)*r];
  for(let k=1;k<pts.length;k++){const [x,r]=pts[k-1],[X,Rr]=pts[k];for(let i=0;i<N;i++){let a=i*2*Math.PI/N,A=(i+1)*2*Math.PI/N;w.quad('rubber',P(x,r,a),P(x,r,A),P(X,Rr,A),P(X,Rr,a),[Math.sign(x)*.36,Math.sin((a+A)/2),Math.cos((a+A)/2)])}}
  for(let i=0;i<26;i++){let a=Math.PI*2*i/26;for(let s of [-1,1]){const j=a+.038*s;w.box('tread',s*.039,Math.sin(j)*.293,Math.cos(j)*.293,.072,.012,.011,-j,0,s*.17)}}
  for(const s of [-1,1]){w.add('rims',cylinder(28),s*.075,0,0,.205,.016,.205,0,0,Math.PI/2);w.add('rims',cylinder(22),s*.087,0,0,.113,.016,.113,0,0,Math.PI/2);
    for(let i=0;i<10;i++){let a=2*Math.PI*i/10;w.add('black',cylinder(8),s*.0855,Math.sin(a)*.156,Math.cos(a)*.156,.024,.008,.026,0,0,Math.PI/2)}
    for(let i=0;i<4;i++){let a=Math.PI*.5*i+.25;w.add('chrome',cylinder(6),s*.102,Math.sin(a)*.054,Math.cos(a)*.054,.012,.013,.012,0,0,Math.PI/2)}
    w.add('chrome',cylinder(12),s*.101,0,0,.033,.019,.033,0,0,Math.PI/2);
  }w.finish();
  const wheels=[],anchors=[[-.6825,F],[.6825,F],[-.6605,R],[.6605,R]];
  for(let i=0;i<4;i++){const pivot=new T.Group();pivot.name=['FL','FR','RL','RR'][i]+' suspension';const rot=(i===0?proto:proto.clone());rot.name=['FL','FR','RL','RR'][i]+' spin';pivot.position.set(anchors[i][0],-.305,anchors[i][1]);pivot.add(rot);root.add(pivot);wheels.push({pivot,rot})}
  // Default to the real licensed asset. A separate original mesh remains a regression fallback.
  const useImported=options.procedural!==true, external=useImported;
  if(useImported){for(const m of body.children)if(m.isMesh)m.visible=false;glassGroup.visible=false;for(const x of wheels)for(const m of x.rot.children)m.visible=false;}
  const art=useImported?makeImportedWagon(T,body,wheels,dirt,options):null;
  const config={tires:'road',suspension:'stock',rack:'stock'};let lampOn=false,brakeOn=false,reverseOn=false;
  function setTuning(p={}){if(['road','at','mud'].includes(p.tires))config.tires=p.tires;if(['raised','stock'].includes(p.suspension))config.suspension=p.suspension;if(['expedition','stock'].includes(p.rack))config.rack=p.rack;art?.setTires(config.tires)}
  function setLights(on,br=brakeOn,rev=reverseOn){lampOn=!!on;brakeOn=!!br;reverseOn=!!rev;art?.setLights(lampOn,brakeOn,reverseOn);mats.head.emissiveIntensity=lampOn?1.35:.18;mats.brake.emissiveIntensity=brakeOn?1.45:.1;}
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n)),num=(n,x=0)=>Number.isFinite(n)?n:x;
  function update(st={},dt=1/60){
    const ww=st.wheels||[],speed=num(st.speed);for(let i=0;i<4;i++){const w=ww[i]||{},pair=wheels[i];pair.pivot.position.y=-.305-clamp(num(st.rideLift),0,.12)+clamp(num(w.compression),-.095,.18);pair.pivot.rotation.y=i<2?clamp(num(w.steer,num(st.steer)),-.8,.8):0;pair.rot.rotation.x=num(w.spin,num(st.wheelSpin,pair.rot.rotation.x-speed*clamp(num(dt),0,.12)/.295));}
    ring.rotation.z=5.3*clamp(num(ww[0]?.steer,num(st.steer)),-.75,.75);const t=clamp(num(dt),0,.12),soil=clamp(num(st.mud),0,1),splash=clamp(num(st.water),0,1);
    // Mud sprayed from rotating tyres stays on the vehicle when leaving the patch;
    // fording washes it off gradually. Never couple these visual values to grip.
    const movement=Math.min(1.7,Math.abs(speed)*.20+Math.abs(num(st.slip))*.42);
    carriedMud=clamp(carriedMud+t*movement*(soil*.34*(1.-carriedMud)-splash*.12*carriedMud),.045,.96);mud.value=carriedMud;
    mats.brake.emissiveIntensity=st.braking||st.brake>.05?1.45:.10;
    const head=st.headlights??options.headlights??lampOn;setLights(head,st.braking||st.brake>.06,st.reversing||speed<-.15);
  }
  function setCockpit(on){if(art&&art.window)art.window.visible=!on;if(glassMeshes.glass)glassMeshes.glass.visible=!on;}
  const allUnique=new Set();root.traverse(o=>{if(o.geometry)allUnique.add(o.geometry)});cube.dispose();for(const g of cyl.values())g.dispose();
  return {root,update,setCockpit,setTuning,setLights,tuning:config,cockpitEye:{x:-.345,y:.58,z:-.21},wheels,modelSource:art?'VAZ-2104 FREE by sMoKi · CC BY 4.0 · downloaded from official Objaverse': 'Original procedural fallback',modelCredit:art?.source,dispose(){art?.dispose();for(const g of allUnique)if(!g.userData.sharedWagon)g.dispose();for(const m of Object.values(mats))m.dispose();}};
}
