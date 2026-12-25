import {armoryFor,weaponPlan} from './armory.js?v=armory3';
import {tankMacros} from './macros.js?v=pull6';
import {roleNotes} from './opener.js?v=pull6';
import {recoveryFor,recoveryChoices} from './recovery.js?v=pull3';
import {cached,mergeRoster,exchange} from './sync.js?v=pull5';
import {mixedQuote} from './mixed.js?v=walls1';
import {players,tiers,marketNames,marketIds,icons,fallback} from './plan.js?v=walls1';
import {alternatives} from './alternatives.js?v=pull3';
import {rolePlans,coverage,slotRows,getRow,fillPlan,optionsFor,potionPlan,label,potionIds} from './slots.js?v=pull5';
import {quote,slotKey} from './engine.js?v=walls1';
import {startPrices,readSaved,save,source,HOUR} from './market.js?v=pull5';
import {ico,discord,jewel} from './icons.js';

const allMarkets=[...marketIds,...alternatives.map(a=>a.id)];
const nameFor=id=>marketNames[id]||alternatives.find(a=>a.id===id)?.name||'Market price';
const $=id=>document.getElementById(id);
const root=new URL('./',import.meta.url);
const qs=new URLSearchParams(location.search);
const slug=i=>players[i]?.name.toLowerCase()||'raid';
const who=i=>players[i]?.name||'Full raid';
const all=players.map((_,i)=>i);
const colors=['#efc181','#efc181','#efc181','#f68ebc','#68b5ff','#c1a6ff','#ffeaad'];
const roleIcons=['shield','swords','swords','hammer','bolt','moon','star'];
const getPlayer=s=>players.findIndex(p=>p.name.toLowerCase()===s);
const limit=(s,min,max,def)=>s!==null && /^\d+$/.test(s) && +s>=min && +s<=max? +s:def;
const cache=(key)=>{const val=readSaved('guild.'+key,{});return val && typeof val==='object'&&!Array.isArray(val)?val:{}};
const overrides=cache('overrides'), checks=cache('checked');
for(const id of Object.keys(overrides)) if(!allMarkets.includes(+id)||!Number.isSafeInteger(overrides[id])||overrides[id]<0) delete overrides[id];
let player=getPlayer(qs.get('player')||document.body.dataset.player),tier=limit(qs.get('tier'),0,2,1);
let bosses=limit(qs.get('bosses'),1,20,5),optional=qs.get('opt')!=='0',dark=qs.get('dark')==='1';
let matrix=qs.get('view')==='matrix',mode=(qs.get('view')==='pack'||(matrix&&qs.get('items')!=='buy'))?'pack':'buy';
if(matrix)player=-1;
let text='',hide=false,feed=fallback,phase='checking',costs,kit,progress,items;
const gold=n=>n==null?'—':n.toFixed(2)+'g';
const cash=n=>n==null?'—':(n<0?'−':n>0?'+':'')+gold(Math.abs(n));
const unit=n=>n===null?'Unlisted':n<1 && n>0?(n*100).toFixed(2)+'s':gold(n);
const exact=n=>n===null?'No listing':Math.floor(n/10000)+'g '+Math.floor(n%10000/100)+'s '+n%100+'c';
const time=()=>new Date(feed.t).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/New_York',timeZoneName:'short'});
const safe=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const manual=id=>Object.hasOwn(overrides,id);
const shortfall=r=>!!feed.listed && feed.listed[r.id]<r.q && !r.farm && r.unit!==null && !manual(r.id);
const mark=(id,s)=>'<i class="emblem" style="--hue:'+(colors[id]||'#f5c87c')+'">'+ico(s||roleIcons[id],20)+'</i>';
const statusKey='guild.checked';
const lineKey=r=>[player,mode,r.id,r.byPlayer.join('-')].join('.');
const done=r=>!!checks[lineKey(r)];
const urlFor=i=>new URL((i<0?'':slug(i)+'/')+'?'+params(i),root).href;
const gTotal=(q,kind)=>gold(q[kind])+(q.missing.length?'*':'');
const recoveries=['Demonic Rune','Dark Rune','Whipper Root Tuber','Major Healthstone'];
const shortTier=['Bare','Team','Sweat'];
let shared=cached(),net='loading',saving=-1,fetching=false,networkNote='';
let rollup,compare=player<0 && (!matrix||qs.has('preview')) && qs.has('tier'),preview=limit(qs.get('tier'),0,2,1);
let recoveryPending=limit(qs.get('recovery'),0,3,-1);
const realRaid=()=>player===-1 && !compare;
const config=()=>({
  slots:shared.map(s=>s.slots),picks:shared.map(s=>s.tier),recovery:shared.map(s=>s.recovery),
  optional:shared.map(s=>Boolean(s.extras)),prices:feed.prices,bosses,overrides
});
const ownRecovery=()=>recoveryFor(player,shared[player]?.version ? shared[player].recovery :
    recoveryPending!==-1?recoveryPending:player<3?2:dark?1:0);
