import {applies} from './sim-input.js?v=3';
import {newFit,setSim,simFor,baseSim,labels,sum,dutyOf} from './calibrate.js?v=4';
import {defaultRaid,raidWindows,raidPhase} from './raid-cues.js?v=3';
import {groupOf} from './guild-plan.js?v=6';
import {people,readSim,defaults,simDps} from './projection.js?v=2';
import {tiers} from './plan.js?v=walls1';
const esc=s=>String(s??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const roles={tank:'Main tank',ot:'Off-tank',melee:'Melee DPS',ranged:'Ranged DPS',healer:'Healer'};
const opt=(v,label,yes)=>'<option value="'+v+'"'+(yes?' selected':'')+'>'+esc(label)+'</option>';
const sec=t=>t==null?'—':Math.floor(Math.round(t)/60)+':'+String(Math.round(t)%60).padStart(2,'0');
const pct=n=>n==null?'—':(100*n).toFixed(1)+'%';
const num=n=>n==null?'—':Math.round(n).toLocaleString('en-US');
const col=(s,v,h)=>'<div><small>'+s+'</small><b>'+v+'</b><span>'+h+'</span></div>';
const spark=(model,i)=>{
 const end=Math.max(1,Math.ceil(model.fit.duration)),vals=[];
 for(let t=0;t<end;t++)vals.push(model.rows[t+1][i]-model.rows[t][i]);
 const top=Math.max(1,...vals);
 const line=vals.map((x,j)=>(j===0?'M':'L')+(j*142/end).toFixed(2)+' '+(32-29*x/top).toFixed(2)).join('');
 return '<svg class="spark" viewBox="0 0 142 34" aria-hidden="true"><path d="'+line+'L142 34H0Z" fill="#65c9ef22"/><path d="'+line+'" fill="none" stroke="currentColor" stroke-width="1.65"/></svg>';
};
function health(plan,model,windows,pull,mix){
 const live=pull&&!pull.castOnly&&!pull.inferred&&pull.events.length>0;
 const end=Math.min(600,Math.max(30,Math.ceil(Math.max(model.kill??600,live?pull.duration:0)/30)*30));
 const x=t=>46+(t/end)*910,y=v=>20+145*Math.max(0,Math.min(1,v/plan.c.hp));
 let s='<svg viewBox="0 0 984 204" class="healthchart" role="img" aria-label="Chillhowl health remaining over elapsed time. See the checkpoint table for values.">';
 for(const [j,w] of windows.entries()){
  if(w.at>=end)break;
  s+='<rect x="'+x(w.at)+'" width="'+(x(Math.min(w.end,end))-x(w.at))+'" y="20" height="145" fill="#7298c3" opacity=".18"/><text text-anchor="middle" x="'+x((w.at+Math.min(end,w.end))/2)+'" y="14">S'+(j+1)+'</text>';
 }
 for(let v of [0,25,50,75,100]){
  const z=y((1-v/100)*plan.c.hp);
  s+='<path d="M46 '+z+'H956" stroke="#36475a"/><text x="39" y="'+(z+5)+'" text-anchor="end">'+v+'%</text>';
 }
 for(let t=0;t<=end;t+=end<=300?30:60)s+='<text text-anchor="middle" x="'+x(t)+'" y="190">'+sec(t)+'</text>';
 s+='<path stroke="#fa94c0" stroke-dasharray="4 6" d="M46 '+y(.8*plan.c.hp)+'H956"/>';
 const curve=(last,get,color)=>{
  let path='';
  for(let t=0;t<=Math.ceil(last);t++){
   const value=get(t); if(value!=null)path+=(t?'L':'M')+x(Math.min(last,t)).toFixed(2)+' '+y(value).toFixed(2);
  }
  return '<path d="'+path+'" fill="none" stroke="'+color+'" stroke-width="3.2" stroke-linejoin="round"/>';
 };
 s+=curve(model.kill??600,t=>sum(model.rows[t]),'#84deff');
 if(live)s+=curve(Math.min(600,pull.duration),t=>mix.values('real',t),'#ffd182');
 for(const v of [model.handoff,model.execute])if(v&&v<=end&&v<=(model.kill??600))s+='<circle r="4.5" cx="'+x(v)+'" cy="'+y(sum(model.rows[v]))+'" stroke="#162334" stroke-width="2" fill="'+(v===model.execute?'#ff95c5':'#89e7c7')+'"/>';
 return s+'</svg>';
}
function stages(plan,model,raid,windows,pull,mix){
 const end=model.kill??600,labels=[[0,'Pull'],[plan.c.go,'GO']];
 let prev=raid.opener;
 for(const [j,w] of windows.entries()){
  if(w.at>end)break;
  labels.push([w.at,'Squall '+(j+1)],[w.end,'Smash '+(j+1)]);
  if(w.tank!==prev&&w.lag)labels.push([w.end+w.lag,'Handoff']);
  prev=w.tank;
 }
 for(const w of model.defense?.walls??[])labels.push([w.at,'Shield Wall · ~'+w.stacks+' stacks']);
 if(model.twenty!=null)labels.push([model.twenty,'20% HP']);
 if(model.execute!=null)labels.push([model.execute,'Execute']);
 labels.push([end,model.kill==null?'Limit':'Kill']);
 const at=t=>{
  const n=Math.floor(t),before=sum(model.rows[n]),after=sum(model.rows[Math.ceil(t)]);
  return before+(after-before)*(t-n)/Math.max(.000001,Math.min(1,end-n));
 };
 const hh=t=>{
  if(!raid.start)return '';
  const [a,b]=raid.start.split(':').map(Number),sec=(a*3600+b*60+Math.round(t))%86400;
  return '<small>'+[Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(n=>String(n).padStart(2,'0')).join(':')+'</small>';
 };
 return labels.filter(([t])=>t<=end).sort((a,b)=>a[0]-b[0]).map(([t,label])=>{
  const tank=plan.members[raidPhase(raid,t).tank]?.name||'Open',dmg=at(t);
  const actual=pull&&!pull.castOnly&&!pull.inferred&&pull.events.length&&t<=pull.duration?mix.values('real',Math.floor(t)):null;
  return '<tr><td><button data-jump="'+Math.round(t)+'">'+esc(label)+'</button></td><td>'+sec(t)+hh(t)+'</td><td>'+esc(tank)+'</td><td class="ice">'+pct(Math.max(0,1-dmg/plan.c.hp))+'</td>'+(pull?'<td class="gold">'+pct(actual==null?null:Math.max(0,1-actual/plan.c.hp))+'</td>':'')+'<td>'+num(dmg)+'</td></tr>';
 }).join('');
}
export function renderForecast(el,plan,model,pull,mix,disabled,change,inspect){
 const enabled=!!model.fit,fit=plan.fit??newFit(),raid=model.raid??plan.raid??defaultRaid(plan),windows=raidWindows(raid);
 const ready=enabled?model.fit.profiles:[],n=ready.filter(p=>p.count&&!p.proxy&&p.sim>0).length;
 const attacks=plan.members.filter(m=>dutyOf(m)!=='healer').length;
 const unknown=ready.filter((p,i)=>p.sim===0&&dutyOf(plan.members[i])!=='healer').length;
 const proxies=ready.filter(p=>p.proxy).length,history=plan.fit?.records.length??0;
 const editor=el.querySelector('.controlBody')?.open??enabled;
 const details=el.querySelector('.stages')?.open??false;
 const altOpen=el.querySelector('.alternates')?.open??false;
 const parties=Array.from({length:Math.max(2,...plan.members.map(groupOf))},(_,j)=>j+1);
 const settings=el.querySelector('.assumptions')?.open??false;
 const numGroups=Array.from({length:8},(_,g)=>plan.members.filter((m,i)=>groupOf(m,i)===g+1).length);
 const warnings=numGroups.flatMap((n,j)=>n>5?['Group '+(j+1)+' has '+n+' players. Move someone before pull.']:[]);
 const flags=[raid.opener,...raid.phases.map(q=>q.tank)];
 if(flags.includes(-1))warnings.push('At least one tank assignment is open.');
 if(flags.some(i=>i>=0&&['healer','ranged'].includes(dutyOf(plan.members[i]))))warnings.push('Check the tank assigned to a ranged or healing role.');
 if(unknown)warnings.push(unknown+' attacker(s) have no current sim. Their modeled contribution is zero.');
 if(model.handoff&&model.kill!=null&&model.kill<model.handoff)warnings.push('Modeled kill precedes the last swap. The scheduled all-warrior burn will not happen.');
 const names=plan.members.map((m,i)=>opt(i,m.name,false)).join('');
 const members=plan.members.map((m,i)=>{
  const p=ready[i],name=esc(m.name),duty=dutyOf(m),group=groupOf(m,i),b=m.build;
  const badge=b?(b.stale?'Kit changed':(b.tier==null?'Unconfirmed kit':tiers[b.tier])+(b.gear.length?' · '+b.gear.filter(Boolean).length+' items':'')):'';
  const tag=duty==='healer'?'Healing':!p?'Plan':!p.sim?'No sim':p.proxy?'Proxy':p.study?p.study.spec+' · '+pct(p.factor)+' steady':p.count?p.traces+' traces · '+p.count+' pairs':'Unpaired';
  return '<tr><td><button type="button" data-show="'+i+'">'+name+'</button><small>'+esc(badge||m.role)+'</small></td>'+
   '<td><select aria-label="Group for '+name+'" data-setting="group" data-i="'+i+'">'+numGroups.map((_,g)=>opt(g+1,'G'+(g+1),g+1===group)).join('')+'</select></td>'+
   '<td><select data-i="'+i+'" aria-label="Role for '+name+'" data-setting="duty">'+Object.entries(roles).map(([r,l])=>opt(r,l,duty===r)).join('')+'</select></td>'+
   '<td><input aria-label="Sim for '+name+'" min="0" max="20000" type="number" step="any" data-setting="sim" data-i="'+i+'" value="'+(+simFor(plan,i).toFixed(2))+'" '+(duty==='healer'||m.partySims?.[group]!=null?'disabled':'')+'>'+(m.partySims?.[group]!=null?'<small>Party override</small>':'')+'</td>'+
   '<td>'+num(p?.logDps)+'<small>'+pct(p?.ratio)+'</small></td>'+
   '<td class="ice"><b>'+num(enabled?model.fit.totals[i]:model.rows.at(-1)[i]/(model.kill??600))+'</b><small class="'+(p?.proxy?'gold':'')+'">'+tag+'</small></td>'+
   '<td>'+(enabled?'<button data-show="'+i+'" aria-label="View '+name+' damage">'+spark(model,i)+'</button>':'—')+'</td></tr>';
 }).join('');
 const mode=enabled?(n||proxies||fit.study?'Sim + logs':'Sim only'):'Original plan';
 const summary=enabled?n+' of '+attacks+' attackers paired with personal logs'+(proxies?' · '+proxies+' proxy':'')+(fit.study?' · '+ready.filter(p=>p.study).length+' use spec data':'')+' · '+(+fit.fallback.toFixed(2))+'% for remaining sims':'Uses the active DPS set in Edit roster. The original seven are paced for 4:00.';
 const active=model.kill??600;
 el.innerHTML='<div class="card lab"><div class="between"><div><h2>'+mode+'</h2><p>'+summary+'</p></div>'+
 '<div class="group"><button id="toggleFit" '+(disabled?'disabled':'')+' class="'+(enabled?'':'primary')+'">'+(enabled?'Use plan DPS':'Use sims + logs')+'</button><a href="#report">Fight timeline</a></div></div>'+
 (warnings.length?'<p class="gold">'+warnings.join(' ')+'</p>':'')+
 '<details class="controlBody" '+(editor?'open':'')+'><summary>Players, groups and damage · '+plan.members.length+' players</summary>'+
 '<fieldset '+(disabled?'disabled':'')+'><div class="group"><label>Fallback % <input type="number" min="0" max="200" step="any" data-setting="fallback" value="'+(+fit.fallback.toFixed(2))+'"></label>'+
 '<button type="button" id="targetFit">Use original 4:00 factor</button><select id="fitPlayer" aria-label="Sim recipient">'+names+'</select><button id="fitLoad">Import WoWSims result</button><input hidden id="fitFile" type="file" accept=".json,.txt,.log"></div></fieldset>'+
 '<div class="tablewrap"><table><thead><tr><th>Player</th><th>Party</th><th>Duty</th><th>Sim now</th><th>Logged<br>Log / sim</th><th>Fight DPS</th><th>Damage over time</th></tr></thead><tbody>'+members+'</tbody></table></div>'+
 '<p>Click a name to inspect the timeline. Each small chart has its own DPS scale. The log ratio is time-weighted. Changing a sim activates the forecast. Auto-sim uses the current party. Switch it off for manual results and party overrides. Changing duty clears the previous fit for that player.</p>'+
 '<p>Auto-sim uses the raid’s buff providers. The original benchmarks use separate default buffs. A healer contributes zero modeled DPS.</p>'+
 '<details class="alternates" '+(altOpen?'open':'')+'><summary>Party-specific sims and tank DPS</summary><p>Enter WoWSims results for each party’s buffs. Switching a player between parties uses that party’s result. A blank uses their base sim. Replacing the base sim clears that player’s overrides. Tank % is relative to normal DPS while holding the boss. The main tank’s sim already includes tank gear.</p><div class="tablewrap"><table><thead><tr><th>Player</th><th>Base sim</th>'+parties.map(j=>'<th>G'+j+' sim</th>').join('')+'<th>Tank %</th></tr></thead><tbody>'+
 plan.members.map((m,i)=>dutyOf(m)==='healer'?'':'<tr><td>'+esc(m.name)+'</td><td>'+num(baseSim(plan,i))+'</td>'+parties.map(j=>'<td><input data-setting="party" data-group="'+j+'" data-i="'+i+'" type="number" step="any" min="0" max="20000" aria-label="Group '+j+' sim for '+esc(m.name)+'" placeholder="Base" value="'+(m.partySims?.[j]??'')+'"></td>').join('')+'<td><input data-setting="tankPct" data-i="'+i+'" type="number" step="any" min="0" max="150" aria-label="Tank percent for '+esc(m.name)+'" placeholder="'+(dutyOf(m)==='tank'?100:m.slot===3?plan.c.ret:plan.c.ot)+'" value="'+(m.tankPct??'')+'"></td></tr>').join('')+'</tbody></table></div></details>'+
 '<details class="assumptions"  '+(settings?'open':'')+'><summary>Model and damage by phase</summary>'+
 '<p>Each sample keeps the sim from the day of the pull. We divide boss damage by that sim and by the modeled exposure on the old clock. Each new second uses the current sim times a single phase rate. A fight average sets the scale. Event logs also shape the phases, with eight seconds of model weight per observed phase. Totals are normalized back to the observed damage. Movement is counted once. For spec estimates, Squall shows an 11s average before tank and Execute modifiers. Return covers six seconds after Smash.</p>'+
 '<p>Check the WoWSims inputs above for excluded items. The simulation does not model every custom ability or threat check. The model treats Squalls as timed events, and gates the coordinated burn on both 20% HP and threat after the last planned handoff.</p>'+
 (enabled?'<div class="tablewrap"><table><thead><tr><th>DPS</th>'+labels.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+ready.map((p,i)=>'<tr><td>'+esc(plan.members[i].name)+'</td>'+p.rates.map((r,j)=>'<td>'+num(dutyOf(plan.members[i])==='healer'?0:r*p.sim)+'<small>'+(p.seconds[j]?Math.round(p.seconds[j])+'s logged':p.study&&j===3?'11s average':p.study?'Spec model':'Modeled')+'</small></td>').join('')+'</tr>').join('')+'</tbody></table></div>':'')+'</details></details>'+
 '<p role="status" id="fitNotice"></p></div>'+
 '<section class="card lab"><div class="between"><h2>Chillhowl health</h2><div class="group"><span class="ice">Plan</span>'+(pull&&!pull.castOnly?'<span class="gold">Pull</span>':'')+'<span class="shade">Squall</span><span class="burnLabel">20% HP</span></div></div>'+
 '<div class="statsline">'+col('Raid DPS',num(sum(model.rows.at(-1))/active),model.kill?'Through kill':'First 10 minutes')+col('20% HP',sec(model.twenty),'Health threshold')+
 col('Last swap',model.handoff?sec(model.handoff):'—',model.handoff?(model.handoff<active?pct(Math.max(0,1-sum(model.rows[model.handoff])/plan.c.hp))+' HP':'Outside fight'):'No swap')+col('Group Execute',sec(model.execute),'After threat lead')+'</div>'+
 '<div class="tablewrap">'+health(plan,model,windows,pull,mix)+'</div>'+
 '<details class="stages" '+(details?'open':'')+'><summary>HP, tanks and damage at each transition</summary><div class="tablewrap"><table><thead><tr><th>Event</th><th>Time</th><th>Tank</th><th>HP</th>'+(pull?'<th>Pull HP</th>':'')+'<th>Raid damage</th></tr></thead><tbody>'+stages(plan,model,raid,windows,pull,mix)+'</tbody></table></div></details></section>';
 el.querySelectorAll('[data-setting]').forEach(x=>x.disabled=disabled||x.disabled);
 const activate=p=>{p.fit??=newFit();p.fit.enabled=true};
 const fail=e=>el.querySelector('#fitNotice').textContent=e.message;
 const sel=el.querySelector('#fitPlayer'),file=el.querySelector('#fitFile');
 el.querySelector('#fitLoad').onclick=()=>file.click();
 file.onchange=async()=>{
  const f=file.files[0],i=+sel.value,m=plan.members[i];if(!f)return;
  try{
   if(f.size>32*1024*1024)throw Error('Select a result under 32 MB.');
   const text=await f.text(),s=m.slot;
   let values;
   if(s>=0&&people[s].name===m.name){
    values=readSim(text,s).map(x=>({i:plan.members.findIndex(a=>a.slot===x.i&&a.name===people[x.i].name),dps:x.dps})).filter(x=>x.i!==-1);
   }else{
    const obj=JSON.parse(text),result=obj.result??obj;
    const units=(result.raidMetrics??result.raid_metrics)?.parties.flatMap(a=>a.players??[])??[];
    values=units.flatMap(u=>{const j=plan.members.findIndex(v=>v.name.toLowerCase()===u.name?.toLowerCase());return j<0?[]:[{i:j,dps:u.dps?.avg}]});
   }
   if(!values.length)throw Error('No sim means matched roster names. Check the exported results.');
   if(!el.contains(file))return;
   change(p=>{activate(p);for(const x of values)setSim(p,x.i,x.dps)});
  }catch(e){fail(e)}
 };
 el.querySelector('#toggleFit').onclick=()=>{if(!enabled)el.querySelector('.controlBody').open=true;change(p=>{activate(p);p.fit.enabled=!enabled})};
 el.querySelector('#targetFit').onclick=()=>change(p=>{activate(p);delete p.fit.study;p.fit.fallback=defaults().dps[0]/simDps[0]*100});
 if(enabled&&plan.autoSim){
  for(const field of el.querySelectorAll('[data-setting=sim],[data-setting=party]'))if(applies(plan.members[+field.dataset.i]))field.disabled=true;
  el.querySelector('#fitLoad').disabled=true;
  el.querySelector('#fitLoad').title='Turn off Auto-sim before importing manual DPS.';
 }
 for(const field of el.querySelectorAll('[data-setting]'))field.onchange=()=>{
  const i=+field.dataset.i,k=field.dataset.setting;
  if(!field.checkValidity()||field.value===''&&!['party','tankPct'].includes(k)){fail(Error('Check this input.'));return}
  change(p=>{
   if(k==='group'){p.members[i].group=+field.value;return}
   activate(p);
   if(k==='party'){
    const m=p.members[i],j=field.dataset.group;
    m.partySims??={};
    if(field.value==='')delete m.partySims[j];else m.partySims[j]=+field.value;
   }
   if(k==='tankPct'){
    if(field.value==='')delete p.members[i].tankPct;
    else p.members[i].tankPct=+field.value;
   }
   if(k==='fallback')p.fit.fallback=+field.value;
   if(k==='sim')setSim(p,i,+field.value);
   if(k==='duty'){p.members[i].duty=field.value;setSim(p,i,0)}
  });
 };
 el.querySelectorAll('[data-show]').forEach(b=>b.onclick=()=>inspect(+b.dataset.show));
 el.querySelectorAll('[data-jump]').forEach(b=>b.onclick=()=>inspect(-1,+b.dataset.jump));
}
