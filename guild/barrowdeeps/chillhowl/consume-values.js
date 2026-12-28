// Identify the actual WoWSims inputs, independently of the picker, price,
// inventory display names, and roster revision that produced the job.
import {createRunner} from './studio-runner.js?v=32';
import {profiles} from './profiles.js?v=1';
export function measureKey({slot,duty,gear,samples,s,combat,talentsString}){
 const {buffs,partyBuffs,raidBuffs,debuffs,consumes,timing,ids}=s;
 // The five original rear-facing DPS profiles produce identical requests
 // with their starter presets. Keep the saved pairs for these builds only.
 const original=combat?.role==='dps'&&duty!=='tank'&&talentsString===undefined&&
  combat.rotation===[null,'fury','fury','twist','enhance','shadow'][slot]&&
  !combat.disabled?.length&&!combat.order&&combat.threshold===undefined&&
  gear.every((id,j)=>id===(profiles[slot].player.equipment.items[j]?.id||0));
 return JSON.stringify(['Forever-68bc0878-052e1a55-710240-paired-v1',slot,duty,gear,samples,
  buffs,partyBuffs,raidBuffs,debuffs,consumes,timing,ids,
  ...(combat&&!original?[combat.role,combat.rotation,combat.disabled,combat.order,combat.threshold]:[]),
  ...(talentsString===undefined?[]:[talentsString])]);
}

// Pair iteration k with the same labeled random streams in each configuration.
// An action that changes the rotation may still send the two pulls apart.
export function difference(before,after){
 const n=before.n;
 if(n!==after.n||n<2||!Number.isFinite(before.dps)||!Number.isFinite(after.dps))
  throw Error('Incomplete simulation');
 const dps=after.dps-before.dps;
 if(before.values?.length!==n||after.values?.length!==n)return {dps,n,error95:null};
 let sum=0;
 for(let i=0;i<n;i++)sum+=(after.values[i]-before.values[i]-dps)**2;
 if(!Number.isFinite(sum))throw Error('Incomplete simulation');
 return {dps,n,error95:1.96*Math.sqrt(sum/(n*(n-1)))};
}

export {reliable,rankValues} from './studio-recommend.js?v=9';

let saved;
function reference(){
 // A missing optional cache never disables live comparisons.
 return saved??=import('./consume-snapshot.js?v=22').then(m=>new Map(m.measured)).catch(()=>new Map());
}
export function createValues({runner=createRunner(),snapshot=reference,cacheLimit=384}={}){
 const cache=new Map();
 let serial=0,running=false;
 function cancel(){
  serial++;
  runner.cancel();
  running=false;
 }
 // A grid scan can collect every saved pair before scheduling any cache misses.
 function pair(row,before,after){
  const delta=difference(before,after);
  return {...delta,perGold:Number.isFinite(row.gold)&&row.gold>0?delta.dps/row.gold:null};
 }
 function cachedPairs(rows,stored){
  const output=new Map();
  const read=job=>{const key=measureKey(job);return cache.get(key)??stored.get(key)};
  for(const row of rows){
   if(row.reason){output.set(row.key,{reason:row.reason});continue}
   const before=read(row.base),after=read(row.job);
   if(before&&after)output.set(row.key,pair(row,before,after));
  }
  return output;
 }
 async function lookup(rows){return cachedPairs(rows,await snapshot())}
 async function run(rows,update=()=>{}){
  if(running)cancel();
  running=true;
  const id=++serial,output=new Map(),failures=new Map();
  const stored=await snapshot();
  if(id!==serial)return null;
  const read=job=>cache.get(measureKey(job))??stored.get(measureKey(job));
  async function measure(job){
   const key=measureKey(job),known=read(job);
   if(known)return known;
   if(failures.has(key))throw failures.get(key);
   try{
    const result=await runner.measure(job);
    if(id!==serial)throw new DOMException('Cancelled','AbortError');
    cache.set(key,result);
    if(cache.size>cacheLimit)cache.delete(cache.keys().next().value);
    return result;
   }catch(error){
    failures.set(key,error);
    throw error;
   }
  }
  for(const [key,val] of cachedPairs(rows,stored))output.set(key,val);
  if(output.size)update(new Map(output));
  for(const row of rows){
   if(id!==serial)return null;
   if(output.has(row.key))continue;
   try{
    const before=await measure(row.base);
    if(id!==serial)return null;
    const after=await measure(row.job);
    if(id!==serial)return null;
    output.set(row.key,pair(row,before,after));
   }catch(e){
    if(id!==serial)return null;
    output.set(row.key,{reason:e.message||'WoWSims failed',failed:true});
   }
   update(new Map(output));
  }
  if(id!==serial)return null;
  running=false;
  return output;
 }
 return {run,cancel,lookup};
}
