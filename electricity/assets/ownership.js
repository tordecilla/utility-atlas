'use strict';

// The build creates one link per economic interest. The parent company's
// own roster entry may be an investor in the other listed utilities.
const investors=atlas.owners||{};
const sharedInvestors=Object.keys(investors).filter(key=>investors[key].links)
 .sort((a,b)=>byName(ownerName(a),ownerName(b)));
function ownerName(key){
 const org=investors[key];
 return org.short||org.name;
}
function ownerLabels(u){
 // Name search can also find dated former stakes. Group comparisons use
 // only verified holdings from the investor index.
 const entries=u.ownership||[],extra=entries.flatMap(entry=>entry.names||[]);
 const keys=new Set(entries.flatMap(entry=>(entry.holdings||[]).map(item=>item.owner)));
 for(const key of sharedInvestors)if(investors[key].utility===u.id)keys.add(key);
 return [...keys].flatMap(key=>[ownerName(key),investors[key].name,...(investors[key].aliases||[])]).concat(extra);
}
function matchesOwner(u){
 if(!state.owner)return true;
 return state.owner==='private'?!!u.ownership:!!investors[state.owner]?.links?.[u.id];
}
function ownershipHash(hash,key=state.owner){
 if(!key)return hash;
 return hash==='#explore'?'#owner/'+key:hash+'?owner='+key;
}
function chosenOwner(){
 const [path,query]=location.hash.split('?');
 const key=path.startsWith('#owner/')?path.slice(7):new URLSearchParams(query).get('owner');
 return key==='private'||sharedInvestors.includes(key)?key:'';
}
const holding=(u,key=state.owner)=>investors[key]?.links?.[u.id];
function stakeText(position,short=false){
 if(!position)return '';
 if(position.role==='investor')return 'Investor';
 if(position.share==null)return position.role==='control'?'Subsidiary':position.role==='stake'?'Minority stake':'Group company';
 const pct=(position.approximate?'≈':'')+position.share+'%';
 if(short)return pct;
 const role=position.role==='control'?'owned':'stake';
 return pct+' '+role;
}
function utilityLabel(u,place){
 const role=limitedRole(place,u.id);
 if(role){
  const [label,title]=place.mapPeriod?['2016–25 map','Listed on the 2016–2025 service map']:
   role==='Direct service unconfirmed'?['Unconfirmed','Direct service to customers here is unconfirmed']:
   role==='Previous distributor'?['Previous','Previous distributor in this locality']:
   ['Earlier','Earlier record only. Current service in this locality is unconfirmed.'];
  return '<span class="former" title="'+title+'" aria-label="'+title+'">'+label+'</span>';
 }
 const row=holding(u);
 if(!row)return badge(u);
 const detail=row.role==='investor'?u.name:investors[state.owner].name+' · '+stakeText(row)+
  (row.basis==='combined'?' · Direct and indirect':row.basis==='indirect'?' · Indirect':'')+' · '+row.date;
 return '<span class="interest '+row.role+'" title="'+esc(detail)+'" aria-label="'+esc(detail)+'">'+esc(stakeText(row,true))+'</span>';
}
function ownerContext(data){
 const note=$('#owner-context'),key=state.owner;
 note.hidden=!key;
 if(!key){note.innerHTML='';return}
 let name='Private utilities',summary='Includes economic zone distributors and former operators.';
 if(key!=='private'){
  name=investors[key].name;
  const stakeCount=data.filter(u=>holding(u).role==='stake').length;
  const controlled=data.filter(u=>holding(u).role==='control').length;
  const affiliated=data.filter(u=>holding(u).role==='group').length;
  const parts=[];
  if(controlled)parts.push(controlled+(controlled===1?' subsidiary':' subsidiaries'));
  if(affiliated)parts.push(affiliated+(affiliated===1?' group company':' group companies'));
  if(stakeCount)parts.push(stakeCount+(stakeCount===1?' minority stake':' minority stakes'));
  if(data.some(u=>holding(u).role==='investor'))parts.unshift('1 investor');
  const dates=data.map(u=>holding(u).date).filter(x=>x&&x!=='undated');
  if(dates.length&&dates.every(d=>d===dates[0])&&!data.some(u=>holding(u).date==='undated')){
   const [y,m,d]=dates[0].split('-').map(Number);
   parts.push(new Date(y,m-1,d||1).toLocaleString('en-US',{month:'short',day:d?'numeric':undefined,year:'numeric'}));
  }else if(dates.length>1 || data.some(u=>holding(u).date==='undated')){
   parts.push('Dates vary by holding');
  }
  summary=parts.join(' · ');
 }
 note.innerHTML='<div><strong>'+esc(name)+'</strong> '+esc(summary)+'</div><button type="button" id="remove-owner" aria-label="Clear ownership filter">Clear ×</button>';
}
function ownershipCard(u){
 if(!u.ownership)return '';
 const entries=u.ownership.map(a=>'<div class="owner-entry"><p>'+esc(a.text)+'</p>'+sourceLine(a.sources,u)+'</div>').join('');
 // Show this utility's own investments first. List each related utility
 // once even when two parent companies have overlapping portfolios.
 const linkedIds=new Set([u.id]);
 const keys=sharedInvestors.filter(key=>holding(u,key)).sort((a,b)=>{
  const rank=key=>holding(u,key).role==='investor'?0:investors[key].utility?1:holding(u,key).role==='control'?2:3;
  return rank(a)-rank(b);
 });
 const linked=keys.map(key=>{
  const org=investors[key];
  const items=Object.entries(org.links).filter(([id])=>!linkedIds.has(id))
    .sort(([a],[b])=>Number(b===org.utility)-Number(a===org.utility)||byName(byId.get(a).code,byId.get(b).code));
  const label=esc(ownerName(key));
  const heading=org.utility===u.id?'Investments in other utilities':org.utility&&items.length===1?'Utility shareholder':org.utility?label+' and its other investments':'Other investments by '+label;
  const rows=items.map(([id,role])=>{
   linkedIds.add(id);
   const du=byId.get(id);
   return '<li><a title="'+esc(du.name)+'" href="#utility/'+id+'">'+esc(utilityNames[id]||du.code)+'</a><span>'+esc(stakeText(role))+'</span></li>';
  }).join('');
  return '<section class="investments">'+(items.length?'<h3>'+heading+'</h3><ul>'+rows+'</ul>':'')+
   '<a class="owner-map" href="#owner/'+key+'">Compare '+label+' holdings →</a></section>';
 }).join('');
 return '<section class="block panel brief ownership"><h2>Ownership</h2>'+entries+linked+'</section>';
}
function initOwners(){
 const filter=$('#owner');
 filter.hidden=!atlas.owners;
 filter.innerHTML=options([['private','All private utilities'],...sharedInvestors.map(k=>[k,ownerName(k)])],'Ownership');
 filter.onchange=()=>setOwner(filter.value);
 for(const u of utilities)u.ownerNames=ownerLabels(u);
}
function setOwner(key){
 state.owner=key;
 if(key && state.type){state.type='';$('#type').value=''}
 if(location.hash!==areaHash())history.pushState(null,'',areaHash());
 refresh();
}
function ownerMapRows(rows){
 if(!state.owner)return rows;
 const ids=new Set(utilities.filter(matches).map(u=>u.id));
 return rows.map(p=>{
  const selected=p.ids.filter(id=>ids.has(id));
  if(p.psgc)return {...p,ids:selected};
  const count=places.filter(t=>(t.region===p.key||t.province===p.key)&&t.ids.some(id=>ids.has(id))).length;
  return {...p,ids:selected,count};
 });
}

initOwners();
