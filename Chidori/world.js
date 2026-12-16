import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js'

export const V = (x,y,z) => new T.Vector3(x,y,z)
export function randomStream(seed) {
  return () => ((seed = Math.imul(1664525,seed)+1013904223 >>> 0) / 4294967296)
}
const rand = randomStream(375)
function texture(paint) {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  paint(c.getContext('2d'))
  const map = new T.CanvasTexture(c)
  map.wrapS = map.wrapT = T.RepeatWrapping
  return map
}

export const halo = texture(ctx => {
  const g = ctx.createRadialGradient(256,256,0,256,256,256)
  for(const [r,a] of [[0,1],[.09,.78],[.22,.42],[.5,.12],[1,0]])
    g.addColorStop(r,'rgba(255,255,255,'+a+')')
  ctx.fillStyle = g
  ctx.fillRect(0,0,512,512)
})
export function flare(parent,color,size,opacity) {
  const m = new T.SpriteMaterial({map:halo,color,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending})
  const s = new T.Sprite(m)
  s.scale.setScalar(size)
  parent.add(s)
  return s
}

const stone = texture(ctx => {
  ctx.fillStyle = '#aaa'
  ctx.fillRect(0,0,512,512)
  for(let n=4;n<=512;n*=2) {
    const c = document.createElement('canvas')
    c.width = c.height = n
    const s = c.getContext('2d')
    for(let i=0;i<n*n;i++){
      const l = Math.round(255*rand())
      s.fillStyle = 'rgb('+[l,l,l]+')'
      s.fillRect(i%n,Math.floor(i/n),1,1)
    }
    ctx.globalAlpha = .18
    ctx.drawImage(c,0,0,512,512)
  }
})
const rock = new T.MeshStandardMaterial({color:0xbdb8bd,map:stone,bumpMap:stone,bumpScale:.09,roughness:.73})
const cube = new T.BoxGeometry()
function box(parent,mat,x,y,z,w,h,d,bevel=0){
  const obj = new T.Mesh(bevel ? new RoundedBoxGeometry(w,h,d,1,bevel) : cube,mat)
  if(!bevel) obj.scale.set(w,h,d)
  obj.position.set(x,y,z)
  parent.add(obj)
  return obj
}

export function courtyard(parent){
  const tiles = new T.InstancedMesh(new RoundedBoxGeometry(1.16,.14,.79,1,.018),
    new T.MeshStandardMaterial({map:stone,bumpMap:stone,bumpScale:.065,roughness:.56}),21*24)
  const transform = new T.Object3D()
  let i=0
  for(let z=-9;z<15;z++) for(let x=-10;x<=10;x++){
    transform.position.set((x+(z%2)*.5)*1.167,-.073-rand()*.006,z*.8)
    transform.rotation.y = rand()<.5 ? 0 : Math.PI
    transform.updateMatrix()
    tiles.setMatrixAt(i,transform.matrix)
    tiles.setColorAt(i++,new T.Color(0x56546a).multiplyScalar(.71+rand()*.43))
  }
  parent.add(tiles)
  box(parent,new T.MeshBasicMaterial({color:0x10101c}),0,-.16,0,26,.09,24)
  const wood = new T.MeshStandardMaterial({color:0x522829})
  const dark = new T.MeshStandardMaterial({color:0x28202b})
  box(parent,dark,0,2,-6.7,26,5,.2)
  box(parent,rock,0,.12,-5.35,24,.25,.51)
  for(const y of [.48,1.02]) box(parent,wood,0,y,-5.35,24,.13,.16)
  for(let x=-10;x<=10;x+=2) {
    box(parent,wood,x,.68,-5.35,.19,1.22,.19)
    box(parent,dark,x,1.3,-5.35,.26,.13,.26)
  }
  for(const x of [-7,-3.9,3.9,7]){
    const z = -4.44
    box(parent,rock,x,.09,z,.62,.18,.62,.035)
    box(parent,dark,x,.46,z,.34,.61,.34)
    box(parent,wood,x,.75,z,.62,.12,.62)
    box(parent,new T.MeshBasicMaterial({color:0xffdf96}),x,1.01,z,.41,.47,.41)
    for(const u of [-.21,0,.21]) box(parent,wood,x+u,1.02,z+.21,.026,.48,.03)
    box(parent,dark,x,1.28,z,.74,.08,.74)
    const roof = new T.Mesh(new T.ConeGeometry(.54,.27,4),dark)
    roof.rotation.y = Math.PI/4
    roof.position.set(x,1.45,z)
    parent.add(roof)
    const light = new T.PointLight(0xff8235,7,5)
    light.position.set(x,.97,z+.45)
    parent.add(light)
    flare(parent,0xff872d,2.4,.56).position.copy(light.position)
  }
  const leaf = new T.Shape()
  leaf.moveTo(0,-.6)
  for(const [x,y] of [[-.7,-.18],[-.29,-.14],[-.58,.51],[-.15,.2],[0,.91],[.17,.18],[.62,.5],[.32,-.14],[.73,-.17],[0,-.6]]) leaf.lineTo(x,y)
  const leaves = new T.InstancedMesh(new T.ShapeGeometry(leaf),new T.MeshStandardMaterial({side:T.DoubleSide}),108)
  for(let j=0;j<108;j++){
    transform.position.set((rand()-.5)*15,.008,rand()*10-5)
    transform.rotation.set(-Math.PI/2,0,rand()*6.28)
    transform.scale.setScalar(.036+rand()*.099)
    transform.updateMatrix()
    leaves.setMatrixAt(j,transform.matrix)
    leaves.setColorAt(j,new T.Color(rand()<.55?0xb3371d:0xea6823))
  }
  parent.add(leaves)
}

