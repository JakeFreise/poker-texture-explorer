import {inventory} from './studio-gear.js?v=28';
import {defaults} from './survival.js?v=32';
import {editRotation,rotationPanel} from './ronnie-view.js?v=32';
import {baseStats,castCost,castLength,healAmount,spell,spellLabel,renewID} from './ronnie.js?v=27';
import {priestMana} from './priest-buffs.js?v=32';
import {items,enchants,types,exampleSet,replaceItem,cleanArmory,healerEffects,adjustedShield} from './healer-model.js?v=21';

const slots=['Head','Neck','Shoulders','Back','Chest','Wrists','Hands','Waist','Legs','Feet','Ring 1','Ring 2','Trinket 1','Trinket 2','Main hand','Off hand','Wand'];
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const n=v=>Math.round(v).toLocaleString('en-US');
const signed=v=>(v>0?'+':'')+n(v);
const button=(key,text,css='link')=>'<button type="button" class="'+css+'" data-equip="'+key+'">'+text+'</button>';
const option=(value,name,selected)=>'<option value="'+value+'"'+(selected?' selected':'')+'>'+esc(name)+'</option>';
const select=(key,label,options)=>'<label class="label">'+label+'<span class="select"><select class="field" data-equip="'+key+'">'+
 options+'</select><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2"/></svg></span></label>';
const openHealing='<button type="button" class="btn full" data-act="view:healing">Edit timed casts, shields &amp; mana →</button>';
const setOf=draft=>draft.ronnie?.armory??exampleSet;
const fxOf=draft=>healerEffects(draft.ronnie?.armory,draft.talents?.[6]);
const statLine=row=>[['healing','healing'],['int','Intellect'],['spirit','Spirit'],['mana','mana'],['mp5','MP5']]
 .filter(([key])=>row[key]).map(([key,name])=>signed(row[key])+' '+name).join(' · ');
const description=row=>[row.handType===4?'Two-hand':row.handType===3?'Off hand':row.handType?'One-hand':'',statLine(row)].filter(Boolean).join(' · ');
const state={slot:14,open:false,filter:'',choice:0};

