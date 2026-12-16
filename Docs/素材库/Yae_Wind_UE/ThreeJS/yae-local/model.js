import * as T from 'three'
import {MMDLoader} from 'three/addons/loaders/MMDLoader.js'
import {MMDParser} from 'three/addons/libs/mmdparser.module.js'
function shader(tex,index){
 const m=new T.MeshBasicMaterial({map:tex,alphaTest:.4,side:index===22||index===23?T.FrontSide:T.DoubleSide})
 m.visible=![11,12,24].includes(index)
 m.userData.outlineParameters={visible:[0,9,10,13,14,15,16,17,18,20,21].includes(index),thickness:index===0?.00115:.00168}
 const flat=index<9
 m.customProgramCacheKey=()=>flat?'face':'cloth'
 m.onBeforeCompile=s=>{
  s.vertexShader='varying vec3 viewNormal;\n'+s.vertexShader.replace('#include <defaultnormal_vertex>','#include <defaultnormal_vertex>\n viewNormal=normalize(transformedNormal);')
  s.fragmentShader='varying vec3 viewNormal;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 nn=normalize(viewNormal);
    if(!gl_FrontFacing)nn=-nn;
    float lambert=dot(nn,normalize(vec3(.38,.77,.69)));
    float shade=smoothstep(-.15,-.076,lambert);
    vec3 key=mix(vec3(.65,.54,.71),vec3(1.08,1.035,1.045),shade);
    outgoingLight*=${flat?'vec3(1.025,1.0,1.0)':'key'};
    #include <opaque_fragment>`)
 }
 return m
}
export async function loadCharacter(source){
 const data=new MMDParser.Parser().parsePmx(Uint8Array.from(atob(source.pmx),c=>c.charCodeAt(0)).buffer,true)
 const loader=new T.TextureLoader(),t={}
 await Promise.all(Object.entries(source.textures).map(async([key,url])=>{
  let tex=await loader.loadAsync(url)
  tex.flipY=false;tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;tex.wrapS=tex.wrapT=T.RepeatWrapping;t[key]=tex
 }))
 const builder=new MMDLoader().meshBuilder
 builder.materialBuilder.build=()=>data.materials.map((m,i)=>{
  const path=data.textures[m.textureIndex]?.replaceAll('\\','/')
  let mat=shader(t[path]||null,i);mat.name=m.name;return mat
 })
 const mesh=builder.build(data,'');mesh.frustumCulled=false
 return mesh
}
