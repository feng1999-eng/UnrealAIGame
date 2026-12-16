const {pathToFileURL}=require('node:url')
const {chromium}=require('playwright-core'),{spawn}=require('child_process'),{once}=require('events')
async function record(browser,transparent){
 const page=await browser.newPage({viewport:transparent?{width:1024,height:1024}:{width:1920,height:1080}})
 await page.goto(pathToFileURL(__dirname+'/../螺旋手里剑-纯特效.html').href+(transparent?'?square':''))
 await page.waitForSelector('#wait',{state:'detached'})
 const out=transparent?['-c:v','prores_ks','-profile:v','4','-alpha_bits','16','-pix_fmt','yuva444p10le','-vendor','apl0',__dirname+'/../风刃-定点透明.mov']:
 ['-i',__dirname+'/wind.wav','-c:a','aac','-b:a','192k','-af','volume=0.73','-pix_fmt','yuv420p','-vcodec','libx264','-crf','16','-preset','fast','-movflags','faststart',__dirname+'/../螺旋手里剑-纯特效.mp4']
 const ff=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-vcodec',transparent?'png':'mjpeg','-r','60','-i','-',...out],{stdio:['pipe','inherit','inherit']})
 try{
 for(let i=0;i<420;i++){
  const url=await page.evaluate(([i,transparent])=>{
   let slider=document.querySelector('input')
   slider.value=i*1000/60;slider.dispatchEvent(new Event('input'))
   const canvas=document.querySelector('canvas')
   if(transparent)return canvas.toDataURL('image/png')
   const art=window.composite??=document.createElement('canvas')
   if(art.width!==canvas.width){art.width=canvas.width;art.height=canvas.height}
   const ctx=art.getContext('2d');ctx.fillStyle='#070e1b';ctx.fillRect(0,0,art.width,art.height);ctx.drawImage(canvas,0,0)
   return art.toDataURL('image/jpeg',.97)
  },[i,transparent])
  const data=Buffer.from(url.split(',')[1],'base64')
  if(i===132)require('fs').writeFileSync(__dirname+'/../风刃-纯特效.'+(transparent?'png':'jpg'),data)
  if(!ff.stdin.write(data))await once(ff.stdin,'drain')
 }
 }finally{ff.stdin.end()}
 const [code]=await once(ff,'exit');if(code)throw Error('encoder exit '+code)
 console.log('exported',out.at(-1));await page.close()
}
;(async()=>{
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{await Promise.all([record(browser,false),record(browser,true)])}finally{await browser.close()}
})()
