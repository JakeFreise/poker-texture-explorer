import {doseRows,asSequence,limit,allowedPotions,validateSequence,scheduleSequence,potionMoveError,potionCooldown} from './studio-potions.js?v=32';

// Offer open times in the selected gap. Only move neighbouring doses
// when the player explicitly asks for automatic spacing.
export function insertionRange(m,i,after,space=false){
 const events=doseRows(m,i);
 const j=events.findIndex(e=>e.id===after);
 const left=events[j],right=events[j+1];
 if(!left||!right||left.anchor==='burn'||events.length>=limit)return null;
 if(!space){
  const first=Math.ceil(left.t)+potionCooldown,second=right.t==null?600:Math.floor(right.t)-potionCooldown;
  // When there's no free time, prefill a suggestion that can be used
  // with spacing enabled. The preview blocks Apply until the plan fits.
  const at=first<=second?first:insertionRange(m,i,after,true)?.at??Math.floor(left.t);
  return {min:-600,max:600,at,first,second,left,right,j};
 }
 const last=events.at(-1);
 const end=last.anchor==='burn'&&last.t!=null?Math.floor(last.t):600;
 const min=-600+potionCooldown*(j+1),max=end-potionCooldown*(events.length-j-1);
 if(min>max)return null;
 const clamp=t=>Math.max(min,Math.min(max,t));
 const first=clamp(left.t+potionCooldown),second=clamp(Math.floor(right.t??600)-potionCooldown);
 // If there is no natural gap, protect the following boss mechanics first.
 const at=Math.min(first,second);
 return {min,max,at,first,second,left,right,j};
}

export function previewInsertion(m,i,after,id,at,space=false){
 const gap=insertionRange(m,i,after,space);
 if(!gap)return {error:space?'No room for 2:00 between doses. Remove a potion or choose a different gap.':'Choose a gap in a plan with fewer than '+limit+' doses.'};
 if(!allowedPotions(i).includes(id))return {error:'Choose a potion this player can use.'};
 if(!Number.isInteger(at)||at<gap.min||at>gap.max)
  return {error:'Choose a whole second from '+gap.min+' to '+gap.max+'.'};
 if(!space){
  const error=potionMoveError(m,{i},at);
  if(error)return {error:error+(insertionRange(m,i,after,true)?' Or enable “Move nearby doses”.':'')};
 }
 const rows=asSequence(m,i),j=gap.j;
 let dose=0;
 while(rows.some(r=>r.dose===dose))dose++;
 if(space){
  // Reserve space at each edge, including when an older plan already
  // has overlapping doses near the ten-minute limit or Execute.
  let bound=at;
  for(let k=j;k>=0;k--){
   bound=Math.max(-600+k*potionCooldown,Math.min(rows[k].at,bound-potionCooldown));
   rows[k].at=bound;
  }
  bound=at;
  for(let k=j+1;k<rows.length&&rows[k].at!=='burn';k++){
   bound=Math.min(gap.max+(k-j)*potionCooldown,Math.max(rows[k].at,bound+potionCooldown));
   rows[k].at=bound;
  }
 }
 rows.splice(j+1,0,{dose,id,at});
 // Use the simulator's exact order and tie-break for the preview. Keep
 // the original dose IDs and save no computed cooldown state in a draft.
 const schedule=scheduleSequence(validateSequence(rows,i));
 if(schedule.some(row=>row.reason&&(space||row.dose===dose)))
  return {error:'Leave at least 2:00 between potions. Move or remove a dose and try again.'};
 const sequence=schedule.map(({dose,id,at})=>({dose,id,at}));
 return {sequence,dose,schedule,space};
}
