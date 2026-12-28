import {damageFactor} from './combat-damage.js?v=19';
import {stacksAt} from './bitter-cold.js?v=20';
import {tankers} from './combat-plan.js?v=28';

// Keep this separate from the mutable shield / HP replay. We can compare
// pressure across a full common clock even when either pull wipes early.
export function exposure(m,roll,losses,result){
 const incoming=[];
 for(const e of roll.events){
  if(e.kind!=='hit'||!tankers.includes(e.i)||!e.amount)continue;
  const frost=roll.cold.hits.get(e);
  if(frost)incoming.push([e.t,e.i,e.key,frost.amount,frost.extra]);
  if(e.key==='melee'){
   const value=roll.melee.get(e)?.[0]??e.amount;
   incoming.push([e.t,e.i,e.key,Math.round(value*damageFactor(m,e.i)),0]);
  }
 }
 return {gains:roll.cold.gains,incoming,losses,stop:result.stop,wipe:result.wipe,
  deaths:tankers.map(i=>result.players[i].death?.t??Infinity)};
}

export function swapExample(m){
 const at=m.anchors.sm2,back=at+12;
 if(back>599||back>=(m.raw.kill??600))return null;
 return [{i:1,at},{i:0,at:back}];
}
export const meanStacks=(rolls,i,t)=>rolls.reduce((n,r)=>n+stacksAt(r.gains[i],t),0)/rolls.length;

function summarize(rolls,other,end){
 const rows={};
 for(const [index,i] of tankers.entries()){
  let hp=0,extra=0,seconds=0;
  const totals={melee:0,slam:0,blizzard:0};
  for(const [n,r] of rolls.entries()){
   const pair=other[n];
   // Compare the same living interval for this player in each pair.
   const until=Math.min(r.stop,pair.stop,r.deaths[index],pair.deaths[index]);
   seconds+=until;
   for(const [t,value] of r.losses[i]){
    if(t>until||t>=end)break;
    hp+=value;
   }
   for(const [t,j,key,amount,cold] of r.incoming){
    if(i!==j||t>=end)continue;
    totals[key]+=amount;
    if(cold==null)extra=null;
    else if(extra!=null)extra+=cold;
   }
  }
  const avg=v=>v/rolls.length;
  const {melee,slam,blizzard}=totals;
  rows[i]={melee:avg(melee),slam:avg(slam),blizzard:avg(blizzard),total:avg(melee+slam+blizzard),
   extra:extra==null?null:avg(extra),hp:avg(hp),seconds:avg(seconds),stacks:meanStacks(rolls,i,end-1e-9)};
 }
 return {rows,wipes:rolls.filter(r=>r.wipe).length};
}

export function compareCold(solo,plan){
 const end=Math.min(solo.end,plan.end);
 const a=solo.rolls,b=plan.rolls;
 if(!a.length||a.length!==b.length)throw Error('Bitter Cold requires matched rolls.');
 return {end,n:a.length,solo:summarize(a,b,end),plan:summarize(b,a,end)};
}
