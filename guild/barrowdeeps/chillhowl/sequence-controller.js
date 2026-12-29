import {createValues} from './consume-values.js?v=35';
import {candidates,sequenceComparisons} from './sequence-plans.js?v=32';
import {rankSequences} from './sequence-ranking.js?v=15';
import {validateSequence} from './studio-potions.js?v=32';
import {P} from './studio-events.js?v=32';

const abort=()=>new DOMException('Comparison cancelled.','AbortError');
const players=P.map((_,i)=>i);
function makeScreenWorker(){
 let worker,pending,serial=0;
 function stop(reason=abort()){
  worker?.terminate();worker=null;
  if(pending){
   clearTimeout(pending.timer);
   pending.reject(reason);
   pending=null;
  }
 }
 function screen(input,i,rows,entryPct){
  return new Promise((resolve,reject)=>{
   const init=!worker;
   if(init){
    const w=new Worker(new URL('./sequence-screen-worker.js?v=35',import.meta.url),{type:'module',credentials:'same-origin'});
    worker=w;
    w.onmessage=({data})=>{
     if(w!==worker||!pending||data.id!==pending.id)return;
     if(data.error){stop(Error(data.error));return}
     const {timer,resolve}=pending;
     pending=null;clearTimeout(timer);
     resolve(data.scores);
    };
    w.onerror=w.onmessageerror=()=>{if(worker===w)stop(Error('Could not run the survival replay.'))};
   }
   const id=++serial;
   pending={id,resolve,reject,timer:setTimeout(()=>stop(Error('The survival replay timed out.')),120000)};
   try{worker.postMessage({id,input:init?input:null,i,rows:rows.map(r=>({timed:r.timed})),entryPct})}
   catch(e){stop(e)}
  });
 }
 return {screen,stop};
}

