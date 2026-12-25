import {defaultRaid,raidWindows,raidPhase} from './raid-cues.js?v=1';
import {mountSims,enabled,refreshTeam,previewKit} from './auto-sim.js?v=1';
import {cached} from './sync.js?v=pull5';
import {running,renderSheet} from './run-sheet.js?v=2';
import {fetchTeam,mountLoadout} from './loadout.js?v=2';
import {renderForecast} from './forecast-view.js?v=2';
import {renderRaid} from './raid-editor.js?v=1';
import {renderPairs} from './pairing.js?v=2';
import {newFit,sum,dutyOf,simFor} from './calibrate.js?v=1';
import {people} from './projection.js?v=1';
import {makeTimeline} from './report.js?v=4';
import {seven,checkPlan,combine,fromPull,foundry,guildModel,movement,removeMember,applyBuilds} from './guild-plan.js?v=3';
import {createLogReader} from './chill-log.js?v=4';
import * as wcl from './wcl.js?v=2';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[<>&"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const clock=t=>t==null?'—':Math.floor(Math.round(t)/60)+':'+String(Math.round(t)%60).padStart(2,'0');
const num=v=>v==null?'—':Math.round(v).toLocaleString('en-US');
const opt=(v,t,s=false)=>new Option(t,v,s,s);
const main=document.querySelector('main'),report=$('report');
document.title='Guild planner · Chillhowl | blob.ink';
document.querySelector('nav div').innerHTML='<a href="./">Shopping</a><a href="clock.html?rev=9">Original clock</a><a href="damage.html">Seven-player sim</a>';
const css=document.createElement('link');css.rel='stylesheet';css.href='guild.css?v=2';document.head.append(css);
report.querySelector('#script').remove();
report.querySelector('.controls .group').insertAdjacentHTML('beforeend','<select id="rosterView" aria-label="Timeline rosters"><option value="both">Both rosters</option><option value="live">Pull roster</option><option value="plan">Planned roster</option></select>');
$('mode').add(opt('activity','Casts / 10 sec'));
main.className='guild';
const route=new URLSearchParams(location.search);
const buildIndex=people.findIndex(p=>p.alias.toLowerCase()===route.get('player')?.toLowerCase());
for(const sheet of ['raid-editor','forecast','run-sheet','sim']){
 const link=document.createElement('link');link.rel='stylesheet';link.href=sheet+'.css?v=1';document.head.append(link);
}
main.innerHTML='<section class="hero"><div class="eyebrow">BARROW DEEPS &nbsp; / &nbsp; CHILLHOWL</div><h1>Guild planner</h1><p>Choose the roster and tank rotation. Project boss health and compare each pull with the plan.</p></section>'+
'<div class="between tools"><div class="group"><button id="example">Foundry · 3:08 kill</button><button class="primary" id="importLog">Open WoW log</button><input id="local" type="file" accept=".txt,.log" hidden><button id="openWcl">Warcraft Logs</button></div>'+
'<div class="group"><button id="edit">Edit roster</button><button id="savePlan">Save plan</button><button id="loadPlan">Load plan</button><input type="file" id="saved" accept=".json" hidden></div></div>'+
'<details id="wclBox" class="card"><summary>Import a Chillhowl report</summary>'+
'<p>Paste a Warcraft Logs link. The Foundry snapshot works without signing in. Other reports require a public OAuth client and permission to read the report.</p>'+
'<div class="group"><input type="text" id="url" placeholder="Warcraft Logs URL or report code" aria-label="Warcraft Logs report" maxlength="500"><button id="list">Find fights</button><select id="fight" aria-label="Chillhowl fight" hidden></select><button id="loadFight" hidden>Import fight</button></div>'+
'<p id="authState"></p><div id="signin"><p>Register a <b>public client</b> with the <a href="https://www.archon.gg/wow-forever/articles/help/api-documentation" target="_blank" rel="noreferrer">Warcraft Logs API</a>. Set its redirect URI to <code id="callback"></code>. Only enter a public client ID. Never enter a secret or token.</p>'+
'<div class="group"><input autocomplete="off" id="publicId" placeholder="Public client ID" aria-label="Public client ID"><button id="connect">Connect Warcraft Logs</button></div><p>Sign-in opens Warcraft Logs and returns to this page. Access stays in this tab. Save any open plan first.</p></div><button id="disconnect" hidden>Disconnect</button></details>'+
'<p id="message" role="status"></p>'+
'<div class="between current"><div><b id="planLabel"></b><small id="planSub"></small></div><div class="group"><button id="pin">Lock plan</button><button id="defaultPlan">Original seven</button><button id="latest">My sim plan</button><button id="blank">New plan</button></div></div>'+
'<div class="group jumpbar"><button data-panel="builds">Player builds</button><button data-panel="lab">Groups &amp; DPS</button><button data-panel="raidSettings">Tanks &amp; potions</button><button data-panel="editor">Roster &amp; events</button><button data-panel="pairs">Log calibration</button><button data-panel="sheet">Run sheet</button><a href="#report">Timeline</a></div>'+
'<div id="autosim"></div><div id="builds"></div><p id="buildStatus" role="status"></p><div id="raidSettings" class="card raidEditor"></div>'+
'<section class="card" id="editor" hidden><div class="between"><h2>Planned roster</h2><button id="closeEditor">Close editor</button></div><p>Plan DPS edits switch back to manual mode. Use Groups &amp; DPS for simulated rates. Roster edits stay separate from the guild shopping list. Save a named plan to keep it in this browser and download a copy.</p>'+
'<fieldset id="fields"><div class="group"><label>Plan name <input id="draftName" maxlength="100"></label><label>Boss HP <input type="number" id="health" min="1000" max="10000000"></label><label>GO (s) <input type="number" id="release" min="0" max="60"></label><label>Squall 1 (s) <input type="number" id="squall" min="10" max="90"></label></div>'+
'<p>Pick an original assignment to inherit its casts, swaps and burn. New players can use a custom role and active DPS. A zero is an unset damage target or a healing assignment.</p>'+
'<div class="tablewrap"><table><thead><tr><th>Player</th><th>Role / spec</th><th>Assignment</th><th>Plan DPS</th><th></th></tr></thead><tbody id="members"></tbody></table></div>'+
'<div class="group"><button id="add">Add player</button><button id="addTarget">Split 4:00 target</button></div><p>Split replaces active DPS for all attackers, weighted equally. The model applies reduced damage before GO and during movement. Original assignments retain their own modifiers.</p>'+
'<div class="group"><select id="actor" aria-label="Player for planned cast"></select><input id="at" type="number" min="0" max="600" value="15" aria-label="Cast time in seconds"><input id="spell" placeholder="Ability name" aria-label="Planned ability" maxlength="120"><button id="addCast">Add cast</button></div>'+
'<details><summary id="markCount">Custom casts</summary><div id="marks"></div></details></fieldset></section>'+
'<div class="card" id="loaded" hidden><div class="between"><div><h2 id="pullName"></h2><p id="pullInfo"></p></div><div class="group"><select id="attempt" aria-label="Choose attempt" hidden></select><button id="clear">Clear pull</button></div></div>'+
'<div class="group"><button id="take">Use pull roster</button><button id="copyMarks">Use roster + casts</button><a href="#playerList">Player totals</a></div><p>Either option starts a new draft for the next attempt and closes the pull. Names and classes come from the log when available. Check roles and set DPS before locking.</p><div id="sources"></div></div>'+
'<section class="metrics" id="metrics"></section><div id="evidence"></div><div id="lab"></div><div class="card" id="sheet"></div><div id="pairs"></div>'+
'<div id="anchor"></div><section class="card" id="playerList"><div class="between"><h2>Player totals</h2><span id="count"></span></div><p id="scoreHelp"></p><div class="tablewrap"><table><thead id="h"></thead><tbody id="score"></tbody></table></div></section>'+
'<details class="card"><summary>Sources, assumptions and privacy</summary><p>The original seven use the same WoWSims benchmarks and four-minute target as the <a href="damage.html#setup">damage timeline</a>. My sim plan loads your browser’s latest saved sim settings. Uncalibrated custom melee do 25% before GO and zero during a Squall. Custom ranged retain 35% during a Squall. An event log can refine these defaults. The original schedule uses an 11-second interruption every 51 seconds. The raid clock editor can change this for up to ten minutes. Only recorded boss events establish actual mechanic times.</p>'+
'<p>Local files stay on this device. Direct API imports communicate with Warcraft Logs. A saved plan contains names, build snapshots, expected actions, settings and any paired damage summaries. It excludes the underlying log and credentials. You can use any roster for Chillhowl. The original shopping matrix and raid clock keep their seven assignments.</p></details>'+
'<footer>Chillhowl · Guild planner <a href="#">Back to top</a></footer>';
$('anchor').replaceWith(report);
// The end button from the shared report and the sim-plan button have distinct IDs.
report.querySelector('.scrub button').id='goEnd';
$('callback').textContent=location.origin+location.pathname;
let plan=seven(),lock=false,pull=null,attempts=[],who=-1,model,mix,a=0,b=240,position=240,follow=true,modified=false,serial=0;
const say=s=>$('message').textContent=s;
const tell=e=>say(e.message||String(e));
const ctrl=(id,fn)=>$(id).onclick=async()=>{try{await fn()}catch(e){tell(e)}};
const engine=makeTimeline({refresh(reset){if(reset)follow=true;draw()},seek,focus});
function inspect(i,t){
 const live=i>=0&&mix.people[i].actual!=null;
 if(pull)$('rosterView').value=live?'both':'plan';
 $('mode').value='rate';$('filter').value='';$('laneMode').value='script';
 engine.reset();focus(i);
 if(t!=null)seek(t);
 report.scrollIntoView({block:'start'});
}
function learn(fn){
 const next=structuredClone(plan);
 fn(next);const safe=checkPlan(next);
 if(!confirm('Create a new editable forecast with this sample and close the comparison? Your previously saved plan stays unchanged until you save again.'))return;
 plan=safe;modified=true;lock=false;attempts=[];serial++;setPull(null);
 $('lab').querySelector('.controlBody').open=true;
 $('lab').scrollIntoView({block:'start'});
 say('Updated a new draft. Test it with a different pull.');
}
function onLoad(builds,rows){
 if(lock||pull)throw Error('Clear the comparison and unlock this plan before applying builds.');
 const draft=structuredClone(plan),info=applyBuilds(draft,builds,rows);
 if(draft.autoSim)draft.members.forEach(m=>{if(m.build)m.build.stale=false});
 const next=checkPlan(draft);
 if((next.fit?.records.length??0)<(plan.fit?.records.length??0)&&!confirm('The new duties invalidate some historical pairs. Remove those pairs and apply these builds?'))return 'Left the current plan unchanged.';
 sims.invalidate();plan=next;modified=true;$('buildStatus').textContent='Using a local snapshot of the shared choices.';
 $('lab').querySelector('.controlBody').open=true;refresh();
 return info.applied+' builds and '+info.kits+' kits applied. '+(info.stale?info.stale+' changed kits require a new sim. ':'')+'Unconfirmed shopping lists use Team Player. Review Groups & DPS below.';
}
const local=new Set();
let loading=false,requesting=false,lastUpdate=0;
const buildUI=mountLoadout($('builds'),{initial:buildIndex,onLoad:(builds,rows)=>{
 const msg=onLoad(builds,rows);
 if(!msg.startsWith('Left')){
  if(builds.length===1)local.add(people.findIndex(p=>p.alias.toLowerCase()===builds[0].player));
  else local.clear();
 }
 return msg;
},onEdit(build,slot,rows){
 if(lock||pull||!enabled(plan))return;
 if(running($('sheet')))throw Error('Reset the raid clock to preview a new build.');
 const i=plan.members.findIndex(m=>m.slot===slot&&m.name===people[slot].name);
 if(i<0)throw Error('That character is not in this plan.');
 const draft=structuredClone(plan);
 const m=draft.members[i];
 m.duty=build.role;
 const row=(draft.shopping??rows)[slot];
 m.build={gear:build.gear,tier:row.tier,version:build.version,kitVersion:row.version,stale:false};
 const next=checkPlan(draft);
 if(next.fit.records.length<plan.fit.records.length&&!confirm('This duty changes which logs match the character. Drop their old samples from this draft?'))throw Error('Draft only. Duty change canceled.');
 local.add(slot);plan=next;modified=true;refresh();
},onKit(slot,rows,tier){
 if(!enabled(plan)||lock||pull)return;
 if(running($('sheet')))throw Error('Reset the raid clock before previewing a bracket.');
 change(p=>previewKit(p,slot,rows,tier));
},onPosted(slot){
 local.delete(slot);lastUpdate=0;syncTeam(true);
}});
const sims=mountSims($('autosim'),{current:()=>({plan,frozen:lock||!!pull}),render:refresh,change,buildUI,guard(busy){
 $('savePlan').disabled=busy;$('pin').disabled=busy||!!pull;
 for(const b of $('sheet').querySelectorAll('[data-run=pull],[data-run=prep]'))b.disabled=busy;
 $('metrics').setAttribute('aria-busy',String(busy));
 $('importLog').disabled=busy;
 $('lab').setAttribute('aria-busy',String(busy));
 if(busy)buildUI.waiting();
}});
async function syncTeam(force=false){
 if(requesting||lock||pull||!enabled(plan)||running($('sheet'))||!force&&(document.hidden||Date.now()-lastUpdate<2500))return;
 const seq=serial;
 const note=$('buildStatus');
 requesting=true;
 try{
  const data=await fetchTeam();
  if(lock||pull||seq!==serial||!enabled(plan)||running($('sheet')))return;
  const {builds,rows}=data;
  const next=refreshTeam(plan,builds,rows,local);
  if(next!==plan||loading){
   plan=next;buildUI.receive(data);loading=false;refresh();
  }
  note.textContent=builds.length+' of 7 builds posted · '+rows.filter(x=>x.tier!=null).length+' confirmed shopping lists. Live updates on. Missing builds use Armory gear and unconfirmed kits use Team Player.';
 }catch(e){
  if(lock||pull||!enabled(plan)||seq!==serial)return;
  note.textContent='Guild refresh unavailable. Using the last local choices. Unconfirmed kits use Team Player.';
  if(loading&&!plan.shopping)plan=refreshTeam(plan,[],cached(),local);
 }finally{
  requesting=false;lastUpdate=Date.now();
  if(loading){loading=false;refresh()}
 }
}
setInterval(()=>syncTeam(),25000);
window.addEventListener('focus',()=>syncTeam(true));
window.addEventListener('storage',e=>{if(e.key==='guild.chillhowl.roster.v1')syncTeam(true)});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncTeam()});
document.querySelector('.jumpbar').onclick=e=>{
 const id=e.target.dataset.panel;if(!id)return;
 const div=$(id);div.hidden=false;
 const fold=id==='pairs'?div.querySelector('[data-fold=example]'):div.querySelector('details');
 if(fold&&id!=='editor')fold.open=true;
 div.scrollIntoView({block:'start'});
};
const preset='guild.saved.v1';
const savedPlan=()=>{try{const p=JSON.parse(localStorage.getItem(preset));return p?{plan:checkPlan(p.plan),locked:p.locked===true}:null}catch{return null}};
function switchPlan(next,locked=false,edit=false){
 const safe=checkPlan(next);
 if(modified&&!confirm('Replace the current unsaved draft?'))return;
 sims.reset();local.clear();loading=false;$('buildStatus').textContent='';plan=safe;modified=false;lock=locked;pull=null;attempts=[];serial++;who=-1;follow=true;engine.reset();$('editor').hidden=!edit;$('rosterView').value='both';$('filter').value='';$('laneMode').value='script';$('mode').value='rate';say('');refresh();
}
function refresh(){
 model=guildModel(plan);mix=combine(plan,pull,model);
 const frozen=lock||!!pull;
 renderSheet($('sheet'),plan,model);
 renderRaid($('raidSettings'),plan,model,frozen,change);
 renderForecast($('lab'),plan,model,pull,mix,frozen,change,inspect);
 renderPairs($('pairs'),plan,model,pull,mix,frozen,change,learn);
 $('squall').disabled=!!plan.raid;$('squall').parentElement.hidden=!!plan.raid;
 $('squall').title=plan.raid?'Adjust individual Squalls in Tanks & potions.':'First planned Squall';
 $('fields').disabled=frozen;$('pin').disabled=!!pull;$('pin').textContent=pull?'Plan held for comparison':lock?'Unlock plan':'Lock plan';
 sims.update(plan,model,frozen,loading);
 $('planLabel').textContent=plan.title;
 $('addTarget').title='Switch to an equal split of the original 4-minute plan.';
 $('planSub').textContent=plan.members.length+' players · '+(pull?'Fixed for comparison':lock?'Locked in this browser':'Editable')+(modified?' · Unsaved':'')+(plan.from?' · Casts from '+plan.from:'');
 $('edit').textContent=frozen?'View plan':'Edit roster';
 $('draftName').value=plan.title;$('health').value=plan.c.hp;$('release').value=plan.c.go;$('squall').value=plan.c.first;
 $('members').innerHTML=plan.members.map((m,i)=>{
  const options=['melee','ranged','healer'].map(x=>'<option value="'+x+'" '+(m.slot===-1&&m.style===x?'selected':'')+'>Custom '+x+'</option>').join('')+
   people.map((p,j)=>'<option value="'+j+'" '+(j===m.slot?'selected':'')+' '+(plan.members.some((z,k)=>z.slot===j&&k!==i)?'disabled':'')+'>'+p.alias+' · '+p.role+'</option>').join('');
  return '<tr data-i="'+i+'"><td><input aria-label="Name '+(i+1)+'" data-key="name" maxlength="160" value="'+esc(m.name)+'"></td><td><input aria-label="Role '+(i+1)+'" data-key="role" maxlength="96" value="'+esc(m.role)+'"></td><td><select aria-label="Assignment '+(i+1)+'" data-key="slot">'+options+'</select></td><td><input aria-label="DPS '+(i+1)+'" type="number" step="any" min="0" max="20000" data-key="dps" value="'+(+m.dps.toFixed(2))+'"></td><td><button data-remove="'+i+'" '+(plan.members.length===1?'disabled':'')+'>Remove</button></td></tr>';
 }).join('');
 const old=$('actor').value;
 $('actor').replaceChildren(opt(-1,'Chillhowl'),...plan.members.map((m,i)=>opt(i,m.name)));
 $('actor').value=old!==''&&Number(old)<plan.members.length?old:'0';
 $('markCount').textContent=plan.marks.length+' additional casts';
 $('marks').innerHTML=plan.marks.map((m,i)=>'<div><span>'+clock(m.t)+' · '+esc(m.i===-1?'Chillhowl':plan.members[m.i].name)+' · '+esc(m.name)+'</span><button data-mark="'+i+'">Remove</button></div>').join('');
 $('mode').querySelector('option[value=activity]').disabled=!pull;
 $('loaded').hidden=!pull;$('attempt').hidden=attempts.length<=1;
 $('attempt').replaceChildren(...attempts.map((p,j)=>opt(j,'#'+(j+1)+' · '+(p.kill?'Kill':p.ended?'Wipe':'Partial')+' · '+clock(p.duration),p===pull)));
 $('rosterView').hidden=!pull;
 if(pull){
  const count=pull.actions.filter(x=>x.type==='cast').length;
  $('pullName').textContent=pull.start+' · '+clock(pull.duration);
  const warnings=[pull.inferred?'Inferred start.':'',pull.skipped?pull.skipped+' unreadable events.':'',pull.untimed?'Some events lack timestamps.':'',pull.actionsTruncated?'Cast history truncated.':'',pull.duration>600?'First ten minutes shown.':'',plan.fit?.records.some(r=>r.source===pull.start)?'This pull was used for calibration. Use a different fight for validation.':'',plan.from===pull.start?'This plan was copied from this attempt. Use a different pull for a fair comparison.':''];
  $('pullInfo').textContent=pull.roster.length+' players · '+num(count)+' cast records · '+pull.actions.filter(x=>x.type==='death'&&x.i>=0).length+' player deaths. '+warnings.join(' ');
  $('sources').innerHTML=pull.reference?'<p><a href="https://forever.warcraftlogs.com/reports/nvxPrGTLymYpHM9w?fight=9" target="_blank" rel="noreferrer">Warcraft Logs #9</a> · <a href="https://www.parseforge.gg/analyze/nvxPrGTLymYpHM9w?fight=9" target="_blank" rel="noreferrer">ParseForge casts</a> · <a href="https://wowforeverprogress.com/en/g/foundry/log/393240" target="_blank" rel="noreferrer">WoW Forever Progress</a></p><p>Dec 21 · Cast times rounded to whole seconds. We have fight averages and player casts, without per-hit damage or boss casts. The blue Squall bands are planned. ParseForge puts Clout’s death at 2:41, Progress at 2:42.</p>':'';
 }
 const seconds=pull?.duration,goal=model.kill;
 let stats=[['Players',plan.members.length,'In your plan'],['Target DPS',num(plan.c.hp/240),'For a 4:00 kill'],['Modeled kill',clock(goal),goal?'With these inputs':'No kill in ten minutes'],['Planned actions',num(model.marks.length),'Includes boss cues']];
 if(pull){
  const gap=goal==null?null:Math.round(seconds-goal),hp=seconds<=600?(100*(1-mix.values('plan',Math.ceil(seconds))/plan.c.hp)).toFixed(1)+'%':'—';
  stats=[['Plan',clock(goal),plan.members.length+' players'],[pull.kill?'Observed kill':pull.ended?'Wipe':'Partial',clock(seconds),pull.roster.length+' players'],[pull.kill?'Time difference':'Observed through',gap==null||!pull.kill?'—':Math.abs(gap)+'s',gap==null?'No modeled kill':!pull.kill?'Pull incomplete':gap<0?'Faster than plan':gap>0?'Slower than plan':'Same time'],['Plan HP at '+clock(seconds),hp,'From modeled damage']];
 }
 if(!pull&&model.fit){
  const {profiles}=model.fit;
  const n=profiles.filter(p=>p.count&&!p.proxy&&p.sim>0).length;
  stats=[['Players',plan.members.length,'Active roster'],['Personal data',n+' / '+plan.members.filter(m=>dutyOf(m)!=='healer').length,'Attackers with logs'],['Modeled kill',clock(goal),goal?'Current inputs':'Beyond ten minutes'],['Raid target',num(plan.c.hp/240),'DPS for 4:00']];
 }
 $('metrics').innerHTML=stats.map(([title,n,sub],i)=>'<div><small>'+title+'</small><b class="'+(i===1?'gold':'ice')+'">'+n+'</b><span>'+sub+'</span></div>').join('');
 evidence();
 $('focus').replaceChildren(opt(-1,'Full raid'),...mix.people.map((r,i)=>opt(i,r.alias,i===who)));
 if(who>=mix.people.length)who=-1;
 $('focus').value=who;draw();
}
function evidence(){
 const box=$('evidence');box.replaceChildren();if(!pull)return;
 if(!pull.reference){
  const cues=mix.timing.events.filter(x=>x.i===-1&&x.kind==='boss'&&x.p&&x.p.t<=pull.duration);
  const timeDelta=x=>x.actual?((x.actual.t-x.t>=0?'+':'')+(x.actual.t-x.t).toFixed(1)+'s'):'—';
  const asPercent=n=>n==null?'—':Math.max(0,100*(1-n/plan.c.hp)).toFixed(1)+'%';
  const rows=cues.map(x=>{
    const amount=x.actual&&pull.events.length&&!pull.inferred?pull.events.reduce((s,e)=>s+(e.t<=x.actual.t?e.damage:0),0):null;
    return '<tr><td>'+esc(x.name)+'</td><td>'+clock(x.t)+'</td><td>'+clock(x.actual?.t)+'</td><td>'+timeDelta(x)+'</td><td>'+asPercent(mix.values('plan',x.t))+'</td><td>'+asPercent(amount)+'</td></tr>';
  });
  box.innerHTML='<section class="card"><h2>Boss timing and estimated health</h2><p>'+cues.filter(x=>x.actual).length+' of '+cues.length+' planned boss cues matched. '+mix.people.filter(x=>x.plan!=null&&x.actual!=null).length+' players matched by name. Select Key actions below to inspect individual timing.</p>'+
   (rows.length?'<div class="tablewrap"><table><thead><tr><th>Mechanic</th><th>Plan</th><th>Pull</th><th>Delay</th><th>Plan HP</th><th>Pull HP</th></tr></thead><tbody>'+rows.join('')+'</tbody></table></div><p>HP is estimated from the configured starting health minus cumulative boss damage at each cue. Missing events, boss healing and different difficulty settings can skew it. A dash means no match or insufficient data.</p>':'<p>The attempt ended before the first planned mechanic.</p>')+'</section>';
  return;
 }
 const referenceWindows=raidWindows(plan.raid??defaultRaid(plan));
 if(![37,88,139].every((v,i)=>referenceWindows[i]?.at===v&&referenceWindows[i].end===v+11)){
  box.innerHTML='<p>Custom phase clock. The Foundry movement test uses the original 0:37, 1:28 and 2:19 windows. Choose Original seven and reopen the replay to see it.</p>';return;
 }
 const rows=movement(pull,37);
 const before=rows.reduce((x,y)=>x+y.before,0),during=rows.reduce((x,y)=>x+y.during,0);
 const first=pull.actions.find(x=>x.name==='Execute');
 const fit=plan.c.first===37?Array.from({length:13},(_,i)=>({offset:i-6,casts:movement(pull,37+i-6).reduce((n,x)=>n+x.during,0)})).sort((a,b)=>a.casts-b.casts)[0]:null;
 const offset=fit?' Shifting all three windows together by up to six seconds either way, the lowest count was <b>'+fit.casts+'</b> at <b>+'+fit.offset+'s</b>.':'';
 const drop=before&&during<before?' Activity fell <b>'+Math.round(100*(1-during/before))+'%</b>.':'';
 box.innerHTML='<section class="card insight"><div><h2>Did melee stop on schedule?</h2><p>Across '+rows.length+' planned Squalls, the three warriors and two rogues made a total of <b>'+before+'</b> boss-targeted casts in the preceding 11-second windows and <b>'+during+'</b> during the Squalls we predicted.'+drop+offset+' This measures player activity. Exact boss casts are unknown.</p>'+
 '<p>First Execute at <b>'+clock(first.t)+'</b>'+(model.execute==null?'':', versus <b>'+clock(model.execute)+'</b> planned')+'. Foundry used two Protection warriors and no paladin. Their kill came 13 seconds before the original handoff to Bongclam.</p>'+
 '<div class="group"><button data-ability="Taunt">Inspect Taunts</button><button data-ability="Execute">Inspect Executes</button><a href="#report">Full timeline ↓</a></div></div>'+
 '<div class="tablewrap"><table><thead><tr><th>Plan</th><th>Before</th><th>During</th><th>After</th></tr></thead><tbody>'+rows.map((x,j)=>'<tr><td><button data-window="'+(j+1)+'">S'+(j+1)+' · '+clock(x.t)+'</button></td><td>'+x.before+'</td><td>'+x.during+'</td><td>'+x.after+'</td></tr>').join('')+'</tbody></table></div></section>';
}
$('evidence').onclick=e=>{
 const btn=e.target.closest('button');if(!btn)return;
 const {window:n,ability}=btn.dataset;
 who=-1;$('focus').value='-1';$('rosterView').value='live';$('laneMode').value='cast';$('mode').value='activity';$('filter').value=ability||'';
 $('range').value=n?'Squall '+n+' + Smash':'Full fight';$('range').onchange();
 $('ledger').open=!!ability;
 (ability?$('ledger'):report).scrollIntoView({block:'start'});
};

