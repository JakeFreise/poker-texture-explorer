import {validateCurves} from './temporal.js?v=1';
import {defaultRaid,raidPhase,raidWindows} from './raid-cues.js?v=3';
import {sum,newFit,dutyOf} from './calibrate.js?v=4';
import {people} from './projection.js?v=2';

const colors=['#62cde4','#ffc662','#ff946b','#f891bc','#7ba5ff','#b6a3fb','#97e4bf'];
const color=(m,i)=>colors[(m.slot>=0?m.slot:i)%colors.length];
const esc=x=>String(x).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
const name=m=>people[m.slot]?.name===m.name?people[m.slot].alias:m.name;
const num=v=>Math.round(v).toLocaleString('en-US');
const time=t=>Math.floor(Math.round(t)/60)+':'+('0'+Math.round(t)%60).slice(-2);
const pct=v=>(100*v).toFixed(1)+'%';
const clamp=(a,lo,hi)=>Math.min(hi,Math.max(lo,a));
const coord=x=>+x.toFixed(2);
const path=(d,stroke,width=1,fill='none',attrs='')=>'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+width+'" '+attrs+'/>';
const txt=(x,y,label,align='middle',fill='#adbed1')=>'<text x="'+coord(x)+'" y="'+y+'" text-anchor="'+align+'" fill="'+fill+'">'+esc(label)+'</text>';
const sumAt=(a,i)=>i<0?sum(a):a[i];
const cellOpt=(id,title,sel)=>'<option value="'+id+'"'+(sel?' selected':'')+'>'+esc(title)+'</option>';
function context(windows,raid,t,go,burn){
 const j=windows.findIndex(w=>t>=w.at&&t<w.end);
 const k=windows.findIndex(w=>t>=w.end&&t<w.end+6);
 const tank=raidPhase(raid,t).tank;
 const mode=j>=0?'Squall '+(j+1):k>=0?'Smash '+(k+1)+' · return':t<go?'Hold':'In range';
 return {tank,phase:mode+(burn!=null&&t>=burn&&j<0?' · Execute':'')};
}
// The plotted rates are the exact first differences of the same cumulative
// damage array that drives tank checkpoints, the run sheet and kill time.
export function series(plan,model){
 const raid=model.raid??plan.raid??defaultRaid(plan),windows=raidWindows(raid);
 const end=model.kill??600,rows=[];
 for(let t=0;t<end;t++){
  const stop=Math.min(end,t+1),dt=stop-t;
  const dps=model.rows[t+1].map((v,i)=>(v-model.rows[t][i])/dt);
  const total=stop===model.kill?plan.c.hp:sum(model.rows[t+1]);
  rows.push({t,stop,dps,total,raid:sum(dps),hp:Math.max(0,plan.c.hp-total),
   ...context(windows,raid,t,plan.c.go,model.execute)});
 }
 return {rows,windows,end};
}
export function exportSeries(plan,s){
 const quote=v=>'"'+String(v).replace(/^[\s]*[=+@-]/,"'$&").replaceAll('"','""')+'"';
 const header=['start_s','end_s','phase','tank','boss_hp_end','boss_pct_end','boss_damage_cumulative','raid_dps',...plan.members.map(m=>quote(m.name+' DPS'))];
 return [header.join(','),...s.rows.map(x=>[x.t,x.stop,quote(x.phase),quote(plan.members[x.tank]?.name??''),x.hp,100*x.hp/plan.c.hp,x.total,x.raid,...x.dps].join(','))].join('\r\n')+'\r\n';
}
function axes(w,end,windows,bottom,top=30){
 const left=52,right=w-14,x=t=>left+clamp(t/end,0,1)*(right-left);
 let grid='',shade='',labels='';
 for(const [j,r] of windows.entries()){
  if(r.at>=end)break;
  const a=x(r.at),b=x(r.end);
  shade+='<rect x="'+a+'" y="'+top+'" width="'+(b-a)+'" height="'+(bottom-top)+'" fill="#5597dc" fill-opacity=".24"/>';
  if(j===0||a-x(windows[j-1].at)>22)labels+=txt((a+b)/2,top-9,'S'+(j+1),'middle','#93d5ff');
 }
 const span=[5,10,15,30,45,60,90,120,180,300,600].find(k=>k>=end/Math.max(2,(w-65)/75))||600;
 for(let t=0;t<end;t+=span){
  if(t>0&&right-x(t)<46)break;
  grid+=path('M'+x(t)+' '+top+'V'+bottom,'#2b3f53');
  labels+=txt(x(t),bottom+21,time(t));
 }
 labels+=txt(right,bottom+21,time(end),'end');
 return {left,right,x,grid,shade,labels};
}
function stair(rows,x,y,get){
 return 'M'+x(0)+' '+coord(y(get(rows[0])))+rows.map(r=>'V'+coord(y(get(r)))+'H'+coord(x(r.stop))).join('');
}
function plot(plan,model,s,sel,w){
 const {end,rows,windows}=s,short=w<610;
 const base=184,lower=219,bottom=294;
 const {x,left,right,grid,labels,shade}=axes(w,end,windows,bottom);
 const sim=sel>=0&&model.fit?model.fit.profiles[sel].sim:0;
 const peak=Math.max(sim,...rows.map(r=>sel<0?r.raid:r.dps[sel]),1);
 const round=peak>1600?500:peak>400?100:peak>100?50:10;
 const cap=Math.ceil(peak/round)*round,dy=v=>base-151*v/cap,hy=v=>bottom-(bottom-lower)*v;
 let art=grid+labels;
 for(const v of [0,cap/2,cap])art+=path('M'+left+' '+dy(v)+'H'+right,'#34495c')+txt(left-6,dy(v)+4,num(v),'end');
 art+=txt(4,18,'DPS','start','#c4d5e8')+txt(4,lower-6,'HP','start','#c4d5e8');
 const stack=rows.map(()=>0);
 for(const [i,m] of plan.members.entries()){
  if(sel>=0&&sel!==i||!rows.some(r=>r.dps[i]>0))continue;
  const d=stair(rows,x,dy,r=>stack[r.t]+r.dps[i]);
  let back='';for(let k=rows.length-1;k>=0;k--)back+='V'+coord(dy(stack[k]))+'H'+coord(x(k));
  art+=path(d+back+'Z','none',0,color(m,i),'opacity="'+(sel<0?.82:.35)+'"');
  for(const r of rows)stack[r.t]+=r.dps[i];
 }
 art+=shade;
 for(const w of model.defense?.walls??[]){
  art+=path('M'+x(w.at)+' 200H'+x(w.end),'#ffd27c',6);
 }
 art+=path(stair(rows,x,dy,r=>stack[r.t]),sel<0?'#f0faff':color(plan.members[sel],sel),1.8);
 if(sim)art+=path('M'+left+' '+dy(sim)+'H'+right,'#ffe2ac',1.6,'none','stroke-dasharray="5 4"');
 const hp='M'+left+' '+lower+rows.map(r=>'L'+coord(x(r.stop))+' '+coord(hy(r.hp/plan.c.hp))).join('');
 art+=path(hp+'V'+bottom+'H'+left+'Z','none',0,'#75e5c6','opacity=".12"');
 for(const v of [1,.2,0]){
  const c=v===.2?'#f19cbc':'#98b1c7';
  art+=txt(left-6,hy(v)+4,num(v*100)+'%','end',c)+path('M'+left+' '+hy(v)+'H'+right,c,1,'none',v===.2?'stroke-dasharray="5 4"':'opacity=".25"');
 }
 art+=path(hp,'#87e6c6',2.3);
 for(const [t,label,c] of [[plan.c.go,'GO','#8ae6c9'],[model.execute,'Burn','#ffa2c7']]){
  if(t==null||t>=end)continue;
  art+=path('M'+x(t)+' 30V'+bottom,c,1.4,'none','stroke-dasharray="3 4"');
  if((!short||label==='GO')&&windows.every(r=>Math.abs((x(r.at)+x(r.end))/2-x(t))>26))art+=txt(x(t),21,label,'middle',c);
 }
 return {left,right,x,html:'<svg viewBox="0 0 '+w+' 324" role="img" aria-label="Predicted DPS and boss health, with Squalls shaded. Use the time slider to read values.">'+art+'<line class="needle" x1="0" x2="0" y1="26" y2="'+bottom+'" stroke="white" stroke-width="1.4"/></svg>'};
}
function validation(el,mode,width,index){
 const test=validateCurves(mode);
 const {scores,cases}=test;
 const order=['Fury','Retribution','Enhancement','Shadow'];
 const options=order.map(spec=>'<optgroup label="'+spec+'">'+cases.map(({x},i)=>x.spec===spec?cellOpt(i,spec+' · '+x.code.slice(0,5)+' #'+x.fight+' · player '+(x.row+1),index===i):'').join('')+'</optgroup>').join('');
 const score=(k,label)=>'<tr><td>'+label+'</td>'+scores[k].map(x=>'<td>'+x.toFixed(1)+'</td>').join('')+'</tr>';
 el.innerHTML='<p>We divided each player’s damage by their historical WoWSims mean, grouped by spec, and aligned the opening 30s, Squall and six seconds after Smash. We smoothed nearby samples within each phase and used the sustained rate between mechanics. Each test prediction uses only other guilds to learn the curve. We supplied their actual Squall, Smash and 20% times. This checks the DPS shape conditional on known mechanics. Predicting kill time is a separate test.</p>'+
 '<div class="tablewrap"><table><thead><tr><th>Mean absolute error in DPS</th><th>5s</th><th>10s</th><th>Whole kill</th></tr></thead><tbody>'+
 score('flat','One factor per spec')+score('coarse','Phase averages')+score('curve','Log curves')+'</tbody></table></div>'+
 '<p>'+cases.length+' players from '+test.guilds+' guilds. Short windows use complete intervals, with equal weight per player. The curves improve short-window estimates on this sample. Whole-fight error is similar.</p>'+
 '<div class="between compareHead"><label>Compare a logged player <select id="checkCase">'+options+'</select></label><a class="checkLog" target="_blank" rel="noreferrer">Open original log</a></div>'+
 '<div class="comparePlot"></div><p class="checkText"></p>';
 const selection=el.querySelector('#checkCase');
 selection.onchange=()=>{
  const {x:sample,bins,trained}=cases[+selection.value],end=sample.ms/1000;
  el.querySelector('.checkLog').href='https://forever.warcraftlogs.com/reports/'+sample.code+'?fight='+sample.fight;
  const {x,grid,labels,shade,left,right}=axes(width,end,sample.windows,156);
  const rows=bins.filter(b=>b.span>4.99999).map((b,j)=>({...b,stop:(j+1)*5}));
  const cap=100*Math.ceil(Math.max(...rows.flatMap(b=>[b.curve,b.observed]))/500),y=v=>156-123*v/cap;
  let art=grid+labels+shade;
  for(const d of [0,cap/2,cap])art+=txt(left-6,y(d)+4,num(d),'end')+path('M'+left+' '+y(d)+'H'+right,'#374758');
  for(const [k,c] of [['observed','#ffcc7b'],['curve','#85dfff']])art+=path(stair(rows,x,y,b=>b[k]/5),c,2);
  el.querySelector('.comparePlot').innerHTML='<svg viewBox="0 0 '+width+' 184" role="img" aria-label="Recorded and estimated damage by five-second interval">'+art+'</svg>';
  el.querySelector('.checkText').innerHTML='<b class="gold">Recorded DPS</b> &nbsp; <b class="ice">Predicted DPS</b> · Complete 5s windows · '+num(sample.sim)+' simulated DPS · '+trained+' other '+sample.spec+' samples. Blue bands mark the logged Squalls.';
 };
 selection.onchange();
}


