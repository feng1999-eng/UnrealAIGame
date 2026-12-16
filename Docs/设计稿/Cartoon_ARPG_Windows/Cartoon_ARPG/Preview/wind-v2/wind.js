import * as T from 'three'
import audioURL from './wind.wav'
import yard from './clearing.png'
import actor from './caster.png'
const $=q=>document.querySelector(q),main=$('main'),R=new T.WebGLRenderer({antialias:true,alpha:false}),scene=new T.Scene()
main.prepend(R.domElement)
const W=1600,H=900,D=7,cam=new T.OrthographicCamera(0,W,H,0,.1,5000)
cam.position.z=2500
const {sin,cos,pow,PI,sqrt,abs,min,max}=Math,TAU=PI*2
const clamp=x=>min(1,max(0,x)),mix=(a,b,t)=>a+(b-a)*t,fract=x=>x-Math.floor(x)
function smooth(a,b,t){const u=clamp((t-a)/(b-a));return u*u*(3-2*u)}
const seed=i=>fract(sin(18.45+i*77.43)*16635.73)
const vert=`varying vec2 st;
void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`
function plane(order,fragmentShader,uniforms,add=false){
 const material=new T.ShaderMaterial({uniforms,vertexShader:vert,fragmentShader:'varying vec2 st;\n'+fragmentShader,depthWrite:false,transparent:true,depthTest:false,blending:add?T.AdditiveBlending:T.NormalBlending})
 const obj=new T.Mesh(new T.PlaneGeometry(1,1),material)
 obj.renderOrder=order;scene.add(obj);return obj
}
// Screen-facing tapered ink strokes batched into two dynamic meshes.
class Ink{
 constructor(order){
  this.geom=new T.BufferGeometry()
  this.p=new T.BufferAttribute(new Float32Array(100000*3),3).setUsage(T.DynamicDrawUsage)
  this.c=new T.BufferAttribute(new Float32Array(100000*4),4).setUsage(T.DynamicDrawUsage)
  this.geom.setAttribute('position',this.p);this.geom.setAttribute('tint',this.c)
  const indices=[]
  for(let j=0;j<99996;j+=2)indices.push(j,j+1,j+2,j+1,j+3,j+2)
  this.geom.setIndex(indices)
  this.obj=new T.Mesh(this.geom,new T.ShaderMaterial({transparent:true,side:T.DoubleSide,depthWrite:false,depthTest:false,forceSinglePass:true,
   vertexShader:`attribute vec4 tint;varying vec4 color;
   void main(){color=tint;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:'varying vec4 color;void main(){gl_FragColor=color;}'}))
  this.obj.renderOrder=order;this.obj.frustumCulled=false;scene.add(this.obj)
 }
 begin(){this.n=0;this.count=0}
 pair(x,y,dx,dy,col,a){
  const j=this.n
  this.p.setXYZ(j,x+dx,y+dy,0);this.p.setXYZ(j+1,x-dx,y-dy,0)
  for(let k=j;k<=j+1;k++)this.c.setXYZW(k,(col>>16)/255,((col>>8)&255)/255,(col&255)/255,a)
  if(!this.first){let id=this.geom.index.array;let i=this.count;id[i]=j-2;id[i+1]=j-1;id[i+2]=j;id[i+3]=j-1;id[i+4]=j+1;id[i+5]=j;this.count+=6}
  this.first=false;this.n+=2
 }
 stroke(n,fn,w,col,alpha=1){
  if(alpha<=0||w<=0)return
  this.first=true
  let [x,y]=fn(0)
  for(let i=0;i<=n;i++){
   let s=i/n,[X,Y]=fn((i+1)/n),dx=X-x,dy=Y-y,l=Math.hypot(dx,dy)||1
   let r=w*.5*pow(max(0,sin(PI*s)),.68)/l
   this.pair(x,y,-dy*r,dx*r,col,alpha);x=X;y=Y
  }
 }
 arc(x,y,rx,ry,a,span,w,col,op=1,tilt=0,grow=0){
  this.stroke(36,s=>{let f=a+span*s,X=rx*cos(f)*(1+s*grow),Y=ry*sin(f)*(1+s*grow)
   return [x+X*cos(tilt)-Y*sin(tilt),y+Y*cos(tilt)+X*sin(tilt)]},w,col,op)
 }
 fleck(x,y,dx,dy,w,c,alpha){this.stroke(2,k=>[x+dx*k,y+dy*k],w,c,alpha)}
 end(){
  this.geom.setDrawRange(0,this.count)
  for(let b of [this.p,this.c,this.geom.index]){
   b.clearUpdateRanges();b.addUpdateRange(0,b===this.geom.index?this.count:this.n*b.itemSize);b.needsUpdate=true
  }
 }
}
const back=new Ink(1),front=new Ink(6),low=new Ink(-6)
import fxShader from './effects.glsl'
const WHITE=0xffffff,ICE=0xc9f7ff,SKY=0x77d6ff
const shaderParams=o=>Object.fromEntries(Object.entries(o).map(([key,value])=>[key,{value}]))
function settings(obj,o){for(let k in o)obj.material.uniforms[k].value=o[k]}
function at(o,x,y,w,h){o.position.set(x,y,0);o.scale.set(w,h,1)}
const noise=new T.DataTexture(Uint8Array.from({length:65536},(_,i)=>Math.floor(256*seed(i))),256,256,T.RedFormat)
noise.wrapT=noise.wrapS=T.RepeatWrapping;noise.magFilter=noise.minFilter=T.LinearFilter;noise.needsUpdate=true
const fx=plane(3,fxShader,shaderParams({noiseTex:noise,t:0,spin:0,tilt:0,roll:0,power:0,extension:0,ratio:0,burst:0,fade:0,scale:new T.Vector2()}))
const bg=plane(-10,`
 uniform sampler2D tex;uniform vec2 pan,source;uniform float zoom,grade,night,light,zoomBlur,blast,flash,focus,clock;
 void main(){
 vec2 v=st-.5;vec2 p=st*vec2(1600.,900.);
 vec2 q=(p-source)/vec2(450.,330.);
 float r=length(q);
 vec2 uv=(st-.5)/zoom+.5+pan;
 uv-=normalize(q+vec2(.001))*blast*.021*exp(-pow(abs(r-focus)*9.,2.));
 vec3 scene=texture2D(tex,uv).rgb;
 if(zoomBlur>.001){
  for(int i=1;i<9;i++){
   float x=float(i);scene+=texture2D(tex,uv+vec2(.008*x*zoomBlur,0.)).rgb;
  }
  scene/=9.;
 }
 float vignet=length(v*vec2(1.,1.15));
 scene*=1.-.45*smoothstep(.36,.81,vignet);
 scene*=1.-grade*vec3(.51,.38,.25);
 scene=mix(scene,vec3(.024,.051,.105)+.16*vec3(.14,.47,.65)*exp(-9.*dot(v,v)),night);
 scene+=vec3(.2,.66,1.)*exp(-r*r*1.1)*light;
 scene+=vec3(.4,.7,.93)*blast*exp(-r*r*.66)*.6;
 scene=mix(scene,vec3(.81,.93,1.),flash);
 gl_FragColor=vec4(scene,1.);
 }`,shaderParams({tex:null,pan:new T.Vector2(),source:new T.Vector2(),grade:0,night:0,zoom:1,light:0,zoomBlur:0,blast:0,flash:0,focus:0,clock:0}))
at(bg,800,450,W+50,H+40)
const hero=plane(-4,`
 uniform vec4 crop;uniform sampler2D tex;uniform float charge,impact;
 float matte(vec3 x){return 1.-smoothstep(.085,.82,x.g-max(x.r,x.b));}
 void main(){
 vec2 uv=crop.xy+st*crop.zw;
 vec3 c=texture2D(tex,uv).rgb;
 float m=matte(c);
 if(m<.012)discard;
 c.g=min(c.g,max(c.r,c.b)*.91);
 float onTop=1.-matte(texture2D(tex,uv+vec2(-1.,2.8)/1254.).rgb);
 float onRight=1.-matte(texture2D(tex,uv+vec2(3.,.5)/1254.).rgb);
 c=mix(c,c*vec3(.65,.83,1.),charge*.6);
 c+=charge*(onTop*.66+pow(st.y,4.)*.41)*vec3(.42,.89,1.);
 c+=impact*(onRight*.94+st.x*.32)*vec3(.62,.89,1.);
 gl_FragColor=vec4(c,m);
 }`,shaderParams({crop:new T.Vector4(),tex:null,charge:0,impact:0}))
function glow(order,color){
 return plane(order,`uniform float strength;uniform vec3 col;void main(){
 vec2 p=(st-.5)*2.;float r=length(p);gl_FragColor=vec4(col,pow(max(0.,1.-r),2.4)*strength);
 }`,shaderParams({strength:0,col:new T.Vector3(...color)}),true)
}
const haze=glow(-1,[.26,.69,1]),hot=glow(5,[.26,.62,1]),gleam=glow(7,[.48,.86,1])
function shine(o,x,y,w,h,strength){at(o,x,y,w,h);settings(o,{strength})}
// Ballistic debris. Each fragment has a lit facet, a shadow facet and a dark contour.
function chip(batch,x,y,r,a,alpha){
 const dx=r*cos(a),dy=r*sin(a)
 batch.fleck(x-dx,y-dy,dx*2,dy*2,r*1.43,0x31232b,alpha)
 batch.fleck(x-.86*dx,y-.86*dy,1.71*dx,1.71*dy,.99*r,0x936248,alpha)
 batch.fleck(x-.69*dx,y-.69*dy+r*.21,1.12*dx,1.12*dy,r*.35,0xe0b289,alpha)
}
// Inked effects-cel silhouettes. The cloud lobes overlap as dust boils upwards.
function dustTexture(){
 let el=document.createElement('canvas');el.width=512;el.height=336;let c=el.getContext('2d')
 const fill=(s,f)=>{c.fillStyle=f;c.fill(new Path2D(s))}
 fill('M8 305 Q40 301 59 281 Q35 243 77 216 Q83 146 146 146 Q130 132 154 107 C143 41 207 19 242 41 C304 -10 397 59 383 126 Q456 146 436 214 Q490 237 472 287 L507 322 Q463 334 395 315 Q312 354 188 312 Q130 339 8 305','#a7816f')
 fill('M11 303 Q54 297 66 273 Q47 237 90 218 Q94 164 141 155 Q167 149 156 116 Q136 79 188 46 Q221 27 248 48 C306 -4 386 60 379 128 Q440 141 432 211 Q472 225 468 278 Q426 253 411 279 Q410 234 357 217 Q295 217 307 269 Q263 194 217 235 Q205 169 145 202 Q121 223 146 245 Q94 247 97 288 Z','#debb91')
 fill('M63 234 Q68 194 121 204 Q135 166 170 170 Q150 140 177 120 Q147 54 223 48 Q251 50 253 65 Q294 4 348 59 Q382 96 365 129 Q421 146 408 189 Q382 149 326 173 Q342 118 291 122 Q308 143 295 156 Q260 100 219 148 Q203 166 213 181 Q168 156 130 214 Q81 206 63 234','#fae1b6')
 fill('M156 119 Q136 89 167 74 Q151 100 171 125 Z M242 61 Q264 65 261 94 Q248 68 211 67 Z M366 105 Q386 126 377 142 Q356 116 337 125 Z M157 187 Q191 146 216 192 Q191 165 157 187','#b78e70')
 const tex=new T.CanvasTexture(el);tex.colorSpace=T.SRGBColorSpace;return tex
}
const dustMap=dustTexture(),clouds=[]
for(let i=0;i<31;i++){
 const o=new T.Sprite(new T.SpriteMaterial({transparent:true,map:dustMap,depthTest:false,depthWrite:false}))
 o.renderOrder=i<14?-3:5.2;scene.add(o);clouds.push(o)
}
function cloud(i,x,y,w,h,q,opacity){
 let o=clouds[i];o.visible=q>0&&q<1&&opacity>.001
 if(!o.visible)return
 at(o,x,y+h*.42,w,h);o.material.rotation=.15*sin(i*7+q*2)
 o.material.opacity=opacity*smooth(0,.09,q)*(1-smooth(.45,1,q))
}
// A world-space landing scar persists after the wind has dispersed.
function scar(x,y,r,alpha){
 low.fleck(x-r,y,2*r,0,r*.43,0x412938,alpha*.32)
 for(let i=0;i<118;i++){
  let a=i*2.4,c=cos(a),s=sin(a)*.177,d=r*(.58+seed(i)*.39)
  let h=seed(127+i)
  let edge=k=>[x+c*d*(1+k*k*(.18+h*.42))+h*23*sin(k*11+i),y+s*d*(1+k*k*(.3+h*.39))+7*h*cos(k*18+i)]
  low.stroke(11,edge,h*3.7+1,0x4c2d32,alpha*(.29+h*.69))
  low.arc(x,y,d,d*.16,a,.2+h*.97,2+seed(i)*8,i%4===0?0xeac795:0x623a2b,alpha*.73,.012,.03)
  if(i%3===0)chip(low,x+c*d*1.22,y+s*d*1.23,1+7*h,a,alpha)
 }
}
// Cinematic camera moves, keyed to the palm and to the world-space release.
const release=3.50,hit=4.47
let solo=false
function layout(t){
 let e=t-hit,p=smooth(.7,1.86,t),wind=smooth(2.77,3.13,t)
 let phase=t<3.13?0:t<3.39?1:t<release?2:3
 // Sprite coordinates in the source atlas, y measured from the upper edge.
 const [x0,y0,w,h,palmX,palmY,pivot]=[
 [20,0,450,626,215,14,313],[632,52,580,574,720,109,934],
 [17,660,566,558,549,709,277],[584,773,668,445,1210,920,918]][phase]
 let scale=mix(1.28,.731,p)+.045*smooth(1.9,2.72,t)-wind*.143
 let base=mix(-306,156,p)-29*wind
 let center=868-87*p-240*wind
 let chase=smooth(3.53,4.10,t)
 if(phase>=1){scale=.69;base=141;center=(phase===1?523:phase===2?490:490)-803*chase}
 let handX=center+(palmX-pivot)*scale,handY=base+(y0+h-palmY)*scale
 let radius=scale*(41+43*smooth(.06,.84,t)+7*sin(PI*smooth(.78,1.32,t)))
 let size=scale*666
 let x=handX,y=handY+radius+5*scale
 let tilt=.33-.11*p+.035*sin(5.8*t),roll=-.042+.055*sin(2.7*t)
 if(phase===1){roll=.38;tilt=.22;size*=.86}
 if(phase===2){roll=-.43;tilt=.33;x+=.7*radius;y-=.19*radius}
 const travel=clamp((t-release)/(hit-release))
 const slam=smooth(3.51,3.78,t),follow=smooth(3.91,4.46,t)
 if(t>=release){
  x=741+190*slam-125*follow-94*smooth(4.57,4.95,t)
  y=395+54*slam-59*follow-4*smooth(hit,4.79,t)
  roll=-.27+.43*sin(travel*4.3)
  tilt=.17+.52*slam-.47*follow
  size=358+244*slam-355*follow
  radius=size*.142
 }
 if(solo){
  let z=smooth(2.67,3.48,t)
  x=800-400*z+788*travel-388*smooth(4.47,5.01,t);y=460+10*sin(t*5)-28*travel
  roll=.17*sin(t*3.4)-.21*travel;tilt=.54+.23*sin(t*2.95);size=511-202*z+54*sin(travel*PI)
  radius=size*.173*(.57+.43*smooth(0,.7,t))
 }
 radius*=smooth(.005,.53,t)
 hero.visible=!solo&&center>-270
 at(hero,center+(x0+w*.5-pivot)*scale,base+h*.5*scale,w*scale,h*scale)
 hero.material.uniforms.crop.value.set(x0/1254,1-(y0+h)/1254,w/1254,h/1254)
 let zoom=1.78-.51*p+.07*wind+.44*slam-.66*follow
 if(phase===1||phase===2)zoom=1.34
 let panX=mix(-.081,.151,chase)-.115*follow,panY=.12*(1-p)+.02-.105*(slam-follow)
 bg.material.uniforms.pan.value.set(panX,panY)
 const flash=1-smooth(.0,.135,e)
 const blast=smooth(0,.18,e)*(1-smooth(.97,1.52,e))
 const bright=smooth(.03,.8,t)*(1-smooth(3.48,3.82,t))
 settings(hero,{charge:bright,impact:0})
 settings(bg,{zoom,grade:.14+.44*smooth(.1,1.3,t)*(1-smooth(4.61,6.41,t)),night:+solo,
 light:bright*.29+.4*sin(travel*PI),zoomBlur:sin(travel*PI),flash:e>=0?flash*.69:0,
 focus:.1+1.6*smooth(.02,.78,e),blast})
 bg.material.uniforms.source.value.set(x,y)
 return {x,y,tilt,roll,size,radius,base,center,scale,phase,travel,blast}
}
function frame(t){
 const {x,y,tilt,roll,size,radius,base,center,scale,phase,travel,blast}=layout(t)
 const dt=t-hit
 const windup=smooth(.47,1.29,t),power=smooth(.58,1.28,t)*(1-smooth(-.01,.075,dt))
 const length=(.3+.7*smooth(.53,1.47,t)+.1*sin(smooth(.85,1.36,t)*PI))*(1+.048*sin(t*42))
 const charge=smooth(0,.54,t),spin=2.4*t+9.4*(t-.80)*windup+travel*6.9
 const overdrive=sin(smooth(.14,.72,t)*PI)
 const sizeR=radius*(1+.055*sin(t*28))*(1-.24*smooth(-.11,0,dt))
 const expand=smooth(.013,.36,dt),disperse=smooth(.91,1.48,dt)
 const full=sizeR+(solo?270:307)*pow(expand,.48)+disperse*33
 const alpha=smooth(0,.17,t)*(1-disperse)
 const norm=max(1,size,full*1.47),width=norm*2.74,height=2*max(full*1.63,size*1.36*(tilt+abs(roll)+.055))
 at(fx,x,y,width,height)
 fx.material.uniforms.scale.value.set(width/norm,height/norm)
 settings(fx,{t,power,ratio:max(.001,full/norm),spin,tilt,roll,extension:length*size/norm,burst:blast,fade:alpha})
 fx.visible=alpha>0
 shine(haze,x,y,full*10,full*8,.63*alpha)
 shine(hot,x,y,full*4.3,full*4.3,(.05+.07*overdrive)*alpha)
 shine(gleam,x,y,norm*2.9,full*1.4,.06*power+.12*blast)
 const kick=dt>=0?22*(1-smooth(.02,.72,dt))*(1-.6*expand):0
 const shake=kick+power*2.5+sin(travel*PI)*4
 cam.position.set(shake*sin(137*t),shake*cos(97*t),2500)
 back.begin();front.begin();low.begin()
 clouds.forEach(o=>o.visible=false)
 if(hero.visible){
  const span=scale*[180,205,263,311][phase]
  low.fleck(center-span*1.3,base,span*2.42,6,span*.29,0x513548,.54)
  low.fleck(center-span*1.15,base,span*2.2,3,span*.17,0x382337,.53)
 }
 if(dt<.1){
  // Wind pressure at the feet and leaves caught in the updraft.
  const strength=(solo?0:1)*charge*(1-smooth(3.46,3.87,t))
  let ground=solo?145:base+8
  for(let i=0;i<22;i++){
   const k=fract(t*1.4+seed(i*13)),a=i*1.5+7*t
   let d=(120+340*k)*scale
   let opacity=sin(k*PI)*strength*.74
   low.arc(center,ground+29*k,d,.126*d,a,1.7+seed(i)*1.4,(i%5?4:17)*k+2,i%3?WHITE:0xffe4ac,.83*opacity,.01,.23)
  }
  for(let i=0;i<46;i++){
   let q=fract(t*.7+seed(i)),a=i*2+t*5,d=(230+260*seed(i+8))*scale
   let xx=center+cos(a)*d,yy=ground+sin(a)*d*.15+q*q*660*scale
   let k=q*PI
   let batch=i%5?low:front
   if(i%4!==0)chip(batch,xx,yy,(2+seed(77+i)*8)*scale,a,strength*sin(k))
   else{
    const l=12+seed(i)*27
    batch.stroke(8,f=>[xx+f*l*cos(a),yy+l*f*sin(a)+sin(f*PI)*6],l*.35,0x324b27,strength*sin(k))
    batch.stroke(8,f=>[xx+f*l*cos(a),yy+l*f*sin(a)+sin(f*PI)*6+2],l*.18,0x99ba45,strength*sin(k))
   }
  }
  if(!solo)for(let i=0;i<14;i++){
   const q=fract(t*1.36+i*.214),dir=i%2?1:-1
   let h=scale*76*q
   cloud(i,center+dir*scale*(90+410*sqrt(q)),ground-20+sin(i)*12,h*3.5,h,q,power*.88)
  }
  // Condensing wind tendrils and turbulent cross currents, aligned to the disk.
  for(let i=0;i<22;i++){
   let a=seed(i)*TAU+spin*.42,q=fract(t*1.72+i*.15)
   let d=42+(1-q)*(275+130*seed(i))
   let s=sin(q*PI)*charge*(1-windup)
   back.arc(x,y,d,d*.58,a,3,1+7*seed(i+2),WHITE,s,i*1.79,-.75)
  }
  for(let i=0;i<41;i++){
   let q=fract(t*(1.9+seed(i))+seed(i*9)),d=(.38+.71*seed(1+i))*size*length
   const a=spin*.81+i*2.4
   let noise=seed(716+i),off=(noise-.5)*42
   let s=sin(q*PI)*power
   let span=.46+seed(61+i)*1.84
   let sign=sin(a+span/2)
   let pass=sign<0?front:back
   pass.arc(x,y+off,d,d*tilt,a,span,1+seed(i*4+6)*(i%6?4:15),i%8?WHITE:ICE,
      s*(i%5?.58:.91),roll,.16)
  }
  for(let i=0;i<25;i++){
   let a=spin*.55+i*2.4,q=fract(t*2.1+seed(i*3)),d=size*(.39+seed(277+i)*.63)
   let mode=i%2?-1:1,h=mode*(48+seed(i+5)*80)
   const s=power*sin(q*PI)*.57
   low.stroke(28,f=>{
    let v=a+f*1.8,r=d*(.48+f*.66)
    return [x+r*cos(v),y+r*(sin(v)*tilt+sin(roll)*cos(v))+h*f*f]
   },i%4?2:9,WHITE,s)
  }
  for(let i=0;i<16;i++){
   let d=sizeR*(1.03+.19*seed(i)),a=i*2.4-t*(4+9*seed(i+71))
   front.arc(x,y,d,d*(.55+.42*seed(i*10)),a,.91+seed(i+8)*2.9,.9+seed(i)*3.8,i%7?WHITE:SKY,.81*alpha,i*.94,.19)
  }
 }
 // Fast pan: distant trees smear while thin air channels peel off the flight path.
 if(travel>0&&dt<.08){
  const move=smooth(0,.36,travel)*(1-smooth(-.08,.05,dt))
  for(let i=0;i<41;i++){
   const h=seed(i+200)*2-1,reach=(310+seed(i+14)*1030)*move
   const slope=sin(t*6+i)*.21
   back.stroke(18,k=>[x-reach*k,y+h*128+k*(h*130+sin(i*4+k*7-t*16)*65)+slope*k*reach],
    i%7?1.5+seed(i)*4:17,WHITE,move*(.23+.55*seed(i)))
  }
  for(let i=0;i<100;i++){
   let k=fract(seed(i*17)+t*2.5),xx=1740-2010*k,yy=seed(i+3)*920
   front.fleck(xx,yy,75+seed(i*3)*392,-11,i%7?1.6:4,i%3?WHITE:0x10102e,.41*move*abs(yy-450)/420)
  }
 }
 // A drawn smear ties the over-arm whip to the release.
 if(!solo && t>3.315 && t<3.65){
  const q=smooth(3.315,3.405,t)*(1-smooth(3.405,3.65,t))
  for(let i=0;i<24;i++){
   let w=seed(i+7),a=w*142-71
   back.stroke(33,f=>[223+i*7+f*(640-i*5),531+223*sin(f*2.96)-157*f+a*(1-.65*f)],2+w*w*22,i%4?WHITE:ICE,q*(.18+.75*seed(i+13)))
  }
 }
 if(dt>=0){
  const g=solo?170:188
  const b=smooth(0,.19,dt),tail=1-smooth(1.83,2.52,dt)
  if(!solo)scar(x,g,388*b,.88*b*tail)
  for(let i=0;i<31;i++){
   const q=clamp((dt-seed(i)*.21)/(1.62+.71*seed(i*7)))
   const a=i*2.4,start=85+225*seed(i+71),d=start+sqrt(q)*(180+490*seed(i))
   const h=(35+136*seed(i*3))*smooth(0,.26,q)+54*q
   let xx=x+cos(a)*d,yy=g+sin(a)*.117*d+pow(q,1.6)*145
   if(i<14)yy+=40;else yy-=41
   if(!solo)cloud(i,xx,yy,1.67*h,h,q,.96)
  }
  for(let i=0;i<168;i++){
   let q=clamp(dt/(.59+1.77*seed(i))),a=i*2.4,d=121+sqrt(q)*(220+750*seed(i*7))
   let xx=x+d*cos(a),yy=g+d*sin(a)*.21+4*q*(1-q)*(94+650*seed(i+12))
   let w=seed(i*5)*(i%11?6:21)+2
   chip(i%4?back:front,xx,yy,w,a+q*11,(1-q*q)*smooth(0,.08,q))
  }
  for(let i=0;i<37;i++){
   let q=clamp((dt-.003*i)/(.51+seed(i))),d=162+781*sqrt(q)
   front.arc(x,g+33+q*80,d,d*.22,i*1.41+t*2,1.33,2+19*seed(i),WHITE,.81*(1-q),.01,.18)
  }
  // Blast field: long slashing gusts curve around the expanding dome.
  for(let i=0;i<49;i++){
   let a=t*(i%2?4:-6)+i*2.4,d=full*(1+.52*seed(i))
   let w=seed(i*3+5)
   const h=i%2?.31:.76
   const k=sin(i*4.2)*.63
   const op=blast*sin(PI*fract(t*2.2+seed(i)))
   let pass=i%3?back:front
   pass.arc(x,y,d,d*h,a,1.7+seed(i+2)*1.5,2+w*w*33,i%7?WHITE:ICE,op,k,.23)
  }
  for(let i=0;i<165;i++){
   let q=clamp(dt/(.18+seed(i)*.49)),a=i*2.4,r=full*(.83+q*1.9)
   front.fleck(x+r*cos(a),y+r*sin(a),cos(a)*(120+143*seed(i)),sin(a)*229,i%6?2:9,WHITE,(1-q)*b)
  }
  for(let i=0;i<19;i++){
   let q=clamp((dt-.85)/(.45+.59*seed(i)))
   let d=(full+sqrt(q)*510)
   let a=t*5+i
   front.arc(x,y,d,d*.63,a,1.55,1+15*seed(i+18),WHITE,.47*sin(PI*q),i*2.4,.24)
  }
 }
 back.end();front.end();low.end();R.render(scene,cam)
}
// Sound is optional. When enabled the audio clock owns playback, including slow motion.
const sound=new Audio(audioURL.replace('audio/wave;', 'audio/wav;'))
sound.preservesPitch=false;sound.loop=true;sound.volume=.76
let audible=false
function syncSound(){
 const active=audible&&playing
 if(!active){sound.pause();return}
 sound.currentTime=clock%D;sound.playbackRate=rate
 sound.play().catch(err=>{if(err.name!=='AbortError'){audible=false;showAudio()}})
}
function showAudio(){
 $('#sound').classList.toggle('on',audible)
 $('#sound').textContent=audible?'音效 开':'音效 关'
}
$('#sound').onclick=()=>{audible=!audible;syncSound();showAudio()}
let idle
function controls(){
 clearTimeout(idle);main.classList.remove('hide')
 if(playing)idle=setTimeout(()=>{if(!main.querySelector('header:hover, footer:hover'))main.classList.add('hide')},2400)
}
addEventListener('pointermove',controls)
addEventListener('pointerdown',controls)
let clock=0,playing=true,rate=1,last=0,loaded=false
const stages=[[0,'蓄力'],[.78,'成形'],[1.8,'旋转'],[release,'投掷'],[hit,'爆散'],[5.87,'余波']]
const slider=$('input')
function seek(t){
 clock=t;slider.value=Math.round(t*1000);$('#time').textContent=t.toFixed(2)+'s'
 $('#fill').style.width=(t/D*100)+'%'
 stages.forEach(([start,,el],i)=>el.classList.toggle('active',t>=start&&t<(stages[i+1]?.[0]??7)))
 if(loaded)frame(t)
}
function play(v){
 playing=v;controls();syncSound();$('#play').innerHTML='<svg viewBox="0 0 20 20" fill="currentColor"><path d="'+(v?'M3 1h5v18H3zM12 1h5v18h-5z':'M4 1L19 10L4 19z')+'"/></svg>'
}
for(let a of stages){
 let el=document.createElement('button');a.push(el);el.innerText=a[1];el.style.left=(a[0]/D*100)+'%'
 el.onclick=()=>{seek(a[0]+.18);play(false)};$('#markers').append(el)
}
function restart(){seek(0);play(true)}
$('#play').onclick=()=>play(!playing);$('#restart').onclick=restart
slider.onpointerdown=()=>play(false);slider.oninput=()=>{play(false);seek(+slider.value/1000)}
$('.speeds').onclick=e=>{if(e.target.tagName!=='BUTTON')return;rate=parseFloat(e.target.innerText);sound.playbackRate=rate;$('.speeds .on').classList.remove('on');e.target.classList.add('on')}
for(let i=0;i<2;i++)$('nav').children[i].onclick=()=>{solo=!!i;$('nav .on').classList.remove('on');$('nav').children[i].classList.add('on');seek(clock)}
$('#expand').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
R.domElement.onclick=()=>play(!playing)
onkeydown=e=>{
 controls();if(e.code==='KeyM')$('#sound').click()
 if(e.code==='Space'){e.preventDefault();play(!playing)}
 if(e.code==='KeyR')restart()
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();play(false);seek(max(0,min(D,clock+(e.key==='ArrowLeft'?-1:1)/60)))}
}
function tick(now){
 if(playing)seek(audible&&!sound.paused?sound.currentTime%D:(clock+min(.08,(now-last)/1000)*rate)%D)
 last=now;requestAnimationFrame(tick)
}
function resize(){let w=Math.round(min(2400,main.clientWidth*devicePixelRatio));R.setSize(w,Math.round(w*9/16),false);if(loaded)seek(clock)}
onresize=resize;resize()
Promise.all([yard,actor].map(path=>new T.TextureLoader().loadAsync(path))).then(([background,sheet])=>{
 settings(bg,{tex:background});settings(hero,{tex:sheet})
 loaded=true;$('#wait').remove();play(true);seek(0)
 last=performance.now();requestAnimationFrame(tick)
})
