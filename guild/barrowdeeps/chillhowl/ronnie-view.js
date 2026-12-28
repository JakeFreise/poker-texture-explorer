import {priestMana} from './priest-buffs.js?v=32';
import {P,potions,potionIDs,defs} from './studio-events.js?v=32';
import {allowedPotions,editSequence,patchEvent,potionMoveError} from './studio-potions.js?v=32';
import {potionInfo} from './potion-info.js?v=15';
import {recoveryInfo} from './studio-runes.js?v=22';
import {families,defaultRotation,followsRule,baseStats,castLength,castCost,healAmount,currentHeals,healChoices,peers,spell,spellLabel} from './ronnie.js?v=27';
import {healerEffects} from './healer-model.js?v=21';
import {parseTime,timeInput} from './fight-time.js?v=28';

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const n=v=>Math.round(v).toLocaleString('en-US');
const time=t=>{
 if(t==null)return '—';
 const x=Math.abs(Math.round(t*10));
 return (t<0?'−':'')+Math.floor(x/600)+':'+String(Math.floor(x%600/10)).padStart(2,'0')+(x%10?'.'+x%10:'');
};
const btn=(key,text,css='link',extra='')=>'<button type="button" class="'+css+'" data-sv="rn:'+key+'" '+extra+'>'+text+'</button>';
const select=(key,values,v,label)=>'<label>'+label+'<span class="select"><select class="field" data-rn="'+key+'">'+
 values.map(([k,s])=>'<option value="'+k+'" '+(k===v?'selected':'')+'>'+s+'</option>').join('')+'</select><i class="rn-arrow">▾</i></span></label>';
const number=(key,value,label,min,max,step=1)=>'<label>'+label+'<input type="number" class="field" data-rn="'+key+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'"></label>';
const clockField=(key,value,label,min,max)=>'<label>'+label+'<input '+timeInput+' class="field" data-rn="'+key+'" title="Seconds or m:ss · '+time(min)+' to '+time(max)+'" value="'+value+'"></label>';
const isDirect=key=>/^[hrx]/.test(key);
const deathAt=r=>r.mana.death?.t??r.healerDeath?.t;
const oom=r=>r.mana.oom?time(r.mana.oom.t):'None';
const name=e=>e.spell?spellLabel(e.spell):e.name;
const who=i=>P[i]?.name??'Self';
const runeHits=run=>run.log.filter(e=>e.i===6&&e.kind==='hit'&&e.key==='rune');
const runeLoss=run=>runeHits(run).reduce((sum,e)=>sum-e.delta,0);
function runeDetail(run,record){
 const hit=runeHits(run).find(h=>h.t===record.t);
 return '+'+n(record.gain)+' mana'+(record.waste?' · '+n(record.waste)+' lost to cap':'')+
  ' · '+n(hit?Math.abs(hit.delta):record.health)+' HP lost'+(hit?.absorb?' · '+n(hit.absorb)+' absorbed':'');
}
const doseChoices=allowedPotions(6).map(id=>{
 const name=potions[potionIDs.indexOf(id)];
 return [name,name];
});

export function manaSummary(data){
 const a=data.selected,b=data.reference,f=a.mana.oom,death=deathAt(a);
 const total=data.outcomes.filter(x=>x.oom!=null).length,prior=data.outcomes.filter(x=>x.baseOom!=null).length;
 const jump=f?btn('oom','Inspect missed cast →'):total?btn('find','Find OOM roll →'):'';
 return '<div class="rn-summary"><div><span class="tiny">Ronnie · First OOM</span><strong class="'+(f?'bad':'success')+'">'+oom(a)+'</strong><span class="tiny">Reference '+oom(b)+'</span></div>'+
 '<div><span class="tiny">Rolls reaching OOM</span><strong>'+total+' <small>/ '+data.outcomes.length+'</small></strong><span class="tiny">Reference '+prior+'</span></div>'+
 '<div><span class="tiny">'+(f?name(f)+' needed '+n(f.cost)+' mana':death!=null?'Ronnie died at '+time(death):'No unaffordable cast before '+time(a.stop))+'</span><strong>'+(f?n(Math.floor(f.before))+' available':n(a.mana.left)+(death!=null?' at death':' left'))+'</strong>'+jump+'</div></div>';
}
export function manaAt(r,t){
 if(t>r.stop)return '—';
 const death=deathAt(r);
 if(death!=null&&t>=death)return 'Dead · '+time(death);
 const {points,pool,mp5}=r.mana;
 let i=points.length-1;
 while(i>0&&points[i][0]>t)i--;
 const [last,amount]=points[i];
 return n(Math.floor(Math.min(pool,amount+Math.max(0,t-last)*mp5/5)))+' <small>/ '+n(pool)+'</small>';
}
export function manaChart(data,a,b,focus,lines,storms,edges){
 const r=data.selected,ref=data.reference;
 const x=t=>(t-a)/(b-a)*100;
 const path=(run,old)=>{
  if(run.stop<a)return '';
  const pts=run.mana.points.map(([t,v])=>(x(t)*10).toFixed(2)+','+(100-v/run.mana.pool*100).toFixed(2)).join(' ');
  return '<polyline points="'+pts+'" fill="none" stroke="'+(old?'#b4c7e4':'#63bbff')+'" stroke-width="'+(old?1.4:2)+'" '+(old?'stroke-dasharray="4 3"':'')+' vector-effect="non-scaling-stroke"/>';
 };
 const markers=r.mana.records.filter(e=>e.t>=a&&e.t<=b&&(e.miss==='OOM'||['mana','rune'].includes(e.kind)&&!e.miss))
  .map(e=>{
   const label=time(e.t)+' · '+name(e),left='left:'+x(e.t)+'%';
   if(e.kind==='rune')return '<i class="rn-mark rune" style="'+left+';color:var(--gold);padding-top:16px" title="'+label+' · '+runeDetail(r,e)+'">R</i>';
   return '<i title="'+label+(e.miss?' · OOM':' +'+n(e.gain))+'" class="rn-mark '+(e.miss?'dry':'drink')+'" style="'+left+'"></i>';
  }).join('');
 return '<div class="sv-row rn-curve"><div class="sv-name"><strong>Ronnie</strong><span id="rn-balance">'+manaAt(r,focus)+'</span><small>Mana · '+r.mana.missed+' OOM</small></div>'+
 '<div class="sv-plot" data-sv-trace>'+lines+storms+edges+'<svg class="sv-hp" viewBox="0 0 1000 100" preserveAspectRatio="none" role="img" aria-label="Ronnie mana, first OOM '+oom(r)+'">'+path(ref,true)+path(r,false)+'</svg>'+markers+'<i class="sv-probe"></i></div></div>';
}

