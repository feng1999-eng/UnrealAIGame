// Seven-second stereo score. Phase-continuous wind resonances, air displacement,
// release sweep, and a low band transient with decorrelated dust and echoes.
const fs = require('fs')
const hz=48000,n=hz*7
const {sin,cos,exp,tanh,PI}=Math, tau=PI*2
let seed=3871230
function noise(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/2147483648-1}
const sat=x=>Math.max(0,Math.min(x,1))
function gate(a,b,t){let k=sat((t-a)/(b-a));return k*k*(3-2*k)}
const hit=(t,d)=>t<0?0:exp(-t/d)
const rise=(t,d)=>gate(-d,0,t)*gate(d,0,t)
const S=[new Float32Array(n),new Float32Array(n)]
const taps=[.064,.101,.173,.241,.357,.53]
for(let ch=0;ch<2;ch++){
 let lp=0,sub=0,air=0,mid=0,rumble=0,jet=0,phase=0,beat=0,low=0,sh=0,offset=ch*.75
 let a=S[ch]
 for(let i=0;i<n;i++){
  let t=i/hz,x=t-4.47,s=gate(0,1.31,t),u=gate(3.43,4.26,t)
  let m=noise()
  sub+=.0036*(m-sub);rumble+=.015*(m-rumble);lp+=.044*(m-lp)
  mid+=.19*(m-mid);air+=.44*(m-air)
  phase+=tau/hz*(255+434*s+35*sin(t*14+offset*.08)+128*gate(2.8,3.37,t)-478*u)
  beat+=tau/hz*(6+16*s+4*gate(2.7,3.53,t))
  low+=tau/hz*(52+58*s-47*u)
  let env=gate(.02,.78,t)*gate(4.39,4.24,t)
  let mod=.69+.16*sin(beat+offset)+.09*sin(beat*.48-offset)
  let whine=sin(phase+.7*sin(phase*.51))+sin(phase*1.019+offset)*.67+sin(phase*2.03+.22*sin(phase*3))*.29
  let wind=(mid-lp)*.37+lp*.52+sub*1.3
  let out=env*mod*(wind+.047*whine+.052*sin(low))
  out+=rise(t-.91,.49)*((air-mid)*.26+lp*.73)
  out+=hit(t-1.27,.28)*(.16*sin((t-1.27)*438)+.4*rumble)
  let fly=rise(t-3.54,.33)+.61*rise(t-4.0,.39)
  let pan=ch===0?1-.57*u:.53+.47*u
  out=out*(1-.4*rise(t-3.21,.18))
  out+=pan*fly*(1.9*rumble+1.7*lp+.42*(mid-lp)+.17*sin(low*1.45))
  if(x>=0){
   sh+=tau/hz*(43+124*exp(-x*16)+7*sin(x*5.6))
   out+=hit(x,.056)*(air*1.6+mid*1.6)
   out+=hit(x,.52)*(.66*sin(sh)+.25*sin(1.67*sh)+rumble*4.9)
   out+=hit(x,1.04)*(2.35*sub+lp*.87+mid*.18)
   out+=rise(x-.58,.65)*(.56*(mid-lp)+.7*lp)*(.67+.33*sin(beat*.68))
   out+=hit(x-.91,.4)*(rumble*2.4+lp*.6)
  }
  a[i]=out
 }
 for(let k=0;k<56;k++){
  let start=Math.floor((4.63+1.68*(.5+noise()*.5))*hz),f=300+(noise()+1)*1300
  for(let j=0;j<3150&&j+start<n;j++){
   let t=j/hz
   a[start+j]+=(noise()*.11+sin(tau*t*f)*.044)*exp(-t*102)*gate(6.65,5.,start/hz)
  }
 }
}
const bytes=Buffer.alloc(n*4+44)
bytes.write('RIFF');bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVEfmt ',8)
bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(2,22);bytes.writeUInt32LE(hz,24);bytes.writeUInt32LE(hz*4,28)
bytes.writeUInt16LE(4,32);bytes.writeUInt16LE(16,34);bytes.write('data',36);bytes.writeUInt32LE(n*4,40)
for(let i=0;i<n;i++)for(let ch=0;ch<2;ch++){
 let v=S[ch][i]
 for(let j=0;j<taps.length;j++){
  let k=i-Math.floor((taps[j]+ch*.009)*hz);if(k>=0)v+=S[(ch+j)%2][k]*.165*exp(-3.9*taps[j])
 }
 bytes.writeInt16LE(Math.round(27700*tanh(v*1.24)*gate(7,6.35,i/hz)),44+i*4+ch*2)
}
fs.writeFileSync(__dirname+'/wind.wav',bytes)
