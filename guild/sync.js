import {recoveryFor} from './recovery.js?v=pull3';
import {players} from './plan.js?v=pull3';
import {readSaved,save} from './market.js?v=pull3';

const endpoint='https://blob-ink-guild-sync.jakebake.chatgpt.site/api/roster';
const storeName='guild.chillhowl.roster.v1';
const slugs=players.map(p=>p.name.toLowerCase());
const recoveryDefault=i=>i<3?2:0;
export const blank=()=>slugs.map((player,i)=>({player,tier:null,recovery:recoveryDefault(i),slots:{},extras:1,version:0,updated:0}));

export function mergeRoster(prior,rows){
  if(!Array.isArray(rows)||rows.length>7)throw Error('Unexpected roster response');
  const next=prior.slice();
  for(const row of rows){
    const i=slugs.indexOf(row?.player);
    if(i===-1||![null,0,1,2].includes(row.tier)||![0,1,2,3].includes(row.recovery)||
       ![0,1].includes(row.extras)||!Number.isSafeInteger(row.version)||row.version<0||
       !Number.isSafeInteger(row.updated))throw Error('Unexpected roster data');
    if(row.version>prior[i].version)next[i]={...row,recovery:recoveryFor(i,row.recovery),slots:row.slots??{}};
  }
  return next;
}
export function cached(){
  try{return mergeRoster(blank(),readSaved(storeName,[]))}catch{return blank()}
}
export async function exchange(choice){
  const ctrl=new AbortController(),handle=setTimeout(()=>ctrl.abort(),12000);
  try{
    const resp=await fetch(endpoint,{credentials:'omit',cache:'no-store',signal:ctrl.signal,
       ...(choice?{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify(choice)}:{})});
    if(!resp.ok && resp.status!==409)throw Error('Roster service unavailable');
    const data=await resp.json();
    const rows=mergeRoster(blank(),data.rows);
    if(choice && resp.ok){
      const saved=rows.find(r=>r.player===choice.player);
      if(!saved||saved.version<=choice.version)throw Error('Not confirmed');
    }
    save(storeName,rows);
    return {rows,conflict:resp.status===409};
  }finally{clearTimeout(handle)}
}