function optionsFor(m,plan,tab){
 if(tab==='shields'||tab==='pots'){
  return m.events.filter(e=>e.i===6&&(tab==='pots'?e.kind==='pot'&&!e.inactive:e.kind==='heal')).map(e=>({
   ...e,key:(tab==='pots'?'p':'s')+e.id,label:e.kind==='pot'?e.name:(e.target==='Incoming tank'?(e.id===16?'Theythem':'Bongclam'):e.target)+' · Shield'
  })).sort((a,b)=>(a.t??999)-(b.t??999));
 }
 return currentHeals(m,plan.survival??{hps:550}).planned.map(e=>({...e,label:spellLabel(e.spell)+(e.skip?' · Off':'')}))
  .sort((a,b)=>a.t-b.t||a.key.localeCompare(b.key));
}
function selectedRow(m,data,plan,state){
 const cfg=state.rn,rows=optionsFor(m,plan,cfg.tab);
 const fallback=data.selected.mana.oom?.key;
 return {rows,row:rows.find(e=>e.key===cfg.key)||rows.find(e=>e.key===fallback)||rows[0]};
}
function statusFor(row,data){
 if(data.pending&&!row.excluded)return 'Resim to check this cast.';
 const r=data.selected;
 const death=deathAt(r);
 const e=r.mana.records.find(x=>x.key===row.key);
 if(row.skip)return 'Disabled for this plan.';
 if(!e&&death!=null&&row.t!=null&&row.t>=death)return 'Ronnie died at '+time(death)+'. Action skipped.';
 if(row.excluded)return 'Excluded by the potion cooldown or kit. Check the 120s gap, including the pre-pot.';
 if(row.kind==='pot'&&!potionInfo(row.itemId).mana)return 'This dose shares the potion cooldown and restores no mana.';
 if(!e)return row.t==null?'No pickup before the kill.':'The replay ends before this action.';
 if(e.miss==='OOM')return 'OOM at '+time(e.t)+' · '+n(Math.floor(e.before))+' available of '+n(e.cost)+' required. Cast skipped.';
 if(e.miss)return e.miss+' at '+time(e.t)+' · Cast skipped, no mana spent.';
 if(e.kind==='mana')return 'Restored '+n(e.gain)+' mana'+(e.waste?' · '+n(e.waste)+' lost to cap':'')+'.';
 const delayed=e.requested!==e.t?'Delayed until '+time(e.t)+'. ':'';
 if(!r.log.some(h=>h.key===e.key)){
  if(death!=null&&e.land>=death)return delayed+'Ronnie died at '+time(death)+' before the cast landed.';
  const lost=r.players[e.i]?.death;
  if(lost&&e.land>=lost.t)return delayed+who(e.i)+' died at '+time(lost.t)+'. No effect.';
  if(e.land>=r.stop)return delayed+'Cast started before the replay ended but never landed.';
 }
 if(e.kind==='shield'){
  const prevented=r.log.filter(h=>h.absorbKey===e.key).reduce((sum,h)=>sum+h.absorb,0);
  return who(e.i)+' · '+n(e.cost)+' mana · '+n(prevented)+' damage absorbed.';
 }
 const healed=r.log.filter(h=>h.key===e.key&&h.delta>0).reduce((s,h)=>s+h.delta,0);
 return delayed+time(e.land)+' · '+who(e.i)+' · '+n(e.cost)+' mana · '+n(healed)+' effective healing';
}
const choices=fx=>healChoices.map(id=>[id,spellLabel(id)+' · '+
 (!fx.prayer&&families.prayer.includes(id)?'Talent required':n(castCost(id,fx))+' mana')]);
