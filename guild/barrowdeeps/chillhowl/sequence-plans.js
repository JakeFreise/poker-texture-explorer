// Compare complete potion schedules on the selected build. Never combine
// single-dose deltas: changing an early cast can change the whole rotation.
import {allowedPotions,applySequence,asSequence,burnTime,scheduleSequence,validateSequence} from './studio-potions.js?v=32';
import {priceFor} from './studio-prices.js?v=24';

const beast=250955,frost=13456,lesser=6050,rage=13442,fire=250953,frenzy=250943,spell=250937,mana=13444;
const signature=rows=>rows.map(r=>r.id+'@'+r.at).join('/');
export const totalPrice=rows=>{
 let total=0;
 for(const {id} of rows){
  const gold=priceFor(id).gold;
  if(gold==null)return null;
  total+=gold;
 }
 return Math.round(total*10000)/10000;
};
export function resolveSequence(m,i,sequence){
 const timed=[];
 for(const e of scheduleSequence(sequence)){
  if(e.reason)return {reason:e.reason};
  const at=e.at==='burn'?burnTime(m.raw.raid,i,m.raw.execute,e.ready):e.at;
  if(at==null||at>=(m.raw.kill??600))return {reason:'Dose outside this fight'};
  timed.push({id:e.id,dose:e.dose,at});
 }
 return {timed};
}

