const {places}=atlas;
const ncr='Metro Manila';
const pretty=p=>p.name.replace(/^City of (.+)$/,'$1 City');
const provinceName=p=>p===ncr?'NCR · Metro Manila':p.startsWith('City of Isabela')?'Isabela City':p;
const groups=[...new Set(places.map(p=>p.province))].sort((a,b)=>byName(provinceName(a),provinceName(b)));
const byId=new Map(utilities.map(u=>[u.id,u]));
const allPlaces=places.slice().sort((a,b)=>byName(pretty(a),pretty(b)));
for(const u of utilities){
 u.towns=allPlaces.filter(p=>p.ids.includes(u.id));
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
function areaHash(){return ownershipHash(locationHash())}
function locationHash(){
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
 state.search=$('input').value='';state.type='';
 $('#province').value=province;townOptions();
 refresh();

}
$('#province').onchange=e=>drill(e.target.value,'',true,e.target.value?regionOf(e.target.value):state.geoRegion);
$('#town').onchange=e=>drill(places.find(p=>p.psgc===e.target.value)?.province||state.province,e.target.value);
function matches(u){
 const q=normalize(state.search);
 return matchesOwner(u)&&(!state.type||u.operatorType===state.type)&&(!q||[u.name,u.code,...(u.aliases||[]),...(u.ownerNames||[]),u.island||'',...u.provinces,...u.towns.map(p=>geoNames[p.region]),...u.towns.map(pretty)].some(s=>normalize(s).includes(q)));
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
const palette=['#2860c2','#0a9076','#954fb2','#c34867','#19a8c6','#5953a4','#659325','#90543a'];
const bands=['#bdcad9','#99d8df','#45a6c8','#236fbe','#243e86'];
const band=n=>n===0?0:n===1?1:n<=4?2:n<=9?3:4;
const swatch=(c,t)=>'<span><i style="background:'+c+'"></i>'+esc(t)+'</span>';
// Keep every documented listing in the table and tooltip. A former distributor
// or an earlier map alone is not a second supplier for the locality's fill.
function limitedRole(place,id){
 if(place?.unconfirmed===id)return 'Direct service unconfirmed';
 if(place?.mapPeriod)return 'Service map '+place.mapPeriod;
 if(place?.serviceNote?.former?.includes(id))return 'Previous distributor';
 if(place?.serviceNote?.earlier?.includes(id))return 'Earlier record';
 return '';
}
const localIds=p=>p.associationYear?[]:p.ids.filter(id=>p.mapPeriod||!limitedRole(p,id));
const names=p=>p.ids.slice().sort((a,b)=>Number(!!limitedRole(p,a))-Number(!!limitedRole(p,b))).map(k=>{
 const role=limitedRole(p,k);
 return byId.get(k).code+(role?' ('+role.toLowerCase()+')':p.associationYear?' in '+p.associationYear:'');
}).join(' · ')||(state.owner?'No match for this owner':'No roster match');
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
 old.setAttribute('class','outgoing');
 old.querySelectorAll('path').forEach(p=>{p.removeAttribute('data-i');p.classList.remove('lit')});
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
 const key=locationHash();
 if(camera&&camera.key!==key){zoom=1;cx=250;cy=295;drag=null}

 const sub=state.province;
 const shown=ownerMapRows(sub?places.filter(p=>p.path&&p.province===sub):overview());
 const selected=state.town?shown.find(p=>p.psgc===state.town):null;
 const eligible=new Set(list().map(u=>u.id));
 const earlierColor='#847a91',uncertainColor='#896636',mapColor='#5e8492';
 const uncertain=p=>p.unconfirmed&&p.ids.includes(p.unconfirmed)&&!localIds(p).length;
 const olderMaps=[...new Set((sub?shown:[]).filter(p=>p.mapPeriod).flatMap(p=>p.ids))];
 const solo=[...new Set((sub?shown:[]).filter(p=>!p.mapPeriod).map(localIds).filter(ids=>ids.length===1).flat())].sort((a,b)=>byName(byId.get(a).code,byId.get(b).code));
 const color=id=>palette[solo.indexOf(id)]||'hsl('+solo.indexOf(id)*137+' 48% 44%)';
 const dots=p=>{
  if(!sub)return bands[band(p.ids.length)];
  const ids=localIds(p);
  if(uncertain(p))return uncertainColor;
  if(p.mapPeriod&&ids.length)return mapColor;
  if(!ids.length)return p.ids.length?earlierColor:bands[0];
  return ids.length===1?color(ids[0]):'#ec9c36';
 };
 const tip=$('#tip');tip.hidden=true;
 const reg=state.geoRegion,label=selected?pretty(selected):sub?provinceName(sub):geoNames[reg]||'Philippines';
 $('.maptitle').innerHTML='<h2>'+esc(label)+'</h2><p>'+(selected?provinceName(sub):sub?'Choose a city or municipality':reg?'Choose a province or city':'Choose a region')+'</p>';
 $('#selection').hidden=!reg;
 if(reg)$('#selection').innerHTML='<button id="national">Philippines</button> / '+(reg!=='13'?'<a href="'+ownershipHash(regionUrl(reg))+'">'+geoNames[reg]+'</a>':'')+(sub?(reg==='13'?'':' / ')+'<button id="provBack">'+esc(provinceName(sub))+'</button>':'')+(selected?' / <strong>'+esc(pretty(selected))+'</strong>':'')+'<button id="clearRegion">Reset ×</button>';
 geo.innerHTML='<g id="land">'+shown.map((p,i)=>{
  const dim=(state.town&&p!==selected)||((state.search||state.type||state.owner)&&!p.ids.some(k=>eligible.has(k)));
  return '<path data-i="'+i+'" data-place="'+(p.psgc||'')+'" data-ids="'+p.ids.join(' ')+'" fill="'+dots(p)+'" opacity="'+(dim?.21:1)+'" d="'+p.path+'"/>';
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
 {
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
 function hit(e){return shown[e.target.closest('[data-i]')?.dataset.i]}
 geo.onclick=e=>{
  const p=hit(e);if(!p||moved||frame)return;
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
  tip.innerHTML=!sub?'<strong>'+esc(p.name)+'</strong><small>'+p.ids.length+(p.ids.length===1?' utility · ':' utilities · ')+p.count+' localities</small>':'<strong>'+esc(pretty(p))+' · '+esc(provinceName(p.province))+'</strong><small>'+esc(names(p))+'</small>';
  tip.hidden=false;
  tip.style.left=Math.max(7,Math.min(e.clientX-box.left+10,box.width-tip.offsetWidth-8))+'px';
  tip.style.top=Math.max(4,e.clientY-box.top-tip.offsetHeight-12)+'px';
 };
 $('.legend').innerHTML=sub?solo.map(id=>swatch(color(id),byId.get(id).code)).join('')+
  (shown.some(p=>localIds(p).length>1)?swatch('#ec9c36','Multiple utilities'):'')+
  (shown.some(uncertain)?swatch(uncertainColor,'Direct service unconfirmed'):'')+
  (olderMaps.length?swatch(mapColor,olderMaps.map(id=>byId.get(id).code).join(' / ')+' · 2016–2025 map'):'')+
  (shown.some(p=>p.ids.length&&!localIds(p).length&&!uncertain(p))?swatch(earlierColor,'Earlier records only'):'')+
  (shown.some(p=>!p.ids.length)?swatch(bands[0],state.owner?'No match':'Unmatched'):''):
  (state.owner?'<b>Matching utilities</b>':'<b>Listed utilities</b>')+['0','1','2–4','5–9','10+'].map((t,i)=>swatch(bands[i],t)).join('');
 view();
 moveCamera(land,old,key,{scale,dx,dy},previousView);
}
$('#profile').onclick=e=>{
 if(e.target.closest('[data-rate-ref]')){
  $('#chart').closest('.block').scrollIntoView({block:'start'});
  $('#chart').closest('.block').querySelector('details').open=true;
  return;
 }
};
$('#table').onmouseover=e=>{
 const row=e.target.closest('tr[data-link]');
 if(row)hoverUtility(row.dataset.link.split('/')[1]);
};
$('#table').onmouseleave=()=>hoverUtility(null);
function showRoute(){
 route();
 if(current)return;
 const owner=chosenOwner(),changed=owner!==state.owner;
 if(changed){
  state.owner=owner;
  state.search=$('input').value='';
  state.type='';
 }
 const [mode,key]=location.hash.split('?')[0].split('/');
 const town=mode==='#place'?places.find(p=>p.psgc===key):null;
 const province=town?.province||(mode==='#area'&&groups.find(g=>encodeURIComponent(g===ncr?'NCR':g)===key))||'';
 const region=mode==='#region'&&geoNames[key]?key:regionOf(province);
 const area=region==='13'?ncr:province;
 if(state.geoRegion!==region||state.province!==area||state.town!==(town?.psgc||''))drill(area,town?.psgc||'',false,region);
 else if(!camera||changed)refresh();
}
