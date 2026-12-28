import {loadout,items,packOnly} from './studio-consumes.js?v=32';
import {doseRows} from './studio-potions.js?v=32';
import {isTimed,recoveryMode,useTimes} from './studio-timers.js?v=32';
import {canonicalRecovery,runeCooldown,runeHorizon,runeInfo} from './studio-runes.js?v=22';
import {purchaseFor,purchaseForPlayers} from './studio-prices.js?v=24';

// Budget for a full plan from an empty bag, including late doses kept as
// spares. Auto timing depends on the pull, so pack the maximum possible.
export function autoCount(i,id,end){
 if(id!==11951&&!runeInfo(id))return 1; // One Healthstone per item ID.
 const horizon=runeInfo(id)?Math.min(end,runeHorizon(i)):end;
 return Math.max(1,Math.ceil(horizon/runeCooldown));
}

export function shoppingList(plan,m,i){
 const {selected,overrides}=loadout(plan,i);
 const end=m.kill??600,orders=new Map(),blocked=[],excluded=[];
 function add(id,category,quantity,{auto=false,packed=false,times=[]}={}){
  if(!quantity)return;
  const row=orders.get(id)??{id,name:items.get(id).name,category,quantity:0,auto,packed,spares:0,times:[]};
  row.quantity+=quantity;
  row.times.push(...times);
  row.spares+=times.filter(t=>t>=end).length;
  orders.set(id,row);
 }
 const recovery=overrides.runes??[];
 for(const {item,key,quantity,blocked:reason} of selected){
  const {id,name}=item;
  if(reason){blocked.push({id,name,reason});continue}
  if(key==='recovery'){
   // The selected slot points to the first scheduled recovery item.
   // The separate use list below counts every item exactly once.
   if(recovery.length)continue;
   if(recoveryMode(i,id,overrides)==='auto')add(id,'Recovery',autoCount(i,id,end),{auto:true});
  }else if(key==='oil'||key==='flurry'){
   const times=overrides.uses?.[key]??useTimes(m,i,key);
   const count=overrides.uses?.[key]?.length??(times.length||quantity);
   add(id,'Timed',count,{times});
  }else{
   add(id,isTimed(key)?'Timed':'Static',quantity,{packed:packOnly(item)});
  }
 }
 for(const {at,id} of recovery)add(canonicalRecovery(id),'Recovery',1,{times:[at]});
 for(const e of doseRows(m,i)){
  if(e.excluded||e.t==null){
   excluded.push({name:e.name,reason:e.reason||(e.t==null?'No use window':'Unavailable or on cooldown')});
  }else add(e.itemId,'Potion',1,{times:[e.t]});
 }

 // Merge identical items across both hands and all uses before rounding.
 let total=0,unpriced=0;
 const rows=Array.from(orders.values(),row=>{
  const price=purchaseFor(row.id,row.quantity);
  if(price.copper==null)unpriced++;
  else total+=price.copper;
  const note=[price.note,row.auto?'Auto estimate':'',row.packed?'Pack only':'',
   row.spares?row.spares+' spare'+(row.spares>1?'s':'')+' after estimated kill':''].filter(Boolean).join(' · ');
  return {...row,...price,note};
 });
 return {rows,total,unpriced,blocked,excluded};
}

// Use the same complete lists for both the column headers and the raid.
// A search, category filter or recommendation never changes the order.
export function raidShoppingList(plan,m){
 const players=plan.kit.map((_,i)=>shoppingList(plan,m,i));
 const orders=new Map(),blocked=[],excluded=[];
 for(const [i,list] of players.entries()){
  for(const {id,name,category,quantity,auto,packed,spares} of list.rows){
   if(!orders.has(id))orders.set(id,{id,name,category,quantity:0,needs:[]});
   const row=orders.get(id);
   row.quantity+=quantity;
   row.needs.push({i,quantity,auto,packed,spares});
  }
  for(const row of list.blocked)blocked.push({...row,i});
  for(const row of list.excluded)excluded.push({...row,i});
 }
 const rows=Array.from(orders.values(),row=>({
  ...row,...purchaseForPlayers(row.id,row.needs.map(n=>n.quantity)),
  auto:row.needs.some(n=>n.auto)
 }));
 const total=players.reduce((sum,list)=>sum+list.total,0);
 return {players,rows,total,unpriced:rows.filter(row=>row.copper==null).length,blocked,excluded};
}