const cfg=()=>({player,tier,slots:shared[player]?.slots,prices:feed.prices,bosses,optional,dark,overrides,recovery:player<0?undefined:ownRecovery()});
function params(i=player){
 const p=new URLSearchParams({bosses,view:matrix&&i<0?'matrix':mode});
 if(i<0&&matrix)p.set('items',mode);
 if(i<0&&compare){p.set('preview','1');p.set('tier',tier);p.set('opt',+optional);p.set('dark',+dark)}
 if(i>=0&&i===player&&shared[i].tier===null){p.set('tier',preview);p.set('recovery',ownRecovery());p.set('opt',+optional)}
 return p;
}
function clockLink(){
 const p=new URLSearchParams({player:slug(player),bosses});
 const plan=config();
 if(compare){plan.picks=all.map(()=>tier);plan.optional=all.map(()=>optional);plan.recovery=all.map(i=>i<3?2:dark?1:0);plan.slots=all.map(()=>({}))}
 if(plan.slots.some(s=>Object.keys(s).length))p.set('slots',JSON.stringify(plan.slots));
 p.set('roster',plan.picks.map(n=>n??'-').join(''));
 p.set('recovery',plan.recovery.join(''));
 p.set('extras',plan.optional.map(Number).join(''));
 return new URL('clock.html?rev=10&'+p,root).href;
}
function pickPlayer(i){
 player=i;matrix=false;compare=false;preview=1;recoveryPending=-1;optional=true;dark=false;mode='buy';update(true);
 if(window.innerWidth<=720)$('workspace').scrollIntoView({block:'start'});
}
function syncLabel(){
 return net==='loading'?'Connecting…':saving>=0?'Saving '+who(saving)+'…':net==='offline'?'Sync unavailable':'Synced';
}
function syncBar(){
 $('sync').innerHTML='<button class="syncBadge '+(net!=='online'?'wait':'')+'" data-action="sync" title="Refresh shared picks"><i></i>'+syncLabel()+ico('reset',14)+'</button>'+(player!==-1?'<button data-action="matrix" class="raidLink">'+ico('grid',16)+'Raid matrix · '+rollup.confirmed+'/7</button>':'<span class="syncCopy">Anyone with the link can edit</span>');
 $('syncError').innerHTML=networkNote?'<p>'+safe(networkNote)+' <button data-action="sync">Refresh</button></p>':'';
}
function redrawShared(){
 const focus=$('filter')===document.activeElement;
 const scrolled=document.querySelector('.tableScroll')?.scrollLeft||0;
 render();
 if(focus)$('filter')?.focus();
 const table=document.querySelector('.tableScroll');if(table)table.scrollLeft=scrolled;
}
async function refreshRoster(force=false){
 if(fetching||saving!==-1||(!force&&document.hidden))return;
 fetching=true;
 try{
  const data=await exchange();
  if(saving!==-1)return;
  const next=mergeRoster(shared,data.rows);
  const changed=shared.some((s,i)=>s.version!==next[i].version);
  const init=net!=='online';
  net='online';shared=next;
  if(force||(!networkNote.startsWith('Could not save')&&!networkNote.includes('changed elsewhere')))networkNote='';
  if(changed||init)redrawShared();else syncBar();
 }catch{
  net='offline';networkNote='Showing the last saved roster on this device. Edits need a connection.';syncBar();
 }finally{fetching=false}
}
async function writePick(patch){
 if(saving!==-1||player<0){toast('Wait for the previous save to finish.');return}
 if(net!=='online'){toast('Wait for the raid connection, then try again.');refreshRoster(true);return}
 const i=player,current=shared[i];
 const payload={player:slug(i),version:current.version,slots:current.slots,tier:current.tier,extras:optional,recovery:ownRecovery(),...patch};
 saving=i;networkNote='';syncBar();
 try{
  const response=await exchange(payload);
  shared=mergeRoster(shared,response.rows);net='online';
  if(response.conflict) {
    networkNote=who(i)+' changed elsewhere. Review the latest choice before trying again.';
    toast('Another player saved first. Review before changing it.');
  }else{
    if(player===i){preview=payload.tier??1;recoveryPending=-1}
    toast(who(i)+' · '+(patch.tier===null?'Bracket cleared':payload.tier===null?'Recovery saved. Choose a bracket.':'Saved to raid matrix'));
  }
 }catch{
  net='offline';networkNote='Could not save '+who(i)+'’s change. Refresh to check the roster before trying again.';
 }finally{
  saving=-1;redrawShared();history.replaceState(null,'',urlFor(player));
 }
}
const profiles=players.map(p=>armoryFor(p.name));
function profileLink(i){
 const {name,url}=profiles[i];
 const link=(label,href,title)=>'<a class="armLink" href="'+safe(href)+'" target="_blank" rel="noopener noreferrer" aria-label="'+safe(title)+'" title="'+safe(title)+'">'+label+' <span aria-hidden="true">↗</span></a>';
 if(!name)return link('Search',url,'Search the US Forever Armory for '+who(i));
 return '<span class="armActions">'+link('Armory',url,'View '+name+' on ClassicArmory')+
   link('Talents',url+'#talents','View talents for '+name+' on ClassicArmory')+'</span>';
}
function renderArmory(){
 const el=$('armory');
 if(player<0){
   if(el.querySelector('details'))return;
   const count=profiles.filter(p=>p.name).length;
   el.innerHTML='<details class="armDirectory"><summary>'+ico('people',18)+'Raid armory <span>'+count+' of '+players.length+' linked</span></summary>'+
     '<div class="armIntro">Select a name for the shopping list. Armory and Talents open in a new tab. Check the active build and gear against each player’s raid assignment.</div>'+
     '<div class="armGrid">'+players.map((p,i)=>'<div class="armMember"><button data-player="'+i+'" aria-label="Open '+p.name+'’s shopping list">'+mark(i)+'<span><b>'+p.name+'</b><small>'+safe(profiles[i].name||'Profile unlinked')+'</small></span></button>'+profileLink(i)+'</div>').join('')+'</div></details>';
   return;
 }
 const p=players[player],a=profiles[player];
 const weapons=weaponPlan(slotRows(player,kit)).map(({slot,key,item})=>
   '<button data-slot="'+key+'" aria-label="Change '+safe(p.name)+' weapon buff · '+slot+' · '+safe(item)+'">'+slot+' · '+safe(item)+' <span aria-hidden="true">›</span></button>').join('');
 const html='<section class="armProfile" aria-label="Character and raid gear"><div class="armMember">'+mark(player)+
   '<div><b>'+safe(a.name||p.name)+'</b><small>Assigned · '+safe(p.role)+' · Group '+p.party+'</small></div>'+profileLink(player)+'</div>'+
   '<div class="armReview"><p>'+(a.name?'':'Profile unlinked. ')+safe(a.check)+'</p><div><span>Planned</span>'+weapons+'</div></div></section>';
 if(el.innerHTML!==html)el.innerHTML=html;
}
function summary(){
 const n=rollup.confirmed;
 const coverageList=rollup.byPlayer.map((q,i)=>q?coverage(i,q):null);
 const score=key=>coverageList.reduce((sum,c)=>sum+(c?.[key]||0),0);
 const waiting=net!=='online'&&!shared.some(s=>s.version);
 const value=key=>waiting?'—':gTotal(rollup,key);
 $('overview').innerHTML=player>=0?'':'<div class="overviewTop"><span><b>Confirmed raid</b> <span class="muted">'+n+' of 7</span></span><button data-action="compare">'+(compare?'Show confirmed raid':'Compare brackets')+'</button></div><div class="raidStats"><div><small>Upfront</small><b>'+value('upfront')+'</b></div><div><small>Per boss</small><b>'+value('perBoss')+'</b></div><div><small>Pending</small><b>'+(waiting?'—':7-n)+'</b></div><button data-action="coverageDetails" '+(!n?'disabled':'')+'><small>Buff slots</small><b>'+(n?score('filled')+'/'+score('total')+' ›':'—')+'</b></button></div>'+(rollup.missing.length?'<p class="accent">* Partial cost · '+rollup.buy.filter(r=>r.missing.length).map(r=>safe(r.name)).join(', ')+' unpriced</p>':'');
 if(realRaid()){
   $('assignments').innerHTML='<div class="orderGuide">Choose a name to edit a plan. Totals include confirmed players only.</div><div class="peopleTable"><div class="pRow pHead"><span>Player</span><span>Bracket</span><span>Buffs</span><span>Recovery</span><span>Upfront</span><span>Per boss</span></div>'+shared.map((s,i)=>{
     const q=rollup.byPlayer[i];
     return '<button class="pRow" data-player="'+i+'"><span class="pName">'+mark(i)+'<b>'+who(i)+'</b></span><span class="pTier t'+s.tier+'">'+(q?tiers[s.tier]+(Object.keys(s.slots).length?' · custom':''):'Pending')+'</span><span class="pFill">'+(q?badge(coverageList[i]):'—')+'</span><span class="pRec">'+(q?(s.recovery===3?1:2)+'× '+recoveries[s.recovery]:'—')+'</span><span class="pCost">'+(q?gTotal(q,'upfront'):'—')+'</span><span class="pBoss">'+(q?gTotal(q,'perBoss'):'—')+'</span></button>';
   }).join('')+'</div>';
 }else $('assignments').innerHTML='';
 const s=shared[player];
 $('instructions').innerHTML=player<0?(compare?'<p>Preview all seven at one bracket. This won’t change anyone’s saved choice.</p>':''):'<div class="pickInfo"><span>'+(s.tier===null?'<b>Pending.</b> Previewing '+tiers[tier]+'. Click a bracket to save it for '+who(player)+'.':'<b>'+tiers[s.tier]+' saved.</b> Changing brackets keeps custom swaps.')+'</span>'+(s.tier===null?'':'<button data-action="unpick">Clear plan</button>')+'</div>';
}
function recoveryPanel(){
 const el=$('recovery');
 if(player<0){el.innerHTML='';return}
 const current=ownRecovery();
 const prices=overrides[20520]??feed.prices[20520]??null;
 const costs=['Farm 2',prices===null?'2 · No listing':'2 · '+gold(prices*2/10000),'Farm 2','1 · Conjured'];
 const note=current===3?'Ask a warlock before zoning in. One Major Healthstone per player.':current===2?'Use if injured. Keep moving during Squall.':'Mana at a health cost. Use only at safe HP.';
 el.innerHTML='<div class="recoverTitle"><b>Recovery item</b><small>Separate 2 min cooldown · choose one</small></div><div class="recoverChoices '+(player<3?'warrior':'')+'">'+recoveryChoices(player).map(i=>'<button data-recovery="'+i+'" aria-pressed="'+(i===current)+'">'+ico(i===current?'tick':i>1?'star':'bolt',15)+'<span>'+recoveries[i]+'<small>'+costs[i]+'</small></span></button>').join('')+'</div><p class="recNote">'+note+'</p>';
}
const warnSlot=(r)=>r.missing.length?'No listing':r.farm?'Farm':unit(r.upfront);
const clockTime=t=>(t<0?'−':'')+Math.floor(Math.abs(t)/60)+':'+String(Math.abs(t)%60).padStart(2,'0');
function badge(c){
 return '<span class="coverage '+(c.filled===c.total?'full':'')+'">'+c.filled+'/'+c.total+'</span>';
}
function slotsPanel(){
 tankMacros($('tankMacros'),{show:player===0,flurry:getRow(kit,12450)?.q>=4,oil:getRow(kit,8956)?.q>=5});
 if(player<0){
  $('loadout').innerHTML=$('timing').innerHTML=$('buffs').innerHTML='';return;
 }
 const c=coverage(player,kit),s=shared[player],edits=Object.keys(s.slots).length;
 $('loadout').innerHTML='<div class="loadHead"><div><b>'+(s.tier===null?tiers[tier]+' preview':edits?'Custom plan':'Current plan')+'</b> · '+gTotal(kit,'upfront')+' upfront · '+gTotal(kit,'perBoss')+' / boss</div><button data-action="jumpBuy">Go to checklist ↓</button></div><div class="coverageBar"><b>'+badge(c)+' buff slots planned</b><div>'+(edits?'<button data-action="resetSlots">Reset swaps</button>':'')+(c.filled<c.total?'<button class="fill" data-action="fill">Fill gaps</button>':'')+'</div></div>'+
 (c.missing.length?'<p>Open · '+c.missing.join(', ')+'</p>':'')+(kit.missing.length?'<p class="accent">* Partial cost · '+kit.buy.filter(r=>r.missing.length).map(r=>safe(r.name)).join(', ')+' unpriced</p>':'');
 const plan=potionPlan(player,kit);
 const note=player>=5?'Both priests prepot for icicles. Keep one spare Frost. Use mana when down 2,250+ and ready, 2 min from your last dose.':player<3?'3:15 is readiness only. Use Rage at ≤20% after Bongclam confirms threat. Third Frost is a spare.':'Keep at least 2 min between actual doses.';
 $('timing').innerHTML='<div class="recoverTitle"><b>Timeline potions · shared 2 min</b><a href="'+clockLink()+'">Raid clock ↗</a></div><div class="potionLine">'+plan.map(([t,id,name])=>'<span><b>'+clockTime(t)+(id===13442?'+':'')+'</b>'+name+'</span>').join('')+'</div><p class="recNote">'+note+(plan[0][0]===-170?' Frost is for Squall ticks. Skip Beast if late. Full DPS on Jaketroll’s GO at ~0:15.':'')+'</p>'+'<p class="recNote accent">'+safe(roleNotes[player])+'</p>'+(player===3?'<p class="recNote accent">20% HP · Judge Seal of Fury in range. After 3s confirm threat, use oil and Flurry, then release the warriors at ≤20%.</p>':'');
 const rowset=slotRows(player,kit);
 let html='<div class="recoverTitle"><b>Buff slots</b><small>Price for the full purchase</small></div><p class="recNote">Choose an item to swap ranks or leave a slot open. Pre-pull elixirs leave your potion timer available.</p>';
 for(const [type,heading] of [['buff','Pre-pull buffs'],['action','Fight items'],['optional','Conditional buffs']]){
  const group=rowset.filter(s=>s.kind===type);
  if(!group.length)continue;
  html+='<div class="slotGroup">'+heading+'</div>';
  for(const {key,title,r,partial} of group){
   const pin=Object.hasOwn(s.slots,key);
   html+='<button class="slotRow '+(!r&&type==='buff'?'gap':'')+'" data-slot="'+key+'"><span>'+title+(pin?'<small>Custom</small>':'')+'</span><b>'+(r?icon(r)+'<span>'+(r.q>1?r.q+'× ':'')+safe(r.name)+(partial?'<small class="accent">'+partial+' open</small>':'')+'</span>':type==='buff'?'Open slot':'Not planned')+'</b><span>'+(r?warnSlot(r):'Choose')+' <i>›</i></span></button>';
  }
 }
 $('buffs').innerHTML=html+'<p class="recNote">Counts represent the planned buffs for this role. Conditional buffs and fight items are separate. Check stat overlap with your group buffs.</p>';
}
let pendingEdit=null;
function beginEdit(patch){
 pendingEdit={player,version:shared[player].version,patch};
}
function editOkay(){
 if(!pendingEdit||pendingEdit.player!==player||pendingEdit.version!==shared[player]?.version){
   close();toast('The plan changed. Open this slot again.');return false;
 }
 return true;
}
function describeChoice(r,key){
 if(key===12451)return r.id===12451?'+30 Strength · 30m':r.note.split('.')[0]+' · '+r.dur;
 if(key===12820)return r.id===12460?'+40 Attack Power · 10m':'+35 Attack Power · 30m';
 if(key===250333)return 'Up to +'+({250330:10,250331:20,250332:30,250333:40}[r.id])+' healing · '+r.dur+' · '+r.cd+' cooldown.';
 if(key===3826)return '+'+({20004:20,3826:12,3388:6,3382:2}[r.id])+' HP every 5 seconds · '+r.dur;
 if(r.id===20750)return '+24 spell damage and healing · 5 charges per bottle.';
 return r.note;
}
function openSlot(key){
 const s=slotRows(player,kit).find(a=>a.key===key);if(!s)return;
 const state=shared[player];
 const choice=optionsFor(s,cfg()),base=getRow(quote({...cfg(),slots:{}}),key);
 const tip=key===12451?'One Strength slot. Pick Juju Power or one Strength elixir. You can also use Juju Might or Winterfall Firewater in the separate Attack Power slot.':key===12820?'One Attack Power slot. Pick Juju Might or Winterfall Firewater. You can also use Juju Power or a Strength elixir.':key===250333?'One healing elixir. Drink before pull. The 3-second cooldown leaves the 2-minute potion slot free.':key===3826?'Pick one rank. Major adds up to 384 HP over regular in four minutes before overhealing.':key===250329?'Phalanx fills health and armor. Fortitude fills only health.':key===13452?'Mongoose covers both Agility and crit. A second crit elixir cannot add another 2%.':key===250348?'Whale covers Spirit and crit. With Divine Spirit, a Spirit-only elixir may add nothing.':key===13510?'Pick one flask for two hours. It persists through death.':key===250081?'Choose one Well Fed buff. Chili can be added separately.':key===20750&&player===3?'Coat the tank weapon only. The DPS weapon has a separate stone.':'Choose one option. Prices include whole bottles or turn-in materials.';
 let html='<p>'+tip+'</p>'+(state.tier===null?'<p class="accent">Choosing an item also saves '+tiers[tier]+' for '+who(player)+'.</p>':'')+'<div class="optionList">';
 for(const {code,r} of choice){
    const active=s.r&&s.r.id===r.id&&s.r.q===r.q;
    const diff=s.r?.upfront!=null&&r.upfront!=null?r.upfront-s.r.upfront:null;
    html+='<button aria-pressed="'+Boolean(active)+'" data-swap="'+key+'" data-value="'+code+'"><span><b>'+(r.q>1?r.q+'× ':'')+safe(r.name)+'</b><small>'+safe(describeChoice(r,key))+'</small></span><span>'+warnSlot(r)+'<small>'+(active?'Selected':diff!=null&&diff!==0?cash(diff):'')+'</small></span></button>';
 }
 html+='</div><div class="buttons"><button data-swap="'+key+'" data-value="auto">Use bracket default</button><button data-swap="'+key+'" data-value="0">Leave open</button></div><p>'+tiers[tier]+' default · '+(base?safe(base.name):'Open')+'</p>';
 beginEdit(null);show(s.title,html);
}
function fillSlots(){
 const result=fillPlan(player,kit,cfg());
 const slots={...shared[player].slots,...result.changes};
 const next=quote({...cfg(),slots});
 const amount=next.missing.length||kit.missing.length?'Partial cost':cash(next.upfront-kit.upfront)+' upfront';
 beginEdit({tier,slots});
 show('Fill buff gaps','<p>Use the lowest listed cost for full coverage. Keep the role’s flask and food stat. Review any replacements below.</p>'+result.rows.map(({title,old,r})=>'<div class="fillRow"><span>'+title+'<b>'+(old?safe(old.name)+' → ':'')+safe(r.name)+'</b></span><b>'+warnSlot(r)+'</b></div>').join('')+(result.unavailable.length?'<p>Still open · no listed option for '+result.unavailable.join(', ')+'.</p>':'')+(result.rows.length?'<div class="pair"><b>'+amount+'</b><span>'+gTotal(next,'upfront')+' total</span></div><button class="primary" data-action="commitEdit">Save '+tiers[tier]+' with '+result.rows.length+' changes</button>':''));
}
function resetSlots(){
 beginEdit({slots:{}});
 show('Reset item swaps','<p>Restore '+who(player)+'’s '+tiers[tier]+' defaults. Keep the recovery choice and optional item setting.</p><button class="primary" data-action="commitEdit">Reset swaps</button>');
}
function coverageDetails(){
 const panels=rollup.byPlayer.map((q,i)=>{
  if(!q)return '';
  const c=coverage(i,q),problems=[...c.missing,...c.unpriced.map(n=>n+' unpriced')];
  return '<button class="coverageDetail" data-player="'+i+'"><b>'+who(i)+' '+badge(c)+'</b><span>'+(problems.length?safe(problems.join(', ')):'All role buffs planned')+'</span></button>';
 }).join('');
 show('Buff coverage','<p>Only confirmed players count. Select a player to review their plan. A planned item can still lack an auction price.</p>'+panels);
}

