import * as T from 'three'
import fxShader from './effects.glsl'
export const release=3.50,hit=4.47,duration=7
export function createWindEffect(){
const scene=new T.Group()
const {sin,cos,pow,PI,sqrt,abs,min,max}=Math,TAU=PI*2
const clamp=x=>min(1,max(0,x)),mix=(a,b,t)=>a+(b-a)*t,fract=x=>x-Math.floor(x)
function smooth(a,b,t){const u=clamp((t-a)/(b-a));return u*u*(3-2*u)}
const seed=i=>fract(sin(18.45+i*77.43)*16635.73)
const vert=`varying vec2 st;
void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`
function plane(order,fragmentShader,uniforms,add=false){
 const material=new T.ShaderMaterial({uniforms,vertexShader:vert,fragmentShader:'varying vec2 st;\n'+fragmentShader,depthWrite:false,transparent:true,depthTest:false,blending:add?T.CustomBlending:T.NormalBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneFactor,blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor})
 const obj=new T.Mesh(new T.PlaneGeometry(1,1),material)
 obj.renderOrder=order;scene.add(obj);return obj
}
// Screen-facing tapered ink strokes batched into two dynamic meshes.
class Ink{
 constructor(order){
  this.geom=new T.BufferGeometry()
  this.p=new T.BufferAttribute(new Float32Array(30000*3),3).setUsage(T.DynamicDrawUsage)
  this.c=new T.BufferAttribute(new Float32Array(30000*4),4).setUsage(T.DynamicDrawUsage)
  this.geom.setAttribute('position',this.p);this.geom.setAttribute('tint',this.c)
  this.geom.setIndex(new T.BufferAttribute(new Uint16Array(30000*3),1).setUsage(T.DynamicDrawUsage))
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
const WHITE=0xffffff,ICE=0xc9f7ff,SKY=0x77d6ff
const shaderParams=o=>Object.fromEntries(Object.entries(o).map(([key,value])=>[key,{value}]))
function settings(obj,o){for(let k in o)obj.material.uniforms[k].value=o[k]}
function at(o,x,y,w,h){o.position.set(x,y,0);o.scale.set(w,h,1)}
const noise=new T.DataTexture(Uint8Array.from({length:65536},(_,i)=>Math.floor(256*seed(i))),256,256,T.RedFormat)
noise.wrapT=noise.wrapS=T.RepeatWrapping;noise.magFilter=noise.minFilter=T.LinearFilter;noise.needsUpdate=true
const fx=plane(3,fxShader,shaderParams({noiseTex:noise,t:0,spin:0,tilt:0,roll:0,power:0,extension:0,ratio:0,burst:0,fade:0,scale:new T.Vector2()}))
function glow(order,color){
 return plane(order,`uniform float strength;uniform vec3 col;void main(){
 vec2 p=(st-.5)*2.;float r=length(p);gl_FragColor=vec4(col,pow(max(0.,1.-r),2.4)*strength);
 }`,shaderParams({strength:0,col:new T.Vector3(...color)}),true)
}
const haze=glow(-1,[.26,.69,1]),hot=glow(5,[.26,.62,1]),gleam=glow(7,[.48,.86,1])
function shine(o,x,y,w,h,strength){at(o,x,y,w,h);settings(o,{strength})}
// Local origin is the centre of the vortex. Flight and camera are external.
function update(t){
 const dt=t-hit, travel=clamp((t-release)/(hit-release))
 const z=smooth(2.67,3.48,t),x=0,y=0
 const roll=.17*sin(t*3.4)-.21*travel,tilt=.50+.19*sin(t*2.95)
 const size=475-175*z+54*sin(travel*PI)
 const radius=size*.173*(.57+.43*smooth(0,.7,t))*smooth(.005,.53,t)
 const blast=smooth(0,.18,dt)*(1-smooth(.97,1.52,dt))
 const windup=smooth(.47,1.29,t),power=smooth(.58,1.28,t)*(1-smooth(-.01,.075,dt))
 const length=(.3+.7*smooth(.53,1.47,t)+.1*sin(smooth(.85,1.36,t)*PI))*(1+.048*sin(t*42))
 const charge=smooth(0,.54,t),spin=2.4*t+9.4*(t-.80)*windup+travel*6.9
 const overdrive=sin(smooth(.14,.72,t)*PI)
 const sizeR=radius*(1+.055*sin(t*28))*(1-.24*smooth(-.11,0,dt))
 const expand=smooth(.013,.36,dt),disperse=smooth(.91,1.48,dt)
 const full=sizeR+264*pow(expand,.48)+disperse*33
 const alpha=smooth(0,.17,t)*(1-disperse)
 const norm=max(1,size,full*1.47),width=norm*2.74,height=2*max(full*1.63,size*1.36*(tilt+abs(roll)+.055))
 at(fx,x,y,width,height)
 fx.material.uniforms.scale.value.set(width/norm,height/norm)
 settings(fx,{t,power,ratio:max(.001,full/norm),spin,tilt,roll,extension:length*size/norm,burst:blast,fade:alpha})
 fx.visible=alpha>0
 shine(haze,x,y,min(1340,full*10),min(1280,full*8),.63*alpha)
 shine(hot,x,y,min(1340,full*4.3),min(1340,full*4.3),(.05+.07*overdrive)*alpha)
 shine(gleam,x,y,min(1360,norm*2.9),full*1.4,.06*power+.12*blast)
 back.begin();front.begin();low.begin()
 if(dt<.1){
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
 // Wind streams behind the accelerating vortex.
 if(travel>0&&dt<.08){
  const move=smooth(0,.36,travel)*(1-smooth(-.08,.05,dt))
  for(let i=0;i<41;i++){
   const h=seed(i+200)*2-1,reach=(215+seed(i+14)*438)*move
   const slope=sin(t*6+i)*.21
   back.stroke(18,k=>[x-reach*k,y+h*128+k*(h*130+sin(i*4+k*7-t*16)*65)+slope*k*reach],
    i%7?1.5+seed(i)*4:17,WHITE,move*(.23+.55*seed(i)))
  }
 }
 if(dt>=0){
  const b=smooth(0,.12,dt)
  // Blast field: long slashing gusts curve around the expanding dome.
  for(let i=0;i<49;i++){
   let a=t*(i%2?4:-6)+i*2.4,d=full*(1+.38*seed(i))
   let w=seed(i*3+5)
   const h=i%2?.31:.76
   const k=sin(i*4.2)*.63
   const op=blast*sin(PI*fract(t*2.2+seed(i)))
   let pass=i%3?back:front
   pass.arc(x,y,d,d*h,a,1.7+seed(i+2)*1.5,2+w*w*33,i%7?WHITE:ICE,op,k,.23)
  }
  for(let i=0;i<165;i++){
   let q=clamp(dt/(.18+seed(i)*.49)),a=i*2.4,r=full*(.76+q*.84)
   front.fleck(x+r*cos(a),y+r*sin(a),cos(a)*(76+78*seed(i)),sin(a)*109,i%6?2:9,WHITE,(1-q)*b)
  }
  for(let i=0;i<19;i++){
   let q=clamp((dt-.85)/(.73+.9*seed(i)))
   let d=(full+sqrt(q)*214)
   let a=t*5+i
   front.arc(x,y,d,d*.63,a,1.55,1+15*seed(i+18),WHITE,.47*sin(PI*q),i*2.4,.24)
  }
 }
 back.end();front.end();low.end()
}

function dispose(){
 scene.children.forEach(o=>{o.material.dispose();o.geometry.dispose()})
 noise.dispose()
 scene.clear()
}
return {object:scene,update,dispose}
}
