import {healthSummary} from './raid-health.js';
import {potionEventId,potionIDs,potions} from './studio-events.js?v=32';
import {scheduleSequence,validateSequence} from './studio-potions.js?v=32';
import {potionInfo} from './potion-info.js?v=15';
import {applyPlan,buildRoll,defaults,eventOrder,prepareRoll,tankDose,raidHealth,raidSlots,trials} from './survival.js?v=32';

// Schedule every dose before narrowing the list. An attack potion may
// occupy the timer even though it has no direct effect on tank survival.
function relevant(i,sequence,end){
 const scheduled=scheduleSequence(validateSequence(sequence,i));
 const doses=[];
 for(const {dose,id,at,reason} of scheduled){
  if(reason||at==='burn'||at>=end)continue;
  const info=potionInfo(id);
  if(!info.frost&&!info.health&&!info.armor&&!(i===6&&info.mana))continue;
  doses.push({kind:'pot',i,id:potionEventId(i,dose),itemId:id,t:at,name:potions[potionIDs.indexOf(id)]});
 }
 return doses;
}

// Each pull can contain hundreds of events. Insert only the few changed
// doses, preserving the same tie order as the full replay.
function insertDoses(template,doses,number){
 if(!doses.length)return template;
 const events=template.slice();
 for(const e of doses){
  const dose=tankDose(e,number);
  let a=0,b=events.length;
  while(a<b){
   const mid=(a+b)>>>1;
   if(eventOrder(events[mid],dose)<0)a=mid+1;
   else b=mid;
  }
  events.splice(a,0,dose);
 }
 return events;
}

function scoreTrials(i,windows,runs){
 const byPlayer=Object.fromEntries(raidSlots.map(j=>[j,{deaths:0,squallDeaths:0}]));
 const squalls=windows.map(({at,end},j)=>({number:j+1,at,end,reached:0,losses:0,deaths:0}));
 let losses=0,failed=0,oom=0,firstWipe=null,firstDeath=null,armorSaved=0,armorUnknown=false;
 for(const {players,stop,wipe,mana} of runs){
  const death=players[i]?.death;
  armorSaved+=players[i].armorSaved;
  armorUnknown||=players[i].armorUnknown;
  if(wipe||death)failed++;
  if(wipe){
   losses++;
   firstWipe=Math.min(firstWipe??Infinity,wipe.t);
  }
  if(death)firstDeath=Math.min(firstDeath??Infinity,death.t);
  if(mana.oom)oom++;
  for(const j of raidSlots){
   const d=players[j].death;
   if(!d)continue;
   byPlayer[j].deaths++;
   if(d.name==='Blizzard')byPlayer[j].squallDeaths++;
  }
  for(const s of squalls){
   if(stop<s.at)break;
   s.reached++;
   if(wipe?.name==='Blizzard'&&wipe.t<=s.end)s.losses++;
   if(death?.name==='Blizzard'&&death.t>=s.at&&death.t<=s.end)s.deaths++;
  }
 }
 const {deaths=0,squallDeaths=0}=byPlayer[i]??{};
 return {trials,losses,failed,deaths,squallDeaths,oom,firstWipe,firstDeath,squalls,byPlayer,
  armorSaved:armorSaved/runs.length,armorUnknown};
}

// A screen holds the kill clock, damage rolls, equipment and raid support
// fixed. Only the selected player's complete dose sequence changes.
export function makeRaidScreen(m,results,options,local){
 const settings={...defaults,...options},hp=raidHealth(results),end=m.raw.kill??600;
 const windows=m.tanks.windows.filter(w=>w.at<end);
 const rolls=Array.from({length:trials},(_,j)=>buildRoll(m,j+1,settings,local));
 const cache=new Map(),templates=new Map();
 let prepared;
 return (i,sequence)=>{
  if(!raidSlots.includes(i))throw Error('Choose a raider for the survival replay.');
  const doses=relevant(i,sequence,end);
  const key=JSON.stringify([i,...doses.map(e=>[e.id,e.itemId,e.t])]);
  if(!cache.has(key)){
   let runs;
   if(i===6){
    // Preserve event indices for the shield schedule. Ronnie's potion
    // changes can alter mana, rank decisions and every later heal.
    const events=m.events.slice();
    for(const e of events)if(e.i===6&&e.kind==='pot')events[e.id]={...e,inactive:true};
    for(const e of doses)events[e.id]=e;
    const next={...m,events};
    runs=rolls.map(roll=>applyPlan(next,roll,hp,settings,null,roll.number===1,null,i));
   }else{
    prepared??=rolls.map(roll=>prepareRoll(m,roll,settings));
    if(!templates.has(i))templates.set(i,prepared.map(base=>
     base.events.filter(e=>e.i!==i||e.kind!=='frost'&&e.kind!=='potion'&&e.kind!=='armor')));
    const without=templates.get(i);
    runs=rolls.map((roll,j)=>{
     const events=insertDoses(without[j],doses,roll.number);
     return applyPlan(m,roll,hp,settings,null,j===0,{...prepared[j],events},i);
    });
   }
   const first=runs[0],p=first.players[i];
   const screen=healthSummary(runs,i,windows,end);
   // Keep the absolute HP chart tall enough for both role sets.
   if(m.assignments)screen.maxHp=Math.max(...runs.map(r=>r.players[i].peak));
   screen.trace={end,stop:p.death?.t??first.stop,points:p.points,death:p.death,ve:p.ve,ronnie:p.ronnie,
    recovery:p.recovery,recoveryWasted:p.recoveryWasted,
    shield:p.shieldSaved,armor:p.armorSaved,armorUnknown:p.armorUnknown,windows:p.squalls};
   cache.set(key,{...scoreTrials(i,windows,runs),screen});
  }
  return structuredClone(cache.get(key));
 };
}
