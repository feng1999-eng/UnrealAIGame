const fs=require('node:fs'),path=require('node:path')
process.chdir(__dirname)
const downloads=path.join(require('os').homedir(),'Downloads')
const base=process.argv[2]||path.join(downloads,fs.readdirSync(downloads).find(n=>n.includes('模之屋【八重神子】')&&fs.existsSync(path.join(downloads,n,'八重神子.pmx'))))
const asset=n=>fs.readFileSync(path.join(base,n)).toString('base64')
const textures={}
for(const name of ['髪.png','体.png','肌.png','颜.png'])textures['tex/'+name]='data:image/png;base64,'+asset('tex/'+name)
const code=require('esbuild').buildSync({entryPoints:['main.js'],bundle:true,write:false,minify:true,alias:{'three/addons':path.resolve('../node_modules/three/examples/jsm'),three:path.resolve('../node_modules/three')},loader:{'.glsl':'text','.wav':'dataurl'}}).outputFiles[0].text
const input={textures,pmx:asset('八重神子.pmx')}
fs.writeFileSync('../../八重神子-螺旋手里剑.html',fs.readFileSync('stage.html','utf8').replace('/*APP*/',()=> 'const source='+JSON.stringify(input)+';'+code))
