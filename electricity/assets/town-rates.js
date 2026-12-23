'use strict';

// Keep municipality schedules separate from DOE's utility-wide figures.
// The explicit month filter never falls back to a different month.
function selectedSchedule(){
 if(state.month<0)return null;
 const [m,y]=months[state.month].split('-');
 const month=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].indexOf(m)+1;
 return '20'+y+'-'+String(month).padStart(2,'0');
}
function scheduleTitle(stamp){
 const [year,month]=stamp.split('-').map(Number);
 return rateMonth(year,month-1);
}
function townTariffRows(u,index,mode){
 const {month,rows}=u.localTariffs[index];
 const aneco=u.id==='ANECO',second=mode===1;
 const labels=aneco?(second?['Higher voltage','Per kW of demand']:['Home','Low voltage']):
  (second?['Public building','Streetlight']:['Home','Business']);
 const keys=second?(aneco?[2,6]:[2,3]):[0,1];
 const same=rows.every(row=>row.source===rows[0].source&&keys.every(i=>row.values[i]===rows[0].values[i]));
 const all=aneco&&same;
 const visible=all?[rows[0]]:rows;
 const table=visible.map(r=>{
  let place=r.area.replace(/^City of (.*)$/,'$1 City');
  if(all)place='All 12 cities and towns';
  if(!aneco&&r.places.length===11)place='All 11 towns';
  if(!aneco&&r.places.length===10)place='All towns except Virac';
  if(place==='Palumbanes')place='Palumbanes, Caramoran';
  const prices=keys.map(i=>'<td>₱'+r.values[i]+'</td>').join('');
  return '<tr><th scope="row">'+factSource(r.source,place)+'</th>'+prices+'</tr>';
 }).join('');
 const v=rows[0].values;
 let info;
 if(aneco){
  info=second?'The first price is per kilowatt-hour. The second applies to each kilowatt of billed demand. The monthly meter charge is ₱'+v[5]+'.':
    'Prices are per kilowatt-hour. The monthly meter charge is ₱'+v[3]+' for a home or ₱'+v[4]+' for a low-voltage business.';
 }else{
  info='Prices per kilowatt-hour exclude fixed monthly charges.';
  if(month==='2026-04')info+=' FICELCO’s April list omits Virac.';
  if(month<'2026-08')info+=' FICELCO first listed a separate rate for Palumbanes in August 2026.';
 }
 return '<table class="fact-table" aria-label="Local electricity rates for '+esc(scheduleTitle(month))+'"><thead><tr><th scope="col">Area</th>'+
  labels.map(n=>'<th scope="col">'+n+'</th>').join('')+'</tr></thead><tbody>'+table+'</tbody></table>'+
  '<footer class="source-note">'+esc(info)+'</footer>';
}
function townTariffTable(u){
 const data=u.localTariffs;
 if(!data)return '';
 const modes=u.id==='ANECO'?['Home and low voltage','Higher voltage']:['Homes and businesses','Public buildings and streetlights'];
 const dates=data.map(({month},i)=>'<option value="'+i+'">'+scheduleTitle(month)+'</option>').reverse().join('');
 return '<section class="block panel brief area-rates town-rates"><h2>Rates by city and town</h2>'+
  '<div class="charthead"><select aria-label="Local rate category" id="town-rate-mode">'+
  modes.map((m,i)=>'<option value="'+i+'">'+m+'</option>').join('')+'</select>'+
  '<select aria-label="Local rate month" id="town-rate-month">'+dates+'</select></div>'+
  '<div class="town-rate-results" aria-live="polite">'+townTariffRows(u,data.length-1,0)+'</div></section>';
}
function bindTownTariffs(u){
 if(!u.localTariffs)return;
 const period=$('#town-rate-month'),mode=$('#town-rate-mode');
 const redraw=()=>$('.town-rate-results').innerHTML=townTariffRows(u,+period.value,+mode.value);
 const selected=selectedSchedule();
 if(selected){
  const i=u.localTariffs.findIndex(o=>o.month===selected);
  if(i>=0)period.value=i;
 }
 mode.onchange=period.onchange=redraw;
 redraw();
}
function townPrices(p){
 const u=p.ids.map(id=>byId.get(id)).find(u=>u.localTariffs);
 if(!u)return '';
 const stamp=selectedSchedule(),period=stamp?u.localTariffs.find(row=>row.month===stamp):u.localTariffs.at(-1);
 if(!period)return '';
 const rows=period.rows.filter(r=>r.places.includes(p.psgc));
 const open='<section class="local-power local-price"><h3>'+esc(u.code)+' rates · '+scheduleTitle(period.month)+'</h3>';
 if(!rows.length){
  return open+'<p>'+esc(u.code)+'’s list for this month omits '+esc(pretty(p))+'.</p></section>';
 }
 const body=rows.map(r=>{
  const [home,shop,high]=r.values;
  const intro=rows.length>1?'<strong>'+esc(r.area)+'</strong> · ':'';
  return '<p>'+intro+'₱'+home+' per kWh for homes, ₱'+shop+
   (u.id==='ANECO'?' for low-voltage customers and ₱'+high+' for higher-voltage customers.':' for businesses.')+'</p>';
 }).join('');
 const refs=rows.map(r=>factSource(r.source,rows.length>1?r.area+' rate sheet':'Rate sheet'));
 const note=u.id==='ANECO'?'Meter charges are separate. Higher-voltage customers also pay ₱'+rows[0].values[6]+' per kW of billed demand.':
  'Fixed monthly charges are separate.'+(p.name==='Caramoran'&&period.month<'2026-08'?' FICELCO did not list Palumbanes separately this month.':'');
 return open+body+'<footer class="source-note">'+note+' '+refs.join(' · ')+'</footer></section>';
}
