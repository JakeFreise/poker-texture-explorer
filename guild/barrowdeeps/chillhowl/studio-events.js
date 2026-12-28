import {talentString,talentRank} from './talents.js?v=21';
import {cleanTalents} from './studio-talents.js?v=21';
import {cleanCombat} from './combat-plan.js?v=28';
import {allowedPotions,burnTime,limit,potionIDs,potions,scheduleSequence} from './studio-potions.js?v=32';
export {potionIDs,potions};
import {tierOf,tierPack} from './studio-tiers.js?v=22';
import {cleanPicks,autoRecoveryItem} from './studio-consumes.js?v=32';
import {recoveryInfo,runeInfo} from './studio-runes.js?v=22';
import {cleanCamp} from './studio-coverage.js?v=21';
import {cleanBlessings,defaultBlessings} from './studio-buffs.js';
import {priestMana} from './priest-buffs.js?v=32';
import {cleanRonnie} from './ronnie.js?v=27';
import {tactics} from './tank-plan.js?v=19';
import {raidWindows} from './raid-cues.js?v=19';

export const P=[
 ['Jaketroll','Protection Warrior','Main tank',1,'shield','gold','Open with Deceit. Hold through the first Smash and hand off to Theythem after Smash 2.','Shield + one-hander','Shield Block'],
 ['Theythem','Fury Warrior','Off-tank',2,'sword','gold','Equip your shield during Squall 2. Taunt after Smash 2 and hold until Bongclam confirms threat.','Dual wield + shield swap','Shield Wall'],
 ['Alpaca','Fury Warrior','Melee DPS',2,'axe','gold','Build Sunder stacks on pull. Pool rage and hold Execute until the tank confirms threat.','Dual wield','Death Wish'],
 ['Bongclam','Retribution Paladin','Final tank',1,'sun','pal','Swap to Frost Resistance Aura for Squall. Prepare a shield and judge Seal of Fury in melee.','Two-hander + shield swap','Judgement'],
 ['Ruth','Enhancement Shaman','Melee DPS',1,'bolt','sham','Center Frost Resistance Totem before pull. Refresh Windfury and Mana Spring after each move.','Enhancement set','Windfury Totem'],
 ['Tabbi','Shadow Priest','Ranged DPS',1,'moon','violet','Fade on pickup. Maintain Vampiric Embrace after GO and help Ronnie if called.','Shadow set','Vampiric Embrace'],
 ['Ronnie','Holy Priest','Healer',1,'holy','ok','Top off incoming tanks before Rime Slam. Watch both Fury warriors during Squall.','Healing set','Power Word: Shield']
].map(([name,spec,job,g,symbol,color,brief,set,spell])=>({name,spec,job,g,symbol,color,brief,set,spell}));

export const defs=[];
function add(i,name,anchor,off=0,kind='skill',target='Self',dur=0){
 defs.push({i,name,anchor,off,kind,target,dur});
}
add(0,'Shield Wall','pull',74,'def','Self',12);
add(1,'Shield Wall','danger',-12,'def','Self',12);
add(2,'Death Wish','burn',0,'skill','Self',30);
add(3,'Judgement','swap',0,'skill','Chillhowl');
add(4,'Windfury Totem','s4',11,'skill','Party');
add(5,'Vampiric Embrace','go',0,'skill','Chillhowl');
add(6,'Power Word: Shield','swap',-2,'heal','Incoming tank');
add(0,'Deceit','pull',1);add(0,'Shield Slam','pull',5,'skill','Chillhowl');
add(1,'Taunt','sm2',0,'skill','Chillhowl');add(1,'Sunder Armor','pull',1,'skill','Chillhowl');
add(2,'Sunder Armor','pull',3,'skill','Chillhowl');
add(3,'Seal of Fury','swap',-11);add(3,'Frost Resistance Aura','s4',0,'def','Party',11);
add(4,'Frost Resistance Totem','pull',-10,'def','Party');add(5,'Fade','pull',5);
add(6,'Power Word: Shield','sm2',-2,'heal','Theythem');
for(const i of [0,1,2])add(i,'Execute','burn',0,'skill','Chillhowl');
for(let i=0;i<7;i++){
 const start=defs.length;
 if(i<5)add(i,potions[3],'pull',-170,'pot');
 add(i,potions[0],'pull',i<5?-45:-60,'pot');
 add(i,i<5?potions[0]:potions[2],'pull',i<5?75:60,'pot');
 if(i>2)add(i,i<5?potions[0]:potions[2],'pull',i<5?195:180,'pot');
 else add(i,potions[1],'burn',0,'pot');
 // Stable local index, independent of item, timing and roster order.
 for(let j=start;j<defs.length;j++)defs[j].dose=j-start;
}

