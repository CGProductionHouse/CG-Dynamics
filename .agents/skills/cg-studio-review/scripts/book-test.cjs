// Optional browser test. Use a generated book, the first original, a distinct local test proof and a NEW scratch folder.
const [lib,exe,book,original,proof,out]=process.argv.slice(2)
const {chromium}=require(require('node:path').resolve(lib))
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const digest=f=>require('node:crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex')
fs.mkdirSync(out)
async function run(){
 const b=await chromium.launch({executablePath:exe,headless:true,args:['--disable-gpu']})
 try {
  const p=await b.newPage({viewport:{width:1430,height:930}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('unexpected network')})
  p.setDefaultTimeout(8000)
  await p.goto(require('node:url').pathToFileURL(path.resolve(book)).href)
  const el=id=>p.locator('#'+id)
  const shot=n=>p.screenshot({path:path.join(out,n+'.png'),fullPage:true})
  const usable=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  const cards=await p.evaluate(()=>JSON.parse(document.getElementById('book').textContent).cards.map(c=>({title:c.title,hash:c.sha256,w:c.width,h:c.height,num:c.pins.length})))
  assert.equal(cards[0].hash,digest(original))
  let points=0
  for(let [i,c] of cards.entries()){
   await p.evaluate(()=>document.getElementById('art').decode())
   assert.equal(await el('name').textContent(),c.title)
   assert.deepEqual(await el('art').evaluate(i=>[i.naturalWidth,i.naturalHeight]),[c.w,c.h])
   await usable()
   if(i===0)await shot('first')
   if(i===cards.length-1)await shot('last')
   for(let j=0;j<c.num;j++){
    const pin=p.locator('.pin').nth(j)
    await pin.click()
    assert.equal(await p.locator('.step').nth(j).getAttribute('aria-pressed'),'true')
    points++
   }
   await el('next').click()
  }
  await el('toggle').click();assert.ok(!await p.locator('.pin').first().isVisible());await el('toggle').click()
  await el('upload').setInputFiles(original)
  await p.getByText(/already a reference/).waitFor()
  await el('upload').setInputFiles(proof)
  await el('student').waitFor()
  await shot('compare')
  await el('flash').click()
  assert.ok(!await el('reference').isVisible()&&await el('candidate').isVisible())
  await el('reveal').waitFor({timeout:5500})
  assert.ok(!await el('candidate').isVisible())
  await el('recall').fill('First read recorded.')
  await el('reveal').click()
  await el('next').click()
  assert.equal(await el('compareName').textContent(),cards[0].title)
  await el('hinge').fill('Test detail');await el('change').fill('Preserve the detail.')
  const [d]=await Promise.all([p.waitForEvent('download'),el('save').click()])
  const target=path.join(out,'check.json');await d.saveAs(target)
  const json=JSON.parse(fs.readFileSync(target))
  assert.equal(json.file.sha256,digest(proof));assert.equal(json.reference.sha256,digest(original))
  assert.equal(json.notes.hinge,'Test detail');assert.equal(json.approval,'not assessed')
  await p.setViewportSize({width:390,height:844});await usable()
  await el('study').click();await shot('phone')
  for(let c of cards){await usable();await el('next').click()}
  await p.setViewportSize({width:320,height:700})
  await usable()
  assert.deepEqual(errors,[])
  console.log(cards.length,'originals,',points,'points, timed recall, digest pair, reference refusal, mobile reflow, no network: PASS')
 }finally{await b.close()}
}
run().catch(err=>{console.error(err);process.exitCode=1})