export function createOptimizer(repaint,{sim=createValues(),safety=makeScreenWorker(),open=false}={}){
 let context,revision=0,checkedGrid=false;
 const state={
  open,ready:false,task:null,queue:open?players:null,done:new Map(),
  entryPct:null,limit:5,required:P.map(()=>[]),inspect:P.map(()=>null),
  order:'dps',expanded:false,error:'',message:'',undo:null
 };
 function stop(){
  revision++;
  state.task=null;state.queue=null;
  safety.stop();sim.cancel();
 }
 function rank(i){
  const rows=state.done.get(i);
  return rows&&rankSequences(i,rows,{limit:state.limit,required:state.required[i]});
 }
 function sync(draft,m,results,local,visible,ready,grid=false){
  const key=JSON.stringify(draft);
  if((!visible||!grid)&&state.task?.automatic){stop();checkedGrid=false}
  if(!visible&&(state.task||state.queue))stop();
  if(context&&(key!==context.key||local!==context.local||ready&&context.ready&&results!==context.results)){
   stop();
   state.done.clear();checkedGrid=false;
   state.inspect.fill(null);
   state.error='';
   if(state.undo?.key!==key){state.undo=null;state.message=''}
  }
  state.ready=ready;
  context={draft,m,results,local,key,ready};
  if(visible&&state.queue&&ready&&!state.task)start(state.queue);
  // The grid can reuse complete paired sequence data, but must still replay
  // the current party's HP and healing before ranking any potion sequence.
  if(grid&&visible&&ready&&!state.open&&!state.task&&!checkedGrid){
   checkedGrid=true;
   start(players.filter(i=>!state.done.has(i)),true);
  }
 }
 async function start(targets,automatic=false){
  if(!targets.length)return;
  if(state.task||state.queue)stop();
  if(!automatic){state.open=true;state.error='';state.message=''}
  if(!context.ready){state.queue=targets;repaint();return}
  const token=++revision;
  const {draft,m,results,local}=context;
  const stats=r=>r&&Object.fromEntries(['maxHp','dps','tps','dtps','meleeDtps','armor','hasShield'].filter(k=>r[k]!=null).map(k=>[k,r[k]]));
  const input={draft,results:results.map(r=>!r?null:r.tank?{...stats(r),tank:stats(r.tank),reference:stats(r.reference)}:stats(r)),local};
  try{
   for(const [index,i] of targets.entries()){
    const rows=candidates(m,i);
    const job={i,index,total:targets.length,done:0,count:rows.length,screen:false,automatic};
    state.task=job;
    const comparisons=sequenceComparisons(m,i,rows);
    let saved;
    if(automatic&&i!==6){
     saved=await sim.lookup(comparisons);
     if(token!==revision)return;
     if(saved.size!==rows.length)continue;
     job.done=saved.size;
    }
    repaint();
    const scoring=safety.screen(input,i,rows,state.entryPct).then(scores=>{
     if(token===revision){job.screen=true;repaint()}
     return scores;
    });
    const measuring=i===6?null:saved??sim.run(comparisons,map=>{
     if(token!==revision)return;
     job.done=map.size;
     repaint();
    });
    const [scores,values]=await Promise.all([scoring,measuring]);
    if(token!==revision)return;
    if(scores?.length!==rows.length||i!==6&&values?.size!==rows.length)throw Error('Incomplete sequence results. Please retry.');
    state.done.set(i,rows.map((r,k)=>({...r,...scores[k],value:values?.get(r.key)})));
    state.inspect[i]=null;
   }
   state.task=null;
   repaint();
  }catch(e){
   if(token!==revision)return;
   stop();
   state.error=e.message||'Sequence simulation failed.';
   repaint();
  }
 }
 function refreshEntry(value,who,all){
  if(value===0)value=null;
  if(value===state.entryPct||value!==null&&(!Number.isInteger(value)||value<1||value>100))return;
  const targets=all?players:[who];
  stop();state.done.clear();state.entryPct=value;
  start(targets);
 }
 function act(action,ui){
  const [op,arg]=action.split(':');
  const i=ui.who;
  if(op==='run'||op==='all'){
   start(op==='all'?players:[i]);
   return;
  }
  if(op==='cancel'){stop();state.message='Stopped. Completed players are still available.'}
  if(op==='toggle'){
   state.open=!state.open;
   if(!state.open)stop();
  }
  if(op==='list')state.expanded=!state.expanded;
  if(op==='sort'&&['dps','value','cost','safety'].includes(arg)){
   state.order=arg;
   state.expanded=true;
  }
  if(op==='inspect'){state.open=true;state.inspect[i]=arg}
  if(op==='frost'){
   const k=+arg,required=state.required[i];
   if(required.includes(k))required.splice(required.indexOf(k),1);else required.push(k);
   state.inspect[i]=null;
  }
  if(op==='entry'){refreshEntry(+arg,i,ui.co.all);return}
  if(op==='limit'&&Number.isInteger(+arg)&&+arg>=0&&+arg<=100){
   state.limit=+arg;state.inspect.fill(null);
  }
  repaint();
 }
 function apply(draft,ui,i,key){
  if(JSON.stringify(draft)!==context.key)return false;
  if(key==='undo'){
   if(!state.undo||state.undo.key!==context.key)return false;
   stop();
   i=state.undo.i;
   draft.consumables[i]=state.undo.picks;
   state.undo=null;
  }else{
   if(!state.ready||state.task)return false;
   const row=rank(i)?.sorted('dps').find(r=>r.key===key);
   if(!row||row.current||row.block)return false;
   const next=validateSequence(row.sequence,i);
   const picks=draft.consumables??=players.map(()=>({}));
   const before=structuredClone(picks[i]);
   picks[i]={...before,sequence:next};
   delete picks[i].potions;
   state.undo={i,picks:before,key:JSON.stringify(draft)};
   state.message=P[i].name+' · Sequence applied. Run again to check the updated fight.';
  }
  ui.confirmed=ui.confirmed.filter(k=>!k.startsWith(i+'-'));
  ui.who=ui.focus=i;ui.co.all=false;
  state.expanded=false;
  return true;
 }
 return {state,sync,act,apply,rank,stop};
}
