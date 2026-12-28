import {P} from './studio-events.js?v=32';
import {blessings,blessingOf,buffSlots} from './studio-coverage.js?v=21';

const sections=[['Core buffs',0,9],['Raid-wide',9,12],['Party only',12,15],['Other blessings',15,17]];
const esc=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');

export function blessingPicker(plan,i){
 const current=blessingOf(plan,i);
 return '<select class="field'+(current==='none'?' gp-none':'')+'" data-blessing="'+i+'" aria-label="Blessing for '+P[i].name+'" title="'+blessings[current][1]+'">'+
  Object.entries(blessings).map(([k,[label]])=>'<option value="'+k+'"'+(k===current?' selected':'')+'>'+label+'</option>').join('')+
  '</select>';
}

function cell({label,active,options},i,j,selected){
 const name=active?.name??'Open';
 const available=options.find(o=>!o.reason&&(o.id||o.camp!=null));
 const detail=active?(active.bonus||active.provider):
  available?'Choose '+available.name:options[0].reason;
 const note=active?[name,active.bonus,active.provider]:[name,detail,...options.map(o=>o.reason)];
 const caption=[P[i].name,label,...new Set(note.filter(Boolean))].join(' · ');
 return '<td><button type="button" class="co-cell '+(active?'co-active co-on':'co-open')+'" data-act="buffCell:'+i+':'+j+'" '+
  'aria-pressed="'+selected+'" aria-label="'+esc(caption)+'" title="'+esc(caption)+'">'+
  '<span>'+esc(name)+'<small>'+esc(detail)+'</small></span></button></td>';
}

export function buffGrid(plan,who,filter='all',index){
 const columns=P.map((_,i)=>buffSlots(plan,i));
 const headers=P.map((p,i)=>{
  const filled=columns[i].filter(s=>s.active).length;
  return '<th scope="col" class="bg-head" style="color:var(--'+p.color+')">'+'<button type="button" class="rg-name" data-act="person:'+i+'">'+p.name+'</button>'+
   '<small>G'+plan.groups[i]+' · '+filled+'/'+columns[i].length+' filled</small></th>';
 }).join('');
 const groups=sections.map(([title,start,end])=>{
  const rows=columns[0].slice(start,end).map(({label},offset)=>{
   // Keep the absolute slot index and every player when filtering by row.
   const j=start+offset;
   if(filter!=='all'&&!columns.some(c=>!!c[j].active===(filter==='active')))return '';
   return '<tr><th scope="row">'+esc(label)+'</th>'+columns.map((c,i)=>cell(c[j],i,j,i===who&&j===index)).join('')+'</tr>';
  }).join('');
  return rows?'<tbody><tr class="co-section"><th scope="rowgroup" colspan="'+(P.length+1)+'">'+title+'</th></tr>'+rows+'</tbody>':'';
 }).join('');
 return '<div class="co-grid co-scroller bg-grid" tabindex="0" role="region" aria-label="Raid buffs. Scroll to see more players and effects.">'+
  '<table aria-label="Buff slots by player"><thead><tr><th scope="col">Buff slot</th>'+headers+'</tr></thead>'+
  '<tbody><tr class="bg-blessings"><th scope="row">Blessing</th>'+P.map((_,i)=>'<td>'+blessingPicker(plan,i)+'</td>').join('')+'</tr></tbody>'+
  groups+'</table></div>';
}
