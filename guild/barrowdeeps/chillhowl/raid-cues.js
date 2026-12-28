import {pickupAt} from './tank-plan.js?v=19';
// Assignments use roster indices. Only the kit and original script use job slots.
import {potionPlan,potionIds} from './slots.js?v=pull5';
import {qtyIds,spellKey} from './encounter.js?v=3';
const max=600;
const slotIndex=(p,s)=>p.members.findIndex(m=>m.slot===s);
const range=(n,lo=0,hi=max)=>Number.isInteger(n)&&n>=lo&&n<=hi;
const isWarrior=m=>m&&(m.slot>=0&&m.slot<3||m.slot===-1&&/\bwarrior\b/i.test(m.role));
const isPaladin=m=>m&&(m.slot===3||m.slot===-1&&/\bpaladin\b/i.test(m.role));
export function defaultRaid(plan){
 const opener=slotIndex(plan,0);
 const auto20=plan.c.strategy==='wall20'&&[0,1,3].every(slot=>slotIndex(plan,slot)>=0);
 const phases=(auto20?[0,1,1,3]:[0,1,0,3]).map((slot,j)=>{
  const at=plan.c.first+j*51;
  return {at,end:at+11,tank:slotIndex(plan,slot),lag:0};
 });
 const potions=plan.members.map(({slot})=>{
  if(slot<0)return [];
  const remaining=plan.script.kits[slot].slice();
  return potionPlan(slot).flatMap(([at,id])=>{
   const index=qtyIds.indexOf(id);
   // Beast Slaying is a pre-pull item outside the five active kit quantities.
   if(index>=0&&remaining[index]--<=0)return [];
   return [{at:id===13442?'burn':at,id}];
  });
 });
 return {start:'',interval:51,length:11,opener,secure:3,phases,potions,...(auto20?{auto20:true}:{})};
}
export function checkRaid(raid,plan){
 const actor=i=>range(i,-1,plan.members.length-1);
 if(!raid||typeof raid.start!=='string'||raid.start!==''&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(raid.start))
  throw Error('Use a local pull time in HH:MM or leave it blank.');
 const {start,interval,length,secure,opener}=raid;
 if(!range(interval,2)||!range(length,1,interval-1))
  throw Error('Squall length must be positive and shorter than the repeat interval, up to 600 seconds.');
 if(!actor(opener)||!range(secure,0,60))throw Error('Check the opening tank and allow 0–60 seconds for threat.');
 if(!Array.isArray(raid.phases)||raid.phases.length>300)throw Error('Check the Squall list.');
 const phases=raid.phases.map((q,j)=>{
  if(!q||!range(q.at,1)||!range(q.end,q.at+1)||!range(q.lag,0,max-q.end)||!actor(q.tank))
   throw Error('Check Squall '+(j+1)+'. Choose a tank or leave it open, and place Smash and the pickup after Squall within 600 seconds.');
  const {at,end,lag,tank}=q;
  if(end+lag>=(j+1<raid.phases.length?raid.phases[j+1]?.at:at+interval))
   throw Error('Squall '+(j+1)+' must finish its tank pickup before the next Squall. Check the repeat interval too.');
  return {at,end,tank,lag};
 });
 if(!Array.isArray(raid.potions)||raid.potions.length!==plan.members.length)throw Error('Provide one potion schedule per player.');
 const potions=raid.potions.map((list,i)=>{
  const who=plan.members[i].name;
  if(!Array.isArray(list)||list.length>12)throw Error('Check the potion list for '+who+'.');
  const uses=list.map(use=>{
   if(!use||!potionIds.includes(use.id)||!(use.at==='burn'?use.id===13442:range(use.at,-max)))
    throw Error('Check '+who+'’s potion and time. Only Mighty Rage can follow the burn.');
   return {at:use.at,id:use.id};
  }).sort((a,b)=>(a.at==='burn'?Infinity:a.at)-(b.at==='burn'?Infinity:b.at));
  for(let j=1;j<uses.length;j++){
   if(uses[j-1].at==='burn'||uses[j].at!=='burn'&&uses[j].at-uses[j-1].at<120)
    throw Error(who+' needs 120 seconds between potions, including pre-pots, and can have only one burn potion.');
  }
  return uses;
 });
 const auto20=raid.auto20===true&&phases.length===4&&opener>=0&&opener===slotIndex(plan,0)&&
  phases.every((q,j)=>q.lag===0&&q.tank>=0&&q.tank===slotIndex(plan,[0,1,1,3][j]));
 return {start,interval,length,secure,opener,phases,potions,...(auto20?{auto20:true}:{})};
}
export function raidWindows(raid){
 const all=raid.phases.slice(),last=all.at(-1);
 if(last&&range(raid.interval,2))for(let at=last.at+raid.interval;at<=max;at+=raid.interval)
  all.push({at,end:at+raid.length,tank:last.tank,lag:0});
 return all;
}
// Leave the editable phase template untouched. Recompute pickup from this
// forecast's first 20% crossing, including late kills after extra Squalls.
export function resolveTwenty(source,twenty){
 if(!source.auto20)return source;
 const windows=raidWindows(source),at=pickupAt(windows,twenty,source.secure);
 const ot=source.phases[1].tank,pal=source.phases[3].tank;
 const phases=[];
 for(const [j,w] of windows.entries()){
  if(j>=source.phases.length&&(at==null||phases.at(-1).tank===pal))break;
  const active=at!=null&&at<(windows[j+1]?.at??Infinity);
  phases.push({...w,tank:j===0?source.opener:active?pal:ot,lag:active?Math.max(0,at-w.end):0});
 }
 return {...source,phases,pickup20:at};
}
export function raidPhase(raid,t){
 const manual=Array.isArray(raid.taunts);
 let tank=manual?raid.taunts.findLast(a=>a.at<=t)?.i??raid.opener:raid.opener,smash=0,returned=false;
 for(const q of raidWindows(raid)){
  if(t<q.at)break;
  if(t<q.end)return {out:true,returned:false,tank,smash};
  returned=t<q.end+6;
  if(!manual&&t>=q.end+q.lag)tank=q.tank;
  smash++;
 }
 return {out:false,returned,tank,smash};
}
// An available cooldown may fall inside a run-out. Never spend a
// movement-sensitive burst item until Smash and any delayed pickup.
export function meleeReady(raid,t){
 for(const q of raidWindows(raid)){
  if(t<q.at)break;
  t=Math.max(t,q.end+(raid.auto20?0:q.lag));
 }
 return t;
}
const potionInfo={
 250955:['Potion of Beast Slaying',20,false],
 13456:['Greater Frost Protection Potion',25,false],
 13444:['Major Mana Potion',45,true],
 13442:['Mighty Rage Potion',24,true]
};
export function raidActions(plan,model){
 const {members,script,c}=plan,raid=model.raid??plan.raid??defaultRaid(plan);
 const windows=raidWindows(raid),finish=Math.min(max,model.kill??max),marks=[];
 const burnTank=model.execute==null?-1:raidPhase(raid,model.execute).tank;
 const add=(i,t,name,kind='open',window=8,conditional=false)=>{
  if(t!=null&&t>=0&&t<finish&&(i===-1||members[i]))marks.push({i,t,name,kind,window,conditional,k:spellKey(name)});
 };
 const job=(slot,...args)=>{
  const i=slotIndex(plan,slot);if(i>=0)add(i,...args);
 };
 let prev=raid.opener,lastChange=0;
 const returns=[];
 for(const q of windows){
  add(-1,q.at,'Frigid Squall','boss',22);
  add(-1,q.end,'Furious Smash','boss',22);
  job(3,q.at,'Frost Resistance Aura','buff',12,true);
  job(3,q.end,'Devotion Aura','buff',12,true);
  const changed=q.tank!==prev&&q.tank>=0;
  const pickup=q.end+(changed?q.lag:0);
  returns.push(raid.auto20?q.end:pickup);
  if(changed){
   lastChange=pickup;
   if(isPaladin(members[q.tank])){
    add(q.tank,raid.auto20?Math.max(q.at,pickup-12):q.at,'Seal of Fury','swap',14,true);
    add(q.tank,pickup,'Judgement','swap',15);
   }else add(q.tank,pickup,'Taunt','swap',15);
  }
  prev=q.tank;
 }
 for(const w of model.defense?.walls??[])add(w.i,w.at,'Shield Wall','buff',10,true);
 const opener=raid.opener;
 const clone=members[opener]?.slot===0&&script.deceit,pickup=clone?script.pickup:3;
 for(const [i,m] of members.entries()){
  if(!isWarrior(m))continue;
  add(i,0,'Charge','open',4,i!==opener);
  add(i,i===opener?2:1,'Bloodrage');
  if(i!==opener)for(let j=0;j<(m.slot===2?3:2);j++)add(i,1+1.5*j,'Sunder Armor','open',5,true);
 }
 if(clone){
  add(opener,1,'Deceit');add(opener,pickup,'Taunt','swap',8,true);
  job(5,pickup,'Fade','open',9,true);
 }
 if(members[opener]?.slot===0){
  add(opener,2,'Berserking');add(opener,pickup,'Shield Slam');add(opener,pickup+2,'Sunder Armor','open',6,true);
 }else if(isPaladin(members[opener]))add(opener,0,'Judgement','swap',15);
 job(5,clone?3:c.go,'Mind Blast','open',10,true);

 // Never renew in a movement window or before a delayed tank pickup.
 const handoff=raid.auto20?raid.pickup20??0:lastChange?model.handoff??lastChange:0;
 const reserve=handoff?handoff+raid.secure:model.execute;
 const earlySwap=handoff>0&&raid.phases.some(q=>q.at>handoff);
 const lastReturn=raid.phases.at(-1)?.end??0;
 const spans=[0,...returns].map((start,i)=>({
  start:start===handoff&&handoff?start+raid.secure:start,
  end:Math.min(windows[i]?.at??max,finish)
 })).filter(x=>x.start<x.end);
 for(const [i,m] of members.entries()){
  if(m.slot>=0&&m.slot<5){
   let [oil,flurry]=script.kits[m.slot];
   const refresh=oil>=10,first=i===opener?2:c.go;
   const next=t=>{
    const span=spans.find(s=>s.end>t);
    return span?Math.max(t,span.start):null;
   };
   // The incoming paladin lines Flurry up with their pickup. For an
   // early swap, everyone else can keep cycling and use the final charge
   // on the last return. Continue using any remaining charges after pickup.
   const aim=earlySwap&&i!==raid.phases.at(-1)?.tank&&lastReturn<finish?Math.max(lastReturn,reserve):reserve;
   const burn=aim!=null?next(Math.max(first,aim)):null;
   const savedOil=reserve==null?0:Math.min(oil,refresh?2:1);
   const target=raid.auto20&&i===raid.phases.at(-1)?.tank&&reserve!=null?next(reserve):null;
   let targetUsed=false;
   const savedFlurry=reserve==null?0:Math.min(flurry,1);
   let oilReady=first;
   for(const s of spans){
    if(!oil||s.end<=first)continue;
    let t=Math.max(oilReady,s.start,first);
    const here=target!=null&&target>=s.start&&target<s.end;
    if(here&&(t+15>target||oil<=savedOil))t=target;
    if(raid.auto20&&target==null&&reserve!=null&&t>=handoff&&t<reserve)t=reserve;
    if(t>=s.end)continue;
    for(let j=0;j<(refresh?2:1)&&oil;j++){
     const at=t+j*15;
     if(at>=s.end)break;
     if(reserve!=null&&at<reserve&&(oil<=savedOil||at+15>reserve))break;
     if(at===target)targetUsed=true;
     add(i,at,'Oil of Immolation','buff',j?9:10,!!j);
     oil--;oilReady=at+15;
    }
    if(here&&!targetUsed&&oil&&oilReady<=target){
     add(i,target,'Oil of Immolation','buff',10);
     oil--;oilReady=target+15;
    }
   }
   let at=next(first);
   while(flurry>savedFlurry&&at!=null&&(aim==null||at+60<=aim)){
    add(i,at,'Juju Flurry','buff',17);flurry--;at=next(at+60);
   }
   if(flurry&&burn!=null){
    let when=burn;
    while(flurry&&when!=null){
     add(i,when,'Juju Flurry','buff',18,true);
     flurry--;when=next(when+60);
    }
   }
  }
  if(plan.fit?.temporal&&(m.slot===1||m.slot===2)){
   let wish=meleeReady(raid,c.go);
   for(let n=0;n<4&&wish<finish;n++){
    if(raid.auto20&&n>0&&handoff)wish=meleeReady(raid,Math.max(wish,handoff+raid.secure));
    if(handoff&&wish>=handoff&&wish<handoff+raid.secure)wish=meleeReady(raid,handoff+raid.secure);
    if(raidPhase(raid,wish).tank!==i)add(i,wish,'Death Wish','buff',12,true);
    wish=meleeReady(raid,wish+180);
   }
  }
  let ready=-Infinity;
  for(const use of raid.potions[i]){
   if(use.at==='burn'&&burnTank===i)continue;
   const at=use.at==='burn'?(model.execute==null?null:meleeReady(raid,Math.max(model.execute,ready))):use.at;
   if(at==null||at<ready)continue;
   const [name,window,conditional]=potionInfo[use.id];
   add(i,at,name,'pot',window,conditional);ready=at+120;
  }
  if(isWarrior(m)&&model.execute!=null&&i!==burnTank)add(i,model.execute,'Execute','swap',22,true);
 }
 for(const x of script.extra){
  if(x.i===-1)add(-1,x.t,x.name,'custom',15);
  else job(x.i,x.t,x.name,'custom',15);
 }
 return marks.sort((a,b)=>a.t-b.t||a.i-b.i);
}
