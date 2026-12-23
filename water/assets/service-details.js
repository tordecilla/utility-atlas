// A report is specific to one NWRB system and year. Never average systems.
const number = v => v.toLocaleString('en-US', {maximumFractionDigits:2})
const pesos = v => '₱' + number(v)
function measures(rows, title, fields) {
 const used = fields.filter(([idx]) => rows.some(r => r[idx] != null))
 if (!used.length) return ''
 const years = rows.filter(r => used.some(([idx]) => r[idx] != null))
 const headers = used.map(([,name]) => '<th scope="col">'+name+'</th>').join('')
 const body = years.map(r => '<tr><th scope="row">'+r[0]+'</th>'+
  used.map(([idx,,format]) => '<td>'+(r[idx] == null ? '—' : format(r[idx]))+'</td>').join('')+'</tr>').join('')
 return '<table><caption>'+title+'</caption><thead><tr><th scope="col">Year</th>'+headers+
  '</tr></thead><tbody>'+body+'</tbody></table>'
}

export function serviceDetails(rows, expanded=false) {
 if (!rows?.length) return ''
 const use = measures(rows, 'Average water use', [
  [1, 'Liters per person per day', number], [2, 'Average monthly use (m³)', number]
 ])
 const performance = measures(rows, 'Operating figures', [
  [3, 'Average cost to produce 1 m³', pesos], [4, 'Connections per employee', number],
  [5, 'Collection period (months)', number]
 ])
 const title = use ? performance ? 'Water use and operations' : 'Water use' : 'Operating figures'
 return '<details class="service-detail"'+(expanded?' open':'')+'><summary>'+title+'</summary>'+use+performance+'</details>'
}
