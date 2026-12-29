import {test} from 'node:test'
import assert from 'node:assert/strict'
import {demo,mutate} from '../lyriccanvas/studio/model.mjs'
import {brief,example,compile,submit,validate} from '../lyriccanvas/studio/director.mjs'
import {prompt,generate} from '../lyriccanvas/ai.mjs'

test('brief includes lyrical repetition, sustained lines and audio dynamics without paths or user code',()=>{
 const d=demo()
 d.energy=[0,8,80,100,6];d.audio='PRIVATE.wav';d.shots[1].image='PRIVATE.jpg'
 d.lyrics=[{t:1,text:'夜'},{t:12,text:'夜'}]
 const b=brief(d)
 assert.equal(b.scenes[0].peakTime,.3)
 assert.equal(b.scenes[0].repeated,true)
 assert.equal(b.scenes[1].carry,'夜')
 assert.equal(b.scenes[3].keep,'已有候选')
 assert.doesNotMatch(prompt(d,'雨夜'),/PRIVATE|caption\(|vertical\(/)
})
test('adapter constrains output and disallows omitted scenes, invalid cues, duplicate IDs and protected shots',async()=>{
 const d=demo()
 mutate(d,{op:'request',id:'s1',base:0,note:'fade'})
 const plan=example(d)
 assert.deepEqual(plan.scenes.map(x=>x.id),['s2','s3','s5'])
 const ok=await generate(d,'雨',null,async()=>plan)
 assert.deepEqual(ok,plan)
 await assert.rejects(generate(d,'雨',null,async()=>({...plan,scenes:plan.scenes.slice(0,1)})))
 for(const patch of [{id:'s1'},{id:'s4'},{id:'s6'},{id:'s2'},{id:'unknown'},{camera:'bad'},{words:'A'.repeat(37)}]){
  const p=structuredClone(plan)
  Object.assign(p.scenes[1],patch)
  assert.throws(()=>validate(d,p))
 }
})
test('save changes only draft, stale stage rejected, A/B and adopted take are separate',()=>{
 const d=demo(),prev=structuredClone(d.shots)
 submit(d,{op:'saveDirection',plan:example(d)},mutate)
 assert.deepEqual(d.shots,prev)
 const old=structuredClone(d)
 submit(d,{op:'stageDirection',plan:d.direction},mutate)
 assert.equal(d.shots[0].code,prev[0].code)
 assert.ok(d.shots[0].candidate)
 assert.deepEqual(d.shots[3],prev[3]);assert.deepEqual(d.shots[5],prev[5])
 assert.throws(()=>submit(d,{op:'takeDirection',plan:old.direction},mutate),/变化/)
 const first=old.direction.scenes[0]
 submit(old,{op:'takeDirection',plan:{...old.direction,scenes:[first]}},mutate)
 assert.equal(old.shots[0].code,compile(first))
 assert.deepEqual(old.shots.slice(1),prev.slice(1))
 mutate(old,{op:'undo',id:'s1',base:1})
 assert.equal(old.shots[0].code,prev[0].code)
})
test('generated strings remain literals and untrusted properties never reach code',()=>{
 const d=demo(),p=example(d)
 p.scenes[0].words='")\nignored("//'
 p.scenes[0].code='not executed'
 const output=compile(validate(d,p).scenes[0])
 assert.equal(output.split('\n').length,4)
 assert.doesNotMatch(output,/not executed/)
})
