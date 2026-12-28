// Public Holy-priest samples supply rank-specific costs, landed gross amounts,
// and the starting mana model. Ronnie's tank assignment is a proposed plan.
import {priestSample as sample} from './priest-sample.js?v=4';
import {potionInfo} from './potion-info.js?v=15';
import {runeInfo,runeCooldown,validateRunes} from './studio-runes.js?v=22';
import {cleanArmory,healerEffects,adjustedHeal,adjustedShield} from './healer-model.js?v=21';

export const renewID=10929, shieldID=10901, prayerID=1240827;
// Keep the original tank mix independent of the expanded rank catalogue.
// Only the thin Flash Heal ranks use the larger all-player amounts for draws.
export const direct=[10917,10965,6064,2060,10915];
const spells=Object.fromEntries(Object.entries(sample.spells).map(([id,s])=>
 [id,s.pooled?{...s,amounts:s.pooled}:s]));
export const spell=id=>spells[id];
export const families={
 flash:[10917,10915,2061],greater:[10965,2060],heal:[6064],
 renew:[renewID,10927],prayer:[prayerID,401859]
};
export const healChoices=Object.values(families).flat().filter(id=>spell(id)?.amounts.length&&spell(id).cost>0);
const familyOf=Object.fromEntries(Object.entries(families).flatMap(([key,ids])=>ids.map(id=>[id,key])));
export const defaultRotation={
 mode:'logged',start:0,interval:3.3,target:-1,sequence:[renewID,10917,6064,10965,10917],
 rule:'off',threshold:30,flash:10915,greater:2060,renew:10927,prayer:401859
};
export const spellLabel=id=>spell(id).name.replace(/ \(Rank (\d+)\)/,' R$1');
export const baseStats={pool:sample.pool,mp5:sample.mp5,shift:0,edits:{}};
export const peers=sample;
export const castLength=(id,fx)=>familyOf[id]==='flash'?1.5:direct.includes(id)?3+(fx?.delay??0):0;
export const healAmount=(id,amount,fx)=>adjustedHeal(amount,id,familyOf[id],fx);
export function castCost(id,fx){
 const base=spell(id).cost;
 if(!fx)return base;
 const k=familyOf[id];
 const rate=id===shieldID?fx.shieldCost:k==='renew'?fx.renewCost:k==='prayer'?fx.prayerCost:
  k==='greater'||k==='heal'?fx.healCost:1;
 return Math.round(base*rate);
}
const average=v=>v.reduce((s,n)=>s+n,0)/v.length;
const directAmounts=direct.flatMap(id=>sample.spells[id].amounts);
const averageCast=average(directAmounts);
const roundT=x=>Math.round(x*10)/10;
const validTime=n=>Number.isFinite(n)&&n>=0&&n<=600&&n===roundT(n);
// −1 follows the tank at landing. Fixed targets use the seven roster slots.
const validTarget=i=>Number.isInteger(i)&&i>=-1&&i<=6;
const healerCache=new WeakMap();

