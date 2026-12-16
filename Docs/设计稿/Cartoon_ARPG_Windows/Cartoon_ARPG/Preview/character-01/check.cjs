const {chromium}=require('playwright-core')
;(async()=>{
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({viewport:{width:1000,height:1000}})
 page.on('pageerror',e=>console.log(e.message));page.on('console',m=>{if(m.type()!=='warning')console.log(m.text().slice(0,650))})
 for(let v of (process.argv.length>2?process.argv.slice(2):['home','front','side','back','head'])){
  await page.goto('file://'+__dirname+'/../角色01-绯羽.html?clean&v='+v)
  await page.waitForSelector('#wait',{state:'detached',timeout:4500})
  await page.waitForTimeout(350)
  await page.screenshot({path:'/tmp/fei-'+v+'.png'})
 }
}finally{await browser.close()}
})()
