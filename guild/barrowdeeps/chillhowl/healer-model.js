// A hypothetical phase-one set anchors changes to the Holy priest sample.
// No item here is attributed to the player. An unedited plan keeps the
// original log distribution, mana medians and timings exactly.
import {validateGear} from './db.js?v=1';
import {itemRows,enchantRows} from './healer-items.js?v=21';
import {talentRank,startingTalents} from './talents.js?v=21';

export const exampleSet=Object.freeze({
 gear:Object.freeze([280918,18723,280917,18510,13346,19595,12554,18327,18386,278306,16058,22334,18469,11819,22315,22319,13938]),
 enchants:Object.freeze(Array(17).fill(0))
});
export const types=[1,2,3,4,5,6,7,8,9,10,11,11,12,12,13,13,14];
export const items=new Map(itemRows.map(([id,name,type,quality,int,healing,spirit,mana,mp5,unique,handType,weaponType,limitCategory,limitQuantity])=>
 [id,{id,name,type,quality,int,healing,spirit,mana,mp5,unique,handType,weaponType,limitCategory,limitQuantity,
  rangedWeaponType:type===14?5:undefined,scalingOptions:[{}]}]));
export const enchants=enchantRows.map(([effectId,name,type,int,healing,spirit,mana,mp5,enchantType,extraTypes])=>
 ({effectId,name,type,int,healing,spirit,mana,mp5,enchantType,extraTypes}));
const db={items:[...items.values()],enchants};
const enchantFor=(slot,id)=>id&&enchants.find(e=>e.effectId===id&&(e.type===types[slot]||e.extraTypes.includes(types[slot])));
const validList=value=>Array.isArray(value)&&value.length===17&&Array.from(value).every(n=>Number.isSafeInteger(n)&&n>=0);
export function cleanArmory(value){
 const {gear,enchants}=value??{};
 if(!validList(gear)||!validList(enchants)||enchants.some((id,j)=>id&&!gear[j]))throw Error('Check Ronnie’s equipment and enchants.');
 const worn=gear.map((id,j)=>({id,enchant:enchants[j]}));
 validateGear(db,{class:5,equipment:{items:worn}});
 return {gear:gear.slice(),enchants:enchants.slice()};
}
export function replaceItem(set,slot,id){
 const next={gear:set.gear.slice(),enchants:set.enchants.slice()};
 if(id===next.gear[slot])return next;
 next.gear[slot]=id;next.enchants[slot]=0;
 if(slot===14&&(!id||items.get(id)?.handType===4))next.gear[15]=next.enchants[15]=0;
 return next;
}
export function totals(set){
 const sum={int:0,healing:0,spirit:0,mana:0,mp5:0};
 const keys=Object.keys(sum);
 set.gear.forEach((id,j)=>{
  for(const row of [items.get(id),enchantFor(j,set.enchants[j])]){
   if(row)for(const k of keys)sum[k]+=row[k];
  }
 });
 return sum;
}
const baseline=totals(exampleSet);

// Rank curves, level-60 coefficients and spirit regeneration from WoWSims
// Forever 0f941a89, sim/core/{spelldata/spells_auto_gen,aura_helpers,mana}.go.
// Compare to the 20/31/0 planning build. Only Spirit on the editable gear
// enters these estimates. Other Spirit sources already live in the logs.
function talents(code){
 const rank=name=>talentRank(6,code,name);
 const instant=[0,3,7,10][rank('Mental Agility')],efficient=5*rank('Improved Healing');
 const twin=rank('Twin Disciplines'),healing=[0,3,7,10][rank('Spiritual Healing')];
 // Expected value for a change in Holy critical chance. Logged heals
 // retain their original variation and use the same draw on each roll.
 const crit=1+.005*rank('Holy Specialization');
 return {
  intellect:1+.02*rank('Mental Strength'),meditation:[0,.17,.33,.50][rank('Meditation')],
  guidance:.05*rank('Spiritual Guidance'),prayer:!!rank('Prayer of Mending'),
  direct:(100+healing)*crit,prayerHeal:(100+healing+twin)*crit,
  renew:(100+healing+twin+5*rank('Improved Renew'))*crit,
  shield:100+[0,7,14,20][rank('Improved Power Word: Shield')],
  renewCost:100-instant,prayerCost:100-instant-efficient,healCost:100-efficient,
  shieldCost:100-instant-60*rank('Soul Warding'),soul:!!rank('Soul Warding'),
  fury:rank('Divine Fury')
 };
}
const starter=talents(startingTalents(6));
const castingMp5=(gear,t)=>5*t.meditation*(Math.min(gear.spirit,50)/4+Math.max(gear.spirit-50,0)/8);
export function healerEffects(armory,code){
 const gear=armory?totals(armory):baseline;
 const t=code==null?starter:talents(code);
 const ratio=k=>t[k]/starter[k];
 return {
  int:gear.int-baseline.int,intellect:t.intellect,mana:gear.mana-baseline.mana,
  mp5:gear.mp5-baseline.mp5+Math.round(castingMp5(gear,t)-castingMp5(baseline,starter)),
  power:gear.healing-baseline.healing+t.guidance*gear.spirit-starter.guidance*baseline.spirit,
  direct:ratio('direct'),renew:ratio('renew'),prayerHeal:ratio('prayerHeal'),shield:ratio('shield'),
  healCost:ratio('healCost'),renewCost:ratio('renewCost'),prayerCost:ratio('prayerCost'),shieldCost:ratio('shieldCost'),
  prayer:t.prayer,soul:t.soul,delay:(starter.fury-t.fury)/10
 };
}
// At level 60 the lowest Flash, Heal and Greater Heal ranks in the
// sample retain 10%, 55% and 85% of their usual coefficients.
const share={2061:.1,6064:.55,2060:.85};
export function adjustedHeal(amount,id,family,fx){
 if(!fx)return amount;
 const k=family==='renew'?'renew':family==='prayer'?'prayerHeal':'direct';
 const coeff=k==='renew'?.2:family==='heal'||family==='greater'?.857:.429;
 return Math.max(0,Math.round((amount+fx.power*coeff*(share[id]??1))*fx[k]));
}
export function adjustedShield(absorb,fx){
 return !fx||!absorb?absorb:Math.max(0,Math.round((absorb+fx.power*.1)*fx.shield));
}
