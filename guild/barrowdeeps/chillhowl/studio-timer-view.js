import {P} from './studio-events.js?v=32';
import {items,loadout,packOnly} from './studio-consumes.js?v=32';
import {doseRows} from './studio-potions.js?v=32';
import {potionView} from './studio-potion-view.js?v=32';
import {timelinePlans,timedSlots,meleeKeys,packSlots,useTimes,nextMeleeUse,isTimed,quickUse,inlineTiming,recoveryMode} from './studio-timers.js?v=32';
import {useRules} from './studio-use-times.js?v=15';
import {recoveryInfo,recoveryIDs,runeIDs,runeLimit,runeHorizon,runeCooldown} from './studio-runes.js?v=22';
import {priceFor} from './studio-prices.js?v=24';
import {potionInfo} from './potion-info.js?v=15';
import {plannedPotions,potionCooldown} from './potion-windows.js?v=32';
import {removeIcon,supplySelect} from './consume-controls.js?v=32';
import {timeInput} from './fight-time.js?v=28';

const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const btn=(act,label,css='link',attrs='')=>'<button type="button" class="'+css+'" data-act="'+act+'" '+attrs+'>'+label+'</button>';
const short={13456:'Gr. Frost',6050:'Frost',13455:'Stoneshield +',4623:'Stoneshield',13442:'Rage',13444:'Mana',250955:'Beast',250943:'Frenzy',250937:'Spellblast'};
const title=g=>(({oil:'Oil',flurry:'Flurry',recovery:'Recovery',potions:'Potions'})[g.key]??g.title)+(g.ids.every(id=>packOnly(items.get(id)))?' · Pack only':'');
function doseButton(e,i,m,fmt){
 const info=potionInfo(e.itemId);
 const tone=info.frost?'ice':info.armor?'gold':info.mana?'violet':info.health?'ok':'pal';
 const label=short[e.itemId]??e.name.replace(' Potion','');
 const skip=e.excluded||e.t==null||e.t>=m.kill;
 const when=e.anchor==='burn'?'Execute':fmt(e.t);
 const desc=P[i].name+' · '+e.name+' · '+when+' · '+(skip?e.reason||'Not used':info.note);
 return btn('ctDose:'+i+':'+e.id,'<small>'+esc(when)+'</small>'+esc(label)+(skip?' ×':''),'ct-dose',
  'style="--ct:var(--'+(skip?'bad':tone)+')" title="'+esc(desc)+'" aria-label="'+esc('Edit '+desc)+'"');
}
const recoveryName=id=>id===11951?'Tuber':recoveryInfo(id)?.name.replace('Healthstone','HS')??items.get(id)?.name;
const amounts=([low,high])=>low===high?low.toLocaleString('en-US'):[low,high].map(n=>n.toLocaleString('en-US')).join('–');
function recoveryLabel(id){
 const {name,heal}=recoveryInfo(id);
 return name+(heal?' · '+amounts(heal)+' HP'+(id===11951?'':' · #'+id):'')+' · '+priceFor(id).label;
}
function recoveryButton({id,at},i,j,m,fmt){
 const skip=at>=m.kill,tone=skip?'bad':recoveryInfo(id).mana?'violet':'ok';
 const label=P[i].name+' · '+recoveryLabel(id)+' · '+fmt(at)+(skip?' · After fight end':'');
 return btn('ctRecovery:'+i+':'+j,'<small>'+fmt(at)+'</small>'+recoveryName(id)+(skip?' ×':''),'ct-dose',
  'style="--ct:var(--'+tone+')" title="'+esc(label)+'" aria-label="'+esc('Edit '+label)+'"');
}
const meleeLabel={oil:'Oil',flurry:'Flurry'};
const meleeTone={oil:'gold',flurry:'pal'};
export function meleePlus(plan,m,i,key,fmt,direct=true){
 const {at,reason,from,to}=nextMeleeUse(plan,m,i,key);
 const name=items.get(useRules[key].id).name;
 const hint=reason||('Add '+name+' at '+fmt(at)+(to==null?'':' · Move preset '+fmt(from)+' to '+fmt(to))+
  (at>=m.kill?' · After estimated kill':''));
 const text=esc(P[i].name+' · '+hint);
 return btn('ctUse:'+key+':add'+(direct?':'+i:''),'+','ct-plus',
  'aria-label="'+text+'" title="'+text+'"'+(reason?' disabled':''));
}
export function meleeSummary(m,i,key,fmt){
 const times=useTimes(m,i,key),rule=useRules[key];
 return times.map((t,j)=>{
  const warning=t>=m.kill?'After estimated kill':t-times[j-1]<rule.duration?'Early refresh':'';
  return '<span'+(warning?' class="'+(t>=m.kill?'bad':'glow')+'" title="'+warning+'"':'')+'>'+fmt(t)+'</span>';
 }).join('');
}
export function packSummary(selected){
 const names=[];
 for(const {key,item,quantity,blocked} of selected){
  if(!blocked&&packSlots.some(g=>g.key===key))names.push((key==='item14530'?'Bandage':item.name)+' ×'+quantity);
 }
 return names.join(' · ');
}
function orderRow(plan,m,ui,i,fmt,inline){
 const selected=!ui.co.all&&ui.who===i&&isTimed(ui.co.key),p=P[i],rows=doseRows(m,i);
 const menu=timelinePlans(m,i).map(t=>'<option value="'+t.key+'">'+t.name+'</option>').join('');
 const dual=inline&&['potions','recovery'].includes(ui.co.key);
 const edit=(key,label,css='ct-tool',desc=key)=>btn('ctOpen:'+i+':'+key,label,css,'aria-label="Edit '+esc(p.name+' '+desc)+'"'+
  (quickUse(i,key)?' aria-expanded="'+!!(inline&&ui.co.key===key||dual&&['potions','recovery'].includes(key))+'"':''));
 const uses=plan.consumables?.[i]?.runes??[];
 const set=loadout(plan,i);
 const extras=meleeKeys.filter(key=>quickUse(i,key)).map(key=>{
  const times=meleeSummary(m,i,key,fmt);
  return '<div class="ct-add-row">'+edit(key,'<b style="color:var(--'+meleeTone[key]+')">'+meleeLabel[key]+'</b><span class="ct-stamps">'+(times||'—')+'</span>',
   'ct-tool ct-mini',items.get(useRules[key].id).name+' · '+useTimes(m,i,key).map(t=>fmt(t)).join(', '))+
   meleePlus(plan,m,i,key,fmt)+'</div>';
 }).join('')+edit('pack','<b>Pack</b><span>'+esc(packSummary(set.selected)||'+ Add')+'</span>','ct-tool ct-mini','pack-only items');
 const recovery=set.selected.find(r=>r.key==='recovery'&&!r.blocked)?.item;
 const auto=recoveryMode(i,recovery?.id,plan.consumables?.[i])==='auto';
 const idle=auto?'Auto · '+recoveryName(recovery.id):'None';
 return '<div class="ct-line'+(selected?' ct-selected':'')+'">'+
  btn('person:'+i,'<b style="color:var(--'+p.color+')">'+p.name+'</b><small>'+p.job+'</small>','ct-person','aria-label="Open '+p.name+' profile"')+
  '<div class="ct-order" data-title="Recovery">'+(uses.length?uses.map((r,j)=>recoveryButton(r,i,j,m,fmt)).join('')+edit('recovery','Timed','link'):edit('recovery',idle))+'</div>'+
  '<div class="ct-order" data-title="Potions">'+(rows.length?rows.map(e=>doseButton(e,i,m,fmt)).join('')+edit('potions','Edit','link'):edit('potions','+ Add potion'))+'</div>'+
  '<div class="ct-extra">'+extras+'</div>'+
  '<select class="field" aria-label="Load a timeline for '+p.name+'" data-ct="ctPlan:'+i+'"><option value="">Load plan…</option>'+menu+'</select>'+inline+'</div>';
}
function recoveryEditor(plan,m,ui,fmt){
 const i=ui.who,rows=plan.consumables?.[i]?.runes??[];
 const item=loadout(plan,i).selected.find(r=>r.key==='recovery'&&!r.blocked)?.item.id;
 const state=recoveryMode(i,item,plan.consumables?.[i]),auto=state==='auto';
 const controls=rows.map(({id,at},j)=>{
  const label=P[i].name+' · recovery use '+(j+1),info=recoveryInfo(id);
  const options=recoveryIDs.map(k=>{
   const mana=runeIDs.includes(k);
   if(mana&&i<3)return '';
   const blocked=mana?at>=runeHorizon(i):k!==11951&&rows.some((r,n)=>n!==j&&r.id===k);
   return '<option value="'+k+'"'+(k===id?' selected':'')+(blocked?' disabled':'')+'>'+esc(recoveryLabel(k))+'</option>';
  }).join('');
  const effect=info.heal?'+'+amounts(info.heal)+' HP':'+'+amounts(info.mana)+' mana · −'+amounts(info.health)+' HP';
  return '<div class="ct-item" style="--ct:var(--'+(info.heal?'ok':'violet')+')"><div class="ct-inputs">'+
   '<label><input '+timeInput+' class="field" value="'+at+'" data-ct="ctRune:at:'+j+'" title="Seconds or m:ss from pull · 0:00 to '+fmt(info.mana?runeHorizon(i)-1:599)+'" aria-label="'+label+' · seconds or m:ss from pull"></label>'+
   '<select class="field" data-ct="ctRune:id:'+j+'" aria-label="'+label+'" title="'+esc(recoveryLabel(id))+'">'+options+'</select>'+
   btn('ctRune:remove:'+j,removeIcon,'link','aria-label="Remove '+label+'" title="Remove '+esc(info.name)+' · '+fmt(at)+'"')+'</div>'+
   '<div class="ct-caption"><b>'+fmt(at)+'</b><span>'+effect+'</span>'+(at>=m.kill?'<span class="bad">After fight end</span>':'<span>Ready '+fmt(at+runeCooldown)+'</span>')+'</div></div>';
 }).join('');
 const mode='<div class="ct-switch" role="group" aria-label="'+P[i].name+' recovery timing">'+
  [['auto','Auto'],['manual','Timed'],['off','None']].map(([k,title])=>btn('ctRune:mode:'+k,title,'','aria-pressed="'+(state===k)+'"')).join('')+'</div>';
 const trigger=!auto?'':runeIDs.includes(item)?
  (i===6?'Before a heal or shield when missing 1,200 mana or short on mana for the cast. Costs 600–1,000 HP.':
   'WoWSims chooses when to use Dark Rune for DPS. Choose Timed to include its HP cost in the fight replay.'):
  'After a hit leaves '+P[i].name+' at 50% HP or less. '+(item===11951?'Ready again after 120s.':'Once per fight.');
 const automatic=auto?'<div class="ct-auto"><select class="field" data-ct="ctRune:autoItem" aria-label="'+P[i].name+' automatic recovery item">'+
  recoveryIDs.filter(k=>i>=3||!runeIDs.includes(k)).map(k=>'<option value="'+k+'"'+(k===item?' selected':'')+'>'+esc(recoveryLabel(k))+'</option>').join('')+
  '</select><span class="tiny">'+esc(trigger)+(plan.consumables?.[i]?.savedRecovery?' Switch to Timed to restore your schedule.':'')+'</span></div>':'';
 return '<section class="ct-lane" id="ct-recovery" aria-label="'+P[i].name+' recovery timeline">'+
  '<div class="ct-head"><b style="color:var(--ok)">Recovery</b>'+mode+'<span class="tiny">120s cooldown</span>'+
  '<div class="ct-actions">'+(rows.length?btn('ctRune:add','+ Add use','link',rows.length>=runeLimit?'disabled':''):'')+
  btn('ctRune:reset','Reset','link','title="Restore kit recovery settings"')+
  (i===6?btn('view:healing','Mana &amp; OOM →'):'')+(ui.co.fullTiming?'':btn('ctExpand:recovery','Supplies'))+'</div></div>'+
  (automatic||(controls?'<div class="ct-doses">'+controls+'</div>':''))+'</section>';
}
// All lanes share the encounter clock. Oil and Flurry show planned uptime.
// Automatic triggers vary between pulls, so show them without a fixed time.
function cooldownChart(plan,m,i,fmt){
 const end=m.kill??600;
 const item=loadout(plan,i).selected.find(r=>r.key==='recovery'&&!r.blocked)?.item.id;
 const auto=recoveryMode(i,item,plan.consumables?.[i])==='auto';
 const recovery=(plan.consumables?.[i]?.runes??[]).filter(r=>r.at<end)
  .map(({at,id})=>({at,name:recoveryInfo(id).name,label:recoveryName(id)}));
 const potions=plannedPotions(m,i).filter(r=>!r.reason)
  .map(r=>({...r,at:r.e.t,name:r.e.name,label:short[r.itemId]??r.e.name.replace(' Potion','')}));
 const effects=meleeKeys.filter(key=>quickUse(i,key)).map(key=>{
  const {id,duration}=useRules[key];
  const uses=useTimes(m,i,key).filter(t=>t<end).map(at=>({at,name:items.get(id).name,label:''}));
  return {key,duration,uses};
 }).filter(r=>r.uses.length);
 if((!potions.length&&!recovery.length&&!auto&&!effects.length)||end<=0)return '';
 const start=Math.min(0,...potions.map(r=>r.at)),span=end-start;
 const x=t=>(t-start)*100/span;
 const track=(name,uses,seconds,tone,effect=false)=>'<b>'+name+'</b><div class="ct-track" style="--ct:var(--'+tone+')"'+(effect?'':' data-cooldown')+'>'+
  uses.map(({at,name,label},j)=>{
   const until=Math.min(end,at+seconds,uses[j+1]?.at??end);
   const width=x(until)-x(at);
   const hint=effect?' · Planned until '+fmt(until):' · Ready '+fmt(at+seconds);
   const title=esc(name+' · '+fmt(at)+hint);
   return '<span style="left:'+x(at)+'%;width:'+width+'%" role="img" aria-label="'+title+'" title="'+title+'">'+fmt(at)+' '+esc(label)+'</span>';
  }).join('')+'</div>';
 // Buff windows overlap even though the cooldowns do not. Keep the pull
 // marker aligned and show the remaining time where narrow bars truncate.
 const buffs=potions.filter(r=>r.until>r.at);
 const bars=buffs.map(({name,label,at,until,lane,color,absorb,refreshed})=>{
  const hint=esc(name+' · '+fmt(at)+' – '+fmt(until)+(refreshed?' · Refreshed':'')+(absorb?' · Maximum duration, ends sooner if depleted':''));
  return '<span role="img" aria-label="'+hint+'" title="'+hint+'" style="--ct:var(--'+color+');top:'+(lane*19)+'px;left:'+x(at)+'%;width:'+(x(Math.min(until,end))-x(at))+'%">'+
   esc(label)+' '+fmt(until-at)+(absorb?' max':'')+'</span>';
 }).join('');
 const pre=buffs.filter(r=>r.at<0);
 const remaining=pre.filter(r=>r.until>0).map(r=>'<span style="color:var(--'+r.color+')">'+esc(r.label)+' '+fmt(r.until)+(r.absorb?' max':'')+'</span>').join('');
 return '<div class="ct-clock" role="group" aria-label="Planned consumables" style="--pull:'+x(0)+'%;--minute:'+6000/span+'%">'+
  '<span>Planned</span><div class="ct-scale">'+(x(0)>25?fmt(start):'')+
  '<b style="left:var(--pull);transform:translateX('+(x(0)>55?'-100%':'0')+')">Pull</b><span>End '+fmt(end)+'</span></div>'+
  (auto?'<b>Recovery</b><div class="ct-auto-track">Auto · '+esc(recoveryName(item))+'</div>':!recovery.length?'<b>Recovery</b><span>None</span>':track('Recovery',recovery,runeCooldown,'ok'))+
  track('Potion CD',potions,potionCooldown,'dim')+
  (bars?'<b>Buffs</b><div class="ct-track ct-buffs" style="height:'+((1+Math.max(...buffs.map(r=>r.lane)))*19)+'px">'+bars+'</div>':'')+
  (pre.length?'<b>At pull</b><div class="ct-left">'+(remaining||'No potion buffs left')+'</div>':'')+
  effects.map(({key,duration,uses})=>track(meleeLabel[key]+' buff',uses,duration,meleeTone[key],true)).join('')+'</div>';
}
function packingFields(set,i){
 return '<p class="tiny">Included in the shopping list. These items have no simulated casts.</p><div class="ct-pack-fields">'+
  packSlots.map(g=>supplySelect(g,set,i,true)).join('')+'</div>';
}
export function timelineEditor(plan,m,ui,fmt,metric){
 const i=ui.who,set=loadout(plan,i);
 return '<section class="ct-quick ct-pair" id="ct-quick" tabindex="-1" aria-label="'+P[ui.who].name+' consumable timelines">'+
  '<div class="ct-head"><b>'+P[ui.who].name+'</b><span class="tiny">From pull · seconds or m:ss · Each timeline cools down separately</span>'+
  '<div class="ct-actions">'+btn('coBack','Done')+'</div></div>'+
  (ui.co.timerMessage?'<span role="status" class="ct-status">'+esc(ui.co.timerMessage)+'</span>':'')+
  cooldownChart(plan,m,i,fmt)+recoveryEditor(plan,m,ui,fmt)+potionView(plan,m,ui,fmt,metric,true)+
  meleeKeys.filter(key=>quickUse(i,key)).map(key=>meleeLane(plan,m,i,key,fmt)).join('')+
  '<details class="ct-pack" data-player="'+i+'"><summary>Pack only · '+esc(packSummary(set.selected)||'Choose items')+'</summary>'+
  packingFields(set,i)+'</details></section>';
}
function meleeLane(plan,m,i,key,fmt,score){
 const times=useTimes(m,i,key),rule=useRules[key],name=items.get(rule.id).name;
 const fields=times.map((t,j)=>{
  const warning=t>=m.kill?'After kill':t-times[j-1]<rule.duration?'Refresh':'';
  const hint=fmt(t)+(warning?' · '+warning:'');
  return '<div title="'+hint+'"'+(warning?' class="ct-warn"':'')+'>'+
   '<input '+timeInput+' class="field" value="'+t+'" data-ct="ctUse:'+key+':'+j+'" aria-label="'+name+' use '+(j+1)+' · seconds or m:ss from pull · '+hint+'">'+
   (warning?'<span class="glow">'+warning+'</span>':'')+
   btn('ctRemove:'+key+':'+j,removeIcon,'link','aria-label="Remove '+name+' use '+(j+1)+'" title="Remove '+name+' · '+fmt(t)+'"')+'</div>';
 }).join('');
 return '<section class="ct-lane ct-melee" aria-label="'+P[i].name+' · '+name+'">'+
  '<div class="ct-head"><b style="color:var(--'+meleeTone[key]+')">'+(score?P[i].name+' · ':'')+name+' ×'+times.length+'</b>'+
   '<span class="tiny" title="WoWSims uses the first available action. Early refreshes replace unused duration.">'+rule.duration+'s duration · '+rule.cooldown+'s cooldown</span>'+
   (score?'<span class="row wrap tiny" data-use-score>'+score()+'</span>':'<span class="tiny">'+priceFor(rule.id).label+' each</span>')+
   '<div class="ct-actions">'+meleePlus(plan,m,i,key,fmt,false)+
   (times.length?btn('ctUse:'+key+':clear','Clear'):'')+
   btn('ctUse:'+key+':reset','Reset','link','title="Restore kit times"')+(score?btn('coBack','Done'):'')+'</div></div>'+
  (fields?'<div class="ct-controls"><span class="tiny">Seconds or m:ss from pull</span><div class="ct-times" data-times="'+key+'">'+fields+'</div></div>':'')+'</section>';
}
export function quickEditor(plan,m,ui,fmt,metric,score){
 if(!inlineTiming(ui))return '';
 const {key,timerMessage}=ui.co,i=ui.who;
 if(key==='pack')return '<section class="ct-quick" id="ct-quick" tabindex="-1" aria-label="'+P[i].name+' · Pack only">'+
  '<div class="apart"><b>'+P[i].name+' · Pack only</b>'+btn('coBack','Done')+'</div>'+packingFields(loadout(plan,i),i)+'</section>';
 if(!useRules[key])return timelineEditor(plan,m,ui,fmt,metric);
 const {id}=useRules[key];
 ui.co.comparing={group:key,ids:[id]};
 return '<section class="ct-quick" id="ct-quick" tabindex="-1" aria-label="'+P[i].name+' · '+items.get(id).name+'">'+
  meleeLane(plan,m,i,key,fmt,score)+(timerMessage?'<span class="bad" role="alert">'+esc(timerMessage)+'</span>':'')+'</section>';
}

