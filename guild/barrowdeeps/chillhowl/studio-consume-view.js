import {tierOf,tierChoices} from './studio-tiers.js?v=22';
import {P} from './studio-events.js?v=32';
import {priceFor,priceInfo,snapshotDate,coins} from './studio-prices.js?v=24';
import {rankValues,reliable} from './consume-values.js?v=32';
import {doseKey,replaceRunes} from './studio-values.js?v=32';
import {doseRows} from './studio-potions.js?v=32';
import {runeIDs,recoveryInfo} from './studio-runes.js?v=22';
import {timedView,quickEditor,meleeSummary,meleePlus,packSummary} from './studio-timer-view.js?v=32';
import {staticSlots,timedSlots,meleeKeys,packSlots,isTimed,quickUse,recoveryMode} from './studio-timers.js?v=32';
import {useRules} from './studio-use-times.js?v=15';
import {shoppingButton,raidShoppingButton} from './studio-shopping-view.js?v=32';
import {raidShoppingList} from './studio-shopping.js?v=32';
import {potionInfo} from './potion-info.js?v=15';
import {emptyPicks,setTier,slots,sections,slotFor,items,bonuses,loadout,packOnly} from './studio-consumes.js?v=32';
import {priestMana} from './priest-buffs.js?v=32';
import {unequipButton,removeIcon} from './consume-controls.js?v=32';