export function cleanRonnie(value){
 const {pool=sample.pool,mp5=sample.mp5,shift=0,edits={}}=value;
 function check(ok){if(!ok)throw Error('Invalid Ronnie healing plan. Check mana, spell ranks, targets and cast times.')}
 check(Number.isInteger(pool)&&pool>=1&&pool<=30000&&Number.isInteger(mp5)&&mp5>=0&&mp5<=2000);
 check(Number.isInteger(shift)&&shift>=-20&&shift<=20&&edits&&typeof edits==='object'&&!Array.isArray(edits));
 const clean={pool,mp5,shift,edits:{}};
 if(value.armory!==undefined)clean.armory=cleanArmory(value.armory);
 if(value.fixedMana!==undefined){check(typeof value.fixedMana==='boolean');clean.fixedMana=value.fixedMana}
 if(value.rotation!==undefined){
  check(value.rotation&&typeof value.rotation==='object'&&!Array.isArray(value.rotation));
  const r={...defaultRotation,...value.rotation};
  check(['logged','repeat','manual'].includes(r.mode)&&['off','full','mana','short'].includes(r.rule));
  check(validTime(r.start)&&validTime(r.interval)&&r.interval>=1.5&&r.interval<=60);
  check(validTarget(r.target)&&Number.isInteger(r.threshold)&&r.threshold>=1&&r.threshold<=100);
  check(Array.isArray(r.sequence)&&r.sequence.length>=1&&r.sequence.length<=12);
  const sequence=Array.from(r.sequence);
  check(sequence.every(id=>healChoices.includes(id)));
  for(const key of ['flash','greater','renew','prayer'])check(r[key]===0||families[key].slice(1).includes(r[key]));
  clean.rotation={mode:r.mode,start:r.start,interval:r.interval,target:r.target,sequence,
   rule:r.rule,threshold:r.threshold,flash:r.flash,greater:r.greater,renew:r.renew,prayer:r.prayer};
 }
 for(const [key,v] of Object.entries(edits)){
  check(/^(?:[hr](?:0|[1-9]\d{0,2})|x(?:0|[1-9]\d?))$/.test(key)&&v&&typeof v==='object');
  const row={};
  if(v.t!=null){check(validTime(v.t));row.t=v.t}
  if(v.spell!=null){check(healChoices.includes(v.spell));row.spell=v.spell}
  if(v.target!=null){check(validTarget(v.target));row.target=v.target}
  if(v.autoRank!=null){check(typeof v.autoRank==='boolean');row.autoRank=v.autoRank}
  if(v.skip!=null){check(typeof v.skip==='boolean');row.skip=v.skip}
  if(key.startsWith('x'))check(row.t!=null&&row.spell!=null);
  clean.edits[key]=row;
 }
 return clean;
}

// Weighted round robin keeps spell slots stable across the 100 rolls. Actual
// healing and potion strength are drawn independently for each stable slot.
function rotation(){
 const weights=direct.map(id=>sample.spells[id].amounts.length),score=weights.map(()=>0);
 return ()=>{
  for(let i=0;i<weights.length;i++)score[i]+=weights[i];
  const winner=score.indexOf(Math.max(...score));score[winner]-=directAmounts.length;
  return direct[winner];
 };
}
export function healTemplate(hps,config=baseStats){
 const rows=[],pick=rotation();
 const {edits={},shift=0}=config;
 const r={...defaultRotation,...config.rotation};
 if(r.mode==='repeat'){
  // Work in deciseconds so successive slots stay on the same clock. Manual
  // edits to the logged rotation and to the repeat sequence are independent.
  const first=Math.round(10*r.start),step=Math.round(10*r.interval);
  for(let j=0;step>=15&&first+j*step<6000;j++){
   const key='r'+j;
   rows.push({key,t:(first+j*step)/10,spell:r.sequence[j%r.sequence.length],target:r.target,...edits[key]});
  }
 }else if(r.mode==='logged'&&hps>0){
  const gap=Math.max(1.5,averageCast/hps);
  let nextRenew=0;
  for(let j=0;j*gap<600;j++){
   const key='h'+j,t=roundT(j*gap),hot=t>=nextRenew;
   if(hot)nextRenew=t+15;
   const spec={key,spell:hot?renewID:pick(),target:-1,t:roundT(t+shift),...edits[key]};
   rows.push(spec);
  }
 }
 for(const [key,edit] of Object.entries(edits))if(key.startsWith('x'))rows.push({target:-1,key,...edit});
 return rows;
}
function randomFor(roll,key,tick=0){
 // Each key owns its own draw. Moving or suppressing one action cannot
 // advance the RNG for unrelated heals, potions or incoming damage.
 let n=Math.imul(roll+101,0x85ebca6b)^(tick*1237);
 for(const c of key)n=Math.imul(n^c.charCodeAt(0),16777619);
 n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);
 return ((n^(n>>>16))>>>0)/4294967296;
}
export function sampleHeal(n,row,tick=0){
 const values=spell(row.spell).amounts;
 return values[Math.floor(randomFor(n,row.key,tick)*values.length)];
}
export function potionRoll(n,id,[low,high]){
 return low+Math.floor(randomFor(n,'pot'+id)*(high-low+1));
}
export function manaDose(n,id,info=potionInfo(13444),pool=baseStats.pool){
 const amount=potionRoll(n,id,info.mana);
 return info.percent?pool*amount/100:amount;
}
// Pair by chronological use so moving a rune keeps the same draw.
export function runeRoll(n,key,[low,high],channel){
 return low+Math.floor(randomFor(n,key,channel)*(high-low+1));
}
const endOf=m=>m.raw.kill??600;
const manaName='Major Mana Potion';
const firstPickup=m=>m.assignments?m.anchors.taunt:m.anchors.sm2;
export function healerState(m,hps){
 const {pool,mp5,shift,edits,runes,recoveryHeals,autoRune,autoRecoveryHeal,armory,talents}={...baseStats,...m.ronnie};
 const automatic=!runes?.length&&!recoveryHeals?.length;
 const e=m.events[16];
 return {pool,mp5,shift,edits,hps,...(m.ronnie?.rotation?{rotation:m.ronnie.rotation}:{}),
  ...(armory||talents!=null?{fx:healerEffects(armory,talents)}:{}),
  ...(runes?.length?{runes:validateRunes(runes)}:{}),
  ...(recoveryHeals?.length?{recoveryHeals}:{}),
  ...(automatic&&autoRecoveryHeal?{autoRecoveryHeal}:{}),
  ...(automatic&&!autoRecoveryHeal&&autoRune?{autoRune:true}:{}),
  first:{offset:e.t==null||firstPickup(m)==null?null:e.t-firstPickup(m),target:e.target,
   ...(m.assignments&&firstPickup(m)==null&&e.t!=null?{at:e.t}:{})},
  pots:m.events.filter(x=>x.i===6&&x.kind==='pot'&&!x.inactive)
   .map(x=>({id:x.id,itemId:x.itemId,t:x.t,name:x.name,excluded:!!x.excluded}))};
}
export function defaultState(hps=550){
 // Keep the untouched reference in sync with Ronnie's default Dark Rune.
 return {...baseStats,hps,autoRune:true,first:{offset:-2,target:'Theythem'},pots:[
  {id:43,itemId:13456,t:-60,name:'Greater Frost Protection Potion',excluded:false},
  {id:44,itemId:13444,t:60,name:manaName,excluded:false},{id:45,itemId:13444,t:180,name:manaName,excluded:false}
 ]};
}
export function currentHeals(m,options,casts=null){
 if(!healerCache.has(m))healerCache.set(m,new Map());
 const cache=healerCache.get(m);
 const config=casts?.healing??(casts?defaultState():healerState(m,options.hps));
 const key=JSON.stringify(config);
 if(!cache.has(key)){
  const timeline=healTemplate(config.hps,config);
  const list=timeline.filter(e=>e.t>=0&&e.t<endOf(m));
  // Keep explicit edits accessible when the DPS forecast shortens the fight.
  const planned=timeline.filter(e=>e.t>=0&&(e.t<endOf(m)||config.edits[e.key]));
  cache.set(key,{config,list,planned});
 }
 return cache.get(key);
}
export function rolledHeals(m,n,options,casts=null){
 return currentHeals(m,options,casts).list.filter(e=>!e.skip).map(e=>({
  ...e,kind:familyOf[e.spell]==='renew'?'renew':familyOf[e.spell]==='prayer'?'prayer':'heal',
  amount:sampleHeal(n,e),name:spell(e.spell).name.split(' (')[0]
 }));
}

