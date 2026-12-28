// Survival is a conditional replay of sampled pressure. Keep the random draws
// upstream of every player decision so both plans see exactly the same pull.
import {rolledHeals,medicalPlan,manaResult,healerState,defaultState,potionRoll,runeRoll} from './ronnie.js?v=27';
import {recoveryInfo,runeInfo,runeCooldown} from './studio-runes.js?v=22';
import {potionInfo} from './potion-info.js?v=15';
import {exposure} from './cold-comparison.js?v=28';
import {coldData} from './cold-data.js?v=20';
import {coldReplay} from './bitter-cold.js?v=20';
import {sample} from './survival-data.js';
import {swingStats,swingDamage} from './stone-armor.js?v=15';
import {recent} from './squalls.js?v=19';
import {P,potions,defs} from './studio-events.js?v=32';

import {raidPressure} from './raid-pressure.js?v=32';
import {raidStormHits,squallHealth} from './squall-screen.js?v=32';
import {damageFactor,canWall,futureTank,roleHp,changeSets} from './combat-damage.js?v=19';
import {checkpoints,healthSummary} from './raid-health.js';
export const raidSlots=P.map((p,i)=>i);
export const tankSlots=[0,1,3];
export const trials=100;
const amounts=sample.shields.slice().sort((a,b)=>a-b);
const median=Math.round((amounts[Math.floor((amounts.length-1)/2)]+amounts[Math.floor(amounts.length/2)])/2);
export const defaults={hps:550,absorb:median,scale:100};
export const settings={
 hps:['Healing tempo (nominal HPS)',0,2500,25],
 absorb:['Power Word: Shield',0,4000,1],
 scale:['Incoming damage (%)',25,250,5]
};
export const defaultCasts={wall:-12,shield:-2,target:'Incoming tank'};
const phases=sample.pulls.flatMap(({index,phases})=>phases.map((p,i)=>({...p,index,phase:i})));
const openers=phases.filter(p=>p.phase===0);
const returns=phases.filter(p=>p.phase!==0);
const storms=phases.filter(p=>p.ticks.length);

