import {P} from './studio-events.js?v=32';
import {buffSlots,hasEmbrace} from './studio-coverage.js?v=21';
import {priestMana} from './priest-buffs.js?v=32';

// Pull the names and descriptions from the same slots as the Buffs panel.
// Each provider has their own aura even when the starting parties change.
const roster={groups:P.map(p=>p.g)};
const coverage=P.map((_,i)=>buffSlots(roster,i));
export const partyAuras=coverage[0].flatMap(({label},j)=>{
 if(!label.startsWith('Party '))return [];
 const provider=coverage.findIndex((rows,i)=>rows[j].active?.provider===P[i].name);
 if(provider<0)return [];
 const {name,bonus}=coverage[provider][j].active;
 return [{name,provider,bonus}];
});
export const partyAurasFor=plan=>hasEmbrace(plan)?partyAuras:partyAuras.filter(a=>a.name!=='Vampiric Embrace');

const slot=i=>Number.isInteger(i)&&i>=0&&i<P.length;
const valid=groups=>Array.isArray(groups)&&groups.length===P.length&&
 P.every((_,i)=>groups[i]===1||groups[i]===2)&&[1,2].every(g=>groups.filter(x=>x===g).length<=5);

// Preview party access, not simulated throughput. Providers can move an
// effect between several stationary recipients in one swap.
export function partyPreview(plan,who,target){
 const before=plan?.groups;
 if(!valid(before)||!slot(who)||(target!==-1&&(!slot(target)||before[who]===before[target])))return null;
 const groups=before.slice();
 groups[who]=3-before[who];
 if(target!==-1)groups[target]=before[who];
 if(!valid(groups))return null;
 const changes=[],auras=partyAurasFor(plan);
 for(let i=0;i<groups.length;i++){
  const gained=[],lost=[];
  for(const aura of auras){
   const had=before[i]===before[aura.provider],has=groups[i]===groups[aura.provider];
   if(had!==has)(has?gained:lost).push(aura);
  }
  if(gained.length||lost.length)changes.push({i,gained,lost});
 }
 const manaDelta=priestMana({...plan,groups}).mp5-priestMana(plan).mp5;
 return {groups,changes,manaDelta};
}
