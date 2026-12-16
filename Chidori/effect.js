import { installEditor, settings as fx } from './editor.js'
import * as T from 'three'
import { V, courtyard, pillar, randomStream, flare } from './world.js'

const $ = selector => document.querySelector(selector)
const renderer = new T.WebGLRenderer({ canvas:$('canvas'), antialias:true })
const scene = new T.Scene()
scene.background = new T.Color(0x070c19)
scene.fog = new T.FogExp2(0x171427,.024)
const camera = new T.PerspectiveCamera(26,1,.1,75)
camera.position.set(0,8.6,14)
camera.lookAt(0,1,0)
const view = camera.position.clone().sub(V(0,1,0)).normalize()
const up = V(0,view.z,-view.y)
const clamp = t => Math.min(1,Math.max(0,t))
const mix = T.MathUtils.lerp
const tau = Math.PI*2
const environment = new T.Group()
scene.add(environment)
courtyard(environment)
const fracture = pillar(environment)
scene.add(new T.HemisphereLight(0xffe2e3,0x61608c,.86))
const moon = new T.DirectionalLight(0x90acff,1.4)
moon.position.set(-4,6,2)
scene.add(moon)
const rim = new T.DirectionalLight(0xffaf75,1.6)
rim.position.set(2,3,-5)
scene.add(rim)
const light = new T.PointLight(0x337aff,0,6)
scene.add(light)
const aura = flare(scene,0x1454ff,3.65,1)
const core = flare(scene,0xa4edff,.7,1)
const streak = flare(scene,0x629dff,1,1)
const flash = flare(scene,0x2663ff,6,1)
const smoke=Array.from({length:12},()=>flare(environment,0xacb6c7,1,0))
const reflection=flare(environment,0x1855ff,1,0)
reflection.scale.set(4.6,1.38,1)

