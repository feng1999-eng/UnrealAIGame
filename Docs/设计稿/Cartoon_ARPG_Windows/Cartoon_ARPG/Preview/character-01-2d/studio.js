import * as T from 'three'
import art from './角色01-立绘.png'
import original from './reference.jpeg'
import site from '../0.png'
const $=q=>document.querySelector(q)
$('a').href=art
const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
renderer.setPixelRatio(Math.min(devicePixelRatio,2))
document.body.prepend(renderer.domElement)
const canvas=renderer.domElement
const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.1,20)
cam.position.z=10
const loader=new T.TextureLoader()
function plane(tex,order){
 tex.colorSpace=T.SRGBColorSpace
 tex.anisotropy=renderer.capabilities.getMaxAnisotropy()
 const out=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false}))
 out.renderOrder=order;scene.add(out);return out
}
function show(textures){
 const [drawn,reference,stage]=textures.map((tex,k)=>plane(tex,[3,2,0][k]))
 const shadow=new T.Mesh(new T.CircleGeometry(1,64),new T.MeshBasicMaterial({color:0x332236,opacity:.3,transparent:true,depthWrite:false}))
 shadow.renderOrder=1;scene.add(shadow)
 const set=(o,x,y,w,h=w)=>{o.position.set(x,y,0);o.scale.set(w,h,1)}
 let mode='full',zoom=1,dx=0,dy=0,check=false
 function draw(){
  const w=innerWidth,h=innerHeight
  const ceiling=w<=740?82:Math.min(34,h*.035),floor=w<=740?128:Math.max(81,h*.109)
  const room=h-ceiling-floor
  const top=h/2-ceiling
  const frame=(floor-ceiling)/2
  const base=Math.min(room,w*.965)
  stage.visible=shadow.visible=mode==='stage';reference.visible=mode==='compare'
  if(mode==='stage'){
   let r=Math.max(w/1672,h/941)
   set(stage,0,0,1672*r,941*r)
   const height=Math.min(w*.44,h*.226)*zoom
   set(drawn,dx,dy-h*.076,height)
   set(shadow,dx-height*.044,dy-h*.076-height*.476,height*.18,height*.035)
  }else if(mode==='compare'){
   const size=Math.min(w*.455,room*.82)*zoom
   set(drawn,w*.25+dx,frame+dy,size)
   set(reference,-w*.25+dx,frame+dy,size*359/374,size)
  }else if(mode==='face'){
   const size=Math.min(room*2.91,w*2.17)*zoom
   set(drawn,-.018*size+dx,frame+dy-size*.336,size)
  }else set(drawn,dx,frame+dy,base*zoom)
  $('#reset').textContent=Math.round(zoom*100)+'%'
  document.body.classList.toggle('check',check&&mode!=='stage')
  $('#checker').hidden=mode==='stage'
  $('#checker').classList.toggle('sel',check)
  renderer.render(scene,cam)
 }
 function view(v){
  mode=v;zoom=1;dx=dy=0
  document.body.classList.toggle('compare',mode==='compare')
  document.body.classList.toggle('stage',mode==='stage')
  document.querySelectorAll('[data-view]').forEach(el=>el.classList.toggle('sel',el.dataset.view===v))
  draw()
 }
 function resize(){
  const x=innerWidth/2,y=innerHeight/2
  Object.assign(cam,{left:-x,right:x,top:y,bottom:-y})
  cam.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight,false)
  draw()
 }
 function scale(f,x=innerWidth/2,y=innerHeight/2){
  const k=Math.max(.25,Math.min(6,zoom*f))/zoom
  const cx=mode==='stage'?innerWidth*.5:mode==='compare'?(x<innerWidth*.5?.25:.75)*innerWidth:innerWidth*.5
  const cy=mode==='stage'?innerHeight*.576:(innerHeight+(innerWidth<=740?82-128:Math.min(34,innerHeight*.035)-Math.max(81,innerHeight*.109)))*.5
  dx=(dx+cx-x)*k-(cx-x);dy=(dy+y-cy)*k-(y-cy);zoom*=k
  draw()
 }
 document.querySelectorAll('[data-view]').forEach(el=>el.onclick=()=>view(el.dataset.view))
 $('#checker').onclick=()=>{check=!check;draw()}
 $('#reset').onclick=canvas.ondblclick=()=>view(mode)
 $('#plus').onclick=()=>scale(1.22);$('#minus').onclick=()=>scale(1/1.22)
 canvas.onwheel=e=>{e.preventDefault();scale(Math.exp(-e.deltaY*.002),e.clientX,e.clientY)}
 const pointers=new Map()
 const gap=()=>{const [a,b]=pointers.values();return Math.hypot(b.x-a.x,b.y-a.y)}
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})}
 canvas.onpointerup=canvas.onpointercancel=e=>pointers.delete(e.pointerId)
 canvas.onpointermove=e=>{
  const old=pointers.get(e.pointerId);if(!old)return
  const pinch=pointers.size===2,d=pinch?gap():0
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
  if(pinch&&d>1){const [a,b]=pointers.values();scale(gap()/d,(a.x+b.x)/2,(a.y+b.y)/2)}
  else {dx+=e.clientX-old.x;dy-=e.clientY-old.y;draw()}
 }
 window.onresize=resize;resize();$('#wait').remove()
}
Promise.all([art,original,site].map(x=>loader.loadAsync(x))).then(show)
