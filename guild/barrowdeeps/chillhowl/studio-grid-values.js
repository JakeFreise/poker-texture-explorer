// The cell editor and all seven columns share one set of exact measurements.
// Look up the stored pairs in short batches before spending worker time on
// changed builds. An opened cell takes priority after the current comparison.
import {editingPotions} from './studio-timers.js?v=32';
import {createValues,rankValues} from './consume-values.js?v=35';
import {compareDose,compareSlot,doseKey} from './studio-values.js?v=35';
import {slots} from './studio-consumes.js?v=32';
import {manaPicks} from './studio-mana-picks.js?v=32';
import {doseRows} from './studio-potions.js?v=32';

const groups=slots.filter(g=>g.key!=='potions');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));

function column(){
 return {values:new Map(),picks:new Map()};
}

function summarize(task){
 const {col,group,ids}=task;
 const scores=new Map();
 let failed=false;
 for(const id of ids){
  const result=col.values.get(group+':'+id);
  if(!result)continue;
  scores.set(id,result);
  if(result.failed)failed=true;
 }
 // Never display a partial leaderboard as the final pick.
 if(failed||scores.size<ids.length){
  col.picks.set(group,{pending:ids.length-scores.size,failed});
  return;
 }
 const {best,value}=rankValues(scores);
 const item=id=>id==null?null:{id,...scores.get(id)};
 col.picks.set(group,{best:item(best),value:item(value),measured:ids.length});
}

export function valueController(repaint,engine=createValues({cacheLimit:1800})){
 let generation=0,paint,timer,key='',state,focus,working=false,doseRequest='';
 function stop(){
  ++generation;working=false;
  clearTimeout(timer);clearTimeout(paint);paint=null;
  engine.cancel();
 }
 function changed(){
  if(paint!=null)return;
  paint=setTimeout(()=>{paint=null;repaint()},90);
 }
 // Search and opening a dose can request comparisons separately from the
 // grid scan. Cancel all three paths until the new draft has been simulated.
 function suspended(ui){
  if(ui.overlay==='consumes'&&!ui.needsResim)return false;
  if(key){stop();key='';state=null;focus=null;ui.raidValues=null;ui.simValues=new Map()}
  return true;
 }
 function prepare(draft,m,ui){
  if(suspended(ui))return;
  const next=JSON.stringify([m.key,draft.samples,draft.kit,draft.consumables,draft.changes,draft.ronnie,draft.camp,draft.blessings,
   draft.groups,draft.talents?.[6],ui.co.retry]);
  if(key!==next){
   stop();key=next;doseRequest='';
   state={players:Array.from({length:7},column),queue:[],doses:[],scanning:true,done:0,total:0,failed:0};
   ui.raidValues=state;
   const token=generation;
   timer=setTimeout(()=>scan(draft,m,token),75);
  }
  const col=state.players[ui.who];
  ui.simValues=col.values;
  if(editingPotions(ui)){
   // Execute timing can change with the latest forecast even when the
   // stationary jobs are unchanged. Never reuse an old dose delta then.
   const timing=JSON.stringify(doseRows(m,ui.who).map(e=>[e.id,e.itemId,e.t,e.off,e.excluded,e.anchor]));
   if(col.timing!==timing){
    col.timing=timing;
    for(const k of col.values.keys())if(k.startsWith('dose'))col.values.delete(k);
    state.doses=[];doseRequest='';
   }
  }
 }
 async function scan(draft,m,token){
  let since=performance.now();
  try{
   for(const g of groups){
    const mana=manaPicks(draft,g);
    const priced=mana.filter(r=>r.perGold>0).sort((a,b)=>b.perGold-a.perGold);
    state.players[6].picks.set(g.key,{best:mana[0],value:priced[0],measured:mana.length});
    for(const {slot:i} of m.jobs){
     const col=state.players[i],rows=compareSlot(draft,i,g);
     const saved=await engine.lookup(rows);
     if(generation!==token)return;
     const task={col,i,group:g.key,rows:[],ids:[]};
     for(const row of rows){
      const result=saved.get(row.key);
      if(result)col.values.set(g.key+':'+row.key,{...result,count:row.count});
      if(row.reason)continue;
      task.ids.push(+row.key);state.total++;
      if(result)state.done++;
      else task.rows.push(row);
     }
     if(task.rows.length)state.queue.push(task);
     summarize(task);
     if(performance.now()-since>12){
      changed();
      await delay(0);
      if(generation!==token)return;
      since=performance.now();
     }
    }
   }
   state.scanning=false;
   // Finish the smaller comparisons before the large food catalog.
   state.queue.sort((a,b)=>a.rows.length-b.rows.length);
   changed();
   pump(token);
  }catch(error){
   if(generation!==token)return;
   state.scanning=false;state.error=error.message;changed();
  }
 }
 function nextTask(){
  const {i,view,paused,visible}=focus;
  if(state.doses.length)return state.doses[0];
  if(state.scanning)return;
  const queue=state.queue;
  const selected=queue.find(t=>t.i===i&&t.group===view?.group);
  if(selected){
   const n=selected.rows.findIndex(row=>view.ids.includes(+row.key));
   if(n>0)selected.rows.unshift(...selected.rows.splice(n,1));
   return selected;
  }
  if(!paused)return queue.find(t=>visible?.has(t.group))??queue[0];
 }
 async function pump(token){
  if(working||!focus)return;
  working=true;
  let task;
  while((task=nextTask())){
   const row=task.rows[0];
   let score;
   try{
    const result=await engine.run([row]);
    if(generation!==token)return;
    score=result.get(row.key);
   }catch(error){
    if(generation!==token)return;
    score={reason:error.message||'WoWSims failed',failed:true};
   }
   if(task.dose&&task.timing!==task.col.timing)continue;
   task.col.values.set(task.group+':'+row.key,{...score,count:row.count});
   task.rows.shift();
   if(!task.dose){
    state.done++;
    if(score.failed)state.failed++;
    summarize(task);
   }
   if(!task.rows.length){
    const list=task.dose?state.doses:state.queue;
    const index=list.indexOf(task);
    if(index>=0)list.splice(index,1);
   }
   changed();
  }
  working=false;
 }
 function start(draft,m,ui){
  if(suspended(ui)||!state)return;
  const i=ui.who,view=ui.co.comparing;
  focus={i,view,paused:ui.co.paused||ui.co.grid==='equipped',visible:ui.co.visible};
  // Timed potion alternatives exist only in the timeline. Every dose keeps
  // its own baseline and is never treated as a passive slot.
  const editDoses=i!==6&&editingPotions(ui);
  const doses=editDoses?doseRows(m,i):[];
  const request=editDoses?JSON.stringify([i,view,doses.map(e=>[e.id,e.itemId,e.t,e.excluded])]):'';
  if(request!==doseRequest){
   doseRequest=request;state.doses=[];
   const col=state.players[i];
   for(const e of doses){
    const group=doseKey(e.id);
    const ids=e.id===view?.event?[...new Set([e.itemId,...view.ids])]:[e.itemId];
    const missing=ids.filter(id=>!col.values.has(group+':'+id));
    if(missing.length)state.doses.push({dose:true,timing:col.timing,col,group,rows:compareDose(draft,m,i,e,missing)});
   }
   state.doses.sort((a,b)=>a.rows.length-b.rows.length);
  }
  pump(generation);
 }
 return {prepare,start,stop};
}
