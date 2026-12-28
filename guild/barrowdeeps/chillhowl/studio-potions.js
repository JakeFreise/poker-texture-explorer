import {potionInfo} from './potion-info.js?v=15';
import {catalog} from './consume-catalog.js';
import {meleeReady,raidPhase,resolveTwenty} from './raid-cues.js?v=19';

const entries=catalog.filter(x=>x.type===1);
const byId=new Map(entries.map(x=>[x.id,x]));
export const legacy=[13456,13442,13444,250955];
export const potionIDs=[...legacy,...entries.map(x=>x.id).filter(id=>!legacy.includes(id))];
export const potions=potionIDs.map(id=>byId.get(id).name);
export const limit=12;
export const potionCooldown=120;
export function allowedPotions(i){
 const cls=[1,1,1,2,7,5,5][i];
 return potionIDs.filter(id=>{
  const p=byId.get(id);
  if(p.classAllowlist&&!p.classAllowlist.includes(cls))return false;
  if([17348,17349,17351,17352,255663].includes(id))return false; // Battleground draughts and the Skywall Windstone.
  const info=potionInfo(id);
  if(i<3&&info.mana&&!info.health)return false;
  return true;
 });
}
export function validateSequence(value,i){
 const ids=allowedPotions(i);
 const check=ok=>{if(!ok)throw Error('Invalid potion sequence. Check the player, potion and time.')};
 check(Array.isArray(value)&&value.length<=limit&&new Set(value.map(x=>x?.dose)).size===value.length);
 return Array.from(value,entry=>{
  const {dose,id,at}=entry??{};
  check(Number.isInteger(dose)&&dose>=0&&dose<limit&&ids.includes(id));
  check(at==='burn'?id===13442:Number.isInteger(at)&&at>=-600&&at<=600);
  return {dose,id,at};
 });
}
const time=row=>row.at==='burn'?Infinity:row.at;
export function scheduleSequence(seq){
 let ready=-Infinity;
 return seq.slice().sort((a,b)=>time(a)-time(b)||a.dose-b.dose).map(row=>{
  const start=time(row),delay=ready-start;
  if(ready===Infinity||delay>0)return {...row,reason:ready===Infinity?'Only one Execute dose':'Cooldown · '+delay+'s too early'};
  const entry={...row,ready};
  ready=start+potionCooldown;
  return entry;
 });
}
export function burnTime(raid,i,execute,ready=-Infinity){
 // A Warrior may take the boss during the cooldown or return to DPS
 // after the first raid-wide Execute call. Only use an open melee window.
 if(raid.burnWindows){
  const span=raid.burnWindows[i]?.find(w=>w.end>ready);
  return span?Math.max(span.at,ready):null;
 }
 if(execute==null||raidPhase(raid,execute).tank===i)return null;
 return meleeReady(raid,Math.max(execute,ready));
}
// The 240s WoWSims benchmark has its own Execute window. A handoff from
// the mapped forecast must never feed back into this reference run.
export function applySequence(job,plan,seq){
 const {s,slot:i}=job;
 const raid=resolveTwenty(plan.raid,192);
 let tank=raid.opener,handoff=0;
 for(const q of raid.phases){
  if(q.tank!==tank&&q.tank>=0)handoff=q.end+q.lag;
  tank=q.tank;
 }
 let execute=Math.max(192,handoff+raid.secure);
 while(execute<240&&raidPhase(raid,execute).out)execute++;
 if(execute>=240||tank<0)execute=null;
 for(let j=s.ids.length-1;j>=0;j--)if(byId.has(s.ids[j])){
  s.ids.splice(j,1);s.included.splice(j,1);
 }
 s.skipped=s.skipped.filter(name=>!potions.includes(name));
 for(const id of potionIDs)delete s.timing[id];
 s.consumes.potions=[];
 for(const row of scheduleSequence(seq)){
  if(row.reason)continue;
  const {id}=row;
  const t=row.at==='burn'?burnTime(raid,i,execute,row.ready):row.at;
  if(t==null||t>=240)continue;
  if(!s.timing[id]){
   s.consumes.potions.push(id);
   s.ids.push(id);
   s.included.push(byId.get(id).name);
  }
  (s.timing[id]??=[]).push(t);
 }
}

