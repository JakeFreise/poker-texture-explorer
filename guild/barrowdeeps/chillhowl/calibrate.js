import {shape,cell} from './temporal.js?v=19';
import {studyFor,studyIds,movementPhase} from './squalls.js?v=19';
// The historical sim is frozen with the log. It is independent of today's sim.
import {tactics} from './tank-plan.js?v=19';
import {defaultRaid,raidPhase,raidWindows,resolveTwenty} from './raid-cues.js?v=19';
import {players} from './plan.js?v=walls1';
import {people,simDps,maxTime} from './projection.js?v=19';
const norm=x=>String(x).normalize('NFC').toLowerCase().replace(/\s+/g,'').trim();
export const keyOf=m=>JSON.stringify([norm(m.name),norm(m.role),m.slot,m.style,m.duty??dutyOf(m)]);
export const dutyOf=m=>m.duty??(m.slot===0?'tank':m.slot===1?'ot':m.style);
export const labels=['Pull hold','Opening burst','Sustained','Squall','Return','Tank swap','Execute'];
const zeros=()=>labels.map(()=>0);
export const sum=v=>v.reduce((x,y)=>x+y,0);
const between=(x,min,max)=>Number.isFinite(x)&&x>=min&&x<=max;
const okText=(s,max)=>typeof s==='string'&&s.trim()&&s.length<=max;
export function defaultSim(plan,i){
 const m=plan.members[i],s=m.slot;
 if(s<0||norm(m.name)!==norm(people[s].name)||dutyOf(m)!==['tank','ot','melee','melee','melee','ranged','healer'][s])return 0;
 return ['Sim mean','Sample'].includes(plan.c.kind[s])?plan.c.dps[s]:simDps[s];
}
export function baseSim(plan,i){
 const key=keyOf(plan.members[i]);
 return plan.fit?.inputs.find(x=>x.key===key)?.sim??defaultSim(plan,i);
}
export const partyOf=(m,i)=>m.group??players[m.slot]?.party??(Math.floor(i/5)+1);
export function simFor(plan,i){
 const m=plan.members[i];
 return m.partySims?.[partyOf(m,i)]??baseSim(plan,i);
}
export const newFit=()=>({enabled:true,fallback:100,inputs:[],records:[]});
export function setSim(plan,i,sim){
 if(!between(sim,0,20000))throw Error('Enter a sim mean between 0 and 20,000.');
 const key=keyOf(plan.members[i]);
 delete plan.members[i].partySims;
 plan.fit.inputs=plan.fit.inputs.filter(x=>x.key!==key);
 plan.fit.inputs.push({key,sim});
}
export function validateFit(fit,members){
 const fail=()=>{throw Error('Invalid or duplicate calibration data. Use a saved forecast or remove the invalid sample.')};
 if(!fit||typeof fit.enabled!=='boolean'||!between(fit.fallback,0,200)||!Array.isArray(fit.inputs)||fit.inputs.length>40||!Array.isArray(fit.records)||fit.records.length>1200)fail();
 const active=new Set(members.map(keyOf)),keys=new Set(),seen=new Set();
 const inputs=fit.inputs.map(x=>{
  if(!x||!okText(x.key,560)||!between(x.sim,0,20000)||keys.has(x.key))fail();
  keys.add(x.key);return {key:x.key,sim:x.sim};
 }).filter(x=>active.has(x.key));
 const records=fit.records.map(x=>{
  if(!x||!okText(x.key,560)||!okText(x.id,280)||!okText(x.source,245)||!between(x.sim,1,20000)||!between(x.duration,10,maxTime)||!between(x.total,1,2e8)||
    !['events','summary','proxy'].includes(x.kind)||!okText(x.note,300))fail();
  const {key,id,source,sim,duration,total,span,damage,kind,note,exposure}=x;
  if(!between(exposure,1e-8,1500))fail();
  const valid=(a,b)=>Array.isArray(a)&&a.length===labels.length&&a.every(v=>between(v,0,b+.001))&&Math.abs(sum(a)-b)<.001;
  if(!valid(span,duration)||(kind==='events'?!valid(damage,total):damage!==null))fail();
  const code=JSON.stringify([key,id]);if(seen.has(code))fail();seen.add(code);
  return {key,id,source,sim,duration,total,span:span.slice(),damage:damage?.slice()??null,kind,note,exposure};
 }).filter(x=>active.has(x.key));
 if(fit.study!=null&&!studyIds.includes(fit.study))fail();
 if(fit.temporal!=null&&typeof fit.temporal!=='boolean')fail();
 return {enabled:fit.enabled,fallback:fit.fallback,inputs,records,...(fit.study?{study:fit.study}:{}),...(fit.temporal?{temporal:true}:{})};
}
export function addRecord(plan,rec){
 const fit=plan.fit??newFit();
 if(fit.records.some(x=>x.key===rec.key&&(x.id===rec.id||x.kind==='events'&&rec.kind==='events'&&Math.abs(x.duration-rec.duration)<.005&&Math.abs(x.total-rec.total)<.01)))
  throw Error('That character and fight are already in the forecast.');
 if(fit.records.length>=1200)throw Error('This plan already contains 1,200 player samples.');
 fit.records.push(rec);fit.enabled=true;plan.fit=fit;
}
function weights(m,c){
 const s=m.slot,warrior=s>=0&&s<=2||s===-1&&/warrior/i.test(m.role);
 const regular=warrior?1/(1+.2*c.exec/100):1;
 const hold=dutyOf(m)==='tank'?.8:s<0?.25:[.8,.2,.2,.25,.25,.8,0][s];
 return [hold,1,1,dutyOf(m)==='ranged'?.35:0,1,(m.tankPct??(s===3?c.ret:c.ot))/100,warrior?1+c.exec/100:1].map(x=>x*regular);
}
// A fight has exactly one state per instant per player. Order matters during swaps.
function bucket(m,c,t,q,execute,i){
 if(q.out)return 3;
 if(t<c.go)return 0;
 if(q.tank===i&&(dutyOf(m)!=='tank'||m.tankPct!=null))return 5;
 if(execute!=null&&t>=execute&&q.tank!==i&&(m.slot>=0&&m.slot<3||m.slot===-1&&/warrior/i.test(m.role)))return 6;
 if(t<c.go+15)return 1;
 return q.returned?4:2;
}
function partition(plan,i,duration,execute,events,squalls=[],smashes=[],prior=null){
 const m=plan.members[i],source=prior?defaultRaid({...plan,c:prior}):plan.raid??defaultRaid(plan),c=prior??plan.c;
 const raid=source.auto20?resolveTwenty(source,execute==null?null:execute-source.secure):source;
 const span=zeros(),damage=events?zeros():null;
 const expected=raidWindows(raid);
 const windows=!squalls.length?expected:squalls.map((at,k)=>{
  const q=expected[k],end=smashes.find(x=>x>at&&x<=at+20)??Math.min(duration,at+11);
  return {at,end,tank:q?.tank??expected.at(-1)?.tank??raid.opener,lag:q?.lag||0};
 });
 const cuts=new Set([0,duration,c.go,c.go+15,execute]);
 for(const w of windows){cuts.add(w.at);cuts.add(w.end);cuts.add(w.end+6);cuts.add(w.end+w.lag)}
 const index=t=>{
  const q={tank:raid.opener};
  for(const w of windows){
   if(t<w.at)break;
   q.out=t<w.end;q.returned=!q.out&&t<w.end+6;
   if(t>=w.end+w.lag)q.tank=w.tank;
  }
  return bucket(m,c,t,q,execute,i);
 };
 const boundaries=[...cuts].filter(t=>t!=null&&t>=0&&t<=duration).sort((a,b)=>a-b);
 for(let j=1;j<boundaries.length;j++){
  const a=boundaries[j-1],b=boundaries[j];span[index((a+b)/2)]+=b-a;
 }
 for(const e of events||[])damage[index(Math.min(e.t,duration-1e-7))]+=e.damage;
 const exposure=dot(span,weights(m,c));
 if(exposure<=0)throw Error('Insufficient active time to model this character.');
 return {span,damage,exposure};
}
export function checkPull(pull,c){
 if(!pull||pull.castOnly||!pull.events?.length)throw Error('Player casts alone cannot establish damage. Choose a combat log with boss hits.');
 if(pull.synthetic||pull.sample||pull.inferred||pull.actionsTruncated||pull.rosterTruncated||pull.skipped||pull.untimed||!pull.ended||(!pull.kill&&!pull.confirmedEnd)||!between(pull.duration,10,maxTime))
  throw Error('Choose an explicitly timed, completed 10–600 second attempt without truncated or unreadable events.');
 if(!pull.events.every(x=>between(x.damage,0,2e8)&&between(x.t,0,pull.duration)))throw Error('Damage outside the encounter. Check the log.');
 const total=sum(pull.events.map(e=>e.damage));
 if(!total||pull.kill&&Math.abs(total-c.hp)>c.hp*.02)throw Error('Kill damage does not match boss HP within 2%. Check HP, difficulty and log completeness.');
}
export function eventRecord(plan,i,pull,j,sim){
 checkPull(pull,plan.c);
 const m=plan.members[i],actor=pull.roster[j];
 if(!actor||!between(sim,1,20000))throw Error('Confirm the historical WoWSims mean for every selected player.');
 const events=pull.events.filter(e=>e.i===j);
 if(!events.length)throw Error('No attributed boss damage for '+m.name+'.');
 if(pull.actions.some(x=>x.type==='death'&&x.i===j))throw Error('Exclude '+m.name+' from this attempt because they died.');
 const normName=n=>norm(n).replace(/-/g,'');
 const strip=n=>normName(n.replace(/-[^-]+$/,''));
 if(normName(m.name)!==normName(actor.name)&&(normName(m.name)!==strip(actor.name)||pull.roster.filter(x=>strip(x.name)===strip(actor.name)).length!==1))
   throw Error('Historical player does not match '+m.name+'.');
 const exec=pull.actions.find(x=>x.i===j&&x.type==='cast'&&/^execute\b/i.test(x.name))?.t??null;
 const ends=pull.actions.filter(a=>a.i===-1&&a.type==='cast'&&(a.id===1304936||/furious smash/i.test(a.name))).map(x=>x.t).sort((a,b)=>a-b);
 const duration=pull.duration;
 const {span,damage,exposure}=partition(plan,i,duration,exec,events,pull.squalls,ends);
 const source=String(pull.start).slice(0,220);
 return {kind:'events',key:keyOf(m),id:'log:'+source,source,duration,sim,span,damage,exposure,total:sum(damage),
  note:(pull.kill?'Kill':'Wipe')+' · '+(pull.squalls?.length?'Logged Squalls':'Plan clock')+' · '+(ends.length?'Smash when available':'11s movement')+' · GO '+plan.c.go+'s · assumed assignments'};
}
export function summaryRecord(plan,i,{source,duration,sim,dps,execute=null,proxy=false,note,go,first,squalls=[],smashes=[]}){
 if(!okText(source,150)||!between(duration,10,maxTime)||!between(sim,1,20000)||!between(dps,.01,100000)||execute!=null&&!between(execute,0,duration))
   throw Error('Enter a fight label, 10–600s duration, positive sim and logged DPS. Execute must be inside the attempt.');
 const m=plan.members[i],c=plan.c;
 const prior=go!=null||first!=null?{...c,go:go??c.go,first:first??c.first}:null;
 const {span,damage,exposure}=partition(plan,i,duration,execute,null,squalls,smashes,prior);
 return {kind:proxy?'proxy':'summary',key:keyOf(m),id:'mean:'+norm(source),source:source.trim(),duration,sim,total:dps*duration,span,damage,exposure,
   note:note||'Fight average · plan movement and assignments · GO '+c.go+'s'+(execute!=null?' · Execute '+execute+'s':' · no logged Execute')};
}
const dot=(a,b)=>sum(a.map((v,j)=>v*b[j]));
export function profile(plan,i){
 const m=plan.members[i],sim=simFor(plan,i),key=keyOf(m);
 const samples=(plan.fit?.records||[]).filter(r=>r.key===key);
 const template=weights(m,plan.c);
 let duration=0,total=0,equiv=0,base=0;
 const seconds=zeros(),observed=zeros();
 let traces=0,traceBase=0,traceEquiv=0;
 for(const r of samples){
  const expected=r.exposure;
  duration+=r.duration;total+=r.total;equiv+=r.total/r.sim;base+=expected;
  if(r.damage){
   traces++;traceBase+=expected;traceEquiv+=r.total/r.sim;
   for(let j=0;j<labels.length;j++){seconds[j]+=r.span[j];observed[j]+=r.damage[j]/r.sim}
  }
 }
 // Units are seconds of simulated output. Rebuild the NEW clock exactly once.
 const study=samples.length?null:studyFor(plan.fit?.study,m,dutyOf(m));
 const factor=base>0?equiv/base:(study?.normal??(plan.fit?.fallback??100)/100);
 let rates=template.map(x=>factor*x);
 if(traces&&traceBase>0){
   const anchor=traceEquiv/traceBase;
   // Eight seconds of prior weight keep one lucky crit from dictating a whole phase.
   const learned=seconds.map((s,j)=>(observed[j]+8*anchor*template[j])/(s+8));
   const scale=traceEquiv/dot(learned,seconds);
   rates=rates.map((v,j)=>seconds[j]?learned[j]*scale*factor/anchor:v);
 }
 if(study){
  // Representative 11s average for the phase table. Damage ticks below
  // distinguish the first three seconds and the rest of the channel.
  rates[3]=rates[2]*(3*study.early+8*study.late)/11;
  rates[4]=rates[2]*study.back;
 }
 const curve=study&&plan.fit.temporal?shape(plan.fit.study,study.spec):null;
 return {sim,rates,study,curve,seconds,template,factor,traces,count:samples.length,proxy:samples.some(s=>s.kind==='proxy'),
  logDps:duration?total/duration:null,ratio:duration?equiv/duration:null};
}
export function forecast(plan,base=false){
 const {members,c}=plan,source=plan.raid??defaultRaid(plan);
 let raid=resolveTwenty(source,null);
 const profiles=members.map((m,i)=>base?{sim:m.dps,rates:weights(m,c)}:profile(plan,i));
 let tank=raid.opener,handoff=0;
 for(const w of raid.phases){if(w.tank!==tank&&w.tank>=0)handoff=w.end+w.lag;tank=w.tank}
 if(source.auto20)handoff=null;
 const rows=[members.map(()=>0)],states=[],totals=[];
 const movementLoss=members.map(()=>0);
 const phases=profiles.some(x=>x.study)?raidWindows(raid):null;
 let kill=null,execute=null,twenty=null,total=0;
 const canBurn=tank>=0&&members.some((m,i)=>i!==tank&&(m.slot>=0&&m.slot<3||/warrior/i.test(m.role)));
 for(let t=0;t<maxTime;t++){
  if(kill!==null){rows.push(rows.at(-1));continue}
  if(source.auto20&&twenty!=null&&handoff==null){
   raid=resolveTwenty(source,twenty);
   handoff=raid.pickup20;
  }
  const q=raidPhase(raid,t);
  if(handoff!=null&&canBurn&&execute==null&&twenty!==null&&t>=handoff+raid.secure&&!q.out)execute=t;
  const state=members.map((m,i)=>bucket(m,c,t,q,execute,i));states.push(state);
  const move=phases&&movementPhase(phases,t);
  // Stretch only the scripted pull hold if GO changes. Each subsequent
  // movement segment uses its own clock, including after a partial kill.
  const idx=phases?cell(phases,t+.5,c.go):0;
  // The move profile replaces the old hard stop, never multiplies it.
  // Preserve GO, tank responsibility and the raid's own Execute gate.
  const regular=move&&{...q,out:false,returned:false};
  const step=profiles.map((p,i)=>{
   const m=members[i];
   if(dutyOf(m)==='healer')return 0;
   const trace=base&&m.slot>=0&&c.curves[m.slot];
   if(trace){
    const curve=t<240?trace[Math.floor(t/15)]:1;
    return p.sim*curve*p.rates[state[i]]*(m.slot<3?(1+.2*c.exec/100)/(state[i]===6?1+c.exec/100:1):1);
   }
   const scale=p.curve?.[idx]??1;
   if(move&&p.study)return p.sim*p.rates[bucket(m,c,t,regular,execute,i)]*p.study[move]*scale;
   return p.sim*p.rates[state[i]]*scale;
  });
  const amount=sum(step),fraction=amount>0?Math.min(1,(c.hp-total)/amount):1;
  if(move)for(const [i,p] of profiles.entries()){
   if(p.study)movementLoss[i]+=fraction*(p.sim*p.rates[bucket(members[i],c,t,regular,execute,i)]-step[i]);
  }
  if(twenty==null&&amount>0&&total+amount>=.8*c.hp-1e-7)twenty=t+Math.max(0,.8*c.hp-total)/amount;
  rows.push(rows.at(-1).map((v,i)=>v+step[i]*fraction));total+=fraction*amount;
  if(total>=c.hp-1e-6)kill=t+fraction;
 }
 const duration=kill??maxTime;
 for(let i=0;i<members.length;i++)totals.push(rows.at(-1)[i]/duration);
 const defense=source.auto20?tactics(raidWindows(raid),handoff,kill,[source.opener,source.phases[1].tank,source.phases[3].tank]):null;
 return {rows,kill,twenty,execute,handoff,raid,defense,fit:base?null:{profiles,totals,states,duration,movementLoss}};
}
