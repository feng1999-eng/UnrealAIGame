import * as T from 'three'
import yard from '../0.png'
const $=q=>document.querySelector(q),main=$('main'),R=new T.WebGLRenderer({antialias:true,alpha:false}),scene=new T.Scene()
main.prepend(R.domElement)
const W=1600,H=900,D=6.5,cam=new T.OrthographicCamera(0,W,H,0,.1,5000)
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
const u={bg:{value:null},dark:{value:0},charge:{value:0},flash:{value:0},pos:{value:new T.Vector2()},shake:{value:new T.Vector2()}}
const bg=plane(-10,`
uniform sampler2D bg;
uniform float dark,charge,flash;
uniform vec2 pos,shake;
void main(){
 vec2 uv=(st-.5)*.975+.5+shake;
 vec2 v=(st-.5)*vec2(1.5,1.);
 vec3 base=texture2D(bg,uv).rgb;
 vec3 deep=vec3(.016,.033,.083)+vec3(.02,.095,.15)*max(0.,1.-length(v)*1.3);
 base=mix(base*(vec3(.90,.94,1.)-charge*vec3(.34,.24,.11)),deep,dark);
 base*=1.-.43*smoothstep(.28,.96,length(v));
 base*=.46+.54*smoothstep(.0,.20,min(st.y,1.-st.y));
 vec2 ground=(st*vec2(1600.,900.)-pos)/vec2(300.,90.);
 base*=1.-.48*exp(-dot(ground,ground)*1.8)*charge;
 base+=vec3(.02,.33,.48)*exp(-dot(ground,ground)*2.2)*charge;
 gl_FragColor=vec4(mix(base,vec3(.85,1.,1.),flash),1.);
}`,u)
bg.scale.set(W,H,1);bg.position.set(800,450,-1000)
function glow(order,col){
 return plane(order,`uniform float alpha;uniform vec3 col;
 void main(){float d=length(st-.5)*2.;float k=max(0.,1.-d);
 gl_FragColor=vec4(col,k*k*alpha);}`,{alpha:{value:1},col:{value:new T.Vector3(...col)}},true)
}
const halo=glow(0,[.02,.47,1]),bloom=glow(6,[.13,.72,1]),flare=glow(7,[.65,.96,1])
function shine(o,x,y,w,h,a){o.position.set(x,y,0);o.scale.set(w,h,1);o.material.uniforms.alpha.value=a}
// Screen-facing tapered ink strokes batched into two dynamic meshes.
class Ink{
 constructor(order){
  this.geom=new T.BufferGeometry()
  this.p=new T.BufferAttribute(new Float32Array(60000*3),3).setUsage(T.DynamicDrawUsage)
  this.c=new T.BufferAttribute(new Float32Array(60000*4),4).setUsage(T.DynamicDrawUsage)
  this.geom.setAttribute('position',this.p);this.geom.setAttribute('tint',this.c)
  const indices=[]
  for(let j=0;j<30000;j+=2)indices.push(j,j+1,j+2,j+1,j+3,j+2)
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
const back=new Ink(1),front=new Ink(5)
// Curved four-fold rotor with cel-shaded bevels, streaks and translucent afterimages.
function rotor(){
 const group=new T.Group(),parts=[]
 function layer(points,color,opacity,z){
  const path=new T.Shape()
  for(let i=0;i<points.length;i++){let p=points[i];if(i===0)path.moveTo(...p);else if(p.length===2)path.lineTo(...p);else path.quadraticCurveTo(...p)}
  path.closePath()
  const geometry=new T.ShapeGeometry(path,20)
  const mat=new T.MeshBasicMaterial({color,opacity,side:T.DoubleSide,transparent:true,depthTest:false,depthWrite:false,forceSinglePass:true})
  parts.push([mat,opacity])
  for(let j=0;j<4;j++){
   let b=new T.Mesh(geometry,mat)
   b.rotation.z=j*PI/2;b.position.z=z;b.renderOrder=2+z*.01;group.add(b)
  }
 }
 const wing=[[19,49],[112,77,353,-39],[232,-30,146,-59],[99,-73,51,-137],[41,-58,19,49]]
 layer(wing,0x168cef,.96,0)
 layer([[24,46],[122,70,352,-39],[238,-31,139,-53],[89,-74,48,-125]],0x7fefff,1,1)
 layer([[36,45],[126,65,350,-39],[214,-25,135,-44],[90,-55,50,-109]],0xf4ffff,1,2)
 layer([[35,32],[125,66,335,-34],[160,1,55,-26]],0xffffff,1,3)
 layer([[86,33],[147,34,280,-19],[160,18,86,17]],0x98eeff,.8,4)
 layer([[98,-49],[146,-101,283,-65],[175,-90,106,-34]],0xb4f6ff,.9,4)
 layer([[86,63],[166,78,306,-3],[183,61,86,63]],0xffffff,.98,4)
 layer([[132,-62],[218,-88,312,-53],[241,-69,132,-62]],0xffffff,.9,5)
 for(let k=1;k<=4;k++){
  let a=-k*.088;layer(wing.map(p=>p.map((_,i)=>{let j=i&~1;return (i%2?p[j]*sin(a)+p[j+1]*cos(a):p[j]*cos(a)-p[j+1]*sin(a))*(1-.038*k)})),0x80edff,.24/k,-k)
 }
 scene.add(group)
 return (x,y,a,s,tilt,roll,opacity)=>{
  group.position.set(x,y,0);group.rotation.set(tilt,roll,a,'YXZ');group.scale.setScalar(max(.0001,s))
  for(let [m,base] of parts)m.opacity=base*opacity
  group.visible=opacity>0
 }
}
const blades=rotor()
// Rotating sphere: angled great-circle filaments, funnel at the pole and a Fresnel rim.
const orb=new T.Mesh(new T.SphereGeometry(1,80,56),new T.ShaderMaterial({
 transparent:true,depthWrite:false,depthTest:false,uniforms:{t:{value:0},blast:{value:0},alpha:{value:1}},
 vertexShader:`varying vec3 n;void main(){n=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec3 n;uniform float t,blast,alpha;
 void main(){
 vec3 p=normalize(n);float r=length(p.xy),a=atan(p.y,p.x);
 float whirl=a-r*6.5+t*5.;
 float v=sin(whirl*4.+sin(whirl*3.)*.42);
 vec3 base=mix(vec3(.025,.29,.91),vec3(.06,.88,1.),.45+.31*v+.21*p.y);
 base+=vec3(.08,.16,.19)*smoothstep(.62,.72,v);
 for(int i=0;i<13;i++){
 float f=float(i);float ang=f*2.4+t*(.72+.035*f)+.43*r;
 float h=dot(p,normalize(vec3(cos(ang),sin(ang),.55*sin(f*2.+t*2.))))-.67*cos(f*3.2+t*3.);
 float q=smoothstep(.0,.5,.5+.5*sin(ang*2.+a*2.));
 base+=vec3(.45,.79,1.)*(1.-smoothstep(.0,.033,abs(h)))*q;
 }
 base+=vec3(.3,.84,1.)*pow(max(0.,v),14.)*.55;
 base+=vec3(.8,1.,1.)*exp(-r*r*10.)+vec3(.22,.54,.7)*exp(-r*r*3.);
 base+=vec3(.9,1.,1.)*smoothstep(.90,.996,r);
 base=mix(base,vec3(.83,.99,1.),blast*(.72-.57*r));
 gl_FragColor=vec4(base,alpha);
 }`
}))
orb.renderOrder=4;scene.add(orb)
const launch=3.45,hit=4.13
function frame(t){
 const flight=clamp((t-launch)/(hit-launch)),impact=t-hit
 const energy=smooth(0,1,t)*(1-smooth(5,6.38,t)),rise=smooth(.48,1.62,t)
 const burst=smooth(0,.37,impact)*(1-smooth(.78,1.3,impact))
 const fade=1-smooth(.82,1.31,impact)
 const speed=sin(t*3.7),squeeze=smooth(3.14,3.43,t)*(1-flight)
 const x=790-390*smooth(2.58,3.45,t)+795*pow(flight,1.19)-205*smooth(4.13,4.75,t)
 const y=452+14*speed*(1-flight)+32*sin(flight*PI)-16*flight
 const ground=y-177+82*flight
 const size=(1-.19*flight-.35*smooth(2.63,3.45,t)*(1-flight)-.06*squeeze)*(.99+.014*sin(13*t))
 const spin=1.45*t+5.1*t*smooth(0,1.4,t)+flight*5.1+.12*sin(t*5)
 const blast=impact>=0
 const sh=blast?10*pow(1-clamp(impact/.67),2):0
 cam.position.set(sh*sin(t*115),sh*cos(t*93),2500)
 u.shake.value.set(cam.position.x/W,cam.position.y/H)
 u.charge.value=energy;u.pos.value.set(x,ground);u.flash.value=blast?.63*(1-smooth(0,.21,impact)):0
 const core=(89*size*smooth(.0,.94,t)+180*burst)*(1-smooth(1.04,1.32,impact))
 const wingScale=rise*size*(1+.28*smooth(0,.28,impact))*(1-smooth(.24,.4,impact))
 let tilt=.58+.19*cos(3*t),roll=.13+.13*sin(3.4*t)
 blades(x,y,spin,wingScale,tilt,roll,(1-smooth(.0,.32,impact))*rise)
 orb.position.set(x,y,0);orb.scale.setScalar(max(.001,core));orb.material.uniforms.t.value=t
 orb.material.uniforms.blast.value=burst;orb.material.uniforms.alpha.value=fade
 shine(halo,x,y,1170*size,950*size,.95*energy)
 shine(bloom,x,y,core*5,core*5,.48*fade)
 shine(flare,x,y,core*10,core*.56,fade*(.42+.18*speed))
 back.begin();front.begin()
 const white=0xffffff,aqua=0x92faff,blue=0x299dff
 // Ground-level pressure rings and lifting grit
 for(let i=0;i<13;i++){
  let q=fract(i*.31+t*1.4),d=(65+q*238)*size
  back.arc(x,ground,d,d*.24,spin*.64+i*2,1.4+seed(i)*2,1+6*q,i%3?white:aqua,energy*(1-q)*.91)
 }
 for(let i=0;i<62;i++){
  let q=fract(t*.84+seed(i)),a=i*2+t*3.5,d=135+150*seed(i+8)
  let xx=x+cos(a)*d,yy=ground+sin(a)*d*.25+q*q*155
  back.fleck(xx,yy,-sin(a)*15,7*cos(a)+8,3+seed(i*3)*5,i%3?0x754837:0xffe8b4,.75*energy*sin(q*PI))
 }
 if(!blast){
  // Converging threads feed the core, then spiral out along the rotor.
  for(let i=0;i<34;i++){
   let q=fract(.78*t+seed(i)),a=spin*.61+i*2.4
   let d=(1-q)*335+42
   back.arc(x,y,d,d*(.3+seed(i)*.67),a,2.2,seed(i+2)*5+1,i%3?white:aqua,sin(PI*q)*(.98-.72*rise)*smooth(0,.28,t),i*.97,-.68)
  }
  for(let i=0;i<19;i++){
   let d=(208+128*seed(i*3)+19*sin(i+t*6))*wingScale
   let a=spin*.94+i*2.4
   back.arc(x,y,d,d*cos(tilt),a,1.45+seed(i)*1.3,2+seed(i+2)*8,i%3?white:0x76eaff,rise*(.3+seed(i+4)*.48),-.16*roll,.23)
  }
 }
 if(flight>0&&impact<.56){
  let op=smooth(0,.3,flight)*(1-smooth(0,.56,impact))
  for(let i=0;i<30;i++){
   let h=seed(i)*230-115,l=(320+seed(i+2)*590)*flight
   back.stroke(36,k=>[x-k*l,y+h*(1+k*.3)+sin(k*7+t*8+i)*k*42+20*k],i%4?3:18,i%2?aqua:white,.9*op)
  }
 }
 for(let i=0;i<16;i++){
  let d=core*(1.04+.55*seed(i)),a=spin*1.5+i
  front.arc(x,y,d,d*(.65+.27*seed(i+1)),a,1.7+seed(i)*2,1+seed(i)*5,i%4?white:aqua,.92*fade*energy*(1-.76*burst),i*2,.16)
 }
 // Shimmering shards
 for(let i=0;i<96;i++){
  let q=fract(seed(i)+t*.83),a=spin*.51+i*2.4,d=(54+q*391)*(.6+.4*rise)
  let xx=x+d*cos(a),yy=y+.79*d*sin(a)
  let k=energy*sin(q*PI)*fade
  front.fleck(xx,yy,-sin(a)*(10+q*19),cos(a)*(9+q*14),2+seed(i)*5,i%4?white:aqua,k)
  if(i%9===0){front.fleck(xx-12,yy,24,0,3,white,k);front.fleck(xx,yy-16,0,32,4,white,k)}
 }
 if(blast){
  for(let i=0;i<36;i++){
   const a=i*2.4,q=clamp(impact/(.62+.96*seed(i))),d=(235+256*seed(i*4))*sqrt(q)
   let xx=x+cos(a)*d,yy=y+sin(a)*d*.84
   front.fleck(xx,yy,cos(a)*160*(1-q),sin(a)*159*(1-q),5+seed(i+2)*22,i%3?white:aqua,1-q)
   const angle=i*2+t*(i%2?5:-8)
   if(i<16)front.arc(x,y,core*1.22,core*.52,angle,2.67,4+seed(i)*11,i%4?white:blue,.72*burst,i*1.4)
   if(i%2===0)back.stroke(18,s=>{
    let r=core*(.72+s*.95),b=a+(.6*s+t*3)
    return [x+r*cos(b),y+r*sin(b)*.91]
   },seed(i+7)*36+8,i%4?white:aqua,.93*burst)
  }
  for(let i=0;i<90;i++){
   let q=clamp(impact/(1+seed(i)*1.25)),a=i*2.4,d=120+sqrt(q)*(180+285*seed(i*7))
   let xx=x+d*cos(a),yy=ground+d*sin(a)*.43+sin(q*PI)*(120+255*seed(i+12))
   let w=seed(i*5)*15+4
   back.fleck(xx,yy,w*cos(a+t*5),w*sin(a+t*5),w*.65,i%4?0x714a3a:0xf6d4a1,1-q*q)
  }
  for(let i=0;i<22;i++){
   let q=clamp(impact/(1.25+seed(i))),d=(140+430*sqrt(q))
   back.arc(x,ground,d,d*.42,i*1.41+t*2,1.24,5+22*seed(i),i%4?0xffeed6:white,.7*(1-q))
  }
  for(let i=0;i<4;i++){
   let q=clamp(impact*1.36-i*.06),d=140+640*sqrt(q)
   back.arc(x,y,d,d*.87,i*2,TAU,6+i*3,i%2?white:aqua,.94*(1-q))
  }
 }
 back.end();front.end();R.render(scene,cam)
}
let clock=0,playing=true,rate=1,last=0,loaded=false
const stages=[[0,'蓄力'],[.84,'成形'],[1.8,'旋转'],[launch,'投掷'],[hit,'爆散'],[5.5,'余波']]
const slider=$('input')
function seek(t){
 clock=t;slider.value=Math.round(t*1000);$('#time').textContent=t.toFixed(2)+'s'
 $('#fill').style.width=(t/D*100)+'%'
 stages.forEach(([start,,el],i)=>el.classList.toggle('active',t>=start&&t<(stages[i+1]?.[0]??7)))
 if(loaded)frame(t)
}
function play(v){
 playing=v;$('#play').innerHTML='<svg viewBox="0 0 20 20" fill="currentColor"><path d="'+(v?'M3 1h5v18H3zM12 1h5v18h-5z':'M4 1L19 10L4 19z')+'"/></svg>'
}
for(let a of stages){
 let el=document.createElement('button');a.push(el);el.innerText=a[1];el.style.left=(a[0]/D*100)+'%'
 el.onclick=()=>{seek(a[0]+.18);play(false)};$('#markers').append(el)
}
function restart(){seek(0);play(true)}
$('#play').onclick=()=>play(!playing);$('#restart').onclick=restart
slider.onpointerdown=()=>play(false);slider.oninput=()=>{play(false);seek(+slider.value/1000)}
$('.speeds').onclick=e=>{if(e.target.tagName!=='BUTTON')return;rate=parseFloat(e.target.innerText);$('.speeds .on').classList.remove('on');e.target.classList.add('on')}
for(let i=0;i<2;i++)$('nav').children[i].onclick=()=>{u.dark.value=i;$('nav .on').classList.remove('on');$('nav').children[i].classList.add('on');seek(clock)}
$('#expand').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
R.domElement.onclick=()=>play(!playing)
onkeydown=e=>{
 if(e.code==='Space'){e.preventDefault();play(!playing)}
 if(e.code==='KeyR')restart()
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();play(false);seek(max(0,min(D,clock+(e.key==='ArrowLeft'?-1:1)/60)))}
}
function tick(now){
 if(playing)seek((clock+min(.08,(now-last)/1000)*rate)%D)
 last=now;requestAnimationFrame(tick)
}
function resize(){let w=Math.round(min(2400,main.clientWidth*devicePixelRatio));R.setSize(w,Math.round(w*9/16),false);if(loaded)seek(clock)}
onresize=resize;resize()
new T.TextureLoader().load(yard,t=>{
 u.bg.value=t;loaded=true;$('#wait').remove();play(true);seek(0)
 last=performance.now();requestAnimationFrame(tick)
})
