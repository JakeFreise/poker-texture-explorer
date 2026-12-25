import {simFor, keyOf, dutyOf, newFit, addRecord, eventRecord, summaryRecord, checkPull} from './calibrate.js?v=3';
import {people} from './projection.js?v=1';

const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=x=>x.toLocaleString('en-US',{maximumFractionDigits:2});
const ratio=(dps,sim)=>(100*dps/sim).toFixed(1)+'%';
const link=(url,title)=>'<a href="'+url+'" target="_blank" rel="noreferrer">'+title+' ↗</a>';
const report='https://wowforeverprogress.com/en/g/foundry/log/393240';
const reference=[
 ['Woogie Rage','Fury',188,746.63,352,15800],
 ['Clout Strife','Protection',240,519.33,154,7200],
 ['Zal Kar','Protection',240,494.18,102,9300]
];
const proxySource='Foundry #9 · Woogie Rage → Alpaca';
const enable=p=>{p.fit??=newFit();p.fit.enabled=true};
// A proxy is a temporary scenario. Never average it into a measured history.
function addOwnSample(p,rec){
 p.fit.records=p.fit.records.filter(x=>x.key!==rec.key||x.kind!=='proxy');
 addRecord(p,rec);
}
const wrap=(caption,heads,body)=>'<div class="tablewrap" tabindex="0" role="region" aria-label="'+caption+'"><table aria-label="'+caption+'"><thead><tr>'+heads.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></div>';

const styles=`<style>
.pairbox h2{font-size:1.3rem}
.pairbox summary{font-size:.97rem}
.pairbox td,.pairbox th{padding:7px 9px}
.pairbox .tablewrap{max-height:345px;margin:9px 0}
.pairbox th{position:sticky;top:0;background:var(--panel);z-index:1}
.pairbox th:first-child{z-index:2}
.pairbox td:first-child{max-width:190px;white-space:normal;overflow-wrap:anywhere}
.pairbox small{display:block;font-size:.8rem;color:var(--muted)}
.pairbox .group{align-items:end;gap:10px;margin:10px 0 0}
.pairbox label{color:var(--muted);font-size:.83rem;min-width:0}
.pairbox label input,.pairbox label select{display:block;margin-top:4px}
.pairbox [type=checkbox]{vertical-align:middle;min-height:0;width:18px;height:18px;accent-color:var(--ice)}
.pairbox .pair-note{white-space:normal;overflow-wrap:anywhere;min-width:180px;max-width:360px;text-align:left}
.pairbox input[type=number]{padding-inline:8px}
.pairbox [role=alert]:empty{display:none}
@media(max-width:630px){.pairbox td:first-child{max-width:104px}.pairbox label{flex:1 1 115px}.pairbox label input,.pairbox label select{width:100%}}
</style>`;

function examples(){
 return wrap('Foundry comparisons',['Character','WoWSims DPS','Sim time','Runs','Reported DPS','Log / sim'],reference.map(([name,spec,seconds,sim,dps,runs])=>{
  const url='https://www.wowsims.com/forever/warrior/'+(spec==='Fury'?'dps':'protection')+'/?armory=us/pve/'+name.replace(' ','-');
  return '<tr><td>'+link('https://wowforeverprogress.com/en/character/us/'+name.toLowerCase().replace(' ','-'),name)+'<small>'+spec+'</small></td><td>'+link(url,sim.toFixed(2))+'</td><td>'+seconds+'s</td><td>'+number(runs)+'</td><td>'+dps+'</td><td>'+ratio(dps,sim)+'</td></tr>';
 }).join(''))+
 '<p>'+link(report,'Foundry · Dec 21')+' · '+link('https://forever.warcraftlogs.com/reports/nvxPrGTLymYpHM9w?fight=9','Warcraft Logs #9')+' · '+link('https://www.parseforge.gg/analyze/nvxPrGTLymYpHM9w?fight=9','Cast timeline')+'</p>'+
 '<p>All logged averages cover 188s. Boss-only attribution is unconfirmed. Both tanks died, so their ratios are excluded. The Dec 25 armory sims used later gear, including PvP pieces, and assumed buffs. DPS links load current US Normal gear in WoWSims. The linked profiles label the realm PvP.</p>'+
 '<p>Single level 63 Beast, 3,731 armor, 20% Execute, WoWSims 1.60.1.71619. Fury used the Hyjal zone with 11 consumables. Protection used Onyxia’s Lair with 16. Woogie’s 240s check gave 747.66 DPS.</p>';
}

