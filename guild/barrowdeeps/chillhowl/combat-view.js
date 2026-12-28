import {P} from './studio-events.js?v=32';
import {timeInput} from './fight-time.js?v=28';
import {tankers,gearContext} from './combat-plan.js?v=28';
import {optionalSpells,rotationOptions,spellState} from './combat-rotations.js?v=21';
import {gearPanel} from './studio-gear.js?v=28';
import {damageFactor,canWall} from './combat-damage.js?v=19';

const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const n=x=>Number.isFinite(x)?Math.round(x).toLocaleString('en-US'):'—';
const signed=x=>(Math.round(x)>0?'+':'')+n(x);
const fmt=t=>Math.floor(Math.round(t)/60)+':'+String(Math.round(t)%60).padStart(2,'0');
const color=i=>'var(--'+P[i].color+')';
const button=(act,label,cls='link',attr='')=>'<button type="button" data-act="'+act+'" class="'+cls+'" '+attr+'>'+label+'</button>';
const select=(field,label,options,value)=>'<select class="field" data-combat="'+field+'" aria-label="'+esc(label)+'">'+
 options.map(([k,text])=>'<option value="'+k+'"'+(value===k?' selected':'')+'>'+esc(text)+'</option>').join('')+'</select>';
const action=i=>i===3?'Judgement':'Taunt';
export function roleSwitch(i,role){
 return '<div class="choose cb-switch" role="group" aria-label="'+P[i].name+' setup">'+['dps','tank'].map(r=>
  button('combatRole:'+r,r==='dps'?'DPS set':'Tank set','','aria-pressed="'+(role===r)+'"')).join('')+'</div>';
}
export function combatBuild(plan,i,role,catalog,run,busy){
 const b=plan.combat.builds[i],pick=b[role],tank=role==='tank';
 const options=rotationOptions(i,role),chosen=options.find(r=>r.id===pick.rotation);
 const choices=(pick.order??optionalSpells(i,role,pick.rotation).map(s=>s.id)).map(id=>spellState(i,id,{talentsString:plan.talents?.[i],noShield:!!run&&!busy&&!(tank?run.tank:run)?.hasShield}));
 const gear=gearContext(plan,i,role);
 const item=id=>id?esc(catalog?.find(x=>x[0]===id)?.[1]??'Item #'+id):'Empty';
 const stat=(label,x)=>'<div><span>'+label+'</span><b>'+n(x)+'</b></div>';
 const bench=tank?run?.tank:run;
 const noShield=!busy&&bench&&!bench.hasShield,warning=tank&&noShield;
 return '<div class="cb-build stack">'+roleSwitch(i,role)+
  (tank&&i!==0&&b.gear[15]===12602?'<span class="tiny">Suggested shield setup · Edit any slot below.</span>':'')+
  '<div class="cb-weapons"><b>'+item(gear.gear[i][14])+'</b><span>'+item(gear.gear[i][15])+'</span></div>'+
  (warning?'<p class="tiny glow">No shield equipped.'+(i===3?'':' Shield Block and Shield Wall are unavailable.')+'</p>':'')+
  '<label>Rotation'+select('rotation',P[i].name+' '+role+' rotation',options.map(o=>[o.id,o.label]),chosen.id)+'</label>'+
  '<p class="tiny">'+chosen.description+'</p>'+
  '<div class="cb-spells" role="group" aria-label="Enabled rotation abilities">'+choices.map(s=>
   '<label><input type="checkbox" data-combat="spell:'+s.id+'"'+(s.reason?' disabled title="'+esc(s.reason)+'"':!pick.disabled.includes(s.id)?' checked':'')+'>'+s.label+'</label>').join('')+'</div>'+
  '<div class="cb-bench"><div class="tiny">'+(busy?'Updating benchmarks…':tank?'Tank · Boss facing player':'DPS · Attacking from behind')+'</div>'+
  '<div class="cb-values">'+stat('DPS',bench?.dps)+stat('TPS',bench?.tps)+stat('HP',bench?.maxHp)+
  (tank?stat('Melee DTPS',bench?.meleeDtps)+stat('Armor',bench?.armor)+stat('Block %',bench?.block):'')+'</div>'+
  '<div class="tiny">Stationary 240s · Shared talents</div></div>'+
  gearPanel(i,gear,catalog)+
  button('combatCopy',tank?'Copy equipment from DPS set':'Copy equipment from tank set')+'</div>';
}

