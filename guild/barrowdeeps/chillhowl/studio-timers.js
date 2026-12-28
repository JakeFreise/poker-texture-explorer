import {P} from './studio-events.js?v=32';
import {validateSequence,allowedPotions} from './studio-potions.js?v=32';
import {emptyPicks,slots,loadout,items,packOnly} from './studio-consumes.js?v=32';
import {validateRecovery,recoveryInfo,runeCooldown,runeHorizon,runeIDs,canonicalRecovery} from './studio-runes.js?v=22';
import {cleanUses,useRules} from './studio-use-times.js?v=15';
import {parseTime} from './fight-time.js?v=28';

// Cooldown items and pack-only activations belong with the timelines.
// Static foods, flasks, elixirs, long duration jujus and imbues stay below.
export const timedSlots=slots.filter(g=>g.section===4||['flurry','item12459','item14530'].includes(g.key));
export const meleeKeys=Object.keys(useRules);
export const packSlots=timedSlots.filter(g=>g.ids.every(id=>packOnly(items.get(id))));
// "pack" is a compact editor for these slots, never a saved item or an action.
export const isTimed=key=>key==='pack'||timedSlots.some(g=>g.key===key);
export const quickUse=(i,key)=>key==='potions'||key==='recovery'||key==='pack'||(i<5&&Object.hasOwn(useRules,key));
export const inlineTiming=({co,who})=>!co.all&&!co.fullTiming&&!co.compareDose&&quickUse(who,co.key);
export const editingPotions=ui=>!ui.co.all&&(ui.co.key==='potions'||ui.co.key==='recovery'&&inlineTiming(ui));
export const staticSlots=slots.filter(g=>!isTimed(g.key));

export {recoveryMode} from './studio-consumes.js?v=32';
function resetAuto(row){
 delete row.autoRecovery;
 delete row.savedRecovery;
}

