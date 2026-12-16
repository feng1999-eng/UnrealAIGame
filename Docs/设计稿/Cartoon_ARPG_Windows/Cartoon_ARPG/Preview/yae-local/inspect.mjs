import {MMDParser} from 'three/addons/libs/mmdparser.module.js'
import fs from 'node:fs'
const data=new MMDParser.Parser().parsePmx(new Uint8Array(fs.readFileSync(process.argv[2])).buffer,true)
console.log(data.metadata);console.log(data.textures)
for (const m of data.materials)console.log(m.name,m.textureIndex,m.envTextureIndex,m.toonIndex,m.diffuse,m.flag,m.faceCount)
console.log(data.morphs.map(m=>m.name).join(' '))
console.log(data.bones.filter(b=>/腕|肩|ひじ|上半|首|頭|足|手首|下半身|センター/.test(b.name)).map(b=>[b.name,b.position.map(n=>+n.toFixed(2))]))
