import * as fs from 'node:fs'
import {join,resolve,extname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createServer} from 'node:http'
import {randomUUID} from 'node:crypto'
import {spawn} from 'node:child_process'
import {demo,mutate,replaceMedia,proposeBatch,end} from './studio/model.mjs'
import {brief,submit,choices,limits} from './studio/director.mjs'
import {generate} from './ai.mjs'
import {freeDirection} from './free.mjs'
const root=fileURLToPath(new URL('./studio/',import.meta.url))
const base=resolve('.lyriccanvas'), project=join(base,'project.json')
const media=join(base,'assets'),out=join(base,'exports')
for (const dir of [base,media,out]) fs.mkdirSync(dir,{recursive:true})
function read(){return JSON.parse(fs.readFileSync(project,'utf8'))}
const backup=join(base,'snapshots')
function update(change,reason){
 const lock=join(base,'write.lock')
 const fd=fs.openSync(lock,'wx')
 try{
   const d=fs.existsSync(project)?read():demo()
   const before=reason?JSON.stringify(d):null
   const history=d.checkpoints??[]
   change(d)
   if(reason){
    fs.mkdirSync(backup,{recursive:true})
    const time=Date.now(),name=time+'-'+randomUUID()+'.json'
    fs.writeFileSync(join(backup,name),before,{flag:'wx'})
    d.checkpoint={name,reason,time}
    d.checkpoints=[d.checkpoint,...history].slice(0,20)
   }
   const temp=project+'.tmp'
   fs.writeFileSync(temp,JSON.stringify(d,null,2))
   fs.renameSync(temp,project)
   return d
 }finally{fs.closeSync(fd);fs.unlinkSync(lock)}
}
if(!fs.existsSync(project))update(()=>{})
const [cmd='open',id,rev,file,label]=process.argv.slice(2)
const music=join(root,'assets/unread.wav')
function publicState(){
 const d=read()
 if(!d.audio&&fs.existsSync(music)) d.audio='unread.wav'
 return d
}
if(cmd==='brief'){
 console.log(JSON.stringify({...brief(publicState()),choices,limits},null,2))
}else if(cmd==='direct'){
 const plan=JSON.parse(fs.readFileSync(id,'utf8').replace(/^\uFEFF/,''))
 const d=update(d=>submit(d,{op:'saveDirection',plan},mutate),'保存导演稿')
 console.log('导演稿已送达',d.direction.scenes.length,'镜，尚未采用')
}else if(cmd==='inspect'){
 const d=publicState()
 for(const s of d.shots){
  delete s.past;delete s.future
  s.end=end(d,s)
  const levels=d.energy?.slice(Math.floor(s.start*10),Math.ceil(s.end*10))
  if(levels?.length)s.energyMean=Math.round(levels.reduce((a,b)=>a+b)/levels.length)/100
 }
 delete d.energy;delete d.checkpoints;delete d.checkpoint
 console.log(JSON.stringify(d,null,2))
}else if(cmd==='batch'){
 const items=JSON.parse(fs.readFileSync(id,'utf8').replace(/^\uFEFF/,''))
 const d=update(d=>proposeBatch(d,items))
 console.log('已提交候选',items.length,'工程版本',d.version)
}else if(cmd==='propose'){
 const code=fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'')
 const d=update(d=>mutate(d,{op:'propose',id,base:Number(rev),code,label}))
 console.log('已提交候选',id,'工程版本',d.version)
}else if(cmd==='open')await serve()
else throw Error('open | inspect | brief | direct <file.json> | batch <file.json> | propose <shot-id> <rev> <file.js> [label]')
async function body(req,limit=256000){
 const arr=[];let size=0
 for await(const buf of req){size+=buf.length;if(size>limit)throw Error('文件过大');arr.push(buf)}
 return Buffer.concat(arr)
}
function encode(args){
 return new Promise((ok,fail)=>{
  const proc=spawn('ffmpeg',['-hide_banner','-loglevel','error','-nostdin',...args],{windowsHide:true,stdio:['ignore','ignore','pipe']})
  let msg=''
  proc.stderr.on('data',x=>msg=(msg+x).slice(-600))
  proc.on('error',()=>fail(Error('请安装 FFmpeg 并加入 PATH')))
  proc.on('close',c=>c?fail(Error('编码失败 '+msg)):ok())
 })
}
const types={'.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.wav':'audio/wav','.mp3':'audio/mpeg','.m4a':'audio/mp4','.ogg':'audio/ogg','.mp4':'video/mp4','.html':'text/html','.css':'text/css','.mjs':'text/javascript'}
function sendFile(res,path){
 if(!fs.existsSync(path)){res.writeHead(404);res.end();return}
 res.setHeader('Content-Type',types[extname(path)]||'application/octet-stream')
 res.setHeader('Content-Length',fs.statSync(path).size)
 const stream=fs.createReadStream(path)
 stream.on('error',()=>res.destroy()).pipe(res)
 res.on('close',()=>stream.destroy())
}
async function serve(){
 let origin,generating=false
 const jobs=new Map()
 const server=createServer(async(req,res)=>{
  const reply=data=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data))}
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Cross-Origin-Resource-Policy','same-origin')
  try{
   if('http://'+req.headers.host!==origin||req.headers['sec-fetch-site']==='cross-site'||(req.method!=='GET'&&req.headers.origin!==origin)){res.writeHead(403);res.end();return}
   const {pathname:p,searchParams:q}=new URL(req.url,origin)
   if(req.method==='GET'){
    if(p==='/favicon.ico'){res.writeHead(204);res.end();return}
    if(p==='/state')return reply(publicState())
    if(p==='/version')return reply({version:read().version})
    if(/^\/media\/[a-f0-9-]+\.(png|jpg|webp|mp3|wav|m4a|ogg)$/.test(p))return sendFile(res,join(media,p.slice(7)))
    if(/^\/exports\/LC-[0-9-]+\.mp4$/.test(p))return sendFile(res,join(base,p.slice(1)))
    if(!['/','/app.mjs','/model.mjs','/rhythm.mjs','/director.mjs','/board.mjs','/proof.mjs','/board.css','/style.css','/render.mjs','/worker.mjs','/assets/unread.png','/assets/unread.wav'].includes(p)){res.writeHead(404);res.end();return}
    res.setHeader('Content-Security-Policy',p==='/worker.mjs'?"default-src 'none'; script-src 'unsafe-eval'; connect-src 'none'; worker-src 'none'":"default-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
    return sendFile(res,join(root,p==='/'?'index.html':p.slice(1)))
   }
   if(req.method!=='POST')throw Error('无效请求')
   if(p==='/generate'||p==='/free'){
    const a=JSON.parse((await body(req,p==='/free'?8*1024*1024:10000)).toString())
    const d=publicState()
    if(a.version!==d.version||a.confirm!==true)throw Error('请重新确认当前工程')
    if(generating)throw Error('正在生成另一份导演稿')
    generating=true
    const controller=new AbortController()
    res.on('close',()=>controller.abort())
    try{
     const plan=p==='/free'?await freeDirection(d,a,controller.signal):await generate(d,a.instruction,controller.signal)
     if(read().version!==d.version)throw Error('生成期间工程已变更，请重新生成')
     return reply(plan)
    }finally{generating=false}
   }
   if(p==='/direction'){
    const a=JSON.parse((await body(req,4*1024*1024)).toString())
    update(d=>submit(d,a,mutate),a.op==='saveDirection'?'保存导演稿':a.op==='stageDirection'?'生成导演候选':'采用导演稿')
    return reply(publicState())
   }
   if(p==='/change'){
    const a=JSON.parse((await body(req)).toString())
    const reason=new Map([['arrange','重排分镜'],['tempo','调整节拍'],['split','拆分镜头'],['trim','调整切点'],['line','编辑歌词']]).get(a.op)
    update(d=>mutate(d,a),reason);return reply(publicState())
   }
   if(p==='/restore'){
    const {version,name}=JSON.parse((await body(req)).toString())
    update(d=>{
     if(d.version!==version||!/^\d+-[a-f0-9-]+\.json$/.test(name)||!d.checkpoints?.some(c=>c.name===name))throw Error('工程或快照已变化')
     const prev=JSON.parse(fs.readFileSync(join(backup,name),'utf8'))
     const old=new Map(d.shots.map(s=>[s.id,s]))
     for(const s of d.shots)if(s.locked&&!prev.shots.some(t=>JSON.stringify(t)===JSON.stringify(s)))throw Error('请先解锁变化的镜头')
     for(const s of prev.shots)s.rev=Math.max(s.rev,old.get(s.id)?.rev??0,d.version)+1
     if(prev.direction?.version===prev.version)prev.direction.version=d.version+1
     prev.version=d.version+1
     for(const key of Object.keys(d))delete d[key]
     Object.assign(d,prev)
    },'恢复快照');return reply(publicState())
   }
   if(p==='/import'){
    const ext=q.get('ext'),kind=q.get('kind')
    if(!({audio:['mp3','wav','m4a','ogg'],image:['png','jpg','webp'],lrc:['lrc']}[kind]?.includes(ext)))throw Error('不支持的格式')
    let buf=await body(req,kind==='lrc'?250000:100*1024**2+50000)
    let analysis
    if(kind==='audio'&&q.has('analysis')){
     const split=buf.indexOf(10)
     if(split<0||split>50000)throw Error('音频分析数据无效')
     analysis=JSON.parse(buf.subarray(0,split).toString())
     buf=buf.subarray(split+1)
    }
    if(buf.length>100*1024**2)throw Error('文件过大')
    const name=randomUUID()+'.'+ext
    update(d=>{
     if(d.version!==Number(q.get('v')))throw Error('工程变化，请重新选择')
     if(kind==='image')mutate(d,{op:'image',id:q.get('id'),base:Number(q.get('rev')),value:name})
     else replaceMedia(d,kind,kind==='lrc'?buf.toString('utf8'):name,Number(q.get('duration')),analysis)
     if(kind!=='lrc')fs.writeFileSync(join(media,name),buf,{flag:'wx'})
    },kind==='audio'?'更换音乐':kind==='lrc'?'导入歌词':null);return reply(publicState())
   }
   if(p==='/begin'){
    const d=publicState()
    if(d.version!==Number(q.get('v')))throw Error('工程已更新')
    const key=randomUUID()
    const input=join(out,key+(q.get('mode')==='avc'?'.h264':'.mjpg'))
    jobs.set(key,{d,input,seq:0});return reply({key})
   }
   const key=q.get('key'),job=jobs.get(key)
   if(!job)throw Error('导出任务不存在')
   if(p==='/frames'){
    if(Number(q.get('seq'))!==job.seq)throw Error('帧顺序错误')
    fs.appendFileSync(job.input,await body(req,32*1024**2));job.seq++;return reply({ok:true})
   }
   if(p==='/finish'||p==='/cancel'){
    jobs.delete(key)
    const {d,input}=job
    try{
     if(p==='/cancel')return reply({cancelled:true})
     const name='LC-'+Date.now()+'.mp4'
     const avc=input.endsWith('.h264')
     const track=d.audio==='unread.wav'?music:d.audio?join(media,d.audio):null
     await encode(['-r','30','-f',avc?'h264':'mjpeg','-i',input,...(track?['-i',track,'-map','0:v','-map','1:a','-c:a','aac','-b:a','192k']:[]),
      '-c:v',...(avc?['copy']:['libx264','-preset','veryfast','-crf','17','-pix_fmt','yuv420p']),'-t',String(d.duration),'-movflags','+faststart',join(out,name)])
     return reply({url:'/exports/'+name,name})
    }finally{fs.rmSync(input,{force:true})}
   }
   throw Error('无效路径')
  }catch(err){res.statusCode=409;reply({error:err.message})}
 })
 server.listen(Number(process.env.LC_PORT||0),'127.0.0.1',()=>{
  origin='http://127.0.0.1:'+server.address().port
  console.log(origin)
 })
}
