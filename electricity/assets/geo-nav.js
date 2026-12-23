const geoNames={'01':'Ilocos Region','02':'Cagayan Valley','03':'Central Luzon','04':'CALABARZON','05':'Bicol Region','06':'Western Visayas','07':'Central Visayas','08':'Eastern Visayas','09':'Zamboanga Peninsula','10':'Northern Mindanao','11':'Davao Region','12':'SOCCSKSARGEN','13':'NCR','14':'Cordillera (CAR)','16':'Caraga','17':'MIMAROPA','18':'Negros Island Region','19':'BARMM'};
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