const mode=()=>$('mode').value;
function metric(which,t){
 const live=which==='real',series=live&&mode()==='activity'?'activity':which;
 if(!live&&mode()==='activity')return null;
 const n=mix.values(series,t,who);
 if(n==null||mode()==='total')return n;
 const prev=Math.max(0,t-10);
 return (n-(prev?mix.values(series,prev,who):0))/(mode()==='rate'?Math.min(10,t)||1:1);
}
function draw(){
 const windows=raidWindows(plan.raid??defaultRaid(plan));
 const times={c:plan.c,model,pull,windows,windowEnd:Math.min(600,Math.max(240,Math.ceil(pull?.duration||0),Math.ceil(model.kill??600),Math.ceil(plan.marks.reduce((m,x)=>Math.max(m,x.t),0))))};
 [a,b]=engine.bounds(times);
 position=Math.max(a,Math.min(b,follow?Math.ceil(pull?.duration??model.kill??b):position));
 const w=$('plot').clientWidth||690;
 const step=[1,2,5,10,15,20,30,60,90,120,180,240,300,600].find(k=>k*w/(b-a)>62)||600;
 const ticks=[a];for(let t=a+step;t<b;t+=step)if((b-t)*w/(b-a)>45)ticks.push(t);ticks.push(b);
 let view=pull?$('rosterView').value:'plan';
 const lanes=[-1,...mix.people.flatMap((p,j)=>(view==='both'||view==='live'&&p.actual!=null||view==='plan'&&p.plan!=null)?[j]:[])];
 if(!lanes.includes(who)){$('focus').value=who=-1}
 const units=mode()==='activity'?'Casts / 10s':mode()==='rate'?'10s DPS':'Damage';
 const tooltip=t=>clock(t)+' · '+units+(mode()==='activity'?'':'\nPlan '+num(metric('plan',t)))+(pull?'\nPull '+num(metric('real',t)):'');
 $('actualKey').hidden=!pull||pull.castOnly&&mode()!=='activity';$('actualKey').textContent='┄  Pull';
 $('report').querySelector('.legend .ice').hidden=mode()==='activity';
 engine.render({...times,timing:mix.timing,roster:mix.people,pull:mix.live,who,a,b,lanes,ticks,graphLabel:units,tooltip,help:'P = planned. A = actual. Players pair by character name. Drag to zoom, choose a player or select an event. Green marks GO. The ability filter applies to event rows only.'+(pull?.castOnly?' Only player casts and deaths are available here.':'')});
 const plot=$('plot'),height=179,base=151;
 const x=t=>w*(t-a)/(b-a),ys=[];
 for(let t=a;t<=b;t++)ys.push([metric('plan',t),metric('real',t)]);
 const top=Math.max(2,...ys.flat().filter(v=>v!==null))*1.06;
 const y=v=>base-(base-22)*v/top;
 let svg='<svg viewBox="0 0 '+w+' '+height+'" aria-hidden="true">';
 for(const [ix,win] of windows.entries()){
  const t=win.at,i=ix+1;if(win.end<=a||t>=b)continue;
  const left=x(Math.max(t,a)),right=x(Math.min(win.end,b));
  svg+='<rect x="'+left+'" y="20" width="'+(right-left)+'" height="131" fill="#6d93bf" opacity=".20"/><text x="'+(left+right)/2+'" y="14" text-anchor="middle">S'+i+'</text>';
 }
 for(let j=0;j<5;j++)svg+='<path d="M0 '+y(top*j/4)+'H'+w+'" stroke="#829aba40"/><text x="-6" y="'+(y(top*j/4)+3)+'" text-anchor="end">'+num(top*j/4)+'</text>';
 for(const t of ticks)svg+='<text x="'+x(t)+'" y="173" text-anchor="'+(t===a?'start':t===b?'end':'middle')+'">'+clock(t)+'</text>';
 for(const j of [0,1]){
  const path=ys.flatMap((v,k)=>v[j]==null?[]:[(k?'L':'M')+x(a+k).toFixed(1)+' '+y(v[j]).toFixed(1)]).join('');
  if(path)svg+='<path stroke="'+(j?'#ffd182':'#84deff')+'" d="'+path+'" fill="none" stroke-linejoin="round" stroke-width="2.4" '+(j&&mode()!=='activity'?'stroke-dasharray="6 3"':'')+'/>';
 }
 plot.innerHTML=svg+'</svg>';plot.setAttribute('aria-label',units+' · '+clock(a)+' to '+clock(b));
 $('cursor').min=a;$('cursor').max=b;cursor();
 $('scoreHelp').textContent=pull?.castOnly?'DPS and HPS are whole-fight figures from the report. A dash means no published value. Casts count the selected range.':'Damage and casts cover the selected range. Unknown sources count toward raid damage only. Unmatched characters keep separate rows.';
 $('count').textContent=clock(a)+' – '+clock(b);
 $('h').innerHTML='<tr><th>Character</th><th>Role</th><th>Casts</th>'+(pull?.castOnly?'<th>Report DPS</th><th>Report HPS</th>':'<th>Plan dmg</th><th>Pull dmg</th>')+'<th>Deaths</th></tr>';
 const cells=(what,i)=>{const t=what==='plan'?b:Math.min(b,Math.ceil(pull?.duration||0)),v=mix.values(what,t,i);return v==null||t<a?null:v-(a?mix.values(what,a,i):0)};
 $('score').innerHTML=lanes.slice(1).map(i=>{
   const p=mix.people[i],q=p.actual!=null?pull.roster[p.actual]:null;
   const casts=q&&a<=Math.ceil(pull.duration)?mix.live.actions.filter(x=>x.type==='cast'&&x.i===i&&x.t>=a&&x.t<=b).length:null;
   const deaths=mix.live?.actions.filter(x=>x.type==='death'&&x.i===i&&x.t>=a&&x.t<=b).map(x=>clock(x.t));
   return '<tr><td><button data-focus="'+i+'">'+esc(p.alias)+'</button></td><td>'+esc(p.role)+'</td><td>'+num(casts)+'</td><td>'+num(pull?.castOnly?q?.dps:cells('plan',i))+'</td><td>'+num(pull?.castOnly?q?.hps:cells('real',i))+'</td><td>'+(deaths?.join(', ')||'—')+'</td></tr>';
 }).join('');
}
function cursor(){
 engine.cursor(position);$('moment').textContent=clock(position);$('cursor').value=position;
 const actual=metric('real',position),target=metric('plan',position);
 const moment=raidPhase(plan.raid??defaultRaid(plan),position);
 const bossState=model.kill!=null&&position>=model.kill?'Modeled kill':(moment.out?'Squall · ':'')+(plan.members[moment.tank]?.name||'Unassigned')+' tanks';
 const bossHP=Math.max(0,100*(1-sum(model.rows[position])/plan.c.hp)).toFixed(1);
 $('readout').textContent=(who===-1?'Raid':mix.people[who].alias)+' · '+$('mode').selectedOptions[0].text+' · '+(target!=null?'Plan '+num(target)+'  ':'')+(actual!=null?'Pull '+num(actual):pull?.castOnly&&mode()!=='activity'?'Pull damage unavailable':pull&&position>pull.duration?'After pull end':'')+' · Plan HP '+bossHP+'% · '+bossState;
}
function seek(t){follow=false;position=Math.max(a,Math.min(b,t));cursor()}
function focus(i){
 if(i>=0&&pull){
  const m=mix.people[i];
  if($('rosterView').value==='live'&&m.actual==null)$('rosterView').value='plan';
  if($('rosterView').value==='plan'&&m.plan==null)$('rosterView').value='live';
  if(m.actual==null&&mode()==='activity')$('mode').value='rate';
  if(m.plan==null&&pull.castOnly)$('mode').value='activity';
 }
 who=i;$('focus').value=i;draw()}