function matchRows(plan,pull,mix,records){
 const damage=pull.roster.map(()=>0),dead=new Set(pull.actions.filter(x=>x.type==='death').map(x=>x.i));
 let unknown=0;
 for(const e of pull.events){
  if(Number.isInteger(e.i)&&pull.roster[e.i])damage[e.i]+=e.damage;
  else unknown+=e.damage;
 }
 const rows=plan.members.map((member,i)=>{
  const j=mix.people[i]?.actual,actor=pull.roster[j];
  if(!actor||mix.people[i]?.plan!==i||mix.map[j]!==i)return null;
  const existing=records.some(x=>x.key===keyOf(member)&&x.kind==='events'&&
   (x.id==='log:'+String(pull.start).slice(0,220)||Math.abs(x.duration-pull.duration)<.005&&Math.abs(x.total-damage[j])<.01));
  const reason=dead.has(j)?'Died':!damage[j]?'No boss damage':existing?'Already added':'';
  return {i,j,key:keyOf(member),name:member.name,actor:actor.name,dps:damage[j]/pull.duration,reason};
 }).filter(Boolean);
 const names=pull.roster.filter((_,j)=>!rows.some(r=>r.j===j)).map(x=>x.name);
 const missing=plan.members.filter((_,i)=>!rows.some(r=>r.i===i)).map(x=>x.name);
 const warn=[names.length?'Unmatched in log · '+esc(names.join(', ')):'',missing.length?'Missing from log · '+esc(missing.join(', ')):'',unknown?'Unassigned damage · '+number(unknown)+' excluded':''].filter(Boolean);
 const eligible=rows.filter(r=>!r.reason);
 const html='<p>The fields start with this forecast’s sim means. Keep them only if the gear, buffs and assignment match that pull. Select the players you can verify. Training creates a new draft and closes the comparison.</p>'+
  warn.map(msg=>'<p class="gold">'+msg+'</p>').join('')+
  (rows.length?wrap('Pull matches',['Player','Boss DPS','Historical sim DPS','Include'],rows.map(({i,name,actor,dps,reason})=>
   '<tr><td>'+esc(name)+(name===actor?'':'<small>'+esc(actor)+'</small>')+'</td><td>'+number(dps)+'</td>'+
   (reason?'<td colspan="2">'+reason+'</td>':'<td><input name="sim'+i+'" type="number" step="any" min="1" max="20000" value="'+(plan.fit?.enabled&&simFor(plan,i)>0?Number(simFor(plan,i).toFixed(4)):'')+'" aria-label="Historical sim DPS for '+esc(name)+'"></td><td><input type="checkbox" name="use'+i+'" aria-label="Include '+esc(name)+'"></td>')+'</tr>').join('')):'')+
  (eligible.length?'<div class="group"><button type="submit" class="primary">Train next plan</button></div>':'<p>No eligible matches. A player needs a matching name, boss damage and no death.</p>');
 return {eligible,html};
}


