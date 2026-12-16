import {Vector3 as V,Quaternion as Q,Euler} from 'three'
import {release,hit} from '../../wind-fx/effect.js'
const {sin,cos,sqrt,max,min,PI}=Math
export const ease=(a,b,t)=>{const u=min(1,max(0,(t-a)/(b-a)));return u*u*(3-2*u)}
const rotation=(x,y,z)=>new Q().setFromEuler(new Euler(x,y,z,'YXZ'))
// Keys in seconds. Cubic interpolation with slope limits at reversals, so the
// release can pass smoothly through an authored pose without stopping there.
function track(keys){
 return t=>{
  const i=keys.findIndex(k=>k[0]>t)
  if(i<1)return keys[i===0?0:keys.length-1].slice(1)
  let a=keys[i-1],b=keys[i],p=keys[i-2]||a,n=keys[i+1]||b
  const d=b[0]-a[0],u=(t-a[0])/d
  return a.slice(1).map((v,j)=>{
   j++
   const dv=b[j]-v
   const slope=(k,l)=>dv*(l[j]-k[j])<=0?0:Math.sign(dv)*min(2*Math.abs(dv),Math.abs((l[j]-k[j])/(l[0]-k[0])*d))
   const left=slope(p,a)?slope(p,b):0,right=slope(b,n)?slope(a,n):0
   return v+dv*u*u*(3-2*u)+u*(1-u)*((1-u)*left-u*right)
  })
 }
}
// Wind up on the rear foot, rotate the chest first, then drive the forearm.
const body=track([
 // t, hip drop, lateral shift, forward shift, chest yaw, pitch, lean, head pitch
 [0,.14,0,0,.06,.02,0,.03],[.45,.63,-.26,-.36,-.37,.18,-.04,.21],
 [1.22,.54,-.14,-.36,-.38,-.08,.07,-.15],[1.65,.48,-.16,-.51,-.43,-.12,.08,-.08],
 [2.52,.54,-.21,-.58,-.47,-.08,.06,.01],[3.06,1.15,-.52,-1.05,-.77,-.17,-.12,.04],
 [3.29,1.26,-.22,-.45,-.33,.07,-.17,.05],[3.5,1.25,.24,.87,.56,.38,-.09,.08],
 [3.72,1.42,.37,1.34,.87,.56,.08,.15],[4.13,1.25,.32,1.07,.69,.43,.07,.08],
 [4.95,1.12,.23,.83,.44,.31,.04,.08],[5.72,.63,-.05,.12,.06,.03,-.03,-.02],
 [6.4,.16,0,0,-.05,-.028,0,-.04],[7,.14,0,0,.06,.02,0,.03]
])
// Absolute swing angles (elevation, forward sweep) for arm and forearm.
// Wrist bend is relative to forearm. Separate tracks let the hands lead or lag.
const right=track([
 [0,-1.24,.05,-1.16,.37,-.15,0],
 [.37,-.95,.16,-.67,.92,-.06,.22],
 [.72,-.32,.14,.02,.66,.31,.28],
 [1.18,.85,.02,1.29,.11,1.05,.07],
 [1.48,1.03,-.08,1.49,.04,1.11,0],
 [2.55,.98,-.12,1.47,.03,1.12,0],
 [3.1,.47,-.98,1.32,-.45,.94,0],
 [3.26,.58,-.32,1.46,.18,.78,.1],
 [3.41,.58,1.03,1.13,1.25,.32,.15],
 [release,.04,1.54,.26,1.47,.21,.04],
 [3.70,-.57,2.19,-.89,2.35,-.16,-.18],
 [4.18,-.37,1.96,-.52,2.12,-.08,-.19],
 [4.98,-.45,1.64,-.44,1.97,.22,-.08],
 [5.66,-.88,.71,-.76,1.15,.02,.03],
 [6.44,-1.34,.08,-1.21,.19,-.2,0],[7,-1.24,.05,-1.16,.37,-.15,0]
])
const left=track([
 [0,-1.24,.05,-1.16,.37,-.15,0],
 [.47,-.94,.62,-.04,1.89,.39,.19],
 [1.14,-.6,.57,-.31,1.11,-.16,-.1],
 [1.66,-.67,.29,-.52,.72,-.16,-.1],
 [2.54,-.65,.41,-.38,.89,-.21,-.1],
 [3.08,-.12,1.1,.07,1.58,.18,-.1],
 [3.32,-.39,.83,-.05,1.39,.2,.04],
 [3.60,-.55,-.91,-.31,-.6,-.1,.16],
 [3.91,-.42,-1.06,-.39,-.76,-.16,.11],
 [4.9,-.64,-.54,-.63,-.08,-.26,0],
 [5.72,-1.09,.28,-.67,.73,-.14,0],[6.46,-1.28,.04,-1.2,.27,-.14,0],[7,-1.24,.05,-1.16,.37,-.15,0]
])
const pos=b=>b.getWorldPosition(new V())
const world=(b,q)=>b.quaternion.copy(b.parent.getWorldQuaternion(new Q()).invert().multiply(q))
const aim=(b,from,to)=>world(b,new Q().setFromUnitVectors(from.clone().normalize(),to.normalize()))
export function createCast(mesh){
 const bones=Object.fromEntries(mesh.skeleton.bones.map(b=>[b.name,b]))
 const hip=bones['腰'],base=hip.position.clone()
 const face=(name,f)=>mesh.morphTargetInfluences[mesh.morphTargetDictionary[name]]=f
 function leg(s,v,spread,lift){
  const a=bones[s+'足D'],b=bones[s+'ひざD'],c=bones[s+'足首D']
  const target=new V(v*(.44+1.24*spread),1.66+lift,-.12+v*2.75*spread)
  const axis=target.sub(pos(a)),len=min(axis.length(),b.position.length()+c.position.length()-.001)
  axis.normalize()
  const d=(len*len+b.position.lengthSq()-c.position.lengthSq())/(2*len)
  const bend=new V(v*(.12+.37*spread),0,1)
  bend.addScaledVector(axis,-bend.dot(axis)).normalize()
  const knee=axis.clone().multiplyScalar(d).addScaledVector(bend,sqrt(max(0,b.position.lengthSq()-d*d)))
  aim(a,b.position,knee.clone())
  aim(b,c.position,axis.multiplyScalar(len).sub(knee))
  world(c,rotation(-lift*.18,v*(.05+(v<0?.56:.1)*spread),0))
 }
 function arm(s,v,angles,wind,t){
  const [e,y,f,h,bend,twist]=angles
  const align=(el,yaw,neutral)=>rotation(0,-v*yaw,v*(el+neutral))
  world(bones[s+'腕'],align(e,y,.68))
  world(bones[s+'ひじ'],align(f,h,.669))
  world(bones[s+'手首'],align(f+bend,h+twist,.655))
  for(const [i,n] of ['人','中','薬','小'].entries()){
   const curl=(.06+i*.042)+.21*ease(3.62,4,t)*ease(5.6,5,t)
   bones[s+n+'指１'].rotation.set(0,v*(1.6-i)*.075,-v*curl)
   bones[s+n+'指２'].rotation.z=-v*curl
  }
  // Sleeve strips hang independently of the forearm, with a delayed backswing.
  const cuff=bones[s+'袖_0_1'],next=bones[s+'袖_1_1']
  const down=new V(v*(.25+.1*sin(t*5)*wind),-1,-.36-wind*.13)
  aim(cuff,next.position,down)
  cuff.quaternion.premultiply(new Q().setFromAxisAngle(down.clone().applyQuaternion(cuff.parent.getWorldQuaternion(new Q()).invert()).normalize(),v*(1.02*ease(-.6,1.3,f)+.58*h)))
  for(let i=1;i<14;i++)bones[s+'袖_'+i+'_1'].rotation.x=.028*wind*sin(6*t-i*.32)
  bones[s+'耳親'].rotation.z=v*.07*wind*sin(7*t)
 }
 function pose(t){
  const [drop,x,z,yaw,pitch,lean,look]=body(t)
  hip.position.copy(base).add(new V(x,-drop,z))
  const strength=ease(.22,1.38,t)*ease(6.7,4.2,t)
  const swing=ease(3.19,3.73,t)*ease(4.95,3.92,t)
  const wind=strength*.58+swing*.83
  bones['下半身'].rotation.y=yaw*.18
  bones['上半身'].rotation.set(pitch*.53,yaw*.57,lean*.7,'YXZ')
  bones['上半身2'].rotation.set(pitch*.47,yaw*.43,lean*.3,'YXZ')
  world(bones['頭'],rotation(look,.17*yaw-.08,lean*.31-.035))
  mesh.morphTargetInfluences.fill(0)
  face('真面目',strength*.84);face('あ',.34*ease(3.26,3.5,t)*ease(3.93,3.63,t))
  face('口角上げ',.35*(1-strength))
  face('まばたき',Math.exp(-(((t-5.73)/.066)**2)))
  arm('右',-1,right(t),wind,t);arm('左',1,left(t),wind,t)
  for(const [s,v,a,b,c,d] of [['右',-1,.12,.77,5.21,5.86],['左',1,.69,1.16,5.81,6.4]]){
   const step=ease(a,b,t)*ease(d,c,t)
   leg(s,v,step,.54*sin(PI*step))
  }
  const skirt=ease(.36,1.04,t)*ease(6.49,5.84,t)
  for(let i=0;i<5;i++)bones['スカート_0_'+i].rotation.x=-(.45+.055*i)*skirt-.17*swing
  for(let i=0;i<12;i++){
   const q=bones['后摆_0_'+i]
   q.rotation.set((.31+.18*wind)*skirt,0,(i-5.5)*.039*skirt)
  }
  for(let i=0;i<20;i++){
   const k=i/20
   bones['后髪_'+i+'_1'].rotation.set((.035+.025*sin(7*t-k*4))*wind,.015*wind*cos(3*t-k*4),wind*.026*sin(4*t-3*k))
  }
  bones['后带_0_1'].rotation.x=.64*wind
  for(const s of ['右','左'])bones[s+'结带_0_1'].rotation.x=.47*wind
  const push=ease(3.22,release,t)
  return pos(bones['右手首']).lerp(pos(bones['右中指１']),.77)
    .add(new V(-.32*(1-push),(.54+1.96*ease(.07,1.15,t))*(1-push),3.0*push))
 }
 // Bake the world-space hand socket once at release. Arbitrary seeking,
 // frame drops or slow motion cannot change where the projectile starts.
 const launch=pose(release)
 return t=>{
  const hand=pose(t)
  if(t<release)return hand
  const u=Math.min(1,(t-release)/(hit-release))
  return launch.clone().lerp(new V(0,9,31),u).add(new V(0,1.4*sin(u*PI),0))
 }
}
