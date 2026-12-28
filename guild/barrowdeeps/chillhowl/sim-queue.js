// One worker, one active simulation, one desired roster. Intermediate edits
// never pile up and no partial or superseded batch can reach the timeline.
export function scheduleSims({create,progress,commit,catalog,fail,delay=360}){
 const cache=new Map();
 let worker,timer,deadline,task,latest,last='',serial=0,broken=false;
 function dispose(){
  clearTimeout(deadline);worker?.terminate();worker=null;task=null;
 }
 function stop(){
  clearTimeout(timer);timer=null;latest=null;last='';dispose();broken=false;
 }
 function crashed(message){
  stop();broken=true;fail(message);
 }
 function answer({data}){
  if(data.fatal){crashed(data.fatal);return}
  if(data.items){catalog(data.items);return}
  if(!task||data.id!==task.id)return;
  clearTimeout(deadline);
  cache.set(task.job.key,data.result);
  if(cache.size>64)cache.delete(cache.keys().next().value);
  task=null;
  pump();
 }
 function pump(){
  if(timer||task||!latest)return;
  const {jobs,key}=latest;
  const todo=jobs.filter(j=>!cache.has(j.key));
  if(!todo.length){
   last=key;latest=null;
   commit(jobs.map(j=>({...j,result:cache.get(j.key)})));
   return;
  }
  try{
   if(!worker){
    const current=create();worker=current;
    current.onmessage=e=>{if(current===worker)answer(e)};
    current.onerror=()=>{if(current===worker)crashed('The WoWSims worker stopped. Retry or use manual DPS.')};
   }
   task={job:todo[0],id:++serial};
   progress(jobs.length-todo.length,jobs.length,task.job.slot);
   deadline=setTimeout(()=>crashed('WoWSims took too long. Reduce iterations or retry.'),Math.max(120000,task.job.samples*180));
   worker.postMessage(task);
  }catch(e){crashed(e.message)}
 }
 return {
  run(jobs){
   if(broken)return;
   const key=JSON.stringify(jobs.map(j=>[j.i,j.key]));
   if(latest?.key===key||!latest&&key===last)return;
   latest={key,jobs};
   clearTimeout(timer);
   timer=setTimeout(()=>{timer=null;pump()},delay);
   progress(jobs.filter(j=>cache.has(j.key)).length,jobs.length);
  },
  get pending(){return !!latest},
  reset(){stop();cache.clear()},stop,
  invalidate(){last='';if(latest){latest=null;clearTimeout(timer);timer=null}}
 };
}
