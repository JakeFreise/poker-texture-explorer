import {tankCards} from './tank-plan.js?v=1';
import {people} from './projection.js?v=2';
import {defaultRaid,raidWindows,raidPhase} from './raid-cues.js?v=3';
import {forecast,sum} from './calibrate.js?v=4';

const sec=t=>t==null?'—':Math.floor(Math.round(t)/60)+':'+String(Math.round(t)%60).padStart(2,'0');
const hp=v=>v==null?'—':v.toFixed(1)+'%';
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const player=(p,s)=>p.members.findIndex(x=>x.slot===s);
export function threshold(p,m,f){
 const target=p.c.hp*(1-f),i=m.rows.findIndex(row=>sum(row)>=target);
 if(i<1)return null;
 const start=sum(m.rows[i-1]);
 return i-1+(target-start)/(sum(m.rows[i])-start)*Math.min(1,(m.kill??600)-(i-1));
}
function inRange(raid,from,until){
 if(until==null||from==null||until<=from)return 0;
 return until-from-sum(raidWindows(raid).map(q=>Math.max(0,Math.min(until,q.end)-Math.max(from,q.at))));
}
export function swaps(plan){
 const base=plan.raid??defaultRaid(plan);
 if(base.phases.length!==4||[0,1,3].some(i=>player(plan,i)<0)||!plan.fit?.enabled)return [];
 const variant=(id,title,slots,lag=0)=>{
  const raid={...base,auto20:id==='twenty',opener:player(plan,0),phases:base.phases.map((w,j)=>({...w,tank:player(plan,slots[j]),lag:j===2?lag:0}))};
  const p={...plan,raid},m=forecast(p);
  const hpAt=m.handoff==null||m.kill!=null&&m.handoff>=m.kill?null:100*(1-sum(m.rows[m.handoff])/p.c.hp);
  return {id,title,raid,m,hpAt,melee:inRange(m.raid,m.execute,m.kill)};
 };
 const normal=variant('four','Smash 4',[0,1,0,3]);
 const rows=[variant('two','Smash 2',[0,3,3,3]),variant('three','Smash 3',[0,1,3,3])];
 // Keep the OT on the boss after Smash 3 until the HP call. Select
 // the first whole second at or below 30%, only inside the third return.
 const waiting=variant('wait','Wait',[0,1,1,3]);
 const t30=threshold(plan,waiting.m,.30);
 if(t30!=null&&Math.ceil(t30)>base.phases[2].end&&Math.ceil(t30)+base.secure<base.phases[3].at)
  rows.push(variant('hp','30% HP',[0,1,3,3],Math.ceil(t30)-base.phases[2].end));
 rows.push(variant('twenty','20% HP · Walls',[0,1,1,3]),normal);
 return rows;
}
export function renderSwaps(el,plan,model,frozen,change){
 const choices=swaps(plan),raid=plan.raid??defaultRaid(plan);
 el.hidden=!choices.length;
 if(el.hidden){el.replaceChildren();return}
 const ret=plan.members[player(plan,3)];
 const t20=model.twenty,begin=model.kill==null?null:Math.max(0,model.kill-30);
 const out=begin!=null&&raidPhase(raid,begin).out;
 const active=r=>!!r.auto20===!!raid.auto20&&raid.opener===r.opener&&raid.phases.every((v,i)=>r.phases[i].tank===v.tank&&r.phases[i].lag===v.lag);
 const table=choices.map(({title,id,raid:r,m,hpAt,melee})=>{
  const selected=active(r);
  return '<tr class="'+(selected?'selected':'')+'"><td><b>'+title+'</b></td><td>'+sec(m.handoff)+'</td><td>'+hp(hpAt)+'</td><td>'+(m.kill==null||hpAt==null?'—':Math.round(m.kill-m.handoff)+'s')+'</td><td>'+sec(m.execute)+'</td><td>'+(m.kill==null?'—':Math.round(melee)+'s')+'</td><td>'+sec(m.kill)+'</td><td><button type="button" data-try="'+id+'" aria-label="Try '+title+'" '+(selected||frozen?'disabled':'')+'>'+(selected?'Active':'Try')+'</button></td></tr>';
 }).join('');
 const names=plan.members.map(m=>people[m.slot]?.name===m.name?people[m.slot].alias:m.name);
 const details=tankCards(model.defense,names,t=>100*(1-sum(model.rows[Math.floor(t)])/plan.c.hp));
 const wishes=model.marks.filter(a=>a.name==='Death Wish'&&a.i===player(plan,2));
 el.innerHTML='<div class="between"><div><div class="eyebrow">TANK ROTATION</div><h2>When should '+esc(names[player(plan,3)])+' take over?</h2></div><a href="#damageCurves">Damage curves</a></div>'+
 details+
 '<div class="swapStats"><div><small>20% boss HP</small><b>'+sec(t20)+'</b> '+(t20!=null&&model.kill?Math.round(model.kill-t20)+'s left':'')+'</div>'+
 '<div><small>Final 30 seconds start</small><b>'+sec(begin)+'</b> '+(begin==null?'':out?'During Squall':'Outside Squall')+'</div>'+
 '<div><small>Death Wish · Fury DPS</small><b>'+(wishes.map(a=>sec(a.t)).join(' · ')||'—')+'</b></div></div>'+
 '<p>The 20% plan recalculates the swap after every DPS change. Hold through Smash 3 if above 20%. If the HP call falls in Squall or too late to check threat, wait for Smash. The 30% option sets a fixed delay when it fits before Squall 4.</p>'+
 '<div class="tablewrap"><table><thead><tr><th>Pickup</th><th>Time</th><th>HP</th><th>Time tanking</th><th>Execute</th><th>In melee</th><th>Kill</th><th>Plan</th></tr></thead><tbody>'+table+'</tbody></table></div>'+
 '<p>“In melee” counts seconds outside Squall after all three warriors are cleared to Execute. This comparison holds current sim means fixed and assumes '+(ret.tankPct??plan.c.ret)+'% Ret DPS while tanking. Trying a row changes tank assignments and pickup delays in your draft, then refreshes the sims if enabled. Survival and threat are untested.</p>'+
 '<p>Death Wish lasts 30s with a 3 min cooldown. Cues assume GO first, then the next available melee window. The sim already includes cooldown use, so the markers add no extra damage. The coordinated Execute gate applies to all three warriors here. Free Fury warriors may be able to Execute sooner if threat permits. Check <a href="#sheet">Run sheet</a> for individual reminders.</p>';
 for(const b of el.querySelectorAll('[data-try]'))b.onclick=()=>{
  if(frozen)return;
  const option=choices.find(x=>x.id===b.dataset.try);
  change(p=>{p.raid=structuredClone(option.raid)});
 };
}

