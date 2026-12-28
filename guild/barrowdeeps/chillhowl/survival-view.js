import {coldNotes} from './cold-view.js?v=32';
import {stacksAt} from './bitter-cold.js?v=20';
import {damageBasis,damageFactor,roleHp} from './combat-damage.js?v=19';
import {hpPath,hpAtTime} from './health-view.js';
import {manaSummary,manaChart,manaAt,healingControls,healerLedger,editRonnie,healingNotes,chooseCast,recoveryDetail} from './ronnie-view.js?v=32';
import {P, hpAt} from './studio-events.js?v=32';
import {sample} from './survival-data.js';
import {readSurvivalLog} from './survival-log.js';
import {raidSlots,tankSlots, trials, settings, defaults, defaultCasts, holdPlan, raidHealth,
 evaluate, buildRoll, applyPlan, sourceLabel} from './survival.js?v=32';

const fmt=t=>t==null?'—':(t<0?'−':'')+Math.floor(Math.abs(t)/60)+':'+String(Math.floor(Math.abs(t)%60)).padStart(2,'0');
const precise=t=>fmt(t)+'.'+Math.floor((Math.abs(t)%1)*10+1e-7)%10;
const amount=n=>Math.round(n).toLocaleString('en-US');
const sign=n=>n>0?'+'+n:String(n);
const tick=(act,text,extra='')=>'<button type="button" data-sv="'+act+'" '+extra+'>'+text+'</button>';
const control=(act,text,disabled=false)=>tick(act,text,'class="btn" '+(disabled?'disabled':''));
const link=(act,text)=>tick(act,text,'class="link"');
const color=i=>i===0?'var(--ice)':'var(--'+P[i].color+')';
const nickname=i=>P[i].name;
const bounded=(v,a,b)=>Math.max(a,Math.min(b,v));
const initial=()=>({healing:globalThis.location?.hash==='#healing',rn:{tab:'rotation',key:''},pinLabel:'',number:1,onlyTanks:false,aggregate:false,filter:-1,focus:null,zoom:'all',pinned:{...defaultCasts},local:null,message:'',open:false});
let state=initial(),cache;
export const activeHitSample=()=>state.local;
export function resetSurvival(){state=initial();cache=null}
export function openHealing(enabled,key){
 state.healing=enabled;
 if(enabled&&key){
  chooseCast(state,key);
  state.zoom='all';state.focus=null;
 }
}
export function openHealth(i=-1){
 state.healing=false;state.filter=i;state.zoom='all';state.onlyTanks=false;state.focus=null;
 syncHash();
}
export function syncHash(){
 try{globalThis.history?.replaceState(null,'',location.pathname+location.search+(state.healing?'#healing':'#survival'))}catch{}
}
function run(m,results,plan,local=state.local){
 const opts=plan.survival??defaults,hp=raidHealth(results);
 const key=JSON.stringify([state.number,hp,opts,state.pinned]);
 if(cache?.m===m&&key===cache.key&&cache.local===local)return cache.data;
 const data=evaluate(m,hp,opts,state.pinned,state.number,local);
 cache={m,key,data,local};return data;
}
// Share the exact replay (including the selected local sample) across
// Timeline, Raid and Survival. A new model invalidates this by identity.
export {run as combatSummary};
export function survivalSnapshot(m,results,plan){
 const single=applyPlan(m,buildRoll(m,state.number,plan.survival??defaults,state.local),raidHealth(results),plan.survival??defaults);
 return single.wipe?'Wipe at '+precise(single.wipe.t)+' · '+nickname(single.wipe.i):
  'Roll '+state.number+' · '+(m.raw.kill==null?'Alive at 10:00':'Tanks survive');
}
function outcome(trace,m){
 return trace.wipe?'Wipe at '+precise(trace.wipe.t):m.raw.kill==null?'Alive at 10:00':'Survived to '+fmt(m.kill);
}
function minimum(p,a,b){
 let low=hpAtTime(p,a);
 for(const [t,h] of p.points)if(t>=a&&t<=b)low=Math.min(low,h);
 return low;
}
function bounds(m,trace){
 const end=m.raw.kill??600,swap=m.swap??m.assignments?.at(-1)?.at??end;
 const start=Math.min(0,trace.mana.records[0]?.t??0);
 if(state.zoom.startsWith('storm')){
  const w=m.tanks.windows[+state.zoom.slice(5)];
  if(w&&w.at<end)return [Math.max(0,w.at-8),Math.min(end,w.end+8)];
 }
 if(state.zoom==='oom'&&trace.mana.oom)return [Math.max(start,Math.floor(trace.mana.oom.t)-18),Math.min(end,Math.ceil(trace.mana.oom.t)+18)];
 if(state.zoom==='end')return [Math.max(0,swap-38),Math.min(end,swap+32)];
 if(state.zoom==='wipe'&&trace.wipe)return [Math.max(0,Math.floor(trace.stop)-22),Math.min(end,Math.ceil(trace.stop)+6)];
 return [start,end];
}
function readout(m,r,t){
 if(t<0)return '<b class="glow">'+precise(t)+'</b> · Pre-pull';
 const who=nickname(m.tanks.tankAt(t)),out=m.tanks.windows.some(w=>t>=w.at&&t<w.end);
 const cold=t<=r.stop&&r.stacks?tankSlots.filter(i=>!r.players[i].death||t<r.players[i].death.t)
  .map(i=>nickname(i)+' '+stacksAt(r.stacks[i],t)).join(' · '):'';
 return '<b class="glow">'+precise(t)+'</b> · '+(t>r.stop?'Replay ended':(out?'Squall':who+' tanking')+' · Boss '+hpAt(t,m).toFixed(1)+'%')+
  (cold?'<br><b>Bitter Cold</b> · '+cold:'');
}
function maxAt(p,t){
 return p.maxima?.findLast(([at])=>at<=t)?.[1]??p.maxima?.[0]?.[1]??p.max;
}
function hpBadge(r,i,t){
 if(t>r.stop)return '—';
 const p=r.players[i];
 if(p.death&&t>=p.death.t)return '<span class="bad">Dead · '+fmt(p.death.t)+'</span>';
 return amount(hpAtTime(p,t))+' <small>/ '+amount(maxAt(p,t))+'</small>';
}
function focusTime(m,r){
 const [a,b]=bounds(m,r);
 const visible=t=>t!=null&&t>=a&&t<=b;
 if(visible(state.focus))return state.focus;
 if(state.zoom.startsWith('storm'))return m.tanks.windows[+state.zoom.slice(5)]?.at??a;
 if(state.healing&&state.zoom==='all'&&state.rn.key){
  const chosen=r.mana.records.find(e=>e.key===state.rn.key);
  if(visible(chosen?.t))return chosen.t;
 }
 if((state.healing&&state.zoom==='all'||state.zoom==='oom')&&visible(r.mana.oom?.t))return r.mana.oom.t;
 if(visible(r.wipe?.t))return r.stop;
 const pickup=m.swap??m.assignments?.[1]?.at;
 return visible(pickup)?pickup:bounded(r.stop,a,b);
}
function charts(m,data){
 const r=data.selected,ref=data.reference;
 const [a,b]=bounds(m,r),span=b-a,pct=t=>bounded((t-a)/span*100,0,100);
 const visible=t=>t!=null&&t>=a&&t<=b;
 const focus=focusTime(m,r);
 const band=(from,to,c,css='')=>from==null||to<=from||to<=a||from>=b?'':'<i class="sv-band '+css+'" style="left:'+pct(from)+'%;width:'+(pct(to)-pct(from))+'%;background:'+c+'"></i>';
 const marks=Array.from({length:5},(_,j)=>j===4?b:a+Math.round(span*j/4));
 const lines=marks.map(t=>'<i class="gridline" style="left:'+pct(t)+'%"></i>').join('');
 const storms=m.tanks.windows.map(w=>band(w.at,w.end,'var(--ice)')).join('');
 const marker=(t,name,c)=>!visible(t)?'':'<i class="sv-line" style="left:'+pct(t)+'%;color:'+c+'">'+(name?'<span>'+name+'</span>':'')+'</i>';
 const pickups=m.assignments?m.assignments.slice(1).map(s=>s.at):[m.swap];
 const edges=pickups.map(t=>marker(t,'','var(--ok)')).join('')+marker(r.wipe?.t,'','var(--bad)');
 const path=(p,until,refLine,max)=>hpPath(max===p.max?p:{...p,max},until,a,b,refLine);
 const stormButtons=m.squalls.map((at,j)=>['storm'+j,'S'+(j+1)]);
 let s='<div class="sv-board" style="--pointer:'+pct(focus)+'%"><div class="apart wrap head"><h2>Raid health</h2><button class="link" type="button" data-act="seq:plans">Potion plans →</button><div class="choose">'+
 tick('scope:all','All 7','aria-pressed="'+!state.onlyTanks+'"')+tick('scope:tanks','Tank health','aria-pressed="'+state.onlyTanks+'"')+'</div>'+
 '<div class="choose wrap rh-zoom">'+
 [['all','Fight'],...stormButtons,...(pickups.length?[['end','Handoff']]:[]),...(r.mana.oom?[['oom','OOM']]:[]),...(r.wipe?[['wipe','Wipe']]:[])].map(([key,title])=>tick('zoom:'+key,title,'aria-pressed="'+(key===state.zoom)+'"')).join('')+'</div></div>'+
 '<div class="sv-row sv-axis"><span class="tiny">Elapsed</span><div class="sv-plot">'+marks.map((t,j)=>'<span class="sv-label" style="left:'+pct(t)+'%;transform:translateX(-'+j*25+'%)">'+fmt(t)+'</span>').join('')+'</div></div>';
 s+=manaChart(data,a,b,focus,lines,storms,edges);
 for(const i of state.onlyTanks?tankSlots:raidSlots){
  const p=r.players[i],base=ref.players[i],has=a<=r.stop;
  const wall=m.assignments?r.log.find(e=>e.kind==='wall'&&e.i===i)?.t:i===0?m.events[0].t:i===1?r.wall:null;
  const peak=Math.max(p.peak??p.max,base.peak??base.max);
  const shieldEvents=r.log.filter(e=>e.i===i&&e.kind==='shield');
  const active=m.tanks.segments.filter(x=>x.i===i).map(seg=>band(seg.a,Math.min(seg.b,r.stop),'currentColor','duty')).join('');
  const shields=shieldEvents.map(e=>marker(e.t,'','var(--violet)')).join('');
  const low=has?minimum(p,a,b):null;
  const dots=p.squalls.filter(w=>visible(w.at)).map(w=>'<i class="rh-dot" style="left:'+pct(w.at)+'%;top:'+(100-w.entry/peak*100)+'%" title="'+nickname(i)+' · '+fmt(w.at)+' · '+amount(w.entry)+' HP before Squall"></i>').join('');
  const death=p.death;
  const doses=r.log.filter(e=>e.i===i&&['frost','potion','recovery'].includes(e.kind)&&visible(e.t)).map(e=>{
   const recovery=e.kind==='recovery';
   const hint=(e.auto?'Auto · ':'')+e.name+' · '+fmt(e.t)+(recovery?' · '+recoveryDetail(e):'');
   return '<i class="rh-dose" title="'+hint+'" style="left:'+pct(e.t)+'%'+(recovery?';bottom:14px;color:var(--ok)':'')+'">'+(recovery?'✚':'◆')+'</i>';
  }).join('');
  const refLow=ref.stop>=a?minimum(base,a,b):null;
  s+='<div class="sv-row rh-row'+(state.filter===i?' rh-selected':'')+'" style="color:'+color(i)+'"><div class="sv-name">'+
   tick('filter:'+i,nickname(i),'class="rh-name" aria-pressed="'+(state.filter===i)+'" title="Filter combat events by '+nickname(i)+'"')+'<span data-sv-hp="'+i+'">'+hpBadge(r,i,focus)+'</span>'+
   '<small>Low '+(low==null?'—':amount(low))+' <span class="sv-base">/ '+(refLow==null?'—':amount(refLow))+'</span></small></div>'+
   '<div class="sv-plot" data-sv-trace="'+i+'">'+lines+storms+active+edges+shields+
   band(wall,Math.min(wall+12,r.stop),'var(--gold)','sv-wall')+
   '<svg class="sv-hp" viewBox="0 0 1000 100" preserveAspectRatio="none" role="img" aria-label="'+nickname(i)+' HP, low '+(low??'unavailable')+', reference low '+(refLow??'unavailable')+'">'+path(base,ref.stop,true,peak)+path(p,r.stop,false,peak)+'</svg>'+
   '<div class="rh-dots">'+dots+'</div>'+doses+
   (death&&visible(death.t)?'<b class="sv-death" style="left:'+pct(death.t)+'%" title="'+death.name+' · '+precise(death.t)+'">×</b>':'')+
   '<i class="sv-probe"></i></div></div>';
 }
 return s+'<div class="sv-scale"><div id="sv-readout" class="tiny">'+readout(m,r,focus)+'</div>'+
 '<input type="range" data-scrub aria-label="Inspect fight time" min="'+a+'" max="'+b+'" step="0.1" value="'+focus+'"></div>'+
 '<div class="sv-key tiny"><span>━ Current HP / mana</span><span class="sv-base">┄ Reference HP / mana</span><span class="success">◆ Mana pot</span><span class="glow">R Rune</span><span class="bad">✕ OOM</span><span>▁ Tank duty</span><span class="ice">▧ Squall</span><span>● Entry HP</span><span class="ice">◆ Frost / healing pot</span>'+
 (r.log.some(e=>e.kind==='recovery')?'<span class="success">✚ Healthstone / tuber</span>':'')+
 '<span class="glow">▬ Wall</span><span class="sv-violet">┃ Shield</span><span class="success">┃ Pickup</span><span class="bad">┃ Wipe</span></div></div>';
}
function healthTable(m,data){
 const r=data.selected,all=state.aggregate;
 const cells=m.squalls.map((at,j)=>'<th scope="col">'+tick('zoom:storm'+j,'S'+(j+1)+' · '+fmt(at),'class="link" title="Zoom to Squall '+(j+1)+'"')+'</th>').join('');
 const slots=state.onlyTanks?tankSlots:raidSlots;
 const hasRecovery=i=>m.recoveryHeals?.[i]?.length||m.autoRecoveryHeals?.[i];
 const recovery=!all&&slots.some(hasRecovery);
 const taken=m.assignments?'<th scope="col">'+(all?'Mean taken':'Taken')+'</th>':'';
 const cols=all?'<th scope="col">Deaths</th>':'<th scope="col">Ronnie</th><th scope="col">VE</th><th scope="col">PW:S</th><th scope="col">Stoneshield</th>'+
  (recovery?'<th scope="col">Recovery</th>':'');
 const body=slots.map(i=>{
  const p=r.players[i],sample=data.health[i];
  const row=m.squalls.map((at,j)=>{
   const w=all?sample.windows[j]:p.squalls[j];
   if(w?.entry==null)return '<td class="muted">'+(!all&&p.death?.t<at?'Dead':'—')+'</td>';
   // Checkpoints precede swaps and hits at the same timestamp.
   const cap=all&&m.assignments?roleHp(m,i,m.tanks.tankAt(at-.0001)===i,p.dpsHp):maxAt(p,at-.0001);
   const percent=bounded(Math.round(w.entry/cap*100),0,100);
   const title=all?'10th percentile '+amount(w.p10)+' HP · '+w.reached+' alive on entry · '+w.failures+' deaths':
    'Exit '+amount(w.exit)+' HP · Ronnie +'+amount(w.ronnie)+' · VE +'+amount(w.ve)+' · Frost absorbed '+amount(w.frost)+
    (w.recovery!=null?' · Recovery +'+amount(w.recovery):'');
   return '<td title="'+title+'"><div class="rh-cell '+(percent<=35?'bad':percent<=70?'glow':'')+'" style="--hp:'+percent+'%">'+
    '<b>'+amount(w.entry)+'</b><small>'+(all?w.reached+' alive':w.death?'Died':'↓ '+amount(w.low))+'</small></div></td>';
  }).join('');
  const support=all?'<td class="'+(sample.failures?'bad':'')+'">'+sample.failures+' / 100</td>':
   '<td>'+amount(p.ronnie)+'</td><td>'+amount(p.ve)+'</td><td>'+amount(p.shieldSaved)+'</td><td>'+(p.armorUnknown?'Unknown':amount(p.armorSaved))+'</td>';
  const restored=p.recovery+p.recoveryWasted?amount(p.recovery)+' HP<small>'+amount(p.recoveryWasted)+' overheal</small>':
   hasRecovery(i)?'Unused':'—';
  const caps=all&&m.assignments?m.assignments.map(s=>roleHp(m,i,s.i===i,p.dpsHp)):p.maxima?.map(x=>x[1]);
  const cap=caps?[...new Set(caps.map(amount))].join(' / '):amount(p.max);
  const received=taken?'<td>'+amount(all?data.taken[i]:p.taken)+'</td>':'';
  return '<tr><th scope="row" style="color:'+color(i)+'">'+nickname(i)+'<small>G'+m.groups[i]+' · '+cap+'</small></th>'+row+received+support+(recovery?'<td>'+restored+'</td>':'')+'</tr>';
 }).join('');
 return '<section class="rh-summary"><div class="apart wrap"><h3>HP entering Squall</h3><div class="choose">'+
  tick('summary:roll','Roll '+data.number,'aria-pressed="'+!all+'"')+tick('summary:median','100 pulls','aria-pressed="'+all+'"')+'</div></div>'+
  '<div class="tiny">'+(all?'Median HP among players alive at entry. Deaths count pulls with a death during any Squall.':
  'Entry HP and ↓ lowest HP during each Squall. Healing totals cover the whole roll. PW:S shows damage absorbed. Stoneshield shows estimated melee damage prevented before Wall and shields.'+
  (recovery?' Recovery shows HP restored by Healthstones and tubers.':''))+'</div>'+
  '<div class="rh-scroll" tabindex="0" aria-label="Health at each Squall"><table><thead><tr><th scope="col">Player</th>'+cells+taken+cols+'</tr></thead><tbody>'+body+'</tbody></table></div>'+
  (taken?'<div class="tiny">Taken counts damage to HP after mitigation and absorbs through death, wipe or fight end. It includes rune costs and excludes overkill and changes in gear HP. Multiple HP caps follow the gear changes.</div>':'')+
  '<div class="tiny">Tabbi’s Vampiric Embrace (VE) heals Group '+m.groups[5]+'. Ronnie follows the tank by default. Assign raid heals in '+link('panel:healing','Ronnie · Mana')+'. A dash means the replay ended before entry.</div></section>';
}
function overview(m,data){
 const {losses,baselineLosses,selected:r,reference:ref,outcomes}=data;
 const saved=outcomes.filter(x=>!x.wipe&&x.baseline).length;
 const lost=outcomes.filter(x=>x.wipe&&!x.baseline).length;
 const changed=saved+lost;
 const delta=losses-baselineLosses;
 const death=r.wipe;
 return '<div class="sv-overview"><div><div class="tiny">Modeled wipes · '+trials+' matched rolls</div><div class="sv-number">'+losses+' <small>/ '+trials+'</small> <span class="'+(delta>0?'bad':delta<0?'success':'muted')+'">'+(delta?sign(delta):'0')+' vs reference</span></div>'+
 (changed?'<div class="tiny">'+saved+' wipes avoided · '+lost+' new</div>':'')+'</div>'+
 '<div><div class="tiny">Roll '+state.number+' · Current plan</div><div class="sv-outcome '+(death?'bad':'success')+'">'+outcome(r,m)+'</div><div class="tiny">'+(death?nickname(death.i)+' · '+death.name+' · '+amount(death.overkill)+' overkill<br>':'')+'Reference · '+outcome(ref,m)+'</div></div>'+
 '<div class="sv-pager"><div class="row">'+tick('prev','‹','class="btn" aria-label="Previous roll"')+'<b>Roll '+state.number+'</b>'+tick('next','›','class="btn" aria-label="Next roll"')+'</div>'+
 '<div class="row wrap">'+(losses?link('wipe','Next wipe'):'')+(changed?link('change','Changed outcome ('+changed+')'):'')+'</div></div></div>';
}
function ledger(m,data){
 const r=data.selected,ref=data.reference;
 const center=focusTime(m,r);
 const rows=r.log.filter(e=>e.t<=r.stop&&(state.filter===-1?e.kind!=='ve':e.i===state.filter&&(e.kind!=='ve'||e.delta>0)));
 const idx=rows.findIndex(e=>e.t>=center);
 const at=bounded((idx<0?rows.length:idx)-4,0,Math.max(0,rows.length-9));
 const show=rows.slice(at,at+9);
 const header=r.wipe?'<div class="note warning">'+nickname(r.wipe.i)+' had '+amount(r.wipe.before)+' HP before '+r.wipe.name+' hit for '+amount(r.wipe.loss)+' at '+precise(r.stop)+'. Boss HP was '+hpAt(r.stop,m).toFixed(1)+'%.</div>':'';
 return '<div class="sv-ledger">'+header+'<div class="apart wrap"><h3>Combat events</h3><span class="tiny">Reference · '+outcome(ref,m)+'</span></div>'+
 '<div class="rh-players">'+[-1,...raidSlots].map(i=>tick('filter:'+i,i===-1?'All players':nickname(i),'aria-pressed="'+(i===state.filter)+'"')).join('')+'</div>'+
 '<div class="sv-events"><div class="tiny"><span>Time</span><span>Player</span><span>Event</span><span>Prevented</span><span>HP change</span><span>HP left</span></div>'+
 show.map(e=>'<div class="'+(e.after===0?'bad':'')+'"><span>'+precise(e.t)+'</span><span style="color:'+color(e.i)+'">'+nickname(e.i)+'</span><span>'+e.name+(e.kind==='hit'&&!e.raw?' · Avoided':'')+
 (e.cold?'<br><small>'+e.cold.stacks+' stacks · '+(e.cold.extra==null?'Imported':'+'+amount(e.cold.extra)+' before defenses')+'</small>':'')+
 (e.kind==='recovery'?'<br><small>'+(e.auto?'Auto · ':'')+recoveryDetail(e)+'</small>':'')+'</span><span>'+
 ([e.armorStop?'Stone '+amount(e.armorStop):'',e.wallStop?'Wall '+amount(e.wallStop):'',e.absorb?'PW:S '+amount(e.absorb):'',e.frostStop?'Pot '+amount(e.frostStop):''].filter(Boolean).join(' + ')||'—')+'</span><span class="'+(e.delta>0?'success':e.delta<0?'bad':'muted')+'">'+(e.delta?sign(e.delta):'—')+'</span><span>'+amount(e.after)+'</span></div>').join('')+'</div>'+
 '<div class="tiny">Scrub the HP curves to inspect nearby events. Select a player to include effective Vampiric Embrace ticks.</div></div>';
}
function dashboard(m,data){
 if(state.zoom==='end'&&m.assignments?.length===1||state.zoom==='wipe'&&!data.selected.wipe||state.zoom==='oom'&&!data.selected.mana.oom||state.zoom.startsWith('storm')&&!m.squalls[+state.zoom.slice(5)])state.zoom='all';
 return overview(m,data)+'<section class="panel">'+manaSummary(data)+charts(m,data)+healthTable(m,data)+ledger(m,data)+healerLedger(data,focusTime(m,data.selected),state.rn.byRank)+'</section>';
}
const rel=(off,anchor)=>off==null?'No window':off===0?'At '+anchor:Math.abs(off)+'s '+(off<0?'before ':'after ')+anchor;
const timingAnchor=id=>({0:'pull',1:'danger',6:'swap',16:'taunt'})[id];
const timingName=id=>id===0?'pull':id===1?'last melee':'pickup';
function slider(m,id){
 const wall=id===0||id===1,e=m.events[id],time=m.anchors[timingAnchor(id)];
 const off=time==null||e.t==null?null:e.t-time;
 const lo=id===0?Math.min(0,off??0):Math.min(-32,off??0),hi=id===0?Math.max(m.kill,off??0):Math.max(15,off??0);
 const target=e.target==='Incoming tank'?(id===16?'Theythem':'Bongclam'):e.target;
 const label=(wall?nickname(id):'Ronnie on '+target)+' · '+e.name;
 return '<div class="sv-slider"><div class="apart"><h3 style="color:'+(wall?'var(--gold)':'var(--violet)')+'">'+(wall?nickname(id):'Ronnie')+'</h3><b id="sv-clock-'+id+'">'+fmt(e.t)+'</b></div>'+
 '<div class="tiny">'+(wall?'Shield Wall · 12 seconds':'Power Word: Shield → '+target)+'</div>'+
 '<div class="row">'+tick('step:'+id+':-1','−','class="btn" aria-label="Move '+(m.assignments?label:e.name)+' one second earlier" '+(off==null?'disabled':''))+
 '<input type="range" aria-label="'+(m.assignments?label:e.name)+' offset" data-sv-offset="'+id+'" min="'+lo+'" max="'+hi+'" step="1" value="'+(off??0)+'" '+(off==null?'disabled':'')+'>'+
 tick('step:'+id+':1','+','class="btn" aria-label="Move '+(m.assignments?label:e.name)+' one second later" '+(off==null?'disabled':''))+'</div>'+
 '<div class="tiny" id="sv-when-'+id+'">'+rel(off,timingName(id))+'</div></div>';
}
function effect(m,data){
 if(data.pending)return '<div class="tiny">Resim to update damage prevented.</div>';
 const {selected:r,reference:b}=data;
 const row=(label,now,was)=>'<div class="apart"><span>'+label+'</span><b>'+amount(now)+' <small>/ '+amount(was)+'</small></b></div>';
 if(m.assignments){
  const walls=[0,1].filter(i=>m.events[i].t!=null).map(i=>row(nickname(i)+'’s Wall',r.players[i].wallSaved,b.players[i].wallSaved)).join('');
  const absorbed=x=>raidSlots.reduce((n,i)=>n+x.players[i].shieldSaved,0);
  return '<div class="tiny">Damage prevented · Current / reference</div>'+walls+
   row('Ronnie’s shields',absorbed(r),absorbed(b))+
   r.alerts.map(x=>'<div class="tiny bad">'+fmt(x.t)+' · '+x.reason+'</div>').join('');
 }
 const one=r.firstBongHit;
 const before=m.swap==null?null:m.swap-.001;
 const hp=(x,i,t)=>t==null||t>x.stop?'—':amount(hpAtTime(x.players[i],t));
 const first=x=>x.firstBongHit?amount(x.firstBongHit.left):'—';
 return '<div class="tiny">Damage prevented · Current / reference</div>'+
 row('Theythem’s Wall',r.players[1].wallSaved,b.players[1].wallSaved)+row('Ronnie’s final shield',r.ronnieSaved,b.ronnieSaved)+
 '<hr><div class="apart"><span>Theythem HP at swap</span><b>'+hp(r,1,before)+' <small>/ '+hp(b,1,before)+'</small></b></div>'+
 '<div class="apart"><span>Bongclam first hit</span><b>'+first(r)+' <small>/ '+first(b)+'</small></b></div>'+
 '<div class="tiny">'+(one?'Bongclam took '+amount(one.left)+' from '+one.name+' at '+precise(one.t)+'. PW:S absorbed '+amount(one.absorb)+' on that hit.':r.wipe?'The pull ended before Bongclam’s first hit.':'No landed hit on Bongclam after pickup.')+'</div>'+
 r.alerts.map(x=>'<div class="tiny bad">'+fmt(x.t)+' · '+x.reason+'</div>').join('');
}
function combatControls(m,data){
 const ref=data.reference;
 const ids=[0,16,1,6].filter(id=>m.events[id].t!=null).sort((a,b)=>m.events[a].t-m.events[b].t);
 const controls=ids.map(id=>slider(m,id)).join('');
 const baseline=[['Jaketroll Wall',ref.openerAt],['Theythem Wall',ref.wall],
  ...ref.mana.records.filter(e=>e.kind==='shield').map(e=>['PW:S on '+nickname(e.i),e.t])];
 return controls+
  '<div class="apart">'+link('edit','Edit on Timeline')+'</div>'+
  '<div class="sv-effect" id="sv-effect">'+effect(m,data)+'</div>'+
  control('pin','Use these timings as reference')+
  '<div class="tiny">Reference · '+baseline.filter(([,t])=>t!=null).map(([name,t])=>name+' '+fmt(t)).join(' · ')+'</div>';
}
function controls(m,data,plan){
 const opts=plan.survival??defaults,ref=data.reference,local=state.local;
 const tabs='<div class="rn-nav choose">'+tick('panel:healing','Ronnie · Mana','aria-pressed="'+state.healing+'"')+tick('panel:tanks','Defensives','aria-pressed="'+!state.healing+'"')+'</div>';
 const pin='<div class="rn-pinned tiny">Reference · '+(state.pinLabel||'Default healing plan')+'</div>';
 if(state.healing)return '<aside class="panel sv-control">'+tabs+pin+healingControls(m,data,plan,state)+'</aside>';
 return '<aside class="panel sv-control">'+tabs+pin+'<div class="head apart"><h2>Defensive timing</h2>'+link('defaults','Reset casts')+'</div><hr><div class="inset stack">'+
 (m.assignments?combatControls(m,data):slider(m,1)+link('early','Try Wall 12s before reference')+slider(m,6)+
 '<div class="apart">'+(m.events[6].target!=='Incoming tank'&&m.events[6].target!=='Bongclam'?link('target','Shield Bongclam'):link('test','Try a late shield'))+link('edit','Edit on Timeline')+'</div>'+
 '<div class="sv-effect" id="sv-effect">'+effect(m,data)+'</div>'+
 control('pin','Use these timings as reference')+
 '<div class="tiny">Reference · Wall '+fmt(ref.wall)+' · Shield '+fmt(ref.shield)+' on '+(state.pinned.target==='Incoming tank'?'Bongclam':state.pinned.target)+'</div>')+
 '<details class="sv-settings" '+(state.open?'open':'')+'><summary>Healing &amp; damage assumptions</summary><div class="stack">'+
 Object.entries(settings).map(([k,[label,min,max,step]])=>'<label>'+label+'<input class="field" data-sv-setting="'+k+'" type="number" min="'+min+'" max="'+max+'" step="'+step+'" value="'+opts[k]+'"></label>').join('')+
 tick('hazards',(opts.hazards?'✓ ':'')+'Extra hits on DPS and Ronnie','class="btn" aria-pressed="'+!!opts.hazards+'"')+
 '<span class="tiny">Sample logged Stalagmite Upheaval, Snowlder Toss, Furious Smash and Snowdrift damage on non-tanks.</span>'+
 link('reset-options','Restore model defaults')+'</div></details>'+
 '<div class="tiny">'+(local?'Local sample · '+local.pulls+' pulls · '+local.melee.length+' melee · '+local.slam.length+' Slams · '+local.blizzard.length+' ticks. Missing types use the 19 kills.':'Hit samples · '+sample.pulls.length+' logged Chillhowl kills')+'</div>'+
 (local?link('clear-log','Use original hit samples'):link('load-log','Load local WoWCombatLog.txt'))+
 (state.message?'<div role="status" class="tiny">'+state.message+'</div>':'')+
 '</div></aside>';
}
function combatEvidence(m){
 const active=[...new Set(m.assignments.map(s=>s.i))];
 const line=active.map(i=>{
  const basis=damageBasis(m,i);
  return nickname(i)+' ×'+damageFactor(m,i).toFixed(2)+' ('+(basis==='logs'?'unscaled logs':basis==='armor'?'armor estimate':'WoWSims damage taken')+')';
 }).join(' · ');
 return '<p>Every assignment equips the incoming tank’s tank set and returns the outgoing tank to DPS gear. Set changes preserve missing HP with a minimum of 1 HP. Shield Wall requires a shield at cast time.</p>'+
  '<p>We estimate melee damage by comparing each tank’s WoWSims melee damage taken per second with Jaketroll’s starting tank set and Shield defense rotation. We multiply the logged melee swings by that ratio. This estimates changes in mitigation and avoidance without rerolling individual blocks or dodges. If damage metrics are missing, we use relative armor when available. Frost damage retains logged mitigation.</p>'+
  '<p>Applied melee factors · '+line+'</p>';
}
function evidence(m,results,data,plan){
 const opts=plan.survival??defaults;
 const unverified=raidSlots.slice(0,6).some(i=>!results[i]?.maxHp)||m.assignments?.some(s=>!m.combatResults?.[s.i]?.maxHp);
 const refs=data.selected.sources;
 const linkTo=index=>{const x=sourceLabel(index);return '<a href="https://forever.warcraftlogs.com/reports/'+x.code+'?fight='+x.id+'" target="_blank" rel="noreferrer">'+x.code+' #'+x.id+'</a>'};
 return '<div class="panel inset sv-evidence"><div class="tiny">A wipe means the active tank or a future required tank reaches 0 HP. Roll counts describe this model, not observed guild wipe rates. '+(unverified?'Max HP uses saved WoWSims values while stats are unavailable.':'Attacker max HP comes from the equipped WoWSims builds.')+' Ronnie uses the logged Holy Priest median of 5,452 HP. '+(opts.hazards?'Extra boss hits on non-tanks enabled.':'')+'</div>'+
 '<div class="tiny">Bitter Cold persists through swaps. Scrub the HP curves to see stacks. The spell entries show how much damage they add before defenses.</div>'+
 '<details><summary>How the replay works · sources for roll '+data.number+'</summary>'+
 (m.assignments?combatEvidence(m):'')+
 '<div class="two tiny"><div class="stack"><h3>Logged pressure</h3><p>19 kills include '+sample.counts.melee+' Chillhowl melee attempts, '+sample.counts.slam+' Rime Slams and '+amount(sample.counts.blizzard)+' Blizzard hits. Each roll samples complete combat windows and fits them to the forecast’s Squall and Smash times. Later phases reuse observed returns. Avoidance and damage bursts stay together.</p>'+
 coldNotes()+'<p>Hits retain logged armor and resistance. We restore absorbs and overkill and reverse identifiable Shield Walls. For boss melee we remove logged Stoneshield and estimate the planned bonus from historical armor. Greater gives +2,000 for 120s and regular gives +1,000 for 90s. We use median armor for one missing reading. Imported swings lack armor history and receive no Stoneshield adjustment. These three attacks are always modeled. The four non-tanks draw their own class and role Blizzard ticks. An optional setting adds four other boss attacks from 50 non-tank player pulls including windows with no hits. Gear changes max HP and the DPS clock. The DPS clock stays fixed after a player death. The replay omits class self-heals, threat failures, revives and self-damage from sources other than Dark Runes.</p>'+
 (!m.assignments?'<p>Gear swaps do not recalculate armor. Each player has one equipment set.</p>':'')+
 '<p>Local imports stay in this tab. Landed hit amounts replace matching damage samples. Imported values lack stack history and receive no Bitter Cold adjustment. Timing, misses and healing still use the public cohort.</p>'+
 '<h3>Phase sources</h3>'+refs.map(x=>'<span>'+fmt(x.start)+' · '+linkTo(x.index)+' · '+(x.phase?'Return '+x.phase:'Opener')+(x.storm!==x.index&&x.at<m.kill?' · Blizzard '+linkTo(x.storm):'')+'</span>').join('')+'</div>'+
 '<div class="stack"><h3>Healing and mana</h3>'+healingNotes()+
 '<p>Power Word: Shield absorbs '+amount(opts.absorb)+' for up to 30s. The default is the median of '+sample.shields.length+' logged shield totals ending at removal. The caster cooldown is 4s and the same target is locked for 15s. Shield Wall reduces damage by 60% for 12s. Regular Frost Protection absorbs 1,350–2,250 Frost damage and Greater Frost Protection absorbs 1,950–3,250, each for up to 120s before PW:S. Health potions, Healthstones and Whipper Root Tubers restore missing HP. At the same timestamp a potion heals first, then a timed Healthstone or tuber, then incoming damage lands. Auto uses the selected HP item if a player survives a hit with 50% HP or less after Prayer of Mending. A Healthstone works once per pull. A tuber can trigger again on another hit after 120s. The HP replay includes timed Dark Runes and Ronnie’s automatic Dark Runes. Automatic attacker runes affect the DPS simulation only. Tabbi maintains Vampiric Embrace after her scheduled cast, healing herself for 20% and others in her party for 10% of her mapped damage each second. This assumes continuous 30s refreshes and uses mapped damage as a proxy for Shadow damage. The DPS forecast omits the refresh costs. Death stops new casts and VE. Existing shields and Renew persist.</p>'+
 '<p>Sources · <a href="https://www.wowhead.com/forever/spell=871/shield-wall" target="_blank" rel="noreferrer">Shield Wall</a> · <a href="https://www.wowhead.com/forever/spell=10901/power-word-shield" target="_blank" rel="noreferrer">Power Word: Shield</a> · <a href="https://www.wowhead.com/forever/item=13456/greater-frost-protection-potion" target="_blank" rel="noreferrer">Frost potion</a> · <a href="https://www.wowhead.com/forever/spell=15286/vampiric-embrace" target="_blank" rel="noreferrer">Vampiric Embrace</a></p><p>Each side uses the same 100 draws, current gear, parties, attacker consumables, HP and handoff. The reference holds Ronnie’s mana settings, heals, shields, recovery and potion schedules plus '+(m.assignments?'the warriors’ Walls':'Theythem’s Wall')+'. The reference lasts for this tab. Low HP is the minimum in the selected window.</p></div></div></details></div>';
}
// A pending draft owns the form controls, but the HP graph, mana ledger
// and sampled roll all belong to the same completed simulation.
function playback(m,results,plan,last){
 return last?run(last.m,results,last.plan,last.local):run(m,results,plan);
}
export function survivalView(m,results,plan,last=null){
 const clock=last?.m??m,view=playback(m,results,plan,last);
 const data=last?{...view,pending:true}:view;
 return '<div class="solo sv-layout"><div id="sv-output">'+dashboard(clock,data)+'</div>'+controls(m,data,plan)+evidence(clock,results,data,last?.plan??plan)+'</div>';
}

