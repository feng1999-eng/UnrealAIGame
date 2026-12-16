const {chromium}=require('playwright-core'),{spawn}=require('child_process'),{once}=require('events')
;(async()=>{
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
const page=await browser.newPage({viewport:{width:1920,height:1080}})
await page.goto('file://'+__dirname+'/../螺旋手里剑-v2.html')
await page.waitForSelector('#wait',{state:'detached'})
const ff=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-vcodec','mjpeg','-r','60','-i','-','-i',__dirname+'/wind.wav','-c:a','aac','-b:a','192k','-af','volume=0.73','-pix_fmt','yuv420p','-vcodec','libx264','-crf','16','-preset','fast','-movflags','faststart',__dirname+'/../螺旋手里剑-v2.mp4'],{stdio:['pipe','inherit','inherit']})
for(let i=0;i<420;i++){
 const url=await page.evaluate(i=>{
 let slider=document.querySelector('input')
 slider.value=i*1000/60;slider.dispatchEvent(new Event('input'))
 return document.querySelector('canvas').toDataURL('image/jpeg',.96)
 },i)
 const data=Buffer.from(url.split(',')[1],'base64')
 if(i===132)require('fs').writeFileSync(__dirname+'/../风刃-v2.jpg',data)
 if(!ff.stdin.write(data))await once(ff.stdin,'drain')
}
ff.stdin.end()
console.log(await once(ff,'exit'))
}finally{await browser.close()}
})()