const esc=s=>String(s).replace(/[<>&"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(action,label,css='link',attrs='')=>'<button type="button" data-act="'+action+'" class="'+css+'" '+attrs+'>'+label+'</button>';
const on=b=>'aria-pressed="'+b+'"';
const buffType=item=>item.type===11?'Elixir':item.type===4?'Scroll':item.name.startsWith('Juju')?'Juju':'';
export const consumeState=()=>({all:true,grid:'best',paused:false,key:'flask',search:'',filter:'all',group:-1,sort:'recommended'});
const itemWords=new Map([...items.values()].map(c=>[c.id,[c.name,bonuses(c),c.id,buffType(c)].join(' ').toLowerCase()]));
const prices=new Map([...items.keys()].map(id=>[id,priceFor(id)]));
function price(id){
 const {label,gold,note}=prices.get(id);
 return '<span class="co-price'+(gold==null?' co-unpriced':'')+'" title="'+esc(note)+'">'+esc(label)+'</span>';
}
const star='<span class="co-star" aria-hidden="true">★</span>';
const badge=text=>'<span class="co-rec">'+star+' '+text+'</span>';
const names=group=>[group.title,group.section===2?'':sections[group.section],group.key==='food'?'food':''].join(' ').toLowerCase();
const match=(g,q)=>names(g).includes(q)||g.ids.some(id=>itemWords.get(id).includes(q));
const doses=doseRows;
const scheduled=(m,i)=>doses(m,i).filter(e=>!e.excluded&&e.t!=null&&e.t<m.kill);
const shortDose=name=>name.replace('Greater Frost Protection Potion','Frost').replace('Major Mana Potion','Mana').replace('Mighty Rage Potion','Rage').replace('Potion of Beast Slaying','Beast');
const markers={on:'Equipped',off:'Unavailable',open:'Open',partial:'Partial',blocked:'Inactive',plan:'Pack only',timed:'Scheduled'};
const stateBadge=state=>'<span class="co-state co-'+state+'">'+markers[state]+'</span>';
const isRune=r=>runeIDs.includes(r.id);
const hasHeal=uses=>uses.some(r=>recoveryInfo(r.id)?.heal);
const recoveryHint='Edit Healthstones and tubers in the player row. Each use keeps its own time.';
function canSwap(uses,id){
 return !hasHeal(uses)||runeIDs.includes(id)&&uses.some(isRune);
}
const healing=id=>{
 const heal=recoveryInfo(id)?.heal;
 return heal?(heal[0]===heal[1]?heal[0]:heal.join('–'))+' HP':'';
};
function rowInfo(g,set,i,m){
 if(g.key==='potions'){
  const pot=scheduled(m,i);
  if(!pot.length&&(set.overrides.potions?.length||set.overrides.sequence?.length))return {name:'Check doses',state:'blocked',reason:'No selected dose is scheduled inside this fight'};
  return {name:pot.map(x=>shortDose(x.name)).join(' · '),state:pot.length?'timed':'open'};
 }
 const row=set.selected.find(x=>x.key===g.key);
 if(!row){
  if(g.key==='recovery')return {name:'None',state:'open'};
  // An unfilled slot is open in the blank tier. Individual choices
  // still describe and enforce class, equipment and stacking rules.
  if(set.unconsumed)return {name:'',state:'open'};
  const reasons=new Set();
  for(const id of g.ids){
   const reason=set.options(g.key,id).blocked;
   if(!reason)return {name:'',state:'open'};
   reasons.add(reason);
  }
  return {name:'',state:'off',reason:reasons.size===1?[...reasons][0]:'See individual restrictions'};
 }
 if(g.key==='recovery'&&!row.blocked){
  const uses=set.overrides.runes??[];
  if(uses.length){
   const name=uses.map(({id})=>items.get(id).name+' ('+prices.get(id).label+')').join(' → ');
   return {row,name:'Timed · '+name,uses,state:'timed'};
  }
  if(recoveryMode(i,row.item.id,set.overrides)==='auto')return {row,name:'Auto · '+row.item.name,state:'on',auto:true};
 }
 const state=row.blocked?'blocked':row.partial?'partial':packOnly(row.item)?'plan':['oil','flurry'].includes(g.key)?'timed':'on';
 return {row,name:row.item.name,state};
}
const active=state=>['on','partial','timed','plan'].includes(state);
const accepts=({state},filter)=>filter==='all'||(filter==='picked'&&active(state))||
 (filter==='open'&&state==='open')||(filter==='issues'&&['partial','blocked','off'].includes(state));
function grouped(groups,header,row){
 return sections.map((title,i)=>{
  const entries=groups.filter(g=>g.section===i);
  return entries.length?header(title)+entries.map(row).join(''):'';
 }).join('');
}
const scores=(ui,i,key)=>ui.needsResim?null:key==='potions'?ui.sequences?.[i]:ui.raidValues?.players[i].picks.get(key);
function leader(ui,i,key){
 const result=scores(ui,i,key);
 if(ui.co.grid==='equipped')return null;
 return ui.co.grid==='value'?(key==='potions'?result?.efficient:result?.value):result?.best;
}
function recommendation(ui,i,key,chosen,short,uses){
 if(ui.needsResim||ui.co.grid==='equipped')return null;
 const rank=scores(ui,i,key),pick=leader(ui,i,key);
 if(!pick){
  if(key==='potions')return {hint:rank?'No matching sequence':ui.checkingSequences?'Checking survival…':'Run Sim all 7'};
  if(rank?.failed)return {hint:'Comparison failed'};
  if(rank?.pending)return {hint:ui.co.paused?'Queued':'Comparing…'};
  if(rank?.best)return {hint:'No priced gain'};
  if(rank?.measured)return {hint:'No clear gain'};
  return null;
 }
 const sequence=key==='potions',mana=i===6;
 const result=sequence?pick.value:pick;
 const count=pick.count??1,quote=prices.get(pick.id);
 const cost=sequence?(pick.cost==null?'No price':pick.cost?coins(pick.cost*10000):'0g'):
  count>1&&quote.gold!=null?coins(count*quote.gold*10000)+' · '+count+' uses':quote.label;
 const same=sequence?pick.current:chosen===pick.id&&!uses;
 const name=sequence?pick.sequence.map(d=>shortDose(items.get(d.id).name)).join(' → ')||'No potions':items.get(pick.id).name;
 const gain=mana?(sequence?pick.raid.losses+'% tank wipes':'+'+pick.mana.toLocaleString('en-US')+' mana'):'+'+units(result.dps)+' DPS';
 const ratio=mana&&sequence?pick.raid.oom+'% OOM':(result.perGold==null?'—':units(result.perGold))+(mana?' mana/g':' DPS/g');
 const current=same?'✓ Equipped':chosen||(sequence&&short!=='Open')?'Now · '+short:short;
 const label=['Recommended',name,cost,gain,ratio,same?'Already equipped':''].filter(Boolean).join(' · ');
 return {label,html:'<span class="co-best"><b>'+star+' '+esc(name)+'</b>'+
  '<span class="co-ask">'+esc(cost)+'</span><span class="co-numbers"><span>'+gain+'</span><span>'+ratio+'</span></span>'+
  '<small class="'+(same?'success':'muted')+'">'+esc(current)+'</small></span>'};
}
function gridCell(ui,i,g,info){
 const {state,name,row,reason:unavailable}=info,reason=row?.blocked||row?.partial||unavailable;
 const current=name||markers[state],pick=recommendation(ui,i,g.key,row?.item.id,current,info.uses);
 info.displayed=scores(ui,i,g.key);
 const caption=[markers[state],name,row&&!info.uses&&prices.get(row.item.id).label,reason,pick?.label||pick?.hint].filter(Boolean).join(' · ');
 const html=pick?.html||'<span>'+esc(current)+(row&&!info.uses?price(row.item.id):'')+
  (pick?.hint?'<small class="co-grid-note">'+pick.hint+'</small>':'')+'</span>';
 return {html,caption,label:P[i].name+' · '+g.title+' · '+caption};
}
export const quickWeapon=cfg=>!cfg.all&&!cfg.compareWeapon&&['main','off'].includes(cfg.key);
function weaponMenu(plan,i,g){
 const set=loadout(plan,i),chosen=set.selected.find(r=>r.key===g.key)?.item.id;
 const options=g.ids.map(id=>{
  const {blocked}=set.options(g.key,id);
  const label=items.get(id).name+' · '+prices.get(id).label+(blocked?' · '+blocked:'');
  return '<option value="'+id+'"'+(blocked?' disabled':'')+(id===chosen?' selected':'')+'>'+esc(label)+'</option>';
 });
 return '<div class="co-weapon"><select class="field" data-co-weapon="'+g.key+'" aria-label="'+esc(P[i].name+' · '+g.title)+'">'+
  '<option value="0">'+(chosen?'Unequip':'Choose…')+'</option>'+
  (Object.hasOwn(set.overrides,g.key)&&!set.unconsumed?'<option value="reset">Restore preset</option>':'')+options.join('')+'</select>'+
  '<div class="apart wrap">'+button('coCompareWeapon','Compare')+button('coBack','Done')+'</div></div>';
}
const trackNames={potions:'Potions',recovery:'Recovery',pack:'Pack only'};
function timelineRows(plan,m,ui,fmt,keys){
 const row=key=>{
  const title=trackNames[key]??slotFor(key).title;
  const hint=key==='pack'?'No simulated casts':(useRules[key]?.cooldown??120)+'s cooldown';
  return '<tr class="sl-times" data-track="'+key+'"><th scope="row">'+title+'<small>'+hint+'</small></th>'+
  P.map((p,i)=>{
   const cells=ui.co.cells[i],chosen=ui.who===i&&!ui.co.all&&ui.co.key===key;
   const edit=html=>button('ctOpen:'+i+':'+key,html||'+ Add','sl-track',
    'aria-label="Edit '+p.name+' '+title.toLowerCase()+'" aria-expanded="'+chosen+'"');
   if(key==='pack'){
    const selected=packSlots.map(g=>cells[g.key].row).filter(Boolean);
    return '<td>'+edit(esc(packSummary(selected)))+'</td>';
   }
   const current=cells[key];
   if(useRules[key]){
    if(!quickUse(i,key))return '<td><span class="sl-unavailable" title="No melee uses for this player">—</span></td>';
    const times=meleeSummary(m,i,key,fmt);
    const add=meleePlus(plan,m,i,key,fmt);
    const cell=times?edit('<span class="ct-stamps">'+times+'</span>'):'';
    const clear=times&&unequipButton(i,slotFor(key),current.row?.item);
    return '<td><div class="sl-melee">'+cell+'<div>'+add+clear+'</div></div></td>';
   }
   const potion=key==='potions',uses=potion?doseRows(m,i):plan.consumables?.[i]?.runes??[];
   const lines=uses.map(r=>{
    const at=potion?r.t:r.at;
    const name=potion?shortDose(r.name).replace(' Potion',''):recoveryInfo(r.id).name.replace('Whipper Root Tuber','Tuber');
    const when=r.anchor==='burn'?'Execute':at==null?'—':fmt(at);
    return '<span class="'+(r.excluded||at==null||at>=m.kill?'bad':'')+'"><b>'+esc(when)+'</b> '+esc(name)+'</span>';
   });
   if(!potion){
    if(lines.length)lines.unshift('<b>Timed</b>');
    else lines.push(current.auto?'<span><b>Auto</b> '+esc(current.row.item.name)+'</span>':'None');
   }
   return '<td>'+edit(lines.join(''))+'</td>';
  }).join('')+'</tr>';
 };
 return '<tr class="co-section"><th scope="rowgroup" colspan="8">Timed consumables</th></tr>'+keys.map(row).join('');
}
function matrix(groups,info,ui,plan,m,fmt,bags,timed=false,keys=[]){
 const selected=i=>!ui.co.all&&ui.who===i;
 const column=P.map((p,i)=>'<th scope="col"><div class="sl-player">'+button('person:'+i,p.name+'<small>G'+plan.groups[i]+'</small>','co-col',on(selected(i))+' style="color:var(--'+p.color+')"')+shoppingButton(i,bags[i])+'</div></th>').join('');
 return '<div class="co-grid co-scroller" tabindex="0" aria-label="Raid consumables. Scroll to see more players and slots."><table aria-label="'+(timed?'Timed comparisons':'Buff slots')+'"><thead><tr><th scope="col">'+(timed?'Timed items':'Buff slot')+'</th>'+column+'</tr></thead><tbody>'+
 (keys.length?timelineRows(plan,m,ui,fmt,keys):'')+
 grouped(groups,title=>'<tr class="co-section"><th scope="rowgroup" colspan="8">'+title+'</th></tr>',g=>
  '<tr><th scope="row">'+g.title+'</th>'+info.map((rows,i)=>{
   const {html,caption,label}=gridCell(ui,i,g,rows[g.key]);
   const active=selected(i)&&g.key===ui.co.key;
   const {row,uses,state}=rows[g.key];
   const cell=button('coCell:'+i+':'+g.key,html,'co-cell co-'+state,
    on(active)+' aria-label="'+esc(label)+'" title="'+esc(caption)+'"');
   // Recommendations refresh inside the picker. Keep removal tied to the actual item.
   const clear=uses?'':unequipButton(i,g,row?.item);
   return '<td>'+(clear?'<div class="co-filled">'+cell+clear+'</div>':cell)+
    (active&&quickWeapon(ui.co)?weaponMenu(plan,i,g):'')+'</td>';
  }).join('')+'</tr>')+'</tbody></table></div>';
}
function gridStatus(ui){
 if(ui.co.grid==='equipped')return '';
 if(ui.needsResim)return ui.co.filter==='suggested'?'Showing all matching slots until you resim.':'Resim to update recommendations.';
 const r=ui.raidValues;
 if(!r)return '';
 if(r.error)return 'Comparisons unavailable '+button('coRetry','Retry');
 if(r.scanning)return 'Checking saved simulations…';
 const counts=r.done.toLocaleString('en-US')+' / '+r.total.toLocaleString('en-US');
 return (r.done===r.total?'<span class="'+(r.failed?'muted':'success')+'">'+(r.failed?'':'✓ ')+counts+' checked</span>':
  '<span>'+counts+' checked</span> '+button('coPause',ui.co.paused?'Resume grid':'Pause grid'))+
  (r.failed?' <span class="bad">'+r.failed+' failed</span> '+button('coRetry','Retry failed'):'');
}
function gridControls(ui,plan){
 const mode=ui.co.grid;
 return '<div class="co-grid-bar"><div class="apart wrap"><div class="co-modes" role="group" aria-label="Grid recommendations">'+
  [['best','Top DPS'],['value','Best DPS/g'],['equipped','Equipped']].map(([id,name])=>button('coGrid:'+id,name,'',on(mode===id))).join('')+
  '</div><div class="row wrap tiny" data-grid-status>'+gridStatus(ui)+'</div></div>'+
  (mode==='equipped'?'':'<p class="tiny">'+star+' Best per slot vs empty · '+plan.samples+' paired pulls · Ronnie shows estimated mana'+
  (mode==='value'?' per gold':'')+' · Potions use Squall checks</p>')+'</div>';
}
// Leave the table, focus and scroll intact when a background comparison finishes.
export function refreshGrid(ui,q){
 const score=q('[data-use-score]');
 if(score)score.innerHTML=useScore(ui);
 const status=q('[data-grid-status]');
 if(status){
  const markup=gridStatus(ui);
  if(status.dataset.gridStatus!==markup){status.innerHTML=markup;status.dataset.gridStatus=markup}
 }
 const {cells,visible,grid}=ui.co;
 if(!cells||grid==='equipped')return;
 for(const key of [...visible,...timedSlots.map(g=>g.key)])for(const [i,rows] of cells.entries()){
  const info=rows[key];
  if(info.displayed===scores(ui,i,key)&&key!=='potions')continue;
  const el=q('[data-act="coCell:'+i+':'+key+'"]');
  if(!el)continue;
  const {html,label,caption}=gridCell(ui,i,slotFor(key),info);
  el.innerHTML=html;el.title=caption;el.setAttribute('aria-label',label);
 }
}
function units(n){
 return Math.abs(n)<.005?'0':n.toFixed(Math.abs(n)<1?2:1);
}
function line(r,compact=false){
 if(!r)return '<span class="co-wait">Simulating…</span>';
 if(r.reason)return '<span class="co-wait" title="'+esc(r.reason)+'">'+(r.failed?'Sim failed':esc(r.reason))+'</span>';
 const noise=r.error95!=null&&Math.abs(r.dps)<=r.error95&&r.error95>0;
 const delta=(r.dps>=.005?'+':'')+units(r.dps);
 const gold=r.perGold==null?'—':units(r.perGold);
 const summary=delta+' DPS'+(r.error95!=null?' ± '+units(r.error95):'')+' · '+r.n+' paired pulls';
 return '<span class="co-gain'+(reliable(r)?' is-pos':noise||units(r.dps)==='0'?'':' is-loss')+'" title="'+summary+'">'+
  '<span>'+delta+(compact||!r.error95?'':' ± '+units(r.error95))+' DPS</span><span>'+gold+' DPS/g</span>'+
  (noise&&!compact?'<span class="co-noise">Within noise</span>':'')+'</span>';
}
export function doseMetric(ui,e){
 const r=ui.simValues?.get(doseKey(e.id)+':'+e.itemId);
 return '<span class="co-dose-metric" data-co-metric="'+e.id+'">'+price(e.itemId)+
  (ui.who===6||e.excluded?'':(ui.needsResim?'':line(r,true))+button('coCompareDose:'+e.id,'Compare','link'))+'</span>';
}
function useScore(ui){
 const key=ui.co.key,id=slotFor(key).ids[0];
 const result=ui.simValues?.get(key+':'+id);
 return price(id)+' each '+(ui.needsResim?'· Resim for DPS':line(result,true));
}
function choice(g,o,row,ranks,i,event,uses,needsResim){
 const {id,result,measurement}=o,item=items.get(id),block=result.blocked;
 const scheduled=uses?.filter(r=>r.id===id).length;
 const chosen=uses?(runeIDs.includes(id)?id===uses.find(isRune)?.id:!!scheduled):id===(event?.itemId??row?.item.id);
 const quantity=chosen&&scheduled?scheduled:measurement?.count;
 const locked=uses&&!canSwap(uses,id);
 const type=scheduled?'Scheduled ×'+scheduled:g.key==='recovery'?'Recovery':packOnly(item)?'Pack only':buffType(item);
 const note=[block||result.partial,result.supersedes?'Overrides '+result.supersedes:''].filter(Boolean).join(' · ');
 const value=chosen?block?'Inactive':'✓ Selected':block?'Blocked':locked?'In row':row||event?'Swap':'Equip';
 const duplicate=g.ids.some(x=>x!==id&&items.get(x).name===item.name);
 const desc=event?potionInfo(id).note:[bonuses(item),healing(id),type,duplicate?'Item #'+id:''].filter(Boolean).join(' · ');
 const labels=[ranks.best===id?'Top DPS':'',ranks.value===id?'Best DPS/g':''].filter(Boolean);
 if(ranks.partial&&labels.length)labels.push('so far');
 const action=event?'coSwapDose:'+event.id+':'+id:'coPick:'+g.key+':'+id;
 return button(action,'<span class="co-option-info"><span class="co-option-title"><b>'+esc(item.name)+'</b>'+
  (!block&&labels.length?badge(labels.join(' · ')):'')+'</span>'+
  (desc?'<small>'+esc(desc)+'</small>':'')+
  (note?'<small class="co-why">'+esc(note)+'</small>':'')+'</span>'+
  '<span class="co-cost"><span>'+(quantity>1?quantity+' × ':'')+price(id)+'</span>'+
  (i===6||needsResim||block||locked||packOnly(item)?'':line(measurement))+'</span><span class="co-action">'+value+'</span>',
  'co-choice co-option'+(chosen?' co-chosen':'')+(block||locked?' co-disabled':''),on(chosen)+' '+(chosen||block||locked?'disabled':''));
}
function editor(g,set,info,i,m,fmt,q,ui){
 const {state,row,uses}=info,custom=Object.hasOwn(set.overrides,g.key),cfg=ui.co,sort=cfg.sort;
 const protectedHeals=uses&&hasHeal(uses);
 const dose=g.key==='potions',events=dose?doses(m,i):[];
 const event=events.find(e=>e.id===cfg.event)??events[0];
 const actions=dose?events.length?select('data-co-event','Dose to compare',events.map(e=>[e.id,fmt(e.t)+' · '+shortDose(e.name)]),event.id):'':
  protectedHeals?'':(row?button('coPick:'+g.key+':0',removeIcon+'Unequip','link'):'')+(custom&&!set.unconsumed?button('coInherit:'+g.key,'Reset slot'):'');
 const top='<div class="apart wrap"><div class="row wrap"><h3><span style="color:var(--'+P[i].color+')">'+P[i].name+'</span> · '+g.title+'</h3>'+stateBadge(state)+'</div><span class="row wrap">'+actions+button('coBack','Done')+'</span></div>';
 if(dose&&!event)return top+'<p class="note">Choose a potion in the timeline above. Add a dose to compare its alternatives.</p>';
 const hint=g.key==='main'&&i===3?'The shield-swap oil is a reserve. This edits the starting weapon.':
  g.key==='main'&&i===6?'Ronnie’s weapon is unknown. The estimate allows caster oils.':
  ['oil','flurry'].includes(g.key)?'Equip for the full set of uses or adjust the schedule above.':
  g.key==='recovery'?(protectedHeals?recoveryHint:'Choosing an item turns on Auto. Use Timed to set exact seconds.'):
  g.key==='item12458'?'Juju Guile is missing from WoWSims. Its interaction with Incense Candle is unverified.':
  g.key==='intellect'?'Incense Candle stacks with elixir Intellect in this build. Arcane Intellect would suppress it.':
  g.key==='power'?'Juju Power competes with Strength scrolls and elixirs.':
  g.key==='might'?'Juju Might replaces the attack power from Winterfall Firewater.':
  g.key==='chili'?'Dragonbreath Chili stacks with the Well Fed slot.':
  g.key==='zanza'?'Only one Blasted Lands effect at a time.':'';
 const ids=g.ids.filter(id=>!q||names(g).includes(q)||itemWords.get(id).includes(q));
 const prefix=event?doseKey(event.id):g.key;
 const options=ids.map(id=>{
  const result=event?{blocked:m.potionItems[i].includes(id)?'':'Unavailable for this raid or class'}:set.options(g.key,id);
  const measurement=ui.needsResim?null:ui.simValues?.get(prefix+':'+id);
  return {id,result,measurement,gold:prices.get(id).gold};
 });
 const activeId=event?.itemId??uses?.find(isRune)?.id??row?.item.id;
 const eligible=options.filter(o=>!o.result.blocked&&(!uses||canSwap(uses,o.id))&&!packOnly(items.get(o.id)));
 const scored=eligible.filter(o=>o.measurement);
 const ranking=new Map(scored.map(o=>[o.id,o.measurement]));
 const complete=eligible.length===scored.length;
 // A search limits the list of options, never the field competing for a star.
 const fullSlot=!event&&i!==6&&scores(ui,i,g.key);
 const ranks=fullSlot?{best:fullSlot.best?.id,value:fullSlot.value?.id}:
  {...rankValues(ranking),partial:!complete||ids.length<g.ids.length||scored.some(o=>o.measurement.failed)};
 const aim=o=>o.id===activeId?0:o.gold==null?2:1;
 const order=eligible.slice().sort((a,b)=>aim(a)-aim(b));
 cfg.comparing={group:g.key,event:event?.id,ids:order.map(o=>o.id)};
 const rank=o=>o.result.blocked?6:sort==='price'||i===6?o.gold==null?5:0:
  o.measurement?.reason?5:sort==='value'&&o.gold==null?4:
  reliable(o.measurement)?0:o.measurement?2:o.id===activeId?1:3;
 const metric=o=>sort==='price'||i===6?-(o.gold??Infinity):sort==='value'?o.measurement?.perGold:o.measurement?.dps;
 options.sort((a,b)=>rank(a)-rank(b)||(metric(b)??-Infinity)-(metric(a)??-Infinity)||
  (a.gold??Infinity)-(b.gold??Infinity)||items.get(a.id).name.localeCompare(items.get(b.id).name));
 const reminder=row&&!ids.includes(row.item.id)?'Selected · '+row.item.name:'';
 const help=[reminder,!uses&&row?.quantity>1?'Packed ×'+row.quantity:'',hint].filter(Boolean).join(' · ');
 const failed=scored.some(o=>o.measurement.failed);
 const status=i===6?'Healing assignment · no DPS sim':!eligible.length?'No simulated choices':ui.needsResim?'Resim to compare DPS.':
  (event?'vs no dose':protectedHeals?'vs no runes':'vs empty slot')+' · '+(complete?m.jobs.find(j=>j.slot===i)?.samples+' pulls':scored.length+' / '+eligible.length+' simulated');
 const current='<div class="co-current">'+(help?'<span class="tiny">'+esc(help)+'</span>':'')+
  '<div class="apart wrap"><span aria-live="polite">'+status+'</span>'+
  (failed?button('coRetry','Retry failed','link'):'')+
  (i===6?'':'<div class="row">'+button('coSort:recommended','DPS ↓','co-sort',on(sort==='recommended'))+
  button('coSort:value','DPS/g ↓','co-sort',on(sort==='value'))+
  button('coSort:price','Unit price ↑','co-sort',on(sort==='price'))+'</div>')+'</div></div>';
 return top+current+'<div class="co-choices co-scroller" role="group" aria-label="Alternatives for '+g.title+'">'+
 options.map(o=>choice(g,o,row,ranks,i,event,uses,ui.needsResim)).join('')+'</div>';
}
// The grid always contains the raid. Only the selected cell owns a comparison.
export function cellOptions(plan,m,ui,fmt){
 if(ui.co.all)return '';
 const i=ui.who,set=loadout(plan,i),g=slotFor(ui.co.key);
 if(!g)return '';
 return editor(g,set,rowInfo(g,set,i,m),i,m,fmt,isTimed(g.key)?'':ui.co.search.toLowerCase().trim(),ui);
}
export function consumeBody(plan,m,ui,fmt,bags=raidShoppingList(plan,m).players){
 const cfg=ui.co,i=ui.who,q=cfg.search.toLowerCase().trim();
 if(!isTimed(cfg.key)||cfg.all)cfg.comparing=null;
 const info=P.map((_,who)=>{
  const set=loadout(plan,who);
  return Object.fromEntries(slots.map(g=>[g.key,rowInfo(g,set,who,m)]));
 });
 cfg.cells=info;
 const groups=staticSlots.filter(g=>(cfg.group===-1||cfg.group===g.section)&&(!q||match(g,q))&&info.some((rows,j)=>
  cfg.filter==='suggested'?ui.needsResim||leader(ui,j,g.key):accepts(rows[g.key],cfg.filter)));
 cfg.visible=new Set(groups.map(g=>g.key));
 const checking=ui.raidValues?.scanning||ui.raidValues?.done<ui.raidValues?.total;
 const empty=cfg.filter==='suggested'&&checking?'No matching picks yet.':'No matching slots.';
 const keys=ui.sheet==='static'&&cfg.filter!=='suggested'?
  ['potions','recovery',...meleeKeys,'pack'].filter(key=>{
   const lanes=key==='pack'?packSlots:[slotFor(key)];
   return lanes.some(g=>(cfg.group===-1||cfg.group===4||cfg.group===g.section)&&
    (!q||(trackNames[key]??key).toLowerCase().includes(q)||match(g,q))&&info.some(r=>accepts(r[g.key],cfg.filter)));
  }):[];
 const grid=groups.length||keys.length?matrix(groups,info,ui,plan,m,fmt,bags,false,keys):'<div class="note">'+empty+' '+button('coClear','Clear filters')+'</div>';
 const tray=cfg.all||quickWeapon(cfg)||!groups.some(g=>g.key===cfg.key)?'':'<div class="co-inspector" tabindex="-1" role="region" aria-label="Choices for '+P[i].name+'" data-co-current="'+i+'-'+cfg.key+'-'+cfg.sort+'">'+cellOptions(plan,m,ui,fmt)+'</div>';
 return grid+tray;
}
function select(attr,label,options,value){
 return '<select class="field" aria-label="'+label+'" '+attr+'>'+options.map(([k,n])=>'<option value="'+k+'" '+(k===value?'selected':'')+'>'+n+'</option>').join('')+'</select>';
}
export function consumeView(plan,m,ui,{close,fmt,optimizer='',section='all'}){
 const {co:cfg,who:i}=ui,edited=Object.keys(plan.consumables?.[i]??{}).length;
 const blank=plan.kit[i]==='unconsumed';
 const savedBlank=blank&&Object.keys(plan.storedKits?.unconsumed?.[i]??{}).length;
 const stats=priestMana(plan);
 cfg.comparing=null;
 const raid=raidShoppingList(plan,m),totalButton=raidShoppingButton(raid);
 const body=consumeBody(plan,m,ui,fmt,raid.players);
 const timed=section==='static'?'':timedView(plan,m,ui,fmt,e=>doseMetric(ui,e),()=>cellOptions(plan,m,ui,fmt),matrix(timedSlots,cfg.cells,ui,plan,m,fmt,raid.players,true),()=>useScore(ui),section==='timing'?totalButton:'');
 const quick=section==='static'?quickEditor(plan,m,ui,fmt,e=>doseMetric(ui,e),()=>useScore(ui)):'';
 const metric=i===6?stats.pool.toLocaleString('en-US')+' mana · '+stats.mp5+' MP5'+(stats.fixed?' · Fixed':' · Estimate'):Math.round(m.rates[i])+' DPS'+(ui.needsResim?' estimate':'');
 return '<section class="panel solo compare co-page">'+
  (section==='all'?'<div class="apart wrap"><div class="row wrap"><h2>Consumables</h2>'+button('support','Groups &amp; buffs →')+'</div>'+close()+'</div>':'')+
  (section==='timing'?'':
  '<div class="apart wrap co-toolbar"><div class="row wrap tiny">'+totalButton+(cfg.all?
   '<strong>All seven players</strong><span>Select a total for the shopping list.</span>'+(cfg.previous?button('coUndoTiers','Undo raid preset'):''):
   button('coAll','All 7')+'<strong style="color:var(--'+P[i].color+')">'+P[i].name+'</strong>'+P[i].job+' · '+metric+
    (edited?button('coReset',blank?'Clear slots':'Reset changes'):savedBlank?button('coRestoreBlank','Restore previous picks'):''))+
   '</div><div class="row wrap">'+(!cfg.all?(cfg.key==='potions'?'':button('coSlot:potions','Potion timeline'))+button(i===6?'view:healing':'guide',i===6?'Healing →':'Raider view →'):'')+
   select('data-co-preset','Load preset for '+(cfg.all?'the entire raid':P[i].name),[['',cfg.all?'Raid preset…':'Load preset…'],...tierChoices],'')+'</div></div>')+
  (section==='static'?'':timed+'<section id="sequences" aria-label="Compare potion sequences">'+optimizer+'</section>')+
  (section==='timing'?'':(section==='static'?'':'<div class="apart wrap" id="ct-static" tabindex="-1"><h2>Static consumables</h2>'+button('ctTop','↑ Timed consumables')+'</div>')+
  '<div class="co-filters"><input class="field" data-co-search type="search" aria-label="Search buffs and items" placeholder="Search for a buff, item or stat" value="'+esc(cfg.search)+'">'+
   select('data-co-filter="group"','Category',[[-1,'All categories'],...sections.map((n,j)=>[j,j===4?'Timed consumables':n]).filter(([j])=>section==='static'||staticSlots.some(g=>g.section===j))],cfg.group)+
   select('data-co-filter="filter"','Show slots',[['all','All slots'],['picked','Equipped & packed'],['open','Open'],...(cfg.grid==='equipped'?[]:[['suggested','With recommendations']]),['issues','Conflicts & unavailable']],cfg.filter)+'</div>'+
  gridControls(ui,plan)+quick+'<div id="co-body">'+body+'</div>'+
  '<div class="apart wrap co-help tiny"><span>'+star+' Simulated leaders · WoWSims Forever · 240s. Grey choices are unavailable.</span>'+
  '<a href="https://auctionhouse.tk.gg/m/us-2-113" target="_blank" rel="noreferrer">US Horde prices · '+snapshotDate+' ↗</a></div>'+
  '<details class="tiny"><summary>Prices and recommendations</summary><p>'+esc(priceInfo)+' These are saved prices. An unavailable quote never counts as free.</p>'+
  '<p>Each choice is compared with its slot empty, or that dose removed. Everything else stays on this player’s build. The values are personal DPS from paired 240-second WoWSims runs. The raid forecast separately applies movement and tank changes.</p>'+
  '<p>Grid stars show completed comparisons. They do not equip anything. An unpriced item can lead on DPS but cannot win on value. Potion picks require a full sequence comparison and a survival replay. Use Sim all 7 for sequences that need fresh runs.</p>'+
  '<p>Ronnie has no DPS simulation. His picks estimate extra starting mana plus 48 ticks of regeneration over 240 seconds, before spending or capping. Fixed mana disables this estimate.</p>'+
  '<p>± is the estimated 95% margin of error on the gain. Stars highlight the highest positive DPS and DPS per gold among gains above that margin. Close alternatives may be tied. Protection and healing can matter even at zero DPS.</p>'+
  '<p>DPS/g uses the listed price for one item or weapon charge, the full flask price, or all scheduled Oil of Immolation, Juju Flurry or rune doses. Rune comparisons keep Healthstones and tubers fixed. A dash means there is no auction price. Gains from separate slots may interact.</p>'+
  '<p>Only the strongest overlapping elixir, scroll or Juju bonus counts. Partial items keep their other stats. Pack-only items have no simulated effect. Ronnie’s estimate uses Intellect, mana and MP5.</p>'+
  '<a target="_blank" rel="noreferrer" href="https://github.com/wowsims/forever/blob/f93a49063371fca6ffd103c916e86085a5de4e9d/docs/consumables.md#exclusive-groups">WoWSims stacking rules ↗</a></details>')+'</section>';
}
export function updateConsumes(plan,ui,action){
 const [a,key,val]=action.split(':'),cfg=ui.co;
 if(a==='consumes'){
  ui.co=consumeState();ui.overlay='consumes';
  if(key==='potions'||key==='recovery')Object.assign(ui.co,{key,all:false});
 }else if(a==='coAll'||a==='coBack'){cfg.all=true;cfg.timerMessage=''}
 else if(a==='coGrid'&&['best','value','equipped'].includes(key)){
  cfg.grid=key;
  if(key!=='equipped')cfg.sort=key==='value'?'value':'recommended';
  if(key==='equipped'&&cfg.filter==='suggested')cfg.filter='all';
 }
 else if(a==='coPause')cfg.paused=!cfg.paused;
 else if(a==='coClear'){Object.assign(cfg,{search:'',group:-1,filter:'all'})}
 else if(a==='coSort'&&['price','recommended','value'].includes(key))cfg.sort=key;
 else if(a==='coRetry'){
  for(const [key,x] of ui.simValues)if(x.failed)ui.simValues.delete(key);
  cfg.retry=(cfg.retry??0)+1;
 }
 else if(a==='coTier'||a==='coUndoTiers'){
  delete cfg.previousTime;cfg.timerMessage='';
  const undo=a==='coUndoTiers';
  if(undo&&!cfg.previous||!undo&&!tierOf(key))return;
  const previous=cfg.previous;
  const next=undo?previous.kit:plan.kit.map((old,i)=>cfg.all||i===ui.who?key:old);
  const filled=plan.kit.map((k,i)=>k==='unconsumed'&&!!Object.keys(plan.consumables?.[i]??{}).length);
  if(key==='unconsumed')Object.assign(cfg,{search:'',group:-1,filter:'all'});
  const changed=next.map((k,i)=>tierOf(k)!==tierOf(plan.kit[i])||
   (undo?previous.filled[i]!==filled[i]:key==='unconsumed'&&(cfg.all||i===ui.who)&&filled[i]));
  if(!changed.some(Boolean))return;
  cfg.previous=cfg.all&&!undo?{kit:plan.kit.slice(),filled}:null;
  next.forEach((k,i)=>{if(changed[i])setTier(plan,i,k,undo&&previous.filled[i])});
  ui.confirmed=ui.confirmed.filter(x=>!changed[+x.split('-')[0]]);
  cfg.filter='all';
 }
 else if(a==='coCompareWeapon')cfg.compareWeapon=true;
 else if(a==='coPlayer'||a==='coCell'){
  ui.who=ui.focus=+key;cfg.all=false;
  cfg.compareWeapon=false;
  cfg.fromTimedGrid=quickUse(ui.who,val);cfg.timerMessage='';
  cfg.compareDose=cfg.fullTiming=false;cfg.event=undefined;
  if(val)cfg.key=val;
  else {
   const q=cfg.search.toLowerCase().trim();
   const available=staticSlots.filter(g=>(cfg.group===-1||cfg.group===g.section)&&(!q||match(g,q)));
   if(!available.some(g=>g.key===cfg.key))cfg.key=available[0]?.key??'flask';
  }
 }else if(a==='coSlot'){Object.assign(cfg,{key,all:false,group:-1,filter:'all',search:'',event:undefined,fromTimedGrid:false,fullTiming:false,compareDose:false,timerMessage:''})}
 else if(a==='coDose'||a==='coRestoreBlank'){
  const i=ui.who;
  if(plan.kit[i]!=='unconsumed')return;
  if(a==='coRestoreBlank'){
   if(Object.keys(plan.consumables?.[i]??{}).length)return;
   setTier(plan,i,'unconsumed',true);
  }else{
   const index=Number(key);
   if(!Number.isInteger(index)||index<0||index>=(i<5?4:3))return;
   const custom=(plan.consumables??=emptyPicks())[i],selected=new Set(custom.potions);
   if(selected.has(index))selected.delete(index);else selected.add(index);
   if(selected.size)custom.potions=Array.from(selected).sort();else delete custom.potions;
  }
  cfg.filter='all';ui.confirmed=ui.confirmed.filter(x=>!x.startsWith(i+'-'));
 }
 else if(a==='coReset'||a==='coInherit'||a==='coPick'||a==='coUnequip'){
  const direct=a==='coUnequip',i=direct?+val:ui.who;
  // Direct actions may target a different player while a picker is open.
  if(direct&&(!P[i]||!loadout(plan,i).selected.some(r=>r.key===key)||
   (key==='recovery'&&plan.consumables?.[i]?.runes?.length)))return;
  const overrides=plan.consumables??=emptyPicks();
  if(key==='recovery'&&!canSwap(overrides[i].runes??[],+val)){
   cfg.timerMessage=recoveryHint;return;
  }
  if(a==='coReset'){
   delete cfg.previousTime;cfg.timerMessage='';
   if(plan.kit[i]==='unconsumed')setTier(plan,i,'unconsumed');
   else overrides[i]={};
  }
  else if(a==='coInherit')delete overrides[i][key];
  else{
   const id=direct?0:+val;
   if(!Number.isSafeInteger(id)||key==='potions'||!slotFor(key)||id&&(!slotFor(key).ids.includes(id)||loadout(plan,i).options(key,id).blocked))return;
   if(!id&&plan.kit[i]==='unconsumed')delete overrides[i][key];
   else overrides[i][key]=id;
  }
  ui.confirmed=ui.confirmed.filter(x=>!x.startsWith(i+'-'));
  if(key==='recovery'){
   delete overrides[i].autoRecovery;
   delete overrides[i].savedRecovery;
  }
  if((key==='oil'||key==='flurry')&&overrides[i].uses){
   delete overrides[i].uses[key];
   if(!Object.keys(overrides[i].uses).length)delete overrides[i].uses;
  }
  if(quickUse(i,key)&&(!direct||i===ui.who&&key===cfg.key))cfg.timerMessage='';
  if(key==='recovery'&&overrides[i].runes){
   const id=loadout(plan,i).selected.find(r=>r.key==='recovery')?.item.id;
   if(runeIDs.includes(id)&&overrides[i].runes.length&&(a==='coPick'||i===6)){
    overrides[i].runes=replaceRunes(overrides[i].runes,id);
    overrides[i].recovery=overrides[i].runes[0].id;
   }
   else delete overrides[i].runes;
  }
  if(!direct)cfg.key=key||cfg.key;
 }
}
