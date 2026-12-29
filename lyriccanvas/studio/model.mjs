import {storyboard} from './rhythm.mjs'
const labels=['光标','字里行间','输入框','未发送','离线','回声']
const words=['カーソル','行間に','入力欄','未送信','オフライン','エコー']
const scripts=[
  'reveal()\ncaption("未  読", 0.73, 0.45)\nembers(38)',
  'letters()\nthread(0.63)',
  'typebox()\nembers(12)',
  'vertical(text, { x: 0.84, size: 126 })\nthread(0.77)\nembers(18)',
  'shutter()\ncaption(text, 0.5, 0.54)\nembers(48)',
  'embers(72)\ncaption("未  読", 0.26, 0.46)\nfadeOut()'
]
export function demo(){
 const cuts=[0,4,9,13,19,25,30]
 const shots=labels.map((name,i)=>({
   name,id:'s'+(i+1),rev:0,start:cuts[i],tile:[1,-1,2,0,1,3][i],locked:i===5,
   text:words[i],code:scripts[i],past:[],future:[],note:'',candidate:null
 }))
 shots[3].candidate={code:scripts[3].replace('size: 126','size: 126, erase: true, hold: 0.5'),label:'示例方案 · 回退半拍'}
 shots[3].note='让文字逐个退回光标，最后一个字停半拍。'
 return {name:'未读',schema:1,version:0,duration:30,shots,lyrics:[],audio:null,bpm:96}
}
export function at(d,t){return d.shots.findLast(s=>s.start<=t)??d.shots[0]}
export function end(d,s){return d.shots[d.shots.indexOf(s)+1]?.start??d.duration}
export function parseLrc(source){
 const rows=[]
 const offset=Number(source.match(/\[offset:([+-]?\d+)\]/i)?.[1]||0)/1000
 for(const line of source.split(/\r?\n/)){
   const re=/\[(\d+):(\d+(?:\.\d+)?)\]/g
   const text=line.replace(re,'').trim()
   for(const m of line.matchAll(re)){
    const t=Math.max(0,60*Number(m[1])+Number(m[2])-offset)
    if(Number.isFinite(t))rows.push({t:+t.toFixed(4),text})
   }
 }
 return rows.sort((a,b)=>a.t-b.t)
}
function requireThat(v,msg){if(!v) throw new Error(msg)}
const snapshot=s=>({code:s.code,text:s.text,tile:s.tile,image:s.image??null})
function push(stack,s){stack.push(snapshot(s));if(stack.length>20)stack.shift()}
export function mutate(d,a){
 if(['arrange','tempo','line','unlockAll','split','trim'].includes(a.op)){
  requireThat(a.version===d.version,'工程已变化，请重新操作')
  if(a.op==='unlockAll'){
   for(const s of d.shots)if(s.locked){s.locked=false;s.rev++}
  }else if(a.op==='line'){
   const row=d.lyrics[a.index]
   requireThat(row&&Number.isInteger(a.index)&&typeof a.value==='string'&&a.value.length<=500,'歌词无效')
   const stop=d.lyrics[a.index+1]?.t??d.duration
   for(const s of d.shots)if(s.start<stop&&end(d,s)>row.t){
    requireThat(!s.locked,'这句歌词覆盖了锁定镜头');s.rev++
   }
   row.text=a.value
  }else if(a.op==='trim'||a.op==='split'){
   const i=d.shots.findIndex(s=>s.id===a.id),s=d.shots[i],left=d.shots[i-1]
   requireThat(s&&!s.locked,'请先解锁当前镜头')
   const split=a.op==='split'
   requireThat(split||left&&!left.locked,'需要可编辑的上一镜')
   requireThat(Number.isFinite(a.time)&&a.time-(split?s:left).start>=.2&&end(d,s)-a.time>=.2,'切点两侧各需保留至少 0.2 秒')
   if(split){
    requireThat(d.shots.length<200,'最多支持 200 个镜头')
    d.shots.splice(i+1,0,{...s,id:'cut'+(d.version+1),rev:0,name:s.name.slice(0,15)+' · 后段',start:a.time,
     past:[],future:[],candidate:null,note:'',pending:false})
   }else{left.rev++;s.start=a.time}
   s.rev++
  }else{
   requireThat(!d.shots.some(s=>s.locked),'请先解锁所有分镜')
   const shots=storyboard(d,a)
   if(a.op==='arrange')d.shots=shots
   else for(const s of d.shots)s.rev++
   d.bpm=a.bpm;d.offset=a.offset;d.tempoSource='confirmed'
  }
  d.version++;return d
 }
 const s=d.shots.find(x=>x.id===a.id)
 requireThat(s && s.rev===a.base,'版本已变化，刷新后再试')
 if(a.op==='lock') s.locked=!s.locked
 else {
   requireThat(!s.locked,'这个镜头已锁定')
   switch(a.op){
    case 'request':
     requireThat(typeof a.note==='string'&&a.note.trim()&&a.note.length<=2000,'请输入修改要求')
     s.note=a.note.trim();s.candidate=null;s.pending=true;break
    case 'propose': case 'edit': case 'accept': {
     const value=a.op==='accept'?s.candidate:a
     requireThat(typeof value?.code==='string'&&value.code.trim()&&value.code.length<=16000,'需要有效的镜头代码')
     if(a.op==='propose'){
       s.candidate={code:a.code,label:String(a.label||'新提案').slice(0,80)}
     }else{
       push(s.past,s);s.code=value.code;s.future=[];s.candidate=null
     }
     s.pending=false;break
    }
    case 'undo':case 'redo':{
     const [from,to]=a.op==='undo'?[s.past,s.future]:[s.future,s.past]
     requireThat(from.length,'没有可恢复的版本')
     push(to,s);Object.assign(s,from.pop());s.pending=false;s.candidate=null;break
    }
    case 'discard':s.pending=false;s.candidate=null;break
    case 'image':case 'text':
     requireThat(typeof a.value==='string'&&a.value.length<=120,'字段过长')
     if(a.op==='image')requireThat(/^[a-f0-9-]+\.(png|jpg|webp)$/.test(a.value),'图片无效')
     push(s.past,s);s.future=[];s[a.op]=a.value;s.pending=false;s.candidate=null;break
    default: throw new Error('未知修改')
   }
 }
 s.rev++;d.version++;return d
}
export function replaceMedia(d,field,value,duration,analysis={}){
 requireThat(!d.shots.some(s=>s.locked),'全局换歌或歌词会影响已锁镜头，请先解锁')
 if(field==='audio'){
   requireThat(Number.isFinite(duration)&&duration>=3&&duration<=900,'支持 3 秒到 15 分钟的音频')
   const {bpm,offset=0,energy=[]}=analysis
   requireThat((bpm==null||Number.isFinite(bpm)&&bpm>=60&&bpm<=180)&&Number.isFinite(offset)&&offset>=0&&offset<=1,'音频分析结果无效')
   requireThat(Array.isArray(energy)&&energy.length<=9001&&energy.every(e=>Number.isInteger(e)&&e>=0&&e<=100),'音量数据无效')
   d.bpm=bpm??96;d.offset=offset;d.energy=energy;d.tempoSource=bpm?'estimated':'unknown'
   for(const s of d.shots)s.start=s.start/d.duration*duration
   d.duration=duration;d.audio=value;d.lyrics=[]
 }else{
   const rows=parseLrc(value).filter(l=>l.t<d.duration)
   requireThat(rows.length>0&&rows.length<5000,'请导入带时间戳的 LRC')
   d.lyrics=rows
 }
 for(const s of d.shots)s.rev++
 d.version++
}

export function proposeBatch(d,items){
 requireThat(Array.isArray(items)&&items.length&&items.length<=200,'需要候选列表')
 const next=structuredClone(d),seen=new Set()
 for(const item of items){
  requireThat(!seen.has(item.id),'镜头重复')
  seen.add(item.id)
  mutate(next,{...item,op:'propose',base:item.rev})
 }
 Object.assign(d,next)
}