// Build matching convex fragments by intersecting each Voronoi cell with the column.
function fragment(site,sites){
  const planes = [
    [V(1,0,0),.46],[V(-1,0,0),.46],[V(0,1,0),2.67],
    [V(0,-1,0),-.36],[V(0,0,1),.46],[V(0,0,-1),.46]
  ]
  for(const other of sites){
    if(other===site) continue
    const normal = other.clone().sub(site).normalize()
    planes.push([normal,normal.dot(other.clone().lerp(site,.5))])
  }
  const points=[]
  const a=V(), b=V(), c=V(), p=V()
  for(let i=0;i<planes.length;i++) for(let j=0;j<i;j++){
    const [u,x]=planes[i], [v,y]=planes[j]
    c.crossVectors(u,v)
    for(let k=0;k<j;k++){
      const [w,z]=planes[k], det=c.dot(w)
      if(Math.abs(det)<1e-7) continue
      p.copy(a.crossVectors(v,w)).multiplyScalar(x)
        .addScaledVector(b.crossVectors(w,u),y).addScaledVector(c,z).divideScalar(det)
      if(planes.every(([n,d])=>n.dot(p)<=d+1e-7)) points.push(p.clone())
    }
  }
  const geo = new ConvexGeometry(points)
  const uv=[]
  const {position,normal} = geo.attributes
  for(let i=0;i<position.count;i++){
    uv.push(Math.abs(normal.getX(i))>.6 ? position.getZ(i) : position.getX(i),
      Math.abs(normal.getY(i))>.6 ? position.getZ(i) : position.getY(i))
  }
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  return geo
}

export function pillar(parent){
  const group = new T.Group()
  group.position.x=2.6
  group.rotation.y=.19
  parent.add(group)
  box(group,rock,0,.18,0,1.27,.36,1.27,.046)
  const shadow = new T.Mesh(new T.PlaneGeometry(4.6,3.9),new T.MeshBasicMaterial({map:halo,color:0x02020a,transparent:true,opacity:.97,depthWrite:false}))
  shadow.rotation.x=-Math.PI/2
  shadow.position.set(.12,.012,.19)
  group.add(shadow)
  const sites = Array.from({length:29},()=>V(rand()*.87-.435,.4+rand()*2.22,rand()*.87-.435))
  const pieces = sites.map(site=>{
    const geo = fragment(site,sites)
    geo.computeBoundingBox()
    const origin = geo.boundingBox.getCenter(V())
    geo.center()
    const obj = new T.Mesh(geo,rock)
    group.add(obj)
    const velocity = V(rand()*4.1-1.25,1+rand()*3,(rand()-.5)*6)
    const spin = V(rand()*6-3,rand()*7,rand()*5-2)
    const contact=shadow.clone()
    contact.scale.set(.33,.33,1)
    group.add(contact)
    return {obj,origin,velocity,spin,contact}
  })
  return age=>{
    const t = Math.max(0,age)
    for(const {obj,origin,velocity,spin,contact} of pieces){
      obj.scale.setScalar(.989)
      obj.position.copy(origin)
      contact.visible=false
      if(origin.y<1.22) continue
      const end = (velocity.y+Math.sqrt(velocity.y**2+38*(origin.y-.18)))/19
      const s = Math.min(end,t)
      obj.position.addScaledVector(velocity,s)
      obj.position.y-=9.5*s*s
      obj.rotation.set(spin.x*s,spin.y*s,spin.z*s)
      obj.scale.multiplyScalar(1-.45*Math.min(1,s/end))
      contact.visible=obj.position.y<.66
      contact.position.set(obj.position.x,.015,obj.position.z)
      if(s===end){
        const vertices=obj.geometry.attributes.position
        const point=V()
        let low=Infinity
        for(let j=0;j<vertices.count;j++){
          point.fromBufferAttribute(vertices,j).applyQuaternion(obj.quaternion)
          low=Math.min(low,point.y*obj.scale.y)
        }
        obj.position.y=-low-.035
      }
    }
  }
}
