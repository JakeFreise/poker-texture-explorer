// Stable Studio IDs. The shared planner and older Studio exports use 0, 1,
// and 2 for the three full kits. Keep those packs and their prices intact.
import {fallback} from './plan.js?v=walls1';
import {quote,slotKey} from './engine.js?v=walls1';

export const tiers=[
 ['unconsumed','Unconsumed',0,'Starts with all 68 slots open. Add items or individual doses below. Gear, party and camp buffs stay active.'],
 ['defensive','Defensive consumes',0,'Protection, recovery and healer sustain. Frost and mana potions only.'],
 ['cheap','Cheap DPS consumes',0,'Defenses plus role food, core damage elixirs and a limited set of timed damage items.'],
 ['expensive','Expensive DPS consumes',1,'Adds offensive flasks, Firewater, Chili and more Oil and Flurry uses by role.'],
 ['sweat','Sweat',2,'Full kit with Blasted Lands buffs, Juju Might, weapon stones and extra supplies by role.']
].map(([id,label,base,detail])=>({id,label,base,detail}));
export const priceDate=new Date(fallback.t).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
export const tierChoices=tiers.map(({id,label})=>[id,label]);
export const tierOf=value=>Number.isInteger(value)&&value>=0&&value<=2?tiers[value+2]:tiers.find(t=>t.id===value);

// A defensive kit is a subset of that player's actual entry kit. Keep the
// assigned tanks' health flasks, the healer's mana supplies and recovery.
const defensive=new Set([
 13456,13444,12457,14530,250329,13510,13511,11951,20520,250341,
 20747,250333,249870,250081,21151,3826,9088
]);
const cache=new Map();
export function tierPack(i,value){
 const tier=tierOf(value);
 if(!tier)throw Error('Choose a consumable tier.');
 const key=i+':'+tier.id;
 if(!cache.has(key)){
  const {pack}=quote({player:i,tier:tier.base,optional:true,dark:true});
  const slots={},kept=[],quantities={};
  for(const row of pack){
   if(tier.id==='unconsumed'||tier.id==='defensive'&&!defensive.has(row.id)){
    // The original planner resolves recovery outside its item slots.
    // applyPicks clears the recovery field separately on an empty kit.
    if(row.id!==11951&&row.id!==20520)slots[slotKey(row.id)]=0;
   }else{
    kept.push(row);quantities[row.id]=row.q;
   }
  }
  const cost=kept.some(row=>row.perBoss==null)?null:kept.reduce((n,row)=>n+row.perBoss,0);
  cache.set(key,{pack:kept,slots,quantities,cost,base:tier.base,id:tier.id});
 }
 return cache.get(key);
}

// Compare the unedited kits on the same five-boss flask allocation as
// the original shopping planner. Never report an unknown price as free.
export function tierCost(id,i=null){
 const costs=(i===null?[0,1,2,3,4,5,6]:[i]).map(j=>tierPack(j,id).cost);
 return costs.includes(null)?null:costs.reduce((n,x)=>n+x,0);
}
