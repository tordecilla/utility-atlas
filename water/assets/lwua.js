import {plot} from './connections.js?v=1'
// An LWUA release reports operating figures and approved rates at distinct dates.
// Each value links to the archived release that supplied it.
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const num=v=>v==null?'—':v.toLocaleString('en-US')
const peso=v=>'₱'+v.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
const day=(s,long=true)=>new Date(s+'T00:00:00Z').toLocaleDateString('en-US',{month:'short',...(long?{day:'numeric'}:{}),year:'numeric',timeZone:'UTC'})
const external=(url,label)=>'<a href="'+esc(url)+'" target="_blank" rel="noopener">'+esc(label)+' ↗</a>'
const info=rows=>'<dl>'+rows.filter(([_,v])=>v).map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd>').join('')+'</dl>'
const districtName=wd=>wd.utility||wd.name+' Water District'
function table(head,rows){
 return '<table><thead><tr>'+head.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(([name,...values])=>'<tr><th scope="row">'+name+'</th>'+values.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
}
function operating(wd,refs,chart){
 const rows=wd.operations
 if(!rows.length)return ''
 const graph=chart?plot(rows.map(([when,,,count])=>[when,count])):''
 const body=table(['Report date','Connections<br>People served','Output<br>m³/month','Mean use<br>m³/month'],
  rows.map(([when,release,output,n,pop,mean])=>[external(refs[release],day(when))+'<br><small>Released '+day(release,false)+'</small>',num(n)+'<br><small>'+num(pop)+'</small>',num(output),num(mean)]))
 return graph+'<details class="lwua-operations"><summary>Operating reports ('+rows.length+')</summary>'+
  '<p>Each row shows service connections above the estimated population served. LWUA assumes five people per connection. The report date links to the release that published the figures.</p>'+body+'</details>'
}
function charges(row,refs){
 if(!row.prices.length)return ''
 const detail=([s,r,min,a,b,c,d,e,t,w])=>table(['Volume','Residential rate'],[
  ['First 10 m³',peso(min)],...['11–20 m³','21–30 m³','31–40 m³','41–50 m³','51 m³ and above'].map((v,i)=>[v,peso([a,b,c,d,e][i])+'/m³']),
 ])+'<p>LWUA lists '+peso(t)+' for 20 m³ and '+peso(w)+' for 30 m³.</p>'
 const [latest,...earlier]=row.prices
 const head='<p>Approved '+day(latest[0])+' · ½″ meter · '+external(refs[latest[1]],'LWUA · '+day(latest[1],false))+'</p>'
 const earlierPrices=earlier.map(v=>'<details><summary>'+day(v[0])+' · '+peso(v[2])+' for the first 10 m³</summary>'+detail(v)+'<p>'+external(refs[v[1]],'LWUA · '+day(v[1],false))+'</p></details>').join('')
 return '<details class="lwua-prices"><summary>Residential rate approvals ('+row.prices.length+')</summary><p>Approval dates can differ from the dates customers first paid these rates.</p>'+head+detail(latest)+(earlier.length?'<h3>Earlier approvals</h3>'+earlierPrices:'')+'</details>'
}

function record(c,wd,refs,chart){
 const past=wd.past
 const water=(wd.water||[]).map((n,i)=>n?num(n)+' '+[['surface source','surface sources'],['well','wells'],['spring','springs']][i][n===1?0:1]:'').filter(Boolean).join(', ')
 const summary=info([['District name',wd.name],['Province',wd.province],['Category',wd.category],['Water sources',water]])
 const source=wd.last?'<p>'+external(refs[wd.last],'LWUA district table · '+day(wd.last))+'</p>':''
 const office=wd.office&&wd.office!=='0'?wd.office:''
 const directory=wd.directory?'<h3>August 2024 directory</h3>'+info([['District',wd.directory],['Office',office]])+
  '<p>'+external(refs['Directory 2024'],'LWUA directory · August 2024')+'</p>':''
 const previous=past?'<h3>December 2015</h3>'+info([['District',past.name],['Status then',past.status],['Category',past.category],['Towns listed',past.places.join(', ')]])+
  '<p>'+external(past.url,'LWUA · 2015 list')+'</p>':''
 const note=!wd.prices.length&&wd.last?'<p>LWUA lists the same amounts and approval date as the preceding district in the table. The atlas omits those amounts.</p>':''
 const excluded=Object.entries(wd.omissions||{}).map(([date,field])=>esc(field)+' omitted for '+day(date)).join('. ')
 const omissions=excluded?'<p>'+excluded+'.</p>':''
 const download=wd.prices.length||wd.operations.length?'<p><button type="button" class="source" data-lwua-save="'+esc(c)+'">Download rates and operating reports (CSV)</button></p>':''
 return '<section id="lwua-'+esc(c)+'" class="block panel brief story bank-service lwua-history'+(chart?' trend':'')+'">'+
  '<h2>LWUA history · District no. '+esc(c)+'</h2>'+summary+source+note+charges(wd,refs)+operating(wd,refs,chart)+omissions+download+directory+previous+'</section>'
}

// One delegated listener survives profile navigation and handles multiple district numbers.
let currentBook
document.addEventListener('click',event=>{
 const c=event.target.closest('[data-lwua-save]')?.dataset.lwuaSave
 if(c&&currentBook?.districts[c])save(c,currentBook.districts[c],currentBook.releases)
})

export function districtHistory(u,history){
 if(!history)return ''
 currentBook=history
 const numbers=u.historyNumbers||(/^lwua-[0-9]+$/.test(u.id)?[u.id.slice(5)]:u.bank?.ccc?[u.bank.ccc]:[])
 return numbers.map(c=>record(c,history.districts[c],history.releases,!u.observations?.length)).join('')
}
function save(c,wd,refs){
 const head=['CCC','District','Province','Release','Approval date','Minimum PHP for first 10 m3','11-20 PHP/m3','21-30 PHP/m3','31-40 PHP/m3','41-50 PHP/m3','51+ PHP/m3','Cost at 20 m3 PHP','Cost at 30 m3 PHP','Operations date','Production m3/month','Service connections','Estimated people served','Mean use m3/month','Source']
 const rows=[head]
 for(const [when,release,...values] of wd.prices)rows.push([c,districtName(wd),wd.province,release,when,...values,'','','','','',refs[release]])
 for(const [when,release,...values] of wd.operations)rows.push([c,districtName(wd),wd.province,release,'','','','','','','','','',when,...values,refs[release]])
 const escape=v=>'"'+(/^[\s]*[=+@-]/.test(v)?"'":'')+String(v??'').replaceAll('"','""')+'"'
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob(['\ufeff',rows.map(r=>r.map(escape).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
 a.download='lwua-'+c+'.csv'
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
