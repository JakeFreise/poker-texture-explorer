// WoWSims Forever 68bc0878, item DB 052e1a55. Spells 27869 and 16666
// share recovery category 1153, independent of potion category 4. Use
// base amounts for Ronnie, whose personal Shadow modifiers are unknown.
export const runeCooldown=120,runeLimit=5;
// Attackers run a stationary 240s reference. Ronnie follows the full replay.
export const runeHorizon=i=>i===6?600:240;
export const maxRunes=i=>runeHorizon(i)/runeCooldown;
// Older drafts used a second item ID for the same roll and cooldown.
// Normalize on input so simulation, pricing and saved plans all use one ID.
export const canonicalRecovery=id=>id===12662?20520:id;
const runes=[{id:20520,name:'Dark Rune',mana:[900,1500],health:[600,1000]}];
export const runeIDs=runes.map(r=>r.id);
export const runeInfo=id=>runes.find(r=>r.id===canonicalRecovery(id))??null;

// These share category 1153 with mana runes. Healthstone healing comes
// from the bundled engine's BaseHealing logs (including talent variants).
// Distinct item IDs can have identical names and amounts in Forever.
const tuber={id:11951,name:'Whipper Root Tuber',heal:[875,1125]};
const stones=[
 [9421,'Major Healthstone',1800],[19013,'Major Healthstone',1800],[19012,'Major Healthstone',1650],
 [5510,'Greater Healthstone',1200],[19011,'Greater Healthstone',1200],[19010,'Greater Healthstone',1100],
 [5509,'Healthstone',750],[19009,'Healthstone',750],[19008,'Healthstone',688],
 [5511,'Lesser Healthstone',375],[19007,'Lesser Healthstone',375],[19006,'Lesser Healthstone',344],
 [5512,'Minor Healthstone',150],[19005,'Minor Healthstone',150],[19004,'Minor Healthstone',138]
].map(([id,name,n])=>({id,name,heal:[n,n]}));
const recovery=new Map([...runes,tuber,...stones].map(item=>[item.id,item]));
export const recoveryIDs=[...recovery.keys()];
export const recoveryInfo=id=>recovery.get(canonicalRecovery(id))??null;

// The saved "runes" array is now the whole recovery timeline. Only mana
// attackers' runes are constrained by the stationary WoWSims horizon.
export function validateRecovery(value,i=6){
 if(!Number.isInteger(i)||i<0||i>6)throw Error('Choose a raider for recovery items.');
 if(!Array.isArray(value)||value.length>runeLimit)throw Error('Choose up to five runes, Healthstones or tubers.');
 const carried=new Set();
 const rows=Array.from(value,row=>{
  const id=canonicalRecovery(row?.id),at=row?.at,info=recoveryInfo(id);
  if(!info)throw Error('Choose a rune, Healthstone or Whipper Root Tuber.');
  if(info.mana&&i<3)throw Error('Invalid consumables. Only mana users can schedule runes.');
  const end=info.mana?runeHorizon(i):600;
  if(!Number.isInteger(at)||at<0||at>=end)
   throw Error('Choose a whole second from 0 to '+(end-1)+' for '+info.name+'.');
  if(info.heal&&id!==tuber.id){
   if(carried.has(id))throw Error('Each unique Healthstone can be used once. Choose another item.');
   carried.add(id);
  }
  return {id,at};
 }).sort((a,b)=>a.at-b.at);
 if(rows.some(({at},j)=>j>0&&at-rows[j-1].at<runeCooldown))
  throw Error('Runes, Healthstones and tubers share a 120s cooldown.');
 return rows;
}

// Times are whole seconds from pull.
export function validateRunes(value,i=6){
 if(!Number.isInteger(i)||i<3||i>6)throw Error('Only mana users can schedule runes.');
 if(!Array.isArray(value)||value.length>maxRunes(i))
  throw Error(i===6?'Choose up to five runes for Ronnie.':'Choose up to two runes for the 240s WoWSims run.');
 const rows=validateRecovery(value,i);
 if(rows.some(r=>!runeInfo(r.id)))throw Error('Choose a Dark Rune.');
 return rows;
}
