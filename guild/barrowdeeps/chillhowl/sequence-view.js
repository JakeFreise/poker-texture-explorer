import {sequenceHealth} from './health-view.js';
import {P} from './studio-events.js?v=32';
import {items} from './studio-consumes.js?v=32';
import {squallSources} from './squall-screen.js?v=32';
import {snapshotDate} from './studio-prices.js?v=24';
import {potionInfo} from './potion-info.js?v=15';

const escape=text=>String(text).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
const title=t=>'title="'+escape(t)+'"';
const button=(op,label,css='link',attrs='')=>'<button type="button" data-act="seq:'+op+'" class="'+css+'" '+attrs+'>'+label+'</button>';
const pressed=yes=>'aria-pressed="'+yes+'"';
const percent=n=>n+'%';
const gold=n=>n==null?'Unpriced':n===0?'0g':n<1?(n*100).toFixed(2).replace(/\.00$/,'')+'s':n.toFixed(2)+'g';
const rounded=n=>Math.abs(n)<.005?'0':n.toFixed(Math.abs(n)<1?2:1);
const signed=n=>(n>=.005?'+':'')+rounded(n);
const delta=r=>!r?.value||r.value.reason?'—':signed(r.value.dps);
const ratio=r=>r?.value?.perGold==null?'—':rounded(r.value.perGold);
const names={250955:'Beast',13456:'Greater Frost',6050:'Frost',13442:'Mighty Rage',5633:'Great Rage',5631:'Rage',
 13444:'Major Mana',13443:'Superior Mana',6149:'Greater Mana',250937:'Major Spellblasting',250943:'Major Frenzy',
 250953:'Dragonfire',250951:'Smog',13446:'Major Healing',3928:'Superior Healing'};
const desc=r=>r.issue?'Check timings':!r.sequence.length?'No potions':'';
function sequence(r,fmt){
 const empty=desc(r);
 if(empty)return '<span class="sq-dim">'+empty+'</span>';
 return '<span class="sq-path">'+r.sequence.map(({id,at,dose})=>{
  const item=items.get(id),time=at==='burn'?'Execute':fmt(at);
  const long=item.name+' · '+(at==='burn'?fmt(r.timed.find(p=>p.dose===dose)?.at)+' at Execute':time);
  return '<span '+title(long)+' class="'+(potionInfo(id).frost?'sq-frost':'')+'"><b>'+time+'</b> '+escape(names[id]??item.name)+'</span>';
 }).join('')+'</span>';
}
function field(op,label,value,entries){
 return '<label>'+label+' <select class="field" data-seq="'+op+'">'+entries.map(n=>'<option value="'+n+'" '+(n===value?'selected':'')+'>'+(op==='entry'?(n?'Force '+percent(n):'Simulated HP'):percent(n))+'</option>').join('')+'</select></label>';
}
function settings(state){
 return '<div class="sq-options">'+field('entry','Squall entry',state.entryPct??0,[0,100,90,80,75,60,50,40,30,25])+
  field('limit','Max Squall deaths',state.limit,[0,1,2,5,10,15,20,30,50])+
  button('health','Raid HP timelines →')+
  '<span>100 matched pulls</span></div>'+
  (state.entryPct==null?'':'<span class="glow">Stress test · Each Squall starts at '+state.entryPct+'% with no external heals. The full raid replay still runs for wipe and death checks.</span>');
}
function progress(task){
 if(!task)return '';
 const text=task.i===6?'Checking healing and mana':task.done<task.count?'WoWSims · '+task.done+'/'+task.count:'Checking survival';
 return '<div class="sq-progress" role="status"><span>'+P[task.i].name+' · '+text+'</span>'+
  '<progress aria-label="Comparing sequences" max="'+task.total+'" value="'+(task.index+(task.screen ? .3 : 0)+.7*task.done/task.count)+'"></progress>'+
  (task.total>1?'<span>Player '+(task.index+1)+' of '+task.total+'</span>':'')+'</div>';
}
function raidView(opt,fmt){
 const state=opt.state;
 return '<div class="sq-team"><div class="sq-team-row sq-label"><span>Raider</span><span>Top DPS</span><span>Best DPS/g</span><span>Squall deaths</span><span></span></div>'+
 P.map((p,i)=>{
  const r=opt.rank(i),a=r?.best,b=r?.efficient;
  const person='<span class="sq-name" style="color:var(--'+p.color+')">'+p.name+'</span>';
  const view=button('who:'+i,r?'Inspect →':'Open →','link','aria-label="View sequences for '+p.name+'"');
  if(!r)return '<div class="sq-team-row">'+person+'<span class="sq-placeholder">'+(state.task?.i===i?'Simulating…':state.task||state.queue?'Waiting for comparison':'Not compared')+'</span>'+view+'</div>';
  const name=(row,primary)=>{
   if(!row)return '<span class="sq-dim">'+(r.eligible?'No clear gain':'No match')+'</span>';
   const value=r.healer?primary?row.raid.losses+'% tank wipes':row.raid.oom+'% OOM':primary?delta(row)+' DPS':ratio(row)+' DPS/g';
   return '<span><b class="'+(primary?'success':'gold')+'">'+value+'</b> · '+gold(row.cost)+sequence(row,fmt)+'</span>';
  };
  const risk=[a,b].map(x=>x?percent(x.screen.failures):'—').join(' / ');
  return '<div class="sq-team-row">'+person+name(a,true)+name(b,false)+'<span class="sq-team-risk">'+risk+'</span>'+view+'</div>';
 }).join('')+'</div><div class="sq-dim">Squall deaths show the first and second picks. Ronnie is ranked by tank wipes and mana. Each row changes one raider and keeps the other six on their current plans.</div>';
}