// A custom sequence belongs to the active preset. Stable dose indices keep
// timeline selection, healing replay and comparisons attached after sorting.
export function doseRows(m,i){
 return m.events.filter(e=>e.i===i&&e.kind==='pot'&&!e.inactive)
  .sort((a,b)=>(a.t??Infinity)-(b.t??Infinity)||a.dose-b.dose);
}
// Validate the requested time against both neighbours. Ignore only the
// dose being moved, so an earlier edit cannot invalidate a later potion.
// Old plans with conflicts still load and can be repaired one dose at a time.
export function potionMoveError(m,event,at){
 const others=doseRows(m,event.i).filter(e=>e.t!=null&&(event.id==null||e.id!==event.id));
 const near=t=>Math.abs(t-at)<potionCooldown;
 if(!others.some(e=>near(e.t)))return '';
 // A suggestion must clear the whole chain, including overlapping
 // cooldowns on either side of the requested time.
 let before=at,after=at;
 for(const {t} of others)if(Math.abs(t-after)<potionCooldown)after=t+potionCooldown;
 for(const {t} of others.reverse())if(Math.abs(t-before)<potionCooldown)before=t-potionCooldown;
 const [next]=[after,before].filter(t=>t>=-600&&t<=600).sort((a,b)=>Math.abs(a-at)-Math.abs(b-at));
 if(next==null)return 'No room for another 2:00 potion cooldown. Move or remove a dose first.';
 const clock=(next<0?'−':'')+Math.floor(Math.abs(next)/60)+':'+String(Math.abs(next)%60).padStart(2,'0');
 return '2:00 potion cooldown. Nearest available time is '+clock+'.';
}
export function asSequence(m,i){
 return doseRows(m,i).map(e=>({dose:e.dose,id:e.itemId,at:e.anchor==='burn'?'burn':e.off}));
}
export function patchEvent(plan,event,patch){
 const seq=plan.consumables?.[event.i]?.sequence;
 if(event.kind==='pot'&&seq){
  const entry=seq.find(x=>x.dose===event.dose);
  if(!entry)return;
  if(patch.name)entry.id=potionIDs[potions.indexOf(patch.name)];
  if(patch.anchor==='burn')entry.at='burn';
  else if(patch.off!=null)entry.at=patch.off;
 }else plan.changes[event.id]={...plan.changes[event.id],...patch};
}
export function editSequence(plan,m,i,action,evId,value){
 const events=doseRows(m,i),rows=asSequence(m,i);
 const j=events.findIndex(e=>e.id===evId);
 const offset=k=>Math.round(events[k].t??m.burn??m.kill);
 const clamp=n=>Math.max(-600,Math.min(600,Math.round(n)));
 if(action==='coSequenceReset'){
  delete plan.consumables?.[i].sequence;
  delete plan.consumables?.[i].potions;
  for(const e of m.events)if(e.i===i&&e.kind==='pot')delete plan.changes[e.id];
  return;
 }
 if(action==='coSequenceClear')rows.length=0;
 else if(action==='coAdd'||action==='coFirst'){
  const first=action==='coFirst';
  let dose=0;
  while(rows.some(r=>r.dose===dose))dose++;
  if(dose>=limit)return 'Remove a dose before adding another.';
  const at=rows.length?first?offset(0)-potionCooldown:offset(rows.length-1)+potionCooldown:first?-121:-1;
  if(Math.abs(at)>600)return 'No room for a 2:00 potion cooldown at this end of the timeline.';
  const error=potionMoveError(m,{i},at);
  if(error)return error;
  if(!first&&rows.at(-1)?.at==='burn')rows.at(-1).at=offset(rows.length-1);
  rows.push({dose,id:first?250955:i>=3?13444:13456,at});
 }else if(action==='coChain'){
  if(!rows.length)return;
  const start=offset(0);
  if(start+120*(rows.length-1)>600)return 'Move the first dose earlier to fit this sequence.';
  rows.forEach((r,k)=>r.at=start+k*120);
 }else if(action==='coMax'){
  const prep=rows.filter(r=>r.at<0);
  if(!prep.length)return 'Add a pre-pull potion first.';
  if(prep.length>5)return 'At most five doses fit in the ten minutes before pull.';
  // Keep the planned first in-combat dose usable, including a pull pot.
  const after=rows.filter(r=>r.at>=0).map(r=>r.at);
  const last=Math.min(-1,...after.map(t=>t-120));
  prep.forEach((r,k)=>r.at=last-120*(prep.length-1-k));
 }else if(j<0)return;
 else if(action==='coRemove')rows.splice(j,1);
 else if(action==='coEarlier'||action==='coLater'||action==='coSwap'){
  const k=action==='coSwap'?events.findIndex(e=>e.id===value):j+(action==='coEarlier'?-1:1);
  if(!rows[k])return;
  [rows[j].id,rows[k].id]=[rows[k].id,rows[j].id];
  for(const p of [j,k])if(rows[p].at==='burn'&&rows[p].id!==13442)rows[p].at=clamp(offset(p));
 }else if(action==='coTime'&&Number.isFinite(value))rows[j].at=clamp(value);
 else if(action==='coPotion'&&allowedPotions(i).includes(value)){
  if(rows[j].id===value)return;
  rows[j].id=value;
  if(rows[j].at==='burn')rows[j].at=clamp(offset(j));
 }else return;
 // Swapping items can pin an Execute dose to a fixed time, too.
 for(const row of rows){
  if(row.at==='burn')continue;
  const event=events.find(e=>e.dose===row.dose);
  if(!event||action==='coChain'||action==='coMax')continue;
  if(event.t!==row.at||event.anchor==='burn'){
   const error=potionMoveError(m,event,row.at);
   if(error)return error;
  }
 }
 const sequence=validateSequence(rows,i);
 const active=(plan.consumables??=plan.kit.map(()=>({})))[i];
 active.sequence=sequence;
 delete active.potions;
}

// Keep existing requests fixed and add only in an available window.
export function addTimelineDose(plan,m,i){
 const rows=asSequence(m,i),events=doseRows(m,i);
 if(rows.length>=limit)throw Error('Remove a dose before adding another.');
 const occupied=events.filter(e=>e.t!=null).map(e=>e.t);
 const free=t=>occupied.every(at=>Math.abs(t-at)>=potionCooldown);
 let at=0;
 while(at<m.kill&&!free(at))at++;
 if(at>=m.kill){
  at=-1;
  while(at>=-600&&!free(at))at--;
 }
 if(at< -600)throw Error('No 120s gap available for the potion cooldown. Move or remove a dose first.');
 let dose=0;
 while(rows.some(r=>r.dose===dose))dose++;
 rows.push({dose,id:i>=3?13444:13456,at});
 const active=(plan.consumables??=plan.kit.map(()=>({})))[i];
 active.sequence=validateSequence(rows,i);
 delete active.potions;
 return dose;
}
