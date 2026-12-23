const num=v=>v==null?'—':v.toLocaleString('en-US')
const day=(s,long=true)=>new Date(s+'T00:00:00Z').toLocaleDateString('en-US',{month:'short',...(long?{day:'numeric'}:{}),year:'numeric',timeZone:'UTC'})
export function plot(rows){
 if(rows.length<3)return ''
 const points=rows.slice().reverse().map(([s,n])=>({t:Date.parse(s),date:s,n}))
 const peak=Math.max(...points.map(p=>p.n))
 const start=points[0].t,span=points.at(-1).t-start
 if(!span||!peak)return ''
 const height=136
 const x=p=>72+438*(p.t-start)/span,y=p=>height+14-height*p.n/peak
 const guides=[peak,0.5*peak,0].map(n=>'<text x="65" y="'+(y({n})+5)+'" text-anchor="end">'+num(Math.round(n))+'</text><path d="M72 '+y({n})+'h438" stroke="#dce6ed"/>').join('')
 const line=points.map((p,i)=>{
  const prev=points[i-1]
  return (i?'<path stroke="#087a70" stroke-width="2.4" '+(p.t-prev.t>600*86400000?'stroke-dasharray="3 6"':'')+' d="M'+x(prev)+' '+y(prev)+'L'+x(p)+' '+y(p)+'"/>':'')+
   '<circle cx="'+x(p)+'" cy="'+y(p)+'" r="3.6" fill="#087a70" stroke="white" stroke-width="1"><title>'+day(p.date)+' · '+num(p.n)+' connections</title></circle>'
 }).join('')
 const labels=[points[0],points.at(-1)].map((p,i)=>'<text x="'+x(p)+'" y="177" text-anchor="'+(i?'end':'start')+'">'+day(p.date,false)+'</text>').join('')
 return '<svg viewBox="0 0 526 186" class="connection-chart" role="img" aria-label="Reported service connections from '+day(points[0].date,false)+' to '+day(points.at(-1).date,false)+'. Values appear in the table below.">'+guides+line+labels+'</svg>'
}