function compareTable(opt,ranking,i,fmt){
 const state=opt.state,{current,best,efficient,healer,safest}=ranking;
 const labels=new Map();
 const mark=(r,text)=>{if(r)labels.set(r.key,[...(labels.get(r.key)??[]),text])};
 mark(current,'Current');
 mark(best,healer?'Fewest wipes':'Top DPS');
 mark(efficient,healer?'Fewest OOMs':'Best DPS/g');
 if(!best)mark(safest,'Lowest risk');
 const rows=ranking.sorted(state.order);
 const selected=rows.find(r=>r.key===state.inspect[i])??best??safest??current;
 const top=[...new Set([current,best,efficient,!best?safest:null,selected].filter(Boolean))];
 const show=state.expanded?rows:top;
 const pick=state.task||!state.ready?'disabled':'';
 const column=(name,mode)=>button('sort:'+mode,name+(state.order===mode?(mode==='cost'||healer||mode==='safety'?' ↑':' ↓'):''),'sq-sort',pressed(state.order===mode));
 const body=show.map(r=>{
  const note=r.block||'';
  const why=r.value?.error95==null?'':delta(r)+' ± '+rounded(r.value.error95)+' DPS · '+r.value.n+' paired runs';
  const numbers=healer?'<span>'+percent(r.raid.losses)+'</span><span>'+percent(r.raid.oom)+'</span>':
   '<span '+title(why)+'>'+delta(r)+(why&&r.value.error95>0?'<small>± '+rounded(r.value.error95)+'</small>':'')+'</span><span>'+ratio(r)+'</span>';
  const badges=labels.get(r.key);
  const head=badges?'<small class="sq-badge">'+badges.join(' · ')+'</small>':'';
  const name='<button type="button" class="sq-route" data-act="seq:inspect:'+r.key+'" '+pressed(r.key===selected.key)+'>'+
    head+sequence(r,fmt)+(note?'<small class="bad">'+escape(note)+'</small>':'')+'</button>';
  const raid=r.raid&&!healer?'<span>'+percent(r.raid.losses)+'</span>':'';
  const apply=r.current?'<span class="sq-dim">In use</span>':note?'<span class="sq-dim">—</span>':button('apply:'+r.key,'Apply','sq-use',pick+' aria-label="Apply sequence '+(+r.key+1)+' for '+P[i].name+'"');
  return '<div class="sq-line'+(r.key===selected.key?' sq-active':'')+'">'+name+'<span>'+gold(r.cost)+'</span>'+numbers+
    '<span class="'+(r.screen.failures>state.limit?'bad':'')+'">'+percent(r.screen.failures)+'</span>'+raid+apply+'</div>';
 }).join('');
 const hasTank=!!current.raid&&!healer;
 const head='<div class="sq-line sq-label"><span>Sequence · select to inspect</span>'+column('Cost','cost')+column(healer?'Wipes':'Δ DPS','dps')+column(healer?'OOM':'DPS/g','value')+
  column('Squall','safety')+(hasTank?'<span>Wipes</span>':'')+'<span></span></div>';
 const count=ranking.eligible+' of '+rows.length+' pass';
 const help=!ranking.eligible?'No sequence met the survival rules. Inspect the failed checks below.':
  !best&&!healer?'No positive DPS gain cleared the simulation margin. Showing the lowest-risk option.':
  healer?'Ronnie has no DPS profile. Wipes and mana exhaustion determine his picks.':
  'DPS gain vs no potions · full sequence price · ± 95% simulation margin';
 return '<div class="sq-summary"><b>'+count+'</b><span>'+help+'</span>'+
  button('list',state.expanded?'Show leaders':'All '+rows.length+' sequences','link','aria-expanded="'+state.expanded+'"')+'</div>'+
  (ranking.failed?'<div class="bad">'+ranking.failed+' comparisons failed. Rankings use completed runs only.</div>':'')+
  '<div class="sq-scroll'+(hasTank?' sq-tank':'')+'" tabindex="0" aria-label="Potion sequence results">'+head+body+'</div>'+
  inspect(selected,i,state,fmt);
}
function inspect(r,i,state,fmt){
 const {screen,without,raid}=r;
 const live=screen.entryPct==null;
 const num=n=>n==null?'—':Math.round(n).toLocaleString('en-US');
 const windows=screen.windows.map((w,k)=>{
  const no=without.screen.windows[k],saved=Math.round(w.absorbed);
  const count='<span><b>'+percent(no.failures)+'</b> → <b class="'+(w.failures>state.limit?'bad':'success')+'">'+percent(w.failures)+'</b></span>';
  return '<div class="sq-window"><span>Squall '+(k+1)+' · '+fmt(w.at)+'</span>'+count+
   (live?'<span>Median entry <b>'+num(w.entry)+'</b> HP</span><span>10th percentile · '+num(w.p10)+'</span><span>'+w.reached+' reached alive</span>':'')+
   '<span>'+(saved?saved.toLocaleString('en-US')+' avg absorbed':'No Frost absorbed')+'</span>'+
   button('frost:'+k,(state.required[i].includes(k)?'✓ ':'')+'Require Frost','sq-require',pressed(state.required[i].includes(k))+' aria-label="Require Frost at Squall '+(k+1)+'"')+'</div>';
 }).join('');
 const tank=raid?'<span>Tank wipes <b>'+percent(without.raid.losses)+' → '+percent(raid.losses)+'</b></span>':'';
 const stone=raid?.armorUnknown?'Stoneshield unknown for imported melee. ':raid?.armorSaved?'Stoneshield prevented an estimated '+num(raid.armorSaved)+' melee damage per pull before Wall and absorbs. ':'';
 const note=live?'HP comes from the continuous replay. Entry statistics use only players alive at that Squall.':'Each isolated Squall starts at '+num(screen.entryHp)+' HP.';
 return '<div class="sq-detail">'+sequenceHealth(screen,without.screen,P[i].name,fmt)+
  '<div class="sq-between"><b>Without Frost → with this sequence</b><span>Squall deaths <b>'+percent(without.screen.failures)+' → '+percent(screen.failures)+'</b></span>'+tank+'</div>'+
  '<div class="sq-windows">'+windows+'</div><div class="sq-dim">'+note+' '+stone+'Deaths are per 100 pulls. Require Frost keeps plans with an active dose at entry and observed absorption during that Squall.</div></div>';
}
function method(ui,opt,ctx){
 const i=ui.who,source=squallSources[i];
 const role=ui.co.all?'':P[i].name+' uses '+source.blocks+' '+source.label+' Blizzard samples from '+source.kills+' kills. '+
  (i===6?'HP uses the logged role median of '+source.maxHp.toLocaleString('en-US')+'.':'HP comes from equipped WoWSims gear.');
 return '<details class="sq-method"><summary>How the comparisons work</summary>'+
 '<p>Each candidate replaces one player’s whole potion sequence. We try the current sequence, no potions and role-specific combinations of prepots, Frost ranks, burst and recovery at different times. The winners are the best tested options. They may be close enough to tie.</p>'+
 '<p>WoWSims uses '+ctx.samples+' paired 240s runs against no potions. The result is personal DPS before movement adjustments. DPS/g divides that gain by the cost of all doses at saved US Horde prices from '+snapshotDate+'. Unpriced sequences cannot win on value. A positive gain must exceed its estimated error margin to win.</p>'+
 '<p>Simulated HP follows each player from pull to death, wipe or kill. Ronnie’s paid heals and absorbs, rune costs and gains, health potions, estimated Stoneshield mitigation on logged melee, Frost depletion, and Tabbi’s party healing carry through every window. The raid uses the same damage samples and healing settings as Survival'+(ctx.local?', including local hit amounts':'')+'. '+role+'</p>'+
 '<p>Squall risk counts pulls with a death during any Squall. Forced HP runs a separate Blizzard-only test starting each window at that percentage without external heals. The full replay always checks tank wipes and player deaths against the current plan. Tabbi’s mapped damage and the encounter clock stay fixed until you apply a plan and resim.</p></details>';
}

