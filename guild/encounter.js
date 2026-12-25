// Only compare identifiable casts, aura applications and boss events.
// Keep the clock's script independent of the log, including incomplete wipes.
import {mixedQuote} from './mixed.js?v=pull5';
import {potionPlan} from './slots.js?v=pull5';

export const qtyIds=[8956,12450,13442,13456,13444];
export function snapshot(rows){
 const {byPlayer}=mixedQuote({picks:rows.map(x=>x.tier??1),optional:rows.map(x=>!!x.extras),
    recovery:rows.map(x=>x.recovery),slots:rows.map(x=>x.slots??{})});
 return byPlayer.map(p=>qtyIds.map(id=>p.pack.find(x=>x.id===id)?.q||0));
}
const kits=[0,1,2].map(t=>snapshot(Array.from({length:7},()=>({tier:t,extras:1}))));
export const tierKit=(i,t)=>kits[t][i].slice();
export const makeScript=()=>({kits:kits[1].map(k=>k.slice()),deceit:true,pickup:5,extra:[]});
export function validateScript(s){
 if(!s||!Array.isArray(s.kits)||s.kits.length!==7||!s.kits.every(a=>Array.isArray(a)&&a.length===5&&a.every(n=>Number.isInteger(n)&&n>=0&&n<=30))||
    typeof s.deceit!=='boolean'||!Number.isInteger(s.pickup)||s.pickup<1||s.pickup>30||
    !Array.isArray(s.extra)||s.extra.length>100||!s.extra.every(a=>Number.isInteger(a?.t)&&a.t>=0&&a.t<=600&&
      Number.isInteger(a.i)&&a.i>=-1&&a.i<=6&&typeof a.name==='string'&&a.name.trim().length&&a.name.length<=60))
   throw Error('Invalid fight script. Check players, times and ability names.');
 return {kits:s.kits.map(row=>row.slice()),deceit:s.deceit,pickup:s.pickup,extra:s.extra.map(({t,i,name})=>({t,i,name:name.trim()}))};
}
const key=name=>String(name).trim().toLowerCase().replace(/\s*\(rank \d+\)$/,'').replace(/[^a-z0-9]/g,'');
const aliases=new Map(Object.entries({
 squall:'frigidsquall',smash:'furioussmash',judgment:'judgement',judgementoffury:'judgement',judgmentoffury:'judgement',
 greaterfrostprotectionpotion:'frostprotection',greaterfrostprotection:'frostprotection',
 mightyragepotion:'mightyrage',immolationoil:'oilofimmolation',immolation:'oilofimmolation',
 frostaura:'frostresistanceaura'
}));
const canon=s=>aliases.get(key(s))||key(s);
export const spellKey=canon;
const shorthand={frigidsquall:'Squall',furioussmash:'Smash',oilofimmolation:'Oil',jujuflurry:'Flurry',
 frostprotection:'Frost',majormanapotion:'Mana',mightyrage:'Rage',frostresistanceaura:'FR aura',devotionaura:'Devo',
 sunderarmor:'Sunder',mindblast:'MB',judgement:'Judge',sealoffury:'Seal',righteousfury:'RF',shieldslam:'Slam',bloodrage:'BR',berserking:'Berserk'};
