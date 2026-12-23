import {districtHistory} from './lwua.js?v=2'
import {plot} from './connections.js?v=1'
import {serviceDetails} from './service-details.js?v=1'
// Water Atlas uses the Power Atlas explorer, location controls and factbook layout.
// The local geography snapshot stays independent of power data releases.
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)]
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
// Refresh a long-lived factbook when returning to a tab after a release.
// Preserve its URL. Never interrupt a directory search or change its filters.
const buildId=new URL(import.meta.url).searchParams.get('v')
let checkedAt=Date.now(),checking=false
async function refreshFactbook(force=false){
 if(checking||document.hidden||!buildId||!location.hash.startsWith('#utility/'))return
 if(!force&&Date.now()-checkedAt<120000)return
 checking=true
 checkedAt=Date.now()
 const here=location.href
 try{
  const page=await fetch('index.html',{cache:'no-store'})
  if(!page.ok)return
  const match=(await page.text()).match(/src="assets\/app\.js\?v=([\d-]+)"/)
  if(match&&match[1]!==buildId&&location.href===here&&!document.hidden){
   const url=new URL(here)
   if(url.searchParams.get('v')===match[1])return
   url.searchParams.set('v',match[1])
   location.replace(url.href)
  }
 }catch{/* A temporarily unavailable server should leave the current page intact. */}
 finally{checking=false}
}
addEventListener('pageshow',e=>{if(e.persisted)refreshFactbook(true)})
document.addEventListener('visibilitychange',()=>refreshFactbook())
addEventListener('hashchange',()=>refreshFactbook())
const byName=new Intl.Collator('en',{numeric:true}).compare
const normalize=v=>v.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g,'')
const money=n=>n==null?'—':'₱'+n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
// The provider ID is a citation, not a link to another copy of this profile.
const publicURL=url=>/^(?:https?:\/\/|map-license\.txt$|#utility\/)/i.test(url||'')
function link(url,label){
 if(url?.startsWith('NWRB#'))return '<span class="nwrb-reference" data-provider="'+esc(url.slice(5))+'">'+esc(label)+'</span>'
 if(!publicURL(url))return ''
 return '<a target="_blank" rel="noopener" href="'+esc(url)+'">'+esc(label)+' ↗</a>'
}
async function read(key){
 const r=await fetch('data/'+key+'.json',{cache:'no-store'})
 if(!r.ok)throw Error('Could not load '+key)
 return r.json()
}
const [atlas,{utilities,archive=[],partners=[],sources},lwuaData]=await Promise.all([read('map'),read('water'),read('lwua')]).catch(error=>{
 $('.loading').innerHTML='Could not load water data. <button>Retry</button>'
 $('.loading button').onclick=()=>location.reload()
 throw error
})
atlas.boundaries=atlas.areas
const townsById=new Map(atlas.places.map(p=>[p.psgc,p]))
for(const p of atlas.places){
 p.ids=[]
 p.searchName=normalize(p.name.replace(/^City of | City$/g,''))
}
const records=utilities.concat(archive)
for(const u of records){
 u.classification=u.kind
 if(!u.archive)for(const id of u.ids)townsById.get(id).ids.push(u.id)
}
const typeNames={Public:'Government corporation',District:'Water district',Cooperative:'Water cooperative',Municipal:'Local government system',Concession:'MWSS concessionaire',Private:'Private operator',Association:'Water association'}
const typeCodes={Public:'GOCC',District:'WD',Cooperative:'Co-op',Municipal:'LGU',Concession:'MWSS',Private:'Private',Association:'Assn'}
const agreementLabel=u=>u.arrangements?.[0]?.badge||''
const hasAgreement=(u,type)=>u.arrangements?.some(a=>type==='Concession'?a.badge==='MWSS':type==='JV'&&a.badge.endsWith('JV'))
function marker(u){
 const label=agreementLabel(u)
 if(!label)return ''
 const title=u.arrangements.map(a=>a.role).join(' · ')
 return '<span class="agreement '+(label==='MWSS'?'Concession':'venture')+'" title="'+esc(title)+'" aria-label="'+esc(title)+'">'+esc(label)+'</span>'
}
const badge=u=>'<span class="badge '+u.kind+'" title="'+typeNames[u.kind]+'" aria-label="'+typeNames[u.kind]+'">'+typeCodes[u.kind]+'</span>'+marker(u)
const labels=['Residential','Business']
const state={geoRegion:'',category:0,search:'',province:'',town:'',type:'',sort:'default',desc:false,page:1}
const pageSize=12
const rowLink=u=>'#utility/'+u.id
const classes=()=>state.category===-1?[0,1]:[state.category]
function priceApplies(r){
 if(!r?.appliesTo)return true
 return r.appliesTo.some(code=>{
  const p=townsById.get(code)
  return (!state.geoRegion||p.region===state.geoRegion)&&(!state.province||p.province===state.province)&&(!state.town||code===state.town)
 })
}
function priceGroup(r,c){
 const use=r.locations?.[state.town]||r.display
 return use?use[c]:c
}
function tariffGroups(r,c){return c===1?r.businessGroups:r.residentialGroups}
function officeLocation(u){return ['NWRB office','Registered address','Office location'].includes(u.basis)}
// Some published tables print the same boundary twice. Retain both ranges.
function volumeBands(r,i){
 const [name,minimum,base,...steps]=r.groups[i]
 const shared=r.overlaps?.[i]||[]
 let previous=r.firstStep?r.firstStep-1:minimum
 return steps.map(([end,cost])=>{
  const low=previous+(shared.includes(previous)?0:1)
  previous=end
  return [low,end,cost]
 })
}
function volumeTerms(r,i){
 const group=r.groups[i]
 if(!group||r.byArea||r.historical||group[0]==='Class unspecified')return {}
 const values={}
 if(group[1]===10&&!r.caps?.includes(i))values.min=group[2]
 for(const [low,end,cost] of volumeBands(r,i)){
  if(low<=11&&(!end||end>=20))values.extra=cost
  if(!end||end>=11)break
 }
 return values
}
function rateFor(u,c){return c!==1&&u.bankPrice?u.bankPrice:u.rate}
function terms(u,c=state.category){
 const tariff=rateFor(u,c)
 if(!priceApplies(tariff))return {}
 if(u.volumeRate){
  const r=u.volumeRate
  const groups=tariffGroups(r,c)
  if(groups){
   const alternatives=groups.map(i=>volumeTerms(r,i))
   const common=field=>alternatives.every(x=>x[field]===alternatives[0][field])?alternatives[0][field]:null
   return {min:common('min'),extra:common('extra')}
  }
  return volumeTerms(r,priceGroup(r,c))
 }
 const a=tariff?.[c===1?'b':'r']
 if(!a||tariff.historical||tariff.unknownVolume)return {}
 const [min,extra]=a
 return {min,extra}
}
function rateDate(r){
 if(!r)return ''
 if(r.period)return r.period
 if(r.src==='minda')return 'Reported Dec 2025'
 if(r.src==='sf')return '2025 report'
 if(r.date==='Undated')return 'Date unknown'
 if(r.src==='naga')return 'Approved 2026'
 if(r.src==='anao')return '2009 ordinance'
 if(r.src==='bal')return '2025 notice'
 return 'Effective '+r.date
}
let activeOrder='',ordered=[]
function sorted(){
 const key=JSON.stringify([state.geoRegion,state.province,state.town,state.search,state.type,state.category,state.sort,state.desc])
 if(activeOrder===key)return ordered
 const q=normalize(state.search)
 function val(u){
  const rate=terms(u)
  switch(state.sort){
   case 'code':return u.name
   case 'provinces':return displayedAreas(u).join(', ')
   case 'towns':return placeLabel(u)
   case 'min':return rate.min
   case 'extra':return rate.extra
   case 'r0':return terms(u,0).min
   case 'r1':return terms(u,1).min
   default:{
    // A utility's own name outranks an operator alias or a place it serves.
    if(q&&u.exact[0]===q)return -4
    if(q&&u.partnerCitations&&u.exact[0].startsWith(q))return -3.5
    if(q&&u.nameBase===q)return -3
    if(q&&u.exact[0].startsWith(q)&&u.relationships?.some(r=>r.role==='Ownership'&&normalize(r.name)===q))return -2.5
    if(q&&u.exact.includes(q))return u.aliases?.length&&u.partner?-1:-2
    if(q&&u.register?.some(r=>normalize(r.id)===q))return -2
    if(q&&u.relatedTerms?.some(term=>normalize(term)===q))return -0.75
    if(q&&(u.primaryWords.includes(q)||u.towns.some(p=>p.searchName===q)))return rate.min==null?-.25:-.5
    if(rate.min!=null)return 0
    if(officeLocation(u))return 3
    return u.kind==='District'||u.kind==='Concession'||u.kind==='Private'?1:2
   }
  }
 }
 const items=list(),values=new Map(items.map(u=>[u,val(u)]))
 ordered=items.sort((a,b)=>{
  const x=values.get(a),y=values.get(b)
  if(x==null||y==null)return Number(x==null)-Number(y==null)||byName(a.name,b.name)
  return (typeof x==='number'?x-y:byName(x,y))*(state.desc?-1:1)||byName(a.name,b.name)
 })
 activeOrder=key
 return ordered
}
function placeLabel(u){
 const local=state.geoRegion||state.province
 const towns=local?u.towns.filter(p=>(!state.province||p.province===state.province)&&(!state.geoRegion||p.region===state.geoRegion)):u.towns
 if(state.town)return pretty(townsById.get(state.town))
 const places=local?towns.map(pretty):u.provinces
 if(places.length>2)return places.length+(local?' localities':' provinces')
 return places.length?places[0]+(places.length===2?' +1':''):provinceName(u.province)
}
function table(){
 const q=normalize(state.search),box=$('#more-books')
 const found=q.length>=3&&!state.type&&!state.province&&!state.geoRegion?extraBooks.filter(u=>
  normalize(u.name).includes(q)||u.search?.some(s=>s.includes(q))):[]
 box.hidden=!found.length
 const cards=found.map(u=>'<a href="'+rowLink(u)+'">'+esc(u.name)+'</a> · '+(u.partnerOnly?'Project partner':esc(u.province||'')+' · Historical district'))
 box.innerHTML=cards.slice(0,3).join('<br>')+(cards.length>3?'<details><summary>More factbooks ('+(cards.length-3)+')</summary>'+cards.slice(3).join('<br>')+'</details>':'')
 const data=sorted(),total=data.length,n=Math.ceil(total/pageSize);
 state.page=Math.min(state.page,Math.max(1,n));
 const offset=(state.page-1)*pageSize;
 function heading(key,title){
  const sel=key===state.sort;
  return '<th aria-sort="'+(sel?state.desc?'descending':'ascending':'none')+'"><button data-sort="'+key+'">'+title+'<b>'+(sel?state.desc?'↓':'↑':'↕')+'</b></button></th>';
 }
 const all=state.category===-1;
 $('#table').classList.toggle('all',all);$('.controls').classList.toggle('show-all',all);
 const head=heading('code','Utility')+heading('provinces',state.geoRegion?'Province':'Region')+heading('towns',state.geoRegion?'Locality':'Province')+
  (all?labels.map((l,i)=>heading('r'+i,l)).join(''):heading('min','First 10 m³')+heading('extra','11–20 m³<br>per m³'))
 const rows=data.slice(offset,offset+pageSize).map(u=>{
  const areas=displayedAreas(u)
  const rate=terms(u)
  // Each cell displays only its column's value. Mobile puts the location
  // next to the name because its standalone column is hidden.
  const location=placeLabel(u)
  const mobilePlace=innerWidth<=560?'<small class="mobile-place">'+esc(location)+'</small>':''
  const price=v=>'<td class="price">'+money(v)+'</td>'

  return '<tr data-link="'+rowLink(u)+'"><td><div class="identity"><a href="'+rowLink(u)+'">'+esc(u.name)+'</a>'+badge(u)+'</div>'+mobilePlace+'</td>'+
   '<td title="'+esc(areas.join(', '))+'">'+esc(areas.length>2?areas.length+(state.geoRegion?' provinces':' regions'):(areas[0]||'—')+(areas.length>1?' +1':''))+'</td><td class="locality">'+esc(location)+'</td>'+
   (all?classes().map(i=>price(terms(u,i).min)).join(''):price(rate.min)+price(rate.extra))+'</tr>'
 }).join('')
 $('#units').hidden=!all
 $('#table').innerHTML='<table aria-label="Water charges in pesos"><thead><tr>'+head+'</tr></thead><tbody>'+rows+'</tbody></table>'+(total?'':'<div class="empty">'+(state.town&&!state.type&&!state.search?'No utility is listed here yet.':'No matching utility.')+' <button id="clear">Clear filters</button></div>')
 $('#count').textContent=total===1?'1 utility':total?(offset+1)+'–'+Math.min(offset+pageSize,total)+' of '+total+' utilities':'0 results';
 const btn=(i,msg,aria)=>'<button aria-label="'+aria+'" data-page="'+i+'" '+(i===state.page?'aria-current="page" class="current"':'')+(i<1||i>n?' disabled':'')+'>'+msg+'</button>';
 let controls=btn(state.page-1,'‹','Previous page'),last=0;
 for(let i=1;i<=n;i++)if(i===1||i===n||Math.abs(i-state.page)<=1||i<=3&&state.page<3||i>=n-2&&state.page>n-2){
  if(i>last+1)controls+='<span>…</span>';
  controls+=btn(i,i,'Page '+i);last=i;
 }
 $('#pages').innerHTML=n>1?controls+btn(state.page+1,'›','Next page'):'';
 $('#note').innerHTML='<a href="#sources">Sources &amp; methods</a> · <a href="map-license.txt">Map credits</a>'
}

function refresh(reset=true){
 if(reset)state.page=1;
 $('#type').value=state.type;
 $$('.segments button').forEach((b,i)=>b.setAttribute('aria-pressed',state.category===i-1));
 table();map();
}
$('input').oninput=e=>{state.search=e.target.value;refresh()};
matchMedia('(max-width:560px)').addEventListener('change',()=>{if(!$('#explorer').hidden)table()})
$('#type').onchange=e=>{state.type=e.target.value;refresh()};

$$('.segments button').forEach((b,i)=>b.onclick=()=>{state.category=i-1;if(['r0','r1','min','extra'].includes(state.sort)){state.sort='default';state.desc=false}state.page=1;$$('.segments button').forEach(x=>x.setAttribute('aria-pressed',x===b));table()});
$('.directory').onclick=e=>{
 const b=e.target.closest('button'),row=e.target.closest('tr[data-link]');
 if(row&&!e.target.closest('a'))location.hash=row.dataset.link;
 if(!b)return;
 if(['national','clearRegion'].includes(b.id))drill();if(b.id==='provBack')drill(state.province);
 if(b.dataset.sort){state.desc=state.sort===b.dataset.sort?!state.desc:['min','extra','r0','r1'].includes(b.dataset.sort);state.sort=b.dataset.sort;state.page=1;table()}
 if(b.dataset.page){state.page=+b.dataset.page;table();if(innerWidth<680)$('.directory').scrollIntoView()}
 if(b.id==='clear'){if(state.search||state.type){state.type='';state.search=$('input').value='';refresh()}else drill()}
};

const rateURL=r=>(sources[r.src]||'')+(r.src==='sf'?'#page=29':r.src==='anao'?'#page=8':'')
const provider=r=>r.caption||(r.src==='minda'?'MinDA · BOI district table':r.src==='anao'?'Municipal ordinance':r.src==='sf'?'Annual report · Table 5':'Published rates')
function documentURL(d,page){
 const url=d?.url||''
 return page&&/\.pdf(?:[?#]|$)/i.test(url)?url.split('#')[0]+'#page='+page:url
}
function cite(d,page){
 if(!d)return ''
 const url=documentURL(d,page)
 const archive=/\.zip(?:[?#]|$)/i.test(url)
 const report=archive?[d.name,d.section||d.item||(d.annual?'Annual report':'Management letter'),'ZIP']:[]
 const label=[(d.publisher||'COA')+' '+(d.period||d.year),...report,page?'p. '+page:''].filter(Boolean).join(' · ')
 return link(url,label)
}
const surveyURL='https://documents1.worldbank.org/curated/en/369401468298743968/pdf/372840PH00Smal120book0200601PUBLIC1.pdf'

function methods(){
 const nwrb=link(sources.nwrb,'NWRB Listahang Tubig')
 const lwua=link(sources.lwua,'DICT–LWUA Transparency Portal')
 const projects=link(sources.dbm,'DBM project list for June 2026')
 return '<div class="kicker">Water Atlas PH</div><h2>Sources &amp; methods</h2>'+
 '<h3>Who supplies water?</h3><p>The directory starts with the National Water Resources Board’s '+nwrb+' and the Local Water Utilities Administration’s district list on the '+lwua+'. All 532 districts in LWUA’s December 2025 table have factbooks. Search for a district name or CCC number to find its factbook. Historical records include older names and districts that may have stopped operating.</p>'+
 '<p>The atlas also uses MWSS concession notices, agreements that identify an operator and show actual service, and local government records of customers and service areas. Examples include '+link('https://cavite.gov.ph/wp-content/uploads/2026/04/CEP_2023.pdf#page=250','Cavite’s list of municipal and private suppliers')+', '+link('https://mediafiles.manilawater.com/public/ir/MWC-2025-IR.pdf#page=8','North Luzon Water’s billed connections in Santa Barbara')+' and '+link("https://elsalvadorcity.gov.ph/wp-content/uploads/2025/02/CGO-El-Salvador_CC_20241227.pdf#page=164","El Salvador City’s charter")+'. Audit reports document specific claims in the factbooks. They do not determine who appears in the directory.</p>'+
 '<p>The atlas covers named networks with individual connections or communal taps. It excludes standalone wells, water sellers, refilling stations, unnamed locations and construction projects.</p>'+
 '<p>Branches are grouped under their operators. Water district agreements have separate factbooks. The '+projects+' and LWUA’s map identify partnerships. Some have since ended. The registry and older agreements cannot confirm who operates every network today or who holds a current licence.</p>'+
 '<h3>Where do they operate?</h3><p>The map counts distinct listings in each area. A utility can appear in several places. Select a locality to see the list. Search the directory by NWRB number to find the utility. Factbooks also include service areas documented in other reports. A branch, office or district address alone cannot establish service. The factbook distinguishes documented service from an office or a branch. A town can have multiple suppliers, and a listed utility may serve only part of it. Zero means no listing in this atlas.</p>'+
 '<p>Boundaries and Philippine Standard Geographic Codes follow the Power Atlas map. We standardized names, grouped related records and linked them to localities. '+link("map-license.txt","Map sources")+'</p>'+
 '<h3>How much does water cost?</h3><p>The directory compares published charges covering the first 10 m³ and the price per additional m³ from 11 through 20. When the minimum covers a different volume, the factbook shows that volume and its charge together. A dash means the source material reviewed gives no comparable price for that cell. The utility’s rate table gives any restrictions by area. Rates for other localities are hidden when you filter the map. Open a utility to check the meter, customer class, date and fees.</p>'+
 '<p>Rates come from district and company tables, municipal records, financial statements and concession notices. LWUA’s December 2025 table gives approved residential charges for a half-inch meter. A district’s billing notice can give a different amount or effective date. The atlas uses the more specific local price when available, or a later LWUA approval if the local table is older. Where local prices cover a different volume, the factbook keeps the original bands. Historical prices and charges without a stated customer class stay in the factbook. If the source gives a minimum without saying how much water it buys, we leave the 10 m³ comparison blank. A separate approval can supply that figure.</p>'+
 '<p>LWUA’s archive has 51 district tables from June 2000 to December 2025. In the last release, 18 rows repeat every charge and the approval date of the preceding district. We excluded those prices, including copies in regional comparisons. We retained rates from separate local evidence. '+link(sources.minda,'MinDA’s Mindanao comparison')+' and '+link(sources.lwua8,'LWUA’s Eastern Visayas table')+' provide additional references.</p>'+
 '<p>District records give the date of each approval and the reporting month for connections and water production. LWUA’s population estimate equals five people per connection throughout the series. The charts omit duplicate reports shared by two districts and figures with unresolved jumps in connections. Counts of active customers, meters and billed accounts have their own units and dates.</p>'+
 '<p>'+reportLink()+' gives a separate annual average across customers. It cannot be used to calculate a household bill. Each system’s figures retain their reporting year and NWRB ID. We keep earlier reporting IDs separate from current service areas.</p>'+
 '<h3>Municipal accounts</h3><p>Local governments report waterworks fee income under business income. A total may cover several systems. Only selected municipal waterworks show this figure in their factbooks. It has no role in computing customer rates or identifying providers.</p>'+
 '<h3>Earlier service and prices</h3><p>The '+link(sources.pwwa,'Philippine Water Utilities Data Book 2015')+' gives 34 utility profiles. The service figures cover 2015. Prices have their own effective dates. Where the summary table and the profile give different figures, the factbook shows both.</p>'+
 '<p>The '+link(surveyURL+'#page=6','Small Towns Water Utilities Data Book')+' reports service in 2003 for 20 systems. The accompanying prices took effect between 1996 and 2004. The directory comparisons exclude them.</p>'+
 '<h3>Downloads</h3><p><a href="data/water-rates.csv" download>Water rates by volume (CSV)</a> · <a href="data/water-factbooks.csv" download>Water factbooks and sources (CSV)</a></p>'

}

function rateLabel(r,label){
 return r.section?[label,r.section,'ZIP'].filter(Boolean).join(' · '):label
}
function volumePricing(r){

 const meter=r.meters||r.meter==='Unspecified'?'':r.meter+' meter'
 const subject=[r.period,meter,r.groupSources?'':link(r.url,rateLabel(r,r.caption))].filter(Boolean).join(' · ')
 const title=r.title?esc(r.title):r.announced?'Announced water rates':r.historical?'Historical water rates':r.variesByArea||r.byArea?'Water rates by area':'Water rates'
 if(r.historical&&r.meters&&r.groups.length>6){
  const sections=new Map()
  r.groups.forEach(([name,first,base,...steps],i)=>{
   const type=name.split(' · ')[0]
   if(!sections.has(type))sections.set(type,[])
   const label=first?money(base)+' for '+first+' m³':money(steps[0][1])+' per m³'
   const higher=first?volumeBands(r,i).map(([lo,end,price])=>'<tr><th scope="row">'+lo+(end?'–'+end:' and above')+'</th><td>'+money(price)+'</td></tr>').join(''):''
   const caption=esc(r.meters[i])+' pipe · '+label
   sections.get(type).push(higher?'<details><summary>'+caption+'</summary><table><thead><tr><th>Additional use (m³)</th><th>Per m³</th></tr></thead><tbody>'+higher+'</tbody></table></details>':'<p>'+caption+'</p>')
  })
  return '<section class="prices block panel"><h2>'+title+'</h2><p>'+subject+'</p><p>'+esc(r.note)+'</p>'+[...sections].map(([name,rows])=>'<h3>'+esc(name)+'</h3>'+rows.join('')).join('')+'</section>'
 }
 // A compact side-by-side comparison for the standard first two blocks,
 // with the remaining blocks kept beside their actual customer class.
 const firstVolume=r.groups[0][1]
 if(firstVolume&&!r.caps&&!r.byArea&&r.groups.length>=2&&r.groups.every(g=>g[1]===firstVolume&&(g.length===3||g.length===4&&g[3][0]===null))){
  const rows=r.groups.map(([name,limit,base,step],i)=>{
   const source=r.groupSources?'<br><small>'+link(...r.groupSources[i])+'</small>':''
   return '<tr><th scope="row">'+esc(source?name.split(' · ')[0]:name)+source+'</th><td>'+money(base)+'</td><td>'+money(step?.[1])+'</td></tr>'
  }).join('')
  return '<section class="prices block panel"><h2>'+title+'</h2><p>'+subject+'</p><table><thead><tr><th>Customer</th><th>First '+firstVolume+' m³</th><th>Each additional m³</th></tr></thead><tbody>'+rows+'</tbody></table>'+(r.note?'<p>'+esc(r.note)+'</p>':'')+'</section>'
 }
 const standard=r.groups.filter(g=>g[1]===10&&g[3]?.[0]===20)
 if(standard.length>=2&&r.groups.every(g=>standard.includes(g)||(!g[1]&&g.length===4&&g[3][0]===null))){
  const first=priceRows(standard.map(g=>[g[0],g[2],g[3][1]]))
  const additional=standard.map(g=>{
   const bands=volumeBands(r,r.groups.indexOf(g)).slice(1).map(([low,end,price])=>[low+(end?'–'+end:' and above'),price])
   return bands.length?'<details><summary>'+esc(g[0])+' above 20 m³</summary>'+bandTable(bands,[''])+'</details>':''
  }).join('')
  const special=r.groups.filter(g=>!standard.includes(g)).map(g=>'<p>'+esc(g[0])+' · '+money(g[3][1])+' per m³</p>').join('')
  return '<section class="prices block panel"><h2>'+title+'</h2><p>'+subject+'</p>'+first+special+(r.note?'<p>'+esc(r.note)+'</p>':'')+additional+'</section>'
 }
 if(r.byArea&&r.groups.every(g=>g[1]===firstVolume&&g.length===4&&g[3][0]===null)){
  const first=r.groups[0][1]
  const rows=r.groups.map(([name,_,base,[,step]])=>'<tr><th scope="row">'+esc(name)+'</th><td>'+money(base)+'</td><td>'+money(step)+'</td></tr>').join('')
  return '<section class="prices block panel"><h2>Water rates by area</h2><p>'+subject+'</p><table><thead><tr><th>Service area</th><th>First '+first+' m³</th><th>Each additional m³</th></tr></thead><tbody>'+rows+'</tbody></table><p>'+esc(r.note)+'</p></section>'
 }
 if(r.title&&r.groups.every(g=>g[1]===0&&g.length===4&&g[3][0]===10)){
  const rows=r.groups.map(g=>'<tr><th scope="row">'+esc(g[0])+'</th><td>'+money(g[3][1])+'</td></tr>').join('')
  return '<section class="prices block panel"><h2>'+title+'</h2><p>'+subject+'</p><table><thead><tr><th>Customer</th><th>Per m³</th></tr></thead><tbody>'+rows+'</tbody></table><p>'+esc(r.note)+'</p></section>'
 }
 const unitPrices=r.groups.filter(g=>!g[1]&&g.length===4&&g[3][0]===null)
 const tables=r.groups.map(([name,first,minimum],i)=>{
  const group=r.groups[i]
  if(unitPrices.includes(group)){
   if(group!==unitPrices[0])return ''
   const prices=unitPrices.map(g=>'<tr><th scope="row">'+esc(g[0])+'</th><td>'+money(g[3][1])+'</td></tr>').join('')
   return (unitPrices.length<r.groups.length?'<h3>Charged from the first m³</h3>':'')+'<table><thead><tr><th>Customer</th><th>Per m³</th></tr></thead><tbody>'+prices+'</tbody></table>'
  }
  const rows=volumeBands(r,i).map(([low,end,amount])=>{
   const label=low.toLocaleString('en-US')+(end?'–'+end.toLocaleString('en-US'):' and above')
   return '<tr><th scope="row">'+label+'</th><td>'+money(amount)+'</td></tr>'
  }).join('')
  const label=r.caps?.includes(i)?'Up to ':''
  return '<h3>'+esc(name)+'</h3>'+(r.unknownVolume?'<p>'+money(minimum)+' monthly minimum</p>':first?'<p>'+label+money(minimum)+' for the first '+first+' m³</p>':'')+
   (rows?'<table><thead><tr><th>Volume (m³)</th><th>Per m³</th></tr></thead><tbody>'+rows+'</tbody></table>':'')
 }).join('')
 return '<section class="prices block panel"><h2>'+title+'</h2><p>'+subject+'</p>'+tables+'<p>'+esc(r.note)+'</p></section>'
}
function priceRows(rows){
 const showStep=rows.some(row=>row[2]!=null)
 const body=rows.map(([name,min,step])=>'<tr><th scope="row">'+esc(name)+'</th><td>'+money(min)+'</td>'+(showStep?'<td>'+money(step)+'</td>':'')+'</tr>').join('')
 return '<table><thead><tr><th>Customer</th><th>First 10 m³</th>'+(showStep?'<th>11–20 m³<br>per m³</th>':'')+'</tr></thead><tbody>'+body+'</tbody></table>'
}
function bandTable(bands,names,exception){
 const columns=names.map(label=>'<th scope="col">'+(label?esc(label)+'<br>per m³':'Per m³')+'</th>').join('')
 const body=bands.map(([band,...values])=>'<tr><th scope="row">'+esc(band)+'</th>'+names.map((_,i)=>'<td>'+(values[i]==null&&exception?.band===band&&i===0?'See price note':money(values[i]))+'</td>').join('')+'</tr>').join('')
 return '<table><thead><tr><th scope="col">Volume (m³)</th>'+columns+'</tr></thead><tbody>'+body+'</tbody></table>'
}
function priceBlocks(r,unspecified){
 const base=[[unspecified?'Class unspecified':r.src==='west'?'Residential · over 10 m³':'Residential',...r.r]]
 if(r.businessTiers){
  base.push(['Semi-business',...r.semi],[r.group,...r.b],['Business Group II',...r.second])
  return priceRows(base)+'<h3>Discounted household rates</h3>'+priceRows(r.discounts)+
   '<p>'+esc(r.note)+'</p>'+
   '<details><summary>Residential and semi-business above 20 m³</summary>'+bandTable(r.tiers,['Residential','Semi-business'])+'</details>'+
   '<details><summary>Business above 20 m³</summary>'+bandTable(r.businessTiers,['Group I','Group II'])+'</details>'
 }
 if(r.b)base.push([r.group||'Business',...r.b])
 for(const [name,minimum,step] of r.classes||[])base.push([name,minimum,step])
 const note=r.note?'<p>'+esc(r.note)+'</p>':''
 if(r.unknownVolume){
  const rows=base.map(([name,minimum])=>'<tr><th scope="row">'+esc(name)+'</th><td>'+money(minimum)+'</td></tr>').join('')
  return note+'<table><thead><tr><th>Customer</th><th>Minimum charge</th></tr></thead><tbody>'+rows+'</tbody></table>'
 }
 let more=''
 if(r.tiers){
  const both=r.tiers.some(t=>t.length===3)
  more='<h3>'+(both||unspecified?'Water use':'Residential use')+' above 20 m³</h3>'+bandTable(r.tiers,both?['Residential','Business']:[''],r.conflictingBand)
 }else if(r.later){
  more='<p>MinDA also reports '+money(r.later[0])+'/m³ at 31–40 m³ and '+money(r.later[1])+'/m³ from 51 m³. Prices for intermediate blocks are missing.</p>'
 }
 for(const [name,,, ...costs] of r.classes||[]){
  if(costs.length)more+='<details><summary>'+esc(name)+' above 20 m³</summary>'+bandTable(costs.map((value,i)=>[r.tiers[i][0],value]),[''])+'</details>'
 }
 return priceRows(base)+note+more
}
const reportDate=value=>new Date(value+'T00:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
function historyURL(u){
 const d=lwuaData.districts[u.bank?.ccc||u.formerNumber]
 return lwuaData.releases[d.prices[0]?.[1]||d.last||d.operations[0]?.[1]||'Directory 2024']||d.past?.url
}
function earlierPricing(u){
 return (u.previousRates||[]).map(r=>'<details class="prices block panel prior"><summary>'+(r.comparisonOnly?'Provincial rate table':'Historical water rates')+' · '+esc(rateDate(r))+'</summary><p>'+priceCitation(r)+'</p>'+priceBlocks(r,false)+'</details>').join('')
}
function pricing(u){
 if(u.volumeRate)return volumePricing(u.volumeRate)
 const primary=u.bankPrice
 const second=u.rate||u.systemRate
 // A second publication may repeat the same residential minimum and
 // supply only a commercial minimum. Show each value once, with both sources.
 if(primary&&u.systemRate&&!second.historical&&!second.unknownVolume&&!second.b&&second.r[0]===primary.r[0]){
  const same=second.r[1]===primary.r[1]&&second.tiers?.length===3&&second.tiers.at(-1)[0]==='41 and above'&&
   primary.tiers?.length===4&&primary.tiers[3][1]===second.tiers[2][1]&&second.tiers.every((v,i)=>v[1]===primary.tiers[i][1])
  if(same||second.r[1]==null&&!second.tiers?.length){
   const note=same?'The district reported the same amounts without naming a customer class.':'The district also reported this minimum without naming a customer class.'
   return '<section class="prices block panel"><h2>Residential water rates</h2><p>'+priceCitation(primary)+'</p>'+priceBlocks(primary,false)+
    '<p>'+note+' '+priceCitation(second)+'</p></section>'
  }
 }
 if(primary&&u.rate&&!second.historical&&!second.scope&&!second.unknownVolume&&!second.tiers?.length&&second.r[0]===primary.r[0]&&second.r[1]==null){
  const household='<p>Residential · '+priceCitation(primary)+'</p>'
  const source=(second.classes?.length?'Minimum charges by customer':second.b?esc(second.group||'Business'):'Same minimum')+' · '+priceCitation(second)
  const additional=(second.note&&second.note!=='The provincial table gives minimum charges only.'?'<p>'+esc(second.note)+'</p>':'')
  const merged={...primary,b:second.b,group:second.group,classes:second.classes}
  return '<section class="prices block panel"><h2>Water rates</h2>'+household+'<p>'+source+'</p>'+priceBlocks(merged,false)+additional+'</section>'
 }
 if(primary?.historical&&second&&!second.historical)return publishedPricing(u,second)+publishedPricing(u,primary)
 return (primary?publishedPricing(u,primary):'')+(second?publishedPricing(u,second):'')
}
function priceCitation(r){

 const meter=r.meter==='Unspecified'?'Meter size unknown':r.meter==='Per connection'?r.meter:r.meter+' meter'
 return [esc(rateDate(r)),esc(meter),link(rateURL(r),rateLabel(r,provider(r))),r.businessURL&&link(r.businessURL,r.group),r.sourceURL&&r.sourceURL!==rateURL(r)&&link(r.sourceURL,'Full report (ZIP)')].filter(Boolean).join(' · ')
}
function publishedPricing(u,r){
 const unspecified=r===u.systemRate
 const comparison=r.other&&!r.historical?'<p>'+link(rateURL(r.other),'MinDA’s December 2025 comparison')+' lists '+money(r.other.r[0])+' for the first 10 m³ and '+money(r.other.r[1])+' per m³ from 11 to 20 m³ for a residential half-inch meter. The directory uses the prices the district reported above.</p>':''
 const local=r.localities?'<h3>Prices by barangay</h3><p>After the first 10 m³, prices apply per additional cubic meter.</p>'+r.localities.map(([name,rm,re,bm,be])=>{
  const rows=(r.localBlocks?.[name]||[[11,20,re,be]]).map(([low,high,res,biz])=>'<tr><th scope="row">'+low+(high?'–'+high:' and above')+'</th><td>'+money(res)+'</td><td>'+money(biz)+'</td></tr>').join('')
  return '<table><caption>'+esc(name)+'</caption><thead><tr><th scope="col">Usage<br>m³</th><th scope="col">Residential /<br>government</th><th scope="col">Commercial</th></tr></thead><tbody><tr><th scope="row">First 10</th><td>'+money(rm)+'</td><td>'+money(bm)+'</td></tr>'+rows+'</tbody></table>'
 }).join(''):''
 const isBank=r.src.startsWith('lwua-bank-')
 const comparable=!unspecified&&!r.unknownVolume&&!r.historical&&r.r[0]!=null
 const prior=comparable&&!isBank&&!u.bankPrice&&u.bank?.approved&&u.bank.minimum!=null&&!r.other&&r.r[0]!==u.bank.minimum
 const related=r.conflictingBand?'<p>'+link(historyURL(u),'LWUA approval and residential prices')+'</p>':comparable&&r.period==='Date unknown'&&u.bank?.approved&&r.r[0]===u.bank.minimum&&r.r[1]===u.bank.extra?'<p>The residential minimum and the rate for 11–20 m³ also appear in '+link(historyURL(u),'LWUA’s approval dated '+reportDate(u.bank.approved))+'. The district’s table is undated.</p>':prior?'<p>'+link(historyURL(u),'LWUA’s December 2025 table')+' lists '+money(u.bank.minimum)+' for the first 10 m³, approved '+reportDate(u.bank.approved)+'. '+(r.disputed?'The directory shows the disputed amount billed by the operator.':'The directory uses the local price above.')+'</p>':''
 const title=r.disputed?'Disputed water rate':r.comparisonOnly?'Provincial rate table':r.unknownVolume?'District minimum charges':r.postponed?'Rate increase postponed':r.historical?'Historical water rates':r.scope?'Water rates · '+esc(r.scope):unspecified?'Charges without a stated customer class':u.bankPrice&&!isBank?(r.period==='Date unknown'?'District water rates':'Earlier water rates'):isBank?'Residential water rates':'Water rates'
 const context=u.bankPrice&&!u.bankPrice.historical&&!isBank&&!unspecified&&!r.historical&&!r.unknownVolume?'<p>The directory uses the residential price of '+money(u.bankPrice.r[0])+' approved by LWUA on '+reportDate(u.bankPrice.date)+'.'+(r.b?' The business price comes from this table.':'')+'</p>':''
 return '<section class="prices block panel"><h2>'+title+'</h2><p>'+priceCitation(r)+'</p>'+context+
 priceBlocks(r,unspecified)+local+comparison+related+
 '</section>'
}
function registeredName(u,r){
 let name=r.name.replace(/\s+/g,' ').trim()
 if(u.id==='primewater')name=name.replace(/^prime\s*water\s+infra\w+(?:\s+corp(?:oration)?\.?)?\s*[-.( ]*/i,'').replace(/\)$/,'').trim()||'PrimeWater'
 return name===name.toUpperCase()?name.toLowerCase().replace(/(^|[\s(.\-/])([a-zñ])/g,(_,before,ch)=>before+ch.toUpperCase()).replace(/\b(wd|lgu|ncr|r[w]?sa|bwsa|iii?|iv|vi{0,3}|ix|xi?)\b/ig,t=>t.toUpperCase()).replace(/Primewater/gi,'PrimeWater'):name
}
const supplyTypes={
 'Level 3 only':'Individual connections',
 'Level 2 only':'Shared taps',
 'Mix of Levels 2 and 3':'Shared taps and individual connections',
 'Mix of Levels 1 and 2':'Point sources and shared taps',
 'Mix of Levels 1 and 3':'Point sources and individual connections'
}
function supplyMethod(reg){
 const types=[...new Set(reg.map(r=>supplyTypes[r.level]).filter(Boolean))]
 if(!types.length)return ''
 if(types.length===1)return esc(types[0])
 // A grouped utility can use different facilities in different localities.
 return new Intl.ListFormat('en',{type:'conjunction'}).format(
  ['Point sources','shared taps','individual connections'].filter(k=>types.some(s=>s.toLowerCase().includes(k.toLowerCase())))).replace(/^./,s=>s.toUpperCase())
}
function registerLink(r){return link('NWRB#'+encodeURIComponent(r.id),'NWRB '+r.id)}
const reportLink=()=>link(sources.kpi,'NWRB operating data')
const hasPrime=u=>u.id==='primewater'||u.partner==='PrimeWater'
function operatingTable(u,r){
 const rows=r.indicators||[]
 if(!rows.length)return ''
 const format=val=>val==null?'—':val.toLocaleString('en-US',{maximumFractionDigits:2})
 const columns=[
  [1,'Average rate<br>per m³',money],
  [2,'Hours of supply<br>per day',format],
  [3,'Non-revenue<br>water',v=>v==null?'—':format(v)+'%']
 ].filter(([i])=>rows.some(row=>row[i]!=null))
 if(rows.length===1&&columns.length===1){
  const [year,price,hours]=rows[0]
  if(hours!=null)return '<p>In '+year+', the system supplied water for '+format(hours)+(hours===1?' hour':' hours')+' a day.</p>'
  if(price!=null)return '<p>In '+year+', the average rate was '+money(price)+' per m³ across all customer classes.</p>'
 }
 const heading=columns.map(([,title])=>'<th scope="col">'+title+'</th>').join('')
 const body=rows.map(row=>'<tr><th scope="row">'+row[0]+'</th>'+columns.map(([i,,show])=>'<td>'+show(row[i])+'</td>').join('')+'</tr>').join('')
 return '<table aria-label="Annual water service figures"><thead><tr><th scope="col">Year</th>'+heading+'</tr></thead><tbody>'+body+'</tbody></table>'
}
function activeUnit(s){
 return ({concessionaires:'customers',consumers:'customers'})[s]||s
}
function activeCitation(r){
 const source=cite(r.doc,r.page)
 return r.doc.period?r.year+'<small>'+source+'</small>':source
}
function activeAccounts(u){
 const rows=(u.connections||[]).map(r=>{
  const d=r.source||u.docs[r.doc]
  return {year:Number(d.year),unit:activeUnit(r.unit),value:r.value,billed:r.billed,total:r.total,doc:d,page:r.page}
 })
 return rows.sort((a,b)=>b.year-a.year)
}
function connections(u){
 if(!u.connections?.length||u.observations?.length)return ''
 const rows=activeAccounts(u).map(r=>'<tr><th scope="row">'+activeCitation(r)+'</th><td>Active '+esc(r.unit)+'</td><td>'+number(r.value)+'</td></tr>').join('')
 return '<section class="prices block panel connections"><h2>Active accounts and connections</h2>'+connectionNotes(u)+'<table><thead><tr><th>Year</th><th>Measure</th><th>Count</th></tr></thead><tbody>'+rows+'</tbody></table></section>'
}
function operations(u){
 // A single-year supply fact already cites the register. Retain the
 // complete time series for multi-year reports and every other measure.
 const supplyIDs=new Set((u.factbook?.facts||[]).filter(f=>f.label==='Hours of supply')
  .flatMap(f=>f.sources.filter(([label,url])=>label.endsWith(' · annual figures')&&url.startsWith('NWRB#')).map(([,url])=>url.split('#')[1])))
 const reported=[...(u.register||[]),...(u.earlierReports||[])].map(r=>{
  if(r.indicators?.length!==1||!supplyIDs.has(r.id))return r
  const [year,price,hours,nrw]=r.indicators[0]
  if(hours==null)return r
  const indicators=price==null&&nrw==null?null:[[year,price,null,nrw]]
  return {...r,indicators}
 }).filter(r=>r.indicators?.length||r.detail?.length)
 if(!reported.length)return ''
 const q=normalize(state.search)
 const specific=q.length>=3&&!u.exact.some(v=>v.includes(q))
 function relevance(r){
  if(specific&&[r.name,r.id,r.case,...Object.values(r.service).flat()].some(v=>normalize(v||'').includes(q)))return 2
  if(state.town&&r.service[state.town])return 1
  return 0
 }
 const latest=r=>Math.max(r.indicators?.[0][0]||0,r.detail?.[0][0]||0)
 const byLatest=(a,b)=>relevance(b)-relevance(a)||latest(b)-latest(a)||byName(a.name,b.name)
 const focused=reported.filter(relevance)
 const groups=reported.slice().sort(byLatest).map(r=>{
  const title=esc(registeredName(u,r))
  const source='<p class="source">'+registerLink(r)+' · '+reportLink()+'</p>'
  const content=operatingTable(u,r)+serviceDetails(r.detail,!r.indicators)+source
  if(reported.length===1)return (u.register.length>1&&normalize(registeredName(u,r))!==normalize(u.name)?'<p>'+title+'</p>':'')+content
  const open=focused.length<=3&&relevance(r)
  return '<details class="network"'+(open?' open':'')+'><summary>'+title+' · '+latest(r)+'</summary>'+content+'</details>'
 })
 const systems=reported.length>6?'<details class="systems"'+(focused.length?' open':'')+'><summary>'+reported.length+' NWRB records with annual data</summary>'+groups.join('')+'</details>':groups.join('')
 const single=reported.length===1&&new Set([...(reported[0].indicators||[]),...(reported[0].detail||[])].map(row=>row[0])).size===1
 const stats=reported.flatMap(r=>r.indicators||[])
 const hasTable=stats.some(row=>row.slice(1).filter(n=>n!=null).length>1)||reported.some(r=>r.indicators?.length>1)
 const notes=[]
 if(hasTable&&stats.some(row=>row[1]!=null))notes.push('Average rates cover all customer classes.')
 if(stats.some(row=>row[3]!=null))notes.push('Non-revenue water is the share of supply the utility does not bill.')
 return '<section class="block panel prices performance"><h2>Water service'+(single?'':' by year')+'</h2>'+(notes.length?'<p>'+notes.join(' ')+'</p>':'')+systems+'</section>'
}
function survey2015(u){
 const r=u.survey2015
 if(!r)return ''
 const n=x=>x.toLocaleString('en-US')
 const currency=(v,unit)=>money(v)+unit
 const facts=[
  ['Connections',n(r.total)+' total · '+n(r.houses)+' household'],
  ['Service coverage',r.coverage+'%'],
  ['Water available',n(r.hours)+' hours a day'],
  ['Water used per person',n(r.consumption)+' litres a day'],
  ['Average across customers',currency(r.average,' per m³')],
  ['Non-revenue water',r.loss+'%']
 ]
 const rows=facts.map(([k,v])=>'<tr><th scope="row">'+esc(k)+'</th><td>'+v+'</td></tr>').join('')
 const prices=r.groups.map(g=>{
  const heading=g.charge==null?'No minimum charge':g.included?money(g.charge)+' for the first '+g.included+' m³':money(g.charge)+' fixed charge, plus the price per m³'
  const period=[g.day?'Effective '+reportDate(g.day):'Reported for 2015',g.meter?g.meter+' meter':''].filter(Boolean).join(' · ')
  const bands=g.bands.map(([lo,hi,value])=>[n(lo)+(hi?'–'+n(hi):' and above'),value])
  return '<details class="network"><summary>'+esc(g.customer)+'</summary><p>'+esc(period)+'</p><p>'+heading+'</p>'+bandTable(bands,[''])+'</details>'
 }).join('')
 const area=u.id==='balibago'?' · Angeles main branch':''
 return '<details class="block panel prices survey"><summary>2015 service and historical rates'+area+'</summary>'+
  '<p>'+link(sources.pwwa,'Philippine Water Utilities Data Book 2015 · pp. '+(r.page-1)+'–'+r.page)+'</p>'+
  '<table><tbody>'+rows+'</tbody></table>'+(r.other?'<p>'+esc(r.other)+'</p>':'')+
  '<h3>Rates by customer or area</h3>'+(r.note?'<p>'+esc(r.note)+'</p>':'')+prices+'</details>'
}
function benchmark(u){
 const r=u.benchmark
 if(!r)return ''
 const count=v=>v.toLocaleString('en-US')
 const source=surveyURL+'#page='
 const data='<p>In 2003, the system had '+count(r.total)+' connections, including '+count(r.households)+' household connections. It supplied water for '+esc(r.hours.replace('-','–'))+' hours a day. The average charge across customers was '+money(r.average)+' per m³. '+link(source+(r.page+1),'Service report')+'</p>'
 const prices=r.groups.map(([name,first,amount,...steps])=>{
  const charge=first?'First '+first+' m³ · '+money(amount):'No minimum charge'
  const costs=steps.map(([lo,hi,cost])=>[lo+(hi?'–'+hi:' and above'),cost])
  return '<details class="network"><summary>'+esc(name)+'</summary><p>'+charge+'</p>'+bandTable(costs,[''])+'</details>'
 }).join('')
 const title='Rates effective '+reportDate(r.date)
 const note=r.note?'<p>'+esc(r.note)+'</p>':''
 return '<details class="block panel prices benchmark"><summary>2003 service and historical rates</summary>'+data+
  '<h3>'+title+'</h3><p>'+(r.meter?esc(r.meter)+' meter · ':'')+link(source+r.page,'Small Towns Water Utilities Data Book · PDF p. '+r.page)+'</p>'+note+prices+'</details>'
}
function partnerRates(){
 const all=utilities.filter(x=>x.partner==='PrimeWater'&&(x.rate||x.volumeRate||x.systemRate||x.bankPrice))
 const districts=all.filter(x=>terms(x,0).min!=null).sort((a,b)=>byName(a.name,b.name))
 const others=all.filter(x=>terms(x,0).min==null)
 const table=rows=>'<table><thead><tr><th>District</th><th>Residential</th><th>Business</th></tr></thead><tbody>'+rows.map(x=>{
  const rate=rateFor(x,0)||x.volumeRate
  const label=x.name+(x.province?' · '+provinceName(x.province):'')
  return '<tr><th scope="row"><a href="'+rowLink(x)+'">'+esc(label)+'</a><small>'+esc(rateDate(rate))+'</small></th><td>'+money(terms(x,0).min)+'</td><td>'+money(terms(x,1).min)+'</td></tr>'
 }).join('')+'</tbody></table>'
 const rest=districts.length>6?'<details><summary>Show '+(districts.length-6)+' more districts</summary>'+table(districts.slice(6))+'</details>':''
 const special=others.length?'<p>Other or earlier prices · '+others.map(x=>'<a href="'+rowLink(x)+'">'+esc(x.name)+'</a>').join(' · ')+'</p>':''
 return '<section class="prices block panel district-comparison"><h2>District rates for the first 10&nbsp;m³</h2>'+
  '<p>Prices vary by district. These figures include former partnerships and earlier rates. Open the district for meter size, taxes and changes of operator.</p>'+
  table(districts.slice(0,6))+rest+special+'</section>'
}
function partnerships(u){
 if(u.id!=='primewater')return ''
 const items=utilities.filter(x=>x.partner==='PrimeWater')
 const provinces=[...new Set(items.map(x=>x.province))].sort(byName)
 const links=provinces.map(pr=>{
  const local=items.filter(x=>x.province===pr).sort((a,b)=>byName(a.name,b.name))
  return '<div><strong>'+esc(pr)+'</strong><br>'+local.map(x=>'<a href="'+rowLink(x)+'">'+esc(x.name)+'</a>'+(x.change?' ('+esc(x.change.summary||'operator update')+')':'')).join(' · ')+'</div>'
 })
 return '<section class="block panel brief partners"><h2>Water district partnerships</h2><p>Each district has its own agreement and rates. Some districts have since taken back operations.</p><div class="partner-list">'+links.join('')+'</div></section>'
}
function otherLinks(f){
 return (f.support||[]).map(s=>' · '+link(s.url,s.publisher)).join('')
}
function factLinks(u,f){
 return (f.url?link(f.url,f.publisher):cite(u.docs[f.doc],f.page))+otherLinks(f)
}
function bookLinks(pairs){
 return pairs.map(([label,url])=>link(url,label)).filter(Boolean).join(' · ')
}
function connectionNotes(u){
 const notes=(u.factbook?.facts||[]).filter(f=>f.section==='accounts')
 return notes.length?'<div class="connection-notes">'+notes.map(f=>'<p>'+esc(f.value)+' '+bookLinks(f.sources)+'</p>').join('')+'</div>':''
}
function agreements(u){
 const rows=u.relationships||[], arrangements=u.arrangements||[]
 if(!rows.length&&!arrangements.length)return ''
 const existing=[u.factbook?.summary,...(u.factbook?.facts||[]).map(f=>f.value)].filter(Boolean)
 const newText=r=>existing.reduce((text,line)=>text.replace(line,''),r.statement).trim()
 const item=r=>'<div class="topic"><h3>'+(r.id?'<a href="'+rowLink(byId.get(r.id))+'">'+esc(r.name)+'</a> · ':'')+esc(r.role)+'</h3><p>'+esc(newText(r))+' '+bookLinks(r.sources)+'</p></div>'
 const note=hasAgreement(u,'JV')?'<p>A JV record identifies an agreement. Operations may have changed since it was signed.</p>':''
 const distinct=arrangements.filter(a=>!rows.some(r=>r.statement===a.statement))
 return '<section class="block panel district-history agreements"><h2>'+(rows.length?'Related utilities and agreements':'Agreements')+'</h2>'+note+distinct.map(item).join('')+rows.slice(0,2).map(item).join('')+
  (rows.length>2?'<details><summary>More related utilities ('+(rows.length-2)+')</summary>'+rows.slice(2).map(item).join('')+'</details>':'')+'</section>'
}
function bookTop(u){
 const b=u.factbook
 if(!b)return ''
 const facts=b.facts.filter(f=>!f.section)
 return '<section class="block panel district-history introduction"><h2>'+esc(b.title)+'</h2><p class="lead">'+esc(b.summary)+'</p><p class="references">'+bookLinks(b.summarySources)+'</p>'+
  facts.map(f=>'<div class="topic"><h3>'+esc(f.label)+'</h3><p>'+esc(f.value)+' '+bookLinks(f.sources)+'</p></div>').join('')+'</section>'
}
const number=v=>v==null?'—':v.toLocaleString('en-US',{maximumFractionDigits:2})
function accountTable(rows){
 const doc=rows[0].doc
 return '<h3>Customer accounts</h3><table class="active-series"><thead><tr><th scope="col">Year</th><th scope="col">Total</th><th scope="col">Active</th><th scope="col">Billed</th></tr></thead><tbody>'+
  rows.map(a=>'<tr><th scope="row">'+a.year+'</th><td>'+number(a.total)+'</td><td>'+number(a.value)+'</td><td>'+number(a.billed)+'</td></tr>').join('')+
  '</tbody></table><p class="source">'+cite(doc,rows[0].page)+'</p>'
}
function districtTrend(u){
 const rows=u.observations
 if(!rows?.length)return ''
 const active=activeAccounts(u)
 const [date,count,production,mean]=rows[0]
 const primary=active[0]
 const notes=connectionNotes(u)
 const headline=primary&&!notes.includes(number(primary.value))&&primary.year>=Number(date.slice(0,4))?'<p>In '+primary.year+' the district reported <strong>'+number(primary.value)+' active '+esc(primary.unit)+'</strong>. '+cite(primary.doc,primary.page)+'</p>':''
 const same=primary&&primary.year===Number(date.slice(0,4))&&primary.value===count&&primary.unit==='service connections'
 const summary=same?'':'LWUA recorded '+number(count)+' service connections on '+reportDate(date)+'.'
 const amount=production?' Reported output in '+monthLabel(date)+' was '+number(production)+' m³.':''
 const use=mean?' Average use was '+number(mean)+' m³ '+(production?'for the month':'in '+monthLabel(date))+'.':''
 const periods=rows.map(([when,n,output,avg])=>'<tr><th scope="row">'+reportDate(when)+'</th><td>'+number(n)+'</td><td>'+number(output)+'</td><td>'+number(avg)+'</td></tr>').join('')
 const monthly=rows.length>1?'<details><summary>Monthly figures by year</summary><table><thead><tr><th scope="col">Report date</th><th scope="col">Connections</th><th scope="col">Output<br>m³</th><th scope="col">Mean use<br>m³</th></tr></thead><tbody>'+periods+'</tbody></table><p class="source">Last reported month in each year.</p></details>':''
 const series=rows.length>=3?'<h3>Service connections reported to LWUA</h3>'+plot(rows):''
 const hasBoth=active.some(a=>rows.some(([when])=>when.slice(0,4)===String(a.year)))
 const breakdown=active.length&&active.every(a=>a.doc.table&&a.doc.sha===primary.doc.sha)
 const compare=breakdown?accountTable(active):active.length>1||(hasBoth&&!same)||(notes&&active.length)?'<h3>Active accounts and connections</h3><table class="active-series"><thead><tr><th scope="col">District report</th><th scope="col">Active</th>'+(hasBoth?'<th scope="col">LWUA service<br>connections</th>':'')+'</tr></thead><tbody>'+active.map(a=>{
  const match=rows.find(([when])=>Number(when.slice(0,4))===a.year)
  return '<tr><th scope="row">'+activeCitation(a)+'</th><td>'+number(a.value)+'<small>'+esc(a.unit)+'</small></td>'+(hasBoth?'<td>'+(match?number(match[1])+'<small>'+reportDate(match[0])+'</small>':'—')+'</td>':'')+'</tr>'
 }).join('')+'</tbody></table>':''
 const singleEarlier=primary&&!headline&&!compare?'<p>In '+primary.year+' the district reported '+number(primary.value)+' active '+esc(primary.unit)+'. '+cite(primary.doc,primary.page)+'</p>':''
 const detail=(summary+amount+use).trim()
 return '<section class="block panel prices trend"><h2>Service connections</h2>'+notes+headline+(detail?'<p>'+detail+'</p>':'')+singleEarlier+series+monthly+compare+
  '<p class="source">'+link(historyURL(u),'LWUA · source table')+'</p></section>'
}
function monthLabel(iso){
 return new Date(iso+'T00:00:00Z').toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'})
}
function districtAccounts(u){
 const f=u.accounts
 if(!f)return ''
 const amount=x=>x!=null&&x<0?'−'+money(-x):money(x)
 function table(part,items=part.rows,heading='Account'){
  const body=items.map(([label,x,y])=>{
   const name=part.calculated&&label==='Expenses'?'Expenses (sum)':label
   return '<tr'+(label==='Assets'?' class="assets"':'')+'><th scope="row">'+esc(name)+'</th><td>'+amount(x)+'</td><td>'+amount(y)+'</td></tr>'
  }).join('')
  return '<table><thead><tr><th scope="col">'+heading+'</th><th scope="col">'+part.years[0]+'</th><th scope="col">'+part.years[1]+(part.restated?' (restated)':'')+'</th></tr></thead><tbody>'+body+'</tbody></table>'
 }
 function sources(part){
  const book=part.statement||part.comparison
  const pages=new Set([...part.rows,...(part.expenses||[])].map(r=>r[3]).filter(Boolean))
  const refs=[...pages].sort((a,b)=>a-b).map(p=>cite(u.docs[part.doc],p))
  if(book){
   refs.push(link(book.url,part.comparison?'District workbook · comparison (ZIP)':'District workbook · financial statements (ZIP)'))
   if(part.statement&&book.summary)for(const p of book.summary.pages)refs.push(cite(u.docs.find(doc=>doc.sha===book.summary.sha),p))
  }
  const note=book?.note||part.note
  return (note?'<p>'+esc(note)+'</p>':'')+'<p class="source">'+refs.join(' · ')+'</p>'
 }
 const costs=f.expenses?'<details class="network expenses"><summary>Expenses by type</summary>'+table(f,f.expenses,'Expense')+'</details>':''
 const earlier=f.previous?'<h3>Earlier balance sheet</h3>'+table(f.previous)+sources(f.previous):''
 return '<section class="block panel prices district-accounts"><h2>District finances</h2>'+table(f)+costs+sources(f)+earlier+'</section>'
}
function waterSources(u){
 if(!u.supply)return ''
 const sources=u.supply.sources.map((n,i)=>n?number(n)+' '+[['surface water source','surface water sources'],['well','wells'],['spring','springs']][i][n===1?0:1]:'').filter(Boolean)
 const water=new Intl.ListFormat('en',{type:'conjunction'}).format(sources)
 return 'LWUA listed '+water+' in '+new Date(u.supply.release+'T00:00:00Z').toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'})+'. '+link(historyURL(u),'District record')
}
function profile(u){
 if(u.partnerOnly||u.historyOnly){
  const label=u.partnerOnly?'Project partner':(u.province||'')+' · Historical district record'
  $('#profile').innerHTML='<a class="back" href="'+areaHash()+'">← Back to utility atlas</a><div class="profile-head"><h1>'+esc(u.name)+'</h1><p>'+esc(label)+'</p></div><div class="blocks factbook"><div>'+(u.historyOnly?districtHistory(u,lwuaData):agreements(u))+'</div></div>'
  return
 }
 const d=u.docs[0]

 const basis=u.areaDoc?link(u.areaDoc[0],'COA 2025 · '+u.areaDoc[1]+' p. '+u.areaDoc[2]):d?cite(d,u.page):u.registry?link(u.registry,'CDA masterlist · December 2024'):u.rate?link(rateURL(u.rate),provider(u.rate)):''
 const facts=[]
 if(u.formerNumber)facts.push(['District record',link(historyURL(u),'LWUA no. '+u.formerNumber)])
 else if(u.archive)facts.push(['Archive','This organization appears only in the supporting records. Its current water service has not been established.'])
 if(u.partner){
  const partner=u.partner==='PrimeWater'&&byId.has('primewater')?'<a href="#utility/primewater">PrimeWater</a> (now Hiraya Water)':esc(u.project?.partner||u.partner)
  const source=u.partnerRef?link(u.partnerRef,u.partnerRefLabel||(u.project?'DBM · June 2026, project '+u.project.row:'2025 audit · p. 1')):link(sources.lwua,'LWUA partnerships')
  facts.push([u.partnerRole||'Partner named in the agreement',partner+' '+source])
 }
 if(u.change&&!u.change.inHistory&&!u.factbook?.omit?.includes(u.change.title||'Change in operations'))facts.push([u.change.title||'Change in operations',esc(u.change.text)+' '+(u.change.url?link(u.change.url,u.change.label):cite(u.docs[u.change.doc],u.change.page))])
 if(u.update&&!u.factbook?.omit?.includes(u.update.title))facts.push([u.update.title,esc(u.update.text)+' '+link(u.update.url,u.update.label)])
 if(u.projectInfo){
  const spec=u.projectInfo
  facts.push([spec.title,esc(spec.partner)+' '+link(sources.dbm+'#page='+spec.page,'DBM · June 2026, project '+spec.row)])
 }
 if(!u.factbook&&u.summary&&u.kind!=='Cooperative')facts.push([u.subject||(u.kind==='Concession'?'Concession area':u.kind==='Municipal'?'Operator':'Service'),esc(u.summary)+' '+basis])
 for(const f of u.facts||[])if(f.value&&!f.superseded&&!u.factbook?.omit?.includes(f.label))facts.push([f.label,esc(f.value)+' '+factLinks(u,f)])
 if(u.supply&&!u.factbook?.omit?.includes('Water sources'))facts.push(['Water sources',waterSources(u)])
 if(u.bank?.connections&&!u.observations){
  const b=u.bank
  const volume=b.production?' · '+b.production.toLocaleString('en-US')+' m³ produced that month':''
  facts.push(['Service on '+reportDate(b.asOf),b.connections.toLocaleString('en-US')+' service connections'+volume+'. '+link(historyURL(u),'LWUA history')])
 }else if(u.bank&&!u.observations&&!u.supply){
  facts.push(['LWUA district number',link(historyURL(u),u.bank.ccc+' · District record')])
 }
 if(u.lwua?.address&&u.lwua.address!=='0')facts.push(['District office',esc(u.lwua.address)+' '+link(sources.lwua,'LWUA directory')])
 if(u.localIncome){
  const f=u.localIncome
  const town=pretty(townsById.get(f.psgc))
  const source=link(f.source,f.page?'2025 accounts · PDF p. '+f.page:'2025 accounts · business income')
  facts.push(['Waterworks fee income','The local government of '+esc(town)+' reported '+money(Number(f.current))+' in 2025 and '+money(Number(f.prior))+' in 2024. '+source])
 }

 if(u.registry)facts.push(['Cooperative registration',esc(u.id.replace('coop-',''))+' '+basis])
 const title=u.kind==='District'&&u.factbook?'District details':facts.length===1&&facts[0][0]==='District office'?'District information':u.id==='primewater'?'Company details':u.kind==='District'?'District operations':u.kind==='Concession'?'Service area and operator':u.kind==='Private'?'Company and service':'Local water service'
 const summarySupply=facts.length===1&&facts[0][0]==='Water supply'
 const story=facts.length?'<section class="block panel brief story'+(summarySupply?' supply-only':'')+'"><h2>'+title+'</h2><dl>'+facts.map(([label,value])=>'<dt>'+esc(label)+'</dt><dd>'+value+'</dd>').join('')+'</dl></section>':''
 const additions=(u.factbook?.facts||[]).filter(f=>f.section==='fees')
 const charges=additions.length?'<section class="block panel story district-fees"><h2>Billing and fees</h2>'+additions.map(f=>'<div class="topic"><h3>'+esc(f.label)+'</h3><p>'+esc(f.value)+' '+bookLinks(f.sources)+'</p></div>').join('')+'</section>':''
 const rates=u.id==='primewater'?partnerRates():pricing(u)+(u.supplementalRate?volumePricing(u.supplementalRate):'')+charges+(u.announcedRate?volumePricing(u.announcedRate):'')+earlierPricing(u)
 const main=u.factbook?bookTop(u)+agreements(u)+rates:summarySupply?rates+story:story+rates
 const counts=connections(u)
 const besideRates=(rates||u.observations||u.factbook)&&u.towns.length<=8&&!u.areaNumbers
 const districtAside=u.towns.length<=8&&!u.areaNumbers
 const districtData=(u.factbook?story:'')+districtTrend(u)
 const right=areaBlock(u)+(districtAside?districtData:'')+(besideRates?counts:'')
 $('#profile').innerHTML='<a class="back" href="'+areaHash()+'">← Back to utility atlas</a><div class="profile-head"><h1>'+esc(u.name)+'</h1><p>'+esc(u.provinces.length>2?u.provinces.length+' provinces':u.provinces.length===2?u.provinces.join(' and '):provinceName(u.province))+' · '+typeNames[u.kind]+(u.arrangements?' · '+esc(u.arrangements.map(a=>a.role).join(' · ')):'')+'</p></div>'+
 '<div class="blocks factbook"><div>'+main+districtHistory(u,lwuaData)+(districtAside?'':districtData)+(besideRates?'':counts)+partnerships(u)+operations(u)+districtAccounts(u)+survey2015(u)+benchmark(u)+'</div><aside>'+right+'</aside></div>'
}
let current=null,scrollPos=0
function normalizeBookmark(){
 // Water links shared before adoption of Power Atlas navigation.
 if(location.hash.endsWith('utility/bulakan-bulacan'))history.replaceState(null,'',location.hash.replace('bulakan-bulacan','bulacan-bulacan'))
 const [area,id]=location.hash.split('/utility/')
 if(id){
  if(area.length>1)restorePlace(area.slice(1))
  const target=byId.has(id)?'#utility/'+id:id==='sources'?'#sources':'#explore'
  history.replaceState(null,'',target)
  return
 }
 if(/^#(explore|place|area|region|utility|sources)(\/|$)/.test(area)||area.length<2)return
 history.replaceState(null,'',oldPlace(area.slice(1)))
}
function oldPlace(value){
 let key
 try{key=decodeURIComponent(value)}catch{return '#explore'}
 if(townsById.has(key))return '#place/'+key
 if(geoNames[key])return regionUrl(key)
 return groups.includes(key)?'#area/'+encodeURIComponent(key===ncr?'NCR':key):'#explore'
}
function restorePlace(value){
 const [mode,key]=oldPlace(value).split('/')
 const town=mode==='#place'?townsById.get(key):null
 const province=town?.province||(mode==='#area'?(key==='NCR'?ncr:decodeURIComponent(key)):'')
 drill(province,town?.psgc||'',false,mode==='#region'?key:regionOf(province))
}
function route(){
 const wasProfile=!$('#profile').hidden
 current=location.hash.startsWith('#utility/')?byId.get(location.hash.slice(9)):null
 const view=!!current||location.hash==='#sources'
 if(view&&!wasProfile)scrollPos=scrollY
 $('#explorer').hidden=view
 $('#profile').hidden=!view
 document.title=current||view?(current?current.name:'Sources & methods')+' · Water Atlas PH':'Water Distribution Utilities in the Philippines'
 if(view){
  if(current)profile(current)
  else $('#profile').innerHTML='<a class="back" href="'+areaHash()+'">← Back to utility atlas</a><div class="block panel methods">'+methods()+'</div>'
  scrollTo(0,0)
 }else if(wasProfile){
  if(camera)refresh(false)
  scrollTo(0,scrollPos)
 }
}
history.scrollRestoration='manual'
$('#export').onclick=()=>{
 const header=['id','name','type','partner','operations_note','area','basis','PSGCs','register_ids','register_source','class','meter','period','first_10_m3_PHP','11-20_PHP_per_m3','rate_source','record','notes','higher_tiers_PHP_per_m3','tariff_table','operating_change_source','registration_cases','factbook','minimum_volume_m3','minimum_PHP','other_volume_bands_PHP_per_m3','capped_volume_m3','maximum_PHP','later_update','later_update_source']
 header.push('historical_price','LWUA_district_number','LWUA_report_date','service_connections','production_m3_per_month','LWUA_district_record','local_government_PSGC','LGU_waterworks_income_2025_PHP','LGU_waterworks_income_2024_PHP','LGU_income_statement','active_year','active_count','active_unit','active_source','district_profile','district_fees','project_partner_role','concessionaire','service_area_year','account_transfers','other_unit_rates','other_unit_rates_source','active_count_notes','active_count_note_sources','billed_accounts','total_accounts','disputed_charge','headline','introduction','introduction_sources','service_area_note','service_area_sources')
 header.push('registered_names','management','registered_offices','connection_types','registered_service','annual_service','active_report','tariff_report_section','agreements','related_profiles','relationship_details','relationship_sources')
 const data=[header]
 const file=v=>publicURL(v)?new URL(v,location.href).href:''
 if(current?.historyOnly||current?.partnerOnly){
  const u=current
  const rows=[['ID','Name','Role','Record','Sources']]
  for(const r of u.relationships||[])rows.push([u.id,u.name,r.role,r.name+' · '+r.statement,r.sources.map(x=>x[1]).join(' | ')])
  if(u.historyOnly){
   const c=u.historyNumbers[0],d=lwuaData.districts[c]
   const button=document.querySelector('[data-lwua-save]')
   if(button)return button.click()
   rows.push([u.id,u.name,'CCC '+c,[d.province,d.office,d.past?.status,d.past?.category,...(d.past?.places||[])].filter(Boolean).join(' · '),[d.directory&&lwuaData.releases['Directory 2024'],d.past?.url].filter(Boolean).join(' | ')])
  }
  return saveCSV(rows)
 }
 const list=current?.id==='primewater'?[current,...utilities.filter(u=>u.partner==='PrimeWater')]:current?[current]:sorted()
 for(const u of list){
  const registers=u.register||[]
  const byRecord=field=>registers.map(r=>[r.id,field(r)]).filter(([,v])=>v).map(([id,v])=>id+' '+v).join(' | ')
  const registered=[byRecord(r=>r.name),byRecord(r=>r.management),byRecord(r=>r.officeAddress||locationName(r.office)),byRecord(r=>supplyTypes[r.level]||r.level),byRecord(r=>Object.entries(r.service).map(([code,names])=>[locationName(code),...names].filter(Boolean).join(', ')).join(' / '))]
  const annual=[...registers,...(u.earlierReports||[])].flatMap(r=>(r.indicators||[]).map(([year,rate,hours,nrw])=>[r.id,year,rate!=null?'PHP '+rate+'/m3 average':'',hours!=null?hours+' hours/day':'',nrw!=null?nrw+'% non-revenue water':''].filter(Boolean).join(' '))).join(' | ')
  const report=u.change?.doc==null?null:u.docs[u.change.doc]
  const changeURL=u.change?.sourceURL||(u.change?.url?file(u.change.url):'')||(report?documentURL(report,u.change.page):u.serviceNotice?file(u.serviceNoticeURL):'')
  const selectedSource=u.serviceNotes?.[state.town]?.find(note=>note.newArea)
  const localRef=(selectedSource?{url:file(selectedSource.url),basis:'Published service area'}:null)||u.locationSources?.[state.town]||(u.communities?.[state.town]?{url:u.communitySource,basis:'Published service area'}:null)
  const branch=branchOnly(u,state.town)
  const answerBasis=branch?'Company branch only':localRef?.basis||u.basis
  const answerSource=branch?u.branchList.url:localRef?.url||file(u.documentedURL)||u.operatorSource||u.docs[0]?.url||u.registry||''
  const sourcesForUtility=[registers.length?sources.nwrb:'',u.lwua?sources.lwua:'',u.operatorSource,u.communitySource].filter(Boolean)
  const latest=activeAccounts(u)[0]
  const ref=latest?documentURL(latest.doc,latest.page):''

  const district=[u.factbook?.title,u.factbook?.summary,...(u.factbook?.facts||[]).filter(f=>!f.section).map(f=>f.value)].filter(Boolean).join(' ')
  const countNotes=(u.factbook?.facts||[]).filter(f=>f.section==='accounts')
  const countLinks=countNotes.flatMap(f=>f.sources.map(([,url])=>file(url)))
  const fees=(u.factbook?.facts||[]).filter(f=>f.section==='fees').map(f=>f.value).join(' ')
  const moves=Object.values(u.transfers||{}).map(m=>m.text).join(' ')
  const row=(kind,r,min,extra,source,notes,prices,table,amount,base,bands,capVolume,cap)=>{
   data.push([u.id,u.name,u.kind,u.partner||u.partnerDisplay,u.change?.text||(u.serviceNotice||''),u.province,answerBasis,u.ids.join('|'),registers.map(s=>s.id).join('|'),
    sourcesForUtility.join(' | '),kind,r?.meter,rateDate(r),min,extra,file(source),answerSource,
    notes,prices,file(table),changeURL,registers.map(s=>s.case).filter(Boolean).join('|'),file(rowLink(u)),amount,base,bands,capVolume,cap,u.update?.text,u.update?.url,r?.historical?'Yes':'',u.bank?.ccc,u.bank?.asOf,u.bank?.connections,u.observations?.find(r=>r[0]===u.bank.asOf)?.[2],u.bank?file(historyURL(u)):'',u.localIncome?.psgc,u.localIncome?.current,u.localIncome?.prior,file(u.localIncome?.source),latest?.year,latest?.value,latest?.unit,file(ref),district,fees,u.partnerRole,u.concessionaire,u.villageYear||u.areaNumbers?.year,moves,u.supplementalRate?.historical?u.supplementalRate.title:u.supplementalRate?.groups.map(g=>g[0]+' 1–'+g[3][0]+' m³ = '+g[3][1]+' PHP/m³').join(' | '),file(u.supplementalRate?.url),countNotes.map(f=>f.value).join(' '),countLinks.join(' | '),latest?.billed,latest?.total,r?.disputed?'Yes':'',
    u.factbook?.title,u.factbook?.summary,u.factbook?.summarySources.map(([,url])=>file(url)).filter(Boolean).join(' | '),u.factbook?.territory.description,u.factbook?.territory.sources.map(([,url])=>file(url)).filter(Boolean).join(' | '),
    ...registered,annual,latest?[latest.doc.name,latest.doc.section||latest.doc.item,latest.page?'p. '+latest.page:''].filter(Boolean).join(' · '):'',r?.section,
    u.arrangements?.map(a=>a.role+' · '+a.statement).join(' | '),u.related?.join('|'),
    u.relationships?.map(a=>a.name+' · '+a.role+' · '+a.statement).join(' | '),
    [...(u.arrangements||[]),...(u.relationships||[])].flatMap(a=>a.sources.map(([,url])=>file(url))).filter(Boolean).join(' | ')])
  }
  for(const r of [u.volumeRate,current&&u.announcedRate,current&&u.supplementalRate].filter(Boolean)){
   const choices=current?r.groups.map((_,i)=>[i,i]):classes().flatMap(c=>(tariffGroups(r,c)||[priceGroup(r,c)]).map(i=>[c,i]))
   for(const [c,i] of choices){
    const group=r.groups[i]
    if(!group||!current&&(r.byArea||group[0]==='Class unspecified'||r.historical)){
     row(labels[c])
     continue
    }
    const [label,limit,base]=group
    const bands=volumeBands(r,i).map(([low,end,cost])=>low+(end?'–'+end:' and above')+' = '+cost).join(' | ')
    const capped=r.caps?.includes(i)
    const figures=volumeTerms(r,i)
    const source=r.groupSources?.[i]?.[0]||r.url
    row(label,r.meters?{...r,meter:r.meters[i]}:r,figures.min,figures.extra,source,r.note,'',source,capped||!limit?null:limit,capped?null:base,bands,capped?limit:null,capped?base:null)
   }
  }
  if(u.volumeRate)continue
  const exportPrices=(rate,unspecified,choices)=>{
  for(const c of choices){
   const r=c===1&&!rate?.b?null:rate
   const kind=unspecified?'Class unspecified':c===0?'Residential':r?.group||'Business'
   const [min,extra]=(c===1?r?.b:r?.r)||[]
   const steps=c===1&&r?.businessTiers?r.businessTiers:r?.tiers
   const pos=c===1&&!r?.businessTiers?2:1
   const prices=steps?.filter(t=>t[pos]!=null).map(t=>t[0]+' = '+t[pos]).join(' | ')||
    (r?.later&&c===0?'31–40 = '+r.later[0]+' | 51 and above = '+r.later[1]:'')
   const local=r?.localities?.map(([br,rm,re,bm,be])=>{
    const blocks=(r.localBlocks?.[br]||[[11,20,re,be]]).map(([lo,hi,a,b])=>'PHP '+(c?b:a)+' per m3 at '+lo+(hi?'–'+hi:' and above'))
    return br+' PHP '+(c?bm:rm)+' for the first 10 m3, '+blocks.join(', ')+'.'
   }).join(' ')
   const comparison=r?.other&&c===0?'MinDA reported PHP '+r.other.r[0]+' for the first 10 m3 and PHP '+r.other.r[1]+' per m3 at 11–20 in Dec 2025.':''
   const notes=[u.announcedRate&&!current?'A new price applies from '+u.announcedRate.period+'.':'',r?.scope?r.scope+' rates only.':'',r?.note,local,comparison].filter(Boolean).join(' ')
   const url=r?(c===1&&r.businessURL?r.businessURL:rateURL(r)):''
   row(kind,r,r?.unknownVolume?null:min,extra,r?.sourceURL||url,notes,prices,url,min!=null&&!r?.unknownVolume?10:null,min)
  }
  if(current&&rate?.classes){
   const url=rateURL(rate)
   for(const [name,minimum,step,...extra] of rate.classes){
    const bands=extra.map((value,i)=>rate.tiers[i][0]+' = '+value).join(' | ')
    row(name,rate,rate.unknownVolume?null:minimum,step,rate.sourceURL||url,rate.note,bands,url,rate.unknownVolume?null:10,minimum)
   }
  }
  if(current&&rate?.businessTiers){
   const url=rateURL(rate)
   const bands=steps=>steps.map(([label,,v])=>label+' = '+v).join(' | ')
   row('Semi-business',rate,...rate.semi,url,rate.note,bands(rate.tiers),url,10,rate.semi[0])
   row('Business Group II',rate,...rate.second,url,rate.note,bands(rate.businessTiers),url,10,rate.second[0])
   for(const [label,min,step] of rate.discounts)row(label,rate,min,step,url,rate.note,'',url,10,min)
  }
  }
  if(current){
   if(u.bankPrice)exportPrices(u.bankPrice,false,[0])
   const rate=u.rate||u.systemRate
   if(rate||!u.bankPrice)exportPrices(rate,!!u.systemRate,u.systemRate?[null]:rate&&!rate.b?[0]:[0,1])
   for(const prior of u.previousRates||[])exportPrices(prior,false,prior.b?[0,1]:[0])
  }else{
   for(const c of classes()){
    const r=rateFor(u,c)
    exportPrices(!r||r.historical||r.unknownVolume||!priceApplies(r)?null:r,false,[c])
   }
  }
 }
 saveCSV(data)
}
function saveCSV(data){
 const safe=v=>typeof v==='string'&&/^[\s]*[=+@-]/.test(v)?"'"+v:String(v??'')
 const csv=data.map(row=>row.map(v=>'"'+safe(v).replaceAll('"','""')+'"').join(',')).join('\r\n')
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}))
 a.download=(current?current.id:'water-atlas')+'.csv'
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}

// Geographic controls and map adapted from Power Atlas.
const {places}=atlas;
const ncr='Metro Manila';
const pretty=p=>p.name.replace(/^City of (.+)$/,'$1 City').replace(/'S\b/g,'’s');
const provinceName=p=>p===ncr?'NCR · Metro Manila':p.startsWith('City of Isabela')?'Isabela City':p;
const groups=[...new Set(places.map(p=>p.province))].sort((a,b)=>byName(provinceName(a),provinceName(b)));
const historical=Object.entries(lwuaData.districts).filter(([,d])=>!d.id).map(([c,d])=>({
 id:'lwua-'+c,name:d.name+' Water District',province:d.province,historyNumbers:[c],historyOnly:true,
 search:[d.name,d.directory,d.past?.name,d.province,'CCC '+c,'LWUA '+c].filter(Boolean).map(normalize)
}))
const extraBooks=[...partners,...historical]
const byId=new Map(records.concat(extraBooks).map(u=>[u.id,u]));
for(const u of records)for(const r of [...(u.register||[]),...(u.earlierReports||[])]){
 const alias='nwrb-'+r.id.toLowerCase()
 if(!byId.has(alias))byId.set(alias,u)
}
const allPlaces=places.slice().sort((a,b)=>byName(pretty(a),pretty(b)));
for(const u of records){
 u.towns=u.ids.map(k=>townsById.get(k)).sort((a,b)=>byName(pretty(a),pretty(b)));
 u.provinces=[...new Set(u.towns.map(p=>provinceName(p.province)))];
}
function options(rows,first){
 return '<option value="">'+first+'</option>'+rows.map(([v,t])=>'<option value="'+esc(v)+'">'+esc(t)+'</option>').join('');
}
function townOptions(){
 $('#geoRegion').value=state.geoRegion;
 $('#province').hidden=state.geoRegion==='13';
 $('#province').innerHTML=options(groups.filter(g=>!state.geoRegion||regionOf(g)===state.geoRegion).map(p=>[p,provinceName(p)]),'All provinces');
 $('#province').value=state.province;
 const rows=allPlaces.filter(p=>state.province?p.province===state.province:!state.geoRegion||p.region===state.geoRegion);
 $('#town').innerHTML=options(rows.map(p=>[p.psgc,pretty(p)+(state.province?'':' · '+provinceName(p.province))]),'All cities & municipalities');
 $('#town').value=state.town;
}
function areaHash(){
 return state.town?'#place/'+state.town:state.province?'#area/'+encodeURIComponent(state.province===ncr?'NCR':state.province):state.geoRegion?regionUrl(state.geoRegion):'#explore';
}
function displayedAreas(u){
 return state.province?[provinceName(state.province)]:state.geoRegion?[...new Set(u.towns.filter(p=>p.region===state.geoRegion).map(p=>provinceName(p.province)))]:[...new Set(u.towns.map(p=>geoNames[p.region]))];
}
function localityCount(u){
 return state.town?1:state.province?u.towns.filter(p=>p.province===state.province).length:state.geoRegion?u.towns.filter(p=>p.region===state.geoRegion).length:u.towns.length;
}
function drill(province='',town='',push=true,region=regionOf(province)){
 state.geoRegion=region;
 state.province=province;state.town=town;
 if(push&&location.hash!==areaHash())history.pushState(null,'',areaHash());
 if(!region||!push){state.search=$('input').value='';state.type=''}
 $('#province').value=province;townOptions();
 refresh();

}
$('#province').onchange=e=>drill(e.target.value,'',true,e.target.value?regionOf(e.target.value):state.geoRegion);
$('#town').onchange=e=>drill(places.find(p=>p.psgc===e.target.value)?.province||state.province,e.target.value);
function matches(u){
 const q=normalize(state.search)
 return (!state.type||u.classification===state.type||hasAgreement(u,state.type))&&(!q||u.keywords.includes(q))
}
function list(){
 return utilities.filter(u=>matches(u)&&
   (!state.geoRegion||u.towns.some(p=>p.region===state.geoRegion&&(!state.province||p.province===state.province)&&(!state.town||p.psgc===state.town))));
}
const geo=$('#geo');
let zoom=1,cx=250,cy=295,drag=null,moved=false;
function view(){
 const w=500/zoom,h=590/zoom;
 cx=Math.max(w/2,Math.min(500-w/2,cx));cy=Math.max(h/2,Math.min(590-h/2,cy));
 geo.setAttribute('viewBox',[cx-w/2,cy-h/2,w,h].join(' '));
 geo.style.touchAction=zoom>1?'none':'pan-y';
 geo.style.cursor=zoom>1?'grab':'default';
 $$('.zoom button')[0].disabled=zoom>=6;$$('.zoom button')[1].disabled=zoom<=1;
}
function zoomBy(f){zoom=Math.max(1,Math.min(6,f?zoom*f:1));view()}
$$('.zoom button').forEach((el,i)=>el.onclick=()=>zoomBy([1.5,1/1.5,0][i]));
geo.onpointerdown=e=>{
 moved=false;
 if(zoom>1)drag=[e.clientX,e.clientY,cx,cy,geo.getScreenCTM().a];
};
geo.onpointermove=e=>{
 if(!drag)return;
 const dx=e.clientX-drag[0],dy=e.clientY-drag[1];
 if(Math.hypot(dx,dy)>4){moved=true;geo.setPointerCapture(e.pointerId);$('#tip').hidden=true}
 if(moved){cx=drag[2]-dx/drag[4];cy=drag[3]-dy/drag[4];view()}
};
geo.onpointerup=geo.onpointercancel=()=>drag=null;
const bands=['#bdcad9','#99ded4','#50bbae','#0e8c89','#095569'];
const cuts=()=>state.province||state.search||state.type?[1,2,5,10]:state.geoRegion?[1,20,50,100]:[1,100,250,500]
const band=n=>cuts().filter(limit=>n>=limit).length
const swatch=(c,t)=>'<span><i style="background:'+c+'"></i>'+esc(t)+'</span>';
function names(ids){
 const list=ids.slice(0,4).map(k=>byId.get(k).name)
 if(ids.length>4)list.push('+'+(ids.length-4)+' more')
 return list.join(' · ')||'No utility listed'
}
const shapeName=p=>state.province?pretty(p):provinceName(p.province);
let activePaths=[];
function hoverUtility(key){
 for(const el of activePaths)el.classList.remove('lit');
 activePaths=key?[...geo.querySelectorAll('path[data-ids~="'+key+'"]')]:[];
 activePaths.forEach(el=>el.classList.add('lit'));
}
let camera=null,frame=0;
function moveCamera(land,old,key,to,previousView){
 cancelAnimationFrame(frame);frame=0;
 const changed=camera&&camera.key!==key;
 const from=camera;
 camera={key,...to};
 if(!changed||!old||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const [vx,vy,vw]=previousView;
 const z=500/vw;
 zoom=1;cx=250;cy=295;view();
 const start={scale:from.scale*z,dx:(from.dx-vx)*z,dy:(from.dy-vy)*z};
 old.removeAttribute('id');
 old.setAttribute('class','outgoing');old.setAttribute('inert','');old.setAttribute('aria-hidden','true');
 old.querySelectorAll('path').forEach(p=>{p.removeAttribute('data-i');p.removeAttribute('tabindex');p.classList.remove('lit')});
 geo.prepend(old);
 const labels=geo.querySelectorAll('.callout');
 const begin=performance.now();
 function tick(now){
  const t=Math.max(0,Math.min(1,(now-begin)/700));
  const ease=t<.5?4*t*t*t:1-4*(1-t)**3;
  const scale=start.scale*(to.scale/start.scale)**ease;
  const fraction=Math.abs(to.scale-start.scale)<1e-6?ease:(scale-start.scale)/(to.scale-start.scale);
  const dx=start.dx+(to.dx-start.dx)*fraction,dy=start.dy+(to.dy-start.dy)*fraction;
  const transform='translate('+dx+' '+dy+') scale('+scale+')';
  land.setAttribute('transform',transform);
  old.setAttribute('transform',transform);
  const fade=Math.min(1,Math.max(0,(t-.33)/.6));
  old.style.opacity=1-fade;land.style.opacity=fade;
  labels.forEach(el=>el.style.opacity=Math.max(0,(t-.68)/.32));
  camera={key,scale,dx,dy};
  if(t<1)frame=requestAnimationFrame(tick);
  else{old.remove();frame=0;camera={key,...to}}
 }
 tick(begin);
}
function map(){
 const old=$('#land'),previousView=geo.getAttribute('viewBox').split(' ').map(Number);
 const key=areaHash();
 if(camera&&camera.key!==key){zoom=1;cx=250;cy=295;drag=null}

 const sub=state.province,selected=places.find(p=>p.psgc===state.town);
 const shown=sub?places.filter(p=>p.path&&p.province===sub):overview();
 // The directory narrows to the selection. Each map shape still counts
 // its own utilities under the current search and type filters.
 const eligible=new Set(utilities.filter(matches).map(u=>u.id));
 const visible=p=>p.ids.filter(k=>eligible.has(k))
 const dots=p=>bands[band(visible(p).length)]
 const tip=$('#tip');tip.hidden=true;
 const reg=state.geoRegion,label=selected?pretty(selected):sub?provinceName(sub):geoNames[reg]||'Philippines';
 $('.maptitle').innerHTML='<h2>'+esc(label)+'</h2><p>'+(selected?provinceName(sub):sub?'Choose a city or municipality':reg?'Choose a province or city':'Choose a region')+'</p>';
 $('#selection').hidden=!reg;
 if(reg)$('#selection').innerHTML='<button id="national">Philippines</button> / '+(reg!=='13'?'<a href="'+regionUrl(reg)+'">'+geoNames[reg]+'</a>':'')+(sub?(reg==='13'?'':' / ')+'<button id="provBack">'+esc(provinceName(sub))+'</button>':'')+(selected?' / <strong>'+esc(pretty(selected))+'</strong>':'')+'<button id="clearRegion">Reset ×</button>';
 geo.innerHTML='<g id="land">'+shown.map((p,i)=>{
  const dim=(state.town&&p!==selected)||((state.search||state.type)&&!p.ids.some(k=>eligible.has(k)));
  return '<path data-i="'+i+'" data-ids="'+p.ids.join(' ')+'" fill="'+dots(p)+'" opacity="'+(dim?.21:1)+'" d="'+p.path+'"/>';
 }).join('')+'</g>';
 const land=$('#land'),b=selected?land.children[shown.indexOf(selected)].getBBox():land.getBBox();
 const scale=reg?Math.min((selected?315:434)/b.width,(selected?350:457)/b.height):1;
 const dx=reg?250-scale*(b.x+b.width/2):0,dy=reg?310-scale*(b.y+b.height/2):0;
 land.setAttribute('transform','translate('+dx+' '+dy+') scale('+scale+')');
 const markers=[];
 function marker(i,tx,ty,t){
  const [lon,lat]=shown[i].xy,x=lon*scale+dx,y=lat*scale+dy,left=tx<x;
  markers.push('<g data-i="'+i+'" class="callout"><path fill="none" stroke="#7897b9" d="M'+x+' '+y+' L'+(x+(left?-1:1)*Math.min(Math.abs(ty-y),Math.abs(tx-x)*.6))+' '+ty+' H'+tx+'"/><circle cx="'+x+'" cy="'+y+'" r="3" fill="#193154" stroke="white"/><text class="lbl" x="'+(tx+(left?-5:5))+'" y="'+(ty+4)+'" text-anchor="'+(left?'end':'start')+'">'+esc(t)+'</text></g>');
 }
 if(!reg){
  // Give the densely grouped Visayas and Mindanao labels their own
  // positions. A longitude split puts most of these on the same side.
  const labels={
   '14':[136,126],'01':[124,164],'03':[124,204],'13':[91,238],
   '04':[120,272],'17':[92,399],'06':[134,315],'18':[142,356],
   '09':[158,479],'19':[119,515],'12':[151,552],
   '02':[374,149],'05':[383,226],'08':[388,294],'07':[390,349],
   '16':[425,421],'10':[369,386],'11':[410,507]
  }
  shown.forEach((p,i)=>marker(i,...labels[p.key],pretty(p)))
 }else{
  const towns=shown.map((p,i)=>({p,i})).filter(({p})=>p.xy&&(!selected||p===selected)).sort((a,b)=>a.p.xy[1]-b.p.xy[1]);
  for(const side of [-1,1]){
   const sideTowns=towns.filter(({p})=>(p.xy[0]*scale+dx<250?-1:1)===side);
   const length=sideTowns.length;
   const stride=Math.max(1,Math.ceil(length/17));
   const sampled=sideTowns.filter(({p},i)=>i%stride===0||p===selected);
   sampled.forEach(({p,i},j)=>{
    const y=sampled.length===1?308:133+j*390/(sampled.length-1);
    const tx=side===-1?Math.min(165,pretty(p).length*6.4+20):Math.max(335,480-pretty(p).length*6.4);
    marker(i,tx,y,pretty(p));
   });
  }
 }
 geo.insertAdjacentHTML('beforeend',markers.join(''));
 for(const label of geo.querySelectorAll('.lbl')){
  const box=label.getBBox();
  const shift=Math.max(0,7-box.x)+Math.min(0,493-box.x-box.width);
  if(shift)label.setAttribute('dx',shift);
 }
 for(const [i,el] of [...land.children].entries()){
  const item=shown[i]
  el.setAttribute('role','link')
  const count=visible(item).length
  el.setAttribute('aria-label',(sub?pretty(item):item.name)+' · '+count+(count===1?' listing':' listings'))
  el.setAttribute('tabindex',selected&&item!==selected?'-1':'0')
  el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();moved=false;geo.onclick(e)}}
 }
 function hit(e){return shown[e.target.closest('[data-i]')?.dataset.i]}
 geo.onclick=e=>{
  const p=hit(e);if(!p||moved||frame&&e.type!=='keydown')return;
  if(!sub){if(reg)drill(p.key);else drill(p.key==='13'?ncr:'','',true,p.key)}
  else drill(sub,p.psgc);
 };
 let last;
 function leave(){tip.hidden=true;last=null;hoverUtility(null)}
 geo.onpointerleave=leave;
 geo.onmouseover=e=>{
  const p=hit(e);if(!p||drag||frame)return leave();
  if(p===last)return;
  last=p;
  
  const box=$('.map').getBoundingClientRect();
  const ids=visible(p)
  tip.innerHTML=!sub?'<strong>'+esc(p.name)+'</strong><small>'+ids.length+(ids.length===1?' utility · ':' utilities · ')+p.count+' localities</small>':'<strong>'+esc(pretty(p))+' · '+esc(provinceName(p.province))+'</strong><small>'+esc(names(ids))+'</small>';
  tip.hidden=false;
  tip.style.left=Math.max(7,Math.min(e.clientX-box.left+10,box.width-tip.offsetWidth-8))+'px';
  tip.style.top=Math.max(4,e.clientY-box.top-tip.offsetHeight-12)+'px';
 };
 const bins=cuts()
 const legend=['0',...bins.map((n,i)=>!bins[i+1]?n+'+':bins[i+1]===n+1?n:n+'–'+(bins[i+1]-1))]
 $('.legend').innerHTML='<b>Listed utilities</b>'+legend.map((t,i)=>swatch(bands[i],t)).join('')
 view();
 moveCamera(land,old,key,{scale,dx,dy},previousView);
}
function branchOnly(u,code){
 return !!(code&&u.branchList?.ids.includes(code)&&!u.documented?.includes(code)&&!u.locationSources?.[code]&&!u.register?.some(r=>r.service[code]))
}
function locationName(code){
 const town=townsById.get(code)
 return town?pretty(town)+', '+provinceName(town.province):''
}
function registrationDetails(u,reg){
 if(!reg.length)return ''
 // Keep identical returns together. Only repeat service areas when the
 // geography panel uses a newer table or a different footprint.
 const groups=new Map()
 for(const r of reg){
  const missing=Object.entries(r.service).filter(([code])=>!u.ids.includes(code)||u.areaNumbers?.areas[code]?.length||u.areaVillages?.[code]?.length||u.areaNotes?.[code])
  const fields=[
   ['Registered name',r.name],
   ['Management',r.management],
   ['NWRB case',r.case],
   ['Office',r.officeAddress||locationName(r.office)],
   ['Connection type',supplyTypes[r.level]||r.level],
   ...missing.map(([code,names])=>['Reported service', [locationName(code),names.join(', ')].filter(Boolean).join(' · ')])
  ].filter(([,value])=>value)
  const key=JSON.stringify([fields,r.service])
  if(!groups.has(key))groups.set(key,{fields,records:[]})
  groups.get(key).records.push(r)
 }
 const items=[...groups.values()].map(({fields,records})=>'<div class="registration-entry" style="overflow-wrap:anywhere;margin-block:10px">'+records.map(registerLink).join(' · ')+fields.map(([k,v])=>'<div><strong>'+esc(k)+'</strong> '+esc(v)+'</div>').join('')+'</div>')
 const title=reg.length===1?'Registered operator and office':'Registered systems and offices'
 return '<details class="network registration"><summary>'+title+'</summary>'+items.join('')+'<p>'+link(sources.nwrb,'Look up a provider in Listahang Tubig')+'</p></details>'
}
function areaBlock(u){
 if(!u.towns.length)return ''
 const reg=u.register||[]
 const officeOnly=officeLocation(u)
 const service=reg.some(r=>Object.keys(r.service).length)||['MPIW service area','Reported service','Concession notice','Audit report · service area','Provincial service area','Operator report','Published service area','Municipal service record'].includes(u.basis)
 const heading=u.factbook?.territory?.heading||(u.id==='primewater'?'Local systems registered to PrimeWater':u.branchList?'Service areas and branches':officeOnly?'Office location':service?'Service area':u.kind==='District'?'District location':'Location')
 const territory=u.factbook?.territory
 const scope=territory?.description?'<p>'+esc(territory.description)+' '+bookLinks(territory.sources)+'</p>':u.id==='primewater'?'<p>NWRB lists these systems under the company’s name. The district partnerships appear separately.</p>':officeOnly?'':u.basis==='LWUA directory'?'<p>'+link(u.operatorSource||sources.lwua,'LWUA district directory')+'</p>':''
 const branch=reg.length>1
 const q=normalize(state.search)
 const siteMatch=(r,p)=>q.length>=3&&!u.exact.some(v=>v.includes(q))&&r.service[p.psgc]&&[r.name,r.id,r.case,...r.service[p.psgc]].some(v=>normalize(v||'').includes(q))
 const villages=p=>u.areaNumbers?.areas[p.psgc]||[]
 const namedVillages=p=>u.areaVillages?.[p.psgc]||[]
 const villageWord=s=>normalize(s).replace(/^santa/,'sta').replace(/^santo/,'sto').replace(/ii$/,'2').replace(/i$/,'1')
 const isVillage=name=>q.length>=3&&villageWord(name).includes(villageWord(q))
 const sites=p=>u.communities?.[p.psgc]||[]
 const projectMatch=site=>q.length>=3&&site.some(field=>normalize(field).includes(q))
 const noteMatch=p=>u.serviceNotes?.[p.psgc]?.some(s=>s.names.some(isVillage))
 const matched=new Set(u.towns.filter(p=>noteMatch(p)||sites(p).some(projectMatch)||reg.some(r=>siteMatch(r,p))||villages(p).some(([name])=>isVillage(name))||namedVillages(p).some(isVillage)))
 const relevant=p=>matched.has(p)?2:Number(state.town?p.psgc===state.town:state.province?p.province===state.province:state.geoRegion?p.region===state.geoRegion:false)
 const sorted=u.towns.slice().sort((a,b)=>Number(relevant(b))-Number(relevant(a))||(u.areaNumbers||u.areaVillages?u.ids.indexOf(a.psgc)-u.ids.indexOf(b.psgc):0)||byName(a.province,b.province)||byName(pretty(a),pretty(b)))
 const rows=sorted.map(p=>{
  const move=u.transfers?.[p.psgc]
  const handoff=move?'<p>'+esc(move.text)+' '+link(move.url,'Account transfer')+' · <a href="#utility/'+esc(move.to)+'">'+esc(byId.get(move.to).name)+'</a></p>':''
  const additions=(u.serviceNotes?.[p.psgc]||[]).filter(s=>s.text&&s.text!==s.scope&&s.text!==s.newArea&&!(s.url===u.coverageSource&&s.names?.length&&s.names.every(n=>namedVillages(p).includes(n)))).map(s=>'<p>'+esc(s.text)+' '+link(s.url,s.scope?s.scope+' · '+s.year:'Account transfer')+otherLinks(s)+'</p>').join('')
  const site='<button data-town="'+p.psgc+'">'+esc(pretty(p))+' · '+esc(provinceName(p.province))+'</button>'+handoff+additions
  const systems=reg.filter(r=>officeOnly?r.office===p.psgc:r.service[p.psgc]).sort((a,b)=>Number(!!siteMatch(b,p))-Number(!!siteMatch(a,p)))
  const counts=villages(p)
  if(counts.length){
   const total=counts.reduce((count,r)=>count+r[1],0)
   const details=counts.map(([name,n])=>'<tr'+(isVillage(name)?' class="hit"':'')+'><td>'+esc(name)+'</td><td>'+n.toLocaleString('en-US')+'</td></tr>').join('')
   const caption=total.toLocaleString('en-US')+' active '+u.areaNumbers.unit+' · '+counts.length+' barangay'+(counts.length>1?'s':'')
   const open=matched.has(p)||state.town===p.psgc||counts.length<5
   return '<div class="village-accounts">'+site+'<details class="network"'+(open?' open':'')+'><summary>'+caption+'</summary><table><thead><tr><th>Barangay</th><th>Active in '+u.areaNumbers.year+'</th></tr></thead><tbody>'+details+'</tbody></table></details></div>'
  }
  if(namedVillages(p).length){
   const names=namedVillages(p).slice().sort(byName)
   const open=matched.has(p)||state.town===p.psgc||names.length<=6
   const list=names[0]==='All'?'<p>All barangays in '+u.villageYear+'</p>':'<details class="barangays"'+(open?' open':'')+'><summary>Barangays listed'+(u.villageYear?' in '+u.villageYear:'')+'</summary><ul>'+names.map(n=>'<li'+(isVillage(n)?' class="hit"':'')+'>'+esc(n)+'</li>').join('')+'</ul></details>'
   return '<div class="village-accounts">'+site+list+'</div>'
  }
  const detail=u.areaNotes?.[p.psgc]
  if(detail)return '<div class="branch-site">'+site+'<small>'+esc(detail)+'</small></div>'
  const reference=u.locationSources?.[p.psgc]
  if(reference&&!systems.length)return '<div class="branch-site">'+site+'<small>'+link(reference.url,reference.publisher)+'</small></div>'
  if(!systems.length&&u.branchList?.ids.includes(p.psgc))return '<div class="branch-site">'+site+'<small>'+link(u.branchList.url,'Company branch')+'</small></div>'
  if(!systems.length&&!sites(p).length)return site
  // Some districts file a main return plus individual barangay returns.
  // Keep each source on its barangay without repeating the area list.
  const groups=new Map()
  for(const r of systems){
   const name=registeredName(u,r)
   const label=branch&&u.id!=='partido'&&normalize(name)!==normalize(u.name)&&normalize(name)!=='waterdistrict'?name:''
   const names=(r.service[p.psgc]||[]).filter(Boolean).sort(byName)
   const key=JSON.stringify([normalize(label),names])
   if(!groups.has(key))groups.set(key,{label,names,records:[]})
   groups.get(key).records.push(r)
  }
  const parts=[...groups.values()]
  const primary=parts.find(v=>!v.label&&v.names.length>1)
  const refs=new Map()
  if(u.kind==='District'&&primary&&parts.length>4&&parts.every(v=>v===primary||v.names.length===1&&primary.names.includes(v.names[0]))){
   for(const v of parts)if(v!==primary){
    const name=v.names[0]
    refs.set(name,[...(refs.get(name)||[]),...v.records])
   }
   parts.splice(0,parts.length,primary)
  }
  // Some districts filed overlapping versions of the same inventory.
  // Collapse a strict subset only when one actual return covers every
  // listed barangay and the same district filed all of the returns.
  let shorter=''
  if(u.kind==='District'&&parts.length>1&&new Set(systems.map(r=>r.level)).size===1&&systems.every(r=>normalize(r.name).startsWith(normalize(u.name)))){
   const covered=parts.find(v=>v.names.length>1&&parts.every(other=>v===other||other.names.length<v.names.length&&other.names.every(n=>v.names.includes(n))))
   if(covered){
    const also=parts.filter(v=>v!==covered)
    shorter='<small>'+also.map(v=>v.records.map(registerLink).join(' · ')+(v.records.length>1?' list ':' lists ')+v.names.length+' of these barangays').join('<br>')+'</small>'
    covered.label=''
    parts.splice(0,parts.length,covered)
   }
  }
  const projects=sites(p)
  const reported=projects.length?'<div class="local-network"><b>Developments served</b><ul class="developments">'+projects.map(([name,address,note])=>'<li'+(projectMatch([name,address,note])?' class="hit"':'')+'>'+esc(name)+(note||address?'<small>'+esc(note||address)+'</small>':'')+'</li>').join('')+'</ul>'+link(u.communitySource,u.communityLabel)+'</div>':''
  const content=(u.towns.length===1&&parts.length<=4?'':handoff+additions)+reported+parts.map(({label,names,records})=>{
   const all=names.some(x=>x.toLowerCase()==='all')
   const named=names.filter(x=>x.toLowerCase()!=='all')
   const hits=new Set(named.filter(x=>isVillage(x)||refs.get(x)?.some(r=>siteMatch(r,p))))
   const villages=named.length>7||refs.size?'<details class="barangays"'+(hits.size?' open':'')+'><summary>'+named.length+' barangays listed by NWRB</summary><ul>'+named.map(x=>'<li'+(hits.has(x)?' class="hit"':'')+'>'+esc(x)+(refs.has(x)?'<br>'+refs.get(x).map(registerLink).join(' · '):'')+'</li>').join('')+'</ul></details>':named.length?'<b>'+(named.length===1?'Barangay listed by NWRB':'Barangays listed by NWRB')+'</b> '+esc(named.join(', ')):all?'The undated NWRB service area lists all barangays.':''
   return '<div class="local-network">'+(label?'<strong>'+esc(label)+'</strong>':'')+(villages?'<div>'+villages+'</div>':'')+(branch&&new Set(reg.map(x=>x.level)).size>1?'<small>'+esc(supplyMethod(records))+'</small>':'')+records.map(registerLink).join(' · ')+shorter+'</div>'
  }).join('')
  if(u.towns.length===1&&parts.length<=4)return site+content
  const open=state.town===p.psgc||state.province===p.province&&u.towns.length<6||matched.has(p)&&matched.size<=4
  return '<details class="network"'+(open?' open':'')+'><summary>'+esc(pretty(p))+' · '+esc(provinceName(p.province))+'</summary>'+content+'<button data-town="'+p.psgc+'">All utilities in '+esc(pretty(p))+' →</button></details>'
 }).join('')
 const duplicateArea=territory?.description&&territory.sources.some(([,url])=>url===u.coverageSource)
 const areaCitation=u.coverageSource&&!duplicateArea?'<p class="source">'+link(u.coverageSource,'Service area'+(u.villageYear?' · '+u.villageYear:''))+'</p>':''
 const record=u.areaNumbers?'<p class="source">'+link(u.areaNumbers.source,'Barangay table · '+u.areaNumbers.year)+'</p>':''
 return '<section class="block panel geography"><h2>'+esc(heading)+'</h2>'+scope+'<div class="townlinks">'+rows+'</div>'+record+areaCitation+registrationDetails(u,reg)+'</section>'
}
$('#profile').onclick=e=>{
 const b=e.target.closest('[data-town]');
 if(b)location.hash='#place/'+b.dataset.town;
};
$('#table').onmouseover=e=>{
 const row=e.target.closest('tr[data-link]');
 if(row)hoverUtility(row.dataset.link.split('/')[1]);
};
$('#table').onmouseleave=()=>hoverUtility(null);
function showRoute(){
 if(/^#utility\/(?:hiraya|hiraya-water|nwrb-15wu013528|nwrb-17wu027805)$/i.test(location.hash))history.replaceState(null,'','#utility/primewater')
 const oldId=/^#utility\/nwrb-(\d{2}wu\d{6})$/i.exec(location.hash);
 if(oldId&&!byId.has('nwrb-'+oldId[1].toLowerCase())){
  const target=utilities.find(u=>u.register?.some(r=>r.id===oldId[1].toUpperCase()))
  if(target){
   history.replaceState(null,'','#utility/'+target.id)
   return showRoute()
  }
  history.replaceState(null,'','#sources');
  return route();
 }
 if(oldId&&byId.has('nwrb-'+oldId[1].toLowerCase()))history.replaceState(null,'',rowLink(byId.get('nwrb-'+oldId[1].toLowerCase())));
 normalizeBookmark();
 route();
 if(current||location.hash==='#sources')return;
 const [mode,key]=location.hash.split('/');
 const town=mode==='#place'?places.find(p=>p.psgc===key):null;
 const province=town?.province||(mode==='#area'&&groups.find(g=>encodeURIComponent(g===ncr?'NCR':g)===key))||'';
 const region=mode==='#region'&&geoNames[key]?key:regionOf(province);
 const area=region==='13'?ncr:province;
 if(state.geoRegion!==region||state.province!==area||state.town!==(town?.psgc||''))drill(area,town?.psgc||'',false,region);
 else if(!camera)refresh();
}

const geoNames={'01':'Ilocos Region','02':'Cagayan Valley','03':'Central Luzon','04':'CALABARZON','05':'Bicol Region','06':'Western Visayas','07':'Central Visayas','08':'Eastern Visayas','09':'Zamboanga Peninsula','10':'Northern Mindanao','11':'Davao Region','12':'SOCCSKSARGEN','13':'NCR','14':'Cordillera (CAR)','16':'Caraga','17':'MIMAROPA','18':'Negros Island Region','19':'BARMM'};
for(const u of records){
 // Keep brands and abbreviations searchable without replacing the utility's name.
 const terms=[...new Set([u.name,u.short,...(u.aliases||[])].filter(Boolean))]
 for(const c of u.historyNumbers||[]){
  const d=lwuaData.districts[c]
  terms.push('CCC '+c,'LWUA '+c,...[d.name,d.directory,d.past?.name].filter(Boolean))
 }
 u.exact=terms.map(normalize)
 u.nameBase=u.exact[0].replace(/(?:waterdistrict|(?:municipal)?waterworks|water(?:services?)?cooperative)$/,'')
 u.primaryWords=terms.flatMap(v=>v.split(/\s+/).map(normalize))
 const localities=u.towns.flatMap(p=>[geoNames[p.region],p.name,pretty(p),p.psgc,p.province])
 const networks=(u.register||[]).flatMap(r=>[r.name,r.id,r.case,r.officeAddress,...Object.values(r.service).flat()])
 const villages=Object.values(u.areaNumbers?.areas||{}).flat().map(r=>r[0]).concat(Object.values(u.serviceNotes||{}).flat().flatMap(s=>s.names),Object.values(u.areaVillages||{}).flat().filter(n=>n!=='All'),Object.values(u.communities||{}).flat(2))
 if(officeLocation(u)&&u.factbook?.title.startsWith('Registered office'))villages.push(u.factbook.title.replace(/^Registered offices? in /,''))
 u.keywords=terms.concat(localities,networks,villages,u.relatedTerms||[],[u.bulkSupplier,u.partner,u.partner==='PrimeWater'?'Hiraya Water':'',u.partnerDisplay,u.project?.partner,u.projectInfo?.partner,u.province,u.rate?.label]).filter(Boolean).map(normalize).join('|')
}
const regionCodes=['13','14','01','02','03','04','17','05','06','18','07','08','09','10','11','12','16','19'];
const regionOf=province=>places.find(p=>p.province===province)?.region||'';
const regionUrl=k=>k==='13'?'#area/NCR':'#region/'+k;
const geographicRows=keys=>keys.map(key=>{
 const group=places.filter(p=>p.region===key||p.province===key);
 const ids=[...new Set(group.flatMap(p=>p.ids))];
 return {...atlas.boundaries[key],key,ids,name:geoNames[key]||provinceName(key),count:group.length,
 matched:group.filter(p=>p.ids.length).length,url:geoNames[key]?regionUrl(key):'#area/'+encodeURIComponent(key)};
});
const regionalRows=geographicRows(regionCodes);
const provinceRows=geographicRows(groups);
const overview=()=>state.geoRegion?provinceRows.filter(p=>regionOf(p.key)===state.geoRegion):regionalRows;
$('#geoRegion').innerHTML=options(regionCodes.map(k=>[k,geoNames[k]]),'All regions');
$('#geoRegion').onchange=e=>drill(e.target.value==='13'?ncr:'','',true,e.target.value);
townOptions();
addEventListener('hashchange',showRoute);showRoute();
