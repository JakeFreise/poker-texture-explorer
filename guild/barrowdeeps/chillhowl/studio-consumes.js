// The catalogue is the same snapshot loaded by the local Forever worker.
// Grouping and stat competition follow WoWSims Forever, docs/consumables.md
// and ruling R-0054. Keep this adapter local to Studio.
import {canonicalRecovery,recoveryInfo,runeInfo,validateRecovery} from './studio-runes.js?v=22';
import {cleanUses} from './studio-use-times.js?v=15';
import {priestBuffs} from './studio-coverage.js?v=21';
import {validateSequence} from './studio-potions.js?v=32';
import {catalog,weaponTypes,handTypes} from './consume-catalog.js';
import {tierPack,tierOf} from './studio-tiers.js?v=22';
import {baseGear} from './sim-input.js?v=21';

export const sections=['Essentials','Jujus','Elixirs & scrolls','Weapons','Cooldowns','Other','Seasonal'];
const elixirs={
 '29/0':'strength','99/0':'attack','290/0':'critical','29/1':'agility','29/3':'intellect',
 '29/4':'spirit','29/2':'stamina','34/0':'health','674/1':'armor','85/0':'manaRegen',
 '161/0':'healthRegen','135/126':'healing','13/126':'spell','13/1':'physical',
 '13/2':'holy','13/4':'fire','13/8':'nature','13/16':'frost','13/32':'shadow',
 '22/32':'arthas',Familiar:'familiar'
};
const manual=[
 [12457,'Juju Chill','+15 Frost resistance'],[12455,'Juju Ember','+15 Fire resistance'],
 [12458,'Juju Guile','Intellect · stacking unverified'],[12459,'Juju Escape','Dodge cooldown'],
 [14530,'Heavy Runecloth Bandage','Recently Bandaged'],[11567,'Crystal Spire','Damage reflection']
].map(([id,name,note])=>({id,name,note,planning:true,stats:{},pseudo:{}}));
export const items=new Map([...catalog,...manual].filter(c=>canonicalRecovery(c.id)===c.id).map(item=>[item.id,item]));
export const slots=[];
function add(key,title,section,field='extraIds'){
 const group={key,title,section,field,ids:[]};
 slots.push(group);return group;
}
add('flask','Flask',0,'flaskId');
add('food','Well Fed',0,'foodId');
add('rum','Alcohol',0);
add('zanza','Blasted Lands',0);
add('chili','Chili proc',0);
add('power','Juju Power · Strength',1);
add('might','Juju Might · Attack power',1);
add('flurry','Juju Flurry',1);
for(const row of manual.slice(0,4))add('item'+row.id,row.name,1);
for(const [k,key] of Object.entries(elixirs)){
 if(key==='stamina')continue; // Only Stamina scrolls are present in this snapshot.
 const label=catalog.find(c=>c.groupKey===k||c.groupKey==='scroll '+k).groupName;
 add(key,label==='Shadow Resistance'?'Shadow resistance · Arthas':label,2);
}
// A scroll competes per stat, even when an elixir with the same primary
// stat is equipped. Keep the groups distinct so a multi-stat item can
// still contribute its second bonus. Jujus and Bogling Root bid separately.
const scrollGroups={};
for(const k of ['29/0','29/1','29/2','29/3','29/4','674/1']){
 const key=elixirs[k],label=key[0].toUpperCase()+key.slice(1);
 scrollGroups['scroll '+k]=key==='stamina'?key:'scroll'+label;
 add(scrollGroups['scroll '+k],'Scroll · '+label,2);
}
add('root','Bogling Root',5);
add('main','Main hand · oil or stone',3,'mhImbueId');
add('off','Off hand · oil or stone',3,'ohImbueId');
add('mainClass','Main hand · class imbue',3,'mhWeaponImbueId');
add('offClass','Off hand · class imbue',3,'ohWeaponImbueId');
add('potions','Potion timeline',4,'potions');
add('recovery','Runes, tubers & stones',4,'conjuredId');
add('oil','Oil of Immolation',4);
add('explosive','Explosives',4,'explosiveId');
add('sapper','Sapper charge',4);
add('deflector','Deflectors',4);
add('hit','Holiday hit food',6);
const groupByKey=new Map(slots.map(g=>[g.key,g]));
const byID=new Map();
function groupFor(c){
 if(c.groupKey==='Rum')return 'rum';
 if(c.groupKey==='Zanza')return 'zanza';
 if(c.groupKey==='Hit food')return 'hit';
 if([4,11].includes(c.type))return scrollGroups[c.groupKey]??elixirs[c.groupKey];
 if(c.id===12217)return 'chili';
 if(c.id===12450)return 'flurry';
 if(c.id===12451)return 'power';
 if(c.id===12460)return 'might';
 if(c.id===5206)return 'root';
 if(c.id===8956)return 'oil';
 if(c.holiday)return null;
 return ({1:'potions',2:'flask',3:'food',5:c.separateCD?'sapper':'explosive',6:'main',10:'deflector',12:'recovery',13:'mainClass'})[c.type];
}
for(const c of items.values()){
 const key=groupFor(c)??'item'+c.id;
 const group=groupByKey.get(key)??add(key,c.name,c.holiday?6:5);
 groupByKey.set(key,group);
 group.ids.push(c.id);byID.set(c.id,key);
 if(key==='main'||key==='mainClass')groupByKey.get(key.replace('main','off')).ids.push(c.id);
}
for(const g of slots)g.ids.sort((a,b)=>(items.get(b).lvl??0)-(items.get(a).lvl??0)||a-b);
export const slotFor=key=>groupByKey.get(key);
export const emptyPicks=()=>Array.from({length:7},()=>({}));
export function cleanPicks(value){
 const result=emptyPicks();
 function check(ok){if(!ok)throw Error('Invalid consumables. Choose one listed item per slot for each player.')}
 check(Array.isArray(value)&&value.length===7);
 for(let i=0;i<7;i++){
  const row=value[i];
  check(row&&typeof row==='object'&&!Array.isArray(row));
  for(const [key,value] of Object.entries(row)){
   const id=key==='recovery'?canonicalRecovery(value):value;
   if(key==='autoRecovery'){
    check(value===true);
    result[i].autoRecovery=true;
    continue;
   }
   if(key==='runes'||key==='savedRecovery'){
    const uses=validateRecovery(id,i);
    if(key==='savedRecovery')check(row.autoRecovery===true&&uses.length);
    result[i][key]=uses;
    continue;
   }
   if(key==='uses'){
    result[i].uses=cleanUses(id,i);
    continue;
   }
   if(key==='sequence'){
    check(!row.potions);
    result[i].sequence=validateSequence(id,i);
    continue;
   }
   if(key==='potions'){
    const limit=i<5?4:3;
    check(Array.isArray(id)&&id.length>0&&id.length<=limit&&new Set(id).size===id.length&&
     Array.from(id).every(n=>Number.isInteger(n)&&n>=0&&n<limit));
    result[i].potions=id.slice();
    continue;
   }
   const slot=slotFor(key);
   check(slot&&(id===0||slot.ids.includes(id)));
   result[i][key]=id;
  }
  // An explicit empty schedule is None, including in older healer drafts.
  const {runes,recovery,autoRecovery}=result[i];
  if(autoRecovery)check(!runes&&recoveryInfo(recovery)&&(i>=3||!runeInfo(recovery)));
  if(runes){
   const primary=runes[0]?.id??0;
   check(!runes.length&&i===6||recovery===undefined||recovery===primary||runes.some(r=>r.id===recovery));
   result[i].recovery=primary;
  }
 }
 return result;
}

