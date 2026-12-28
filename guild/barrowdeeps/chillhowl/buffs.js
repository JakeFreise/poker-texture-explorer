// WoWSims Forever proto/buffs.proto and ConsumesSpec, matched to the
// Forever consumable catalogue. All inputs are actual packed items, never
// their turn-in materials, their prices or our old hand-estimated DPS gains.
import {quote} from './engine.js?v=walls1';
import {partyOf} from './calibrate.js?v=19';
import {defaultRaid,raidActions,raidPhase,resolveTwenty} from './raid-cues.js?v=19';

const flasks=new Set([13510,13511,13512,13513,274273,274274,274275,274276]);
const foods=new Set([249870,250081,13933,250071,250070,250068,250069,250072,250067]);
const elixirs=new Set([250329,250341,250333,3826,9088,247755,13452,9264,6373,21546,250343,13454,
 250348,12820,3388,3382,250340,250339,250332,250331,250330,9155,250342,247754,250335,250334,
 3825,9187,8949,3390,9206,250349,3391,250347,250346,250345]);
const extras=new Set([12451,12460,21151,21114,20709,12217,8411,8410,8423,8424]);
const stones=new Set([18262,12404,7964]);
const oils=new Set([20747,20750,20746,20744,20745]);
const potion=new Set([13456,13444,13442,250955]);
const active=new Map([['oilofimmolation',8956],['jujuflurry',12450],['frostprotection',13456],
 ['majormanapotion',13444],['mightyrage',13442],['potionofbeastslaying',250955]]);

function packed(plan,slot){
 if(slot<0)return [];
 const row=plan.shopping?.[slot]??{};
 return quote({player:slot,tier:row.tier??1,optional:!!(row.extras??1),slots:row.slots,
   recovery:row.recovery}).pack;
}

// The fixed stationary benchmark puts 20% at 192s. Never feed a previously
// forecast kill back into the sim. The real clock still follows modeled HP.
function scheduled(plan,i,raid,pack){
 raid=resolveTwenty(raid,192);
 let tank=raid.opener,handoff=0;
 for(const q of raid.phases){
  if(q.tank!==tank&&q.tank>=0)handoff=q.end+q.lag;
  tank=q.tank;
 }
 let execute=Math.max(192,handoff+raid.secure);
 while(execute<240&&raidPhase(raid,execute).out)execute++;
 if(execute>=240||tank<0)execute=null;
 // Even if a kit was edited just now, follow the active package size.
 const kits=plan.script.kits.slice(),s=plan.members[i].slot;
 const remaining=new Map(pack.map(r=>[r.id,r.q]));
 if(s>=0)kits[s]=[8956,12450,13442,13456,13444].map(id=>remaining.get(id)??0);
 const timed={...plan,raid,script:{...plan.script,kits}};
 const timing={};
 const add=(id,at)=>{
  if(!(remaining.get(id)>0))return;
  if((id===13442&&s>2)||(id===13444&&s<3))return;
  (timing[id]??=[]).push(at);
  remaining.set(id,remaining.get(id)-1);
 };
 for(const use of raid.potions[i])if(use.at<0)add(use.id,use.at);
 for(const m of raidActions(timed,{kill:240,handoff,execute}))
  if(m.i===i&&(m.kind==='pot'||m.kind==='buff')&&active.has(m.k))add(active.get(m.k),m.t);
 return timing;
}

