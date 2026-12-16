const {chromium}=require('playwright-core'),assert=require('assert'),fs=require('fs')
;(async()=>{
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const page=await b.newPage({viewport:{width:1200,height:850}})
 page.on('pageerror',e=>console.error(e))
 await page.goto('file://'+__dirname+'/../角色01-日漫立绘.html')
 await page.waitForSelector('#wait',{state:'detached',timeout:6000})
 for(const view of ['full','face','stage','compare']){
  await page.click('[data-view='+view+']')
  await page.screenshot({path:'/tmp/drawn-'+view+'.jpg',quality:94})
 }
 await page.click('#checker');await page.click('#plus')
 assert.equal(await page.innerText('#reset'),'122%')
 await page.click('#reset');assert.equal(await page.innerText('#reset'),'100%')
 const wait=page.waitForEvent('download');await page.click('a')
 const download=await wait
 assert(fs.readFileSync(await download.path()).equals(fs.readFileSync(__dirname+'/角色01-立绘.png')))
 console.log('download matches transparent PNG')
}finally{await b.close()}
})()