export function candidates(m,i){
 const output=[],seen=new Set(),allowed=allowedPotions(i);
 const end=Math.min(240,m.raw.kill??600);
 const windows=m.tanks.windows.filter(w=>w.at<end);
 const first=windows[0]?.at??41,second=windows[1]?.at??first+51;
 const early=first-2,mid=second-2;
 const melee=i<5,warrior=i<3,healer=i===6;
 const initial=asSequence(m,i);
 // A dormant or excluded cast in an edited draft must not silently be
 // switched back on by the search.
 const current=m.events.filter(e=>e.i===i&&e.kind==='pot'&&!e.inactive);
 function add(sequence,live=false){
  const seq=validateSequence(sequence,i);
  const {timed,reason}=resolveSequence(m,i,seq);
  let issue=reason;
  if(live&&current.some(e=>e.excluded))issue='Fix excluded doses';
  if(!issue&&i!==6&&timed.some(e=>e.at>=240))issue='Outside the 240s DPS run';
  if(!live&&issue)return;
  const key=signature(scheduleSequence(seq));
  if(seen.has(key)&&!live)return;
  if(!issue)seen.add(key);
  output.push({key:String(output.length),sequence:seq,timed:issue&&live?
   current.filter(e=>!e.excluded&&e.t!=null&&e.t<(m.raw.kill??600)).map(e=>({id:e.itemId,dose:e.dose,at:e.t})):timed,
   current:live,empty:seq.length===0,cost:totalPrice(seq),issue});
 }
 add(initial,true);
 add([]);
 // Give each timing position a stable dose ID. Omitting a prepot should
 // never change the random draw for the next mana or Frost dose.
 const slot=(at,id,dose)=>id?{at,id,dose}:null;
 const emit=(...slots)=>{
  const rows=slots.filter(Boolean);
  if(rows.every(r=>allowed.includes(r.id)&&(r.at==='burn'||r.at>=-600&&r.at<end)))add(rows);
 };
 const chain=(t,a,b,c,prep=0)=>{
  const j=melee?1:0;
  emit(slot(t-240,prep,0),slot(t-120,a,j),slot(t,b,j+1),slot(t+120,c,j+2));
 };
 const opening=melee?beast:0;
 const main=warrior?rage:i===3||healer?mana:i===4?frenzy:spell;
 const budget=warrior?5633:i===3||healer?13443:i===4?250938:250933;
 const base=melee?75:60;
 // A naked prepot, efficiency options, offensive bursts and the current
 // roster's support schedule are all evaluated on the same job template.
 if(melee){
  emit(slot(-60,beast,0));
  emit(slot(-1,beast,0));
  emit(slot(-60,beast,0),slot(60,main,2),slot(180,main,3));
  emit(slot(-60,beast,0),slot(60,budget,2),slot(180,budget,3));
  emit(slot(-60,beast,0),slot(60,fire,2),slot(180,fire,3));
  if(warrior)emit(slot(-60,beast,0),slot(60,rage,2),slot('burn',rage,3));
 }
 for(const tier of [frost,lesser]){
  // Front-load the first shield, renew just before the second or third
  // Squall, or wait for the first actual storm and renew two minutes later.
  chain(base,tier,tier,main,opening);
  chain(base,tier,tier,tier,opening);
  chain(base,tier,main,main,opening);
  chain(mid,tier,tier,0,opening);
  chain(mid,tier,main,0,opening);
  chain(107,tier,tier,0,opening);
  chain(early,0,tier,tier,opening);
  chain(early,0,tier,main,opening);
  chain(early,0,main,tier,opening);
  chain(early,0,tier,0);
  chain(early,0,tier,tier);
  chain(early,0,0,tier,opening);
  if(melee){
   emit(slot(early-120,beast,0),slot(early,tier,2),slot(early+120,tier,3));
   emit(slot(early-120,beast,0),slot(early,tier,2),slot(early+120,main,3));
   emit(slot(-60,beast,0),slot(60,tier,2),slot(180,main,3));
   emit(slot(-60,beast,0),slot(60,main,2),slot(180,tier,3));
   emit(slot(-60,beast,0),slot(60,tier,2),slot(180,tier,3));
   if(warrior)emit(slot(-165,beast,0),slot(-45,tier,1),slot(75,tier,2),slot('burn',rage,3));
  }
 }
 // Also test refreshing a fading absorb after a Squall and spending the
 // slot on a heal instead. These alternatives matter most to active tanks.
 if([0,1,3].includes(i)){
  for(const heal of [3928,13446]){
   chain(75,frost,heal,frost,beast);
   chain(75,frost,frost,heal,beast);
   emit(slot(-60,beast,0),slot(60,heal,2),slot(180,heal,3));
  }
 }
 if(!healer){
  const alternatives=warrior?[rage,5633,5631,frenzy,fire,250951]:
   i===5?[spell,budget,250935,mana,fire,250951]:[main,budget,frenzy,spell,mana,fire,250951];
  for(const id of alternatives){
   emit(slot(15,id,1));
   emit(slot(60,id,2),slot(180,id,3));
   if(melee)emit(slot(-60,beast,0),slot(60,id,2),slot(180,id,3));
   else chain(60,frost,id,id);
  }
  if(melee){
   for(const id of [main,frenzy,rage,spell].filter(x=>allowed.includes(x)&&x!==mana)){
    chain(119,id,id,0,beast);
    chain(119,id,frost,0,beast);
   }
  }else{
   chain(119,spell,spell,0);
   chain(60,frost,spell,mana);
   chain(60,frost,mana,spell);
  }
 }else{
  for(const id of [mana,13443,6149,18253]){
   chain(60,0,id,id);
   chain(60,frost,id,id);
   chain(60,lesser,id,id);
   chain(early,0,frost,id);
   chain(early,0,id,frost);
  }
  chain(85,frost,mana,mana);
  chain(80,0,mana,mana);
 }
 return output;
}

// Matched input for each complete sequence, including an empty reference.
// Use the same job as equipping the sequence through the timeline editor.
export function sequenceComparisons(m,i,rows){
 if(i===6)return [];
 const actual=m.jobs.find(j=>j.slot===i);
 if(!actual)throw Error('Missing player simulation.');
 function jobFor(sequence){
  const job=structuredClone(actual);
  applySequence(job,{raid:m.referenceRaid??m.raw.raid},sequence);
  const {key,i:member,...request}=job;
  job.key=JSON.stringify(request);
  return job;
 }
 const base=jobFor([]);
 return rows.map(row=>{
  if(row.issue)return {key:row.key,reason:row.issue};
  const job=row.empty?base:jobFor(row.sequence);
  const uses=job.s.consumes.potions.reduce((total,id)=>total+job.s.timing[id].length,0);
  if(uses!==row.sequence.length)return {key:row.key,reason:'Not all doses fit the reference run'};
  return {key:row.key,base,job,gold:row.cost};
 });
}
