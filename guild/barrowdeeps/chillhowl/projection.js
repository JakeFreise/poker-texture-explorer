import {windowsFor,tactics,pickupAt} from './tank-plan.js?v=19';
import {players} from './plan.js?v=walls1';
import {armoryFor} from './armory.js?v=armory3';
export const people=players.map((p,i)=>{
  const spec=['warrior/protection','warrior/dps','warrior/dps','paladin/retribution','shaman/enhancement','priest/dps','priest/healer'][i];
  const a=armoryFor(p.name);
  const sim='https://www.wowsims.com/forever/'+spec+'/';
  return {alias:p.name,name:a.name,role:p.role,armory:a.url,sim,importLink:sim+'?armory=us/pvp/'+a.name.replace(' ','-')};
});
// WoWSims Forever Phase 1, US PvP Armory imports, 25 Dec 2026.
// Independent stationary sim means. Default buffs differ across these specs.
export const simDps=Object.freeze([536.03,853.90,619.00,795.84,922.33,696.14,0]);
export const iterations=Object.freeze([7500,8500,8100,10100,10800,3500,0]);
const initial={
  hp:533456,go:15,first:37,ot:55,ret:60,exec:30,
  dps:simDps,kind:[...Array(6).fill('Benchmark'),'Healing'],curves:Array(7).fill(null)
};
export function benchmark(c,factor=1){
 return {...c,dps:simDps.map(x=>x*factor),kind:initial.kind.slice(),curves:initial.curves.slice()};
}
// Fit one common fraction of the stationary rates for the four-minute goal.
// This is an explicit budget, never fitted to an observed pull.
export function pace(c){
 let lo=0,hi=20000/Math.max(...simDps);
 for(let i=0;i<36;i++){
  const mid=(lo+hi)/2, p=project(benchmark(c,mid));
  if(p.kill!=null&&p.kill<=240)hi=mid;
  else lo=mid;
 }
 const result=benchmark(c,hi);
 if(Math.abs((project(result).kill??0)-240)>.51)throw Error('These settings cannot place the kill at 4:00. Check Squall timing and boss HP.');
 result.kind.fill('Pace',0,6);
 return result;
}
export const defaults=(strategy)=>pace(strategy==='wall20'?{...initial,first:41,strategy}:initial);
export const limits={hp:[1000,10000000],go:[0,60],first:[10,90],ot:[0,100],ret:[0,100],exec:[0,150]};
export const maxTime=600;
export function validated(c){
 const ok=(v,a,b)=>Number.isFinite(v)&&v>=a&&v<=b;
 const valid=c&&Object.entries(limits).every(([k,[a,b]])=>ok(c[k],a,b)&&Number.isInteger(c[k]))&&
   ['dps','curves','kind'].every(k=>Array.isArray(c[k])&&c[k].length===7)&&
   c.dps.every(d=>ok(d,0,20000))&&c.kind.every(s=>['Pace','Benchmark','Estimate','Entered','Healing','Sim mean','Sample'].includes(s))&&
   c.curves.every((arr,i)=>c.kind[i]==='Sample'?Array.isArray(arr)&&arr.length===16&&arr.every(v=>ok(v,0,16.01)):arr===null);
 if(!valid)throw Error('Select a saved Chillhowl forecast or check the input ranges.');
 return {...Object.fromEntries(Object.keys(initial).map(k=>[k,c[k]])),...(c.strategy==='wall20'?{strategy:c.strategy}:{})};
}
export function phase(t,c,handoff=null){
 const n=t<c.first?-1:Math.floor((t-c.first)/51);
 const out=n>=0&&t<c.first+51*n+11;
 const smash=n+(out?0:1);
 return {out,smash,tank:c.strategy==='wall20'?(handoff!=null&&t>=handoff?3:smash>=2?1:0):smash===2?1:smash>=4?3:0};
}
const sum=a=>a.reduce((s,x)=>s+x,0);
const zero=()=>Array(8).fill(0);
export function project(c){
 validated(c);
 const auto=c.strategy==='wall20',windows=windowsFor(c.first);
 let handoff=auto?null:c.first+51*3+11;
 const rows=[zero()],hold=[.8,.2,.2,.25,.25,.8,0],squall=[0,0,0,0,0,.35,0];
 let execute=null,kill=null,remaining=c.hp;
 for(let t=0;t<maxTime;t++){
   if(remaining<1e-6){rows.push(rows.at(-1));continue}
   if(auto&&remaining<=c.hp*.2&&handoff==null)handoff=pickupAt(windows,t);
   const p=phase(t,c,handoff);
   // Keep 3s after final pickup for threat. Rage pot CD is ready at 3:15 on the standard plan.
   if(handoff!=null&&execute===null&&remaining<=c.hp*.2&&t>=handoff+3&&!p.out)execute=t;
   const step=c.dps.map((base,i)=>{
     const curve=c.curves[i];
     let rate=base;
     if(curve){
       // One trace: preserve its 15s burst pattern, without another Execute multiplier.
       if(t<240)rate*=curve[Math.floor(t/15)];
     }else if(i<3){
       // Back out an assumed 20% execute window from the stationary full-fight mean.
       rate*=(execute===null?1:1+c.exec/100)/(1+.2*c.exec/100);
     }
     if(p.out)return rate*squall[i];
     if(t<c.go)return rate*hold[i];
     if(i===1&&p.tank===1)return rate*c.ot/100;
     if(i===3&&p.tank===3)return rate*c.ret/100;
     return rate;
   });
   step.push(0);
   const total=sum(step),frac=total>remaining?remaining/total:1;
   rows.push(rows.at(-1).map((x,i)=>x+step[i]*frac));
   remaining-=total*frac;
   if(remaining<1e-6)kill=t+frac;
 }
 return {rows,kill,execute,handoff,defense:auto?tactics(windows,handoff,kill):null};
}
export function observed(pull){
 const end=Math.min(maxTime,Math.ceil(pull.duration));
 const rows=Array.from({length:end+1},zero);
 for(const {t,i,damage} of pull.events) if(t<=end&&i>=0&&i<=7)rows[Math.ceil(t)][i]+=damage;
 for(let t=1;t<=end;++t) for(let i=0;i<8;i++)rows[t][i]+=rows[t-1][i];
 return rows;
}
export function value(rows,t,i=-1){
 if(!rows||t<0||Math.ceil(t)>=rows.length)return null;
 const row=rows[Math.ceil(t)];
 return i<0?sum(row):row[i];
}
export function checkpoints(c,end,stop=null,label="Pull end",model=null){
 const a=[{t:c.go,title:'GO'}];
 for(let i=0;c.first+i*51<=end;i++){
  const t=c.first+i*51;
  a.push({t,title:'Squall '+(i+1),n:i},{t:t+11,title:'Smash '+(i+1)+' · '+people[phase(t+11,c,model?.handoff).tank].alias});
 }
 if(model?.defense){
  for(const w of model.defense.walls)a.push({t:w.at,title:people[w.i].alias+' · Shield Wall (~'+w.stacks+')'});
  if(model.defense.final!=null)a.push({t:model.handoff,title:'20% · Bongclam'});
 }
 if(stop!=null)a.push({t:stop,title:label});
 a.push({t:end,title:'End of window'});
 return a.filter(x=>x.t>0&&x.t<=end).sort((x,y)=>x.t-y.t).filter((p,i,s)=>!i||p.t!==s[i-1].t);
}
const simple=s=>String(s??'').replace(/[^a-z]/gi,'').toLowerCase();
function identify(s){
 const id=simple(String(s||'').replace(/\s*\(#\d+\).*$/,'').replace(/-pvp$/i,''));
 return people.findIndex(p=>[p.name,p.alias].some(a=>simple(a)===id));
}
export function readSim(input,selected){
 const str=input.trim();
 if(str[0]==='{'){
   const json=JSON.parse(str),result=json.result||json;
   const raid=result.raidMetrics||result.raid_metrics;
   const units=raid?.parties?.flatMap(p=>p.players||[])||[];
   if(!units.length)throw Error('Expected RaidSimResult with raidMetrics. A build/settings export has no DPS results.');
   const found=[];
   for(const u of units){
     let i=identify(u.name);
     if(units.length===1&&i<0)i=selected;
     if(i<0||i>=7||!(u.dps?.avg>0&&u.dps.avg<=20000))continue;
     if(units.length===1&&i!==selected)throw Error('Result belongs to '+people[i].alias+'. Select that player first.');
     if(found.some(x=>x.i===i))throw Error('Duplicate sim result for '+people[i].alias);
     found.push({i,dps:Number(u.dps.avg.toFixed(2)),curve:null,kind:'Sim mean'});
   }
   if(!found.length)throw Error('No matching DPS results. Use roster names for a raid export.');
   return found;
 }
 // WoWSims LogRunner Export Log and CLI debug output. Target 1 outgoing damage only.
 const buckets=Array(16).fill(0),sources=new Set();
 let latest=0,first=Infinity;
 for(const raw of str.split(/\r?\n/)){
   const m=raw.trim().match(/^(?:(\d+):(\d+):(\d+);|\[(\d+(?:\.\d+)?)\]\s*)(.*)$/);
   if(!m)continue;
   const sec=m[4]===undefined?+m[1]*60+(+m[2])+(+m[3])/1000:+m[4];
   latest=Math.max(latest,sec);
   const hit=m[5].match(/^\[([^\]]+)\]\s+\[Target 1\].*?\bfor ([\d.]+) damage\b/i);
   if(!hit||sec>240||!Number.isFinite(+hit[2]))continue;
   const ix=identify(hit[1]);
   if(ix>=0&&ix!==selected)throw Error('Select '+people[ix].alias+' for this log.');
   sources.add(hit[1]);first=Math.min(first,sec);
   buckets[Math.min(15,Math.floor(sec/15))]+=+hit[2];
 }
 const total=sum(buckets);
 if(sources.size>1)throw Error('Multiple sources. Use the DPS mean or a single-character log.');
 if(!total||latest<230||latest>245||first>30)throw Error('Use a complete 240s WoWSims Export Log with one source and Target 1, or enter the mean DPS.');
 return [{i:selected,dps:Number((total/240).toFixed(2)),curve:buckets.map(v=>v*16/total),kind:'Sample'}];
}
