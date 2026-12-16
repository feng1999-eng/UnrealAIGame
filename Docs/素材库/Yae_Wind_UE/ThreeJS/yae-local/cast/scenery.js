// Painted layers stay at the horizon. The feet, contact shadows, gusts and
// reflected light are positioned in the actor's 3D space.
import * as T from 'three'
import {ease} from './motion.js'
import {hit} from '../../wind-fx/effect.js'
const {sin,cos,PI}=Math
const seed=i=>{const u=sin(71.7*i+14)*4523.83;return u-Math.floor(u)}
export function scenery(scene,mesh){
 const c=document.createElement('canvas');c.id='backdrop';c.width=2304;c.height=1152;document.body.prepend(c)
 const g=c.getContext('2d')
 g.scale(1.2,1.2)
 const gradient=(top,bottom,...stops)=>{
  const f=g.createLinearGradient(0,top,0,bottom)
  stops.forEach(([s,col])=>f.addColorStop(s,col));return f
 }
 const fill=(col,d)=>{g.fillStyle=col;g.fill(new Path2D(d))}
 g.fillStyle=gradient(0,960,[0,'#5499c4'],[.31,'#98cee1'],[.54,'#fae1d5'],[.65,'#ffedf0'],[.654,'#c1dce3'],[.7,'#d5e9ee'],[1,'#92b9cf'])
 g.fillRect(0,0,1920,960)
 const sun=g.createRadialGradient(1545,417,0,1545,417,320)
 sun.addColorStop(0,'#fff5cd');sun.addColorStop(.275,'#fff6de');sun.addColorStop(.28,'#ffe3ba70');sun.addColorStop(1,'#ffd4bb00')
 g.fillStyle=sun;g.fillRect(1200,60,720,570)
 for(let i=0;i<76;i++){
  const x=seed(i)*2400-460,y=145+seed(i+83)*355
  g.save();g.translate(x,y);g.scale(.3+seed(i+225)*1.3,.25+seed(i+200)*.87)
  g.globalAlpha=.17+seed(i+89)*.52
  fill(y>310?'#fff4e9':'#e2f5fd','M0 0 Q78 0 93 -7 Q104 -12 136 -10 Q195 -26 221 -14 Q229 -12 259 -13 L230 -10 Q226 -6 248 -6 L371 -4 L246 0 Z')
  g.restore()
 }
 function ridge(points,col,n){
  let d='M0 628',i=0
  for(let x=0;x<1924;x+=4){
   if(x>points[i+1][0])i++
   const a=points[i],b=points[i+1],f=(x-a[0])/(b[0]-a[0])
   const y=a[1]+f*(b[1]-a[1])+n*(sin(x/16)+.5*sin(x/7)+1.7*seed(x))
   d+='L'+x+' '+y
  }
  fill(col,d+'L1920 628Z')
 }
 ridge([[0,403],[135,459],[394,314],[475,383],[640,461],[706,445],[898,534],[1096,513],[1240,439],[1330,489],[1500,376],[1578,435],[1760,322],[1920,440]],gradient(345,620,[0,'#879ebd'],[1,'#e7d9dd']),3)
 fill('#edf1edbb','M240 401L392 312L495 392L422 356L439 382L390 344L364 376L372 351L324 393L341 358Z M1642 401L1759 320L1878 409L1783 359L1810 390L1753 347L1733 380L1737 361Z')
 ridge([[0,363],[209,450],[421,523],[578,475],[812,567],[919,551],[1123,565],[1238,506],[1360,537],[1707,412],[1787,455],[1920,418]],gradient(390,630,[0,'#6085aa'],[1,'#c1cbdc']),5)
 for(let i=0;i<20;i++){
  const x=seed(i+321)*2200-340,y=470+seed(i+442)*138
  g.fillStyle='#fff0df69';g.beginPath();g.ellipse(x,y,60+seed(i)*249,seed(i+66)*5+.7,-.007,0,PI*2);g.fill()
 }
 ridge([[0,462],[187,539],[382,563],[460,554],[650,611],[1280,621],[1420,571],[1613,543],[1798,474],[1920,426]],gradient(420,630,[0,'#426589'],[1,'#8eadc1']),4)
 // Distant shrine gate and hillside pines.
 g.save();g.translate(260,540);g.scale(1.3,1.3)
 fill('#536581','M-44 -54 Q0 -45 44 -54 L39 -47 L28 -45 L28 -41 L-28 -41 L-28 -45 L-39 -47Z M-36 -36 H36 V-32 H-36Z M-3 -42H3V-36H-3Z M-25 -44H-20L-22 14H-29Z M20 -44H25L29 14H22Z')
 g.restore()
 for(let i=0;i<185;i++){
  const x=seed(i+400)*1920,dist=Math.min(x,1920-x)
  if(dist>487)continue
  const y=478+dist*.30+10*sin(x*.033)
  g.save();g.translate(x,y);g.scale(.56,.35+seed(i)*.71)
  fill('#536b8b','M0 -47L-8 -26L-5 -26L-17 -11L-11 -12L-21 4L-9 2L-25 19H25L10 2L20 4L11 -11L16 -10L6 -26L9 -25Z');g.restore()
 }
 ridge([[0,467],[139,533],[283,538],[487,608],[620,622],[1236,623],[1494,606],[1780,500],[1920,460]],gradient(485,630,[0,'#536b8b'],[1,'#8ca8b9']),2.2)
 g.fillStyle=gradient(532,645,[0,'#fff1e200'],[.94,'#fff2e58f'],[1,'#fff5ec00'])
 g.fillRect(0,532,1920,113)
 for(let i=0;i<650;i++){
  const y=seed(i+52),x=seed(i+127)*2040-80
  g.fillStyle=i%3===0?'#6195bb26':'#fff7ed91'
  g.fillRect(x,628+330*y*y,(3+seed(i+3)*127)*(.5+y),.6+1.6*seed(i+1))
 }
 const petals=[]
 for(let i=0;i<38;i++){
  const el=document.createElement('i');el.className='petal';document.body.append(el)
  el.style.opacity=.45+seed(i)*.44
  petals.push(el)
 }
 const ringGeo=new T.RingGeometry(.978,1,112)
 const rings=[]
 for(let i=0;i<6;i++){
  const m=new T.MeshBasicMaterial({color:0xfffeeb,transparent:true,depthWrite:false})
  m.userData.outlineParameters={visible:false}
  const ring=new T.Mesh(ringGeo,m);ring.rotation.x=-PI/2;scene.add(ring);rings.push(ring)
 }
 const feet=['右足首D','左足首D'].map(n=>mesh.skeleton.getBoneByName(n))
 const feetShadows=scene.getObjectByName('contact').children.slice(1)
 const tmp=new T.Vector3()
 return (t,high)=>{
  c.style.transform=high?'scaleY(3)':''
  c.style.transformOrigin='bottom'
  for(let i=0;i<petals.length;i++){
   const u=(seed(i+2)+t/7)%1
   const x=104-114*u,y=seed(i+58)*90+6*sin(u*12+i)+3*cos(20*u)
   const size=.4+seed(i)*.73
   petals[i].style.transform='translate('+x+'vw,'+y+'vh) rotate('+(i+u*12)+'rad) scale('+size+','+size*sin(i+u*21)+')'
  }
  for(let j=0;j<2;j++){
   feet[j].getWorldPosition(tmp)
   feetShadows[j].position.set(tmp.x,0,tmp.z)
   for(let k=0;k<2;k++){
    let r=rings[j*2+k],u=(t*3/7+k*.5+j*.13)%1
    r.position.copy(feetShadows[j].position);r.scale.setScalar(1+u*6)
    r.material.opacity=.53*sin(u*PI)
   }
  }
  for(let j=4;j<6;j++){
   const r=rings[j],u=ease(hit+(j-4)*.1,hit+1.21,t)
   r.position.set(0,0,31);r.scale.setScalar(u*20);r.material.opacity=.9*sin(u*PI)
  }
 }
}
