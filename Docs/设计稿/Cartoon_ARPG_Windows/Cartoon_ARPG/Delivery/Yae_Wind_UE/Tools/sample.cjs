// Run after installing both npm lockfiles in ThreeJS. Reuses the actual JS cast and PMX parser.
const fs=require('node:fs'),path=require('node:path')
process.chdir(path.resolve(__dirname,'..'))
const esbuild=require('../ThreeJS/node_modules/esbuild')
const code=esbuild.buildSync({stdin:{contents:`
  export {MMDLoader} from 'three/addons/loaders/MMDLoader.js'
  export {MMDParser} from 'three/addons/libs/mmdparser.module.js'
  export {Vector3,MeshBasicMaterial} from 'three'
  export {createCast,ease} from './cast/motion.js'
  export {release,hit,duration} from '../wind-fx/effect.js'
 `,resolveDir:path.resolve('ThreeJS/yae-local')},bundle:true,platform:'node',format:'cjs',write:false,
 alias:{'three/addons':path.resolve('ThreeJS/yae-local/node_modules/three/examples/jsm'),three:path.resolve('ThreeJS/yae-local/node_modules/three')},loader:{'.glsl':'text'}}).outputFiles[0].text
const mod={exports:{}}
new Function('module','require',code)(mod,require)
const {MMDLoader,MMDParser,Vector3,MeshBasicMaterial,createCast,ease,release,hit,duration}=mod.exports
const data=new MMDParser.Parser().parsePmx(new Uint8Array(fs.readFileSync('Model/八重神子.pmx')).buffer,true)
const builder=new MMDLoader().meshBuilder
builder.materialBuilder.build=()=>data.materials.map(()=>new MeshBasicMaterial())
const mesh=builder.build(data,''),bones=mesh.skeleton.bones
mesh.updateMatrixWorld(true)
const labels={全ての親:'Master',操作中心:'Pivot',センター:'Center',腰:'Hips',下半身:'Pelvis',上半身:'Spine01',上半身3:'Spine02',上半身2:'Chest',首:'Neck',頭:'Head'}
for(const [s,l] of [['右','r'],['左','l']]){
 for(const [k,v] of Object.entries({'腕':'upperarm','ひじ':'lowerarm','手首':'hand','中指１':'middle_01','足D':'thigh','ひざD':'calf','足首D':'foot','肩':'clavicle'}))labels[s+k]=v+'_'+l
}
const list=bones.map((b,i)=>({i,name:b.name,id:labels[b.name]||'b_'+String(i).padStart(3,'0'),parent:bones.indexOf(b.parent),local:b.position.toArray(),world:b.getWorldPosition(new Vector3()).toArray()}))
const names=data.morphs.map((m,i)=>({name:m.name,id:({'あ':'Mouth_A','口角上げ':'Smile','真面目':'Focus','まばたき':'Blink'})[m.name]||'Face_'+String(i).padStart(2,'0')}))
const geom={vertices:data.vertices.map(v=>[v.position,v.normal,v.uv,v.skinIndices,v.skinWeights]),faces:data.faces.map(f=>f.indices),
 slots:data.materials.map((m,i)=>({name:m.name,count:m.faceCount,texture:({0:'Face',3:'Body',4:'Hair',8:'Skin'})[m.textureIndex],visible:![11,12,24].includes(i)})),
 morphs:data.morphs.map((m,i)=>({...names[i],offsets:m.elements.map(e=>[e.index,e.position])}))}
const scale=175/Math.max(...data.vertices.map(v=>v.position[1]))
const fps=60,cast=createCast(mesh)
const wrist=mesh.skeleton.getBoneByName('右手首')
const round=n=>+n.toFixed(7)
const ue=v=>[v.z*scale,-v.x*scale,v.y*scale].map(round)
const tlines=['Name,TimeSec,FX_X,FX_Y,FX_Z,Hand_X,Hand_Y,Hand_Z,WidthCm,Phase']
const frames=[],active=new Set(),blend=new Set()
for(let f=0;f<=fps*duration;f++){
 const t=f/fps,fx=cast(t);mesh.updateMatrixWorld(true)
 const transforms=bones.map((b,i)=>{
  const q=b.quaternion.toArray(),p=b.position.toArray().map((v,j)=>v-list[i].local[j])
  if(p.some(n=>Math.abs(n)>1e-7)||q.slice(0,3).some(n=>Math.abs(n)>1e-7))active.add(i)
  return [...p,...q].map(round)
 })
 const face=mesh.morphTargetInfluences.map((v,i)=>{if(v>1e-7)blend.add(i);return round(v)})
 const hand=wrist.getWorldPosition(new Vector3())
 frames.push({f,t:round(t),transforms,face,fx:fx.toArray().map(round),hand:hand.toArray().map(round)})
 const width=1440*(.019+.002*ease(2.85,3.52,t))*scale
 tlines.push(['F'+String(f).padStart(3,'0'),round(t),...ue(fx),...ue(hand),round(width),t<release?'Charge':t<hit?'Flight':'Burst'].join(','))
}
const ids=[...active].sort((a,b)=>a-b),mids=[...blend].sort((a,b)=>a-b)
for(let fr of frames){fr.transforms=ids.map(i=>fr.transforms[i]);fr.face=mids.map(i=>fr.face[i])}
const motion={fps,duration,release,hit,cmPerUnit:scale,bones:list,morphs:names,animatedBoneIndices:ids,faceIndices:mids,frames}
if(JSON.stringify(motion).includes('null'))throw Error('Invalid sample')
fs.writeFileSync('Tools/Mesh.temp.json',JSON.stringify(geom))
fs.writeFileSync('UE/Cast60.json',JSON.stringify(motion))
fs.writeFileSync('UE/WindPath.csv',tlines.join('\r\n')+'\r\n')
fs.writeFileSync('UE/Bones.csv','\uFEFFIndex,PMX,FBX,ParentIndex\r\n'+list.map(b=>[b.i,b.name,b.id,b.parent].join(',')).join('\r\n'))
console.log(frames.length,ids.length,mids,scale,list.filter(b=>b.parent===-1),geom.slots,geom.morphs[0].offsets[0],tlines[211])
