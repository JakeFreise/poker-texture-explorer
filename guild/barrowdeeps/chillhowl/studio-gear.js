import {starterTank} from './combat-plan.js?v=28';
import {baseGear} from './sim-input.js?v=21';
import {profiles} from './profiles.js?v=1';
import {validateGear} from './db.js?v=1';

const slots=['Head','Neck','Shoulders','Back','Chest','Wrists','Hands','Waist','Legs','Feet','Ring 1','Ring 2','Trinket 1','Trinket 2','Main hand','Off hand','Ranged / relic'];
const types=[1,2,3,4,5,6,7,8,9,10,11,11,12,12,13,13,14];
const order=[14,15,16,...Array.from({length:14},(_,j)=>j)];
const esc=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const option=(id,text,selected)=>'<option value="'+id+'"'+(selected?' selected':'')+'>'+esc(text)+'</option>';
const select=(key,label,options)=>'<label class="label">'+label+'<span class="select"><select class="field" data-equip="'+key+'">'+options+'</select><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2"/></svg></span></label>';
const button=(key,label,style='link',disabled=false)=>'<button type="button" data-equip="'+key+'" class="'+style+'"'+(disabled?' disabled':'')+'>'+label+'</button>';
const states=Array.from({length:7},()=>({slot:14,open:false,filter:'',choice:0}));
export const defaultGear=()=>Array.from({length:7},(_,i)=>baseGear(i));

