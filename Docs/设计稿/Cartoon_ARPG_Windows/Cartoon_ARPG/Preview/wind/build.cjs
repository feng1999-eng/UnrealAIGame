const fs=require('fs'), path=require('path')
process.chdir(__dirname)
const code=require('esbuild').buildSync({entryPoints:['wind.js'],minify:true,bundle:true,write:false,loader:{'.png':'dataurl'}}).outputFiles[0].text
fs.writeFileSync('../螺旋手里剑.html',fs.readFileSync('shell.html','utf8').replace('/*BUNDLE*/',()=>code))
