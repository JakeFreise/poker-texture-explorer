// Shared by the calibrated planner, the manual sim and the rehearsal clock.
// Estimate stacks only while the boss is swinging. Fit from 19 recent kills,
// using warrior-dominated windows (8 openers, 11 returns) at 22% avoidance.
// Block counts as contact. The OT and paladin use the same avoidance proxy.
const back=[[0,0],[2,0],[9,1.62],[12,2.15],[17,3.47],[22,4.91],[29,7.12],[34,7.84],[40,9.4]];
function exposure(s,first){
 if(first)return .26*s;
 for(let j=1;j<back.length;j++){
  const [a,b]=back[j-1],[c,d]=back[j];
  if(s<=c)return b+(d-b)*(s-a)/(c-a);
 }
 return .235*s;
}
export const duration=12;
export function windowsFor(first){
 return Array.from({length:12},(_,i)=>({at:first+51*i,end:first+51*i+11}));
}
// A taunt with no time to verify threat before the run-out waits for Smash.
export function pickupAt(windows,twenty,secure=3){
 if(!Number.isFinite(twenty))return null;
 let at=Math.max(windows[1].end,Math.ceil(twenty));
 for(const w of windows){
  if(at+secure<w.at)break;
  if(at<w.end)at=w.end;
 }
 return at<=600?at:null;
}
export function tactics(windows,handoff,kill,actors=[0,1,3],assignments=null){
 const [jake,ot,pal]=actors,swap=windows[1].end,finish=kill??600;
 const final=handoff!=null&&handoff<finish?handoff:null;
 const tankAt=t=>assignments?(assignments.findLast(a=>a.at<=t)?.i??jake):final!=null&&t>=final?pal:t>=swap?ot:jake;
 const segments=[];
 let start=0;
 for(const w of [...windows,{at:finish,end:finish}]){
  if(start>=finish)break;
  const stop=Math.min(finish,w.at);
  const cuts=assignments?[start,...assignments.filter(a=>a.at>start&&a.at<stop).map(a=>a.at),stop]:
   final>start&&final<stop?[start,final,stop]:[start,stop];
  for(let k=1;k<cuts.length;k++)if(cuts[k]>cuts[k-1])
   segments.push({a:cuts[k-1],b:cuts[k],origin:start,i:tankAt(cuts[k-1])});
  start=w.end;
 }
 const estimate=(i,t)=>segments.reduce((s,w)=>{
  if(i!==w.i||t<=w.a)return s;
  const gain=x=>exposure(x-w.origin,!w.origin);
  return s+gain(Math.min(t,w.b))-gain(w.a);
 },0);
 const stacks=(i,t)=>Math.round(estimate(i,t));
 const walls=[];
 const add=(i,at)=>walls.push({i,at,end:at+duration,stacks:stacks(i,at)});
 const second=segments.find(w=>w.a===windows[0].end&&w.i===jake);
 if(second&&second.b-second.a>=duration)add(jake,Math.min(second.a+22,second.b-duration));
 const last=segments.filter(w=>w.i===ot).at(-1);
 // If the handoff is at Smash, cover the last melee seconds before the run.
 if(final!=null&&last){
  const at=Math.max(last.a,last.b-duration);
  add(ot,at);
 }
 const wall=walls.find(x=>x.i===ot);
 let ready=null;
 if(wall)for(let t=swap;t<wall.at;t++){
  if(!windows.some(w=>t>=w.at&&t<w.end)&&estimate(ot,t)>=11){ready=t;break}
 }
 const events=(t)=>walls.find(w=>w.at<=t&&w.end>t);
 return {actors,windows,swap,final,finish,segments,tankAt,stacks,ready,walls,wallAt:events};
}
const time=t=>Math.floor(Math.round(t)/60)+':'+String(Math.round(t)%60).padStart(2,'0');
export function tankStatus(d,t,names){
 if(!d||t<0||t>=d.finish)return '';
 const i=d.tankAt(t),w=d.wallAt(t),wall=w?.i===i?w:null;
 return names[i]+' · ~'+d.stacks(i,t)+' stacks'+(wall?' · Shield Wall '+Math.ceil(wall.end-t)+'s':d.ready!=null&&t>=d.ready&&t<d.walls.at(-1).at?' · Wall ready':'');
}
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function tankCards(d,names,hpAt){
 if(!d)return '';
 const stamp=t=>time(t)+(hpAt?' · '+Math.round(hpAt(t))+'% HP':'');
 const two=d.actors[1];
 const rows=d.actors.map((i,k)=>{
  const s=d.segments.filter(x=>x.i===i);
  const w=d.walls.find(x=>x.i===i);
  const label=['Pull','Smash 2','20% pickup'][k];
  const end=k===0?Math.min(d.swap,d.finish):k===1?d.final??d.finish:d.finish;
  const text=w?'<strong>Wall '+time(w.at)+' – '+time(w.end)+'</strong><span>~'+w.stacks+' stacks'+(hpAt?' · '+Math.round(hpAt(w.at))+'% boss HP':'')+'</span>':
   k===2&&s.length?'<strong>Judge Seal of Fury</strong><span>Verify threat before Execute</span>':'<span>No Wall scheduled</span>';
  return '<div class="guardCard"><small>'+label+(s.length?' · '+time(s[0].a):' · pending')+'</small><b>'+esc(names[i])+'</b><span>'+(s.length?'~'+d.stacks(i,end)+' stacks at '+time(end):'No tank time projected')+'</span>'+text+'</div>';
 }).join('');
 const late=d.walls.find(w=>w.i===two);
 const call=late?(d.ready!=null?'At ~11 stacks ('+time(d.ready)+'), get ready. ':'')+
  'Use Wall at '+stamp(late.at)+(late.end===d.final?' to cover the last 12s before pickup.':late.end<d.final?' to cover the last melee hits before Squall. Wait for Smash to swap.':' as melee resumes. Hand off at 20% even if Wall is still up.'):
  'Waiting for a projected 20% pickup.';
 return '<div class="guardCards">'+rows+'</div><p><b>'+esc(names[two])+'</b> · '+call+' Follow actual HP. If Judgement misses, hold the boss and delay the burn.</p>'+
 '<details><summary>How we estimated Bitter Cold</summary><p>Estimates use swing and debuff events from 19 kills with 22% assumed avoidance for each tank. Blocks can add stacks. Stacks pause during Squall and stay with each player. Shield Wall reduces damage by 60% for 12s without clearing stacks. Follow the cast and use it early if needed. This clock cannot see live HP or stacks.</p></details>';
}
