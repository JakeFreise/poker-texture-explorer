// A Blizzard-only stress test. Each Squall starts at the specified health.
// Potion shields persist between windows, with no assumed heals or other
// incoming damage. For tanks, Survival also models Rime Slam using up frost.
import {sample} from './survival-data.js';
import {potionInfo} from './potion-info.js?v=15';
import {potionRoll} from './ronnie.js?v=27';
import {scheduleSequence} from './studio-potions.js?v=32';

// Index into the existing anonymous WCL blocks, [pull, phase, player block].
// At build-survival-sample.mjs's ticks Map, join each key to the per-report
// Rankings roles used in build-priest-sample.mjs. Require matching class/spec
// and role, and require a melee/Slam target for tanks, exclude them for DPS
// and healers. Only uncut channels. HP is the rounded median across players
// per report (one median of positive target maxHitPoints per player/pull,
// resourceActor=2 on Blizzard damage). No actor IDs or new hit data shipped.
function source(label,maxHp,players,refs){
 const data=refs.map(([pull,phase,block])=>{
  const p=sample.pulls[pull].phases[phase];
  return {ticks:p.ticks[block],duration:p.storm};
 });
 return {summary:{label,maxHp,players,blocks:data.length,kills:new Set(refs.map(x=>x[0])).size},data};
}
const warrior=source('Protection Warrior',9969,10,[
 [2,0,1],[2,0,2],[2,1,0],[2,1,2],[2,2,8],[3,0,2],[3,1,3],[4,0,2],[4,1,8],[6,0,8],[6,1,0],
 [8,0,5],[8,1,3],[9,0,2],[9,1,3],[16,0,1],[16,0,9],[16,1,1],[16,1,6],[18,0,4],[18,1,3]
]);
const paladin=source('Protection Paladin',9376,11,[
 [1,0,2],[1,1,8],[3,0,7],[3,1,2],[5,0,4],[5,1,5],[7,0,3],[7,1,7],[10,0,2],[11,0,5],[11,1,0],
 [13,0,3],[13,1,2],[14,0,4],[14,1,2],[15,0,6],[15,1,5],[17,0,4],[17,1,1],[18,0,8],[18,1,5]
]);
const fury=source('Fury Warrior',6927,20,[
 [0,0,0],[0,0,2],[0,1,0],[0,1,3],[1,0,4],[1,1,2],[2,0,9],[2,1,6],[2,2,6],[3,0,6],[3,1,8],
 [4,0,1],[4,1,3],[5,0,7],[5,1,7],[6,0,3],[6,1,4],[7,0,9],[7,1,6],[9,0,5],[9,1,1],[10,0,9],
 [11,0,7],[11,1,4],[13,0,4],[13,1,6],[14,0,7],[14,1,6],[15,0,4],[15,0,5],[15,1,3],[15,1,7],
 [16,0,0],[16,1,2],[17,0,5],[17,1,2],[18,0,1],[18,0,2],[18,1,4],[18,1,9]
]);
const enhancement=source('Enhancement Shaman',5823,8,[
 [3,0,1],[3,1,4],[5,0,6],[5,1,8],[6,0,2],[6,1,1],[10,0,5],[13,0,1],[13,1,3],[14,0,0],
 [14,1,0],[17,0,7],[17,1,0],[18,0,6],[18,1,8]
]);
const shadow=source('Shadow Priest',5370,8,[
 [0,0,3],[0,1,2],[1,0,5],[1,1,1],[3,0,8],[3,1,1],[7,0,6],[7,1,3],[8,0,3],[8,1,8],
 [13,0,9],[13,1,0],[16,0,8],[16,1,9],[17,0,8],[17,1,7]
]);
const holy=source('Holy Priest',5452,14,[
 [2,0,6],[2,1,3],[2,2,0],[4,0,8],[4,1,6],[5,0,0],[5,1,6],[6,0,4],[6,1,5],[9,0,1],[9,1,8],
 [10,0,6],[11,0,6],[11,1,9],[13,0,2],[13,1,7],[14,0,3],[14,1,3],[15,0,7],[15,1,1],[16,0,3],
 [16,0,7],[16,1,0],[16,1,5],[17,0,9],[17,1,8],[18,0,5],[18,1,7]
]);
// No dedicated Fury/Ret tank samples. Use same-class tank blocks for both
// pickup assignments, and expose the actual source spec for the UI.
const profiles=[warrior,warrior,fury,paladin,enhancement,shadow,holy];
export const squallSources=profiles.map(p=>p.summary);
export function squallHealth(results){
 return squallSources.map(({maxHp},i)=>results?.[i]?.maxHp>0?results[i].maxHp:maxHp);
}

