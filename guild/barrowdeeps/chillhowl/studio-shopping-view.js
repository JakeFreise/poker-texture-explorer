import {P} from './studio-events.js?v=32';
import {coins,snapshotDate} from './studio-prices.js?v=24';
import {shoppingList,raidShoppingList} from './studio-shopping.js?v=32';

const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const money=n=>n?coins(n):'0g';
const bagIcon='<svg width="14" height="14" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M3.5 6.5h13l1 11h-15zM7 8V5a3 3 0 0 1 6 0v3"/></svg>';
const extra=n=>n?' + '+n+' unpriced item'+(n===1?'':'s'):'';
const linePrice=r=>r.copper==null?r.status:money(r.copper);

export function raidShoppingButton({total,unpriced,rows}){
 const label=!total&&rows.length?'Unpriced':money(total);
 const title='Raid total · '+label+extra(unpriced)+' · Open raid shopping list';
 return '<button type="button" class="sl-price sl-raid-price" data-act="raidShopping" aria-haspopup="dialog" aria-label="'+esc(title)+'" title="'+esc(title)+'">'+
  bagIcon+'<span>Raid total</span><b>'+label+'</b>'+(total&&unpriced?'<small>+ '+unpriced+' unpriced</small>':'')+
  '<span aria-hidden="true">›</span></button>';
}
export function shoppingButton(i,{rows,total,unpriced}){
 const title=P[i].name+' shopping list · '+money(total)+extra(unpriced);
 const label=total?money(total):rows.length?'Unpriced':'0g';
 return '<button type="button" class="sl-price" data-act="shopping:'+i+'" aria-haspopup="dialog" aria-label="'+esc(title)+'" title="'+esc(title)+'">'+
  bagIcon+label+(total&&unpriced?'<sup>+</sup>':'')+'</button>';
}
function details(row,fmt){
 const times=(row.times??[]).map(t=>fmt(t)).join(' · ');
 return [times,row.note].filter(Boolean).join(' · ');
}
function assignment({i,quantity,auto,packed,spares}){
 const flags=[auto?'auto':'',packed?'pack only':'',spares?spares+' spare'+(spares===1?'':'s'):''].filter(Boolean);
 return P[i].name+' × '+quantity+(flags.length?' ('+flags.join(', ')+')':'');
}
const packedKey=(i,id,quantity)=>i+'-'+id+'-'+quantity;
export function shoppingDialog(plan,m,i,fmt,packed=new Set()){
 const raid=i==='raid';
 const {rows,total,unpriced,blocked,excluded=[]}=raid?raidShoppingList(plan,m):shoppingList(plan,m,i);
 const title=raid?'Raid shopping list':P[i].name+' · Shopping list';
 const heading=raid?title:'<span style="color:var(--'+P[i].color+')">'+P[i].name+'</span> · Shopping list';
 const amount=total===0&&rows.length?'Unpriced':money(total);
 const copy=[title,'Chillhowl · '+amount+(total?extra(unpriced):'')];
 let list='';
 for(const [category,label] of [['Potion','Potions'],['Recovery','Recovery'],['Timed','Other timed items'],['Static','Buffs & weapon imbues']]){
  const group=rows.filter(row=>row.category===category);
  if(!group.length)continue;
  copy.push('',label);
  list+='<section><h3>'+label+'</h3>'+group.map(row=>{
   const description=details(row,fmt),cost=linePrice(row);
   const name=rows.some(r=>r.name===row.name&&r.id!==row.id)?row.name+' #'+row.id:row.name;
   copy.push(row.quantity+' × '+name+' — '+cost+(description?' ('+description+')':''));
   if(raid)copy.push('  '+row.needs.map(assignment).join(', '));
   const needs=raid?row.needs:[{i,quantity:row.quantity}];
   const picks=needs.map(n=>packedKey(n.i,row.id,n.quantity));
   const checked=picks.filter(key=>packed.has(key)).length;
   const state=checked===picks.length?' checked':checked?' data-partial':'';
   const names=raid?'<span class="sl-needs">'+needs.map((n,j)=>
    '<span data-needs="'+picks[j]+'" style="--who:var(--'+P[n.i].color+')"'+(packed.has(picks[j])?' class="sl-ready"':'')+'>'+esc(assignment(n))+'</span>'
   ).join('')+'</span>':'';
   return '<label class="sl-row"><input type="checkbox" data-packed="'+picks.join(' ')+'"'+state+' aria-label="Packed '+esc(name)+'">'+
    '<span><strong>'+row.quantity+' × '+esc(name)+'</strong>'+(description?'<small>'+esc(description)+'</small>':'')+names+'</span>'+
    '<span class="'+(row.copper==null?'muted':'glow')+'">'+esc(cost)+'</span></label>';
  }).join('')+'</section>';
 }
 const skipped=[...blocked,...excluded];
 const body='<div class="sl-head apart"><h2 id="sl-title">'+heading+'</h2>'+
  '<button type="button" data-act="shoppingClose" class="sl-close" aria-label="Close shopping list" autofocus>×</button></div>'+
  '<div class="sl-total"><div><b>'+amount+'</b><span>'+(total?esc(extra(unpriced)):'')+'</span></div>'+
  '<small>One pull · '+(raid?'Full bottles and turn-ins per player':'Full flasks, bottles and turn-ins')+' · US Horde · '+esc(snapshotDate)+'</small></div>'+
  '<div class="sl-items'+(raid?' sl-raid':'')+'">'+(list||'<p class="muted">No active consumables to buy.</p>')+
  (skipped.length?'<details><summary>Excluded from total ('+skipped.length+')</summary>'+skipped.map(row=>'<p>'+(raid?P[row.i].name+' · ':'')+esc(row.name)+' · '+esc(row.reason)+'</p>').join('')+'</details>':'')+
  (rows.some(r=>r.auto)?'<p class="tiny">Auto quantities cover the maximum uses for this pull.</p>':'')+'</div>'+
  '<div class="sl-foot apart wrap"><span role="status" class="tiny" id="sl-status">'+(raid?'Check an item to mark it packed for everyone listed.':'Check items as you pack.')+'</span>'+
  '<button type="button" class="btn" data-act="shoppingCopy"'+(rows.length?'':' disabled')+'>Copy list</button></div>';
 return {body,copy:copy.join('\n')};
}
