const {chromium}=require('playwright-core');
(async()=>{
let b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
let page=await b.newPage({viewport:{width:1100,height:700}})
page.on('pageerror',console.error);page.on('console',m=>console.log(m.text().slice(0,120)))
await page.goto('file://'+process.cwd()+'/雷瞬.html')
await page.waitForTimeout(1300)
await page.screenshot({path:'/tmp/arena1.jpg'})
await page.mouse.move(900,365);await page.keyboard.press('q');await page.waitForTimeout(220);await page.keyboard.press('e');await page.waitForTimeout(160);await page.screenshot({path:'/tmp/arena2.jpg'})
await page.keyboard.press('p');await page.keyboard.press('r')
}finally{await b.close()}
})()
