import {talentRank} from './talents.js?v=21';

// Only the preset's own attacks can be edited. Preparation, item schedules,
// cooldowns and utility stay in the WoWSims APL. The replay owns Shield Wall.
const spellNames={
 1680:'Whirlwind',2565:'Shield Block',10333:'Holy Strike',11556:'Demoralizing Shout',
 11567:'Heroic Strike',11574:'Rend',11581:'Thunder Clap',11585:'Overpower',
 11597:'Sunder Armor',11601:'Revenge',7373:'Hamstring',20662:'Execute',
 20924:'Consecration',23894:'Bloodthirst',23925:'Shield Slam',24239:'Hammer of Wrath',
 21553:'Mortal Strike',1310222:'Spearing Strike',10448:'Flame Shock',17364:'Stormstrike',
 15208:'Lightning Bolt',10414:'Earth Shock',10894:'Shadow Word: Pain',19280:'Devouring Plague',
 10947:'Mind Blast',1309636:'Shadow Word: Death',18807:'Mind Flay'
};
const fury=['fury','Fury · stance weave','Switch stances for Overpower and Rend. Use Hamstring between attacks.'];
const presets={
 warrior:{
  tank:[
   ['guard','Shield defense','Defensive Stance. Refresh Demoralizing Shout and Thunder Clap as they expire.'],
   ['threat','Threat first','Defensive Stance. Skip Shield Block and defensive debuffs.']
  ],
  dps:[
   ['strike','Strike priority','Berserker Stance. Spend rage on strikes without stacking Sunder Armor.'],
   ['sunder','Sunder priority','Berserker Stance. Spend spare rage on Sunder Armor.']
  ]
 },
 paladin:{
  tank:[
   ['fury','Seal of Fury','Maintain Righteous Fury and judge Seal of Fury.'],
   ['frugal','Fury · conserve mana','Use Righteous Fury and Seal of Fury. Save mana by skipping Consecration.'],
   ['righteousness','Righteousness · tank','Maintain Righteous Fury and judge Seal of Righteousness.']
  ],
  dps:[
   ['twist','Ret · seal twisting','Alternate Command and Righteousness around Judgement.'],
   ['command','Seal of Command','Maintain and judge Seal of Command.'],
   ['righteousness','Seal of Righteousness','Maintain and judge Seal of Righteousness.']
  ]
 },
 shaman:{dps:[
  ['enhance','Enhancement · Flame Shock','Refresh Flame Shock when it expires. Use Lightning Bolt at five Maelstrom stacks.'],
  ['storm','Stormstrike first','Use Earth Shock before Flame Shock on their shared cooldown. Keep totems active.']
 ]},
 priest:{dps:[
  ['shadow','Shadow · damage over time','Refresh damage over time effects and channel Mind Flay between casts.'],
  ['blast','Burst · Mind Blast','Prioritize direct hits over damage over time. Channel Mind Flay between casts.']
 ]}
};
export function rotationOptions(i,role){
 if(!Number.isInteger(i)||i<0||i>5||!['tank','dps'].includes(role)||role==='tank'&&![0,1,3].includes(i))return [];
 const spec=[presets.warrior,presets.warrior,presets.warrior,presets.paladin,presets.shaman,presets.priest][i];
 const list=(i===1||i===2)&&role==='dps'?[fury,presets.warrior.dps[0]]:spec[role];
 return list.map(([id,label,description])=>({id,label,description}));
}

