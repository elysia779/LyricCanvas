// Draw only. The worker has no DOM, and the server denies network requests from it.
const images=new Map(), programs=new Map()
const clamp=x=>Math.min(1,Math.max(0,x)),smooth=x=>clamp(x)**2*(3-2*clamp(x))
const rand=i=>Math.abs(Math.sin(i*73.31+98.12)*4356.89)%1
const W=1920,H=1080,red='#e43832',ink='#19181d',paper='#f7efe6'
function draw(canvas,shot,t,dur,bpm,lyric,visible,offset,energy){
 const g=canvas.getContext('2d',{alpha:false})
 g.scale(canvas.width/W,canvas.height/H)
 const local=t-shot.start,u=clamp(local/dur),beat=(t-offset)*bpm/60,text=shot.text
 const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)}
 const label=(value,x,y,px,c=ink,font='Yu Mincho, SimSun, serif')=>{
  g.fillStyle=c;g.textAlign='center';g.textBaseline='middle'
  g.font='bold '+px+'px '+font;g.fillText(value,x,y,W*.9)
 }
 function art(){
  rect(0,0,W,H,paper)
  if(shot.image){
    const a=images.get(shot.image),k=Math.max(W/a.width,H/a.height)
    g.drawImage(a,(W-a.width*k)/2,(H-a.height*k)/2,a.width*k,a.height*k)
  }else if(shot.tile>=0){
    const a=images.get('sheet'),w=a.width/2,h=a.height/2
    g.drawImage(a,shot.tile%2*w+2,Math.floor(shot.tile/2)*h+2,w-4,h-4,0,0,W,H)
  }
 }
 function vertical(value,{x=.84,size=126,erase=false,hold=.5}={}){
   const chars=Array.from(value),n=chars.length
   size=Math.min(size,760/Math.max(1,n))
   const step=size*1.12,top=H/2-n*step/2-40
   let y=top
   chars.forEach((c,i)=>{
     const enter=smooth((u*dur-i*.11)/.32)
     const leave=erase?smooth((u-.30-(n-i-1)*.115-(i===0?hold*60/bpm/dur:0))/.13):0
     const a=enter*(1-leave)
     if(a>0){g.globalAlpha=a;label(c,x*W+50*leave,top+(i+.5)*step+24*(1-enter),size);y+=step*a}
   })
   g.globalAlpha=.6+.4*Math.cos(t*6)**2
   rect(x*W+size*.62,y-size,8,size,red);g.globalAlpha=1
 }
 function thread(h){
  const x=1560*smooth(u*4),y=H*h
  g.beginPath();g.moveTo(0,y);g.bezierCurveTo(450,y-20*Math.cos(t),x*.67,y+28*Math.sin(t*1.7),x,y)
  g.strokeStyle=red;g.lineWidth=3;g.stroke()
  for(let i=0;i<51;i++){
    const p=(rand(i)+u*.8)%1
    g.save();g.translate(x-410+p*570,y-(p**2)*260*(rand(i+16)-.38))
    g.rotate(p*8+4*i);g.globalAlpha=Math.sin(p*Math.PI)
    const k=4+rand(i+75)*19
    g.fillStyle=i%3?ink:red;g.beginPath();g.moveTo(0,0);g.lineTo(k,k*.45);g.lineTo(-k*.7,k*.65);g.fill();g.restore()
  }
 }
 function embers(n){
  for(let i=0;i<n;i++){
    const p=(rand(i+16)+t*(.02+.02*rand(i)))%1
    g.globalAlpha=.65*Math.sin(Math.PI*p)
    const k=1+6*rand(7*i);rect(rand(i)*W+45*Math.sin(t+i),H*(1-p),k,k,i%4?paper:red)
  }g.globalAlpha=1
 }
 function caption(words,x,y,{start=0,duration=.2}={}){
  if(!visible.text)return
  g.globalAlpha=smooth((u-start)/Math.max(.001,duration))
  g.shadowColor='#18171c';g.shadowBlur=10;label(words,W*x,H*y,87,paper);g.shadowBlur=0;g.globalAlpha=1
 }
 function letters(value=text){
  for(let i=0;i<9;i++){
    g.save();g.translate(220*i+60,560+(i%2?1:-1)*(u-.5)*880);g.rotate((i%3-1)*.10)
    if(visible.text)for(let j=0;j<6;j++)label(Array.from(value+'  ')[j%(value.length+2)]||'',0,(j-3)*155,124,i===5?red:ink)
    g.restore()
  }
 }
 function typebox(){
  rect(350,400,1220,234,'#161419df')
  const a=Array.from(text).slice(0,Math.ceil(u*6))
  if(visible.text)label(a.join(''),940,520,94,paper)
  if(beat%1<.65)rect(980+48*a.length,462,6,108,red)
 }
 function reveal(){rect(W*smooth(u*3),0,W,H,ink)}
 function fadeOut(){g.globalAlpha=smooth((u-.72)/.28);rect(0,0,W,H,ink);g.globalAlpha=1}
 function shutter(){
   for(let i=0;i<12;i++){
    const v=smooth((u-.32-i*.019)*2.7);rect(0,i*90,W*v,91,ink)
    rect(W*v-5,i*90,5,91,red)
   }
 }
 function camera(mode){
  if(mode==='定镜')return
  const p=smooth(u),dir=mode==='向左横移'?-1:mode==='向右横移'?1:0
  const pulse=Math.exp(-6*(beat-Math.floor(beat)))*(.012+.025*energy)
  const zoom=dir?1.16:mode==='拉远'?1.18-.18*p:1+.17*p+(mode==='脉冲推进'?pulse:0)
  const x=dir?W*.5:shot.tile===0?W*.35:W*.56,y=H*.46
  g.save();g.translate(x+dir*(p-.5)*W*.14,y);g.scale(zoom,zoom);g.translate(-x,-y);art();g.restore()
 }
 function motif(mode){
  if(mode==='光尘')return embers(62)
  if(mode==='红线')return thread(.68)
  if(mode==='无')return
  g.save()
  if(mode==='信号波'){
   const q=beat-Math.floor(beat)
   for(let i=0;i<116;i++){
    const amp=(18+energy*110+32*Math.exp(-5*q))*(.5+.5*Math.cos(i*.19-t*4))*(.3+rand(i))
    g.globalAlpha=.28+.6*Math.sin(Math.PI*i/116)
    rect(210+i*13,780-amp,5,2*amp,i%7?paper:red)
   }
  }else if(mode==='涟漪'){
   for(let i=0;i<4;i++){
    const p=(beat/5+i/4+10)%1
    g.globalAlpha=(1-p)**2*.9;g.lineWidth=2+energy*6;g.strokeStyle=i%2?paper:red
    g.beginPath();g.ellipse(930,590,970*p,440*p,-.12,0,Math.PI*2);g.stroke()
   }
  }else if(mode==='纸屑'){
   for(let i=1;i<=80;i++){
    const p=(rand(i)+t*(.09+.05*rand(i+80)))%1,z=rand(i*4)
    g.save();g.translate(W*(.77+.18*rand(i+3)-p*.49)+80*Math.sin(i+4*p),H*(1.14-p*1.35)+40*Math.cos(i+8*p))
    g.rotate(7*p+i);g.scale(.4+z,Math.cos(i+8*p))
    g.globalAlpha=Math.sin(p*Math.PI)*.8;rect(-11,-4,22,8,i%3?red:ink);g.restore()
   }
  }
  g.restore()
 }
 function kinetic(mode,value){
  if(!visible.text||!value||mode==='留白')return
  if(mode==='字阵')return letters(value)
  if(mode==='竖排'||mode==='逐字消隐')return vertical(value,{erase:mode==='逐字消隐',hold:.5,size:118})
  if(mode==='打字'){
   const chars=Array.from(value),n=Math.min(chars.length,Math.floor(u*1.6*(chars.length+1)))
   const size=Math.min(86,1160/chars.length)
   rect(300,410,1320,220,'#161419db')
   label(chars.slice(0,n).join(''),934,519,size,paper)
   if(beat%1<.62)rect(964+size*n/2,519-size*.62,5,1.24*size,red)
  }else caption(value,.5,.47,{start:.32,duration:.54})
 }
 function transition(mode){
  if(mode==='直切')return
  const p=smooth((local-dur+Math.min(.62,dur*.35))/Math.min(.62,dur*.35))
  if(p<=0)return
  g.save()
  if(mode==='淡黑'){g.globalAlpha=p;rect(0,0,W,H,ink)}
  if(mode==='翻页'){
   rect(W*(1-p),0,W*p,H,paper);rect(W*(1-p)-10,0,10,H,red)
  }
  if(mode==='收束'){
   rect(0,0,W,H*p*.5,ink);rect(0,H*(1-p*.5),W,H*p*.5,ink)
  }
  if(mode==='快门')for(let i=0;i<12;i++)rect(i*160,0,161,H*clamp(p*1.4-i*.036),ink)
  g.restore()
 }
 art()
 const fx=f=>visible.fx?f:()=>{}
 const api={g,W,H,t,local,u,beat,bpm,energy,lyric:lyric??'',text,dur,rand,clamp,smooth,art,red,ink,paper,label,rect,
  camera,kinetic,motif:fx(motif),transition:fx(transition),
  vertical:visible.text?vertical:()=>{},caption,thread:fx(thread),embers:fx(embers),letters,typebox,
  reveal:fx(reveal),fadeOut:fx(fadeOut),shutter:fx(shutter)}
 if(!programs.has(shot.code)){
   if(programs.size>60)programs.clear()
   programs.set(shot.code,new Function(...Object.keys(api),'"use strict";\n'+shot.code))
 }
 g.save();programs.get(shot.code)(...Object.values(api));g.restore()
 if(lyric&&visible.text){
   g.shadowColor='#000';g.shadowBlur=8;rect(0,942,W,90,'#11111799')
   label(lyric,W/2,986,50,'white','Microsoft YaHei, sans-serif')
 }
}
self.onmessage=({data:m})=>{
 if(m.image){images.set(m.key,m.image);return}
 try{
  const canvas=new OffscreenCanvas(m.w,m.w*9/16)
  draw(canvas,m.shot,m.t,m.dur,m.bpm,m.lyric,m.visible,m.offset,m.energy)
  const frame=canvas.transferToImageBitmap()
  self.postMessage({id:m.id,frame},[frame])
 }catch(e){self.postMessage({id:m.id,error:e.message})}
}
