// Evaluate the same parametric geometry as the browser. No screenshots/textures.
import { Scene, Matrix4, Vector3 } from 'three'
import { writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeHero } from '../src/hero.js'
import { makeWorld } from '../src/world.js'
import { makeWind } from '../src/wind.js'

const meshes = {}
function extract(name, g, uv) {
  const { position, normal } = g.attributes
  const data = {
    pos: Array.from(position.array), normal: Array.from(normal.array),
    indices: g.index ? Array.from(g.index.array) : Array.from({length:position.count},(_,i)=>i),
    uv: Array.from({length:position.count},(_,i)=>uv(i,g.attributes))
  }
  meshes[name] = data
}

const actor = new Scene()
makeHero(actor,{})
extract('Weaver',actor.children[0].geometry,(i,a)=>[
  a.albedo.getX(i),a.albedo.getY(i),a.albedo.getZ(i),a.flutter.getX(i),a.edge.getX(i),0
])

const env = new Scene()
makeWorld(env,{})
const mountains = env.children.filter(o=>o.renderOrder<=-8 && o.renderOrder>=-10)
mountains.forEach((o,i)=>extract('Ridge'+i,o.geometry,()=>[i,0]))
const ground = env.children.find(o=>o.geometry?.attributes.tone)
extract('Cliff',ground.geometry,(i,a)=>[a.tone.getX(i),0])
const rocks = env.children.find(o=>o.isInstancedMesh && o.count>100)
const m = new Matrix4(), v = new Vector3(), n = new Vector3()
const rubble = meshes.Rubble = {pos:[],normal:[],indices:[],uv:[]}
for (let i=0;i<rocks.count;i++) {
  rocks.getMatrixAt(i,m)
  if (m.elements[13] === 0) continue
  const {position,normal} = rocks.geometry.attributes
  for (let j=0;j<position.count;j++) {
    rubble.pos.push(...v.fromBufferAttribute(position,j).applyMatrix4(m).toArray())
    rubble.normal.push(...n.fromBufferAttribute(normal,j).transformDirection(m).toArray())
    rubble.indices.push(rubble.indices.length)
    rubble.uv.push([.48,0])
  }
}

const effect = new Scene()
makeWind(effect,{})
effect.traverse(o=>{
  if (!o.isMesh || !o.geometry.attributes.normal) return
  if (o.geometry.type==='SphereGeometry') extract('Heart',o.geometry,(i,a)=>[a.uv.getX(i),a.uv.getY(i)])
  if (o.geometry.attributes.strip) extract('Pinwheel',o.geometry,(i,a)=>[a.uv.getX(i),a.uv.getY(i),a.strip.getX(i),0])
})
const file = join(tmpdir(),'WindVortex-source.json.gz')
writeFileSync(file,gzipSync(JSON.stringify(meshes)))
console.log(file,Object.fromEntries(Object.entries(meshes).map(([key,data])=>[key,data.indices.length/3])))
