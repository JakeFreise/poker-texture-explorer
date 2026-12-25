import {meleeReady,checkRaid,defaultRaid,raidWindows,raidPhase} from './raid-cues.js?v=3';
import {qtyIds} from './encounter.js?v=3';
const items=[[250955,'Potion of Beast Slaying','Beast'],[13456,'Greater Frost Protection Potion','Frost'],[13444,'Major Mana Potion','Mana'],[13442,'Mighty Rage Potion','Rage']];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
function time(t){
 if(t==null)return '—';
 const sec=Math.round(Math.abs(t));
 return (t<0?'−':'')+Math.floor(sec/60)+':'+pad(sec%60);
}
function wall(start,t){
 if(!start||t==null)return '';
 const [h,m]=start.split(':').map(Number);
 const raw=h*3600+m*60+Math.round(t),sec=(raw+86400)%86400;
 return '<small>'+pad(Math.floor(sec/3600))+':'+pad(Math.floor(sec/60)%60)+':'+pad(sec%60)+(raw<0?' · previous day':raw>=86400?' · next day':'')+'</small>';
}
const opt=(v,text,selected)=>'<option value="'+v+'"'+(v===selected?' selected':'')+'>'+esc(text)+'</option>';
const btn=(act,text,label=text)=>'<button type="button" data-act="'+act+'" aria-label="'+esc(label)+'">'+text+'</button>';
const number=(field,value,desc,min=0,max=600)=>'<input type="number" aria-label="'+esc(desc)+'" data-edit="'+field+'" min="'+min+'" max="'+max+'" step="1" value="'+value+'">';
export function renderRaid(el,plan,model,disabled,change){
 const raid=plan.raid??defaultRaid(plan),{members}=plan;
 const opened=new Set([...el.querySelectorAll('details[open]')].map(x=>x.dataset.section));
 const details=k=>'<details data-section="'+k+'"'+(opened.has(k)?' open':'')+'>';
 const tankSelect=(key,selected,caption)=>'<select data-edit="'+key+'" aria-label="'+caption+'">'+opt(-1,'Unassigned',selected)+members.map((m,i)=>opt(i,m.name,selected)).join('')+'</select>';
 const clock=t=>time(t)+wall(raid.start,t);
 const future=t=>t!=null&&model.kill!=null&&t>=model.kill;
 const rightAfter=raidWindows(raid)[raid.phases.length];
 const resolved=model.raid??raid;
 const burnTank=model.execute==null?-1:raidPhase(resolved,model.execute).tank;
 let earlier=raid.opener;
 const phaseRows=raid.phases.map(({at,end,lag,tank},j)=>{
  const cue=end+lag,name='Squall '+(j+1),key='phase.'+j+'.';
  const holding=raid.auto20&&j>=2;
  const action=holding?(j===2?'Hold to 20%':'HP call'):tank<0?'Unassigned':tank===earlier?'Hold':'Swap';
  earlier=tank;
  return '<tr><th scope="row">S'+(j+1)+'<small>'+action+'</small></th>'+
   '<td>'+number(key+'at',at,name+' start in seconds',1)+'</td><td>'+number(key+'end',end,name+' Smash in seconds',2)+'</td>'+
   '<td>'+(holding?esc(members[raidPhase(resolved,end).tank]?.name??'Open'):tankSelect(key+'tank',tank,'Tank after '+name))+'</td><td>'+(holding?'Auto':number(key+'lag',lag,name+' pickup delay in seconds'))+'</td>'+
   '<td>'+(holding?(j===2?'Hold':'Check HP'):clock(cue))+(future(cue)?'<small class="cueWarn">After kill</small>':'')+'</td><td>'+btn('dropPhase.'+j,'Remove','Remove '+name)+'</td></tr>';
 }).join('');
 let warnings=0;
 const potRows=members.map((p,i)=>{
  const kit=plan.script.kits[p.slot],list=raid.potions[i],messages=[];
  const shortages=items.flatMap(([id,name])=>{
   const supply=id===250955?Number(p.slot>=0&&p.slot<5):kit?.[qtyIds.indexOf(id)]||0;
   const need=list.filter(use=>use.id===id).length-supply;
   return need>0?[need+' × '+name]:[];
  });
  if(shortages.length)messages.push((kit?'Missing from the kit':'No assigned kit. Bring')+' · '+shortages.join(', '));
  let ready=-Infinity;
  const summary=[];
  const rows=list.map(({at,id},j)=>{
   const key='pot.'+i+'.'+j+'.',desc=p.name+' potion '+(j+1);
   const dynamic=at==='burn';
   const t=dynamic?(model.execute==null||burnTank===i?null:meleeReady(resolved,Math.max(model.execute,ready))):at;
   const delayed=dynamic&&t!=null&&t>model.execute;
   const name=items.find(x=>x[0]===id)[2];
   summary.push(name+' '+(dynamic?'at burn':time(t)));
   if(t==null)messages.push(burnTank===i?'Assigned to tank during Execute. Rage stays unused.':'No Execute window in this forecast. Rage stays unused.');
   if(delayed&&ready>model.execute)messages.push('Rage is on cooldown at the burn and becomes available at '+time(ready)+'.');
   if(delayed&&t>Math.max(model.execute,ready))messages.push('Wait for melee range at '+time(t)+' before using Rage.');
   if(future(t))messages.push(name+' at '+time(t)+' falls outside the modeled fight.');
   ready=t==null?Infinity:t+120;
   return '<tr><th scope="row">'+(j+1)+'</th><td><select aria-label="'+esc(desc)+'" data-edit="'+key+'id">'+items.map(([v,title])=>opt(v,title,id)).join('')+'</select></td>'+
    '<td>'+(dynamic?'Burn':number(key+'at',at,desc+' time in seconds',-600))+
    (id===13442?'<label class="burnToggle"><input type="checkbox" data-edit="'+key+'burn" '+(dynamic?'checked':'')+' aria-label="'+esc(desc)+' follow Execute"> Follow Execute</label>':'')+'</td>'+
    '<td>'+clock(t)+'</td><td>'+clock(t==null?null:ready)+'</td><td>'+btn('dropPot.'+i+'.'+j,'Remove','Remove '+desc)+'</td></tr>';
  }).join('');
  if(messages.length)warnings++;
  return details('member'+i)+'<summary><b>'+esc(p.name)+'</b> <span>'+esc(summary.join(' → ')||'No potions')+'</span>'+(messages.length?' <span class="cueWarn"> · Check schedule</span>':'')+'</summary>'+
   (messages.length?'<p class="cueWarn">'+esc(messages.join(' '))+'</p>':'')+
   (rows?'<div class="tablewrap"><table><thead><tr><th>#</th><th>Potion</th><th>Time (s)</th><th>Use</th><th>CD ready</th><th></th></tr></thead><tbody>'+rows+'</tbody></table></div>':'')+
   '<div class="group">'+btn('addPot.'+i,'Add potion','Add potion for '+p.name)+btn('resetPot.'+i,'Use role defaults','Reset potions for '+p.name)+'</div></details>';
 }).join('');
 el.classList.add('raidEditor');
 el.innerHTML=details('clock')+'<summary>Raid clock · '+(raid.start||'Pull')+' · '+raid.phases.length+' planned Squalls'+(warnings?' <span class="cueWarn"> · '+warnings+' potion checks</span>':'')+'</summary>'+
  '<fieldset '+(disabled?'disabled':'')+'><div class="group raidSetup">'+
  '<label>Pull time · local<input type="time" data-edit="start" value="'+esc(raid.start)+'"></label>'+
  '<label>Opening tank'+tankSelect('opener',raid.opener,'Opening tank')+'</label>'+
  '<label>Threat lead (s)'+number('secure',raid.secure,'Threat lead after final tank change in seconds',0,60)+'</label>'+
  '<label>Repeat (s)'+number('interval',raid.interval,'Repeat interval in seconds',2)+'</label>'+
  '<label>Length (s)'+number('length',raid.length,'Repeat length in seconds',1)+'</label></div>'+
  '<h3>Tank assignments</h3>'+(raid.auto20?'<p>Use seconds from pull. '+esc(members[raid.phases[1].tank].name)+' holds after Smash 3 until '+esc(members[raid.phases[3].tank].name)+' takes over at 20% HP (est. '+time(model.handoff)+'). Wait for Smash if moving. Editing tank assignments or delays switches to fixed pickups.</p>'+btn('manual','Use fixed pickups'):'<p>Use seconds from pull. The incoming tank takes over at Smash plus the delay. Repeats keep the last tank.</p>')+
  (phaseRows?'<div class="tablewrap"><table><thead><tr><th>Phase</th><th>Squall (s)</th><th>Smash (s)</th><th>Tank after Smash</th><th>Delay (s)</th><th>Pickup</th><th></th></tr></thead><tbody>'+phaseRows+'</tbody></table></div>':'')+
  '<div class="group">'+btn('addPhase','Add Squall')+btn('resetPhase','Reset phases')+'<span>'+(rightAfter?'Next repeat at '+time(rightAfter.at):'No repeats within 10 minutes')+'</span></div>'+
  '<h3>Potions</h3><p>Negative seconds are pre-pots. All potions share a 120-second cooldown per player. Changes here update the timeline. Update shopping separately for any shortages.</p>'+
  '<div class="raidPots">'+potRows+'</div></fieldset></details>';
 function commit(edit){
  if(disabled)return;
  change(draft=>{
   const edited=structuredClone(raid);
   edit(edited,draft);
   draft.raid=checkRaid(edited,draft);
   const first=draft.raid.phases[0]?.at;
   if(first>=10&&first<=90)draft.c.first=first;
  });
 }
 el.onchange=e=>{
  const field=e.target.dataset.edit;
  if(!field)return;
  const [kind,index,row,part]=field.split('.');
  const v=e.target.type==='number'?e.target.valueAsNumber:Number(e.target.value);
  commit(r=>{
   if(kind==='phase')r.phases[index][row]=v;
   else if(kind==='pot'){
    const list=r.potions[index],dose=list[row];
    const timed=()=>row==='0'?195:list[Number(row)-1].at+120;
    if(part==='burn')dose.at=e.target.checked?'burn':timed();
    else{
     dose[part]=v;
     if(part==='id'&&v!==13442&&dose.at==='burn')dose.at=timed();
    }
   }else if(kind==='start')r.start=e.target.value;
   else r[kind]=v;
  });
 };
 el.onclick=e=>{
  const act=e.target.closest('button[data-act]')?.dataset.act;
  if(!act)return;
  const [kind,index,row]=act.split('.');
  commit((r,draft)=>{
   if(kind==='manual'){r.phases=structuredClone(resolved.phases);delete r.auto20}
   else if(kind==='addPhase'){
    const last=r.phases.at(-1);
    const at=last?last.at+r.interval:draft.c.first;
    r.phases.push({at,end:at+r.length,lag:0,tank:last?.tank??r.opener});
   }else if(kind==='dropPhase')r.phases.splice(+index,1);
   else if(kind==='resetPhase'){
    const initial=defaultRaid({...draft,c:{...draft.c,first:41,strategy:'wall20'}});
    r.auto20=!!initial.auto20;
    Object.assign(r,{phases:initial.phases,interval:51,length:11,opener:initial.opener,secure:3});
   }else if(kind==='dropPot')r.potions[index].splice(+row,1);
   else if(kind==='resetPot')r.potions[index]=defaultRaid(draft).potions[index];
   else if(kind==='addPot'){
    const list=r.potions[index],last=list.filter(x=>x.at!=='burn').at(-1);
    list.push({at:last?last.at+120:-45,id:13456});
   }
  });
 };
}
