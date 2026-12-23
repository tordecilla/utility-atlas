// Public references always point to a publisher. The archive locator describes
// a member inside an official ZIP, so it is never appended to the download URL.
function publisherLink(source,caption,title=''){
 const href=typeof source==='string'?source:source?.url;
 if(!/^https?:\/\/[^/]+/i.test(href))throw new Error('Missing publisher URL');
 const full=title?' title="'+esc(title)+'" aria-label="'+esc(title)+'"':'';
 return '<a href="'+esc(href)+'"'+full+' target="_blank" rel="noopener noreferrer">'+esc(caption)+'</a>';
}
function factSource(source,caption){
 const title=source?.member?[source.title,source.member,source.locator].join(' · '):'';
 return publisherLink(source,caption+'\u00a0↗',title);
}
function shortReference(ref){
 const match=ref.title.match(/^Distribution development plan, (.+)$/);
 if(match)return 'DOE '+match[1];
 if(ref.title.startsWith('Electricity charges by service area,'))return 'Rate sheet';
 if(ref.title.startsWith('Electricity connections by town,'))return ref.title.split(', ')[1];
 if(ref.title.startsWith('Power purchases for Kamagong'))return 'Sitio supply plan';
 if(ref.title.startsWith('Mainland power supply'))return 'Mainland plan';
 return ref.label;
}
function referenceLabel(source,u){
 if(source?.member)return factSource(source,source.label+' · '+source.locator+' (ZIP)');
 const [url,page]=source.split('#page=');
 const ref=u.docs.find(d=>d.url===source||d.url===url);
 if(!ref)throw new Error('Unlisted citation in '+u.id);
 return publisherLink(source,shortReference(ref)+(page?' p. '+page:'')+'\u00a0↗',
  ref.title+(page?', page '+page:''));
}
function citationLinks(links,u){
 const groups=new Map();
 for(const source of links){
  const key=source?.member?JSON.stringify(source):source.split('#page=')[0];
  if(!groups.has(key))groups.set(key,new Set());
  groups.get(key).add(source);
 }
 return [...groups].map(([url,sources])=>{
  const first=[...sources][0];
  if(sources.size===1||first?.member)return referenceLabel(first,u);
  const ref=u.docs.find(d=>d.url===url);
  const pages=[...sources].map(s=>Number(s.split('#page=')[1])).sort((a,b)=>a-b);
  return pages.map((page,i)=>publisherLink(url+'#page='+page,
   (i===0?shortReference(ref)+' pp. ':'')+page+(i===pages.length-1?'\u00a0↗':''),
   ref.title+', page '+page)).join(', ');
 }).join(' · ');
}
function bibliography(u){
 const refs=u.docs.map(d=>{
  const primary=d.member||!d.pages.length?d.url:d.url+'#page='+d.pages[0];
  const pages=d.pages.map(n=>d.member?String(n):publisherLink(d.url+'#page='+n,String(n),d.title+', page '+n));
  const detail=pages.length?(pages.length===1?'Page ':'Pages ')+pages.join(', '):'';
  const locator=[d.member?esc(d.member):'',d.locator?esc(d.locator):'',detail].filter(Boolean).join(' · ');
  return '<div class="doc"><div>'+publisherLink(primary,d.title+(d.member?' (ZIP)':'')+'\u00a0↗')+
   (locator?'<small>'+locator+'</small>':'')+'</div></div>';
 });
 return refs.length?'<details class="block panel"><summary>References</summary><div class="doclist">'+refs.join('')+'</div></details>':'';
}
function rateComparison(u){
 if(!u.rateProfiles)return '';
 const latest=months.length-1;
 const category=u.grid==='ONGRID'?'On-grid':u.grid==='OFFGRID'?'Off-grid':'';
 const stale=u.rateProfiles.slice(1).every(p=>!p||latest-p.end>=12);
 const rows=[1,2,0].map(i=>{
  const r=u.rateProfiles[i],values=u.rates[i];
  const name='<th scope="row">'+publisherLink(u.rateSources[i],labels[i],'DOE '+labels[i].toLowerCase()+' rates for '+u.code)+'</th>';
  if(!r)return '<tr>'+name+'<td colspan="3">No reported rate</td></tr>';
  const {end,prior,low,high,reported}=r;
  const delta=prior==null?null:Math.round(100*(values[end]-values[prior]))/100;
  const change=delta==null?'—':(delta>0?'+':delta<0?'−':'')+money(Math.abs(delta));
  const windowSize=Math.min(end+1,12);
  const range=low===high?money(values[low]):money(values[low])+'–'+money(values[high]);
  return '<tr>'+name+'<td><b>'+money(values[end])+'</b><small>'+date(end)+'</small></td>'+
   '<td>'+change+'<small>'+(prior==null?'No match':date(prior))+'</small></td>'+
   '<td>'+range+'<small>'+reported+' of '+windowSize+' months</small></td></tr>';
 }).join('');
 return '<section class="block panel brief prices"><h2>Latest rates reported to DOE</h2>'+
  '<table aria-label="DOE reported rates in pesos per kilowatt-hour"><thead><tr><th>Class</th><th>₱/kWh</th><th>Yearly change</th><th>12-month range</th></tr></thead><tbody>'+rows+'</tbody></table>'+
  (stale?'<p class="gap">No commercial or industrial rate reported from '+date(latest-11)+' through '+date(latest)+'.</p>':'')+
  '<footer class="source-note">'+(category?'<span class="rate-grid">DOE rate category · '+category+'</span> · ':'')+'Yearly change compares the same month a year earlier. The range covers reported months only.</footer>'+
  '<button class="rate-ref" data-rate-ref>View monthly DOE rates ↓</button></section>';
}

