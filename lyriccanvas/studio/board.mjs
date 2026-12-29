import {api,paint} from './render.mjs'
import {at,end} from './model.mjs'
import {brief,blocked,choices,compile,example,validate,program} from './director.mjs'
import {proof,freeRequest} from './proof.mjs'

const $=id=>document.getElementById(id)
const pad=x=>String(x).padStart(2,'0')
const time=t=>pad(Math.floor(t/60))+':'+pad(Math.floor(t%60))
function tag(host,name,text,cls){
 const el=document.createElement(name)
 if(text!=null)el.textContent=text
 if(cls)el.className=cls
 host.append(el);return el
}

export function openBoard(d,audio,adopt,toast){
 const dialog=$('board'),context=brief(d),total=d.shots.filter(s=>!blocked(s)).length
 let plan,source='',items=new Map(),selected=new Set(),rows=[],generation=0
 let free=false,initial=false,editing=false,timer,stageName='',started=0
 const available=d.shots.filter(s=>!blocked(s))
 const targets=()=>available.slice(+$('bFrom').value).filter(s=>!plan||selected.has(s.id)).slice(0,12).map(s=>s.id)
 $('bFrom').replaceChildren(...available.map((s,i)=>new Option(pad(d.shots.indexOf(s)+1),i)))
 let t=0,current,playing=false,clock=0,frame=0,busy=false,again=false,changed=false,ctrl=null,sending=false
 const say=(msg,error=false)=>{$('bMessage').textContent=msg;$('bMessage').classList.toggle('error',error)}
 const cue=s=>selected.has(s.id)?items.get(s.id):null
 const code=s=>cue(s)?initial?cue(s).initial:compile(cue(s)):s.code
 const levels=$('bLevels').getContext('2d')
 levels.clearRect(0,0,900,48)
 const envelope=d.energy||[]
 for(let i=0;i<d.shots.length;i++){
  const start=d.shots[i].start/d.duration*900,stop=end(d,d.shots[i])/d.duration*900
  levels.fillStyle=blocked(d.shots[i])?'#606578':'#fa736b'
  if(!envelope.length)levels.fillRect(start,15,Math.max(1,stop-start-3),18)
  else for(let x=Math.ceil(start);x<stop-2;x+=4){
   const v=envelope[Math.floor(x/900*envelope.length)]||0
   levels.fillRect(x,23-v*.22,2,2+v*.44)
  }
 }
 function pause(){
  playing=false;cancelAnimationFrame(frame);audio.pause();$('bPlay').textContent='▶ 试播'
 }
 function close(){
  if(sending)return
  if((changed||editing)&&!confirm('关闭将放弃尚未保存的导演稿，确定关闭？'))return
  pause();clearInterval(timer);ctrl?.abort();generation++;dialog.close()
 }
 dialog.oncancel=e=>{e.preventDefault();close()}
 $('bClose').onclick=close
 $('bStats').textContent=d.shots.length+' 镜 · '+d.lyrics.length+' 行歌词 · '+(d.tempoSource==='unknown'?'拍速待校准':d.bpm+' BPM')+' · '+time(d.duration)
 $('bTime').max=d.duration
 $('bTime').oninput=e=>{pause();seek(+e.target.value)}
 function controls(){
  const waiting=!!ctrl||sending||editing
  for(const id of ['bTake','bStage','bSave'])$(id).disabled=waiting||!selected.size||initial
  $('bFree').classList.toggle('active',free);$('bPreset').classList.toggle('active',!free)
  $('autoLabel').hidden=!free;$('bRange').hidden=!free||total<=12
  $('bProof').hidden=plan?.mode!=='free'
  $('bFirst').classList.toggle('active',initial);$('bFinal').classList.toggle('active',!initial)
  for(const id of ['bFirst','bFinal','bFree','bPreset','bAuto','bFrom'])$(id).disabled=waiting
  $('bReview').disabled=waiting||!selected.size||initial
  $('bGenerate').disabled=sending||!total||editing
  $('bGenerate').textContent=ctrl?'取消生成':free?'✦ 编写代码':'✦ Codex 生成'
  $('bDemo').disabled=waiting||!total
  $('bCopy').disabled=waiting||!total
  $('bDemo').hidden=free
  $('bClose').disabled=sending
  $('bList').inert=waiting;$('bDetail').inert=!!ctrl||sending;$('bPlay').disabled=waiting;$('bTime').disabled=waiting
  $('bIdea').disabled=waiting
  $('bTake').textContent='采用所选 ('+selected.size+')'
 }
 function status(){
  if(initial)return say('正在预览初稿，切换到当前稿后可以编辑和采用。')
  if(free&&total)return say('本批 '+targets().length+' 镜 · '+($('bAuto').checked?'写代码和看帧修订各调用一次 Codex':'仅生成代码，不自动审片'))
  say(!total?'所有镜头都受保护。请先处理待办、候选或锁定。':plan?
   '试播包含 '+selected.size+' 镜新方案，其余沿用原版。':'可创作 '+total+' 镜 · 保留 '+(d.shots.length-total)+' 镜。先写构思或试用示例。')
 }
 $('bFrom').onchange=$('bAuto').onchange=status
 $('bFree').onclick=()=>{free=true;controls();status()}
 $('bPreset').onclick=()=>{free=false;controls();status()}
 function switchTake(first){
  initial=first;pause();controls();detail();draw();status()
  for(const row of rows)refreshRow(row)
 }
 $('bFirst').onclick=()=>switchTake(true)
 $('bFinal').onclick=()=>switchTake(false)
 function tick(){
  if(!playing)return
  const next=d.audio?audio.currentTime:(performance.now()-clock)/1000
  if(next>=d.duration||(d.audio&&audio.ended)){pause();seek(d.duration);return}
  seek(next);frame=requestAnimationFrame(tick)
 }
 $('bPlay').onclick=()=>{
  if(playing)return pause()
  if(t>=d.duration-.01)seek(0)
  if(d.audio){
   audio.currentTime=t
   audio.play().catch(e=>{if(e.name!=='AbortError'){pause();say(e.message,true)}})
  }
  clock=performance.now()-t*1000;playing=true;$('bPlay').textContent='Ⅱ 暂停';tick()
 }
 async function draw(){
  if(busy){again=true;return}
  busy=true
  try{await paint($('bScreen'),d,t,960,current,code(current))}
  catch(e){pause();say(e.message,true)}
  finally{busy=false;if(again&&dialog.open){again=false;draw()}}
 }
 function seek(value){
  t=Math.min(value,d.duration-.0001)
  $('bTime').value=t;$('bClock').textContent=time(t)+' / '+time(d.duration)
  const s=at(d,t)
  if(s!==current){
   current=s
   for(const row of rows)row.host.classList.toggle('focus',row.s===s)
   const active=rows.find(r=>r.s===s)
   if(active&&playing)active.host.scrollIntoView({block:'nearest'})
   detail()
  }
  draw()
 }
 function detail(){
  const host=$('bDetail'),s=current,item=items.get(s.id),i=d.shots.indexOf(s),info=context.scenes[i]
  host.replaceChildren()
  const top=tag(host,'div',null,'bTitle')
  tag(top,'strong',pad(i+1)+'  '+s.name)
  tag(top,'small',blocked(s)||(!item?'原版':cue(s)?item.section+' / '+item.mood:'原版 · 未勾选'))
  const lyric=info.lyrics.map(x=>x[1]).join('  /  ')||info.carry
  if(lyric)tag(host,'p',lyric,'bLyric')
  if(!item){
   tag(host,'p',blocked(s)?'该镜头受保护，保留原有画面和编辑状态。':'生成导演稿后，可在这里调整运镜、文字、动效与转场。')
   if(info.mean!==null)tag(host,'small','平均音量 '+Math.round(info.mean*100)+'% · 峰值 '+info.peakTime+' 秒')
   return
  }
  tag(host,'p',item.reason)
  if(plan.mode==='free'){
   if(item.review)tag(host,'p',item.review,'bReviewNote')
   const header=tag(host,'div',null,'bTitle codeHeader')
   tag(header,'small',initial?'JavaScript · 初稿只读':'JavaScript · 编辑后点击试绘')
   const cancel=tag(header,'button','放弃编辑')
   cancel.hidden=true
   const test=tag(header,'button','试绘并保留')
   const editor=tag(host,'textarea');editor.id='bSourceEdit';editor.spellcheck=false
   editor.setAttribute('aria-label','本镜绘制代码')
   editor.value=initial?item.initial:item.code
   editor.readOnly=initial;test.hidden=initial
   editor.onfocus=pause
   editor.oninput=()=>{
    editing=editor.value!==item.code;cancel.hidden=!editing;controls()
    if(editing)say('代码正在编辑，请先试绘或放弃编辑。')
    else status()
   }
   cancel.onclick=()=>{editor.value=item.code;editor.oninput()}
   test.onclick=async()=>{
    pause()
    try{
     const value=program(editor.value)
     const result=await proof(d,[s.id],{scenes:[{...item,code:value}]})
     if(result.errors)throw Error(result.errors)
     if(items.get(s.id)!==item||editor.value.trim()!==value)return
     item.code=value;changed=true;selected.add(s.id);rows[i].box.checked=true
     editing=false;cancel.hidden=true;editor.value=value
     controls();draw();refreshRow(rows[i]);say('已通过四帧试绘，修改保留在当前稿。')
    }catch(e){say(e.message,true)}
   }
   return
  }
  if(info.mean!==null)tag(host,'small','平均音量 '+Math.round(info.mean*100)+'% · 峰值 '+info.peakTime+' 秒')
  const fields=tag(host,'div',null,'bFields')
  const update=()=>{
   pause();changed=true
   if(!selected.has(s.id)){selected.add(s.id);rows[i].box.checked=true}
   top.lastChild.textContent=item.section+' / '+item.mood
   snippet.textContent=compile(item)
   controls();status();draw();refreshRow(rows[i])
  }
  for(const [key,label] of Object.entries({camera:'运镜',type:'排字',effect:'动效',exit:'转场'})){
   const field=tag(fields,'label',label),sel=tag(field,'select')
   for(const v of choices[key])sel.add(new Option(v,v))
   sel.value=item[key];sel.id='cue-'+key;sel.onchange=()=>{item[key]=sel.value;update()}
  }
  const label=tag(host,'label','画面文字','bWords')
  const words=tag(label,'input');words.value=item.words;words.maxLength=36;words.id='cue-words'
  words.oninput=()=>{item.words=words.value;update()}
  const details=tag(host,'details',null,'bSource')
  tag(details,'summary','查看生成的 JavaScript')
  const snippet=tag(details,'pre',compile(item))
 }
 async function refreshRow(row){
  const {s,thumb,subtitle}=row,item=cue(s)
  subtitle.textContent=item?item.code?(initial?'初稿':item.code!==item.initial?'已修订':item.review?'已检查':'自由代码')+' · '+code(s).length+' 字符':[item.camera,item.type,item.exit].join('  ·  '):blocked(s)||'原版'
  try{await paint(thumb,d,s.start+(end(d,s)-s.start)*.58,256,s,code(s))}
  catch(e){say(e.message,true)}
 }
 function install(next,label){
  pause()
  plan=next?validate(d,next):null;source=label;initial=false
  if(plan)free=plan.mode==='free'
  items=new Map(plan?.scenes.map(s=>[s.id,s])||[])
  selected=new Set(items.keys());current=null
  $('bBadge').textContent=source
  const intro=$('bConcept')
  intro.replaceChildren()
  tag(intro,'strong',plan?.title||'先定故事，再排镜头')
  tag(intro,'p',plan?.concept||'Codex 将结合歌词、节拍和音量变化设计全片。锁定、有待办或已有候选的镜头会跳过。')
  if(plan?.report){
   const report=tag(intro,'details')
   tag(report,'summary','审片报告 · '+plan.scenes.filter(s=>s.initial!==s.code).length+' 镜有修改')
   tag(report,'p',plan.report)
  }
  $('bList').replaceChildren()
  rows=d.shots.map((s,i)=>{
   const item=items.get(s.id)
   const host=tag($('bList'),'div',null,'bRow')
   const box=tag(host,'input');box.type='checkbox';box.disabled=!item;box.checked=!!item
   box.setAttribute('aria-label','选中镜头 '+(i+1))
   const button=tag(host,'button'),thumb=tag(button,'canvas')
   thumb.width=256;thumb.height=144
   const meta=tag(button,'div')
   tag(meta,'strong',pad(i+1)+'  '+(item?item.section+' · '+item.mood:s.name))
   const subtitle=tag(meta,'small')
   tag(button,'small',time(s.start))
   button.onclick=()=>{pause();seek(s.start+(end(d,s)-s.start)*.35)}
   box.onchange=()=>{
    if(box.checked)selected.add(s.id);else selected.delete(s.id)
    changed=true;controls();status();refreshRow(rows[i]);detail();draw()
   }
   return {s,host,thumb,subtitle,box}
  })
  $('bList').scrollTop=0
  const gen=++generation
  ;(async()=>{for(const row of rows){if(gen!==generation)return;await refreshRow(row)}})()
  controls();status();seek(0)
 }
 $('bDemo').onclick=()=>{
  if(changed&&!confirm('用示例替换未保存的导演稿？'))return
  install(example(d),'内置示例')
 }
 $('bCopy').onclick=async()=>{
  const text='用 LyricCanvas '+(free?'自由代码导演逐镜写独立 Canvas 代码，':'全片导演')+'读取 brief，按以下构思设计全片，用 direct 提交导演稿，不直接采用。创作要求：'+($('bIdea').value.trim()||'依据歌词、节奏与现有插画自由发挥。')
  try{await navigator.clipboard.writeText(text);say('已复制。粘贴到当前 Codex 对话，收到导演稿后重新打开本面板。')}
  catch{window.prompt('复制以下文字到当前 Codex 对话',text)}
 }
 async function createFree(reviewOnly){
  const ids=reviewOnly?d.shots.filter(s=>selected.has(s.id)).map(s=>s.id):targets()
  if(!ids.length||ids.length>12)return say('请勾选 1 至 12 个可编辑镜头。',true)
  const auto=reviewOnly||$('bAuto').checked
  const instruction=$('bIdea').value.trim()||'根据现有画面和故事设计有连续性的原创音乐短片。'
  const calls=auto&&!reviewOnly?2:1
  if(!confirm('本批 '+ids.length+' 镜，将调用 Codex '+calls+' 次，消耗你的额度。提交创作要求、镜头和歌词摘要、参考稿及缩略图'+(auto?'，审片还会提交生成代码与真实抽帧':'')+'。生成的 JavaScript 会在受限绘图 Worker 中运行。继续会替换面板中的临时稿，原片不变。'))return
  pause();ctrl=new AbortController();controls()
  const signal=ctrl.signal
  const progress=name=>{
   stageName=name;started=Date.now();say(name)
  }
  timer=setInterval(()=>say(stageName+' · '+Math.round((Date.now()-started)/1000)+' 秒'),1000)
  let backup
  try{
   let draft
   if(reviewOnly)draft={...plan,scenes:plan.scenes.filter(s=>ids.includes(s.id))}
   else{
    progress('正在绘制背景参考图')
    const refs=await proof(d,ids,null,signal)
    progress('Codex 正在逐镜编写 JavaScript')
    draft=await freeRequest(d,'write',ids,instruction,plan,refs,signal)
   }
   progress('正在试绘每镜的四个时点')
   const sheet=await proof(d,ids,draft,signal)
   if(!sheet.errors)backup=draft
   if(auto){
    progress('Codex 正在检查 '+ids.length*4+' 帧并修订代码')
    const revised=await freeRequest(d,'review',ids,instruction,draft,sheet,signal)
    progress('正在复核修订稿')
    const result=await proof(d,ids,revised,signal)
    if(result.errors)throw Error(result.errors)
    draft=revised
   }else if(sheet.errors)throw Error(sheet.errors)
   signal.throwIfAborted()
   install(draft,auto?'已审片':'代码初稿');changed=true
   say(auto?'已复核 '+ids.length*4+' 帧，点击「初稿」与「当前稿」比较。':'已生成，可逐镜试绘或点击「看帧修订」。')
  }catch(e){
   if(!dialog.open||ctrl?.signal!==signal||!ownsPanel())return
   if(backup&&!reviewOnly){install(backup,'代码初稿');changed=true}
   say((backup&&!reviewOnly?'已保留可用初稿。':'')+(signal.aborted?'已取消':e.message),true)
  }finally{
   clearInterval(timer)
   if(dialog.open&&ctrl?.signal===signal&&ownsPanel()){ctrl=null;controls()}
  }
 }
 $('bReview').onclick=()=>createFree(true)
 $('bGenerate').onclick=async()=>{
  if(ctrl){ctrl.abort();return}
  if(free)return createFree(false)
  const instruction=$('bIdea').value.trim()||'请根据歌词、段落、音量与现有插画设计有首尾呼应的原创短片。'
  if(!confirm('调用本机 Codex CLI，将创作要求、歌词、镜头文字和节奏摘要交给模型，使用你的 Codex 额度。不会附带原始音视频或图片。新稿会替换面板中未保存的方案，是否继续？'))return
  pause();ctrl=new AbortController();controls();say('Codex 正在设计全片，可随时取消…')
  try{
   const res=await fetch('/generate',{method:'POST',body:JSON.stringify({version:d.version,instruction,confirm:true}),signal:ctrl.signal})
   const result=await res.json()
   if(!res.ok)throw Error(result.error)
   install(result,'Codex 新稿');changed=true
  }catch(e){say(e.name==='AbortError'?'已取消生成':e.message,true)}
  finally{ctrl=null;controls()}
 }
 async function submit(op){
  if(!plan||!selected.size||sending)return
  if(op==='takeDirection'&&!confirm('采用所选 '+selected.size+' 镜并保存工程快照？'))return
  pause();sending=true;controls()
  try{
   const draft={...plan,scenes:plan.scenes.filter(x=>selected.has(x.id))}
   if(plan.mode==='free'){
    const sheet=await proof(d,draft.scenes.map(s=>s.id),draft)
    if(sheet.errors)throw Error(sheet.errors)
   }
   const next=await api('direction',{op,plan:draft})
   changed=false;sending=false;close();adopt(next)
   toast(({saveDirection:'导演稿已保存，原片保持不变',stageDirection:'候选已提交，请点「待审」逐镜比较',takeDirection:'已采用，可在「工程」恢复快照'})[op])
  }catch(e){say(e.message,true)}
  finally{sending=false;controls()}
 }
 $('bSave').onclick=()=>submit('saveDirection')
 $('bStage').onclick=()=>submit('stageDirection')
 $('bTake').onclick=()=>submit('takeDirection')
 const ownsPanel=()=>dialog.oncancel===onCancel
 const onCancel=dialog.oncancel
 dialog.showModal()
 const saved=d.direction?.version===d.version
 install(saved?d.direction:null,saved?'已保存':'创作台')
 if(location.hash==='#free')$('bFree').click()
 if(d.direction&&!saved)say('旧导演稿与当前工程版本不同，请重新生成。',true)
}
