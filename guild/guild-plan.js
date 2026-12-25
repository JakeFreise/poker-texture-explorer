import {defaults,validated,people,project,maxTime,phase} from './projection.js?v=1';
import {makeScript,validateScript,plannedActions,align} from './encounter.js?v=3';
const norm=n=>String(n).normalize('NFC').toLowerCase().replace(/\s+|-/g,'');
export function seven(c=defaults(),script=makeScript()){
 return {title:'Chillhowl · Seven-player plan',c:validated(c),script:validateScript(script),members:people.map((p,slot)=>({
   name:p.name,role:p.role,slot,dps:c.dps[slot],style:['melee','melee','melee','melee','melee','ranged','healer'][slot]
 })),marks:[],from:null};
}
export const maxPlayers=40;
export const roleFor=m=>[m.role,m.className].filter(Boolean).join(' ')||'Unassigned';
export function checkPlan(p){
 const ok=(s,n)=>typeof s==='string'&&s.trim().length>0&&s.length<=n;
 if(!p||!ok(p.title,100)||!Array.isArray(p.members)||p.members.length<1||p.members.length>maxPlayers||
   !p.members.every(x=>x&&ok(x.name,160)&&ok(x.role,96)&&Number.isInteger(x.slot)&&x.slot>=-1&&x.slot<7&&Number.isFinite(x.dps)&&x.dps>=0&&x.dps<=20000&&['ranged','melee','healer'].includes(x.style)))throw Error('Check the name, role and DPS for each player (1–40 players).');
 if(new Set(p.members.map(x=>norm(x.name))).size!==p.members.length)throw Error('Each player needs a distinct name. Include the realm if necessary.');
 const jobs=p.members.map(x=>x.slot).filter(x=>x!==-1);
 if(new Set(jobs).size!==jobs.length)throw Error('Assign each of the seven original jobs at most once.');
 if(!Array.isArray(p.marks)||p.marks.length>5000||!p.marks.every(x=>x&&ok(x.name,160)&&Number.isInteger(x.i)&&x.i>=-1&&x.i<p.members.length&&Number.isFinite(x.t)&&x.t>=0&&x.t<=600))throw Error('Invalid planned cast. Check the player, spell name and time.');
 return {title:p.title.trim(),members:p.members.map(({name,role,slot,dps,style})=>({name:name.trim(),role:role.trim(),slot,dps,style})),
   c:validated(p.c),script:validateScript(p.script),marks:p.marks.map(({i,t,name})=>({i,t,name:name.trim()})),from:ok(p.from,200)?p.from:null};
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
 p.members.splice(i,1);
 p.marks=p.marks.filter(x=>x.i!==i).map(x=>({...x,i:x.i>i?x.i-1:x.i}));
}
export function foundry(raw){
 const roster=raw.roster.map((x,i)=>({...x,guid:'foundry-'+i}));
 const actions=raw.casts.map(([t,i,spell,target])=>({t,i,type:'cast',name:raw.spells[spell],target:raw.targets[target],id:0}));
 for(const [t,i,cause] of raw.deaths)actions.push({i,t,id:0,type:'death',name:'Death',target:cause});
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
 const c=validated(p.c), config={...c,dps:c.dps.map(()=>0)};
 const indices=new Map();
 p.members.forEach(({slot,dps},i)=>{if(slot>=0){indices.set(slot,i);config.dps[slot]=dps}});
 const original=project(config),handoff=original.handoff;
 // With all seven original slots, preserve the exact rotation, burn gate and baseline.
 const rows=[p.members.map(()=>0)];let kill=null,execute=null,total=0;
 for(let t=0;t<maxTime;t++){
   if(kill!=null){rows.push(rows.at(-1));continue}
   const q=phase(t,c);
   if(total>=.8*c.hp&&execute===null&&t>=handoff+3&&!q.out&&indices.has(3)&&[0,1,2].some(x=>indices.has(x)))execute=t;
   const inc=p.members.map(({slot,dps,style})=>{
     if(slot<0)return dps*(q.out?(style==='ranged'?.35:0):t<c.go?.25:1);
     let v=dps;
     if(c.curves[slot]){if(t<240)v*=c.curves[slot][Math.floor(t/15)]}
     else if(slot<3)v*=(execute===null?1:1+c.exec/100)/(1+.2*c.exec/100);
     if(q.out)return v*(slot===5?.35:0);
     if(t<c.go)return v*[.8,.2,.2,.25,.25,.8,0][slot];
     if(slot===1&&q.tank===1)return v*c.ot/100;
     if(slot===3&&q.tank===3)return v*c.ret/100;
     return v;
   });
   const amount=sum(inc),fraction=amount>c.hp-total?(c.hp-total)/amount:1;
   rows.push(rows.at(-1).map((v,i)=>v+inc[i]*fraction));total+=amount*fraction;
   if(total>=c.hp-1e-6)kill=t+fraction;
 }
 const model={rows,kill,execute,handoff};
 const marks=plannedActions(c,model,p.script).filter(x=>x.i===-1||indices.has(x.i)).map(x=>({...x,i:x.i===-1?-1:indices.get(x.i)}));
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
 const people=p.members.map((m,index)=>({alias:m.name,role:m.role,plan:index,actual:null}));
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