const endOf=m=>m.raw.kill??600;
function generator(n){
 let s=Math.imul(n+7,2654435761)>>>0;
 return ()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return (s>>>0)/4294967296};
}
export function holdPlan(m,options=defaults){
 const healing=healerState(m,options.hps);
 const edited=JSON.stringify(healing)!==JSON.stringify(defaultState());
 return {...(edited?{healing:structuredClone(healing)}:{}),
  ...(m.assignments?{openerAt:m.events[0].t,wallAt:m.danger==null?m.events[1].t:null,shieldAt:m.swap==null?m.events[6].t:null}:{}),
  wall:m.events[1].t==null||m.danger==null?null:m.events[1].t-m.danger,
  shield:m.events[6].t==null||m.swap==null?null:m.events[6].t-m.swap,target:m.events[6].target};
}
export function tankHealth(results){
 // Standard Team Player, 17 static gear slots, full party buffs. This is
 // the actual computeStats result for the saved reference, prior to sim.
 const reference={0:10059,1:8049,3:7576};
 return Object.fromEntries(tankSlots.map(i=>[i,results?.[i]?.maxHp||reference[i]]));
}
export function raidHealth(results){
 const hp=Object.assign(squallHealth(results),tankHealth(results));
 // Before computeStats is available, reuse the same geared reference
 // for every attacker. Only Ronnie has no attacking WoWSims profile.
 for(const [i,base] of [[2,6744],[4,6290],[5,4937]])if(!results?.[i]?.maxHp)hp[i]=base;
 return hp;
}
const referenceHp=raidHealth([]);
const nonTanks=raidSlots.filter(i=>!tankSlots.includes(i));
// Preserve the original draw for each default Frost slot, even when a
// different tank's pre-pot is deleted. Extra slots get independent draws.
const frostSlots=defs.flatMap((e,id)=>e.kind==='pot'&&e.name===potions[0]&&tankSlots.includes(e.i)?[id]:[]);
export function tankDose(e,number){
 const info=potionInfo(e.itemId??(e.name===potions[0]?13456:null));
 const {id,t,i,name}=e;
 if(info.armor)return {t,kind:'armor',i,name,duration:info.duration,amount:info.armor};
 if(info.frost){
  const [low,high]=info.frost,index=frostSlots.indexOf(id);
  let amount;
  if(index<0)amount=potionRoll(number,'frost'+id,info.frost);
  else{
   const draw=generator(number+137);
   for(let j=0;j<index;j++)draw();
   amount=low+Math.floor(draw()*(high-low+1));
  }
  return {t,kind:'frost',i,name,duration:info.duration,amount};
 }
 if(info.health)return {t,kind:'potion',i,name,percent:info.percent,amount:potionRoll(number,id,info.health)};
 return null;
}
export function buildRoll(m,number,options=defaults,local=null){
 const rand=generator(number),pick=arr=>arr[Math.floor(rand()*arr.length)];
 const other=generator(number+1090);
 const events=[],sources=[],end=endOf(m),melee=new Map();
 const push=(t,kind,data)=>{if(t<end)events.push({t,kind,...data})};
 const scale=amount=>Math.round(amount*options.scale/100);
 const gains=Object.fromEntries(tankSlots.map(i=>[i,[]])),spells=[];
 const hit=(t,i,key,value,stats,source)=>{
  const pool=local?.[key];
  const base=pool?.length&&value>0?pool[Math.floor(other()*pool.length)]:value;
  if(t>=end)return;
  const e={t,kind:'hit',i,key,amount:scale(base)};
  events.push(e);
  if(key==='slam'||key==='blizzard')
   spells.push({hit:e,source:pool?.length?null:source,base,scale:options.scale});
  // Keep the source amount intact. Reuse all three counterfactuals for
  // this exact swing across the reference and candidate potion schedules.
  // Imported hit pools lack target armor and aura history. Treat them as
  // already mitigated, without making a second Stoneshield adjustment.
  if(key==='melee'&&value>0)melee.set(e,pool?.length?null:{
   0:scale(swingDamage(value,0,stats)),
   1000:scale(swingDamage(value,1000,stats)),
   2000:scale(swingDamage(value,2000,stats))
  });
 };
 // Block bootstrap. Preserve clustered damage, spell order, partial resists
 // and avoided swings. Scale the block's time axis to the planning clock.
 let start=0;
 const windows=m.tanks.windows.slice();
 // The planner stops adding Squalls at 600s. Include the melee tail up to
 // that horizon even if there is no subsequent Squall in the projection.
 if(windows.at(-1).end<end){
  const at=windows.at(-1).at+m.raw.raid.interval;
  windows.push({at,end:at+m.raw.raid.length});
 }
 for(const [j,w] of windows.entries()){
  if(start>=end)break;
  const block=pick(j?returns:openers);
  const storm=block.ticks.length?block:pick(storms);
  sources.push({start,at:w.at,index:block.index,phase:block.phase,storm:storm.index});
  const cold=coldData[block.index][block.phase];
  for(const [k,[time,slam,amount]] of block.hits.entries()){
   const t=start+time*(w.at-start)/block.length,i=m.tanks.tankAt(t);
   const source=cold.hits[k];
   if(!slam&&source!=null){
    const at=start+(time+source)*(w.at-start)/block.length;
    if(at<end)gains[i].push(at);
   }
   hit(t,i,slam?'slam':'melee',amount,swingStats[block.index][block.phase][k],source);
  }
  for(const i of tankSlots){
   const seq=pick(storm.ticks);
   const stacks=coldData[storm.index][storm.phase].ticks[storm.ticks.indexOf(seq)];
   for(const [k,[time,amount]] of seq.entries())
    hit(w.at+time*(w.end-w.at)/storm.storm,i,'blizzard',amount,null,stacks[k]);
  }
  start=w.end;
 }
 // The extra role draws never advance the original tank roll.
 for(const i of nonTanks){
  events.push(...raidStormHits(m,i,number,options.scale,local));
  if(options.hazards)events.push(...raidPressure(m,i,number,options.scale));
 }
 events.push(...rolledHeals(m,number,options));
 for(const e of m.events){
  if(e.kind!=='pot'||e.inactive||e.excluded||e.t==null||e.t>=end||e.i===6)continue;
  const dose=tankDose(e,number);
  if(dose)events.push(dose);
 }
 const ve=m.events[5].t;
 if(ve!=null&&ve<end){
  // Ronnie has no attack job. Use the complete raid assignment.
  const groups=m.groups??P.map((p,i)=>m.jobs?.find(j=>j.slot===i)?.group??p.g);
  for(let t=Math.max(0,Math.floor(ve))+1;t<end;t++){
   const rows=m.raw.rows;
   const damage=(rows[t]?.[5]??0)-(rows[t-1]?.[5]??0);
   if(damage<=0)continue;
   for(const i of raidSlots)if(groups[i]===groups[5]){
    const amount=Math.round(damage*(i===5 ? .2 : .1));
    if(amount>0)push(t,'ve',{i,amount,name:'Vampiric Embrace'});
   }
  }
 }
 return {events,sources,number,template:true,melee,cold:coldReplay(gains,spells)};
}

