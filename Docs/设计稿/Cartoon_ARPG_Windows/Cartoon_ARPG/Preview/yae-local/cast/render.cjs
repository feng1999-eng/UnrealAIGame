const {chromium}=require('playwright-core')
const {pathToFileURL}=require('node:url')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
process.chdir(__dirname)
;(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
 const fps=30
 try{
 const page=await b.newPage({viewport:{width:1280,height:720},offline:true})
 page.on('pageerror',e=>console.error(e.message))
 await page.goto(pathToFileURL(__dirname+'/../../八重神子-螺旋手里剑.html').href+'?t=0')
 await page.waitForSelector('#wait',{state:'detached',timeout:8000})
 await page.addStyleTag({content:'header,nav,footer{display:none!important}'})
 const ff=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-framerate',String(fps),'-i','pipe:0','-i','../../wind-fx/wind.wav','-pix_fmt','yuv420p','-c:v','libx264','-crf','16','-preset','fast','-c:a','aac','-b:a','192k','-movflags','+faststart','../../八重神子-螺旋手里剑.mp4'],{stdio:['pipe','ignore','inherit']})
 const exit=once(ff,'close')
 for(let f=0;f<7*fps;f++){
  await page.evaluate(ms=>{const e=document.querySelector('#seek');e.value=ms;e.dispatchEvent(new Event('input'));return new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))},Math.round(1000*f/fps))
  const jpg=await page.screenshot({type:'jpeg',quality:97})
  if(!ff.stdin.write(jpg))await once(ff.stdin,'drain')
  if(f%30===0)console.log(f)
 }
 ff.stdin.end()
 if((await exit)[0]!==0)throw Error('Video encoding failed')
 }finally{await b.close()}
})()