function timedEditor(plan,m,ui,fmt,metric,options){
 const {key,all,compareDose}=ui.co,i=ui.who;
 if(all||!isTimed(key)||inlineTiming(ui))return '';
 const showPicks=key!=='potions'||compareDose;
 return '<div class="ct-editor" id="ct-editor" tabindex="-1">'+
  '<div class="apart wrap"><div class="row wrap"><h3 style="color:var(--'+P[i].color+')">'+P[i].name+'</h3>'+
  '<select class="field" data-ct="ctType:'+i+'" aria-label="Edit timed slot for '+P[i].name+'">'+timedSlots.map(g=>'<option value="'+g.key+'"'+(key===g.key?' selected':'')+'>'+title(g)+'</option>').join('')+'</select></div>'+
  '<div class="row wrap">'+(quickUse(i,key)?btn('ctInline','Back to row'):'')+btn('coBack','Done')+'</div></div>'+
  (key==='potions'?potionView(plan,m,ui,fmt,metric):'')+
  (key==='recovery'?recoveryEditor(plan,m,ui,fmt):'')+
  (showPicks?'<div id="ct-options" tabindex="-1" class="co-inspector" data-co-current="'+i+'-'+key+'-'+ui.co.sort+'">'+options()+'</div>':'')+
  '</div>';
}
export function timedView(plan,m,ui,fmt,metric,options,comparison,score,totalButton=''){
 const cfg=ui.co;
 const quick=quickEditor(plan,m,ui,fmt,metric,score);
 const message=quick?'':cfg.timerMessage;
 return '<section class="ct-timers" id="ct-timers" tabindex="-1" aria-label="Timed consumables">'+
  '<div class="apart wrap"><div class="row wrap"><h2>Timed consumables</h2>'+totalButton+'</div><div class="row wrap">'+btn('view:survival','HP &amp; wipes →')+btn('ctStatic','Static consumables ↓')+'</div></div>'+
  '<p class="tiny">Select a potion or recovery item to edit all timelines. Select Oil or Flurry for a quick edit. Pack-only items count toward supplies.</p>'+
  '<div class="ct-roster"><div class="ct-line ct-labels"><span>Player</span><span>Recovery · 120s</span><span>Potions · 120s</span><span>Other uses</span><span>Role plan</span></div>'+
  P.map((_,i)=>orderRow(plan,m,ui,i,fmt,i===ui.who&&!cfg.fromTimedGrid?quick:'')).join('')+'</div>'+
  (message||cfg.previousTime?'<div role="status" tabindex="-1" class="ct-status apart wrap"><span>'+esc(message||'')+'</span>'+(cfg.previousTime?btn('ctUndo','Undo role plan'):'')+'</div>':'')+
  timedEditor(plan,m,ui,fmt,metric,options)+
  '<details class="ct-more"><summary>Timed item recommendations &amp; supplies</summary>'+comparison+(cfg.fromTimedGrid?quick:'')+'</details>'+
  '<details class="ct-model"><summary>What the simulator counts</summary>'+
  '<p>WoWSims runs each attacker separately for 240 seconds. Its rotation can delay or skip a requested use. Chillhowl maps that output to movement and tank changes. A requested time is not a confirmed cast.</p>'+
  '<p>The HP replay samples hits from 19 logged kills. Frost absorbs, healing potions, Stoneshield on melee and Ronnie’s mana potions and runes are modeled here. Stoneshield uses historical armor before potion buffs. Imported melee data lacks armor history and receives no adjustment. Resistance potions and other utility effects add no survival credit. Pack-only items never cast.</p>'+
  '<p>Healthstones and tubers restore missing HP up to maximum health. At the same second, healing potions resolve first, then recovery healing, then incoming hits. Plan one of each Healthstone item ID per pull. Attacker runes must be scheduled within the 240s WoWSims run.</p><p>Ronnie spends mana on scheduled heals. Scheduled runes cost HP in the replay at the requested time. WoWSims can delay their use. Automatic attacker runes affect the DPS run only. Rune damage excludes Shadow resistance, crits and personal damage modifiers.</p><p>Squall checks replay the current damage and healing schedule. Use the sim bar after editing to refresh results. The wipe rate is a scenario estimate, and a DPS gain alone does not establish a safer pull.</p></details></section>';
}
