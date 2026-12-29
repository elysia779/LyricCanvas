import {at,end} from './model.mjs'
import {energyAt} from './rhythm.mjs'
let worker, counter=0
const requests=new Map(),loaded=new Map()
export const visible={text:true,fx:true}
function boot(){
 worker=new Worker('worker.mjs',{type:'module'})
 worker.onmessage=({data:m})=>{
   const entry=requests.get(m.id)
   if(!entry){m.frame?.close();return}
   clearTimeout(entry.timer);requests.delete(m.id)
   if(m.error)entry.reject(Error(m.error));else entry.resolve(m.frame)
 }
 worker.onerror=e=>reset(e.message)
}
function reset(reason){
 worker.terminate();loaded.clear()
 for(const r of requests.values()){clearTimeout(r.timer);r.reject(Error(reason))}
 requests.clear();boot()
}
boot()
function load(key){
 if(!loaded.has(key))loaded.set(key,(async()=>{
   const blob=await (await fetch(key==='sheet'?'/assets/unread.png':'/media/'+key)).blob()
   const image=await createImageBitmap(blob)
   worker.postMessage({image,key},[image])
 })())
 return loaded.get(key)
}
export async function render(d,t,w,shot=at(d,t),code=shot.code,layers=visible){
 await load(shot.image||'sheet')
 const id=++counter
 return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reset('镜头运行超时，已停止绘制'),5000)
   requests.set(id,{resolve,reject,timer})
   worker.postMessage({id,t,w,shot:{...shot,past:[],future:[],candidate:null,code},
    dur:end(d,shot)-shot.start,bpm:d.bpm,offset:d.offset||0,energy:energyAt(d,t),lyric:d.lyrics.findLast(l=>l.t<=t)?.text,visible:layers})
 })
}
export async function paint(canvas,...args){
 const frame=await render(...args)
 canvas.getContext('2d').drawImage(frame,0,0,canvas.width,canvas.height)
 frame.close()
}
export async function api(path,data){
 const res=await fetch('/'+path,data===undefined?{}:{method:'POST',body:data instanceof Blob?data:JSON.stringify(data)})
 const j=await res.json()
 if(!res.ok)throw Error(j.error||'请求失败')
 return j
}
export async function movie(d,w,progress,signal){
 const cfg={codec:'avc1.640028',width:w,height:w*9/16,framerate:30,bitrate:w===1920?12000000:6500000,latencyMode:'realtime',avc:{format:'annexb'}}
 const avc=window.VideoEncoder&&(await VideoEncoder.isConfigSupported(cfg)).supported
 let chunks=[],seq=0,encoder,error
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=cfg.height
 const {key}=await api('begin?v='+d.version+'&mode='+(avc?'avc':'jpeg'),{})
 const total=Math.ceil(d.duration*30)
 try{
  if(avc){
   encoder=new VideoEncoder({output:chunk=>{
     const bytes=new Uint8Array(chunk.byteLength);chunk.copyTo(bytes);chunks.push(bytes)
   },error:e=>error=e})
   encoder.configure(cfg)
  }
  for(let i=0;i<total;i++){
   if(signal.aborted)throw Error('已取消')
   const frame=await render(d,i/30,w)
   if(avc){
    const vf=new VideoFrame(frame,{timestamp:Math.round(i*1e6/30)})
    encoder.encode(vf,{keyFrame:i%60===0});vf.close()
   }else{
    canvas.getContext('2d').drawImage(frame,0,0)
    chunks.push(await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.96)))
   }
   frame.close()
   if(i%15===14||i===total-1){
    if(error)throw error
    if(avc)await encoder.flush()
    await api('frames?key='+key+'&seq='+seq++,new Blob(chunks));chunks=[]
    progress((i+1)/total)
   }
  }
  return await api('finish?key='+key,{})
 }catch(e){await api('cancel?key='+key,{}).catch(()=>{});throw e}
 finally{if(encoder&&encoder.state!=='closed')encoder.close()}
}