$('cursor').oninput=e=>seek(+e.target.value);
$('goEnd').onclick=()=>{follow=true;draw()};
$('mode').onchange=draw;$('rosterView').onchange=()=>focus(-1);
$('focus').onchange=e=>focus(+e.target.value);
$('score').onclick=e=>{if(e.target.dataset.focus==null)return;focus(+e.target.dataset.focus);report.scrollIntoView({block:'start'})};
window.addEventListener('resize',()=>{if(model)draw()});
function change(fn){
 if(lock||pull)return;
 try{
  const draft=structuredClone(plan);
  fn(draft);
  const next=checkPlan(draft);
  if((next.fit?.records.length??0)<(draft.fit?.records.length??0)&&!confirm('This roster change removes the affected player’s calibration records. Continue?')){refresh();return}
  const activation=!enabled(plan)&&enabled(next);
  plan=next;modified=true;who=-1;say('');refresh();
  if(activation)syncTeam(true);
  if(!enabled(next))$('buildStatus').textContent='Manual mode · shared edits paused.';
 }catch(e){tell(e);refresh();$('message').scrollIntoView({block:'center'})}
}
$('members').onchange=e=>change(p=>{
 const el=e.target,member=p.members[+el.closest('tr').dataset.i],k=el.dataset.key;
 if(k==='slot'){
   delete member.build;delete member.duty;delete member.partySims;const custom=isNaN(+el.value);member.slot=custom?-1:+el.value;
   if(custom)member.style=el.value;
   else{member.role=people[member.slot].role;member.dps=p.c.dps[member.slot];member.style=member.slot===6?'healer':member.slot===5?'ranged':'melee'}
 }else{
   member[k]=k==='dps'?+el.value:el.value;
   if(k==='dps'&&p.fit)p.fit.enabled=false;
   if(k==='name'||k==='role'){delete member.build;delete member.partySims;delete member.tankPct}
 }
});
$('members').onclick=e=>{if(e.target.dataset.remove!=null)change(p=>removeMember(p,+e.target.dataset.remove))};
$('marks').onclick=e=>{if(e.target.dataset.mark!=null)change(p=>p.marks.splice(+e.target.dataset.mark,1))};
$('draftName').onchange=e=>change(p=>p.title=e.target.value);
for(const [id,k] of [['health','hp'],['release','go'],['squall','first']])$(id).onchange=e=>change(p=>p.c[k]=e.target.valueAsNumber);
ctrl('add',()=>change(p=>{
 let i=p.members.length+1;while(p.members.some(x=>x.name==='Player '+i))i++;
 p.members.push({name:'Player '+i,role:'DPS',slot:-1,style:'melee',dps:0});if(p.raid)p.raid.potions.push([]);
}));
ctrl('addCast',()=>change(p=>{p.marks.push({i:+$('actor').value,name:$('spell').value,t:$('at').valueAsNumber});$('spell').value=''}));
ctrl('addTarget',()=>change(p=>{
 if(p.fit)p.fit.enabled=false;
 if(!p.members.some(x=>dutyOf(x)!=='healer'))throw Error('Choose at least one attacker.');
 let lo=0,hi=20000;
 for(let j=0;j<32;j++){
  const mid=(lo+hi)/2;p.members.forEach(x=>x.dps=dutyOf(x)==='healer'?0:mid);
  const k=guildModel(p).kill;if(k!=null&&k<=240)hi=mid;else lo=mid;
 }
 p.members.forEach(x=>x.dps=dutyOf(x)==='healer'?0:hi);
 if(Math.abs((guildModel(p).kill||0)-240)>1)throw Error('Check HP and roster. Unable to fit a four-minute target.');
}));
ctrl('edit',()=>{$('editor').hidden=false;$('editor').scrollIntoView({block:'start'})});
ctrl('closeEditor',()=>$('editor').hidden=true);
ctrl('pin',()=>{
 if(pull)return;
 localStorage.setItem(preset,JSON.stringify({plan,locked:!lock}));lock=!lock;modified=false;refresh();say(lock?'Plan locked and stored on this browser.':'Plan unlocked.');
});
ctrl('savePlan',()=>{
 const value={plan,locked:lock},link=document.createElement('a');
 link.download='Chillhowl-roster.json';link.href=URL.createObjectURL(new Blob([JSON.stringify({format:'guild-plan-v1',...value},null,2)],{type:'application/json'}));
 link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000);
 localStorage.setItem(preset,JSON.stringify(value));modified=false;refresh();say('Saved this plan locally. The file contains no raw combat log.');
});
ctrl('loadPlan',()=>$('saved').click());
$('saved').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 try{
  if(f.size>4*1024*1024)throw Error('Choose a saved plan below 4 MB.');
  const data=JSON.parse(await f.text());
  if(data.format==='chillhowl-v1')switchPlan(seven(data.c,data.script));
  else if(data.format==='guild-plan-v1')switchPlan(data.plan,data.locked===true,!data.locked);
  else throw Error('Choose a saved roster or WoWSims forecast file.');
 }catch(err){tell(err)}
};
ctrl('blank',()=>switchPlan({...seven(),title:'New Chillhowl plan',members:[{name:'Player 1',role:'Tank',slot:-1,style:'melee',dps:0}]},false,true));
ctrl('defaultPlan',()=>{
 const next=seven();next.fit=newFit();next.autoSim=true;
 const old=plan;switchPlan(next);if(old!==plan)syncTeam(true);
});
ctrl('latest',()=>{
 const sim=JSON.parse(localStorage.getItem('chill.forecast.2'));
 if(!sim)throw Error('Open the seven-player sim first, or use Original seven.');
 const p=seven(sim.c,sim.script);p.title='My seven-player sim';switchPlan(p,sim.locked===true);
});
ctrl('take',()=>switchPlan(fromPull(pull),false,true));
ctrl('copyMarks',()=>switchPlan(fromPull(pull,true),false,true));