export function renderPairs(el,plan,model,pull,mix,disabled,change,learn){
 const records=plan.fit?.records||[],names=new Map(plan.members.map(m=>[keyOf(m),m.name]));
 const alpaca=plan.members.findIndex(m=>m.slot===2&&m.name===people[2].name&&m.role===people[2].role&&m.style==='melee'&&dutyOf(m)==='melee');
 const tried=alpaca!==-1&&records.some(x=>x.key===keyOf(plan.members[alpaca])&&x.kind==='proxy');
 const editable=!disabled&&!pull;
 const hasOwn=alpaca!==-1&&records.some(x=>x.key===keyOf(plan.members[alpaca])&&x.kind!=='proxy');
 const allowProxy=alpaca!==-1&&!tried&&!hasOwn&&(editable||pull?.reference);
 const fold=(key,label,body,initial=false)=>{
  const open=el.querySelector('[data-fold="'+key+'"]')?.open??initial;
  return '<details data-fold="'+key+'"'+(open?' open':'')+'><summary>'+label+'</summary>'+body+'</details>';
 };
 let panel='',eligible=[];
 if(pull?.castOnly)panel='<p class="gold">This replay contains cast times and fight averages. Only a damage log can teach the simulator when damage landed.</p>';
 else if(pull){
  try{
   checkPull(pull,plan.c);
   const matched=matchRows(plan,pull,mix,records);
   eligible=matched.eligible;
   panel='<form data-train>'+matched.html+'</form>';
  }catch(e){panel='<p class="gold">'+esc(e.message)+'</p>'}
 }
 const history=records.map((r,i)=>{
  const dps=r.total/r.duration;
  return '<tr><td>'+esc(names.get(r.key))+'<small>'+({proxy:'Proxy',summary:'Average',events:'Events'})[r.kind]+'</small></td>'+
    '<td class="pair-note">'+esc(r.source)+'<small>'+esc(r.note)+'</small></td><td>'+number(r.duration)+'s</td><td>'+number(r.sim)+'</td><td>'+number(dps)+'</td><td>'+ratio(dps,r.sim)+'</td>'+
    (editable?'<td><button type="button" data-drop="'+i+'" aria-label="Remove '+esc(names.get(r.key))+' from '+esc(r.source)+'">Remove</button></td>':'')+'</tr>';
 }).join('');
 const options=plan.members.map((m,i)=>'<option value="'+i+'">'+esc(m.name)+'</option>').join('');
 const manual=editable?`<p>Use the same character, role, gear and buffs as the pull. Enter boss damage divided by full fight time, including movement. Exclude deaths. A fight average adjusts the damage estimate using the plan’s GO, movement and tank swaps.</p>
 <form data-manual class="group">
  <label>Player<select name="player">${options}</select></label>
  <label>Fight label<input name="source" required maxlength="150" placeholder="Report and fight #"></label>
  <label>Duration (s)<input type="number" name="duration" required min="10" max="600" step="any"></label>
  <label>Past sim DPS<input type="number" name="sim" required min="1" max="20000" step="any"></label>
  <label>WCL boss DPS<input type="number" name="dps" required min="0.01" max="100000" step="any"></label>
  <label>First Execute (s)<input type="number" name="execute" min="0" max="600" step="any" placeholder="Optional"></label>
  <button class="primary" type="submit">Add pair</button>
 </form>`:'<p>'+(pull?'Clear the pull to edit historical averages.':'Unlock the plan to edit historical averages.')+'</p>';
 const proxy=alpaca<0||hasOwn||tried?'':
  '<p><b>Optional Fury example</b> · Woogie’s first Whirlwind at 7s approximates GO. His first Squall was at 35.01s. His first Execute was at 159s. The model estimates time lost to movement before applying Alpaca’s own sim and schedule.</p>'+
  (allowProxy?'<button data-proxy type="button">'+(pull?'Try proxy in next plan':'Try Woogie’s ratio on Alpaca')+'</button>':'');
 el.innerHTML=styles+'<section class="card pairbox"><div class="between"><h2>Pair logs with WoWSims</h2><span>'+records.length+' pair'+(records.length===1?'':'s')+'</span></div>'+
  (tried?'<p class="gold">Woogie’s example is in Alpaca’s history. Adding Alpaca’s own sample replaces it.</p>':'')+
  (panel||'<p>Open a combat log to learn damage by phase, or enter a fight average below. Each pair keeps the original sim value when the current gear changes.</p>')+
  fold('manual','Add a historical pair',manual)+
  fold('example','Foundry · 3 warrior comparisons',examples()+proxy,!!pull?.reference)+
  fold('history','Training history · '+records.length,records.length?wrap('Training history',['Player','Source','Time','Sim DPS','Log DPS','Log / sim',...(editable?['Edit']:[])],history):'<p>No pairs yet. Unpaired players use the fallback setting.</p>')+
  '<p role="alert" class="low"></p></section>';
 const select=q=>el.querySelector(q);
 const act=fn=>e=>{
  e.preventDefault();
  select('[role="alert"]').textContent='';
  try{fn(e)}catch(err){select('[role="alert"]').textContent=err.message}
 };
 if(editable){
  const form=select('[data-manual]');
  form.onsubmit=act(()=>{
   const f=form.elements,i=Number(f.player.value);
   const rec=summaryRecord(plan,i,{source:f.source.value.trim(),sim:f.sim.valueAsNumber,dps:f.dps.valueAsNumber,
    duration:f.duration.valueAsNumber,execute:f.execute.value===''?null:f.execute.valueAsNumber});
   if(records.some(x=>x.key===rec.key&&x.id===rec.id))throw Error('This player and fight are already included.');
   select('[data-fold="history"]').open=true;
   change(p=>{enable(p);addOwnSample(p,rec)});
  });
  for(const btn of el.querySelectorAll('[data-drop]'))btn.onclick=act(()=>{
   const index=Number(btn.dataset.drop);
   change(p=>{enable(p);p.fit.records.splice(index,1)});
  });
 }
 if(allowProxy)select('[data-proxy]').onclick=act(()=>{
  const apply=p=>{
   enable(p);
   if(keyOf(p.members[alpaca])!==keyOf(plan.members[alpaca]))throw Error('The roster changed. Select the proxy again.');
   addRecord(p,summaryRecord(p,alpaca,{source:proxySource,sim:746.63,dps:352,duration:188.078,go:7,squalls:[35.01,86.18,137.352],smashes:[46,97.187,148.356],execute:159,proxy:true,
    note:'Illustration only · Dec 21 log, Dec 25 gear · GO 7s estimated · logged Squall & Smash · Execute 159s'}));
  };
  if(pull)learn(apply);else change(apply);
 });
 if(eligible.length){
  const form=select('[data-train]');
  for(const {i} of eligible){
   const input=form.elements['sim'+i],check=form.elements['use'+i];
   check.onchange=()=>{input.required=check.checked};
  }
  form.onsubmit=act(()=>{
   const selected=eligible.filter(({i})=>form.elements['use'+i].checked);
   if(!selected.length)throw Error('Select at least one player and enter the sim DPS for that attempt.');
   const samples=selected.map(({i,j,key,actor})=>{
    const sim=form.elements['sim'+i].valueAsNumber;
    if(mix.people[i].actual!==j||pull.roster[j]?.name!==actor||keyOf(plan.members[i])!==key)throw Error('Player match changed. Reopen the pull.');
    return eventRecord(plan,i,pull,j,sim);
   });
   learn(p=>{
    enable(p);
    for(const rec of samples){
     if(!p.members.some(m=>keyOf(m)===rec.key))throw Error('Player missing from this plan.');
     addOwnSample(p,rec);
    }
   });
  });
 }
}

