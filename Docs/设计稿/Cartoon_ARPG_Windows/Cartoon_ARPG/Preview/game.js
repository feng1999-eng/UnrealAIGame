import * as T from 'three'
import bg from './0.png'
import sheet from './1.png'
const root=document.querySelector('main'), W=1600,H=900
const r=new T.WebGLRenderer({antialias:true}), scene=new T.Scene(),cam=new T.OrthographicCamera(0,W,H,0,.1,2000)
cam.position.z=1000
r.setSize(W,H,false)
function layer(){let el=document.createElement('canvas');el.width=W;el.height=H;root.append(el);return el.getContext('2d')}
root.append(r.domElement)
const c=layer(),loader=new T.TextureLoader(),PI=Math.PI,rand=Math.random,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
let frames=[],pool=[],p,mobs,fx,round,kills,time,wait,state='loading',keys={},mouse=null,held=false,shake=0,audio
async function init(){
 const [back,atlas]=await Promise.all([bg,sheet].map(x=>loader.loadAsync(x)))
 back.colorSpace=T.SRGBColorSpace;scene.background=back
 for(let i=0;i<6;i++){
 let el=document.createElement('canvas');el.width=el.height=512
 let ctx=el.getContext('2d');ctx.drawImage(atlas.image,-512*(i%3),i<3?0:-512)
 let im=ctx.getImageData(0,0,512,512),d=im.data
 for(let j=0;j<d.length;j+=4){let v=Math.max(d[j],d[j+2]);if(d[j+1]>v+25){d[j+3]=Math.max(0,255-(d[j+1]-v-25)*3);d[j+1]=v}}
 ctx.putImageData(im,0,0);let t=new T.CanvasTexture(el);t.colorSpace=T.SRGBColorSpace;frames.push(t)
 }
 reset();requestAnimationFrame(loop)
}
function tone(f,to,len,type='sine'){
 if(!audio)return
 let o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime
 o.type=type;o.frequency.value=f;o.frequency.exponentialRampToValueAtTime(to,t+len);g.gain.value=.065;g.gain.exponentialRampToValueAtTime(.001,t+len);o.connect(g).connect(audio.destination);o.start();o.stop(t+len)
}
function unit(x,y,hp){return {x,y,hp,max:hp,face:1,atk:0,hit:0,move:false,cd:0,wind:0}}
function reset(){
 p=Object.assign(unit(700,540,100),{dash:0,inv:0,q:0,e:0,roll:0})
 fx=[];kills=round=time=wait=0;state='ready';spawn()
}
function spawn(){
 round++;mobs=[];wait=0;p.hp=Math.min(100,p.hp+20)
 for(let i=0;i<round*2+3;i++){
 let a=i*2*PI/(round*2+3)
 let m=unit(820+555*Math.cos(a),525+235*Math.sin(a),round===3&&i===0?360:80)
 m.face=m.x>p.x?-1:1;m.cd=1+i*.17;mobs.push(m)
 }
}
function start(){audio??=new AudioContext();audio.resume();if(state==='ready')state='play'}
onkeydown=e=>{
 if(state==='loading')return
 let k=e.code;keys[k]=1;if(e.repeat)return
 if(k==='KeyR'){reset();start();return}
 if(k==='Escape'||k==='KeyP'){if(state==='play')state='pause';else if(state==='pause')state='play';return}
 start();if(k==='KeyQ')skill('q');if(k==='KeyE')skill('e');if(k==='Space')skill('roll')
}
onkeyup=e=>keys[e.code]=0
onblur=()=>{keys={};held=false;if(state==='play')state='pause'}
function point(e){let b=root.getBoundingClientRect();mouse={x:(e.clientX-b.left)*W/b.width,y:(e.clientY-b.top)*H/b.height+45}}
root.onpointermove=point;root.oncontextmenu=e=>e.preventDefault()
root.onpointerdown=e=>{if(state==='loading')return;point(e);if(state==='pause'){state='play';return}if(['win','lose'].includes(state))reset();start();if(e.button===2)skill('q');else held=true}
onpointerup=()=>held=false
function vector(){return {x:(keys.KeyD||0)-(keys.KeyA||0),y:(keys.KeyS||0)-(keys.KeyW||0)}}
function aim(moving=false){
 let v=vector(),target=mouse||mobs.slice().sort((a,b)=>dist(p,a)-dist(p,b))[0]
 if(!moving||!(v.x||v.y))v=target?{x:target.x-p.x,y:target.y-p.y}:{x:p.face,y:0}
 let l=Math.hypot(v.x,v.y);return l?{x:v.x/l,y:v.y/l}:{x:p.face,y:0}
}
function effect(type,x,y,dur,extra={}){fx.push({type,x,y,t:dur,dur,...extra})}
function damage(m,n){
 if(m.hp<=0)return
 m.hp-=n;m.hit=.16;m.wind=0;m.cd=Math.max(.48,m.cd)
 effect('num',m.x,m.y-115,.55,{n});effect('spark',m.x,m.y-48,.24)
 if(m.hp<=0){kills++;effect('dust',m.x,m.y-44,.45);tone(170,42,.19)}
}
function skill(k){
 if(state!=="play"||p[k]>0)return
 if(p.dash>0){if(k==="e")p.queued=true;return}
 if(k==='e'){
 p.e=4.5;shake=9;tone(850,60,.45,'triangle')
 effect('ring',p.x,p.y,.44)
 for(let m of mobs)if(dist(p,m)<295){damage(m,65);effect('bolt',p.x,p.y-60,.35,{X:m.x,Y:m.y-55})}
 return
 }
 let v=aim(k==='roll');p.face=Math.sign(v.x)||p.face;p.v=v;p.origin={x:p.x,y:p.y};p.power=k==='q';p.struck=new Set()
 p[k]=p.power?2.1:1;p.dash=p.power?.21:.14;p.inv=p.dash+.14;p.atk=p.dash+.06
 tone(p.power?1150:400,65,.24,p.power?'sawtooth':'triangle')
}
function bound(a){a.x=Math.min(1500,Math.max(90,a.x));a.y=Math.min(a.x>1250?730:810,Math.max(a.x<420?370:260,a.y))}
function update(dt){
 time+=dt;shake=Math.max(0,shake-50*dt)
 fx=fx.filter(f=>(f.t-=dt)>0)
 for(let a of [p,...mobs])for(let k of ['atk','hit','cd'])a[k]-=dt
 for(let k of ['q','e','roll','inv'])p[k]-=dt
 if(p.queued&&p.dash<=0){p.queued=false;skill("e")}
 if(p.dash>0){
 let step=Math.min(dt,p.dash)*(p.power?2100:1480);p.dash-=dt
 p.x+=p.v.x*step;p.y+=p.v.y*step;bound(p)
 if(p.power){
 for(let m of mobs)if(!p.struck.has(m)&&dist(p,m)<113){damage(m,100);shake=7;p.struck.add(m)}
 if(p.dash<=0)effect('bolt',p.origin.x,p.origin.y-42,.28,{X:p.x,Y:p.y-45})
 }
 if(rand()<.55)effect('dust',p.x,p.y,.22)
 }else{
 let v=vector(),l=Math.hypot(v.x,v.y);p.move=l>0
 if(l){p.x+=v.x/l*345*dt;p.y+=v.y/l*345*dt;if(v.x)p.face=v.x;bound(p)}
 if((held||keys.KeyJ)&&p.cd<=0){
 let a=aim();p.face=Math.sign(a.x)||p.face;p.cd=.31;p.atk=.16
 effect('arc',p.x,p.y-45,.2,{a:Math.atan2(a.y,a.x)});tone(280,70,.11,'triangle')
 for(let m of mobs){let d=dist(p,m);if(d<185&&(d<80||(m.x-p.x)*a.x+(m.y-p.y)*a.y>d*.18))damage(m,30)}
 }
 }
 mobs=mobs.filter(m=>m.hp>0)
 for(let m of mobs){
 let d=dist(p,m)||1;m.move=false
 if(m.hit>0)continue
 if(m.wind>0){
 m.wind-=dt
 if(m.wind<=0){
 m.cd=1.55;m.atk=.23;effect('arc',m.x,m.y-42,.22,{a:m.angle,red:true})
 if(dist(m.target,p)<102&&p.inv<=0){p.hp=Math.max(0,p.hp-12);p.inv=.65;p.hit=.25;shake=10;tone(130,30,.22,'square');if(!p.hp)state='lose'}
 }
 }else if(m.atk<=0){
 m.face=p.x>m.x?1:-1
 if(d<126&&m.cd<=0){m.wind=.66;m.target={x:p.x,y:p.y};m.angle=Math.atan2(p.y-m.y,p.x-m.x)}
 else if(d>88){let s=dt*(100+round*22)/d;m.x+=(p.x-m.x)*s;m.y+=(p.y-m.y)*s;m.move=true}
 for(let b of mobs){let l=dist(m,b);if(l&&l<87){m.x+=(m.x-b.x)/l*dt*105;m.y+=(m.y-b.y)/l*dt*105}}
 bound(m)
 }
 }
 if(!mobs.length&&(wait+=dt)>1.2){if(round===3)state='win';else spawn()}
}
function drawActors(){
 pool.forEach(s=>s.visible=false)
 ;[p,...mobs].sort((a,b)=>a.y-b.y).forEach((a,i)=>{
 if(!pool[i]){
 let s=new T.Sprite(new T.SpriteMaterial({depthTest:false})),shadow=new T.Mesh(new T.CircleGeometry(1,40),new T.MeshBasicMaterial({transparent:true,opacity:.31,color:0x302347,depthTest:false}))
 scene.add(s,shadow);pool.push(s);s.add(shadow);shadow.renderOrder=-10
 }
 let s=pool[i],mat=s.material,pose=a.atk>0?2:a.move?1:0,size=a===p?205:a.max>100?240:172
 s.visible=true;s.renderOrder=i
 mat.map=oriented[(a===p?0:3)+pose][a.face===1?0:1]
 mat.color.set(a.hit>0?0xff6969:a.max>100?0xffa480:0xffffff)
 mat.opacity=a.inv>0&&p.dash<=0?.65:1
 let bounce=a.move?Math.abs(Math.sin(time*15))*7:Math.sin(time*4)*2
 s.scale.setScalar(size);s.position.set(a.x,H-a.y+size*.31+bounce,0)
 let sh=s.children[0];sh.scale.set(.26,.063,1);sh.position.set(-.035,-.31-bounce/size,0)
 })
 r.render(scene,cam)
}
let oriented
function line(x,y,X,Y,col,w){c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()}
function circle(x,y,rad,col,w=3,ratio=1){c.beginPath();c.ellipse(x,y,rad,rad*ratio,0,0,PI*2);c.strokeStyle=col;c.lineWidth=w;c.stroke()}
function bolt(x,y,X,Y){
 c.save();c.shadowColor='#244aff';c.shadowBlur=14
 for(let j=0;j<3;j++){
 let path=new Path2D();path.moveTo(x,y)
 for(let i=1;i<17;i++){
 let t=i/17,k=j?55:27,xx=x+(X-x)*t+(rand()-.5)*k,yy=y+(Y-y)*t+(rand()-.5)*k
 path.lineTo(xx,yy)
 if(rand()<.15){path.lineTo(xx+rand()*65-32,yy+rand()*100-50);path.moveTo(xx,yy)}
 }
 path.lineTo(X,Y)
 for(let [col,w] of [['#4167ff',j?3:10],['#a7faff',j?2:7],['white',j?1:4]]){c.strokeStyle=col;c.lineWidth=w;c.stroke(path)}
 }
 c.restore()
}
function label(txt,x,y,size,col='white',align='left'){
 c.font='bold '+size+'px system-ui';c.textAlign=align;c.fillStyle=col;c.fillText(txt,x,y)
}
function panel(x,y,w,h,col='#10182cec'){c.fillStyle=col;c.beginPath();c.roundRect(x,y,w,h,12);c.fill()}
function draw(){
 drawActors();c.clearRect(0,0,W,H)
 for(let m of mobs){
 if(m.wind>0){
 let {x,y}=m.target;c.fillStyle='#fd401337';circle(x,y,102,'#d43120',4,.74);c.fill();circle(x,y,102*m.wind/.66,'#fff4bd',4,.74)
 }
 let y=m.y-(m.max>100?168:123);panel(m.x-35,y,70,7);panel(m.x-34,y+1,68*m.hp/m.max,5,m.max>100?'#ffbd45':'#ff6545')
 if(m.max>100)label('首领',m.x,y-7,17,'#492228','center')
 }
 circle(p.x,p.y,46,'#fff5bf',3,.31)
 if(p.dash>0&&p.power)bolt(p.origin.x,p.origin.y-40,p.x+55*p.face,p.y-55)
 for(let f of fx){
 let {x,y,type}=f,t=1-f.t/f.dur;c.save();c.globalAlpha=1-t*t
 if(type==='bolt')bolt(x,y,f.X,f.Y)
 if(type==='ring')for(let i=0;i<3;i++)circle(x,y,Math.max(1,295*Math.sqrt(t)-i*12),i===1?'white':'#3474ff',6,.8)
 if(type==='arc'){
 c.translate(x,y);c.rotate(f.a);c.scale(1,.84)
 for(let i=0;i<3;i++){c.beginPath();c.arc(0,0,(f.red?110:137)+t*42-i*9,-1.5+t,1.1+t*.5);c.strokeStyle=i===1?'#fff':f.red?'#f73721':'#63dfff';c.lineWidth=i===1?10:3;c.stroke()}
 }
 if(type==='num'){label(f.n,x+2,y-t*60+2,27,'#382844','center');label(f.n,x,y-t*60,27,'white','center')}
 if(type==='spark'||type==='dust')for(let i=0;i<11;i++){
 let a=i*2.4,u=Math.cos(a),v=Math.sin(a),d=t*(40+4*i)
 if(type==='dust'){c.fillStyle='#ffedcb99';c.beginPath();c.arc(x+u*d,y+v*d*.44-t*25,5+15*t,0,7);c.fill()}
 else line(x+u*d,y+v*d,x+u*(d+22),y+v*(d+22),'#fffbd3',4)
 }
 c.restore()
 }
 for(let i=0;i<14;i++){let x=(135*i+time*65)%W,y=(i*379+time*39+20*Math.sin(time+i))%H;c.fillStyle='#77972b';c.beginPath();c.ellipse(x,y,9,3,time+i,0,7);c.fill()}
 panel(30,26,315,84);label('雷 瞬',52,64,28);label(p.hp+' / 100',320,62,20,'#fff','right');panel(52,78,268,11,'#485065');if(p.hp)panel(52,78,268*p.hp/100,11,'#45dfae')
 panel(1260,26,310,62);label('钟庭   '+round+' / 3    ·    击破  '+kills,1415,65,23,'white','center')
 panel(30,826,415,53);label('WASD  移动     左键  连击     P  暂停',50,860,20)
 ;[['Q / 右键','雷突','q'],['E','雷爆','e'],['空格','闪避','roll']].forEach(([key,name,k],i)=>{
 let x=966+i*205;panel(x,810,194,68);label(key,x+15,838,17,'#98dfff');label(name,x+15,865,22);label(p[k]>0?p[k].toFixed(1):'就绪',x+174,854,20,p[k]>0?'#ffc36c':'#81f5db','right')
 })
 if(state!=='play'||!mobs.length){
 let title={ready:'钟庭试炼',pause:'暂 停',win:'试炼完成',lose:'挑战失败'}[state]||'第 '+round+' 波清除'
 let sub={ready:'移动或点击开战   ·   鼠标瞄准，避开红圈',pause:'按 P 或点击继续',win:'击破 '+kills+' 人   ·   '+time.toFixed(1)+' 秒   ·   R 再战',lose:'按 R 或点击重试'}[state]||' '
 let y=state==='ready'?668:355;panel(535,y,530,119);label(title,800,y+49,34,'#ffdf97','center');label(sub,800,y+91,21,'white','center')
 }
}
let last=0
function loop(now){
 if(!oriented)oriented=frames.map(t=>{let f=t.clone();f.repeat.x=-1;f.offset.x=1;return [t,f]})
 let dt=Math.min(.04,(now-last)/1000);last=now
 if(state==='play')update(dt)
 root.style.transform='translate('+((rand()-.5)*shake)+'px,'+((rand()-.5)*shake)+'px)'
 draw();requestAnimationFrame(loop)
}
init()
