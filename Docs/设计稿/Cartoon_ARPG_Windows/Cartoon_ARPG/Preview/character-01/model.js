import * as T from 'three'
const fract=x=>x-Math.floor(x)
const {cos,sin,exp,PI,pow,sqrt,abs,max,min}=Math,tau=PI*2
const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const point=p=>p.isVector3?p.clone():vec(...p)
const gauss=x=>exp(-x*x)
const clamp=x=>min(max(x,0),1)
const mix=(a,b,u)=>a+(b-a)*u
function group(parent,name,x=0,y=0,z=0){
 const o=new T.Group();o.name=name;o.position.set(x,y,z);parent.add(o);return o
}
function mat(name,color,metalness=0,roughness=.79,outline=.105){
 const m=new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide})
 m.name=name;m.userData.outline=outline;return m
}
const skin=mat('Porcelain',0xffddcb,0,.9,.085),warm=mat('Fingertip',0xf7c4b1,0,.9,.056),
 blush=mat('Ear',0xce837a,0,1,0),hair=mat('Obsidian',0x201e2b,0,.55,.072),
 shade=mat('Ink',0x121323,0,.7,.074),sheen=mat('Indigo',0x302e3c,0,.5,.055),
 raven=mat('Fringe',0x282534,0,.5,.064),light=mat('Silk glint',0x575466,0,.7,0),
 thread=mat('Hair thread',0x40394c,0,.6,0),
 cloth=mat('Midnight wool',0x282838,0,.88),panel=mat('Pleats',0x37374c,0,.84),fold=mat('Underfold',0x191a29,0,.75),
 collar=mat('Pearl satin',0xdedce2,0,.63,.082),white=mat('Piping',0xfff4ee,0,.6,.045),
 red=mat('Vermilion',0xbe1532,0,.52,.076),silk=mat('Crimson',0x8d0b23,0,.65,.073),hot=mat('Lacquer',0xf0303c,.18,.44,.036),
 gold=mat('Pale gold',0xe6be7e,.38,.42,.046),bronze=mat('Antique brass',0xa06b48,.42,.47,.065),
 shoe=mat('Patent leather',0x181722,.08,.32),sock=mat('Smoked violet',0x453b49,0,.9,.068),
 black=mat('Charcoal',0x0c0c15,.07,.38,.055),edge=mat('Gunmetal',0x65616e,.46,.46,.048)
