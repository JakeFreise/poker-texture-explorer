import {players} from './plan.js?v=walls1';
import {talentRank,talentString} from './talents.js?v=21';

// The remaining Forever buff inputs are read-only for this roster. Pair
// spell power with its parent aura, since it has no independent effect.
const source=(fields,name,reason,active=false)=>({fields,name,reason,active});
function row(label,...sources){
 const active=sources.some(s=>s.active);
 const chips=sources.map(s=>
  '<span data-buff-fields="'+s.fields+'" class="bf-source '+(s.active?'bf-on':'bf-off')+'"'+
  (s.active?'':' aria-disabled="true"')+'>'+s.name+' · '+s.reason+'</span>').join('');
 return '<div class="bf-slot"><div><strong>'+label+'</strong>'+
  '<span class="bf-state '+(active?'success':'tiny')+'"><i></i>'+(active?'Personal source':'Inactive')+
  '</span></div><div class="bf-sources">'+chips+'</div></div>';
}

export function otherSources(plan,who){
 const group=i=>[1,2].includes(plan.groups?.[i])?plan.groups[i]:players[i].party;
 const same=i=>group(i)===group(who);
 const party=(i,text)=>same(i)?text:players[i].name+' in G'+group(i);
 // Each attacker runs in a separate WoWSims party. An equipped item's own
 // use or proc is distinct from a party flag sent to the other five jobs.
 function item(field,name,id,slot=14){
  const owners=players.flatMap((_,i)=>i<6&&plan.gear?.[i]?.[slot]===id?[i]:[]);
  if(owners.includes(who)){
   if(id===22631)return source(field,name,'Equipped, aura unmodeled');
   return source(field,name,'Equipped, wearer only',true);
  }
  const i=owners.find(same)??owners[0];
  return source(field,name,i==null?'Missing from sim gear':party(i,players[i].name+' equipped it, no party effect'));
 }
 const paladin=party(3,'Bongclam uses Devotion');
 const inspiration=talentRank(5,talentString(5,plan),'Dark Inspiration');
 const tide=talentRank(4,talentString(4,plan),'Mana Tide Totem');
 const hunter='No hunter';
 return '<details class="bf-slots"><summary>More raid, party &amp; individual buffs · '+players[who].name+'</summary>'+
  '<p class="tiny">These sources follow the roster and current builds. Green marks a personal source. Gear effects depend on casts and procs.</p>'+
  '<h3>Raid</h3>'+
  row('Priest protection',source('shadowProtection','Shadow Protection','Outside the priest setup'))+
  row('Resistance auras',
   source('fireResistanceAura','Fire Resistance Aura','Outside the paladin setup'),
   source('frostResistanceAura','Frost Resistance Aura','Timeline cue only'),
   source('shadowResistanceAura','Shadow Resistance Aura','Outside the paladin setup'))+
  row('Alternate totems',
   source('fireResistanceTotem','Fire Resistance Totem','Ruth uses Mana Spring'),
   source('natureResistanceTotem','Nature Resistance Totem','Ruth uses Windfury'),
   source('graceOfAirTotem','Grace of Air Totem','Ruth uses Windfury'),
   source('flametongueTotem','Flametongue Totem','Ruth uses Frost Resistance'))+
  row('Hunter and pet',
   source('trueshotAura','Trueshot Aura',hunter),
   source('furiousHowl','Furious Howl',hunter),
   source('aspectOfTheWild','Aspect of the Wild',hunter))+
  '<h3>Party</h3>'+
  row('Class effects',
   source('bloodPact','Blood Pact','No warlock'),
   source('darkInspiration','Dark Inspiration',!inspiration?'Tabbi needs the talent':who===5?'Tabbi’s own proc':party(5,'Only in Tabbi’s simulation'),!!inspiration&&who===5))+
  row('Paladin auras',
   source('retributionAura retributionAuraSpellPower','Retribution Aura',paladin),
   source('concentrationAura','Concentration Aura',paladin))+
  row('Shaman totems',
   source('manaTideTotems','Mana Tide Totem',party(4,tide?'No assigned cast':'Ruth needs the talent')),
   source('stoneskinTotem','Stoneskin Totem',party(4,'Ruth uses Strength of Earth')))+
  row('Atiesh',
   source('atieshMage','Mage','No mage'),
   source('atieshWarlock','Warlock','No warlock'),
   source('atieshDruid','Druid','No druid'),
   item('atieshPriest','Priest',22631))+
  row('Other gear',
   item('darkspear','Darkspear',12802),
   item('admiralsHat','Admiral’s Hat',10030,0),
   item('headmastersCharge','Headmaster’s Charge',13937))+
  '<h3>Individual</h3>'+
  row('External buffs',
   source('innervates','Innervate','No druid'),
   source('powerInfusions','Power Infusion','No assigned priest cast'),
   source('thorns thornsSpellPower','Thorns','No druid'))+
  '</details>';
}