// Ranks within each family have equal cast duration. Choose only once the
// exact mana at cast start is known (including a simultaneous mana potion).
export function followsRule(row,edits){
 const edit=edits[row.key];
 return edit?.autoRank??(edit?.spell==null&&!row.key.startsWith('x'));
}
function pickRank(e,rule,config,before){
 const id=e.spell,family=familyOf[id];
 if(!family||rule.rule==='off'||!followsRule(e,config.edits))return id;
 if(rule.rule==='full')return families[family][0];
 const low=rule[family];
 if(!low||castCost(low,config.fx)>=castCost(id,config.fx))return id;
 const down=rule.rule==='short'?before+1e-7<castCost(id,config.fx):before*100<=config.pool*rule.threshold+1e-7;
 return down?low:id;
}

// Pre-plan the healer's actions on a separate clock. Costs are reserved at
// cast start. Only spells paid for here can enter the raid event stream.
export function medicalPlan(m,roll,options,casts,finalShield,players,names){
 const {config}=currentHeals(m,options,casts);
 const {fx}=config;
 const policy={...defaultRotation,...config.rotation};
 const end=endOf(m),actions=[],reserved=[];
 const first=config.first.at??(config.first.offset==null||firstPickup(m)==null?null:firstPickup(m)+config.first.offset);
 for(const [id,at,target] of [[6,finalShield,casts?.target??m.events[6].target],[16,first,config.first.target]]){
  if(at==null||at>=end)continue;
  const i=target==='Incoming tank'?(id===6?3:1):names.indexOf(target);
  actions.push({key:'s'+id,t:at,requested:at,kind:'shield',name:'Power Word: Shield',spell:shieldID,i,from:id});
  reserved.push([at,at+1.5]);
 }
 for(const pot of config.pots){
  if(pot.t==null||pot.t>=end)continue;
  const info=potionInfo(pot.itemId??(pot.name===manaName?13444:null));
  if(!info.mana)continue;
  actions.push({key:'p'+pot.id,t:pot.t,kind:'mana',name:pot.name,id:pot.id,excluded:pot.excluded,info});
 }
 function runeAction(id,t,j){
  const info=runeInfo(id),key='u'+j;
  return {key,t,kind:'rune',i:6,name:info.name,itemId:id,
   mana:runeRoll(roll.number,key,info.mana,0),health:runeRoll(roll.number,key,info.health,1)};
 }
 for(const [j,{id,at}] of (config.runes??[]).entries()){
  if(at<end)actions.push(runeAction(id,at,j));
 }
 const template=casts&&roll.template?rolledHeals(m,roll.number,options,casts):roll.events.filter(e=>e.key&&e.spell);
 // Hand-picked slots take priority over automatic filler. An automatic cast
 // may wait up to 3s. Manual collisions are shown rather than silently moved.
 const priority=e=>{
  const edit=config.edits[e.key];
  return edit&&(edit.t!=null||edit.spell!=null||edit.target!=null)?1:0;
 };
 const ordered=template.slice().sort((a,b)=>priority(b)-priority(a)||a.t-b.t||a.key.localeCompare(b.key));
 for(const e of ordered){
  const cast=castLength(e.spell,fx),busy=Math.max(1.5,cast);
  let t=e.t,clash;
  do{
   clash=reserved.find(([a,b])=>t<b&&t+busy>a);
   if(clash&&!priority(e)&&clash[1]-e.t<=3){t=clash[1];continue}
   break;
  }while(true);
  if(!clash&&t<end)reserved.push([t,t+busy]);
  const i=e.target===-1?m.tanks.tankAt(t+cast):e.target;
  actions.push({...e,t,requested:e.t,i,land:t+cast,clash:!!clash});
 }
 // Independent, instant resource uses can both fund the next cast. Credit
 // the potion first when a simultaneous rune would exceed the mana cap.
 const order={mana:0,rune:1,shield:2};
 actions.sort((a,b)=>a.t-b.t||(order[a.kind]??3)-(order[b.kind]??3));
 const out=[],records=[],locks={},alerts=[];
 let last=Math.min(0,actions[0]?.t??0),mana=config.pool,ready=-Infinity,prayerReady=-Infinity,lastRune=-Infinity;
 let autoUses=0;
 function useRune({t,key,i,kind,name,itemId,health,mana:dose}){
  const before=mana,gain=Math.min(config.pool-before,dose);
  lastRune=t;mana+=gain;
  out.push({t,kind:'hit',i,key:'rune',runeKey:key,itemId,name,amount:health});
  records.push({t,key,i,kind,name,land:t,requested:t,before,after:mana,cost:0,gain,waste:dose-gain,miss:'',itemId,health});
 }
 for(const e of actions){
  const {t,i,kind,key}=e;
  if(t>=end)break;
  mana=Math.min(config.pool,mana+(t-last)*config.mp5/5);last=t;
  if(kind==='rune'){useRune(e);continue}
  let miss='';
  if(e.clash)miss='Cast conflict';
  else if(kind==='shield'&&(t<ready||t<locks[i])){
   miss=t<ready?'Ronnie’s 4s shield cooldown':'Weakened Soul · 15s target lockout';
   alerts.push({t,i,reason:miss});
  }else if(kind==='prayer'&&fx?.prayer===false)miss='Prayer of Mending talent required';
  else if(kind==='prayer'&&t<prayerReady)miss='Prayer cooldown';
  // Evaluate only legal casts, after potions. The funded spell can now
  // follow a different downranking rule than the initial affordability check.
  if(config.autoRune&&!miss&&e.spell&&t>=0&&t-lastRune>=runeCooldown&&mana<config.pool){
   const due=castCost(pickRank(e,policy,config,mana),fx);
   if(config.pool-mana>=1200||mana+1e-7<due&&due<=config.pool)useRune(runeAction(20520,t,autoUses++));
  }
  const before=mana;
  const scheduled=e.spell;
  const chosen=pickRank(e,policy,config,before);
  if(chosen!==scheduled){
   e.spell=chosen;
   e.amount=sampleHeal(roll.number,e);
  }
  const cost=e.spell?castCost(e.spell,fx):0;
  let gain=0,waste=0;
  if(kind==='mana'){
   if(e.excluded)miss='Potion unavailable';
   else{
    const dose=manaDose(roll.number,e.id,e.info,config.pool);
    gain=Math.min(config.pool-mana,dose);mana+=gain;waste=dose-gain;
   }
  }else if(!miss&&mana+1e-7<cost)miss='OOM';
  else if(!miss){
   mana=Math.max(0,mana-cost);
   // An instant cast funded at this instant still needs Ronnie to
   // survive his own rune hit. Renew already applies after hits.
   if(t===lastRune&&(kind==='shield'||kind==='prayer'))e.afterRune=true;
   if(kind==='shield'){
    ready=t+(fx?.soul?1.5:4);locks[i]=t+15;
    if(fx)e.absorb=adjustedShield(options.absorb,fx);
    if(!players[i])alerts.push({t,i,reason:'Shield target unavailable'});
    else out.push(e);
   }else if(kind==='renew'){
    out.push(e);
    for(let j=1;j<=5;j++)out.push({t:t+j*3,kind:'tick',key,i,name:'Renew',amount:healAmount(e.spell,sampleHeal(roll.number,e,j),fx)});
   }else if(kind==='prayer'){
    e.amount=healAmount(e.spell,e.amount,fx);
    prayerReady=t+10;out.push(e);
   }else if(e.land<end)out.push({...e,t:e.land,amount:healAmount(e.spell,e.amount,fx)});
  }
  records.push({t,key,i,kind,name:e.name,spell:e.spell,land:e.land??t,requested:e.requested??t,scheduled,
   before,after:mana,cost,gain,waste,miss});
 }
 return {events:out,records,alerts,config};
}
export function manaResult(medical,stop,detail,death=null){
 const {pool,mp5}=medical.config;
 const until=Math.min(stop,death?.t??stop);
 let records=medical.records.filter(e=>e.t<=until);
 if(death&&(medical.config.runes?.length||medical.config.autoRune)){
  // Incoming hits precede the rune at equal timestamps. A lethal rune
  // counts as used, but no subsequent cast can spend its mana.
  const index=records.findIndex(e=>e.t===death.t&&e.kind==='rune');
  if(index>=0)records=records.slice(0,index+(death.i===6&&records[index].name===death.name?1:0));
 }
 let downranks=0,discount=0;
 let runeGained=0,runeWasted=0,runeHealth=0;
 let spent=0,gained=0,wasted=0,missed=0,oom=null,recovered=null,last=Math.min(0,records[0]?.t??0),mana=pool;
 const points=[[last,pool]];
 for(const e of records){
  if(!e.miss)spent+=e.cost;
  if(!e.miss&&e.scheduled&&e.cost<castCost(e.scheduled,medical.config.fx)){
   downranks++;
   discount+=castCost(e.scheduled,medical.config.fx)-e.cost;
  }
  if(e.miss==='OOM'){missed++;oom??=e}
  if(oom&&!e.miss&&e.cost>0&&recovered==null)recovered=e.t;
  if(e.kind==='rune'){
   runeGained+=e.gain;runeWasted+=e.waste;runeHealth+=e.health;
  }else{gained+=e.gain;wasted+=e.waste}
  if(detail){
   const capped=mp5>0?last+(pool-mana)*5/mp5:Infinity;
   if(capped>last&&capped<e.t)points.push([capped,pool]);
   points.push([e.t,e.before],[e.t,e.after]);
  }
  last=e.t;mana=e.after;
 }
 const left=Math.min(pool,mana+Math.max(0,until-last)*mp5/5);
 if(detail){
  const capped=mp5>0?last+(pool-mana)*5/mp5:Infinity;
  if(capped>last&&capped<until)points.push([capped,pool]);
  points.push([until,left]);
 }
 return {pool,mp5,downranks,discount,spent,gained,wasted,runeGained,runeWasted,runeHealth,
  missed,oom,recovered,left,points,records:detail?records:[]};
}
