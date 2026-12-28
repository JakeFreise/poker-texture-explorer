// Fixed times on the 240-second WoWSims reference. The limits match
// the largest melee packs supplied by timedOverrides in studio-consumes.
export const useRules={
 // An early cast refreshes the current aura. It does not stack.
 oil:{id:8956,limit:10,cooldown:3,duration:15},
 flurry:{id:12450,limit:4,cooldown:60,duration:20}
};

export function cleanUses(value,i){
 const check=ok=>{if(!ok)throw Error('Invalid consumable timing. Check the player, seconds and cooldowns.')};
 check(Number.isInteger(i)&&i>=0&&i<5);
 check(value&&typeof value==='object'&&!Array.isArray(value));
 const result={};
 for(const [key,times] of Object.entries(value)){
  check(Object.hasOwn(useRules,key));
  const {limit,cooldown}=useRules[key];
  check(Array.isArray(times)&&times.length<=limit);
  const sorted=Array.from(times);
  check(sorted.every(t=>Number.isInteger(t)&&t>=0&&t<240));
  sorted.sort((a,b)=>a-b);
  check(sorted.every((t,j)=>!j||t-sorted[j-1]>=cooldown));
  result[key]=sorted;
 }
 return result;
}

// Apply after the kit and slot overrides, before the runner builds its
// cache key. An omitted schedule inherits the preset. An explicit empty
// list removes the item itself to prevent WoWSims auto-casting it.
export function applyUseTimes({slot,s},plan){
 const uses=plan.consumables?.[slot]?.uses;
 if(uses===undefined)return;
 for(const [key,times] of Object.entries(cleanUses(uses,slot))){
  const {id}=useRules[key];
  if(!s.consumes.extraIds.includes(id))continue;
  if(times.length){
   s.timing[id]=times;
   continue;
  }
  delete s.timing[id];
  s.consumes.extraIds=s.consumes.extraIds.filter(x=>x!==id);
  const index=s.ids.indexOf(id);
  if(index>=0){
   s.ids.splice(index,1);
   s.included.splice(index,1);
  }
 }
}
