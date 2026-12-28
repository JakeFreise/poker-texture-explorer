import {studioPlan,studioForecast,studioJobs} from './studio-model.js?v=32';
import {mapEvents,buildInput} from './studio-events.js?v=32';
import {createSafety} from './sequence-safety.js?v=32';

// Rebuild helpers such as tankAt() inside the worker. Only send plain
// build data, completed WoWSims measurements and the active hit sample.
let check;
self.onmessage=({data:{id,input,i,rows,entryPct}})=>{
 try{
  if(input){
   const {draft,results,local}=input;
   const sim=studioPlan(buildInput(draft));
   const m=mapEvents(draft,sim,studioForecast(sim,results));
   m.jobs=studioJobs(sim);
   check=createSafety(m,results,draft.survival,local);
  }
  self.postMessage({id,scores:check(i,rows,entryPct)});
 }catch(error){self.postMessage({id,error:error.message||'Survival replay failed.'})}
};
