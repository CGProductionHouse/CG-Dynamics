// node review-test.cjs path/to/playwright-core path/to/chrome first.jpg second.jpg video.mp4 scratch-folder
// Inputs must be local test copies. Writes review JSON and screenshots to a NEW folder.
const assert=require('node:assert/strict')
const path=require('node:path')
const fs=require('node:fs')
const {pathToFileURL}=require('node:url')
const {spawnSync}=require('node:child_process')
const [lib,exe,first,second,movie,out]=process.argv.slice(2)
const {chromium}=require(path.resolve(lib))
const digest=f=>require('node:crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex')
fs.mkdirSync(out)
async function main(){
 const b=await chromium.launch({executablePath:exe,headless:true,args:['--disable-gpu']})
 try{
 const page=await b.newPage({viewport:{width:1450,height:900}})
 const faults=[]
 page.on('pageerror',e=>faults.push(e.message))
 page.on('request',r=>{if(/^https?:/.test(r.url()))faults.push('network request')})
 page.setDefaultTimeout(15000)
 const at=id=>page.locator('#'+id)
 const ctx=async(rev,media,client='internal-test')=>{
  await page.goto(pathToFileURL(path.resolve(__dirname,'../review.html')).href+'?rev='+rev+client)
  await at('client').fill(client);await at('job').fill('page-4');await at('rev').fill(rev)
  await at('file').setInputFiles(media);await page.getByText(new RegExp(digest(media).slice(0,12))).first().waitFor()
 }
 const add=async t=>{await at('note').fill(t);await at('add').click()}
 const save=async name=>{let d=page.waitForEvent('download');await at('save').click();let dest=path.join(out,name+'.json');await (await d).saveAs(dest);return dest}
 const check=(j,f,rev,more,code,match)=>{
  let r=spawnSync(process.env.PYTHON||'python',[path.join(__dirname,'check.py'),j,f,'--client','internal-test','--job','page-4','--revision',rev,...more],{encoding:'utf8'})
  assert.equal(r.status,code,r.stdout+r.stderr);assert.match(r.stdout,match)
 }
 await ctx('A',first)
 await at('ref').setInputFiles(second);await at('benchmark').locator('img').waitFor()
 await at('size').selectOption('phone')
 await at('frame').locator('img').click({position:{x:60,y:65}})
 await add('Check the subject against the latest direction before another export.')
 await page.screenshot({path:path.join(out,'wide.png'),fullPage:true})
 const open=await save('open')
 check(open,first,'A',['--first'],1,/needs evidence/)
 page.once('dialog',d=>d.accept('Checked on this test file only. No approval.'))
 await page.getByText('Record check').click()
 const j=await save('pinned')
 let note=JSON.parse(fs.readFileSync(j)).notes[0]
 assert.ok(note.point[0]>0&&note.point[1]>0)
 check(j,first,'A',['--first','--comparison',second],0,/EVIDENCE CONSISTENT/)
 check(j,second,'A',['--first'],1,/bytes differ/)
 check(j,first,'A',['--first','--comparison',first],1,/comparison file changed/)
 const renamed=path.join(out,'renamed.jpg');fs.copyFileSync(first,renamed)
 check(j,renamed,'A',['--first','--rejected',first],1,/exact copy/)
 await ctx('B',second,'wrong-client')
 await at('load').setInputFiles(j);await page.getByText(/Client or job mismatch/).waitFor()
 await at('client').fill('internal-test');await at('load').setInputFiles(j)
 await page.getByText(/Every note needs/).waitFor();assert.equal(await at('count').textContent(),'1 open')
 const moved=await save('carried')
 check(moved,second,'B',['--previous',j],1,/needs evidence/)
 const d=JSON.parse(fs.readFileSync(moved));d.notes[0].text='silently rewritten';let bad=path.join(out,'lost.json')
 fs.writeFileSync(bad,JSON.stringify(d));check(bad,second,'B',['--previous',j],1,/removed or edited/)
 await page.setViewportSize({width:390,height:844})
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 await page.screenshot({path:path.join(out,'mobile.png'),fullPage:true})
 await ctx('C',movie)
 await page.evaluate(()=>{document.querySelector('video').currentTime=252.125})
 await page.waitForFunction(()=>!document.querySelector('video').seeking)
 await add('Listen through the transition and check the rotation.')
 const timed=await save('timed')
 assert.ok(Math.abs(JSON.parse(fs.readFileSync(timed)).notes[0].seconds-252.125)<.05)
 await page.evaluate(()=>{document.querySelector('video').currentTime=0})
 await page.locator('.item button').first().click()
 assert.ok(Math.abs(await page.evaluate(()=>document.querySelector('video').currentTime)-252.125)<.05)
 assert.deepEqual(faults,[])
 console.log('PASS: poster pin, comparison, hash, negative controls, carryover, mobile width, video seek, no page network requests')
 }finally{await b.close()}
}
main().catch(err=>{console.error(err);process.exitCode=1})
