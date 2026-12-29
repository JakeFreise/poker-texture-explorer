import {coldEvidence} from './cold-data.js?v=20';
import {compareCold,meanStacks,swapExample} from './cold-comparison.js?v=28';
import {exposureBatch,raidHealth} from './survival.js?v=32';
import {studioPlan,studioForecast,studioJobs} from './studio-model.js?v=35';
import {buildInput,mapEvents,P} from './studio-events.js?v=32';
import {tankers} from './combat-plan.js?v=28';

const number=x=>Math.round(x).toLocaleString('en-US');
const fmt=t=>Math.floor(Math.round(t)/60)+':'+String(Math.round(t)%60).padStart(2,'0');
const count=x=>x.toFixed(2);
const button=(action,label)=>'<button type="button" class="btn" data-act="'+action+'">'+label+'</button>';
const palette=['ice','gold',null,'pal'];
const evidence=coldEvidence;
export function coldNotes(){
 return '<p><a href="https://foreverhead.com/spell/1302609/bitter-cold" target="_blank" rel="noreferrer">Bitter Cold · 1302609</a> lasts until cancelled. In '+evidence.pulls+' kills we found '+evidence.applications+' stack gains. One player kept their stacks through a '+(evidence.maxGapMs/1000).toFixed(1)+'s gap. Both removals coincided with death.</p>'+
 '<p>The replay samples '+evidence.modeledApplications+' gains from complete melee phases. Only swings linked to an application add a stack. A blocked hit can still apply one. A taunt moves future swings to the new tank. Each tank keeps their own stacks during Squall and while off the boss.</p>'+
 '<p>The spell text names Rime Slam. Logged Blizzard hits follow the same +2% per stack. We divide out the original target’s bonus, apply the new target’s bonus, then resolve Wall, potions and shields. The highest logged count was '+evidence.maxStacks+'. Higher counts extend the same rate beyond the sample.</p>'+
 '<p>We compared 197 melee swings on the same targets at 5–9 and 15+ stacks in 12 pulls. After adjusting for armor, blocks, crits and defensive effects, median melee damage changed by −0.2%. A 2% bonus per stack would predict +19.7%. We leave melee unchanged.</p>'+
 '<p>In <a href="https://forever.warcraftlogs.com/reports/Q1Z3mX4G2Tt8zRVb?fight=4&amp;type=damage-taken" target="_blank" rel="noreferrer">fight 4 on Warcraft Logs</a>, the same paladin took 964 melee damage at 4 stacks (0:15.064) and 963 at 20 stacks (1:53.755). Both hits had 7,442 armor and 90 blocked.</p>';
}

// A solo draft previews a short two-taunt rotation. Once pickups exist,
// compare the exact edited schedule with solo, retaining every other edit.
// Avoid replacing the Studio model, pinned baseline or active saved draft.
let alternate;
function reference(plan,results,local,taunts){
 const draft={...plan,mode:'hp',combat:{...plan.combat,taunts,rule:'custom'}};
 const key=JSON.stringify(draft);
 if(alternate?.key===key&&alternate.results===results&&alternate.local===local)return alternate;
 const sim=studioPlan(buildInput(draft));
 const m=mapEvents(draft,sim,studioForecast(sim,results));
 m.jobs=studioJobs(sim);
 const batch=exposureBatch(m,raidHealth(results),draft.survival,local);
 alternate={key,results,local,m,batch};
 return alternate;
}

