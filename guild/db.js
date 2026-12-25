// WoWSims Forever uses its full UI database for item selection. The WASM API
// accepts a narrower SimDatabase and rejects unknown JSON fields.
// Schema and class rules: github.com/wowsims/forever, proto/db.proto,
// sim/core/character_constants.go and ui/sim/proto/{gear,proto_migration}.ts.
const itemKeys='id name type armorType weaponType handType rangedWeaponType qualityModifier weaponSpeed setName setId scalingOptions itemEffects limitCategory unique pseudoStats classAllowlist spellSchool limitQuantity'.split(' ');
const enchantKeys='effectId name type enchantEffects enchantType extraTypes weaponDamage procKind unitStats'.split(' ');
const pick=(row,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(row,k)).map(k=>[k,row[k]]));
const index=new WeakMap();
const byId=rows=>new Map((rows??[]).map(r=>[r.id,r]));
function catalog(db){
 if(!index.has(db)){
  if(!Array.isArray(db?.items)||!db.items.length)throw Error('WoWSims item database is unavailable.');
  index.set(db,{item:byId(db.items),suffix:byId(db.randomSuffixes),consume:byId(db.consumables),effect:byId(db.spellEffects)});
 }
 return index.get(db);
}
const types=[1,2,3,4,5,6,7,8,9,10,11,11,12,12,13,13,14];
const slots=['head','neck','shoulders','back','chest','wrists','hands','waist','legs','feet','ring 1','ring 2','trinket 1','trinket 2','main hand','off hand','ranged / relic'];
const classes={ClassWarrior:1,ClassPaladin:2,ClassPriest:5,ClassShaman:7};
const skills={
 1:{armor:4,weapons:[1,2,3,4,5,6,7,8,9],ranged:[1,2,3,4]},
 2:{armor:4,weapons:[1,4,5,6,7,9],ranged:[7]},
 5:{armor:1,weapons:[2,4,5,8],ranged:[5]},
 7:{armor:3,weapons:[1,2,3,4,5,7,8],ranged:[8]}
};
export function gearLabels(db,gear){
 const {item}=catalog(db);
 return gear.map(entry=>{
  const id=typeof entry==='number'?entry:entry?.id;
  return id?(item.get(id)?.name||'Unknown item #'+id):'Empty';
 });
}
function enchantFits(row,item){
 if(row.type!==item.type&&!row.extraTypes?.includes(item.type))return false;
 if(row.enchantType===1&&item.handType!==4)return false;
 if(row.enchantType===4&&item.weaponType!==8)return false;
 if((row.enchantType===2)!==(item.weaponType===7))return false;
 if((row.enchantType===5)!==(item.weaponType===5))return false;
 if(row.type===14&&![1,2,3].includes(item.rangedWeaponType))return false;
 return true;
}
function collectGear(db,player){
 const {item,suffix}=catalog(db);
 const id=classes[player.class]??player.class,skill=skills[id];
 const worn=player.equipment?.items;
 if(!Array.isArray(worn)||worn.length!==17)throw Error('Include 17 gear slots, even the empty ones.');
 const items=new Set(),enchants=new Set(),randomSuffixes=new Set(),levels=new Set();
 function addSet(set,primary){
  const unique=new Set(),categories=new Map();
  for(const [slot,spec] of set.entries()){
   if(!spec?.id)continue;
   const row=item.get(spec.id);
   if(!row?.scalingOptions?.[0])throw Error('Unknown WoWSims item #'+spec.id+' in '+slots[slot]+'.');
   if(row.type!==types[slot]||(slot===14&&row.handType===3)||(slot===15&&![2,3].includes(row.handType)))
    throw Error(row.name+' does not fit '+slots[slot]+'.');
   if(skill&&((row.classAllowlist?.length&&!row.classAllowlist.includes(id))||
    (row.type!==4&&row.armorType>skill.armor)||(row.type===13&&!skill.weapons.includes(row.weaponType))||
    (row.type===14&&!skill.ranged.includes(row.rangedWeaponType))||
    (slot===15&&id!==1&&![5,7].includes(row.weaponType))))
    throw Error(row.name+' cannot be equipped by this class in '+slots[slot]+'.');
   if(primary&&slot===15&&item.get(set[14]?.id)?.handType===4)throw Error('Clear the off hand before using a two-handed weapon.');
   if(primary&&slot===15&&!set[14]?.id)throw Error('Equip a main-hand weapon first.');
   if(row.unique&&unique.has(row.id))throw Error(row.name+' is unique.');
   unique.add(row.id);
   if(row.limitCategory){
    const count=(categories.get(row.limitCategory)||0)+1;
    if(count>(row.limitQuantity||1))throw Error('Too many items in the same category as '+row.name+'.');
    categories.set(row.limitCategory,count);
   }
   if(spec.enchant){
    const enchant=db.enchants?.find(e=>e.effectId===spec.enchant&&enchantFits(e,row));
    if(!enchant)throw Error('Check enchant #'+spec.enchant+' on '+row.name+'.');
    enchants.add(enchant);
   }
   if(spec.randomSuffix){
    const rand=suffix.get(spec.randomSuffix);
    if(!rand||!row.randomSuffixOptions?.includes(spec.randomSuffix))throw Error('Check suffix #'+spec.randomSuffix+' on '+row.name+'.');
    randomSuffixes.add(rand);
   }
   items.add(row);
   levels.add(row.scalingOptions[0].ilvl);
  }
 }
 addSet(worn,true);
 if(player.itemSwap?.items?.length)addSet(player.itemSwap.items,false);
 return {items,enchants,randomSuffixes,levels};
}
export function validateGear(db,player){
 collectGear(db,player);
 return true;
}
export function buildDatabase(db,player,{partyBuffs,debuffs}={}){
 const {items,enchants,randomSuffixes,levels}=collectGear(db,player);
 const {item,consume,effect}=catalog(db);
 const extras=[...(partyBuffs?.darkspear?[12802]:[]),...(debuffs?.armorShatter?[12798]:[]),...(debuffs?.punctureArmor?[13204,13286,9485]:[])];
 for(const id of extras)if(item.has(id))items.add(item.get(id));
 const consumables=new Set(),spellEffects=new Set();
 for(const cid of Object.values(player.consumables??{}).flat()){
  if(!cid||typeof cid!=='number')continue;
  const c=consume.get(cid);
  if(!c)throw Error('Unknown WoWSims consumable #'+cid+'.');
  consumables.add(c);
  for(const eid of c.effectIds??[])if(effect.has(eid))spellEffects.add(effect.get(eid));
 }
 return {
  items:Array.from(items,row=>pick(row,itemKeys)),
  enchants:Array.from(enchants,row=>pick(row,enchantKeys)),
  randomSuffixes:[...randomSuffixes],
  itemEffectRandPropPoints:(db.itemEffectRandPropPoints??[]).filter(row=>levels.has(row.ilvl)),
  consumables:[...consumables],spellEffects:[...spellEffects]
 };
}
