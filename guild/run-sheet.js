import {tankStatus} from './tank-plan.js?v=1';
import {defaultRaid} from './raid-cues.js?v=3';
import {groupOf} from './guild-plan.js?v=6';
const states=new WeakMap();
const potion={250955:'Potion of Beast Slaying',13456:'Greater Frost Protection Potion',13444:'Major Mana Potion',13442:'Mighty Rage Potion'};
const pad=x=>String(x).padStart(2,'0');
const relative=t=>{
 const v=Math.round(10*Math.abs(t));
 return (t<0?'−':'')+Math.floor(v/600)+':'+pad(Math.floor(v/10)%60)+(v%10?'.'+v%10:'');
};
export function wallClock(start,t){
 if(!start)return '';
 const [h,m]=start.split(':').map(Number),raw=h*3600+m*60+Math.floor(t),s=(86400+raw)%86400;
 return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(pad).join(':')+(raw<0?' −1d':raw>=86400?' +1d':'');
}
export function sheetRows(plan,model,filter='all'){
 const {members,c}=plan,raid=model.raid??plan.raid??defaultRaid(plan);
 const included=i=>i<0||filter==='all'||filter==='p'+i||filter==='g'+groupOf(members[i],i);
 const map=new Map();
 const add=(t,who,action,conditional=false)=>{
  const at=Math.round(t*10)/10;
  if(!map.has(at))map.set(at,new Map());
  const events=map.get(at),key=action+(conditional?' *':'');
  if(!events.has(key))events.set(key,[]);
  if(who)events.get(key).push(who);
 };
 for(const [i,doses] of raid.potions.entries()){
  if(included(i))for(const use of doses)if(use.at<0)add(use.at,members[i].name,potion[use.id]);
 }
 add(0,null,'Pull · '+(members[raid.opener]?.name??'Tank unassigned'));
 if(c.go<(model.kill??600))add(c.go,null,'GO · Release DPS');
 for(const a of model.marks)if(included(a.i))add(a.t,a.i<0?'Chillhowl':members[a.i].name,a.name,a.conditional);
 const d=model.defense;
 if(d){
  const [,ot,pal]=d.actors;
  const stacks=(i,t)=>'~'+d.stacks(i,t)+' stacks';
  for(const [j,w] of d.windows.entries()){
   if(w.at>=d.finish)break;
   const i=d.tankAt(w.at);
   add(w.at,members[i].name,'Squall '+(j+1)+' · '+stacks(i,w.at));
   if(w.end<d.finish)add(w.end,members[d.tankAt(w.end)].name,w.end===d.final?'20% pickup if in range':j===1?'Off-tank takes over':'Keep tanking');
  }
  if(d.ready!=null)add(d.ready,members[ot].name,'~11 stacks · Get Shield Wall ready');
  for(const w of d.walls){
   add(w.at,members[w.i].name,stacks(w.i,w.at)+' · Wall through '+relative(w.end));
   if(w.end<d.finish)add(w.end,members[w.i].name,'Wall ends · '+stacks(w.i,w.end));
  }
  if(d.final!=null){
   add(d.final,members[pal].name,'Swap only at ≤20% in melee · '+members[ot].name+' holds on a miss');
   if(model.execute!=null)add(model.execute,null,'Verify threat before Execute');
  }
  if(model.kill!=null)add(model.kill,members[d.tankAt(model.kill)].name,stacks(d.tankAt(model.kill),model.kill));
 }
 if(model.twenty!=null)add(model.twenty,null,'Estimated 20% HP');
 if(model.kill!=null)add(model.kill,null,'Estimated kill');
 return [...map].sort((a,b)=>a[0]-b[0]).map(([t,events])=>({
  t,wall:wallClock(raid.start,t),
  tasks:[...events].map(([action,who])=>action+(who.length?' · '+who.join(', '):''))
 }));
}
export const running=el=>!!states.get(el)?.active();
export function renderSheet(el,plan,model){
 const prev=states.get(el),signature=JSON.stringify([plan,model.kill,model.execute]);
 if(prev?.signature===signature)return;
 const wasOpen=prev?.details.open,wasRunning=prev?.active();
 prev?.stop();
 const root=document.createElement('details');
 root.dataset.key='sheet';root.open=!!wasOpen;
 root.innerHTML='<summary>Run sheet · Live raid clock</summary>'+
  '<div class="group sheetTools"><select aria-label="Run sheet filter"></select><button type="button" class="primary" data-run="pull">Run from pull</button><button type="button" data-run="prep">Count down from pre-pots</button><button type="button" data-run="pause" disabled>Pause</button><button type="button" data-run="reset">Reset</button></div>'+
  '<div class="sheetFace"><div><small data-run="state"></small><b data-run="timer" role="timer"></b><small data-run="wall"></small></div><div><small data-run="last"></small><div data-run="current"></div></div><div><small data-run="nextIn"></small><div data-run="next"></div></div></div>'+
  '<div data-run="guard" class="guardLive"></div>'+
  '<p>Local timer. Wall times use the planned pull time. * Conditional action. Follow the actual boss casts.</p>'+
  '<ol aria-label="Scheduled actions" class="sheetList"></ol>';
 el.classList.add('runSheet');
 el.replaceChildren(root);
 const $=id=>root.querySelector('[data-run="'+id+'"]');
 const list=root.querySelector('ol'),filter=root.querySelector('select');
 const raid=model.raid??plan.raid??defaultRaid(plan);
 filter.add(new Option('Full raid','all'));
 for(const id of [...new Set(plan.members.map(groupOf))].sort())filter.add(new Option('Group '+id,'g'+id));
 plan.members.forEach((p,i)=>filter.add(new Option(p.name,'p'+i)));
 if(prev&&[...filter.options].some(x=>x.value===prev.filter.value&&x.text===prev.filter.selectedOptions[0]?.text))filter.value=prev.filter.value;
 const names=plan.members.map(m=>m.name);
 let rows=[],last=-2,now=0,start=0,interval=null,status=wasRunning?'Plan changed · reset':'Ready';
 const stop=()=>{if(interval!=null)clearInterval(interval);interval=null};
 const first=Math.min(0,...raid.potions.flatMap(list=>list.map(x=>x.at==='burn'?0:x.at)))-5;
 const end=Math.ceil(model.kill??600);
 states.set(el,{signature,details:root,stop,filter,active:()=>interval!=null||status==='Paused'});
 function tick(){
  if(!el.isConnected){stop();return}
  if(interval!=null)now=(performance.now()-start)/1000;
  if(now>=end){now=end;stop();status=model.kill==null?'10 min limit':'Forecast ended'}
  const running=interval!=null;
  $('state').textContent=status;
  $('pause').disabled=!running&&status!=='Paused';
  $('pause').textContent=status==='Paused'?'Resume':'Pause';
  $('timer').textContent=relative(Math.floor(now));
  $('wall').textContent=wallClock(raid.start,now);
  $('guard').textContent=tankStatus(model.defense,now,names);
  let lo=0,hi=rows.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(rows[mid].t<=now)lo=mid+1;else hi=mid}
  const i=lo-1,next=rows[lo];
  $('nextIn').textContent=next?'Next in '+Math.ceil(next.t-now)+'s':'No further cues';
  if(last===i)return;
  for(const ix of [last,last+1])if(ix>=0)list.children[ix]?.removeAttribute('class');
  last=i;
  $('last').textContent=i>=0?'Latest · '+relative(rows[i].t):'Before preparation';
  $('current').textContent=rows[i]?.tasks.join('  /  ')??'Stand by';
  $('next').textContent=next?.tasks.join('  /  ')??'—';
  if(i>=0)list.children[i].className='sheetNow';
  if(next)list.children[lo].className='sheetNext';
  if(root.open&&running&&i>=0)list.scrollTop=Math.max(0,list.children[i].offsetTop-14);
 }
 function fill(){
  rows=sheetRows(plan,model,filter.value);
  const fragment=document.createDocumentFragment();
  for(const row of rows){
   const li=document.createElement('li'),stamp=document.createElement('div'),body=document.createElement('div');
   stamp.textContent=relative(row.t);
   if(row.wall){
    const sub=document.createElement('small');sub.textContent=row.wall;stamp.append(sub);
   }
   body.textContent=row.tasks.join('\n');li.append(stamp,body);fragment.append(li);
  }
  list.replaceChildren(fragment);last=-2;tick();
 }
 function run(t){
  stop();start=performance.now()-1000*t;last=-2;status='Running';
  interval=setInterval(tick,150);tick();
 }
 $('pull').onclick=()=>run(0);
 $('prep').textContent='Count down from '+relative(first);
 $('prep').onclick=()=>run(first);
 $('pause').onclick=()=>{
  if(interval==null){run(now);return}
  now=(performance.now()-start)/1000;stop();status='Paused';tick();
 };
 $('reset').onclick=()=>{stop();now=0;status='Ready';list.scrollTop=0;last=-2;tick()};
 filter.onchange=fill;
 root.ontoggle=()=>{if(root.open){last=-2;tick()}};
 fill();
}