function sourceLine(links,u,extra=''){
 if(!links?.length)return '';
 return '<footer class="source-note '+extra+'">'+citationLinks(links,u)+'</footer>';
}
const formatted=n=>n==null?'—':Number(n).toLocaleString('en-US');

function factTable(title,heads,rows,style=''){
 return '<table aria-label="'+esc(title)+'" class="fact-table '+style+'"><thead><tr>'+
  heads.map(text=>'<th scope="col">'+esc(text)+'</th>').join('')+'</tr></thead><tbody>'+
  rows.map(([name,...values])=>'<tr><th scope="row">'+esc(name)+'</th>'+values.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+
  '</tbody></table>';
}
function annualTable(u){
 const a=u.story.annual;
 const title='Connections and sales · '+a.year;
 const rows=['Residential','Commercial','Industrial','Streetlights','Total'].map((item,i)=>
   [item,formatted(a.connections[i]),formatted(a.salesGWh[i]),money(a.averageRate[i])]);
 return '<div class="annual"><h3>'+title+'</h3>'+factTable(title,['Customer','Connections','Sales (GWh)','Avg. ₱/kWh'],rows,'totals')+
  sourceLine(a.sources,u)+'</div>';
}
function reliabilityTable(u){
 const r=u.story.reliability;
 const title='How often did customers lose power?';
 const rows=[['Minutes without power',...r.minutes.map(v=>v.toFixed(2))],
   ['Interruptions',...r.interruptions.map(v=>v.toFixed(2))],
   ['System loss',...r.loss.map(v=>v.toFixed(2)+'%')]];
 return '<section class="block panel brief reliability"><h2>'+title+'</h2>'+factTable(title,['Annual average',...r.years],rows)+
  '<p>Minutes and interruptions are annual averages per customer. System loss is the share of electricity entering the network that does not reach a billed account.</p>'+
  (r.note?'<p>'+esc(r.note)+'</p>':'')+sourceLine(r.sources,u)+'</section>';
}
function rateMonth(year,index){
 return new Date(year,index,1).toLocaleString('en-US',{month:'long',year:'numeric'});
}
function areaPriceRows(r,i){
 return r.values[i].map(([home,shop,source],index)=>{
  const name=factSource(source,r.areas[index]);
  return '<tr><th scope="row">'+name+'</th><td>₱'+home+'</td><td>₱'+shop+'</td></tr>';
 }).join('');
}
function areaPriceTable(u){
 const r=u.areaRates;
 if(!r)return '';
 const options=r.values.map((_,i)=>'<option value="'+i+'">'+rateMonth(r.year,i)+'</option>').reverse().join('');
 return '<section class="block panel brief area-rates"><div class="charthead"><h2>Rates by service area</h2>'+
  '<select aria-label="Billing month by service area" id="area-month">'+options+'</select></div>'+
  '<p>Prices per kilowatt-hour include VAT. The business rate applies to low-voltage commercial customers.</p>'+
  '<table class="fact-table" aria-label="Rates by service area in pesos per kilowatt-hour">'+
  '<thead><tr><th scope="col">Service area</th><th scope="col">Home</th><th scope="col">Business</th></tr></thead>'+
  '<tbody aria-live="polite">'+areaPriceRows(r,r.values.length-1)+'</tbody></table>'+
  '<footer class="source-note">For an account with one meter, add ₱5 a month for a home or ₱71.94 for a business. Each area links to its rate sheet.</footer></section>';
}
function sampleBillRows(d,index,level){
 const iso=d.months[index][0];
 const yearAgo=(Number(iso.slice(0,4))-1)+iso.slice(4);
 const prior=d.months.find(row=>row[0]===yearAgo);
 const compare=prior?[d.months[index],prior]:[d.months[index]];
 const headings=['Charge'],items=[['Generation'],['Transmission'],['VAT'],['Other charges'],['Total bill']];
 const sources=[];
 for(const [stamp,values,source] of compare){
  const [y,m]=stamp.split('-').map(Number);
  const title=new Date(y,m-1,1).toLocaleString('en-US',{month:'short',year:'numeric'});
  headings.push(title);
  sources.push(factSource(source,title));
  const [total,generation,transmission,vat]=values[level].map(s=>Math.round(Number(s)*100));
  [generation,transmission,vat,total-generation-transmission-vat,total].forEach((c,i)=>{
   items[i].push('₱'+(c/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}));
  });
 }
 const title='Published sample bill at '+d.usage[level]+' kWh';
 return factTable(title,headings,items,'totals')+
  '<footer class="source-note">Other charges include distribution, metering and the rest of the bill. '+sources.join(' · ')+'</footer>';
}
function sampleBillTable(u){
 const d=u.sampleBills;
 if(!d)return '';
 const periods=d.months.map(([stamp],i)=>{
  const [y,m]=stamp.split('-').map(Number);
  return '<option value="'+i+'">'+rateMonth(y,m-1)+'</option>';
 }).reverse().join('');
 const levels=d.usage.map((k,i)=>'<option value="'+i+'"'+(k===200?' selected':'')+'>'+k+' kWh</option>').join('');
 return '<section class="block panel brief sample-bill"><div class="charthead"><h2>Sample household bills</h2>'+
  '<select aria-label="Monthly electricity use" id="bill-use">'+levels+'</select>'+
  '<select aria-label="Sample billing month" id="bill-month">'+periods+'</select></div>'+
  '<p>These are CELCOR’s sample bills, including VAT. Choose how much electricity the household uses in a month.</p>'+
  '<div class="bill-values" aria-live="polite">'+sampleBillRows(d,d.months.length-1,d.usage.indexOf(200))+'</div></section>';
}