const targets=()=>[[-1,'Tank at landing'],...P.map((p,i)=>[i,p.name])];
const rank=id=>'R'+spellLabel(id).split(' R').at(-1);
function rankNote(e){
 if(!e?.scheduled||e.spell===e.scheduled)return '';
 return spellLabel(e.scheduled)+' → '+rank(e.spell)+' at '+Math.floor(e.before)+' mana. ';
}
export function rotationPanel(data,plan){
 const cfg={...baseStats,...plan.ronnie,...priestMana(plan)},r={...defaultRotation,...cfg.rotation};
 const fx=healerEffects(cfg.armory,plan.talents?.[6]);
 const mode=[['logged','Logged mix'],['repeat','Repeat'],['manual','Manual']];
 let html='<div class="rn-mode choose">'+mode.map(([k,v])=>btn('mode:'+k,v,'','aria-pressed="'+(r.mode===k)+'"')).join('')+'</div>';
 if(r.mode==='logged'){
  html+='<div class="tiny">Use the logged tank heal mix with Renew about every 15s. Higher HPS shortens the gap between casts.</div>'+
    '<div class="two rn-pair">'+number('hps',plan.survival?.hps??550,'Tempo (HPS)',0,2500,25)+clockField('shift',cfg.shift,'Shift (sec)',-20,20)+'</div>';
 }else if(r.mode==='repeat'){
  html+='<div class="two rn-pair">'+clockField('start',r.start,'Start',0,600)+clockField('interval',r.interval,'Every',1.5,60)+'</div>'+
   '<div class="tiny">Seconds or m:ss · Tenths allowed</div>'+
   select('cycleTarget',targets(),r.target,'Target')+
   '<div class="apart"><span class="mini">Repeat in order</span>'+btn('append','+ Step','link',r.sequence.length>=12?'disabled':'')+'</div>'+
   '<div class="rn-order">'+r.sequence.map((id,j)=>'<div><span class="ice">'+(j+1)+'</span>'+
    select('seq:'+j,choices(fx),id,'Step '+(j+1))+btn('up:'+j,'↑','rn-op','aria-label="Move step '+(j+1)+' earlier" '+(j?'':'disabled'))+
    btn('cut:'+j,'×','rn-op','aria-label="Remove step '+(j+1)+'" '+(r.sequence.length===1?'disabled':''))+'</div>').join('')+'</div>'+
   '<div class="tiny">One step every '+r.interval+'s. Repeats every '+n10(r.interval*r.sequence.length)+'s. Individual cast edits stay with their numbered slot.</div>';
 }else{
  const manual=Object.keys(cfg.edits).filter(k=>k.startsWith('x')).length;
  html+='<div class="note">Only added heals, shields, potions and runes run. Automatic schedules are paused. '+manual+' added heals.</div>'+
   (data?btn('add','+ Add a timed heal','btn full',manual>=100?'disabled':''):'');
 }
 html+='<div class="rn-rules stack">'+select('rule',[['off','Use scheduled ranks'],['full','Highest logged ranks'],['short','Downrank if unaffordable'],['mana','Downrank at low mana']],r.rule,'Spell ranks');
 if(r.rule==='mana')html+='<div class="rn-threshold">'+number('threshold',r.threshold,'At or below (%)',1,100)+'<span class="tiny">≤ '+n(Math.floor(r.threshold*cfg.pool/100))+' mana</span></div>';
 if(r.rule==='short'||r.rule==='mana'){
  html+='<div class="rn-fallback">'+['flash','greater','renew','prayer'].map(k=>{
   const [high,...low]=families[k];
   return select(k,[[0,'Keep rank'],...low.map(i=>[i,rank(i)+' · '+castCost(i,fx)+' mana'])],r[k],spell(high).name.split(' (')[0]);
  }).join('')+'</div><span class="tiny">Uses a cheaper rank of the same spell at cast start. Locked casts keep their rank. Heal has only one logged rank.</span>';
  if(r.flash)html+='<span class="tiny">Flash Heal '+rank(r.flash)+' uses '+spell(r.flash).amounts.length+' heals across all player targets. Small sample.</span>';
 }else html+='<div class="tiny">'+(r.rule==='full'?'Automatic casts use the highest sampled rank.':'Scheduled casts may already include lower ranks. No automatic substitutions.')+'</div>';
 if(r.mode!=='manual'&&(r.rule!=='mana'||r.threshold!==20))html+=btn('economy','Try downranking at 20% mana','link');
 if(!fx.prayer)html+='<div class="glow">Prayer of Mending is unlearned. Its casts will be skipped.</div>';
 if(!data)return html+btn('resetRotation','Reset rotation settings')+'</div>';
 const a=data.selected.mana;
 const first=a.records.find(x=>!x.miss&&x.scheduled&&x.cost<castCost(x.scheduled,fx));
 const conflicts=a.records.filter(e=>e.miss&&e.miss!=='OOM'&&e.kind!=='mana');
 html+='<div class="note rn-discount"><strong>Roll '+data.number+' · '+a.downranks+' downrank'+(a.downranks===1?'':'s')+'</strong>'+
  '<span>'+n(a.discount)+' mana saved on those casts</span>'+
  (first?btn('pick:'+first.key,'Inspect '+time(first.t)+' · '+spellLabel(first.scheduled)+' → '+rank(first.spell)):'')+
  (conflicts.length?btn('pick:'+conflicts[0].key,conflicts.length+' skipped · '+time(conflicts[0].t),'link bad'):'')+'</div>';
 return html+btn('resetRotation','Reset rotation settings')+'</div>';
}
const n10=v=>Math.round(v*10)/10;
export function editRotation(action,value,plan,defaults){
 const [key,arg]=action.split(':');
 if(key==='hps'){
  plan.survival={...defaults,...plan.survival,hps:clamp(Math.round(+value),0,2500)};
  return true;
 }
 if(!['shift','mode','seq','cut','up','append','cycleTarget','start','interval','rule','threshold','flash','greater','renew','prayer','economy','resetRotation'].includes(key))return false;
 if(['shift','start','interval'].includes(key)){
  value=parseTime(value,{fractional:key!=='shift'});
  if(value==null)return true;
 }
 const cfg=plan.ronnie??=structuredClone(baseStats);
 if(key==='shift'){
  cfg.shift=clamp(Math.round(+value),-20,20);return true;
 }
 const r=cfg.rotation??=structuredClone(defaultRotation);
 if(key==='mode')r.mode=arg;
 if(key==='seq')r.sequence[+arg]=+value;
 if(key==='cut'&&r.sequence.length>1)r.sequence.splice(+arg,1);
 if(key==='up'&&+arg>0)r.sequence.splice(+arg-1,0,...r.sequence.splice(+arg,1));
 if(key==='append'&&r.sequence.length<12)r.sequence.push(10917);
 if(key==='cycleTarget')r.target=+value;
 if(key==='start')r.start=n10(clamp(+value,0,600));
 if(key==='interval')r.interval=n10(clamp(+value,1.5,60));
 if(key==='rule')r.rule=value;
 if(key==='threshold')r.threshold=Math.round(clamp(+value,1,100));
 if(['flash','greater','renew','prayer'].includes(key))r[key]=+value;
 if(key==='economy')Object.assign(r,{rule:'mana',threshold:20});
 if(key==='resetRotation'){
  delete cfg.rotation;
  cfg.shift=0;
  if(plan.survival)plan.survival.hps=defaults.hps;
 }
 return true;
}