export function sequenceView(opt,ui,ctx,fmt){
 const {state:s}=opt,all=ui.co.all,i=ui.who;
 const busy=s.task||s.queue;
 const plan=opt.rank(i);
 const header='<div class="sq-between sq-top"><b>Potion sequences</b>'+
  (!s.open?button('health','Raid HP timelines →'):'')+'<div class="sq-buttons">'+
  (ui.needsResim?'<span class="sq-dim">Resim to compare potions</span>':busy?button('cancel','Stop','btn'):(!all?button('run',plan?'Rerun '+P[i].name:'Sim '+P[i].name,'btn'):'')+button('all','Sim all 7','btn'))+
  (s.open?button('toggle','Hide'):s.done.size?button('toggle','Show results'):'')+'</div></div>';
 if(!s.open)return header;
 const undo=s.undo?button('undo','Undo sequence'):'';
 let content=all?raidView(opt,fmt):plan?compareTable(opt,plan,i,fmt):'';
 if(!s.ready)content='<div class="sq-dim">'+escape(ctx.problem||(ui.needsResim?'Use the sim bar to refresh this draft first.':'Waiting for the current WoWSims builds…'))+'</div>';
 else if(!content&&!busy)content='<div class="sq-dim">Run '+P[i].name+' to compare this build with alternative potion timings.</div>';
 return header+'<div class="sq-content">'+settings(s)+progress(s.task)+
  (s.message?'<div role="status">'+escape(s.message)+' '+undo+'</div>':undo)+
  (s.error?'<div role="status" class="bad">'+escape(s.error)+'</div>':'')+content+method(ui,opt,ctx)+'</div>';
}