const trials=100;
// Each draw has a stable key. Changing a dose cannot move the draw for
// another dose, a later channel, or a locally sampled hit magnitude.
const stormKey=(i,j)=>'block/'+i+'/'+j;
export const stormSampleIndex=(i,n,j)=>potionRoll(n,stormKey(i,j),[0,profiles[i].data.length-1]);
function stormTicks(m,i,n,j,scale,pool,emit){
 const {at,end}=m.tanks.windows[j],stop=Math.min(end,m.raw.kill??600);
 const {ticks,duration}=profiles[i].data[stormSampleIndex(i,n,j)];
 for(const [k,[ms,raw]] of ticks.entries()){
  // Stretch to the planned channel, never to a kill that cuts it short.
  const t=at+ms*(end-at)/duration;
  if(t>=stop)break;
  const base=pool?.length&&raw>0?pool[potionRoll(n,stormKey(i,j)+'/'+k,[0,pool.length-1])]:raw;
  emit(t,Math.round(base*scale/100));
 }
}

// Survival numbers rolls 1–100. The isolated screen uses zero-based draws.
// Its pressure stream can run continuously here without resetting HP or
// applying any potions. The existing tank replay supplies the other slots.
export function raidStormHits(m,i,number,scale=100,local=null){
 if(![2,4,5,6].includes(i))return [];
 const events=[];
 const emit=(t,amount)=>events.push({t,kind:'hit',i,key:'blizzard',amount});
 for(const [j,w] of m.tanks.windows.entries()){
  if(w.at>=(m.raw.kill??600))break;
  stormTicks(m,i,number-1,j,scale,local?.blizzard,emit);
 }
 return events;
}

export function squallScreen(m,i,maxHp,doses=[],settings={},local=null){
 maxHp=maxHp?.[i]??maxHp;
 if(!Number.isFinite(maxHp)||maxHp<=0)throw Error('Squall screening needs positive maximum health.');
 const entryPct=Math.min(100,Math.max(1,settings.entryPct??100));
 const entryHp=Math.max(1,Math.round(maxHp*entryPct/100));
 const scale=settings.scale??100,pool=local?.blizzard;
 const kill=m.raw.kill??600;
 const windows=m.tanks.windows.filter(w=>w.at<kill).map(({at,end})=>({
  at,end:Math.min(end,kill),failures:0,covered:0,fullyCovered:0,absorbed:0,healed:0,damage:0,remaining:0
 }));
 // All potions occupy the common cooldown even when they have no direct
 // effect here. The Execute anchor is only allowed for a rage potion.
 const pots=scheduleSequence(doses.filter(d=>!d.inactive&&!d.excluded&&Number.isFinite(d.at)&&d.at<kill))
  .filter(d=>!d.reason).map(d=>({...d,info:potionInfo(d.id)})).filter(d=>d.info.frost||d.info.health);
 let failures=0;
 for(let n=0;n<trials;n++){
  let next=0,frost=0,until=-Infinity,failed=false;
  for(const [j,w] of windows.entries()){
   let hp=entryHp,damage=0,absorbed=0;
   const useThrough=t=>{
    while(next<pots.length&&pots[next].at<=t){
     const {at,dose,info}=pots[next++];
     if(!hp)continue;
     const amount=potionRoll(n,'screen/'+i+'/'+dose,info.frost??info.health);
     if(info.frost){
      frost=amount;
      until=at+info.duration;
     }else if(at>=w.at){
      const gain=Math.min(maxHp-hp,info.percent?Math.round(maxHp*amount/100):amount);
      hp+=gain;
      w.healed+=gain;
     }
    }
   };
   stormTicks(m,i,n,j,scale,pool,(t,hit)=>{
    useThrough(t);
    damage+=hit;
    if(!hp)return;
    const saved=t<until?Math.min(hit,frost):0;
    frost-=saved;
    absorbed+=saved;
    hp=Math.max(0,hp-hit+saved);
   });
   // Cast after the last tick but still inside this window. Save doses on
   // the exact end boundary for the next window.
   if(next<pots.length&&pots[next].at<w.end)useThrough(pots[next].at);
   if(!hp){w.failures++;failed=true}
   if(absorbed>0)w.covered++;
   if(absorbed>0&&absorbed===damage)w.fullyCovered++;
   w.absorbed+=absorbed;
   w.remaining+=hp;
   w.damage+=damage;
  }
  if(failed)failures++;
 }
 // Failures count trials with any failed checkpoint, not total deaths.
 // Damage is the entire incoming block before potions, even for failed runs.
 for(const w of windows)for(const k of ['damage','healed','absorbed','remaining'])w[k]/=trials;
 return {trials,maxHp,entryPct,entryHp,failures,windows};
}