// The order here is the single-target priority of each source APL. For the
// warrior's main strike, keep the original ID stable in saves across respecs.
function priority(i,role,id){
 const strike=i===0?23925:23894;
 if(i===4)return id==='storm'?[17364,15208,10414,10448]:[10448,17364,15208,10414];
 if(i===5)return id==='blast'?[10947,1309636,10894,19280,18807]:[10894,19280,10947,1309636,18807];
 if(i===3){
  if(id==='twist')return [24239,10333,20924];
  return id==='frugal'?[10333,24239]:[10333,20924,24239];
 }
 if(id==='guard')return [2565,11556,11581,11601,strike,11567,11597];
 if(id==='threat')return [strike,11601,11567,11597];
 if(id==='fury')return [11597,11585,1310222,1680,20662,strike,11567,11574,7373];
 return id==='sunder'?[20662,1680,strike,11567,11597]:[20662,strike,1680,11567];
}
export function optionalSpells(i,role,rotation){
 const options=rotationOptions(i,role),id=rotation??options[0]?.id;
 if(!options.some(x=>x.id===id))return [];
 return priority(i,role,id).map(id=>({id,label:spellNames[id]}));
}
export function spellState(i,id,{talentsString,noShield}={}){
 const trained=k=>talentRank(i,talentsString,spellNames[k]);
 const primary=id===23925||id===23894;
 const spellId=primary?[23925,23894,21553].find(trained)??id:id;
 const label=spellNames[spellId];
 const reason=(primary||[1310222,17364,18807].includes(id))&&!trained(spellId)?'Talent required':
  noShield&&(spellId===23925||spellId===2565)?'Shield required':'';
 return {id,spellId,label,reason};
}
export function thresholdRule(i,role,id){
 if(i<3)return {id:11567,unit:'rage',base:id==='fury'?null:role==='tank'?40:50};
 if(i===3&&id==='frugal')return null;
 return {id:[20924,10414,10947][i-3],unit:'% mana',base:i===3?10:0};
}
// A priest has no melee fallback at 20 yards. Require one damage spell
// that still works when the Mind Flay talent is removed.
export const priestAttacks=[10894,19280,10947,1309636];
export function cleanRotation(i,role,pick){
 if(!rotationOptions(i,role).some(o=>o.id===pick?.rotation))throw Error('Choose a rotation for this role and player.');
 const {rotation,disabled,order,threshold}=pick;
 const ids=priority(i,role,rotation);
 if(!Array.isArray(disabled)||disabled.length>ids.length||Array.from(disabled).some(id=>!ids.includes(id)))
  throw Error('Check the disabled spells for this rotation.');
 if(i===5&&priestAttacks.every(id=>disabled.includes(id)))throw Error('Keep one damage spell that works without talents.');
 const result={rotation,disabled:[...new Set(disabled)].sort((a,b)=>a-b)};
 if(order!==undefined){
  if(!Array.isArray(order)||order.length!==ids.length||!ids.every(id=>order.includes(id)))
   throw Error('Use every ability in the rotation exactly once.');
  if(ids.some((id,j)=>id!==order[j]))result.order=order.slice();
 }
 if(threshold!==undefined){
  const rule=thresholdRule(i,role,rotation);
  if(!rule||!Number.isInteger(threshold)||threshold<0||threshold>100)throw Error('Choose a resource threshold from 0 to 100.');
  if(threshold!==rule.base)result.threshold=threshold;
 }
 return result;
}
const cast=(spellId,rank,condition,tag)=>({action:{castSpell:{spellId:{spellId,rank,tag}},condition}});
const prep=(seconds,id,rank)=>({...cast(id,rank),doAtValue:{const:{val:seconds+'s'}}});
const cmp=(field,op,value)=>({cmp:{op,lhs:{[field]:{}},rhs:{const:{val:String(value)}}}});
const refresh=spellId=>({auraShouldRefresh:{sourceUnit:{type:'CurrentTarget'},auraId:{spellId},maxOverlap:{const:{val:'3s'}}}});
function warrior(i,tank,id,shield,trinkets){
 const prepullActions=[prep(-6,2687),prep(-5,11551)];
 // Explicit on-use trinkets instead of autocastOtherCooldowns: automatic
 // warrior cooldowns include Shield Wall, which belongs to the replay.
 const priorityList=trinkets.map(itemId=>({action:{castSpell:{spellId:{itemId}}}}));
 priorityList.push(cast(2687,undefined,cmp('currentRage','OpLt',80)));
 if(i===0)priorityList.push(cast(20554)); // Berserking
 else if(id!=='guard')priorityList.push(cast(20572),cast(12328)); // Blood Fury, Death Wish
 const hero=cast(11567,undefined,cmp('currentRage','OpGe',tank?40:50),1);
 const primary=[cast(i===0?23925:23894,4)];
 if(tank){
  if(id==='guard'){
   if(shield)priorityList.push(cast(2565));
   priorityList.push(cast(11556,5,refresh(11556)),cast(11581,6,refresh(11581)),cast(11601),...primary);
  }else priorityList.push(...primary,cast(11601));
  priorityList.push(hero,cast(11597,5));
 }else{
  const whirlwind=cast(1680,undefined,undefined,14);
  priorityList.push(cast(20662,undefined,{isExecutePhase:{threshold:'E20'}}));
  if(id==='sunder')priorityList.push(whirlwind,...primary,hero,cast(11597,5));
  else priorityList.push(...primary,whirlwind,hero);
 }
 return {type:'TypeAPL',prepullActions,priorityList};
}
function paladin(tank,id){
 const [seal,rank]=id==='righteousness'?[20293,8]:id==='command'?[20920,5]:[20423,7];
 const prepullActions=[prep(-20,10293,7)];
 if(tank)prepullActions.push(prep(-8,25780)); // Righteous Fury
 prepullActions.push(prep(-3,seal,rank));
 const priorityList=[{action:{autocastOtherCooldowns:{}}},cast(20271),cast(seal,rank,{auraIsInactive:{auraId:{spellId:seal}}}),cast(10333,8)];
 if(id!=='frugal')priorityList.push(cast(20924,5,cmp('currentManaPercent','OpGe','10%')));
 priorityList.push(cast(24239,3));
 return {type:'TypeAPL',prepullActions,priorityList};
}

