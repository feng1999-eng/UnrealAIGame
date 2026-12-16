import * as T from 'three'
import audioURL from './wind.wav'
import {createWindEffect,duration as D,release,hit} from './effect.js'
const $=q=>document.querySelector(q),main=$('main')
const R=new T.WebGLRenderer({antialias:true,alpha:true}),scene=new T.Scene()
R.setClearColor(0,0)
main.prepend(R.domElement)
const {min,max}=Math
const cam=new T.OrthographicCamera(-800,800,450,-450,.1,5000)
cam.position.z=2500
const wind=createWindEffect()
scene.add(wind.object)
const square=new URLSearchParams(location.search).has('square')
let fixed=square
if(square){cam.left=cam.bottom=-720;cam.right=cam.top=720;cam.updateProjectionMatrix();main.style.aspectRatio='1'}
const smooth=u=>{u=min(1,max(0,u));return u*u*(3-2*u)}
function frame(t){
 const pull=smooth((t-2.67)/.81),fly=smooth((t-release)/(hit-release))
 const x=-365*pull+706*fly-341*smooth((t-hit)/.55)
 wind.object.position.x=fixed?0:x
 wind.object.scale.setScalar(square?1:fixed?.71:1-.26*smooth((t-4.44)/.32))
 wind.update(t)
 R.render(scene,cam)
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
$('#clear').onclick=()=>{
 const checked=true;main.classList.add('check')
 $('#clear').classList.toggle('on',checked)
 $('#dark').classList.toggle('on',!checked)
}
$('#dark').onclick=()=>{main.classList.remove('check');$('#dark').classList.add('on');$('#clear').classList.remove('on')}
function positionMode(){
 $('#anchor').classList.toggle('on',fixed)
 $('#anchor').textContent=fixed?'定点':'飞行'
 seek(clock)
}
$('#anchor').onclick=()=>{fixed=!fixed;positionMode()}
$('#save').onclick=()=>{
 play(false)
 frame(clock)
 R.domElement.toBlob(blob=>{
  const link=document.createElement('a');link.href=URL.createObjectURL(blob)
  link.download='风刃-'+Math.round(clock*1000)+'ms.png';link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),2000)
 })
}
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
function resize(){let w=Math.round(min(2400,main.clientWidth*devicePixelRatio));R.setSize(w,square?w:Math.round(w*9/16),false);if(loaded)seek(clock)}
onresize=resize;resize()
loaded=true;$('#wait').remove();positionMode();play(true)
last=performance.now();requestAnimationFrame(tick)
