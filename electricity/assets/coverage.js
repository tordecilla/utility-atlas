'use strict';

// Localities can have different providers by date, barangay, or economic zone.
const utilityNames={
 MERALCO:'Meralco',CEDC:'Clark Electric',SHINCLARK:'Shin Clark Power',BEZ:'Balamban Enerzone',
 SEZ:'Subic Enerzone',LEZ:'Lima Enerzone',MALVEZ:'Malvar Enerzone',MEZ:'Mactan Enerzone',
 BANTONES:'Banton Electric System',CONCEPCIONES:'Concepcion Electric System',BUMBARANES:'Bumbaran Electric System',
 CLPC:'Cotabato Light',DLPC:'Davao Light',OEDC:'Olongapo Electricity',IEEC:'Ibaan Electric',
 AEC:'Angeles Electric',CASURECO1:'CASURECO I',TEI:'Tarlac Electric',DECORP:'Dagupan Electric'
};
function placeLink(p,province=false){
 return '<a href="#place/'+p.psgc+'">'+esc(pretty(p))+'</a>'+(p.associationYear?' ('+p.associationYear+')':p.mapPeriod?' ('+p.mapPeriod+' map)':p.unconfirmed&&p.ids.length===1?' (service unconfirmed)':'')+(province?' <span class="province">· '+esc(provinceName(p.province))+'</span>':'');
}
function serviceSentence(p,currentID){
 return esc(p.serviceNote.text).replace(/\{([A-Z0-9]+)\}/g,(_,id)=>{
  const u=byId.get(id),label=esc(utilityNames[id]||u.code);
  return id===currentID?'<strong>'+label+'</strong>':'<a href="#utility/'+id+'" title="'+esc(u.name)+'">'+label+'</a>';
 });
}
function franchise(u){
 const area=u.story.territory;
 return '<p class="territory">'+esc(area.description)+'</p>'+(area.detail?'<p>'+esc(area.detail)+'</p>':'')+
  sourceLine(area.sources,u);
}
function townService(u){
 const d=u.townService;
 if(!d)return '';
 const towns=u.towns.filter(p=>d.places[p.psgc]).sort((a,b)=>byName(pretty(a),pretty(b)));
 const headings=['City or town'];
 if(d.label)headings.push(d.label);
 if(d.columns.includes('active'))headings.push('Active');
 if(d.columns.includes('offGrid'))headings.push('Of these, off-grid');
 if(d.columns.includes('barangays'))headings.push('Barangays with power');
 if(d.columns.includes('sitios'))headings.push(['BATELECI','CEBECOIII'].includes(u.id)?'Sitios with power':'Sitios and puroks with power');
 function row(name,values){
  const fields=Object.fromEntries(d.columns.map((k,i)=>[k,values[i]]));
  const cells=d.label?['<td>'+formatted(fields.connections)+'</td>']:[];
  if('active' in fields)cells.push('<td>'+formatted(fields.active)+'</td>');
  if('offGrid' in fields)cells.push('<td>'+formatted(fields.offGrid)+'</td>');
  for(const unit of ['barangays','sitios']){
   if(unit in fields){
    const withPower=fields[unit+'WithPower'],all=fields[unit];
    cells.push('<td>'+(withPower===all?'All '+formatted(all):formatted(withPower)+' of '+formatted(all))+'</td>');
   }
  }
  return '<tr><th scope="row">'+name+'</th>'+cells.join('')+'</tr>';
 }
 const heading=d.label==='Customers'?'Customers by city and town':d.label.includes('connections')?'Connections by city and town':'Electricity by city and town';
 const date=d.period==='Undated'?'':' · '+esc(d.period);
 const total=d.label?formatted(d.totals[0])+' '+esc(d.label.toLowerCase()):formatted(d.totals[0])+' barangays with power';
 const scope=u.id==='LUELCO'?' in La Union':'';
 return '<section class="block panel brief town-service"><h2>'+total+scope+'</h2><p>'+esc(d.note)+'</p>'+
  '<details'+(towns.length<=3?' open':'')+'><summary>'+heading+date+'</summary>'+
  '<table class="fact-table totals" aria-label="'+heading+date+'"><thead><tr>'+
  headings.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+
  towns.map(p=>row(placeLink(p),d.places[p.psgc])).join('')+
  (d.additional?row(esc(d.additional.label),d.additional.counts):'')+row('Total',d.totals)+'</tbody></table></details>'+
  '<footer class="source-note">'+(d.additionalSource?citationLinks([d.source,d.additionalSource],u):referenceLabel(d.source,u))+(d.period==='Undated'?' · Undated':'')+'</footer></section>';
}
function earlierPlantHours(rows){
 const changes=rows.filter(r=>r.previousSource||r.decemberSource);
 if(!changes.length)return '';
 const groups=new Map();
 for(const p of changes){
  const key=JSON.stringify([p.previousYear,p.previousHours,p.previousSource,p.decemberHours,
   p.decemberSource,p.marchSource,p.hoursYear,p.hours,p.hoursSource]);
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(p);
 }
 const names=plants=>new Intl.ListFormat('en-PH').format(plants.map(p=>p.name));
 const list=[...groups.values()].map(plants=>{
  const p=plants[0];
  const dates=[];
  if(p.previousSource)dates.push(factSource(p.previousSource,'Dec 25, '+p.previousYear+' · '+p.previousHours+' h'));
  if(p.decemberSource)dates.push(factSource(p.decemberSource,'Dec 31, 2025 · '+p.decemberHours+' h'));
  if(p.marchSource)dates.push(factSource(p.marchSource,'Mar 31, 2026 · '+p.hours+' h'));
  return '<li><strong>'+esc(names(plants))+'</strong> '+dates.join(' ')+'</li>';
 }).join('');
 const conflict=changes.filter(p=>p.previousYear===2025&&p.decemberSource&&p.previousHours!==p.decemberHours);
 const note=conflict.length?'<p>National Power and the Department of Energy reported different hours for '+
  esc(names(conflict))+' six days apart in December 2025. Neither report explains why.</p>':'';
 return '<details class="earlier-hours"><summary>Earlier daily schedules</summary><ul>'+list+'</ul>'+note+'</details>';
}
function plantSchedules(items,local=false){
 if(!items?.length||(!local&&items.length<2&&!items[0].previousSource))return '';
 const rows=[...items].sort((a,b)=>a.hours-b.hours||byName(a.name,b.name));
 const first=rows[0],counts=!local&&rows.some(r=>r.homes!=null);
 const heads=local?['Plant','Distributor in '+first.year,'Hours per day']:['Plant','Hours per day',...(counts?['Homes','Businesses']:[])];
 const shared=rows.filter(p=>p.shared).map(p=>p.name);
 const mixed=rows.some(p=>p.hoursYear!==first.hoursYear);
 const period=p=>p.hoursYear===2026?'April 2026':'December '+p.hoursYear;
 const lines=rows.map(p=>{
  const name='<a href="'+esc(p.source)+'" target="_blank" rel="noopener" title="Open the December '+p.year+' plant report">'+esc(p.name)+'</a>';
  const prior=p.decemberHours&&p.decemberHours!==p.hours?' · '+p.decemberHours+' hours on December 31, 2025':'';
  const hours='<a href="'+esc(p.hoursSource)+'" target="_blank" rel="noopener" title="'+period(p)+prior+'" aria-label="'+esc(p.name)+', '+p.hours+' hours per day, '+period(p)+prior+'">'+p.hours+'</a>';
  let cells='<td>'+hours+'</td>';
  if(local){
   const utility=byId.get(p.distributor);
   const previous=places.find(t=>t.psgc===p.psgc)?.serviceNote?.former?.includes(p.distributor);
   const label=utility?'<a href="#utility/'+utility.id+'">'+esc(utilityNames[utility.id]||utility.code)+'</a>':esc(p.nameOfDistributor);
   cells='<td>'+label+(previous?'<small>Previous distributor</small>':'')+(p.shared?' and National Power Corporation':'')+'</td>'+cells;
  }else if(counts){
   cells+='<td>'+formatted(p.homes)+'</td><td>'+formatted(p.businesses)+'</td>';
  }
  return '<tr><th scope="row">'+name+(mixed?'<small>'+period(p)+'</small>':'')+'</th>'+cells+'</tr>';
 });
 const origin=first.hoursYear===2026?'DOE':'National Power';
 const intro=(mixed?'Dates appear under each plant name.':origin+' schedules, '+period(first)+'.')+
  (local?' Distributors listed by National Power in December '+first.year+'.':
   counts?' Customer counts from National Power, December '+first.year+'.':'');
 let notes='';
 for(const p of rows){
  if(p.conflict)notes+=' '+factSource(p.conflictSource,p.name)+' · '+esc(p.conflict);
 }
 if(counts&&rows.some(r=>r.towns>1))notes+=' Account counts cover all towns served by each plant.';
 if(!local&&shared.length)notes+=' National Power also distributed electricity from '+esc(shared.join(', ').replace(/, ([^,]+)$/,' and $1'))+'.';
 if(counts&&rows.some(p=>p.homes==null))notes+=' A dash marks a shared or disputed count.';
 const locators=[...new Set(rows.filter(p=>p.locationSource).map(p=>factSource(p.locationSource,p.name+' location')))];
 if(locators.length)notes+=' '+locators.join(' · ');
 return '<section class="plant-schedules brief '+(local?'local-power':'block panel')+'">'+
  (local?'<h3>Daily plant schedules</h3>':'<h2>Daily plant schedules</h2>')+
  '<table class="fact-table" aria-label="Daily plant schedules"><thead><tr>'+heads.map(h=>'<th scope="col">'+h+'</th>').join('')+
  '</tr></thead><tbody>'+lines.join('')+'</tbody></table>'+
  '<footer class="source-note">'+intro+notes+'</footer>'+earlierPlantHours(rows)+'</section>';
}
function areaBlock(u){
 const main=franchise(u),shared=u.towns.filter(p=>p.serviceNote),other=u.towns.filter(p=>!p.serviceNote&&!u.townService?.places[p.psgc]);
 const areaTitle=u.story.territory.heading||'Franchise area';
 let content='<section class="block panel brief territory-card"><h2>'+esc(areaTitle)+'</h2>'+main+'</section>';
 const changes=shared.filter(p=>p.serviceNote.former?.length);
 const past=shared.filter(p=>p.serviceNote.earlier?.length);
 const unclear=shared.filter(p=>p.unconfirmed);
 const split=shared.filter(p=>!p.unconfirmed&&!p.serviceNote.former?.length&&!p.serviceNote.earlier?.length);
 for(const [rows,heading] of [[changes,'Where the distributor changed'],[past,'Earlier service records'],[unclear,'Where the service boundary is unclear'],[split,'Where service areas overlap']]){
  if(!rows.length)continue;
  content+='<section class="block panel brief overlaps"><h2>'+heading+'</h2><ul>'+
   rows.map(p=>'<li>'+placeLink(p,true)+'<p>'+serviceSentence(p,u.id)+'</p>'+placeSources(p)+'</li>').join('')+'</ul></section>';
 }
 content+=townService(u)+plantSchedules(u.plants);
 if(other.length){
  const groups=new Map();
  for(const p of other){
   if(!groups.has(p.province))groups.set(p.province,[]);
   groups.get(p.province).push(placeLink(p));
  }
  const body=[...groups.entries()].sort(([a],[b])=>byName(a,b)).map(([province,links])=>
   '<div><b>'+esc(provinceName(province))+'</b><p>'+links.join(' · ')+'</p></div>').join('');
  const title=other.length===1?'View on the map':(shared.length||u.townService)?'More cities and towns':'Cities and towns';
  content+='<details class="block panel townlinks"'+(other.length<=6?' open':'')+'><summary>'+title+'</summary>'+body+'</details>';
 }
 return content;
}
// Each row is attached to a utility only when the source names that utility
// and an independently mapped locality. Place pages also include other owners.
const sitePage='https://doe.gov.ph/data/microgrid-mapping';
const siteKinds=[
 ['Unserved','Areas reported without power in October 2026'],
 ['Underserved','Areas with limited power in October 2026'],
 ['Microgrid','Local power systems in October 2026'],
 ['Solar home systems','Home solar systems installed by October 2026'],
 ['Micro-hydro','Small hydropower systems installed by October 2026']
];
function microgridText(s){
 const systems={
  'Hybrid (Solar,Diesel)':'solar and diesel microgrid',
  'Solar Powered Ricemilling, Ricestonner':'solar-powered rice mill',
  'Solar Powered Corn Sheller, Corn Miller, Biomass Dryer':'solar-powered corn processing equipment',
  'Solar Powered Water System':'solar-powered water system',
  'Solar Powered Aquatic Life System':'solar-powered aquaculture system',
  'Solar Powered Nipa Biodistiller':'solar-powered nipa distillery',
  'Solar Powered Abaca Spindler Machine':'solar-powered abaca spinning machine',
  'Solar Powered Pineapple Decorticating Machine':'solar-powered pineapple fiber extractor',
  'Micro Hydro':'micro-hydropower plant','Mini Hydro':'small hydropower plant',
  'Pico Hydro':'small hydropower system','Wind':'wind power system','Biomass':'biomass power plant',
  'Solar':s.use==='Hospital/Healthcare'?'solar power system for health care':'solar power system'
 };
 const owner={'LGU-BATANGAS CITY':'Batangas City government','NPC SPUG':'National Power Corporation',
  'NEA':'National Electrification Administration',
  'Provincial Governement of Cebu/CEBECO II':'Cebu provincial government and CEBECO II','MERALCO':'Meralco'}[s.owner]||s.owner;
 const tech=systems[s.technology]||s.technology.toLowerCase()+' microgrid';
 const name=s.name.replace(/;\s*(?:Brgys?\.?;?\s*)?/gi,', ').replace(/^Brgy\. /,'');
 const start='The '+esc(tech)+(name?(/ Island$/.test(name)?' on ':' in ')+esc(name):'');
 const status=s.status==='Awarded'?'The contract for the '+esc(tech)+(name?' in '+esc(name):'')+' had been awarded.':
  s.status==='Ongoing Construction'?start+' was under construction.':
  s.households>0&&s.use==='City/Community Electrification'?start+' served '+formatted(s.households)+' households.':start+' was operating.';
 const scope=name==='Sibuyan Island'?' This figure covers the island, which also includes Cajidiocan and Magdiwang.':'';
 return status+scope+(owner?' <span class="owner">Listed owner · '+esc(owner)+'</span>':'');
}
function powerSummary(kind,sites){
 if(kind==='Microgrid')return sites.map(microgridText).join('');
 if(kind==='Solar home systems'&&sites.length>1&&sites.some(s=>!s.name)){
  // An unnamed entry can refer to a whole town or one site. Never assume
  // it can be added to barangay counts, or label it as a town-wide total.
  sites=sites.filter(s=>s.name);
 }
 const entries=sites.map(s=>{
  const count=s.households||s.systems;
  const unit=s.households?'household':'system';
  const quantity=count?formatted(count)+' '+unit+(count===1?'':'s'):'';
  return (s.name?esc(s.name)+(quantity?' ('+quantity+')':''):quantity);
 }).filter(Boolean);
 if(!entries.length)return kind==='Solar home systems'?'Home solar installations completed.':'Installation completed.';
 const first=8;
 const lead=entries.slice(0,first).join(', ');
 if(entries.length<=first)return lead;
 return lead+'<details class="more-sites"><summary>More sites in this area</summary>'+entries.slice(first).join(', ')+'</details>';
}
function siteCredit(gaps){
 const note=gaps?' Household counts refer to the areas the department identified. Service can vary within a barangay.':'';
 return '<footer class="source-note">'+factSource(sitePage,'Department of Energy · October 2026')+note+'</footer>';
}
function localPower(p){
 if(!p.power)return '';
 const sections=siteKinds.map(([kind,title])=>{
  const sites=p.power.filter(s=>s.kind===kind);
  return sites.length?'<section class="local-power"><h3>'+title+'</h3><div>'+powerSummary(kind,sites)+'</div></section>':'';
 }).join('');
 const gaps=p.power.some(s=>s.kind==='Unserved'||s.kind==='Underserved');
 return sections+siteCredit(gaps);
}
function placeSources(p){
 if(!p.citations?.length)return '';
 const links=p.citations.map(({source,label})=>factSource(source,label));
 return '<footer class="source-note">'+links.join(' · ')+'</footer>';
}
function localEvidence(p){
 if(p.serviceNote)return '<p class="service-note">'+serviceSentence(p)+(p.serviceNote.detail?' '+esc(p.serviceNote.detail):'')+'</p>'+placeSources(p);
 return p.localNote?'<p>'+esc(p.localNote)+'</p>'+placeSources(p):'';
}
function localPrice(p){
 const u=byId.get('QUEZELCOII'),r=u.areaRates;
 if(!r||!p.ids.includes(u.id))return '';
 // Tie the place only to a named tariff. Do not assign Polillo's price to
 // the whole island or Calutcot's price to the other barangays of Burdeos.
 const areas={
  '0405606000':['Calutcot','Barangay Calutcot'],
  '0405620000':['Kamagong and Little Baguio','Sitio Little Baguio'],
  '0405621000':['Jomalig','Jomalig'],
  '0405632000':['Patnanungan','Patnanungan'],
  '0405636000':['Polillo','Polillo'],
  '0405638000':['Kamagong and Little Baguio','Sitio Kamagong']
 }[p.psgc];
 if(!areas)return '';
 const stamp=selectedSchedule();
 if(stamp&&Number(stamp.slice(0,4))!==r.year)return '';
 const index=r.areas.indexOf(areas[0]),latest=stamp?Number(stamp.slice(5))-1:r.values.length-1;
 const [home,shop,source]=r.values[latest][index];
 return '<section class="local-power local-price"><h3>'+esc(areas[1])+' · '+rateMonth(r.year,latest)+'</h3>'+
  '<p>QUEZELCO II charged <b>₱'+home+'</b> per kilowatt-hour for homes and <b>₱'+shop+'</b> for low-voltage commercial customers. These rates include VAT. With one meter, the monthly fixed charge was ₱5 for a home and ₱71.94 for a business.</p>'+
  '<footer class="source-note">'+factSource(source,'QUEZELCO II rate sheet')+' · <a href="#utility/QUEZELCOII">Compare all six areas</a></footer></section>';
}
function localityFacts(){
 const box=$('#local-facts'),p=places.find(p=>p.psgc===state.town);
 if(!p){box.hidden=true;box.innerHTML='';return}
 const c=p.connections;
 let details=localEvidence(p)+townPrices(p)+localPrice(p);
 for(const item of p.highlights||[]){
  const u=byId.get(item.utility);
  details+='<div class="local-highlight"><p>'+esc(item.text)+'</p>'+sourceLine(item.sources,u)+'</div>';
 }
 if(c)details+='<p>In June 2026, QUEZELCO II had connected <b>'+formatted(c.connections_actual)+'</b> of '+formatted(c.connections_potential)+' potential households ('+c.connections_pct+'%). '+c.barangays_actual+' of '+c.barangays_potential+' barangays and '+c.sitios_actual+' of '+c.sitios_potential+' sitios and puroks had electricity.</p><footer class="source-note">'+factSource(byId.get('QUEZELCOII').townService.source,'QUEZELCO II · June 2026')+'</footer>';
 if(p.fleco)details+='<details><summary>Barangays served by FLECO</summary><p>'+esc(p.fleco.join(', '))+'</p><footer class="source-note">'+factSource(p.flecoSource,'FLECO electrification')+'</footer></details>';
 details+=plantSchedules(p.plants,true)+localPower(p);
 box.hidden=!details;
 box.innerHTML=details?'<h2>Electricity in '+esc(pretty(p))+'</h2>'+details:'';
}