const order={gear:-1,wall:0,frost:1,armor:1,shield:2,potion:2,recovery:2.5,renew:6,prayer:2,hit:3,heal:4,tick:5,ve:7};
// Instant spells paid for after a simultaneous rune cannot resolve before
// its self-damage. Boss hits precede the rune through stable event sorting.
const priority=e=>e.afterRune?3.5:order[e.kind];
export const eventOrder=(a,b)=>a.t-b.t||priority(a)-priority(b);
const targets=Object.fromEntries(raidSlots.map(i=>[i,true]));
function recoveryEvent(number,i,j,item,t){
 return {t,kind:'recovery',i,itemId:item.id,name:item.name,
  amount:runeRoll(number,'recovery'+i+'-'+j,item.heal,2)};
}
// Timing and mana decisions precede incoming damage. For comparisons of
// tank doses, prepare these events once and run the same health replay.
export function prepareRoll(m,roll,options=defaults,casts=null){
 const end=endOf(m),events=roll.events.filter(e=>!e.spell);
 const wall=casts?(casts.wallAt??(m.danger==null||casts.wall==null?null:m.danger+casts.wall)):m.events[1].t;
 const shield=casts?(casts.shieldAt??(m.swap==null||casts.shield==null?null:m.swap+casts.shield)):m.events[6].t;
 const opener=casts&&m.assignments?(Object.hasOwn(casts,'openerAt')?casts.openerAt:defs[0].off):m.events[0].t;
 const medical=medicalPlan(m,roll,options,casts,shield,targets,P.map(p=>p.name));
 if(m.assignments)changeSets(m,events,end);
 for(const [i,t] of [[0,opener],[1,wall]]){
  if(t==null||t>=end)continue;
  if(canWall(m,i,t))events.push({t,kind:'wall',i});
  else medical.alerts.push({t,i,reason:P[i].name+' skipped Shield Wall · No shield equipped'});
 }
 // A recovery item is independent of potions. At equal timestamps the
 // potion heals first, then the recovery item, then incoming damage lands.
 // Keep Ronnie's entire recovery schedule with his pinned healing plan.
 for(const i of raidSlots){
  const uses=i===6?medical.config.recoveryHeals:m.recoveryHeals?.[i];
  if(!uses?.length)continue;
  for(const [j,{id,at}] of uses.entries()){
   if(at>=end)continue;
   events.push(recoveryEvent(roll.number,i,j,recoveryInfo(id),at));
  }
 }
 // Attacker mana is handled by WoWSims. Replay only the cost of requested
 // uses, before Ronnie's same-time rune and independently of boss scaling.
 for(const {i,id,at,runeKey} of m.attackerRunes??[]){
  if(at>=end)continue;
  const info=runeInfo(id);
  events.push({t:at,kind:'hit',i,key:'rune',runeKey,itemId:id,name:info.name,
   amount:runeRoll(roll.number,runeKey,info.health,1)});
 }
 // Ronnie's mana and health doses must use the same timeline, including
 // for a pinned reference or a replacement potion sequence.
 if(roll.template)for(const pot of medical.config.pots){
  if(pot.excluded||pot.t==null||pot.t>=end)continue;
  const dose=tankDose({...pot,i:6},roll.number);
  if(dose)events.push(dose);
 }
 const shieldCasts=medical.events.filter(e=>e.kind==='shield').map(e=>e.t);
 // Untagged external heal events are already landed. Keep them outside
 // Ronnie's spending and shift them out of successful shield globals.
 for(let j=0;j<events.length;j++){
  const e=events[j];
  if(e.kind!=='heal')continue;
  const at=shieldCasts.find(t=>e.t>=t&&e.t<t+1.5);
  if(at!=null)events[j]={...e,t:at+1.5};
 }
 events.push(...medical.events);
 events.sort(eventOrder);
 const factors=m.assignments?Object.fromEntries(tankSlots.map(i=>[i,damageFactor(m,i)])):null;
 return {events,medical,wall,shield,factors,opener};
}