export const shortAction=name=>shorthand[canon(name)]||name;
export function plannedActions(c,m,s){
 const a=[],finish=Math.min(600,m.kill??600),q=Array.from({length:13},(_,j)=>c.first+51*j);
 const add=(i,t,name,kind='open',window=8,conditional=false)=>{
   if(t!=null&&t>=0&&t<finish)a.push({i,t,name,kind,window,conditional,k:canon(name)});
 };
 q.forEach((at,j)=>{
   add(-1,at,'Frigid Squall','boss',22);
   add(-1,at+11,'Furious Smash','boss',22);
   add(3,at,'Frost Resistance Aura','buff',12,true);
   add(3,at+11,'Devotion Aura','buff',12,true);
 });
 const swap=s.deceit?s.pickup:3;
 for(const i of [0,1,2]){add(i,0,'Charge','open',4,i!==0);add(i,i?1:2,'Bloodrage')}
 if(s.deceit){add(0,1,'Deceit');add(0,swap,'Taunt','swap',8,true);add(5,swap,'Fade','open',9,true)}
 add(0,2,'Berserking');add(0,swap,'Shield Slam');add(0,swap+2,'Sunder Armor','open',6,true);
 for(const i of [1,2])for(let j=0;j<i+1;j++)add(i,1+1.5*j,'Sunder Armor','open',5,true);
 add(5,s.deceit?3:c.go,'Mind Blast','open',10,true);
 add(1,q[1]+11,'Taunt','swap',15);add(0,q[2]+11,'Taunt','swap',15);
 add(3,q[3],'Seal of Fury','swap',14,true);add(3,q[3]+11,'Judgement','swap',15);
 const secure=q[3]+14;
 for(let i=0;i<7;i++){
  const [oil,flurry]=s.kits[i], ready=t=>{
    for(let j=0;j<5;j++)if(t<q[j]&&t<240)return Math.max(t,j?q[j-1]+11:0);
    return null;
  };
  if(i<5){
   const first=ready(i===0?2:c.go);
   if(first!=null){
    for(let j=0;j<5;j++){
     const t=Math.max(first,j===4?secure:j?q[j-1]+11:0),stop=Math.min(q[j],240);
     if(t>=stop||oil<(j===4?1:5))continue;
     add(i,t,'Oil of Immolation','buff',10);
     if(oil>=10&&t+15<stop)add(i,t+15,'Oil of Immolation','buff',9,true);
    }
    let next=first;
    for(let j=0;j<3&&flurry>=4&&next!==null&&next+60<=q[3]+11;j++){
     add(i,next,'Juju Flurry','buff',17);next=ready(next+60);
    }
    if(flurry&&Math.max(first,secure)<Math.min(q[4],240))add(i,Math.max(first,secure),'Juju Flurry','buff',18,true);
   }
  }
  for(const [at,id] of potionPlan(i)){
   if(at<0||!s.kits[i][qtyIds.indexOf(id)])continue;
   if(id===13442){
     if(m.execute!==null)add(i,Math.max(195,m.execute),'Mighty Rage Potion','pot',24,true);
   }else if(id===13444)add(i,at,'Major Mana Potion','pot',45,true);
   else if(id===13456)add(i,at,'Greater Frost Protection Potion','pot',25);
  }
  if(i<3&&m.execute!==null)add(i,m.execute,'Execute','swap',22,true);
 }
 for(const x of s.extra)add(x.i,x.t,x.name,'custom',15);
 return a.sort((x,y)=>x.t-y.t||x.i-y.i);
}
const group=a=>a.i+'|'+a.k;
const bossTargeted=new Set(['charge','taunt','shieldslam','sunderarmor','execute','mindblast','judgement']);
const classify=a=>a.type==='death'?'death':a.i<0?'boss':a.type==='gain'||a.type==='loss'?'buff':'open';
export function align(plan,pull){
 const actions=(pull?.actions||[]).filter(a=>a.t>=0&&a.t<=600).map(a=>({...a,k:a.i<0&&a.id===1302882?'frigidsquall':canon(a.name),kind:classify(a)}));
 for(const t of pull?.squalls||[])if(!actions.some(x=>x.i===-1&&x.k==='frigidsquall'&&Math.abs(x.t-t)<12)){
   actions.push({i:-1,t,k:'frigidsquall',name:'Frigid Squall',type:'signal',kind:'boss',target:''});
 }
 actions.sort((a,b)=>a.t-b.t);
 const wanted=new Set(plan.map(group)),signals=[],last=new Map(),auras=new Map();
 for(const x of actions){
   const id=group(x);
   if(x.type==='gain')auras.set(id,x);
   if(x.type==='loss'){const gain=auras.get(id);if(gain)gain.until=x.t;auras.delete(id);continue}
   if(x.type==='death'){signals.push(x);continue}
   if(!wanted.has(id))continue;
   if(x.i>=0&&x.target&&bossTargeted.has(x.k)&&!/^chillhowl$/i.test(x.target))continue;
   // Boss squall starts at cast start, Smash ends on success. Auras can be
   // evidence of activation, never proof that a taunt landed or threat held.
   if(x.type==='start'&&x.i>=0)continue;
   if(x.type==='gain'&&x.i>=0&&!['frostprotection','jujuflurry','oilofimmolation','mightyrage','berserking','frostresistanceaura','devotionaura','sealoffury','bloodrage','fade','deceit'].includes(x.k))continue;
   const prev=last.get(id);
   const limit=x.i===-1&&['frigidsquall','furioussmash'].includes(x.k)?20:x.type==='gain'||prev?.type==='gain'?1:0.2;
   // Each row in a second-resolution cast export is already a distinct cast.
   const repeated=pull.castOnly&&x.i>=0&&x.type==='cast'&&prev?.type==='cast';
   if(prev&&!repeated&&x.t-prev.t<=limit){
    if((x.k==='furioussmash'&&x.type==='cast')||(prev.type==='gain'&&x.type==='cast')){
      signals[signals.indexOf(prev)]=x;last.set(id,x);
    }
    continue;
   }
   last.set(id,x);signals.push(x);
 }
 // Pair nearby events by smallest absolute delay. Each log event is consumed
 // once. Never slide a later use back into an unobserved earlier window.
 const lookup=new Map();
 for(const x of signals){const k=group(x);if(!lookup.has(k))lookup.set(k,[]);lookup.get(k).push(x)}
 // Monotone matching for each ability. Maximize matches first, then minimize
 // total delay so the second Sunder can never be paired before the first.
 const pairs=new Map(),used=new Set();
 for(const [id,actual] of lookup){
   const planned=plan.filter(p=>group(p)===id&&p.t<=pull.duration);
   if(!planned.length)continue;
   const work=actual.filter(x=>planned.some(p=>Math.abs(x.t-p.t)<=p.window));
   const cost=Array.from({length:planned.length+1},()=>new Float64Array(work.length+1));
   for(let j=1;j<=planned.length;j++){
    const p=planned[j-1];
    for(let k=1;k<=work.length;k++){
     const lag=Math.abs(p.t-work[k-1].t);
     cost[j][k]=Math.max(cost[j-1][k],cost[j][k-1],lag<=p.window?cost[j-1][k-1]+100000-lag:0);
    }
   }
   let j=planned.length,k=work.length;
   while(j&&k){
    if(cost[j][k]===cost[j][k-1]){k--;continue}
    if(cost[j][k]===cost[j-1][k]){j--;continue}
    pairs.set(planned[--j],work[--k]);used.add(work[k]);
   }
 }
 const bossCues=plan.filter(p=>p.i===-1&&p.kind==='boss');
 const events=plan.map(p=>{
   const actual=pairs.get(p)??null;
   const status=actual?'paired':!pull?'plan':p.t>pull.duration?'future':p.conditional?'conditional':p.t+p.window>pull.duration?'partial':'unseen';
   const cue=p.i!==-1&&actual?bossCues.findLast(b=>b.t<=p.t):null;
   const trigger=cue&&pairs.get(cue);
   const relative=trigger?{name:cue.k==='frigidsquall'?'Squall':'Smash',t:trigger.t,expected:p.t-cue.t,observed:actual.t-trigger.t,
     delta:(actual.t-trigger.t)-(p.t-cue.t)}:null;
   return {p,actual,i:p.i,t:p.t,name:p.name,kind:p.kind,status,relative};
 });
 for(const actual of signals)if(!used.has(actual))events.push({p:null,actual,i:actual.i,t:actual.t,name:actual.name,kind:actual.kind,status:'other'});
 return {events:events.sort((a,b)=>a.t-b.t),actions};
}