export function combatAssignments(plan,m,ui,busy){
 if(!plan.combat)return '<section class="panel cb-controls solo"><div class="apart wrap"><b>Saved handoff plan</b><div class="row wrap">'+
  button('combatEnable','Keep handoffs &amp; enable builds','btn')+button('combatSolo','Start solo','btn gold')+'</div></div>'+
  '<p class="tiny">Keep the existing pickup rule or start with Jaketroll alone. Both options enable separate DPS and tank builds and let you add taunts.</p></section>';
 const list=m.plannedTaunts,rule=plan.combat.rule,auto=rule!=='custom';
 const choices=[['solo','Solo · Jaketroll'],['finish','Jaketroll → Bongclam'],...(list.length?[['custom','Custom timings']]:[]),['hp','Theythem → Bongclam · 20% HP'],['third','Theythem → Bongclam · Smash 3'],['last','Theythem → Bongclam · 30s + threat']];
 const selector=select('rule','Tank plan',choices,auto?rule:list.length?'custom':'solo');
 const finish=rule==='finish'?'<label class="row tiny cb-finish">Bongclam takes over <input '+timeInput+' class="field" data-combat="finishSeconds" value="'+fmt(plan.combat.finishSeconds??1)+'" aria-label="Time before projected kill in seconds or m:ss"> before kill</label>':'';
 const active=ui.track?.kind==='tank'?ui.track.index:ui.track?null:m.events[ui.focus]?.pickup+1;
 const opener='<div class="cb-open"><b>0:00</b>'+button('tankWindow:0','Jaketroll','link','style="color:'+color(0)+'" aria-pressed="'+(active===0)+'"')+'<span>Pull</span></div>';
 const row=(r,j)=>{
  const {i,at}=r,tip=P[i].name+' '+action(i),lead=m.tauntThreat[j]?.leadAfter;
  const late=at>=(m.raw.kill??600);
  const storm=m.squalls.some(t=>at>=t&&at<t+11);
  const msg=late?'After fight end':storm?'During Squall':at+plan.secure>=(m.raw.kill??600)?'Kill before threat check':ui.needsResim&&!busy?'Resim to check threat':busy?'Updating…':!m.threatReady||lead==null?'No threat check':signed(lead)+' threat at +'+plan.secure+'s';
  return '<div class="cb-pick'+(active===j+1?' cb-active':'')+'">'+
   '<label><input '+timeInput+' class="field" data-combat="at:'+j+'" value="'+at+'" aria-label="'+esc(tip)+' seconds or m:ss from pull"></label>'+
   select('owner:'+j,'Tank at '+fmt(at),tankers.filter(k=>k!==(list[j-1]?.i??0)&&k!==list[j+1]?.i).map(k=>[k,P[k].name+' · '+action(k)]),i)+
   button('combatRemove:'+j,'×','cb-clear','aria-label="Remove '+esc(tip)+' at '+fmt(at)+'"')+
   '<div class="cb-meta">'+button('combatFocus:'+j,fmt(at))+'<span class="'+(late||storm||(!busy&&lead<0)?'glow':'tiny')+'">'+msg+'</span></div></div>';
 };
 return '<section class="panel cb-controls solo" id="cb-assignments"><div class="apart wrap"><div class="row wrap"><h2>Tank assignments</h2>'+selector+finish+'</div>'+
  '<div class="row wrap"><label class="row tiny">Threat check '+select('secure','Threat check',[2,3,4,5,6,8,10].map(k=>[k,k+'s']),plan.secure)+'</label>'+
  button('combatAdd',list.length?'+ Add pickup':'+ Add taunt','btn gold')+'</div></div>'+
  '<div class="cb-picks">'+opener+list.map(row).join('')+
  (!list.length?'<div class="tiny">'+(finish?'No projected pickup. Jaketroll keeps the boss.':'Solo through the fight. Add a taunt for Theythem or choose Jaketroll → Bongclam for a direct handoff.')+'</div>':'')+'</div>'+
  (ui.combatError?'<div role="alert" class="bad">'+esc(ui.combatError)+'</div>':'')+
  (list.length?'<p class="tiny">'+(finish?'The finish follows the projected kill. '+(m.kill-list[0].at!==plan.combat.finishSeconds?'Closest available timing · '+(m.kill-list[0].at)+'s before kill. ':''):'')+
   (auto?'Editing a pickup pins it to the pull. ':'')+'Drag a pickup or enter seconds or m:ss. '+(list.some(r=>r.i===3)?'Bongclam’s pickup is assumed even if he is behind on threat.':'Warrior Taunt matches the highest threat.')+'</p>':'')+
  '</section>';
}
export function combatMetrics(plan,m,data,baseline,busy,compact=false,pending=false){
 const compare=baseline?.combatTotals;
 const active=m.assignments.filter(a=>a.end>a.at);
 const time=i=>active.filter(a=>a.i===i).reduce((s,a)=>s+a.end-a.at,0);
 const delta=(v,old)=>{
  if(!Number.isFinite(v)||!Number.isFinite(old)||busy||Math.round(v)===Math.round(old))return '';
  return '<small>'+signed(Math.round(v)-Math.round(old))+'</small>';
 };
 const stat=(v,old)=>'<td>'+n(v)+delta(v,old)+'</td>';
 const row=i=>{
  const dt=time(i);
  const threat=!busy&&m.threatReady?m.threatGenerated[i]:null;
  const taken=busy?null:data?.taken[i];
  const edit=button('combatBuild:'+i,P[i].name,'link','style="color:'+color(i)+'" title="Edit '+P[i].name+' gear and rotation"');
  const warning=m.events.find(e=>e.i===i&&e.name==='Shield Wall'&&e.t!=null&&e.t<m.kill&&!canWall(m,i,e.t));
  return '<tr><th scope="row">'+edit+'</th><td>'+n(dt)+'s</td>'+stat(m.rates[i],compare?baseline.rates[i]:null)+
   stat(threat,compare?.tps[i])+stat(taken,compare?.taken[i])+
   stat(busy?null:m.combatResults[i]?.meleeDtps,compare?.dtps[i])+
   '<td>'+(busy||!dt?'—':'×'+damageFactor(m,i).toFixed(2))+'</td></tr>'+
   (!busy&&warning?'<tr><td class="cb-alert glow" colspan="7">'+P[i].name+' has no shield at '+fmt(warning.t)+'. Shield Wall skipped.</td></tr>':'');
 };
 return '<section class="cb-results"><div class="apart wrap"><h3>Tank results</h3><div class="row wrap">'+
  (busy?'<span class="tiny">'+(pending?'Resim to update':'Calculating…')+'</span>':button('view:survival',data.losses+' / 100 modeled wipes →','link'))+
  (compact?'':button('pin','Pin baseline','link',busy?'disabled':''))+'</div></div>'+
  (!busy&&active.some(a=>damageFactor(m,a.i)>1.5)?'<p class="tiny glow">These builds take over 50% more melee damage than the reference during at least one assignment. The wipe estimate is sensitive to that comparison.</p>':'')+
  '<div class="cb-scroll"><table><thead><tr><th>Build</th><th>On boss</th><th>DPS</th><th>TPS</th><th>HP lost</th><th title="Stationary tank benchmark, melee only">Tank DTPS</th><th>Melee</th></tr></thead><tbody>'+
  tankers.map(row).join('')+'</tbody></table></div>'+
  '<p class="tiny">DPS and generated threat per second cover the full forecast. An early wipe can reduce average HP lost. Tank DTPS measures melee damage per second in the stationary tank run. Melee is the ratio to Jaketroll’s starting tank set. Bitter Cold follows the target of each sampled stack gain. '+(compare?'Signed changes compare with the pinned run.':'')+'</p>'+
  '<details><summary>How tank changes are modeled</summary><p>Each pickup switches both players’ equipment and rotation instantly. Full gear changes are hypothetical. WoWSims runs each role separately with the same talents. Rage, mana and cooldowns do not carry between the two benchmarks.</p>'+
  '<p>Tank damage and threat follow the active build and logged movement. Warrior Taunt matches the highest attacker threat. Judgement adds no free threat. HP lost counts effective damage through death, wipe or kill, averaged across 100 pulls. The check compares the incoming tank to the highest other attacker. A negative lead warns of risk, but the assigned tank still takes the hits.</p>'+
  '<p>Melee shows the incoming damage multiplier relative to Jaketroll’s starting shield setup. We scale historical swings using the WoWSims melee damage per second ratio. Spell hits retain logged resistance. Each Bitter Cold stack adds 2% to Rime Slam and Blizzard. The replay checks shields at Shield Wall cast time.</p></details></section>';
}
