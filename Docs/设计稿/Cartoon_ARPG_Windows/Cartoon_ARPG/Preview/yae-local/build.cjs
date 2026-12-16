const fs=require('node:fs'),path=require('node:path')
process.chdir(__dirname)
const download=path.join(require('os').homedir(),'Downloads')
const base=process.argv[2]||path.join(download,fs.readdirSync(download).find(x=>x.includes('模之屋【八重神子】'))||'')
const asset=n=>fs.readFileSync(path.join(base,n)).toString('base64')
const textures={}
for(const name of fs.readdirSync(path.join(base,'tex'))){
 if(['髪.png','体.png','肌.png','颜.png'].includes(name))textures['tex/'+name]='data:image/png;base64,'+asset('tex/'+name)
}
const code=require('esbuild').buildSync({entryPoints:['view.js'],bundle:true,write:false,minify:true}).outputFiles[0].text
const input={textures,pmx:asset('八重神子.pmx')}
fs.writeFileSync('../八重神子-本地预览.html',fs.readFileSync('shell.html','utf8').replace('/*APP*/',()=> 'const source='+JSON.stringify(input)+';'+code))
