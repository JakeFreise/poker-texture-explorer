// Only measured, positive gains outside the paired error margin qualify.
// A missing auction quote prevents a value rank, but never a DPS rank.
export const reliable=row=>!!row&&row.error95!=null&&row.dps>Math.max(.005,row.error95);
export function rankValues(values){
 let best=null,value=null;
 for(const [key,row] of values){
  if(!reliable(row))continue;
  if(best===null||row.dps>values.get(best).dps)best=key;
  if(row.perGold>0&&(value===null||row.perGold>values.get(value).perGold))value=key;
 }
 return {best,value};
}
