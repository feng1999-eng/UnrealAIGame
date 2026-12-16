const fs=require('fs'), path=require('path')
process.chdir(__dirname)
const code=require('esbuild').buildSync({entryPoints:['wind.js'],minify:true,bundle:true,write:false,loader:{".wav":"dataurl",".glsl":"text",'.png':'dataurl'}}).outputFiles[0].text
fs.writeFileSync('../螺旋手里剑-纯特效.html',fs.readFileSync('shell.html','utf8').replace('/*BUNDLE*/',()=>code))