// Keep custom picks with their tier. Dropping to a cheaper tier must not
// silently keep an expensive flask or a timed item. Only the active picks
// reach the simulation. Sparse saved rows survive draft export and import.
export function setTier(plan,i,value,restore=false){
 const to=tierOf(value)?.id,from=tierOf(plan.kit[i]).id;
 const blank=to==='unconsumed';
 const current=plan.consumables?.[i]??{};
 if(!to||to===from&&(!blank||!restore&&!Object.keys(current).length))return;
 if(Object.keys(current).length){
  plan.storedKits??={};
  plan.storedKits[from]??=emptyPicks();
  plan.storedKits[from][i]=current;
 }
 // Unconsumed is an empty starting point every time. Keep the last
 // custom selection available for an explicit restore or raid undo.
 const target=blank&&!restore?undefined:plan.storedKits?.[to];
 if(plan.consumables||target){
  plan.consumables??=emptyPicks();
  plan.consumables[i]=target?.[i]??{};
 }
 if(target){
  target[i]={};
  if(!target.some(row=>Object.keys(row).length))delete plan.storedKits[to];
  if(!Object.keys(plan.storedKits).length)delete plan.storedKits;
 }
 plan.kit[i]=to;
}

// The actual tier packs are shared with the original planner. Do not infer
// equipped items from the role shopping list, which includes alternatives.
const kits=new Map();
function preset(i,tier){
 const k=tierPack(i,tier);
 if(!kits.has(k)){
  const {pack}=k;
  const picked={},counts={};
  for(const {id,q} of pack){
   const key=byID.get(id);
   if(!key||key==='potions')continue;
   // The paladin's Wizard Oil is packed for a later one-handed tank set.
   if(i===3&&id===20750)continue;
   picked[key]=id;counts[key]=q;
   if(key==='main'&&q>1&&(i===1||i===2))picked.off=id;
  }
  kits.set(k,{picked,counts});
 }
 return kits.get(k);
}
// A selected recovery item without fixed times uses its automatic trigger.
// Unsupported legacy items never create an automatic action or a purchase.
export function recoveryMode(i,item,row={}){
 if(row.runes)return row.runes.length?'manual':'off';
 return recoveryInfo(item)&&!(i<3&&runeInfo(item))?'auto':'off';
}
export function autoRecoveryItem(plan,i){
 const row=plan.consumables?.[i]??{};
 const id=canonicalRecovery(row.recovery??preset(i,plan.kit?.[i]??1).picked.recovery);
 return recoveryMode(i,id,row)==='auto'?id:0;
}
const classIDs=[1,1,1,2,7,5,5],classNames={1:'Warrior',2:'Paladin',4:'Rogue',5:'Priest',7:'Shaman',8:'Mage',9:'Warlock',11:'Druid'};
const masks=(n,b)=>!n||b!=null&&!!(n&(1<<b));
export function unavailable(c,key,gear,i){
 if(c.classAllowlist&&!c.classAllowlist.includes(classIDs[i]))return c.classAllowlist.map(n=>classNames[n]??'Other class').join(' or ')+' only';
 if(key==='recovery'&&!recoveryInfo(c.id))return 'No recovery effect modeled';
 if(['flurry','oil'].includes(key)&&i>=5)return 'No melee use scheduled for this priest';
 if(c.type===12&&runeInfo(c.id)&&i<3)return 'Warriors have no mana';
 if(c.type!==6&&c.type!==13)return '';
 const off=key.startsWith('off'),id=gear[off?15:14],w=weaponTypes[id],h=handTypes[id];
 if(!id&&i===6&&!off)return [20744,20745,20746,20747,20750].includes(c.id)?'':'Ronnie’s weapon type is unknown';
 if(!id)return off?'No off-hand weapon':'No main-hand weapon';
 if(!w||[5,7].includes(w))return w===7?'Shield equipped':'Requires a weapon';
 const sub=[,h===4?1:0,15,13,h===4?5:4,,6,,10,h===4?8:7][w];
 const inv=[,21,13,22,17][h];
 if(!masks(c.weaponSubclassMask,sub)||!masks(c.weaponInventoryTypeMask,inv))return 'Does not fit this weapon';
 return '';
}
const channels=c=>{
 const stats={...c.stats};
 // All crit-elixir channels form one bid. Do not add melee, ranged and spell crit together.
 if(c.pseudo[14]||c.pseudo[15]||c.pseudo[25])stats.crit=c.pseudo[14]??c.pseudo[15]??c.pseudo[25];
 return stats;
};
const competes=c=>c.type===11||(c.type===4&&!c.stacksWithElixirs)||c.countsWithElixirs;
const statNames={0:'Strength',1:'Agility',2:'Stamina',3:'Intellect',4:'healing',5:'spell power',7:'fire power',8:'frost power',9:'holy power',10:'nature power',11:'shadow power',13:'Spirit',14:'attack power',15:'ranged AP',17:'hit rating',18:'crit rating',22:'defense',29:'health',30:'mana',31:'MP5',32:'arcane resist',33:'fire resist',34:'frost resist',35:'nature resist',36:'shadow resist',37:'physical damage',38:'armor',39:'HP5',crit:'crit'};
const bonus=(key,val)=>(val>0?'+':'')+val+(key==='crit'?'%':'')+' '+statNames[key];
const extraText={
 12450:'3% attack speed',12217:'Fire damage proc',8956:'Area fire damage',18262:'+2% melee crit',3824:'Shadow Bolt proc',3829:'Frostbolt proc',
 274273:'+2% hit',274274:'+2% crit',274275:'Reduced enemy dodge',274276:'+2% haste',
 20520:'Mana for health',11951:'Restores health',9421:'Restores health'
};
export function bonuses(c){
 const values=Object.entries(channels(c)).filter(([k,v])=>!(k==='15'&&c.stats[14]===v));
 const parts=values.map(([k,v])=>bonus(k,v));
 if(c.weaponDamage)parts.push('+'+c.weaponDamage+' weapon damage');
 if(c.pseudo[12])parts.push('+'+c.pseudo[12]+'% hit');
 if(c.note||extraText[c.id])parts.push(c.note??extraText[c.id]);
 if(c.holiday)parts.push(c.holiday);
 if(c.requiredProfession===4)parts.push('Engineering '+(c.reqProfRank||''));
 return parts.join(' · ');
}
function offered(gear,i,key,c,selected){
 const locked=unavailable(c,key,gear,i);
 if(locked)return {blocked:locked,partial:'',supersedes:''};
 if(!competes(c))return {blocked:'',partial:'',supersedes:''};
 const lost=[],covered=[],kept=[];
 const stats=Object.entries(channels(c));
 // An already equipped tie belongs to one stable slot. In the picker a
 // candidate needs to beat a worn item, so an equal bonus is greyed out.
 const worn=selected.some(s=>s.key===key&&s.item.id===c.id);
 const order=worn?slotFor(key).order:Infinity;
 for(const [k,v] of stats){
  // Raid buffs replace the competing stat, not the entire mixed elixir.
  const source=priestBuffs[k];
  let best=source?.amount??0,name=source?.name,winner=-1;
  for(const other of selected){
   if(other.key===key||!other.bids)continue;
   const amount=other.bids[k]??0;
   if(amount>best||amount===best&&other.order<winner){
    best=amount;name=other.item.name;winner=other.order;
   }
  }
  if(best>v||best===v&&winner<order)lost.push(statNames[k]+' covered by '+name);
  else{
   if(best>0&&best<v)covered.push(statNames[k]+' from '+name);
   if(k!=='15'||c.stats[14]!==v)kept.push(bonus(k,v));
  }
 }
 const all=lost.length>0&&lost.length===stats.length;
 return {blocked:all?lost.join(' · '):'',partial:all||!lost.length?'':lost.concat(kept.length?['Applies '+kept.join(' · ')]:[]).join(' · '),supersedes:[...new Set(covered)].join(', ')};
}
slots.forEach((g,j)=>{g.order=j});
export function loadout(draft,i){
 const base=preset(i,draft.kit?.[i]??1),overrides=draft.consumables?.[i]??{},gear=draft.gear?.[i]??baseGear(i);
 const selected=[];
 for(const group of slots){
  if(group.key==='potions')continue;
  const id=canonicalRecovery(overrides[group.key]??base.picked[group.key]);
  if(!id)continue;
  if(group.key==='recovery'&&(overrides.runes?.length===0||!recoveryInfo(id)))continue;
  const item=items.get(id);
  const row={key:group.key,order:group.order,item,quantity:Object.hasOwn(overrides,group.key)?1:base.counts[group.key]??1};
  if(group.key==='main')row.quantity=1;
  if(group.key==='recovery'&&overrides.runes?.length){
   row.quantity=overrides.runes.filter(r=>canonicalRecovery(r.id)===id).length;
  }
  if(Object.hasOwn(overrides,group.key)&&i<5){
   if(id===12450)row.quantity=4;
   if(id===8956)row.quantity=10;
  }
  if(overrides.uses?.[group.key])row.quantity=overrides.uses[group.key].length;
  if(competes(item)&&!unavailable(item,group.key,gear,i))row.bids=channels(item);
  selected.push(row);
 }
 const options=(key,id)=>offered(gear,i,key,items.get(canonicalRecovery(id)),selected);
 for(const row of selected)Object.assign(row,options(row.key,row.item.id));
 return {selected,options,overrides,base:base.picked,unconsumed:draft.kit?.[i]==='unconsumed'};
}
export function consumableStats(draft,i){
 const sums={},strongest={};
 for(const {item,bids,blocked} of loadout(draft,i).selected){
  if(blocked||item.planning)continue;
  if(bids){
   for(const [k,v] of Object.entries(item.stats))strongest[k]=Math.max(strongest[k]??0,v);
  }else for(const [k,v] of Object.entries(item.stats))sums[k]=(sums[k]??0)+v;
 }
 for(const [k,source] of Object.entries(priestBuffs)){
  if(strongest[k]<=source.amount)delete strongest[k];
 }
 for(const [k,v] of Object.entries(strongest))sums[k]=(sums[k]??0)+v;
 return sums;
}

