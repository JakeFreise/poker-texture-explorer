import {project,defaults,benchmark,pace,simDps,iterations,people,validated,limits,observed,value,checkpoints,phase,maxTime,readSim} from './projection.js?v=1';
import {createLogReader} from './chill-log.js?v=1';
const $=id=>document.getElementById(id);
const n=x=>x==null?'—':Math.round(x).toLocaleString('en-US');
const time=x=>x==null?'—':Math.floor(Math.round(x)/60)+':'+String(Math.round(x)%60).padStart(2,'0');
const short=x=>x>=1000?+(x/1000).toFixed(1)+'k':n(x);
const delta=(a,b)=>a==null?'—':'<b class="'+(a-b>=0?'ok':'low')+'">'+(a-b>=0?'+':'−')+n(Math.abs(a-b))+'</b>';
const url=new URLSearchParams(location.search),storageKey='chill.forecast.2';
let c=defaults(),locked=false,model,series=null,selected=null,who=-1,position=240,end=240,windowEnd=240,reader,isSample=false,session=0,watcher=null,following=true;
try{
 const saved=JSON.parse(localStorage.getItem(storageKey));
 if(saved){c=validated(saved.c);locked=!!saved.locked}
}catch{}
if(!locked)for(const key of ['go','first']){
 const v=Number(url.get(key));if(url.has(key)&&Number.isFinite(v)&&v>=limits[key][0]&&v<=limits[key][1])c[key]=Math.round(v);
}
const hp=x=>x==null?'—':Math.max(0,100*(1-x/c.hp)).toFixed(1)+'%';
const plan=(t,i=who)=>value(model.rows,t,i), actual=(t,i=who)=>value(series,t,i);
const opts=people.map((p,i)=>'<option value="'+i+'">'+p.alias+'</option>').join('');
$('focus').innerHTML='<option value="-1">Full raid</option>'+opts;
$('recipient').innerHTML=opts;
$('players').innerHTML=people.map((p,i)=>'<div class="person"><div class="who"><b>'+p.alias+'</b><small>'+p.name+' · '+p.role+'</small><small>'+(i===6?'Healing assignment':'Sim '+simDps[i].toFixed(2)+' DPS · '+n(iterations[i])+' runs'+(i===2?' · Check off-hand':''))+'</small></div><div><input type="number" id="d'+i+'" min="0" max="20000" step="any" aria-label="'+p.alias+' stationary DPS"><span class="kind" id="k'+i+'"></span></div><div class="actions"><a href="'+p.armory+'" target="_blank" rel="noopener noreferrer">Armory ↗</a><a href="'+p.sim+'" target="_blank" rel="noopener noreferrer">'+(i===6?'Gear planner':'WoWSims')+' ↗</a><a href="'+p.importLink+'" target="_blank" rel="noopener noreferrer">Import character ↗</a></div></div>').join('');
function notice(msg){$('notice').textContent=msg}
function saveLocal(){
 try{localStorage.setItem(storageKey,JSON.stringify({c,locked}))}
 catch{$('storage').textContent='Browser storage unavailable. Save a forecast file to keep your settings.'}
}
function change(key,i,el){
 if(locked||selected)return;
 const v=el.valueAsNumber;
 if(!el.checkValidity()||!Number.isFinite(v)){
  el.value=key?c[key]:c.dps[i];notice('Check the number and range. Your previous value was kept.');return;
 }
 if(key)c[key]=v;
 else{c.dps[i]=v;c.curves[i]=null;c.kind[i]='Entered'}
 notice('');calculate();
}
for(const [key,[min,max]] of Object.entries(limits)){
 Object.assign($(key),{min,max,step:1,required:true,onchange:()=>change(key,null,$(key))});
}
people.forEach((p,i)=>$('d'+i).onchange=()=>change(null,i,$('d'+i)));
function calculate(){
 model=project(c);
 const off=locked||!!selected||!!watcher;
 $('editor').disabled=off;$('freeze').disabled=!!selected||!!watcher;
 $('presets').disabled=off;
 $('reset').disabled=$('restore').disabled=off;
 $('freeze').textContent=off?'Unlock forecast':'Lock forecast';
 $('lockState').textContent=off?'Locked · local copy':'Editable · stationary DPS';
 for(const key in limits)$(key).value=c[key];
 people.forEach((_,i)=>{
   $('d'+i).value=+c.dps[i].toFixed(2);$('d'+i).disabled=off;$('k'+i).textContent=c.kind[i];
 });
 const ratio=c.dps[0]/simDps[0],pct=+(100*ratio).toFixed(2);
 const scaled=c.dps.every((v,i)=>Math.abs(v-ratio*simDps[i])<.001)&&c.kind.slice(0,6).every(x=>['Pace','Benchmark'].includes(x));
 const fitted=scaled&&c.kind[0]==='Pace'&&model.kill!==null&&Math.abs(model.kill-240)<.51;
 const imports=c.kind.filter(x=>x==='Sim mean'||x==='Sample').length;
 if(scaled)$('percent').value=pct;
 $('status').textContent=(scaled?((fitted?'4:00 target':'What if')+' · '+pct+'% of six WoWSims benchmarks before movement'):'Custom forecast · '+imports+' sim imports')+(off?' · Locked':'')+(isSample?' · SAMPLE WIPE':'');
 $('caution').hidden=!['Pace','Benchmark'].includes(c.kind[2]);
 const pickup=hp(plan(model.handoff,-1));
 const cards=[['Raid DPS for 4:00',n(c.hp/240),n(c.hp)+' boss HP'],[fitted?'Kill target':'Modeled kill',time(model.kill),fitted?'Set by the raid goal':model.kill?(Math.abs(model.kill-240)<.5?'On target':(model.kill<=240?'Ahead by ':'Behind by ')+time(Math.abs(240-model.kill))):'Beyond ten minutes'],['HP at Smash 4',pickup,plan(model.handoff,-1)>=c.hp-.01?'Kill before swap':time(model.handoff)+' · Bongclam'],['Warrior Execute',time(model.execute),model.execute?'20% or less + threat':'No burn in forecast']];
 $('metrics').innerHTML=cards.map(([label,v,sub],i)=>'<div><small>'+label+'</small><b class="'+(i===2?'gold':'ice')+'">'+v+'</b><span>'+sub+'</span></div>').join('');
 saveLocal();update();
}
function update(){
 series=selected?observed(selected):null;
 const last=Math.ceil((model.kill??maxTime)-1e-7);
 end=series?series.length-1:last;
 windowEnd=Math.min(maxTime,Math.max(240,Math.ceil(Math.max(end,last)/30)*30));
 $('actualKey').hidden=!series;$('actualKey').textContent=isSample?'┄  Sample wipe':'┄  Pull';
 $('cursor').max=series?end:windowEnd;
 position=following?end:Math.min(position,+$('cursor').max);
 $('cursor').value=position;
 const focus=who<0?'Raid':people[who].alias;
 $('scope').textContent=focus+' · '+time(Math.max(end,Math.min(240,windowEnd)))+' window';
 $('phaseNote').textContent='Squall every 51s for 11s. The forecast stays on the planned clock. Cast times come from the log when present.';
 const horizon=Math.max(end,Math.min(240,windowEnd));
 let prev=0;
 $('phases').innerHTML=checkpoints(c,horizon,selected?end:null,selected?.ended && selected.duration<=maxTime?"Pull end":"Through log").map(({title,t,n:ix})=>{
  const a=actual(t),done=a==null?null:a-actual(prev),target=plan(t)-plan(prev);
  const row='<tr><td><button data-second="'+t+'"'+(series&&t>end?' disabled':'')+'>'+title+'</button></td><td>'+time(t)+'</td><td>'+time(selected?.squalls[ix])+'</td><td>'+hp(plan(t,-1))+'</td><td>'+hp(actual(t,-1))+'</td><td>'+n(target)+'</td><td>'+n(done)+'</td><td>'+delta(done,target)+'</td></tr>';
  prev=t;return row;
 }).join('');
 cursor();
}
function cursor(){
 const t=position;
 $('moment').textContent=time(t);$('toTime').textContent='Through '+time(t);
 $('comparisonNote').textContent=selected?(isSample?'Synthetic demonstration. ':'')+'Targets and logged totals use the same elapsed time. A dash means the window has no data.':'Open a pull to compare the raid with this forecast.';
 $('score').innerHTML=[-1,0,1,2,3,4,5,6,7].filter(i=>i!==7||actual(end,7)>0).map(i=>{
   const b=plan(t,i),a=actual(t,i);
   return '<tr class="'+(i===who?'active':'')+'"><td>'+(i===7?'Other sources':'<button data-focus="'+i+'">'+(i<0?'Full raid':people[i].alias)+'</button>')+'</td><td>'+n(b)+'</td><td>'+n(a)+'</td><td>'+delta(a,b)+'</td><td>'+n(t?b/t:null)+'</td><td>'+n(t&&a!==null?a/t:null)+'</td></tr>';
 }).join('');
 const p=phase(t,c);
 const status=t>=model.kill&&model.kill!=null?'Planned kill':p.out?'Squall '+(p.smash+1):t<c.go?'Opening hold':people[p.tank].alias+' tanks';
 const rate=$('mode').value==='rate';
 const b=measure(plan,t,rate),a=measure(actual,t,rate);
 $('readout').innerHTML='<span class="ice">'+status+'</span><span>Plan <b>'+n(b)+'</b></span>'+(a!=null?'<span class="gold">'+(isSample?'Sample':'Pull')+' <b>'+n(a)+'</b></span><span>Gap '+delta(a,b)+'</span>':'')+'<span>Boss HP <b>'+hp(plan(t,-1))+(series?' / '+hp(actual(t,-1)):'')+'</b></span>';
 draw();
}
function measure(fn,t,rate){
 const a=fn(t);if(!rate||a==null)return a;
 return t?(a-fn(Math.max(0,t-10)))/Math.min(10,t):0;
}
function draw(){
 const el=$('plot'),W=Math.max(el.clientWidth,260),H=W<540?220:275,L=49,R=W-10,B=H-27,T=24;
 const rate=$('mode').value==='rate',P=[],A=[];
 for(let t=0;t<=windowEnd;t++){
   P.push(measure(plan,t,rate));if(series&&t<=end)A.push(measure(actual,t,rate));
 }
 const top=Math.max(10,...P,...A)*1.08;
 const x=t=>L+(R-L)*t/windowEnd,y=v=>B-(B-T)*v/top;
 const path=arr=>arr.map((v,i)=>(i?'L':'M')+x(i).toFixed(1)+' '+y(v).toFixed(1)).join('');
 const text=(a,b,s,anchor='middle',color='#aec3d7')=>'<text x="'+a+'" y="'+b+'" text-anchor="'+anchor+'" fill="'+color+'" font-size="11.5">'+s+'</text>';
 let svg='<svg viewBox="0 0 '+W+' '+H+'" role="presentation"><defs><linearGradient id="fade" x2="0%" y2="100%"><stop stop-color="#72ceff" stop-opacity=".22"/><stop offset="1" stop-color="#72ceff" stop-opacity=".01"/></linearGradient></defs>';
 for(let t=c.first,i=1;t<windowEnd;t+=51,i++){
  const w=x(Math.min(t+11,windowEnd))-x(t);
  svg+='<rect x="'+x(t)+'" width="'+w+'" y="'+T+'" height="'+(B-T)+'" fill="#7ca8dd" opacity=".15"/>';
  if(W>530||windowEnd<350)svg+=text(x(t)+w/2,15,'S'+i);
 }
 for(let i=0;i<=4;i++){
  const v=top*i/4;
  svg+='<path stroke="#7798b544" d="M'+L+' '+y(v)+'H'+R+'"/>'+text(L-6,y(v)+4,short(v),'end');
 }
 const interval=[30,60,90,120,180,240].find(k=>x(k)-L>51)||300;
 for(let t=0;t<=windowEnd;t+=interval)svg+=text(x(t),H-6,time(t),t===windowEnd?'end':'middle');
 svg+='<path fill="url(#fade)" d="'+path(P)+'L'+R+' '+B+'H'+L+'Z"/>';
 for(const [arr,color,dash] of [[P,'#84deff',''],[A,'#ffd182','6 3']]){
   if(!arr.length)continue;
   svg+='<path stroke="'+color+'" stroke-width="2.6" stroke-linejoin="round" stroke-dasharray="'+dash+'" fill="none" d="'+path(arr)+'"/>';
   if(arr[position]!=null)svg+='<circle cx="'+x(position)+'" cy="'+y(arr[position])+'" r="4.2" fill="'+color+'" stroke="#0b1724"/>';
 }
 el.innerHTML=svg+'<path d="M'+x(position)+' '+T+'V'+B+'" stroke="#fff" stroke-dasharray="3 4" opacity=".75"/></svg>';
 el.setAttribute('aria-label',(who<0?'Raid':people[who].alias)+' '+(rate?'trailing ten-second DPS':'cumulative damage')+' · '+$('readout').textContent);
}
function seek(t){following=false;position=Math.min(+$('cursor').max,Math.max(0,Math.round(t)));$('cursor').value=position;cursor()}
$('plot').onclick=e=>{const b=$('plot').getBoundingClientRect();seek((e.clientX-b.left-49)*windowEnd/(b.width-59))};
$('cursor').oninput=e=>seek(+e.target.value);
$('latest').onclick=()=>{following=true;update()};
$('mode').onchange=cursor;
$('focus').onchange=()=>{who=+$('focus').value;update()};
$('score').onclick=e=>{const i=e.target.closest('[data-focus]')?.dataset.focus;if(i==null)return;who=+i;$('focus').value=i;update();$('plot').scrollIntoView({block:'center'})};
$('phases').onclick=e=>{const t=e.target.closest('[data-second]')?.dataset.second;if(t==null)return;seek(t);$('plot').scrollIntoView({block:'center'})};
window.addEventListener('resize',draw);
$('freeze').onclick=()=>{locked=!locked;notice(locked?'Targets locked. They will stay fixed when you open a log.':'Unlocked for editing.');calculate()};
$('reset').onclick=()=>{if(confirm('Restore the original 4:00 targets, timings and assumptions?')){c=defaults();notice('Default 4:00 targets restored.');calculate()}};
function setRates(fit){
 if(locked||watcher||selected)return;
 if(!fit&&!$('percent').reportValidity())return;
 if(c.kind.some(k=>['Entered','Sim mean','Sample'].includes(k))&&!confirm('Replace individual DPS inputs with scaled Armory benchmarks?'))return;
 try{
  c=fit?pace(c):benchmark(c,$('percent').valueAsNumber/100);
  notice(fit?'Fitted the six stationary rates to your 4:00 goal.':'Applied the selected percentage before movement and tank duties.');
  following=true;calculate();
 }catch(err){notice(err.message)}
}
$('setPace').onclick=()=>setRates(true);
$('scale').onclick=()=>setRates(false);
$('save').onclick=()=>{
 const a=document.createElement('a');a.download='Chillhowl-forecast.json';
 a.href=URL.createObjectURL(new Blob([JSON.stringify({format:'chillhowl-v1',c},null,2)],{type:'application/json'}));
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
};
$('restore').onclick=()=>$('forecastFile').click();
$('simLoad').onclick=()=>$('simFile').click();
for(const id of ['forecastFile','simFile']){
 $(id).onchange=async e=>{
  const file=e.target.files[0],ix=+$('recipient').value;e.target.value='';if(!file)return;
  try{
   if(file.size>32*1024*1024)throw Error('Select a sim result below 32 MB. Combat logs go in Compare a pull.');
   const text=await file.text();
   if(locked||watcher||selected)return;
   if(id==='forecastFile'){
    const input=JSON.parse(text);
    if(input.format!=='chillhowl-v1')throw Error('Select a saved Chillhowl forecast.');
    c=validated(input.c);notice('Forecast loaded. Check the settings before pulling.');
   }else{
    const results=readSim(text,ix);
    for(const {i,dps,kind,curve} of results){c.dps[i]=dps;c.kind[i]=kind;c.curves[i]=curve}
    notice('Updated '+results.map(x=>people[x.i].alias+' · '+x.kind).join(', ')+'.');
   }
   calculate();
  }catch(err){notice(err instanceof SyntaxError?'Invalid JSON. Use a sim result or a saved forecast.':err.message)}
 };
}
function logMessage(text){$('logStatus').textContent=text}
function stopWatch(){
 session++;if(watcher)clearInterval(watcher);
 watcher=null;$('stop').hidden=true;
}
function clearSelection(){
 stopWatch();reader=null;selected=null;isSample=false;following=true;
 $('pullOptions').hidden=$('clear').hidden=true;$('attempt').innerHTML='';
}
function showPull(i){
 const all=reader.pulls;
 selected=all[i]||null;
 $('clear').hidden=false;$('pullOptions').hidden=!watcher&&!all.length;
 $('attempt').hidden=!all.length;
 $('attempt').replaceChildren(...all.map((p,j)=>new Option('#'+(j+1)+' · '+p.start+' · '+(p.kill?'Kill':p.ended?'Wipe':'Partial')+' · '+time(p.duration),j)));
 $('attempt').value=i;
 if(!selected)logMessage(watcher?'Watching for a Chillhowl pull…':'No Chillhowl pull found. Open the raw combat log for the right raid night.');
 else{
   const {inferred,untimed,skipped,duration,kill,events}=selected;
   const note=[isSample?'Synthetic sample wipe at 2:10. No player results.':watcher?'Watching for new lines.':'Local comparison only.'];
   if(inferred)note.push('Start inferred from the first boss event.');
   if(!events.length)note.push('No boss damage parsed.');
   if(untimed||skipped)note.push(untimed+' missing timestamps, '+skipped+' unrecognized damage lines.');
   if(duration>maxTime)note.push('Showing the first 10 minutes only.');
   const total=events.reduce((a,e)=>a+e.damage,0);
   if(kill&&Math.abs(total-c.hp)>c.hp*.02)note.push('Kill total differs from the entered HP by over 2%. Verify against Warcraft Logs.');
   if(events.some(e=>e.i===7))note.push('Some sources are outside the roster or unassigned.');
   logMessage(note.join(' '));
 }
 calculate();
}
async function readChunks(file,id,state,flush){
 const block=1024*1024;
 while(state.offset<file.size){
  const next=Math.min(file.size,state.offset+block);
  const bytes=await file.slice(state.offset,next).arrayBuffer();
  if(session!==id)return;
  reader.push(state.decoder.decode(bytes,{stream:true}));state.offset=next;
  if(file.size>8*block)logMessage('Reading locally · '+Math.round(100*next/file.size)+'%');
 }
 if(flush){reader.push(state.decoder.decode());reader.finish()}
}
async function openFile(file,handle=null){
 clearSelection();
 const id=session;reader=createLogReader();
 const state={offset:0,decoder:new TextDecoder()};
 logMessage('Reading locally…');$('clear').hidden=false;
 let busy=false,stamp=file.lastModified;
 async function scan(f,first=false){
  if(id!==session||busy)return;
  if(!first&&f.size===state.offset&&f.lastModified===stamp)return;
  busy=true;
  const followLast=!selected||reader.pulls.at(-1)===selected;
  const idx=reader.pulls.indexOf(selected);
  const restart=f.size<state.offset||(!first&&f.size===state.offset&&f.lastModified!==stamp);
  if(restart){state.offset=0;state.decoder=new TextDecoder();reader=createLogReader()}
  stamp=f.lastModified;
  try{
   await readChunks(f,id,state,!handle);
   if(id!==session)return;
   if(restart||followLast&&reader.pulls.at(-1)!==selected)following=true;
   showPull(restart||followLast?reader.pulls.length-1:idx);
  }finally{busy=false}
 }
 function failure(err){
  if(id!==session)return;
  if(handle&&err.name==='NotReadableError'){logMessage('File changed during read. Retrying…');return}
  stopWatch();calculate();logMessage('Read stopped. Select the current combat log again. '+err.message);
 }
 if(handle){
  $('stop').hidden=$('pullOptions').hidden=false;$('attempt').hidden=true;
  watcher=setInterval(async()=>{
   if(!busy&&session===id)try{await scan(await handle.getFile())}catch(err){failure(err)}
  },5000);
 }
 calculate();
 try{await scan(file,true)}catch(err){failure(err)}
}
$('openLog').onclick=()=>$('combatFile').click();
$('combatFile').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)openFile(f)};
$('watch').onclick=async()=>{
 if(!window.showOpenFilePicker){logMessage('File watching requires desktop Chrome or Edge. Use Open combat log after the pull.');return}
 try{
   const [handle]=await window.showOpenFilePicker({multiple:false});
   const f=await handle.getFile();await openFile(f,handle);
 }catch(err){if(err.name!=='AbortError')logMessage('File watching unavailable. Use Open combat log after the pull.')}
};
$('stop').onclick=()=>{stopWatch();if(reader)reader.finish();showPull(+$('attempt').value);logMessage('Watching stopped. You can still inspect this snapshot.')};
$('clear').onclick=()=>{clearSelection();logMessage('Pull cleared from memory.');calculate()};
$('attempt').onchange=()=>{following=true;showPull(+$('attempt').value)};
$('demo').onclick=()=>{
 clearSelection();isSample=true;reader=createLogReader();
 const duration=130,events=[];
 for(let t=1;t<=duration;t++)for(let i=0;i<7;i++){
  const dmg=plan(t,i)-plan(t-1,i);
  const factor=i===1&&t>97?.45:i===4&&t>89?0:.95+.12*Math.cos(i+t/12);
  if(dmg>0)events.push({t,i,damage:Math.round(dmg*factor)});
 }
 reader.pulls.push({start:'Sample only',kill:false,ended:true,duration,events,squalls:[39,91]});
 showPull(0);
};
calculate();