function chart(solo,swap,clock,stats){
 const {end}=stats;
 const slots=tankers.filter(i=>i===0||clock.assignments.some(a=>a.i===i));
 const series=[...slots.map(i=>[swap,i,P[i].name,palette[i]]),[solo,0,'Solo','dim']];
 const cap=Math.max(10,Math.ceil(Math.max(stats.solo.rows[0].stacks,...slots.map(i=>stats.plan.rows[i].stacks))/10)*10);
 const x=t=>(Math.min(t,end)*600/end).toFixed(1),y=n=>(96-92*n/cap).toFixed(2);
 const lanes=clock.assignments.slice(1).filter(a=>a.at<end&&a.i!==0).map(a=>
  '<rect x="'+x(a.at)+'" y="4" width="'+(x(a.end)-x(a.at))+'" height="92" fill="var(--'+palette[a.i]+')" opacity=".12"/>').join('');
 const paths=series.map(([batch,i,label,color])=>{
  let d='M0 96';
  for(let t=1;t<end;t++)d+=' H'+x(t)+' V'+y(meanStacks(batch.rolls,i,t));
  const last=meanStacks(batch.rolls,i,end-1e-9);
  return '<path d="'+d+' H600 V'+y(last)+'" vector-effect="non-scaling-stroke" fill="none" stroke="var(--'+color+')" stroke-width="2"'+(batch===solo?' stroke-dasharray="4 4"':'')+'><title>'+label+' · '+count(last)+' stacks</title></path>';
 }).join('');
 const legend=series.map(([batch,i,label,c])=>'<span style="color:var(--'+c+')"><i'+(batch===solo?' class="bc-dash"':'')+'></i>'+label+'</span>').join('');
 return '<div class="bc-chart"><div class="bc-key tiny">Mean stacks'+legend+'</div>'+
  '<div class="bc-lines"><div class="bc-y">'+[cap,cap/2,0].map(n=>'<span>'+n+'</span>').join('')+'</div>'+
  '<svg viewBox="0 0 600 100" preserveAspectRatio="none" role="img" aria-label="Bitter Cold stacks over time. Shading marks other tanks’ assignments."><path d="M0 4H600 M0 50H600 M0 96H600" fill="none" stroke="var(--edge)"/>'+lanes+paths+'</svg></div>'+
  '<div class="bc-x">'+[0,.25,.5,.75,1].map(v=>'<span>'+fmt(end*v)+'</span>').join('')+'</div></div>';
}

function damageRows({solo,plan},other){
 const a=solo.rows[0],b=plan.rows[0];
 const row=(label,l,r,format=number)=>{
  const missing=l==null||r==null;
  const delta=missing?0:(format===count?Math.round((r-l)*100)/100:Math.round(r)-Math.round(l));
  return '<tr><th scope="row">'+label+'</th>'+(missing?'<td>—</td><td>—</td><td>—</td>':
   '<td>'+format(l)+'</td><td>'+format(r)+'</td><td class="'+(delta>0?'bad':delta<0?'success':'muted')+'">'+(delta>0?'+':'')+format(delta)+'</td>')+'</tr>';
 };
 return '<div class="cb-scroll"><table class="bc-totals"><thead><tr><th>Jaketroll</th><th>Solo</th><th>'+other+'</th><th>Change</th></tr></thead><tbody>'+
  row('End stacks',a.stacks,b.stacks,count)+row('Extra from stacks',a.extra,b.extra)+row('Incoming',a.total,b.total)+
  row('HP lost',a.hp,b.hp)+row('Wipes / 100',solo.wipes,plan.wipes)+'</tbody></table></div>';
}
function breakdown({solo,plan},other,clock){
 const rows=tankers.filter(i=>i===0||clock.assignments.some(a=>a.i===i)).map(i=>
  [[solo,'Solo'],[plan,other]].map(([s,label])=>{
   const r=s.rows[i];
   return '<tr><th scope="row">'+P[i].name+' · '+label+'</th><td>'+count(r.stacks)+'</td>'+
    [r.melee,r.slam,r.blizzard,r.extra,r.total,r.hp].map(x=>'<td>'+(x==null?'—':number(x))+'</td>').join('')+'</tr>';
  }).join('')).join('');
 return '<div class="cb-scroll"><table><thead><tr><th>Tank · Plan</th><th>Stacks</th><th>Melee</th><th>Rime Slam</th><th>Blizzard</th><th>From stacks</th><th>Incoming</th><th>HP lost</th></tr></thead><tbody>'+rows+'</tbody></table></div>';
}