export function applyPlan(m,roll,maxHp,options=defaults,casts=null,detail=true,prepared=null,watch=null,damageLog=null){
 const end=endOf(m),players={},log=[],autoHeals=[];
 const {events,medical,wall,shield,factors,opener:openerAt}=prepared??prepareRoll(m,roll,options,casts);
 const {alerts}=medical;
 if(maxHp[6]==null)maxHp={...referenceHp,...maxHp};
 const opener=m.assignments?m.tanks.tankAt(0):null;
 for(const i of raidSlots){
  const itemId=i===6?medical.config.autoRecoveryHeal:m.autoRecoveryHeals?.[i];
  const item=itemId&&recoveryInfo(itemId);
  if(item?.heal)autoHeals[i]={item,ready:0,uses:0};
  const initial=roleHp(m,i,i===opener,maxHp[i]);
  players[i]={hp:initial,min:initial,max:initial,wallSaved:0,shieldSaved:0,
  ...(m.assignments?{taken:0,peak:initial,dpsHp:maxHp[i],maxima:detail?[[0,initial]]:null}:{}),
  armor:0,armorSaved:0,armorUntil:-Infinity,armorUnknown:false,
  frostSaved:0,support:0,wallUntil:-Infinity,shieldUntil:-Infinity,frostUntil:-Infinity,
  ronnie:0,ve:0,potion:0,recovery:0,recoveryWasted:0,window:null,squalls:[],
  shield:0,frost:0,points:detail?[[0,initial]]:null,death:null};
 }
 const advance=checkpoints(players,watch==null?raidSlots:[watch],m.tanks.windows,end);
 let edge=advance(-Infinity);
 let wipe=null,ronnieSaved=0,firstBongHit=null,effective=0,overheal=0,prayer=null;
 // Resolve triggered items through the ordinary recovery path without
 // changing the prepared events shared by other potion comparisons.
 let triggered=null;
 for(let n=0;n<events.length||triggered;){
  const e=triggered??events[n++];
  triggered=null;
  const {t,kind}=e;
  if(t>=end)break;
  if(t>=edge)edge=advance(t);
  if(kind==='ve'&&players[5].death)continue;
  // Already-applied Renew, Prayer and shields survive the priest. New
  // casts and unfinished direct heals cannot land after his death.
  if(players[6].death&&e.spell)continue;
  let i=e.i;
  if(kind==='heal'&&i==null){
   const current=m.tanks.tankAt(t);
   i=current;
   if(players[current].hp===players[current].max){
    const needs=tankSlots.filter(s=>s!==current&&players[s].hp>0&&players[s].hp<players[s].max&&futureTank(m,s,t,end));
    if(!needs.length)continue;
    i=needs.sort((a,b)=>players[a].hp/players[a].max-players[b].hp/players[b].max)[0];
   }
  }
  const p=players[i];if(p.death)continue;
  const melee=kind==='hit'&&e.key==='melee',swing=melee?roll.melee?.get(e):undefined;
  const factor=melee?factors?.[i]??1:1;
  const cold=kind==='hit'&&roll.cold?.hits.get(e);
  const base=e.percent?Math.round(p.max*e.amount/100):swing?.[0]??cold?.amount??e.amount;
  const amount=factor===1?base:Math.round(base*factor);
  let name=e.name,before=p.hp,wallStop=0,absorb=0,frostStop=0,armorStop=0;
  if(kind==='gear'){
   // Swapping sets preserves missing HP. An equipment change alone never
   // kills, heals a wound, credits the healer or counts as incoming damage.
   const next=roleHp(m,i,e.tank,maxHp[i]);
   p.hp=Math.max(1,p.hp+next-p.max);
   p.max=next;p.peak=Math.max(p.peak,next);
   if(detail)p.maxima.push([t,next]);
   p.min=Math.min(p.min,p.hp);
   if(p.window)p.window.low=Math.min(p.window.low,p.hp);
  }else if(kind==='renew'){
   p.renew=e.key;name='Renew applied';
  }else if(kind==='prayer'){
   prayer=e;
  }else if(kind==='tick'&&e.key!==p.renew)continue;
  else if(kind==='wall'){
   p.wallUntil=t+12;name='Shield Wall';
  }else if(kind==='shield'){
   p.shieldUntil=t+30;p.shield=e.absorb??options.absorb;p.from=e.from;name='Power Word: Shield';
  }else if(kind==='frost'){
   p.frostUntil=t+(e.duration??120);p.frost=e.amount;name=e.name??'Frost Protection';
  }else if(kind==='armor'){
   p.armorUntil=t+e.duration;p.armor=e.amount;name=e.name??'Stoneshield';
  }else if(kind==='hit'){
   name=e.name??({melee:'Melee',slam:'Rime Slam',blizzard:'Blizzard',rune:'Rune'})[e.key];
   if(e.key==='melee'&&t<p.armorUntil&&amount>0){
    if(swing===null)p.armorUnknown=true;
    else armorStop=amount-Math.round(factor*(swing?.[p.armor]??swingDamage(base,p.armor)));
    p.armorSaved+=armorStop;
   }
   let left=amount-armorStop;
   if(t<p.wallUntil)wallStop=Math.round(left*.6);
   left-=wallStop;
   if((e.key==='blizzard'||e.key==='slam'||e.frost)&&t<p.frostUntil){
    frostStop=Math.min(left,p.frost);p.frost-=frostStop;left-=frostStop;
   }
   if(t<p.shieldUntil){
    absorb=Math.min(left,p.shield);p.shield-=absorb;left-=absorb;
    if(p.from===6)ronnieSaved+=absorb;
   }
   p.wallSaved+=wallStop;p.shieldSaved+=absorb;p.frostSaved+=frostStop;
   p.hp=Math.max(0,p.hp-left);p.min=Math.min(p.min,p.hp);
   if(m.assignments)p.taken+=before-p.hp;
   if(damageLog?.[i]&&before!==p.hp)damageLog[i].push([t,before-p.hp]);
   if(p.window){
    const w=p.window;
    w.low=Math.min(w.low,p.hp);w.shield+=absorb;w.damage+=before-p.hp;
    if(e.key==='blizzard')w.frost+=frostStop;
    if(!p.hp)w.death=true;
   }
   if(i===3&&e.key!=='blizzard'&&e.key!=='rune'&&left+absorb+frostStop>0&&firstBongHit==null)firstBongHit={name,t,left,absorb};
   if(!p.hp){
    p.death={t,i,name,before,loss:left,overkill:left-before};
    // Failure means loss of the current or a still-required future tank.
    // A retired tank dying is shown, but never ends the encounter.
    if(i===m.tanks.tankAt(t)||futureTank(m,i,t,end))wipe=p.death;
   }
  }else{
   p.hp=Math.min(p.max,p.hp+amount);p.support+=p.hp-before;
   const gain=p.hp-before;
   if(kind==='ve'){p.ve+=gain;if(p.window)p.window.ve+=gain}
   else if(kind==='potion'){p.potion+=gain;if(p.window)p.window.potion+=gain}
   else if(kind==='recovery'){
    p.recovery+=gain;p.recoveryWasted+=amount-gain;
    if(p.window)p.window.recovery=(p.window.recovery??0)+gain;
   }
   else if(e.key){
    effective+=gain;overheal+=amount-gain;
    p.ronnie+=gain;if(p.window)p.window.ronnie+=gain;
   }
  }
  if(detail){
   if(before!==p.hp)p.points.push([t,p.hp]);
   log.push({t,kind,i,name,before,after:p.hp,delta:p.hp-before,wallStop,frostStop,absorb,armorStop,
    ...(cold?{cold}:{}),
    ...(e.key==='rune'?{runeKey:e.runeKey,itemId:e.itemId}:{}),
    ...(kind==='recovery'?{itemId:e.itemId}:{}),
    ...(e.auto?{auto:true}:{}),
    raw:amount,key:e.key,absorbKey:absorb?'s'+p.from:null,remaining:t<p.shieldUntil?p.shield:0});
  }
  if(wipe)break;
  const damaged=kind==='hit'&&p.hp>0&&p.hp<before;
  // Count only the first proc. No raid bounce targets are modeled.
  if(damaged&&prayer?.i===i&&t<prayer.t+30){
   const was=p.hp,gain=Math.min(prayer.amount,p.max-was);
   p.hp+=gain;p.support+=gain;p.ronnie+=gain;
   if(p.window)p.window.ronnie+=gain;
   effective+=gain;overheal+=prayer.amount-gain;
   if(detail){
    p.points.push([t,p.hp]);
    log.push({t,i,kind:'proc',key:prayer.key,name:'Prayer of Mending',before:was,after:p.hp,delta:gain,raw:prayer.amount});
   }
   prayer=null;
  }
  // React to surviving real damage, after any immediate Prayer proc.
  // Tubers can be reused. A unique Healthstone is spent for this pull.
  const auto=autoHeals[i];
  if(damaged&&auto&&t>=auto.ready&&p.hp*2<=p.max){
   triggered=recoveryEvent(roll.number,i,auto.uses++,auto.item,t);
   triggered.auto=true;
   auto.ready=auto.item.id===11951?t+runeCooldown:Infinity;
  }
 }
 const stop=wipe?.t??end;
 advance(stop);
 for(const p of Object.values(players)){
  if(p.window){p.window.exit=p.hp;p.window.clipped=true;p.window=null}
  if(detail)p.points.push([p.death?.t??stop,p.hp]);
 }
 const healerDeath=players[6].death,until=healerDeath?.t??stop;
 const mana={...manaResult(medical,until,detail,healerDeath??wipe),death:healerDeath,effective,overheal};
 const stacks=detail&&roll.cold?Object.fromEntries(tankSlots.map(i=>
  [i,roll.cold.gains[i].filter(t=>t<(players[i].death?.t??wipe?.t??end))])):null;
 return {mana,healerDeath,players,stop,...(stacks?{stacks}:{}),wipe,log,alerts:alerts.filter(e=>e.t<=until),wall,shield,ronnieSaved,firstBongHit,sources:roll.sources,number:roll.number,...(m.assignments?{openerAt}:{})};
}

