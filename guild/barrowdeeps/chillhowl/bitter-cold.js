// WCL Forever 1302609. The aura persists across taunts and Squalls. Each
// application belongs to the target of its triggering melee, even if the
// pickup happens between the swing and the logged application.
export const coldMultiplier=n=>1+n*.02;
export function stacksAt(times,t){
 let lo=0,hi=times.length;
 while(lo<hi){
  const mid=(lo+hi)>>>1;
  if(times[mid]<=t)lo=mid+1;
  else hi=mid;
 }
 return lo;
}

// Logged spell hits already include the source tank's vulnerability.
// Keep the same resist roll and other modifiers, rounding only at the end.
// Local hit pools lack corresponding auras. Leave those amounts unchanged.
export function coldHit(value,scale,source,stacks){
 if(source==null)return {stacks,source,amount:Math.round(value*scale/100),extra:null};
 const base=value*scale/100/coldMultiplier(source);
 const amount=Math.round(base*coldMultiplier(stacks));
 return {stacks,source,amount,extra:amount-Math.round(base)};
}
export function coldReplay(gains,spells){
 const hits=new Map();
 for(const times of Object.values(gains))times.sort((a,b)=>a-b);
 for(const {hit,source,base,scale} of spells){
  hits.set(hit,coldHit(base,scale,source,stacksAt(gains[hit.i],hit.t)));
 }
 return {gains,hits};
}
