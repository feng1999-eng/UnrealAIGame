import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {createCharacter} from './model.js'
const $=q=>document.querySelector(q),params=new URLSearchParams(location.search)
const r=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
r.setPixelRatio(Math.min(2,devicePixelRatio))
document.body.prepend(r.domElement)
const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.01,50)
const control=new OrbitControls(cam,r.domElement)
control.enableDamping=true;control.dampingFactor=.13;control.minZoom=.55;control.maxZoom=9;control.minPolarAngle=.31;control.maxPolarAngle=Math.PI*.78
control.autoRotateSpeed=1.42
const {model,head,prop}=createCharacter()
scene.add(model)
const outlines=[],materials=new Map()
function stylize(m){
 if(materials.has(m))return materials.get(m)
 const skin=['Porcelain','Hand-painted face','Fingertip'].includes(m.name)
 const silk=['Indigo','Ink','Fringe','Obsidian'].includes(m.name)
 const uniform={
  ink:{value:m.color},shiny:{value:m.metalness*1.9+(silk?.23:0)},
  facial:{value:skin?1:0},tex:{value:m.map}
 }
 const paint=new T.ShaderMaterial({uniforms:uniform,side:T.DoubleSide,
  vertexShader:`varying vec3 N; varying vec2 st;varying vec3 tint;
   ${m.vertexColors?'attribute vec3 color;':''}
   void main(){st=uv;N=normalize(normalMatrix*normal);
   tint=${m.vertexColors?'color':'vec3(1.)'};
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 N; varying vec2 st;varying vec3 tint;
  uniform vec3 ink;uniform float shiny,facial;uniform sampler2D tex;
  void main(){
   vec3 base=ink*tint${m.map?'*texture2D(tex,st).rgb':''};
   vec3 n=normalize(N);
   if(!gl_FrontFacing)n=-n;
   vec3 key=normalize(vec3(-.48,.86,.58));
   float l=dot(n,key);
   float b=clamp(.67+.26*l,.3,1.);
   float step1=smoothstep(.06,.13,l);
   float step2=smoothstep(.6,.67,l);
   vec3 shadow=mix(vec3(.43,.44,.58),vec3(.92,.94,1.),step1);
   if(facial>.5){
     shadow=mix(vec3(.95,.68,.66),vec3(1.03,1.,1.),smoothstep(-.31,-.22,l));
   }else shadow+=vec3(.17,.13,.11)*step2;
   vec3 col=base*shadow*(facial>.5?1.:.42+.82*b);
   float rim=pow(1.-clamp(n.z,0.,1.),3.)*max(0.,dot(n,normalize(vec3(.8,.4,-.15))));
   col+=vec3(.28,.23,.24)*rim*(.65+.34*shiny);
   float glint=dot(n,normalize(vec3(-.45,.86,1.8)));
   col+=shiny*vec3(.57,.54,.52)*(.21*smoothstep(.86,.883,glint)+.61*smoothstep(.982,.99,glint));
   gl_FragColor=vec4(col,1.);
   #include <colorspace_fragment>
  }`})
 materials.set(m,paint);return paint
}
model.traverse(o=>{if(o.isMesh)outlines.push(o)})
const studio=new Map(),original=new Map(),edges=[]
for(let obj of outlines){
 const m=obj.material
 original.set(obj,m);studio.set(obj,stylize(m));obj.material=studio.get(obj)
 if(!m.userData.outline)continue
 const edgeMat=new T.ShaderMaterial({side:T.BackSide,uniforms:{size:{value:m.userData.outline*.01}},vertexShader:`
 uniform float size;
 void main(){vec4 v=modelViewMatrix*vec4(position,1.);
 vec3 n=normalize(normalMatrix*normal);
 v.xyz+=n*size;gl_Position=projectionMatrix*v;}`,fragmentShader:'void main(){gl_FragColor=vec4(.095,.062,.11,1.);}'})
 const edge=new T.Mesh(obj.geometry,edgeMat);obj.add(edge);edges.push(edge)
}
const tex=document.createElement('canvas');tex.width=tex.height=256
const pen=tex.getContext('2d'),gradient=pen.createRadialGradient(128,128,0,128,128,128)
gradient.addColorStop(0,'#3c212bc0');gradient.addColorStop(.42,'#51344362');gradient.addColorStop(1,'#68384900')
pen.fillStyle=gradient;pen.fillRect(0,0,256,256)
for(let [x,z,w,h,a] of [[0,0,1.18,.58,.21],[-.015,.04,.48,.28,.62],[-.069,.036,.18,.13,.55]]){
 const o=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:new T.CanvasTexture(tex),transparent:true,opacity:a,depthWrite:false}))
 o.position.set(x,.001,z);o.rotation.x=-Math.PI*.5;scene.add(o)
}
const presets={home:[0,.045,.85,1],front:[1.13,.04,.85,1],side:[1.13-Math.PI/2,.08,.85,1],back:[1.13+Math.PI,.05,.85,1],head:[.39,.014,1.498,3.75]}
function spin(v){
 control.autoRotate=v;$('#spin').classList.toggle('sel',v);$('#spin').innerText=v?'停止旋转':'自动旋转'
}
function view(name){
 spin(false);control.enableDamping=false;control.update();control.enableDamping=true
 const [az,el,y,zoom]=presets[name]
 control.target.set(name==='home'&&prop.visible?-.102:0,y,0)
 cam.position.set(5*Math.sin(az)*Math.cos(el),5*Math.sin(el),5*Math.cos(az)*Math.cos(el)).add(control.target)
 cam.zoom=zoom;cam.updateProjectionMatrix();control.update()
 document.querySelectorAll('[data-view]').forEach(e=>e.classList.toggle('sel',e.dataset.view===name))
}
function resize(){
 const aspect=innerWidth/innerHeight,height=Math.max(params.has('clean')?1.92:2.14,1.71/aspect)
 cam.left=-height*aspect/2;cam.right=-cam.left;cam.top=height/2;cam.bottom=-cam.top;cam.updateProjectionMatrix()
 r.setSize(innerWidth,innerHeight,false)
}
onresize=resize;resize()
if(params.has('clean'))document.body.classList.add('clean')
if(params.has('off'))prop.visible=false
view(params.get('v')||'home')
document.querySelectorAll('[data-view]').forEach(el=>el.onclick=()=>view(el.dataset.view))
$('#spin').onclick=()=>spin(!control.autoRotate)
$('#item').onclick=()=>{prop.visible=!prop.visible;$('#item').textContent=prop.visible?'隐藏配饰':'显示配饰'}
r.domElement.ondblclick=()=>view('home')
$('#download').onclick=async()=>{
 const el=$('#download');el.disabled=true;el.textContent='导出中…'
 try{
  const copy=model.clone()
  const nodes=[]
  copy.traverse(o=>{if(o.isMesh)nodes.push(o)})
  const lookup=new Map([...original].map(([o,m])=>[o.uuid,m]))
  let i=0
  for(const o of nodes){
   if(o.material.side===T.BackSide){o.removeFromParent();continue}
   o.material=original.get(outlines[i++])
  }
  const data=await new GLTFExporter().parseAsync(copy,{binary:true,onlyVisible:true})
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:'model/gltf-binary'}))
  a.download='Feiyu-01.glb';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
 }finally{el.disabled=false;el.textContent='导出 GLB ↓'}
}
function tick(){
 control.update();r.render(scene,cam)
 if(control.autoRotate||controlChanged)requestAnimationFrame(tick)
 controlChanged=false
}
let controlChanged=false
let pending=false
function draw(){
 if(pending)return;pending=true;requestAnimationFrame(()=>{
 pending=false;control.update();r.render(scene,cam);if(control.autoRotate)draw()
 })
}
control.addEventListener('change',draw)
document.addEventListener('click',draw);window.addEventListener('resize',draw)
draw();$('#wait').remove()
