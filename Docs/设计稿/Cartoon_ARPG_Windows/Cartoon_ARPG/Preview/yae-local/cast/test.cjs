const {chromium}=require('playwright-core')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
 try{
 const page=await b.newPage({viewport:{width:1000,height:690},offline:true})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
 page.on('console',m=>{if(m.type()==='error'){console.log(m.text().slice(0,600));errors.push(m.text())}})
 await page.goto(pathToFileURL(__dirname+'/../../八重神子-螺旋手里剑.html').href+'?t=0')
 await page.waitForSelector('#wait',{state:'detached',timeout:8000})
 for(const k of process.argv.slice(2)){
 if(k==='top'||k==='show'||k==='free'){await page.click('[data-mode="'+k+'"]');continue}
 if(k==='fx'){await page.click('#effect');continue}
 await page.locator('#seek').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input'))},Number(k)*1000)
 await page.waitForFunction(t=>document.querySelector('#stamp').textContent===Number(t).toFixed(2)+' s',k)
 await page.screenshot({path:'/tmp/cast-'+k+'.jpg',quality:95})
 }
 await page.click('[data-at="3.5"]')
 await page.keyboard.press('ArrowRight')
 await page.waitForFunction(()=>document.querySelector('#stamp').textContent==='3.52 s')
 await page.selectOption('#speed','.5')
 await page.click('#sound');await page.click('#restart')
 await page.waitForFunction(()=>parseFloat(document.querySelector('#stamp').textContent)>.15&&parseFloat(document.querySelector('#stamp').textContent)<2)
 await page.click('#play')
 assert.deepEqual(errors,[])
 console.log('Passed')
 }finally{await b.close()}
})()