// Additional utility calls have no scheduled use on the Chillhowl clock.
// Keep them in the pack without passing invented casts into the worker.
export const packOnly=c=>!!(c.planning||[5,10].includes(c.type)||(c.type===12&&!runeInfo(c.id))||[1400,4945].includes(c.id));
export function timedOverrides(overrides,i,shopping,kit){
 if(i>=5||!overrides)return;
 for(const [key,id,j,qty] of [['oil',8956,0,10],['flurry',12450,1,4]]){
  if(!Object.hasOwn(overrides,key))continue;
  shopping.slots[id]=overrides[key];
  kit[j]=overrides[key]?qty:0;
 }
}

// Only rebuild the changed player's picks. Preserve the independently
// scheduled potion doses and timed APL actions supplied by support().
export function applyPicks(job,plan){
 const {slot:i,s}=job,overrides=plan.consumables?.[i]??{};
 const gear=plan.members[i].build.gear,original=baseGear(i);
 const changedWeapon=gear[14]!==original[14]||gear[15]!==original[15];
 const empty=plan.kit?.[i]==='unconsumed';
 if(empty||changedWeapon||Object.keys(overrides).length){
  const draft={consumables:plan.consumables,kit:plan.kit??plan.shopping.map(r=>r.tier),gear:plan.members.map(m=>m.build.gear)};
  const {selected,base}=loadout(draft,i);
  const affected=new Set(Object.keys(overrides));
  if(overrides.runes)affected.add('recovery');
  if(empty){
   affected.add('recovery');
   s.skipped=[];
  }
  // A new multi-stat item can cover every bonus from an inherited elixir
  // in another slot. Partial winners must remain in the request.
  const handEdit=changedWeapon||affected.has('main')||affected.has('off');
  for(const row of selected){
   // A tier may pack two stones even when the second hand is empty.
   const pairedHand=handEdit&&(row.key==='main'||row.key==='off');
   if(row.blocked&&(row.bids||pairedHand))affected.add(row.key);
  }
  for(const key of affected){
   // A toggle with timed casts already went through the shared kit builder.
   if(['flurry','oil','potions','sequence','uses','runes','autoRecovery','savedRecovery'].includes(key))continue;
   // A manual timeline displaces any automatic use, even if the first
   // scheduled item is a heal or the timeline is explicitly empty.
   const row=key==='recovery'&&overrides.runes?null:selected.find(x=>x.key===key);
   const next=row&&!row.blocked&&!packOnly(row.item)?row.item:null;
   const slot=slotFor(key),c=s.consumes;
   const before=slot.field==='extraIds'?[...c.elixirIds,...c.extraIds].find(id=>slot.ids.includes(id)):c[slot.field];
   if(before===next?.id)continue;
   if(before){
    if(slot.field==='extraIds'){
     c.elixirIds=c.elixirIds.filter(id=>id!==before);
     c.extraIds=c.extraIds.filter(id=>id!==before);
    }else delete c[slot.field];
    // The hand fields are independent, but the summary lists each item
    // once. Keep its entry until the last use has been removed.
    const index=s.ids.indexOf(before);
    if(index>=0&&!Object.values(c).flat().includes(before)){
     s.ids.splice(index,1);s.included.splice(index,1);
    }
   }
   if(next){
    if(next.type===11)c.elixirIds.push(next.id);
    else if(slot.field==='extraIds')c.extraIds.push(next.id);
    else c[slot.field]=next.id;
    if(!s.ids.includes(next.id)){s.ids.push(next.id);s.included.push(next.name)}
   }
   if(base[key])s.skipped=s.skipped.filter(name=>name!==items.get(base[key]).name);
  }
 }
 // APLs such as Ruth's can consume a selected conjured item early. Register
 // scheduled runes as explicit extras instead. withTiming adds their casts
 // ahead of the preset, and WoWSims enforces the shared recovery cooldown.
 // Healthstones and tubers are replayed separately on the HP timeline.
 for(const use of overrides.runes??[]){
  const id=canonicalRecovery(use.id),at=use.at;
  if(!runeInfo(id))continue;
  if(!s.timing[id]){
   s.consumes.extraIds.push(id);
   if(!s.ids.includes(id)){s.ids.push(id);s.included.push(items.get(id).name)}
  }
  (s.timing[id]??=[]).push(at);
 }
 // The opener's Gift debuff is shared, but its wearer owns the proc.
 const opener=plan.raid.opener;
 const gift=plan.consumables?.[opener]?.arthas;
 if(gift!==undefined&&i!==opener){
  if(gift===9088)s.debuffs.giftOfArthas=true;
  else delete s.debuffs.giftOfArthas;
 }
}
