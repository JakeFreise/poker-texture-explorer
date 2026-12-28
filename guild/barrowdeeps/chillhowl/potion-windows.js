import {doseRows,potionIDs,potions,potionCooldown} from './studio-potions.js?v=32';
import {potionInfo} from './potion-info.js?v=15';

export {potionCooldown};
const colors={13456:'ice',13442:'gold',13455:'gold',4623:'gold',13444:'violet',250955:'ok'};
const protection=new Set([6048,6049,6050,6051,6052,13456,13457,13458,13459,13460,13461]);

// The schedule already resolves cooldown conflicts and Execute timing.
// Keep skipped doses editable but give them no effect or cooldown. End
// times are absolute seconds from pull. Only the charts clip to fight end.
export function plannedPotions(m,i){
 const end=m.kill??600,previous=new Map(),lanes=[];
 return doseRows(m,i).map((e,j)=>{
  const itemId=e.itemId??potionIDs[potions.indexOf(e.name)];
  const info=potionInfo(itemId),absorb=protection.has(itemId);
  const reason=e.reason||(e.excluded?'Excluded':e.t==null?'No use window':e.t>=end?'After fight end':'');
  const row={e,n:j+1,itemId,info,reason,absorb,refreshed:false,
   color:reason?'bad':colors[itemId]??(absorb?'ice':'pal'),until:null,readyAt:null,lane:null};
  if(reason)return row;
  row.readyAt=e.t+potionCooldown;
  row.until=e.t+(info.duration??0);
  // Different effects may overlap. A refresh releases the earlier
  // instance's lane immediately, even when its full duration is longer.
  const prior=previous.get(itemId);
  if(prior&&prior.until>e.t){
   prior.until=e.t;
   prior.refreshed=true;
  }
  const free=lanes.findIndex(r=>r.until<=e.t);
  row.lane=free<0?lanes.length:free;
  lanes[row.lane]=row;
  previous.set(itemId,row);
  return row;
 });
}
