import {kills} from './squall-sample.js?v=1';
import {defaultRaid} from './raid-cues.js?v=3';

export {kills};
export const recent=kills.filter(k=>k.hp===533);
const total=a=>a.reduce((s,x)=>s+x,0);
const median=a=>{
 const v=a.slice().sort((a,b)=>a-b),n=v.length;
 return (v[(n-1)>>1]+v[n>>1])/2;
};
const bySpec=[null,'Fury','Fury','Retribution','Enhancement','Shadow'];
const starts=recent.map(k=>k.windows[0][0]);
const complete=recent.flatMap(k=>k.windows.filter(([,b])=>b!==null));
export const timing={
 first:median(starts)/1000,early:Math.min(...starts)/1000,late:Math.max(...starts)/1000,
 repeat:median(recent.flatMap(k=>k.windows.slice(1).map(([a],i)=>a-k.windows[i][0])))/1000,
 length:median(complete.map(([a,b])=>b-a))/1000,
 casts:recent.reduce((s,k)=>s+k.windows.length,0),smashes:complete.length
};
export const studyIds=['full-1','pull-1'];
export function setupSeven(plan,fit){
 plan.fit={...fit,study:studyIds[0],temporal:true};
 plan.autoSim=true;
 plan.c.first=Math.round(timing.first);
 plan.c.strategy='wall20';
 return plan;
}
// Apply only the selected timestamps. Do not copy someone else's assignments,
// pre-pots or raid size. Retain each pickup delay. Forecast beyond the kill.
export function applyTiming(plan,log=null){
 const raid=plan.raid??defaultRaid(plan);
 if(!raid.phases.length)throw Error('Add a tank phase before applying a Squall clock.');
 const first=Math.round(timing.first),interval=Math.round(timing.repeat),length=Math.round(timing.length);
 const phases=[];
 for(const [i,old] of raid.phases.entries()){
  const pair=log?.windows[i];
  const at=pair?Math.round(pair[0]/1000):i?phases[i-1].at+interval:first;
  const end=pair?.[1]!=null?Math.round(pair[1]/1000):at+length;
  phases.push({...old,at,end});
 }
 plan.c.first=phases[0].at;
 plan.raid={...raid,phases,interval,length};
}
// Partition the original fight in milliseconds. Never project the guild's GO,
// taunt times or 4th Squall onto a short historical kill.
export function exposure(k){
 const span=[0,0,0,0],execute=[0,0,0,0];
 function add(i,a,b){
  const l=Math.min(a,k.ms),r=Math.min(b,k.ms);
  span[i]+=(r-l)/1000;
  execute[i]+=Math.max(0,r-Math.max(l,k.execute))/1000;
 }
 let prev=0;
 for(const [j,[a,end]] of k.windows.entries()){
  const b=end??k.ms,late=Math.min(a+3000,b);
  add(0,prev,a);add(1,a,late);add(2,late,b);
  prev=Math.min(b+6000,k.windows[j+1]?.[0]??k.ms);
  add(3,b,prev);
 }
 add(0,prev,k.ms);
 return {span,execute};
}
export function observations(fights=recent,mode=studyIds[0]){
 return fights.flatMap(k=>{
  if(!k.players)return [];
  const {span,execute}=exposure(k);
  return k.players.map(([spec,full,pull,...damage])=>{
   const sim=mode==='pull-1'?pull:full;
   // Only remove the benchmark Warrior Execute shape. Current strategy
   // and its chosen bonus are applied later to the new clock.
   const seconds=span.map((s,i)=>spec==='Fury'?(s+.3*execute[i])/1.06:s);
   const units=damage.map(d=>d/sim);
   return {spec,group:k.group,seconds,units,sim,span,dps:total(damage)/total(span),
    normal:units[0]/seconds[0],whole:total(units)/total(span),
    outside:(units[0]+units[3])/(span[0]+span[3])};
  });
 });
}
export function estimate(cases){
 const speed=[0,1,2,3].map(i=>total(cases.map(x=>x.units[i]))/total(cases.map(x=>x.seconds[i])));
 const [normal,early,late,back]=speed;
 return {spec:cases[0].spec,n:cases.length,normal:median(cases.map(x=>x.normal)),
  outside:median(cases.map(x=>x.outside)),whole:median(cases.map(x=>x.whole)),
  early:early/normal,late:late/normal,back:back/normal};
}
export const estimates=Object.fromEntries(studyIds.map(mode=>{
 const sample=observations(recent,mode);
 return [mode,Object.fromEntries([...new Set(sample.map(x=>x.spec))].map(spec=>[spec,estimate(sample.filter(x=>x.spec===spec))]))];
}));
export function studyFor(mode,member,duty){
 const spec=bySpec[member.slot];
 if(!spec||!studyIds.includes(mode)||!(spec==='Shadow'?duty==='ranged':duty==='melee'||duty==='ot'))return null;
 // A changed class or a custom assignment cannot silently inherit this prior.
 if(!member.role.toLowerCase().includes(spec.toLowerCase()))return null;
 return estimates[mode][spec];
}
export function movementPhase(windows,t){
 for(const [i,w] of windows.entries()){
  if(t<w.at)break;
  if(t<w.end)return t<w.at+3?'early':'late';
  if(t<w.end+6&&t<(windows[i+1]?.at??Infinity))return 'back';
 }
 return null;
}

