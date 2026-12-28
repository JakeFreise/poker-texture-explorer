import {baseGear} from './sim-input.js?v=21';
import {rotationOptions,cleanRotation} from './combat-rotations.js?v=21';

export const tankers=[0,1,3];
export const tankRules=['custom','hp','third','last','finish'];
export function finishDuration(value=1){
 if(!Number.isInteger(value)||value<1||value>599)throw Error('Use a whole second from 1 to 599 before the kill.');
 return value;
}
// These are starting suggestions, not additional Armory snapshots.
export function starterTank(i){
 const gear=baseGear(i);
 if(i===3)gear[14]=15806; // Mirah's Song
 if(i!==0)gear[15]=12602; // Draconian Deflector
 return gear;
}
export function defaultRotation(i,role){
 return {rotation:rotationOptions(i,role)[0].id,disabled:[]};
}
export function newCombat(rule='custom'){
 const builds={};
 for(const i of [2,4,5])builds[i]={dps:defaultRotation(i,'dps')};
 for(const i of tankers)builds[i]={gear:starterTank(i),dps:defaultRotation(i,'dps'),tank:defaultRotation(i,'tank')};
 return {rule,taunts:[],builds,...(rule==='finish'?{finishSeconds:1}:{})};
}
export function validTaunts(list){
 if(!Array.isArray(list)||list.length>60)throw Error('Use at most 60 tank changes.');
 const rows=Array.from(list,r=>{
  if(!r||!tankers.includes(r.i)||!Number.isInteger(r.at)||r.at<1||r.at>599)
   throw Error('Choose a tank and a whole second from 1 to 599.');
  return {i:r.i,at:r.at};
 }).sort((a,b)=>a.at-b.at);
 for(const [j,r] of rows.entries()){
  if(r.at===rows[j-1]?.at)throw Error('Choose a different second for this pickup.');
  if(r.i===(rows[j-1]?.i??0))throw Error('That player is already tanking at this time.');
 }
 return rows;
}
export function cleanCombat(c){
 const check=b=>{if(!b)throw Error('Invalid tank timeline or combat build.')};
 check(c&&tankRules.includes(c.rule));
 const clean=newCombat(c.rule);
 if(c.finishSeconds!==undefined)clean.finishSeconds=finishDuration(c.finishSeconds);
 clean.taunts=validTaunts(c.taunts);
 for(const i of tankers){
  const b=c.builds?.[i];
  check(Array.isArray(b?.gear)&&b.gear.length===17&&b.gear[14]>0&&Array.from(b.gear).every(id=>Number.isSafeInteger(id)&&id>=0&&id<=9999999));
  clean.builds[i].gear=b.gear.slice();
  for(const role of ['dps','tank']){
   clean.builds[i][role]=cleanRotation(i,role,b[role]);
  }
 }
 // Earlier drafts only stored the three potential tanks.
 for(const i of [2,4,5])if(c.builds?.[i]!=null)clean.builds[i].dps=cleanRotation(i,'dps',c.builds[i].dps);
 return clean;
}
// Commit only after validating the entire sequence. Removing a handoff can
// make the next handoff redundant (e.g. Jake -> Theythem -> Jake).
export function editPickup(draft,planned,index,change){
 const rows=planned.map(r=>({...r}));
 if(index<0)rows.push(change);
 else if(!rows[index])throw Error('Select a scheduled pickup.');
 else if(change)Object.assign(rows[index],change);
 else{
  rows.splice(index,1);
  if(rows[index]?.i===(rows[index-1]?.i??0))rows.splice(index,1);
 }
 const taunts=validTaunts(rows);
 draft.combat.taunts=taunts;
 draft.combat.rule='custom';
 return change?taunts.findIndex(r=>r.at===(change.at??rows[index].at)):-1;
}
export const gearContext=(draft,i,role)=>role==='tank'&&draft.combat?.builds[i]?.tank?
 {...draft,gear:draft.gear.map((g,k)=>k===i?draft.combat.builds[i].gear:g),tankSet:true}:
 {...draft,roleSet:!!draft.combat?.builds[i]?.tank};
