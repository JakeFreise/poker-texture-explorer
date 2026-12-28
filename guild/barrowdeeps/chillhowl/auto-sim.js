import {jobFor,applies,source,iterations,version} from './sim-input.js?v=21';
import {scheduleSims} from './sim-queue.js?v=1';
import {people} from './projection.js?v=19';
import {newFit,dutyOf,setSim} from './calibrate.js?v=19';
import {blank} from './sync.js?v=pull5';
import {checkedShopping,applyBuilds,checkPlan} from './guild-plan.js?v=19';

const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>n.toFixed(1);
const labels={8956:'Oil',12450:'Flurry',13456:'Frost',13444:'Mana',13442:'Rage',250955:'Beast'};
export const jobsFor=p=>p.members.flatMap((m,i)=>{
 const job=jobFor(p,i);return job?[{...job,i}]:[];
});
export const enabled=p=>p.autoSim&&p.fit?.enabled;

// Only accept new posted gear when its version advances. Keep local draft
// gear and the raid leader's party and duty assignments across kit updates.
export function refreshTeam(plan,builds,rows,local=new Set()){
 const incoming=checkedShopping(rows);
 const next=structuredClone(plan);
 const known=plan.shopping??blank();
 const changed=!plan.shopping||incoming.some((row,i)=>row.version>known[i].version);
 const eligible=builds.filter(b=>{
  const slot=people.findIndex(x=>x.alias.toLowerCase()===b.player);
  const m=plan.members.find(m=>m.slot===slot&&m.name===people[slot]?.name);
  return m&&!local.has(slot)&&b.version>(m.build?.version??0);
 });
 if(!changed&&!eligible.length)return plan;
 const merged=rows.map((r,i)=>known[i].version>r.version||known[i].preview&&known[i].version===r.version?known[i]:r);
 const oldFit=structuredClone(plan.fit);
 applyBuilds(next,eligible,merged);
 next.fit=oldFit??newFit();
 for(const [i,m] of next.members.entries()){
  const before=plan.members[i];
  if(!applies(m)&&m.slot!==6)continue;
  const b=eligible.find(b=>b.player===people[m.slot].alias.toLowerCase());
  if(b&&!oldFit?.records?.length&&!before.duty)m.duty=b.role;
  else if(before.duty||b)m.duty=dutyOf(before);
  if(m.build)m.build.stale=false;
 }
 return checkPlan(next);
}
// Preview one bracket's default slots without writing to the guild.
export function previewKit(p,slot,shared,tier){
 const rows=structuredClone(p.shopping??shared);
 if(tier===null)rows[slot]=shared[slot];
 else rows[slot]={...shared[slot],tier,slots:{},preview:true};
 applyBuilds(p,[],rows);
}
export function applyBatch(plan,jobs){
 const expected=jobsFor(plan);
 if(expected.length!==jobs.length||expected.some((j,i)=>j.key!==jobs[i].key||j.i!==jobs[i].i))return false;
 for(const {i,result} of jobs){
   setSim(plan,i,result.error?0:result.dps);
   if(plan.members[i].build)plan.members[i].build.stale=!!result.error;
 }
 return true;
}
export function mountSims(el,{current,change,render,buildUI,guard}){
 el.className='card autosim';
 el.innerHTML='<div class="between"><div><div class="eyebrow">LOCAL SIMULATION</div><h2>WoWSims Forever</h2></div>'+
 '<div class="group"><label>Iterations <select id="simRuns" aria-label="WoWSims iterations">'+iterations.map(n=>'<option value="'+n+'">'+n+'</option>').join('')+'</select></label>'+
 '<button id="simAgain">Rerun</button><button id="autoToggle" type="button" aria-pressed="false">Auto-sim off</button></div></div>'+
 '<p role="status" id="simState"></p><progress max="6" value="0" aria-label="Simulation progress" hidden></progress>'+
 '<details><summary>Simulation inputs, uncertainty and casts</summary><div id="simResults"></div>'+
 '<p>Six individual runs use US PvP Armory snapshots, fixed talents and WoWSims rotations. Unchanged gear retains its known enchants. New items use base stats. Healing and unsupported characters need separate modeling.</p>'+
 '<p>Each run uses a stationary level 63 Beast in Barrow Deeps for 240s with 3,731 armor and default raid-target swings. The forecast then applies GO, Squalls, tank duties, Execute and any matched logs. It does not simulate threat, healing or survival.</p>'+
 '<p>Raid buffs follow WoWSims scope. Devotion and Mana Spring depend on party. Windfury and Strength of Earth are raid-wide. Assume full range, five camp buffs and planned blessings. A move can leave DPS unchanged.</p>'+
 '<p>± shows approximate 95% Monte Carlo error of the sim mean. Real pull variance and uncertainty in the log adjustment are additional. Casts show mean uses / planned uses in the reference run. Skipped items have no direct DPS credit.</p>'+
 '<p><a href="https://www.wowsims.com/forever/" target="_blank" rel="noreferrer">WoWSims Forever</a> · <a href="https://github.com/wowsims/forever" target="_blank" rel="noreferrer">Source</a> · <a href="wow/licenses.txt" target="_blank">Licenses</a> · '+version+'</p></details>';
 const $=k=>el.querySelector('#'+k);
 const state=$('simState'),bar=el.querySelector('progress'),toggle=$('autoToggle'),results=$('simResults');
 let last=[],problem='',waiting=false;
 const status=(text,warn=false)=>{
   state.textContent=text;state.classList.toggle('gold',warn);
 };
 function commit(jobs){
  const {plan,frozen}=current();
  if(!enabled(plan)||frozen||!applyBatch(plan,jobs))return;
  last=jobs;problem='';bar.hidden=true;

  render();
 }
 const queue=scheduleSims({
  create:()=>new Worker(new URL('./sim-worker.js?v=21',import.meta.url),{type:'module'}),
  catalog:items=>buildUI.catalog(items),commit,
  progress(done,total,s){
   bar.hidden=false;bar.max=total||1;bar.value=done;
   status((s==null?'Updating':('Simulating '+people[s].alias))+' · '+done+' / '+total+' complete. Forecast will refresh when ready.');
   guard(true);
  },
  fail(msg){problem=msg;bar.hidden=true;status(msg,true);guard(true)}
 });
 function reset(){last=[];problem='';queue.reset();results.replaceChildren();bar.hidden=true}
 function records(plan,model){
  if(!last.length){results.replaceChildren();return}
  results.innerHTML='<div class="tablewrap"><table><thead><tr><th>Attacker</th><th>WoWSims DPS</th><th>Fight DPS</th><th>Log samples</th><th>Reference casts · mean / planned</th></tr></thead><tbody>'+
   last.map(({i,slot,result:r,s})=>{
    if(r.error)return '<tr><td>'+people[slot].alias+'</td><td colspan="4" class="gold">'+esc(r.error)+'</td></tr>';
    const fit=model.fit?.profiles[i];
    const cast=Object.entries(s.timing).map(([id,times])=>esc(labels[id]||id)+' '+(r.casts[id]??0).toFixed(2)+' / '+times.length);
    return '<tr><td>'+people[slot].alias+'</td><td>'+fmt(r.dps)+' ± '+fmt(1.96*r.sd/Math.sqrt(r.n))+'</td><td class="ice">'+fmt(model.fit.totals[i])+'</td><td>'+(fit?.proxy?'Proxy':fit?.study?fit.study.n+' '+fit.study.spec:fit?.count||'None')+'</td><td>'+cast.join(' · ')+'</td></tr>';
   }).join('')+'</tbody></table></div>'+
   last.map(({slot,s,gear})=>'<details><summary>'+people[slot].alias+' · '+gear.filter(Boolean).length+' items · '+s.included.length+' consumables</summary>'+
    '<p>'+esc(source(slot))+'</p><p>Party buffs · '+(s.partyBuffs.devotionAura?'Devotion ':'')+(s.partyBuffs.manaSpringTotem?'Mana Spring':'')+(!Object.keys(s.partyBuffs).length?'None':'')+'</p>'+
    '<p>Included · '+esc(s.included.join(', ')||'None')+'</p><p>Skipped · '+esc(s.skipped.join(', ')||'None')+'</p></details>').join('');
 }
 function update(plan,model,frozen,loading=false){
  const on=!!enabled(plan);
  waiting=loading;
  el.hidden=!plan.members.some(applies);
  toggle.disabled=frozen;toggle.textContent=on?'Auto-sim on':'Auto-sim off';toggle.setAttribute('aria-pressed',String(on));
  $('simRuns').value=plan.samples??100;$('simRuns').disabled=frozen||!on;
  $('simAgain').disabled=frozen||!on||loading;
  buildUI.mode(on,frozen,plan.shopping);
  if(!on||frozen||loading){
   queue.stop();bar.hidden=true;guard(loading);
   if(!on||loading)results.replaceChildren();
   status(frozen?'Snapshot held. Changes to the team will not update this comparison.':loading?'Loading guild choices before simulating…':'Manual DPS. Enable Auto-sim to use gear, consumables and current party buffs.');
   return;
  }
  if(problem){guard(true);status(problem,true);return}
  const jobs=jobsFor(plan);
  queue.run(jobs);
  guard(queue.pending);
  if(queue.pending){results.replaceChildren();return}
  const errors=last.filter(j=>j.result.error);
  const paired=last.filter(j=>model.fit?.profiles[j.i]?.count&&!model.fit.profiles[j.i].proxy).length;
  const msg=errors.map(j=>people[j.slot].alias+' excluded · '+j.result.error).join(' ');
  const offhand=last.some(j=>j.slot===2&&!j.gear[15]);
  const trial=plan.shopping?.filter(r=>r.preview).map(r=>r.player)??[];
  const txt=(trial.length?'Local bracket preview · '+trial.join(', ')+'. ':'')+(last.length-errors.length)+' / '+jobs.length+' simulated · '+paired+' with personal logs. '+(plan.fit?.study?'Role estimates use measured Squall damage. ':!paired?'Using the encounter model and unpaired factor. ':'')+
   (offhand?'Alpaca has an empty off-hand. ':'')+msg;
  status(txt,errors.length>0);records(plan,model);buildUI.simulated(last);
 }
 toggle.onclick=()=>{reset();change(p=>{
  const on=enabled(p);p.autoSim=!on;
  if(!on){p.fit??=newFit();p.fit.enabled=true}
 })};
 $('simRuns').onchange=e=>{const n=+e.target.value;reset();change(p=>p.samples=n)};
 $('simAgain').onclick=()=>{reset();render()};
 return {update,reset,invalidate:()=>queue.invalidate(),get pending(){return queue.pending||!!problem||waiting}};
}
