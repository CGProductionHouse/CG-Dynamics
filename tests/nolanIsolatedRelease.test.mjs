import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
// The November isolation candidate has since been released and other authorised
// changes landed. Pin the actual pre-combination Calendar source, not November.
const baseline='5e5893db96f4e85a9edc5d21ae941150f65c72dc'
test('combined workbook preserves current held features, mobile fixes and dependencies',()=>{
 for(const path of ['src/lib/reportStats.ts','src/lib/db/clientBrand.ts','src/pages/admin/VideoPipelineTab.tsx','src/lib/monthlyStrategySeed.ts','src/components/client/ClientPortalShell.tsx','src/pages/Login.tsx','src/lib/clientOpeningViewport.ts','package.json','package-lock.json']){
  assert.equal(readFileSync(path,'utf8').replace(/\r\n/g,'\n'),execFileSync('git',['show',baseline+':'+path],{encoding:'utf8'}).replace(/\r\n/g,'\n'),path)
 }
 assert.equal(existsSync('src/components/content/ClientBrandPanel.tsx'),true,'Preserve the existing reviewed client brand interface')
 const hosting=JSON.parse(readFileSync('vercel.json','utf8'))
 assert.equal(hosting.git.deploymentEnabled,false)
 assert.match(hosting.functions['api/guideline-preview.js'].includeFiles,/public\/client-preview-logos/,'Retain already-serving preview asset closure')
})
test('read-only release cannot activate decision writes or save website reports',()=>{
 const needs=readFileSync('src/pages/admin/NolanNeedsYou.tsx','utf8')
 assert.match(needs,/Needs You is not activated/)
 assert.doesNotMatch(needs,/useEffect|supabase|createNativeDecision|closeNativeDecision|fetch\(/)
 assert.equal(existsSync('src/lib/nolanDecisionApi.ts'),false)
 assert.match(readFileSync('src/pages/admin/NolanWebsiteConnections.tsx','utf8'),/canSave=\{false\}/)
})
