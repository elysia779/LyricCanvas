// Shared data validation only. Scene programs run exclusively in the browser worker.
export const choices={
 camera:['定镜','推进','拉远','向左横移','向右横移','脉冲推进'],
 type:['留白','竖排','打字','逐字消隐','渐显','字阵'],
 effect:['无','光尘','纸屑','红线','涟漪','信号波'],
 exit:['直切','淡黑','翻页','快门','收束'],
}
export const limits={section:18,mood:24,reason:160,words:36}
export const blocked=s=>s.locked?'已锁定':s.pending?'有待办':s.candidate?'已有候选':''
const stop=(d,i)=>d.shots[i+1]?.start??d.duration
const round=n=>Math.round(n*100)/100
export function brief(d){
 const count=new Map()
 for(const {text} of d.lyrics)if(text)count.set(text,(count.get(text)||0)+1)
 const scenes=d.shots.map((s,i)=>{
  const end=stop(d,i),rows=d.lyrics.filter(l=>l.t>=s.start&&l.t<end&&l.text)
  const active=d.lyrics.findLast(l=>l.t<s.start)
  const a=d.energy?.slice(Math.floor(s.start*10),Math.ceil(end*10))||[]
  const mean=a.length?round(a.reduce((sum,x)=>sum+x,0)/a.length/100):null
  const peak=a.length?Math.max(...a):null
  const repeated=rows.some(l=>count.get(l.text)>1)
  return {id:s.id,start:s.start,end,name:s.name,text:s.text,keep:blocked(s),
   background:s.image?'用户插画':(['侧脸，右侧浅色留白','红月下的城市剪影','手与键盘','黄昏海面'][s.tile]||'浅色纸面'),
   lyrics:rows.map(l=>[round(l.t),l.text]),carry:active&&(!rows.length||rows[0].t>s.start)?active.text:'',
   repeated,mean,peakTime:a.length?round((Math.floor(s.start*10)+a.indexOf(peak))/10):null,
   hint:d.lyrics.length&&!rows.length&&!active?.text?'间奏':repeated?'重复句':mean===null?'':mean>.62?'强段':mean<.22?'弱段':'过渡'}
 })
 return {version:d.version,duration:d.duration,bpm:d.bpm,offset:d.offset??0,tempoSource:d.tempoSource||'default',scenes}
}
function check(ok,msg){if(!ok)throw Error(msg)}
function field(x,n,name,empty=false){
 check(typeof x==='string'&&(empty||x.trim())&&Array.from(x).length<=n,name+' 格式错误或过长')
 return x.trim()
}
export function program(code){
 check(typeof code==='string'&&code.trim()&&code.length<=16000,'镜头代码为空或超过 16000 字符')
 // Reject common non-drawing APIs early. Isolation and timeouts are handled by the worker.
 check(!/\b(?:import|export|require|fetch|eval|Function|WebSocket|XMLHttpRequest|Worker|SharedWorker|importScripts|postMessage|indexedDB|globalThis|navigator|document|window|self|caches|BroadcastChannel|setInterval|setTimeout|requestAnimationFrame|Date|performance|process|prototype|constructor|__proto__)\b|Math\s*\.\s*random\b/.test(code),'请仅使用确定性的画布绘制代码')
 return code.trim()
}
export function validate(d,plan){
 check(plan?.version===d.version,'工程已变化，请重新生成导演稿')
 check(Array.isArray(plan.scenes)&&plan.scenes.length>0&&plan.scenes.length<=d.shots.length,'没有有效分镜')
 const byId=new Map(d.shots.map(s=>[s.id,s])),seen=new Set()
 const scenes=plan.scenes.map(item=>{
  const s=byId.get(item?.id)
  check(s&&!seen.has(s.id),'镜头不存在或重复')
  check(!blocked(s),s.name+' · '+blocked(s))
  seen.add(s.id)
  const row={id:s.id}
  for(const [key,n] of Object.entries(limits))row[key]=field(item[key],n,key,key==='words')
  if(plan.mode==='free'){
   row.code=program(item.code)
   row.initial=program(item.initial??item.code)
   row.review=field(item.review??'',600,'审片意见',true)
   return row
  }
  for(const [key,values] of Object.entries(choices)){
   check(values.includes(item[key]),'无效的导演参数 '+key)
   row[key]=item[key]
  }
  return row
 })
 const extra=plan.mode==='free'?{mode:'free',report:field(plan.report??'',1000,'审片报告',true)}:{}
 return {version:d.version,title:field(plan.title,48,'片名'),concept:field(plan.concept,360,'构思'),scenes,...extra}
}
export function compile(scene){
 if(scene.code!==undefined)return program(scene.code)
 const {camera,effect,type,words,exit}=scene
 const call=(name,...args)=>name+'('+args.map(x=>JSON.stringify(x)).join(', ')+')'
 return [call('camera',camera),call('motif',effect),call('kinetic',type,words),call('transition',exit)].join('\n')
}
export function example(d){
 const cues=[
 ['序章','等待','用远处的月亮与空白建立距离，片名在后半镜浮现。','推进','渐显','光尘','淡黑','未  读'],
 ['主歌','犹豫','文字沿相邻列逆向漂移，红线穿过没有寄出的字句。','定镜','字阵','红线','翻页','字里行间'],
 ['铺垫','试探','贴近键盘，输入框随敲击闪烁，笔画落进下一镜的光圈。','向右横移','打字','涟漪','直切','你还在吗'],
 ['转折','退缩','侧脸停住，右侧竖排字从下往上撤回，留下光标。','推进','逐字消隐','纸屑','收束','未发送'],
 ['高潮','失联','让城市和信号一起起伏，在最亮处切断联系。','脉冲推进','渐显','信号波','快门','离线'],
 ['尾声','释然','回到片头的红色，镜头拉远，让最后一行沉入海面。','拉远','渐显','光尘','淡黑','未  读']
 ]
 const scenes=[]
 d.shots.forEach((s,i)=>{
  if(blocked(s))return
  const [section,mood,reason,camera,type,effect,exit,words]=cues[i%6]
  scenes.push({id:s.id,section,mood,reason,camera,type,effect,exit,words})
 })
 return {version:d.version,title:'未读 · 没有寄出的信',concept:'从等待，到写下、撤回，再到放手。红线连接城市与海面，反复出现的光标代替对白。',scenes}
}
export function submit(d,a,mutate){
 const plan=validate(d,a.plan)
 if(a.op==='saveDirection'){
  d.direction={...plan,version:++d.version};return d
 }
 check(['stageDirection','takeDirection'].includes(a.op),'未知导演操作')
 const next=structuredClone(d)
 for(const item of plan.scenes){
  const shot=next.shots.find(s=>s.id===item.id)
  mutate(next,{op:a.op==='takeDirection'?'edit':'propose',id:shot.id,base:shot.rev,code:compile(item),label:item.section+' · '+item.mood+' · '+item.reason})
 }
 next.lastDirection=plan
 delete next.direction
 Object.assign(d,next)
 return d
}
