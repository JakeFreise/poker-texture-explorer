import {P} from './studio-events.js?v=32';
import {items,slotFor} from './studio-consumes.js?v=32';
import {burnTime,doseRows,limit} from './studio-potions.js?v=32';
import {priceFor} from './studio-prices.js?v=24';
import {plannedPotions} from './potion-windows.js?v=32';
import {removeIcon} from './consume-controls.js?v=32';
import {insertionRange} from './potion-order.js?v=32';
import {timeInput} from './fight-time.js?v=28';

const esc=s=>String(s).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
const button=(act,text,title,disabled=false)=>'<button type="button" data-act="'+act+'" title="'+esc(title)+'" aria-label="'+esc(title)+'"'+(disabled?' disabled':'')+'>'+text+'</button>';
const clock=(e,fmt)=>e.anchor==='burn'?'Execute':fmt(e.t);
const durationText=d=>d==null?'Duration unknown':d===0?'Instant':d+'s max';
const options=slotFor('potions').ids.map(id=>{
 const name=items.get(id).name;
 return {id,name,label:esc(name+' · '+priceFor(id).label)};
}).sort((a,b)=>a.name.localeCompare(b.name,'en'));
export function insertDialog(m,i,after,fmt){
 const range=insertionRange(m,i,after);
 const head='<div class="sl-head apart"><h2 id="pi-title">Insert potion · '+P[i].name+'</h2>'+
  button('insertClose','×','Cancel insertion')+'</div>';
 if(!range)return head+'<p class="pi-error">Choose a gap in a plan with fewer than '+limit+' doses.</p>';
 const {left,right,min,max,first,second,at}=range;
 const choices=options.filter(o=>m.potionItems[i].includes(o.id));
 const item=i<3?13456:13444;
 const shortcuts=first>=second?'':'<div class="pi-times">'+[first,second]
  .map(t=>button('insertAt:'+t,fmt(t),'Set time to '+fmt(t))).join('')+'</div>';
 return head+'<div class="pi-body"><div class="tiny">Between '+esc(left.name)+' and '+esc(right.name)+' · 2:00 cooldown</div>'+
  '<label>Potion<select class="field" id="pi-item" autofocus>'+choices.map(o=>'<option value="'+o.id+'"'+(o.id===item?' selected':'')+'>'+o.label+'</option>').join('')+'</select></label>'+
  '<div class="pi-controls"><label>From pull · seconds or m:ss<input class="field" id="pi-at" '+timeInput+' title="'+fmt(min)+' to '+fmt(max)+'" value="'+at+'"></label>'+shortcuts+'</div>'+
  (insertionRange(m,i,after,true)?'<label class="pi-space"><input type="checkbox" id="pi-space">Move nearby doses to fit the cooldown</label>':'')+
  '<div id="pi-before" aria-live="polite"></div></div>'+
  '<div class="sl-foot row">'+button('insertClose','Cancel','Cancel insertion')+'<button type="button" class="btn gold" id="pi-apply" data-act="insertApply">Insert potion</button></div>';
}
export function insertionPreview(result,m,i,fmt){
 if(result.error)return '<p class="bad">'+esc(result.error)+'</p>';
 const previous=doseRows(m,i);
 const lines=result.schedule.map(row=>{
  const old=previous.find(e=>e.dose===row.dose);
  const time=row.at==='burn'?burnTime(m.raw.raid,i,m.raw.execute,row.ready):row.at;
  const changed=old&&row.at!=='burn'&&row.at!==old.off;
  const reason=row.reason||(time==null?'No window':time>=m.kill?'After fight':'');
  const when=row.at==='burn'?'Execute':fmt(time);
  return '<div class="pi-row'+(!old?' pi-new':'')+'"><span>'+esc(items.get(row.id).name)+(reason?' <small class="bad">'+esc(reason)+' · Skipped in sim</small>':'')+'</span>'+
   '<span>'+(changed?'<s>'+fmt(old.t)+'</s> → ':old?'':'New · ')+'<b'+(changed?' class="glow"':'')+'>'+when+'</b></span></div>';
 });
 return '<div class="tiny">'+(result.space?'Moved times are highlighted':'Existing times stay in place')+'</div>'+lines.join('');
}

