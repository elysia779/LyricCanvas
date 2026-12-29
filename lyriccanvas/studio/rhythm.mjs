// 10 ms transient envelope. Fit a single tempo and phase, or leave the grid unset.
export function analyze(samples,rate){
 const n=Math.ceil(samples.length*100/rate),levels=[],attacks=[]
 let peak=0,prev=0,high=0
 for(let i=0;i<n;i++){
  const from=Math.floor(i*rate/100),to=Math.min(samples.length,Math.floor((i+1)*rate/100))
  let power=0,diff=0
  for(let k=from;k<to;k++){
   const x=samples[k]
   power+=x*x;diff+=(x-prev)**2;prev=x
  }
  const rms=Math.sqrt(power/(to-from)),edge=Math.sqrt(diff/(to-from))
  levels.push(rms);peak=Math.max(peak,rms)
  attacks.push(Math.max(0,rms-(levels[i-1]||0))+Math.max(0,edge-high))
  high=edge
 }
 const energy=[]
 for(let i=0;i<n;i+=10)energy.push(Math.round(100*Math.max(...levels.slice(i,i+10))/(peak||1)))
 const result={energy,bpm:null,offset:0}
 const hits=[]
 for(let i=0;i<n;i++){
  if(attacks[i]<Math.max(.0005,peak*.04)||attacks[i]!==Math.max(...attacks.slice(Math.max(0,i-6),i+7)))continue
  hits.push([i,attacks[i]])
 }
 if(hits.length<5)return result
 const votes=new Float64Array(181)
 for(let i=0;i<hits.length;i++){
  for(let j=i+1;j<hits.length;j++){
   const gap=hits[j][0]-hits[i][0]
   if(gap>100)break
   const bpm=Math.round(6000/gap)
   if(bpm<=180)votes[bpm]+=Math.sqrt(hits[i][1]*hits[j][1])/(j-i)
  }
 }
 const best=votes.indexOf(Math.max(...votes))
 if(!best)return result
 const points=hits.sort((a,b)=>b[1]-a[1]).slice(0,Math.max(12,Math.ceil(n/50)))
 let score=0,tempo,phase
 const increment=Math.min(.05,2000/n)
 for(let b=Math.max(60,best-5);b<=Math.min(180,best+5);b+=increment){
  let x=0,y=0,w=0
  for(const [k,v] of points){
   const angle=k*b*Math.PI/3000
   x+=v*Math.cos(angle);y+=v*Math.sin(angle);w+=v
  }
  const strength=Math.hypot(x,y)/w
  if(strength>score){
   score=strength;tempo=b;phase=(Math.atan2(y,x)/(2*Math.PI)+1)%1
  }
 }
 if(score<.38)return result
 result.bpm=+tempo.toFixed(2)
 result.offset=phase>.98?0:+(phase*60/tempo).toFixed(3)
 return result
}

export function energyAt(d,t){
 const levels=d.energy
 if(!levels?.length)return 0
 const pos=t*10,i=Math.floor(pos),a=levels[i]??levels.at(-1)
 return (a+((levels[i+1]??a)-a)*(pos-i))/100
}

// Prefer sung line starts near the target, then strong beats. Avoid tiny final clips.
export function plan(d,bpm,offset,beats){
 if(!Number.isFinite(bpm)||bpm<30||bpm>300||!Number.isFinite(offset)||offset<0||offset>5||![4,8,16].includes(beats))throw Error('请检查 BPM、起拍和镜长')
 const step=60/bpm,span=Math.max(step*beats,d.duration/100),cuts=[0]
 const grid=t=>offset+Math.round((t-offset)/step)*step
 while(cuts.length<120){
  const prev=cuts.at(-1),target=prev+span
  if(target>d.duration-span*.55)break
  const candidates=[grid(target)]
  for(const row of d.lyrics){
   if(row.text&&Math.abs(row.t-target)<=span*.27)candidates.push(row.t)
  }
  const score=(x,i)=>Math.abs(x-target)/span-(i ? .32 : 0)-energyAt(d,x)*.1
  const order=candidates.map((x,i)=>({x,rank:score(x,i)})).sort((a,b)=>a.rank-b.rank)
  let cut=order[0].x
  if(Math.abs(grid(cut)-cut)<.09)cut=grid(cut)
  if(cut-prev<.4||d.duration-cut<Math.max(.4,span*.4))break
  cuts.push(+cut.toFixed(3))
 }
 return cuts
}

export function storyboard(d,{bpm,offset,beats}){
 const cuts=plan(d,bpm,offset,beats)
 return cuts.map((start,i)=>{
  const stop=cuts[i+1]??d.duration
  const src=d.shots[i%d.shots.length]
  const line=d.lyrics.find(l=>l.text&&l.t>=start-.09&&l.t<stop-.09)
  const name=Array.from(line?.text||(!i?'序幕':i===cuts.length-1?'尾声':'段落 '+(i+1))).slice(0,12).join('')
  const motion=[
   'reveal()\nembers(32)',
   'thread(.68)\nembers(12)',
   'embers(52)\nthread(.34)',
   'embers(24)'
  ][i%4]
  const code=motion+'\n// 音量驱动的光晕\ng.globalAlpha = energy * .18\nrect(0, 0, W, H, paper)\ng.globalAlpha = 1'+(i===cuts.length-1?'\nfadeOut()':'')
  return {id:'p'+(d.version+1)+'s'+(i+1),rev:0,start,name,code,text:line?.text.slice(0,120)||'',
   image:src.image??null,tile:src.tile<0?2:src.tile,past:[],future:[],locked:false,note:'',candidate:null}
 })
}