const views=new WeakMap();
export function renderCurves(el,plan,model,frozen,change){
 const old=views.get(el);
 old?.observer.disconnect();
 const s=series(plan,model),{rows,end}=s;
 const oldIndex=plan.members.findIndex(m=>m.name===old?.choice);
 const study=plan.fit?.enabled&&plan.fit.study,mode=study||'full-1';
 const hasCurves=study&&plan.fit.temporal;
 const previous=el.querySelector('#checkCase');
 const state={choice:oldIndex<0?null:old.choice,index:oldIndex,at:Math.min(rows.length-1,old?.at??s.windows[0]?.at??0),case:previous?+previous.value:old?.case??0};
 const open=el.querySelector('details')?.open;
 const opt=hasCurves?'curve':study?'phase':'manual';
 const picks=[-1,...plan.members.map((m,i)=>i)].map(i=>{
  const m=plan.members[i],c=i<0?'#ecf7ff':color(m,i);
  return '<button type="button" data-pick="'+i+'" style="--series:'+c+'" aria-pressed="'+(i===state.index)+'" title="'+esc(i<0?'Entire raid':m.name)+'"><span>'+esc(i<0?'Raid':name(m))+'</span><b>'+num(sumAt(model.rows.at(-1),i)/end)+'</b></button>';
 }).join('');
 el.innerHTML='<div class="between ctHead"><div><div class="eyebrow">CHILLHOWL &nbsp; / &nbsp; FORECAST</div><h2>Damage over time</h2></div>'+
 '<div class="group"><label>DPS model <select id="curveMode" '+(frozen?'disabled':'')+'>'+cellOpt('curve','Log curves',opt==='curve')+cellOpt('phase','Phase averages',opt==='phase')+cellOpt('manual','Manual fallback',opt==='manual')+'</select></label><button type="button" id="curveDownload">Export CSV</button></div></div>'+
 '<p>Select a player to isolate their curve. Numbers below are average fight DPS.</p><div class="ctPending" role="status">Waiting for the current gear simulations…</div><div class="ctOutput">'+
 '<div class="ctPicks" role="group" aria-label="Damage series">'+picks+'</div><div class="ctKey"></div>'+
 '<div class="ctPlot"></div><input type="range" class="ctRange" min="0" max="'+(rows.length-1)+'" value="'+state.at+'" step="1" aria-label="Inspect fight second">'+
 '<div class="ctRead"><div><span>Interval start</span><b></b></div><div><span>Action</span><b></b></div><div><span>Selected DPS</span><b></b></div><div><span>Raid damage</span><b></b></div><div><span>Boss HP</span><b></b></div></div>'+
 '<p class="ctNote"></p></div><details '+(open?'open':'')+'><summary>Compare predictions with real kills</summary><div class="ctValidation"></div></details>';
 const $=q=>el.querySelector(q);
 const range=$('.ctRange'),target=$('.ctPlot'),read=[...el.querySelectorAll('.ctRead b')],details=$('details');
 let width=0,last,scale;
 function seek(t){
  const row=rows[clamp(Math.floor(t),0,rows.length-1)];
  state.at=row.t;
  const damage=sum(model.rows[row.t]),player=state.index;
  const active=plan.members[row.tank];
  const text=[time(row.t),row.phase+(active?' · '+name(active):'')+(model.defense?' · ~'+model.defense.stacks(row.tank,row.t)+' stacks'+(model.defense.wallAt(row.t)?' · Shield Wall':''):''),num(player<0?row.raid:row.dps[player]),num(damage),pct(Math.max(0,1-damage/plan.c.hp))];
  text.forEach((v,j)=>read[j].textContent=v);
  range.value=row.t;range.setAttribute('aria-valuetext',text.join(', '));
  last.setAttribute('transform','translate('+coord(scale.x(row.t))+',0)');
 }
 function draw(){
  const i=state.index,m=plan.members[i],prof=model.fit?.profiles[i];
  scale=plot(plan,model,s,i,width);target.innerHTML=scale.html;
  last=$('.needle');
  for(const b of el.querySelectorAll('[data-pick]'))b.setAttribute('aria-pressed',String(i===+b.dataset.pick));
  $('.ctKey').innerHTML='<span class="ctIce">Squall to Smash</span><span class="ctHP">Boss HP</span>'+(model.defense?'<span class="ctWall">Shield Wall</span>':'')+
   (prof?.sim?'<span class="ctMean">Sim '+num(prof.sim)+' DPS</span>':'')+
   '<span class="ctEnd">'+(model.kill?'Kill '+time(end):'10 min limit')+' · '+(model.twenty!=null?'20% at '+time(model.twenty):'Above 20%')+'</span>';
  $('.ctRead div:nth-child(3) span').textContent=i<0?'Raid DPS':name(m)+' DPS';
  const status=!m?(model.fit?.profiles.filter(x=>x.curve&&x.sim>0).length||0)+' players use log curves. Select a name for its data source.':
    dutyOf(m)==='healer'?'Healing assignment. No damage assumed.':!prof?'Using the original plan.':
    prof.count?(prof.proxy?'Proxy':prof.traces?'Personal damage events':'Personal averages')+' take priority over spec curves.':
    prof.study?prof.study.spec+' · '+prof.study.n+' logged performances · '+pct(prof.factor)+' steady efficiency.'+(prof.curve?' Phase timing follows the logs.':' Phase averages selected.'):
    'Using fallback rates. No matching spec curve is active.';
  $('.ctNote').textContent=status+' Raid damage and boss HP are shown at the start of the selected second. The sim controls the scale. Boss casts, GO, tank duties and Execute control the timing.';
  seek(state.at);
 }
 function validate(){
  if(!details.open)return;
  const sel=$('#checkCase');if(sel)state.case=+sel.value;
  validation($('.ctValidation'),mode,width,state.case);
 }
 function resize(){
  const w=Math.max(250,Math.floor(target.getBoundingClientRect().width));
  if(w===width)return;
  width=w;draw();validate();
 }
 details.ontoggle=validate;
 $('.ctPicks').onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  state.index=+b.dataset.pick;state.choice=plan.members[state.index]?.name;draw();
 };
 function pointer(e){
  const rect=target.getBoundingClientRect();
  seek((width*(e.clientX-rect.left)/rect.width-scale.left)/(scale.right-scale.left)*end);
 }
 target.onpointerdown=pointer;
 target.onpointermove=e=>{if(e.pointerType==='mouse'||e.buttons)pointer(e)};
 range.oninput=()=>seek(+range.value);
 $('#curveMode').onchange=e=>{
  const v=e.target.value;
  change(p=>{
   p.fit??=newFit();
   if(v==='manual'){delete p.fit.study;delete p.fit.temporal}
   else{p.fit.enabled=true;p.fit.study??='full-1';p.fit.temporal=v==='curve'}
  });
 };
 $('#curveDownload').onclick=()=>{
  const a=document.createElement('a');
  a.download='chillhowl-dps.csv';a.href=URL.createObjectURL(new Blob([exportSeries(plan,s)],{type:'text/csv;charset=utf-8'}));
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 };
 state.observer=new ResizeObserver(resize);
 views.set(el,state);state.observer.observe(target);resize();
}

