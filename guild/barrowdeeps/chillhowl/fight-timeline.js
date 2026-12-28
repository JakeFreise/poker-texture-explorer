import {P,hpAt} from './studio-events.js?v=32';
import {plannedPotions,potionCooldown} from './potion-windows.js?v=32';

// Use the same domain for rendering, probing, keyboard movement and dragging.
// Keep some space before pull even on a plan with no pre-pots.
export function fightBounds(m){
 const starts=m.events.filter(e=>!e.inactive&&e.t!=null).map(e=>e.t);
 return [Math.min(-30,...starts),Math.max(1,m.kill)];
}
export function tankWindows(m){
 if(m.assignments)return m.assignments;
 const mid=m.anchors.sm2;
 return [{at:0,end:Math.min(mid,m.kill),i:0},{at:mid,end:m.swap??m.kill,i:1},{at:m.swap??m.kill,end:m.kill,i:3}].filter(w=>w.end>w.at);
}
// Looking at a tank interval or browsing a character's actions doesn't
// select a cast. In particular, the opening tank is unrelated to event 0.
export function timelinePoint(m,ui){
 if(ui.track?.kind==='tank')return tankWindows(m)[ui.track.index]?.at??0;
 return ui.track?0:m.events[ui.focus].t;
}
export function phaseAt(m,t){
 if(t<0)return 'Pre-pull';
 if(t>=m.kill)return m.raw.kill==null?'Forecast end':'Kill';
 const j=m.squalls.findIndex(at=>t>=at&&t<at+11);
 if(j>=0)return 'Squall '+(j+1);
 if(m.squalls.some(at=>t===at+11))return 'Furious Smash';
 if(m.burn!=null&&t>=m.burn)return 'Execute';
 if(m.twenty!=null&&t>=m.twenty)return 'Below 20%';
 return t<m.anchors.go?'Opener':'Melee';
}
const potionLabel=e=>({13456:'Frost',13442:'Rage',13444:'Mana',250955:'Beast',13455:'Stoneshield',13446:'Healing'})[e.itemId]??
 e.name.replace(/^(Greater |Major |Lesser |Superior |Mighty |Potion of )/,'').replace(/ Potion$/,'');
const chipLabel=e=>e.kind==='pot'?(e.name?potionLabel(e):'Potion'):e.name==='Shield Wall'?e.name:'';

// Keep the planned expiry time even if the visible strip ends at the kill.
// The survival replay determines how long an absorb actually lasts.
export function potionTiming(row,fmt){
 const {e,reason,absorb,until,readyAt,refreshed,info}=row;
 if(reason)return reason;
 const effect=info.duration==null?'Duration unknown':!info.duration?'Instant':
  (absorb?'Up to ':'')+fmt(until-e.t)+(refreshed?' · Refreshed at ':' · Ends ')+fmt(until);
 const pull=e.t<0&&info.duration?' · '+(until<=0?'Ends before pull':(absorb?'Up to ':'')+fmt(until)+' left at pull'):'';
 return effect+pull+' · Potion ready '+fmt(readyAt);
}

function potionBars(rows,focus,{a,b,px,fmt,esc}){
 const active=rows.filter(r=>!r.reason);
 if(!active.length)return {key:'',html:'',rows:0};
 const buffs=active.filter(r=>r.until>r.e.t);
 const count=Math.max(0,...buffs.map(r=>r.lane+1));
 const position=t=>100*(t-a)/(b-a);
 const strip=(r,cd)=>{
  const {e,until,readyAt,absorb,lane,color}=r;
  const end=cd?readyAt:until;
  const width=position(Math.min(b,end))-position(e.t);
  const space=width*px/100;
  const name=potionLabel(e);
  const pre=e.t<0&&until>0;
  const duration=absorb?'Up to '+fmt(until-e.t):fmt(until-e.t);
  const pull=fmt(until)+(absorb?' max':' left')+' at pull';
  const labels=cd?['Ready '+fmt(readyAt),fmt(readyAt)]:
   pre?[name+' · '+duration+' · '+pull,name+' · '+pull,name]:
   [name+' · '+duration,name];
  const label=labels.find(text=>space>=text.length*6.4+12)??'';
  const tip=e.name+' · '+fmt(e.t)+' · '+(cd?'Cooldown until '+fmt(readyAt):potionTiming(r,fmt));
  return '<span class="ft-period '+(cd?'ft-cd':'ft-buff')+(focus===e.id?' ft-chosen':'')+'" data-period="'+e.id+
   '" data-duration="'+(end-e.t)+'" style="left:'+position(e.t)+'%;width:'+width+'%;--lane:'+(cd?count:lane)+';--tone:var(--'+(cd?'dim':color)+')" title="'+esc(tip)+'">'+esc(label)+'</span>';
 };
 const key='<div class="ft-period-key" aria-hidden="true">'+(count?'<span style="--rows:'+count+'">'+(count>1?'Buffs':'Buff')+'</span>':'')+'<span>Potion CD</span></div>';
 const html='<div class="ft-periods" aria-hidden="true" style="--rows:'+(count+1)+'">'+
  buffs.map(r=>strip(r,false)).join('')+active.map(r=>strip(r,true)).join('')+'</div>';
 return {key,html,rows:count+1};
}