export const anchorLabels={pull:'Pull',taunt:'Theythem pickup',go:'GO',sm2:'Smash 2',s3:'Squall 3',sm3:'Smash 3',s4:'Squall 4',twenty:'20% boss HP',swap:'Final pickup',burn:'Execute release',danger:'End of tank melee'};
// Keep historical event indices (including Ronnie's 43–45). Custom doses
// use stable per-player indices above them, even after a timing change.
const extended=defs.slice();
for(let i=0;i<7;i++)for(let dose=i<5?4:3;dose<limit;dose++)
 extended.push({i,dose,kind:'pot',target:'Self',dur:0,anchor:'pull',off:0,name:potions[0]});

export const potionEventId=(i,dose)=>extended.findIndex(e=>e.kind==='pot'&&e.i===i&&e.dose===dose);

// Display times for potions and the WoWSims request come from one schedule.
// The reference rotation can follow Execute or request a fixed offset from pull.
const enabledDose=(draft,e)=>draft.kit[e.i]!=='unconsumed'||draft.consumables?.[e.i]?.potions?.includes(e.dose);
export function buildInput(draft){
 const rows=P.map(()=>[]);
 defs.forEach((spec,id)=>{
   if(spec.kind!=='pot'||!enabledDose(draft,spec))return;
   const e={...spec,...draft.changes?.[id]};
   rows[e.i].push({at:e.anchor==='burn'?'burn':e.off,id:potionIDs[potions.indexOf(e.name)]});
 });
 draft.consumables?.forEach(({sequence},i)=>{
  if(sequence)rows[i]=sequence.map(({at,id})=>({at,id}));
 });
 return {...draft,potions:rows};
}
export function mapEvents(draft,sim,m){
 const {swap,burn,danger,twenty}=m;
 const windows=raidWindows(m.raw.raid);
 const tanks=tactics(windows,swap,m.raw.kill,undefined,m.assignments);
 const anchors={pull:0,go:sim.c.go,sm2:windows[1].end,s3:windows[2].at,sm3:windows[2].end,s4:windows[3].at,twenty,swap,burn,danger};
 if(m.assignments)anchors.taunt=m.assignments.find(a=>a.i===1)?.at??null;
 const queue=sim.raid.potions.map(list=>list.slice());
 const potionItems=P.map((_,i)=>allowedPotions(i));
 const sequences=P.map((_,i)=>{
  const seq=draft.consumables?.[i]?.sequence;
  return seq&&scheduleSequence(seq);
 });
 const events=(m.assignments||sequences.some(Boolean)?extended:defs).map((spec,id)=>{
   const e={...spec,...draft.changes[id],id};
   if(e.kind==='pot'){
    const seq=sequences[e.i];
    if(seq||id>=defs.length){
     const row=seq?.find(x=>x.dose===e.dose);
     if(!row)return {...e,inactive:true,excluded:true,t:null};
     const relative=row.at==='burn';
     const at=relative?burnTime(m.raw.raid,e.i,m.raw.execute,row.ready):row.at;
     const t=relative&&(row.reason||at==null||at>=(m.raw.kill??600))?null:at;
     return {...spec,id,itemId:row.id,name:potions[potionIDs.indexOf(row.id)],anchor:relative?'burn':'pull',
      off:relative?0:t,t,reason:row.reason,excluded:!!row.reason,custom:true};
    }
    e.itemId=potionIDs[potions.indexOf(e.name)];
   }
   if(m.assignments){
     // Replace the two old advisory markers with the pickups that actually
     // change roles. Reuse their IDs for saved links and healer controls.
     if(id===3||id===9)return {...e,t:null,inactive:true};
     if(id===16&&draft.changes[id]?.anchor==null)e.anchor='taunt';
     if(id===12&&sim.combat.builds[3].tank.rotation==='righteousness')e.name='Seal of Righteousness';
     if(e.name==='Execute'&&draft.changes[id]==null){
       e.t=m.raw.executeByPlayer[e.i];
       if(e.t==null)e.inactive=true;
       return e;
     }
   }
   if([2,5,8].includes(id)&&draft.talents?.[e.i]!=null&&!talentRank(e.i,talentString(e.i,draft),e.name))
    return {...e,t:null,inactive:true,reason:'Talent not learned'};
   const anchor=anchors[e.anchor];
   e.t=anchor==null?null:anchor+e.off;
   if(m.assignments&&e.t==null&&[1,6,12,16].includes(id))e.inactive=true;
   if(e.kind==='pot'){
     // A disabled event must not claim a different dose at the same time.
     if(!enabledDose(draft,e)){e.inactive=e.excluded=true;return e}
     const when=e.anchor==='burn'?'burn':e.off;
     const ix=queue[e.i].findIndex(d=>d.id===potionIDs[potions.indexOf(e.name)]&&d.at===when);
     if(ix===-1){
       e.excluded=true;
       if(!tierPack(e.i,draft.kit[e.i]==='unconsumed'?'cheap':draft.kit[e.i]).quantities[e.itemId])e.inactive=true;
     }else queue[e.i].splice(ix,1);
     if(when==='burn')e.t=m.raw.marks.find(a=>a.i===e.i&&a.name===e.name)?.t??null;
   }
   return e;
 });
 if(m.assignments){
  for(const [pickup,{i,at}] of m.plannedTaunts.entries()){
   const first=i===1?9:i===3?3:null;
   const id=first!=null&&events[first].inactive?first:events.length;
   events[id]={id,i,t:at,anchor:'pull',off:at,kind:'skill',name:i===3?'Judgement':'Taunt',target:'Chillhowl',dur:0,pickup};
  }
 }
 const kill=m.kill??600;
 const periods=windows.map(w=>w.at).filter(t=>t<kill);
 const mana=priestMana(draft);
 // The shared recovery cooldown is validated before splitting the
 // schedule. HP items never restore mana or consume a rune damage draw.
 const recovery=P.map((_,i)=>sim.consumables?.[i]?.runes??[]);
 const auto=P.map((_,i)=>autoRecoveryItem(sim,i));
 const autoRecoveryHeals=auto.map(id=>recoveryInfo(id)?.heal?id:0);
 const recoveryHeals=recovery.map(rows=>rows.filter(r=>recoveryInfo(r.id)?.heal));
 const manaRunes=recovery.map(rows=>rows.filter(r=>runeInfo(r.id)));
 const runes=manaRunes[6];
 // Only explicit requests have a time on this encounter clock. Automatic
 // rune choices in the stationary DPS runs do not imply a use here.
 const attackerRunes=[3,4,5].flatMap(i=>manaRunes[i]
  .map(({id,at},j)=>({i,id,at,runeKey:'u'+i+'-'+j})));
 const ronnie={...draft.ronnie,...(draft.talents?.[6]!=null?{talents:draft.talents[6]}:{}),...(runes.length?{runes}:{}),...(recoveryHeals[6].length?{recoveryHeals:recoveryHeals[6]}:{}),
  ...(runeInfo(auto[6])?{autoRune:true}:{}),...(autoRecoveryHeals[6]?{autoRecoveryHeal:autoRecoveryHeals[6]}:{}),
  pool:mana.pool,mp5:mana.mp5,edits:draft.ronnie?.edits??{}};
 return {...m,groups:draft.groups.slice(),referenceRaid:sim.raid,ronnie,attackerRunes,recoveryHeals,autoRecoveryHeals,kill,anchors,events,potionItems,tanks,squalls:periods,hp:sim.c.hp,secure:draft.secure};
}
export function hpAt(t,m){
 if(m.raw.kill!=null&&t>=m.kill)return 0;
 const row=m.raw.rows[Math.min(m.raw.rows.length-1,Math.max(0,Math.round(t)))];
 return Math.max(0,100*(1-row.reduce((s,v)=>s+v,0)/m.hp));
}
export function secondsOfWall(m){
 const t=m.events[1].t;
 if(t==null||!m.assignments&&m.swap==null)return null;
 let seconds=0;
 for(let i=t;i<t+12;i++){
  if((m.assignments?i>=0&&i<m.kill&&m.tanks.tankAt(i)===1:i>=m.anchors.sm2&&i<m.swap)&&!m.squalls.some(a=>i>=a&&i<a+11))seconds++;
 }
 return seconds;
}
export function cleanDraft(source){
 const require=ok=>{if(!ok)throw Error('This file is not a valid Chillhowl Studio plan.')};
 const list=(values,valid)=>Array.isArray(values)&&values.length===7&&Array.from(values).every(valid);
 require(source&&list(source.groups,g=>g===1||g===2)&&[1,2].every(g=>source.groups.filter(v=>v===g).length<=5));
 require(list(source.kit,tierOf));
 require(list(source.gear,slots=>Array.isArray(slots)&&slots.length===17&&slots.every(id=>Number.isSafeInteger(id)&&id>=0&&id<=9999999)));
 require(['hp','third','last'].includes(source.mode)&&[2,3,4,5,6,8,10].includes(source.secure)&&[100,500,2000].includes(source.samples));
 const {groups,kit,gear,samples,mode,secure}=source;
 const camp=cleanCamp(source.camp),blessings=cleanBlessings(source.blessings===undefined?defaultBlessings:source.blessings);
 const changes={};
 for(const [key,edit] of Object.entries(source.changes??{})){
   const spec=defs[key];
   require(spec&&String(+key)===key&&Number.isInteger(+key)&&edit&&typeof edit==='object');
   const c={};
   if(edit.anchor!=null){
     require(typeof edit.anchor==='string'&&Object.hasOwn(anchorLabels,edit.anchor));
     c.anchor=edit.anchor;
   }
   if(edit.off!=null){require(Number.isInteger(edit.off)&&Math.abs(edit.off)<=780);c.off=edit.off}
   if(edit.name!=null){require(spec.kind==='pot'&&potions.includes(edit.name));c.name=edit.name}
   if(edit.target!=null){require(spec.kind==='heal'&&['Incoming tank',...P.map(x=>x.name)].includes(edit.target));c.target=edit.target}
   const e={...spec,...c};
   if(e.kind==='pot'){
     const k=potions.indexOf(e.name);
     require(k===0||k===1&&e.i<3||k===2&&e.i>=3||k===3&&e.i<5);
     require(e.anchor==='pull'&&e.off>=-180&&e.off<=600||e.anchor==='burn'&&k===1&&e.off===0);
   }
   changes[key]=c;
 }
 const draft={groups,kit:kit.map(k=>tierOf(k).id),gear,samples,mode,secure,camp,blessings,changes};
 if(source.survival!=null){
  const {hps,absorb,scale}=source.survival;
  require([hps,absorb,scale].every(Number.isInteger)&&hps>=0&&hps<=2500&&absorb>=0&&absorb<=4000&&scale>=25&&scale<=250);
  draft.survival={hps,absorb,scale};
  if(source.survival.hazards!=null){
   require(typeof source.survival.hazards==='boolean');
   draft.survival.hazards=source.survival.hazards;
  }
 }
 if(source.consumables!==undefined){
  draft.consumables=cleanPicks(source.consumables);
  require(draft.consumables.every((row,i)=>!row.potions||draft.kit[i]==='unconsumed'));
 }
 if(source.storedKits!==undefined){
  require(source.storedKits&&typeof source.storedKits==='object'&&!Array.isArray(source.storedKits));
  draft.storedKits={};
  for(const [id,rows] of Object.entries(source.storedKits)){
   require(tierOf(id));
   const saved=cleanPicks(rows);
   if(id!=='unconsumed')require(saved.every((row,i)=>!row.potions&&(id!==draft.kit[i]||!Object.keys(row).length)));
   draft.storedKits[id]=saved;
  }
 }
 if(source.talents!=null)draft.talents=cleanTalents(source.talents);
 if(source.combat!=null)draft.combat=cleanCombat(source.combat);
 if(source.ronnie!=null)draft.ronnie=cleanRonnie(source.ronnie);
 return structuredClone(draft);
}