function mesh(parent,g,m,name){
 const obj=new T.Mesh(g,m);obj.name=name||m.name;parent.add(obj);return obj
}
function oval(p,m,x,y,z,rx,ry,rz,angles=[0,0,0],segments=24){
 const o=mesh(p,new T.SphereGeometry(1,segments,Math.round(segments*.7)),m)
 o.scale.set(rx,ry,rz);o.position.set(x,y,z);o.rotation.set(...angles);return o
}
function grid(p,m,nu,nv,fn,closed=true,name){
 const pos=[],uv=[],idx=[]
 for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
  const u=i/nu,v=j/nv,w=fn(u,v)
  pos.push(w.x,w.y,w.z);uv.push(w.U??u,w.V??v)
  const k=i+j*(nu+1)
  if(i<nu&&j<nv)idx.push(k,k+1,k+nu+1,k+nu+1,k+1,k+nu+2)
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setIndex(idx);g.computeVertexNormals()
 if(closed){
  const n=g.attributes.normal
  for(let j=0;j<=nv;j++){
   const i=j*(nu+1),a=vec().fromBufferAttribute(n,i).add(vec().fromBufferAttribute(n,i+nu)).normalize()
   for(let k of [i,i+nu])n.setXYZ(k,a.x,a.y,a.z)
  }
 }
 return mesh(p,g,m,name)
}
function interpolate(rows,u){
 const v=clamp(u)*(rows.length-1),i=min(Math.floor(v),rows.length-2),f=v-i
 const a=rows[max(0,i-1)],b=rows[i],c=rows[i+1],d=rows[min(i+2,rows.length-1)]
 return b.map((x,k)=>x+.5*f*((c[k]-a[k])+f*((2*a[k]-5*x+4*c[k]-d[k])+f*(3*(x-c[k])+d[k]-a[k]))))
}
// Horizontal cross sections in centimetres: height, width radius, depth radius, sagittal and lateral offsets.
function shell(p,m,rows,modify,nu=48,steps=4){
 return grid(p,m,nu,(rows.length-1)*steps,(u,v)=>{
  const [y,xr,zr,z=0,x=0]=interpolate(rows,v),a=u*tau
  const w=vec(x+sin(a)*max(.001,xr),y,z+cos(a)*max(.001,zr))
  if(modify)modify(w,a,v)
  return w
 })
}
// Carry a perpendicular basis down each curved strand or limb.
function sweep(p,m,path,axis=[1,0,0],sides=14,step=4){
 const rows=path.map(([x,y,z,r,h=r])=>[x,y,z,r,h])
 const n=(rows.length-1)*step,frames=[]
 let right=vec(...axis)
 for(let j=0;j<=n;j++){
  const t=j/n,r=interpolate(rows,t),dir=point(interpolate(rows,t+.0003)).sub(point(interpolate(rows,t-.0003))).normalize()
  if(abs(right.dot(dir))>.999)right=abs(dir.z)<.8?vec(0,0,1):vec(0,1,0)
  right=right.clone().addScaledVector(dir,-right.dot(dir)).normalize()
  frames.push([point(r),right.clone().multiplyScalar(max(.004,r[3])),right.clone().cross(dir).multiplyScalar(max(.004,r[4]))])
 }
 return grid(p,m,sides,n,(u,v)=>{
  let [center,x,y]=frames[Math.round(v*n)]
  return center.clone().addScaledVector(x,sin(tau*u)).addScaledVector(y,cos(tau*u))
 })
}
function line(p,m,r,path){return sweep(p,m,path.map(a=>[...a,r]),[0,0,1],7,3)}
function plate(p,m,points,thick=.18,bevel=.055){
 const shape=new T.Shape()
 for(const [i,a] of points.entries()){
  if(!i)shape.moveTo(...a)
  else if(a.length===4)shape.quadraticCurveTo(...a)
  else if(a.length===6)shape.bezierCurveTo(...a)
  else shape.lineTo(...a)
 }
 shape.closePath()
 return mesh(p,new T.ExtrudeGeometry(shape,{depth:thick,bevelEnabled:bevel>0,bevelSegments:2,steps:1,bevelThickness:bevel,bevelSize:bevel,curveSegments:16}),m)
}
function ring(p,m,x,y,z,rx,ry,r,rz=0){
 const o=mesh(p,new T.TorusGeometry(rx,r,9,56),m);o.position.set(x,y,z);o.scale.y=ry/rx;o.rotation.z=rz;return o
}
function facePaint(){
 const el=document.createElement('canvas')
 el.width=el.height=1536
 const c=el.getContext('2d');c.scale(1.5,1.5)
 const fill=(s,col)=>{c.fillStyle=col;c.fill(new Path2D(s))}
 const paint=(s,col,w)=>{c.lineCap='round';c.strokeStyle=col;c.lineWidth=w;c.stroke(new Path2D(s))}
 function dot(x,y,r,h,col){c.fillStyle=col;c.beginPath();c.ellipse(x,y,r,h,0,0,tau);c.fill()}
 function mist(x,y,r,h,color){
  c.save();c.translate(x,y);c.scale(r,h)
  let g=c.createRadialGradient(0,0,0,0,0,1)
  g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');dot(0,0,1,1,g);c.restore()
 }
 c.fillStyle='#ffdfcd';c.fillRect(0,0,1024,1024)
 mist(512,615,400,500,'#fff1e1cd')
 for(let i of [-1,1]){
  c.save();c.translate(512,0);c.scale(i,1)
  mist(238,683,161,79,'#fb71765d');mist(190,530,129,50,'#bc57583e')
  fill('M60 473 Q139 441 222 429 Q259 425 291 444 Q243 433 191 450 Q103 468 69 481Z','#392332')
  paint('M87 528 Q191 485 268 509','#af6c61',3)
  fill('M76 577 Q152 513 276 528 C271 607 216 649 119 619 Q96 610 76 577','#fffaff')
  fill('M76 578 Q150 509 275 529 L269 555 Q174 538 76 589','#d5c7d2')
  c.save();c.clip(new Path2D('M76 577 Q152 513 276 528 C271 607 216 649 119 619 Q96 610 76 577'))
  let x=166-i*14,y=566,g=c.createLinearGradient(0,523,0,630)
  ;['#1c1021','#54202c','#b73c31','#fd9350','#ffd995'].forEach((s,j)=>g.addColorStop(j/4,s))
  dot(x,y,57,67,'#2d1727');dot(x,y,51,61,g);dot(x,y-8,24,43,'#361321')
  for(let k=0;k<12;k++)dot(x+sin(k*.28-1.5)*38,y+cos(k*.28-1.5)*47,1.6,3,'#ffca8680')
  dot(x-i*24,y-13,10,10,'#fff');dot(x+i*23,y+30,5,5,'#fff4b9')
  c.restore()
  fill('M68 588 Q79 559 118 540 C168 515 224 519 253 511 L244 498 L273 512 L289 497 L285 514 L312 505 Q291 535 264 553 L250 572 L254 539 C170 534 99 557 68 588','#211826')
  paint('M160 627 Q227 637 251 591','#633b43',3.8)
  paint('M248 594 L262 596 M237 606 L249 611','#633b43',2.6)
  for(let j=0;j<5;j++)paint('M'+(194+j*14)+' 676 l-6 12','#d6797477',2)
  c.restore()
 }
 mist(507,725,34,21,'#e8877752')
 fill('M504 713 L511 731 L526 726 L512 726Z','#bb766a')
 mist(512,829,75,16,'#e4877650')
 paint('M457 817 Q480 811 508 816 M523 816 Q549 817 566 811','#964f51',4)
 paint('M495 832 L524 832','#fff3de',4)
 let tex=new T.CanvasTexture(el);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8
 return tex
}
function headModel(p){
 const face=mat('Hand-painted face',0xffffff,0,1,.083);face.map=facePaint()
 shell(p,face,[[-11.45,.06,.1,4.3],[-11.04,1.95,2.47,4.18],[-9.76,4.71,5.52,2.31],[-7.64,7.29,7.55,1.1],[-4.36,9.2,9.13,.33],[-.3,9.64,9.86,-.07],[3.7,9.69,9.45,-.36],[7.98,7.73,7.56,-.6],[10.15,4.9,4.72,-.6],[11.64,.06,.06,-.62]],(w,a)=>{
  const k=cos(a),q=abs(w.x)
  if(k>0){
   w.z+=k*(1.13*gauss((q-5)/3.7)*gauss((w.y+1)/6)+1.65*gauss(q/.97)*gauss((w.y+4.77)/1.33)+.62*gauss(q/1.48)*gauss((w.y+3)/2.6)+.31*gauss(q/2.4)*gauss((w.y+7.1)/.79))
  }
  w.U=clamp(w.x/24+.5);w.V=k>0?clamp(.5+w.y/24):.12
 },128,9)
 for(let s of [-1,1]){
  oval(p,skin,s*9.24,-3.22,-.32,1.54,2.52,1.26,[0,0,-s*.17])
  oval(p,blush,s*9.69,-3.3,.36,.96,1.52,.73)
  oval(p,gold,9.92*s,-5.53,.28,.42,.42,.42)
  line(p,gold,.095,[[9.92*s,-5.55,.28],[10.23*s,-7.11,.19]])
  oval(p,red,10.23*s,-7.35,.19,.36,.88,.36)
 }
}
function hairModel(p){
 // Cap, outer locks, separate fringe and tapered flyaways.
 grid(p,hair,88,23,(u,v)=>{
  let a=u*tau,ph=mix(-.94+1.12*pow(max(0,cos(a)),3),PI*.5-.0001,v)
  return vec(10.87*sin(a)*cos(ph),12.18*sin(ph)+.98,11.57*cos(a)*cos(ph)-.82)
 })
 for(let j=0;j<23;j++){
  let k=j/22,s=k*2-1,a=1.16+k*(tau-2.32)
  let X=sin(a),Z=cos(a),w=1.58+.48*cos(j*37),l=51+8*cos(j*4.81)+5*(1-abs(s)),f=2.24*sin(j*2.4)
  const root=[X*5.7,10.6,Z*5.9-1.4],end=[X*16-14+f,-l,-22+7*X+f-9*cos(k*PI)]
  const path=[[...root,.45,.23],[X*10.71,4,Z*11.42-1.15,w,.84],[X*10.11,-3.2,Z*10.74-2,w+.7,1.28],[X*10.4-1.2,-13,Z*9.46-6,w+.74,1.43],[X*13-4,-22,Z*9.1-12,w*1.4,1.06],[X*15-8+f*.4,-l*.69,Z*7-22+5*X,w*1.24,.84],[end[0]-.32*f,end[1]+4,end[2]-.5*f,w*.56,.52],[...end,.024,.02]]
  const axis=[cos(a),0,-sin(a)]
  sweep(p,[hair,shade,raven,hair,sheen][j%5],path,axis,12,5)
  if(j%2===0){
   const fine=path.slice(1).map(([x,y,z,d,b],i)=>[x+X*(b+1)-1.2*i/5,y,z+Z*(b+.73),i===6?.01:.17])
   sweep(p,hair,fine,axis,6,5)
  }
 }
 for(let j=-5;j<=5;j++){
  let x=j*1.79,sg=j>=0?1:-1
  let z=10.85*sqrt(1-(x/11.9)**2),h=[-.69,-.04,.64,-.09,.82,-.79,.99,.39,-.48,.22,-1.51][j+5]
  let w=1.55+.17*cos(j),b=sg*.54
  let path=[[x*.25+1,12.91,1.15,.25,.11],[x*.54+.56,11.17,z*.58,w*.81,.63],
  [x*.88+.1,7.43,z*.882,w+.29,.83],[x,3.4,z,w,.75],
  [x-.44*b,1.2+.42*h,z+.09,w*.78,.47],[x-.66*b+.36*sin(j*4),h,z-.15,.019,.03]]
  sweep(p,j%3===0?raven:hair,path,[1,0,-x/11],14,5)
  if(j%3!==2)sweep(p,light,[[x*.91,7.96,z*.844+.89,.02,.01],[x*.95,6.79+.35*sin(j),z*.916+.81,.71,.052],[x*.966,6.63+.35*sin(j),z*.934+.78,.4,.052],[x*.99,5.68,z*.995+.56,.017,.01]],[1,0,-x/10],6,2)
 }
 for(let s of [-1,1]){
  for(let j=0;j<4;j++){
   let x=s*(8.15+j*.67),L=14+j*6.2+4*cos(j*1.8)
   const path=[[x*.67,10.7,3.1,.48,.44],[x*.99,6.2,7-j*.68,1.7,1.21],[x*1.096,-.73,6.94-j*1.46,1.55,1.21],[x*1.11,-8.63,6.3-j*.67,1.14,.69],[x*1.05,-L*.83,6.46-j*2.36,.87,.43],[x*1.23,-L,7.82-j*3.38,.025,.012]]
   sweep(p,j%2?hair:raven,path,[.52,0,-s],12)
  }
  for(let j=0;j<3;j++){
   let w=j*1.7
   sweep(p,shade,[[s*8,6,6,.08],[s*(10+w*.37),0,5-w,.32],[s*(10.7+w*.29),-9,4-w,.31],[s*11.6,-16,5-w,.15],[s*(8-w*.57),-20-w,6-w,.014]],[0,0,1],6)
  }
 }
 // Knotted red cords
 const bow=group(p,'Crimson knot',-10.9,1.9,-.45);bow.rotation.y=-1.04
 for(let s of [-1,1]){
  sweep(bow,red,[[0,0,.2,.53,.27],[s*2.5,1.4,.93,1.15,.38],[s*5.47,2.14,.69,1.41,.41],[s*5.75,.7,.41,1.29,.31],[s*3.91,-.45,.1,.92,.23],[0,-.25,.33,.52,.21]],[0,1,0],9,4)
  line(bow,gold,.075,[[0,0,.77],[s*2.6,1.6,1.41],[s*5.07,2,1.15],[s*5.76,1.26,.88]])
 }
 for(let j=0;j<3;j++){
  sweep(bow,j===2?silk:red,[[0,.3,.8,.49,.18],[-2-j,-2-j,.91,.83,.11],[-6,-5-j*1.2,.34,1,.17],[-11-j,-6-j*2.6,1.17,.72,.19],[-15-j*3,-9-j*1.91,3,.07,.04]],[.63,-1,0],8)
 }
 oval(bow,red,0,0,1,1.46,1.56,.93)
 oval(bow,gold,0,0,1.8,.65,.65,.33)
}
function uniform(p){
 shell(p,skin,[[133,6.47,5,1],[139,5.68,4.71,.6],[144.5,4.08,4.08,.9],[151,4.3,4.35,1.54]])
 shell(p,cloth,[[108,12,9,0],[113,11.05,8.19,0],[121,12.44,9.16,.21],[127,14.41,10.75,1.25],[132,15.81,11.17,1.3],[137,17.31,9.9,.65],[140,17.03,8.58,.4],[142,13.72,7.1,.28],[143.2,6.07,5.5,.28]],(w,a,v)=>{
  const f=.34*sin(7*a+4*v)*sin(v*PI)
  w.z+=cos(a)*f;w.x+=sin(a)*f
 })
 shell(p,fold,[[110.5,12.2,9.6,0],[111,12.58,9.94,0],[114.2,12.48,9.72,0],[114.6,12,9.34,0]])
 shell(p,silk,[[111.65,12.6,10,.1],[112.36,12.61,10,.1]])
 plate(group(p,'Belt buckle',0,110.57,10),gold,[[-1.88,0],[1.88,0],[1.88,3.81],[-1.88,3.81]],.26)
 plate(group(p,'Belt clasp',0,110.91,10.31),fold,[[-1.5,0],[1.5,0],[1.5,3.12],[-1.5,3.12]],.11)
 for(let s of [-1,1]){
  line(p,shade,.22,[[s*7.6,114,7],[s*9,123,8.43],[s*10.2,131,9.86],[s*11.42,138,7.41]])
  line(p,edge,.095,[[s*7.8,114.5,7.2],[s*9.2,123,8.54],[s*10.43,131,9.95],[s*11.64,138,7.44]])
  for(let i=0;i<3;i++)oval(p,gold,s*3.52,117.5+i*4.41,9.16+i*1.38,.45,.45,.42)
  sweep(p,collar,[[0,130,12.55,.68,.35],[s*4.3,133,12.24,2.41,.58],[s*9.64,138,8.26,2.66,.61],[s*10.63,142,.51,3.27,1.27],[s*11,140,-6.24,3.63,1.21],[s*11.89,134,-10.1,3.15,.62],[s*11.41,129.3,-10.46,1.76,.16]],[0,1,0],16,5)
  line(p,shade,.29,[[s*.51,130.1,13],[s*5,132.23,12.66],[s*11.07,137.32,8.59],[s*12.16,141.94,2.56],[s*12.56,141.22,-5.5],[s*13.41,134,-10.63],[s*13.05,129.6,-10.9]])
 }
 shell(p,collar,[[141.36,7,6,1],[144.6,5.85,5.67,1],[145.38,5.82,5.72,1]])
 shell(p,shade,[[143.9,6.25,5.96,1],[144.35,6.15,5.94,1]])
 const scarf=group(p,'Tie knot',0,133,13.2)
 oval(scarf,silk,0,0,0,1.92,1.88,1.18)
 oval(scarf,gold,0,.21,1.21,.7,.7,.36)
 for(let s of [-1,1]){
  sweep(scarf,red,[[0,0,.37,.92,.31],[s*3.2,1.17,1.14,2.03,.63],[s*7.8,.68,1.44,2.73,.44],[s*8.4,-.62,1,1.57,.46],[s*3.1,-.71,.63,.84,.28],[0,0,.22,.68,.16]],[0,1,0])
  sweep(scarf,s===1?red:silk,[[s*.72,-.6,.61,1,.34],[s*2.46,-3.29,1.9,1.76,.33],[s*2.1,-6.67,3.3,1.75,.21],[s*4.99,-10.9,6.02,1.34,.24],[s*5.7,-14,7.63,.08,.01]])
 }
 // Back sailor flap
 grid(p,panel,24,10,(u,v)=>{
  const x=12.9*(2*u-1)
  return vec(x,129-3*(1-abs(u-.5)*2)+12.1*v,-10.21-.65*cos(u*tau)+v*v*3)
 },false)
 line(p,collar,.38,[[-12,129,-11.3],[0,126.8,-10.52],[12,129,-11.3]])
}
function skirt(p){
 const pleats=18
 function at(t,a,shift=0){
  const k=fract(pleats*a/tau+.044*sin(a*4)*t+.09*t)
  const ridge=k<.18?mix(-1.38,.83,k/.18):k<.89?mix(.83,.18,(k-.18)/.71):mix(.18,-1.38,(k-.89)/.11)
  const flare=pow(t,.87),r=flare*ridge*1.26+shift
  return vec((12.18+13.47*flare+r)*sin(a)-t*t*2.3,111-26.53*t+t*t*(2.04*sin(a*3+1)+2.3*sin(a-.45)-2.2*cos(a)),(9.25+11.45*flare+r)*cos(a)-t*t*4.15)
 }
 const f=grid(p,panel,pleats*16,18,(u,v)=>at(1-v,tau*u),true,'Pleated skirt')
 const c=[]
 for(let j=0;j<=18;j++)for(let i=0;i<=pleats*16;i++){
  let t=1-j/18,a=i*tau/(pleats*16),k=fract(pleats*a/tau+.044*sin(a*4)*t+.09*t)
  let value=(.72+.28*t)*(k<.18?.31+k*2.5:k>.88?.55:1-.33*(k-.18))
  c.push(value,value,value)
 }
 const m=panel.clone();m.vertexColors=true;f.material=m;f.geometry.setAttribute('color',new T.Float32BufferAttribute(c,3))
 grid(p,shade,pleats*16,3,(u,v)=>at(.992-v*.033,tau*u,.11))
 grid(p,edge,pleats*16,2,(u,v)=>at(.928-v*.009,tau*u,.13))
 grid(p,fold,pleats*12,5,(u,v)=>at(1-v*.1,tau*u,-.53))
 shell(p,fold,[[86,19.8,16,-3],[93,18.6,15,-2.14],[106,12,10,-1]])
}
function legs(p){
 for(const s of [-1,1]){
  const near=s<0
  let hip=7.03*s,knee=near?-6.7:5.42,ankle=near?-5.55:5
  let Y=near?55.2:51.6,A=near?15.1:7.3,Z=near?-16.8:-2.25,K=near?5.71:.15
  let upper=[[hip,99,-.69,7.41,8.52],[hip,89,.32,7.17,8.29],[knee,77,(K+.6)*.56,6.51,7.04],[knee,Y+8,K-.32,4.93,5.28],[knee,Y+2,K,4.51,4.82],[knee,Y,K,4.46,4.77],[knee,Y-2.2,K-.47,4.19,4.63]]
  for(let [q,w,d,h] of [[.2,4.41,4.88,-.8],[.34,4.85,5.39,-1.3],[.45,4.7,5.08,-1.06],[.67,3.66,4.12,-.44],[.89,2.73,3.3,0],[1,2.77,3.36,0],[1.05,2.71,3.2,0]]){
   upper.push([mix(knee,ankle,q),mix(Y,A,q),mix(K,Z,q)+h,w,d])
  }
  sweep(p,skin,upper.slice(0,11),[1,0,0],32,5)
  let lower=upper.slice(7).map(([x,y,z,w,h])=>[x,y,z,w+.11,h+.095])
  sweep(p,sock,lower,[1,0,0],32,5)
  sweep(p,fold,[lower[0],lower[1]].map(([x,y,z,w,h],i)=>[x,i?lower[0][1]-.72:y,i?mix(lower[0][2],z,.13):z,w+.075,h+.06]),[1,0,0],32)
  const foot=group(p,'Loafer',ankle,A,Z);foot.rotation.order='YXZ';foot.rotation.y=near?-.12:.09;foot.rotation.x=near?.76:0
  oval(foot,sock,0,-1.21,.32,2.88,3.41,3.69)
  oval(foot,sock,0,-3,2.56,3.09,2.63,5.28,[.21,0,0])
  shell(foot,shoe,[[-5.85,3.73,9.69,5.42],[-4.57,4.14,9.94,5.52],[-3.14,4.03,9.55,5.36],[-1.91,3.72,8.48,4.34],[-.86,3.45,5.5,1.38],[-.19,3.36,4.39,.39]])
  shell(foot,black,[[-6.48,3.88,9.74,5.53],[-5.6,4.05,10.25,5.37],[-5.21,4.09,10.15,5.42]])
  shell(foot,silk,[[-6.97,3.84,9.8,5.52],[-6.51,4.08,10.02,5.52],[-6.28,4,10.01,5.52]])
  shell(foot,black,[[-7.31,3.23,3.53,-.52],[-6.34,3.31,3.57,-.41]])
  line(foot,shade,.62,[[-3.56,-3.33,5.71],[-2.53,-1.29,6.57],[0,-.68,6.85],[2.53,-1.29,6.57],[3.56,-3.33,5.71]])
  line(foot,edge,.1,[[-3.5,-3.44,6.26],[-2.4,-1.32,7.08],[0,-.61,7.47],[2.4,-1.32,7.08],[3.5,-3.44,6.26]])
  oval(foot,gold,0,-.14,6.98,1.45,.26,.51)
 }
}
function arms(p){
 for(let s of [-1,1]){
  const near=s<0
  const shoulder=[s*15.52,137.4,1],elbow=near?[-20.3,120.53,22.34]:[21.31,117,-15],wrist=near?[-20.72,114.65,48.11]:[22.42,97.53,-31.24]
  const l=(a,b,t,r,h=r)=>[...a.map((x,j)=>mix(x,b[j],t)),r,h]
  let top=[l(shoulder,elbow,-.14,3.3),l(shoulder,elbow,.04,5.64),l(shoulder,elbow,.27,5.66),l(shoulder,elbow,.55,4.65),l(shoulder,elbow,.85,4.03),[...elbow,4.18],l(elbow,wrist,.27,3.85),l(elbow,wrist,.75,2.57),[...wrist,2.25]]
  sweep(p,skin,top,[1,0,0],24)
  const path=[l(shoulder,elbow,-.18,1.7),l(shoulder,elbow,-.12,5.28),l(shoulder,elbow,.06,7.21),l(shoulder,elbow,.34,6.55),l(shoulder,elbow,.47,5.92),l(shoulder,elbow,.53,6.52),l(shoulder,elbow,.58,6.31),l(shoulder,elbow,.62,5.26)]
  sweep(p,cloth,path,[1,0,0],27)
  sweep(p,shade,[l(shoulder,elbow,.48,6.43),l(shoulder,elbow,.57,6.71),l(shoulder,elbow,.64,5.81)],[1,0,0],24)
  sweep(p,edge,[l(shoulder,elbow,.555,6.79),l(shoulder,elbow,.573,6.79)],[1,0,0],25)
  sweep(p,cloth,[l(shoulder,elbow,.86,4.4),l(shoulder,elbow,.94,5.51),[...elbow,6.49],l(elbow,wrist,.14,6.75),l(elbow,wrist,.34,6.92),l(elbow,wrist,.57,6.37),l(elbow,wrist,.76,5.15),l(elbow,wrist,.83,4.64),l(elbow,wrist,.91,3.63)],[1,0,0],24)
  sweep(p,shade,[l(elbow,wrist,.81,4.92),l(elbow,wrist,.86,4.63),l(elbow,wrist,.95,3.68)],[1,0,0],24)
  sweep(p,gold,[l(elbow,wrist,.901,4.46),l(elbow,wrist,.919,4.15)],[1,0,0],24)
  let A=l(shoulder,elbow,.29,0).slice(0,3)
  let badge=group(p,'Sleeve emblem',A[0]+s*6.64,A[1],A[2]);badge.rotation.y=s*1.39
  ring(badge,edge,0,0,0,2.85,2.85,.14)
  plate(badge,gold,[[0,2.44],[.6,.49],[2.21,0],[.6,-.48],[0,-2.6],[-.61,-.5],[-2.17,0],[-.67,.44]],.15)
  oval(badge,red,0,0,.28,.52,.52,.27)
  if(near){
   // Open negative space between the sleeve and the overlying ribbon.
   sweep(p,fold,[[-24,127,15,.76,.21],[-27.1,124.36,22,1.21,.36],[-27.13,121.52,30.36,1.36,.45],[-26,119,36.61,.68,.28],[-24,118.8,41.65,.26,.13]],[0,1,0])
   line(p,edge,.16,[[-26.52,121.32,21.6],[-27.24,118.22,26.57],[-27.32,117.38,33],[-25.4,117.36,40]])
   sweep(p,skin,[[...wrist,2.16],[-20.73,114.76,50.25,2.15,2.97],[-20.73,114.33,53.45,1.96,3.42],[-20.71,113.94,54.85,1.81,3.07]],[1,0,0],20)
   for(let i=0;i<4;i++){
    let y=116.41-i*1.44,z=53.3-.33*abs(i-1)
    sweep(p,skin,[[-21.12,y,z,.78],[-21.52,y,z+2.3,.77],[-20.51,y-.21,z+3.72,.7],[-18.72,y-.53,z+3.61,.61],[-17.92,y-.8,z+2.7,.42],[-17.89,y-.82,z+2.52,.1]],[0,1,0],10)
   }
   sweep(p,skin,[[-19.62,115.6,50.8,1.31],[-18.03,117.23,52.61,1.1],[-17.84,117.13,54.62,.93],[-18.85,116.5,55.91,.68],[-19.26,116.09,56,.14]],[0,1,0])
  }else{
   sweep(p,skin,[[...wrist,2.14],[22.47,95.24,-33.1,2.16,2.84],[22.63,93.26,-35.18,1.82,3.01],[22.4,92.77,-35.58,1.37,2.75]],[1,0,0],18)
   for(let i=0;i<4;i++){
    let z=-34.99+1.36*(i-1.5),x=22.42,y=93.16-1.06*(i-1.5),d=[4.52,5.27,4.93,3.8][i]
    sweep(p,skin,[[x,y,z,.84],[x-.21,y-d*.45,z-2.66,.75],[x-.7,y-d,z-3.88,.59],[x-1.13,y-d-.51,z-4.14,.19]],[1,0,0],10)
   }
   sweep(p,skin,[[22,95,-32.9,1.22],[20.63,92.28,-32.46,.98],[19.57,90.63,-33.14,.7],[19.11,89.74,-33.53,.23]])
  }
 }
}
function accessory(root,body){
 let hand=vec(-19.31,114.24,55).applyAxisAngle(vec(0,1,0),body.rotation.y)
 const g=group(root,'Scarlet crest',hand.x,hand.y,hand.z)
 g.rotation.order='YZX';g.rotation.y=-.035;g.rotation.z=.58
 // Decorative fittings share a local XY silhouette. 
 function layer(m,z,thick,points,b=.14){
  let o=plate(g,m,points,thick,b);o.position.z=z;return o
 }
 layer(shade,-.92,1.84,[[-153,-3.9],[-125,.21],[-49,.92],[-32,3.41],[-19,1.94],[-18,-4.25],[-50,-6],[-120,-5.41]])
 layer(red,-1.05,2.1,[[-154,-3.9],[-127,-.22],[-47,.63],[-41,1.6],[-21,.08],[-29,-4.2],[-125,-5.32]])
 layer(silk,-1.26,2.52,[[-150,-3.7],[-110,-1.6],[-28,-1.8],[-42,-3.55],[-123,-4.6]])
 for(let side of [-1,1]){
  layer(hot,side*1.37,.07,[[-149,-3.81],[-120,-1.75],[-35,-.74],[-38,-1.83],[-124,-3.31]],.025)
  layer(gold,side*1.37,.08,[[-150,-3.79],[-115,-4.14],[-50,-3.32],[-53,-3.91],[-125,-4.72]],.025)
  layer(bronze,side*1.42,.12,[[-133,-2.29],[-121,.06],[-113,2.66],[-116,.41],[-103,-1.16],[-118,-.86]],.04)
  layer(gold,side*1.51,.08,[[-128,-1.66],[-114,1.46],[-117,-.32]],.02)
 }
 layer(black,-1.12,2.24,[[-39,-4.6],[-22,1.73],[-10,-2.5],[12,-11.9,31,-7.32],[26,-10.72],[35,-10.26],[15,-20.26,-12,-13.35],[-25,-10.82],[-34,-11.3]])
 layer(edge,-1.28,2.56,[[-26,-9.33],[2,-14.16,19,-12.4],[30,-10.78],[19,-16.6,-2,-14.61],[-27,-11]])
 layer(shade,-1.49,2.98,[[-28,-6.3],[-4,-9.5],[14,-10.86],[7,-12.5],[-16,-11.55]])
 layer(red,-1.16,2.32,[[-24,-5.78],[-7,-5.34],[20,-5.71],[36,1.44],[29,-4.3],[19,-7.4],[-20,-8.83]])
 layer(red,-1.21,2.42,[[-28,1.81],[-16,1.21],[-3,-4.8],[-12,-3.14],[-21,.1],[-38,-4.08]])
 layer(silk,-1.42,2.84,[[-16,-2.75],[-13.22,-1.56],[-4.22,1.47],[10,2.31,25,-3.81],[19.61,-5.6],[9,.3,0,-1.18]])
 layer(silk,-1.27,2.54,[[-15,1.43],[-10.53,-.1],[-14.12,-6.76],[-18.01,-4.47]])
 for(let s of [-1,1]){
  let z=s*1.61
  line(g,gold,.26,[[4,.75,z],[13,-.37,z],[23,-4.42,z],[28,-2.16,z]])
  line(g,bronze,.37,[[-26,-5.76,z],[-9,-11,z],[2,-11.52,z],[13,-11.33,z]])
  layer(gold,z,.07,[[-27,-6],[-17,-4],[-6,-7],[-1,-6.3],[-5,-8.8],[-16,-6]],.02)
  layer(bronze,z,.11,[[-36,-6.4],[-42,-7.27],[-35,-2.28],[-30,3],[-15,2.42],[-25,.89],[-28,-5.2],[-32,-9.5],[-44,-8.25]],.08)
  oval(g,black,-21,-3.78,z,10.68,5.64,.7,[0,0,-.19])
  ring(g,bronze,-21,-3.78,z*1.33,10,5.3,1.12,-.19)
  ring(g,gold,-21,-3.78,z*1.58,8.52,4.21,.53,-.19)
  oval(g,bronze,-21,-3.78,z*1.62,6.9,3.53,.83,[0,0,-.2])
  oval(g,gold,-21,-3.78,z*1.93,5.53,2.88,.95,[0,0,-.2])
  oval(g,silk,-21,-3.78,z*2.39,3.43,1.42,.46,[0,0,-.2])
  oval(g,hot,-21,-3.4,z*2.52,2.41,.51,.18,[0,0,-.2])
  oval(g,gold,21.81,-4.34,z,1.43,1.41,.68)
 }
 return g
}
export function createCharacter(){
 const model=new T.Group();model.name='Feiyu 01'
 const body=group(model,'Uniform');body.rotation.y=1.13
 const head=group(body,'Head',0,156.38,1.2)
 head.rotation.order='YXZ';head.rotation.y=-.66;head.rotation.x=.022;head.rotation.z=-.046
 headModel(head);hairModel(head);uniform(body);skirt(body);legs(body);arms(body)
 const prop=accessory(model,body)
 model.scale.setScalar(.01)
 return {model,head,prop}
}
