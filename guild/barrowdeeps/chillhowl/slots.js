import {players,steps,priorities} from './plan.js?v=12';
import {alternatives} from './alternatives.js?v=12';
import {slotKey,quote} from './engine.js?v=12';

export const potionIds=[13456,13444,13442,250955];
const recoveryIds=[12662,11951,20520,9421];
const utility=[14530,12450,8956,11566,12459];
const names={
 13456:'Frost protection',13444:'Mana potion',13442:'Execute potion',250955:'Beast Slaying',
 12457:'Frost resistance',14530:'Bandages',250329:'Health & armor',13510:'Flask',
 250341:'Mana regeneration',20747:'Weapon oil',250333:'Healing power',250081:'Well Fed',
 21151:'Alcohol',3826:'Health regeneration',9088:'Physical vulnerability',247755:'Physical damage',
 13452:'Agility & crit',20750:'Weapon oil',9264:'Shadow power',12450:'Juju Flurry',
 6373:'Fire power',12451:'Strength',21546:'Holy power',250343:'Nature power',13454:'Spell power',
 250348:'Crit elixir',8956:'Immolation oil',12820:'Attack power',12217:'Chili proc',
 8411:'Blasted Lands',8410:'Blasted Lands',8423:'Blasted Lands',8424:'Blasted Lands',
 18262:'Weapon stone',11567:'Damage reflection',11566:'Crystal Charge',12459:'Juju Escape',12458:'Intellect'
};
export const label=(key,i)=>i===3&&key===20750?'Tank weapon oil':i===3&&key===18262?'DPS weapon stone':names[key];
const fullEffect={250329:'Armor',13452:'Crit',250348:'Crit'};
export const rolePlans=players.map((_,i)=>{
 const map=new Map();
 for(const id of priorities[i].flat()){
   const k=slotKey(id);
   if(recoveryIds.includes(id)||potionIds.includes(id)||map.has(k))continue;
   const base=steps.flat().filter(a=>slotKey(a.id)===k && a.n[i]);
   const kind=utility.includes(k)?'action':base.every(a=>a.optional)?'optional':'buff';
   let options=[...new Set(steps.flat().filter(a=>slotKey(a.id)===k).map(a=>a.id))];
   options.push(...alternatives.filter(a=>a.slot===k).map(a=>a.id));
   if(k===8956||k===12450)options.unshift(-k);
   if(k===8956&&i===3)options.unshift(-1);
   map.set(k,{key:k,title:label(k,i),kind,options,base:base[0].id});
 }
 return [...map.values()];
});
export const getRow=(kit,k)=>kit.pack.find(r=>slotKey(r.id)===k);
export function slotRows(i,kit){
 return rolePlans[i].map(s=>{
  const r=getRow(kit,s.key),bonus=fullEffect[s.key];
  return {...s,r,size:bonus&&s.key!==250348?2:1,partial:r&&bonus&&r.id!==s.key?bonus:null};
 });
}
export function coverage(i,kit){
 const buffs=slotRows(i,kit).filter(x=>x.kind==='buff');
 let total=0,filled=0,missing=[],unpriced=[];
 for(const s of buffs){
   total+=s.size;
   if(!s.r)missing.push(s.title);
   else{
     filled+=s.size-(s.partial?1:0);
     if(s.partial)missing.push(s.partial);
     if(s.r.missing.length)unpriced.push(s.r.name);
   }
 }
 return {total,filled,missing,unpriced};
}
export function optionsFor(s,cfg){
 return s.options.map(code=>{
   const q=quote({...cfg,slots:{[s.key]:code}});
   return {code,r:getRow(q,s.key)};
 }).filter(x=>x.r).sort((a,b)=>(a.r.upfront??Infinity)-(b.r.upfront??Infinity));
}
// Only fill role buffs. Avoid consumable actions, backups, optional extras and
// irrelevant cross-role food/flask swaps. Preview every choice before saving.
export function fillPlan(i,kit,cfg){
 const changes={},rows=[],unavailable=[];
 for(const s of slotRows(i,kit)){
   if(s.kind!=='buff'||(s.r&&!s.partial))continue;
   const choices=optionsFor(s,cfg);
   const pick=choices.find(({r})=>{
    if(r.upfront==null)return false;
    if(fullEffect[s.key])return r.id===s.key;
    if(s.key===13510)return r.id===s.base;
    if(s.key===250081)return r.id===s.base||(s.base===250081&&r.id===250068)||(s.base===250071&&r.id===250070);
    return true;
   });
   if(!pick){unavailable.push(s.title);continue}
   changes[s.key]=pick.code;
   rows.push({title:s.title,old:s.r,r:pick.r});
 }
 return {changes,rows,unavailable};
}
// One shared potion timer per player. Round up so a logged late use never
// produces an early reminder. A dose at the kill target is outside this pull.
export function manaTimes(first=null){
 const start=Math.ceil(first??60);
 return [start,start+120].filter(t=>t<240);
}
export function potionPlan(i,kit,first=null){
 const uses=[];
 if(i>=5){
  uses.push([-60,13456,'Greater Frost'],...manaTimes(first).map(t=>[t,13444,'Major Mana']));
 }else{
  uses.push([-170,250955,'Beast Slaying'],[-45,13456,'Greater Frost'],[75,13456,'Greater Frost'],i<3?[195,13442,'Mighty Rage']:[195,13456,'Greater Frost']);
 }
 return kit?uses.filter(([,id])=>getRow(kit,id)):uses;
}