// Effects can last longer than the shared cooldown. Pack overlapping
// windows into separate lanes and clip both tracks to the modeled fight.
function chart(rows,end,fmt){
 const valid=rows.filter(r=>!r.reason);
 if(!valid.length)return '';
 const start=Math.min(0,valid[0].e.t),span=end-start;
 const x=t=>(t-start)*100/span;
 const pos=(t,d)=>'left:'+x(t)+'%;width:'+((Math.min(end,t+d)-t)*100/span)+'%';
 const lanes=1+Math.max(...valid.map(row=>row.lane));
 let effects='',cooldowns='';
 for(const {e,n,color,info,until,readyAt,lane} of valid){
  const t=e.t,d=Math.max(0,until-t);
  const title=esc(n+'. '+e.name+' · '+fmt(t)+' · '+durationText(info.duration)+' · Ready '+fmt(readyAt));
  effects+='<span class="pq-effect" title="'+title+'" style="--pq-tone:var(--'+color+');top:'+(lane*18+4)+'px;'+pos(t,d)+'"><b>'+n+'</b></span>';
  cooldowns+='<span style="'+pos(t,readyAt-t)+'" title="'+esc('Cooldown '+fmt(t)+' to '+fmt(readyAt))+'"></span>';
 }
 const pull=x(0);
 return '<div class="pq-chart" aria-hidden="true" style="--pq-pull:'+pull+'%;--pq-minute:'+6000/span+'%">'+
  '<div class="pq-ruler">'+(pull>20?'<span>'+fmt(start)+'</span>':'')+'<b style="left:var(--pq-pull);transform:translateX('+(pull>65?'-100%':'0')+')">Pull</b><span>End '+fmt(end)+'</span></div>'+
  '<div class="pq-track"><div style="height:'+(lanes*18+3)+'px">'+effects+'</div><div class="pq-lock">'+cooldowns+'</div></div></div>';
}

function effectNote(e,info){
 const bench=e.i!==6;
 const replay=info.health&&info.mana&&e.i===6?'Healing and mana in replay':info.frost?'Frost absorb in HP replay':info.armor?'Melee estimate in HP replay':info.health?'Healing in HP replay':
  e.i===6&&info.mana?'Ronnie’s mana replay':bench?'WoWSims request only':'No replay effect';
 return esc(info.note||'')+' · '+replay+(bench&&e.t>=240?' · Outside 240s benchmark':'');
}
function editor(row,allowed,count,fmt,metric,compact){
 const {e,n,itemId,reason,info,color,until,readyAt}=row;
 const id=esc(e.id),burn=e.anchor==='burn';
 const time=Number.isFinite(e.t)?Math.round(e.t):burn?'':e.off;
 const label=esc('Dose '+n+' · '+e.name);
 const hint=(burn?'Follows Execute until you enter a fixed time. ':'')+'Enter seconds or m:ss from pull. Use −0:30 for 30 seconds before pull.';
 const select=allowed.map(o=>'<option value="'+o.id+'"'+(o.id===itemId?' selected':'')+'>'+o.label+'</option>').join('');
 const field='<input class="field" '+timeInput+' data-co-time="'+id+'" value="'+time+'" placeholder="—" aria-label="'+label+' · seconds or m:ss from pull">';
 const remove=button('coRemove:'+id,removeIcon,'Remove dose '+n+' · '+e.name);
 const earlier=button('coEarlier:'+id,compact?'←':'↑','Swap dose '+n+' with the previous potion',n===1);
 const later=button('coLater:'+id,compact?'→':'↓','Swap dose '+n+' with the next potion',n===count);
 const insert=n<count?button('insertAfter:'+id,'+ Insert','Insert a potion between doses '+n+' and '+(n+1),count>=limit):'';
 const handle='<span class="pi-grip" title="Drag onto another dose to swap potions" draggable="true" data-swap-from="'+id+'" aria-hidden="true">⠿</span>';
 if(compact){
  const detail=effectNote(e,info);
  const note=row.notice|| (reason?'<span class="bad">'+esc(reason)+'</span>':metric(e));
  return '<div class="ct-item" style="--ct:var(--'+color+')" data-dose="'+id+'" data-swap-to="'+id+'">'+
   '<div class="pi-move">'+handle+'<b>Dose '+n+'</b>'+earlier+later+insert+'</div>'+
   '<div class="ct-inputs"><label title="'+hint+'">'+field+'</label>'+
   '<select class="field" data-co-potion="'+id+'" title="'+esc(e.name)+' · '+detail+'" aria-label="'+P[e.i].name+' · potion '+n+'">'+select+'</select>'+remove+'</div>'+
   '<div class="ct-caption"><b title="'+hint+'">'+clock(e,fmt)+'</b>'+note+'</div></div>';
 }
 const effect=reason?'<span class="bad">'+esc(reason)+'</span>':
  '<span>'+durationText(info.duration)+(info.duration?' · to '+fmt(until):'')+'</span>'+
  (e.t<0&&info.duration?'<span>'+Math.max(0,until)+'s at pull</span>':'')+
  '<span>Ready '+fmt(readyAt)+'</span>';
 return '<div class="pq-dose'+(reason?' pq-skipped':'')+'" data-swap-to="'+id+'" style="--pq-tone:var(--'+color+')">'+
  '<label class="pq-clock" title="'+hint+'"><b>'+n+'</b><span>'+clock(e,fmt)+'</span>'+
  field+'</label>'+
  '<select class="field pq-picker" data-co-potion="'+id+'" title="'+esc(e.name+' · '+info.note)+'" aria-label="Potion for dose '+n+'">'+select+'</select>'+
  '<span class="pq-effect-note" title="'+esc(info.note||'')+'">'+(row.notice||effect+(reason?'':'<small>'+effectNote(e,info)+'</small>'))+'</span>'+
  '<span class="pq-value">'+metric(e)+'</span>'+
  '<span class="pq-actions">'+handle+earlier+later+remove+'</span></div>'+(insert?'<div class="pi-between">'+insert+'</div>':'');
}