function nav(){
  $('shopNav').innerHTML=ico('bag')+'Shopping list';
  $('matrixNav').innerHTML=ico('grid')+'Raid matrix';
  $('clock').innerHTML=ico('clock')+'Raid clock';
  $('shopNav').setAttribute('aria-pressed',!matrix);
  $('matrixNav').setAttribute('aria-pressed',matrix);
  $('clock').href=clockLink();
  $('share').innerHTML=discord+'<span>Share<span class="wide"> to Discord</span></span>';
  $('stats').innerHTML='<span>'+ico('people')+'7 players</span><span>'+ico('clock')+'4:00 target</span><span>'+ico('realm')+'US PvP · Horde</span>';
}
function roster(){
 $('roster').innerHTML='<div class="asideCard"><div class="label asideLabel">Raid roster<span>'+rollup.confirmed+'/7</span></div><div id="members">'+[-1,...all].map(i=>{
  const p=players[i];
  return '<button data-player="'+i+'" aria-pressed="'+(player===i)+'">'+mark(i,i<0?'people':null)+'<span><b>'+who(i)+'</b><small>'+(p?p.role.replace(' / DPS','').replace(' / Off-tank',' · OT'):rollup.confirmed+' of 7 confirmed')+'</small></span>'+(p?'<small class="group t'+shared[i].tier+'">'+(shortTier[shared[i].tier]||'Pending')+'</small>':'')+'</button>';
 }).join('')+'</div></div><section class="guide">'+(player<0?'<b>Pull reminder</b><p>Beast −2:50 for melee. Frost −1:00 for priests, −0:45 for melee. Fury Bloodrage and stack five Sunders together. Jake uses Deceit and pools rage. Tabbi starts the combo on the chase. Hybrids ease off at Taunt. Hold burst for GO.</p>':'<b>'+who(player)+' · Group '+players[player].party+'</b><p>'+safe(players[player].job)+'</p>')+'<a href="'+$('clock').href+'">'+ico('clock',16)+'Open raid clock</a></section>';
}
function status(){
 const stale=Date.now()-feed.t>2*HOUR;
 const label=phase==='checking'?'Checking prices':phase==='offline'?(feed.checked?'Offline · saved prices':'Offline · sample prices'):stale?'Older prices':'Auction House';
 $('source').innerHTML='<button data-action="market" class="feed '+(phase==='checking'||phase==='offline'||stale?'old':'')+'"><span class="dot"></span><span>'+label+'</span><span class="stamp">'+time()+'</span>'+ico('info',15)+'</button>';
}
function brackets(){
 if(realRaid()){$('brackets').innerHTML='';return}
 $('brackets').innerHTML=costs.map((q,i)=>{
  const active=player>=0?shared[player].tier===i:i===tier,change=i?(q.deltaPerBoss===null?'Partial quote':cash(q.deltaPerBoss)+'<span class="deltaSuffix"> / boss</span>'):'Base cost';
  const dps=q.deltaDps>.05&&!q.dpsUnmodeled?.length?'<span class="gain">+'+Math.round(q.deltaDps)+' DPS est.</span>':'';
  return '<button class="tier t'+i+'" data-tier="'+i+'" aria-pressed="'+active+'"><div class="tierHead">'+jewel(i)+'<b>'+tiers[i]+'</b><i class="radio">'+(active?ico('tick',14):'')+'</i></div><div class="tierValue">'+gTotal(q,'upfront')+' <small>upfront</small></div><div class="each">'+gTotal(q,'perBoss')+' <small>/ boss</small></div><div class="delta">'+change+dps+'</div></button>';
 }).join('');
}
function choices(){
 $('choices').innerHTML='<div class="stepper">'+ico('flask',17)+'<span>Bosses per flask</span><button data-step="-1" aria-label="One fewer boss" '+(bosses===1?'disabled':'')+'>'+ico('minus',16)+'</button><b>'+bosses+'</b><button data-step="1" aria-label="One more boss" '+(bosses===20?'disabled':'')+'>'+ico('plus',16)+'</button></div><button data-action="options" class="quiet">'+ico('gear',18)+'Options'+(!optional||dark||Object.keys(overrides).length?' •':'')+'</button>';
 let lines=[];
 if(!realRaid()&&kit.dpsUnmodeled?.length)lines.push('DPS estimates hidden for swaps without a damage model.');
 if(!realRaid() && !kit.missing.length && costs.some(c=>c.missing.length)) lines.push('* A bracket with unpriced items shows a partial total.');
 if(kit.missing.length) lines.push('* Known subtotal. '+kit.missing.length+' unpriced '+(kit.missing.length===1?'item':'items')+'. Select the item to enter a price.');
 if(kit.buy.some(shortfall)) lines.push('Some quantities exceed auction supply. Check flagged items.');
 if(kit.buy.some(r=>manual(r.id))) lines.push('Custom prices applied on this device.');
 if(compare&&(dark||!optional))lines.push([dark?'Buying Dark Runes':'',!optional?'Optional extras excluded':''].filter(Boolean).join(' · '));
 $('warning').innerHTML=lines.map(x=>'<p>'+x+'</p>').join('');
}
function toolbar(){
 $('toolbar').innerHTML='<div class="switch">'+['buy','pack'].map((key,i)=>'<button data-mode="'+key+'" aria-pressed="'+(key===mode)+'">'+ico(i?'box':'cart',17)+(i?'Pack list':'Buy list')+'</button>').join('')+'</div><div class="tools"><label class="search">'+ico('search',17)+'<input id="filter" type="search" placeholder="Find item" aria-label="Find item"></label><button data-action="copy" title="Copy active list" aria-label="Copy active list">'+ico('copy',18)+'<span>Copy</span></button></div>';
 $('filter').value=text;
 $('filter').oninput=e=>{text=e.target.value;rows()};
}
function totals(){
 const checked=items.filter(done),todo=items.filter(r=>!done(r));
 const balance=todo.reduce((acc,r)=>acc+(r.upfront??0),0);
 progress=checked.length;
 $('totals').innerHTML='<div class="progress"><span class="track"><i style="width:'+progress/Math.max(1,items.length)*100+'%"></i></span>'+progress+' / '+items.length+(mode==='buy'?' collected':' packed')+'</div>'+(mode==='buy'?'<strong>'+gold(balance)+(todo.some(r=>r.missing.length)?'*':'')+' left to buy</strong>':'')+'<span class="flex"></span><label><input type="checkbox" data-hide '+(hide?'checked':'')+'>Hide done</label><button class="reset" data-action="reset" '+(!progress?'disabled':'')+' aria-label="Clear checks" title="Clear checks">'+ico('reset',16)+'</button>';
}
function icon(r) {
 const src=(r.id===9421?"https://wow.zamimg.com/images/wow/icons/medium/inv_stone_04.jpg":icons[r.id]), color=['#77cdbd','#c38aed','#90b7f7','#faba7a','#78c0e7','#efa362'][r.id%6];
 return '<span class="itemArt" style="--art:'+color+'">'+ico(r.flask?'flask':r.farm?'star':/Potion|Elixir|Oil/.test(r.name)?'flask':/Bandage/.test(r.name)?'box':'bolt',19)+(src?'<img width="32" height="32" loading="lazy" referrerpolicy="no-referrer" src="'+safe(src)+'" alt="">':'')+'</span>';
}
document.addEventListener('error',e=>{if(e.target.matches?.('.itemArt img')) e.target.remove()},true);
function categoryOf(r){
 const id=slotKey(r.forItems?.[0]??r.id);
 if(potionIds.includes(id))return 'Timeline potion · 2 min';
 if([11951,12662,20520,9421].includes(id))return 'Recovery · separate 2 min';
 return label(id,player)||'';
}
function rows(){
 totals();
 const filtered=items.filter(r=>(!hide||!done(r)) && (r.name+' '+r.note+' '+(r.forItems||[]).map(id=>kit.pack.find(p=>p.id===id)?.name).join(' ')).toLowerCase().includes(text.toLowerCase().trim()));
 let header=matrix?players.map((p,i)=>'<th><button data-player="'+i+'">'+p.name+(realRaid()?'<small class="matrixTier t'+shared[i].tier+'">'+(shortTier[shared[i].tier]||'Pending')+'</small>':'')+'</button></th>').join('')+'<th>Total</th>':'<th>Qty</th>'+(mode==='buy'?'<th>Each</th>':'<th>Lasts</th><th>CD</th>')+'<th>Upfront</th><th>Per boss</th>';
 let markup='<div class="tableScroll" tabindex="0" aria-label="Item list"><table class="'+(matrix?'matrix':mode)+'"><thead><tr><th scope="col">'+(mode==='buy'?'Item':'Consumable')+'</th>'+header+'</tr></thead><tbody>';
 for(const [i,t] of tiers.entries()){
  const group=filtered.filter(r=>r.tier===i);if(!group.length)continue;
  markup+='<tr class="divider t'+i+'"><th colspan="'+(matrix?9:mode==='buy'?5:6)+'"><span>'+t+'</span></th></tr>';
  for(const r of group){
   const ticked=done(r);
   const flag=r.conjured?'Conjured':r.farm?'Farm':r.missing.length?'Unpriced':mode==='buy'&&shortfall(r)?'Low supply':r.markets.some(manual)?'Custom':r.optional?'Optional':'';
   const quantities=matrix?r.byPlayer.map(n=>'<td class="'+(n?'':'empty')+'">'+(n||'–')+'</td>').join('')+'<td>'+r.q+'</td>':'<td>'+r.q+'</td>'+(mode==='buy'?'<td class="sub">'+(r.farm?'—':unit(r.unit))+'</td>':'<td class="sub">'+r.dur+'</td><td class="sub">'+r.cd+'</td>')+'<td class="cost">'+(r.farm?'—':gold(r.upfront))+'</td><td>'+(r.farm?'—':gold(r.perBoss))+'</td>';
   markup+='<tr class="item '+(ticked?'done':'')+'"><td><div class="name"><label><input type="checkbox" data-check="'+r.id+'" '+(ticked?'checked':'')+' aria-label="Mark '+safe(r.name)+' done"></label><button class="open" data-item="'+r.id+'">'+icon(r)+'<span>'+safe(r.name)+(flag?' <small>'+flag+'</small>':'')+(categoryOf(r)?'<span class="categoryTag">'+categoryOf(r)+'</span>':'')+(mode==='buy'&&!matrix&&!r.farm?'<span class="unitMobile">'+unit(r.unit)+' each</span>':'')+'</span></button></div></td>'+quantities+'</tr>';
  }
 }
 markup+='</tbody></table></div>';
 $('rows').innerHTML=filtered.length?markup:'<div class="emptyState">'+(hide&&items.every(done)?'Everything is checked off.':'No matching items.')+' <button data-action="all">Show all</button></div>';
}
function render(){
 const build=$('buildLink');
 if(build){
  const url=new URL('damage.html?guild=forecast',root);
  if(player>=0)url.searchParams.set('player',slug(player));
  build.href=url.href;build.textContent=player>=0?'Gear, role & DPS · '+players[player].name:'Raid planner · Builds, parties, swaps & DPS';
 }
 rollup=mixedQuote(config());
 if(player>=0){
   tier=shared[player].tier??preview;
   if(shared[player].version)optional=!!shared[player].extras;
 }else tier=preview;
 costs=realRaid()?[]:tiers.map((_,i)=>quote({...cfg(),tier:i}));
 kit=realRaid()?rollup:costs[tier];items=kit[mode];
 document.querySelector('.sheet').hidden=items.length===0;
 $('notes').hidden=items.length===0;
 syncBar();summary();renderArmory();recoveryPanel();slotsPanel();
 nav();roster();status();brackets();choices();toolbar();rows();
 $('title').textContent=matrix?'Raid matrix':(player===-1?'Raid shopping list':who(player)+'’s list');
 $('notes').innerHTML='<p>'+(matrix?'Select a player name to open their list. ':'')+(mode==='buy'?'Buy whole bottles, spare potions and turn-in materials. Select an item for exact unit prices and assignments.':'Pack the finished items after turn-ins. Weapon oils count in charges.')+'</p><p>Flasks last two hours through death. Prices use the lowest listed ask. Large orders can cost more.</p><button data-action="market">'+ico('info',16)+'How pricing works</button>';
 document.title=(matrix?'Raid matrix':who(player))+' · Chillhowl · blob.ink';
}
function update(reset=false){
 if(reset) {text='';hide=false}
 render();
 history.replaceState(null,'',urlFor(player));
}
function close(){ $('dialog').close() }
function show(title,body) {
 const d=$('dialog');d.innerHTML='<div class="dialogTop"><h2 id="dialogTitle">'+safe(title)+'</h2><button data-action="close" aria-label="Close">'+ico('close',22)+'</button></div>'+body;
 if(!d.open)d.showModal();
}
let toastTimer;
function toast(message){$('toast').textContent=message;$('toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),2700)}
async function copy(str) {
 try{await navigator.clipboard.writeText(str); if($('dialog').open) close();toast('Copied to clipboard');}
 catch{show('Copy text','<p>Select the text and copy it to your clipboard.</p><textarea rows="8" readonly id="copyText"></textarea>');$('copyText').value=str;$('copyText').select()}
}
function priceInfo() {
 const sourceLabel=phase==='checking'?'Checking the auction house…':phase==='offline'?(feed.checked?'The feed is unavailable. Using your last saved prices.':'The feed is unavailable. Using the bundled example snapshot.'):Date.now()-feed.t>2*HOUR?'The latest snapshot is more than two hours old.':'Prices update hourly while the page is open.';
 show('Auction House','<p class="accent">US PvP · Horde · '+time()+'</p><p>'+sourceLabel+'</p><p>Found '+marketIds.filter(id=>feed.prices[id]).length+' of '+marketIds.length+' core market items and '+alternatives.filter(a=>feed.prices[a.id]).length+' of '+alternatives.length+' alternatives. Each estimate uses the lowest unit ask. Select any item for supply and price details.</p><h3>Upfront</h3><p>Starting with empty bags, each raider buys whole flasks, oil bottles, full turn-in batches and backup potions. Farmed items cost no gold.</p><h3>Per boss</h3><p>Count charges used and spread each flask over '+bosses+' boss'+(bosses===1?'':'es')+'. Exclude one spare frost potion per priest and warrior. Each upgrade includes earlier brackets and credits replaced items. Sweat Lord swaps Firewater for Juju Might.</p><h3>Damage estimates</h3><p>Approximate gain over the previous bracket for a four-minute fight. The model assumes 75% melee contact and 90% Shadow uptime. It gives no DPS credit for healing or survival.</p><a class="link" target="_blank" rel="noopener" href="'+source+'">View AuctionHouse.tk.gg</a>');
}
function options(){
 const opt=realRaid()?'':('<label class="option"><input type="checkbox" id="opt" '+(optional?'checked':'')+'><span>Include optional items<small>Conditional extras in Sweat Lord, including Crystal Charges and Juju Escape.</small></span></label>');
 const rune=compare?'<label class="option"><input type="checkbox" id="dark" '+(dark?'checked':'')+'><span>Preview Dark Runes for mana users</span></label>':'';
 show('Shopping options','<form id="opts">'+opt+rune+(realRaid()?'<p>Select a player to edit their buff slots, recovery item or optional extras.</p>':'')+'<p>Select an item in the buy list to set a custom price. Custom prices and checks stay on this device.</p>'+(Object.keys(overrides).length?'<button type="button" class="quiet" data-action="clear">Clear custom prices ('+Object.keys(overrides).length+')</button>':'')+'<button class="primary">'+(realRaid()?'Done':'Apply options')+'</button></form>');
 $('opts').onsubmit=e=>{
   e.preventDefault();
   const extras=$('opt')?.checked??true;dark=$('dark')?.checked??false;close();
   if(player>=0 && extras!==optional)writePick({extras});
   else {optional=extras;update()}
 };
}
function detail(id) {
 const r=items.find(x=>x.id===id);if(!r)return;
 const rid=slotKey(r.forItems?.[0]??r.id);
 const category=potionIds.includes(rid)?'Timeline · shared 2 min potion cooldown':[11951,12662,20520,9421].includes(rid)?'Recovery · separate 2 min cooldown':label(rid,player);
 let html=(category?'<p class="accent">'+category+' · '+r.dur+(r.cd!=='—'?' · '+r.cd+' CD':'')+'</p>':'')+(rid===250333?'<p>Drink before pull. This elixir leaves the Frost and Mana potion cooldown available.</p>':'')+'<p>'+safe(r.note)+'</p><div class="allocations">'+r.byPlayer.map((q,i)=>q?'<button data-player="'+i+'">'+who(i)+' <b>×'+q+'</b></button>':'').join('')+'</div>';
 html+='<div class="pair"><span>Upfront <b>'+gold(r.upfront)+'</b></span><span>Per boss <b>'+gold(r.perBoss)+'</b></span></div>';
 if(mode==='buy' && r.forItems.some(n=>n!==r.id))html+='<h3>Turn in for</h3><p>'+r.forItems.map(id=>{let p=kit.pack.find(x=>x.id===id);return p.q+' × '+safe(p.name)}).join(', ')+'</p>';
 if(mode==='pack')html+='<p>Duration '+r.dur+' &nbsp; · &nbsp; Cooldown '+r.cd+'</p>';
 for(const m of r.markets){
  const a=feed.prices[m]??null,d=feed.depth?.[m],s=feed.listed?.[m];
  html+='<h3><a class="link" target="_blank" rel="noopener" href="'+source+'/'+m+'">'+safe(nameFor(m))+'</a></h3><p>'+exact(a)+' each'+(s!=null?' · '+s+' listed':'')+(d!=null?' · '+d+' within 5%':'')+'</p>';
  if(mode==='pack')html+='<p>Buy '+kit.buy.find(x=>x.id===m).q+' total for this list.</p>';
 }
 if(id===3826){
   const major=feed.prices[20004],basic=feed.prices[3826];
   const offer=major?exact(major)+' each'+(basic?' ('+cash((major-basic)/10000)+' vs regular)':''):(feed.checked?'No listing in this snapshot.':'Waiting for auction data.');
   html+='<h3><a class="link" target="_blank" rel="noopener" href="'+source+'/20004">Major Troll’s Blood Elixir</a></h3><p>'+offer+'</p><p>20 HP every 5 seconds versus 12 for regular. Up to 384 extra HP over four minutes if none is overhealing. This comparison is outside the total.</p>';
 }
 if(player>=0&&rolePlans[player].some(s=>s.key===rid))html+='<button class="quiet" data-slot="'+rid+'">Change '+label(rid,player).toLowerCase()+' ›</button>';
 if(!r.farm && mode==='buy') html+='<form id="edit"><label>Custom price per unit in gold<input id="price" type="number" required step="0.0001" min="0" max="1000000" placeholder="e.g. 41.2488" value="'+(manual(id)?overrides[id]/10000:'')+'"></label><p>Use 0 for guild supply. Only you see custom prices.</p><div class="buttons"><button class="primary">Set price</button>'+(manual(id)?'<button type="button" data-remove="'+id+'">Use market</button>':'')+'</div></form>';
 show(r.q+' × '+r.name,html);
 if($('edit'))$('edit').onsubmit=e=>{e.preventDefault();overrides[id]=Math.round($('price').valueAsNumber*10000);save('guild.overrides',overrides);close();update()};
}
function shareText(list=false) {
 const changes=kit.buy.some(r=>manual(r.id));
 const title='**Chillhowl · '+who(player)+' · '+(realRaid()?rollup.confirmed+'/7 confirmed':tiers[tier]+(player<0||shared[player].tier===null?' preview':''))+'**';
 const stamp=(!feed.checked?'Example · ':phase==='offline'||Date.now()-feed.t>2*HOUR?'Saved snapshot · ':'')+'US PvP Horde · '+time()+(changes?' · Custom prices':'');
 const lines=[title,gTotal(kit,'upfront')+' upfront · '+gTotal(kit,'perBoss')+' per boss · '+bosses+' boss'+(bosses===1?'':'es')+'/flask',stamp];
 if(kit.missing.length)lines.push('* Partial quote, '+kit.missing.length+' unpriced.');
 if(!list && realRaid())lines.push(...shared.map((s,i)=>{
  if(s.tier===null)return who(i)+' · Pending';
  const q=rollup.byPlayer[i],c=coverage(i,q);
  return who(i)+' · '+tiers[s.tier]+' · '+c.filled+'/'+c.total+' buffs · '+recoveries[s.recovery]+' · '+gTotal(q,'upfront');
 }));
 if(!list && player>=0){
   const c=coverage(player,kit);
   const a=profiles[player];
   if(a.name)lines.push('Armory · '+a.name+' · <'+a.url+'>');
   lines.push('Buffs · '+c.filled+'/'+c.total+' planned','Recovery · '+recoveries[ownRecovery()]);
   lines.push(potionPlan(player,kit).map(([t,id,name])=>clockTime(t)+(id===13442?'+':'')+' '+name).join(' → '));
   lines.push('Pull · '+roleNotes[player]);
   if(c.missing.length)lines.push('Open · '+c.missing.join(', '));
 }
 if(list){
  lines.push('**'+(mode==='buy'?'Buy list':'Pack list')+'**');
  lines.push(...items.map(r=>r.q+'× '+r.name+(r.conjured?' (conjured)':r.farm?' (farm)':'')));
 }
 lines.push(urlFor(player));
 return lines.join('\n');
}
function share(){
 show('Share to Discord','<p>The link opens the current plan. Prices and picks below reflect this snapshot.</p><textarea id="message" rows="6" readonly></textarea><div class="buttons"><button class="primary" data-action="discord">'+discord+'Copy message</button><button data-action="url">'+ico('link',17)+'Copy link</button></div><button class="quiet allLinks" data-action="rosterLinks">'+ico('people')+'Copy all 7 player links</button><p>Checks and personal price overrides stay on your device.</p>');
 $('message').value=shareText();
}
const actions={
 coverageDetails,fill:fillSlots,resetSlots,
 jumpBuy(){document.querySelector('.sheet').scrollIntoView({block:'start'})},
 commitEdit(){if(editOkay()){close();writePick(pendingEdit.patch)}},

 list(){matrix=false;mode='buy';compare=false;update(true)},
 matrix(){player=-1;matrix=true;compare=false;optional=true;dark=false;mode='pack';update(true)},
 sync(){refreshRoster(true)},
 unpick(){beginEdit({tier:null,slots:{},extras:true,recovery:player<3?2:0});show('Clear '+who(player)+'’s plan?','<p>This removes their saved bracket, recovery choice and item swaps from the shared roster.</p><div class="buttons"><button data-action="close">Cancel</button><button data-action="commitEdit">Clear shared plan</button></div>')},
 compare(){compare=!compare;preview=1;optional=true;dark=false;update(true)},
 market:priceInfo, options, close, share,
 discord:()=>copy(shareText()),url:()=>copy(urlFor(player)),copy:()=>copy(shareText(true)),
 rosterLinks:()=>copy('**Chillhowl · Select your name and bracket**\n'+players.map((p,i)=>p.name+' · '+new URL(slug(i)+'/',root).href).join('\n')),
 clear(){for(const id in overrides) delete overrides[id];save('guild.overrides',{});update();options()},
 reset(){items.forEach(r=>delete checks[lineKey(r)]);save(statusKey,checks);rows()},
 all(){text='';hide=false;toolbar();rows()}
};
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.action)actions[d.action]();
 if(d.player!=null){if($('dialog').open)close();pickPlayer(+d.player)}
 if(d.slot!=null&&player>=0)openSlot(+d.slot);
 if(d.swap!=null&&player>=0&&editOkay()){
    const slots={...shared[player].slots};
    if(d.value==='auto')delete slots[d.swap];else slots[d.swap]=+d.value;
    close();writePick({slots,tier});
 }
 if(d.tier!=null){
  if(player>=0)writePick({tier:+d.tier});
  else if(compare){preview=+d.tier;update(true)}
 }
 if(d.recovery!=null&&player>=0&&recoveryChoices(player).includes(+d.recovery))writePick({recovery:+d.recovery});
 if(d.mode){mode=d.mode;update(true)}
 if(d.step){bosses=Math.max(1,Math.min(20,bosses+(+d.step)));update()}
 if(d.item)detail(+d.item);
 if(d.remove){delete overrides[d.remove];save('guild.overrides',overrides);close();update()}
});
document.addEventListener('change',e=>{
 const b=e.target;
 if(b.dataset.check){
  const r=items.find(r=>r.id===+b.dataset.check);if(!r)return;
  if(b.checked)checks[lineKey(r)]=true;else delete checks[lineKey(r)];
  if(!save(statusKey,checks))toast('Checks will last until you close this page');
  if(hide)rows();else{b.closest('tr').classList.toggle('done',b.checked);totals()}
 }
 if(b.hasAttribute('data-hide')){hide=b.checked;rows()}
});
$('dialog').addEventListener('click',e=>{if(e.target!==$('dialog'))return;const box=e.target.getBoundingClientRect();if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)close()});
startPrices((data,state)=>{
 const focus=$('filter')===document.activeElement;
 feed=data;phase=state;render();if(focus)$('filter').focus();
});
setInterval(status,60000);
refreshRoster(true);
setInterval(()=>refreshRoster(),10000);
window.addEventListener('focus',()=>refreshRoster());
document.addEventListener('visibilitychange',()=>refreshRoster());
