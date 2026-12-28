// Use the shopping planner's turn-ins and charges with the Studio snapshot.
// Never substitute the older tier prices for an item without a current ask.
import {steps,marketNames} from './plan.js?v=walls1';
import {alternatives} from './alternatives.js?v=pull3';
import {snapshot} from './studio-asks.js';

const {asks,t}=snapshot;
export const snapshotDate=new Date(t).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const source=`US Horde · ${snapshotDate} · AuctionHouse.tk.gg`;
export const priceInfo=`${source}. Lowest asks per item, oil charge or share of a turn-in. Flasks show the full price.`;

const products=new Map([...steps.flat(),...alternatives].map(row=>[row.id,row]));
// The extended Studio list includes two additional personal turn-ins.
// https://questing.wiki/wow-forever/quests/4803/
products.set(12455,{name:'Juju Ember',personal:true,batch:3,buy:[{id:12432,name:"Shardtooth E'ko",q:3}]});
// https://questing.wiki/wow-forever/quests/2586/
products.set(8412,{name:'Ground Scorpok Assay',personal:true,batch:1,
 buy:[[8393,3],[8396,2],[8392,1]].map(([id,q])=>({id,q,name:marketNames[id]}))});
const healthstones=new Set([5509,5510,5511,5512,9421,19004,19005,19006,19007,19008,19009,19010,19011,19012,19013]);
const manaGems=new Set([5513,8007,8008]);
const warlockImbues=new Set([1254,5522,13602,13603,13699,13700,13701]);
const valid=amount=>Number.isSafeInteger(amount)&&amount>0;

// Round only the visible price. Several bottles and turn-ins divide into
// fractional copper per use, which matters when comparing multiple doses.
export function coins(copper){
 const n=Math.round(copper),g=Math.floor(n/10000),s=Math.floor(n/100)%100,c=n%100;
 return [g&&g+'g',s&&s+'s',c&&c+'c'].filter(Boolean).join(' ')||'<1c';
}

export function priceFor(id){
 id=Number(id);
 if([11950,11951,11952,12662,13180].includes(id))return {gold:null,label:'Farm',note:'Gather this item yourself. There is no auction price.'};
 if(healthstones.has(id))return {gold:null,label:'Conjured',note:'Ask a warlock for a Healthstone.'};
 if(manaGems.has(id))return {gold:null,label:'Conjured',note:'Mages conjure their own mana gems.'};
 if(warlockImbues.has(id))return {gold:null,label:'Conjured',note:'Warlocks create their own Firestones and Spellstones.'};

 const product=products.get(id),batch=product?.batch??1;
 const unknown={gold:null,label:'No price',note:`No saved asking price for this item. ${source}.`};
 if(product?.personal){
  const materials=product.buy;
  if(!materials.length||materials.some(m=>!valid(asks[m.id])))return unknown;
  const total=materials.reduce((sum,m)=>sum+asks[m.id]*m.q,0);
  const parts=materials.map(m=>`${m.q} × ${m.name} at ${coins(asks[m.id])} each`).join(' + ');
  const note=`Turn in ${parts}. Materials for ${batch} × ${product.name} cost ${coins(total)}. ${source}.`;
  return {gold:total/batch/10000,label:coins(total/batch),note};
 }
 const ask=asks[id];
 if(!valid(ask))return unknown;
 const note=batch>1?`${coins(ask)} per bottle of ${batch} charges.`:'Lowest saved ask for one item.';
 return {gold:ask/batch/10000,label:coins(ask/batch)+(batch>1?' / charge':''),note:`${note} ${source}.`};
}

// The grid compares individual uses. At the auction house the player
// buys full bottles and enough materials for whole quest turn-ins.
export function purchaseFor(id,quantity){
 return purchaseForPlayers(id,[quantity]);
}

export function purchaseForPlayers(id,quantities){
 const {gold,label}=priceFor(id);
 const product=products.get(id),batch=product?.batch??1;
 // A player needs their own bottle or turn-in even if another has spare charges.
 const count=quantities.reduce((sum,n)=>sum+Math.ceil(n/batch),0);
 const copper=gold==null?null:Math.round(gold*10000*batch*count);
 let note='';
 if(product?.personal&&product.buy?.length){
  const mats=product.buy.map(m=>count*m.q+' × '+m.name).join(' + ');
  note='Turn in '+mats+(batch>1?' for '+count*batch:'');
 }else if(batch>1){
  note=count+' bottle'+(count===1?'':'s')+' · '+batch+' charges'+(count===1?'':' each');
 }
 return {copper,status:copper==null?label:'',note};
}