function utilityFacts(u){
 const story=u.story;
 const citation=f=>{
  return citationLinks([f.source,...(f.sources||[])],u);
 };
 let content='<section class="block panel brief story lead"><h2>'+esc(story.title)+'</h2><p>'+esc(story.summary)+'</p>'+
  sourceLine(story.summarySources,u,'lead-sources');
 if(story.annual)content+=annualTable(u);
 content+='</section>';
 if(story.reliability)content+=reliabilityTable(u);
 for(const [i,f] of story.facts.entries()){
  if(i===0||f.group){
   if(i)content+='</dl></section>';
   content+=f.group?'<section class="block panel brief story"><h2>'+esc(f.group)+'</h2>':
      '<section class="block panel brief story supporting" aria-label="Service and customers">';
   content+='<dl>';
  }
  content+='<dt>'+esc(f.label)+'</dt><dd>'+esc(f.value)+' '+citation(f)+'</dd>';
 }
 content+='</dl></section>'+areaPriceTable(u)+townTariffTable(u)+sampleBillTable(u);
 let baseline='';
 for(const section of u.sectors||[]){
  const {count,sales,heading,source}=section;
  const scope=/off[- ]?grid/i.test(heading)?' · Off-grid':/grid$/i.test(heading)?' · On-grid':'';
  const sectors=['Residential','Commercial','Industrial','Other','Total'];
  const displayedSum=values=>values.slice(0,4).reduce((sum,v)=>sum+(v??0),0);
  const notes=[];
  if(count)notes.push('Only customers who bought electricity directly from the utility are counted.');
  if(count&&displayedSum(count)!==count[4])
   notes.push('The four sectors add up to '+formatted(displayedSum(count))+' customers. The published total is '+formatted(count[4])+'.');
  if(section.duplicateSource){
   notes.push('DOE gives identical sales for CEPALCO and Cotabato Light on '+referenceLabel(source,u)+' and '+referenceLabel(section.duplicateSource,u)+'. The atlas leaves these figures out pending confirmation.');
  }else if(u.id==='BENECO'&&sales?.[3]==null){
   notes.push('DOE prints “25,6233” for other sales. This cell is blank here. The total is as published.');
  }else if(sales&&displayedSum(sales)!==sales[4]){
   const gap=sales[4]-displayedSum(sales);
   notes.push('The reported sales total is '+Math.abs(gap)+' MWh '+(gap>0?'above':'below')+' the sum of the displayed sectors.');
  }
  const title=(u.id==='CENECONEPC'?'CENECO · ':'')+(sales?'Customers and sales':'Customers')+' · 2022'+scope;
  const heads=['Sector',...(count?['Customers']:[]),...(sales?['Sales (MWh)']:[])];
  const rows=sectors.map((s,i)=>[s,...(count?[formatted(count[i])]:[]),...(sales?[formatted(sales[i])]:[])]);
  baseline+='<section class="brief baseline"><h2>'+title+'</h2>'+factTable(title,heads,rows,'totals')+
   '<footer class="source-note">'+notes.join(' ')+'<br>'+
   factSource(source,'Department of Energy, 2023–2032 distribution plan · p. '+source.split('=').pop())+'</footer></section>';
 }
 if(baseline)content+=story.annual?'<details class="block panel earlier"><summary>2022 customers and sales</summary>'+baseline+'</details>':
  '<div class="block panel sector-data">'+baseline+'</div>';
 if(u.grants)content+='<section class="block panel brief"><h2>Other areas in the expanded franchise</h2><p>'+esc(u.grants.map(g=>g[0]).join(', '))+'.</p>'+
  '<footer class="source-note">'+factSource(u.grants[0][2],'Franchise law')+' · Service in these places has yet to be confirmed.</footer></section>';
 return content;
}
