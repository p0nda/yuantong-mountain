// Audio is opt-in. The walking cadence also drives the eye-height motion.
export function parkSound(button){
 const forest=new Audio()
 forest.loop=true
 forest.preload='none'
 forest.src=import.meta.env.BASE_URL+'forest/ambience.mp3'
 forest.volume=.42
 let context,gravel,enabled=false,lastFoot=0
 function status(value){
  enabled=value
  button.setAttribute('aria-pressed',String(enabled))
  button.title=enabled?'关闭环境音':'开启环境音'
  button.setAttribute('aria-label',button.title)
 }
 status(false)
 button.onclick=async()=>{
  if(enabled){forest.pause();status(false);return}
  if(!context&&window.AudioContext){
   context=new AudioContext()
   gravel=context.createBuffer(1,Math.round(.22*context.sampleRate),context.sampleRate)
   const data=gravel.getChannelData(0)
   for(let i=0;i<data.length;i++){
    const t=i/context.sampleRate
    data[i]=(Math.random()*2-1)*Math.min(1,350*t)*(Math.exp(-t*36)+.31*Math.exp(-Math.abs(t-.074)*54))
   }
  }
  try{
   if(context)await context.resume()
   await forest.play()
   status(true)
  }catch{status(false);button.title='声音加载失败，点击重试'}
 }
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden)forest.pause()
  else if(enabled)forest.play().catch(()=>status(false))
 })
 return phase=>{
  const foot=Math.floor(phase)
  if(!enabled||!context||document.hidden||lastFoot===foot)return
  lastFoot=foot
  const src=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain()
  src.buffer=gravel;src.playbackRate.value=.86+Math.random()*.23
  filter.frequency.value=580+Math.random()*260
  gain.gain.value=.104
  src.connect(filter).connect(gain).connect(context.destination)
  src.start()
 }
}
