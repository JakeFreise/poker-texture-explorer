import {doseRows,applySequence} from './studio-potions.js?v=32';
import {buildInput} from './studio-events.js?v=32';
import {studioJobs,studioPlan} from './studio-model.js?v=35';
import {items,emptyPicks,loadout,packOnly} from './studio-consumes.js?v=32';
import {priceFor} from './studio-prices.js?v=24';
import {runeIDs,recoveryInfo} from './studio-runes.js?v=22';
import {measureKey} from './consume-values.js?v=35';

// Supplies can change the mana source, never the healing schedule. The
// no-rune comparison keeps the same Healthstones and tubers in place.
export function replaceRunes(uses,id){
 return uses.flatMap(r=>!runeIDs.includes(r.id)?[r]:id?[{...r,id}]:[]);
}
function picked(draft,i,key,id){
 const picks=(draft.consumables??emptyPicks()).slice();
 picks[i]={...picks[i],[key]:id};
 if(key==='recovery'){
  delete picks[i].autoRecovery;
  delete picks[i].savedRecovery;
 }
 if(key==='recovery'&&picks[i].runes){
  const uses=replaceRunes(picks[i].runes,id);
  if(uses.length){
   picks[i].runes=uses;
   picks[i].recovery=uses[0].id;
  }else delete picks[i].runes;
 }
 return {...draft,consumables:picks};
}

const noModel='Healing assignment';
export function compareSlot(draft,i,g,ids=g.ids){
 const set=loadout(draft,i);
 const uses=g.key==='recovery'?set.overrides.runes??[]:[];
 const runes=uses.filter(r=>runeIDs.includes(r.id));
 const current=runes[0]?.id??set.selected.find(r=>r.key===g.key)?.item.id;
 // Passive swaps only change the selected player's overrides. Reuse the
 // same validated encounter. Timed consumables also rebuild the APL.
 let base,template;
 const jobFor=(d,i)=>{
  if(['flurry','oil'].includes(g.key))return studioJobs(studioPlan(buildInput(d)),i)[0];
  template??=studioPlan(buildInput(draft));
  return studioJobs({...template,consumables:d.consumables},i)[0];
 };
 return ids.map(id=>{
  const key=String(id);
  if(g.key==='recovery'&&recoveryInfo(id)?.heal)
   return {key,reason:'HP replay only'};
  if(uses.length&&!runes.length&&runeIDs.includes(id))return {key,reason:'No rune scheduled'};
  const reason=set.options(g.key,id).blocked||(i===6?noModel:packOnly(items.get(id))?'Pack only':'');
  if(reason)return {key,reason};
  try{
   base??=jobFor(current?picked(draft,i,g.key,0):draft,i);
   // Preserve preset quantities. Explicitly re-equipping an inherited oil
   // would silently change the number of scheduled casts.
   const job=jobFor(current===id?draft:picked(draft,i,g.key,id),i);
   if(!Object.values(job.s.consumes).flat().includes(id)||measureKey(job)===measureKey(base))
    return {key,reason:'No simulated effect'};
   const count=runes.length||(['flurry','oil'].includes(g.key)?job.s.timing[id]?.length:1);
   if(!count)return {key,reason:'No scheduled use'};
   const price=priceFor(id).gold;
   return {key,base,job,count,gold:price==null?null:price*count};
  }catch(e){return {key,reason:e.message}}
 });
}

export function compareDose(draft,m,i,event,ids){
 const plan=studioPlan(buildInput(draft));
 const actual=m.jobs.find(j=>j.slot===i);
 const active=doseRows(m,i).filter(e=>!e.excluded);
 const valid=active.find(e=>e.id===event.id);
 if(!valid||!actual)return ids.map(id=>({key:String(id),reason:i===6?noModel:'Dose excluded'}));
 // Lock other doses to their real benchmark offsets. Removing a dose may
 // otherwise release a blocked prepot, or move an Execute potion earlier.
 const entries=active.map(e=>({dose:e.dose,id:e.itemId,
  at:e.anchor==='burn'?(actual.s.timing[e.itemId]?.at(-1)??Infinity):e.off})).filter(e=>Number.isFinite(e.at));
 const variant=id=>{
  const job=structuredClone(actual);
  const rows=entries.flatMap(r=>r.dose===event.dose?id?[{...r,id,at:event.anchor==='burn'&&id!==event.itemId?Math.round(event.t??m.burn??240):r.at}]:[]:[r]);
  applySequence(job,plan,rows);
  return job;
 };
 const base=variant(0);
 return ids.map(id=>{
  const key=String(id);
  if(!m.potionItems[i].includes(id))return {key,reason:'Unavailable'};
  const job=variant(id);
  if((job.s.timing[id]?.length??0)<=(base.s.timing[id]?.length??0))return {key,reason:'Outside the 240s run'};
  return {key,base,job,count:1,gold:priceFor(id).gold};
 });
}

export const doseKey=id=>'dose'+id;
