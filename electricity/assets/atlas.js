'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const {months,utilities}=atlas;
const labels=['Residential','Commercial','Industrial'];
const regions={
 'Region 1':['Ilocos',216,115,160,113],CAR:['CAR',228,139,161,143],
 'Region 2':['Cagayan Valley',259,156,302,124],
 'Region 3':['Central Luzon',221,213,148,179],NCR:['Metro Manila',227,233,159,205],
 'Region 4A':['CALABARZON',255,223,319,198],
 'Region 4B':['MIMAROPA',229,290,140,269],
 'Region 5':['Bicol',310,283,371,256],
 'Region 6':['Western Visayas',272,353,194,331],NIR:['Negros Island',284,402,249,376],
 'Region 7':['Central Visayas',333,396,394,382],'Region 8':['Eastern Visayas',355,317,389,289],
 'Region 9':['Zamboanga',300,458,203,445], 'Region 10':['Northern Mindanao',356,457,270,422],
 'Region 11':['Davao',396,477,440,489], 'Region 12':['SOCCSKSARGEN',349,519,366,558],
 CARAGA:['Caraga',379,440,432,426],BARMM:['BARMM',333,470,243,493]
};

const state={geoRegion:'',category:0,month:-1,search:'',province:'',town:'',owner:'',type:'',sort:'code',desc:false,page:1};
const pageSize=12;
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const money=v=>v==null?'—':'₱'+v.toFixed(2);
const date=i=>months[i].replace('-',' 20');
const regionName=r=>regions[r]?.[0]||'—';
// -1 follows each series. An explicit month never falls back to another period.
function reportingMonth(u,c){
 if(state.month>=0)return state.month;
 const last=u.rates?.[c]?.findLastIndex(v=>v!=null)??-1;
 return last<0?months.length-1:last;
}
const amount=(u,c=state.category)=>u.rates?.[c]?.[reportingMonth(u,c)]??null;
function rateCell(u,c){
 const v=amount(u,c);
 return money(v)+(state.month<0&&v!=null?'<small class="rate-date">'+date(reportingMonth(u,c))+'</small>':'');
}
const classes=()=>state.category===-1?[0,1,2]:[state.category];
const normalize=v=>v.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g,'');
const typeNames={EC:'Electric cooperative',PIOU:'Private investor-owned utility',LGU:'Local government utility',ZONE:'Economic zone utility',MPC:'Multipurpose cooperative',AUTHORITY:'Public authority',JV:'Joint venture'};
const badge=u=>{
 const type=u.operatorType;
 if(!type)return '';
 const label=({ZONE:'Ecozone',MPC:'Co-op',JV:'Joint venture',AUTHORITY:'Authority'})[type]||type;
 return '<span class="badge '+type+'" title="'+typeNames[type]+'" aria-label="'+typeNames[type]+'">'+label+'</span>';
};
const rowLink=u=>'#utility/'+u.id;
const byName=(a,b)=>a.localeCompare(b,'en',{numeric:true});
const axis=(v,i)=>v==null?'No report':date(i)+' · '+money(v);
const monthsOptions=months.map((v,i)=>'<option value="'+i+'">'+date(i)+'</option>').reverse().join('');
$('#month').innerHTML='<option value="-1">Latest</option>'+monthsOptions;
function sorted(){
 const get=u=>({code:u.code,region:regionName(u.region),rate:amount(u),r0:amount(u,0),r1:amount(u,1),r2:amount(u,2),grid:u.grid,towns:localityCount(u),provinces:displayedAreas(u).join(', ')})[state.sort];
 const place=state.town&&places.find(p=>p.psgc===state.town);
 return list().sort((a,b)=>{
  // In a city where the utility changed, show its successor first on entry.
  if(place?.serviceNote && state.sort==='code' && !state.desc){
   const difference=Number(!!limitedRole(place,a.id))-Number(!!limitedRole(place,b.id));
   if(difference)return difference;
  }
  const x=get(a),y=get(b);
  if(x==null||y==null)return Number(x==null)-Number(y==null)||byName(a.code,b.code);
  return (typeof x==='number'?x-y:byName(x,y))*(state.desc?-1:1)||byName(a.code,b.code);
 });
}
function graph(u,full=false,cat=state.category,end=reportingMonth(u,cat)){
 const start=Math.max(0,end-11),data=u.rates[cat].slice(start,end+1),valid=data.filter(v=>v!=null);
 if(!valid.length)return full?'<p>No rates reported in this period.</p>':'—';
 const w=full?580:92,h=full?218:31,left=full?61:3,right=w-(full?27:4),bottom=h-(full?35:5),top=full?16:4;
 const min=Math.min(...valid),max=Math.max(...valid),pad=Math.max((max-min)*.12,.25),low=min-pad,high=max+pad;
 const X=i=>left+(right-left)*i/Math.max(1,data.length-1),Y=v=>bottom-(bottom-top)*(v-low)/(high-low);
 let d='',dots='',grid='';
 data.forEach((v,i)=>{
  if(v==null)return;
  const x=X(i),y=Y(v);
  d+=(data[i-1]==null?'M':'L')+x+','+y;
  if(full||i===data.lastIndexOf(valid.at(-1))||(data[i-1]==null&&data[i+1]==null))
   dots+='<circle cx="'+x+'" cy="'+y+'" r="'+(full?4:2.6)+'" fill="#2960e8"><title>'+axis(v,start+i)+'</title></circle>';
 });
 if(full){
  for(let j=0;j<5;j++){
   const v=low+(high-low)*j/4,y=Y(v);
   grid+='<path stroke="#e4eaf3" d="M'+left+' '+y+'H'+right+'"/><text x="51" y="'+(y+5)+'" text-anchor="end">'+money(v)+'</text>';
  }
  for(let i=0;i<data.length;i++)if(i%3===0&&i<data.length-1||i===data.length-1){
   if(i===data.length-2)continue;
   grid+='<text x="'+X(i)+'" y="'+(h-8)+'" text-anchor="middle">'+months[start+i]+'</text>';
  }
 }
 const desc=data.map((v,i)=>date(start+i)+' '+money(v)).join(', ');
 return '<svg class="'+(full?'chart':'line')+'" role="img" aria-label="'+desc+'" viewBox="0 0 '+w+' '+h+'"><title>'+desc+'</title><g font-family="IBM Plex Mono" font-size="12" fill="#596c87">'+grid+'</g><path d="'+d+'" fill="none" stroke="#3264ed" stroke-width="'+(full?2.7:1.9)+'" stroke-linejoin="round" stroke-linecap="round"/>'+dots+'</svg>';
}
function gridIcon(grid){
 if(!grid)return '—';
 const on=grid==='ONGRID',text=on?'On-grid':'Off-grid';
 return '<span class="status-dot '+(on?'on':'off')+'" role="img" title="DOE workbook · '+text+'" aria-label="'+text+'"></span>';

}
function table(){
 const data=sorted(),total=data.length,n=Math.ceil(total/pageSize);
 state.page=Math.min(state.page,Math.max(1,n));
 const offset=(state.page-1)*pageSize;
 const selected=state.town?places.find(p=>p.psgc===state.town):null;
 const scope=$('#local-scope');
 const earlier=data.filter(u=>limitedRole(selected,u.id)&&u.rates);
 const uncertain=earlier.find(u=>u.id===selected?.unconfirmed);
 scope.hidden=!selected?.associationYear&&!earlier.length;
 scope.textContent=selected?.associationYear?
  byId.get(selected.ids[0]).code+' served '+pretty(selected)+' in '+selected.associationYear+'. Its rates below may not apply here today.':
  uncertain?'The rates shown for '+uncertain.code+' cover its whole network. Direct service in '+pretty(selected)+' is unconfirmed.':
  selected?.mapPeriod&&earlier.length?'The 2016–2025 map identifies '+earlier[0].code+' here. Its rates cover its entire network.':
  earlier.length?'The rates shown for '+earlier.map(u=>u.code).join(' and ')+' are utility-wide. They may no longer apply in '+pretty(selected)+'.':'';
 function heading(key,title){
  const sel=key===state.sort;
  return '<th aria-sort="'+(sel?state.desc?'descending':'ascending':'none')+'"><button data-sort="'+key+'">'+title+'<b>'+(sel?state.desc?'↓':'↑':'↕')+'</b></button></th>';
 }
 const all=state.category===-1;
 $('#table').classList.toggle('all',all);$('.controls').classList.toggle('show-all',all);
 ownerContext(data);
 const head=heading('code',investors[state.owner]?'Utility · stake':'Utility')+heading('provinces',state.geoRegion?'Area':'Region')+heading('towns','Places')+heading('grid','Grid')+(all?labels.map((l,i)=>heading('r'+i,l)).join(''):heading('rate','₱/kWh')+'<th>12 mo.</th>');
 const rows=data.slice(offset,offset+pageSize).map(u=>{
  const areas=displayedAreas(u);
  return '<tr data-link="'+rowLink(u)+'"><td><div class="identity"><a title="'+esc(u.name)+'" aria-label="'+esc(u.code+' · '+u.name)+'" href="'+rowLink(u)+'">'+esc(u.code)+'</a>'+utilityLabel(u,selected)+'</div></td>'+
    '<td title="'+esc(areas.join(', '))+'">'+esc(areas[0]||'—')+(areas.length>1?' +'+(areas.length-1):'')+'</td><td>'+(localityCount(u)||'—')+'</td><td>'+gridIcon(u.grid)+'</td>'+classes().map(i=>'<td class="price">'+rateCell(u,i)+(all&&u.rates?graph(u,false,i).replace(/^—$/,''):'')+'</td>').join('')+(all?'':'<td>'+(u.rates?graph(u):'—')+'</td>')+'</tr>';
 }).join('');
 $('#table').innerHTML='<table aria-label="Utility rates in pesos per kWh"><thead><tr>'+head+'</tr></thead><tbody>'+rows+'</tbody></table>'+(total?'':'<div class="empty">'+(state.town&&!state.type&&!state.search&&!state.owner?'No matching utility in this roster. See any local evidence below.':'No matching listing in this view.')+' <button id="clear">Clear filters</button></div>');
 localityFacts();
 $('#count').textContent=total===1?'1 utility':total?(offset+1)+'–'+Math.min(offset+pageSize,total)+' of '+total+' utilities':'0 results';
 const btn=(i,msg,aria)=>'<button aria-label="'+aria+'" data-page="'+i+'" '+(i===state.page?'aria-current="page" class="current"':'')+(i<1||i>n?' disabled':'')+'>'+msg+'</button>';
 let controls=btn(state.page-1,'‹','Previous page'),last=0;
 for(let i=1;i<=n;i++)if(i===1||i===n||Math.abs(i-state.page)<=1||i<=3&&state.page<3||i>=n-2&&state.page>n-2){
  if(i>last+1)controls+='<span>…</span>';
  controls+=btn(i,i,'Page '+i);last=i;
 }
 $('#pages').innerHTML=n>1?controls+btn(state.page+1,'›','Next page'):'';
 const reports=data.filter(u=>u.rates).length;
 $('#note').hidden=!total;
 $('#note').innerHTML=reports?'<strong>'+data.filter(u=>classes().some(i=>amount(u,i)!=null)).length+' of '+reports+'</strong> utilities in the <a href="https://doe.gov.ph/data-and-prices/electricity">DOE rate workbook</a> reported '+(all?'at least one':'a '+labels[state.category].toLowerCase())+' rate'+(state.month<0?'. Dates vary by utility and class. Select a month to compare the same period':' for '+date(state.month))+'. A dash means no rate available. Each trend uses its own scale. <a href="https://doe.gov.ph/distribution-development-plan">DOE listings</a> and supplemental sources include historical and partial coverage. Confirm service at your address with the provider.':
  'The <a href="https://doe.gov.ph/data-and-prices/electricity">DOE rate workbook</a> has no monthly prices for '+(total===1?'this utility':'these utilities')+'.';

}
function refresh(reset=true){
 if(reset)state.page=1;
 $('#owner').value=state.owner;$('#type').value=state.type;$('#month').value=state.month;
 $$('.segments button').forEach((b,i)=>b.setAttribute('aria-pressed',state.category===i-1));
 table();map();
}
$('input').oninput=e=>{state.search=e.target.value;refresh()};
$('#type').onchange=e=>{state.type=e.target.value;refresh()};