export function timelinePlans(m,i){
 const plans=[],allowed=allowedPotions(i);
 const add=(key,name,list,runes)=>{
  if(list.some(([id])=>!allowed.includes(id)))return;
  plans.push({key,name,sequence:validateSequence(list.map(([id,at],dose)=>({id,at,dose})),i),...(runes?{runes}:{})});
 };
 const frost=13456,stone=13455,beast=250955,mana=13444;
 const guarded=[[beast,-170],[frost,-45],[frost,75]];
 if([0,1,3].includes(i)){
  add('guard','Tank · Frost coverage',[...guarded,[frost,195]]);
  // Capture the pickup from this forecast. A later edit must never silently
  // move an already saved potion to a different time.
  const at=Math.round(i===0?0:i===1?(m.assignments?m.anchors.taunt:m.anchors.sm2):m.swap)-1;
  if(i===0)add('armor','Tank · Stoneshield on pull',[[beast,-121],[stone,-1],[frost,119]]);
  else if((i!==3||m.swap!=null)&&at>=75){
   const first=at>=120?[[beast,at-360],[frost,at-240],[frost,at-120]]:[[beast,-170],[frost,-45]];
   add('armor','Tank · Stoneshield at pickup',[...first,[stone,at]]);
  }
 }
 if(i!==6)add('damage',i<3?'DPS · Rage at Execute':i===5?'DPS · Spellblasting':'DPS · Frenzy',
  i<3?[...guarded,[13442,'burn']]:i===5?[[frost,-60],[mana,60],[250937,180]]:[...guarded,[250943,195]]);
 if(i>=3){
  const sustain=[[frost,-60],[mana,60],[mana,180]];
  add('mana',i===6?'Healer · Mana potions':'Caster · Mana',sustain);
  if(i===6)add('runes','Healer · Mana + Dark Runes',sustain,[{at:32,id:20520},{at:158,id:20520}]);
 }
 return plans;
}
export const useTimes=(m,i,key)=>m.jobs?.find(j=>j.slot===i)?.s.timing[useRules[key].id]??[];
export function selectTimed(ui,i,key='potions',event){
 if(!P[i]||!isTimed(key))return;
 ui.who=ui.focus=i;
 Object.assign(ui.co,{key,event,all:false,fullTiming:false,compareDose:false,timerMessage:'',fromTimedGrid:false});
}
function nextTime(times,gap,limit){
 if(!times.length)return 0;
 const next=times.at(-1)+gap;
 if(next<limit)return next;
 for(let at=0;at<limit;at++)if(times.every(t=>Math.abs(t-at)>=gap))return at;
 return limit;
}
// The same preview drives the + button and its click. Preserve manual times.
export function nextMeleeUse(plan,m,i,key){
 const rule=useRules[key],times=useTimes(m,i,key);
 if(times.length>=rule.limit)return {reason:'Limit of '+rule.limit+' uses'};
 const spacing=Math.max(rule.cooldown,rule.duration);
 const end=Math.min(240,m.kill??240);
 for(const limit of [end,240]){
  const at=nextTime(times,spacing,limit);
  if(at<limit)return {at};
 }
 if(spacing>rule.cooldown){
  const at=nextTime(times,rule.cooldown,240);
  if(at<240)return {at};
 }
 // The generated final Flurry is tied to the last pickup and can be
 // a few seconds early for a fourth use. Defer only that preset dose.
 if(key==='flurry'&&!plan.consumables?.[i]?.uses?.flurry&&times.length===3){
  const at=times[1]+rule.cooldown,until=at+rule.cooldown;
  if(at<times[2]&&until<240)return {at,from:times[2],to:until};
 }
 return {reason:'Move a use to free a '+rule.cooldown+'s gap'};
}
function write(plan,ui,i,row){
 const all=plan.consumables??=emptyPicks();
 all[i]=row;
 ui.confirmed=ui.confirmed.filter(key=>!key.startsWith(i+'-'));
}
function readTime(value){
 const at=parseTime(value);
 if(at==null)throw Error('Invalid timing. Enter seconds or m:ss, such as 75 or 1:15.');
 return at;
}
// Stage an edit on a copy. A conflicting time cannot erase an earlier plan.
export function timerAction(plan,m,ui,action,value){
 if(action.startsWith('ctRune:mode:'))value=action.split(':')[2];
 const [op,arg,sub,player]=action.split(':'),cfg=ui.co;
 const direct=op==='ctUse'&&sub==='add'&&player!=null;
 const i=op==='ctPlan'?+arg:direct?+player:ui.who;
 if(!P[i])return;
 const before=plan.consumables?.[i]??{},row={...before};
 if(!direct||i===ui.who)cfg.timerMessage='';
 let added;
 try{
  if(op==='ctPlan'){
   const pick=timelinePlans(m,i).find(r=>r.key===value);
   if(!pick)return;
   cfg.previousTime={i,before:structuredClone(before),kit:plan.kit[i],includesRecovery:!!pick.runes};
   selectTimed(ui,i,pick.runes?.length?'recovery':'potions');
   row.sequence=pick.sequence;delete row.potions;
   if(pick.runes){
    resetAuto(row);
    row.runes=validateRecovery(pick.runes,i);
    if(row.runes.length)row.recovery=row.runes[0].id;
   }
   cfg.timerMessage=P[i].name+' · '+pick.name+(value==='armor'?' · Saved at the current pickup time':'');
  }else if(op==='ctUndo'){
   const old=cfg.previousTime;
   if(!old||plan.kit[old.i]!==old.kit)return;
   selectTimed(ui,old.i);
   // Restore only the fields written by the template, keeping gear and
   // other consumable changes made afterwards intact.
   const restored={...plan.consumables[old.i]};
   for(const k of old.includesRecovery?['sequence','potions','runes','recovery','autoRecovery','savedRecovery']:['sequence','potions']){
    if(Object.hasOwn(old.before,k))restored[k]=old.before[k];else delete restored[k];
   }
   write(plan,ui,old.i,restored);delete cfg.previousTime;return;
  }else if(op==='ctRune'&&P[i]){
   const equipped=loadout(plan,i).selected.find(r=>r.key==='recovery'&&!r.blocked)?.item.id;
   const fallback=recoveryInfo(equipped)?equipped:i>=3?20520:11951;
   if(arg==='reset'){
    resetAuto(row);
    delete row.recovery;
    delete row.runes;
    write(plan,ui,i,row);return;
   }
   if(arg==='autoItem'||arg==='auto'||arg==='mode'&&!['manual','off'].includes(value)){
    const id=canonicalRecovery(value==='auto'?fallback:+(sub??value));
    if(!recoveryInfo(id)||i<3&&runeIDs.includes(id))return;
    if(row.runes?.length)row.savedRecovery=row.runes;
    delete row.runes;
    row.autoRecovery=true;
    row.recovery=id;
    write(plan,ui,i,row);return;
   }
   if((arg==='mode'&&value==='manual'||arg==='add')&&row.savedRecovery?.length){
    row.runes=validateRecovery(row.savedRecovery,i);
    row.recovery=row.runes[0].id;
    resetAuto(row);
    write(plan,ui,i,row);return;
   }
   // Keep the v35 saved field for all items sharing the recovery timer.
   const uses=(row.runes??[]).map(r=>({...r}));
   const j=+sub;
   if(arg==='add'||arg==='mode'&&value==='manual'){
    if(arg==='mode'&&uses.length)return;
    const at=uses.length?nextTime(uses.map(x=>x.at),runeCooldown,600):32;
    if(at>=600)throw Error('No free 120s gap. Move or remove a recovery use to add another.');
    let id=uses.at(-1)?.id??fallback;
    if(runeIDs.includes(id)?i<3||at>=runeHorizon(i):id!==11951&&uses.some(r=>r.id===id))id=11951;
    uses.push({at,id});
   }else if(arg==='clear'||arg==='mode'&&value==='off')uses.length=0;
   else if(!uses[j])return;
   else if(arg==='remove')uses.splice(j,1);
   else if(arg==='id')uses[j].id=+value;
   else if(arg==='at')uses[j].at=readTime(value);
   else return;
   row.runes=validateRecovery(uses,i);
   row.recovery=row.runes[0]?.id??0;
   resetAuto(row);
  }else if((op==='ctUse'||op==='ctRemove')&&i<5&&Object.hasOwn(useRules,arg)){
   const rule=useRules[arg],uses={...row.uses},times=useTimes(m,i,arg).slice();
   if(sub==='reset'){
    delete row[arg];delete uses[arg];
   }else{
    if(sub==='add'){
     added=nextMeleeUse(plan,m,i,arg);
     if(added.reason)throw Error(added.reason);
     if(added.to!=null)times[times.length-1]=added.to;
     times.push(added.at);
    }else if(sub==='clear')times.length=0;
    else if(times[+sub]!=null){
     if(op==='ctRemove')times.splice(+sub,1);
     else times[+sub]=readTime(value);
    }else return;
    row[arg]=times.length?rule.id:0;
    if(times.length)uses[arg]=times;else delete uses[arg];
   }
   if(Object.keys(uses).length)row.uses=cleanUses(uses,i);else delete row.uses;
  }else return;
  write(plan,ui,i,row);
  if(added)return {...added,i,name:items.get(useRules[arg].id).name};
 }catch(error){cfg.timerMessage=error.message}
}
