import {P} from './studio-events.js?v=32';

import {items,bonuses,packOnly} from './studio-consumes.js?v=32';
import {priceFor} from './studio-prices.js?v=24';

const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
export const removeIcon='<svg class="co-slash" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true" focusable="false"><circle cx="10" cy="10" r="8"/><path d="M4.35 4.35 15.65 15.65"/></svg>';

export function unequipButton(i,group,item){
 if(!item)return '';
 const timed=group.key==='oil'||group.key==='flurry';
 const label=('Unequip '+item.name+(timed?' (all uses)':'')+' · '+P[i].name+' · '+group.title)
  .replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
 return '<button type="button" class="co-unequip" data-act="coUnequip:'+group.key+':'+i+'" aria-label="'+label+'" title="'+label+'">'+removeIcon+'</button>';
}

export function supplySelect(group,set,i,packed=false){
 const key=group.key,selected=set.selected.find(r=>r.key===key),id=selected?.item.id??0;
 const choices=group.ids.map(k=>{
  const item=items.get(k),reason=set.options(key,k).blocked;
  const label=item.name+' · '+priceFor(k).label+(reason?' · '+reason:'');
  return '<option value="'+k+'"'+(k===id?' selected':'')+(reason?' disabled':'')+'>'+esc(label)+'</option>';
 }).join('');
 const notes=selected?(selected.blocked||selected.partial||(packed?'Pack × '+selected.quantity:packOnly(selected.item)?'Pack only':bonuses(selected.item))):'';
 return '<div class="ar-supply"><label for="supply-'+key+'"><b>'+esc(group.title)+'</b></label>'+
  '<div class="ar-supply-pick"><select class="field" id="supply-'+key+'" data-supply="'+key+'">'+
  '<option value="0"'+(!id?' selected':'')+'>Open slot</option>'+
  (Object.hasOwn(set.overrides,key)&&!set.unconsumed?'<option value="reset">Restore preset</option>':'')+
  choices+'</select>'+unequipButton(i,group,selected?.item)+'</div><small class="'+(selected?.blocked?'glow':'muted')+'">'+esc(notes)+'</small></div>';
}