// Record damage only for the tank comparison. The potion search reuses
// applyPlan thousands of times without allocating these extra histories.
function trackPull(m,roll,maxHp,options,detail,batch){
 const losses={0:[],1:[],3:[]};
 const result=applyPlan(m,roll,maxHp,options,null,detail,null,null,losses);
 batch.rolls.push(exposure(m,roll,losses,result));
 return result;
}
export function exposureBatch(m,maxHp,options=defaults,local=null){
 const batch={end:endOf(m),rolls:[]};
 for(let n=1;n<=trials;n++)trackPull(m,buildRoll(m,n,options,local),maxHp,options,false,batch);
 return batch;
}
export function evaluate(m,maxHp,options=defaults,pinned=defaultCasts,number=1,local=null){
 const outcomes=[],runs=[],batch={end:endOf(m),rolls:[]};
 let selected,reference;
 for(let n=1;n<=trials;n++){
  const roll=buildRoll(m,n,options,local);
  const a=m.assignments?trackPull(m,roll,maxHp,options,n===number,batch):applyPlan(m,roll,maxHp,options,null,n===number);
  if(!m.assignments)batch.rolls.push({gains:roll.cold.gains});
  const b=applyPlan(m,roll,maxHp,options,pinned,n===number);
  runs.push(a);
  if(n===number){selected=a;reference=b}
  outcomes.push({wipe:a.wipe,baseline:b.wipe,oom:a.mana.oom?.t??null,baseOom:b.mana.oom?.t??null});
 }
 const losses=outcomes.filter(x=>x.wipe).length;
 const baselineLosses=outcomes.filter(x=>x.baseline).length;
 const health=raidSlots.map(i=>healthSummary(runs,i,m.tanks.windows,endOf(m)));
 const taken=m.assignments?raidSlots.map(i=>runs.reduce((sum,r)=>sum+r.players[i].taken,0)/runs.length):null;
 return {outcomes,losses,baselineLosses,selected,reference,number,health,batch,...(taken?{taken}:{})};
}
export function sourceLabel(index){
 const fight=recent[index];
 return {code:fight.code,id:fight.fight};
}
