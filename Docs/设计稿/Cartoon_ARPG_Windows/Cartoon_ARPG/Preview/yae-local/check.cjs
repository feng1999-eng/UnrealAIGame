const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
;(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
 try{
  const page=await b.newPage({viewport:{width:1170,height:880},offline:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,500))})
  await page.goto(pathToFileURL(__dirname+'/../八重神子-本地预览.html').href)
  await page.waitForSelector('#wait',{state:'detached',timeout:8000})
  const on=sel=>page.locator(sel).evaluate(e=>e.classList.contains('on'))
  for(const n of process.argv.slice(2)){
   if(n==='smile')await page.selectOption('select','1')
   else if(n==='bind'){
    await page.click('#bind')
    assert.equal(await on('#idle'),false)
    assert.equal(await page.inputValue('select'),'0')
   }else await page.click('[data-cam="'+n+'"]')
   await page.waitForTimeout(340)
   await page.screenshot({path:'/tmp/yae-'+n+'.jpg',quality:96})
  }
  if(await on('#bind')){
   await page.click('[data-cam="side"]')
   assert(await on('#bind'))
   await page.click('#bind')
   assert(await on('#idle'))
  }
  await page.click('#idle')
  assert.equal(await on('#idle'),false)
  await page.click('#spin')
  assert(await on('#spin'))
  await page.dblclick('canvas',{position:{x:500,y:400}})
  assert.equal(await on('#spin'),false)
  assert(await on('[data-cam="home"]'))
  assert.deepEqual(errors,[])
  console.log('Offline Chrome: preview, controls and console OK')
 }finally{await b.close()}
})()
