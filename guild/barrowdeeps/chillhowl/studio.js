import {fightBounds as limits,fightChart,phaseAt,tankWindows,timelinePoint,potionTiming} from './fight-timeline.js?v=34';
import {updateTimeline} from './timeline-dom.js?v=34';
import {plannedPotions} from './potion-windows.js?v=32';
import {parseTime,timeInput} from './fight-time.js?v=28';
import {coldView} from './cold-view.js?v=35';
import {meanStacks,swapExample} from './cold-comparison.js?v=28';
import {combatAssignments,combatBuild,combatMetrics,roleSwitch} from './combat-view.js?v=32';
import {newCombat,editPickup,tankers,tankRules,gearContext,finishDuration} from './combat-plan.js?v=28';
import {canWall} from './combat-damage.js?v=19';
import {rotationEditor,editRotation} from './studio-rotation-editor.js?v=21';
import {talentPanel,editTalent,talentSummary} from './studio-talents.js?v=21';
import {talentString} from './talents.js?v=21';
import {raidWorkspace,profileShell,personalBuffs} from './raid-workspace.js?v=32';
import {timelineEditor} from './studio-timer-view.js?v=32';
import {healerPanel,healerSummary,healerAction} from './healer-armory.js?v=32';
import {combatSummary} from './survival-view.js?v=35';
import {createOptimizer} from './sequence-controller.js?v=35';
import {sequenceView} from './sequence-view.js?v=32';
import {tierOf,tierChoices} from './studio-tiers.js?v=22';
import {valueController} from './studio-grid-values.js?v=35';
import {editSequence,patchEvent,doseRows,addTimelineDose,potionMoveError} from './studio-potions.js?v=32';
import {shoppingDialog} from './studio-shopping-view.js?v=32';
import {autoCount} from './studio-shopping.js?v=32';
import {insertDialog,insertionPreview} from './studio-potion-view.js?v=32';
import {previewInsertion} from './potion-order.js?v=32';
import {recoveryInfo} from './studio-runes.js?v=22';
import {isTimed,selectTimed,timelinePlans,timerAction,useTimes,inlineTiming,recoveryMode,packSlots,meleeKeys} from './studio-timers.js?v=32';
import {consumeView,consumeState,consumeBody,cellOptions,updateConsumes,doseMetric,refreshGrid,quickWeapon} from './studio-consume-view.js?v=35';
import {loadout,setTier,packOnly} from './studio-consumes.js?v=32';
import {defaultBlessings} from './studio-buffs.js';
import {defaultCamp,campLimit,campConflict,blessings} from './studio-coverage.js?v=21';
import {supportView} from './studio-support.js?v=32';
import {partyPreview} from './studio-parties.js?v=32';
import {partyDialog} from './studio-group-view.js?v=32';
import {survivalView,survivalAction,survivalSnapshot,resetSurvival,openHealing,openHealth,activeHitSample,syncHash as syncSurvivalHash} from './survival-view.js?v=35';
import {studioPlan,studioForecast,studioJobs,tankJobs} from './studio-model.js?v=35';
import {gearPanel,defaultGear,handleGear} from './studio-gear.js?v=28';
import {createReplay} from './raid-replay.js?v=35';
import {createRunner} from './studio-runner.js?v=35';
import {P,defs,potions,potionIDs,potionEventId,anchorLabels,buildInput,mapEvents,hpAt,secondsOfWall,cleanDraft} from './studio-events.js?v=32';
import {recent,observations} from './squalls.js?v=19';
import {version} from './sim-input.js?v=21';
const initial=()=>({combat:newCombat(),camp:defaultCamp.slice(),blessings:defaultBlessings.slice(),groups:P.map(x=>x.g),kit:P.map(()=>'expensive'),gear:defaultGear(),samples:100,mode:'hp',secure:3,changes:{}});
const esc=value=>String(value??'').replace(/[<>&"']/g,c=>'&#'+c.charCodeAt(0)+';');
const root=document.getElementById('ch18-lab'),q=s=>root.querySelector(s),main=q('#cw-main');
const sym={
 raid:'M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M17 4a3.5 3.5 0 0 1 0 7 M18 14a4 4 0 0 1 4 4v2',
 time:'M3 3v18M7 5h8v3H7zM12 11h9v3h-9zM7 17h5v3H7z',
 play:'M6 4l13 8-13 8Z',arrow:'m9 5 7 7-7 7',down:'m6 9 6 6 6-6',eye:'M2 12q10-16 20 0-10 16-20 0 M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 shield:'M12 2 3.5 5v5c0 6 3 9 8.5 12 5.5-3 8.5-6 8.5-12V5L12 2ZM12 5v13M7 9l5-2 5 2',
 sword:'M3 3l4 .7 12.5 13-3 3L3.7 7 3 3ZM13 20l7-7M18 18l4 4M14 7l4-4h3v3l-4 4M10 14 3 21M4 14l6 6',
 axe:'m4 21 14-16M10 4q5 1 9 6l3-4-5-4-6 1M8 7q3 4 9 6l-1 5Q7 15 5 9Z',
 sun:'M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2M12 6l4 6-4 6-4-6Z',
 bolt:'M14 2 4 14h7l-1 8 10-13h-7l1-7Z',
 moon:'M19 15A9 9 0 0 1 10 3a9 9 0 1 0 11 12ZM17 3v7m-3.5-3.5h7',
 holy:'M9 3h6v6h6v6h-6v6H9v-6H3V9h6ZM12 6v12M6 12h12',
 pot:'M9 3h6M10 4v5l-6 8q-2 4 3 4h10q5 0 3-4l-6-8V4M7 14h10',
 snow:'M12 2v20M3 7l18 10M3 17l18-10M9 3l3 3 3-3M9 21l3-3 3 3M3 10l4-1-1-4M18 19l-1-4 4-1M3 14l4 1-1 4M18 5l-1 4 4 1',
 swap:'M3 7h17m-5-5 5 5-5 5M21 17H4m5-5-5 5 5 5',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 2',
 plus:'M5 12h14M12 5v14',minus:'M5 12h14',x:'M5 5l14 14M5 19 19 5',
 bag:'M5 8a7 7 0 0 1 14 0l2 10q0 3-3 3H6q-3 0-3-3ZM7 12h10v6H7ZM9 7h6',
 flag:'M5 22V3m0 1h14l-4 5 4 5H5',
 check:'m4 12 5 5L20 6',flame:'M12 22c-7 0-10-7-6-13l2 3c4-4 1-7 5-10 0 6 8 8 6 15-1 3-4 5-7 5zm0 0c-4-1-4-5 0-8 3 4 3 6 0 8z',
 edit:'m4 16 12-12 4 4L8 20l-5 1 1-5ZM14 6l4 4',
 loop:'M4 11A8 8 0 0 1 18 6l2 3m0-6v6h-6M20 13a8 8 0 0 1-14 5l-2-3m0 6v-6h6'
};
const icon=(key,n=16)=>'<svg aria-hidden="true" width="'+n+'" height="'+n+'" viewBox="0 0 24 24" fill="'+(key==='play'?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+sym[key]+'"/></svg>';
const num=n=>Math.round(n).toLocaleString('en-US'), fmt=t=>t==null?'—':(t<0?'−':'')+Math.floor(Math.abs(Math.round(t))/60)+':'+String(Math.abs(Math.round(t))%60).padStart(2,'0');
const col=i=>'var(--'+P[i].color+')', avatar=(i,big=false)=>'<span class="avatar '+(big?'big':'')+'" style="--c:'+col(i)+'">'+icon(P[i].symbol,big?26:20)+'</span>';
const btn=(act,label,css='btn',attr='')=>'<button type="button" data-act="'+act+'" class="'+css+'" '+attr+'>'+label+'</button>';
const toggle=(act,label,on,css='')=>btn(act,label,css,'aria-pressed="'+on+'"');
const close=()=>btn('close',icon('x',18),'sbtn','aria-label="Close panel"');
const select=(id,arr,val)=>'<span class="select"><select class="field" data-field="'+id+'">'+arr.map(([k,l])=>'<option value="'+k+'" '+(String(k)===String(val)?'selected':'')+'>'+l+'</option>').join('')+'</select>'+icon('down',14)+'</span>';
const replay=createReplay({q,P,col,esc,num,btn,close});
let plan=initial(),ui={sheet:'buffs',role:'dps',combatError:'',view:globalThis.location?.hash==='#timeline'?'timeline':['#survival','#healing'].includes(globalThis.location?.hash)?'survival':'raid',who:1,focus:1,tab:'job',scale:1,co:consumeState(),overlay:['#consumables','#potions','#sequences'].includes(globalThis.location?.hash)?'consumes':globalThis.location?.hash==='#buffs'?'support':'',scope:-1,confirmed:[]};
const showSequences=globalThis.location?.hash==='#sequences';
ui.track={kind:'overview'};
if(globalThis.location?.hash==='#potions')Object.assign(ui.co,{key:'potions',all:false});
if(globalThis.location?.hash==='#potions'||showSequences||ui.overlay==='support'){
 const who=new URLSearchParams(location.search).get('player')?.toLowerCase();
 const slot=P.findIndex(p=>p.name.toLowerCase()===who);
 if(slot>=0){ui.who=ui.focus=slot;if(showSequences){ui.co.all=false;ui.co.key='potions'}}
}
let viewSize=0,toast='',drag=null,draggedMarker=null;
const options=[['hp','20% HP · Wait for melee'],['third','After Smash 3'],['last','Final 30s + threat']];
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
function cue(e){
 if(e.anchor==='burn'&&e.kind==='pot')return 'At or after Execute, once the 120s cooldown and Squall clear';
 if(e.anchor==='pull')return fmt(e.t)+(e.t<0?' pre-pull':' from pull');
 return (!e.off?'At ':Math.abs(e.off)+'s '+(e.off<0?'before ':'after '))+({danger:'the last melee hit',swap:'the final pickup',burn:'the Execute call'}[e.anchor]||anchorLabels[e.anchor]);
}
const cEvt=e=>({skill:'var(--gold)',def:'var(--ice)',heal:'var(--violet)',pot:'var(--ok)'})[e.kind];
const eIcon=e=>e.kind==='pot'?'pot':e.kind==='heal'?'holy':e.kind==='def'?'shield':P[e.i].symbol;
const short=e=>e.name.replace('Greater Frost Protection Potion','Frost Protection').replace('Potion of Beast Slaying','Beast Slaying').replace('Mighty Rage Potion','Mighty Rage').replace('Major Mana Potion','Major Mana');
const first=(m,i)=>m.events.filter(e=>e.i===i&&!e.inactive).sort((a,b)=>(a.t??999)-(b.t??999));
const target=e=>e.target==='Incoming tank'?'Incoming tank · '+(e.id===16?'Theythem':'Bongclam'):e.target;
function issue(e,m){
 if(e.inactive)return '';
 if(e.reason)return e.reason;
 if(e.excluded)return 'Dose excluded. Check the selected kit and allow 120s between potions.';
 if(e.t==null)return 'No eligible window before the end of this forecast.';
 if(e.t>=m.kill)return 'Scheduled after the projected kill.';
 if(e.kind==='pot'){
 const other=m.events.find(f=>!f.excluded&&f.id!==e.id&&f.i===e.i&&f.kind==='pot'&&f.t!=null&&Math.abs(f.t-e.t)<120);
 if(other)return 'Potion conflict with '+short(other)+' at '+fmt(other.t)+'. Allow 120s between doses.';
 }
 if(e.name==='Execute'&&e.t<m.burn)return 'Before the planned threat check. Hold Execute.';
 if(m.assignments&&e.pickup!=null){
  if(m.squalls.some(t=>e.t>=t&&e.t<t+11))return 'Pickup during Squall. Check range and movement.';
  if(!ui.needsResim&&m.threatReady&&m.tauntThreat[e.pickup]?.leadAfter<0)return 'Behind on threat at the check. The simulation assumes the pickup succeeds.';
  return '';
 }
 if(m.assignments&&e.name==='Shield Wall'&&m.threatReady&&!canWall(m,e.i,e.t))return 'No shield in this set. Shield Wall is skipped.';
 if(!m.assignments&&e.id===9&&e.t!==m.anchors.sm2)return 'Taunt differs from the Smash 2 pickup. The tank assignment still starts at Smash 2.';
 if(e.id===6&&m.swap!=null&&e.t>m.swap)return 'The shield lands after the planned pickup.';
 if(e.id===1&&m.danger!=null&&e.t+12<m.danger)return 'Shield Wall ends '+(m.danger-e.t-12)+'s before the last melee window closes.';
 if(e.id===1&&secondsOfWall(m)===0)return 'Shield Wall misses Theythem’s melee window.';
 if(!m.assignments&&e.id===3&&e.t!==m.swap)return 'Judgement differs from pickup. Edit the handoff to move the entire swap.';
 return '';
}
function roleName(m,i){
 if(!m.assignments||!tankers.includes(i))return P[i].job;
 return m.assignments.some(a=>a.i===i)?i===0?(m.assignments.length===1?'Solo tank':'Pull tank'):'Relief tank':'Melee DPS';
}
function personHeader(i){
 const x=P[i];
 return '<div class="row">'+avatar(i,true)+'<div><div class="opener" style="color:'+col(i)+'">'+x.name+'</div><div class="tiny">'+x.spec+' · G'+plan.groups[i]+'</div></div></div>';
}
function list(rows){
 return rows.map(e=>btn('event:'+e.id,'<span class="time">'+fmt(e.t)+'</span><span style="color:'+cEvt(e)+'">'+icon(eIcon(e),15)+'</span><span>'+short(e)+(e.excluded?' · Excluded':'')+'</span><span class="last">'+icon('arrow',13)+'</span>','eventlist')).join('');
}
function personalJob(i,m){
 if(m.assignments&&tankers.includes(i)){
  const windows=m.assignments.filter(a=>a.i===i);
  if(!windows.length)return 'Use your DPS set for the entire fight. No tank pickup scheduled.';
  return windows.map(a=>(a.at===0?'Pull':i===3?'Judge':'Taunt')+' at '+fmt(a.at)+' and tank until '+(a.end>=m.raw.fit.duration?'the end':fmt(a.end))+'.').join(' ')+' Use your DPS set outside these windows.';
 }
 if(m.assignments&&i===6)return 'Follow the active tank. '+first(m,6).filter(e=>e.kind==='heal'&&e.t!=null).map(e=>'Shield '+target(e)+' at '+fmt(e.t)+'.').join(' ');
 if(i===1)return 'Equip your shield during Squall 2. Taunt after Smash 2. Hold until Bongclam confirms threat. If Judgement misses, keep tanking.';
 if(i===3&&m.swap==null)return 'No final pickup in this forecast. Stay on damage unless a tank calls for support.';
 if(i===3)return (plan.mode==='third'?'Take over after Smash 3.':plan.mode==='last'?'Aim for 30s after the threat check. Pick up at '+fmt(m.swap)+' if in melee.':'Take over at 20% HP in melee. If moving, wait for Smash.')+' Judge Seal of Fury and confirm threat after '+plan.secure+'s.';
 if(i===6&&m.events[6].t==null)return 'No final handoff projected. Keep the active tank topped off.';
 if(i===6)return 'Shield '+(m.events[6].target==='Incoming tank'?'Bongclam':m.events[6].target)+' at '+fmt(m.events[6].t)+'. Top off the incoming tank for Rime Slam.';
 return P[i].brief;
}
function editGroup(i){
 const g=plan.groups[i],to=3-g,party=P.map((x,j)=>j).filter(j=>plan.groups[j]===to);
 return '<label>Party'+select('group',[['stay','Group '+g+' · Current party'],...(party.length<5?[['move','Move to Group '+to]]:[]),...party.map(j=>[j,'G'+to+' · Swap with '+P[j].name])],'stay')+'</label>';
}

function activeRole(i){
 return plan.combat?.builds[i]?.tank?ui.role:'dps';
}
function activeResult(i){
 if(individual?.slot===i&&individual.role===activeRole(i)&&individual.draft===JSON.stringify(plan))return individual.result;
 return activeRole(i)==='tank'?results[i]?.tank:results[i];
}
function buildPanel(i){
 return plan.combat?.builds[i]?.tank?combatBuild(plan,i,ui.role,catalog,results[i],busy||!!problem):
  (tankers.includes(i)?btn('combatEnable','Enable DPS and tank sets','btn gold full'):'')+gearPanel(i,plan,catalog);
}
function pageHash(hash){
 try{globalThis.history?.replaceState(null,'',location.pathname+location.search+hash)}catch{}
}
const sheets=['buffs','static','timing'];
const sheetHash={buffs:'',static:'#supplies',timing:'#timing'};
const profileTabs=['build','talents','rotation','buffs','pot','result'];
const isProfile=()=>ui.view==='armory'&&!ui.overlay;
const inDoses=()=>ui.overlay==='consumes'||isProfile()&&ui.tab==='pot';
function goSheet(key){
 if(!sheets.includes(key))key='buffs';
 ui.view='raid';ui.sheet=key;ui.overlay=key==='buffs'?'':'consumes';
 ui.combatError='';ui.inlineBuild=false;ui.co=consumeState();
 if(key==='static')ui.co.grid='equipped';
 buffIndex=-1;
 pageHash(sheetHash[key]);
}
function showProfile(i,tab='build',role=null){
 if(!P[i])return;
 if(ui.view!=='armory'){
  ui.fromSheet=ui.overlay==='consumes'?ui.sheet==='static'||!isTimed(ui.co.key)&&ui.sheet!=='timing'?'static':'timing':'buffs';
  ui.fromGrid=ui.overlay==='consumes'?{grid:ui.co.grid,search:ui.co.search,group:ui.co.group,filter:ui.co.filter}:null;
  ui.gridScroll=q('#co-body .co-grid')?.scrollTop??q('.bg-grid')?.scrollTop??0;
  ui.gridLeft=q('#co-body .co-grid')?.scrollLeft??q('.bg-grid')?.scrollLeft??0;
 }
 ui.who=ui.focus=i;
 ui.view='armory';ui.overlay='';ui.inlineBuild=false;ui.combatError='';ui.spell=-1;
 ui.role=role??(model(plan).assignments?.some(a=>a.i===i)?'tank':'dps');
 ui.tab=profileTabs.includes(tab)?tab:'build';
 ui.co=consumeState();
 if(ui.tab==='pot')selectTimed(ui,i);
 pageHash('#player/'+P[i].name.toLowerCase()+'/'+ui.tab);
}
function jumpBuild(i,role='tank'){showProfile(i,'build',role)}
function returnToGrid(){
 goSheet(ui.fromSheet);
 if(ui.fromGrid&&ui.overlay==='consumes')Object.assign(ui.co,ui.fromGrid);
 render();
 const grid=q('#co-body .co-grid')??q('.bg-grid');
 if(grid){grid.scrollLeft=ui.gridLeft??0;grid.scrollTop=ui.gridScroll??0}
 q('[data-act="person:'+ui.who+'"]')?.focus?.({preventScroll:true});
 if(main.getBoundingClientRect().top<0)jumpTo('.rg-raid');
}
function profileStats(m,i){
 const r=activeResult(i);
 const value=(label,n)=>'<div><span class="tiny">'+label+'</span><b>'+(!busy&&!problem&&Number.isFinite(n)?num(n):'—')+'</b></div>';
 if(i===6)return '<span class="tiny">'+esc(healerSummary(plan))+'</span>';
 const delta=baseline?Math.round(m.rates[i])-Math.round(baseline.rates[i]):0;
 return value('Chillhowl DPS',m.rates[i])+
  (delta&&!busy&&!problem?'<span class="'+(delta>0?'success':'bad')+'" title="Change from raid baseline">'+(delta>0?'+':'')+num(delta)+'</span>':'')+
  value('Max HP',r?.maxHp)+value('TPS',r?.tps)+(activeRole(i)==='tank'?value('Melee DTPS',r?.meleeDtps):'');
}
function profileResult(i,m){
 const data=!busy&&!ui.needsResim?combatSummary(m,results,plan):null;
 const trace=data?.selected;
 const role='<h3>'+roleName(m,i)+'</h3><p class="tiny">'+personalJob(i,m)+'</p>';
 if(i===6){
  const mana=trace?.mana;
  return '<div class="two"><div class="stack">'+role+
   (mana?'<h3>Healing · Roll '+data.number+'</h3><p>'+num(mana.effective)+' effective · '+num(mana.overheal)+' overheal · '+num(Object.values(trace.players).reduce((n,p)=>n+p.shieldSaved,0))+' absorbed</p><p>'+(mana.oom?'Out of mana at '+fmt(mana.oom.t):'No missed cast from low mana through '+fmt(trace.stop))+'</p><p>'+data.losses+' / 100 modeled wipes</p>':'')+
   summary(i,m)+'</div><div class="stack">'+btn('view:healing','Inspect healing &amp; mana →','btn')+list(first(m,i).filter(e=>e.kind==='heal'))+'</div></div>';
 }
 const comparison=!busy&&!ui.needsResim&&baseline?
  '<div><h3>Run comparison</h3><div class="diff tiny"><span>Chillhowl</span><span>Baseline</span><span>Current</span></div>'+
  '<div class="diff"><span>Player DPS</span><span>'+num(baseline.rates[i])+'</span><b>'+num(m.rates[i])+'</b></div>'+
  '<div class="diff"><span>Raid DPS</span><span>'+num(baseline.total)+'</span><b>'+num(m.total)+'</b></div></div>':'';
 return '<div class="two"><div class="stack">'+comparison+summary(i,m)+role+
  (data?.taken?'<span class="tiny">Mean HP lost through death, wipe or kill · '+num(data.taken[i])+'</span>':'')+
  '<div class="row wrap">'+btn('guide','Raider view','btn')+btn('view:timeline','Timeline →','link')+btn('pin','Pin baseline','link',busy||ui.needsResim?'disabled':'')+'</div>'+
  list(first(m,i).filter(e=>e.kind!=='pot'&&e.t!=null&&e.t<m.kill))+'</div><div class="stack">'+breakdown(i,m)+rotationButton(i)+'</div></div>';
}
function profile(m){
 const i=ui.who,role=activeRole(i),b=plan.combat?.builds[i],r=activeResult(i),pick=b?.[role];
 const tags=!!b?.tank&&['build','rotation','result'].includes(ui.tab);
 let body='';
 if(ui.tab==='talents'){
  body=(i===6?healerPanel(plan,'talents'):'')+talentPanel(i,plan);
 }else if(ui.tab==='buffs')body=personalBuffs(plan,i,editGroup);
 else if(ui.tab==='pot'){
  const menu=timelinePlans(m,i).map(t=>'<option value="'+t.key+'">'+t.name+'</option>').join('');
  body='<div class="co-page ar-dose"><div class="apart wrap"><select class="field" aria-label="Apply timeline preset" data-ct="ctPlan:'+i+'"><option value="">Load a timeline…</option>'+menu+'</select>'+
   (ui.co.previousTime?btn('ctUndo','Undo preset','link'):'')+btn('raidSheet:timing','All players →','link')+'</div>'+
   timelineEditor(plan,m,ui,fmt,()=> '')+'</div>';
 }else if(ui.tab==='result')body=profileResult(i,m);
 else if(i===6)body=healerPanel(plan,ui.tab==='rotation'?'rotation':'gear');
 else if(ui.tab==='rotation'){
  body=pick?rotationEditor(i,role,pick,{noShield:!!r&&!r.hasShield,talentsString:talentString(i,plan)})+rotationButton(i):
   btn('enableProfile','Enable editable rotations','btn gold');
 }else{
  const gear={...gearContext(plan,i,role),armory:true};
  body=gearPanel(i,gear,catalog)+
   (b?.tank?btn('combatCopy',role==='tank'?'Copy gear from DPS set':'Copy gear from tank set','link'):!plan.combat?btn('enableProfile','Enable role builds','link'):'');
 }
 return profileShell(plan,m,ui,body,{avatar,icon,roleName,ready:!busy,stat:profileStats(m,i),role:tags?roleSwitch(i,role):''});
}
function talentAction(node){
 ui.combatError='';
 try{if(!editTalent(plan,ui.who,node.dataset,node.value))return}
 catch(error){ui.combatError=error.message}
 finish();
 q('[data-talent="'+node.dataset.talent+'"]')?.focus?.({preventScroll:true});
}
function rotationChange(field,value,checked){
 const i=ui.who,b=plan.combat?.builds[i],role=activeRole(i);
 ui.combatError='';
 if(!b)return;
 try{b[role]=editRotation(i,role,b[role],field,value,checked)}
 catch(error){ui.combatError=error.message}
}
function focusEvent(id,m){
 ui.inlineBuild=false;ui.track=null;ui.potionError=null;
 const e=m.events[id];
 if(!m.assignments&&[9,3].includes(id)){
  // Old plans stored these two events as notes only. Converting an
  // actual pickup edit retains the existing clock, including the first OT.
  const taunts=[{i:1,at:m.anchors.sm2}];
  if(m.swap!=null)taunts.push({i:3,at:m.swap});
  enableCombat();
  plan.combat.rule='custom';plan.combat.taunts=taunts;
  focusPickup(Math.min(id===3?1:0,taunts.length-1));
  return;
 }
 ui.focus=id;ui.who=e.i;ui.view='timeline';ui.overlay='';
 if(e.kind!=='pot'&&e.pickup==null)ui.potsOnly=false;
}
function selectTrack(kind,index){
 ui.inlineBuild=false;
 ui.track={kind,index};
 if(kind==='lane')ui.who=index;
}
function inlineTime(e){
 const step=(n,label)=>btn('step:'+n,icon(n<0?'minus':'plus'),'btn','aria-label="'+label+'"'+(e.t==null?' disabled':''));
 return '<div class="timefield">'+step(-1,'One second earlier')+'<input '+timeInput+' class="field" data-field="offset" value="'+(e.t==null?'':fmt(e.t))+'" placeholder="m:ss" aria-label="'+esc(e.name)+' from pull in seconds or m:ss">'+step(1,'One second later')+'</div>';
}
function potionEditor(e,m,mobile){
 const doses=plannedPotions(m,e.i),row=doses.find(r=>r.e.id===e.id);
 const blocked=doses.filter(r=>r.e.excluded&&r.e.t!=null&&r.e.t<m.kill&&
  (r===row||row.readyAt!=null&&r.e.t>=e.t&&r.e.t<row.readyAt));
 const conflicts=blocked.map(r=>{
  const prior=doses.find(p=>p.readyAt!=null&&p.e.t<=r.e.t&&p.readyAt>r.e.t);
  return '<span class="bad">'+esc(short(r.e))+' at '+fmt(r.e.t)+' · '+esc(r.reason)+' · Skipped in sim'+(prior?' · Ready '+fmt(prior.readyAt):'')+'</span>';
 }).join('');
 const options=potions.map((n,k)=>[k,n]).filter(([k])=>m.potionItems[e.i].includes(potionIDs[k]));
 const anchor=e.name===potions[1]?'<label>Use at'+select('anchor',[['pull','Fixed time'],['burn','Execute']],e.anchor)+'</label>':'';
 const reset=!e.custom&&plan.changes[e.id]?btn('original',icon('loop'),'sbtn','title="Restore this dose" aria-label="Restore this dose"'):'';
 return '<div class="ft-potion-edit ft-inline" role="group" aria-label="'+P[e.i].name+' planned potion">'+
  '<label class="ft-item">'+(mobile?'<span class="ft-sr">Choose potion</span>':P[e.i].name+' · Potion '+row.n)+select('potion',options,potions.indexOf(e.name))+'</label>'+
  '<div class="ft-dose-time">'+(mobile?'':'<span class="tiny">From pull · seconds or m:ss</span>')+inlineTime(e)+'</div>'+anchor+
  (mobile?'':'<div class="row gap ft-tools">'+reset+btn('trackClose',icon('x',16),'sbtn','aria-label="Close potion"')+'</div>')+
  '<div class="ft-dose-detail tiny" aria-live="polite">'+
  (ui.potionError?.id===e.id?'<b class="bad" role="alert">'+esc(ui.potionError.message)+'</b>':'')+
  (blocked.includes(row)?'':'<b class="'+(row.reason?'bad':'ice')+'">'+esc(potionTiming(row,fmt))+'</b>')+conflicts+
  (row.reason?'':'<span>'+esc(row.info.note)+'</span>')+
  (e.anchor==='burn'?'<span>Changing the time pins this dose to the pull.</span>':'')+'</div>'+
  '<div class="row wrap">'+btn('clockRaid:'+e.id,'Edit in Raid →','link')+btn('coRemove:'+e.id,'Remove potion','link bad')+'</div></div>';
}
function wallEditor(e,m,mobile){
 const warning=issue(e,m);
 const anchors=Object.entries(anchorLabels).filter(([k])=>k===e.anchor||m.anchors[k]!=null);
 const reset=plan.changes[e.id]?btn('original',icon('loop'),'sbtn','title="Restore this cast" aria-label="Restore this cast"'):'';
 if(mobile)return '<div class="ft-cast ft-inline" role="group" aria-label="'+P[e.i].name+' Shield Wall">'+
  inlineTime(e)+'<label>Follow timing'+select('anchor',anchors,e.anchor)+'</label>'+
  '<span class="tiny'+(warning?' bad':'')+'">'+(warning?esc(warning):cue(e)+' · '+e.dur+'s duration')+'</span></div>';
 return '<div class="ft-cast ft-inline" role="group" aria-label="'+P[e.i].name+' Shield Wall">'+
  '<div class="row gap"><b class="row gap ice">'+icon('shield')+'Shield Wall</b><span class="tiny">· '+e.dur+'s</span></div>'+inlineTime(e)+
  '<details class="ft-anchor"><summary class="tiny">'+(e.anchor==='pull'?'From pull':cue(e))+'</summary><label>Follow timing'+select('anchor',anchors,e.anchor)+'</label></details>'+
  '<div class="row gap ft-tools">'+reset+btn('trackClose',icon('x',16),'sbtn','aria-label="Close Shield Wall"')+'</div>'+
  (warning?'<span class="tiny bad">'+esc(warning)+'</span>':'')+'</div>';
}
function timelineDock(m,event,content){
 if(!content)return '';
 const player=event&&!event.inactive?event.i:ui.who;
 const potion=event?.kind==='pot'&&!event.inactive,tank=ui.track?.kind==='tank';
 const label=ui.inlineBuild?'Tank build':tank?'Tank assignment':ui.track?.kind==='lane'?'Actions':
  potion?'Potion '+plannedPotions(m,player).find(r=>r.e.id===event.id).n:event?.inactive?'Actions':event?.name??'Plan';
 const reset=event&&!event.custom&&plan.changes[event.id]&&(potion||event.name==='Shield Wall')?
  btn('original',icon('loop',16),'sbtn','aria-label="Restore original time"'):'';
 const id=ui.inlineBuild?'build':ui.track?ui.track.kind+'-'+(ui.track.index??player):'event-'+event.id;
 return '<div class="ft-dock" popover="manual" role="region" aria-label="Timeline editor" data-kind="'+(tank?'tank':ui.track&&!ui.inlineBuild?'actions':event?.name==='Shield Wall'?'wall':'edit')+'">'+
  '<div class="ft-dock-head">'+btn('backplayer',P[player].name,'ft-dock-player','style="color:'+col(player)+'" aria-label="Open '+P[player].name+' in Armory"')+'<span>'+esc(label)+'</span>'+reset+
  btn('trackClose',icon('x',18),'sbtn','aria-label="Close timeline editor"')+'</div>'+
  '<div class="ft-dock-body" id="ft-edit-'+id+'">'+content+'</div></div>';
}
let mobileRows;
function timeline(m){
 const ready=m.assignments&&!busy&&!ui.needsResim&&m.threatReady;
 if(ui.track?.kind==='tank'){
  const window=tankWindows(m)[ui.track.index];
  if(window)ui.who=window.i;
  else selectTrack('overview');
 }
 const event=ui.track?null:m.events[ui.focus];
 const mobile=mobileTimeline();
 const editor=!event||event.inactive?'':event.kind==='pot'?potionEditor(event,m,mobile):event.name==='Shield Wall'?wallEditor(event,m,mobile):'';
 if(mobile)mobileRows??=[];
 const {chart,selection}=fightChart(m,ui,{btn,toggle,fmt,num,icon,col,first,issue,eIcon,cEvt,readout,esc,short,editor,mobileRows,coarse:matchMedia('(pointer:coarse)').matches});
 const analysis=m.assignments?'<div class="ft-analysis"><div class="panel">'+tankStats(m)+'</div>'+
  coldView(m,ready?combatSummary(m,results,plan):null,plan,results,activeHitSample(),ui.needsResim&&!busy)+'</div>':'';
 const panel=ui.inlineBuild||event&&!editor?timing(m,mobile):'';
 return combatAssignments(plan,m,ui,busy||!!problem)+chart+
  (mobile?timelineDock(m,event,selection+panel):panel)+analysis;
}
function readout(m,t){
 const data=m.raw.rows;
 const values=t>=m.kill?data.at(-1):data[Math.max(0,Math.min(t,data.length-1))];
 const tank=t>=0&&t<m.kill?' · '+P[m.tanks.tankAt(t)].name+' tanking':'';
 return '<b class="glow">'+fmt(t)+'</b> · '+phaseAt(m,t)+tank+' · Boss '+hpAt(t,m).toFixed(1)+'% · Raid '+num(values.reduce((a,b)=>a+b,0))+' damage'+
 (ui.who===6||ui.track?.kind==='overview'?'':' · '+P[ui.who].name+' '+num(values[ui.who])+(m.threatReady&&t>=0?' damage · '+num(m.threatRows[Math.min(Math.floor(t),600)][ui.who])+' threat':''));
}
function timing(m,mobile){
 if(ui.inlineBuild&&plan.combat?.builds[ui.who]?.tank){
  const i=ui.who;
  return '<aside class="panel"><div class="inset stack">'+personHeader(i)+btn('combatDone','← Back to actions','link')+buildPanel(i)+rotationButton(i)+resimButton(i)+'</div></aside>';
 }
 const e=m.events[ui.focus],i=e.i,issueText=issue(e,m);
 let s=mobile?'<aside class="panel"><div class="inset stack">':'<aside class="panel"><div class="inset apart">'+personHeader(i)+btn('backplayer',icon('raid',18),'sbtn','aria-label="Open character"')+'</div><hr><div class="inset stack">';
 if(e.inactive)return s+'<p class="tiny">No actions scheduled for '+P[i].name+'.</p>'+btn('clockAdd:'+i,'+ Add potion','btn')+'</div></aside>';
 if(!mobile)s+='<label>Scheduled action'+select('action',first(m,i).map(f=>[f.id,fmt(f.t)+' · '+short(f)]),e.id)+'</label>';
 if(e.pickup!=null){
  const r=m.tauntThreat[e.pickup];
  const check=ui.needsResim&&!busy?'Resim to check threat':!m.threatReady||busy?'Waiting for WoWSims':!r?'After the projected kill':r.leadAfter==null?'No complete threat check':num(r.leadAfter)+' threat lead at +'+plan.secure+'s';
  return s+'<span class="tiny">From pull · seconds or m:ss</span><div class="timefield">'+btn('step:-1',icon('minus'),'btn','aria-label="One second earlier"')+
   '<input '+timeInput+' class="field" data-combat="at:'+e.pickup+'" value="'+e.t+'" aria-label="Pickup from pull in seconds or m:ss">'+btn('step:1',icon('plus'),'btn','aria-label="One second later"')+'</div>'+
   '<div class="note">'+fmt(e.t)+' · '+check+(issueText?'<br>'+issueText:'')+'</div>'+
   (e.t<m.kill?'<div class="tiny">Bitter Cold at pickup · '+P[i].name+' '+estimate(m,i,e.t)+' stacks</div>':'')+
   btn('combatRemove:'+e.pickup,'Remove pickup','link bad')+'<details id="ft-gear"><summary>DPS &amp; tank builds</summary>'+buildPanel(i)+'</details>'+rotationButton(i)+resimButton(i)+'</div></aside>';
 }
 if(m.assignments&&tankers.includes(i))s+=btn('combatBuild:'+i,'DPS &amp; tank builds','link');
 if(e.kind==='heal')s+='<label>Shield target'+select('target',['Incoming tank',...P.map(x=>x.name)].map(n=>[n,n]),e.target)+'</label>';
 else s+='<div class="apart tiny"><span>Target</span><b style="color:var(--ink)">'+target(e)+'</b></div>';
 s+='<label>Time relative to'+select('anchor',Object.entries(anchorLabels).filter(([k])=>k!=='taunt'||m.assignments),e.anchor)+'</label>';
 const label=e.anchor==='pull'?'From pull':'Offset';
 const value=e.off;
 s+='<div class="apart"><span class="label">'+label+' · seconds or m:ss</span><b class="clocknum" id="cw-time">'+fmt(e.t)+'</b></div>';
 s+='<div class="timefield">'+btn('step:-1',icon('minus'),'btn','aria-label="One second earlier"'+(e.t==null?' disabled':''))+'<input '+timeInput+' class="field" data-field="offset" value="'+value+'" placeholder="e.g. 1:15" aria-label="'+label+' in seconds or m:ss">'+btn('step:1',icon('plus'),'btn','aria-label="One second later"'+(e.t==null?' disabled':''))+'</div>';
 const text=cue(e)+(e.dur?' · '+e.dur+'s duration':'')+(e.target==='Incoming tank'?' · '+(e.id===16?'Theythem':'Bongclam'):'');
 s+='<div class="note '+(issueText?'warning':'')+'" aria-live="polite">'+text+(issueText?'<br>'+issueText:'')+'</div>';
 if(i===6)s+=btn('view:healing',icon('holy')+'Inspect mana &amp; casts','btn gold full');
 if([5,6,16].includes(e.id)){
  s+='<div class="sv-call"><div class="tiny">'+(ui.needsResim?'Resim to update survival':survivalSnapshot(m,results,plan))+'</div>'+btn('view:survival',icon('shield')+'Inspect raid HP','link')+'</div>';
 }else{
  s+='<div class="tiny">Planning cue · Updates assignments and timing checks. WoWSims keeps its preset rotation.</div>';
 }
 if(!e.custom&&plan.changes[e.id])s+=btn('original',icon('loop',14)+'Restore this cast','link');
 return s+rotationButton(i)+resimButton(i)+btn('guide',icon('eye')+'Preview raider view','link full')+'</div></aside>';
}
function strategy(m){
 const left=m.swap==null?null:m.kill-m.swap-plan.secure;
 return '<section class="panel solo compare"><div class="apart"><h2>Tank rotation</h2>'+close()+'</div><div class="two"><div class="stack"><label>When Bongclam takes over'+select('mode',options,plan.mode)+'</label><label>Threat check after pickup'+select('secure',[2,3,4,5,6,8,10].map(k=>[k,k+' seconds']),plan.secure)+'</label><div class="note">'+(plan.mode==='last'?'Allow 30s after checking threat. Pick up earlier if a Squall would interfere.':'If the pickup falls during Squall, wait for Smash.')+' Theythem holds on a miss.</div></div><div class="stack">'+
 [[0,'Jaketroll pulls'],[m.anchors.sm2,'Theythem takes over'],[m.events[1].t,'Theythem uses Shield Wall'],[m.events[6].t,'Ronnie shields '+(m.events[6].target==='Incoming tank'?'Bongclam':m.events[6].target)],[m.swap,'Bongclam takes over'],[m.burn,'Execute if threat is secure']].sort((x,y)=>x[0]-y[0]).map(([t,label])=>'<div class="row"><b class="ice">'+fmt(t)+'</b>'+label+'</div>').join('')+
 '<div class="tiny">Mean stacks at handoff · Theythem '+estimate(m,1,m.swap??m.kill)+'<br>Bitter Cold persists through swaps and Squall.</div>'+
 '<div class="note '+(left<30?'warning':'')+'">'+(left==null?'No pickup in this fight.':(m.kill-m.swap)+'s tanking · '+left+'s after the threat check · 30s goal')+'</div>'+btn('handoff',icon('time')+'View handoff','btn gold')+'</div></div></section>';
}
function equipped(i,end){
 const set=loadout(plan,i);
 // A mixed timeline needs an entry per item on the checklist.
 const runes=plan.consumables?.[i]?.runes??[];
 if(runes.length){
  set.selected=set.selected.filter(r=>r.key!=='recovery');
  for(const id of new Set(runes.map(r=>r.id)))set.selected.push({key:'recovery',item:recoveryInfo(id),quantity:runes.filter(r=>r.id===id).length});
 }
 if(!set.selected.length)return '<div class="tiny">No consumables equipped</div>'+btn('consumes','Edit consumables →','link');
 return '<details class="co-pack"><summary>Consumable checklist</summary>'+
 set.selected.map(({item,quantity,blocked,partial,key})=>{
  const auto=key==='recovery'&&recoveryMode(i,item.id,set.overrides)==='auto';
  const count=auto?autoCount(i,item.id,end):quantity;
  const note=blocked?'Inactive · '+blocked:partial|| (auto?'Auto':key==='recovery'?'Timed':packOnly(item)?'Pack only':'');
  return '<div class="tiny">'+count+' × '+esc(item.name)+(note?' · '+esc(note):'')+'</div>';
 }).join('')+
 '</details>'+btn('consumes','Edit consumables →','link');
}
function guide(m){
 const i=ui.who,events=first(m,i).filter(e=>!e.excluded&&e.t!=null&&e.t<m.kill);
 const original=defaultGear()[i],modified=plan.gear[i].some((id,slot)=>id!==original[slot]);
 const uses=(plan.consumables?.[i]?.runes??[]).map(r=>({t:r.at,label:recoveryInfo(r.id).name}));
 if(i<5)for(const key of ['oil','flurry'])for(const t of useTimes(m,i,key))
  uses.push({t,label:key==='oil'?'Oil of Immolation':'Juju Flurry'});
 const kitLabel=m.assignments&&tankers.includes(i)?
  (m.assignments.some(a=>a.i===i)?(m.assignments.every(a=>a.i===i)?'Tank set':'DPS and tank sets'):'DPS set'):null;
 const pack=[kitLabel||(modified?'Custom gear · Check Build before pull':P[i].set),tierOf(plan.kit[i]).label+(Object.keys(plan.consumables?.[i]??{}).length?' · Custom':''),...potions.map(n=>{const shots=events.filter(e=>e.name===n);return shots.length?shots.length+' × '+short(shots[0]):null}).filter(Boolean)];
 return '<section class="panel solo compare"><div class="apart"><h2>Raider view</h2>'+close()+'</div><div class="two"><div class="stack">'+personHeader(i)+'<div class="note">'+personalJob(i,m)+'</div><h3>Pack for one pull</h3><div>'+pack.map((n,j)=>'<label class="check"><input type="checkbox" data-pack="'+i+'-'+j+'" '+(ui.confirmed.includes(i+'-'+j)?'checked':'')+'>'+n+'</label>').join('')+'</div>'+equipped(i,m.kill??600)+'</div><div class="stack"><div class="mini">Your calls</div>'+
 [...uses,...events.map(e=>({t:e.t,label:short(e)+(e.kind==='heal'?' · '+target(e):'')+(issue(e,m)?' · Check timing':'')})),{t:0,label:'Pull · Jaketroll'},{t:m.anchors.go,label:'GO on threat call'},...m.squalls.map((t,j)=>({t,label:'Squall '+(j+1)+' · Move out'})),{t:m.swap,label:'Final pickup · Bongclam'}].filter(e=>e.t!=null&&e.t<m.kill).sort((a,b)=>(a.t??999)-(b.t??999)).map(e=>'<div class="row"><span class="ice" style="min-width:47px">'+fmt(e.t)+'</span><span>'+e.label+'</span></div>').join('')+
 '</div></div>'+btn('close','Back to plan','btn')+'</section>';
}
// A pending move never touches the saved draft or schedules work.
let picking=null,partyChange=null,buffFilter='all',buffIndex=-1,lastBoard='';
function support(){
 if(partyChange?.groups!==plan.groups)partyChange=null;
 return supportView(plan,ui.who,{avatar,personHeader,close,icon},{last:partyChange,filter:buffFilter,index:buffIndex});
}
function jumpTo(selector){
 const el=q(selector);
 el?.focus?.({preventScroll:true});
 el?.scrollIntoView?.({block:'start'});
}
function revealUse(dose,recoveryIndex){
 const editor=q('#ct-quick');
 const field=recoveryIndex!=null?q('[data-ct="ctRune:at:'+recoveryIndex+'"]'):dose==null?null:q('[data-co-time="'+dose+'"]');
 (field??editor)?.focus?.({preventScroll:true});
 editor?.scrollIntoView?.({block:'nearest'});
 field?.scrollIntoView?.({block:'nearest',inline:'nearest'});
}
function quickOpener(){
 const {co,who}=ui;
 if(co.all||!(quickWeapon(co)||inlineTiming(ui)))return null;
 return (co.fromTimedGrid||quickWeapon(co)?'coCell:':'ctOpen:')+who+':'+co.key;
}
function closeQuick(){
 const action=quickOpener(),dose=ui.co.key==='potions'&&!ui.co.fromTimedGrid?ui.co.event:null;
 updateConsumes(plan,ui,'coBack');
 render();
 const chip=dose==null?null:q('[data-act="ctDose:'+ui.who+':'+dose+'"]');
 (chip??q('[data-act="'+action+'"]'))?.focus?.({preventScroll:true});
}
let shoppingText='',shoppingScope=null,inserting=null;
const packedItems=new Set();
function openShopping(scope,m){
 const dialog=q('#cw-shopping'),list=shoppingDialog(plan,m,scope,fmt,packedItems);
 const top=q('#cw-shopping .sl-items')?.scrollTop??0;
 const active=document.activeElement?.dataset?.packed;
 shoppingText=list.copy;shoppingScope=scope;
 dialog.innerHTML=list.body;
 for(const box of dialog.querySelectorAll('[data-partial]'))box.indeterminate=true;
 if(!dialog.open)dialog.showModal();
 else{
  const items=q('#cw-shopping .sl-items');
  if(items)items.scrollTop=top;
  if(active)q('[data-packed="'+active+'"]')?.focus?.({preventScroll:true});
 }
}
async function copyShopping(){
 const status=q('#sl-status');
 try{
  await navigator.clipboard.writeText(shoppingText);
  status.textContent='Shopping list copied';
 }catch{
  status.innerHTML='<textarea readonly aria-label="Shopping list to copy">'+esc(shoppingText)+'</textarea>';
  status.querySelector('textarea').select();
 }
}
function previewDose(){
 const input=q('#pi-at'),item=q('#pi-item');
 if(!inserting||!input||!item)return;
 const {m,who,after}=inserting;
 const result=previewInsertion(m,who,after,+item.value,parseTime(input.value??input.valueAsNumber),!!q('#pi-space')?.checked);
 q('#pi-before').innerHTML=insertionPreview(result,m,who,fmt);
 q('#pi-apply').disabled=!!result.error;
 return result;
}
function previousOrder(){
 const row=plan.consumables?.[ui.who];
 return {sequence:row?.sequence,potions:row?.potions,hadConsumables:!!plan.consumables};
}
function finishOrder(previous,eventId){
 if(previous)ui.co.undoOrder={previous,after:plan.consumables[ui.who].sequence};
 else delete ui.co.undoOrder;
 ui.confirmed=ui.confirmed.filter(x=>!x.startsWith(ui.who+'-'));
 ui.co.event=eventId;ui.co.timerMessage='';
 finish();
 const field=q('[data-co-potion="'+eventId+'"]');
 field?.focus?.({preventScroll:true});
 field?.scrollIntoView?.({block:'nearest',inline:'nearest'});
}
function swapPotions(from,to){
 const m=model(plan),a=m.events[from],b=m.events[to];
 if(from===to||![a,b].every(e=>e?.kind==='pot'&&!e.inactive&&e.i===ui.who))return;
 const previous=previousOrder();
 const error=editSequence(plan,m,ui.who,'coSwap',from,to);
 if(error){ui.potionError={id:from,message:error};render();return}
 finishOrder(previous,to);
}
function previewGroup(i,target,focus){
 if(ui.overlay!=='support'&&ui.view!=='raid')return;
 const dialog=q('#cw-party');
 if(target==null)target=partyPreview(plan,i,-1)?-1:plan.groups.findIndex(g=>g!==plan.groups[i]);
 const html=partyDialog(plan,i,target,icon);
 if(!html)return;
 picking={i,target};
 dialog.innerHTML=html;
 if(!dialog.open)dialog.showModal();
 if(focus)q('[data-party="'+focus+'"]')?.focus({preventScroll:true});
}
function recordGroups(groups,message){
 partyChange={before:plan.groups,groups,message};
 plan.groups=groups;
 toast=message;
}
function applyGroup(i,target){
 const next=partyPreview(plan,i,target);
 if(!next)return;
 recordGroups(next.groups,P[i].name+(target===-1?' moved to Group '+next.groups[i]:' swapped with '+P[target].name));
 ui.who=ui.focus=i;buffIndex=-1;
}
function groupAction(a,i){
 if(a==='partyPick'){previewGroup(i);return}
 if(a==='partyEmpty'){previewGroup(plan.groups.findIndex(g=>g!==i),-1,'from');return}
 if(a==='partyCamp'){
  if(ui.overlay!=='support'){ui.campOpen=true;render()}
  jumpTo('.bf-camp');return;
 }
 if(a==='partyGrid'){jumpTo('.bf-coverage');return}
 if(a==='partyTop'){jumpTo('.bf-page');return}
 if(a==='partyCancel'){q('#cw-party').close();return}
 if(a==='partyApply'&&picking&&q('#cw-party').open){
  q('#cw-party').close();
  applyGroup(picking.i,picking.target);
 }else if(a==='partyUndo'&&partyChange?.groups===plan.groups){
  plan.groups=partyChange.before;partyChange=null;toast='Group change undone';
 }else if(a==='partyReset')recordGroups(P.map(p=>p.g),'Starting groups restored');
 else return;
 finish('partyPick:'+ui.who);
 q('.gp-notice')?.scrollIntoView?.({block:'nearest'});
}
function changeCamp(index,on){
 if(on&&!plan.camp[index]&&(campConflict(index)||plan.camp.filter(Boolean).length>=campLimit))return;
 plan.camp[index]=on;
}
function assignBlessing(index,key){
 if(!Object.hasOwn(blessings,key))return;
 plan.blessings[index]=key;ui.who=index;ui.focus=index;
}
// Refresh only the comparison list and metrics. A live sim must never close
// a native potion picker or overwrite a time the user is still typing.
function refreshValues(){
 if(ui.overlay!=='consumes'||ui.needsResim)return;
 refreshGrid(ui,q);
 if(ui.co.all&&ui.co.filter!=='suggested')return;
 const m=model(plan),area=q('#co-body');
 if(!area)return;
 const focused=document.activeElement;
 const target=focused?.dataset?.act;
 // Do not close an open dose picker when other columns finish.
 if(focused?.dataset?.coEvent!=null||focused?.dataset?.coWeapon)return;
 const old=q('.co-choices')?.scrollTop,editor=q('.co-inspector');
 if(ui.co.filter==='suggested'){
  const grid=q('#co-body .co-grid'),left=grid?.scrollLeft,top=grid?.scrollTop;
  area.innerHTML=consumeBody(plan,m,ui,fmt);
  const next=q('#co-body .co-grid');
  if(next&&grid){next.scrollLeft=left;next.scrollTop=top}
 }
 if(editor&&(ui.co.filter!=='suggested'||isTimed(ui.co.key)))editor.innerHTML=cellOptions(plan,m,ui,fmt);
 if(old!=null&&q('.co-choices'))q('.co-choices').scrollTop=old;
 if(target?.startsWith('co'))q('[data-act="'+target+'"]')?.focus({preventScroll:true});
 for(const e of doseRows(m,ui.who)){
  const node=q('[data-co-metric="'+e.id+'"]');
  if(node)node.outerHTML=doseMetric(ui,e);
 }
}
const comparisons=valueController(refreshValues);
const optimizer=createOptimizer(refreshSequences,{open:showSequences});
function sequencePanel(){
 ui.checkingSequences=!!(optimizer.state.task||optimizer.state.queue);
 ui.sequences=P.map((_,i)=>optimizer.rank(i));
 return sequenceView(optimizer,ui,{samples:plan.samples,local:activeHitSample(),results,problem},fmt);
}
function refreshSequences(){
 if(ui.overlay!=='consumes')return;
 const panel=q('#sequences');
 if(!panel)return;
 const scroll=q('.sq-scroll'),top=scroll?.scrollTop,left=scroll?.scrollLeft;
 const open=q('.sq-method')?.open,focused=document.activeElement;
 const action=focused?.dataset?.act,setting=focused?.dataset?.seq;
 const previous=ui.sequences;
 panel.innerHTML=sequencePanel();
 if(ui.co.filter==='suggested'&&ui.sequences.some((r,i)=>r?.best?.key!==previous?.[i]?.best?.key||r?.efficient?.key!==previous?.[i]?.efficient?.key))refreshValues();
 else refreshGrid(ui,q);
 const next=q('.sq-scroll');
 if(top!=null&&next){next.scrollTop=top;next.scrollLeft=left}
 if(open&&q('.sq-method'))q('.sq-method').open=true;
 if(action?.startsWith('seq:'))q('[data-act="'+action+'"]')?.focus?.({preventScroll:true});
 if(setting)q('[data-seq="'+setting+'"]')?.focus?.({preventScroll:true});
}
function mobileTimeline(){
 return ui.view==='timeline'&&!ui.overlay&&(root.clientWidth<=696||matchMedia('(pointer:coarse)').matches);
}
// The same pickup can be edited in Tank assignments and below the chart.
function fieldScope(input){
 if(input?.closest?.('#cb-assignments'))return '#cb-assignments ';
 if(input?.closest?.('.ft-chart+aside'))return '.ft-chart+aside ';
 return '';
}
// Follow the visible viewport when the on-screen keyboard opens. Only the
// fixed editor moves. Leave document scrolling and chart panning to the user.
function positionDock(){
 const viewport=globalThis.visualViewport;
 if(!viewport||viewport.scale!==1||!q('.ft-dock'))return;
 main.style.setProperty('--keyboard',Math.max(0,globalThis.innerHeight-viewport.height-viewport.offsetTop)+'px');
 main.style.setProperty('--visible',viewport.height+'px');
}
globalThis.visualViewport?.addEventListener('resize',positionDock);
globalThis.visualViewport?.addEventListener('scroll',positionDock);
function renderRegion(selector,html){
 const section=q(selector);
 if(mobileTimeline())updateTimeline(section,html);
 else section.innerHTML=html;
}
function render(preserveTiming=false){
 const mobile=mobileTimeline();
 if(!mobile)mobileRows=undefined;
 if(ui.overlay!=='replay')replay.stop();
 const m=model(plan),raid=ui.view==='raid',groups=ui.overlay==='support';
 syncRunState(m);
 const home=raid&&(!ui.overlay||ui.overlay==='consumes'&&['static','timing'].includes(ui.sheet));
 if(!m.events[ui.focus]||m.events[ui.focus].inactive)ui.focus=first(m,ui.who)[0]?.id??ui.who;
 renderRegion('#cw-nav',toggle('view:raid',icon('raid',17)+'Raid',groups||raid||ui.view==='armory')+
  toggle('view:timeline',icon('time',17)+'Timeline',!groups&&ui.view==='timeline')+toggle('view:survival',icon('shield',17)+'Survival',!groups&&ui.view==='survival'));
 renderBar(m);
 const consumes=ui.overlay==='consumes';
 optimizer.sync(plan,m,results,activeHitSample(),consumes,!busy&&!ui.needsResim&&results.length>0,
  ui.co.grid!=='equipped'&&!ui.co.paused&&m.jobs.every(job=>results[job.slot]?.maxHp>0));
 comparisons.prepare(plan,m,ui);
 const timingScroll=[...meleeKeys.map(key=>'[data-times="'+key+'"]'),'#ct-recovery .ct-doses','#potions.ct-doses'];
 const keep=(consumes?['.pq-list','#co-body .co-grid','.ct-more .co-grid','.co-choices',...timingScroll]:groups||home?['.bg-grid']:isProfile()?timingScroll:ui.view==='timeline'&&!mobile?['.ft-scroll']:[]).map(selector=>{
  const el=q(selector);
  return [selector,el?.scrollTop,el?.scrollLeft];
 });
 const current=consumes&&q('[data-co-current]')?.dataset.coCurrent;
 const opened=[...(consumes?['.ct-more','.ct-model']:['#bc-detail','#ft-gear']),'.ct-pack[data-player="'+ui.who+'"]'].filter(s=>q(s)?.open);
 const active=preserveTiming&&(consumes||isProfile()||ui.view==='timeline')&&document.activeElement;
 const fieldKey=['ct','coTime','coPotion','coWeapon','talent','supply','combat','healer','field'].find(k=>active?.dataset?.[k]!=null);
 const timingField=fieldKey&&fieldScope(active)+'[data-'+fieldKey.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())+'="'+active.dataset[fieldKey]+'"]';
 const search=consumes&&q('[data-co-search]'),typing=search&&document.activeElement===search;
 const caret=typing&&search.selectionStart;
 // Worker status updates must not interrupt dragging, a select menu or an open buff breakdown.
 const section=home?ui.sheet:'all';
 const grid=consumes?consumeView(plan,m,ui,{avatar,close,fmt,optimizer:sequencePanel(),section}):'';
 const board=groups?support():home?raidWorkspace(plan,m,ui,{avatar,icon,roleName},{last:partyChange,filter:buffFilter,index:buffIndex,grid}):'';
 if(mobile){
  updateTimeline(main,timeline(m),active);
  const dock=q('.ft-dock');
  // The top layer keeps the dock fixed even inside a CSS container.
  if(dock?.showPopover&&!dock.matches(':popover-open'))dock.showPopover();
  if(dock)positionDock();
 }else if(ui.overlay==='replay')main.innerHTML=replay.view();
 else if(!groups||board!==lastBoard)main.innerHTML=home||groups?board:consumes?grid:ui.overlay==='rotation'?rotationView(m):ui.overlay==='guide'?guide(m):ui.overlay==='compare'?compare(m):ui.overlay==='strategy'?strategy(m):ui.view==='survival'?survivalView(m,results,plan,ui.needsResim?completed:null):isProfile()?profile(m):timeline(m);
 lastBoard=board;
 for(const s of opened)if(q(s))q(s).open=true;
 comparisons.start(plan,m,ui);
 for(const [selector,top,left] of keep){
  const el=q(selector);
  if(!el||top==null||selector==='.co-choices'&&current!==q('[data-co-current]')?.dataset.coCurrent)continue;
  el.scrollTop=top;el.scrollLeft=left;
 }
 if(typing){
  const field=q('[data-co-search]');
  field.focus({preventScroll:true});field.setSelectionRange(caret,caret);
 }
 if(timingField&&!mobile){
  const next=q(timingField);
  if(next){
   if(active.type==='number'||active.type==='text')next.value=active.value;
   next.focus({preventScroll:true});
  }
 }
 main.querySelectorAll('.peep').forEach(n=>n.draggable=true);
 const cnt=m.events.filter(e=>issue(e,m)).length;
 renderRegion('#cw-foot','<span aria-live="polite">'+(cnt?btn('issues',cnt+' timing check'+(cnt===1?'':'s'),'link bad')+' · ':'')+(toast||(saved?'Draft saved in this browser':'Local saving unavailable · Download your plan'))+'</span>'+
 '<div class="row wrap">'+btn('download','Download plan','link')+btn('load','Load plan','link')+btn('undo','Restore defaults','link')+'<a href="../../">Original planner</a></div>');
 toast='';
}
// Keep a changed pickup or dose on screen when the timeline is wider
// than the viewport, without moving the page or the sticky name column.
function revealMarker(){
 if(ui.view!=='timeline'||ui.overlay||ui.track)return;
 const area=q('.ft-scroll'),marker=q('[data-act="marker:'+ui.focus+'"]');
 if(!area||!marker||area.scrollWidth<=area.clientWidth)return;
 const {left,right}=area.getBoundingClientRect();
 const label=area.querySelector('.ft-label').getBoundingClientRect().width;
 const box=(marker.querySelector('.ft-dose')??marker).getBoundingClientRect();
 if(box.left<left+label||box.right>right)area.scrollLeft+=(box.left+box.right-left-right-label)/2;
}
function finish(focusKey){
 save();render();
 if(mobileTimeline())return;
 if(!focusKey||/^(?:scale|marker|event|step|original|clockAdd|lane|issues|view:timeline)/.test(focusKey))revealMarker();
 if(focusKey)q('[data-act="'+focusKey+'"]')?.focus({preventScroll:true});
}
function estimate(m,i,t){
 if(m.combatTotals&&i===1&&m.events[1].t===t)return m.combatTotals.wallStacks;
 if(busy||ui.needsResim||t==null||t>=m.kill)return '—';
 return meanStacks(combatSummary(m,results,plan).batch.rolls,i,t).toFixed(1);
}
function withTotals(m){
 if(!m.assignments)return m;
 const data=combatSummary(m,results,plan);
 const wall=m.events[1].t;
 const wallStacks=wall==null||wall>=m.kill?'—':meanStacks(data.batch.rolls,1,wall).toFixed(1);
 return {...m,combatTotals:{wallStacks,tps:m.threatGenerated,taken:data.taken,losses:data.losses,dtps:tankers.reduce((v,i)=>({...v,[i]:m.combatResults[i]?.meleeDtps}),{})}};
}
function tankStats(m,compact=false){
 const wait=busy||ui.needsResim||!m.threatReady;
 return combatMetrics(plan,m,wait?null:combatSummary(m,results,plan),baseline,wait,compact,ui.needsResim&&!busy);
}
function openTimeline(){
 ui.overlay='';ui.view='timeline';
 try{globalThis.history?.replaceState(null,'',location.pathname+location.search+'#timeline')}catch{}
}
function enableCombat(){
 if(plan.combat)return;
 plan.combat=newCombat(plan.mode);
 // Legacy Taunt and Judgement offsets were reminders only. The saved
 // handoff rule remains authoritative until the first explicit edit.
 delete plan.changes[9];delete plan.changes[3];
}
function focusPickup(index){
 const m=model(plan),e=m.events.find(x=>x.pickup===index);
 ui.role='tank';
 if(e)focusEvent(e.id,m);else selectTrack('tank',0);
}
function changePickup(index,change){
 const m=model(plan);
 ui.combatError='';
 try{
  const j=editPickup(plan,m.plannedTaunts,index,change);
  plan.mode='hp';
  if(j>=0)focusPickup(j);
  else focusPickup(Math.min(index,plan.combat.taunts.length-1));
 }catch(e){ui.combatError=e.message}
}
function addPickup(){
 const m=model(plan),rows=m.plannedTaunts,prior=rows.at(-1),from=prior?.at??0;
 const i=!prior||prior.i===0?1:prior.i===1?3:0;
 let at=from===0?m.anchors.sm2:Math.max(from+1,Math.min(m.kill-1,i===3?Math.max(m.twenty??0,from+15):from+30));
 for(const w of m.tanks.windows)if(at>=w.at&&at<w.end&&w.end<m.kill)at=w.end;
 changePickup(-1,{i,at});
}
function combatAction(a,k,m){
 ui.combatError='';
 if(a==='combatDone'){selectTrack('lane',ui.who);render();return}
 if(a==='combatRole'){
  ui.role=k;ui.spell=-1;
  render();return;
 }
 if(a==='combatCopy'){
  const i=ui.who,b=plan.combat.builds[i];
  if(activeRole(i)==='tank')b.gear=plan.gear[i].slice();
  else plan.gear[i]=b.gear.slice();
  ui.confirmed=ui.confirmed.filter(x=>!x.startsWith(i+'-'));
 }else if(a==='combatBuild'){
  enableCombat();
  if(ui.view==='timeline'&&!ui.overlay){
   selectTrack('overview');ui.inlineBuild=true;ui.who=+k;ui.role='tank';
  }else jumpBuild(+k,'tank');
 }else{
  enableCombat();
  if(ui.view!=='timeline'||ui.overlay)openTimeline();
  if(a==='combatSolo'){
   plan.combat.rule='custom';plan.combat.taunts=[];plan.mode='hp';focusPickup(-1);
  }else if(a==='combatSwap'){
   const example=swapExample(m);
   if(example&&!m.plannedTaunts.length){
    plan.combat.rule='custom';plan.combat.taunts=example;plan.mode='hp';focusPickup(0);
   }
  }else if(a==='combatReturn'){
   if(m.plannedTaunts.length===1&&m.plannedTaunts[0].i===1)
    changePickup(-1,{i:0,at:m.plannedTaunts[0].at+12});
  }else if(a==='combatAdd')addPickup();
  else if(a==='combatRemove')changePickup(+k,null);
  else if(a==='combatFocus')focusPickup(+k);
  else if(a==='strategy')selectTrack('tank',0);
  else focusPickup(a==='handoff'?model(plan).plannedTaunts.length-1:0);
 }
 finish();
 if(a==='strategy'||a==='handoff')q('#cb-assignments')?.scrollIntoView?.({block:'nearest'});
}
function combatField(input){
 if(!plan.combat)return;
 const [field,idx]=input.dataset.combat.split(':'),value=input.value;
 const i=ui.who,role=activeRole(i),b=plan.combat.builds[i];
 ui.combatError='';
 if(field==='rule'){
  if(value==='solo'){
   plan.combat.rule='custom';plan.combat.taunts=[];plan.mode='hp';
  }else if(tankRules.includes(value)){
   plan.combat.taunts=value==='custom'?model(plan).plannedTaunts.slice():[];
   plan.combat.rule=value;
   if(value==='finish')plan.combat.finishSeconds??=1;
   plan.mode=['custom','finish'].includes(value)?'hp':value;
  }
  focusPickup(0);
 }else if(field==='finishSeconds'&&plan.combat.rule==='finish'){
  try{
   plan.combat.finishSeconds=finishDuration(parseTime(value));
   focusPickup(0);
  }catch(e){ui.combatError=e.message}
 }else if(field==='secure'&&[2,3,4,5,6,8,10].includes(+value))plan.secure=+value;
 else if(field==='at'||field==='owner')changePickup(+idx,field==='at'?{at:parseTime(value)}:{i:+value});
 else if(['rotation','spell','threshold'].includes(field)&&b)rotationChange(input.dataset.combat,value,input.checked);
 else return;
 const scope=fieldScope(input),refocus=document.activeElement===input&&!mobileTimeline();
 finish();
 if(!refocus)return;
 const selected=model(plan).events[ui.focus]?.pickup;
 const key=field==='at'&&selected!=null?'at:'+selected:input.dataset.combat;
 q(scope+'[data-combat="'+key+'"]')?.focus?.({preventScroll:true});
}
function changeTime(t){
 const m=model(plan),e=m.events[ui.focus];
 if(e.pickup!=null){changePickup(e.pickup,{at:Math.round(t)});return}
 const newTime=clamp(Math.round(t),e.kind==='pot'?-600:-180,600);
 if(e.kind==='pot'){
  // Legacy handoff plans reset preset casts with the healer editor. Keep
  // those offsets until a custom item or extended pre-pull time is needed.
  const legacy=!plan.combat&&!e.custom&&newTime>=-180;
  const error=legacy?potionMoveError(m,e,newTime):editSequence(plan,m,e.i,'coTime',e.id,newTime);
  if(error){ui.potionError={id:e.id,message:error};return}
  if(legacy)edit({anchor:'pull',off:newTime});
  ui.confirmed=ui.confirmed.filter(x=>!x.startsWith(e.i+'-'));
  focusEvent(e.id,model(plan));return;
 }
 edit(m.anchors[e.anchor]==null?{anchor:'pull',off:newTime}:{off:newTime-m.anchors[e.anchor]});
 focusEvent(e.id,model(plan));
}
function edit(patch){
 patchEvent(plan,model(plan).events[ui.focus],patch);
}
function handleSurvival(ev){
 return ui.view==='survival'&&!ui.overlay&&survivalAction(ev,root,model,results,plan,finish,id=>{
  if(id==='clearPack'){ui.confirmed=ui.confirmed.filter(x=>!x.startsWith('6-'));return}
  focusEvent(id,model(plan));finish();
 },completed);
}
root.addEventListener('click',ev=>{
 if(handleSurvival(ev))return;
 if(isProfile()){
  const talent=ev.target.closest?.('button[data-talent]');
  if(talent){talentAction(talent);return}
  if(ui.who===6&&healerAction(ev.target,ev.type,plan,finish))return;
 }
 if(gearEvent(ev))return;
 const b=ev.target.closest('button[data-act]')??periodMarker(ev.target);if(!b||b.disabled)return;
 // A retained marker can receive the synthesized click after pointerup.
 // Ignore that click, otherwise it would clear a rejected drag's warning.
 if(draggedMarker===b&&ev.detail>0){draggedMarker=null;return}
 ui.potionError=null;
 const act=b.dataset.act,[a,k]=act.split(':'),i=+k,m=model(plan);
 if(a==='replay'){replay.act(k);return}
 if(a==='fightLog'&&results.raidByTank&&!busy&&!ui.needsResim){
  replay.open(results.raidByTank,k==null?null:i);
  ui.returnFromLog=ui.overlay;ui.overlay='replay';
  render();jumpTo('.jr');return;
 }
 if(a==='close'&&ui.overlay==='replay'){
  ui.overlay=ui.returnFromLog??'';render();return;
 }
 if(a==='tankWindow'||a==='lane'||a==='trackClose'){
  const prior=ui.track?.kind==='tank'?'tankWindow:'+ui.track.index:'lane:'+ui.who;
  const scope=b.closest?.('.cb-open')?'.cb-open':'.ft-chart';
  if(a==='tankWindow')selectTrack('tank',i);
  else if(a==='lane'&&!(ui.track?.kind==='lane'&&ui.who===i))selectTrack('lane',i);
  else selectTrack('overview');
  render();
  if(!mobileTimeline())q(scope+' [data-act="'+(a==='trackClose'?prior:act)+'"]')?.focus?.({preventScroll:true});
  return;
 }
 if(a==='clockRaid'){
  const dose=m.events[i];
  goSheet('timing');selectTimed(ui,dose.i,'potions',dose.id);
  render();revealUse(dose.id);return;
 }
 if(a==='shopping'||a==='raidShopping'){openShopping(a==='raidShopping'?'raid':i,m);return}
 if(a==='shoppingClose'){q('#cw-shopping').close();return}
 if(a==='shoppingCopy'){copyShopping();return}
 if(a==='insertAfter'){
  inserting={m,who:ui.who,after:i};
  const dialog=q('#cw-insert');
  dialog.innerHTML=insertDialog(m,ui.who,i,fmt);dialog.showModal();previewDose();return;
 }
 if(a==='insertClose'){q('#cw-insert').close();inserting=null;return}
 if(a==='insertAt'){q('#pi-at').value=i;previewDose();return}
 if(a==='insertApply'){
  const result=previewDose();
  if(!result||result.error||inserting.who!==ui.who)return;
  const previous=previousOrder();
  const row=(plan.consumables??=P.map(()=>({})))[ui.who];
  row.sequence=result.sequence;delete row.potions;
  q('#cw-insert').close();inserting=null;
  finishOrder(previous,potionEventId(ui.who,result.dose));return;
 }
 if(a==='coEarlier'||a==='coLater'){
  const events=doseRows(m,ui.who),index=events.findIndex(e=>e.id===i);
  if(index>=0)swapPotions(i,events[index+(a==='coEarlier'?-1:1)]?.id);
  return;
 }
 if(a==='undoOrder'){
  const undo=ui.co.undoOrder,row=plan.consumables?.[ui.who];
  if(!undo||row?.sequence!==undo.after)return;
  for(const key of ['sequence','potions']){
   if(undo.previous[key])row[key]=undo.previous[key];else delete row[key];
  }
  // Undoing the first custom insertion should also restore the saved sim key.
  if(!undo.previous.hadConsumables&&plan.consumables.every(r=>!Object.keys(r).length))delete plan.consumables;
  finishOrder(null);return;
 }
 if(a==='raidSheet'||a==='ctStatic'&&ui.sheet==='timing'||a==='coSlot'&&k==='potions'&&ui.sheet==='static'){
  const dose=a==='coSlot';
  goSheet(a==='ctStatic'?'static':dose?'timing':k);
  if(dose)selectTimed(ui,ui.who);
  finish('raidSheet:'+ui.sheet);
  if(dose)revealUse();
  else if(main.getBoundingClientRect().top<0)jumpTo('.rg-switch');
  return;
 }
 if(a==='raidCamp'){ui.campOpen=!ui.campOpen;render();if(ui.campOpen)jumpTo('.bf-camp');return}
 if(a==='coUnequip'){
  const player=+act.split(':')[2];
  updateConsumes(plan,ui,act);
  if(quickWeapon(ui.co)&&ui.who===player&&ui.co.key===k)updateConsumes(plan,ui,'coBack');
  const supply=ev.target.closest('.ar-supply')||isProfile();
  const timing=ui.sheet==='static'&&meleeKeys.includes(k);
  finish(supply?null:timing?'ctUse:'+k+':add:'+player:'coCell:'+player+':'+k);
  if(supply)q('[data-supply="'+k+'"]')?.focus?.({preventScroll:true});
  return;
 }
 if(a==='armoryBack'){returnToGrid();return}
 if(a==='enableProfile'){enableCombat();finish();return}
 if(a==='person'||a==='buffperson'||a==='tab'||a==='result'){
  showProfile(a==='tab'?ui.who:i,a==='tab'?k:a==='result'?'result':'build',a==='tab'?activeRole(ui.who):null);
  finish(a==='tab'?act:undefined);
  if(a!=='tab'&&main.getBoundingClientRect().top<0)jumpTo('.ar-profile');
  return;
 }
 if(['aplUp','aplDown','aplReset'].includes(a)){rotationChange(act);finish(act);return}
 if(isProfile()&&ui.tab==='pot'||ui.overlay==='consumes'&&ui.sheet==='static'&&inlineTiming(ui)){
  if(isProfile()&&a==='coBack'){returnToGrid();return}
  if(a==='ctExpand'){
   goSheet('timing');selectTimed(ui,ui.who,k);ui.co.fullTiming=true;finish();jumpTo('#ct-editor');return;
  }
 }
 if(a.startsWith('combat')||m.assignments&&(a==='strategy'||a==='handoff')){
  combatAction(a,k,m);return;
 }
 if((ui.overlay==='support'||ui.view==='raid')&&a.startsWith('party')){groupAction(a,i);return}
 const opener=ui.overlay==='consumes'&&quickOpener();
 if(opener&&(a==='coBack'||act===opener)){closeQuick();return}
 if(inDoses()&&a.startsWith('ct')){
  if(a==='ctStatic'||a==='ctTop'){jumpTo(a==='ctStatic'?'#ct-static':'#ct-timers');return}
  if(a==='ctExpand'||a==='ctInline'){
   if(a==='ctExpand'&&['potions','recovery'].includes(k))ui.co.key=k;
   ui.co.fullTiming=a==='ctExpand';ui.co.compareDose=false;
   render();
   if(ui.co.fullTiming)jumpTo('#ct-editor');else revealUse(ui.co.key==='potions'?ui.co.event:null);
   return;
  }
  if(a==='ctRecovery'){
   selectTimed(ui,i,'recovery');
   render();revealUse(null,+act.split(':')[2]);return;
  }
  if(a==='ctOpen'||a==='ctDose'){
   const arg=act.split(':')[2];
   if(a==='ctDose'&&opener==='ctOpen:'+i+':potions'&&ui.co.event===+arg){closeQuick();return}
   if(a==='ctDose')selectTimed(ui,i,'potions',+arg);
   else selectTimed(ui,i,arg);
   render();
   if(inlineTiming(ui))revealUse(ui.co.event);else jumpTo('#ct-editor');
   return;
  }
  const oldTimes=act==='ctRune:add'?(plan.consumables?.[ui.who]?.runes??[]).map(r=>r.at):null;
  const added=timerAction(plan,m,ui,act);
  if(added)toast=P[added.i].name+' · Added '+added.name+' at '+fmt(added.at)+
   (added.to==null?'':' · Moved preset '+fmt(added.from)+' to '+fmt(added.to));
  finish(act);
  if(a==='ctUndo')revealUse();
  if(oldTimes&&!ui.co.timerMessage)revealUse(null,plan.consumables[ui.who].runes.findIndex(r=>!oldTimes.includes(r.at)));
  if(!added&&ui.co.timerMessage)q('.ct-status')?.scrollIntoView?.({block:'nearest'});
  return;
 }
 if(a==='seq'){
  const arg=act.split(':')[2];
  if(k==='health'){
   ui.view='survival';ui.overlay='';
   openHealth(ui.co.all?-1:ui.who);
   render();q('.sv-board')?.scrollIntoView?.({block:'start'});
  }else if(k==='plans'){
   ui.overlay='consumes';ui.co.all=true;
   optimizer.state.open=true;
   render();
   if(!optimizer.state.done.size)optimizer.act('all',ui);
   q('#sequences')?.scrollIntoView?.({block:'start'});
  }else if(k==='who'){
   selectTimed(ui,+arg);
   render();
   q('#sequences')?.scrollIntoView?.({block:'start'});
  }else if(k==='apply'||k==='undo'){
   if(optimizer.apply(plan,ui,ui.who,k==='undo'?'undo':arg)){
    selectTimed(ui,ui.who);finish();revealUse();
   }
  }else{
   if(k==='all'&&!ui.co.all){
    updateConsumes(plan,ui,'coAll');render();
   }
   optimizer.act(act.slice(4),ui);
   if(k==='all'||k==='run')q('#sequences')?.scrollIntoView?.({block:'start'});
   if(k==='inspect')q('.sq-detail')?.scrollIntoView?.({block:'nearest'});
  }
  return;
 }
 const wasBuffs=['support','consumes'].includes(ui.overlay);
 const returnCell=a==='coBack'?'coCell:'+ui.who+':'+ui.co.key:a==='buffDone'?'buffCell:'+ui.who+':'+buffIndex:null;
 if(['coFirst','coAdd','coSequenceClear','coSequenceReset','coRemove','coChain','coMax','coSwapDose'].includes(a)){
  const message=editSequence(plan,m,ui.who,a==='coSwapDose'?'coPotion':a,i,+act.split(':')[2])??'';
  if(message){ui.potionError={message};render();return}
  if(inlineTiming(ui))ui.co.timerMessage='';
  ui.confirmed=ui.confirmed.filter(x=>!x.startsWith(ui.who+'-'));
 }else if(a==='coCompareDose'){
  if(ui.sheet==='static')goSheet('timing');
  Object.assign(ui.co,{key:'potions',event:i,all:false,compareDose:true});
 }else if(a==='consumes'||/^co[A-Z]/.test(a)){
  if(a==='consumes'&&ui.view==='survival'&&!wasBuffs)ui.who=ui.focus=6;
  if(a==='consumes')ui.sheet='all';
  updateConsumes(plan,ui,act);
 }else if(a==='view'){
 const fromProfile=isProfile();
 if(k==='raid')goSheet('buffs');
 if(k==='healing'){
  openHealing(true,ui.view==='timeline'&&ui.who===6?(m.events[ui.focus].kind==='pot'?'p':'s')+ui.focus:null);
  ui.who=6;
 }else if(k==='survival')openHealing(false);
 ui.view=k==='healing'?'survival':k;ui.overlay='';ui.combatError='';ui.inlineBuild=false;
 try{globalThis.history?.replaceState(null,'',location.pathname+location.search+(k==='healing'?'#healing':k==='survival'?'#survival':k==='timeline'?'#timeline':''))}catch{}
 if(k==='timeline'){
  if(wasBuffs&&ui.co.key==='potions'&&m.events[ui.co.event]?.kind==='pot'&&m.events[ui.co.event].i===ui.who&&!m.events[ui.co.event].inactive)focusEvent(ui.co.event,m);
  else if(fromProfile)selectTrack('lane',ui.who);
  else selectTrack('overview');
 }
 }
 else if(a==='support'){
  if(ui.view==='survival'&&!wasBuffs)ui.who=ui.focus=6;
  if(k==='group1'||k==='group2')ui.who=ui.focus=plan.groups.indexOf(+k.at(-1));
  ui.overlay='support';buffFilter='all';buffIndex=-1;
 }
 else if(a==='campDefault')plan.camp=defaultCamp.slice();
 else if(a==='blessDefault')plan.blessings=defaultBlessings.slice();
 else if(a==='grant')assignBlessing(ui.who,k);
 else if(a==='place')changeCamp(i,true);
 else if(a==='coverage'){ui.who=ui.focus=i;buffFilter='all';buffIndex=-1}
 else if(a==='buffCell'){ui.who=ui.focus=i;buffIndex=+act.split(':')[2]}
 else if(a==='buffDone')buffIndex=-1;
 else if(a==='buffFilter'){buffFilter=k;buffIndex=-1}
 else if(a==='guide'||a==='strategy'){ui.overlay=a}
 else if(a==='close'){
  ui.overlay='';
  if(ui.view==='raid')ui.sheet='buffs';
 }
 else if(a==='resim'){if(!busy&&ui.needsResim)run(null);return}
 else if(a==='raidSim'||a==='playerSim'){run(a==='raidSim'?-1:ui.who);return}
 else if(a==='clockAdd'){
  try{
   const dose=addTimelineDose(plan,m,i);
   ui.confirmed=ui.confirmed.filter(x=>!x.startsWith(i+'-'));
   focusEvent(potionEventId(i,dose),model(plan));
  }catch(error){if(mobileTimeline())selectTrack('lane',i);ui.potionError={player:i,message:error.message}}
 }
 else if(a==='event'||a==='marker')focusEvent(i,m);
 else if(a==='lanes'){
  mobileRows=undefined;ui.potsOnly=k==='pots';
  if(!ui.track&&ui.potsOnly&&m.events[ui.focus].kind!=='pot')selectTrack('lane',ui.who);
 }
 else if(a==='handoff')focusEvent(1,m);
 else if(a==='backplayer')showProfile(ui.who);
 else if(a==='scale'){mobileRows=undefined;ui.scale=i}
 else if(a==='step'&&m.events[ui.focus].t!=null)changeTime(m.events[ui.focus].t+i);
 else if(a==='original'){
  const e=m.events[ui.focus],original=defs[ui.focus];
  const error=e.kind==='pot'&&original.anchor==='pull'&&potionMoveError(m,e,original.off);
  if(error)ui.potionError={id:e.id,message:error};
  else{delete plan.changes[ui.focus];focusEvent(ui.focus,model(plan))}
 }
 else if(a==='compare')ui.overlay='compare';
 else if(a==='rotation'){ui.overlay='rotation';ui.segment=clamp(Math.floor((m.events[ui.focus].t??0)/30),0,7);ui.spell=-1}
 else if(a==='segment')ui.segment=i;
 else if(a==='pin'&&!busy&&!ui.needsResim){baseline=withTotals(m);toast='Baseline updated'}
 else if(a==='issues'){const issues=m.events.filter(e=>issue(e,m));focusEvent((issues[issues.findIndex(e=>e.id===ui.focus)+1]??issues[0]).id,m)}
 else if(a==='download'){download();return}
 else if(a==='load'){loadPlan();return}
 else if(a==='undo'){if(!confirm('Restore the original seven builds and timings in this draft?'))return;plan=initial();resetSurvival();ui.overlay='';ui.confirmed=[];toast='Default plan restored'}
 if(a==='support'||a==='consumes'||(wasBuffs&&a!=='view'&&!['support','consumes'].includes(ui.overlay))){
  const hash=ui.overlay==='consumes'?sheetHash[ui.sheet]??'#consumables':ui.overlay==='support'?'#buffs':'';
  if(!hash&&ui.view==='survival')syncSurvivalHash();
  else if(!hash&&ui.view==='armory')pageHash('#player/'+P[ui.who].name.toLowerCase()+'/'+ui.tab);
  else try{globalThis.history?.replaceState(null,'',location.pathname+location.search+hash)}catch{}
 }
 finish(returnCell??act);
 if(ev.detail===0&&['coCell','buffCell'].includes(a))q(a==='coCell'?'.co-inspector':'.bg-editor')?.focus?.({preventScroll:true});
 if(a==='coCompareDose')jumpTo('#ct-options');
 if(a==='coAdd'||a==='coFirst'){
  const rows=q('.pq-list');if(rows)rows.scrollTop=a==='coAdd'?rows.scrollHeight:0;
  if(inlineTiming(ui)&&!ui.co.timerMessage){
   const added=doseRows(model(plan),ui.who).find(e=>m.events[e.id]?.inactive);
   if(added)revealUse(added.id);
  }
 }
 if(a==='coPick'&&ui.co.sort==='recommended'){
  const choices=q('.co-choices');
  if(choices)choices.scrollTop=0;
 }
 if(a==='coverage'){
  jumpTo('.bf-coverage');
  const grid=q('.bg-grid'),field=q('.bg-grid [data-blessing="'+i+'"]');
  if(grid&&field){
   grid.scrollTop=0;
   grid.scrollLeft+=field.getBoundingClientRect().left-grid.getBoundingClientRect().left-grid.clientWidth/2+field.clientWidth/2;
   field.focus({preventScroll:true});
  }
 }
 if(a==='buffCell')revealCell('.bg-work');
 if(a==='support'&&main.getBoundingClientRect().top<0)jumpTo('.bf-page');
 if(['view','handoff','close','backplayer'].includes(a)&&main.getBoundingClientRect().top<0)main.scrollIntoView({block:'start'});
 if(a==='coCell'||a==='coSlot'||a==='coPlayer'||a==='coCompareWeapon'){
  if(inlineTiming(ui))revealUse();
  else if(quickWeapon(ui.co)){
   q('[data-co-weapon]')?.focus?.({preventScroll:true});
   q('.co-weapon')?.scrollIntoView?.({block:'nearest',inline:'nearest'});
  }
  else if(isTimed(ui.co.key))jumpTo('#ct-editor');
  else revealCell('#co-body');
 }
 if(a==='coBack'||a==='coAll')q(isTimed(ui.co.key)?'#ct-timers':'#co-body .co-grid')?.scrollIntoView?.({block:'nearest'});
 if(['strategy','guide','consumes','raidSim','playerSim','compare','issues','rotation'].includes(a)&&main.getBoundingClientRect().top<0)main.scrollIntoView({block:'start'});
 if(act==='consumes:potions'||act==='consumes:recovery')revealUse();
});
// Keep the edited cell below the sticky labels when the choices panel opens.
function revealCell(selector){
 const area=q(selector),grid=q(selector+' .co-grid');
 const cell=q(selector+' .co-cell[aria-pressed=true]');
 if(grid&&cell){
  const rect=cell.getBoundingClientRect(),bounds=grid.getBoundingClientRect();
  const top=bounds.top+grid.querySelector('thead').offsetHeight;
  const left=bounds.left+grid.querySelector('th').offsetWidth;
  if(rect.top<top)grid.scrollTop+=rect.top-top;
  else if(rect.bottom>bounds.bottom)grid.scrollTop+=rect.bottom-bounds.bottom+10;
  if(rect.left<left)grid.scrollLeft+=rect.left-left;
  else if(rect.right>bounds.right)grid.scrollLeft+=rect.right-bounds.right+10;
 }
 area?.scrollIntoView?.({block:'nearest'});
}
function invalidTime(field,min,max){
 const message='Enter seconds or m:ss from '+fmt(min)+' to '+fmt(max)+'.';
 field.setCustomValidity?.(message);
 field.reportValidity?.();
}
root.addEventListener('focusout',ev=>{
 if(ev.target.dataset?.coEvent!=null||ev.target.dataset?.coWeapon)setTimeout(refreshValues,0);
});
root.addEventListener('change',ev=>{
 if(ev.target.dataset?.replay){replay.change(ev.target.dataset.replay,ev.target.value);return}
 ui.potionError=null;
 if(ev.target.dataset?.packed){
  for(const key of ev.target.dataset.packed.split(' ')){
   if(ev.target.checked)packedItems.add(key);else packedItems.delete(key);
   q('[data-needs="'+key+'"]')?.classList.toggle('sl-ready',ev.target.checked);
  }
  return;
 }
 if(['pi-item','pi-at','pi-space'].includes(ev.target.id)){previewDose();return}
 if(handleSurvival(ev))return;
 if(isProfile()&&ui.who===6&&healerAction(ev.target,ev.type,plan,finish))return;
 if(gearEvent(ev))return;
 const t=ev.target,f=t.dataset.field,k=t.value,i=ui.who;
 if(isProfile()&&t.dataset.talent){talentAction(t);return}
 if(t.dataset.supply&&(isProfile()||inDoses()&&packSlots.some(g=>g.key===t.dataset.supply))){
  const key=t.dataset.supply;
  const prior=ui.co.key;
  updateConsumes(plan,ui,k==='reset'?'coInherit:'+key:'coPick:'+key+':'+k);
  if(inDoses())ui.co.key=prior;
  finish();q('[data-supply="'+key+'"]')?.focus?.({preventScroll:true});return;
 }
 if(f==='profile'){showProfile(+k,ui.tab);render();return}
 if(t.dataset.combat){combatField(t);return}
 if(t.dataset.coWeapon&&quickWeapon(ui.co)&&t.dataset.coWeapon===ui.co.key){
  const key=ui.co.key;
  updateConsumes(plan,ui,k==='reset'?'coInherit:'+key:'coPick:'+key+':'+k);
  updateConsumes(plan,ui,'coBack');
  finish('coCell:'+i+':'+key);return;
 }
 if(inDoses()&&t.dataset.ct){
  const action=t.dataset.ct;
  if(action.startsWith('ctType:')){
   selectTimed(ui,i,k);render();
   if(inlineTiming(ui))revealUse();else jumpTo('#ct-editor');
   return;
  }
  if(action.startsWith('ctPlan:')&&!k)return;
  timerAction(plan,model(plan),ui,action,k);
  finish();
  if(action.startsWith('ctPlan:'))revealUse();
  else{
   q('[data-ct="'+action+'"]')?.focus({preventScroll:true});
   if(ui.co.timerMessage)q('.ct-status')?.scrollIntoView?.({block:'nearest'});
  }
  return;
 }
 if(t.dataset.party&&picking&&q('#cw-party').open){
  const from=t.dataset.party==='from';
  previewGroup(from?+k:picking.i,from?picking.target:+k,t.dataset.party);return;
 }
 if(t.dataset.seq){optimizer.act(t.dataset.seq+':'+k,ui);return}
 if(t.dataset.coPreset!=null){
  if(!tierOf(k))return;
  updateConsumes(plan,ui,'coTier:'+k);
  finish();q('[data-co-preset]')?.focus({preventScroll:true});
  return;
 }
 if(t.dataset.coEvent!=null){
  ui.co.event=+k;render();return;
 }
 if(t.dataset.coPotion!=null||t.dataset.coTime!=null){
  const time=t.dataset.coTime!=null,id=Number(time?t.dataset.coTime:t.dataset.coPotion),m=model(plan);
  const event=m.events[id];
  if(event?.kind!=='pot'||event.i!==i||event.inactive||!time&&!m.potionItems[i].includes(+k))return;
  const value=time?parseTime(k):+k;
  if(value==null||time&&Math.abs(value)>600)return invalidTime(t,-600,600);
  const message=editSequence(plan,m,i,time?'coTime':'coPotion',id,value);
  if(message)ui.potionError={id,message};
  ui.co.event=id;ui.co.timerMessage='';
  if(!message)ui.confirmed=ui.confirmed.filter(x=>!x.startsWith(i+'-'));
  finish();
  const field=q('[data-co-'+(time?'time':'potion')+'="'+id+'"]');
  field?.focus({preventScroll:true});
  if(inlineTiming(ui))field?.scrollIntoView?.({block:'nearest',inline:'nearest'});
  return;
 }
 if(t.dataset.coFilter){
  ui.co[t.dataset.coFilter]=t.dataset.coFilter==='group'?+k:k;
  render();return;
 }
 if(t.dataset.camp!=null||t.dataset.blessing!=null){
  const camp=t.dataset.camp!=null,inGrid=t.closest?.('.bg-grid');
  if(camp)changeCamp(+t.dataset.camp,t.checked);
  else {assignBlessing(+t.dataset.blessing,k);buffIndex=-1}
  finish();
  root.querySelector(camp?'[data-camp="'+t.dataset.camp+'"]':(inGrid?'.bg-grid ':'')+'[data-blessing="'+t.dataset.blessing+'"]')?.focus({preventScroll:true});
  return;
 }
 if(t.dataset.pack){ui.confirmed=ui.confirmed.filter(v=>v!==t.dataset.pack);if(t.checked)ui.confirmed.push(t.dataset.pack);save();return}
 if(!f)return;
 if(f==='group'&&k!=='stay'){
 applyGroup(i,k==='move'?-1:+k);
 }else if(f==='kit'){setTier(plan,i,k);ui.confirmed=ui.confirmed.filter(x=>!x.startsWith(i+'-'))}
 else if(f==='mode')plan.mode=k;
 else if(f==='secure'||f==='samples')plan[f]=+k;
 else if(f==='action')focusEvent(+k,model(plan));
 else if(f==='target')edit({target:k});
 else if(f==='spell')ui.spell=+k;
 else if(f==='caster'){ui.who=ui.focus=+k;ui.spell=-1}
 else if(f==='potion'){
  const m=model(plan),e=m.events[ui.focus];
  if(!m.potionItems[i].includes(potionIDs[+k]))return;
  const message=editSequence(plan,m,i,'coPotion',e.id,potionIDs[+k]);
  if(message)ui.potionError={id:e.id,message};
  else ui.confirmed=ui.confirmed.filter(x=>!x.startsWith(i+'-'));
 }
 else if(f==='anchor'){
  const m=model(plan),e=m.events[ui.focus];
  if(e.kind==='pot'&&k==='pull')changeTime(e.t??0);
  else if(e.kind==='pot'&&doseRows(m,e.i).some(p=>p.id!==e.id&&p.anchor==='burn'))
   ui.potionError={id:e.id,message:'Only one potion can follow Execute.'};
  else edit({anchor:k,off:e.kind==='pot'||e.t==null||m.anchors[k]==null?0:Math.round(e.t-m.anchors[k])});
 }else if(f==='offset'){
  const m=model(plan),e=m.events[ui.focus],at=parseTime(k??t.valueAsNumber);
  const anchor=e.kind==='pot'||e.name==='Shield Wall'?0:m.anchors[e.anchor]??0;
  const min=(e.kind==='pot'?-600:-180)-anchor,max=600-anchor;
  if(at==null||at<min||at>max)return invalidTime(t,min,max);
  changeTime(anchor+at);
 }
 finish();
});
let mover=null,dropHit=null,swapping=null;
function highlightDrop(dst){
 if(dropHit===dst)return;
 dropHit?.classList.remove('drophit');dropHit=dst;
 dropHit?.classList.add('drophit');
}
function dropTarget(e){
 if(mover==null)return;
 const el=e.target.closest('.peep,.pg,.gp-member,.gp-empty');
 if(!el)return;
 const {group,member,act}=el.dataset;
 const target=group!=null?-1:Number(member??act?.split(':')[1]);
 const g=target===-1?+group:plan.groups[target];
 if(g===3-plan.groups[mover])return {el,target};
}
root.addEventListener('dragstart',e=>{
 const grip=e.target.closest('[data-swap-from]');
 if(grip?.dataset.swapFrom!=null){
  swapping=+grip.dataset.swapFrom;
  e.dataTransfer.setData('text/plain',model(plan).events[swapping].name);
  e.dataTransfer.effectAllowed='move';return;
 }
 const from=e.target.closest('.peep,[data-drag]');if(!from)return;
 mover=Number(from.dataset.drag??from.dataset.act.split(':')[1]);
 e.dataTransfer.setData('text/plain',P[mover].name);e.dataTransfer.effectAllowed='move';
});
root.addEventListener('dragover',e=>{
 if(swapping!=null){
  const dest=e.target.closest('[data-swap-to]');
  const valid=dest&&+dest.dataset.swapTo!==swapping;
  highlightDrop(valid?dest:null);
  if(valid)e.preventDefault();
  return;
 }
 if(mover==null)return;
 const dest=dropTarget(e);
 highlightDrop(dest?.el);
 if(dest)e.preventDefault();
});
root.addEventListener('dragend',()=>{mover=swapping=null;highlightDrop(null)});
root.addEventListener('drop',e=>{
 if(swapping!=null){
  const dest=e.target.closest('[data-swap-to]'),from=swapping;
  swapping=null;highlightDrop(null);
  if(dest){e.preventDefault();swapPotions(from,+dest.dataset.swapTo)}
  return;
 }
 const dest=dropTarget(e),i=mover;
 mover=null;highlightDrop(null);
 if(!dest)return;
 e.preventDefault();
 if(ui.overlay==='support'||dest.el.dataset.member!=null||dest.el.dataset.group!=null){previewGroup(i,dest.target);return}
 if(dest.target===-1&&!partyPreview(plan,i,-1))toast='Group full · Drop on a player to swap';
 else applyGroup(i,dest.target);
 finish();
});
function periodMarker(target){
 const id=target.closest?.('.ft-period')?.dataset.period;
 return id!=null?q('[data-act="marker:'+id+'"]'):null;
}
function inspectTrace(ev){
 const plot=ev.target.closest('.ft-chart .plot');
 if(!plot)return;
 const rect=plot.getBoundingClientRect(),m=model(plan),[a,b]=limits(m);
 const ratio=clamp((ev.clientX-rect.left)/rect.width,0,1);
 q('#cw-point').innerHTML=readout(m,Math.round(a+ratio*(b-a)));
 main.querySelectorAll('.trace .plot').forEach(node=>node.style.setProperty('--probe',ratio*100+'%'));
}
root.addEventListener('pointerdown',ev=>{
 draggedMarker=null;
 inspectTrace(ev);
 const marker=ev.target.closest('.mark')??periodMarker(ev.target);if(!marker||ev.button!==0)return;
 const rect=marker.parentElement.getBoundingClientRect();
 const m=model(plan),[l,h]=limits(m),id=+marker.dataset.act.split(':')[1];
 const bars=main.querySelectorAll('[data-period="'+id+'"]');
 drag={marker,bars,id,x:ev.clientX,y:ev.clientY,init:m.events[id].t,span:h-l,w:rect.width,l,h,active:false};
 const e=m.events[id];
 if(e.kind==='pot')drag.potion=e;
 (ev.target.closest('.ft-period')??marker).setPointerCapture(ev.pointerId);
});
root.addEventListener('pointermove',ev=>{
 if(handleSurvival(ev))return;
 if(!drag){inspectTrace(ev);return}
 const d=drag;
 if(!d.active){
  const dx=Math.abs(ev.clientX-d.x),dy=Math.abs(ev.clientY-d.y);
  if(ev.pointerType==='touch'&&dy>=4&&dy>dx){drag=null;return}
  if(dx<4)return;
 }
 d.active=true;d.t=clamp(Math.round(d.init+(ev.clientX-d.x)/d.w*d.span),d.l,d.h);
 const conflict=d.potion&&potionMoveError(model(plan),d.potion,d.t);
 const shown=conflict?d.init:d.t;
 d.marker.style.left=(shown-d.l)/d.span*100+'%';d.marker.style.zIndex=8;
 for(const bar of d.bars){
  bar.classList.add('ft-dragging');
  bar.style.left=d.marker.style.left;
  bar.style.width=Math.min(+bar.dataset.duration,d.h-shown)/d.span*100+'%';
 }
 const stamp=d.marker.querySelector('.ft-dose b');
 if(stamp)stamp.textContent=fmt(shown);
 if(d.potion){
  d.marker.classList?.toggle('ft-conflict',!!conflict);
  if(stamp&&conflict)stamp.textContent+=' !';
 }
 if(q('#cw-time'))q('#cw-time').textContent=fmt(d.t);
 if(q('#cw-point'))q('#cw-point').innerHTML=conflict?esc(conflict):readout(model(plan),d.t);
});
root.addEventListener('pointerout',ev=>{
 if(ev.target.closest('.ft-chart .plot')&&!ev.relatedTarget?.closest?.('.ft-chart .plot')&&q('#cw-point')){
  const m=model(plan),[a,b]=limits(m);
  q('#cw-point').innerHTML=readout(m,clamp(timelinePoint(m,ui)??0,a,b));
  main.querySelectorAll('.trace .plot').forEach(node=>node.style.removeProperty('--probe'));
 }
});
root.addEventListener('pointercancel',()=>{
 const d=drag;drag=null;
 if(d?.active)render();
});
root.addEventListener('pointerup',()=>{
 if(!drag)return;const d=drag;drag=null;
 if(d.active){draggedMarker=d.marker;focusEvent(d.id,model(plan));changeTime(d.t);finish('marker:'+d.id)}
});
root.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&mobileTimeline()&&q('.ft-dock')){
  e.preventDefault();ui.potionError=null;selectTrack('overview');render();return;
 }
 if(e.key==='Escape'&&e.target.closest('#ct-quick,.co-weapon')){e.preventDefault();closeQuick();return}
 const selector='.co-cell,.sl-track',cell=e.target.closest(selector);
 if(cell&&['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(e.key)){
  const td=cell.closest('td'),row=td.parentElement,table=cell.closest('table');
  const step=e.key==='ArrowRight'||e.key==='ArrowDown'?1:-1;
  let next;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight')next=row.cells[td.cellIndex+step]?.querySelector(selector);
  else for(let j=row.rowIndex+step;table.rows[j]&&!next;j+=step)next=table.rows[j].cells[td.cellIndex]?.querySelector(selector);
  e.preventDefault();next?.focus();return;
 }
 if(e.key==='Enter'&&e.target.matches?.('input[type=text]:is([data-field="offset"],[data-combat],[data-ct],[data-co-time],[data-rn])')){
  e.preventDefault();e.target.blur();return;
 }
 const node=e.target.closest('.mark');
 if(node&&['ArrowLeft','ArrowRight'].includes(e.key)){
 e.preventDefault();const id=+node.dataset.act.split(':')[1],m=model(plan);
 focusEvent(id,m);changeTime(m.events[id].t+(e.key==='ArrowLeft'?-1:1));finish('marker:'+id);
 }
});

