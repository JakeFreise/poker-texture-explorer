import {studioJobs,tankJobs} from './studio-model.js?v=35';

const aborted=()=>new DOMException('Simulation cancelled.','AbortError');

function sharedJobs(plan,main,pairs){
 const {rule,taunts}=plan.combat;
 const tanks=rule==='custom'?[...new Set([0,...taunts.map(t=>t.i)])]:rule==='finish'?[0,3]:[0,1,3];
 return tanks.map(tank=>{
  const role=pairs.find(pair=>pair.i===tank).tank;
  const shared=main.map(job=>job.slot===tank?role:job);
  // Any group, gear, talent, priority, buff or potion change can affect
  // every participant. Never cache one actor out of a shared run.
  const key=JSON.stringify([tank,...shared.map(job=>job.key)]);
  return {shared,tank,samples:plan.samples,key};
 });
}
function validRaid(r,job){
 return r.tank===job.tank&&r.duration===240&&Array.isArray(r.players)&&r.players.length===6&&
  job.shared.every(({slot,group})=>{
   const p=r.players[slot];
   return p?.slot===slot&&p.group===group&&Number.isFinite(p.dps)&&p.dps>0&&Number.isFinite(p.tps);
  })&&Math.abs(r.players.reduce((sum,p)=>sum+p.dps,0)-r.dps)<1e-5&&Array.isArray(r.events);
}

function validMeasurement({dps,sd,n,values}){
 if(dps<=0||dps>20000||!Number.isFinite(sd)||sd<0||!Array.isArray(values)||values.length!==n)return false;
 let sum=0;
 for(const value of values){
  if(!Number.isFinite(value)||value<0)return false;
  sum+=value;
 }
 return Math.abs(sum/n-dps)<1e-6;
}

// A single reusable Go worker bounds memory. Only the newest request can
// publish a complete set, even if the previous worker replies after termination.
export function createRunner({catalog=()=>{},progress=()=>{}}={}){
 const cache=new Map(),raids=new Map();
 let worker,pending,generation=0,serial=0;

 function finish(error,result){
  if(!pending)return;
  const {resolve,reject,timer,slot}=pending;
  pending=null;
  clearTimeout(timer);
  if(error){
   error.slot=slot;
   reject(error);
  }else resolve(result);
 }
 function stop(error){
  const old=worker;
  worker=null;
  old?.terminate();
  finish(error);
 }
 function cancel(){
  generation++;
  stop(aborted());
 }
 function boot(){
  const w=new Worker(new URL('./studio-worker.js?v=35',import.meta.url),{type:'module',credentials:'same-origin'});
  worker=w;
  w.onmessage=({data})=>{
   if(worker!==w)return;
   if(data.fatal){stop(Error(data.fatal));return}
   if(data.items){
    try{catalog(data.items)}catch(e){stop(Error(e.message))}
    return;
   }
   if(!pending||data.id!==pending.id)return;
   if(data.error){finish(Error(data.error));return}
   if(!Number.isFinite(data.result?.dps)||data.result.n!==pending.samples||
     pending.raid&&!validRaid(data.result,pending.raid)||pending.measure&&!validMeasurement(data.result)){
    stop(Error('Incomplete WoWSims result. Retry the simulation.'));
    return;
   }
   finish(null,data.result);
  };
  w.onerror=w.onmessageerror=()=>{
   if(worker===w)stop(Error('WoWSims stopped. Retry the simulation.'));
  };
 }
 function simulate(job,measure=false){
  return new Promise((resolve,reject)=>{
   const id=++serial;
   const timer=setTimeout(()=>stop(Error('WoWSims timed out. Reduce iterations and retry.')),Math.max(120000,job.samples*(job.shared?1080:180)));
   pending={id,slot:job.slot,samples:job.samples,measure,raid:job.shared?job:null,timer,resolve,reject};
   try{
    if(!worker)boot();
    worker.postMessage(measure?{job,id,measure:true}:{job,id});
   }catch(e){stop(Error('Could not start WoWSims. '+e.message))}
  });
 }
 // Use a dedicated runner for a sequence of comparison jobs. Measurements
 // intentionally bypass the normal cache, including when the job keys match.
 async function measure(job){
  if(pending)cancel();
  const token=++generation;
  if(!Number.isInteger(job?.slot)||job.slot<0||job.slot>5||!Array.isArray(job.gear)||job.gear.length!==17||!job.s)
   throw Object.assign(Error('Choose an equipped attacking player.'),{slot:job?.slot});
  if(!Number.isInteger(job.samples)||job.samples<2||job.samples>2000)
   throw Object.assign(Error('Choose 2 to 2,000 comparison iterations.'),{slot:job.slot});
  const result=await simulate(job,true);
  if(generation!==token)throw aborted();
  return result;
 }
 // An Armory trial measures just the selected build, without replacing
 // another player's result or marking a pending raid plan as simulated.
 async function player(job){
  if(pending)cancel();
  const token=++generation;
  const result=await simulate(job);
  if(token!==generation)throw aborted();
  cache.set(job.key,result);
  if(cache.size>64)cache.delete(cache.keys().next().value);
  return structuredClone(result);
 }
 async function run(plan,scope=null,{shared=false}={}){
  if(pending)cancel();
  const token=++generation;
  const main=studioJobs(plan),pairs=tankJobs(plan);
  // Identical tank and reference requests run once. Cached measurements
  // remain flat so a later tank edit cannot mutate a cached DPS result.
  const jobs=[...new Map([...main,...pairs.flatMap(p=>[p.tank,p.reference])].map(job=>[job.key,job])).values()];
  // A forced slot is in addition to any changes to the other members'
  // support, gear, duty, kit version, timing or number of iterations.
  for(const job of jobs)if(scope===-1||scope===job.slot)cache.delete(job.key);
  const todo=jobs.filter(job=>!cache.has(job.key));
  const joint=shared&&plan.combat?sharedJobs(plan,main,pairs):[];
  if(scope===-1)for(const job of joint)raids.delete(job.key);
  const remaining=joint.filter(job=>!raids.has(job.key));
  const count=todo.length+remaining.length;
  const results=Array(7).fill(null);
  const measured=new Map(jobs.map(job=>[job.key,cache.get(job.key)]));
  for(const [done,job] of todo.entries()){
   if(plan.combat)progress(done,count,job.slot,job.combat?.role??'dps');
   else progress(done,todo.length,job.slot);
   if(generation!==token)throw aborted();
   const result=await simulate(job);
   if(generation!==token)throw aborted();
   measured.set(job.key,result);
   cache.set(job.key,result);
   if(cache.size>64)cache.delete(cache.keys().next().value);
  }
  for(const job of main)results[job.slot]={...measured.get(job.key)};
  for(const {i,tank,reference} of pairs){
   results[i].tank=measured.get(tank.key);
   results[i].reference=measured.get(reference.key);
  }
  if(joint.length){
   const runs=new Map(joint.map(j=>[j.key,raids.get(j.key)]));
   for(const [i,job] of remaining.entries()){
    progress(todo.length+i,count,job.tank,'raid');
    if(generation!==token)throw aborted();
    const result=await simulate(job);
    if(generation!==token)throw aborted();
    runs.set(job.key,result);
    raids.set(job.key,result);
    if(raids.size>6)raids.delete(raids.keys().next().value);
   }
   results.raidByTank=Object.fromEntries(joint.map(job=>[job.tank,runs.get(job.key)]));
  }
  return structuredClone(results);
 }
 return {run,player,measure,cancel};
}
