// Optional authoring recipe for the offline original pine & birch art; never run in game.
// Install @napi-rs/canvas and sharp to re-author a texture.
const fs=require('fs'),{createCanvas}=require('@napi-rs/canvas'),sharp=require('sharp');global.document={createElement:()=>createCanvas(8,8)};
function seeded(seed){let a=seed>>>0;return ()=>{a=(Math.imul(1664525,a)+1013904223)>>>0;return a/4294967296;}}
const mix=(a,b,t)=>a+(b-a)*t;
function forestAtlas(T){if(typeof document==='undefined')return null;const c=document.createElement('canvas');c.width=1024;c.height=512;const g=c.getContext('2d');if(!g)return null;g.clearRect(0,0,1024,512);g.fillStyle='white';g.fillRect(768,0,256,512);
 function line(x,y,X,Y,color,w){g.strokeStyle=color;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.stroke();}
 for(let species=0;species<3;species++){const R=seeded(75931+species*983);g.save();g.translate(species*256,0);g.beginPath();g.rect(2,2,252,508);g.clip();g.lineCap='round';
  if(species<2){const pine=species===1,min=17,max=pine?365:465;for(let i=0;i<144;i++){
    const t=i/144,band=Math.floor(i/8),phase=(i%8)/8,y=min+(max-min)*t+5*(R()-.5),cx=126+3*Math.sin(t*9.3),sg=(i%2?1:-1),form=pine?(.20+.89*Math.sin(Math.PI*t*.83)**.65):(.07+.94*t**.72),len=102*form*(.37+.66*R())*(.85+.15*Math.sin(band*.48));let px=cx,py=y;const shade=R(),base=shade>.63?'#364840':'#263d35';
    for(let j=1;j<=10;j++){const f=j/10,xx=cx+sg*len*f,yy=y+len*(.20*Math.sin(Math.PI*f)-.21*f*f)+R()*3;line(px,py,xx,yy,'#4a493a',Math.max(1,len*.028*(1-f)+.75));
      const tuft=(.18+.15*Math.sin(Math.PI*f))*len*(.75+.35*R());for(let k=0;k<4;k++){const ax=xx-sg*(k*1.5),ay=yy-k*.64,tail=tuft*(.5+.7*R()),drag=sg*tail*(.36+.51*R()),drop=tail*(.38+.69*R());line(ax,ay,ax+drag,ay+drop,base,2.1);for(let h=0;h<6;h++){const r=h/6,tx=ax+drag*r,ty=ay+drop*r,m=(3.8+R()*4.9)*(1-r*.68);line(tx,ty,tx+sg*m,ty+m*(.55+R()*.55),h%3===0?'#53684f':h%3===1?'#495c46':'#384d3c',1.25+R()*.5);}}
      px=xx;py=yy;}}
  }else{const twigs=[];for(let i=0;i<66;i++){const t=i/66,sg=i%2?1:-1,y=86+t*294,ax=126+6*Math.sin(y*.015),len=(.35+.65*Math.sin(t*Math.PI)**.62)*103*(.61+.43*R()),xx=ax+sg*len,yy=y-len*(.54+.73*R());line(ax,y,xx,yy,'#69604a',1.2+1.95*t);for(let j=0;j<5;j++){const a=j*.16+.14,tx=mix(ax,xx,a),ty=mix(y,yy,a),hx=tx+sg*(7+R()*25),hy=ty-5-R()*27;line(tx,ty,hx,hy,'#605b46',1.3);twigs.push([hx,hy]);}}for(const [x,y] of twigs){const rad=5+R()*13;for(let j=0;j<23;j++){const a=R()*Math.PI*2,r=rad*Math.sqrt(R()),xx=x+r*Math.cos(a),yy=y+.81*r*Math.sin(a);g.fillStyle=['#3d5339','#4f633f','#6a794a','#7b8553','#5e7241'][Math.floor(R()*5)];g.beginPath();g.ellipse(xx,yy,1.3+R()*2.9,.9+R()*2.4,a,0,Math.PI*2);g.fill();}}}
  g.restore();}
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=2;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;return tex;}

const r=forestAtlas({CanvasTexture:class{constructor(image){this.image=image}}});sharp(r.image.toBuffer('image/png')).webp({quality:83,alphaQuality:91,effort:5}).toFile(process.argv[2]||'foliage-original.webp');
