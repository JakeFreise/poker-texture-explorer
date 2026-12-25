import {kills,recent,estimates,studyIds,timing,applyTiming} from './squalls.js?v=3';
import {defaultRaid,raidWindows,raidPhase} from './raid-cues.js?v=3';
import {newFit,sum,forecast} from './calibrate.js?v=4';

const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const fmt=n=>n.toFixed(1);
const time=t=>t==null?'—':Math.floor(Math.round(t)/60)+':'+String(Math.round(t)%60).padStart(2,'0');
const pct=x=>fmt(100*x)+'%';
const obs=k=>k.windows.map(([a,b])=>fmt(a/1000)+' → '+(b?fmt(b/1000):'kill')).join('  ·  ');
const url=k=>'https://forever.warcraftlogs.com/reports/'+k.code+'?fight='+k.fight;
const opt=(id,label,selected)=>'<option value="'+id+'" '+(selected?'selected':'')+'>'+label+'</option>';
const card=(title,value,sub)=>'<div><small>'+title+'</small><b>'+value+'</b><span>'+sub+'</span></div>';
function bars(s){
 const row=(label,v)=>'<td><b>'+pct(v)+'</b><div class="decay" title="'+label+'"><i style="width:'+Math.min(100,90*v).toFixed(2)+'%"></i></div></td>';
 return '<tr><td>'+s.spec+'<small>'+s.n+' samples</small></td><td>'+pct(s.whole)+'</td><td class="ice">'+pct(s.normal)+'</td>'+row('First 3s',s.early)+row('Rest of Squall',s.late)+row('Return',s.back)+'<td>'+fmt(17-3*s.early-8*s.late-6*s.back)+'s</td></tr>';
}
function trace(el,log){
 const text=el.querySelector('#traceSource');
 text.innerHTML=log?'<a href="'+url(log)+'" target="_blank" rel="noreferrer">Log #'+log.fight+'</a> &nbsp; '+obs(log)+' s. Only observed starts and completed Smashes are copied.':'Median clock · First cast '+timing.first.toFixed(2)+'s, repeat '+timing.repeat.toFixed(2)+'s, Smash after '+timing.length.toFixed(2)+'s.';
}
// Hold each simulated mean fixed and change only when movement and swaps occur.
export function clockRange(plan){
 if((plan.raid?.phases.length??4)!==4||plan.members.length!==7||!plan.fit?.enabled)return null;
 const sample=recent.map(log=>{
  const p={...plan,c:{...plan.c}};
  applyTiming(p,log);
  const m=forecast(p);
  if(m.kill==null||!m.handoff||m.handoff>600)return null;
  return {hp:Math.max(0,1-sum(m.rows[m.handoff])/p.c.hp),burn:m.execute==null?0:m.kill-m.execute};
 });
 if(sample.some(x=>!x))return null;
 const range=k=>[Math.min(...sample.map(x=>x[k])),Math.max(...sample.map(x=>x[k]))];
 return {hp:range('hp'),burn:range('burn')};
}
export function renderSqualls(el,p,model,frozen,change){
 const raid=model.raid??p.raid??defaultRaid(p),active=!!model.fit;
 const study=active&&p.fit?.study,mode=study||'off';
 const open=el.querySelector('details')?.open;
 const saved=el.querySelector('#traceSelect')?.value||'median';
 const profiles=Object.values(estimates[study||studyIds[0]]);
 const n=model.fit?.profiles.filter(x=>x.study&&x.sim>0).length||0;
 const at=t=>t<=600?Math.max(0,1-sum(model.rows[t])/p.c.hp):0;
 const cuts=raidWindows(raid).filter(w=>w.at<(model.kill??600));
 const cue=cuts.slice(0,6).map((w,j)=>{
  const finished=w.end<(model.kill??600);
  return '<div><small>S'+(j+1)+' &nbsp; '+time(w.at)+' → '+(finished?time(w.end):'kill')+'</small><b>'+pct(at(w.at))+' → '+(finished?pct(at(w.end)):'0%')+'</b><small>'+(finished?esc(p.members[raidPhase(raid,w.end).tank]?.name||'Unassigned'):'Before Smash')+'</small></div>';
 }).join('');
 const loss=model.fit?.profiles.map((x,i)=>{
  if(!x.study||!x.sim)return '';
  const net=model.fit.totals[i],cost=model.fit.movementLoss[i]/model.fit.duration;
  return '<tr><td>'+esc(p.members[i].name)+'</td><td>'+fmt(x.sim)+'</td><td>'+pct(x.factor)+'</td><td>'+fmt(net+cost)+'</td><td class="gold">'+fmt(cost)+'</td><td class="ice">'+fmt(net)+'</td></tr>';
 }).join('');
 const list=[533,624,781].map(h=>'<optgroup label="~'+h+'k HP · '+(h===533?'recent':'earlier')+'">'+kills.filter(k=>k.hp===h).map(k=>opt(k.code,fmt(k.windows[0][0]/1000)+'s first · '+time(k.ms/1000)+' kill · '+k.code.slice(0,4),saved===k.code)).join('')+'</optgroup>').join('');
 const swap=model.handoff,range=clockRange(p);
 const title=mode==='off'?'Study off':n+' using spec data';
 el.innerHTML='<div class="between"><div><div class="eyebrow">CHILLHOWL &nbsp; / &nbsp; 19 RECENT KILLS</div><h2>Squall forecast</h2></div><a href="#report">Fight timeline</a></div>'+
 '<div class="statsline qstats">'+card('Modeled kill',time(model.kill),model.kill?Math.round(p.c.hp/model.kill).toLocaleString('en-US')+' raid DPS':'Beyond 10 min')+
 card('Last planned swap',swap?time(swap):'—',swap?at(swap)>0?pct(at(swap))+' HP':'After kill':'No swap')+
 card('Warrior burn',time(model.execute),model.execute?'After 20% and threat':'No window yet')+
 card('Calibration',title,study?'Personal logs take priority':'Manual or personal factors')+'</div>'+
 (cue?'<div class="qphases">'+cue+'</div>':'')+
 (range?'<p class="qrange"><b>Across 19 recent clocks</b> &nbsp; '+range.hp.map(pct).join('–')+' HP at the last swap · '+range.burn.map(x=>Math.round(x)).join('–')+'s for the warrior burn. Same sim means, with missing Squalls projected.</p>':'')+
 '<fieldset class="qform" '+(frozen?'disabled':'')+'><label>DPS without personal logs<select id="studyMode">'+opt('full-1','Logs · 4 min full kit',mode==='full-1')+opt('pull-1','Logs · visible pull buffs',mode==='pull-1')+opt('off','Manual fallback',mode==='off')+'</select></label>'+
 '<label>Try a different clock<select id="traceSelect">'+opt('median','Median · 41s first',saved==='median')+list+'</select></label><button type="button" id="setTrace">Apply clock</button></fieldset>'+
 '<p id="traceSource"></p><p class="small">Follow the assigned swaps and wait for Smash during movement. Pull-relative potion times stay fixed. Clocks round to seconds and extend missing casts with the median. <b>Watch the boss</b> · first Squall ranged from '+fmt(timing.early)+' to '+fmt(timing.late)+'s.</p>'+
 '<details '+(open?'open':'')+'><summary>How much damage survives each Squall?</summary>'+
 (loss?'<div class="qloss"><h3>Damage lost to movement</h3><div class="tablewrap"><table><thead><tr><th>Player</th><th>Sim DPS</th><th>Steady / sim</th><th>Without movement</th><th>Lost DPS</th><th>Fight DPS</th></tr></thead><tbody>'+loss+'</tbody></table></div><p>Only players using the spec estimates are shown. The comparison holds fight length, GO, tank duties and Execute fixed. Lost DPS includes the return from each Squall. Steady efficiency also reflects buffs and raid composition.</p></div>':'')+
 '<h3>Damage in the logs</h3><p>46 performances · 41 Squalls · 38 Smashes · 3 kills mid-channel. Damage is split at successful casts. The first 3 seconds, remaining channel and 6 seconds after Smash are measured separately.</p>'+
 '<div class="tablewrap" tabindex="0" role="region" aria-label="DPS by Squall phase"><table><thead><tr><th>Spec</th><th>Fight / sim</th><th>Steady / sim</th><th>First 3s</th><th>To Smash</th><th>Return</th><th>Lost per cycle</th></tr></thead><tbody>'+profiles.map(bars).join('')+'</tbody></table></div>'+
 '<p>Fight / sim is descriptive. These are phase averages. Log curves also vary the rate within each phase. The forecast starts with the median steady DPS factor outside Squall and recovery. We normalize Fury for the historical 20% burn, then use the new plan’s GO, tank duties and Execute timing. Phase percentages are relative to steady damage, pooled by time after dividing by each player’s sim. Lost time is equivalent full-output seconds over an 11s Squall and 6s return.</p>'+
 '<p>The full-kit reference uses a stationary 240s sim. Visible pull buffs uses the logged duration and identified buffs, leaving out timed items. Both use the guild’s raid support and preset rotations. Group composition, player choices and unmodeled effects also affect these ratios. The estimates are for ten-player wins lasting 1:34–3:08. No recent kill reached Squall 4, so we project its timing. In a test holding out one guild at a time, the full-kit model missed Fury fight DPS by 107 on average, versus 105 using one whole-fight ratio. The phase model adds timing detail without a proven improvement in total DPS accuracy.</p>'+
 '<p>Fury data comes from dual wielders. No Protection or Holy sample was fitted. Personal pairs and selected proxies override the spec estimate. Manual fallback keeps the old movement rules. Timing choices cover all 51 kills, sorted by boss health and first cast. Only the latest health group informs the DPS estimates.</p>'+
 '<p><a target="_blank" rel="noreferrer" href="https://talentbuilds.com/wowforever/raid-analyser">Warcraft Logs via TalentBuilds</a> · <a target="_blank" rel="noreferrer" href="https://github.com/wowsims/forever">WoWSims Forever</a></p></details>';
 const clock=el.querySelector('#traceSelect'),selected=()=>kills.find(x=>x.code===clock.value);
 clock.onchange=()=>trace(el,selected());clock.onchange();
 el.querySelector('#studyMode').onchange=e=>{
  const v=e.target.value;
  change(plan=>{
   plan.fit??=newFit();
   if(v==='off')delete plan.fit.study;
   else{plan.fit.enabled=true;if(!plan.fit.study)plan.fit.temporal=true;plan.fit.study=v}
  });
 };
 el.querySelector('#setTrace').onclick=()=>{
  const log=selected();
  change(plan=>applyTiming(plan,log));
 };
}