function shift(plan,m,id,value){
 const anchor=timingAnchor(id);
 if(m.anchors[anchor]==null)return;
 const off=bounded(value,-180-m.anchors[anchor],600-m.anchors[anchor]);
 plan.changes[id]={...plan.changes[id],anchor,off};
 state.focus=null;
}
function probe(root,m,data,t){
 const r=data.selected,[a,b]=bounds(m,r);
 state.focus=bounded(t,a,b);
 const find=s=>root.querySelector(s);
 find('.sv-board').style.setProperty('--pointer',((state.focus-a)/(b-a)*100)+'%');
 find('#sv-readout').innerHTML=readout(m,r,state.focus);
 for(const i of state.onlyTanks?tankSlots:raidSlots)find('[data-sv-hp="'+i+'"]').innerHTML=hpBadge(r,i,state.focus);
 find('#rn-balance').innerHTML=manaAt(r,state.focus);
 if(!state.rn.byRank)find('.rn-ledger').outerHTML=healerLedger(data,state.focus);
 find('[data-scrub]').value=state.focus;
 find('.sv-ledger').outerHTML=ledger(m,data);
}
function loadFile(refresh){
 const file=document.createElement('input');
 file.type='file';file.accept='.txt,.log,text/plain';
 file.onchange=async()=>{
  if(!file.files.length)return;
  const active=state;
  state.message='Reading combat log locally…';refresh();
  try{
   const sample=await readSurvivalLog(file.files[0]);
   if(state!==active)return;
   state.local=sample;state.message='Local sample lasts until this tab is reloaded.';
  }catch{
   if(state!==active)return;
   state.message='Could not read complete Chillhowl pulls. Choose a WoWCombatLog.txt with encounter markers and incoming damage.';
  }
  refresh();
 };
 file.click();
}
export function survivalAction(ev,root,model,results,plan,finish,edit,last=null){
 const t=ev.target,which=ev.type;
 const data=t.dataset??{};
 const trace=t.closest('[data-sv-trace]');
 if(which==='pointermove'&&(!trace||ev.pointerType==='touch'))return false;
 const button=which==='click'&&t.closest('button[data-sv]');
 if(!button&&!trace&&data.rn==null&&data.svOffset==null&&data.svSetting==null&&data.scrub==null)return false;
 const m=model(plan),clock=last?.m??m;
 const replay=()=>playback(m,results,plan,last);
 if(data.scrub!=null||trace){
  const r=replay();
  const [a,b]=bounds(clock,r.selected);
  const rect=trace&&trace.getBoundingClientRect();
  probe(root,clock,r,trace?a+(ev.clientX-rect.left)/rect.width*(b-a):+t.value);
  return true;
 }
 if(!button&&!['input','change'].includes(which))return false;
 state.open=!!root.querySelector('.sv-settings')?.open;
 if(data.rn!=null||button?.dataset?.sv?.startsWith('rn:')){
  if(which==='input'||(data.rn!=null&&t.value===''))return true;
  const k=data.rn??button.dataset.sv.slice(3);
  editRonnie(k,data.rn==null?null:t.value,state,m,replay(),plan,defaults,defaultCasts);
  const after=model(plan);
  if(['slot','at','latepot','add','spell','autoRank','target','shieldTarget','potion','skip'].includes(k)||/^(pick|step|tab):/.test(k)){
   const next=replay();
   const picked=next.selected.mana.records.find(e=>e.key===state.rn.key);
   const scheduled=state.rn.key.match(/^[sp](\d+)$/);
   const at=(scheduled?after.events[+scheduled[1]]?.t:plan.ronnie?.edits[state.rn.key]?.t)??picked?.t;
   if(at!=null){state.zoom='all';state.focus=bounded(at,...bounds(clock,next.selected))}
  }
  if(state.clearPack){edit('clearPack');state.clearPack=false}
  syncHash();finish();
  if(data.rn)root.querySelector('[data-rn="'+data.rn+'"]')?.focus({preventScroll:true});
  if(button)root.querySelector('[data-sv="'+button.dataset.sv+'"]')?.focus({preventScroll:true});
  if((k.startsWith('pick:')||k==='oom')&&root.clientWidth<830)root.querySelector('.rn-editor')?.scrollIntoView({block:'nearest'});
  return true;
 }
 if(data.svOffset!=null){
  const id=+data.svOffset;
  if(which==='input'){
   // While dragging, only the thumb and its two labels change.
   const anchor=m.anchors[timingAnchor(id)];
   root.querySelector('#sv-clock-'+id).textContent=fmt(anchor==null?null:anchor+Number(t.value));
   root.querySelector('#sv-when-'+id).textContent=rel(+t.value,timingName(id));
   return true;
  }
  shift(plan,m,id,+t.value);
 }else if(data.svSetting!=null){
  if(which==='input')return true;
  const k=data.svSetting,[,lo,hi]=settings[k];
  if(t.value!=='')plan.survival={...defaults,...plan.survival,[k]:bounded(Math.round(+t.value),lo,hi)};
 }else if(button){
  const [a,b,c]=button.dataset.sv.split(':');
  if(a==='edit'){edit(m.assignments&&m.swap==null?m.anchors.taunt!=null?16:0:6);return true}
  if(a==='load-log'){loadFile(finish);return true}
  if(a==='clear-log'){state.local=null;state.message=''}
  if(a==='reset-options')delete plan.survival;
  if(a==='step')shift(plan,m,+b,m.events[+b].t-m.anchors[timingAnchor(+b)]+(+c));
  if(a==='panel'){state.healing=b==='healing';syncHash()}
  if(a==='pin'){state.pinned=holdPlan(m,plan.survival??defaults);state.pinLabel='Pinned healing plan'}
  if(a==='defaults'){for(const id of m.assignments?[0,1,6,16]:[1,6])delete plan.changes[id]}
  if(a==='early'){shift(plan,m,1,(state.pinned.wall??-12)-12);state.zoom='end'}
  if(a==='test'){shift(plan,m,6,3);state.zoom='end'}
  if(a==='target')plan.changes[6]={...plan.changes[6],target:'Incoming tank'};
  if(a==='scope'){state.onlyTanks=b==='tanks';if(state.onlyTanks&&!tankSlots.includes(state.filter))state.filter=-1}
  if(a==='filter')state.filter=state.filter===+b?-1:+b;
  if(a==='summary')state.aggregate=b==='median';
  if(a==='hazards')plan.survival={...defaults,...plan.survival,hazards:!plan.survival?.hazards};
  if(a==='zoom')state.zoom=b;
  if(a==='prev'||a==='next')state.number=(state.number-1+trials+(a==='next'?1:-1))%trials+1;
  if(a==='wipe'||a==='change'){
   const outcomes=replay().outcomes;
   for(let j=0;j<trials;j++){
    const k=(state.number+j)%trials,x=outcomes[k];
    if(a==='wipe'?x.wipe:!!x.wipe!==!!x.baseline){
     state.number=k+1;state.zoom=a==='wipe'?'wipe':'all';break;
    }
   }
  }
  if(!['filter','scope','summary'].includes(a))state.focus=null;
 }
 finish();
 if(data.svOffset!=null)root.querySelector('[data-sv-offset="'+data.svOffset+'"]')?.focus({preventScroll:true});
 else if(button?.dataset?.sv?.startsWith('zoom:'))root.querySelector('.sv-board')?.scrollIntoView?.({block:'nearest'});
 else if(button)root.querySelector('[data-sv="'+button.dataset.sv+'"]')?.focus({preventScroll:true});
 return true;
}