export function potionView(plan,m,ui,fmt,metric=()=>'',compact=false){
 const i=ui.who,end=m.kill??600,custom=Array.isArray(plan.consumables?.[i]?.sequence);
 const allowed=options.filter(o=>m.potionItems[i].includes(o.id));
 const rows=plannedPotions(m,i);
 const count=rows.length,pre=rows.filter(r=>r.e.t<0).length,full=count>=limit;
 const skipped=rows.filter(r=>r.reason).length;
 const issue=ui.potionError;
 const notice=issue?'<span class="bad" role="alert">'+esc(issue.message)+'</span>':'';
 const rejected=rows.find(row=>row.e.id===issue?.id);
 if(rejected)rejected.notice=notice;
 const status=(skipped?'<span class="bad">'+skipped+' skipped</span>':'')+(rejected?'':notice);
 const list=rows.map(row=>editor(row,allowed,count,fmt,metric,compact)).join('');
 const undo=ui.co?.undoOrder;
 const tools=(undo&&undo.after===plan.consumables?.[i]?.sequence?button('undoOrder','Undo','Undo last insertion or swap'):'')+
  (count?button('coFirst','+ Before','Insert a dose 120s before the first dose',full):'')+
  button('coAdd',count?'+ After':'+ Add dose',count?'Append a dose 120s after the last dose':'Add a dose one second before pull',full);
 if(compact)return '<section class="ct-lane" aria-label="'+P[i].name+' potion timeline">'+
  '<div class="ct-head"><b class="ice">Potions</b><span class="tiny">120s cooldown · Negative times are before pull</span>'+status+
  '<div class="ct-actions">'+tools+button('coSequenceReset','Reset','Restore preset potions')+
  (count?button('coSequenceClear','Clear','Remove all potion doses'):'')+
  button('ctExpand:potions','Full timeline','Open chart and timing tools')+'</div></div>'+
  '<div class="ct-doses" id="potions">'+(list||'<span class="tiny">Choose a potion with + Add dose.</span>')+'</div></section>';
 return '<section id="potions" class="pq" aria-label="Potion sequence for '+esc(P[i].name)+'">'+
  '<div class="pq-head"><b>Potion timeline</b><span>'+esc(P[i].name)+' · '+(custom?'Custom':'Preset')+'</span>'+status+'<span>From pull · seconds or m:ss</span>'+
  '<span class="pq-key"><i></i>Effect window <i></i>120s cooldown</span></div>'+
  chart(rows,end,fmt)+
  (count?'<div class="pq-list">'+list+'</div>':'<p class="pq-empty">No doses scheduled. Choose a potion by adding a dose.</p>')+
  '<div class="pq-tools">'+tools+
   (count>1?button('coChain','Space 120s apart','Set fixed times every 120 seconds from the first dose'):'')+
   (pre?button('coMax','Max prepot uptime','Place prepots as late as possible without delaying the first in-fight dose',pre>5):'')+
   '<span></span>'+button('coSequenceReset','Reset','Restore potion timings and choices from the preset')+
   (count?button('coSequenceClear','Clear','Remove all potion doses'):'')+'</div></section>';
}