export const recoveryDetail=e=>n(e.delta)+' HP restored · '+n(e.raw-e.delta)+' overheal';
function runePanel(m,run){
 const planned=[...(m.ronnie?.runes??[]),...(m.ronnie?.recoveryHeals??[])].sort((a,b)=>a.at-b.at);
 const auto=!planned.length&&recoveryInfo(m.ronnie?.autoRecoveryHeal??(m.ronnie?.autoRune?20520:null));
 const uses=auto?(auto.heal?run.log.filter(e=>e.i===6&&e.kind==='recovery'&&e.auto):
  run.mana.records.filter(e=>e.kind==='rune')).map(e=>({id:e.itemId,at:e.t})):planned;
 const death=deathAt(run);
 return '<div class="stack"><div class="apart"><span class="mini">Recovery items</span><button class="link" data-act="consumes:recovery" type="button">'+
  (auto?'Edit auto use':uses.length?'Edit schedule':'Add item')+' →</button></div>'+
  (auto?'<span class="tiny">Auto · '+auto.name+' · '+(uses.length?'Used in this replay':'Unused in this replay')+'</span>':'')+
  (uses.length?uses.map(({id,at})=>{
   const item=recoveryInfo(id);
   const record=item.heal?run.log.find(e=>e.i===6&&e.kind==='recovery'&&e.t===at&&e.itemId===id):
    run.mana.records.find(e=>e.kind==='rune'&&e.t===at);
   const detail=record?(item.heal?recoveryDetail(record):runeDetail(run,record)):
    death!=null&&death<=at?'Skipped after death':'Outside this replay';
   return '<div class="tiny">'+time(at)+' · '+item.name+'<br>'+detail+'</div>';
  }).join(''):auto?'':'<span class="tiny">Runes, Healthstones and tubers share a 120s cooldown separate from potions.</span>')+'</div>';
}
function editPanel(m,data,plan,state){
 const cfg=state.rn,tab=cfg.tab;
 const {rows,row}=selectedRow(m,data,plan,state);
 let html='<div class="rn-tabs choose">'+[['rotation','Rotation'],['heals','Casts'],['shields','Shields'],['pots','Pots']].map(([k,v])=>btn('tab:'+k,v,'','aria-pressed="'+(tab===k)+'"')).join('')+'</div>';
 if(tab==='rotation')return html+rotationPanel(data.pending?null:data,plan);
 if(tab==='pots')html+=runePanel(m,data.selected);
 if(tab==='pots'&&!rows.length)return html+'<div class="note">Ronnie’s potion slots are open. Add a dose in Consumables.</div><button class="link" data-act="consumes:potions" type="button">Choose potions →</button>';
 if(tab==='heals')html+='<div class="apart"><span class="mini">Raid heals</span>'+btn('add','+ Add heal','link',Object.keys(plan.ronnie?.edits??{}).filter(x=>x.startsWith('x')).length>=100?'disabled':'')+'</div>';
 if(!row)return html+'<span class="tiny">No casts scheduled in this fight.</span>';
 const val=row.t??0;
 html+=select('slot',rows.map(e=>[e.key,time(e.t)+' · '+e.label]),row.key,tab==='pots'?'Potion dose':'Scheduled cast');
 const f=tab==='heals';
 html+='<div class="rn-time"><div class="apart"><b class="clocknum">'+time(row.t)+'</b><span class="tiny">From pull · seconds or m:ss</span></div><div class="timefield">'+
  btn('step:-1','−','btn','aria-label="One second earlier"')+clockField('at',val,'Cast time',f?0:row.custom?-600:-180,600)+btn('step:1','+','btn','aria-label="One second later"')+'</div></div>';
 if(tab==='pots'&&cfg.potionError)html+='<div class="tiny bad" role="alert">'+cfg.potionError+'</div>';
 if(f){
  const spec=spell(row.spell),values=spec.amounts;
  const unit=families.renew.includes(row.spell)?'tick':families.prayer.includes(row.spell)?'proc':'heal';
  const fx=healerEffects(plan.ronnie?.armory,plan.talents?.[6]);
  const mean=values.reduce((s,v)=>s+healAmount(row.spell,v,fx),0)/values.length;
  html+=select('spell',choices(fx),row.spell,'Spell and rank')+
   '<div class="tiny">'+(castLength(row.spell)?castLength(row.spell,fx)+'s cast':'Instant')+' · '+n(mean)+' avg per '+unit+' before overheal · '+values.length+(spec.pooled?' all-player samples':' tank samples')+'</div>'+
   select('autoRank',[[0,'Lock this rank'],[1,'Follow rotation rule']],+followsRule(row,plan.ronnie?.edits??{}),'Rank on this cast')+
   select('target',targets(),row.target,'Target')+
   (unit==='proc'?'<span class="tiny">Only the first hit that takes HP and leaves this player alive triggers a heal. Expires after 30s. No bounces.</span>':'');
 }else if(tab==='shields'){
  html+=select('shieldTarget',['Incoming tank',...P.map(p=>p.name)].map(n=>[n,n]),row.target,'Shield target');
 }else html+=select('potion',doseChoices,row.name,'Potion type');
 html+='<div class="note '+(row.excluded||data.selected.mana.records.some(e=>e.key===row.key&&e.miss)?'warning':'')+'">'+(data.pending?'':rankNote(data.selected.mana.records.find(e=>e.key===row.key)))+statusFor(row,data)+'</div>';
 if(!row.custom)html+='<div class="apart wrap">'+(f?btn('skip',row.skip?'Enable heal':'Skip heal'):'')+btn('restore',row.key[0]==='x'?'Delete heal':'Reset action')+'</div>';
 if(tab==='pots')html+='<div class="tiny">'+potionInfo(row.itemId).note+' Doses share a 120s cooldown. The replay tracks mana returns up to Ronnie’s cap.</div>'+
  (rows.some(e=>!e.custom&&e.id===45&&e.itemId===13444)?btn('latepot','Try second mana pot at 3:35','btn full'):'')+
  '<button class="link" data-act="consumes:potions" type="button">Manage potion doses →</button>';
 return html;
}
export function healingControls(m,data,plan,state){
 const cfg=priestMana(plan),death=deathAt(data.selected);
 return '<div class="inset stack rn-editor"><div class="apart"><h2>Ronnie</h2><span class="tiny">Holy Priest · Group '+plan.groups[6]+'</span></div>'+
 (death!=null?'<div class="note warning">Ronnie died at '+time(death)+'. Casting stops here. Active Renew and shields continue.</div>':'')+
 editPanel(m,data,plan,state)+
 '<div class="stack rn-stats">'+select('manaSource',[['buffs','Estimate with raid buffs'],['fixed','Use fixed values']],cfg.fixed?'fixed':'buffs','Mana model')+
 '<div class="two">'+number('pool',cfg.pool,'Mana pool',1,30000)+number('mp5',cfg.mp5,'Mana per 5s',0,2000)+'</div>'+
 '<span class="tiny">'+(cfg.fixed?'Mana and recovery stay fixed when the build or buffs change.':'Holy Priest medians adjusted for gear, talents, buffs and consumables. Editing either value fixes both.')+'</span>'+
 '<button class="link" data-act="support" type="button">Review Ronnie’s buffs →</button><button class="link" data-act="consumes" type="button">Edit Ronnie’s consumables →</button></div>'+
 '<button type="button" class="btn full" data-sv="pin">Use this plan as reference</button>'+
 '<div class="apart wrap">'+btn('reset',plan.ronnie?.armory||plan.talents?.[6]!=null||plan.consumables?.[6]?.sequence||plan.consumables?.[6]?.runes?.length||plan.consumables?.[6]?.autoRecovery?'Reset healing only':'Reset Ronnie')+btn('unpin','Default reference')+'</div></div>';
}
export function totalsByRank(run){
 const rows=new Map(),paid=new Map();
 for(const e of run.mana.records){
  if(!e.spell)continue;
  if(!rows.has(e.spell))rows.set(e.spell,{id:e.spell,key:e.key,count:0,missed:0,mana:0,heals:0,absorbed:0});
  const row=rows.get(e.spell);
  if(e.miss){row.missed++;continue}
  row.count++;row.mana+=e.cost;paid.set(e.key,row);
 }
 for(const h of run.log){
  if(h.delta>0&&paid.has(h.key))paid.get(h.key).heals+=h.delta;
  if(h.absorb&&paid.has(h.absorbKey))paid.get(h.absorbKey).absorbed+=h.absorb;
 }
 return Array.from(rows.values()).sort((a,b)=>b.mana-a.mana);
}
function rankTable(run){
 const rows=totalsByRank(run);
 if(!rows.length)return '<span class="tiny">No spells before the replay ended.</span>';
 return '<div class="rn-by-rank"><div class="tiny"><span>Spell</span><span>Paid</span><span>Missed</span><span>Mana</span><span>HP</span></div>'+
  rows.map(r=>btn('pick:'+r.key,'<span>'+spellLabel(r.id)+'</span><span>'+r.count+'</span><span class="'+(r.missed?'bad':'')+'">'+r.missed+'</span><span>'+n(r.mana)+'</span><span>'+n(r.heals+r.absorbed)+'</span>','')).join('')+'</div>'+
  '<span class="tiny">Roll '+run.number+' · HP shows effective healing or shield damage absorbed. Missed includes unaffordable casts and timing conflicts. Select a spell to inspect its first attempt.</span>';
}
export function healerLedger(data,focus,byRank=false){
 const r=data.selected,a=r.mana,b=data.reference.mana;
 const all=a.records,t=focus??a.oom?.t??r.stop;
 const index=all.findIndex(e=>e.t>=t-.01);
 const start=clamp((index<0?all.length:index)-4,0,Math.max(0,all.length-9));
 const show=all.slice(start,start+9);
 const stat=(label,value,old)=>'<div><span>'+label+'</span><b>'+n(value)+' <small>/ '+n(old)+'</small></b></div>';
 const uses=m=>m.records.filter(e=>e.kind==='rune').length;
 const runes=a.runeHealth||b.runeHealth?
  stat('Runes used',uses(a),uses(b))+stat('Rune mana',a.runeGained,b.runeGained)+
  stat('Lost to cap',a.runeWasted,b.runeWasted)+stat('Rune HP lost',runeLoss(r),runeLoss(data.reference)):'';
 const head='<div class="rn-ledger"><div class="apart wrap"><h3>Ronnie’s casts</h3><div class="choose">'+
 btn('table:casts','By time','','aria-pressed="'+!byRank+'"')+btn('table:rank','By rank','','aria-pressed="'+byRank+'"')+'</div></div>'+
 '<span class="tiny">Current / reference through each outcome'+(deathAt(r)!=null?' · Ronnie died at '+time(deathAt(r)):'')+'</span>'+
 '<div class="rn-totals">'+stat('Mana spent',a.spent,b.spent)+stat('From potions',a.gained,b.gained)+stat('Effective heals',a.effective,b.effective)+stat('Overhealing',a.overheal,b.overheal)+runes+'</div>';
 if(byRank)return head+rankTable(r)+'</div>';
 function castRow(e){
  const css='rn-cast '+(e.miss?'bad':e.gain?'success':'')+(Math.abs(e.t-t)<.1?' chosen':'');
  const detail=e.kind==='rune'?'<small class="glow">'+runeDetail(r,e)+'</small>':
   e.scheduled&&e.scheduled!==e.spell?' <small class="ice">from '+rank(e.scheduled)+'</small>':'';
  const action='<span>'+time(e.t)+'</span><span>'+name(e)+' '+detail+(e.miss?' · '+e.miss:'')+'</span><span>'+who(e.i)+'</span>'+
   '<span>'+(e.miss?'—':e.cost?'−'+n(e.cost):'+'+n(e.gain))+'</span><span>'+n(Math.floor(e.after))+'</span>';
  return e.kind==='rune'?'<button type="button" class="'+css+'" data-act="consumes:recovery" title="Edit Ronnie’s runes">'+action+'</button>':btn('pick:'+e.key,action,css);
 }
 return head+'<div class="rn-list"><div class="rn-cast tiny"><span>Start</span><span>Action</span><span>Target</span><span>Mana Δ</span><span>Left</span></div>'+
 show.map(castRow).join('')+'</div>'+
 '<div class="tiny">Select a cast to move it. OOM is the first spell with insufficient mana. A failed cast spends nothing. '+(a.oom?(a.recovered!=null?'Next paid cast at '+time(a.recovered)+'.':'No later paid cast before the replay ended.'):'')+'</div></div>';
}