// Charge and strike sequences, Inner Focus and Mind Flay, and the different
// applications of the same DoT must travel together. Keep the rest of the
// list (including maintenance, item and multi-target rules) in place.
const groupId={'Overpower Weaving':11585,'Consecration':20924,'Sunder Armor':11597,'Sunder Armor: Refresh':11597};
function ability(a){
 const spell=a.castSpell??a.channelSpell??a.multidot;
 const sequence=a.strictSequence??a.sequence;
 return spell?.spellId?.spellId??groupId[a.groupReference?.groupName]??
   (sequence?.actions?.length?ability(sequence.actions.at(-1)):undefined);
}
function reorder(rows,ids){
 if(!ids)return rows;
 const blocks=new Map();
 const key=row=>{
  if(row.hide)return;
  const id=ability(row.action);
  if(id===1680&&row.action.condition?.cmp?.lhs?.numberTargets)return; // multi-target Whirlwind
  if(ids.includes(id))return id;
 };
 for(const row of rows){
  const id=key(row);
  if(!id)continue;
  if(!blocks.has(id))blocks.set(id,[]);
  blocks.get(id).push(row);
 }
 const ordered=ids.filter(id=>blocks.has(id));
 const seen=new Set();
 return rows.flatMap(row=>{
  const id=key(row);
  if(!id)return [row];
  if(seen.has(id))return [];
  seen.add(id);
  return blocks.get(ordered.shift());
 });
}
function customize(rotation,slot,role,pick,primary){
 const {rotation:id,disabled,threshold}=pick;
 const order=pick.order??(['storm','blast'].includes(id)?priority(slot,role,id):null);
 const rule=thresholdRule(slot,role,id);
 const omitted=name=>disabled.includes(groupId[name])||name==='Rend Weave ON/OFF'&&disabled.includes(11574)||
  name==='Hamstring Weave ON/OFF'&&disabled.includes(7373);
 const allow=a=>!disabled.includes(ability(a))&&!omitted(a.groupReference?.groupName)&&
  (a.strictSequence?.actions??a.sequence?.actions??[]).every(allow);
 const keep=row=>allow(row.action);
 const edit=row=>{
  const spell=row.action.castSpell?.spellId;
  if(!spell)return row;
  if(primary&&spell.spellId===primary.id&&primary.spellId!==primary.id)
   return cast(primary.spellId,4,row.action.condition);
  if(threshold===undefined||spell.spellId!==rule.id)return row;
  const condition=slot<3?cmp('currentRage','OpGe',threshold):cmp('currentManaPercent','OpGe',threshold+'%');
  return {...row,action:{...row.action,condition}};
 };
 const rows=(list,order)=>reorder(list.filter(keep),order).map(edit);
 return {...rotation,prepullActions:rotation.prepullActions.filter(keep),
  priorityList:rows(rotation.priorityList,slot===4?null:order),
  groups:(rotation.groups??[]).filter(g=>!omitted(g.name)).map(g=>({...g,
   actions:rows(g.actions,g.name==='Single Target Rotation'?order:null)}))};
}

export function applyCombatRotation(player,{slot,combat},shield,trinkets=[]){
 const {role,rotation=rotationOptions(slot,role)[0]?.id,disabled=[]}=combat;
 const pick=cleanRotation(slot,role,{...combat,rotation,disabled});
 const tank=role==='tank',{talentsString}=player;
 let primary;
 if(slot===3){
  if(rotation!=='twist'){
   const fallback=rotation==='command'&&!talentRank(slot,talentsString,'Seal of Command');
   player.rotation=paladin(tank,fallback?'righteousness':rotation);
  }
 }else if(slot<3){
  if(rotation!=='fury'){
   const spec=slot===0?'protectionWarrior':'dpsWarrior';
   const old=player[spec].options;
   player[spec]={...player[spec],options:{...old,classOptions:{...old.classOptions,defaultStance:tank?2:3}}};
   player.rotation=warrior(slot,tank,rotation,shield,trinkets);
  }
  primary=spellState(slot,slot===0?23925:23894,{talentsString,noShield:!shield});
  if(primary.reason)pick.disabled.push(primary.id);
 }else if(slot===5&&!talentRank(slot,talentsString,'Shadowform'))pick.disabled.push(15473);
 player.rotation=customize(player.rotation,slot,role,pick,primary);
}