$('#month').onchange=e=>{state.month=+e.target.value;table()};
$$('.segments button').forEach((b,i)=>b.onclick=()=>{state.category=i-1;if(/^r[0-2]$|^rate$/.test(state.sort)){state.sort='code';state.desc=false}$$('.segments button').forEach(x=>x.setAttribute('aria-pressed',x===b));table()});
$('.directory').onclick=e=>{
 const b=e.target.closest('button'),row=e.target.closest('tr[data-link]');
 if(row&&!e.target.closest('a'))location.hash=row.dataset.link;
 if(!b)return;
 if(['national','clearRegion'].includes(b.id))drill();if(b.id==='provBack')drill(state.province);
 if(b.dataset.sort){state.desc=state.sort===b.dataset.sort?!state.desc:['rate','r0','r1','r2'].includes(b.dataset.sort);state.sort=b.dataset.sort;state.page=1;table()}
 if(b.dataset.page){state.page=+b.dataset.page;table();if(innerWidth<680)$('.directory').scrollIntoView()}
 if(b.id==='clear'){state.owner='';drill()}
 if(b.id==='remove-owner')setOwner('');
};

const atlasTitle=document.title;
let current=null,scrollPos=0;
function profile(u){
 let cat=Math.max(0,state.category),end=reportingMonth(u,cat),followLatest=state.month<0;
 const box=$('#profile');
 const areas=[...new Set(u.towns.map(p=>geoNames[p.region]))];
 const info=areas.length?areas.join(', '):u.region&&regionName(u.region);
 box.innerHTML='<a class="back" href="'+areaHash()+'">← Back to utility atlas</a>'+
 '<div class="profile-head"><h1>'+esc(u.code)+'</h1><p>'+[u.name===u.code?'':u.name,typeNames[u.operatorType],info].filter(Boolean).map(esc).join(' · ')+'</p></div>'+
 '<div class="blocks"><div>'+utilityFacts(u)+(u.rates?'<div class="block panel"><div class="charthead"><h2>Monthly DOE rates</h2><select aria-label="Profile customer class" id="class">'+labels.map((l,i)=>'<option value="'+i+'">'+l+'</option>').join('')+'</select><select aria-label="Period ending" id="end">'+monthsOptions+'</select></div><div id="chart"></div><details><summary>Monthly values</summary><div id="values"></div></details></div>':'')+
 bibliography(u)+'</div><aside>'+ownershipCard(u)+rateComparison(u)+areaBlock(u)+
 '</aside></div>';
 if(u.areaRates)$('#area-month').onchange=e=>{
  $('.area-rates tbody').innerHTML=areaPriceRows(u.areaRates,+e.target.value);
 };
 if(u.sampleBills){
  const refreshBill=()=>$('.bill-values').innerHTML=sampleBillRows(u.sampleBills,+$('#bill-month').value,+$('#bill-use').value);
  $('#bill-month').onchange=refreshBill;
  $('#bill-use').onchange=refreshBill;
 }
 bindTownTariffs(u);
 if(u.rates){
  $('#end').value=end;$('#class').value=cat;
  function redraw(){
   const values=u.rates[cat];
   $('#chart').innerHTML='<div class="chartval">'+money(values[end])+' <small>'+(values[end]==null?'No reported rate':'per kWh')+' · '+date(end)+'</small></div>'+graph(u,true,cat,end)+sourceLine([u.rateSources[cat]],u);
   $('#values').innerHTML=values.slice(Math.max(0,end-11),end+1).reverse().map((v,i)=>'<div class="doc"><span>'+date(end-i)+'</span><strong>'+money(v)+'</strong></div>').join('');
  }
  $('#end').onchange=e=>{followLatest=false;end=+e.target.value;redraw()};
  $('#class').onchange=e=>{cat=+e.target.value;if(followLatest){end=reportingMonth(u,cat);$('#end').value=end}redraw()};redraw();
 }
}
function route(){
 const was=current;
 const id=location.hash.startsWith('#utility/')?location.hash.split('/')[1]:null;
 current=utilities.find(u=>u.id===id);
 if(current&&!was)scrollPos=scrollY;
 $('#explorer').hidden=$('#export').hidden=!!current;$('#profile').hidden=!current;
 document.title=current?current.code+' · Power Atlas PH':atlasTitle;
 if(current){profile(current);scrollTo(0,0);return}
 if(was){refresh(false);scrollTo(0,scrollPos)}
}
$('#export').onclick=()=>{
 if(current)return;
 const latest=state.month<0;
 const columns=latest?Array.from({length:12},(_,i)=>i===11?'Reporting month':(11-i)+' months earlier'):months.slice(Math.max(0,state.month-11),state.month+1);
 const selected=places.find(p=>p.psgc===state.town);
 const extra=selected?.associationYear?['Historical evidence year','Rate coverage']:[];
 const stakeColumns=investors[state.owner]?['Investor','Relationship','Stake percent','Evidence date','Basis','Approximate']:[];
 const roleColumns=selected?.ids.some(id=>limitedRole(selected,id))?['Local role']:[];
 const rows=[['Utility ID','Utility','Name','Type',state.geoRegion?'Areas':'Regions','Mapped localities','DOE grid','Class','Month','PHP per kWh',...columns,...extra,...stakeColumns,...roleColumns]];
 for(const u of sorted())for(const c of classes()){
  const end=reportingMonth(u,c),v=amount(u,c);
  const position=holding(u);
  rows.push(['PH-DU-'+u.id,u.code,u.name,typeNames[u.operatorType]||'',displayedAreas(u).join(', '),localityCount(u),u.grid||'',labels[c],latest&&v==null?'':date(end),v??'',...columns.map((_,i)=>u.rates?.[c]?.[end-columns.length+1+i]??''),...(extra.length?[selected.associationYear,'Utility-wide. Current local distributor unconfirmed.']:[]),
    ...(position?[investors[state.owner].name,position.role,position.share??'',position.date??'',position.basis||(position.role==='investor'?'':'direct'),position.share==null?'':position.approximate?'Yes':'No']:[]),
    ...(roleColumns.length?[limitedRole(selected,u.id)||(selected.serviceNote?.former?'Distributor':'Listed utility')]:[])]);
 }
 const csv=rows.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));a.download='utility-atlas-'+(labels[state.category]||'All')+'-'+(latest?'latest':months[state.month])+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
history.scrollRestoration='manual';
