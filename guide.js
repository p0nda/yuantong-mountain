import {landmarks} from './landmarks.js'
import {walkStops} from './park.js'

// The grid has the same metre scale on both axes. Do not draw a park
// boundary by joining the peripheral points: the source only contains POIs.
export function mapSvg(route){
 const line=route.getSpacedPoints(750).map(p=>p.x.toFixed(1)+','+p.z.toFixed(1)).join(' ')
 return `<svg viewBox="-638 -405 988 699" xmlns="http://www.w3.org/2000/svg" aria-label="上北下南，网格间距100米">
 <defs><pattern id="grid" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M100 0H0V100" fill="none" stroke="#a1baa9" stroke-width="1.5"/></pattern></defs>
 <rect x="-638" y="-405" width="988" height="699" fill="#eef3ea"/>
 <rect x="-638" y="-405" width="988" height="699" fill="url(#grid)"/>
 <g fill="#2d524c" font-size="25"><text x="239" y="-342">↑ 北</text>
 <path d="M-582 218v12h100v-12" fill="none" stroke="#2d524c" stroke-width="4"/><text x="-578" y="264">100 m</text></g>
 <polyline class="walk" stroke="#987453" fill="none" stroke-width="4" stroke-dasharray="8 8" points="${line}"/>
 ${landmarks.map(p=>`<circle cx="${p.xy[0]}" cy="${p.xy[1]}" r="6" fill="#387864"><title>${p.name} · 表中第 ${p.row} 行</title></circle>`).join('')}
 <g fill="#3e5c50" font-size="23" stroke="#eef3ea" stroke-width="6" paint-order="stroke">
 <text x="-608" y="-39">会泽亭</text><text x="-459" y="-129">唐继尧墓</text><text x="-360" y="-363">斑马</text><text x="-290" y="-195">猛兽区</text>
 <text x="-380" y="6">鸟园</text><text x="98" y="-128">轩舜游乐园</text><text x="72" y="102">鹤鸣园</text><text x="98" y="32">明城墙残段</text></g>
 ${walkStops.map((s,i)=>`<g data-stop="${i}" transform="translate(${s.look})">
 <circle r="22" fill="${s.reference?'#15544c':'#ac5540'}" stroke="#fffdf2" stroke-width="3"/>
 <text fill="white" y="8" text-anchor="middle" font-size="24">${i+1}</text><title>${s.name}</title></g>`).join('')}
 <circle id="dot" r="11" stroke="#fff" stroke-width="4" fill="#1d67c0" pointer-events="none" visibility="hidden"/>
 </svg>`
}
export function measurements(root){
 const a=root.querySelector('#from'),b=root.querySelector('#to')
 const sorted=[...landmarks].sort((p,q)=>p.name.localeCompare(q.name,'zh'))
 for(const menu of [a,b])for(const p of sorted)menu.add(new Option(p.name,p.row))
 a.value=718;b.value=369
 const ring=()=>{const g=document.createElementNS('http://www.w3.org/2000/svg','circle');g.setAttribute('r',28);g.setAttribute('fill','none');g.setAttribute('stroke','#e09b27');g.setAttribute('stroke-width',4);g.setAttribute('pointer-events','none');root.querySelector('svg').append(g);return g}
 const rings=[ring(),ring()]
 const update=()=>{
  const [[x,z],[u,v]]=[a,b].map((m,i)=>{
   const p=landmarks.find(p=>p.row===Number(m.value))
   rings[i].setAttribute('cx',p.xy[0]);rings[i].setAttribute('cy',p.xy[1]);return p.xy
  })
  root.querySelector('output').textContent='两点直线约 '+Math.round(Math.hypot(x-u,z-v))+' 米'
 }
 a.onchange=b.onchange=update
 const toggle=root.querySelector('#measure')
 toggle.ontoggle=()=>{update();rings.forEach(g=>g.style.display=toggle.open?'':'none')}
 rings.forEach(g=>g.style.display='none')
 update()
}