export function healingNotes(){
 return '<p>Ronnie uses a proxy from '+peers.traces.length+' Holy Priest performances across '+new Set(peers.traces.map(t=>t.index)).size+' kills. Their '+peers.casts+' mana snapshots give a median initial cap of '+n(peers.pool)+' and estimated '+n(peers.mp5)+' mana per 5s across '+peers.regenIntervals+' uncapped intervals. This includes buffs and other returns. Passive recovery is smoothed between casts. The standard raid is the baseline. Changes to Lute, Candle, Fish Bowl and Kings use Tabbi’s WoWSims Intellect differences at 15 mana per point as a proxy. Wisdom or Mana Well and party Mana Spring adjust recovery. Consumables add their effective Intellect, flat mana and MP5 relative to the Expensive DPS consumes tier. Ronnie’s personal gear, talents and spirit ticks are unknown.</p>'+
 '<p>The default schedule uses 550 nominal HPS to space casts. It mixes ranks by logged tank-heal frequency and reserves Renew about every 15s. By default, heals target the tank at landing. You can assign casts to any of the seven players, including Ronnie, across both groups. All casts share one mana pool and schedule. Renew ticks every 3s for 15s. Prayer of Mending heals only on the first hit that costs its target HP and leaves them alive within 30s. Bounces and free casts are omitted.</p>'+
 '<p>Repeat sets the time between planned starts. Manual keeps added heals and the separate shield, potion and recovery schedules. Edits to generated casts belong to the selected schedule. Added heals and explicitly selected ranks are locked unless set to follow the rotation. Downranking uses mana at cast start, after any potion and rune at that time. Mana saved compares the scheduled and paid costs of successful substitutions.</p>'+
 '<p>Dark Runes share a 120s recovery cooldown with Healthstones and Whipper Root Tubers. Potions have a separate cooldown. Auto checks before each available heal or shield, after any simultaneous potion. Ronnie uses a rune when missing at least 1,200 mana or when he needs mana to afford that cast. Each rune restores 900–1,500 mana and deals 600–1,000 base Shadow damage before absorbs. Personal damage modifiers, resists and critical hits are omitted. The mana check ignores HP, so a rune can kill Ronnie.</p>'+
 '<p>Healing amounts before overheal come from logged tank heals by rank, even when targeting other players. Flash Heal ranks 1 and 5 use 5 and 6 logged heals across all player targets, respectively. Only ranks with a recorded paid cost and healing sample are selectable.</p>'+
 '<p>Mana is reserved at cast start. Flash Heal takes 1.5s, Heal and Greater Heal take 3s, and instant spells reserve 1.5s. Scheduled shields take priority, then edited heals. Automatic casts can wait up to 3s for an opening. Overlapping manual casts are skipped. A missed cast leaves its reserved time empty. No automatic retries.</p>'+
 '<p>The logs include '+peers.potions+' Major Mana Potion uses. Since mana snapshots include intervening recovery, the replay samples each potion’s own range, including <a href="https://www.wowhead.com/forever/item=13444/major-mana-potion" target="_blank" rel="noreferrer">1,350–2,250 for Major Mana</a>. Percentage potions use maximum mana. Each plan respects the shared cooldown and mana cap. Potion bonuses to healing power are omitted. If Ronnie dies, casting stops. Renew and shields already applied stay active until they expire or are consumed.</p>';
}
export function chooseCast(state,key){
 delete state.rn.potionError;
 state.rn.byRank=false;
 state.rn.tab=key[0]==='s'?'shields':key[0]==='p'?'pots':'heals';state.rn.key=key;
 state.healing=true;
}
export function editRonnie(action,value,state,m,data,plan,defaults,defaultCasts){
 const cfg=state.rn;
 delete cfg.potionError;
 const canMoveDose=(event,at)=>{
  const error=potionMoveError(m,event,at);
  if(error)cfg.potionError=error;
  return !error;
 };
 const [key,arg]=action.split(':');
 if(key==='table'){cfg.byRank=arg==='rank';return}
 const row=cfg.tab==='rotation'?null:selectedRow(m,data,plan,state).row;
 const config=()=>plan.ronnie??=structuredClone(baseStats);
 const patch=edits=>{
  const v=config();v.edits[row.key]={...v.edits[row.key],...edits};cfg.key=row.key;
 };
 const timeline=edits=>{
  patchEvent(plan,row,edits);cfg.key=row.key;
  if(row.kind==='pot')state.clearPack=true;
 };
 if(key==='tab'){cfg.tab=arg;cfg.key=arg==='pots'?'p44':arg==='shields'?'s6':''}
 else if(editRotation(action,value,plan,defaults)){
  if(key!=='hps'&&key!=='shift'){cfg.key='';state.zoom='all'}
 }
 else if(key==='slot'||key==='pick')chooseCast(state,value??arg);
 else if(key==='oom'||key==='find'){
  if(key==='find'){
   for(let j=0;j<data.outcomes.length;j++){
    const idx=(data.number+j)%data.outcomes.length;
    if(data.outcomes[idx].oom!=null){state.number=idx+1;break}
   }
   state.focus=data.outcomes[state.number-1].oom;state.healing=true;state.zoom='all';return;
  }
  const miss=data.selected.mana.oom;
  if(miss){chooseCast(state,miss.key);state.focus=miss.t;state.zoom='all'}return;
 }
 else if(key==='manaSource'){
  const {pool,mp5}=priestMana(plan);
  Object.assign(config(),value==='fixed'?{pool,mp5,fixedMana:true}:{pool:baseStats.pool,mp5:baseStats.mp5,fixedMana:false});
 }
 else if(key==='pool'||key==='mp5'){
  const {pool,mp5}=priestMana(plan);Object.assign(config(),{pool,mp5,fixedMana:true});
  const [min,max]=({pool:[1,30000],mp5:[0,2000]})[key];
  config()[key]=clamp(Math.round(+value),min,max);
 }
 else if(key==='add'){
  const edits=config().edits;
  const id=Array.from({length:100},(_,j)=>'x'+j).find(k=>!edits[k]);
  if(id){cfg.tab='heals';edits[id]={t:Math.round(clamp(state.focus??m.swap??10,0,m.kill-1)*10)/10,spell:10917,target:-1};cfg.key=id}
 }
 else if(key==='reset'){
  if(plan.ronnie?.armory)plan.ronnie={...structuredClone(baseStats),armory:plan.ronnie.armory};
  else delete plan.ronnie;
  for(const id of plan.consumables?.[6]?.sequence?[6,16]:[6,16,43,44,45])delete plan.changes[id];
  if(plan.survival)plan.survival.hps=defaults.hps;
  state.clearPack=true;cfg.key='';
 }
 else if(key==='unpin'){state.pinned={...defaultCasts};state.pinLabel='';return}
 else if(key==='latepot'&&!plan.consumables?.[6]?.sequence){
  if(!canMoveDose(m.events[45],215))return;
  plan.changes[45]={off:215,anchor:'pull',name:potions[2]};cfg.key='p45';state.clearPack=true;
 }else if(row){
  if(key==='target')patch({target:+value});
  if(key==='spell'){
   patch({spell:+value});delete config().edits[row.key].autoRank;
  }
  if(key==='autoRank')patch({autoRank:value==='1'});
  if(key==='skip'){
   const existing=config().edits[row.key];
   if(!row.skip)patch({skip:true});
   else if(existing){
    delete existing.skip;
    if(!Object.keys(existing).length)delete config().edits[row.key];
   }
  }
  if(key==='restore'&&!row.custom){
   if(row.kind==='pot'&&!canMoveDose(row,defs[row.id].off))return;
   if(isDirect(row.key))delete config().edits[row.key];
   else {delete plan.changes[row.id];if(row.kind==='pot')state.clearPack=true}
   cfg.key='';
  }
  if(key==='potion'&&row.kind==='pot'&&doseChoices.some(([name])=>name===value)){
   if(row.custom)timeline({name:value});
   else{
    editSequence(plan,m,6,'coPotion',row.id,potionIDs[potions.indexOf(value)]);
    cfg.key=row.key;state.clearPack=true;
   }
  }
  if(key==='shieldTarget')timeline({target:value});
  if(key==='step'||key==='at'){
   const v=key==='step'?(row.t??0)+Number(arg):parseTime(value,{fractional:isDirect(row.key)});
   if(v==null)return;
   if(isDirect(row.key))patch({t:Math.round(clamp(v,0,600)*10)/10});
   else if(row.kind==='heal'&&m.anchors[row.anchor]!=null)timeline({off:clamp(Math.round(v),-180,600)-m.anchors[row.anchor]});
   else{
    const off=clamp(Math.round(v),row.custom?-600:-180,600);
    if(row.kind==='pot'&&!canMoveDose(row,off))return;
    timeline({anchor:'pull',off});
   }
  }
 }
 state.focus=null;
}
