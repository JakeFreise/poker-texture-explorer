import {people} from './projection.js?v=1';
import {shortAction,makeScript,validateScript,snapshot,tierKit} from './encounter.js?v=3';
import {exchange,cached} from './sync.js?v=pull5';

const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const actors=[-1,0,1,2,3,4,5,6],name=i=>i===-1?'Chillhowl':people[i].alias;
const tags=['Bare Minimum','Team Player','Sweat Lord'];
const pretty=t=>{const v=Math.round(10*t);return Math.floor(v/600)+':'+String(Math.floor(v/10)%60).padStart(2,'0')+(v%10?'.'+v%10:'')};
const seen={start:'Cast start',cast:'Cast',gain:'Aura gained',loss:'Aura lost',death:'Death',melee:'First swing',signal:'Boss signal'};
const signed=t=>Math.abs(t)<.05?'On time':Math.abs(t).toFixed(1)+'s '+(t>0?'late':'early');
const labels={other:'Logged only',plan:'Planned',partial:'Window cut short',conditional:'Conditional',future:'Beyond pull',unseen:'Not seen'};
const cueNote=r=>r.relative?signed(r.relative.delta)+' vs '+r.relative.name:'—';
const note=r=>r.status==='paired'?signed(r.actual.t-r.p.t):labels[r.status];
const eventLabel=a=>seen[a.type]+(a.target?' → '+a.target:'');
const tierOf=(q,i)=>[0,1,2].find(t=>tierKit(i,t).every((x,k)=>q[k]===x));

const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
export function defaultScript(url){
 const sc=makeScript();
 try{
  const roster=cached();
  if(roster.some(x=>x.tier!=null))sc.kits=snapshot(roster);
 }catch{}
 return clockScript(sc,url);
}
export function clockScript(src,url){
 if(!url.has('kits'))return src;
 try{
  const kits=url.get('kits').split('_').map(row=>row.split('.').map(Number));
  return validateScript({...src,kits,deceit:url.get('deceit')!=='0',pickup:Number(url.get('pickup')||5)});
 }catch{return src}
}
export function setupScript({current,change,disabled}){
 $('actor').innerHTML=actors.map(i=>'<option value="'+i+'">'+name(i)+'</option>').join('');
 $('actor').value='0';
 function render(){
   const s=current();
   $('scriptFields').disabled=disabled();
   $('deceit').checked=s.deceit;$('pickup').value=s.pickup;$('pickup').disabled=!s.deceit;
   $('kitChoices').innerHTML=s.kits.map((q,i)=>{
     const tier=tierOf(q,i), label=q[0]+' oil · '+q[1]+' Flurry · '+q[3]+' frost'+(i<3?' · '+q[2]+' rage':i>=5?' · '+q[4]+' mana':'');
     return '<label><span>'+name(i)+'</span><select aria-label="'+name(i)+' kit" data-kit="'+i+'">'+
       (tier==null?'<option value="" disabled selected>Custom kit</option>':'')+tags.map((v,j)=>'<option value="'+j+'" '+(tier===j?'selected':'')+'>'+v+'</option>').join('')+
       '</select><small>'+label+'</small></label>';
   }).join('');
   $('extras').innerHTML=s.extra.map((e,i)=>'<div>'+pretty(e.t)+' · '+name(e.i)+' · '+esc(e.name)+' <button data-remove="'+i+'">Remove</button></div>').join('');
 }
 $('kitSource').textContent='Packed quantities include backups and pre-pots. Unset brackets default to Team Player. Load the latest roster before locking.';
 $('kitChoices').onchange=e=>{
   if(disabled())return;
   const i=Number(e.target.dataset.kit);
   current().kits[i]=tierKit(i,+e.target.value);$('kitSource').textContent='Local kit updated. The shared raid matrix is unchanged.';change();
 };
 $('matrixKits').onclick=async()=>{
   const original=current(),before=JSON.stringify(original);
   $('matrixKits').disabled=true;
   try{
    const {rows}=await exchange();
    if(disabled()||original!==current()||JSON.stringify(current())!==before){$('kitSource').textContent='The plan changed while loading. Kept your existing kits.';return}
    original.kits=snapshot(rows);
    $('kitSource').textContent='Loaded '+rows.filter(x=>x.tier!==null).length+' confirmed kits. Unset brackets use Team Player.';change();
   }catch{$('kitSource').textContent='Could not load the raid matrix. Your kit choices are unchanged.'}
   finally{$('matrixKits').disabled=false}
 };
 $('deceit').onchange=()=>{if(!disabled()){current().deceit=$('deceit').checked;change()}};
 $('pickup').onchange=()=>{const el=$('pickup');if(!disabled()&&el.checkValidity()&&el.value)current().pickup=+el.value;change()};
 $('addMark').onsubmit=e=>{
   e.preventDefault();if(disabled())return;
   const s=current(),v={i:+$('actor').value,t:+$('atSec').value,name:$('spell').value.trim()};
   if(!v.name||s.extra.length>=100){$('kitSource').textContent='Use a spell name and up to 100 additional casts.';return}
   if(s.extra.some(x=>x.i===v.i&&x.name===v.name&&x.t===v.t))return;
   s.extra.push(v);$('spell').value='';$('kitSource').textContent='Added '+v.name+' at '+pretty(v.t)+'. Events beyond the modeled kill are hidden.';change();
 };
 $('extras').onclick=e=>{if(!disabled()&&e.target.dataset.remove!=null){current().extra.splice(+e.target.dataset.remove,1);change()}};
 return render;
}

