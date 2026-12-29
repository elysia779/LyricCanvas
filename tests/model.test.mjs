import { test } from 'node:test'
import assert from 'node:assert/strict'
import { demo, mutate, at, parseLrc, replaceMedia,proposeBatch } from '../lyriccanvas/studio/model.mjs'
import {analyze,plan,energyAt} from '../lyriccanvas/studio/rhythm.mjs'
test('half-open scene timing including non-lyric intro and last frame',()=>{
 const d=demo();assert.equal(at(d,12.999).id,'s3');assert.equal(at(d,13).id,'s4');assert.equal(at(d,30).id,'s6')
})
test('apply, edit elsewhere, undo locally, reject stale proposal',()=>{
 const d=demo(),s=d.shots[3],raw=s.code
 const call=(op,extras={})=>mutate(d,{op,id:s.id,base:s.rev,...extras})
 call('propose',{code:'draw()'});assert.equal(s.code,raw)
 call('accept');assert.equal(s.code,'draw()')
 mutate(d,{op:'edit',id:'s1',base:0,code:'other()'})
 call('undo');assert.equal(s.code,raw);assert.equal(d.shots[0].code,'other()')
 assert.throws(()=>call('propose',{base:0,code:'old()'}))
 call('redo');assert.equal(s.code,'draw()')
 call('lock');assert.throws(()=>call('edit',{code:'locked()'}))
})
test('LRC keeps decimal precision and repeated timestamps',()=>{
 assert.deepEqual(parseLrc('[00:01.20][00:05.007]夜\n[ar:me]').map(x=>x.t),[1.2,5.007])
})
test('global timing changes require unlock, preserve proposals and invalidate stale writers',()=>{
 const d=demo()
 assert.throws(()=>replaceMedia(d,'audio','file.wav',60))
 mutate(d,{op:'lock',id:'s6',base:0})
 replaceMedia(d,'audio','file.wav',60)
 assert.equal(d.shots[3].start,26)
 assert.ok(d.shots[3].candidate)
 assert.throws(()=>mutate(d,{op:'propose',id:'s4',base:0,code:'embers(4)'}))
})
test('measure tempo, phase and level from isolated transients, reject silence',()=>{
 for(const bpm of [68,90,96,110,120,128,135,150,174]){
  const a=new Float32Array(16000)
  for(let t=.18;t<16;t+=60/bpm)a[Math.round(t*1000)]=.8
  const r=analyze(a,1000)
  assert.ok(Math.abs(r.bpm-bpm)<.1,bpm+' measured '+r.bpm)
  assert.ok(Math.abs(r.offset-.18)<.01)
  assert.equal(energyAt(r,.1),1)
 }
 assert.equal(analyze(new Float32Array(60000),1000).bpm,null)
})
test('LRC offset, karaoke cut preference, locking and new shot IDs',()=>{
 const d=demo()
 const options={op:'arrange',version:0,bpm:120,offset:0,beats:8}
 assert.throws(()=>mutate(d,options),/解锁/)
 mutate(d,{op:'unlockAll',version:0})
 replaceMedia(d,'lrc','[offset:100]\n[00:04.35]first\n[00:48.99]end')
 assert.deepEqual(d.lyrics,[{t:4.25,text:'first'}])
 assert.equal(plan(d,120,0,8)[1],4.25)
 assert.throws(()=>mutate(d,options),/变化/)
 mutate(d,{...options,version:d.version})
 assert.equal(d.shots[1].name,'first')
 assert.equal(d.shots[0].start,0)
 assert.ok(d.shots.length>6&&d.shots.every(s=>s.id.startsWith('p')))
 assert.throws(()=>mutate(d,{...options,version:d.version,bpm:0}))
})
test('split and trim protect request, adjacent locks, duration and revisions',()=>{
 const d=demo()
 mutate(d,{op:'request',id:'s1',base:0,note:'fade'})
 mutate(d,{op:'split',version:1,id:'s1',time:2})
 assert.equal(d.shots[0].pending,true)
 assert.equal(d.shots[1].pending,false)
 assert.equal(d.shots[1].code,d.shots[0].code)
 const trim={op:'trim',version:2,id:d.shots[1].id,time:1}
 assert.throws(()=>mutate(d,{...trim,time:3.99}))
 mutate(d,trim);assert.equal(d.shots[1].start,1)
 mutate(d,{op:'lock',id:'s1',base:3})
 assert.throws(()=>mutate(d,{...trim,version:d.version}),/上一镜/)
})
test('atomic candidate batch never partially commits a stale or locked shot',()=>{
 const d=demo(),a={id:'s1',rev:0,code:'embers(3)'},b={...a,id:'s2'}
 for(const second of [a,{...b,rev:9},{...b,id:'s6'}]){
  assert.throws(()=>proposeBatch(d,[a,second]))
  assert.deepEqual(d,demo())
 }
 proposeBatch(d,[a,b])
 assert.equal(d.shots[1].candidate.code,b.code)
 assert.equal(d.shots[0].rev,1)
})
