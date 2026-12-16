const fs=require('fs')
process.chdir(__dirname)
const code=require('esbuild').buildSync({entryPoints:['studio.js'],write:false,bundle:true,minify:true,loader:{'.png':'dataurl','.jpeg':'dataurl'}}).outputFiles[0].text
fs.writeFileSync('../角色01-日漫立绘.html',fs.readFileSync('index.html','utf8').replace('/*VIEW*/',()=>code))
