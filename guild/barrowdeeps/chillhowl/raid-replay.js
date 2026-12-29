// The engine's first logged pull has its own clock. Never stretch a proc,
// hit or aura onto the empirical Chillhowl forecast.
const stamp=t=>{
 const n=Math.round(Math.abs(t)*100);
 return (t<0?'−':'')+Math.floor(n/6000)+':'+String(Math.floor(n/100)%60).padStart(2,'0')+'.'+String(n%100).padStart(2,'0');
};
const kinds={shared:'Shared effects',proc:'Procs',hit:'Damage',cast:'Casts',aura:'Aura changes',all:'All events'};
// WoWSims logs passive talent triggers as aura changes, without a cast.
// Keep gains and refreshes distinct and never count a fade as a proc.
const talentEffects=new Set([12319,12966,16256,16257,12317,12880,20049,20050,15258,16246,20177,1326084]);
const triggered=e=>e.kind==='proc'||(e.kind==='gain'||e.kind==='refresh')&&talentEffects.has(e.spellId);
const verbs={cast:'Cast',proc:'Proc',gain:'Gained',refresh:'Refreshed',fade:'Faded',hit:'Hit'};
// Rebuild from this pull so reverse seeks and changing filters never leak
// a future proc or another setup's stacks into the active effects.
export function activeEffects(events,time){
 const shout=new Set(),flurry=new Set(),boss=new Map();
 for(const e of events){
  if(e.t>time)break;
  if(!['gain','refresh','fade'].includes(e.kind))continue;
  const id=e.spellId;
  if(e.slot===-1){
   if(e.kind==='fade')boss.delete(id);
   else boss.set(id,e.stacks??boss.get(id)??1);
  }else{
   const active=id===11551?shout:[12319,12966,16256,16257].includes(id)?flurry:null;
   if(e.kind==='fade')active?.delete(e.slot);
   else active?.add(e.slot);
  }
 }
 return {shout,flurry,boss};
}
export function matchingEvents(events,who,kind){
 return events.filter(e=>{
  if(who!==null&&e.slot!==who&&e.sourceSlot!==who&&!(who===-1&&e.kind==='hit'))return false;
  if(kind==='proc')return triggered(e);
  if(kind==='shared')return e.slot===-1||e.sourceSlot!=null;
  if(kind==='aura')return ['gain','refresh','fade'].includes(e.kind);
  return kind==='all'||e.kind===kind;
 });
}
export function createReplay({q,P,col,esc,num,btn,close}){
 let runs,raid,who=null,kind='shared',time=5,speed=1,timer,events=[],hits=[],auras=[],start;
 const name=i=>i===-1?'Chillhowl':P[i].name;
 const tint=i=>i===-1?'var(--ice)':col(i);
 const label=i=>'<b style="color:'+tint(i)+'">'+name(i)+'</b>';
 const button=(k,txt,attr='')=>btn('replay:'+k,txt,'btn',attr);
 function select(key,caption,entries,value){
  return '<label>'+caption+'<select class="field" data-replay="'+key+'">'+entries.map(([id,text])=>
   '<option value="'+id+'"'+(String(id)===String(value)?' selected':'')+'>'+esc(text)+'</option>').join('')+'</select></label>';
 }
 function stop(){clearInterval(timer);timer=null}
 function setup(tank){
  raid=runs[tank];
  start=Math.min(0,Math.floor(raid.events[0]?.t??0));
  hits=raid.events.filter(e=>e.kind==='hit');
  auras=matchingEvents(raid.events,null,'aura');
 }
 function open(groups,slot){
  stop();runs=groups;setup(Object.keys(groups)[0]);
  who=slot??null;kind=who==null?'shared':'all';time=5;
 }
 function effects({shout,boss}){
  const stat=(label,value,text)=>'<span>'+label+' <b class="'+(value?'ice':'muted')+'">'+text+'</b></span>';
  return stat('Battle Shout',shout.size,shout.size+'/'+raid.players.length)+
   stat('Sunder Armor',boss.has(11597),'×'+(boss.get(11597)??0))+
   stat('Shadow Weaving',boss.has(15258),'×'+(boss.get(15258)??0))+
   stat('Gift of Arthas',boss.has(11374),boss.has(11374)?'On':'Off');
 }
 function meters({flurry}){
  const damage=raid.players.map(()=>0);
  for(const hit of hits){
   if(hit.t>time)break;
   damage[hit.slot]+=hit.damage;
  }
  const top=Math.max(1,...damage);
  return raid.players.map(p=>'<div class="jr-meter"><span style="color:'+col(p.slot)+'">'+name(p.slot)+
   ' <small>G'+p.group+'</small></span><span class="jr-fill"><i style="width:'+100*damage[p.slot]/top+
   '%;background:'+col(p.slot)+'"></i>'+(flurry.has(p.slot)?'<small class="glow">Flurry</small>':'')+
   '<b>'+num(damage[p.slot])+'</b></span><span>'+num(p.dps)+'</span></div>').join('');
 }
 function feed(){
  const rows=[];
  for(let i=events.length-1;i>=0&&rows.length<80;i--){
   const e=events[i];
   if(e.t>time)continue;
   const target=e.sourceSlot==null?label(e.slot):label(e.sourceSlot)+' → '+label(e.slot);
   const detail=e.kind==='hit'?esc(e.outcome)+' · '+num(e.damage):verbs[e.kind]+(e.stacks?' ×'+e.stacks:'');
   rows.push('<div class="jr-event"><time>'+stamp(e.t)+'</time><span>'+target+' · '+esc(e.name)+
    '</span><strong class="'+(triggered(e)?'glow':e.kind==='fade'?'muted':'ice')+'">'+detail+'</strong></div>');
  }
  if(!rows.length&&events.length)return '<p>First matching event at '+stamp(events[0].t)+' · '+button('next','Jump to event')+'</p>';
  return rows.join('')||'<p>No matching events in this pull.</p>';
 }
 function summary(){
  const player=raid.players[who],unit=player??{auras:raid.bossAuras};
  const title=player?name(who):'Chillhowl';
  const auraTable='<h3>'+title+' · Aura uptime</h3><div class="jr-auras">'+unit.auras.map(a=>
   '<div><span>'+esc(a.name)+'</span><b>'+(a.procs>0?a.procs.toFixed(1)+'× · ':'')+Math.round(100*a.uptime/raid.duration)+'%</b></div>').join('')+'</div>'+
   '<p class="tiny">Average applications per pull and percent of time active.</p>';
  const actions=player?'<h3>Damage per ability</h3><div class="jr-auras">'+player.actions.map(a=>
   '<div><span>'+esc(a.name)+'</span><b>'+num(a.dps)+' DPS</b></div>').join('')+'</div>':'';
  return '<div class="jr-summary">'+auraTable+actions+'</div>';
 }
 function benchmark(){
  return 'WoWSims Forever · '+raid.n+' pulls · '+num(raid.dps)+' average raid DPS';
 }
 function view(){
  events=matchingEvents(raid.events,who,kind);
  const state=activeEffects(auras,time);
  const tanks=Object.keys(runs).map(i=>[i,name(+i)]);
  return '<section class="panel solo compare jr"><div class="apart wrap"><div><h2>Shared fight log</h2>'+
   '<p class="tiny" id="jr-benchmark">'+benchmark()+'</p></div>'+close()+'</div>'+
   '<div class="jr-filters">'+select('tank','Tank setup',tanks,raid.tank)+
   select('actor','Participant',[['any','All attackers'],[-1,'Chillhowl'],...raid.players.map(p=>[p.slot,name(p.slot)])],who??'any')+
   select('kind','Show',Object.entries(kinds),kind)+'</div>'+
   '<div class="note">All six attackers share one stationary 4:00 target. Each tank setup is a separate run. The forecast applies swaps, movement and Execute timing. Survival models Ronnie’s heals separately.</div>'+
   '<div class="jr-controls">'+button('play',timer?'Pause':'Play')+
   button('prev','‹','aria-label="Previous event time"')+button('next','›','aria-label="Next event time"')+
   '<b id="jr-now">'+stamp(time)+'</b>'+select('speed','Speed',[1,2,4,8].map(x=>[x,x+'×']),speed)+'</div>'+
   '<input aria-label="Time in first raid pull" type="range" min="'+start+'" max="'+raid.duration+'" step="0.01" value="'+time+'" data-replay="seek">'+
   '<div class="jr-effects" id="jr-effects">'+effects(state)+'</div>'+
   '<div class="jr-columns"><div><div class="jr-meter tiny"><span>Attacker</span><span>Pull 1 damage</span><span>Avg DPS</span></div>'+
   '<div id="jr-meters">'+meters(state)+'</div><p class="tiny">Damage and active effects follow the replay clock. DPS and aura uptime average all pulls. Select a player to inspect abilities.</p>'+
   '<div id="jr-summary">'+summary()+'</div></div><div><h3>Pull 1 · Latest events</h3><div class="jr-feed" id="jr-feed">'+feed()+'</div>'+
   '<p class="tiny">Up to 80 events, newest first. Arrows step through matching times. Procs include recognized triggered casts and talent effects such as Flurry. Only confirmed sources are shown.</p></div></div></section>';
 }
 function paint(){
  const t=q('#jr-now');
  if(!t){stop();return}
  t.textContent=stamp(time);
  q('[data-replay="seek"]').value=time;
  q('[data-act="replay:play"]').textContent=timer?'Pause':'Play';
  const state=activeEffects(auras,time);
  q('#jr-effects').innerHTML=effects(state);
  q('#jr-meters').innerHTML=meters(state);
  q('#jr-feed').innerHTML=feed();
  q('#jr-feed').scrollTop=0;
 }
 function act(action){
  if(action==='play'&&!timer){
   if(time>=raid.duration)time=Math.max(start,-5);
   let last=performance.now();
   timer=setInterval(()=>{
    const now=performance.now();
    time=Math.min(raid.duration,time+(now-last)*speed/1000);last=now;
    if(time===raid.duration)stop();
    paint();
   },100);
  }else{
   stop();
   if(action==='prev')time=events.findLast(e=>e.t<time)?.t??start;
   if(action==='next')time=events.find(e=>e.t>time)?.t??raid.duration;
  }
  paint();
 }
 function change(key,value){
  if(key==='speed'){speed=+value;return}
  stop();
  if(key==='tank'){
   setup(+value);
   const slider=q('[data-replay="seek"]');
   slider.min=start;slider.max=raid.duration;
   time=Math.max(start,Math.min(time,raid.duration));
   q('#jr-benchmark').textContent=benchmark();
  }
  if(key==='actor')who=value==='any'?null:+value;
  if(key==='kind')kind=value;
  if(key==='seek')time=+value;
  else{
   events=matchingEvents(raid.events,who,kind);
   // Filters stay mounted, including the native mobile select and slider.
   q('#jr-summary').innerHTML=summary();
  }
  paint();
 }
 return {open,view,stop,act,change};
}
