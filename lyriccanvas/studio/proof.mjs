import {render,visible} from './render.mjs'
import {end} from './model.mjs'
import {compile} from './director.mjs'

// Build the exact sheet that is attached to the local Codex invocation.
export async function proof(d,ids,plan,signal){
 const frames=plan?[.03,.33,.64,.94]:[.5]
 const w=plan?384:480,h=w*9/16,bar=24,cols=plan?4:Math.min(3,ids.length)
 const canvas=document.createElement('canvas')
 canvas.width=w*cols;canvas.height=(h+bar)*Math.ceil(frames.length*ids.length/cols)
 const g=canvas.getContext('2d'),errors=[]
 g.fillStyle='#141519';g.fillRect(0,0,canvas.width,canvas.height)
 g.font='16px monospace'
 let idx=0
 for(const id of ids){
  const shot=d.shots.find(s=>s.id===id)
  const code=plan?compile(plan.scenes.find(x=>x.id===id)):'// background'
  let failed=false
  for(const u of frames){
   signal?.throwIfAborted()
   const t=shot.start+(end(d,shot)-shot.start)*u
   const x=(idx%cols)*w,y=Math.floor(idx/cols)*(h+bar);idx++
   g.fillStyle='#f1ece4';g.fillText(id+'    '+t.toFixed(2)+' s',x+8,y+17)
   if(!failed){
    try{
     const frame=await render(d,t,w,shot,code,plan?visible:{text:false,fx:false})
     g.drawImage(frame,x,y+bar,w,h);frame.close()
    }catch(e){
     if(!plan)throw e
     failed=true;errors.push(id+' @ '+t.toFixed(2)+'s · '+e.message.slice(0,220))
    }
   }
   if(failed){
    g.fillStyle='#ff817b';g.fillText('RENDER ERROR',x+12,y+bar+40)
   }
  }
 }
 return {image:canvas.toDataURL('image/jpeg',.91),errors:errors.join('\n')}
}
export async function freeRequest(d,phase,ids,instruction,plan,sheet,signal){
 const res=await fetch('/free',{method:'POST',body:JSON.stringify({phase,ids,version:d.version,instruction,confirm:true,plan,...sheet}),signal})
 const value=await res.json()
 if(!res.ok)throw Error(value.error||'Codex 没有返回代码')
 return value
}