export function makeTimeline({refresh,seek,focus}){
 let state,marks=[],audit=[],limit=90,range=null,drag=null,mode='script',data,filter='';
 const name=i=>i===-1?'Chillhowl':(state.roster||people)[i]?.alias||'Other';
 const longName=a=>name(a.i)+' · '+a.name;
 const within=t=>t>=state.a&&t<=state.b;
 const ratio=t=>100*(t-state.a)/(state.b-state.a);
 const inScope=x=>(!state.lanes||state.lanes.includes(x.i))&&(state.who===-1||x.i===-1||x.i===state.who)&&(!filter||x.name.toLowerCase().includes(filter)||x.actual?.name?.toLowerCase().includes(filter));
 const changeRange=(lo,hi,key='custom')=>{
   if(hi-lo<1)return;
   range=[lo,hi,key];limit=90;refresh(true);
 };
 const full=()=>{range=null;limit=90;refresh(true)};
 const defaultWindows=(c,count)=>Array.from({length:count},(_,i)=>{
   const at=c.first+i*51;
   return {at,end:at+11};
 });
 function bounds({c,model,windowEnd,pull,windows}){
   const options=[['Full fight',0,windowEnd],['Opener',0,Math.max(20,c.go+5)]];
   (windows??defaultWindows(c,4)).forEach(({at,end,lag=0},i)=>{
    if(windows&&at>=windowEnd)return;
    options.push(['Squall '+(i+1)+' + Smash',Math.max(0,at-6),Math.min(windowEnd,end+lag+10)]);
   });
   const handoff=model.handoff;
   if(handoff>0&&handoff<windowEnd)options.push(['Final handoff',Math.max(0,handoff-11),Math.min(windowEnd,handoff+48)]);
   if(pull&&pull.duration>1)options.push(['Last 20s of pull',Math.max(0,Math.ceil(pull.duration)-20),Math.min(600,Math.ceil(pull.duration))]);
   if(range&&range[2]==='custom')options.push(['Selection',range[0],Math.min(range[1],windowEnd)]);
   let key=range?.[2]==='custom'?'Selection':range?.[2];
   const valid=options.filter(([,l,h])=>h>l);
   const active=valid.find(r=>r[0]===key)||valid[0];
   if(active===valid[0])range=null;
   $('range').replaceChildren(...valid.map(([text,l,h])=>new Option(text+' · '+pretty(l)+'–'+pretty(h),text,false,text===active[0])));
   $('range').onchange=()=>{
     const [name,l,h]=valid.find(x=>x[0]===$('range').value)??valid[0];
     if(name==='Full fight')full();else changeRange(l,h,name==='Selection'?'custom':name);
   };
   $('unzoom').disabled=!range;
   return active.slice(1);
 }
 function render(input){
   state=input;
   const {c,model,script,pull,who,a,b,sample}=state;
   $('reportName').textContent=!pull?'Plan only':(sample?'Sample wipe':pull.kill?'Kill':pull.ended?'Wipe':'Partial pull')+' · '+pretty(pull.duration);
   $('graphLabel').textContent=state.graphLabel||(who<0?'Raid':name(who))+($('mode').value==='rate'?' DPS':' damage');
   $('timeSpan').textContent=pretty(a)+' – '+pretty(b);
   data=state.timing;
   $('inspect').textContent='';
   const width=$('plot').clientWidth||600;
   $('guide').style.setProperty('--go',ratio(c.go)+'%');
   $('goLine').hidden=!within(c.go);
   const ticks=state.ticks.map(t=>'<i class="tick" style="left:'+ratio(t)+'%"></i>').join('');
   let bands='';
   for(const {at,end} of state.windows??defaultWindows(c,Math.ceil((b-c.first)/51))){
     if(at>=b||end<=a)continue;
     const left=ratio(Math.max(a,at)),right=ratio(Math.min(b,end));
     bands+='<i class="squall" style="left:'+left+'%;width:'+(right-left)+'%"></i>';
   }
   const future=pull&&pull.duration<b?'<i class="noLog" style="left:'+Math.max(0,ratio(pull.duration))+'%"></i>':'';
   mode=$('laneMode').value;filter=$('filter').value.toLowerCase().trim();marks=[];
   const inRange=r=>within(r.t)||r.actual&&within(r.actual.t);
   const events=data.events.filter(r=>inScope(r)&&inRange(r));
   const spells=data.actions.filter(x=>inScope(x)&&(within(x.t)||x.until>a&&x.t<a)&&
     (mode==='cast'?['cast','start','melee','death','signal'].includes(x.type):['gain','loss','death'].includes(x.type)));
   audit=mode==='script'?events:spells.map(x=>({actual:x,i:x.i,t:x.t,name:x.name,kind:x.kind,status:'other'}));
   function line(items,side){
    const list=items.map(r=>({r,x:r[side]})).filter(({x})=>x&&(within(x.t)||x.until>a&&x.t<a)).sort((y,z)=>y.x.t-z.x.t);
    const groups=[];
    for(const {r,x} of list){
     const pos=clamp(ratio(x.t),0,100);
     let g=groups.at(-1);
     if(!g||((pos-g.pos)*width/100)>13){
      g={pos,entries:[]};groups.push(g);
     }
     g.entries.push({r,x});
    }
    let bits='';
    for(const {x} of list)if(x.until!=null&&mode==='gain'){
      const start=Math.max(0,ratio(x.t)),stop=Math.min(100,ratio(x.until));
      bits+='<i class="spanBuff" style="left:'+start+'%;width:'+(stop-start)+'%"></i>';
    }
    groups.forEach(({pos,entries},j)=>{
     const room=((groups[j+1]?.pos??101)-pos)*width/100;
     const {r,x}=entries[0],num=entries.length;
     const ix=marks.push({side,entries})-1;
     const title=entries.slice(0,12).map(({x})=>pretty(x.t)+' '+longName(x)).join(' · ');
     let label=num>1?'×'+num:shortAction(x.name);
     if(num===1&&room<label.length*7+13)label=({Taunt:'T',Sunder:'Su',Flurry:'Fl',Squall:'Sq',Smash:'Sm','FR aura':'FR',Rage:'R',Berserk:'B',Frost:'Fr',Judge:'J',Death:'†',Execute:'Ex'})[label]||label.slice(0,Math.max(1,Math.floor((room-13)/8)));
     const death=entries.some(e=>e.x.type==='death');
     const compact=room<23||mode!=='script'&&room<35;
     bits+='<button type="button" data-mark="'+ix+'" aria-label="'+(side==='p'?'Plan ':'Pull ')+esc(title)+'" class="mark '+(death?'death':r.kind)+(compact?' compact':'')+'" style="left:min('+pos+'%, calc(100% - 10px));max-width:'+Math.max(13,Math.min(105,room-2))+'px">'+(compact?'':esc(label))+'</button>';
    });
    return '<div class="strip '+(side==='p'?'blue':'amber')+'">'+(side==='actual'?future:'')+bits+'</div>';
   }
   const lanes=(state.lanes||actors).filter(i=>who===-1||i===-1||i===who);
   $('bands').innerHTML=lanes.map(i=>{
     const rows=events.filter(r=>r.i===i),hits=audit.filter(r=>r.i===i);
     const actor=state.roster?.[i];
     const caption=i===-1?'Boss':actor?actor.role:people[i].role.split(' ')[0];
     const usePlan=!actor||actor.plan!=null,useLog=pull&&(!actor||actor.actual!=null);

     return '<div class="track"><div class="trackLabel actor'+i+'">'+(i===-1?'<strong>Chillhowl</strong>':'<button data-actor="'+i+'">'+esc(name(i))+'</button>')+'<small>'+esc(caption)+'</small><span class="keys">'+(usePlan?'<b>P</b>':'')+(useLog?'<b>A</b>':'')+'</span></div><div class="timed">'+ticks+bands+(usePlan?line(rows,'p'):'')+(useLog?line(hits,'actual'):'')+'</div></div>';
   }).join('');
   $('trackHelp').textContent=(pull?'P = plan. A = actual. Hatched rows are outside the log. ':'P = plan. Load a pull to see the corresponding actual rows. ')+(mode==='script'?'':'The top row retains the planned key actions. ')+
    'Drag the graph to zoom. Select a mark to inspect it or a player to filter. The green line marks GO.';
   if(state.help)$('trackHelp').textContent=state.help;
   if(mode!=='script'&&!pull)$('inspect').textContent='Load a pull to see '+(mode==='cast'?'casts and first swings.':'aura gains and losses.');
   if(filter&&!audit.length&&!events.length)$('inspect').textContent='No matching events in this selection.';
   ledger();
 }
 function describe({r,x}){
   const delta=r.p&&r.actual?' · '+note(r)+(r.relative?' from pull · '+cueNote(r)+' at '+pretty(r.relative.t):''):'';
   return longName(x)+' · '+(r.p?'Plan '+pretty(r.p.t)+(r.p.conditional?' if needed':''):'')+
    (r.actual?(r.p?' / ':'')+'Pull '+pretty(r.actual.t)+' · '+eventLabel(r.actual):state.pull?' · '+note(r):'')+delta;
 }
 function ledger(){
   const scripted=mode==='script';
   const matches=audit.filter(r=>r.p&&r.actual).length;
   $('ledgerTitle').textContent=(scripted?'Timing comparison':'Log events')+' · '+audit.length+(scripted&&state.pull?(audit.length===1?' row · ':' rows · ')+matches+' matched':'');
   $('auditHelp').textContent=scripted?'Each planned use is paired with one nearby cast or aura for that player. From pull measures absolute timing. Vs boss subtracts the delay of the preceding matched Squall or Smash. This is a timing reference, not proof of a cause. An unobserved action may be absent from the log. Conditional actions depend on HP, mana or threat.':'Showing the selected range. A buff bar spans a logged gain and removal. Cast starts and successes are listed separately.';
   $('logHead').innerHTML='<tr><th>Source</th><th>Ability</th>'+(scripted?'<th>Plan</th><th>Pull</th><th>From pull</th><th>Vs boss</th>':'<th>Time</th><th>Event</th><th>Target</th>')+'</tr>';
   if(!$('ledger').open)return;
   $('showMore').hidden=audit.length<=limit;
   $('logRows').innerHTML=audit.slice(0,limit).map(({i,p,actual:x,name:spell,status},j)=>{
     const row=audit[j],both=p&&x;
     const more=scripted?'<td>'+(p?pretty(p.t):'—')+'</td><td>'+(x?pretty(x.t):'—')+'</td><td class="'+(both&&Math.abs(p.t-x.t)>=3?'gold':'')+'">'+note(row)+'</td><td>'+cueNote(row)+'</td>':'<td>'+pretty(x.t)+'</td><td>'+seen[x.type]+'</td><td>'+esc(x.target||'—')+'</td>';
     return '<tr><td>'+esc(name(i))+'</td><td><button data-logrow="'+j+'">'+esc(spell)+'</button></td>'+more+'</tr>';
   }).join('')||'<tr><td colspan="5">No events in this selection</td></tr>';
 }
 $('showMore').onclick=()=>{limit+=150;ledger()};
 $('ledger').ontoggle=ledger;
 $('logRows').onclick=e=>{
   const j=e.target.closest('[data-logrow]')?.dataset.logrow;
   if(j==null)return;
   const r=audit[j],x=r.actual||r.p;
   seek(clamp(Math.round(x.t),state.a,state.b));$('inspect').textContent=describe({r,x});$('inspect').scrollIntoView({block:'center'});
 };
 const point=e=>{
   const rect=$('plot').getBoundingClientRect();
   return state.a+clamp((e.clientX-rect.left)/rect.width,0,1)*(state.b-state.a);
 };
 function hint(e){
   const t=point(e),m=e.target.closest('[data-mark]');
   const txt=m?marks[+m.dataset.mark].entries.slice(0,5).map(describe).join('\n'):state.tooltip(Math.round(t));
   const tip=$('tip');tip.textContent=txt;tip.hidden=false;
   tip.style.left=clamp(e.clientX+14,8,window.innerWidth-tip.offsetWidth-8)+'px';
   tip.style.top=(e.clientY+22+tip.offsetHeight>window.innerHeight?Math.max(6,e.clientY-tip.offsetHeight-9):e.clientY+20)+'px';
   $('hoverLine').hidden=false;$('hoverLine').style.left=ratio(t)+'%';
 }
 const hide=()=>{$('tip').hidden=true;$('hoverLine').hidden=true};
 $('tracks').onpointermove=e=>{
   if(drag!=null){
    const t=point(e);$('selection').style.left=ratio(Math.min(t,drag))+'%';$('selection').style.width=Math.abs(ratio(t)-ratio(drag))+'%';return;
   }
   if(e.pointerType==='touch'||!e.target.closest('#plot,.timed'))hide();else hint(e);
 };
 $('tracks').onpointerleave=hide;
 $('tracks').onpointerdown=e=>{
   if(e.button!==0||!e.target.closest('#plot,.timed')||e.target.closest('button'))return;
   hide();drag=point(e);$('tracks').setPointerCapture(e.pointerId);
 };
 $('tracks').onpointercancel=()=>{drag=null;$('selection').style.width='0'};
 $('tracks').onpointerup=e=>{
   if(drag==null)return;
   const t=point(e),start=drag;drag=null;$('selection').style.width='0';
   if(Math.abs(t-start)>=2)changeRange(Math.floor(Math.min(start,t)),Math.ceil(Math.max(start,t)));
   else seek(Math.round(t));
 };
 $('bands').onclick=e=>{
   const el=e.target.closest('button');if(!el)return;
   hide();
   if(el.dataset.actor!=null){focus(state.who===+el.dataset.actor?-1:+el.dataset.actor);return}
   const group=marks[+el.dataset.mark];if(!group)return;
   seek(Math.round(group.entries[0].x.t));
   $('inspect').textContent=group.entries.map(describe).join('\n');
 };
 $('unzoom').onclick=full;
 $('laneMode').onchange=()=>{limit=90;refresh()};
 $('filter').oninput=()=>{limit=90;refresh()};
 hide();
 return {bounds,render,reset(){range=null;limit=90},cursor(t){$('line').style.left=ratio(t)+'%';$('line').hidden=!within(t)}};
}