export function support(plan,i){
 const members=plan.members,s=members[i].slot,raid=plan.raid??defaultRaid(plan);
 const pack=packed(plan,s),group=partyOf(members[i],i);
 const has=(...slots)=>members.some(m=>slots.includes(m.slot));
 const near=slot=>members.some((m,k)=>m.slot===slot&&partyOf(m,k)===group);
 const raidBuffs={campEnchantedLute:true,campChair:true,campIncenseCandle:true,campFishBowl:true,campManaWell:true};
 const partyBuffs={},buffs={},debuffs={};
 // Scope follows Forever, including the raidwide totems. Assume range, the
 // five planned camp features, trainer ranks and the listed blessing split.
 if(has(0,1,2)){raidBuffs.battleShout=1;debuffs.sunderArmor=true}
 // Every priest can supply both prayers, regardless of spec or party.
 // Imported players may have only a class in their role, with no roster slot.
 if(has(5,6)||members.some(m=>/\bpriest\b/i.test(m.role)))
  Object.assign(raidBuffs,{powerWordFortitude:true,prayerOfSpirit:true});
 if(has(4))Object.assign(raidBuffs,{strengthOfEarthTotem:1,windfuryTotem:true,frostResistanceTotem:true});
 if(near(4))partyBuffs.manaSpringTotem=1;
 if(near(3))partyBuffs.devotionAura=true;
 if(has(3)&&s>=0)buffs[s<5?'greaterBlessingOfMight':'greaterBlessingOfWisdom']=1;
 // Approximate the opener's debuff for teammates. The wearer has their
 // own proc in WoWSims. Never apply a second permanent copy on the wearer.
 const opener=members[raid.opener]?.slot??-1;
 if(i!==raid.opener&&packed(plan,opener).some(x=>x.id===9088))debuffs.giftOfArthas=true;
 const timing=scheduled(plan,i,raid,pack);
 const consumes={elixirIds:[],extraIds:[],potions:[]},included=[],skipped=[],ids=[];
 for(const {id,name,q} of pack){
  if(flasks.has(id))consumes.flaskId=id;
  else if(foods.has(id))consumes.foodId=id;
  else if(elixirs.has(id))consumes.elixirIds.push(id);
  else if(extras.has(id))consumes.extraIds.push(id);
  else if(stones.has(id)){
   consumes.mhImbueId=id;
   if(q>1&&(s===1||s===2))consumes.ohImbueId=id;
  }else if(oils.has(id)&&s!==3)consumes.mhImbueId=id; // Ret's oil is reserved for the shield swap.
  else if(potion.has(id)&&timing[id])consumes.potions.push(id);
  else if((id===12450||id===8956)&&timing[id])consumes.extraIds.push(id);
  else if((id===12662||id===20520)&&s>=3)consumes.conjuredId=id;
  else{skipped.push(name);continue}
  ids.push(id);included.push(name);
 }
 return {raidBuffs,partyBuffs,buffs,debuffs,consumes,included,skipped,ids,timing};
}

// Replace the preset's potion placeholders with explicit doses. The APL
// casts them on its first legal action at/after the requested time.
export function withTiming(rotation,{timing}){
 const cast=itemId=>({castSpell:{spellId:{itemId}}});
 const prep=[],priority=[];
 const keep=x=>{
  const action=x.action?.castSpell?.spellId;
  return !action||(!potion.has(action.itemId)&&![8956,12450,250954,250937].includes(action.itemId)
    &&![24,25,26,'OtherActionResourcePotion','OtherActionDefensivePotion','OtherActionOffensivePotion'].includes(action.otherId));
 };
 for(const [key,times] of Object.entries(timing)){
  const id=Number(key);
  for(const t of times)if(t<0)prep.push({action:cast(id),doAtValue:{const:{val:t+'s'}}});
  const schedule=times.filter(t=>t>=0).map(t=>t+'s').join(', ');
  if(schedule)priority.push({action:{schedule:{schedule,innerAction:cast(id)}}});
 }
 prep.sort((a,b)=>parseFloat(a.doAtValue.const.val)-parseFloat(b.doAtValue.const.val));
 const groups=(rotation.groups??[]).map(g=>({...g,actions:g.actions.filter(keep)}));
 return {...rotation,groups,prepullActions:[...prep,...(rotation.prepullActions??[]).filter(keep)],
   priorityList:[...priority,...(rotation.priorityList??[]).filter(keep)]};
}
