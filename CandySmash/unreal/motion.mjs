// Sample world-space geometry, never the rendered image. The atlas stores
// positions, orientation, scale and optical parameters in RGBA16F.
import * as T from 'three'
import { EXRExporter } from 'three/addons/exporters/EXRExporter.js'
import { makeSpell, LOOP } from '../src/effects.js'
import { lollipop } from '../src/sweets.js'
import { courtyard } from '../src/courtyard.js'
import { writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const scene = new T.Scene()
const sample = makeSpell(scene)
const children = scene.children
const ribbons = children.filter(m => m.material?.uniforms?.dye && m.material.uniforms.alpha)
const halos = children.filter(m => m.material?.uniforms?.color)
const [stones, chips] = children.filter(m => m.isInstancedMesh)
const glints = children[0].geometry
const start = children.indexOf(stones)+1
const sweets = Array.from({length:25},(_,i)=>children[start+3*i])
const layers = {}
const W=2048, H=1024
const atlas=new Float32Array(W*H*4)
function store(x,y,values) {
  if(x<0||x>=W||y>=H||!values.every(Number.isFinite)) throw Error('Invalid motion sample')
  atlas.set(values,4*((H-1-y)*W+x))
}
function part(name,mesh,transform,metadata) {
  const g=mesh.geometry
  const {position,uv,normal}=g.attributes
  const data=layers[name]??={verts:[],faces:[],channels:[],normals:[]}
  const base=data.verts.length
  const v=new T.Vector3()
  for(let j=0;j<position.count;j++) {
    data.verts.push(v.fromBufferAttribute(position,j).applyMatrix4(transform).toArray())
    if(normal) data.normals.push(v.fromBufferAttribute(normal,j).transformDirection(transform).toArray())
    data.channels.push([uv.getX(j),uv.getY(j),...metadata(j)])
  }
  const count=g.index?.count??position.count
  for(let j=0;j<count;j+=3) data.faces.push([0,1,2].map(k=>base+(g.index?g.index.getX(j+k):j+k)))
}

const id=new T.Matrix4()
const families=[
  ['Orbit',ribbons.slice(0,17),289,0,288,1,80],
  ['Swing',ribbons.slice(17,29),578,100,134,1,125],
  ['Detonation',ribbons.slice(29),613,125,168,6,136]
]
for(const [name,parts,row,first,last,stride,pose] of families){
  sample(pose/60)
  let offset=0
  for(const mesh of parts.sort((a,b)=>a.renderOrder-b.renderOrder)){
    const color=mesh.material.uniforms.dye.value.toArray()
    part(name,mesh,id,j=>[...color,Math.floor(offset/W),offset%W,(offset+j)%W,Math.floor((offset+j)/W),0])
    offset+=mesh.geometry.attributes.position.count
  }
  if(offset>stride*W) throw Error(name)
  for(let frame=first;frame<=last;frame++){
    sample(frame/60)
    let k=0
    for(const mesh of parts){
      const pos=mesh.geometry.attributes.position
      const power=mesh.visible?mesh.material.uniforms.alpha.value:0
      for(let j=0;j<pos.count;j++,k++)
        store(k%W,row+(frame-first)*stride+Math.floor(k/W),[pos.getX(j),pos.getY(j),pos.getZ(j),power])
    }
  }
}
part('Fissure',children.find(m=>m.material?.uniforms?.age),id,()=>[.4,.1,.2,0,0,0,0,0])
const hero=lollipop(new T.Scene()).root
hero.updateMatrixWorld(true)
hero.traverse(m=>{
  if(!m.isMesh)return
  const u=m.material.uniforms
  part('Lollipop',m,m.matrixWorld,()=>[...u.dye.value.toArray(),u.detail.value,0,0,0,0])
})
const stage=new T.Scene()
courtyard(stage)
stage.updateMatrixWorld(true)
for(const o of stage.children[0].children.slice(1)){
  if(new T.Vector3(0,0,1).transformDirection(o.matrixWorld).z<0) continue
  part('Pavilion',o,o.matrixWorld,j=>[...new T.Vector3().fromBufferAttribute(o.geometry.attributes.color,j).toArray(),0,0,0,0,0])
}
for(const [i,o] of sweets.entries()){
  o.position.set(i%5-2,Math.floor(i/5)-2,0)
  o.quaternion.identity()
  o.scale.setScalar(1)
  o.updateMatrixWorld(true)
  o.traverse(m=>{
    if(!m.isMesh) return
    const u=m.material.uniforms
    part('Treats',m,m.matrixWorld,()=>[...u.dye.value.toArray(),u.detail.value,i,0,0,0])
  })
}
for(const [obj,name] of [[stones,'Rubble'],[chips,'Confetti']]){
  for(let i=0;i<obj.instanceMatrix.count;i++){
    const color=new T.Color()
    obj.getColorAt(i,color)
    part(name,obj,new T.Matrix4().makeTranslation(i%10-5,Math.floor(i/10)-3,0),
      ()=>[...color.toArray(),0,i,0,0,0])
  }
}
const mx=new T.Matrix4(),p=new T.Vector3(),s=new T.Vector3(),q=new T.Quaternion()
function transform(addr,frame,matrix,visible){
  if(!visible)return
  matrix.decompose(p,q,s)
  store(addr,frame,[...p.toArray(),s.x])
  store(addr+1,frame,q.toArray())
  store(addr+2,frame,[s.y,s.z,0,0])
}
let maxCount=0
for(let frame=0;frame<=LOOP*60;frame++){
  sample(frame/60)
  scene.updateMatrixWorld(true)
  maxCount=Math.max(glints.instanceCount,maxCount)
  if(glints.instanceCount>460||halos.length!==60)throw Error('particle count')
  const {center,tint,params}=glints.attributes
  for(let i=0;i<glints.instanceCount;i++){
    store(i*3,frame,[center.getX(i),center.getY(i),center.getZ(i),params.getW(i)])
    store(i*3+1,frame,[params.getX(i),params.getY(i),params.getZ(i),0])
    store(i*3+2,frame,[tint.getX(i),tint.getY(i),tint.getZ(i),1])
  }
  for(const [i,m] of halos.entries()){
    if(!m.visible)continue
    const u=m.material.uniforms
    store(1380+2*i,frame,[...m.position.toArray(),m.scale.x])
    store(1381+2*i,frame,[...u.color.value.toArray(),u.power.value])
  }
  for(const [i,obj] of sweets.entries()) transform(1500+i*3,frame,obj.matrixWorld,obj.visible)
  for(const [obj,base] of [[stones,1575],[chips,1773]]){
    if(!obj.visible)continue
    for(let i=0;i<obj.count;i++){
      obj.getMatrixAt(i,mx)
      transform(base+i*3,frame,mx,true)
    }
  }
}
console.log(maxCount,halos.map((m,i)=>m.geometry.attributes.position.count===4?i:null).filter(i=>i!==null))
writeFileSync(join(tmpdir(),'CandySmash-geometry.json.gz'),gzipSync(JSON.stringify(layers)))
const tex=new T.DataTexture(atlas,W,H,T.RGBAFormat,T.FloatType)
writeFileSync(new URL('./T_CandyMotion.exr',import.meta.url),await new EXRExporter().parse(tex,{type:T.HalfFloatType}))
console.log(Object.fromEntries(Object.entries(layers).map(([name,v])=>[name,v.verts.length])))