// A single dynamic triangle buffer draws the white filament, blue edge and soft glow.
const capacity=120000
const geo = new T.BufferGeometry()
const position = new T.BufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage)
const profile = new T.BufferAttribute(new Float32Array(capacity*2),2).setUsage(T.DynamicDrawUsage)
geo.setAttribute('position',position)
geo.setAttribute('profile',profile)
const lightning = new T.Mesh(geo,new T.ShaderMaterial({
  uniforms:{tint:{value:new T.Vector3()},gain:{value:1}},
  transparent:true, depthWrite:false, side:T.DoubleSide, blending:T.AdditiveBlending,
  vertexShader:`
    attribute vec2 profile;
    varying vec2 v;
    void main(){
      v=profile;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
  fragmentShader:`
    varying vec2 v;
    uniform vec3 tint;
    uniform float gain;
    void main(){
      float d=abs(v.x);
      float aa=min(.45,.48*fwidth(v.x));
      float white=(1.-smoothstep(.025,.109+aa,d))*.095/(.095+.54*aa);
      vec3 col=vec3(.97,1.,1.)*white
        +vec3(.06,.54,1.6)*exp(-9.*d)
        +vec3(.018,.123,.84)*pow(1.-d,2.8);
      if(v.y<0.){
        float mask=1.-smoothstep(.68,1.,d);
        vec3 edge=mix(vec3(.24,.94,1.6),vec3(.09,.18,1.),smoothstep(.05,.85,d));
        col=edge*mask+vec3(.84,.53,.35)*(1.-smoothstep(.0,.42,d));
      }
      vec3 hue=mix(tint,vec3(1.),.42);
      vec3 shaded=vec3(col.r)+hue*(col.g-col.r)+tint*(col.b-col.g);
      gl_FragColor=vec4(shaded*abs(v.y)*gain,1.);
    }`
}))
lightning.frustumCulled=false
lightning.renderOrder=3
lightning.material.forceSinglePass=true
scene.add(lightning)
let count=0
function vertex(p,n,side,intensity){
  position.setXYZ(count,p.x+n.x*side,p.y+n.y*side,p.z+n.z*side)
  profile.setXY(count++,side,intensity)
}
const normal=V(), prev=V(), tangent=V()
function ribbon(path,width,power,rand){
  for(let i=0;i<path.length;i++){
    const a=path[Math.max(0,i-1)], b=path[i]
    tangent.subVectors(path[Math.min(i+1,path.length-1)],a)
    const w=Array.isArray(width) ? width[i] : width*(.19+.81*(1-i/(path.length-1))**.55)*(.77+.46*rand())
    normal.crossVectors(view,tangent).normalize().multiplyScalar(w*fx.width)
    if(i){
      if(normal.dot(prev)<0) normal.negate()
      vertex(a,prev,-1,power)
      vertex(a,prev,1,power)
      vertex(b,normal,1,power)
      vertex(a,prev,-1,power)
      vertex(b,normal,1,power)
      vertex(b,normal,-1,power)
    }
    prev.copy(normal)
  }
}

function bolt(start,end,width,power,rand,forks=1,rough=.145,ground=false){
  const length=start.distanceTo(end)
  const dir=end.clone().sub(start).normalize()
  const lateral=ground ? V(dir.z,0,-dir.x).normalize() : V().crossVectors(view,dir).normalize()
  const path=[start]
  const steps=Math.max(4,Math.min(18,Math.floor(length*6)))
  const bend=(rand()-.5)*length*rough*2
  for(let i=1;i<steps;i++){
    const u=(i+rand()*.75-.375)/steps
    const p=start.clone().lerp(end,u)
    const spread=rough*Math.min(1.7,length)
    p.addScaledVector(lateral,Math.sin(u*Math.PI)*bend+(rand()-.5)*spread)
    if(!ground) p.addScaledVector(view,(rand()-.5)*spread)
    const mid=path.at(-1).clone().lerp(p,.3+rand()*.4)
    mid.addScaledVector(lateral,(rand()-.5)*spread*.47)
    path.push(mid,p)
  }
  path.push(end)
  ribbon(path,width,power,rand)
  for(let i=0;i<forks;i++){
    const a=path[Math.floor((.15+rand()*.56)*path.length)]
    const b=a.clone().addScaledVector(dir,length*(.09+.28*rand()))
      .addScaledVector(lateral,(rand()<.5?-1:1)*length*(.06+rand()*.19))
    bolt(a,b,width*.49,power*.84,rand,0,.23,ground)
  }
}

// Cut the ambient exposure behind the discharge without dimming the arc itself.
const veil = new T.Mesh(new T.PlaneGeometry(2,2), new T.ShaderMaterial({
  transparent:true, depthTest:false, depthWrite:false,
  uniforms:{strength:{value:0}},
  vertexShader:`
    varying vec2 q;
    void main(){q=position.xy;gl_Position=vec4(q,0.,1.);}`,
  fragmentShader:`
    varying vec2 q;
    uniform float strength;
    void main(){
      float edge=smoothstep(.14,1.55,dot(q,q));
      gl_FragColor=vec4(.006,.014,.065,.075+.37*edge+strength*(.49-.17*edge));
    }`
}))
veil.frustumCulled=false
veil.renderOrder=1
scene.add(veil)
for(const sprite of [core,aura,flash,streak,reflection]) sprite.renderOrder=2
const glints=Array.from({length:4},()=>{
  const s=flare(scene,0x40bcff,1,0)
  s.renderOrder=2
  return s
})
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)')
// Use the authored time for animation curves and map the edited stage durations onto it.
const launch=1.13, hit=1.48
const keyTimes=[0,launch,hit,1.82,3.24]
const stops=[0,launch,hit,1.82,3.24]
let finish=3.24
function remap(t,from,to){
  const i=t<from[1]?0:t<from[2]?1:t<from[3]?2:3
  return mix(to[i],to[i+1],clamp((t-from[i])/(from[i+1]-from[i])))
}

// Tapered facets share the filament buffer. Negative power selects the cyan edge shader.
function blade(path,widths,power){
  ribbon(path,widths,-power)
}

function offset(p,x,y,z=0){
  const q=p.clone().addScaledVector(up,y).addScaledVector(view,z)
  q.x+=x
  return q
}

// A strong diagonal, a short reverse kink and a long point form the main discharge.
function lance(p,x,y,w,energy,sign){
  const at=(u,v)=>offset(p,x*u-y*v*sign,y*u+x*v*sign)
  const path=[p,at(.27,.055),at(.48,-.044),at(.47,.009),at(.72,-.048),at(1,0)]
  blade(path,[w*.37,w,w*.38,w*.69,w*.23,0],energy)
  blade([path[1],at(.46,.1),at(.58,.085),at(.72,.17)],[w*.32,w*.23,w*.09,0],energy*.86)
  ribbon(path,w*2.8,energy*.62,randomStream(65))
}

function discharge(p,age,charge,dash,power,t){
  if(age<0){
    // Arcs curl in toward the centre, shortening as the charge contracts.
    const coil=charge*(1-dash)*fx.swirl
    for(let i=0;i<5;i++){
      const path=[], widths=[]
      for(let j=0;j<=19;j++){
        const u=j/19
        const a=i*tau/5+t*4.8+u*1.42
        const r=(.22+u*(1.18+.45*Math.sin(2*i+t*7)))*(.58+.48*charge)
        const z=Math.sin(a)*r
        path.push(offset(p,Math.cos(a)*r,z*.61+.17*Math.sin(a*2),z*.42))
        widths.push(.041*Math.sin(Math.PI*u)**2)
      }
      blade(path,widths,coil*.77)
    }
    for(let i=0;i<6;i++){
      const a=i*tau/6+.17*Math.sin(t*12+i)+.16
      const r=fx.coreSize*(.62+.46*charge)*(.9+.24*Math.cos(3*a+t*8))
      lance(p,Math.cos(a)*r-dash*.75,Math.sin(a)*r,.09,power*(1-dash*.7),i%2?1:-1)
    }
  }
  if(dash>0 && age<.19){
    const k=dash*clamp(1-age/.125)
    const len=5.8*k*fx.trail
    // Wind-swept cuts keep a clear forward point even with the scenery hidden.
    for(let i=-2;fx.trail>0 && i<=2;i++){
      const side=i*.42*fx.spread
      const path=[0,.12,.41,.68,1].map(u=>offset(p,-len*u*(1-.09*Math.abs(i)),
        side*(1-(1-u)**3)-.51*u+.11*Math.sin(u*6+t*18+i)*u,.07*i))
      blade(path,[.014,.105,.052,.023,0],k*(i===0?1:.68))
    }
    lance(p,.98*k,.18*k,.125,k,1)
    if(len>0) lance(p,-len*.88,-.17,.16,k,-1)
  }
  if(age<0 || age>.48) return
  const peak=Math.exp(-Math.max(0,age-.085)*12)
  const expand=clamp(age/.055)**.48
  const center=offset(p,0,0,.47)
  const rand=randomStream(873)
  for(let i=0;i<fx.spikes;i++){
    const a=(i+rand()*.53)*tau/fx.spikes
    const r=(i%2===0?2.6:1.24)*(.67+rand()*.43)*expand*fx.blast
    const x=r*Math.cos(a), y=r*Math.sin(a)*.91
    if(i%2) lance(center,x,y,.14,peak,i%3?1:-1)
    else blade([center,offset(center,x*.29,y*.29),offset(center,x,y)],[.035,.055+rand()*.094,0],peak)
  }
  // Piercing flash exits the far side of the stone.
  lance(offset(center,.27,0,.29),2.12*expand,.33,.17,peak,1)
  const ring=1-(1-clamp(age/.45))**3
  for(let j=0;j<6;j++){
    const path=[], widths=[]
    for(let i=0;i<=16;i++){
      const u=i/16, a=(j+u*.89)*tau/6+age
      const r=.28+ring*(3.3+.18*Math.sin(j))
      path.push(V(p.x+Math.cos(a)*r,.058,p.z+Math.sin(a)*r))
      widths.push(.082*Math.sin(Math.PI*u)*(1-ring))
    }
    blade(path,widths,1.2*(1-ring)*fx.ring)
  }
}

const target=V(2.1,1.49,.22)
const start=V(-2.62,.82,0)
const sparksRand=randomStream(918)
const sparks=Array.from({length:220},()=>{
  const a=sparksRand()*tau
  return {dir:V(Math.cos(a),Math.sin(a),sparksRand()-.5),speed:2+sparksRand()*7,
    life:.16+sparksRand()*.65,offset:sparksRand(),size:.025+sparksRand()*.065}
})
function draw(seconds){
  const t=remap(seconds,stops,keyTimes)
  count=0
  const age=t-hit
  const dash=clamp((t-launch)/(hit-launch))
  const charge=clamp(t/launch)
  const fade=clamp((keyTimes[4]-t)/.5)
  const contraction=clamp((t-launch+.125)/.125)*(1-clamp(dash*5))
  const strength=clamp(t/.24)*(.45+.55*charge)*(1-.33*contraction)
  // Keep the silhouette stable while secondary branches snap to new paths.
  const rand=randomStream(317+Math.floor(seconds*fx.frequency)*79)
  const anchor=randomStream(423)
  const p=start.clone().lerp(target,dash**1.45)
  p.y-=.19*Math.sin(dash*Math.PI)
  p.x-=.15*contraction
  const burst=age<0?0:Math.exp(-Math.max(0,age-.045)*9)
  const focus=age<0?clamp(strength+.56*contraction):Math.exp(-age*3.7)
  const recoil=reduceMotion.matches?0:burst*fx.shake
  camera.position.set(.075*recoil*Math.sin(age*104),8.6+.052*recoil*Math.sin(age*147),14)
  camera.zoom=reduceMotion.matches?1:1+.04*focus+.024*recoil
  camera.updateProjectionMatrix()
  veil.material.uniforms.strength.value=focus*.8+burst*.18
  const power=age<0?strength*(.9+.18*rand()):burst*1.09
  // Hold the impact for a few frames before the column breaks apart.
  fracture(age-.046)
  for(const glint of glints) glint.material.opacity=0
  discharge(p,age,charge,dash,power,t)
  reflection.position.set(p.x,.095,.35)
  reflection.material.opacity=power*.96*fx.glow*fx.brightness
  smoke.forEach((s,i)=>{
    const u=clamp((age-i*.043)/1.38)
    s.material.opacity=.138*Math.sin(u*Math.PI)*fade*fx.smoke
    s.position.set(2.7+.54*Math.cos(i*3.8)+u*.63,.75+u*1.9,.45+Math.sin(i)*.47)
    s.scale.setScalar(.54+u*1.5)
  })
  aura.position.copy(p)
  core.position.copy(p).addScaledVector(view,.09)
  streak.position.copy(core.position)
  streak.scale.set(3.7+dash*1.9+burst*4,.058+burst*.09,1)
  core.scale.setScalar((.68+dash*.23+burst*.9)*(age<0?fx.coreSize:1))
  aura.material.opacity=power*1.32*fx.glow*fx.brightness
  core.material.opacity=power*1.68*fx.brightness
  streak.material.opacity=power*.83*fx.brightness
  flash.position.copy(target).addScaledVector(view,.5)
  flash.material.opacity=burst*.82*fx.glow*fx.brightness
  light.position.copy(p).add(V(-.16,0,.32))
  light.intensity=(power*9+burst*11)*fx.brightness

  if(age<.115){
    // Branches strike the floor at independent contact points around the charge.
    for(let i=0;i<fx.branches;i++){
      const a=(i+anchor()*.6)*tau/fx.branches+.22*Math.sin(t*7+i)
      const r=(.55+anchor()*.72+rand()*.23)*(.42+.79*strength)*(1-.42*contraction)*fx.radius
      const end=p.clone().addScaledVector(up,Math.sin(a)*r)
      end.x+=Math.cos(a)*r
      end.z+=rand()-.5
      end.y=Math.max(.025,end.y)
      if(dash>0) end.x-=dash*r*.62
      bolt(p,end,.117+rand()*.19,power*.88,rand,2,.19)
    }
    for(let i=0;i<5;i++){
      const a=tau*rand()
      const end=p.clone().addScaledVector(up,Math.sin(a)*.42*fx.coreSize)
      end.x+=Math.cos(a)*.42*fx.coreSize
      bolt(p,end,.22,power,rand,0,.28)
    }
    for(let i=0;i<4;i++){
      const a=tau*(i+.25+.12*Math.sin(t*8+i)+rand()*.13)/4
      const foot=V(p.x+Math.cos(a)*1.36,.022,p.z+Math.sin(a)*1.3)
      const intensity=power*(1-dash*.79)*fx.floor
      glints[i].position.copy(foot)
      glints[i].scale.set(1.6,.47,1)
      glints[i].material.opacity=intensity*1.3
      bolt(p,foot,.28,intensity,rand,2)
      bolt(foot,foot.clone().add(V(Math.cos(a),0,Math.sin(a))),.115,intensity,rand,2,.22,true)
    }
  }

  if(dash>0 && age<.24 && fx.trail>0){
    const tailPower=clamp(1-age/.18)
    for(let i=0;i<6;i++){
      const end=p.clone()
      end.x-=dash*(3.5+1.8*Math.sin(i*2.3)+rand()*.7)*tailPower*fx.trail
      end.y=Math.max(.035,p.y+(i-2.7)*.4*dash*fx.spread-.27)
      end.z=rand()-.5
      bolt(p,end,i%2===0?.32:.14,tailPower,rand,1,.061)
    }
  }
  if(age>=0){
    for(let i=0;i<10 && age<.4;i++){
      const a=tau*(i+rand()*.64)/10
      const r=(1.2+rand()*1.75)*(.7+age*2)*fx.blast
      const end=p.clone().addScaledVector(up,Math.sin(a)*r)
      end.x+=Math.cos(a)*r
      end.y=Math.max(.025,end.y)
      bolt(p,end,.19+.29*rand(),burst*.86,rand,2,.088)
    }
    const floor=V(2.08,.036,.4)
    for(let i=0;i<7;i++){
      const a=i*tau/7+rand()*.3
      const end=V(2+Math.cos(a)*(1+rand()*1.64),.04,Math.sin(a)*2.15)
      const energy=fx.residue*fade*(burst+rand()*.69)*clamp(1.35-age*.85)
      bolt(floor,end,.125,energy,rand,2,.17,true)
      if(i%2===0) bolt(V(2.35,.75+rand()*.6,.48),end,.103,energy,rand,1,.22)
    }
    light.position.y=mix(.5,1.49,burst)
    light.intensity+=fx.residue*fade*rand()*1.3
  }
  for(let i=0;i<fx.particles;i++){
    const {dir,speed,life,offset,size}=sparks[i]
    const u=age<0?(t*1.75+offset)%1:(age-offset*.07)/life
    if(u<0 || u>=1) continue
    const head=p.clone().addScaledVector(dir,age<0?(1-u)*speed*.24:u*speed*life)
    if(age>=0) head.y-=5*(u*life)**2
    else head.x-=dash*offset*4*fx.trail
    if(head.y<0) continue
    const trail=head.clone().addScaledVector(dir,age<0?.088:-.33)
    if(age<0) trail.x-=dash*.59*fx.trail
    ribbon([head,trail],size,(1-u)*1.5*(age<0?strength:1),rand)
  }
  geo.setDrawRange(0,count)
  for(const attr of [position,profile]){
    attr.clearUpdateRanges()
    attr.addUpdateRange(0,count*attr.itemSize)
    attr.needsUpdate=true
  }
  renderer.render(scene,camera)
  $('#scrub').value=seconds/finish*1000
  $('#scrub').style.setProperty('--p',seconds/finish*100+'%')
  $('time').innerHTML=seconds.toFixed(2)+' <span>/ '+finish.toFixed(2)+' s</span>'
  const phase=t<launch?0:t<hit?1:age<.34?2:3
  $('#phase').textContent=['蓄力','突进','击中','残留'][phase]
  document.querySelectorAll('#steps button').forEach((b,i)=>b.classList.toggle('active',i===phase))
}

// Render a short mono track once so the chirps, air rush and impact follow the scrubber.
function synthesize(ctx){
  const rate=ctx.sampleRate
  const buffer=ctx.createBuffer(1,Math.round(finish*rate),rate)
  const samples=buffer.getChannelData(0)
  const rand=randomStream(736)
  let low=0,band=0,phase=0
  for(let i=0;i<samples.length;i++){
    const t=i/rate, age=t-stops[2]
    const noise=rand()*2-1
    low+=.016*(noise-low)
    band+=.24*(noise-band)
    const rush=clamp((t-stops[1])/fx.dashTime)
    const buildup=clamp(t/fx.chargeTime)
    if(age<0){
      phase+=tau*(94+185*buildup**2+50*rush)/rate
      samples[i]=buildup*(.028*Math.sin(phase)+.065*(noise-band)*Math.sin(phase*.4)**8)
        +rush*(.19*band+low*.86)
    }else{
      const thump=tau*(46*age+4.7*(1-Math.exp(-35*age)))
      samples[i]=.53*Math.sin(thump)*Math.exp(-8*age)
        +.42*noise*Math.exp(-42*age)+low*2.1*Math.exp(-4*age)
    }
  }
  for(let t=.04;t<finish-.3;t+=.014+rand()*.033){
    const charging=t<stops[2]
    if(!charging && rand()>.31) continue
    const duration=charging?.035+rand()*.083:.009+rand()*.046
    const hz=charging?1100+rand()*1620:670+rand()*1800
    const gain=charging?.047*clamp(t/fx.chargeTime):.075*Math.exp(-(t-stops[2])*2)
    const start=Math.floor(t*rate)
    for(let j=0;j<rate*duration;j++){
      const u=j/rate/duration
      const wave=Math.sin(tau*hz*j/rate*(1+.24*u-.32*u*u))
      samples[start+j]+=gain*Math.sin(Math.PI*u)**2*(wave+.68*(rand()-.5))
    }
  }
  for(let i=0;i<samples.length;i++) samples[i]=.69*Math.tanh(samples[i])
  return buffer
}
let time=.86, speed=1, running=true, last=performance.now()
let audio,track,source,enabled=false
function syncSound(){
  source?.stop()
  source=null
  if(!enabled || !running || document.hidden) return
  source=audio.createBufferSource()
  source.buffer=track
  source.playbackRate.value=speed
  source.connect(audio.destination)
  source.start(0,time)
}
$('#audio').onclick=async()=>{
  if(!audio){
    audio=new AudioContext()
    track=synthesize(audio)
  }
  await audio.resume()
  enabled=!enabled
  $('#audio').textContent=enabled?'关闭音效':'开启音效'
  $('#audio').setAttribute('aria-pressed',String(enabled))
  syncSound()
}
document.addEventListener('visibilitychange',syncSound)
function play(value){
  running=value
  syncSound()
  $('#play').ariaLabel=value?'暂停':'播放'
  $('#play').innerHTML='<svg viewBox="0 0 20 20"><path d="'+
    (value?'M4 3h4v14H4z M12 3h4v14h-4z':'M5 2l13 8-13 8z')+'"/></svg>'
  last=performance.now()
}
function seek(value){
  play(false)
  time=value
  draw(time)
}
$('#play').onclick=()=>play(!running)
$('#restart').onclick=()=>{time=0;play(true)}
$('#speed').onclick=e=>{
  speed=speed===1?.5:speed===.5?.25:1
  syncSound()
  e.currentTarget.textContent=speed+'×'
}
$('#scene').onclick=e=>{
  environment.visible=!environment.visible
  e.currentTarget.setAttribute('aria-pressed',String(!environment.visible))
  e.currentTarget.textContent=environment.visible?'纯特效':'显示场景'
  draw(time)
}
$('#scrub').oninput=e=>seek(e.target.value/1000*finish)
document.querySelectorAll('#steps button').forEach((b,i)=>{
  b.onclick=()=>{
    seek(remap([.96,1.425,1.571,2.35][i],keyTimes,stops))
    const group=document.querySelectorAll('details')[i+1]
    group.open=true
    group.scrollIntoView({block:'nearest'})
  }
})
window.onkeydown=e=>{
  if(e.target.matches('input[type=number],select') || $('dialog').open) return
  if(e.target.matches('input') && e.code!=='Space') return
  if(e.code==='ArrowLeft'||e.code==='ArrowRight'){
    e.preventDefault()
    seek(Math.min(finish,Math.max(0,time+(e.code==='ArrowLeft'?-1:1)/60)))
  }
  if(e.code==='Space' && !e.repeat){
    e.preventDefault()
    play(!running)
  }
}
function resize(){
  const {clientWidth:width,clientHeight:height}=$('main')
  if(!width || !height) return
  const ratio=width/height
  const w=Math.max(10.3,6.6*ratio)
  camera.aspect=ratio
  camera.fov=T.MathUtils.radToDeg(2*Math.atan(w/ratio/2/camera.position.distanceTo(V(0,1,0))))
  camera.updateProjectionMatrix()
  renderer.setPixelRatio(Math.min(2,Math.max(devicePixelRatio,Math.min(1.6,1800/width))))
  renderer.setSize(width,height)
  draw(time)
}
let updateAudio
function updateSettings(){
  const durations=[fx.chargeTime,fx.dashTime,fx.impactTime,fx.lingerTime]
  const authored=remap(time,stops,keyTimes)
  let changed=false
  durations.forEach((d,i)=>{
    const next=stops[i]+d
    if(stops[i+1]!==next) changed=true
    stops[i+1]=next
    const b=document.querySelectorAll('#steps button')[i]
    const label=d.toFixed(2)+' s'
    b.innerHTML=['蓄力','突进','击中','残留'][i]+'<small>'+label+'</small>'
    document.querySelectorAll('summary span')[i+1].textContent=label
  })
  finish=stops[4]
  document.querySelectorAll('#markers i').forEach((el,i)=>{
    el.style.left=100*stops[i+1]/finish+'%'
  })
  if(changed){
    time=remap(authored,keyTimes,stops)
    if(audio){
      clearTimeout(updateAudio)
      source?.stop()
      source=null
      updateAudio=setTimeout(()=>{
        track=synthesize(audio)
        syncSound()
      },120)
    }
  }
  const tint=new T.Color(fx.color)
  lightning.material.uniforms.tint.value.set(tint.r,tint.g,tint.b)
  lightning.material.uniforms.gain.value=fx.brightness
  for(const obj of [light,aura,flash,streak,core,reflection,...glints]){
    const color=obj===light?obj.color:obj.material.color
    color.copy(tint)
    if(obj===core) color.lerp(new T.Color(0xffffff),.68)
  }
  draw(time)
}
new ResizeObserver(resize).observe($('main'))
resize()
installEditor(updateSettings,resize)
play(true)
renderer.setAnimationLoop(now=>{
  if(running){
    const before=time
    time=(time+Math.min(.1,Math.max(0,(now-last)/1000))*speed)%finish
    if(time<before || (before<stops[2] && time>=stops[2] && now-last>100)) syncSound()
    draw(time)
  }
  last=now
})
