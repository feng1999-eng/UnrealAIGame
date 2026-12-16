import {scenery} from './scenery.js'
import * as T from 'three'
import {OutlineEffect} from 'three/addons/effects/OutlineEffect.js'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {createWindEffect,release,hit,duration} from '../../wind-fx/effect.js'
import wav from '../../wind-fx/wind.wav'
import {loadCharacter} from '../model.js'
import {createCast,ease} from './motion.js'
const $=q=>document.querySelector(q)
const scene=new T.Scene()
const camera=new T.OrthographicCamera(-18,18,18,-18,.1,300)
const renderer=new T.WebGLRenderer({alpha:true,antialias:true})
document.body.prepend(renderer.domElement)
renderer.setPixelRatio(Math.min(2,Math.max(1.25,devicePixelRatio)))
const ink=new OutlineEffect(renderer,{defaultThickness:.0016,defaultColor:[.089,.026,.058],defaultAlpha:.87})
const orbit=new OrbitControls(camera,renderer.domElement)
orbit.enabled=false;orbit.minZoom=.43;orbit.maxZoom=4;orbit.minPolarAngle=.24;orbit.maxPolarAngle=1.63
const fx=createWindEffect()
for(const o of fx.object.children){
 o.material.userData.outlineParameters={visible:false}
 o.material.depthTest=true
}
scene.add(fx.object)
const params=new URLSearchParams(location.search)
let environment,mode='show',time=Number(params.get('t'))||0,playing=!params.has('t'),last=0,rate=1,cast,visible=true,audible=false
const audio=new Audio(wav.replace('audio/wave;','audio/wav;'))
audio.loop=true;audio.preservesPitch=false;audio.volume=.58
function sync(){
 if(playing&&audible){
  audio.currentTime=time%duration;audio.playbackRate=rate
  audio.play().catch(e=>{if(e.name!=='AbortError'){audible=false;$('#sound').classList.remove('on')}})
 }else audio.pause()
}
function resize(){
 const a=innerWidth/innerHeight,H=Math.max(36,31/a)
 camera.left=-H*a/2;camera.right=H*a/2;camera.top=H/2;camera.bottom=-H/2;camera.updateProjectionMatrix()
 renderer.setSize(innerWidth,innerHeight,false)
}
function frameCamera(t){
 if(mode==='free')return
 const a=innerWidth/innerHeight
 const high=mode==='top'
 const out=ease(3.07,4.39,t)*ease(6.34,5.33,t)
 const rise=ease(.14,1.26,t)*ease(3.71,3.11,t)
 const az=high?-.78:-.54-.16*rise-.65*out-.48*ease(2.78,3.5,t)*ease(4.36,3.5,t)
 const pitch=high?.74:.117+.074*out
 const y=high?9.15+2.15*rise+1.5*out:9.9+2.91*rise-.57*out
 const z=(high?2:0)+out*14
 orbit.target.set(0,y,z)
 camera.position.set(84*Math.sin(az)*Math.cos(pitch),84*Math.sin(pitch)+y,84*Math.cos(az)*Math.cos(pitch)+z)
 const height=high?30+5*rise+7*out:30.5+7.9*rise
 camera.zoom=(camera.top*2)/Math.max(height+out*3,(24+out*30)/a)
 camera.updateProjectionMatrix();orbit.update()
}
function cameraMode(m){
 mode=m;orbit.enabled=m==='free'
 if(orbit.enabled){orbit.target.set(0,12,0);camera.position.set(-58,24,57);camera.zoom=.92;camera.updateProjectionMatrix();orbit.update()}
 document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('on',b.dataset.mode===mode))
}
function shadow(){
 const c=document.createElement('canvas');c.width=c.height=128
 const g=c.getContext('2d'),r=g.createRadialGradient(64,64,0,64,64,64)
 r.addColorStop(0,'#352753');r.addColorStop(.32,'#46315199');r.addColorStop(1,'#77619000');g.fillStyle=r;g.fillRect(0,0,128,128)
 const texture=new T.CanvasTexture(c)
 const group=new T.Group()
 for(const [x,z,w,d,opacity] of [[0,0,13,21,.34],[-1,-1,4,7,.43],[1,1,4,7,.43]]){
  const m=new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,opacity})
  m.userData.outlineParameters={visible:false}
  const obj=new T.Mesh(new T.PlaneGeometry(w,d),m);obj.rotation.x=-Math.PI/2;obj.position.set(x,0,z);group.add(obj)
 }
 group.name='contact';scene.add(group)
}
function frame(t){
 frameCamera(t)
 const p=cast(t);environment(t,mode==='top')
 fx.object.visible=visible
 if(visible){
  fx.object.position.copy(p)
  fx.object.quaternion.copy(camera.quaternion)
  fx.object.scale.setScalar(.019+.002*ease(2.85,3.52,t))
  fx.update(t)
 }
 ink.render(scene,camera)
 $('#seek').value=t*1000;$('#stamp').textContent=t.toFixed(2)+' s'
 $('#seek').style.setProperty('--p',t/duration*100+'%')
 document.querySelectorAll('[data-at]').forEach((el,i,list)=>el.classList.toggle('live',t>=+el.dataset.at&&(!list[i+1]||t<+list[i+1].dataset.at)))
}
function loop(ms){
 if(playing&&last)time=audible&&!audio.paused?audio.currentTime%duration:(time+Math.min(.12,(ms-last)/1000)*rate)%duration
 last=ms;frame(time);requestAnimationFrame(loop)
}
function play(v){playing=v;$('#play').textContent=v?'暂停':'播放';sync()}
function seek(t){time=Math.max(0,Math.min(duration,t));play(false)}
function restart(){time=0;play(true)}
function controls(){
 $('#play').onclick=()=>play(!playing);$('#restart').onclick=restart
 $('#seek').oninput=e=>seek(+e.target.value/1000)
 $('#speed').onchange=e=>{rate=+e.target.value;sync()}
 $('#effect').onclick=e=>{visible=!visible;e.currentTarget.classList.toggle('on',visible)}
 $('#sound').onclick=e=>{audible=!audible;e.currentTarget.classList.toggle('on',audible);sync()}
 for(const el of document.querySelectorAll('[data-mode]'))el.onclick=()=>cameraMode(el.dataset.mode)
 for(const el of document.querySelectorAll('[data-at]'))el.onclick=()=>seek(+el.dataset.at)
 onkeydown=e=>{
  if(e.target.tagName==='SELECT')return
  if(e.code==='Space'){e.preventDefault();play(!playing)}
  if(e.code==='KeyR')restart()
  if(['ArrowLeft','ArrowRight'].includes(e.code)){e.preventDefault();seek(time+(e.code==='ArrowLeft'?-1:1)/60)}
 }
 play(playing)
}
async function init(){
 const mesh=await loadCharacter(source);scene.add(mesh);cast=createCast(mesh)
 shadow();environment=scenery(scene,mesh);resize();cameraMode(params.get('cam')||'show');controls();onresize=resize
 frame(time);$('#wait').remove();requestAnimationFrame(loop)
}
init().catch(e=>{$('#wait').textContent=e.message;console.error(e)})
