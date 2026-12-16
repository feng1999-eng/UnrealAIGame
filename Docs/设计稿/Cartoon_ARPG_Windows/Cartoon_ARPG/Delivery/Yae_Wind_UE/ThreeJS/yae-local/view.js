import * as T from 'three'
import {loadCharacter} from './model.js'
import {OutlineEffect} from 'three/addons/effects/OutlineEffect.js'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
const $=q=>document.querySelector(q)
const params=new URLSearchParams(location.search)
const scene=new T.Scene(),camera=new T.OrthographicCamera(-16,16,13,-13,.1,200)
const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
document.body.prepend(renderer.domElement)
renderer.setPixelRatio(Math.min(2,Math.max(1.5,devicePixelRatio)))
const ink=new OutlineEffect(renderer,{defaultThickness:.0016,defaultColor:[.089,.026,.058],defaultAlpha:.85})
const orbit=new OrbitControls(camera,renderer.domElement)
orbit.enableDamping=true;orbit.dampingFactor=.12;orbit.autoRotateSpeed=1.65
orbit.minZoom=.38;orbit.maxZoom=8;orbit.minPolarAngle=.27;orbit.maxPolarAngle=1.73
let mesh,bones,morph,rest=false,time=0,last=0,expression=0,idle=true
async function init(){
 mesh=await loadCharacter(source)
 bones=Object.fromEntries(mesh.skeleton.bones.map(b=>[b.name,b]))
 morph=mesh.morphTargetDictionary
 scene.add(mesh)
 const canvas=document.createElement('canvas');canvas.width=canvas.height=256
 const pen=canvas.getContext('2d'),g=pen.createRadialGradient(128,128,0,128,128,128)
 g.addColorStop(0,'#422136bf');g.addColorStop(.4,'#64315266');g.addColorStop(1,'#994b6700')
 pen.fillStyle=g;pen.fillRect(0,0,256,256)
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
 for(let [x,z,w,h,a] of [[0,0,15,8,.28],[0,.52,5.25,4,.62]]){
  let o=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true,opacity:a,depthWrite:false}))
  o.material.userData.outlineParameters={visible:false};o.rotation.x=-Math.PI/2;o.position.set(x,0,z);scene.add(o)
 }
 resize()
 const preset=params.get('cam')
 if(preset==='bind')setRest(true)
 view(Object.hasOwn(cams,preset)?preset:'home')
 $('#wait').remove()
 requestAnimationFrame(loop)
}
function turn(name,x,y,z){bones[name]?.rotation.set(x,y,z,'YXZ')}
function animate(){
 const t=idle?time:0
 const breath=Math.sin(t*1.78),sway=Math.sin(t*.94)
 mesh.morphTargetInfluences.fill(0)
 function face(name,f){if(morph[name]!=null)mesh.morphTargetInfluences[morph[name]]=f}
 if(rest)return
 if(expression===0)face('口角上げ',.24)
 if(expression===1){face('にこり',.57);face('にやり',.66);face('笑い',.35)}
 if(expression===2){face('ウィンク',1);face('にやり',.64)}
 if(expression===3){face('真面目',.76);face('怒り目',.25)}
 if(idle&&expression!==2)face('まばたき',Math.exp(-1*(((t%4.37)-3.26)/.071)**2))
 turn('上半身',-.015+breath*.009,.086,.02)
 turn('上半身2',-.022+breath*.008,.06+.017*sway,.007)
 turn('頭',.032+breath*.014,-.22+.036*sway,-.085+.015*breath)
 for(const [s,v] of [['右',-1],['左',1]]){
  turn(s+'腕',.04,-v*.045,-v*(.54+.014*breath))
  turn(s+'ひじ',-.18,-v*.12,.065*v)
  turn(s+'手首',.04,-v*.18,-v*.17)
  turn(s+'袖_0_1',-.36,-v*.47,v*.89)
  turn(s+'耳親',0,0,v*.022*sway)
  for(let d of ['人','中','薬','小'])for(let n of ['１','２'])turn(s+d+'指'+n,0,-v*.18,0)
 }
 for(let i=1;i<20;i++)turn('后髪_'+i+'_1',.0012*Math.sin(2*t-i*.26),0,.004*Math.sin(1.6*t-i*.2))
}
function loop(ms){
 if(last)time+=Math.min(.06,(ms-last)/1000);last=ms
 animate();orbit.update();ink.render(scene,camera);requestAnimationFrame(loop)
}
function resize(){
 const a=innerWidth/innerHeight
 const H=Math.max(params.has('clean')?24:innerWidth<780?28.8:26.75,17/a)
 camera.left=-H*a/2;camera.right=H*a/2;camera.top=H/2;camera.bottom=-H/2;camera.updateProjectionMatrix()
 renderer.setSize(innerWidth,innerHeight,false)
}
const cams={home:[.31,.12,10.57,.967],face:[.14,.06,18.65,3.16],side:[1.57,.09,10.6,.965],back:[Math.PI,.08,10.6,.965],top:[.54,.92,11,1.1],bind:[0,0,10.6,.966]}
function view(name){
 spin(false);orbit.enableDamping=false;orbit.update();orbit.enableDamping=true
 const [a,h,y,z]=cams[name]
 orbit.target.set(0,y,0)
 camera.position.set(58*Math.sin(a)*Math.cos(h),58*Math.sin(h)+y,58*Math.cos(a)*Math.cos(h))
 camera.zoom=z;camera.updateProjectionMatrix();orbit.update()
 document.body.classList.toggle('detail',name==='face')
 document.querySelectorAll('[data-cam]').forEach(b=>b.classList.toggle('on',b.dataset.cam===(name==='bind'?'home':name)))
}
function setRest(on){
 rest=on
 if(on){
  for(const b of mesh.skeleton.bones)b.quaternion.identity()
  expression=0;$('#expression').value='0'
 }
 $('#bind').classList.toggle('on',rest)
 $('#bind').setAttribute('aria-pressed',rest)
 $('#idle').classList.toggle('on',idle&&!rest)
}
function spin(on){orbit.autoRotate=on;$('#spin').classList.toggle('on',on)}
document.querySelectorAll('[data-cam]').forEach(b=>b.onclick=()=>view(b.dataset.cam))
$('#spin').onclick=()=>spin(!orbit.autoRotate)
$('#bind').onclick=()=>{setRest(!rest);view(rest?'bind':'home')}
$('#idle').onclick=()=>{idle=rest||!idle;setRest(false)}
$('#expression').onchange=e=>{setRest(false);expression=+e.target.value}
renderer.domElement.ondblclick=()=>{setRest(false);view('home')}
if(params.has('clean'))document.body.classList.add('clean')
onresize=resize
init().catch(e=>{$('#wait').textContent=e.message;console.error(e)})
