import {reliable} from './studio-recommend.js?v=9';
import {potionInfo} from './potion-info.js?v=15';

export function disqualify(row,reference,settings){
 if(row.issue||row.value?.reason)return row.issue||row.value.reason;
 const {screen,raid}=row;
 if(!screen||!reference.screen)return 'Waiting for survival data';
 if(screen.failures>settings.limit)return 'Squall deaths above limit';
 if(raid){
  if(raid.losses>reference.raid.losses)return 'More tank wipes';
  if(raid.squallDeaths>reference.raid.squallDeaths)return 'More Blizzard deaths';
  if(raid.deaths>reference.raid.deaths||raid.failed>reference.raid.failed)return 'More deaths or wipes';
 }
 for(const k of settings.required??[]){
  const w=screen.windows[k];
  if(!w)continue;
  // A dose on the clock can be exhausted by an earlier Blizzard. Require
  // an active shield at the start AND observable absorbs in this window.
  if(!row.timed.some(p=>potionInfo(p.id).frost&&p.at<=w.at&&p.at+120>w.at)||!w.covered)
   return 'Missing Frost for Squall '+(k+1);
 }
 return '';
}
const cost=r=>r.cost??Infinity;
const losses=r=>r.raid?.losses??0;
const deaths=r=>r.raid?.deaths??0;
const safer=(a,b)=>losses(a)-losses(b)||deaths(a)-deaths(b)||a.screen.failures-b.screen.failures;
const cheaper=(a,b)=>cost(a)-cost(b)||a.timed.length-b.timed.length;
const oom=r=>r.raid?.oom??0;
export function rankSequences(i,rows,settings){
 const reference=rows.find(row=>row.current);
 const scored=rows.map(r=>({...r,block:disqualify(r,reference,settings)}));
 const eligible=scored.filter(r=>!r.block);
 const current=scored.find(r=>r.current);
 const healer=i===6;
 const risk=(a,b)=>safer(a,b)||oom(a)-oom(b)||cheaper(a,b);
 const dps=(a,b)=>(b.value?.dps??-Infinity)-(a.value?.dps??-Infinity)||safer(a,b)||cheaper(a,b);
 const value=(a,b)=>(b.value?.perGold??-Infinity)-(a.value?.perGold??-Infinity)||dps(a,b);
 const mana=(a,b)=>oom(a)-oom(b)||risk(a,b);
 const gains=eligible.filter(r=>reliable(r.value));
 const best=healer?eligible.slice().sort(risk)[0]:gains.slice().sort(dps)[0];
 const efficient=healer?eligible.slice().sort(mana)[0]:gains.filter(r=>r.cost>0&&r.value.perGold>0).sort(value)[0];
 return {current,healer,best,efficient,eligible:eligible.length,safest:eligible.slice().sort(risk)[0],
  failed:scored.filter(r=>r.value?.failed).length,
  sorted:mode=>scored.slice().sort((a,b)=>Boolean(a.block)-Boolean(b.block)||
   (mode==='cost'?cheaper:mode==='safety'?risk:mode==='value'?healer?mana:value:healer?risk:dps)(a,b))};
}
