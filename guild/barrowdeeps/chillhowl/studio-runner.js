import {studioJobs,tankJobs} from './studio-model.js?v=32';

const aborted=()=>new DOMException('Simulation cancelled.','AbortError');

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
 const cache=new Map();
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
  const w=new Worker(new URL('./studio-worker.js?v=21',import.meta.url),{type:'module',credentials:'same-origin'});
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
     pending.measure&&!validMeasurement(data.result)){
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
   const timer=setTimeout(()=>stop(Error('WoWSims timed out. Reduce iterations and retry.')),Math.max(120000,job.samples*180));
   pending={id,slot:job.slot,samples:job.samples,measure,timer,resolve,reject};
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
 async function run(plan,scope=null){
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
  const results=Array(7).fill(null);
  const measured=new Map(jobs.map(job=>[job.key,cache.get(job.key)]));
  for(const [done,job] of todo.entries()){
   if(plan.combat)progress(done,todo.length,job.slot,job.combat?.role??'dps');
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
  return structuredClone(results);
 }
 return {run,measure,cancel};
}
