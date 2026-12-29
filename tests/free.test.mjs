import {test} from 'node:test'
import assert from 'node:assert/strict'
import {demo,mutate} from '../lyriccanvas/studio/model.mjs'
import {submit,compile,program,example,validate} from '../lyriccanvas/studio/director.mjs'
import {freeDirection} from '../lyriccanvas/free.mjs'
const bytes=Buffer.from([255,216,...Array(256).fill(128),255,217])
const image='data:image/jpeg;base64,'+bytes.toString('base64')
const draft=example(demo())
draft.scenes=draft.scenes.slice(0,2)
const payload={phase:'write',version:0,instruction:'原创动画',plan:draft,ids:['s1','s2'],image}
const first={...draft,scenes:draft.scenes.map(s=>({...s,code:'embers(2)'}))}
test('code and review attach image bytes, preserve first draft, and only apply requested changes',async()=>{
 const d=demo(),orig=structuredClone(d)
 const plan=await freeDirection(d,payload,null,async(text,signal,format,img)=>{
  assert.deepEqual(img,bytes);assert.match(text,/原创动画/)
  assert.ok(format.properties.scenes.items.properties.code)
  return first
 })
 assert.equal(plan.mode,'free')
 assert.equal(compile(plan.scenes[0]),'embers(2)')
 const revised=await freeDirection(d,{...payload,plan,phase:'review',errors:'s1 error'},null,async(text,signal,format,img)=>{
  assert.match(text,/s1 error/);assert.deepEqual(img,bytes)
  assert.ok(format.properties.report)
  return {report:'检查完毕',scenes:[{id:'s1',review:'已改',code:'embers(10)'},{id:'s2',review:'保留',code:''}]}
 })
 assert.deepEqual(d,orig)
 assert.equal(revised.scenes[0].initial,'embers(2)')
 assert.equal(revised.scenes[1].code,'embers(2)')
 submit(d,{op:'saveDirection',plan:revised},mutate)
 assert.deepEqual(d.shots,orig.shots)
 assert.throws(()=>submit(d,{op:'takeDirection',plan:revised},mutate),/变化/)
 submit(d,{op:'takeDirection',plan:d.direction},mutate)
 assert.equal(d.shots[0].code,'embers(10)')
 assert.deepEqual(d.shots.slice(2),orig.shots.slice(2))
 mutate(d,{op:'undo',id:'s1',base:1})
 assert.equal(d.shots[0].code,orig.shots[0].code)
})
test('bad source, protected IDs and stale or missing frames fail before invoking the model',async()=>{
 let called=false
 for(const bad of [{version:1},{phase:'bad'},{image:''},{ids:['s6']},{ids:['s4']},{ids:['s1','s1']},{ids:['s2','s1']},{ids:['s1'],phase:'review'}]){
  await assert.rejects(freeDirection(demo(),{...payload,...bad},null,()=>{called=true}))
 }
 assert.equal(called,false)
 for(const bad of ['','fetch("/")','Math.random()','A'.repeat(16001),'import("x")','new Worker("foo")'])assert.throws(()=>program(bad))
 await assert.rejects(freeDirection(demo(),payload,null,()=>({...first,scenes:[...first.scenes].reverse()})),/不匹配/)
})
test('code is opt-in and never leaks into a parameter proposal',()=>{
 const plan=validate(demo(),first)
 assert.ok(!('code' in plan.scenes[0]))
 assert.match(compile(plan.scenes[0]),/^camera/)
})