// The sim worker gives us display labels. Load its same-origin database only
// when editing so we can check weapon hands, classes and unique items too.
let data,loading,failed=false,items=new Map(),workerList,names=new Map();
async function loadRules(){
 const response=await fetch(new URL('./wow/items-052e1a55.gz',import.meta.url),{credentials:'same-origin'});
 if(!response.ok)throw Error('Item catalog unavailable');
 const bytes=new Uint8Array(await response.arrayBuffer());
 const file=bytes[0]===31&&bytes[1]===139
  ?new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')))
  :new Response(bytes);
 const db=await file.json();
 items=new Map(db.items.map(item=>[item.id,item]));
 data=db;
}
function title(id){
 return id?(items.get(id)?.name||names.get(id)||'Item #'+id):'Empty';
}
function changedGear(gear,slot,id){
 const next=gear.slice();
 next[slot]=id;
 if(slot===14&&items.get(id)?.handType===4)next[15]=0;
 return next;
}
function compatible(i,gear){
 try{
  const equipment={items:gear.map(id=>({id}))};
  return validateGear(data,{class:profiles[i].player.class,equipment});
 }catch{return false}
}
function hand(item){
 if(item.type!==13)return '';
 if(item.weaponType===7)return 'Shield';
 return ['','Main hand','One-hand','Off hand','Two-hand'][item.handType]||'';
}
function itemInfo(item){
 if(!item)return '';
 const scale=item.scalingOptions?.[0];
 return [hand(item),scale?.ilvl?'iLvl '+scale.ilvl:'',
  scale?.unroundedDps?scale.unroundedDps.toFixed(1)+' weapon DPS':''].filter(Boolean).join(' · ');
}
function preview(item,gear,slot){
 const warning=slot===14&&item.handType===4&&gear[15]?' · Removes off hand':'';
 return esc([item.name,itemInfo(item)].filter(Boolean).join(' · '))+'<span class="glow">'+warning+'</span>';
}
function candidates(i,gear,slot){
 const state=states[i],key=slot+'/'+gear.join(',');
 if(state.key!==key){
  state.key=key;
  state.options=data.items.filter(item=>item.type===types[slot]&&item.id!==gear[slot]&&
   compatible(i,changedGear(gear,slot,item.id))).sort((a,b)=>a.name.localeCompare(b.name)||a.id-b.id);
 }
 return state.options;
}
function choices(i,gear){
 const s=states[i],q=s.filter.trim().toLowerCase();
 const matches=candidates(i,gear,s.slot).filter(item=>!q||[item.name,item.id,hand(item)].join(' ').toLowerCase().includes(q));
 const shown=matches.slice(0,100);
 const current=shown.find(item=>item.id===s.choice)??shown[0];
 if(!current)return '<div class="tiny" role="status">No compatible items found. Try another name or item ID.</div>';
 s.choice=current.id;
 const options=shown.map(item=>option(item.id,item.name+' · '+item.id,item===current)).join('');
 const count=matches.length>100?'First 100 of '+matches.length:matches.length+' match'+(matches.length===1?'':'es');
 return select('item',count,options)+'<div class="tiny" data-item-preview role="status">'+
  preview(current,gear,s.slot)+'</div>'+button('apply','Equip','btn full');
}
function picker(i,gear){
 if(failed)return '<div class="tiny bad" role="status">Couldn’t load the item database.</div>'+button('retry','Retry');
 if(!data)return '<div class="tiny" role="status">Loading compatible items…</div>';
 const s=states[i];
 if(s.slot===15&&items.get(gear[14])?.handType===4){
  return '<div class="tiny">Choose a one-handed weapon before equipping an off hand.</div>'+button('main','Select main hand');
 }
 return '<label class="label">Find replacement<input type="search" class="field" data-equip="filter" autocomplete="off" placeholder="Name or item ID" value="'+esc(s.filter)+'"></label>'+
  '<div class="stack" data-equipment-results>'+choices(i,gear)+'</div>';
}
// The profile and timeline use the same slot picker and validation rules.
const slotShapes=[
 'M4 18V10a8 8 0 0 1 16 0v8l-5 3v-9l5-2M4 10l5 2v9zM12 3v5',
 'M3 4q1 8 9 10 8-2 9-10M12 13l4 4-4 5-4-5z',
 'M3 6l6-2 2 6-5 6-5-2zM21 6l-6-2-2 6 5 6 5-2z',
 'M8 4h8l4 17-8-3-8 3zM8 4q4-4 8 0',
 'M8 3l4 4 4-4 6 3-3 6-2-1v10H7V11l-2 1-3-6z',
 'M5 3h14l-2 18H7zM6 7h12M7 17h10',
 'M7 21l-4-9 3-2 2 2V5l2-1v6-8h3v8-7h3v8-5h3v10l-3 5z',
 'M2 9h7v6H2zM15 9h7v6h-7zM9 7h6v10H9z',
 'M5 3h14l1 18h-6l-2-12-2 12H4zM6 6h12',
 'M6 3h9v10l6 4v4H5l-1-6zM6 7h9',
 'M8 6l4-4 4 4-4 4zM8 8a7 7 0 1 0 8 0',null,
 'M12 2l10 8-10 12L2 10zM2 10h20M8 10l4 12 4-12-4-8z',null,
 'M8 13L18 3h3v3L11 16M5 10l9 9M4 20l5-5M3 18l3 3',
 'M12 2l9 4-1 9-8 7-8-7-1-9zM12 3v18M4 9h16',
 'M5 3q27 8 0 18l4-9zM2 12h20m-3-3 3 3-3 3'
];
export function inventory(i,gear,base,selected,lookup=items){
 const slot=k=>{
  const id=gear[k],name=lookup.get(id)?.name??title(id),quality=lookup.get(id)?.quality;
  const path=slotShapes[k]??slotShapes[k-1];
  return '<button type="button" class="ar-item" data-equip="slotCard" value="'+k+'" aria-pressed="'+(selected===k)+'" title="'+esc(slots[k]+' · '+name)+'">'+
   '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+path+'"/></svg>'+
   '<span><small>'+slots[k]+(id!==base[k]?' · Edited':'')+'</small><b class="ar-q'+(quality??0)+'">'+esc(name)+'</b></span></button>';
 };
 return '<div class="ar-slots" role="group" aria-label="Equipment slots">'+gear.map((_,j)=>slot(j)).join('')+'</div>';
}
function content(i,draft,catalog){
 if(catalog!==workerList){workerList=catalog;names=new Map(catalog??[])}
 const s=states[i],gear=draft.gear[i],base=draft.tankSet?starterTank(i):baseGear(i),j=s.slot;
 const changed=gear.filter((id,k)=>id!==base[k]).length;
 const original=gear[j]===baseGear(i)[j]?profiles[i].player.equipment.items[j]:null;
 const enchant=original?.enchant;
 const info=itemInfo(items.get(gear[j]));
 const slotsHTML=order.map(k=>option(k,slots[k]+' · '+title(gear[k]),k===j)).join('');
 return (draft.armory?'<div class="ar-inventory">'+inventory(i,gear,base,j)+'<div class="ar-picker stack">':'')+
  '<div class="apart"><span class="mini">Equipment</span><span class="tiny">'+gear.filter(Boolean).length+'/17 equipped</span></div>'+
  (draft.armory?'<span class="ice">'+slots[j]+'</span>':select('slot','WoWSims slot',slotsHTML))+
  '<div><h3>'+esc(title(gear[j]))+'</h3><span class="tiny">'+
  (gear[j]?'#'+gear[j]:'No item')+(enchant?' · '+esc(data?.enchants?.find(e=>e.effectId===enchant)?.name||'Enchant #'+enchant):'')+
  (gear[j]!==base[j]?' · <span class="glow">Changed</span>':'')+(info?'<br>'+esc(info):'')+'</span></div>'+
  '<div class="apart wrap">'+button(s.open?'close':'open',s.open?'Cancel':'Change item','btn')+
  (gear[j]&&j!==14?button('remove','Unequip'):'')+'</div>'+
  (s.open?picker(i,gear):'')+
  (changed?'<div class="apart wrap"><span class="tiny">'+changed+' slot'+(changed===1?'':'s')+' changed</span>'+button('reset','Restore original set')+'</div>':'')+
  '<div class="tiny">Original items keep known enchants. Replacements use base stats. '+(draft.tankSet?'Equipped while tanking.':draft.roleSet?'Equipped while off duty.':'One set applies for the full simulation.')+'</div>'+(draft.armory?'</div></div>':'');
}
export function gearPanel(i,draft,catalog){
 if(!profiles[i])return '<div class="note">Healing assignment only. Edit Ronnie’s gear in his healing profile.</div>';
 // The surrounding planner may replace its whole sidebar while the database
 // is loading (e.g. when a sim completes). Refresh only the latest view.
 if(!data&&!failed&&typeof document!=='undefined'&&(draft.armory||!catalog?.length||states[i].open)){
  const state=states[i],view=state.view=Symbol();
  ensureRules().then(()=>{
   if(view!==state.view)return;
   const panel=document.querySelector('#ch18-lab [data-equipment="'+i+'"]');
   if(panel)panel.innerHTML=content(i,draft,catalog);
  });
 }
 return '<div data-equipment="'+i+'" class="stack" style="min-width:0;overflow-wrap:anywhere">'+content(i,draft,catalog)+'</div>';
}
function ensureRules(){
 return loading??=loadRules().catch(()=>{failed=true;loading=null});
}
export function handleGear(target,eventType,i,draft,catalog,refresh){
 const root=target.closest?.('[data-equipment]');
 if(!root||+root.dataset.equipment!==i||!profiles[i])return false;
 if(!target.dataset?.equip)target=target.closest?.('[data-equip]')??target;
 const s=states[i],action=target.dataset.equip,gear=draft.gear[i];
 const paint=()=>{root.innerHTML=content(i,draft,catalog)};
 const commit=next=>{
  draft.gear[i]=next;
  s.open=false;s.choice=0;s.filter='';
  refresh();
 };
 if(action==='slotCard'&&eventType==='click'){
  s.slot=Number(target.value);s.filter='';s.choice=0;s.open=true;
  paint();
  const focus=()=>{
   if(!root.isConnected)return;
   const field=root.querySelector('[data-equip="filter"]');
   field?.focus({preventScroll:true});
   root.querySelector('.ar-picker')?.scrollIntoView?.({block:'nearest'});
  };
  if(!data)ensureRules().then(()=>{if(root.isConnected&&s.open){paint();focus()}});
  else focus();
 }else if(action==='filter'&&eventType==='input'){
  s.filter=target.value;s.choice=0;
  root.querySelector('[data-equipment-results]').innerHTML=choices(i,gear);
 }else if(action==='item'&&eventType==='change'){
  s.choice=+target.value;
  root.querySelector('[data-item-preview]').innerHTML=preview(items.get(s.choice),gear,s.slot);
 }else if((action==='slot'&&eventType==='change')||(action==='main'&&eventType==='click')){
  s.slot=action==='main'?14:+target.value;
  s.filter='';s.choice=0;
  paint();root.querySelector('[data-equip="slot"]')?.focus();
 }else if(eventType==='click'){
  if(action==='open'||action==='retry'){
   s.open=true;failed=false;
   paint();
   if(!data)ensureRules().then(()=>{if(root.isConnected&&s.open)paint()});
  }else if(action==='close'){
   s.open=false;s.filter='';s.choice=0;paint();
  }else if(action==='apply'){
   const id=+root.querySelector('[data-equip="item"]').value;
   const next=changedGear(gear,s.slot,id);
   if(id&&compatible(i,next))commit(next);
  }else if(action==='remove'&&s.slot!==14)commit(changedGear(gear,s.slot,0));
  else if(action==='reset')commit(draft.tankSet?starterTank(i):baseGear(i));
 }
 return true;
}
