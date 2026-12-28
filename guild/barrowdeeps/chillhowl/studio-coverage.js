// The raid uses one Journeyman fire. Keep the five legacy flags in their
// original order, followed by the other Forever features.
import {defaultBlessings} from './studio-buffs.js';
import {talentRank,talentString} from './talents.js?v=21';
// Studio's two priests cover both parties, independent of spec or group.
export const priestBuffs={
 2:{name:'Power Word: Fortitude',amount:70},
 13:{name:'Prayer of Spirit',amount:40}
};
export const campLimit=5;
export const features=[
 ['campEnchantedLute','Enchanted Lute','Enchanting','+13 stats, armor, resists'],
 ['campChair','Camp Chair','Skinning','+2% crit'],
 ['campIncenseCandle','Incense Candle','Herbalism','+25 Intellect'],
 ['campFishBowl','Fish Bowl','Fishing','+8% stats'],
 ['campManaWell','Mana Well','Alchemy','+29 mana / 5s'],
 ['campLodestone','Lodestone','Mining','+90 attack power'],
 ['campSharpeningWheel','Sharpening Wheel','Blacksmithing','+34 Strength'],
 ['campFirstAidKit','First Aid Kit','First Aid','+56 Stamina'],
 ['campFactionBanner','Faction Banner','Tailoring','+32 Spirit']
].map(([field,name,skill,bonus])=>({field,name,skill,bonus}));
// Preserve a saved banner until it is unchecked. A new placement would
// spend a camp slot without improving anyone's Spirit on this roster.
export const campConflict=j=>features[j]?.field==='campFactionBanner'?priestBuffs[13].name:'';
export const defaultCamp=Object.freeze(features.map((_,i)=>i<campLimit));
export function cleanCamp(camp=defaultCamp){
 if(!Array.isArray(camp)||![5,features.length].includes(camp.length)||
    Array.from(camp).some(x=>typeof x!=='boolean')||camp.filter(Boolean).length>campLimit)
  throw Error('Choose up to five Journeyman camp buffs.');
 return features.map((_,i)=>camp[i]??false);
}
export const blessings={
 none:['None','No blessing'],might:['Might','+112 attack power'],kings:['Kings','+10% stats'],
 wisdom:['Wisdom','+36 mana / 5s'],light:['Light','Paladin heals'],salvation:['Salvation','Reduced threat']
};
export const blessingOf=(draft,i)=>(draft.blessings??defaultBlessings)[i];
export const hasEmbrace=draft=>!!talentRank(5,talentString(5,draft),'Vampiric Embrace');
// Resolve one effect per category. A matching class effect suppresses camp
// on that recipient only. A different additive slot can still be filled.
export function buffSlots(draft,i){
 const camp=draft.camp??defaultCamp,full=camp.filter(Boolean).length>=campLimit;
 const picked=blessingOf(draft,i),assigned=picked!=='none';
 const bless=id=>({name:blessings[id][0],bonus:blessings[id][1],id,active:picked===id,
   reason:assigned&&picked!==id?'Bongclam assigned '+blessings[picked][0]:'',provider:'Bongclam'});
 const fixed=(name,provider,bonus='')=>({name,active:true,provider,bonus});
 const absent=(name,reason)=>({name,active:false,reason});
 const party=(name,slot,provider,bonus='')=>draft.groups[i]===draft.groups[slot]?fixed(name,provider,bonus):absent(name,provider+' in G'+draft.groups[slot]);
 function slot(label,j,...classes){
  const source=classes.find(c=>c.active),options=classes.slice();
  if(j!==null){
   const reason=source?'Replaced by '+source.name:camp[j]?'':full?'Camp full':'';
   options.push({...features[j],camp:j,active:!!camp[j]&&!source,reason,provider:'Campfire',placed:!!camp[j]});
  }
  return {label,options,active:options.find(c=>c.active)??null};
 }
 return [
  slot('Intellect',2,absent('Arcane Intellect','No mage')),
  slot('Stats %',3,bless('kings')),
  slot('Attack power',5,bless('might')),
  slot('Mana per 5s',4,bless('wisdom')),
  slot('All stats & armor',0,absent('Mark of the Wild','No druid')),
  slot('Crit',1,absent('Moonkin Aura','No druid'),absent('Leader of the Pack','No druid')),
  slot('Stamina',7,fixed('Fortitude','Priests','+'+priestBuffs[2].amount+' Stamina')),
  slot('Strength',6,fixed('Strength of Earth','Ruth','+42 Strength')),
  slot('Spirit',8,fixed(priestBuffs[13].name,'Tabbi or Ronnie','+'+priestBuffs[13].amount+' Spirit')),
  slot('Melee power',null,fixed('Battle Shout','Warriors')),
  slot('Extra attacks',null,fixed('Windfury','Ruth')),
  slot('Frost resistance',null,fixed('Frost Resistance Totem','Ruth','+60 resistance')),
  slot('Party mana',null,party('Mana Spring',4,'Ruth','+25 mana / 5s')),
  slot('Party armor',null,party('Devotion Aura',3,'Bongclam','Melee phases')),
  slot('Party healing',null,hasEmbrace(draft)?party('Vampiric Embrace',5,'Tabbi','Raid replay'):
   absent('Vampiric Embrace','Tabbi needs the talent')),
  slot('Paladin healing',null,bless('light')),
  slot('Threat reduction',null,bless('salvation'))
 ];
}
