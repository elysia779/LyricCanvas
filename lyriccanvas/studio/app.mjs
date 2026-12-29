import {api,paint,movie,visible} from './render.mjs'
import {at,end} from './model.mjs'
import {analyze,storyboard} from './rhythm.mjs'
import {openBoard} from './board.mjs'
const $=id=>document.getElementById(id)
const icons={
 undo:'M9 5 3 11l6 6 M3 11h11q7 0 7 9',redo:'M15 5l6 6-6 6m6-6H10q-7 0-7 9',
 check:'M5 18a4 4 0 0 1-1-8A8 8 0 0 1 19 9a5 5 0 0 1 0 10M8 15l3 3 6-7',
 upload:'M12 15V2M7 7l5-5 5 5M3 14v7h18v-7',down:'M6 9l6 6 6-6',gear:'M10 3h4l1 3 4 1 2 3-2 3 1 4-3 3-4-1-3 2-4-2v-4l-3-3 1-4 4-1z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 code:'M6 7l-5 5 5 5M18 7l5 5-5 5M14 3l-4 18',full:'M3 9V3h6M15 3h6v6M3 15v6h6M15 21h6v-6',
 prev:'M5 4v16M19 4 7 12l12 8z',next:'M19 4v16M5 4l12 8-12 8z',play:'M6 4l14 8-14 8z',pause:'M6 4h4v16H6zM15 4h4v16h-4z',
 loop:'M3 12V9q0-4 4-4h13l-4-4M21 12v3q0 4-4 4H4l4 4M20 5l-4 4M4 19l4-4',
 sound:'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 4q7 8 0 16',
 history:'M3 4v6h6M3 10a9 9 0 1 1 2 8M12 7v6l4 2',send:'M2 3l20 9-20 9 4-9zM6 12h16',
 magnet:'M4 4h5v10a3 3 0 0 0 6 0V4h5v10a8 8 0 0 1-16 0zM4 8h5M15 8h5',
 film:'M2 3h20v18H2zM6 3v18M18 3v18M2 9h4M2 15h4M18 9h4M18 15h4',type:'M4 7V4h16v3M12 4v16M8 20h8',
 eye:'M1 12Q12-3 23 12 12 27 1 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 fx:'M9 5Q9 14 1 14q8 0 8 9 0-9 8-9-8 0-8-9M18 1v9M14 5h8',wave:'M2 10v4M6 6v12M10 2v20M14 8v8M18 4v16M22 10v4',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3',unlock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0'
}
const icon=k=>'<svg viewBox="0 0 24 24" fill="'+(['play','pause'].includes(k)?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[k]+'"/></svg>'
for(const el of document.querySelectorAll('[data-i]'))el.innerHTML=icon(el.dataset.i)
const audio=$('audio'),screen=$('screen')
let d=await api('state'),current=d.shots.find(s=>s.pending)??(d.audio||d.checkpoint?d.shots[0]:d.shots[3]??d.shots[0]),t=current.start+(end(d,current)-current.start)*.353
let running=false,loop=false,snap=false,alternate=false,comparing=false,temp=null,clock=0,origin=0
let busy=false,again=false,notice,dirty=false,encoding=false,pending=null,lastAudio,zoom=100
let width=1920
let raf=0,draft=null
const pad=x=>String(x).padStart(2,'0')
const stamp=x=>pad(Math.floor(x/60))+':'+pad(Math.floor(x)%60)
const stampFine=x=>stamp(x)+'.'+pad(Math.floor(x*100)%100)
const index=s=>d.shots.indexOf(s)
const title=s=>pad(index(s)+1)+'  '+s.name
const code=()=>temp??(alternate&&current.candidate?current.candidate.code:current.code)
function toast(msg){
 clearTimeout(notice);$('toast').textContent=String(msg);$('toast').hidden=false
 notice=setTimeout(()=>$('toast').hidden=true,4200)
}
window.addEventListener('unhandledrejection',e=>{toast(e.reason.message);console.error(e.reason)})
function modal(html){
 $('modal').innerHTML=html
 if(!$('dialog').open)$('dialog').showModal()
}
function pause(){
 running=false;cancelAnimationFrame(raf);audio.pause();$('play').innerHTML=icon('play')
}
function play(){
 if(running){pause();return}
 if(t>=d.duration-.001)seek(0)
 if(d.audio){audio.currentTime=t;audio.play().catch(e=>{if(e.name!=='AbortError'){pause();toast(e.message)}})}
 running=true;origin=t;clock=performance.now();$('play').innerHTML=icon('pause');raf=requestAnimationFrame(tick)
}
function tick(){
 if(!running)return
 let target=d.audio?audio.currentTime:origin+(performance.now()-clock)/1000
 if((loop||comparing||dirty||temp!==null)&&target>=end(d,current)-.001){
  if(comparing){alternate=!alternate;variants()}
  seek(current.start)
  if(d.audio&&audio.paused)audio.play().catch(()=>pause())
 }else if(target>=d.duration||audio.ended&&d.audio){pause();seek(d.duration-.001)}
 else show(target)
 if(running)raf=requestAnimationFrame(tick)
}
function seek(n){
 if(!Number.isFinite(n))return
 if(dirty && at(d,n).id!==current.id){$('target').value=current.id;toast('请先保存代码或退出编辑');return}
 t=Math.max(0,Math.min(d.duration-.0001,n));origin=t;clock=performance.now()
 if(d.audio&&audio.readyState)audio.currentTime=t
 show(t)
}
function show(n){
 t=n;const s=at(d,t)
 if(s.id!==current.id){current=s;temp=null;alternate=comparing=false;select()}
 $('time').textContent=stampFine(t)
 $('head').style.left=100*t/d.duration+'%'
 draw()
}
async function draw(){
 if(busy){again=true;return}
 busy=true
 try{await paint(screen,d,t,1280,current,code())}
 catch(e){pause();toast('绘制失败 · '+e.message)}
 finally{busy=false;if(again){again=false;draw()}}
}
function variants(){
 $('A').classList.toggle('current',!alternate);$('B').classList.toggle('current',alternate)
 $('compare').classList.toggle('on',comparing)
 $('loop').classList.toggle('on',loop||comparing)
 $('helper').textContent=comparing?'循环交替播放 · '+(alternate?'B 新版':'A 原版'):temp!==null?'代码试播 · 未保存':alternate?'B 预览 · 尚未采用':''
}
function select(){
 const s=current, i=index(s)
 $('split').disabled=s.locked
 $('trim').disabled=s.locked||!i||d.shots[i-1]?.locked
 for(const container of ['list','film'])Array.from($(container).children).forEach((el,k)=>el.classList.toggle('selected',k===i))
 $('target').value=s.id
 $('note').textContent=s.note
 $('status').textContent=s.locked?'镜头已锁定。点击分镜旁的锁即可解除。':s.pending?'要求已保存。回到 Codex 对话发送「用 LyricCanvas 处理待办」。':s.candidate?s.candidate.label+' · 请选择要保留的版本。':'可以在 Codex 对话中修改这段画面，也可以直接编辑镜头代码。'
 $('variants').hidden=!s.candidate||s.locked
 $('versions').hidden=true
 $('undo').disabled=!s.past.length||s.locked
 $('redo').disabled=!s.future.length||s.locked
 $('request').querySelector('button').disabled=s.locked
 $('commit').disabled=s.locked
 if(!dirty){$('source').value=s.code;draft=s}
 $('file').textContent=s.id+'.js  ·  '+s.name
 if(s.candidate){
  const mid=s.start+(end(d,s)-s.start)*.60
  for(const k of ['A','B'])paint($(k).querySelector('canvas'),d,mid,320,s,k==='A'?s.code:s.candidate.code).catch(e=>toast(e.message))
 }
 variants()
}
function element(parent,tag,cls,txt){
 const el=document.createElement(tag);el.className=cls
 if(txt!==undefined)el.textContent=txt
 parent.append(el);return el
}
function clip(lane,a,b,txt=''){
 const c=element($(lane),'div','clip',txt)
 c.style.left=a/d.duration*100+'%';c.style.width='calc('+((b-a)/d.duration*100)+'% - 3px)'
 return c
}
let thumbGeneration=0
async function thumbnails(jobs,gen){
 for(const {first,second,mid,s} of jobs){
  if(gen!==thumbGeneration)return
  try{
   await paint(first,d,mid,320,s)
   second.getContext('2d').drawImage(first,0,0)
  }catch(e){toast(e.message)}
 }
}
function refresh(){
 $('direct').classList.toggle('ready',d.direction?.version===d.version)
 const jobs=[]
 for(const id of ['list','film','ruler','lyrics','fx','target'])$(id).replaceChildren()
 const names=['显影','字间漂移','输入闪烁','回退动画','残影拖尾','渐隐']
 for(const [i,s] of d.shots.entries()){
  const stop=end(d,s),mid=s.start+(stop-s.start)*.44
  const row=element($('list'),'div','shot')
  row.tabIndex=0;row.role='button'
  row.onclick=()=>{pause();seek(mid)}
  row.onkeydown=e=>{if(e.key==='Enter')row.click()}
  const c=clip('film',s.start,stop)
  const first=element(row,'canvas',''),second=element(c,'canvas','')
  for(const thumb of [first,second]){thumb.width=320;thumb.height=180}
  jobs.push({first,second,mid,s})
  const meta=element(row,'div','')
  element(meta,'strong','',title(s)).title=title(s)
  element(meta,'small',s.pending||s.candidate?'waiting':'',stamp(s.start)+(s.pending?' · 待办':s.candidate?' · A/B':''))
  const lock=element(row,'button','lock '+(s.locked?'':'unlocked'))
  lock.title=s.locked?'解锁':'锁定';lock.innerHTML=icon(s.locked?'lock':'unlock')
  lock.onclick=e=>{e.stopPropagation();change('lock',{},s)}
  element(c,'small','',title(s))
  $('target').add(new Option('镜头 '+pad(i+1)+' · '+s.name,s.id))
  if(!d.lyrics.length)clip('lyrics',s.start,stop,s.text).ondblclick=()=>editText(s)
  clip('fx',s.start+(stop-s.start)*.14,stop-(stop-s.start)*.12,s.code.includes('energy')?'音量联动':s.past.length?'自定义':names[Number(s.id.slice(1))-1]||'镜头代码')
 }
 thumbnails(jobs,++thumbGeneration)
 d.lyrics.forEach((row,i)=>{
  const l=clip('lyrics',row.t,d.lyrics[i+1]?.t??d.duration,row.text||'♪')
  l.title=stampFine(row.t)+'　'+row.text;l.ondblclick=()=>editLine(i)
 })
 for(let i=0;i<=6;i++){
  const el=element($('ruler'),'span','',stamp(d.duration*i/6))
  el.style.left=i*100/6+'%';el.style.transform='translateX(-'+(i===6?'100':i===0?'0':'50')+'%)'
 }
 $('duration').textContent='/ '+stampFine(d.duration)
 const count=d.shots.filter(s=>s.pending||s.candidate).length
 $('queue').textContent='待审 '+count;$('queue').hidden=!count
 $('tempo').textContent=d.tempoSource==='unknown'?'待校准':d.bpm+' BPM'
 $('stats').textContent=d.shots.length+' 个镜头 · '+stampFine(d.duration)+' · v'+d.version
 $('snapshots').hidden=$('restore').disabled=!d.checkpoints?.length
 $('snapshots').replaceChildren()
 for(const c of d.checkpoints??[])$('snapshots').add(new Option(new Date(c.time).toLocaleString('zh-CN',{hour12:false})+' · '+c.reason+'前',c.name))
 $('restore').textContent=d.checkpoints?.length?'恢复所选快照':'暂无快照'
 $('noaudio').hidden=!!d.audio
 $('mediaInfo').textContent=(d.audio?'已载入配乐':'暂无配乐')+' · '+d.lyrics.length+' 行 LRC'
 if(lastAudio!==d.audio){
  lastAudio=d.audio
  $('wave').getContext('2d').clearRect(0,0,2200,90)
  if(d.audio)loadAudio()
  else{audio.removeAttribute('src');audio.load()}
 }
 select();show(t)
}
function adopt(next){
 if(next.version<d.version)return
 const s=next.shots.find(s=>s.id===current.id)
 const changed=!s||s.rev!==current.rev
 if(changed){pause();alternate=comparing=false;temp=null}
 if(d.duration!==next.duration)t=t*next.duration/d.duration
 d=next;current=at(d,t);refresh()
}
async function change(op,extras={},s=current){
 if(dirty&&op!=='edit'){toast('请先处理编辑中的代码');return}
 try{
  const next=await api('change',{op,id:s.id,base:s.rev,version:d.version,...extras})
  dirty=false;pending=null;adopt(next)
  return true
 }catch(e){toast(e.message)}
}
setInterval(async()=>{
 if(encoding||$('board').open)return
 try{
  const v=await api('version')
  if(v.version<=d.version)return
  const next=await api('state')
  if(dirty){
   if(!pending)toast('外部版本已更新，保留你的编辑草稿。请先复制代码，再退出编辑。')
   pending=next;return
  }
  if(next.version>d.version){adopt(next);toast(next.direction?.version===next.version?'导演稿已送达，请点「全片导演」查看':'已同步 Codex 的改动')}
 }catch{$('saved').textContent='离线'}
},1600)
function editText(s){
 modal('<h3>镜头文字</h3><input id="word" maxlength="120"><button class="primary" id="setWord">保存文字</button>')
 $('word').value=s.text
 $('setWord').onclick=()=>{$('dialog').close();change('text',{value:$('word').value},s)}
}
function editLine(index){
 pause()
 const version=d.version
 modal('<h3>编辑歌词 · '+stampFine(d.lyrics[index].t)+'</h3><input id="line" maxlength="500"><button id="setLine" class="primary">保存歌词</button>')
 $('line').value=d.lyrics[index].text
 $('setLine').onclick=()=>{const value=$('line').value;$('dialog').close();change('line',{index,value,version})}
}
$('queue').onclick=()=>{
 const i=index(current)
 const s=[...d.shots.slice(i+1),...d.shots.slice(0,i+1)].find(s=>s.pending||s.candidate)
 if(s){pause();sidebar(0);seek(s.start);$('list').children[index(current)].scrollIntoView({block:'nearest',inline:'nearest'})}
}
$('split').onclick=async()=>{
 pause()
 if(await change('split',{time:t}))toast('已拆分，原有候选与待办保留在前段')
}
$('trim').onclick=()=>{
 pause()
 const s=current,version=d.version
 modal('<h3>移动当前镜头的起点</h3><p>与上一镜共享切点，两侧各保留至少 0.2 秒。</p><label>全片时间（秒）<input id="cutTime" type="number" step=".001"></label><div class="actions"><button id="useTime">取播放头时间</button><button id="moveCut" class="primary">应用切点</button></div>')
 $('cutTime').value=s.start.toFixed(3)
 $('useTime').onclick=()=>$('cutTime').value=t.toFixed(3)
 $('moveCut').onclick=async()=>{
  const time=$('cutTime').valueAsNumber
  $('dialog').close()
  if(await change('trim',{time,version},s))seek(time)
 }
}
$('restore').onclick=async()=>{
 pause()
 if(dirty)return toast('请先保存代码')
 const version=d.version,name=$('snapshots').value
 if(confirm('恢复整份工程到「'+$('snapshots').selectedOptions[0].text+'」？之后的修改将另存为快照。')){
  adopt(await api('restore',{version,name}));sidebar(0);toast('已恢复工程')
 }
}
$('arrange').onclick=()=>{
 pause()
 if(dirty)return toast('请先保存代码')
 const source=d,version=d.version,locked=d.shots.some(s=>s.locked)
 modal(`<h3>节奏分镜</h3><p id="analysis"></p>
 <div id="fields"><label>BPM<input type="number" id="bpm" min="30" max="300" step=".01"></label>
 <label>起拍（秒）<input type="number" id="offset" min="0" max="5" step=".001"></label>
 <label>目标镜长<select id="beats"><option value="4">4 拍 · 快</option><option value="8" selected>8 拍 · 中</option><option value="16">16 拍 · 慢</option></select></label></div>
 <strong id="planInfo"></strong><div id="cuts"></div>
 <p id="planError"></p><div class="actions"><button id="setTempo">仅保存节拍</button><button id="applyPlan" class="primary">应用新分镜</button></div>`)
 $('analysis').textContent=({estimated:'已按音频瞬态估算拍速，可手动校准。',unknown:'未测到稳定拍速，96 BPM 为参考值，请手动校准。',confirmed:'使用已确认的节拍。'})[d.tempoSource]||'当前使用工程默认拍速，可手动校准。'
 $('bpm').value=d.bpm;$('offset').value=d.offset||0
 const values=()=>({version,bpm:$('bpm').valueAsNumber,offset:$('offset').valueAsNumber,beats:+$('beats').value})
 function preview(){
  $('cuts').replaceChildren();$('planInfo').textContent=''
  $('applyPlan').disabled=$('setTempo').disabled=true
  try{
   const shots=storyboard(source,values())
   $('planInfo').textContent=shots.length+' 个镜头 · '+(source.lyrics.length?'优先匹配歌词起句':'按节拍切分')
   for(const s of shots){
    const row=element($('cuts'),'div','')
    element(row,'small','',stampFine(s.start));element(row,'span','',s.name)
    const stop=shots[shots.indexOf(s)+1]?.start??source.duration
    element(row,'b','').style.width=Math.min(100,(stop-s.start)*100/Math.max(1,source.duration/shots.length*1.4))+'%'
   }
   $('planError').textContent=locked?'可预览。应用前请在「素材」解锁全部分镜。':'新分镜沿用现有插画，替换所有镜头代码、候选和待办。可在「工程」恢复快照。'
   $('applyPlan').disabled=$('setTempo').disabled=locked
  }catch(e){$('planError').textContent=e.message}
 }
 $('fields').oninput=preview;preview()
 for(const [id,op] of [['applyPlan','arrange'],['setTempo','tempo']])$(id).onclick=async()=>{
  if(op==='arrange'&&!confirm('用预览方案替换全部镜头？当前工程会保存为快照。'))return
  const args=values()
  $('dialog').close()
  if(await change(op,args)){
   if(op==='arrange'){sidebar(0);seek(0)}
   toast(op==='arrange'?'新分镜已就绪，可让 Codex 为全片编写镜头代码':'节拍已保存，原切点未变')
  }
 }
}
function editor(on,trial=false){
 if(!on&&dirty&&!trial&&!confirm('放弃未保存的草稿？'))return
 if(!trial&&!on){dirty=false;temp=null;draft=null;if(pending){adopt(pending);pending=null}}
 if(on){pause();if(!dirty){$('source').value=code();draft=current}}
 $('editor').hidden=!on;$('stage').hidden=on
 $('code').classList.toggle('active',on);$('preview').classList.toggle('active',!on)
 variants();draw()
}
$('source').oninput=()=>{dirty=true;draft??=current}
$('code').onclick=()=>editor(true)
$('preview').onclick=()=>editor(false)
$('try').onclick=async()=>{
 pause()
 const val=$('source').value,s=current
 await paint(document.createElement('canvas'),d,t,640,s,val)
 if(s!==current||val!==$('source').value)return
 temp=val;editor(false,true);seek(current.start);play()
}
$('commit').onclick=async()=>{
 if(pending){toast('磁盘已有新版，当前草稿未覆盖它');return}
 const val=$('source').value,s=current
 pause()
 await paint(document.createElement('canvas'),d,t,640,s,val)
 if(s!==current||val!==$('source').value||draft&&draft!==s)return toast('镜头已变化，保存取消')
 $('source').readOnly=true
 try{await change('edit',{code:val},s);if(!dirty)editor(false)}
 finally{$('source').readOnly=false}
}
$('target').onchange=e=>{
 const s=d.shots.find(s=>s.id===e.target.value);pause();seek((s.start+end(d,s))/2)
}
$('request').onsubmit=async e=>{
 e.preventDefault()
 const note=$('prompt').value.trim();if(!note)return
 await change('request',{note})
 if(current.pending){
  $('prompt').value=''
  const text='用 LyricCanvas 处理待办，镜头 '+current.id+'，只提交候选。'
  try{await navigator.clipboard.writeText(text);toast('已复制指令，请粘贴到 Codex 对话')}catch{toast(text)}
 }
}
$('history').onclick=()=>{
 const box=$('versions');box.hidden=!box.hidden;box.replaceChildren()
 element(box,'p','',current.past.length+' 条修改 · 点击查看历史代码')
 for(const s of [...current.past].reverse()){
   const det=element(box,'details','');element(det,'summary','',s.text||current.name)
   element(det,'pre','',s.code).style.whiteSpace='pre-wrap'
 }
}
for(const id of ['A','B'])$(id).onclick=()=>{alternate=id==='B';comparing=false;variants();draw()}
$('compare').onclick=()=>{comparing=!comparing;alternate=false;pause();variants();seek(current.start);if(comparing)play()}
$('accept').onclick=async()=>{
 const s=current
 pause()
 await paint(document.createElement('canvas'),d,t,640,s,s.candidate.code)
 if(current!==s)return toast('镜头已变化，未采用')
 await change('accept',{},s)
}
$('reject').onclick=()=>change('discard')
$('undo').onclick=()=>change('undo');$('redo').onclick=()=>change('redo')
$('play').onclick=play
$('prev').onclick=()=>seek(d.shots[Math.max(0,index(current)-1)].start)
$('next').onclick=()=>seek(d.shots[Math.min(d.shots.length-1,index(current)+1)].start)
$('loop').onclick=()=>{loop=!loop;comparing=false;variants()}
$('fit').onclick=()=>{$('fit').firstChild.textContent=$('stage').classList.toggle('fill')?'填充 ':'适应 '}
$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():$('center').requestFullscreen()
$('snap').onclick=()=>{snap=!snap;$('snap').classList.toggle('on',snap)}
function scrub(e){
 const r=$('rows').getBoundingClientRect()
 let x=(e.clientX-r.left)/r.width*d.duration
 if(snap){
  const tolerance=d.duration*9/r.width,offset=d.offset||0
  const beat=Math.round((x-offset)*d.bpm/60)*60/d.bpm+offset
  const nearest=d.shots.reduce((a,s)=>Math.abs(a-x)<Math.abs(s.start-x)?a:s.start,Infinity)
  if(Math.abs(nearest-x)<tolerance)x=nearest
  else if(d.tempoSource!=='unknown'&&Math.abs(beat-x)<tolerance)x=beat
 }
 seek(x)
}
$('rows').onpointerdown=e=>{
 if(e.target.closest('#sound')||e.button!==0)return
 pause();scrub(e)
 if(!e.target.closest('#lyrics'))$('rows').setPointerCapture(e.pointerId)
}
$('rows').onpointermove=e=>{if($('rows').hasPointerCapture(e.pointerId))scrub(e)}
function setZoom(value){zoom=Math.min(400,Math.max(100,value));$('zoom').value=zoom;$('rows').style.width=zoom+'%';$('scroll').scrollLeft=($('scroll').scrollWidth-$('scroll').clientWidth)*t/d.duration}
$('zoom').oninput=e=>setZoom(+e.target.value);$('minus').onclick=()=>setZoom(zoom-50);$('plus').onclick=()=>setZoom(zoom+50)
for(const [id,key] of [['eyeText','text'],['eyeFx','fx']])$(id).onclick=()=>{
 visible[key]=!visible[key];$(id).style.opacity=visible[key]?1:.4;refresh()
}
document.onkeydown=e=>{
 if(e.target.closest('input,textarea,select,dialog')||$('dialog').open)return
 if(e.code==='Space'){e.preventDefault();play()}
 if(['ArrowLeft','ArrowRight'].includes(e.code)){pause();seek(t+(e.code==='ArrowLeft'?-1:1)/30)}
}
function sidebar(n){
 for(const [k,id] of ['list','assets','info'].entries()){
  $(id).hidden=k!==n;$('lefttabs').children[k].classList.toggle('active',k===n)
 }
}
for(let n=0;n<3;n++)$('lefttabs').children[n].onclick=()=>sidebar(n)
$('add').onclick=()=>sidebar(1);$('project').onclick=()=>sidebar(2)
$('saveJSON').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)]));a.download='未读.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
$('unlock').onclick=()=>change('unlockAll')
let decoded=null
async function loadAudio(){
 audio.src=d.audio==='unread.wav'?'/assets/unread.wav':'/media/'+d.audio
 audio.volume=$('volume').value/100
 const name=d.audio
 const data=decoded?.name===name?decoded.data:await new OfflineAudioContext(1,1,22050).decodeAudioData(await (await fetch(audio.src)).arrayBuffer())
 decoded=null
 if(name!==d.audio)return
 const wave=data.getChannelData(0),g=$('wave').getContext('2d')
 g.clearRect(0,0,2200,90);g.fillStyle='#84c8ba'
 for(let x=0;x<2200;x++){
  let v=0
  for(let i=Math.floor(wave.length*x/2200);i<wave.length*(x+1)/2200;i++)v=Math.max(v,Math.abs(wave[i]))
  const h=1+44*Math.pow(v,.65);g.fillRect(x,45-h,1,h*2)
 }
}
function pick(kind){
 if(dirty)return toast('请先保存代码')
 if(kind!=='image'&&d.shots.some(s=>s.locked)){
  sidebar(1)
  modal('<h3>全局素材会影响锁定的分镜</h3><p>请先解锁后再选择文件。导入音乐会按时长重排镜头，并清除旧的 LRC。</p><button class="primary" id="enableImport">解锁全部，继续导入</button>')
  $('enableImport').onclick=async()=>{if(await $('unlock').onclick()){$('dialog').close();pick(kind)}}
  return
 }
 const el=$('choose');el.accept={audio:'.mp3,.wav,.ogg,.m4a',image:'.png,.jpg,.jpeg,.webp',lrc:'.lrc'}[kind]
 el.value=''
 el.onchange=async()=>{
  const f=el.files[0];if(!f)return
  pause()
  const ext=f.name.split('.').pop().toLowerCase().replace('jpeg','jpg')
  const version=d.version,target=current
  let duration=0,payload=f,data
  if(f.size>100*1024**2)return toast('素材最大 100 MiB')
  if(kind==='audio'){
   toast('正在本地分析音量与节拍…')
   data=await new OfflineAudioContext(1,1,22050).decodeAudioData(await f.arrayBuffer())
   duration=data.duration
   if(duration<3||duration>900)return toast('支持 3 秒到 15 分钟的音频')
   const analysis=analyze(data.getChannelData(0),data.sampleRate)
   if(!confirm((analysis.bpm?'估计 '+analysis.bpm+' BPM。':'未检测到稳定拍速。')+'按新音乐长度重排分镜并清空旧 LRC？将保留快照。'))return
   payload=new Blob([JSON.stringify(analysis)+'\n',f])
  }
  if(kind==='image'){const bitmap=await createImageBitmap(f);bitmap.close()}
  const params=new URLSearchParams({kind,ext,duration,v:version,id:target.id,rev:target.rev})
  if(kind==='audio')params.set('analysis','1')
  if(dirty)return toast('请先保存代码再导入')
  const next=await api('import?'+params,payload)
  if(data)decoded={name:next.audio,data}
  adopt(next);toast(kind==='image'?'导入成功':'导入成功，可点击「节奏分镜」预览新切点')
 }
 el.click()
}
for(const b of document.querySelectorAll('[data-file]'))b.onclick=()=>pick(b.dataset.file)
$('audioPick').onclick=$('sound').onclick=()=>pick('audio')
$('volume').oninput=e=>{audio.volume=e.target.value/100;audio.muted=false;$('mute').classList.remove('on')}
$('mute').onclick=()=>{if(!d.audio)return pick('audio');audio.muted=!audio.muted;$('mute').classList.toggle('on',audio.muted)}
$('direct').onclick=()=>{
 if(dirty||encoding)return toast('请先保存代码或等待导出结束')
 pause();alternate=comparing=false;variants()
 openBoard(d,audio,adopt,toast)
}
$('settings').onclick=$('export').onclick=()=>{
 pause()
 if(encoding||dirty)return toast('请先结束导出或保存草稿')
 modal('<h3>导出 MP4</h3><p>导出已采用的镜头和当前可见轨道。'+(d.audio?'含原音频。':'未导入音频，将生成静音影片。')+'</p><select id="size"><option value="1920">1920 × 1080　30 fps</option><option value="1280">1280 × 720　30 fps</option></select><button id="start" class="primary">开始导出</button>')
 $('size').value=width
 $('start').onclick=async()=>{
  encoding=true;width=+$('size').value
  const ctrl=new AbortController()
  $('dialog').onclose=()=>ctrl.abort()
  $('modal').innerHTML='<h3>导出中</h3><p id="progress">准备画面…</p><button id="abort">取消</button>'
  $('abort').onclick=()=>ctrl.abort()
  try{
   const result=await movie(d,width,x=>{$('progress').textContent=Math.round(x*100)+' %'},ctrl.signal)
   $('modal').innerHTML='<h3>导出完成</h3><p>已保存到 .lyriccanvas/exports/</p><a download href="'+result.url+'">'+result.name+'</a>'
  }catch(e){$('modal').textContent=e.message;toast(e.message)}
  finally{encoding=false;$('dialog').onclose=null}
 }
}
refresh()
if(['#director','#free'].includes(location.hash))$('direct').click()
