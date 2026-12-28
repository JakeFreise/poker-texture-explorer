import {kills} from './squalls.js?v=19';
import {defaultRaid,checkRaid,raidActions} from './raid-cues.js?v=19';
import {newFit,validateFit,forecast,setSim,partyOf,dutyOf} from './calibrate.js?v=19';
import {snapshot} from './encounter.js?v=3';

import {defaults,validated,people,maxTime} from './projection.js?v=19';
import {makeScript,validateScript,align} from './encounter.js?v=3';
const norm=n=>String(n).normalize('NFC').toLowerCase().replace(/\s+|-/g,'');
export function seven(c=defaults(),script=makeScript()){
 return {title:'Chillhowl · Seven-player plan',c:validated(c),script:validateScript(script),members:people.map((p,slot)=>({
   name:p.name,role:p.role,slot,dps:c.dps[slot],style:['melee','melee','melee','melee','melee','ranged','healer'][slot]
 })),marks:[],from:null};
}
export const maxPlayers=40;
export const roleFor=m=>[m.role,m.className].filter(Boolean).join(' ')||'Unassigned';
export const groupOf=partyOf;
function member(x){
 const {name,role,slot,dps,style,group,duty,tankPct,build}=x;
 const m={name:name.trim(),role:role.trim(),slot,dps,style};
 if(group!=null){
  if(!Number.isInteger(group)||group<1||group>8)throw Error('Choose a party from 1 to 8.');
  m.group=group;
 }
 if(duty!=null){
  if(!['tank','ot','melee','ranged','healer'].includes(duty))throw Error('Choose a valid role.');
  m.duty=duty;
 }
 if(tankPct!=null){
  if(!Number.isFinite(tankPct)||tankPct<0||tankPct>150)throw Error('Choose 0–150% damage while tanking.');
  m.tankPct=tankPct;
 }
 if(x.partySims){
  const a=Object.entries(x.partySims);
  if(a.some(([g,v])=>!(/^[1-8]$/).test(g)||!Number.isFinite(v)||v<0||v>20000))throw Error('Set party sim DPS between 0 and 20,000.');
  if(a.length)m.partySims=Object.fromEntries(a);
 }
 if(build){
  const {tier,kitVersion,version,gear,stale}=build;
  if(![null,0,1,2].includes(tier)||![version,kitVersion].every(n=>Number.isInteger(n)&&n>=0)||!Array.isArray(gear)||![0,17].includes(gear.length)||!gear.every(n=>Number.isInteger(n)&&n>=0&&n<=9999999))throw Error('Invalid loadout.');
  m.build={tier,kitVersion,version,gear:gear.slice(),stale:!!stale};
 }
 return m;
}
export function applyBuilds(plan,builds,rows){
 plan.shopping=checkedShopping(rows);
 const kits=snapshot(rows),raid=plan.raid,prior=defaultRaid(plan);
 const info={applied:0,stale:0,kits:0};plan.fit??=newFit();plan.fit.enabled=true;
 for(const [i,m] of plan.members.entries()){
  const j=people.findIndex(x=>norm(m.name)===norm(x.name));
  if(j<0)continue;
  const row=rows[j],b=builds.find(x=>x.player===people[j].alias.toLowerCase());
  const unchanged=b&&b.role===dutyOf(m)&&m.build?.version===b.version&&JSON.stringify(b.gear)===JSON.stringify(m.build.gear);
  const stale=b?b.kitVersion!==row.version:m.build&&m.build.kitVersion!==row.version;
  if(m.slot>=0){plan.script.kits[m.slot]=kits[j];info.kits++}
  m.build={tier:row.tier,kitVersion:row.version,version:b?.version??m.build?.version??0,gear:b?.gear??m.build?.gear??[],stale:!!stale||(!b&&!!m.build?.stale)};
  if(stale){setSim(plan,i,0);info.stale++;continue}
  if(!b)continue;
  m.duty=b.role;
  const previous=unchanged?m.partySims:null;
  setSim(plan,i,b.role==='healer'?0:b.sim);
  if(previous)m.partySims=previous;
  info.applied++;
 }
 if(!info.kits&&!info.applied)throw Error('None of the original seven names match this roster.');
 // Preserve manual potion changes and only regenerate schedules still at kit defaults.
 if(raid){
  const next=defaultRaid(plan);
  for(const [i,list] of raid.potions.entries())if(JSON.stringify(list)===JSON.stringify(prior.potions[i]))raid.potions[i]=next.potions[i];
 }
 return info;
}
export function checkedShopping(rows){
 if(!Array.isArray(rows)||rows.length!==7)throw Error('Expected seven shopping lists.');
 return rows.map((row,j)=>{
  const {tier,recovery,extras,version,slots}=row;
  if(![null,0,1,2].includes(tier)||![0,1,2,3].includes(recovery)||![0,1].includes(extras)||!Number.isSafeInteger(version)||version<0||
    !slots||typeof slots!=='object'||Array.isArray(slots)||Object.keys(slots).length>120||
    Object.entries(slots).some(([k,v])=>!/^\d{1,8}$/.test(k)||!Number.isSafeInteger(v)||Math.abs(v)>99999999))throw Error('Invalid shopping choices.');
  return {tier,recovery,extras,version,...(row.preview===true?{preview:true}:{}),slots:{...slots},player:people[j].alias.toLowerCase()};
 });
}
export function checkPlan(p){
 const ok=(s,n)=>typeof s==='string'&&s.trim().length>0&&s.length<=n;
 if(!p||!ok(p.title,100)||!Array.isArray(p.members)||p.members.length<1||p.members.length>maxPlayers||
   !p.members.every(x=>x&&ok(x.name,160)&&ok(x.role,96)&&Number.isInteger(x.slot)&&x.slot>=-1&&x.slot<7&&Number.isFinite(x.dps)&&x.dps>=0&&x.dps<=20000&&['ranged','melee','healer'].includes(x.style)))throw Error('Check the name, role and DPS for each player (1–40 players).');
 if(new Set(p.members.map(x=>norm(x.name))).size!==p.members.length)throw Error('Each player needs a distinct name. Include the realm if necessary.');
 const jobs=p.members.map(x=>x.slot).filter(x=>x!==-1);
 if(new Set(jobs).size!==jobs.length)throw Error('Assign each of the seven original jobs at most once.');
 if(!Array.isArray(p.marks)||p.marks.length>5000||!p.marks.every(x=>x&&ok(x.name,160)&&Number.isInteger(x.i)&&x.i>=-1&&x.i<p.members.length&&Number.isFinite(x.t)&&x.t>=0&&x.t<=600))throw Error('Invalid planned cast. Check the player, spell name and time.');
 const safe={title:p.title.trim(),members:p.members.map(member),
   c:validated(p.c),script:validateScript(p.script),marks:p.marks.map(({i,t,name})=>({i,t,name:name.trim()})),from:ok(p.from,200)?p.from:null};
 if(p.shopping)safe.shopping=checkedShopping(p.shopping);
 if(p.autoSim===true)safe.autoSim=true;
 if([100,500,2000].includes(p.samples))safe.samples=p.samples;
 if(p.fit)safe.fit=validateFit(p.fit,safe.members);
 if(p.raid)safe.raid=checkRaid(p.raid,safe);
 return safe;
}
export function fromPull(pull,withCasts=false){
 const members=pull.roster.map((x,i)=>{
   const role=roleFor(x),style=x.hps||/healer|holy|restoration/i.test(role)?'healer':/rogue|warrior|retribution|enhancement|feral/i.test(role)?'melee':'ranged';
   return {name:x.name,role,slot:-1,dps:0,style};
 });
 const marks=withCasts?pull.actions.filter(a=>a.type==='cast'&&a.i>=0&&a.t<=600).map(({i,t,name})=>({i,t,name})):[];
 const c=defaults();
 return checkPlan({...seven(c),members,title:'Next pull · '+members.length+' players',marks,from:withCasts?pull.start:null});
}
export function removeMember(p,i){
 if(p.members.length<2)throw Error('Keep at least one player.');
 if(p.raid){
   const remap=k=>k===i?-1:k>i?k-1:k;
   p.raid.opener=remap(p.raid.opener);p.raid.potions.splice(i,1);
   for(const w of p.raid.phases)w.tank=remap(w.tank);
 }
 p.members.splice(i,1);
 if(p.fit)p.fit=validateFit(p.fit,p.members);
 p.marks=p.marks.filter(x=>x.i!==i).map(x=>({...x,i:x.i>i?x.i-1:x.i}));
}
export function foundry(raw,hits=null){
 const roster=raw.roster.map((x,i)=>({...x,guid:'foundry-'+i}));
 const actions=raw.casts.map(([t,i,spell,target])=>({t,i,type:'cast',name:raw.spells[spell],target:raw.targets[target],id:0}));
 for(const [t,i,cause] of raw.deaths)actions.push({i,t,id:0,type:'death',name:'Death',target:cause});
 if(hits){
  const log=kills.find(x=>x.code===raw.code&&x.fight===raw.fight);
  const events=hits.map(([ms,i,damage])=>({t:ms/1000,i,damage}));
  for(const [a,b] of log.windows){
   actions.push({i:-1,type:'cast',t:a/1000,name:'Frigid Squall',target:'',id:1302882});
   if(b!=null)actions.push({i:-1,type:'cast',t:b/1000,name:'Furious Smash',target:'',id:1304936});
  }
  actions.sort((a,b)=>a.t-b.t);
  return {roster,actions,kill:true,ended:true,events,squalls:log.windows.map(([a])=>a/1000),
   duration:log.ms/1000,start:'Foundry · Fight 9',castOnly:false,reference:true};
 }
 actions.sort((a,b)=>a.t-b.t);
 return {roster,actions,kill:true,ended:true,events:[],squalls:[],duration:raw.duration,start:'Foundry · Fight 9',castOnly:true,reference:true};
}
export function movement(pull,first){
 const hits=pull.actions.filter(x=>x.type==='cast'&&x.i>=0&&/^chillhowl$/i.test(x.target)&&/^(Warrior|Rogue)$/.test(pull.roster[x.i].className));
 const count=t=>hits.filter(x=>x.t>=t&&x.t<t+11).length;
 const periods=[];
 for(let t=first;t+22<=pull.duration;t+=51)periods.push({t,before:count(t-11),during:count(t),after:count(t+11)});
 return periods;
}
// Keep the guild plan on a fixed time base. Never fit DPS or GO to the selected log.
export function guildModel(p){
 const model=forecast(p,!p.fit?.enabled);
 const marks=raidActions(p,model);
 const kill=model.kill;
 // A copied spell list is a reference for later attempts. Preserve repeated casts.
 for(const m of p.marks){
   if(m.t>(kill??maxTime))continue;
   marks.push({...m,k:spellKey(m.name),kind:'custom',window:10,conditional:false});
 }
 model.marks=marks.sort((a,b)=>a.t-b.t);
 return model;
}
import {spellKey} from './encounter.js?v=3';
const sum=a=>a.reduce((s,x)=>s+x,0);
export function combine(p,pull,model){
 const people=p.members.map((m,index)=>({alias:m.name,role:'G'+groupOf(m,index)+' · '+m.role,plan:index,actual:null}));
 const map=[];
 for(const [j,actor] of (pull?.roster||[]).entries()){
   const exact=norm(actor.name),base=norm(actor.name.replace(/-[^-]+$/,''));
   let i=people.findIndex(x=>x.actual===null&&norm(x.alias)===exact);
   if(i<0&&pull.roster.filter(m=>norm(m.name.replace(/-[^-]+$/,''))===base).length===1)
     i=people.findIndex(x=>x.actual===null&&norm(x.alias)===base);
   if(i<0){i=people.length;people.push({alias:actor.name,role:roleFor(actor),plan:null,actual:null})}
   people[i].actual=j;map.push(i);
 }
 const remap=x=>({...x,i:x.i<0?x.i:map[x.i]??-2});
 const live=pull?{...pull,actions:pull.actions.map(remap).filter(a=>a.i!==-2),events:pull.events.map(remap)}:null;
 const timing=align(model.marks,live);
 const length=people.length,zeros=()=>Array(length+1).fill(0);
 const damage=Array.from({length:Math.min(maxTime,Math.ceil(pull?.duration??0))+1},zeros);
 const activity=Array.from({length:damage.length},zeros);
 for(const a of live?.actions||[])if(a.type==='cast'&&a.i>=0&&a.t<=maxTime)activity[Math.ceil(a.t)][a.i]++;
 for(const e of live?.events||[])if(e.t<=maxTime)damage[Math.ceil(e.t)][e.i<0?length:e.i]+=e.damage;
 for(const rows of [activity,damage])for(let j=1;j<rows.length;j++)for(let i=0;i<=length;i++)rows[j][i]+=rows[j-1][i];
 const read=(rows,t,i)=>rows[t]?(i===-1?sum(rows[t]):rows[t][i]??null):null;
 const values=(series,t,i=-1)=>{
   if(series==='plan')return i>=0&&people[i].plan==null?null:read(model.rows,t,i);
   if(!pull||i>=0&&people[i].actual==null)return null;
   if(series==='activity')return read(activity,t,i);
   return pull.castOnly?null:read(damage,t,i);
 };
 return {people,live,values,timing,map};
}
