// WoWSims Forever debugFirstIteration labels use 1-based raid positions with
// five slots per party, even when the metrics compact away vacant positions.
// Keep only APL starts, identifiable triggered casts and actual aura changes.
const event=/^\[(-?\d+(?:\.\d+)?)\] \[(Target 1|[^\]\n]+ \(#(\d+)\))\] (Casting |Completed cast |Aura (?:gained|refreshed|faded): )?\{(Spell|Item)ID: (\d+)(?:, Tag: (-?\d+))?\}([^\n]*)/gm;
const auraKind={'Aura gained: ':'gain','Aura refreshed: ':'refresh','Aura faded: ':'fade'};
const triggers=new Map([
 [10610,'Windfury Totem'],[439440,'Windfury Weapon'],[15851,'Dragonbreath Chili'],
 [11374,'Gift of Arthas'],[9782,'Mithril Shield Spike'],[20424,'Seal of Command'],
 [25713,'Seal of Righteousness'],[27655,'Flame Lash'],[1323968,'Gore Drinker']
]);

// Several enchants, consumes and item effects have no spell icon. Use the
// database's own effect names, and leave unknown IDs visible for inspection.
function names(db){
 const spells=new Map([[15258,'Shadow Weaving'],[1300240,'Cloud of Chained Essence'],...triggers]);
 const items=new Map();
 for(const item of db.itemIcons??[])items.set(item.id,item.name);
 for(const group of [db.items,db.consumables,db.enchants]){
  for(const item of group??[]){
   if(item.id)items.set(item.id,item.name);
   for(const effect of item.itemEffects??item.enchantEffects??[]){
    if(effect.buffId)spells.set(effect.buffId,effect.buffName?.replace(/ \(\d+\)$/,'')||item.name);
   }
  }
 }
 for(const spell of db.spellIcons??[])spells.set(spell.id,spell.name);
 return {spells,items};
}

// APL starts and aura applications do not establish what damage actually
// landed. Keep the engine's individual hits, including ticks and autoattacks,
// only when the source is a roster player and the recipient is the boss.
const damageLine=/^\[(-?\d+(?:\.\d+)?)\] \[[^\]\n]+ \(#(\d+)\)\] \[Target 1\] \{(Spell|Item|Other)ID: (\d+)(?:, Tag: (-?\d+))?\} ([A-Za-z ]+) for (\d+(?:\.\d+)?) damage\b/gm;
export function raidHits(db,logs,slots,duration=240){
 if(!logs)return [];
 const {spells,items}=names(db),hits=[];
 for(const [,stamp,position,type,idText,tag,outcome,amount] of logs.matchAll(damageLine)){
  const index=Number(position)-1,t=Number(stamp)||0,damage=Number(amount),id=Number(idText);
  const slot=slots[Math.floor(index/5)]?.[index%5];
  // Timestamps are rounded to hundredths, including the final swing.
  if(!Number.isInteger(slot)||slot<0||t<0||t>duration||!Number.isFinite(damage)||damage<=0)continue;
  const row={t,slot,kind:'hit',damage,outcome};
  if(type==='Other'){
   const hand=tag==='14'?' (MH)':tag==='15'?' (OH)':'';
   row.name=id===3?'Melee'+hand:'Other #'+id;
  }else{
   const spell=type==='Spell';
   row[spell?'spellId':'itemId']=id;
   row.name=(spell?spells:items).get(id)||type+' #'+id;
  }
  hits.push(row);
 }
 return hits.sort((a,b)=>a.t-b.t);
}

export function raidEvents(db,logs,slots,duration=240){
 if(!logs)return [];
 const {spells,items}=names(db),events=[];
 let active=false,completed=null;
 for(const [,stamp,unit,position,verb,type,idText,tag,detail] of logs.matchAll(event)){
  const t=Number(stamp)||0,id=Number(idText),index=Number(position)-1;
  const slot=unit==='Target 1'?-1:slots[Math.floor(index/5)]?.[index%5];
  if(!Number.isInteger(slot)||t>=duration)continue;
  // Omit the initial zero-time stat snapshot, synthetic provider buffs
  // (tag -1), Heroic Strike queues, and the forced teardown at fight end.
  if(t!==0||verb==='Casting '||verb==='Completed cast ')active=true;
  if(!active||tag==='-1'||(id===11567&&tag==='1'))continue;
  const spell=type==='Spell';
  if(verb==='Completed cast '){
   completed=slot>=0?{slot,t,id,type}:null;
   continue;
  }
  if(!verb){
   // Absorb amounts are logged as player "stacks" too. Only annotate
   // debuff applications on the boss, not those shield HP or charge ticks.
   if(slot===-1&&spell){
    const stacks=detail.match(/^ stacks: \d+ --> (\d+)/),last=events.at(-1);
    if(stacks&&+stacks[1]>0&&last?.slot===-1&&last.t===t&&last.spellId===id&&
       (last.kind==='gain'||last.kind==='refresh'))last.stacks=+stacks[1];
   }
   continue;
  }
  let kind=auraKind[verb];
  if(verb==='Casting '){
   if(slot<0)continue;
   if(/ APL: (?:priority|prepull) /.test(detail))kind='cast';
   else if(spell&&triggers.has(id))kind='proc';
   else continue;
  }
  const name=(spell?spells:items).get(id)||type+' #'+id;
  const row={t,slot,kind,name,[spell?'spellId':'itemId']:id};
  // Only link applications to the immediately preceding matching completion.
  // Multiple allies may gain one Battle Shout. Delayed talent procs such as
  // Shadow Weaving lack a caster in the log, so never guess their source.
  if((kind==='gain'||kind==='refresh')&&completed?.t===t&&completed.type===type&&completed.id===id&&completed.slot!==slot)
   row.sourceSlot=completed.slot;
  events.push(row);
 }
 return events.sort((a,b)=>a.t-b.t);
}
