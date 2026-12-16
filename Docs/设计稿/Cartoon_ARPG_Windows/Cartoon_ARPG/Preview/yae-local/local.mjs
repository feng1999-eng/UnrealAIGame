import {MMDParser} from 'three/addons/libs/mmdparser.module.js'
import fs from 'node:fs'
const path=process.argv[2]
const d=new MMDParser.Parser().parsePmx(new Uint8Array(fs.readFileSync(path)).buffer,true)
console.log(d.bones.map((b,i)=>[i,b.name,b.parentIndex].join(':')).filter(v=>/袖|袖|ひじ|腕|半身|手首|頭:|首:|指１/.test(v)).slice(0,51).join(' '))
console.log(d.vertices.reduce((acc,v)=>[Math.min(acc[0],v.position[1]),Math.max(acc[1],v.position[1])],[Infinity,-Infinity]))
console.log(d.morphs.map(m=>m.type).join(' '))
console.log(d.bones.map((b,i)=>[i,b.name,b.parentIndex,b.position.map(v=>+v.toFixed(2))].join(' ')).slice(410,456).join('\n'))
