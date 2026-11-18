import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
const live='89b2083077f35aebd93c5a897377911d432b260f'
test('isolated workbook preserves held features, mobile fixes and hosting configuration byte-for-byte',()=>{
 for(const path of ['src/lib/reportStats.ts','src/lib/db/clientBrand.ts','src/pages/admin/VideoPipelineTab.tsx','src/lib/monthlyStrategySeed.ts','src/components/client/ClientPortalShell.tsx','src/pages/Login.tsx','src/lib/clientOpeningViewport.ts','vercel.json','package.json','package-lock.json']){
  assert.equal(readFileSync(path,'utf8'),execFileSync('git',['show',live+':'+path],{encoding:'utf8'}),path)
 }
 assert.equal(existsSync('src/components/content/ClientBrandPanel.tsx'),false)
})
test('read-only release cannot activate decision writes or save website reports',()=>{
 const needs=readFileSync('src/pages/admin/NolanNeedsYou.tsx','utf8')
 assert.match(needs,/Needs You is not activated/)
 assert.doesNotMatch(needs,/useEffect|supabase|createNativeDecision|closeNativeDecision|fetch\(/)
 assert.equal(existsSync('src/lib/nolanDecisionApi.ts'),false)
 assert.match(readFileSync('src/pages/admin/NolanWebsiteConnections.tsx','utf8'),/canSave=\{false\}/)
})
