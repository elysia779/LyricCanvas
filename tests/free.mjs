import {chromium} from 'playwright-core'
import {resolve,join} from 'node:path'
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync,copyFileSync} from 'node:fs'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {demo} from '../lyriccanvas/studio/model.mjs'
import {example} from '../lyriccanvas/studio/director.mjs'

const live=process.argv.includes('--live-codex')
const cli=resolve(process.env.LC_CLI||'lyriccanvas/cli.mjs')
const root=resolve(live?'outputs':'.tmp')
mkdirSync(root,{recursive:true})
const cwd=mkdtempSync(join(root,'free-'))
console.log(cwd,live?'LIVE':'mock')
const folder=join(cwd,'.lyriccanvas')
mkdirSync(folder)
const save=(name,data)=>writeFileSync(join(cwd,name),JSON.stringify(data,null,2))
const state=()=>JSON.parse(readFileSync(join(folder,'project.json')))
const d=demo()
for(const s of d.shots)Object.assign(s,{locked:false,pending:false,note:'',candidate:null})
save('.lyriccanvas/project.json',d)
const plan=process.env.LC_PLAN?JSON.parse(readFileSync(process.env.LC_PLAN)):example(d)
save('plan.json',{...plan,version:d.version})
execFileSync(process.execPath,[cli,'direct','plan.json'],{cwd,windowsHide:true})
const proc=spawn(process.execPath,[cli,'open'],{cwd,windowsHide:true})
let browser
try{
 const url=(await once(proc.stdout,'data'))[0].toString().trim()
 browser=await chromium.launch({channel:'chrome',headless:true})
 const page=await browser.newPage({viewport:{width:1560,height:990}})
 const errors=[],responses=[],requests=[],start=Date.now()
 const log=s=>console.log(Math.round((Date.now()-start)/1000)+'s',s)
 page.on('pageerror',e=>{errors.push(e);log(e.message)})
 page.on('dialog',dlg=>dlg.accept())
 page.on('request',req=>{
  if(req.url()!==url+'/free')return
  const data=req.postDataJSON()
  requests.push(data.phase)
  log(data.phase+' '+data.ids.join(' ')+' '+(data.errors||''))
  writeFileSync(join(cwd,data.phase+'.jpg'),Buffer.from(data.image.split(',')[1],'base64'))
 })
 page.on('response',async res=>{
  if(res.url()!==url+'/free')return
  const result=await res.json()
  responses.push(result)
  save(responses.length===1?'initial.json':'reviewed.json',result)
  log([res.status(),result.error||result.report||result.title,result.scenes?.map(s=>s.code.length)])
 })
 if(!live)await page.route('**/free',async route=>{
  const req=route.request().postDataJSON()
  const data={...req.plan,mode:'free',report:req.phase==='review'?'已检查':'',scenes:req.plan.scenes.map(s=>({...s,
    initial:'embers(5)',code:req.phase==='review'?'embers(12)':'embers(5)',review:'测试'}))}
  await route.fulfill({json:data})
 })
 page.setDefaultTimeout(15000)
 await page.goto(url+'/#free')
 const click=id=>page.locator('#'+id).click()
 await page.waitForSelector('#bFree.active')
 assert.equal(await page.locator('.bRow input:checked').count(),6)
 await page.fill('#bIdea','遵循本稿的叙事、六个镜头和文字，保持原插画。仔细处理跨镜的字位与起始状态、光标的动作和片尾反光，文字在背景上必须清晰。使用独立绘制代码。')
 await click('bGenerate')
 await page.waitForFunction(()=>document.getElementById('bGenerate').textContent.includes('取消')||document.getElementById('bMessage').classList.contains('error'))
 await page.waitForFunction(()=>!document.getElementById('bGenerate').textContent.includes('取消'),null,{timeout:live?1260000:15000})
 const msg=await page.textContent('#bMessage')
 log(msg)
 assert.equal(await page.textContent('#bBadge'),'已审片',msg)
 assert.deepEqual(requests,['write','review'])
 await page.locator('.bRow button').nth(3).click()
 await page.waitForTimeout(500)
 await page.screenshot({path:join(cwd,'workbench.png')})
 await click('bFirst')
 assert.equal(await page.inputValue('#bSourceEdit'),responses[0].scenes[3].code)
 assert.equal(await page.isDisabled('#bTake'),true)
 await click('bFinal')
 assert.equal(await page.inputValue('#bSourceEdit'),responses[1].scenes[3].code)
 if(!live){
  await page.fill('#bSourceEdit','rect(0,0,W,H,ink)')
  assert.equal(await page.isDisabled('#bTake'),true)
  await page.click('.codeHeader button:last-child')
  await page.waitForFunction(()=>document.getElementById('bMessage').textContent.includes('试绘，'))
  await page.setViewportSize({width:510,height:820})
  await page.screenshot({path:join(cwd,'narrow.png')})
  assert.ok(await page.locator('#board').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  await page.setViewportSize({width:1560,height:990})
 }
 await click('bSave');await page.waitForSelector('#board',{state:'hidden'})
 assert.deepEqual(state().shots,d.shots)
 assert.equal(state().direction.mode,'free')
 await click('direct');await page.waitForSelector('#bProof:visible')
 if(!live)assert.equal(state().direction.scenes[3].code,'rect(0,0,W,H,ink)')
 await click(live?'bTake':'bStage');await page.waitForSelector('#board',{state:'hidden'})
 if(live){
  assert.ok(state().shots.every((s,i)=>s.code===responses[1].scenes[i].code))
  await click('export');await click('start')
  await page.waitForSelector('#modal a',{timeout:200000})
  copyFileSync(join(folder,'exports',await page.textContent('#modal a')),join(cwd,'reviewed.mp4'))
 }else assert.equal(state().shots[3].candidate.code,'rect(0,0,W,H,ink)')
 assert.equal(errors.length,0)
 log('FREE OK')
}finally{await browser?.close();proc.kill()}
