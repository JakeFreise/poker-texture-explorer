import twoHand from './fury2h.js?v=1';
import {profiles} from './profiles.js?v=1';
import {partyOf,dutyOf} from './calibrate.js?v=4';
import {support,withTiming} from './buffs.js?v=3';

// One stable, stationary reference per attacker. Movement, the timing of the
// burn, and relative OT damage are applied once by the calibrated forecast.
export const version='Forever 68bc0878 · 25 Dec 2026';
export const iterations=[100,500,2000];
export const baseGear=slot=>profiles[slot]?.player.equipment.items.map(x=>x.id||0)??Array(17).fill(0);
export const source=slot=>profiles[slot]?.source??'Healing assignment';
export function applies(m){
 const p=profiles[m.slot];
 return !!p&&m.name.toLowerCase()===p.player.name.toLowerCase();
}
export function jobFor(plan,i){
 const m=plan.members[i],slot=m.slot,duty=dutyOf(m);
 if(!applies(m)||duty==='healer')return null;
 const equipment=m.build?.gear;
 const gear=equipment?.length?equipment.slice():baseGear(slot);
 const samples=iterations.includes(plan.samples)?plan.samples:iterations[0];
 const s=support(plan,i);
 const job={slot,duty,group:partyOf(m,i),gear,samples,s,revision:plan.shopping?.[slot]?.version??0};
 return {...job,key:JSON.stringify(job)};
}
export function requestFor(db,job,buildDatabase){
 const {slot,gear,s,duty,samples}=job;
 if(!iterations.includes(samples)||gear.length!==17)throw Error('Invalid simulation settings.');
 const {player:p}=profiles[slot];
 const tank=duty==='tank';
 const items=gear.map((id,j)=>id===p.equipment.items[j]?.id?p.equipment.items[j]:id?{id}:{});
 if(!items[14]?.id)throw Error('Choose a main-hand weapon.');
 const player={...p,equipment:{items},buffs:s.buffs,consumables:{...s.consumes},
   rotation:withTiming(p.dpsWarrior&&db.items.find(x=>x.id===items[14].id)?.handType===4?twoHand:p.rotation,s),inFrontOfTarget:tank,distanceFromTarget:slot===5?20:4};
 if(!items[15]?.id)delete player.consumables.ohImbueId;
 player.database=buildDatabase(db,player,s);
 const raid={parties:[{players:[player],buffs:s.partyBuffs}],buffs:s.raidBuffs,debuffs:s.debuffs,tanks:tank?[{type:1,index:0}]:[]};
 const template=db.encounters.find(e=>e.path==='Default/Raid Target').targets[0].target;
 const target={...template,id:259867,name:'Chillhowl',mobType:1,tankIndex:tank?0:-1};
 const encounter={targets:[target],duration:240,executeProportion20:.2,executeProportion35:.35,areaTypes:[7,8],zoneId:16871};
 return {raid,encounter,type:1,simOptions:{iterations:samples,randomSeed:710240}};
}
export function runOne(db,job,buildDatabase,simulate){
 const req=requestFor(db,job,buildDatabase);
 const text=simulate(JSON.stringify(req));
 if(!text)throw Error('WoWSims rejected the player data.');
 const out=JSON.parse(text);
 if(out.error)throw Error((out.error.message||'WoWSims failed').split('\n')[0].slice(0,165));
 const metric=out.raidMetrics?.parties?.[0]?.players?.[0]?.dps;
 if(!Number.isFinite(metric?.avg)||metric.avg<=0||metric.avg>20000||out.iterationsDone!==job.samples)throw Error('No complete DPS result. Check weapon and rotation.');
 const casts={};
 for(const action of out.raidMetrics.parties[0].players[0].actions??[]){
  const id=action.id?.itemId;
  if(!id||!job.s.timing[id])continue;
  const count=(action.targets??[]).reduce((s,target)=>s+target.casts,0);
  casts[id]=(casts[id]||0)+count/job.samples;
 }
 return {dps:metric.avg,sd:metric.stdev,n:out.iterationsDone,casts};
}