// Only replace the complete set of joint samples and benchmarks together.
let results=[],catalog=null,busy=false,problem='',progress='',saved=true;
let individual=null;
let cached=null,baseline=null,completed=null,requested=null,generation=0;
const draftKey='chillhowl.studio.v1';
function model(p){
 const key=JSON.stringify(p);
 if(cached?.key===key&&cached.results===results)return cached.m;
 if(completed?.m.draftKey===key&&completed.results===results)return completed.m;
 const input=buildInput(p);
 const sim=studioPlan(input);
 const m=mapEvents(p,sim,studioForecast(sim,results));
 m.draftKey=key;
 m.jobs=studioJobs(sim);
 const pairs=tankJobs(sim);
 m.tankJobs=Object.fromEntries(pairs.map(({i,tank})=>[i,tank]));
 m.key=JSON.stringify([...m.jobs.map(j=>j.key),...pairs.map(p=>p.tank.key),...(pairs.length?[pairs[0].reference.key]:[])]);
 cached={key,results,m};
 return m;
}
function save(){
 try{
  localStorage.setItem(draftKey,JSON.stringify({plan,confirmed:ui.confirmed}));
  saved=true;
 }catch{saved=false}
}
function download(){
 const url=URL.createObjectURL(new Blob([JSON.stringify(cleanDraft(plan),null,2)],{type:'application/json'}));
 const a=document.createElement('a');
 a.download='chillhowl-studio.json';a.href=url;a.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function loadPlan(){
 const file=document.createElement('input');
 file.type='file';file.accept='.json,application/json';
 file.onchange=async()=>{
  try{
   const f=file.files[0];if(!f)return;
   if(f.size>128000)throw Error('Choose a Chillhowl Studio JSON plan.');
   const next=cleanDraft(JSON.parse(await f.text()));
   model(next);
   if(!confirm('Replace your current Studio draft with this plan?'))return;
   plan=next;resetSurvival();ui.confirmed=[];ui.overlay='';toast='Loaded '+esc(f.name);finish();
  }catch(e){toast='<span class="bad">'+esc(e.message)+'</span>';render()}
 };
 file.click();
}
// The editable encounter uses the last set of WoWSims means for timing
// previews. A full draft key also catches changes that share a worker key,
// like a different tank pickup, healing rule or defensive cooldown.
function matches(run,m){
 return run?.m.draftKey===m.draftKey&&run.local===activeHitSample();
}
function syncRunState(m){
 if(requested&&!matches(requested,m)){
  if(busy){
   ++generation;
   runner.cancel();
   busy=false;
  }
  problem='';requested=null;
 }
 ui.needsResim=!!problem||(completed?!matches(completed,m):!busy);
}
function renderBar(m){
 const pending=ui.needsResim&&!busy;
 const last=completed?.m??m;
 const stat=(k,v,c='')=>'<span class="fig '+c+'"><span class="tiny">'+k+'</span><b>'+v+'</b></span>';
 const metrics=stat('Raid DPS',completed?num(last.total):'—')+'<i class="sep"></i>'+
  stat(ui.view==='survival'?'DPS kill pace':'Kill pace',completed?fmt(last.raw.kill):'—')+'<i class="sep substat"></i>'+
  stat(m.assignments?'Last tank':'Final pickup',m.assignments?P[m.assignments.at(-1).i].name:fmt(m.swap),'extra')+'<i class="sep substat"></i>'+
  stat('Tank time',m.assignments?num(m.assignments.at(-1).end-m.assignments.at(-1).at)+'s':m.swap==null?'—':(m.kill-m.swap)+'s','substat');
 renderRegion('#cw-bar',(pending?btn('resim',metrics,'cw-metrics','title="Resim this draft"'):metrics+'<span class="grow"></span>')+
  '<div class="row">'+btn('strategy',icon('swap')+'<span class="hideMid">Tank plan</span>','btn','aria-label="Edit tank rotation"')+
  btn('raidSim',icon('play',14)+'Sim raid','btn gold',busy?'disabled':'')+'</div>');
 const tools='<div class="row"><label class="row">Iterations '+select('samples',[100,500,2000].map(n=>[n,num(n)]),plan.samples)+'</label>'+
  btn('compare','Compare runs '+icon('arrow',14),'link')+'</div>';
 const message=problem?esc(problem):'Changes pending';
 const detail=!results.length?'Draft estimates only':busy||pending?'Showing previous sim results':m.jobs.length+' attackers · '+
  (m.raidReference?(ui.overlay==='replay'?'Shared raid':btn('fightLog','Shared raid · Fight log','link jr-open')):'Individual estimates')+' · '+recent.length+' logged kills';
 const status=pending?
  btn('resim','<span id="cw-progress">'+icon('loop',15)+(problem?'Retry sim':'Resim')+'</span><span>'+message+'</span><span class="cw-prior">'+detail+'</span>'+icon('arrow',14),'cw-resim'):
  '<div class="row wrap"><div id="cw-progress">'+(busy?'<span class="ice">'+esc(progress)+'</span>':'<span class="success">'+icon('check',15)+' WoWSims Forever</span>')+'</div><span class="muted">'+detail+'</span></div>';
 renderRegion('#cw-status','<div class="apart wrap">'+status+tools+'</div>'+(m.note?'<div class="glow">'+esc(m.note)+'</div>':''));
}
const runner=createRunner({
 catalog(items){catalog=items},
 progress(done,total,slot,role){
  progress=(role==='raid'?'Shared raid · '+P[slot].name+' tanking':'Running '+P[slot].name+(role==='tank'?' · Tank set':role==='dps'?' · DPS set':''))+' · '+(done+1)+' of '+total;
  q('#cw-progress').textContent=progress;
 }
});
// Called once at boot and after an explicit click. An unscoped refresh
// reuses unchanged jobs and keeps the current editor open.
async function run(scope){
 if(busy)return;
 if(ui.overlay==='replay'){replay.stop();ui.overlay='compare'}
 const token=++generation;
 requested={m:model(plan),local:activeHitSample()};
 busy=true;problem='';progress=scope>=0&&scope!=null&&scope<6?'Simulating '+P[scope].name+' individually…':'Starting WoWSims…';
 const before={view:ui.view,who:ui.who,overlay:ui.overlay,tab:ui.tab,focus:ui.focus,track:ui.track};
 render(true);
 try{
  if(plan.combat&&scope!=null&&scope>=0&&scope<6){
   const role=activeRole(scope),draft=requested.m;
   const job=role==='tank'?draft.tankJobs[scope]:draft.jobs.find(j=>j.slot===scope);
   const result=await runner.player(job);
   if(token!==generation||!matches(requested,model(plan)))return;
   individual={draft:draft.draftKey,slot:scope,role,result};
  }else{
   const current=await runner.run(studioPlan(buildInput(plan)),scope,{shared:true});
   if(token!==generation||!matches(requested,model(plan)))return;
   const previous=results;
   results=current;
   let m;
   try{m=model(plan)}catch(error){results=previous;throw error}
   individual=null;
   completed={m,plan:structuredClone(plan),local:activeHitSample(),results};
   baseline??=withTotals(m);
  }
  if(scope!==null&&ui.view!=='survival'&&ui.overlay!=='consumes'&&ui.overlay!=='support'&&Object.entries(before).every(([k,v])=>v===ui[k])){
   if(ui.view==='armory'&&scope===ui.who&&!ui.overlay){
    ui.tab='result';pageHash('#player/'+P[ui.who].name.toLowerCase()+'/result');
   }else{ui.overlay='compare';ui.scope=scope}
  }
 }catch(e){
  if(token!==generation||e.name==='AbortError')return;
  problem=(e.slot!=null?P[e.slot].name+' · ':'')+e.message;
 }finally{
  if(token===generation){
   busy=false;render(true);
   if(shoppingScope!=null&&q('#cw-shopping')?.open)openShopping(shoppingScope,model(plan));
   if(scope!==null&&ui.overlay==='compare'&&main.getBoundingClientRect().top<0)main.scrollIntoView({block:'start'});
  }
 }
}
function rotationButton(i){
 return activeResult(i)?.rotation?.length?btn('rotation',icon('time')+'WoWSims cast timeline','link full'):'';
}
function rotationView(m){
 const i=ui.who,casts=activeResult(i)?.rotation??[];
 const abilities=Array.from(new Set(casts.map(c=>c.name))).sort();
 const chosen=abilities[ui.spell];
 const filtered=casts.filter(c=>!chosen||c.name===chosen);
 const segment=ui.segment;
 const visible=filtered.filter(c=>c.t>=segment*30&&c.t<(segment+1)*30);
 const precise=t=>{const cs=Math.round(t*100);return Math.floor(cs/6000)+':'+(cs%6000/100).toFixed(2).padStart(5,'0')};
 const secs=Array.from({length:8},(_,j)=>j);
 const intervals=secs.map(j=>toggle('segment:'+j,fmt(j*30),segment===j)).join('');
 const density=Array.from({length:120},(_,j)=>filtered.filter(c=>Math.floor(c.t/2)===j).length);
 const peak=Math.max(...density,1);
 const bars=density.map((hits,j)=>'<i style="height:'+(hits?Math.max(9,hits/peak*100):2)+'%;background:'+(Math.floor(j/15)===segment?'var(--gold)':'var(--dim)')+'"></i>').join('');
 return '<section class="panel solo compare"><div class="apart"><h2>WoWSims cast timeline</h2>'+close()+'</div>'+
 (plan.combat?.builds[i]?.tank?roleSwitch(i,ui.role):'')+'<div class="two"><div class="stack"><label>Player'+select('caster',m.jobs.map(j=>[j.slot,P[j.slot].name]),i)+'</label></div>'+
 '<div class="stack"><label>Ability'+select('spell',[[-1,'All abilities'],...abilities.map((name,j)=>[j,esc(name)])],chosen?ui.spell:-1)+'</label></div></div>'+
 '<div class="note">First WoWSims iteration · Stationary 4:00 fight. Shows named rotation spells only. Pre-pull casts, items, triggered effects and ticks are excluded. The mapped fight adds movement and handoffs separately.</div>'+
 '<div><div class="density" aria-hidden="true">'+bars+'</div><div class="segments choose">'+intervals+'</div></div>'+
 '<div class="apart wrap"><h3 style="color:'+col(i)+'">'+P[i].name+' · '+fmt(segment*30)+' – '+fmt(segment*30+30)+'</h3><span class="tiny">'+visible.length+' of '+filtered.length+' cast starts</span></div>'+
 '<div class="cast-table">'+(visible.map(c=>'<div class="row"><span class="ice">'+precise(c.t)+'</span>'+esc(c.name)+'</div>').join('')||'<span class="muted">No matching casts in these 30 seconds.</span>')+'</div>'+
 '<div>'+btn('close','Back to plan','btn')+'</div></section>';
}
function resimButton(i){
 return i===6?btn('handoff',icon('time')+'Review handoff','btn full'):
 btn('playerSim',icon('play',12)+'Resim '+P[i].name,'btn full',busy?'disabled':'');
}
function summary(i,m){
 if(i===6)return '<div class="note">Survival tracks Ronnie’s healing, absorbs, potion returns and missed casts. Healing uses Holy Priest logs. WoWSims supplies the attacking roster.</div>'+btn('view:survival','Inspect raid HP','link');
 const profile=m.raw.fit.profiles[i],r=activeResult(i),study=profile.study;
 const evidence=study?study.spec+' · '+study.n+' logged performances · ×'+profile.factor.toFixed(2)+' base adjustment':'No matching spec sample. Uses tank duty and encounter timing.';
 const support=(activeRole(i)==='tank'?m.tankJobs[i]:m.jobs.find(job=>job.slot===i)).s;
 const casts=Object.entries(support.timing).map(([id,times])=>{
  const name=({8956:'Oil',12450:'Flurry',13456:'Frost',13444:'Mana',13442:'Rage',250955:'Beast'})[id]??potions[potionIDs.indexOf(+id)]??('Item '+id);
  return name+' '+(r?.casts[id]??0).toFixed(1)+' / '+times.length;
 });
 return '<div class="stack"><div class="apart"><span class="tiny">Solo reference DPS</span><b>'+num(r?.dps??profile.sim)+(r?' ± '+Math.ceil(1.96*r.sd/Math.sqrt(r.n)):' · Saved')+'</b></div>'+
 (ui.needsResim?'<p class="tiny">Resim the raid to update shared effects and Chillhowl DPS.</p>':
  (m.raidReference?'<div class="apart"><span class="tiny">Shared raid DPS · before mapping</span><b>'+num(m.raidReference.dps[i])+'</b></div>'+btn('fightLog:'+i,'Inspect shared casts &amp; procs','link'):'')+
  '<div class="apart"><span class="tiny">Chillhowl DPS</span><b class="ice">'+num(m.rates[i])+'</b></div>')+
 (m.assignments&&r?'<div class="apart tiny"><span>'+ (activeRole(i)==='tank'?'Tank':'DPS')+' benchmark</span><b>'+num(r.tps)+' TPS · '+num(r.meleeDtps)+' melee DTPS</b></div>':'')+
 '<div class="tiny">'+evidence+'</div><details><summary>WoWSims inputs</summary><div class="tiny">'+
 esc(talentSummary(i,plan))+' · 240s · Level 63 Beast<br>Priest buffs · '+([support.raidBuffs.powerWordFortitude?'Fortitude':'',support.raidBuffs.prayerOfSpirit?'Prayer of Spirit':''].filter(Boolean).join(', ')||'None')+
 '<br>Party buffs · '+([support.partyBuffs.devotionAura?'Devotion Aura':'',support.partyBuffs.manaSpringTotem?'Mana Spring':''].filter(Boolean).join(', ')||'None')+
 '<br>Included · '+esc(support.included.join(', ')||'None')+'<br>Skipped · '+esc(support.skipped.join(', ')||'None')+
 (r&&!busy&&!problem&&casts.length?'<br>Mean casts / scheduled · '+casts.join(' · '):'')+
 '<br>± shows approximate 95% error of the stationary mean. Pull variance and log uncertainty are additional.</div></details></div>';
}
function breakdown(i,m){
 if(i===6)return list(first(m,i).filter(e=>e.kind==='heal'));
 const r=activeResult(i);
 if(!r)return '<div class="tiny">Ability totals appear after a completed WoWSims run.</div>';
 return '<div><div class="mini">Ability damage</div><div class="tiny">Solo reference · '+r.n+' iterations</div>'+
 '<div class="diff tiny"><span>Ability</span><span>Casts</span><span>DPS</span></div>'+
 r.actions.map(a=>'<div class="diff"><span>'+esc(a.name)+'</span><span>'+a.casts.toFixed(1)+'</span><b>'+a.dps.toFixed(1)+'</b></div>').join('')+'</div>';
}
function compare(m){
 const timing=(m)=>{
  const shield=m.events[6],wall=secondsOfWall(m);
  const lead=m.swap!=null&&shield.t!=null&&['Bongclam','Incoming tank'].includes(shield.target)?m.swap-shield.t:null;
  return [num(m.total),fmt(m.raw.kill),fmt(m.twenty),fmt(m.swap),fmt(m.burn),
   wall==null?'—':wall+' / 12s',estimate(m,1,m.events[1].t),lead==null?'—':lead===0?'On pickup':Math.abs(lead)+'s '+(lead>0?'early':'late')];
 };
 const current=timing(m),base=baseline&&timing(baseline);
 const names=['Raid DPS','Kill time','20% HP','Final pickup','Execute call','Wall in melee','Stacks at Wall','Shield on Bongclam'];
 if(m.assignments){
  names[3]='Bongclam pickup';
  const order=clock=>clock?.assignments?.map(a=>P[a.i].name+' '+fmt(a.at)).join(' → ')??'—';
  names.push('Tank order','Tank wipes');
  current.push(order(m),!busy&&!ui.needsResim&&m.threatReady?combatSummary(m,results,plan).losses+' / 100':'—');
  if(base)base.push(order(baseline),baseline.combatTotals?baseline.combatTotals.losses+' / 100':'—');
 }
 const row=(a,b,c)=>'<div class="diff"><span>'+a+'</span><span>'+b+'</span><b>'+c+'</b></div>';
 const joint=m.raidReference&&!m.raidReference.missingTanks.length;
 let s='<section class="panel solo compare"><div class="apart"><h2>Run comparison</h2>'+close()+'</div>'+
 (joint&&!busy&&!ui.needsResim?'<div class="jr-callout"><div><b>Shared raid · '+num(m.raidReference.total)+' DPS</b><p class="tiny">Before fight mapping · '+plan.samples+' pulls per tank setup</p></div>'+btn('fightLog',icon('play',14)+'Replay fight log','btn gold')+'</div>':'')+
 '<div class="two"><div>'+
 row('Encounter','Baseline',ui.needsResim?'Draft':'Current')+names.map((name,j)=>row(name,base?.[j]??'—','<span class="'+(base&&base[j]!==current[j]?'ice':'')+'">'+current[j]+'</span>')).join('')+
 '<p class="tiny explanation">The first complete run in this tab sets the baseline. Wall counts Theythem’s melee seconds under Shield Wall. Stacks follow the sampled Bitter Cold applications. Shield time is relative to Bongclam’s pickup.</p></div><div>'+
 row('Player',joint?'Shared DPS':m.assignments?'DPS set':'WoWSims','Chillhowl')+m.jobs.map(({slot:i})=>{
 const delta=baseline?Math.round(m.rates[i])-Math.round(baseline.rates[i]):0;
 return row(btn('result:'+i,P[i].name,'link','style="color:'+col(i)+'"'),num(joint?m.raidReference.dps[i]:m.raw.fit.profiles[i].sim),num(m.rates[i])+
 (delta?' <small class="'+(delta>0?'success':'bad')+'">'+(delta>0?'+':'')+delta+'</small>':''));
 }).join('')+'<p class="tiny explanation">DPS changes are relative to baseline. Select a player for their individual benchmark.</p></div></div>';
 if(m.assignments)s+=tankStats(m,true);
 s+='<div class="note">'+(joint?'WoWSims runs the six attackers together for 240s per tank setup. Battle Shout, Sunder Armor and Gift of Arthas come from casts and procs. Totems, prayers and paladin support use configured buffs. Tank swaps switch the whole raid’s measured rates, weighted by time on each tank. Proc state does not carry across setups.':'This estimate uses individual WoWSims references.')+' The forecast combines these means with '+recent.length+' logged kills and '+observations().length+' player performances, accounting for Squalls, tank swaps and Execute. '+(m.assignments?'Threat checks report the lead at the selected delay.':'Threat is a planned delay.')+' See Survival for tank HP, healing, mitigation and modeled wipes.</div>';
 return s+'<div class="apart wrap"><div class="row wrap tiny"><a href="https://www.wowsims.com/forever/" target="_blank" rel="noreferrer">WoWSims '+esc(version)+'</a><a href="https://github.com/wowsims/forever" target="_blank" rel="noreferrer">Source</a><a href="./wow/licenses.txt">Licenses</a></div>'+
 btn('pin',icon('check')+'Set current as baseline','btn',busy||ui.needsResim||!results.length?'disabled':'')+'</div></section>';
}
function gearEvent(ev){
 const i=ui.who,gear={...gearContext(plan,i,activeRole(i)),armory:isProfile()};
 return handleGear(ev.target,ev.type,i,gear,catalog,()=>{
  if(gear.tankSet)plan.combat.builds[i].gear=gear.gear[i];
  ui.confirmed=ui.confirmed.filter(x=>!x.startsWith(ui.who+'-'));finish();
 });
}
root.addEventListener('input',ev=>{
 if(ev.target.dataset?.replay==='seek'){replay.change('seek',ev.target.value);return}
 if(ev.target.validity?.customError)ev.target.setCustomValidity('');
 if(ev.target.id==='pi-at'){previewDose();return}
 if(isProfile()&&ui.who===6&&healerAction(ev.target,ev.type,plan,finish))return;
 if(ev.target.dataset?.coSearch!=null){
  ui.co.search=ev.target.value;
  const body=q('#co-body');
  if(body)body.innerHTML=consumeBody(plan,model(plan),ui,fmt);
  comparisons.start(plan,model(plan),ui);
  return;
 }
 handleSurvival(ev)||gearEvent(ev);
});
try{
 const stored=JSON.parse(localStorage.getItem(draftKey));
 if(stored){
  const restored=cleanDraft(stored.plan);
  model(restored);plan=restored;
  if(Array.isArray(stored.confirmed))ui.confirmed=stored.confirmed.filter(k=>typeof k==='string'&&/^[0-6]-[0-5]$/.test(k));
 }
}catch{toast='Could not load the saved draft. Using the original roster.'}
const route=globalThis.location?.hash??'';
if(route==='#supplies'||route==='#timing')goSheet(route==='#supplies'?'static':'timing');
else if(ui.overlay==='consumes')ui.sheet='all';
else if(route.startsWith('#player/')){
 const [,name,tab]=route.split('/');
 const i=P.findIndex(p=>p.name.toLowerCase()===name.toLowerCase());
 if(i>=0)showProfile(i,tab);
}
viewSize=root.clientWidth;
new ResizeObserver(()=>{
 if(viewSize!==root.clientWidth){viewSize=root.clientWidth;if(ui.view==='timeline'&&!ui.overlay)render()}
}).observe(root);
save();run(null);