export function coldView(m,data,plan,results,local,pending=false){
 if(!m.assignments)return '';
 const preview=!m.plannedTaunts.length,example=preview?swapExample(m):[];
 const heading='<div class="row wrap"><h2>Bitter Cold</h2><span class="tiny">+2% per stack · Rime Slam &amp; Blizzard</span></div>';
 const start='<section class="panel solo cb-results bc-panel" id="bc-compare">';
 if(pending)return start+heading+'<div class="tiny">Resim to update Bitter Cold stacks and damage.</div></section>';
 if(!example||!data?.batch)return start+heading+'<p class="tiny">'+(!example?'Add a taunt before the kill to compare it with solo tanking.':'Waiting for tank benchmarks…')+'</p></section>';
 const alt=reference(plan,results,local,example);
 const solo=preview?data.batch:alt.batch,swap=preview?alt.batch:data.batch,clock=preview?alt.m:m;
 const stats=compareCold(solo,swap),{end}=stats;
 const other=preview?'12s swap':'Plan';
 const handoff=clock.assignments.find(a=>a.i!==0&&a.at<end);
 const back=handoff&&clock.assignments.find(a=>a.i===0&&a.at>handoff.at&&a.at<end);
 const one=m.plannedTaunts.length===1&&m.plannedTaunts[0].i===1&&m.plannedTaunts[0].at+12<end;
 const action=preview?button('combatSwap','Apply 12s swap'):one?button('combatReturn','Taunt back after 12s'):button('view:survival','Inspect HP →');
 const retained=handoff?count(meanStacks(swap.rolls,0,handoff.at)):null;
 const resume=back?count(meanStacks(swap.rolls,0,back.at)):null;
 const note=!handoff?'No pickup occurs before the comparison ends.':
  P[handoff.i].name+' takes over at '+fmt(handoff.at)+' with Jaketroll at '+retained+' stacks. '+
  (back?'Jaketroll returns at '+fmt(back.at)+' with '+resume+'.':'Jaketroll keeps those stacks while off the boss.');
 const imported=local?.slam?.length||local?.blizzard?.length;
 return start+'<div class="apart wrap">'+heading+'<div class="row wrap">'+(preview?'<span class="tiny">Preview · Theythem '+fmt(example[0].at)+'–'+fmt(example[1].at)+'</span>':'')+action+'</div></div>'+
  '<div class="bc-grid"><div class="bc-left">'+chart(solo,swap,clock,stats)+
  '<p><b>Taunting doesn’t clear stacks.</b> '+note+'</p></div>'+damageRows(stats,other)+'</div>'+
  '<p class="tiny">100 matched pulls · Incoming damage includes the stack bonus through '+fmt(end)+', before cooldowns and absorbs. HP lost counts damage after defenses until the earlier wipe, death or kill in each pair ('+fmt(stats.solo.rows[0].seconds)+' on average for Jaketroll).</p>'+
  (imported?'<p class="tiny glow">Imported spell amounts lack stack history. Their damage stays fixed. Stack counts still follow the public logs.</p>':'')+
  (stats.solo.rows[0].stacks>evidence.maxStacks?'<p class="tiny glow">Solo exceeds the highest count in the logs ('+evidence.maxStacks+'). Damage above that count assumes the same 2% per stack.</p>':'')+
  '<details id="bc-detail"><summary>Damage by tank and ability · Log evidence</summary>'+breakdown(stats,other,clock)+
  '<p>Both plans use the same sampled attacks and current WoWSims benchmarks. Applying a swap can rerun the benchmarks if it changes consumable timings. Shading shows time assigned to another tank. Incoming damage assumes everyone stays alive through the shorter forecast. HP lost stops earlier if a player dies or the raid wipes. Wipes use each plan’s full fight, '+fmt(solo.end)+' solo and '+fmt(swap.end)+' with pickups. Scheduled abilities follow their usual timing rules.</p>'+
  coldNotes()+'</details></section>';
}
