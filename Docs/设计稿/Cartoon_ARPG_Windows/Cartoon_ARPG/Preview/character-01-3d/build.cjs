const fs=require('fs')
process.chdir(__dirname)
const code=require('esbuild').buildSync({entryPoints:['viewer.js'],write:false,bundle:true,minify:true}).outputFiles[0].text
fs.writeFileSync('../角色01-3D.html',fs.readFileSync('index.html','utf8').replace('/*VIEW*/',()=>code))
