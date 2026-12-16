const {chromium}=require('playwright-core')
;(async()=>{
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
let page=await browser.newPage({viewport:{width:1088,height:612}})
page.on('pageerror',e=>console.error(e));page.on('console',m=>console.log(m.text().slice(0,800)))
await page.goto('file://'+__dirname+'/../螺旋手里剑.html')
await page.waitForSelector('#wait',{state:'detached'})
for(const n of [2350,3820,4580,900,2840]){
 if(n===2840)await page.click('#night')
 await page.locator('input').evaluate((el,n)=>{el.value=n;el.dispatchEvent(new Event('input'))},n)
 await page.screenshot({path:'/tmp/wind'+n+'.jpg',quality:92})
}
}finally{await browser.close()}
})()