function setPull(next){
 if(next&&sims.pending)throw Error('Let WoWSims finish or switch to manual DPS before comparing.');
 pull=next;who=-1;follow=true;engine.reset();$('editor').hidden=true;$('filter').value='';
 $('rosterView').value=next?(next.reference?'live':'both'):'plan';
 $('laneMode').value=next?'cast':'script';$('mode').value=next?.castOnly?'activity':'rate';
 refresh();
}
$('attempt').onchange=()=>setPull(attempts[+$('attempt').value]);
ctrl('clear',()=>{serial++;attempts=[];setPull(null);say('Pull cleared. Your plan is unchanged.')});
async function loadExample(){
 const id=++serial;
 say('Loading Foundry’s recorded casts…');
 const response=await fetch('./foundry.json?v=1');
 if(!response.ok)throw Error('Could not open the Foundry snapshot. Try again shortly.');
 const sample=foundry(await response.json());
 if(id!==serial)return;
 attempts=[sample];setPull(sample);say('');
}
ctrl('example',loadExample);
ctrl('importLog',()=>$('local').click());
$('local').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 const id=++serial,reader=createLogReader({discover:true}),decoder=new TextDecoder();
 try{
  const chunk=1024*1024;
  for(let off=0;off<f.size;off+=chunk){
   if(id!==serial)return;
   say('Reading combat log locally · '+Math.floor(100*off/f.size)+'%');
   reader.push(decoder.decode(await f.slice(off,off+chunk).arrayBuffer(),{stream:true}));
  }
  if(id!==serial)return;
  reader.push(decoder.decode());
  const results=reader.finish().filter(a=>a.roster?.length);
  if(!results.length)throw Error('No Chillhowl attempts with player events found. Choose a WoWCombatLog text file.');
  attempts=results;setPull(results.at(-1));say('Read '+results.length+' attempt'+(results.length===1?'':'s')+' from this device. The file stayed on your computer.');
 }catch(err){if(id===serial)tell(err)}
};
let listed=null;
function resetFights(){listed=null;$('fight').replaceChildren();$('loadFight').hidden=$('fight').hidden=true}
function authUI(){
 const signed=wcl.connected();
 $('authState').textContent=signed?'Connected to Warcraft Logs for this tab.':'You can also use Open WoW log without signing in.';
 $('signin').hidden=signed;$('disconnect').hidden=!signed;
}
ctrl('openWcl',()=>{$('wclBox').open=true;$('url').focus()});
$('url').oninput=()=>{serial++;resetFights()};
ctrl('connect',async()=>{
 if(modified&&!confirm('You have an unsaved draft. Continue sign-in and leave the draft behind?'))return;
 sessionStorage.setItem('guild.wcl.report',$('url').value);
 await wcl.connect($('publicId').value.trim());
});
ctrl('disconnect',()=>{serial++;wcl.disconnect();resetFights();sessionStorage.removeItem('guild.wcl.report');authUI();say('Disconnected. Use Clear pull to close the current fight.')});
ctrl('list',async()=>{
 resetFights();
 const {code,fight}=wcl.parseReport($('url').value);
 if(!wcl.connected()){
  authUI();
  if(code==='nvxPrGTLymYpHM9w'&&(fight==null||fight===9)){await loadExample();$('wclBox').open=false;return}
  throw Error('Connect a public Warcraft Logs client to read this report, or open your local combat log.');
 }
 const id=++serial;say('Looking for Chillhowl fights…');
 const fights=await wcl.listFights(code);
 if(id!==serial)return;
 if(!fights.length)throw Error('No Chillhowl fights in this report.');
 const chosen=fight==='last'||fight==null?fights.at(-1):fights.find(x=>x.id===fight);
 listed=code;
 $('fight').replaceChildren(...fights.map(f=>opt(f.id,'#'+f.id+' · '+(f.kill?'Kill':'Wipe')+' · '+clock((f.endTime-f.startTime)/1000),chosen===f)));
 $('fight').hidden=$('loadFight').hidden=false;
 say(chosen?'Select the attempt and choose Import fight.':'The requested fight was not a Chillhowl attempt. Choose one from the list.');
});
ctrl('loadFight',async()=>{
 if(!listed||wcl.parseReport($('url').value).code!==listed)throw Error('Choose Find fights for this report first.');
 const id=++serial;
 const fight=await wcl.readFight(listed,+$('fight').value,s=>{if(id===serial)say(s)});
 if(id!==serial)return;
 attempts=[fight];setPull(fight);$('wclBox').open=false;say('Imported from Warcraft Logs. Save a copy of the roster to build the next plan.');
});
async function start(){
 const params=new URLSearchParams(location.search),returning=params.has('code')||params.has('error');
 if(returning){
  $('wclBox').open=true;
  try{await wcl.resume();$('url').value=sessionStorage.getItem('guild.wcl.report')||'';sessionStorage.removeItem('guild.wcl.report');say('Signed in. Choose Find fights to read the report.')}catch(e){tell(e)}
 }
 authUI();
 const example=new URLSearchParams(location.search).get('guild')==='foundry'&&!returning;
 const saved=!example&&savedPlan();
 if(saved){plan=saved.plan;lock=saved.locked}
 const workspace=route.get('guild');
 if(!returning&&!lock&&!saved&&(workspace==='forecast'||buildIndex>=0)){
  plan.fit=newFit();plan.autoSim=true;
 }
 $('editor').hidden=example||lock||returning||workspace==='forecast'||buildIndex>=0;
 loading=!!(!lock&&!returning&&enabled(plan)&&!saved);
 if(loading)$('buildStatus').textContent='Checking shared builds and shopping lists…';
 refresh();
 if(example)await loadExample();
 if(!returning&&!lock&&enabled(plan))syncTeam(true);
 if(buildIndex>=0)$('builds').scrollIntoView({block:'start'});
 if(workspace==='forecast'&&location.hash==='#pairs'){$('pairs').querySelector('[data-fold=example]').open=true;$('pairs').scrollIntoView({block:'start'})}
}
start().catch(tell);