// Each marker keeps its exact x coordinate. Stack collisions vertically,
// including doses on cooldown and simultaneous abilities.
export function layoutMarkers(events,from,to,px,coarse){
 const pad=coarse?23:16;
 const tracks=[];
 const markers=events.map(e=>({e,center:Math.min(px,Math.max(0,(e.t-from)/(to-from)*px))}));
 // Reserve room for potion labels first, then fit cooldowns around them.
 const ordered=markers.slice().sort((a,b)=>Number(b.e.kind==='pot')-Number(a.e.kind==='pot'));
 for(const marker of ordered){
  const {e,center}=marker,label=chipLabel(e);
  const width=label?Math.min(77,Math.max(46,label.length*8))+30:pad;
  const next=markers.find(m=>m.center>center);
  const reverse=label&&(center+width>px||center>=width&&next&&next.center-center<width+pad);
  const candidates=(label?[!!reverse,!reverse]:[false]).map(back=>({
   back,left:center-(back?width:pad),right:center+(back?pad:width)
  })).filter(r=>r.left>=-pad&&r.right<=px+pad);
  // A new line is always available if no existing one fits this label.
  const fit=busy=>candidates.find(r=>busy.every(b=>r.right+3<=b.left||r.left-3>=b.right));
  let line=tracks.findIndex(fit);
  if(line<0)line=tracks.push([])-1;
  const slot=fit(tracks[line])??{left:0,right:px,back:false};
  tracks[line].push(slot);
  Object.assign(marker,{line,back:slot.back});
 }
 return {markers,lines:Math.max(1,tracks.length)};
}
export function fightChart(m,ui,{btn,toggle,fmt,num,icon,col,first,issue,eIcon,cEvt,readout,coarse,esc,short,editor,mobileRows}){
 const [a,b]=fightBounds(m),diff=b-a,F=ui.track?null:m.events[ui.focus];
 const windowIndex=ui.track?.kind==='tank'?ui.track.index:null;
 // Mobile uses a single editor outside the chart. Nothing is inserted
 // between the lanes when a player, tank interval or action is selected.
 let selection='';
 const inline=html=>{
  if(!mobileRows)return html;
  selection+=html;
  return '';
 };
 const close=mobileRows?'':btn('trackClose',icon('x',16),'sbtn','aria-label="Close timeline selection"');
 const px=Math.max(540,Math.ceil(diff*1.55))*(ui.scale??1);
 const x=t=>(t-a)/diff*100,cl=t=>Math.min(100,Math.max(0,x(t)));
 const span=(l,h,cls='',txt='',style='',tip='')=>h<=a||l>=b||h<=l?'':'<span class="span '+cls+'" style="left:'+cl(l)+'%;width:'+(cl(h)-cl(l))+'%;'+style+'"'+(tip?' title="'+esc(tip)+'"':'')+'>'+txt+'</span>';
 const step=[10,15,20,30,45,60,90,120].find(n=>n*px/diff>=61)||120;
 const point=timelinePoint(m,ui),focus=(F||windowIndex!=null)&&point!=null&&point>=a&&point<=b;
 let grid=span(a,0,'ft-pre')+'<i class="ft-pull" style="left:'+x(0)+'%"></i>';
 const tick=(t,label,cls='')=>'<span class="tick '+cls+'" style="left:'+x(t)+'%">'+label+'</span>';
 let axis=tick(0,'Pull · 0:00','ft-zero')+tick(b,fmt(b),'ft-end');
 if(-a*px/diff>76)axis+=tick(a,fmt(a),'ft-start');
 for(let t=Math.ceil(a/step)*step;t<b;t+=step){
  if(t===0)continue;
  grid+='<i class="gridline" style="left:'+x(t)+'%"></i>';
  if(Math.min(t-a,b-t,Math.abs(t))*px/diff>=62)axis+=tick(t,fmt(t));
 }
 if(focus&&F)grid+='<i class="cursor" style="left:'+x(point)+'%"></i>';
 let bands='',storms='',tank='',interval='';
 const phase=(l,h,label,color)=>span(l,h,'bar ft-phase',(Math.min(h,b)-l)*px/diff>label.length*7+8?label:'','color:var(--'+color+')',label+' · '+fmt(l)+' – '+fmt(Math.min(h,b)));
 const twenty=m.twenty??b,burn=m.burn??b;
 const boss=phase(a,0,'Pre-pull','dim')+phase(0,twenty,m.twenty==null?'Above 20%':'100% → 20%','ice')+phase(twenty,burn,'20%','gold')+phase(burn,b,'Execute','gold');
 for(const [j,t] of m.squalls.entries()){
  const title='Squall '+(j+1)+' · '+fmt(t)+(t+11<b?' → Smash '+fmt(t+11):'');
  bands+=span(t,t+11,'ft-storm','','',title);
  const width=Math.min(b-t,11)*px/diff;
  storms+=span(t,t+11,'bar ft-storm-bar',width>20?'S'+(j+1):icon('snow',12),'color:var(--ice)',title);
  if(t+11<b)storms+='<i class="ft-smash" style="left:'+x(t+11)+'%" title="'+title+'"></i>';
  storms+='<span class="ft-storm-label" style="left:'+x(t)+'%" title="'+title+'">'+fmt(t)+'</span>';
 }
 const tanks=tankWindows(m);
 for(const [j,w] of tanks.entries()){
  const {i,at}=w,end=j===tanks.length-1?b:Math.min(w.end,b);
  if(end<=at)continue;
  const len=(cl(end)-cl(at))*px/100,tip=P[i].name+' · '+fmt(at)+' – '+fmt(end);
  const color=i===1?'var(--ice)':col(i);
  const action='tankWindow:'+j;
  const attrs='title="'+tip+'" aria-label="'+tip+'" aria-pressed="'+(windowIndex===j)+'"';
  if(windowIndex===j)interval='<div class="ft-window ft-inline"><b style="color:'+color+'">'+tip+'</b>'+close+'</div>';
  const label=len>126?P[i].name+' · '+fmt(at):len>65?P[i].name:len>15?P[i].name[0]:'';
  tank+=btn(action,label,'ft-tank','style="left:'+cl(at)+'%;width:'+(cl(end)-cl(at))+'%;--c:'+color+'" '+attrs);
  if(j===tanks.length-1&&j>0&&len<=65){
   // A final one-second assignment can be narrower than an icon.
   tank+=btn(action,P[i].name+' · '+fmt(at)+' →','ft-finish','style="right:'+(100-cl(at))+'%;color:'+color+'" '+attrs);
  }
 }
 const row=(name,body,cls='',style='',player)=>'<div class="plotrow '+cls+'"'+(style?' style="'+style+'"':'')+(player!=null?' data-lane="'+player+'"':'')+'><div class="ft-label">'+name+'</div><div class="plot">'+body+'</div></div>';
 let s='<section class="panel timeline ft-chart"><div class="apart head wrap"><div><h2>Fight timeline <span class="ft-plan">Plan</span></h2><p class="tiny">'+fmt(a)+' pre-pull · '+(m.raw.kill==null?'Forecast ends ':'Projected kill ')+fmt(b)+(m.twenty!=null?' · 20% at '+fmt(m.twenty):'')+(m.burn!=null?' · Execute '+fmt(m.burn):'')+'</p></div>'+
 '<div class="row wrap"><div class="choose" role="group" aria-label="Player lanes">'+toggle('lanes:all','All actions',!ui.potsOnly)+toggle('lanes:pots','Potions',!!ui.potsOnly)+'</div>'+
 '<div class="choose" role="group" aria-label="Timeline scale">'+[1,2,4].map(k=>toggle('scale:'+k,k+'×',(ui.scale??1)===k)).join('')+'</div></div></div>'+
 '<div class="tiny ft-instruction">Drag an action or potion bar to move it. Keep each player’s potions at least 2:00 apart.</div>'+
 '<div class="tiny ft-bar-key"><span>Buff duration</span><span>'+fmt(potionCooldown)+' potion cooldown</span>Protection can run out early.</div>'+
 '<div class="ft-scroll" tabindex="0" role="region" aria-label="Raid timeline from pre-pull through fight end"><div class="ft-track" style="--px:'+px+'px">';
 s+=row('<span class="tiny">From pull</span>',axis,'times');
 s+=row('<span class="laneName" style="--c:var(--ice)">Boss phase</span>',grid+boss,'ft-row');
 s+=row('<span class="laneName" style="--c:var(--ice)">'+icon('snow')+'Squall</span>',grid+storms,'ft-row');
 s+=row(btn('strategy',icon('swap')+'Tank','laneName','style="--c:var(--ink)"'),grid+bands+tank,'ft-row')+inline(interval);
 let skipped='';
 for(const i of [0,1,3,6,2,4,5]){
  const doses=plannedPotions(m,i);
  const bars=potionBars(doses,F?.id,{a,b,px,fmt,esc});
  let body=grid+bands+'<div class="ft-events">';
  const all=first(m,i).filter(e=>!ui.potsOnly||e.kind==='pot'||e.pickup!=null);
  const {markers,lines}=layoutMarkers(all.filter(e=>e.t!=null&&e.t>=a&&e.t<b),a,b,px,coarse);
  // Reserve the space already used by overlapping chips and buff strips.
  // Moving one out of a collision shouldn't collapse the lanes below it.
  let tracks=lines,extra='';
  if(mobileRows){
   tracks=Math.max(lines,mobileRows[i]?.tracks??0);
   const rows=Math.max(bars.rows,mobileRows[i]?.rows??0);
   mobileRows[i]={tracks,rows};
   extra=';--period-rows:'+rows;
  }
  for(const {e,back,line} of markers){
   const potion=e.kind==='pot',warning=issue(e,m),text=chipLabel(e);
   const dose=potion&&doses.find(r=>r.e.id===e.id);
   const detail=warning||(dose?potionTiming(dose,fmt):'');
   const label=P[i].name+' · '+fmt(e.t)+' '+e.name+(detail?' · '+detail:'');
   const pos='left:'+x(e.t)+'%;top:'+((line+.5)/tracks*100)+'%;';
   if(e.dur)body+=span(e.t,e.t+e.dur,'bar effect','','color:'+cEvt(e)+';top:calc('+((line+.5)/tracks*100)+'% + '+(text?20:13)+'px)');
   const stone='<span class="stone">'+icon(eIcon(e),15)+'</span>';
   const chip=text?'<span class="ft-dose">'+stone+'<span><b>'+fmt(e.t)+'</b> <span>'+esc(text)+'</span></span></span>':stone;
   body+=btn('marker:'+e.id,chip,'mark'+(potion?' ft-pot':text?' ft-wall':'')+(back?' ft-back':'')+(warning?' ft-warning':''),
    'style="'+pos+'--evt:'+(warning?'var(--bad)':cEvt(e))+'" aria-label="'+esc(label)+'" title="'+esc(label)+'" aria-pressed="'+(F?.id===e.id)+'"');
  }
  const browse=ui.track?.kind==='lane'&&ui.who===i;
  const n=btn('lane:'+i,P[i].name,'laneName','style="--c:'+col(i)+'" aria-expanded="'+browse+'"')+
   btn('clockAdd:'+i,'+','ft-add','title="Add potion for '+P[i].name+'" aria-label="Add potion for '+P[i].name+'"');
  s+=row('<div class="ft-person">'+n+'</div>'+bars.key,body+'</div>'+bars.html,'ft-player'+(browse||F?.i===i?' selected':''),'--tracks:'+tracks+extra,i);
  if(ui.potionError?.player===i)s+=inline('<div class="ft-inline bad" role="alert">'+esc(ui.potionError.message)+'</div>');
  if(browse){
   const actions=all.map(e=>btn('event:'+e.id,'<b>'+fmt(e.t)+'</b> '+esc(short(e)),'ft-action',
    'style="--evt:'+(issue(e,m)?'var(--bad)':cEvt(e))+'"')).join('');
   s+=inline('<div class="ft-actions ft-inline" role="group" aria-label="'+P[i].name+' actions"><div class="row wrap">'+
    (actions||'<span class="tiny">No '+(ui.potsOnly?'potions':'actions')+' scheduled for '+P[i].name+'.</span>')+'</div>'+close+'</div>');
  }else if(editor&&F?.i===i)s+=inline(editor);
  for(const {e} of doses)if(e.t==null||e.t>=b){
   const reason=e.t==null?'Execute unavailable':fmt(e.t)+' · after end';
   skipped+=btn('event:'+e.id,P[i].name+' · '+esc(potionLabel(e))+' · '+reason,'ft-skipped','title="'+esc(issue(e,m))+'" aria-pressed="'+(F?.id===e.id)+'"');
  }
 }
 // Damage and threat begin at pull. The empty pre-pull region deliberately
 // shares the same scale and origin as each character lane.
 s+='<div class="ft-inline ft-forecast"><b>Simulation forecast</b>'+(ui.needsResim?'<span class="tiny">Draft preview · Resim to update</span>':'')+'</div>';
 const times=Array.from({length:b+1},(_,j)=>j);
 const time=Math.min(b,Math.max(a,point??0)),player=ui.who===6||ui.track?.kind==='overview'?null:ui.who;
 const trace=(label,value,fn,color,baseline=false)=>{
  const points=times.map(t=>(x(t)*10).toFixed(2)+','+fn(t).toFixed(2)).join(' ');
  return row('<div class="bossHp"><span class="tiny">'+label+'</span><b style="color:'+color+'">'+value+'</b></div>',grid+bands+
   '<svg class="curve" viewBox="0 0 1000 52" preserveAspectRatio="none" aria-hidden="true">'+(baseline?'<path d="M'+x(0)*10+' 26H1000" stroke="var(--dim)" stroke-dasharray="4 5"/>':'')+
   '<polyline points="'+points+'" stroke="'+color+'" vector-effect="non-scaling-stroke" stroke-width="1.75" fill="none"/></svg>','trace');
 };
 s+=trace('Boss HP',hpAt(time,m).toFixed(1)+'%',t=>7+38*(1-hpAt(t,m)/100),'var(--ice)');
 const damage=t=>{
  const r=t>=m.kill?m.raw.rows.at(-1):m.raw.rows[Math.min(t,m.raw.rows.length-1)];
  return player===null?r.reduce((v,n)=>v+n,0):r[player];
 };
 const rate=t=>t>0?(damage(t)-damage(Math.max(0,t-5)))/Math.min(t,5):0;
 const peak=Math.max(1,...times.map(rate)),color=player===null?'var(--ice)':col(player);
 s+=trace((player===null?'Raid':P[player].name)+' · 5s',(focus?num(rate(time)):'—')+' DPS',t=>46-rate(t)/peak*40,color);
 if(m.threatReady&&player!==null&&m.threatRows){
  const lead=t=>{
   const r=m.threatRows[Math.min(Math.max(0,Math.floor(t)),m.threatRows.length-1)];
   return r[player]-Math.max(...r.filter((_,j)=>j!==player));
  };
  const max=Math.max(1,...times.map(t=>Math.abs(lead(t))));
  s+=trace('Threat lead',focus&&time>=0?num(lead(time)):'—',t=>26-21*lead(t)/max,color,true);
 }else if(mobileRows){
  s+=row('<div class="bossHp"><span class="tiny">Threat lead</span><b>—</b></div>',grid+bands,'trace');
 }
 s+='</div></div><div class="trace-readout tiny" id="cw-point">'+readout(m,time)+'</div>';
 s+='<div class="key">'+[['shield','Defense','ice'],['holy','Healing','violet'],['sword','Ability','gold'],['pot','Potion','ok']].map(([ic,name,c])=>'<span class="row gap"><span style="color:var(--'+c+')">'+icon(ic,14)+'</span>'+name+'</span>').join('')+
  '<span class="bad">Red · Check timing</span><span>Squall ends with Smash</span></div>';
 if(skipped)s+='<div class="ft-skips"><h3>Potions outside the fight</h3><div class="row wrap">'+skipped+'</div></div>';
 return {chart:s+'</section>',selection};
}