export function healerSummary(draft){
 const {pool,mp5,fixed}=priestMana(draft);
 return (fixed?'Fixed':'Est.')+' '+n(pool)+' mana · '+mp5+' MP5 · '+signed(fxOf(draft).power)+' healing vs. example';
}
function metrics(draft){
 const fx=fxOf(draft);
 const estimate=id=>{
  const amounts=spell(id).amounts;
  const mean=amounts.reduce((s,v)=>s+healAmount(id,v,fx),0)/amounts.length;
  return '<div class="apart wrap"><span>'+spellLabel(id)+'</span><b>'+n(mean)+(id===renewID?' per tick':'')+' · '+castCost(id,fx)+' mana</b></div>';
 };
 return '<div class="note"><div class="mini">Estimated before overheal</div>'+
  estimate(10917)+estimate(10965)+estimate(renewID)+
  '<div class="apart wrap"><span>Power Word: Shield</span><b>'+n(adjustedShield(draft.survival?.absorb??defaults.absorb,fx))+' absorb</b></div></div>'+
  (priestMana(draft).fixed?'<p class="tiny glow">Fixed mana overrides gear and talent changes to the pool and MP5. '+button('estimate','Use estimated mana')+'</p>':'');
}
function modelNotes(){
 return '<details class="tiny"><summary>How the estimate works</summary>'+
  '<p>Gear changes use Intellect, mana, MP5 and healing power. Only gear Spirit counts for Meditation and Spiritual Guidance. Mental Strength scales Intellect.</p>'+
  '<p>Healing uses the logged ranks and their spell coefficients. Spiritual Healing, Improved Renew, Twin Disciplines and the expected effect of Holy Specialization scale the samples. Improved Power Word: Shield adjusts absorption.</p>'+
  '<p>Improved Healing, Mental Agility and Soul Warding change mana costs relative to the example. Soul Warding shortens the shield cooldown. Divine Fury adjusts Heal and Greater Heal timing. Prayer of Mending requires its talent.</p>'+
  '<p>Other talents, set bonuses, random suffixes, procs and item activations have no additional effect in this replay.</p></details>';
}
function allowed(set){
 try{cleanArmory(set);return true}catch{return false}
}
const enchantSet=(set,slot,id)=>({...set,enchants:set.enchants.map((v,j)=>j===slot?id:v)});
function enchantPicker(set,slot){
 if(!set.gear[slot])return '';
 const opts=enchants.filter(e=>(types[slot]===e.type||e.extraTypes.includes(types[slot]))&&allowed(enchantSet(set,slot,e.effectId)));
 if(!opts.length)return '';
 return select('enchant','Enchant',option(0,'None',!set.enchants[slot])+opts.map(e=>
  option(e.effectId,e.name+' · '+statLine(e),set.enchants[slot]===e.effectId)).join(''));
}
function preview(draft,id){
 const current=setOf(draft),next=replaceItem(current,state.slot,id);
 const plan={...draft,ronnie:{...draft.ronnie,armory:next}};
 const before=priestMana(draft),after=priestMana(plan);
 const warning=(current.gear[15]&&!next.gear[15]?'Removes off hand. ':'')+(current.enchants[state.slot]?'Removes enchant.':'');
 return '<b>'+esc(items.get(id).name)+'</b><br>'+description(items.get(id))+
  '<br>Change · '+signed(fxOf(plan).power-fxOf(draft).power)+' healing · '+signed(after.pool-before.pool)+' mana · '+signed(after.mp5-before.mp5)+' MP5'+
  (warning?'<br><span class="glow">'+warning+'</span>':'');
}
function choices(draft){
 const set=setOf(draft),slot=state.slot,q=state.filter.trim().toLowerCase();
 const list=[...items.values()].filter(item=>item.type===types[slot]&&item.id!==set.gear[slot]&&
  (!q||(item.name+' '+item.id+' '+description(item)).toLowerCase().includes(q))&&allowed(replaceItem(set,slot,item.id)));
 if(!list.length)return '<p class="tiny" role="status">No compatible items found. Try a different name or item ID.</p>';
 list.sort((a,b)=>b.healing-a.healing||b.int-a.int||a.name.localeCompare(b.name));
 state.choice=list.find(item=>item.id===state.choice)?.id??list[0].id;
 return select('item',list.length+' compatible item'+(list.length===1?'':'s'),list.map(item=>
  option(item.id,item.name+' · '+item.id,state.choice===item.id)).join(''))+
  '<div class="tiny" data-item-preview role="status">'+preview(draft,state.choice)+'</div>'+button('apply','Equip','btn full');
}
function gearPanel(draft){
 const set=setOf(draft),{slot,open}=state,row=items.get(set.gear[slot]);
 const blocked=slot===15&&(!set.gear[14]||items.get(set.gear[14])?.handType===4);
 const changed=set.gear.filter((id,k)=>id!==exampleSet.gear[k]||set.enchants[k]).length;
 return '<div class="ar-inventory">'+inventory(6,set.gear,exampleSet.gear,slot,items)+'<div class="ar-picker stack">'+
  '<div class="apart"><span class="mini">Healing set</span><span class="tiny">'+set.gear.filter(Boolean).length+'/17 equipped</span></div>'+
  '<div><span class="ice">'+slots[slot]+'</span><h3>'+esc(row?.name??'Empty')+'</h3>'+
  (row?'<span class="tiny">#'+row.id+' · '+description(row)+'</span>':'')+'</div>'+
  enchantPicker(set,slot)+
  (blocked?'<p class="tiny">Equip a one-handed weapon first.</p>'+button('main','Select main hand'):
   '<div class="apart wrap">'+button(open?'close':'open',open?'Cancel':'Change item','btn')+(row?button('remove','Unequip'):'')+'</div>'+
   (open?'<label class="label">Find replacement<input type="search" class="field" data-equip="filter" autocomplete="off" placeholder="Name, stat or item ID" value="'+esc(state.filter)+'"></label>'+
    '<div class="stack" data-equipment-results>'+choices(draft)+'</div>':''))+
  (changed?'<div class="apart wrap"><span class="tiny">'+changed+' edited</span>'+button('reset','Restore example set')+'</div>':'')+
  metrics(draft)+'<p class="tiny">This example set anchors the Holy Priest log estimates. Ronnie’s actual items are unknown. Replacements use WoWSims priest items with relevant stats. Check faction and profession requirements in game.</p>'+
  modelNotes()+'</div></div>';
}
export function healerPanel(draft,tab='gear'){
 let body;
 if(tab==='rotation')body='<div class="two"><div class="stack rn-editor">'+rotationPanel(null,draft)+'</div>'+
  '<div class="stack"><h3>Healing plan</h3>'+metrics(draft)+openHealing+modelNotes()+'</div></div>';
 else if(tab==='talents'){
  const fx=fxOf(draft);
  body='<div class="note">Holy Priest replay · '+castLength(10965,fx)+'s Greater Heal · '+castCost(10965,fx)+' mana · '+
   (fx.prayer?'Prayer of Mending learned':'Prayer of Mending casts skipped')+modelNotes()+'</div>';
 }else body=gearPanel(draft);
 return '<div data-healer="'+tab+'" class="stack">'+body+'</div>';
}

export function healerAction(target,eventType,draft,refresh){
 const root=target.closest?.('[data-healer]');
 if(!root)return false;
 const field=target.closest?.('[data-equip],[data-rn],[data-sv]')??target;
 const {equip,rn,sv}=field.dataset;
 const click=eventType==='click',change=eventType==='change';
 const action=change?rn:click&&sv?.startsWith('rn:')?sv.slice(3):null;
 if(action&&editRotation(action,field.value,draft,defaults)){
  refresh();
  return true;
 }
 if(!equip)return false;
 const set=setOf(draft);
 const clear=()=>{state.filter='';state.choice=0;state.open=false};
 const commit=next=>{
  const value=cleanArmory(next);
  const cfg=draft.ronnie??=structuredClone(baseStats);
  if(value.gear.every((id,j)=>id===exampleSet.gear[j]&&!value.enchants[j]))delete cfg.armory;
  else cfg.armory=value;
  clear();refresh();
 };
 if(equip==='filter'&&eventType==='input'){
  state.filter=field.value;state.choice=0;
  root.querySelector('[data-equipment-results]').innerHTML=choices(draft);
 }else if(equip==='item'&&change){
  state.choice=Number(field.value);
  root.querySelector('[data-item-preview]').innerHTML=preview(draft,state.choice);
 }else if(equip==='enchant'&&change)commit(enchantSet(set,state.slot,Number(field.value)));
 else if(click&&['slotCard','main','open','close'].includes(equip)){
  if(equip==='slotCard')state.slot=Number(field.value);
  if(equip==='main')state.slot=14;
  clear();state.open=equip!=='close';
  root.innerHTML=gearPanel(draft);
  root.querySelector('[data-equip="filter"]')?.focus({preventScroll:true});
  root.querySelector('.ar-picker')?.scrollIntoView?.({block:'nearest'});
 }else if(click&&equip==='apply'){
  const id=Number(root.querySelector('[data-equip="item"]').value);
  commit(replaceItem(set,state.slot,id));
 }else if(click&&equip==='remove')commit(replaceItem(set,state.slot,0));
 else if(click&&equip==='reset')commit(exampleSet);
 else if(click&&equip==='estimate'){
  Object.assign(draft.ronnie,{pool:baseStats.pool,mp5:baseStats.mp5,fixedMana:false});
  refresh();
 }
 return true;
}
